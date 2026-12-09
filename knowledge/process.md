# PROCESS — Editing a reel, end to end

> Process validated on Aug 17, 2026 on `workspace/projects/26-08-17-montage-video-par-ia`
> (17 versions, frame-by-frame feedback). This is THE recipe for every future
> short video. The detailed visual rules live in
> `library/styles/10-maison/DESIGN.md`; here we describe the sequence.

## Phase 0 — Prep

0. **Pick the format** with the `reel-format` skill: `knowledge/formats/README.md` (01 split
   card / 02 before-after / 03 recreate viral). The project is born from the
   `library/templates/reel-0N-*` scaffold, and the spec `knowledge/formats/0N-*.md` is added to the
   Phase 4 checklist.
1. **Dated project**: `workspace/projects/YY-MM-DD-subject/` (kebab-case).
2. **Rush**: re-encode to H.264 (`crf 20`, faststart). Reframe by **crop** from the 16:9
   master (never a scale that distorts). Validated framing: a wide crop like `1612:1080`
   so the face is large once zoomed.
3. **Local transcription**: `bin/frame transcribe rush.mp4 --lang fr` →
   words with `start`/`end`. VAD + align stay on (without them the timestamps are
   unusable).

## Phase 1 — The speech (the invisible edit)

4. **Rough cuts on the transcript**: `SEG` segments placed on the REAL `start`/`end` of the
   words. Pads: ~0.3s before the first attack, +0.4–0.7s after word ends.
   **Repetitions: keep only the LAST take** — and check every suspicious gap with a natural
   re-transcription (whisper merges retakes and hides them).
5. **Single bake**: one `ffmpeg trim/concat` → `assets/edit.mp4`. The bake and the
   composition use the SAME EDL (v10 lesson: any bake/composition mismatch produces clipped
   words + out-of-sync karaoke).
6. **Micro-silences at the AUDIO level** (the transcript does not see them — whisper
   stretches words over pauses): `silencedetect noise=-36dB:d=0.25` on the edited audio
   (speech ~-26 dB), shave the MIDDLE out of each silence leaving ~0.25s of breathing room.
   Proof: re-silencedetect → only the intended breaths should remain. Re-syncing the
   composition goes through `shiftCut(t)` in `ed()` + shifting the literal times.
7. **Background removal**: `pnpm exec hyperframes remove-background` → webm alpha. Every
   later cut is made on both the bake AND the webm with the same EDL (decode with
   `-c:v libvpx-vp9` to preserve the alpha).

## Phase 2 — Art direction (the designer who listens)

> Added on Aug 17 by request: "the system listens to what I say and proposes advanced
> animations, roughly once per second, like a designer" — because the v1 of the first reel
> was far from the final result.

7a. **Invoke the `design-beats` skill** on the edited transcript, BEFORE any composition.
    It listens sentence by sentence, applies the "every named thing → its visual" grid
    (drag & drop, animated timeline, red cross, counter, scrolling doc, mascot, live cat…),
    aims for one visual event every ~1–2s, and produces a **timecoded storyboard** (t_in
    anchored on the words, in/hold/out, SFX).
7b. **the creator arbitrates the storyboard** (they are the final art director), and only
    then do we compose. The v1 must look like a v10.

## Phase 3 — The composition (HyperFrames)

8. **Canonical layout** (DESIGN.md "THE CARD"): split from frame 1, rounded card lower
   third, two layers (clipped video + free background-removed layer) with STRICTLY
   identical transforms, head sticking out ~130px, fixed head line (punch-ins with `y`
   compensation), one-word karaoke above the head — never on the face, never in front of
   something.
9. **Beats**: a new visual element every ~1–2s; everything named is SHOWN (file → drag &
   drop, editing operation → animated timeline, rejected tool → hand-drawn red cross, money
   → counter, doc → scrolling PDF). Croco mascot in the intro + callbacks. Zero drifting.
   SFX from the pack (`library/assets/sfx/`) at the README's volumes, never on the karaoke
   swaps.
10. **All speech times go through `ed(src)`** (source → edited); the beats snap to the
    words, never by ear.

## Phase 4 — Verification (before ANY handoff to Maison)

11. `pnpm exec hyperframes lint` then draft render.
12. **Look at the frames**: extract the key moments (every beat, every cut point, the card
    framing) and actually look at them. "The CSS looks fine" is not verification.
13. `bin/frame verify <render>.mp4 --transcript <render>.json` on the render: re-transcription (sentinel words,
    repetitions, dead tail), top zone never empty, audio level. **The script lives in
    `scripts/`, not in the project** — there is no copy to adapt anymore. Its configuration
    fits in the project's `meta.json` (`verify` block); with no configuration it derives
    its sentinel words from the **edited** transcript (never the rush, which contains the
    sentences cut on purpose), and it skips the top zone on a horizontal format.
