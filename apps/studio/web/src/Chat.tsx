import { useEffect, useRef, useState, type ClipboardEvent, type DragEvent, type FormEvent, type ReactNode } from "react";
import type { Attachment, ChatEntry } from "./api";

const ICON: Record<Attachment["kind"], string> = { video: "🎬", image: "🖼", audio: "🎙", document: "📄" };

function size(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} Ko`;
  if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(1)} Mo`;
  return `${(bytes / 1024 ** 3).toFixed(1)} Go`;
}

/** The files of a sent message: images shown small, the rest as a link. */
function Files({ files }: { files: Attachment[] }) {
  return (
    <div className="files">
      {files.map((f) =>
        f.kind === "image" ? (
          <a key={f.url} href={f.url} target="_blank" rel="noreferrer" className="file-thumb" title={f.name}>
            <img src={f.url} alt={f.name} />
          </a>
        ) : (
          <a key={f.url} href={f.url} target="_blank" rel="noreferrer" className="file-chip">
            {ICON[f.kind]} {f.name} <span className="muted">{size(f.size)}</span>
          </a>
        ),
      )}
    </div>
  );
}

/** A file in the composer: uploading as soon as it is picked, so sending is instant. */
interface Pending {
  id: number;
  name: string;
  state: "uploading" | "ready" | "failed";
  file?: Attachment;
  error?: string;
}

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
  | { kind: "user"; text: string; files?: Attachment[]; key: string }
  | { kind: "agent"; text: string; key: string }
  | { kind: "tools"; items: { label: string; failed: boolean }[]; key: string }
  | { kind: "error"; text: string; key: string };

/** Folds the raw event log into what a person wants to read: messages, and the steps in between. */
function toBlocks(entries: ChatEntry[]): Block[] {
  const blocks: Block[] = [];
  const failed = new Set(entries.flatMap((e) => (e.role === "agent" && e.event.type === "tool_result" && e.event.isError ? [e.event.id] : [])));
  entries.forEach((e, i) => {
    const key = `${i}`;
    if (e.role === "user") return blocks.push({ kind: "user", text: e.text, files: e.files, key });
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

export function Chat(props: {
  entries: ChatEntry[];
  busy: boolean;
  onSend: (text: string, files: Attachment[]) => void;
  /** Stores a file for the next message; without it the chat takes no files. */
  onAttach?: (file: File) => Promise<Attachment>;
  onStop: () => void;
  empty?: ReactNode;
  /** Text put in the composer for the person to finish; a new `key` puts it again. */
  draft?: { text: string; key: number };
}) {
  const [text, setText] = useState("");
  const input = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (!props.draft) return;
    setText(props.draft.text);
    input.current?.focus();
  }, [props.draft]);
  const [pending, setPending] = useState<Pending[]>([]);
  const [dragging, setDragging] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const nextId = useRef(0);
  const blocks = toBlocks(props.entries);
  const uploading = pending.some((p) => p.state === "uploading");
  const ready = pending.flatMap((p) => (p.state === "ready" && p.file ? [p.file] : []));
  const canSend = !props.busy && !uploading && Boolean(text.trim() || ready.length);

  function addFiles(list: FileList | File[]) {
    const attach = props.onAttach;
    if (!attach) return;
    for (const file of Array.from(list)) {
      const id = nextId.current++;
      setPending((p) => [...p, { id, name: file.name, state: "uploading" }]);
      attach(file).then(
        (stored) => setPending((p) => p.map((x) => (x.id === id ? { ...x, state: "ready", file: stored } : x))),
        (err: Error) => setPending((p) => p.map((x) => (x.id === id ? { ...x, state: "failed", error: err.message } : x))),
      );
    }
  }

  function onDrop(e: DragEvent) {
    if (!props.onAttach) return;
    e.preventDefault();
    e.stopPropagation();
    setDragging(false);
    addFiles(e.dataTransfer.files);
  }

  function onPaste(e: ClipboardEvent) {
    if (props.onAttach && e.clipboardData.files.length) {
      e.preventDefault();
      addFiles(e.clipboardData.files);
    }
  }

  // Braces matter: recent Chrome returns a Promise from scrollIntoView, and React
  // would take it for a cleanup function and crash calling it.
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [props.entries.length, props.busy]);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!canSend) return;
    props.onSend(text.trim(), ready);
    setText("");
    setPending((p) => p.filter((x) => x.state !== "ready"));
  }

  return (
    <div
      className={dragging ? "chat dragging" : "chat"}
      onDragOver={(e) => {
        if (!props.onAttach) return;
        e.preventDefault();
        e.stopPropagation();
        setDragging(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDragging(false);
      }}
      onDrop={onDrop}
    >
      <div className="messages">
        {blocks.length === 0 && <div className="empty">{props.empty}</div>}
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
              {b.kind === "user" && b.files?.length ? <Files files={b.files} /> : null}
              {b.text && rich(b.text)}
            </div>
          ),
        )}
        {props.busy && <div className="typing">L'agent travaille…</div>}
        <div ref={end} />
      </div>
      {pending.length > 0 && (
        <div className="pending">
          {pending.map((p) => (
            <span key={p.id} className={`file-chip ${p.state}`} title={p.error}>
              {p.state === "uploading" ? "⏳" : p.state === "failed" ? "⚠️" : ICON[p.file!.kind]} {p.name}
              {p.state === "failed" && <span className="muted"> · {p.error}</span>}
              <button type="button" className="link" aria-label={`Retirer ${p.name}`} onClick={() => setPending((all) => all.filter((x) => x.id !== p.id))}>
                ×
              </button>
            </span>
          ))}
        </div>
      )}
      <form className="composer" onSubmit={submit}>
        {props.onAttach && (
          <>
            <button type="button" className="secondary attach" title="Joindre des fichiers (vidéo, image, document…)" onClick={() => picker.current?.click()}>
              📎
            </button>
            <input
              ref={picker}
              type="file"
              multiple
              hidden
              onChange={(e) => {
                if (e.target.files) addFiles(e.target.files);
                e.target.value = "";
              }}
            />
          </>
        )}
        <textarea
          ref={input}
          value={text}
          placeholder={props.onAttach ? "Écris à ton monteur… (glisse ou colle des fichiers ici)" : "Écris à ton monteur…"}
          rows={2}
          onPaste={onPaste}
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
          <button type="submit" disabled={!canSend}>
            {uploading ? "Envoi des fichiers…" : "Envoyer"}
          </button>
        )}
      </form>
    </div>
  );
}
