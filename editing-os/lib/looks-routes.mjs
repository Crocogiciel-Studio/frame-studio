// editing-os/lib/looks-routes.mjs
//
// HTTP surface of lib/looks.mjs: custom styles ("my styles", versioned), the
// brand-coverage audit, and the look pinned on each project. server.mjs hands
// every request here first; returns true when it handled one.

import fs from 'node:fs';
import path from 'node:path';
import {
  baseFolder, auditStyle, forkStyle, listCustomStyles, getCustomStyle, getCustomVersion,
  saveCustomVersion, setCurrentVersion, parseTokens, readProjectLook, writeProjectLook,
  resolveLook, isCustomId, CUSTOM_PREFIX, readBrandMap, ROLES, FONT_ROLES,
} from './looks.mjs';
import { readBrandKit } from './brand-kit.mjs';

const HEX6 = /^#[0-9a-fA-F]{6}$/;

function formatIds(root) {
  try {
    return fs.readdirSync(path.join(root, 'formats'))
      .map((f) => /^(\d{2}-.+)\.md$/.exec(f)).filter(Boolean).map((m) => m[1]);
  } catch { return []; }
}

function projDir(root, slug) {
  if (!slug || slug.includes('/') || slug.includes('..')) return null;
  const dir = path.join(root, 'video-projects', slug);
  return fs.existsSync(dir) ? dir : null;
}

