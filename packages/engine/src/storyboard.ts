import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { z } from "zod";
import { edlDuration, mergeSegments } from "./edl.js";
import { detectSilences, probe } from "./ffmpeg.js";
import { extractFrames } from "./frames.js";
import { projectPaths, workspaceRoot } from "./project.js";
import type { Range, Segment } from "./schema.js";
import { projectSignature, type ResolvedInsert } from "./series.js";

/** One beat of the reel: what part of which rush, what it does for the viewer. */
export const SpeechSequence = z.object({
  id: z.string(),
  /** Why it is there: hook, contexte, tension, preuve, payoff, cta… */
  purpose: z.string(),
  /** Rush file name inside `rushes/`. */
  rush: z.string(),
  start: z.number(),
  end: z.number(),
  /** What is said, verbatim from the transcript. */
  says: z.string(),
  /** On-screen text, when the sequence carries one. */
  text: z.string().optional(),
  /** Planned visual treatment: zoom, b-roll, card… in plain words. */
  visual: z.string().optional(),
});
export type SpeechSequence = z.infer<typeof SpeechSequence>;

/**
 * A finished clip played as it is: a series jingle, an outro, a clip the creator
 * dropped. Not speech: never tightened, captioned or overlaid.
 */
export const InsertSequence = z.object({
  id: z.string(),
  /** What it is for the creator: jingle, outro, générique… */
  purpose: z.string(),
  /** File path relative to the workspace, e.g. `signature/series/<id>/assets/jingle.mp4`. */
  insert: z.string(),
  /** Span of the clip to play; the whole clip by default. */
  start: z.number().default(0),
  end: z.number().optional(),
  visual: z.string().optional(),
});
export type InsertSequence = z.infer<typeof InsertSequence>;

export const Sequence = z.union([InsertSequence, SpeechSequence]);
export type Sequence = z.infer<typeof Sequence>;

export const isInsert = (s: Sequence): s is InsertSequence => "insert" in s;

export const Storyboard = z.object({
  status: z.enum(["draft", "validated"]),
  title: z.string(),
  /** The promise of the first 1.5 s, as said and as written on screen. */
  hook: z.object({ says: z.string(), text: z.string() }),
  targetDuration: z.number(),
  sequences: z.array(Sequence).min(1),
  validatedAt: z.string().optional(),
  /** Fingerprint of what the creator validated; set by the app, never by the agent. */
  validatedHash: z.string().optional(),
});
export type Storyboard = z.infer<typeof Storyboard>;

export function readStoryboard(slug: string, root?: string): Storyboard | null {
  const path = projectPaths(slug, root).storyboard;
  return existsSync(path) ? Storyboard.parse(JSON.parse(readFileSync(path, "utf8"))) : null;
}

export function storyboardHash(sb: Storyboard): string {
  return createHash("sha256").update(JSON.stringify({ hook: sb.hook, sequences: sb.sequences })).digest("hex").slice(0, 16);
}

/**
 * True only for the plan the creator validated in the app: a "validated" status
 * the agent wrote itself, or a plan edited after validation, does not count.
 */
export function isValidated(sb: Storyboard): boolean {
  return sb.status === "validated" && sb.validatedHash === storyboardHash(sb);
}

/** Only the creator validates, from the app. */
export function validateStoryboard(slug: string, root?: string, now = new Date()): Storyboard {
  const sb = readStoryboard(slug, root);
  if (!sb) throw new Error("aucun storyboard à valider");
  const validated: Storyboard = { ...sb, status: "validated", validatedAt: now.toISOString(), validatedHash: storyboardHash(sb) };
  writeFileSync(projectPaths(slug, root).storyboard, JSON.stringify(validated, null, 2) + "\n");
  return validated;
}

/** One still per sequence, taken at its middle, for the creator to see the plan. */
export async function storyboardThumbs(slug: string, root?: string): Promise<Record<string, string>> {
  const sb = readStoryboard(slug, root);
  if (!sb) throw new Error("aucun storyboard");
  const paths = projectPaths(slug, root);
  const outDir = join(paths.work, "storyboard");
  mkdirSync(outDir, { recursive: true });
  const thumbs: Record<string, string> = {};
  const durations = await insertDurations(sb, root);
  for (const seq of sb.sequences) {
    const [source, start, end] = isInsert(seq)
      ? [resolve(root ?? workspaceRoot(), seq.insert), seq.start, seq.end ?? durations.get(seq.insert) ?? seq.start]
      : [join(paths.rushes, seq.rush), seq.start, seq.end];
    // Past the start of a jingle: its first frame is often black.
    const at = isInsert(seq) ? Math.min(start + 1, (start + end) / 2) : (start + end) / 2;
    const [frame] = await extractFrames(source, [at], join(outDir, seq.id), 360);
    thumbs[seq.id] = frame!;
  }
  return thumbs;
}

