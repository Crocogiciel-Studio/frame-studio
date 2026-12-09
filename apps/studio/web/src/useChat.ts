import { useCallback, useEffect, useState } from "react";
import { streamChat, type ChatEntry } from "./api";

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
    async (text: string) => {
      setError(null);
      setBusy(true);
      setEntries((e) => [...e, { at: new Date().toISOString(), role: "user", text }]);
      try {
        await streamChat(`${base}/chat`, text, (event) => setEntries((e) => [...e, { at: new Date().toISOString(), role: "agent", event }]));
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

  return { entries, busy, setBusy, error, send, stop };
}
