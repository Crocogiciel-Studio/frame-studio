// editing-os/server.mjs
// Frame Studio server. node:http only, port 4200 (PORT override), no auto-increment.
// Serves the four JSON endpoints + static public/, with a 60 s snapshot cache.

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execFile, spawnSync } from 'node:child_process';

import { scanWorkspace, buildProjectDetail, scanLibraries, scanReviews, scanStyle, pickLatestRender, ROOT } from './lib/scan.mjs';
import { buildThumb } from './lib/thumbs.mjs';
import { ensureInfo } from './lib/media-info.mjs';
import { planPrune, applyPrune } from './lib/prune.mjs';
import { readFeedback, writeFeedback, setFeedbackDone } from './lib/feedback.mjs';
import { deliverableId } from './lib/deliverables.mjs';
import { writeBrief } from './lib/brief.mjs';
import { applyEdits } from './lib/patch-html.mjs';
import { open as openStudio, close as closeStudio, list as listStudios } from './lib/studio.mjs';
import { startJob, getJob, listJobs, listActions, stopJob } from './lib/jobs.mjs';
import { startChatTurn, getHistory as getChatHistory, startBrandChatTurn, getBrandHistory } from './lib/chat.mjs';
import { readBrandKit, writeBrandKit, mergeBrandKit, brandKitAssetsDir, normalizeLogos, LOGO_FORMATS } from './lib/brand-kit.mjs';
import { PLATFORM_PRESETS } from './lib/platforms.mjs';
import { handleLooksRoute, transformCardRequest } from './lib/looks-routes.mjs';
import { applyLookToHtml } from './lib/looks.mjs';
import { buildActivity } from './lib/git.mjs';
import { buildAgentsState } from './lib/agents.mjs';

/* Note: the hub does NOT inject the HyperFrames engine into the compositions it
   serves. It did for a while, for a homegrown editor since replaced by the
   Studio — and that froze the library previews: the engine takes ownership of
   the timeline and pauses it, while those thumbnails play it themselves. So a
   composition served by /workspace/ is bare, and it's the Studio
   (lib/studio.mjs) that brings the engine when one is needed. */

const DEFAULT_PORT = 4200;
const PORT = Number(process.env.PORT) || DEFAULT_PORT;
const PUBLIC_DIR = path.join(import.meta.dirname, 'public');
const CACHE_TTL_MS = 60 * 1000;

// One in-memory snapshot.
let snapshot = null; // { state, scannedAt, scanMs, recentFiles }

function rescan() {
  const result = scanWorkspace();
  snapshot = result;
  warmMediaInfo(result.state);
  return result;
}

/**
 * Probes render formats we don't know yet, in the background.
 * The scan itself stays purely stat-based (readdir + stat); ffprobe runs
 * alongside, once per render, and the snapshot is invalidated when it has
 * learned something — so the "format" filter fills itself in on first load,
 * without ever slowing down /api/state.
 */
let warming = false;
function warmMediaInfo(state) {
  if (warming) return;
  const todo = [];
  for (const p of state.projects || []) {
    for (const d of p.deliverables || []) {
      if (d.latest.orientation) continue;
      todo.push({
        abs: path.join(ROOT, 'video-projects', p.slug, d.latest.file),
        mtime: d.latest.mtime,
      });
    }
  }
  if (!todo.length) return;
  warming = true;
  Promise.all(todo.map((t) => ensureInfo(t.abs, t.mtime)))
    .then((results) => {
      warming = false;
      // at least one format learned: the next call starts from a fresh scan
      if (results.some(Boolean)) snapshot = null;
    })
    .catch(() => { warming = false; });
}

function getSnapshot() {
  if (!snapshot || Date.now() - snapshot.scannedAt > CACHE_TTL_MS) {
    return rescan();
  }
  return snapshot;
}

// --- helpers ---

function sendJSON(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function sendError(res, status, message) {
  sendJSON(res, status, { error: message });
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.m4a': 'audio/mp4',
  '.wav': 'audio/wav',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
};

function serveStatic(req, res, urlPath) {
  // Map "/" -> index.html; strip leading slash; block traversal.
  let rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
  rel = decodeURIComponent(rel);
  const abs = path.join(PUBLIC_DIR, rel);
  // Confine to PUBLIC_DIR.
  if (abs !== PUBLIC_DIR && !abs.startsWith(PUBLIC_DIR + path.sep)) {
    sendError(res, 403, 'Forbidden');
    return;
  }
  fs.stat(abs, (err, st) => {
    if (err || !st.isFile()) {
      if (urlPath === '/') {
        // public/ not built yet: friendly placeholder.
        const html =
          '<!doctype html><meta charset="utf-8"><title>Frame Studio</title>' +
          '<body style="background:#0A0C10;color:#37BDF8;font:16px -apple-system,Inter,sans-serif;padding:40px">' +
          '<h1>Frame Studio</h1><p>API is live. The UI (public/) has not been built yet.</p>' +
          '<p>Try <code style="color:#F5B942">/api/state</code>.</p></body>';
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(html);
        return;
      }
      sendError(res, 404, 'Not found');
      return;
    }
    const ext = path.extname(abs).toLowerCase();
    // no-store on the UI, not just no-cache: the hub is served locally and its
    // files change often. With no-cache, the browser still kept copies (missed
    // revalidation in an iframe), and a fix stayed invisible until a forced
    // reload — that caught us twice on the review. The thumbnails, on the other
    // hand, stay immutable: their URL carries the render's mtime.
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': 'no-store, must-revalidate',
    });
    fs.createReadStream(abs).pipe(res);
  });
}

