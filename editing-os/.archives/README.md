# What was replaced

## `editeur-maison.js` — the hub's visual editor (Aug 19 → Aug 20)

A homegrown property editor: playable scene, track timeline inferred from the elements'
roles, inspector, writes to source.

**Replaced by the HyperFrames Studio**, which already did all of that better: per-property
keyframes, razor, snapping, an audio mixer with server-side waveforms, lint, export — and a
transactional write API that snapshots before every change and rolls the batch back on
failure.

Two findings from this version deserve to survive; they are documented in the README and
CLAUDE.md:

1. The engine, in an iframe, **stamps** fake `data-start` onto elements that don't have
   one. Reading them invents clips; writing them makes the element disappear from the start
   of the video at render time.
2. The CSS properties `translate` and `scale` are independent of `transform`, so they
   compose with the GSAP animation instead of overwriting it. That's the very trick the
   Studio itself uses.