/** Length of every insert clip of a storyboard, by its `insert` path. */
export async function insertDurations(sb: Storyboard, root?: string): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  for (const seq of sb.sequences) {
    if (!isInsert(seq) || out.has(seq.insert)) continue;
    const path = resolve(root ?? workspaceRoot(), seq.insert);
    if (existsSync(path)) out.set(seq.insert, (await probe(path)).duration);
  }
  return out;
}

/** The leading run of hook sequences: where `after-hook` inserts go. At least the first sequence. */
function hookLength(speech: Sequence[]): number {
  let n = 0;
  while (n < speech.length && speech[n]!.purpose.toLowerCase() === "hook") n++;
  return Math.max(n, Math.min(1, speech.length));
}

function insertSequence(rule: ResolvedInsert, taken: Set<string>, duration?: number): InsertSequence {
  let id = rule.label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "insert";
  for (let i = 2; taken.has(id); i++) id = `${id.replace(/-\d+$/, "")}-${i}`;
  taken.add(id);
  return { id, purpose: rule.label, insert: rule.ref, start: 0, ...(duration ? { end: Number(duration.toFixed(3)) } : {}) };
}

/**
 * Puts the series inserts where their rules say, keeping every other sequence
 * in its order. Idempotent: an insert already in the plan is moved, not doubled.
 */
export function placeInserts(sb: Storyboard, rules: ResolvedInsert[], durations: Map<string, number> = new Map()): Storyboard {
  const refs = new Set(rules.map((r) => r.ref));
  const existing = new Map(sb.sequences.filter(isInsert).filter((s) => refs.has(s.insert)).map((s) => [s.insert, s]));
  const rest = sb.sequences.filter((s) => !(isInsert(s) && refs.has(s.insert)));
  const taken = new Set(rest.map((s) => s.id));
  const take = (r: ResolvedInsert): Sequence => {
    const seq = existing.get(r.ref);
    if (seq) {
      taken.add(seq.id);
      return seq;
    }
    return insertSequence(r, taken, durations.get(r.ref));
  };
  const at = (where: ResolvedInsert["at"]) => rules.filter((r) => r.at === where).map(take);
  const start = at("start");
  const afterHook = at("after-hook");
  const end = at("end");
  const hook = hookLength(rest);
  return { ...sb, sequences: [...start, ...rest.slice(0, hook), ...afterHook, ...rest.slice(hook), ...end] };
}

/**
 * Writes the series inserts into the project's storyboard. A plan that changes
 * goes back to draft: the creator validates what will actually be cut.
 */
export async function placeSeriesInserts(slug: string, root?: string): Promise<{ storyboard: Storyboard; changed: boolean; series: string | null }> {
  const sb = readStoryboard(slug, root);
  if (!sb) throw new Error("storyboard.json introuvable");
  const signature = projectSignature(slug, root);
  const durations = new Map<string, number>();
  for (const r of signature.inserts) if (existsSync(r.path)) durations.set(r.ref, (await probe(r.path)).duration);
  const placed = placeInserts(sb, signature.inserts, durations);
  const changed = storyboardHash(placed) !== storyboardHash(sb);
  const next: Storyboard = changed ? { ...placed, status: "draft", validatedAt: undefined, validatedHash: undefined } : sb;
  if (changed) writeFileSync(projectPaths(slug, root).storyboard, JSON.stringify(next, null, 2) + "\n");
  return { storyboard: next, changed, series: signature.series?.id ?? null };
}

export interface StoryboardCheck {
  ok: boolean;
  /** What is wrong, each with how to fix it. */
  errors: string[];
  series: string | null;
  sequences: number;
  duration: number;
}

