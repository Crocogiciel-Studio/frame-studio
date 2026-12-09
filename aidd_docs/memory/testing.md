# Testing

## Layers

| Change | Test |
| --- | --- |
| Moteur | Vitest dans `packages/engine/test/`, vidéos fixtures générées par FFmpeg |
| Runtime agent | Vitest dans `packages/agent/test/`, faux CLI qui rejoue un tour enregistré |
| API de l'app | Vitest dans `apps/studio/test/`, `app.request` sur Hono avec un agent factice |
| Rendu d'un reel | `bin/frame deliver`, puis regarder `versions/v<n>/sheet.png` |

## Conventions

- Les médias de test sont générés par `lavfi` dans un dossier temporaire, jamais commités.
- Un tour d'agent réel se rejoue depuis `packages/agent/test/fixtures/` ; ne pas appeler le vrai CLI en test.
- Narrowest run: `pnpm --filter @frame/engine exec vitest run test/<fichier>.test.ts`.

## Browser QA

- Entry: `pnpm studio`, sur `http://localhost:4300`.
- State: `FRAME_WORKSPACE=/tmp/ws pnpm studio` donne un espace vide.
