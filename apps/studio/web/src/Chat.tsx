import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import type { ChatEntry } from "./api";

/** Bold, inline code and line breaks: enough for an agent's replies, no HTML injection. */
function rich(text: string): ReactNode[] {
  return text.split("\n").map((line, i) => (
    <p key={i}>
      {line.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((part, j) =>
        part.startsWith("**") && part.endsWith("**") ? (
          <strong key={j}>{part.slice(2, -2)}</strong>
        ) : part.startsWith("`") && part.endsWith("`") ? (
          <code key={j}>{part.slice(1, -1)}</code>
        ) : (
          part
        ),
      )}
    </p>
  ));
}

function toolLabel(name: string, input: string): string {
  try {
    const parsed = JSON.parse(input) as { command?: string; file_path?: string; skill?: string; description?: string };
    if (parsed.description) return parsed.description;
    if (parsed.command) return parsed.command;
    if (parsed.file_path) return `${name} ${parsed.file_path.split("/").slice(-2).join("/")}`;
    if (parsed.skill) return `skill ${parsed.skill}`;
  } catch {
    // Codex sends the raw command line.
  }
  return `${name} ${input}`.trim();
}

type Block =
  | { kind: "user"; text: string; key: string }
  | { kind: "agent"; text: string; key: string }
  | { kind: "tools"; items: { label: string; failed: boolean }[]; key: string }
  | { kind: "error"; text: string; key: string };

/** Folds the raw event log into what a person wants to read: messages, and the steps in between. */
function toBlocks(entries: ChatEntry[]): Block[] {
  const blocks: Block[] = [];
  const failed = new Set(entries.flatMap((e) => (e.role === "agent" && e.event.type === "tool_result" && e.event.isError ? [e.event.id] : [])));
  entries.forEach((e, i) => {
    const key = `${i}`;
    if (e.role === "user") return blocks.push({ kind: "user", text: e.text, key });
    const ev = e.event;
    if (ev.type === "text") return blocks.push({ kind: "agent", text: ev.text, key });
    if (ev.type === "error") return blocks.push({ kind: "error", text: ev.message, key });
    if (ev.type === "tool") {
      const last = blocks.at(-1);
      const item = { label: toolLabel(ev.name, ev.input), failed: failed.has(ev.id) };
      if (last?.kind === "tools") last.items.push(item);
      else blocks.push({ kind: "tools", items: [item], key });
    }
  });
  return blocks;
}

export function Chat(props: { entries: ChatEntry[]; busy: boolean; onSend: (text: string) => void; onStop: () => void }) {
  const [text, setText] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const blocks = toBlocks(props.entries);

  useEffect(() => end.current?.scrollIntoView({ block: "end" }), [props.entries.length, props.busy]);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!text.trim() || props.busy) return;
    props.onSend(text.trim());
    setText("");
  }

  return (
    <div className="chat">
      <div className="messages">
        {blocks.length === 0 && (
          <div className="empty">
            <p>Dépose tes rushes à droite, puis raconte ton idée :</p>
            <p className="muted">« Je raconte mes mondiaux d'apnée, je veux un reel dynamique qui donne envie d'essayer. »</p>
          </div>
        )}
        {blocks.map((b) =>
          b.kind === "tools" ? (
            <details key={b.key} className="tools">
              <summary>
                {b.items.length} étape{b.items.length > 1 ? "s" : ""} · {b.items.at(-1)!.label}
              </summary>
              <ul>
                {b.items.map((it, i) => (
                  <li key={i} className={it.failed ? "failed" : ""}>
                    {it.label}
                  </li>
                ))}
              </ul>
            </details>
          ) : (
            <div key={b.key} className={`bubble ${b.kind}`}>
              {rich(b.text)}
            </div>
          ),
        )}
        {props.busy && <div className="typing">L'agent travaille…</div>}
        <div ref={end} />
      </div>
      <form className="composer" onSubmit={submit}>
        <textarea
          value={text}
          placeholder="Écris à ton monteur…"
          rows={2}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) submit(e);
          }}
        />
        {props.busy ? (
          <button type="button" className="secondary" onClick={props.onStop}>
            Arrêter
          </button>
        ) : (
          <button type="submit" disabled={!text.trim()}>
            Envoyer
          </button>
        )}
      </form>
    </div>
  );
}
