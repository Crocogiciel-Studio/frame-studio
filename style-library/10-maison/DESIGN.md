# Maison — Design Spec

> the workspace house style. Derived from `09-higgsfield` (same layouts, same motion
> language) with the accent swapped to the house brand yellow **#FFD935** and the
> supporting green tones warmed to amber to match. The reference frames in `references/`
> come from the Higgsfield source videos — they show the layouts and motion, not the
> final palette.

## Feel

Modern AI-tool creator energy. One neon-jaune accent carries the whole identity across
three different set moods (pale steel-blue studio, dark moody den, warm workshop).
Graphics feel like the product UI escaped into the room: frosted glass panels floating
in perspective beside the speaker, LED dot-matrix "boot" cards, staged text reveals
where words enter grey and flip to jaune. Fast but never frantic — text SNAPS, panels
DRIFT. Confident, techy, a little playful.

## The two editing registers (read before anything else)

The style has ONE visual identity (palette, type, textures) but TWO energy registers,
chosen by the format. Never mix them: a long-form edited like a reel exhausts, a reel
edited like a long-form puts you to sleep.

| | **LONG · 16:9** (YouTube, tutorials) | **SHORT · 9:16** (reels, TikTok, Shorts) |
| --- | --- | --- |
| Energy | SOFT — settle, breathe, hold | DYNAMIC — permanent motion |
| Beat density | 1 card every ~15-30s of speech | 1 new visual element every ~1-2s; every named thing is shown (software = interface, tool = card, number = counter) |
| Entrances | `expo.out` 0.45-0.6s, then DRIFT | `expo.out` 0.3-0.45s, `back.out` pops |
| Dead time | Allowed — the drift is enough | **Forbidden** — always a live element (typewriter, shimmer, counter) |
| Holds | 4-7s per card, outro 4-6s | 2-3s max, apart from the final CTA |
| Subtitles | Groups, or no subtitles | **Karaoke one word / ~300ms**, mandatory |
| Cuts | Hidden in the movement, match cuts | Hard, canvas alternation, flash cards |
| Cards | tier1 / tier2 from the main pool | `maison.soc.*` only |
| Reference | **Motion** section below | **Short formats** section at the end of the doc |

## Palette

| Token | Hex | Role |
| --- | --- | --- |
| `--jaune` | `#FFD935` | THE accent. Emphasis words, active states, kinetic type, tags. Sampled from refs. |
| `--jaune-soft` | `#FFE770` | Jaune on frosted glass (full jaune vibrates on light panels). |
| `--navy` | `#02060F` | tier1 canvas: step / thesis / stat cards. Near-black blue, never pure black. |
| `--olive` | `#141000` | tier1 canvas: stage/boot cards. Very dark warm amber + bokeh blobs. |
| `--cream` | `#F7F5C9` | tier1 canvas: money/kinetic typography cards. Pale butter. |
| `--charcoal` | `#17191C` | Text on cream. |
| `--grey-pre` | `rgba(255,255,255,0.38)` | The "pre-reveal" text state before the flip. |
| `--money-deep` → `--money-lite` | `#7A5C0E` → `#E6C230` | Vertical gradient for stat numbers on cream. |
| `--den` | `#19232A` | tier2 pill/PIP chrome tone. |
| `--warm-glow` | `#3A1E08` | Warm creep in a bottom corner of navy cards (the practical-light spill). |

Rules: jaune is the only saturated color anywhere. Backgrounds are one of exactly three
canvases (navy / olive / cream) — no other takeover background exists. White text on
dark, charcoal text on cream, jaune for the one emphasized thing.

## Typography

- **Display:** Garet Black (the creator's font system, Aug 17 — fallback Inter Tight 900
  while the Garet files are missing), ALL CAPS, condensed tracking
  `--track-caps: -0.05em` (= his -50 in Canva). Step titles run mega (220px single
  word). Kinetic floats run 54–84px.
- **Serif (2nd voice):** Instrument Serif, ideally italic, same condensed tracking.
  Cumulative titles, editorial connectors.
- **Eyebrow:** small caps, wide-tracked (`--track-eyebrow`, 0.34em) — "STEP 1:",
  "STAGE 2" — always above the big word, always subordinate.
