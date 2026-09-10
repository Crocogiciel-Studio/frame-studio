#!/usr/bin/env node
// scripts/snapshot-project.mjs
// Copies a project's composition into .backup/<timestamp>/ before an agent
// touches it.
//
// Nothing under video-projects/ is tracked by git: an automatic change to
// index.html would have no way back. This net costs a few kilobytes and a
// fraction of a second, and it makes "send to the editor" recoverable — that's
// what lets you launch the agent without holding your breath.
//
// Usage: node scripts/snapshot-project.mjs <slug> [reason]

import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.dirname(import.meta.dirname);
const PROJECTS = path.join(ROOT, 'video-projects');

// What defines the edit. The renders and assets are not in it: heavy, and
// regenerable or untouched anyway.
const KEEP_FILES = ['index.html', 'meta.json', 'hyperframes.json', 'tokens.css', 'review.html'];
const KEEP_DIRS = ['compositions', 'cards'];

const slug = process.argv[2];
const reason = process.argv[3] || '';
if (!slug) {
  console.error('usage: node scripts/snapshot-project.mjs <slug> [reason]');
  process.exit(2);
}

const projDir = path.join(PROJECTS, slug);
if (!fs.existsSync(projDir)) {
  console.error(`unknown project: ${slug}`);
  process.exit(2);
}

const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
const dest = path.join(projDir, '.backup', stamp);
fs.mkdirSync(dest, { recursive: true });

let count = 0;
let bytes = 0;

for (const name of KEEP_FILES) {
  const src = path.join(projDir, name);
  if (!fs.existsSync(src)) continue;
  fs.copyFileSync(src, path.join(dest, name));
  bytes += fs.statSync(src).size;
  count++;
}

for (const dir of KEEP_DIRS) {
  const src = path.join(projDir, dir);
  if (!fs.existsSync(src)) continue;
  fs.cpSync(src, path.join(dest, dir), { recursive: true });
  for (const f of fs.readdirSync(src)) {
    const st = fs.statSync(path.join(src, f));
    if (st.isFile()) {
      bytes += st.size;
      count++;
    }
  }
}

if (reason) fs.writeFileSync(path.join(dest, 'REASON.txt'), reason + '\n');

console.log(`snapshot: ${count} file(s), ${(bytes / 1024).toFixed(0)} KB → ${path.relative(ROOT, dest)}`);
