/* =========================================================
   Eagle - the EliteFounders AI assistant.
   - Floating "Ask Eagle" button on Home (bottom-left, above the tab bar) + "Ask Eagle" in the menu
   - Full-screen chat with light and dark themes
   - Talks ONLY to /api/eagle on your own server. There is no API key in this file.
   Additive: touches nothing that already exists.
   ========================================================= */
(function () {
  "use strict";
  if (window.__efEagle) return;
  window.__efEagle = true;

  var API = "/api/eagle";
  var K_OLD = "ef_eagle_chat_v1", K_LOCAL = "ef_eagle_chat_v2_", K_THEME = "ef_eagle_theme", K_SOUND = "ef_eagle_sound";
  var DB_NAME = "ef_eagle_local", DB_STORE = "chats";
  var MAX_KEEP = 24;
  var root = document.documentElement;

  var EAGLE_SVG = '<svg viewBox="0 0 48 48" fill="currentColor" fill-rule="evenodd" aria-hidden="true"><path d="M9 41L10 27C10 15 17 7 27 7C32.5 7 36 9.5 38 13L40.5 14C44 15 46.5 18.5 46 23C45.7 26 44 28.5 41.5 29.5C42 27.5 41 25.5 39 24.6C36.5 23.6 33.8 24.6 32 26.5L33.5 30L30.5 31L32 35L27 35.5L28 40L23 39.5L22 42Z M31 13.6a2 2 0 1 0 .01 0z"/></svg>';
  var ICON = {
    back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>',
    moon: '<svg class="eg-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>',
    sun: '<svg class="eg-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
    vol: '<svg class="eg-vol-on" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/></svg><svg class="eg-vol-off" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="m16 9 5 6M21 9l-5 6"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
    send: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M3.4 20.4 21 12 3.4 3.6 3.3 10l12.6 2-12.6 2z"/></svg>',
    edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>',
    dl: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11M7 11l5 5 5-5M5 20h14"/></svg>',
    x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2.5"/><path d="M5 15V6.5A2.5 2.5 0 0 1 7.5 4H15"/></svg>',
    ok: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>'
  };
  var LANGS = ["Telugu", "Hindi", "English", "Tamil", "Kannada", "Malayalam", "Marathi", "Bengali", "Gujarati", "Punjabi", "Urdu", "Spanish", "French", "German", "Arabic", "Portuguese", "Russian", "Japanese", "Chinese", "Korean"];
  var SUGGESTIONS = [
    "Help me validate my startup idea",
    "Write a short launch post for my project",
    "What should I build first as a solo founder?",
    "How do I get my first 100 users?",
    "Create an image: a logo concept for my startup"
  ];

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"); }
  function store(get, key, val) {
    try { if (get) return localStorage.getItem(key); if (val == null) localStorage.removeItem(key); else localStorage.setItem(key, val); } catch (e) {}
    return null;
  }

  /* ---------- safe markdown (escapes everything first, so model text can never inject HTML) ---------- */
  function inline(s) {
    var codes = [];
    s = esc(s).replace(/`([^`\n]+)`/g, function (_, c) { codes.push(c); return "\u0000" + (codes.length - 1) + "\u0000"; });
    s = s.replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>")
         .replace(/(^|[^*\w])\*([^*\s][^*\n]*?)\*(?!\w)/g, "$1<em>$2</em>")
         .replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
    return s.replace(/\u0000(\d+)\u0000/g, function (_, i) { return "<code>" + codes[+i] + "</code>"; });
  }
  /* ---- small, safe code colouring (every piece of text is escaped; only our own <span class="tk-.."> tags are added) ---- */
  var KW = "abstract as async await break case catch class const continue def default del delete do elif else enum except export extends final finally for from function global if implements import in instanceof interface is lambda let new nonlocal not of or and package pass private protected public raise return static super switch this throw try typeof var void while with yield fn pub impl use mod struct trait match mut self None True False true false null undefined nil echo then fi done int string bool float double char long void";
  var KW_SQL = "select from where insert into values update set delete create table alter drop index primary key foreign references join left right inner outer on group by order having limit offset as and or not null distinct union all count sum avg min max like in is between exists case when then else end default unique";
  function kwRe(list, flags) { return new RegExp("\\b(?:" + list.split(" ").join("|") + ")\\b", flags || "").source; }
  function highlight(code, lang) {
    code = String(code);
    if (code.length > 20000) return esc(code);
    var l = String(lang || "").toLowerCase(), alts = [], cls = [], flags = "g";
    function add(src, c) { alts.push("(" + src + ")"); cls.push(c); }
    var tq = '"""[\\s\\S]*?"""|\'\'\'[\\s\\S]*?\'\'\'';
    var str = '"(?:\\\\[\\s\\S]|[^"\\\\\\n])*"|\'(?:\\\\[\\s\\S]|[^\'\\\\\\n])*\'';
    var tpl = '`(?:\\\\[\\s\\S]|[^`\\\\])*`';
    var num = '\\b0x[0-9a-fA-F]+\\b|\\b\\d[\\d_]*(?:\\.\\d+)?\\b';
    if (/^(html|xml|svg|vue)$/.test(l)) { add("<!--[\\s\\S]*?-->", "c"); add(str, "s"); }
    else if (l === "css" || l === "scss") { add("\\/\\*[\\s\\S]*?\\*\\/", "c"); add(str, "s"); add(num, "n"); }
    else if (l === "json") { add(str, "s"); add(num, "n"); add(kwRe("true false null"), "k"); }
    else if (l === "sql") { flags = "gi"; add("--[^\\n]*|\\/\\*[\\s\\S]*?\\*\\/", "c"); add(str, "s"); add(num, "n"); add(kwRe(KW_SQL, "i"), "k"); }
    else if (/^(py|python|bash|sh|shell|zsh|ruby|rb|yaml|yml|toml|r|perl|pl|dockerfile|makefile|powershell|ps1)$/.test(l)) { add("#[^\\n]*", "c"); add(tq, "s"); add(str, "s"); add(num, "n"); add(kwRe(KW), "k"); }
    else if (/^(text|txt|plaintext|md|markdown|)$/.test(l)) { return esc(code); }
    else { add("\\/\\/[^\\n]*|\\/\\*[\\s\\S]*?\\*\\/", "c"); add(str, "s"); add(tpl, "s"); add(num, "n"); add(kwRe(KW), "k"); }
    var re = new RegExp(alts.join("|"), flags), out = "", last = 0, m;
    while ((m = re.exec(code))) {
      if (m[0] === "") { re.lastIndex++; continue; }
      var g = 1; while (g <= cls.length && m[g] === undefined) g++;
      out += esc(code.slice(last, m.index)) + '<span class="tk-' + (cls[g - 1] || "k") + '">' + esc(m[0]) + "</span>";
      last = m.index + m[0].length;
    }
    return out + esc(code.slice(last));
  }
  function codeBlock(code, lang) {
    var label = String(lang || "").replace(/[^\w+#.-]/g, "").slice(0, 20) || "code";
    return '<div class="eg-code"><div class="eg-code-head"><span class="eg-code-lang">' + esc(label) + '</span>' +
      '<button type="button" class="eg-code-copy" data-codecopy="1" aria-label="Copy this code">' + ICON.copy + '<span>Copy code</span></button></div>' +
      "<pre><code>" + highlight(code, label === "code" ? "" : label) + "</code></pre></div>";
  }
  function cells(row) { var c = String(row).trim().replace(/^\|/, "").replace(/\|$/, "").split("|"); return c.map(function (x) { return x.trim(); }); }
  function markdown(src) {
    var lines = String(src).replace(/\r\n?/g, "\n").split("\n"), out = [], i = 0, list = null, para = [];
    function flushPara() { if (para.length) { out.push("<p>" + inline(para.join("\n")).replace(/\n/g, "<br>") + "</p>"); para = []; } }
    function flushList() { if (list) { out.push("</" + list + ">"); list = null; } }
    while (i < lines.length) {
      var ln = lines[i], m;
      if ((m = ln.match(/^\s*```\s*([\w+#.-]*)/))) {
        flushPara(); flushList();
        var code = []; i++;
        while (i < lines.length && !/^\s*```/.test(lines[i])) { code.push(lines[i]); i++; }
        i++;
        out.push(codeBlock(code.join("\n"), m[1]));
        continue;
      }
      if ((m = ln.match(/^\s{0,3}(#{1,4})\s+(.*)$/))) { flushPara(); flushList(); out.push((m[1].length <= 2 ? "<h3>" : "<h4>") + inline(m[2]) + (m[1].length <= 2 ? "</h3>" : "</h4>")); i++; continue; }
      if (/^\s{0,3}([-*_])(\s*\1){2,}\s*$/.test(ln)) { flushPara(); flushList(); out.push("<hr>"); i++; continue; }
      if (/^\s{0,3}>\s?/.test(ln)) {
        flushPara(); flushList();
        var q = []; while (i < lines.length && /^\s{0,3}>\s?/.test(lines[i])) { q.push(lines[i].replace(/^\s{0,3}>\s?/, "")); i++; }
        out.push("<blockquote>" + inline(q.join("\n")).replace(/\n/g, "<br>") + "</blockquote>");
        continue;
      }
      if (/^\s*\|.*\|\s*$/.test(ln) && i + 1 < lines.length && /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(lines[i + 1])) {
        flushPara(); flushList();
        var head = cells(ln), body = []; i += 2;
        while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) { body.push(cells(lines[i])); i++; }
        out.push('<div class="eg-tablewrap"><table><thead><tr>' + head.map(function (h) { return "<th>" + inline(h) + "</th>"; }).join("") + "</tr></thead><tbody>" +
          body.map(function (r) { return "<tr>" + head.map(function (_, k) { return "<td>" + inline(r[k] || "") + "</td>"; }).join("") + "</tr>"; }).join("") + "</tbody></table></div>");
        continue;
      }
      if ((m = ln.match(/^\s*[-*\u2022]\s+(.*)$/))) { flushPara(); if (list !== "ul") { flushList(); out.push("<ul>"); list = "ul"; } out.push("<li>" + inline(m[1]) + "</li>"); i++; continue; }
      if ((m = ln.match(/^\s*\d+[.)]\s+(.*)$/))) { flushPara(); if (list !== "ol") { flushList(); out.push("<ol>"); list = "ol"; } out.push("<li>" + inline(m[1]) + "</li>"); i++; continue; }
      if (!ln.trim()) { flushPara(); flushList(); i++; continue; }
      flushList(); para.push(ln); i++;
    }
    flushPara(); flushList();
    return out.join("");
  }
  window.__egMarkdown = markdown;


  /* ---------- eagle screech (made with the Web Audio API, so there is no sound file to download) ---------- */
  var actx = null;
  function soundOn() { return store(true, K_SOUND) !== "off"; }
  function unlockAudio() {   /* must run inside a tap, so the later reply is allowed to play */
    try {
      var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      if (!actx) actx = new AC();
      if (actx.state === "suspended") actx.resume();
    } catch (e) {}
  }
  function synth(ctx, dest, t0) {
    function voice(start, dur, f0, f1, f2, level, vib) {
      var o = ctx.createOscillator(), o2 = ctx.createOscillator(), bp = ctx.createBiquadFilter(), g = ctx.createGain(), g2 = ctx.createGain();
      o.type = "sawtooth"; o2.type = "square";
      [o, o2].forEach(function (x, i) {
        var k = i ? 1.5 : 1;
        x.frequency.setValueAtTime(f0 * k, start);
        x.frequency.exponentialRampToValueAtTime(f1 * k, start + dur * 0.28);
        x.frequency.exponentialRampToValueAtTime(f2 * k, start + dur);
      });
      if (vib) {
        var l = ctx.createOscillator(), lg = ctx.createGain();
        l.frequency.value = 34; lg.gain.value = vib;
        l.connect(lg); lg.connect(o.frequency); lg.connect(o2.frequency);
        l.start(start); l.stop(start + dur + 0.05);
      }
      bp.type = "bandpass"; bp.frequency.value = 2900; bp.Q.value = 0.9;
      g2.gain.value = 0.35;
      g.gain.setValueAtTime(0.0001, start);
      g.gain.exponentialRampToValueAtTime(level, start + 0.035);
      g.gain.setValueAtTime(level, start + dur * 0.55);
      g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      o.connect(bp); o2.connect(g2); g2.connect(bp); bp.connect(g); g.connect(dest);
      o.start(start); o2.start(start); o.stop(start + dur + 0.05); o2.stop(start + dur + 0.05);
    }
    voice(t0, 0.78, 2300, 3700, 2000, 0.26, 70);          /* the long "keeeeeee" */
    voice(t0 + 0.9, 0.08, 3300, 3500, 2500, 0.2, 0);       /* kik */
    voice(t0 + 1.02, 0.08, 3300, 3500, 2500, 0.18, 0);     /* kik */
    voice(t0 + 1.14, 0.1, 3200, 3400, 2300, 0.16, 0);      /* kik */
  }
  function screech() {
    if (!soundOn() || !actx) return;
    try {
      if (actx.state === "suspended") actx.resume();
      var master = actx.createGain(); master.gain.value = 0.6; master.connect(actx.destination);
      synth(actx, master, actx.currentTime + 0.03);
    } catch (e) {}
  }
  window.__egSynth = synth;

  /* ---------- state ----------
     Every member has their OWN Eagle chat. It is saved only on this phone (IndexedDB, with a text-only fallback), under the member's id,
     so two accounts on one phone never see each other's chat, and nothing about the chat is stored in Supabase. */
  var chat = [];            /* [{role:"user"|"model", text, images?, imgPrompt?}] */
  var chatUid = null, chatReady = false, editIdx = -1, tlang = "";   /* tlang: the language Eagle is translating to right now ("" = normal chat) */
  var busy = false, built = false, pageEl, msgsEl, inputEl, sendEl;
  function curUid() { try { return (typeof currentUser !== "undefined" && currentUser && currentUser.id) || null; } catch (e) { return null; } }
  store(false, K_OLD, null);   /* the old shared chat key (same chat for every account on the phone) is removed for privacy */

  var dbp = null;
  function openDB() {
    if (dbp) return dbp;
    dbp = new Promise(function (res) {
      try {
        if (!window.indexedDB) { res(null); return; }
        var r = indexedDB.open(DB_NAME, 1);
        r.onupgradeneeded = function () { try { r.result.createObjectStore(DB_STORE); } catch (e) {} };
        r.onsuccess = function () { res(r.result); };
        r.onerror = function () { res(null); };
        r.onblocked = function () { res(null); };
      } catch (e) { res(null); }
    });
    return dbp;
  }
  function idbGet(key) {
    return openDB().then(function (d) {
      if (!d) return undefined;
      return new Promise(function (res) {
        try { var q = d.transaction(DB_STORE, "readonly").objectStore(DB_STORE).get(key); q.onsuccess = function () { res(q.result); }; q.onerror = function () { res(undefined); }; } catch (e) { res(undefined); }
      });
    });
  }
  function idbSet(key, val) {
    return openDB().then(function (d) {
      if (!d) return false;
      return new Promise(function (res) {
        try { var t = d.transaction(DB_STORE, "readwrite"); t.objectStore(DB_STORE).put(val, key); t.oncomplete = function () { res(true); }; t.onerror = t.onabort = function () { res(false); }; } catch (e) { res(false); }
      });
    });
  }
  function sane(a) {
    if (!Array.isArray(a)) return [];
    return a.filter(function (m) { return m && (m.role === "user" || m.role === "model") && typeof m.text === "string"; }).slice(-MAX_KEEP).map(function (m) {
      var o = { role: m.role, text: m.text };
      if (Array.isArray(m.images)) o.images = m.images.filter(function (x) { return typeof x === "string" && /^data:image\/(png|jpeg|webp);base64,/.test(x); }).slice(0, 2);
      if (typeof m.imgPrompt === "string" && m.imgPrompt) o.imgPrompt = m.imgPrompt.slice(0, 900);
      if (m.role === "user" && typeof m.lang === "string" && m.lang && typeof m.ask === "string") { o.lang = m.lang.slice(0, 30); o.ask = m.ask.slice(0, 4300); }
      return o;
    });
  }
  function loadFor(uid) {
    return idbGet("chat:" + uid).then(function (v) {
      if (v === undefined) { try { v = JSON.parse(store(true, K_LOCAL + uid) || "null"); } catch (e) { v = null; } }
      return sane(v);
    });
  }
  function persist() {
    var uid = chatUid; if (!uid) return;
    var snap = sane(chat.filter(function (m) { return !m.error; }));
    idbSet("chat:" + uid, snap).then(function (ok) {
      if (ok) { store(false, K_LOCAL + uid, null); return; }
      store(false, K_LOCAL + uid, JSON.stringify(snap.map(function (m) { return { role: m.role, text: m.text }; })));   /* no IndexedDB: keep the text only */
    });
  }
  /* loads the chat of whoever is signed in right now (and clears it when somebody else signs in or out) */
  function syncUser() {
    var u = curUid();
    if (u === chatUid && chatReady) return Promise.resolve();
    chatReady = false; chatUid = u; chat = []; editIdx = -1; tlang = ""; paintMode();
    if (!u) { chatReady = true; if (msgsEl) render(); return Promise.resolve(); }
    var mine = u;
    return loadFor(u).then(function (list) {
      if (chatUid !== mine) return;
      chat = list; chatReady = true; if (msgsEl) render();
    });
  }

  function theme() {
    var t = store(true, K_THEME);
    if (t === "dark" || t === "light") return t;
    if (root.getAttribute("data-theme") === "dark") return "dark";
    return window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  var themeMeta = null, prevThemeColor = null;
  function applyTheme(t) {
    if (!pageEl) return;
    pageEl.setAttribute("data-theme", t);
    var btn = $("egTheme"); if (btn) btn.setAttribute("aria-label", t === "dark" ? "Switch to light theme" : "Switch to dark theme");
    if (pageEl.classList.contains("show") && themeMeta) themeMeta.setAttribute("content", t === "dark" ? "#1d1b16" : "#ffffff");
  }

  /* ---------- build UI ---------- */
  function build() {
    if (built) return; built = true;
    pageEl = document.createElement("div");
    pageEl.className = "eg-page"; pageEl.id = "eaglePage";
    pageEl.setAttribute("role", "dialog"); pageEl.setAttribute("aria-modal", "true"); pageEl.setAttribute("aria-label", "Eagle AI assistant");
    pageEl.innerHTML =
      '<div class="eg-shell">' +
        '<div class="eg-head">' +
          '<button type="button" class="eg-iconbtn" id="egBack" aria-label="Close Eagle">' + ICON.back + '</button>' +
          '<div class="eg-avatar" aria-hidden="true">' + EAGLE_SVG + '</div>' +
          '<div class="eg-title"><b>Eagle</b><span>AI for founders</span></div>' +
          '<button type="button" class="eg-iconbtn" id="egNew" aria-label="New chat">' + ICON.plus + '</button>' +
          '<button type="button" class="eg-iconbtn eg-sound" id="egSound" aria-label="Sound on" aria-pressed="true">' + ICON.vol + '</button>' +
          '<button type="button" class="eg-iconbtn eg-theme" id="egTheme" aria-label="Switch theme">' + ICON.moon + ICON.sun + '</button>' +
        '</div>' +
        '<div class="eg-msgs" id="egMsgs" aria-live="polite"></div>' +
        '<div class="eg-mode" id="egMode" hidden><span class="eg-mode-t">Translating to <b id="egModeLang"></b></span><button type="button" class="eg-mode-b" data-modechange="1">Change</button><button type="button" class="eg-mode-x" data-modeoff="1" aria-label="Stop translating">' + ICON.x + '</button></div>' +
        '<div class="eg-composer">' +
          '<textarea class="eg-input" id="egInput" rows="1" maxlength="4000" placeholder="Ask Eagle anything..." aria-label="Message Eagle" enterkeyhint="send"></textarea>' +
          '<button type="button" class="eg-send" id="egSend" aria-label="Send" disabled>' + ICON.send + '</button>' +
        '</div>' +
        '<div class="eg-foot">Eagle is AI and can make mistakes. Check important facts.</div>' +
      '</div>';
    document.body.appendChild(pageEl);
    if (typeof window.efRegisterOverlay === "function") { try { window.efRegisterOverlay("eagle", pageEl, function () { leave(); }); } catch (er) {} }   /* phone Back button closes Eagle */
    msgsEl = $("egMsgs"); inputEl = $("egInput"); sendEl = $("egSend");

    $("egBack").addEventListener("click", function (e) { e.preventDefault(); e.stopPropagation(); leave(); });
    $("egNew").addEventListener("click", newChat);
    $("egTheme").addEventListener("click", function () {
      var t = pageEl.getAttribute("data-theme") === "dark" ? "light" : "dark";
      store(false, K_THEME, t); applyTheme(t);
    });
    function paintSound() { var on = soundOn(), b = $("egSound"); b.classList.toggle("off", !on); b.setAttribute("aria-pressed", on ? "true" : "false"); b.setAttribute("aria-label", on ? "Sound on. Tap to mute" : "Sound off. Tap to turn on"); }
    $("egSound").addEventListener("click", function () {
      var on = !soundOn(); store(false, K_SOUND, on ? "on" : "off"); paintSound();
      if (on) { unlockAudio(); screech(); }
    });
    paintSound();
    sendEl.addEventListener("pointerdown", function (e) { e.preventDefault(); }); /* keep the keyboard open */
    sendEl.addEventListener("click", function () { send(); });
    inputEl.addEventListener("input", function () { grow(); sendEl.disabled = busy || !inputEl.value.trim(); });
    inputEl.addEventListener("keydown", function (e) {
      if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); }
    });
    pageEl.addEventListener("click", function (e) {
      if (e.target.closest("[data-modeoff]")) { tlang = ""; paintMode(); return; }
      if (e.target.closest("[data-modechange]")) { showPicker(); }
    });
    msgsEl.addEventListener("keydown", function (e) { if (e.key === "Enter" && e.target && e.target.id === "egLangIn") { e.preventDefault(); chooseLang(e.target.value); } });
    msgsEl.addEventListener("click", function (e) {
      if (e.target.closest("[data-translate]")) { showPicker(); return; }
      var lg = e.target.closest("[data-lang]"); if (lg) { chooseLang(lg.dataset.lang); return; }
      if (e.target.closest("[data-langgo]")) { var li = $("egLangIn"); if (li) chooseLang(li.value); return; }
      var cc = e.target.closest("[data-codecopy]"); if (cc) { copyCode(cc); return; }
      var chip = e.target.closest(".eg-chip"); if (chip && chip.dataset.q) { send(chip.dataset.q); return; }
      var cp = e.target.closest("[data-copy]"); if (cp) { copyText(cp); return; }
      var rt = e.target.closest("[data-retry]"); if (rt) { retry(); return; }
      var ed = e.target.closest("[data-edit]"); if (ed) { startEdit(+ed.dataset.edit); return; }
      if (e.target.closest("[data-editcancel]")) { cancelEdit(); return; }
      var es = e.target.closest("[data-editsave]"); if (es) { saveEdit(+es.dataset.editsave); return; }
      var ib = e.target.closest("[data-img]"); if (ib) { var p = ib.dataset.img.split(":"), mm = chat[+p[0]]; if (mm && mm.images && mm.images[+p[1]]) openViewer(mm.images[+p[1]]); return; }
      var ir = e.target.closest("[data-imgretry]"); if (ir) { var im = chat[+ir.dataset.imgretry]; if (im && im.imgPrompt && !im.loading) makeImage(im); }
    });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && isOpen()) leave(); });
    applyTheme(theme());
    render();
    paintMode();
  }

  function grow() { inputEl.style.height = "auto"; inputEl.style.height = Math.min(inputEl.scrollHeight, 130) + "px"; }
  function toBottom() { msgsEl.scrollTop = msgsEl.scrollHeight; }
  function nearBottom() { return msgsEl.scrollHeight - msgsEl.scrollTop - msgsEl.clientHeight < 140; }

  function welcome() {
    var chips = SUGGESTIONS.map(function (q) { return '<button type="button" class="eg-chip" data-q="' + esc(q) + '">' + esc(q) + '</button>'; }).join("") +
      '<button type="button" class="eg-chip eg-chip-tr" data-translate="1">Translate to\u2026</button>';
    return '<div class="eg-welcome"><div class="eg-big">' + EAGLE_SVG + '</div><h2>Hi, I\u2019m Eagle</h2>' +
      '<p>Your AI partner for ideas, building, launches and growth. Ask me anything.</p><div class="eg-chips">' + chips + '</div></div>';
  }
  function imagesHTML(m, idx) {
    if (m.images && m.images.length) {
      return m.images.map(function (src, k) {
        return '<figure class="eg-fig"><button type="button" class="eg-img-btn" data-img="' + idx + ':' + k + '" aria-label="Open image full screen"><img src="' + src + '" alt="Image created by Eagle" decoding="async"></button></figure>';
      }).join("");
    }
    if (m.loading) return '<div class="eg-fig eg-fig-load" role="status" aria-label="Creating your image"><span class="eg-shimmer"></span><small>Creating your image\u2026</small></div>';
    if (m.imgPrompt) return '<div class="eg-fig-err"><span>The image could not be created.</span><button type="button" class="eg-retry" data-imgretry="' + idx + '">Try again</button></div>';
    return "";
  }
  function rowHTML(m, idx) {
    if (m.role === "user") {
      return '<div class="eg-row me" data-i="' + idx + '"><div class="eg-umsg"><div class="eg-bubble">' + esc(m.text) + '</div>' +
        '<div class="eg-utools"><button type="button" class="eg-tool eg-edit-btn" data-edit="' + idx + '" aria-label="Edit this message">' + ICON.edit + '<span>Edit</span></button></div></div></div>';
    }
    return '<div class="eg-row bot' + (m.error ? " err" : "") + '" data-i="' + idx + '"><div class="eg-mini" aria-hidden="true">' + EAGLE_SVG + '</div><div class="eg-bubble">' + markdown(m.text) + (m.error ? "" : imagesHTML(m, idx)) +
      (m.error ? '<button type="button" class="eg-retry" data-retry="1">Try again</button>' : '<div class="eg-tools"><button type="button" class="eg-tool" data-copy="' + idx + '">Copy</button></div>') + '</div></div>';
  }
  function render() {
    if (!msgsEl) return;
    msgsEl.innerHTML = chat.length ? chat.map(rowHTML).join("") : welcome();
    toBottom();
  }
  function repaintRow(m) {
    var i = chat.indexOf(m); if (i < 0 || !msgsEl) return;
    var row = msgsEl.querySelector('.eg-row[data-i="' + i + '"]'); if (!row) return;
    var stick = nearBottom();
    row.outerHTML = rowHTML(m, i);
    if (stick) toBottom();
  }
  function typingRow() {
    var d = document.createElement("div");
    d.className = "eg-row bot eg-typing"; d.id = "egTyping";
    d.innerHTML = '<div class="eg-mini" aria-hidden="true">' + EAGLE_SVG + '</div><div class="eg-bubble" aria-label="Eagle is typing"><i></i><i></i><i></i></div>';
    return d;
  }

  function copyText(btn) {
    var m = chat[+btn.dataset.copy]; if (!m) return;
    var done = function () { btn.textContent = "Copied"; setTimeout(function () { btn.textContent = "Copy"; }, 1400); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(m.text).then(done, function () {});
    else { var ta = document.createElement("textarea"); ta.value = m.text; document.body.appendChild(ta); ta.select(); try { document.execCommand("copy"); done(); } catch (e) {} ta.remove(); }
  }

  function copyString(str, done) {
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(str).then(done, function () { fallbackCopy(str, done); });
    else fallbackCopy(str, done);
  }
  function fallbackCopy(str, done) {
    try { var ta = document.createElement("textarea"); ta.value = str; ta.setAttribute("readonly", ""); ta.style.cssText = "position:fixed;top:0;left:0;opacity:0"; document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, str.length); var ok = document.execCommand("copy"); ta.remove(); if (ok) done(); } catch (e) {}
  }
  /* "Copy code" copies exactly the code of THAT block (the coloured spans do not change the text) */
  function copyCode(btn) {
    var box = btn.closest(".eg-code"), c = box && box.querySelector("code"); if (!c) return;
    var label = btn.querySelector("span");
    copyString(c.textContent, function () {
      btn.classList.add("done"); if (label) label.textContent = "Copied";
      setTimeout(function () { btn.classList.remove("done"); if (label) label.textContent = "Copy code"; }, 1500);
    });
  }

  /* ---------- Translate to... ---------- */
  function wrapTr(text, lang) {
    return "Translate the text below into " + lang + ". Reply with the translation only (keep names, numbers and formatting)." +
      (/^(telugu|hindi|tamil|kannada|malayalam|marathi|bengali|gujarati|punjabi|urdu|arabic|russian|japanese|chinese|korean)$/i.test(lang) ? " Add one last line with the pronunciation in English letters." : "") + "\n\nText:\n" + text;
  }
  function paintMode() {
    var b = $("egMode"); if (!b) return;
    b.hidden = !tlang;
    var l = $("egModeLang"); if (l) l.textContent = tlang;
    if (inputEl) inputEl.placeholder = tlang ? "Type or paste the text to translate\u2026" : "Ask Eagle anything...";
  }
  function showPicker() {
    if (busy || !msgsEl) return;
    var old = $("egPicker"); if (old) old.remove();
    if (editIdx >= 0) cancelEdit();
    if (!chat.length) msgsEl.innerHTML = "";
    var d = document.createElement("div"); d.className = "eg-row bot"; d.id = "egPicker";
    d.innerHTML = '<div class="eg-mini" aria-hidden="true">' + EAGLE_SVG + '</div><div class="eg-bubble"><p>Which language should I translate to?</p><div class="eg-langs">' +
      LANGS.map(function (n) { return '<button type="button" class="eg-lang" data-lang="' + esc(n) + '">' + esc(n) + '</button>'; }).join("") +
      '</div><div class="eg-lang-other"><input id="egLangIn" type="text" maxlength="30" placeholder="Another language\u2026" autocomplete="off" aria-label="Another language"><button type="button" class="eg-retry" data-langgo="1">Use</button></div></div>';
    msgsEl.appendChild(d); toBottom();
  }
  function chooseLang(name) {
    name = String(name || "").replace(/[<>&"`\\{}\[\]\u0000-\u001f]/g, "").replace(/\s+/g, " ").trim().slice(0, 30);
    if (!name || busy || !chatReady) return;
    tlang = name; paintMode();
    var pk = $("egPicker"); if (pk) pk.remove();
    chat.push({ role: "user", text: "Translate to " + name });
    chat.push({ role: "model", text: "Sure. Send or paste the text and I will translate it to **" + name + "**." });
    persist(); render();
    if (inputEl && !(window.matchMedia && matchMedia("(pointer:coarse)").matches)) inputEl.focus();
  }

  /* ---------- talking to the server ---------- */
  function history() { return chat.filter(function (m) { return !m.error; }).slice(-MAX_KEEP).map(function (m) { return { role: m.role, text: m.ask || m.text }; }); }

  async function authToken() {
    var tok = ""; try { var ss = await efSupabase.auth.getSession(); tok = (ss && ss.data && ss.data.session && ss.data.session.access_token) || ""; } catch (er) {}
    return tok;
  }
  async function ask() {
    busy = true; sendEl.disabled = true;
    var owner = chatUid;
    var t = typingRow(); msgsEl.appendChild(t); toBottom();
    var reply = null, error = null, imgPrompt = "";
    var tok = await authToken(), refreshed = false;
    /* a busy server or a weak connection is retried quietly (up to 2 more times) so the member only sees an error when it really failed */
    for (var attempt = 0; attempt < 3 && !reply; attempt++) {
      var retryable = false, timer = null;
      try {
        var ctrl = new AbortController(); timer = setTimeout(function () { ctrl.abort(); }, 32000);
        var res = await fetch(API, { method: "POST", headers: { "Content-Type": "application/json", "Authorization": "Bearer " + tok }, body: JSON.stringify({ messages: history() }), signal: ctrl.signal });
        clearTimeout(timer);
        var data = await res.json().catch(function () { return {}; });
        if (res.ok && data.reply) { reply = String(data.reply); imgPrompt = typeof data.imagePrompt === "string" ? data.imagePrompt.slice(0, 900) : ""; break; }
        error = data.error || "Eagle couldn't answer right now. Please try again.";
        retryable = (res.status === 502 || res.status === 503 || res.ok) && data.retry !== false;
        /* the saved login token can be out of date after the app has been closed for a while: get a fresh one and ask again, once */
        if (res.status === 401 && !refreshed) {
          refreshed = true;
          try { var rs = await efSupabase.auth.refreshSession(); var nt = rs && rs.data && rs.data.session && rs.data.session.access_token; if (nt && nt !== tok) { tok = nt; attempt--; retryable = true; error = null; } } catch (er) {}
        }
      } catch (e) {
        clearTimeout(timer);
        error = navigator.onLine === false ? "You're offline. Check your connection and try again." : "Couldn't reach Eagle. Please try again.";
        retryable = navigator.onLine !== false && !(e && e.name === "AbortError");
      }
      if (!retryable || attempt === 2) break;
      await new Promise(function (ok) { setTimeout(ok, attempt ? 1600 : 700); });
    }
    var tr = $("egTyping"); if (tr) tr.remove();
    if (chatUid !== owner) { busy = false; return; }          /* another account signed in while Eagle was answering: the answer is dropped */
    var m = reply ? { role: "model", text: reply } : { role: "model", text: error, error: true };
    if (reply && imgPrompt) { m.imgPrompt = imgPrompt; m.loading = true; }
    chat.push(m);
    if (reply) persist();
    busy = false; sendEl.disabled = !inputEl.value.trim();
    msgsEl.insertAdjacentHTML("beforeend", rowHTML(m, chat.length - 1));
    toBottom();
    if (reply && isOpen()) screech();
    if (m.loading) makeImage(m);
  }

  /* ---------- pictures: the text answer arrives first, the picture is made next and slides in (like ChatGPT) ---------- */
  function shrink(src, side, q) {
    return new Promise(function (ok) {
      try {
        var im = new Image();
        im.onload = function () {
          try {
            var w = im.naturalWidth, h = im.naturalHeight, k = Math.min(1, side / Math.max(w, h));
            var c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
            var cx = c.getContext("2d"); cx.fillStyle = "#fff"; cx.fillRect(0, 0, c.width, c.height); cx.drawImage(im, 0, 0, c.width, c.height);
            ok(c.toDataURL("image/jpeg", q));
          } catch (e) { ok(src); }
        };
        im.onerror = function () { ok(null); };
        im.src = src;
      } catch (e) { ok(null); }
    });
  }
  async function makeImage(m) {
    var owner = chatUid, ok = false;
    m.loading = true; m.images = null; repaintRow(m);
    try {
      var tok = await authToken(), ctrl = new AbortController(), timer = setTimeout(function () { ctrl.abort(); }, 40000);
      var res = await fetch(API, { method: "POST", headers: { "Content-Type": "application/json", "Authorization": "Bearer " + tok }, body: JSON.stringify({ imagePrompt: m.imgPrompt }), signal: ctrl.signal });
      clearTimeout(timer);
      var data = await res.json().catch(function () { return {}; });
      if (res.ok && data.image && data.image.data && /^image\/(png|jpeg|webp)$/.test(String(data.image.mime || "image/png"))) {
        var url = await shrink("data:" + (data.image.mime || "image/png") + ";base64," + data.image.data, 1024, 0.86);
        if (url) { m.images = [url]; ok = true; }
      }
    } catch (e) {}
    m.loading = false;
    if (chatUid !== owner || chat.indexOf(m) < 0) return;
    if (ok) persist();
    repaintRow(m);
  }

  /* ---------- picture viewer ---------- */
  function openViewer(src) {
    var old = document.getElementById("egView"); if (old) old.remove();
    var v = document.createElement("div"); v.id = "egView"; v.className = "eg-view"; v.setAttribute("role", "dialog"); v.setAttribute("aria-label", "Image");
    v.innerHTML = '<div class="eg-view-bar"><button type="button" class="eg-view-btn" data-vclose="1" aria-label="Close">' + ICON.x + '</button>' +
      '<a class="eg-view-btn eg-view-dl" download="eagle-image.jpg" href="' + src + '" aria-label="Download image">' + ICON.dl + '<span>Download</span></a></div><img src="' + src + '" alt="Image created by Eagle">';
    v.addEventListener("click", function (e) { if (e.target.closest("[data-vclose]") || e.target === v || e.target.tagName === "IMG") v.remove(); });
    document.body.appendChild(v);
  }

  /* ---------- editing your own question ---------- */
  function startEdit(i) {
    if (busy || editIdx >= 0) { if (editIdx >= 0) cancelEdit(); if (busy) return; }
    var m = chat[i]; if (!m || m.role !== "user") return;
    var row = msgsEl.querySelector('.eg-row.me[data-i="' + i + '"]'); if (!row) return;
    editIdx = i;
    row.classList.add("editing");
    row.innerHTML = '<div class="eg-edit"><textarea class="eg-edit-input" rows="2" maxlength="4000" aria-label="Edit your message">' + esc(m.text) + '</textarea>' +
      '<div class="eg-edit-btns"><button type="button" class="eg-tool" data-editcancel="1">Cancel</button><button type="button" class="eg-retry eg-edit-save" data-editsave="' + i + '">Send</button></div></div>';
    var ta = row.querySelector("textarea");
    var fit = function () { ta.style.height = "auto"; ta.style.height = Math.min(ta.scrollHeight, 180) + "px"; };
    ta.addEventListener("input", fit); fit();
    ta.addEventListener("keydown", function (e) { if (e.key === "Escape") { e.preventDefault(); cancelEdit(); } });
    try { ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); } catch (e) {}
  }
  function cancelEdit() {
    var i = editIdx; editIdx = -1;
    var m = chat[i], row = msgsEl && msgsEl.querySelector('.eg-row.me[data-i="' + i + '"]');
    if (m && row) row.outerHTML = rowHTML(m, i);
  }
  function saveEdit(i) {
    if (busy) return;
    var row = msgsEl.querySelector('.eg-row.me[data-i="' + i + '"]'), ta = row && row.querySelector("textarea");
    var v = ta ? String(ta.value).trim() : "";
    if (!v) { if (ta) ta.focus(); return; }
    if (!chat[i]) { cancelEdit(); return; }
    if (v === chat[i].text) { cancelEdit(); return; }                 /* nothing changed */
    unlockAudio();
    var lang = chat[i].lang;
    chat = chat.slice(0, i);                                          /* like ChatGPT: the answers after the edited question are replaced */
    var em = { role: "user", text: v.slice(0, lang ? 3600 : 4000) };
    if (lang) { em.lang = lang; em.ask = wrapTr(em.text, lang); }
    chat.push(em);
    editIdx = -1; persist(); render(); ask();
  }

  function send(text) {
    if (busy || !chatReady) return;
    if (editIdx >= 0) cancelEdit();
    unlockAudio();
    var v = String(text != null ? text : inputEl.value).trim();
    if (!v) return;
    var pk = $("egPicker"); if (pk) pk.remove();
    if (!chat.length) msgsEl.innerHTML = "";
    var um = { role: "user", text: v.slice(0, tlang ? 3600 : 4000) };
    if (tlang && text == null) { um.lang = tlang; um.ask = wrapTr(um.text, tlang); }        /* typed text while translating (not the suggestion chips) */
    chat.push(um);
    persist();
    msgsEl.insertAdjacentHTML("beforeend", rowHTML(chat[chat.length - 1], chat.length - 1));
    inputEl.value = ""; grow(); toBottom();
    ask();
  }
  function retry() {
    if (busy) return;
    unlockAudio();
    var last = chat[chat.length - 1];
    if (last && last.error) { chat.pop(); render(); ask(); }
  }
  function newChat() {
    if (busy) return;
    chat = []; editIdx = -1; tlang = ""; paintMode(); persist(); render(); inputEl.value = ""; grow(); sendEl.disabled = true;
  }

  /* ---------- open / close ---------- */
  function isOpen() { return !!pageEl && pageEl.classList.contains("show"); }
  function fitToViewport() {
    if (!pageEl || !window.visualViewport) return;
    pageEl.style.height = window.visualViewport.height + "px";
    pageEl.style.top = window.visualViewport.offsetTop + "px";
    if (nearBottom()) toBottom();
  }
  function open() {
    if (!(typeof currentUser !== "undefined" && currentUser)) { try { toast("Log in to use Eagle."); } catch (er) {} try { if (typeof closeMenu === "function") closeMenu(); openLogin(); } catch (er) {} return; }
    build();
    if (typeof closeMenu === "function") { try { closeMenu(); } catch (e) {} }
    if (isOpen()) return;
    syncUser();                                   /* this member's own chat (saved on this phone only) */
    applyTheme(theme());
    themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) { prevThemeColor = themeMeta.getAttribute("content"); themeMeta.setAttribute("content", pageEl.getAttribute("data-theme") === "dark" ? "#1d1b16" : "#ffffff"); }
    pageEl.classList.add("show"); root.classList.add("eg-lock");
    syncFab(); fitToViewport(); toBottom();
    if (!(window.matchMedia && matchMedia("(pointer:coarse)").matches)) setTimeout(function () { inputEl.focus(); }, 60);
  }
  function close() {
    if (!isOpen()) return;
    pageEl.classList.remove("show"); root.classList.remove("eg-lock");
    pageEl.style.height = ""; pageEl.style.top = "";
    if (themeMeta && prevThemeColor != null) themeMeta.setAttribute("content", prevThemeColor);
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    syncFab();
  }
  /* leave(): close Eagle and land on the EliteFounders Home screen (used by the arrow and by the phone Back button) */
  function leave() {
    close();
    try {
      var a = document.querySelector(".page.active");
      if (a && a.id !== "home" && typeof window.showPage === "function") window.showPage("home", false);
      setTimeout(function () { var s = history.state || {}; if (!s.efRoot && !s.efDepth) { try { history.replaceState({ efPage: "home", efBase: 1 }, "", "#home"); } catch (e) {} } }, 400);
    } catch (e) {}
  }
  window.efEagleLeave = leave;
  /* somebody else signs in, or the member signs out: Eagle shows only the chat of whoever is signed in now */
  function watchUser() {
    var u = curUid();
    if (u === chatUid && chatReady) return;
    if (!u && isOpen()) leave();
    syncUser();
  }
  try { if (typeof efSupabase !== "undefined" && efSupabase.auth && efSupabase.auth.onAuthStateChange) efSupabase.auth.onAuthStateChange(function () { setTimeout(watchUser, 350); }); } catch (e) {}
  setInterval(function () { if (built) watchUser(); }, 2500);
  window.addEventListener("popstate", function () { if (isOpen()) leave(); });   /* phone Back button closes Eagle */
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", fitToViewport, { passive: true });
    window.visualViewport.addEventListener("scroll", fitToViewport, { passive: true });
  }

  /* ---------- floating button (Home only) + menu entry ---------- */
  var fab = document.createElement("button");
  fab.type = "button"; fab.className = "eg-fab"; fab.id = "egFab"; fab.setAttribute("data-eagle", "open");
  fab.setAttribute("aria-label", "Ask Eagle, the AI assistant");
  fab.innerHTML = '<span class="eg-fab-ico">' + EAGLE_SVG + '</span><span>Ask Eagle</span>';
  document.body.appendChild(fab);

  function syncFab() {
    var home = $("home");
    var on = !!(home && home.classList.contains("active")) && !isOpen();
    fab.classList.toggle("on", on);
  }
  var homeEl = $("home");
  if (homeEl) new MutationObserver(syncFab).observe(homeEl, { attributes: true, attributeFilter: ["class"] });
  syncFab();

  var nav = document.querySelector("#drawer .drawer-nav");
  if (nav && !nav.querySelector(".eg-menu-btn")) {
    var mb = document.createElement("button");
    mb.type = "button"; mb.className = "eg-menu-btn"; mb.setAttribute("data-eagle", "open");
    mb.innerHTML = '<span class="eg-menu-ico">' + EAGLE_SVG + '</span><span>Ask Eagle</span><span class="eg-menu-tag">AI</span>';
    nav.appendChild(mb);
  }

  /* capture phase: handled here, so the site's own click router never sees these taps */
  document.addEventListener("click", function (e) {
    var t = e.target && e.target.closest ? e.target.closest("[data-eagle='open']") : null;
    if (!t) return;
    e.preventDefault(); e.stopPropagation();
    open();
  }, true);
})();
