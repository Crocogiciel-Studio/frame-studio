// editing-os/lib/agent-runtime.mjs
//
// Headless CLI abstraction for chat turns. One spawn per turn, not a
// long-lived process: multi-turn continuity comes from the CLI's own on-disk
// session store, via --session-id (first turn) / --resume (later turns). We
// never re-inject prior turns ourselves.
//
// Claude Code flags here were confirmed against `claude --help` directly
// (--resume, --session-id, --permission-mode, --allowedTools, --add-dir,
// --output-format all present as of this writing). CLIs change — re-check
// before trusting this file blindly on a later date.
//
// Codex is NOT implemented. It wasn't installed in the environment this was
// built in, so its non-interactive / resume / sandbox flag names are
// unverified. Confirm against `codex --help` / `codex exec --help` (or
// current docs) before adding a branch — do not guess at flags here.

import { spawnSync } from 'node:child_process';

let cachedBackends = null;

function hasCli(cmd) {
  try {
    const r = spawnSync(cmd, ['--version'], { stdio: 'ignore' });
    return r.status === 0;
  } catch {
    return false;
  }
}

export function detectBackends() {
  if (!cachedBackends) {
    cachedBackends = { claude: hasCli('claude'), codex: hasCli('codex') };
  }
  return cachedBackends;
}

/** Workspace-level choice, auto-detect order claude -> codex. No per-project override (v1). */
export function getActiveBackend() {
  const backends = detectBackends();
  if (backends.claude) return 'claude';
  if (backends.codex) return 'codex';
  return null;
}

/**
 * Builds a jobs.mjs-shaped step for one chat turn, scoped to a project
 * directory (cwd: 'project' — jobs.mjs resolves that to video-projects/<slug>).
 */
export function buildTurnStep({ backend, prompt, sessionId, firstTurn, root, allowedTools, timeoutMs, systemPrompt, cwd }) {
  const be = backend || getActiveBackend();

  if (be === 'claude') {
    return {
      cmd: 'claude',
      args: [
        '-p', prompt,
        firstTurn ? '--session-id' : '--resume', sessionId,
        '--permission-mode', 'acceptEdits',
        '--allowedTools', ...(allowedTools || []),
        '--add-dir', root,
        '--output-format', 'json',
        ...(systemPrompt ? ['--append-system-prompt', systemPrompt] : []),
      ],
      cwd: cwd || 'project',
      label: 'chat turn',
      timeoutMs: timeoutMs || 10 * 60 * 1000,
    };
  }

  if (be === 'codex') {
    throw new Error(
      'Codex backend is not implemented yet — verify `codex exec`/resume/sandbox flags ' +
      'against current docs before wiring it up (see the comment at the top of this file).'
    );
  }

  throw new Error('No supported CLI backend found (claude or codex). Install one and retry.');
}