- **Body:** Inter 400–600, sentence case, only inside documents/panels.
- **Mono:** JetBrains Mono for pills, tags, and anything UI-flavored ("CREATING THE
  ASSETS", location tags, prompt pills).
- Kinetic float text gets a dark rim (`--kinetic-shadow`) and a slight 3D perspective
  tilt (`--kinetic-tilt`) so it sits "in the room", not on the screen.

## Layout

- **tier1** — three canvases, all full-bleed opaque:
  - *Navy*: subtle diagonal streaks (`--streaks`) + warm glow creeping into the
    bottom-right corner (`--warm-creep`) + vignette. Content centered.
  - *Olive*: bokeh blobs (`--olive-bokeh`) + LED dot grid (`--dot-grid`). Content centered.
  - *Cream*: flat pale butter, charcoal type, content centered with generous air.
- **tier2** — transparent; graphics anchor beside the speaker's head (right side
  default, `--kinetic-tilt-l` variants for left). Never cover the center face zone
  (roughly x 620–1300, y 80–900). Lower-frame tags stay under y 930.
- Glass panels are tilted in perspective (`--glass-tilt`) with big soft shadows and
  rounded corners (`--radius`).
- Speaker PIP (screen-recording sections): rounded rect (`--radius-pip`), bottom-right,
  ~300px wide, with a jaune prompt pill beside it.

## Motion — LONG register (16:9)

> What follows describes the SOFT register of the long formats. For 9:16, see
> "Short formats" at the end of the document: same tokens, different energy.

Two speeds, always:

1. **SNAP** — text and panels enter fast (`expo.out`, ~0.45s): slide 30–60px + fade.
   Icon props and pills POP (`back.out(1.9)`).
2. **DRIFT** — while a glass panel is alive it floats slowly (`sine.inOut`, ~6s cycle,
   ±10px translate + ±1.5deg rotate). Text never drifts.

Signature moves:

- **The flip** — text enters at `--grey-pre`, snaps to white/jaune (`--dur-flip`,
  `power2.inOut`) as the next element arrives. Sequential items (lists, steps) each
  enter grey and flip when their successor appears. Never flip two things at once.
- **Dot-matrix resolve** — stage titles materialize from a sparse LED-dot shimmer to
  solid white with a faint jaune glow (opacity ramp + blur 8→0 + letter stagger).
- **Word-stagger montage** (cream cards): per-word tracking reveals, one mid-sentence
  word scale-emphasized, jaune confetti shards flying, motion-blur ghost trails.
- **Typed pill** — mono sublabels type on character by character after the title lands.
- Graphics **persist across camera cuts** and re-anchor — plan beats to outlive a cut.

Exits mirror entrances but faster (`--dur-out`) — slide + fade, no bounce out.

## Card kinds in this style

- tier1: step marker (navy mega-word), stage boot (olive dot-matrix), money kinetic
  (cream montage), thesis (navy multi-line), stat (navy jaune countup), quote (cream),
  overview steps (navy sequential list).
- tier2: kinetic float caps, numbered list, glass step panel, glass media panel, paper
  script card, location tags, icon pop, lower-third pill, caption slam, idea→money arrow.
- custom: speaker-PIP frame, jaune UI-highlight ring.

## Transitions

> Derived from filmstrip analysis of 36 sampled cuts across the three refs
> (`raw-media/maison-style-refs/transitions-analysis/`). The refs cut FAST
> (113-244 cuts per video) and almost never crossfade. The grammar:

- **The base cut is a hard cut, placed mid-action.** The refs hide cuts inside
  motion (cannon fires -> ball already flying; hand reaches -> object lands).
  When assembling: cut on the motion, not after it settles. This is the match
  cut — continuity of object/direction across an instant cut.
- **Punch-in jump cuts** on the talking head: instant scale steps (~1.07 per
  step), no easing, no blur. Energy without softness.
- **Graphics bridge cuts.** Props, pills, and panels persist across camera cuts
  and re-anchor; a moving graphic can carry the eye THROUGH a cut (match carry).
- **Panels move, the world doesn't.** For context swaps, a jaune-rimmed media
  panel slides in over the speaker instead of cutting away (panel slide), or
  the camera dives into the panel until it becomes the next scene (zoom through).