/** Everything `storyboard edl` needs, checked before the creator validates. */
export async function checkStoryboard(slug: string, root?: string): Promise<StoryboardCheck> {
  const sb = readStoryboard(slug, root);
  if (!sb) throw new Error("storyboard.json introuvable");
  const paths = projectPaths(slug, root);
  const ws = root ?? workspaceRoot();
  const signature = projectSignature(slug, root);
  const errors: string[] = [];
  const ids = new Set<string>();
  for (const seq of sb.sequences) {
    if (ids.has(seq.id)) errors.push(`id en double : ${seq.id}`);
    ids.add(seq.id);
    if (isInsert(seq)) {
      if (!existsSync(resolve(ws, seq.insert))) errors.push(`${seq.id} : fichier introuvable ${seq.insert} (chemin relatif au workspace)`);
    } else {
      if (!existsSync(join(paths.rushes, seq.rush))) errors.push(`${seq.id} : rush introuvable ${seq.rush}`);
      if (seq.end <= seq.start) errors.push(`${seq.id} : end ≤ start`);
    }
  }
  for (const rule of signature.inserts) {
    if (!existsSync(rule.path)) errors.push(`la série ${rule.series} pointe vers un fichier absent : ${rule.ref}`);
  }
  const placed = placeInserts(sb, signature.inserts);
  const order = (s: Storyboard) => s.sequences.map((q) => (isInsert(q) ? `insert:${q.insert}` : q.id)).join("|");
  if (signature.inserts.length && order(placed) !== order(sb)) {
    const missing = signature.inserts.filter((r) => !sb.sequences.some((q) => isInsert(q) && q.insert === r.ref));
    errors.push(
      (missing.length ? `inserts de la série manquants : ${missing.map((r) => `${r.label} (${r.at})`).join(", ")}` : "inserts de la série mal placés") +
        ` — lance \`bin/frame storyboard place ${slug}\``,
    );
  }
  const durations = await insertDurations(sb, root);
  return {
    ok: errors.length === 0,
    errors,
    series: signature.series?.id ?? null,
    sequences: sb.sequences.length,
    duration: edlDuration(storyboardEdl(sb, paths.rushes, { root, durations })),
  };
}

/** The storyboard's sequences, in order, as an EDL over the rushes. */
// Word timestamps mark where whisper heard the word, not where it stops ringing:
// French endings ("-ent", "-é", breathy finals) trail off below the threshold.
// Measured on a creator's first reel: words clipped at nearly every cut.
export const HANDLE_IN = 0.1;
export const HANDLE_OUT = 0.25;

/**
 * The storyboard's sequences, in order, as an EDL: speech with handles around
 * the words, inserts exactly as cut. `durations` gives the end of an insert
 * played whole (see `insertDurations`).
 */
export function storyboardEdl(sb: Storyboard, rushesDir: string, opts: { root?: string; durations?: Map<string, number> } = {}): Segment[] {
  return sb.sequences.map((s) => {
    if (isInsert(s)) {
      const end = s.end ?? opts.durations?.get(s.insert);
      if (end === undefined) throw new Error(`${s.id} : durée de l'insert inconnue (${s.insert} introuvable ?)`);
      return { source: resolve(opts.root ?? workspaceRoot(), s.insert), start: s.start, end, note: s.id, insert: true };
    }
    return { source: resolve(rushesDir, s.rush), start: Math.max(0, s.start - HANDLE_IN), end: s.end + HANDLE_OUT, note: s.id };
  });
}

/** A piece shorter than this after a cut reads as a jump, and the flash-frame pass would drop its words. */
const MIN_PIECE = 0.6;

/**
 * Shaves the dead air inside each kept segment, leaving `breath` seconds around
 * each cut. Splits segments but never reorders them, and never leaves a piece
 * too short to keep.
 */
export function tightenSegments(segments: Segment[], silencesBySource: Map<string, Range[]>, breath = 0.4): Segment[] {
  const out: Segment[] = [];
  for (const seg of segments) {
    if (seg.insert) {
      out.push(seg);
      continue;
    }
    let cursor = seg.start;
    const inside = (silencesBySource.get(seg.source) ?? [])
      .filter((s) => s.end > seg.start && s.start < seg.end)
      .sort((a, b) => a.start - b.start);
    for (const s of inside) {
      if (s.end - s.start <= breath) continue;
      const cutStart = Math.max(seg.start, s.start + (s.start <= seg.start ? 0 : breath / 2));
      const cutEnd = Math.min(seg.end, s.end - (s.end >= seg.end ? 0 : breath / 2));
      const before = cutStart - cursor;
      const after = seg.end - cutEnd;
      if ((before > 0 && before < MIN_PIECE) || (after > 0 && after < MIN_PIECE)) continue;
      if (cutStart > cursor) out.push({ ...seg, start: cursor, end: cutStart });
      cursor = Math.max(cursor, cutEnd);
    }
    if (seg.end - cursor > 0.001) out.push({ ...seg, start: cursor, end: seg.end });
  }
  return mergeSegments(out.filter((s) => s.end - s.start > 0.05), 0.05);
}

export async function tighten(segments: Segment[], breath = 0.4): Promise<Segment[]> {
  const silences = new Map<string, Range[]>();
  // -42 dB / 0.35 s: only real pauses, never the quiet tail of a word.
  for (const source of new Set(segments.filter((s) => !s.insert).map((s) => s.source))) silences.set(source, await detectSilences(source, -42, 0.35));
  return tightenSegments(segments, silences, breath);
}
