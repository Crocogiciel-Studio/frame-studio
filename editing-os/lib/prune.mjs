// editing-os/lib/prune.mjs
// Pruning renders: keep only the last N of a project.
//
// A reel edited over 18 versions leaves 18 MP4s in renders/ — 175 MB for five
// projects, and above all a list you can no longer find anything in. The rule:
// keep the N most recent **of each deliverable**, and protect two things no
// matter what.
//
// Per deliverable, not per project: a project often carries several different
// videos — four ads from the same rush, several short formats from one long
// video. "Keep the 3 most recent of the project" would throw away finished
// deliverables. See deliverables.mjs.
//
//   1. The masters (-master.mp4): that's the published file, the one carrying
//      the output audio level. It's often older than the latest draft.
//   2. renders/final/: the delivery. It doesn't get recomputed.
//
// Nothing is deleted: the files go to the system Trash, so a slip of the hand
// is recoverable in two clicks.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { groupRenders } from './deliverables.mjs';

const DEFAULT_KEEP = 3;
const MASTER_RE = /-master\.(mp4|webm|mov)$/i;

/** What would go, without touching anything. */
export function planPrune(renders, keep = DEFAULT_KEEP, compositionNames = []) {
  const n = Math.max(1, Number(keep) || DEFAULT_KEEP);
  const groups = groupRenders(renders, compositionNames);

  const remove = [];
  const byDeliverable = [];
  let kept = 0;
  let protectedCount = 0;

  for (const g of groups) {
    const candidates = [];
    for (const r of g.renders) {
      if (r.file.startsWith('renders/final/') || MASTER_RE.test(r.file)) protectedCount++;
      else candidates.push(r);
    }
    candidates.sort((a, b) => b.mtime - a.mtime);
    const drop = candidates.slice(n);
    kept += candidates.slice(0, n).length;
    if (drop.length) {
      byDeliverable.push({
        id: g.id,
        removed: drop.length,
        bytes: drop.reduce((sum, r) => sum + (r.bytes || 0), 0),
      });
    }
    for (const r of drop) {
      remove.push({ file: r.file, bytes: r.bytes, mtime: r.mtime, kind: r.kind, deliverable: g.id });
    }
  }

  remove.sort((a, b) => b.mtime - a.mtime);
  return {
    keep: n,
    kept: kept + protectedCount,
    protected: protectedCount,
    deliverables: groups.length,
    byDeliverable,
    remove,
    freeBytes: remove.reduce((sum, r) => sum + (r.bytes || 0), 0),
  };
}

function trashDir() {
  const mac = path.join(os.homedir(), '.Trash');
  try {
    if (fs.statSync(mac).isDirectory()) return mac;
  } catch {
    /* not macOS */
  }
  const fallback = path.join(import.meta.dirname, '..', '.cache', 'trash');
  fs.mkdirSync(fallback, { recursive: true });
  return fallback;
}

function freeName(dir, base) {
  let name = base;
  let i = 2;
  while (fs.existsSync(path.join(dir, name))) {
    const ext = path.extname(base);
    name = `${base.slice(0, base.length - ext.length)} ${i}${ext}`;
    i++;
  }
  return path.join(dir, name);
}

/**
 * Applies the plan. Returns what moved and what resisted.
 * A render's .meta.json sidecar follows its MP4 — otherwise it's left orphaned.
 */
export function applyPrune(projDir, plan) {
  const dir = trashDir();
  const moved = [];
  const failed = [];

  for (const r of plan.remove) {
    const abs = path.join(projDir, r.file);
    try {
      fs.renameSync(abs, freeName(dir, `${path.basename(projDir)}__${path.basename(r.file)}`));
      moved.push(r.file);
    } catch (e) {
      failed.push({ file: r.file, error: e && e.message ? e.message : 'move failed' });
      continue;
    }
    const sidecar = abs.replace(/\.(mp4|webm|mov)$/i, '.meta.json');
    try {
      if (fs.existsSync(sidecar)) {
        fs.renameSync(sidecar, freeName(dir, `${path.basename(projDir)}__${path.basename(sidecar)}`));
      }
    } catch {
      /* the sidecar is just a duration cache */
    }
  }
  return { moved, failed, trash: dir, freedBytes: plan.freeBytes };
}
