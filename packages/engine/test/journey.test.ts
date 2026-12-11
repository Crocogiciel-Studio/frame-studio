import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { approveVersion, projectJourney, signatureJourney } from "../src/journey.js";
import { createProject, projectPaths, readProject } from "../src/project.js";
import { signaturePaths } from "../src/signature.js";
import { validateStoryboard } from "../src/storyboard.js";

let root: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "journey-"));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

const report = (ok: boolean) => JSON.stringify({ file: "x", ok, checks: [{ id: "loudness", ok, detail: "" }] });

describe("projectJourney", () => {
  it("walks a project from the signature to the export, one step at a time", () => {
    const { slug } = createProject("Épisode", root);
    const paths = projectPaths(slug, root);
    const at = () => projectJourney(slug, root);

    expect(at()).toMatchObject({ current: "signature", action: "open-signature", turn: "creator" });

    const sig = signaturePaths(root);
    mkdirSync(sig.dir, { recursive: true });
    writeFileSync(sig.rules, "# Signature\n");
    expect(at()).toMatchObject({ current: "rushes", action: "upload-rushes" });

    writeFileSync(join(paths.rushes, "a.mov"), "x");
    expect(at()).toMatchObject({ current: "idea", action: "write-idea" });

    writeFileSync(paths.chat, JSON.stringify({ at: "t", role: "user", text: "mon idée" }) + "\n");
    expect(at()).toMatchObject({ current: "storyboard", action: "wait-agent", turn: "agent" });

    writeFileSync(
      paths.storyboard,
      JSON.stringify({ status: "draft", title: "t", hook: { says: "h", text: "H" }, targetDuration: 30, sequences: [{ id: "s1", purpose: "hook", rush: "a.mov", start: 0, end: 2, says: "h" }] }),
    );
    expect(at()).toMatchObject({ current: "storyboard", action: "open-storyboard", turn: "creator" });

    validateStoryboard(slug, root);
    expect(at()).toMatchObject({ current: "edit", action: "wait-agent", turn: "agent" });

    // A version being built (no report yet) is not a delivered one.
    mkdirSync(join(paths.versions, "v1"), { recursive: true });
    expect(at().current).toBe("edit");
    writeFileSync(join(paths.versions, "v1", "report.json"), report(false));
    expect(at()).toMatchObject({ current: "review", action: "review-version", version: "v1" });
    expect(at().next).toContain("contrôles en échec");

    mkdirSync(join(paths.versions, "v2"), { recursive: true });
    writeFileSync(join(paths.versions, "v2", "report.json"), report(true));
    expect(at()).toMatchObject({ current: "review", version: "v2" });

    approveVersion(slug, "v2", root);
    expect(readProject(slug, root).approved).toBe("v2");
    expect(at()).toMatchObject({ current: "export", action: "export", version: "v2" });
    expect(at().steps.filter((s) => s.state === "done").map((s) => s.id)).toEqual(["signature", "rushes", "idea", "storyboard", "edit", "review"]);
  });

  it("refuses to keep a version that does not exist, and can take a choice back", () => {
    const { slug } = createProject("X", root);
    expect(() => approveVersion(slug, "v9", root)).toThrow(/version inconnue/);
    mkdirSync(join(projectPaths(slug, root).versions, "v1"), { recursive: true });
    approveVersion(slug, "v1", root);
    approveVersion(slug, null, root);
    expect(readProject(slug, root).approved).toBeUndefined();
  });
});

describe("signatureJourney", () => {
  it("lists what the signature still misses", () => {
    expect(signatureJourney(root)).toMatchObject({ ready: false, next: expect.stringContaining("Présente-toi") });
    const sig = signaturePaths(root);
    mkdirSync(sig.dir, { recursive: true });
    writeFileSync(sig.chat, JSON.stringify({ role: "user", text: "salut" }) + "\n");
    writeFileSync(sig.tokens, JSON.stringify({ colors: { primary: "#000000" } }));
    expect(signatureJourney(root).next).toContain("reels que tu aimes");
    writeFileSync(sig.rules, "# Signature\n");
    expect(signatureJourney(root).ready).toBe(true);
  });
});
