import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, extname, isAbsolute, join, relative, resolve } from "node:path";
import { z } from "zod";
import { projectPaths, readProject, slugify, workspaceRoot } from "./project.js";
import { signaturePaths, Tokens } from "./signature.js";

/**
 * Where a series clip goes in every reel of the series. The anchors are the
 * points of a reel that exist whatever its story: the very start, right after
 * the hook, the very end.
 */
export const InsertAt = z.enum(["start", "after-hook", "end"]);
export type InsertAt = z.infer<typeof InsertAt>;

export const InsertRule = z.object({
  /** File inside the series folder, e.g. `assets/jingle.mp4`. */
  src: z.string(),
  at: InsertAt,
  /** What the creator calls it; shown in the storyboard. */
  label: z.string().default("jingle"),
});
export type InsertRule = z.infer<typeof InsertRule>;

/**
 * A series: a sub-signature for a run of reels. Only what the engine must place
 * itself is structured (inserts); every other rule is prose in its signature.md.
 */
export const SeriesMeta = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().default(""),
  inserts: z.array(InsertRule).default([]),
  createdAt: z.string(),
});
export type SeriesMeta = z.infer<typeof SeriesMeta>;

const SERIES_ID = /^[a-z0-9][a-z0-9-]*$/;

export function seriesRoot(root = workspaceRoot()): string {
  return join(signaturePaths(root).dir, "series");
}

export function seriesPaths(id: string, root = workspaceRoot()) {
  if (!SERIES_ID.test(id)) throw new Error(`identifiant de série invalide : ${id}`);
  const dir = join(seriesRoot(root), id);
  return {
    dir,
    meta: join(dir, "series.json"),
    /** Rules of the series, read after the global signature.md: they add to it or override it. */
    rules: join(dir, "signature.md"),
    /** Partial tokens merged over the global ones. */
    tokens: join(dir, "tokens.json"),
    assets: join(dir, "assets"),
    fonts: join(dir, "fonts"),
  };
}

export function seriesExists(id: string, root = workspaceRoot()): boolean {
  return SERIES_ID.test(id) && existsSync(seriesPaths(id, root).meta);
}

export function readSeries(id: string, root = workspaceRoot()): SeriesMeta {
  const path = seriesPaths(id, root).meta;
  if (!existsSync(path)) throw new Error(`série inconnue : ${id} (bin/frame series list)`);
  return SeriesMeta.parse(JSON.parse(readFileSync(path, "utf8")));
}

function writeSeries(meta: SeriesMeta, root: string): SeriesMeta {
  const paths = seriesPaths(meta.id, root);
  mkdirSync(paths.dir, { recursive: true });
  writeFileSync(paths.meta, JSON.stringify(SeriesMeta.parse(meta), null, 2) + "\n");
  return meta;
}

export function listSeries(root = workspaceRoot()): SeriesMeta[] {
  const dir = seriesRoot(root);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((id) => seriesExists(id, root))
    .map((id) => readSeries(id, root))
    .sort((a, b) => a.name.localeCompare(b.name, "fr"));
}

export function createSeries(name: string, root = workspaceRoot(), opts: { description?: string; now?: Date } = {}): SeriesMeta {
  const title = name.trim();
  if (!title) throw new Error("une série a besoin d'un nom");
  const base = slugify(title);
  let id = base;
  for (let i = 2; existsSync(seriesPaths(id, root).dir); i++) id = `${base}-${i}`;
  return writeSeries({ id, name: title, description: opts.description ?? "", inserts: [], createdAt: (opts.now ?? new Date()).toISOString() }, root);
}

/** `jingle.mp4`, then `jingle-2.mp4`: an asset is never overwritten. */
function freeAssetName(dir: string, name: string): string {
  const ext = extname(name).toLowerCase();
  const stem = slugify(basename(name, extname(name)));
  let candidate = `${stem}${ext}`;
  for (let i = 2; existsSync(join(dir, candidate)); i++) candidate = `${stem}-${i}${ext}`;
  return candidate;
}

/**
 * Copies a clip into the series and makes it a rule: every reel of the series
 * plays it at `at`. Replaces an earlier rule with the same label.
 */
