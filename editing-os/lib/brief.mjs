// editing-os/lib/brief.mjs
// The work order sent to the editor.
//
// Review feedback is timestamped to the frame. Copied by hand into a
// conversation, it loses half of what makes it actionable: the exact render it
// refers to, the fps, the frame number. Here we write the brief once, in the
// project, and it's that file that goes to the editor — so we also keep a
// record of what was requested.

import fs from 'node:fs';
import path from 'node:path';

function clock(t, fps) {
  const s = Math.max(0, Number(t) || 0);
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(Math.floor(s % 60)).padStart(2, '0');
  const frame = Math.round(s * (fps || 30));
  return `${mm}:${ss}.${String(Math.floor((s % 1) * 1000)).padStart(3, '0')} (frame ${frame}, t=${s.toFixed(3)}s)`;
}

/**
 * Builds the brief text from a batch of feedback.
 * feedback : { render, notes: [{ t, txt }] }
 */
export function buildBrief({ slug, feedback, fps = 30, nextRender }) {
  const notes = (feedback.notes || []).slice().sort((a, b) => a.t - b.t);
  const lines = notes.map((n, i) => `${i + 1}. **${clock(n.t, fps)}** — ${n.txt}`);

  return `# Review feedback to apply — ${slug}

Commented render: \`renders/${feedback.render}\` (${fps} fps)
${notes.length} note${notes.length > 1 ? 's' : ''}, logged frame by frame in the hub.

## The feedback, in edit order

${lines.join('\n')}

## What we expect from you

You are this project's editor. Apply this feedback **in the composition**
(\`index.html\` and \`compositions/\`), and nothing else:

- The timecodes above are those of the commented render. Speech times go
  through the project's helpers — never re-sync a beat by ear.
- Read \`CLAUDE.md\`, \`PROCESS.md\` and \`style-library/10-maison/DESIGN.md\`
  at the workspace root before touching anything: the visual rules and the
  render contract are written there.
- A note you can't apply cleanly: don't make it up, say so in your final
  reply and leave it aside.
- **Do not render the video.** The hub does that right after you and will
  produce \`renders/${nextRender || 'the next version'}\`.

Finish with a short report: what you changed, note by note, and what you left
aside.
`;
}

/** Writes the brief into the project and returns its path + text. */
export function writeBrief(projDir, slug, feedback, opts = {}) {
  const dir = path.join(projDir, 'review');
  fs.mkdirSync(dir, { recursive: true });
  const stamp = new Date(opts.now || Date.now()).toISOString().slice(0, 16).replace(/[:T]/g, '-');
  const base = String(feedback.render || 'render').replace(/\.(mp4|webm|mov)$/i, '');
  const file = path.join(dir, `brief-${base}-${stamp}.md`);
  const text = buildBrief({ slug, feedback, fps: opts.fps, nextRender: opts.nextRender });
  fs.writeFileSync(file, text);
  return { file, text, rel: path.relative(projDir, file) };
}
