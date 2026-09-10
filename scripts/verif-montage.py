#!/usr/bin/env python3
"""Delivery guardrails — the defects that slipped through, once.

Every check here exists because a real defect shipped and was seen by the
creator, not because it seemed prudent. `autoverify.py` checks the SOUND and the
speech; this one checks what's visible and what the lint doesn't say.

    python3 scripts/verif-montage.py --project <slug>
    python3 scripts/verif-montage.py --project <slug> --master

Output: one line per check, exit code 1 if any fails.
"""
import argparse, glob, json, os, re, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OK, KO, WARN = [], [], []

def ok(m):   OK.append(m);   print('  \033[32m✓\033[0m %s' % m)
def ko(m):   KO.append(m);   print('  \033[31m✗\033[0m %s' % m)
def warn(m): WARN.append(m); print('  \033[33m!\033[0m %s' % m)

def ffprobe(args):
    return subprocess.run(['ffprobe', '-v', 'error'] + args,
                          capture_output=True, text=True).stdout.strip()

# --------------------------------------------------------------------------
def doctype(proj):
    """A <!DOCTYPE html> at the top of a composition breaks data-composition-src.

    Measured on Sep 2: two renders of the same chapter one character apart, with
    the declaration every sub-composition disappears from the render — no error,
    no lint warning, and the master passed autoverify 20/20. Six animations were
    missing from the shipped file.
    """
    offenders = []
    for f in glob.glob(os.path.join(proj, 'compositions', '**', '*.html'), recursive=True):
        head = open(f, encoding='utf-8').read(400).lstrip()
        if head.lower().startswith('<!doctype'):
            offenders.append(os.path.relpath(f, proj))
    if offenders:
        ko('DOCTYPE at the top of a composition (breaks the sub-compositions): %s'
           % ', '.join(offenders))
    else:
        ok('no DOCTYPE at the top of a composition')

# --------------------------------------------------------------------------
def video_start(render):
    """The video stream must start at zero, otherwise the player shows black.

    The concat demuxer happily leaves the video at start_pts=164 (10.7 ms) while
    the audio is at 0: a player parked at t=0 has no frame and shows black. Two
    masters shipped before it was noticed.
    """
    v = ffprobe(['-select_streams', 'v:0', '-show_entries', 'stream=start_pts',
                 '-of', 'csv=p=0', render]).rstrip(',')
    a = ffprobe(['-select_streams', 'a:0', '-show_entries', 'stream=start_pts',
                 '-of', 'csv=p=0', render]).rstrip(',')
    if v and int(v) > 0:
        ko('the video starts at start_pts=%s (audio %s) → black frame at launch. '
           'Fix with -bsf:v setts=ts=TS-%s' % (v, a, v))
    else:
        ok('video and audio both start at zero')

# --------------------------------------------------------------------------
def black_bars(render, n=40):
    """Never a black bar on the left or the right, and always 16/9.

    Rule from Sep 2: "make sure the ratio is always 16/9 and that we never have
    a black bar on the left and the right". We measure the 10 columns of each
    edge.
    """
    w = ffprobe(['-select_streams', 'v:0', '-show_entries', 'stream=width,height',
                 '-of', 'csv=p=0', render]).split(',')
    if len(w) >= 2:
        lw, lh = int(w[0]), int(w[1])
        if abs(lw / lh - 16 / 9) > 0.005:
            ko('format %dx%d, that is not 16/9' % (lw, lh))
        else:
            ok('format %dx%d, exact 16/9' % (lw, lh))
    d = float(ffprobe(['-show_entries', 'format=duration', '-of', 'csv=p=0', render]) or 0)
    black = []
    for i in range(n):
        t = d * (i + 0.5) / n
        for edge, x in (('left', 0), ('right', lw - 10)):
            r = subprocess.run(['ffmpeg', '-nostdin', '-v', 'error', '-ss', '%.3f' % t,
                                '-i', render, '-frames:v', '1',
                                '-vf', 'crop=10:%d:%d:0,format=gray' % (lh, x),
                                '-f', 'rawvideo', '-'], capture_output=True).stdout
            if r and sum(r) / len(r) < 3.0:
                black.append((round(t, 1), edge))
    if black:
        ko('black bar on %d frame(s): %s' % (len(black), black[:6]))
    else:
        ok('no black bar on %d sampled frames' % n)

