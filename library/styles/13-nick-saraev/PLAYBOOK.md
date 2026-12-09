# Nick Saraev — Editing Playbook

> The DESIGN.md says what it looks like. This file says **how you build a whole reel** in
> this style, end to end. With the proof: the "5 plugins" reel (`Dbn6ElTvw_W`, 492k views)
> broken down shot by shot at the bottom of the page.

What makes his editing good comes down to three laws, in this order:

1. **The pace** — not a frame where nothing happens.
2. **The assets come from the web** — when he talks about a tool, you SEE the tool: its
   site, its GitHub, its UI, its logo. Never text in place of proof.
3. **Every element is shown with an animation** — zoom in, zoom out, whip, pop. An asset
   placed statically doesn't exist in this style.

---

## Law 1 — The pace: zero dead frame

Three mechanisms stack so that something is always happening:

| Mechanism | Rule |
| --- | --- |
| **The cut** | one shot = ONE fact. 1 to 3 s. Measured median shot: 2.1 s. If a sentence has two ideas, it has two shots. |
| **The entrance** | everything that appears has a 0.2-0.3 s animated entrance (whip, stamp, pop). Nothing "is already there" at the start of a shot, except the face. |
| **The continuous motion** | after the entrance, the element DRIFTS (slow zoom, pan, bob) up to the cut. The cut falls during the motion, never after. |

**The final QC test**: step through the render frame by frame. At every instant, one of
these three things must be true: something just entered (< 0.3 s), something moves, or
you're on the face talking (max 2-3 s in a row). Otherwise the shot is dead → cut it or
give it a drift.

Target pace: **25-30 cuts/minute**. In practice: on a 55 s script, aim for 25-30 shots.

## Law 2 — The assets come from the web

**Every proper noun in the script generates an asset race.** For each tool mentioned,
fetch BEFORE editing (that's `insert-broll`'s job, which already knows how to do all of
this and caches into `library/assets/`):

| Asset | Source | Typical use |
| --- | --- | --- |
| Site / landing screenshot | local Playwright (`insert-broll`) | media-slam `whip` or `pan` |
| GitHub page (README, stars) | Playwright on github.com | neon spotlight on the star counter |
| The product's UI | screenshots of the site, docs, or demo screen grabs | neon spotlight on THE zone being discussed |
| Logo | Clearbit / Simple Icons (`insert-broll`) | media-slam `pop` (fit contain) |
| Leaderboard / benchmark | Playwright on the real page | neon spotlight on row #1 |

Golden rule: **the screenshots are real**. You don't redraw (that's Nathan Hodgson's
gesture, style 12). The proof effect comes from recognizing a real site, a real terminal,
a real GitHub counter.

A tall screenshot (a whole landing page) is shown as a `pan` or cut into 2-3 distinct
shots (hero → features → pricing) rather than one long shot.

## Law 3 — Everything is shown with an animation

The workshop card is **`soc-media-slam`**: it takes any asset and applies one of the five
entrances + the continuous drift. It's what you use by default for everything the asset
race brought back.

| Variant | When |
| --- | --- |
| `whip` | the default — the asset snaps, then a slow zoom-in |
| `zoomin` | show the whole page THEN tighten toward what matters |
| `zoomout` | start from the detail (a number, a button) and reveal the context |
| `pan` | tall pages, lists |
| `pop` | logos and small cards, placed on the scene with a shadow |

**Alternate the variants.** Two `whip`s in a row pass; three, it shows. The neon spotlight
(`soc-neon-spotlight`) is the "annotated" version of the same gesture: reserve it for the
1-2 moments per reel where you need to point at ONE precise zone (the number, the button,
the leaderboard row).

---

## The recipe, step by step

### 1. The script → the beat-map

Go through the script sentence by sentence and assign a shot type with this mapping table:

