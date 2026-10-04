// editing-os/lib/chat.mjs
//
// Chat turns against a project. A turn is modeled as a job (startStepsJob,
// lib/jobs.mjs) — so the frontend's existing job-polling code
// (GET /api/job/:id?since=) works for chat unmodified, only the rendering
// (bubbles vs. a raw log) differs.
//
// Spike scope (Phase 0 of the plan): the chat agent gets scoped Bash access
// directly, rather than the closed-action MCP tool planned for later —
// simplest possible permission surface while we validate that multi-turn
// --resume actually carries conversational context and that a review-gated
// skill's propose/approve loop maps cleanly onto chat turns.

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { startStepsJob, WORKSPACE_SLUG } from './jobs.mjs';
import { brandKitAssetsDir } from './brand-kit.mjs';
import { buildTurnStep } from './agent-runtime.mjs';

const CHAT_ALLOWED_TOOLS = [
  'Read', 'Edit', 'Write', 'Glob', 'Grep',
  'Bash(node scripts/*)',
  'Bash(node .claude/skills/*)',
  'Bash(python3 scripts/*)',
  'Bash(pnpm exec hyperframes *)',
  'Bash(ffmpeg *)',
  'Bash(whisper-cli *)',
];

function historyPath(projDir) {
  return path.join(projDir, 'chat', 'history.json');
}

function loadHistory(projDir) {
  try {
    return JSON.parse(fs.readFileSync(historyPath(projDir), 'utf8'));
  } catch {
    return { sessionId: null, turns: [] };
  }
}

function saveHistory(projDir, history) {
  const file = historyPath(projDir);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(history, null, 2));
}

export function getHistory(projDir) {
  return loadHistory(projDir);
}

/**
 * The reply text lives in the step's captured stdout+stderr lines (jobs.mjs
 * interleaves both). With --output-format json the CLI's final answer is one
 * JSON object with a `result` string field; scan from the end since any
 * warnings on stderr come first. Falls back to the raw lines if nothing
 * parses — e.g. the CLI errored before producing a result.
 */
function extractReply(lines) {
  for (let i = lines.length - 1; i >= 0; i--) {
    try {
      const parsed = JSON.parse(lines[i]);
      if (parsed && typeof parsed.result === 'string') return parsed.result;
    } catch { /* not a JSON line, keep scanning */ }
  }
  try {
    const parsed = JSON.parse(lines.join('\n'));
    if (parsed && typeof parsed.result === 'string') return parsed.result;
  } catch { /* not a single JSON blob either */ }
  return lines.join('\n') || '(no reply)';
}

/**
 * Starts one chat turn. onDone fires with the finished job (same contract as
 * startJob) once the CLI process exits; the caller uses it to invalidate the
 * server's snapshot cache, since a turn may have edited files or rendered.
 */
export function startChatTurn(root, slug, message, onDone) {
  const projDir = path.join(root, 'video-projects', slug);
  if (!fs.existsSync(projDir)) return { error: `unknown project: ${slug}` };

  const history = loadHistory(projDir);
  const firstTurn = !history.sessionId;
  const sessionId = history.sessionId || crypto.randomUUID();

  let step;
  try {
    step = buildTurnStep({
      prompt: message,
      sessionId,
      firstTurn,
      root,
      allowedTools: CHAT_ALLOWED_TOOLS,
    });
  } catch (e) {
    return { error: e && e.message ? e.message : 'failed to build chat turn' };
  }

  history.sessionId = sessionId;
  history.turns.push({ role: 'user', text: message, ts: Date.now() });
  saveHistory(projDir, history);

  const result = startStepsJob(root, slug, 'chat', 'Chat', [step], (job) => {
    const h = loadHistory(projDir);
    h.turns.push({
      role: 'agent',
      text: job.status === 'done' ? extractReply(job.lines) : `(${job.status}) ${job.lines.slice(-3).join(' ')}`,
      ts: Date.now(),
      jobId: job.id,
      status: job.status,
    });
    saveHistory(projDir, h);
    if (typeof onDone === 'function') onDone(job);
  });
  if (result.job) result.job.chatSessionId = sessionId;
  return result;
}

