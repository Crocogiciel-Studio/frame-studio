// editing-os/lib/looks.mjs
//
// A LOOK = style x brand x (format). This module is the one place that knows
// how to turn those three into concrete CSS.
//
//   style   a folder of cards in style-library/NN-slug/ whose colors and fonts
//           all live in its tokens.css variables, OR a "custom style" in
//           my-styles/<id>/ (a base style + versioned token overrides)
//   brand   brand-kit.json (colors: primary/secondary/accent/background/text,
//           fonts: heading/body/mono)
//
// Each style declares in brand-map.json which of ITS variables play which brand
// role (a style names its tokens its own way: Vox's `--yellow` is blue). Applying
// the brand = overriding those variables, plus every value derived from the
// same colors (rgba() tints, "r, g, b" triplets, aliases), plus the hex values
// hardcoded inside cards. The result is a small `:root { ... }` override that is
// either injected into a card preview or frozen into a project as look.css.

import fs from 'node:fs';
import path from 'node:path';

export const ROLES = ['primary', 'secondary', 'accent', 'background', 'text'];
export const FONT_ROLES = ['heading', 'body', 'mono'];
const HEX6 = /^#[0-9a-fA-F]{6}$/;

// ---------------------------------------------------------------------------
// colors
// ---------------------------------------------------------------------------

