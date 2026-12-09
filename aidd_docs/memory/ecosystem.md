# Ecosystem

```mermaid
flowchart LR
  Agent([Agent])
  App([App])
  GitHub["GitHub · vcs.md"]
  Claude["Claude Code CLI"]
  Codex["Codex CLI"]
  ElevenLabs["ElevenLabs Scribe"]
  Stock["Pexels · Pixabay · Unsplash"]

  Agent -- cli --> GitHub
  App -- cli --> Claude
  App -- cli --> Codex
  Agent -- http --> ElevenLabs
  Agent -- http --> Stock
```

## Services

- Claude Code ou Codex : le coding agent qui pilote le montage, lancé en CLI headless.
- ElevenLabs Scribe : repli de transcription, clé `ELEVENLABS_API_KEY`, optionnel.
- Pexels, Pixabay, Unsplash : stock pour le b-roll, clés optionnelles, chaque fetch est mis en cache dans `asset-library/`.
