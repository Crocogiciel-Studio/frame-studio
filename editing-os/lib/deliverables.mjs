// editing-os/lib/deliverables.mjs
// One project, several deliverables.
//
// A project is not a video: it's a shoot. From one rush come four or five
// different ads; from one YouTube video come several vertical formats. The
// `compositions/` folder already says so — demo-3d-maison carries three, with
// one render each.
//
// Hence the grouping: a deliverable is a render's base name, once the suffixes
// that only denote a VERSION of the same deliverable are removed (-v3, -master,
// -draft, a timestamp). "reel-v19-master.mp4" and "reel-v17.mp4" are two states
// of the "reel" deliverable; "b-comparatif.mp4" is another deliverable.
//
// The distinction is not cosmetic: pruning "the 3 most recent renders" of a
// project that carries five finished ads would throw away two. We prune the 3
// most recent OF EACH deliverable.

import path from 'node:path';

const MASTER_RE = /-master$/i;
// The version suffixes, stripped from right to left.
const VERSION_SUFFIXES = [
  /-master$/i,
  // v9, v9b: the letter marks a variant of the same version, not another deliverable
  /[-_]?v\d+[a-z]?$/i,
  /[-_](draft|standard|final|export|preview|publication)$/i,
  // "v2a-draft-06": the number FOLLOWING a version marker is one too.
  // We don't touch an isolated number — "ad-01" and "ad-02" stay two
  // different ads, not two versions of the same one.
  /[-_](draft|standard|final|export|preview|publication)[-_]\d{1,3}$/i,
  /_\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}$/,
  /-\d{8,}$/,
];

/** A render's base name: what's left once the version is removed. */
export function deliverableId(file, compositionNames = []) {
  let base = path.basename(String(file)).replace(/\.(mp4|webm|mov)$/i, '');

  // A composition that carries this prefix is authoritative: it's what
  // produced the render, and its name is the deliverable's name.
  const hit = compositionNames
    .filter((c) => base === c || base.startsWith(c + '-') || base.startsWith(c + '_'))
    .sort((a, b) => b.length - a.length)[0];
  if (hit) return hit;

  let changed = true;
  while (changed) {
    changed = false;
    for (const re of VERSION_SUFFIXES) {
      // separators left at the end of the name go with it: "name--v09" gives
      // "name", not "name--"
      const next = base.replace(re, '').replace(/[-_]+$/, '');
      if (next !== base && next.length) {
        base = next;
        changed = true;
      }
    }
  }
  return base || path.basename(String(file));
}

/**
 * Groups renders by deliverable, most recently touched first.
 * `renders` : [{ file, mtime, bytes, kind, durationMs, stale }]
 */
export function groupRenders(renders, compositionNames = []) {
  const byId = new Map();
  for (const r of renders || []) {
    // The final delivery stays attached to its deliverable: the file name in
    // renders/final/ is the same, only the folder changes.
    const id = deliverableId(r.file, compositionNames);
    if (!byId.has(id)) byId.set(id, []);
    byId.get(id).push(r);
  }

  const out = [];
  for (const [id, list] of byId) {
    const sorted = list.slice().sort((a, b) => b.mtime - a.mtime);
    const master = sorted.find((r) => MASTER_RE.test(
      path.basename(r.file).replace(/\.(mp4|webm|mov)$/i, '')
    ));
    const latest = master || sorted[0];
    out.push({
      id,
      renders: sorted,
      versions: sorted.length,
      bytes: sorted.reduce((n, r) => n + (r.bytes || 0), 0),
      lastTouched: sorted[0].mtime,
      latest: {
        file: latest.file,
        mtime: latest.mtime,
        bytes: latest.bytes,
        kind: latest.kind,
        durationMs: latest.durationMs,
        stale: !!latest.stale,
        master: !!master,
        // a render fresher than the master exists: the project page says so
        newerExists: !!master && sorted[0].file !== latest.file,
        newerFile: !!master && sorted[0].file !== latest.file ? sorted[0].file : null,
      },
    });
  }
  out.sort((a, b) => b.lastTouched - a.lastTouched);
  return out;
}
