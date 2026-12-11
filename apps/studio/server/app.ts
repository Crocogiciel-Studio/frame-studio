import { createWriteStream, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, extname, join } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream as NodeReadableStream } from "node:stream/web";
import type { AgentEvent, Backend, TurnOptions } from "@frame/agent";
import {
  addComment,
  addReference,
  exportKit,
  readKit,
  approveVersion,
  projectJourney,
  projectSignature,
  readHandoff,
  defaultExportVersion,
  exportableVersions,
  signatureJourney,
  type KitManifest,
  type KitProgress,
  createProject,
  hasSignature,
  isValidated,
  listProjects,
  listReferences,
  listVersions,
  projectPaths,
  readProject,
  readComments,
  readStoryboard,
  readTokens,
  removeComment,
  takeBatch,
  Report,
  validateStoryboard,
  writePrefs,
  type Storyboard,
  type Zone,
  signaturePaths,
  createSeries,
  listSeries,
  readSeries,
  seriesExists,
  seriesPaths,
  setProjectSeries,
  type SeriesMeta,
} from "@frame/engine";
import { Hono, type Context } from "hono";
import { streamSSE } from "hono/streaming";
import {
  appendChat,
  attachmentKind,
  buildPrompt,
  buildSignaturePrompt,
  describeFiles,
  PROJECT_FILES_NOTE,
  readChat,
  readSession,
  SIGNATURE_FILES_NOTE,
  writeSession,
  type Attachment,
} from "./chat.js";
import { insideDir, serveFile } from "./media.js";

const VIDEO_EXT = /\.(mp4|mov|m4v|webm|mkv)$/i;

export interface AppDeps {
  workspace: string;
  repoRoot: string;
  backend: () => Backend;
  runTurn: (opts: TurnOptions) => Promise<{ sessionId: string | null; ok: boolean }>;
  /** Speech to text for voice comments. */
  transcribeVoice: (audioPath: string) => Promise<string>;
  /** Shows a folder to the creator (Finder on macOS). */
  reveal?: (dir: string) => void;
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
    journey: projectJourney(slug, workspace),
  };
}

interface ChatTarget {
  /** One running turn per key. */
  key: string;
  /** Where the agent session file lives. */
  dir: string;
  chat: string;
  /** Where the files dropped in this chat are stored, and the URL they are served under. */
  attachments: string;
  attachmentsUrl: string;
  /** What a joined file is for in this chat, told to the agent. */
  filesNote: string;
  prompt: (message: string, first: boolean) => string;
}

/** A name safe to store: no folder, no hidden file, no control characters. */
function cleanFileName(raw: string): string | null {
  const name = basename(raw).replace(/[\u0000-\u001f/\\]/g, "").trim();
  return name && !name.startsWith(".") && name.length <= 200 ? name : null;
}

/** `photo.jpg`, then `photo (2).jpg`: a new file never overwrites an earlier one. */
function freeName(dir: string, name: string): string {
  if (!existsSync(join(dir, name))) return name;
  const ext = extname(name);
  const stem = name.slice(0, name.length - ext.length);
  for (let i = 2; ; i++) {
    const candidate = `${stem} (${i})${ext}`;
    if (!existsSync(join(dir, candidate))) return candidate;
  }
}

