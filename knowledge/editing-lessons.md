# Editing lessons

Defects that shipped once. Each rule here was paid for; read before building an edit.

## Three edit-prep traps, paid for on Sep 2

**An EDL is not necessarily chronological.** On a long video edited here, the main rush's
EDL jumps backward at shot 219: a take re-recorded later is put back in its place in the
argument. A re-edit that sorts shots by source time silently undoes that work — and drops
along the way everything that depended on the order. Never sort; merge only shots that are
**adjacent in the EDL and contiguous in the source** (`0 <= gap < merge-gap`).

**Detecting sentences said twice does not work on the full transcript.** Whisper, reading
the whole file, merges a repeated sentence into a single occurrence. The three retakes the
creator had heard by ear were all absent from the global transcript and all present in an
isolated window. You have to split the edit into 8–14 s windows, transcribe each chunk on
its own, and do **two passes of different sizes**: whisper is not stable with respect to
window length. Definitely not `-ml 1 -sow`, which re-decodes and makes the retakes vanish.

**An edit can straddle two rushes.** A CTA edited here assembled two different clips; its
EDL describes the decibel pass applied to that assembly, not to a rush. Treating it as a
single source cut exactly the passage that had to be kept. Before reusing an EDL, check
what it is the EDL of.

## Never put `<!DOCTYPE html>` at the top of a composition

Measured on Sep 2, two renders of the same chapter one character apart: with the
declaration, `data-composition-src` loads nothing and **every sub-composition disappears** —
no error at render time, no warning at lint. Without it, they come back. I had added it to
silence a linter warning on `index.html`; it made six animations invisible in a master that
otherwise passed autoverify 20/20.

Method corollary: **autoverify does not see what is missing from the image.** It checks the
sound, the sentinel words, the end of speech. A shot that should have carried an animation
and doesn't is invisible to it. Only the contact sheet, looked at in full, catches that.

## A master does not start on a black frame

The concat demuxer does not always start the video stream at zero: on an assembly edited
here it started at `start_pts=164` (10.7 ms) while the audio was at 0. A player parked at
t=0 then has no frame to show and displays black — a real defect, shipped in two masters in
a row before it was spotted.

No standard remux fixes it: `-avoid_negative_ts make_zero` makes it worse (164 → 492),
`-muxdelay 0 -muxpreload 0`, `-copyts` and an audio re-encode leave it as is. What works,
without re-encoding the video, is the bitstream filter: `-bsf:v setts=ts=TS-<start_pts>`.
`bin/frame master` reads the video's `start_pts` and brings it back to zero on its own.

**And a cover must OVERLAP what follows it.** An overlay that stops at the edge of a card
lets the screen show through during the card's fade-in — 0.4s, about a dozen frames, more
than enough to read what you meant to hide.

## Flash-frame cleanup is a FINAL pass, not a pre-filter

A "flash frame" is a shot too short to read — two of them, 0.12s and 0.33s, survived all
the way to the shipped master, taken from two unrelated places in the rush. Two method
mistakes not to repeat:

**The criterion.** "Carries no word from the transcript" does not work: the transcript
covers almost the whole timeline, so a 0.12s flash frame necessarily overlaps a word. The
criterion that works is geometric — under 0.6s **and** isolated in the source (no edit
neighbor extends it, gap > 0.4s on both sides). Under 0.3s, a flash frame no matter what.

**The timing.** Filtering before the exclusions and the merge is not enough: both of those
RE-CREATE flash frames (a cut leaves a stump, a block boundary falls in the middle of a
take). You have to go back over it at the end, in a loop — removing one flash frame can
isolate another — and over **all** the EDLs, including the ones built by another script.
Eleven flash frames survived the first approach.


## Cuts too tight lose words — a creator's first reel, Dec 9

The first reel cut on whisper's word edges with 0.25 s of breath at -36 dB: words were
clipped at nearly every cut. Word timestamps mark where the word was heard, not where it
stops ringing; French endings trail off under the threshold. Now: 0.1 s / 0.25 s handles
around every storyboard sequence, silences detected at -42 dB for at least 0.35 s, 0.4 s of
breath, and no cut that would leave a piece under 0.6 s. A slightly slow cut is invisible;
a clipped word is not.
