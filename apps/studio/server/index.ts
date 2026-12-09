import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { spawn } from "node:child_process";
import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { detectBackend, runTurn, type Backend } from "@frame/agent";
import { REPO_ROOT, transcribeFile, whisperCpp, workspaceRoot } from "@frame/engine";
import { createApp } from "./app.js";

const port = Number(process.env.PORT ?? 4300);
const webDist = resolve(import.meta.dirname, "../web/dist");
if (!existsSync(join(webDist, "index.html"))) {
  console.error("L'interface n'est pas construite : lance `pnpm studio` depuis la racine.");
  process.exit(1);
}

// Detected once: one agent per instance, never both.
let backend: Backend | undefined;
const app = createApp({
  workspace: workspaceRoot(),
  repoRoot: REPO_ROOT,
  backend: () => (backend ??= detectBackend()),
  runTurn,
  reveal: (dir) => {
    if (process.platform === "darwin") spawn("open", [dir], { stdio: "ignore", detached: true }).unref();
  },
  transcribeVoice: async (path) => {
    const engine = whisperCpp(join(REPO_ROOT, "models"));
    if (!engine.available()) throw new Error("whisper-cli n'est pas installé (brew install whisper-cpp)");
    return (await transcribeFile(path, engine, { language: "fr", align: false })).text;
  },
});
app.use("/*", serveStatic({ root: webDist, rewriteRequestPath: (p) => (p === "/" ? "/index.html" : p) }));

// Local only: the app drives an agent that edits files, it must never face the network.
serve({ fetch: app.fetch, port, hostname: "127.0.0.1" }, () => {
  console.log(`Frame Studio → http://localhost:${port}`);
});
