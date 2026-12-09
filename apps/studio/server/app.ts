import { createWriteStream, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream as NodeReadableStream } from "node:stream/web";
import type { AgentEvent, Backend, TurnOptions } from "@frame/agent";
import {
  addReference,
  createProject,
  hasSignature,
  isValidated,
  listProjects,
  listReferences,
  listVersions,
  projectPaths,
  readProject,
  readStoryboard,
  readTokens,
  Report,
  validateStoryboard,
  type Storyboard,
  signaturePaths,
} from "@frame/engine";
import { Hono, type Context } from "hono";
import { streamSSE } from "hono/streaming";
import { appendChat, buildPrompt, buildSignaturePrompt, readChat, readSession, writeSession } from "./chat.js";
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
  try {
    return existsSync(path) ? JSON.parse(readFileSync(path, "utf8")) : null;
  } catch {
    return null;
  }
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
  const thumbsDir = join(paths.work, "storyboard");
  const thumbs = existsSync(thumbsDir)
    ? Object.fromEntries(
        readdirSync(thumbsDir).flatMap((id) => {
          const png = existsSync(join(thumbsDir, id)) && statSync(join(thumbsDir, id)).isDirectory() ? readdirSync(join(thumbsDir, id)).find((f) => f.endsWith(".png")) : undefined;
          return png ? [[id, `/media/${slug}/work/storyboard/${id}/${png}`]] : [];
        }),
      )
    : {};
  let storyboard: Storyboard | null = null;
  try {
    storyboard = readStoryboard(slug, workspace);
  } catch {
    // A storyboard the agent is still writing may not parse yet.
  }
  return {
    meta: readProject(slug, workspace),
    rushes,
    versions,
    storyboard: storyboard ? { ...storyboard, thumbs, validated: isValidated(storyboard) } : null,
  };
}

interface ChatTarget {
  /** One running turn per key. */
  key: string;
  /** Where the agent session file lives. */
  dir: string;
  chat: string;
  prompt: (message: string, first: boolean) => string;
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
    return c.json({ backend, error, signature: hasSignature(deps.workspace) });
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

  // Only the creator validates a storyboard: this route is the app's button, never the agent.
  app.post("/api/projects/:slug/storyboard/validate", (c) => {
    const slug = c.req.param("slug");
    if (!safeSlug(slug) || !existsSync(projectPaths(slug, deps.workspace).meta)) return c.json({ error: "projet inconnu" }, 404);
    try {
      return c.json(validateStoryboard(slug, deps.workspace));
    } catch (err) {
      return c.json({ error: (err as Error).message }, 409);
    }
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

  /** Runs one agent turn for a chat target (a project, or the signature) and streams it. */
  async function chatTurn(c: Context, target: ChatTarget) {
    if (running.has(target.key)) return c.json({ error: "l'agent travaille déjà ici" }, 409);
    const { message } = (await c.req.json().catch(() => ({}))) as { message?: string };
    if (!message?.trim()) return c.json({ error: "message vide" }, 400);

    let backend: Backend;
    try {
      backend = deps.backend();
    } catch (err) {
      return c.json({ error: (err as Error).message }, 503);
    }
    const ctrl = new AbortController();
    running.set(target.key, ctrl);
    const now = () => new Date().toISOString();
    appendChat(target.chat, { at: now(), role: "user", text: message });
    const sessionId = readSession(target.dir, backend);
    const prompt = target.prompt(message, !sessionId);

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
            appendChat(target.chat, { at: now(), role: "agent", event });
            queue.push(event);
            wake?.();
          },
        })
        .then((r) => {
          if (r.sessionId) writeSession(target.dir, backend, r.sessionId);
        })
        .finally(() => {
          running.delete(target.key);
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
  }

  app.post("/api/projects/:slug/stop", (c) => {
    running.get(c.req.param("slug"))?.abort();
    return c.json({ stopped: true });
  });

  app.post("/api/projects/:slug/chat", (c) => {
    const slug = c.req.param("slug");
    const paths = safeSlug(slug) ? projectPaths(slug, deps.workspace) : null;
    if (!paths || !existsSync(paths.meta)) return c.json({ error: "projet inconnu" }, 404);
    return chatTurn(c, {
      key: slug,
      dir: paths.dir,
      chat: paths.chat,
      prompt: (message, first) =>
        buildPrompt({ slug, projectDir: paths.dir, message, first, hasSignature: hasSignature(deps.workspace) }),
    });
  });

  // The signature has its own chat with the agent, outside any project.
  const sig = signaturePaths(deps.workspace);
  const SIGNATURE_KEY = "#signature";

  app.get("/api/signature", (c) => {
    const references = listReferences(deps.workspace).map((r) => ({ ...r, sheet: `/signature-media/references/${r.id}/sheet.png` }));
    return c.json({
      exists: hasSignature(deps.workspace),
      rules: existsSync(sig.rules) ? readFileSync(sig.rules, "utf8") : "",
      tokens: readTokens(deps.workspace),
      references,
      busy: running.has(SIGNATURE_KEY),
    });
  });

  app.post("/api/signature/references", async (c) => {
    const { url, note } = (await c.req.json().catch(() => ({}))) as { url?: string; note?: string };
    if (!url || !/^https?:\/\//i.test(url)) return c.json({ error: "colle un lien http(s) vers le reel" }, 400);
    try {
      return c.json(await addReference(url, note ?? "", deps.workspace), 201);
    } catch (err) {
      return c.json({ error: (err as Error).message }, 422);
    }
  });

  app.post("/api/signature/references/upload", async (c) => {
    const name = basename(decodeURIComponent(c.req.header("x-filename") ?? ""));
    if (!VIDEO_EXT.test(name)) return c.json({ error: "ce fichier n'est pas une vidéo" }, 415);
    const body = c.req.raw.body;
    if (!body) return c.json({ error: "fichier vide" }, 400);
    const tmp = join(mkdtempSync(join(tmpdir(), "frame-ref-")), name);
    try {
      await pipeline(Readable.fromWeb(body as NodeReadableStream), createWriteStream(tmp));
      return c.json(await addReference(tmp, decodeURIComponent(c.req.header("x-note") ?? ""), deps.workspace), 201);
    } catch (err) {
      return c.json({ error: (err as Error).message }, 422);
    } finally {
      rmSync(dirname(tmp), { recursive: true, force: true });
    }
  });

  app.get("/signature-media/*", (c) => {
    const rel = decodeURIComponent(c.req.path.slice("/signature-media/".length));
    const file = insideDir(sig.dir, rel);
    return file ? serveFile(file, c.req.header("range")) : c.text("not found", 404);
  });

  app.get("/api/signature/chat", (c) => c.json(readChat(sig.chat)));

  app.post("/api/signature/stop", (c) => {
    running.get(SIGNATURE_KEY)?.abort();
    return c.json({ stopped: true });
  });

  app.post("/api/signature/chat", (c) => {
    mkdirSync(sig.dir, { recursive: true });
    return chatTurn(c, {
      key: SIGNATURE_KEY,
      dir: sig.dir,
      chat: sig.chat,
      prompt: (message, first) => buildSignaturePrompt({ dir: sig.dir, message, first }),
    });
  });

  return app;
}
