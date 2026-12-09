import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { execOk, which } from "../src/exec.js";
import { detectHits, listen, perSecond, soundWithoutSpeech } from "../src/listen.js";
import { collapseCuts, rhythmOf } from "../src/signature.js";

describe("hits and beds", () => {
  it("finds a sharp attack once, not on every frame of it", () => {
    const env = [-60, -60, -60, -20, -18, -19, -60, -60, -60, -15, -30, -22];
    expect(detectHits(env)).toEqual([0.15, 0.45]);
  });

  it("finds sound without speech", () => {
    const env = Array.from({ length: 40 }, (_, i) => (i < 20 ? -20 : -80));
    expect(soundWithoutSpeech(env, [{ start: 0, end: 0.4 }])).toEqual([{ start: 0.55, end: 1 }]);
  });

  it("summarises loudness per second", () => {
    expect(perSecond(Array(40).fill(-30))).toEqual([-30, -30]);
  });
});

describe("rhythm", () => {
  it("counts a glitch burst as one cut", () => {
    expect(collapseCuts([1, 6.2, 6.3, 6.4, 6.5, 7.9, 12])).toEqual([1, 6.2, 7.9, 12]);
    expect(rhythmOf([6.2, 6.25, 6.3], 30).cuts).toEqual([6.2]);
  });
});

const dir = mkdtempSync(join(tmpdir(), "listen-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe.skipIf(!which("ffmpeg"))("listen", () => {
  it("hears a hit after a silence and draws the spectrogram", async () => {
    const wav = join(dir, "a.wav");
    // 1 s silence, then a tone: one hit at 1 s.
    await execOk("ffmpeg", ["-y", "-v", "error", "-f", "lavfi", "-i", "anullsrc=r=16000:cl=mono:d=1", "-f", "lavfi", "-i", "sine=f=500:d=1:r=16000", "-filter_complex", "[0][1]concat=n=2:v=0:a=1", wav]);
    const r = await listen(wav, join(dir, "listen.png"));
    expect(r.hits.length).toBe(1);
    expect(r.hits[0]).toBeCloseTo(1, 0);
    expect(r.silences[0]!.end).toBeCloseTo(1, 1);
    expect(r.loudnessPerSecond).toHaveLength(2);
  });
});
