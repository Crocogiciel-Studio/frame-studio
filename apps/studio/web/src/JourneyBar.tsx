import type { Journey } from "./api";

export interface JourneyHandlers {
  uploadRushes: () => void;
  writeIdea: () => void;
  openStoryboard: () => void;
  openVersion: (version: string) => void;
  approve: (version: string | null) => void;
  nudgeAgent: (message: string) => void;
  openKit: () => void;
}

/** What to say to an agent that should be working and is not. */
const NUDGE: Partial<Record<Journey["current"], string>> = {
  storyboard: "Étudie mes rushes et propose-moi un storyboard.",
  edit: "Le storyboard est validé, tu peux monter.",
};

/**
 * Where the project stands and the one thing to do next. Computed by the
 * engine from the files (`bin/frame status`), so the agent sees the same step.
 */
export function JourneyBar(props: { journey: Journey; busy: boolean; videoUrl: string | null; slug: string; on: JourneyHandlers }) {
  const { journey: j, busy, on } = props;
  const agentTurn = busy || j.turn === "agent";

  return (
    <div className="journey">
      <ol className="steps">
        {j.steps.map((s, i) => (
          <li key={s.id} className={`step ${s.state}`}>
            <span className="bullet">{s.state === "done" ? "✓" : i + 1}</span>
            {s.label}
          </li>
        ))}
      </ol>

      <div className={`next ${agentTurn ? "agent" : "creator"}`}>
        <span className="who">{busy ? "L'agent travaille" : agentTurn ? "Au tour de l'agent" : "À toi"}</span>
        <p>{busy ? "Suis ses étapes dans le chat. Tu peux quitter la page, il continue." : j.next}</p>
        {!busy && (
          <div className="actions">
            {j.action === "open-signature" && (
              <a className="button" href="#/signature">
                Créer ma signature
              </a>
            )}
            {j.action === "upload-rushes" && <button onClick={on.uploadRushes}>Choisir mes rushes</button>}
            {j.action === "write-idea" && <button onClick={on.writeIdea}>Écrire mon idée</button>}
            {j.action === "wait-agent" && NUDGE[j.current] && (
              <button className="secondary" onClick={() => on.nudgeAgent(NUDGE[j.current]!)}>
                Relancer l'agent
              </button>
            )}
            {j.action === "open-storyboard" && <button onClick={on.openStoryboard}>Voir le storyboard</button>}
            {j.action === "review-version" && j.version && (
              <>
                <button onClick={() => on.openVersion(j.version!)}>Voir la {j.version}</button>
                <button className="secondary" onClick={() => on.approve(j.version)}>
                  Elle me va, je la garde
                </button>
              </>
            )}
            {j.action === "export" && j.version && (
              <>
                {props.videoUrl && (
                  <a className="button" href={props.videoUrl} download={`${props.slug}-${j.version}.mp4`}>
                    Télécharger la {j.version}
                  </a>
                )}
                <button className="secondary" onClick={on.openKit}>
                  Finir dans CapCut
                </button>
                <button className="link muted" onClick={() => on.approve(null)}>
                  Changer d'avis
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