function attachmentOf(target: ChatTarget, name: string): Attachment {
  return {
    name,
    kind: attachmentKind(name),
    url: `${target.attachmentsUrl}/${encodeURIComponent(name)}`,
    size: statSync(join(target.attachments, name)).size,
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
    return c.json({ backend, error, signature: hasSignature(deps.workspace) });
  });

  const currentBackend = (): Backend | null => {
    try {
      return deps.backend();
    } catch {
      return null;
    }
  };

  app.get("/api/projects", (c) =>
    c.json(
      listProjects(deps.workspace).map((p) => {
        const j = projectJourney(p.slug, deps.workspace);
        const step = j.steps.find((s) => s.id === j.current)!;
        return { ...p, stage: { id: j.current, label: step.label, turn: running.has(p.slug) ? "agent" : j.turn } };
      }),
    ),
  );

  /** The creator keeps a version (or takes the choice back with null). */
  app.post("/api/projects/:slug/approve", async (c) => {
    const slug = c.req.param("slug");
    if (!safeSlug(slug) || !existsSync(projectPaths(slug, deps.workspace).meta)) return c.json({ error: "projet inconnu" }, 404);
    const { version } = (await c.req.json().catch(() => ({}))) as { version?: unknown };
    if (version !== null && typeof version !== "string") return c.json({ error: "version : un nom (v2) ou null" }, 400);
    try {
      return c.json(approveVersion(slug, version, deps.workspace));
    } catch (err) {
      return c.json({ error: (err as Error).message }, 400);
    }
  });

  app.post("/api/projects", async (c) => {
    const body = (await c.req.json().catch(() => ({}))) as { title?: string; series?: string | null };
    const title = body.title?.trim();
    if (!title) return c.json({ error: "titre manquant" }, 400);
    if (body.series && !seriesExists(body.series, deps.workspace)) return c.json({ error: "série inconnue" }, 400);
    return c.json(createProject(title, deps.workspace, new Date(), { series: body.series ?? undefined }), 201);
  });

  /** Puts a project in a series (or none). Its next turn and compose follow the new signature. */
  app.patch("/api/projects/:slug", async (c) => {
    const slug = c.req.param("slug");
    if (!safeSlug(slug) || !existsSync(projectPaths(slug, deps.workspace).meta)) return c.json({ error: "projet inconnu" }, 404);
    const body = (await c.req.json().catch(() => ({}))) as { series?: unknown };
    if (body.series !== null && typeof body.series !== "string") return c.json({ error: "series : un identifiant ou null" }, 400);
    try {
      return c.json(setProjectSeries(slug, body.series || null, deps.workspace));
    } catch (err) {
      return c.json({ error: (err as Error).message }, 400);
    }
  });

  // Series: sub-signatures for a run of reels. Their rules are written by the agent
  // in the signature chat; the app lists them and creates the folder.
  const seriesView = (s: SeriesMeta) => {
    const paths = seriesPaths(s.id, deps.workspace);
    return {
      ...s,
      rules: existsSync(paths.rules) ? readFileSync(paths.rules, "utf8") : "",
      inserts: s.inserts.map((r) => ({ ...r, url: `/signature-media/series/${s.id}/${r.src.split("/").map(encodeURIComponent).join("/")}` })),
      projects: listProjects(deps.workspace).filter((p) => p.series === s.id).length,
    };
  };

  app.get("/api/series", (c) => c.json(listSeries(deps.workspace).map(seriesView)));

  app.post("/api/series", async (c) => {
    const body = (await c.req.json().catch(() => ({}))) as { name?: string; description?: string };
    try {
      return c.json(seriesView(createSeries(body.name ?? "", deps.workspace, { description: body.description?.trim() })), 201);
    } catch (err) {
      return c.json({ error: (err as Error).message }, 400);
    }
  });

  app.get("/api/series/:id", (c) => {
    const id = c.req.param("id");
    if (!seriesExists(id, deps.workspace)) return c.json({ error: "série inconnue" }, 404);
    return c.json(seriesView(readSeries(id, deps.workspace)));
  });

  app.get("/api/projects/:slug", (c) => {
    const slug = c.req.param("slug");
    if (!safeSlug(slug) || !existsSync(projectPaths(slug, deps.workspace).meta)) return c.json({ error: "projet inconnu" }, 404);
    return c.json({ ...projectState(deps.workspace, slug), busy: running.has(slug) });
  });

  const versionDir = (slug: string, version: string) => {
    if (!safeSlug(slug) || !/^v\d+$/.test(version)) return null;
    const dir = join(projectPaths(slug, deps.workspace).versions, version);
    return existsSync(dir) ? dir : null;
  };

  app.get("/api/projects/:slug/versions/:v/comments", (c) => {
    const { slug, v } = c.req.param();
    if (!versionDir(slug, v)) return c.json({ error: "version inconnue" }, 404);
    return c.json(readComments(slug, v, deps.workspace));
  });

  app.post("/api/projects/:slug/versions/:v/comments", async (c) => {
    const { slug, v } = c.req.param();
    if (!versionDir(slug, v)) return c.json({ error: "version inconnue" }, 404);
    const body = (await c.req.json().catch(() => ({}))) as { time?: number; zone?: Zone; text?: string };
    if (typeof body.time !== "number" || !body.text?.trim()) return c.json({ error: "il faut un instant et un texte" }, 400);
    try {
      return c.json(addComment(slug, v, { time: body.time, zone: body.zone, text: body.text.trim() }, deps.workspace), 201);
    } catch (err) {
      return c.json({ error: (err as Error).message }, 400);
    }
  });

  // A voice note: stored next to the version, transcribed locally, pinned like a typed comment.
  app.post("/api/projects/:slug/versions/:v/voice", async (c) => {
    const { slug, v } = c.req.param();
    const dir = versionDir(slug, v);
    if (!dir) return c.json({ error: "version inconnue" }, 404);
    const time = Number(c.req.query("time"));
    const zone = c.req.query("zone") ? (JSON.parse(c.req.query("zone")!) as Zone) : undefined;
    const body = c.req.raw.body;
    if (!body || !Number.isFinite(time)) return c.json({ error: "note vocale ou instant manquant" }, 400);
    mkdirSync(join(dir, "voice"), { recursive: true });
    const name = `voice/${Date.now()}.webm`;
    await pipeline(Readable.fromWeb(body as NodeReadableStream), createWriteStream(join(dir, name)));
    try {
      const text = (await deps.transcribeVoice(join(dir, name))).trim();
      if (!text) return c.json({ error: "je n'ai rien entendu dans la note vocale" }, 422);
      return c.json(addComment(slug, v, { time, zone, text, audio: name }, deps.workspace), 201);
    } catch (err) {
      return c.json({ error: `transcription impossible : ${(err as Error).message}` }, 422);
    }
  });

  app.delete("/api/projects/:slug/versions/:v/comments/:id", (c) => {
    const { slug, v, id } = c.req.param();
    if (!versionDir(slug, v)) return c.json({ error: "version inconnue" }, 404);
    removeComment(slug, v, id, deps.workspace);
    return c.json({ removed: id });
  });

  /** Hands the pending comments over as one batch; the client sends the message to the agent. */
  app.post("/api/projects/:slug/versions/:v/batch", (c) => {
    const { slug, v } = c.req.param();
    if (!versionDir(slug, v)) return c.json({ error: "version inconnue" }, 404);
    try {
      return c.json(takeBatch(slug, v, deps.workspace));
    } catch (err) {
      return c.json({ error: (err as Error).message }, 409);
    }
  });

  // The hand-off to CapCut: numbered shots, shots with margins, animations with alpha, an EDL.
  // The kit takes minutes (the animations render): it runs in the background and
  // the app polls where it stands. The last finished kit is read back from disk.
  const kitJobs = new Map<string, { state: "running"; progress: KitProgress | null } | { state: "failed"; error: string }>();
  const kitView = (slug: string, kit: KitManifest) => {
    const url = (name: string) => `/media/${slug}/export/capcut/${encodeURIComponent(name)}`;
    return {
      ...kit,
      montageUrl: kit.montage && url(kit.montage),
      animationsUrl: kit.animations && url(kit.animations),
      canReveal: Boolean(deps.reveal),
    };
  };
  const knownProject = (slug: string) => safeSlug(slug) && existsSync(projectPaths(slug, deps.workspace).meta);

  app.get("/api/projects/:slug/kit", (c) => {
    const slug = c.req.param("slug");
    if (!knownProject(slug)) return c.json({ error: "projet inconnu" }, 404);
    const job = kitJobs.get(slug);
    const last = readKit(slug, deps.workspace);
    // Whether "Ouvrir dans CapCut" is on offer, and how the last send went.
    const capcut = {
      enabled: projectSignature(slug, deps.workspace).tokens.prefs.capcut && currentBackend() === "codex",
      last: readHandoff(slug, deps.workspace),
    };
    // Which versions a kit can come from, and the one by default (kept, else latest).
    const versions = { available: exportableVersions(slug, deps.workspace), default: defaultExportVersion(slug, deps.workspace) };
    const common = { capcut, versions };
    if (job?.state === "running") return c.json({ state: "running", progress: job.progress, ...common });
    if (job?.state === "failed") return c.json({ state: "failed", error: job.error, kit: last && kitView(slug, last), ...common });
    return c.json(last ? { state: "done", kit: kitView(slug, last), ...common } : { state: "none", ...common });
  });

  app.post("/api/projects/:slug/kit", async (c) => {
    const slug = c.req.param("slug");
    if (!knownProject(slug)) return c.json({ error: "projet inconnu" }, 404);
    if (kitJobs.get(slug)?.state === "running") return c.json({ error: "le kit est déjà en préparation" }, 409);
    const body = (await c.req.json().catch(() => ({}))) as { version?: unknown };
    const available = exportableVersions(slug, deps.workspace);
    if (typeof body.version === "string" && !available.includes(body.version)) {
      return c.json({ error: `la ${body.version} ne peut pas servir de kit : elle a été livrée avant que les versions gardent leur montage` }, 422);
    }
    const version = typeof body.version === "string" ? body.version : defaultExportVersion(slug, deps.workspace);
    // Said now rather than seconds later in the poll: the most common reason a kit cannot start.
    if (!version && !existsSync(join(projectPaths(slug, deps.workspace).work, "edl.json"))) {
      return c.json({ error: "pas encore de montage à exporter : demande d'abord un montage à l'agent" }, 422);
    }
    const job = { state: "running" as const, progress: null as KitProgress | null };
    kitJobs.set(slug, job);
    exportKit(slug, { root: deps.workspace, version, onProgress: (p) => (job.progress = p) }).then(
      (kit) => {
        kitJobs.delete(slug);
        deps.reveal?.(kit.dir);
      },
      (err: Error) => kitJobs.set(slug, { state: "failed", error: err.message }),
    );
    return c.json({ state: "running", progress: null }, 202);
  });

  app.post("/api/projects/:slug/kit/reveal", (c) => {
    const slug = c.req.param("slug");
    const kit = knownProject(slug) ? readKit(slug, deps.workspace) : null;
    if (!kit) return c.json({ error: "aucun kit" }, 404);
    deps.reveal?.(kit.dir);
    return c.json({ revealed: Boolean(deps.reveal) });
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

  /** Stores a file dropped in a chat; the next message hands it to the agent. */
  async function receiveAttachment(c: Context, target: ChatTarget) {
    const name = cleanFileName(decodeURIComponent(c.req.header("x-filename") ?? ""));
    if (!name) return c.json({ error: "nom de fichier invalide" }, 400);
    const body = c.req.raw.body;
    if (!body) return c.json({ error: "fichier vide" }, 400);
    mkdirSync(target.attachments, { recursive: true });
    const stored = freeName(target.attachments, name);
    await pipeline(Readable.fromWeb(body as NodeReadableStream), createWriteStream(join(target.attachments, stored)));
    return c.json(attachmentOf(target, stored), 201);
  }

  /** Runs one agent turn for a chat target (a project, or the signature) and streams it. */
  async function chatTurn(c: Context, target: ChatTarget) {
    if (running.has(target.key)) return c.json({ error: "l'agent travaille déjà ici" }, 409);
    const body = (await c.req.json().catch(() => ({}))) as { message?: unknown; files?: unknown };
    const names = Array.isArray(body.files) ? body.files.filter((f): f is string => typeof f === "string") : [];
    const message = typeof body.message === "string" ? body.message.trim() : "";
    if (!message && !names.length) return c.json({ error: "message vide" }, 400);
    const paths = names.map((n) => insideDir(target.attachments, n));
    if (paths.some((p) => !p || !existsSync(p))) return c.json({ error: "un fichier joint est introuvable, renvoie-le" }, 400);
    const files = names.map((n) => attachmentOf(target, n));

    let backend: Backend;
    try {
      backend = deps.backend();
    } catch (err) {
      return c.json({ error: (err as Error).message }, 503);
    }
    const ctrl = new AbortController();
    running.set(target.key, ctrl);
    const now = () => new Date().toISOString();
    appendChat(target.chat, { at: now(), role: "user", text: message, ...(files.length ? { files } : {}) });
    const sessionId = readSession(target.dir, backend);
    const prompt =
      target.prompt(message || "Voici des fichiers.", !sessionId) +
      describeFiles(
        files.map((f, i) => ({ path: paths[i]!, kind: f.kind })),
        target.filesNote,
      );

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

  function projectTarget(slug: string): ChatTarget | null {
    const paths = safeSlug(slug) ? projectPaths(slug, deps.workspace) : null;
    if (!paths || !existsSync(paths.meta)) return null;
    return {
      key: slug,
      dir: paths.dir,
      chat: paths.chat,
      attachments: paths.attachments,
      attachmentsUrl: `/media/${slug}/attachments`,
      filesNote: PROJECT_FILES_NOTE,
      prompt: (message, first) => {
        const series = readProject(slug, deps.workspace).series;
        const journey = projectJourney(slug, deps.workspace);
        return buildPrompt({
          slug,
          projectDir: paths.dir,
          message,
          first,
          stage: `${journey.steps.find((s) => s.id === journey.current)!.label} — ${journey.next}`,
          hasSignature: hasSignature(deps.workspace),
          series: series && seriesExists(series, deps.workspace) ? readSeries(series, deps.workspace) : null,
        });
      },
    };
  }

  app.post("/api/projects/:slug/chat", (c) => {
    const target = projectTarget(c.req.param("slug"));
    return target ? chatTurn(c, target) : c.json({ error: "projet inconnu" }, 404);
  });

  app.post("/api/projects/:slug/attachments", (c) => {
    const target = projectTarget(c.req.param("slug"));
    return target ? receiveAttachment(c, target) : c.json({ error: "projet inconnu" }, 404);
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
      journey: signatureJourney(deps.workspace),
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

  app.post("/api/signature/prefs", async (c) => {
    const body = (await c.req.json().catch(() => ({}))) as { captions?: unknown; texts?: unknown; capcut?: unknown };
    const prefs: { captions?: boolean; texts?: boolean; capcut?: boolean } = {};
    if (typeof body.captions === "boolean") prefs.captions = body.captions;
    if (typeof body.texts === "boolean") prefs.texts = body.texts;
    if (typeof body.capcut === "boolean") {
      // The official plugin lives in Codex only: no point turning it on for Claude Code.
      if (body.capcut && currentBackend() !== "codex") return c.json({ error: "le plugin CapCut ne marche qu'avec Codex" }, 409);
      prefs.capcut = body.capcut;
    }
    return c.json(writePrefs(prefs, deps.workspace).prefs);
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

  const signatureTarget: ChatTarget = {
    key: SIGNATURE_KEY,
    dir: sig.dir,
    chat: sig.chat,
    attachments: sig.attachments,
    attachmentsUrl: "/signature-media/attachments",
    filesNote: SIGNATURE_FILES_NOTE,
    prompt: (message, first) => buildSignaturePrompt({ dir: sig.dir, message, first, series: listSeries(deps.workspace) }),
  };

  app.post("/api/signature/chat", (c) => {
    mkdirSync(sig.dir, { recursive: true });
    return chatTurn(c, signatureTarget);
  });

  app.post("/api/signature/attachments", (c) => receiveAttachment(c, signatureTarget));

  return app;
}
