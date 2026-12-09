import { describe, expect, it } from "vitest";
import { dropFlashFrames, edlDuration, keepAroundSilences, mergeSegments, retimeTranscript } from "../src/edl.js";
import type { Segment, Transcript } from "../src/schema.js";

describe("keepAroundSilences", () => {
  it("shaves the middle of a silence and leaves the breath around it", () => {
    const keep = keepAroundSilences(10, [{ start: 3, end: 5 }], 0.25);
    expect(keep).toEqual([
      { start: 0, end: 3.125 },
      { start: 4.875, end: 10 },
    ]);
  });

  it("trims dead air at both ends, keeping a short lead-in before speech", () => {
    const keep = keepAroundSilences(10, [{ start: 0, end: 1 }, { start: 9, end: 10 }], 0.25);
    expect(keep).toEqual([{ start: 0.875, end: 9.125 }]);
  });

  it("ignores a pause shorter than the breath", () => {
    expect(keepAroundSilences(5, [{ start: 2, end: 2.2 }], 0.25)).toEqual([{ start: 0, end: 5 }]);
  });
});

describe("mergeSegments", () => {
  const s = (start: number, end: number, source = "a.mp4"): Segment => ({ source, start, end });

  it("merges neighbours contiguous in the source", () => {
    expect(mergeSegments([s(0, 1), s(1.1, 2)])).toEqual([s(0, 2)]);
  });

  it("never sorts: a backwards jump stays in EDL order", () => {
    const edl = [s(10, 12), s(2, 4), s(4.1, 5)];
    expect(mergeSegments(edl)).toEqual([s(10, 12), s(2, 5)]);
  });

  it("does not merge across sources", () => {
    expect(mergeSegments([s(0, 1, "a"), s(1, 2, "b")])).toHaveLength(2);
  });
});

describe("dropFlashFrames", () => {
  const s = (start: number, end: number): Segment => ({ source: "a", start, end });

  it("drops anything under 0.3s", () => {
    expect(dropFlashFrames([s(0, 2), s(5, 5.2), s(8, 10)])).toEqual([s(0, 2), s(8, 10)]);
  });

  it("drops an isolated shot under 0.6s but keeps one with a close neighbour", () => {
    expect(dropFlashFrames([s(0, 2), s(5, 5.5), s(8, 10)])).toEqual([s(0, 2), s(8, 10)]);
    expect(dropFlashFrames([s(0, 2), s(2.2, 2.7), s(8, 10)])).toHaveLength(3);
  });
});

describe("retimeTranscript", () => {
  it("moves kept words onto the edited timeline and drops cut ones", () => {
    const t: Transcript = {
      language_code: "fr",
      text: "un deux trois",
      audio_duration_secs: 10,
      words: [
        { text: "un", start: 1, end: 1.5, type: "word", speaker_id: "s" },
        { text: "deux", start: 4, end: 4.5, type: "word", speaker_id: "s" },
        { text: "trois", start: 8, end: 8.5, type: "word", speaker_id: "s" },
      ],
    };
    const segs = [{ source: "a", start: 0.5, end: 2 }, { source: "a", start: 7.5, end: 9 }];
    const r = retimeTranscript(t, segs);
    expect(r.text).toBe("un trois");
    expect(r.audio_duration_secs).toBe(edlDuration(segs));
    const trois = r.words.find((w) => w.text === "trois")!;
    expect(trois.start).toBeCloseTo(2);
  });
});
