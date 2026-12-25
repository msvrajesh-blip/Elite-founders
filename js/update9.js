/* update9.js - Share to founders/networks, Ask Eagle inside chats, photo preview,
   quiet refresh after posting, drawer account card, guide after sign-up.
   Everything here is additive: it hooks existing functions and never replaces their markup. */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function me() { try { return (typeof currentUser !== "undefined" && currentUser) || null; } catch (e) { return null; } }
  function say(t) { try { toast(t); } catch (e) {} }
  function sb() { try { return typeof efSupabase !== "undefined" ? efSupabase : null; } catch (e) { return null; } }
  function icon(n, s) { return typeof efIcon === "function" ? efIcon(n, s || 18) : ""; }
  var EAGLE_MARK = '<svg viewBox="0 0 48 48" fill="currentColor" fill-rule="evenodd" aria-hidden="true"><path d="M9 41L10 27C10 15 17 7 27 7C32.5 7 36 9.5 38 13L40.5 14C44 15 46.5 18.5 46 23C45.7 26 44 28.5 41.5 29.5C42 27.5 41 25.5 39 24.6C36.5 23.6 33.8 24.6 32 26.5L33.5 30L30.5 31L32 35L27 35.5L28 40L23 39.5L22 42Z M31 13.6a2 2 0 1 0 .01 0z"/></svg>';
  function uuid() { try { return crypto.randomUUID(); } catch (e) { return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function (c) { var r = Math.random() * 16 | 0; return (c === "x" ? r : (r & 3 | 8)).toString(16); }); } }
  function reg(name, el, fn) { if (el && typeof window.efRegisterOverlay === "function") { try { window.efRegisterOverlay(name, el, fn); } catch (e) {} } }

  /* =========================================================
     1. QUIET REFRESH - posting no longer feels like a page reload
     ========================================================= */
  var RAILS = ["homePosts", "homeIdeas", "homePeople", "homeLaunches", "exploreGrid", "boardGrid", "launchGrid", "peopleGrid"];
  function wrapQuiet() {
    var o = window.loadCommunityData; if (typeof o !== "function" || o.__quiet) return;
    var w = async function () {
      var y = window.scrollY || 0;
      var snap = RAILS.map(function (id) { var el = $(id); return el ? { el: el, l: el.scrollLeft, h: el.offsetHeight } : null; }).filter(Boolean);
      snap.forEach(function (s) { if (s.h) s.el.style.minHeight = s.h + "px"; });
      try { var out = await o.apply(this, arguments); try { snapshotFeed(); } catch (e) {} return out; }
      finally {
        var back = function () { snap.forEach(function (s) { s.el.scrollLeft = s.l; }); if (Math.abs((window.scrollY || 0) - y) > 2) window.scrollTo(0, y); };
        back(); requestAnimationFrame(function () { back(); setTimeout(function () { back(); snap.forEach(function (s) { s.el.style.minHeight = ""; }); }, 120); });
      }
    };
    w.__quiet = true; window.loadCommunityData = w;
  }
  window.addEventListener("load", function () { setTimeout(wrapQuiet, 0); });

  /* instant start: paint the last feed straight away, then refresh it quietly in the background */
  var FEED_KEY = "ef_feed_v1";
  function tokenUid() {
    try { for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i) || ""; if (/^sb-.*auth-token$/.test(k)) { var j = JSON.parse(localStorage.getItem(k) || "null"); var u = j && (j.user || (j.currentSession && j.currentSession.user)); return (u && u.id) || null; } } } catch (e) {}
    return null;
  }
  function snapshotFeed() {
    var cut = function (a) { return (a || []).slice(0, 24); };
    var s = JSON.stringify({ uid: me() ? me().id : null, ts: Date.now(), posts: cut(dbPosts), ideas: cut(dbIdeas), startups: cut(dbStartups), tools: cut(dbTools), launches: cut(dbLaunches), people: cut(dbPeople) });
    if (s.length < 900000) localStorage.setItem(FEED_KEY, s);
  }
  function restoreFeed() {
    try {
      var raw = localStorage.getItem(FEED_KEY); if (!raw || typeof renderAll !== "function") return;
      var d = JSON.parse(raw); if (!d || Date.now() - d.ts > 3 * 864e5 || (d.uid || null) !== tokenUid()) return;
      if (dbPosts.length || dbIdeas.length || dbLaunches.length) return;
      var put = function (arr, src) { if (src && src.length) arr.splice.apply(arr, [0, arr.length].concat(src)); };
      put(dbPosts, d.posts); put(dbIdeas, d.ideas); put(dbStartups, d.startups); put(dbTools, d.tools); put(dbLaunches, d.launches); put(dbPeople, d.people);
      renderAll();
      ["homePosts", "homeIdeas", "homePeople", "homeLaunches", "exploreGrid", "boardGrid", "launchGrid", "peopleGrid"].forEach(function (id) { var el = $(id); if (el) el.dataset.hasLoaded = "true"; });
    } catch (e) {}
  }
  restoreFeed();

  /* =========================================================
     2. DARK PHOTO PREVIEW (profile picture)
     ========================================================= */
  function openPhoto(src, name) {
    var v = $("efPhotoView");
    if (!v) {
      v = document.createElement("div"); v.id = "efPhotoView"; v.className = "ef-photoview"; v.setAttribute("role", "dialog"); v.setAttribute("aria-modal", "true"); v.setAttribute("aria-label", "Photo preview");
      v.innerHTML = '<button type="button" class="ef-pv-close" aria-label="Close">' + icon("x", 20) + '</button><img alt=""><div class="ef-pv-name"></div>';
      document.body.appendChild(v);
      v.addEventListener("click", function () { v.classList.remove("show"); });
      reg("photoview", v, function () { v.classList.remove("show"); });
    }
    v.querySelector("img").src = src; v.querySelector(".ef-pv-name").textContent = name || "";
    requestAnimationFrame(function () { v.classList.add("show"); });
  }
  window.efOpenPhoto = openPhoto;
  document.addEventListener("click", function (e) {
    var p = e.target.closest && e.target.closest("#profilePhoto");
    if (!p) return; var im = p.querySelector("img"); if (!im || !im.getAttribute("src")) return;
    e.preventDefault(); e.stopPropagation();
    var nm = $("profileName"); openPhoto(im.getAttribute("src"), nm ? nm.textContent.trim() : "");
  }, true);

  /* =========================================================
     3. SHARE SHEET - send to founders / send to networks (posts, profiles, messages)
     ========================================================= */
  var SH = { data: null, sel: {}, view: "main", people: [], nets: [], q: "" };
  function shareEl() {
    var s = $("efShare"); if (s) return s;
    s = document.createElement("div"); s.id = "efShare"; s.className = "ef-sheet-wrap"; s.setAttribute("role", "dialog"); s.setAttribute("aria-modal", "true");
    s.innerHTML = '<div class="ef-sheet-bg" data-sh="close"></div><div class="ef-sheet" role="document"><div class="ef-sheet-grab"></div><div class="ef-sheet-body"></div></div>';
    document.body.appendChild(s);
    s.addEventListener("click", onShareClick); s.addEventListener("input", onShareInput);
    reg("share", s, closeShare);
    return s;
  }
  function closeShare() { var s = $("efShare"); if (s) s.classList.remove("show"); }
  function openShare(data) {
    SH.data = data; SH.sel = {}; SH.view = "main"; SH.q = "";
    var s = shareEl(); paintShare(); requestAnimationFrame(function () { s.classList.add("show"); });
  }
  window.efOpenShare = openShare;
  function personRow(p) {
    var on = !!SH.sel[p.id]; var ini = esc(String(p.name || "F").split(/\s+/).map(function (x) { return x[0]; }).join("").slice(0, 2).toUpperCase());
    var av = p.avatar_url ? '<img src="' + esc(p.avatar_url) + '" alt="">' : ini;
    return '<button type="button" class="ef-pick' + (on ? " on" : "") + '" data-sh="pick" data-id="' + esc(p.id) + '"><span class="ef-pick-av">' + av + '</span><span class="ef-pick-name">' + esc(p.name || "Member") + '</span><span class="ef-pick-tick">' + (on ? icon("check", 14) : "") + '</span></button>';
  }
  function netRow(n) {
    var on = !!SH.sel[n.id]; var ini = esc(String(n.name || "N").charAt(0).toUpperCase());
    return '<button type="button" class="ef-pick' + (on ? " on" : "") + '" data-sh="pick" data-id="' + esc(n.id) + '"><span class="ef-pick-av sq">' + ini + '</span><span class="ef-pick-name">' + esc(n.name || "Network") + '</span><span class="ef-pick-tick">' + (on ? icon("check", 14) : "") + '</span></button>';
  }
  function paintShare() {
    var body = $("efShare").querySelector(".ef-sheet-body"), d = SH.data || {}, n = Object.keys(SH.sel).length, h = "";
    var preview = '<div class="ef-share-preview"><b>' + esc(d.label || "Share") + '</b><span>' + esc(d.preview || "") + '</span></div>';
    if (SH.view === "main") {
      h = '<div class="ef-sheet-title">' + esc(d.kind === "message" ? "Forward message" : "Share") + '</div>' + preview +
        '<button type="button" class="ef-share-row" data-sh="founders"><span class="ef-share-ico">' + icon("users", 20) + '</span><span><b>Send to founders</b><i>Message one or more members</i></span></button>' +
        '<button type="button" class="ef-share-row" data-sh="networks"><span class="ef-share-ico">' + icon("globe", 20) + '</span><span><b>Send to networks</b><i>Post in a Founder Network you are in</i></span></button>' +
        (d.url ? '<button type="button" class="ef-share-row" data-sh="copy"><span class="ef-share-ico">' + icon("share", 20) + '</span><span><b>Copy link</b><i>Paste it anywhere</i></span></button>' : "") +
        ((d.url && navigator.share) ? '<button type="button" class="ef-share-row" data-sh="native"><span class="ef-share-ico">' + icon("arrow", 20) + '</span><span><b>More apps</b><i>WhatsApp, Instagram and others</i></span></button>' : "");
    } else {
      var isF = SH.view === "founders", list = isF ? SH.people : SH.nets;
      var rows = list.length ? list.map(isF ? personRow : netRow).join("") : '<div class="ef-sheet-empty">' + (isF ? "No members found." : "You have not joined any network yet.") + '</div>';
      h = '<div class="ef-sheet-title"><button type="button" class="ef-sheet-back" data-sh="back" aria-label="Back">' + icon("arrow", 18) + '</button>' + (isF ? "Send to founders" : "Send to networks") + '</div>' +
        (isF ? '<input class="ef-sheet-search" id="efShareQ" type="search" placeholder="Search members" value="' + esc(SH.q) + '" autocomplete="off">' : "") +
        '<div class="ef-pick-list">' + rows + '</div>' +
        '<textarea class="ef-sheet-note" id="efShareNote" rows="1" placeholder="Add a message (optional)"></textarea>' +
        '<button type="button" class="ef-sheet-send" data-sh="send"' + (n ? "" : " disabled") + '>' + (n ? "Send to " + n : "Select who to send to") + '</button>';
    }
    var keepQ = SH.view === "founders" && document.activeElement && document.activeElement.id === "efShareQ";
    var noteVal = ($("efShareNote") || {}).value || "";
    body.innerHTML = h; if ($("efShareNote")) $("efShareNote").value = noteVal;
    if (keepQ) { var q = $("efShareQ"); q.focus(); q.setSelectionRange(q.value.length, q.value.length); }
  }
  async function loadPeople(q) {
    var u = me(), out = [], seen = {};
    try { (typeof dbPeople !== "undefined" ? dbPeople : []).forEach(function (p) { if (p && p.id && (!u || p.id !== u.id) && !seen[p.id]) { seen[p.id] = 1; out.push({ id: p.id, name: p.name, avatar_url: p.avatar_url }); } }); } catch (e) {}
    q = (q || "").trim().toLowerCase();
    if (q) out = out.filter(function (p) { return String(p.name || "").toLowerCase().indexOf(q) >= 0; });
    if (q.length >= 2 && out.length < 8 && sb()) {
      try {
        var r = await sb().from("profiles").select("id,name,avatar_url").ilike("name", "%" + q.replace(/[%_]/g, "") + "%").limit(20);
        (r.data || []).forEach(function (p) { if (p.id && (!u || p.id !== u.id) && !seen[p.id]) { seen[p.id] = 1; out.push(p); } });
      } catch (e) {}
    }
    return out.slice(0, 40);
  }
  async function loadNets() {
    var u = me(); if (!u || !sb()) return [];
    try {
      var m = await sb().from("network_members").select("network_id").eq("user_id", u.id);
      var ids = (m.data || []).map(function (x) { return x.network_id; }); if (!ids.length) return [];
      var r = await sb().from("networks").select("id,name").in("id", ids);
      return r.data || [];
    } catch (e) { return []; }
  }
  var qTimer = null;
  function onShareInput(e) {
    if (e.target.id !== "efShareQ") return;
    SH.q = e.target.value; clearTimeout(qTimer);
    qTimer = setTimeout(async function () { SH.people = await loadPeople(SH.q); paintShare(); }, 220);
  }
  async function onShareClick(e) {
    var b = e.target.closest("[data-sh]"); if (!b) return; var k = b.getAttribute("data-sh"), d = SH.data || {};
    if (k === "close") return closeShare();
    if (k === "back") { SH.view = "main"; SH.sel = {}; return paintShare(); }
    if (k === "founders") { SH.view = "founders"; SH.sel = {}; SH.people = await loadPeople(""); return paintShare(); }
    if (k === "networks") { SH.view = "networks"; SH.sel = {}; SH.nets = await loadNets(); return paintShare(); }
    if (k === "copy") { try { await navigator.clipboard.writeText(d.url); say("Link copied"); } catch (er) { window.prompt("Copy this link", d.url); } return closeShare(); }
    if (k === "native") { try { await navigator.share({ title: "The EliteFounders", url: d.url }); } catch (er) {} return closeShare(); }
    if (k === "pick") { var id = b.getAttribute("data-id"); if (SH.sel[id]) delete SH.sel[id]; else SH.sel[id] = 1; return paintShare(); }
    if (k === "send") return doSend(b);
  }
  async function doSend(btn) {
    var u = me(), d = SH.data || {}, ids = Object.keys(SH.sel); if (!u) { say("Please log in first."); return; } if (!ids.length || !sb()) return;
    var note = (($("efShareNote") || {}).value || "").trim();
    var text = (note ? note + "\n\n" : "") + (d.text || ""); text = text.slice(0, 1900);
    btn.disabled = true; btn.textContent = "Sending...";
    var ok = 0, fail = 0;
    for (var i = 0; i < ids.length; i++) {
      try {
        if (SH.view === "founders") {
          var conv = await getOrCreateConversation(ids[i]); if (!conv) { fail++; continue; }
          var r = await sb().from("messages").insert({ conversation_id: conv, sender_id: u.id, text: text });
          if (r.error) fail++; else ok++;
        } else {
          var r2 = await sb().from("network_messages").insert({ id: uuid(), network_id: ids[i], sender_id: u.id, text: text });
          if (r2.error) fail++; else ok++;
        }
      } catch (er) { fail++; }
    }
    closeShare();
    say(ok ? ("Sent to " + ok + (SH.view === "founders" ? (ok === 1 ? " person" : " people") : (ok === 1 ? " network" : " networks"))) + (fail ? " (" + fail + " failed)" : "") : "Could not send. Please try again.");
  }
  /* what gets shared for a post / profile / message */
  var TYPE_LABEL = { post: "post", idea: "idea", startup: "startup news", tool: "tool", launch: "launch", profile: "profile", problem: "problem" };
  function shareUrl(type, id) { return type === "profile" ? location.origin + "/#share~profile~" + id : location.origin + "/api/share?t=" + type + "&id=" + id; }
  document.addEventListener("click", function (e) {
    var s = e.target.closest && e.target.closest('[data-action="share-item"]');
    var p = e.target.closest && e.target.closest('[data-ef="share-profile"]');
    if (!s && !p) return;
    e.stopPropagation(); e.preventDefault();
    if (!me()) { say("Log in to share."); try { openLogin(); } catch (er) {} return; }
    var type, id, label, preview, text;
    if (s) {
      type = s.dataset.postType || "post"; id = s.dataset.postId;
      var card = s.closest("[data-content-key]") || s.closest(".ef-pp-body");
      var title = ""; var cap = ""; var byName = "";
      if (card) {
        var h3 = card.querySelector("h3"); title = h3 ? h3.textContent.trim() : "";
        var c = card.querySelector(".post-caption,.ef-pp-caption,p"); cap = c ? c.textContent.trim() : "";
        if (!card.matches("[data-content-key]")) { var pv = $("efPostPreview"); var cap2 = pv && pv.querySelector(".ef-pp-caption"); if (cap2) cap = cap2.textContent.trim(); }
        var who = card.querySelector(".post-name-btn"); var wn = who ? who.textContent.trim() : "";
        if (wn && wn !== "Community member") byName = wn;
      }
      var url = shareUrl(type, id); var snippet = (title || cap).slice(0, 110);
      label = "Sharing a " + (TYPE_LABEL[type] || "post") + (byName ? " by " + byName : ""); preview = snippet || "Shared from The EliteFounders";
      text = "Shared a " + (TYPE_LABEL[type] || "post") + (snippet ? ": \u201c" + snippet.replace(/\s+/g, " ") + "\u201d" : "") + "\n" + url;
      openShare({ kind: "post", label: label, preview: preview, url: url, text: text });
    } else {
      var pid = p.dataset.profileId || (me() && me().id); var nm = $("profileName"); var pn = nm ? nm.textContent.trim() : "a member";
      var u2 = shareUrl("profile", pid);
      openShare({ kind: "profile", label: "Sharing a profile", preview: pn, url: u2, text: "Shared a profile: " + pn + "\n" + u2 });
    }
  }, true);

  /* =========================================================
     4. CHAT MENU: "Ask Eagle" and "Forward" on every message
     ========================================================= */
  var ASK = {}; /* messageId -> { msg, thread:[{q,a,err}] } */
  function bindWrap() {
    var K = window.efChatKit; if (!K || K.__u9) return; K.__u9 = true;
    var ob = K.bind;
    K.bind = function (container, cfg) {
      var af = cfg.actionsFor, oa = cfg.onAction;
      cfg.actionsFor = function (m) {
        var a = (af ? af.apply(this, arguments) : []) || [];
        if (!a.length || !m || m.deleted_at || !m.text) return a;
        var extra = [{ id: "ask-eagle", label: "Ask Eagle", icon: "eagle" }, { id: "forward", label: "Forward", icon: "forward" }];
        var i = -1; a.forEach(function (x, j) { if (x.id === "copy") i = j; });
        a.splice(i >= 0 ? i + 1 : 0, 0, extra[0], extra[1]);
        return a;
      };
      cfg.onAction = function (id, m, row) {
        if (id === "ask-eagle") { openAsk(m, row, container, cfg); return; }
        if (id === "forward") {
          var t = String(m.text || "").slice(0, 1500);
          openShare({ kind: "message", label: "Forwarding message", preview: t.slice(0, 120), text: "Forwarded:\n" + t });
          return;
        }
        return oa ? oa.apply(this, arguments) : undefined;
      };
      return ob.call(K, container, cfg);
    };
  }
  bindWrap();

  function askSheet() {
    var s = $("efAsk"); if (s) return s;
    s = document.createElement("div"); s.id = "efAsk"; s.className = "ef-sheet-wrap ef-ask-wrap"; s.setAttribute("role", "dialog"); s.setAttribute("aria-label", "Ask Eagle");
    s.innerHTML = '<div class="ef-sheet-bg" data-ak="close"></div><div class="ef-sheet ef-ask-sheet"><div class="ef-sheet-grab"></div>' +
      '<div class="ef-ask-head"><span class="ef-ask-av">' + EAGLE_MARK + '</span><div><b>Ask Eagle</b><i>About this message. Only you will see the answer.</i></div></div>' +
      '<div class="ef-ask-quote" id="efAskQuote"></div>' +
      '<div class="ef-ask-chips"><button type="button" data-ak="chip">Explain this</button><button type="button" data-ak="chip">Suggest a reply</button><button type="button" data-ak="chip">Is this true?</button><button type="button" data-ak="chip">Summarise</button></div>' +
      '<div class="ef-ask-form"><textarea id="efAskInput" rows="1" maxlength="600" placeholder="What do you want to know?"></textarea><button type="button" class="ef-ask-send" id="efAskSend" data-ak="send" disabled aria-label="Ask">' + icon("arrow", 20) + '</button></div></div>';
    document.body.appendChild(s);
    s.addEventListener("click", function (e) {
      var b = e.target.closest("[data-ak]"); if (!b) return; var k = b.getAttribute("data-ak");
      if (k === "close") return closeAsk();
      if (k === "chip") { $("efAskInput").value = b.textContent.trim(); syncAsk(); return submitAsk(); }
      if (k === "send") return submitAsk();
    });
    var inp = s.querySelector("#efAskInput");
    inp.addEventListener("input", function () { inp.style.height = "auto"; inp.style.height = Math.min(110, inp.scrollHeight) + "px"; syncAsk(); });
    inp.addEventListener("keydown", function (e) { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submitAsk(); } });
    reg("ask", s, closeAsk);
    return s;
  }
  function syncAsk() { var i = $("efAskInput"), b = $("efAskSend"); if (b && i) b.disabled = !i.value.trim(); }
  function closeAsk() { var s = $("efAsk"); if (s) s.classList.remove("show"); if ($("efAskInput")) $("efAskInput").blur(); }
  var cur = null;
  function openAsk(m, row, container, cfg) {
    if (!me()) { say("Log in to use Eagle."); return; }
    cur = { m: m, container: (cfg && cfg.scroller) || container, id: String(m.id || (row && row.dataset && row.dataset.messageId) || "") };
    if (!cur.id) return;
    var s = askSheet(); $("efAskQuote").textContent = String(m.text || "").slice(0, 220); $("efAskInput").value = ""; $("efAskInput").style.height = "auto"; syncAsk();
    requestAnimationFrame(function () { s.classList.add("show"); setTimeout(function () { try { $("efAskInput").focus(); } catch (e) {} }, 220); });
  }
  function rowFor(id, container) {
    return container.querySelector('[data-message-id="' + (window.CSS && CSS.escape ? CSS.escape(id) : id) + '"]');
  }
  function md(t) {
    var s = esc(t);
    s = s.replace(/`([^`\n]+)`/g, "<code>$1</code>").replace(/\*\*([^*\n]+)\*\*/g, "<b>$1</b>").replace(/^\s*[-*]\s+(.+)$/gm, "\u2022 $1");
    return s.replace(/\n/g, "<br>");
  }
  function cardHtml(rec) {
    var h = '<div class="ef-ask-top"><span class="ef-ask-av sm">' + EAGLE_MARK + '</span><b>Eagle</b><i>Only you can see this</i><button type="button" class="ef-ask-x" data-ak2="dismiss" aria-label="Remove">' + icon("x", 14) + '</button></div>';
    rec.thread.forEach(function (t, i) {
      h += '<div class="ef-ask-q">' + esc(t.q) + '</div>';
      if (t.pending) h += '<div class="ef-ask-a"><span class="ef-dots"><i></i><i></i><i></i></span></div>';
      else if (t.err) h += '<div class="ef-ask-a err">' + esc(t.err) + ' <button type="button" class="ef-ask-link" data-ak2="retry" data-i="' + i + '">Try again</button></div>';
      else h += '<div class="ef-ask-a">' + md(t.a) + '</div>';
    });
    if (!rec.thread.some(function (t) { return t.pending; })) h += '<button type="button" class="ef-ask-link more" data-ak2="more">Ask a follow-up</button>';
    return h;
  }
  function paintCards(container) {
    Object.keys(ASK).forEach(function (id) {
      var rec = ASK[id]; if (!rec || rec.container !== container) return;
      var row = rowFor(id, container); if (!row) return;
      var card = container.querySelector('.ef-ask[data-for="' + id + '"]');
      if (!card) { card = document.createElement("div"); card.className = "ef-ask"; card.setAttribute("data-for", id); row.insertAdjacentElement("afterend", card); }
      else if (card.previousElementSibling !== row) row.insertAdjacentElement("afterend", card);
      var html = cardHtml(rec); if (card.__html !== html) { card.innerHTML = html; card.__html = html; }
    });
  }
  var watched = [];
  function watch(container) {
    if (watched.indexOf(container) >= 0) return; watched.push(container);
    var busy = false;
    new MutationObserver(function () {
      if (busy) return; busy = true;
      Promise.resolve().then(function () { try { paintCards(container); } catch (e) {} busy = false; });
    }).observe(container, { childList: true, subtree: true });
    container.addEventListener("click", function (e) {
      var b = e.target.closest("[data-ak2]"); if (!b) return; var card = b.closest(".ef-ask"); if (!card) return; var id = card.getAttribute("data-for"), rec = ASK[id]; if (!rec) return;
      var k = b.getAttribute("data-ak2");
      if (k === "dismiss") { delete ASK[id]; card.remove(); return; }
      if (k === "more") { cur = { m: rec.msg, container: container, id: id }; var s = askSheet(); $("efAskQuote").textContent = String(rec.msg.text || "").slice(0, 220); $("efAskInput").value = ""; syncAsk(); requestAnimationFrame(function () { s.classList.add("show"); setTimeout(function () { try { $("efAskInput").focus(); } catch (er) {} }, 220); }); return; }
      if (k === "retry") { var i = +b.getAttribute("data-i"); var t = rec.thread[i]; if (t) { t.err = null; t.pending = true; paintCards(container); runAsk(rec, i); } }
    });
    /* tapping a shared post inside a chat opens it */
  }
  function submitAsk() {
    var q = ($("efAskInput").value || "").trim(); if (!q || !cur) return;
    var id = cur.id, container = cur.container, m = cur.m; closeAsk();
    var rec = ASK[id]; if (!rec) rec = ASK[id] = { msg: m, container: container, thread: [] };
    rec.container = container; watch(container);
    rec.thread.push({ q: q, pending: true }); paintCards(container);
    var card = container.querySelector('.ef-ask[data-for="' + id + '"]');
    if (card) setTimeout(function () { try { card.scrollIntoView({ block: "nearest", behavior: "smooth" }); } catch (e) {} }, 60);
    runAsk(rec, rec.thread.length - 1);
  }
  async function runAsk(rec, idx) {
    var t = rec.thread[idx], container = rec.container;
    var msgs = [{ role: "user", text: 'I am reading this message in a chat: "' + String(rec.msg.text || "").slice(0, 900) + '"\nAnswer my questions about it. Keep answers short (3-5 sentences) unless I ask for more.' },
      { role: "model", text: "Understood. What would you like to know about that message?" }];
    for (var i = 0; i <= idx; i++) { var x = rec.thread[i]; if (i < idx && !x.a) continue; msgs.push({ role: "user", text: x.q }); if (i < idx) msgs.push({ role: "model", text: x.a }); }
    var ctrl = new AbortController(), timer = setTimeout(function () { ctrl.abort(); }, 45000);
    try {
      var tok = ""; try { var ss = await sb().auth.getSession(); tok = (ss && ss.data && ss.data.session && ss.data.session.access_token) || ""; } catch (e) {}
      var res = await fetch("/api/eagle", { method: "POST", headers: { "Content-Type": "application/json", "Authorization": "Bearer " + tok }, body: JSON.stringify({ messages: msgs }), signal: ctrl.signal });
      var data = {}; try { data = await res.json(); } catch (e) {}
      t.pending = false;
      if (res.ok && data.reply) { t.a = String(data.reply); t.err = null; } else { t.err = (data && data.error) || "Eagle could not answer right now."; }
    } catch (e) { t.pending = false; t.err = "Eagle could not answer right now."; }
    clearTimeout(timer); paintCards(container);
  }

  /* shared posts inside chats: open them on tap */
  var SHARE_RE = /(?:#share~|api\/share\?t=)(\w+)(?:~|&id=)([\w-]+)/;
  function markShares(root) {
    root.querySelectorAll(".msg-bubble,.nm-bubble").forEach(function (b) {
      if (b.__sh) return; var m = SHARE_RE.exec(b.textContent || ""); b.__sh = 1;
      if (m) { b.classList.add("ef-has-share"); b.setAttribute("data-share", m[1] + "~" + m[2]); }
    });
  }
  new MutationObserver(function (list) {
    list.forEach(function (r) { r.addedNodes.forEach(function (n) { if (n.nodeType === 1) { if (n.matches && n.matches(".msg-row,.nm-row")) markShares(n); else if (n.querySelectorAll) markShares(n); } }); });
  }).observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest(".ef-has-share"); if (!b) return;
    if (e.target.closest("a,button,img")) return;
    var parts = (b.getAttribute("data-share") || "").split("~"); if (parts.length < 2) return;
    try { if (typeof closeChat === "function") closeChat(); } catch (er) {}
    var net = document.querySelector(".nw-chat.show,.nw-page.show"); if (net) { net.classList.remove("show"); document.documentElement.classList.remove("nw-lock"); }
    setTimeout(function () { openShared(parts[0], parts[1]); }, 250);
  });
  function openShared(type, id) {
    if (window.efOpenShared) { window.efOpenShared(type, id); return; }   /* UPDATE 29: open the preview screen */
    if (type === "profile") { try { viewProfile(id); } catch (e) {} return; }
    try { showPage("explore"); } catch (e) {}
    var tries = 0, iv = setInterval(function () {
      var n = [].slice.call(document.querySelectorAll("#exploreGrid [data-content-key]")).filter(function (x) { return x.dataset.contentKey === type + ":" + id; })[0];
      if (n) { clearInterval(iv); n.scrollIntoView({ behavior: "smooth", block: "center" }); n.classList.add("notification-target-highlight"); setTimeout(function () { n.classList.remove("notification-target-highlight"); }, 1800); }
      else if (++tries > 14) { clearInterval(iv); say("That item may have been removed."); }
    }, 250);
  }
  window.addEventListener("hashchange", function () {
    var m = /^#share~(\w+)~([\w-]+)$/.exec(location.hash || ""); if (m) openShared(m[1], m[2]);
  });

  /* =========================================================
     5. SIDE MENU: account card at the top
     ========================================================= */
  function paintDrawerUser() {
    var d = $("drawer"); if (!d) return;
    var head = d.querySelector(".drawer-head"); if (!head) return;
    var box = d.querySelector(".ef-duser");
    if (!box) { box = document.createElement("div"); box.className = "ef-duser"; head.insertAdjacentElement("afterend", box); }
    var u = me(), html;
    if (u) {
      var p = null; try { (typeof dbPeople !== "undefined" ? dbPeople : []).forEach(function (x) { if (x && x.id === u.id) p = x; }); } catch (e) {}
      var name = (p && p.name) || (u.user_metadata && (u.user_metadata.name || u.user_metadata.full_name)) || String(u.email || "Member").split("@")[0];
      var ini = esc(String(name).split(/\s+/).map(function (x) { return x[0]; }).join("").slice(0, 2).toUpperCase());
      html = '<button type="button" class="ef-duser-card" data-page="profile"><span class="ef-duser-av">' + (p && p.avatar_url ? '<img src="' + esc(p.avatar_url) + '" alt="">' : ini) + '</span><span class="ef-duser-t"><b>' + esc(name) + '</b><i>View your profile</i></span></button>';
    } else {
      html = '<div class="ef-duser-out"><b>Join the community</b><span>Share ideas, meet founders and join networks.</span><button type="button" class="btn primary small" data-action="openLogin">Log in or sign up</button></div>';
    }
    if (box.__html !== html) { box.innerHTML = html; box.__html = html; }
  }
  setInterval(paintDrawerUser, 1200);
  document.addEventListener("click", function (e) { if (e.target.closest && e.target.closest('[data-action="openMenu"]')) paintDrawerUser(); }, true);

  /* =========================================================
     6. GUIDE AFTER SIGN-UP
     ========================================================= */
  function wrapTrack() {
    var o = window.efTrackEvent; if (typeof o !== "function" || o.__u9) return;
    var w = function (name) { try { if (name === "sign_up") localStorage.setItem("ef_show_guide", "1"); } catch (e) {} return o.apply(this, arguments); };
    w.__u9 = true; window.efTrackEvent = w;
  }
  wrapTrack(); window.addEventListener("load", wrapTrack);
  setInterval(function () {
    try {
      if (localStorage.getItem("ef_show_guide") !== "1" || !me()) return;
      var su = $("signupModal"); if (su && su.classList.contains("show")) return;
      if ($("efOnboard") || !window.efShowOnboarding) return;
      localStorage.removeItem("ef_show_guide"); window.efShowOnboarding();
    } catch (e) {}
  }, 800);

  /* =========================================================
     7. TAB BAR ALWAYS TAPPABLE + login / edit-profile screens join the Back button
     ========================================================= */
  (function () {
    var root = document.documentElement, vv = window.visualViewport, vmax = vv ? vv.height : window.innerHeight, lastTyping = 0;
    function isText(el) {
      if (!el || !el.tagName) return false; var t = el.tagName.toLowerCase();
      if (t === "textarea") return true; if (t !== "input") return false;
      return !/^(checkbox|radio|file|button|submit|range|color|hidden)$/i.test(el.type || "text");
    }
    function kbOpen() { var h = vv ? vv.height : window.innerHeight; if (h > vmax) vmax = h; return h < vmax - 110; }
    /* the tab bar hides while the keyboard is up. Android Chrome does not "blur" the box when the keyboard is dismissed,
       which left the bar hidden and untappable - bring it back whenever the keyboard is gone or the box is gone. */
    function fixTabBar() {
      if (!root.classList.contains("ef-typing")) return;
      var a = document.activeElement;
      if (!isText(a) || !a.offsetParent) { root.classList.remove("ef-typing"); return; }
      if (vv && Date.now() - lastTyping > 900 && !kbOpen()) root.classList.remove("ef-typing");
    }
    document.addEventListener("focusin", function (e) { if (isText(e.target)) lastTyping = Date.now(); }, true);
    document.addEventListener("input", function () { lastTyping = Date.now(); }, true);
    if (vv) vv.addEventListener("resize", function () {
      var open = kbOpen();
      setTimeout(function () {
        var a = document.activeElement;
        if (open && isText(a) && a.offsetParent) root.classList.add("ef-typing"); else fixTabBar();
      }, 160);
    });
    setInterval(fixTabBar, 600);
    window.addEventListener("pageshow", fixTabBar);
    document.addEventListener("visibilitychange", function () { if (document.visibilityState === "visible") fixTabBar(); });
  })();
  /* phone Back closes the login / sign-up / edit-profile screens instead of leaving them behind */
  function regAuthScreens() {
    if (typeof window.efRegisterOverlay !== "function" || window.__efAuthReg) return; window.__efAuthReg = true;
    [["login", "loginModal"], ["signup", "signupModal"]].forEach(function (p) {
      var el = $(p[1]); if (el) { try { window.efRegisterOverlay(p[0], el, function () { el.classList.remove("show"); }); } catch (e) {} }
    });
  }
  regAuthScreens(); window.addEventListener("load", regAuthScreens);
})();
