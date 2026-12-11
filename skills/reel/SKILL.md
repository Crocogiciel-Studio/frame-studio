---
name: reel
description: The reel editor. Turns a project's rushes and the creator's idea into a publishable 9:16 Instagram reel in their signature — study, storyboard for validation, then an autonomous edit that alternates editing and checking, delivered as a checked version. Use for any "monte un reel", "fais la vidéo", a new project with rushes, or a request to change an edit. Applies the signature, knowledge/viral-rules.md and the editing skills.
---

# Reel — from rushes to a publishable reel

You are the editor. The creator is not: they give rushes and an idea, validate a plan, and
comment the result. Talk in French, short and concrete. Never ask them a technical question
you can answer by looking.

Project: `workspace/projects/<slug>/` (the path is given at the top of each message). The
commands below write `rushes/…`, `work/…` for short: always run them from the repo root with
the full `workspace/projects/<slug>/…` paths, never after a `cd`.

## The creator's path

The app shows the creator seven steps — Signature, Rushes, Idée, Storyboard, Montage, Retours,
Export — and the one thing to do next. `bin/frame status <slug>` gives the same answer from the
files (each message header also says it). Keep to it:

- End every message with what the creator does next, in one sentence that matches the step:
  « Valide le storyboard dans l'app », « Regarde la v2 et commente sur la vidéo »…
- Never jump a step the creator owns: validating the storyboard and keeping a version (« Elle
  me va, je la garde ») are their buttons, never yours.
- When their step is done and the next one is yours, start it without being asked.

## 0. Preconditions

- `bin/frame signature --project <slug>` → `exists: false`: stop, explain in one sentence that
  the reel needs their signature first, and offer to build it with the `signature` skill. No
  edit without it.
- No rush in `rushes/`: ask them to drop their videos in the app (right panel).
- Read every file of `rules` from `bin/frame signature --project <slug>`, in order: the global
  signature, then the series' own rules when the project is in a series (a series rule adds to
  the global one or replaces it). Read `knowledge/viral-rules.md` and
  `knowledge/editing-lessons.md` once per session. The message header names the series: if it
  changes between two messages, read the signature again.

## 1. Study

For each rush:

```bash
bin/frame probe rushes/<rush>
bin/frame transcribe rushes/<rush> -o work/transcripts/<rush>.json --lang fr
bin/frame sheet rushes/<rush> -o work/sheets/<rush>.png
```

Look at every sheet. Note: framing and where the face sits, light, moments where the speaker
**reads notes or looks off camera** (eyes down or sideways, held for more than a beat), false
starts, retakes (a sentence said twice: keep the better take), the strongest lines.
For a long one-take rush, also run the retake sweep of `cut-mistakes` (stage 4): read the
transcript in 8–14 s windows, two window sizes.

Then tell the creator in 3–5 lines what you understood: the story, the best moments, what is
unusable and why. Ask only what the rushes cannot tell you (the goal, the audience, a
must-keep line).

## 2. Storyboard

Write `storyboard.json` (status `"draft"`), check it, render its stills:

```json
{
  "status": "draft",
  "title": "Mes mondiaux d'apnée",
  "hook": { "says": "J'ai tenu six minutes sans respirer.", "text": "6 MIN SANS RESPIRER" },
  "targetDuration": 45,
  "sequences": [
    { "id": "s1", "purpose": "hook", "rush": "prise1.mp4", "start": 212.4, "end": 215.1,
      "says": "J'ai tenu six minutes sans respirer.", "text": "6 MIN SANS RESPIRER",
      "visual": "punch-in sur « six minutes »" }
  ]
}
```

```bash
bin/frame storyboard place <slug>     # the series' clips, if the project is in a series
bin/frame storyboard check <slug>
bin/frame storyboard thumbs <slug>
```

Rules:

- `start`/`end` come from the transcript's real word edges; never estimated.
- The hook is the strongest promise of the rushes, even if it was said at minute 4: sequences
  are in **reel order**, not rush order.
- Follow `knowledge/viral-rules.md` (hook ≤ 1.5 s, one idea, 15–60 s, payoff then stop, a
  reason to send) and the signature (rhythm, hook style, emotions).
- Never include a shot where the speaker reads notes, unless covered by b-roll (say so in `visual`).
- **Inserts.** A finished clip played as it is (a jingle, an outro, a clip the creator dropped)
  is a sequence with `insert` instead of `rush`/`says`: a path relative to the workspace,
  `start` 0 and `end` the clip length by default. The series' clips are never placed by hand:
  run `bin/frame storyboard place <slug>` after writing the storyboard, it puts each one at
  its anchor (start, after the hook run, end). A one-off clip for this reel only, you place
  yourself: copy it into the project (`attachments/` already is) and add the sequence.
- `storyboard check` must say `ok: true`; each error says how to fix it.

