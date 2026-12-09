import { exec, execOk } from "./exec.js";
import { probe } from "./ffmpeg.js";

const TARGET_I = -14;
const TARGET_TP = -1;
const TARGET_LRA = 11;

// loudnorm computes at 192 kHz; letting ffmpeg drop back to 48 kHz after it
// recreates inter-sample peaks (measured +0.2 dBTP on a -1 dBTP master). So we
// resample ourselves, then limit: nothing after the limiter can raise peaks.
const TAIL = "aresample=48000,alimiter=level_in=1:level_out=1:limit=0.85:attack=5:release=60:level=disabled";

interface LoudnormStats {
  input_i: string;
  input_tp: string;
  input_lra: string;
  input_thresh: string;
  target_offset: string;
}

async function measure(path: string): Promise<LoudnormStats> {
  const r = await exec("ffmpeg", ["-hide_banner", "-nostats", "-i", path, "-af", `loudnorm=I=${TARGET_I}:TP=${TARGET_TP}:LRA=${TARGET_LRA}:print_format=json`, "-f", "null", "-"]);
  const json = r.stderr.slice(r.stderr.lastIndexOf("{"), r.stderr.lastIndexOf("}") + 1);
  return JSON.parse(json) as LoudnormStats;
}

/** Normalises to -14 LUFS / -1 dBTP for social feeds; the image is copied, never re-encoded. */
export async function master(src: string, dst: string): Promise<{ before: number; after: number; truePeak: number }> {
  const m = await measure(src);
  // A concat can leave the video stream starting after 0, which plays as a black
  // first frame. The setts bitstream filter re-zeroes it without re-encoding.
  const { videoStartPts } = await probe(src);
  const realign = videoStartPts > 0 ? ["-bsf:v", `setts=ts=TS-${videoStartPts}`] : [];
  const loudnorm =
    `loudnorm=I=${TARGET_I}:TP=${TARGET_TP}:LRA=${TARGET_LRA}` +
    `:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}` +
    `:measured_thresh=${m.input_thresh}:offset=${m.target_offset},${TAIL}`;
  await execOk("ffmpeg", ["-y", "-v", "error", "-i", src, "-af", loudnorm, "-c:v", "copy", ...realign, "-c:a", "aac", "-b:a", "256k", "-ar", "48000", "-movflags", "+faststart", dst]);
  const v = await measure(dst);
  return { before: Number(m.input_i), after: Number(v.input_i), truePeak: Number(v.input_tp) };
}
