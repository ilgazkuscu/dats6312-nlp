(function () {
  "use strict";

  const PHI = (1 + Math.sqrt(5)) / 2;
  const STORE_KEY = "dats6312_coursera_v1";

  let siteData = null;
  let activePartFilter = "all";
  let searchQuery = "";
  let liveIssueCounts = {};
  let focusMode = false;
  let activeStageId = "m01";

  let progress = loadProgress();

  function loadProgress() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          doneConcepts: parsed.doneConcepts || {},
          passedQuizzes: parsed.passedQuizzes || {},
          solvedBugs: parsed.solvedBugs || {}
        };
      }
    } catch (_) {}
    return { doneConcepts: {}, passedQuizzes: {}, solvedBugs: {} };
  }

  function saveProgress() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(progress));
    } catch (_) {}
    updateMasteryBar();
    updateRoadmapStates();
  }

  function computeGRT() {
    const lead = document.querySelector(".sec-lead") || document.body;
    const w = Math.max(320, Math.min(720, lead.getBoundingClientRect().width || 720));
    const f = Math.max(16, Math.min(Math.sqrt(w) / PHI, 16.6));
    const lh = PHI - (1 / (2 * PHI)) * (1 - w / Math.pow(f * PHI, 2));
    document.documentElement.style.setProperty("--grt-prose-size", f.toFixed(2) + "px");
    document.documentElement.style.setProperty("--grt-prose-lh", lh.toFixed(2));
  }

  function esc(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderRichText(raw) {
    const text = String(raw || "");
    const parts = text.split(/(`[^`]+`|\$(?![0-9\s])[^$\n]{1,48}\$)/g);
    return parts
      .map(function (tok) {
        if (tok.startsWith("`") && tok.endsWith("`") && tok.length > 2) {
          return "<code>" + esc(tok.slice(1, -1)) + "</code>";
        }
        if (tok.startsWith("$") && tok.endsWith("$") && tok.length > 2 && !/^\$[0-9\s]/.test(tok)) {
          const tex = tok.slice(1, -1);
          if (window.katex) {
            try {
              return window.katex.renderToString(tex, { throwOnError: false, displayMode: false });
            } catch (_) {
              return "<code>" + esc(tex) + "</code>";
            }
          }
          return "<code>" + esc(tex) + "</code>";
        }
        return esc(tok);
      })
      .join("");
  }

  function renderDisplayMath(tex) {
    if (!tex) return "";
    if (window.katex) {
      try {
        return window.katex.renderToString(tex, { throwOnError: false, displayMode: true });
      } catch (_) {
        return "<code>" + esc(tex) + "</code>";
      }
    }
    return "<code>" + esc(tex) + "</code>";
  }

  function jafariUrl(relPath) {
    if (!relPath) return "https://github.com/amir-jafari/NLP";
    const encoded = relPath
      .split("/")
      .map(function (seg) { return encodeURIComponent(seg); })
      .join("/");
    return "https://github.com/amir-jafari/NLP/blob/master/" + encoded;
  }

  function issueCountFor(itemId) {
    const syncCount = (siteData && siteData.feedback_counts && siteData.feedback_counts[itemId]) || 0;
    const liveCount = liveIssueCounts[itemId] || 0;
    return Math.max(syncCount, liveCount);
  }

  function buildFeedbackButton(itemId, itemTitle, itemProv) {
    const c = issueCountFor(itemId);
    const badge = c > 0 ? " (" + c + ")" : "";
    return (
      '<button type="button" class="act-btn fb-trigger" ' +
      'data-item-id="' + esc(itemId) + '" ' +
      'data-item-title="' + esc(itemTitle) + '" ' +
      'data-item-prov="' + esc(itemProv) + '">' +
      "Feedback" + badge +
      "</button>"
    );
  }

  function createFeedbackDrawer(itemId, itemTitle, itemProv) {
    const repo = (siteData && siteData.course && siteData.course.feedback_repo) || "ilgazkuscu/dats6312-nlp";
    const div = document.createElement("div");
    div.className = "feedback-drawer";
    div.dataset.forItem = itemId;
    div.innerHTML =
      '<div class="fb-row">' +
        '<select class="fb-select" aria-label="Feedback category">' +
          '<option value="Fix">Equation or Intuition Fix</option>' +
          '<option value="Missing">Blackboard Slide / HW / Quiz Info</option>' +
          '<option value="Trap">Exam or Quiz Edge Trap</option>' +
          '<option value="Sim">Simulation Improvement</option>' +
        "</select>" +
        '<input type="text" class="fb-input" placeholder="Your name or handle (optional)" aria-label="Author" />' +
      "</div>" +
      '<textarea class="fb-textarea" placeholder="Write correction, missing HW/Quiz topic summary, or edge case (text only; never attach raw exam PDFs)." aria-label="Feedback note"></textarea>' +
      '<p class="fb-hint">Tagged with <code>[' + esc(itemId) + "]</code> so local sync pulls and updates this exact item.</p>" +
      '<div class="fb-actions">' +
        '<button type="button" class="act-btn primary fb-send">Post</button>' +
        '<button type="button" class="act-btn fb-copy">Copy</button>' +
        '<span class="fb-status" aria-live="polite"></span>' +
      "</div>";

    const catEl = div.querySelector(".fb-select");
    const nameEl = div.querySelector(".fb-input");
    const noteEl = div.querySelector(".fb-textarea");
    const statusEl = div.querySelector(".fb-status");

    function composePayload() {
      const cat = catEl.value;
      const author = nameEl.value.trim() || "Classmate";
      const bodyText = noteEl.value.trim();
      const title = "[" + itemId + "] " + cat + ": " + itemTitle;
      const body =
        "Item ID: `" + itemId + "`\n" +
        "Topic: " + itemTitle + "\n" +
        "Provenance: " + itemProv + "\n" +
        "Category: " + cat + "\n" +
        "From: " + author + "\n\n" +
        "Note:\n" + (bodyText || "(Describe correction or Blackboard update here)");
      return { title: title, body: body };
    }

    div.querySelector(".fb-send").addEventListener("click", function () {
      const p = composePayload();
      const url =
        "https://github.com/" +
        repo +
        "/issues/new?title=" +
        encodeURIComponent(p.title) +
        "&body=" +
        encodeURIComponent(p.body);
      window.open(url, "_blank", "noopener");
      statusEl.textContent = "GitHub Issue tab opened.";
    });

    div.querySelector(".fb-copy").addEventListener("click", function () {
      const p = composePayload();
      navigator.clipboard.writeText(p.title + "\n\n" + p.body).then(function () {
        statusEl.textContent = "Copied structured note.";
      });
    });

    return div;
  }

  function updateMasteryBar() {
    if (!siteData) return;
    let total = 0, done = 0, ex2Total = 0, ex2Done = 0;
    siteData.modules.forEach(function (m) {
      m.concepts.forEach(function (c) {
        total += 1;
        if (progress.doneConcepts[c.id]) done += 1;
        if (m.part === "part2") {
          ex2Total += 1;
          if (progress.doneConcepts[c.id]) ex2Done += 1;
        }
      });
    });
    const qPassed = Object.keys(progress.passedQuizzes).filter(function (k) { return progress.passedQuizzes[k]; }).length;
    const bSolved = Object.keys(progress.solvedBugs).filter(function (k) { return progress.solvedBugs[k]; }).length;
    const pct = total ? Math.round((done / total) * 100) : 0;

    const elAll = document.getElementById("m-overall");
    const elPct = document.getElementById("m-pct");
    const elEx2 = document.getElementById("m-exam2");
    const elQ = document.getElementById("m-quizzes");
    const elB = document.getElementById("m-bugs");
    const elFill = document.getElementById("m-bar-fill");
    if (elAll) elAll.textContent = done + " / " + total;
    if (elPct) elPct.textContent = pct + "%";
    if (elEx2) elEx2.textContent = ex2Done + " / " + ex2Total;
    if (elQ) elQ.textContent = qPassed + " / " + siteData.modules.length;
    if (elB) elB.textContent = bSolved + " / " + siteData.modules.length;
    if (elFill) elFill.style.width = pct + "%";
  }

  function updateRoadmapStates() {
    if (!siteData) return;
    siteData.modules.forEach(function (m) {
      const btn = document.querySelector('.road-item[data-mod="' + m.id + '"]');
      if (!btn) return;
      const allDone = m.concepts.every(function (c) { return !!progress.doneConcepts[c.id]; });
      btn.classList.toggle("stage-done", allDone);
      btn.classList.toggle("current", focusMode && activeStageId === m.id);
    });
  }

  function renderRoadmap() {
    const strip = document.getElementById("roadmap-strip");
    if (!strip || !siteData || !siteData.roadmap) return;
    strip.innerHTML = siteData.roadmap
      .map(function (r, idx) {
        const modId = "m" + String(idx + 1).padStart(2, "0");
        const tk = r.toolkit ? ' <span class="toolkit-inline">Toolkit</span>' : "";
        return (
          '<button type="button" class="road-item" data-mod="' + modId + '">' +
            '<span class="road-kicker">Stage ' + esc(r.stage) + tk + "</span>" +
            '<span class="road-title">' + esc(r.name) + "</span>" +
            '<span class="road-count">' + esc(r.count) + " cards</span>" +
          "</button>"
        );
      })
      .join("");

    strip.addEventListener("click", function (ev) {
      const btn = ev.target.closest(".road-item");
      if (!btn) return;
      activeStageId = btn.dataset.mod;
      if (activePartFilter !== "all") {
        activePartFilter = "all";
        document.querySelectorAll(".filter-btn").forEach(function (b) {
          b.classList.toggle("active", b.dataset.part === "all");
        });
      }
      if (focusMode) {
        renderConcepts();
        updateRoadmapStates();
        const modEl = document.getElementById("mod-" + activeStageId);
        if (modEl) modEl.scrollIntoView({ behavior: "smooth", block: "start" });
      } else {
        const target = document.getElementById("mod-" + activeStageId);
        if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
      }
    });
    updateRoadmapStates();
  }

  function buildCheckpointSection(mod) {
    const wrap = document.createElement("div");
    wrap.className = "checkpoint-grid";

    // Left: Dr. Jafari P1 Multi-Select Checkpoint Quiz
    const quizBox = document.createElement("div");
    quizBox.className = "quiz-block";
    const qs = mod.quiz || [];
    const passed = !!progress.passedQuizzes[mod.id];

    let qHtml =
      '<p class="cp-kicker">Stage ' + esc(mod.step_num) + ' Checkpoint · Zero Partial Credit</p>' +
      '<h4 class="cp-title">Multi-Select Exam Drill</h4>';
    qs.forEach(function (q, qi) {
      qHtml +=
        '<div class="quiz-q" data-qid="' + esc(q.id) + '">' +
          '<p class="quiz-prompt">' + (qi + 1) + ". " + esc(q.prompt) + "</p>" +
          q.options
            .map(function (opt, oi) {
              const letter = String.fromCharCode(65 + oi);
              return (
                '<label class="quiz-opt">' +
                  '<input type="checkbox" value="' + oi + '" />' +
                  "<span><strong>" + letter + ".</strong> " + esc(opt) + "</span>" +
                "</label>"
              );
            })
            .join("") +
          '<div class="quiz-fb" hidden></div>' +
        "</div>";
    });
    qHtml +=
      '<div class="quiz-bar">' +
        '<button type="button" class="act-btn primary quiz-grade-btn">Grade</button>' +
        '<span class="quiz-score">' + (passed ? "Passed (2/2)" : "Select exact set") + "</span>" +
      "</div>";
    quizBox.innerHTML = qHtml;

    quizBox.querySelector(".quiz-grade-btn").addEventListener("click", function () {
      let score = 0;
      const qEls = quizBox.querySelectorAll(".quiz-q");
      qs.forEach(function (q, qi) {
        const qEl = qEls[qi];
        const checked = Array.from(qEl.querySelectorAll("input:checked"))
          .map(function (inp) { return parseInt(inp.value, 10); })
          .sort(function (a, b) { return a - b; });
        const expected = q.correct.slice().sort(function (a, b) { return a - b; });
        const exact = checked.length === expected.length && checked.every(function (v, i) { return v === expected[i]; });
        if (exact) score += 1;
        const fb = qEl.querySelector(".quiz-fb");
        fb.hidden = false;
        fb.className = "quiz-fb " + (exact ? "ok" : "err");
        const letters = expected.map(function (i) { return String.fromCharCode(65 + i); }).join(", ");
        fb.textContent = (exact ? "Correct (" + letters + "). " : "Missed (exact set: " + letters + "). ") + q.explain;
      });
      const scoreEl = quizBox.querySelector(".quiz-score");
      const allRight = score === qs.length && qs.length > 0;
      scoreEl.textContent = (allRight ? "Passed " : "Score ") + score + "/" + qs.length;
      if (allRight) {
        progress.passedQuizzes[mod.id] = true;
        saveProgress();
      }
    });

    wrap.appendChild(quizBox);

    // Right: Click-the-Buggy-Line Code Lab
    if (mod.bug_lab) {
      const lab = mod.bug_lab;
      const bugBox = document.createElement("div");
      bugBox.className = "bug-lab";
      const solved = !!progress.solvedBugs[mod.id];
      const instr = lab.instruction || "Click the silent bug.";

      bugBox.innerHTML =
        '<p class="cp-kicker">Stage ' + esc(mod.step_num) + " Bug Lab · " + esc(instr) + "</p>" +
        '<h4 class="cp-title">' + esc(lab.title) + "</h4>" +
        '<div class="bug-code">' +
          lab.code_lines
            .map(function (line, li) {
              const cls = solved && li === lab.bug_line_idx ? "code-line-btn right-pick" : "code-line-btn";
              return (
                '<button type="button" class="' + cls + '" data-line="' + li + '">' +
                  '<span class="ln-num">' + (li + 1) + "</span>" +
                  "<span>" + esc(line) + "</span>" +
                "</button>"
              );
            })
            .join("") +
        "</div>" +
        '<div class="bug-status">' +
          (solved
            ? "<strong>Solved:</strong> " + esc(lab.fix_explanation) + '<code class="bug-fix-code">Fix: ' + esc(lab.fixed_line) + "</code>"
            : esc(instr)) +
        "</div>";

      const statusEl = bugBox.querySelector(".bug-status");
      bugBox.querySelectorAll(".code-line-btn").forEach(function (btn) {
        btn.addEventListener("click", function () {
          const picked = parseInt(btn.dataset.line, 10);
          bugBox.querySelectorAll(".code-line-btn").forEach(function (b) { b.classList.remove("wrong-pick", "right-pick"); });
          if (picked === lab.bug_line_idx) {
            btn.classList.add("right-pick");
            statusEl.innerHTML =
              "<strong>Solved (Line " + (picked + 1) + "):</strong> " +
              esc(lab.fix_explanation) +
              '<code class="bug-fix-code">Fix: ' + esc(lab.fixed_line) + "</code>";
            progress.solvedBugs[mod.id] = true;
            saveProgress();
          } else {
            btn.classList.add("wrong-pick");
            statusEl.innerHTML = "<strong>Not line " + (picked + 1) + ".</strong> Hint: " + esc(lab.hint);
          }
        });
      });
      wrap.appendChild(bugBox);
    }

    return wrap;
  }

  function renderConcepts() {
    const container = document.getElementById("modules-container");
    if (!container || !siteData) return;
    if (window.CourseAnimations) window.CourseAnimations.clearAll();
    container.innerHTML = "";
    const q = searchQuery.trim().toLowerCase();

    siteData.modules.forEach(function (mod, mIdx) {
      if (focusMode && !q && mod.id !== activeStageId) return;
      if (!focusMode && activePartFilter !== "all" && mod.part !== activePartFilter) return;

      const filteredConcepts = mod.concepts.filter(function (c) {
        if (!q) return true;
        const hay = (
          c.title + " " + (c.hook || "") + " " + (c.mechanism || "") + " " +
          (c.legend || "") + " " + (c.example || "") + " " + (c.source || "") + " " +
          (c.tradeoff || "") + " " + mod.title
        ).toLowerCase();
        return hay.indexOf(q) !== -1;
      });
      if (!filteredConcepts.length) return;

      const sec = document.createElement("article");
      sec.className = "module-section";
      sec.id = "mod-" + mod.id;

      const resHtml = (mod.resources && mod.resources.length)
        ? '<div class="resource-strip"><span class="res-label">Learn More:</span>' +
          mod.resources
            .map(function (r) {
              return '<a class="res-link" href="' + esc(r.url) + '" target="_blank" rel="noopener"><span class="res-kind">' + esc(r.kind) + "</span>" + esc(r.title) + "</a>";
            })
            .join("") +
          "</div>"
        : "";

      const stageToolkit = mod.toolkit ? ' <span class="toolkit-badge">Toolkit</span>' : "";
      sec.innerHTML =
        '<div class="module-meta">' +
          '<span class="module-week">Stage ' + esc(mod.step_num) + " · " + esc(mod.week) + "</span>" +
          '<span class="prov-cite">' + filteredConcepts.length + " cards</span>" +
        "</div>" +
        '<h3 class="module-h3">' + esc(mod.title) + stageToolkit + "</h3>" +
        '<p class="module-bottleneck">' + esc(mod.hook || "") + "</p>" +
        resHtml +
        '<div class="concept-list"></div>';

      container.appendChild(sec);
      const listEl = sec.querySelector(".concept-list");

      filteredConcepts.forEach(function (c, cIdx) {
        const row = document.createElement("div");
        row.className = "concept-row";
        row.dataset.conceptId = c.id;
        const numTag = mod.step_num + "." + (cIdx + 1) + " ";
        const isDone = !!progress.doneConcepts[c.id];
        const cardToolkit = c.toolkit ? ' <span class="toolkit-badge">Toolkit</span>' : "";

        const mathOrSteps = (c.steps && c.steps.length)
          ? '<ol class="card-steps">' +
              c.steps.map(function (st) { return "<li>" + esc(st) + "</li>"; }).join("") +
            "</ol>"
          : '<div class="concept-math">' + renderDisplayMath(c.formula_latex) + "</div>" +
            '<p class="legend-line"><strong>Symbols:</strong> ' + esc(c.legend || "") + "</p>";

        const tradeoffHtml = c.tradeoff
          ? '<p class="tradeoff-line"><strong>Trade-off:</strong> ' + esc(c.tradeoff) + "</p>"
          : "";

        row.innerHTML =
          '<div class="concept-grid">' +
            '<div class="concept-prose">' +
              '<div class="concept-top">' +
                '<h4 class="concept-h4">' + esc(numTag + c.title) + cardToolkit + "</h4>" +
                '<div class="concept-actions">' +
                  '<a class="prov-link" href="' + esc(jafariUrl(c.github_path)) + '" target="_blank" rel="noopener">Code</a>' +
                  '<button type="button" class="act-btn done-btn' + (isDone ? " is-done" : "") + '" data-done-id="' + esc(c.id) + '">' + (isDone ? "Done" : "Mark Done") + "</button>" +
                  buildFeedbackButton(c.id, c.title, c.source) +
                "</div>" +
              "</div>" +
              '<p class="source-line">Source: ' + esc(c.source) + "</p>" +
              '<p class="why-q">' + esc(c.hook) + "</p>" +
              '<p class="concept-line">' + esc(c.mechanism) + "</p>" +
              mathOrSteps +
              '<p class="example-line"><strong>Worked example:</strong> ' + esc(c.example) + "</p>" +
              '<details class="socratic-details">' +
                '<summary class="socratic-summary">Check: ' + esc(c.check_q) + "</summary>" +
                '<p class="socratic-ans">' + esc(c.check_a) + "</p>" +
              "</details>" +
              tradeoffHtml +
            "</div>" +
            '<div class="concept-sim"></div>' +
          "</div>";

        row.querySelector(".done-btn").addEventListener("click", function (ev) {
          const btn = ev.currentTarget;
          const next = !progress.doneConcepts[c.id];
          if (next) progress.doneConcepts[c.id] = true;
          else delete progress.doneConcepts[c.id];
          btn.classList.toggle("is-done", next);
          btn.textContent = next ? "Done" : "Mark Done";
          saveProgress();
        });

        listEl.appendChild(row);
        const simMount = row.querySelector(".concept-sim");
        if (window.CourseAnimations) {
          window.CourseAnimations.mountConceptSim(c, simMount);
        }
      });

      if (!q && (mod.quiz || mod.bug_lab)) {
        sec.appendChild(buildCheckpointSection(mod));
      }

      if (focusMode && !q) {
        const nav = document.createElement("div");
        nav.className = "stage-nav-row";
        const prevMod = siteData.modules[mIdx - 1];
        const nextMod = siteData.modules[mIdx + 1];
        nav.innerHTML =
          (prevMod ? '<button type="button" class="act-btn stage-step-nav" data-go="' + prevMod.id + '">Prev: Stage ' + prevMod.step_num + "</button>" : "<span></span>") +
          (nextMod ? '<button type="button" class="act-btn primary stage-step-nav" data-go="' + nextMod.id + '">Next: Stage ' + nextMod.step_num + "</button>" : "<span></span>");
        nav.querySelectorAll(".stage-step-nav").forEach(function (b) {
          b.addEventListener("click", function () {
            activeStageId = b.dataset.go;
            renderConcepts();
            updateRoadmapStates();
            document.getElementById("mastery-bar").scrollIntoView({ behavior: "smooth", block: "start" });
          });
        });
        sec.appendChild(nav);
      }
    });
  }

  function renderTables() {
    if (!siteData) return;

    document.getElementById("lectures-tbody").innerHTML = siteData.lectures
      .map(function (l) {
        const stLabel = l.status === "indexed" ? l.pages + "p Indexed" : "Missing PDF";
        return (
          '<tr data-row-id="' + esc(l.id) + '">' +
            "<td><strong>" + esc(l.title) + "</strong></td>" +
            "<td>" + esc(l.week) + "</td>" +
            '<td><span class="status-tag ' + esc(l.status) + '">' + esc(stLabel) + "</span></td>" +
            "<td>" + renderRichText(l.provenance) + "</td>" +
            "<td>" + renderRichText(l.takeaway) + "</td>" +
            '<td><a class="prov-link" href="' + esc(l.github_url) + '" target="_blank" rel="noopener">Repo</a></td>' +
            "<td>" + buildFeedbackButton(l.id, l.title, l.provenance) + "</td>" +
          "</tr>"
        );
      })
      .join("");

    document.getElementById("homeworks-tbody").innerHTML = siteData.homeworks
      .map(function (h) {
        const stLabel = h.status === "indexed" ? "Indexed (" + h.pages + "p)" : "Missing";
        return (
          '<tr data-row-id="' + esc(h.id) + '">' +
            "<td><strong>" + esc(h.title) + "</strong></td>" +
            '<td><span class="status-tag ' + esc(h.status) + '">' + esc(stLabel) + "</span></td>" +
            "<td>" + renderRichText(h.artifacts) + "</td>" +
            "<td>" + renderRichText(h.pipeline) + "</td>" +
            "<td>" + renderRichText(h.pitfall) + "</td>" +
            "<td>" + buildFeedbackButton(h.id, h.title, h.artifacts) + "</td>" +
          "</tr>"
        );
      })
      .join("");

    document.getElementById("quizzes-tbody").innerHTML = siteData.quizzes
      .map(function (q) {
        const stLabel = q.status === "indexed" ? "Indexed (" + q.pages + "p)" : "Tracked";
        return (
          '<tr data-row-id="' + esc(q.id) + '">' +
            "<td><strong>" + esc(q.title) + "</strong></td>" +
            "<td>" + esc(q.week) + "</td>" +
            '<td><span class="status-tag ' + esc(q.status) + '">' + esc(stLabel) + "</span></td>" +
            "<td>" + renderRichText(q.format) + "</td>" +
            "<td>" + renderRichText(q.traps) + "</td>" +
            "<td>" + buildFeedbackButton(q.id, q.title, q.artifacts) + "</td>" +
          "</tr>"
        );
      })
      .join("");

    document.getElementById("exercises-tbody").innerHTML = siteData.class_exercises
      .map(function (ex) {
        return (
          '<tr data-row-id="' + esc(ex.id) + '">' +
            "<td><code>" + esc(ex.module) + "</code></td>" +
            "<td><code>" + esc(ex.title) + "</code></td>" +
            "<td>" + renderRichText(ex.signature) + "</td>" +
            "<td>" + renderRichText(ex.transfer) + "</td>" +
            '<td><a class="prov-link" href="' + esc(ex.github_url) + '" target="_blank" rel="noopener">Script</a></td>' +
            "<td>" + buildFeedbackButton(ex.id, ex.title, ex.repo_rel_path) + "</td>" +
          "</tr>"
        );
      })
      .join("");
  }

  function fitTables() {
    if (window.innerWidth < 860) {
      document.querySelectorAll(".data-table").forEach(function (t) {
        t.style.tableLayout = "auto";
        t.style.width = "100%";
      });
      return;
    }
    document.querySelectorAll(".tab-panel:not([hidden]) .data-table").forEach(function (t) {
      const W = Math.floor(t.parentElement.getBoundingClientRect().width);
      const rows = Array.from(t.rows);
      if (W < 400 || !rows.length || rows.some(function (r) { return Array.from(r.cells).some(function (c) { return c.colSpan > 1; }); })) {
        return;
      }
      const n = Math.max.apply(null, rows.map(function (r) { return r.cells.length; }));
      const measure = function (css, nowrap) {
        const c = t.cloneNode(true);
        c.style.cssText = css;
        c.querySelectorAll("th,td").forEach(function (x) {
          x.style.width = "auto";
          if (nowrap) x.style.whiteSpace = "nowrap";
        });
        t.parentNode.appendChild(c);
        const m = Array.from(c.rows).map(function (r) {
          return Array.from(r.cells).map(function (x) { return Math.ceil(x.getBoundingClientRect().width) + 4; });
        });
        c.remove();
        return m;
      };
      const cell = measure("position:absolute;left:-99999px;width:max-content;table-layout:auto;", true);
      const minm = measure("position:absolute;left:-99999px;width:min-content;table-layout:auto;", false);
      const need = Array(n).fill(0);
      const floor = Array(n).fill(74);
      cell.forEach(function (r) { r.forEach(function (w, i) { need[i] = Math.max(need[i], w); }); });
      minm.forEach(function (r) { r.forEach(function (w, i) { floor[i] = Math.max(floor[i], Math.min(w, 220)); }); });

      const sumFloor = floor.reduce(function (a, b) { return a + b; }, 0);
      if (sumFloor >= W) return;

      const weights = need.map(function (nd, i) { return Math.max(1, nd - floor[i]); });
      const totalWeight = weights.reduce(function (a, b) { return a + b; }, 0) || 1;
      const extra = W - sumFloor;
      const widths = floor.map(function (fl, i) {
        return Math.floor(fl + (extra * weights[i]) / totalWeight);
      });

      t.querySelectorAll("colgroup").forEach(function (g) { g.remove(); });
      const cg = document.createElement("colgroup");
      widths.forEach(function (w) {
        const col = document.createElement("col");
        col.style.width = w + "px";
        cg.appendChild(col);
      });
      t.insertBefore(cg, t.firstChild);
      t.style.tableLayout = "fixed";
      t.style.width = W + "px";
    });
  }

  function wireInteractions() {
    document.getElementById("main-tabs").addEventListener("click", function (ev) {
      const btn = ev.target.closest(".tab-btn");
      if (!btn) return;
      const target = btn.dataset.tab;
      document.querySelectorAll(".tab-btn").forEach(function (b) {
        b.classList.toggle("active", b === btn);
      });
      document.querySelectorAll(".tab-panel").forEach(function (p) {
        const match = p.id === "tab-" + target;
        p.classList.toggle("active", match);
        p.hidden = !match;
      });
      computeGRT();
      fitTables();
    });

    const focusBtn = document.getElementById("focus-mode-btn");
    if (focusBtn) {
      focusBtn.addEventListener("click", function () {
        focusMode = !focusMode;
        focusBtn.textContent = focusMode ? "Focus Mode: Stage " + parseInt(activeStageId.slice(1), 10) : "Focus Mode: Off";
        focusBtn.classList.toggle("primary", focusMode);
        renderConcepts();
        updateRoadmapStates();
      });
    }

    const resetBtn = document.getElementById("reset-progress-btn");
    if (resetBtn) {
      resetBtn.addEventListener("click", function () {
        progress = { doneConcepts: {}, passedQuizzes: {}, solvedBugs: {} };
        saveProgress();
        renderConcepts();
      });
    }

    document.querySelectorAll(".filter-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        focusMode = false;
        if (focusBtn) {
          focusBtn.textContent = "Focus Mode: Off";
          focusBtn.classList.remove("primary");
        }
        document.querySelectorAll(".filter-btn").forEach(function (b) { b.classList.remove("active"); });
        btn.classList.add("active");
        activePartFilter = btn.dataset.part;
        renderConcepts();
        updateRoadmapStates();
      });
    });

    const searchEl = document.getElementById("concept-search");
    if (searchEl) {
      searchEl.addEventListener("input", function () {
        searchQuery = searchEl.value;
        renderConcepts();
      });
    }

    document.body.addEventListener("click", function (ev) {
      const btn = ev.target.closest(".fb-trigger");
      if (!btn) return;
      const itemId = btn.dataset.itemId;
      const itemTitle = btn.dataset.itemTitle;
      const itemProv = btn.dataset.itemProv;

      const hostRow = btn.closest(".concept-row") || btn.closest("tr");
      if (!hostRow) return;

      if (hostRow.tagName === "TR") {
        const next = hostRow.nextElementSibling;
        if (next && next.classList.contains("fb-tr-holder")) {
          next.remove();
          return;
        }
        const tr = document.createElement("tr");
        tr.className = "fb-tr-holder";
        const td = document.createElement("td");
        td.colSpan = hostRow.cells.length;
        td.appendChild(createFeedbackDrawer(itemId, itemTitle, itemProv));
        tr.appendChild(td);
        hostRow.insertAdjacentElement("afterend", tr);
      } else {
        const proseCol = hostRow.querySelector(".concept-prose") || hostRow;
        const existing = proseCol.querySelector(".feedback-drawer");
        if (existing) {
          existing.remove();
          return;
        }
        proseCol.appendChild(createFeedbackDrawer(itemId, itemTitle, itemProv));
      }
    });

    window.addEventListener("resize", function () {
      computeGRT();
      fitTables();
    });
  }

  function fetchLiveIssues() {
    if (!siteData || !siteData.course || !siteData.course.feedback_repo) return;
    const repo = siteData.course.feedback_repo;
    fetch("https://api.github.com/repos/" + repo + "/issues?state=open&per_page=100")
      .then(function (r) { return r.ok ? r.json() : []; })
      .then(function (items) {
        if (!Array.isArray(items)) return;
        let openTotal = 0;
        liveIssueCounts = {};
        items.forEach(function (iss) {
          if (iss.pull_request) return;
          openTotal += 1;
          const m = String(iss.title || "").match(/\[([a-z0-9_:-]+)\]/i);
          if (m) {
            const k = m[1];
            liveIssueCounts[k] = (liveIssueCounts[k] || 0) + 1;
          }
        });
        const badge = document.getElementById("live-issue-count");
        if (badge) badge.textContent = String(openTotal);
      })
      .catch(function () {});
  }

  function init() {
    computeGRT();
    wireInteractions();
    fetch("data/site_data.json?v=9baafb2499")
      .then(function (r) { return r.json(); })
      .then(function (data) {
        siteData = data;
        const syncEl = document.getElementById("meta-synced");
        if (syncEl && data.sync_meta) {
          syncEl.textContent =
            "Synced: " +
            data.sync_meta.synced_date +
            " (" +
            data.sync_meta.indexed_public_refs +
            " local refs, " +
            data.sync_meta.jafari_repo_files +
            " repo scripts)";
        }
        renderRoadmap();
        renderConcepts();
        renderTables();
        updateMasteryBar();
        fitTables();
        fetchLiveIssues();
      });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
