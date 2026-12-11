import { useCallback, useEffect, useState } from "react";
import { api, streamChat, type Attachment, type ChatEntry } from "./api";

/** Chat state for one target: `/api/projects/<slug>` or `/api/signature`. */
export function useChat(base: string, onTurnEnd: () => void) {
  const [entries, setEntries] = useState<ChatEntry[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(`${base}/chat`)
      .then((r) => (r.ok ? (r.json() as Promise<ChatEntry[]>) : []))
      .then(setEntries, () => {});
  }, [base]);

  const send = useCallback(
    async (text: string, files: Attachment[] = []) => {
      setError(null);
      setBusy(true);
      setEntries((e) => [...e, { at: new Date().toISOString(), role: "user", text, ...(files.length ? { files } : {}) }]);
      try {
        await streamChat(`${base}/chat`, text, files, (event) => setEntries((e) => [...e, { at: new Date().toISOString(), role: "agent", event }]));
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setBusy(false);
        onTurnEnd();
      }
    },
    [base, onTurnEnd],
  );

  const stop = useCallback(() => void fetch(`${base}/stop`, { method: "POST" }), [base]);

  const attach = useCallback((file: File) => api.uploadAttachment(base, file), [base]);

  return { entries, busy, setBusy, error, send, stop, attach };
}
