import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { EditPlan } from "./compose.js";
import { listVersions, projectPaths, readProject } from "./project.js";

// A delivered version keeps what it was made from, in `versions/v<n>/source/`:
// the edit without animations, its EDL and transcript, and the animation plan
// with its b-roll. The kit and the CapCut handoff are then built from the
// version the creator picked, not from whatever `work/` holds by then.

export const SOURCE = "source";

export interface Snapshot {
  dir: string;
  /** `montage.mp4`: the cut, no animations. */
  montage: boolean;
  /** `edit.json` with its files: the animations can be rendered alone. */
  animations: boolean;
}

/** Copies the current edit (`work/`, `edit.json`) into a version. Paths in the copied plan point inside it. */
export function snapshotEdit(slug: string, version: string, root?: string): Snapshot {
  const paths = projectPaths(slug, root);
  const dir = join(paths.versions, version, SOURCE);
  mkdirSync(dir, { recursive: true });
  const planPath = join(paths.dir, "edit.json");
  const plan = existsSync(planPath) ? EditPlan.parse(JSON.parse(readFileSync(planPath, "utf8"))) : null;
  const from = (rel: string) => resolve(paths.dir, rel);
  const copy = (src: string, name: string) => {
    if (!existsSync(src)) return false;
    copyFileSync(src, join(dir, name));
    return true;
  };

  const montage = copy(from(plan?.video ?? "work/clean.mp4"), "montage.mp4");
  copy(from(plan?.edl ?? "work/edl.json"), "edl.json");
  const transcript = copy(from(plan?.transcript ?? "work/clean.json"), "transcript.json");
  let animations = false;
  if (plan && montage && transcript) {
    mkdirSync(join(dir, "broll"), { recursive: true });
    const broll = plan.broll.map((b, i) => {
      const name = `${i}-${basename(b.src)}`;
      copyFileSync(from(b.src), join(dir, "broll", name));
      return { ...b, src: `broll/${name}` };
    });
    const local: EditPlan = { ...plan, video: "montage.mp4", transcript: "transcript.json", edl: "edl.json", broll };
    writeFileSync(join(dir, "edit.json"), JSON.stringify(local, null, 2) + "\n");
    animations = true;
  }
  return { dir, montage, animations };
}

/** The source folder of a version, or null when it was delivered before versions kept theirs. */
export function versionSource(slug: string, version: string, root?: string): string | null {
  const dir = join(projectPaths(slug, root).versions, version, SOURCE);
  return existsSync(join(dir, "montage.mp4")) ? dir : null;
}

/** Versions a kit can be built from, oldest first. */
export function exportableVersions(slug: string, root?: string): string[] {
  return listVersions(slug, root).filter((v) => versionSource(slug, v, root));
}

/** What a kit is built from by default: the version kept, else the latest one; null means `work/`. */
export function defaultExportVersion(slug: string, root?: string): string | null {
  const versions = exportableVersions(slug, root);
  const approved = readProject(slug, root).approved;
  return approved && versions.includes(approved) ? approved : (versions.at(-1) ?? null);
}