/**
 * Serves a workspace file under /workspace/<path relative to ROOT>.
 * Needed for the Review view: review.html lives in the project, not in
 * public/, and it reads its MP4 next to it.
 *
 * Range request support is not optional here — without it a video's progress
 * bar doesn't respond and you can't step frame by frame. (That's exactly why
 * CLAUDE.md forbids python http.server for previewing a render.)
 */
function serveWorkspace(req, res, urlPath, params) {
  const rel = decodeURIComponent(urlPath.replace(/^\/workspace\/?/, ''));
  if (!rel) { sendError(res, 400, 'Bad path'); return; }
  // A library card previewed under a look (?style=&brand=1): same file, brand applied
  const looked = params && transformCardRequest(ROOT, rel, params, applyLookToHtml);
  if (looked) {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(looked);
    return;
  }
  const abs = path.join(ROOT, rel);
  // confined to the workspace, no matter what
  if (!abs.startsWith(ROOT + path.sep)) { sendError(res, 403, 'Forbidden'); return; }

  fs.stat(abs, (err, st) => {
    if (err || !st.isFile()) { sendError(res, 404, 'Not found'); return; }
    const ext = path.extname(abs).toLowerCase();
    const type = MIME[ext] || 'application/octet-stream';
    const range = req.headers.range;

    if (range) {
      const m = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (m) {
        let start = m[1] ? parseInt(m[1], 10) : 0;
        let end = m[2] ? parseInt(m[2], 10) : st.size - 1;
        if (isNaN(start) || isNaN(end) || start > end || end >= st.size) {
          res.writeHead(416, { 'Content-Range': `bytes */${st.size}` });
          res.end();
          return;
        }
        res.writeHead(206, {
          'Content-Type': type,
          'Content-Length': end - start + 1,
          'Content-Range': `bytes ${start}-${end}/${st.size}`,
          'Accept-Ranges': 'bytes',
        });
        fs.createReadStream(abs, { start, end }).pipe(res);
        return;
      }
    }

    res.writeHead(200, {
      'Content-Type': type,
      'Content-Length': st.size,
      'Accept-Ranges': 'bytes',
    });
    fs.createReadStream(abs).pipe(res);
  });
}

function readBody(req, limit = 64 * 1024) {
  return new Promise((resolve, reject) => {
    let data = '';
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) {
        reject(new Error('body too large'));
        req.destroy();
        return;
      }
      data += c;
    });
    req.on('end', () => resolve(data));
    req.on('error', reject);
  });
}

// --- reveal (mandatory security check) ---
async function handleReveal(req, res) {
  let body;
  try {
    const raw = await readBody(req);
    body = raw ? JSON.parse(raw) : {};
  } catch {
    sendError(res, 400, 'Invalid JSON body');
    return;
  }
  if (!body || typeof body.path !== 'string') {
    sendError(res, 400, 'Missing path');
    return;
  }
  const p = path.resolve(body.path);
  const insideWorkspace = p !== ROOT && p.startsWith(ROOT + path.sep);
  if (!insideWorkspace) {
    sendError(res, 400, 'Path outside workspace');
    return;
  }
  if (!fs.existsSync(p)) {
    sendError(res, 404, 'Path does not exist');
    return;
  }
  execFile('open', ['-R', p], (err) => {
    if (err) sendError(res, 500, 'Failed to reveal');
    else sendJSON(res, 200, { ok: true });
  });
}

/**
 * Thumbnail of a project's latest render.
 *   /api/thumb/<slug>            -> still image (jpg)
 *   /api/thumb/<slug>?kind=loop  -> animated loop (gif), for hover
 *
 * Generated by ffmpeg on first request then served from .cache/. The URL
 * carries ?v=<mtime>, so it can be declared immutable: a new render changes
 * the URL, the browser never serves a stale thumbnail.
 */
async function handleThumb(req, res, slug, kind, file) {
  const render = pickLatestRender(slug, file);
  if (!render) { sendError(res, 404, 'No render'); return; }
  const abs = await buildThumb(slug, render, kind);
  if (!abs) { sendError(res, 404, 'Thumbnail unavailable'); return; }
  let st;
  try { st = fs.statSync(abs); } catch { sendError(res, 404, 'Thumbnail unavailable'); return; }
  res.writeHead(200, {
    'Content-Type': kind === 'loop' ? 'image/gif' : 'image/jpeg',
    'Content-Length': st.size,
    'Cache-Control': 'public, max-age=31536000, immutable',
  });
  fs.createReadStream(abs).pipe(res);
}

/**
 * Pruning a project's renders: keep only the N most recent.
 *
 * GET  /api/prune/<slug>?keep=3   -> what would go, without touching anything
 * POST /api/prune                 -> applies it (system Trash)
 *
 * Two separate calls, not one: the UI first shows the exact list of files and
 * the space freed, the action is only sent after. Nothing is ever pruned
 * automatically — a render you thought was stale is sometimes the one you were
 * about to publish.
 */
