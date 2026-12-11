import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { groupCaptions } from "../src/captions.js";
import { buildComposition, composeHtml, EditPlan } from "../src/compose.js";
import { exec, execOk, which } from "../src/exec.js";
import { createProject, projectPaths, REPO_ROOT } from "../src/project.js";
import type { Word } from "../src/schema.js";
import { isValidated, readStoryboard, storyboardEdl, tightenSegments, validateStoryboard, type Storyboard } from "../src/storyboard.js";

const w = (text: string, start: number, end: number): Word => ({ text, start, end, type: "word", speaker_id: "s" });

describe("groupCaptions", () => {
  it("cuts on punctuation, pauses and size", () => {
    const words = [w("Bon,", 0, 0.3), w("je", 0.35, 0.5), w("vais", 0.5, 0.7), w("te", 0.7, 0.8), w("dire", 0.8, 1.1), w("un", 2, 2.2), w("secret.", 2.2, 2.6)];
    const groups = groupCaptions(words, { maxWords: 3 }).map((g) => g.words.map((x) => x.text).join(" "));
    expect(groups).toEqual(["Bon,", "je vais te", "dire", "un secret."]);
  });

  it("holds a group until the next one and marks emphasis without accents", () => {
    const g = groupCaptions([w("Apnée", 0, 0.4), w("profonde", 0.45, 0.9), w("ici", 1.0, 1.2)], { maxWords: 2, emphasis: ["apnee"] });
    expect(g[0]!.end).toBe(g[1]!.start);
    expect(g[0]!.words[0]!.emphasis).toBe(true);
  });
});

describe("tightenSegments", () => {
  it("shaves silences inside a kept segment and keeps EDL order", () => {
    const silences = new Map([["a", [{ start: 3, end: 5 }]]]);
    const out = tightenSegments([{ source: "a", start: 8, end: 10 }, { source: "a", start: 2, end: 6 }], silences);
    expect(out).toEqual([
      { source: "a", start: 8, end: 10 },
      { source: "a", start: 2, end: 3.2 },
      { source: "a", start: 4.8, end: 6 },
    ]);
  });

  it("never leaves a piece too short to hold a word", () => {
    const silences = new Map([["a", [{ start: 2.3, end: 4 }]]]);
    expect(tightenSegments([{ source: "a", start: 2, end: 6 }], silences)).toEqual([{ source: "a", start: 2, end: 6 }]);
  });
});

const plan = EditPlan.parse({
  zooms: [{ start: 1, end: 2, scale: 1.15 }],
  texts: [{ start: 0, end: 1.5, text: "3 min sans respirer ?", kind: "hook" }],
  captions: { emphasis: ["respirer"] },
});

describe("composeHtml", () => {
  const html = composeHtml(plan, {
    duration: 4,
    captions: groupCaptions([w("Sans", 0, 0.3), w("respirer", 0.3, 0.8), w("<b>", 1, 1.2)]),
    tokens: { colors: { accent: "#FF3366" }, fonts: {}, prefs: { captions: true, texts: true, capcut: false } },
    fontFaces: "",
    broll: new Map(),
  });

  it("is a full HTML document (lint requires it at the root) with one paused timeline", () => {
    expect(html.trimStart().toLowerCase().startsWith("<!doctype html>")).toBe(true);
    expect(html).toContain('data-composition-id="reel"');
    expect(html).toContain('window.__timelines["reel"] = tl;');
    expect(html).toContain("gsap.timeline({ paused: true })");
    expect(html).toContain("tl.set({}, {}, 4);");
  });

  it("leaves out captions and texts the creator turned off", () => {
    const bare = composeHtml(plan, {
      duration: 4,
      captions: groupCaptions([w("Sans", 0, 0.3)]),
      tokens: { colors: {}, fonts: {}, prefs: { captions: false, texts: false, capcut: false } },
      fontFaces: "",
      broll: new Map(),
    });
    expect(bare).not.toContain('class="clip cap"');
    expect(bare).not.toContain('class="clip txt');
    expect(bare).toContain('tl.to("#vwrap", { scale: 1.15');
  });

  it("keeps the video muted with its audio on a sibling track", () => {
    expect(html).toMatch(/<video id="vmain"[^>]*muted/);
    expect(html).toContain('<audio id="voice"');
  });

  it("applies the signature accent and escapes spoken text", () => {
    expect(html).toContain("#FF3366");
    expect(html).toContain("&lt;b&gt;");
    expect(html).not.toContain("<b></span>");
  });
});

