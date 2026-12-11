import { useState } from "react";
import type { Storyboard } from "./api";

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

export function StoryboardView(props: { storyboard: Storyboard; onValidate: () => Promise<void> }) {
  const sb = props.storyboard;
  const [sending, setSending] = useState(false);
  const total = sb.sequences.reduce((t, s) => t + ((s.end ?? s.start) - s.start), 0);

  return (
    <div className="storyboard">
      <div className="sb-head">
        <div>
          <strong>{sb.title}</strong>
          <p className="muted">
            {sb.sequences.length} séquences · ~{Math.round(total)} s (cible {sb.targetDuration} s)
          </p>
        </div>
        {sb.validated ? (
          <span className="badge ok">validé</span>
        ) : (
          <button
            disabled={sending}
            onClick={async () => {
              setSending(true);
              await props.onValidate().finally(() => setSending(false));
            }}
          >
            Valider le storyboard
          </button>
        )}
      </div>
      <p className="hook">
        <span className="muted">Hook</span> « {sb.hook.says} » <em>{sb.hook.text}</em>
      </p>
      <ol className="sequences">
        {sb.sequences.map((s) => (
          <li key={s.id}>
            {sb.thumbs[s.id] ? <img src={sb.thumbs[s.id]} alt="" /> : <div className="thumb-ph" />}
            {"insert" in s ? (
              <div>
                <p className="purpose">
                  🎬 {s.purpose} <span className="muted">· clip joué tel quel{s.end !== undefined && ` · ${(s.end - s.start).toFixed(1)} s`}</span>
                </p>
                <p className="muted">{s.insert.split("/").at(-1)}</p>
                {s.visual && <p className="muted">{s.visual}</p>}
              </div>
            ) : (
              <div>
                <p className="purpose">
                  {s.purpose} <span className="muted">· {s.rush} {fmt(s.start)}–{fmt(s.end)}</span>
                </p>
                <p>« {s.says} »</p>
                {s.text && <p className="on-screen">{s.text}</p>}
                {s.visual && <p className="muted">{s.visual}</p>}
              </div>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}
