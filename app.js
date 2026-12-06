(function () {
  "use strict";

  const PHI = (1 + Math.sqrt(5)) / 2;
  const STORE_KEY = "dats6312_coursera_v2";

  let siteData = null;
  let viewMode = "stage"; // "stage" | "lesson" | "part2" | "all"
  let socraticGuided = true; // true = step-by-step Socratic dialogue, false = all turns open
  let searchQuery = "";
  let liveIssueCounts = {};
  let activeStageId = "m01";
  let activeCardIdx = 0; // used in "lesson" (1 Card) mode
  let scrollObserver = null;

  let progress = loadProgress();
  const tabFilters = { lectures: "all", homeworks: "all", quizzes: "all", exercises: "all" };
  const tabSearch = { lectures: "", homeworks: "", exercises: "" };
  let openQuizDrillRowId = null;
  let exam2MockOpen = false;

  function loadProgress() {
    try {
      const raw = localStorage.getItem(STORE_KEY) || localStorage.getItem("dats6312_coursera_v1");
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          doneConcepts: parsed.doneConcepts || {},
          passedQuizzes: parsed.passedQuizzes || {},
          solvedBugs: parsed.solvedBugs || {},
          observedSims: parsed.observedSims || {},
          dialogueStep: parsed.dialogueStep || {},
          dialoguePick1: parsed.dialoguePick1 || {},
          dialoguePick2: parsed.dialoguePick2 || {},
          studiedLectures: parsed.studiedLectures || {},
          doneHomeworks: parsed.doneHomeworks || {},
          doneExercises: parsed.doneExercises || {}
        };
      }
    } catch (_) {}
    return {
      doneConcepts: {},
      passedQuizzes: {},
      solvedBugs: {},
      observedSims: {},
      dialogueStep: {},
      dialoguePick1: {},
      dialoguePick2: {},
      studiedLectures: {},
      doneHomeworks: {},
      doneExercises: {}
    };
  }

  function saveProgress() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(progress));
    } catch (_) {}
    updateMasteryBar();
    renderRoadmap();
    updateTabStats();
  }

  function computeGRT() {
    const lead = document.querySelector(".concept-line") || document.querySelector(".sec-lead") || document.body;
    const w = Math.max(320, Math.min(720, lead.getBoundingClientRect().width || 720));
    const f = Math.max(16, Math.min(Math.sqrt(w) / PHI, 16.5));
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

  function katexInline(tex) {
    if (window.katex) {
      try {
        return window.katex.renderToString(tex, { throwOnError: false, displayMode: false });
      } catch (_) {}
    }
    return "<code>" + esc(tex) + "</code>";
  }

  // 100% native KaTeX inline LaTeX in prose + `code` spans (zero HTML sub/sup math hacks)
  function formatMathProse(raw) {
    const parts = String(raw || "").split(/(`[^`]+`|\$(?![0-9\s])[^$\n]{1,90}\$)/g);
    return parts
      .map(function (seg) {
        if (seg.startsWith("$") && seg.endsWith("$") && seg.length > 2 && !/^\$[0-9\s]/.test(seg)) {
          return katexInline(seg.slice(1, -1));
        }
        if (seg.startsWith("`") && seg.endsWith("`") && seg.length > 2) {
          const inner = seg.slice(1, -1);
          if (/(_\{|\^|\\)/.test(inner) && !/[('"[\]]/.test(inner)) {
            return formatMathSegment(inner);
          }
          return "<code>" + esc(inner) + "</code>";
        }
        return formatMathSegment(seg);
      })
      .join("");
  }

  function formatMathSegment(raw) {
    let s = String(raw || "");
    const tokens = [];
    function hold(tex) {
      const idx = tokens.length;
      tokens.push(katexInline(tex));
      return "\uE000" + idx + "\uE001";
    }

    // 1. Multi-term equations, derivatives, probabilities, logs, norms, roots (longest first)
    const multiRules = [
      [/det\(A\s*-\s*lambda\s*I\)\s*=\s*\(2\s*-\s*lambda\)\^2\s*-\s*1\s*=\s*0/g, "\\det(A - \\lambda I) = (2 - \\lambda)^2 - 1 = 0"],
      [/Av\s*=\s*lambda\s*v/g, "Av = \\lambda v"],
      [/dc_t\s*\/\s*dc_\{t-1\}\s*=\s*f_t/g, "\\frac{\\partial c_t}{\\partial c_{t-1}} = f_t"],
      [/W_0\s*\+\s*\(alpha\/r\)BA/g, "W_0 + \\frac{\\alpha}{r}BA"],
      [/ln\(\(1\+D\)\/\(1\+df\)\)\s*\+\s*1/g, "\\ln\\left(\\frac{1+D}{1+\\mathrm{df}}\\right) + 1"],
      [/ln\(D\s*\/\s*df\(t\)\)/g, "\\ln(D / \\mathrm{df}(t))"],
      [/ln\(4\/1\)/g, "\\ln(4/1)"],
      [/ln\(4\/5\)/g, "\\ln(4/5)"],
      [/ln\s*0\s*=\s*-inf/g, "\\ln 0 = -\\infty"],
      [/e\^-inf\s*=\s*0/g, "e^{-\\infty} = 0"],
      [/exp\(-inf\)\s*=\s*0/g, "\\exp(-\\infty) = 0"],
      [/exp\(0(?:\.0)?\)\s*=\s*1/g, "\\exp(0) = 1"],
      [/exp\(-ln\s*0\.25\)/g, "\\exp(-\\ln 0.25)"],
      [/dL\/dA\s*=\s*B\^T\s*G\s*=\s*0/g, "\\frac{\\partial L}{\\partial A} = B^{\\top} G = 0"],
      [/dL\/dB\s*=\s*G\s*A\^T\s*=\s*0/g, "\\frac{\\partial L}{\\partial B} = G A^{\\top} = 0"],
      [/\|\|g\|\|_2/g, "\\|g\\|_2"],
      [/\|\|g\|\|/g, "\\|g\\|"],
      [/Q\s*K\^T/g, "QK^{\\top}"],
      [/sqrt\(d_k\)/g, "\\sqrt{d_k}"],
      [/\u221Ad_k/g, "\\sqrt{d_k}"],
      [/\u221A64/g, "\\sqrt{64}"],
      [/\u221A3/g, "\\sqrt{3}"],
      [/\u221A2/g, "\\sqrt{2}"],
      [/O\(T\^2\)/g, "\\mathcal{O}(T^2)"],
      [/O\(T\)/g, "\\mathcal{O}(T)"],
      [/O\(1\)/g, "\\mathcal{O}(1)"],
      [/O\(w\)/g, "\\mathcal{O}(w)"],
      [/R\^64/g, "\\mathbb{R}^{64}"],
      [/R\^\|V\|/g, "\\mathbb{R}^{|V|}"],
      [/R\^D/g, "\\mathbb{R}^{D}"],
      [/h_\{T_x\}/g, "h_{T_x}"],
      [/c_\{t-1\}/g, "c_{t-1}"],
      [/h_\{t-1\}/g, "h_{t-1}"],
      [/w_\{t-1\}/g, "w_{t-1}"],
      [/c_tilde_t/g, "\\tilde{c}_t"],
      [/h_tilde_t/g, "\\tilde{h}_t"],
      [/h_tilde/g, "\\tilde{h}"],
      [/c_tilde/g, "\\tilde{c}"],
      [/w_tilde/g, "\\tilde{w}"],
      [/x_tilde/g, "\\tilde{x}"],
      [/D_tilde/g, "\\tilde{D}"],
      [/A_tilde/g, "\\tilde{A}"],
      [/F_dot\^m/g, "\\dot{F}^m"],
      [/circle-dot/g, "\\odot"],
      [/n_\{d,k\}/g, "n_{d,k}"],
      [/n_\{k,w\}/g, "n_{k,w}"],
      [/n_d,A/g, "n_{d,A}"],
      [/n_d,B/g, "n_{d,B}"],
      [/v_\{w_I\}/g, "v_{w_I}"],
      [/u_\{w_O\}/g, "u_{w_O}"],
      [/D_\{i,j\}/g, "D_{i,j}"],
      [/alpha_ti/g, "\\alpha_{ti}"],
      [/alpha_2/g, "\\alpha_2"],
      [/phi_0/g, "\\varphi_0"],
      [/phi_j/g, "\\varphi_j"],
      [/phi_not/g, "\\varphi_{\\text{not}}"],
      [/phi_approved/g, "\\varphi_{\\text{approved}}"],
      [/sigma_i\^2/g, "\\sigma_i^2"],
      [/sigma_i/g, "\\sigma_i"],
      [/sigma_3/g, "\\sigma_3"],
      [/sigma_5/g, "\\sigma_5"],
      [/sigma\(b_f\)/g, "\\sigma(b_f)"],
      [/sigma\(0\.5\)/g, "\\sigma(0.5)"],
      [/sigma\(1\)/g, "\\sigma(1)"],
      [/sigma\(0\)/g, "\\sigma(0)"],
      [/Sigma_k/g, "\\Sigma_k"],
      [/Sigma\*/g, "\\Sigma^*"],
      [/e\^-inf/g, "e^{-\\infty}"],
      [/-inf\b/g, "-\\infty"],
      [/V_k\^T/g, "V_k^{\\top}"],
      [/v_a\^T/g, "v_a^{\\top}"],
      [/V\^T/g, "V^{\\top}"],
      [/W\^T/g, "W^{\\top}"],
      [/B\^T/g, "B^{\\top}"],
      [/A\^T/g, "A^{\\top}"]
    ];
    multiRules.forEach(function (pair) {
      s = s.replace(pair[0], function () { return hold(pair[1]); });
    });

    // 2. Conditional & marginal probability notation: P(spam | email), P(y | x), P(cat | the)
    s = s.replace(/\bP\(([^()]{1,28})\s*\|\s*([^()]{1,28})\)/g, function (_, a, b) {
      const fmtArg = function (x) {
        const t = x.trim().replace(/^'|'$/g, "");
        return /^[A-Za-z]$/.test(t) ? t : "\\text{" + t.replace(/_/g, "\\_") + "}";
      };
      return hold("P(" + fmtArg(a) + " \\mid " + fmtArg(b) + ")");
    });
    s = s.replace(/\bP\((spam|ham|positive|negative|A|B|c|le)\)/g, function (_, a) {
      return hold("P(" + (a.length === 1 ? a : "\\text{" + a + "}") + ")");
    });

    // 3. Powers and superscripts (0.25^5, 0.5^9, 0.731^9, 0.98^9, 1.2^9, 1.2^T, f^9, 4^2/16, e^8, W^m, S^m, s^L)
    s = s.replace(/\b([0-9]+(?:\.[0-9]+)?|[A-Za-z])\^([0-9]+|[mMLzT])\b/g, function (_, base, exp) {
      return hold(base + "^{" + exp + "}");
    });

    // 4. Explicit math subscript allowlist (preserves Python snake_case identifiers!)
    s = s.replace(
      /\b(r_hr|r_disk|d_in|d_out|t_0|z_0|b_f|b_1|b_2|b_eff|d_k|d_v|T_x|T_y|T_q|T_k|T_max|c_sub|w_t|t_i|w_i|x_t|l_i|v_j|x_d|V_k|U_k|X_k|P_c|R_c|N_c|O_ij|E_ij|w_ij|w_j|x_j|w_not|w_approved|L_k|o_b|o_0|w_k|c_t|f_t|i_t|o_t|h_t|z_t|h_n|c_n|s_t|h_i|h_T|e_ti|h_1|h_2|h_3|c_1|c_2|c_3|a_1|a_2|p_1|p_2|z_i|W_0|W_1|W_2|W_10|W_eff|W_c|W_h|w_s|w_e|a_t|C_D|d_G|X_pad|X_packed)\b/g,
      function (m) {
        const idx = m.indexOf("_");
        const base = m.slice(0, idx);
        const sub = m.slice(idx + 1);
        const subTex = sub.length > 2 ? "\\text{" + sub + "}" : sub;
        return hold(base + "_{" + subTex + "}");
      }
    );

    // 5. Standalone Greek letters rendered as native KaTeX
    const greekMap = {
      alpha: "\\alpha",
      beta: "\\beta",
      sigma: "\\sigma",
      Sigma: "\\Sigma",
      tau: "\\tau",
      lambda: "\\lambda",
      theta: "\\theta",
      phi: "\\varphi"
    };
    s = s.replace(/\b(alpha|beta|sigma|Sigma|tau|lambda|theta|phi)\b/g, function (_, g) {
      return hold(greekMap[g]);
    });

    // 6. Clean multiplication sign between numbers (0.52 x 3 -> 0.52 × 3)
    s = s.replace(/(\d)\s+x\s+(\d)/g, "$1 \u00D7 $2");

    // Escape remaining prose safely and restore rendered KaTeX spans
    s = esc(s);
    return s.replace(/\uE000(\d+)\uE001/g, function (_, i) { return tokens[parseInt(i, 10)]; });
  }

  function renderRichText(raw) {
    const text = String(raw || "");
    const parts = text.split(/(`[^`]+`|\$(?![0-9\s])[^$\n]{1,90}\$)/g);
    return parts
      .map(function (tok) {
        if (tok.startsWith("`") && tok.endsWith("`") && tok.length > 2) {
          return "<code>" + esc(tok.slice(1, -1)) + "</code>";
        }
        if (tok.startsWith("$") && tok.endsWith("$") && tok.length > 2 && !/^\$[0-9\s]/.test(tok)) {
          return katexInline(tok.slice(1, -1));
        }
        return formatMathSegment(tok);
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
    let total = 0, done = 0, dlgsDone = 0, ex2Total = 0, ex2Done = 0;
    siteData.modules.forEach(function (m) {
      m.concepts.forEach(function (c) {
        total += 1;
        if (progress.doneConcepts[c.id]) done += 1;
        if (progress.doneConcepts[c.id] || (progress.dialogueStep && progress.dialogueStep[c.id] >= 3)) dlgsDone += 1;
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
    const elDlgs = document.getElementById("m-dlgs");
    const elEx2 = document.getElementById("m-exam2");
    const elQ = document.getElementById("m-quizzes");
    const elB = document.getElementById("m-bugs");
    const elFill = document.getElementById("m-bar-fill");
    if (elAll) elAll.textContent = done + " / " + total;
    if (elPct) elPct.textContent = pct + "%";
    if (elDlgs) elDlgs.textContent = dlgsDone + " / " + total;
    if (elEx2) elEx2.textContent = ex2Done + " / " + ex2Total;
    if (elQ) elQ.textContent = qPassed + " / " + siteData.modules.length;
    if (elB) elB.textContent = bSolved + " / " + siteData.modules.length;
    if (elFill) elFill.style.width = pct + "%";

    const focusBtn = document.getElementById("focus-mode-btn");
    if (focusBtn) {
      const stNum = parseInt(activeStageId.slice(1), 10);
      if (viewMode === "lesson") focusBtn.textContent = "1-Card Mode (Stage " + stNum + ")";
      else if (viewMode === "stage") focusBtn.textContent = "View: Stage " + stNum;
      else if (viewMode === "part2") focusBtn.textContent = "View: Exam 2 (23)";
      else focusBtn.textContent = "View: All 49";
    }
  }

  function renderRoadmap() {
    const strip = document.getElementById("roadmap-strip");
    if (!strip || !siteData || !siteData.modules) return;

    strip.innerHTML = siteData.modules
      .map(function (mod) {
        const doneCnt = mod.concepts.filter(function (c) { return !!progress.doneConcepts[c.id]; }).length;
        const allDone = doneCnt === mod.concepts.length;
        const isCurrent = (viewMode === "stage" || viewMode === "lesson") && activeStageId === mod.id;
        const tk = mod.toolkit ? '<span class="toolkit-inline">Toolkit</span>' : "";
        const cntText = doneCnt > 0 ? doneCnt + "/" + mod.concepts.length : mod.concepts.length + " cards";

        let nested = "";
        if (isCurrent && !searchQuery.trim()) {
          const items = mod.concepts
            .map(function (c, ci) {
              const isDone = !!progress.doneConcepts[c.id];
              const isActiveCard = viewMode === "lesson" && activeCardIdx === ci;
              return (
                '<li><button type="button" class="rail-link' + (isDone ? " is-done" : "") + (isActiveCard ? " active-lesson" : "") + '" data-jump-mod="' + mod.id + '" data-jump-idx="' + ci + '" data-jump-anchor="card-' + esc(c.id.replace(/[^a-z0-9]/gi, "-")) + '">' +
                  '<span class="rail-dot" aria-hidden="true"></span>' +
                  '<span class="rail-num">' + mod.step_num + "." + (ci + 1) + "</span> " +
                  esc(c.title) +
                "</button></li>"
              );
            })
            .join("");
          const qDone = !!progress.passedQuizzes[mod.id];
          const bDone = !!progress.solvedBugs[mod.id];
          const cpActive = viewMode === "lesson" && activeCardIdx === mod.concepts.length;
          nested =
            '<ul class="rail-list">' +
              items +
              '<li class="rail-sep"><button type="button" class="rail-link' + (qDone && bDone ? " is-done" : "") + (cpActive ? " active-lesson" : "") + '" data-jump-mod="' + mod.id + '" data-jump-idx="' + mod.concepts.length + '" data-jump-anchor="cp-' + mod.id + '">' +
                '<span class="rail-dot" aria-hidden="true"></span>Checkpoint &amp; Bug Lab' +
              "</button></li>" +
            "</ul>";
        }

        return (
          '<div class="stage-group">' +
            '<button type="button" class="road-item' + (isCurrent ? " current" : "") + (allDone ? " stage-done" : "") + '" data-mod="' + mod.id + '">' +
              '<span class="road-top">' +
                '<span class="road-kicker">Stage ' + mod.step_num + tk + "</span>" +
                '<span class="road-count">' + esc(cntText) + "</span>" +
              "</span>" +
              '<span class="road-title">' + esc(mod.title) + "</span>" +
            "</button>" +
            nested +
          "</div>"
        );
      })
      .join("");
  }

  function setupScrollSpy() {
    if (scrollObserver) {
      scrollObserver.disconnect();
      scrollObserver = null;
    }
    if (viewMode !== "stage" || typeof IntersectionObserver === "undefined") return;
    const targets = document.querySelectorAll(".concept-row, .checkpoint-grid");
    if (!targets.length) return;
    scrollObserver = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          const id = entry.target.id || (entry.target.querySelector(".quiz-block") && entry.target.querySelector(".quiz-block").id);
          if (!id) return;
          document.querySelectorAll(".rail-link").forEach(function (btn) {
            btn.classList.toggle("active-lesson", btn.dataset.jumpAnchor === id);
          });
        });
      },
      { rootMargin: "-80px 0px -65% 0px", threshold: 0.01 }
    );
    targets.forEach(function (el) { scrollObserver.observe(el); });
  }

  function setConceptDone(conceptId, val) {
    if (val) progress.doneConcepts[conceptId] = true;
    else delete progress.doneConcepts[conceptId];
    document.querySelectorAll('[data-done-id="' + conceptId + '"]').forEach(function (btn) {
      btn.classList.toggle("is-done", !!val);
      if (btn.classList.contains("check-done-btn")) {
        btn.textContent = val ? "Completed \u2713" : "Got it \u2013 Mark Done";
      } else {
        btn.textContent = val ? "Done" : "Mark Done";
      }
    });
    saveProgress();
  }

  function ensureStageCompleteBanner(sec, mod, mIdx) {
    if (!sec || !progress.passedQuizzes[mod.id] || !progress.solvedBugs[mod.id]) return;
    if (sec.querySelector(".stage-complete-banner")) return;
    const nextMod = siteData.modules[mIdx + 1];
    const banner = document.createElement("div");
    banner.className = "stage-complete-banner";
    banner.innerHTML =
      "<span><strong>Stage " + mod.step_num + " Mastery Complete</strong> (Checkpoint + Bug Lab passed).</span>" +
      (nextMod ? '<button type="button" class="act-btn primary stage-step-nav" data-go="' + nextMod.id + '">Continue to Stage ' + nextMod.step_num + " &rarr;</button>" : "<span>All 10 stages completed.</span>");
    banner.querySelectorAll(".stage-step-nav").forEach(function (b) {
      b.addEventListener("click", function () {
        activeStageId = b.dataset.go;
        activeCardIdx = 0;
        renderConcepts();
        renderRoadmap();
        updateMasteryBar();
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    });
    const navRow = sec.querySelector(".stage-nav-row");
    if (navRow) sec.insertBefore(banner, navRow);
    else sec.appendChild(banner);
  }

  function buildCheckpointSection(mod, mIdx) {
    const wrap = document.createElement("div");
    wrap.className = "checkpoint-grid";

    // Left: Multi-Select Checkpoint Quiz with per-option feedback + Clear
    const quizBox = document.createElement("div");
    quizBox.className = "quiz-block";
    quizBox.id = "cp-" + mod.id;
    const qs = mod.quiz || [];
    const passed = !!progress.passedQuizzes[mod.id];

    let qHtml =
      '<p class="cp-kicker">Stage ' + esc(mod.step_num) + " Checkpoint · Zero Partial Credit</p>" +
      '<h4 class="cp-title">Multi-Select Exam Drill</h4>';
    qs.forEach(function (q, qi) {
      qHtml +=
        '<div class="quiz-q" data-qid="' + esc(q.id) + '">' +
          '<p class="quiz-prompt">' + (qi + 1) + ". " + formatMathProse(q.prompt) + "</p>" +
          q.options
            .map(function (opt, oi) {
              const letter = String.fromCharCode(65 + oi);
              return (
                '<label class="quiz-opt" data-oi="' + oi + '">' +
                  '<input type="checkbox" value="' + oi + '" />' +
                  "<span><strong>" + letter + ".</strong> " + formatMathProse(opt) + "</span>" +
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
        '<button type="button" class="act-btn quiz-clear-btn">Clear</button>' +
        '<span class="quiz-score">' + (passed ? "Passed (2/2)" : "Select exact set") + "</span>" +
      "</div>";
    quizBox.innerHTML = qHtml;

    quizBox.querySelector(".quiz-grade-btn").addEventListener("click", function () {
      let score = 0;
      const qEls = quizBox.querySelectorAll(".quiz-q");
      qs.forEach(function (q, qi) {
        const qEl = qEls[qi];
        const expectedSet = new Set(q.correct);
        const checked = [];
        qEl.querySelectorAll(".quiz-opt").forEach(function (lbl) {
          const oi = parseInt(lbl.dataset.oi, 10);
          const isChk = lbl.querySelector("input").checked;
          if (isChk) checked.push(oi);
          lbl.classList.remove("opt-ok", "opt-wrong", "opt-miss");
          if (isChk && expectedSet.has(oi)) lbl.classList.add("opt-ok");
          else if (isChk && !expectedSet.has(oi)) lbl.classList.add("opt-wrong");
          else if (!isChk && expectedSet.has(oi)) lbl.classList.add("opt-miss");
        });
        const expected = q.correct.slice().sort(function (a, b) { return a - b; });
        checked.sort(function (a, b) { return a - b; });
        const exact = checked.length === expected.length && checked.every(function (v, i) { return v === expected[i]; });
        if (exact) score += 1;
        const fb = qEl.querySelector(".quiz-fb");
        fb.hidden = false;
        fb.className = "quiz-fb " + (exact ? "ok" : "err");
        const letters = expected.map(function (i) { return String.fromCharCode(65 + i); }).join(", ");
        fb.innerHTML = (exact ? "<strong>Correct (" + letters + ").</strong> " : "<strong>Exact set: " + letters + ".</strong> ") + formatMathProse(q.explain);
      });
      const scoreEl = quizBox.querySelector(".quiz-score");
      const allRight = score === qs.length && qs.length > 0;
      scoreEl.textContent = (allRight ? "Passed " : "Score ") + score + "/" + qs.length;
      if (allRight) {
        progress.passedQuizzes[mod.id] = true;
        saveProgress();
        ensureStageCompleteBanner(wrap.closest(".module-section"), mod, mIdx);
      }
    });

    quizBox.querySelector(".quiz-clear-btn").addEventListener("click", function () {
      quizBox.querySelectorAll("input[type='checkbox']").forEach(function (inp) { inp.checked = false; });
      quizBox.querySelectorAll(".quiz-opt").forEach(function (lbl) { lbl.classList.remove("opt-ok", "opt-wrong", "opt-miss"); });
      quizBox.querySelectorAll(".quiz-fb").forEach(function (fb) { fb.hidden = true; });
      quizBox.querySelector(".quiz-score").textContent = "Select exact set";
    });

    wrap.appendChild(quizBox);

    // Right: Click-the-Buggy-Line Code Lab
    if (mod.bug_lab) {
      const lab = mod.bug_lab;
      const bugBox = document.createElement("div");
      bugBox.className = "bug-lab";
      bugBox.id = "bug-" + mod.id;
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
            ? "<strong>Solved:</strong> " + formatMathProse(lab.fix_explanation) + '<code class="bug-fix-code">Fix: ' + esc(lab.fixed_line) + "</code>"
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
              formatMathProse(lab.fix_explanation) +
              '<code class="bug-fix-code">Fix: ' + esc(lab.fixed_line) + "</code>";
            progress.solvedBugs[mod.id] = true;
            saveProgress();
            ensureStageCompleteBanner(wrap.closest(".module-section"), mod, mIdx);
          } else {
            btn.classList.add("wrong-pick");
            statusEl.innerHTML = "<strong>Not line " + (picked + 1) + ".</strong> Hint: " + formatMathProse(lab.hint);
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
      if (!q) {
        if ((viewMode === "stage" || viewMode === "lesson") && mod.id !== activeStageId) return;
        if (viewMode === "part2" && mod.part !== "part2") return;
      }

      const filteredConcepts = mod.concepts.filter(function (c) {
        if (!q) return true;
        const socText = (c.socratic || [])
          .map(function (t) { return (t.q || "") + " " + (t.a || ""); })
          .join(" ");
        const hay = (
          c.title + " " + (c.hook || "") + " " + (c.mechanism || "") + " " +
          (c.legend || "") + " " + (c.example || "") + " " + (c.source || "") + " " +
          (c.check_q || "") + " " + (c.check_a || "") + " " + socText + " " +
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
          '<span class="prov-cite">' + filteredConcepts.length + " dialogues</span>" +
        "</div>" +
        '<h3 class="module-h3">' + esc(mod.title) + stageToolkit + "</h3>" +
        '<p class="module-bottleneck"><span class="stage-tutor-tag">Tutor</span>' + formatMathProse(mod.hook || "") + "</p>" +
        resHtml +
        '<div class="concept-list"></div>';

      container.appendChild(sec);
      const listEl = sec.querySelector(".concept-list");

      const isSingleCard = !q && viewMode === "lesson";
      const showCheckpointInLesson = isSingleCard && activeCardIdx >= filteredConcepts.length;

      filteredConcepts.forEach(function (c, cIdx) {
        if (isSingleCard && cIdx !== activeCardIdx) return;

        const row = document.createElement("div");
        row.className = "concept-row";
        row.id = "card-" + c.id.replace(/[^a-z0-9]/gi, "-");
        row.dataset.conceptId = c.id;
        const numTag = mod.step_num + "." + (cIdx + 1) + " ";
        const isDone = !!progress.doneConcepts[c.id];
        const cardToolkit = c.toolkit ? ' <span class="toolkit-badge">Toolkit</span>' : "";
        const dlg = c.dialogue || null;

        let cardStep = (!socraticGuided || !dlg || isDone) ? 3 : (progress.dialogueStep[c.id] || 1);
        let simMounted = false;

        const mathOrSteps = (c.steps && c.steps.length)
          ? '<ol class="card-steps">' +
              c.steps.map(function (st) { return "<li>" + formatMathProse(st) + "</li>"; }).join("") +
            "</ol>"
          : '<div class="concept-math">' + renderDisplayMath(c.formula_latex) + "</div>" +
            '<p class="legend-line"><strong>Symbols:</strong> ' + formatMathProse(c.legend || "") + "</p>";

        const tradeoffHtml = c.tradeoff
          ? '<p class="tradeoff-line"><strong>When simpler wins:</strong> ' + formatMathProse(c.tradeoff) + "</p>"
          : "";

        function buildChoiceButtons(choices, turnKey, savedPick) {
          return (
            '<div class="dlg-choices" data-turn="' + turnKey + '">' +
              choices.map(function (ch, idx) {
                const letter = String.fromCharCode(65 + idx);
                let cls = "dlg-choice";
                if (savedPick === idx) cls += ch.ok ? " picked-ok" : " picked-trap";
                return (
                  '<button type="button" class="' + cls + '" data-turn="' + turnKey + '" data-idx="' + idx + '">' +
                    '<span class="dlg-choice-key">' + letter + ".</span>" +
                    "<span>" + formatMathProse(ch.label) + "</span>" +
                  "</button>"
                );
              }).join("") +
            "</div>"
          );
        }

        const p1 = progress.dialoguePick1[c.id];
        const p2 = progress.dialoguePick2[c.id];

        const turn1Html = dlg
          ? '<div class="dlg-turn" data-turn-panel="1">' +
              '<div class="tutor-msg">' +
                '<span class="speaker-tag">Tutor · Dilemma</span>' +
                '<p class="why-q">' + formatMathProse(c.hook) + "</p>" +
                '<p class="dlg-q">' + formatMathProse(dlg.q1) + "</p>" +
              "</div>" +
              '<span class="speaker-tag you">You · Pick your intuition</span>' +
              buildChoiceButtons(dlg.choices || [], "1", p1) +
              '<div class="dlg-reply" data-reply-for="1" hidden></div>' +
              '<div class="sim-unlock-cue" data-sim-cue="1">' +
                '<span><strong class="sim-cue-tag">Interactive Simulation · Turn 2</strong> Pick an intuition above to unlock the live diagram &amp; formula.</span>' +
                '<button type="button" class="sim-cue-btn" data-open-sim="1">Open simulation now &rarr;</button>' +
              "</div>" +
            "</div>"
          : '<p class="why-q">' + formatMathProse(c.hook) + "</p>";

        const turn2ProbeHtml = (dlg && dlg.q2 && dlg.q2_choices && dlg.q2_choices.length)
          ? '<div class="tutor-msg derive-msg">' +
              '<span class="speaker-tag">Tutor · Test Your Prediction</span>' +
              '<p class="dlg-q">' + formatMathProse(dlg.q2) + "</p>" +
            "</div>" +
            '<span class="speaker-tag you">You · Predict the outcome</span>' +
            buildChoiceButtons(dlg.q2_choices, "2", p2) +
            '<div class="dlg-reply" data-reply-for="2" hidden></div>'
          : "";

        const progressStripHtml = dlg
          ? '<div class="dlg-progress">' +
              '<div class="dlg-steps">' +
                '<span class="dlg-step-pill" data-step-ind="1">1. Diagnose</span>' +
                '<span class="dlg-step-sep">&rarr;</span>' +
                '<span class="dlg-step-pill" data-step-ind="2">2. Derive + Simulation</span>' +
                '<span class="dlg-step-sep">&rarr;</span>' +
                '<span class="dlg-step-pill" data-step-ind="3">3. Apply &amp; Check</span>' +
              "</div>" +
              '<button type="button" class="dlg-util-btn" data-dlg-toggle="1">' + (cardStep >= 3 ? "Restart dialogue" : "Show all turns") + "</button>" +
            "</div>"
          : "";

        row.innerHTML =
          '<div class="concept-article">' +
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
              progressStripHtml +
              turn1Html +
            "</div>" +
            '<div class="dlg-turn" data-turn-panel="2"' + (cardStep < 2 ? " hidden" : "") + ">" +
              '<div class="tutor-msg derive-msg">' +
                '<span class="speaker-tag">Tutor · Mechanism &amp; Formula</span>' +
                '<p class="concept-line">' + formatMathProse(c.mechanism) + "</p>" +
                mathOrSteps +
              "</div>" +
              '<figure class="concept-sim"></figure>' +
              turn2ProbeHtml +
            "</div>" +
            '<div class="dlg-turn concept-foot" data-turn-panel="3"' + (cardStep < 3 ? " hidden" : "") + ">" +
              '<div class="tutor-msg apply-msg">' +
                '<span class="speaker-tag teal">Tutor · Worked Case</span>' +
                '<p class="example-line">' + formatMathProse(c.example) + "</p>" +
              "</div>" +
              '<details class="socratic-details">' +
                '<summary class="socratic-summary">Your Turn (Transfer Check): ' + formatMathProse(c.check_q) + "</summary>" +
                '<div class="socratic-body">' +
                  '<p class="socratic-ans"><strong>Tutor:</strong> ' + formatMathProse(c.check_a) + "</p>" +
                  '<div class="check-actions">' +
                    '<button type="button" class="check-done-btn' + (isDone ? " is-done" : "") + '" data-done-id="' + esc(c.id) + '">' + (isDone ? "Completed \u2713" : "Got it - Mark Done") + "</button>" +
                    '<button type="button" class="next-lesson-btn" data-next-mod="' + esc(mod.id) + '" data-next-idx="' + (cIdx + 1) + '">' + (cIdx + 1 < filteredConcepts.length ? "Next Lesson &rarr;" : "Go to Stage Checkpoint &rarr;") + "</button>" +
                  "</div>" +
                "</div>" +
              "</details>" +
              tradeoffHtml +
            "</div>" +
          "</div>";

        const simMount = row.querySelector(".concept-sim");

        function mountSimIfNeeded() {
          if (simMounted || !window.CourseAnimations || !simMount) return;
          simMounted = true;
          window.CourseAnimations.mountConceptSim(c, simMount, {
            observed: !!progress.observedSims[c.id],
            onObserve: function () {
              if (!progress.observedSims[c.id]) {
                progress.observedSims[c.id] = true;
                try { localStorage.setItem(STORE_KEY, JSON.stringify(progress)); } catch (_) {}
              }
            }
          });
        }

        function syncTurnUI() {
          const t2 = row.querySelector('[data-turn-panel="2"]');
          const t3 = row.querySelector('[data-turn-panel="3"]');
          const simCue = row.querySelector('[data-sim-cue="1"]');
          if (t2) t2.hidden = cardStep < 2;
          if (t3) t3.hidden = cardStep < 3;
          if (simCue) simCue.hidden = cardStep >= 2;
          if (cardStep >= 2) mountSimIfNeeded();
          row.querySelectorAll("[data-step-ind]").forEach(function (el) {
            const sn = parseInt(el.dataset.stepInd, 10);
            el.classList.toggle("active", sn === cardStep);
            el.classList.toggle("done", sn < cardStep || (sn === 3 && !!progress.doneConcepts[c.id]));
          });
          const openSimBtn = row.querySelector("[data-open-sim]");
          if (openSimBtn) {
            openSimBtn.addEventListener("click", function () {
              cardStep = Math.max(cardStep, 2);
              progress.dialogueStep[c.id] = cardStep;
              try { localStorage.setItem(STORE_KEY, JSON.stringify(progress)); } catch (_) {}
              syncTurnUI();
            });
          }

          const utilBtn = row.querySelector("[data-dlg-toggle]");
          if (utilBtn) utilBtn.textContent = cardStep >= 3 ? "Restart dialogue" : "Show all turns";
        }

        function renderReply(turnKey, choiceObj, nextTurn) {
          const box = row.querySelector('[data-reply-for="' + turnKey + '"]');
          if (!box || !choiceObj) return;
          box.hidden = false;
          box.className = "dlg-reply" + (choiceObj.ok ? "" : " is-trap");
          const speaker = choiceObj.ok
            ? '<span class="speaker-tag teal">Tutor · Good Instinct</span><br/>'
            : '<span class="speaker-tag">Tutor · Look Closer</span><br/>';
          let foot = "";
          if (!choiceObj.ok && cardStep < nextTurn) {
            foot =
              '<div class="dlg-reply-foot">' +
                '<span class="dlg-locked-hint">Try another choice above, or </span>' +
                '<button type="button" class="dlg-skip-link" data-unlock="' + nextTurn + '">unlock Turn ' + nextTurn + " anyway &rarr;</button>" +
              "</div>";
          }
          box.innerHTML = speaker + formatMathProse(choiceObj.reply) + foot;
          const skipBtn = box.querySelector("[data-unlock]");
          if (skipBtn) {
            skipBtn.addEventListener("click", function () {
              cardStep = Math.max(cardStep, parseInt(skipBtn.dataset.unlock, 10));
              progress.dialogueStep[c.id] = cardStep;
              try { localStorage.setItem(STORE_KEY, JSON.stringify(progress)); } catch (_) {}
              syncTurnUI();
            });
          }
        }

        if (dlg) {
          row.querySelectorAll(".dlg-choice").forEach(function (btn) {
            btn.addEventListener("click", function () {
              const turnKey = btn.dataset.turn;
              const idx = parseInt(btn.dataset.idx, 10);
              const list = turnKey === "1" ? (dlg.choices || []) : (dlg.q2_choices || []);
              const ch = list[idx];
              if (!ch) return;
              const nextTurn = turnKey === "1" ? 2 : 3;
              row.querySelectorAll('.dlg-choice[data-turn="' + turnKey + '"]').forEach(function (b) {
                b.classList.remove("picked-ok", "picked-trap");
              });
              btn.classList.add(ch.ok ? "picked-ok" : "picked-trap");
              if (turnKey === "1") progress.dialoguePick1[c.id] = idx;
              else progress.dialoguePick2[c.id] = idx;
              if (ch.ok && cardStep < nextTurn) {
                cardStep = nextTurn;
                progress.dialogueStep[c.id] = cardStep;
              }
              try { localStorage.setItem(STORE_KEY, JSON.stringify(progress)); } catch (_) {}
              updateMasteryBar();
              renderReply(turnKey, ch, nextTurn);
              syncTurnUI();
            });
          });

          const openSimBtn = row.querySelector("[data-open-sim]");
          if (openSimBtn) {
            openSimBtn.addEventListener("click", function () {
              cardStep = Math.max(cardStep, 2);
              progress.dialogueStep[c.id] = cardStep;
              try { localStorage.setItem(STORE_KEY, JSON.stringify(progress)); } catch (_) {}
              syncTurnUI();
            });
          }

          const utilBtn = row.querySelector("[data-dlg-toggle]");
          if (utilBtn) {
            utilBtn.addEventListener("click", function () {
              if (cardStep >= 3) {
                cardStep = 1;
                delete progress.dialogueStep[c.id];
                delete progress.dialoguePick1[c.id];
                delete progress.dialoguePick2[c.id];
                row.querySelectorAll(".dlg-choice").forEach(function (b) { b.classList.remove("picked-ok", "picked-trap"); });
                row.querySelectorAll(".dlg-reply").forEach(function (r) { r.hidden = true; });
              } else {
                cardStep = 3;
                progress.dialogueStep[c.id] = 3;
              }
              try { localStorage.setItem(STORE_KEY, JSON.stringify(progress)); } catch (_) {}
              syncTurnUI();
            });
          }

          if (typeof p1 === "number" && dlg.choices && dlg.choices[p1]) {
            renderReply("1", dlg.choices[p1], 2);
          }
          if (typeof p2 === "number" && dlg.q2_choices && dlg.q2_choices[p2]) {
            renderReply("2", dlg.q2_choices[p2], 3);
          }
        }

        row.querySelectorAll('[data-done-id="' + c.id + '"]').forEach(function (btn) {
          btn.addEventListener("click", function () {
            const next = btn.classList.contains("check-done-btn") ? true : !progress.doneConcepts[c.id];
            setConceptDone(c.id, next);
            if (next && cardStep < 3) {
              cardStep = 3;
              progress.dialogueStep[c.id] = 3;
              syncTurnUI();
            }
          });
        });

        const nextLessonBtn = row.querySelector(".next-lesson-btn");
        if (nextLessonBtn) {
          nextLessonBtn.addEventListener("click", function () {
            const nextIdx = parseInt(nextLessonBtn.dataset.nextIdx, 10);
            if (viewMode === "lesson") {
              activeCardIdx = nextIdx;
              renderConcepts();
              renderRoadmap();
              window.scrollTo({ top: 0, behavior: "smooth" });
            } else if (nextIdx < filteredConcepts.length) {
              const targetId = "card-" + filteredConcepts[nextIdx].id.replace(/[^a-z0-9]/gi, "-");
              const el = document.getElementById(targetId);
              if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
            } else {
              const cp = document.getElementById("cp-" + mod.id);
              if (cp) cp.scrollIntoView({ behavior: "smooth", block: "start" });
            }
          });
        }

        listEl.appendChild(row);
        syncTurnUI();
      });

      if (!q && (!isSingleCard || showCheckpointInLesson) && (mod.quiz || mod.bug_lab)) {
        sec.appendChild(buildCheckpointSection(mod, mIdx));
      }

      // Stage Complete reward banner when quiz + bug lab solved
      if (!q) {
        ensureStageCompleteBanner(sec, mod, mIdx);
      }

      // Bottom Navigation (Lesson step in 1-Card mode, or Stage step in Stage mode)
      if (!q && isSingleCard) {
        const nav = document.createElement("div");
        nav.className = "stage-nav-row";
        const prevBtn = activeCardIdx > 0
          ? '<button type="button" class="act-btn lesson-step-nav" data-delta="-1">&larr; Previous</button>'
          : (siteData.modules[mIdx - 1] ? '<button type="button" class="act-btn stage-step-nav" data-go="' + siteData.modules[mIdx - 1].id + '">&larr; Stage ' + siteData.modules[mIdx - 1].step_num + "</button>" : "<span></span>");
        const nextBtn = activeCardIdx < filteredConcepts.length
          ? '<button type="button" class="act-btn primary lesson-step-nav" data-delta="1">' + (activeCardIdx === filteredConcepts.length - 1 ? "Go to Stage Checkpoint &rarr;" : "Next Card &rarr;") + "</button>"
          : (siteData.modules[mIdx + 1] ? '<button type="button" class="act-btn primary stage-step-nav" data-go="' + siteData.modules[mIdx + 1].id + '">Next: Stage ' + siteData.modules[mIdx + 1].step_num + " &rarr;</button>" : "<span></span>");
        nav.innerHTML = prevBtn + '<span class="prov-cite">Step ' + (Math.min(activeCardIdx, filteredConcepts.length) + 1) + " of " + (filteredConcepts.length + 1) + " (use &larr; / &rarr; keys)</span>" + nextBtn;
        nav.querySelectorAll(".lesson-step-nav").forEach(function (b) {
          b.addEventListener("click", function () {
            activeCardIdx = Math.max(0, Math.min(filteredConcepts.length, activeCardIdx + parseInt(b.dataset.delta, 10)));
            renderConcepts();
            renderRoadmap();
            window.scrollTo({ top: 0, behavior: "smooth" });
          });
        });
        sec.appendChild(nav);
      } else if (!q && viewMode === "stage") {
        const nav = document.createElement("div");
        nav.className = "stage-nav-row";
        const prevMod = siteData.modules[mIdx - 1];
        const nextMod = siteData.modules[mIdx + 1];
        nav.innerHTML =
          (prevMod ? '<button type="button" class="act-btn stage-step-nav" data-go="' + prevMod.id + '">&larr; Stage ' + prevMod.step_num + ": " + esc(prevMod.title) + "</button>" : "<span></span>") +
          (nextMod ? '<button type="button" class="act-btn primary stage-step-nav" data-go="' + nextMod.id + '">Next: Stage ' + nextMod.step_num + ": " + esc(nextMod.title) + " &rarr;</button>" : "<span></span>");
        sec.appendChild(nav);
      }

      sec.querySelectorAll(".stage-step-nav").forEach(function (b) {
        b.addEventListener("click", function () {
          activeStageId = b.dataset.go;
          activeCardIdx = 0;
          renderConcepts();
          renderRoadmap();
          updateMasteryBar();
          window.scrollTo({ top: 0, behavior: "smooth" });
        });
      });
    });

    setupScrollSpy();
  }

  function switchTab(target) {
    document.querySelectorAll(".tab-btn").forEach(function (b) {
      b.classList.toggle("active", b.dataset.tab === target);
    });
    document.querySelectorAll(".tab-panel").forEach(function (p) {
      const match = p.id === "tab-" + target;
      p.classList.toggle("active", match);
      p.hidden = !match;
    });
    computeGRT();
    fitTables();
  }

  function jumpToStage(stageId, conceptId) {
    if (!siteData) return;
    activeStageId = stageId || "m01";
    activeCardIdx = 0;
    if (viewMode === "all" || viewMode === "part2") viewMode = "stage";
    switchTab("concepts");
    setViewMode(viewMode);
    if (conceptId) {
      const cardId = "card-" + conceptId.replace(/[^a-z0-9]/gi, "-");
      const el = document.getElementById(cardId);
      if (el) {
        setTimeout(function () { el.scrollIntoView({ behavior: "smooth", block: "start" }); }, 60);
        return;
      }
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function stageLabel(stageId) {
    if (!siteData) return "Stage";
    const m = siteData.modules.find(function (x) { return x.id === stageId; });
    return m ? "Stage " + m.step_num : "Stage";
  }

  function trackBadge(part) {
    return part === "part2"
      ? '<span class="track-pill ex2">Exam 2 Core</span>'
      : '<span class="track-pill ex1">Exam 1</span>';
  }

  function updateTabStats() {
    if (!siteData) return;
    const lecTotal = siteData.lectures.length;
    const lecDone = siteData.lectures.filter(function (l) { return progress.studiedLectures[l.id]; }).length;
    const elLec = document.getElementById("lec-stat");
    const barLec = document.getElementById("lec-bar");
    if (elLec) elLec.textContent = lecDone + " / " + lecTotal;
    if (barLec) barLec.style.width = (lecTotal ? Math.round((lecDone / lecTotal) * 100) : 0) + "%";

    const hwTotal = siteData.homeworks.length;
    const hwDone = siteData.homeworks.filter(function (h) { return progress.doneHomeworks[h.id]; }).length;
    const elHw = document.getElementById("hw-stat");
    const barHw = document.getElementById("hw-bar");
    if (elHw) elHw.textContent = hwDone + " / " + hwTotal;
    if (barHw) barHw.style.width = (hwTotal ? Math.round((hwDone / hwTotal) * 100) : 0) + "%";

    const qPassed = Object.keys(progress.passedQuizzes).filter(function (k) { return progress.passedQuizzes[k]; }).length;
    const bSolved = Object.keys(progress.solvedBugs).filter(function (k) { return progress.solvedBugs[k]; }).length;
    const elQz = document.getElementById("qz-stat");
    const elQl = document.getElementById("qz-labs");
    const barQz = document.getElementById("qz-bar");
    if (elQz) elQz.textContent = qPassed + " / 10";
    if (elQl) elQl.textContent = bSolved + " / 10";
    if (barQz) barQz.style.width = Math.round(((qPassed + bSolved) / 20) * 100) + "%";

    const exTotal = siteData.class_exercises.length;
    const exDone = siteData.class_exercises.filter(function (e) { return progress.doneExercises[e.id]; }).length;
    const elEx = document.getElementById("ex-stat");
    const barEx = document.getElementById("ex-bar");
    if (elEx) elEx.textContent = exDone + " / " + exTotal;
    if (barEx) barEx.style.width = (exTotal ? Math.round((exDone / exTotal) * 100) : 0) + "%";
  }

  function renderExam2MockArena() {
    const arena = document.getElementById("exam2-mock-arena");
    const closeBtn = document.getElementById("close-mock-btn");
    const launchBtn = document.getElementById("launch-exam2-mock-btn");
    if (!arena || !siteData) return;
    arena.hidden = !exam2MockOpen;
    if (closeBtn) closeBtn.hidden = !exam2MockOpen;
    if (launchBtn) launchBtn.textContent = exam2MockOpen ? "Exam 2 Mock Simulator Open" : "Launch Exam 2 Mock Simulator (Stages 6\u201310)";
    if (!exam2MockOpen) {
      arena.innerHTML = "";
      return;
    }
    arena.innerHTML =
      '<div class="mock-arena-head">' +
        '<div><p class="cp-kicker">Exam 2 Live Simulator · Stages 6 to 10 (10 Zero-Partial-Credit Qs + 5 Bug Labs)</p>' +
        '<h3 class="mock-arena-title">Full Exam 2 Practice Sheet</h3></div>' +
      "</div>";
    siteData.modules.forEach(function (mod, mIdx) {
      if (mod.part !== "part2") return;
      const box = document.createElement("div");
      box.className = "mock-stage-block";
      box.innerHTML = '<h4 class="mock-stage-h4">Stage ' + mod.step_num + ": " + esc(mod.title) + "</h4>";
      box.appendChild(buildCheckpointSection(mod, mIdx));
      arena.appendChild(box);
    });
  }

  function renderLectures() {
    if (!siteData) return;
    const f = tabFilters.lectures;
    const q = tabSearch.lectures.trim().toLowerCase();
    const host = document.getElementById("lectures-list");
    if (!host) return;
    const rows = siteData.lectures.filter(function (l) {
      if (f !== "all" && l.part !== f) return false;
      if (!q) return true;
      return (l.title + " " + l.provenance + " " + l.takeaway + " " + l.week).toLowerCase().indexOf(q) !== -1;
    });
    if (!rows.length) {
      host.innerHTML = '<p class="empty-row">No lectures match this filter.</p>';
      return;
    }
    const groups = [
      { key: "part1", heading: "Part 1 · Classical NLP Foundations (Weeks 1\u20135)" },
      { key: "part2", heading: "Part 2 · Exam 2 Core: Neural Nets, Attention & LLMs (Weeks 7\u201312)" }
    ];
    let html = "";
    groups.forEach(function (g) {
      const items = rows.filter(function (l) { return l.part === g.key; });
      if (!items.length) return;
      html += '<h3 class="stream-group-h3">' + g.heading + "</h3>";
      html += items.map(function (l) {
        const studied = !!progress.studiedLectures[l.id];
        const pgBadge = l.pages > 0 ? '<span class="page-pill">' + l.pages + " slides</span>" : "";
        const provClean = l.provenance.replace(/^Blackboard deck uncollected\s*\|\s*/i, "");
        return (
          '<article class="stream-item' + (studied ? " is-complete" : "") + '" data-row-id="' + esc(l.id) + '">' +
            '<div class="stream-body">' +
              '<div class="stream-kicker">' + esc(l.week) + " · " + trackBadge(l.part) + pgBadge + "</div>" +
              '<h4 class="stream-title">' + esc(l.title) + "</h4>" +
              '<p class="stream-desc">' + renderRichText(l.takeaway) + "</p>" +
              '<p class="stream-meta"><strong>Readings &amp; Repo:</strong> ' + renderRichText(provClean) + "</p>" +
            "</div>" +
            '<div class="stream-actions">' +
              '<button type="button" class="act-btn primary jump-stage-btn" data-stage="' + esc(l.stage_id) + '">Study ' + esc(stageLabel(l.stage_id)) + " &rarr;</button>" +
              '<div class="stream-links">' +
                '<button type="button" class="text-btn tab-check-btn' + (studied ? " is-done-txt" : "") + '" data-check-kind="lec" data-check-id="' + esc(l.id) + '">' + (studied ? "\u2713 Studied" : "Mark studied") + "</button>" +
                '<span class="dot-sep">&middot;</span>' +
                '<a class="prov-link" href="' + esc(l.github_url) + '" target="_blank" rel="noopener">GitHub Repo</a>' +
                '<span class="dot-sep">&middot;</span>' +
                '<button type="button" class="text-btn fb-trigger" data-item-id="' + esc(l.id) + '" data-item-title="' + esc(l.title) + '" data-item-prov="' + esc(l.provenance) + '">Feedback</button>' +
              "</div>" +
            "</div>" +
          "</article>"
        );
      }).join("");
    });
    host.innerHTML = html;
  }

  function renderHomeworks() {
    if (!siteData) return;
    const f = tabFilters.homeworks;
    const q = tabSearch.homeworks.trim().toLowerCase();
    const host = document.getElementById("homeworks-list");
    if (!host) return;
    const rows = siteData.homeworks.filter(function (h) {
      if (f !== "all" && h.part !== f) return false;
      if (!q) return true;
      return (h.title + " " + h.artifacts + " " + h.pipeline + " " + h.pitfall).toLowerCase().indexOf(q) !== -1;
    });
    if (!rows.length) {
      host.innerHTML = '<p class="empty-row">No homeworks match this filter.</p>';
      return;
    }
    const groups = [
      { key: "part1", heading: "Part 1 Assignments (HW 1\u20135)" },
      { key: "part2", heading: "Part 2 · Exam 2 Core Assignments (HW 6\u20139)" }
    ];
    let html = "";
    groups.forEach(function (g) {
      const items = rows.filter(function (h) { return h.part === g.key; });
      if (!items.length) return;
      html += '<h3 class="stream-group-h3">' + g.heading + "</h3>";
      html += items.map(function (h) {
        const done = !!progress.doneHomeworks[h.id];
        const refClean = h.artifacts.replace(/^Uncollected\s*\((.+)\)$/i, "$1");
        return (
          '<article class="stream-item' + (done ? " is-complete" : "") + '" data-row-id="' + esc(h.id) + '">' +
            '<div class="stream-body">' +
              '<div class="stream-kicker">' + trackBadge(h.part) + '<span class="stream-ref-inline">' + renderRichText(refClean) + "</span></div>" +
              '<h4 class="stream-title">' + esc(h.title) + "</h4>" +
              '<p class="stream-desc"><strong>What you build:</strong> ' + renderRichText(h.pipeline) + "</p>" +
              '<details class="trap-reveal stream-trap">' +
                '<summary class="trap-summary">Bug Shield: predict the silent grading trap before opening &rarr;</summary>' +
                '<p class="trap-body">' + renderRichText(h.pitfall) + "</p>" +
              "</details>" +
            "</div>" +
            '<div class="stream-actions">' +
              '<button type="button" class="act-btn primary jump-stage-btn" data-stage="' + esc(h.stage_id) + '" data-concept="' + esc(h.concept_id || "") + '">Prerequisite Lesson &rarr;</button>"' +
              '<div class="stream-links">' +
                '<button type="button" class="text-btn tab-check-btn' + (done ? " is-done-txt" : "") + '" data-check-kind="hw" data-check-id="' + esc(h.id) + '">' + (done ? "\u2713 Completed" : "Mark done") + "</button>" +
                '<span class="dot-sep">&middot;</span>' +
                '<a class="prov-link" href="' + esc(jafariUrl(h.github_path || "")) + '" target="_blank" rel="noopener">Starter Code</a>' +
                '<span class="dot-sep">&middot;</span>' +
                '<button type="button" class="text-btn fb-trigger" data-item-id="' + esc(h.id) + '" data-item-title="' + esc(h.title) + '" data-item-prov="' + esc(h.artifacts) + '">Feedback</button>' +
              "</div>" +
            "</div>" +
          "</article>"
        );
      }).join("");
    });
    host.innerHTML = html.replace(/Prerequisite Lesson &rarr;<\/button>"/g, "Prerequisite Lesson &rarr;</button>");
  }

  function renderQuizzes() {
    if (!siteData) return;
    const f = tabFilters.quizzes;
    const host = document.getElementById("quizzes-list");
    if (!host) return;
    const rows = siteData.quizzes.filter(function (q) {
      return f === "all" || q.part === f;
    });
    host.innerHTML = "";
    const groups = [
      { key: "part1", heading: "Part 1 Assessments (Quizzes 1\u20133 & Exam 1)" },
      { key: "part2", heading: "Part 2 · Exam 2 Core Assessments (Quizzes 4\u20138 & Exam 2)" }
    ];
    groups.forEach(function (g) {
      const items = rows.filter(function (q) { return q.part === g.key; });
      if (!items.length) return;
      const gh = document.createElement("h3");
      gh.className = "stream-group-h3";
      gh.textContent = g.heading;
      host.appendChild(gh);

      items.forEach(function (q) {
        const mod = siteData.modules.find(function (m) { return m.id === q.stage_id; });
        const passed = mod && progress.passedQuizzes[mod.id] && progress.solvedBugs[mod.id];
        const isExam2 = q.id === "exam-2";
        const isOpen = openQuizDrillRowId === q.id;
        const drillBtnLabel = isExam2
          ? "Open Exam 2 Mock"
          : (isOpen ? "Hide Live Drill" : (passed ? "Practice Again \u2713" : "Practice Live Drill"));

        const art = document.createElement("article");
        art.className = "stream-item" + (passed ? " is-complete" : "");
        art.dataset.rowId = q.id;
        art.innerHTML =
          '<div class="stream-body">' +
            '<div class="stream-kicker">' + esc(q.week) + " · " + trackBadge(q.part) + (passed ? '<span class="page-pill done-pill">Mastered \u2713</span>' : "") + "</div>" +
            '<h4 class="stream-title">' + esc(q.title) + "</h4>" +
            '<p class="stream-desc">' + renderRichText(q.format) + "</p>" +
            '<details class="trap-reveal stream-trap">' +
              '<summary class="trap-summary">Test yourself: reveal recurring exam trap &rarr;</summary>' +
              '<p class="trap-body">' + renderRichText(q.traps) + "</p>" +
            "</details>" +
          "</div>" +
          '<div class="stream-actions">' +
            '<button type="button" class="act-btn ' + (isOpen || passed ? "is-done" : "primary") + ' launch-quiz-drill-btn" data-qid="' + esc(q.id) + '" data-stage="' + esc(q.stage_id) + '">' + drillBtnLabel + "</button>" +
            '<div class="stream-links">' +
              '<button type="button" class="text-btn jump-stage-btn" data-stage="' + esc(q.stage_id) + '">Review ' + esc(stageLabel(q.stage_id)) + " &rarr;</button>" +
              '<span class="dot-sep">&middot;</span>' +
              '<button type="button" class="text-btn fb-trigger" data-item-id="' + esc(q.id) + '" data-item-title="' + esc(q.title) + '" data-item-prov="' + esc(q.artifacts) + '">Feedback</button>' +
            "</div>" +
          "</div>";
        host.appendChild(art);

        if (isOpen && !isExam2) {
          const mIdx = siteData.modules.findIndex(function (m) { return m.id === q.stage_id; });
          if (mIdx >= 0) {
            const box = document.createElement("div");
            box.className = "inline-drill-row inline-drill-wrap";
            box.appendChild(buildCheckpointSection(siteData.modules[mIdx], mIdx));
            host.appendChild(box);
          }
        }
      });
    });
  }

  function renderExercises() {
    if (!siteData) return;
    const f = tabFilters.exercises;
    const q = tabSearch.exercises.trim().toLowerCase();
    const host = document.getElementById("exercises-list");
    if (!host) return;
    const rows = siteData.class_exercises.filter(function (ex) {
      if (f !== "all" && ex.part !== f) return false;
      if (!q) return true;
      return (ex.module + " " + ex.title + " " + ex.signature + " " + ex.transfer).toLowerCase().indexOf(q) !== -1;
    });
    if (!rows.length) {
      host.innerHTML = '<p class="empty-row">No lab scripts match this search.</p>';
      return;
    }
    const groups = [
      { key: "part1", heading: "Part 1 · Classical NLP Lab Scripts" },
      { key: "part2", heading: "Part 2 · Exam 2 Core PyTorch, HuggingFace & Graph Labs" }
    ];
    let html = "";
    groups.forEach(function (g) {
      const items = rows.filter(function (ex) { return ex.part === g.key; });
      if (!items.length) return;
      html += '<h3 class="stream-group-h3">' + g.heading + "</h3>";
      html += items.map(function (ex) {
        const done = !!progress.doneExercises[ex.id];
        return (
          '<article class="stream-item' + (done ? " is-complete" : "") + '" data-row-id="' + esc(ex.id) + '">' +
            '<div class="stream-body">' +
              '<div class="stream-kicker">' + trackBadge(ex.part) + '<span class="page-pill">' + esc(ex.module) + "</span></div>" +
              '<h4 class="stream-title"><code>' + esc(ex.title) + "</code></h4>" +
              '<p class="stream-desc">' + renderRichText(ex.transfer) + "</p>" +
              '<p class="stream-meta"><strong>Core APIs:</strong> ' + renderRichText(ex.signature) + "</p>" +
            "</div>" +
            '<div class="stream-actions">' +
              '<button type="button" class="act-btn primary jump-stage-btn" data-stage="' + esc(ex.stage_id) + '">Study ' + esc(stageLabel(ex.stage_id)) + " &rarr;</button>" +
              '<div class="stream-links">' +
                '<button type="button" class="text-btn tab-check-btn' + (done ? " is-done-txt" : "") + '" data-check-kind="ex" data-check-id="' + esc(ex.id) + '">' + (done ? "\u2713 Practiced" : "Mark practiced") + "</button>" +
                '<span class="dot-sep">&middot;</span>' +
                '<a class="prov-link" href="' + esc(ex.github_url) + '" target="_blank" rel="noopener">Open Script</a>' +
                '<span class="dot-sep">&middot;</span>' +
                '<button type="button" class="text-btn fb-trigger" data-item-id="' + esc(ex.id) + '" data-item-title="' + esc(ex.title) + '" data-item-prov="' + esc(ex.repo_rel_path) + '">Feedback</button>' +
              "</div>" +
            "</div>" +
          "</article>"
        );
      }).join("");
    });
    host.innerHTML = html;
  }

  function renderTables() {
    if (!siteData) return;
    renderLectures();
    renderHomeworks();
    renderQuizzes();
    renderExercises();
    renderExam2MockArena();
    updateTabStats();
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

  function setViewMode(mode) {
    viewMode = mode;
    document.querySelectorAll(".filter-btn").forEach(function (b) {
      b.classList.toggle("active", b.dataset.part === mode);
    });
    renderConcepts();
    renderRoadmap();
    updateMasteryBar();
  }

  function wireInteractions() {
    document.getElementById("main-tabs").addEventListener("click", function (ev) {
      const btn = ev.target.closest(".tab-btn");
      if (!btn) return;
      switchTab(btn.dataset.tab);
    });

    // Tab filter pills (Lectures, Homeworks, Quizzes, Exercises)
    document.querySelectorAll(".tab-pills").forEach(function (group) {
      group.addEventListener("click", function (ev) {
        const pill = ev.target.closest(".tab-pill");
        if (!pill) return;
        const kind = group.dataset.tabFilter;
        tabFilters[kind] = pill.dataset.val;
        group.querySelectorAll(".tab-pill").forEach(function (p) {
          p.classList.toggle("active", p === pill);
        });
        if (kind === "lectures") renderLectures();
        else if (kind === "homeworks") renderHomeworks();
        else if (kind === "quizzes") renderQuizzes();
        else if (kind === "exercises") renderExercises();
        fitTables();
      });
    });

    [
      ["lec-search", "lectures", renderLectures],
      ["hw-search", "homeworks", renderHomeworks],
      ["ex-search", "exercises", renderExercises]
    ].forEach(function (cfg) {
      const el = document.getElementById(cfg[0]);
      if (!el) return;
      el.addEventListener("input", function () {
        tabSearch[cfg[1]] = el.value;
        cfg[2]();
        fitTables();
      });
    });

    const mockBtn = document.getElementById("launch-exam2-mock-btn");
    const closeMockBtn = document.getElementById("close-mock-btn");
    if (mockBtn) {
      mockBtn.addEventListener("click", function () {
        exam2MockOpen = !exam2MockOpen;
        renderExam2MockArena();
      });
    }
    if (closeMockBtn) {
      closeMockBtn.addEventListener("click", function () {
        exam2MockOpen = false;
        renderExam2MockArena();
      });
    }

    // Delegated clicks for Study Stage ->, Mark Studied/Done/Practiced, and Inline Quiz Practice Drill
    document.body.addEventListener("click", function (ev) {
      const jumpBtn = ev.target.closest(".jump-stage-btn");
      if (jumpBtn) {
        jumpToStage(jumpBtn.dataset.stage, jumpBtn.dataset.concept || "");
        return;
      }
      const chkBtn = ev.target.closest(".tab-check-btn");
      if (chkBtn) {
        const kind = chkBtn.dataset.checkKind;
        const id = chkBtn.dataset.checkId;
        const map = kind === "lec" ? progress.studiedLectures : (kind === "hw" ? progress.doneHomeworks : progress.doneExercises);
        if (map[id]) delete map[id];
        else map[id] = true;
        saveProgress();
        if (kind === "lec") renderLectures();
        else if (kind === "hw") renderHomeworks();
        else renderExercises();
        return;
      }
      const drillBtn = ev.target.closest(".launch-quiz-drill-btn");
      if (drillBtn) {
        const qid = drillBtn.dataset.qid;
        if (qid === "exam-2") {
          exam2MockOpen = true;
          renderExam2MockArena();
          const arena = document.getElementById("exam2-mock-arena");
          if (arena) arena.scrollIntoView({ behavior: "smooth", block: "start" });
        } else {
          openQuizDrillRowId = openQuizDrillRowId === qid ? null : qid;
          renderQuizzes();
        }
      }
    });

    // Sidebar delegation: stage click + nested lesson click
    const strip = document.getElementById("roadmap-strip");
    if (strip) {
      strip.addEventListener("click", function (ev) {
        const lessonBtn = ev.target.closest(".rail-link");
        if (lessonBtn) {
          const modId = lessonBtn.dataset.jumpMod;
          const idx = parseInt(lessonBtn.dataset.jumpIdx, 10);
          const anchor = lessonBtn.dataset.jumpAnchor;
          activeStageId = modId;
          activeCardIdx = idx;
          if (viewMode === "lesson") {
            renderConcepts();
            renderRoadmap();
            window.scrollTo({ top: 0, behavior: "smooth" });
          } else {
            const el = document.getElementById(anchor);
            if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
          }
          return;
        }
        const stageBtn = ev.target.closest(".road-item");
        if (!stageBtn) return;
        activeStageId = stageBtn.dataset.mod;
        activeCardIdx = 0;
        if (viewMode === "all" || viewMode === "part2") viewMode = "stage";
        setViewMode(viewMode);
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    }

    const sprintBtn = document.getElementById("exam2-sprint-btn");
    if (sprintBtn) {
      sprintBtn.addEventListener("click", function () {
        activeStageId = "m06";
        activeCardIdx = 0;
        setViewMode("stage");
        window.scrollTo({ top: 0, behavior: "smooth" });
      });
    }

    const socraticBtn = document.getElementById("socratic-mode-btn");
    if (socraticBtn) {
      socraticBtn.addEventListener("click", function () {
        socraticGuided = !socraticGuided;
        socraticBtn.textContent = socraticGuided ? "Socratic: Guided" : "Full Notes: Open";
        socraticBtn.classList.toggle("is-done", socraticGuided);
        renderConcepts();
      });
    }

    const focusBtn = document.getElementById("focus-mode-btn");
    if (focusBtn) {
      focusBtn.addEventListener("click", function () {
        setViewMode(viewMode === "all" ? "stage" : "all");
      });
    }

    const resetBtn = document.getElementById("reset-progress-btn");
    if (resetBtn) {
      resetBtn.addEventListener("click", function () {
        progress = {
          doneConcepts: {},
          passedQuizzes: {},
          solvedBugs: {},
          observedSims: {},
          dialogueStep: {},
          dialoguePick1: {},
          dialoguePick2: {},
          studiedLectures: {},
          doneHomeworks: {},
          doneExercises: {}
        };
        openQuizDrillRowId = null;
        exam2MockOpen = false;
        saveProgress();
        renderConcepts();
        renderTables();
      });
    }

    document.querySelectorAll(".filter-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        activeCardIdx = 0;
        setViewMode(btn.dataset.part);
      });
    });

    const searchEl = document.getElementById("concept-search");
    if (searchEl) {
      searchEl.addEventListener("input", function () {
        searchQuery = searchEl.value;
        renderConcepts();
        renderRoadmap();
      });
    }

    // Keyboard Left/Right navigation in 1-Card Lesson Mode
    document.addEventListener("keydown", function (ev) {
      if (viewMode !== "lesson" || searchQuery.trim()) return;
      if (ev.target && /INPUT|TEXTAREA|SELECT/.test(ev.target.tagName)) return;
      if (ev.key === "ArrowRight") {
        const next = document.querySelector(".lesson-step-nav[data-delta='1']") || document.querySelector(".stage-step-nav.primary");
        if (next) next.click();
      } else if (ev.key === "ArrowLeft") {
        const prev = document.querySelector(".lesson-step-nav[data-delta='-1']") || document.querySelector(".stage-step-nav:not(.primary)");
        if (prev) prev.click();
      }
    });

    document.body.addEventListener("click", function (ev) {
      const btn = ev.target.closest(".fb-trigger");
      if (!btn) return;
      const itemId = btn.dataset.itemId;
      const itemTitle = btn.dataset.itemTitle;
      const itemProv = btn.dataset.itemProv;

      const hostRow = btn.closest(".concept-row") || btn.closest(".stream-item") || btn.closest("tr");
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
        const foot = hostRow.querySelector(".concept-foot") || hostRow.querySelector(".stream-body") || hostRow;
        const existing = foot.querySelector(".feedback-drawer");
        if (existing) {
          existing.remove();
          return;
        }
        foot.appendChild(createFeedbackDrawer(itemId, itemTitle, itemProv));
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
    fetch("data/site_data.json?v=a35eb55162")
      .then(function (r) { return r.json(); })
      .then(function (data) {
        siteData = data;
        const syncEl = document.getElementById("meta-synced");
        if (syncEl && data.sync_meta) {
          syncEl.textContent =
            "Synced " +
            data.sync_meta.synced_date +
            " (" +
            data.sync_meta.indexed_public_refs +
            " refs, " +
            data.sync_meta.jafari_repo_files +
            " scripts)";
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
