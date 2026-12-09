# Format 03 · Recreate this viral content

> "How to recreate this viral content."
> Measured references: [F3a `Db578PhInhG`](https://www.instagram.com/reel/Db578PhInhG/)
> (**×2.37 — the best of the 6 reels, more than double its pace of the moment**) and
> [F3b `Da5cgNmoNDr`](https://www.instagram.com/reel/Da5cgNmoNDr/) (×0.52).

The best-performing format of the panel, and the one with the largest internal gap (×2.37
vs ×0.52). Both tell the same thing; **three choices separate them**, and those choices are
the spec.

## The three things F3a does that F3b doesn't

### 1. A silent hook of ~9 s, viral content full-frame

F3a doesn't say a word before **9.03 s**. During those 9 s: the viral content plays big,
the creator is there **cut out, beside it, watching it**, and a handwritten label — white
on a black pill — says "**How to redo this:**". Nothing else. No subtitle, no voice.

F3b starts talking at 2.41 s, over the result. The viewer hasn't had time to be impressed
before it gets explained to them.

**Rule: 6 to 10 s of silent viral content before the first word.** The content has to stand
on its own. If it doesn't hold 8 s in silence, it's not content worth recreating.

### 2. The CTA at ~23 %, as step 1 of the recipe

F3a says "you just have to comment **PLAT** and I'll send it to you" at **14.7 s of 65**,
then chains: "you open the link you're about to receive, you copy the prompt…". There are
**50 s of tutorial left that assume you've commented**. The comment is not a favor on the
way out, it's the first move of the recipe.

F3b places its CTA at 26.7 s of 28.6 (93 %), on the classic way out.

**Rule: the CTA falls between 20 and 30 % of the runtime, and the rest depends on it
grammatically** ("the link you're about to receive", "the doc I'm sending you").

### 3. A silent payoff of ~12 s at the end

The **last 12.4 seconds** of F3a are the generated result playing, no voice, no subtitle.
It's the only allowed exception to the "no dead tail" rule — and it's not a dead tail, it's
the proof.

**Rule: 8 to 12 s of silent result at the end.** It's also what loops the reel back onto
its own beginning.

## The frame — three acts, three layouts

This format doesn't keep a single layout. It chains three.

```
ACT 1 — hook (0 → ~9 s)          ACT 2 — recipe (~9 → 85 %)       ACT 3 — payoff (end)
┌────────────────────┐            ┌────────────────────┐           ┌────────────────────┐
│ ░░ creator cut out │            │  ╭──────────────╮  │           │                    │
│ ░░  ╭───────────╮  │            │  │              │  │           │   RESULT           │
│ ░░  │ ✎ How to  │  │            │  │  SCREENSHOT  │  │           │   full frame       │
│ ░░  │  redo     │  │            │  │              │  │           │   silent           │
│ ░░  │  this:    │  │            │  │  + red       │  │           │                    │
│ ░░  │  VIRAL    │  │            │  │  annotations │  │           │                    │
│ ░░  │  CONTENT  │  │            │  ╰──────────────╯  │           │                    │
│ ░░  ╰───────────╯  │            │   subtitle         │           │                    │
└────────────────────┘            └────────────────────┘           └────────────────────┘
   textured black bg                 textured black bg                full frame
```

**Act 1 — the hook**
- Viral content in a **portrait card**, radius ~28 px, taking ~65 % of the width, placed on
  the right of the frame, `y 30 → 97 %`.
- the creator **cut out, full body, on the left**, watching the card. A real take (looking
  down / pointing), not a talking-head shot.
- **Handwritten label** at the top of the card: white handwritten font on a black pill with
  very rounded corners, slightly tilted, overlapping the edge of the card. Text: "How to
  redo this:" — invariant of the format.
- No voice sound. The soundtrack of the viral content, or a pad.

**Act 2 — the recipe**
- **Full-frame screenshots** (phone or desktop) in a rounded-corner card on the textured
  black background.
- **Hand-drawn red annotations** — circles, arrows — on the exact button to click. That's
  the format's signature: the viewer has to be able to redo it without thinking.
- Subtitles in groups, small, keyword on a violet highlight.
- **Density: 1 change / ~1.1 s** (measured on F3a). Scrolling a document counts as hold
  motion, not as a change.

**Act 3 — the payoff**
- The result, full frame, silent, 8 to 12 s.

## The time structure

| Phase | Share | Typical length (over 60 s) |
|---|---|---|
| Silent hook | 0 → 15 % | 6–10 s |
| Promise + **CTA** | 15 → 30 % | ~9 s |
| Annotated recipe | 30 → 80 % | ~30 s |
| Silent payoff | 80 → 100 % | 8–12 s |

Target length **45 to 65 s** — it's the longest of the three, and the only one that gains
from being so: the recipe needs room.

## Checklist before sending

- [ ] The viral content holds 8 s in silence, no commentary (otherwise: wrong subject)
- [ ] First word after 6 s at the earliest
- [ ] Handwritten "How to redo this:" label present from frame 1
- [ ] CTA spoken between 20 and 30 % of the runtime
- [ ] The rest of the script depends on the comment ("the link you're about to receive")
- [ ] Every click to make carries a red annotation
- [ ] No interval > 1.5 s without a change during act 2
- [ ] Silent payoff of 8 to 12 s at the end
- [ ] `pnpm exec hyperframes lint` → clean
- [ ] Master at −14 LUFS / −1 dBTP, `autoverify` PASS
      (⚠️ `autoverify` must know this format's silent zones, otherwise it flags them as a
      dead tail — see `TAIL_SILENCE_OK` in the scaffold)

## Scaffold

```bash
cp -R library/templates/reel-03-recreer-viral video-projects/YY-MM-DD-my-subject
```
