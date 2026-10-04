// editing-os/lib/jobs.mjs
// Launch the pipeline commands from the hub, and follow their output.
//
// The hub only looked at the disk. But a draft reel render takes ~60 s: the
// cost isn't the compute, it's going back to the terminal, typing the command
// in the right folder, waiting, then running the verification by hand. Here you
// click, you leave, and the chain runs itself.
//
// Two safety rules:
//   - the action list is closed. Nothing is built from the URL, and no command
//     goes through a shell (spawn with an args array).
//   - one render at a time on the machine: a render already occupies six Chrome
//     workers, two in parallel would fight over the CPU.

import { spawn } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';

const MAX_LINES = 400; // how much of a log we keep, in memory
const MAX_JOBS = 40; // history retained

const jobs = new Map(); // id -> job
let seq = 0;

/**
 * The available actions. `steps` is a list: that's what lets us chain render
 * then verification without coming back to click. `cwd` is 'project' (the
 * project folder) or 'root' (the workspace root) — the HyperFrames CLI resolves
 * assets/ and renders/ from the current directory.
 *
 * The catalog depends on the targeted deliverable: a project often carries
 * several videos (four ads from the same rush, several verticals from one long
 * video). When a deliverable has its composition, we render THAT ONE, to
 * `renders/<deliverable>-draft.mp4` — otherwise two ads would fight over the
 * same output file.
 *
 * ctx : { composition, file } — the chosen deliverable's composition, and that
 * deliverable's latest render (for the master and the verification).
 */
