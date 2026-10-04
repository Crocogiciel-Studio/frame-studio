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
import { startStepsJob } from './jobs.mjs';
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
