# Ecosystem

```mermaid
flowchart LR
  Agent([Agent])
  App([App])
  GitHub["GitHub · vcs.md"]
  Claude["Claude Code CLI"]
  Codex["Codex CLI"]
  Stock["Pexels · Pixabay · Unsplash"]
  Social["Instagram · TikTok"]

  Agent -- cli --> GitHub
  App -- cli --> Claude
  App -- cli --> Codex
  Agent -- http --> Stock
  App -- cli --> Social
```

## Services

- Claude Code ou Codex : le coding agent qui pilote le montage, lancé en CLI headless ; chacun s'authentifie avec son abonnement.
- Instagram et TikTok : reels de référence récupérés par `yt-dlp`, fragile ; en cas d'échec l'utilisateur dépose le fichier.
- Pexels, Pixabay, Unsplash : stock pour le b-roll, clés optionnelles, chaque fetch est mis en cache dans `library/assets/`.
