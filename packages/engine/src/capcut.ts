import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { defaultExportVersion } from "./snapshot.js";
import { join } from "node:path";
import { z } from "zod";
import { exportKit, readKit, type KitProgress } from "./kit.js";
import { projectPaths, readProject, workspaceRoot } from "./project.js";
import { projectSignature } from "./series.js";

// The official CapCut plugin (ChatGPT / Codex) builds a draft in the creator's
// CapCut account. Only the agent can call it, so the engine does the parts that
// must be exact: whether it is allowed, which files go, and the record of what
// was sent. Everything stays local unless the creator turned this on.

/** `export/capcut-handoff.json`: the last time a reel went to CapCut. Outside the kit folder, which a new kit wipes. */
export const CapcutHandoff = z.object({
  at: z.string(),
  status: z.enum(["sent", "failed"]),
  /** Name of the draft in CapCut, as the plugin reported it. */
  draft: z.string().nullable(),
  /** The version the files came from; null for the edit in progress. */
  version: z.string().nullable(),
  /** What went wrong, or what the creator should know, in French. */
  detail: z.string().default(""),
});
export type CapcutHandoff = z.infer<typeof CapcutHandoff>;

const handoffPath = (slug: string, root?: string) => join(projectPaths(slug, root).dir, "export", "capcut-handoff.json");

export function readHandoff(slug: string, root?: string): CapcutHandoff | null {
  const path = handoffPath(slug, root);
  if (!existsSync(path)) return null;
  try {
    return CapcutHandoff.parse(JSON.parse(readFileSync(path, "utf8")));
  } catch {
    return null;
  }
}

export function recordHandoff(
  slug: string,
  result: { status: CapcutHandoff["status"]; version: string | null; draft?: string | null; detail?: string },
  root?: string,
  now = new Date(),
): CapcutHandoff {
  const record = CapcutHandoff.parse({
    at: now.toISOString(),
    status: result.status,
    draft: result.draft ?? null,
    version: result.version,
    detail: result.detail ?? "",
  });
  mkdirSync(join(projectPaths(slug, root).dir, "export"), { recursive: true });
  writeFileSync(handoffPath(slug, root), JSON.stringify(record, null, 2) + "\n");
  return record;
}

export interface CapcutPlan {
  title: string;
  /** The version sent; null for the edit in progress. Pass it to `capcut record`. */
  version: string | null;
  /** Absolute paths, in the order the tracks go: the edit at the bottom, the animations above it at 0:00. */
  tracks: { role: "montage" | "animations"; path: string; start: 0 }[];
  /** What the plugin must not add: the creator's own choices. */
  avoid: string[];
}

/**
 * Checks the creator allowed it, makes sure the kit is there (builds it when
 * missing or older than the edit) and says exactly what to send.
 */
export async function prepareCapcut(
  slug: string,
  root = workspaceRoot(),
  opts: { version?: string | null; onProgress?: (p: KitProgress) => void } = {},
): Promise<CapcutPlan> {
  const signature = projectSignature(slug, root);
  if (!signature.tokens.prefs.capcut) {
    throw new Error("L'envoi vers CapCut est désactivé : le créateur l'active dans Signature → Intégrations. Propose le kit CapCut à la place.");
  }
  const version = opts.version === undefined ? defaultExportVersion(slug, root) : opts.version;
  const clean = join(projectPaths(slug, root).work, "clean.mp4");
  let kit = readKit(slug, root);
  // A kit of another version, or of an edit in progress that moved since, would send the wrong cut.
  const stale =
    !kit || kit.version !== version || (version === null && existsSync(clean) && Date.parse(kit.createdAt) < statSync(clean).mtimeMs);
  if (stale) kit = await exportKit(slug, { root, version, onProgress: opts.onProgress });
  if (!kit) throw new Error("kit introuvable");
  if (!kit.montage) throw new Error("le kit n'a pas de montage complet (work/clean.mp4 manquant) : refais le montage parole d'abord");
  const tracks: CapcutPlan["tracks"] = [{ role: "montage", path: join(kit.dir, kit.montage), start: 0 }];
  if (kit.animations) tracks.push({ role: "animations", path: join(kit.dir, kit.animations), start: 0 });
  const prefs = signature.tokens.prefs;
  return {
    title: version ? `${readProject(slug, root).title} — ${version}` : readProject(slug, root).title,
    version,
    tracks,
    avoid: [
      ...(prefs.captions ? [] : ["sous-titres automatiques : la créatrice les ajoute elle-même"]),
      ...(prefs.texts ? [] : ["textes à l'écran"]),
      "musique, effets, modèles, génération d'images ou de vidéos : rien qu'on ne t'a pas demandé",
    ],
  };
}