export function addSeriesInsert(id: string, file: string, at: InsertAt, label = "jingle", root = workspaceRoot()): SeriesMeta {
  const meta = readSeries(id, root);
  if (!existsSync(file)) throw new Error(`fichier introuvable : ${file}`);
  const paths = seriesPaths(id, root);
  mkdirSync(paths.assets, { recursive: true });
  const inside = relative(paths.dir, resolve(file));
  let src: string;
  if (!inside.startsWith("..") && !isAbsolute(inside)) {
    // Already in the series folder: used where it is.
    src = inside;
  } else {
    src = join("assets", freeAssetName(paths.assets, basename(file)));
    copyFileSync(file, join(paths.dir, src));
  }
  const rule = InsertRule.parse({ src, at, label });
  return writeSeries({ ...meta, inserts: [...meta.inserts.filter((r) => r.label !== rule.label), rule] }, root);
}

/** Drops the rule with this label; the file stays in the series folder. */
export function removeSeriesInsert(id: string, label: string, root = workspaceRoot()): SeriesMeta {
  const meta = readSeries(id, root);
  if (!meta.inserts.some((r) => r.label === label)) throw new Error(`aucun insert « ${label} » dans la série ${id}`);
  return writeSeries({ ...meta, inserts: meta.inserts.filter((r) => r.label !== label) }, root);
}

export function updateSeries(id: string, patch: { name?: string; description?: string }, root = workspaceRoot()): SeriesMeta {
  const meta = readSeries(id, root);
  return writeSeries({ ...meta, ...(patch.name?.trim() ? { name: patch.name.trim() } : {}), ...(patch.description !== undefined ? { description: patch.description } : {}) }, root);
}

/** An insert rule with the paths the pipeline needs. */
export interface ResolvedInsert extends InsertRule {
  /** Absolute path of the clip. */
  path: string;
  /** Path relative to the workspace: what a storyboard sequence's `insert` holds. */
  ref: string;
  series: string;
}

export interface ResolvedSignature {
  /** The global signature exists (signature.md). No edit without it. */
  exists: boolean;
  series: SeriesMeta | null;
  /** Rule files to read, in order: the later ones add to or override the earlier ones. */
  rules: string[];
  tokens: Tokens;
  /** Where fonts are looked up, global first. */
  fonts: string[];
  inserts: ResolvedInsert[];
}

function readJsonObject(path: string): Record<string, unknown> {
  if (!existsSync(path)) return {};
  const data = JSON.parse(readFileSync(path, "utf8")) as unknown;
  return data && typeof data === "object" && !Array.isArray(data) ? (data as Record<string, unknown>) : {};
}

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

/** Series tokens over global ones, one level deep: a series can change one colour and keep the rest. */
export function mergeTokens(base: Record<string, unknown>, over: Record<string, unknown>): Tokens {
  return Tokens.parse({
    ...base,
    ...over,
    colors: { ...obj(base.colors), ...obj(over.colors) },
    fonts: { ...obj(base.fonts), ...obj(over.fonts) },
    prefs: { ...obj(base.prefs), ...obj(over.prefs) },
  });
}

/**
 * The signature a reel applies: the global layer, then its series if any.
 * The one place that knows how layers combine; the agent reads its output.
 */
export function resolveSignature(seriesId?: string | null, root = workspaceRoot()): ResolvedSignature {
  const sig = signaturePaths(root);
  const series = seriesId ? readSeries(seriesId, root) : null;
  const sp = series ? seriesPaths(series.id, root) : null;
  const globalTokens = readJsonObject(sig.tokens);
  return {
    exists: existsSync(sig.rules),
    series,
    rules: [sig.rules, ...(sp ? [sp.rules] : [])].filter((p) => existsSync(p)),
    tokens: mergeTokens(globalTokens, sp ? readJsonObject(sp.tokens) : {}),
    fonts: [join(sig.dir, "fonts"), ...(sp ? [sp.fonts] : [])],
    inserts: (series?.inserts ?? []).map((r) => {
      const path = join(sp!.dir, r.src);
      return { ...r, path, ref: relative(root, path), series: series!.id };
    }),
  };
}

/** The signature of a project: its series if it has one. */
export function projectSignature(slug: string, root = workspaceRoot()): ResolvedSignature {
  return resolveSignature(readProject(slug, root).series, root);
}

/** Puts a project in a series, or takes it out with `null`. */
export function setProjectSeries(slug: string, seriesId: string | null, root = workspaceRoot()) {
  if (seriesId && !seriesExists(seriesId, root)) throw new Error(`série inconnue : ${seriesId}`);
  const meta = readProject(slug, root);
  const { series: _old, ...rest } = meta;
  const next = seriesId ? { ...rest, series: seriesId } : rest;
  writeFileSync(projectPaths(slug, root).meta, JSON.stringify(next, null, 2) + "\n");
  return next;
}
