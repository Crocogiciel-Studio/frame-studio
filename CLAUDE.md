# Frame Studio — Workspace Guide

A modular agent pipeline that turns a raw talking-head recording into a polished,
human-feeling edit. Built on [HyperFrames](https://hyperframes.heygen.com) (HTML-native
video, **not** Remotion).

Everything here is transcript-driven. A word-level transcript is produced once, and every
downstream decision (what to cut, where a motion-graphic beat lands, when b-roll enters)
is timed off those word timestamps. That is why the edits feel hand-made instead of
volume-gated.

## The standard formats (read before PROCESS.md)

**`formats/`** holds the three reel formats standardized on Aug 18 from the 6 published
reels: `01-split-carte` (default), `02-avant-apres`, `03-recreer-viral`. Each spec carries
the canonical geometry, the timecoded structure, where the CTA goes, and a checklist; the
numbers are backed by `formats/MESURES.md`. The clonable skeletons live in
`style-templates/reel-0*` and the **`reel-format`** skill picks the format and then
instantiates the project. A new reel starts with `reel-format`, then follows `PROCESS.md`
as usual.

## The look of a video: style × Brand Kit × format

Three separate things, easy to confuse:

- a **style** (`style-library/NN-slug/`, 12 of them) = a card library with its own layout and
  motion; every color and font lives in its `tokens.css`. A creator can copy one as **my
  style** (`my-styles/<id>/`, base style + versioned token overrides, no card duplicated);
- the **Brand Kit** (`brand-kit.json`, written by the onboarding page `/onboarding.html`)
  = the creator's colors, fonts, logos per format;
- a **format** (`formats/`) = the reel's geometry.

Each style has a `brand-map.json` saying which of ITS tokens play which brand role
(primary/secondary/accent/background/text, heading/body/mono fonts); `editing-os/lib/looks.mjs`
turns style + brand into a `:root` override (plus rgba tints, `r, g, b` triplets and hex
literals derived from the same colors). Library previews run the real cards through the server
with that override (`?style=<id>&brand=1`, toggle "Your brand / Original"). A project **pins**
its look in `meta.json.look` and a frozen `look.css` (`node scripts/apply-look.mjs <slug>`, or
the **Look** panel on the project page): editing a style or the Brand Kit later never changes a
delivered video silently, the panel flags "re-apply" instead. A new style needs a
`brand-map.json`, otherwise it keeps its own palette.

## The reference process

**`PROCESS.md` is the complete recipe for a reel** (validated on Aug 17 across 17
versions): prep, speech edit (transcript then decibel), art direction (`design-beats`),
composition, verification (autoverify + master -14 LUFS), review loop. Read it before
starting any new short video.

## The pipeline

Five agents, each a self-contained skill under `.claude/skills/`, run in order:

| # | Agent | Skill | What it does |
| --- | --- | --- | --- |
| 1 | **Snip** | `cut-silences` | Trims pauses and dead air off the word timestamps |
| 2 | **Redo** | `cut-mistakes` | Removes stutters, false starts, repeats, and retakes |
| 2.5 | **Vera** | `verify-cuts` | Re-transcribes the render and proves every cut landed |
| 3 | **Mo** | `motion-graphics` | Adds tiered motion-graphic cards from the style library |
| 4 | **Scout** | `insert-broll` | Adds cutaways, screenshots, logos, and stock footage |

Agents 1, 2, and 4 are **review-gated**: they propose every change with context and a
reason, you approve, and only then does anything get rendered.

**Stage 4 of `cut-mistakes` is the part people miss.** After the first verified render it
re-transcribes and reads the whole fresh transcript editorially, piecing together the best
take of every re-recorded sentence. The mechanical detector alone catches a small fraction
of real retakes. If you re-record lines while shooting, this is the step that saves you.

**`verify-cuts` is the trust step.** It never edits video. It re-transcribes the rendered
file and makes at least three full passes (silence sweep, cuts sweep, ledger sweep). PASS
is the precondition for motion graphics and b-roll. Failures route back to agents 1 and 2.

## Frame Studio dashboard

```bash
pnpm run os          # http://localhost:4200
```

A live view of the workspace with the filesystem as the only source of truth. No database,
no build step, Node builtins only. It scans `video-projects/`, `style-library/`,
`asset-library/`, and git state, and caches one snapshot for 60 seconds.

