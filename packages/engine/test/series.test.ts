import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { groupCaptions } from "../src/captions.js";
import { composeHtml, EditPlan } from "../src/compose.js";
import { cutEdl, edlFormat, insertSpans } from "../src/cut.js";
import { dropFlashFrames, mergeSegments } from "../src/edl.js";
import { execOk, which } from "../src/exec.js";
import { probe, type MediaInfo } from "../src/ffmpeg.js";
import { createProject, projectPaths, readProject } from "../src/project.js";
import type { Segment, Word } from "../src/schema.js";
import {
  addSeriesInsert,
  createSeries,
  listSeries,
  mergeTokens,
  projectSignature,
  removeSeriesInsert,
  resolveSignature,
  seriesPaths,
  setProjectSeries,
  type ResolvedInsert,
} from "../src/series.js";
import { signaturePaths } from "../src/signature.js";
import { checkStoryboard, insertDurations, placeInserts, placeSeriesInserts, readStoryboard, storyboardEdl, tightenSegments, type Storyboard } from "../src/storyboard.js";
import { verify } from "../src/verify.js";

const hasFfmpeg = Boolean(which("ffmpeg"));
let root: string;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "series-"));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

function globalSignature(tokens: object = {}) {
  const sig = signaturePaths(root);
  mkdirSync(sig.dir, { recursive: true });
  writeFileSync(sig.rules, "# Signature\n");
  writeFileSync(sig.tokens, JSON.stringify(tokens));
}

const rule = (label: string, at: ResolvedInsert["at"]): ResolvedInsert => ({
  label,
  at,
  src: `assets/${label}.mp4`,
  path: `/ws/signature/series/s/assets/${label}.mp4`,
  ref: `signature/series/s/assets/${label}.mp4`,
  series: "s",
});

const speech = (id: string, purpose = "contexte") => ({ id, purpose, rush: "a.mp4", start: 0, end: 2, says: "…" });

function board(sequences: Storyboard["sequences"]): Storyboard {
  return { status: "draft", title: "t", hook: { says: "h", text: "H" }, targetDuration: 30, sequences };
}

describe("series layout", () => {
  it("creates a series, keeps its clips and resolves rules and tokens over the global layer", () => {
    globalSignature({ colors: { primary: "#111111", accent: "#FFD400" }, prefs: { captions: false } });
    const s = createSeries("Patatipatata", root);
    expect(s.id).toBe("patatipatata");
    expect(createSeries("Patatipatata", root).id).toBe("patatipatata-2");

    const paths = seriesPaths(s.id, root);
    writeFileSync(paths.rules, "# Série\n- Jingle après le hook\n");
    writeFileSync(paths.tokens, JSON.stringify({ colors: { accent: "#FF3366" } }));
    const jingle = join(root, "jingle final.mp4");
    writeFileSync(jingle, "x");
    addSeriesInsert(s.id, jingle, "after-hook", "jingle", root);
    expect(readFileSync(join(paths.assets, "jingle-final.mp4"), "utf8")).toBe("x");

    const r = resolveSignature(s.id, root);
    expect(r.rules).toEqual([signaturePaths(root).rules, paths.rules]);
    expect(r.tokens.colors).toEqual({ primary: "#111111", accent: "#FF3366" });
    expect(r.tokens.prefs).toEqual({ captions: false, texts: true, capcut: false });
    expect(r.inserts).toEqual([expect.objectContaining({ label: "jingle", at: "after-hook", ref: "signature/series/patatipatata/assets/jingle-final.mp4" })]);
    expect(listSeries(root).map((x) => x.id)).toEqual(["patatipatata", "patatipatata-2"]);
  });

  it("replaces a rule with the same label, and removes it on demand", () => {
    const s = createSeries("Série", root);
    const clip = join(root, "a.mp4");
    writeFileSync(clip, "x");
    addSeriesInsert(s.id, clip, "start", "jingle", root);
    const again = addSeriesInsert(s.id, clip, "end", "jingle", root);
    expect(again.inserts).toEqual([{ src: "assets/a-2.mp4", at: "end", label: "jingle" }]);
    expect(removeSeriesInsert(s.id, "jingle", root).inserts).toEqual([]);
    expect(() => removeSeriesInsert(s.id, "jingle", root)).toThrow(/aucun insert/);
  });

  it("is optional on a project, and refuses an unknown series", () => {
    const { slug } = createProject("Sans série", root);
    expect(projectSignature(slug, root).series).toBeNull();
    expect(() => setProjectSeries(slug, "nope", root)).toThrow(/série inconnue/);
    const s = createSeries("Ma série", root);
    setProjectSeries(slug, s.id, root);
    expect(readProject(slug, root).series).toBe(s.id);
    setProjectSeries(slug, null, root);
    expect(readProject(slug, root).series).toBeUndefined();
  });

  it("merges tokens one level deep", () => {
    expect(mergeTokens({ fonts: { title: "Garet", body: "Inter" } }, { fonts: { title: "Anton" }, logo: "l.png" })).toMatchObject({
      fonts: { title: "Anton", body: "Inter" },
      logo: "l.png",
    });
  });
});