export function actionCatalog(root, ctx) {
  const comp = ctx && ctx.composition ? ctx.composition : null;
  const target = ctx && ctx.file ? ctx.file : null;
  // The output name carries the deliverable, even with no dedicated
  // composition: otherwise a "renders/standard.mp4" would form a ghost
  // deliverable named "standard", detached from the video it's a version of.
  const base = comp || (ctx && ctx.deliverable) || null;

  // The project's encoding settings (meta.json, `render` block). The
  // publication default is deliberately generous: a draft vertical reel render
  // comes out around 550 kbps, very low for 1080x1920 — the platforms re-encode
  // on top, and a poor source comes out worse.
  const rc = (ctx && ctx.render) || {};
  const PUBLISH_BITRATE = rc.videoBitrate || '12M';

  const lint = { cmd: 'pnpm', args: ['exec', 'hyperframes', 'lint'], cwd: 'project', label: 'lint' };
  const render = (quality, publish, outOverride) => {
    const out = outOverride || (base ? `renders/${base}-${quality}.mp4` : `renders/${quality}.mp4`);
    const args = ['hyperframes', 'render', '--quality', publish ? (rc.quality || 'high') : quality,
      '--workers', 'auto', '--browser-gpu', '--gpu', '-o', out];
    if (comp) args.splice(2, 0, '-c', `compositions/${comp}.html`);
    if (rc.fps) args.push('-f', String(rc.fps));
    // forced bitrate on the publication path only: on a draft we want speed,
    // not finesse
    if (publish && PUBLISH_BITRATE) args.push('--video-bitrate', String(PUBLISH_BITRATE));
    return {
      cmd: 'pnpm', args: ['exec', ...args], cwd: 'project',
      label: (publish ? 'publication render' : `${quality} render`) + (base ? ` — ${base}` : ''),
      produces: out,
    };
  };
  // Target a precise file when one is known: --project would take the project's
  // most recent render, which may belong to another deliverable.
  const py = (script, extra, label, file) => ({
    cmd: 'python3',
    args: file
      ? [path.join(root, 'scripts', script), '{projdir}/' + file, ...extra]
      : [path.join(root, 'scripts', script), '--project', '{slug}', ...extra],
    cwd: 'root',
    label,
  });

  // The next version carries a number, it doesn't overwrite the previous one:
  // we compare versions in the review, so we keep them.
  const nextOut = ctx && ctx.nextRender ? `renders/${ctx.nextRender}` : null;
  const draftOut = base ? `renders/${base}-draft.mp4` : 'renders/draft.mp4';
  const stdOut = base ? `renders/${base}-standard.mp4` : 'renders/standard.mp4';
  const masterOf = (f) => (f ? f.replace(/\.mp4$/i, '-master.mp4') : null);

  return {
    'render-verify': {
      group: 'editing',
      primary: true,
      label: 'Draft render + verify',
      hint: 'fast render then auto-verification',
      desc: 'The common gesture. Renders at draft quality (~1 min for a reel) then '
        + 'checks the produced file: clipped words, repeated sentences, dead tail, '
        + 'empty top zone. This is the render you watch and annotate.',
      steps: [lint, render('draft'), py('autoverify.py', [], 'auto-verification', draftOut),
        py('verif-montage.py', [], 'image verification', draftOut)],
    },
    'render-draft': {
      group: 'editing',
      label: 'Draft render only',
      hint: 'fast render, no verification',
      desc: 'The same render, without the check behind it. Reserve it for quick visual '
        + 'trials — you never show an unverified file.',
      steps: [lint, render('draft')],
    },
    lint: {
      group: 'editing',
      label: 'Lint',
      hint: 'static check, no render',
      desc: 'Re-reads the composition without rendering anything (2 s): missing timing '
        + 'attributes, track overlaps, a badly declared timeline. Useful after a big '
        + 'change, before launching a render that would take a minute for nothing.',
      steps: [lint],
    },
    verify: {
      group: 'editing',
      label: 'Verify',
      hint: 'check the latest render, without redoing it',
      desc: 'Re-runs the auto-verification on the deliverable\'s latest render, without '
        + 'recomputing it. Handy after changing the sentinel words in meta.json.',
      steps: [py('autoverify.py', [], 'auto-verification', target),
        py('verif-montage.py', [], 'image verification', target)],
    },

    /* autoverify only looks at the SOUND. Seven defects shipped to the creator
       on 007 — six missing animations, a start on a black frame, tenth-of-a-
       second shots — on a master that passed autoverify 20/20. verif-montage.py
       covers what the lint and the auto-verification don't say. */
    'verif-image': {
      group: 'editing',
      label: 'Verify the image',
      hint: 'what the lint and the auto-verification don\'t say',
      desc: 'DOCTYPE at the top of a composition (which makes every animation disappear '
        + 'with no warning), isolated tenth-of-a-second shots, a start on a black frame, '
        + 'a black bar on an edge, an animation declared but invisible. None of these '
        + 'defects show in the auto-verification, which only looks at the sound.',
      steps: [py('verif-montage.py', [], 'image verification', target)],
    },

    'send-to-editor': {
      group: 'editing',
      primary: true,
      label: 'Send to the editor',
      hint: 'applies the feedback then renders the next version',
      desc: 'Takes this render\'s timestamped feedback, hands it to an editor agent that '
        + 'modifies the composition, then chains lint, render and verification — you get '
        + 'back a new version. The composition is snapshotted into .backup/ just before, '
        + 'so the gesture is recoverable. The agent may only read and write files: the '
        + 'render stays at the hub.',
      steps: [
        { cmd: 'node', args: [path.join(root, 'scripts', 'snapshot-project.mjs'), '{slug}',
          'before applying review feedback'], cwd: 'root',
          label: 'snapshot the composition' },
        { cmd: 'claude',
          args: ['-p', (ctx && ctx.brief) || 'No feedback provided.',
            '--permission-mode', 'acceptEdits',
            // the editor edits, it doesn't render: no Bash, so no command
            // launched behind the hub's back
            '--allowedTools', 'Read', 'Edit', 'Write', 'Glob', 'Grep',
            '--add-dir', root],
          cwd: 'project', label: 'the editor applies the feedback',
          timeoutMs: 25 * 60 * 1000 },
        lint,
        render('draft', false, nextOut),
        py('autoverify.py', [], 'verification of the new version', nextOut),
      ],
    },

    finalize: {
      group: 'publication',
      primary: true,
      label: 'Finalize',
      hint: 'publication-quality render, audio master, final verification',
      desc: 'The full output sequence, in one go: publication-quality render '
        + '(forced bitrate, ' + PUBLISH_BITRATE + ' by default — a draft comes out around '
        + '550 kbps, far too low for 1080x1920), then audio master at -14 LUFS / -1 dBTP '
        + '(a raw mix comes out around -23, twice too low for Instagram and TikTok), '
        + 'then verification of that master. The -master.mp4 file is the one you publish.',
      steps: [
        lint,
        render('standard', true),
        py('master.py', [], 'audio master', stdOut),
        py('autoverify.py', ['--master'], 'master verification', masterOf(stdOut)),
        py('verif-montage.py', ['--master'], 'image verification', masterOf(stdOut)),
      ],
    },
    'render-standard': {
      group: 'publication',
      label: 'Standard render only',
      hint: 'publication quality, without the master',
      desc: 'Renders at publication quality (CRF 18) and stops there. The file is not '
        + 'at broadcast audio level: it still needs the master.',
      steps: [lint, render('standard', true)],
    },
    'master-verify': {
      group: 'publication',
      label: 'Master + verify',
      hint: 'masters the deliverable\'s latest render',
      desc: 'Takes the deliverable\'s latest render, brings it to publication level, then '
        + 'verifies it. Use it when the render already exists and you don\'t want to '
        + 'redo it.',
      steps: [py('master.py', [], 'audio master', target),
        py('autoverify.py', ['--master'], 'master verification', masterOf(target)),
        py('verif-montage.py', ['--master'], 'image verification', masterOf(target))],
    },
  };
}