- **Section boundaries get the gate.** The olive dot-matrix boot card doubles
  as a chapter-turn shutter (dot boot gate).
- Motion spec: whips/slides are power3/expo, 0.4-0.9s; the swap always happens
  at the fully-covered or fastest moment; nothing "eases gently in".

Transition cards (`cards/transitions/`), 16 total, grouped by energy:

- **Whips (fast, blurred, camera-driven):** `tr-whip-pan` (one-world pan, blur
  peak, overshoot settle), `tr-spin-whip` (rotation carries through the cut),
  `tr-zoom-punch` (crash zoom + 1.5deg rotation kiss), `tr-flash-cut` (3-frame
  jaune pop, fastest move).
- **Cut-hiders (motion covers the swap):** `tr-match-carry` (prop bridge),
  `tr-punch-cut` (instant scale steps), `tr-glass-wipe` (frosted pane whip),
  `tr-type-wiper` (mega word as the wiper).
- **Reveals (masked, staggered — the AE hand):** `tr-venetian-slats` (staggered
  mask drop), `tr-circle-reveal` (iris from the click point),
  `tr-letterbox-crush` (the blink; heaviest, 1-2 per video).
- **Panel moves (the world is a window):** `tr-panel-slide` (b-roll comes to
  you), `tr-zoom-through` (dive into the panel), `tr-pip-expand` (window becomes
  the world), `tr-push-parallax` (depth push with shade + overshoot).

The AE tells baked into every card: motion blur on whips, overshoot-and-settle
landings, staggered masks, parallax depth, micro-rotations on zooms. Demo scene
planes inside each card stand in for real footage at assembly time.

## What NOT to do

- No second accent color. Ever. The brand blue does not enter this style.
- No pure-black backgrounds — navy `#02060F` or olive `#141000` only.
- No soft crossfades between elements; things snap or they drift, nothing "eases gently in".
- No static tier2 glass panel — if a panel lives longer than 2s it drifts.
- No jaune body text on cream (charcoal only; jaune is highlight pills/underlines there).
- No simultaneous flips; reveals are always staged left→right / top→bottom.
- No covering the speaker's face zone with tier2 content.

## Assembly rules — Maison's own recordings

> Established with the creator on the kiprun intro/outro edit (Aug 2026). These govern
> HOW beats are placed over his talking-head footage, on top of the card style above.

### Protect what's on screen

- **Never cover the videos/inserts the creator shows.** His edits often carry a vertical
  insert on the LEFT (UGC clips, screen recordings) — that insert IS the content.
  While an insert is up: tier2 pills go bottom-RIGHT, no takeovers, no reframe.
- Map the visual layout first (frame grid every ~5s) before placing anything: find the
  insert windows and the full-frame talking-head windows. Beats are placed per-window.
- His speaker position varies by multicam cut (center to center-right). Check actual
  frames before anchoring tier2 content — the library default (content right) usually
  needs the reframe below or a left-anchored variant.

### The reframe (his signature stage move)

When a beat needs room (lists, panels, banner) and he's too centered:

- **Pure lateral slide, NO zoom**: `x: -300px`, scale stays 1, `power2.inOut`, 0.7–0.85s.
  He keeps his natural size — zooming the reframe was tried and rejected.
- A **global navy scrim** lives at stage level (sibling of the video wrapper, above it,
  below the beats) and its opacity is driven by the MASTER timeline **in sync with the
  slide** (start it ~0.1s before the slide). Never put the scrim inside the beat: the
  beat fades in later and a light band flashes on the right first.
- Scrim gradient: `linear-gradient(90deg, transparent 0–36%, rgba(2,6,15,.55) 54%,
  rgba(2,6,15,.92) 70%, #02060F 80–100%)` — fully opaque before the slid video's right
  edge (1620px at −300). Video wrapper background: `#02060F`, transform-origin 50% 50%.
- Stage content sits right-aligned on the navy: mono eyebrow (30px, wide-tracked, jaune)
  on top, stacked items below (label 30px white@55% + value 58px Inter Tight 800 caps),
  entering grey-pre and flipping to jaune on their voice anchor, one at a time.
- **Return to full frame before the clip ends** (≥0.6s before the cut) so the edit
  joins the un-edited body cleanly.

