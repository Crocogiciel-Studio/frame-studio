---
status: implemented
---

# Instruction: Nettoyage et nouvelle structure

## Architecture projection

> Tree of the final files from the project root, each folder ending in `/`. ✅ create · ✏️ modify · ❌ delete

```txt
.
├── .agents/
│   └── skills ✅
├── .claude/
│   ├── launch.json ✏️
│   └── skills ✏️
├── .gitignore ✏️
├── .env.example ✏️
├── AGENTS.md ✏️
├── CLAUDE.md ✏️
├── README.md ✏️
├── package.json ✏️
├── pnpm-workspace.yaml ✏️
├── tsconfig.base.json ✅
├── skills/ ✅
├── knowledge/ ✅
│   ├── formats/ ✅
│   ├── motion-philosophy.md ✅
│   └── process.md ✅
├── library/ ✅
│   ├── styles/ ✅
│   ├── templates/ ✅
│   └── assets/ ✅
├── packages/ ✅
├── apps/ ✅
├── workspace/ ✅
│   └── README.md ✅
├── editing-os/ ❌
├── formats/ ❌
├── style-library/ ❌
├── style-templates/ ❌
├── asset-library/ ❌
├── MOTION_PHILOSOPHY.md ❌
└── PROCESS.md ❌
```

## Test Scope

| Scenario | Action | Observable outcome | Actor |
| -------- | ------ | ------------------ | ----- |
| Setup | `pnpm install` à la racine | installation sans erreur | cli |
| Happy path | `pnpm -r typecheck && pnpm -r test` | les commandes passent sur le squelette | cli |
| Edge case | ouvrir le repo avec Codex puis Claude Code | les deux listent les skills de `skills/` | system |

## Tasks to do

### `1)` Déplacer ce qu'on garde

> Regrouper le savoir-faire hors du code hérité.

1. `git mv .claude/skills skills`, puis lier `.claude/skills` et `.agents/skills` vers `../skills`.
2. `git mv formats knowledge/formats`, `MOTION_PHILOSOPHY.md` et `PROCESS.md` vers `knowledge/`.
3. `git mv style-library library/styles`, `style-templates library/templates`, `asset-library library/assets`.

### `2)` Supprimer le code hérité

> Retirer ce qui n'est pas repris.

1. Supprimer `editing-os/`.
2. Garder `scripts/` le temps de la phase 2, qui le porte puis le supprime.
3. Laisser `video-projects/` hors git : les médias de l'utilisateur ne sont jamais supprimés.

### `3)` Poser le monorepo

> Un socle TypeScript testable.

1. `pnpm-workspace.yaml` avec `packages/*` et `apps/*`, `tsconfig.base.json` strict.
2. Scripts racine `typecheck`, `test`, `frame`, `studio`.
3. Vitest comme runner de tests de chaque paquet.

### `4)` Réécrire la documentation d'entrée

> Décrire le nouveau produit, pas l'ancien.

1. `README.md` : le produit, l'installation, le lancement.
2. `CLAUDE.md` et `AGENTS.md` : mêmes consignes de travail (render contract, pièges), sans référence au dashboard.
3. `.gitignore` : ajouter `workspace/*` sauf son `README.md`.

## Test acceptance criteria

| Task | Acceptance criteria |
| ---- | ------------------- |
| 1 | `skills/`, `knowledge/` et `library/` contiennent le contenu déplacé, historique git conservé |
| 2 | `editing-os/` n'existe plus, `video-projects/` est intact sur disque |
| 3 | `pnpm -r typecheck` et `pnpm -r test` passent |
| 4 | aucun document d'entrée ne mentionne `editing-os` |
