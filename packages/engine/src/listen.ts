import { dirname, join } from "node:path";
import { mkdirSync } from "node:fs";
import { exec, execOk } from "./exec.js";
import { detectSilences, probe } from "./ffmpeg.js";
import type { Range, Transcript } from "./schema.js";

// The agent cannot hear. This gives it what an editor listens for, as data and
// as a picture: the loudness curve, the hits (whooshes, pops, drops), the
// silences placed for effect, and where sound plays without speech (music, sfx).

const STEP = 0.05;

/** RMS level every 50 ms, in dBFS. */
export async function loudnessEnvelope(path: string): Promise<number[]> {
  const r = await exec("ffmpeg", [
    "-hide_banner", "-nostats", "-i", path, "-vn",
    // Resample inside the graph: an output -ar would apply after the windowing.
    "-af", `aformat=channel_layouts=mono,aresample=16000,asetnsamples=n=${Math.round(16000 * STEP)}:p=0,astats=metadata=1:reset=1,ametadata=print:key=lavfi.astats.Overall.RMS_level:file=-`,
    "-f", "null", "-",
  ]);
  return [...r.stdout.matchAll(/RMS_level=(-?[\d.]+|-inf)/g)].map((m) => (m[1] === "-inf" ? -120 : Math.max(-120, Number(m[1]))));
}

/**
 * Hits: a jump of at least `rise` dB over 100 ms to a level above `floor`.
 * Consecutive frames of one attack count once. Speech syllables rise ~10 dB,
 * so the default asks for more: a pop, a whoosh landing, a drop after silence.
 */
export function detectHits(env: number[], opts: { rise?: number; floor?: number; step?: number } = {}): number[] {
  const rise = opts.rise ?? 18;
  const floor = opts.floor ?? -26;
  const step = opts.step ?? STEP;
  const hits: number[] = [];
  for (let i = 2; i < env.length; i++) {
    const before = Math.min(env[i - 1]!, env[i - 2]!);
    if (env[i]! >= floor && env[i]! - before >= rise) {
      const t = +(i * step).toFixed(2);
      if (!hits.length || t - hits.at(-1)! > 0.25) hits.push(t);
    }
  }
  return hits;
}

/** Spans where sound plays but nobody speaks: music beds, sound effects, ambience. */
export function soundWithoutSpeech(env: number[], speech: Range[], opts: { floor?: number; minDur?: number; step?: number } = {}): Range[] {
  const floor = opts.floor ?? -45;
  const minDur = opts.minDur ?? 0.4;
  const step = opts.step ?? STEP;
  const spoken = (t: number) => speech.some((s) => t >= s.start - 0.1 && t <= s.end + 0.1);
  const out: Range[] = [];
  let open: number | null = null;
  env.forEach((db, i) => {
    const t = i * step;
    const on = db >= floor && !spoken(t);
    if (on && open === null) open = t;
    if (!on && open !== null) {
      if (t - open >= minDur) out.push({ start: +open.toFixed(2), end: +t.toFixed(2) });
      open = null;
    }
  });
  if (open !== null && env.length * step - open >= minDur) out.push({ start: +(open as number).toFixed(2), end: +(env.length * step).toFixed(2) });
  return out;
}

/** Loudness per second, so the shape of the mix (drops, build-ups) reads at a glance. */
export function perSecond(env: number[], step = STEP): number[] {
  const per = Math.round(1 / step);
  const out: number[] = [];
  for (let i = 0; i < env.length; i += per) {
    const slice = env.slice(i, i + per);
    out.push(Math.round(Math.max(...slice)));
  }
  return out;
}

export interface Listening {
  duration: number;
  /** Peak level of each second, dBFS. */
  loudnessPerSecond: number[];
  hits: number[];
  /** Only with a transcript: the hits that land between words, most likely sound effects. */
  hitsOutsideSpeech: number[] | null;
  silences: Range[];
  /** Only with a transcript: sound without words. */
  soundWithoutSpeech: Range[] | null;
  spectrogram: string;
}

export async function listen(path: string, out: string, transcript?: Transcript): Promise<Listening> {
  const { duration } = await probe(path);
  const env = await loudnessEnvelope(path);
  const speech = transcript?.words.filter((w) => w.type === "word").map((w) => ({ start: w.start, end: w.end }));
  mkdirSync(dirname(out), { recursive: true });
  // Music shows as horizontal harmonic lines, hits as vertical strokes, silences as gaps.
  await execOk("ffmpeg", ["-y", "-v", "error", "-i", path, "-lavfi", "showspectrumpic=s=1600x360:legend=1:scale=log:fscale=log:stop=12000", out]);
  const hits = detectHits(env);
  return {
    duration,
    loudnessPerSecond: perSecond(env),
    hits,
    hitsOutsideSpeech: speech ? hits.filter((t) => !speech.some((s) => t >= s.start - 0.05 && t <= s.end)) : null,
    silences: await detectSilences(path, -45, 0.2),
    soundWithoutSpeech: speech ? soundWithoutSpeech(env, speech) : null,
    spectrogram: out,
  };
}

export const listenDefaultOut = (video: string) => join(dirname(video), "listen.png");
