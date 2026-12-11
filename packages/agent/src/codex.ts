import { clip, safeJson, type AgentEvent } from "./events.js";

// workspace-write lets Codex edit the repo (workspace/ lives inside it). Network
// stays on so yt-dlp can fetch reference reels and the skills can search the web.
export function codexArgs(prompt: string, cwd: string, session: { id?: string }): string[] {
  const common = [
    "exec", "--json",
    "--sandbox", "workspace-write",
    "-c", "sandbox_workspace_write.network_access=true",
    "--skip-git-repo-check",
    "-C", cwd,
  ];
  return session.id ? [...common, "resume", session.id, prompt] : [...common, prompt];
}

interface Item {
  id?: string;
  type?: string;
  text?: string;
  command?: string;
  aggregated_output?: string;
  exit_code?: number | null;
  status?: string;
  changes?: { path: string; kind: string }[];
  /** mcp_tool_call: a plugin's tool, e.g. the CapCut plugin. */
  server?: string;
  tool?: string;
  arguments?: unknown;
  error?: { message?: string } | null;
}

const mcpName = (item: Item) => `${item.server ?? "mcp"}.${item.tool ?? "outil"}`;

/** Parses `codex exec --json` lines. */
export function parseCodexLine(line: string): AgentEvent[] {
  const msg = safeJson(line);
  if (!msg) return [];
  const item = (msg.item ?? {}) as Item;
  switch (msg.type) {
    case "thread.started":
      return typeof msg.thread_id === "string" ? [{ type: "session", id: msg.thread_id }] : [];
    case "item.started":
      if (item.type === "command_execution") return [{ type: "tool", id: item.id ?? "", name: "shell", input: item.command ?? "" }];
      if (item.type === "mcp_tool_call") return [{ type: "tool", id: item.id ?? "", name: mcpName(item), input: clip(JSON.stringify(item.arguments ?? {})) }];
      return [];
    case "item.completed":
      switch (item.type) {
        case "agent_message":
          return item.text ? [{ type: "text", text: item.text }] : [];
        case "command_execution":
          return [{ type: "tool_result", id: item.id ?? "", output: clip(item.aggregated_output ?? ""), isError: (item.exit_code ?? 0) !== 0 }];
        case "mcp_tool_call": {
          const failed = item.status === "failed" || Boolean(item.error);
          return [{ type: "tool_result", id: item.id ?? "", output: clip(failed ? (item.error?.message ?? "échec") : `${mcpName(item)} terminé`), isError: failed }];
        }
        case "file_change":
          return [{ type: "tool", id: item.id ?? "", name: "edit", input: (item.changes ?? []).map((c) => `${c.kind} ${c.path}`).join(", ") }];
        default:
          return [];
      }
    case "turn.completed":
      return [{ type: "done", ok: true }];
    case "turn.failed": {
      const err = (msg.error as { message?: string } | undefined)?.message ?? "échec du tour";
      return [{ type: "error", message: err }, { type: "done", ok: false }];
    }
    case "error":
      return [{ type: "error", message: String(msg.message ?? "erreur Codex") }];
    default:
      return [];
  }
}
