(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  var info = JSON.parse(window.AntiScam.info());
  var lang = info.lang === "zh" ? "zh" : "en";
  var CHAR_MS = lang === "zh" ? 62 : 34;      // typewriter speed per character
  var PAUSE_MS = { "，": 170, "、": 120, "：": 220, "；": 220, "。": 320, "！": 320, "？": 320, ",": 120, ":": 180, ";": 180, ".": 260, "!": 260, "?": 260 };
  var VOICE_RATE = 1;          // playback speed of the recordings (they are rendered at the final speed; >1 would raise the pitch)
  var SETTLE_MS = 650;         // a finished line cannot be advanced for this long, so it is read, not skipped
  var t = function (o) { return o[lang] || o.en || ""; };


  // ---- typewriter: every character becomes an invisible span, revealed one by one ------------
  function wrapChars(root) {
    var chars = [];
    (function walk(n) {
      Array.prototype.slice.call(n.childNodes).forEach(function (c) {
        if (c.nodeType === 3) {
          var f = document.createDocumentFragment();
          Array.from(c.nodeValue).forEach(function (ch) { var s = document.createElement("span"); s.className = "ch"; s.textContent = ch; f.appendChild(s); chars.push(s); });
          c.parentNode.replaceChild(f, c);
        } else walk(c);
      });
    })(root);
    return chars;
  }
  // Cannot be skipped. Pauses while the page is hidden so leaving and returning does not fast-forward it.
  function typeOut(chars, onChar, done) {
    var i = 0, cur = null;
    (function step() {
      if (document.hidden) { setTimeout(step, 250); return; }
      if (cur) cur.classList.remove("cur");
      if (i >= chars.length) { done(); return; }
      var s = chars[i++], ch = s.textContent; s.classList.add("on", "cur"); cur = s;
      if (onChar) onChar(s);
      setTimeout(step, CHAR_MS + (PAUSE_MS[ch] || 0));
    })();
  }
  // ---- voice: a pre-recorded reading per line (WebAudio). The typewriter follows the recording ----
  var ac = null, voices = {};
  function ctx() {
    if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { ac = null; } }
    if (ac && ac.state === "suspended") { try { ac.resume(); } catch (e) {} }
    return ac;
  }
  document.addEventListener("pointerdown", function () { ctx(); }, true);
  function loadVoice(file) {
    if (!file) return Promise.resolve(null);
    if (!voices[file]) voices[file] = fetch(file).then(function (r) { if (!r.ok) throw new Error("voice"); return r.arrayBuffer(); })
      .then(function (ab) { var a = ctx(); if (!a) return null; return new Promise(function (res) { a.decodeAudioData(ab, res, function () { res(null); }); }); })
      .catch(function () { return null; });
    return voices[file];
  }
  function playBuffer(buf) {            // null when the browser/WebView refuses audio: the line then types silently
    var a = ctx(); if (!a || !buf || a.state !== "running") return null;
    var s = a.createBufferSource(); s.buffer = buf; s.playbackRate.value = VOICE_RATE; s.connect(a.destination); s.start(); return s;
  }
  function weight(ch) { return /[。！？.!?；;：:]/.test(ch) ? 4 : /[，、,]/.test(ch) ? 2.5 : 1; }
  // Reveals characters in step with a recording of `dur` seconds (pauses at punctuation get more time).
  // Cannot be skipped; while the page is hidden both the clock and the audio are suspended.
  function typeVoiced(chars, dur, onChar, done) {
    var w = chars.map(function (s) { return weight(s.textContent); }), tot = w.reduce(function (x, y) { return x + y; }, 0);
    var cum = [], acc = 0; w.forEach(function (x) { acc += x; cum.push(acc / tot); });
    var elapsed = 0, last = performance.now(), i = 0, cur = null, wasHidden = false, a = ac;
    (function tick() {
      var now = performance.now();
      if (document.hidden) { if (!wasHidden) { wasHidden = true; try { a.suspend(); } catch (e) {} } last = now; setTimeout(tick, 250); return; }
      if (wasHidden) { wasHidden = false; try { a.resume(); } catch (e) {} }
      elapsed += now - last; last = now;
      var frac = elapsed / (dur * 1000);
      while (i < chars.length && (i === 0 ? 0 : cum[i - 1]) <= frac) {
        if (cur) cur.classList.remove("cur");
        var s = chars[i++]; s.classList.add("on", "cur"); cur = s; if (onChar) onChar(s);
      }
      if (elapsed >= dur * 1000 + 150) { if (cur) cur.classList.remove("cur"); done(); return; }
      setTimeout(tick, 30);
    })();
  }
  fetch("content.json").then(function (r) { return r.json(); }).then(start);

  function mk(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function rich(s) { return esc(s).replace(/\n/g, "<br>").replace(/__(.+?)__/g, "<u>$1</u>").replace(/\[\[(.+?)\]\]/g, "<b class=\"blk\">$1</b>").replace(/\+\+(.+?)\+\+/g, "<b class=\"red big\">$1</b>").replace(/\*\*(.+?)\*\*/g, "<b class=\"red\">$1</b>"); }
  function esc(s) { return s.replace(/[&<>"]/g, function (c) { return {"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;"}[c]; }); }

  // Inline the svg so its stroke can be animated; fall back to <img> when fetch fails.
  function drawImage(file, into) {
    if (!/\.svg$/.test(file)) { var p = mk("img", "photo"); p.src = file; p.alt = ""; into.insertBefore(p, into.firstChild); return; }
    fetch(file).then(function (r) { return r.text(); }).then(function (svg) {
      var box = mk("div", null, svg); var s = box.firstChild; s.setAttribute("width", "44"); s.setAttribute("height", "44");
      s.style.flex = "none"; into.insertBefore(s, into.firstChild);
      var paths = s.querySelectorAll(".draw"); for (var i = 0; i < paths.length; i++) paths[i].style.transition = "stroke-dashoffset 1.1s ease " + (i * .25) + "s";
      requestAnimationFrame(function () { requestAnimationFrame(function () { for (var j = 0; j < paths.length; j++) paths[j].style.strokeDashoffset = 0; }); });
    }).catch(function () {});
  }

  // Round avatar: a cropped/zoomed window onto a photo (pos = "x% y%", zoom in percent of box width).
  function avatar(a, into) {
    var d = mk("div", "avatar"); d.style.backgroundImage = "url(" + a.src + ")";
    d.style.backgroundSize = (a.zoom || 100) + "%"; d.style.backgroundPosition = a.pos || "50% 50%";
    into.insertBefore(d, into.firstChild);
  }

  // A row of app icons, each struck through by two red strokes that draw in one after another.
  function logoRow(l) {
    var row = mk("div", "line logos"), grid = mk("div", "logo-grid");
    if (l.text) row.appendChild(mk("p", null, rich(t(l.text))));
    l.logos.forEach(function (g, i) {
      var cell = mk("div", "logo"), img = mk("img"); img.src = g.img; img.alt = "";
      var x = mk("span", "cross"); x.style.animationDelay = (0.35 + i * 0.28) + "s";
      var box = mk("div", "logo-box"); box.appendChild(img); box.appendChild(x);
      cell.appendChild(box); cell.appendChild(mk("em", null, esc(t(g.name)))); grid.appendChild(cell);
    });
    row.appendChild(grid); row.grid = grid; return row;
  }

  function start(c) {
    c.lines.forEach(function (l) { if (l.voice) loadVoice(t(l.voice)); }); if (c.confirm.voice) loadVoice(t(c.confirm.voice)); if (c.confirm.phraseVoice) loadVoice(t(c.confirm.phraseVoice));
    var card = mk("div", "card"); $("stage").appendChild(card);
    if (info.mode === "simple") return upgrade(card, c);
    full(card, c);
  }

  function upgrade(card, c) {
    var u = c.upgrade;
    card.appendChild(mk("h1", null, esc(t(u.title))));
    var body = mk("div", "upg"); body.appendChild(mk("p", null, rich(t(u.text)))); card.appendChild(body);
    if (u.avatar) avatar(u.avatar, body); else { var holder = mk("div"); body.insertBefore(holder, body.firstChild); drawImage("shield.svg", holder); }
    var b = mk("button", null, esc(t(u.button))); b.id = "go"; card.appendChild(b);
    b.onclick = function () { b.disabled = true; window.AntiScam.ack(); };
  }

  function full(card, c) {
    var total = c.lines.length;
    var list = mk("div"); list.id = "lines"; card.appendChild(list);
    var next = mk("button", null, ""); next.id = "next"; card.appendChild(next);
    var shown = 0, busy = true, done = false, prev = null;

    function setNext(state) {
      next.disabled = state === "typing"; next.className = state === "ready" ? "pulse" : "";
      next.textContent = state === "typing" ? t(c.ui.reading) : (shown === total ? t(c.ui.done) : t(c.ui.tap));
    }
    function follow(el) { el.scrollIntoView({ block: "end", behavior: "smooth" }); }

    function playLine() {
      var l = c.lines[shown++], row = l.logos ? logoRow(l) : mk("div", "line", "<p>" + rich(t(l.text)) + "</p>");
      if (l.avatar) avatar(l.avatar, row); else if (l.img) drawImage(l.img, row);
      if (prev) prev.classList.remove("active");
      row.classList.add("active"); prev = row; list.appendChild(row); follow(row);
      busy = true; setNext("typing");
      var p = row.querySelector("p"), chars = wrapChars(p);
      p.classList.add("typing");
      var onc = function () { follow(row); };
      var finish = function () {
        p.classList.remove("typing");
        if (row.grid) { row.classList.add("stamp"); follow(row); }
        // The tap is only accepted after a short settle time (longer when icons are stamping in).
        setTimeout(function () { busy = false; setNext("ready"); }, SETTLE_MS + (row.grid ? 1900 : 0));
      };
      loadVoice(l.voice ? t(l.voice) : "").then(function (buf) {
        if (buf && playBuffer(buf)) typeVoiced(chars, buf.duration / VOICE_RATE, onc, finish);   // text follows the voice
        else typeOut(chars, onc, finish);                                           // no voice / audio refused
      });
    }
    function advance() {
      if (busy || done) return;
      if (shown < total) playLine();
      else { done = true; next.hidden = true; confirmStep(card, c); }  // once only: later taps cannot add a second input
    }
    next.onclick = advance;
    card.addEventListener("click", function (e) { if (e.target === card || e.target === list) advance(); });
    setTimeout(playLine, 650);
  }
  function confirmStep(card, c) {
    var f = c.confirm, box = mk("div"); box.id = "confirm";
    box.innerHTML = '<div class="prompt">' + esc(t(f.prompt)) + '</div><div class="phrase">' + esc(t(f.phrase)) + '</div>'
      + '<input id="ans" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="' + esc(t(f.hint)) + '">'
      + '<div id="err"></div><button id="go">' + esc(t(f.button)) + '</button>';
    card.appendChild(box);
    // "type the text below" first, then the sentence itself read aloud
    loadVoice(f.voice ? t(f.voice) : "").then(function (b) {
      var s = playBuffer(b), tail = function () { loadVoice(f.phraseVoice ? t(f.phraseVoice) : "").then(playBuffer); };
      if (s) s.onended = tail; else tail();
    });
    var ans = $("ans"), err = $("err"), go = $("go");
    // The sentence cannot be selected or copied: no selection, no context menu, no copy/cut/drag.
    var ph = box.querySelector(".phrase");
    ["copy", "cut", "contextmenu", "selectstart", "dragstart"].forEach(function (ev) { ph.addEventListener(ev, function (e) { e.preventDefault(); }); });
    ph.setAttribute("draggable", "false");
    // Paste is blocked: the point is that the player reads and types it.
    ans.addEventListener("paste", function (e) { e.preventDefault(); });
    ans.addEventListener("drop", function (e) { e.preventDefault(); });
    ans.addEventListener("input", function () { err.textContent = ""; });
    $("lines").scrollTop = $("lines").scrollHeight;
    go.onclick = function () {
      go.disabled = true;
      var r = window.AntiScam.submit(ans.value);
      if (r === "ok") return;
      go.disabled = false;
      err.textContent = r === "save-failed" ? t(f.saveFailed) : t(f.wrong);
      card.classList.remove("shake"); void card.offsetWidth; card.classList.add("shake");
    };
  }
})();