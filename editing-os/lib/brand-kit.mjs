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

export function writeBrandKit(root, data) {
  const payload = { ...data, onboardedAt: (data && data.onboardedAt) || new Date().toISOString() };
  fs.writeFileSync(brandKitFile(root), JSON.stringify(payload, null, 2));
  return payload;
}

export function brandKitAssetsDir(root) {
  return path.join(root, 'brand-kit');
}
