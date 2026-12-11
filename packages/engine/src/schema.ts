import { z } from "zod";

export const Range = z.object({ start: z.number(), end: z.number() });
export type Range = z.infer<typeof Range>;

/** ElevenLabs Scribe schema: every skill reads this shape, whatever engine produced it. */
export const Word = z.object({
  text: z.string(),
  start: z.number(),
  end: z.number(),
  type: z.enum(["word", "spacing", "audio_event"]),
  speaker_id: z.string().default("speaker_0"),
});
export type Word = z.infer<typeof Word>;

export const Transcript = z.object({
  language_code: z.string(),
  text: z.string(),
  words: z.array(Word),
  audio_duration_secs: z.number(),
  transcription_source: z.string().optional(),
  model: z.string().optional(),
});
export type Transcript = z.infer<typeof Transcript>;

/** One kept span of a source. An EDL is played in array order, never re-sorted. */
export const Segment = z.object({
  source: z.string(),
  start: z.number(),
  end: z.number(),
  note: z.string().optional(),
  /** A finished clip (jingle, outro): played as cut, never tightened, captioned or overlaid. */
  insert: z.boolean().optional(),
});
export type Segment = z.infer<typeof Segment>;

export const Edl = z.object({
  segments: z.array(Segment),
});
export type Edl = z.infer<typeof Edl>;

export const Check = z.object({
  id: z.string(),
  ok: z.boolean(),
  detail: z.string(),
});
export type Check = z.infer<typeof Check>;

export const Report = z.object({
  file: z.string(),
  ok: z.boolean(),
  checks: z.array(Check),
});
export type Report = z.infer<typeof Report>;
