import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { exec, execOk, which } from "./exec.js";
import { contactSheet } from "./frames.js";
import { master } from "./master.js";
import { nextVersion, projectPaths, REPO_ROOT } from "./project.js";
import { insertSpans } from "./cut.js";
import { Edl, type Report } from "./schema.js";
import { projectSignature } from "./series.js";
import { transcribeFile } from "./transcribe/index.js";
import { whisperCpp } from "./transcribe/whisper-cpp.js";
import { compositionIssues, verify } from "./verify.js";
import { snapshotEdit, type Snapshot } from "./snapshot.js";

const HYPERFRAMES = join(REPO_ROOT, "node_modules", ".bin", "hyperframes");

/** Lints and renders `work/comp/` to `work/render.mp4`. */
export async function renderComposition(slug: string, opts: { quality?: "draft" | "standard" | "high"; root?: string } = {}): Promise<{ output: string; lint: string }> {
  const dir = join(projectPaths(slug, opts.root).work, "comp");
  if (!existsSync(join(dir, "index.html"))) throw new Error("pas de composition : lance `frame compose` d'abord");
  const files = readdirSync(dir, { recursive: true, encoding: "utf8" })
    .filter((f) => f.endsWith(".html"))
    .map((f) => ({ path: f, head: readFileSync(join(dir, f), "utf8").slice(0, 400) }));
  const doctype = compositionIssues(files);
  if (doctype.length) throw new Error(`<!DOCTYPE> en tête de ${doctype.join(", ")} : les sous-compositions disparaîtraient`);
  const lint = await exec(HYPERFRAMES, ["lint", dir]);
  if (lint.code !== 0) throw new Error(`hyperframes lint a échoué :\n${(lint.stdout + lint.stderr).trim().slice(-1500)}`);
  const output = join(projectPaths(slug, opts.root).work, "render.mp4");
  await execOk(HYPERFRAMES, ["render", dir, "-o", output, "--quality", opts.quality ?? "standard", "--quiet"], { cwd: dir });
  return { output, lint: (lint.stdout + lint.stderr).trim() };
}

/**
 * Turns a render into the next version: master, contact sheet, fresh transcript
 * and the checks. A version is never overwritten; a failed one stays visible as failed.
 */
export async function deliver(
  slug: string,
  video: string,
  opts: { sentinels?: string[]; muteZones?: { start: number; end: number }[]; root?: string } = {},
): Promise<{ version: string; report: Report; source: Snapshot | { error: string } }> {
  const version = nextVersion(slug, opts.root);
  const dir = join(projectPaths(slug, opts.root).versions, version);
  const out = join(dir, "video.mp4");
  await master(video, out);
  // What the version was made from, for a kit or a CapCut draft of this very version later.
  let source: Snapshot | { error: string };
  try {
    source = snapshotEdit(slug, version, opts.root);
  } catch (err) {
    source = { error: (err as Error).message };
  }
  await contactSheet(out, join(dir, "sheet.png"));

  const engine = whisperCpp(join(REPO_ROOT, "models"));
  const transcript = which("whisper-cli") ? await transcribeFile(out, engine, { language: "fr" }) : undefined;
  if (transcript) writeFileSync(join(dir, "transcript.json"), JSON.stringify(transcript, null, 2) + "\n");

  // The speech edit says where the inserts are; the series says which ones must be there.
  const edlPath = join(projectPaths(slug, opts.root).work, "edl.json");
  const segments = existsSync(edlPath) ? Edl.parse(JSON.parse(readFileSync(edlPath, "utf8"))).segments : [];
  const required = projectSignature(slug, opts.root).inserts;
  const report = await verify(out, {
    size: { width: 1080, height: 1920 },
    loudness: -14,
    transcript,
    sentinels: opts.sentinels,
    muteZones: [...(opts.muteZones ?? []), ...insertSpans(segments)],
    inserts: required.length ? { required: required.map((r) => ({ label: r.label, path: r.path })), sources: segments.filter((s) => s.insert).map((s) => s.source) } : undefined,
  });
  writeFileSync(join(dir, "report.json"), JSON.stringify({ ...report, file: `versions/${version}/video.mp4` }, null, 2) + "\n");
  return { version, report, source };
}
