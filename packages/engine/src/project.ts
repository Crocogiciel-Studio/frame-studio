import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";

export const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");

// Each instance's choices (FRAME_AGENT, FRAME_WORKSPACE, keys) live in the repo's .env.
// Variables already set in the shell win.
const envFile = join(REPO_ROOT, ".env");
if (existsSync(envFile)) process.loadEnvFile(envFile);

/** Where this instance keeps its signature and projects. One per creator, never shared. */
export function workspaceRoot(): string {
  return resolve(process.env.FRAME_WORKSPACE ?? join(REPO_ROOT, "workspace"));
}

export const ProjectMeta = z.object({
  slug: z.string(),
  title: z.string(),
  format: z.enum(["reel"]).default("reel"),
  idea: z.string().default(""),
  /** The series it belongs to, if any: its rules and clips add to the global signature. */
  series: z.string().optional(),
  /** The version the creator keeps, ready to publish or finish in CapCut. */
  approved: z.string().optional(),
  createdAt: z.string(),
});
export type ProjectMeta = z.infer<typeof ProjectMeta>;

export function slugify(title: string): string {
  return title
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48) || "projet";
}

export function projectsDir(root = workspaceRoot()): string {
  return join(root, "projects");
}

export function projectDir(slug: string, root = workspaceRoot()): string {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(slug)) throw new Error(`slug invalide : ${slug}`);
  return join(projectsDir(root), slug);
}

/** Layout of a project on disk; the agent and the app read the same paths. */
export function projectPaths(slug: string, root = workspaceRoot()) {
  const dir = projectDir(slug, root);
  return {
    dir,
    meta: join(dir, "project.json"),
    rushes: join(dir, "rushes"),
    work: join(dir, "work"),
    storyboard: join(dir, "storyboard.json"),
    versions: join(dir, "versions"),
    chat: join(dir, "chat.jsonl"),
    /** Files the creator dropped in the chat: images, documents, videos. */
    attachments: join(dir, "attachments"),
  };
}

export function createProject(title: string, root = workspaceRoot(), now = new Date(), opts: { series?: string } = {}): ProjectMeta {
  const base = slugify(title);
  let slug = base;
  for (let i = 2; existsSync(projectDir(slug, root)); i++) slug = `${base}-${i}`;
  const paths = projectPaths(slug, root);
  for (const d of [paths.rushes, paths.work, paths.versions]) mkdirSync(d, { recursive: true });
  const meta: ProjectMeta = { slug, title, format: "reel", idea: "", ...(opts.series ? { series: opts.series } : {}), createdAt: now.toISOString() };
  writeFileSync(paths.meta, JSON.stringify(meta, null, 2) + "\n");
  return meta;
}

export function readProject(slug: string, root = workspaceRoot()): ProjectMeta {
  return ProjectMeta.parse(JSON.parse(readFileSync(projectPaths(slug, root).meta, "utf8")));
}

export function listProjects(root = workspaceRoot()): ProjectMeta[] {
  const dir = projectsDir(root);
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isDirectory() && existsSync(join(dir, e.name, "project.json")))
    .map((e) => readProject(e.name, root))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Versions are append-only: v1, v2… A new batch of feedback never overwrites the last one. */
export function listVersions(slug: string, root = workspaceRoot()): string[] {
  const dir = projectPaths(slug, root).versions;
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((n) => /^v\d+$/.test(n))
    .sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)));
}

export function nextVersion(slug: string, root = workspaceRoot()): string {
  const last = listVersions(slug, root).at(-1);
  const name = `v${last ? Number(last.slice(1)) + 1 : 1}`;
  mkdirSync(join(projectPaths(slug, root).versions, name), { recursive: true });
  return name;
}
