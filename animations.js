(function () {
  "use strict";

  const C = {
    white: "#ffffff",
    ink: "#212427",
    cardinal: "#8c1515",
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
    instances.length = 0;
  }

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

  function readoutBar(text, y) {
    const yy = y == null ? 156 : y;
    return (
      '<line x1="10" y1="' + (yy - 16) + '" x2="450" y2="' + (yy - 16) + '" stroke="' + C.rule + '" stroke-width="1"/>' +
      '<text x="12" y="' + yy + '" font-size="10.5" font-weight="700" fill="' + C.ink + '" font-family="Menlo,monospace">' +
        esc(text) +
      "</text>"
    );
  }

  function mountConceptSim(concept, mountEl) {
    const spec = concept.sim || { type: "gpu_cost", inputs: "", knobs: [] };
    const state = {};
    (spec.knobs || []).forEach(function (k) { state[k.key] = k.init; });

    const uid = concept.id.replace(/[^a-z0-9]/gi, "");
    const inst = { uid: uid, el: mountEl, spec: spec, state: state };

    let controlsHtml = "";
    (spec.knobs || []).forEach(function (k) {
      if (k.kind === "range") {
        controlsHtml +=
          '<label class="sim-knob sim-range-wrap">' +
            '<span class="knob-lbl">' + esc(k.label) + ":</span>" +
            '<input type="range" class="sim-slider" data-key="' + esc(k.key) + '" min="' + k.min + '" max="' + k.max + '" step="' + k.step + '" value="' + k.init + '" />' +
            '<span class="sim-val" data-val-for="' + esc(k.key) + '">' + esc(k.init) + "</span>" +
          "</label>";
      } else if (k.kind === "choice") {
        controlsHtml +=
          '<div class="sim-knob sim-choice-wrap" data-key="' + esc(k.key) + '">' +
            '<span class="knob-lbl">' + esc(k.label) + ":</span>" +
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
            esc(k.label) + ": " + (on ? "On" : "Off") +
          "</button>";
      }
    });

    mountEl.innerHTML =
      '<div class="sim-inputs"><span class="sim-in-lbl">Inputs:</span> ' + esc(spec.inputs || "") + "</div>" +
      '<div class="sim-bar">' + controlsHtml + "</div>" +
      '<svg class="sim-svg" viewBox="0 0 460 166" role="img" aria-label="' + esc(concept.title) + ' interactive diagram"></svg>';

    const svg = mountEl.querySelector(".sim-svg");

    function render() {
      svg.innerHTML = renderDiagram(spec.type, state, uid);
    }

    mountEl.querySelectorAll(".sim-slider").forEach(function (inp) {
      inp.addEventListener("input", function () {
        const key = inp.dataset.key;
        state[key] = Number(inp.value);
        const valSpan = mountEl.querySelector('[data-val-for="' + key + '"]');
        if (valSpan) valSpan.textContent = String(state[key]);
        render();
      });
    });

    mountEl.querySelectorAll(".seg-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const key = btn.dataset.key;
        const raw = btn.dataset.val;
        const knob = (spec.knobs || []).find(function (x) { return x.key === key; });
        const num = Number(raw);
        state[key] = (knob && typeof knob.init === "number" && !isNaN(num)) ? num : raw;
        mountEl.querySelectorAll('.seg-btn[data-key="' + key + '"]').forEach(function (b) {
          b.classList.toggle("active", b === btn);
        });
        render();
      });
    });

    mountEl.querySelectorAll(".sim-toggle").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const key = btn.dataset.key;
        const knob = (spec.knobs || []).find(function (x) { return x.key === key; });
        state[key] = !state[key];
        btn.classList.toggle("active", !!state[key]);
        btn.textContent = (knob ? knob.label : key) + ": " + (state[key] ? "On" : "Off");
        render();
      });
    });

    render();
    instances.push(inst);
  }

  function renderDiagram(type, st, uid) {
    switch (type) {
      case "gpu_cost": {
        const h = Number(st.h);
        const compWk = 0.52 * h * 7;
        const diskWk = 100 * 0.08 * (7 / 30);
        const totWk = compWk + diskWk;
        const daily = 0.52 * h + (100 * 0.08) / 30;
        const days = 50 / daily;
        const maxWk = 95;
        const wComp = Math.min(280, (compWk / maxWk) * 280);
        const wDisk = Math.max(4, (diskWk / maxWk) * 280);
        const wDays = Math.min(280, (days / 35) * 280);
        return (
          '<text x="12" y="24" font-size="10.5" fill="' + C.muted + '">Weekly bill breakdown (compute + persistent 100 GB disk)</text>' +
          '<text x="12" y="52" font-size="10.5" font-weight="700" fill="' + C.ink + '">Compute</text>' +
          '<rect x="86" y="40" width="' + wComp.toFixed(1) + '" height="16" fill="' + (h >= 16 ? C.cardinal : C.blue) + '"/>' +
          '<text x="' + (92 + wComp).toFixed(1) + '" y="52" font-size="10.5" fill="' + C.ink + '">$' + compWk.toFixed(2) + '/wk</text>' +
          '<text x="12" y="80" font-size="10.5" font-weight="700" fill="' + C.ink + '">Disk</text>' +
          '<rect x="86" y="68" width="' + wDisk.toFixed(1) + '" height="16" fill="' + C.amber + '"/>' +
          '<text x="' + (92 + wDisk).toFixed(1) + '" y="80" font-size="10.5" fill="' + C.muted + '">$' + diskWk.toFixed(2) + '/wk (billed even stopped)</text>' +
          '<text x="12" y="112" font-size="10.5" font-weight="700" fill="' + C.ink + '">$50 lasts</text>' +
          '<rect x="86" y="100" width="' + wDays.toFixed(1) + '" height="16" fill="' + (days < 7 ? C.cardinal : C.teal) + '"/>' +
          '<text x="' + (92 + wDays).toFixed(1) + '" y="112" font-size="10.5" font-weight="700" fill="' + C.ink + '">' + days.toFixed(1) + ' days</text>' +
          readoutBar("h=" + h + " h/day | $" + totWk.toFixed(2) + "/wk | $50 lasts " + days.toFixed(1) + " days")
        );
      }

      case "gpu_batch": {
        const B = Number(st.B);
        const flops = 2 * B * 1024 * 1024;
        const tCpu = (flops / 1e11) * 1000;
        const tGpu = 0.05 + (flops / 8e12) * 1000;
        const sp = tCpu / tGpu;
        const maxT = Math.max(tCpu, tGpu, 0.1);
        const wCpu = Math.max(6, (tCpu / maxT) * 260);
        const wGpu = Math.max(6, (tGpu / maxT) * 260);
        const wFix = Math.max(3, (0.05 / maxT) * 260);
        return (
          '<text x="12" y="24" font-size="10.5" fill="' + C.muted + '">One 1024x1024 linear layer (break-even near B = 2.4)</text>' +
          '<text x="12" y="58" font-size="11" font-weight="700" fill="' + C.ink + '">CPU</text>' +
          '<rect x="64" y="45" width="' + wCpu.toFixed(1) + '" height="18" fill="' + C.muted + '"/>' +
          '<text x="' + (70 + wCpu).toFixed(1) + '" y="58" font-size="10.5" fill="' + C.ink + '">' + tCpu.toFixed(3) + ' ms</text>' +
          '<text x="12" y="96" font-size="11" font-weight="700" fill="' + C.ink + '">GPU</text>' +
          '<rect x="64" y="83" width="' + wGpu.toFixed(1) + '" height="18" fill="' + (sp < 1 ? C.cardinal : C.teal) + '"/>' +
          '<rect x="64" y="83" width="' + Math.min(wGpu, wFix).toFixed(1) + '" height="18" fill="' + C.amber + '"/>' +
          '<text x="' + (70 + wGpu).toFixed(1) + '" y="96" font-size="10.5" fill="' + C.ink + '">' + tGpu.toFixed(3) + ' ms (amber = fixed 0.05 ms)</text>' +
          readoutBar("B=" + B + " | CPU " + tCpu.toFixed(3) + " ms | GPU " + tGpu.toFixed(3) + " ms | " + sp.toFixed(1) + "x" + (sp < 1 ? " (GPU slower)" : " faster"))
        );
      }

      case "ssh_diag": {
        const keyBad = String(st.key_mode) === "644";
        const stopped = String(st.state) === "stopped";
        const stale = String(st.restarted) === "yes";
        let failStep = 0;
        let msg = "OK: SFTP uploaded -> remote python3 ran cleanly";
        if (keyBad) {
          failStep = 1;
          msg = "Step 1 fail: UNPROTECTED PRIVATE KEY FILE (mode 0644)";
        } else if (stopped || stale) {
          failStep = 2;
          msg = "Step 2 fail: ssh: connect to host port 22: Connection timed out";
        }
        const steps = ["1. Check key.pem", "2. SSH :22", "3. SFTP upload", "4. Run python3"];
        let s = "";
        steps.forEach(function (lbl, i) {
          const x = 12 + i * 110;
          const stNum = i + 1;
          const col = failStep === 0 ? C.teal : (stNum < failStep ? C.teal : (stNum === failStep ? C.cardinal : C.rule));
          const txtCol = stNum > failStep && failStep !== 0 ? C.muted : C.ink;
          s += '<rect x="' + x + '" y="40" width="98" height="36" fill="' + C.white + '" stroke="' + col + '" stroke-width="' + (stNum === failStep ? 2.4 : 1.3) + '"/>';
          s += '<text x="' + (x + 49) + '" y="62" text-anchor="middle" font-size="10" font-weight="700" fill="' + txtCol + '">' + esc(lbl) + "</text>";
          if (i < 3) {
            s += '<line x1="' + (x + 98) + '" y1="58" x2="' + (x + 110) + '" y2="58" stroke="' + C.muted + '" stroke-width="1.2"/>';
          }
        });
        s += '<text x="12" y="108" font-size="10.5" fill="' + (failStep ? C.cardinal : C.teal) + '" font-family="Menlo,monospace">' + esc(msg) + "</text>";
        return s + readoutBar(failStep === 0 ? "Status: Connected and synced" : "First failure: Step " + failStep);
      }

      case "stream_ram": {
        const k = Number(st.k_lines);
        const readMb = (k * 1000 * 120) / 1e6;
        const linesMb = (k * 1000 * 169) / 1e6;
        const maxMb = 175;
        const w1 = Math.max(4, (readMb / maxMb) * 265);
        const w2 = Math.max(4, (linesMb / maxMb) * 265);
        return (
          '<text x="12" y="24" font-size="10.5" fill="' + C.muted + '">RAM usage at ' + k + 'k lines (CPython 3.12+ 161 B str + 8 B ptr)</text>' +
          '<text x="12" y="54" font-size="10.5" font-weight="700" fill="' + C.ink + '">read()</text>' +
          '<rect x="92" y="42" width="' + w1.toFixed(1) + '" height="15" fill="' + C.blue + '"/>' +
          '<text x="' + (98 + w1).toFixed(1) + '" y="54" font-size="10.5" fill="' + C.ink + '">' + readMb.toFixed(1) + ' MB</text>' +
          '<text x="12" y="84" font-size="10.5" font-weight="700" fill="' + C.ink + '">readlines()</text>' +
          '<rect x="92" y="72" width="' + w2.toFixed(1) + '" height="15" fill="' + C.cardinal + '"/>' +
          '<text x="' + (98 + w2).toFixed(1) + '" y="84" font-size="10.5" fill="' + C.ink + '">' + linesMb.toFixed(1) + ' MB</text>' +
          '<text x="12" y="114" font-size="10.5" font-weight="700" fill="' + C.ink + '">for line in f</text>' +
          '<rect x="92" y="102" width="3" height="15" fill="' + C.teal + '"/>' +
          '<text x="102" y="114" font-size="10.5" font-weight="700" fill="' + C.teal + '">~8 KB (flat)</text>' +
          readoutBar(k + "k lines | read() " + readMb.toFixed(1) + " MB | readlines() " + linesMb.toFixed(1) + " MB | stream ~8 KB")
        );
      }

      case "char_ngram": {
        const n = Number(st.n);
        function grams(w) {
          const pad = " " + w + " ";
          const out = [];
          for (let i = 0; i <= pad.length - n; i++) out.push(pad.slice(i, i + n));
          return out;
        }
        const gBase = grams("refund");
        const sEd = new Set(grams("refunded"));
        const sTypo = new Set(grams("refnd"));
        let shEd = 0, shTypo = 0;
        let s = '<text x="12" y="22" font-size="10.5" fill="' + C.muted + '">char_wb n-grams of \'refund\' (teal = shared with refunded, border = refnd)</text>';
        const cw = Math.min(68, Math.floor(430 / gBase.length) - 4);
        gBase.forEach(function (g, i) {
          const inEd = sEd.has(g);
          const inTy = sTypo.has(g);
          if (inEd) shEd++;
          if (inTy) shTypo++;
          const x = 12 + i * (cw + 5);
          const disp = g.replace(/ /g, "_");
          s += '<rect x="' + x + '" y="36" width="' + cw + '" height="28" fill="' + (inEd ? C.light : C.white) + '" stroke="' + (inTy ? C.cardinal : (inEd ? C.teal : C.rule)) + '" stroke-width="' + (inTy ? 2 : 1.2) + '"/>';
          s += '<text x="' + (x + cw / 2) + '" y="54" text-anchor="middle" font-size="11" font-family="Menlo,monospace" fill="' + C.ink + '">' + esc(disp) + "</text>";
        });
        s += '<text x="12" y="92" font-size="10.5" fill="' + C.teal + '">refunded shares: ' + shEd + ' / ' + gBase.length + "</text>";
        s += '<text x="12" y="114" font-size="10.5" fill="' + (shTypo === 0 ? C.cardinal : C.ink) + '">refnd (typo) shares: ' + shTypo + ' / ' + gBase.length + (shTypo === 0 ? " (window too wide for typo)" : "") + "</text>";
        return s + readoutBar("n=" + n + " | refunded " + shEd + "/" + gBase.length + " | refnd " + shTypo + "/" + gBase.length);
      }

      case "hash_lookup": {
        const n = Number(st.n);
        const listOpsM = 0.75 * n; // millions of comparisons for 1M tokens
        const ratio = Math.round(0.75 * n);
        const listStr = listOpsM >= 1000 ? (listOpsM / 1000).toFixed(1) + "B" : listOpsM.toFixed(0) + "M";
        const logMax = Math.log10(15000);
        const wList = Math.max(24, (Math.log10(Math.max(1, listOpsM)) / logMax) * 290);
        return (
          '<text x="12" y="24" font-size="10.5" fill="' + C.muted + '">Log-scale work for 1M token lookups (50% hit, 50% miss)</text>' +
          '<text x="12" y="60" font-size="10.5" font-weight="700" fill="' + C.ink + '">list scan</text>' +
          '<rect x="86" y="47" width="' + wList.toFixed(1) + '" height="18" fill="' + C.cardinal + '"/>' +
          '<text x="' + (92 + wList).toFixed(1) + '" y="60" font-size="10.5" fill="' + C.ink + '">' + listStr + ' comps</text>' +
          '<text x="12" y="98" font-size="10.5" font-weight="700" fill="' + C.ink + '">set probe</text>' +
          '<rect x="86" y="85" width="10" height="18" fill="' + C.teal + '"/>' +
          '<text x="102" y="98" font-size="10.5" font-weight="700" fill="' + C.teal + '">1M probes (O(1) expected)</text>' +
          readoutBar("n=" + n.toLocaleString() + " | list " + listStr + " vs set 1M | " + ratio.toLocaleString() + "x fewer ops")
        );
      }

      case "counter_deque": {
        const toks = ["the", "dog", "ran", "the", "cat", "ran", "the", "dog", "barked"];
        const t = Number(st.t);
        const seen = toks.slice(0, t);
        const dq = seen.slice(Math.max(0, t - 3));
        const counts = {};
        seen.forEach(function (w) { counts[w] = (counts[w] || 0) + 1; });
        const types = Object.keys(counts);
        const ttr = types.length / t;
        let s = "";
        toks.forEach(function (w, i) {
          const x = 10 + i * 49;
          const inDq = i >= Math.max(0, t - 3) && i < t;
          const past = i < t;
          s += '<rect x="' + x + '" y="16" width="45" height="24" fill="' + (inDq ? C.light : C.white) + '" stroke="' + (inDq ? C.cardinal : (past ? C.ink : C.rule)) + '" stroke-width="' + (inDq ? 2 : 1) + '"/>';
          s += '<text x="' + (x + 22.5) + '" y="32" text-anchor="middle" font-size="9.5" font-family="Menlo,monospace" fill="' + (past ? C.ink : C.muted) + '">' + esc(w) + "</text>";
        });
        s += '<text x="12" y="64" font-size="10.5" font-weight="700" fill="' + C.cardinal + '">deque(maxlen=3): [' + esc(dq.join(", ")) + "]</text>";
        const tallyStr = types.map(function (k) { return k + ":" + counts[k]; }).join("  ");
        s += '<text x="12" y="90" font-size="10.5" fill="' + C.ink + '" font-family="Menlo,monospace">Counter: {' + esc(tallyStr) + "}</text>";
        s += '<text x="12" y="114" font-size="10.5" fill="' + C.muted + '">Types = ' + types.length + ' / Tokens = ' + t + "</text>";
        return s + readoutBar("t=" + t + " | deque [" + dq.join(", ") + "] | TTR " + ttr.toFixed(2));
      }

      case "cli_grader": {
        let status = "PASS";
        let color = C.teal;
        let detail = "predictions.csv written in exact test row order";
        if (st.hardcoded) {
          status = "CRASH (0 pts)";
          color = C.cardinal;
          detail = "FileNotFoundError: hardcoded laptop path missing on grader VM";
        } else if (st.prompt) {
          status = "TIMEOUT (0 pts)";
          color = C.cardinal;
          detail = "Script hung forever waiting on interactive input()";
        } else if (st.refit) {
          status = "WRONG + CRASH";
          color = C.cardinal;
          detail = "1 ('neu') decoded as 'pos'; class 2 raises ValueError: unseen labels";
        }
        return (
          '<text x="12" y="28" font-size="10.5" fill="' + C.muted + '">Grader command: python3 sub_inference.py --data_path ../Data/ --split test</text>' +
          '<rect x="12" y="46" width="436" height="64" fill="' + C.light + '" stroke="' + color + '" stroke-width="2"/>' +
          '<text x="24" y="70" font-size="12" font-weight="700" fill="' + color + '">' + esc(status) + "</text>" +
          '<text x="24" y="94" font-size="10.5" font-family="Menlo,monospace" fill="' + C.ink + '">' + esc(detail) + "</text>" +
          readoutBar("Grader verdict: " + status)
        );
      }

      case "tokenization": {
        const isHook = st.preset === "Monticello";
        const isSplit = st.mode === "split";
        const raw = isHook ? "He wasn't at Monticello." : "Jefferson's home cost $2,000.";
        const tokens = isHook
          ? (isSplit ? ["He", "wasn't", "at", "Monticello."] : ["He", "was", "n't", "at", "Monticello", "."])
          : (isSplit ? ["Jefferson's", "home", "cost", "$2,000."] : ["Jefferson", "'s", "home", "cost", "$", "2,000", "."]);
        const glued = new Set(["wasn't", "Monticello.", "Jefferson's", "$2,000."]);
        let s = '<text x="12" y="24" font-size="10.5" fill="' + C.muted + '">Input: ' + esc(raw) + "</text>";
        let x = 12, y = 46;
        tokens.forEach(function (tok) {
          const w = Math.max(30, tok.length * 7.6 + 14);
          if (x + w > 448) { x = 12; y += 34; }
          const bad = isSplit && glued.has(tok);
          s += '<rect x="' + x + '" y="' + y + '" width="' + w.toFixed(0) + '" height="25" fill="' + (bad ? C.light : C.white) + '" stroke="' + (bad ? C.cardinal : C.ink) + '" stroke-width="' + (bad ? 2 : 1.1) + '"/>';
          s += '<text x="' + (x + w / 2).toFixed(1) + '" y="' + (y + 16) + '" text-anchor="middle" font-size="10.5" font-family="Menlo,monospace" fill="' + (bad ? C.cardinal : C.ink) + '">' + esc(tok) + "</text>";
          x += w + 6;
        });
        const gluedList = tokens.filter(function (t) { return isSplit && glued.has(t); });
        return s + readoutBar(st.mode + ": " + tokens.length + " tokens" + (gluedList.length ? " | glued: " + gluedList.join(", ") : " | clean split"));
      }

      case "stem_lemma": {
        const words = ["women", "running", "distributing", "better", "studies"];
        const porter = ["women", "run", "distribut", "better", "studi"];
        const wn = {
          n: ["woman", "running", "distributing", "better", "study"],
          v: ["women", "run", "distribute", "better", "study"],
          a: ["women", "running", "distributing", "good", "studies"]
        }[st.pos];
        let s =
          '<text x="12" y="20" font-size="10" font-weight="700" fill="' + C.muted + '">Surface</text>' +
          '<text x="150" y="20" font-size="10" font-weight="700" fill="' + C.muted + '">Porter stem (fixed)</text>' +
          '<text x="305" y="20" font-size="10" font-weight="700" fill="' + C.cardinal + '">WordNet (pos=\'' + esc(st.pos) + '\')</text>' +
          '<line x1="10" y1="26" x2="450" y2="26" stroke="' + C.ink + '" stroke-width="1"/>';
        let changed = 0;
        words.forEach(function (w, i) {
          const y = 44 + i * 19;
          const diff = wn[i] !== w;
          if (diff) changed++;
          s += '<text x="12" y="' + y + '" font-size="10.5" font-family="Menlo,monospace" fill="' + C.ink + '">' + w + "</text>";
          s += '<text x="150" y="' + y + '" font-size="10.5" font-family="Menlo,monospace" fill="' + C.muted + '">' + porter[i] + "</text>";
          s += '<text x="305" y="' + y + '" font-size="10.5" font-weight="' + (diff ? "700" : "400") + '" font-family="Menlo,monospace" fill="' + (diff ? C.teal : C.muted) + '">' + wn[i] + "</text>";
        });
        return s + readoutBar("pos='" + st.pos + "' | WordNet changed " + changed + "/5 forms");
      }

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
        let pi = m, pj = n;
        path.add(pi + "," + pj);
        while (pi > 0 || pj > 0) {
          if (pi > 0 && pj > 0 && dp[pi][pj] === dp[pi - 1][pj - 1] + (a[pi - 1] === b[pj - 1] ? 0 : csub)) {
            pi--; pj--;
          } else if (pi > 0 && dp[pi][pj] === dp[pi - 1][pj] + 1) {
            pi--;
          } else {
            pj--;
          }
          path.add(pi + "," + pj);
        }
        const cw = 30, ch = 16, ox = 46, oy = 24;
        let s = "";
        for (let j = 0; j <= n; j++) {
          const chLbl = j === 0 ? "#" : b[j - 1];
          s += '<text x="' + (ox + j * cw + cw / 2) + '" y="16" text-anchor="middle" font-size="10" font-weight="700" font-family="Menlo,monospace" fill="' + C.ink + '">' + chLbl + "</text>";
        }
        for (let i = 0; i <= m; i++) {
          const rLbl = i === 0 ? "#" : a[i - 1];
          s += '<text x="30" y="' + (oy + i * ch + 12) + '" text-anchor="middle" font-size="10" font-weight="700" font-family="Menlo,monospace" fill="' + C.ink + '">' + rLbl + "</text>";
          for (let j = 0; j <= n; j++) {
            const onP = path.has(i + "," + j);
            const x = ox + j * cw, y = oy + i * ch;
            s += '<rect x="' + x + '" y="' + y + '" width="' + cw + '" height="' + ch + '" fill="' + (onP ? C.light : C.white) + '" stroke="' + (onP ? C.cardinal : C.rule) + '" stroke-width="' + (onP ? 1.5 : 0.7) + '"/>';
            s += '<text x="' + (x + cw / 2) + '" y="' + (y + 12) + '" text-anchor="middle" font-size="9.5" font-weight="' + (onP ? "700" : "400") + '" fill="' + (onP ? C.cardinal : C.muted) + '">' + dp[i][j] + "</text>";
          }
        }
        s += '<text x="302" y="56" font-size="10.5" fill="' + C.muted + '">a = "graffe"</text>';
        s += '<text x="302" y="76" font-size="10.5" fill="' + C.muted + '">b = "' + esc(b) + '"</text>';
        s += '<text x="302" y="96" font-size="10.5" fill="' + C.muted + '">c_sub = ' + csub + "</text>";
        return s + readoutBar("D('" + a + "', '" + b + "') = " + dp[m][n] + " (c_sub=" + csub + ")");
      }

      case "cond_counts": {
        const map = {
          "the cat ran": { p1: "2/3", p2: "1/2", v1: 2 / 3, v2: 1 / 2, prod: 1 / 3, pairs: ["P(cat|the)", "P(ran|cat)"] },
          "the dog ran": { p1: "1/3", p2: "1/1", v1: 1 / 3, v2: 1.0, prod: 1 / 3, pairs: ["P(dog|the)", "P(ran|dog)"] },
          "the dog sat": { p1: "1/3", p2: "0/1", v1: 1 / 3, v2: 0.0, prod: 0.0, pairs: ["P(dog|the)", "P(sat|dog)"] }
        };
        const d = map[st.sent];
        const w1 = d.v1 * 210, w2 = d.v2 * 210, wp = d.prod * 210;
        return (
          '<text x="12" y="24" font-size="10.5" fill="' + C.muted + '">Bigram probability chain for "' + esc(st.sent) + '"</text>' +
          '<text x="12" y="54" font-size="10.5" font-family="Menlo,monospace" fill="' + C.ink + '">' + d.pairs[0] + "</text>" +
          '<rect x="112" y="42" width="' + Math.max(2, w1).toFixed(1) + '" height="15" fill="' + C.blue + '"/>' +
          '<text x="' + (118 + w1).toFixed(1) + '" y="54" font-size="10.5" fill="' + C.ink + '">' + d.p1 + " = " + d.v1.toFixed(2) + "</text>" +
          '<text x="12" y="84" font-size="10.5" font-family="Menlo,monospace" fill="' + C.ink + '">' + d.pairs[1] + "</text>" +
          '<rect x="112" y="72" width="' + Math.max(2, w2).toFixed(1) + '" height="15" fill="' + (d.v2 === 0 ? C.cardinal : C.teal) + '"/>' +
          '<text x="' + (118 + w2).toFixed(1) + '" y="84" font-size="10.5" fill="' + (d.v2 === 0 ? C.cardinal : C.ink) + '">' + d.p2 + " = " + d.v2.toFixed(2) + (d.v2 === 0 ? " (unseen pair!)" : "") + "</text>" +
          '<text x="12" y="114" font-size="10.5" font-weight="700" fill="' + C.ink + '">Product</text>' +
          '<rect x="112" y="102" width="' + Math.max(2, wp).toFixed(1) + '" height="15" fill="' + (d.prod === 0 ? C.cardinal : C.ink) + '"/>' +
          '<text x="' + (118 + wp).toFixed(1) + '" y="114" font-size="10.5" font-weight="700" fill="' + (d.prod === 0 ? C.cardinal : C.ink) + '">' + d.prod.toFixed(2) + "</text>" +
          readoutBar(d.p1 + " x " + d.p2 + " = " + d.prod.toFixed(2) + (d.prod === 0 ? " (zero-probability collapse)" : ""))
        );
      }

      case "pos_hmm": {
        let sN, sV;
        if (st.ctx === "the duck") {
          sN = 0.50 * 0.0004;
          sV = 0.005 * 0.0002;
        } else if (st.ctx === "Duck") {
          sN = 0.10 * 0.0004;
          sV = 0.15 * 0.0002;
        } else {
          sN = 0.10 * 0.0004 * 0.01;
          sV = 0.15 * 0.0002 * 0.10;
        }
        const pN = sN / (sN + sV);
        const pV = 1 - pN;
        const win = pN >= pV ? "NOUN" : "VERB";
        return (
          '<text x="12" y="24" font-size="10.5" fill="' + C.muted + '">Sequence posterior for "duck" in "' + esc(st.ctx) + '"</text>' +
          '<text x="12" y="58" font-size="10.5" font-weight="700" fill="' + C.ink + '">NOUN</text>' +
          '<rect x="70" y="45" width="' + (pN * 280).toFixed(1) + '" height="18" fill="' + (win === "NOUN" ? C.teal : C.rule) + '"/>' +
          '<text x="' + (76 + pN * 280).toFixed(1) + '" y="58" font-size="10.5" fill="' + C.ink + '">' + (pN * 100).toFixed(1) + '% (' + sN.toExponential(1) + ')</text>' +
          '<text x="12" y="96" font-size="10.5" font-weight="700" fill="' + C.ink + '">VERB</text>' +
          '<rect x="70" y="83" width="' + (pV * 280).toFixed(1) + '" height="18" fill="' + (win === "VERB" ? C.cardinal : C.rule) + '"/>' +
          '<text x="' + (76 + pV * 280).toFixed(1) + '" y="96" font-size="10.5" fill="' + C.ink + '">' + (pV * 100).toFixed(1) + '% (' + sV.toExponential(1) + ')</text>' +
          readoutBar('"' + st.ctx + '" -> P(NOUN)=' + (pN * 100).toFixed(1) + '% | Winner: ' + win)
        );
      }

      case "dep_parse": {
        const dogFirst = st.sent === "dog bit man";
        const words = dogFirst ? ["The", "dog", "bit", "the", "man"] : ["The", "man", "bit", "the", "dog"];
        const xs = [44, 130, 230, 324, 408];
        let s =
          '<defs><marker id="ar-' + uid + '" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto">' +
          '<path d="M0 1 L9 5 L0 9 z" fill="' + C.cardinal + '"/></marker>' +
          '<marker id="ab-' + uid + '" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto">' +
          '<path d="M0 1 L9 5 L0 9 z" fill="' + C.ink + '"/></marker></defs>';
        // arcs: bit->subj (cardinal), bit->obj, subj->The, obj->the
        s += '<path d="M226,96 Q178,24 134,94" fill="none" stroke="' + C.cardinal + '" stroke-width="2" marker-end="url(#ar-' + uid + ')"/>';
        s += '<text x="178" y="42" text-anchor="middle" font-size="10" font-weight="700" fill="' + C.cardinal + '">nsubj</text>';
        s += '<path d="M234,96 Q320,18 404,94" fill="none" stroke="' + C.blue + '" stroke-width="1.6" marker-end="url(#ab-' + uid + ')"/>';
        s += '<text x="320" y="38" text-anchor="middle" font-size="10" font-weight="700" fill="' + C.blue + '">dobj</text>';
        s += '<path d="M124,96 Q86,62 48,94" fill="none" stroke="' + C.muted + '" stroke-width="1.2" marker-end="url(#ab-' + uid + ')"/>';
        s += '<text x="86" y="72" text-anchor="middle" font-size="9" fill="' + C.muted + '">det</text>';
        s += '<path d="M402,96 Q364,62 328,94" fill="none" stroke="' + C.muted + '" stroke-width="1.2" marker-end="url(#ab-' + uid + ')"/>';
        s += '<text x="364" y="72" text-anchor="middle" font-size="9" fill="' + C.muted + '">det</text>';
        words.forEach(function (w, i) {
          const isRoot = i === 2;
          const isSubj = i === 1;
          s += '<text x="' + xs[i] + '" y="116" text-anchor="middle" font-size="12.5" font-weight="700" fill="' + (isSubj ? C.cardinal : C.ink) + '">' + w + "</text>";
          if (isRoot) s += '<text x="' + xs[i] + '" y="130" text-anchor="middle" font-size="9" fill="' + C.muted + '">ROOT</text>';
        });
        return s + readoutBar("biter = nsubj of bit -> " + words[1] + " (5 tokens, 4 arcs)");
      }

      case "regex_matcher": {
        const pat = st.pat;
        const m1 = pat === "regex" ? null : "bought a smartphone";
        const m2 = pat === "regex" ? "buying" : (pat === "Matcher (OP '?')" ? "buying apps" : null);
        const desc = pat === "regex"
          ? "re.findall(r'buy\\w*', text)"
          : (pat === "Matcher (no OP)"
            ? "[{LEMMA:'buy'}, {POS:'DET'}, {POS:'NOUN'}]"
            : "[{LEMMA:'buy'}, {POS:'DET', OP:'?'}, {POS:'NOUN'}]");
        const hits = (m1 ? 1 : 0) + (m2 ? 1 : 0);
        return (
          '<text x="12" y="22" font-size="10" font-family="Menlo,monospace" fill="' + C.muted + '">' + esc(desc) + "</text>" +
          '<text x="12" y="58" font-size="11.5" fill="' + C.ink + '">1. I bought a smartphone</text>' +
          '<text x="242" y="58" font-size="10.5" font-weight="700" fill="' + (m1 ? C.teal : C.cardinal) + '">' + (m1 ? "Match: '" + m1 + "'" : "Miss (no 'buy...' stem)") + "</text>" +
          '<text x="12" y="96" font-size="11.5" fill="' + C.ink + '">2. Now buying apps</text>' +
          '<text x="242" y="96" font-size="10.5" font-weight="700" fill="' + (m2 ? (pat === "regex" ? C.amber : C.teal) : C.cardinal) + '">' + (m2 ? "Match: '" + m2 + "'" : "Miss (DET required)") + "</text>" +
          readoutBar(pat + " | " + hits + "/2 target phrases matched")
        );
      }

      case "ner_bio": {
        const isBio = st.scheme === "BIO";
        const isApple = st.sent === "Apple/$1B";
        const toks = isApple
          ? ["Apple", "buying", "U.K.", "startup", "for", "$", "1", "billion"]
          : ["He", "paid", "Alice", "Bob", "'s", "share"];
        const tags = isApple
          ? (isBio ? ["B-ORG", "O", "B-GPE", "O", "O", "B-MONEY", "I-MONEY", "I-MONEY"] : ["I-ORG", "O", "I-GPE", "O", "O", "I-MONEY", "I-MONEY", "I-MONEY"])
          : (isBio ? ["O", "O", "B-PER", "B-PER", "O", "O"] : ["O", "O", "I-PER", "I-PER", "O", "O"]);
        let s = "";
        const cw = Math.floor(436 / toks.length);
        toks.forEach(function (tok, i) {
          const x = 12 + i * cw;
          const tg = tags[i];
          const isEnt = tg !== "O";
          const col = tg.startsWith("B-") ? C.cardinal : (isEnt ? C.blue : C.rule);
          s += '<rect x="' + x + '" y="22" width="' + (cw - 4) + '" height="48" fill="' + (isEnt ? C.light : C.white) + '" stroke="' + col + '" stroke-width="' + (isEnt ? 1.6 : 1) + '"/>';
          s += '<text x="' + (x + (cw - 4) / 2) + '" y="42" text-anchor="middle" font-size="10.5" font-weight="700" fill="' + C.ink + '">' + esc(tok) + "</text>";
          s += '<text x="' + (x + (cw - 4) / 2) + '" y="61" text-anchor="middle" font-size="8.5" font-family="Menlo,monospace" fill="' + (isEnt ? col : C.muted) + '">' + esc(tg) + "</text>";
        });
        const ents = isApple
          ? "3 entities: [Apple (ORG)], [U.K. (GPE)], [$1 billion (MONEY)]"
          : (isBio ? "2 entities: [Alice (PER)], [Bob (PER)]" : "1 MERGED entity: [Alice Bob (PER)]");
        s += '<text x="12" y="102" font-size="10.5" font-weight="700" fill="' + (!isApple && !isBio ? C.cardinal : C.teal) + '">Decoded: ' + esc(ents) + "</text>";
        return s + readoutBar(st.scheme + " on " + st.sent + " -> " + (isApple ? "3 entities" : (isBio ? "2 PER entities" : "1 merged PER (boundary lost)")));
      }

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
        const cos = cosine(v1, v2);
        const showKeys = keys.slice(0, 7);
        const cw = Math.floor(372 / showKeys.length);
        let s = '<text x="12" y="20" font-size="10" fill="' + C.muted + '">Document feature rows (' + keys.length + ' active cols)</text>';
        s += '<text x="12" y="64" font-size="10.5" font-weight="700" fill="' + C.ink + '">d1</text>';
        s += '<text x="12" y="92" font-size="10.5" font-weight="700" fill="' + C.cardinal + '">' + esc(st.pair) + "</text>";
        showKeys.forEach(function (k, i) {
          const x = 68 + i * cw;
          const lbl = k.length > 8 ? k.slice(0, 7) + "." : k;
          s += '<text x="' + (x + cw / 2) + '" y="40" text-anchor="middle" font-size="8.5" font-family="Menlo,monospace" fill="' + C.muted + '">' + esc(lbl) + "</text>";
          s += '<rect x="' + (x + 2) + '" y="48" width="' + (cw - 4) + '" height="22" fill="' + ((f1[k] || 0) ? C.light : C.white) + '" stroke="' + C.rule + '"/>';
          s += '<text x="' + (x + cw / 2) + '" y="63" text-anchor="middle" font-size="10.5" fill="' + C.ink + '">' + (f1[k] || 0) + "</text>";
          s += '<rect x="' + (x + 2) + '" y="76" width="' + (cw - 4) + '" height="22" fill="' + ((f2[k] || 0) ? C.light : C.white) + '" stroke="' + C.rule + '"/>';
          s += '<text x="' + (x + cw / 2) + '" y="91" text-anchor="middle" font-size="10.5" fill="' + C.cardinal + '">' + (f2[k] || 0) + "</text>";
        });
        const note = st.pair === "d4" && bi ? " ('man_dog' bigram appears)" : "";
        return s + readoutBar("cos(d1, " + st.pair + ") " + st.ng + " = " + cos.toFixed(2) + note);
      }

      case "tfidf_cmp": {
        const D = Number(st.D);
        const lecThe = 0.20 * Math.log(D / D);
        const lecKite = 0.05 * Math.log(D / 1);
        const skThe = 20 * (Math.log((1 + D) / (1 + D)) + 1);
        const skKite = 5 * (Math.log((1 + D) / 2) + 1);
        const wLecK = (lecKite / 0.26) * 140;
        const wSkT = (skThe / 28) * 140;
        const wSkK = (skKite / 28) * 140;
        return (
          '<text x="12" y="22" font-size="10.5" font-weight="700" fill="' + C.ink + '">Lecture (count/|d| * ln(D/df))</text>' +
          '<text x="236" y="22" font-size="10.5" font-weight="700" fill="' + C.ink + '">scikit-learn (raw count * IDF_sk)</text>' +
          '<text x="12" y="54" font-size="10" fill="' + C.muted + '">the</text>' +
          '<rect x="46" y="42" width="2" height="15" fill="' + C.muted + '"/>' +
          '<text x="54" y="54" font-size="10" fill="' + C.muted + '">' + lecThe.toFixed(3) + "</text>" +
          '<text x="12" y="88" font-size="10" font-weight="700" fill="' + C.teal + '">kite</text>' +
          '<rect x="46" y="76" width="' + wLecK.toFixed(1) + '" height="15" fill="' + C.teal + '"/>' +
          '<text x="' + (52 + wLecK).toFixed(1) + '" y="88" font-size="10" font-weight="700" fill="' + C.teal + '">' + lecKite.toFixed(3) + "</text>" +
          '<text x="236" y="54" font-size="10" fill="' + C.muted + '">the</text>' +
          '<rect x="270" y="42" width="' + wSkT.toFixed(1) + '" height="15" fill="' + C.muted + '"/>' +
          '<text x="' + (276 + wSkT).toFixed(1) + '" y="54" font-size="10" fill="' + C.ink + '">' + skThe.toFixed(2) + "</text>" +
          '<text x="236" y="88" font-size="10" font-weight="700" fill="' + (skKite > skThe ? C.teal : C.cardinal) + '">kite</text>' +
          '<rect x="270" y="76" width="' + wSkK.toFixed(1) + '" height="15" fill="' + (skKite > skThe ? C.teal : C.cardinal) + '"/>' +
          '<text x="' + (276 + wSkK).toFixed(1) + '" y="88" font-size="10" font-weight="700" fill="' + C.ink + '">' + skKite.toFixed(2) + "</text>" +
          readoutBar("D=" + D + " | Lec kite " + lecKite.toFixed(3) + " vs the 0 | sk kite " + skKite.toFixed(2) + " vs 20.00")
        );
      }

      case "svd_spectrum": {
        const k = Number(st.k);
        // Exact squared singular values of 4.4's 5x11 count matrix (sum = 15.0)
        const s2 = [5.0, 4.41421356, 3.0, 1.58578644, 1.0];
        const sig = s2.map(Math.sqrt);
        const total = 15.0;
        let kept = 0;
        let s = '<text x="12" y="20" font-size="10.5" fill="' + C.muted + '">Singular values sigma_i of 4.4\'s 5x11 matrix (top k colored)</text>';
        sig.forEach(function (v, i) {
          const keep = i < k;
          if (keep) kept += s2[i];
          const x = 36 + i * 78;
          const h = (v / 2.4) * 86;
          const y = 118 - h;
          s += '<rect x="' + x + '" y="' + y.toFixed(1) + '" width="44" height="' + h.toFixed(1) + '" fill="' + (keep ? C.cardinal : C.rule) + '"/>';
          s += '<text x="' + (x + 22) + '" y="' + (y - 4).toFixed(1) + '" text-anchor="middle" font-size="10" font-weight="700" fill="' + (keep ? C.ink : C.muted) + '">' + v.toFixed(2) + "</text>";
          s += '<text x="' + (x + 22) + '" y="132" text-anchor="middle" font-size="10" fill="' + C.muted + '">s' + (i + 1) + "</text>";
        });
        const pct = (kept / total) * 100;
        return s + readoutBar("k=" + k + " | Retained Frobenius variance: " + pct.toFixed(1) + "%");
      }

      case "lsa_cos": {
        const k = Number(st.k);
        const table = {
          1: [0.0, 0.0, 0.0, 0.0, 0.0],
          2: [1.0, 1.0, 1.0, 0.0, 0.0],
          3: [0.98, 0.50, -0.33, 0.0, 0.0],
          5: [0.94, 0.0, 0.0, 0.0, 0.0]
        };
        const vals = table[k];
        const labels = ["d1 (ml,data)", "d2 (data,py)", "d3 (py,java)", "d4 (family)", "d5 (kids)"];
        const zeroX = 210;
        let s = '<line x1="' + zeroX + '" y1="16" x2="' + zeroX + '" y2="128" stroke="' + C.ink + '" stroke-width="1"/>';
        vals.forEach(function (v, i) {
          const y = 26 + i * 21;
          const len = Math.abs(v) * 145;
          const bx = v >= 0 ? zeroX : zeroX - len;
          const col = i === 2 && v > 0.5 ? C.teal : (v < 0 ? C.cardinal : C.blue);
          s += '<text x="12" y="' + (y + 11) + '" font-size="10" font-family="Menlo,monospace" fill="' + C.ink + '">' + labels[i] + "</text>";
          if (len > 1) s += '<rect x="' + bx.toFixed(1) + '" y="' + y + '" width="' + len.toFixed(1) + '" height="13" fill="' + col + '"/>';
          s += '<text x="' + (v >= 0 ? zeroX + len + 6 : zeroX + 6).toFixed(1) + '" y="' + (y + 11) + '" font-size="10" font-weight="700" fill="' + C.ink + '">' + v.toFixed(2) + "</text>";
        });
        const note = k === 1 ? "axis 1 = family cluster" : (k === 2 ? "d3 linked via chain" : (k === 5 ? "back to literal matching" : "d3 flips negative"));
        return s + readoutBar("k=" + k + " | cos(q, d3)=" + vals[2].toFixed(2) + " | " + note);
      }

      case "lda_gibbs": {
        const beta = Number(st.beta);
        const pA = (1 + beta) / (1 + 2 * beta);
        const pB = 1 - pA;
        return (
          '<text x="12" y="24" font-size="10.5" fill="' + C.muted + '">Posterior for last "money" (n_A,money=1, n_B,money=0; doc counts tied 2:2)</text>' +
          '<text x="12" y="60" font-size="11" font-weight="700" fill="' + C.teal + '">Topic A</text>' +
          '<rect x="82" y="47" width="' + (pA * 290).toFixed(1) + '" height="18" fill="' + C.teal + '"/>' +
          '<text x="' + (88 + pA * 290).toFixed(1) + '" y="60" font-size="10.5" font-weight="700" fill="' + C.ink + '">' + (pA * 100).toFixed(1) + "%</text>" +
          '<text x="12" y="96" font-size="11" font-weight="700" fill="' + C.muted + '">Topic B</text>' +
          '<rect x="82" y="83" width="' + (pB * 290).toFixed(1) + '" height="18" fill="' + C.rule + '"/>' +
          '<text x="' + (88 + pB * 290).toFixed(1) + '" y="96" font-size="10.5" fill="' + C.muted + '">' + (pB * 100).toFixed(1) + "%</text>" +
          readoutBar("beta=" + beta + " | P(Topic A) = " + (pA * 100).toFixed(1) + "% (alpha cancels out)")
        );
      }

      case "nb_prior": {
        const p = Number(st.prior);
        const ls = Math.log(p) + Math.log(0.05) + Math.log(0.04);
        const lh = Math.log(1 - p) + Math.log(0.01) + Math.log(0.02);
        const post = 1 / (1 + Math.exp(lh - ls));
        const pred = post > 0.5005 ? "SPAM" : (post < 0.4995 ? "HAM" : "TIE");
        return (
          '<text x="12" y="24" font-size="10.5" fill="' + C.muted + '">Log-scores and posterior P(spam | "refund now")</text>' +
          '<text x="12" y="56" font-size="10.5" font-family="Menlo,monospace" fill="' + C.ink + '">log Spam = ' + ls.toFixed(2) + '   |   log Ham = ' + lh.toFixed(2) + "</text>" +
          '<rect x="12" y="76" width="436" height="22" fill="' + C.light + '" stroke="' + C.rule + '"/>' +
          '<rect x="12" y="76" width="' + (post * 436).toFixed(1) + '" height="22" fill="' + (pred === "HAM" ? C.teal : C.cardinal) + '"/>' +
          '<line x1="230" y1="70" x2="230" y2="106" stroke="' + C.ink + '" stroke-dasharray="3,2"/>' +
          '<text x="230" y="120" text-anchor="middle" font-size="9.5" fill="' + C.muted + '">0.50 decision boundary (prior = 1/11 ≈ 0.0909)</text>' +
          readoutBar("P(spam)=" + p + " | P(spam|email)=" + post.toFixed(3) + " -> " + pred)
        );
      }

      case "laplace_alpha": {
        const a = Number(st.alpha);
        const p0 = a / (20 + 100 * a);
        const p5 = (5 + a) / (20 + 100 * a);
        const w0 = Math.max(2, (p0 / 0.25) * 260);
        const w5 = Math.max(2, (p5 / 0.25) * 260);
        return (
          '<text x="12" y="24" font-size="10.5" fill="' + C.muted + '">Effect of alpha on unseen word (N=0) vs frequent word (N=5)</text>' +
          '<text x="12" y="58" font-size="10.5" font-weight="700" fill="' + C.cardinal + '">Unseen (N=0)</text>' +
          '<rect x="118" y="45" width="' + w0.toFixed(1) + '" height="18" fill="' + (a === 0 ? C.cardinal : C.teal) + '"/>' +
          '<text x="' + (124 + w0).toFixed(1) + '" y="58" font-size="10.5" fill="' + C.ink + '">' + p0.toFixed(4) + (a === 0 ? " (veto: ln 0 = -inf)" : "") + "</text>" +
          '<text x="12" y="96" font-size="10.5" font-weight="700" fill="' + C.ink + '">Seen 5x (N=5)</text>' +
          '<rect x="118" y="83" width="' + w5.toFixed(1) + '" height="18" fill="' + C.blue + '"/>' +
          '<text x="' + (124 + w5).toFixed(1) + '" y="96" font-size="10.5" fill="' + C.ink + '">' + p5.toFixed(4) + "</text>" +
          readoutBar("alpha=" + a + " | P(unseen)=" + p0.toFixed(4) + " | P(seen 5x)=" + p5.toFixed(4))
        );
      }

      case "logreg_dup": {
        const dup = !!st.dup;
        const pNb = dup ? 16 / 17 : 0.80;
        const pLr = 0.80;
        const wStr = dup ? "w=1.39, 1.39" : "w_york=2.77";
        const barMax = 175;
        return (
          '<text x="12" y="24" font-size="10.5" fill="' + C.muted + '">Predicted P(positive) when document contains "york"' + (dup ? ' + copy "new"' : "") + "</text>" +
          '<text x="12" y="58" font-size="10.5" font-weight="700" fill="' + C.ink + '">Naive Bayes</text>' +
          '<rect x="104" y="45" width="' + (pNb * barMax).toFixed(1) + '" height="18" fill="' + (dup ? C.cardinal : C.blue) + '"/>' +
          '<text x="' + (110 + pNb * barMax).toFixed(1) + '" y="58" font-size="10" font-weight="700" fill="' + (dup ? C.cardinal : C.ink) + '">' + pNb.toFixed(3) + (dup ? " (double-counted)" : "") + "</text>" +
          '<text x="12" y="96" font-size="10.5" font-weight="700" fill="' + C.ink + '">LogReg</text>' +
          '<rect x="104" y="83" width="' + (pLr * barMax).toFixed(1) + '" height="18" fill="' + C.teal + '"/>' +
          '<text x="' + (110 + pLr * barMax).toFixed(1) + '" y="96" font-size="10" font-weight="700" fill="' + C.teal + '">' + pLr.toFixed(3) + " (" + wStr + ")</text>" +
          readoutBar((dup ? "Duplicate ON" : "Duplicate OFF") + " | NB " + pNb.toFixed(3) + " vs LogReg " + pLr.toFixed(3))
        );
      }

      case "qwk_dist": {
        const d = Number(st.d);
        const rows = {
          1: { acc: 0.80, f1: 0.788, qwk: 0.941, score: 0.864 },
          2: { acc: 0.80, f1: 0.800, qwk: 0.750, score: 0.775 },
          3: { acc: 0.80, f1: 0.788, qwk: 0.471, score: 0.629 },
          4: { acc: 0.80, f1: 0.800, qwk: 0.200, score: 0.500 }
        }[d];
        const items = [
          { lbl: "Accuracy", v: rows.acc, col: C.muted },
          { lbl: "Macro-F1", v: rows.f1, col: C.blue },
          { lbl: "QWK", v: rows.qwk, col: C.cardinal },
          { lbl: "Exam 1 Score", v: rows.score, col: C.teal }
        ];
        let s = "";
        items.forEach(function (it, i) {
          const y = 20 + i * 28;
          s += '<text x="12" y="' + (y + 13) + '" font-size="10.5" font-weight="700" fill="' + C.ink + '">' + it.lbl + "</text>";
          s += '<rect x="116" y="' + y + '" width="' + (it.v * 265).toFixed(1) + '" height="16" fill="' + it.col + '"/>';
          s += '<text x="' + (122 + it.v * 265).toFixed(1) + '" y="' + (y + 13) + '" font-size="10.5" font-weight="700" fill="' + C.ink + '">' + it.v.toFixed(3) + "</text>";
        });
        return s + readoutBar("d=" + d + " | Acc 0.80 | F1 " + rows.f1.toFixed(2) + " | QWK " + rows.qwk.toFixed(3) + " | Score " + rows.score.toFixed(3));
      }

      case "shap_not": {
        const present = st.has_not === "present";
        const phi0 = 0.20;
        const phiNot = -1.8 * ((present ? 1 : 0) - 0.14);
        const phiApp = 0.9 * (1 - 0.20);
        const fx = phi0 + phiNot + phiApp;
        const prob = sigmoid(fx);
        const zx = 225;
        const bars = [
          { lbl: "Base phi_0", v: phi0, col: C.muted },
          { lbl: "phi('not')", v: phiNot, col: phiNot < 0 ? C.cardinal : C.teal },
          { lbl: "phi('approved')", v: phiApp, col: C.teal },
          { lbl: "Total f(x)", v: fx, col: fx < 0 ? C.cardinal : C.blue }
        ];
        let s = '<line x1="' + zx + '" y1="16" x2="' + zx + '" y2="128" stroke="' + C.ink + '"/>';
        bars.forEach(function (b, i) {
          const y = 22 + i * 26;
          const len = Math.abs(b.v) * 85;
          const bx = b.v >= 0 ? zx : zx - len;
          s += '<text x="12" y="' + (y + 12) + '" font-size="10" font-weight="700" fill="' + C.ink + '">' + b.lbl + "</text>";
          s += '<rect x="' + bx.toFixed(1) + '" y="' + y + '" width="' + len.toFixed(1) + '" height="15" fill="' + b.col + '"/>';
          s += '<text x="' + (b.v >= 0 ? zx + len + 5 : bx - 42).toFixed(1) + '" y="' + (y + 12) + '" font-size="10" fill="' + C.ink + '">' + (b.v >= 0 ? "+" : "") + b.v.toFixed(2) + "</text>";
        });
        return s + readoutBar("'not' " + st.has_not + " | f(x)=" + fx.toFixed(2) + " | P(pos)=" + prob.toFixed(3) + (prob > 0.5 ? " (flipped POS)" : " (NEG)"));
      }

      case "xor_relu": {
        const useRelu = !!st.relu;
        const act = function (z) { return useRelu ? Math.max(0, z) : z; };
        const pts = [[0, 0, 0], [0, 1, 1], [1, 0, 1], [1, 1, 0]];
        let s =
          '<text x="12" y="20" font-size="10" font-weight="700" fill="' + C.muted + '">(x1, x2)</text>' +
          '<text x="108" y="20" font-size="10" font-weight="700" fill="' + C.muted + '">h1</text>' +
          '<text x="176" y="20" font-size="10" font-weight="700" fill="' + C.muted + '">h2</text>' +
          '<text x="244" y="20" font-size="10" font-weight="700" fill="' + C.ink + '">y = h1 - 2*h2</text>' +
          '<text x="360" y="20" font-size="10" font-weight="700" fill="' + C.muted + '">Target XOR</text>' +
          '<line x1="10" y1="26" x2="450" y2="26" stroke="' + C.ink + '"/>';
        let ok = true;
        pts.forEach(function (p, i) {
          const h1 = act(p[0] + p[1]);
          const h2 = act(p[0] + p[1] - 1);
          const yOut = h1 - 2 * h2;
          const match = yOut === p[2];
          if (!match) ok = false;
          const y = 48 + i * 22;
          s += '<text x="12" y="' + y + '" font-size="11" font-family="Menlo,monospace" fill="' + C.ink + '">(' + p[0] + ", " + p[1] + ")</text>";
          s += '<text x="108" y="' + y + '" font-size="11" font-family="Menlo,monospace" fill="' + C.muted + '">' + h1 + "</text>";
          s += '<text x="176" y="' + y + '" font-size="11" font-family="Menlo,monospace" fill="' + C.muted + '">' + h2 + "</text>";
          s += '<text x="244" y="' + y + '" font-size="11" font-weight="700" font-family="Menlo,monospace" fill="' + (match ? C.teal : C.cardinal) + '">' + yOut + "</text>";
          s += '<text x="360" y="' + y + '" font-size="11" font-family="Menlo,monospace" fill="' + (match ? C.teal : C.cardinal) + '">' + p[2] + (match ? " ok" : " WRONG") + "</text>";
        });
        return s + readoutBar((useRelu ? "ReLU ON: [0,1,1,0] -> XOR solved" : "ReLU OFF: linear collapse [2,1,1,0] -> fails at (0,0)"));
      }

      case "backprop_chain": {
        const L = Number(st.L);
        const isSig = st.act === "sigmoid";
        const factor = isSig ? 0.25 : 1.0;
        const ratio = Math.pow(factor, L - 1);
        const ratioStr = ratio < 0.001 ? ratio.toExponential(1) : (ratio < 0.01 ? ratio.toFixed(4) : (ratio === 1 ? "1.0" : ratio.toFixed(4).replace(/0+$/, "")));
        let s = '<text x="12" y="22" font-size="10.5" fill="' + C.muted + '">Sensitivity flowing back from layer ' + L + ' to layer 1</text>';
        const nShow = Math.min(L, 10);
        const bw = Math.min(34, Math.floor(410 / nShow) - 6);
        for (let idx = 0; idx < nShow; idx++) {
          const stepsBack = (nShow - 1) - idx;
          const val = Math.pow(factor, stepsBack);
          const h = Math.max(3, val * 84);
          const x = 18 + idx * (bw + 8);
          s += '<rect x="' + x + '" y="' + (116 - h).toFixed(1) + '" width="' + bw + '" height="' + h.toFixed(1) + '" fill="' + (isSig ? C.cardinal : C.teal) + '"/>';
          s += '<text x="' + (x + bw / 2) + '" y="130" text-anchor="middle" font-size="9" fill="' + C.muted + '">L' + (idx + 1) + "</text>";
        }
        return s + readoutBar("L=" + L + " (" + st.act + ") | |s^1|/|s^" + L + "| = " + ratioStr);
      }

      case "grad_accum": {
        const grads = [0.45, -0.30, 0.20];
        const b = Number(st.batch);
        const zero = !!st.zero;
        const trueG = grads[b - 1];
        let buf = 0;
        if (zero) buf = trueG;
        else { for (let i = 0; i < b; i++) buf += grads[i]; }
        const wrongSign = (trueG * buf) < 0;
        const zx = 225;
        const wT = Math.abs(trueG) * 240;
        const wB = Math.abs(buf) * 240;
        return (
          '<line x1="' + zx + '" y1="22" x2="' + zx + '" y2="114" stroke="' + C.ink + '"/>' +
          '<text x="12" y="52" font-size="10.5" font-weight="700" fill="' + C.ink + '">True grad</text>' +
          '<rect x="' + (trueG >= 0 ? zx : zx - wT).toFixed(1) + '" y="39" width="' + wT.toFixed(1) + '" height="18" fill="' + C.teal + '"/>' +
          '<text x="' + (trueG >= 0 ? zx + wT + 6 : zx - wT - 44).toFixed(1) + '" y="52" font-size="10.5" fill="' + C.ink + '">' + (trueG >= 0 ? "+" : "") + trueG.toFixed(2) + "</text>" +
          '<text x="12" y="92" font-size="10.5" font-weight="700" fill="' + (wrongSign ? C.cardinal : C.ink) + '">param.grad</text>' +
          '<rect x="' + (buf >= 0 ? zx : zx - wB).toFixed(1) + '" y="79" width="' + wB.toFixed(1) + '" height="18" fill="' + (zero ? C.teal : (wrongSign ? C.cardinal : C.amber)) + '"/>' +
          '<text x="' + (buf >= 0 ? zx + wB + 6 : zx - wB - 44).toFixed(1) + '" y="92" font-size="10.5" font-weight="700" fill="' + (wrongSign ? C.cardinal : C.ink) + '">' + (buf >= 0 ? "+" : "") + buf.toFixed(2) + "</text>" +
          readoutBar("Batch " + b + " | true " + (trueG >= 0 ? "+" : "") + trueG.toFixed(2) + " | buf " + (buf >= 0 ? "+" : "") + buf.toFixed(2) + " | " + (zero ? "exact step" : (wrongSign ? "WRONG direction" : "inflated step")))
        );
      }

      case "ce_double": {
        const z0 = Number(st.z0);
        const p1 = softmax([z0, 0]);
        const ceOk = -Math.log(Math.max(1e-15, p1[0]));
        const p2 = softmax(p1);
        const ceBad = -Math.log(Math.max(1e-15, p2[0]));
        const maxL = 0.55;
        const wOk = Math.max(2, (ceOk / maxL) * 260);
        const wBad = Math.max(2, (ceBad / maxL) * 260);
        const floorX = 128 + (0.31326 / maxL) * 260;
        return (
          '<line x1="' + floorX.toFixed(1) + '" y1="22" x2="' + floorX.toFixed(1) + '" y2="118" stroke="' + C.cardinal + '" stroke-dasharray="3,2"/>' +
          '<text x="' + (floorX + 4).toFixed(1) + '" y="32" font-size="9.5" fill="' + C.cardinal + '">floor 0.313</text>' +
          '<text x="12" y="58" font-size="10.5" font-weight="700" fill="' + C.teal + '">Raw logits CE</text>' +
          '<rect x="128" y="45" width="' + wOk.toFixed(1) + '" height="18" fill="' + C.teal + '"/>' +
          '<text x="' + (134 + wOk).toFixed(1) + '" y="58" font-size="10.5" fill="' + C.ink + '">' + ceOk.toFixed(3) + "</text>" +
          '<text x="12" y="96" font-size="10.5" font-weight="700" fill="' + C.cardinal + '">Double softmax</text>' +
          '<rect x="128" y="83" width="' + wBad.toFixed(1) + '" height="18" fill="' + C.cardinal + '"/>' +
          '<text x="' + (134 + wBad).toFixed(1) + '" y="96" font-size="10.5" font-weight="700" fill="' + C.cardinal + '">' + ceBad.toFixed(3) + "</text>" +
          readoutBar("z=[" + z0 + ", 0] | Correct CE " + ceOk.toFixed(3) + " | Double-softmax " + ceBad.toFixed(3))
        );
      }

      case "emb_bag": {
        const flat = [14, 8, 92, 5, 41, 7, 19, 3, 88];
        const offs = [0, 3, 5, 9];
        const b = Number(st.b);
        const lo = offs[b], hi = offs[b + 1];
        let s = '<text x="12" y="20" font-size="10" fill="' + C.muted + '">flat_ids (9 contiguous slots, 0 pad) vs padded 3x4 = 12 slots (3 filler)</text>';
        flat.forEach(function (id, idx) {
          const x = 14 + idx * 48;
          const active = idx >= lo && idx < hi;
          s += '<rect x="' + x + '" y="36" width="44" height="32" fill="' + (active ? C.light : C.white) + '" stroke="' + (active ? C.cardinal : C.rule) + '" stroke-width="' + (active ? 2 : 1) + '"/>';
          s += '<text x="' + (x + 22) + '" y="56" text-anchor="middle" font-size="11" font-weight="' + (active ? "700" : "400") + '" font-family="Menlo,monospace" fill="' + (active ? C.cardinal : C.ink) + '">' + id + "</text>";
          s += '<text x="' + (x + 22) + '" y="82" text-anchor="middle" font-size="8.5" fill="' + C.muted + '">[' + idx + "]</text>";
        });
        s += '<text x="12" y="110" font-size="10.5" fill="' + C.ink + '">Doc ' + b + ' (0-indexed) averages flat_ids[' + lo + ':' + hi + '] -> mean vector in R^64</text>';
        return s + readoutBar("b=" + b + " | slice flat_ids[" + lo + ":" + hi + "] (len " + (hi - lo) + ") | padded: 12 slots (3 filler)");
      }

      case "w2v_sgns": {
        const toks = ["The", "cat", "sat", "on", "the", "mat"];
        const pos = Number(st.pos);
        const pairs = [];
        let s = "";
        toks.forEach(function (w, i) {
          const x = 16 + i * 72;
          const isC = i === pos;
          const inWin = i !== pos && Math.abs(i - pos) <= 2;
          if (inWin) pairs.push("(" + toks[pos] + "," + w + ")");
          s += '<rect x="' + x + '" y="22" width="64" height="30" fill="' + (isC ? C.cardinal : (inWin ? C.light : C.white)) + '" stroke="' + (isC ? C.cardinal : (inWin ? C.teal : C.rule)) + '" stroke-width="' + (isC || inWin ? 1.8 : 1) + '"/>';
          s += '<text x="' + (x + 32) + '" y="41" text-anchor="middle" font-size="11" font-weight="700" fill="' + (isC ? C.white : C.ink) + '">' + w + "</text>";
        });
        s += '<text x="12" y="82" font-size="10" font-family="Menlo,monospace" fill="' + C.ink + '">Pairs (' + pairs.length + '): ' + esc(pairs.join("  ")) + "</text>";
        s += '<text x="12" y="108" font-size="10.5" fill="' + C.teal + '">Cost/pair: 50,000 full softmax dot products vs 6 with SGNS (1 pos + 5 neg)</text>';
        return s + readoutBar("center='" + toks[pos] + "' (idx " + pos + ") | " + pairs.length + " pairs | 50,000 vs 6 dot products");
      }

      case "elman_impulse": {
        const lw = Number(st.lw);
        const vals = [];
        for (let t = 1; t <= 10; t++) vals.push(Math.pow(lw, t - 1));
        const maxV = Math.max.apply(null, vals);
        let s = '<text x="12" y="20" font-size="10.5" fill="' + C.muted + '">State a(t) = LW^(t-1) after impulse at t=1 (scaled to peak)</text>';
        vals.forEach(function (v, i) {
          const x = 18 + i * 42;
          const h = Math.max(2, (v / maxV) * 84);
          const col = lw > 1 ? C.cardinal : (lw === 1 ? C.teal : C.blue);
          s += '<rect x="' + x + '" y="' + (116 - h).toFixed(1) + '" width="28" height="' + h.toFixed(1) + '" fill="' + col + '"/>';
          s += '<text x="' + (x + 14) + '" y="130" text-anchor="middle" font-size="9" fill="' + C.muted + '">t' + (i + 1) + "</text>";
        });
        const a10 = vals[9];
        const a10Str = a10 < 0.01 ? a10.toFixed(5) : (a10 > 10 ? a10.toFixed(1) : a10.toFixed(3));
        return s + readoutBar("LW=" + lw + " | a(10) = " + a10Str + (lw > 1 ? " (exploding)" : (lw < 1 ? " (fading)" : " (constant)")));
      }

      case "lstm_forget": {
        const bf = Number(st.bf);
        const f = sigmoid(bf);
        const f9 = Math.pow(f, 9);
        const refX = 112 + 0.00195 * 270;
        return (
          '<text x="12" y="24" font-size="10.5" fill="' + C.muted + '">LSTM cell retention vs Elman LW=0.5 reference (0.002)</text>' +
          '<text x="12" y="58" font-size="10.5" font-weight="700" fill="' + C.ink + '">Gate f_t</text>' +
          '<rect x="112" y="45" width="' + (f * 270).toFixed(1) + '" height="18" fill="' + C.blue + '"/>' +
          '<text x="' + (118 + f * 270).toFixed(1) + '" y="58" font-size="10.5" fill="' + C.ink + '">' + f.toFixed(3) + "</text>" +
          '<text x="12" y="96" font-size="10.5" font-weight="700" fill="' + C.ink + '">9-step f^9</text>' +
          '<rect x="112" y="83" width="' + Math.max(2, f9 * 270).toFixed(1) + '" height="18" fill="' + (f9 > 0.1 ? C.teal : C.cardinal) + '"/>' +
          '<line x1="' + refX.toFixed(1) + '" y1="78" x2="' + refX.toFixed(1) + '" y2="112" stroke="' + C.cardinal + '" stroke-width="1.5"/>' +
          '<text x="' + (118 + f9 * 270).toFixed(1) + '" y="96" font-size="10.5" font-weight="700" fill="' + C.ink + '">' + f9.toFixed(3) + "</text>" +
          readoutBar("b_f=" + bf + " | f_t=" + f.toFixed(3) + " | f^9=" + f9.toFixed(3) + " (Elman ref: 0.002)")
        );
      }

      case "gru_blend": {
        const z = Number(st.z);
        const ht = z * 0.20 + (1 - z) * 0.84;
        const surv9 = Math.pow(1 - z, 9);
        return (
          '<text x="12" y="24" font-size="10.5" fill="' + C.muted + '">Blend: h_t = z * 0.20 + (1 - z) * 0.84</text>' +
          '<text x="12" y="58" font-size="10.5" font-weight="700" fill="' + C.ink + '">State h_t</text>' +
          '<rect x="112" y="45" width="' + (ht * 270).toFixed(1) + '" height="18" fill="' + C.blue + '"/>' +
          '<text x="' + (118 + ht * 270).toFixed(1) + '" y="58" font-size="10.5" font-weight="700" fill="' + C.ink + '">' + ht.toFixed(3) + "</text>" +
          '<text x="12" y="96" font-size="10.5" font-weight="700" fill="' + C.ink + '">(1 - z)^9</text>' +
          '<rect x="112" y="83" width="' + Math.max(2, surv9 * 270).toFixed(1) + '" height="18" fill="' + C.teal + '"/>' +
          '<text x="' + (118 + surv9 * 270).toFixed(1) + '" y="96" font-size="10.5" fill="' + C.ink + '">' + surv9.toFixed(3) + " left after 9 steps</text>" +
          readoutBar("z=" + z + " | h_t=" + ht.toFixed(3) + " | 9-step old memory (1-z)^9=" + surv9.toFixed(3))
        );
      }

      case "pack_seq": {
        const l3 = Number(st.len3);
        const lens = [3, 2, l3];
        const bs = [0, 0, 0];
        lens.forEach(function (L) { for (let t = 0; t < L; t++) bs[t]++; });
        const real = lens[0] + lens[1] + lens[2];
        let s = '<text x="12" y="20" font-size="10" fill="' + C.muted + '">Padded 3x3 grid (shaded = real token, blank = &lt;pad&gt;)</text>';
        lens.forEach(function (L, r) {
          const y = 32 + r * 28;
          s += '<text x="12" y="' + (y + 16) + '" font-size="10" font-weight="700" fill="' + C.ink + '">Sent ' + (r + 1) + "</text>";
          for (let t = 0; t < 3; t++) {
            const isReal = t < L;
            const x = 68 + t * 56;
            s += '<rect x="' + x + '" y="' + y + '" width="50" height="22" fill="' + (isReal ? C.light : C.white) + '" stroke="' + (isReal ? C.teal : C.cardinal) + '" stroke-dasharray="' + (isReal ? "none" : "3,2") + '"/>';
            s += '<text x="' + (x + 25) + '" y="' + (y + 15) + '" text-anchor="middle" font-size="9.5" fill="' + (isReal ? C.ink : C.cardinal) + '">' + (isReal ? "w" + (t + 1) : "PAD") + "</text>";
          }
        });
        s += '<text x="256" y="54" font-size="10.5" font-weight="700" fill="' + C.teal + '">Packed: read Sent 3 at step ' + l3 + "</text>";
        s += '<text x="256" y="78" font-size="10.5" fill="' + (l3 < 3 ? C.cardinal : C.muted) + '">Unpacked: read Sent 3 at step 3</text>';
        s += '<text x="256" y="102" font-size="10" font-family="Menlo,monospace" fill="' + C.ink + '">batch_sizes=[' + bs.join(", ") + "]</text>";
        return s + readoutBar(real + "/9 real slots | batch_sizes=[" + bs.join(",") + "] | Sent 3: step " + l3 + " vs 3");
      }

      case "grad_clip": {
        const byNorm = st.method === "by norm";
        const gx = 3.6, gy = 4.8;
        const cx = byNorm ? 1.2 : 2.0;
        const cy = byNorm ? 1.6 : 2.0;
        const angG = Math.atan2(gy, gx) * 180 / Math.PI;
        const angC = Math.atan2(cy, cx) * 180 / Math.PI;
        const diff = Math.abs(angG - angC);
        const ox = 72, oy = 122, sc = 20;
        return (
          '<line x1="' + ox + '" y1="18" x2="' + ox + '" y2="' + oy + '" stroke="' + C.rule + '"/>' +
          '<line x1="' + ox + '" y1="' + oy + '" x2="210" y2="' + oy + '" stroke="' + C.rule + '"/>' +
          '<circle cx="' + ox + '" cy="' + oy + '" r="' + (2 * sc) + '" fill="none" stroke="' + C.teal + '" stroke-dasharray="3,2"/>' +
          '<rect x="' + ox + '" y="' + (oy - 2 * sc) + '" width="' + (2 * sc) + '" height="' + (2 * sc) + '" fill="none" stroke="' + C.amber + '" stroke-dasharray="2,2"/>' +
          '<line x1="' + ox + '" y1="' + oy + '" x2="' + (ox + gx * sc).toFixed(1) + '" y2="' + (oy - gy * sc).toFixed(1) + '" stroke="' + C.muted + '" stroke-width="1.5"/>' +
          '<circle cx="' + (ox + gx * sc).toFixed(1) + '" cy="' + (oy - gy * sc).toFixed(1) + '" r="3.5" fill="' + C.muted + '"/>' +
          '<line x1="' + ox + '" y1="' + oy + '" x2="' + (ox + cx * sc).toFixed(1) + '" y2="' + (oy - cy * sc).toFixed(1) + '" stroke="' + (byNorm ? C.teal : C.cardinal) + '" stroke-width="3"/>' +
          '<circle cx="' + (ox + cx * sc).toFixed(1) + '" cy="' + (oy - cy * sc).toFixed(1) + '" r="4" fill="' + (byNorm ? C.teal : C.cardinal) + '"/>' +
          '<text x="236" y="46" font-size="10.5" fill="' + C.muted + '">Original g = (3.6, 4.8), angle ' + angG.toFixed(1) + ' deg</text>' +
          '<text x="236" y="72" font-size="11" font-weight="700" fill="' + (byNorm ? C.teal : C.cardinal) + '">Clipped = (' + cx.toFixed(1) + ', ' + cy.toFixed(1) + '), angle ' + angC.toFixed(1) + ' deg</text>' +
          '<text x="236" y="98" font-size="10.5" fill="' + C.ink + '">Rotation: ' + diff.toFixed(1) + ' deg</text>' +
          readoutBar(st.method + " -> (" + cx.toFixed(1) + ", " + cy.toFixed(1) + ") | direction shift: " + diff.toFixed(1) + " deg")
        );
      }

      case "teacher_forcing": {
        const tf = !!st.tf;
        const ins = tf ? ["<s>", "le", "chat"] : ["<s>", "le", "chien"];
        const preds = ["le", "chien (err)", tf ? "noir" : "noir?"];
        let s = '<text x="12" y="20" font-size="10.5" fill="' + C.muted + '">Decoder inputs when step 2 wrongly predicts "chien" instead of "chat"</text>';
        ins.forEach(function (tok, i) {
          const x = 18 + i * 146;
          const bad = !tf && i === 2;
          s += '<rect x="' + x + '" y="36" width="124" height="58" fill="' + (bad ? C.light : C.white) + '" stroke="' + (bad ? C.cardinal : C.ink) + '" stroke-width="' + (bad ? 2 : 1.2) + '"/>';
          s += '<text x="' + (x + 62) + '" y="54" text-anchor="middle" font-size="9.5" fill="' + C.muted + '">Step ' + (i + 1) + ' input</text>';
          s += '<text x="' + (x + 62) + '" y="76" text-anchor="middle" font-size="12" font-weight="700" font-family="Menlo,monospace" fill="' + (bad ? C.cardinal : C.teal) + '">' + esc(tok) + "</text>";
          s += '<text x="' + (x + 62) + '" y="112" text-anchor="middle" font-size="9.5" fill="' + (i === 1 ? C.cardinal : C.muted) + '">out: ' + esc(preds[i]) + "</text>";
        });
        return s + readoutBar((tf ? "TF ON" : "TF OFF") + " | fed inputs: " + ins.join(", "));
      }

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
        let s = "";
        src.forEach(function (w, c) {
          s += '<text x="' + (152 + c * 92) + '" y="22" text-anchor="middle" font-size="10.5" font-weight="700" fill="' + C.ink + '">' + w + "</text>";
        });
        tgt.forEach(function (tw, r) {
          const active = r === step - 1;
          const y = 32 + r * 30;
          s += '<text x="12" y="' + (y + 18) + '" font-size="10.5" font-weight="' + (active ? "700" : "400") + '" fill="' + (active ? C.cardinal : C.muted) + '">' + (r + 1) + ". " + tw + "</text>";
          mat[r].forEach(function (v, c) {
            const x = 112 + c * 92;
            const isPeak = active && c === peakIdx;
            s += '<rect x="' + x + '" y="' + y + '" width="80" height="24" fill="' + (isPeak ? C.cardinal : (active ? C.light : C.white)) + '" stroke="' + (active ? C.ink : C.rule) + '" stroke-width="' + (active ? 1.5 : 0.8) + '"/>';
            s += '<text x="' + (x + 40) + '" y="' + (y + 16) + '" text-anchor="middle" font-size="10.5" font-weight="' + (isPeak ? "700" : "400") + '" fill="' + (isPeak ? C.white : C.ink) + '">' + v.toFixed(2) + "</text>";
          });
        });
        return s + readoutBar("Step " + step + " (" + tgt[step - 1] + ") reads " + src[peakIdx] + " (alpha=" + row[peakIdx].toFixed(2) + ")");
      }

      case "scaled_dot": {
        const dk = Number(st.dk);
        const emp = {
          4: { u: 0.53, s: 0.36 },
          16: { u: 0.74, s: 0.35 },
          64: { u: 0.87, s: 0.35 },
          256: { u: 0.94, s: 0.35 }
        }[dk];
        return (
          '<text x="12" y="24" font-size="10.5" fill="' + C.muted + '">Mean largest softmax weight across 8 keys (5,000 draws; 1.0 = one-hot)</text>' +
          '<text x="12" y="58" font-size="10.5" font-weight="700" fill="' + C.cardinal + '">Unscaled</text>' +
          '<rect x="96" y="45" width="' + (emp.u * 290).toFixed(1) + '" height="18" fill="' + C.cardinal + '"/>' +
          '<text x="' + (102 + emp.u * 290).toFixed(1) + '" y="58" font-size="10.5" font-weight="700" fill="' + C.cardinal + '">' + emp.u.toFixed(2) + "</text>" +
          '<text x="12" y="96" font-size="10.5" font-weight="700" fill="' + C.teal + '">Scaled /sqrt</text>' +
          '<rect x="96" y="83" width="' + (emp.s * 290).toFixed(1) + '" height="18" fill="' + C.teal + '"/>' +
          '<text x="' + (102 + emp.s * 290).toFixed(1) + '" y="96" font-size="10.5" font-weight="700" fill="' + C.teal + '">' + emp.s.toFixed(2) + "</text>" +
          readoutBar("d_k=" + dk + " | max weight: unscaled " + emp.u.toFixed(2) + " vs scaled " + emp.s.toFixed(2))
        );
      }

      case "self_attn_pe": {
        // Real 8D seeded embeddings (seed 1197) + exact sinusoidal PE + single-head self-attention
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
        let s = '<text x="12" y="20" font-size="10" fill="' + C.muted + '">Output vector of "dog" in "dog bites man" (blue) vs "man bites dog" (cardinal)</text>';
        for (let j = 0; j < 8; j++) {
          const x = 18 + j * 53;
          const h1 = Math.abs(dog1[j]) * 38;
          const h2 = Math.abs(dog2[j]) * 38;
          const mid = 76;
          s += '<rect x="' + x + '" y="' + (dog1[j] >= 0 ? mid - h1 : mid).toFixed(1) + '" width="18" height="' + Math.max(2, h1).toFixed(1) + '" fill="' + C.blue + '"/>';
          s += '<rect x="' + (x + 20) + '" y="' + (dog2[j] >= 0 ? mid - h2 : mid).toFixed(1) + '" width="18" height="' + Math.max(2, h2).toFixed(1) + '" fill="' + C.cardinal + '"/>';
          s += '<text x="' + (x + 19) + '" y="126" text-anchor="middle" font-size="8.5" fill="' + C.muted + '">d' + j + "</text>";
        }
        s += '<line x1="12" y1="76" x2="448" y2="76" stroke="' + C.ink + '" stroke-width="0.8"/>';
        return s + readoutBar("PE " + (usePe ? "ON" : "OFF") + " | max |dog_1 - dog_2| = " + maxDiff.toFixed(3) + (usePe ? " (order-aware)" : " (identical!)"));
      }

      case "bert_electra": {
        const toks = ["The", "chef", "boiled", "fresh", "pasta", "in", "salted", "water", "while", "heating", "garlic", "olive", "oil", "and", "basil", "for", "a", "quick", "warm", "sauce"];
        const corruptIdx = { 2: "baked", 10: "sugar", 18: "cold" };
        const isElectra = st.mode === "ELECTRA";
        let s = '<text x="12" y="18" font-size="10" fill="' + C.muted + '">Red = corrupted position (3/20); teal underline = produces training loss</text>';
        toks.forEach(function (tok, i) {
          const row = Math.floor(i / 10), col = i % 10;
          const x = 10 + col * 44, y = 28 + row * 46;
          const bad = !!corruptIdx[i];
          const shown = bad ? (isElectra ? corruptIdx[i] : "[MSK]") : tok;
          const hasLoss = isElectra || bad;
          s += '<rect x="' + x + '" y="' + y + '" width="41" height="26" fill="' + (bad ? C.light : C.white) + '" stroke="' + (bad ? C.cardinal : C.rule) + '" stroke-width="' + (bad ? 1.6 : 0.8) + '"/>';
          s += '<text x="' + (x + 20.5) + '" y="' + (y + 16) + '" text-anchor="middle" font-size="8.5" font-family="Menlo,monospace" fill="' + (bad ? C.cardinal : C.ink) + '">' + esc(shown) + "</text>";
          if (hasLoss) s += '<line x1="' + x + '" y1="' + (y + 31) + '" x2="' + (x + 41) + '" y2="' + (y + 31) + '" stroke="' + C.teal + '" stroke-width="2.5"/>';
        });
        return s + readoutBar(st.mode + " | 3 corrupted | Loss computed on " + (isElectra ? "20 / 20" : "3 / 20") + " positions");
      }

      case "cls_pad_mask": {
        const masked = !!st.mask;
        const scores = [2.0, 1.0, 0.5, 0.8, 0.8, 0.8, 0.8, 0.8].map(function (v, i) {
          return masked && i >= 3 ? -Infinity : v;
        });
        const w = softmax(scores);
        const padShare = w.slice(3).reduce(function (a, b) { return a + b; }, 0);
        const lbls = ["[CLS]", "bank", "loan", "PAD", "PAD", "PAD", "PAD", "PAD"];
        let s = '<text x="12" y="20" font-size="10.5" fill="' + C.muted + '">[CLS] attention distribution across 3 real tokens + 5 [PAD] tokens</text>';
        w.forEach(function (v, i) {
          const x = 18 + i * 54;
          const h = Math.max(1, v * 86);
          const isPad = i >= 3;
          s += '<rect x="' + x + '" y="' + (116 - h).toFixed(1) + '" width="38" height="' + h.toFixed(1) + '" fill="' + (isPad ? C.cardinal : C.teal) + '"/>';
          s += '<text x="' + (x + 19) + '" y="' + (112 - h).toFixed(1) + '" text-anchor="middle" font-size="8.5" fill="' + C.ink + '">' + (v * 100).toFixed(0) + "%</text>";
          s += '<text x="' + (x + 19) + '" y="130" text-anchor="middle" font-size="8.5" fill="' + (isPad ? C.cardinal : C.muted) + '">' + lbls[i] + "</text>";
        });
        return s + readoutBar("attention_mask " + (masked ? "PASSED" : "OMITTED") + " | Attention wasted on [PAD]: " + (padShare * 100).toFixed(1) + "%");
      }

      case "gpt_temp": {
        const tau = Number(st.tau);
        const words = ["news", "data", "code", "cat"];
        const logits = [3.0, 1.9, 1.1, 0.2];
        const probs = softmax(logits.map(function (z) { return z / tau; }));
        let s = "";
        words.forEach(function (w, i) {
          const y = 20 + i * 28;
          const bw = Math.max(2, probs[i] * 270);
          s += '<text x="12" y="' + (y + 13) + '" font-size="10.5" font-weight="700" font-family="Menlo,monospace" fill="' + C.ink + '">' + w + " (" + logits[i].toFixed(1) + ")</text>";
          s += '<rect x="108" y="' + y + '" width="' + bw.toFixed(1) + '" height="16" fill="' + (i === 0 ? C.cardinal : C.blue) + '"/>';
          s += '<text x="' + (114 + bw).toFixed(1) + '" y="' + (y + 13) + '" font-size="10.5" font-weight="700" fill="' + C.ink + '">' + (probs[i] * 100).toFixed(1) + "%</text>";
        });
        return s + readoutBar("tau=" + tau + " | [" + probs.map(function (p) { return (p * 100).toFixed(1) + "%"; }).join(", ") + "]");
      }

      case "lora_budget": {
        const r = Number(st.r);
        const full = 4096 * 4096;
        const lora = r * (4096 + 4096);
        const pct = (lora / full) * 100;
        const wLora = Math.max(4, (pct / 3.5) * 240);
        return (
          '<text x="12" y="24" font-size="10.5" fill="' + C.muted + '">Trainable weights for one 4096 x 4096 projection matrix</text>' +
          '<text x="12" y="58" font-size="10.5" font-weight="700" fill="' + C.muted + '">Full W_0</text>' +
          '<rect x="96" y="45" width="240" height="18" fill="' + C.rule + '"/>' +
          '<text x="342" y="58" font-size="10" fill="' + C.muted + '">16,777,216 (100%)</text>' +
          '<text x="12" y="96" font-size="10.5" font-weight="700" fill="' + C.teal + '">LoRA B, A</text>' +
          '<rect x="96" y="83" width="' + wLora.toFixed(1) + '" height="18" fill="' + C.teal + '"/>' +
          '<text x="' + (102 + wLora).toFixed(1) + '" y="96" font-size="10.5" font-weight="700" fill="' + C.teal + '">' + lora.toLocaleString() + " (" + pct.toFixed(2) + "%)</text>" +
          readoutBar("r=" + r + " | " + lora.toLocaleString() + " trainable weights (" + pct.toFixed(2) + "% of W_0)")
        );
      }

      case "rag_topk": {
        const k = Number(st.k);
        const chunks = [
          { id: "c1", txt: "Feline lifespan 12-18 yrs", cos: 0.71, on: true },
          { id: "c2", txt: "Indoor cats outlive outdoor", cos: 0.55, on: true },
          { id: "c3", txt: "Cats sleep 12-16 hrs", cos: 0.48, on: false },
          { id: "c4", txt: "Dog lifespan by breed", cos: 0.39, on: false },
          { id: "c5", txt: "Feline vaccine schedule", cos: 0.33, on: false },
          { id: "c6", txt: "The cat sat on the mat", cos: 0.30, on: false }
        ];
        let off = 0;
        let s = "";
        chunks.forEach(function (c, i) {
          const sel = i < k;
          if (sel && !c.on) off++;
          const y = 16 + i * 19;
          const l2 = 2 - 2 * c.cos;
          const col = !sel ? C.muted : (c.on ? C.teal : C.cardinal);
          s += '<rect x="10" y="' + (y - 10) + '" width="440" height="16" fill="' + (sel ? C.light : C.white) + '"/>';
          s += '<text x="14" y="' + (y + 2) + '" font-size="9.5" font-weight="' + (sel ? "700" : "400") + '" fill="' + col + '">' + c.id + ": " + esc(c.txt) + "</text>";
          s += '<text x="278" y="' + (y + 2) + '" font-size="9.5" font-family="Menlo,monospace" fill="' + col + '">cos=' + c.cos.toFixed(2) + " L2^2=" + l2.toFixed(2) + (sel ? (c.on ? " [on]" : " [off]") : "") + "</text>";
        });
        return s + readoutBar("k=" + k + " | ~" + (k * 140) + " prompt tokens | " + off + " off-topic chunk(s)");
      }

      case "kg_hops": {
        const hops = Number(st.hops);
        const nodes = [
          { id: "Alice", x: 46, y: 66, d: 0, cd: 0.2 },
          { id: "Acme", x: 144, y: 66, d: 1, cd: 0.6 },
          { id: "ChipCo", x: 242, y: 28, d: 2, cd: 0.2 },
          { id: "SupplyCo", x: 242, y: 102, d: 2, cd: 0.4 },
          { id: "Beta", x: 344, y: 102, d: 3, cd: 0.4 },
          { id: "Bob", x: 422, y: 102, d: 4, cd: 0.2 }
        ];
        const edges = [
          [0, 1, "founded"], [1, 2, "partners"], [1, 3, "buys_from"], [4, 3, "buys_from"], [5, 4, "founded"]
        ];
        let s = "";
        edges.forEach(function (e) {
          const a = nodes[e[0]], b = nodes[e[1]];
          const active = Math.max(a.d, b.d) <= hops;
          s += '<line x1="' + a.x + '" y1="' + a.y + '" x2="' + b.x + '" y2="' + b.y + '" stroke="' + (active ? C.cardinal : C.rule) + '" stroke-width="' + (active ? 2 : 1.1) + '"/>';
          s += '<text x="' + ((a.x + b.x) / 2).toFixed(0) + '" y="' + ((a.y + b.y) / 2 - 5).toFixed(0) + '" text-anchor="middle" font-size="8" fill="' + C.muted + '">' + e[2] + "</text>";
        });
        const reached = [];
        nodes.forEach(function (nd) {
          const hit = nd.d <= hops;
          if (nd.d > 0 && hit) reached.push(nd.id);
          s += '<circle cx="' + nd.x + '" cy="' + nd.y + '" r="16" fill="' + (nd.d === 0 ? C.ink : (hit ? C.cardinal : C.white)) + '" stroke="' + (hit ? C.cardinal : C.rule) + '" stroke-width="1.5"/>';
          s += '<text x="' + nd.x + '" y="' + (nd.y + 3) + '" text-anchor="middle" font-size="8" font-weight="700" fill="' + (hit ? C.white : C.ink) + '">' + nd.id + "</text>";
          s += '<text x="' + nd.x + '" y="' + (nd.y + 27) + '" text-anchor="middle" font-size="8" fill="' + C.muted + '">C=' + nd.cd.toFixed(1) + "</text>";
        });
        return s + readoutBar(hops + " hop(s) from Alice -> " + reached.join(", "));
      }

      case "gnn_smooth": {
        const L = Number(st.L);
        // Real normalized GCNConv propagation on path A-B-C-D-E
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
        let H = [[1, 0], [1, 0], [0, 1], [0, 1], [0, 1]];
        for (let step = 0; step < L; step++) {
          const next = [];
          for (let i = 0; i < 5; i++) {
            let x0 = 0, x1 = 0;
            for (let j = 0; j < 5; j++) {
              x0 += P[i][j] * H[j][0];
              x1 += P[i][j] * H[j][1];
            }
            next.push([x0, x1]);
          }
          H = next;
        }
        const cosAE = cosine(H[0], H[4]);
        let sumPair = 0, cnt = 0;
        for (let i = 0; i < 5; i++) {
          for (let j = i + 1; j < 5; j++) { sumPair += cosine(H[i], H[j]); cnt++; }
        }
        const meanCos = sumPair / cnt;
        const names = ["A", "B", "C", "D", "E"];
        let s = '<text x="12" y="18" font-size="10" fill="' + C.muted + '">Normalized node features [f0 blue, f1 amber] after L=' + L + ' GCNConv layers</text>';
        names.forEach(function (nm, i) {
          const cx = 56 + i * 86;
          if (i < 4) s += '<line x1="' + cx + '" y1="54" x2="' + (cx + 86) + '" y2="54" stroke="' + C.rule + '" stroke-width="1.5"/>';
          const nrm = Math.sqrt(H[i][0] * H[i][0] + H[i][1] * H[i][1]) || 1;
          const p0 = H[i][0] / nrm, p1 = H[i][1] / nrm;
          s += '<circle cx="' + cx + '" cy="54" r="14" fill="' + (i <= Math.min(L, 4) ? C.light : C.white) + '" stroke="' + (i === 0 ? C.cardinal : C.ink) + '" stroke-width="1.5"/>';
          s += '<text x="' + cx + '" y="58" text-anchor="middle" font-size="11" font-weight="700" fill="' + C.ink + '">' + nm + "</text>";
          s += '<rect x="' + (cx - 18) + '" y="' + (116 - p0 * 34).toFixed(1) + '" width="15" height="' + Math.max(2, p0 * 34).toFixed(1) + '" fill="' + C.blue + '"/>';
          s += '<rect x="' + (cx + 3) + '" y="' + (116 - p1 * 34).toFixed(1) + '" width="15" height="' + Math.max(2, p1 * 34).toFixed(1) + '" fill="' + C.amber + '"/>';
        });
        return s + readoutBar("L=" + L + " (" + Math.min(L, 4) + " hops) | cos(A,E)=" + cosAE.toFixed(2) + " | mean pair cos=" + meanCos.toFixed(2));
      }

      case "agent_loop": {
        const tmax = Number(st.tmax);
        const catchErr = !!st.catch;
        const turns = [
          { t: 1, txt: "T1 search('Acme 2025 rev') -> $2.4M (fictional)", kind: "ok" },
          { t: 2, txt: catchErr ? "T2 calc('15%*$2.4M') -> ValueError caught as obs" : "T2 calc('15%*$2.4M') -> UNHANDLED ValueError CRASH", kind: "err" },
          { t: 3, txt: "T3 calc('0.15*2400000') -> 360000", kind: "ok" },
          { t: 4, txt: "T4 verify(0.15*2.4e6 == 360000) -> PASS ($360,000)", kind: "pass" }
        ];
        const stopAt = !catchErr ? 2 : Math.min(tmax, 4);
        let s = "";
        turns.forEach(function (tr, i) {
          const ran = tr.t <= stopAt;
          const y = 24 + i * 26;
          const col = !ran ? C.rule : (tr.kind === "err" ? (catchErr ? C.amber : C.cardinal) : (tr.kind === "pass" ? C.teal : C.ink));
          s += '<rect x="12" y="' + (y - 13) + '" width="436" height="20" fill="' + (ran ? C.light : C.white) + '" stroke="' + (ran ? col : C.rule) + '" stroke-width="' + (ran ? 1.2 : 0.7) + '"/>';
          s += '<text x="18" y="' + (y + 1) + '" font-size="9.8" font-family="Menlo,monospace" fill="' + (ran ? col : C.muted) + '">' + esc(ran ? tr.txt : "T" + tr.t + " (not reached)") + "</text>";
        });
        const verdict = !catchErr
          ? "Crashed at turn 2 (ValueError)"
          : (tmax < 4 ? "Halted: max_iterations reached (T_max=" + tmax + ")" : "Done: Verified $360,000");
        return s + readoutBar(verdict);
      }

      default:
        return readoutBar("Simulation ready");
    }
  }

  window.CourseAnimations = {
    mountConceptSim: mountConceptSim,
    clearAll: clearAll
  };
})();
