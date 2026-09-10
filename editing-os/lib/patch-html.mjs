// editing-os/lib/patch-html.mjs
// Write an edit into a composition's source.
//
// It's the risky part of the visual editor: we modify a file no one reviews
// before the render. Three stances to keep it safe.
//
//  1. We never reformat the document. We replace slices of text located by
//     their position, the rest of the file comes back out byte for byte
//     identical — a diff shows only what changed.
//  2. We target by `id`, and an id that is not unique fails the edit rather
//     than modifying the wrong element.
//  3. Every write is re-read and verified: if the expected value is not there
//     afterward, we return an error instead of a silent success.
//
// Two places to put a value, and they are not interchangeable:
//   - the attributes (`data-start`, `data-duration`) carry the TIMING;
//   - the CSS rule `#id { }` carries the base GEOMETRY.
// A property animated by GSAP belongs to neither: the timeline rewrites it on
// every frame. The editor detects it browser-side and refuses to touch it —
// see editor.js.

import fs from 'node:fs';

/** All the opening-tag positions carrying this id. */
function findTags(html, id) {
  const hits = [];
  const re = /<([a-zA-Z][\w-]*)\b([^>]*)>/g;
  let m;
  while ((m = re.exec(html))) {
    const attrs = m[2];
    // `(^|\s)id` and not `\bid`: HyperFrames stamps a `data-hf-id` on every
    // element, and a word boundary confuses it with the `id` attribute.
    const idm = /(^|\s)id\s*=\s*("([^"]*)"|'([^']*)')/.exec(attrs);
    if (!idm) continue;
    const val = idm[3] !== undefined ? idm[3] : idm[4];
    if (val === id) hits.push({ start: m.index, end: m.index + m[0].length, tag: m[1], attrs, raw: m[0] });
  }
  return hits;
}

function escapeAttr(v) {
  return String(v).replace(/&/g, '&amp;').replace(/"/g, '&quot;');
}

/**
 * Sets (or replaces) attributes on the opening tag of `id`.
 * A null value removes the attribute.
 */
export function setAttributes(html, id, attrs) {
  const hits = findTags(html, id);
  if (!hits.length) throw new Error(`element not found: #${id}`);
  if (hits.length > 1) throw new Error(`id not unique in the file: #${id} (${hits.length} occurrences)`);

  const hit = hits[0];
  let open = hit.raw;
  // we work on the tag alone, never on the whole document
  const selfClosing = /\/>$/.test(open);
  let inner = open.slice(1 + hit.tag.length, open.length - (selfClosing ? 2 : 1));

  for (const [name, value] of Object.entries(attrs)) {
    const re = new RegExp(`\\s${name.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\\\$&')}\\s*=\\s*("[^"]*"|'[^']*')`, 'i');
    if (value === null || value === undefined) {
      inner = inner.replace(re, '');
      continue;
    }
    const attr = `${name}="${escapeAttr(value)}"`;
    if (re.test(inner)) inner = inner.replace(re, ' ' + attr);
    else inner = inner.replace(/\s*$/, '') + ' ' + attr;
  }

  const rebuilt = `<${hit.tag}${inner}${selfClosing ? ' />' : '>'}`;
  return html.slice(0, hit.start) + rebuilt + html.slice(hit.end);
}

/** The content of the document's last <style> block, with its bounds. */
function lastStyleBlock(html) {
  const re = /<style\b[^>]*>([\s\S]*?)<\/style>/gi;
  let last = null;
  let m;
  while ((m = re.exec(html))) {
    last = { open: m.index + m[0].indexOf('>') + 1, close: m.index + m[0].length - '</style>'.length };
  }
  return last;
}

/** The bounds of the rule `selector { ... }` in a CSS block, or null. */
function findRule(css, selector) {
  // the selector must stand alone before the brace: `#card {` and not
  // `#card .title {`, which targets something else
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`(^|[}\\n;])\\s*${esc}\\s*\\{([^}]*)\\}`, 'm');
  const m = re.exec(css);
  if (!m) return null;
  const bodyStart = m.index + m[0].indexOf('{') + 1;
  const bodyEnd = m.index + m[0].length - 1;
  return { bodyStart, bodyEnd, body: m[2] };
}

function mergeDeclarations(body, props) {
  let out = body;
  for (const [prop, value] of Object.entries(props)) {
    const re = new RegExp(`(^|;|\\n)\\s*${prop.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\\\$&')}\\s*:[^;}]*;?`, 'i');
    if (value === null || value === undefined) {
      out = out.replace(re, '$1');
      continue;
    }
    const decl = `${prop}: ${value};`;
    if (re.test(out)) out = out.replace(re, `$1 ${decl}`);
    else out = out.replace(/\s*$/, '') + `\n  ${decl}\n`;
  }
  return out;
}

/**
 * Sets CSS properties on the `#id` rule. The rule is created at the end of the
 * last <style> block if it doesn't exist — so after the existing rules, which
 * makes it win at equal specificity.
 */