function prunePlanFor(slug, keep) {
  const detail = buildProjectDetail(slug);
  if (!detail) return null;
  // per deliverable: a project often carries several different videos
  const plan = planPrune(detail.renders, keep, detail.compositions || []);
  return { slug, absPath: detail.absPath, ...plan };
}

async function handlePrune(req, res) {
  let body;
  try {
    const raw = await readBody(req);
    body = raw ? JSON.parse(raw) : {};
  } catch {
    sendError(res, 400, 'Invalid JSON body');
    return;
  }
  const slug = typeof body.slug === 'string' ? body.slug : '';
  if (!slug || slug.includes('/')) { sendError(res, 400, 'Bad slug'); return; }
  const plan = prunePlanFor(slug, body.keep);
  if (!plan) { sendError(res, 404, 'Unknown project'); return; }
  if (!plan.remove.length) { sendJSON(res, 200, { ok: true, moved: [], failed: [], freedBytes: 0 }); return; }
  const result = applyPrune(plan.absPath, plan);
  snapshot = null; // the on-disk sizes just changed
  sendJSON(res, 200, { ok: true, ...result });
}

/**
 * The same pruning, but across the whole workspace.
 *
 * GET  /api/prune-all?keep=3  -> what would go, project by project
 * POST /api/prune-all         -> applies it
 *
 * Mission Control's "Render disk" tile announced a volume to clean up without
 * offering a gesture: cleanup only happened project by project, and most of the
 * volume is always concentrated in one or two projects you had to go find.
 * Same guardrails as the singular: the list first, the action after, masters
 * and deliveries untouched, system Trash.
 */
function prunePlanAll(keep) {
  const projects = [];
  for (const p of getSnapshot().state.projects) {
    const plan = prunePlanFor(p.slug, keep);
    if (plan && plan.remove.length) projects.push(plan);
  }
  projects.sort((a, b) => b.freeBytes - a.freeBytes);
  return {
    keep: projects.length ? projects[0].keep : Math.max(1, Number(keep) || 3),
    projects,
    removeCount: projects.reduce((n, p) => n + p.remove.length, 0),
    freeBytes: projects.reduce((n, p) => n + p.freeBytes, 0),
    protected: projects.reduce((n, p) => n + p.protected, 0),
  };
}

async function handlePruneAll(req, res) {
  let body;
  try {
    const raw = await readBody(req);
    body = raw ? JSON.parse(raw) : {};
  } catch {
    sendError(res, 400, 'Invalid JSON body');
    return;
  }
  const all = prunePlanAll(body.keep);
  const moved = [];
  const failed = [];
  let freedBytes = 0;
  for (const plan of all.projects) {
    const result = applyPrune(plan.absPath, plan);
    for (const f of result.moved) moved.push({ slug: plan.slug, file: f });
    for (const f of result.failed) failed.push({ slug: plan.slug, ...f });
    freedBytes += result.moved.length === plan.remove.length
      ? plan.freeBytes
      : plan.remove.filter((r) => result.moved.includes(r.file))
        .reduce((n, r) => n + (r.bytes || 0), 0);
  }
  snapshot = null; // the on-disk sizes just changed
  sendJSON(res, 200, { ok: true, moved, failed, freedBytes, projects: all.projects.length });
}

/**
 * Review feedback, written into the project (video-projects/<slug>/review/).
 * The review interface saves it on every note: no more copy-paste to get it to
 * a session, and it survives the browser.
 */
function projDirFor(slug) {
  if (!slug || slug.includes('/') || slug.includes('..')) return null;
  const dir = path.join(ROOT, 'video-projects', slug);
  return fs.existsSync(dir) ? dir : null;
}

async function handleFeedbackWrite(req, res, done) {
  let body;
  try {
    const raw = await readBody(req, 512 * 1024);
    body = raw ? JSON.parse(raw) : {};
  } catch {
    sendError(res, 400, 'Invalid JSON body');
    return;
  }
  const dir = projDirFor(body.slug);
  if (!dir) { sendError(res, 404, 'Unknown project'); return; }
  if (!body.render) { sendError(res, 400, 'Missing render'); return; }

  const result = done
    ? setFeedbackDone(dir, body.render, body.done)
    : writeFeedback(dir, body.render, body.notes);
  if (!result) { sendError(res, 404, 'No feedback for this render'); return; }
  snapshot = null; // the grid badge changes
  sendJSON(res, 200, { ok: true, feedback: result });
}

/**
 * Pipeline actions launched from the hub (lint, render, master, verify).
 * The list is closed and lives in lib/jobs.mjs; the server only passes an
 * action id and a slug.
 */