Views: Mission Control (project grid showing each project's latest-render thumbnail and a
plain-English state — to start / editing / ready for review / needs re-render / delivered —
plus a vertical/horizontal format filter; the 9-stage rail lives on the project page, not
here), Project Detail (the latest render on top, with **Make changes** leading straight to
the frame-by-frame review — the review has no menu entry, you enter it through the
project), **Studio** (an 8-bit office where the five agents sit at desks and light up when
their stage has recent activity), Libraries, and Activity.

**A project is a shoot, not a video.** One rush yields four or five different ads; one
YouTube long yields several vertical cuts. The dashboard groups renders into
**deliverables** (`editing-os/lib/deliverables.mjs`): the render's base name once version
suffixes (`-v3`, `-master`, `-draft`, timestamps) are stripped, with `compositions/<name>.html`
taking precedence when it exists. Renders target their own composition
(`-c compositions/<id>.html` → `renders/<id>-draft.mp4`), and the prune rule keeps the 3
most recent **per deliverable** — keeping "the 3 most recent renders of the project" would
throw away finished ads.

Compositions are served **bare** by `/workspace/` — the hub does not inject the HyperFrames
runtime. It did briefly, for a homegrown editor since replaced by the Studio, and that froze the
style-library previews: the runtime takes ownership of the timeline and pauses it, while those
thumbnails play it themselves. The Studio brings its own runtime when one is needed.

**`#/edit/<slug>` embeds the HyperFrames Studio** (`editing-os/lib/studio.mjs`) rather than a
homegrown editor: the Studio already has per-property keyframes, razor, snapping, a WebAudio mixer
with server-side waveforms, lint and export, and it writes to source through a transactional API
that snapshots into `.hyperframes/backup` first. Lifecycle constraints, all measured: it is
detached (survives the hub, so it cannot live in `jobs.mjs`), it exposes no CORS headers (all
dialogue goes through the server) but iframes fine, and it costs 400-600 MB per open project —
hence a cap of 3 with LRU eviction. Discovery scans `GET /__hyperframes_config` over ports
3900-3999, the CLI's own window; session files miss orphans. Opening a Studio rewrites `data-hf-id`
attributes into the source, so the hub snapshots into `.backup/` first. Renders launched from the
Studio bypass the hub's single-render lock and produce timestamped names that miss their
deliverable — render from the project page instead.

The project page carries an **Actions** panel that runs the pipeline from the browser —
lint, draft render, draft+verify, standard render, master+verify — streaming each step's
output into the page. The action list is closed (`editing-os/lib/jobs.mjs`), nothing is
built from the URL, no shell, and only one render runs at a time. Review feedback is
written to `video-projects/<slug>/review/<render>.json` instead of the browser's
localStorage, so any session can read it without copy-paste.

Thumbnails and render dimensions come from ffmpeg/ffprobe, generated on demand and cached
in `editing-os/.cache/` (gitignored, keyed by file mtime). The Renders panel of a project
offers **"Keep only the 3 most recent"**: it moves older renders to the system Trash —
never deleting, always listing them first, and always protecting masters (`-master.mp4`)
and `renders/final/`.

The Studio reads real file mtimes. An agent shows as working for 15 minutes after its
stage writes an artifact, winds down for 2 hours, then goes idle and strolls the office.
For screenshots and demos you can force any state:

```
http://localhost:4200/#/studio?force=silences:working,motion:working
http://localhost:4200/#/studio?fixture=1            # standalone, no server needed
http://localhost:4200/#/studio?fixture=1&lights=off # after-hours mood
```

See `editing-os/README.md` for stage-detection details and known limits.

## Setup

**Prerequisites:** Node 20+, FFmpeg, Chrome, and whisper-cpp. Run `pnpm exec hyperframes doctor`
to check them at once.

```bash
pnpm install
brew install whisper-cpp  # local transcription (no API key)
cp .env.example .env      # optional keys only
pnpm exec hyperframes doctor
pnpm run os                # confirm the dashboard comes up on :4200
```

**No API key is required.** Transcription runs locally via whisper.cpp; the model downloads
itself to `models/` on first use. Every key in `.env` is optional: `ELEVENLABS_API_KEY`
only enables the hosted transcriber fallback, and Pexels / Pixabay / Unsplash only affect
`insert-broll`'s ability to fetch new stock footage from the web.

## Workspace layout

