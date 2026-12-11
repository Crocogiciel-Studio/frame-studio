import type { Range, Segment, Transcript, Word } from "./schema.js";
import { withSpacing } from "./transcribe/align.js";

/**
 * Keep everything except the middle of each silence, leaving `breath` seconds of
 * air in total around each cut (half on each side) so speech never sounds glued.
 */
export function keepAroundSilences(duration: number, silences: Range[], breath = 0.4): Range[] {
  const keep: Range[] = [];
  let cursor = 0;
  for (const s of [...silences].sort((a, b) => a.start - b.start)) {
    if (s.end - s.start <= breath) continue;
    const head = s.start === 0 ? 0 : breath / 2;
    const tail = s.end >= duration ? 0 : breath / 2;
    const cutStart = s.start + head;
    const cutEnd = s.end - tail;
    if (cutStart > cursor) keep.push({ start: cursor, end: cutStart });
    cursor = Math.max(cursor, cutEnd);
  }
  if (cursor < duration) keep.push({ start: cursor, end: duration });
  return keep.filter((r) => r.end - r.start > 0.001);
}

/**
 * Merges neighbours that are adjacent in the EDL AND contiguous in the source.
 * Never sorts: an EDL may jump backwards on purpose (a retake put back in place).
 */
export function mergeSegments(segments: Segment[], mergeGap = 0.3): Segment[] {
  const out: Segment[] = [];
  for (const seg of segments) {
    const last = out.at(-1);
    const gap = last ? seg.start - last.end : -1;
    if (last && !last.insert && !seg.insert && last.source === seg.source && gap >= 0 && gap < mergeGap) {
      last.end = seg.end;
    } else {
      out.push({ ...seg });
    }
  }
  return out;
}

/**
 * Removes shots too short to read. Geometric criterion: under 0.3 s always; under
 * 0.6 s when isolated in the source (no neighbour within 0.4 s on either side).
 * Loops, because removing one flash frame can isolate another.
 */
export function dropFlashFrames(segments: Segment[]): Segment[] {
  let current = segments;
  for (;;) {
    const next = current.filter((seg, i) => {
      // A clip the creator chose plays whatever its length.
      if (seg.insert) return true;
      const len = seg.end - seg.start;
      if (len < 0.3) return false;
      if (len >= 0.6) return true;
      const prev = current[i - 1];
      const after = current[i + 1];
      const nearPrev = prev && prev.source === seg.source && Math.abs(seg.start - prev.end) <= 0.4;
      const nearNext = after && after.source === seg.source && Math.abs(after.start - seg.end) <= 0.4;
      return Boolean(nearPrev || nearNext);
    });
    if (next.length === current.length) return next;
    current = next;
  }
}

/** Maps a single-source transcript onto the edited timeline. Words cut in half are dropped. */
export function retimeTranscript(transcript: Transcript, segments: Segment[]): Transcript {
  const words: Word[] = [];
  let offset = 0;
  for (const seg of segments) {
    for (const w of transcript.words) {
      if (w.type !== "word" || w.start < seg.start - 0.01 || w.end > seg.end + 0.01) continue;
      words.push({
        ...w,
        start: Math.max(0, w.start - seg.start) + offset,
        end: Math.min(seg.end - seg.start, w.end - seg.start) + offset,
      });
    }
    offset += seg.end - seg.start;
  }
  const spoken = withSpacing(words);
  return {
    ...transcript,
    text: words.map((w) => w.text).join(" "),
    words: spoken,
    audio_duration_secs: offset,
  };
}

export function edlDuration(segments: Segment[]): number {
  return segments.reduce((sum, s) => sum + (s.end - s.start), 0);
}

/**
 * Brings sources of different formats to one, so concat accepts them: a series
 * jingle rarely shares the rush's size, frame rate or audio layout, and may have
 * no sound at all.
 */
export interface EdlFormat {
  width: number;
  height: number;
  fps: number;
  /** Sources without an audio stream: they get silence. */
  silent: Set<string>;
}

/** ffmpeg arguments that render an EDL frame-accurately, with 5 ms fades against clicks. */
export function edlFfmpegArgs(segments: Segment[], output: string, opts: { crf?: number; format?: EdlFormat } = {}): string[] {
  if (segments.length === 0) throw new Error("EDL vide");
  const f = opts.format;
  const sources = [...new Set(segments.map((s) => s.source))];
  const inputs = sources.flatMap((s) => ["-i", s]);
  const parts: string[] = [];
  const labels: string[] = [];
  const vNorm = f ? `,scale=${f.width}:${f.height}:force_original_aspect_ratio=increase,crop=${f.width}:${f.height},setsar=1,fps=${f.fps},format=yuv420p` : "";
  const aNorm = f ? ",aresample=48000,aformat=sample_fmts=fltp:channel_layouts=stereo" : "";
  segments.forEach((seg, i) => {
    const src = sources.indexOf(seg.source);
    const len = seg.end - seg.start;
    const fade = Math.min(0.005, len / 4);
    parts.push(`[${src}:v]trim=start=${seg.start}:end=${seg.end},setpts=PTS-STARTPTS${vNorm}[v${i}]`);
    const audio = f?.silent.has(seg.source)
      ? `anullsrc=r=48000:cl=stereo,atrim=duration=${len},asetpts=PTS-STARTPTS${aNorm}`
      : `[${src}:a]atrim=start=${seg.start}:end=${seg.end},asetpts=PTS-STARTPTS${aNorm}`;
    parts.push(`${audio},afade=t=in:d=${fade},afade=t=out:st=${Math.max(0, len - fade)}:d=${fade}[a${i}]`);
    labels.push(`[v${i}][a${i}]`);
  });
  parts.push(`${labels.join("")}concat=n=${segments.length}:v=1:a=1[v][a]`);
  return [
    "-y", "-v", "error", ...inputs,
    "-filter_complex", parts.join(";"),
    "-map", "[v]", "-map", "[a]",
    "-c:v", "libx264", "-preset", "medium", "-crf", String(opts.crf ?? 18), "-pix_fmt", "yuv420p",
    "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart",
    output,
  ];
}