// ---------------------------------------------------------------------------
// Onboarding chat: same machinery, scoped to the workspace instead of a
// project. The agent fills brand-kit.json through ordinary file edits; the
// onboarding page polls GET /api/brand-kit while the turn runs, so the brand
// sheet fills in live. Tools are narrower than a project chat: it can read
// the web and edit that one file, nothing else.
// ---------------------------------------------------------------------------

const BRAND_ALLOWED_TOOLS = [
  'Read(brand-kit.json)', 'Edit(brand-kit.json)', 'Write(brand-kit.json)',
  'WebFetch', 'WebSearch',
];

const BRAND_SYSTEM_PROMPT = `You are the onboarding assistant of Frame Studio. The user is filling in their Brand Kit; the page beside this chat shows the kit live and re-reads brand-kit.json (workspace root) while you work.

Your job: turn what the user says (colors, fonts, "get my brand from <site>", a creator they admire) into edits of brand-kit.json. Use WebFetch / WebSearch to read a site's actual colors and fonts (CSS, meta theme-color, Google Fonts links) instead of guessing; say what you found and where.

brand-kit.json schema (keep unknown keys; create the file if missing; write valid JSON; edit only the fields you learned, never wipe the user's manual edits):
{
  "colors": { "primary": "#RRGGBB", "secondary": "#RRGGBB", "accent": "#RRGGBB", "background": "#RRGGBB", "text": "#RRGGBB" },
  "fonts": { "heading": "Font name", "body": "Font name", "mono": "Font name" },
  "personalStyle": "short free text on tone and pacing",
  "inspirations": ["creator or channel", "..."],
  "defaultStyleId": "id of a folder in style-library/, optional",
  "targetPlatforms": ["youtube-long" | "youtube-shorts" | "tiktok" | "instagram-reels" | "instagram-feed"]
}
Colors are 6-digit hex. Fonts are Google Fonts family names when possible. Write to the file as soon as you have a value, one edit per discovery, so the page fills progressively. Do not set a "completed" key: the user finishes the onboarding themselves.

Reply in the user's language, in two or three short sentences: what you set, and what is still empty. Ask at most one question.`;

function brandHistoryPath(root) {
  return path.join(brandKitAssetsDir(root), 'chat.json');
}

export function getBrandHistory(root) {
  try {
    return JSON.parse(fs.readFileSync(brandHistoryPath(root), 'utf8'));
  } catch {
    return { sessionId: null, turns: [] };
  }
}

function saveBrandHistory(root, history) {
  const file = brandHistoryPath(root);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(history, null, 2));
}

export function startBrandChatTurn(root, message, onDone) {
  const history = getBrandHistory(root);
  const firstTurn = !history.sessionId;
  const sessionId = history.sessionId || crypto.randomUUID();

  let step;
  try {
    step = buildTurnStep({
      prompt: message,
      sessionId,
      firstTurn,
      root,
      allowedTools: BRAND_ALLOWED_TOOLS,
      systemPrompt: BRAND_SYSTEM_PROMPT,
    });
  } catch (e) {
    return { error: e && e.message ? e.message : 'failed to build chat turn' };
  }

  history.sessionId = sessionId;
  history.turns.push({ role: 'user', text: message, ts: Date.now() });
  saveBrandHistory(root, history);

  const result = startStepsJob(root, WORKSPACE_SLUG, 'chat', 'Brand Kit chat', [step], (job) => {
    const h = getBrandHistory(root);
    h.turns.push({
      role: 'agent',
      text: job.status === 'done' ? extractReply(job.lines) : `(${job.status}) ${job.lines.slice(-3).join(' ')}`,
      ts: Date.now(),
      jobId: job.id,
      status: job.status,
    });
    saveBrandHistory(root, h);
    if (typeof onDone === 'function') onDone(job);
  });
  // A rejected start (job already running) must not leave a dangling user turn.
  if (result.error) {
    const h = getBrandHistory(root);
    h.turns.pop();
    saveBrandHistory(root, h);
  }
  return result;
}
