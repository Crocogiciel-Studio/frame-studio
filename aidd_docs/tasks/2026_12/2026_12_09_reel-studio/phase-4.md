---
status: implemented
---

# Instruction: App Studio : projets, rushes, chat, preview

## Architecture projection

> Tree of the final files from the project root, each folder ending in `/`. ✅ create · ✏️ modify · ❌ delete

```txt
.
└── apps/
    └── studio/ ✅
        ├── package.json ✅
        ├── server/ ✅
        │   ├── index.ts ✅
        │   ├── routes/ ✅
        │   └── chat.ts ✅
        ├── web/ ✅
        │   ├── index.html ✅
        │   └── src/ ✅
        └── test/ ✅
```

## Test Scope

| Scenario | Action | Observable outcome | Actor |
| -------- | ------ | ------------------ | ----- |
| Setup | `pnpm studio` avec un faux agent | app sur `http://localhost:4300` | cli |
| Happy path | créer un projet, déposer deux rushes, écrire dans le chat | rushes listés, réponse de l'agent en streaming | browser |
| Edge case | fichier non vidéo déposé | refusé avec un message | browser |
| Edge case | recharger la page pendant un tour | l'historique du chat revient depuis le disque | browser |

## Wireframe

```txt
┌──────────────────────────────────────────────────────────┐
│ (1) Barre : projets · signature · agent actif (Claude)   │
├──────────────────────┬───────────────────────────────────┤
│ (2) Chat             │ (3) Preview 9:16                  │
│  messages agent      │  lecteur de la version courante   │
│  étapes en cours     │                                   │
│                      ├───────────────────────────────────┤
│  [ message ] [envoi] │ (4) Rushes · versions · contrôles │
└──────────────────────┴───────────────────────────────────┘
```

1. Barre : navigation entre projets, accès à la signature, agent détecté.
2. Chat : conversation avec l'agent, étapes et outils qu'il lance.
3. Preview : lecteur vertical de la dernière version.
4. Panneau : rushes déposés, liste des versions, rapport de contrôles.

## Tasks to do

### `1)` Serveur local

> Une API fine au-dessus du disque.

1. Hono sur Node : projets (liste, création), upload de rushes en streaming, service des médias avec Range.
2. Chat en SSE : un tour = un appel au runtime agent dans le dossier du projet, historique écrit dans `chat.jsonl`.
3. Un seul tour actif par projet.

### `2)` Interface

> Le parcours de base sans montage.

1. Vite + React : liste des projets, page projet selon le wireframe.
2. Dépôt de rushes par glisser-déposer, lecteur avec Range.

## Test acceptance criteria

| Task | Acceptance criteria |
| ---- | ------------------- |
| 1 | les routes ont des tests ; l'historique du chat survit à un redémarrage |
| 2 | un projet créé dans l'UI apparaît dans `workspace/projects/` |
