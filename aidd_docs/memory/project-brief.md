# Project Brief

## Purpose

- Logiciel de montage vidéo piloté par un coding agent, à partir de rushes face caméra.
- L'agent cadre la structure du montage et appelle les outils : transcription, coupes FFmpeg, motion design HyperFrames.
- Repart de zéro sur un ancien pipeline : seuls les skills, les connaissances et les bibliothèques ont été gardés.

## Users

- Le créateur : vidéos YouTube longues, travaille avec Claude Code.
- Sa femme : vidéos Instagram verticales (reels), travaille avec Codex.

## Main journey

1. Créer sa signature : charte, émotions, reels de référence.
2. Déposer ses rushes et raconter son idée dans le chat.
3. Valider le storyboard proposé par l'agent.
4. L'agent monte en alternant montage et contrôles, puis livre une version.
5. Commenter la version sur la vidéo, l'agent livre la suivante.
6. Exporter le reel en 9:16, masterisé à -14 LUFS.

## Domain language

| Term | Meaning |
| --- | --- |
| Rush | enregistrement brut, source du montage |
| EDL | liste des segments gardés d'une source, dans l'ordre du montage |
| Beat | animation ancrée sur un mot du transcript via `data-anchor` |
| Composition | fichier HTML HyperFrames rendu en vidéo |
| Signature | règles et charte de montage propres à un créateur |
| Storyboard | plan du reel en séquences, validé par le créateur |
| Version | rendu livré et contrôlé d'un projet, jamais réécrit |
| Master | rendu final normalisé en loudness |
| Reprise | phrase réenregistrée pendant le tournage, on garde la meilleure prise |

## Key features

| Feature | Entry |
| --- | --- |
| Monter un reel de bout en bout | skill `reel` |
| Créer sa signature de montage | skill `signature`, page Signature |
| Appliquer des retours | skill `apply-feedback` |
| Étapes spécialisées appelées par `reel` | skills `cut-silences`, `cut-mistakes`, `verify-cuts`, `design-beats`, `motion-graphics`, `insert-broll`, `reel-format` |

## Business rules

- Le logiciel tourne avec Claude Code ou avec Codex, l'un ou l'autre, jamais les deux à la fois.
- Toute décision de montage est calée sur les timestamps du transcript, jamais sur un seuil de volume seul.
- Aucun montage ne démarre sans storyboard validé par le créateur dans l'app.
- Aucun montage sans signature de montage.
- Tout tourne en local : aucune clé d'API n'est requise.

## Out of scope

- Ouvrir l'outil à d'autres utilisateurs que le couple.
- La musique et la publication directe : ajoutées ensuite dans Instagram.