export function hexToRgb(hex) {
  const h = hex.replace('#', '');
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

export function rgbToHex(rgb) {
  return '#' + rgb.map((c) => Math.max(0, Math.min(255, Math.round(c))).toString(16).padStart(2, '0')).join('').toUpperCase();
}

/** t > 0 mixes toward white, t < 0 toward black. */
export function lighten(hex, t) {
  if (!t) return hex.toUpperCase();
  const rgb = hexToRgb(hex);
  return rgbToHex(rgb.map((c) => (t > 0 ? c + (255 - c) * t : c * (1 + t))));
}

// ---------------------------------------------------------------------------
// tokens
// ---------------------------------------------------------------------------

/** Every `--name: value;` of a tokens.css, in order; a later declaration wins. */
export function parseTokens(css) {
  const clean = String(css).replace(/\/\*[\s\S]*?\*\//g, '');
  const out = new Map();
  const re = /(--[\w-]+)\s*:\s*([^;{}]+);/g;
  let m;
  while ((m = re.exec(clean))) out.set(m[1], m[2].trim());
  return out;
}

function readJSON(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; }
}

function libDir(root) { return path.join(root, 'style-library'); }
function myDir(root) { return path.join(root, 'my-styles'); }

/** style id ("maison") -> folder name ("10-maison"), or null. */
export function baseFolder(root, id) {
  let entries = [];
  try { entries = fs.readdirSync(libDir(root), { withFileTypes: true }); } catch { return null; }
  for (const e of entries) {
    const m = e.isDirectory() && /^\d+-(.+)$/.exec(e.name);
    if (m && m[1] === id) return e.name;
  }
  return null;
}

export const CUSTOM_PREFIX = 'my:';

export function isCustomId(id) { return typeof id === 'string' && id.startsWith(CUSTOM_PREFIX); }

// ---------------------------------------------------------------------------
// custom styles: my-styles/<id>/style.json + versions/v<N>.json
// ---------------------------------------------------------------------------

function customFile(root, id) { return path.join(myDir(root), id, 'style.json'); }
function versionFile(root, id, v) { return path.join(myDir(root), id, 'versions', `v${v}.json`); }

export function listCustomStyles(root) {
  let entries = [];
  try { entries = fs.readdirSync(myDir(root), { withFileTypes: true }); } catch { return []; }
  const out = [];
  for (const e of entries) {
    if (!e.isDirectory()) continue;
    const meta = readJSON(customFile(root, e.name));
    if (meta && meta.id === e.name) out.push(meta);
  }
  return out.sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
}

export function getCustomStyle(root, id) {
  return readJSON(customFile(root, id));
}

export function getCustomVersion(root, id, v) {
  return readJSON(versionFile(root, id, v));
}

function slugify(s) {
  return String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'style';
}

/** Duplicates a base style as "my style": no card is copied, only a pointer + versioned overrides. */
export function forkStyle(root, baseId, name) {
  if (!baseFolder(root, baseId)) return { error: `unknown base style: ${baseId}` };
  let id = slugify(name || `my-${baseId}`);
  let n = 2;
  while (fs.existsSync(path.join(myDir(root), id))) id = `${slugify(name || `my-${baseId}`)}-${n++}`;
  const meta = {
    id,
    name: String(name || `My ${baseId}`).trim().slice(0, 60),
    extends: baseId,
    current: 1,
    createdAt: new Date().toISOString(),
    versions: [{ v: 1, createdAt: new Date().toISOString(), note: `Forked from ${baseId}` }],
  };
  fs.mkdirSync(path.join(myDir(root), id, 'versions'), { recursive: true });
  fs.writeFileSync(versionFile(root, id, 1), JSON.stringify({ vars: {} }, null, 2));
  fs.writeFileSync(customFile(root, id), JSON.stringify(meta, null, 2));
  return { style: meta };
}

/** Appends a version holding the full set of overrides; the previous ones are kept. */
export function saveCustomVersion(root, id, vars, note) {
  const meta = getCustomStyle(root, id);
  if (!meta) return { error: `unknown custom style: ${id}` };
  const clean = {};
  for (const [k, v] of Object.entries(vars || {})) {
    if (/^--[\w-]+$/.test(k) && typeof v === 'string' && v.length < 200 && !/[;{}]/.test(v)) clean[k] = v.trim();
  }
  const v = Math.max(...meta.versions.map((x) => x.v)) + 1;
  fs.writeFileSync(versionFile(root, id, v), JSON.stringify({ vars: clean }, null, 2));
  meta.versions.push({ v, createdAt: new Date().toISOString(), note: String(note || '').trim().slice(0, 120) });
  meta.current = v;
  fs.writeFileSync(customFile(root, id), JSON.stringify(meta, null, 2));
  return { style: meta, version: v };
}

/** Makes an earlier version current again (history is never rewritten). */
export function setCurrentVersion(root, id, v) {
  const meta = getCustomStyle(root, id);
  if (!meta || !meta.versions.some((x) => x.v === v)) return { error: 'unknown version' };
  meta.current = v;
  fs.writeFileSync(customFile(root, id), JSON.stringify(meta, null, 2));
  return { style: meta };
}

// ---------------------------------------------------------------------------
// resolution
// ---------------------------------------------------------------------------

function readBaseTokens(root, folder) {
  try { return parseTokens(fs.readFileSync(path.join(libDir(root), folder, 'tokens.css'), 'utf8')); } catch { return new Map(); }
}

/** The style's brand-map.json, normalised so every entry is { var, lighten }. */
export function readBrandMap(root, folder) {
  const raw = readJSON(path.join(libDir(root), folder, 'brand-map.json'));
  if (!raw) return null;
  const norm = (list) => (Array.isArray(list) ? list : []).map((it) =>
    (typeof it === 'string'
      ? { var: it, lighten: 0 }
      : { var: it.var || null, hex: it.hex || null, lighten: Number(it.lighten) || 0 }));
  const colors = {};
  for (const r of ROLES) colors[r] = norm(raw.colors && raw.colors[r]);
  const fonts = {};
  for (const r of FONT_ROLES) fonts[r] = norm(raw.fonts && raw.fonts[r]).map((x) => x.var);
  return { colors, fonts };
}

const GENERIC = new Set(['#FFFFFF', '#000000']);

function buildSwapIndex(pairs) {
  const hex = new Map();
  const rgb = new Map();
  for (const [from, to] of pairs) {
    if (GENERIC.has(from.toUpperCase())) continue; // swapping every white/black in a card would recolor too much
    const k = from.toUpperCase();
    if (hex.has(k)) continue;
    hex.set(k, to.toUpperCase());
    rgb.set(hexToRgb(from).join(','), hexToRgb(to).join(', '));
  }
  return { hex, rgb };
}

/** One pass, so a swap's output can never be swapped again. */
export function swapColors(text, idx) {
  if (!idx.hex.size) return text;
  let out = String(text).replace(/#[0-9a-fA-F]{6}(?![0-9a-fA-F])/g, (m) => idx.hex.get(m.toUpperCase()) || m);
  out = out.replace(/(rgba?\(\s*)(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(?=\s*[,)])/g,
    (m, pre, r, g, b) => { const to = idx.rgb.get(`${r},${g},${b}`); return to ? pre + to : m; });
  const t = /^\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*$/.exec(out);
  if (t) { const to = idx.rgb.get(`${t[1]},${t[2]},${t[3]}`); if (to) return to; }
  return out;
}

function fontValue(original, name) {
  const rest = String(original || '').split(',').slice(1).join(',').trim();
  return `"${name}"${rest ? ', ' + rest : ', system-ui, sans-serif'}`;
}

function fontImportUrl(name) {
  return `https://fonts.googleapis.com/css2?family=${encodeURIComponent(name).replace(/%20/g, '+')}:wght@300;400;500;600;700;800;900&display=swap`;
}

/**
 * Resolves a look spec { style, version?, brand } against a Brand Kit.
 * Returns the override variables, the color swap index (for hardcoded card
 * colors) and the font imports, plus what was and wasn't covered.
 */
export function resolveLook(root, spec, kit) {
  let baseId = spec.style;
  let customVars = {};
  let custom = null;
  if (isCustomId(spec.style)) {
    custom = getCustomStyle(root, spec.style.slice(CUSTOM_PREFIX.length));
    if (!custom) return { error: `unknown custom style: ${spec.style}` };
    baseId = custom.extends;
    const v = spec.version || custom.current;
    const ver = getCustomVersion(root, custom.id, v);
    if (!ver) return { error: `unknown version v${v} of ${custom.id}` };
    customVars = ver.vars || {};
  }
  const folder = baseFolder(root, baseId);
  if (!folder) return { error: `unknown style: ${baseId}` };

  const tokens = readBaseTokens(root, folder);
  const overrides = {};
  for (const [k, v] of Object.entries(customVars)) { tokens.set(k, v); overrides[k] = v; }

  const pairs = [];
  const fontImports = [];
  const brandOn = !!(spec.brand && kit);
  let coverage = { roles: [], fonts: [] };

  if (brandOn) {
    const map = readBrandMap(root, folder);
    const kc = (kit && kit.colors) || {};
    const brandColor = (role) => {
      const chain = { secondary: ['secondary', 'primary'], accent: ['accent', 'secondary', 'primary'] }[role] || [role];
      for (const r of chain) if (HEX6.test(kc[r] || '')) return kc[r].toUpperCase();
      return null;
    };
    if (map) {
      for (const role of ROLES) {
        const base = brandColor(role);
        if (!base) continue;
        let hit = false;
        for (const item of map.colors[role]) {
          // { var } overrides a token; { hex } only recolors a literal that tokens don't carry
          const orig = item.var ? tokens.get(item.var) : item.hex;
          if (!orig || !HEX6.test(orig)) continue;
          const to = lighten(base, item.lighten);
          if (item.var) overrides[item.var] = to;
          pairs.push([orig, to]);
          hit = true;
        }
        if (hit) coverage.roles.push(role);
      }
      const kf = (kit && kit.fonts) || {};
      for (const role of FONT_ROLES) {
        const name = typeof kf[role] === 'string' ? kf[role].trim() : '';
        if (!name || !map.fonts[role].length) continue;
        for (const v of map.fonts[role]) overrides[v] = fontValue(tokens.get(v), name);
        fontImports.push(fontImportUrl(name));
        coverage.fonts.push(role);
      }
    }
  }

  const swaps = buildSwapIndex(pairs);
  // everything DERIVED from a swapped color: tints, triplets, aliases, gradients
  for (const [k, v] of tokens) {
    if (k in overrides) continue;
    const next = swapColors(v, swaps);
    if (next !== v) overrides[k] = next;
  }

  return { baseId, folder, custom, version: custom ? (spec.version || custom.current) : null, overrides, swaps, fontImports, brandApplied: brandOn && coverage.roles.length > 0, coverage };
}

/** The override stylesheet. Empty string when the look changes nothing. */
export function lookCss(look) {
  const decls = Object.entries(look.overrides).map(([k, v]) => `  ${k}: ${v};`);
  if (!decls.length && !look.fontImports.length) return '';
  const imports = look.fontImports.map((u) => `@import url("${u}");`).join('\n');
  return `${imports}${imports ? '\n' : ''}:root {\n${decls.join('\n')}\n}\n`;
}

/**
 * Serves a library card under a look: base href so its relative tokens.css and
 * assets still resolve, the override stylesheet last in <head>, and the hex
 * colors hardcoded in the card swapped like the variables were.
 */
export function applyLookToHtml(html, look, baseHref) {
  let out = swapColors(html, look.swaps);
  const css = lookCss(look);
  const inject = (baseHref ? `<base href="${baseHref}">` : '') + (css ? `<style id="look-override">\n${css}</style>` : '');
  if (!inject) return out;
  if (/<\/head>/i.test(out)) return out.replace(/<\/head>/i, inject + '</head>');
  return inject + out;
}

// ---------------------------------------------------------------------------
// audit: how much of a style does the brand NOT reach?
// ---------------------------------------------------------------------------

const auditCache = new Map();

/**
 * Cards of a style carrying a hardcoded color the brand map can't reach (not a
 * mapped value, not white/black/gray). Cached per style folder + brand-map mtime.
 */
export function auditStyle(root, baseId) {
  const folder = baseFolder(root, baseId);
  if (!folder) return null;
  const dir = path.join(libDir(root), folder);
  const mapStat = (() => { try { return fs.statSync(path.join(dir, 'brand-map.json')).mtimeMs; } catch { return 0; } })();
  const key = `${folder}:${mapStat}`;
  if (auditCache.has(key)) return auditCache.get(key);

  const tokens = readBaseTokens(root, folder);
  const map = readBrandMap(root, folder);
  const mapped = new Set();
  if (map) for (const role of ROLES) for (const it of map.colors[role]) {
    const v = it.var ? tokens.get(it.var) : it.hex;
    if (v && HEX6.test(v)) mapped.add(v.toUpperCase());
  }
  const files = [];
  (function walk(d) {
    let es = [];
    try { es = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of es) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith('.html') && p.includes(`${path.sep}cards${path.sep}`)) files.push(p);
    }
  })(dir);

  const offBrand = [];
  for (const f of files) {
    let html = '';
    try { html = fs.readFileSync(f, 'utf8'); } catch { continue; }
    const found = new Set();
    for (const m of html.matchAll(/#[0-9a-fA-F]{6}(?![0-9a-fA-F])/g)) {
      const hex = m[0].toUpperCase();
      const [r, g, b] = hexToRgb(hex);
      if (r === g && g === b) continue;
      if (mapped.has(hex)) continue;
      found.add(hex);
    }
    if (found.size) offBrand.push({ file: path.relative(root, f), colors: [...found].slice(0, 6) });
  }
  const result = { folder, total: files.length, offBrand: offBrand.length, hasMap: !!map, sample: offBrand.slice(0, 8) };
  auditCache.set(key, result);
  return result;
}

// ---------------------------------------------------------------------------
// project look: meta.json.look + a frozen look.css
// ---------------------------------------------------------------------------

export function readProjectLook(projDir) {
  const meta = readJSON(path.join(projDir, 'meta.json'));
  return meta && meta.look && typeof meta.look === 'object' ? meta.look : null;
}

/**
 * Pins a look on a project: writes meta.json.look and a frozen look.css.
 * The CSS is generated NOW and kept, so editing the style or the Brand Kit
 * later never silently changes a video already in production; re-applying is
 * an explicit action.
 */
export function writeProjectLook(root, projDir, spec, kit) {
  const look = resolveLook(root, spec, kit);
  if (look.error) return { error: look.error };
  const metaFile = path.join(projDir, 'meta.json');
  const meta = readJSON(metaFile) || {};
  const pinned = {
    style: spec.style,
    styleVersion: look.version,
    format: spec.format || (meta.look && meta.look.format) || meta.format || null,
    brand: !!spec.brand,
    appliedAt: new Date().toISOString(),
  };
  meta.look = pinned;
  // The project's own tokens.css (a reel scaffold redeclares --jaune, --or, ...):
  // anything in it that carries a recolored value follows the brand too.
  try {
    const own = parseTokens(fs.readFileSync(path.join(projDir, 'tokens.css'), 'utf8'));
    for (const [k, v] of own) {
      if (k in look.overrides) continue;
      const next = swapColors(v, look.swaps);
      if (next !== v) look.overrides[k] = next;
    }
  } catch { /* no project tokens.css */ }
  const css = lookCss(look);
  fs.writeFileSync(path.join(projDir, 'look.css'),
    `/* Generated by Frame Studio — look: ${pinned.style}${look.version ? ' v' + look.version : ''}${pinned.brand ? ' + Brand Kit' : ''}. Re-apply from the project page, do not hand-edit. */\n${css}`);
  fs.writeFileSync(metaFile, JSON.stringify(meta, null, 2));
  return { look: pinned, coverage: look.coverage };
}