# --------------------------------------------------------------------------
def flash_frames(proj):
    """No shot too short AND isolated in the source.

    Two flash frames of 0.12 s and 0.33 s, taken from two unrelated places in
    the rush, survived to the shipped master. The "carries no word from the
    transcript" criterion didn't catch them: the transcript covers almost the
    whole timeline, a 0.12 s flash frame necessarily overlaps a word.
    """
    edls = sorted(glob.glob(os.path.join(proj, 'assets', 'rushes', '*-edl-v2.json')) +
                  glob.glob(os.path.join(proj, 'assets', 'rushes', '*-assemblage-v2.json')))
    if not edls:
        warn('no v2 EDL found — flash-frame check not applicable')
        return
    total = 0
    for p in edls:
        e = json.load(open(p))
        by_src = {}
        for x in e:
            f, a, b = (x[0], x[1], x[2]) if len(x) == 3 else (0, x[0], x[1])
            by_src.setdefault(f, []).append((a, b))
        for v in by_src.values():
            for i, (a, b) in enumerate(v):
                if b - a >= 0.60: continue
                prev = v[i-1][1] if i > 0 else -1e9
                nxt = v[i+1][0] if i + 1 < len(v) else 1e9
                if (a - prev > 0.40) and (nxt - b > 0.40):
                    total += 1
                    if total <= 5:
                        ko('isolated flash frame of %.2f s in %s (source %.2f)'
                           % (b - a, os.path.basename(p), a))
    if total == 0:
        ok('no isolated flash frame in %d EDLs' % len(edls))
    else:
        ko('%d flash frame(s) in total' % total)

# --------------------------------------------------------------------------
def visible_cards(proj):
    """Every declared sub-composition must SHOW in the chapter's render.

    Safety net behind the DOCTYPE check: if a card doesn't render for another
    reason, the frame in the middle of its window looks like the one before its
    entrance. We compare, and we warn — it's a warning, not a failure: a chapter
    can legitimately change little.
    """
    seen = 0
    for f in glob.glob(os.path.join(proj, 'compositions', '*.html')):
        base = os.path.splitext(os.path.basename(f))[0]
        render = os.path.join(proj, 'renders', base + '-std.mp4')
        if not os.path.exists(render): continue
        html = open(f, encoding='utf-8').read()
        for m in re.finditer(r'data-composition-src="[^"]*/([^"/]+)\.html"\s*\n?\s*'
                             r'data-start="([\d.]+)"\s+data-duration="([\d.]+)"', html):
            name, t0, dur = m.group(1), float(m.group(2)), float(m.group(3))
            seen += 1
            before = max(0.0, t0 - 1.5)
            during = t0 + dur * 0.5
            def gray(t):
                return subprocess.run(['ffmpeg', '-nostdin', '-v', 'error', '-ss', '%.3f' % t,
                    '-i', render, '-frames:v', '1', '-vf', 'scale=48:27,format=gray',
                    '-f', 'rawvideo', '-'], capture_output=True).stdout
            a, b = gray(before), gray(during)
            if len(a) != len(b) or not a:
                warn('%s: unreadable frame for %s' % (base, name)); continue
            delta = sum(abs(x - y) for x, y in zip(a, b)) / len(a)
            if delta < 12:
                warn('%s: the card "%s" barely changes the image '
                     '(delta %.1f) — check that it renders' % (base, name, delta))
            else:
                ok('%s: card "%s" visible (delta %.0f)' % (base, name, delta))
    if not seen:
        warn('no sub-composition declared in the rendered chapters')

# --------------------------------------------------------------------------
def latest_render(proj, master):
    word = 'master' if master else ''
    c = [p for p in glob.glob(os.path.join(proj, 'renders', '*.mp4'))
         if (word in os.path.basename(p)) and 'egalise' not in p]
    if not c: sys.exit('no %s render in %s/renders' % (word or '', proj))
    return max(c, key=os.path.getmtime)

if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--project', required=True)
    ap.add_argument('--master', action='store_true')
    ap.add_argument('render', nargs='?')
    a = ap.parse_args()
    proj = os.path.join(ROOT, 'video-projects', a.project)
    render = a.render or latest_render(proj, a.master)
    print('project: %s\nrender : %s\n' % (a.project, os.path.relpath(render, ROOT)))
    print('— what the lint doesn\'t say')
    doctype(proj)
    flash_frames(proj)
    print('\n— what is visible')
    video_start(render)
    black_bars(render)
    print('\n— the animations')
    visible_cards(proj)
    print('\n%s — %d ok, %d problem(s), %d warning(s)'
          % ('FAIL' if KO else 'PASS', len(OK), len(KO), len(WARN)))
    sys.exit(1 if KO else 0)
