# Dan Kieft — Design Spec

> Source of truth: the frames in `references/`, extracted from three videos of
> [youtube.com/@Dankieft](https://www.youtube.com/@Dankieft) —
> `0B_xyflXrwc` ("Why My AI Videos look Ultra Realistic", 400k views),
> `UxwV16jDglA` ("Seedance 2.5 is an ABSOLUTE MONSTER", 104k) and
> `e9ZupmL9BcM` ("Master AI Filmmaking in 30 Minutes", 317k).
> Everything below is derived from it, colors sampled per pixel.

**This style is for YouTube long-form** (10–30 min, tutorial / walkthrough), not for the
reel. Its logic is that of a filmed course: one presenter, a lot of screen, and graphics
whose only job is to say *where to look*.

## The feel

A presenter sitting in a dark set, and next to him a space where the screens exist
**physically**. It's never a screenshot pasted on a background: it's a panel standing in a
room, in perspective, with the camera walking toward it. Everything else — a pill, a
highlighter, a yellow number — serves to point at a precise spot on that screen.

The style doesn't try to impress. It tries to keep you from tuning out of a wall of text
for 40 seconds. It's pedagogy, staged.

## The two signature moves

### 1. The 3D push-in (`cards/custom/screen-3d-push.html`)

**The channel's most recognizable move.** A screen starts small, far and strongly
receding; the camera advances toward it over 8 to 14 seconds; it ends up large, almost
head-on, spilling out of the frame.

What makes it work is not the zoom — it's the **straightening**. The yaw (`rotateY`) goes
from ~−13° to ~−2.5° during the approach. The perspective deforms continuously. A flat
`scale()` produces nothing comparable, and that's mistake number one when trying to copy
this look.

```
perspective: 2200px           on the scene
translateZ: -1050px → 100px   the approach
rotateY:      -13°  → -2.5°   the straightening — THE variable that sells the shot
rotateX:        5°  →  1°
duration:     11s, power1.inOut, NEVER an ease-out
```

**Absolute rule: the motion does not resolve.** It's still moving at the moment of the
cut. That's what keeps the shot from falling flat while the presenter talks over it.

### 2. The region zoom (`cards/custom/screen-zoom-region.html`)

The whole screen is on frame, then you dive into **a rectangle** — the field he's talking
about at that instant. A yellow rule frames the zone, an italic serif label names it, and
the camera punches onto it in ~0.9 s.

The zone is described in percentages of the screen (`--rx` / `--ry` / `--rw` / `--rh`,
width and height independent), which is exactly how an agent can point at "the Generate
button" or "the Scene context line" from a screenshot. The punch is a `transform` on a
wrapper, not a re-crop: the rule and the label are drawn *on* the screen and grow with it.

After the punch, it keeps drifting slowly. Same rule: never still.

## The palette

Three saturated colors, not one more. Everything else is neutral.

| Token | Hex | Role |
| --- | --- | --- |
| `--yellow` | `#FFE930` | **The accent.** Highlighter, numbers, titles on b-roll, annotation frames. |
| `--royal` | `#002085` | The "graphics" scene — the blue the black cards float on. |
| `--royal-lit` / `--royal-deep` | `#0B3AC4` / `#00112F` | Lit center and vignette of the scene gradient. |
| `--electric` | `#0200FF` | The **second** highlighter. Pure blue, white text on it. Used to contrast two categories in one block. |
| `--ink` | `#000000` | The content card. Pure black, deliberately. |
| `--charcoal` | `#262626` | The "screen" scene — where the 3D work happens. Warm neutral, not blue. |
| `--charcoal-lit` | `#343431` | The lit face of a panel in that room. |
| `--periwinkle` | `#8889FF` | The PIP ring and pill edges. The only glow. |
| `--bone` | `#CDCDCB` | The chapter titles in serif. Off-white, never pure. |
| `--ember` | `#CF785A` | The chapter asterisk. Once per card, tiny. |

**Two scenes, never mixed.** Royal blue carries the built graphics (prompt blocks,
comparisons, segment markers). Charcoal carries the 3D screen work. Moving from one to the
other is a hard cut, never a fade.

> Note for the creator: your accent is Violet Croco `#7C2FF0`, a clean swap for his yellow
> `#FFE930`. The style transposes onto your style guide without breaking anything — see
> "Adapting" below.

## The typography

Two voices, and they never cross.

- **Grotesque (`Inter Tight`)** — everything that structures. The pills are in **italic
  800 capitals** (`SIMPLE PROMPTING TECHNIQUE`), leaning forward. The segment payoffs are
  in upright capitals (`SMART EDITING`).
- **Serif (`Instrument Serif`)** — **only** the chapter titles and the annotation labels.
  It's the only place the style softens (`✳ What shall we think through?`). Preceded by an
  `--ember` asterisk.
- **Body (`Inter` 24 px)** — the prompt blocks. Small on purpose: it's a document you
  read, not a title you admire. Never enlarge the body to "help" — it's the region zoom
  that helps.
- **Mono (`JetBrains Mono`)** — badges and counters only (`30 sec`).

## The progressive highlight

The central pedagogical gesture, and the easiest to underestimate.

A text block arrives **whole**, un-highlighted. Then, as the speech goes on, each block
lights up: a highlighter sweep left to right, ~0.3 s per marker, 0.12 s between two.
Yellow for one category, electric blue for the other.

The block itself doesn't move. Nothing appears, nothing disappears. Only the markers
advance. That's what lets you hold 40 seconds on a wall of text without losing the viewer:
they always see *where you're at*.

## The PIP

A circular medallion of the presenter, top-right corner, ringed in `--periwinkle` with a
soft glow. It's **permanent** as soon as a screen is on frame — never a back-and-forth
between full-frame and screen for a simple comment. That's what keeps the edit from
"jumping" even though there's a cut every 6 seconds.

## The rhythm (measured)

On `0B_xyflXrwc`, 1003 s, 156 detected cuts:

| | |
| --- | --- |
| Cuts / minute | **9.3** |
| Median shot | **3.3 s** |
| Mean shot | 6.5 s |
| Cuts in the first 30 seconds | **15** (one every 2 s) |

The hook is twice as fast as the body. And the hook is not talking head: it's a **30 to
60 s AI short film**, with dialogue, tiny subtitles at the bottom, that he steps out of to
introduce himself. The product specs are keyed into it in `--yellow` (`30 SECONDS` +
`VIDEO GENERATION` in white).

The talking head itself is never still: slow, continuous push-in over the whole length of
the shot.

## What not to do

- **A full-frame, still screencast with no PIP.** That's precisely what this style
  replaces.
- **A `scale()` instead of the 3D push-in.** Without the yaw straightening, it looks like
  a slideshow.
- **A motion that ends.** If the shot goes still before the cut, the effect is dead.
- **A fourth saturated color.** Yellow, royal blue, electric blue. That's all.
- **The serif anywhere other than a chapter or an annotation label.**
- **Enlarging the body of a prompt block.** Zoom on it, yes. Enlarge it, no.
- **Mixing the two scenes** (royal blue and charcoal) in one shot.

## Adapting to the Maison style guide

The style transposes almost as-is:

| Token | Dan Kieft | the creator |
| --- | --- | --- |
| `--yellow` | `#FFE930` | `#7C2FF0` — Violet Croco, replace directly |
| `--font-serif` | Instrument Serif | Hanken Grotesk italic — the house guide's second voice |
| `--font-display` | Inter Tight | Poppins (600/700, tight tracking) |
| `--royal` | `#002085` | to decide: keep royal blue, or take the graphics scene to black + violet |

The discipline to keep no matter what: the screens live in 3D and drift permanently, a
single accent color, the serif reserved for chapters, and the highlighter advancing at the
pace of the speech.

## Status — what's built, what's left

**Built and verified in the browser:**

- `custom/screen-3d-push` — the 3D push-in
- `custom/screen-zoom-region` — the region zoom + frame + label
- `t1-prompt-highlight` — the prompt block with progressive highlighting

All three are also ported to the Maison style guide in `10-maison` (`cx-screen-push3d`,
`cx-screen-punch`, `cx-text-marker`) — that's the version used in production.

**Backlog** (patterns identified in the references, not yet built):
- `t1-chapter-serif` — the full-frame serif chapter card (`✳ Production`)
- `t1-section-segment` — pill `SEGMENT 6` + payoff `SMART EDITING`
- `t1-two-paths` — two italic pills + ghost number as a watermark + arrows
- `t1-grid-badge` — grid of thumbnails with a `30 sec` badge
- `t2-pip-ring` — the ringed PIP medallion
- `t2-spec-inline` — yellow number + white label keyed onto b-roll
- `custom/thumb-strip` — the thumbnail ribbon on a ribbon of blue light
  (ref `duo-cartes-pilule.png`)
