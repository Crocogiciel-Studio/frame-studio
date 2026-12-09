# SFX — the Maison style's sound design

Real pack provided on set on 2026-08-17 (his usual editing sounds). The file names are
ROLES: to change a sound, replace the file and keep the name, nothing else moves.

## Sound ↔ animation mapping (style convention)

| File | Length | Source | Triggers on | Volume |
| --- | --- | --- | --- | --- |
| `whoosh.wav` | 0.64s | Whoosh | glare sweep, off-screen wipe, whip transition, split opening | 0.2 |
| `pop.wav` | 0.75s | Plop | pop of a card/pill/badge/logo (`back.out`) | 0.2 |
| `click.wav` | 0.14s | Mouse Click | send click, selection, subtle flip | 0.15 |
| `typing.wav` | 6.5s | keyboard | typewriter (match `data-duration` to the typing duration) | 0.15 |
| `shutter.wav` | 0.83s | CameraShutter | punch-in jump cut, freeze frame | 0.18 |
| `cash.wav` | 3.3s | Cash | number/counter landing, deliverable revealed (Finder), win | 0.15 |
| `impact.wav` | 3.5s | Boom Cinematic | massive keyword slamming (CTA), hook slam | 0.22 |
| `riser.wav` | 5.3s | Riser | build toward a peak moment (start ~1.3s before the impact, trim via data-duration) | 0.15 |
| `horloge.wav` | 9.6s | Clock | waiting, countdown, tension (short ambient loop) | 0.10 |
| `buzzer.wav` | 2.9s | Wrong Buzzer | rejection, error, "neither X nor Y" (trim 0.5s via data-duration) | 0.13 |
| `whoosh-2.wav` | 0.67s | Whoosh variant | alternate with whoosh.wav when two wipes follow each other | 0.2 |

## Rules

- `<audio>` clips: `data-start` = timestamp of the underscored animation, `data-duration`
  to trim the long sounds, a dedicated `data-track-index` (≥ 10).
- The voice stays at 1.0. Never an SFX above 0.25.
- LONG register: rare SFX (section transitions). SHORT register: every major visual event
  can sound, never the karaoke swaps.
- No more than 2 simultaneous SFX.
