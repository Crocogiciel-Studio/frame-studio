# Frame Studio — monteur de reels piloté par agent

Un logiciel local qui transforme les rushes face caméra d'un créateur en reel Instagram publiable, monté selon sa propre signature, sans passer par un logiciel de montage manuel.

Source : [brainstorm](2026_12_09_reel-studio/brainstorm.md).

## Overview

Deux créateurs, un couple, produisent des vidéos face caméra : lui pour YouTube, elle pour Instagram. Ils ne sont pas monteurs. Le produit leur donne un monteur expert : ils déposent leurs rushes et leur intention, l'outil propose un plan, le fait valider, puis monte et contrôle seul un reel conforme à leur style. Chacun fait tourner sa propre instance, pilotée par son coding agent (Claude Code pour l'un, Codex pour l'autre).

## Problem Statement

Monter un reel à la main prend environ 3 heures dans CapCut : dérusher, retirer les passages où la personne lit ses notes, sous-titrer, découper, animer. Les rushes sont souvent une longue prise sans script, peu dynamique ; les rendre rythmés demande un savoir-faire de monteur que les créateurs n'ont pas. Résultat : peu de vidéos publiées, et des vidéos moins efficaces qu'elles pourraient l'être.

## Goals

- Un premier reel publiable, qui plaît à son auteur, produit sans retoucher la vidéo dans un autre logiciel.
- L'attention humaine se limite à l'onboarding, à la validation du plan et aux retours sur la preview.
- Chaque montage respecte la signature de son créateur (charte, styles, émotions, références).
- Chaque version livrée a passé des contrôles automatiques du son et de l'image.
- L'outil fonctionne de bout en bout avec Claude Code comme avec Codex.

## Non-Goals

- Musique de fond (ajoutée ensuite dans Instagram).
- Publication directe sur les réseaux.
- Montage YouTube long format.
- Ouverture à d'autres utilisateurs que le couple, comptes, synchronisation entre instances.
- Timeline d'édition manuelle façon CapCut.

## User Stories

- En tant que créateur, je veux définir ma signature de montage (charte graphique, styles, émotions visées), afin que chaque vidéo me ressemble.
- En tant que créateur, je veux coller des liens de reels que j'aime avec un commentaire, afin que l'outil en extraie ce qui me plaît.
- En tant que créateur, je veux déposer un ou plusieurs rushes et expliquer mon idée dans un chat, afin de lancer un montage sans savoir monter.
- En tant que créateur, je veux recevoir un plan visuel de la vidéo (storyboard) et l'affiner en discutant, afin de valider la direction avant le montage.
- En tant que créateur, je veux que l'outil monte seul après validation et vérifie son travail, afin de ne pas surveiller chaque étape.
- En tant que créateur, je veux commenter la preview à un instant précis ou sur une zone de l'image, à l'écrit ou à la voix, afin de corriger sans outil de montage.
- En tant que créateur, je veux comparer une version à la précédente, afin de voir l'effet de mes retours.
- En tant que créateur, je veux exporter le reel en haute qualité au format vertical, afin de le publier directement.

## Acceptance Criteria

- Sans signature enregistrée, l'outil propose l'onboarding avant tout montage.
- Un lien Instagram ou TikTok collé est récupéré ; en cas d'échec, l'outil propose de déposer le fichier.
- Une référence analysée produit des règles lisibles que l'utilisateur peut garder, modifier ou rejeter.
- L'outil accepte plusieurs rushes pour un même reel.
- Aucun montage ne démarre avant la validation explicite du plan.
- Le plan montre le hook, les séquences et les textes et animations prévus.
- Le reel livré ne contient ni silence mort, ni passage où le speaker lit ses notes, ni prise ratée en doublon.
- Le reel livré contient des sous-titres animés, des zooms ou recadrages dynamiques, des textes animés et, quand le sujet s'y prête, du b-roll.
- Chaque version indique quels contrôles ont réussi ; une version en échec n'est pas présentée comme terminée.
- Un commentaire est attaché à un timecode et, si l'utilisateur la dessine, à une zone de l'image.
- Un lot de commentaires produit une nouvelle version sans perdre la précédente.
- L'export est en 9:16, en haute qualité, lisible par Instagram.
- Le même parcours fonctionne avec Claude Code seul installé et avec Codex seul installé.
- Tout le traitement des vidéos se fait sur la machine de l'utilisateur.

## Dependencies

- Un abonnement actif à Claude Code ou à Codex sur chaque machine.
- La disponibilité des reels de référence sur Instagram et TikTok, sous réserve de leurs conditions d'utilisation.
- Les règles de montage et de viralité déjà réunies dans le repo, enrichies par une recherche web.
- Des sources de b-roll libres de droits.

## Open Questions

- Forme exacte de la maquette : storyboard en vignettes, animatique basse définition, ou les deux.
- Fiabilité durable de la récupération des liens Instagram et TikTok.
- Qualité de l'analyse d'image (lecture de notes, cadrage) selon l'agent utilisé.
- Découpage de la V1 en incréments livrables sans baisser la qualité.
