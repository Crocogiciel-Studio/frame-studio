import { rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { detectSilences, extractWav, probe } from "../ffmpeg.js";
import type { Transcript, Word } from "../schema.js";
import { alignToSilences } from "./align.js";

export interface TranscribeOptions {
  language: string;
  prompt?: string;
}

/** A speech-to-text engine. whisper.cpp is the default; Parakeet can plug in here. */
export interface Transcriber {
  name: string;
  available(): boolean;
  transcribe(wav: string, opts: TranscribeOptions): Promise<{ words: Word[]; model: string }>;
}

export async function transcribeFile(
  input: string,
  engine: Transcriber,
  opts: TranscribeOptions & { align?: boolean },
): Promise<Transcript> {
  const wav = join(tmpdir(), `frame-${process.pid}-${Date.now()}.wav`);
  try {
    await extractWav(input, wav);
    const { words: raw, model } = await engine.transcribe(wav, opts);
    // -30 dB / 0.2 s: tuned on talking-head rushes to recover real pauses.
    const words = opts.align === false ? raw : alignToSilences(raw, await detectSilences(wav, -30, 0.2));
    const spoken = words.filter((w) => w.type === "word");
    if (spoken.length === 0) throw new Error(`aucun mot reconnu dans ${input}`);
    const { duration } = await probe(input);
    return {
      language_code: opts.language,
      text: spoken.map((w) => w.text).join(" "),
      words,
      audio_duration_secs: duration || spoken.at(-1)!.end,
      transcription_source: engine.name,
      model,
    };
  } finally {
    rmSync(wav, { force: true });
  }
}
