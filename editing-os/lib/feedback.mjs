// editing-os/lib/feedback.mjs
// Review feedback, written into the project.
//
// Before: the feedback lived in the browser's localStorage, and the only way
// to get it here was "Copy for Claude" then a manual paste. A browser change,
// a cleared cache, a closed session, and the v14 feedback existed nowhere
// anymore.
//
// Now: one file per render, in `video-projects/<slug>/review/`. Any session
// reads them without copy-paste, and we keep the history version by version —
// which lets you see what keeps coming back.

import fs from 'node:fs';
import path from 'node:path';

const NOTE_CAP = 500;

function reviewDir(projDir) {
  return path.join(projDir, 'review');
}

// The file name follows the render: notes on v17 make no sense on v18, the
// timecodes have moved.
function fileFor(projDir, render) {
  const base = path.basename(String(render || 'render')).replace(/\.(mp4|webm|mov)$/i, '');
  const safe = base.replace(/[^a-zA-Z0-9._-]+/g, '-');
  return path.join(reviewDir(projDir), `${safe}.json`);
}

function readJSON(abs) {
  try {
    const st = fs.statSync(abs);
    if (!st.isFile() || st.size > 512 * 1024) return null;
    return JSON.parse(fs.readFileSync(abs, 'utf8'));
  } catch {
    return null;
  }
}

/** All of a project's feedback, most recently touched first. */
export function readFeedback(projDir) {
  const dir = reviewDir(projDir);
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }
  const out = [];
  for (const e of entries) {
    if (!e.isFile() || !e.name.endsWith('.json')) continue;
    const abs = path.join(dir, e.name);
    const obj = readJSON(abs);
    if (!obj || !Array.isArray(obj.notes)) continue;
    out.push({
      file: `review/${e.name}`,
      render: obj.render || e.name.replace(/\.json$/, ''),
      updatedAt: obj.updatedAt || 0,
      done: !!obj.done,
      notes: obj.notes
        .filter((n) => n && typeof n.txt === 'string')
        .map((n) => ({ t: Number(n.t) || 0, txt: String(n.txt).slice(0, 2000) })),
    });
  }
  out.sort((a, b) => b.updatedAt - a.updatedAt);
  return out;
}

/** What the grid shows: how many notes are still to handle. */
export function feedbackSummary(projDir) {
  const all = readFeedback(projDir);
  let open = 0;
  let total = 0;
  for (const f of all) {
    total += f.notes.length;
    if (!f.done) open += f.notes.length;
  }
  return { open, total, files: all.length };
}

/**
 * Writes a render's feedback. Adding a note to a batch already marked handled
 * reopens it: otherwise a note that arrived afterward would vanish silently.
 */
export function writeFeedback(projDir, render, notes) {
  const abs = fileFor(projDir, render);
  const prev = readJSON(abs);
  const clean = (Array.isArray(notes) ? notes : [])
    .slice(0, NOTE_CAP)
    .filter((n) => n && typeof n.txt === 'string' && n.txt.trim())
    .map((n) => ({ t: Math.max(0, Number(n.t) || 0), txt: String(n.txt).trim().slice(0, 2000) }))
    .sort((a, b) => a.t - b.t);

  const changed = !prev || JSON.stringify(prev.notes || []) !== JSON.stringify(clean);
  const body = {
    project: path.basename(projDir),
    render: String(render || ''),
    updatedAt: Date.now(),
    done: changed ? false : !!(prev && prev.done),
    notes: clean,
  };
  fs.mkdirSync(reviewDir(projDir), { recursive: true });
  fs.writeFileSync(abs, JSON.stringify(body, null, 2) + '\n');
  return body;
}

/** Marks a batch handled (or reopens it). */
export function setFeedbackDone(projDir, render, done) {
  const abs = fileFor(projDir, render);
  const prev = readJSON(abs);
  if (!prev) return null;
  prev.done = !!done;
  prev.updatedAt = Date.now();
  fs.writeFileSync(abs, JSON.stringify(prev, null, 2) + '\n');
  return prev;
}
