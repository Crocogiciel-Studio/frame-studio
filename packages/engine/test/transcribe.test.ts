import { describe, expect, it } from "vitest";
import { parseSilences } from "../src/ffmpeg.js";
import { alignToSilences } from "../src/transcribe/align.js";
import { normalizeWhisper } from "../src/transcribe/whisper-cpp.js";
import type { Word } from "../src/schema.js";
import { findRepeats } from "../src/verify.js";

const w = (text: string, start: number, end: number): Word => ({ text, start, end, type: "word", speaker_id: "s" });

describe("normalizeWhisper", () => {
  it("drops non-speech markers and folds punctuation onto the previous word", () => {
    const words = normalizeWhisper([
      { text: "[BLANK_AUDIO]", offsets: { from: 0, to: 500 } },
      { text: " Bonjour", offsets: { from: 500, to: 900 } },
      { text: ",", offsets: { from: 900, to: 950 } },
      { text: " toi", offsets: { from: 1200, to: 1500 } },
    ]);
    expect(words.map((x) => x.text)).toEqual(["Bonjour,", " ", "toi"]);
    expect(words[1]!.type).toBe("spacing");
  });
});

describe("alignToSilences", () => {
  it("recovers a pause a stretched word swallowed", () => {
    const out = alignToSilences([w("un", 0, 2), w("deux", 2, 3)], [{ start: 0.6, end: 1.5 }]);
    const spoken = out.filter((x) => x.type === "word");
    expect(spoken[0]!.end).toBeCloseTo(0.6);
    expect(spoken[1]!.start).toBeCloseTo(1.5);
    expect(out.some((x) => x.type === "spacing")).toBe(true);
  });

  it("collapses a phantom word parked inside a long silence", () => {
    const out = alignToSilences([w("le", 1, 3)], [{ start: 0.5, end: 4 }]);
    expect(out[0]!.start).toBeCloseTo(3.9);
    expect(out[0]!.end).toBeCloseTo(4);
  });

  it("keeps words monotonic", () => {
    const out = alignToSilences([w("a", 0, 1.2), w("b", 1, 2)], []).filter((x) => x.type === "word");
    expect(out[1]!.start).toBeGreaterThanOrEqual(out[0]!.end);
  });
});

describe("parseSilences", () => {
  it("reads silencedetect output", () => {
    const log = "[silencedetect @ 0x1] silence_start: 1.002\n[silencedetect @ 0x1] silence_end: 2.5 | silence_duration: 1.498";
    expect(parseSilences(log)).toEqual([{ start: 1.002, end: 2.5 }]);
  });
});

describe("findRepeats", () => {
  it("spots a sentence said twice in a row", () => {
    const text = "donc là je vais vous montrer donc là je vais vous montrer le truc".split(" ");
    const words = text.map((t, i) => w(t, i, i + 0.5));
    expect(findRepeats({ language_code: "fr", text: "", audio_duration_secs: 20, words })).toContain("donc la je vais vous");
  });
});
