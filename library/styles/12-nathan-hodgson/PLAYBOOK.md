# Nathan Hodgson — Editing Playbook

> The DESIGN.md says what it looks like. This file says **how you build a whole reel** in
> this style. With the proof: the "apply to 100 jobs" reel (`Db3dRm9s1yg`, 59k views, his
> biggest of the month) broken down at the bottom.

The fundamental difference from [Nick Saraev](../13-nick-saraev/PLAYBOOK.md), measured
across the 10 reels: **Nathan's pace is IN the shot, not in the cut**. His shots hold 3 to
6 seconds — twice as long as Nick's — because inside, an interface executes continuously:
the request types itself, the statuses drop, the counter climbs. Nick cuts to create the
motion; for Nathan the motion IS the shot's content.

Corollary: this style is chosen when the subject is a **workflow** (a sequence of steps
you can replay), and Nick's when the subject is a **news item** (a tool that just came
out, to prove fast).

---

## The three laws

### 1. Every workflow step becomes a replayed UI sequence

Nathan's script is always a sequence of actions ("upload your CV", "say act as a
recruiter", "turn on agent mode"…). Each action = a shot where the interface **does the
action live**:

| The action spoken | What you see execute |
| --- | --- |
| "say / ask / tell Claude…" | the request TYPES ITSELF in the bubble (45 ms/char) — `t1-ui-run` |
| "upload your CV" | the file card drops into the drop zone |
| "turn on agent mode" | the menu opens, the toggle flips under a cursor |
| "it builds a spreadsheet" | the table rows drop one by one |
| "it applies for you" | badges flipping ✓ + counter climbing — `t1-ui-run` |
| the numeric result | the title whose number COUNTS — `t1-title-rule` |

So the render of the speech is an execution storyboard: you don't illustrate what he says,
you **replay** it.

### 2. The interfaces are redrawn, not captured

It's the exact opposite of Nick. A Retina screenshot shrunk to 1080 is illegible; Nathan
rebuilds the UI bigger, cleaner, with only the elements he's talking about. The composer
bar ("How can I help you today? · Chat · Opus 5") stays visible at the bottom as proof of
context. The only real screenshots: the third-party pages he comments on (a real job
posting, a real LinkedIn page), always zoomed with the **blue selection** as a highlighter
(`soc-doc-select`).

### 3. The sandwich breathes but never dies

The graphic/face edge lives between 44 and 60 %. When a UI sequence plays, it occupies the
top and the face talks at the bottom. Full-frame shots (title, end card) last 2-3 s max.
And even in a "long" shot, there is ALWAYS a motion in progress: the typing, a gauge, the
drift of the cream blocks. The QC test is the same as for Nick: frame by frame, if nothing
executes, nothing enters and no one talks on screen, the shot is dead.

---

## The recipe, step by step

1. **Script → beat-map**: break the script into actions. Each action gets a shot and an
   execution sequence (table above). The hook and payoff numbers get a `t1-title-rule`
   with a counter.
2. **Build the UIs**: for each sequence, duplicate `t1-ui-run` and fill its slots (prompt,
   statuses, rows, counter). No web asset race here — you redraw. Only the third-party
   pages go through `insert-broll` (Playwright capture) then `soc-doc-select`.
3. **Assemble**: title → UI sequences in workflow order → numeric proof → violet card
   (`soc-cta-violet`), mandatory, at −2/−3 s. Pill subtitles (`soc-captions-pill`) as a
   continuous overlay under the edge.
4. **In-shot pace QC** + `autoverify.py` (knowledge/process.md).

Target pace: **15-18 cuts/minute**, 2 to 6 s shots. Don't speed it up: a UI sequence cut
before it finishes executing is a botched shot.

---

## The proof: "apply to 100 jobs" broken down (Db3dRm9s1yg, 54 s, 59k views)

| t | Voice | On screen | Gesture |
| --- | --- | --- | --- |
| 0.0–1.8 | "What happens when you ask Claude…" | dark card "ASK CLAUDE" + file your-cv.pdf | prop + file drop |
| 1.8–4.7 | "…apply to 100 jobs for you?" | photo of the "one guy" on webcam | full-frame media |
| 4.7–9.9 | "landed 10 interviews in days" | title "10 INTERVIEWS" (the 10 counts) → **calendar filling** with Interview blocks | title-rule + replayed UI |
| 9.9–14.6 | "upload your CV and say act as a senior recruiter" | Claude chat: the CV drops, the request types | ui-run (typing) |
| 14.6–21.0 | "list the 20 job titles + ATS keywords" | the full request types, reply arrives | ui-run (long typing) |
| 21.0–27.5 | "rewrite your CV into a master template" | new prompt typed + template preview on the right | ui-run |
| 27.5–29.4 | "turn on agent mode" | the connectors menu opens, toggle "Claude in Chrome" flips | UI menu |
| 29.4–37.6 | "go to LinkedIn and Indeed… build a spreadsheet" | prompt typed → real screenshot of the scores spreadsheet | ui-run → real doc |
| 37.6–45.6 | "apply to the top 100 matched jobs" | "Download all" then the final prompt types | ui-run |
| 45.6–49.0 | "Claude applies whilst you get on with your day" | title "HANDS OFF" + the UI applying: ✓ APPLIED, APPLIED 99/100 | full `t1-ui-run` |
| 49.0–53.8 | "let me know in the comments" | bubble "Did this land you any interviews?" then violet card | cta |

Takeaway: 16 shots in 54 s, but **every shot over 3 s contains a visible execution**
(typing, filling, flipping). The hook gives the number (10 interviews) before the method,
and the same number returns as a payoff ("HANDS OFF", 99/100) just before the CTA.
