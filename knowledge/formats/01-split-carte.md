# Format 01 · Split card

> "Me at the bottom, cut-out head, talking, and above me there are animations."
> Measured references: [F1a `DbQDB7Go39M`](https://www.instagram.com/reel/DbQDB7Go39M/) (×0.86)
> and [F1b `DZXp0E9IN20`](https://www.instagram.com/reel/DZXp0E9IN20/) (×0.52).
> Validated implementation: `video-projects/26-08-17-montage-video-par-ia` (v18, reviewed
> frame by frame on set).

This is the default format. The other two are special cases; this one carries everything
that is neither a comparison nor a recipe.

---

## The frame

```
 0 %  ┌──────────────────────────┐
      │                          │
      │   ILLUSTRATION ZONE      │  textured black background (concentric waves),
      │   0 → 50 %               │  cards / media / mockups in sequence
      │                          │
50 %  ├──────────────────────────┤
      │   subtitle 50–56 %       │  in the gap, never over a visual
55 %  │ ····· head line ········ │  the cut-out overhangs here (8–11 % of height)
      │        ╭──────────╮      │
65 %  │        │  SPEAKER │      │  side margin 5–7 %, radius 42 px
      │        │   CARD   │      │  clipped video + free cut-out layer, STRICTLY
      │        ╰──────────╯      │  identical transforms
100 % └──────────────────────────┘
```

**Canonical values at 1080×1920** (those of the v18 project, the only ones reviewed frame
by frame):

| Element | Value |
|---|---|
| Illustration zone | `top: 0; height: 970px` — bottom radius `0 0 44px 44px` |
| Subtitle | `top: 985px`, 66 px, weight 900, white, `text-shadow 0 3px 8px rgba(0,0,0,.8)` |
| Speaker card | `left/right: 55px; top: 1250px; bottom: 42px`, radius `42px` |
| Framing within the card | `scale(1.28)`, `transform-origin: 50% 100%`, `object-position: 50% 20%` |
| Top of head | ~y 1115 — **never crosses 985 + subtitle height** |
| Background | `#070707` + two white `repeating-radial-gradient` at 3.5 % and 5 % |

### The three geometry rules that cost versions

1. **Split from frame 1, all the way to the end.** Never the creator full-frame, not even
   for one frame. (Full-frame is format 03, not this one.)
2. **Two layers, one transform.** The video clipped by the card and the unclipped cut-out
   carry the *same* scale/origin at every instant. Any divergence doubles the image — that's
   the "4 ears" bug of v12.
3. **Fixed head line.** A punch-in (bottom origin) makes the head rise: it is **always**
   paired with a downward `y` translation that compensates. v14 scale: base `1.28 / y 0`,
   punch `1.33 / y 50`, zoom `1.43 / y 150`.

## The time structure

| Phase | Share | What happens |
|---|---|---|
| **Hook** | 0 → ~3 s | The problem or the promise, in one sentence. The top zone is already full and animated at frame 1. |
| **Body** | ~3 s → 85 % | One argument per breath. Everything named is shown. |
| **CTA** | 85 → 100 % | The comment keyword, in yellow, in the top zone. |

Target length **30 to 60 s**. Measured speech pace: **210 to 255 words/min** — that's fast,
and it's on purpose.

## Density — the number that decides

**One change in the top zone every 0.8 to 1.2 s.** Measured: F1a changes every 0.77 s (and
even exactly every 0.567 s over its first 14 seconds, metronomic) and does ×0.86; F1b
changes every 2.77 s and does ×0.52.

**Hard threshold: never more than 1.5 s without a change in the top zone.**
A "change" = a card entering or leaving, a media swapping, an A/B comparison flipping, a
counter reaching its value. A drift or a shimmer is not one — that's hold animation,
mandatory *on top*.

## The subtitles

- Groups of **1 to 4 words**, replaced as a block, **0.6 to 1.2 s** per group.
- The group breaks on meaning, not on word count: "hideuses" alone holds 0.6 s because it's
  the word that carries.
- White, weight 900, 66 px, centered, soft shadow. CTA keyword in `#7C2FF0`.
- **In the black gap only.** Never over the face, never over a visual.

## Checklist before sending

- [ ] Split present at frame 1 and at the last frame
- [ ] No interval > 1.5 s without a change in the top zone
- [ ] No subtitle touching the face or a visual (checked on frames, not in CSS)
- [ ] Cut-out and video at the same scale across the whole timeline (no "4 ears")
- [ ] Every punch-in compensated in `y` — the head line does not move
- [ ] Last word within ≤ 0.3 s of the end
- [ ] `node skills/motion-graphics/scripts/validate-beat-sync.mjs` → 0
- [ ] `pnpm exec hyperframes lint` → clean
- [ ] `bin/frame verify renders/<master>.mp4 --size 1080x1920 --loudness -14` → full PASS
- [ ] Master at −14 LUFS / −1 dBTP

## Scaffold

```bash
cp -R library/templates/reel-01-split-carte video-projects/YY-MM-DD-my-subject
```