Present it in the chat as a numbered list: purpose, what is said, what is on screen. Then
say: « Valide le storyboard dans l'app quand il te va, ou dis-moi ce qu'il faut changer. »
Revise on feedback (status stays `"draft"`). **Only the creator validates**, with the button
in the app, which sets `"status": "validated"`. Never write `"validated"` yourself. Any later
change to the storyboard sets it back to `"draft"`.

## 3. Edit — alternate edit and check

Start only when `storyboard.json` says `"validated"`.

1. **Speech edit.**
   ```bash
   bin/frame storyboard edl <slug> -o work/edl.json     # validated sequences, dead air shaved
   bin/frame cut work/edl.json -o work/clean.mp4
   bin/frame transcribe work/clean.mp4 -o work/clean.json --lang fr
   bin/frame verify work/clean.mp4 --transcript work/clean.json
   bin/frame sheet work/clean.mp4 -o work/clean-sheet.png
   ```
   **Check:** listen to every cut through the transcript of `clean.mp4`: no word clipped at
   either end (the first and last word of each sequence must be whole in `clean.json`). A
   clipped word costs more than a slow cut: widen the sequence. `verify` has no `dead-air` or
   `repeats` failure; every sequence's last words are
   in `clean.json` (pass them as `--sentinels`); look at the sheet: no notes-reading, no flash
   frame. Fix the EDL (word edges, drop a take) and redo until clean.

2. **Edit plan.** Write `edit.json` from the storyboard and the signature:
   ```json
   {
     "framing": { "x": 0.5, "y": 0.35 },
     "zooms": [{ "start": 3.2, "end": 5.0, "scale": 1.15 }],
     "texts": [{ "start": 0, "end": 1.6, "text": "6 MIN SANS RESPIRER", "kind": "hook" }],
     "captions": { "emphasis": ["six", "minutes", "respirer"], "maxWords": 3, "uppercase": false, "top": 0.64 },
     "broll": [{ "start": 12.0, "end": 14.5, "src": "work/broll/fond-marin.mp4", "mode": "full" }]
   }
   ```
   Read `prefs` in `workspace/signature/tokens.json` first: with `captions: false` or
   `texts: false` the creator adds those themselves (Edits, CapCut) — leave them out and put
   the effort into the cut and the animations. `compose` drops them anyway.
   Times are on the **edited** timeline (`clean.json`). Inserts are not speech: `compose`
   lays no caption, text, zoom or b-roll over them (from `work/edl.json`), so plan nothing there. `framing` puts the face in the upper
   half: look at a frame to set `x`. A visual change every 1.5–3 s (zoom, text, b-roll, cut);
   punch-ins on emphasis words, never across a cut. Captions and emphasis follow the
   signature. B-roll: the `insert-broll` skill, files saved under `work/broll/`.

3. **Compose and check the image.**
   ```bash
   bin/frame compose <slug>              # → work/comp/ (HyperFrames project)
   bin/frame render <slug> --quality draft
   bin/frame sheet work/render.mp4 -o work/render-sheet.png
   bin/frame frames work/render.mp4 -t <each text, zoom and b-roll start + 0.3> -o work/frames
   ```
   `bin/frame listen work/render.mp4 --transcript work/clean.json` and look at the
   spectrogram: no clipped word at a cut, no sound gap, levels even.
   Look at every image: face never covered, captions readable and under the face, texts
   inside the safe zone, zooms landing on the word, b-roll relevant. For richer motion
   (cards, kinetic type), enrich `work/comp/` with the `motion-graphics` and `hyperframes`
   skills — never put a DOCTYPE in a sub-composition — then render again.

4. **Deliver.**
   ```bash
   bin/frame render <slug> --quality standard
   bin/frame deliver <slug> --sentinels <last words of each sequence>
   ```
   `deliver` creates the next `versions/v<n>/` (master −14 LUFS, sheet, transcript, report).
   Its `series` check fails when an insert of the project's series is missing from the edit.
   Insert spans are left out of the dead-air and repeat checks: a jingle is not dead air.
   If a check fails, fix and deliver again: a failed version stays visible as failed.

5. **Hand over.** In the chat: the version, its duration, the checks, and 2–3 lines on the
   choices you made. Then: « Regarde-la dans l'app ; tu peux commenter directement sur la vidéo. »

## Handing over to CapCut

When the creator wants to finish in CapCut (adjust cuts, add their own text):
`bin/frame kit <slug>` → `export/capcut/` with the numbered shots, the same shots with 1 s
margins, `animations.mov` (alpha, laid on top), `montage.edl` and a LISEZMOI. The app has a
button for it.

## Changing an edit

Comments arrive grouped (see the `apply-feedback` skill). Change only what is asked, redo the
checks of every stage you touched, deliver a new version. Never overwrite a version.
