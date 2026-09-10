// editing-os/lib/media-info.mjs
// A render's dimensions and duration, with an on-disk cache.
//
// The scanner never reads a media file: that's what lets it survey the whole
// workspace in a few milliseconds. But to filter projects by format (vertical /
// horizontal), the image size has to be known somewhere.
//
// The compromise: ffprobe runs ONCE per render, in the background after the
// scan, and the result is written to .cache/media-info.json. The scanner just
// does a synchronous read of that cache — if it doesn't know yet, the project
// is simply "format unknown" until the next survey.
//
// The key includes the mtime: a new render at the same path is re-probed.

import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';

const CACHE_DIR = path.join(import.meta.dirname, '..', '.cache');
const CACHE_FILE = path.join(CACHE_DIR, 'media-info.json');
const MAX_ENTRIES = 500;

let cache = null; // { [key]: { w, h, dur } }
let dirty = false;
const inFlight = new Map();

function load() {
  if (cache) return cache;
  try {
    const raw = fs.readFileSync(CACHE_FILE, 'utf8');
    const obj = JSON.parse(raw);
    cache = obj && typeof obj === 'object' ? obj : {};
  } catch {
    cache = {};
  }
  return cache;
}

function persist() {
  if (!dirty) return;
  dirty = false;
  const c = load();
  const keys = Object.keys(c);
  if (keys.length > MAX_ENTRIES) {
    for (const k of keys.slice(0, keys.length - MAX_ENTRIES)) delete c[k];
  }
  try {
    fs.mkdirSync(CACHE_DIR, { recursive: true });
    fs.writeFileSync(CACHE_FILE, JSON.stringify(c));
  } catch {
    /* the cache is never critical */
  }
}

function keyFor(abs, mtime) {
  return `${abs}|${mtime}`;
}

/** What we already know, without launching anything. null if never probed. */
export function readCached(abs, mtime) {
  const hit = load()[keyFor(abs, mtime)];
  return hit || null;
}

/**
 * Human-readable orientation from the dimensions. A perfect square is rare but
 * real (1:1 posts): we file it with horizontal on the filter side, while still
 * naming it correctly in the UI.
 */
export function orientationOf(info) {
  if (!info || !info.w || !info.h) return null;
  const r = info.w / info.h;
  if (r < 0.95) return 'vertical';
  if (r > 1.05) return 'horizontal';
  return 'square';
}

/** Displayable ratio: 9:16, 16:9, 1:1, 4:5… */
export function ratioLabel(info) {
  if (!info || !info.w || !info.h) return null;
  const g = (a, b) => (b ? g(b, a % b) : a);
  const d = g(info.w, info.h) || 1;
  let a = Math.round(info.w / d);
  let b = Math.round(info.h / d);
  // exotic ratios (1612:1080 after a crop) mean nothing to anyone: beyond two
  // digits we round onto the decimal ratio.
  if (a > 99 || b > 99) {
    const r = info.w / info.h;
    const known = [[9, 16], [16, 9], [1, 1], [4, 5], [3, 4], [4, 3], [2, 3], [3, 2], [21, 9]];
    let best = known[0];
    let bestErr = Infinity;
    for (const k of known) {
      const err = Math.abs(k[0] / k[1] - r);
      if (err < bestErr) { bestErr = err; best = k; }
    }
    a = best[0]; b = best[1];
  }
  return `${a}:${b}`;
}

function probe(abs) {
  return new Promise((resolve) => {
    execFile(
      'ffprobe',
      ['-v', 'error', '-select_streams', 'v:0', '-show_streams', '-show_format', '-of', 'json', abs],
      { timeout: 15000, maxBuffer: 4 * 1024 * 1024 },
      (err, stdout) => {
        if (err) { resolve(null); return; }
        try {
          const obj = JSON.parse(String(stdout));
          const st = (obj.streams || [])[0];
          if (!st || !st.width || !st.height) { resolve(null); return; }
          let w = Number(st.width);
          let h = Number(st.height);
          // A video shot on a phone carries its dimensions flat and its
          // rotation alongside: without this, a vertical reel would pass for 16:9.
          let rot = 0;
          for (const sd of st.side_data_list || []) {
            if (typeof sd.rotation === 'number') rot = sd.rotation;
          }
          if (st.tags && st.tags.rotate) rot = Number(st.tags.rotate) || rot;
          if (Math.abs(rot) === 90 || Math.abs(rot) === 270) { const t = w; w = h; h = t; }
          const dur = parseFloat((obj.format && obj.format.duration) || st.duration || '');
          resolve({ w, h, dur: Number.isFinite(dur) && dur > 0 ? dur : null });
        } catch {
          resolve(null);
        }
      }
    );
  });
}

/** Probes if needed, caches, returns the info (or null). */
export function ensureInfo(abs, mtime) {
  const key = keyFor(abs, mtime);
  const hit = load()[key];
  if (hit) return Promise.resolve(hit);
  if (inFlight.has(key)) return inFlight.get(key);

  const job = probe(abs).then((info) => {
    inFlight.delete(key);
    if (!info) return null;
    load()[key] = info;
    dirty = true;
    persist();
    return info;
  });
  inFlight.set(key, job);
  return job;
}