describe("storyboard", () => {
  let root: string;
  beforeAll(() => {
    root = mkdtempSync(join(tmpdir(), "sb-"));
  });
  afterAll(() => rmSync(root, { recursive: true, force: true }));

  it("is validated by the creator only, then maps to an ordered EDL", () => {
    const { slug } = createProject("Apnée", root);
    const sb: Storyboard = {
      status: "draft",
      title: "Mondiaux",
      hook: { says: "J'ai tenu 6 minutes", text: "6 MIN SANS RESPIRER" },
      targetDuration: 40,
      sequences: [
        { id: "s1", purpose: "hook", rush: "a.mp4", start: 30, end: 33, says: "J'ai tenu 6 minutes" },
        { id: "s2", purpose: "contexte", rush: "a.mp4", start: 2, end: 10, says: "…" },
      ],
    };
    writeFileSync(projectPaths(slug, root).storyboard, JSON.stringify(sb));
    expect(readStoryboard(slug, root)!.status).toBe("draft");
    writeFileSync(projectPaths(slug, root).storyboard, JSON.stringify({ ...sb, status: "validated" }));
    expect(isValidated(readStoryboard(slug, root)!)).toBe(false);
    expect(validateStoryboard(slug, root).status).toBe("validated");
    expect(isValidated(readStoryboard(slug, root)!)).toBe(true);
    const edited = { ...readStoryboard(slug, root)!, sequences: [sb.sequences[1]!] };
    expect(isValidated(edited)).toBe(false);
    const edl = storyboardEdl(readStoryboard(slug, root)!, projectPaths(slug, root).rushes);
    expect(edl.map((s) => s.note)).toEqual(["s1", "s2"]);
  });
});

const canMedia = Boolean(which("ffmpeg"));

describe.skipIf(!canMedia)("buildComposition", () => {
  let root: string;
  beforeAll(() => {
    root = mkdtempSync(join(tmpdir(), "comp-"));
  });
  afterAll(() => rmSync(root, { recursive: true, force: true }));

  it("writes a HyperFrames project that passes hyperframes lint", async () => {
    const { slug } = createProject("Comp", root);
    const paths = projectPaths(slug, root);
    mkdirSync(paths.work, { recursive: true });
    await execOk("ffmpeg", ["-y", "-v", "error", "-f", "lavfi", "-i", "testsrc2=size=1920x1080:rate=30:duration=3", "-f", "lavfi", "-i", "sine=d=3", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", join(paths.work, "clean.mp4")]);
    writeFileSync(
      join(paths.work, "clean.json"),
      JSON.stringify({ language_code: "fr", text: "un deux trois", audio_duration_secs: 3, words: [w("Un", 0.2, 0.5), w("deux", 0.6, 0.9), w("trois.", 1, 1.4)] }),
    );
    writeFileSync(join(paths.dir, "edit.json"), JSON.stringify({ texts: [{ start: 0, end: 1.2, text: "Hook", kind: "hook" }], zooms: [{ start: 1, end: 2, scale: 1.1 }] }));

    const r = await buildComposition(slug, root);
    expect(r.captions).toBeGreaterThan(0);
    const html = readFileSync(join(r.dir, "index.html"), "utf8");
    expect(html).toContain("assets/video.mp4");

    const lint = await exec(join(REPO_ROOT, "node_modules", ".bin", "hyperframes"), ["lint", r.dir]);
    expect(lint.stdout + lint.stderr).not.toMatch(/\berror\b(?!s: 0)/i);
    expect(lint.code).toBe(0);
  }, 60_000);
});
