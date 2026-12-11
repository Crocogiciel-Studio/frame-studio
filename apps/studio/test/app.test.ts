import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { TurnOptions } from "@frame/agent";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../server/app.js";
import { buildPrompt, readChat } from "../server/chat.js";
import { execFileSync, spawnSync } from "node:child_process";

const hasFfmpeg = spawnSync("ffmpeg", ["-version"]).status === 0;

let ws: string;
let turns: TurnOptions[];
let app: ReturnType<typeof createApp>;

beforeEach(() => {
  ws = mkdtempSync(join(tmpdir(), "studio-"));
  turns = [];
  app = createApp({
    workspace: ws,
    repoRoot: "/repo",
    backend: () => "claude",
    runTurn: async (opts) => {
      turns.push(opts);
      opts.onEvent({ type: "session", id: "s-1" });
      opts.onEvent({ type: "text", text: "Je regarde tes rushes." });
      opts.onEvent({ type: "done", ok: true });
      return { sessionId: "s-1", ok: true };
    },
    transcribeVoice: async () => "le texte est trop haut",
  });
});
afterEach(() => rmSync(ws, { recursive: true, force: true }));

async function newProject(title = "Mondiaux d'apnée") {
  const res = await app.request("/api/projects", { method: "POST", body: JSON.stringify({ title }), headers: { "content-type": "application/json" } });
  return (await res.json()) as { slug: string };
}

describe("projects", () => {
  it("creates and lists a project", async () => {
    const { slug } = await newProject();
    expect(slug).toBe("mondiaux-d-apnee");
    const list = (await (await app.request("/api/projects")).json()) as { slug: string }[];
    expect(list.map((p) => p.slug)).toEqual([slug]);
  });

  it("refuses a project without a title", async () => {
    const res = await app.request("/api/projects", { method: "POST", body: "{}" });
    expect(res.status).toBe(400);
  });
});

describe("rushes", () => {
  it("stores an uploaded video and lists it", async () => {
    const { slug } = await newProject();
    const res = await app.request(`/api/projects/${slug}/rushes`, { method: "POST", body: "fake-mp4", headers: { "x-filename": "prise%201.mp4" } });
    expect(res.status).toBe(201);
    const state = (await (await app.request(`/api/projects/${slug}`)).json()) as { rushes: { name: string; url: string }[] };
    expect(state.rushes[0]!.name).toBe("prise 1.mp4");

    const media = await app.request(state.rushes[0]!.url, { headers: { range: "bytes=0-3" } });
    expect(media.status).toBe(206);
    expect(await media.text()).toBe("fake");
  });

  it("refuses a file that is not a video", async () => {
    const { slug } = await newProject();
    const res = await app.request(`/api/projects/${slug}/rushes`, { method: "POST", body: "x", headers: { "x-filename": "notes.txt" } });
    expect(res.status).toBe(415);
  });

  it("never serves a file outside the project", async () => {
    const { slug } = await newProject();
    writeFileSync(join(ws, "secret.txt"), "nope");
    const res = await app.request(`/media/${slug}/..%2F..%2Fsecret.txt`);
    expect(res.status).toBe(404);
  });
});

describe("chat", () => {
  it("streams the agent turn and keeps the history on disk", async () => {
    const { slug } = await newProject();
    const res = await app.request(`/api/projects/${slug}/chat`, { method: "POST", body: JSON.stringify({ message: "Monte un reel" }) });
    const body = await res.text();
    expect(body).toContain("Je regarde tes rushes.");
    expect(body).toContain("event: end");

    const chat = readChat(join(ws, "projects", slug, "chat.jsonl"));
    expect(chat[0]).toMatchObject({ role: "user", text: "Monte un reel" });
    expect(chat.at(-1)).toMatchObject({ role: "agent", event: { type: "done", ok: true } });
    expect(JSON.parse(readFileSync(join(ws, "projects", slug, "agent.json"), "utf8"))).toEqual({ backend: "claude", sessionId: "s-1" });
  });

  it("resumes the session on the next message, from the repo root", async () => {
    const { slug } = await newProject();
    const send = async (message: string) => (await app.request(`/api/projects/${slug}/chat`, { method: "POST", body: JSON.stringify({ message }) })).text();
    await send("un");
    await send("deux");
    expect(turns[0]!.sessionId).toBeUndefined();
    expect(turns[1]!.sessionId).toBe("s-1");
    expect(turns[1]!.cwd).toBe("/repo");
    expect(turns[0]!.prompt).toContain("Tu es le monteur");
    expect(turns[1]!.prompt).not.toContain("Tu es le monteur");
  });
});

