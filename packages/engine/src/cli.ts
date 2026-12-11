#!/usr/bin/env tsx
// `frame`: the deterministic hands of the agent. Every command prints JSON on
// stdout so Claude Code and Codex read results the same way.

import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { contactSheet, extractFrames } from "./frames.js";
import { doctor } from "./doctor.js";
import { dropFlashFrames, edlDuration, keepAroundSilences, mergeSegments, retimeTranscript } from "./edl.js";
import { detectSilences, probe } from "./ffmpeg.js";
import { master } from "./master.js";
import { createProject, listProjects, nextVersion, projectPaths, REPO_ROOT } from "./project.js";
import { checkStoryboard, insertDurations, isValidated, placeSeriesInserts, readStoryboard, storyboardEdl, storyboardThumbs, tighten } from "./storyboard.js";
import { cutEdl } from "./cut.js";
import { projectJourney } from "./journey.js";
import { prepareCapcut, recordHandoff } from "./capcut.js";
import {
  addSeriesInsert,
  createSeries,
  InsertAt,
  listSeries,
  projectSignature,
  readSeries,
  removeSeriesInsert,
  resolveSignature,
  seriesPaths,
  setProjectSeries,
} from "./series.js";
import { groupCaptions } from "./captions.js";
import { buildComposition } from "./compose.js";
import { deliver, renderComposition } from "./deliver.js";
import { Edl, Transcript, type Segment } from "./schema.js";
import { transcribeFile } from "./transcribe/index.js";
import { whisperCpp } from "./transcribe/whisper-cpp.js";
import { addReference, listReferences, signaturePaths } from "./signature.js";
import { exportKit } from "./kit.js";
import { listen, listenDefaultOut } from "./listen.js";
import { compositionIssues, verify } from "./verify.js";

const HELP = `frame <commande> [options]

  doctor                                   outils installés
  init <titre>                             crée un projet dans workspace/projects/
  projects                                 liste les projets
  version <slug>                           réserve la version suivante (v1, v2…)
  status <slug>                            où en est le projet : étapes, prochaine action, à qui la main
  probe <media>                            durée, taille, fps, flux
  transcribe <media> [-o out.json] [--lang fr] [--model large-v3-turbo] [--prompt "..."] [--no-align]
  silences <media> [--db -42] [--min 0.35]
  silence-edl <media> -o edl.json [--breath 0.4]
                                           EDL qui retire le milieu de chaque silence
  cut <edl.json> -o out.mp4 [--crf 18]     rend une EDL (ordre conservé, jamais trié ; formats mélangés ramenés à celui de la parole)
  retime <transcript.json> <edl.json> -o out.json
                                           transcript recalé sur la timeline montée
  frames <media> -t 1.5,3,7.2 -o dir       images à des timecodes
  sheet <media> -o sheet.png [--cols 6 --rows 5]
                                           planche contact horodatée
  verify <media> [--size 1080x1920] [--transcript t.json] [--sentinels a,b] [--max-pause 0.6] [--loudness -14] [--mute 0-6,40-48]
                                           contrôles : flux, premier frame, bandes noires, silences, répétitions
  comp-check <dossier>                     compositions HyperFrames sans <!DOCTYPE> (qui efface les sous-compositions)
  master <src> -o out.mp4                  -14 LUFS, -1 dBTP, recalage du premier frame

  capcut prepare <slug> [--version v2]     envoi CapCut (plugin officiel, option du créateur) : autorisé ? fichiers et pistes à envoyer
  capcut record <slug> --version <v2|none> --draft "<nom>" | --failed "<pourquoi>"
                                           consigne le résultat de l'envoi, affiché dans l'app
  kit <slug> [--version v2] [--no-animations]
                                           par défaut la version gardée, sinon la dernière            kit CapCut : plans numérotés, plans avec marges, animations transparentes, EDL
  listen <media> [-o listen.png] [--transcript t.json]
                                           ce qu'on entend : volume, impacts, silences, son sans parole, spectrogramme
  ref add <url|fichier> [--note "ce que j'aime"]
                                           reel de référence : vidéo, planche, rythme des coupes
  ref list                                 références de la signature
  signature [--project <slug> | --series <id>]
                                           signature résolue : fichiers de règles à lire dans l'ordre, tokens fusionnés, inserts

  series list                              séries (sous-signatures) et leurs inserts
  series show <id>                         une série : dossier, règles, inserts
  series create "<nom>" [--note "description"]
                                           crée workspace/signature/series/<id>/
  series insert <id> <fichier> --at start|after-hook|end [--label jingle]
                                           copie le clip dans la série : chaque reel de la série le joue à cet endroit
  series uninsert <id> <label>             retire la règle (le fichier reste)
  series assign <slug> <id|none>           met un projet dans une série, ou l'en sort

  storyboard check <slug>                  schéma, fichiers, inserts de la série à leur place ; dit comment corriger
  storyboard place <slug>                  place les inserts de la série (jingle après le hook…), idempotent
  storyboard thumbs <slug>                 une vignette par séquence (work/storyboard/)
  storyboard edl <slug> -o edl.json        séquences du storyboard validé, silences rabotés
  tighten <edl.json> -o out.json [--breath 0.4]
                                           rabote les silences dans chaque segment, sans réordonner
  captions <transcript.json> [--max-words 3] [--emphasis a,b]
                                           groupes de sous-titres
  compose <slug>                           edit.json → projet HyperFrames dans work/comp/
  render <slug> [--quality standard]       lint + rendu de work/comp/ → work/render.mp4
  deliver <slug> [--video work/render.mp4] [--sentinels a,b] [--mute 0-6]
                                           version suivante : master, planche, transcript, contrôles
`;