async function handleRun(req, res) {
  let body;
  try {
    const raw = await readBody(req);
    body = raw ? JSON.parse(raw) : {};
  } catch {
    sendError(res, 400, 'Invalid JSON body');
    return;
  }
  const slug = typeof body.slug === 'string' ? body.slug : '';
  if (!projDirFor(slug)) { sendError(res, 404, 'Unknown project'); return; }
  // The targeted deliverable: its composition (what we render) and its latest
  // render (what we master or verify). Validated against the project, never
  // taken at face value.
  const detail = buildProjectDetail(slug);
  const comps = (detail && detail.compositions) || [];
  const composition = comps.includes(String(body.composition || '')) ? String(body.composition) : null;
  const known = (detail && detail.renders || []).some((r) => r.file === body.file);
  // The project's encoding settings: meta.json, `render` block
  let renderCfg = {};
  try {
    const meta = JSON.parse(fs.readFileSync(path.join(ROOT, 'video-projects', slug, 'meta.json'), 'utf8'));
    if (meta && typeof meta.render === 'object' && meta.render) renderCfg = { ...meta.render };
    // The format scaffolds declare their fps at the root of meta.json:
    // we accept it there too, otherwise half the projects wouldn't be read.
    if (renderCfg.fps == null && Number(meta && meta.fps)) renderCfg.fps = Number(meta.fps);
  } catch { /* no meta.json: the defaults apply */ }

  const file = known ? String(body.file) : null;
  const deliverable = file ? deliverableId(file, comps) : null;
  const ctx = {
    composition,
    file,
    deliverable,
    render: renderCfg,
  };

  // "Send to the editor": we assemble the work order from this render's
  // feedback, and reserve the next version number. With no feedback, there's
  // nothing to send — we say so rather than launching an agent in front of a
  // blank page.
  let feedbackRender = null;
  if (String(body.action || '') === 'send-to-editor') {
    const dir = projDirFor(slug);
    const wanted = file ? path.basename(file) : null;
    const files = readFeedback(dir);
    const lot = files.find((f) => f.render === wanted && f.notes.length && !f.done)
      || files.find((f) => f.notes.length && !f.done);
    if (!lot) { sendError(res, 409, 'no feedback to send on this project'); return; }
    feedbackRender = lot.render;
    ctx.nextRender = nextVersionName(detail, deliverable || deliverableId(lot.render, comps));
    const brief = writeBrief(dir, slug, lot, {
      fps: Number(renderCfg.fps) || 30,
      nextRender: ctx.nextRender,
    });
    ctx.brief = brief.text;
    // The brief stays on disk no matter what: if the agent doesn't start,
    // there's still a file ready to paste into a conversation.
    ctx.briefRel = brief.rel;
  }

  const { job, error } = startJob(ROOT, slug, String(body.action || ''), (done) => {
    snapshot = null; // a render just changed the contents of renders/
    // The feedback is only marked handled if the new version actually came
    // out: a failure along the way leaves it open, which is the right default.
    if (feedbackRender && done.status === 'done') {
      try { setFeedbackDone(projDirFor(slug), feedbackRender, true); } catch { /* not important */ }
    }
  }, ctx);
  if (error) { sendError(res, 409, error); return; }
  sendJSON(res, 200, { ok: true, job, brief: ctx.briefRel || null, nextRender: ctx.nextRender || null });
}

/**
 * The name of a deliverable's next version: we re-read the numbers already
 * shipped and take the next one. Overwriting `draft.mp4` on every pass would
 * stop you comparing two versions in the review, which is exactly what it's
 * for.
 */
function nextVersionName(detail, deliverable) {
  const base = deliverable || 'render';
  let max = 0;
  for (const r of (detail && detail.renders) || []) {
    const m = /-v(\d+)/i.exec(path.basename(r.file));
    if (m && deliverableId(r.file, detail.compositions || []) === base) {
      max = Math.max(max, Number(m[1]) || 0);
    }
  }
  return `${base}-v${max + 1}.mp4`;
}

/**
 * Visual edit: writes a batch of changes into a composition's source. The
 * targeted file is always `index.html` or `compositions/<name>.html` OF THE
 * project — never a path coming from the browser.
 *
 * A snapshot goes to .backup/ before the first write of the editing session:
 * what we touch here is not tracked by git.
 */
function compositionAbs(slug, file) {
  const projDir = projDirFor(slug);
  if (!projDir) return null;
  const rel = String(file || 'index.html').replace(/^\/+/, '');
  const ok = rel === 'index.html' || /^compositions\/[A-Za-z0-9._-]+\.html$/.test(rel);
  if (!ok) return null;
  const abs = path.join(projDir, rel);
  if (!abs.startsWith(projDir + path.sep)) return null;
  if (!fs.existsSync(abs)) return null;
  return abs;
}

