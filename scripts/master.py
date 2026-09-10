#!/usr/bin/env python3
"""
Publication audio master (requested on set on Aug 17: "we have to make sure the
audio level is good for publishing").

Normalizes a render to the platform standards (Instagram / TikTok / YouTube):
-14 LUFS integrated, true peak -1 dBTP, via loudnorm in two passes (measure,
then apply the measured values). The video is copied as-is, only the audio is
re-encoded — so it's fast and lossless for the image.

A raw mix comes out around -23 LUFS: sent as is, it sounds half as loud as
everything around it in the feed.

Usage:
    python3 scripts/master.py video-projects/<slug>/renders/reel-v19.mp4
    python3 scripts/master.py --project <slug>        # latest non-master render
    python3 scripts/master.py <src> <dst>
"""
import argparse, glob, json, os, re, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PROJECTS = os.path.join(ROOT, "video-projects")
MASTER_RE = re.compile(r"-master\.(mp4|mov|webm)$", re.I)
TARGET_I, TARGET_TP, TARGET_LRA = -14.0, -1.0, 11.0

# Chain tail, added on Aug 26 while mastering the naali spot.
#
# loudnorm works and OUTPUTS at 192 kHz. Without explicit resampling, ffmpeg
# drops back to 48 kHz just before the encoder — so AFTER the loudnorm compute —
# and that drop recreates inter-sample peaks. Measured on this spot: -1.0 dBTP
# announced by loudnorm, +0.2 dBTP in the shipped file. The source (speech at
# -26 LUFS, peak -11 dBTP) needs +12 dB of gain, which amplifies the phenomenon
# by the same amount.
#
# So we resample to 48 kHz OURSELVES, then limit. The limiter is thus the last
# link: nothing behind it can raise the peaks anymore. It only bites if loudnorm
# overshoots, and the integrated only moves by ~0.1 LU.
TAIL = ("aresample=48000,"
        "alimiter=level_in=1:level_out=1:limit=0.85:attack=5:release=60:level=disabled")


def measure(path):
    out = subprocess.run(["ffmpeg", "-v", "info", "-i", path, "-af",
                          f"loudnorm=I={TARGET_I}:TP={TARGET_TP}:LRA={TARGET_LRA}:print_format=json",
                          "-f", "null", "-"], capture_output=True, text=True).stderr
    return json.loads(out[out.rindex("{"):out.rindex("}") + 1])


def newest_source(proj_dir):
    """The latest render that is not already a master."""
    files = [f for f in glob.glob(os.path.join(proj_dir, "renders", "*.mp4"))
             if not MASTER_RE.search(f)]
    return max(files, key=os.path.getmtime) if files else None


def main():
    ap = argparse.ArgumentParser(add_help=True)
    ap.add_argument("src", nargs="?", help="render to master")
    ap.add_argument("dst", nargs="?", help="output (default: <src>-master.mp4)")
    ap.add_argument("--project", help="project slug (takes the latest non-master render)")
    args = ap.parse_args()

    if args.project:
        proj_dir = os.path.join(PROJECTS, args.project)
        if not os.path.isdir(proj_dir):
            sys.exit(f"unknown project: {args.project}")
        src = newest_source(proj_dir)
        if not src:
            sys.exit(f"no render to master in {args.project}")
    elif args.src:
        src = os.path.abspath(args.src)
        if not os.path.isfile(src):
            sys.exit(f"file not found: {src}")
    else:
        ap.error("give a render path or --project <slug>")

    dst = os.path.abspath(args.dst) if args.dst else re.sub(r"\.mp4$", "-master.mp4", src)
    if MASTER_RE.search(src):
        print(f"! {os.path.basename(src)} is already a master — re-mastering it anyway")

    print(f"source: {os.path.relpath(src, ROOT)}")
    m = measure(src)
    print(f"before: {m['input_i']} LUFS · true peak {m['input_tp']} dBTP · LRA {m['input_lra']}")

    # The video stream of a file assembled by the concat demuxer doesn't always
    # start at zero: on 007 it starts at 164 (10.7 ms), the audio at 0. A player
    # parked at t=0 then has no frame to show and displays BLACK — that's "the
    # video starts on a black screen", and it was already true on the previous
    # master. No standard remux fixes it (`-avoid_negative_ts`, `-muxdelay 0`,
    # `-copyts`: tried, measured, no effect or worse). The `setts` bitstream
    # filter rewrites the timestamps without re-encoding.
    offset_pts = int(subprocess.run(
        ["ffprobe", "-v", "error", "-select_streams", "v:0",
         "-show_entries", "stream=start_pts", "-of", "csv=p=0", src],
        capture_output=True, text=True).stdout.strip().rstrip(",") or 0)
    realign = ["-bsf:v", f"setts=ts=TS-{offset_pts}"] if offset_pts > 0 else []
    if offset_pts:
        print(f"realign: the video stream started at {offset_pts} — brought back to zero")

    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", src, "-af",
                    (f"loudnorm=I={TARGET_I}:TP={TARGET_TP}:LRA={TARGET_LRA}"
                     f":measured_I={m['input_i']}:measured_TP={m['input_tp']}"
                     f":measured_LRA={m['input_lra']}:measured_thresh={m['input_thresh']}"
                     f":offset={m['target_offset']},{TAIL}"),
                    "-c:v", "copy", *realign, "-c:a", "aac", "-b:a", "256k",
                    "-ar", "48000", "-movflags", "+faststart", dst], check=True)

    v = measure(dst)
    i, tp = float(v["input_i"]), float(v["input_tp"])
    print(f"after : {v['input_i']} LUFS · true peak {v['input_tp']} dBTP → {os.path.relpath(dst, ROOT)}")
    ok = abs(i - TARGET_I) <= 1.5 and tp <= -0.8
    print("MASTER OK" if ok else f"FAIL: target {TARGET_I} LUFS / {TARGET_TP} dBTP not reached")
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    main()
