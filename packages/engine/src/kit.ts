import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { buildComposition } from "./compose.js";
import { execOk } from "./exec.js";
import { probe } from "./ffmpeg.js";
import { projectPaths, REPO_ROOT } from "./project.js";
import { Edl, type Segment } from "./schema.js";

// CapCut imports no project file from another editor (only an experimental EDL
// import on desktop). So the hand-off is media: the edit's shots as numbered
// clips, laid end to end they replay the cut; the same shots with margins to
// lengthen a cut that is too tight; and the animations alone, with alpha.

const FPS = 30;
const MARGIN = 1;

/** HH:MM:SS:FF at 30 fps, as CMX 3600 wants it. */
export function timecode(seconds: number, fps = FPS): string {
  const frames = Math.round(seconds * fps);
  const ff = frames % fps;
  const total = Math.floor(frames / fps);
  return [Math.floor(total / 3600), Math.floor(total / 60) % 60, total % 60, ff].map((n) => String(n).padStart(2, "0")).join(":");
}

/** A CMX 3600 EDL of the numbered clips, cut to cut, for editors that import one. */
export function cmx3600(title: string, clips: { name: string; duration: number }[]): string {
  const lines = [`TITLE: ${title}`, "FCM: NON-DROP FRAME", ""];
  let record = 0;
  clips.forEach((c, i) => {
    const n = String(i + 1).padStart(3, "0");
    lines.push(
      `${n}  AX       AA/V  C        ${timecode(0)} ${timecode(c.duration)} ${timecode(record)} ${timecode(record + c.duration)}`,
      `* FROM CLIP NAME: ${c.name}`,
      "",
    );
    record += c.duration;
  });
  return lines.join("\n");
}

const clipName = (i: number, seg: Segment) => `${String(i + 1).padStart(2, "0")}-${(seg.note ?? "plan").replace(/[^\w-]+/g, "_")}.mp4`;

async function cutClip(seg: Segment, start: number, end: number, out: string): Promise<void> {
  // Re-encoded, not stream-copied: a copy snaps to keyframes and would shift the cut.
  await execOk("ffmpeg", ["-y", "-v", "error", "-ss", String(start), "-to", String(end), "-i", seg.source, "-c:v", "libx264", "-crf", "16", "-preset", "medium", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "256k", "-movflags", "+faststart", out]);
}

const README = (withAnimations: boolean) => `KIT CAPCUT — Frame Studio

Dans CapCut :

1. Importe tout le dossier « plans ». Sélectionne les plans dans l'ordre des numéros
   (01, 02, 03…) et glisse-les ensemble sur la timeline : tu retrouves le montage.
2. Un mot coupé ou un plan trop court ? Remplace ce plan par celui du même numéro dans
   « plans-avec-marges » : il a ${MARGIN} s de plus avant et après, raccourcis-le à la main.
${withAnimations ? `3. Glisse « animations.mov » sur une piste au-dessus, au tout début (0:00). Le fond est
   transparent : seules les animations s'affichent par-dessus ta vidéo.
` : ""}
« montage-complet.mp4 » est le montage d'un seul tenant, pour comparer ou repartir de là.
« montage.edl » sert aux logiciels qui importent une EDL (CapCut desktop en expérimental,
DaVinci Resolve, Premiere).
`;

export interface KitResult {
  dir: string;
  clips: number;
  animations: string | null;
  /** Why the animations layer is missing, when it is. */
  animationsError: string | null;
}

/** Builds `export/capcut/` from the speech edit (`work/edl.json`) and, if any, the animations. */
export async function exportKit(slug: string, opts: { root?: string; animations?: boolean } = {}): Promise<KitResult> {
  const paths = projectPaths(slug, opts.root);
  const edlPath = join(paths.work, "edl.json");
  if (!existsSync(edlPath)) throw new Error("pas encore de montage parole (work/edl.json) : rien à exporter");
  const { segments } = Edl.parse(JSON.parse(readFileSync(edlPath, "utf8")));

  const dir = join(paths.dir, "export", "capcut");
  rmSync(dir, { recursive: true, force: true });
  const exact = join(dir, "plans");
  const loose = join(dir, "plans-avec-marges");
  mkdirSync(exact, { recursive: true });
  mkdirSync(loose, { recursive: true });

  const durations = new Map<string, number>();
  const clips: { name: string; duration: number }[] = [];
  for (const [i, seg] of segments.entries()) {
    const name = clipName(i, seg);
    const total = durations.get(seg.source) ?? (await probe(seg.source)).duration;
    durations.set(seg.source, total);
    await cutClip(seg, seg.start, seg.end, join(exact, name));
    await cutClip(seg, Math.max(0, seg.start - MARGIN), Math.min(total, seg.end + MARGIN), join(loose, name));
    clips.push({ name, duration: seg.end - seg.start });
  }
  writeFileSync(join(dir, "montage.edl"), cmx3600(slug, clips));
  const clean = join(paths.work, "clean.mp4");
  if (existsSync(clean)) copyFileSync(clean, join(dir, "montage-complet.mp4"));

  let animations: string | null = null;
  let animationsError: string | null = null;
  if (opts.animations !== false && existsSync(join(paths.dir, "edit.json"))) {
    try {
      const comp = await buildComposition(slug, opts.root, { overlay: true });
      animations = join(dir, "animations.mov");
      const hf = join(REPO_ROOT, "node_modules", ".bin", "hyperframes");
      // MOV renders ProRes 4444 with alpha: CapCut keeps the transparency.
      await execOk(hf, ["render", comp.dir, "-o", animations, "--format", "mov", "--quiet"], { cwd: comp.dir });
    } catch (err) {
      animations = null;
      animationsError = (err as Error).message.split("\n").slice(0, 3).join(" ");
    }
  }
  writeFileSync(join(dir, "LISEZMOI.txt"), README(Boolean(animations)));
  return { dir, clips: clips.length, animations: animations && basename(animations), animationsError };
}