async function handleEdit(req, res) {
  let body;
  try {
    const raw = await readBody(req, 256 * 1024);
    body = raw ? JSON.parse(raw) : {};
  } catch {
    sendError(res, 400, 'Invalid JSON body');
    return;
  }
  const slug = typeof body.slug === 'string' ? body.slug : '';
  if (!slug || slug.includes('/')) { sendError(res, 400, 'Bad slug'); return; }
  if (!projDirFor(slug)) { sendError(res, 404, 'Unknown project'); return; }

  const abs = compositionAbs(slug, body.file);
  if (!abs) { sendError(res, 400, 'Fichier de composition invalide'); return; }

  const edits = Array.isArray(body.edits) ? body.edits : [];
  if (!edits.length) { sendError(res, 400, 'No edits'); return; }

  // Guardrail: the HyperFrames engine stamps fake `data-start`/`data-duration`
  // onto elements that don't have them, in the preview. Writing them into the
  // source would turn an animation into a timed clip — the element would
  // disappear from the start of the video at render time. So we refuse to
  // CREATE those attributes: we only modify the ones that already exist.
  const src = fs.readFileSync(abs, 'utf8');
  for (const e of edits) {
    for (const name of Object.keys((e && e.attrs) || {})) {
      if (name !== 'data-start' && name !== 'data-duration') continue;
      const tag = new RegExp(`<[a-zA-Z][^>]*(^|\\s)id\\s*=\\s*"${String(e.id).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"[^>]*>`)
        .exec(src);
      if (!tag || !new RegExp(`\\s${name}\\s*=`).test(tag[0])) {
        sendError(res, 409, `#${e.id} has no ${name} in the source: its timing lives in the ` +
          `GSAP timeline, not in an attribute. Creating the attribute would make it disappear at render time.`);
        return;
      }
    }
  }

  // snapshot before writing — the script is the same as for the editor
  const snap = spawnSync('node',
    [path.join(ROOT, 'scripts', 'snapshot-project.mjs'), slug, 'before visual edit'],
    { cwd: ROOT, encoding: 'utf8' });

  try {
    const result = applyEdits(abs, edits);
    snapshot = null; // the composition changed: the renders become stale
    sendJSON(res, 200, { ok: true, ...result, backup: (snap.stdout || '').trim() });
  } catch (e) {
    sendError(res, 409, e && e.message ? e.message : 'edit failed');
  }
}

/**
 * Brand Kit: a one-time, workspace-level record (colors, fonts, personal
 * style, inspirations, target platforms) written by the onboarding wizard
 * (public/onboarding.html) and read as defaults when creating a project.
 * GET returns { onboarded:false } when brand-kit.json doesn't exist yet — the
 * SPA uses that to redirect to the wizard on first load.
 */
function handleBrandKitGet(res) {
  const kit = readBrandKit(ROOT);
  if (!kit) { sendJSON(res, 200, { onboarded: false }); return; }
  const { logo: _legacy, ...rest } = kit;
  sendJSON(res, 200, { ...rest, logos: normalizeLogos(kit), onboarded: !!kit.completed });
}

const HEX = /^#[0-9a-fA-F]{6}$/;

/**
 * POST merges a PARTIAL kit into brand-kit.json: the onboarding page autosaves
 * manual edits field by field while the chat agent edits the same file, so
 * nothing here may demand a complete kit. Completeness is only checked when
 * the page sends `completed: true` (the Finish button).
 */
async function handleBrandKitPost(req, res) {
  let body;
  try {
    const raw = await readBody(req, 64 * 1024);
    body = raw ? JSON.parse(raw) : {};
  } catch {
    sendError(res, 400, 'Invalid JSON body');
    return;
  }

  const patch = {};
  if (body.colors && typeof body.colors === 'object') {
    patch.colors = {};
    for (const [k, v] of Object.entries(body.colors)) {
      if (typeof v === 'string' && (HEX.test(v) || v === '')) patch.colors[k] = v;
    }
  }
  if (body.fonts && typeof body.fonts === 'object') {
    patch.fonts = {};
    for (const [k, v] of Object.entries(body.fonts)) {
      if (typeof v === 'string') patch.fonts[k] = v.trim();
    }
  }
  if (typeof body.personalStyle === 'string') patch.personalStyle = body.personalStyle.trim();
  if (Array.isArray(body.inspirations)) {
    patch.inspirations = body.inspirations.filter((s) => typeof s === 'string' && s.trim()).map((s) => s.trim());
  }
  if (typeof body.defaultStyleId === 'string' || body.defaultStyleId === null) patch.defaultStyleId = body.defaultStyleId || null;
  if (Array.isArray(body.targetPlatforms)) {
    const known = new Set(PLATFORM_PRESETS.map((p) => p.id));
    patch.targetPlatforms = body.targetPlatforms.filter((id) => known.has(id));
  }

  const existing = readBrandKit(ROOT);
  // Logos: the page may relabel, retag or remove entries, never invent files.
  // The patch is matched by id against what is on disk; absence means removal.
  if (Array.isArray(body.logos)) {
    const have = new Map(normalizeLogos(existing).map((l) => [l.id, l]));
    const next = [];
    for (const l of body.logos) {
      const cur = l && have.get(l.id);
      if (!cur) continue;
      next.push({
        ...cur,
        label: typeof l.label === 'string' ? l.label.trim().slice(0, 60) : cur.label,
        formats: Array.isArray(l.formats) ? l.formats.filter((f) => LOGO_FORMATS.includes(f)) : cur.formats,
      });
      have.delete(l.id);
    }
    for (const gone of have.values()) {
      try { fs.unlinkSync(path.join(ROOT, gone.file)); } catch { /* already gone */ }
    }
    patch.logos = next;
  }

  const kit = mergeBrandKit(existing, patch);
  if (Array.isArray(body.logos)) delete kit.logo; // migrated into logos[]
  if (body.completed === true) {
    if (!kit.colors || !HEX.test(kit.colors.primary || '')) { sendError(res, 400, 'Set a primary color first'); return; }
    if (!kit.fonts || !kit.fonts.heading) { sendError(res, 400, 'Set a heading font first'); return; }
    if (!Array.isArray(kit.targetPlatforms) || !kit.targetPlatforms.length) { sendError(res, 400, 'Pick at least one target platform'); return; }
    kit.completed = true;
    kit.completedAt = new Date().toISOString();
  }
  writeBrandKit(ROOT, kit);
  sendJSON(res, 200, { ok: true, brandKit: kit });
}

