import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { execOk, which } from "../src/exec.js";
import { probe } from "../src/ffmpeg.js";
import { cmx3600, exportKit, timecode } from "../src/kit.js";
import { createProject, projectPaths } from "../src/project.js";

describe("EDL", () => {
  it("writes 30 fps timecodes and chains record times", () => {
    expect(timecode(61.5)).toBe("00:01:01:15");
    const edl = cmx3600("t", [{ name: "01-a.mp4", duration: 2 }, { name: "02-b.mp4", duration: 1.5 }]);
    expect(edl).toContain("001  AX       AA/V  C        00:00:00:00 00:00:02:00 00:00:00:00 00:00:02:00");
    expect(edl).toContain("002  AX       AA/V  C        00:00:00:00 00:00:01:15 00:00:02:00 00:00:03:15");
    expect(edl).toContain("* FROM CLIP NAME: 02-b.mp4");
  });
});

const root = mkdtempSync(join(tmpdir(), "kit-"));
afterAll(() => rmSync(root, { recursive: true, force: true }));

describe.skipIf(!which("ffmpeg"))("exportKit", () => {
  it("cuts numbered clips, exact and with margins, in EDL order", async () => {
    const { slug } = createProject("Kit", root);
    const paths = projectPaths(slug, root);
    const rush = join(paths.rushes, "r.mp4");
    await execOk("ffmpeg", ["-y", "-v", "error", "-f", "lavfi", "-i", "testsrc2=size=360x640:rate=30:duration=8", "-f", "lavfi", "-i", "sine=d=8", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", rush]);
    writeFileSync(join(paths.work, "edl.json"), JSON.stringify({ segments: [{ source: rush, start: 5, end: 6.5, note: "hook" }, { source: rush, start: 1, end: 3 }] }));

    const kit = await exportKit(slug, { root, animations: false });
    expect(kit.clips).toBe(2);
    expect(readdirSync(join(kit.dir, "plans"))).toEqual(["01-hook.mp4", "02-plan.mp4"]);
    expect((await probe(join(kit.dir, "plans", "01-hook.mp4"))).duration).toBeCloseTo(1.5, 1);
    expect((await probe(join(kit.dir, "plans-avec-marges", "01-hook.mp4"))).duration).toBeCloseTo(3.5, 1);
    expect(readFileSync(join(kit.dir, "montage.edl"), "utf8")).toContain("01-hook.mp4");
    expect(existsSync(join(kit.dir, "LISEZMOI.txt"))).toBe(true);
  }, 60_000);
});
