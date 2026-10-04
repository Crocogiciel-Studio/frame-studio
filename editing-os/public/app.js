/* Frame Studio - UI (Workstream B)
 * Vanilla JS. Consumes only CONTRACT endpoints. Fixture mode via ?fixture=1.
 */
(function () {
  "use strict";

  var BUILD = String(Date.now());
  var FIXTURE = new URLSearchParams(location.search).get("fixture") === "1";

  // ---------- Canonical stage order + labels ----------
  var STAGES = [
    { id: "source", label: "Source", code: "SRC" },
    { id: "transcript", label: "Transcript", code: "TRN" },
    { id: "silences", label: "Silences", code: "SIL" },
    { id: "mistakes", label: "Mistakes", code: "MIS" },
    { id: "verify", label: "Verify", code: "VER" },
    { id: "motion", label: "Motion", code: "MOT" },
    { id: "broll", label: "B-roll", code: "BRL" },
    { id: "render", label: "Render", code: "RND" },
    { id: "delivered", label: "Delivered", code: "DEL" }
  ];
  var STAGE_LABEL = {};
  STAGES.forEach(function (s) { STAGE_LABEL[s.id] = s.label; });

  // =====================================================================
  // FIXTURE DATA - realistic, exercises every UI state
  // =====================================================================
  var DAY = 86400000, HOUR = 3600000, MIN = 60000;
  var NOW = Date.parse("2026-07-24T09:30:00Z");

  function ev(file, kind, ago) { return { file: file, kind: kind, mtime: NOW - ago }; }
  function stage(id, status, evidence) { return { id: id, status: status, evidence: evidence || [] }; }

  // helper to guarantee all 9 stages present in canonical order
  function stages(map) {
    return STAGES.map(function (s) { return map[s.id] || stage(s.id, "unknown", []); });
  }

  var FX_PROJECTS = [
    // 1. Talking-head, direct evidence, final render, fresh
    {
      slug: "course-p33-workflow",
      name: "Course P3.3 Workflow",
      family: "course",
      archetype: "talking-head",
      utility: false,
      stages: stages({
        source: stage("source", "done", [ev("assets/p33-raw.mp4", "direct", 6 * DAY)]),
        transcript: stage("transcript", "done", [ev("assets/p33-raw.json", "direct", 6 * DAY - 2 * HOUR)]),
        silences: stage("silences", "done", [ev("assets/p33-raw.silence-edl.json", "direct", 5 * DAY)]),
        mistakes: stage("mistakes", "done", [ev("assets/approved-cuts.json", "direct", 5 * DAY - HOUR)]),
        verify: stage("verify", "done", [ev("assets/p33.verify.json", "proxy", 5 * DAY - 2 * HOUR)]),
        motion: stage("motion", "done", [ev("index.html", "direct", 3 * DAY)]),
        broll: stage("broll", "done", [ev("assets/broll/", "direct", 2 * DAY)]),
        render: stage("render", "done", [ev("renders/final.mp4", "direct", 26 * HOUR)]),
        delivered: stage("delivered", "unknown", [])
      }),
      renders: [
        { file: "renders/final.mp4", bytes: 214_800_000, mtime: NOW - 26 * HOUR, kind: "final", durationMs: 512000, stale: false },
        { file: "renders/draft.mp4", bytes: 42_100_000, mtime: NOW - 4 * DAY, kind: "draft", durationMs: 511000, stale: true }
      ],
      staleRender: false,
      lastTouched: NOW - 26 * HOUR,
      hasNotes: true,
      dirSizes: { renders: 256_900_000, assets: 1_940_000_000, total: 2_197_000_000 }
    },
    // 2. Talking-head, PROXY-only (clean.mp4) evidence, no render
    {
      slug: "course-p22-scaling",
      name: "Course P2.2 Scaling",
      family: "course",
      archetype: "talking-head",
      utility: false,
      stages: stages({
        source: stage("source", "done", [ev("assets/clean.mp4", "proxy", 3 * DAY)]),
        transcript: stage("transcript", "done", [ev("assets/p22.json", "direct", 3 * DAY - HOUR)]),
        silences: stage("silences", "done", [ev("assets/clean.mp4", "proxy", 3 * DAY)]),
        mistakes: stage("mistakes", "done", [ev("assets/clean.mp4", "proxy", 3 * DAY)]),
        verify: stage("verify", "done", [ev("assets/clean.mp4", "proxy", 3 * DAY)]),
        motion: stage("motion", "unknown", []),
        broll: stage("broll", "unknown", []),
        render: stage("render", "unknown", []),
        delivered: stage("delivered", "unknown", [])
      }),
      renders: [],
      staleRender: false,
      lastTouched: NOW - 3 * DAY + HOUR,
      hasNotes: false,
      dirSizes: { renders: 0, assets: 880_000_000, total: 881_200_000 }
    },
    // 3. Graphics-only, no render, talking-head stages n-a
    {
      slug: "summit-testimonials",
      name: "Summit Testimonials",
      family: "summit",
      archetype: "graphics-only",
      utility: false,
      stages: stages({
        source: stage("source", "n-a", []),
        transcript: stage("transcript", "n-a", []),
        silences: stage("silences", "n-a", []),
        mistakes: stage("mistakes", "n-a", []),
        verify: stage("verify", "n-a", []),
        motion: stage("motion", "done", [ev("index.html", "direct", 20 * HOUR), ev("cards/building.html", "direct", 22 * HOUR)]),
        broll: stage("broll", "n-a", []),
        render: stage("render", "unknown", []),
        delivered: stage("delivered", "unknown", [])
      }),
      renders: [],
      staleRender: false,
      lastTouched: NOW - 20 * HOUR,
      hasNotes: true,
      dirSizes: { renders: 0, assets: 34_400_000, total: 35_100_000 }
    },
    // 4. Stale render - source edited after newest render
    {
      slug: "course-vsl",
      name: "Course VSL Edit",
      family: "course",
      archetype: "talking-head",
      utility: false,
      stages: stages({
        source: stage("source", "done", [ev("assets/vsl-raw.mov", "direct", 8 * DAY)]),
        transcript: stage("transcript", "done", [ev("assets/vsl-raw.json", "direct", 8 * DAY)]),
        silences: stage("silences", "done", [ev("assets/vsl-raw.silence-edl.json", "direct", 7 * DAY)]),
        mistakes: stage("mistakes", "partial", [ev("assets/vsl-raw.cut-candidates.json", "direct", 7 * DAY)]),
        verify: stage("verify", "unknown", []),
        motion: stage("motion", "done", [ev("index.html", "direct", 5 * HOUR)]),
        broll: stage("broll", "unknown", []),
        render: stage("render", "done", [ev("renders/course-vsl_2026-07-20_18-20-04.mp4", "direct", 4 * DAY)]),
        delivered: stage("delivered", "unknown", [])
      }),
      renders: [
        { file: "renders/course-vsl_2026-07-20_18-20-04.mp4", bytes: 388_200_000, mtime: NOW - 4 * DAY, kind: "timestamped", durationMs: 903000, stale: true }
      ],
      staleRender: true,
      lastTouched: NOW - 5 * HOUR,
      hasNotes: true,
      dirSizes: { renders: 388_200_000, assets: 2_610_000_000, total: 2_999_000_000 }
    },
    // 5. Delivered project - final/ delivery mp4
    {
      slug: "summit-day1-sizzle",
      name: "Summit Day 1 Opening Sizzle",
      family: "summit",
      archetype: "graphics-only",
      utility: false,
      stages: stages({
        source: stage("source", "n-a", []),
        transcript: stage("transcript", "n-a", []),
        silences: stage("silences", "n-a", []),
        mistakes: stage("mistakes", "n-a", []),
        verify: stage("verify", "n-a", []),
        motion: stage("motion", "done", [ev("index.html", "direct", 9 * DAY)]),
        broll: stage("broll", "n-a", []),
        render: stage("render", "done", [ev("renders/final.mp4", "direct", 8 * DAY), ev("renders/final/day1-sizzle-final.mp4", "direct", 7 * DAY)]),
        delivered: stage("delivered", "done", [ev("renders/final/day1-sizzle-final.mp4", "direct", 7 * DAY)])
      }),
      renders: [
        { file: "renders/final/day1-sizzle-final.mp4", bytes: 96_400_000, mtime: NOW - 7 * DAY, kind: "delivery", durationMs: 32000, stale: false },
        { file: "renders/final.mp4", bytes: 94_200_000, mtime: NOW - 8 * DAY, kind: "final", durationMs: 32000, stale: false }
      ],
      staleRender: false,
      lastTouched: NOW - 7 * DAY,
      hasNotes: true,
      dirSizes: { renders: 190_600_000, assets: 12_800_000, total: 204_100_000 }
    },
    // 6. Utility project (slug starts with _)
    {
      slug: "_broll-test",
      name: "Broll Test",
      family: "misc",
      archetype: "graphics-only",
      utility: true,
      stages: stages({
        motion: stage("motion", "done", [ev("index.html", "direct", 12 * DAY)]),
        source: stage("source", "n-a", []),
        transcript: stage("transcript", "n-a", []),
        silences: stage("silences", "n-a", []),
        mistakes: stage("mistakes", "n-a", []),
        verify: stage("verify", "n-a", []),
        broll: stage("broll", "n-a", []),
        render: stage("render", "unknown", []),
        delivered: stage("delivered", "unknown", [])
      }),
      renders: [],
      staleRender: false,
      lastTouched: NOW - 12 * DAY,
      hasNotes: false,
      dirSizes: { renders: 0, assets: 147_000_000, total: 147_400_000 }
    },
    // 7. Empty / unknown archetype project - nothing detected
    {
      slug: "membership-membership",
      name: "Membership Membership",
      family: "membership",
      archetype: "unknown",
      utility: false,
      stages: stages({}),
      renders: [],
      staleRender: false,
      lastTouched: NOW - 15 * DAY,
      hasNotes: false,
      dirSizes: { renders: 0, assets: 0, total: 4200 }
    },
    // 8. Extra talking-head partial to fill grid, no render, mid-pipeline
    {
      slug: "summit-day2-reenergize",
      name: "Summit Day 2 Re-Energize",
      family: "summit",
      archetype: "talking-head",
      utility: false,
      stages: stages({
        source: stage("source", "done", [ev("assets/day2-raw.mp4", "direct", 2 * DAY)]),
        transcript: stage("transcript", "done", [ev("assets/day2-raw.json", "direct", 2 * DAY)]),
        silences: stage("silences", "done", [ev("assets/day2-raw.silence-edl.json", "direct", 30 * HOUR)]),
        mistakes: stage("mistakes", "partial", [ev("assets/day2-raw.cut-candidates.json", "direct", 28 * HOUR)]),
        verify: stage("verify", "unknown", []),
        motion: stage("motion", "partial", [ev("assets/day2-raw.beat-candidates.json", "direct", 10 * HOUR)]),
        broll: stage("broll", "unknown", []),
        render: stage("render", "unknown", []),
        delivered: stage("delivered", "unknown", [])
      }),
      renders: [],
      staleRender: false,
      lastTouched: NOW - 10 * HOUR,
      hasNotes: true,
      dirSizes: { renders: 0, assets: 1_120_000_000, total: 1_121_000_000 }
    }
  ];

  function fxSummary() {
    var real = FX_PROJECTS.filter(function (p) { return !p.utility; });
    return {
      projectCount: real.length,
      utilityCount: FX_PROJECTS.length - real.length,
      withRenders: FX_PROJECTS.filter(function (p) { return p.renders.length > 0; }).length,
      staleRenderCount: FX_PROJECTS.filter(function (p) { return p.staleRender; }).length,
      renderBytes: FX_PROJECTS.reduce(function (a, p) { return a + p.dirSizes.renders; }, 0),
      scannedAt: NOW,
      scanMs: 640
    };
  }

  var FIXTURE_STATE = { summary: fxSummary(), projects: FX_PROJECTS.slice() };

  var FIXTURE_NOTES = {
    "course-p33-workflow": "# Course P3.3 Workflow\n\n**Status:** Delivered to Drive 7/23.\n\nFull pipeline: clean cuts (3 verify rounds), Kallaway motion edits, square PIP crop on FULL beats.\n\n## Cuts\n\n- 61 cuts total, 21:15 down to 14:35\n- stretched-token verify gotcha handled\n\n## Renders\n\n| file | quality | notes |\n| --- | --- | --- |\n| final.mp4 | standard | delivered |\n| draft.mp4 | draft | stale |\n",
    "summit-testimonials": "# Summit Testimonials\n\nCommunity testimonial reels (#4 Building / #5 Earning).\n\n**Template:** slideshow placeholder, rounded 16:9 clip slots.\n\n## Swap-in\n\nMiguel Zamarripa swapped for Lutfiya in the building reel. Reel now ~63.92s.\n",
    "course-vsl": "# Course VSL Edit\n\n**v3 Studio render DELIVERED 7/23 8:20pm.**\n\nNOTE: source was re-touched after the render landed, so the render now reads stale. Re-render before final delivery.\n\n## Gotchas\n\n- stale-render trap (render mtime vs asset mtime)\n- keep-range-sliver: union leaves 2-4 frame flashes, MIN_KEEP 0.3 bridge fix\n",
    "summit-day1-sizzle": "# Summit Day 1 Opening Sizzle\n\nDraft scaffold promoted to final. Delivered to Drive Block 1 Assets.\n\n**Duration:** 32s. Doors 8:30 card at tail.\n",
    "summit-day2-reenergize": "# Summit Day 2 Re-Energize\n\nDraft scaffold. Beat candidates staged, motion pass pending review.\n"
  };

  var FIXTURE_LIBRARIES = {
    styles: [
      { id: "vox-explainer", number: 1, name: "Vox Explainer", status: "draft", cardCount: 24, palette: { bg: "#efe9dc", fg: "#17130e", accent: "#37BDF8", red: "#e23b2e", orange: "#f26a1b" }, fonts: { display: "Georgia", body: "Inter", mono: "SF Mono" } },
      { id: "kallaway", number: 2, name: "Kallaway", status: "published", cardCount: 38, palette: { bg: "#0b0b0d", fg: "#f4f4f2", accent: "#37BDF8", red: "#ff4d4d", orange: "#ff8a1f" }, fonts: { display: "Helvetica Neue", body: "Helvetica Neue", mono: null } },
      { id: "summit", number: 3, name: "Summit", status: "published", cardCount: 31, palette: { bg: "#05070c", fg: "#eaf4ff", accent: "#37BDF8", red: "#f0564a", orange: "#f5b942" }, fonts: { display: "Inter", body: "Inter", mono: "SF Mono" } },
      { id: "keynote", number: 4, name: "Keynote", status: "draft", cardCount: 18, palette: { bg: "#0a0a0a", fg: "#ffffff", accent: "#37BDF8", red: null, orange: null }, fonts: { display: "Helvetica Neue", body: "Helvetica Neue", mono: null } },
      { id: "harris", number: 5, name: "Harris", status: "draft", cardCount: 21, palette: { bg: "#12100e", fg: "#f6efe6", accent: "#37BDF8", red: "#d94b3a", orange: "#e88a2a" }, fonts: { display: "Georgia", body: "Inter", mono: null } },
      { id: "fireship", number: 6, name: "Fireship", status: "draft", cardCount: 16, palette: { bg: "#0d1117", fg: "#e6edf3", accent: "#37BDF8", red: "#f85149", orange: "#f0883e" }, fonts: { display: "Inter", body: "Inter", mono: "JetBrains Mono" } },
      { id: "bloomberg", number: 7, name: "Bloomberg", status: "draft", cardCount: 19, palette: { bg: "#000000", fg: "#f2f2f2", accent: "#37BDF8", red: "#ff433d", orange: null }, fonts: { display: "Helvetica Neue", body: "Helvetica Neue", mono: "SF Mono" } },
      { id: "abram", number: 8, name: "Abram", status: "draft", cardCount: 15, palette: { bg: "#111111", fg: "#ededed", accent: "#37BDF8", red: null, orange: "#f5b942" }, fonts: { display: "Inter", body: null, mono: null } },
      { id: "higgsfield", number: 9, name: "Higgsfield", status: "draft", cardCount: 20, palette: { bg: "#0f1109", fg: "#f2f4e8", accent: "#D6FD03", red: null, orange: null }, fonts: { display: "Inter", body: "Inter", mono: null } }
    ],
    styleCount: 9,
    cardCount: 202,
    registryMtime: NOW - 2 * DAY,
    registryStale: true,
    assets: {
      assetCount: 148,
      byType: { logo: 62, video: 41, photo: 33, screenshot: 12 },
      registryMtime: NOW - 5 * DAY
    }
  };

  var FIXTURE_ACTIVITY = {
    branch: "add-testimonial-reels",
    dirtyCount: 34,
    commits: [
      { hash: "5fb92ce", subject: "Add Summit community testimonial reels (#4 Building / #5 Earning)", date: NOW - 6 * HOUR },
      { hash: "e6097cf", subject: "Add Doors-Open Loop (#1) + Summit style library", date: NOW - 2 * DAY },
      { hash: "3070caf", subject: "Add Day 1 Opening Sizzle (#2) draft scaffold", date: NOW - 3 * DAY },
      { hash: "fd9a7e9", subject: "Add Day 2 Re-Energize (#3) draft scaffold", date: NOW - 3 * DAY - 3 * HOUR },
      { hash: "f6441ec", subject: "Add Membership Membership video (#6) draft scaffold", date: NOW - 4 * DAY },
      { hash: "a12bd90", subject: "Wire cut-mistakes review gate into master workflow", date: NOW - 5 * DAY },
      { hash: "b83ee01", subject: "Verify-cuts passing agent: three mandatory passes", date: NOW - 6 * DAY }
    ],
    recentFiles: [
      { path: "summit-testimonials/cards/building.html", mtime: NOW - 5 * HOUR },
      { path: "summit-testimonials/index.html", mtime: NOW - 6 * HOUR },
      { path: "course-vsl/index.html", mtime: NOW - 5 * HOUR },
      { path: "summit-day2-reenergize/assets/day2-raw.beat-candidates.json", mtime: NOW - 10 * HOUR },
      { path: "summit-day1-sizzle/NOTES.md", mtime: NOW - 20 * HOUR },
      { path: "course-p33-workflow/renders/final.mp4", mtime: NOW - 26 * HOUR },
      { path: "membership-membership/index.html", mtime: NOW - 15 * DAY }
    ]
  };

  // =====================================================================
  // Fetch layer
  // =====================================================================
  function api(path) {
    if (FIXTURE) return Promise.resolve(fixtureFor(path));
    return fetch(path, { headers: { accept: "application/json" } }).then(function (r) {
      if (!r.ok) {
        return r.json().catch(function () { return { error: "HTTP " + r.status }; })
          .then(function (b) { throw new Error(b.error || "HTTP " + r.status); });
      }
      return r.json();
    });
  }

  function fixtureFor(path) {
    if (path === "/api/state") return clone(FIXTURE_STATE);
    if (path === "/api/libraries") return clone(FIXTURE_LIBRARIES);
    if (path === "/api/activity") return clone(FIXTURE_ACTIVITY);
    if (path.indexOf("/api/project/") === 0) {
      var slug = decodeURIComponent(path.slice("/api/project/".length));
      var p = FX_PROJECTS.filter(function (x) { return x.slug === slug; })[0];
      if (!p) { var e = new Error("Unknown project: " + slug); throw e; }
      var d = clone(p);
      d.absPath = "<workspace>/video-projects/" + slug;
      d.notes = FIXTURE_NOTES[slug] || null;
      d.hasNotes = !!d.notes;
      d.extraFiles = ["_gen.mjs", "NOTES.md"].filter(function () { return true; });
      return d;
    }
    return {};
  }

  function postRescan() {
    if (FIXTURE) return Promise.resolve({ ok: true, scannedAt: Date.now(), ms: 620 });
    return fetch("/api/rescan", { method: "POST" }).then(function (r) { return r.json(); });
  }
  function postReveal(absPath) {
    if (FIXTURE) return Promise.resolve({ ok: true });
    return fetch("/api/reveal", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ path: absPath })
    }).then(function (r) {
      if (!r.ok) return r.json().then(function (b) { throw new Error(b.error || "reveal failed"); });
      return r.json();
    });
  }

  function postJSON(path, body) {
    if (FIXTURE) return Promise.resolve({ ok: true, moved: [], freedBytes: 0 });
    return fetch(path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body)
    }).then(function (r) {
      if (!r.ok) return r.json().catch(function () { return {}; })
        .then(function (b) { throw new Error(b.error || "HTTP " + r.status); });
      return r.json();
    });
  }

  // A confirmation before any irreversible gesture. Renders go to the Trash and
  // not to oblivion, but we still show the exact list: we don't make a project's
  // files disappear without naming them.
  function confirmDialog(title, bodyHTML, okLabel) {
    return new Promise(function (resolve) {
      var back = document.createElement("div");
      back.className = "player-back";
      back.innerHTML =
        '<div class="confirm-box" role="dialog" aria-modal="true" aria-label="' + esc(title) + '">' +
          '<div class="confirm-head">' + esc(title) + "</div>" +
          '<div class="confirm-body">' + bodyHTML + "</div>" +
          '<div class="confirm-acts">' +
            '<button type="button" class="btn btn-sm" data-no="1">Cancel</button>' +
            '<button type="button" class="btn btn-primary" data-yes="1">' + esc(okLabel) + "</button>" +
          "</div>" +
        "</div>";
      function close(v) {
        document.removeEventListener("keydown", onKey);
        back.remove();
        resolve(v);
      }
      function onKey(e) { if (e.key === "Escape") close(false); }
      back.addEventListener("click", function (e) {
        if (e.target === back || e.target.getAttribute("data-no")) close(false);
        else if (e.target.getAttribute("data-yes")) close(true);
      });
      document.body.appendChild(back);
      document.addEventListener("keydown", onKey);
      var ok = back.querySelector("[data-yes]");
      if (ok) ok.focus();
    });
  }

  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  // =====================================================================
  // Formatters
  // =====================================================================
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function fmtBytes(n) {
    if (n == null || n === 0) return "0 B";
    var u = ["B", "KB", "MB", "GB", "TB"], i = Math.floor(Math.log(n) / Math.log(1024));
    i = Math.min(i, u.length - 1);
    var v = n / Math.pow(1024, i);
    return (v >= 100 || i === 0 ? Math.round(v) : v.toFixed(1)) + " " + u[i];
  }
  function fmtDuration(ms) {
    if (ms == null) return null;
    var s = Math.round(ms / 1000), m = Math.floor(s / 60);
    s = s % 60;
    return m + ":" + (s < 10 ? "0" : "") + s;
  }
  function relTime(ms) {
    if (ms == null) return "unknown";
    var diff = Date.now() - ms;
    if (FIXTURE) diff = NOW - ms; // stable in fixture mode
    if (diff < 0) diff = 0;
    var s = Math.floor(diff / 1000);
    if (s < 45) return "just now";
    var m = Math.floor(s / 60);
    if (m < 1) return "just now";
    if (m < 60) return m + " min ago";
    var h = Math.floor(m / 60);
    if (h < 24) return h + " h ago";
    var d = Math.floor(h / 24);
    if (d < 30) return d + (d === 1 ? " day ago" : " days ago");
    var mo = Math.floor(d / 30);
    if (mo < 12) return mo + " mo ago";
    return Math.floor(mo / 12) + (Math.floor(mo / 12) > 1 ? " yrs ago" : " yr ago");
  }
  function fmtDate(ms) {
    if (ms == null) return "unknown";
    var d = new Date(ms);
    var mm = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][d.getMonth()];
    var hh = d.getHours(), ap = hh >= 12 ? "pm" : "am";
    hh = hh % 12 || 12;
    var min = d.getMinutes();
    return mm + " " + d.getDate() + ", " + hh + ":" + (min < 10 ? "0" : "") + min + ap;
  }
  // "Aug 17, 2026" rather than the 26-08-17 prefix glued to the title.
  function fmtDay(iso) {
    if (!iso) return "";
    var d = new Date(iso + "T12:00:00");
    if (isNaN(d.getTime())) return "";
    return d.toLocaleDateString("en-US", { day: "numeric", month: "long", year: "numeric" });
  }

  function pretty(slug) {
    return slug.replace(/^_/, "").split("-").map(function (w) { return w.charAt(0).toUpperCase() + w.slice(1); }).join(" ");
  }
  function famLabel(f) {
    if (!f || f === "misc") return "Misc";
    return String(f).replace(/[-_]+/g, " ").replace(/\b\w/g, function (c) { return c.toUpperCase(); });
  }

  // Families are user-defined (the leading token of a project slug), so colors are
  // assigned by a stable hash into a fixed 6-swatch palette instead of a lookup table.
  function famClass(f) {
    if (!f || f === "misc") return "fam-misc";
    var h = 0;
    for (var i = 0; i < f.length; i++) h = (h * 31 + f.charCodeAt(i)) >>> 0;
    return "fam-c" + (h % 6);
  }

  // reached stage index: highest stage index that is done/proxy/partial
  var STAGE_INDEX = {};
  STAGES.forEach(function (s, i) { STAGE_INDEX[s.id] = i; });
  // The 9-stage rail lives on the project page, with its on-disk evidence. On
  // the grid, it said nothing you really read at a glance: there you're looking
  // for "where is this video at", not "which agent wrote a file".
  // Five states, in the order you meet them.
  var STATUSES = [
    ["a-demarrer", "to start"],
    ["en-montage", "editing"],
    ["pret", "ready for review"],
    ["a-re-rendre", "needs re-render"],
    ["livre", "delivered"]
  ];

  function statusOf(p) {
    var byId = {};
    p.stages.forEach(function (st, i) { byId[STAGES[i].id] = st.status; });
    if (byId.delivered === "done") return "livre";
    if (p.staleRender) return "a-re-rendre";
    if (p.preview) return "pret";
    if (byId.source === "done" || byId.transcript === "done") return "en-montage";
    return "a-demarrer";
  }
  function statusLabel(key) {
    for (var i = 0; i < STATUSES.length; i++) if (STATUSES[i][0] === key) return STATUSES[i][1];
    return key;
  }

  function isProxyStage(st) {
    return st.status === "done" && st.evidence.length > 0 &&
      st.evidence.every(function (e) { return e.kind === "proxy"; });
  }
  function segClass(st) {
    if (st.status === "n-a") return "na";
    if (st.status === "partial") return "partial";
    if (st.status === "unknown") return "unknown";
    if (st.status === "done") return isProxyStage(st) ? "proxy" : "done";
    return "unknown";
  }

  // =====================================================================
  // DOM helpers
  // =====================================================================
  var view = document.getElementById("view");
  var summaryStrip = document.getElementById("summary-strip");
  var toastEl = document.getElementById("toast");
  var refreshBtn = document.getElementById("refresh-btn");

  function h(html) { view.classList.remove("review-page"); view.innerHTML = html; }
  var toastTimer = null;
  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.hidden = false;
    requestAnimationFrame(function () { toastEl.classList.add("show"); });
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toastEl.classList.remove("show");
      setTimeout(function () { toastEl.hidden = true; }, 220);
    }, 2400);
  }

  function railHTML(p, small) {
    var segs = p.stages.map(function (st, i) {
      var cls = segClass(st);
      var meta = STAGES[i];
      var title = meta.label + ": " + st.status + (isProxyStage(st) ? " (proxy)" : "");
      return '<div class="seg ' + cls + '" title="' + esc(title) + '">' +
        '<div class="seg-fill"></div>' +
        (small ? "" : '<span class="seg-code">' + meta.code + "</span>") +
        "</div>";
    }).join("");
    return '<div class="rail">' + segs + "</div>";
  }

  // =====================================================================
  // Mission Control
  // =====================================================================
  var msState = null;
  var filters = {
    q: "", family: "", archetype: "", format: "", state: "", staleOnly: false, hideUtility: true, sort: "touched"
  };

  function renderSummary(sum) {
    summaryStrip.hidden = false;
    summaryStrip.innerHTML = [
      cell(sum.projectCount, "Projects", sum.utilityCount + " utility hidden", ""),
      cell(sum.withRenders, "With a render", "of " + sum.projectCount + " projects", "accent"),
      cell(sum.staleRenderCount, "Stale renders", sum.staleRenderCount ? "needs re-render" : "all up to date", sum.staleRenderCount ? "warn" : ""),
      cell(fmtBytes(sum.renderBytes), "Render disk", "", "",
        // The tile announced a volume to clean up without offering the gesture:
        // cleanup only existed project by project. One click, the whole disk.
        // The button stays put even when there's nothing to do — hidden, its
        // absence reads like a fault rather than an up-to-date disk.
        sum.prunableCount
          ? '<button class="cell-act" id="prune-all-btn">Free ' +
            esc(fmtBytes(sum.prunableBytes)) + "</button>"
          : '<button class="cell-act" id="prune-all-btn" disabled>Nothing to prune</button>')
    ].join("");
    wirePruneAll();
  }
  function cell(val, lbl, sub, mod, extraHTML) {
    return '<div class="summary-cell ' + mod + '">' +
      '<div class="val tnum">' + esc(val) + "</div>" +
      '<div class="lbl">' + esc(lbl) + "</div>" +
      (sub ? '<div class="sub">' + esc(sub) + "</div>" : "") +
      (extraHTML || "") + "</div>";
  }

  /**
   * Cleanup across the whole workspace, from the tile.
   * Same contract as a project's button: we first show what goes, project by
   * project, and nothing moves without confirmation. System Trash, masters and
   * deliveries protected.
   */
  function wirePruneAll() {
    var btn = document.getElementById("prune-all-btn");
    if (!btn) return;
    if (btn.disabled) {
      btn.title = "The 3 most recent renders of each deliverable are kept. Nothing over the limit right now.";
      return;
    }
    btn.title = "Keep only the 3 most recent renders of each deliverable, across all projects. " +
      "Masters and deliveries protected, system Trash.";
    btn.onclick = function () {
      btn.disabled = true;
      api("/api/prune-all?keep=3").then(function (plan) {
        if (!plan.removeCount) { toast("Nothing to prune"); btn.disabled = false; return; }
        var list = plan.projects.map(function (p) {
          return '<div class="ev" style="padding:6px 0"><span class="file">' + esc(p.slug) + "</span>" +
            '<span class="mt">' + p.removed + (p.removed > 1 ? " renders" : " render") + "</span>" +
            '<span class="mt tnum">' + fmtBytes(p.bytes) + "</span></div>";
        }).join("");
        var body = "<p>" + plan.removeCount + " renders go to the system Trash across " +
          plan.projects.length + (plan.projects.length > 1 ? " projects" : " project") +
          " (&#8776; " + fmtBytes(plan.freeBytes) + " freed). The " + plan.keep +
          " most recent <b>of each deliverable</b> stay" +
          (plan.protected ? ", plus " + plan.protected + " master or delivery" : "") + ".</p>" +
          '<div class="confirm-list">' + list + "</div>";
        return confirmDialog("Prune all renders", body, "Move to Trash").then(function (ok) {
          if (!ok) { btn.disabled = false; return; }
          return postJSON("/api/prune-all", { keep: 3 }).then(function (res) {
            toast((res.moved || []).length + " renders to Trash · " + fmtBytes(res.freedBytes || 0) + " freed");
            msState = null;
            renderMission();
          });
        });
      }).catch(function (e) {
        toast("Prune failed: " + (e && e.message ? e.message : "error"));
        btn.disabled = false;
      });
    };
  }

  function renderMission() {
    setActiveNav("mission");
    if (!msState) {
      h('<div class="skeleton-grid">' + Array(6).join("<div class='skel'></div>") + "</div>");
      api("/api/state").then(function (s) {
        msState = s;
        renderSummary(s.summary);
        renderMission();
      }).catch(showError);
      return;
    }
    renderSummary(msState.summary);

    // Families are derived from whatever project slugs exist on disk, not a fixed list,
    // so the filter reflects this workspace rather than the one it was authored in.
    var families = {};
    msState.projects.forEach(function (p) { if (p.family) families[p.family] = 1; });
    var famKeys = Object.keys(families);
    var famOpts = famKeys.sort().map(function (f) {
      return '<option value="' + f + '"' + (filters.family === f ? " selected" : "") + ">" + famLabel(f) + "</option>";
    }).join("");
    var archOpts = ["talking-head", "graphics-only", "unknown"].map(function (a) {
      return '<option value="' + a + '"' + (filters.archetype === a ? " selected" : "") + ">" + a + "</option>";
    }).join("");
    // A vertical reel and a 16:9 tutorial aren't edited the same way and aren't
    // published to the same place: being able to isolate a format is as useful
    // as isolating a client. The format comes from the latest render.
    var fmtOpts = [["vertical", "Vertical (9:16)"], ["horizontal", "Horizontal (16:9)"], ["square", "Square (1:1)"]].map(function (o) {
      return '<option value="' + o[0] + '"' + (filters.format === o[0] ? " selected" : "") + ">" + o[1] + "</option>";
    }).join("");
    var stateOpts = STATUSES.map(function (o) {
      return '<option value="' + o[0] + '"' + (filters.state === o[0] ? " selected" : "") + ">" + o[1] + "</option>";
    }).join("");
    var sortOpts = [["touched", "Recently modified"], ["name", "Name"]].map(function (o) {
      return '<option value="' + o[0] + '"' + (filters.sort === o[0] ? " selected" : "") + ">" + o[1] + "</option>";
    }).join("");

    var filtered = applyFilters(msState.projects);

    var cardsHTML = filtered.length ? filtered.map(cardHTML).join("") :
      '<div class="empty" style="grid-column:1/-1"><h3>No projects match</h3><div>Adjust the filters or search above.</div></div>';

    h(
      '<div class="view-head">' +
        '<div><div class="view-title">Projects<span class="count tnum">' + filtered.length + " / " + msState.projects.length + "</span></div>" +
        '<div class="view-sub">The filesystem is the source of truth. Scanned ' + esc(relTime(msState.summary.scannedAt)) + " in " + esc(msState.summary.scanMs) + " ms.</div></div>" +
      "</div>" +

      '<div class="filters">' +
        '<label class="search"><span class="icon">&#8981;</span>' +
          '<input id="f-q" type="search" placeholder="Search a name or a slug" value="' + esc(filters.q) + '" aria-label="Search projects" /></label>' +
        (famKeys.length > 1
          ? '<select class="select" id="f-family" aria-label="Family"><option value="">All families</option>' + famOpts + "</select>"
          : "") +
        '<select class="select" id="f-arch" aria-label="Archetype"><option value="">All types</option>' + archOpts + "</select>" +
        '<select class="select" id="f-format" aria-label="Format"><option value="">All formats</option>' + fmtOpts + "</select>" +
        '<select class="select" id="f-state" aria-label="State"><option value="">All states</option>' + stateOpts + "</select>" +
        '<select class="select" id="f-sort" aria-label="Sort">' + sortOpts + "</select>" +
        '<label class="toggle ' + (filters.staleOnly ? "on" : "") + '"><input type="checkbox" id="f-stale"' + (filters.staleOnly ? " checked" : "") + " /><span class=\"box\"></span>Stale only</label>" +
        '<label class="toggle ' + (filters.hideUtility ? "on" : "") + '"><input type="checkbox" id="f-util"' + (filters.hideUtility ? " checked" : "") + " /><span class=\"box\"></span>Hide utility</label>" +
      "</div>" +

      '<div class="grid">' + cardsHTML + "</div>"
    );

    wireFilters();
  }

  function applyFilters(projects) {
    var out = projects.filter(function (p) {
      if (filters.hideUtility && p.utility) return false;
      if (filters.family && p.family !== filters.family) return false;
      if (filters.archetype && p.archetype !== filters.archetype) return false;
      // Unknown format (not probed yet, or no render): the project only shows
      // under "all formats", never in a precise selection.
      if (filters.format && (!p.preview || p.preview.orientation !== filters.format)) return false;
      if (filters.staleOnly && !p.staleRender) return false;
      if (filters.state && statusOf(p) !== filters.state) return false;
      if (filters.q) {
        var q = filters.q.toLowerCase();
        if ((p.slug + " " + p.name).toLowerCase().indexOf(q) === -1) return false;
      }
      return true;
    });
    out.sort(function (a, b) {
      if (filters.sort === "name") return a.name.localeCompare(b.name);
      return b.lastTouched - a.lastTouched;
    });
    return out;
  }

  // The latest render's thumbnail. Without it, five vertical-reel cards all
  // look alike: you read the slug to know which video it is. The image is
  // extracted server-side (one frame, cached), so the grid has no MP4 to decode.
  function thumbHTML(p) {
    if (!p.preview) {
      return '<div class="card-thumb none"><span>no render</span></div>';
    }
    var base = "/api/thumb/" + encodeURIComponent(p.slug);
    var poster = base + "?v=" + p.preview.mtime;
    var loop = base + "?kind=loop&v=" + p.preview.mtime;
    var tag = p.preview.master ? "master" : p.preview.kind;
    var ratio = p.preview.ratio
      ? '<span class="th-tag ratio">' + esc(p.preview.ratio) + "</span>" : "";
    return '<div class="card-thumb" data-loop="' + esc(loop) + '">' +
      '<img class="th-bg" src="' + esc(poster) + '" alt="" aria-hidden="true" loading="lazy" />' +
      '<img class="th-img" src="' + esc(poster) + '" alt="Latest render of ' + esc(p.name) + '" loading="lazy" />' +
      '<span class="th-tag">' + esc(tag) + "</span>" + ratio +
      "</div>";
  }

  function cardHTML(p) {
    var st = statusOf(p);
    var newest = p.renders.length ? p.renders[0] : null;
    var renderMeta = newest
      ? '<span class="meta-item"><span class="dot ok"></span>rendered ' + esc(relTime(newest.mtime)) + "</span>"
      : '<span class="meta-item"><span class="dot none"></span>no render</span>';
    return '<button type="button" class="card ' + (p.staleRender ? "stale" : "") + '" data-slug="' + esc(p.slug) + '">' +
      '<div class="card-top">' +
        "<div>" +
          '<div class="card-name">' + esc(p.name) + "</div>" +
          '<div class="card-date">' + esc(p.date ? fmtDay(p.date) : p.slug) + "</div>" +
        "</div>" +
        '<div class="card-badges">' +
          (p.family && p.family !== "misc" ? '<span class="badge ' + famClass(p.family) + '">' + esc(famLabel(p.family)) + "</span>" : "") +
          (p.archetype !== "unknown" ? '<span class="badge arch arch-' + p.archetype + '">' + esc(p.archetype) + "</span>" : "") +
          (p.utility ? '<span class="badge util">utility</span>' : "") +
        "</div>" +
      "</div>" +
      thumbHTML(p) +
      '<div class="card-meta">' +
        '<div class="meta-left">' +
          '<span class="state st-' + esc(st) + '">' + esc(statusLabel(st)) + "</span>" +
          renderMeta +
          ((p.deliverables || []).length > 1
            ? '<span class="meta-item dlv-chip">' + p.deliverables.length + " deliverables</span>" : "") +
          (p.feedback && p.feedback.open
            ? '<span class="meta-item fb-chip">' + p.feedback.open + " note" +
              (p.feedback.open > 1 ? "s" : "") + "</span>" : "") +
          "</div>" +
        '<div class="meta-right">' + esc(relTime(p.lastTouched)) + "</div>" +
      "</div>" +
      "</button>";
  }

  // On hover, the thumbnail switches to a small animated loop (webp, ~2.4 s).
  // It's only requested on the first hover: opening the grid doesn't trigger
  // five encodings for nothing.
  function wireThumbs(scope) {
    var host = scope || document;
    Array.prototype.forEach.call(host.querySelectorAll(".card-thumb"), function (t) {
      var img = t.querySelector(".th-img");
      if (!img) return;
      img.onerror = function () { t.classList.add("broken"); };
      var loop = t.getAttribute("data-loop");
      if (!loop) return;
      var poster = img.getAttribute("src");
      var loaded = false;
      t.parentNode.addEventListener("mouseenter", function () {
        if (loaded || t.classList.contains("broken")) return;
        loaded = true;
        var pre = new Image();
        pre.onload = function () { img.src = loop; t.classList.add("live"); };
        pre.onerror = function () { img.src = poster; };
        pre.src = loop;
      });
    });
  }

  function wireCards(scope) {
    var host = scope || document;
    Array.prototype.forEach.call(host.querySelectorAll(".card"), function (c) {
      c.onclick = function () { location.hash = "#/project/" + c.getAttribute("data-slug"); };
    });
    wireThumbs(host);
  }

  function wireFilters() {
    var q = document.getElementById("f-q");
    if (q) q.oninput = function () { filters.q = this.value; debounceMission(); };
    bind("f-family", "family");
    bind("f-arch", "archetype");
    bind("f-format", "format");
    bind("f-state", "state");
    bind("f-sort", "sort");
    var stale = document.getElementById("f-stale");
    if (stale) stale.onchange = function () { filters.staleOnly = this.checked; renderMission(); };
    var util = document.getElementById("f-util");
    if (util) util.onchange = function () { filters.hideUtility = this.checked; renderMission(); };

    wireCards();
  }
  function bind(id, key) {
    var el = document.getElementById(id);
    if (el) el.onchange = function () { filters[key] = this.value; renderMission(); };
  }
  var dbTimer = null;
  function debounceMission() {
    clearTimeout(dbTimer);
    dbTimer = setTimeout(function () {
      // re-render only the grid + count to preserve focus in the search box
      var filtered = applyFilters(msState.projects);
      var grid = document.querySelector(".grid");
      var count = document.querySelector(".view-title .count");
      if (count) count.textContent = filtered.length + " / " + msState.projects.length;
      if (grid) {
        grid.innerHTML = filtered.length ? filtered.map(cardHTML).join("") :
          '<div class="empty" style="grid-column:1/-1"><h3>No projects match</h3><div>Adjust the filters or search above.</div></div>';
        wireCards(grid);
      }
    }, 130);
  }

  // =====================================================================
  // Pipeline actions
  // =====================================================================
  // The hub runs lint / render / master / verification and shows the output
  // live. A draft reel render takes ~60 s: what was expensive wasn't the wait
  // but the round trip to the terminal, and having to remember to run the
  // verification afterward. The chained actions do it.
  var ACTIONS = null;
  var jobTimer = null;
  var jobSince = 0;

  // Every button says what it does. Without that, you don't know if a render is
  // enough to finish a project — it isn't: the file you publish is the master,
  // and that's what the "To publish" group makes obvious.
  var ACTION_GROUPS = [
    ["editing", "During editing", "on every iteration, while you're fixing things"],
    ["publication", "To publish", "when the edit is signed off — the master is what you send"]
  ];

  function actionsPanelHTML(target) {
    if (!ACTIONS) return "";
    var groups = ACTION_GROUPS.map(function (g) {
      var acts = ACTIONS.filter(function (a) { return (a.group || "editing") === g[0]; });
      if (!acts.length) return "";
      return '<div class="act-group">' +
        '<div class="act-group-head"><span class="act-group-name">' + esc(g[1]) + "</span>" +
        '<span class="act-group-sub">' + esc(g[2]) + "</span></div>" +
        acts.map(function (a) {
          return '<div class="act-item' + (a.primary ? " primary" : "") + '">' +
            '<button type="button" class="btn btn-sm act' + (a.primary ? " btn-primary" : "") +
              '" data-action="' + esc(a.id) + '">' + esc(a.label) + "</button>" +
            '<span class="act-desc">' + esc(a.desc || a.hint || "") + "</span>" +
            "</div>";
        }).join("") + "</div>";
    }).join("");

    return '<div class="panel" id="actions-panel">' +
      '<div class="panel-head"><h2>Actions</h2>' +
      '<span class="hint">' + (target
        ? "on the deliverable <b>" + esc(target) + "</b>"
        : "command output shows here") + "</span></div>" +
      '<div class="act-groups">' + groups + "</div>" +
      '<div class="job" id="job" hidden>' +
        '<div class="job-head"><span class="job-label" id="job-label"></span>' +
          '<span class="job-step" id="job-step"></span>' +
          '<button type="button" class="btn btn-sm" id="job-stop">Stop</button></div>' +
        '<pre class="job-log" id="job-log"></pre>' +
      "</div></div>";
  }

  function wireActions(slug, p) {
    Array.prototype.forEach.call(document.querySelectorAll(".act"), function (b) {
      b.onclick = function () { runAction(slug, b.getAttribute("data-action"), p); };
    });
    var stop = document.getElementById("job-stop");
    if (stop) stop.onclick = function () {
      if (!stop.getAttribute("data-job")) return;
      postJSON("/api/job-stop/" + encodeURIComponent(stop.getAttribute("data-job")), {});
    };
  }

  function runAction(slug, action, p) {
    setActionsBusy(true);
    // The chosen deliverable decides what we render and what we verify: on a
    // four-ad project, "draft render" with no precision would always overwrite
    // the same file.
    var d = p ? deliverableOf(p, currentDeliverable) : null;
    var comps = (p && p.compositions) || [];
    var body = { slug: slug, action: action };
    if (d) {
      if (comps.indexOf(d.id) !== -1) body.composition = d.id;
      body.file = d.latest.file;
    }
    postJSON("/api/run", body).then(function (r) {
      jobSince = 0;
      showJob(r.job, true);
      pollJob(slug, r.job.id);
    }).catch(function (e) {
      setActionsBusy(false);
      toast(e.message || "action refused");
    });
  }

  function setActionsBusy(on) {
    Array.prototype.forEach.call(document.querySelectorAll(".act"), function (b) { b.disabled = on; });
  }

  function showJob(job, reset) {
    var box = document.getElementById("job");
    var log = document.getElementById("job-log");
    if (!box || !log) return;
    box.hidden = false;
    box.className = "job " + job.status;
    document.getElementById("job-label").textContent = job.label;
    document.getElementById("job-step").textContent =
      job.status === "running"
        ? "step " + (job.step + 1) + "/" + job.stepCount + " · " + job.stepLabel
        : job.status === "done" ? "done"
        : job.status === "canceled" ? "stopped" : "failed (code " + job.exitCode + ")";
    var stop = document.getElementById("job-stop");
    if (stop) { stop.setAttribute("data-job", job.id); stop.hidden = job.status !== "running"; }
    if (reset) log.textContent = "";
    if (job.lines && job.lines.length) {
      log.textContent += job.lines.join("\n") + "\n";
      log.scrollTop = log.scrollHeight;
    }
  }

  function pollJob(slug, id) {
    clearTimeout(jobTimer);
    api("/api/job/" + encodeURIComponent(id) + "?since=" + jobSince).then(function (job) {
      jobSince = job.lineCount;
      showJob(job, false);
      if (job.status === "running") {
        jobTimer = setTimeout(function () { pollJob(slug, id); }, 900);
        return;
      }
      setActionsBusy(false);
      toast(job.label + " — " + (job.status === "done" ? "done" :
        job.status === "canceled" ? "stopped" : "failed"));
      // the disk changed: redraw the project page with the new render
      msState = null;
      if (location.hash === "#/project/" + encodeURIComponent(slug)) renderDetail(slug);
    }).catch(function () {
      setActionsBusy(false);
    });
  }

  // =====================================================================
  // Chat — talks to the pipeline through a headless CLI session
  // =====================================================================
  // A chat turn is a job (lib/chat.mjs → lib/jobs.mjs), so this reuses the
  // same /api/job/:id?since= polling contract as runAction/pollJob above —
  // separate timer/cursor variables so a running pipeline action and a
  // running chat turn (mutually exclusive on the server, same project) never
  // fight over jobTimer/jobSince.
  var chatTimer = null;
  var chatSince = 0;
  var chatBusy = false;

  function chatPanelHTML() {
    return '<div class="panel" id="chat-panel">' +
      '<div class="panel-head"><h2>Chat</h2>' +
      '<span class="hint">tell it what to do — it can run the agents for you</span></div>' +
      '<div class="chat-log" id="chat-log"></div>' +
      '<div class="chat-pending" id="chat-pending" hidden></div>' +
      '<form class="chat-form" id="chat-form">' +
        '<input type="text" id="chat-input" placeholder="e.g. coupe les silences" autocomplete="off" />' +
        '<button type="submit" class="btn btn-sm btn-primary" id="chat-send">Send</button>' +
      '</form>' +
    '</div>';
  }

  function chatBubbleHTML(turn) {
    var cls = turn.role === 'user' ? 'me' : 'agent';
    return '<div class="chat-msg ' + cls + '"><div class="chat-bubble">' +
      mdLite(turn.text || '') + '</div></div>';
  }

  function renderChatLog(turns) {
    var log = document.getElementById('chat-log');
    if (!log) return;
    log.innerHTML = turns.length
      ? turns.map(chatBubbleHTML).join('')
      : '<div class="chat-empty">No conversation yet on this project.</div>';
    log.scrollTop = log.scrollHeight;
  }

  function setChatBusy(on) {
    chatBusy = on;
    var send = document.getElementById('chat-send');
    var input = document.getElementById('chat-input');
    var pending = document.getElementById('chat-pending');
    if (send) send.disabled = on;
    if (input) input.disabled = on;
    if (pending) pending.hidden = !on;
  }

  function wireChat(slug) {
    var form = document.getElementById('chat-form');
    if (!form) return;
    api('/api/chat/' + encodeURIComponent(slug)).then(function (h) {
      renderChatLog(h.turns || []);
    }).catch(function () { renderChatLog([]); });

    form.onsubmit = function (e) {
      e.preventDefault();
      if (chatBusy) return;
      var input = document.getElementById('chat-input');
      var message = (input.value || '').trim();
      if (!message) return;
      input.value = '';
      setChatBusy(true);
      var pending = document.getElementById('chat-pending');
      // optimistic echo: the real history (with the agent's reply) lands once
      // the turn's job finishes and we re-fetch
      var log = document.getElementById('chat-log');
      if (log) {
        if (log.querySelector('.chat-empty')) log.innerHTML = '';
        log.insertAdjacentHTML('beforeend', chatBubbleHTML({ role: 'user', text: message }));
        log.scrollTop = log.scrollHeight;
      }
      if (pending) pending.textContent = 'thinking…';
      postJSON('/api/chat/' + encodeURIComponent(slug), { message: message }).then(function (r) {
        chatSince = 0;
        pollChatJob(slug, r.job.id);
      }).catch(function (e) {
        setChatBusy(false);
        toast(e.message || 'chat turn refused');
      });
    };
  }

  function pollChatJob(slug, id) {
    clearTimeout(chatTimer);
    api('/api/job/' + encodeURIComponent(id) + '?since=' + chatSince).then(function (job) {
      chatSince = job.lineCount;
      var pending = document.getElementById('chat-pending');
      if (pending && job.status === 'running') {
        pending.textContent = 'thinking… (' + job.stepLabel + ')';
      }
      if (job.status === 'running') {
        chatTimer = setTimeout(function () { pollChatJob(slug, id); }, 900);
        return;
      }
      setChatBusy(false);
      // the turn is done: re-fetch the persisted history for the agent's reply
      api('/api/chat/' + encodeURIComponent(slug)).then(function (h) {
        renderChatLog(h.turns || []);
      });
      if (job.status !== 'done') toast('Chat turn ' + job.status);
      // the turn may have edited files or rendered: the project page is stale
      msState = null;
    }).catch(function () {
      setChatBusy(false);
    });
  }

  // =====================================================================
  // Review feedback
  // =====================================================================
  function feedbackPanelHTML(p) {
    var files = p.feedbackFiles || [];
    if (!files.length) return "";
    var rows = files.map(function (f) {
      var notes = f.notes.map(function (n) {
        return '<div class="fb-note"><span class="fb-t tnum">' + esc(fmtClock(n.t)) + "</span>" +
          '<span class="fb-txt"></span></div>';
      }).join("");
      return '<div class="fb-file' + (f.done ? " done" : "") + '">' +
        '<div class="fb-head"><span class="fb-render">' + esc(f.render) + "</span>" +
          '<span class="fb-count">' + f.notes.length + " note" + (f.notes.length > 1 ? "s" : "") +
          (f.done ? " · handled" : "") + "</span>" +
          '<button type="button" class="btn btn-sm fb-done" data-render="' + esc(f.render) +
          '" data-done="' + (f.done ? "0" : "1") + '">' +
          (f.done ? "Reopen" : "Mark handled") + "</button></div>" +
        '<div class="fb-notes">' + notes + "</div></div>";
    }).join("");
    var open = files.reduce(function (n, f) { return n + (f.done ? 0 : f.notes.length); }, 0);
    return '<div class="panel"><div class="panel-head"><h2>Review feedback</h2>' +
      '<span class="hint">' + (open ? open + " to handle" : "all handled") + "</span></div>" +
      '<div class="fb-body">' + rows + "</div></div>";
  }

  // The feedback text is written on set: it goes through textContent, never
  // innerHTML.
  function fillFeedbackText(p) {
    var files = p.feedbackFiles || [];
    var els = document.querySelectorAll(".fb-txt");
    var i = 0;
    files.forEach(function (f) {
      f.notes.forEach(function (n) {
        if (els[i]) els[i].textContent = n.txt;
        i++;
      });
    });
    Array.prototype.forEach.call(document.querySelectorAll(".fb-done"), function (b) {
      b.onclick = function () {
        b.disabled = true;
        postJSON("/api/feedback/done", {
          slug: p.slug, render: b.getAttribute("data-render"), done: b.getAttribute("data-done") === "1"
        }).then(function () { msState = null; renderDetail(p.slug); })
          .catch(function (e) { toast(e.message || "failed"); b.disabled = false; });
      };
    });
  }

  function fmtClock(t) {
    var s = Math.floor(t || 0);
    return String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0");
  }

  // =====================================================================
  // Project Detail
  // =====================================================================
  function renderDetail(slug) {
    setActiveNav("mission");
    summaryStrip.hidden = true;
    clearTimeout(jobTimer);
    clearTimeout(chatTimer);
    setChatBusy(false);
    if (detailSlug !== slug) { currentDeliverable = null; detailSlug = slug; }
    h('<div class="loading">Loading project&#8230;</div>');
    var actions = ACTIONS
      ? Promise.resolve({ actions: ACTIONS })
      : api("/api/actions").catch(function () { return { actions: [] }; });
    Promise.all([api("/api/project/" + encodeURIComponent(slug)), actions]).then(function (r) {
      ACTIONS = r[1].actions;
      drawDetail(r[0]);
      // an action already running on this project picks its display back up
      api("/api/jobs/" + encodeURIComponent(slug)).then(function (jl) {
        var running = (jl.jobs || []).filter(function (j) { return j.status === "running"; })[0];
        if (!running) return;
        setActionsBusy(true);
        jobSince = 0;
        showJob(running, true);
        pollJob(slug, running.id);
      }).catch(function () {});
    }).catch(function (e) {
      h('<a class="back-link" href="#/">&#8592; Projects</a>' +
        '<div class="error-box">Project not found: <code>' + esc(slug) + "</code><br>" + esc(e.message || "") + "</div>");
    });
  }

  // The latest render, at the top of the project page. It's what you come to
  // see: what the video looks like today, and where to pick up to fix it. The
  // button leads straight to the frame-by-frame review — hence the "Review"
  // menu entry disappearing: you enter it through the project.
  // The deliverable shown: by default the most recently touched. A project
  // often carries several different videos (four ads from the same rush,
  // several verticals from one long video), so "the project's render" means
  // nothing — you have to know which one.
  var currentDeliverable = null;
  var detailSlug = null;

  function deliverableOf(p, id) {
    var list = p.deliverables || [];
    if (!list.length) return null;
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return list[0];
  }

  function heroHTML(p) {
    if (!p.preview) {
      return '<div class="panel hero none">' +
        '<div class="hero-none-in"><h3>No render</h3>' +
        "<div>Render a composition, then come back here to watch it and comment.</div></div></div>";
    }
    var d = deliverableOf(p, currentDeliverable);
    var pr = d ? d.latest : p.preview;
    var wsPath = "video-projects/" + p.slug + "/" + pr.file;
    var src = "/workspace/" + wsPath.split("/").map(encodeURIComponent).join("/");
    var poster = "/api/thumb/" + encodeURIComponent(p.slug) +
      "?file=" + encodeURIComponent(pr.file) + "&v=" + pr.mtime;
    var many = (p.deliverables || []).length > 1;
    var row = p.renders.filter(function (r) { return r.file === pr.file; })[0];
    var stale = row && row.stale;

    var flags = "";
    if (pr.newerExists) {
      flags += '<div class="hero-flag"><span class="dot"></span>Master shown. A more recent render exists: <code>' +
        esc(pr.newerFile) + "</code></div>";
    }
    if (stale) {
      flags += '<div class="hero-flag warn"><span class="dot"></span>Stale render: a source has moved since.</div>';
    }

    return '<div class="panel hero">' +
      '<div class="hero-video">' +
        '<video id="hero-v" controls playsinline preload="metadata" poster="' + esc(poster) + '" src="' + esc(src) + '"></video>' +
      "</div>" +
      '<div class="hero-side">' +
        '<div class="hero-label">' + (many ? esc(d.id) : "Latest render") +
          (pr.master ? ' <span class="rk delivery">master</span>' : "") +
          (many && d.versions > 1 ? ' <span class="hero-vers">' + d.versions + " versions</span>" : "") +
          "</div>" +
        '<div class="hero-file">' + esc(pr.file) + "</div>" +
        '<div class="hero-meta tnum"><span>' + fmtBytes(pr.bytes) + "</span>" +
          (pr.width && pr.height ? "<span>" + pr.width + "&#215;" + pr.height +
            (pr.ratio ? " &#183; " + esc(pr.ratio) : "") + "</span>" : "") +
          '<span id="hero-dur">' + (pr.durationMs ? esc(fmtDuration(pr.durationMs)) : "&#183;&#183;&#183;") + "</span>" +
          "<span>" + esc(relTime(pr.mtime)) + "</span></div>" +
        flags +
        '<div class="hero-actions">' +
          '<a class="btn btn-primary" href="#/review/' + encodeURIComponent(p.slug) + '">Make changes</a>' +
          '<a class="btn btn-sm" href="#/edit/' + encodeURIComponent(p.slug) + '">Open the Studio</a>' +
          '<a class="btn btn-sm" href="' + esc(src) + '" target="_blank" rel="noopener">Open in a tab</a>' +
        "</div>" +
      "</div>" +
      "</div>";
  }

  // The project's deliverables list. It only appears if there's more than one:
  // on a single-video project it would say nothing.
  function deliverablesHTML(p) {
    var list = p.deliverables || [];
    if (list.length < 2) return "";
    var cur = deliverableOf(p, currentDeliverable);
    var cards = list.map(function (d) {
      var thumb = "/api/thumb/" + encodeURIComponent(p.slug) +
        "?file=" + encodeURIComponent(d.latest.file) + "&v=" + d.latest.mtime;
      return '<button type="button" class="dlv' + (d.id === cur.id ? " on" : "") +
        '" data-dlv="' + esc(d.id) + '">' +
        '<span class="dlv-thumb"><img src="' + esc(thumb) + '" alt="" loading="lazy" /></span>' +
        '<span class="dlv-meta"><span class="dlv-id">' + esc(d.id) + "</span>" +
        '<span class="dlv-sub tnum">' + d.versions + " version" + (d.versions > 1 ? "s" : "") +
        (d.latest.master ? " · master" : "") + " · " + esc(relTime(d.latest.mtime)) + "</span></span>" +
        "</button>";
    }).join("");
    return '<div class="panel"><div class="panel-head"><h2>Deliverables</h2>' +
      '<span class="hint">' + list.length + " different videos in this project</span></div>" +
      '<div class="dlv-row">' + cards + "</div></div>";
  }

  function drawDetail(p) {
    var stageRows = p.stages.map(function (st, i) {
      var meta = STAGES[i];
      var proxy = isProxyStage(st);
      var pillCls = st.status === "done" ? "status-done"
        : st.status === "partial" ? "status-partial"
        : st.status === "n-a" ? "status-na" : "status-unknown";
      var pillLabel = st.status === "n-a" ? "n/a" : st.status;
      if (proxy) pillLabel = "done - proxy";
      var evHTML = st.evidence.length
        ? '<div class="evidence">' + st.evidence.map(function (e) {
            return '<div class="ev">' +
              '<span class="kind ' + e.kind + '">' + e.kind + "</span>" +
              '<span class="file">' + esc(e.file) + "</span>" +
              '<span class="mt tnum">' + esc(fmtDate(e.mtime)) + "</span>" +
              "</div>";
          }).join("") + "</div>"
        : '<div class="ev-none">' + (st.status === "n-a" ? "not applicable for this archetype" : "no evidence on disk") + "</div>";
      return '<div class="stage-row">' +
        '<div class="stage-name"><span class="stage-idx tnum">' + (i + 1) + "</span>" + esc(meta.label) + "</div>" +
        '<div><span class="status-pill ' + pillCls + '"><span class="d"></span>' + esc(pillLabel) + "</span></div>" +
        evHTML +
        "</div>";
    }).join("");

    var rendersPanel = p.renders.length
      ? '<table class="tbl"><thead><tr><th>File</th><th>Type</th><th>Size</th><th>Duration</th><th>Modified</th><th>State</th></tr></thead><tbody>' +
        p.renders.map(function (r) {
          var dur = fmtDuration(r.durationMs);
          return '<tr class="playable" data-play="video-projects/' + esc(p.slug) + "/" + esc(r.file) + '" data-title="' + esc(r.file) + '">' +
            '<td class="fname"><span class="play-dot">&#9654;</span>' + esc(r.file) + "</td>" +
            '<td><span class="rk ' + r.kind + '">' + esc(r.kind) + "</span></td>" +
            '<td class="tnum">' + fmtBytes(r.bytes) + "</td>" +
            '<td class="tnum">' + (dur ? esc(dur) : '<span style="color:var(--text-faint)">n/a</span>') + "</td>" +
            '<td class="tnum">' + esc(fmtDate(r.mtime)) + "</td>" +
            "<td>" + (r.stale
              ? '<span class="stale-tag"><span class="d"></span>Stale</span>'
              : '<span class="fresh-tag">Up to date</span>') + "</td>" +
            "</tr>";
        }).join("") + "</tbody></table>"
      : '<div class="empty" style="margin:16px;padding:36px"><h3>No render</h3><div>This project\'s renders/ folder is empty.</div></div>';

    var notesPanel = p.notes
      ? '<div class="panel"><div class="panel-head"><h2>NOTES.md</h2></div>' +
        '<div class="notes-body">' + mdLite(p.notes) + "</div></div>"
      : "";

    var extra = (p.extraFiles && p.extraFiles.length)
      ? '<div class="panel"><div class="panel-head"><h2>Root files</h2><span class="hint">generators + notes</span></div>' +
        '<div class="panel-body">' + p.extraFiles.map(function (f) {
          return '<div class="ev" style="padding:10px 18px"><span class="file">' + esc(f) + "</span></div>";
        }).join("") + "</div></div>"
      : "";

    h(
      '<a class="back-link" href="#/">&#8592; Projects</a>' +
      '<div class="detail-head">' +
        '<div class="detail-title-row">' +
          "<div><div class=\"detail-title\">" + esc(p.name) + "</div>" +
          '<div class="detail-slug">' + esc(p.date ? fmtDay(p.date) : p.slug) + "</div></div>" +
          '<div class="card-badges">' +
            (p.family && p.family !== "misc" ? '<span class="badge ' + famClass(p.family) + '">' + esc(famLabel(p.family)) + "</span>" : "") +
            (p.archetype !== "unknown" ? '<span class="badge arch arch-' + p.archetype + '">' + esc(p.archetype) + "</span>" : "") +
            (p.staleRender ? '<span class="badge" style="color:var(--red);border-color:rgba(240,86,74,.4)">stale render</span>' : "") +
          "</div>" +
        "</div>" +
        '<div class="detail-path"><span class="p">' + esc(p.absPath || "") + "</span>" +
          '<button type="button" class="btn btn-sm" id="copy-path">Copy path</button>' +
          '<button type="button" class="btn btn-sm" id="reveal">Reveal in Finder</button>' +
        "</div>" +
      "</div>" +

      deliverablesHTML(p) +
      heroHTML(p) +

      lookPanelHTML() +
      chatPanelHTML() +
      actionsPanelHTML((p.deliverables || []).length > 1 ? deliverableOf(p, currentDeliverable).id : null) +
      feedbackPanelHTML(p) +

      '<div class="panel"><div class="panel-head"><h2>Pipeline</h2><span class="hint">9 stages, detected on disk</span></div>' +
        railHTML(p) .replace('<div class="rail">', '<div class="rail" style="margin:16px 18px 4px">') +
        '<div class="panel-body">' + stageRows + "</div></div>" +

      '<div class="panel"><div class="panel-head"><h2>Renders</h2>' +
        '<span class="hint">' + p.renders.length + " file" + (p.renders.length === 1 ? "" : "s") +
        (p.prunable && p.prunable.count
          ? " &#183; " + p.prunable.count + " to prune (" + fmtBytes(p.prunable.bytes) + ")" : "") + "</span>" +
        (p.prunable && p.prunable.count
          ? '<button type="button" class="btn btn-sm" id="prune-btn">Keep only the 3 most recent per deliverable</button>' : "") +
        "</div>" +
        rendersPanel + "</div>" +

      notesPanel +

      '<div class="panel"><div class="size-grid">' +
        '<div class="size-cell"><div class="lbl">Renders</div><div class="val tnum">' + fmtBytes(p.dirSizes.renders) + "</div></div>" +
        '<div class="size-cell"><div class="lbl">Assets</div><div class="val tnum">' + fmtBytes(p.dirSizes.assets) + "</div></div>" +
        '<div class="size-cell"><div class="lbl">Total on disk</div><div class="val tnum">' + fmtBytes(p.dirSizes.total) + "</div></div>" +
      "</div></div>" +

      extra
    );

    var heroV = document.getElementById("hero-v");
    var durEl = document.getElementById("hero-dur");
    if (heroV && durEl) {
      heroV.addEventListener("loadedmetadata", function () {
        if (isFinite(heroV.duration)) durEl.textContent = fmtDuration(heroV.duration * 1000);
      });
    }

    Array.prototype.forEach.call(document.querySelectorAll(".dlv"), function (b) {
      b.onclick = function () {
        currentDeliverable = b.getAttribute("data-dlv");
        drawDetail(p);
      };
    });

    wireActions(p.slug, p);
    wireLook(p.slug);
    wireChat(p.slug);
    fillFeedbackText(p);

    var pruneBtn = document.getElementById("prune-btn");
    if (pruneBtn) pruneBtn.onclick = function () {
      pruneBtn.disabled = true;
      api("/api/prune/" + encodeURIComponent(p.slug) + "?keep=3").then(function (plan) {
        if (!plan.remove.length) { toast("Nothing to prune"); pruneBtn.disabled = false; return; }
        var list = plan.remove.map(function (r) {
          return '<div class="ev" style="padding:6px 0"><span class="file">' + esc(r.file) + "</span>" +
            (plan.deliverables > 1 ? '<span class="mt">' + esc(r.deliverable) + "</span>" : "") +
            '<span class="mt tnum">' + fmtBytes(r.bytes) + "</span></div>";
        }).join("");
        var body = "<p>These " + plan.remove.length + " renders go to the system Trash " +
          "(&#8776; " + fmtBytes(plan.freeBytes) + " freed). The " + plan.keep +
          " most recent <b>of each deliverable</b> stay" +
          (plan.deliverables > 1 ? " (" + plan.deliverables + " deliverables in this project)" : "") +
          (plan.protected ? ", plus " + plan.protected + " master or delivery" : "") + ".</p>" +
          '<div class="confirm-list">' + list + "</div>";
        return confirmDialog("Prune renders", body, "Move to Trash").then(function (ok) {
          if (!ok) { pruneBtn.disabled = false; return; }
          return postJSON("/api/prune", { slug: p.slug, keep: 3 }).then(function (res) {
            toast((res.moved || []).length + " renders to Trash · " + fmtBytes(res.freedBytes || 0) + " freed");
            msState = null; // the sizes changed
            renderDetail(p.slug);
          });
        });
      }).catch(function (e) { toast("Prune failed: " + (e.message || "")); pruneBtn.disabled = false; });
    };

    var copyBtn = document.getElementById("copy-path");
    if (copyBtn) copyBtn.onclick = function () {
      var t = p.absPath || "";
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(t).then(function () { toast("Path copied"); },
          function () { fallbackCopy(t); });
      } else fallbackCopy(t);
    };
    var revealBtn = document.getElementById("reveal");
    if (revealBtn) revealBtn.onclick = function () {
      revealBtn.disabled = true;
      postReveal(p.absPath).then(function () { toast("Revealed in Finder"); })
        .catch(function (e) { toast("Reveal failed: " + (e.message || "")); })
        .then(function () { revealBtn.disabled = false; });
    };
  }
  function fallbackCopy(t) {
    var ta = document.createElement("textarea");
    ta.value = t; ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta); ta.select();
    try { document.execCommand("copy"); toast("Path copied"); }
    catch (e) { toast("Copy not supported"); }
    document.body.removeChild(ta);
  }

  // markdown-lite: headings, bold, tables monospaced, bullets, everything else preformatted
  function mdLite(src) {
    var lines = src.replace(/\r\n/g, "\n").split("\n");
    var out = [], i = 0;
    while (i < lines.length) {
      var line = lines[i];
      if (/^\|.*\|\s*$/.test(line)) {
        var tbl = [];
        while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) { tbl.push(lines[i]); i++; }
        out.push('<div class="md-table">' + esc(tbl.join("\n")) + "</div>");
        continue;
      }
      var m;
      if ((m = /^###\s+(.*)$/.exec(line))) out.push('<div class="md-h3">' + inline(m[1]) + "</div>");
      else if ((m = /^##\s+(.*)$/.exec(line))) out.push('<div class="md-h2">' + inline(m[1]) + "</div>");
      else if ((m = /^#\s+(.*)$/.exec(line))) out.push('<div class="md-h1">' + inline(m[1]) + "</div>");
      else if ((m = /^\s*[-*]\s+(.*)$/.exec(line))) out.push('<div class="md-li">' + inline(m[1]) + "</div>");
      else if (line.trim() === "") { /* skip blank */ }
      else out.push('<div class="md-p">' + inline(line) + "</div>");
      i++;
    }
    return out.join("");
  }
  function inline(s) {
    return esc(s).replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  }

  // =====================================================================
  // Format detail — renders the markdown spec from formats/
  // =====================================================================
  function renderFormat(id) {
    setActiveNav("libraries");
    summaryStrip.hidden = true;
    if (!/^[A-Za-z0-9_-]+$/.test(id)) { h('<div class="loading">Unknown format.</div>'); return; }
    var file = "/workspace/formats/" + encodeURIComponent(id) + ".md";
    h('<div class="loading">Loading format&#8230;</div>');
    Promise.all([
      fetch(file).then(function (r) {
        if (!r.ok) throw new Error("http " + r.status);
        return r.text();
      }),
      api("/api/libraries").catch(function () { return null; })
    ]).then(function (both) {
      var txt = both[0];
      var lib = both[1];
      var fmt = lib && lib.formats ? lib.formats.filter(function (f) { return f.id === id; })[0] : null;
      var ref = fmt && fmt.refs && fmt.refs.length ? fmt.refs[0] : null;
      var exUrl = "/workspace/formats/exemples/" + encodeURIComponent(id) + ".mp4";
      var exPanel = /^\d/.test(id)
        ? '<div class="panel"><div class="panel-head"><h2>Rendered example &#183; Reference</h2>' +
          '<span class="hint"><a class="link" href="' + exUrl + '" target="_blank">open the mp4</a></span></div>' +
          '<div style="display:flex;gap:24px;align-items:flex-start;flex-wrap:wrap">' +
          '<div><video controls preload="metadata" src="' + exUrl + '" ' +
          'poster="/workspace/formats/exemples/' + encodeURIComponent(id) + '.jpg" ' +
          'style="width:280px;max-width:100%;border-radius:12px;display:block" ' +
          'onerror="this.closest(&quot;.panel&quot;).style.display=&quot;none&quot;"></video>' +
          '<span class="hint">the rendered example</span></div>' +
          (ref
            ? '<div><a href="/workspace/' + esc(ref) + '" target="_blank">' +
              '<img src="/workspace/' + esc(ref) + '" alt="" style="width:280px;border-radius:12px;display:block"></a>' +
              '<span class="hint">the reference published reel</span></div>'
            : "") +
          "</div></div>"
        : "";
      h('<a class="back-link" href="#/libraries">&#8592; Libraries</a>' +
        exPanel +
        '<div class="panel"><div class="panel-head"><h2>formats/' + esc(id) + '.md</h2>' +
        '<span class="hint"><a class="link" href="' + file + '" target="_blank">raw file</a></span></div>' +
        '<div class="notes-body">' + mdLite(txt) + "</div></div>");
    }).catch(function () {
      h('<a class="back-link" href="#/libraries">&#8592; Libraries</a>' +
        '<div class="loading">Could not read ' + esc(file) + "</div>");
    });
  }

  // =====================================================================
  // Libraries
  // =====================================================================
  function renderLibraries() {
    setActiveNav("libraries");
    summaryStrip.hidden = true;
    h('<div class="loading">Loading libraries&#8230;</div>');
    Promise.all([
      api("/api/libraries"),
      FIXTURE ? Promise.resolve({}) : api("/api/my-styles").catch(function () { return {}; }),
      getBrandKit()
    ]).then(function (res) {
      var lib = res[0], mine = res[1].styles || [], kit = res[2];
      var brandOn = !!kit && brandPreviewOn();
      var banner = lib.registryStale
        ? '<div class="lib-banner"><span class="dot" style="width:8px;height:8px;border-radius:50%;background:var(--red)"></span>' +
          "Style registry.json is older than a style.json. Run the registry generator to refresh.</div>"
        : "";

      // One list. The default style (set from a style's page, stored in the Brand
      // Kit) is tagged; my styles — versioned copies with my own edits — come first.
      var DEFAULT = (kit && kit.defaultStyleId) || "";

      function styleRow(s) {
        return '<a class="style-row link' + (s.id === DEFAULT ? " house" : "") + '" href="#/style/' +
          encodeURIComponent(s.id) + '">' +
          '<div class="style-num tnum">' + esc(pad2(s.number)) + "</div>" +
          '<div><div class="style-name">' + esc(s.name) +
            (s.id === DEFAULT ? ' <span class="house-tag">your default</span>' : "") + "</div>" +
            '<div class="style-id">' + esc(s.id) + "</div></div>" +
          '<div><span class="style-status ' + esc(s.status) + '">' + esc(s.status || "unknown") + "</span></div>" +
          '<div class="tnum">' + esc(s.cardCount) + " cards</div>" +
          '<div class="swatches">' + swatches(s.palette) + "</div>" +
          '<div class="fonts">' + fontsHTML(s.fonts) + "</div>" +
          "</a>";
      }
      function myRow(m) {
        var base = lib.styles.filter(function (x) { return x.id === m.extends; })[0] || {};
        return '<a class="style-row link' + ("my:" + m.id === DEFAULT ? " house" : "") + '" href="#/my-style/' + encodeURIComponent(m.id) + '">' +
          '<div class="style-num tnum">v' + esc(m.current) + "</div>" +
          '<div><div class="style-name">' + esc(m.name) + "</div>" +
            '<div class="style-id">based on ' + esc(base.name || m.extends) + "</div></div>" +
          '<div><span class="style-status ready">mine</span></div>' +
          '<div class="tnum">' + esc(m.versions.length) + " version" + (m.versions.length === 1 ? "" : "s") + "</div>" +
          '<div class="swatches">' + swatches(base.palette) + "</div>" +
          '<div class="fonts">' + fontsHTML(base.fonts) + "</div></a>";
      }
      var rows      = lib.styles.map(styleRow).join("");
      var HEAD_ROW  = '<div class="style-row head"><span>#</span><span>Name</span>' +
        '<span>State</span><span>Cards</span><span>Palette</span><span>Fonts</span></div>';
      var minePanel = '<div class="panel house-panel"><div class="panel-head"><h2>My styles</h2>' +
        '<span class="hint">your editable, versioned copies &#183; open any style below and “Duplicate as my style”</span></div>' +
        (mine.length ? HEAD_ROW + mine.map(myRow).join("")
          : '<div class="empty" style="padding:18px">None yet. Open a style below and choose <b>Duplicate as my style</b> to get a copy you can edit and version.</div>') +
        "</div>";
      var brandBar = '<div class="brand-bar">' + brandSwitchHTML(kit, brandOn) +
        '<span class="hint">' + (kit ? "Style pages preview the cards with " + (brandOn ? "your Brand Kit colors and fonts." : "their original palettes.")
          : "") + "</span></div>";

      var byType = lib.assets && lib.assets.byType ? lib.assets.byType : {};
      var assetCards = Object.keys(byType).sort(function (a, b) { return byType[b] - byType[a]; }).map(function (t) {
        return '<div class="asset-card"><div class="n tnum">' + esc(byType[t]) + '</div><div class="t">' + esc(t) + "</div></div>";
      }).join("");

      var fmts = lib.formats || [];
      var fmtRows = fmts.map(function (f) {
        var thumb = f.poster
          ? '<img src="/workspace/' + esc(f.poster) + '" alt="" style="width:54px;height:96px;object-fit:cover;border-radius:6px;display:block">'
          : "";
        return '<a class="style-row link" href="#/format/' + encodeURIComponent(f.id) + '">' +
          '<div class="style-num tnum">' + esc(f.number) + "</div>" +
          '<div><div class="style-name">' + esc(f.name) + "</div>" +
            '<div class="style-id">' + esc(f.hook || f.id) + "</div></div>" +
          '<div><span class="style-status ready">' + (f.example ? "example" : "spec") + "</span></div>" +
          '<div class="tnum">' + (f.scaffold ? "scaffold" : "&#8212;") + "</div>" +
          "<div>" + thumb + "</div><div></div>" +
          "</a>";
      }).join("");
      var FMT_HEAD = '<div class="style-row head"><span>#</span><span>Format</span>' +
        '<span>State</span><span>Scaffold</span><span></span><span></span></div>';
      var fmtPanel = fmts.length
        ? '<div class="panel house-panel"><div class="panel-head"><h2>Reel formats</h2>' +
            '<span class="hint">a reel’s structure &#183; <a class="link" href="#/format/README">guide</a>' +
            ' &#183; <a class="link" href="#/format/MESURES">measurements</a></span></div>' +
            FMT_HEAD + fmtRows + "</div>"
        : "";

      h(
        '<div class="view-head"><div><div class="view-title">Libraries</div>' +
        '<div class="view-sub">The reel formats, the style library and the asset registry.</div></div>' +
        '<div class="head-actions">' +
          '<a class="rev-btn" href="/workspace/style-library/_previews-3d-marker.html" target="_blank">3D screen + marker previews</a>' +
          '<a class="rev-btn" href="/workspace/style-library/_all-styles.html" target="_blank">All styles</a>' +
        '</div></div>' +
        banner +
        brandBar +
        fmtPanel +
        minePanel +
        '<div class="panel"><div class="panel-head"><h2>Styles</h2>' +
          '<span class="hint tnum">' + esc(lib.styles.length) + " styles &#183; " + esc(lib.cardCount) + " cards</span></div>" +
          HEAD_ROW + rows +
        "</div>" +
        '<div class="view-head" style="margin-top:26px"><div><div class="view-title" style="font-size:16px">Assets</div>' +
        '<div class="view-sub tnum">' + esc(lib.assets ? lib.assets.assetCount : 0) + " cached files" + "</div></div></div>" +
        '<div class="asset-cards">' + (assetCards || '<div class="empty">No assets registered.</div>') + "</div>"
      );
      wireBrandSwitch(renderLibraries);
    }).catch(showError);
  }
  function pad2(n) { return (n < 10 ? "0" : "") + n; }
  function swatches(pal) {
    if (!pal) pal = {};
    return ["bg", "fg", "accent", "red", "orange"].map(function (k) {
      var c = pal[k];
      if (!c) return '<span class="sw empty" title="' + k + ': none"></span>';
      return '<span class="sw" style="background:' + esc(c) + '" title="' + k + ": " + esc(c) + '"></span>';
    }).join("");
  }
  function fontsHTML(f) {
    if (!f) f = {};
    return ["display", "body", "mono"].map(function (k) {
      return '<div><span class="f-lbl">' + k + "</span> " + esc(f[k] || "none") + "</div>";
    }).join("");
  }

  // =====================================================================
  // Activity
  // =====================================================================
  var TIER_LABEL = {
    tier1: "Full frame", tier2: "Over the video", custom: "Custom",
    transitions: "Transitions", variants: "Variants", social: "Social"
  };
  // You look for a card by what it DOES ("I need a stat", "a lower-third"), not
  // by its tier. The grouping follows the intent.
  var PURPOSE_LABEL = {
    section: "Section markers", thesis: "Theses", stat: "Numbers",
    quote: "Quotes", overview: "Overviews", label: "Labels",
    list: "Lists", equation: "Equations", definition: "Definitions",
    "lower-third": "Lower-thirds", screen: "Screens", highlight: "Highlighting",
    compare: "Comparisons", cta: "Calls to action", captions: "Subtitles",
    media: "Media", pip: "PIPs", proof: "Proof", mascot: "Mascot",
    ui: "Interfaces", transition: "Transitions"
  };
  var PURPOSE_ORDER = ["screen", "highlight", "section", "thesis", "stat", "overview",
    "quote", "lower-third", "label", "list", "compare", "cta", "captions",
    "media", "pip", "ui", "proof", "definition", "equation", "mascot"];

  // Mounts a preview's iframe: it plays the card on a loop. Cards register
  // paused (render contract); playing them is legitimate here, it's a gallery,
  // not a render.
  function mountThumb(el) {
    if (el.dataset.mounted) return;
    el.dataset.mounted = "1";
    var f = document.createElement("iframe");
    f.setAttribute("scrolling", "no");
    f.setAttribute("title", "preview");
    f.addEventListener("load", function () {
      el.classList.add("live");
      driveFrom0(f, true);
    });
    f.src = el.getAttribute("data-src");
    el.appendChild(f);
  }

  // Mounts a container's previews. Called when a group opens: a group has at
  // most a dozen or so cards, we mount them all rather than depending on
  // scrolling — a thumbnail in a closed <details> has no geometry, so the
  // observer never sees it enter.
  function mountPreviews(scope) {
    var root = scope || document;
    Array.prototype.forEach.call(
      root.querySelectorAll(".cardp-thumb[data-src]:not([data-mounted])"),
      mountThumb
    );
  }

  // --- One style ---------------------------------------------------------------
  // Each card is a self-contained composition: we mount it as-is in a scaled
  // iframe, and play its timeline on a loop. It's the real card running, not a
  // capture — so what you see is what you'll get.
  // `custom` = { id, meta, version } when the page is one of MY styles: same cards
  // (the base style's), run through that style's overrides. `extras` carries the
  // editor panels of that page.
  function renderStyle(id, custom, extras) {
    setActiveNav("libraries");
    summaryStrip.hidden = true;
    extras = extras || {};
    var lookId = custom ? "my:" + custom.id : id;
    h('<div class="loading">Loading style&#8230;</div>');
    Promise.all([
      api("/api/style/" + encodeURIComponent(id)),
      getBrandKit(),
      (FIXTURE || custom) ? Promise.resolve(null) : api("/api/look-audit/" + encodeURIComponent(id)).catch(function () { return null; })
    ]).then(function (res) {
      var st = res[0], kit = res[1], audit = res[2];
      var brandOn = !!kit && brandPreviewOn();
      // grouped by intent, and each group collapses: a style can have 130
      // cards, unfolding everything at once makes searching impossible
      var groups = {};
      st.cards.forEach(function (c) {
        var k = c.purpose || "other";
        (groups[k] = groups[k] || []).push(c);
      });
      var keys = Object.keys(groups).sort(function (a, b) {
        var ia = PURPOSE_ORDER.indexOf(a), ib = PURPOSE_ORDER.indexOf(b);
        if (ia === -1) ia = 99; if (ib === -1) ib = 99;
        return ia - ib || a.localeCompare(b);
      });

      function cardHTML(c) {
        var src = cardSrc(c.path, lookId, custom ? custom.version : null, brandOn);
        // A variant is a generated spin on a base card. They're half the
        // library and look alike by construction: you can set them aside
        // visually without deleting anything.
        var isVar = c.path.indexOf("/variants/") !== -1;
        // A vertical card (9:16 reels) gets a vertical thumbnail — otherwise
        // the 320x180 thumbnail crops it instead of scaling it down.
        var vert = c.w && c.h && c.h > c.w;
        var dims = ' data-cw="' + (c.w || 1920) + '" data-ch="' + (c.h || 1080) + '"';
        return '<div class="cardp' + (isVar ? " variant" : "") + (vert ? " vert" : "") + '">' +
          '<button type="button" class="cardp-thumb' + (vert ? " vert" : "") + '" data-src="' + src +
            '" data-card="' + src + '" data-cardtitle="' + esc(c.id) + '"' + dims + "></button>" +
          '<div class="cardp-meta">' +
            '<div class="cardp-id">' + esc(c.id) + "</div>" +
            (c.treatment ? '<div class="cardp-tr">' + esc(c.treatment) + "</div>" : "") +
            (c.slots.length ? '<div class="cardp-slots">' + esc(c.slots.join(" · ")) + "</div>" : "") +
            '<button type="button" class="rev-btn" data-card="' + src +
              '" data-cardtitle="' + esc(c.id) + '"' + dims + ">View large</button>" +
          "</div></div>";
      }

      // The first two groups open: you immediately see what the style looks
      // like, without drowning.
      var sections = keys.map(function (k, i) {
        var nVar = groups[k].filter(function (c) { return c.path.indexOf("/variants/") !== -1; }).length;
        var nBase = groups[k].length - nVar;
        var tierNote = nBase + " base" + (nVar ? " · " + nVar + " variants" : "");
        return '<details class="grp"' + (i < 2 ? " open" : "") + ">" +
          '<summary class="grp-head"><span class="grp-name">' + esc(PURPOSE_LABEL[k] || k) + "</span>" +
            '<span class="grp-count tnum">' + groups[k].length + "</span>" +
            '<span class="grp-note">' + esc(tierNote) + "</span></summary>" +
          '<div class="cardp-grid">' + groups[k].map(cardHTML).join("") + "</div>" +
        "</details>";
      }).join("");

      var coverage = "";
      if (brandOn && audit && audit.hasMap) {
        coverage = '<div class="view-sub" style="margin-top:6px">Brand coverage: ' + (audit.total - audit.offBrand) + " of " + audit.total +
          " cards recolor fully" + (audit.offBrand ? "; " + audit.offBrand + " keep a few fixed colors (system dots, alerts, syntax…)" : "") + ".</div>";
      } else if (brandOn && audit && !audit.hasMap) {
        coverage = '<div class="view-sub" style="margin-top:6px">This style has no brand map yet: it keeps its own palette.</div>';
      }
      h('<a class="back-link" href="#/libraries">&#8592; Libraries</a>' +
        (extras.banner || "") +
        '<div class="view-head"><div><div class="view-title">' + esc(custom ? custom.meta.name : st.name) + "</div>" +
        '<div class="view-sub">' + (custom ? "My style, based on " + esc(st.name) + ". " : "") + esc(st.summary || "") + "</div>" + coverage + "</div>" +
        '<div class="head-actions">' +
          brandSwitchHTML(kit, brandOn) +
          (custom ? "" : '<button type="button" class="rev-btn" id="st-fork">Duplicate as my style</button>' +
            '<button type="button" class="rev-btn" id="st-default">Set as default</button>') +
          '<button type="button" class="rev-btn" id="grp-vars" aria-pressed="false">Hide variants</button>' +
          '<button type="button" class="rev-btn" id="grp-all">Open all</button>' +
          '<span class="hint tnum">' + esc(st.cardCount) + " cards</span>" +
          (st.missing ? '<span class="hint" style="color:var(--err)">' + esc(st.missing) + " missing</span>" : "") +
        "</div></div>" +
        (extras.editor || "") +
        '<div class="swatches big">' + swatches(st.palette) + "</div>" +
        sections);

      wireBrandSwitch(function () { renderStyle(id, custom, extras); });
      if (extras.wireEditor) extras.wireEditor();
      var forkBtn = document.getElementById("st-fork");
      if (forkBtn) forkBtn.onclick = function () {
        forkBtn.disabled = true;
        postJSON("/api/my-styles", { from: id, name: "My " + st.name }).then(function (r) {
          toast("Created “" + r.style.name + "”");
          location.hash = "#/my-style/" + encodeURIComponent(r.style.id);
        }).catch(function (e) { toast("Failed: " + (e.message || "")); forkBtn.disabled = false; });
      };
      var defBtn = document.getElementById("st-default");
      if (defBtn) defBtn.onclick = function () {
        postJSON("/api/brand-kit", { defaultStyleId: id }).then(function () {
          brandKitCache = null; toast(st.name + " is now your default style");
        }).catch(function (e) { toast("Failed: " + (e.message || "")); });
      };

      // on arrival: only the open groups. The others wait to be unfolded —
      // that's the whole point of having them collapsed.
      Array.prototype.forEach.call(document.querySelectorAll("details.grp[open]"), mountPreviews);

      Array.prototype.forEach.call(document.querySelectorAll("details.grp"), function (d) {
        d.addEventListener("toggle", function () { if (d.open) mountPreviews(d); });
      });
      // Hide variants: it's a display filter, it touches nothing on disk. The
      // group counters follow.
      var varBtn = document.getElementById("grp-vars");
      if (varBtn) {
        varBtn.addEventListener("click", function () {
          var hidden = document.body.classList.toggle("hide-variants");
          varBtn.setAttribute("aria-pressed", hidden ? "true" : "false");
          varBtn.textContent = hidden ? "Show variants" : "Hide variants";
          Array.prototype.forEach.call(document.querySelectorAll("details.grp"), function (d) {
            var shown = d.querySelectorAll(hidden ? ".cardp:not(.variant)" : ".cardp").length;
            d.querySelector(".grp-count").textContent = shown;
            d.hidden = shown === 0;
          });
        });
      }

      var allBtn = document.getElementById("grp-all");
      if (allBtn) {
        allBtn.addEventListener("click", function () {
          var ds = document.querySelectorAll("details.grp");
          var openAll = allBtn.textContent === "Open all";
          Array.prototype.forEach.call(ds, function (d) { d.open = openAll; });
          allBtn.textContent = openAll ? "Close all" : "Open all";
          if (openAll) mountPreviews();   // everything is unfolded: mount it all
        });
      }
    }).catch(function (e) {
      h('<a class="back-link" href="#/libraries">&#8592; Libraries</a>' +
        '<div class="error-box">Style not found: <code>' + esc(id) + "</code><br>" + esc(e.message || "") + "</div>");
    });
  }

  // =====================================================================
  // Looks: style x Brand Kit x format
  //
  // A project's look is pinned in its meta.json (and frozen in look.css).
  // Library previews run the real cards through the server with the Brand
  // Kit applied (?style=&brand=1), so what you see is what the project gets.
  // =====================================================================
  var brandKitCache = null;
  function getBrandKit() {
    if (FIXTURE) return Promise.resolve(null);
    if (!brandKitCache) {
      brandKitCache = api("/api/brand-kit").then(function (k) { return k && k.colors ? k : null; })
        .catch(function () { return null; });
    }
    return brandKitCache;
  }
  function brandPreviewOn() {
    try { var v = localStorage.getItem("fs.brandPreview"); return v === null ? true : v === "1"; } catch (e) { return true; }
  }
  function setBrandPreview(on) {
    try { localStorage.setItem("fs.brandPreview", on ? "1" : "0"); } catch (e) { /* private mode */ }
  }
  // lookId: a base style id ("maison") or "my:<id>"; version only for "my:".
  function cardSrc(wsPath, lookId, version, brandOn) {
    var src = "/workspace/" + wsPath.split("/").map(encodeURIComponent).join("/");
    var isMine = lookId.indexOf("my:") === 0;
    if (!isMine && !brandOn) return src;           // untouched original card
    return src + "?style=" + encodeURIComponent(lookId) + (brandOn ? "&brand=1" : "") +
      (isMine && version ? "&v=" + version : "");
  }
  // The most telling card of a style: full-frame, landscape, not a variant.
  var LOOK_PREFER = ["thesis", "section", "stat", "quote", "overview"];
  function pickLookCard(cards) {
    var ok = (cards || []).filter(function (c) {
      return c.exists !== false && c.path.indexOf("/variants/") === -1 && (!c.w || !c.h || c.w >= c.h);
    });
    for (var i = 0; i < LOOK_PREFER.length; i++) {
      var hit = ok.filter(function (c) { return c.purpose === LOOK_PREFER[i]; })[0];
      if (hit) return hit;
    }
    return ok[0] || null;
  }
  function brandSwitchHTML(kit, on) {
    if (!kit) {
      return '<span class="brand-sw none">No Brand Kit yet &#183; <a class="link" href="/onboarding.html">set it up</a></span>';
    }
    return '<span class="brand-sw" role="group" aria-label="Preview palette">' +
      '<button type="button" data-brand="1" class="' + (on ? "on" : "") + '">Your brand</button>' +
      '<button type="button" data-brand="0" class="' + (on ? "" : "on") + '">Original</button></span>';
  }
  function wireBrandSwitch(redraw) {
    Array.prototype.forEach.call(document.querySelectorAll(".brand-sw button"), function (b) {
      b.onclick = function () { setBrandPreview(b.getAttribute("data-brand") === "1"); redraw(); };
    });
  }
  function fmtDate(iso) {
    var d = new Date(iso);
    return isNaN(d) ? "" : d.toLocaleDateString(undefined, { day: "numeric", month: "short" }) + " " +
      d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
  }

  // --- One of my styles ---------------------------------------------------
  function renderMyStyle(id, viewVersion) {
    setActiveNav("libraries");
    summaryStrip.hidden = true;
    h('<div class="loading">Loading style&#8230;</div>');
    var q = viewVersion ? "?v=" + viewVersion : "";
    Promise.all([api("/api/my-styles/" + encodeURIComponent(id) + q), getBrandKit()]).then(function (res) {
      var my = res[0], kit = res[1], meta = my.style;
      var viewing = my.viewing;
      var vars = {};
      Object.keys(my.vars || {}).forEach(function (k) { vars[k] = my.vars[k]; });

      function colorRow(c) {
        var role = c.brandRole
          ? '<span class="tk-role" title="When Brand is on, your Brand Kit’s ' + esc(c.brandRole) + ' replaces this token">Brand &#183; ' + esc(c.brandRole) + "</span>" : "";
        return '<div class="tk" data-var="' + esc(c.var) + '" data-base="' + esc(c.baseValue) + '">' +
          '<input type="color" value="' + esc(c.value) + '">' +
          '<div class="tk-name">' + esc(c.var.replace(/^--/, "")) + role + "</div>" +
          '<input type="text" class="tk-hex" value="' + esc(c.value) + '" maxlength="7" spellcheck="false">' +
          '<button type="button" class="tk-reset" title="Back to ' + esc(c.baseValue) + '"' + (c.value.toLowerCase() === c.baseValue.toLowerCase() ? " hidden" : "") + '>&#8630;</button></div>';
      }
      function fontRow(f) {
        var role = f.brandRole ? '<span class="tk-role" title="Replaced by your Brand Kit font when Brand is on">Brand &#183; ' + esc(f.brandRole) + "</span>" : "";
        return '<div class="tk font" data-var="' + esc(f.var) + '" data-base="' + esc(f.baseValue) + '">' +
          '<div class="tk-name">' + esc(f.var.replace(/^--/, "")) + role + "</div>" +
          '<input type="text" class="tk-font" value="' + esc(f.value) + '" spellcheck="false">' +
          '<button type="button" class="tk-reset"' + (f.value === f.baseValue ? " hidden" : "") + ' title="Back to original">&#8630;</button></div>';
      }
      var versions = meta.versions.slice().reverse().map(function (v) {
        var isCur = v.v === meta.current, isView = v.v === viewing;
        return '<div class="ver' + (isView ? " viewing" : "") + '"><span class="ver-n tnum">v' + v.v + "</span>" +
          '<span class="ver-note">' + esc(v.note || "") + "</span>" +
          '<span class="hint tnum">' + esc(fmtDate(v.createdAt)) + "</span>" +
          (isCur ? '<span class="style-status ready">current</span>' : '<button type="button" class="rev-btn" data-use="' + v.v + '">Make current</button>') +
          (isView ? "" : '<a class="rev-btn" href="#/my-style/' + encodeURIComponent(id) + "/v/" + v.v + '">View</a>') + "</div>";
      }).join("");

      var banner = viewing !== meta.current
        ? '<div class="lib-banner">Viewing v' + viewing + " — the current version is v" + meta.current +
          '. <a class="link" href="#/my-style/' + encodeURIComponent(id) + '">Back to current</a></div>' : "";

      // Cards are the base style's, run through the look (overrides of THIS version).
      renderStyle(meta.extends, { id: id, meta: meta, version: viewing }, {
        banner: banner,
        editor:
          '<div class="panel" id="my-editor"><div class="panel-head"><h2>Edit this style</h2>' +
          '<span class="hint">based on ' + esc(meta.extends) + " &#183; v" + viewing + "</span></div>" +
          '<div class="look-edit"><div class="look-edit-col"><h3>Colors</h3>' + my.colors.map(colorRow).join("") + "</div>" +
          '<div class="look-edit-col"><h3>Fonts</h3>' + my.fonts.map(fontRow).join("") +
          '<div class="hint" style="margin-top:10px">Tokens tagged <b>Brand</b> follow your Brand Kit when a project applies it; edit them to define this style’s own look without the brand.</div></div></div>' +
          '<div class="look-save"><input type="text" id="ver-note" placeholder="What changed? (optional)" maxlength="120">' +
          '<button type="button" class="btn btn-primary btn-sm" id="ver-save" disabled>Save as v' + (Math.max.apply(null, meta.versions.map(function (x) { return x.v; })) + 1) + "</button></div></div>" +
          '<div class="panel"><div class="panel-head"><h2>Versions</h2><span class="hint">projects pin a version: saving a new one never changes a delivered video</span></div>' +
          '<div class="ver-list">' + versions + "</div></div>",
        wireEditor: function () {
          var saveBtn = document.getElementById("ver-save");
          function dirty() { saveBtn.disabled = false; }
          function setVar(row, val) {
            var name = row.getAttribute("data-var"), base = row.getAttribute("data-base");
            if (val === base) delete vars[name]; else vars[name] = val;
            row.querySelector(".tk-reset").hidden = val === base;
            dirty();
          }
          Array.prototype.forEach.call(document.querySelectorAll("#my-editor .tk"), function (row) {
            var base = row.getAttribute("data-base");
            var color = row.querySelector('input[type="color"]'), hex = row.querySelector(".tk-hex"), font = row.querySelector(".tk-font");
            if (color) {
              color.oninput = function () { hex.value = color.value.toUpperCase(); setVar(row, hex.value); };
              hex.oninput = function () {
                var v = hex.value.trim(); if (v && v[0] !== "#") v = "#" + v;
                if (/^#[0-9a-fA-F]{6}$/.test(v)) { color.value = v; setVar(row, v.toUpperCase()); }
              };
            }
            if (font) font.oninput = function () { if (font.value.trim()) setVar(row, font.value.trim()); };
            row.querySelector(".tk-reset").onclick = function () {
              if (color) { color.value = base; hex.value = base; }
              if (font) font.value = base;
              setVar(row, base);
            };
          });
          saveBtn.onclick = function () {
            saveBtn.disabled = true;
            postJSON("/api/my-styles/" + encodeURIComponent(id) + "/versions", {
              vars: vars, note: document.getElementById("ver-note").value
            }).then(function (r) { toast("Saved as v" + r.version); location.hash = "#/my-style/" + encodeURIComponent(id); renderMyStyle(id); })
              .catch(function (e) { toast("Save failed: " + (e.message || "")); saveBtn.disabled = false; });
          };
          Array.prototype.forEach.call(document.querySelectorAll("[data-use]"), function (b) {
            b.onclick = function () {
              postJSON("/api/my-styles/" + encodeURIComponent(id) + "/current", { v: Number(b.getAttribute("data-use")) })
                .then(function () { toast("v" + b.getAttribute("data-use") + " is now current"); renderMyStyle(id); })
                .catch(function (e) { toast("Failed: " + (e.message || "")); });
            };
          });
        }
      });
    }).catch(function (e) {
      h('<a class="back-link" href="#/libraries">&#8592; Libraries</a>' +
        '<div class="error-box">Style not found: <code>' + esc(id) + "</code><br>" + esc(e.message || "") + "</div>");
    });
  }

  // --- The look of a project: panel + picker ------------------------------
  function lookPanelHTML() {
    return '<div class="panel" id="look-panel"><div class="panel-head"><h2>Look</h2>' +
      '<span class="hint">which style, which brand, which format this video is built on</span></div>' +
      '<div class="look-body" id="look-body"><div class="loading">Loading&#8230;</div></div></div>';
  }

  function wireLook(slug) {
    if (FIXTURE) { var fb = document.getElementById("look-body"); if (fb) fb.innerHTML = '<div class="empty">Not available in fixture mode.</div>'; return; }
    Promise.all([
      api("/api/look/" + encodeURIComponent(slug)),
      api("/api/libraries"), api("/api/my-styles"), getBrandKit()
    ]).then(function (r) {
      drawLook(slug, { st: r[0], lib: r[1], mine: (r[2].styles || []), kit: r[3] });
    }).catch(function (e) {
      var b = document.getElementById("look-body");
      if (b) b.innerHTML = '<div class="empty">Look unavailable: ' + esc(e.message || "") + "</div>";
    });
  }

  function styleName(ctx, id) {
    if (id && id.indexOf("my:") === 0) {
      var m = ctx.mine.filter(function (s) { return "my:" + s.id === id; })[0];
      return m ? m.name : id.slice(3);
    }
    var s = (ctx.lib.styles || []).filter(function (x) { return x.id === id; })[0];
    return s ? s.name : id;
  }
  function formatName(ctx, id) {
    var f = (ctx.lib.formats || []).filter(function (x) { return x.id === id; })[0];
    return f ? f.number + " · " + f.name : (id || "—");
  }

  function drawLook(slug, ctx) {
    var body = document.getElementById("look-body");
    if (!body) return;
    var st = ctx.st, cur = st.look;
    var baseOf = function (id) { return id.indexOf("my:") === 0 ? ((ctx.mine.filter(function (s) { return "my:" + s.id === id; })[0] || {}).extends) : id; };

    if (!cur) {
      var inf = st.inferred;
      body.innerHTML = '<div class="look-empty">' +
        "<p><b>No look is pinned on this project.</b> " +
        (inf ? "Its scaffold was built on <b>" + esc(styleName(ctx, inf.style)) + "</b>" + (inf.format ? " (" + esc(formatName(ctx, inf.format)) + ")" : "") +
          ", but nothing records it: a later change to the style or your Brand Kit could alter this video without notice."
          : "Nothing says which style this video is built on.") + "</p>" +
        '<div class="look-actions">' +
          (inf ? '<button type="button" class="btn btn-primary btn-sm" id="look-pin">Pin ' + esc(styleName(ctx, inf.style)) + (ctx.kit ? " + my brand" : "") + "</button>" : "") +
          '<button type="button" class="btn btn-sm" id="look-change">Choose a look&#8230;</button></div></div>';
      var pin = document.getElementById("look-pin");
      if (pin) pin.onclick = function () {
        pin.disabled = true;
        postJSON("/api/look/" + encodeURIComponent(slug), { style: inf.style, format: inf.format, brand: !!ctx.kit })
          .then(function () { toast("Look pinned"); wireLook(slug); }).catch(function (e) { toast("Failed: " + (e.message || "")); pin.disabled = false; });
      };
      document.getElementById("look-change").onclick = function () { openLookPicker(slug, ctx, inf); };
      return;
    }

    var stale = [];
    if (st.stale && st.stale.brand) stale.push("Your Brand Kit changed since this look was applied.");
    if (st.stale && st.stale.style) stale.push("This custom style has a newer version.");
    var lookId = cur.style, ver = cur.styleVersion;
    body.innerHTML = '<div class="look-grid">' +
      '<div class="cardp-thumb" id="look-thumb"></div>' +
      '<div class="look-info">' +
        '<div class="look-row"><span class="k">Style</span><span class="v"><a class="link" href="' +
          (lookId.indexOf("my:") === 0 ? "#/my-style/" + encodeURIComponent(lookId.slice(3)) : "#/style/" + encodeURIComponent(lookId)) + '">' +
          esc(styleName(ctx, lookId)) + "</a>" + (ver ? ' <span class="hint tnum">v' + ver + "</span>" : "") + "</span></div>" +
        '<div class="look-row"><span class="k">Brand Kit</span><span class="v">' +
          (cur.brand ? '<span class="style-status ready">applied</span>' : '<span class="style-status">off — original palette</span>') + "</span></div>" +
        '<div class="look-row"><span class="k">Format</span><span class="v">' + esc(formatName(ctx, cur.format)) + "</span></div>" +
        '<div class="look-row"><span class="k">Applied</span><span class="v hint tnum">' + esc(fmtDate(cur.appliedAt)) + " &#183; <span class=\"file\">look.css</span></span></div>" +
        stale.map(function (s) { return '<div class="look-stale">' + esc(s) + "</div>"; }).join("") +
        '<div class="look-actions">' +
          (stale.length ? '<button type="button" class="btn btn-primary btn-sm" id="look-reapply">Re-apply</button>' : "") +
          '<button type="button" class="btn btn-sm" id="look-change">Change look&#8230;</button></div>' +
      "</div></div>";

    var thumb = document.getElementById("look-thumb");
    api("/api/style/" + encodeURIComponent(baseOf(lookId) || lookId)).then(function (sd) {
      var card = pickLookCard(sd.cards);
      if (!card) return;
      thumb.setAttribute("data-src", cardSrc(card.path, lookId, ver, cur.brand));
      mountThumb(thumb);
    }).catch(function () { /* no preview */ });

    var re = document.getElementById("look-reapply");
    if (re) re.onclick = function () {
      re.disabled = true;
      postJSON("/api/look/" + encodeURIComponent(slug), { style: lookId, format: cur.format, brand: cur.brand })
        .then(function () { toast("Look re-applied"); wireLook(slug); }).catch(function (e) { toast("Failed: " + (e.message || "")); re.disabled = false; });
    };
    document.getElementById("look-change").onclick = function () { openLookPicker(slug, ctx, cur); };
  }

  function openLookPicker(slug, ctx, current) {
    var all = [];
    ctx.mine.forEach(function (m) { all.push({ id: "my:" + m.id, name: m.name, base: m.extends, sub: "my style · v" + m.current, version: m.current }); });
    (ctx.lib.styles || []).forEach(function (s) { all.push({ id: s.id, name: s.name, base: s.id, sub: s.cardCount + " cards" }); });
    var fmts = ctx.lib.formats || [];
    var sel = { style: current && current.style ? current.style : (ctx.st.defaultStyle || all[all.length - 1].id),
                format: current && current.format ? current.format : (fmts[0] ? fmts[0].id : null),
                brand: current && typeof current.brand === "boolean" ? current.brand : !!ctx.kit };
    var back = document.createElement("div");
    back.className = "player-back";
    back.innerHTML = '<div class="player-box look-pick" role="dialog" aria-label="Choose a look">' +
      '<div class="player-head"><div class="player-title">Choose a look</div><div class="player-acts">' +
        '<button type="button" class="rev-btn" data-close="1">Cancel</button></div></div>' +
      '<div class="lp-body">' +
        '<h3>Format</h3><div class="lp-fmts">' + (fmts.length ? fmts.map(function (f) {
          return '<button type="button" class="lp-chip" data-fmt="' + esc(f.id) + '">' + esc(f.number + " · " + f.name) + "</button>";
        }).join("") : '<span class="hint">No formats found.</span>') + "</div>" +
        '<h3>Style</h3><div class="lp-styles">' + all.map(function (s) {
          return '<button type="button" class="lp-style" data-style="' + esc(s.id) + '"><div class="cardp-thumb lp-thumb" data-s="' + esc(s.id) + '"></div>' +
            '<div class="lp-name">' + esc(s.name) + '</div><div class="hint">' + esc(s.sub) + "</div></button>";
        }).join("") + "</div>" +
        '<label class="lp-brand"><input type="checkbox" id="lp-brand"' + (sel.brand ? " checked" : "") + (ctx.kit ? "" : " disabled") + "> Apply my Brand Kit" +
          (ctx.kit ? "" : ' <span class="hint">(none yet — <a class="link" href="/onboarding.html">set it up</a>)</span>') + "</label>" +
      "</div>" +
      '<div class="lp-foot"><button type="button" class="btn btn-primary" id="lp-apply">Apply to this project</button></div></div>';
    document.body.appendChild(back);
    function close() { back.remove(); document.removeEventListener("keydown", onKey); }
    function onKey(e) { if (e.key === "Escape") close(); }
    document.addEventListener("keydown", onKey);
    back.addEventListener("click", function (e) { if (e.target === back || e.target.getAttribute("data-close")) close(); });

    function mark() {
      Array.prototype.forEach.call(back.querySelectorAll(".lp-style"), function (b) { b.classList.toggle("on", b.getAttribute("data-style") === sel.style); });
      Array.prototype.forEach.call(back.querySelectorAll("[data-fmt]"), function (b) { b.classList.toggle("on", b.getAttribute("data-fmt") === sel.format); });
    }
    mark();
    Array.prototype.forEach.call(back.querySelectorAll(".lp-style"), function (b) { b.onclick = function () { sel.style = b.getAttribute("data-style"); mark(); }; });
    Array.prototype.forEach.call(back.querySelectorAll("[data-fmt]"), function (b) { b.onclick = function () { sel.format = b.getAttribute("data-fmt"); mark(); }; });
    var brandBox = back.querySelector("#lp-brand");
    function brandOn() { return !!(ctx.kit && brandBox.checked); }
    function mountAll() {
      all.forEach(function (s) {
        var th = back.querySelector('.lp-thumb[data-s="' + s.id.replace(/"/g, "") + '"]');
        if (!th) return;
        api("/api/style/" + encodeURIComponent(s.base)).then(function (sd) {
          var card = pickLookCard(sd.cards);
          if (!card) return;
          th.innerHTML = ""; delete th.dataset.mounted; th.classList.remove("live");
          th.setAttribute("data-src", cardSrc(card.path, s.id, s.version, brandOn()));
          mountThumb(th);
          var fr = th.querySelector("iframe");   // 1920-wide card, scaled to this thumbnail's width
          if (fr) fr.style.transform = "scale(" + (th.clientWidth / 1920) + ")";
        }).catch(function () { /* no preview */ });
      });
    }
    brandBox.onchange = mountAll;
    mountAll();

    back.querySelector("#lp-apply").onclick = function () {
      var btn = this; btn.disabled = true;
      postJSON("/api/look/" + encodeURIComponent(slug), { style: sel.style, format: sel.format, brand: brandOn() })
        .then(function () { close(); toast("Look applied"); wireLook(slug); })
        .catch(function (e) { toast("Failed: " + (e.message || "")); btn.disabled = false; });
    };
  }

  // --- Card large ------------------------------------------------------------
  // Opening a card replays it FROM THE START: you come to watch the animation,
  // not to drop into the middle. The thumbnail, meanwhile, loops in the
  // background — the two are independent, each with its own iframe.
  var cardEl = null;
  function closeCard() {
    if (!cardEl) return;
    cardEl.remove();
    cardEl = null;
    document.removeEventListener("keydown", onCardKey);
  }
  function onCardKey(e) { if (e.key === "Escape") closeCard(); }

  // plays an iframe's timeline from zero, on a loop
  function driveFrom0(frame, loop) {
    var w = frame.contentWindow, tries = 0;
    (function go() {
      var t = w && w.__timelines, keys = t ? Object.keys(t) : [];
      if (!keys.length) { if (tries++ < 150) setTimeout(go, 80); return; }
      keys.forEach(function (k) {
        var tl = t[k];
        tl.eventCallback("onComplete", loop
          ? function () { setTimeout(function () { tl.restart(); }, 1100); }
          : null);
        tl.pause(0);
        tl.play(0);
      });
    })();
  }

  function openCard(src, title, cw, ch) {
    closeCard();
    // The card (16:9 or 9:16) scaled to fit the window.
    cw = cw || 1920; ch = ch || 1080;
    var scale = Math.min(
      Math.min(1400, window.innerWidth - 96) / cw,
      (window.innerHeight - 190) / ch
    );
    var w = Math.round(cw * scale);
    var hh = Math.round(ch * scale);

    cardEl = document.createElement("div");
    cardEl.className = "player-back";
    cardEl.innerHTML =
      '<div class="player-box card-box" role="dialog" aria-label="Card preview">' +
        '<div class="player-head"><div class="player-title">' + esc(title || "") + "</div>" +
          '<div class="player-acts">' +
            '<button type="button" class="rev-btn" data-replay="1">Replay</button>' +
            '<a class="rev-btn" href="' + src + '" target="_blank">Tab</a>' +
            '<button type="button" class="rev-btn" data-close="1">Close</button>' +
          "</div></div>" +
        '<div class="card-stage" style="width:' + w + "px;height:" + hh + 'px">' +
          '<iframe scrolling="no" title="card" style="width:' + cw + "px;height:" + ch +
            "px;transform:scale(" + scale + ')"></iframe>' +
        "</div>" +
      "</div>";

    cardEl.addEventListener("click", function (e) {
      if (e.target === cardEl || e.target.getAttribute("data-close")) { closeCard(); return; }
      if (e.target.getAttribute("data-replay")) {
        var fr = cardEl.querySelector("iframe");
        if (fr) driveFrom0(fr, true);
      }
    });
    document.body.appendChild(cardEl);
    document.addEventListener("keydown", onCardKey);

    var f = cardEl.querySelector("iframe");
    f.addEventListener("load", function () { driveFrom0(f, true); });
    f.src = src;
  }

  // --- Player ---------------------------------------------------------------
  // A lightbox to watch a render without leaving the hub. The file is served
  // by /workspace/ (with Range), so the progress bar responds and you can
  // scrub the video.
  var playerEl = null;
  function closePlayer() {
    if (!playerEl) return;
    var v = playerEl.querySelector("video");
    if (v) { v.pause(); v.removeAttribute("src"); v.load(); }
    playerEl.remove();
    playerEl = null;
    document.removeEventListener("keydown", onPlayerKey);
  }
  function onPlayerKey(e) { if (e.key === "Escape") closePlayer(); }

  function openPlayer(wsPath, title) {
    closePlayer();
    var src = "/workspace/" + wsPath.split("/").map(encodeURIComponent).join("/");
    playerEl = document.createElement("div");
    playerEl.className = "player-back";
    playerEl.innerHTML =
      '<div class="player-box" role="dialog" aria-label="Player">' +
        '<div class="player-head"><div class="player-title">' + esc(title || wsPath) + "</div>" +
          '<div class="player-acts">' +
            '<a class="rev-btn" href="' + src + '" target="_blank">Tab</a>' +
            '<button type="button" class="rev-btn" data-close="1">Close</button>' +
          "</div></div>" +
        '<video controls autoplay playsinline preload="metadata" src="' + src + '"></video>' +
      "</div>";
    // close on click outside the box, or on Close
    playerEl.addEventListener("click", function (e) {
      if (e.target === playerEl || e.target.getAttribute("data-close")) closePlayer();
    });
    document.body.appendChild(playerEl);
    document.addEventListener("keydown", onPlayerKey);
  }

  // --- Review -------------------------------------------------------------
  // The list of projects that have a review interface and a render to comment
  // on. By default we offer the most recent master: it's the one you watch to
  // sign off, since it carries the publication audio level.
  function renderReview() {
    setActiveNav("mission");
    summaryStrip.hidden = true;
    h('<div class="loading">Loading reviews&#8230;</div>');
    api("/api/reviews").then(function (data) {
      var list = data.projects || [];
      if (!list.length) {
        h('<div class="view-head"><div><div class="view-title">Review</div>' +
          '<div class="view-sub">Nothing to review right now.</div></div></div>' +
          '<div class="panel"><div class="empty">No project has a render yet. ' +
          'Render a composition, then come back here.</div></div>');
        return;
      }
      var cards = list.map(function (p) {
        var latest = p.latest;
        var when = latest ? relTime(latest.mtime) : "";
        var size = latest ? (latest.bytes / 1048576).toFixed(1) + " MB" : "";
        var badge = latest
          ? '<span class="style-status draft">frame-by-frame</span>'
          : '<span class="style-status unknown">no render</span>';
        return '<div class="rev-card" data-slug="' + esc(p.slug) + '">' +
          '<div class="rev-top"><div class="rev-name">' + esc(pretty(p.slug)) + "</div>" + badge + "</div>" +
          '<div class="rev-slug">' + esc(p.slug) + "</div>" +
          (latest
            ? '<div class="rev-meta tnum">' + esc(latest.name) + " &#183; " + esc(size) + " &#183; " + esc(when) + "</div>"
            : '<div class="rev-meta">no render</div>') +
          '<div class="rev-actions">' +
            (latest
              ? '<a class="rev-btn primary" href="#/review/' + encodeURIComponent(p.slug) + '">Open the review</a>'
              : "") +
            (latest
              ? '<button type="button" class="rev-btn" data-play="' + esc(latest.path) +
                '" data-title="' + esc(p.slug + " · " + latest.name) + '">Play the render</button>'
              : "") +
            '<a class="rev-btn" href="#/project/' + encodeURIComponent(p.slug) + '">The project</a>' +
          "</div>" +
          (p.renderCount > 1 ? '<div class="rev-count tnum">' + esc(p.renderCount) + " renders</div>" : "") +
          "</div>";
      }).join("");

      h('<div class="view-head"><div><div class="view-title">Review</div>' +
        '<div class="view-sub">Review a render and drop timestamped feedback. ' +
        'The render offered is the most recent master.</div></div></div>' +
        '<div class="rev-grid">' + cards + "</div>");
    }).catch(function (e) {
      h('<div class="error">Reviews unavailable: ' + esc(e.message) + "</div>");
    });
  }

  // A project's review, mounted full-frame. review.html is served from the
  // workspace (/workspace/...), not from public/: it lives in the project,
  // next to its MP4.
  function renderReviewOne(slug) {
    setActiveNav("mission");
    summaryStrip.hidden = true;
    // The review is generic and lives in the hub: one file for all projects,
    // no copy to maintain in each.
    // Cache-buster: review.html may have been cached by the browser before we
    // served the UI with no-cache. Without this, a fix to the review can stay
    // invisible for days inside an iframe.
    var src = "/review.html?project=" + encodeURIComponent(slug) + "&t=" + BUILD;
    // No title or subtitle above: the project is already written in the review
    // itself, and every line placed here is taken from the video's height. Only
    // the two links remain, placed OVER the frame.
    h('<div class="rev-full">' +
      '<div class="rev-float"><a class="rev-btn" href="#/project/' + encodeURIComponent(slug) + '">&#8592; The project</a>' +
      '<a class="rev-btn" href="' + src + '" target="_blank">Fullscreen</a></div>' +
      '<iframe src="' + src + '" title="Review"></iframe></div>');
    view.classList.add("review-page");
  }

  // The HyperFrames Studio, embedded. We don't rebuild an editor: the Studio
  // already has the track timeline with keyframes, the razor, snapping, the
  // audio mixer with waveforms, the inspector and the lint — and it writes to
  // source through a transactional API that snapshots before every write. The
  // hub brings what the Studio ignores: the projects, the deliverables, the
  // review and the pipeline.
  function renderEditor(slug) {
    setActiveNav("mission");
    summaryStrip.hidden = true;
    h('<div class="std-root">' +
        '<div class="std-boot"><div class="std-spin"></div>' +
          "<div>Opening the Studio for <b>" + esc(pretty(slug)) + "</b>…</div>" +
          '<div class="std-sub">First launch: one to three seconds.</div></div>' +
      "</div>");
    view.classList.add("review-page");

    postJSON("/api/studio/" + encodeURIComponent(slug), {}).then(function (r) {
      // A bar of our own, above, rather than a floating one: the Studio has its
      // own controls in the top-right corner (Capture, Inspector, Export), and
      // covering them would make it unusable.
      h('<div class="std-root">' +
          '<div class="std-bar">' +
            '<a class="rev-btn" href="#/project/' + encodeURIComponent(slug) + '">&#8592; The project</a>' +
            '<span class="std-name">' + esc(pretty(slug)) + "</span>" +
            '<span class="std-port tnum">' + esc(String(r.port)) + (r.reused ? " · already open" : "") + "</span>" +
            '<a class="rev-btn" href="#/review/' + encodeURIComponent(slug) + '">Review</a>' +
            '<a class="rev-btn" href="' + esc(r.url) + '" target="_blank" rel="noopener">Fullscreen</a>' +
            '<button type="button" class="rev-btn" id="std-stop">Close the Studio</button>' +
          "</div>" +
          '<iframe class="std-frame" src="' + esc(r.url) + '" title="HyperFrames Studio" ' +
            'allow="autoplay; fullscreen; clipboard-write"></iframe>' +
        "</div>");
      view.classList.add("review-page");
      var stop = document.getElementById("std-stop");
      if (stop) stop.onclick = function () {
        stop.disabled = true;
        fetch("/api/studio/" + encodeURIComponent(slug), { method: "DELETE" })
          .then(function () { location.hash = "#/project/" + encodeURIComponent(slug); });
      };
    }).catch(function (e) {
      h('<a class="back-link" href="#/project/' + encodeURIComponent(slug) + '">&#8592; The project</a>' +
        '<div class="error-box">The Studio did not start: ' + esc(e.message) + "<br><br>" +
        "From a terminal, in the project folder: <code>pnpm exec hyperframes preview</code>.</div>");
    });
  }

  function renderActivity() {
    setActiveNav("activity");
    summaryStrip.hidden = true;
    h('<div class="loading">Loading activity&#8230;</div>');
    api("/api/activity").then(function (a) {
      var commits = a.commits.length ? a.commits.map(function (c) {
        return '<div class="commit"><span class="hash tnum">' + esc(c.hash) + "</span>" +
          '<span class="subj">' + esc(c.subject) + "</span>" +
          '<span class="date tnum">' + esc(relTime(c.date)) + "</span></div>";
      }).join("") : '<div class="empty">No commits found.</div>';

      var files = a.recentFiles.length ? a.recentFiles.map(function (f) {
        return '<div class="rfile"><span class="rp">' + esc(f.path) + "</span>" +
          '<span class="rm tnum">' + esc(relTime(f.mtime)) + "</span></div>";
      }).join("") : '<div class="empty">No recent files.</div>';

      h(
        '<div class="view-head"><div><div class="view-title">Activity</div>' +
        '<div class="view-sub">Git state and recently touched project files.</div></div></div>' +
        '<div class="activity-topline">' +
          '<span class="branch-pill"><span class="brand-dot" style="box-shadow:none"></span>' + esc(a.branch) + "</span>" +
          '<span class="dirty-pill ' + (a.dirtyCount ? "" : "clean") + '">' +
            (a.dirtyCount ? esc(a.dirtyCount) + " uncommitted file" + (a.dirtyCount === 1 ? "" : "s") : "working tree clean") +
          "</span>" +
        "</div>" +
        '<div class="activity-cols">' +
          '<div class="panel"><div class="panel-head"><h2>Recent commits</h2><span class="hint">last ' + a.commits.length + "</span></div>" +
            '<div class="panel-body">' + commits + "</div></div>" +
          '<div class="panel"><div class="panel-head"><h2>Recently modified</h2><span class="hint">under video-projects/</span></div>' +
            '<div class="panel-body">' + files + "</div></div>" +
        "</div>"
      );
    }).catch(showError);
  }

  // =====================================================================
  // Router
  // =====================================================================
  function showError(e) {
    summaryStrip.hidden = true;
    h('<div class="error-box"><strong>Could not reach the Frame Studio server.</strong><br>' +
      esc(e && e.message ? e.message : "Unknown error") +
      '<br><br>Start it with <code>node editing-os/server.mjs</code>, or append ' +
      '<code>?fixture=1</code> to preview with sample data.</div>');
  }

  function setActiveNav(route) {
    Array.prototype.forEach.call(document.querySelectorAll(".nav-link"), function (l) {
      l.classList.toggle("active", l.getAttribute("data-route") === route);
    });
  }

  var studioMounted = false;
  function leaveStudio() {
    if (studioMounted && window.Studio) { window.Studio.unmount(); }
    studioMounted = false;
  }

  // A single delegate for everything playable, whatever the view: the project
  // page's render rows and the Review view's buttons.
  document.addEventListener("click", function (e) {
    var card = e.target.closest ? e.target.closest("[data-card]") : null;
    if (card) {
      e.preventDefault();
      openCard(card.getAttribute("data-card"), card.getAttribute("data-cardtitle"),
        parseInt(card.getAttribute("data-cw"), 10) || 1920,
        parseInt(card.getAttribute("data-ch"), 10) || 1080);
      return;
    }
    var el = e.target.closest ? e.target.closest("[data-play]") : null;
    if (!el) return;
    e.preventDefault();
    openPlayer(el.getAttribute("data-play"), el.getAttribute("data-title"));
  });

  function route() {
    var hash = location.hash || "#/";
    closePlayer();
    closeCard();
    if (hash !== "#/studio") leaveStudio();
    view.focus({ preventScroll: true });
    window.scrollTo(0, 0);
    if (hash.indexOf("#/project/") === 0) {
      renderDetail(decodeURIComponent(hash.slice("#/project/".length)));
    } else if (hash === "#/studio") {
      renderStudio();
    } else if (hash === "#/libraries") {
      renderLibraries();
    } else if (hash.indexOf("#/my-style/") === 0) {
      var ms = decodeURIComponent(hash.slice("#/my-style/".length)).split("/v/");
      renderMyStyle(ms[0], ms[1] ? Number(ms[1]) : null);
    } else if (hash.indexOf("#/style/") === 0) {
      renderStyle(decodeURIComponent(hash.slice("#/style/".length)));
    } else if (hash.indexOf("#/format/") === 0) {
      renderFormat(decodeURIComponent(hash.slice("#/format/".length)));
    } else if (hash === "#/review") {
      renderReview();
    } else if (hash.indexOf("#/review/") === 0) {
      renderReviewOne(decodeURIComponent(hash.slice("#/review/".length)));
    } else if (hash.indexOf("#/edit/") === 0) {
      renderEditor(decodeURIComponent(hash.slice("#/edit/".length)));
    } else if (hash === "#/activity") {
      renderActivity();
    } else {
      renderMission();
    }
    // keep fixture flag on internal nav links
    if (FIXTURE) patchFixtureLinks();
  }

  // Studio view: mounts the pixel-art canvas scene (studio.js owns its rAF loop).
  function renderStudio() {
    setActiveNav("studio");
    summaryStrip.hidden = true;
    h('<div class="view-head"><div><div class="view-title">The Studio</div>' +
      '<div class="view-sub">Your editing agents at work. Live from ' +
      (FIXTURE ? "fixture data" : "/api/agents") + ", polled every 8 seconds.</div></div></div>" +
      '<div id="studio-mount"></div>');
    var host = document.getElementById("studio-mount");
    if (window.Studio && host) {
      window.Studio.mount(host);
      studioMounted = true;
    } else if (host) {
      host.innerHTML = '<div class="empty"><h3>Studio unavailable</h3><div>studio.js did not load.</div></div>';
    }
  }

  // ---------- Topbar Studio dot: global 30s /api/agents poll ----------
  var studioDot = document.getElementById("studio-dot");
  function pollStudioDot() {
    if (FIXTURE) {
      // fixture: show the dot so the affordance is visible in preview
      if (studioDot) { studioDot.hidden = false; studioDot.title = "2 agents working"; }
      return;
    }
    // Forward a dev ?force override so screenshots/tests can drive the dot;
    // the real backend derives working state from disk and ignores it.
    var force = new URLSearchParams(location.search).get("force");
    var url = "/api/agents" + (force ? "?force=" + encodeURIComponent(force) : "");
    fetch(url, { headers: { accept: "application/json" } })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (st) {
        if (!studioDot) return;
        var working = st && Array.isArray(st.agents)
          ? st.agents.filter(function (a) { return a.status === "working"; }).length : 0;
        studioDot.hidden = working === 0;
        studioDot.title = working + (working === 1 ? " agent working" : " agents working");
      })
      .catch(function () { if (studioDot) studioDot.hidden = true; });
  }

  function patchFixtureLinks() {
    // hash links don't lose query string, but ensure flag banner is visible
    document.getElementById("fixture-flag").hidden = false;
  }

  // Refresh: POST rescan, drop cache, re-render current view
  refreshBtn.onclick = function () {
    refreshBtn.classList.add("loading");
    postRescan().then(function (r) {
      msState = null;
      document.getElementById("scan-status").textContent =
        FIXTURE ? "fixture snapshot" : "rescanned in " + (r.ms || 0) + " ms";
      route();
      toast(FIXTURE ? "Fixture data reloaded" : "Workspace rescanned");
    }).catch(function (e) {
      toast("Rescan failed: " + (e.message || ""));
    }).then(function () {
      refreshBtn.classList.remove("loading");
    });
  };

  window.addEventListener("hashchange", route);
  document.getElementById("scan-status").textContent = FIXTURE ? "fixture snapshot" : "editing workspace";
  if (FIXTURE) document.getElementById("fixture-flag").hidden = false;

  // First-run redirect: no Brand Kit yet -> the onboarding wizard, once.
  // Fixture mode never redirects (it's a standalone UI preview, no server).
  if (FIXTURE) {
    route();
  } else {
    api("/api/brand-kit").then(function (kit) {
      if (!kit || kit.onboarded === false) { window.location.href = "/onboarding.html"; return; }
      route();
    }).catch(function () { route(); });
  }

  // Global topbar dot poll (30s), the only app-wide agents poll.
  pollStudioDot();
  setInterval(pollStudioDot, 30000);
})();
