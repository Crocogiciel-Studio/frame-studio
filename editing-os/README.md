# Frame Studio

A live visual operating system for the Video Automation workspace. The filesystem is
the source of truth: a single Node process scans `video-projects/`, `style-library/`,
`asset-library/`, and git state on demand, holds one in-memory snapshot, and serves a
dark mission-control UI. No database, no build step, no new package dependencies (node
builtins only).

## Run

```bash
node editing-os/server.mjs        # http://localhost:4200
PORT=4300 node editing-os/server.mjs   # override the port
```

The server never auto-increments. If 4200 is taken it prints a message naming the port
and exits. It warms one snapshot at startup and logs the scan time (about 50 to 100 ms
for 75 projects on the M4 Pro). The snapshot is reused for 60 seconds; the Refresh
button forces a rescan (`POST /api/rescan`).

## Views

- Mission Control (`#/`) - summary strip (projects, with-renders, stale renders, render
  disk) plus a card grid. Each card has a 9-segment pipeline rail, family and archetype
  badges, newest-render age, and a stale flag. Client-side filters: search, family,
  archetype, minimum reached stage, stale-only, hide-utility (default on), and sort.
- Project Detail (`#/project/<slug>`) - absolute path with Copy and Reveal in Finder,
  per-stage rows with evidence, a renders table with per-file stale flags, and NOTES.md
  rendered as markdown-lite.
- Studio (`#/studio`) - an 8-bit pixel-art office of the five pipeline agents; see the
  Studio section below.
- Libraries (`#/libraries`) - style rows with palette swatches and fonts, plus asset
  registry counts and a registry-staleness banner.
- Activity (`#/activity`) - branch, dirty count, last 20 commits, 30 most recently
  modified project files.

## Studio

The Studio (`#/studio`) is a bright, lived-in 8-bit co-working office (warm cream walls,
wood-plank floor, sunny daylight windows, plants, bookshelf, whiteboard, kitchenette, and
a wall clock) that shows the pipeline agents as characters at five desks. Everything is
drawn on one HTML5 canvas (logical 640x360, integer-scaled, no external images or fonts).
The roster is fixed:

- Snip - Silence Editor (cut-silences), green
- Redo - Mistake Editor (cut-mistakes), amber
- Vera - Verifier (verify-cuts), purple
- Mo - Motion Designer (motion-graphics), blue
- Scout - B-roll Scout (insert-broll), orange

Status detection is server-side (`GET /api/agents`, see STUDIO_CONTRACT.md). It reuses
the same 60 s snapshot as the rest of the OS, then re-stats only the winning evidence
file per agent plus the session directory. Each agent is attributed the newest evidence
mtime of its own pipeline stage across all projects (verify excludes the clean.mp4 proxy
so a fresh editor render does not light the verifier). The age of that artifact maps to a
tier: working (15 min), winding-down (2 h), or idle. A recent Claude session touching the
workspace turns the office lights on (full bright daytime); with no recent session the
lights go to a dimmer, warm after-hours mood that stays clearly readable. Working agents sit and type at a lit desk with a
floating project tag; winding-down agents sit and occasionally stretch or sip; idle agents
stroll the whole office floor on varied routes (along and behind the desk row, to the water
cooler, couch, window, and across the middle), spread apart with light separation so they
never bunch up, with only brief pauses and the occasional short couch sit, cooler sip, or
look out the window. Each desk chair and mousepad is tinted its owner's accent color, so an
empty seat still reads as that agent's. Status changes are smooth: an agent starting work
walks to its desk and sits rather than snapping there. The canvas rAF loop stops when Studio is not the active route or the tab
is hidden, and the topbar shows a pulsing dot on the Studio nav item when any agent is
working (a single 30 s global poll).

Dev force param: append `?force=<id>:<status>[,<id>:<status>...]` to the URL to override
just the status of named agents for screenshots and tests, for example
`?force=silences:working,motion:working`. Invalid ids or statuses are ignored, and no real
project files are ever touched. A forced agent with no project shows a demo tag. The
standalone preview `?fixture=1` renders canned data with no server, and `?fixture=1&lights=off`
previews the dimmer after-hours look.

## How stage detection works

Nine stages in fixed order: source, transcript, silences, mistakes, verify, motion,
broll, render, delivered. Each resolves to a status (`done`, `partial`, `unknown`,
`n-a`) with evidence files. Evidence comes in two tiers:

- Direct - an artifact written by that stage (a `.silence-edl.json`, an `approved-cuts.json`,
  a render mp4). Highest confidence.
- Proxy - a file that implies the stage ran without being its own output. The main proxy
  is `assets/clean.mp4`: its existence marks source, silences, mistakes, and verify as
  done even when the per-stage artifacts were not kept.

Detection is stat-driven. JSON transcripts are sniffed by reading the first 16 KB and
testing for a `"words"` key (widened from 4 KB because real ElevenLabs transcripts put
`"words"` about 7 to 11 KB in). Media files are never opened or read.

## Known limitations

- Verify is proxy-only today. No direct verify artifact is written to disk yet, so a
  clean render is the strongest signal. If a `verify-report.md` or `*.verify.json` ever
  lands it becomes direct evidence automatically.
