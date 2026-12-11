import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { extname, join } from "node:path";
import { z } from "zod";
import { exec } from "./exec.js";
import { probe } from "./ffmpeg.js";
import { contactSheet } from "./frames.js";
import { workspaceRoot } from "./project.js";

export function signaturePaths(root = workspaceRoot()) {
  const dir = join(root, "signature");
  return {
    dir,
    rules: join(dir, "signature.md"),
    tokens: join(dir, "tokens.json"),
    references: join(dir, "references"),
    chat: join(dir, "chat.jsonl"),
    /** Files the creator dropped in the signature chat. */
    attachments: join(dir, "attachments"),
  };
}

/** The brand side of a signature: what a composition reads to dress a reel. */
export const Tokens = z.object({
  colors: z.object({ primary: z.string(), accent: z.string(), text: z.string(), background: z.string() }).partial().default({}),
  fonts: z.object({ title: z.string(), body: z.string(), captions: z.string() }).partial().default({}),
  logo: z.string().optional(),
  /**
   * What the creator wants burned in. Some add captions and text themselves
   * (Edits, CapCut) and only want the cut and the animations.
   */
  prefs: z
    .object({
      captions: z.boolean().default(true),
      texts: z.boolean().default(true),
      /**
       * Opt-in: the agent may send a reel to the creator's CapCut account with the
       * official CapCut plugin (Codex only). The files then leave the machine.
       */
      capcut: z.boolean().default(false),
    })
    .default({}),
});
export type Tokens = z.infer<typeof Tokens>;

export const ReferenceMeta = z.object({
  id: z.string(),
  source: z.string(),
  note: z.string().default(""),
  addedAt: z.string(),
  duration: z.number(),
  rhythm: z.object({
    cuts: z.array(z.number()),
    cutsPerMinute: z.number(),
    medianShot: z.number(),
  }),
});
export type ReferenceMeta = z.infer<typeof ReferenceMeta>;

/** Scene-change times from ffmpeg's scene score: how fast the reference cuts. */
export async function detectCuts(path: string, threshold = 0.3): Promise<number[]> {
  const r = await exec("ffmpeg", ["-hide_banner", "-i", path, "-vf", `select='gt(scene,${threshold})',showinfo`, "-an", "-f", "null", "-"]);
  return [...r.stderr.matchAll(/pts_time:([\d.]+)/g)].map((m) => Number(m[1]));
}

/**
 * Scene changes closer than `gap` are one edit: a glitch or a flash transition
 * fires the detector on every frame (measured: 126 "cuts"/min on a reel with ~10).
 */
export function collapseCuts(cuts: number[], gap = 0.5): number[] {
  const out: number[] = [];
  let last = -Infinity;
  for (const t of cuts) {
    if (t - last >= gap) out.push(t);
    last = t;
  }
  return out;
}

export function rhythmOf(rawCuts: number[], duration: number) {
  const cuts = collapseCuts(rawCuts);
  const bounds = [0, ...cuts, duration];
  const shots = bounds.slice(1).map((t, i) => t - bounds[i]!).filter((d) => d > 0.05).sort((a, b) => a - b);
  const median = shots.length ? shots[Math.floor(shots.length / 2)]! : duration;
  return { cuts, cutsPerMinute: duration ? +((cuts.length / duration) * 60).toFixed(1) : 0, medianShot: +median.toFixed(2) };
}

const isUrl = (s: string) => /^https?:\/\//i.test(s);

/** Downloads a reel with yt-dlp. Throws a message that points to the file fallback. */
async function download(url: string, dir: string): Promise<string> {
  const r = await exec("yt-dlp", ["-f", "bv*[height<=1920][ext=mp4]+ba[ext=m4a]/b[ext=mp4]/b", "--merge-output-format", "mp4", "--no-playlist", "-o", join(dir, "video.%(ext)s"), url]).catch(
    (err: Error) => ({ code: 127, stdout: "", stderr: err.message }),
  );
  const file = existsSync(dir) ? readdirSync(dir).find((f) => f.startsWith("video.")) : undefined;
  if (r.code !== 0 || !file) {
    const why = r.code === 127 ? "yt-dlp n'est pas installé (brew install yt-dlp)" : r.stderr.trim().split("\n").at(-1);
    throw new Error(`Impossible de récupérer ce lien : ${why}. Télécharge la vidéo et dépose le fichier à la place.`);
  }
  return join(dir, file);
}

/**
 * Brings a reference reel into the signature: the video, a contact sheet and its
 * cutting rhythm. The transcript and the reading of what the creator liked are
 * the agent's job, from `note`.
 */
export async function addReference(source: string, note: string, root = workspaceRoot(), now = new Date()): Promise<ReferenceMeta> {
  const paths = signaturePaths(root);
  const id = `ref-${now.toISOString().replace(/[-:T]/g, "").slice(0, 14)}`;
  const dir = join(paths.references, id);
  mkdirSync(dir, { recursive: true });
  try {
    let video: string;
    if (isUrl(source)) {
      video = await download(source, dir);
    } else {
      video = join(dir, `video${extname(source).toLowerCase() || ".mp4"}`);
      copyFileSync(source, video);
    }
    const { duration } = await probe(video);
    await contactSheet(video, join(dir, "sheet.png"), { cols: 6, rows: 4 });
    const meta: ReferenceMeta = { id, source, note, addedAt: now.toISOString(), duration, rhythm: rhythmOf(await detectCuts(video), duration) };
    writeFileSync(join(dir, "reference.json"), JSON.stringify(meta, null, 2) + "\n");
    return meta;
  } catch (err) {
    rmSync(dir, { recursive: true, force: true });
    throw err;
  }
}

export function listReferences(root = workspaceRoot()): ReferenceMeta[] {
  const dir = signaturePaths(root).references;
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((id) => existsSync(join(dir, id, "reference.json")))
    .map((id) => ReferenceMeta.parse(JSON.parse(readFileSync(join(dir, id, "reference.json"), "utf8"))))
    .sort((a, b) => a.addedAt.localeCompare(b.addedAt));
}

export function readTokens(root = workspaceRoot()): Tokens {
  const path = signaturePaths(root).tokens;
  return Tokens.parse(existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : {});
}

export function writePrefs(prefs: Partial<Tokens["prefs"]>, root = workspaceRoot()): Tokens {
  const current = readTokens(root);
  const next = Tokens.parse({ ...current, prefs: { ...current.prefs, ...prefs } });
  mkdirSync(signaturePaths(root).dir, { recursive: true });
  writeFileSync(signaturePaths(root).tokens, JSON.stringify(next, null, 2) + "\n");
  return next;
}

export function hasSignature(root = workspaceRoot()): boolean {
  return existsSync(signaturePaths(root).rules);
}