12a. **The fps is declared, not typed.** `data-fps="30"` on the composition root, and
     `"fps": 30` in `meta.json`. **30 for all verticals**: it is the native frame rate of
     Instagram and TikTok, and the format chains punch-ins, zooms and karaoke swaps —
     continuous motion, which 24 makes judder. Masters v15 to v19 shipped at 24 because
     someone had typed `-f 24` one day, with nothing declaring it: that is exactly the kind
     of drift this process exists to prevent.
13a. **The publication render is not a draft**: `--quality high --video-bitrate 12M`
     (measured: a draft comes out at 547 kbps of video at 1080x1920, a standard at 1.8
     Mbps; it shows on dark gradients, and the platforms re-encode on top). Configurable
     per project in `meta.json`, `render` block.
14. **Publication master**: `bin/frame master <render>.mp4 -o <render>-master.mp4` → **-14 LUFS, true peak
    -1 dBTP** (a raw mix comes out around -23: too low for IG/TikTok).
15. `verify` on the **master**: PASS mandatory (23/23 on the reference reel). This is the
    file you send, not the draft. On a draft, the audio level is only a warning — a draft
    is not meant to be mastered.

> From the hub (`pnpm run os`), Phase 4 is one button: **Finalize** on the project page
> chains the publication-quality render, the master, and the master's verification. During
> editing, it is **Draft render + verify** that serves each iteration.

## Phase 5 — The review loop

16. `review.html` pointed at the latest render (server via `pnpm dlx serve` on :8080, never
    Python http.server). the creator writes timestamped feedback → "Copy for Claude" →
    surgical fixes by timecode → re-render → re-master → re-verify → send back.
17. **Every generalizable piece of feedback becomes a rule**: persistent memory +
    `DESIGN.md`. The feedback applies to every following video, not just that one.

## The traps that cost versions

- Bake and composition on different EDLs (v10) → autoverify detects it.
- Background-removed / video layers at different scales → "4 ears" (v12).
- Subtitles on the face when the head rises during a zoom (v12).
- Micro-silences invisible to the transcript (v14) → systematic silencedetect.
- Audio at -23 LUFS shipped as is (v15) → systematic master.
- Python heredoc that fails silently → script with an `assert` on every anchor.

---

# The delivery guardrails (Sep 2, 2026)

Seven defects shipped to the creator on this video. None was a matter of taste: each was
mechanically detectable, and none was caught because the only automatic barrier —
`autoverify` — only looks at the sound. This section exists so they don't ship again.

```bash
bin/frame verify <master>.mp4 --size 1080x1920 --transcript <master>.json --loudness -14   # sound, speech, image
bin/frame comp-check <project-dir>   # no DOCTYPE on compositions
```

`bin/frame verify` and `bin/frame comp-check` check, among others:

| check | the defect it catches |
|---|---|
| `DOCTYPE at the top of a composition` | breaks `data-composition-src`: **every** sub-composition disappears from the render, no error, no lint warning |
| `isolated flash frames in the EDLs` | shots under 0.6s isolated in the source — the "micro-shots" it sees flicker |
| `video start at zero` | video `start_pts` > 0 with the audio at 0: the player opens on a black frame |
| `format and black bars` | exact 16/9, and no black column on the edges |
| `visible cards` | tripwire behind the DOCTYPE: a declared animation that changes nothing in the image |

## What the machine can't do for me

Three things stay manual, and skipping one of the three costs a round trip:

**The full contact sheet, looked at in full.** One thumbnail every 5s across the whole
duration. It is that — and nothing else — that found WhatsApp on screen, Tella during a
download, TextEdit with the script, and the six cards missing from a master that passed
`autoverify` 20/20.

**The retake sweep in isolated windows, at TWO sizes.** whisper merges a sentence said
twice when it reads the whole file, and it is not stable with respect to window length: on
a long video, "no matter the / no matter the option" only appears in an 8s window — not in
12s, not in 16s. A single pass misses real retakes whatever its size.

**The full-resolution review of the joins.** A cover must OVERLAP what follows it: stopped
at the edge of a card, it lets the screen show through during the 0.4s fade-in — a dozen
frames, more than enough to read what you meant to hide.

## Three edit-prep traps, for the record

**An EDL is not necessarily chronological.** Sorting its shots by source time silently
undoes the "keep the last take" work.

**An EDL is not necessarily the EDL of a rush.** A CTA edited here described a decibel pass
applied to an assembly of two rushes. Check what an EDL is the EDL of before reusing it.

**A speech anchor can disappear from one bake to the next.** The mic picks up the speakers
at −45 dB when the voice is at −20: whisper transcribes that faint trace one time in two.
The boundaries of an on-screen read are measured **in decibels**, not on words.
