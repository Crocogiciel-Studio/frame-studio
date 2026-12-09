import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { AgentEvent, Backend } from "@frame/agent";

/** One line of a project's `chat.jsonl`: what the person said, or what the agent did. */
export type ChatEntry = { at: string } & ({ role: "user"; text: string } | { role: "agent"; event: AgentEvent });

export function readChat(path: string): ChatEntry[] {
  if (!existsSync(path)) return [];
  return readFileSync(path, "utf8")
    .split("\n")
    .filter(Boolean)
    .flatMap((line) => {
      try {
        return [JSON.parse(line) as ChatEntry];
      } catch {
        return [];
      }
    });
}

export function appendChat(path: string, entry: ChatEntry): void {
  appendFileSync(path, JSON.stringify(entry) + "\n");
}

/** The agent session of a project. A change of backend starts a fresh session. */
interface SessionFile {
  backend: Backend;
  sessionId: string;
}

export function readSession(dir: string, backend: Backend): string | undefined {
  const path = join(dir, "agent.json");
  if (!existsSync(path)) return undefined;
  const s = JSON.parse(readFileSync(path, "utf8")) as SessionFile;
  return s.backend === backend ? s.sessionId : undefined;
}

export function writeSession(dir: string, backend: Backend, sessionId: string): void {
  writeFileSync(join(dir, "agent.json"), JSON.stringify({ backend, sessionId } satisfies SessionFile, null, 2) + "\n");
}

/**
 * Every turn carries where the project lives, so a resumed or a fresh session
 * acts on the right folder. The first turn also states the job.
 */
// Claude Code always asks before a `cd` followed by a write, whatever the
// allowlist, and nobody can answer during an app turn. Said on every turn,
// because a resumed session forgets the first message's rules first.
const NO_CD = "Règle : jamais de `cd`. Lance tout depuis la racine du repo, avec `bin/frame` et des chemins complets.";

export function buildPrompt(opts: { slug: string; projectDir: string; message: string; first: boolean; hasSignature: boolean }): string {
  const lines = [`[Frame Studio · projet ${opts.slug} · dossier ${opts.projectDir}]`, NO_CD];
  if (opts.first) {
    lines.push(
      "Tu es le monteur de Frame Studio. Suis knowledge/working-guide.md et le skill `reel`.",
      "Tu parles en français, simplement : la personne n'est pas monteuse.",
      opts.hasSignature
        ? "La signature du créateur est dans workspace/signature/ : applique-la."
        : "Aucune signature n'existe encore : propose de la créer avec le skill `signature` avant tout montage.",
    );
  }
  lines.push("", opts.message);
  return lines.join("\n");
}

export function buildSignaturePrompt(opts: { dir: string; message: string; first: boolean }): string {
  const lines = [`[Frame Studio · signature · dossier ${opts.dir}]`, NO_CD];
  if (opts.first) {
    lines.push(
      "Tu construis la signature de montage du créateur avec le skill `signature`. Suis knowledge/working-guide.md.",
      "Tu parles en français, simplement : la personne n'est pas monteuse. Une question à la fois.",
    );
  }
  lines.push("", opts.message);
  return lines.join("\n");
}