function sendLogoFile(res, logo) {
  const abs = logo ? path.join(ROOT, logo.file) : '';
  if (!logo || !abs.startsWith(brandKitAssetsDir(ROOT) + path.sep) || !fs.existsSync(abs)) {
    sendError(res, 404, 'No logo');
    return;
  }
  const ext = path.extname(abs).toLowerCase();
  const type = { '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg' }[ext] || 'image/png';
  res.writeHead(200, { 'content-type': type, 'cache-control': 'no-store' });
  fs.createReadStream(abs).pipe(res);
}

/** GET /api/brand-kit/logo/<id>, or /api/brand-kit/logo for the first one. */
function handleBrandLogoGet(res, id) {
  const logos = normalizeLogos(readBrandKit(ROOT));
  sendLogoFile(res, id ? logos.find((l) => l.id === id) : logos[0]);
}

/** Onboarding chat: one turn = one job on the workspace pseudo-slug; the page polls /api/job/:id. */
async function handleBrandChatPost(req, res) {
  let body;
  try {
    const raw = await readBody(req);
    body = raw ? JSON.parse(raw) : {};
  } catch {
    sendError(res, 400, 'Invalid JSON body');
    return;
  }
  const message = typeof body.message === 'string' ? body.message.trim() : '';
  if (!message) { sendError(res, 400, 'Missing message'); return; }
  const { job, error } = startBrandChatTurn(ROOT, message);
  if (error) { sendError(res, 409, error); return; }
  sendJSON(res, 200, { ok: true, job });
}

/**
 * Adds one logo: a raw streaming PUT body, not multipart — consistent with
 * this codebase's "node builtins only" ethos (see the rush-video upload for
 * the same primitive). The content-type picks the extension, ?name= seeds the
 * label. Each upload is a new entry, tagged for every format until the user
 * narrows it down.
 */
async function handleBrandKitLogoPut(req, res, url) {
  const ct = String(req.headers['content-type'] || '').toLowerCase();
  const ext = ct.includes('svg') ? '.svg'
    : ct.includes('webp') ? '.webp'
    : ct.includes('jpeg') || ct.includes('jpg') ? '.jpg'
    : '.png';
  const id = 'logo-' + Date.now().toString(36);
  const dir = path.join(brandKitAssetsDir(ROOT), 'logos');
  fs.mkdirSync(dir, { recursive: true });
  const abs = path.join(dir, id + ext);
  const tmp = abs + '.part';

  try {
    await new Promise((resolve, reject) => {
      const out = fs.createWriteStream(tmp);
      req.on('error', reject);
      out.on('error', reject);
      out.on('finish', resolve);
      req.pipe(out);
    });
  } catch (e) {
    try { fs.unlinkSync(tmp); } catch { /* best effort */ }
    sendError(res, 500, e && e.message ? e.message : 'upload failed');
    return;
  }
  fs.renameSync(tmp, abs);

  const name = String(url.searchParams.get('name') || '').replace(/\.[^.]*$/, '').trim().slice(0, 60);
  const existing = readBrandKit(ROOT) || {};
  const logos = normalizeLogos(existing);
  logos.push({ id, file: 'brand-kit/logos/' + path.basename(abs), label: name || 'Logo', formats: [...LOGO_FORMATS] });
  const kit = { ...existing, logos };
  delete kit.logo;
  writeBrandKit(ROOT, kit);
  sendJSON(res, 200, { ok: true, id, logos, brandKit: kit });
}

/**
 * Chat: a turn is modeled as a job (lib/chat.mjs), reusing jobs.mjs's
 * spawn/stream/poll machinery — GET /api/job/:id?since= (already wired below)
 * polls a chat turn exactly like a pipeline action.
 */
async function handleChatPost(req, res, slug) {
  let body;
  try {
    const raw = await readBody(req);
    body = raw ? JSON.parse(raw) : {};
  } catch {
    sendError(res, 400, 'Invalid JSON body');
    return;
  }
  const message = typeof body.message === 'string' ? body.message.trim() : '';
  if (!message) { sendError(res, 400, 'Missing message'); return; }
  if (!projDirFor(slug)) { sendError(res, 404, 'Unknown project'); return; }

  const { job, error } = startChatTurn(ROOT, slug, message, () => {
    snapshot = null; // a turn may have edited files or triggered a render
  });
  if (error) { sendError(res, 409, error); return; }
  sendJSON(res, 200, { ok: true, job });
}

function handleChatGet(res, slug) {
  const dir = projDirFor(slug);
  if (!dir) { sendError(res, 404, 'Unknown project'); return; }
  sendJSON(res, 200, getChatHistory(dir));
}

/**
 * A project's HyperFrames Studio. The hub doesn't rebuild it: it opens it,
 * finds it and closes it. See lib/studio.mjs for the why.
 */
