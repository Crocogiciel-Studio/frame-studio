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