```
.
├── CLAUDE.md, MOTION_PHILOSOPHY.md   ← workspace docs
├── .claude/skills/                   ← the agents (pipeline + hyperframes + gsap)
├── editing-os/                       ← the dashboard (pnpm run os)
├── scripts/                          ← transcribe, validate, preflight
├── style-library/                    ← 8 motion-graphic card styles
├── style-templates/                  ← reusable look templates for new projects
├── asset-library/                    ← b-roll / logo / screenshot database
└── video-projects/<slug>/            ← one self-contained folder per video
```

Each project under `video-projects/<slug>/` is self-contained: `index.html` (root
composition), `compositions/` (sub-comps), `assets/`, `renders/` (gitignored),
`hyperframes.json`, `meta.json`.

**Always run the HyperFrames CLI from inside the project folder** — it resolves `assets/`,
`compositions/`, and `renders/` relative to the current working directory.

### Adding a new video project

1. `mkdir video-projects/<slug>` (kebab-case)
2. `cd video-projects/<slug>`
3. `pnpm exec hyperframes init`, or copy `hyperframes.json` / `meta.json` from
   `style-templates/<look>/` and edit `meta.json`
4. Build the composition, then lint and render from inside this folder

Name folders **date first** (naming convention, Aug 17): `YY-MM-DD-subject-in-kebab`,
e.g. `26-08-17-ai-video-editing`. The date makes them findable; kebab-case stays mandatory
for the CLI and the dashboard.

## MOTION_PHILOSOPHY.md — read before any creative session

`MOTION_PHILOSOPHY.md` is the canonical motion-graphics aesthetic, deconstructed from a
reference spot. Read it in full at the start of any creative session (composition, scene,
storyboard, palette, transitions, kinetic typography, logo reveal). Re-read section 0 (the
11 Laws) and section 4 (pre-flight checklist) every iteration, and run the pre-flight
checklist before calling any motion piece done.

Defaults: ~1.5s average scene length, black canvas with perspective grid and vignette,
chrome-gradient text with halo glow, motion-blurred whip transitions (never hard cuts),
5 or fewer symbolic colors, 4 to 6s outro hold, rule of threes. When a brand brief demands
a different look, keep the *discipline* (one idea per beat, motion in the transitions,
breathing outros, callbacks) and adapt the palette and texture.

## Skills — invoke these first

Always invoke the matching skill before writing or modifying compositions. Skills encode
framework-specific patterns (`window.__timelines` registration, `data-*` attribute
semantics, shader-compatible CSS, relative-timing syntax) that are **not** in generic web
docs. Skipping them produces broken compositions.

| Skill | When to use |
| --- | --- |
| `design-beats` | BEFORE any reel composition: listens to the transcript and proposes a storyboard of advanced animations at roughly one per second (the designer) |
| `hyperframes` | Authoring compositions, captions, TTS, audio-reactive animation, transitions |
| `hyperframes-cli` | CLI: `init`, `add`, `lint`, `preview`, `render`, `transcribe`, `tts`, `doctor` |
| `gsap` | GSAP animation: timelines, easing, stagger, plugins, performance |
| `hyperframes-registry` | Installing catalog blocks via `pnpm exec hyperframes add <name>` |
| `hyperframes-video-beats` | Planning tiered beats (paper takeover vs glass card) |
| `hyperframes-to-ae` | Exporting layered footage with alpha for After Effects |

## Commands

```bash
# Authoring loop (run from inside a project folder)
pnpm exec hyperframes preview                          # Studio + hot reload (port 3002)
pnpm exec hyperframes lint                             # static HTML check — always before rendering
pnpm exec hyperframes compositions                     # list comp IDs + resolved durations
pnpm exec hyperframes render --quality draft    --output renders/draft.mp4
pnpm exec hyperframes render --quality standard --output renders/final.mp4

# From the workspace root
node scripts/transcribe-whisper.mjs <video-or-audio>      # word timestamps → <stem>.json
pnpm run os                                                # the dashboard
pnpm exec hyperframes doctor                                    # env check
```

**Render flags:** `--quality draft|standard|high` (CRF 28/18/15) · `--fps 24|30|60` ·
`--format mp4|mov|webm` · `--gpu` · `--crf <n>` · `--video-bitrate 10M`.

On an M-series Mac, `--workers auto --browser-gpu --gpu` is dramatically faster.

## Render Contract (must-dos and must-not-dos)

