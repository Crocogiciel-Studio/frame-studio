import { existsSync, mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { prepareCapcut, readHandoff, recordHandoff } from "../src/capcut.js";
import { execOk, which } from "../src/exec.js";
import { approveVersion, projectJourney } from "../src/journey.js";
import { createProject, projectPaths } from "../src/project.js";
import { signaturePaths, writePrefs } from "../src/signature.js";

let root: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "capcut-"));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

describe("CapCut handoff", () => {
  it("refuses until the creator turns it on, and never sends by default", async () => {
    const { slug } = createProject("Épisode", root);
    await expect(prepareCapcut(slug, root)).rejects.toThrow(/désactivé.*kit CapCut/s);
  });

  it("records what the plugin did, outside the kit folder, and closes the export step", () => {
    const { slug } = createProject("Épisode", root);
    const sig = signaturePaths(root);
    mkdirSync(sig.dir, { recursive: true });
    writeFileSync(sig.rules, "# s\n");
    const paths = projectPaths(slug, root);
    mkdirSync(join(paths.versions, "v1"), { recursive: true });
    writeFileSync(join(paths.versions, "v1", "report.json"), JSON.stringify({ file: "x", ok: true, checks: [] }));
    approveVersion(slug, "v1", root);

    const failed = recordHandoff(slug, { status: "failed", version: "v1", detail: "plugin absent" }, root);
    expect(failed).toMatchObject({ status: "failed", version: "v1", draft: null });
    expect(projectJourney(slug, root).steps.find((s) => s.id === "export")!.state).not.toBe("done");

    recordHandoff(slug, { status: "sent", version: "v1", draft: "Épisode" }, root);
    expect(readHandoff(slug, root)).toMatchObject({ status: "sent", draft: "Épisode", version: "v1" });
    expect(existsSync(join(paths.dir, "export", "capcut-handoff.json"))).toBe(true);
    expect(projectJourney(slug, root).steps.find((s) => s.id === "export")!.state).toBe("done");
  });

  it.skipIf(!which("ffmpeg"))("builds the kit when missing or older than the edit, then lists the tracks", async () => {
    writePrefs({ capcut: true, captions: false }, root);
    const { slug } = createProject("Épisode", root);
    const paths = projectPaths(slug, root);
    const rush = join(paths.rushes, "r.mp4");
    await execOk("ffmpeg", ["-y", "-v", "error", "-f", "lavfi", "-i", "testsrc2=size=360x640:rate=30:duration=3", "-f", "lavfi", "-i", "sine=d=3", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", rush]);
    writeFileSync(join(paths.work, "edl.json"), JSON.stringify({ segments: [{ source: rush, start: 0, end: 2 }] }));
    writeFileSync(join(paths.work, "clean.mp4"), "edit");

    const plan = await prepareCapcut(slug, root);
    expect(plan).toMatchObject({ title: "Épisode", version: null });
    expect(plan.tracks).toEqual([{ role: "montage", path: join(paths.dir, "export", "capcut", "montage-complet.mp4"), start: 0 }]);
    expect(plan.avoid.join()).toContain("sous-titres");

    // A newer edit makes the kit stale: it is rebuilt.
    const before = Date.parse((await import("../src/kit.js")).readKit(slug, root)!.createdAt);
    utimesSync(join(paths.work, "clean.mp4"), new Date(before + 60_000), new Date(before + 60_000));
    await prepareCapcut(slug, root);
    expect(Date.parse((await import("../src/kit.js")).readKit(slug, root)!.createdAt)).toBeGreaterThan(before);
  }, 60_000);
});
