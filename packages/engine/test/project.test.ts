import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createProject, listProjects, listVersions, nextVersion, projectDir, slugify } from "../src/project.js";

let root: string;
afterEach(() => {
  if (root) rmSync(root, { recursive: true, force: true });
});

describe("projects", () => {
  it("slugifies French titles", () => {
    expect(slugify("Les Mondiaux d'Apnée !")).toBe("les-mondiaux-d-apnee");
  });

  it("creates, lists and never reuses a slug", () => {
    root = mkdtempSync(join(tmpdir(), "frame-ws-"));
    const a = createProject("Apnée", root, new Date("2026-01-01"));
    const b = createProject("Apnée", root, new Date("2026-01-02"));
    expect(a.slug).toBe("apnee");
    expect(b.slug).toBe("apnee-2");
    expect(listProjects(root).map((p) => p.slug)).toEqual(["apnee-2", "apnee"]);
  });

  it("appends versions", () => {
    root = mkdtempSync(join(tmpdir(), "frame-ws-"));
    const { slug } = createProject("Reel", root);
    expect(nextVersion(slug, root)).toBe("v1");
    expect(nextVersion(slug, root)).toBe("v2");
    expect(listVersions(slug, root)).toEqual(["v1", "v2"]);
  });

  it("rejects a path-traversal slug", () => {
    root = mkdtempSync(join(tmpdir(), "frame-ws-"));
    expect(() => projectDir("../etc", root)).toThrow();
  });
});
