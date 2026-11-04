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
  var K_CHAT = "ef_eagle_chat_v1", K_THEME = "ef_eagle_theme";
  var MAX_KEEP = 24;
  var root = document.documentElement;

  var EAGLE_SVG = '<svg viewBox="0 0 32 32" fill="currentColor" aria-hidden="true"><path fill-rule="evenodd" d="M4 29 6 21.5 4.6 19.2 8.2 17.2 7.6 13.6 11 12.2C12.2 8.2 16 5.8 20 6.4L23.6 8.6 24.5 10.4C27.6 11 30 13 30.4 16.8 29.6 19 27.2 19.2 26 17.2L22.4 17 21.4 19.6 23.6 23 20.6 23.4 22.2 29ZM16 11.4 21.2 11.2 19.4 13.8Z"/></svg>';
  var ICON = {
    back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>',
    moon: '<svg class="eg-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>',
    sun: '<svg class="eg-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
    send: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M3.4 20.4 21 12 3.4 3.6 3.3 10l12.6 2-12.6 2z"/></svg>'
  };
  var SUGGESTIONS = [
    "Help me validate my startup idea",
    "Write a short launch post for my project",
    "What should I build first as a solo founder?",
    "How do I get my first 100 users?"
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
  function markdown(src) {
    var lines = String(src).replace(/\r\n?/g, "\n").split("\n"), out = [], i = 0, list = null, para = [];
    function flushPara() { if (para.length) { out.push("<p>" + inline(para.join("\n")).replace(/\n/g, "<br>") + "</p>"); para = []; } }
    function flushList() { if (list) { out.push("</" + list + ">"); list = null; } }
    while (i < lines.length) {
      var ln = lines[i], m;
      if (/^\s*```/.test(ln)) {
        flushPara(); flushList();
        var code = []; i++;
        while (i < lines.length && !/^\s*```/.test(lines[i])) { code.push(lines[i]); i++; }
        i++;
        out.push("<pre><code>" + esc(code.join("\n")) + "</code></pre>");
        continue;
      }
      if ((m = ln.match(/^\s{0,3}#{1,4}\s+(.*)$/))) { flushPara(); flushList(); out.push("<h4>" + inline(m[1]) + "</h4>"); i++; continue; }
      if ((m = ln.match(/^\s*[-*\u2022]\s+(.*)$/))) { flushPara(); if (list !== "ul") { flushList(); out.push("<ul>"); list = "ul"; } out.push("<li>" + inline(m[1]) + "</li>"); i++; continue; }
      if ((m = ln.match(/^\s*\d+[.)]\s+(.*)$/))) { flushPara(); if (list !== "ol") { flushList(); out.push("<ol>"); list = "ol"; } out.push("<li>" + inline(m[1]) + "</li>"); i++; continue; }
      if (!ln.trim()) { flushPara(); flushList(); i++; continue; }
      flushList(); para.push(ln); i++;
    }
    flushPara(); flushList();
    return out.join("");
  }

  /* ---------- state ---------- */
  var chat = [];            /* [{role:"user"|"model", text}] */
  var busy = false, built = false, pageEl, msgsEl, inputEl, sendEl;
  try { var saved = JSON.parse(store(true, K_CHAT) || "[]"); if (Array.isArray(saved)) chat = saved.filter(function (m) { return m && (m.role === "user" || m.role === "model") && typeof m.text === "string"; }).slice(-MAX_KEEP); } catch (e) { chat = []; }
  function persist() { store(false, K_CHAT, JSON.stringify(chat.filter(function (m) { return !m.error; }).slice(-MAX_KEEP))); }

  function theme() {
    var t = store(true, K_THEME);
    if (t === "dark" || t === "light") return t;
    return window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  }
  var themeMeta = null, prevThemeColor = null;
  function applyTheme(t) {
    if (!pageEl) return;
    pageEl.setAttribute("data-theme", t);
    var btn = $("egTheme"); if (btn) btn.setAttribute("aria-label", t === "dark" ? "Switch to light theme" : "Switch to dark theme");
    if (pageEl.classList.contains("show") && themeMeta) themeMeta.setAttribute("content", t === "dark" ? "#121821" : "#ffffff");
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
          '<div class="eg-title"><b>Eagle</b><span>AI assistant for founders</span></div>' +
          '<button type="button" class="eg-iconbtn" id="egNew" aria-label="New chat">' + ICON.plus + '</button>' +
          '<button type="button" class="eg-iconbtn eg-theme" id="egTheme" aria-label="Switch theme">' + ICON.moon + ICON.sun + '</button>' +
        '</div>' +
        '<div class="eg-msgs" id="egMsgs" aria-live="polite"></div>' +
        '<div class="eg-composer">' +
          '<textarea class="eg-input" id="egInput" rows="1" maxlength="4000" placeholder="Ask Eagle anything..." aria-label="Message Eagle" enterkeyhint="send"></textarea>' +
          '<button type="button" class="eg-send" id="egSend" aria-label="Send" disabled>' + ICON.send + '</button>' +
        '</div>' +
        '<div class="eg-foot">Eagle is AI and can make mistakes. Check important facts.</div>' +
      '</div>';
    document.body.appendChild(pageEl);
    msgsEl = $("egMsgs"); inputEl = $("egInput"); sendEl = $("egSend");

    $("egBack").addEventListener("click", close);
    $("egNew").addEventListener("click", newChat);
    $("egTheme").addEventListener("click", function () {
      var t = pageEl.getAttribute("data-theme") === "dark" ? "light" : "dark";
      store(false, K_THEME, t); applyTheme(t);
    });
    sendEl.addEventListener("pointerdown", function (e) { e.preventDefault(); }); /* keep the keyboard open */
    sendEl.addEventListener("click", function () { send(); });
    inputEl.addEventListener("input", function () { grow(); sendEl.disabled = busy || !inputEl.value.trim(); });
    inputEl.addEventListener("keydown", function (e) {
      var touch = window.matchMedia && matchMedia("(pointer:coarse)").matches;
      if (e.key === "Enter" && !e.shiftKey && !e.isComposing && !touch) { e.preventDefault(); send(); }
    });
    msgsEl.addEventListener("click", function (e) {
      var chip = e.target.closest(".eg-chip"); if (chip) { send(chip.dataset.q); return; }
      var cp = e.target.closest("[data-copy]"); if (cp) { copyText(cp); return; }
      var rt = e.target.closest("[data-retry]"); if (rt) { retry(); }
    });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && isOpen()) close(); });
    applyTheme(theme());
    render();
  }

  function grow() { inputEl.style.height = "auto"; inputEl.style.height = Math.min(inputEl.scrollHeight, 130) + "px"; }
  function toBottom() { msgsEl.scrollTop = msgsEl.scrollHeight; }
  function nearBottom() { return msgsEl.scrollHeight - msgsEl.scrollTop - msgsEl.clientHeight < 140; }

  function welcome() {
    var chips = SUGGESTIONS.map(function (q) { return '<button type="button" class="eg-chip" data-q="' + esc(q) + '">' + esc(q) + '</button>'; }).join("");
    return '<div class="eg-welcome"><div class="eg-big">' + EAGLE_SVG + '</div><h2>Hi, I\u2019m Eagle</h2>' +
      '<p>Your AI partner for ideas, building, launches and growth. Ask me anything.</p><div class="eg-chips">' + chips + '</div></div>';
  }
  function rowHTML(m, idx) {
    if (m.role === "user") return '<div class="eg-row me"><div class="eg-bubble">' + esc(m.text) + '</div></div>';
    return '<div class="eg-row bot' + (m.error ? " err" : "") + '"><div class="eg-mini" aria-hidden="true">' + EAGLE_SVG + '</div><div class="eg-bubble">' + markdown(m.text) +
      (m.error ? '<button type="button" class="eg-retry" data-retry="1">Try again</button>' : '<div class="eg-tools"><button type="button" class="eg-tool" data-copy="' + idx + '">Copy</button></div>') + '</div></div>';
  }
  function render() {
    if (!msgsEl) return;
    msgsEl.innerHTML = chat.length ? chat.map(rowHTML).join("") : welcome();
    toBottom();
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

  /* ---------- talking to the server ---------- */
  function history() { return chat.filter(function (m) { return !m.error; }).slice(-MAX_KEEP).map(function (m) { return { role: m.role, text: m.text }; }); }

  async function ask() {
    busy = true; sendEl.disabled = true;
    var t = typingRow(); msgsEl.appendChild(t); toBottom();
    var reply = null, error = null;
    try {
      var ctrl = new AbortController(), timer = setTimeout(function () { ctrl.abort(); }, 40000);
      var res = await fetch(API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages: history() }), signal: ctrl.signal });
      clearTimeout(timer);
      var data = await res.json().catch(function () { return {}; });
      if (res.ok && data.reply) reply = String(data.reply);
      else error = data.error || "Eagle couldn't answer right now. Please try again.";
    } catch (e) {
      error = navigator.onLine === false ? "You're offline. Check your connection and try again." : "Couldn't reach Eagle. Please try again.";
    }
    var tr = $("egTyping"); if (tr) tr.remove();
    chat.push(reply ? { role: "model", text: reply } : { role: "model", text: error, error: true });
    if (reply) persist();
    busy = false; sendEl.disabled = !inputEl.value.trim();
    msgsEl.insertAdjacentHTML("beforeend", rowHTML(chat[chat.length - 1], chat.length - 1));
    toBottom();
  }

  function send(text) {
    if (busy) return;
    var v = String(text != null ? text : inputEl.value).trim();
    if (!v) return;
    if (!chat.length) msgsEl.innerHTML = "";
    chat.push({ role: "user", text: v.slice(0, 4000) });
    persist();
    msgsEl.insertAdjacentHTML("beforeend", rowHTML(chat[chat.length - 1], chat.length - 1));
    inputEl.value = ""; grow(); toBottom();
    ask();
  }
  function retry() {
    if (busy) return;
    var last = chat[chat.length - 1];
    if (last && last.error) { chat.pop(); render(); ask(); }
  }
  function newChat() {
    if (busy) return;
    chat = []; persist(); render(); inputEl.value = ""; grow(); sendEl.disabled = true;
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
    build();
    if (typeof closeMenu === "function") { try { closeMenu(); } catch (e) {} }
    if (isOpen()) return;
    applyTheme(theme());
    themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) { prevThemeColor = themeMeta.getAttribute("content"); themeMeta.setAttribute("content", pageEl.getAttribute("data-theme") === "dark" ? "#121821" : "#ffffff"); }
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
  window.addEventListener("popstate", function () { if (isOpen()) close(); });   /* phone Back button closes Eagle */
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
    nav.insertBefore(mb, nav.firstChild);
  }

  /* capture phase: handled here, so the site's own click router never sees these taps */
  document.addEventListener("click", function (e) {
    var t = e.target && e.target.closest ? e.target.closest("[data-eagle='open']") : null;
    if (!t) return;
    e.preventDefault(); e.stopPropagation();
    open();
  }, true);
})();