describe("placeInserts", () => {
  const rules = [rule("jingle", "after-hook"), rule("intro", "start"), rule("outro", "end")];

  it("puts each clip at its anchor, after the whole hook run", () => {
    const sb = board([speech("s1", "hook"), speech("s2", "hook"), speech("s3"), speech("s4", "cta")]);
    const ids = placeInserts(sb, rules, new Map([[rules[0]!.ref, 2.5]])).sequences.map((s) => s.id);
    expect(ids).toEqual(["intro", "s1", "s2", "jingle", "s3", "s4", "outro"]);
    const jingle = placeInserts(sb, rules, new Map([[rules[0]!.ref, 2.5]])).sequences[3]!;
    expect(jingle).toMatchObject({ insert: rules[0]!.ref, start: 0, end: 2.5, purpose: "jingle" });
  });

  it("goes after the first sequence when none is labelled hook, and is idempotent", () => {
    const once = placeInserts(board([speech("s1"), speech("s2")]), [rules[0]!]);
    expect(once.sequences.map((s) => s.id)).toEqual(["s1", "jingle", "s2"]);
    expect(placeInserts(once, [rules[0]!])).toEqual(once);
  });

  it("moves a misplaced clip instead of doubling it, and avoids id clashes", () => {
    const misplaced = board([speech("jingle", "hook"), speech("s2"), { id: "j", purpose: "jingle", insert: rules[0]!.ref, start: 0, end: 3 }]);
    const ids = placeInserts(misplaced, [rules[0]!]).sequences.map((s) => s.id);
    expect(ids).toEqual(["jingle", "j", "s2"]);
    const fresh = placeInserts(board([speech("jingle", "hook")]), [rules[0]!]).sequences.map((s) => s.id);
    expect(fresh).toEqual(["jingle", "jingle-2"]);
  });
});

