import { which } from "./exec.js";

interface Tool {
  name: string;
  why: string;
  install: string;
  required: boolean;
}

const TOOLS: Tool[] = [
  { name: "ffmpeg", why: "coupes, rendu, contrôles audio", install: "brew install ffmpeg", required: true },
  { name: "ffprobe", why: "lecture des médias", install: "brew install ffmpeg", required: true },
  { name: "whisper-cli", why: "transcription locale", install: "brew install whisper-cpp", required: true },
  { name: "yt-dlp", why: "récupérer les reels de référence", install: "brew install yt-dlp", required: false },
  { name: "claude", why: "agent Claude Code", install: "https://claude.com/claude-code", required: false },
  { name: "codex", why: "agent Codex", install: "npm i -g @openai/codex", required: false },
];

export function doctor() {
  const tools = TOOLS.map((t) => ({ ...t, path: which(t.name) }));
  const agent = tools.some((t) => (t.name === "claude" || t.name === "codex") && t.path);
  const ok = agent && tools.every((t) => !t.required || t.path);
  return { ok, agent, tools };
}
