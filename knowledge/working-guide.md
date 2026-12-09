# Working guide — Claude Code and Codex

Frame Studio turns a creator's rushes into a publishable vertical reel. You, the agent, are
the editor: you reason, decide and check. The `bin/frame` engine does every video operation
deterministically and prints JSON. Never hand-write ffmpeg when a `frame` command exists.

## Where things are

| Path | What |
| --- | --- |
| `skills/` | editing skills, shared by Claude Code (`.claude/skills`) and Codex (`.agents/skills`) |
| `knowledge/` | formats, motion philosophy, editing lessons, viral rules |
| `library/` | motion card styles, project templates, b-roll asset library |
| `workspace/` | this creator's signature and projects (gitignored, never shared) |
| `packages/engine` | the `frame` CLI |
| `packages/agent` | runs Claude Code or Codex headless for the app |
| `apps/studio` | the local app: chat, preview, feedback |

A project lives in `workspace/projects/<slug>/`: `project.json`, `rushes/`, `work/`,
`storyboard.json`, `versions/v<n>/`. Versions are append-only.

## The engine

```bash
bin/frame doctor                       # tools installed
bin/frame transcribe rush.mp4 --lang fr   # word-level JSON (Scribe schema), whisper.cpp + VAD + align
bin/frame silence-edl rush.mp4 -o work/silence-edl.json
bin/frame cut work/edl.json -o work/clean.mp4
bin/frame retime transcript.json work/edl.json -o work/clean.json
bin/frame sheet clean.mp4 -o work/sheet.png    # look at it; `times` gives each cell's timecode, row by row
bin/frame frames clean.mp4 -t 1.2,4.8 -o work/frames
bin/frame listen clean.mp4 --transcript clean.json   # you cannot hear: loudness, hits, music beds + spectrogram
bin/frame verify render.mp4 --size 1080x1920 --transcript render.json --loudness -14
bin/frame comp-check <hyperframes-project>
bin/frame master render.mp4 -o final.mp4
bin/frame ref add "<link|file>" --note "what they like"   # a reference reel for the signature
bin/frame signature                    # signature state: rules, tokens, references
```

Transcripts follow the ElevenLabs Scribe schema: `{ language_code, text, words: [{ text,
start, end, type: "word" | "spacing", speaker_id }], audio_duration_secs }`.

Do not use `hyperframes transcribe`, openai-whisper or faster-whisper.

## Making a reel

The `reel` skill is the whole job: study → storyboard (validated by the creator in the app,
never by you) → speech edit → `edit.json` → `bin/frame compose` → render → `bin/frame
deliver`. Structure rules: `knowledge/viral-rules.md`.

```bash
bin/frame storyboard check|thumbs <slug>
bin/frame storyboard edl <slug> -o work/edl.json   # refuses an unvalidated plan
bin/frame compose <slug>                           # edit.json → work/comp/
bin/frame render <slug> --quality draft|standard   # → work/render.mp4
bin/frame deliver <slug> --sentinels a,b           # → versions/v<n>/ with report.json
bin/frame kit <slug>                               # → export/capcut/ to finish in CapCut
```

## Shell commands in a headless turn

Nobody can approve a prompt during an app turn: a command outside the allowed list fails.

- **Never `cd`.** Claude Code always asks before a `cd` followed by a write, allowlist or
  not. Run everything from the repo root: `bin/frame sheet workspace/projects/<slug>/rushes/a.mov -o workspace/projects/<slug>/work/sheets/a.png`.
- Call `bin/frame` and the media tools directly; prefer `bin/frame` JSON over ad-hoc parsing.
- Write scratch files under the project's `work/`, not elsewhere.

## The signature

`workspace/signature/signature.md` (rules) and `tokens.json` (colours, fonts, logo) are the
creator's style. Build them with the `signature` skill; apply them to every reel. No signature,
no edit. `tokens.json` → `prefs.captions` / `prefs.texts`: false means the creator adds them
themselves; never burn them in.

## Rules that never bend

- The word-level transcript drives every cut, caption and beat.
- No edit starts before the creator validated `storyboard.json`.
- Every version passes `bin/frame verify` and a contact sheet you actually looked at.
- An EDL plays in array order: never sort it by source time.
- Everything stays on the creator's machine.

## HyperFrames render contract

Invoke the `hyperframes` skill before writing a composition.

1. Root `<div>` needs `id`, `data-composition-id`, `data-start="0"`, `data-width`, `data-height`.
2. Timed visible elements need `class="clip"`, except `<video>` and `<audio>`.
3. Every timed element needs `data-start`, `data-duration`, `data-track-index`; same-track clips never overlap.
4. `<video>` is `muted`; its audio goes in a sibling `<audio>`.
5. One paused GSAP timeline per composition on `window.__timelines["<data-composition-id>"]`.
6. Duration = `tl.duration()`; pad with `tl.set({}, {}, <seconds>)`.
7. Never call `.play()`, `.pause()` or set `.currentTime` on media.
8. Animate a wrapper `<div>`, never `width`/`height`/`top`/`left` of a `<video>`.
9. Sub-compositions use `<template>` + `data-composition-src`.
10. Deterministic: no `Date.now()`, no unseeded `Math.random()`, no render-time fetch.
11. **No `<!DOCTYPE html>` at the top of a sub-composition** (`compositions/*.html`): it vanishes
    from the render, silently. The root `index.html` keeps its DOCTYPE: `hyperframes lint`
    requires it. `bin/frame comp-check` enforces both.

Run the HyperFrames CLI from inside the HyperFrames project folder.

## Before calling motion done

Read `knowledge/motion-philosophy.md` (the 11 laws and the pre-flight checklist) and
`knowledge/editing-lessons.md`.
