---
status: implemented
---

# Instruction: Retours épinglés et versions

## Architecture projection

> Tree of the final files from the project root, each folder ending in `/`. ✅ create · ✏️ modify · ❌ delete

```txt
.
├── skills/
│   └── apply-feedback/ ✅
│       └── SKILL.md ✅
└── apps/
    └── studio/
        ├── server/
        │   └── routes/ ✏️
        └── web/
            └── src/ ✏️
```

## Test Scope

| Scenario | Action | Observable outcome | Actor |
| -------- | ------ | ------------------ | ----- |
| Setup | projet avec une version v1 | preview affichée | browser |
| Happy path | pause, dessiner une zone, écrire un commentaire, « appliquer » | v2 produite, v1 toujours lisible, comparaison côte à côte | browser |
| Edge case | commentaire vocal | transcrit et épinglé au timecode | browser |
| Edge case | lot vide | bouton « appliquer » inactif | browser |

## Wireframe

```txt
┌──────────────────────────────────────────────────────────┐
│ (1) Preview 9:16 · zone dessinée en surimpression        │
├──────────────────────────────────────────────────────────┤
│ (2) Barre de temps avec repères de commentaires          │
├──────────────────────────────────────────────────────────┤
│ (3) Lot : 00:04 « texte trop haut » · 00:12 🎙 …         │
│     [ 🎙 ] [ écrire ]                 [ appliquer (2) ]  │
├──────────────────────────────────────────────────────────┤
│ (4) Versions : v1 · v2  [ comparer ]                     │
└──────────────────────────────────────────────────────────┘
```

1. Preview : clic ou rectangle sur l'image pour cibler une zone.
2. Barre de temps : un repère par commentaire.
3. Lot : commentaires en attente, saisie écrite ou vocale, envoi groupé.
4. Versions : liste et comparaison.

## Tasks to do

### `1)` Commentaires

> Un retour vise un instant et une zone.

1. `comments.json` par version : timecode, zone normalisée, texte, audio éventuel transcrit par `frame transcribe`.

### `2)` Application par lot

> Un lot, une version.

1. Skill `apply-feedback` : reformuler, corriger, recontrôler, écrire `v<n+1>`.
2. Comparaison de deux versions dans l'app.

## Test acceptance criteria

| Task | Acceptance criteria |
| ---- | ------------------- |
| 1 | un commentaire enregistré porte timecode et zone |
| 2 | appliquer un lot crée une nouvelle version sans modifier la précédente |
