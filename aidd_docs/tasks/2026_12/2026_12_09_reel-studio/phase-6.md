---
status: implemented
---

# Instruction: Workflow reel : étude, storyboard, montage contrôlé

## Architecture projection

> Tree of the final files from the project root, each folder ending in `/`. ✅ create · ✏️ modify · ❌ delete

```txt
.
├── knowledge/
│   └── viral-rules.md ✅
├── skills/
│   └── reel/ ✅
│       └── SKILL.md ✅
├── packages/
│   └── engine/
│       └── src/
│           ├── storyboard.ts ✅
│           ├── captions.ts ✅
│           ├── reframe.ts ✅
│           └── render.ts ✅
└── apps/
    └── studio/
        └── web/
            └── src/ ✏️
```

## Test Scope

| Scenario | Action | Observable outcome | Actor |
| -------- | ------ | ------------------ | ----- |
| Setup | projet avec signature et un rush face cam fixture | prêt | system |
| Happy path | « monte un reel sur X » dans le chat | storyboard affiché, puis après validation une version v1 avec rapport de contrôles vert | browser |
| Edge case | montage demandé sans storyboard validé | l'agent refuse et renvoie au storyboard | browser |
| Edge case | contrôle en échec | la version est marquée en échec et l'agent corrige avant de la présenter | system |

## Tasks to do

### `1)` Règles du viral

> Un corpus sourcé, à jour.

1. `knowledge/viral-rules.md` : formats existants et philosophie motion, enrichis par recherche web, sources citées.

### `2)` Étude et storyboard

> Valider la direction avant de monter.

1. Skill `reel` : étudier rushes et idée, proposer `storyboard.json` (hook, séquences, timecodes, textes, animations).
2. `frame storyboard render` : vignette par séquence ; l'app l'affiche avec un bouton « valider ».

### `3)` Montage contrôlé

> Monter et vérifier en boucle.

1. Le skill `reel` orchestre les skills de montage existants (`cut-silences`, `cut-mistakes`, `verify-cuts`, `design-beats`, `motion-graphics`, `insert-broll`), adaptés au moteur `frame`.
2. Enchaînement : coupes (silences, erreurs, reprises, lecture de notes), contrôle, sous-titres animés, zooms et recadrages 9:16, textes et animations HyperFrames, b-roll, contrôle.
3. Contrôles visuels par l'agent sur les images extraites (regard, cadrage, lisibilité) ; contrôles déterministes par `frame verify`.
4. Chaque version écrit `versions/v<n>/report.json`.

## Test acceptance criteria

| Task | Acceptance criteria |
| ---- | ------------------- |
| 1 | chaque règle cite sa source |
| 2 | aucun montage ne démarre sans `storyboard.json` validé |
| 3 | une version livrée a des sous-titres, du recadrage 9:16 et un rapport sans échec |