- B-roll has not completed on any project, so that stage reads unknown or n-a everywhere.
- Registry staleness is heuristic: the style registry is flagged stale when its mtime is
  older than the newest `style-library/*/style.json`. It does not re-derive card counts.
- Archetype can read `unknown` for hand-built graphics projects that have an `index.html`
  but no `_gen*.mjs` and no `cards/` dir. Motion still detects correctly; the badge is
  just conservative.
- Reveal in Finder runs `open -R` and only works on the host machine. Paths are confined
  to the workspace root (400 outside root, 404 if missing).

## The hub — a single link to bookmark

`http://localhost:4200` gathers everything you need day to day:

| Tab | What you do there |
| --- | --- |
| Mission Control | the projects in progress, the thumbnail of their latest render, their state |
| Studio | the agents at work |
| Libraries | the style library, with access to the preview galleries |
| Activity | what moved recently |

The review no longer has its own tab: you enter it **through the project**. Opening a
project shows its latest render, and "Make changes" leads to the frame-by-frame review of
that render. One less spot in the menu, one less path to choose.

### Launching the hub

Double-click `editing-os/Frame Studio.command`: it starts the server if it isn't already
running, then opens the hub in the browser. **Leave the Terminal window open** — it's what
runs the hub. Closing it stops the server, and the bookmark stops responding.

Command-line equivalent: `pnpm run os`.

### A project's state, not its steps

The grid shows **a plain-English state** — to start, editing, ready for review, needs
re-render, delivered — and no longer the 9-stage rail. On the home page you're looking for
"where is this video at", not which agent wrote which file. The detailed rail, with its
on-disk evidence, stays on the project page, where you actually go looking for that level
of detail.

Same logic for naming: a card's title **is** the prettified slug, so showing it with the
slug meant writing the same thing twice. The card shows the title and the **folder date**
(`YY-MM-DD-`) spelled out; the slug stays visible on the project page, in the path. The
family badge ignores that date prefix — otherwise every project from the same year fell
into a "26" family, which groups nothing — and disappears when there's only one family to
tell apart.

### The render thumbnails

Every Mission Control card shows a frame extracted from the latest render: five vertical
reels all look alike as long as you only see a slug. On hover, the thumbnail switches to a
2.4 s animated loop.

Both are produced by ffmpeg on first request (`GET /api/thumb/<slug>`, `?kind=loop` for
the loop) and cached in `editing-os/.cache/thumbs/`, keyed by `(file, mtime)`: a new
render produces a new key, there is never anything to invalidate by hand. The cache is
gitignored and regenerates itself.

The grid also filters **by format** — vertical, horizontal, square. The format comes from
the dimensions of the latest render, probed once by ffprobe in the background after the
scan (`.cache/media-info.json`): the scanner itself still opens no media file. A project
whose format is not yet known only appears under "all formats".

### The Review view

The render offered by default is the **most recent master** (`-master.mp4`): it's the one
you watch to sign off, since it carries the publication audio level. When a fresher draft
exists, the project page flags it instead of letting you believe you're watching the
latest state of the edit.

`review.html` is generic and lives in the hub: one file for all projects, called with
`?project=<slug>&render=<file>`.

### One project, several deliverables

A project is not a video, it's a **shoot**. From one rush come four or five ads; from one
YouTube video come several vertical formats. `26-08-17-demo-3d-maison` already showed it:
three compositions, three renders, three different videos.

So the hub groups renders by **deliverable** (`lib/deliverables.mjs`). The deliverable is a
render's base name once the suffixes that only denote a version are removed: `-v3`,
`-master`, `-draft`, a timestamp. When the project has a `compositions/` folder, the
composition's name is authoritative — it's what produced the render.

    reel-v19-master.mp4  ┐
    reel-v19.mp4         ├─ deliverable "reel", 3 versions
    reel-v17.mp4         ┘
    b-comparatif.mp4     ── deliverable "b-comparatif", 1 version

What this changes:

- **The project page** lists the deliverables with their thumbnail; clicking one switches
  the player, and the actions apply to that one.
- **A render targets its composition**: `-c compositions/<deliverable>.html` to
  `renders/<deliverable>-draft.mp4`, never a single `draft.mp4` that two ads would
  overwrite each other in.
- **Pruning keeps the 3 most recent of EACH deliverable.** That's the reason for
  everything above: "keep the 3 most recent of the project" on a folder that carries five
  finished ads would throw away two.

### The HyperFrames Studio, embedded (`#/edit/<slug>`)

The hub has **no** editor of its own. It opens the project's Studio and mounts it
full-frame, under a bar that leads back to the project and the review.

Why not write one: the Studio already does everything, and better — one track per element
with **per-property keyframes** read from the GSAP timeline, razor, snapping, an audio
mixer with server-side waveforms, inspector, layers, lint, export. And above all it
**writes to source** through a transactional API (`file-mutations/patch-element`) that
snapshots into `.hyperframes/backup` before every write and rolls the batch back if a file
resists. Verified at runtime: timing (`data-start`, `data-duration`) and geometry (CSS
`translate` property, the same trick described further down) do land in the file.

