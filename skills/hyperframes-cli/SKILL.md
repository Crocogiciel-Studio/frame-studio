---
name: hyperframes-cli
description: HyperFrames CLI tool — hyperframes init, lint, preview, render, transcribe, tts, doctor, browser, info, upgrade, compositions, docs, benchmark. Use when scaffolding a project, linting or validating compositions, previewing in the studio, rendering to video, transcribing audio, generating TTS, or troubleshooting the HyperFrames environment.
---

# HyperFrames CLI

Everything runs through `pnpm exec hyperframes`. Requires Node.js >= 22 and FFmpeg.

## Workflow

1. **Scaffold** — `pnpm exec hyperframes init my-video`
2. **Write** — author HTML composition (see the `hyperframes` skill)
3. **Lint** — `pnpm exec hyperframes lint`
4. **Preview** — `pnpm exec hyperframes preview`
5. **Render** — `pnpm exec hyperframes render`

Lint before preview — catches missing `data-composition-id`, overlapping tracks, unregistered timelines.

## Scaffolding

```bash
pnpm exec hyperframes init my-video                        # interactive wizard
pnpm exec hyperframes init my-video --example warm-grain   # pick an example
pnpm exec hyperframes init my-video --video clip.mp4        # with video file
pnpm exec hyperframes init my-video --audio track.mp3       # with audio file
pnpm exec hyperframes init my-video --non-interactive       # skip prompts (CI/agents)
```

Templates: `blank`, `warm-grain`, `play-mode`, `swiss-grid`, `vignelli`, `decision-tree`, `kinetic-type`, `product-promo`, `nyt-graph`.

`init` creates the right file structure, copies media, transcribes audio with Whisper, and installs AI coding skills. Use it instead of creating files by hand.

## Linting

```bash
pnpm exec hyperframes lint                  # current directory
pnpm exec hyperframes lint ./my-project     # specific project
pnpm exec hyperframes lint --verbose        # info-level findings
pnpm exec hyperframes lint --json           # machine-readable
```

Lints `index.html` and all files in `compositions/`. Reports errors (must fix), warnings (should fix), and info (with `--verbose`).

## Previewing

```bash
pnpm exec hyperframes preview                   # serve current directory
pnpm exec hyperframes preview --port 4567       # custom port (default 3002)
```

Hot-reloads on file changes. Opens the studio in your browser automatically.

## Rendering

```bash
pnpm exec hyperframes render                                # standard MP4
pnpm exec hyperframes render --output final.mp4             # named output
pnpm exec hyperframes render --quality draft                # fast iteration
pnpm exec hyperframes render --fps 60 --quality high        # final delivery
pnpm exec hyperframes render --format webm                  # transparent WebM
pnpm exec hyperframes render --docker                       # byte-identical
```

| Flag           | Options               | Default                    | Notes                       |
| -------------- | --------------------- | -------------------------- | --------------------------- |
| `--output`     | path                  | renders/name_timestamp.mp4 | Output path                 |
| `--fps`        | 24, 30, 60            | 30                         | 60fps doubles render time   |
| `--quality`    | draft, standard, high | standard                   | draft for iterating         |
| `--format`     | mp4, webm             | mp4                        | WebM supports transparency  |
| `--workers`    | 1-8 or auto           | auto                       | Each spawns Chrome          |
| `--docker`     | flag                  | off                        | Reproducible output         |
| `--gpu`        | flag                  | off                        | GPU-accelerated encoding    |
| `--strict`     | flag                  | off                        | Fail on lint errors         |
| `--strict-all` | flag                  | off                        | Fail on errors AND warnings |

**Quality guidance:** `draft` while iterating, `standard` for review, `high` for final delivery.

## Transcription

```bash
pnpm exec hyperframes transcribe audio.mp3
pnpm exec hyperframes transcribe video.mp4 --model medium.en --language en
pnpm exec hyperframes transcribe subtitles.srt   # import existing
pnpm exec hyperframes transcribe subtitles.vtt
pnpm exec hyperframes transcribe openai-response.json
```

## Text-to-Speech

```bash
pnpm exec hyperframes tts "Text here" --voice af_nova --output narration.wav
pnpm exec hyperframes tts script.txt --voice bf_emma
pnpm exec hyperframes tts --list  # show all voices
```

## Troubleshooting

```bash
pnpm exec hyperframes doctor       # check environment (Chrome, FFmpeg, Node, memory)
pnpm exec hyperframes browser      # manage bundled Chrome
pnpm exec hyperframes info         # version and environment details
pnpm exec hyperframes upgrade      # check for updates
```

Run `doctor` first if rendering fails. Common issues: missing FFmpeg, missing Chrome, low memory.

## Other

```bash
pnpm exec hyperframes compositions   # list compositions in project
pnpm exec hyperframes docs           # open documentation
pnpm exec hyperframes benchmark .    # benchmark render performance
```
