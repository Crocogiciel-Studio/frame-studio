---
name: reel-format
description: >
  Picks the standard format of a reel (01 split card, 02 before/after,
  03 recreate viral), creates the dated project from the matching scaffold, and lays down
  the spec's checklist. Trigger at the start of any new reel: "new reel", "we're editing a
  reel about…", "which format for…", "/reel-format".
---

# reel-format — choose and instantiate a reel's format

The three standard formats live in `formats/` (specs) and `style-templates/reel-0*`
(scaffolds). This skill is the entry point: it chooses, it instantiates, it does not edit.

## Step 1 — Choose the format

Ask THE question: **what must the viewer have understood by second 3?**

| Answer | Format |
|---|---|
| "There's a problem / an idea, and he's going to explain it to me" | **01 · split card** |
| "Look at the difference between these two videos" | **02 · before/after** |
| "This thing is wild, and I'll be able to do it too" | **03 · recreate viral** |

Decision aids:
- The subject is a **tool launch** whose effect is visible on a video of himself → 02.
- The subject is a **piece of content that's circulating** (or generated) that we'll learn
  to reproduce, with a doc/prompt to send in DMs → 03.
- Everything else (opinion, method, announcement, build-in-public) → 01.

If in doubt between two formats, present the choice to the creator with one line of
argument per option. Never mix two formats in one reel.

If the reel fits no format: say so, edit it by hand, and only write a `04-*.md` once TWO
published reels resemble each other (rule from `formats/README.md`).

## Step 2 — Instantiate the project

```bash
# from the EditingOS-dist root; dated slug, convention YY-MM-DD-subject-kebab
cp -R style-templates/reel-0N-<format> video-projects/YY-MM-DD-<subject>
cd video-projects/YY-MM-DD-<subject>
```

Then, in order:
1. Update `meta.json` (slug, title, notes). Keep the `format` field.
2. Copy `tools/autoverify.py` and `tools/master.py` from
   `video-projects/26-08-17-montage-video-par-ia/tools/` and adapt the sentinel words.
   **Format 03: carry over `muteZones` from `meta.json` into autoverify** — the hook and
   the payoff are silent by design, it must not count them as a dead tail.
3. Check the fonts are present (`assets/fonts/`) — the scaffold ships them.
4. **Pin the look** (style × Brand Kit × format) so the project records what it is built on:
   `node scripts/apply-look.mjs <slug>` from the workspace root. It reads the style the scaffold
   names (or `--style <id>` / `--style my:<id>` for one of the creator's own styles), applies
   `brand-kit.json` unless `--no-brand`, and writes `meta.json.look` + a frozen `look.css`
   (already linked after `tokens.css` in the scaffolds). Ask which look if the creator hasn't
   said; the dashboard's project page has the same picker (**Look** panel).

## Step 3 — Announce what's next

The rest is the standard process, unchanged: **`PROCESS.md`** phase by phase (transcription
→ speech edit → `design-beats` → composition → autoverify → master → review). The format's
spec (`formats/0N-*.md`) is added to the Phase 4 checklist — its final checklist must pass
in full before any handoff.

The three production differences not to miss:

- **01**: the density (never > 1.5 s without a change in the top zone) is checked on the
  render with `ffmpeg -vf "crop=iw:ih*0.5:0:0,select='gt(scene,0.15)',showinfo"`.
- **02**: the two panels = the same take at the same timecode; check on extracted frames
  that the gestures coincide.
- **03**: the voice starts only at the end of the hook; the CTA falls between 20 and 30 %
  of the total runtime AND the rest of the script depends on it ("the link you're about to
  receive").

## What this skill does not do

- It does not cut speech (skills `cut-silences`, `cut-mistakes`).
- It does not do the storyboard (skill `design-beats`).
- It does not pick the cards (skill `motion-graphics` + `style-library/10-maison`).
- It never modifies `formats/`: the specs only evolve to match published reels, never
  during an edit.