describe("files in the chat", () => {
  async function attach(base: string, name: string, body = "data") {
    const res = await app.request(`${base}/attachments`, { method: "POST", body, headers: { "x-filename": encodeURIComponent(name) } });
    return { status: res.status, file: (await res.json()) as { name: string; kind: string; url: string; size: number } };
  }

  it("stores a dropped file without overwriting, serves it, and hands its path to the agent", async () => {
    const { slug } = await newProject();
    const base = `/api/projects/${slug}`;
    const first = await attach(base, "logo.png");
    expect(first).toMatchObject({ status: 201, file: { name: "logo.png", kind: "image", size: 4 } });
    const second = await attach(base, "logo.png", "other");
    expect(second.file.name).toBe("logo (2).png");
    const pdf = await attach(base, "script final.pdf");
    expect(pdf.file.kind).toBe("document");

    expect((await app.request(first.file.url)).status).toBe(200);

    const turn = await app.request(`${base}/chat`, { method: "POST", body: JSON.stringify({ message: "", files: ["logo.png", "script final.pdf"] }) });
    await turn.text();
    const dir = join(ws, "projects", slug, "attachments");
    expect(turns[0]!.prompt).toContain(join(dir, "logo.png"));
    expect(turns[0]!.prompt).toContain(join(dir, "script final.pdf"));
    expect(turns[0]!.prompt).toContain("rushes/");
    const chat = readChat(join(ws, "projects", slug, "chat.jsonl"));
    expect(chat[0]).toMatchObject({ role: "user", text: "", files: [{ name: "logo.png" }, { name: "script final.pdf" }] });
  });

  it("refuses a file that is not there, or a name that leaves the folder", async () => {
    const { slug } = await newProject();
    const base = `/api/projects/${slug}`;
    const missing = await app.request(`${base}/chat`, { method: "POST", body: JSON.stringify({ message: "go", files: ["../project.json"] }) });
    expect(missing.status).toBe(400);
    expect((await attach(base, ".env")).status).toBe(400);
    const sneaky = await attach(base, "../../evil.txt");
    expect(sneaky.file.name).toBe("evil.txt");
    expect(turns).toHaveLength(0);
  });

  it("works in the signature chat too, with its own folder", async () => {
    const { file } = await attach("/api/signature", "charte.pdf");
    expect(file.url).toBe("/signature-media/attachments/charte.pdf");
    await (await app.request("/api/signature/chat", { method: "POST", body: JSON.stringify({ message: "ma charte", files: ["charte.pdf"] }) })).text();
    expect(turns[0]!.prompt).toContain(join(ws, "signature", "attachments", "charte.pdf"));
    expect(turns[0]!.prompt).toContain("bin/frame ref add");
  });
});

describe("series", () => {
  const json = (body: unknown) => ({ method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } });

  it("creates a series, and a project in it or in none", async () => {
    const created = await app.request("/api/series", json({ name: "Patatipatata", description: "les épisodes du lundi" }));
    expect(created.status).toBe(201);
    const series = (await created.json()) as { id: string; inserts: unknown[]; rules: string };
    expect(series).toMatchObject({ id: "patatipatata", inserts: [], rules: "" });
    expect((await app.request("/api/series", json({ name: " " }))).status).toBe(400);

    const inSeries = (await (await app.request("/api/projects", json({ title: "Épisode 1", series: "patatipatata" }))).json()) as { series?: string };
    expect(inSeries.series).toBe("patatipatata");
    const free = (await (await app.request("/api/projects", json({ title: "Libre" }))).json()) as { series?: string };
    expect(free.series).toBeUndefined();
    expect((await app.request("/api/projects", json({ title: "X", series: "nope" }))).status).toBe(400);

    const list = (await (await app.request("/api/series")).json()) as { id: string; projects: number }[];
    expect(list).toEqual([expect.objectContaining({ id: "patatipatata", projects: 1 })]);
  });

  it("moves a project in and out of a series, and tells the agent on every turn", async () => {
    await app.request("/api/series", json({ name: "Patatipatata" }));
    const { slug } = await newProject();
    const patch = (series: unknown) => app.request(`/api/projects/${slug}`, { method: "PATCH", body: JSON.stringify({ series }), headers: { "content-type": "application/json" } });
    expect((await patch("nope")).status).toBe(400);
    expect((await patch("patatipatata")).status).toBe(200);

    const send = async (message: string) => (await app.request(`/api/projects/${slug}/chat`, json({ message }))).text();
    await send("un");
    expect(turns[0]!.prompt).toContain("série « Patatipatata » (patatipatata)");
    expect(turns[0]!.prompt).toContain(`bin/frame signature --project ${slug}`);

    expect((await patch(null)).status).toBe(200);
    await send("deux");
    expect(turns[1]!.prompt).toContain("hors série");
  });

  it("lists the series to the signature agent", async () => {
    await app.request("/api/series", json({ name: "Patatipatata" }));
    await (await app.request("/api/signature/chat", json({ message: "go" }))).text();
    expect(turns[0]!.prompt).toContain("séries : « Patatipatata » (patatipatata)");
  });
});