export function setCssProps(html, id, props) {
  const block = lastStyleBlock(html);
  if (!block) throw new Error('no <style> block in this file');

  const css = html.slice(block.open, block.close);
  const selector = `#${id}`;
  const rule = findRule(css, selector);

  let nextCss;
  if (rule) {
    const merged = mergeDeclarations(rule.body, props);
    nextCss = css.slice(0, rule.bodyStart) + merged + css.slice(rule.bodyEnd);
  } else {
    const decls = Object.entries(props)
      .filter(([, v]) => v !== null && v !== undefined)
      .map(([p, v]) => `  ${p}: ${v};`)
      .join('\n');
    if (!decls) return html;
    nextCss = css.replace(/\s*$/, '') +
      `\n\n/* edit from the hub */\n${selector} {\n${decls}\n}\n`;
  }
  return html.slice(0, block.open) + nextCss + html.slice(block.close);
}

/**
 * Sets properties in the tag's `style=` attribute, merging with what's already
 * there.
 *
 * Why here and not in a `#id { }` rule: an inline declaration ALWAYS wins
 * against an id rule. Compositions often put a `style="…"` on the element; an
 * edit written into the stylesheet silently lost there — the preview moved (it
 * writes `el.style`), the render didn't, and the UI reported "written" anyway.
 * So we write at exactly the level the preview writes.
 */
export function setInlineStyle(html, id, props) {
  const hits = findTags(html, id);
  if (!hits.length) throw new Error(`element not found: #${id}`);
  if (hits.length > 1) throw new Error(`id not unique in the file: #${id} (${hits.length} occurrences)`);

  const cur = /(^|\s)style\s*=\s*("([^"]*)"|'([^']*)')/.exec(hits[0].attrs);
  const raw = cur ? (cur[3] !== undefined ? cur[3] : cur[4]) : '';

  const decls = [];
  raw.split(';').forEach((chunk) => {
    const i = chunk.indexOf(':');
    if (i < 0) return;
    const name = chunk.slice(0, i).trim();
    const value = chunk.slice(i + 1).trim();
    if (name) decls.push([name, value]);
  });

  for (const [prop, value] of Object.entries(props)) {
    const at = decls.findIndex((d) => d[0].toLowerCase() === prop.toLowerCase());
    if (value === null || value === undefined) {
      if (at >= 0) decls.splice(at, 1);
      continue;
    }
    if (at >= 0) decls[at][1] = String(value);
    else decls.push([prop, String(value)]);
  }

  const next = decls.map(([n, v]) => `${n}: ${v}`).join('; ');
  return setAttributes(html, id, { style: next ? next + ';' : null });
}

/**
 * Applies a batch of edits to a file, then re-reads to verify.
 * edits : [{ id, attrs?: {...}, css?: {...} }]
 * Returns { changed, applied: [...] } or throws.
 */
export function applyEdits(absFile, edits) {
  const before = fs.readFileSync(absFile, 'utf8');
  let html = before;
  const applied = [];

  for (const e of edits) {
    if (!e || !e.id) throw new Error('edit without an id');
    if (e.attrs && Object.keys(e.attrs).length) {
      html = setAttributes(html, e.id, e.attrs);
      applied.push({ id: e.id, attrs: Object.keys(e.attrs) });
    }
    if (e.css && Object.keys(e.css).length) {
      html = setInlineStyle(html, e.id, e.css);
      applied.push({ id: e.id, css: Object.keys(e.css) });
    }
  }

  if (html === before) return { changed: false, applied: [] };
  fs.writeFileSync(absFile, html);

  // Re-read: we check that each requested value is actually there. An edit that
  // "succeeds" without changing anything is worse than an error.
  const after = fs.readFileSync(absFile, 'utf8');
  for (const e of edits) {
    // the style is re-read too: an edit that "succeeds" without changing
    // anything is worse than an error
    for (const [prop, value] of Object.entries(e.css || {})) {
      if (value === null || value === undefined) continue;
      const tag = findTags(after, e.id)[0];
      const styleAttr = tag && /(^|\s)style\s*=\s*"([^"]*)"/.exec(tag.attrs);
      const has = styleAttr && new RegExp(`(^|;)\\s*${prop}\\s*:`, 'i').test(styleAttr[2]);
      if (!has) {
        fs.writeFileSync(absFile, before);
        throw new Error(`verification failed on #${e.id} ${prop} — file restored`);
      }
    }
    for (const [name, value] of Object.entries(e.attrs || {})) {
      if (value === null || value === undefined) continue;
      const tag = findTags(after, e.id)[0];
      if (!tag || !new RegExp(`\\b${name}\\s*=\\s*"${escapeAttr(value)}"`).test(tag.raw)) {
        fs.writeFileSync(absFile, before);
        throw new Error(`verification failed on #${e.id} ${name} — file restored`);
      }
    }
  }
  return { changed: true, applied, bytes: after.length };
}
