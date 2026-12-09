import { execOk, exec } from "./exec.js";
import type { Range } from "./schema.js";

export interface MediaInfo {
  duration: number;
  width: number | null;
  height: number | null;
  fps: number | null;
  hasAudio: boolean;
  hasVideo: boolean;
  videoStartPts: number;
}

export async function probe(path: string): Promise<MediaInfo> {
  const r = await execOk("ffprobe", [
    "-v", "error",
    "-show_entries", "format=duration:stream=codec_type,width,height,avg_frame_rate,start_pts",
    "-of", "json",
    path,
  ]);
  const data = JSON.parse(r.stdout) as {
    format?: { duration?: string };
    streams?: { codec_type: string; width?: number; height?: number; avg_frame_rate?: string; start_pts?: number }[];
  };
  const streams = data.streams ?? [];
  const video = streams.find((s) => s.codec_type === "video");
  const [num, den] = (video?.avg_frame_rate ?? "0/1").split("/").map(Number);
  return {
    duration: Number(data.format?.duration ?? 0),
    width: video?.width ?? null,
    height: video?.height ?? null,
    fps: num && den ? num / den : null,
    hasAudio: streams.some((s) => s.codec_type === "audio"),
    hasVideo: Boolean(video),
    videoStartPts: video?.start_pts ?? 0,
  };
}

/** Parses ffmpeg `silencedetect` stderr into closed ranges. */
export function parseSilences(log: string): Range[] {
  const ranges: Range[] = [];
  let open: number | null = null;
  for (const line of log.split(/\r?\n/)) {
    const s = line.match(/silence_start:\s*(-?[\d.]+)/);
    if (s) open = Math.max(0, Number(s[1]));
    const e = line.match(/silence_end:\s*(-?[\d.]+)/);
    if (e && open !== null) {
      const end = Number(e[1]);
      if (end > open) ranges.push({ start: open, end });
      open = null;
    }
  }
  return ranges;
}

export async function detectSilences(path: string, db = -36, minDur = 0.25): Promise<Range[]> {
  const r = await exec("ffmpeg", ["-hide_banner", "-nostats", "-i", path, "-af", `silencedetect=n=${db}dB:d=${minDur}`, "-f", "null", "-"]);
  if (r.code !== 0) throw new Error(`silencedetect failed on ${path}: ${r.stderr.slice(-400)}`);
  return parseSilences(r.stderr);
}

export async function extractWav(input: string, output: string): Promise<void> {
  await execOk("ffmpeg", ["-y", "-v", "error", "-i", input, "-vn", "-ac", "1", "-ar", "16000", "-c:a", "pcm_s16le", output]);
}
