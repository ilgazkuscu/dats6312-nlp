(function () {
  "use strict";

  const C = {
    white: "#ffffff",
    ink: "#212427",
    cardinal: "#8c1515",
    dark: "#5e0d0d",
    light: "#f4f4f2",
    rule: "#d4d4d4",
    muted: "#696969",
    blue: "#1b559b",
    teal: "#0e726e",
    amber: "#b45f06",
    coral: "#ff5b4d"
  };

  const instances = [];

  function clearAll() {
    instances.forEach(function (inst) {
      if (inst.timer) clearInterval(inst.timer);
    });
    instances.length = 0;
  }

  function cleanSvgText(s) {
    return String(s || "")
      .replace(/dc_t \/ dc_\{t-1\}/g, "\u2202c\u209C / \u2202c\u209C\u208B\u2081")
      .replace(/c_\{t-1\}/g, "c\u209C\u208B\u2081")
      .replace(/h_\{t-1\}/g, "h\u209C\u208B\u2081")
      .replace(/h_\{Tx\}/g, "h_Tx")
      .replace(/\bf_t\b/g, "f\u209C")
      .replace(/\bc_t\b/g, "c\u209C")
      .replace(/\bi_t\b/g, "i\u209C")
      .replace(/\bo_t\b/g, "o\u209C")
      .replace(/\bh_t\b/g, "h\u209C")
      .replace(/\bz_t\b/g, "z\u209C")
      .replace(/\bs_t\b/g, "s\u209C")
      .replace(/\ba_t\b/g, "a\u209C")
      .replace(/\bc_1\b/g, "c\u2081")
      .replace(/\bc_2\b/g, "c\u2082")
      .replace(/\bc_3\b/g, "c\u2083")
      .replace(/\bh_1\b/g, "h\u2081")
      .replace(/\bh_2\b/g, "h\u2082")
      .replace(/\bh_3\b/g, "h\u2083")
      .replace(/pi\(s\u209C\)/g, "\u03C0(s\u209C)")
      .replace(/h_tilde/g, "h\u0303")
      .replace(/c_tilde/g, "c\u0303")
      .replace(/phi_0/g, "\u03C6\u2080")
      .replace(/phi_j/g, "\u03C6_j")
      .replace(/phi_not/g, "\u03C6(not)")
      .replace(/\balpha\b/g, "\u03B1")
      .replace(/\bbeta\b/g, "\u03B2")
      .replace(/\bsigma\(/g, "\u03C3(")
      .replace(/\bsigma_i\b/g, "\u03C3_i")
      .replace(/\bsigma\b/g, "\u03C3")
      .replace(/\btau\b/g, "\u03C4")
      .replace(/sqrt\(d_k\)/g, "\u221Ad_k")
      .replace(/sqrt\(/g, "\u221A(")
      .replace(/f\^t/g, "f\u1D57")
      .replace(/0\.5\^t/g, "0.5\u1D57")
      .replace(/f\^9/g, "f\u2079")
      .replace(/0\.5\^9/g, "0.5\u2079")
      .replace(/d\^2/g, "d\u00B2")
      .replace(/L2\^2/g, "L2\u00B2")
      .replace(/R\^64/g, "\u211D\u2076\u2074")
      .replace(/->/g, "\u2192")
      .replace(/<=/g, "\u2264")
      .replace(/!=/g, "\u2260")
      .replace(/-inf/g, "\u2212\u221E");
  }

  function katexInline(tex) {
    if (window.katex) {
      try {
        return window.katex.renderToString(tex, { throwOnError: false, displayMode: false });
      } catch (_) {}
    }
    return esc(tex);
  }

  function formatHtmlMath(raw) {
    let s = String(raw || "");
    const tokens = [];
    function hold(tex) {
      const idx = tokens.length;
      tokens.push('<span class="sim-katex">' + katexInline(tex) + "</span>");
      return "\uE000" + idx + "\uE001";
    }
    s = s
      .replace(/f_t\s*=\s*sigma\(b_f\)/g, function () { return hold("f_t = \\sigma(b_f)"); })
      .replace(/P\(spam\)/g, function () { return hold("P(\\text{spam})"); })
      .replace(/sqrt\(d_k\)/g, function () { return hold("\\sqrt{d_k}"); })
      .replace(/\b(r_hr|r_disk|b_f|c_sub|d_k|d_v|z_0|t_0|T_max|L_k|W_0|C_D|f_t|h_t|c_t)\b/g, function (m) {
        const idx = m.indexOf("_");
        const sub = m.slice(idx + 1);
        return hold(m.slice(0, idx) + "_{" + (sub.length > 2 ? "\\text{" + sub + "}" : sub) + "}");
      })
      .replace(/\b(alpha|beta|tau|sigma)\b/g, function (_, g) {
        return hold("\\" + g);
      });
    s = esc(cleanSvgText(s));
    return s.replace(/\uE000(\d+)\uE001/g, function (_, i) { return tokens[parseInt(i, 10)]; });
  }

  function prettifySvgMarkup(svgStr) {
    return svgStr.replace(/(<text\b[^>]*>)([^<]*)(<\/text>)/g, function (_, open, txt, close) {
      return open + cleanSvgText(txt) + close;
    });
  }

  // Guided "Try this" micro-experiments + Play auto-sweep config for all 49 simulations
  const SIM_MISSIONS = {
    gpu_cost: { prompt: "Slide to 24 h/day (forgot to stop) to see how fast $50 disappears.", goal: function (s) { return s.h >= 20; }, playKey: "h", playVals: [3, 8, 16, 24] },
    gpu_batch: { prompt: "Compare B = 1 (GPU loses at 0.4x) against B = 256 (45.8x faster).", goal: function (s) { return s.B === 1 || s.B === 256; }, playKey: "B" },
    ssh_diag: { prompt: "Switch Restarted to 'no' to fix the timeout, then test key mode 644.", goal: function (s) { return s.restarted === "no" || s.key_mode === "644"; } },
    stream_ram: { prompt: "Drag Lines to 1,000k and watch readlines() hit 169 MB while streaming stays at 8 KB.", goal: function (s) { return s.k_lines >= 600; }, playKey: "k_lines", playVals: [80, 250, 500, 1000] },
    char_ngram: { prompt: "Switch n = 5 to see the typo 'refnd' drop to 0 shared n-grams.", goal: function (s) { return s.n === 5 || s.n === 3; }, playKey: "n" },
    hash_lookup: { prompt: "Jump to n = 20,000 to watch list scans explode to 15,000x slower than a set.", goal: function (s) { return s.n === 20000; }, playKey: "n" },
    counter_deque: { prompt: "Press Play to watch deque(maxlen=3) slide and TTR drop as words repeat.", goal: function (s) { return s.t >= 8; }, playKey: "t", playVals: [1, 2, 3, 4, 5, 6, 7, 8, 9] },
    cli_grader: { prompt: "Turn Refit encoder Off so the grader passes, then test Hardcoded path.", goal: function (s) { return !s.refit; } },
    tokenization: { prompt: "Switch from split to Treebank to free the glued '$2,000.' and \"n't\" tokens.", goal: function (s) { return s.mode === "Treebank"; } },
    stem_lemma: { prompt: "Switch pos to 'v' to watch 'distributing' become 'distribute' while Porter stays 'distribut'.", goal: function (s) { return s.pos === "v" || s.pos === "n"; }, playKey: "pos" },
    edit_dp: { prompt: "Raise c_sub to 2 on 'graft' to see substitution cost jump from 2 to 3.", goal: function (s) { return s.csub === 2 || s.cand === "giraffe"; } },
    cond_counts: { prompt: "Pick 'the dog sat' to watch a single unseen bigram collapse the sentence to 0.00.", goal: function (s) { return s.sent === "the dog sat"; }, playKey: "sent" },
    pos_hmm: { prompt: "Switch Context to 'Duck now' to watch the later word overturn NOUN into VERB.", goal: function (s) { return s.ctx === "Duck now"; }, playKey: "ctx" },
    dep_parse: { prompt: "Flip sentences to see identical POS tags reverse who bit whom.", goal: function (s) { return s.sent === "dog bit man"; } },
    regex_matcher: { prompt: "Switch to Matcher (OP '?') so both 'bought a smartphone' and 'buying apps' match.", goal: function (s) { return s.pat === "Matcher (OP '?')"; }, playKey: "pat" },
    ner_bio: { prompt: "Switch from IO to BIO to stop 'Alice' and 'Bob' from merging into one person.", goal: function (s) { return s.scheme === "BIO"; } },
    bow_rows: { prompt: "Switch n-grams to (1,2) so 'dog bites man' vs 'man bites dog' drops from 1.00 to 0.60.", goal: function (s) { return s.ng === "(1,2)"; } },
    tfidf_cmp: { prompt: "Step D to 40 to watch smoothed sklearn 'kite' finally overtake 'the'.", goal: function (s) { return s.D >= 40; }, playKey: "D" },
    svd_spectrum: { prompt: "Sweep rank k from 1 to 5 to watch matrix blocks grow and discarded error shrink to 0.", goal: function (s) { return s.k !== 3; }, playKey: "k", playVals: [1, 2, 3, 4, 5] },
    lsa_cos: { prompt: "Switch to k = 2 to bridge the query to d3 (1.00), then k = 5 to see literal matching return.", goal: function (s) { return s.k === 2 || s.k === 5; }, playKey: "k" },
    lda_gibbs: { prompt: "Increase \u03B2 from 0.01 to 5 to see Topic A's advantage wash out toward 50/50.", goal: function (s) { return s.beta >= 1; }, playKey: "beta" },
    nb_prior: { prompt: "Lower P(spam) to 0.05 to cross the 1/11 boundary and flip the verdict to HAM.", goal: function (s) { return s.prior <= 0.0909; }, playKey: "prior" },
    laplace_alpha: { prompt: "Test \u03B1 = 0 (unseen veto) vs \u03B1 = 10 (signal flattened toward uniform 0.01).", goal: function (s) { return s.alpha === 0 || s.alpha === 10; }, playKey: "alpha" },
    logreg_dup: { prompt: "Toggle duplicate 'new' Off and On to compare NB's jump (0.941) vs LogReg's invariance (0.800).", goal: function (s) { return !s.dup; } },
    qwk_dist: { prompt: "Sweep d from 1 to 4: Accuracy stays 0.80 while QWK plunges from 0.941 to 0.200.", goal: function (s) { return s.d === 4 || s.d === 1; }, playKey: "d" },
    shap_not: { prompt: "Switch 'not' to present to see how removing stopwords flipped a negative review positive.", goal: function (s) { return s.has_not === "present"; } },
    xor_relu: { prompt: "Toggle ReLU On to bend the 2D space and fix the (0,0) error.", goal: function (s) { return !!s.relu; } },
    backprop_chain: { prompt: "Compare depth L = 10 under sigmoid (3.8e-6 vanishing) vs ReLU (1.0).", goal: function (s) { return s.L === 10 || s.act === "ReLU"; }, playKey: "L" },
    grad_accum: { prompt: "Check Batch 2 with zero_grad Off (sign flips!) then turn zero_grad On.", goal: function (s) { return !!s.zero || s.batch === 2; }, playKey: "batch" },
    ce_double: { prompt: "Click z_0 = 100 to see double-softmax stuck forever on the 0.313 floor.", goal: function (s) { return s.z0 >= 10; }, playKey: "z0" },
    emb_bag: { prompt: "Switch Doc b between 0, 1, 2 to trace each contiguous slice inside flat_ids.", goal: function (s) { return s.b !== 1; }, playKey: "b" },
    w2v_sgns: { prompt: "Move Center idx to 2 ('sat') to compare 4 interior pairs vs 2 edge pairs.", goal: function (s) { return s.pos === 2; }, playKey: "pos", playVals: [0, 1, 2, 3, 4, 5] },
    elman_impulse: { prompt: "Switch LW to 1.5 to watch the impulse explode to 38.4 vs 0.5 fading to 0.00195.", goal: function (s) { return s.lw === 1.5 || s.lw === 0.5; }, playKey: "lw" },
    lstm_forget: { prompt: "Sweep b_f from 0 to 4 to watch 9-step cell memory climb from 0.002 to 0.849.", goal: function (s) { return s.bf === 4 || s.bf === 0; }, playKey: "bf" },
    gru_blend: { prompt: "Lower z to 0.1 to watch 9-step old-memory survival jump from 0.002 to 0.387.", goal: function (s) { return s.z === 0.1; }, playKey: "z" },
    pack_seq: { prompt: "Change Sentence 3 length to 1 to see packed vs unpacked read positions diverge.", goal: function (s) { return s.len3 === 1 || s.len3 === 3; }, playKey: "len3" },
    grad_clip: { prompt: "Switch to 'by norm' to snap the 8.1 deg rotated vector back onto the exact gradient direction.", goal: function (s) { return s.method === "by norm"; } },
    teacher_forcing: { prompt: "Toggle Teacher forcing Off to see step 2's wrong 'chien' feed into step 3.", goal: function (s) { return !s.tf; } },
    bahdanau_align: { prompt: "Press Play to watch the French decoder trace the anti-diagonal reversal across steps 1-3.", goal: function (s) { return s.step === 2 || s.step === 3; }, playKey: "step" },
    scaled_dot: { prompt: "Raise d_k to 256: unscaled max weight hits 0.94 (one-hot) while scaled stays 0.35.", goal: function (s) { return s.dk === 256; }, playKey: "dk" },
    self_attn_pe: { prompt: "Turn Positional encoding Off to watch 'dog' become 0.000 identical in both sentences.", goal: function (s) { return !s.pe; } },
    bert_electra: { prompt: "Toggle between BERT (3/20 loss) and ELECTRA (20/20 loss) on the same 3 corrupted tokens.", goal: function (s) { return s.mode === "BERT"; } },
    cls_pad_mask: { prompt: "Turn Pass attention_mask On to cut attention leaked to [PAD] from 48.6% to 0.0%.", goal: function (s) { return !!s.mask; } },
    gpt_temp: { prompt: "Compare \u03C4 = 0.3 (97.3% near-greedy) against \u03C4 = 1.5 (52.2% flat).", goal: function (s) { return s.tau === 0.3 || s.tau === 1.5; }, playKey: "tau" },
    lora_budget: { prompt: "Click r = 8 to match the worked example (0.39%), then r = 64 (3.12%).", goal: function (s) { return s.r === 8 || s.r === 64; }, playKey: "r" },
    rag_topk: { prompt: "Raise k to 6 to see 4 off-topic chunks flood the 840-token prompt.", goal: function (s) { return s.k === 6 || s.k === 1; }, playKey: "k" },
    kg_hops: { prompt: "Press Play across hops 1-4 to watch Alice reach SupplyCo at hop 2 and Bob at hop 4.", goal: function (s) { return s.hops === 2 || s.hops === 4; }, playKey: "hops" },
    gnn_smooth: { prompt: "Press Play from L = 1 to 32 to watch A and E converge into identical vectors (1.00).", goal: function (s) { return s.L >= 16; }, playKey: "L" },
    agent_loop: { prompt: "Raise T_max to 4 to pass verification, then turn Catch tool errors Off to see the T2 crash.", goal: function (s) { return s.tmax >= 4 || !s.catch; }, playKey: "tmax" }
  };

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function softmax(arr) {
    const finite = arr.filter(function (v) { return isFinite(v); });
    const m = finite.length ? Math.max.apply(null, finite) : 0;
    const exps = arr.map(function (v) { return isFinite(v) ? Math.exp(v - m) : 0; });
    const s = exps.reduce(function (a, b) { return a + b; }, 0) || 1;
    return exps.map(function (e) { return e / s; });
  }

  function sigmoid(x) {
    return 1 / (1 + Math.exp(-x));
  }

  function cosine(a, b) {
    let dot = 0, na = 0, nb = 0;
    for (let i = 0; i < a.length; i++) {
      dot += a[i] * b[i];
      na += a[i] * a[i];
      nb += b[i] * b[i];
    }
    if (na === 0 || nb === 0) return 0;
    return dot / (Math.sqrt(na) * Math.sqrt(nb));
  }

  function arrowDefs(uid) {
    return (
      "<defs>" +
        '<marker id="ai-' + uid + '" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">' +
          '<path d="M0 1 L9 5 L0 9 z" fill="' + C.ink + '"/>' +
        "</marker>" +
        '<marker id="ac-' + uid + '" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">' +
          '<path d="M0 1 L9 5 L0 9 z" fill="' + C.cardinal + '"/>' +
        "</marker>" +
        '<marker id="at-' + uid + '" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">' +
          '<path d="M0 1 L9 5 L0 9 z" fill="' + C.teal + '"/>' +
        "</marker>" +
        '<marker id="ab-' + uid + '" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">' +
          '<path d="M0 1 L9 5 L0 9 z" fill="' + C.blue + '"/>' +
        "</marker>" +
        '<marker id="am-' + uid + '" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">' +
          '<path d="M0 1 L9 5 L0 9 z" fill="' + C.muted + '"/>' +
        "</marker>" +
      "</defs>"
    );
  }

  function readoutBar(text) {
    return (
      '<line x1="14" y1="244" x2="746" y2="244" stroke="' + C.rule + '" stroke-width="1"/>' +
      '<rect x="14" y="250" width="732" height="24" fill="' + C.light + '"/>' +
      '<text x="24" y="266" font-size="10.8" font-weight="700" fill="' + C.ink + '" font-family="Menlo,monospace">' +
        esc(text) +
      "</text>"
    );
  }

  function panelTitle(x, y, text, col) {
    return '<text x="' + x + '" y="' + y + '" font-size="11" font-weight="700" fill="' + (col || C.muted) + '">' + esc(text) + "</text>";
  }

  function mountConceptSim(concept, mountEl, opts) {
    const spec = concept.sim || { type: "gpu_cost", inputs: "", knobs: [] };
    const state = {};
    (spec.knobs || []).forEach(function (k) { state[k.key] = k.init; });

    const uid = concept.id.replace(/[^a-z0-9]/gi, "");
    const mission = SIM_MISSIONS[spec.type] || null;
    const inst = { uid: uid, el: mountEl, spec: spec, state: state, timer: null, observed: !!(opts && opts.observed) };

    let controlsHtml = "";
    (spec.knobs || []).forEach(function (k) {
      if (k.kind === "range") {
        controlsHtml +=
          '<label class="sim-knob sim-range-wrap">' +
            '<span class="knob-lbl">' + formatHtmlMath(k.label) + ":</span>" +
            '<input type="range" class="sim-slider" data-key="' + esc(k.key) + '" min="' + k.min + '" max="' + k.max + '" step="' + k.step + '" value="' + k.init + '" />' +
            '<span class="sim-val" data-val-for="' + esc(k.key) + '">' + esc(k.init) + "</span>" +
          "</label>";
      } else if (k.kind === "choice") {
        controlsHtml +=
          '<div class="sim-knob sim-choice-wrap" data-key="' + esc(k.key) + '">' +
            '<span class="knob-lbl">' + formatHtmlMath(k.label) + ":</span>" +
            '<div class="sim-seg">' +
              k.options.map(function (opt) {
                const active = String(opt) === String(k.init) ? " active" : "";
                return '<button type="button" class="seg-btn' + active + '" data-key="' + esc(k.key) + '" data-val="' + esc(opt) + '">' + esc(opt) + "</button>";
              }).join("") +
            "</div>" +
          "</div>";
      } else if (k.kind === "toggle") {
        const on = !!k.init;
        controlsHtml +=
          '<button type="button" class="sim-toggle' + (on ? " active" : "") + '" data-key="' + esc(k.key) + '">' +
            esc(cleanSvgText(k.label)) + ": " + (on ? "On" : "Off") +
          "</button>";
      }
    });

    if (mission && mission.playKey) {
      controlsHtml += '<button type="button" class="sim-play-btn" aria-label="Play sequence">\u25B6 Play</button>';
    }

    const missionHtml = mission
      ? '<div class="sim-mission' + (inst.observed ? " observed" : "") + '">' +
          '<span><span class="mission-tag">Try this:</span>' + formatHtmlMath(mission.prompt) + "</span>" +
          '<span class="mission-badge">' + (inst.observed ? "Observed \u2713" : "Explore") + "</span>" +
        "</div>"
      : "";

    mountEl.innerHTML =
      '<div class="sim-header">' +
        '<span class="sim-kicker">Interactive Mechanism</span>' +
        '<div class="sim-inputs"><span class="sim-in-lbl">Inputs:</span> ' + formatHtmlMath(spec.inputs || "") + "</div>" +
      "</div>" +
      missionHtml +
      '<div class="sim-bar">' + controlsHtml + "</div>" +
      '<svg class="sim-svg" viewBox="0 0 760 280" role="img" aria-label="' + esc(concept.title) + ' interactive mechanism"></svg>';

    const svg = mountEl.querySelector(".sim-svg");
    const missionEl = mountEl.querySelector(".sim-mission");
    const badgeEl = mountEl.querySelector(".mission-badge");
    const playBtn = mountEl.querySelector(".sim-play-btn");

    function syncControlsUI() {
      (spec.knobs || []).forEach(function (k) {
        if (k.kind === "range") {
          const sl = mountEl.querySelector('.sim-slider[data-key="' + k.key + '"]');
          const vs = mountEl.querySelector('[data-val-for="' + k.key + '"]');
          if (sl) sl.value = String(state[k.key]);
          if (vs) vs.textContent = String(state[k.key]);
        } else if (k.kind === "choice") {
          mountEl.querySelectorAll('.seg-btn[data-key="' + k.key + '"]').forEach(function (b) {
            b.classList.toggle("active", b.dataset.val === String(state[k.key]));
          });
        } else if (k.kind === "toggle") {
          const tb = mountEl.querySelector('.sim-toggle[data-key="' + k.key + '"]');
          if (tb) {
            tb.classList.toggle("active", !!state[k.key]);
            tb.textContent = cleanSvgText(k.label) + ": " + (state[k.key] ? "On" : "Off");
          }
        }
      });
    }

    function checkMission() {
      if (mission && !inst.observed && mission.goal && mission.goal(state)) {
        inst.observed = true;
        if (missionEl) missionEl.classList.add("observed");
        if (badgeEl) badgeEl.textContent = "Observed \u2713";
        if (opts && typeof opts.onObserve === "function") opts.onObserve();
      }
    }

    function render(fromUser) {
      svg.innerHTML = prettifySvgMarkup(renderDiagram(spec.type, state, uid));
      if (fromUser) checkMission();
    }

    function stopPlay() {
      if (inst.timer) {
        clearInterval(inst.timer);
        inst.timer = null;
      }
      if (playBtn) {
        playBtn.classList.remove("playing");
        playBtn.textContent = "\u25B6 Play";
      }
    }

    mountEl.querySelectorAll(".sim-slider").forEach(function (inp) {
      inp.addEventListener("input", function () {
        stopPlay();
        const key = inp.dataset.key;
        state[key] = Number(inp.value);
        syncControlsUI();
        render(true);
      });
    });

    mountEl.querySelectorAll(".seg-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        stopPlay();
        const key = btn.dataset.key;
        const raw = btn.dataset.val;
        const knob = (spec.knobs || []).find(function (x) { return x.key === key; });
        const num = Number(raw);
        state[key] = (knob && typeof knob.init === "number" && !isNaN(num)) ? num : raw;
        syncControlsUI();
        render(true);
      });
    });

    mountEl.querySelectorAll(".sim-toggle").forEach(function (btn) {
      btn.addEventListener("click", function () {
        stopPlay();
        const key = btn.dataset.key;
        state[key] = !state[key];
        syncControlsUI();
        render(true);
      });
    });

    if (playBtn && mission && mission.playKey) {
      playBtn.addEventListener("click", function () {
        if (inst.timer) {
          stopPlay();
          return;
        }
        const knob = (spec.knobs || []).find(function (x) { return x.key === mission.playKey; });
        const seq = mission.playVals || (knob && knob.options) || [];
        if (!seq.length) return;
        let stepIdx = 0;
        playBtn.classList.add("playing");
        playBtn.textContent = "\u23F8 Pause";
        state[mission.playKey] = seq[0];
        syncControlsUI();
        render(true);
        inst.timer = setInterval(function () {
          stepIdx += 1;
          if (stepIdx >= seq.length) {
            stopPlay();
            return;
          }
          state[mission.playKey] = seq[stepIdx];
          syncControlsUI();
          render(true);
        }, 900);
      });
    }

    render(false);
    instances.push(inst);
  }

  function renderStage1to5(type, st, uid) {
    switch (type) {
      /* 1.1: 24-Hour Day-Clock Strip + 30-Day $50 Credit Runway Curve */
      case "gpu_cost": {
        const h = Number(st.h);
        const compWk = 0.52 * h * 7;
        const diskWk = 100 * 0.08 * (7 / 30);
        const totWk = compWk + diskWk;
        const daily = 0.52 * h + (100 * 0.08) / 30;
        const days = 50 / daily;
        let s = arrowDefs(uid);
        // Left panel: 24-hour day clock
        s += panelTitle(16, 22, "DAILY VM METER (24 HOURS)");
        for (let hr = 0; hr < 24; hr++) {
          const x = 16 + hr * 13.5;
          const active = hr < h;
          s += '<rect x="' + x.toFixed(1) + '" y="36" width="11.5" height="36" fill="' + (active ? (h >= 16 ? C.cardinal : C.blue) : C.light) + '" stroke="' + (active ? C.ink : C.rule) + '" stroke-width="0.8"/>';
        }
        s += '<text x="16" y="88" font-size="10" fill="' + C.ink + '">0h</text>';
        s += '<text x="170" y="88" text-anchor="middle" font-size="10" font-weight="700" fill="' + (h >= 16 ? C.cardinal : C.blue) + '">Compute ON: ' + h + 'h/day ($' + (0.52 * h).toFixed(2) + '/day)</text>';
        s += '<text x="336" y="88" text-anchor="end" font-size="10" fill="' + C.ink + '">24h</text>';
        // Disk always-on strip
        s += '<rect x="16" y="102" width="322" height="16" fill="' + C.amber + '"/>';
        s += '<text x="177" y="114" text-anchor="middle" font-size="9.5" font-weight="700" fill="' + C.white + '">100 GB Root Disk bills 24/7 even stopped ($0.27/day)</text>';
        // Weekly cost breakdown mini-table
        s += '<rect x="16" y="134" width="322" height="92" fill="' + C.white + '" stroke="' + C.rule + '"/>';
        s += '<text x="28" y="156" font-size="11" font-weight="700" fill="' + C.ink + '">Weekly Compute (' + (h * 7) + ' hrs):</text>';
        s += '<text x="324" y="156" text-anchor="end" font-size="11" font-family="Menlo,monospace" fill="' + (h >= 16 ? C.cardinal : C.blue) + '">$' + compWk.toFixed(2) + "</text>";
        s += '<text x="28" y="180" font-size="11" font-weight="700" fill="' + C.ink + '">Weekly Disk (100 GB x 7/30):</text>';
        s += '<text x="324" y="180" text-anchor="end" font-size="11" font-family="Menlo,monospace" fill="' + C.amber + '">$' + diskWk.toFixed(2) + "</text>";
        s += '<line x1="28" y1="192" x2="324" y2="192" stroke="' + C.ink + '"/>';
        s += '<text x="28" y="212" font-size="12" font-weight="700" fill="' + C.ink + '">Total per Week:</text>';
        s += '<text x="324" y="212" text-anchor="end" font-size="12" font-weight="700" font-family="Menlo,monospace" fill="' + C.cardinal + '">$' + totWk.toFixed(2) + "/wk</text>";
        // Right panel: $50 Credit Burn-Down Curve over 35 days
        s += '<line x1="364" y1="16" x2="364" y2="232" stroke="' + C.rule + '"/>';
        s += panelTitle(386, 22, "$50 COURSE CREDIT RUNWAY (DAYS)");
        const ox = 418, oy = 204, pw = 310, ph = 154;
        s += '<line x1="' + ox + '" y1="' + (oy - ph) + '" x2="' + ox + '" y2="' + oy + '" stroke="' + C.ink + '"/>';
        s += '<line x1="' + ox + '" y1="' + oy + '" x2="' + (ox + pw) + '" y2="' + oy + '" stroke="' + C.ink + '"/>';
        s += '<text x="' + (ox - 6) + '" y="' + (oy - ph + 4) + '" text-anchor="end" font-size="10" fill="' + C.muted + '">$50</text>';
        s += '<text x="' + (ox - 6) + '" y="' + (oy - ph / 2 + 4) + '" text-anchor="end" font-size="10" fill="' + C.muted + '">$25</text>';
        s += '<text x="' + (ox - 6) + '" y="' + (oy + 4) + '" text-anchor="end" font-size="10" fill="' + C.muted + '">$0</text>';
        [0, 7, 14, 21, 28, 35].forEach(function (d) {
          const x = ox + (d / 35) * pw;
          s += '<line x1="' + x.toFixed(1) + '" y1="' + oy + '" x2="' + x.toFixed(1) + '" y2="' + (oy + 4) + '" stroke="' + C.ink + '"/>';
          s += '<text x="' + x.toFixed(1) + '" y="' + (oy + 18) + '" text-anchor="middle" font-size="10" fill="' + C.muted + '">' + d + 'd</text>';
        });
        // Reference 3h/day curve (dashed)
        const d3 = 50 / (0.52 * 3 + 8 / 30);
        const x3 = ox + (Math.min(35, d3) / 35) * pw;
        s += '<line x1="' + ox + '" y1="' + (oy - ph) + '" x2="' + x3.toFixed(1) + '" y2="' + oy + '" stroke="' + C.rule + '" stroke-width="1.5" stroke-dasharray="4,3"/>';
        s += '<text x="' + (ox + pw - 6) + '" y="' + (oy - ph + 14) + '" text-anchor="end" font-size="9.5" fill="' + C.muted + '">Dashed: 3h/d ref (27.4d)</text>';
        // Active h curve
        const dCap = Math.min(35, days);
        const rem35 = Math.max(0, 50 - daily * 35);
        const endX = ox + (dCap / 35) * pw;
        const endY = days <= 35 ? oy : (oy - (rem35 / 50) * ph);
        const col = days < 7 ? C.cardinal : C.teal;
        s += '<polygon points="' + ox + ',' + (oy - ph) + ' ' + endX.toFixed(1) + ',' + endY.toFixed(1) + ' ' + endX.toFixed(1) + ',' + oy + ' ' + ox + ',' + oy + '" fill="' + C.light + '"/>';
        s += '<line x1="' + ox + '" y1="' + (oy - ph) + '" x2="' + endX.toFixed(1) + '" y2="' + endY.toFixed(1) + '" stroke="' + col + '" stroke-width="2.8"/>';
        s += '<circle cx="' + endX.toFixed(1) + '" cy="' + endY.toFixed(1) + '" r="5" fill="' + col + '"/>';
        const lblX = Math.min(ox + pw - 96, Math.max(ox + 18, endX + 8));
        s += '<text x="' + lblX.toFixed(1) + '" y="' + (days <= 35 ? (oy - 14) : (endY - 12)).toFixed(1) + '" font-size="11" font-weight="700" fill="' + col + '">' + (days <= 35 ? "Empty at " + days.toFixed(1) + "d" : "Lasts " + days.toFixed(1) + "d") + "</text>";
        return s + readoutBar("h=" + h + " h/day | $" + totWk.toFixed(2) + "/wk | $50 lasts " + days.toFixed(1) + " days");
      }

      /* 1.2: CPU Serial vs GPU Parallel Pipeline + Log-Scale Break-Even Curve */
      case "gpu_batch": {
        const B = Number(st.B);
        const flops = 2 * B * 1024 * 1024;
        const tCpu = (flops / 1e11) * 1000;
        const tGpu = 0.05 + (flops / 8e12) * 1000;
        const sp = tCpu / tGpu;
        let s = arrowDefs(uid);
        // Left: Execution architecture schematic
        s += panelTitle(16, 22, "HARDWARE EXECUTION MODEL (1024x1024 LAYER)");
        s += '<text x="16" y="52" font-size="11" font-weight="700" fill="' + C.ink + '">CPU (few cores, 0 launch overhead)</text>';
        const cpuSegs = Math.min(8, Math.max(1, Math.round(Math.log2(B)) + 1));
        for (let i = 0; i < cpuSegs; i++) {
          s += '<rect x="' + (16 + i * 38) + '" y="62" width="34" height="24" fill="' + C.muted + '"/>';
          s += '<text x="' + (33 + i * 38) + '" y="78" text-anchor="middle" font-size="9" fill="' + C.white + '">s' + (i + 1) + "</text>";
        }
        s += '<text x="16" y="102" font-size="10" fill="' + C.muted + '">Time scales linearly: T_CPU = ' + tCpu.toFixed(3) + " ms</text>";

        s += '<text x="16" y="132" font-size="11" font-weight="700" fill="' + C.ink + '">GPU (fixed t_0=0.05 ms + parallel tensor grid)</text>';
        s += '<rect x="16" y="142" width="84" height="48" fill="' + C.amber + '"/>';
        s += '<text x="58" y="162" text-anchor="middle" font-size="9.5" font-weight="700" fill="' + C.white + '">Launch t_0</text>';
        s += '<text x="58" y="178" text-anchor="middle" font-size="9.5" fill="' + C.white + '">0.050 ms</text>';
        const gComp = (flops / 8e12) * 1000;
        const gw = Math.max(18, Math.min(200, (gComp / 0.12) * 180));
        for (let row = 0; row < 4; row++) {
          s += '<rect x="106" y="' + (142 + row * 12.5).toFixed(1) + '" width="' + gw.toFixed(1) + '" height="10" fill="' + (sp < 1 ? C.cardinal : C.teal) + '"/>';
        }
        s += '<text x="16" y="210" font-size="10.5" font-weight="700" fill="' + (sp < 1 ? C.cardinal : C.teal) + '">T_GPU = 0.050 + ' + gComp.toFixed(3) + ' = ' + tGpu.toFixed(3) + ' ms (' + sp.toFixed(1) + 'x)</text>';

        // Right: Log-Log latency crossover plot across B in {1,4,16,64,256}
        s += '<line x1="362" y1="16" x2="362" y2="232" stroke="' + C.rule + '"/>';
        s += panelTitle(382, 22, "LATENCY CROSSOVER (BREAK-EVEN NEAR B = 2.4)");
        const ox = 424, oy = 200, pw = 304, ph = 150;
        s += '<line x1="' + ox + '" y1="' + (oy - ph) + '" x2="' + ox + '" y2="' + oy + '" stroke="' + C.ink + '"/>';
        s += '<line x1="' + ox + '" y1="' + oy + '" x2="' + (ox + pw) + '" y2="' + oy + '" stroke="' + C.ink + '"/>';
        function pxB(b) { return ox + (Math.log2(b) / 8) * pw; }
        function pyT(ms) {
          const lg = Math.log10(Math.max(0.01, ms)); // range [-2, 1]
          return oy - ((lg + 2) / 3) * ph;
        }
        const bs = [1, 4, 16, 64, 256];
        bs.forEach(function (b) {
          const x = pxB(b);
          s += '<text x="' + x.toFixed(1) + '" y="' + (oy + 16) + '" text-anchor="middle" font-size="10" fill="' + (b === B ? C.cardinal : C.muted) + '" font-weight="' + (b === B ? "700" : "400") + '">B=' + b + "</text>";
        });
        [0.01, 0.1, 1, 10].forEach(function (ms) {
          const y = pyT(ms);
          s += '<text x="' + (ox - 6) + '" y="' + (y + 3).toFixed(1) + '" text-anchor="end" font-size="9.5" fill="' + C.muted + '">' + ms + "ms</text>";
        });
        // Break-even vertical line at B=2.4
        const xBe = pxB(2.4);
        s += '<line x1="' + xBe.toFixed(1) + '" y1="' + (oy - ph) + '" x2="' + xBe.toFixed(1) + '" y2="' + oy + '" stroke="' + C.amber + '" stroke-dasharray="3,2"/>';
        s += '<text x="' + (xBe + 4).toFixed(1) + '" y="' + (oy - ph + 12) + '" font-size="9" fill="' + C.amber + '">B=2.4</text>';
        // Curves
        const ptsCpu = [], ptsGpu = [];
        for (let k = 0; k <= 32; k++) {
          const bv = Math.pow(2, k * 0.25);
          const fl = 2 * bv * 1024 * 1024;
          ptsCpu.push(pxB(bv).toFixed(1) + "," + pyT((fl / 1e11) * 1000).toFixed(1));
          ptsGpu.push(pxB(bv).toFixed(1) + "," + pyT(0.05 + (fl / 8e12) * 1000).toFixed(1));
        }
        s += '<polyline points="' + ptsCpu.join(" ") + '" fill="none" stroke="' + C.muted + '" stroke-width="2.2"/>';
        s += '<polyline points="' + ptsGpu.join(" ") + '" fill="none" stroke="' + C.teal + '" stroke-width="2.5"/>';
        const mx = pxB(B);
        s += '<line x1="' + mx.toFixed(1) + '" y1="' + pyT(tCpu).toFixed(1) + '" x2="' + mx.toFixed(1) + '" y2="' + pyT(tGpu).toFixed(1) + '" stroke="' + C.cardinal + '" stroke-width="2"/>';
        s += '<circle cx="' + mx.toFixed(1) + '" cy="' + pyT(tCpu).toFixed(1) + '" r="4.5" fill="' + C.muted + '"/>';
        s += '<circle cx="' + mx.toFixed(1) + '" cy="' + pyT(tGpu).toFixed(1) + '" r="4.5" fill="' + C.teal + '"/>';
        s += '<text x="' + (ox + pw - 4) + '" y="' + (pyT(5.37) - 6).toFixed(1) + '" text-anchor="end" font-size="10" font-weight="700" fill="' + C.muted + '">CPU</text>';
        s += '<text x="' + (ox + pw - 4) + '" y="' + (pyT(0.117) - 8).toFixed(1) + '" text-anchor="end" font-size="10" font-weight="700" fill="' + C.teal + '">GPU</text>';
        return s + readoutBar("B=" + B + " | CPU " + tCpu.toFixed(3) + " ms | GPU " + tGpu.toFixed(3) + " ms | " + sp.toFixed(1) + "x" + (sp < 1 ? " (GPU slower)" : " faster"));
      }

      /* 1.3: Mac -> SFTP Port 22 -> AWS IPv4 -> Ubuntu EC2 Packet Flow */
      case "ssh_diag": {
        const keyBad = String(st.key_mode) === "644";
        const stopped = String(st.state) === "stopped";
        const stale = String(st.restarted) === "yes";
        let failStep = 0;
        let termLine = "$ ssh -i key.pem ubuntu@<public_ip> python3 train.py  ->  [OK] SFTP synced; GPU stdout streaming";
        if (keyBad) {
          failStep = 1;
          termLine = "WARNING: UNPROTECTED PRIVATE KEY FILE! Permissions 0644 for 'key.pem' are too open. Permission denied.";
        } else if (stopped || stale) {
          failStep = 2;
          termLine = "ssh: connect to host <saved_public_ip> port 22: Connection timed out";
        }
        let s = arrowDefs(uid);
        s += panelTitle(16, 22, "MAC-TO-EC2 REMOTE INTERPRETER PACKET PATH");
        const nodes = [
          { x: 16, w: 150, t: "1. Local Mac IDE", sub: "key.pem mode " + st.key_mode },
          { x: 204, w: 150, t: "2. SSH / SFTP :22", sub: stale ? "Saved IP is stale!" : "Host IP matches" },
          { x: 392, w: 150, t: "3. AWS EC2 VM", sub: "State: " + st.state },
          { x: 580, w: 164, t: "4. Remote python3", sub: "GPU run -> stdout" }
        ];
        nodes.forEach(function (nd, i) {
          const stNum = i + 1;
          const ok = failStep === 0 || stNum < failStep;
          const bad = stNum === failStep;
          const col = bad ? C.cardinal : (ok ? C.teal : C.rule);
          s += '<rect x="' + nd.x + '" y="46" width="' + nd.w + '" height="66" fill="' + (bad ? C.light : C.white) + '" stroke="' + col + '" stroke-width="' + (bad ? 2.6 : 1.5) + '"/>';
          s += '<text x="' + (nd.x + nd.w / 2) + '" y="72" text-anchor="middle" font-size="11.5" font-weight="700" fill="' + (stNum > failStep && failStep ? C.muted : C.ink) + '">' + nd.t + "</text>";
          s += '<text x="' + (nd.x + nd.w / 2) + '" y="94" text-anchor="middle" font-size="10" fill="' + (bad ? C.cardinal : C.muted) + '">' + esc(nd.sub) + "</text>";
          if (i < 3) {
            const x1 = nd.x + nd.w, x2 = nodes[i + 1].x;
            const blocked = failStep !== 0 && stNum >= failStep;
            s += '<line x1="' + x1 + '" y1="79" x2="' + (x2 - 4) + '" y2="79" stroke="' + (blocked ? C.rule : C.teal) + '" stroke-width="2" stroke-dasharray="' + (blocked ? "4,3" : "none") + '" marker-end="url(#' + (blocked ? "am-" : "at-") + uid + ')"/>';
          }
        });
        if (failStep === 0) {
          s += '<path d="M662,112 L662,136 L91,136 L91,116" fill="none" stroke="' + C.blue + '" stroke-width="1.6" stroke-dasharray="4,2" marker-end="url(#ab-' + uid + ')"/>';
          s += '<text x="376" y="131" text-anchor="middle" font-size="10" font-weight="700" fill="' + C.blue + '">stdout &amp; tracebacks stream back to local IDE</text>';
        } else {
          const bx = nodes[failStep - 1].x + nodes[failStep - 1].w / 2;
          s += '<text x="' + bx + '" y="132" text-anchor="middle" font-size="11" font-weight="700" fill="' + C.cardinal + '">X BLOCKED AT STEP ' + failStep + "</text>";
        }
        // Terminal box
        s += '<rect x="16" y="152" width="728" height="74" fill="' + C.ink + '"/>';
        s += '<text x="28" y="174" font-size="10" font-weight="700" fill="' + C.rule + '" font-family="Menlo,monospace">TERMINAL OUTPUT</text>';
        s += '<text x="28" y="202" font-size="11" font-family="Menlo,monospace" fill="' + (failStep ? C.coral : C.white) + '">' + esc(termLine) + "</text>";
        return s + readoutBar(failStep === 0 ? "Status: Connected, synced, and running remotely" : "First failure at Step " + failStep + (stale && !keyBad && !stopped ? " (diagnose: new public IPv4 after restart)" : ""));
      }

      /* 2.1: Disk Buffer Tape + Memory Footprint Comparison */
      case "stream_ram": {
        const k = Number(st.k_lines);
        const readMb = (k * 1000 * 120) / 1e6;
        const linesMb = (k * 1000 * 169) / 1e6;
        let s = arrowDefs(uid);
        // Left: Streaming 8 KB iterator buffer diagram
        s += panelTitle(16, 22, "HOW for line in f REUSES ONE 8 KB BUFFER");
        s += '<rect x="16" y="42" width="130" height="176" fill="' + C.light + '" stroke="' + C.ink + '"/>';
        s += '<text x="81" y="64" text-anchor="middle" font-size="11" font-weight="700" fill="' + C.ink + '">Disk File</text>';
        s += '<text x="81" y="82" text-anchor="middle" font-size="10" fill="' + C.muted + '">' + k + 'k lines</text>';
        for (let r = 0; r < 6; r++) {
          const hl = r === 2;
          s += '<rect x="26" y="' + (96 + r * 18) + '" width="110" height="13" fill="' + (hl ? C.teal : C.white) + '" stroke="' + (hl ? C.teal : C.rule) + '"/>';
          if (hl) s += '<text x="81" y="' + (106 + r * 18) + '" text-anchor="middle" font-size="8.5" font-weight="700" fill="' + C.white + '">current 120 B line</text>';
        }
        s += '<line x1="146" y1="138" x2="196" y2="138" stroke="' + C.teal + '" stroke-width="2.2" marker-end="url(#at-' + uid + ')"/>';
        s += '<rect x="202" y="102" width="138" height="72" fill="' + C.white + '" stroke="' + C.teal + '" stroke-width="2"/>';
        s += '<text x="271" y="126" text-anchor="middle" font-size="11" font-weight="700" fill="' + C.teal + '">8 KB OS Buffer</text>';
        s += '<text x="271" y="146" text-anchor="middle" font-size="10" fill="' + C.ink + '">Holds 1 line at a time</text>';
        s += '<text x="271" y="164" text-anchor="middle" font-size="9.5" fill="' + C.muted + '">RAM = O(max |line|)</text>';
        // Right: Memory footprint comparison bars + CPython object overhead note
        s += '<line x1="364" y1="16" x2="364" y2="232" stroke="' + C.rule + '"/>';
        s += panelTitle(386, 22, "RAM ALLOCATED AT " + k + "k LINES (120 B/LINE)");
        const maxMb = 175;
        const w1 = Math.max(8, (readMb / maxMb) * 260);
        const w2 = Math.max(8, (linesMb / maxMb) * 260);
        s += '<text x="386" y="64" font-size="11.5" font-weight="700" fill="' + C.ink + '">f.read()  (one raw string)</text>';
        s += '<rect x="386" y="72" width="' + w1.toFixed(1) + '" height="22" fill="' + C.blue + '"/>';
        s += '<text x="' + (394 + w1).toFixed(1) + '" y="87" font-size="11" font-weight="700" fill="' + C.ink + '">' + readMb.toFixed(1) + " MB</text>";

        s += '<text x="386" y="126" font-size="11.5" font-weight="700" fill="' + C.ink + '">f.readlines()  (161 B PyObject + 8 B ptr each)</text>';
        s += '<rect x="386" y="134" width="' + w2.toFixed(1) + '" height="22" fill="' + C.cardinal + '"/>';
        s += '<text x="' + (394 + w2).toFixed(1) + '" y="149" font-size="11" font-weight="700" fill="' + C.cardinal + '">' + linesMb.toFixed(1) + " MB</text>";

        s += '<text x="386" y="188" font-size="11.5" font-weight="700" fill="' + C.teal + '">for line in f  (streaming iterator)</text>';
        s += '<rect x="386" y="196" width="5" height="22" fill="' + C.teal + '"/>';
        s += '<text x="400" y="211" font-size="11" font-weight="700" fill="' + C.teal + '">~8 KB (flat at any N)</text>';
        return s + readoutBar(k + "k lines | read() " + readMb.toFixed(1) + " MB | readlines() " + linesMb.toFixed(1) + " MB | stream ~8 KB");
      }

      /* 2.2: Aligned Character n-gram Tiles Across refund / refunded / refnd */
      case "char_ngram": {
        const n = Number(st.n);
        function grams(w) {
          const pad = " " + w + " ";
          const out = [];
          for (let i = 0; i <= pad.length - n; i++) out.push(pad.slice(i, i + n));
          return out;
        }
        const g1 = grams("refund");
        const g2 = grams("refunded");
        const g3 = grams("refnd");
        const s1 = new Set(g1);
        const s2 = new Set(g2);
        const s3 = new Set(g3);
        const shEd = g1.filter(function (g) { return s2.has(g); }).length;
        const shTy = g1.filter(function (g) { return s3.has(g); }).length;
        let s = panelTitle(16, 22, "PADDED char_wb SLIDING WINDOWS (n = " + n + "): MATCHING PIECES LINK INFLECTIONS & TYPOS");
        const rows = [
          { lbl: "'refund'", arr: g1, ref: null, y: 46 },
          { lbl: "'refunded'", arr: g2, ref: s1, y: 112 },
          { lbl: "'refnd' (typo)", arr: g3, ref: s1, y: 178 }
        ];
        rows.forEach(function (r) {
          s += '<text x="16" y="' + (r.y + 20) + '" font-size="12" font-weight="700" fill="' + C.ink + '">' + r.lbl + "</text>";
          r.arr.forEach(function (g, i) {
            const x = 132 + i * 62;
            const disp = g.replace(/ /g, "_");
            const hit = r.ref ? r.ref.has(g) : true;
            const col = r.ref === null ? C.ink : (hit ? C.teal : C.rule);
            s += '<rect x="' + x + '" y="' + r.y + '" width="56" height="32" fill="' + (hit && r.ref ? C.light : C.white) + '" stroke="' + col + '" stroke-width="' + (hit && r.ref ? 2 : 1) + '"/>';
            s += '<text x="' + (x + 28) + '" y="' + (r.y + 20) + '" text-anchor="middle" font-size="11" font-weight="' + (hit ? "700" : "400") + '" font-family="Menlo,monospace" fill="' + (hit ? (r.ref ? C.teal : C.ink) : C.muted) + '">' + esc(disp) + "</text>";
          });
        });
        s += '<text x="744" y="132" text-anchor="end" font-size="11.5" font-weight="700" fill="' + C.teal + '">' + shEd + "/" + g1.length + " shared</text>";
        s += '<text x="744" y="198" text-anchor="end" font-size="11.5" font-weight="700" fill="' + (shTy === 0 ? C.cardinal : C.amber) + '">' + shTy + "/" + g1.length + (shTy === 0 ? " (0 match!)" : " shared") + "</text>";
        return s + readoutBar("n=" + n + " | refunded shares " + shEd + "/" + g1.length + " | refnd shares " + shTy + "/" + g1.length);
      }

      /* 2.3: Linear List Scan Conveyor vs O(1) Hash-Table Direct Probe */
      case "hash_lookup": {
        const n = Number(st.n);
        const listOpsM = 0.75 * n;
        const ratio = Math.round(0.75 * n);
        const listStr = listOpsM >= 1000 ? (listOpsM / 1000).toFixed(1) + "B" : listOpsM.toFixed(0) + "M";
        let s = arrowDefs(uid);
        // Top half: Linear list scan
        s += panelTitle(16, 22, "LIST SCAN: if w not in stop_list  ->  O(n) PER TOKEN", C.cardinal);
        const cells = ["'a'", "'an'", "'and'", "'at'", "...", "'the'", "...", "slot n"];
        cells.forEach(function (w, i) {
          const x = 16 + i * 74;
          s += '<rect x="' + x + '" y="36" width="66" height="30" fill="' + C.white + '" stroke="' + (i < 6 ? C.cardinal : C.rule) + '"/>';
          s += '<text x="' + (x + 33) + '" y="55" text-anchor="middle" font-size="10.5" font-family="Menlo,monospace" fill="' + C.ink + '">' + w + "</text>";
        });
        s += '<path d="M48,74 C140,98 310,98 418,74" fill="none" stroke="' + C.cardinal + '" stroke-width="2" marker-end="url(#ac-' + uid + ')"/>';
        s += '<text x="616" y="55" font-size="12" font-weight="700" fill="' + C.cardinal + '">' + listStr + " comps</text>";
        s += '<text x="616" y="74" font-size="10" fill="' + C.muted + '">avg 0.75 x ' + n.toLocaleString() + '/tok</text>';

        // Bottom half: O(1) Hash set
        s += '<line x1="16" y1="112" x2="744" y2="112" stroke="' + C.rule + '"/>';
        s += panelTitle(16, 134, "HASH SET: if w not in stop_set  ->  O(1) EXPECTED (HASH RANDOMIZED PER PROCESS)", C.teal);
        s += '<rect x="16" y="152" width="110" height="44" fill="' + C.light + '" stroke="' + C.ink + '"/>';
        s += '<text x="71" y="178" text-anchor="middle" font-size="11.5" font-weight="700" font-family="Menlo,monospace" fill="' + C.ink + '">w = "the"</text>';
        s += '<line x1="126" y1="174" x2="176" y2="174" stroke="' + C.teal + '" stroke-width="2" marker-end="url(#at-' + uid + ')"/>';
        s += '<rect x="182" y="152" width="150" height="44" fill="' + C.white + '" stroke="' + C.teal + '" stroke-width="2"/>';
        s += '<text x="257" y="172" text-anchor="middle" font-size="11" font-weight="700" fill="' + C.teal + '">h(w) mod M</text>';
        s += '<text x="257" y="188" text-anchor="middle" font-size="9.5" fill="' + C.muted + '">1 direct jump</text>';
        s += '<line x1="332" y1="174" x2="394" y2="174" stroke="' + C.teal + '" stroke-width="2" marker-end="url(#at-' + uid + ')"/>';
        s += '<rect x="400" y="152" width="144" height="44" fill="' + C.light + '" stroke="' + C.teal + '" stroke-width="2"/>';
        s += '<text x="472" y="178" text-anchor="middle" font-size="11.5" font-weight="700" fill="' + C.teal + '">Target Bucket</text>';
        s += '<text x="566" y="170" font-size="12" font-weight="700" fill="' + C.teal + '">1M probes</text>';
        s += '<text x="566" y="190" font-size="11" font-weight="700" fill="' + C.ink + '">' + ratio.toLocaleString() + "x faster</text>";
        return s + readoutBar("n=" + n.toLocaleString() + " | list " + listStr + " comps vs set 1M probes | " + ratio.toLocaleString() + "x fewer ops");
      }

      /* 2.4: Sliding Deque(maxlen=3) Conveyor + Running Counter Histogram + TTR Gauge */
      case "counter_deque": {
        const toks = ["the", "dog", "ran", "the", "cat", "ran", "the", "dog", "barked"];
        const t = Number(st.t);
        const seen = toks.slice(0, t);
        const dq = seen.slice(Math.max(0, t - 3));
        const counts = {};
        seen.forEach(function (w) { counts[w] = (counts[w] || 0) + 1; });
        const types = Object.keys(counts);
        const ttr = types.length / t;
        let s = panelTitle(16, 20, "TOKEN STREAM WITH O(1) SLIDING WINDOW deque(maxlen=3) AT POSITION t = " + t);
        toks.forEach(function (w, i) {
          const x = 16 + i * 81;
          const inDq = i >= Math.max(0, t - 3) && i < t;
          const evicted = i < t - 3;
          const future = i >= t;
          s += '<rect x="' + x + '" y="34" width="75" height="34" fill="' + (inDq ? C.light : C.white) + '" stroke="' + (inDq ? C.cardinal : (evicted ? C.rule : C.ink)) + '" stroke-width="' + (inDq ? 2.4 : 1) + '" stroke-dasharray="' + (future ? "3,2" : "none") + '"/>';
          s += '<text x="' + (x + 37.5) + '" y="55" text-anchor="middle" font-size="11.5" font-weight="' + (inDq ? "700" : "400") + '" font-family="Menlo,monospace" fill="' + (evicted || future ? C.muted : C.ink) + '">' + w + "</text>";
          s += '<text x="' + (x + 37.5) + '" y="82" text-anchor="middle" font-size="9.5" fill="' + (i === t - 1 ? C.cardinal : C.muted) + '">t=' + (i + 1) + "</text>";
        });
        // Bottom left: Deque box
        s += panelTitle(16, 112, "DEQUE(MAXLEN=3) SLOTS (LEFT DROPS IN O(1))", C.cardinal);
        for (let slot = 0; slot < 3; slot++) {
          const x = 16 + slot * 108;
          const val = dq[slot] || "(empty)";
          s += '<rect x="' + x + '" y="126" width="98" height="44" fill="' + (dq[slot] ? C.light : C.white) + '" stroke="' + C.cardinal + '" stroke-width="1.5"/>';
          s += '<text x="' + (x + 49) + '" y="152" text-anchor="middle" font-size="12" font-weight="700" font-family="Menlo,monospace" fill="' + (dq[slot] ? C.ink : C.muted) + '">' + val + "</text>";
        }
        s += '<text x="16" y="192" font-size="11" fill="' + C.muted + '">Types = ' + types.length + ' · Tokens = ' + t + ' · TTR = ' + types.length + '/' + t + ' = ' + ttr.toFixed(2) + "</text>";
        // Bottom right: Running Counter bar chart
        s += '<line x1="364" y1="100" x2="364" y2="232" stroke="' + C.rule + '"/>';
        s += panelTitle(386, 112, "RUNNING COUNTER TALLIES", C.blue);
        const vocabOrder = ["the", "dog", "ran", "cat", "barked"];
        vocabOrder.forEach(function (w, i) {
          const c = counts[w] || 0;
          const y = 128 + i * 21;
          s += '<text x="386" y="' + (y + 12) + '" font-size="11" font-family="Menlo,monospace" fill="' + (c ? C.ink : C.muted) + '">' + w + "</text>";
          s += '<rect x="454" y="' + y + '" width="' + (c * 72) + '" height="14" fill="' + (c ? C.blue : C.rule) + '"/>';
          s += '<text x="' + (462 + c * 72) + '" y="' + (y + 12) + '" font-size="10.5" font-weight="700" fill="' + C.ink + '">' + c + "</text>";
        });
        return s + readoutBar("t=" + t + " | deque [" + dq.join(", ") + "] | TTR = " + types.length + "/" + t + " = " + ttr.toFixed(2));
      }

      /* 2.5: Headless Grader 4-Stage Pipeline + Crossed LabelEncoder Wires */
      case "cli_grader": {
        let failAt = 0;
        let msg = "PASS: predictions.csv written in exact test row order";
        if (st.hardcoded) { failAt = 1; msg = "CRASH (0 pts): FileNotFoundError: local laptop path missing on grader VM"; }
        else if (st.prompt) { failAt = 1; msg = "TIMEOUT (0 pts): script hung forever waiting on interactive input()"; }
        else if (st.refit) { failAt = 2; msg = "SILENT SHIFT + CRASH: class 1 ('neu') decoded as 'pos'; class 2 raises ValueError"; }
        let s = arrowDefs(uid);
        s += panelTitle(16, 22, "HEADLESS GRADER EXECUTION: python3 sub_inference.py --data_path ../Data/ --split test");
        const stages = ["1. argparse", "2. Load Encoder", "3. Filter Split", "4. Save CSV"];
        stages.forEach(function (lbl, i) {
          const x = 16 + i * 184;
          const bad = failAt === i + 1;
          const ok = failAt === 0 || i + 1 < failAt;
          const col = bad ? C.cardinal : (ok ? C.teal : C.rule);
          s += '<rect x="' + x + '" y="38" width="160" height="44" fill="' + (bad ? C.light : C.white) + '" stroke="' + col + '" stroke-width="' + (bad ? 2.4 : 1.4) + '"/>';
          s += '<text x="' + (x + 80) + '" y="65" text-anchor="middle" font-size="11.5" font-weight="700" fill="' + (ok || bad ? C.ink : C.muted) + '">' + lbl + "</text>";
          if (i < 3) s += '<line x1="' + (x + 160) + '" y1="60" x2="' + (x + 180) + '" y2="60" stroke="' + (bad ? C.rule : C.teal) + '" stroke-width="1.8" marker-end="url(#' + (bad ? "am-" : "at-") + uid + ')"/>';
        });
        // LabelEncoder wiring panel below
        s += '<rect x="16" y="102" width="728" height="126" fill="' + C.white + '" stroke="' + (failAt ? C.cardinal : C.teal) + '" stroke-width="1.4"/>';
        s += panelTitle(30, 122, st.refit ? "REFITTING LABELENCODER ON TEST SPLIT BREAKS CLASS IDS:" : "LOADED TRAIN LABELENCODER KEEPS ID MAPPING EXACT:", st.refit ? C.cardinal : C.teal);
        const trainMap = ["0 -> 'neg'", "1 -> 'neu'", "2 -> 'pos'"];
        const testMap = st.refit ? ["0 -> 'neg'", "1 -> 'pos'  (WRONG!)", "2 -> ValueError!"] : ["0 -> 'neg'", "1 -> 'neu'", "2 -> 'pos'"];
        trainMap.forEach(function (t, i) {
          const y = 148 + i * 26;
          s += '<text x="36" y="' + y + '" font-size="11.5" font-family="Menlo,monospace" fill="' + C.ink + '">Model predicts ' + t + "</text>";
          const col = st.refit && i > 0 ? C.cardinal : C.teal;
          s += '<line x1="252" y1="' + (y - 4) + '" x2="366" y2="' + (y - 4) + '" stroke="' + col + '" stroke-width="2" marker-end="url(#' + (st.refit && i > 0 ? "ac-" : "at-") + uid + ')"/>';
          s += '<text x="380" y="' + y + '" font-size="11.5" font-weight="700" font-family="Menlo,monospace" fill="' + col + '">Decoder outputs ' + testMap[i] + "</text>";
        });
        return s + readoutBar(msg);
      }

      /* 3.1: Character Tape -> Cut Lines -> Token Chips + Vocab Collision */
      case "tokenization": {
        const isHook = st.preset === "Monticello";
        const isSplit = st.mode === "split";
        const raw = isHook ? "He wasn't at Monticello." : "Jefferson's home cost $2,000.";
        const tokens = isHook
          ? (isSplit ? ["He", "wasn't", "at", "Monticello."] : ["He", "was", "n't", "at", "Monticello", "."])
          : (isSplit ? ["Jefferson's", "home", "cost", "$2,000."] : ["Jefferson", "'s", "home", "cost", "$", "2,000", "."]);
        const glued = new Set(["wasn't", "Monticello.", "Jefferson's", "$2,000."]);
        let s = arrowDefs(uid);
        s += panelTitle(16, 22, "RAW STRING  ->  " + (isSplit ? "str.split() (WHITESPACE ONLY)" : "TreebankWordTokenizer (PUNCTUATION + CLITICS)"));
        s += '<rect x="16" y="38" width="728" height="44" fill="' + C.light + '" stroke="' + C.rule + '"/>';
        s += '<text x="32" y="65" font-size="15" font-family="Menlo,monospace" fill="' + C.ink + '">' + esc(raw) + "</text>";
        s += '<line x1="380" y1="82" x2="380" y2="112" stroke="' + C.ink + '" stroke-width="2" marker-end="url(#ai-' + uid + ')"/>';
        // Token chips
        let x = 16;
        tokens.forEach(function (tok, i) {
          const w = Math.max(54, tok.length * 10.2 + 22);
          const bad = isSplit && glued.has(tok);
          s += '<rect x="' + x + '" y="122" width="' + w.toFixed(0) + '" height="42" fill="' + (bad ? C.light : C.white) + '" stroke="' + (bad ? C.cardinal : C.teal) + '" stroke-width="' + (bad ? 2.4 : 1.5) + '"/>';
          s += '<text x="' + (x + w / 2).toFixed(1) + '" y="148" text-anchor="middle" font-size="13" font-weight="700" font-family="Menlo,monospace" fill="' + (bad ? C.cardinal : C.ink) + '">' + esc(tok) + "</text>";
          s += '<text x="' + (x + w / 2).toFixed(1) + '" y="180" text-anchor="middle" font-size="9.5" fill="' + (bad ? C.cardinal : C.muted) + '">' + (bad ? "GLUED" : "tok " + i) + "</text>";
          x += w + 10;
        });
        const vocabNote = isSplit
          ? (isHook ? "Vocab collision: 'Monticello.' != 'Monticello', and negation 'n\\'t' is trapped inside 'wasn\\'t'" : "Vocab collision: '$2,000.' glues currency, number, and period into one rare key")
          : (isHook ? "Clean units: 'Monticello' matches corpus mentions and 'n\\'t' is exposed as negation" : "Clean units: '$', '2,000', and '.' separate cleanly (7 tokens instead of 4)");
        s += '<text x="16" y="218" font-size="11.5" font-weight="700" fill="' + (isSplit ? C.cardinal : C.teal) + '">' + esc(vocabNote) + "</text>";
        return s + readoutBar(st.mode + " -> " + tokens.length + " tokens | " + (isSplit ? "Glued tokens break vocab matching" : "Punctuation & clitics cleanly separated"));
      }

      /* 3.2: Dual-Track Morphological Transformer (Porter vs WordNet POS) */
      case "stem_lemma": {
        const words = ["women", "running", "distributing", "better", "studies"];
        const porter = ["women", "run", "distribut", "better", "studi"];
        const nonWord = [false, false, true, false, true];
        const wn = {
          n: ["woman", "running", "distributing", "better", "study"],
          v: ["women", "run", "distribute", "better", "study"],
          a: ["women", "running", "distributing", "good", "studies"]
        }[st.pos];
        let s = arrowDefs(uid);
        s += panelTitle(16, 22, "SURFACE FORM");
        s += panelTitle(240, 22, "PORTER STEMMER (RULE CHOPPER: IGNORES POS)");
        s += panelTitle(532, 22, "WORDNET LEMMATIZER (pos='" + st.pos + "')", C.cardinal);
        s += '<line x1="16" y1="30" x2="744" y2="30" stroke="' + C.ink + '"/>';
        let changed = 0;
        words.forEach(function (w, i) {
          const y = 44 + i * 38;
          const diff = wn[i] !== w;
          if (diff) changed++;
          s += '<rect x="16" y="' + y + '" width="146" height="28" fill="' + C.light + '" stroke="' + C.rule + '"/>';
          s += '<text x="89" y="' + (y + 18) + '" text-anchor="middle" font-size="12" font-weight="700" font-family="Menlo,monospace" fill="' + C.ink + '">' + w + "</text>";
          s += '<line x1="162" y1="' + (y + 14) + '" x2="232" y2="' + (y + 14) + '" stroke="' + C.muted + '" stroke-width="1.3" marker-end="url(#am-' + uid + ')"/>';
          s += '<rect x="240" y="' + y + '" width="150" height="28" fill="' + C.white + '" stroke="' + (nonWord[i] ? C.amber : C.rule) + '" stroke-width="' + (nonWord[i] ? 1.8 : 1) + '"/>';
          s += '<text x="315" y="' + (y + 18) + '" text-anchor="middle" font-size="12" font-family="Menlo,monospace" fill="' + (nonWord[i] ? C.amber : C.muted) + '">' + porter[i] + (nonWord[i] ? " *" : "") + "</text>";
          s += '<line x1="390" y1="' + (y + 14) + '" x2="524" y2="' + (y + 14) + '" stroke="' + (diff ? C.teal : C.rule) + '" stroke-width="1.4" stroke-dasharray="3,2" marker-end="url(#' + (diff ? "at-" : "am-") + uid + ')"/>';
          s += '<rect x="532" y="' + y + '" width="212" height="28" fill="' + (diff ? C.light : C.white) + '" stroke="' + (diff ? C.teal : C.rule) + '" stroke-width="' + (diff ? 2 : 1) + '"/>';
          s += '<text x="638" y="' + (y + 18) + '" text-anchor="middle" font-size="12" font-weight="' + (diff ? "700" : "400") + '" font-family="Menlo,monospace" fill="' + (diff ? C.teal : C.muted) + '">' + wn[i] + (diff ? "  (changed)" : "") + "</text>";
        });
        return s + readoutBar("pos='" + st.pos + "' | WordNet updated " + changed + "/5 words (* = Porter non-dictionary stem)");
      }

      /* 3.3: Full Interactive DP Table + Backtracked Alignment Operations */
      case "edit_dp": {
        const a = "graffe";
        const b = String(st.cand);
        const csub = Number(st.csub);
        const m = a.length, n = b.length;
        const dp = Array.from({ length: m + 1 }, function () { return Array(n + 1).fill(0); });
        for (let i = 0; i <= m; i++) dp[i][0] = i;
        for (let j = 0; j <= n; j++) dp[0][j] = j;
        for (let i = 1; i <= m; i++) {
          for (let j = 1; j <= n; j++) {
            const sub = dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : csub);
            dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, sub);
          }
        }
        const path = new Set();
        const ops = [];
        let pi = m, pj = n;
        path.add(pi + "," + pj);
        while (pi > 0 || pj > 0) {
          if (pi > 0 && pj > 0 && dp[pi][pj] === dp[pi - 1][pj - 1] + (a[pi - 1] === b[pj - 1] ? 0 : csub)) {
            ops.unshift({ ca: a[pi - 1], cb: b[pj - 1], op: a[pi - 1] === b[pj - 1] ? "=" : "SUB(" + csub + ")" });
            pi--; pj--;
          } else if (pi > 0 && dp[pi][pj] === dp[pi - 1][pj] + 1) {
            ops.unshift({ ca: a[pi - 1], cb: "-", op: "DEL(1)" });
            pi--;
          } else {
            ops.unshift({ ca: "-", cb: b[pj - 1], op: "INS(1)" });
            pj--;
          }
          path.add(pi + "," + pj);
        }
        let s = panelTitle(16, 20, "DYNAMIC PROGRAMMING MATRIX D[i, j] (OPTIMAL PATH IN CARDINAL)");
        const cw = 42, ch = 26, ox = 52, oy = 42;
        for (let j = 0; j <= n; j++) {
          s += '<text x="' + (ox + j * cw + cw / 2) + '" y="36" text-anchor="middle" font-size="11.5" font-weight="700" font-family="Menlo,monospace" fill="' + C.ink + '">' + (j === 0 ? "#" : b[j - 1]) + "</text>";
        }
        for (let i = 0; i <= m; i++) {
          s += '<text x="32" y="' + (oy + i * ch + 17) + '" text-anchor="middle" font-size="11.5" font-weight="700" font-family="Menlo,monospace" fill="' + C.ink + '">' + (i === 0 ? "#" : a[i - 1]) + "</text>";
          for (let j = 0; j <= n; j++) {
            const onP = path.has(i + "," + j);
            const x = ox + j * cw, y = oy + i * ch;
            s += '<rect x="' + x + '" y="' + y + '" width="' + cw + '" height="' + ch + '" fill="' + (onP ? C.light : C.white) + '" stroke="' + (onP ? C.cardinal : C.rule) + '" stroke-width="' + (onP ? 1.8 : 0.8) + '"/>';
            s += '<text x="' + (x + cw / 2) + '" y="' + (y + 17) + '" text-anchor="middle" font-size="11" font-weight="' + (onP ? "700" : "400") + '" fill="' + (onP ? C.cardinal : C.muted) + '">' + dp[i][j] + "</text>";
          }
        }
        // Right panel: Character-by-character edit alignment
        s += '<line x1="404" y1="16" x2="404" y2="232" stroke="' + C.rule + '"/>';
        s += panelTitle(424, 20, "CHEAPEST CHARACTER ALIGNMENT (c_sub = " + csub + ")");
        const aw = Math.min(44, Math.floor(316 / ops.length));
        ops.forEach(function (op, i) {
          const x = 424 + i * aw;
          const isEdit = op.op !== "=";
          s += '<rect x="' + x + '" y="56" width="' + (aw - 4) + '" height="34" fill="' + C.light + '" stroke="' + (isEdit ? C.cardinal : C.rule) + '"/>';
          s += '<text x="' + (x + (aw - 4) / 2) + '" y="78" text-anchor="middle" font-size="13" font-weight="700" font-family="Menlo,monospace" fill="' + C.ink + '">' + op.ca + "</text>";
          s += '<text x="' + (x + (aw - 4) / 2) + '" y="114" text-anchor="middle" font-size="9" font-weight="700" fill="' + (isEdit ? C.cardinal : C.teal) + '">' + op.op + "</text>";
          s += '<rect x="' + x + '" y="128" width="' + (aw - 4) + '" height="34" fill="' + (isEdit ? C.light : C.white) + '" stroke="' + (isEdit ? C.cardinal : C.teal) + '"/>';
          s += '<text x="' + (x + (aw - 4) / 2) + '" y="150" text-anchor="middle" font-size="13" font-weight="700" font-family="Menlo,monospace" fill="' + (isEdit ? C.cardinal : C.teal) + '">' + op.cb + "</text>";
        });
        s += '<text x="424" y="196" font-size="12" font-weight="700" fill="' + C.ink + '">Bottom-right cell D[' + m + ',' + n + '] = ' + dp[m][n] + "</text>";
        return s + readoutBar("D('graffe', '" + b + "') = " + dp[m][n] + " (c_sub=" + csub + ")");
      }

      /* 3.4: Markov Bigram Transition Graph */
      case "cond_counts": {
        const sent = st.sent;
        const isCatRan = sent === "the cat ran";
        const isDogRan = sent === "the dog ran";
        const isDogSat = sent === "the dog sat";
        let s = arrowDefs(uid);
        s += panelTitle(16, 22, "BIGRAM TRANSITION GRAPH BUILT FROM THE 3-SENTENCE CORPUS");
        function nd(x, y, txt, active) {
          return '<rect x="' + (x - 42) + '" y="' + (y - 20) + '" width="84" height="40" fill="' + (active ? C.light : C.white) + '" stroke="' + (active ? C.cardinal : C.ink) + '" stroke-width="' + (active ? 2.2 : 1.2) + '"/>' +
                 '<text x="' + x + '" y="' + (y + 5) + '" text-anchor="middle" font-size="13" font-weight="700" font-family="Menlo,monospace" fill="' + C.ink + '">' + txt + "</text>";
        }
        // Edges: the->cat (2/3), the->dog (1/3), cat->sat (1/2), cat->ran (1/2), dog->ran (1/1), dog->sat (0/1)
        const eTheCat = isCatRan;
        const eTheDog = isDogRan || isDogSat;
        s += '<line x1="116" y1="118" x2="256" y2="74" stroke="' + (eTheCat ? C.cardinal : C.rule) + '" stroke-width="' + (eTheCat ? 2.8 : 1.4) + '" marker-end="url(#' + (eTheCat ? "ac-" : "am-") + uid + ')"/>';
        s += '<text x="180" y="84" font-size="11" font-weight="700" fill="' + (eTheCat ? C.cardinal : C.muted) + '">2/3</text>';
        s += '<line x1="116" y1="138" x2="256" y2="182" stroke="' + (eTheDog ? C.cardinal : C.rule) + '" stroke-width="' + (eTheDog ? 2.8 : 1.4) + '" marker-end="url(#' + (eTheDog ? "ac-" : "am-") + uid + ')"/>';
        s += '<text x="180" y="176" font-size="11" font-weight="700" fill="' + (eTheDog ? C.cardinal : C.muted) + '">1/3</text>';

        s += '<line x1="344" y1="68" x2="490" y2="68" stroke="' + C.rule + '" stroke-width="1.3" marker-end="url(#am-' + uid + ')"/>';
        s += '<text x="418" y="58" text-anchor="middle" font-size="10.5" fill="' + C.muted + '">1/2</text>';
        s += '<line x1="344" y1="80" x2="490" y2="176" stroke="' + (isCatRan ? C.cardinal : C.rule) + '" stroke-width="' + (isCatRan ? 2.8 : 1.3) + '" marker-end="url(#' + (isCatRan ? "ac-" : "am-") + uid + ')"/>';
        s += '<text x="408" y="114" font-size="11" font-weight="700" fill="' + (isCatRan ? C.cardinal : C.muted) + '">1/2</text>';

        s += '<line x1="344" y1="188" x2="490" y2="188" stroke="' + (isDogRan ? C.teal : C.rule) + '" stroke-width="' + (isDogRan ? 2.8 : 1.3) + '" marker-end="url(#' + (isDogRan ? "at-" : "am-") + uid + ')"/>';
        s += '<text x="418" y="206" text-anchor="middle" font-size="11" font-weight="700" fill="' + (isDogRan ? C.teal : C.muted) + '">1/1 = 1.0</text>';

        s += '<line x1="344" y1="176" x2="490" y2="80" stroke="' + (isDogSat ? C.cardinal : C.rule) + '" stroke-width="' + (isDogSat ? 2.8 : 1) + '" stroke-dasharray="5,3" marker-end="url(#' + (isDogSat ? "ac-" : "am-") + uid + ')"/>';
        s += '<text x="444" y="144" font-size="11" font-weight="700" fill="' + (isDogSat ? C.cardinal : C.muted) + '">0/1 = 0!</text>';

        s += nd(74, 128, "the", true);
        s += nd(302, 72, "cat", isCatRan);
        s += nd(302, 186, "dog", isDogRan || isDogSat);
        s += nd(536, 72, "sat", isDogSat);
        s += nd(536, 186, "ran", isCatRan || isDogRan);

        const eq = isCatRan ? ["P(cat|the) = 2/3", "P(ran|cat) = 1/2", "Product = 0.33"]
          : (isDogRan ? ["P(dog|the) = 1/3", "P(ran|dog) = 1.00", "Product = 0.33"]
            : ["P(dog|the) = 1/3", "P(sat|dog) = 0.00", "Product = 0.00"]);
        s += '<rect x="598" y="54" width="146" height="148" fill="' + C.light + '" stroke="' + (isDogSat ? C.cardinal : C.ink) + '"/>';
        s += '<text x="610" y="84" font-size="11" font-family="Menlo,monospace" fill="' + C.ink + '">' + eq[0] + "</text>";
        s += '<text x="610" y="116" font-size="11" font-family="Menlo,monospace" fill="' + (isDogSat ? C.cardinal : C.ink) + '">' + eq[1] + "</text>";
        s += '<line x1="610" y1="138" x2="732" y2="138" stroke="' + C.ink + '"/>';
        s += '<text x="610" y="168" font-size="12" font-weight="700" font-family="Menlo,monospace" fill="' + (isDogSat ? C.cardinal : C.teal) + '">' + eq[2] + "</text>";
        return s + readoutBar('"' + sent + '" -> ' + eq.join(" | "));
      }

      /* 3.5: Viterbi HMM Trellis Lattice (Chris Olah / Jurafsky style) */
      case "pos_hmm": {
        const ctx = st.ctx;
        let sN, sV, t1N, t1V, hasNow = false;
        if (ctx === "the duck") {
          t1N = 0.50; t1V = 0.005;
          sN = t1N * 0.0004; sV = t1V * 0.0002;
        } else if (ctx === "Duck") {
          t1N = 0.10; t1V = 0.15;
          sN = t1N * 0.0004; sV = t1V * 0.0002;
        } else {
          hasNow = true;
          t1N = 0.10; t1V = 0.15;
          sN = t1N * 0.0004 * 0.01; sV = t1V * 0.0002 * 0.10;
        }
        const pN = sN / (sN + sV);
        const winN = pN >= 0.5;
        let s = arrowDefs(uid);
        s += panelTitle(16, 22, "HMM / VITERBI STATE TRELLIS FOR '" + ctx + "'");
        const startLbl = ctx === "the duck" ? "DET ('the')" : "START";
        s += '<rect x="16" y="102" width="110" height="44" fill="' + C.light + '" stroke="' + C.ink + '"/>';
        s += '<text x="71" y="128" text-anchor="middle" font-size="11.5" font-weight="700" fill="' + C.ink + '">' + startLbl + "</text>";
        // Transitions to NOUN / VERB at 'duck'
        s += '<line x1="126" y1="116" x2="262" y2="76" stroke="' + (winN ? C.teal : C.rule) + '" stroke-width="' + (winN ? 2.6 : 1.4) + '" marker-end="url(#' + (winN ? "at-" : "am-") + uid + ')"/>';
        s += '<text x="184" y="82" font-size="10.5" font-weight="700" fill="' + (winN ? C.teal : C.muted) + '">P=' + t1N + "</text>";
        s += '<line x1="126" y1="132" x2="262" y2="174" stroke="' + (!winN ? C.cardinal : C.rule) + '" stroke-width="' + (!winN ? 2.6 : 1.4) + '" marker-end="url(#' + (!winN ? "ac-" : "am-") + uid + ')"/>';
        s += '<text x="184" y="176" font-size="10.5" font-weight="700" fill="' + (!winN ? C.cardinal : C.muted) + '">P=' + t1V + "</text>";

        // NOUN & VERB states at 'duck'
        s += '<rect x="268" y="48" width="174" height="54" fill="' + (winN ? C.light : C.white) + '" stroke="' + (winN ? C.teal : C.rule) + '" stroke-width="' + (winN ? 2.4 : 1.2) + '"/>';
        s += '<text x="355" y="70" text-anchor="middle" font-size="12" font-weight="700" fill="' + (winN ? C.teal : C.ink) + '">NOUN ("duck")</text>';
        s += '<text x="355" y="90" text-anchor="middle" font-size="10" font-family="Menlo,monospace" fill="' + C.muted + '">emiss 0.0004</text>';

        s += '<rect x="268" y="148" width="174" height="54" fill="' + (!winN ? C.light : C.white) + '" stroke="' + (!winN ? C.cardinal : C.rule) + '" stroke-width="' + (!winN ? 2.4 : 1.2) + '"/>';
        s += '<text x="355" y="170" text-anchor="middle" font-size="12" font-weight="700" fill="' + (!winN ? C.cardinal : C.ink) + '">VERB ("duck")</text>';
        s += '<text x="355" y="190" text-anchor="middle" font-size="10" font-family="Menlo,monospace" fill="' + C.muted + '">emiss 0.0002</text>';

        if (hasNow) {
          s += '<line x1="442" y1="75" x2="554" y2="116" stroke="' + C.rule + '" stroke-width="1.4" marker-end="url(#am-' + uid + ')"/>';
          s += '<text x="500" y="84" font-size="10" fill="' + C.muted + '">P=0.01</text>';
          s += '<line x1="442" y1="175" x2="554" y2="134" stroke="' + C.cardinal + '" stroke-width="2.8" marker-end="url(#ac-' + uid + ')"/>';
          s += '<text x="500" y="176" font-size="10.5" font-weight="700" fill="' + C.cardinal + '">P=0.10 (10x!)</text>';
          s += '<rect x="560" y="98" width="184" height="54" fill="' + C.light + '" stroke="' + C.cardinal + '" stroke-width="2"/>';
          s += '<text x="652" y="120" text-anchor="middle" font-size="12" font-weight="700" fill="' + C.cardinal + '">ADV ("now")</text>';
          s += '<text x="652" y="140" text-anchor="middle" font-size="10" fill="' + C.ink + '">Overturns NOUN -> VERB!</text>';
        } else {
          s += '<rect x="490" y="64" width="254" height="122" fill="' + C.light + '" stroke="' + C.rule + '"/>';
          s += '<text x="508" y="94" font-size="11.5" font-weight="700" fill="' + C.teal + '">NOUN: ' + sN.toExponential(1) + ' (' + (pN * 100).toFixed(1) + '%)</text>';
          s += '<text x="508" y="124" font-size="11.5" font-weight="700" fill="' + C.cardinal + '">VERB: ' + sV.toExponential(1) + ' (' + ((1 - pN) * 100).toFixed(1) + '%)</text>';
          s += '<text x="508" y="160" font-size="10.5" fill="' + C.muted + '">' + (ctx === "Duck" ? "Try 'Duck now' to see a later word flip it" : "DET -> NOUN is 100x more likely") + "</text>";
        }
        return s + readoutBar('"' + ctx + '" | NOUN ' + sN.toExponential(1) + ' vs VERB ' + sV.toExponential(1) + ' | P(NOUN)=' + (pN * 100).toFixed(1) + '% -> ' + (winN ? "NOUN" : "VERB"));
      }

      /* 3.6: DisplaCy Dependency Arc Tree + Semantic Role Box */
      case "dep_parse": {
        const dogFirst = st.sent === "dog bit man";
        const words = dogFirst ? ["The", "dog", "bit", "the", "man"] : ["The", "man", "bit", "the", "dog"];
        const pos = ["DET", "NOUN", "VERB", "DET", "NOUN"];
        const xs = [72, 186, 320, 454, 568];
        let s = arrowDefs(uid);
        s += panelTitle(16, 20, "DEPENDENCY TREE: HEAD-TO-DEPENDENT ARCS (5 TOKENS, 4 ARCS)");
        s += '<path d="M312,150 Q250,42 192,146" fill="none" stroke="' + C.cardinal + '" stroke-width="2.6" marker-end="url(#ac-' + uid + ')"/>';
        s += '<rect x="228" y="72" width="46" height="18" fill="' + C.white + '"/><text x="251" y="85" text-anchor="middle" font-size="11" font-weight="700" fill="' + C.cardinal + '">nsubj</text>';
        s += '<path d="M328,150 Q446,24 562,146" fill="none" stroke="' + C.blue + '" stroke-width="2.2" marker-end="url(#ab-' + uid + ')"/>';
        s += '<rect x="424" y="60" width="42" height="18" fill="' + C.white + '"/><text x="445" y="73" text-anchor="middle" font-size="11" font-weight="700" fill="' + C.blue + '">dobj</text>';
        s += '<path d="M178,150 Q126,104 78,146" fill="none" stroke="' + C.muted + '" stroke-width="1.5" marker-end="url(#am-' + uid + ')"/>';
        s += '<text x="128" y="116" text-anchor="middle" font-size="10" fill="' + C.muted + '">det</text>';
        s += '<path d="M560,150 Q508,104 460,146" fill="none" stroke="' + C.muted + '" stroke-width="1.5" marker-end="url(#am-' + uid + ')"/>';
        s += '<text x="510" y="116" text-anchor="middle" font-size="10" fill="' + C.muted + '">det</text>';
        words.forEach(function (w, i) {
          const isSubj = i === 1, isRoot = i === 2;
          s += '<rect x="' + (xs[i] - 42) + '" y="152" width="84" height="52" fill="' + (isSubj ? C.light : C.white) + '" stroke="' + (isSubj ? C.cardinal : (isRoot ? C.ink : C.rule)) + '" stroke-width="' + (isSubj || isRoot ? 2 : 1) + '"/>';
          s += '<text x="' + xs[i] + '" y="176" text-anchor="middle" font-size="14" font-weight="700" fill="' + (isSubj ? C.cardinal : C.ink) + '">' + w + "</text>";
          s += '<text x="' + xs[i] + '" y="196" text-anchor="middle" font-size="9.5" font-family="Menlo,monospace" fill="' + C.muted + '">' + (isRoot ? "VERB / ROOT" : pos[i]) + "</text>";
        });
        // Role extractor card on right
        s += '<rect x="628" y="48" width="116" height="156" fill="' + C.light + '" stroke="' + C.ink + '"/>';
        s += '<text x="640" y="74" font-size="10" font-weight="700" fill="' + C.muted + '">EXTRACTED</text>';
        s += '<text x="640" y="104" font-size="11" fill="' + C.ink + '">Action: bit</text>';
        s += '<text x="640" y="136" font-size="12" font-weight="700" fill="' + C.cardinal + '">Biter: ' + words[1] + "</text>";
        s += '<text x="640" y="168" font-size="11.5" font-weight="700" fill="' + C.blue + '">Bitten: ' + words[4] + "</text>";
        return s + readoutBar("biter = nsubj of bit -> " + words[1] + " | identical POS tags, opposite dependency roles");
      }

      /* 3.7: Character Regex vs Rich Token-Attribute Matcher Cards */
      case "regex_matcher": {
        const pat = st.pat;
        const m1 = pat === "regex" ? null : [1, 3]; // bought a smartphone
        const m2 = pat === "regex" ? [1, 1] : (pat === "Matcher (OP '?')" ? [1, 2] : null);
        const s1 = [
          { t: "I", l: "I", p: "PRON" },
          { t: "bought", l: "buy", p: "VERB" },
          { t: "a", l: "a", p: "DET" },
          { t: "smartphone", l: "smartphone", p: "NOUN" }
        ];
        const s2 = [
          { t: "Now", l: "now", p: "ADV" },
          { t: "buying", l: "buy", p: "VERB" },
          { t: "apps", l: "app", p: "NOUN" }
        ];
        let s = panelTitle(16, 22, pat === "regex" ? "REGEX buy\\w* SEES RAW CHARACTERS ONLY" : "SPACY MATCHER CHECKS TOKEN ATTRIBUTES (LEMMA + POS + OP)");
        function drawRow(arr, y, hitRange, verdict) {
          arr.forEach(function (tok, i) {
            const x = 16 + i * 124;
            const hit = hitRange && i >= hitRange[0] && i <= hitRange[1];
            const col = hit ? (pat === "regex" ? C.amber : C.teal) : C.rule;
            s += '<rect x="' + x + '" y="' + y + '" width="114" height="62" fill="' + (hit ? C.light : C.white) + '" stroke="' + col + '" stroke-width="' + (hit ? 2.2 : 1) + '"/>';
            s += '<text x="' + (x + 57) + '" y="' + (y + 20) + '" text-anchor="middle" font-size="12.5" font-weight="700" fill="' + C.ink + '">' + tok.t + "</text>";
            s += '<text x="' + (x + 57) + '" y="' + (y + 39) + '" text-anchor="middle" font-size="9.5" font-family="Menlo,monospace" fill="' + (pat === "regex" ? C.rule : C.blue) + '">LEMMA:' + tok.l + "</text>";
            s += '<text x="' + (x + 57) + '" y="' + (y + 54) + '" text-anchor="middle" font-size="9.5" font-family="Menlo,monospace" fill="' + (pat === "regex" ? C.rule : C.muted) + '">POS:' + tok.p + "</text>";
          });
          s += '<text x="524" y="' + (y + 36) + '" font-size="11.5" font-weight="700" fill="' + (hitRange ? (pat === "regex" ? C.amber : C.teal) : C.cardinal) + '">' + verdict + "</text>";
        }
        drawRow(s1, 44, m1, m1 ? "MATCH: 'bought a smartphone'" : "MISS (no 'buy...' prefix)");
        drawRow(s2, 136, m2, m2 ? (pat === "regex" ? "PARTIAL: 'buying' only" : "MATCH: 'buying apps'") : "MISS (DET required)");
        const hits = (m1 ? 1 : 0) + (m2 && pat !== "regex" ? 1 : 0);
        return s + readoutBar(pat + " | " + (pat === "regex" ? "Regex misses 'bought' and cannot match noun phrases" : hits + "/2 target phrases matched"));
      }

      /* 3.8: BIO vs IO Token Boundary Wall Decoder */
      case "ner_bio": {
        const isBio = st.scheme === "BIO";
        const isApple = st.sent === "Apple/$1B";
        const toks = isApple
          ? ["Apple", "buying", "U.K.", "startup", "for", "$", "1", "billion"]
          : ["He", "paid", "Alice", "Bob", "'s", "share"];
        const tags = isApple
          ? (isBio ? ["B-ORG", "O", "B-GPE", "O", "O", "B-MONEY", "I-MONEY", "I-MONEY"] : ["I-ORG", "O", "I-GPE", "O", "O", "I-MONEY", "I-MONEY", "I-MONEY"])
          : (isBio ? ["O", "O", "B-PER", "B-PER", "O", "O"] : ["O", "O", "I-PER", "I-PER", "O", "O"]);
        let s = panelTitle(16, 22, "PER-TOKEN TAGS (" + st.scheme + ")  ->  LEFT-TO-RIGHT ENTITY SPAN DECODER");
        const cw = Math.floor(728 / toks.length);
        toks.forEach(function (tok, i) {
          const x = 16 + i * cw;
          const tg = tags[i];
          const isEnt = tg !== "O";
          const isB = tg.startsWith("B-");
          const col = isB ? C.cardinal : (isEnt ? C.blue : C.rule);
          s += '<rect x="' + x + '" y="42" width="' + (cw - 8) + '" height="68" fill="' + (isEnt ? C.light : C.white) + '" stroke="' + col + '" stroke-width="' + (isEnt ? 2 : 1) + '"/>';
          if (isB) s += '<line x1="' + x + '" y1="42" x2="' + x + '" y2="110" stroke="' + C.cardinal + '" stroke-width="5"/>';
          s += '<text x="' + (x + (cw - 8) / 2) + '" y="68" text-anchor="middle" font-size="13" font-weight="700" fill="' + C.ink + '">' + esc(tok) + "</text>";
          s += '<text x="' + (x + (cw - 8) / 2) + '" y="94" text-anchor="middle" font-size="10.5" font-weight="700" font-family="Menlo,monospace" fill="' + (isEnt ? col : C.muted) + '">' + esc(tg) + "</text>";
        });
        // Decoded span brackets below
        s += panelTitle(16, 142, "RECOVERED ENTITIES");
        if (isApple) {
          const spans = [[0, 0, "Apple (ORG)", C.teal], [2, 2, "U.K. (GPE)", C.blue], [5, 7, "$1 billion (MONEY)", C.cardinal]];
          spans.forEach(function (sp) {
            const x1 = 16 + sp[0] * cw, x2 = 16 + (sp[1] + 1) * cw - 8;
            s += '<rect x="' + x1 + '" y="156" width="' + (x2 - x1) + '" height="34" fill="' + C.light + '" stroke="' + sp[3] + '" stroke-width="2"/>';
            s += '<text x="' + ((x1 + x2) / 2) + '" y="177" text-anchor="middle" font-size="11" font-weight="700" fill="' + sp[3] + '">' + sp[2] + "</text>";
          });
        } else if (isBio) {
          const x1 = 16 + 2 * cw, x2 = 16 + 3 * cw;
          s += '<rect x="' + x1 + '" y="156" width="' + (cw - 8) + '" height="34" fill="' + C.light + '" stroke="' + C.teal + '" stroke-width="2"/>';
          s += '<text x="' + (x1 + (cw - 8) / 2) + '" y="177" text-anchor="middle" font-size="11.5" font-weight="700" fill="' + C.teal + '">Alice (PER)</text>';
          s += '<rect x="' + x2 + '" y="156" width="' + (cw - 8) + '" height="34" fill="' + C.light + '" stroke="' + C.teal + '" stroke-width="2"/>';
          s += '<text x="' + (x2 + (cw - 8) / 2) + '" y="177" text-anchor="middle" font-size="11.5" font-weight="700" fill="' + C.teal + '">Bob (PER)</text>';
          s += '<text x="16" y="218" font-size="11.5" font-weight="700" fill="' + C.teal + '">B-PER opens a fresh wall right after Alice -> 2 separate people</text>';
        } else {
          const x1 = 16 + 2 * cw, w = cw * 2 - 8;
          s += '<rect x="' + x1 + '" y="156" width="' + w + '" height="34" fill="' + C.light + '" stroke="' + C.cardinal + '" stroke-width="2.4"/>';
          s += '<text x="' + (x1 + w / 2) + '" y="177" text-anchor="middle" font-size="12" font-weight="700" fill="' + C.cardinal + '">Alice Bob (MERGED INTO 1 PER!)</text>';
          s += '<text x="16" y="218" font-size="11.5" font-weight="700" fill="' + C.cardinal + '">IO has no B- boundary tag, so consecutive people collapse into one entity</text>';
        }
        return s + readoutBar(st.scheme + " on " + st.sent + " -> " + (isApple ? "3 entities" : (isBio ? "2 PER entities (Alice, Bob)" : "1 merged PER entity (boundary lost)")));
      }

      /* 4.1: Document-Term Matrix + 2D Geometric Cosine Angle Dial */
      case "bow_rows": {
        const docs = {
          d1: "dog bites man",
          d2: "man bites dog",
          d3: "dog eats meat",
          d4: "dog bites man dog bites man"
        };
        function feat(str, bigrams) {
          const ws = str.split(" ");
          const c = {};
          ws.forEach(function (w) { c[w] = (c[w] || 0) + 1; });
          if (bigrams) {
            for (let i = 0; i < ws.length - 1; i++) {
              const bg = ws[i] + "_" + ws[i + 1];
              c[bg] = (c[bg] || 0) + 1;
            }
          }
          return c;
        }
        const bi = st.ng === "(1,2)";
        const f1 = feat(docs.d1, bi);
        const f2 = feat(docs[st.pair], bi);
        const keys = Array.from(new Set(Object.keys(f1).concat(Object.keys(f2)))).sort();
        const v1 = keys.map(function (k) { return f1[k] || 0; });
        const v2 = keys.map(function (k) { return f2[k] || 0; });
        const cos = Math.min(1, Math.max(-1, cosine(v1, v2)));
        const deg = Math.acos(cos) * 180 / Math.PI;
        let s = arrowDefs(uid);
        // Left: Document-Term Matrix
        s += panelTitle(16, 22, "DOCUMENT-TERM MATRIX (" + st.ng + ", " + keys.length + " COLUMNS)");
        const show = keys.slice(0, 7);
        const cw = Math.floor(420 / show.length);
        s += '<text x="16" y="106" font-size="12" font-weight="700" fill="' + C.blue + '">d1</text>';
        s += '<text x="16" y="152" font-size="12" font-weight="700" fill="' + C.cardinal + '">' + st.pair + "</text>";
        show.forEach(function (k, i) {
          const x = 52 + i * cw;
          const lbl = k.length > 7 ? k.slice(0, 6) + "." : k;
          const isNew = k === "man_dog";
          s += '<text x="' + (x + cw / 2) + '" y="68" text-anchor="middle" font-size="9.5" font-weight="' + (isNew ? "700" : "400") + '" font-family="Menlo,monospace" fill="' + (isNew ? C.cardinal : C.muted) + '">' + esc(lbl) + "</text>";
          s += '<rect x="' + (x + 2) + '" y="80" width="' + (cw - 4) + '" height="36" fill="' + ((f1[k] || 0) ? C.light : C.white) + '" stroke="' + C.rule + '"/>';
          s += '<text x="' + (x + cw / 2) + '" y="103" text-anchor="middle" font-size="13" font-weight="700" fill="' + C.blue + '">' + (f1[k] || 0) + "</text>";
          s += '<rect x="' + (x + 2) + '" y="126" width="' + (cw - 4) + '" height="36" fill="' + ((f2[k] || 0) ? C.light : C.white) + '" stroke="' + (isNew ? C.cardinal : C.rule) + '" stroke-width="' + (isNew ? 2 : 1) + '"/>';
          s += '<text x="' + (x + cw / 2) + '" y="149" text-anchor="middle" font-size="13" font-weight="700" fill="' + C.cardinal + '">' + (f2[k] || 0) + "</text>";
        });
        s += '<text x="16" y="198" font-size="10.5" fill="' + C.muted + '">d1: "' + docs.d1 + '"</text>';
        s += '<text x="16" y="218" font-size="10.5" fill="' + C.muted + '">' + st.pair + ': "' + docs[st.pair] + '"</text>';
        // Right: Geometric angle dial
        s += '<line x1="490" y1="16" x2="490" y2="232" stroke="' + C.rule + '"/>';
        s += panelTitle(510, 22, "GEOMETRIC ANGLE THETA");
        const cx = 530, cy = 196, R = 135;
        const rad = deg * Math.PI / 180;
        const x2 = cx + Math.cos(rad) * R, y2 = cy - Math.sin(rad) * R;
        s += '<line x1="' + cx + '" y1="' + cy + '" x2="' + (cx + R) + '" y2="' + cy + '" stroke="' + C.blue + '" stroke-width="3" marker-end="url(#ab-' + uid + ')"/>';
        s += '<line x1="' + cx + '" y1="' + cy + '" x2="' + x2.toFixed(1) + '" y2="' + y2.toFixed(1) + '" stroke="' + C.cardinal + '" stroke-width="3" marker-end="url(#ac-' + uid + ')"/>';
        if (deg > 2) {
          const ar = 48;
          s += '<path d="M' + (cx + ar) + ',' + cy + ' A' + ar + ',' + ar + ' 0 0,0 ' + (cx + Math.cos(rad) * ar).toFixed(1) + ',' + (cy - Math.sin(rad) * ar).toFixed(1) + '" fill="none" stroke="' + C.amber + '" stroke-width="2"/>';
        }
        if (deg < 12) {
          s += '<text x="' + (cx + R + 6) + '" y="' + (cy + 4) + '" font-size="11" font-weight="700" fill="' + C.cardinal + '">d1, ' + st.pair + "</text>";
        } else {
          s += '<text x="' + (cx + R + 6) + '" y="' + (cy + 4) + '" font-size="11" font-weight="700" fill="' + C.blue + '">d1</text>';
          s += '<text x="' + (x2 + 6).toFixed(1) + '" y="' + (y2 - 4).toFixed(1) + '" font-size="11" font-weight="700" fill="' + C.cardinal + '">' + st.pair + "</text>";
        }
        s += '<text x="510" y="222" font-size="11.5" font-weight="700" fill="' + C.ink + '">angle = ' + deg.toFixed(1) + ' deg | cos = ' + cos.toFixed(2) + "</text>";
        return s + readoutBar("cos(d1, " + st.pair + ") " + st.ng + " = " + cos.toFixed(2) + " (angle " + deg.toFixed(1) + " deg)" + (st.pair === "d4" && bi ? ": 'man_dog' seam drops 1.00 to 0.98" : ""));
      }

      /* 4.2: Continuous TF-IDF Curves Across D=4..100 Showing Exact Crossover at D=40 */
      case "tfidf_cmp": {
        const D = Number(st.D);
        const lecK = 0.05 * Math.log(D);
        const skK = 5 * (Math.log((1 + D) / 2) + 1);
        let s = panelTitle(16, 22, "LECTURE FORMULA: count/|d| * ln(D/df)");
        s += panelTitle(396, 22, "SCIKIT-LEARN: raw count * (ln((1+D)/(1+df)) + 1)");
        s += '<line x1="378" y1="16" x2="378" y2="232" stroke="' + C.rule + '"/>';
        function drawPlot(ox, maxY, fnThe, fnKite, valK, crossAt) {
          const oy = 198, pw = 290, ph = 146;
          let g = '<line x1="' + ox + '" y1="' + (oy - ph) + '" x2="' + ox + '" y2="' + oy + '" stroke="' + C.ink + '"/>';
          g += '<line x1="' + ox + '" y1="' + oy + '" x2="' + (ox + pw) + '" y2="' + oy + '" stroke="' + C.ink + '"/>';
          const px = function (d) { return ox + ((Math.log10(d) - Math.log10(4)) / (Math.log10(100) - Math.log10(4))) * pw; };
          const py = function (v) { return oy - (v / maxY) * ph; };
          [4, 10, 40, 100].forEach(function (d) {
            const x = px(d);
            g += '<text x="' + x.toFixed(1) + '" y="' + (oy + 16) + '" text-anchor="middle" font-size="10" font-weight="' + (d === D ? "700" : "400") + '" fill="' + (d === D ? C.cardinal : C.muted) + '">D=' + d + "</text>";
          });
          const pT = [], pK = [];
          for (let i = 0; i <= 30; i++) {
            const dv = 4 * Math.pow(25, i / 30);
            pT.push(px(dv).toFixed(1) + "," + py(fnThe(dv)).toFixed(1));
            pK.push(px(dv).toFixed(1) + "," + py(fnKite(dv)).toFixed(1));
          }
          g += '<polyline points="' + pT.join(" ") + '" fill="none" stroke="' + C.muted + '" stroke-width="2" stroke-dasharray="4,2"/>';
          g += '<polyline points="' + pK.join(" ") + '" fill="none" stroke="' + C.teal + '" stroke-width="2.6"/>';
          const mx = px(D);
          g += '<circle cx="' + mx.toFixed(1) + '" cy="' + py(fnThe(D)).toFixed(1) + '" r="4.5" fill="' + C.muted + '"/>';
          g += '<circle cx="' + mx.toFixed(1) + '" cy="' + py(valK).toFixed(1) + '" r="5" fill="' + C.teal + '"/>';
          g += '<text x="' + (ox + pw - 4) + '" y="' + (py(fnKite(100)) - 8).toFixed(1) + '" text-anchor="end" font-size="10.5" font-weight="700" fill="' + C.teal + '">kite</text>';
          g += '<text x="' + (ox + pw - 4) + '" y="' + (py(fnThe(100)) - 6).toFixed(1) + '" text-anchor="end" font-size="10" fill="' + C.muted + '">the (' + fnThe(D).toFixed(0) + ')</text>';
          if (crossAt) {
            const cx = px(crossAt);
            g += '<line x1="' + cx.toFixed(1) + '" y1="' + (oy - ph) + '" x2="' + cx.toFixed(1) + '" y2="' + oy + '" stroke="' + C.cardinal + '" stroke-dasharray="3,2"/>';
            g += '<text x="' + (cx - 6).toFixed(1) + '" y="' + (oy - ph + 14) + '" text-anchor="end" font-size="9.5" font-weight="700" fill="' + C.cardinal + '">overtakes at D=40</text>';
          }
          return g;
        }
        s += drawPlot(56, 0.26, function () { return 0; }, function (d) { return 0.05 * Math.log(d); }, lecK, null);
        s += drawPlot(436, 28, function () { return 20; }, function (d) { return 5 * (Math.log((1 + d) / 2) + 1); }, skK, 40);
        return s + readoutBar("D=" + D + " | Lecture: kite=" + lecK.toFixed(3) + " vs the=0.000 | sklearn: kite=" + skK.toFixed(2) + " vs the=20.00" + (skK > 20 ? " (kite wins!)" : " (the still ahead)"));
      }

      /* 4.3: X = U_k Sigma_k V_k^T Geometric Matrix Block Factorization + Scree Curve */
      case "svd_spectrum": {
        const k = Number(st.k);
        const s2 = [5.0, 4.41421356, 3.0, 1.58578644, 1.0];
        const sig = s2.map(Math.sqrt);
        let kept = 0;
        for (let i = 0; i < k; i++) kept += s2[i];
        const pct = (kept / 15.0) * 100;
        let s = panelTitle(16, 22, "LOW-RANK FACTORIZATION BLOCKS (RANK k = " + k + ")");
        // X (5x11)
        s += '<rect x="16" y="72" width="110" height="60" fill="' + C.light + '" stroke="' + C.ink + '"/>';
        s += '<text x="71" y="106" text-anchor="middle" font-size="12" font-weight="700" fill="' + C.ink + '">X (5x11)</text>';
        s += '<text x="140" y="107" font-size="15" font-weight="700" fill="' + C.muted + '">≈</text>';
        // U_k (5 x k)
        const kw = k * 11;
        s += '<rect x="158" y="72" width="' + kw + '" height="60" fill="' + C.blue + '"/>';
        s += '<text x="' + (158 + kw / 2) + '" y="148" text-anchor="middle" font-size="10" font-weight="700" fill="' + C.blue + '">U_' + k + '</text>';
        // Sigma_k (k x k)
        const sx = 170 + kw;
        s += '<rect x="' + sx + '" y="' + (102 - kw / 2) + '" width="' + kw + '" height="' + kw + '" fill="' + C.cardinal + '"/>';
        s += '<text x="' + (sx + kw / 2) + '" y="148" text-anchor="middle" font-size="10" font-weight="700" fill="' + C.cardinal + '">Σ_' + k + '</text>';
        // V_k^T (k x 11)
        const vx = sx + kw + 12;
        s += '<rect x="' + vx + '" y="' + (102 - kw / 2) + '" width="88" height="' + kw + '" fill="' + C.teal + '"/>';
        s += '<text x="' + (vx + 44) + '" y="148" text-anchor="middle" font-size="10" font-weight="700" fill="' + C.teal + '">V_' + k + '^T</text>';
        s += '<text x="16" y="192" font-size="11" fill="' + C.muted + '">Kept numbers: ' + (5 * k + k + 11 * k) + ' vs 55 entries in X</text>';
        s += '<text x="16" y="214" font-size="11" font-weight="700" fill="' + C.cardinal + '">Discarded error ||X - X_k||_F^2 = ' + (15 - kept).toFixed(2) + "</text>";

        // Right: Scree bars + cumulative variance line
        s += '<line x1="406" y1="16" x2="406" y2="232" stroke="' + C.rule + '"/>';
        s += panelTitle(428, 22, "SINGULAR VALUES & RETAINED VARIANCE");
        const ox = 436, oy = 198, ph = 140;
        let cum = 0;
        const pts = [];
        sig.forEach(function (v, i) {
          cum += s2[i];
          const x = ox + i * 60;
          const bh = (v / 2.4) * ph;
          const keep = i < k;
          s += '<rect x="' + x + '" y="' + (oy - bh).toFixed(1) + '" width="36" height="' + bh.toFixed(1) + '" fill="' + (keep ? C.cardinal : C.rule) + '"/>';
          s += '<text x="' + (x + 18) + '" y="' + (oy - bh - 5).toFixed(1) + '" text-anchor="middle" font-size="10" font-weight="700" fill="' + (keep ? C.ink : C.muted) + '">' + v.toFixed(2) + "</text>";
          s += '<text x="' + (x + 18) + '" y="' + (oy + 16) + '" text-anchor="middle" font-size="10" fill="' + C.muted + '">s' + (i + 1) + "</text>";
          pts.push((x + 18) + "," + (oy - (cum / 15) * ph).toFixed(1));
        });
        s += '<polyline points="' + pts.join(" ") + '" fill="none" stroke="' + C.teal + '" stroke-width="2.2"/>';
        s += '<text x="738" y="48" text-anchor="end" font-size="10.5" font-weight="700" fill="' + C.teal + '">' + pct.toFixed(1) + "% kept</text>";
        return s + readoutBar("k=" + k + " | sigma kept: [" + sig.slice(0, k).map(function (x) { return x.toFixed(2); }).join(", ") + "] | Retained variance: " + pct.toFixed(1) + "%");
      }

      /* 4.4: Co-Occurrence Chain Graph + Rank-k Signed LSA Cosines */
      case "lsa_cos": {
        const k = Number(st.k);
        const table = {
          1: [0.0, 0.0, 0.0, 0.0, 0.0],
          2: [1.0, 1.0, 1.0, 0.0, 0.0],
          3: [0.98, 0.50, -0.33, 0.0, 0.0],
          5: [0.94, 0.0, 0.0, 0.0, 0.0]
        };
        const vals = table[k];
        let s = panelTitle(16, 22, "CO-OCCURRENCE CHAIN LINKING QUERY TO d3");
        // Tech chain: q -> d1 --data--> d2 --python--> d3
        const chainOk = k === 2;
        s += '<rect x="16" y="48" width="96" height="40" fill="' + C.cardinal + '"/>';
        s += '<text x="64" y="65" text-anchor="middle" font-size="10" font-weight="700" fill="' + C.white + '">Query</text>';
        s += '<text x="64" y="80" text-anchor="middle" font-size="9" fill="' + C.white + '">machine learning</text>';
        const cNodes = [
          { x: 146, t: "d1", sub: "ml, data", c: vals[0] },
          { x: 242, t: "d2", sub: "data, py", c: vals[1] },
          { x: 338, t: "d3", sub: "py, java", c: vals[2] }
        ];
        s += '<line x1="112" y1="68" x2="146" y2="68" stroke="' + (vals[0] > 0.5 ? C.teal : C.rule) + '" stroke-width="2"/>';
        s += '<line x1="214" y1="68" x2="242" y2="68" stroke="' + (chainOk ? C.teal : C.rule) + '" stroke-width="2"/>';
        s += '<text x="228" y="58" text-anchor="middle" font-size="8.5" fill="' + C.muted + '">data</text>';
        s += '<line x1="310" y1="68" x2="338" y2="68" stroke="' + (chainOk ? C.teal : C.rule) + '" stroke-width="2"/>';
        s += '<text x="324" y="58" text-anchor="middle" font-size="8.5" fill="' + C.muted + '">py</text>';
        cNodes.forEach(function (nd) {
          const col = nd.c > 0.4 ? C.teal : (nd.c < 0 ? C.cardinal : C.rule);
          s += '<rect x="' + nd.x + '" y="48" width="68" height="40" fill="' + (nd.c > 0.4 ? C.light : C.white) + '" stroke="' + col + '" stroke-width="1.8"/>';
          s += '<text x="' + (nd.x + 34) + '" y="65" text-anchor="middle" font-size="11" font-weight="700" fill="' + C.ink + '">' + nd.t + "</text>";
          s += '<text x="' + (nd.x + 34) + '" y="80" text-anchor="middle" font-size="8.5" fill="' + C.muted + '">' + nd.sub + "</text>";
        });
        // Isolated family cluster
        s += '<rect x="76" y="144" width="94" height="38" fill="' + C.white + '" stroke="' + (k === 1 ? C.amber : C.rule) + '" stroke-width="' + (k === 1 ? 2 : 1) + '"/>';
        s += '<text x="123" y="167" text-anchor="middle" font-size="10.5" fill="' + C.ink + '">d4 (family, kids)</text>';
        s += '<line x1="170" y1="163" x2="220" y2="163" stroke="' + (k === 1 ? C.amber : C.rule) + '" stroke-width="1.6"/>';
        s += '<rect x="220" y="144" width="98" height="38" fill="' + C.white + '" stroke="' + (k === 1 ? C.amber : C.rule) + '" stroke-width="' + (k === 1 ? 2 : 1) + '"/>';
        s += '<text x="269" y="167" text-anchor="middle" font-size="10.5" fill="' + C.ink + '">d5 (kids, holiday)</text>';
        s += '<text x="16" y="212" font-size="10.5" fill="' + C.muted + '">' + (k === 1 ? "k=1 captures ONLY the family cluster axis!" : (k === 2 ? "k=2 merges the tech chain onto axis 2 -> d3 = 1.00!" : (k === 5 ? "Full rank k=5 returns to exact-word cosine (d3=0)" : "k=3 splits d1 & d3 apart on axis 3"))) + "</text>";

        // Right: Signed cosine bars
        s += '<line x1="424" y1="16" x2="424" y2="232" stroke="' + C.rule + '"/>';
        s += panelTitle(444, 22, "LSA COSINE WITH QUERY (RANK k = " + k + ")");
        const zeroX = 562;
        s += '<line x1="' + zeroX + '" y1="40" x2="' + zeroX + '" y2="218" stroke="' + C.ink + '"/>';
        ["d1 (tech)", "d2 (bridge)", "d3 (no shared)", "d4 (family)", "d5 (family)"].forEach(function (lbl, i) {
          const v = vals[i];
          const y = 48 + i * 33;
          const len = Math.abs(v) * 124;
          const bx = v >= 0 ? zeroX : zeroX - len;
          const col = i === 2 && v > 0.5 ? C.teal : (v < 0 ? C.cardinal : C.blue);
          s += '<text x="444" y="' + (y + 15) + '" font-size="10.5" fill="' + C.ink + '">' + lbl + "</text>";
          if (len > 1) s += '<rect x="' + bx.toFixed(1) + '" y="' + y + '" width="' + len.toFixed(1) + '" height="20" fill="' + col + '"/>';
          s += '<text x="' + (v >= 0 ? zeroX + len + 6 : zeroX + 6).toFixed(1) + '" y="' + (y + 15) + '" font-size="11" font-weight="700" fill="' + C.ink + '">' + v.toFixed(2) + "</text>";
        });
        return s + readoutBar("k=" + k + " | cosines: [" + vals.map(function (v) { return v.toFixed(2); }).join(", ") + "] | cos(query, d3) = " + vals[2].toFixed(2));
      }

      /* 4.5: LDA Document-Topic & Topic-Word Urn Plates (Blei's Generative Story) */
      case "lda_gibbs": {
        const beta = Number(st.beta);
        const pA = (1 + beta) / (1 + 2 * beta);
        const pB = 1 - pA;
        let s = arrowDefs(uid);
        s += panelTitle(16, 22, "GIBBS SAMPLING FOR LAST 'money' IN 'bank(A) money(A) dog(B) cat(B) money(?)'");
        // Urn 1: Doc-Topic (tied 2:2 -> cancels alpha)
        s += '<rect x="16" y="44" width="208" height="172" fill="' + C.light + '" stroke="' + C.ink + '"/>';
        s += '<text x="120" y="68" text-anchor="middle" font-size="11" font-weight="700" fill="' + C.ink + '">1. Doc-Topic Factor</text>';
        s += '<text x="120" y="92" text-anchor="middle" font-size="11" font-family="Menlo,monospace" fill="' + C.teal + '">A: (2 + alpha)</text>';
        s += '<text x="120" y="116" text-anchor="middle" font-size="11" font-family="Menlo,monospace" fill="' + C.amber + '">B: (2 + alpha)</text>';
        s += '<line x1="36" y1="134" x2="204" y2="134" stroke="' + C.rule + '"/>';
        s += '<text x="120" y="158" text-anchor="middle" font-size="10.5" font-weight="700" fill="' + C.muted + '">Tied 2 vs 2 in doc</text>';
        s += '<text x="120" y="178" text-anchor="middle" font-size="10.5" fill="' + C.muted + '">-> (2+alpha) cancels!</text>';
        s += '<text x="240" y="136" font-size="18" font-weight="700" fill="' + C.ink + '">x</text>';
        // Urn 2: Topic-Word counts + beta
        s += '<rect x="262" y="44" width="230" height="172" fill="' + C.white + '" stroke="' + C.ink + '"/>';
        s += '<text x="377" y="68" text-anchor="middle" font-size="11" font-weight="700" fill="' + C.ink + '">2. Word-in-Topic Factor</text>';
        s += '<rect x="278" y="84" width="198" height="48" fill="' + C.light + '" stroke="' + C.teal + '"/>';
        s += '<text x="377" y="104" text-anchor="middle" font-size="11" font-weight="700" fill="' + C.teal + '">Topic A has "money" x1</text>';
        s += '<text x="377" y="122" text-anchor="middle" font-size="10.5" font-family="Menlo,monospace" fill="' + C.ink + '">(1 + ' + beta + ') / (2 + ' + (4 * beta).toFixed(2) + ')</text>';
        s += '<rect x="278" y="148" width="198" height="48" fill="' + C.white + '" stroke="' + C.amber + '"/>';
        s += '<text x="377" y="168" text-anchor="middle" font-size="11" font-weight="700" fill="' + C.amber + '">Topic B has "money" x0</text>';
        s += '<text x="377" y="186" text-anchor="middle" font-size="10.5" font-family="Menlo,monospace" fill="' + C.ink + '">(0 + ' + beta + ') / (2 + ' + (4 * beta).toFixed(2) + ')</text>';
        s += '<line x1="492" y1="130" x2="528" y2="130" stroke="' + C.ink + '" stroke-width="2" marker-end="url(#ai-' + uid + ')"/>';
        // Right: Posterior pie/stacked column
        s += '<rect x="536" y="44" width="208" height="172" fill="' + C.light + '" stroke="' + C.rule + '"/>';
        s += '<text x="640" y="68" text-anchor="middle" font-size="11" font-weight="700" fill="' + C.ink + '">3. Gibbs Draw P(z)</text>';
        const hA = pA * 116, hB = pB * 116;
        s += '<rect x="556" y="82" width="52" height="' + hA.toFixed(1) + '" fill="' + C.teal + '"/>';
        s += '<rect x="556" y="' + (82 + hA).toFixed(1) + '" width="52" height="' + hB.toFixed(1) + '" fill="' + C.amber + '"/>';
        s += '<text x="622" y="114" font-size="13" font-weight="700" fill="' + C.teal + '">A: ' + (pA * 100).toFixed(1) + "%</text>";
        s += '<text x="622" y="156" font-size="12" font-weight="700" fill="' + C.amber + '">B: ' + (pB * 100).toFixed(1) + "%</text>";
        return s + readoutBar("beta=" + beta + " | P(Topic A) = " + (pA * 100).toFixed(1) + "% | P(Topic B) = " + (pB * 100).toFixed(1) + "% (alpha cancels out)");
      }

      /* 5.1: Bayes Odds Multiplication Flow (Prior x 5x 'refund' x 2x 'now' = Posterior) */
      case "nb_prior": {
        const p = Number(st.prior);
        const ls = Math.log(p) + Math.log(0.05) + Math.log(0.04);
        const lh = Math.log(1 - p) + Math.log(0.01) + Math.log(0.02);
        const post = 1 / (1 + Math.exp(lh - ls));
        const pred = post > 0.5005 ? "SPAM" : (post < 0.4995 ? "TIE (0.50)" : "HAM");
        const verdictCol = post > 0.5005 ? C.cardinal : (post < 0.4995 ? C.teal : C.amber);
        let s = arrowDefs(uid);
        s += panelTitle(16, 22, "BAYES RULE ODDS UPDATE FOR EMAIL 'refund now'");
        const boxes = [
          { x: 16, w: 150, t: "Prior P(spam)", v: (p * 100).toFixed(2) + "%", sub: "odds " + (p / (1 - p)).toFixed(2) + ":1", col: C.ink },
          { x: 196, w: 150, t: "Word 'refund'", v: "x 5.0", sub: "0.05 / 0.01", col: C.cardinal },
          { x: 376, w: 150, t: "Word 'now'", v: "x 2.0", sub: "0.04 / 0.02", col: C.cardinal },
          { x: 556, w: 188, t: "Posterior P(spam|x)", v: (post * 100).toFixed(1) + "%", sub: "Decision: " + pred, col: verdictCol }
        ];
        boxes.forEach(function (b, i) {
          s += '<rect x="' + b.x + '" y="46" width="' + b.w + '" height="88" fill="' + (i === 3 ? C.light : C.white) + '" stroke="' + b.col + '" stroke-width="' + (i === 3 ? 2.4 : 1.5) + '"/>';
          s += '<text x="' + (b.x + b.w / 2) + '" y="68" text-anchor="middle" font-size="10.5" font-weight="700" fill="' + C.muted + '">' + b.t + "</text>";
          s += '<text x="' + (b.x + b.w / 2) + '" y="100" text-anchor="middle" font-size="18" font-weight="700" font-family="Menlo,monospace" fill="' + b.col + '">' + b.v + "</text>";
          s += '<text x="' + (b.x + b.w / 2) + '" y="122" text-anchor="middle" font-size="10" fill="' + C.muted + '">' + b.sub + "</text>";
          if (i < 3) s += '<line x1="' + (b.x + b.w) + '" y1="90" x2="' + (boxes[i + 1].x - 4) + '" y2="90" stroke="' + C.ink + '" stroke-width="1.8" marker-end="url(#ai-' + uid + ')"/>';
        });
        // Probability slider gauge below
        s += '<rect x="16" y="164" width="728" height="24" fill="' + C.light + '" stroke="' + C.rule + '"/>';
        s += '<rect x="16" y="164" width="' + (post * 728).toFixed(1) + '" height="24" fill="' + verdictCol + '"/>';
        s += '<line x1="380" y1="154" x2="380" y2="198" stroke="' + C.ink + '" stroke-width="2" stroke-dasharray="3,2"/>';
        s += '<text x="380" y="216" text-anchor="middle" font-size="10.5" fill="' + C.muted + '">0.50 flip boundary (exact tie at prior P(spam) = 1/11 ≈ 0.0909 because words give 10:1 odds)</text>';
        return s + readoutBar("P(spam)=" + p + " | log Spam=" + ls.toFixed(2) + " | log Ham=" + lh.toFixed(2) + " | P(spam|email)=" + post.toFixed(3) + " -> " + pred);
      }

      /* 5.2: Probability Simplex Redistribution under Laplace Smoothing alpha */
      case "laplace_alpha": {
        const a = Number(st.alpha);
        const denom = 20 + 100 * a;
        const p0 = a / denom;
        const p5 = (5 + a) / denom;
        const unif = 0.01;
        let s = panelTitle(16, 22, "PROBABILITY MASS REDISTRIBUTION (|V| = 100, CLASS TOTAL = 20 WORDS)");
        // Show 5 representative words: N=5, N=3, N=1, unseen1, unseen2
        const words = [
          { lbl: "seen 5x", c: 5 },
          { lbl: "seen 3x", c: 3 },
          { lbl: "seen 1x", c: 1 },
          { lbl: "unseen 'invoice'", c: 0 },
          { lbl: "unseen 'wire'", c: 0 }
        ];
        const oy = 198, ph = 144, maxP = 0.26;
        const unifY = oy - (unif / maxP) * ph;
        s += '<line x1="34" y1="' + oy + '" x2="736" y2="' + oy + '" stroke="' + C.ink + '"/>';
        s += '<line x1="34" y1="' + unifY.toFixed(1) + '" x2="736" y2="' + unifY.toFixed(1) + '" stroke="' + C.amber + '" stroke-dasharray="4,3"/>';
        s += '<text x="736" y="44" text-anchor="end" font-size="10" font-weight="700" fill="' + C.amber + '">Dashed amber: uniform limit 1/|V| = 0.010</text>';
        words.forEach(function (w, i) {
          const pv = (w.c + a) / denom;
          const bh = Math.max(2, (pv / maxP) * ph);
          const x = 58 + i * 136;
          const col = w.c === 0 ? (a === 0 ? C.cardinal : C.teal) : C.blue;
          s += '<rect x="' + x + '" y="' + (oy - bh).toFixed(1) + '" width="76" height="' + bh.toFixed(1) + '" fill="' + col + '"/>';
          s += '<text x="' + (x + 38) + '" y="' + (oy - bh - 6).toFixed(1) + '" text-anchor="middle" font-size="11" font-weight="700" font-family="Menlo,monospace" fill="' + col + '">' + pv.toFixed(4) + "</text>";
          s += '<text x="' + (x + 38) + '" y="' + (oy + 18) + '" text-anchor="middle" font-size="10.5" fill="' + C.ink + '">' + w.lbl + "</text>";
        });
        if (a === 0) s += '<text x="580" y="138" text-anchor="middle" font-size="11.5" font-weight="700" fill="' + C.cardinal + '">ln(0) = -inf vetoes entire email!</text>';
        return s + readoutBar("alpha=" + a + " | P(unseen)=" + p0.toFixed(4) + " | P(seen 5x)=" + p5.toFixed(4) + " | sum over 100 words = 1.000");
      }

      /* 5.3: Naive Bayes Double-Counting vs Logistic Regression Weight Splitting Network */
      case "logreg_dup": {
        const dup = !!st.dup;
        const pNb = dup ? 16 / 17 : 0.80;
        const pLr = 0.80;
        let s = arrowDefs(uid);
        s += panelTitle(16, 22, "NAIVE BAYES: MULTIPLIES CORRELATED FEATURES INDEPENDENTLY", dup ? C.cardinal : C.blue);
        s += panelTitle(396, 22, "LOGISTIC REGRESSION: SPLITS WEIGHT ACROSS DUPLICATES", C.teal);
        s += '<line x1="378" y1="16" x2="378" y2="232" stroke="' + C.rule + '"/>';
        // Left: NB wiring
        s += '<rect x="16" y="48" width="96" height="34" fill="' + C.light + '" stroke="' + C.ink + '"/><text x="64" y="69" text-anchor="middle" font-size="11.5" font-weight="700" fill="' + C.ink + '">"york"</text>';
        s += '<line x1="112" y1="65" x2="210" y2="108" stroke="' + C.blue + '" stroke-width="2" marker-end="url(#ab-' + uid + ')"/>';
        s += '<text x="164" y="76" font-size="10" font-weight="700" fill="' + C.blue + '">x 4:1</text>';
        if (dup) {
          s += '<rect x="16" y="132" width="96" height="34" fill="' + C.light + '" stroke="' + C.cardinal + '" stroke-width="2"/><text x="64" y="153" text-anchor="middle" font-size="11.5" font-weight="700" fill="' + C.cardinal + '">"new" (copy)</text>';
          s += '<line x1="112" y1="149" x2="210" y2="122" stroke="' + C.cardinal + '" stroke-width="2.2" marker-end="url(#ac-' + uid + ')"/>';
          s += '<text x="164" y="156" font-size="10" font-weight="700" fill="' + C.cardinal + '">x 4:1 AGAIN!</text>';
        }
        s += '<rect x="216" y="88" width="144" height="58" fill="' + (dup ? C.light : C.white) + '" stroke="' + (dup ? C.cardinal : C.blue) + '" stroke-width="2"/>';
        s += '<text x="288" y="114" text-anchor="middle" font-size="16" font-weight="700" font-family="Menlo,monospace" fill="' + (dup ? C.cardinal : C.blue) + '">' + pNb.toFixed(3) + "</text>";
        s += '<text x="288" y="134" text-anchor="middle" font-size="9.5" fill="' + C.muted + '">' + (dup ? "Overconfident (16:1)" : "Exact odds (4:1)") + "</text>";

        // Right: LogReg wiring
        s += '<rect x="396" y="48" width="96" height="34" fill="' + C.light + '" stroke="' + C.ink + '"/><text x="444" y="69" text-anchor="middle" font-size="11.5" font-weight="700" fill="' + C.ink + '">"york"</text>';
        s += '<line x1="492" y1="65" x2="590" y2="108" stroke="' + C.teal + '" stroke-width="2" marker-end="url(#at-' + uid + ')"/>';
        s += '<text x="546" y="76" font-size="10" font-weight="700" fill="' + C.teal + '">w=' + (dup ? "1.39" : "2.77") + "</text>";
        if (dup) {
          s += '<rect x="396" y="132" width="96" height="34" fill="' + C.light + '" stroke="' + C.teal + '" stroke-width="2"/><text x="444" y="153" text-anchor="middle" font-size="11.5" font-weight="700" fill="' + C.teal + '">"new" (copy)</text>';
          s += '<line x1="492" y1="149" x2="590" y2="122" stroke="' + C.teal + '" stroke-width="2" marker-end="url(#at-' + uid + ')"/>';
          s += '<text x="546" y="156" font-size="10" font-weight="700" fill="' + C.teal + '">w=1.39</text>';
        }
        s += '<rect x="596" y="88" width="148" height="58" fill="' + C.light + '" stroke="' + C.teal + '" stroke-width="2"/>';
        s += '<text x="670" y="114" text-anchor="middle" font-size="16" font-weight="700" font-family="Menlo,monospace" fill="' + C.teal + '">' + pLr.toFixed(3) + "</text>";
        s += '<text x="670" y="134" text-anchor="middle" font-size="9.5" fill="' + C.muted + '">z = 1.39 unchanged</text>';
        s += '<text x="396" y="210" font-size="10.5" fill="' + C.teal + '">Total weight w_york + w_new = 2.77; bias b = -1.39 -> sigma(1.39) = 0.800</text>';
        return s + readoutBar((dup ? "Duplicate ON" : "Duplicate OFF") + " | Naive Bayes " + pNb.toFixed(3) + " vs LogReg " + pLr.toFixed(3));
      }

      /* 5.4: Live 5x5 Ordinal Confusion Matrix + Quadratic Penalty Weights */
      case "qwk_dist": {
        const d = Number(st.d);
        const rows = {
          1: { acc: 0.80, f1: 0.788, qwk: 0.941, score: 0.864 },
          2: { acc: 0.80, f1: 0.800, qwk: 0.750, score: 0.775 },
          3: { acc: 0.80, f1: 0.788, qwk: 0.471, score: 0.629 },
          4: { acc: 0.80, f1: 0.800, qwk: 0.200, score: 0.500 }
        }[d];
        // Build actual 5x5 confusion matrix for 20 reviews (4/class, two 1s -> 1+d, two 5s -> 5-d)
        const cm = Array.from({ length: 5 }, function () { return Array(5).fill(0); });
        cm[0][0] = 2; cm[0][d] = 2;
        cm[1][1] = 4; cm[2][2] = 4; cm[3][3] = 4;
        cm[4][4] = 2; cm[4][4 - d] = 2;
        let s = panelTitle(16, 20, "5x5 CONFUSION MATRIX (w = " + (d * d) + "/16)");
        const ox = 56, oy = 42, sz = 36;
        for (let j = 0; j < 5; j++) {
          s += '<text x="' + (ox + j * sz + sz / 2) + '" y="36" text-anchor="middle" font-size="10.5" font-weight="700" fill="' + C.muted + '">P' + (j + 1) + "</text>";
        }
        for (let i = 0; i < 5; i++) {
          s += '<text x="38" y="' + (oy + i * sz + 22) + '" text-anchor="middle" font-size="10.5" font-weight="700" fill="' + C.muted + '">T' + (i + 1) + "</text>";
          for (let j = 0; j < 5; j++) {
            const v = cm[i][j];
            const isDiag = i === j;
            const isErr = v > 0 && !isDiag;
            const x = ox + j * sz, y = oy + i * sz;
            s += '<rect x="' + x + '" y="' + y + '" width="' + sz + '" height="' + sz + '" fill="' + (isErr ? C.cardinal : (isDiag ? C.light : C.white)) + '" stroke="' + (isErr ? C.cardinal : C.rule) + '"/>';
            s += '<text x="' + (x + sz / 2) + '" y="' + (y + 22) + '" text-anchor="middle" font-size="12" font-weight="' + (v ? "700" : "400") + '" fill="' + (isErr ? C.white : (v ? C.teal : C.rule)) + '">' + v + "</text>";
          }
        }
        // Right: Metrics panel
        s += '<line x1="274" y1="16" x2="274" y2="232" stroke="' + C.rule + '"/>';
        s += panelTitle(298, 20, "SAME 16/20 RIGHT: ONLY ERROR DISTANCE d CHANGES");
        const items = [
          { lbl: "Accuracy (blind to d)", v: rows.acc, col: C.muted },
          { lbl: "Macro-F1 (blind to d)", v: rows.f1, col: C.blue },
          { lbl: "QWK (penalizes d^2)", v: rows.qwk, col: C.cardinal },
          { lbl: "Exam 1 Score (avg)", v: rows.score, col: C.teal }
        ];
        items.forEach(function (it, i) {
          const y = 48 + i * 44;
          s += '<text x="298" y="' + y + '" font-size="11.5" font-weight="700" fill="' + C.ink + '">' + it.lbl + "</text>";
          s += '<rect x="298" y="' + (y + 8) + '" width="' + (it.v * 350).toFixed(1) + '" height="18" fill="' + it.col + '"/>';
          s += '<text x="' + (306 + it.v * 350).toFixed(1) + '" y="' + (y + 21) + '" font-size="11.5" font-weight="700" font-family="Menlo,monospace" fill="' + C.ink + '">' + it.v.toFixed(3) + "</text>";
        });
        return s + readoutBar("d=" + d + " (weight " + (d * d) + "/16) | Acc 0.80 | Macro-F1 " + rows.f1.toFixed(2) + " | QWK " + rows.qwk.toFixed(3) + " | Score " + rows.score.toFixed(3));
      }

      /* 5.5: Official SHAP Additive Waterfall + Sigmoid Probability Curve */
      case "shap_not": {
        const present = st.has_not === "present";
        const phi0 = 0.20;
        const phiApp = 0.9 * (1 - 0.20); // +0.72
        const phiNot = -1.8 * ((present ? 1 : 0) - 0.14); // -1.548 or +0.252
        const fx = phi0 + phiApp + phiNot;
        const prob = sigmoid(fx);
        let s = panelTitle(16, 22, "SHAP ADDITIVE WATERFALL: f(x) = phi_0 + sum(phi_j)");
        const ox = 220, sc = 96; // logit 0 at x=220
        function lx(v) { return ox + v * sc; }
        s += '<line x1="' + ox + '" y1="40" x2="' + ox + '" y2="210" stroke="' + C.ink + '" stroke-dasharray="3,2"/>';
        s += '<text x="' + ox + '" y="224" text-anchor="middle" font-size="10" fill="' + C.muted + '">logit 0 (P=0.50)</text>';
        // Waterfall steps: 0->phi0, phi0->phi0+phiApp, ->fx
        const steps = [
          { lbl: "Base phi_0", x0: 0, x1: phi0, v: "+0.20", col: C.muted, y: 52 },
          { lbl: "+ 'approved'", x0: phi0, x1: phi0 + phiApp, v: "+0.72", col: C.teal, y: 94 },
          { lbl: present ? "+ 'not' present" : "+ 'not' absent!", x0: phi0 + phiApp, x1: fx, v: (phiNot >= 0 ? "+" : "") + phiNot.toFixed(2), col: phiNot < 0 ? C.cardinal : C.teal, y: 136 },
          { lbl: "Final f(x)", x0: 0, x1: fx, v: (fx >= 0 ? "+" : "") + fx.toFixed(2), col: fx < 0 ? C.cardinal : C.blue, y: 178 }
        ];
        steps.forEach(function (stRow) {
          const a = lx(stRow.x0), b = lx(stRow.x1);
          s += '<text x="16" y="' + (stRow.y + 16) + '" font-size="11" font-weight="700" fill="' + C.ink + '">' + stRow.lbl + "</text>";
          s += '<rect x="' + Math.min(a, b).toFixed(1) + '" y="' + stRow.y + '" width="' + Math.max(3, Math.abs(b - a)).toFixed(1) + '" height="22" fill="' + stRow.col + '"/>';
          s += '<text x="' + (Math.max(a, b) + 6).toFixed(1) + '" y="' + (stRow.y + 15) + '" font-size="10.5" font-weight="700" font-family="Menlo,monospace" fill="' + stRow.col + '">' + stRow.v + "</text>";
        });
        // Right: Sigmoid probability curve with glowing dot at (fx, prob)
        s += '<line x1="436" y1="16" x2="436" y2="232" stroke="' + C.rule + '"/>';
        s += panelTitle(456, 22, "SIGMOID PROBABILITY P(POSITIVE)");
        const sx = 472, sy = 198, sw = 256, sh = 148;
        s += '<line x1="' + sx + '" y1="' + sy + '" x2="' + (sx + sw) + '" y2="' + sy + '" stroke="' + C.ink + '"/>';
        s += '<line x1="' + (sx + sw / 2) + '" y1="' + (sy - sh) + '" x2="' + (sx + sw / 2) + '" y2="' + sy + '" stroke="' + C.rule + '" stroke-dasharray="3,2"/>';
        const sigPts = [];
        for (let i = 0; i <= 40; i++) {
          const z = -3 + (i / 40) * 6;
          sigPts.push((sx + ((z + 3) / 6) * sw).toFixed(1) + "," + (sy - sigmoid(z) * sh).toFixed(1));
        }
        s += '<polyline points="' + sigPts.join(" ") + '" fill="none" stroke="' + C.ink + '" stroke-width="2"/>';
        const px = sx + ((fx + 3) / 6) * sw, py = sy - prob * sh;
        const pCol = prob >= 0.5 ? C.teal : C.cardinal;
        s += '<circle cx="' + px.toFixed(1) + '" cy="' + py.toFixed(1) + '" r="6" fill="' + pCol + '"/>';
        s += '<text x="' + (px - 10).toFixed(1) + '" y="' + (py - 12).toFixed(1) + '" text-anchor="end" font-size="12" font-weight="700" fill="' + pCol + '">P = ' + prob.toFixed(3) + "</text>";
        s += '<text x="600" y="220" text-anchor="middle" font-size="10.5" font-weight="700" fill="' + pCol + '">' + (present ? "Correctly NEGATIVE" : "Flipped POSITIVE by stopword removal!") + "</text>";
        return s + readoutBar("'not' " + st.has_not + " | phi_not=" + (phiNot >= 0 ? "+" : "") + phiNot.toFixed(2) + " | f(x)=" + fx.toFixed(2) + " | P(pos)=" + prob.toFixed(3));
      }

      default:
        return null;
    }
  }

  function renderStage6to10(type, st, uid) {
    switch (type) {
      /* 6.1: 3Blue1Brown 2D Input Plane + Hidden ReLU Bending Network + Truth Table */
      case "xor_relu": {
        const useRelu = !!st.relu;
        const act = function (z) { return useRelu ? Math.max(0, z) : z; };
        const pts = [[0, 0, 0], [0, 1, 1], [1, 0, 1], [1, 1, 0]];
        let s = arrowDefs(uid);
        // Left: 2D input space (x1, x2)
        s += panelTitle(16, 22, "1. 2D INPUT SPACE (XOR)");
        const ox = 54, oy = 200, sz = 136;
        s += '<line x1="' + ox + '" y1="' + (oy - sz) + '" x2="' + ox + '" y2="' + oy + '" stroke="' + C.ink + '"/>';
        s += '<line x1="' + ox + '" y1="' + oy + '" x2="' + (ox + sz) + '" y2="' + oy + '" stroke="' + C.ink + '"/>';
        s += '<text x="' + (ox + sz + 8) + '" y="' + (oy + 4) + '" font-size="10.5" fill="' + C.muted + '">x1</text>';
        s += '<text x="' + (ox - 10) + '" y="' + (oy - sz - 4) + '" font-size="10.5" fill="' + C.muted + '">x2</text>';
        if (useRelu) {
          // Two ReLU fold boundaries: x1+x2=0.5 and x1+x2=1.5
          s += '<polygon points="' + (ox + 0.35 * sz) + ',' + oy + ' ' + ox + ',' + (oy - 0.35 * sz) + ' ' + ox + ',' + (oy - sz) + ' ' + (ox + 0.55 * sz) + ',' + (oy - sz) + ' ' + (ox + sz) + ',' + (oy - 0.55 * sz) + ' ' + (ox + sz) + ',' + oy + '" fill="' + C.light + '"/>';
          s += '<line x1="' + ox + '" y1="' + (oy - 0.35 * sz) + '" x2="' + (ox + 0.35 * sz) + '" y2="' + oy + '" stroke="' + C.teal + '" stroke-width="1.8" stroke-dasharray="4,2"/>';
          s += '<line x1="' + (ox + 0.55 * sz) + '" y1="' + (oy - sz) + '" x2="' + (ox + sz) + '" y2="' + (oy - 0.55 * sz) + '" stroke="' + C.teal + '" stroke-width="1.8" stroke-dasharray="4,2"/>';
        } else {
          s += '<line x1="' + ox + '" y1="' + (oy - 0.8 * sz) + '" x2="' + (ox + 0.8 * sz) + '" y2="' + oy + '" stroke="' + C.cardinal + '" stroke-width="2" stroke-dasharray="4,3"/>';
          s += '<text x="' + (ox + 72) + '" y="' + (oy - 106) + '" font-size="9.5" font-weight="700" fill="' + C.cardinal + '">1 line cannot split!</text>';
        }
        pts.forEach(function (p) {
          const cx = ox + p[0] * (sz - 24) + 12, cy = oy - p[1] * (sz - 24) - 12;
          const isOne = p[2] === 1;
          s += '<circle cx="' + cx + '" cy="' + cy + '" r="8" fill="' + (isOne ? C.teal : C.white) + '" stroke="' + (isOne ? C.teal : C.cardinal) + '" stroke-width="2.2"/>';
          s += '<text x="' + cx + '" y="' + (cy + 3.5) + '" text-anchor="middle" font-size="9.5" font-weight="700" fill="' + (isOne ? C.white : C.cardinal) + '">' + p[2] + "</text>";
        });

        // Middle: 2-2-1 MLP Architecture Diagram
        s += '<line x1="234" y1="16" x2="234" y2="232" stroke="' + C.rule + '"/>';
        s += panelTitle(252, 22, "2. HIDDEN LAYER (" + (useRelu ? "ReLU ON" : "LINEAR COLLAPSE") + ")");
        const inPos = [[278, 92, "x1"], [278, 172, "x2"]];
        const hidPos = [[376, 86, "h1"], [376, 178, "h2"]];
        const outP = [468, 132, "y"];
        inPos.forEach(function (a) {
          hidPos.forEach(function (b) {
            s += '<line x1="' + (a[0] + 18) + '" y1="' + a[1] + '" x2="' + (b[0] - 20) + '" y2="' + b[1] + '" stroke="' + C.muted + '" stroke-width="1.4"/>';
          });
        });
        s += '<line x1="' + (hidPos[0][0] + 22) + '" y1="' + hidPos[0][1] + '" x2="' + (outP[0] - 20) + '" y2="' + outP[1] + '" stroke="' + C.teal + '" stroke-width="2"/>';
        s += '<text x="424" y="96" font-size="10" font-weight="700" fill="' + C.teal + '">+1</text>';
        s += '<line x1="' + (hidPos[1][0] + 22) + '" y1="' + hidPos[1][1] + '" x2="' + (outP[0] - 20) + '" y2="' + outP[1] + '" stroke="' + C.cardinal + '" stroke-width="2"/>';
        s += '<text x="424" y="172" font-size="10" font-weight="700" fill="' + C.cardinal + '">-2</text>';
        inPos.forEach(function (n) {
          s += '<circle cx="' + n[0] + '" cy="' + n[1] + '" r="18" fill="' + C.light + '" stroke="' + C.ink + '" stroke-width="1.4"/>';
          s += '<text x="' + n[0] + '" y="' + (n[1] + 4) + '" text-anchor="middle" font-size="11.5" font-weight="700" fill="' + C.ink + '">' + n[2] + "</text>";
        });
        hidPos.forEach(function (n, idx) {
          s += '<circle cx="' + n[0] + '" cy="' + n[1] + '" r="22" fill="' + (useRelu ? C.light : C.white) + '" stroke="' + (useRelu ? C.teal : C.cardinal) + '" stroke-width="2"/>';
          s += '<text x="' + n[0] + '" y="' + (n[1] + 4) + '" text-anchor="middle" font-size="11" font-weight="700" fill="' + C.ink + '">' + n[2] + "</text>";
          s += '<text x="' + n[0] + '" y="' + (n[1] + (idx === 0 ? -28 : 36)) + '" text-anchor="middle" font-size="9.5" fill="' + C.muted + '">' + (idx === 0 ? (useRelu ? "ReLU(x1+x2)" : "x1+x2") : (useRelu ? "ReLU(x1+x2-1)" : "x1+x2-1")) + "</text>";
        });
        s += '<circle cx="' + outP[0] + '" cy="' + outP[1] + '" r="20" fill="' + (useRelu ? C.teal : C.cardinal) + '"/>';
        s += '<text x="' + outP[0] + '" y="' + (outP[1] + 4) + '" text-anchor="middle" font-size="12" font-weight="700" fill="' + C.white + '">y</text>';

        // Right: Truth table (explicit column alignment)
        s += '<line x1="510" y1="16" x2="510" y2="232" stroke="' + C.rule + '"/>';
        s += panelTitle(528, 22, "3. NETWORK OUTPUTS");
        s += '<text x="528" y="48" font-size="10" font-weight="700" fill="' + C.muted + '">(x1,x2)</text>';
        s += '<text x="594" y="48" text-anchor="middle" font-size="10" font-weight="700" fill="' + C.muted + '">h1</text>';
        s += '<text x="628" y="48" text-anchor="middle" font-size="10" font-weight="700" fill="' + C.muted + '">h2</text>';
        s += '<text x="664" y="48" text-anchor="middle" font-size="10" font-weight="700" fill="' + C.ink + '">y</text>';
        s += '<text x="714" y="48" text-anchor="middle" font-size="10" font-weight="700" fill="' + C.muted + '">XOR</text>';
        s += '<line x1="528" y1="56" x2="740" y2="56" stroke="' + C.ink + '"/>';
        pts.forEach(function (p, i) {
          const h1 = act(p[0] + p[1]), h2 = act(p[0] + p[1] - 1), yOut = h1 - 2 * h2;
          const ok = yOut === p[2];
          const y = 86 + i * 36;
          s += '<text x="528" y="' + y + '" font-size="11.5" font-family="Menlo,monospace" fill="' + C.ink + '">(' + p[0] + ',' + p[1] + ')</text>';
          s += '<text x="594" y="' + y + '" text-anchor="middle" font-size="11.5" font-family="Menlo,monospace" fill="' + C.muted + '">' + h1 + '</text>';
          s += '<text x="628" y="' + y + '" text-anchor="middle" font-size="11.5" font-family="Menlo,monospace" fill="' + C.muted + '">' + h2 + '</text>';
          s += '<text x="664" y="' + y + '" text-anchor="middle" font-size="12" font-weight="700" font-family="Menlo,monospace" fill="' + (ok ? C.teal : C.cardinal) + '">' + yOut + "</text>";
          s += '<text x="714" y="' + y + '" text-anchor="middle" font-size="11" font-weight="700" fill="' + (ok ? C.teal : C.cardinal) + '">' + p[2] + (ok ? " ok" : " ERR") + "</text>";
        });
        return s + readoutBar(useRelu ? "ReLU ON: [0, 1, 1, 0] -> XOR solved by bending space twice" : "ReLU OFF: y = -(x1+x2)+2 -> [2, 1, 1, 0] fails at (0,0)");
      }

      /* 6.2: 3Blue1Brown Chain-Rule Backprop Flow + Vanishing Gradient Arrow Width */
      case "backprop_chain": {
        const L = Number(st.L);
        const isSig = st.act === "sigmoid";
        const factor = isSig ? 0.25 : 1.0;
        const ratio = Math.pow(factor, L - 1);
        const ratioStr = ratio < 0.001 ? ratio.toExponential(1) : (ratio < 0.01 ? ratio.toFixed(4) : (ratio === 1 ? "1.0" : ratio.toFixed(4).replace(/0+$/, "")));
        let s = arrowDefs(uid);
        s += panelTitle(16, 22, "BACKWARD SENSITIVITY FLOW FROM OUTPUT LAYER " + L + " TO LAYER 1 (" + st.act.toUpperCase() + ")");
        // Draw L neuron nodes left-to-right with backward arrows underneath shrinking in thickness
        const nShow = Math.min(L, 10);
        const stepX = nShow > 1 ? Math.floor(650 / (nShow - 1)) : 0;
        for (let i = 0; i < nShow; i++) {
          const cx = 54 + i * stepX;
          const hops = (nShow - 1) - i;
          const mag = Math.pow(factor, hops);
          const col = isSig ? (mag < 0.05 ? C.cardinal : C.amber) : C.teal;
          if (i < nShow - 1) {
            const nx = 54 + (i + 1) * stepX;
            // Forward thin line on top
            s += '<line x1="' + (cx + 18) + '" y1="68" x2="' + (nx - 22) + '" y2="68" stroke="' + C.rule + '" stroke-width="1.3" marker-end="url(#am-' + uid + ')"/>';
            // Backward sensitivity arrow below (thickness proportional to log/sqrt magnitude)
            const sw = isSig ? Math.max(1.0, 5.5 * Math.pow(mag, 0.35)) : 4.5;
            s += '<line x1="' + (nx - 18) + '" y1="100" x2="' + (cx + 22) + '" y2="100" stroke="' + col + '" stroke-width="' + sw.toFixed(1) + '" marker-end="url(#' + (isSig ? "ac-" : "at-") + uid + ')"/>';
            s += '<text x="' + ((cx + nx) / 2).toFixed(0) + '" y="118" text-anchor="middle" font-size="9" font-family="Menlo,monospace" fill="' + col + '">x' + factor + "</text>";
          }
          s += '<circle cx="' + cx + '" cy="84" r="18" fill="' + (i === 0 ? C.light : C.white) + '" stroke="' + col + '" stroke-width="' + (i === 0 || i === nShow - 1 ? 2.2 : 1.4) + '"/>';
          s += '<text x="' + cx + '" y="88" text-anchor="middle" font-size="10.5" font-weight="700" fill="' + C.ink + '">L' + (i + 1) + "</text>";
        }
        // Bottom: Sensitivity magnitude bar strip per layer
        s += panelTitle(16, 142, "RELATIVE SENSITIVITY |s^m| / |s^" + L + "| REACHING EACH LAYER");
        for (let i = 0; i < nShow; i++) {
          const cx = 54 + i * stepX;
          const hops = (nShow - 1) - i;
          const mag = Math.pow(factor, hops);
          const bh = Math.max(3, mag * 54);
          const col = isSig ? C.cardinal : C.teal;
          s += '<rect x="' + (cx - 14) + '" y="' + (224 - bh).toFixed(1) + '" width="28" height="' + bh.toFixed(1) + '" fill="' + col + '"/>';
          const lbl = mag < 0.001 ? mag.toExponential(0) : (mag < 0.1 ? mag.toFixed(3) : mag.toFixed(2));
          if (i === 0 || i === nShow - 1 || nShow <= 5) {
            s += '<text x="' + cx + '" y="' + (218 - bh).toFixed(1) + '" text-anchor="middle" font-size="9.5" font-weight="700" fill="' + col + '">' + lbl + "</text>";
          }
        }
        return s + readoutBar("L=" + L + " (" + st.act + ") | peak slope=" + factor + " | |s^1| / |s^" + L + "| = " + ratioStr);
      }

      /* 6.3: PyTorch Autograd param.grad Register Across 3 Mini-Batches */
      case "grad_accum": {
        const grads = [0.45, -0.30, 0.20];
        const curB = Number(st.batch);
        const zero = !!st.zero;
        let s = arrowDefs(uid);
        s += panelTitle(16, 22, "PYTORCH param.grad ACCUMULATOR REGISTER ACROSS 3 MINI-BATCHES");
        let running = 0;
        grads.forEach(function (g, i) {
          const b = i + 1;
          running = zero ? g : (running + g);
          const active = b === curB;
          const wrongDir = (g * running) < 0;
          const x = 16 + i * 246;
          const col = !active ? C.rule : (zero ? C.teal : (wrongDir ? C.cardinal : C.amber));
          s += '<rect x="' + x + '" y="42" width="224" height="184" fill="' + (active ? C.light : C.white) + '" stroke="' + col + '" stroke-width="' + (active ? 2.4 : 1.1) + '"/>';
          s += '<text x="' + (x + 112) + '" y="64" text-anchor="middle" font-size="12" font-weight="700" fill="' + C.ink + '">Batch ' + b + (active ? " (ACTIVE)" : "") + "</text>";
          s += '<text x="' + (x + 14) + '" y="90" font-size="10.5" font-family="Menlo,monospace" fill="' + (zero ? C.teal : C.cardinal) + '">' + (zero ? "1. zero_grad() -> 0.00" : "1. (zero_grad SKIPPED)") + "</text>";
          s += '<text x="' + (x + 14) + '" y="114" font-size="10.5" font-family="Menlo,monospace" fill="' + C.ink + '">2. true grad: ' + (g >= 0 ? "+" : "") + g.toFixed(2) + "</text>";
          s += '<text x="' + (x + 14) + '" y="140" font-size="11.5" font-weight="700" font-family="Menlo,monospace" fill="' + (wrongDir ? C.cardinal : (zero ? C.teal : C.amber)) + '">param.grad = ' + (running >= 0 ? "+" : "") + running.toFixed(2) + "</text>";
          // Direction arrow for weight update (-param.grad)
          const stepRight = (-running) > 0;
          const ax1 = x + 112, ax2 = ax1 + (stepRight ? 54 : -54);
          s += '<line x1="' + ax1 + '" y1="172" x2="' + ax2 + '" y2="172" stroke="' + (wrongDir ? C.cardinal : C.teal) + '" stroke-width="2.6" marker-end="url(#' + (wrongDir ? "ac-" : "at-") + uid + ')"/>';
          s += '<text x="' + (x + 112) + '" y="204" text-anchor="middle" font-size="10" font-weight="700" fill="' + (wrongDir ? C.cardinal : (zero ? C.teal : C.amber)) + '">' + (zero ? "Exact step direction" : (wrongDir ? "WRONG SIGN: pushes weight backwards!" : (b === 1 ? "First batch happens to match" : "Right sign but 1.75x inflated"))) + "</text>";
          if (i < 2) s += '<line x1="' + (x + 224) + '" y1="134" x2="' + (x + 242) + '" y2="134" stroke="' + C.muted + '" stroke-width="1.6" marker-end="url(#am-' + uid + ')"/>';
        });
        const trueG = grads[curB - 1];
        const bufG = zero ? trueG : grads.slice(0, curB).reduce(function (a, b) { return a + b; }, 0);
        return s + readoutBar("Batch " + curB + " | true grad=" + (trueG >= 0 ? "+" : "") + trueG.toFixed(2) + " | param.grad=" + (bufG >= 0 ? "+" : "") + bufG.toFixed(2) + " | " + (zero ? "zero_grad ON: exact" : ((trueG * bufG) < 0 ? "WRONG sign!" : "inflated")));
      }

      /* 6.4: Double-Softmax Pipeline Compression + Loss Curve hitting Floor 0.313 */
      case "ce_double": {
        const z0 = Number(st.z0);
        const p1 = softmax([z0, 0]);
        const ceOk = -Math.log(Math.max(1e-15, p1[0]));
        const p2 = softmax(p1);
        const ceBad = -Math.log(Math.max(1e-15, p2[0]));
        let s = arrowDefs(uid);
        // Left: Pipeline comparison
        s += panelTitle(16, 22, "WHY EXTRA nn.Softmax TRAPS LOSS AT -ln sigma(1) = 0.313");
        // Correct track
        s += '<rect x="16" y="46" width="96" height="40" fill="' + C.light + '" stroke="' + C.ink + '"/><text x="64" y="70" text-anchor="middle" font-size="11" font-weight="700" font-family="Menlo,monospace" fill="' + C.ink + '">[' + z0 + ', 0]</text>';
        s += '<line x1="112" y1="66" x2="152" y2="66" stroke="' + C.teal + '" stroke-width="2" marker-end="url(#at-' + uid + ')"/>';
        s += '<rect x="158" y="46" width="118" height="40" fill="' + C.white + '" stroke="' + C.teal + '" stroke-width="2"/><text x="217" y="70" text-anchor="middle" font-size="10.5" font-weight="700" fill="' + C.teal + '">CrossEntropy</text>';
        s += '<line x1="276" y1="66" x2="304" y2="66" stroke="' + C.teal + '" stroke-width="2" marker-end="url(#at-' + uid + ')"/>';
        s += '<text x="312" y="70" font-size="12" font-weight="700" font-family="Menlo,monospace" fill="' + C.teal + '">' + ceOk.toFixed(3) + "</text>";
        // Double-softmax track
        s += '<rect x="16" y="130" width="70" height="40" fill="' + C.light + '" stroke="' + C.ink + '"/><text x="51" y="154" text-anchor="middle" font-size="10.5" font-family="Menlo,monospace" fill="' + C.ink + '">[' + z0 + ',0]</text>';
        s += '<line x1="86" y1="150" x2="104" y2="150" stroke="' + C.cardinal + '" stroke-width="1.8" marker-end="url(#ac-' + uid + ')"/>';
        s += '<rect x="108" y="130" width="84" height="40" fill="' + C.light + '" stroke="' + C.cardinal + '" stroke-width="2"/><text x="150" y="147" text-anchor="middle" font-size="9.5" font-weight="700" fill="' + C.cardinal + '">Extra Softmax</text><text x="150" y="162" text-anchor="middle" font-size="9" font-family="Menlo,monospace" fill="' + C.ink + '">[' + p1[0].toFixed(2) + ',' + p1[1].toFixed(2) + ']</text>';
        s += '<line x1="192" y1="150" x2="210" y2="150" stroke="' + C.cardinal + '" stroke-width="1.8" marker-end="url(#ac-' + uid + ')"/>';
        s += '<rect x="214" y="130" width="88" height="40" fill="' + C.white + '" stroke="' + C.cardinal + '" stroke-width="2"/><text x="258" y="147" text-anchor="middle" font-size="9.5" font-weight="700" fill="' + C.cardinal + '">CrossEntropy</text><text x="258" y="162" text-anchor="middle" font-size="9" font-family="Menlo,monospace" fill="' + C.cardinal + '">p2=' + p2[0].toFixed(3) + '</text>';
        s += '<text x="312" y="154" font-size="12" font-weight="700" font-family="Menlo,monospace" fill="' + C.cardinal + '">' + ceBad.toFixed(3) + "</text>";
        s += '<text x="16" y="206" font-size="10.5" fill="' + C.muted + '">Inputs in [0,1] can never push 2nd softmax past e^1/(e^1+1) = 0.731!</text>';

        // Right: Continuous Loss Curve across z_0
        s += '<line x1="382" y1="16" x2="382" y2="232" stroke="' + C.rule + '"/>';
        s += panelTitle(402, 22, "LOSS CURVE AS CONFIDENCE z_0 GROWS");
        const ox = 434, oy = 200, pw = 296, ph = 148;
        s += '<line x1="' + ox + '" y1="' + (oy - ph) + '" x2="' + ox + '" y2="' + oy + '" stroke="' + C.ink + '"/>';
        s += '<line x1="' + ox + '" y1="' + oy + '" x2="' + (ox + pw) + '" y2="' + oy + '" stroke="' + C.ink + '"/>';
        function pxZ(z) { return ox + (Math.min(10, z) / 10) * pw; }
        function pyL(l) { return oy - (l / 0.72) * ph; }
        const flY = pyL(0.31326);
        s += '<line x1="' + ox + '" y1="' + flY.toFixed(1) + '" x2="' + (ox + pw) + '" y2="' + flY.toFixed(1) + '" stroke="' + C.cardinal + '" stroke-dasharray="4,3"/>';
        s += '<text x="' + (ox + pw) + '" y="' + (flY - 6).toFixed(1) + '" text-anchor="end" font-size="9.5" font-weight="700" fill="' + C.cardinal + '">Asymptotic floor = 0.313</text>';
        const ptsOk = [], ptsBad = [];
        for (let i = 0; i <= 40; i++) {
          const zv = (i / 40) * 10;
          const q1 = softmax([zv, 0]), q2 = softmax(q1);
          ptsOk.push(pxZ(zv).toFixed(1) + "," + pyL(-Math.log(q1[0])).toFixed(1));
          ptsBad.push(pxZ(zv).toFixed(1) + "," + pyL(-Math.log(q2[0])).toFixed(1));
        }
        s += '<polyline points="' + ptsOk.join(" ") + '" fill="none" stroke="' + C.teal + '" stroke-width="2.5"/>';
        s += '<polyline points="' + ptsBad.join(" ") + '" fill="none" stroke="' + C.cardinal + '" stroke-width="2.5"/>';
        const mx = pxZ(z0);
        s += '<circle cx="' + mx.toFixed(1) + '" cy="' + pyL(ceOk).toFixed(1) + '" r="5" fill="' + C.teal + '"/>';
        s += '<circle cx="' + mx.toFixed(1) + '" cy="' + pyL(ceBad).toFixed(1) + '" r="5" fill="' + C.cardinal + '"/>';
        s += '<text x="' + ox + '" y="' + (oy + 16) + '" font-size="9.5" fill="' + C.muted + '">z_0=0</text>';
        s += '<text x="' + (ox + pw) + '" y="' + (oy + 16) + '" text-anchor="end" font-size="9.5" fill="' + C.muted + '">z_0 >= 10</text>';
        return s + readoutBar("z=[" + z0 + ", 0] | Raw logits CE = " + ceOk.toFixed(3) + " | Double-softmax CE = " + ceBad.toFixed(3) + " (floor 0.313)");
      }

      /* 6.5: Padded 3x4 Matrix (Wasted Pads) vs Contiguous flat_ids + offsets -> Mean Pooling */
      case "emb_bag": {
        const flat = [14, 8, 92, 5, 41, 7, 19, 3, 88];
        const offs = [0, 3, 5, 9];
        const b = Number(st.b);
        const lo = offs[b], hi = offs[b + 1];
        const padded = [[14, 8, 92, "PAD"], [5, 41, "PAD", "PAD"], [7, 19, 3, 88]];
        let s = arrowDefs(uid);
        // Top-left: Padded 3x4 matrix
        s += panelTitle(16, 20, "NAIVE PADDING: 3 x 4 = 12 SLOTS (3 WASTED FILLER)");
        padded.forEach(function (row, r) {
          s += '<text x="16" y="' + (52 + r * 30) + '" font-size="10.5" font-weight="' + (r === b ? "700" : "400") + '" fill="' + (r === b ? C.cardinal : C.muted) + '">doc ' + r + "</text>";
          row.forEach(function (val, c) {
            const isPad = val === "PAD";
            const x = 60 + c * 52, y = 34 + r * 30;
            s += '<rect x="' + x + '" y="' + y + '" width="46" height="24" fill="' + (isPad ? C.white : (r === b ? C.light : C.white)) + '" stroke="' + (isPad ? C.cardinal : (r === b ? C.teal : C.rule)) + '" stroke-dasharray="' + (isPad ? "3,2" : "none") + '"/>';
            s += '<text x="' + (x + 23) + '" y="' + (y + 16) + '" text-anchor="middle" font-size="10" font-family="Menlo,monospace" fill="' + (isPad ? C.cardinal : C.ink) + '">' + val + "</text>";
          });
        });
        // Top-right: EmbeddingBag flat_ids + offsets
        s += '<line x1="294" y1="16" x2="294" y2="232" stroke="' + C.rule + '"/>';
        s += panelTitle(314, 20, "EMBEDDINGBAG: 9 CONTIGUOUS SLOTS + OFFSETS [0, 3, 5] (ZERO PADS)");
        flat.forEach(function (id, idx) {
          const x = 314 + idx * 48;
          const active = idx >= lo && idx < hi;
          s += '<rect x="' + x + '" y="46" width="44" height="36" fill="' + (active ? C.light : C.white) + '" stroke="' + (active ? C.cardinal : C.rule) + '" stroke-width="' + (active ? 2.4 : 1) + '"/>';
          s += '<text x="' + (x + 22) + '" y="69" text-anchor="middle" font-size="12" font-weight="' + (active ? "700" : "400") + '" font-family="Menlo,monospace" fill="' + (active ? C.cardinal : C.ink) + '">' + id + "</text>";
          s += '<text x="' + (x + 22) + '" y="96" text-anchor="middle" font-size="9" fill="' + C.muted + '">[' + idx + "]</text>";
        });
        // Offset pointer arrow -> Mean pooled R^64 box
        const sliceMid = 314 + ((lo + hi) / 2) * 48;
        s += '<line x1="' + sliceMid.toFixed(1) + '" y1="102" x2="' + sliceMid.toFixed(1) + '" y2="146" stroke="' + C.cardinal + '" stroke-width="2.2" marker-end="url(#ac-' + uid + ')"/>';
        s += '<rect x="366" y="152" width="326" height="58" fill="' + C.light + '" stroke="' + C.teal + '" stroke-width="2"/>';
        s += '<text x="529" y="176" text-anchor="middle" font-size="12" font-weight="700" fill="' + C.teal + '">mean( E[ flat_ids[' + lo + ':' + hi + '] ] )  ->  R^64</text>';
        s += '<text x="529" y="196" text-anchor="middle" font-size="10" fill="' + C.muted + '">1 fused GPU kernel averages ' + (hi - lo) + ' rows for Doc ' + b + ' (0-indexed)</text>';
        return s + readoutBar("Doc b=" + b + " (0-indexed) | slice flat_ids[" + lo + ":" + hi + "] (len " + (hi - lo) + ") | 9 flat slots vs 12 padded (3 filler)");
      }

      /* 6.6: Jay Alammar Illustrated Word2Vec Sliding Window + Positive/Negative Sampling */
      case "w2v_sgns": {
        const toks = ["The", "cat", "sat", "on", "the", "mat"];
        const pos = Number(st.pos);
        const pairs = [];
        let s = arrowDefs(uid);
        s += panelTitle(16, 20, "SKIP-GRAM SLIDING WINDOW (m = 2) AROUND CENTER WORD '" + toks[pos] + "' (IDX " + pos + ")");
        const cxCenter = 66 + pos * 124;
        toks.forEach(function (w, i) {
          const cx = 66 + i * 124;
          const isC = i === pos;
          const inWin = i !== pos && Math.abs(i - pos) <= 2;
          if (inWin) {
            pairs.push("(" + toks[pos] + ", " + w + ")");
            const midX = (cxCenter + cx) / 2;
            const arcY = 34 + (Math.abs(i - pos) === 2 ? 0 : 18);
            s += '<path d="M' + cxCenter + ',74 Q' + midX + ',' + arcY + ' ' + cx + ',72" fill="none" stroke="' + C.teal + '" stroke-width="2" marker-end="url(#at-' + uid + ')"/>';
          }
          s += '<rect x="' + (cx - 46) + '" y="76" width="92" height="36" fill="' + (isC ? C.cardinal : (inWin ? C.light : C.white)) + '" stroke="' + (isC ? C.cardinal : (inWin ? C.teal : C.rule)) + '" stroke-width="' + (isC || inWin ? 2 : 1) + '"/>';
          s += '<text x="' + cx + '" y="99" text-anchor="middle" font-size="13" font-weight="700" fill="' + (isC ? C.white : C.ink) + '">' + w + "</text>";
        });
        // Bottom comparison: Full Softmax vs Negative Sampling K=5
        s += '<rect x="16" y="132" width="350" height="94" fill="' + C.white + '" stroke="' + C.cardinal + '" stroke-width="1.4"/>';
        s += '<text x="30" y="156" font-size="11.5" font-weight="700" fill="' + C.cardinal + '">Full Softmax over |V| = 50,000</text>';
        s += '<text x="30" y="180" font-size="11" fill="' + C.ink + '">Computes 50,000 dot products for EVERY pair</text>';
        s += '<text x="30" y="204" font-size="10.5" font-family="Menlo,monospace" fill="' + C.muted + '">Pairs here (' + pairs.length + '): ' + esc(pairs.slice(0, 2).join(" ")) + (pairs.length > 2 ? " ..." : "") + "</text>";

        s += '<rect x="394" y="132" width="350" height="94" fill="' + C.light + '" stroke="' + C.teal + '" stroke-width="2"/>';
        s += '<text x="408" y="156" font-size="11.5" font-weight="700" fill="' + C.teal + '">Negative Sampling (SGNS, K = 5)</text>';
        s += '<text x="408" y="180" font-size="11" fill="' + C.ink + '">1 true neighbor (PULL +) + 5 random words (PUSH -)</text>';
        s += '<text x="408" y="204" font-size="11" font-weight="700" font-family="Menlo,monospace" fill="' + C.teal + '">Only 6 dot products/pair (8,333x cheaper!)</text>';
        return s + readoutBar("center='" + toks[pos] + "' (idx " + pos + ") | " + pairs.length + " pairs: " + pairs.join(" ") + " | 50,000 vs 6 dot products");
      }

      /* 7.1: Unrolled Elman RNN Feedback Cell + 10-Step Geometric Decay/Explosion Curve */
      case "elman_impulse": {
        const lw = Number(st.lw);
        const vals = [];
        for (let t = 1; t <= 10; t++) vals.push(Math.pow(lw, t - 1));
        const maxV = Math.max.apply(null, vals);
        const col = lw > 1 ? C.cardinal : (lw === 1 ? C.teal : C.blue);
        let s = arrowDefs(uid);
        // Left: Recurrent loop schematic
        s += panelTitle(16, 22, "ELMAN FEEDBACK LOOP");
        s += '<rect x="52" y="96" width="114" height="58" fill="' + C.light + '" stroke="' + col + '" stroke-width="2"/>';
        s += '<text x="109" y="122" text-anchor="middle" font-size="12" font-weight="700" fill="' + C.ink + '">a(t) =</text>';
        s += '<text x="109" y="140" text-anchor="middle" font-size="11" font-family="Menlo,monospace" fill="' + col + '">' + lw + '*a(t-1)</text>';
        s += '<path d="M166,112 C210,112 210,48 109,48 C56,48 56,74 72,92" fill="none" stroke="' + col + '" stroke-width="2.4" marker-end="url(#' + (lw > 1 ? "ac-" : (lw === 1 ? "at-" : "ab-")) + uid + ')"/>';
        s += '<text x="148" y="42" font-size="11" font-weight="700" fill="' + col + '">x LW = ' + lw + '</text>';
        s += '<text x="16" y="196" font-size="10.5" fill="' + C.muted + '">Impulse p(1)=1, then nine 0s</text>';
        s += '<text x="16" y="216" font-size="11" font-weight="700" fill="' + col + '">' + (lw > 1 ? "EXPLODES: " + lw + "^9 = 38.4!" : (lw === 1 ? "CONSTANT: 1.0^9 = 1.0" : "FADES: " + lw + "^9 = " + vals[9].toFixed(lw === 0.5 ? 5 : 3))) + "</text>";

        // Right: Unrolled 10-step bar timeline
        s += '<line x1="234" y1="16" x2="234" y2="232" stroke="' + C.rule + '"/>';
        s += panelTitle(256, 22, "UNROLLED STATE a(t) = LW^(t-1) ACROSS STEPS t = 1..10");
        const ox = 260, oy = 204, ph = 148;
        s += '<line x1="' + ox + '" y1="' + oy + '" x2="740" y2="' + oy + '" stroke="' + C.ink + '"/>';
        vals.forEach(function (v, i) {
          const x = ox + 8 + i * 47;
          const h = Math.max(3, (v / maxV) * ph);
          s += '<rect x="' + x + '" y="' + (oy - h).toFixed(1) + '" width="32" height="' + h.toFixed(1) + '" fill="' + col + '"/>';
          const vStr = v >= 10 ? v.toFixed(1) : (v < 0.01 ? v.toFixed(4) : v.toFixed(2));
          if (i === 0 || i === 4 || i === 9) {
            s += '<text x="' + (x + 16) + '" y="' + (oy - h - 6).toFixed(1) + '" text-anchor="middle" font-size="9.5" font-weight="700" fill="' + col + '">' + vStr + "</text>";
          }
          s += '<text x="' + (x + 16) + '" y="' + (oy + 16) + '" text-anchor="middle" font-size="10" fill="' + C.muted + '">t' + (i + 1) + "</text>";
        });
        const a10 = vals[9];
        const a10Str = a10 < 0.01 ? a10.toFixed(5) : (a10 > 10 ? a10.toFixed(1) : a10.toFixed(3));
        return s + readoutBar("LW=" + lw + " | a(1)=1.000 -> a(10)=" + a10Str + (lw > 1 ? " (exploding gradient!)" : (lw < 1 ? " (fading memory)" : " (exact preservation)")));
      }

      /* 7.2: Chris Olah Iconic LSTM Cell-State Conveyor Belt + 9-Step Retention Curve */
      case "lstm_forget": {
        const bf = Number(st.bf);
        const f = sigmoid(bf);
        const f9 = Math.pow(f, 9);
        let s = arrowDefs(uid);
        // Left: Chris Olah LSTM Cell Highway Schematic
        s += panelTitle(16, 22, "LSTM CELL-STATE HIGHWAY (NO MATRIX MULTIPLY ON TOP RAIL)");
        s += '<rect x="58" y="42" width="308" height="176" fill="' + C.light + '" stroke="' + C.ink + '" stroke-width="1.3"/>';
        // Top unbroken cell-state conveyor line
        s += '<line x1="16" y1="74" x2="394" y2="74" stroke="' + C.teal + '" stroke-width="3.6" marker-end="url(#at-' + uid + ')"/>';
        s += '<text x="16" y="62" font-size="10.5" font-weight="700" fill="' + C.teal + '">c_{t-1}</text>';
        s += '<text x="374" y="62" font-size="10.5" font-weight="700" fill="' + C.teal + '">c_t</text>';
        // Element-wise multiply (forget gate) & add (input gate)
        s += '<circle cx="146" cy="74" r="14" fill="' + C.white + '" stroke="' + C.cardinal + '" stroke-width="2.2"/>';
        s += '<text x="146" y="79" text-anchor="middle" font-size="14" font-weight="700" fill="' + C.cardinal + '">x</text>';
        s += '<circle cx="264" cy="74" r="14" fill="' + C.white + '" stroke="' + C.blue + '" stroke-width="2"/>';
        s += '<text x="264" y="79" text-anchor="middle" font-size="14" font-weight="700" fill="' + C.blue + '">+</text>';
        // Forget gate box below
        s += '<line x1="146" y1="136" x2="146" y2="92" stroke="' + C.cardinal + '" stroke-width="2" marker-end="url(#ac-' + uid + ')"/>';
        s += '<rect x="86" y="136" width="120" height="44" fill="' + C.white + '" stroke="' + C.cardinal + '" stroke-width="2"/>';
        s += '<text x="146" y="155" text-anchor="middle" font-size="10.5" font-weight="700" fill="' + C.cardinal + '">Forget Gate f_t</text>';
        s += '<text x="146" y="172" text-anchor="middle" font-size="11" font-family="Menlo,monospace" fill="' + C.ink + '">sigma(' + bf + ')=' + f.toFixed(3) + "</text>";
        // Input gate box
        s += '<line x1="264" y1="136" x2="264" y2="92" stroke="' + C.blue + '" stroke-width="1.6" marker-end="url(#ab-' + uid + ')"/>';
        s += '<rect x="220" y="136" width="116" height="44" fill="' + C.white + '" stroke="' + C.blue + '"/>';
        s += '<text x="278" y="156" text-anchor="middle" font-size="10" font-weight="700" fill="' + C.blue + '">i_t * c_tilde</text>';
        s += '<text x="278" y="172" text-anchor="middle" font-size="9.5" fill="' + C.muted + '">additive write</text>';
        s += '<text x="206" y="204" text-anchor="middle" font-size="10" fill="' + C.ink + '">dc_t / dc_{t-1} = f_t (no W, no tanh slope)</text>';

        // Right: 9-step survival curve f^t vs Elman 0.5^t
        s += '<line x1="410" y1="16" x2="410" y2="232" stroke="' + C.rule + '"/>';
        s += panelTitle(430, 22, "9-STEP SURVIVAL CURVE f^t vs ELMAN (0.5^t)");
        const ox = 456, oy = 200, pw = 276, ph = 148;
        s += '<line x1="' + ox + '" y1="' + (oy - ph) + '" x2="' + ox + '" y2="' + oy + '" stroke="' + C.ink + '"/>';
        s += '<line x1="' + ox + '" y1="' + oy + '" x2="' + (ox + pw) + '" y2="' + oy + '" stroke="' + C.ink + '"/>';
        const pLstm = [], pElman = [];
        for (let t = 0; t <= 9; t++) {
          const x = ox + (t / 9) * pw;
          pLstm.push(x.toFixed(1) + "," + (oy - Math.pow(f, t) * ph).toFixed(1));
          pElman.push(x.toFixed(1) + "," + (oy - Math.pow(0.5, t) * ph).toFixed(1));
        }
        s += '<polyline points="' + pElman.join(" ") + '" fill="none" stroke="' + C.muted + '" stroke-width="1.8" stroke-dasharray="4,3"/>';
        s += '<polyline points="' + pLstm.join(" ") + '" fill="none" stroke="' + C.teal + '" stroke-width="3"/>';
        const ey = oy - f9 * ph;
        s += '<circle cx="' + (ox + pw) + '" cy="' + ey.toFixed(1) + '" r="5.5" fill="' + C.teal + '"/>';
        s += '<text x="' + (ox + pw) + '" y="' + Math.max(54, ey - 20).toFixed(1) + '" text-anchor="end" font-size="11.5" font-weight="700" fill="' + C.teal + '">LSTM f^9 = ' + f9.toFixed(3) + "</text>";
        s += '<text x="' + (ox + pw - 8) + '" y="' + (oy - 8) + '" text-anchor="end" font-size="9.5" fill="' + C.muted + '">Elman 0.5^9 = 0.002</text>';
        s += '<text x="' + ox + '" y="' + (oy + 16) + '" font-size="9.5" fill="' + C.muted + '">t=0</text>';
        s += '<text x="' + (ox + pw) + '" y="' + (oy + 16) + '" text-anchor="end" font-size="9.5" fill="' + C.muted + '">t=9</text>';
        return s + readoutBar("b_f=" + bf + " | f_t = sigma(" + bf + ") = " + f.toFixed(3) + " | 9-step survival f^9 = " + f9.toFixed(3) + " (Elman ref: 0.002)");
      }

      /* 7.3: GRU Single-Gate Blending Valve + 9-Step Retention Curve */
      case "gru_blend": {
        const z = Number(st.z);
        const keep = 1 - z;
        const ht = z * 0.20 + keep * 0.84;
        const surv9 = Math.pow(keep, 9);
        let s = arrowDefs(uid);
        s += panelTitle(16, 22, "GRU COUPLED UPDATE VALVE: h_t = z * h_tilde + (1 - z) * h_{t-1}");
        // Left: Blending valve schematic
        s += '<rect x="16" y="48" width="128" height="46" fill="' + C.light + '" stroke="' + C.blue + '" stroke-width="1.8"/>';
        s += '<text x="80" y="68" text-anchor="middle" font-size="11" font-weight="700" fill="' + C.blue + '">Old h_{t-1} = 0.84</text>';
        s += '<text x="80" y="84" text-anchor="middle" font-size="10" fill="' + C.ink + '">weight (1-z) = ' + keep.toFixed(1) + "</text>";

        s += '<rect x="16" y="138" width="128" height="46" fill="' + C.white + '" stroke="' + C.amber + '" stroke-width="1.8"/>';
        s += '<text x="80" y="158" text-anchor="middle" font-size="11" font-weight="700" fill="' + C.amber + '">New h_tilde = 0.20</text>';
        s += '<text x="80" y="174" text-anchor="middle" font-size="10" fill="' + C.ink + '">weight z = ' + z.toFixed(1) + "</text>";

        s += '<line x1="144" y1="71" x2="236" y2="110" stroke="' + C.blue + '" stroke-width="' + (1.5 + keep * 4).toFixed(1) + '" marker-end="url(#ab-' + uid + ')"/>';
        s += '<line x1="144" y1="161" x2="236" y2="124" stroke="' + C.amber + '" stroke-width="' + (1.5 + z * 4).toFixed(1) + '" marker-end="url(#ai-' + uid + ')"/>';
        s += '<rect x="242" y="88" width="136" height="58" fill="' + C.light + '" stroke="' + C.teal + '" stroke-width="2.2"/>';
        s += '<text x="310" y="113" text-anchor="middle" font-size="15" font-weight="700" font-family="Menlo,monospace" fill="' + C.teal + '">h_t = ' + ht.toFixed(3) + "</text>";
        s += '<text x="310" y="133" text-anchor="middle" font-size="9.5" fill="' + C.muted + '">3 weight blocks (no c_t)</text>';
        s += '<text x="16" y="214" font-size="10" fill="' + C.muted + '">Note: PyTorch nn.GRU flips the convention (its z keeps h_{t-1}).</text>';

        // Right: 9-step retention curve (1-z)^t
        s += '<line x1="404" y1="16" x2="404" y2="232" stroke="' + C.rule + '"/>';
        s += panelTitle(426, 22, "OLD MEMORY REMAINING OVER 9 STEPS: (1 - z)^t");
        const ox = 450, oy = 200, pw = 280, ph = 144;
        s += '<line x1="' + ox + '" y1="' + (oy - ph) + '" x2="' + ox + '" y2="' + oy + '" stroke="' + C.ink + '"/>';
        s += '<line x1="' + ox + '" y1="' + oy + '" x2="' + (ox + pw) + '" y2="' + oy + '" stroke="' + C.ink + '"/>';
        const pts = [];
        for (let t = 0; t <= 9; t++) {
          pts.push((ox + (t / 9) * pw).toFixed(1) + "," + (oy - Math.pow(keep, t) * ph).toFixed(1));
        }
        s += '<polyline points="' + pts.join(" ") + '" fill="none" stroke="' + C.teal + '" stroke-width="2.8"/>';
        s += '<circle cx="' + (ox + pw) + '" cy="' + (oy - surv9 * ph).toFixed(1) + '" r="5" fill="' + C.teal + '"/>';
        s += '<text x="' + (ox + pw - 8) + '" y="' + Math.max(60, oy - surv9 * ph - 12).toFixed(1) + '" text-anchor="end" font-size="11.5" font-weight="700" fill="' + C.teal + '">(1-z)^9 = ' + surv9.toFixed(3) + "</text>";
        return s + readoutBar("z=" + z + " | h_t = " + ht.toFixed(3) + " | 9-step old memory (1-z)^9 = " + surv9.toFixed(3));
      }

      /* 7.4: Padded (3,3) Grid vs Packed Time-Slice Columns + Active batch_sizes */
      case "pack_seq": {
        const l3 = Number(st.len3);
        const lens = [3, 2, l3];
        const bs = [0, 0, 0];
        lens.forEach(function (L) { for (let t = 0; t < L; t++) bs[t]++; });
        const real = lens[0] + lens[1] + lens[2];
        let s = arrowDefs(uid);
        // Left: Unpacked Padded 3x3
        s += panelTitle(16, 22, "UNPACKED PADDED BATCH (9 SLOTS: LSTM STEPS THROUGH PADS)");
        lens.forEach(function (L, r) {
          const y = 46 + r * 48;
          s += '<text x="16" y="' + (y + 22) + '" font-size="11" font-weight="700" fill="' + C.ink + '">Sent ' + (r + 1) + "</text>";
          for (let t = 0; t < 3; t++) {
            const isReal = t < L;
            const x = 76 + t * 82;
            s += '<rect x="' + x + '" y="' + y + '" width="74" height="34" fill="' + (isReal ? C.light : C.white) + '" stroke="' + (isReal ? C.blue : C.cardinal) + '" stroke-dasharray="' + (isReal ? "none" : "4,2") + '"/>';
            s += '<text x="' + (x + 37) + '" y="' + (y + 21) + '" text-anchor="middle" font-size="11" font-weight="700" fill="' + (isReal ? C.ink : C.cardinal) + '">' + (isReal ? "w" + (t + 1) : "<PAD>") + "</text>";
          }
        });
        s += '<text x="16" y="212" font-size="10.5" fill="' + (l3 < 3 ? C.cardinal : C.muted) + '">Unpacked out[:, -1, :] reads Sent 3 at step 3 (' + (l3 < 3 ? "corrupted by PAD!" : "real word") + ")</text>";

        // Arrow middle
        s += '<line x1="336" y1="112" x2="394" y2="112" stroke="' + C.teal + '" stroke-width="2.4" marker-end="url(#at-' + uid + ')"/>';
        s += '<text x="365" y="102" text-anchor="middle" font-size="9.5" font-weight="700" fill="' + C.teal + '">pack</text>';

        // Right: Packed active columns per step
        s += panelTitle(410, 22, "PACKED SEQUENCE (" + real + " REAL SLOTS, ZERO PADS)");
        for (let t = 0; t < 3; t++) {
          const x = 414 + t * 112;
          s += '<text x="' + (x + 44) + '" y="46" text-anchor="middle" font-size="10.5" font-weight="700" fill="' + C.ink + '">Step ' + (t + 1) + "</text>";
          s += '<text x="' + (x + 44) + '" y="62" text-anchor="middle" font-size="9.5" font-family="Menlo,monospace" fill="' + C.teal + '">bs=' + bs[t] + "</text>";
          let rowIdx = 0;
          lens.forEach(function (L, r) {
            if (t < L) {
              const y = 74 + rowIdx * 40;
              const isLast3 = r === 2 && t === l3 - 1;
              s += '<rect x="' + x + '" y="' + y + '" width="88" height="32" fill="' + (isLast3 ? C.teal : C.light) + '" stroke="' + C.teal + '" stroke-width="1.6"/>';
              s += '<text x="' + (x + 44) + '" y="' + (y + 20) + '" text-anchor="middle" font-size="10.5" font-weight="700" fill="' + (isLast3 ? C.white : C.ink) + '">S' + (r + 1) + '.w' + (t + 1) + "</text>";
              rowIdx++;
            }
          });
        }
        s += '<text x="410" y="212" font-size="10.5" font-weight="700" fill="' + C.teal + '">Packed h_n reads Sent 3 at step ' + l3 + ' (its true last word)</text>';
        return s + readoutBar(real + "/9 real slots | batch_sizes=[" + bs.join(", ") + "] | Sent 3 read: step " + l3 + " packed vs step 3 unpacked");
      }

      /* 7.5: 2D Vector Field: L2 Norm Circle vs Element-wise Value Box Rotation */
      case "grad_clip": {
        const byNorm = st.method === "by norm";
        const gx = 3.6, gy = 4.8;
        const cx = byNorm ? 1.2 : 2.0;
        const cy = byNorm ? 1.6 : 2.0;
        const angG = Math.atan2(gy, gx) * 180 / Math.PI;
        const angC = Math.atan2(cy, cx) * 180 / Math.PI;
        const diff = Math.abs(angG - angC);
        let s = arrowDefs(uid);
        s += panelTitle(16, 22, "2D GRADIENT VECTOR SPACE: NORM CIRCLE (tau=2) vs VALUE BOX [-2, 2]");
        const ox = 84, oy = 216, sc = 34;
        s += '<line x1="' + ox + '" y1="32" x2="' + ox + '" y2="' + oy + '" stroke="' + C.ink + '"/>';
        s += '<line x1="' + ox + '" y1="' + oy + '" x2="340" y2="' + oy + '" stroke="' + C.ink + '"/>';
        // Value box [-2,2] (first quadrant)
        s += '<rect x="' + ox + '" y="' + (oy - 2 * sc) + '" width="' + (2 * sc) + '" height="' + (2 * sc) + '" fill="none" stroke="' + C.amber + '" stroke-width="1.6" stroke-dasharray="4,3"/>';
        // L2 circle radius 2 (first quadrant arc)
        s += '<path d="M' + ox + ',' + (oy - 2 * sc) + ' A' + (2 * sc) + ',' + (2 * sc) + ' 0 0,1 ' + (ox + 2 * sc) + ',' + oy + '" fill="none" stroke="' + C.teal + '" stroke-width="2.2"/>';
        // Original vector g = (3.6, 4.8)
        s += '<line x1="' + ox + '" y1="' + oy + '" x2="' + (ox + gx * sc).toFixed(1) + '" y2="' + (oy - gy * sc).toFixed(1) + '" stroke="' + C.muted + '" stroke-width="2" stroke-dasharray="4,2" marker-end="url(#am-' + uid + ')"/>';
        s += '<text x="' + (ox + gx * sc + 8).toFixed(1) + '" y="' + (oy - gy * sc + 4).toFixed(1) + '" font-size="11" font-weight="700" fill="' + C.muted + '">g = (3.6, 4.8), ||g||=6.0</text>';
        // Clipped vector
        const col = byNorm ? C.teal : C.cardinal;
        s += '<line x1="' + ox + '" y1="' + oy + '" x2="' + (ox + cx * sc).toFixed(1) + '" y2="' + (oy - cy * sc).toFixed(1) + '" stroke="' + col + '" stroke-width="3.4" marker-end="url(#' + (byNorm ? "at-" : "ac-") + uid + ')"/>';
        s += '<text x="' + (ox + cx * sc + 10).toFixed(1) + '" y="' + (oy - cy * sc + 4).toFixed(1) + '" font-size="11.5" font-weight="700" fill="' + col + '">(' + cx.toFixed(1) + ', ' + cy.toFixed(1) + ')</text>';

        // Right explanation box
        s += '<line x1="396" y1="16" x2="396" y2="232" stroke="' + C.rule + '"/>';
        s += panelTitle(418, 22, "DIRECTION & MAGNITUDE COMPARISON");
        s += '<rect x="418" y="44" width="326" height="82" fill="' + (byNorm ? C.light : C.white) + '" stroke="' + (byNorm ? C.teal : C.rule) + '" stroke-width="' + (byNorm ? 2 : 1) + '"/>';
        s += '<text x="432" y="68" font-size="11.5" font-weight="700" fill="' + C.teal + '">Clip by Norm (clip_grad_norm_)</text>';
        s += '<text x="432" y="92" font-size="11" font-family="Menlo,monospace" fill="' + C.ink + '">(1.2, 1.6) | angle ' + angG.toFixed(1) + ' deg (0.0 deg shift)</text>';
        s += '<text x="432" y="114" font-size="10" fill="' + C.muted + '">Scales all coordinates by 2/6 = 1/3 -> exact steepest descent</text>';

        s += '<rect x="418" y="142" width="326" height="82" fill="' + (!byNorm ? C.light : C.white) + '" stroke="' + (!byNorm ? C.cardinal : C.rule) + '" stroke-width="' + (!byNorm ? 2 : 1) + '"/>';
        s += '<text x="432" y="166" font-size="11.5" font-weight="700" fill="' + C.cardinal + '">Clip by Value ([-2, 2] box)</text>';
        s += '<text x="432" y="190" font-size="11" font-family="Menlo,monospace" fill="' + C.ink + '">(2.0, 2.0) | angle 45.0 deg (8.1 deg off course!)</text>';
        s += '<text x="432" y="212" font-size="10" fill="' + C.muted + '">Distorts the update direction toward the 45-degree diagonal</text>';
        return s + readoutBar(st.method + " -> (" + cx.toFixed(1) + ", " + cy.toFixed(1) + ") | angular rotation: " + diff.toFixed(1) + " deg");
      }

      /* 8.1: Seq2Seq Encoder-Decoder Unrolled Diagram with Teacher Forcing vs Error Cascade */
      case "teacher_forcing": {
        const tf = !!st.tf;
        const ins = tf ? ["<s>", "le", "chat"] : ["<s>", "le", "chien"];
        let s = arrowDefs(uid);
        s += panelTitle(16, 22, "ENCODER-DECODER BOTTLENECK + TEACHER FORCING (" + (tf ? "ON: GROUND TRUTH FED" : "OFF: OWN MISTAKE FED") + ")");
        // Encoder block on left
        s += '<rect x="16" y="64" width="154" height="84" fill="' + C.light + '" stroke="' + C.blue + '" stroke-width="2"/>';
        s += '<text x="93" y="92" text-anchor="middle" font-size="12" font-weight="700" fill="' + C.blue + '">Encoder RNN</text>';
        s += '<text x="93" y="114" text-anchor="middle" font-size="10.5" font-family="Menlo,monospace" fill="' + C.ink + '">"the black cat"</text>';
        s += '<text x="93" y="134" text-anchor="middle" font-size="9.5" fill="' + C.muted + '">squeezed into h_{Tx}</text>';
        s += '<line x1="170" y1="106" x2="226" y2="106" stroke="' + C.ink + '" stroke-width="2.4" marker-end="url(#ai-' + uid + ')"/>';
        s += '<text x="198" y="94" text-anchor="middle" font-size="10" font-weight="700" fill="' + C.ink + '">h_{Tx}</text>';

        // 3 Decoder steps
        const outs = ["le", "chien (ERR!)", tf ? "noir" : "noir? (derailed)"];
        for (let i = 0; i < 3; i++) {
          const x = 232 + i * 176;
          const isStep2 = i === 1;
          const isStep3Err = !tf && i === 2;
          s += '<rect x="' + x + '" y="76" width="144" height="60" fill="' + (isStep3Err ? C.light : C.white) + '" stroke="' + (isStep3Err ? C.cardinal : C.ink) + '" stroke-width="' + (isStep3Err ? 2.2 : 1.4) + '"/>';
          s += '<text x="' + (x + 72) + '" y="100" text-anchor="middle" font-size="11" font-weight="700" fill="' + C.ink + '">Decoder t=' + (i + 1) + "</text>";
          s += '<text x="' + (x + 72) + '" y="122" text-anchor="middle" font-size="10" fill="' + (isStep2 || isStep3Err ? C.cardinal : C.teal) + '">pred: ' + outs[i] + "</text>";
          // Input token fed below
          s += '<rect x="' + (x + 26) + '" y="176" width="92" height="32" fill="' + (isStep3Err ? C.light : C.white) + '" stroke="' + (isStep3Err ? C.cardinal : C.teal) + '" stroke-width="1.8"/>';
          s += '<text x="' + (x + 72) + '" y="196" text-anchor="middle" font-size="11.5" font-weight="700" font-family="Menlo,monospace" fill="' + (isStep3Err ? C.cardinal : C.teal) + '">' + esc(ins[i]) + "</text>";
          s += '<line x1="' + (x + 72) + '" y1="176" x2="' + (x + 72) + '" y2="140" stroke="' + (isStep3Err ? C.cardinal : C.teal) + '" stroke-width="2" marker-end="url(#' + (isStep3Err ? "ac-" : "at-") + uid + ')"/>';
          if (i < 2) s += '<line x1="' + (x + 144) + '" y1="106" x2="' + (x + 172) + '" y2="106" stroke="' + C.ink + '" stroke-width="1.6" marker-end="url(#ai-' + uid + ')"/>';
        }
        // Dashed error cascade arrow from Step 2 pred 'chien' to Step 3 input when TF OFF
        if (!tf) {
          s += '<path d="M552,126 C576,144 576,192 606,192" fill="none" stroke="' + C.cardinal + '" stroke-width="2" stroke-dasharray="4,2" marker-end="url(#ac-' + uid + ')"/>';
        } else {
          s += '<text x="656" y="226" text-anchor="middle" font-size="9.5" font-weight="700" fill="' + C.teal + '">ground-truth "chat" overrides "chien"</text>';
        }
        return s + readoutBar((tf ? "Teacher Forcing ON" : "Teacher Forcing OFF") + " | Decoder inputs: " + ins.join(" -> "));
      }

      /* 8.2: Jay Alammar Soft-Alignment Ribbons + 3x3 Anti-Diagonal Heatmap */
      case "bahdanau_align": {
        const step = Number(st.step);
        const src = ["European", "Economic", "Area"];
        const tgt = ["zone", "économique", "européenne"];
        const mat = [
          [0.05, 0.10, 0.85],
          [0.08, 0.84, 0.08],
          [0.88, 0.07, 0.05]
        ];
        const row = mat[step - 1];
        const peakIdx = row.indexOf(Math.max.apply(null, row));
        let s = panelTitle(16, 22, "SOFT ALIGNMENT RIBBONS (DECODER STEP " + step + ": '" + tgt[step - 1] + "')");
        // Left: Bipartite ribbons from 3 source states -> active target state
        const sy = [64, 126, 188];
        src.forEach(function (w, i) {
          const wt = row[i];
          const isPk = i === peakIdx;
          s += '<rect x="16" y="' + (sy[i] - 18) + '" width="114" height="36" fill="' + (isPk ? C.light : C.white) + '" stroke="' + (isPk ? C.cardinal : C.rule) + '" stroke-width="' + (isPk ? 2.2 : 1) + '"/>';
          s += '<text x="73" y="' + (sy[i] + 4) + '" text-anchor="middle" font-size="12" font-weight="700" fill="' + (isPk ? C.cardinal : C.ink) + '">' + w + "</text>";
          s += '<line x1="130" y1="' + sy[i] + '" x2="254" y2="126" stroke="' + (isPk ? C.cardinal : C.blue) + '" stroke-width="' + (1 + wt * 8).toFixed(1) + '" stroke-opacity="' + (0.25 + wt * 0.75).toFixed(2) + '"/>';
          s += '<text x="184" y="' + (sy[i] + (i === 0 ? 12 : (i === 2 ? -6 : -6))) + '" font-size="10.5" font-weight="' + (isPk ? "700" : "400") + '" font-family="Menlo,monospace" fill="' + (isPk ? C.cardinal : C.muted) + '">' + wt.toFixed(2) + "</text>";
        });
        s += '<rect x="254" y="96" width="114" height="60" fill="' + C.cardinal + '"/>';
        s += '<text x="311" y="122" text-anchor="middle" font-size="12.5" font-weight="700" fill="' + C.white + '">' + tgt[step - 1] + "</text>";
        s += '<text x="311" y="142" text-anchor="middle" font-size="9.5" fill="' + C.white + '">context c_' + step + "</text>";

        // Right: 3x3 Alignment Matrix showing anti-diagonal reversal
        s += '<line x1="392" y1="16" x2="392" y2="232" stroke="' + C.rule + '"/>';
        s += panelTitle(412, 22, "3x3 ATTENTION WEIGHTS (ANTI-DIAGONAL REVERSAL)");
        src.forEach(function (w, c) {
          s += '<text x="' + (536 + c * 82) + '" y="52" text-anchor="middle" font-size="11" font-weight="700" fill="' + C.ink + '">' + w + "</text>";
        });
        tgt.forEach(function (tw, r) {
          const active = r === step - 1;
          const y = 66 + r * 52;
          s += '<text x="412" y="' + (y + 26) + '" font-size="11" font-weight="' + (active ? "700" : "400") + '" fill="' + (active ? C.cardinal : C.muted) + '">' + (r + 1) + ". " + tw + "</text>";
          mat[r].forEach(function (v, c) {
            const x = 496 + c * 82;
            const isPk = v > 0.8;
            s += '<rect x="' + x + '" y="' + y + '" width="76" height="42" fill="' + (isPk ? (active ? C.cardinal : C.blue) : (active ? C.light : C.white)) + '" stroke="' + (active ? C.ink : C.rule) + '" stroke-width="' + (active ? 1.8 : 0.9) + '"/>';
            s += '<text x="' + (x + 38) + '" y="' + (y + 26) + '" text-anchor="middle" font-size="12" font-weight="700" font-family="Menlo,monospace" fill="' + (isPk ? C.white : C.ink) + '">' + v.toFixed(2) + "</text>";
          });
        });
        return s + readoutBar("Step " + step + " ('" + tgt[step - 1] + "') attends to '" + src[peakIdx] + "' with alpha = " + row[peakIdx].toFixed(2));
      }

      /* 8.3: QK^T -> /sqrt(d_k) Variance Stabilization Pipeline + 5,000-Draw Curve */
      case "scaled_dot": {
        const dk = Number(st.dk);
        const stdRaw = Math.sqrt(dk);
        const emp = { 4: { u: 0.53, s: 0.36 }, 16: { u: 0.74, s: 0.35 }, 64: { u: 0.87, s: 0.35 }, 256: { u: 0.94, s: 0.35 } };
        const cur = emp[dk];
        let s = arrowDefs(uid);
        // Left: Variance stabilization pipeline
        s += panelTitle(16, 22, "WHY DIVIDE Q K^T BY sqrt(d_k) = " + stdRaw);
        s += '<rect x="16" y="48" width="128" height="58" fill="' + C.light + '" stroke="' + C.ink + '"/>';
        s += '<text x="80" y="72" text-anchor="middle" font-size="11.5" font-weight="700" fill="' + C.ink + '">q . k (d_k=' + dk + ')</text>';
        s += '<text x="80" y="92" text-anchor="middle" font-size="10.5" font-family="Menlo,monospace" fill="' + C.cardinal + '">std = ' + stdRaw + '.0</text>';

        s += '<line x1="144" y1="77" x2="188" y2="77" stroke="' + C.teal + '" stroke-width="2" marker-end="url(#at-' + uid + ')"/>';
        s += '<rect x="194" y="48" width="140" height="58" fill="' + C.white + '" stroke="' + C.teal + '" stroke-width="2"/>';
        s += '<text x="264" y="72" text-anchor="middle" font-size="11.5" font-weight="700" fill="' + C.teal + '">/ sqrt(' + dk + ') = /' + stdRaw + '</text>';
        s += '<text x="264" y="92" text-anchor="middle" font-size="10.5" font-family="Menlo,monospace" fill="' + C.teal + '">std restored -> 1.0</text>';

        // Illustrative 8-key distribution comparison
        s += '<text x="16" y="138" font-size="10.5" font-weight="700" fill="' + C.cardinal + '">Unscaled max weight: ' + cur.u.toFixed(2) + (cur.u > 0.8 ? " (one-hot -> dead gradients!)" : " (sharpening)") + "</text>";
        s += '<rect x="16" y="148" width="' + (cur.u * 316).toFixed(1) + '" height="18" fill="' + C.cardinal + '"/>';
        s += '<text x="16" y="194" font-size="10.5" font-weight="700" fill="' + C.teal + '">Scaled max weight: ' + cur.s.toFixed(2) + ' (soft distribution across 8 keys)</text>';
        s += '<rect x="16" y="204" width="' + (cur.s * 316).toFixed(1) + '" height="18" fill="' + C.teal + '"/>';

        // Right: Empirical curve across d_k = 4, 16, 64, 256
        s += '<line x1="368" y1="16" x2="368" y2="232" stroke="' + C.rule + '"/>';
        s += panelTitle(390, 22, "MEAN MAX SOFTMAX WEIGHT (8 KEYS, 5,000 DRAWS)");
        const ox = 426, oy = 200, pw = 304, ph = 148;
        s += '<line x1="' + ox + '" y1="' + (oy - ph) + '" x2="' + ox + '" y2="' + oy + '" stroke="' + C.ink + '"/>';
        s += '<line x1="' + ox + '" y1="' + oy + '" x2="' + (ox + pw) + '" y2="' + oy + '" stroke="' + C.ink + '"/>';
        const dks = [4, 16, 64, 256];
        const pU = [], pS = [];
        dks.forEach(function (d, i) {
          const x = ox + (i / 3) * pw;
          pU.push(x.toFixed(1) + "," + (oy - emp[d].u * ph).toFixed(1));
          pS.push(x.toFixed(1) + "," + (oy - emp[d].s * ph).toFixed(1));
          s += '<text x="' + x.toFixed(1) + '" y="' + (oy + 16) + '" text-anchor="middle" font-size="10" font-weight="' + (d === dk ? "700" : "400") + '" fill="' + (d === dk ? C.cardinal : C.muted) + '">d_k=' + d + "</text>";
        });
        s += '<polyline points="' + pU.join(" ") + '" fill="none" stroke="' + C.cardinal + '" stroke-width="2.8"/>';
        s += '<polyline points="' + pS.join(" ") + '" fill="none" stroke="' + C.teal + '" stroke-width="2.8"/>';
        const selI = dks.indexOf(dk);
        const mx = ox + (selI / 3) * pw;
        s += '<circle cx="' + mx.toFixed(1) + '" cy="' + (oy - cur.u * ph).toFixed(1) + '" r="5.5" fill="' + C.cardinal + '"/>';
        s += '<circle cx="' + mx.toFixed(1) + '" cy="' + (oy - cur.s * ph).toFixed(1) + '" r="5.5" fill="' + C.teal + '"/>';
        s += '<text x="' + (ox + pw) + '" y="' + (oy - 0.94 * ph - 6).toFixed(1) + '" text-anchor="end" font-size="10" font-weight="700" fill="' + C.cardinal + '">Unscaled (0.94)</text>';
        s += '<text x="' + (ox + pw) + '" y="' + (oy - 0.35 * ph - 8).toFixed(1) + '" text-anchor="end" font-size="10" font-weight="700" fill="' + C.teal + '">Scaled (0.35)</text>';
        return s + readoutBar("d_k=" + dk + " (sqrt=" + stdRaw + ") | mean max weight: unscaled " + cur.u.toFixed(2) + " vs scaled " + cur.s.toFixed(2));
      }

      /* 9.1: Parallel Self-Attention Mesh + Sinusoidal Wave Injection + 8D Output Comparison */
      case "self_attn_pe": {
        const E = [
          [-0.509, -0.321, 0.465, -1.335, -0.389, -0.023, -0.275, 0.334],
          [-0.476, 0.279, -0.662, -0.201, -1.055, -0.479, 0.975, -0.06],
          [0.836, -0.884, 1.283, 0.575, 1.216, 0.356, 0.065, 0.51]
        ];
        const usePe = !!st.pe;
        function peVec(t) {
          const v = [];
          for (let i = 0; i < 4; i++) {
            const div = Math.pow(10000, (2 * i) / 8);
            v.push(Math.sin(t / div), Math.cos(t / div));
          }
          return v;
        }
        function addPe(rows) {
          return rows.map(function (r, t) {
            const p = peVec(t);
            return r.map(function (val, j) { return val + (usePe ? p[j] : 0); });
          });
        }
        function selfAttn(X) {
          const out = [];
          for (let i = 0; i < X.length; i++) {
            const scores = X.map(function (row) {
              let dot = 0;
              for (let j = 0; j < 8; j++) dot += X[i][j] * row[j];
              return dot / Math.sqrt(8);
            });
            const w = softmax(scores);
            const y = Array(8).fill(0);
            for (let k = 0; k < X.length; k++) {
              for (let j = 0; j < 8; j++) y[j] += w[k] * X[k][j];
            }
            out.push(y);
          }
          return out;
        }
        const Y1 = selfAttn(addPe([E[0], E[1], E[2]]));
        const Y2 = selfAttn(addPe([E[2], E[1], E[0]]));
        const dog1 = Y1[0], dog2 = Y2[2];
        let maxDiff = 0;
        for (let j = 0; j < 8; j++) maxDiff = Math.max(maxDiff, Math.abs(dog1[j] - dog2[j]));
        let s = panelTitle(16, 22, "PERMUTATION TEST: 'dog' AT POS 0 vs POS 2");
        // Left: Two sentence inputs showing +PE(t) injection
        const sent1 = ["dog", "bites", "man"], sent2 = ["man", "bites", "dog"];
        function drawSent(arr, y, col, label) {
          s += '<text x="16" y="' + (y - 8) + '" font-size="10.5" font-weight="700" fill="' + col + '">' + label + "</text>";
          arr.forEach(function (w, i) {
            const x = 16 + i * 96;
            const isDog = w === "dog";
            s += '<rect x="' + x + '" y="' + y + '" width="86" height="44" fill="' + (isDog ? C.light : C.white) + '" stroke="' + (isDog ? col : C.rule) + '" stroke-width="' + (isDog ? 2.2 : 1) + '"/>';
            s += '<text x="' + (x + 43) + '" y="' + (y + 20) + '" text-anchor="middle" font-size="12" font-weight="700" fill="' + (isDog ? col : C.ink) + '">' + w + "</text>";
            s += '<text x="' + (x + 43) + '" y="' + (y + 36) + '" text-anchor="middle" font-size="9" font-family="Menlo,monospace" fill="' + (usePe ? C.teal : C.muted) + '">' + (usePe ? "+ PE(" + i + ")" : "no PE") + "</text>";
          });
        }
        drawSent(sent1, 56, C.blue, "Sentence 1 (blue)");
        drawSent(sent2, 146, C.cardinal, "Sentence 2 (cardinal)");
        s += '<text x="16" y="218" font-size="10.5" font-weight="700" fill="' + (usePe ? C.teal : C.cardinal) + '">' + (usePe ? "PE(0) != PE(2) breaks permutation symmetry!" : "Without PE, self-attention is a set operation!") + "</text>";

        // Right: Live 8D output vector bars for 'dog'
        s += '<line x1="322" y1="16" x2="322" y2="232" stroke="' + C.rule + '"/>';
        s += panelTitle(344, 22, "8D OUTPUT VECTOR OF 'dog': SENT 1 (BLUE) vs SENT 2 (CARDINAL)");
        const midY = 132;
        s += '<line x1="344" y1="' + midY + '" x2="740" y2="' + midY + '" stroke="' + C.ink + '"/>';
        for (let j = 0; j < 8; j++) {
          const x = 352 + j * 48;
          const h1 = Math.abs(dog1[j]) * 64;
          const h2 = Math.abs(dog2[j]) * 64;
          s += '<rect x="' + x + '" y="' + (dog1[j] >= 0 ? midY - h1 : midY).toFixed(1) + '" width="17" height="' + Math.max(2, h1).toFixed(1) + '" fill="' + C.blue + '"/>';
          s += '<rect x="' + (x + 19) + '" y="' + (dog2[j] >= 0 ? midY - h2 : midY).toFixed(1) + '" width="17" height="' + Math.max(2, h2).toFixed(1) + '" fill="' + C.cardinal + '"/>';
          s += '<text x="' + (x + 18) + '" y="218" text-anchor="middle" font-size="9.5" fill="' + C.muted + '">d' + j + "</text>";
        }
        return s + readoutBar("PE " + (usePe ? "ON" : "OFF") + " | max |dog_1 - dog_2| = " + maxDiff.toFixed(3) + (usePe ? " (distinct vectors)" : " (exact 0.000: order lost!)"));
      }

      /* 9.2: 20-Token BERT MLM vs ELECTRA Replaced-Token Detection Tape */
      case "bert_electra": {
        const toks = ["The", "chef", "boiled", "fresh", "pasta", "in", "salted", "water", "while", "heating", "garlic", "olive", "oil", "and", "basil", "for", "a", "quick", "warm", "sauce"];
        const corruptIdx = { 2: "baked", 10: "sugar", 18: "cold" };
        const isElectra = st.mode === "ELECTRA";
        let s = panelTitle(16, 22, isElectra ? "ELECTRA DISCRIMINATOR: BINARY REAL/REPLACED LOSS ON ALL 20/20 TOKENS" : "BERT MLM: RECONSTRUCTION LOSS ON ONLY 3/20 MASKED POSITIONS (15%)");
        toks.forEach(function (tok, i) {
          const row = Math.floor(i / 10), col = i % 10;
          const x = 16 + col * 73, y = 44 + row * 94;
          const bad = !!corruptIdx[i];
          const shown = bad ? (isElectra ? corruptIdx[i] : "[MASK]") : tok;
          const hasLoss = isElectra || bad;
          s += '<rect x="' + x + '" y="' + y + '" width="67" height="44" fill="' + (bad ? C.light : C.white) + '" stroke="' + (bad ? C.cardinal : C.rule) + '" stroke-width="' + (bad ? 2 : 1) + '"/>';
          s += '<text x="' + (x + 33.5) + '" y="' + (y + 22) + '" text-anchor="middle" font-size="11" font-weight="' + (bad ? "700" : "400") + '" font-family="Menlo,monospace" fill="' + (bad ? C.cardinal : C.ink) + '">' + esc(shown) + "</text>";
          s += '<text x="' + (x + 33.5) + '" y="' + (y + 38) + '" text-anchor="middle" font-size="8.5" fill="' + (bad ? C.cardinal : C.muted) + '">' + (bad ? (isElectra ? "FAKE" : "HIDDEN") : "orig") + "</text>";
          // Loss indicator bar underneath
          s += '<rect x="' + x + '" y="' + (y + 50) + '" width="67" height="16" fill="' + (hasLoss ? C.teal : C.light) + '"/>';
          s += '<text x="' + (x + 33.5) + '" y="' + (y + 62) + '" text-anchor="middle" font-size="8.5" font-weight="700" fill="' + (hasLoss ? C.white : C.muted) + '">' + (hasLoss ? "LOSS ON" : "no loss") + "</text>";
        });
        return s + readoutBar(st.mode + " | 3 corrupted (15%) | Training loss computed at " + (isElectra ? "20 / 20 positions (6.7x denser signal)" : "3 / 20 positions"));
      }

      /* 9.3: [CLS] Attention Ray Fan Over 3 Real Tokens + 5 [PAD] Tokens */
      case "cls_pad_mask": {
        const masked = !!st.mask;
        const scores = [2.0, 1.0, 0.5, 0.8, 0.8, 0.8, 0.8, 0.8].map(function (v, i) {
          return masked && i >= 3 ? -Infinity : v;
        });
        const w = softmax(scores);
        const padShare = w.slice(3).reduce(function (a, b) { return a + b; }, 0);
        const lbls = ["[CLS]", "bank", "loan", "PAD", "PAD", "PAD", "PAD", "PAD"];
        let s = panelTitle(16, 22, "[CLS] SELF-ATTENTION RAYS ACROSS 3 REAL TOKENS + 5 [PAD] TOKENS");
        // Top [CLS] query hub
        s += '<rect x="316" y="34" width="128" height="34" fill="' + C.ink + '"/>';
        s += '<text x="380" y="56" text-anchor="middle" font-size="12" font-weight="700" fill="' + C.white + '">[CLS] Query</text>';
        // 8 target tokens with rays whose thickness = attention weight
        w.forEach(function (v, i) {
          const cx = 62 + i * 91;
          const isPad = i >= 3;
          const col = isPad ? C.cardinal : C.teal;
          if (v > 0.001) {
            s += '<line x1="380" y1="68" x2="' + cx + '" y2="146" stroke="' + col + '" stroke-width="' + (1 + v * 12).toFixed(1) + '" stroke-opacity="0.8"/>';
          } else {
            s += '<line x1="380" y1="68" x2="' + cx + '" y2="146" stroke="' + C.rule + '" stroke-width="1" stroke-dasharray="3,3"/>';
          }
          s += '<rect x="' + (cx - 36) + '" y="148" width="72" height="44" fill="' + (isPad ? (masked ? C.white : C.light) : C.light) + '" stroke="' + (isPad && masked ? C.rule : col) + '" stroke-width="' + (isPad && masked ? 1 : 2) + '"/>';
          s += '<text x="' + cx + '" y="168" text-anchor="middle" font-size="11" font-weight="700" font-family="Menlo,monospace" fill="' + (isPad && masked ? C.muted : C.ink) + '">' + lbls[i] + "</text>";
          s += '<text x="' + cx + '" y="185" text-anchor="middle" font-size="10.5" font-weight="700" fill="' + (isPad && masked ? C.muted : col) + '">' + (v * 100).toFixed(1) + "%</text>";
          s += '<text x="' + cx + '" y="212" text-anchor="middle" font-size="9" font-family="Menlo,monospace" fill="' + C.muted + '">mask=' + (isPad ? "0" : "1") + "</text>";
        });
        return s + readoutBar("attention_mask " + (masked ? "PASSED" : "OMITTED") + " | Attention leaked to [PAD]: " + (padShare * 100).toFixed(1) + "%");
      }

      /* 10.1: Transformer Explainer Logits -> / tau Divider -> Next-Token Softmax Bars */
      case "gpt_temp": {
        const tau = Number(st.tau);
        const words = ["news", "data", "code", "cat"];
        const logits = [3.0, 1.9, 1.1, 0.2];
        const scaled = logits.map(function (z) { return z / tau; });
        const probs = softmax(scaled);
        let s = arrowDefs(uid);
        s += panelTitle(16, 22, "NEXT-TOKEN DECODING PIPELINE: LOGITS z -> DIVIDE BY tau = " + tau + " -> SOFTMAX");
        words.forEach(function (w, i) {
          const y = 48 + i * 48;
          // Raw logit box
          s += '<rect x="16" y="' + y + '" width="128" height="34" fill="' + C.light + '" stroke="' + C.rule + '"/>';
          s += '<text x="26" y="' + (y + 21) + '" font-size="11.5" font-weight="700" font-family="Menlo,monospace" fill="' + C.ink + '">' + w + "</text>";
          s += '<text x="134" y="' + (y + 21) + '" text-anchor="end" font-size="11.5" font-family="Menlo,monospace" fill="' + C.muted + '">' + logits[i].toFixed(1) + "</text>";
          // Arrow -> scaled z/tau box
          s += '<line x1="144" y1="' + (y + 17) + '" x2="190" y2="' + (y + 17) + '" stroke="' + C.ink + '" stroke-width="1.5" marker-end="url(#ai-' + uid + ')"/>';
          s += '<rect x="196" y="' + y + '" width="98" height="34" fill="' + C.white + '" stroke="' + C.blue + '" stroke-width="1.4"/>';
          s += '<text x="245" y="' + (y + 21) + '" text-anchor="middle" font-size="11.5" font-weight="700" font-family="Menlo,monospace" fill="' + C.blue + '">' + scaled[i].toFixed(2) + "</text>";
          // Arrow -> probability bar
          s += '<line x1="294" y1="' + (y + 17) + '" x2="340" y2="' + (y + 17) + '" stroke="' + C.ink + '" stroke-width="1.5" marker-end="url(#ai-' + uid + ')"/>';
          const bw = Math.max(3, probs[i] * 320);
          const col = i === 0 ? C.cardinal : C.teal;
          s += '<rect x="346" y="' + (y + 5) + '" width="' + bw.toFixed(1) + '" height="24" fill="' + col + '"/>';
          s += '<text x="' + (354 + bw).toFixed(1) + '" y="' + (y + 21) + '" font-size="12" font-weight="700" font-family="Menlo,monospace" fill="' + col + '">' + (probs[i] * 100).toFixed(1) + "%</text>";
        });
        s += '<text x="245" y="40" text-anchor="middle" font-size="9.5" font-weight="700" fill="' + C.blue + '">z / ' + tau + "</text>";
        return s + readoutBar("tau=" + tau + " | probs: [" + probs.map(function (p) { return (p * 100).toFixed(1) + "%"; }).join(", ") + "]" + (tau < 0.5 ? " (near-greedy)" : (tau > 1.2 ? " (flat/diverse)" : "")));
      }

      /* 10.2: Hu et al. LoRA Matrix Geometry W_0 (4096x4096 Frozen) + B * A (Rank r) */
      case "lora_budget": {
        const r = Number(st.r);
        const full = 4096 * 4096;
        const lora = r * (4096 + 4096);
        const pct = (lora / full) * 100;
        const rw = Math.max(10, Math.min(34, 8 + Math.log2(r) * 4.5));
        let s = arrowDefs(uid);
        s += panelTitle(16, 22, "LORA LOW-RANK DECOMPOSITION: h = W_0 x + (alpha/r) B (A x)");
        // Left: Frozen square W_0
        s += '<rect x="34" y="54" width="144" height="144" fill="' + C.light + '" stroke="' + C.muted + '" stroke-width="1.8"/>';
        s += '<text x="106" y="114" text-anchor="middle" font-size="15" font-weight="700" fill="' + C.ink + '">W_0 (Frozen)</text>';
        s += '<text x="106" y="138" text-anchor="middle" font-size="11" font-family="Menlo,monospace" fill="' + C.muted + '">4096 x 4096</text>';
        s += '<text x="106" y="160" text-anchor="middle" font-size="10.5" fill="' + C.muted + '">16,777,216 weights</text>';
        s += '<text x="206" y="132" text-anchor="middle" font-size="22" font-weight="700" fill="' + C.ink + '">+</text>';
        // Trainable skinny B (4096 x r) and A (r x 4096)
        s += '<rect x="234" y="54" width="' + rw.toFixed(0) + '" height="144" fill="' + C.teal + '"/>';
        s += '<text x="' + (234 + rw / 2).toFixed(0) + '" y="216" text-anchor="middle" font-size="10.5" font-weight="700" fill="' + C.teal + '">B (4096x' + r + ')</text>';
        const ax = 250 + rw;
        s += '<rect x="' + ax.toFixed(0) + '" y="' + (126 - rw / 2).toFixed(0) + '" width="144" height="' + rw.toFixed(0) + '" fill="' + C.blue + '"/>';
        s += '<text x="' + (ax + 72).toFixed(0) + '" y="' + (126 + rw / 2 + 18).toFixed(0) + '" text-anchor="middle" font-size="10.5" font-weight="700" fill="' + C.blue + '">A (' + r + 'x4096)</text>';
        s += '<text x="242" y="46" font-size="10" font-weight="700" fill="' + C.teal + '">B starts at 0 -> exact pretrained model at step 0</text>';

        // Right: Budget comparison card
        s += '<line x1="448" y1="16" x2="448" y2="232" stroke="' + C.rule + '"/>';
        s += panelTitle(468, 22, "TRAINABLE WEIGHT BUDGET (r = " + r + ")");
        s += '<text x="468" y="68" font-size="11" fill="' + C.muted + '">Full fine-tune (W_0):</text>';
        s += '<text x="468" y="90" font-size="14" font-weight="700" font-family="Menlo,monospace" fill="' + C.ink + '">16,777,216 (100%)</text>';
        s += '<text x="468" y="132" font-size="11" fill="' + C.teal + '">LoRA (B + A) at r = ' + r + ':</text>';
        s += '<text x="468" y="156" font-size="16" font-weight="700" font-family="Menlo,monospace" fill="' + C.teal + '">' + lora.toLocaleString() + " (" + pct.toFixed(2) + "%)</text>";
        s += '<rect x="468" y="176" width="268" height="16" fill="' + C.light + '" stroke="' + C.rule + '"/>';
        s += '<rect x="468" y="176" width="' + Math.max(4, (pct / 100) * 268 * 10).toFixed(1) + '" height="16" fill="' + C.teal + '"/>';
        s += '<text x="468" y="212" font-size="10" fill="' + C.muted + '">Merge W_0 + (alpha/r)BA after training -> 0 inference overhead</text>';
        return s + readoutBar("d=k=4096, r=" + r + " | " + lora.toLocaleString() + " trainable weights (" + pct.toFixed(2) + "% of W_0)");
      }

      /* 10.3: FAISS Nearest-Neighbor Index -> LLM Prompt Context Window Fill */
      case "rag_topk": {
        const k = Number(st.k);
        const chunks = [
          { id: "c1", txt: "Feline lifespan averages 12-18 yrs", cos: 0.71, on: true },
          { id: "c2", txt: "Indoor cats outlive outdoor cats", cos: 0.55, on: true },
          { id: "c3", txt: "Cats sleep 12 to 16 hours daily", cos: 0.48, on: false },
          { id: "c4", txt: "Dog lifespan varies by breed", cos: 0.39, on: false },
          { id: "c5", txt: "Feline annual vaccine schedule", cos: 0.33, on: false },
          { id: "c6", txt: "The cat sat on the mat", cos: 0.30, on: false }
        ];
        let off = 0;
        let s = arrowDefs(uid);
        s += panelTitle(16, 20, "FAISS IndexFlatL2 RANKING (UNIT VECTORS: L2^2 = 2 - 2 cos)");
        chunks.forEach(function (c, i) {
          const sel = i < k;
          if (sel && !c.on) off++;
          const y = 34 + i * 33;
          const l2 = 2 - 2 * c.cos;
          const col = !sel ? C.muted : (c.on ? C.teal : C.cardinal);
          s += '<rect x="16" y="' + y + '" width="454" height="27" fill="' + (sel ? C.light : C.white) + '" stroke="' + (sel ? col : C.rule) + '" stroke-width="' + (sel ? 1.8 : 0.8) + '"/>';
          s += '<text x="24" y="' + (y + 18) + '" font-size="10.5" font-weight="' + (sel ? "700" : "400") + '" fill="' + col + '">' + c.id + ": " + esc(c.txt) + "</text>";
          s += '<text x="462" y="' + (y + 18) + '" text-anchor="end" font-size="10" font-family="Menlo,monospace" fill="' + col + '">cos=' + c.cos.toFixed(2) + " L2^2=" + l2.toFixed(2) + "</text>";
        });
        // Right: LLM Prompt Window visually filling with chunks
        s += '<line x1="488" y1="16" x2="488" y2="232" stroke="' + C.rule + '"/>';
        s += panelTitle(508, 20, "PROMPT CONTEXT INJECTED INTO LLM");
        s += '<rect x="508" y="34" width="236" height="186" fill="' + C.white + '" stroke="' + C.ink + '" stroke-width="1.5"/>';
        s += '<rect x="516" y="42" width="220" height="24" fill="' + C.ink + '"/>';
        s += '<text x="626" y="58" text-anchor="middle" font-size="10" font-weight="700" fill="' + C.white + '">Q: "How long do cats live?"</text>';
        for (let i = 0; i < k; i++) {
          const c = chunks[i];
          const y = 72 + i * 22;
          const col = c.on ? C.teal : C.cardinal;
          s += '<rect x="516" y="' + y + '" width="220" height="18" fill="' + C.light + '" stroke="' + col + '"/>';
          s += '<text x="524" y="' + (y + 13) + '" font-size="9.5" font-weight="700" fill="' + col + '">' + c.id + " (~140 tok) " + (c.on ? "[relevant]" : "[off-topic!]") + "</text>";
        }
        s += '<text x="626" y="212" text-anchor="middle" font-size="10.5" font-weight="700" fill="' + (off ? C.cardinal : C.teal) + '">~' + (k * 140) + " tokens · " + off + " off-topic</text>";
        return s + readoutBar("k=" + k + " | ~" + (k * 140) + " prompt tokens | " + off + " off-topic chunk(s) (retrieval ranks, never verifies)");
      }

      /* 10.4: 6-Node Labeled Multi-Hop Knowledge Graph + Concentric Hop Wave */
      case "kg_hops": {
        const hops = Number(st.hops);
        const nodes = [
          { id: "Alice", x: 76, y: 126, d: 0, cd: 0.2 },
          { id: "Acme", x: 222, y: 126, d: 1, cd: 0.6 },
          { id: "ChipCo", x: 382, y: 60, d: 2, cd: 0.2 },
          { id: "SupplyCo", x: 382, y: 186, d: 2, cd: 0.4 },
          { id: "Beta", x: 544, y: 186, d: 3, cd: 0.4 },
          { id: "Bob", x: 686, y: 186, d: 4, cd: 0.2 }
        ];
        const edges = [
          [0, 1, "founded"], [1, 2, "partners_with"], [1, 3, "buys_from"], [4, 3, "buys_from"], [5, 4, "founded"]
        ];
        let s = arrowDefs(uid);
        s += panelTitle(16, 20, "MULTI-HOP KNOWLEDGE GRAPH TRAVERSAL FROM 'Alice' (" + hops + " HOP" + (hops > 1 ? "S" : "") + ")");
        edges.forEach(function (e) {
          const a = nodes[e[0]], b = nodes[e[1]];
          const active = Math.max(a.d, b.d) <= hops;
          const dx = b.x - a.x, dy = b.y - a.y, dist = Math.sqrt(dx * dx + dy * dy) || 1;
          const x1 = a.x + (dx / dist) * 28, y1 = a.y + (dy / dist) * 28;
          const x2 = b.x - (dx / dist) * 32, y2 = b.y - (dy / dist) * 32;
          s += '<line x1="' + x1.toFixed(1) + '" y1="' + y1.toFixed(1) + '" x2="' + x2.toFixed(1) + '" y2="' + y2.toFixed(1) + '" stroke="' + (active ? C.cardinal : C.rule) + '" stroke-width="' + (active ? 2.6 : 1.3) + '" marker-end="url(#' + (active ? "ac-" : "am-") + uid + ')"/>';
          const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2 - 10;
          s += '<text x="' + mx.toFixed(0) + '" y="' + my.toFixed(0) + '" text-anchor="middle" font-size="9.5" font-weight="' + (active ? "700" : "400") + '" font-family="Menlo,monospace" fill="' + (active ? C.cardinal : C.muted) + '">' + e[2] + "</text>";
        });
        const reached = [];
        nodes.forEach(function (nd) {
          const hit = nd.d <= hops;
          if (nd.d > 0 && hit) reached.push(nd.id);
          s += '<circle cx="' + nd.x + '" cy="' + nd.y + '" r="26" fill="' + (nd.d === 0 ? C.ink : (hit ? C.cardinal : C.white)) + '" stroke="' + (hit ? C.cardinal : C.rule) + '" stroke-width="2"/>';
          s += '<text x="' + nd.x + '" y="' + (nd.y + 4) + '" text-anchor="middle" font-size="10.5" font-weight="700" fill="' + (hit ? C.white : C.ink) + '">' + nd.id + "</text>";
          s += '<text x="' + nd.x + '" y="' + (nd.y + 41) + '" text-anchor="middle" font-size="9.5" font-family="Menlo,monospace" fill="' + C.muted + '">C_D=' + nd.cd.toFixed(1) + "</text>";
        });
        return s + readoutBar(hops + " hop(s): " + reached.join(", ") + " | C_D: Acme 0.6, SupplyCo/Beta 0.4, rest 0.2");
      }

      /* 10.5: Path Graph A-B-C-D-E Over-Smoothing Lab + Live Convergence Curve */
      case "gnn_smooth": {
        const L = Number(st.L);
        const deg = [2, 3, 3, 3, 2];
        const adj = [
          [1, 1, 0, 0, 0],
          [1, 1, 1, 0, 0],
          [0, 1, 1, 1, 0],
          [0, 0, 1, 1, 1],
          [0, 0, 0, 1, 1]
        ];
        const P = adj.map(function (row, i) {
          return row.map(function (v, j) { return v ? 1 / Math.sqrt(deg[i] * deg[j]) : 0; });
        });
        function runSteps(steps) {
          let H = [[1, 0], [1, 0], [0, 1], [0, 1], [0, 1]];
          for (let step = 0; step < steps; step++) {
            const next = [];
            for (let i = 0; i < 5; i++) {
              let x0 = 0, x1 = 0;
              for (let j = 0; j < 5; j++) { x0 += P[i][j] * H[j][0]; x1 += P[i][j] * H[j][1]; }
              next.push([x0, x1]);
            }
            H = next;
          }
          const cAE = cosine(H[0], H[4]);
          let sumP = 0, cnt = 0;
          for (let i = 0; i < 5; i++) for (let j = i + 1; j < 5; j++) { sumP += cosine(H[i], H[j]); cnt++; }
          return { H: H, cosAE: cAE, meanCos: sumP / cnt };
        }
        const res = runSteps(L);
        let s = panelTitle(16, 22, "PATH GRAPH A-B-C-D-E FEATURE MIXING AFTER L = " + L + " GCNCONV LAYERS");
        const names = ["A", "B", "C", "D", "E"];
        names.forEach(function (nm, i) {
          const cx = 56 + i * 82;
          if (i < 4) s += '<line x1="' + cx + '" y1="74" x2="' + (cx + 82) + '" y2="74" stroke="' + C.ink + '" stroke-width="1.8"/>';
          const tot = res.H[i][0] + res.H[i][1] || 1;
          const p0 = res.H[i][0] / tot, p1 = res.H[i][1] / tot;
          const seen = i <= Math.min(L, 4);
          s += '<circle cx="' + cx + '" cy="74" r="20" fill="' + (seen ? C.light : C.white) + '" stroke="' + (i === 0 ? C.cardinal : C.ink) + '" stroke-width="' + (i === 0 ? 2.4 : 1.5) + '"/>';
          s += '<text x="' + cx + '" y="79" text-anchor="middle" font-size="13" font-weight="700" fill="' + C.ink + '">' + nm + "</text>";
          // Stacked proportion bar per node showing [f0 blue, f1 amber] converging!
          const bx = cx - 22, bw = 44;
          s += '<rect x="' + bx + '" y="114" width="' + (p0 * bw).toFixed(1) + '" height="18" fill="' + C.blue + '"/>';
          s += '<rect x="' + (bx + p0 * bw).toFixed(1) + '" y="114" width="' + (p1 * bw).toFixed(1) + '" height="18" fill="' + C.amber + '"/>';
          s += '<text x="' + cx + '" y="150" text-anchor="middle" font-size="9.5" font-family="Menlo,monospace" fill="' + C.muted + '">' + p0.toFixed(2) + "/" + p1.toFixed(2) + "</text>";
        });
        s += '<text x="16" y="186" font-size="10.5" fill="' + C.muted + '">Blue = A,B signal [1,0] · Amber = C,D,E signal [0,1]</text>';
        s += '<text x="16" y="210" font-size="11" font-weight="700" fill="' + (L >= 8 ? C.cardinal : C.teal) + '">' + (L >= 8 ? "Over-smoothing: all 5 nodes blur into nearly the same vector!" : "A reaches " + Math.min(L, 4) + " hop(s) while preserving group contrast") + "</text>";

        // Right: Over-smoothing convergence curve across L in {1,2,4,8,16,32}
        s += '<line x1="432" y1="16" x2="432" y2="232" stroke="' + C.rule + '"/>';
        s += panelTitle(452, 22, "OVER-SMOOTHING CURVE (L = 1..32)");
        const ox = 480, oy = 200, pw = 250, ph = 144;
        s += '<line x1="' + ox + '" y1="' + (oy - ph) + '" x2="' + ox + '" y2="' + oy + '" stroke="' + C.ink + '"/>';
        s += '<line x1="' + ox + '" y1="' + oy + '" x2="' + (ox + pw) + '" y2="' + oy + '" stroke="' + C.ink + '"/>';
        const ls = [1, 2, 4, 8, 16, 32];
        const pAE = [], pMn = [];
        ls.forEach(function (lv, i) {
          const r = runSteps(lv);
          const x = ox + (i / 5) * pw;
          pAE.push(x.toFixed(1) + "," + (oy - r.cosAE * ph).toFixed(1));
          pMn.push(x.toFixed(1) + "," + (oy - r.meanCos * ph).toFixed(1));
          s += '<text x="' + x.toFixed(1) + '" y="' + (oy + 16) + '" text-anchor="middle" font-size="9.5" font-weight="' + (lv === L ? "700" : "400") + '" fill="' + (lv === L ? C.cardinal : C.muted) + '">' + lv + "</text>";
        });
        s += '<polyline points="' + pMn.join(" ") + '" fill="none" stroke="' + C.amber + '" stroke-width="2.2"/>';
        s += '<polyline points="' + pAE.join(" ") + '" fill="none" stroke="' + C.cardinal + '" stroke-width="2.8"/>';
        const selI = ls.indexOf(L);
        const mx = ox + (selI / 5) * pw;
        s += '<circle cx="' + mx.toFixed(1) + '" cy="' + (oy - res.cosAE * ph).toFixed(1) + '" r="5" fill="' + C.cardinal + '"/>';
        s += '<circle cx="' + mx.toFixed(1) + '" cy="' + (oy - res.meanCos * ph).toFixed(1) + '" r="4.5" fill="' + C.amber + '"/>';
        return s + readoutBar("L=" + L + " (" + Math.min(L, 4) + " hops seen) | cos(A,E)=" + res.cosAE.toFixed(2) + " | mean pairwise cos=" + res.meanCos.toFixed(2));
      }

      /* 10.6: ReAct Router -> Tool -> Error Guard -> Verifier State Machine + Trace */
      case "agent_loop": {
        const tmax = Number(st.tmax);
        const catchErr = !!st.catch;
        const stopAt = !catchErr ? 2 : Math.min(tmax, 4);
        const passed = catchErr && tmax >= 4;
        let s = arrowDefs(uid);
        // Left: Cyclic Agent State Machine
        s += panelTitle(16, 22, "REACT AGENT STATE MACHINE");
        s += '<rect x="16" y="48" width="118" height="44" fill="' + C.light + '" stroke="' + C.ink + '" stroke-width="1.6"/><text x="75" y="74" text-anchor="middle" font-size="11" font-weight="700" fill="' + C.ink + '">Router pi(s_t)</text>';
        s += '<line x1="134" y1="70" x2="178" y2="70" stroke="' + C.ink + '" stroke-width="1.8" marker-end="url(#ai-' + uid + ')"/>';
        s += '<rect x="184" y="48" width="114" height="44" fill="' + C.white + '" stroke="' + C.blue + '" stroke-width="1.6"/><text x="241" y="74" text-anchor="middle" font-size="11" font-weight="700" fill="' + C.blue + '">Tool(a_t)</text>';
        s += '<line x1="241" y1="92" x2="241" y2="140" stroke="' + (catchErr ? C.amber : C.cardinal) + '" stroke-width="1.8" marker-end="url(#' + (catchErr ? "ai-" : "ac-") + uid + ')"/>';
        s += '<rect x="164" y="146" width="154" height="44" fill="' + (catchErr ? C.light : C.white) + '" stroke="' + (catchErr ? C.amber : C.cardinal) + '" stroke-width="2"/><text x="241" y="172" text-anchor="middle" font-size="10.5" font-weight="700" fill="' + (catchErr ? C.amber : C.cardinal) + '">' + (catchErr ? "Catch Error -> obs" : "UNCAUGHT CRASH!") + "</text>";
        s += '<line x1="164" y1="168" x2="80" y2="168" stroke="' + (catchErr ? C.ink : C.rule) + '" stroke-width="1.6"/>';
        s += '<line x1="75" y1="168" x2="75" y2="96" stroke="' + (catchErr ? C.ink : C.rule) + '" stroke-width="1.6" marker-end="url(#' + (catchErr ? "ai-" : "am-") + uid + ')"/>';
        s += '<text x="16" y="216" font-size="10.5" font-weight="700" fill="' + (passed ? C.teal : C.cardinal) + '">Guards: t <= ' + tmax + ' · catch=' + (catchErr ? "ON" : "OFF") + "</text>";

        // Right: Turn-by-turn execution trace
        s += '<line x1="336" y1="16" x2="336" y2="232" stroke="' + C.rule + '"/>';
        s += panelTitle(354, 22, "EXECUTION TRACE (ACME 2025 REVENUE: 15% OF $2.4M)");
        const turns = [
          { t: 1, txt: "T1 search('Acme 2025 rev') -> $2.4M (fictional)", kind: "ok" },
          { t: 2, txt: catchErr ? "T2 calc('15%*$2.4M') -> ValueError caught as obs" : "T2 calc('15%*$2.4M') -> ValueError CRASH", kind: "err" },
          { t: 3, txt: "T3 calc('0.15 * 2400000') -> 360000", kind: "ok" },
          { t: 4, txt: "T4 verifier(0.15*2.4e6 == 360000) -> PASS ($360,000)", kind: "pass" }
        ];
        turns.forEach(function (tr, i) {
          const ran = tr.t <= stopAt;
          const y = 44 + i * 44;
          const col = !ran ? C.rule : (tr.kind === "err" ? (catchErr ? C.amber : C.cardinal) : (tr.kind === "pass" ? C.teal : C.ink));
          s += '<rect x="354" y="' + y + '" width="390" height="32" fill="' + (ran ? C.light : C.white) + '" stroke="' + (ran ? col : C.rule) + '" stroke-width="' + (ran ? 1.8 : 0.8) + '"/>';
          s += '<text x="366" y="' + (y + 20) + '" font-size="10.5" font-weight="' + (ran ? "700" : "400") + '" font-family="Menlo,monospace" fill="' + (ran ? col : C.muted) + '">' + esc(ran ? tr.txt : "T" + tr.t + " (halted before this turn)") + "</text>";
        });
        const verdict = !catchErr
          ? "Crashed at turn 2 (ValueError)"
          : (tmax < 4 ? "Halted: max_iterations reached (T_max=" + tmax + ")" : "Verified: $360,000");
        return s + readoutBar(verdict);
      }

      default:
        return readoutBar("Simulation ready");
    }
  }

  function renderDiagram(type, st, uid) {
    const out = renderStage1to5(type, st, uid);
    return out !== null ? out : renderStage6to10(type, st, uid);
  }

  window.CourseAnimations = {
    mountConceptSim: mountConceptSim,
    clearAll: clearAll
  };
})();
