import { tmpdir } from "node:os";
import { clip, safeJson, type AgentEvent } from "./events.js";

// Tools the editor may use without asking: file edits, the frame engine (by
// relative or absolute path), the HyperFrames CLI, media tools and the text
// utilities agents chain them with. A headless turn has nobody to approve a
// prompt, so a command missing here fails silently for the creator. No rm.
export function claudeAllowedTools(repoRoot: string): string[] {
  return [
    "Read", "Write", "Edit", "Glob", "Grep", "Skill", "WebSearch", "WebFetch", "TodoWrite",
    "Bash(bin/frame:*)", "Bash(./bin/frame:*)", `Bash(${repoRoot}/bin/frame:*)`,
    "Bash(pnpm exec hyperframes:*)", "Bash(npx hyperframes:*)",
    "Bash(ffmpeg:*)", "Bash(ffprobe:*)", "Bash(yt-dlp:*)", "Bash(curl:*)",
    "Bash(cd:*)", "Bash(ls:*)", "Bash(mkdir:*)", "Bash(cp:*)", "Bash(mv:*)", "Bash(cat:*)",
    "Bash(head:*)", "Bash(tail:*)", "Bash(wc:*)", "Bash(sort:*)", "Bash(grep:*)", "Bash(jq:*)",
    "Bash(node:*)", "Bash(python3:*)",
  ];
}

/**
 * `FRAME_AGENT_TRUST=full` lets the agent run any command without asking, for a
 * creator who would rather not meet a refused command. Default: the allowlist.
 */
export function claudeArgs(prompt: string, session: { id: string; resume: boolean }, repoRoot: string, env: NodeJS.ProcessEnv = process.env): string[] {
  const permissions =
    env.FRAME_AGENT_TRUST === "full"
      ? ["--permission-mode", "bypassPermissions"]
      : ["--permission-mode", "acceptEdits", "--allowedTools", claudeAllowedTools(repoRoot).join(",")];
  return [
    "-p", prompt,
    "--output-format", "stream-json",
    "--verbose",
    ...permissions,
    // Agents like to scratch in /tmp; without this every write there asks for approval.
    "--add-dir", tmpdir(),
    ...(session.resume ? ["--resume", session.id] : ["--session-id", session.id]),
  ];
}

interface ContentBlock {
  type: string;
  text?: string;
  id?: string;
  name?: string;
  input?: unknown;
  tool_use_id?: string;
  content?: unknown;
  is_error?: boolean;
}

function resultText(content: unknown): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content.map((c: { type?: string; text?: string }) => (c.type === "text" ? c.text ?? "" : `[${c.type}]`)).join("\n");
  }
  return "";
}

/** Parses `claude -p --output-format stream-json` lines. */
export function parseClaudeLine(line: string): AgentEvent[] {
  const msg = safeJson(line);
  if (!msg) return [];
  const blocks = ((msg.message as { content?: ContentBlock[] } | undefined)?.content ?? []) as ContentBlock[];
  switch (msg.type) {
    case "system":
      return msg.subtype === "init" && typeof msg.session_id === "string" ? [{ type: "session", id: msg.session_id }] : [];
    case "assistant":
      return blocks.flatMap((b): AgentEvent[] => {
        if (b.type === "text" && b.text) return [{ type: "text", text: b.text }];
        if (b.type === "tool_use") return [{ type: "tool", id: b.id ?? "", name: b.name ?? "?", input: clip(JSON.stringify(b.input ?? {}), 1000) }];
        return [];
      });
    case "user":
      return blocks
        .filter((b) => b.type === "tool_result")
        .map((b) => ({ type: "tool_result", id: b.tool_use_id ?? "", output: clip(resultText(b.content)), isError: Boolean(b.is_error) }));
    case "result": {
      const ok = msg.subtype === "success" && !msg.is_error;
      const events: AgentEvent[] = [];
      const denied = (msg.permission_denials as { tool_input?: { command?: string } }[] | undefined) ?? [];
      if (denied.length) {
        const cmds = denied.map((d) => d.tool_input?.command ?? "?").map((c) => `\`${c.slice(0, 120)}\``);
        events.push({ type: "error", message: `Commande refusée faute d'autorisation : ${cmds.join(", ")}` });
      }
      if (!ok) events.push({ type: "error", message: String(msg.result ?? msg.subtype ?? "échec du tour") });
      events.push({ type: "done", ok });
      return events;
    }
    default:
      return [];
  }
}
