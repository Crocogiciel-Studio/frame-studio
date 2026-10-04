#!/usr/bin/env node
// scripts/apply-look.mjs
// Pins a look (style x Brand Kit x format) on a project: writes
// meta.json.look and a frozen look.css next to index.html.
//
// Same code path as the dashboard's "Look" panel (editing-os/lib/looks.mjs).
//
// Usage:
//   node scripts/apply-look.mjs <slug>                      re-apply the pinned look
//   node scripts/apply-look.mjs <slug> --style maison       pick a style (base id or my:<id>)
//   node scripts/apply-look.mjs <slug> --format 01-split-carte
//   node scripts/apply-look.mjs <slug> --no-brand           original palette, ignore brand-kit.json
//
// With no --style it takes the project's pinned look, else the style its
// scaffold names in meta.json, else the Brand Kit's default style.

import fs from 'node:fs';
import path from 'node:path';
import { writeProjectLook, readProjectLook, baseFolder, getCustomStyle, CUSTOM_PREFIX, isCustomId } from '../editing-os/lib/looks.mjs';
import { readBrandKit } from '../editing-os/lib/brand-kit.mjs';

const ROOT = path.dirname(import.meta.dirname);
const args = process.argv.slice(2);
const slug = args.find((a) => !a.startsWith('--'));
const flag = (name) => { const i = args.indexOf(`--${name}`); return i === -1 ? null : args[i + 1]; };

if (!slug) { console.error('Usage: node scripts/apply-look.mjs <slug> [--style id] [--format id] [--no-brand]'); process.exit(2); }
const projDir = path.join(ROOT, 'video-projects', slug);
if (!fs.existsSync(projDir)) { console.error(`No such project: video-projects/${slug}`); process.exit(1); }

let meta = {};
try { meta = JSON.parse(fs.readFileSync(path.join(projDir, 'meta.json'), 'utf8')); } catch { /* new project */ }
const pinned = readProjectLook(projDir);
const kit = readBrandKit(ROOT);

let style = flag('style') || (pinned && pinned.style);
if (!style && typeof meta.style === 'string') {
  const m = /^\d+-(.+)$/.exec(meta.style);
  style = m ? m[1] : meta.style;
}
if (!style && kit && kit.defaultStyleId) style = kit.defaultStyleId;
if (!style) { console.error('No style: pass --style <id> (see style-library/ or my-styles/).'); process.exit(1); }

const ok = isCustomId(style) ? !!getCustomStyle(ROOT, style.slice(CUSTOM_PREFIX.length)) : !!baseFolder(ROOT, style);
if (!ok) { console.error(`Unknown style: ${style}`); process.exit(1); }

const wantBrand = !args.includes('--no-brand') && (pinned ? pinned.brand : true);
const r = writeProjectLook(ROOT, projDir, {
  style,
  format: flag('format') || (pinned && pinned.format) || meta.format || null,
  brand: wantBrand && !!kit,
}, kit);
if (r.error) { console.error(r.error); process.exit(1); }

console.log(`look pinned on ${slug}: ${r.look.style}${r.look.styleVersion ? ' v' + r.look.styleVersion : ''}`
  + ` · brand ${r.look.brand ? 'applied' : 'off'}${wantBrand && !kit ? ' (no brand-kit.json yet)' : ''}`
  + ` · format ${r.look.format || '—'}`);
if (r.look.brand) console.log(`  roles recolored: ${r.coverage.roles.join(', ') || 'none'} · fonts: ${r.coverage.fonts.join(', ') || 'none'}`);
console.log('  wrote video-projects/' + slug + '/look.css (link it AFTER tokens.css, or inline it after the style\'s :root)');
