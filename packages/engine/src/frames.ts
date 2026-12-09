import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { exec, execOk } from "./exec.js";
import { probe } from "./ffmpeg.js";

/** One PNG per timecode, for the agent to look at. Returns the written paths. */
export async function extractFrames(input: string, times: number[], outDir: string, width = 540): Promise<string[]> {
  mkdirSync(outDir, { recursive: true });
  const paths: string[] = [];
  for (const t of times) {
    const path = join(outDir, `frame-${t.toFixed(2).padStart(7, "0")}.png`);
    await execOk("ffmpeg", ["-y", "-v", "error", "-ss", String(t), "-i", input, "-frames:v", "1", "-vf", `scale=${width}:-2`, path]);
    paths.push(path);
  }
  return paths;
}

let drawtext: Promise<boolean> | undefined;

/** Homebrew's ffmpeg ships without libfreetype, hence without `drawtext`. */
export function hasDrawtext(): Promise<boolean> {
  drawtext ??= exec("ffmpeg", ["-hide_banner", "-filters"]).then((r) => /\bdrawtext\b/.test(r.stdout));
  return drawtext;
}

/** A grid of evenly spaced frames with their timecode burned in: one image covers a whole video. */
export async function contactSheet(input: string, output: string, opts: { cols?: number; rows?: number } = {}): Promise<{ path: string; times: number[] }> {
  const cols = opts.cols ?? 6;
  const rows = opts.rows ?? 5;
  const { duration } = await probe(input);
  const n = cols * rows;
  const step = duration / n;
  const times = Array.from({ length: n }, (_, i) => +(step * (i + 0.5)).toFixed(2));
  // Without drawtext the sheet has no burned-in timecodes; `times` still gives them, cell by cell.
  const vf = [
    `fps=1/${step}`,
    "scale=320:-2",
    ...((await hasDrawtext()) ? ["drawtext=text='%{pts\\:hms}':x=8:y=8:fontsize=20:fontcolor=white:box=1:boxcolor=black@0.6"] : []),
    `tile=${cols}x${rows}`,
  ].join(",");
  await execOk("ffmpeg", ["-y", "-v", "error", "-i", input, "-vf", vf, "-frames:v", "1", output]);
  return { path: output, times };
}
