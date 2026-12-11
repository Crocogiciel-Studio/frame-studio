---
name: capcut-handoff
description: Sends a finished reel to the creator's CapCut account with the official CapCut plugin (Codex), as an editable draft — the edit on one track, the transparent animations above it. Opt-in only. Use when the creator asks to "envoyer dans CapCut", "ouvrir dans CapCut", or presses the app's « Ouvrir dans CapCut » button.
---

# CapCut handoff — the reel as a draft in the creator's CapCut

The creator finishes reels in CapCut with their own account. With the official CapCut plugin
(ChatGPT / Codex), you can put the reel there as an editable draft instead of handing them a
folder. The files then go to their CapCut account: they turned this on themselves, in
Signature → Intégrations. Never send anything otherwise.

## Steps

1. **Ask the engine**, for the version the creator named (the app's button says it, e.g.
   `--version v2`; `--version none` is the edit in progress). Without one, the engine takes the
   version kept, else the latest.
   ```bash
   bin/frame capcut prepare <slug> --version v2
   ```
   It refuses when the creator has not turned it on: say so in one sentence and offer the kit
   (`bin/frame kit <slug>`, button « Préparer le kit CapCut »). Stop there.
   Otherwise it builds the kit of that version if needed (each delivered version keeps its own
   edit in `versions/v<n>/source/`) and prints `version`, `title`, `tracks` (absolute paths, in
   track order) and `avoid`.

2. **Check you have the CapCut plugin's tools.** If you do not see them in this session, do
   not improvise another route (no web upload, no other service). Record it and explain:
   ```bash
   bin/frame capcut record <slug> --version <version> --failed "plugin CapCut absent de cette session Codex"
   ```
   Tell the creator, simply: the plugin is installed from the ChatGPT desktop app, in Codex
   mode, with the setup prompt of https://www.capcut.com/mcp/chatgpt, then signing in with
   their CapCut account; once done, they press the button again. Meanwhile the kit is ready.

3. **Build the draft** with the plugin, named after `title`:
   - `tracks[0]` (`montage`): the main video track, from 0:00, untouched.
   - `tracks[1]` (`animations`), when present: on a track **above**, from 0:00. It is a
     transparent MOV: it must stay transparent. If the plugin cannot keep the alpha, leave it
     out and say so — the creator can lay `animations.mov` from the kit themselves.
   - Nothing from `avoid`: no music, captions, effects or templates nobody asked for. The
     creator adds those in CapCut.

4. **Record what happened**, only from what the plugin answered — never assume it worked:
   ```bash
   bin/frame capcut record <slug> --version <version> --draft "<draft name>"
   bin/frame capcut record <slug> --version <version> --failed "<what the plugin said, in French>"
   ```

5. **Hand over** in two lines: the version and the draft's name, and « Ouvre CapCut (ordinateur ou Web) avec
   ton compte : le brouillon est là. » On failure: what went wrong, and that the kit is ready
   in the app.