`editing-os/lib/studio.mjs` handles the lifecycle, with three measured constraints:

- **It survives the hub** (`detached`, PPID 1), so it cannot live in `jobs.mjs`: an action
  there blocks the project until the process exits, and an open Studio would forbid render
  and verification.
- **No CORS headers**: the hub's browser will never read its API. Everything goes through
  the server. On the other hand it displays in an iframe with no obstacle (no
  `X-Frame-Options`, no CSP).
- **400 to 600 MB per open Studio** (it launches its own Chrome pool). Hence the cap of 3
  and closing the oldest.

Discovery is done by probing `GET /__hyperframes_config` over ports 3900-3999 — the exact
window the CLI scans — and not by reading its session files: an orphaned Studio is
invisible there while it eats its memory.

Three things to know while using it:

1. **Opening the Studio modifies the files**: it rewrites `data-hf-id` attributes into
   them. It's benign, but the hub takes a snapshot into `.backup/` just before, as for any
   write.
2. **A Studio launched by hand on another port is invisible to the hub** (3002 by
   default). Two Studios would then coexist for the same project.
3. **A render launched from the Studio escapes the hub**: it bypasses the "one render at a
   time" rule and produces a timestamped name (`<project>_YYYY-MM-DD_HH-MM-SS.mp4`) that
   doesn't file under the right deliverable. To render, prefer the project page's actions.

What the hub keeps, and the Studio ignores: the view of all projects and their
deliverables, the timestamped review that becomes a brief for the editor, and the pipeline
actions.

### Running the pipeline from the hub

The project page carries an **Actions** panel, sorted into two moments — and every button
says what it does, because "render" is not enough to finish a project:

- **During editing**: `Draft render + verify` (the common gesture), `Draft render only`,
  `Lint`, `Verify`.
- **To publish**: `Finalize` — publication-quality render, then audio master at -14 LUFS /
  -1 dBTP, then verification of that master, in one go. It's the `-master.mp4` file
  produced there that you send.

The publication path forces **`--quality high --video-bitrate 12M`**, i.e. ~60 MB for 44 s
of vertical. Measured on the reference reel: a draft render comes out at **547 kbps** of
video at 1080x1920, a standard at 1.8 Mbps. 550 kbps is very low — it shows first on the
**dark gradients**, which are exactly the background of the style guide. And the platforms
re-encode on top: a poor source comes out worse than it went in. Settings overridable per
project in `meta.json`:

```json
"fps": 30,
"render": { "quality": "high", "videoBitrate": "12M" }
```

The `fps` is read at the root of `meta.json` (that's where the format scaffolds declare it)
or in the `render` block. It mostly lives **in the composition** — `data-fps="30"` on the
root — so that a render launched by hand from the terminal produces exactly the same file
as the button. `Standard render only` and `Master + verify` stay available to pick the
sequence back up partway through.

The command's output scrolls in the page, step by step, and the project redraws itself at
the end — a draft reel render takes ~60 s, so what was expensive wasn't the wait but the
round trip to the terminal, and having to remember to run the verification afterward.

Two guardrails: the action list is **closed** (`lib/jobs.mjs`, no command built from the
URL, no shell — `spawn` with an argument array), and **only one render runs at a time** on
the machine, since a render already occupies six Chrome workers. An action already in
progress is picked back up on display if you return to the page.

`GET /api/actions` · `POST /api/run {slug, action}` · `GET /api/job/<id>?since=<n>`
· `POST /api/job-stop/<id>`.

### Review feedback, in the project

The review interface saves every note in `video-projects/<slug>/review/<render>.json`, one
file per render — notes on v17 make no sense on v18, the timecodes have moved. Any session
reads them without copy-paste, and they survive a browser change. The grid shows an "n
feedback" badge as long as they aren't marked handled; the project page lists them with
their timecodes.

localStorage stays as a safety net, but it's the project file that is authoritative.

### Pruning the renders

A reel edited over 19 versions leaves 19 MP4s in `renders/`. A project's Renders panel
offers **"Keep only the 3 most recent per deliverable"** as soon as there's something to
prune. Three protections, always:

- the **other deliverables**: the count is done deliverable by deliverable, never on the
  project's pile of renders;

- the **masters** (`-master.mp4`), which are often older than the latest draft but are the
  published file;
- `renders/final/`, the delivery.

Nothing is deleted: the files go to the **system Trash**, and the interface lists by name
what will move before asking for confirmation. Nothing is ever pruned automatically — a
render you thought was stale is sometimes the one you were about to publish.

`GET /api/prune/<slug>?keep=3` returns the plan without touching anything;
`POST /api/prune {slug, keep}` applies it.

### The `/workspace/` route

`review.html` lives in the project, not in `public/` — so the server exposes it via
`/workspace/<path relative to the root>`, confined to the workspace root.

This route **supports Range requests**, and that is not optional: without them a video's
progress bar doesn't respond and frame-by-frame navigation is impossible. It's the same
reason `python -m http.server` is forbidden for previewing a render (see CLAUDE.md).