| What the voice says | Shot | Card |
| --- | --- | --- |
| The hook ("Don't use X unless…") | prop or full-frame face | `soc-media-slam` pop / face |
| He NAMES a tool | the name on screen: logo pop, beige prop + mascot, or serif word | `soc-media-slam` pop / `t1-serif-stamp` |
| He gives a NUMBER ("200 providers", "76k stars") | the real page, neon on the number | `soc-neon-spotlight` |
| He describes a MECHANISM ("it switches models") | the real UI in zoom, or minimal mock | `soc-media-slam` zoomin |
| He gives the BENEFIT ("same results, fewer tokens") | full-frame serif punch word | `t1-serif-stamp` |
| Transition between two ideas | hopping mascot, 1 s | `soc-mascot-pixel` |
| Breath ("so", "and honestly") | face cut out on a plate | `soc-face-plate` |
| He talks about TEXT / writing | the editorial markup | `t1-editorial-markup` |
| The final CTA | script straddling the face | `soc-cta-script` |

Typical structure for a "listicle" (N tools) — each ~8-11 s segment follows the same
cycle: **NAME → PROOF → MECHANISM → BENEFIT**, then a face or mascot breath before the
next segment.

### 2. The asset race

For each beat-map row that needs proof: invoke `insert-broll` (Playwright screenshots,
Clearbit logos, library/assets cache). An asset you can't find is NOT replaced with text:
take the GitHub page, or failing that the logo in a pop. There is always something to
show.

### 3. The assembly

One composition per shot, chained with hard cuts. Alternate the scenes (white / black)
and the entrance variants. The bold lowercase subtitles (voice 2) run over the top as a
separate overlay, synced to the transcript.

### 4. The pace QC

The three-truths test (Law 1) on the draft render, then `autoverify.py` as for any reel
(knowledge/process.md).

---

## The proof: "5 plugins" broken down (Dbn6ElTvw_W, 57 s, 34 cuts, 492k views)

Word-level transcription + aligned shot detection:

| t | Voice | On screen | Gesture |
| --- | --- | --- | --- |
| 0.0–1.2 | "Don't use Claude Code unless…" | beige card "Claude Code Plugin Installer" + gauge | prop pop |
| 1.2–3.2 | "…installed these five plugins" | "1 2 3 4 5" arrows above a pixel icon | animated counter |
| 3.2–4.6 | "The first is OmniRoute" | black terminal, infinite coral ASCII | media whip (black) |
| 4.6–6.9 | "gives Claude Code almost unlimited usage" | coral script "which gives Claude Code" straddling | script overlap |
| 6.9–9.9 | "200 free AI API providers" | **real page** "251 AI Providers", orange neon frame on the grid | neon spotlight |
| 9.9–13.5 | "the moment your limit runs out, it switches" | mock "Switching model…" with the Kimi card lighting up | UI zoomin |
| 13.5–16.9 | "1.6 billion free tokens every month" | face + bold subtitle | breath |
| 16.9–22.8 | "ClaudeMem… memory across every session" | "EVERY SESSION" white serif on black → **real claude-mem GitHub README** | stamp → media whip |
| 23.9–31.2 | "Headroom… only passes what matters" | LED badge "HEADROOM" + pixel robot → real terminal, "UNNECESSARY" serif | pop → spotlight → stamp |
| 33.6–43.1 | "ClaudeCodeSetup… scans your codebase" | "THE FOURTH" serif on a pixel icon → **real /context terminal** → "MCP" serif + UI | stamp → media → stamp |
| 45.6–53.2 | "TaskObserver… learns your style" | dark agent-prompt screenshot → beige checklist cards + mascot | media → props |
| 53.2–57.4 | "comment Claude down below" | full-frame face + "*comment* \"Claude\"" | cta script |

Takeaway from this breakdown: **each tool follows the NAME → PROOF → MECHANISM → BENEFIT
cycle in ~10 s and 4-6 shots**, the real screenshots carry the numbers, the serif words
carry the benefits, and there isn't a single shot with no animated entrance or drift.
