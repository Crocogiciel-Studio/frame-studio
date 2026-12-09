---
status: implemented
---

# Instruction: Signature de montage et références

## Architecture projection

> Tree of the final files from the project root, each folder ending in `/`. ✅ create · ✏️ modify · ❌ delete

```txt
.
├── packages/
│   └── engine/
│       └── src/
│           ├── reference.ts ✅
│           └── signature.ts ✅
├── skills/
│   └── signature/ ✅
│       └── SKILL.md ✅
└── apps/
    └── studio/
        └── web/
            └── src/ ✏️
```

## Test Scope

| Scenario | Action | Observable outcome | Actor |
| -------- | ------ | ------------------ | ----- |
| Setup | aucune signature dans `workspace/signature/` | l'app ouvre l'onboarding | browser |
| Happy path | coller un lien de reel avec un commentaire | vidéo récupérée, analyse de l'agent, règles proposées | browser |
| Edge case | lien qui échoue | message clair et zone de dépôt du fichier | browser |
| Edge case | règle rejetée | absente de `signature.md` | browser |

## Tasks to do

### `1)` Récupérer et décomposer une référence

> Une référence devient matière à analyser.

1. `frame ref add <url|fichier>` : `yt-dlp` puis repli fichier ; transcript, planche contact, rythme des coupes (détection de scènes).

### `2)` Skill `signature`

> L'agent extrait ce que l'utilisateur aime.

1. Lit la planche, le transcript, le rythme et le commentaire ; propose des règles concrètes (sous-titres, animations, rythme, hook, palette).
2. Écrit `workspace/signature/signature.md` et `tokens.json` (couleurs, polices, logo).

### `3)` Onboarding dans l'app

> Obligatoire avant le premier montage.

1. Charte (couleurs, polices, logo), styles, émotions, références ; chaque règle se garde, se modifie ou se rejette.

## Test acceptance criteria

| Task | Acceptance criteria |
| ---- | ------------------- |
| 1 | une référence locale produit transcript, planche et rythme |
| 2 | la signature écrite liste des règles reliées à leur référence |
| 3 | sans signature, aucun montage ne peut démarrer |
