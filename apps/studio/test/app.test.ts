import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { TurnOptions } from "@frame/agent";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../server/app.js";
import { buildPrompt, readChat } from "../server/chat.js";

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
    expect(await res.json()).toEqual({ captions: false, texts: true });
    const sig = (await (await app.request("/api/signature")).json()) as { tokens: { prefs: { captions: boolean } } };
    expect(sig.tokens.prefs.captions).toBe(false);
  });

  it("explains that a kit needs a speech edit first", async () => {
    const { slug } = await newProject();
    const res = await app.request(`/api/projects/${slug}/kit`, { method: "POST" });
    expect(res.status).toBe(422);
    expect(((await res.json()) as { error: string }).error).toMatch(/montage parole/);
  });
});