describe("inserts through the pipeline", () => {
  const ins: Segment = { source: "/j.mp4", start: 0, end: 0.4, insert: true, note: "jingle" };

  it("maps an insert to an exact segment, and speech to one with handles", () => {
    const sb = board([speech("s1", "hook"), { id: "j", purpose: "jingle", insert: "signature/j.mp4", start: 0 }]);
    const edl = storyboardEdl(sb, "/r", { root: "/ws", durations: new Map([["signature/j.mp4", 3]]) });
    expect(edl[1]).toEqual({ source: "/ws/signature/j.mp4", start: 0, end: 3, note: "j", insert: true });
    expect(edl[0]!.start).toBe(0);
    expect(() => storyboardEdl(sb, "/r", { root: "/ws" })).toThrow(/durée de l'insert/);
  });

  it("never tightens, merges or drops an insert", () => {
    const silences = new Map([["/j.mp4", [{ start: 0, end: 0.4 }]]]);
    expect(tightenSegments([ins], silences)).toEqual([ins]);
    expect(dropFlashFrames([ins])).toEqual([ins]);
    expect(mergeSegments([{ ...ins }, { ...ins, start: 0.4, end: 1 }])).toHaveLength(2);
  });

  it("finds the insert spans on the edited timeline", () => {
    expect(insertSpans([{ source: "/a", start: 10, end: 12 }, { ...ins, end: 3 }, { source: "/a", start: 20, end: 21 }])).toEqual([{ start: 2, end: 5 }]);
  });

  it("normalizes mixed sources to the speech format, with silence for a mute clip", () => {
    const info = (width: number, height: number, fps: number, hasAudio: boolean): MediaInfo => ({ duration: 5, width, height, fps, hasAudio, hasVideo: true, videoStartPts: 0 });
    const segs: Segment[] = [{ source: "/a", start: 0, end: 1 }, { ...ins }];
    expect(edlFormat([{ source: "/a", start: 0, end: 1 }], new Map([["/a", info(1080, 1920, 30, true)]]))).toBeUndefined();
    const f = edlFormat(segs, new Map([["/a", info(1080, 1920, 30, true)], ["/j.mp4", info(720, 1281, 25, false)]]))!;
    expect(f).toMatchObject({ width: 1080, height: 1920, fps: 30 });
    expect([...f.silent]).toEqual(["/j.mp4"]);
  });

  it("lays no caption, text, zoom or b-roll over an insert", () => {
    const w = (text: string, start: number, end: number): Word => ({ text, start, end, type: "word", speaker_id: "s" });
    const plan = EditPlan.parse({
      zooms: [{ start: 2.5, end: 3, scale: 1.2 }, { start: 6, end: 7, scale: 1.2 }],
      texts: [{ start: 2, end: 4, text: "SUR LE JINGLE" }],
      broll: [{ start: 3, end: 4, src: "b.mp4" }],
    });
    const html = composeHtml(plan, {
      duration: 8,
      captions: groupCaptions([w("Avant", 0, 0.5), w("lalala", 2.2, 2.8), w("après", 6, 6.5)]),
      tokens: { colors: {}, fonts: {}, prefs: { captions: true, texts: true, capcut: false } },
      fontFaces: "",
      broll: new Map(),
      inserts: [{ start: 2, end: 5 }],
    });
    expect(html).not.toContain("lalala");
    expect(html).not.toContain("SUR LE JINGLE");
    expect(html).not.toContain("broll0");
    expect(html).toContain("Avant");
    expect(html.match(/scale: 1\.2/g)).toHaveLength(1);
  });
});

describe.skipIf(!hasFfmpeg)("a series jingle, end to end on media", () => {
  async function clip(path: string, size: string, rate: number, seconds: number, audio: boolean) {
    await execOk("ffmpeg", [
      "-y", "-v", "error",
      "-f", "lavfi", "-i", `testsrc2=size=${size}:rate=${rate}:duration=${seconds}`,
      ...(audio ? ["-f", "lavfi", "-i", `sine=frequency=330:duration=${seconds}`, "-c:a", "aac"] : []),
      "-c:v", "libx264", "-pix_fmt", "yuv420p", ...(audio ? ["-shortest"] : []),
      path,
    ]);
  }

  it("is placed, checked, cut with the speech and verified", async () => {
    globalSignature();
    const s = createSeries("Patatipatata", root);
    const jingleSrc = join(root, "jingle.mp4");
    await clip(jingleSrc, "360x640", 25, 1.5, false);
    addSeriesInsert(s.id, jingleSrc, "after-hook", "jingle", root);

    const { slug } = createProject("Épisode 1", root, new Date(), { series: s.id });
    const paths = projectPaths(slug, root);
    await clip(join(paths.rushes, "a.mp4"), "540x960", 30, 6, true);
    writeFileSync(paths.storyboard, JSON.stringify(board([{ ...speech("s1", "hook"), end: 2 }, { ...speech("s2"), start: 3, end: 5.5 }])));

    const before = await checkStoryboard(slug, root);
    expect(before.ok).toBe(false);
    expect(before.errors.join()).toContain(`bin/frame storyboard place ${slug}`);

    const placed = await placeSeriesInserts(slug, root);
    expect(placed.changed).toBe(true);
    expect(placed.storyboard.sequences.map((q) => q.id)).toEqual(["s1", "jingle", "s2"]);
    expect((await checkStoryboard(slug, root)).ok).toBe(true);
    expect((await placeSeriesInserts(slug, root)).changed).toBe(false);

    const sb = readStoryboard(slug, root)!;
    const segments = storyboardEdl(sb, paths.rushes, { root, durations: await insertDurations(sb, root) });
    const out = join(paths.work, "clean.mp4");
    const cut = await cutEdl(segments, out);
    expect(cut.normalized).toBe(true);
    const info = await probe(out);
    expect([info.width, info.height]).toEqual([540, 960]);
    expect(info.hasAudio).toBe(true);
    expect(info.duration).toBeCloseTo(cut.expected, 0);

    const required = projectSignature(slug, root).inserts.map((r) => ({ label: r.label, path: r.path }));
    const ok = await verify(out, { inserts: { required, sources: segments.filter((x) => x.insert).map((x) => x.source) } });
    expect(ok.checks.find((c) => c.id === "series")!.ok).toBe(true);
    const missing = await verify(out, { inserts: { required, sources: [] } });
    expect(missing.checks.find((c) => c.id === "series")).toMatchObject({ ok: false, detail: "absents du montage : jingle" });
  }, 60_000);
});
