# Nick Saraev — Design Spec

> Source of truth: the frames in `references/`, extracted from the **last 10 reels** of
> [instagram.com/nick_saraev](https://www.instagram.com/nick_saraev/)
> (Jul 30 → Aug 17, 2026: `DcJTgNZv3nW`, `DcEFABnvBuH`, `Db_H8ScP5y-`, `Db52rxbPh6i`,
> `Db3UttuvfwN`, `Db0zoZMPMCV`, `DbyJNRdPyCj`, `Dbvkxq3SAE0`, `Dbn6ElTvw_W`,
> `DblTPmfPCpB`). Colors sampled per pixel, pacing measured by shot detection. Everything
> below is derived from it.

**This style is for the vertical 9:16 reel**, 30 to 57 seconds, the tool-news punch:
"someone just released X, here's what it does, comment the keyword". It's the **fastest**
style in the library — almost twice the pace of
[Nathan Hodgson](../12-nathan-hodgson/DESIGN.md).

## The feel

A white gallery, almost empty, where things **snap**. One italic serif word in capitals —
`A FREE`, `UNCENSORED`, `EVERY SESSION` — stamped full-frame. A real screenshot arriving
hard, **blurred everywhere except the zone that matters**, ringed by a thick neon stroke.
A little coral pixel robot hopping between shots. And the face returning for a second, cut
out on a rounded plate, before it takes off again.

Where Nathan demonstrates, **Nick hammers**. Everything is evidence for the prosecution:
the real GitHub page, the real star counter, the real leaderboard — never redrawn, always
captured, zoomed and annotated in neon.

## The two scenes

**The white gallery** `#FCFCFC` — near-pure, never cream (that's what sets it apart from
Nathan). Sometimes a very soft palm-leaf shadow in a corner. Floating in it: the mascot,
the beige prop cards (the installer, the app icons), the black serif words.

**The black scene** `#0A0A0C` — full frame, for the dark screenshots and the white serif
words alone in the void. You move from one to the other with a hard cut, several times per
reel.

## The palette

| Token | Hex | Role |
| --- | --- | --- |
| `--white` | `#FCFCFC` | The gallery. Hard white, never warm. |
| `--black` | `#0A0A0C` | The black scene. |
| `--coral` | `#E27D55` | **The mascot and the script.** The only permanent accent. |
| `--neon-orange` | `#FE850D` | Annotation neon #1 (the most frequent). |
| `--neon-lime` | `#D0FC10` | Neon #2. |
| `--neon-cyan` | `#00C8CC` | Neon #3. |
| `--neon-red` / `--mark-red` | `#FC4C34` / `#D03C3C` | Neon #4 + the editorial markup. |
| `--cream-prop` | `#E5DFD3` | The beige prop cards. |
| `--ink` | `#131313` | Text on white. |

**Neon rule: only one on screen.** The color can change from one shot to the next in the
same reel, but never two neon frames at once.

## Typography — the contrast IS the style

Three voices, and the clash between the first two does everything:

1. **ITALIC SERIF IN CAPITALS** (Playfair Display italic 700) — the punch words, 1 to 3
   words max: `A FREE`, `STRIX`, `AI AGENTS`, `YOUR AI MODEL`, `ALL 33`. Stamped
   full-frame, black on white, white on black. Never a whole sentence — as soon as it
   reads like a sentence, it's voice 2.
2. **Bold geometric lowercase** (Poppins 700) — the running subtitles, 2 to 4 words:
   `a scan`, `fixes to`, `try this`, `for you`. White with a soft shadow when it passes
   over the face.
3. **The coral script** — the connectors, in coral italic, placed STRADDLING the other
   voice: `which gives` above `Claude Code`, `comment` in script above `"Claude"` in
   bold. It's the signature of the outro.

The mono (JetBrains Mono) only appears INSIDE the screenshots (terminals, GitHub).

## The five signature gestures

### 1. The neon spotlight (`cards/social/soc-neon-spotlight.html`)

**THE gesture.** A real full-frame screenshot, **blurred** (~14px) and darkened, except
**one sharp zone** framed by an 8px neon stroke, radius 28px. The eye has no choice.

```
1. the screenshot arrives sharp, whip-scale 1.12 → 1.0   0.26s
2. beat — you see the whole page                         ~0.6s
3. the blur drops on everything EXCEPT the zone + the
   neon frame draws itself (stroke running the perimeter) 0.4s
4. slight continuous zoom toward the zone, never resolved
```

The zone is described in percentages (`--rx/--ry/--rw/--rh`), exactly like Dan Kieft's
region zoom — but here **no label**: the neon frame is enough.

### 2. The stamped serif word (`cards/tier1/t1-serif-stamp.html`)

Full frame, white or black. The word arrives as a STAMP: scale 0.94 → 1.0, 0.22s, dry. It
holds 0.8-1.5s, the cut falls. Often chained: `A FREE` → screenshot → `UNCENSORED` →
screenshot. It's that ping-pong that makes the pace.

**The double-stamp** (Replit calibration, Aug 18): on a long beat, TWO serif words follow
each other in the same shot, each synced to its spoken word (`ASSETS` → `YOUR LOGO`,
`EVERY` → `DESIGN`). The first vanishes dry when the second snaps in.

### 3. The pixel mascot (`cards/social/soc-mascot-pixel.html`)

The coral pixel-art robot (~9×8 cells), **hopping** (bob ±4°, sinusoidal translation). It
appears: alone on white between two ideas, sitting above a prop card, or beside a
third-party tool's logo. It's the recurring character that stitches the reel back
together. Never smooth it — it's pixel.

### 4. The editorial markup (`cards/tier1/t1-editorial-markup.html`)

For talking about TEXT (the Humanizer reel): three lines in roman serif, centered, and
**editor's corrections** dropping onto them — red wash behind the faulty sentence,
strike-through, red pill at the tip of an arrow (`UNNECESSARY INTRO`, `EM DASH`,
`FAKE INSIGHT`). The text doesn't move, the annotations snap one by one.

### 5. The face plate (`cards/social/soc-face-plate.html`)

The talking head often returns **cut out**, placed on a rounded plate (`--plate-r: 64px`)
off-white or grey, sliding up from the bottom. A second or two, the bold subtitle over it,
and off it goes again. It's the breath between two proofs.

## The outro — the straddling script

No dedicated card: on the last shot (full-frame face), two words superimposed in the third
voice: `comment` in white italic script, and `"Claude"` in very bold geometric white right
below, straddling. Soft drop shadow. That's all — no pill, no panel (the exact opposite of
Nathan's purple card).

## The rhythm, measured

| Measure | Value | Note |
| --- | --- | --- |
| Length | 30–57 s | median 42 s |
| Cuts / minute | **26.5** | from 17.4 to 35.5 (`Dbn6ElTvw_W`) |
| Median shot | **2.1 s** | from 1.1 to 2.7 s |
| Source format | 1080×1920 and 720×1280, 30 fps | |

**Almost twice as fast as Nathan.** The style holds because each shot carries only ONE
piece of information: a word, a screen zone, a face. If a shot has to carry two, you cut
it into two shots.

## The talking head

Daylight, light wall, faded t-shirt, big black mic at the bottom of frame, curly hair. Two
treatments:
- **full frame**, very close (the face takes 80% of the width), the bold subtitle on the
  chin/mic;
- **cut out on a plate** (gesture 5), for the "listicle" moments.

No colored light, no night setup — everything is daylight. That's the maximal contrast
with Nathan.

## Adapting the style to Maison

1. `--coral` → the pixel robot goes to Violet Croco `#7C2FF0` (the creator's Croco mascot
   already exists in style 10, in this exact pixel-art technique).
2. The neons stay multicolored: it's a rotation system, not a brand accent. Just add
   `#7C2FF0` to the rotation and let it dominate (as orange dominates for Nick).
3. The italic serif caps → **Hanken Grotesk italic**, the house guide's second voice
   ([[polices-maison]]) — the transposition costs a re-cut, not a re-think.
4. The outro script → keep a real white italic serif, or the Caveat already present in
   style 01.

## What NOT to do

- **Redraw the interfaces.** For Nick, the screenshots are REAL (GitHub stars,
  leaderboards, terminals). Redrawing them breaks the proof effect. That's Nathan's
  gesture, not his.
- **Two neon frames at once**, or a neon frame + a label. The frame alone. The silence
  around the sharp zone does the work.
- **Write a sentence in serif caps.** Three words maximum. Beyond that → voice 2.
- **Warm the white.** `#FCFCFC`, no cream — otherwise you slide toward Nathan.
- **Smooth the mascot.** It's pixel-art, it hops, it doesn't spin in 3D.
- **Hold a shot beyond ~3s.** This style dies over duration. If the shot has to last, it's
  the wrong style — take Nathan (12) or the creator (10).
- **A fade, anywhere.** Everything is a hard cut.
