// editing-os/lib/brand-kit.mjs
//
// The workspace-level Brand Kit: colors, fonts, personal style, inspirations,
// and target platforms, captured once by the onboarding wizard and used as
// defaults for every new project. Stored as a single root-level JSON file —
// style-library/ is a catalog of pre-built motion-graphic styles (design
// assets, not brand settings) and style-templates/*/meta.json is per-project,
// so neither fits; this is new.

import fs from 'node:fs';
import path from 'node:path';

function brandKitFile(root) {
  return path.join(root, 'brand-kit.json');
}

export function readBrandKit(root) {
  try {
    return JSON.parse(fs.readFileSync(brandKitFile(root), 'utf8'));
  } catch {
    return null;
  }
}

/**
 * Writes the kit. Draft saves (manual edits, partial) and the agent's own
 * file edits both land here or in the file directly, so `completed` — set only
 * by the explicit "Finish" action — is what marks onboarding as done, not the
 * file's existence.
 */
export function writeBrandKit(root, data) {
  fs.writeFileSync(brandKitFile(root), JSON.stringify(data, null, 2));
  return data;
}

/** Shallow merge, one level deep for the colors / fonts maps. */
export function mergeBrandKit(existing, patch) {
  const base = existing || {};
  const out = { ...base, ...patch };
  for (const key of ['colors', 'fonts']) {
    if (patch[key] && typeof patch[key] === 'object') out[key] = { ...(base[key] || {}), ...patch[key] };
  }
  return out;
}

export function brandKitAssetsDir(root) {
  return path.join(root, 'brand-kit');
}

export const LOGO_FORMATS = ['landscape', 'vertical', 'square'];

/** Orientation of a width x height canvas, in the vocabulary logos are tagged with. */
export function orientationOf(width, height) {
  if (width === height) return 'square';
  return width > height ? 'landscape' : 'vertical';
}

/**
 * The kit's logos as a list of { id, file, label, formats }. A kit written
 * before multi-logo support carries a single `logo` path: it becomes the first
 * entry, usable in every format. Always returns a fresh array.
 */
export function normalizeLogos(kit) {
  const out = [];
  if (kit && Array.isArray(kit.logos)) {
    for (const l of kit.logos) {
      if (!l || typeof l.id !== 'string' || typeof l.file !== 'string') continue;
      out.push({
        id: l.id,
        file: l.file,
        label: typeof l.label === 'string' ? l.label : '',
        formats: Array.isArray(l.formats) ? l.formats.filter((f) => LOGO_FORMATS.includes(f)) : [...LOGO_FORMATS],
      });
    }
  } else if (kit && typeof kit.logo === 'string' && kit.logo) {
    out.push({ id: 'logo', file: kit.logo, label: 'Logo', formats: [...LOGO_FORMATS] });
  }
  return out;
}

/** The logo to burn into a video of this orientation: first one tagged for it. */
export function logoForFormat(kit, orientation) {
  return normalizeLogos(kit).find((l) => l.formats.includes(orientation)) || null;
}
