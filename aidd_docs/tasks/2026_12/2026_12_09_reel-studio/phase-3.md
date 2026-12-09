---
status: implemented
---

# Instruction: Runtime agent Claude Code / Codex

## Architecture projection

> Tree of the final files from the project root, each folder ending in `/`. ✅ create · ✏️ modify · ❌ delete

```txt
.
└── packages/
    └── agent/ ✅
        ├── package.json ✅
        ├── src/
        │   ├── index.ts ✅
        │   ├── events.ts ✅
        │   ├── detect.ts ✅
        │   ├── claude.ts ✅
        │   └── codex.ts ✅
        └── test/ ✅
            └── fixtures/ ✅
```

## Test Scope

| Scenario | Action | Observable outcome | Actor |
| -------- | ------ | ------------------ | ----- |
| Setup | faux binaires `claude` et `codex` qui rejouent des flux JSONL enregistrés | fixtures prêtes | system |
| Happy path | un tour avec Claude puis un tour de reprise | événements normalisés (texte, outil, fin) et même session réutilisée | system |
| Edge case | aucun CLI installé | erreur nommant les deux CLI et comment les installer | system |
| Edge case | CLI non authentifié | événement d'erreur lisible, pas de crash | system |

## Tasks to do

### `1)` Modèle d'événements commun

> L'app ne connaît qu'un flux.

1. `events.ts` : `text`, `tool_use`, `tool_result`, `done`, `error`, avec l'id de session.

### `2)` Adaptateurs

> Claude ou Codex, même interface.

1. `claude.ts` : `claude -p --output-format stream-json --verbose`, `--session-id` au premier tour puis `--resume`.
2. `codex.ts` : `codex exec --json`, puis `codex exec resume <id> --json`.
3. `detect.ts` : choix par variable `FRAME_AGENT`, sinon premier CLI trouvé.
4. Arrêt propre d'un tour (signal) et timeout.

## Test acceptance criteria

| Task | Acceptance criteria |
| ---- | ------------------- |
| 1 | les deux adaptateurs produisent les mêmes types d'événements sur leurs fixtures |
| 2 | un tour de reprise réutilise la session du premier ; l'absence de CLI donne un message clair |
