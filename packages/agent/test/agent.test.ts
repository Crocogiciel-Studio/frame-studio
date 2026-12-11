import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { claudeArgs } from "../src/claude.js";
import { detectBackend, runTurn, type AgentEvent, type Backend } from "../src/index.js";

const FIX = join(dirname(fileURLToPath(import.meta.url)), "fixtures");
const FAKE = join(FIX, "fake-agent.mjs");

afterEach(() => {
  delete process.env.FAKE_FIXTURE;
  delete process.env.FAKE_FAIL;
  delete process.env.FAKE_ARGS_OUT;
});

async function turn(backend: Backend, fixture: string, sessionId?: string) {
  const argsOut = join(mkdtempSync(join(tmpdir(), "agent-")), "args.json");
  process.env.FAKE_FIXTURE = join(FIX, fixture);
  process.env.FAKE_ARGS_OUT = argsOut;
  const events: AgentEvent[] = [];
  const r = await runTurn({ backend, prompt: "monte", cwd: tmpdir(), sessionId, bin: FAKE, onEvent: (e) => events.push(e) });
  return { ...r, events, args: JSON.parse(readFileSync(argsOut, "utf8")) as string[] };
}

const kinds = (events: AgentEvent[]) => events.map((e) => e.type);

describe("runTurn", () => {
  it("normalises a recorded Claude Code turn", async () => {
    const r = await turn("claude", "claude-turn.jsonl");
    expect(kinds(r.events)).toEqual(["session", "tool", "tool_result", "text", "done"]);
    expect(r.ok).toBe(true);
    expect(r.sessionId).toBe("72ef7241-67e6-49ea-968b-7e5ef5133cd9");
    expect(r.args).toContain("--session-id");
  });

  it("resumes a Claude session on the next turn", async () => {
    const r = await turn("claude", "claude-turn.jsonl", "72ef7241-67e6-49ea-968b-7e5ef5133cd9");
    expect(r.args).toEqual(expect.arrayContaining(["--resume", "72ef7241-67e6-49ea-968b-7e5ef5133cd9"]));
    expect(r.args).not.toContain("--session-id");
  });

  it("normalises a Codex turn into the same event kinds", async () => {
    const r = await turn("codex", "codex-turn.jsonl");
    expect(kinds(r.events)).toEqual(["session", "tool", "tool_result", "tool", "text", "done"]);
    expect(r.sessionId).toBe("0199a213-81c0-7800-8aa1-bbab2a035a53");
    expect(r.args.slice(0, 2)).toEqual(["exec", "--json"]);
  });

  it("puts Codex flags before `resume`", async () => {
    const r = await turn("codex", "codex-turn.jsonl", "abc");
    const i = r.args.indexOf("resume");
    expect(i).toBeGreaterThan(r.args.indexOf("--sandbox"));
    expect(r.args.slice(i)).toEqual(["resume", "abc", "monte"]);
  });

  it("turns a logged-out CLI into a readable error", async () => {
    process.env.FAKE_FAIL = "Error: not logged in";
    const events: AgentEvent[] = [];
    const r = await runTurn({ backend: "codex", prompt: "x", cwd: tmpdir(), bin: FAKE, onEvent: (e) => events.push(e) });
    expect(r.ok).toBe(false);
    expect(events[0]).toMatchObject({ type: "error" });
    expect((events[0] as { message: string }).message).toMatch(/pas connecté/);
    expect(events.at(-1)).toEqual({ type: "done", ok: false });
  });

  it("stops a turn on abort", async () => {
    const ctrl = new AbortController();
    const events: AgentEvent[] = [];
    const p = runTurn({ backend: "claude", prompt: "x", cwd: tmpdir(), bin: "sleep", signal: ctrl.signal, onEvent: (e) => events.push(e) });
    ctrl.abort();
    const r = await p;
    expect(r.ok).toBe(false);
    expect(events).toContainEqual({ type: "error", message: "tour interrompu" });
  });
});

describe("claude permissions", () => {
  it("uses the allowlist by default and bypasses it only on FRAME_AGENT_TRUST=full", () => {
    const strict = claudeArgs("x", { id: "s", resume: false }, "/repo", {});
    expect(strict).toContain("acceptEdits");
    expect(strict.join(" ")).toContain("Bash(curl:*)");
    expect(strict.join(" ")).toContain("Bash(/repo/bin/frame:*)");
    const full = claudeArgs("x", { id: "s", resume: false }, "/repo", { FRAME_AGENT_TRUST: "full" });
    expect(full).toContain("bypassPermissions");
    expect(full).not.toContain("--allowedTools");
  });
});

describe("detectBackend", () => {
  it("honours FRAME_AGENT", () => {
    expect(detectBackend({ FRAME_AGENT: "codex" }, () => true)).toBe("codex");
  });

  it("prefers Claude, falls back to Codex", () => {
    expect(detectBackend({}, () => true)).toBe("claude");
    expect(detectBackend({}, (b) => b === "codex")).toBe("codex");
  });

  it("names both CLIs when none is installed", () => {
    expect(() => detectBackend({}, () => false)).toThrow(/Claude Code.*Codex/);
  });
});

describe("Codex plugin calls", () => {
  it("shows an MCP tool call (the CapCut plugin) as a step, and its failure in red", async () => {
    const { parseCodexLine } = await import("../src/codex.js");
    const started = parseCodexLine(JSON.stringify({ type: "item.started", item: { id: "m1", type: "mcp_tool_call", server: "capcut", tool: "create_draft", arguments: { name: "Épisode 1" }, status: "in_progress" } }));
    expect(started).toEqual([{ type: "tool", id: "m1", name: "capcut.create_draft", input: '{"name":"Épisode 1"}' }]);
    const ok = parseCodexLine(JSON.stringify({ type: "item.completed", item: { id: "m1", type: "mcp_tool_call", server: "capcut", tool: "create_draft", status: "completed" } }));
    expect(ok).toEqual([{ type: "tool_result", id: "m1", output: "capcut.create_draft terminé", isError: false }]);
    const ko = parseCodexLine(JSON.stringify({ type: "item.completed", item: { id: "m2", type: "mcp_tool_call", server: "capcut", tool: "upload", status: "failed", error: { message: "not signed in" } } }));
    expect(ko).toEqual([{ type: "tool_result", id: "m2", output: "not signed in", isError: true }]);
  });
});
