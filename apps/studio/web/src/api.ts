export type AgentEvent =
  | { type: "session"; id: string }
  | { type: "text"; text: string }
  | { type: "tool"; id: string; name: string; input: string }
  | { type: "tool_result"; id: string; output: string; isError: boolean }
  | { type: "done"; ok: boolean }
  | { type: "error"; message: string };

export type ChatEntry = { at: string } & ({ role: "user"; text: string } | { role: "agent"; event: AgentEvent });

export interface ProjectMeta {
  slug: string;
  title: string;
  idea: string;
  createdAt: string;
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
  sequences: { id: string; purpose: string; rush: string; start: number; end: number; says: string; text?: string; visual?: string }[];
  thumbs: Record<string, string>;
  /** Validated by the creator and unchanged since. */
  validated: boolean;
}

export interface ProjectState {
  meta: ProjectMeta;
  rushes: { name: string; size: number; url: string }[];
  versions: { name: string; video: string | null; report: { ok: boolean; checks: Check[] } | null }[];
  storyboard: Storyboard | null;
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
}

export interface Signature {
  exists: boolean;
  rules: string;
  tokens: { colors: Record<string, string>; fonts: Record<string, string>; logo?: string; prefs: Prefs };
  references: Reference[];
  busy: boolean;
}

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
  createProject: (title: string) =>
    fetch("/api/projects", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ title }) }).then((r) => json<ProjectMeta>(r)),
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
  exportKit: (slug: string) =>
    fetch(`/api/projects/${slug}/kit`, { method: "POST" }).then((r) => json<{ dir: string; clips: number; animations: string | null; animationsError: string | null }>(r)),
  uploadRush: (slug: string, file: File) =>
    fetch(`/api/projects/${slug}/rushes`, { method: "POST", headers: { "x-filename": encodeURIComponent(file.name) }, body: file }).then((r) => json<{ name: string }>(r)),
};

/** Sends a message and calls `onEvent` for each agent event streamed back (SSE over POST). */
export async function streamChat(url: string, message: string, onEvent: (e: AgentEvent) => void): Promise<void> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ message }),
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
