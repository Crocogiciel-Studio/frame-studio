# Nathan Hodgson — Design Spec

> Source of truth: the frames in `references/`, extracted from the **last 10 reels** of
> [instagram.com/nathanhodgson.ai](https://www.instagram.com/nathanhodgson.ai/)
> (Aug 3 → 17, 2026: `DcJ0T19xsFx`, `DcHRrxNReQv`, `DcEfmJeutHp`, `DcCSsqsxGW8`,
> `Db_uV82x_2_`, `Db80jdBxmNc`, `Db6G_VhO8lh`, `Db3dRm9s1yg`, `Db1Ba0iu5fy`,
> `Dbydve0OqNc`). Colors sampled per pixel, pacing measured by shot detection. Everything
> below is derived from it.

**This style is for the vertical 9:16 reel**, 35 to 55 seconds, a single subject: "here's
a tool, here's what it does, comment the keyword". It's the format closest to what the
creator already produces — and it's the short-form complement to
[Dan Kieft](../11-dankieft/DESIGN.md), which covers the YouTube long-form.

## The feel

A guy talking in a warm room, and **above his head, the software runs on its own**. Not a
pasted screenshot: a *redrawn* interface, clean, legible at 1080 wide, that types its own
request, checks its own statuses, fills its own gauge. The viewer watches a demo playing
while it's being explained to them.

The style never goes for effect. It goes for **proof**. Everything moving on screen says
the thing works.

## The frame architecture — the sandwich

It's the style's structural rule, present in all 10 reels:

```
 0%   ┌────────────────────────┐
      │   GRAPHICS ZONE         │   cream scene, replayed UI, or real screenshot
      │                         │
~52%  ├─────────────────────────┤   ← HARD EDGE, never a fade
      │   [ word ]              │   ← the subtitle pill lands here
      │   TALKING HEAD          │
      │                         │
100%  └─────────────────────────┘
```

The edge moves between **44% and 60%** depending on the asset's height, never beyond. It's
**hard**: two superimposed images, no gradient, no drop shadow between the two. When the
graphic is full-frame (title card, zoomed document, end card), the face disappears
completely — but it always comes back within 2 to 3 seconds.

## The two scenes

**The cream scene** carries everything that's built. It's **never a flat fill**: warm
gradient `#F1E7DC` → `#E0CABB` from top to bottom, plus blurred rounded rectangles,
barely lighter than the background, drifting very slowly behind. It's that soft noise that
keeps the scene from looking like a PowerPoint slide.

**The dark scene** `#25201F` carries the interfaces. It never appears bare full-frame:
always as a **rounded card** (`--r-panel: 34px`) with a warm shadow, placed on the cream
scene. The app is an object in the room, not a background.

## The palette

One accent. Two statuses. Nothing else.

| Token | Hex | Role |
| --- | --- | --- |
| `--orange` | `#E88050` | **The single accent.** Numbers, title rule, playhead, gauges, `↑ 0 KB`, the Claude asterisk. |
| `--orange-deep` / `--orange-lit` | `#C86038` / `#F8A078` | The two ends of the **gradient rule** under each title. |
| `--cream` / `--cream-deep` | `#F1E7DC` / `#E0CABB` | The light scene, gradient top→bottom. |
| `--panel` | `#25201F` | The body of a redrawn app. Brown-black, never blue. |
| `--ink` | `#1F140E` | The titles. Very dark brown, **never `#000`**. |
| `--green` | `#489860` | "Done" status: `✓ APPLIED`. The only green. |
| `--blue` | `#0068B8` | Third-party logos only (LinkedIn, Chrome, Google). |
| `--select` | `#2D5ECB` | The browser's text selection. **That's his highlighter.** |
| `--violet` … | `#100038` → `#4D1289` | The end card. Nowhere else. |

> Note for the creator: the style transposes onto Violet Croco `#7C2FF0` without breaking,
> because there is **only one** accent to replace — see "Adapting" below.

## The typography

Two voices, and only one serves as a title.

- **Section title** — heavy grotesque, CAPITALS, **very tight** (`letter-spacing:
  -0.035em`). It's the only place the text is huge. `HANDS OFF`, `BIG DECISIONS`,
  `5 ADVISORS`, `10 INTERVIEWS`. Free substitute: Inter Tight 900. **When the title
  contains a number, the number is orange and it counts.** `0 INTERVIEWS` becomes
  `10 INTERVIEWS` before your eyes.
- **Everything else** — a geometric (Poppins). The UI labels, the card bodies, and above
  all **the subtitles**. It's what gives the "product" look.
- **Mono** (JetBrains Mono) — values, counters, paths, statuses:
  `frame 0650 / 1800 · on-device`, `$0.42`, `85% MATCH`. Never a sentence.

No serif in the style. The ones you see (`Verdict`, `The Chairman`) belong to the
**document filmed on screen**, not to the graphics.

## The four signature gestures

### 1. The gradient-rule title (`cards/tier1/t1-title-rule.html`)

Orange asterisk (the Claude sparkle) centered, small. Below it the title in tight caps.
Below the title a **7px rounded rule, gradient dark orange → light orange, 43% of the
frame wide**, that draws itself left to right in 0.32s. It's the style's stamp: it's there
in every reel, always identical.

### 2. The replayed UI that executes (`cards/tier1/t1-ui-run.html`)

**The core of the style, and what people miss trying to copy it.** It's not a screenshot:
it's the interface redrawn in HTML, at the right size for a phone, and it **plays a
sequence**:

```
1. the prompt bubble arrives on the right         pop, 0.32s
2. the request types character by character       45ms/char, blinking cursor
3. a status line appears                          "Opening browser ✓"
4. the result lines drop one by one              stagger 0.18s
5. the badges flip                               85% MATCH → ✓ APPLIED
6. the counter climbs and the gauge fills        APPLIED 99 / 100, linear
```

Nothing is "presented". Everything **arrives**, in the order it really would. The counter
is linear (`ease: none`): it's a machine, not an animation. Claude's composer bar stays at
the bottom, inert, as proof of context.

### 3. The spec rows (`cards/tier2/t2-spec-rows.html`)

Three stacked white cards, radius 22px, soft shadow. Each: a square icon pill on the left,
a bold label, a grey sub-label, and **a mono value right-aligned**. They arrive one by
one, from the bottom, 0.18s apart. It's the "here's why it's better" card — never more
than three rows, never a sentence in the value.

### 4. Text selection as a highlighter (`cards/social/soc-doc-select.html`)

When he shows a real document or a real page, he **zooms to 200-300%** and **selects the
sentence with the mouse**. The blue block `#2D5ECB` sweeps the text left to right while he
says it. No drawn frame, no arrow: the browser's native selection *is* the annotation.

It's the exact opposite of [Nick Saraev](../13-nick-saraev/DESIGN.md)'s gesture, who
frames a zone in neon. Don't mix the two.

## The subtitles

One word at a time, in a **translucent grey pill** `rgba(37,27,21,0.56)`, radius 14px,
bold white geometric text. Centered. It lands under the sandwich edge, around 56% of the
height — **never on the mouth**.

The word changes at the exact onset of the spoken word, with a micro-pop (scale 0.86 → 1,
0.16s). The words are the ones actually spoken, in lowercase, punctuation included when it
exists.

## The end card — the absolute rule

**10 reels out of 10 end with the same card**, measured: a violet occupying 21 to 28% of
the top of the frame, 2 to 3 seconds before the end.

```
violet gradient #280850 → #100038, #4D1289 glow top-right
"Comment" in white geometric, ~92px
a full-height white pill 90px:  [IG] Keyword            [share]
then the edge, and the face below
```

The keyword is in **normal weight**, not bold — it's the style's only non-bold type. It
imitates a real Instagram comment field.

## The rhythm, measured

| Measure | Value | Note |
| --- | --- | --- |
| Length | 34–54 s | median 44 s |
| Cuts / minute | **16.9** | from 11.4 (Db_uV82x_2_) to 22.3 (Db80jdBxmNc) |
| Median shot | **3.0 s** | from 2.3 to 5.1 s |
| Source format | 1080×1920, 25–30 fps | |
| End card | 10/10 | at −1 to −3 s |

**Twice as slow as Nick Saraev.** That's consistent: each shot has to hold for as long as
a UI sequence plays. Don't speed this style up — fast cuts destroy the demonstration.

## The talking head

Two setups, alternated from one reel to the next, never in the same one:

- **Dark** — black t-shirt, dark room, a violet lamp on the left and an amber one on the
  right, big mic on a stand at the bottom of frame.
- **Cream** — ecru sweater, bright living room, violet lamp in the back, plant, couch.

In both cases: chest framing, face centered, eyes at the upper third, shallow depth of
field. The light is **always violet + amber** — that's what visually ties the two setups
to the violet of the end card.

## Adapting the style to Maison

The style only holds on **a single accent**. So the transposition is mechanical:

1. `--orange` → `#7C2FF0` (the creator's Violet Croco), `--orange-deep` / `--orange-lit` →
   `#2E1580` / `#C9A6FF` to keep the gradient rule.
2. `--ink` stays a brown-black, not pure black: `#14120A` on a violet-tinted cream background.
3. The end card: keep the exact structure (word "Comment", white pill, IG glyph). Its own
   violet already lands close to the creator's accent — swap it for the encre
   `#120D22` of the [creator's](../10-maison/DESIGN.md) style with a violet glow top-right.
4. The geometric stays. It's what carries the product feel.

Don't transpose: the two green/blue statuses (they belong to the replayed UIs, they're
real), and the browser's blue selection (it's a system color).

## What NOT to do

- **Paste a raw screenshot** into the top zone. The whole style rests on the UI being
  redrawn, clean and legible at 1080 wide. A shrunk Retina screenshot is illegible and
  breaks everything.
- **Make a gradient at the sandwich edge.** It's hard. Always.
- **Flatten the cream scene.** Without the gradient and the drifting blurred blocks, it's
  a slide.
- **Add a second accent color.** There's one. The green and the blue are not accents,
  they're interface statuses.
- **Put the subtitle on the mouth.** It lives under the edge.
- **Write a sentence in mono.** Mono is for values and counters.
- **End without the violet card.** It's the only 10/10 element of the corpus.
- **Borrow Nick's gesture** (neon frame over a blurred zone). The two styles annotate
  differently, and that's precisely what distinguishes them.
