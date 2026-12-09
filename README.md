# Frame Studio

Tu déposes tes rushes et tu expliques ton idée. Frame Studio propose un storyboard, le fait
valider, puis monte seul un reel Instagram vertical, en vérifiant son travail à chaque étape.
Le montage suit ta signature : ta charte, ton style, et les reels que tu aimes.

Le monteur, c'est ton coding agent, **Claude Code ou Codex** (l'un ou l'autre). Tout tourne
sur ta machine.

## Installation

```bash
brew install ffmpeg whisper-cpp yt-dlp
pnpm install
bin/frame doctor          # vérifie les outils et l'agent disponible
```

Il faut aussi `claude` (Claude Code) ou `codex` installé et connecté. Pour forcer l'un des
deux : `FRAME_AGENT=codex` dans `.env`.

## Utilisation

```bash
pnpm studio               # l'app locale
```

Tes données (signature, projets, rendus) vivent dans `workspace/`, qui n'est jamais commité.

## Comment c'est construit

| Brique | Rôle |
| --- | --- |
| `apps/studio` | l'app : chat avec l'agent, preview, commentaires sur la vidéo |
| `packages/agent` | lance Claude Code ou Codex en arrière-plan, un tour à la fois |
| `packages/engine` | `bin/frame` : transcription, coupes, contrôles, master, en JSON |
| `skills/` | le savoir-faire de montage, lu par les deux agents |
| `knowledge/` | formats de reel, philosophie motion, leçons de montage |
| `library/` | styles de cartes animées, gabarits, banque de b-roll |

L'agent décide, le moteur exécute. Chaque opération vidéo est une commande `frame` testée,
et le guide des agents est dans [`knowledge/working-guide.md`](knowledge/working-guide.md).

## Développement

```bash
pnpm typecheck
pnpm test
```

Le produit est décrit dans [`aidd_docs/tasks/2026_12/`](aidd_docs/tasks/2026_12/) : brief,
PRD et plan par phases.

## Licence

MIT.
