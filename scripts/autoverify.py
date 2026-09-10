#!/usr/bin/env python3
"""
Auto-verification of a render (requested on set on Aug 17: "most of the things I
tell you, you could have caught yourself by watching or listening to the
video").

Lives in scripts/ and not in the project: the recipe used to say "copy this
file into each project and adapt its sentinel words", and the result was that
only one project in four could be verified — the other copies didn't exist, and
the ones that would have existed would have drifted. One file, the configuration
in the project's meta.json.

PASS 1 — audio: re-transcribes the render (whisper) and checks
  - that every sentinel word is present (sentence-ending words, the first to
    drop when a cut is too short)
  - that no sentence repeats (multiple takes left in the edit)
  - that speech ends near the end of the video (no dead tail)
PASS 2 — image: samples frames and checks that the top zone (illustrations) is
  never visually empty (drifting). Verticals only, unless told otherwise.
PASS 3 — level: -14 LUFS integrated, true peak <= -1 dBTP. Blocking on a master,
  informational on a draft (a draft is not meant to be at level).

Usage:
    python3 scripts/autoverify.py video-projects/<slug>/renders/reel-v19.mp4
    python3 scripts/autoverify.py --project <slug>          # latest render
    python3 scripts/autoverify.py --project <slug> --master # latest master

Configuration, in the project's meta.json (everything optional):
    "language": "fr",
    "verify": {
      "sentinels": ["result", "CapCut"],     # otherwise derived from the transcript
      "forbiddenRepeats": ["if you want to do"],
      "forbiddenWords": ["Thursday", "27"],   # evergreen creatives: no date
      "topZone": true,                        # false to skip pass 2
      "tailMax": 1.6                          # tolerated tail seconds
    }
"""
import argparse, glob, json, os, re, subprocess, sys, tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MODELS = os.path.join(ROOT, "models")
PROJECTS = os.path.join(ROOT, "video-projects")
MASTER_RE = re.compile(r"-master\.(mp4|mov|webm)$", re.I)


def sh(args, **kw):
    return subprocess.run(args, capture_output=True, text=True, **kw)


def newest_render(proj_dir, master_only=False):
    files = glob.glob(os.path.join(proj_dir, "renders", "*.mp4"))
    files += glob.glob(os.path.join(proj_dir, "renders", "final", "*.mp4"))
    if master_only:
        files = [f for f in files if MASTER_RE.search(f)]
    if not files:
        return None
    return max(files, key=os.path.getmtime)


def load_meta(proj_dir):
    try:
        with open(os.path.join(proj_dir, "meta.json"), encoding="utf-8") as fh:
            return json.load(fh)
    except Exception:
        return {}


VERSION_SUFFIX = re.compile(r"--?(v\d+|master|draft|final)$", re.I)


def deliverable_stem(render):
    """"01-monteur--v01.mp4" -> "01-monteur". Same rule as the dashboard
    (editing-os/lib/deliverables.mjs): a project is a shoot, not a video, and
    each deliverable has its own transcript."""
    stem = os.path.splitext(os.path.basename(render))[0]
    prev = None
    while prev != stem:
        prev, stem = stem, VERSION_SUFFIX.sub("", stem)
    return stem


def derive_sentinels(proj_dir, cap=20, render=None):
    """
    Absent a hand-written list, the sentinel words are derived from the
    transcript: the last word of each sentence is the one a too-short cut takes
    first. That's what makes the tool usable on a fresh project with no config.

    On a project with SEVERAL deliverables (six ads from one shoot), there isn't
    one edit transcript but six, one per deliverable, and a shared sentinel set
    cannot exist — the six don't say the same thing. So we look first for
    "assets/<deliverable>.json".
    """
    # Only the EDIT transcript. A rush transcript (raw.json) contains the
    # sentences cut on purpose and the abandoned takes: deriving sentinel words
    # from it would fail the verification on deliberately removed content. If
    # the project only has its rush, we say so and leave the list to meta.json
    # rather than making it up.
    assets = os.path.join(proj_dir, "assets")
    preferred = ["transcript.json", "edit.json", "edited.json", "clean.json"]
    if render:
        preferred.insert(0, deliverable_stem(render) + ".json")
    found = sorted(os.path.basename(f) for f in glob.glob(os.path.join(assets, "*.json")))
    order = [n for n in preferred if n in found]
    order += [n for n in found
              if n not in preferred and re.search(r"(edit|clean|monta)", n, re.I)]
    for name in order:
        p = os.path.join(assets, name)
        if not os.path.isfile(p):
            continue
        try:
            with open(p, encoding="utf-8") as fh:
                data = json.load(fh)
        except Exception:
            continue
        words = [w for w in data.get("words", []) if w.get("type", "word") == "word"]
        if not words:
            continue
        # A segment-ending word is either strong punctuation, or a silence that
        # follows — and in a whisper transcript the silence is the more
        # reliable of the two signals. Those are the words a too-short cut takes
        # first, so the ones to find again in the render.
        def clean(t):
            return re.sub(r"[^\wÀ-ÿ'-]", "", str(t or "").strip())

        out = []
        for i, w in enumerate(words):
            t = clean(w.get("text"))
            if len(t) <= 4:
                continue
            ends_sentence = bool(re.search(r"[.!?]$", str(w.get("text", "")).strip()))
            gap_after = False
            try:
                if i + 1 < len(words):
                    gap_after = float(words[i + 1]["start"]) - float(w["end"]) > 0.35
                else:
                    gap_after = True
            except (KeyError, TypeError, ValueError):
                pass
            if ends_sentence or gap_after:
                out.append(t)
        seen, uniq = set(), []
        for w in out:
            k = w.lower()
            if k in seen:
                continue
            seen.add(k)
            uniq.append(w)
        if uniq:
            return uniq[:cap], f"derived from the transcript ({name})"
    return [], "no edit transcript (a rush doesn't count) — list them in meta.json \"verify.sentinels\""


