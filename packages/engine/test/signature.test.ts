import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { execOk, which } from "../src/exec.js";
import { addReference, hasSignature, listReferences, readTokens, rhythmOf, writePrefs } from "../src/signature.js";

describe("rhythmOf", () => {
  it("measures cut pace and median shot", () => {
    const r = rhythmOf([1, 2, 4], 6);
    expect(r.cutsPerMinute).toBe(30);
    expect(r.medianShot).toBe(2);
  });
});

const hasFfmpeg = Boolean(which("ffmpeg"));
let ws: string;
let clip: string;

beforeAll(async () => {
  ws = mkdtempSync(join(tmpdir(), "sig-"));
  if (!hasFfmpeg) return;
  clip = join(ws, "ref.mp4");
  // Three flat colours, 1.5 s each: two hard cuts.
  await execOk("ffmpeg", [
    "-y", "-v", "error",
    "-f", "lavfi", "-i", "color=c=red:s=360x640:d=1.5",
    "-f", "lavfi", "-i", "color=c=blue:s=360x640:d=1.5",
    "-f", "lavfi", "-i", "color=c=yellow:s=360x640:d=1.5",
    "-f", "lavfi", "-i", "sine=d=4.5",
    "-filter_complex", "[0:v][1:v][2:v]concat=n=3:v=1:a=0[v]",
    "-map", "[v]", "-map", "3:a", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", clip,
  ]);
});
afterAll(() => rmSync(ws, { recursive: true, force: true }));

describe.skipIf(!hasFfmpeg)("addReference", () => {
  it("imports a file with its sheet and rhythm", async () => {
    const ref = await addReference(clip, "les coupes sèches", ws, new Date("2026-12-01T10:00:00Z"));
    expect(ref.rhythm.cuts).toHaveLength(2);
    expect(ref.note).toBe("les coupes sèches");
    expect(existsSync(join(ws, "signature", "references", ref.id, "sheet.png"))).toBe(true);
    expect(listReferences(ws).map((r) => r.id)).toEqual([ref.id]);
  });

  it("points to the file fallback when a link cannot be fetched", async () => {
    await expect(addReference("https://invalid.example/reel/x", "", ws, new Date("2026-12-01T11:00:00Z"))).rejects.toThrow(/dépose le fichier/);
    expect(listReferences(ws)).toHaveLength(1);
  });
});

describe("signature state", () => {
  it("has no signature until signature.md exists, and empty tokens by default", () => {
    const empty = mkdtempSync(join(tmpdir(), "sig-empty-"));
    expect(hasSignature(empty)).toBe(false);
    expect(readTokens(empty)).toEqual({ colors: {}, fonts: {}, prefs: { captions: true, texts: true, capcut: false } });
    expect(writePrefs({ captions: false }, empty).prefs).toEqual({ captions: false, texts: true, capcut: false });
    expect(readTokens(empty).prefs.captions).toBe(false);
    rmSync(empty, { recursive: true });
  });
});
