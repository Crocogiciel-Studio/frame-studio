import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { addComment, readComments, removeComment, takeBatch } from "../src/comments.js";
import { createProject, projectPaths } from "../src/project.js";

let root: string;
afterEach(() => root && rmSync(root, { recursive: true, force: true }));

function version() {
  root = mkdtempSync(join(tmpdir(), "cm-"));
  const { slug } = createProject("Reel", root);
  mkdirSync(join(projectPaths(slug, root).versions, "v1"), { recursive: true });
  return slug;
}

describe("comments", () => {
  it("keeps comments sorted by time and removes one", () => {
    const slug = version();
    const late = addComment(slug, "v1", { time: 9, text: "fin trop longue" }, root);
    addComment(slug, "v1", { time: 2, text: "hook" }, root);
    expect(readComments(slug, "v1", root).map((c) => c.time)).toEqual([2, 9]);
    removeComment(slug, "v1", late.id, root);
    expect(readComments(slug, "v1", root)).toHaveLength(1);
  });

  it("batches pending comments once, with zone and frame command", () => {
    const slug = version();
    addComment(slug, "v1", { time: 65.25, zone: { x: 0.7, y: 0.8, w: 0.2, h: 0.1 }, text: "logo caché" }, root);
    const { message, count } = takeBatch(slug, "v1", root);
    expect(count).toBe(1);
    expect(message).toContain("à 1:05.3");
    expect(message).toContain("zone bas-droite");
    expect(message).toContain("-t 65.25");
    expect(readComments(slug, "v1", root)[0]!.status).toBe("sent");
    expect(() => takeBatch(slug, "v1", root)).toThrow(/aucun commentaire/);
  });

  it("rejects a malformed version name", () => {
    const slug = version();
    expect(() => readComments(slug, "../v1", root)).toThrow();
  });
});
