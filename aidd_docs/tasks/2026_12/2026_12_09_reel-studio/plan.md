---
objective: "Un créateur colle ses références, dépose ses rushes, valide un storyboard et exporte un reel 9:16 publiable monté par Claude Code ou Codex depuis une app locale."
status: implemented
---

# Plan: Frame Studio, monteur de reels piloté par agent

Source: [2026_12_09-reel-studio-prd.md](../2026_12_09-reel-studio-prd.md)

## Phases

| #   | Phase | File | Depends on |
| --- | ----- | ---- | ---------- |
| 1   | Nettoyage et nouvelle structure | [`phase-1.md`](./phase-1.md) | none |
| 2   | Moteur : CLI `frame` déterministe | [`phase-2.md`](./phase-2.md) | 1 |
| 3   | Runtime agent Claude Code / Codex | [`phase-3.md`](./phase-3.md) | 1 |
| 4   | App Studio : projets, rushes, chat, preview | [`phase-4.md`](./phase-4.md) | 2, 3 |
| 5   | Signature de montage et références | [`phase-5.md`](./phase-5.md) | 4 |
| 6   | Workflow reel : étude, storyboard, montage contrôlé | [`phase-6.md`](./phase-6.md) | 5 |
| 7   | Retours épinglés et versions | [`phase-7.md`](./phase-7.md) | 6 |
| 8   | Export, master et documentation | [`phase-8.md`](./phase-8.md) | 7 |

## External sources

| URL | What it settled |
| --- | --------------- |
| https://developers.openai.com/codex/skills | Codex lit les skills dans `.agents/skills` du repo : un dossier `skills/` partagé, lié depuis `.claude/skills` et `.agents/skills` |
| https://huggingface.co/nvidia/parakeet-tdt-0.6b-v3 | Parakeet v3 couvre le français avec timestamps par mot : candidat d'adaptateur, whisper.cpp reste le défaut |
| https://hyperframes.heygen.com/llms.txt | HyperFrames rend du HTML + GSAP en MP4 de façon déterministe : gardé comme moteur de motion |

## Impact

| Category | Verdict and evidence | Handled in |
| -------- | -------------------- | ---------- |
| runtime | FFmpeg, Chrome, whisper.cpp, yt-dlp et la CLI `claude` ou `codex` requis sur la machine ; vérifiés par `frame doctor` | 2, 5 |
| regression | aucun test dans le repo ; le dashboard `editing-os/` est abandonné, pas migré : risque nul pour l'usage visé | 1 |
| architecture | trois briques remplacent le dashboard : moteur CLI (mains), agent (cerveau, via skills), app (UI + état disque) | 1, 2, 3, 4 |
| documentation | `README.md`, `CLAUDE.md`, `AGENTS.md` et la mémoire `aidd_docs/memory/` décrivent l'ancien repo | 1, 8 |

## Rules

| Rule | Why it applies |
| ---- | -------------- |
| Le transcript mot à mot pilote toutes les décisions de montage | coupes, sous-titres et beats se calent sur ses timestamps |
| Le logiciel tourne avec Claude Code ou Codex, jamais les deux | le runtime agent expose une seule interface, choisie par instance |
| Aucun rendu livré sans contrôle automatique | chaque version porte son rapport de contrôles |
| Tout tourne en local | aucune vidéo n'est envoyée à un service tiers |
| Pas de `<!DOCTYPE>` dans une composition HyperFrames | sinon les sous-compositions disparaissent sans erreur |

## Decisions

| Decision | Why |
| -------- | --- |
| Monorepo pnpm TypeScript : `packages/engine`, `packages/agent`, `apps/studio` | une seule langue, typée et testée, au lieu du mélange Node/Python non testé |
| L'agent pilote, le moteur exécute : chaque opération vidéo est une commande `frame <cmd>` déterministe et testée | l'agent raisonne et décide, il n'écrit pas de ffmpeg à la main ; Claude et Codex appellent les mêmes outils |
| Skills dans `skills/` à la racine, liés vers `.claude/skills` et `.agents/skills` | une seule source pour les deux agents |
| L'état vit sur disque dans `workspace/` (ignoré par git), un dossier par projet | les deux instances restent indépendantes, l'agent lit et écrit les mêmes fichiers que l'UI |
| L'agent tourne en CLI headless (`claude -p` / `codex exec --json`), une invocation par tour, avec reprise de session | pas d'API key, l'abonnement de chacun suffit |
| Transcription derrière une interface : whisper.cpp par défaut, Parakeet en adaptateur optionnel | on challenge sans bloquer, en comparant sur de vrais rushes français |
| App web locale (Vite + React, serveur Hono) plutôt que desktop | plus simple à lancer et à faire évoluer ; un emballage desktop reste possible |
| Références récupérées par `yt-dlp`, dépôt de fichier en repli | coller un lien est l'usage voulu, le repli couvre les casses de plateforme |
