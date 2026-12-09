import { createWriteStream, existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { basename, join } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream as NodeReadableStream } from "node:stream/web";
import type { AgentEvent, Backend, TurnOptions } from "@frame/agent";
import { createProject, listProjects, listVersions, projectPaths, readProject, Report } from "@frame/engine";
import { Hono } from "hono";
import { streamSSE } from "hono/streaming";
import { appendChat, buildPrompt, readChat, readSession, writeSession } from "./chat.js";
import { insideDir, serveFile } from "./media.js";

const VIDEO_EXT = /\.(mp4|mov|m4v|webm|mkv)$/i;

export interface AppDeps {
  workspace: string;
  repoRoot: string;
  backend: () => Backend;
  runTurn: (opts: TurnOptions) => Promise<{ sessionId: string | null; ok: boolean }>;
}

function safeSlug(slug: string): boolean {
  return /^[a-z0-9][a-z0-9-]*$/.test(slug);
}

function readJsonIfAny(path: string): unknown {
  return existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : null;
}

export function projectState(workspace: string, slug: string) {
  const paths = projectPaths(slug, workspace);
  const rushes = existsSync(paths.rushes)
    ? readdirSync(paths.rushes)
        .filter((n) => VIDEO_EXT.test(n))
        .map((name) => ({ name, size: statSync(join(paths.rushes, name)).size, url: `/media/${slug}/rushes/${encodeURIComponent(name)}` }))
    : [];
  const versions = listVersions(slug, workspace).map((name) => {
    const dir = join(paths.versions, name);
    const report = readJsonIfAny(join(dir, "report.json"));
    const video = existsSync(join(dir, "video.mp4")) ? `/media/${slug}/versions/${name}/video.mp4` : null;
    return { name, video, report: report ? Report.parse(report) : null };
  });
  return {
    meta: readProject(slug, workspace),
    rushes,
    versions,
    storyboard: readJsonIfAny(paths.storyboard),
  };
}

export function createApp(deps: AppDeps) {
  const app = new Hono();
  const running = new Map<string, AbortController>();

  app.get("/api/status", (c) => {
    let backend: Backend | null = null;
    let error: string | null = null;
    try {
      backend = deps.backend();
    } catch (err) {
      error = (err as Error).message;
    }
    const signature = existsSync(join(deps.workspace, "signature", "signature.md"));
    return c.json({ backend, error, signature });
  });

  app.get("/api/projects", (c) => c.json(listProjects(deps.workspace)));

  app.post("/api/projects", async (c) => {
    const body = (await c.req.json().catch(() => ({}))) as { title?: string };
    const title = body.title?.trim();
    if (!title) return c.json({ error: "titre manquant" }, 400);
    return c.json(createProject(title, deps.workspace), 201);
  });

  app.get("/api/projects/:slug", (c) => {
    const slug = c.req.param("slug");
    if (!safeSlug(slug) || !existsSync(projectPaths(slug, deps.workspace).meta)) return c.json({ error: "projet inconnu" }, 404);
    return c.json({ ...projectState(deps.workspace, slug), busy: running.has(slug) });
  });

  app.post("/api/projects/:slug/rushes", async (c) => {
    const slug = c.req.param("slug");
    if (!safeSlug(slug) || !existsSync(projectPaths(slug, deps.workspace).meta)) return c.json({ error: "projet inconnu" }, 404);
    const name = basename(decodeURIComponent(c.req.header("x-filename") ?? ""));
    if (!VIDEO_EXT.test(name)) return c.json({ error: "ce fichier n'est pas une vidéo (mp4, mov, m4v, webm, mkv)" }, 415);
    const body = c.req.raw.body;
    if (!body) return c.json({ error: "fichier vide" }, 400);
    const dest = join(projectPaths(slug, deps.workspace).rushes, name);
    await pipeline(Readable.fromWeb(body as NodeReadableStream), createWriteStream(dest));
    return c.json({ name, size: statSync(dest).size }, 201);
  });

  app.get("/media/:slug/*", (c) => {
    const slug = c.req.param("slug");
    if (!safeSlug(slug)) return c.text("not found", 404);
    const rel = decodeURIComponent(c.req.path.slice(`/media/${slug}/`.length));
    const file = insideDir(projectPaths(slug, deps.workspace).dir, rel);
    return file ? serveFile(file, c.req.header("range")) : c.text("not found", 404);
  });

  app.get("/api/projects/:slug/chat", (c) => {
    const slug = c.req.param("slug");
    if (!safeSlug(slug)) return c.json([], 404);
    return c.json(readChat(projectPaths(slug, deps.workspace).chat));
  });

  app.post("/api/projects/:slug/stop", (c) => {
    running.get(c.req.param("slug"))?.abort();
    return c.json({ stopped: true });
  });

  app.post("/api/projects/:slug/chat", async (c) => {
    const slug = c.req.param("slug");
    const paths = safeSlug(slug) ? projectPaths(slug, deps.workspace) : null;
    if (!paths || !existsSync(paths.meta)) return c.json({ error: "projet inconnu" }, 404);
    if (running.has(slug)) return c.json({ error: "l'agent travaille déjà sur ce projet" }, 409);
    const { message } = (await c.req.json().catch(() => ({}))) as { message?: string };
    if (!message?.trim()) return c.json({ error: "message vide" }, 400);

    let backend: Backend;
    try {
      backend = deps.backend();
    } catch (err) {
      return c.json({ error: (err as Error).message }, 503);
    }
    const ctrl = new AbortController();
    running.set(slug, ctrl);
    const now = () => new Date().toISOString();
    appendChat(paths.chat, { at: now(), role: "user", text: message });
    const sessionId = readSession(paths.dir, backend);
    const prompt = buildPrompt({
      slug,
      projectDir: paths.dir,
      message,
      first: !sessionId,
      hasSignature: existsSync(join(deps.workspace, "signature", "signature.md")),
    });

    return streamSSE(c, async (stream) => {
      const queue: AgentEvent[] = [];
      let wake: (() => void) | null = null;
      let done = false;
      void deps
        .runTurn({
          backend,
          prompt,
          cwd: deps.repoRoot,
          sessionId,
          signal: ctrl.signal,
          onEvent: (event) => {
            appendChat(paths.chat, { at: now(), role: "agent", event });
            queue.push(event);
            wake?.();
          },
        })
        .then((r) => {
          if (r.sessionId) writeSession(paths.dir, backend, r.sessionId);
        })
        .finally(() => {
          running.delete(slug);
          done = true;
          wake?.();
        });
      // The browser leaving does not stop the agent: the turn finishes and lands in chat.jsonl.
      while (!done || queue.length) {
        const next = queue.shift();
        if (next) {
          await stream.writeSSE({ event: "agent", data: JSON.stringify(next) }).catch(() => {});
          continue;
        }
        await new Promise<void>((r) => (wake = r));
        wake = null;
      }
      await stream.writeSSE({ event: "end", data: "{}" }).catch(() => {});
    });
  });

  return app;
}
