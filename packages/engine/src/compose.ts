import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, extname, join, resolve } from "node:path";
import { z } from "zod";
import { groupCaptions, type CaptionGroup } from "./captions.js";
import { execOk } from "./exec.js";
import { probe } from "./ffmpeg.js";
import { projectPaths, REPO_ROOT } from "./project.js";
import { Transcript } from "./schema.js";
import { insertSpans } from "./cut.js";
import { Edl } from "./schema.js";
import { projectSignature } from "./series.js";
import type { Tokens } from "./signature.js";

const Timed = z.object({ start: z.number(), end: z.number() });

/**
 * The creative decisions for one version, written by the agent from the
 * storyboard and the signature. `frame compose` turns it into a HyperFrames
 * project; the agent can then enrich that project with the motion skills.
 */
export const EditPlan = z.object({
  /** The tightened speech edit, relative to the project folder. */
  video: z.string().default("work/clean.mp4"),
  /** Its transcript on the edited timeline. */
  transcript: z.string().default("work/clean.json"),
  /** The EDL it was cut from: where the inserts (jingle, outro) sit. */
  edl: z.string().default("work/edl.json"),
  /** Where the face sits in the source, as object-position fractions. */
  framing: z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) }).default({ x: 0.5, y: 0.35 }),
  zooms: z.array(Timed.extend({ scale: z.number().min(1).max(1.6) })).default([]),
  texts: z.array(Timed.extend({ text: z.string(), kind: z.enum(["hook", "title", "label"]).default("label") })).default([]),
  captions: z
    .object({
      enabled: z.boolean().default(true),
      emphasis: z.array(z.string()).default([]),
      maxWords: z.number().int().min(1).max(6).default(3),
      uppercase: z.boolean().default(false),
      /** Vertical position of the caption line, as a fraction of the height. */
      top: z.number().min(0.4).max(0.8).default(0.64),
    })
    .default({}),
  broll: z.array(Timed.extend({ src: z.string(), mode: z.enum(["full", "inset"]).default("full") })).default([]),
});
export type EditPlan = z.infer<typeof EditPlan>;

const HYPERFRAMES_JSON = {
  $schema: "https://hyperframes.heygen.com/schema/hyperframes.json",
  registry: "https://raw.githubusercontent.com/heygen-com/hyperframes/main/registry",
  paths: { blocks: "compositions", components: "compositions/components", assets: "assets" },
};

const W = 1080;
const H = 1920;

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const n = (x: number) => Number(x.toFixed(3));
const isVideo = (p: string) => /\.(mp4|mov|webm|m4v)$/i.test(p);

const overlaps = (it: { start: number; end: number }, spans: { start: number; end: number }[]) =>
  spans.some((z) => it.start < z.end - 0.02 && it.end > z.start + 0.02);

/** Keeps same-track clips from overlapping: HyperFrames rejects that. */
function sequential<T extends { start: number; end: number }>(items: T[]): T[] {
  const sorted = [...items].sort((a, b) => a.start - b.start);
  return sorted.flatMap((it, i) => {
    const next = sorted[i + 1];
    const end = next ? Math.min(it.end, next.start) : it.end;
    return end - it.start > 0.05 ? [{ ...it, end }] : [];
  });
}

export interface ComposeContext {
  duration: number;
  captions: CaptionGroup[];
  tokens: Tokens;
  fontFaces: string;
  /** b-roll src as written in the plan → path inside the composition. */
  broll: Map<string, string>;
  /** Spans of finished clips (jingle, outro): nothing is laid over them. */
  inserts?: { start: number; end: number }[];
  /**
   * Animations only, on a transparent background: the layer a creator lays over
   * their own cut in CapCut. No speaker video, no sound, no punch-in zooms.
   */
  overlay?: boolean;
}

