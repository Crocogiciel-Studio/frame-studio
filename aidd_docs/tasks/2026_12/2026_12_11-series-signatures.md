# Series: layered signatures and inserts

## Need

A creator has one global signature and may run several series ("patatipatata") with their
own extra rules and their own clips (a jingle after the hook, an outro). A project may
belong to a series, or to none. The software stays loose: rules are free text, the only
structure the engine enforces is what it must place deterministically (clips).

## Design

- **Layers on disk.** `workspace/signature/` is the global layer. A series is
  `workspace/signature/series/<id>/` with `series.json` (name, description, inserts),
  an optional `signature.md` (rules that add to or override the global ones), an optional
  partial `tokens.json` (merged over the global tokens), `assets/` and `fonts/`.
- **Resolution is code, not reasoning.** `resolveSignature(series?)` returns the rule files
  to read in order, the merged tokens, the font folders and the inserts with absolute
  paths. `bin/frame signature --project <slug>` prints it; compose and deliver use it.
- **Project → series is optional.** `project.json.series`, set at creation or later from
  the app, or by `bin/frame series assign`.
- **Inserts are storyboard sequences.** A sequence is either speech (rush + words) or an
  insert (`insert`: a file path relative to the workspace). The creator sees and validates
  the jingle in the plan like any other sequence. A project can carry one-off inserts too.
- **Placement is deterministic.** Series rules say `at: start | after-hook | end`.
  `bin/frame storyboard place` puts them in; `storyboard check` fails with the fix when one
  is missing or misplaced; `storyboard edl` refuses an EDL without them.
- **The pipeline knows an insert is not speech.** Never tightened, never dropped as a flash
  frame, normalized to the speech format at cut time (size, fps, silent track if none),
  no caption, text, zoom or b-roll over it at compose time, its span muted for the
  dead-air and repeat checks, and `deliver` checks every series insert is in the edit.

## Steps

1. Engine: `series.ts` (schema, paths, create, insert rules, resolve), project `series`.
2. Engine: insert sequences, placement and checks, EDL, heterogeneous cut, compose, deliver.
3. CLI: `signature --project`, `series list|show|create|insert|uninsert|assign`, `storyboard place`.
4. App: series API, optional series at creation and on the project page, series panel on
   the Signature page, inserts in the storyboard view, prompts naming the series.
5. Skills and guide: `reel`, `signature`, `working-guide.md`.
6. Tests at each layer; `pnpm typecheck`, `pnpm test`.
