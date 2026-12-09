import type { Range, Word } from "../schema.js";

// whisper stretches words across pauses instead of leaving gaps: measured on a
// test clip, three real pauses (0.93s / 0.65s / 0.71s) were swallowed whole, so
// the silence cutter saw no gap at all. This pass snaps word edges back to the
// silences ffmpeg actually hears.

/** A word lying wholly inside a pause this long is a phantom whisper parked there. */
const PHANTOM_MIN_SILENCE = 0.8;
const PHANTOM_DUR = 0.1;
const MIN_DUR = 0.02;

export function alignToSilences(words: Word[], silences: Range[]): Word[] {
  const spoken = words.filter((w) => w.type === "word").map((w) => ({ ...w }));

  for (const w of spoken) {
    for (const { start: s, end: e } of silences) {
      if (w.end <= s || w.start >= e) continue;
      if (w.start >= s && w.end <= e) {
        // Nothing is audible here, so collapsing the token cannot clip speech.
        if (e - s >= PHANTOM_MIN_SILENCE) {
          w.start = Math.max(s, e - PHANTOM_DUR);
          w.end = e;
        }
        break;
      }
      if (w.start < s && w.end > e) w.end = s;
      else if (w.end > s && w.end <= e) w.end = s;
      else if (w.start >= s && w.start < e) w.start = e;
    }
  }

  // Pull a late start back to the real onset; only ever moves a start earlier.
  for (let i = 0; i < spoken.length; i++) {
    const w = spoken[i]!;
    const floor = i > 0 ? spoken[i - 1]!.end : 0;
    let onset: number | null = null;
    for (const { end: e } of silences) {
      if (e >= floor && e <= w.start && (onset === null || e > onset)) onset = e;
    }
    if (onset !== null && onset < w.start) w.start = Math.max(floor, onset);
  }

  for (let i = 0; i < spoken.length; i++) {
    const w = spoken[i]!;
    const prev = spoken[i - 1];
    const next = spoken[i + 1];
    if (prev && w.start < prev.end) w.start = prev.end;
    if (w.end < w.start + MIN_DUR) w.end = w.start + MIN_DUR;
    if (next && w.end > next.start && next.start > w.start + MIN_DUR) w.end = next.start;
  }

  return withSpacing(spoken);
}

/** Rebuilds the Scribe `spacing` entries between consecutive words. */
export function withSpacing(spoken: Word[]): Word[] {
  const out: Word[] = [];
  spoken.forEach((w, i) => {
    const prev = spoken[i - 1];
    if (prev && w.start > prev.end) {
      out.push({ text: " ", start: prev.end, end: w.start, type: "spacing", speaker_id: w.speaker_id });
    }
    out.push(w);
  });
  return out;
}