export function composeHtml(plan: EditPlan, ctx: ComposeContext): string {
  const c = { primary: "#111111", accent: "#FFD400", text: "#FFFFFF", background: "#000000", ...ctx.tokens.colors };
  const font = (k: "title" | "body" | "captions") =>
    [ctx.tokens.fonts[k], ctx.tokens.fonts.body, k === "captions" ? "Inter Tight" : "Garet", "sans-serif"]
      .filter(Boolean)
      .map((f) => (f === "sans-serif" ? f : JSON.stringify(f)))
      .join(", ");
  const D = n(ctx.duration);
  // The creator's preferences win over the plan: no captions or texts they did not ask for.
  const clear = <T extends { start: number; end: number }>(items: T[]) => items.filter((it) => !overlaps(it, ctx.inserts ?? []));
  const caps = plan.captions.enabled && ctx.tokens.prefs.captions ? sequential(clear(ctx.captions)) : [];
  const texts = ctx.tokens.prefs.texts ? sequential(clear(plan.texts)) : [];
  const broll = sequential(clear(plan.broll));
  const zooms = ctx.overlay ? [] : sequential(clear(plan.zooms));

  const capDivs = caps
    .map(
      (g, i) =>
        `      <div class="clip cap" id="cap${i}" data-start="${n(g.start)}" data-duration="${n(g.end - g.start)}" data-track-index="10">` +
        g.words.map((w, j) => `<span class="w${w.emphasis ? " em" : ""}" id="cap${i}w${j}">${esc(w.text)}</span>`).join(" ") +
        `</div>`,
    )
    .join("\n");
  const textDivs = texts
    .map((t, i) => `      <div class="clip txt ${t.kind}" id="txt${i}" data-start="${n(t.start)}" data-duration="${n(t.end - t.start)}" data-track-index="11"><span>${esc(t.text)}</span></div>`)
    .join("\n");
  const brollEls = broll
    .map((b, i) => {
      const src = ctx.broll.get(b.src) ?? b.src;
      const timing = `data-start="${n(b.start)}" data-duration="${n(b.end - b.start)}" data-track-index="${3 + (i % 2)}"`;
      const media = isVideo(src) ? `<video src="${esc(src)}" ${timing} muted playsinline></video>` : `<img class="clip" src="${esc(src)}" ${timing} alt="" />`;
      return `      <div class="broll ${b.mode}" id="broll${i}">${media}</div>`;
    })
    .join("\n");

  // Every tween is placed at an absolute time on one paused timeline: seeking
  // anywhere reproduces the same frame, which is what HyperFrames renders from.
  const tl: string[] = [];
  caps.forEach((g, i) => {
    tl.push(`tl.fromTo("#cap${i}", { y: 28, opacity: 0, scale: 0.92 }, { y: 0, opacity: 1, scale: 1, duration: 0.16, ease: "back.out(2)" }, ${n(g.start)});`);
    g.words.forEach((w, j) => {
      const lit = w.emphasis ? `color: "${c.accent}", scale: 1.12` : `opacity: 1`;
      tl.push(`tl.to("#cap${i}w${j}", { ${lit}, duration: 0.08, ease: "power1.out" }, ${n(Math.max(g.start, w.start))});`);
    });
  });
  texts.forEach((t, i) => {
    tl.push(`tl.fromTo("#txt${i} span", { y: 40, opacity: 0, rotate: -2 }, { y: 0, opacity: 1, rotate: 0, duration: 0.28, ease: "back.out(1.8)" }, ${n(t.start)});`);
    tl.push(`tl.to("#txt${i} span", { opacity: 0, y: -20, duration: 0.18, ease: "power2.in" }, ${n(Math.max(t.start + 0.3, t.end - 0.18))});`);
  });
  zooms.forEach((z) => {
    // A punch-in snaps on the emphasis word and resets on the next sentence.
    tl.push(`tl.to("#vwrap", { scale: ${z.scale}, duration: 0.12, ease: "power3.out" }, ${n(z.start)});`);
    tl.push(`tl.set("#vwrap", { scale: 1 }, ${n(z.end)});`);
  });
  broll.forEach((b, i) => {
    tl.push(`tl.fromTo("#broll${i}", { opacity: 0, scale: 1.06 }, { opacity: 1, scale: 1, duration: 0.2, ease: "power2.out" }, ${n(b.start)});`);
    tl.push(`tl.set("#broll${i}", { opacity: 0 }, ${n(b.end)});`);
  });

  const capTop = Math.round(plan.captions.top * H);
  return `<!doctype html>
<!-- Generated by \`frame compose\` from edit.json. Sub-compositions added later must NOT carry a DOCTYPE. -->
<html>
  <head>
    <meta charset="utf-8" />
    <style>
${ctx.fontFaces}
      html, body { margin: 0; background: #000; }
      #reel { position: absolute; inset: 0; width: ${W}px; height: ${H}px; overflow: hidden; background: ${ctx.overlay ? "transparent" : c.background}; }
      #reel .stage { position: absolute; inset: 0; overflow: hidden; }
      #reel .vwrap { position: absolute; inset: 0; transform-origin: ${n(plan.framing.x * 100)}% ${n(plan.framing.y * 100)}%; }
      #reel .vwrap video { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: ${n(plan.framing.x * 100)}% ${n(plan.framing.y * 100)}%; }
      #reel .broll { position: absolute; opacity: 0; overflow: hidden; z-index: 3; }
      #reel .broll.full { inset: 0; }
      #reel .broll.inset { left: 90px; right: 90px; top: 240px; height: 760px; border-radius: 36px; box-shadow: 0 30px 80px rgba(0,0,0,.55); }
      #reel .broll video, #reel .broll img { width: 100%; height: 100%; object-fit: cover; }
      #reel .cap {
        position: absolute; left: 70px; right: 70px; top: ${capTop}px; z-index: 8;
        text-align: center; font-family: ${font("captions")}; font-weight: 900; font-size: 74px; line-height: 1.05;
        letter-spacing: -0.02em; color: ${c.text}; ${plan.captions.uppercase ? "text-transform: uppercase;" : ""}
        text-shadow: 0 4px 14px rgba(0,0,0,.85), 0 0 2px rgba(0,0,0,.9);
      }
      #reel .cap .w { display: inline-block; opacity: .55; }
      #reel .cap .w.em { opacity: 1; }
      #reel .txt { position: absolute; left: 80px; right: 160px; z-index: 9; text-align: center; font-family: ${font("title")}; }
      #reel .txt span {
        display: inline-block; font-weight: 900; line-height: 1.02; letter-spacing: -0.03em; color: ${c.text};
        text-shadow: 0 6px 24px rgba(0,0,0,.55), 0 2px 4px rgba(0,0,0,.6);
      }
      #reel .txt.hook { top: 250px; left: 70px; right: 70px; }
      #reel .txt.hook span { font-size: 96px; color: ${c.accent}; }
      #reel .txt.title { top: 300px; }
      #reel .txt.title span { font-size: 70px; }
      #reel .txt.label { top: 420px; }
      #reel .txt.label span { font-size: 50px; font-weight: 800; }
    </style>
  </head>
  <body>
    <div id="reel" data-composition-id="reel" data-start="0" data-width="${W}" data-height="${H}" data-fps="30">
${ctx.overlay ? "" : `      <div class="stage">
        <div class="vwrap" id="vwrap">
          <video id="vmain" src="assets/video.mp4" data-start="0" data-duration="${D}" data-media-start="0" data-track-index="0" muted playsinline></video>
        </div>
      </div>
      <audio id="voice" src="assets/voice.m4a" data-start="0" data-duration="${D}" data-track-index="1"></audio>`}
${brollEls}
${capDivs}
${textDivs}
    </div>
    <script src="https://cdn.jsdelivr.net/npm/gsap@3.14.2/dist/gsap.min.js"></script>
    <script>
      window.__timelines = window.__timelines || {};
      const tl = gsap.timeline({ paused: true });
      ${tl.join("\n      ")}
      tl.set({}, {}, ${D});
      window.__timelines["reel"] = tl;
    </script>
  </body>
</html>
`;
}

