// editing-os/lib/studio.mjs
// Launch, find and stop the HyperFrames Studio, one per project.
//
// Why the Studio and not a homegrown editor: it already does everything we
// wanted, and better — track timeline with per-property keyframes, razor,
// snapping, an audio mixer with waveforms, inspector, lint, export. And above
// all it WRITES to source through a transactional API that snapshots before
// every write (.hyperframes/backup) and rolls the batch back if a file resists.
// Rebuilding that alongside meant doubling the work, less safely.
//
// What the hub keeps for itself: the view of all projects and their
// deliverables, the timestamped review that becomes a brief, and the pipeline
// actions. The Studio knows nothing about any of that.
//
// Three things to know, all verified at runtime:
//
//  1. The detached Studio SURVIVES the hub (`detached: true`, PPID 1). So it
//     cannot live in jobs.mjs, where an action blocks the project until the
//     process exits — an open Studio would forbid render and verification there.
//  2. It exposes NO CORS header: the hub's browser can never read its API. All
//     dialogue goes through this module, server-side.
//  3. Opening a Studio costs 400 to 600 MB (it launches its own Chrome pool).
//     Hence the cap and the eviction of the oldest.

import http from 'node:http';
import path from 'node:path';
import { execFile, spawnSync } from 'node:child_process';

const BASE_PORT = 3900;
// EXACTLY the window the CLI scans from --port: beyond it, we'd miss a studio
// it placed further out, and we'd launch a duplicate.
const SPAN = 100;
const MAX_OPEN = 3;

const lastUsed = new Map(); // projectDir -> timestamp

/** Is the server already responding on its page? */
function ready(port, timeoutMs = 500) {
  return new Promise((resolve) => {
    const req = http.get({ host: '127.0.0.1', port, path: '/', timeout: timeoutMs }, (res) => {
      res.resume();
      resolve(res.statusCode === 200);
    });
    req.on('timeout', () => { req.destroy(); resolve(false); });
    req.on('error', () => resolve(false));
  });
}

/** Query a port: is it a Studio, and for which project? */
function probe(port, timeoutMs = 300) {
  return new Promise((resolve) => {
    const req = http.get(
      { host: '127.0.0.1', port, path: '/__hyperframes_config', timeout: timeoutMs },
      (res) => {
        if (res.statusCode !== 200) { res.resume(); resolve(null); return; }
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (c) => { body += c; if (body.length > 64 * 1024) req.destroy(); });
        res.on('end', () => {
          try {
            const cfg = JSON.parse(body);
            resolve(cfg && cfg.isHyperframes ? { port, ...cfg } : null);
          } catch { resolve(null); }
        });
      }
    );
    req.on('timeout', () => { req.destroy(); resolve(null); });
    req.on('error', () => resolve(null));
  });
}

/**
 * The Studios actually alive. We probe the ports rather than reading the CLI's
 * session files: an orphaned studio (lost session, process still there) is
 * invisible to the files but very much present on its port — and it's exactly
 * the one eating 400 MB for nothing.
 */
export async function list() {
  const found = [];
  for (let i = 0; i < SPAN; i += 20) {
    const batch = [];
    for (let p = BASE_PORT + i; p < BASE_PORT + Math.min(i + 20, SPAN); p++) batch.push(probe(p));
    (await Promise.all(batch)).forEach((r) => { if (r) found.push(r); });
  }
  return found;
}

export async function findFor(projDir) {
  const all = await list();
  const want = path.resolve(projDir);
  return all.find((s) => path.resolve(s.projectDir || '') === want) || null;
}

/**
 * Opens a project's Studio, or returns the one already running (the CLI is
 * idempotent per project: relaunching reuses the same process).
 *
 * `snapshot` is called before the first launch. It's not excessive caution:
 * the Studio rewrites `data-hf-id` attributes into the source files as soon as
 * it serves the composition. It's benign, but it modifies files, and we don't
 * do that behind someone's back.
 */
export async function open(projDir, { snapshot } = {}) {
  const existing = await findFor(projDir);
  if (existing) {
    lastUsed.set(path.resolve(projDir), Date.now());
    await settle(existing.port);
    return { ...existing, reused: true, url: `http://127.0.0.1:${existing.port}` };
  }

  await evictIfNeeded();
  if (typeof snapshot === 'function') snapshot();

  const r = spawnSync('pnpm',
    ['exec', 'hyperframes', 'preview', '--background', '--no-open', '--port', String(BASE_PORT)],
    { cwd: projDir, encoding: 'utf8', timeout: 60000 });
  if (r.error) return { error: r.error.message };

  // The announced port is not reliable (the CLI skips taken ports): we look for
  // the studio by its projectDir, giving the server time to start listening.
  for (let i = 0; i < 20; i++) {
    const s = await findFor(projDir);
    if (s) {
      lastUsed.set(path.resolve(projDir), Date.now());
      // Responding on /__hyperframes_config does not mean serving the UI:
      // handing back too early gave a blank iframe you had to reload by hand.
      await settle(s.port);
      return { ...s, reused: false, url: `http://127.0.0.1:${s.port}` };
    }
    await new Promise((res) => setTimeout(res, 400));
  }
  return { error: (r.stderr || r.stdout || '').trim().split('\n').slice(-2).join(' ') || 'studio not found after launch' };
}

/** Waits for the Studio page to respond, a few seconds at most. */
async function settle(port) {
  for (let i = 0; i < 12; i++) {
    if (await ready(port)) return true;
    await new Promise((r) => setTimeout(r, 400));
  }
  return false;
}

export function close(projDir) {
  lastUsed.delete(path.resolve(projDir));
  return new Promise((resolve) => {
    execFile('pnpm', ['exec', 'hyperframes', 'preview', '--stop'],
      { cwd: projDir, timeout: 30000 }, (err, stdout, stderr) => {
        resolve({ ok: !err, out: String(stdout || stderr || '').trim() });
      });
  });
}

/** Past the cap, close the least recently opened Studio. */
async function evictIfNeeded() {
  const open_ = await list();
  if (open_.length < MAX_OPEN) return;
  const scored = open_
    .map((s) => ({ s, t: lastUsed.get(path.resolve(s.projectDir || '')) || 0 }))
    .sort((a, b) => a.t - b.t);
  const victim = scored[0];
  if (victim && victim.s.projectDir) await close(victim.s.projectDir);
}

export const STUDIO_LIMITS = { basePort: BASE_PORT, span: SPAN, maxOpen: MAX_OPEN };
