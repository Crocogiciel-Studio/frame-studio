# Measurements — the 6 reference reels

> Survey from 2026-08-18. The 6 reels handed over on set were downloaded from Instagram,
> re-transcribed locally (whisper large-v3-turbo, `--language fr`) and measured frame by
> frame. **This is the evidence base for the three specs in `formats/`.**
> No number in those specs is estimated: everything comes from this table.
>
> `score` = views ÷ average of the previous 30 posts (`sp` column of the
> `dashboard-reseaux`). ×1 = exactly on pace for the moment, ×2 = twice as good.
> It is the only metric comparable between reels published 2 months apart.

## The table

| # | Reel | Published | Format | Length | IG views | **Score** | Words/min | 1st word | CTA | Top-zone change | LUFS |
|---|------|-----------|--------|--------|----------|-----------|-----------|----------|-----|-----------------|------|
| F1a | [DbQDB7Go39M](https://www.instagram.com/reel/DbQDB7Go39M/) — ugly posters | Jul 26 | split card | 59.9 s | 12,083 | ×0.86 | n/a¹ | 0.0 s | visual | **1 / 0.77 s** | n/a¹ |
| F1b | [DZXp0E9IN20](https://www.instagram.com/reel/DZXp0E9IN20/) — ramen storyboard | Jun 9 | split card | 44.2 s | 6,886 | ×0.52 | 245 | 0.03 s | 38.7 s (87 %) | 1 / 2.77 s | −14.4 |
| F2a | [Dba-jOyIbom](https://www.instagram.com/reel/Dba-jOyIbom/) — Higgsfield Omni | Jul 30 | before/after | 55.1 s | 9,869 | ×0.71 | 227 | 0.04 s | 52.1 s (94 %) | — (continuous demo) | −14.5 |
| F2b | [DZS0GnEoeps](https://www.instagram.com/reel/DZS0GnEoeps/) — Gemini Omni | Jun 7 | before/after | 35.8 s | 8,469 | ×1.00 | 209 | 0.60 s | 33.4 s (93 %) | — (continuous demo) | −14.9 |
| F3a | [Db578PhInhG](https://www.instagram.com/reel/Db578PhInhG/) — the dish / PLAT | Aug 11 | recreate viral | 65.0 s | 25,659 | **×2.37** | 159² | **9.03 s** | **14.7 s (23 %)** | 1 / 1.09 s | −14.3 |
| F3b | [Da5cgNmoNDr](https://www.instagram.com/reel/Da5cgNmoNDr/) — furnishing a room | Jul 17 | recreate viral | 28.6 s | 5,761 | ×0.52 | 255 | 2.41 s | 26.7 s (93 %) | 1 / 2.21 s | −14.4 |

¹ The IG render served for F1a is a video-only track (no audio in the downloaded variant).
Its structure was read off the burned-in subtitles.
² 159 words/min because F3a carries a 9 s silent hook + 12.4 s of silent result at the end.
On its spoken part alone it is at ~240, like the others.

## What the measurements say

**1. Visual density separates the two halves of the table.**
The two reels above ×0.85 (F3a ×2.37, F1a ×0.86) change the top zone every
**0.77 to 1.09 s**. The two reels at ×0.52 (F1b, F3b) change every **2.2 to 2.8 s**, i.e.
2 to 3 times less often. On 6 reels this is not proof, but it points the same way as the
rule already written in `DESIGN.md` ("a new visual element every ~1-2 s") and gives it a
numeric threshold: **below 1 change / 1.5 s, the reel loses the viewer**.

F1a detail: over its first 14 seconds, the top zone changes **exactly every 0.567 s** (17
frames at 30 fps). That's a metronome, not an improvisation.

**2. The only reel that doubles its audience puts its CTA at 23 % of the runtime.**
F3a says "you just have to comment PLAT and I'll send it to you" at **14.7 s of 65**, then
chains 50 s of tutorial that assumes you've commented ("you open the link you're about to
receive"). The other 4 place the CTA at **87–94 %**, on the way out. F3a's CTA is not an
ending, it is **step 1 of the recipe** — you can't follow the rest without commenting.

**3. Zero dead tail, everywhere.**
On 5 measurable reels, the last word falls **0.19–0.22 s from the end of the file**. The
only exception is deliberate: F3a keeps 12.4 s of silent result at the end (the dish
finishing), which is the payoff.

**4. The silent hook is not a waste of time.**
F3a doesn't speak before 9.03 s. Those 9 s are the viral content playing big with the
handwritten "How to redo this:" label. It's the best-performing reel.

**5. Every reel comes out at −14.3 to −14.9 LUFS.**
Instagram normalizes to ~−14. So the −14 LUFS / −1 dBTP master from `PROCESS.md` is the
right setting: delivering lower makes the platform bring the file back up, with its own
dynamics.

## Measured geometry

Pixel measurements taken on the extracted frames (`f/` in the scratchpad), converted to %
of the height to be independent of 1080×1920 / 720×1280.

### Split card (F1a, F1b, F3b — and the second half of F2a)

| Landmark | F1a (1080×1920) | F1b (720×1280) | F3b (720×1280) | **Canon** |
|---|---|---|---|---|
| Bottom of the illustration zone | y 925 (48.2 %) | y 635 (49.6 %) | full frame | **~50 %** |
| Subtitle line | y 1000–1080 (52–56 %) | y 680 (53 %) | y 640 (50 %) | **50–56 %** |
| Top of the cut-out head | y 1120 (58.3 %) | y 715 (55.9 %) | y 710 (55.5 %) | **55–58 %** |
| Top of the speaker card | y 1275 (66.4 %) | y 820 (64.1 %) | y 850 (66.4 %) | **~65 %** |
| Head overhang above the card | 155 px (8.1 %) | 105 px (8.2 %) | 140 px (10.9 %) | **8–11 %** |
| Card side margin | 78 px (7.2 %) | 50 px (6.9 %) | 32 px (4.4 %) | **5–7 %** |

The validated HyperFrames project (`video-projects/26-08-17-montage-video-par-ia`, 18
versions reviewed on set) uses 1250 / 55 / radius 42 / top zone 970 — i.e. 65.1 % / 5.1 %,
within range. **That is the canon**: it's the only geometry that was reviewed frame by
frame.

### Before/after stacking (F2b, 720×1280)

| Band | y | % height |
|---|---|---|
| Black title bar | 0 → 236 | 18.4 % |
| "Gemini Omni" label | 236 → 252 | — |
| Panel A (transformed), 16:9 | 266 → 672 | 31.7 % |
| "Original" label | 690 → 727 | — |
| Panel B (original), 16:9 | 740 → 1146 | 31.7 % |
| Bottom black | 1146 → 1280 | 10.5 % |

The two panels are **16:9 crops of the same take**, stacked, at strictly equal height. The
10.5 % of bottom black leaves room for the Instagram UI.

F2a places its labels **bottom-left inside each panel**, F2b places them **centered above**.
Both exist; the spec settles on F2b (see `02-avant-apres.md`).

## Subtitles — the point that contradicts `DESIGN.md`

Sampling at 5 frames/s of F1a's subtitle band, 0 → 6 s:

```
0.0 → 1.0 s   "T'as déjà sûrement vu"
1.0 → 2.2 s   "ces affiches absolument"
2.2 → 2.8 s   "hideuses"
2.8 → 4.0 s   "partout sur internet"
4.0 → 5.0 s   "sauf qu'elles donnent"
5.0 → 6.0 s   "une image complètement"
```

These are **groups of 1 to 4 words that replace as a block, every 0.6 to 1.2 s**. No
word-by-word, no highlighted word within the group. All 6 published reels do this.

`DESIGN.md` mandated word-by-word (rule inherited from Nathan/Nick). **Settled by the
creator on Aug 18: the groups win** — `DESIGN.md` was updated and the scaffolds ship only
this mode.

## Reproducing these measurements

```bash
node scripts/transcribe-whisper.mjs <reel>.mp4 --language fr      # pace, CTA, tail
ffmpeg -i <reel>.mp4 -vf "crop=iw:ih*0.55:0:0,select='gt(scene,0.15)',showinfo" -f null -   # top-zone density
ffmpeg -i <reel>.mp4 -af loudnorm=print_format=json -f null -     # LUFS
ffmpeg -ss 0 -t 6 -i <reel>.mp4 -vf "fps=5,crop=iw:230:0:930,tile=3x10" caps_%02d.png       # subtitle pace
```