### Punch-ins (youtuber energy)

- Instant scale steps `1.07–1.08` via `MT.set` — **no easing, no tween** (Higgsfield
  grammar). 2–3 per minute max, on emphasis phrases.
- Only during full-frame talking-head windows. Never during an insert (it would zoom
  the insert too), never during a reframe.

### Brand moments (Génération IA)

- The Génération IA banner is shown **as a glass panel beside him** when he says the
  name — never as a full-frame takeover (tried and rejected: "it would look weird").
- Panel spec: glass tilt, shot ~660×371 `object-fit: cover`, mono label under it in
  jaune, outline flips to `#FFD935` a beat after landing, then drifts.
- **Callback rule**: the same banner panel appears at BOTH mentions — end of intro
  ("I founded Génération IA") and outro. Same treatment, instant recognition.
- The Skool community screenshot (classroom) rides the same panel treatment;
  constrain the label to the image width (`max-width` + wrap) or the glass shows a
  grey slack strip beside the image.
- Name-card pill: `MAISON TISON` / `ex-Google & TikTok · Founder of Génération IA`,
  bottom-left, on his self-intro.

### Mechanics that broke and their fixes (don't relearn these)

- Overlapping beats must sit on **different `data-track-index`** — same-track overlap
  is invalid and the assembler won't warn loudly.
- `build-beats.mjs` writes the bg video src as `../../assets/clip.mp4` — fix to
  `assets/clip.mp4` (CLI runs from the project folder).
- The lint error `gsap_timeline_not_registered` on the assembled index.html is a false
  positive of the nested-master pattern (children live on `__beatTimelines`).
- Whisper transcription: French clips need `--language fr`; word timestamps are the
  anchor source for every beat start (beat enters 0.2–0.6s before the anchor word).
- No em dashes in on-card copy.

## Short formats (9:16) — the reels system · DYNAMIC register

Codified on 2026-08-16 from the reels (Da5cgNmoNDr, DZU-J9roH-O, Dba-jOyIbom) +
frame-by-frame deconstruction of nathanhodgson.ai and nick_saraev. The templates live in
`cards/social/` (1080×1920, ids `maison.soc.*`).

### Canonical layout — THE CARD (reference provided by Maison, Aug 17)

The format of his published reels, now mandatory:

- **Never the creator full-frame, not even for one frame.** The split is there from
  frame 1 and to the end.
- **Textured black background** (subtle concentric waves) across the whole frame.
- **His video in a rounded-corner card (~42px) on the LOWER THIRD**: the top of his head
  arrives roughly at the lower third of the screen (~y 1280/1920). His head stays small
  — never "a big head that hides everything".
- **Illustration zone on top (~58 %)**, rounded corners at the bottom, animated
  continuously from frame 1 (mascot, slam, cards…).
- **The karaoke lives in the black gap** between the two zones — never on the face,
  never on a card.
- **The cut-out head overhangs the edge of the card CLEARLY (~130px, reference: the
  published reel), zoomed framing, big face.**
  Two layers (video clipped by the card + unclipped cut-out) with STRICTLY identical
  transforms at every instant — any scale divergence doubles the image ("4 ears", v12 of
  the 26-08-17 reel).
- **Fixed head line.** Punch-ins/zooms on the card (bottom origin) are ALWAYS paired
  with a downward `y` translation that compensates the rise caused by the scale: the top
  of the head never crosses its line, so it never meets the karaoke. v14 reference: top
  zone 970px, base 1.28/y0, punch 1.33/y50, zoom 1.43/y150, karaoke top 985, head
  ~y1115.

### Audio editing rules (Aug 17 feedback)

- **Generous in-pads**: ~0.25-0.3s before the attack of a segment's first word. A word
  whose attack you miss ("Because" barely audible) is a botched cut.
- **Complete word endings**: +0.4-0.7s after the last word (long words like
  "professional", "install it" trail). Check the segment endings by ear (natural whisper
  on the window).
- **Repetitions: keep ONLY the last take** — it's always the best (golden rule). Check
  every long gap with a natural re-transcription: whisper merges takes and hides the
  repetitions.

### UI mockup realism

