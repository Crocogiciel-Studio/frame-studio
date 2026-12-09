---
name: apply-feedback
description: Applies a batch of comments the creator pinned on a version (timecode, optional frame zone, typed or spoken) and delivers the next version. Use when a message starts with "Retours sur v<n>", or the creator asks for changes on an existing reel.
---

# Apply feedback — one batch, one new version

The creator comments the preview in the app: each comment has a time, sometimes a zone of the
frame (`x,y,w,h` in fractions, from the top-left), and a text (a voice note is transcribed).
The batch arrives as one message. Apply it as a whole into **one** new version.

## Steps

1. **Look before acting.** Extract the frames listed at the end of the message and look at
   each one, with its zone: the zone is what the comment is about ("ce texte", "là").
2. **Restate** in the chat, one line per comment, what you will change — in their words, not
   yours. If a comment is ambiguous and looking does not settle it, ask that one question and
   apply the rest.
3. **Change only what is asked**, at the right stage:
   | Comment about | Change |
   | --- | --- |
   | a cut, a sentence to drop or keep, the length, the order | `storyboard.json` (back to `draft`: say they must re-validate), then the speech edit |
   | a caption, a word, the emphasis | `edit.json` → `captions` |
   | a text on screen, the hook text | `edit.json` → `texts` |
   | a zoom, the framing, the face position | `edit.json` → `zooms` / `framing` |
   | an image, a b-roll | `edit.json` → `broll` (`insert-broll` skill) |
   | sound, volume | the speech edit, then `deliver` masters again |
4. **Re-run the checks of every stage you touched** (see the `reel` skill), then
   `bin/frame render <slug> --quality standard` and `bin/frame deliver <slug>`.
5. **Answer** with the new version and, for each comment, done or why not.

## Rules

- Never edit or delete an earlier version: versions are append-only.
- A comment that changes the story (drop a sequence, reorder) sends the storyboard back to the
  creator for validation before you re-edit.
- Times in comments are on the commented version's timeline; map them through
  `versions/<v>/transcript.json` to the words, then to `edit.json` / the EDL.
