# Formats — the three standard Maison reels

> Standardized on 2026-08-18 from the 6 published reels he picked himself.
> Every number comes from [`MESURES.md`](MESURES.md), never from an estimate.
>
> **This folder is the source of truth for a reel's geometry and structure.**
> `library/styles/10-maison/DESIGN.md` remains the source of truth for the *look* (palette,
> type, motion). When the two overlap, geometry is here, the look is there.

## Choosing in one question

> **What must the viewer have understood by second 3?**

| Answer | Format | File |
|---|---|---|
| "There's a problem / an idea, and he's going to explain it to me" | **01 · Split card** | [01-split-carte.md](01-split-carte.md) |
| "Look at the difference between these two videos" | **02 · Before/after** | [02-avant-apres.md](02-avant-apres.md) |
| "This thing is wild, and I'll be able to do it too" | **03 · Recreate this viral content** | [03-recreer-viral.md](03-recreer-viral.md) |

If the answer is "I don't know", the reel is not ready to be edited. That is not an editing
problem.

## The three formats in one line

| | 01 · Split card | 02 · Before/after | 03 · Recreate viral |
|---|---|---|---|
| **What it sells** | a point of view | a tool | a recipe |
| **What you see first** | the illustration + him | the two panels diverging | the viral content, big, silent |
| **He's on screen** | the whole time, card lower third | never in the demo; card in the pitch | 0–9 s cut out, then not at all |
| **Typical length** | 30–60 s | 35–55 s | 30–65 s |
| **CTA** | on the way out (85–95 %) | on the way out (90–95 %) | **at ~20–25 %**, as step 1 |
| **Top-zone density** | 1 change / ~0.8 s | continuous demo | 1 change / ~1 s |
| **Measured reference** | F1a `DbQDB7Go39M` ×0.86 | F2b `DZS0GnEoeps` ×1.00 | F3a `Db578PhInhG` **×2.37** |
| **Rendered example** | [exemples/01](exemples/01-split-carte.mp4) | [exemples/02](exemples/02-avant-apres.mp4) | [exemples/03](exemples/03-recreer-viral.mp4) |
| **Scaffold** | `library/templates/reel-01-split-carte/` | `.../reel-02-avant-apres/` | `.../reel-03-recreer-viral/` |

## The shared backbone

These five rules hold for all three formats. They are not renegotiated per video.

1. **Frame 1080×1920, 30 fps.** The bottom 10 % and the top 15 % can be eaten by the
   Instagram UI: nothing essential ever lives there.
2. **Nothing covers the face.** Not a subtitle, not a card, not a label. If there's no
   room, move the layout, never the rule.
3. **Zero dead frame.** Any element that stays longer than ~0.5 s carries a hold animation
   (cursor, playhead, shimmer, slow zoom, counter). A frozen shot is an editing bug, not a
   choice.
4. **Speech ends with the video** — last word ~0.2 s from the end — *except* for a
   deliberate silent payoff (format 03). No dead tail, ever.
5. **Master at −14 LUFS / −1 dBTP**, verified by `autoverify` on the master, not the draft.
   That is the file you publish.

And one production rule: **everything snaps to the transcript's word timestamps**, never by
ear. A beat lands 0.2 to 0.6 s *before* the word it illustrates.

## What changes from one format to the next

Only three things. Everything else is shared.

- **How the frame is divided** — a card in the lower third / two stacked panels / a
  full-frame media.
- **His presence** — present the whole time / absent then present / present then absent.
- **Where the CTA goes** — on the way out / on the way out / as step 1.

## The rendered examples

`exemples/` contains one short render per format, also visible in the dashboard (Libraries →
Reel formats → click a format). Example 01 is an extract of the real v18 reel; examples 02
and 03 are edited from the scaffolds with the rushes of the same project. They show the
structure, not a finished product.

## The Instagram references

`references/` contains one frame per format, extracted from the most representative
published reel (the whole layout in one image). It shows next to the rendered example on
the format's page in the dashboard. The rest of the raw material is in `MESURES.md`.

## How to use it

```bash
# 1. the skill picks the format, creates the dated project and instantiates the scaffold
#    (in Claude Code: /reel-format)

# 2. the rest is the usual process, unchanged
cat knowledge/process.md
```

The `reel-format` skill does not replace `knowledge/process.md`: it lays down Phase 0 and Phase 3
(the composition skeleton). The speech edit, `design-beats`, the verification and the
review loop stay identical for all three formats.

## What is not standardized (on purpose)

- **The background of the top zone.** Textured black (concentric waves) by default, but a
  full-frame media is legitimate.
- **The number of speech segments.** It depends on the script.
- **The top-zone cards.** They come from `library/styles/10-maison/cards/social/` and are
  picked at storyboard time, via the `design-beats` skill.

## A new family of reels?

If a reel fits none of the three, do not bend an existing format: edit it by hand, publish
it, and **wait until you have two that resemble each other** before writing a `04-*.md`.
The three formats here each come from two real reels, not from an intention.
