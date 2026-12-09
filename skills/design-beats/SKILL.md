---
name: design-beats
description: The reel's art director. Listens to the edited transcript and proposes an advanced animation almost every second, like a designer, BEFORE any composition. Trigger after the speech edit (clean bake) and before writing a single line of HyperFrames composition — or when the creator says "storyboard", "propose the animations", "be the designer".
---

# Design Beats — the designer who listens

## Why this step exists

Observation (Aug 17, montage-ia reel): the v1 was far from the final result — the whole
"designer" level arrived through his successive rounds of feedback (drag & drop shown,
cleanup timeline, red crosses, scrolling PDF…). This step does that work BEFORE the first
version: we listen to what he says, second by second, and propose the animation that SHOWS
it. The v1 must look like a v10.

## Inputs

1. The word-by-word transcript of the finished speech edit (clean bake, edited times via
   `ed(src)`).
2. `library/styles/10-maison/DESIGN.md` — read IN FULL before proposing anything.
3. `library/styles/10-maison/PLAYBOOK.md` — the editing grammar (Aug 18, derived from the
   Nathan Hodgson and Nick Saraev corpora). It sets the choice below and the three laws
   (zero dead frame, asset race, everything animated).
4. `knowledge/process.md` and persistent memory (rules carved from previous feedback).

## The method

### 0. Choose the grammar (PLAYBOOK.md, "The choice rule")

Before any storyboard, read the script and decide:

- **WORKFLOW** ("here's how I do X") → 3–6 s shots, each step becomes a redrawn UI sequence
  that EXECUTES (`soc-ui-run`); 15–18 beats/minute.
- **NEWS** ("X just came out") → 1–3 s shots, REAL screenshots as proof, NAME → PROOF →
  MECHANISM → BENEFIT cycles; 25–30 beats/minute.

Announce the choice at the top of the storyboard. Then **start the asset race**: every
proper noun in the script → a web asset via `insert-broll` (Playwright screenshot, GitHub
page, logo). The beat-map lists the required asset per beat; nothing gets composed before
the assets exist.

### 1. Listen, don't skim

Re-read the edited text sentence by sentence, asking, for each sense group (~1–3 s of
speech), THE designer's question: **"what do we SHOW while he says that?"** Never "what text
do we display" — what do we show.

### 2. The translation grid (every named thing → its visual)

| He says… | We show… |
| --- | --- |
| a file, a video handed to a tool | the file chip that **drag & drops** into the interface, attachment visible |
| a tool he uses | the tool's realistic interface (official theme), in the act of DOING |
| a tool he does NOT use | its card + **red cross that draws itself** (2 strokes, buzzer) |
| cutting silences / flubs, syncing, placing SFX | the **animated editing timeline**: gaps closing, clip ✕ ejected, pills dropping |
| a number, money | **animated counter** (count-up/down), gold gradient |
| a document, a guide | the **scrolling doc card** page by page (skeleton + code + checklist) |
| a shooting/creation action | the **Croco mascot** acting it out (pixel, blinks, pincer wave) |
| a conversation with the AI | the **live chat**: typewriter, send, streaming reply |
| a before/after | comparative A/B stack |
| a number ON a real page (price, GitHub stars, leaderboard) | the **accent spotlight**: the real screenshot blurred except the zone, accent-colored frame (`soc-spotlight-accent`, 1–2 per reel max) |
| a web asset with no zone to point at (site, logo, UI) | the **media-slam**: one of the 5 animated entrances + continuous drift (`soc-media-slam`, alternate the variants) |
| a workflow step ("tell Claude to…") | the **replayed UI that executes**: typing 45 ms/char, statuses, yellow badges, counter (`soc-ui-run`, never cut before the end) |
| the CTA | giant yellow keyword + **comment bar being typed and posted** — ALWAYS the same card (`soc-cta-comment`), it's the repetition that makes the brand asset |

If nothing fits: INVENT a pattern in the style (the vocabulary above was born that way).
Forbidden: static label card, text that repeats the speech, decoration.

### 3. Density and rhythm

- **A new visual event every ~1–2 s.** A beat with no new event for 2 s must carry a hold
  animation (playhead, cursor, shimmer).
- A word's animation **starts when the word starts** and lives long enough.
- Punch words slam into FREE space (never over the illustration in progress).
- Every beat notes its SFX (pack roles: whoosh, pop, click, buzzer, cash, riser, shutter,
  typing) — never SFX on the karaoke swaps.

### 4. The deliverable: a timecoded storyboard, presented BEFORE composing

A table, one row per beat:

```
| t_in–t_out (edited) | he says (verbatim) | we show | in / hold / out | SFX |
```

Each `t_in` is anchored on a precise word of the transcript (via `ed`). Present the full
storyboard to the creator **before writing the composition** — he is the final art
director: he checks off, corrects, replaces. Only compose after his pass.

### 5. After sign-off

Roll out the composition (knowledge/process.md phase 3) beat by beat from the approved storyboard.
Any deviation along the way (placement, legibility) is re-proposed, not decided silently.
