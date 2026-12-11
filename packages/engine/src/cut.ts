import { edlDuration, edlFfmpegArgs, type EdlFormat } from "./edl.js";
import { execOk } from "./exec.js";
import { probe, type MediaInfo } from "./ffmpeg.js";
import type { Segment } from "./schema.js";

/**
 * The format every source is brought to, or none when they already match: the
 * speech (first non-insert source) sets it, a jingle or outro follows it.
 */
export function edlFormat(segments: Segment[], infos: Map<string, MediaInfo>): EdlFormat | undefined {
  const sources = [...new Set(segments.map((s) => s.source))];
  const lead = infos.get(segments.find((s) => !s.insert)?.source ?? sources[0]!)!;
  const silent = new Set(sources.filter((s) => !infos.get(s)!.hasAudio));
  const same = sources.every((s) => {
    const i = infos.get(s)!;
    return i.width === lead.width && i.height === lead.height && Math.abs((i.fps ?? 0) - (lead.fps ?? 0)) < 0.01;
  });
  if (same && silent.size === 0 && !segments.some((s) => s.insert)) return undefined;
  if (!lead.width || !lead.height) throw new Error("la vidéo principale n'a pas de piste image");
  // Even sizes: libx264 with yuv420p refuses odd ones.
  return { width: lead.width - (lead.width % 2), height: lead.height - (lead.height % 2), fps: Math.round((lead.fps ?? 30) * 1000) / 1000, silent };
}

/** Renders an EDL to one file, normalizing mixed sources. */
export async function cutEdl(segments: Segment[], output: string, opts: { crf?: number } = {}) {
  const infos = new Map<string, MediaInfo>();
  for (const s of new Set(segments.map((x) => x.source))) infos.set(s, await probe(s));
  const format = edlFormat(segments, infos);
  await execOk("ffmpeg", edlFfmpegArgs(segments, output, { crf: opts.crf, format }));
  return { output, expected: edlDuration(segments), actual: (await probe(output)).duration, normalized: Boolean(format) };
}

/** Where the inserts sit on the edited timeline: no caption, text or zoom there, no dead-air check. */
export function insertSpans(segments: Segment[]): { start: number; end: number }[] {
  const spans: { start: number; end: number }[] = [];
  let t = 0;
  for (const s of segments) {
    const len = s.end - s.start;
    if (s.insert) spans.push({ start: Number(t.toFixed(3)), end: Number((t + len).toFixed(3)) });
    t += len;
  }
  return spans;
}
