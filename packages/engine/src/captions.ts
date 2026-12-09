import type { Word } from "./schema.js";

export interface CaptionWord {
  text: string;
  start: number;
  end: number;
  emphasis: boolean;
}

export interface CaptionGroup {
  start: number;
  end: number;
  words: CaptionWord[];
}

export interface CaptionOptions {
  /** Most words shown at once. */
  maxWords?: number;
  /** Longest a group stays on screen, in seconds. */
  maxDuration?: number;
  /** A pause this long starts a new group. */
  breakGap?: number;
  /** Words to highlight (compared without accents or punctuation). */
  emphasis?: string[];
}

const bare = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\p{L}\p{N}]/gu, "");

/**
 * Groups words into short caption lines cut on sense: a group ends on punctuation,
 * on a pause, or when it is full. Each group stays until the next one starts, so
 * the screen never flickers empty mid-sentence.
 */
export function groupCaptions(words: Word[], opts: CaptionOptions = {}): CaptionGroup[] {
  const maxWords = opts.maxWords ?? 3;
  const maxDuration = opts.maxDuration ?? 1.2;
  const breakGap = opts.breakGap ?? 0.35;
  const emphasis = new Set((opts.emphasis ?? []).map(bare));
  const spoken = words.filter((w) => w.type === "word");
  const groups: CaptionGroup[] = [];
  let current: CaptionWord[] = [];

  const flush = () => {
    if (current.length) groups.push({ start: current[0]!.start, end: current.at(-1)!.end, words: current });
    current = [];
  };

  spoken.forEach((w, i) => {
    const prev = spoken[i - 1];
    if (current.length && prev && w.start - prev.end >= breakGap) flush();
    if (current.length && (current.length >= maxWords || w.end - current[0]!.start > maxDuration)) flush();
    current.push({ text: w.text.trim(), start: w.start, end: w.end, emphasis: emphasis.has(bare(w.text)) });
    if (/[.!?…:;,]$/.test(w.text.trim())) flush();
  });
  flush();

  // Hold each group until the next one, unless a real pause separates them.
  groups.forEach((g, i) => {
    const next = groups[i + 1];
    if (next && next.start - g.end < breakGap) g.end = next.start;
  });
  return groups;
}
