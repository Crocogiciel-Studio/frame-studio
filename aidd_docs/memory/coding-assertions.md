# Coding Assertions

## Gates

| Command | When | Proves |
| --- | --- | --- |
| `node scripts/validate-beat-sync.mjs` | avant rendu, projet avec transcript | chaque beat entre juste avant son mot d'ancrage |
| `pnpm exec hyperframes lint` | avant tout rendu | la composition respecte le schéma HTML |
| `node scripts/preflight.mjs <projet>` | avant preview | rien ne bloque la timeline du Studio |
| `pnpm run verify --project <slug>` | avant d'envoyer un rendu | mots sentinelles présents, pas de doublon, fin de parole calée |

## Prerequisites

- Node, pnpm, FFmpeg, Chrome, whisper-cpp et Python 3 ; `pnpm exec hyperframes doctor` les vérifie.
- Aucun hook ne tourne avant commit ou push.
- Le lint ne voit pas une animation absente : regarder la planche contact du rendu.
