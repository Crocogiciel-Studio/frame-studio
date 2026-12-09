# Coding Assertions

## Gates

| Command | When | Proves |
| --- | --- | --- |
| `pnpm typecheck` | avant commit | les trois paquets et l'interface compilent en strict |
| `pnpm test` | avant commit | moteur, runtime agent et API passent, médias compris |
| `bin/frame comp-check <dossier>` | avant un rendu | aucune sous-composition ne porte de DOCTYPE |
| `bin/frame verify <vidéo>` | avant de livrer | flux, premier frame, bandes noires, silences, répétitions, format, volume |

## Prerequisites

- Node, pnpm, FFmpeg, whisper-cpp, Chrome et `claude` ou `codex` ; `bin/frame doctor` les liste.
- Les tests média se sautent sans FFmpeg ; aucun hook ne tourne avant commit.
- Le contrôle ne voit pas une animation absente : regarder la planche contact du rendu.
