# Codebase Map

## Areas

- `packages/engine/` : la CLI `frame` — transcription, EDL, contrôles, signature, storyboard, composition, rendu, livraison.
- `packages/agent/` : lance Claude Code ou Codex en headless et normalise leurs événements.
- `apps/studio/` : l'app locale, `server/` pour l'API Hono, `web/` pour l'interface React.
- `skills/` : savoir-faire de montage lu par les deux agents ; `reel`, `signature` et `apply-feedback` pilotent le produit.
- `knowledge/` : guide des agents, règles du viral, formats de reel, philosophie motion, leçons de montage.
- `library/` : styles de cartes animées, gabarits HyperFrames, banque de b-roll et ses outils.
- `workspace/` : données de l'instance, ignorées par git.
- `video-projects/` : projets de l'ancien pipeline, gardés sur disque, hors git.

## Entry points

- App : `pnpm studio`, servie par `apps/studio/server/index.ts` sur `http://localhost:4300`.
- Moteur : `bin/frame <commande>`, défini dans `packages/engine/src/cli.ts`.
- Guide des agents : `knowledge/working-guide.md`, importé par `CLAUDE.md` et cité par `AGENTS.md`.

## Packages

- `@frame/engine` : opérations vidéo et modèle de projet sur disque.
- `@frame/agent` : runtime agent, un tour à la fois.
- `@frame/studio` : app qui dépend des deux autres.