export function listActions(root) {
  const cat = actionCatalog(root, null);
  return Object.keys(cat).map((id) => ({
    id,
    label: cat[id].label,
    hint: cat[id].hint,
    desc: cat[id].desc,
    group: cat[id].group,
    primary: !!cat[id].primary,
    steps: cat[id].steps.length,
  }));
}

function isRenderAction(id) {
  return id.startsWith('render-');
}

export function runningJobs() {
  return [...jobs.values()].filter((j) => j.status === 'running');
}

function publicJob(j, sinceLine) {
  const from = Number.isFinite(sinceLine) ? sinceLine : 0;
  return {
    id: j.id,
    slug: j.slug,
    action: j.action,
    label: j.label,
    status: j.status,
    step: j.step,
    stepCount: j.stepCount,
    stepLabel: j.stepLabel,
    exitCode: j.exitCode,
    startedAt: j.startedAt,
    endedAt: j.endedAt,
    lines: j.lines.slice(from),
    lineCount: j.lines.length,
  };
}

export function getJob(id, sinceLine) {
  const j = jobs.get(id);
  return j ? publicJob(j, sinceLine) : null;
}

export function listJobs(slug) {
  return [...jobs.values()]
    .filter((j) => !slug || j.slug === slug)
    .sort((a, b) => b.startedAt - a.startedAt)
    .slice(0, 12)
    .map((j) => publicJob(j, j.lines.length)); // without the logs
}

export function stopJob(id) {
  const j = jobs.get(id);
  if (!j || j.status !== 'running') return false;
  j.canceled = true;
  if (j.child) j.child.kill('SIGTERM');
  return true;
}

export const WORKSPACE_SLUG = '__workspace__';

/**
 * Starts a job from an explicit list of steps (not looked up from
 * actionCatalog). This is the one spawn/stream/poll implementation in the
 * codebase — both pipeline actions (startJob, below) and chat turns
 * (lib/chat.mjs) run through it, so there's a single place that owns
 * ANSI-stripping, timeouts, and the single-flight-per-slug / one-render-at-a-
 * time guards.
 *
 * `actionId` is stored on the job (used by isRenderAction checks elsewhere)
 * even for non-catalog jobs — chat turns use `'chat'`, which never matches
 * `render-*` and so never trips the render-concurrency guard.
 *
 * Returns { job } or { error }.
 */
