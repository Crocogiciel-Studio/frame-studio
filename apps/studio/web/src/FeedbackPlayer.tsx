import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";
import { api, type Comment, type Zone } from "./api";

const tc = (t: number) => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, "0")}`;

/**
 * The version player the creator comments on: pause, optionally draw a zone on
 * the frame, type or say the remark; it is pinned at that instant.
 */
export function FeedbackPlayer(props: {
  slug: string;
  version: string;
  src: string;
  previous?: { name: string; src: string };
  onApply: (message: string) => void;
}) {
  const { slug, version } = props;
  const video = useRef<HTMLVideoElement>(null);
  const other = useRef<HTMLVideoElement>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [duration, setDuration] = useState(0);
  const [zone, setZone] = useState<Zone | null>(null);
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null);
  const [text, setText] = useState("");
  const [recording, setRecording] = useState<MediaRecorder | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [compare, setCompare] = useState(false);

  const load = useCallback(() => api.comments(slug, version).then(setComments, (e: Error) => setError(e.message)), [slug, version]);
  useEffect(() => {
    void load();
    setZone(null);
  }, [load]);

  const now = () => video.current?.currentTime ?? 0;

  // Drawing a zone pauses the video: a remark is about one precise frame.
  function point(e: PointerEvent<HTMLDivElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) };
  }
  function down(e: PointerEvent<HTMLDivElement>) {
    video.current?.pause();
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = point(e);
    setDrag(p);
    setZone({ x: p.x, y: p.y, w: 0, h: 0 });
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    if (!drag) return;
    const p = point(e);
    setZone({ x: Math.min(drag.x, p.x), y: Math.min(drag.y, p.y), w: Math.abs(p.x - drag.x), h: Math.abs(p.y - drag.y) });
  }
  function up() {
    setDrag(null);
    // A click without a drag means "this moment", not a zone.
    setZone((z) => (z && z.w > 0.02 && z.h > 0.02 ? z : null));
  }

  async function addTyped() {
    if (!text.trim()) return;
    setError(null);
    try {
      await api.addComment(slug, version, { time: now(), zone: zone ?? undefined, text: text.trim() });
      setText("");
      setZone(null);
      await load();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function toggleVoice() {
    if (recording) {
      recording.stop();
      return;
    }
    setError(null);
    try {
      video.current?.pause();
      const time = now();
      const pinned = zone;
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      rec.ondataavailable = (e) => chunks.push(e.data);
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        setRecording(null);
        try {
          await api.addVoice(slug, version, time, pinned ?? undefined, new Blob(chunks, { type: rec.mimeType }));
          setZone(null);
          await load();
        } catch (e) {
          setError((e as Error).message);
        }
      };
      rec.start();
      setRecording(rec);
    } catch {
      setError("micro inaccessible : autorise-le dans le navigateur");
    }
  }

  async function apply() {
    setError(null);
    try {
      const { message } = await api.takeBatch(slug, version);
      await load();
      props.onApply(message);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const pending = comments.filter((c) => c.status === "pending");
  const seek = (t: number) => {
    if (video.current) video.current.currentTime = t;
    if (other.current) other.current.currentTime = t;
  };

  return (
    <div className="feedback">
      <div className={compare ? "players compare" : "players"}>
        {compare && props.previous && (
          <figure>
            <video ref={other} src={props.previous.src} muted playsInline />
            <figcaption>{props.previous.name}</figcaption>
          </figure>
        )}
        <figure>
          <div className="frame">
            <video
              ref={video}
              src={props.src}
              controls={!compare}
              playsInline
              onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
              onPlay={() => void other.current?.play()}
              onPause={() => other.current?.pause()}
              onSeeked={(e) => other.current && (other.current.currentTime = e.currentTarget.currentTime)}
            />
            <div className="zone-layer" onPointerDown={down} onPointerMove={move} onPointerUp={up} title="Dessine une zone pour la commenter">
              {zone && <div className="zone" style={{ left: `${zone.x * 100}%`, top: `${zone.y * 100}%`, width: `${zone.w * 100}%`, height: `${zone.h * 100}%` }} />}
            </div>
          </div>
          {compare && <figcaption>{version}</figcaption>}
        </figure>
      </div>

      <div className="timeline" onClick={(e) => duration && seek(((e.clientX - e.currentTarget.getBoundingClientRect().left) / e.currentTarget.clientWidth) * duration)}>
        {duration > 0 &&
          comments.map((c) => (
            <span key={c.id} className={`marker ${c.status}`} style={{ left: `${(c.time / duration) * 100}%` }} title={`${tc(c.time)} ${c.text}`} />
          ))}
      </div>

      <div className="comment-bar">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          onFocus={() => video.current?.pause()}
          onKeyDown={(e) => e.key === "Enter" && void addTyped()}
          placeholder={zone ? "Ton commentaire sur la zone…" : "Ton commentaire à cet instant…"}
        />
        <button className={recording ? "secondary rec" : "secondary"} onClick={() => void toggleVoice()} title="Commentaire vocal">
          {recording ? "■ Stop" : "🎙"}
        </button>
        <button onClick={() => void addTyped()} disabled={!text.trim()}>
          Épingler
        </button>
      </div>
      {error && <p className="error-text">{error}</p>}

      <ul className="comments">
        {comments.map((c) => (
          <li key={c.id} className={c.status}>
            <button className="link" onClick={() => seek(c.time)}>
              {tc(c.time)}
            </button>
            <span>
              {c.zone && <span className="muted">▢ </span>}
              {c.audio && <span className="muted">🎙 </span>}
              {c.text}
            </span>
            {c.status === "pending" ? (
              <button className="link muted" onClick={() => void api.removeComment(slug, version, c.id).then(load)} title="Supprimer">
                ✕
              </button>
            ) : (
              <span className="muted">envoyé</span>
            )}
          </li>
        ))}
      </ul>

      <div className="feedback-actions">
        {props.previous && (
          <button className="secondary" onClick={() => setCompare((v) => !v)}>
            {compare ? "Fin de la comparaison" : `Comparer avec ${props.previous.name}`}
          </button>
        )}
        <button onClick={() => void apply()} disabled={pending.length === 0}>
          Appliquer {pending.length > 0 ? `(${pending.length})` : ""}
        </button>
      </div>
    </div>
  );
}
