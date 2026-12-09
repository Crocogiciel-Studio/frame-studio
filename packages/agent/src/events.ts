/** The one event stream the app knows, whatever agent produced it. */
export type AgentEvent =
  | { type: "session"; id: string }
  | { type: "text"; text: string }
  | { type: "tool"; id: string; name: string; input: string }
  | { type: "tool_result"; id: string; output: string; isError: boolean }
  | { type: "done"; ok: boolean }
  | { type: "error"; message: string };

export type Backend = "claude" | "codex";

/** Turns one stdout line of a backend into zero or more events. */
export type LineParser = (line: string) => AgentEvent[];

export function safeJson(line: string): Record<string, unknown> | null {
  try {
    const v: unknown = JSON.parse(line);
    return v && typeof v === "object" ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export function clip(s: string, max = 4000): string {
  return s.length > max ? `${s.slice(0, max)}… (${s.length - max} caractères de plus)` : s;
}
