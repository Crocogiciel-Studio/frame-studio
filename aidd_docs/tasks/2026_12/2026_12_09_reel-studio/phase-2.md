---
status: implemented
---

# Instruction: Moteur : CLI `frame` déterministe

## Architecture projection

> Tree of the final files from the project root, each folder ending in `/`. ✅ create · ✏️ modify · ❌ delete

```txt
.
├── packages/
│   └── engine/ ✅
│       ├── package.json ✅
│       ├── src/
│       │   ├── cli.ts ✅
│       │   ├── ffmpeg.ts ✅
│       │   ├── project.ts ✅
│       │   ├── edl.ts ✅
│       │   ├── silences.ts ✅
│       │   ├── transcribe/ ✅
│       │   │   ├── index.ts ✅
│       │   │   ├── whisper-cpp.ts ✅
│       │   │   └── align.ts ✅
│       │   ├── frames.ts ✅
│       │   ├── verify.ts ✅
│       │   └── doctor.ts ✅
│       └── test/ ✅
├── skills/ ✏️
└── scripts/ ❌
```

## Test Scope

| Scenario | Action | Observable outcome | Actor |
| -------- | ------ | ------------------ | ----- |
| Setup | générer une vidéo fixture par ffmpeg : bips et silences connus | fixture sur disque | cli |
| Happy path | `frame silences` puis `frame cut` sur la fixture | la durée de sortie égale la somme des segments gardés à 50 ms près | cli |
| Edge case | EDL non chronologique | l'ordre des segments est conservé, jamais trié | cli |
| Edge case | outil manquant (ffmpeg absent) | `frame doctor` nomme l'outil et la commande d'installation | cli |
| Teardown | supprimer le dossier temporaire | aucun fichier laissé | cli |

## Tasks to do

### `1)` Modèle de projet sur disque

> Un format unique lu par l'agent et l'app.

1. `project.ts` : `workspace/projects/<slug>/` avec `project.json`, `rushes/`, `transcripts/`, `versions/v<n>/`.
2. Schémas zod pour projet, EDL, transcript (schéma Scribe), rapport de contrôle.

### `2)` Commandes déterministes

> Chaque opération vidéo est une commande testée.

1. `probe`, `silences` (silencedetect), `cut` (EDL vers MP4, concat sans tri).
2. `transcribe` derrière une interface d'adaptateur, whisper.cpp porté depuis `scripts/transcribe-whisper.mjs` avec VAD et passe d'alignement.
3. `frames` : planche contact et images à des timecodes donnés, pour les contrôles visuels de l'agent.
4. `verify` : silences résiduels, mots sentinelles, doublons de phrases, premier frame noir ; sortie JSON.
5. `doctor` : outils présents et versions.

### `3)` Brancher les skills sur le moteur

> Les skills appellent `frame`, plus les anciens scripts.

1. Remplacer dans `skills/` les appels à `scripts/*` par `pnpm frame <cmd>`.
2. Supprimer `scripts/` une fois tout porté.

## Test acceptance criteria

| Task | Acceptance criteria |
| ---- | ------------------- |
| 1 | un projet créé par `frame init` se relit sans erreur de schéma |
| 2 | chaque commande a un test sur fixture et sort du JSON exploitable |
| 3 | `grep -r "scripts/" skills/` ne renvoie plus d'appel à un script supprimé |