def has_audio(path):
    """
    A graphics demo has no sound track. Without this test, the audio extraction
    fails and the script breaks with a traceback — when the right answer is
    "these passes don't apply".
    """
    out = sh(["ffprobe", "-v", "error", "-select_streams", "a",
              "-show_entries", "stream=index", "-of", "csv=p=0", path]).stdout.strip()
    return bool(out)


def probe_dims(path):
    out = sh(["ffprobe", "-v", "error", "-select_streams", "v:0",
              "-show_entries", "stream=width,height", "-of", "csv=p=0:s=x", path]).stdout.strip()
    try:
        w, h = out.split("x")[:2]
        return int(w), int(h)
    except Exception:
        return 0, 0


def main():
    ap = argparse.ArgumentParser(add_help=True)
    ap.add_argument("video", nargs="?", help="render path")
    ap.add_argument("--project", help="project slug (takes the latest render)")
    ap.add_argument("--master", action="store_true", help="with --project: latest master")
    ap.add_argument("--language", help="re-transcription language (default: meta.json or fr)")
    args = ap.parse_args()

    if args.project:
        proj_dir = os.path.join(PROJECTS, args.project)
        if not os.path.isdir(proj_dir):
            sys.exit(f"unknown project: {args.project}")
        video = newest_render(proj_dir, args.master)
        if not video:
            sys.exit(f"no {'master ' if args.master else ''}render in {args.project}")
    elif args.video:
        video = os.path.abspath(args.video)
        if not os.path.isfile(video):
            sys.exit(f"file not found: {video}")
        proj_dir = video
        while proj_dir != "/" and os.path.dirname(proj_dir) != PROJECTS:
            proj_dir = os.path.dirname(proj_dir)
        if not os.path.isdir(proj_dir):
            proj_dir = os.path.dirname(os.path.dirname(video))
    else:
        ap.error("give a render path or --project <slug>")

    meta = load_meta(proj_dir)
    cfg = meta.get("verify", {}) or {}
    lang = args.language or cfg.get("language") or meta.get("language") or "fr"
    tail_max = float(cfg.get("tailMax", 1.6))
    is_master = bool(MASTER_RE.search(video))

    print(f"project : {os.path.basename(proj_dir)}")
    print(f"render  : {os.path.relpath(video, ROOT)}{'  (master)' if is_master else '  (draft)'}\n")

    fails, oks, warns = [], [], []

    dur = float(sh(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                    "-of", "csv=p=0", video]).stdout.strip() or 0)
    width, height = probe_dims(video)

    audio = has_audio(video)
    if not audio:
        warns.append("no audio track: speech and level passes not applicable")

    # ---------------------------------------------------------------- PASS 1
    wav = tempfile.mktemp(suffix=".wav")
    out = ""
    if audio:
        subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", video, "-vn", "-ac", "1",
                        "-ar", "16000", "-c:a", "pcm_s16le", wav], check=True)
        model = os.path.join(MODELS, "ggml-large-v3-turbo.bin")
        vad = os.path.join(MODELS, "ggml-silero-v5.1.2.bin")
        whisper = ["whisper-cli", "-m", model, "-f", wav, "-l", lang, "-np"]
        if os.path.isfile(vad):
            whisper += ["--vad", "-vm", vad]
        out = sh(whisper).stdout
        os.unlink(wav)
    text = " ".join(re.sub(r"\[.*?\]", "", l).strip() for l in out.splitlines() if l.strip())
    norm = text.lower()
    if audio:
        print("— render transcript —\n" + text.strip()[:600] + "\n")

    sentinels = cfg.get("sentinels") if audio else []
    origin = "meta.json"
    if audio and not sentinels:
        sentinels, origin = derive_sentinels(proj_dir, render=video)
    if sentinels:
        print(f"— {len(sentinels)} sentinel words ({origin}) —\n")
        for s in sentinels:
            alts = [s.lower()] + (["cloud", "claude"] if s.lower() in ("claude", "cloud") else [])
            if any(a in norm for a in alts):
                oks.append(f"word present: {s}")
            else:
                fails.append(f"WORD MISSING or clipped: \"{s}\"")
    elif audio:
        warns.append("sentinel-words pass skipped: " + origin)

    # Evergreen creatives: no date mention must survive the cut. This is the
    # pass that caught the "le jeu[di]" and "à 12h30" residues (Aug 28).
    forbidden = cfg.get("forbiddenWords", []) if audio else []
    if forbidden:
        print(f"— {len(forbidden)} forbidden words (meta.json) —\n")
        for w in forbidden:
            if re.search(r"\b" + re.escape(w.lower()) + r"\b", norm):
                fails.append(f"FORBIDDEN WORD PRESENT: \"{w}\" — the creative is not undated")
        if not any("FORBIDDEN WORD" in f for f in fails):
            oks.append(f"none of the {len(forbidden)} forbidden (date) words is spoken")

    for ph in (cfg.get("forbiddenRepeats", []) if audio else []):
        n = norm.count(ph.lower())
        if n > 1:
            fails.append(f"REPETITION: \"{ph}\" appears {n} times (keep the last take)")
        else:
            oks.append(f"no repetition: \"{ph}\"")

    stamps = list(re.finditer(r"\[(\d\d):(\d\d):(\d\d)\.(\d{3}) --> (\d\d):(\d\d):(\d\d)\.(\d{3})\]", out))
    if stamps:
        g = stamps[-1].groups()
        last_end = int(g[4]) * 3600 + int(g[5]) * 60 + int(g[6]) + int(g[7]) / 1000
        tail = dur - last_end
        if tail > tail_max:
            fails.append(f"DEAD TAIL: {tail:.1f}s after speech ends ({last_end:.1f}s / {dur:.1f}s)")
        else:
            oks.append(f"clean ending: speech at {last_end:.1f}s, video at {dur:.1f}s")

    # ---------------------------------------------------------------- PASS 2
    # The top zone only makes sense on a vertical with a card (the face takes
    # the lower third, the top carries the illustrations). On a 16:9 the image
    # is full: the test would have nothing to say.
    top_zone = cfg.get("topZone", height > width)
    if top_zone and dur > 2 and height:
        crop_h = int(cfg.get("topZoneHeight", height * 0.45))
        crop_y = int(cfg.get("topZoneY", height * 0.03))
        probe = []
        for t in range(1, int(dur), 2):
            png = tempfile.mktemp(suffix=".png")
            subprocess.run(["ffmpeg", "-y", "-v", "error", "-ss", str(t), "-i", video,
                            "-frames:v", "1", "-vf",
                            f"crop={width}:{crop_h}:0:{crop_y},scale=54:50,format=gray", png],
                           check=True)
            st = sh(["ffmpeg", "-v", "error", "-i", png, "-vf",
                     "signalstats,metadata=print:file=-", "-f", "null", "-"]).stdout
            lo, hi = re.search(r"YMIN=(\d+)", st), re.search(r"YMAX=(\d+)", st)
            if lo and hi:
                probe.append((t, int(hi.group(1)) - int(lo.group(1))))
            os.unlink(png)
        empty = [t for t, spread in probe if spread < int(cfg.get("minSpread", 26))]
        if empty:
            fails.append(f"TOP ZONE nearly empty (drifting) at seconds: {empty}")
        elif probe:
            oks.append(f"top zone alive across {len(probe)} samples")
    elif not top_zone:
        oks.append("top zone: not applicable (horizontal format)")

    # ---------------------------------------------------------------- PASS 3
    ln = sh(["ffmpeg", "-v", "info", "-i", video, "-af",
             "loudnorm=I=-14:TP=-1:LRA=11:print_format=json", "-f", "null", "-"]).stderr if audio else ""
    try:
        lj = json.loads(ln[ln.rindex("{"):ln.rindex("}") + 1])
        li, ltp = float(lj["input_i"]), float(lj["input_tp"])
        if abs(li - (-14.0)) <= 1.5 and ltp <= -0.8:
            oks.append(f"publishable level: {li:.1f} LUFS, true peak {ltp:.1f} dBTP")
        else:
            msg = (f"{li:.1f} LUFS (target -14 ±1.5), true peak {ltp:.1f} dBTP (max -1) "
                   f"— run scripts/master.py")
            # A draft is not meant to be at level: that would be a false
            # failure. On a master, it's blocking: it's the published file.
            (fails if is_master else warns).append(("AUDIO LEVEL not publishable: " if is_master
                                                    else "level not mastered: ") + msg)
    except ValueError:
        if audio:
            warns.append("audio level: loudnorm measurement unreadable")

    print("— REPORT —")
    for o in oks:
        print("  ✓", o)
    for w in warns:
        print("  !", w)
    for f in fails:
        print("  ✗", f)
    print(f"\n{'FAIL' if fails else 'PASS'} — {len(fails)} problem(s), "
          f"{len(oks)} checks ok, {len(warns)} warning(s)")
    sys.exit(1 if fails else 0)


if __name__ == "__main__":
    main()