A reconstructed interface must LOOK like the real tool: Claude = official light theme
(cream background #FAF9F5, text #3d3929, orange logo #D97757, reply as real streaming
text), not a generic dark chat. Start from a real screenshot of the tool as a reference
before mocking it up.

### Canonical layout (historical)

- **The split screen is the reel's DEFAULT STATE** (confirmed on set, 2026-08-16: it's
  what lands for Nathan/Nick): illustration on top ~58%, speaker at the bottom ~40%,
  continuously. Full-frame speaker is the exception, reserved for the hook and the CTA.
  The top zone never empties between two illustrations: it chains.
- **Media on top ~58%** of the frame, 44px rounded corners at the bottom, mono source
  pill top-right. The 9:16 talking-head occupies the bottom (it is the base, not an
  overlay). Card: `soc.media.top`.
- Top-zone variants: A/B stack (`soc.compare.stack`), live chat (`soc.ui.chat-live`),
  view badges (`soc.proof.views`), profile card (`soc.proof.profile`).
- Persistent brand banner on top if a collab/tool is named (`soc.label.header`).
- End of reel: comment keyword in giant jaune (`soc.cta.comment`).

### Subtitles

- **Groups of 1 to 4 words, replaced as a block every 0.6-1.2 s** (settled by the
  creator on Aug 18 from his 6 published reels, measurements in
  `EditingOS-dist/formats/MESURES.md`). The group breaks on MEANING, not on word count.
  Bold white 64-66px, soft drop shadow, placed above the head line (top 985 with the
  head capped at ~y1115). Keywords prefixed `*` → jaune. (Replaces the word-by-word rule
  inherited from Nathan/Nick.)
- **Never on the face, never in front of anything** (creator's rule, Aug 17): a subtitle
  covers neither the face nor a visual element. If there's no room, it's the layout you
  adjust, not the rule.

### The 6 animation rules (derived from Nathan/Nick, non-negotiable)

1. **The animation shows the product in the act of DOING.** Typewriter = the tool is
   working, bar = installation, curve = growth, skeletons = the AI replying. Zero
   decorative animation.
1a. **The text NEVER covers the face** (creator's rule, Aug 17). All text (karaoke, CTA,
   titles) lives in the top zone or in the clear margins. If a section has no room off
   the face (final CTA), the split stays engaged and the text rises into the top zone;
   the karaoke cuts rather than overlapping the face.
1b. **ZERO DRIFTING in the top zone** (checked frame by frame on Nathan's: his
   typewriter advances on EVERY frame; confirmed on set Aug 17). Any card in hold
   carries a hold animation: a sweeping playhead, a blinking cursor, a looping shimmer,
   a slow zoom, a pulse, a blinking REC. If a card is still for more than ~0.5s, it's an
   editing bug.
2. **Never a raw screenshot.** Always: cropped to the line that matters, rounded
   corners, jaune outline, placed on a neutral background. The important UIs are
   REBUILT as a giant, readable HTML mockup.
3. **NO glare sweep.** (Removed on Aug 18 by request: "that veil that passes over the
   video, I don't like it, take it out of my style".) Card entrances live by the snap +
   the drift, never by a veil that sweeps.
4. **Always a live element** on screen while the creator talks (typewriter still going,
   cursor, drift, shimmer). Never a dead frame.
5. **Two typographic voices**: Inter Tight caps for the info, `var(--font-serif)`
   (Instrument Serif italic) for the dramatic connectors and cumulative titles
   (`soc.section.title-build`).
6. **On cream, emphasis is gold `#B8940F`**, never pure jaune (illegible). Jaune #FFD935
   lives on navy/black and in the highlights behind charcoal text.

### Sound design

The SFX follow the convention of `asset-library/sfx/README.md`: whoosh on the sweeps,
pop on the cards, click on the typewriter, riser before the peak moments, impact on the
massive keywords, ding on completions. `<audio>` clips synced to the animation's
timestamp, volume 0.12-0.25, voice always at 1.0. Short register: the major events
sound, never the karaoke swaps. Long register: section transitions only.

### Text behind the subject

u2net background removal (`pnpm exec hyperframes remove-background`) + title between the
background and the cutout. Recipe validated in `video-projects/demo-texte-derriere/`. On
a black background, add the subtle jaune halo behind the subject.