/** Shipped defaults, so a reel is never set in a fallback font: Garet (titles) and Inter Tight (captions). */
const DEFAULT_FONTS = join(REPO_ROOT, "library", "templates", "reel-01-split-carte", "assets", "fonts");

/** @font-face rules for the default fonts and the files the creator dropped in `workspace/signature/fonts/`. */
function fontFaces(fontsDirs: string[], outDir: string): string {
  mkdirSync(outDir, { recursive: true });
  return fontsDirs
    .filter((d) => existsSync(d))
    .flatMap((d) => readdirSync(d).map((f) => ({ d, f })))
    .filter(({ f }) => /\.(woff2?|ttf|otf)$/i.test(f) && !/italic/i.test(f))
    .map(({ d, f }) => {
      copyFileSync(join(d, f), join(outDir, f));
      const family = /inter-tight/i.test(f)
        ? "Inter Tight"
        : basename(f, extname(f)).replace(/[-_](regular|bold|black|heavy|medium|\d{3}.*)$/i, "");
      const weight = /black|heavy|900/i.test(f) ? 900 : /bold|700/i.test(f) ? 700 : /medium|500/i.test(f) ? 500 : 400;
      return `      @font-face { font-family: "${family}"; font-weight: ${weight}; src: url("assets/fonts/${f}"); }`;
    })
    .join("\n");
}