describe("journey", () => {
  it("shows each project's stage, keeps a version, and tells the agent the step", async () => {
    const { slug } = await newProject();
    const list = (await (await app.request("/api/projects")).json()) as { stage: { id: string; turn: string } }[];
    expect(list[0]!.stage).toMatchObject({ id: "signature", turn: "creator" });

    const state = (await (await app.request(`/api/projects/${slug}`)).json()) as { journey: { current: string; action: string } };
    expect(state.journey).toMatchObject({ current: "signature", action: "open-signature" });

    const approve = (version: unknown) => app.request(`/api/projects/${slug}/approve`, { method: "POST", body: JSON.stringify({ version }) });
    expect((await approve("v1")).status).toBe(400);
    mkdirSync(join(ws, "projects", slug, "versions", "v1"), { recursive: true });
    expect((await approve("v1")).status).toBe(200);

    await (await app.request(`/api/projects/${slug}/chat`, { method: "POST", body: JSON.stringify({ message: "go" }) })).text();
    expect(turns[0]!.prompt).toContain("Étape affichée au créateur : Signature —");
  });

  it("gives the signature onboarding checklist", async () => {
    const sig = (await (await app.request("/api/signature")).json()) as { journey: { items: { id: string; done: boolean }[] } };
    expect(sig.journey.items.map((i) => i.id)).toEqual(["talk", "brand", "references", "rules"]);
  });
});

describe("buildPrompt", () => {
  it("asks for a signature before any edit when there is none", () => {
    const p = buildPrompt({ slug: "a", projectDir: "/w/a", message: "go", first: true, hasSignature: false });
    expect(p).toContain("skill `signature`");
    expect(p.endsWith("go")).toBe(true);
  });
});

describe("signature", () => {
  it("starts empty and gates the project prompt", async () => {
    const sig = (await (await app.request("/api/signature")).json()) as { exists: boolean; references: unknown[] };
    expect(sig).toMatchObject({ exists: false, references: [] });
    const { slug } = await newProject();
    await (await app.request(`/api/projects/${slug}/chat`, { method: "POST", body: JSON.stringify({ message: "go" }) })).text();
    expect(turns[0]!.prompt).toContain("skill `signature`");
  });

  it("has its own chat and session", async () => {
    await (await app.request("/api/signature/chat", { method: "POST", body: JSON.stringify({ message: "on commence" }) })).text();
    expect(turns[0]!.prompt).toContain("signature de montage");
    const chat = (await (await app.request("/api/signature/chat")).json()) as unknown[];
    expect(chat.length).toBeGreaterThan(1);
  });

  it("rejects a reference that is not a link", async () => {
    const res = await app.request("/api/signature/references", { method: "POST", body: JSON.stringify({ url: "pas un lien" }) });
    expect(res.status).toBe(400);
  });
});

describe("storyboard validation", () => {
  it("is the creator's button: it validates a draft and refuses when there is none", async () => {
    const { slug } = await newProject();
    const none = await app.request(`/api/projects/${slug}/storyboard/validate`, { method: "POST" });
    expect(none.status).toBe(409);

    writeFileSync(
      join(ws, "projects", slug, "storyboard.json"),
      JSON.stringify({ status: "draft", title: "t", hook: { says: "a", text: "A" }, targetDuration: 30, sequences: [{ id: "s1", purpose: "hook", rush: "r.mp4", start: 0, end: 2, says: "a" }] }),
    );
    const ok = await app.request(`/api/projects/${slug}/storyboard/validate`, { method: "POST" });
    expect(((await ok.json()) as { status: string }).status).toBe("validated");
    const state = (await (await app.request(`/api/projects/${slug}`)).json()) as { storyboard: { status: string; thumbs: object } };
    expect(state.storyboard).toMatchObject({ status: "validated", thumbs: {} });
  });
});

