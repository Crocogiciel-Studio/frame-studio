import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { z } from "zod";
import { mergeSegments } from "./edl.js";
import { detectSilences } from "./ffmpeg.js";
import { extractFrames } from "./frames.js";
import { projectPaths } from "./project.js";
import type { Range, Segment } from "./schema.js";

/** One beat of the reel: what part of which rush, what it does for the viewer. */
export const Sequence = z.object({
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
export type Sequence = z.infer<typeof Sequence>;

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
  for (const seq of sb.sequences) {
    const [frame] = await extractFrames(join(paths.rushes, seq.rush), [(seq.start + seq.end) / 2], join(outDir, seq.id), 360);
    thumbs[seq.id] = frame!;
  }
  return thumbs;
}

/** The storyboard's sequences, in order, as an EDL over the rushes. */
// Word timestamps mark where whisper heard the word, not where it stops ringing:
// French endings ("-ent", "-é", breathy finals) trail off below the threshold.
// Measured on a creator's first reel: words clipped at nearly every cut.
export const HANDLE_IN = 0.1;
export const HANDLE_OUT = 0.25;

/** The storyboard's sequences, in order, as an EDL over the rushes, with handles around the words. */
export function storyboardEdl(sb: Storyboard, rushesDir: string): Segment[] {
  return sb.sequences.map((s) => ({
    source: resolve(rushesDir, s.rush),
    start: Math.max(0, s.start - HANDLE_IN),
    end: s.end + HANDLE_OUT,
    note: s.id,
  }));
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
  for (const source of new Set(segments.map((s) => s.source))) silences.set(source, await detectSilences(source, -42, 0.35));
  return tightenSegments(segments, silences, breath);
}
