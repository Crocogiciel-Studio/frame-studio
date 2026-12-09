import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { edlDuration, edlFfmpegArgs, keepAroundSilences } from "../src/edl.js";
import { execOk, which } from "../src/exec.js";
import { detectSilences, probe } from "../src/ffmpeg.js";
import { contactSheet } from "../src/frames.js";
import { master } from "../src/master.js";
import { verify } from "../src/verify.js";

const hasFfmpeg = Boolean(which("ffmpeg"));
let dir: string;
let rush: string;

// A 6 s vertical rush: a tone that goes silent at 1–2 s and 3.5–4.5 s.
beforeAll(async () => {
  if (!hasFfmpeg) return;
  dir = mkdtempSync(join(tmpdir(), "frame-test-"));
  rush = join(dir, "rush.mp4");
  await execOk("ffmpeg", [
    "-y", "-v", "error",
    "-f", "lavfi", "-i", "testsrc2=size=360x640:rate=30:duration=6",
    "-f", "lavfi", "-i", "sine=frequency=440:duration=6",
    "-af", "volume=enable='between(t,1,2)+between(t,3.5,4.5)':volume=0",
    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest",
    rush,
  ]);
});

afterAll(() => {
  if (dir) rmSync(dir, { recursive: true, force: true });
});

describe.skipIf(!hasFfmpeg)("media pipeline", () => {
  it("finds the two silences", async () => {
    const s = await detectSilences(rush);
    expect(s).toHaveLength(2);
    expect(s[0]!.start).toBeCloseTo(1, 1);
    expect(s[1]!.end).toBeCloseTo(4.5, 1);
  });

  it("cuts them and lands on the EDL duration", async () => {
    const { duration } = await probe(rush);
    const keep = keepAroundSilences(duration, await detectSilences(rush, -42, 0.35));
    const segments = keep.map((r) => ({ source: rush, ...r }));
    const out = join(dir, "cut.mp4");
    await execOk("ffmpeg", edlFfmpegArgs(segments, out));
    const info = await probe(out);
    expect(Math.abs(info.duration - edlDuration(segments))).toBeLessThan(0.1);
    expect(info.duration).toBeLessThan(duration - 1.1);

    const report = await verify(out, { size: { width: 360, height: 640 } });
    expect(report.checks.find((c) => c.id === "dead-air")!.ok).toBe(true);
    expect(report.checks.find((c) => c.id === "size")!.ok).toBe(true);
  });

  it("flags the dead air left in the raw rush", async () => {
    const report = await verify(rush);
    expect(report.ok).toBe(false);
    expect(report.checks.find((c) => c.id === "dead-air")!.ok).toBe(false);
  });

  it("builds a contact sheet", async () => {
    const sheet = await contactSheet(rush, join(dir, "sheet.png"), { cols: 3, rows: 2 });
    const info = await probe(sheet.path);
    expect(info.width).toBe(960);
    expect(sheet.times).toHaveLength(6);
  });

  it("masters to -14 LUFS", async () => {
    const out = join(dir, "master.mp4");
    const r = await master(rush, out);
    expect(Math.abs(r.after + 14)).toBeLessThan(1.5);
    expect(r.truePeak).toBeLessThanOrEqual(-0.8);
  }, 60_000);
});