/** The editable surface of a custom style: its base tokens with the version's overrides applied. */
function editableTokens(root, custom, version) {
  const folder = baseFolder(root, custom.extends);
  let css = '';
  try { css = fs.readFileSync(path.join(root, 'style-library', folder, 'tokens.css'), 'utf8'); } catch { /* none */ }
  const base = parseTokens(css);
  const ver = getCustomVersion(root, custom.id, version) || { vars: {} };
  // which tokens the Brand Kit takes over when brand is on: shown as such, not editable there
  const roleOf = {};
  const map = readBrandMap(root, folder);
  if (map) {
    for (const r of ROLES) for (const it of map.colors[r]) if (it.var) roleOf[it.var] = r;
    for (const r of FONT_ROLES) for (const v of map.fonts[r]) roleOf[v] = r;
  }
  const colors = [];
  const fonts = [];
  for (const [name, baseValue] of base) {
    const value = Object.prototype.hasOwnProperty.call(ver.vars, name) ? ver.vars[name] : baseValue;
    if (HEX6.test(baseValue)) colors.push({ var: name, value, baseValue, brandRole: roleOf[name] || null });
    else if (/^--font-/.test(name) && /["']/.test(baseValue)) fonts.push({ var: name, value, baseValue, brandRole: roleOf[name] || null });
  }
  return { colors, fonts, vars: ver.vars };
}

export async function handleLooksRoute({ req, res, pathname, url, root, readBody, sendJSON, sendError }) {
  const json = async () => {
    try { const raw = await readBody(req); return raw ? JSON.parse(raw) : {}; } catch { return null; }
  };

  // ---- my styles ----------------------------------------------------------
  if (pathname === '/api/my-styles') {
    if (req.method === 'GET') { sendJSON(res, 200, { styles: listCustomStyles(root) }); return true; }
    if (req.method === 'POST') {
      const body = await json();
      if (!body || typeof body.from !== 'string') { sendError(res, 400, 'Missing "from" (a base style id)'); return true; }
      const r = forkStyle(root, body.from, typeof body.name === 'string' ? body.name : '');
      if (r.error) { sendError(res, 400, r.error); return true; }
      sendJSON(res, 200, { ok: true, style: r.style });
      return true;
    }
  }

  const my = /^\/api\/my-styles\/([\w-]+)(?:\/(versions|current))?$/.exec(pathname);
  if (my) {
    const id = my[1];
    const custom = getCustomStyle(root, id);
    if (!custom) { sendError(res, 404, 'Unknown custom style'); return true; }
    if (!my[2] && req.method === 'GET') {
      const v = Number(url.searchParams.get('v')) || custom.current;
      sendJSON(res, 200, { style: custom, viewing: v, ...editableTokens(root, custom, v) });
      return true;
    }
    if (my[2] === 'versions' && req.method === 'POST') {
      const body = await json();
      if (!body || typeof body.vars !== 'object' || body.vars === null) { sendError(res, 400, 'Missing vars'); return true; }
      const r = saveCustomVersion(root, id, body.vars, body.note);
      if (r.error) { sendError(res, 400, r.error); return true; }
      sendJSON(res, 200, { ok: true, style: r.style, version: r.version });
      return true;
    }
    if (my[2] === 'current' && req.method === 'POST') {
      const body = await json();
      const r = body ? setCurrentVersion(root, id, Number(body.v)) : { error: 'Invalid JSON body' };
      if (r.error) { sendError(res, 400, r.error); return true; }
      sendJSON(res, 200, { ok: true, style: r.style });
      return true;
    }
  }

  // ---- brand coverage -----------------------------------------------------
  const audit = /^\/api\/look-audit\/([\w-]+)$/.exec(pathname);
  if (audit && req.method === 'GET') {
    const a = auditStyle(root, audit[1]);
    if (!a) { sendError(res, 404, 'Unknown style'); return true; }
    sendJSON(res, 200, a);
    return true;
  }

  // ---- the look pinned on a project --------------------------------------
  const lk = /^\/api\/look\/([^/]+)$/.exec(pathname);
  if (lk) {
    const slug = decodeURIComponent(lk[1]);
    const dir = projDir(root, slug);
    if (!dir) { sendError(res, 404, 'Unknown project'); return true; }

    if (req.method === 'GET') {
      const pinned = readProjectLook(dir);
      let inferred = null;
      if (!pinned) {
        try {
          const meta = JSON.parse(fs.readFileSync(path.join(dir, 'meta.json'), 'utf8'));
          const m = typeof meta.style === 'string' && /^\d+-(.+)$/.exec(meta.style);
          if (m && baseFolder(root, m[1])) inferred = { style: m[1], format: meta.format || null };
        } catch { /* no meta */ }
      }
      const stale = { brand: false, style: false };
      if (pinned) {
        const kitStat = (() => { try { return fs.statSync(path.join(root, 'brand-kit.json')); } catch { return null; } })();
        stale.brand = !!(pinned.brand && kitStat && kitStat.mtimeMs > Date.parse(pinned.appliedAt || 0));
        if (isCustomId(pinned.style)) {
          const c = getCustomStyle(root, pinned.style.slice(CUSTOM_PREFIX.length));
          stale.style = !!(c && c.current !== pinned.styleVersion);
        }
      }
      sendJSON(res, 200, { look: pinned, inferred, stale, defaultStyle: (readBrandKit(root) || {}).defaultStyleId || null });
      return true;
    }

    if (req.method === 'POST') {
      const body = await json();
      if (!body || typeof body.style !== 'string') { sendError(res, 400, 'Missing style'); return true; }
      const okStyle = isCustomId(body.style)
        ? !!getCustomStyle(root, body.style.slice(CUSTOM_PREFIX.length))
        : !!baseFolder(root, body.style);
      if (!okStyle) { sendError(res, 400, 'Unknown style'); return true; }
      const formats = formatIds(root);
      const format = typeof body.format === 'string' && body.format ? body.format : null;
      if (format && !formats.includes(format)) { sendError(res, 400, 'Unknown format'); return true; }
      const kit = readBrandKit(root);
      const wantBrand = body.brand !== false;
      const r = writeProjectLook(root, dir, {
        style: body.style,
        version: Number(body.version) || undefined,
        format,
        brand: wantBrand && !!kit,
      }, kit);
      if (r.error) { sendError(res, 400, r.error); return true; }
      sendJSON(res, 200, { ok: true, look: r.look, coverage: r.coverage, brandKit: !!kit });
      return true;
    }
  }

  return false;
}

/**
 * A card preview under a look: ?style=<id>&brand=1&v=<n> on a library card path.
 * Returns the transformed HTML, or null when the request isn't one.
 */
export function transformCardRequest(root, rel, params, applyLookToHtml) {
  if (!params.has('style')) return null;
  if (!/^style-library\/[^/]+\/cards\/.+\.html$/.test(rel)) return null;
  const abs = path.join(root, rel);
  if (!abs.startsWith(root + path.sep)) return null;
  let html;
  try { html = fs.readFileSync(abs, 'utf8'); } catch { return null; }
  const kit = params.get('brand') === '1' ? readBrandKit(root) : null;
  const look = resolveLook(root, {
    style: params.get('style'),
    version: Number(params.get('v')) || undefined,
    brand: !!kit,
  }, kit);
  if (look.error) return null;
  return applyLookToHtml(html, look, '/workspace/' + path.posix.dirname(rel) + '/');
}
