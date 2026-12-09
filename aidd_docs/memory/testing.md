# Testing

## Layers

| Change | Test |
| --- | --- |
| Code JS ou Python | aucun test automatisé n'existe |
| Montage ou composition | rendu draft, puis `pnpm run verify --project <slug>` |
| Visuel | extraire une image par scène et la regarder |

## Browser QA

- Entry: `pnpm run os`, sur `http://localhost:4200`.
- State: `#/studio?fixture=1` affiche le Studio sans serveur.
