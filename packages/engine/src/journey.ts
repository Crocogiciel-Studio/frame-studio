import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { listVersions, projectPaths, readProject, workspaceRoot } from "./project.js";
import { Report } from "./schema.js";
import { listReferences, readTokens, signaturePaths } from "./signature.js";
import { isValidated, readStoryboard } from "./storyboard.js";
import { readHandoff } from "./capcut.js";

// Where a creator stands, computed from the files alone. The app shows it as
// the next thing to do; the agent reads the same answer, so both agree on the
// step instead of each guessing.

export type StepState = "done" | "current" | "todo";

/** What the app offers as the next move: a button, not a paragraph. */
export type NextAction =
  | "open-signature"
  | "upload-rushes"
  | "write-idea"
  | "wait-agent"
  | "open-storyboard"
  | "review-version"
  | "export";

export interface Step {
  id: "signature" | "rushes" | "idea" | "storyboard" | "edit" | "review" | "export";
  label: string;
  state: StepState;
}

export interface Journey {
  steps: Step[];
  /** The first step not done. */
  current: Step["id"];
  /** One sentence for the creator, in French: what to do now, or what the agent is doing. */
  next: string;
  action: NextAction;
  /** Who moves next: the creator, or the agent. */
  turn: "creator" | "agent";
  /** The version the creator reviews or exports, when there is one. */
  version: string | null;
}

const LABELS: Record<Step["id"], string> = {
  signature: "Signature",
  rushes: "Rushes",
  idea: "Idée",
  storyboard: "Storyboard",
  edit: "Montage",
  review: "Retours",
  export: "Export",
};

const ORDER: Step["id"][] = ["signature", "rushes", "idea", "storyboard", "edit", "review", "export"];

const VIDEO = /\.(mp4|mov|m4v|webm|mkv)$/i;

function hasUserMessage(chatPath: string): boolean {
  return existsSync(chatPath) && readFileSync(chatPath, "utf8").includes('"role":"user"');
}

function readReport(slug: string, version: string, root: string) {
  const path = join(projectPaths(slug, root).versions, version, "report.json");
  if (!existsSync(path)) return null;
  try {
    return Report.parse(JSON.parse(readFileSync(path, "utf8")));
  } catch {
    return null;
  }
}

/** Marks a version as the one the creator keeps. Versions themselves are never rewritten. */
export function approveVersion(slug: string, version: string | null, root = workspaceRoot()) {
  if (version && !listVersions(slug, root).includes(version)) throw new Error(`version inconnue : ${version}`);
  const { approved: _old, ...meta } = readProject(slug, root);
  const next = version ? { ...meta, approved: version } : meta;
  writeFileSync(projectPaths(slug, root).meta, JSON.stringify(next, null, 2) + "\n");
  return next;
}

export function projectJourney(slug: string, root = workspaceRoot()): Journey {
  const paths = projectPaths(slug, root);
  const meta = readProject(slug, root);
  let storyboard = null;
  try {
    storyboard = readStoryboard(slug, root);
  } catch {
    // Being written by the agent: counts as not there yet.
  }
  const versions = listVersions(slug, root);
  const delivered = versions.filter((v) => readReport(slug, v, root));
  const latest = delivered.at(-1) ?? null;
  const approved = meta.approved && versions.includes(meta.approved) ? meta.approved : null;

  const done: Record<Step["id"], boolean> = {
    signature: existsSync(signaturePaths(root).rules),
    rushes: existsSync(paths.rushes) && readdirSync(paths.rushes).some((n) => VIDEO.test(n)),
    idea: Boolean(storyboard) || hasUserMessage(paths.chat),
    storyboard: Boolean(storyboard && isValidated(storyboard)),
    edit: delivered.length > 0,
    review: Boolean(approved),
    // Finished when it left for CapCut, as a kit or through the plugin.
    export:
      Boolean(approved) &&
      (existsSync(join(paths.dir, "export", "capcut", "kit.json")) || readHandoff(slug, root)?.status === "sent"),
  };
  const current = ORDER.find((id) => !done[id]) ?? "export";
  const steps = ORDER.map((id) => ({ id, label: LABELS[id], state: (done[id] ? "done" : id === current ? "current" : "todo") as StepState }));

  const report = latest ? readReport(slug, latest, root) : null;
  const guide = ((): Pick<Journey, "next" | "action" | "turn"> => {
    switch (current) {
      case "signature":
        return { next: "Crée d'abord ta signature de montage : l'agent montera tous tes reels avec.", action: "open-signature", turn: "creator" };
      case "rushes":
        return { next: "Dépose tes rushes : les vidéos brutes que tu as tournées.", action: "upload-rushes", turn: "creator" };
      case "idea":
        return { next: "Raconte ton idée à l'agent dans le chat : le sujet, ce que tu veux faire ressentir, une phrase à garder.", action: "write-idea", turn: "creator" };
      case "storyboard":
        return storyboard
          ? { next: "Relis le storyboard proposé par l'agent : valide-le, ou dis-lui dans le chat ce qu'il faut changer.", action: "open-storyboard", turn: "creator" }
          : { next: "L'agent étudie tes rushes et prépare le storyboard. S'il ne travaille pas, demande-le-lui dans le chat.", action: "wait-agent", turn: "agent" };
      case "edit":
        return { next: "Storyboard validé : l'agent monte le reel. La première version arrive dans « Versions ».", action: "wait-agent", turn: "agent" };
      case "review":
        return report && !report.ok
          ? { next: `La ${latest} a des contrôles en échec : regarde-la, puis demande à l'agent de corriger, ou garde-la si elle te va.`, action: "review-version", turn: "creator" }
          : { next: `Regarde la ${latest}. Clique sur la vidéo pour épingler un retour à l'instant précis, puis « Appliquer ». Si elle te va, garde-la.`, action: "review-version", turn: "creator" };
      case "export":
        return { next: `Tu gardes la ${approved}. Télécharge-la pour la publier, ou prépare le kit pour la finir dans CapCut.`, action: "export", turn: "creator" };
    }
  })();

  return { steps, current, ...guide, version: current === "export" ? approved : latest };
}

/** Onboarding of the signature, from its files: what is there, what is missing. */
export function signatureJourney(root = workspaceRoot()) {
  const sig = signaturePaths(root);
  const tokens = readTokens(root);
  const references = listReferences(root).length;
  const items = [
    { id: "talk", label: "Présente-toi à l'agent (plateforme, public, sujet)", done: hasUserMessage(sig.chat) },
    { id: "brand", label: "Ta charte : couleurs, polices, logo", done: Object.keys(tokens.colors).length > 0 },
    { id: "references", label: `2 à 5 reels que tu aimes (${references}/2)`, done: references >= 2 },
    { id: "rules", label: "Tes règles validées avec l'agent", done: existsSync(sig.rules) },
  ];
  return { items, ready: items.every((i) => i.done) || existsSync(sig.rules), next: items.find((i) => !i.done)?.label ?? null };
}
