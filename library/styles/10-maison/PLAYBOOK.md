# Maison — Reels Playbook

> The DESIGN.md says what the style looks like. This file says **how you edit a whole
> reel**, merging the two grammars captured on Aug 18 from the
> [Nathan Hodgson](../12-nathan-hodgson/PLAYBOOK.md) and
> [Nick Saraev](../13-nick-saraev/PLAYBOOK.md) corpora — under the Maison style guide
> (violet `#7C2FF0`, navy/cream, Poppins + Hanken Grotesk), which does not move.
>
> This playbook applies to the **SHORT 9:16 register** (DESIGN.md, "The two registers").
> The YouTube long-form stays on Dan Kieft (11).

## The choice rule — first, what kind of subject?

This is the structural finding of the two-corpus analysis: they are not two looks, they
are **two grammars for two kinds of subject**.

| The reel is about… | Grammar | Pace | The mechanic |
| --- | --- | --- | --- |
| **a WORKFLOW** — "here's how I do X, step by step" | Nathan (12) | 15-18 cuts/min, 3-6 s shots | each step becomes a **redrawn UI sequence that executes** in the shot while you talk |
| **a NEWS item** — "X just came out, here's the proof" | Nick (13) | 25-30 cuts/min, 1-3 s shots | **real** screenshots as proof, one shot = one fact, NAME → PROOF → MECHANISM → BENEFIT cycle |

The choice is made when reading the script, before any editing. A script can mix (a "news"
hook then a "workflow" body) — in that case each segment follows its own grammar, but you
don't hop from one to the other shot by shot.

## The three laws (shared by both grammars)

### Law 1 — Zero dead frame
At every instant of the render, one of these three things is true:
1. something just **entered** (< 0.3 s),
2. something **moves** (drift, typing, counter, gauge — never resolved on the cut),
3. the **face is talking** on screen (2-3 s max in a row).

Otherwise the shot is dead: cut it, or give it a drift. The test is done frame by frame on
the draft — and it's automatable (to add to the project's `autoverify.py`: detect windows
> 0.5 s with no inter-frame variation in the graphics zone).

### Law 2 — The asset race
**Every proper noun in the script generates an asset search BEFORE editing** (that's
`insert-broll`'s job: Playwright screenshots, Clearbit logos, GitHub pages, `library/assets/`
cache). Allocation rule:

- **news** grammar → **real** screenshots (the proof effect comes from recognizing a real
  site, a real star counter);
- **workflow** grammar → **redrawn** UIs (a Retina screenshot shrunk to 1080 is illegible;
  you rebuild it bigger, cleaner); only the third-party pages you comment on stay real
  screenshots.

An asset you can't find isn't replaced with text: GitHub page, failing that a logo in a
pop. There is always something to show.

### Law 3 — Everything is shown with an animation
An asset placed statically doesn't exist. The workshop card is **`soc-media-slam`**: 5
entrances (whip / zoomin / zoomout / pan / pop) + a continuous drift up to the cut.
Alternate the variants — two `whip`s in a row pass, three show.

## The speech → shot table (with YOUR cards)

| What the voice says | Shot | 10-maison card |
| --- | --- | --- |
| The hook | kinetic title or full-frame face | `soc-title-build` / face |
| He NAMES a tool | logo or UI in a pop on the scene | `soc-media-slam` (pop) |
| A NUMBER, a price, a counter | the real page, accent frame on the number | `soc-spotlight-accent` |
| A workflow STEP ("tell Claude to…") | the redrawn UI executes: typing, statuses, badges, counter | `soc-ui-run` |
| A MECHANISM ("it goes and fetches X") | the real UI in continuous zoom | `soc-media-slam` (zoomin) |
| A before/after COMPARISON | the comparative stack | `soc-stack-compare` |
| A live chat exchange | the conversation unrolling | `soc-chat-live` |
| Transition between two ideas | the Croco mascot | `soc-mascot-croco` |
| Social proof (views, followers) | the view badges | `soc-view-badges` |
| The final CTA | **always the same card** | `soc-cta-comment` |
| Continuously | word-by-word karaoke captions, keywords in violet | `soc-captions-karaoke` |

**The CTA discipline** (measured on Nathan's: 10 reels out of 10, the same card): never
deviate from `soc-cta-comment` again. It's the identical repetition that makes it a brand
asset, not the card itself.

## The recipe, step by step

1. **Script → beat-map**: choose the grammar (rule above), then go through the script
   sentence by sentence with the speech→shot table. That's the `design-beats` skill's job,
   which reads this playbook.
   - news grammar: aim for 25-30 shots/minute, structure in NAME → PROOF → MECHANISM →
     BENEFIT cycles (~10 s and 4-6 shots per idea);
   - workflow grammar: aim for 15-18 shots/minute, one execution sequence per step, the
     hook's number returning as a payoff before the CTA.
2. **Asset race**: `insert-broll` for everything the beat-map asks for.
3. **Build the UIs** (workflow only): duplicate `soc-ui-run` and fill its slots per step.
4. **Assemble**: hard cuts, alternate scenes (navy/cream) and entrance variants. Karaoke
   captions as a continuous overlay.
5. **QC**: Law 1 frame by frame on the draft, then `autoverify.py` (knowledge/process.md), then the
   usual review loop.

## What NOT to do

- **Import both styles' palettes.** Nathan's orange, Nick's neons, the CTA's purple:
  everything goes to violet `#7C2FF0` and navy/cream scenes. You import the grammar, never
  the look.
- **Mix the two annotations.** The violet spotlight (sharp zone over blur) and the browser
  text selection (Nathan grammar) are two distinct gestures — one per reel.
- **Cut an execution before it finishes** (workflow): an interrupted typing or counter is
  a botched shot.
- **Hold a shot > 3 s with no visible execution** (news): if the shot has to last, it's
  the wrong grammar.
- **A fade.** Everything is a hard cut, in both grammars.
