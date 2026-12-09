---
name: signature
description: Builds or updates the creator's editing signature — brand kit, styles, emotions, and rules extracted from reference reels they like. Use at onboarding, when no workspace/signature/signature.md exists, or when the creator shares a reel they like ("j'aime ce reel", a link, "ajoute cette référence", "change ma charte"). Every reel edit applies this signature.
---

# Signature — the creator's editing style

A reel is only publishable if it looks like its creator. The signature is what makes it so:
`workspace/signature/signature.md` (the rules) and `workspace/signature/tokens.json` (the
brand values a composition reads). No edit starts without it.

Talk in French, simply. The creator is not an editor: offer choices, never ask for jargon.

## Onboarding, in this order

Ask one block at a time and wait for the answer.

1. **Who and where.** Platform (Instagram reels by default), audience, the subject they talk about.
2. **Brand kit.** Colours (hex, or "the colours of my logo"), fonts, logo file. Offer two or three
   palettes when they have none. Save the logo in `workspace/signature/` and its path in `tokens.json`.
3. **Emotions.** What a viewer should feel: e.g. énergie, calme, humour, inspiration, expertise.
   Ask them to pick two at most; the second one breaks ties.
4. **References.** Ask for 2 to 5 reels they like, each with a sentence on what they like in it.
5. **Write and confirm** the signature (below), then show it back as a short list.

## Reading a reference

```bash
bin/frame ref add "<link or file>" --note "<what they like, their words>"
```

It downloads the reel (yt-dlp) or copies the file, and writes in
`workspace/signature/references/<id>/`: `video.mp4`, `sheet.png` (contact sheet), and
`reference.json` with the cutting rhythm (`cutsPerMinute`, `medianShot`; bursts of scene
changes closer than 0.5 s, like a glitch, count as one cut).

If the link fails, the command says so: ask the creator to download the video and drop the
file in the chat or the Signature page, then run `ref add` on the file.

Then, for each reference:

1. **Look at `sheet.png`.** Caption style (position, size, case, colour, word-by-word or
   by line), text cards, zooms and reframes, b-roll, colour grade, framing of the face.
2. `bin/frame frames <video> -t <times> -o <dir>` on the moments the note points to, and look.
3. `bin/frame transcribe <video> -o <dir>/transcript.json --lang fr` for the hook: what is said
   in the first 3 seconds, and how.
4. **Listen.** You cannot hear, so read the sound:
   `bin/frame listen <video> -o <dir>/listen.png --transcript <dir>/transcript.json`, then look
   at the spectrogram. Music shows as sustained horizontal bands, sound effects as short vertical
   strokes, a dramatic silence as a dark gap. `hitsOutsideSpeech` lists sharp sounds between
   words (likely sfx), `soundWithoutSpeech` the spans where only music or effects play,
   `loudnessPerSecond` the drops and build-ups. Rules on sound come from this, never from a guess.
   Say plainly what you could not tell (e.g. the kind of music).
5. Turn what you saw and read into **concrete, checkable rules** tied to the note. Not "dynamic", but
   "a cut or a zoom at least every 2 s (reference: 34 cuts/min)".
6. Propose the rules and ask, for each: garder, modifier, ou rejeter. Only kept rules are written.

## signature.md

Keep this structure. Every rule cites the reference it came from (`ref-…`) or `créateur`.

```markdown
# Signature de <prénom>

## Identité
- Plateforme, audience, sujet.
- Émotions : <1>, puis <2>.

## Rythme
- …

## Hook (3 premières secondes)
- …

## Sous-titres
- …

## Textes et animations
- …

## Cadrage et zooms
- …

## B-roll
- …

## À éviter
- …
```

## tokens.json

```json
{
  "colors": { "primary": "#…", "accent": "#…", "text": "#…", "background": "#…" },
  "fonts": { "title": "…", "body": "…", "captions": "…" },
  "logo": "workspace/signature/logo.png"
}
```

## Rules

- Never invent a preference: every rule comes from a reference note or from the creator.
- A rejected rule is not written, and not proposed again for the same reference.
- Updating a signature edits the matching section; it never rewrites the whole file silently.
- Show the final list of rules before saying the signature is ready.
