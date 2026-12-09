# Project Brief

## Purpose

- Logiciel de montage vidéo piloté par un coding agent, à partir de rushes face caméra.
- L'agent cadre la structure du montage et appelle les outils : transcription, coupes FFmpeg, motion design HyperFrames.
- Le code hérité est jetable ; on garde les librairies et les skills de montage de `.claude/skills/`.

## Users

- Le créateur : vidéos YouTube longues, travaille avec Claude Code.
- Sa femme : vidéos Instagram verticales (reels), travaille avec Codex.

## Main journey

1. Déposer un rush dans un projet.
2. Transcrire mot à mot en local avec whisper.cpp.
3. Couper les silences puis les erreurs et les reprises, chaque coupe validée par l'humain.
4. Vérifier le rendu en le re-transcrivant.
5. Ajouter motion graphics et b-roll calés sur les timestamps des mots.
6. Rendre et masteriser à -14 LUFS.

## Domain language

| Term | Meaning |
| --- | --- |
| Rush | enregistrement brut, source du montage |
| EDL | liste des segments gardés d'une source, dans l'ordre du montage |
| Beat | animation ancrée sur un mot du transcript via `data-anchor` |
| Composition | fichier HTML HyperFrames rendu en vidéo |
| Deliverable | une vidéo finale ; un rush en produit plusieurs |
| Master | rendu final normalisé en loudness |
| Reprise | phrase réenregistrée pendant le tournage, on garde la meilleure prise |

## Key features

| Feature | Entry |
| --- | --- |
| Couper les silences | skill `cut-silences` |
| Couper erreurs et reprises | skill `cut-mistakes` |
| Prouver que les coupes ont pris | skill `verify-cuts` |
| Storyboard d'animations | skill `design-beats` |
| Cartes de motion graphics | skill `motion-graphics` |
| B-roll, logos, captures | skill `insert-broll` |
| Choix du format de reel | skill `reel-format` |

## Business rules

- Le logiciel tourne avec Claude Code ou avec Codex, l'un ou l'autre, jamais les deux à la fois.
- Toute décision de montage est calée sur les timestamps du transcript, jamais sur un seuil de volume seul.
- Une coupe destructive est proposée avec son contexte et attend une validation humaine.
- Tout tourne en local : aucune clé d'API n'est requise.

## Out of scope

- Ouvrir l'outil à d'autres utilisateurs que le couple.
- Kiro et AI-DLC : abandonnés.
