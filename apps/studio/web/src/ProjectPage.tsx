import { useCallback, useEffect, useState, type DragEvent } from "react";
import { api, sendMessage, type ChatEntry, type ProjectState } from "./api";
import { Chat } from "./Chat";

const CHECK_LABELS: Record<string, string> = {
  streams: "Image et son",
  "start-pts": "Démarrage",
  "first-frame": "Premier plan",
  "black-bars": "Bandes noires",
  size: "Format",
  "dead-air": "Silences",
  repeats: "Répétitions",
  sentinels: "Fins de phrases",
  loudness: "Volume",
};

export function ProjectPage({ slug }: { slug: string }) {
  const [state, setState] = useState<ProjectState | null>(null);
  const [entries, setEntries] = useState<ChatEntry[]>([]);
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const s = await api.project(slug);
      setState(s);
      setBusy((b) => b || s.busy);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [slug]);

  useEffect(() => {
    void refresh();
    api.chat(slug).then(setEntries, () => {});
  }, [slug, refresh]);

  // While the agent works, new versions land on disk: poll for them.
  useEffect(() => {
    if (!busy) return;
    const t = setInterval(() => void refresh(), 4000);
    return () => clearInterval(t);
  }, [busy, refresh]);

  async function send(text: string) {
    setError(null);
    setBusy(true);
    setEntries((e) => [...e, { at: new Date().toISOString(), role: "user", text }]);
    try {
      await sendMessage(slug, text, (event) => setEntries((e) => [...e, { at: new Date().toISOString(), role: "agent", event }]));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      void refresh();
    }
  }

  async function upload(files: FileList | File[]) {
    setError(null);
    for (const file of Array.from(files)) {
      setUploading(file.name);
      try {
        await api.uploadRush(slug, file);
      } catch (e) {
        setError(`${file.name} : ${(e as Error).message}`);
      }
    }
    setUploading(null);
    void refresh();
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    void upload(e.dataTransfer.files);
  }

  if (!state) return <p className="muted pad">{error ?? "Chargement…"}</p>;

  const latest = state.versions.at(-1);
  const current = state.versions.find((v) => v.name === selected) ?? latest;
  const rushUrl = state.rushes.find((r) => r.url === selected)?.url;
  const src = rushUrl ?? current?.video ?? state.rushes[0]?.url;

  return (
    <div className="project">
      <section className="left">
        <h1>{state.meta.title}</h1>
        {error && <div className="banner error">{error}</div>}
        <Chat
          entries={entries}
          busy={busy}
          onSend={(t) => void send(t)}
          onStop={() => void api.stop(slug)}
        />
      </section>

      <section className="right">
        <div className="preview">{src ? <video key={src} src={src} controls playsInline /> : <div className="placeholder">La preview apparaîtra ici</div>}</div>

        <div className="panel" onDragOver={(e) => e.preventDefault()} onDrop={onDrop}>
          <h3>Versions</h3>
          {state.versions.length === 0 ? (
            <p className="muted">Pas encore de montage.</p>
          ) : (
            <ul className="versions">
              {state.versions.map((v) => (
                <li key={v.name} className={v.name === current?.name && !rushUrl ? "active" : ""}>
                  <button className="link" onClick={() => setSelected(v.name)} disabled={!v.video}>
                    {v.name}
                  </button>
                  {v.report ? (
                    <span className={`badge ${v.report.ok ? "ok" : "ko"}`}>{v.report.ok ? "contrôles OK" : "contrôles en échec"}</span>
                  ) : (
                    <span className="badge">en cours</span>
                  )}
                </li>
              ))}
            </ul>
          )}
          {current?.report && !rushUrl && (
            <ul className="checks">
              {current.report.checks.map((c) => (
                <li key={c.id} className={c.ok ? "ok" : "ko"} title={c.detail}>
                  {c.ok ? "✓" : "✗"} {CHECK_LABELS[c.id] ?? c.id}
                  {!c.ok && <span className="muted"> — {c.detail}</span>}
                </li>
              ))}
            </ul>
          )}

          <h3>Rushes</h3>
          <ul className="rushes">
            {state.rushes.map((r) => (
              <li key={r.name}>
                <button className="link" onClick={() => setSelected(r.url)}>
                  {r.name}
                </button>
                <span className="muted">{(r.size / 1e6).toFixed(0)} Mo</span>
              </li>
            ))}
          </ul>
          <label className="dropzone">
            <input type="file" accept="video/*" multiple hidden onChange={(e) => e.target.files && void upload(e.target.files)} />
            {uploading ? `Envoi de ${uploading}…` : "Glisse tes rushes ici, ou clique pour choisir"}
          </label>
        </div>
      </section>
    </div>
  );
}