// pnpm runs us from packages/engine; resolve user paths against where they typed.
const CWD = process.env.INIT_CWD ?? process.cwd();
const p = (path: string) => resolve(CWD, path);
const out = (data: unknown) => process.stdout.write(JSON.stringify(data, null, 2) + "\n");
const readJson = (path: string): unknown => JSON.parse(readFileSync(p(path), "utf8"));
const writeJson = (path: string, data: unknown) => {
  mkdirSync(dirname(p(path)), { recursive: true });
  writeFileSync(p(path), JSON.stringify(data, null, 2) + "\n");
};

async function main(argv: string[]): Promise<number> {
  const [cmd, ...rest] = argv;
  const { values: o, positionals: pos } = parseArgs({
    args: rest,
    allowPositionals: true,
    options: {
      output: { type: "string", short: "o" },
      lang: { type: "string", default: "fr" },
      model: { type: "string" },
      prompt: { type: "string" },
      "no-align": { type: "boolean", default: false },
      db: { type: "string", default: "-42" },
      min: { type: "string", default: "0.35" },
      breath: { type: "string", default: "0.4" },
      crf: { type: "string", default: "18" },
      times: { type: "string", short: "t" },
      cols: { type: "string" },
      rows: { type: "string" },
      size: { type: "string" },
      transcript: { type: "string" },
      sentinels: { type: "string" },
      "max-pause": { type: "string" },
      loudness: { type: "string" },
      mute: { type: "string" },
      note: { type: "string", default: "" },
      "max-words": { type: "string" },
      emphasis: { type: "string" },
      quality: { type: "string", default: "standard" },
      video: { type: "string" },
      version: { type: "string" },
      project: { type: "string" },
      series: { type: "string" },
      at: { type: "string" },
      label: { type: "string" },
      draft: { type: "string" },
      failed: { type: "string" },
      "no-animations": { type: "boolean", default: false },
    },
  });
  const need = (v: string | undefined, what: string): string => {
    if (!v) throw new Error(`${what} manquant\n\n${HELP}`);
    return v;
  };

  switch (cmd) {
    case "doctor": {
      const d = doctor();
      out(d);
      return d.ok ? 0 : 1;
    }
    case "init":
      out(createProject(need(pos.join(" "), "titre")));
      return 0;
    case "projects":
      out(listProjects());
      return 0;
    case "status":
      out(projectJourney(need(pos[0], "slug")));
      return 0;
    case "version":
      out({ version: nextVersion(need(pos[0], "slug")) });
      return 0;
    case "probe":
      out(await probe(p(need(pos[0], "média"))));
      return 0;
    case "transcribe": {
      const input = p(need(pos[0], "média"));
      const output = o.output ? p(o.output) : input.replace(/\.[^.]+$/, ".json");
      const engine = whisperCpp(join(REPO_ROOT, "models"), o.model);
      const t = await transcribeFile(input, engine, { language: o.lang!, prompt: o.prompt, align: !o["no-align"] });
      writeJson(output, t);
      out({ output, words: t.words.filter((w) => w.type === "word").length, duration: t.audio_duration_secs });
      return 0;
    }
    case "silences":
      out(await detectSilences(p(need(pos[0], "média")), Number(o.db), Number(o.min)));
      return 0;
    case "silence-edl": {
      const input = p(need(pos[0], "média"));
      const { duration } = await probe(input);
      const silences = await detectSilences(input, Number(o.db), Number(o.min));
      const keep = keepAroundSilences(duration, silences, Number(o.breath));
      const segments = dropFlashFrames(mergeSegments(keep.map((r) => ({ source: input, ...r }))));
      writeJson(need(o.output, "-o"), { segments });
      out({ output: p(o.output!), segments: segments.length, before: duration, after: edlDuration(segments) });
      return 0;
    }
    case "cut": {
      const edl = Edl.parse(readJson(need(pos[0], "edl")));
      const segments: Segment[] = edl.segments.map((s) => ({ ...s, source: p(s.source) }));
      const output = p(need(o.output, "-o"));
      mkdirSync(dirname(output), { recursive: true });
      out(await cutEdl(segments, output, { crf: Number(o.crf) }));
      return 0;
    }
    case "retime": {
      const t = Transcript.parse(readJson(need(pos[0], "transcript")));
      const edl = Edl.parse(readJson(need(pos[1], "edl")));
      const r = retimeTranscript(t, edl.segments);
      writeJson(need(o.output, "-o"), r);
      out({ output: p(o.output!), duration: r.audio_duration_secs });
      return 0;
    }
    case "frames": {
      const times = need(o.times, "-t").split(",").map(Number);
      out(await extractFrames(p(need(pos[0], "média")), times, p(need(o.output, "-o"))));
      return 0;
    }
    case "sheet":
      out(await contactSheet(p(need(pos[0], "média")), p(need(o.output, "-o")), { cols: o.cols ? Number(o.cols) : undefined, rows: o.rows ? Number(o.rows) : undefined }));
      return 0;
    case "verify": {
      const [w, h] = (o.size ?? "").split("x").map(Number);
      const report = await verify(p(need(pos[0], "média")), {
        size: w && h ? { width: w, height: h } : undefined,
        transcript: o.transcript ? Transcript.parse(readJson(o.transcript)) : undefined,
        sentinels: o.sentinels?.split(",").map((s) => s.trim()).filter(Boolean),
        maxPause: o["max-pause"] ? Number(o["max-pause"]) : undefined,
        loudness: o.loudness ? Number(o.loudness) : undefined,
        muteZones: o.mute?.split(",").map((z) => {
          const [start, end] = z.split("-").map(Number);
          return { start: start!, end: end! };
        }),
      });
      out(report);
      return report.ok ? 0 : 1;
    }
    case "comp-check": {
      const dir = p(need(pos[0], "dossier du projet HyperFrames"));
      const files = readdirSync(dir, { recursive: true, encoding: "utf8" })
        .filter((f) => f.endsWith(".html"))
        .map((f) => ({ path: f, head: readFileSync(join(dir, f), "utf8").slice(0, 400) }));
      const doctype = compositionIssues(files);
      out({ ok: doctype.length === 0, doctype });
      return doctype.length === 0 ? 0 : 1;
    }
    case "capcut": {
      const slug = need(pos[1], "slug");
      if (pos[0] === "prepare") {
        out(await prepareCapcut(slug, undefined, { version: o.version === "none" ? null : o.version }));
        return 0;
      }
      if (pos[0] === "record") {
        if (!o.draft && !o.failed) throw new Error("--draft \"<nom du brouillon>\" ou --failed \"<pourquoi>\"");
        // The version printed by `capcut prepare`.
        const version = !o.version || o.version === "none" ? null : o.version;
        out(recordHandoff(slug, o.failed ? { status: "failed", version, detail: o.failed, draft: o.draft } : { status: "sent", version, draft: o.draft, detail: o.note }));
        return 0;
      }
      throw new Error(`capcut prepare|record <slug>\n\n${HELP}`);
    }
    case "kit":
      out(await exportKit(need(pos[0], "slug"), { animations: !o["no-animations"], version: o.version === "none" ? null : o.version }));
      return 0;
    case "listen": {
      const media = p(need(pos[0], "média"));
      const t = o.transcript ? Transcript.parse(readJson(o.transcript)) : undefined;
      out(await listen(media, o.output ? p(o.output) : listenDefaultOut(media), t));
      return 0;
    }
    case "ref": {
      if (pos[0] === "list") {
        out(listReferences());
        return 0;
      }
      if (pos[0] !== "add") throw new Error(`ref add | ref list\n\n${HELP}`);
      const src = need(pos[1], "lien ou fichier");
      out(await addReference(/^https?:/i.test(src) ? src : p(src), o.note!));
      return 0;
    }
    case "signature": {
      const resolved = o.project ? projectSignature(o.project) : resolveSignature(o.series);
      out({
        ...resolved,
        series: resolved.series && { ...resolved.series, dir: seriesPaths(resolved.series.id).dir },
        global: signaturePaths(),
        references: listReferences().map((r) => r.id),
        available: listSeries().map((s) => ({ id: s.id, name: s.name })),
        read: "Lis chaque fichier de `rules` dans l'ordre : une règle de série ajoute à la signature globale ou la remplace.",
      });
      return 0;
    }
    case "series": {
      const [sub, a, b] = pos;
      if (sub === "list") {
        out(listSeries().map((s) => ({ ...s, dir: seriesPaths(s.id).dir })));
        return 0;
      }
      if (sub === "show") {
        const s = readSeries(need(a, "id de série"));
        out({ ...s, ...seriesPaths(s.id), signature: resolveSignature(s.id) });
        return 0;
      }
      if (sub === "create") {
        const s = createSeries(need(a, "nom"), undefined, { description: o.note });
        out({ ...s, ...seriesPaths(s.id) });
        return 0;
      }
      if (sub === "insert") {
        const at = InsertAt.safeParse(o.at);
        if (!at.success) throw new Error("--at start | after-hook | end");
        out(addSeriesInsert(need(a, "id de série"), p(need(b, "fichier")), at.data, o.label ?? "jingle"));
        return 0;
      }
      if (sub === "uninsert") {
        out(removeSeriesInsert(need(a, "id de série"), need(b, "label")));
        return 0;
      }
      if (sub === "assign") {
        const id = need(b, "id de série ou none");
        out(setProjectSeries(need(a, "slug"), id === "none" ? null : id));
        return 0;
      }
      throw new Error(`series list|show|create|insert|uninsert|assign\n\n${HELP}`);
    }
    case "storyboard": {
      const slug = need(pos[1], "slug");
      if (pos[0] === "check") {
        const sb = readStoryboard(slug);
        if (!sb) throw new Error("storyboard.json introuvable");
        const check = await checkStoryboard(slug);
        out({ ...check, status: sb.status, validated: isValidated(sb) });
        return check.ok ? 0 : 1;
      }
      if (pos[0] === "place") {
        const sb = await placeSeriesInserts(slug);
        out({ series: sb.series, sequences: sb.storyboard.sequences.map((q) => q.id), changed: sb.changed, status: sb.storyboard.status });
        return 0;
      }
      if (pos[0] === "thumbs") {
        out(await storyboardThumbs(slug));
        return 0;
      }
      if (pos[0] === "edl") {
        const sb = readStoryboard(slug);
        if (!sb) throw new Error("storyboard.json introuvable");
        if (!isValidated(sb)) throw new Error("le storyboard n'est pas validé (ou a changé depuis) : le créateur le valide dans l'app avant tout montage");
        const check = await checkStoryboard(slug);
        if (!check.ok) throw new Error(`storyboard incomplet :\n- ${check.errors.join("\n- ")}`);
        const edl = storyboardEdl(sb, projectPaths(slug).rushes, { durations: await insertDurations(sb) });
        const segments = dropFlashFrames(await tighten(edl, Number(o.breath)));
        writeJson(need(o.output, "-o"), { segments });
        out({ output: p(o.output!), segments: segments.length, duration: edlDuration(segments) });
        return 0;
      }
      throw new Error(`storyboard check|thumbs|edl <slug>\n\n${HELP}`);
    }
    case "tighten": {
      const edl = Edl.parse(readJson(need(pos[0], "edl")));
      const segments = await tighten(edl.segments.map((s) => ({ ...s, source: p(s.source) })), Number(o.breath));
      writeJson(need(o.output, "-o"), { segments });
      out({ output: p(o.output!), segments: segments.length, duration: edlDuration(segments) });
      return 0;
    }
    case "captions": {
      const t = Transcript.parse(readJson(need(pos[0], "transcript")));
      out(groupCaptions(t.words, { maxWords: o["max-words"] ? Number(o["max-words"]) : undefined, emphasis: o.emphasis?.split(",") }));
      return 0;
    }
    case "compose":
      out(await buildComposition(need(pos[0], "slug")));
      return 0;
    case "render":
      out(await renderComposition(need(pos[0], "slug"), { quality: o.quality as "draft" | "standard" | "high" }));
      return 0;
    case "deliver": {
      const slug = need(pos[0], "slug");
      const video = o.video ? p(o.video) : join(projectPaths(slug).work, "render.mp4");
      const r = await deliver(slug, video, {
        sentinels: o.sentinels?.split(",").map((s) => s.trim()).filter(Boolean),
        muteZones: o.mute?.split(",").map((z) => {
          const [start, end] = z.split("-").map(Number);
          return { start: start!, end: end! };
        }),
      });
      out(r);
      return r.report.ok ? 0 : 1;
    }
    case "master":
      out(await master(p(need(pos[0], "source")), p(need(o.output, "-o"))));
      return 0;
    default:
      process.stdout.write(HELP);
      return cmd ? 2 : 0;
  }
}

main(process.argv.slice(2)).then(
  (code) => process.exit(code),
  (err: Error) => {
    process.stderr.write(`${err.message}\n`);
    process.exit(1);
  },
);
