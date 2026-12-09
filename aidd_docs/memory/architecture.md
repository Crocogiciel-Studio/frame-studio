# Architecture

## Stack

- Node pour les scripts et le dashboard, modules natifs uniquement côté `editing-os/`.
- HyperFrames : vidéo native HTML, animée avec GSAP, rendue par Chrome headless puis FFmpeg.
- FFmpeg et ffprobe : coupes, concat, loudness, `silencedetect`, vignettes.
- whisper.cpp : transcription locale mot à mot, modèle téléchargé dans `models/`.
- Python : `scripts/autoverify.py` et `scripts/master.py`.
- Playwright : captures de sites pour le b-roll.
- Libraries: pas de framework front ni de base de données ; n'en ajouter aucun sans décision.

## Config

- Les clés optionnelles se déclarent dans `.env.example` et se lisent depuis `.env`, ignoré par git.

## Decisions

- Le transcript mot à mot pilote tout : coupes, beats et b-roll se calent sur ses timestamps.
- Le filesystem est la seule source de vérité, chaque projet vit dans `video-projects/<slug>/`.
- La transcription est locale (whisper.cpp) ; ElevenLabs Scribe n'est qu'un repli au même schéma JSON.
- Le code hérité n'est pas une base : on conserve les outils et les skills, pas son implémentation.

## Constraints

- Lancer la CLI HyperFrames depuis le dossier du projet, elle résout `assets/` et `renders/` relativement.
- Une composition respecte le render contract de `CLAUDE.md` : timeline GSAP en pause, déterminisme, médias muets.
- Aucun rendu n'est livré sans passer `scripts/autoverify.py`.

## Gotchas

- Un `<!DOCTYPE html>` en tête de composition fait disparaître toutes les sous-compositions, sans erreur.
- Une EDL peut revenir en arrière dans la source : ne jamais la trier par temps source.
- Whisper fusionne une phrase dite deux fois sur un transcript global : détecter les reprises par fenêtres de 8 à 14 s.
- Le concat FFmpeg peut décaler le flux vidéo et donner un premier frame noir ; `scripts/master.py` le recale.
- Les flash frames se nettoient en passe finale, sur toutes les EDL, en boucle.

## Flow

```mermaid
flowchart LR
  Rush --> Whisper[whisper.cpp] --> Transcript --> EDL --> FFmpeg --> Clean[clean.mp4]
  Clean --> HyperFrames --> Render --> Autoverify --> Master
```
