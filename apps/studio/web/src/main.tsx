import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { api, type Status } from "./api";
import { ProjectPage } from "./ProjectPage";
import { Projects } from "./Projects";
import { SignaturePage } from "./SignaturePage";
import "./styles.css";

function useHash(): string {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const on = () => setHash(location.hash);
    addEventListener("hashchange", on);
    return () => removeEventListener("hashchange", on);
  }, []);
  return hash;
}

function App() {
  const hash = useHash();
  const [status, setStatus] = useState<Status | null>(null);
  useEffect(() => {
    api.status().then(setStatus, () => setStatus(null));
  }, [hash]);
  const slug = hash.match(/^#\/p\/([a-z0-9-]+)/)?.[1];
  const onSignature = hash.startsWith("#/signature");

  return (
    <div className="shell">
      <header className="topbar">
        <a href="#/" className="brand">
          Frame Studio
        </a>
        <nav>
          <a href="#/" className={slug || onSignature ? "" : "active"}>
            Projets
          </a>
          <a href="#/signature" className={onSignature ? "active" : ""}>
            Signature
          </a>
        </nav>
        <div className="agent-pill" title={status?.error ?? undefined}>
          {status?.backend ? (
            <>
              <span className="dot ok" /> {status.backend === "claude" ? "Claude Code" : "Codex"}
            </>
          ) : (
            <>
              <span className="dot ko" /> aucun agent
            </>
          )}
        </div>
      </header>
      {status?.error && <div className="banner error">{status.error}</div>}
      {status && !status.signature && !onSignature && (
        <div className="banner">
          Pas encore de signature de montage : <a href="#/signature">crée-la d'abord</a>, l'agent montera tes reels avec.
        </div>
      )}
      <main>{onSignature ? <SignaturePage /> : slug ? <ProjectPage slug={slug} /> : <Projects />}</main>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
