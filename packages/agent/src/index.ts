import { spawn, spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createInterface } from "node:readline";
import { claudeArgs, parseClaudeLine } from "./claude.js";
import { codexArgs, parseCodexLine } from "./codex.js";
import type { AgentEvent, Backend, LineParser } from "./events.js";

export * from "./events.js";
export { parseClaudeLine } from "./claude.js";
export { parseCodexLine } from "./codex.js";

const INSTALL: Record<Backend, string> = {
  claude: "Claude Code : https://claude.com/claude-code",
  codex: "Codex : npm i -g @openai/codex",
};

function installed(bin: string): boolean {
  return spawnSync(bin, ["--version"], { stdio: "ignore" }).status === 0;
}

/**
 * One agent per instance: FRAME_AGENT when set, else the first CLI found,
 * Claude first. Never both at once.
 */
export function detectBackend(env: NodeJS.ProcessEnv = process.env, has: (bin: string) => boolean = installed): Backend {
  const wanted = env.FRAME_AGENT;
  if (wanted === "claude" || wanted === "codex") {
    if (!has(wanted)) throw new Error(`FRAME_AGENT=${wanted} mais le CLI est introuvable. Installe ${INSTALL[wanted]}`);
    return wanted;
  }
  if (has("claude")) return "claude";
  if (has("codex")) return "codex";
  throw new Error(`Aucun agent trouvé. Installe ${INSTALL.claude}, ou ${INSTALL.codex}`);
}

export interface TurnOptions {
  backend: Backend;
  prompt: string;
  /** Always the repo root, so the agent loads the skills and the working guide. */
  cwd: string;
  /** Session to resume; omitted on a project's first turn. */
  sessionId?: string;
  signal?: AbortSignal;
  /** Overrides the binary, for tests. */
  bin?: string;
  timeoutMs?: number;
  onEvent: (e: AgentEvent) => void;
}

/** Runs one headless turn. Continuity comes from the CLI's own session store. */
export function runTurn(opts: TurnOptions): Promise<{ sessionId: string | null; ok: boolean }> {
  const claudeSession = opts.backend === "claude" ? opts.sessionId ?? randomUUID() : undefined;
  const args =
    opts.backend === "claude"
      ? claudeArgs(opts.prompt, { id: claudeSession!, resume: Boolean(opts.sessionId) }, opts.cwd)
      : codexArgs(opts.prompt, opts.cwd, { id: opts.sessionId });
  const parse: LineParser = opts.backend === "claude" ? parseClaudeLine : parseCodexLine;

  return new Promise((resolve) => {
    let sessionId: string | null = claudeSession ?? opts.sessionId ?? null;
    let ok = false;
    let finished = false;
    let stderr = "";
    const emit = (e: AgentEvent) => {
      if (e.type === "session") sessionId = e.id;
      if (e.type === "done") {
        ok = e.ok;
        finished = true;
      }
      opts.onEvent(e);
    };

    const child = spawn(opts.bin ?? opts.backend, args, { cwd: opts.cwd, stdio: ["ignore", "pipe", "pipe"], env: process.env });
    const stop = () => child.kill("SIGTERM");
    opts.signal?.addEventListener("abort", stop, { once: true });
    const timer = opts.timeoutMs ? setTimeout(stop, opts.timeoutMs) : null;

    createInterface({ input: child.stdout }).on("line", (line) => parse(line).forEach(emit));
    child.stderr.on("data", (d: Buffer) => (stderr += d.toString()));
    child.on("error", (err) => {
      emit({ type: "error", message: `${opts.backend} n'a pas démarré : ${err.message}` });
    });
    child.on("close", (code) => {
      if (timer) clearTimeout(timer);
      opts.signal?.removeEventListener("abort", stop);
      if (!finished) {
        const why = opts.signal?.aborted ? "tour interrompu" : stderr.trim().split("\n").slice(-3).join("\n") || `${opts.backend} s'est arrêté (code ${code})`;
        if (/not logged in|login|authenticat/i.test(stderr)) {
          emit({ type: "error", message: `${opts.backend} n'est pas connecté : lance \`${opts.backend}\` dans un terminal pour te connecter.` });
        } else {
          emit({ type: "error", message: why });
        }
        emit({ type: "done", ok: false });
      }
      resolve({ sessionId, ok });
    });
  });
}
