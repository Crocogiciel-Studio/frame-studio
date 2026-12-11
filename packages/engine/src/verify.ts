import { exec } from "./exec.js";
import { detectSilences, probe } from "./ffmpeg.js";
import type { Check, Range, Report, Transcript } from "./schema.js";

export interface VerifyOptions {
  /** Expected frame size, e.g. 1080x1920 for a reel. */
  size?: { width: number; height: number };
  /** Words that must still be audible (sentence endings, names). Needs `transcript`. */
  sentinels?: string[];
  /** A fresh transcript of the render, for word-level checks. */
  transcript?: Transcript;
  /** Longest pause tolerated inside the speech, in seconds. */
  maxPause?: number;
  /** Integrated loudness target in LUFS, checked to ±1. */
  loudness?: number;
  /**
   * Spans that are not speech: silent by design (a mute hook or payoff) or a
   * finished clip (jingle). Skipped by the dead-air, repeat and sentinel checks.
   */
  muteZones?: Range[];
  /** Series inserts the edit must contain, and the sources it was cut from. */
  inserts?: { required: { label: string; path: string }[]; sources: string[] };
}

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^\p{L}\p{N}]/gu, "");

/** Finds a run of `n` words said twice in a row: the signature of a kept retake. */
export function findRepeats(transcript: Transcript, n = 5): string[] {
  const words = transcript.words.filter((w) => w.type === "word").map((w) => norm(w.text));
  const hits: string[] = [];
  for (let i = 0; i + 2 * n <= words.length; i++) {
    for (let gap = 0; gap <= 8 && i + n + gap + n <= words.length; gap++) {
      const a = words.slice(i, i + n).join(" ");
      const b = words.slice(i + n + gap, i + n + gap + n).join(" ");
      if (a === b && !hits.includes(a)) hits.push(a);
    }
  }
  return hits;
}

async function firstFrameLuma(path: string): Promise<number | null> {
  const r = await exec("ffmpeg", ["-v", "error", "-i", path, "-frames:v", "1", "-vf", "signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=-", "-f", "null", "-"]);
  const m = r.stdout.match(/YAVG=([\d.]+)/);
  return m ? Number(m[1]) : null;
}

async function integratedLoudness(path: string): Promise<number | null> {
  const r = await exec("ffmpeg", ["-hide_banner", "-nostats", "-i", path, "-af", "ebur128", "-f", "null", "-"]);
  const m = [...r.stderr.matchAll(/I:\s+(-?[\d.]+) LUFS/g)].at(-1);
  return m ? Number(m[1]) : null;
}

/** Returns the cropdetect box when the picture has black edges, null when it fills the frame. */
async function blackBars(path: string): Promise<string | null> {
  const r = await exec("ffmpeg", ["-hide_banner", "-i", path, "-vf", "fps=2,cropdetect=limit=24:round=2:reset=0", "-frames:v", "40", "-f", "null", "-"]);
  const crop = [...r.stderr.matchAll(/crop=(\d+):(\d+):(\d+):(\d+)/g)].at(-1);
  const size = r.stderr.match(/Stream #0:\d.*Video:.* (\d{2,5})x(\d{2,5})/);
  if (!crop || !size) return null;
  const [w, h] = [Number(size[1]), Number(size[2])];
  const [cw, ch] = [Number(crop[1]), Number(crop[2])];
  return cw >= w - 8 && ch >= h - 8 ? null : `${cw}x${ch} sur ${w}x${h}`;
}

/**
 * A <!DOCTYPE> on a sub-composition makes it vanish from the render, silently.
 * The root `index.html` is the exception: HyperFrames lint requires it there.
 */
export function compositionIssues(files: { path: string; head: string }[]): string[] {
  return files
    .filter((f) => !/(^|\/)index\.html$/.test(f.path) && f.head.trimStart().toLowerCase().startsWith("<!doctype"))
    .map((f) => f.path);
}

export async function verify(path: string, opts: VerifyOptions = {}): Promise<Report> {
  const info = await probe(path);
  const checks: Check[] = [];
  const add = (id: string, ok: boolean, detail: string) => checks.push({ id, ok, detail });

  add("streams", info.hasVideo && info.hasAudio, `vidéo ${info.hasVideo ? "oui" : "non"}, audio ${info.hasAudio ? "oui" : "non"}`);
  // A video stream that starts after 0 shows black in a player parked at t=0.
  add("start-pts", info.videoStartPts === 0, `start_pts vidéo = ${info.videoStartPts}`);

  const luma = await firstFrameLuma(path);
  add("first-frame", luma !== null && luma > 20, `luminance moyenne du premier frame = ${luma ?? "?"}`);

  const bars = await blackBars(path);
  add("black-bars", bars === null, bars === null ? "aucune bande noire" : `image utile ${bars}`);

  if (opts.size) {
    const ok = info.width === opts.size.width && info.height === opts.size.height;
    add("size", ok, `${info.width}x${info.height}, attendu ${opts.size.width}x${opts.size.height}`);
  }

  if (info.hasAudio) {
    const maxPause = opts.maxPause ?? 0.6;
    const silences = await detectSilences(path, -36, maxPause);
    // Pauses touching the very start or end are the outro hold, not dead air.
    const muted = (s: Range) => (opts.muteZones ?? []).some((z) => s.start >= z.start - 0.3 && s.end <= z.end + 0.3);
    const inner = silences.filter((s) => s.start > 0.3 && s.end < info.duration - 0.3 && !muted(s));
    add(
      "dead-air",
      inner.length === 0,
      inner.length === 0 ? `aucun silence > ${maxPause}s` : inner.map((s) => `${s.start.toFixed(2)}–${s.end.toFixed(2)}s`).join(", "),
    );
  }

  if (opts.inserts) {
    const missing = opts.inserts.required.filter((r) => !opts.inserts!.sources.includes(r.path));
    add(
      "series",
      missing.length === 0,
      missing.length === 0 ? `${opts.inserts.required.length} insert(s) de la série présents` : `absents du montage : ${missing.map((m) => m.label).join(", ")}`,
    );
  }

  if (opts.transcript) {
    // A jingle's lyrics are not the speaker's words: a chorus would read as a retake.
    const zones = opts.muteZones ?? [];
    const speech = { ...opts.transcript, words: opts.transcript.words.filter((w) => !zones.some((z) => w.start >= z.start - 0.05 && w.end <= z.end + 0.05)) };
    const repeats = findRepeats(speech);
    add("repeats", repeats.length === 0, repeats.length === 0 ? "aucune phrase répétée" : repeats.map((r) => `« ${r} »`).join(", "));
    if (opts.sentinels?.length) {
      const said = new Set(speech.words.filter((w) => w.type === "word").map((w) => norm(w.text)));
      const missing = opts.sentinels.filter((s) => !said.has(norm(s)));
      add("sentinels", missing.length === 0, missing.length === 0 ? `${opts.sentinels.length} mots sentinelles présents` : `manquants : ${missing.join(", ")}`);
    }
  }

  if (opts.loudness !== undefined) {
    const lufs = await integratedLoudness(path);
    add("loudness", lufs !== null && Math.abs(lufs - opts.loudness) <= 1, `${lufs ?? "?"} LUFS, cible ${opts.loudness}`);
  }

  return { file: path, ok: checks.every((c) => c.ok), checks };
}
