export type AgentEvent =
  | { type: "session"; id: string }
  | { type: "text"; text: string }
  | { type: "tool"; id: string; name: string; input: string }
  | { type: "tool_result"; id: string; output: string; isError: boolean }
  | { type: "done"; ok: boolean }
  | { type: "error"; message: string };

export interface Attachment {
  name: string;
  kind: "video" | "image" | "audio" | "document";
  url: string;
  size: number;
}

export type ChatEntry = { at: string } & ({ role: "user"; text: string; files?: Attachment[] } | { role: "agent"; event: AgentEvent });

export interface Journey {
  steps: { id: Journey["current"]; label: string; state: "done" | "current" | "todo" }[];
  current: "signature" | "rushes" | "idea" | "storyboard" | "edit" | "review" | "export";
  next: string;
  action: "open-signature" | "upload-rushes" | "write-idea" | "wait-agent" | "open-storyboard" | "review-version" | "export";
  turn: "creator" | "agent";
  version: string | null;
}

export interface ProjectMeta {
  slug: string;
  title: string;
  idea: string;
  /** The version the creator keeps. */
  approved?: string;
  /** In the project list only: where it stands. */
  stage?: { id: Journey["current"]; label: string; turn: "creator" | "agent" };
  /** Optional: the series whose rules and clips add to the global signature. */
  series?: string;
  createdAt: string;
}

export interface Series {
  id: string;
  name: string;
  description: string;
  /** The series' own rules (its signature.md), added to the global ones. */
  rules: string;
  inserts: { label: string; at: "start" | "after-hook" | "end"; src: string; url: string }[];
  projects: number;
}

export interface Check {
  id: string;
  ok: boolean;
  detail: string;
}

