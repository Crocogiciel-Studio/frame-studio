import { appendFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { extname, join } from "node:path";
import type { AgentEvent, Backend } from "@frame/agent";

export type AttachmentKind = "video" | "image" | "audio" | "document";

/** A file the person dropped in the chat, stored in the target's `attachments/`. */
export interface Attachment {
  name: string;
  kind: AttachmentKind;
  url: string;
  size: number;
}

/** One line of a project's `chat.jsonl`: what the person said, or what the agent did. */
export type ChatEntry = { at: string } & ({ role: "user"; text: string; files?: Attachment[] } | { role: "agent"; event: AgentEvent });

export function attachmentKind(name: string): AttachmentKind {
  const ext = extname(name).toLowerCase();
  if (/^\.(mp4|mov|m4v|webm|mkv|avi)$/.test(ext)) return "video";
  if (/^\.(png|jpe?g|webp|gif|heic|svg)$/.test(ext)) return "image";
  if (/^\.(m4a|mp3|wav|aac|ogg|flac)$/.test(ext)) return "audio";
  return "document";
}

const HOW_TO_OPEN: Record<AttachmentKind, string> = {
  image: "image : ouvre-la avec ton outil de lecture de fichiers",
  document: "document : lis-le (PDF et texte avec ton outil de lecture)",
  video: "vidéo : regarde-la avec `bin/frame sheet`, écoute-la avec `bin/frame transcribe` si on y parle",
  audio: "audio : `bin/frame transcribe` ou `bin/frame listen`",
};

/**
 * The files of a message, with their full paths: the agent opens each one
 * before answering. `note` says what a file is for in this chat.
 */
export function describeFiles(files: { path: string; kind: AttachmentKind }[], note: string): string {
  if (!files.length) return "";
  return [
    "",
    `Fichiers joints par la personne (${files.length}) — ouvre-les avant de répondre :`,
    ...files.map((f) => `- ${f.path} (${HOW_TO_OPEN[f.kind]})`),
    note,
  ].join("\n");
}

export const PROJECT_FILES_NOTE =
  "Une vidéo qui est un nouveau rush se copie dans rushes/ (`cp`) ; un clip à jouer tel quel (jingle, outro) devient une séquence `insert` du storyboard, ou une règle de série s'il doit revenir dans chaque épisode (`bin/frame series insert`) ; une image ou un document sert d'information pour le montage (logo, visuel, script, consignes).";
export const SIGNATURE_FILES_NOTE =
  "Un reel que la personne aime devient une référence : `bin/frame ref add <chemin> --note \"…\"`. Un clip à mettre dans chaque reel d'une série (jingle, outro) : `bin/frame series insert <série> <chemin> --at …`. Une charte, un logo, une police ou une capture nourrissent la signature globale ou celle de la série.";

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

export function buildPrompt(opts: {
  slug: string;
  projectDir: string;
  message: string;
  first: boolean;
  hasSignature: boolean;
  series?: { id: string; name: string } | null;
  /** Where the project stands, as the app shows it to the creator (`bin/frame status`). */
  stage?: string;
}): string {
  // The series is said on every turn: the creator can change it between two messages.
  const series = opts.series ? ` · série « ${opts.series.name} » (${opts.series.id})` : " · hors série";
  const lines = [
    `[Frame Studio · projet ${opts.slug}${series} · dossier ${opts.projectDir}]`,
    NO_CD,
    `Signature à appliquer : \`bin/frame signature --project ${opts.slug}\` (fichiers de règles dans l'ordre, tokens fusionnés, inserts de la série).`,
    ...(opts.stage ? [`Étape affichée au créateur : ${opts.stage}`] : []),
  ];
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

export function buildSignaturePrompt(opts: { dir: string; message: string; first: boolean; series?: { id: string; name: string }[] }): string {
  const known = opts.series?.length ? opts.series.map((s) => `« ${s.name} » (${s.id})`).join(", ") : "aucune";
  const lines = [`[Frame Studio · signature · dossier ${opts.dir} · séries : ${known}]`, NO_CD];
  if (opts.first) {
    lines.push(
      "Tu construis la signature de montage du créateur avec le skill `signature`. Suis knowledge/working-guide.md.",
      "La signature globale vaut pour tous les reels ; une série (`bin/frame series …`) y ajoute ses règles et ses clips.",
      "Tu parles en français, simplement : la personne n'est pas monteuse. Une question à la fois.",
    );
  }
  lines.push("", opts.message);
  return lines.join("\n");
}
