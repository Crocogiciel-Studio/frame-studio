import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { prepareCapcut } from "../src/capcut.js";
import { buildComposition } from "../src/compose.js";
import { execOk, which } from "../src/exec.js";
import { approveVersion } from "../src/journey.js";
import { exportKit } from "../src/kit.js";
import { createProject, projectPaths } from "../src/project.js";
import { writePrefs } from "../src/signature.js";
import { defaultExportVersion, exportableVersions, snapshotEdit } from "../src/snapshot.js";

let root: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "snapshot-"));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

const clip = (path: string, seconds: number) =>
  execOk("ffmpeg", ["-y", "-v", "error", "-f", "lavfi", "-i", `testsrc2=size=360x640:rate=30:duration=${seconds}`, "-f", "lavfi", "-i", `sine=d=${seconds}`, "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", path]);

describe.skipIf(!which("ffmpeg"))("a version keeps what it was made from", () => {
  it("exports the kept version, not the edit that moved on since", async () => {
    const { slug } = createProject("Épisode", root);
    const paths = projectPaths(slug, root);
    const rush = join(paths.rushes, "r.mp4");
    await clip(rush, 6);

    // v1: one shot.
    writeFileSync(join(paths.work, "edl.json"), JSON.stringify({ segments: [{ source: rush, start: 0, end: 1.5, note: "s1" }] }));
    writeFileSync(join(paths.work, "clean.mp4"), "montage v1");
    mkdirSync(join(paths.versions, "v1"), { recursive: true });
    expect(snapshotEdit(slug, "v1", root)).toMatchObject({ montage: true, animations: false });

    // The agent works on v2 meanwhile.
    writeFileSync(join(paths.work, "edl.json"), JSON.stringify({ segments: [{ source: rush, start: 0, end: 1.5 }, { source: rush, start: 3, end: 5 }] }));
    writeFileSync(join(paths.work, "clean.mp4"), "montage v2 en cours");
    mkdirSync(join(paths.versions, "v2"), { recursive: true });
    expect(exportableVersions(slug, root)).toEqual(["v1"]);
    expect(defaultExportVersion(slug, root)).toBe("v1");

    approveVersion(slug, "v1", root);
    const kit = await exportKit(slug, { root, animations: false });
    expect(kit).toMatchObject({ version: "v1", clips: 1 });
    expect(readFileSync(join(kit.dir, "montage-complet.mp4"), "utf8")).toBe("montage v1");

    const current = await exportKit(slug, { root, version: null, animations: false });
    expect(current).toMatchObject({ version: null, clips: 2 });

    await expect(exportKit(slug, { root, version: "v2" })).rejects.toThrow(/livrée avant/);

    // CapCut follows the same version, and rebuilds a kit made from another one.
    writePrefs({ capcut: true }, root);
    const plan = await prepareCapcut(slug, root);
    expect(plan).toMatchObject({ version: "v1", title: "Épisode — v1" });
    expect(readFileSync(plan.tracks[0]!.path, "utf8")).toBe("montage v1");
  }, 60_000);

  it("keeps the animation plan with its files, so the overlay of a past version renders from it", async () => {
    const { slug } = createProject("Anim", root);
    const paths = projectPaths(slug, root);
    await clip(join(paths.work, "clean.mp4"), 2);
    writeFileSync(join(paths.work, "edl.json"), JSON.stringify({ segments: [] }));
    writeFileSync(
      join(paths.work, "clean.json"),
      JSON.stringify({ language_code: "fr", text: "salut", words: [{ text: "salut", start: 0.2, end: 0.6, type: "word" }], audio_duration_secs: 2 }),
    );
    mkdirSync(join(paths.work, "broll"), { recursive: true });
    writeFileSync(join(paths.work, "broll", "mer.png"), "png");
    writeFileSync(join(paths.dir, "edit.json"), JSON.stringify({ texts: [{ start: 0, end: 1, text: "HOOK V1", kind: "hook" }], broll: [{ start: 1, end: 2, src: "work/broll/mer.png" }] }));
    mkdirSync(join(paths.versions, "v1"), { recursive: true });
    const snap = snapshotEdit(slug, "v1", root);
    expect(snap.animations).toBe(true);
    expect(JSON.parse(readFileSync(join(snap.dir, "edit.json"), "utf8"))).toMatchObject({ video: "montage.mp4", broll: [{ src: "broll/0-mer.png" }] });

    // The project's plan changes afterwards; the version's overlay does not.
    writeFileSync(join(paths.dir, "edit.json"), JSON.stringify({ texts: [{ start: 0, end: 1, text: "HOOK V2", kind: "hook" }] }));
    const comp = await buildComposition(slug, root, { overlay: true, base: snap.dir });
    const html = readFileSync(join(comp.dir, "index.html"), "utf8");
    expect(html).toContain("HOOK V1");
    expect(html).toContain("assets/broll-0.png");
  }, 60_000);
});