export function startStepsJob(root, slug, actionId, label, steps, onDone) {
  // WORKSPACE_SLUG: a job not tied to any project (the onboarding chat runs at
  // the workspace root). It still single-flights, under its own pseudo-slug.
  const projDir = slug === WORKSPACE_SLUG ? root : path.join(root, 'video-projects', slug);
  if (!fs.existsSync(projDir)) return { error: `unknown project: ${slug}` };

  const busy = runningJobs();
  if (busy.some((j) => j.slug === slug)) {
    return { error: `an action is already running on ${slug}` };
  }
  if (isRenderAction(actionId) && busy.some((j) => isRenderAction(j.action))) {
    return { error: 'a render is already running — one at a time (six Chrome workers each)' };
  }

  const job = {
    id: `job_${Date.now().toString(36)}_${++seq}`,
    slug,
    action: actionId,
    label,
    status: 'running',
    step: 0,
    stepCount: steps.length,
    stepLabel: steps[0].label,
    exitCode: null,
    startedAt: Date.now(),
    endedAt: null,
    lines: [],
    child: null,
    canceled: false,
  };
  jobs.set(job.id, job);
  if (jobs.size > MAX_JOBS) {
    const oldest = [...jobs.values()].sort((a, b) => a.startedAt - b.startedAt)[0];
    if (oldest && oldest.status !== 'running') jobs.delete(oldest.id);
  }

  const push = (line) => {
    job.lines.push(line);
    if (job.lines.length > MAX_LINES) job.lines.splice(0, job.lines.length - MAX_LINES);
  };

  const finish = (status, code) => {
    job.status = status;
    job.exitCode = code;
    job.endedAt = Date.now();
    job.step = steps.length;
    if (typeof onDone === 'function') onDone(job);
  };

  const runStep = (i) => {
    if (job.canceled) {
      finish('canceled', null);
      return;
    }
    const step = steps[i];
    job.step = i;
    job.stepLabel = step.label;
    const args = step.args.map((a) => a.replace('{slug}', slug).replace('{projdir}', projDir));
    const cwd = step.cwd === 'project' ? projDir : root;
    push(`-- ${step.label} --`);
    push(`$ ${step.cmd} ${args.map((a) => (a.startsWith(root) ? path.relative(root, a) : a)).join(' ')}`);

    // stdin closed: the editor CLI waits 3 s for an input that will never come
    // before starting, and no step here reads standard input.
    const child = spawn(step.cmd, args, { cwd, env: process.env, stdio: ['ignore', 'pipe', 'pipe'] });
    job.child = child;

    // An agent waiting for a reply that will never come would block the whole
    // project: past the step's budget, we cut.
    let killer = null;
    if (step.timeoutMs) {
      killer = setTimeout(() => {
        push(`timeout (${Math.round(step.timeoutMs / 60000)} min) — step interrupted`);
        job.canceled = true;
        child.kill('SIGTERM');
      }, step.timeoutMs);
    }

    const onData = (buf) => {
      // A progress bar rewrites the same line: we also split on the carriage
      // return, otherwise the log would only move at the end of the render.
      String(buf).split(/[\r\n]+/).forEach((l) => {
        const t = l.replace(new RegExp(String.fromCharCode(27) + '\\[[0-9;]*m', 'g'), '').trimEnd();
        if (!t) return;
        push(t);
        // A raw "Not logged in" doesn't say what to do: we translate it here.
        if (/not logged in|please run \/login/i.test(t)) {
          push('→ The editor is not authenticated. Open a terminal, run `claude`, '
            + 'sign in once, then relaunch from the hub.');
        }
      });
    };
    child.stdout.on('data', onData);
    child.stderr.on('data', onData);

    child.on('error', (err) => {
      push(`error: ${err.message}`);
      finish('failed', -1);
    });
    child.on('close', (code) => {
      if (killer) clearTimeout(killer);
      job.child = null;
      if (job.canceled) {
        finish('canceled', code);
        return;
      }
      if (code !== 0) {
        push(`failed ${step.label}: code ${code}`);
        finish('failed', code);
        return;
      }
      push(`ok ${step.label}`);
      if (i + 1 < steps.length) runStep(i + 1);
      else finish('done', 0);
    });
  };

  runStep(0);
  return { job: publicJob(job) };
}

/**
 * Starts an action from the closed actionCatalog. Returns { job } or { error }.
 * onDone is called at the end — the server uses it to invalidate its snapshot,
 * since a render just changed the contents of renders/.
 */
export function startJob(root, slug, actionId, onDone, ctx) {
  const cat = actionCatalog(root, ctx);
  const action = cat[actionId];
  if (!action) return { error: `unknown action: ${actionId}` };

  const label = action.label + (ctx && (ctx.composition || ctx.deliverable)
    ? ' · ' + (ctx.composition || ctx.deliverable) : '');
  return startStepsJob(root, slug, actionId, label, action.steps, onDone);
}
