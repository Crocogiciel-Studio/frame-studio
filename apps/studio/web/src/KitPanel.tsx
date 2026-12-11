import { useCallback, useEffect, useState } from "react";
import { api, type Kit, type KitState } from "./api";

const when = (iso: string) => new Date(iso).toLocaleString("fr-FR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });

/** What the creator does in CapCut with the kit, with the files to take. */
function KitResult({ kit, slug }: { kit: Kit; slug: string }) {
  const [revealed, setRevealed] = useState<string | null>(null);
  return (
    <div className="kit-result">
      <p>
        ✓ Kit {kit.version ? `de la ${kit.version}` : "du montage en cours"} prêt <span className="muted">· {when(kit.createdAt)}</span>
      </p>
      <ol className="kit-steps">
        <li>
          Dans CapCut, importe{" "}
          {kit.montageUrl ? (
            <a href={kit.montageUrl} download>
              montage-complet.mp4
            </a>
          ) : (
            "les plans du dossier « plans », dans l'ordre"
          )}{" "}
          et pose-le sur la timeline. C'est ton reel monté.
        </li>
        {kit.animationsUrl ? (
          <li>
            Importe{" "}
            <a href={kit.animationsUrl} download>
              animations.mov
            </a>{" "}
            et pose-le sur une piste <strong>au-dessus</strong>, calé au tout début. Son fond est transparent.
          </li>
        ) : (
          <li className="warn-text">
            Pas d'animations dans ce kit{kit.animationsError ? ` : ${kit.animationsError}` : " (le reel n'a pas encore de plan d'animation)"}.
          </li>
        )}
        <li>Ajoute tes sous-titres, textes et musique, puis exporte.</li>
      </ol>
      <p className="muted">
        Un mot coupé ? Le dossier contient aussi chaque plan seul (« plans ») et avec 1 s de marge (« plans-avec-marges »), et un LISEZMOI.
      </p>
      <div className="kit-folder">
        <code title={kit.dir}>{kit.dir}</code>
        {kit.canReveal && (
          <button
            type="button"
            className="secondary"
            onClick={async () => {
              await api.revealKit(slug);
              setRevealed("Dossier ouvert dans le Finder.");
            }}
          >
            Ouvrir le dossier
          </button>
        )}
        {!kit.canReveal && (
          <button
            type="button"
            className="secondary"
            onClick={async () => {
              await navigator.clipboard?.writeText(kit.dir);
              setRevealed("Chemin copié.");
            }}
          >
            Copier le chemin
          </button>
        )}
      </div>
      {revealed && <p className="muted">{revealed}</p>}
    </div>
  );
}

/**
 * The CapCut hand-off: start it, follow it (minutes, for the animations), then
 * know which files to take. The last kit stays shown when the page reopens.
 */
/** The message that starts the CapCut handoff; the skill does the rest. */
export const capcutMessage = (version: string | null) =>
  version
    ? `Envoie la ${version} dans mon CapCut (skill \`capcut-handoff\`, \`--version ${version}\`).`
    : "Envoie le montage en cours dans mon CapCut (skill `capcut-handoff`, `--version none`).";

const what = (v: string | null) => (v ? `la ${v}` : "le montage en cours");

export function KitPanel({ slug, busy, onCapcut }: { slug: string; busy: boolean; onCapcut: (version: string | null) => void }) {
  const [chosen, setChosen] = useState<string | null | undefined>(undefined);
  const [state, setState] = useState<KitState | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(() => api.kit(slug).then(setState, (e: Error) => setError(e.message)), [slug]);
  useEffect(() => {
    void refresh();
  }, [refresh]);

  const running = state?.state === "running";
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => void refresh(), 1500);
    return () => clearInterval(t);
  }, [running, refresh]);

  // Until the creator picks one: the version kept, else the latest.
  const version = chosen === undefined ? (state?.versions.default ?? null) : chosen;

  async function start() {
    setError(null);
    try {
      setState(await api.exportKit(slug, version));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  // After an agent turn (a CapCut send), the record changes on disk.
  useEffect(() => {
    if (!busy) void refresh();
  }, [busy, refresh]);

  const last = state?.state === "done" ? state.kit : state?.state === "failed" ? state.kit : null;
  const capcut = state?.capcut;
  return (
    <div className="kit">
      <h3>Continuer dans CapCut</h3>
      {state && state.versions.available.length > 1 && (
        <label className="kit-version">
          <span className="muted">Version à exporter</span>
          <select value={version ?? ""} onChange={(e) => setChosen(e.target.value || null)}>
            {state.versions.available.map((v) => (
              <option key={v} value={v}>
                {v}
                {v === state.versions.default ? " (par défaut)" : ""}
              </option>
            ))}
          </select>
        </label>
      )}
      {capcut?.enabled && (
        <div className="capcut-send">
          <button type="button" disabled={busy || running} onClick={() => onCapcut(version)}>
            Envoyer {what(version)} dans CapCut
          </button>
          <span className="muted">L'agent crée un brouillon dans ton compte CapCut : montage + animations.</span>
          {capcut.last && (
            <p className={capcut.last.status === "sent" ? "" : "warn-text"}>
              {capcut.last.status === "sent"
                ? `✓ ${capcut.last.version ? `${capcut.last.version} envoyée` : "Montage envoyé"} ${when(capcut.last.at)}${capcut.last.draft ? ` · brouillon « ${capcut.last.draft} »` : ""}. Ouvre CapCut avec ton compte.`
                : `✗ Envoi échoué ${when(capcut.last.at)} : ${capcut.last.detail}`}
            </p>
          )}
        </div>
      )}
      {state?.state === "none" && (
        <p className="muted">
          {capcut?.enabled ? "Ou fais-le à la main avec le kit : " : "Pour finir le reel toi-même (sous-titres, textes, musique) : "}
          le montage et les animations en fichiers séparés.
        </p>
      )}

      {running ? (
        <div className="kit-progress">
          <p>{state.progress?.label ?? "Démarrage…"}</p>
          <progress value={state.progress?.done ?? 0} max={state.progress?.total ?? 1} />
          <p className="muted">Tu peux continuer à travailler, le kit se prépare en arrière-plan.</p>
        </div>
      ) : (
        <button type="button" className={last ? "secondary" : ""} onClick={() => void start()}>
          {last ? `Refaire le kit avec ${what(version)}` : `Préparer le kit de ${what(version)}`}
        </button>
      )}

      {state?.state === "failed" && <p className="error-text">Le kit a échoué : {state.error}</p>}
      {error && <p className="error-text">{error}</p>}
      {last && !running && last.version !== version && (
        <p className="warn-text">Le kit ci-dessous est celui de {what(last.version)}, pas de {what(version)}.</p>
      )}
      {last && !running && <KitResult kit={last} slug={slug} />}
    </div>
  );
}
