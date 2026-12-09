# Format 02 · Before/after

> "Before-after comparison format."
> Measured references: [F2b `DZS0GnEoeps`](https://www.instagram.com/reel/DZS0GnEoeps/)
> (×1.00, the pure version) and [F2a `Dba-jOyIbom`](https://www.instagram.com/reel/Dba-jOyIbom/)
> (×0.71, the collab version with a pitch at the end).

The tool-launch format. It tells no story: it **shows the same take before and after**,
side by side, and lets the gap do the work. It's the only one of the three where the
creator is not the editor but the guinea pig — he is *in* both panels, not next to them.

## The frame

```
 0 %  ┌──────────────────────────┐
      │  TITLE BAR               │  solid black, 2 lines, bold white + emoji
18 %  ├──────────────────────────┤
      │  "After" label          │  bold white ~28 px, centered, on the black
21 %  ├──────────────────────────┤
      │  PANEL A — transformed   │  16:9 crop of the take, full width
53 %  ├──────────────────────────┤
      │  "Original" label       │
58 %  ├──────────────────────────┤
      │  PANEL B — original      │  16:9 crop, SAME height to the pixel
90 %  ├──────────────────────────┤
      │  bottom black            │  left empty for the Instagram UI
100 % └──────────────────────────┘
```

**Canonical values at 1080×1920** (converted from F2b measured in pixels):

| Element | Value |
|---|---|
| Title bar | `0 → 354px` — L1 66 px weight 800, L2 54 px weight 700, white, centered |
| Panel A label | baseline ~`y 366` — 42 px, weight 800, white |
| Panel A | `y 399 → 1008` (609 px = 1080×9/16), full width |
| Panel B label | baseline ~`y 1073` |
| Panel B | `y 1110 → 1719` — **height identical to A, to the pixel** |
| Bottom black | `y 1719 → 1920` (10.5 %) — stays empty |
| Background | solid black `#000` (no texture here: the two panels carry everything) |

### The non-negotiable rules

1. **The two panels are the same take, at the same instant.** Not a neighboring rush, not
   an approximate shot: the same second, framed the same. All the credibility rests there.
2. **Strictly equal heights.** One panel bigger than the other suggests which one is "the
   right one" and breaks the demonstration.
3. **Order: transformed ON TOP, original ON THE BOTTOM.** The thumb stops on the top of the
   screen. The version that surprises goes there.
4. **The title bar does not move for the whole video.** It is the format's only permanent
   text; it carries the hook because this format has no subtitles to carry it.
5. **The bottom black stays empty.** Nothing important below 90 %.

### Labels: centered above, not inside the panel

F2a puts them bottom-left *inside* each panel, F2b centered above, on the black. **The spec
keeps F2b**: inside the panel, the label covers the image at the exact moment you're asking
the viewer to compare it, and its legibility changes with the background. On the black, it
is always legible and costs nothing.

## The time structure

| Phase | Share | What happens |
|---|---|---|
| **Demo** | 0 → 60–100 % | The two panels play. A new transformation every ~4 s (season, clothing, set, disappearance, animal…). Voiceover, no subtitles. |
| **Pitch** *(optional)* | 60 → 90 % | Switch to split card (format 01): how it's done, the offer. |
| **CTA** | 90 → 100 % | One line, keyword in `#7C2FF0`. |

Target length **35 to 55 s**. Pace **209 to 227 words/min** — a bit slower than format 01:
you have to give time to compare.

**Two variants, both legitimate:**
- **Pure** (F2b, 35.8 s, ×1.00) — the stack from start to finish, CTA superimposed on
  panel A in the last 2 seconds. It's the cleanest version.
- **Collab** (F2a, 55.1 s, ×0.71) — 38 s of stack, then switch to split card for the
  tutorial + the partner offer. Reserve it for collabs: the switch costs retention, and it's
  the lowest-performing variant of the panel.

## The demo — what makes it watchable

- **One transformation per idea, ~4 s each.** Season, birds, disappearance, monkey,
  clothes, set, camera angle. Each new one is more improbable than the previous.
- **He keeps talking and moving in both panels.** A comparison on a static shot proves
  nothing: it's the identical motion on both sides that proves it's the same take.
- **No subtitles during the demo.** The eye compares, it doesn't read. The title bar
  carries the message.

## Checklist before sending

- [ ] The two panels are the same take, at the same timecode (checked on frames)
- [ ] Panel heights identical to the pixel
- [ ] Transformed on top, original on the bottom
- [ ] Title bar present frame 1 → last frame, never covered
- [ ] Nothing below 90 % of the height
- [ ] A new transformation at least every 5 s
- [ ] No subtitle during the demo
- [ ] Last word within ≤ 0.3 s of the end
- [ ] `pnpm exec hyperframes lint` → clean
- [ ] Master at −14 LUFS / −1 dBTP, `autoverify` PASS

## Scaffold

```bash
cp -R library/templates/reel-02-avant-apres video-projects/YY-MM-DD-my-subject
```
