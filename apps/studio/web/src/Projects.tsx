import { useEffect, useState, type FormEvent } from "react";
import { api, type ProjectMeta } from "./api";

export function Projects() {
  const [projects, setProjects] = useState<ProjectMeta[] | null>(null);
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.projects().then(setProjects, (e: Error) => setError(e.message));
  }, []);

  async function create(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    try {
      const p = await api.createProject(title.trim());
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
                <strong>{p.title}</strong>
                <span className="muted">{new Date(p.createdAt).toLocaleDateString("fr-FR", { day: "numeric", month: "long" })}</span>
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
