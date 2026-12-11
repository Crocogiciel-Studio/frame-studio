import { useCallback, useEffect, useRef, useState, type DragEvent } from "react";
import { JourneyBar } from "./JourneyBar";
import { api, type ProjectState } from "./api";
import { Chat } from "./Chat";
import { capcutMessage, KitPanel } from "./KitPanel";
import { SeriesPicker } from "./SeriesPicker";
import { FeedbackPlayer } from "./FeedbackPlayer";
import { StoryboardView } from "./StoryboardView";
import { useChat } from "./useChat";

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
  const [selected, setSelected] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState<string | null>(null);
  const [tab, setTab] = useState<"preview" | "storyboard">("preview");
  const [draft, setDraft] = useState<{ text: string; key: number }>();
  const rushPicker = useRef<HTMLInputElement>(null);

  const refresh = useCallback(async () => {
    try {
      setState(await api.project(slug));
    } catch (e) {
      setError((e as Error).message);
    }
  }, [slug]);
  const chat = useChat(`/api/projects/${slug}`, refresh);
  const busy = chat.busy || Boolean(state?.busy);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // A plan waiting for validation is what the creator needs to see first.
  const awaitingValidation = Boolean(state?.storyboard && !state.storyboard.validated);
  useEffect(() => {
    if (awaitingValidation) setTab("storyboard");
  }, [awaitingValidation]);

  // While the agent works, new versions land on disk: poll for them.
  useEffect(() => {
    if (!busy) return;
    const t = setInterval(() => void refresh(), 4000);
    return () => clearInterval(t);
  }, [busy, refresh]);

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
  const previous = current ? state.versions[state.versions.indexOf(current) - 1] : undefined;
  const src = rushUrl ?? current?.video ?? state.rushes[0]?.url;

  const approvedVideo = state.versions.find((v) => v.name === state.meta.approved)?.video ?? null;

  return (
    <div className="project-page">
      <JourneyBar
        journey={state.journey}
        busy={busy}
        slug={slug}
        videoUrl={approvedVideo}
        on={{
          uploadRushes: () => rushPicker.current?.click(),
          writeIdea: () =>
            setDraft({
              text: "Mon idée : \nCe que je veux qu'on ressente : \nUne phrase à garder absolument : ",
              key: Date.now(),
            }),
          openStoryboard: () => setTab("storyboard"),
          openVersion: (v) => {
            setSelected(v);
            setTab("preview");
          },
          approve: async (v) => {
            await api.approve(slug, v);
            await refresh();
          },
          nudgeAgent: (m) => void chat.send(m),
          openKit: () => document.getElementById("kit")?.scrollIntoView({ behavior: "smooth", block: "start" }),
        }}
      />
    <div className="project">
      <section className="left">
        <div className="project-head">
          <h1>{state.meta.title}</h1>
          <SeriesPicker
            value={state.meta.series}
            disabled={busy}
            onChange={async (id) => {
              setError(null);
              try {
                await api.setProjectSeries(slug, id);
                await refresh();
              } catch (e) {
                setError((e as Error).message);
              }
            }}
          />
        </div>
        {(error ?? chat.error) && <div className="banner error">{error ?? chat.error}</div>}
        <Chat
          entries={chat.entries}
          busy={busy}
          onSend={(t, files) => void chat.send(t, files)}
          onAttach={chat.attach}
          onStop={chat.stop}
          draft={draft}
          empty={
            <>
              <p>Dépose tes rushes à droite, puis raconte ton idée :</p>
              <p className="muted">« Je raconte mes mondiaux d'apnée, je veux un reel dynamique qui donne envie d'essayer. »</p>
            </>
          }
        />
      </section>

      <section className="right">
        {state.storyboard && (
          <div className="tabs">
            <button className={tab === "preview" ? "tab active" : "tab"} onClick={() => setTab("preview")}>
              Vidéo
            </button>
            <button className={tab === "storyboard" ? "tab active" : "tab"} onClick={() => setTab("storyboard")}>
              Storyboard {!state.storyboard.validated && <span className="dot warn" />}
            </button>
          </div>
        )}
        {tab === "storyboard" && state.storyboard ? (
          <StoryboardView
            storyboard={state.storyboard}
            onValidate={async () => {
              await api.validateStoryboard(slug);
              await refresh();
              void chat.send("J'ai validé le storyboard. Tu peux monter.");
            }}
          />
        ) : current?.video && !rushUrl ? (
          <FeedbackPlayer
            key={current.name}
            slug={slug}
            version={current.name}
            src={current.video}
            previous={previous?.video ? { name: previous.name, src: previous.video } : undefined}
            onApply={(message) => void chat.send(message)}
          />
        ) : (
          <div className="preview">{src ? <video key={src} src={src} controls playsInline /> : <div className="placeholder">La preview apparaîtra ici</div>}</div>
        )}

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
                  {v.video && v.report?.ok && (
                    <a className="export" href={v.video} download={`${slug}-${v.name}.mp4`}>
                      Exporter
                    </a>
                  )}
                  {v.name === state.meta.approved && <span className="badge ok">gardée</span>}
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

          <div id="kit">
            <KitPanel slug={slug} busy={busy} onCapcut={(v) => void chat.send(capcutMessage(v))} />
          </div>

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
            <input ref={rushPicker} type="file" accept="video/*" multiple hidden onChange={(e) => e.target.files && void upload(e.target.files)} />
            {uploading ? `Envoi de ${uploading}…` : "Glisse tes rushes ici, ou clique pour choisir"}
          </label>
        </div>
      </section>
    </div>
    </div>
  );
}