1. Root `<div>` needs `id`, `data-composition-id`, `data-start="0"`, `data-width`, `data-height`.
2. Timed visible elements need `class="clip"` — **except** `<video>` and `<audio>` (adding
   `class="clip"` to a `<video>` breaks it).
3. Every timed element needs `data-start`, `data-duration`, `data-track-index`.
4. `data-start` can reference another clip's id: `data-start="intro + 2"`. Same-track clips
   cannot overlap — use different `data-track-index`.
5. `<video>` must be `muted`; audio belongs in a sibling `<audio>` for the mixer. Set
   `data-has-audio="true"` only when the video's own audio feeds the mix.
6. Every composition registers exactly one GSAP timeline, paused, on
   `window.__timelines["<data-composition-id>"]`. The key must match `data-composition-id` exactly.
7. Composition duration = `tl.duration()`. Pad with `tl.set({}, {}, <seconds>)` to extend.
8. Never call `.play()` / `.pause()` or set `.currentTime` on media — the framework owns playback.
9. Never animate `width` / `height` / `top` / `left` on a `<video>` — wrap it in a `<div>`
   and animate the wrapper.
10. Sub-compositions use `<template>` + `data-composition-src`; their timelines auto-link
    to the parent.
11. Determinism: no `Date.now()`, no unseeded `Math.random()`, no render-time network
    fetches. Use seeded PRNGs.

## Authoring loop (with mandatory gates)

1. Read `MOTION_PHILOSOPHY.md` if you haven't this session.
2. Invoke the matching skill before editing.
3. Edit `index.html` or `compositions/<name>.html`.
4. **Gate 0 — transcript-sync validator** (projects with `assets/transcript.json` + beat
   chains): `node scripts/validate-beat-sync.mjs` must exit 0. Every beat carries
   `data-anchor="<verbatim phrase>"`; the validator enforces
   `-0.2s ≤ (wordStart − beatStart) ≤ 1.8s`. Animations enter just before the anchor word,
   never late.
5. `pnpm exec hyperframes lint` — fix errors, triage warnings.
6. **Gate 1 — live Studio preview** before any render, even a draft. Scrub the sub-comps
   and sign off.
7. After sign-off: `render --quality draft`.
8. **Visual verification** — extract one frame per scene at its hero moment and actually
   look at every PNG (face not cropped, transitions land on the intended word, captions
   readable, no overflow). Lint passing is not the same as the design working.
