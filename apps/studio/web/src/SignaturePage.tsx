import { useCallback, useEffect, useState, type FormEvent } from "react";
import { api, type Signature } from "./api";
import { Chat } from "./Chat";
import { useChat } from "./useChat";

/** Headings and bullets: the shape the `signature` skill writes. */
function Rules({ text }: { text: string }) {
  return (
    <div className="rules">
      {text.split("\n").map((line, i) => {
        if (line.startsWith("# ")) return null;
        if (line.startsWith("## ")) return <h4 key={i}>{line.slice(3)}</h4>;
        if (line.startsWith("- ")) return <p key={i} className="rule">{line.slice(2)}</p>;
        return line.trim() ? <p key={i}>{line}</p> : null;
      })}
    </div>
  );
}

export function SignaturePage() {
  const [sig, setSig] = useState<Signature | null>(null);
  const [url, setUrl] = useState("");
  const [note, setNote] = useState("");
  const [adding, setAdding] = useState(false);
  const [refError, setRefError] = useState<string | null>(null);

  const refresh = useCallback(async () => setSig(await api.signature()), []);
  const chat = useChat("/api/signature", refresh);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function addLink(e: FormEvent) {
    e.preventDefault();
    setAdding(true);
    setRefError(null);
    try {
      const ref = await api.addReferenceLink(url.trim(), note.trim());
      setUrl("");
      setNote("");
      await refresh();
      void chat.send(`J'ai ajouté la référence ${ref.id}. Ce que j'aime : ${ref.note || "(pas de commentaire)"}. Analyse-la et propose-moi des règles.`);
    } catch (err) {
      setRefError((err as Error).message);
    } finally {
      setAdding(false);
    }
  }

  async function addFile(file: File) {
    setAdding(true);
    setRefError(null);
    try {
      const ref = await api.addReferenceFile(file, note.trim());
      setNote("");
      await refresh();
      void chat.send(`J'ai ajouté la référence ${ref.id} (fichier). Ce que j'aime : ${ref.note || "(pas de commentaire)"}. Analyse-la et propose-moi des règles.`);
    } catch (err) {
      setRefError((err as Error).message);
    } finally {
      setAdding(false);
    }
  }

  return (
    <div className="project">
      <section className="left">
        <h1>Ma signature de montage</h1>
        {chat.error && <div className="banner error">{chat.error}</div>}
        <Chat
          entries={chat.entries}
          busy={chat.busy || Boolean(sig?.busy)}
          onSend={(t) => void chat.send(t)}
          onStop={chat.stop}
          empty={
            <>
              <p>Ta signature, c'est ce qui fait qu'un reel te ressemble : ta charte, tes émotions, les reels que tu aimes.</p>
              <button onClick={() => void chat.send("On crée ma signature de montage.")}>Commencer avec l'agent</button>
            </>
          }
        />
      </section>

      <section className="right">
        <div className="panel">
          <h3>Références</h3>
          <form className="ref-form" onSubmit={addLink}>
            <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="Lien Instagram ou TikTok d'un reel que tu aimes" />
            <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} placeholder="Ce que tu aimes dedans (les sous-titres, le rythme, l'intro…)" />
            <button type="submit" disabled={adding || !/^https?:\/\//.test(url.trim())}>
              {adding ? "Récupération…" : "Ajouter la référence"}
            </button>
          </form>
          {refError && <p className="error-text">{refError}</p>}
          <label className="dropzone">
            <input type="file" accept="video/*" hidden onChange={(e) => e.target.files?.[0] && void addFile(e.target.files[0])} />
            Le lien ne marche pas ? Dépose le fichier vidéo ici.
          </label>

          <ul className="references">
            {sig?.references.map((r) => (
              <li key={r.id}>
                <img src={r.sheet} alt="" />
                <div>
                  <p>{r.note || <span className="muted">sans commentaire</span>}</p>
                  <p className="muted">
                    {Math.round(r.duration)} s · {r.rhythm.cutsPerMinute} coupes/min
                  </p>
                </div>
              </li>
            ))}
          </ul>

          <h3>Ce que le montage ajoute</h3>
          {sig && (
            <div className="prefs">
              <label>
                <input
                  type="checkbox"
                  checked={sig.tokens.prefs.captions}
                  onChange={async (e) => {
                    await api.setPrefs({ captions: e.target.checked });
                    await refresh();
                  }}
                />
                Sous-titres incrustés
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={sig.tokens.prefs.texts}
                  onChange={async (e) => {
                    await api.setPrefs({ texts: e.target.checked });
                    await refresh();
                  }}
                />
                Textes à l'écran (hook, titres)
              </label>
              <p className="muted">Décoche ce que tu préfères ajouter toi-même dans Edits ou CapCut. Les animations restent.</p>
            </div>
          )}

          <h3>Charte</h3>
          {sig && Object.keys(sig.tokens.colors).length > 0 ? (
            <div className="swatches">
              {Object.entries(sig.tokens.colors).map(([k, v]) => (
                <span key={k} title={`${k} ${v}`} style={{ background: v }} />
              ))}
            </div>
          ) : (
            <p className="muted">Pas encore de couleurs.</p>
          )}
          {sig?.tokens.fonts && Object.keys(sig.tokens.fonts).length > 0 && (
            <p className="muted">Polices : {Object.values(sig.tokens.fonts).join(", ")}</p>
          )}

          <h3>Règles</h3>
          {sig?.exists ? <Rules text={sig.rules} /> : <p className="muted">Les règles apparaîtront ici une fois validées avec l'agent.</p>}
        </div>
      </section>
    </div>
  );
}