/**
 * Builds `work/comp/` — a HyperFrames project — from the project's `edit.json`,
 * the edited video, its transcript and the signature tokens.
 */
export async function buildComposition(
  slug: string,
  root?: string,
  /** `base`: the folder holding `edit.json`, its paths relative to it — a version's `source/` for a past edit. */
  opts: { overlay?: boolean; base?: string } = {},
): Promise<{ dir: string; duration: number; captions: number; inserts: { start: number; end: number }[]; series: string | null }> {
  const paths = projectPaths(slug, root);
  const base = opts.base ?? paths.dir;
  const planPath = join(base, "edit.json");
  if (!existsSync(planPath)) throw new Error(`edit.json manquant dans ${base}`);
  const plan = EditPlan.parse(JSON.parse(readFileSync(planPath, "utf8")));
  const video = resolve(base, plan.video);
  const { duration } = await probe(video);
  const transcript = Transcript.parse(JSON.parse(readFileSync(resolve(base, plan.transcript), "utf8")));
  const captions = groupCaptions(transcript.words, { maxWords: plan.captions.maxWords, emphasis: plan.captions.emphasis });
  const edlPath = resolve(base, plan.edl);
  const inserts = existsSync(edlPath) ? insertSpans(Edl.parse(JSON.parse(readFileSync(edlPath, "utf8"))).segments) : [];

  const dir = join(paths.work, opts.overlay ? "comp-overlay" : "comp");
  const assets = join(dir, "assets");
  mkdirSync(assets, { recursive: true });
  if (!opts.overlay) copyFileSync(video, join(assets, "video.mp4"));
  if (!opts.overlay) await execOk("ffmpeg", ["-y", "-v", "error", "-i", video, "-vn", "-c:a", "aac", "-b:a", "256k", join(assets, "voice.m4a")]);

  const broll = new Map<string, string>();
  plan.broll.forEach((b, i) => {
    const src = resolve(base, b.src);
    const name = `broll-${i}${extname(src).toLowerCase()}`;
    copyFileSync(src, join(assets, name));
    broll.set(b.src, `assets/${name}`);
  });

  const signature = projectSignature(slug, root);
  const html = composeHtml(plan, {
    duration,
    captions,
    tokens: signature.tokens,
    fontFaces: fontFaces([DEFAULT_FONTS, ...signature.fonts], join(assets, "fonts")),
    broll,
    inserts,
    overlay: opts.overlay,
  });
  writeFileSync(join(dir, "index.html"), html);
  if (!existsSync(join(dir, "hyperframes.json"))) writeFileSync(join(dir, "hyperframes.json"), JSON.stringify(HYPERFRAMES_JSON, null, 2) + "\n");
  return { dir, duration, captions: captions.length, inserts, series: signature.series?.id ?? null };
}
