import { existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { execOk, which } from "../exec.js";
import type { Word } from "../schema.js";
import { withSpacing } from "./align.js";
import type { Transcriber } from "./index.js";

const MODEL_BASE_URL = "https://huggingface.co/ggerganov/whisper.cpp/resolve/main";
const VAD_MODEL = "ggml-silero-v5.1.2.bin";
const VAD_URL = `https://huggingface.co/ggml-org/whisper-vad/resolve/main/${VAD_MODEL}`;
const NON_SPEECH = /^[[(](blank_audio|silence|music|applause|laughter|inaudible|no speech|sound)[\])]$/i;

interface RawSegment {
  text?: string;
  offsets?: { from: number; to: number };
}

/** Turns whisper.cpp `-ml 1 -sow -ojf` segments into Scribe words. */
export function normalizeWhisper(segments: RawSegment[]): Word[] {
  const spoken: Word[] = [];
  for (const seg of segments) {
    const text = (seg.text ?? "").trim();
    if (!text || NON_SPEECH.test(text) || !seg.offsets) continue;
    const start = seg.offsets.from / 1000;
    const end = seg.offsets.to / 1000;
    if (!(end >= start)) continue;
    // Punctuation-only segment: fold it onto the previous word.
    if (!/[\p{L}\p{N}]/u.test(text)) {
      const last = spoken.at(-1);
      if (last) {
        last.text += text;
        last.end = Math.max(last.end, end);
      }
      continue;
    }
    const tokens = text.split(/\s+/);
    const span = (end - start) / tokens.length;
    tokens.forEach((token, i) => {
      spoken.push({
        text: token,
        start: start + span * i,
        end: i === tokens.length - 1 ? end : start + span * (i + 1),
        type: "word",
        speaker_id: "speaker_0",
      });
    });
  }
  return withSpacing(spoken);
}

async function ensureModel(dir: string, file: string, url: string): Promise<string> {
  const path = join(dir, file);
  if (existsSync(path)) return path;
  mkdirSync(dir, { recursive: true });
  try {
    await execOk("curl", ["-L", "--fail", "-sS", "-o", path, url]);
  } catch (err) {
    rmSync(path, { force: true });
    throw err;
  }
  return path;
}

export function whisperCpp(modelsDir: string, model = "large-v3-turbo"): Transcriber {
  return {
    name: "whisper.cpp",
    available: () => Boolean(which("whisper-cli")),
    async transcribe(wav, { language, prompt }) {
      const bin = which("whisper-cli");
      if (!bin) throw new Error("whisper-cli introuvable : brew install whisper-cpp");
      const modelPath = model.endsWith(".bin")
        ? model
        : await ensureModel(modelsDir, `ggml-${model}.bin`, `${MODEL_BASE_URL}/ggml-${model}.bin`);
      // VAD is not optional in practice: without it whisper smears the first
      // word back over leading silence (measured 2.1s early on a test clip).
      const vadPath = await ensureModel(modelsDir, VAD_MODEL, VAD_URL);
      const stem = join(tmpdir(), `whisper-${process.pid}-${basename(wav)}`);
      const args = ["-m", modelPath, "-f", wav, "-l", language, "-ml", "1", "-sow", "-oj", "-ojf", "-of", stem, "-np", "--vad", "-vm", vadPath];
      if (prompt) args.push("--prompt", prompt);
      await execOk(bin, args);
      const raw = JSON.parse(readFileSync(`${stem}.json`, "utf8")) as { transcription?: RawSegment[] };
      rmSync(`${stem}.json`, { force: true });
      return { words: normalizeWhisper(raw.transcription ?? []), model: basename(modelPath) };
    },
  };
}