9. Run the `MOTION_PHILOSOPHY.md` pre-flight checklist.
10. **Gate 2 — rendered MP4 preview** on `localhost:8080` (serve with `pnpm dlx serve . -p 8080 -n`,
    **not** Python's `http.server` — it has no Range support, so scrubbing breaks).
11. Final: `render --quality standard`.

"Lint passes" and "the CSS looks correct" are **not** verification. A frame you actually
looked at is.

## Review loop (validated on the montage-ia reel, Aug 17)

Every video project can carry a frame-by-frame review interface (`review.html` at the
project root, template in `video-projects/reel-montage-ia/review.html`): frame-step
navigation, timestamped feedback, "Copy for Claude" export. The cycle is: draft render →
the creator writes their feedback in the interface → they paste the block → surgical
fixes by timecode → new render. Point the video's `src` at the latest render on every
iteration.

## Auto-verification (mandatory before sending a render)

Requested on set on Aug 17: "most of the feedback, you could have caught yourself by
watching or listening to the video." No render is sent to them without passing:

```bash
pnpm run verify --project <slug>            # latest render of the project
pnpm run verify --project <slug> --master   # latest master
pnpm run verify video-projects/<slug>/renders/<render>.mp4
```

The script lives in `scripts/autoverify.py`, **once for the whole workspace** — there is
no per-project copy to maintain anymore (the copies only existed in one project out of
four, so three out of four were unverifiable). Its configuration is optional and fits in
the project's `meta.json`:

```json
"verify": { "sentinels": ["…"], "forbiddenRepeats": ["…"], "topZone": true, "tailMax": 1.6 }
```

With no configuration: the sentinel words are derived from the **edited** transcript
(`assets/transcript.json`, `edit.json`, `clean.json`) — never from a rush, which contains
the sentences cut on purpose — and the "top zone" pass only runs on a vertical format. The
master is produced with `pnpm run master --project <slug>` (`scripts/master.py`).

It re-transcribes the render and checks: sentinel words present (segment endings not
clipped), no repeated sentence (multiple takes), speech ending near the end of the video,
top zone never visually empty. On top of that: segment boundaries are computed from the
REAL `start`/`end` of the transcript's words (never estimated), and groups separated by
less than ~0.3s are merged (fewer cuts = fewer risks). Then a FINAL pass at the audio
level (requested on set, Aug 17): whisper stretches words over pauses, so micro-silences
escape the transcript. `silencedetect` (~-36 dB, min 0.25s) on the edited audio, shave the
middle out of each silence leaving ~0.25s of breathing room, and re-silencedetect on the
render to prove nothing is left. Silence trimming at the audio level takes precedence over
the transcript.
v10 lesson: also verify that the ffmpeg bake uses the SAME EDL as the composition — it was
the bake/composition mismatch that produced all of v10's defects.

## Transcription

Default to **local whisper.cpp** for any transcript. It is offline, free, and needs no
API key. Do **not** use `pnpm exec hyperframes transcribe`, or openai-whisper /
faster-whisper (avoid the 3 GB PyTorch install).

```bash
node scripts/transcribe-whisper.mjs path/to/video.mp4         # → <stem>.json next to input
# options: --output path · --model large-v3-turbo|base.en|<path.bin> · --language en
#          --threads N · --prompt "..." · --keep-audio · --verbose
#          --no-vad · --no-align · --silence-db -30 · --silence-min 0.2
```

Requires `brew install whisper-cpp`. The ggml model (~1.6 GB for `large-v3-turbo`) and the
silero VAD model download automatically to `models/` on first use; `models/` is gitignored.
Roughly 7x realtime on an M4 Pro.

Output schema is identical to ElevenLabs Scribe, so every downstream agent is unchanged:
`{ language_code, text, words: [{ text, start, end, type, speaker_id }], audio_duration_secs }`
where `start` / `end` are seconds and `type` is `"word"` or `"spacing"`.

**Two defaults you should not turn off.** Raw whisper.cpp word timestamps are not usable by
this pipeline, and the script corrects them in two ways:

1. **`--vad` (silero).** Without it whisper smears words across leading silence. On a test
   clip whose speech provably starts at 2.10s, the first word was stamped **0.00s** — a 2.1s
   error that would misplace every downstream cut. With VAD it lands at 2.13s.
2. **`--align`.** whisper stretches words over pauses instead of leaving gaps. On the same
   clip, three real pauses (0.93s / 0.65s / 0.71s) were entirely swallowed by words only
   0.54–1.14s long, so `cut-silences` saw **no inter-word silence at all** — and the
   `clamp-stretched-tokens` pre-pass never fired, because its threshold is >1.2s. The align
   pass runs `silencedetect` on the source, pulls word edges back to real speech, and snaps
   late onsets back to the true attack. After it, first/last word land within **2 ms** of
   ground truth and all three gaps are recovered.

The `clamp-stretched-tokens` pre-pass in `cut-silences` is still mandatory — it catches the
long screen-recording waits the align pass leaves alone.

**Known artifact — doubled words.** `--max-len 1 --split-on-word` occasionally repeats a
word across a segment boundary ("so so", "without without"), which `verify-cuts` PASS 2
then reports as a residual stutter. Before cutting one, re-transcribe that window with
natural segmentation (drop `-ml 1 -sow`) and check whether the doubling is really there —
cutting a hallucinated repeat clips real speech:

```bash
ffmpeg -y -ss <t-2> -t 7 -i clean.mp4 -vn -ac 1 -ar 16000 -c:a pcm_s16le /tmp/w.wav
whisper-cli -m models/ggml-large-v3-turbo.bin -f /tmp/w.wav -l en \
  --vad -vm models/ggml-silero-v5.1.2.bin -np
```

ElevenLabs Scribe remains available as a hosted fallback (better raw word alignment, needs a
key and an upload):

```bash
node scripts/transcribe-elevenlabs.mjs path/to/video.mp4
```

## Asset prep

Re-encode raw recordings to H.264 before referencing them as a `<video src>`:

```bash
ffmpeg -i raw.mov -c:v libx264 -preset medium -crf 20 -c:a aac -b:a 192k \
  -movflags +faststart assets/clip.mp4
```

## Documentation

- Agent index: https://hyperframes.heygen.com/llms.txt
- Catalog block props: `https://hyperframes.heygen.com/catalog/blocks/<slug>`
- HTML schema (authoritative): https://hyperframes.heygen.com/reference/html-schema
- Inline: `pnpm exec hyperframes docs <topic>`

## Three edit-prep traps, paid for on Sep 2

**An EDL is not necessarily chronological.** On a long video edited here, the main rush's
EDL jumps backward at shot 219: a take re-recorded later is put back in its place in the
argument. A re-edit that sorts shots by source time silently undoes that work — and drops
along the way everything that depended on the order. Never sort; merge only shots that are
**adjacent in the EDL and contiguous in the source** (`0 <= gap < merge-gap`).

**Detecting sentences said twice does not work on the full transcript.** Whisper, reading
the whole file, merges a repeated sentence into a single occurrence. The three retakes the
creator had heard by ear were all absent from the global transcript and all present in an
isolated window. You have to split the edit into 8–14 s windows, transcribe each chunk on
its own, and do **two passes of different sizes**: whisper is not stable with respect to
window length. Definitely not `-ml 1 -sow`, which re-decodes and makes the retakes vanish.

**An edit can straddle two rushes.** A CTA edited here assembled two different clips; its
EDL describes the decibel pass applied to that assembly, not to a rush. Treating it as a
single source cut exactly the passage that had to be kept. Before reusing an EDL, check
what it is the EDL of.

## Never put `<!DOCTYPE html>` at the top of a composition

Measured on Sep 2, two renders of the same chapter one character apart: with the
declaration, `data-composition-src` loads nothing and **every sub-composition disappears** —
no error at render time, no warning at lint. Without it, they come back. I had added it to
silence a linter warning on `index.html`; it made six animations invisible in a master that
otherwise passed autoverify 20/20.

Method corollary: **autoverify does not see what is missing from the image.** It checks the
sound, the sentinel words, the end of speech. A shot that should have carried an animation
and doesn't is invisible to it. Only the contact sheet, looked at in full, catches that.

## A master does not start on a black frame

The concat demuxer does not always start the video stream at zero: on an assembly edited
here it started at `start_pts=164` (10.7 ms) while the audio was at 0. A player parked at
t=0 then has no frame to show and displays black — a real defect, shipped in two masters in
a row before it was spotted.

No standard remux fixes it: `-avoid_negative_ts make_zero` makes it worse (164 → 492),
`-muxdelay 0 -muxpreload 0`, `-copyts` and an audio re-encode leave it as is. What works,
without re-encoding the video, is the bitstream filter: `-bsf:v setts=ts=TS-<start_pts>`.
`scripts/master.py` now reads the video's `start_pts` and brings it back to zero on its own.

**And a cover must OVERLAP what follows it.** An overlay that stops at the edge of a card
lets the screen show through during the card's fade-in — 0.4s, about a dozen frames, more
than enough to read what you meant to hide.

## Flash-frame cleanup is a FINAL pass, not a pre-filter

A "flash frame" is a shot too short to read — two of them, 0.12s and 0.33s, survived all
the way to the shipped master, taken from two unrelated places in the rush. Two method
mistakes not to repeat:

**The criterion.** "Carries no word from the transcript" does not work: the transcript
covers almost the whole timeline, so a 0.12s flash frame necessarily overlaps a word. The
criterion that works is geometric — under 0.6s **and** isolated in the source (no edit
neighbor extends it, gap > 0.4s on both sides). Under 0.3s, a flash frame no matter what.

**The timing.** Filtering before the exclusions and the merge is not enough: both of those
RE-CREATE flash frames (a cut leaves a stump, a block boundary falls in the middle of a
take). You have to go back over it at the end, in a loop — removing one flash frame can
isolate another — and over **all** the EDLs, including the ones built by another script.
Eleven flash frames survived the first approach.

## The student bundle

```bash
node scripts/paquet-eleves.mjs --zip     # → dist-eleves/editing-os-starter.zip
```

The Aug 26 bundle had been assembled by hand; this one rebuilds itself. The contents are an
**allowlist** — a denylist always forgets the file you just added — and three assertions
block the build rather than warning: no personal name, no machine path, no filled-in key,
no media over 6 MB. `video-projects/` ships empty with its instructions, and the rushes,
`models/`, `node_modules/` and `.env` never ship.

After any change to the replacement table, **re-read the produced files**: some French
phrases slipped through a first version, because in JavaScript `\b` is an ASCII boundary
and does not fire before an accented character.
