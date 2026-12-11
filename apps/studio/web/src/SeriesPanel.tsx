import { useCallback, useEffect, useState, type FormEvent } from "react";
import { api, type Series } from "./api";

const WHERE: Record<Series["inserts"][number]["at"], string> = { start: "au tout début", "after-hook": "après le hook", end: "à la fin" };

/**
 * The series of the signature. The app only creates them; their rules and clips
 * are set with the agent, in the chat, in the creator's words.
 */
export function SeriesPanel(props: { onSend: (message: string) => void; onDraft: (text: string) => void; refreshKey: number }) {
  const [series, setSeries] = useState<Series[]>([]);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(() => api.series().then(setSeries, (e: Error) => setError(e.message)), []);
  useEffect(() => {
    void refresh();
  }, [refresh, props.refreshKey]);

  async function create(e: FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const s = await api.createSeries(name.trim(), "");
      setName("");
      await refresh();
      props.onSend(`J'ai créé la série « ${s.name} ». Aide-moi à définir ce qui la distingue de ma signature globale.`);
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <>
      <h3>Séries</h3>
      <p className="muted">
        Une série ajoute ses propres règles et clips (jingle, outro…) à ta signature, pour tous ses épisodes. Un projet peut être dans une série, ou dans
        aucune.
      </p>
      <ul className="series-list">
        {series.map((s) => (
          <li key={s.id}>
            <details>
              <summary>
                <strong>{s.name}</strong>{" "}
                <span className="muted">
                  · {s.projects} projet{s.projects > 1 ? "s" : ""}
                  {s.inserts.length > 0 && ` · ${s.inserts.map((i) => `${i.label} ${WHERE[i.at]}`).join(", ")}`}
                </span>
              </summary>
              {s.inserts.map((i) => (
                <p key={i.label}>
                  🎬 <a href={i.url} target="_blank" rel="noreferrer">{i.label}</a> <span className="muted">{WHERE[i.at]}</span>
                </p>
              ))}
              {s.rules ? <pre className="series-rules">{s.rules}</pre> : <p className="muted">Pas encore de règles propres.</p>}
              <button type="button" className="secondary" onClick={() => props.onDraft(`Pour la série « ${s.name} », `)}>
                Modifier avec l'agent
              </button>
            </details>
          </li>
        ))}
      </ul>
      <form className="row" onSubmit={create}>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nouvelle série, ex. Patatipatata" />
        <button type="submit" disabled={!name.trim()}>
          Créer
        </button>
      </form>
      {error && <p className="error-text">{error}</p>}
    </>
  );
}
