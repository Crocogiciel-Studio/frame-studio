import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { z } from "zod";
import { basename, join } from "node:path";
import { buildComposition } from "./compose.js";
import { execOk } from "./exec.js";
import { probe } from "./ffmpeg.js";
import { projectPaths, REPO_ROOT } from "./project.js";
import { Edl, type Segment } from "./schema.js";
import { defaultExportVersion, versionSource } from "./snapshot.js";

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

LE PLUS SIMPLE${withAnimations ? " (2 fichiers)" : ""}

1. Dans CapCut, nouveau projet, importe « montage-complet.mp4 » et pose-le sur la timeline.
   C'est ton reel monté, sans animations ni sous-titres.
${withAnimations ? `2. Importe « animations.mov » et pose-le sur une piste AU-DESSUS, calé au tout début (0:00).
   Le fond est transparent : seules les animations s'affichent par-dessus ta vidéo.
3. Ajoute tes sous-titres, textes et musique, puis exporte.
` : `2. Ajoute tes sous-titres, textes et musique, puis exporte.
`}
POUR RETOUCHER UNE COUPE

- « plans » : le montage plan par plan, numérotés dans l'ordre (01, 02, 03…). Glissés ensemble
  sur la timeline, ils redonnent le montage.
- « plans-avec-marges » : les mêmes plans avec ${MARGIN} s de plus avant et après. Un mot coupé ?
  Remplace le plan par celui du même numéro ici et raccourcis-le à la main.
- « montage.edl » sert aux logiciels qui importent une EDL (CapCut desktop en expérimental,
  DaVinci Resolve, Premiere).
`;

/** Where a kit stands while it is built, for the app to show. */
export interface KitProgress {
  step: "plans" | "montage" | "animations";
  /** In French, for the creator. */
  label: string;
  done: number;
  total: number;
}

/** `export/capcut/kit.json`: what the last kit holds, read back by the app. */
export const KitManifest = z.object({
  createdAt: z.string(),
  /** The version it was built from; null for the edit in progress (`work/`). */
  version: z.string().nullable().default(null),
  dir: z.string(),
  clips: z.number(),
  /** The edit in one file, without animations: what goes on the timeline first. */
  montage: z.string().nullable(),
  /** The animations alone, transparent: on a track above, at 0:00. */
  animations: z.string().nullable(),
  animationsError: z.string().nullable(),
});
export type KitManifest = z.infer<typeof KitManifest>;

export function kitDir(slug: string, root?: string): string {
  return join(projectPaths(slug, root).dir, "export", "capcut");
}

export function readKit(slug: string, root?: string): KitManifest | null {
  const path = join(kitDir(slug, root), "kit.json");
  if (!existsSync(path)) return null;
  try {
    return KitManifest.parse(JSON.parse(readFileSync(path, "utf8")));
  } catch {
    return null;
  }
}

export type KitResult = KitManifest;

/** Where a kit's files come from: a delivered version's `source/`, or the edit in progress. */
function kitSource(slug: string, version: string | null, root?: string) {
  const paths = projectPaths(slug, root);
  if (version) {
    const dir = versionSource(slug, version, root);
    if (!dir) throw new Error(`la ${version} a été livrée avant que les versions gardent leur montage : demande une nouvelle version à l'agent`);
    return { base: dir, edl: join(dir, "edl.json"), montage: join(dir, "montage.mp4") };
  }
  return { base: paths.dir, edl: join(paths.work, "edl.json"), montage: join(paths.work, "clean.mp4") };
}

/**
 * Builds `export/capcut/` from a version — by default the one kept, else the
 * latest — or from the edit in progress when no version kept its sources.
 */
export async function exportKit(
  slug: string,
  opts: { root?: string; version?: string | null; animations?: boolean; onProgress?: (p: KitProgress) => void; now?: Date } = {},
): Promise<KitResult> {
  const progress = opts.onProgress ?? (() => {});
  const version = opts.version === undefined ? defaultExportVersion(slug, opts.root) : opts.version;
  const source = kitSource(slug, version, opts.root);
  if (!existsSync(source.edl)) throw new Error("pas encore de montage parole (work/edl.json) : rien à exporter");
  const { segments } = Edl.parse(JSON.parse(readFileSync(source.edl, "utf8")));

  const dir = kitDir(slug, opts.root);
  const withAnimations = opts.animations !== false && existsSync(join(source.base, "edit.json"));
  const total = segments.length + 1 + (withAnimations ? 1 : 0);
  rmSync(dir, { recursive: true, force: true });
  const exact = join(dir, "plans");
  const loose = join(dir, "plans-avec-marges");
  mkdirSync(exact, { recursive: true });
  mkdirSync(loose, { recursive: true });

  const durations = new Map<string, number>();
  const clips: { name: string; duration: number }[] = [];
  for (const [i, seg] of segments.entries()) {
    progress({ step: "plans", label: `Découpe du plan ${i + 1} sur ${segments.length}`, done: i, total });
    const name = clipName(i, seg);
    const length = durations.get(seg.source) ?? (await probe(seg.source)).duration;
    durations.set(seg.source, length);
    await cutClip(seg, seg.start, seg.end, join(exact, name));
    await cutClip(seg, Math.max(0, seg.start - MARGIN), Math.min(length, seg.end + MARGIN), join(loose, name));
    clips.push({ name, duration: seg.end - seg.start });
  }
  writeFileSync(join(dir, "montage.edl"), cmx3600(slug, clips));
  progress({ step: "montage", label: "Copie du montage complet", done: segments.length, total });
  const montage = existsSync(source.montage) ? "montage-complet.mp4" : null;
  if (montage) copyFileSync(source.montage, join(dir, montage));

  let animations: string | null = null;
  let animationsError: string | null = null;
  if (withAnimations) {
    progress({ step: "animations", label: "Rendu des animations (le plus long : une à quelques minutes)", done: segments.length + 1, total });
    try {
      const comp = await buildComposition(slug, opts.root, { overlay: true, base: source.base });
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
  const manifest: KitManifest = {
    createdAt: (opts.now ?? new Date()).toISOString(),
    version,
    dir,
    clips: clips.length,
    montage,
    animations: animations && basename(animations),
    animationsError,
  };
  writeFileSync(join(dir, "kit.json"), JSON.stringify(manifest, null, 2) + "\n");
  return manifest;
}