async function handleStudio(req, res, slug, method) {
  const projDir = projDirFor(slug);
  if (!projDir) { sendError(res, 404, 'Unknown project'); return; }

  if (method === 'DELETE') {
    sendJSON(res, 200, await closeStudio(projDir));
    return;
  }

  const r = await openStudio(projDir, {
    // The Studio rewrites data-hf-id into the source as soon as it serves the
    // composition: we take a snapshot before, as for any write.
    snapshot: () => spawnSync('node',
      [path.join(ROOT, 'scripts', 'snapshot-project.mjs'), slug, 'before opening the Studio'],
      { cwd: ROOT, encoding: 'utf8' }),
  });
  if (r.error) { sendError(res, 500, r.error); return; }
  sendJSON(res, 200, r);
}

// --- router ---
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const pathname = url.pathname;

  try {
    if (req.method === 'GET' && pathname === '/api/state') {
      sendJSON(res, 200, getSnapshot().state);
      return;
    }

    if (req.method === 'GET' && pathname.startsWith('/api/project/')) {
      const slug = decodeURIComponent(pathname.slice('/api/project/'.length));
      if (!slug || slug.includes('/')) {
        sendError(res, 400, 'Bad slug');
        return;
      }
      const detail = buildProjectDetail(slug);
      if (!detail) {
        sendError(res, 404, 'Unknown project');
        return;
      }
      sendJSON(res, 200, detail);
      return;
    }

    if (req.method === 'GET' && pathname.startsWith('/api/thumb/')) {
      const slug = decodeURIComponent(pathname.slice('/api/thumb/'.length));
      if (!slug || slug.includes('/')) { sendError(res, 400, 'Bad slug'); return; }
      const kind = url.searchParams.get('kind') === 'loop' ? 'loop' : 'poster';
      await handleThumb(req, res, slug, kind, url.searchParams.get('file') || null);
      return;
    }

    if (req.method === 'GET' && pathname === '/api/prune-all') {
      const all = prunePlanAll(url.searchParams.get('keep'));
      sendJSON(res, 200, {
        keep: all.keep,
        removeCount: all.removeCount,
        freeBytes: all.freeBytes,
        protected: all.protected,
        // a summary per project: the full list of 48 files helps no one
        // decide, the volume and the project name do
        projects: all.projects.map((p) => ({
          slug: p.slug,
          removed: p.remove.length,
          bytes: p.freeBytes,
          deliverables: p.deliverables,
        })),
      });
      return;
    }

    if (req.method === 'POST' && pathname === '/api/prune-all') {
      await handlePruneAll(req, res);
      return;
    }

    if (req.method === 'GET' && pathname.startsWith('/api/prune/')) {
      const slug = decodeURIComponent(pathname.slice('/api/prune/'.length));
      if (!slug || slug.includes('/')) { sendError(res, 400, 'Bad slug'); return; }
      const plan = prunePlanFor(slug, url.searchParams.get('keep'));
      if (!plan) { sendError(res, 404, 'Unknown project'); return; }
      sendJSON(res, 200, plan);
      return;
    }

    if (pathname.startsWith('/api/studio/') && (req.method === 'POST' || req.method === 'DELETE')) {
      const slug = decodeURIComponent(pathname.slice('/api/studio/'.length));
      if (!slug || slug.includes('/')) { sendError(res, 400, 'Bad slug'); return; }
      await handleStudio(req, res, slug, req.method);
      return;
    }

    if (req.method === 'GET' && pathname === '/api/studios') {
      sendJSON(res, 200, { studios: await listStudios() });
      return;
    }

    if (req.method === 'POST' && pathname === '/api/edit') {
      await handleEdit(req, res);
      return;
    }

    if (req.method === 'POST' && pathname === '/api/prune') {
      await handlePrune(req, res);
      return;
    }

    if (req.method === 'GET' && pathname.startsWith('/api/feedback/')) {
      const slug = decodeURIComponent(pathname.slice('/api/feedback/'.length));
      const dir = projDirFor(slug);
      if (!dir) { sendError(res, 404, 'Unknown project'); return; }
      sendJSON(res, 200, { slug, files: readFeedback(dir) });
      return;
    }

    if (req.method === 'POST' && pathname === '/api/feedback') {
      await handleFeedbackWrite(req, res, false);
      return;
    }

    if (req.method === 'POST' && pathname === '/api/feedback/done') {
      await handleFeedbackWrite(req, res, true);
      return;
    }

    if (req.method === 'GET' && pathname === '/api/actions') {
      sendJSON(res, 200, { actions: listActions(ROOT) });
      return;
    }

    if (req.method === 'POST' && pathname === '/api/run') {
      await handleRun(req, res);
      return;
    }

    if (req.method === 'GET' && pathname === '/api/brand-kit') {
      handleBrandKitGet(res);
      return;
    }

    if (req.method === 'POST' && pathname === '/api/brand-kit') {
      await handleBrandKitPost(req, res);
      return;
    }

    if (req.method === 'PUT' && pathname === '/api/brand-kit/logo') {
      await handleBrandKitLogoPut(req, res, url);
      return;
    }

    if (req.method === 'GET' && pathname === '/api/brand-kit/logo') {
      handleBrandLogoGet(res, null);
      return;
    }

    if (pathname.startsWith('/api/my-styles') || pathname.startsWith('/api/look')) {
      if (await handleLooksRoute({ req, res, pathname, url, root: ROOT, readBody, sendJSON, sendError })) return;
    }

    if (req.method === 'GET' && pathname.startsWith('/api/brand-kit/logo/')) {
      handleBrandLogoGet(res, decodeURIComponent(pathname.slice('/api/brand-kit/logo/'.length)));
      return;
    }

    if (req.method === 'GET' && pathname === '/api/brand-chat') {
      sendJSON(res, 200, getBrandHistory(ROOT));
      return;
    }

    if (req.method === 'POST' && pathname === '/api/brand-chat') {
      await handleBrandChatPost(req, res);
      return;
    }

    if (req.method === 'GET' && pathname === '/api/platforms') {
      sendJSON(res, 200, { platforms: PLATFORM_PRESETS });
      return;
    }

    if (req.method === 'GET' && pathname.startsWith('/api/chat/')) {
      const slug = decodeURIComponent(pathname.slice('/api/chat/'.length));
      if (!slug || slug.includes('/')) { sendError(res, 400, 'Bad slug'); return; }
      handleChatGet(res, slug);
      return;
    }

    if (req.method === 'POST' && pathname.startsWith('/api/chat/')) {
      const slug = decodeURIComponent(pathname.slice('/api/chat/'.length));
      if (!slug || slug.includes('/')) { sendError(res, 400, 'Bad slug'); return; }
      await handleChatPost(req, res, slug);
      return;
    }

    if (req.method === 'GET' && pathname.startsWith('/api/job/')) {
      const id = decodeURIComponent(pathname.slice('/api/job/'.length));
      const job = getJob(id, Number(url.searchParams.get('since')) || 0);
      if (!job) { sendError(res, 404, 'Unknown job'); return; }
      sendJSON(res, 200, job);
      return;
    }

    if (req.method === 'GET' && pathname.startsWith('/api/jobs/')) {
      const slug = decodeURIComponent(pathname.slice('/api/jobs/'.length));
      sendJSON(res, 200, { jobs: listJobs(slug) });
      return;
    }

    if (req.method === 'POST' && pathname.startsWith('/api/job-stop/')) {
      const id = decodeURIComponent(pathname.slice('/api/job-stop/'.length));
      sendJSON(res, 200, { ok: stopJob(id) });
      return;
    }

    if (req.method === 'GET' && pathname === '/api/libraries') {
      getSnapshot(); // keep snapshot warm/consistent
      sendJSON(res, 200, scanLibraries());
      return;
    }

    if (req.method === 'GET' && pathname.startsWith('/api/style/')) {
      const id = decodeURIComponent(pathname.slice('/api/style/'.length));
      if (!id || id.includes('/')) { sendError(res, 400, 'Bad style id'); return; }
      const style = scanStyle(id);
      if (!style) { sendError(res, 404, 'Unknown style'); return; }
      sendJSON(res, 200, style);
      return;
    }

    if (req.method === 'GET' && pathname === '/api/reviews') {
      getSnapshot(); // keeps the snapshot warm/consistent
      sendJSON(res, 200, scanReviews());
      return;
    }

    if (req.method === 'GET' && pathname === '/api/activity') {
      const snap = getSnapshot();
      const activity = await buildActivity(snap.recentFiles);
      sendJSON(res, 200, activity);
      return;
    }

    if (req.method === 'GET' && pathname === '/api/agents') {
      const snap = getSnapshot();
      const agentsState = buildAgentsState(snap, url.searchParams.get('force'));
      sendJSON(res, 200, agentsState);
      return;
    }

    if (req.method === 'POST' && pathname === '/api/rescan') {
      const result = rescan();
      sendJSON(res, 200, { ok: true, scannedAt: result.scannedAt, ms: result.scanMs });
      return;
    }

    if (req.method === 'POST' && pathname === '/api/reveal') {
      await handleReveal(req, res);
      return;
    }

    if (req.method === 'GET' && pathname.startsWith('/workspace/')) {
      serveWorkspace(req, res, pathname, url.searchParams);
      return;
    }

    if (req.method === 'GET') {
      serveStatic(req, res, pathname);
      return;
    }

    sendError(res, 404, 'Not found');
  } catch (e) {
    sendError(res, 500, e && e.message ? e.message : 'Internal error');
  }
});

server.on('error', (err) => {
  if (err && err.code === 'EADDRINUSE') {
    console.error(
      `[editing-os] Port ${PORT} is already in use. This server never auto-increments. ` +
        `Free the port or set PORT=<n> and retry.`
    );
    process.exit(1);
  }
  console.error('[editing-os] server error:', err);
  process.exit(1);
});

server.listen(PORT, () => {
  // Warm the snapshot once at startup and log the scan time.
  const t0 = Date.now();
  const result = rescan();
  const warmMs = Date.now() - t0;
  console.log(
    `[editing-os] listening on http://localhost:${PORT}  ` +
      `(scanned ${result.state.projects.length} projects in ${result.scanMs}ms, warm ${warmMs}ms)`
  );
});
