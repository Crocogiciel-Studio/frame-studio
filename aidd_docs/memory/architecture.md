# Architecture

## Stack

- TypeScript sur Node, monorepo pnpm : `packages/engine`, `packages/agent`, `apps/studio`.
- HyperFrames : vidéo native HTML animée avec GSAP, rendue par Chrome headless puis FFmpeg.
- FFmpeg et ffprobe : coupes, concat, loudness, `silencedetect`, détection de plans, vignettes.
- whisper.cpp : transcription locale mot à mot, modèles téléchargés dans `models/`.
- yt-dlp : récupération des reels de référence.
- App : serveur Hono lié à `127.0.0.1`, interface React construite par Vite.
- Libraries: zod pour tout schéma sur disque ; pas de base de données, pas de framework d'état côté web.

## Config

- Variables optionnelles déclarées dans `.env.example` : `FRAME_AGENT`, `FRAME_WORKSPACE`, clés de b-roll.

## Decisions

- L'agent décide, le moteur exécute : toute opération vidéo est une commande `bin/frame` testée qui sort du JSON.
- Un seul agent par instance, Claude Code ou Codex, choisi par `FRAME_AGENT` ou détecté.
- L'agent tourne en CLI headless, un tour par message, la session reprise via le CLI.
- L'agent tourne toujours depuis la racine du repo, pour charger `skills/` et le guide.
- Les skills vivent dans `skills/`, liés vers `.claude/skills` et `.agents/skills`.
- Le filesystem est la seule source de vérité : `workspace/` contient la signature et les projets.
- Le storyboard n'est validé que par le bouton de l'app ; une empreinte invalide toute modification ultérieure.
- Les versions sont en ajout seul : `versions/v<n>/` n'est jamais réécrit.
- La transcription passe par l'interface `Transcriber` ; Parakeet pourra s'y brancher.

## Constraints

- Une EDL se joue dans l'ordre du tableau, jamais triée par temps source.
- Aucune vidéo ne quitte la machine ; seul yt-dlp télécharge des références. Exception sur option du créateur : le plugin CapCut officiel (Codex) envoie le kit vers son compte CapCut.
- Pas de `<!DOCTYPE>` dans une sous-composition ; l'`index.html` racine en exige un.

## Gotchas

- Whisper étire les mots sur les pauses : la passe d'alignement de `transcribe` les recale.
- Whisper fusionne une phrase dite deux fois sur un transcript global : chercher les reprises par fenêtres de 8 à 14 s.
- Le concat FFmpeg peut décaler le flux vidéo et donner un premier frame noir ; `frame master` le recale.
- Toute police d'une composition a besoin d'un `@font-face`, sinon `hyperframes lint` échoue.

## Flow

```mermaid
flowchart LR
  UI[apps/studio] --> Agent[Claude Code ou Codex]
  Agent --> Frame[bin/frame]
  Frame --> FFmpeg
  Frame --> Whisper[whisper.cpp]
  Frame --> HyperFrames
  Frame --> Workspace[workspace/]
  UI --> Workspace
```
