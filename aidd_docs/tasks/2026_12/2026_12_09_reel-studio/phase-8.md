---
status: implemented
---

# Instruction: Export, master et documentation

## Architecture projection

> Tree of the final files from the project root, each folder ending in `/`. ✅ create · ✏️ modify · ❌ delete

```txt
.
├── packages/
│   └── engine/
│       └── src/
│           └── master.ts ✅
├── README.md ✏️
└── aidd_docs/
    └── memory/ ✏️
```

## Test Scope

| Scenario | Action | Observable outcome | Actor |
| -------- | ------ | ------------------ | ----- |
| Setup | une version validée | prête | system |
| Happy path | « exporter » | MP4 1080x1920 H.264, AAC, -14 LUFS, premier frame non noir | cli |
| Edge case | flux vidéo décalé après concat | `start_pts` ramené à zéro sans réencodage | cli |

## Tasks to do

### `1)` Master

> Un fichier prêt pour Instagram.

1. `frame master` porté depuis `scripts/master.py` : loudness -14 LUFS, recalage `start_pts`, réglages Instagram.
2. Bouton « exporter » dans l'app.

### `2)` Documentation et contrôles

> Le repo se décrit lui-même.

1. `README.md` final, mémoire `aidd_docs/memory/` rafraîchie.
2. `pnpm -r typecheck` et `pnpm -r test` passent avant la pull request.

## Test acceptance criteria

| Task | Acceptance criteria |
| ---- | ------------------- |
| 1 | `ffprobe` du master donne 1080x1920, loudness mesurée à -14 ± 1 LUFS |
| 2 | les contrôles passent, la mémoire décrit la nouvelle architecture |