describe("comments", () => {
  it("pins typed and voice comments on a version, then hands them over as one batch", async () => {
    const { slug } = await newProject();
    mkdirSync(join(ws, "projects", slug, "versions", "v1"), { recursive: true });
    const base = `/api/projects/${slug}/versions/v1`;

    const typed = await app.request(`${base}/comments`, { method: "POST", body: JSON.stringify({ time: 4.2, zone: { x: 0.1, y: 0.1, w: 0.8, h: 0.2 }, text: "trop long" }) });
    expect(typed.status).toBe(201);
    const voice = await app.request(`${base}/voice?time=1.5`, { method: "POST", body: "fake-webm" });
    expect(((await voice.json()) as { text: string }).text).toBe("le texte est trop haut");

    const list = (await (await app.request(`${base}/comments`)).json()) as { time: number }[];
    expect(list.map((c) => c.time)).toEqual([1.5, 4.2]);

    const batch = (await (await app.request(`${base}/batch`, { method: "POST" })).json()) as { message: string; count: number };
    expect(batch.count).toBe(2);
    expect(batch.message).toContain("zone haut-centre");
    expect(batch.message).toContain("apply-feedback");
    const again = await app.request(`${base}/batch`, { method: "POST" });
    expect(again.status).toBe(409);
  });

  it("refuses a comment on an unknown version", async () => {
    const { slug } = await newProject();
    const res = await app.request(`/api/projects/${slug}/versions/v9/comments`, { method: "POST", body: JSON.stringify({ time: 1, text: "x" }) });
    expect(res.status).toBe(404);
  });
});

describe("prefs and kit", () => {
  it("stores the creator's caption and text preferences", async () => {
    const res = await app.request("/api/signature/prefs", { method: "POST", body: JSON.stringify({ captions: false, texts: "nope" }) });
    expect(await res.json()).toEqual({ captions: false, texts: true, capcut: false });
    // Claude Code here: the CapCut plugin is Codex only.
    const capcut = await app.request("/api/signature/prefs", { method: "POST", body: JSON.stringify({ capcut: true }) });
    expect(capcut.status).toBe(409);
    const sig = (await (await app.request("/api/signature")).json()) as { tokens: { prefs: { captions: boolean } } };
    expect(sig.tokens.prefs.captions).toBe(false);
  });

  it("explains that a kit needs a speech edit first", async () => {
    const { slug } = await newProject();
    const res = await app.request(`/api/projects/${slug}/kit`, { method: "POST" });
    expect(res.status).toBe(422);
    expect(((await res.json()) as { error: string }).error).toMatch(/pas encore de montage/);
    const old = await app.request(`/api/projects/${slug}/kit`, { method: "POST", body: JSON.stringify({ version: "v1" }) });
    expect(old.status).toBe(422);
    expect(await (await app.request(`/api/projects/${slug}/kit`)).json()).toEqual({ state: "none", capcut: { enabled: false, last: null }, versions: { available: [], default: null } });
  });

  it.skipIf(!hasFfmpeg)("builds the kit in the background, shows progress, then says what to put in CapCut", async () => {
    const { slug } = await newProject();
    const dir = join(ws, "projects", slug);
    const rush = join(dir, "rushes", "r.mp4");
    execFileSync("ffmpeg", ["-y", "-v", "error", "-f", "lavfi", "-i", "testsrc2=size=360x640:rate=30:duration=4", "-f", "lavfi", "-i", "sine=d=4", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", rush]);
    writeFileSync(join(dir, "work", "edl.json"), JSON.stringify({ segments: [{ source: rush, start: 0, end: 1.5, note: "hook" }, { source: rush, start: 2, end: 3 }] }));
    writeFileSync(join(dir, "work", "clean.mp4"), "fake");

    const start = await app.request(`/api/projects/${slug}/kit`, { method: "POST" });
    expect(start.status).toBe(202);
    expect((await app.request(`/api/projects/${slug}/kit`, { method: "POST" })).status).toBe(409);

    type KitState = { state: string; progress?: { label: string } | null; kit?: { clips: number; montageUrl: string | null; animationsUrl: string | null; dir: string } };
    let state: KitState = { state: "running" };
    const seen = new Set<string>();
    for (let i = 0; i < 200 && state.state === "running"; i++) {
      state = (await (await app.request(`/api/projects/${slug}/kit`)).json()) as KitState;
      if (state.progress) seen.add(state.progress.label);
      await new Promise((r) => setTimeout(r, 50));
    }
    expect(state.state).toBe("done");
    expect([...seen].some((l) => l.startsWith("Découpe du plan"))).toBe(true);
    expect(state.kit).toMatchObject({ clips: 2, montageUrl: `/media/${slug}/export/capcut/montage-complet.mp4`, animationsUrl: null });
    expect(state.kit!.dir).toBe(join(dir, "export", "capcut"));
    expect((await app.request(state.kit!.montageUrl!)).status).toBe(200);
    expect((await app.request(`/api/projects/${slug}/kit/reveal`, { method: "POST" })).status).toBe(200);
  }, 30_000);
});