export interface Zone {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Comment {
  id: string;
  time: number;
  zone?: Zone;
  text: string;
  audio?: string;
  status: "pending" | "sent";
}

export interface Storyboard {
  status: "draft" | "validated";
  title: string;
  hook: { says: string; text: string };
  targetDuration: number;
  sequences: (
    | { id: string; purpose: string; rush: string; start: number; end: number; says: string; text?: string; visual?: string }
    | { id: string; purpose: string; insert: string; start: number; end?: number; visual?: string }
  )[];
  thumbs: Record<string, string>;
  /** Validated by the creator and unchanged since. */
  validated: boolean;
}

export interface ProjectState {
  meta: ProjectMeta;
  rushes: { name: string; size: number; url: string }[];
  versions: { name: string; video: string | null; report: { ok: boolean; checks: Check[] } | null }[];
  storyboard: Storyboard | null;
  journey: Journey;
  busy: boolean;
}

export interface Reference {
  id: string;
  source: string;
  note: string;
  duration: number;
  rhythm: { cutsPerMinute: number; medianShot: number };
  sheet: string;
}

export interface Prefs {
  captions: boolean;
  texts: boolean;
  /** Opt-in: send reels to the creator's CapCut account with the official plugin (Codex). */
  capcut: boolean;
}

export interface Signature {
  exists: boolean;
  rules: string;
  tokens: { colors: Record<string, string>; fonts: Record<string, string>; logo?: string; prefs: Prefs };
  references: Reference[];
  busy: boolean;
  journey: { items: { id: string; label: string; done: boolean }[]; ready: boolean; next: string | null };
}

export interface Kit {
  createdAt: string;
  /** The version it was built from; null for the edit in progress. */
  version: string | null;
  /** Folder on the creator's machine. */
  dir: string;
  clips: number;
  montage: string | null;
  animations: string | null;
  animationsError: string | null;
  montageUrl: string | null;
  animationsUrl: string | null;
  /** The server can open the folder in Finder. */
  canReveal: boolean;
}

export interface CapcutState {
  /** The creator turned it on, and this instance runs Codex. */
  enabled: boolean;
  last: { at: string; status: "sent" | "failed"; draft: string | null; version: string | null; detail: string } | null;
}

export type KitState = { capcut: CapcutState; versions: { available: string[]; default: string | null } } & (
  | { state: "none" }
  | { state: "running"; progress: { label: string; done: number; total: number } | null }
  | { state: "done"; kit: Kit }
  | { state: "failed"; error: string; kit: Kit | null }
);

export interface Status {
  backend: "claude" | "codex" | null;
  error: string | null;
  signature: boolean;
}

async function json<T>(res: Response): Promise<T> {
  const body = (await res.json()) as T & { error?: string };
  if (!res.ok) throw new Error(body.error ?? `HTTP ${res.status}`);
  return body;
}

export const api = {
  status: () => fetch("/api/status").then((r) => json<Status>(r)),
  projects: () => fetch("/api/projects").then((r) => json<ProjectMeta[]>(r)),
  createProject: (title: string, series?: string) =>
    fetch("/api/projects", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ title, series }) }).then((r) => json<ProjectMeta>(r)),
  setProjectSeries: (slug: string, series: string | null) =>
    fetch(`/api/projects/${slug}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify({ series }) }).then((r) => json<ProjectMeta>(r)),
  series: () => fetch("/api/series").then((r) => json<Series[]>(r)),
  createSeries: (name: string, description: string) =>
    fetch("/api/series", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name, description }) }).then((r) => json<Series>(r)),
  project: (slug: string) => fetch(`/api/projects/${slug}`).then((r) => json<ProjectState>(r)),
  signature: () => fetch("/api/signature").then((r) => json<Signature>(r)),
  addReferenceLink: (url: string, note: string) =>
    fetch("/api/signature/references", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url, note }) }).then((r) => json<Reference>(r)),
  addReferenceFile: (file: File, note: string) =>
    fetch("/api/signature/references/upload", {
      method: "POST",
      headers: { "x-filename": encodeURIComponent(file.name), "x-note": encodeURIComponent(note) },
      body: file,
    }).then((r) => json<Reference>(r)),
  approve: (slug: string, version: string | null) =>
    fetch(`/api/projects/${slug}/approve`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ version }) }).then((r) => json<ProjectMeta>(r)),
  validateStoryboard: (slug: string) => fetch(`/api/projects/${slug}/storyboard/validate`, { method: "POST" }).then((r) => json<unknown>(r)),
  comments: (slug: string, v: string) => fetch(`/api/projects/${slug}/versions/${v}/comments`).then((r) => json<Comment[]>(r)),
  addComment: (slug: string, v: string, c: { time: number; zone?: Zone; text: string }) =>
    fetch(`/api/projects/${slug}/versions/${v}/comments`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(c) }).then((r) => json<Comment>(r)),
  addVoice: (slug: string, v: string, time: number, zone: Zone | undefined, audio: Blob) => {
    const q = new URLSearchParams({ time: String(time), ...(zone ? { zone: JSON.stringify(zone) } : {}) });
    return fetch(`/api/projects/${slug}/versions/${v}/voice?${q}`, { method: "POST", body: audio }).then((r) => json<Comment>(r));
  },
  removeComment: (slug: string, v: string, id: string) => fetch(`/api/projects/${slug}/versions/${v}/comments/${id}`, { method: "DELETE" }).then((r) => json<unknown>(r)),
  takeBatch: (slug: string, v: string) => fetch(`/api/projects/${slug}/versions/${v}/batch`, { method: "POST" }).then((r) => json<{ message: string; count: number }>(r)),
  setPrefs: (prefs: Partial<Prefs>) =>
    fetch("/api/signature/prefs", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(prefs) }).then((r) => json<Prefs>(r)),
  kit: (slug: string) => fetch(`/api/projects/${slug}/kit`).then((r) => json<KitState>(r)),
  exportKit: (slug: string, version: string | null) =>
    fetch(`/api/projects/${slug}/kit`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ version }) }).then((r) => json<KitState>(r)),
  revealKit: (slug: string) => fetch(`/api/projects/${slug}/kit/reveal`, { method: "POST" }).then((r) => json<{ revealed: boolean }>(r)),
  /** `base` is `/api/projects/<slug>` or `/api/signature`. */
  uploadAttachment: (base: string, file: File) =>
    fetch(`${base}/attachments`, { method: "POST", headers: { "x-filename": encodeURIComponent(file.name) }, body: file }).then((r) => json<Attachment>(r)),
  uploadRush: (slug: string, file: File) =>
    fetch(`/api/projects/${slug}/rushes`, { method: "POST", headers: { "x-filename": encodeURIComponent(file.name) }, body: file }).then((r) => json<{ name: string }>(r)),
};

/** Sends a message and calls `onEvent` for each agent event streamed back (SSE over POST). */
export async function streamChat(url: string, message: string, files: Attachment[], onEvent: (e: AgentEvent) => void): Promise<void> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ message, files: files.map((f) => f.name) }),
  });
  if (!res.ok || !res.body) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error ?? `HTTP ${res.status}`);
  }
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) return;
    buffer += value;
    let cut: number;
    while ((cut = buffer.indexOf("\n\n")) >= 0) {
      const frame = buffer.slice(0, cut);
      buffer = buffer.slice(cut + 2);
      const event = frame.match(/^event: (.*)$/m)?.[1];
      const data = frame.match(/^data: (.*)$/m)?.[1];
      if (event === "agent" && data) onEvent(JSON.parse(data) as AgentEvent);
      if (event === "end") return;
    }
  }
}
