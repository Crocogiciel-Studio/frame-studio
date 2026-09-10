// editing-os/lib/thumbs.mjs
// Render thumbnails: a still image (poster) and an animated loop (gif).
//
// Why server-side: the project grid has to say at a glance WHICH video it is. A
// <video> per card would decode five MP4s to show five images — so we extract
// one frame with ffmpeg, once, and cache it on disk.
//
// The cache is keyed by (file, mtime): a new render produces a new key, so
// there's nothing to invalidate by hand. Entries from a previous render are
// swept on the next generation for the same project.

import fs from 'node:fs';
import path from 'node:path';
import { execFile } from 'node:child_process';

import { ensureInfo } from './media-info.mjs';

const CACHE_DIR = path.join(import.meta.dirname, '..', '.cache', 'thumbs');

// One generation at a time per key: two cards requesting the same thumbnail on
// load must not launch two ffmpeg processes.
const inFlight = new Map();

function run(cmd, args, timeout) {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { timeout, maxBuffer: 4 * 1024 * 1024 }, (err, stdout) => {
      if (err) reject(err);
      else resolve(String(stdout || ''));
    });
  });
}

function ensureCacheDir() {
  fs.mkdirSync(CACHE_DIR, { recursive: true });
}

function safeKey(s) {
  return String(s).replace(/[^a-zA-Z0-9._-]+/g, '_');
}

// The duration comes from the same cache as the dimensions: one ffprobe per
// render serves the thumbnail and the format filter.
async function probeDuration(abs, mtime) {
  const info = await ensureInfo(abs, mtime);
  return info && info.dur ? info.dur : null;
}

// A reel's first shot is often a fade or an intro card: at 22% of the duration
// you're already into the substance, which makes the thumbnail recognizable. We
// stay bounded for very long renders.
function sampleTime(duration) {
  if (!duration) return 1.5;
  return Math.min(Math.max(duration * 0.22, 0.4), 30);
}

// Sweeps the thumbnails of a project that no longer match the current render.
// We keep EVERYTHING that carries the current render's stem, not just the file
// we just wrote: the poster and the loop share that stem and must not chase
// each other out.
function sweep(slug, keepStem) {
  let entries;
  try {
    entries = fs.readdirSync(CACHE_DIR);
  } catch {
    return;
  }
  const prefix = safeKey(slug) + '__';
  for (const name of entries) {
    if (!name.startsWith(prefix) || name.startsWith(keepStem + '.')) continue;
    try {
      fs.unlinkSync(path.join(CACHE_DIR, name));
    } catch {
      /* the cache is never critical */
    }
  }
}

/**
 * Path to a thumbnail, generated on demand then served from the cache.
 *
 * kind: 'poster' (jpg, one frame) or 'loop' (animated webp, ~2.4 s at 10 fps).
 * Returns the file's absolute path, or null if ffmpeg couldn't produce the
 * image (ffmpeg missing, unreadable render) — the caller then replies 404 and
 * the UI just shows the empty block.
 */
export function buildThumb(slug, render, kind) {
  // GIF and not animated WebP: Homebrew's ffmpeg is compiled without the webp
  // encoder, while the gif encoder is present everywhere. A 2.4 s loop at
  // 380 px weighs a few hundred KB — of no consequence locally.
  const ext = kind === 'loop' ? 'gif' : 'jpg';
  const stem = `${safeKey(slug)}__${safeKey(path.basename(render.file))}__${render.mtime}`;
  const out = path.join(CACHE_DIR, `${stem}.${ext}`);

  try {
    const st = fs.statSync(out);
    if (st.isFile() && st.size > 0) return Promise.resolve(out);
  } catch {
    /* not cached yet */
  }

  if (inFlight.has(out)) return inFlight.get(out);

  const job = (async () => {
    ensureCacheDir();
    const duration = await probeDuration(render.abs, render.mtime);
    const t = sampleTime(duration);
    const tmp = out + '.tmp.' + process.pid + '.' + ext;

    const args =
      kind === 'loop'
        ? [
            '-y', '-ss', String(t), '-t', '2.4', '-i', render.abs,
            '-an',
            // palettegen/paletteuse in one pass: without a dedicated palette, a
            // background gradient turns to noise in the GIF's 256 colors.
            '-filter_complex',
            'fps=10,scale=380:380:force_original_aspect_ratio=decrease:flags=lanczos,' +
              'split[a][b];[a]palettegen=max_colors=128[p];[b][p]paletteuse=dither=bayer:bayer_scale=3',
            '-loop', '0',
            tmp,
          ]
        : [
            '-y', '-ss', String(t), '-i', render.abs,
            '-frames:v', '1',
            '-vf', 'scale=520:520:force_original_aspect_ratio=decrease',
            '-q:v', '4',
            tmp,
          ];

    try {
      await run('ffmpeg', args, kind === 'loop' ? 90000 : 25000);
      fs.renameSync(tmp, out);
      sweep(slug, stem);
      return out;
    } catch {
      try { fs.unlinkSync(tmp); } catch { /* nothing to clean up */ }
      return null;
    } finally {
      inFlight.delete(out);
    }
  })();

  inFlight.set(out, job);
  return job;
}
