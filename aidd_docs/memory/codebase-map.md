# Codebase Map

## Areas

- `.claude/skills/` : les agents de montage et les références HyperFrames et GSAP, la partie à garder.
- `scripts/` : transcription, validation des beats, vérification, master, fetch d'assets.
- `editing-os/` : dashboard web hérité, candidat à la réécriture.
- `style-library/` : styles de cartes de motion graphics, index dans `style-library/registry.json`.
- `style-templates/` : squelettes de projets clonables, dont les trois formats de reel.
- `formats/` : spécifications des formats de reel standard.
- `asset-library/` : base locale de b-roll, logos, captures, index dans `asset-library/registry.json`.
- `video-projects/` : un dossier par tournage, rushes et rendus ignorés par git.

## Entry points

- Dashboard : `pnpm run os`, servi par `editing-os/server.mjs`.
- Transcription : `pnpm run transcribe <fichier>`.
- Vérification d'un rendu : `pnpm run verify --project <slug>`.
- Master : `pnpm run master --project <slug>`.
- Rendu : `pnpm exec hyperframes render` depuis le dossier du projet.
