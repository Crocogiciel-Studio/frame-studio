import { useEffect, useState, type FormEvent } from "react";
import { api, type ProjectMeta, type Series } from "./api";
import { SeriesPicker } from "./SeriesPicker";

export function Projects() {
  const [projects, setProjects] = useState<ProjectMeta[] | null>(null);
  const [title, setTitle] = useState("");
  const [series, setSeries] = useState<string | null>(null);
  const [allSeries, setAllSeries] = useState<Series[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.projects().then(setProjects, (e: Error) => setError(e.message));
    api.series().then(setAllSeries, () => {});
  }, []);

  async function create(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    try {
      const p = await api.createProject(title.trim(), series ?? undefined);
      location.hash = `#/p/${p.slug}`;
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <section className="projects">
      <form className="new-project" onSubmit={create}>
        <h1>Nouveau reel</h1>
        <p className="muted">Donne-lui un nom, tu déposeras tes rushes et ton idée juste après.</p>
        <div className="row">
          <input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder="ex. Mondiaux d'apnée" />
          <button type="submit" disabled={!title.trim()}>
            Créer
          </button>
        </div>
        <SeriesPicker value={series ?? undefined} onChange={setSeries} />
        {error && <p className="error-text">{error}</p>}
      </form>

      <h2>Projets</h2>
      {projects === null ? (
        <p className="muted">Chargement…</p>
      ) : projects.length === 0 ? (
        <p className="muted">Aucun projet pour l'instant.</p>
      ) : (
        <ul className="project-list">
          {projects.map((p) => (
            <li key={p.slug}>
              <a href={`#/p/${p.slug}`}>
                <span>
                  <strong>{p.title}</strong>{" "}
                  {p.series && <span className="badge">{allSeries.find((x) => x.id === p.series)?.name ?? p.series}</span>}
                  <br />
                  <span className="muted">{new Date(p.createdAt).toLocaleDateString("fr-FR", { day: "numeric", month: "long" })}</span>
                </span>
                {p.stage && (
                  <span className={`stage ${p.stage.turn}`}>
                    {p.stage.turn === "creator" ? "À toi" : "Agent"} · {p.stage.label}
                  </span>
                )}
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
