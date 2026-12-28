/* =========================================================
   EliteFounders - FOUNDER NETWORKS (group chats)
   - PUBLIC network : anyone can read the chat, join, then chat.
   - PRIVATE network: only members can see / chat; people join by invitation.
   Needs the one-time SQL in supabase/founder-networks.sql.
   Additive: uses only its own tables and its own screens.
   ========================================================= */
(function () {
  "use strict";
  if (window.__efNetworks) return; window.__efNetworks = true;
  var K = window.efChatKit;

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function db() { try { return efSupabase || null; } catch (e) { return null; } }
  function me() { try { return currentUser || null; } catch (e) { return null; } }
  function say(t) { try { toast(t); } catch (e) {} }
  function uuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function (c) { var r = Math.random() * 16 | 0; return (c === "x" ? r : (r & 3 | 8)).toString(16); });
  }
  function isSetupError(err) {
    var m = String((err && (err.message || err.details)) || ""), c = String((err && err.code) || "");
    return /42P01|PGRST205|PGRST202|42883/.test(c) || /does not exist|schema cache|Could not find the/i.test(m);
  }
  function isPermError(err) { return /42501/.test(String((err && err.code) || "")) || /permission denied|row-level security|violates row/i.test(String((err && err.message) || "")); }
  /* shows the real reason (and logs it) so problems can be diagnosed from the toast */
  function why(err) {
    try { console.error("Founder Networks:", err); } catch (e) {}
    var m = String((err && (err.message || err.details)) || "").replace(/\s+/g, " ").trim();
    if (isPermError(err)) return " - database permission missing (run the GRANT lines in founder-networks.sql)";
    return m ? " (" + m.slice(0, 110) + ")" : "";
  }
  var SETUP_MSG = "Founder Networks needs a one-time database setup. Run supabase/founder-networks.sql in Supabase.";
  var root = document.documentElement;
  var IMG_BUCKET = "network-images", MAX_PICK = 15 * 1024 * 1024, MAX_EDGE = 1280, QUALITY = 0.8;
  var IMG_PATH_OK = /^[0-9A-Za-z_-]{1,64}\/[0-9A-Za-z._-]+$/;

  var ICON = {
    back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>',
    plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
    info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></svg>',
    send: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M3.4 20.4 21 12 3.4 3.6 3.3 10l12.6 2-12.6 2z"/></svg>',
    lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="9" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
    globe: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg>',
    net: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3.2"/><circle cx="17" cy="9.5" r="2.4"/><path d="M3 19c.6-3.2 3-5 6-5s5.4 1.8 6 5M15.5 14.4c2.6-.2 4.6 1.2 5.5 4"/></svg>',
    image: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="1.8"/><path d="m21 16-5-5-8 8"/></svg>',
    x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>'
  };

  /* ---------- state ---------- */
  var S = { tab: "discover", q: "", joined: new Set(), cur: null, member: false, role: null, msgs: new Map(), order: [], chan: null,
            reply: null, edit: null, oldest: null, hasMore: false, invCount: 0 };
  var P = {};   /* profile cache */
  var built = false, listEl, tabsEl, chatEl, msgsEl, inputEl, sendEl, joinBar, composerEl, bannerEl;

  async function loadProfiles(ids) {
    var need = Array.from(new Set(ids)).filter(function (id) { return id && !P[id]; });
    if (!need.length || !db()) return;
    var r = await db().from("profiles").select("id,name,avatar_url").in("id", need);
    (r.data || []).forEach(function (p) { P[p.id] = p; });
    need.forEach(function (id) { if (!P[id]) P[id] = { id: id, name: "Member" }; });
  }
  function nameOf(id) { var u = me(); if (u && id === u.id) return "You"; return (P[id] && P[id].name) || "Member"; }
  function personAva(id) {
    var p = P[id] || {};
    return p.avatar_url ? '<img src="' + esc(p.avatar_url) + '" alt="" loading="lazy">' : esc(String(p.name || "?").slice(0, 1).toUpperCase());
  }
  function netAva(n) {
    var h = 0, s = String(n.name || "?"); for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360;
    return '<span class="nw-ava" style="background:' + ["#1f6f54", "#c2542d", "#3f5f7a", "#6b5b3e", "#4d6b5a", "#8a4b38"][h % 6] + '">' + esc(s.trim().slice(0, 1).toUpperCase()) +
      (n.type === "private" ? '<i class="nw-ava-lock">' + ICON.lock + "</i>" : "") + "</span>";
  }
  function time(ts) { try { return new Date(ts).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }); } catch (e) { return ""; } }
  function ago(ts) {
    var d = (Date.now() - new Date(ts).getTime()) / 1000;
    if (d < 60) return "now"; if (d < 3600) return Math.floor(d / 60) + "m"; if (d < 86400) return Math.floor(d / 3600) + "h";
    if (d < 604800) return Math.floor(d / 86400) + "d"; return new Date(ts).toLocaleDateString([], { month: "short", day: "numeric" });
  }
  function readAt(id) { try { return localStorage.getItem("ef_nw_read_" + id) || ""; } catch (e) { return ""; } }
  function askClear() {
    var net = S.cur; if (!net || !me()) return;
    if (!window.ef37 || !window.ef37.confirmSheet || !window.efChatClear) { say("Please try again in a moment"); return; }
    window.ef37.confirmSheet({ title: "Clear this chat?", text: "Messages are removed from your screen only. Everyone else keeps theirs.", ok: "Clear chat", danger: true, onOk: async function () {
      var at = await window.efChatClear.save("network", net.id);
      if (!at) { say("Could not clear the chat. Please try again."); return; }
      S.msgs.clear(); S.order = []; S.hasMore = false; renderAll(); markRead(net.id); say("Chat cleared");
    } });
  }
  function markRead(id) { try { localStorage.setItem("ef_nw_read_" + id, new Date().toISOString()); } catch (e) {} scheduleAlerts(250); }
  /* messages from before this device first ran the alerts never count as new, so a fresh login does not light up every network */
  var BASE = null;
  function base() {
    if (BASE) return BASE;
    try { BASE = localStorage.getItem("ef_nw_base"); } catch (e) {}
    if (!BASE) { BASE = new Date().toISOString(); try { localStorage.setItem("ef_nw_base", BASE); } catch (e) {} }
    return BASE;
  }
  function marker(id) { var r = readAt(id), b = base(); return r && new Date(r) > new Date(b) ? r : b; }
  function isNew(id, m, uid) { return !!(m && !m.deleted_at && m.sender_id !== uid && new Date(m.created_at) > new Date(marker(id))); }
  /* how many unread messages each network has (messages from other people, newer than when this phone last opened that network) */
  async function countUnread(ids, uid) {
    var out = {}, c = db(); if (!c || !ids.length) return out;
    await Promise.all(ids.slice(0, 40).map(async function (id) {
      try {
        var r = await c.from("network_messages").select("id", { count: "exact", head: true }).eq("network_id", id).neq("sender_id", uid).is("deleted_at", null).gt("created_at", marker(id));
        if (!r.error) out[id] = r.count || 0;
      } catch (e) {}
    }));
    return out;
  }
  function badgeText(n) { return n > 99 ? "99+" : String(n); }
  function snippet(m) { if (!m) return "Original message unavailable"; if (m.deleted_at) return "Message deleted"; if (m.image_path && !m.text) return "Photo"; if (m.file_path && !m.text) return "Document: " + String(m.file_name || "").slice(0, 40); return String(m.text || "").replace(/\s+/g, " ").trim().slice(0, 90) || "…"; }

  /* =========================================================
     BUILD SCREENS (once)
     ========================================================= */
  function build() {
    if (built) return; built = true;
    var page = document.createElement("div");
    page.className = "nw-page"; page.id = "efNet"; page.setAttribute("role", "dialog"); page.setAttribute("aria-label", "Founder Networks");
    page.innerHTML =
      '<div class="nw-shell">' +
        '<div class="nw-head"><button type="button" class="nw-ib" data-nw="close" aria-label="Back">' + ICON.back + '</button>' +
          '<div class="nw-title"><b>Founder Networks</b><span>Group chats for builders</span></div>' +
          '<button type="button" class="nw-create-btn" data-nw="create">' + ICON.plus + '<span>Create</span></button></div>' +
        '<div class="nw-tabs" id="nwTabs"><button type="button" data-tab="discover" class="on">Discover</button><button type="button" data-tab="mine">My networks</button><button type="button" data-tab="invites">Invites<i class="nw-badge" hidden></i></button></div>' +
        '<div class="nw-search" id="nwSearch"><input id="nwQ" type="search" placeholder="Search public networks" autocomplete="off" aria-label="Search networks"></div>' +
        '<div class="nw-list" id="nwList" aria-live="polite"></div>' +
      '</div>';
    document.body.appendChild(page);
    listEl = $("nwList"); tabsEl = $("nwTabs");

    var chat = document.createElement("div");
    chat.className = "nw-chat"; chat.id = "efNetChat"; chat.setAttribute("role", "dialog"); chat.setAttribute("aria-label", "Network chat");
    chat.innerHTML =
      '<div class="nw-shell">' +
        '<div class="nw-chead"><button type="button" class="nw-ib" data-nw="chat-back" aria-label="Back">' + ICON.back + '</button>' +
          '<button type="button" class="nw-ctitle" data-nw="info" aria-label="Network info"><span id="nwCAva"></span><span class="nw-ctext"><b id="nwCName"></b><small id="nwCMeta"></small></span></button>' +
          '<button type="button" class="nw-ib" data-nw="clear" aria-label="Clear chat"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13M10 11v6M14 11v6"/></svg></button>' +
          '<button type="button" class="nw-ib" data-nw="info" aria-label="Network info">' + ICON.info + '</button></div>' +
        '<div class="nw-msgs" id="nwMsgs" aria-live="polite"></div>' +
        '<div class="nw-banner" id="nwBanner" hidden><div class="nw-banner-text"><b></b><span></span></div><button type="button" class="nw-banner-x" aria-label="Cancel">' + ICON.x + '</button></div>' +
        '<div class="nw-composer" id="nwComposer">' +
          '<button type="button" class="nw-attach ef-plus" id="nwAttach" data-plus="nw" aria-label="Add photo, poll or document" aria-haspopup="menu" aria-expanded="false"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></button><input type="file" id="nwPhoto" accept="image/*" multiple hidden><input type="file" id="nwDoc" hidden>' +
          '<textarea id="nwInput" rows="1" maxlength="4000" placeholder="Message the network…" aria-label="Message" enterkeyhint="send"></textarea>' +
          '<button type="button" class="nw-send" id="nwSend" aria-label="Send" disabled>' + ICON.send + '</button>' +
        '</div>' +
        '<div class="nw-joinbar" id="nwJoin" hidden><span id="nwJoinText">Join this network to chat</span><button type="button" class="nw-join-btn" data-nw="join-current">Join</button></div>' +
      '</div>';
    document.body.appendChild(chat);
    if (typeof window.efRegisterOverlay === "function") { try { window.efRegisterOverlay("netlist", page, closeList); window.efRegisterOverlay("netchat", chat, closeChat); } catch (er) {} }
    chatEl = chat; msgsEl = $("nwMsgs"); inputEl = $("nwInput"); sendEl = $("nwSend"); composerEl = $("nwComposer"); joinBar = $("nwJoin"); bannerEl = $("nwBanner");

    /* page events */
    page.addEventListener("click", onPageClick);
    page.addEventListener("keydown", function (e) { if ((e.key === "Enter" || e.key === " ") && e.target.classList && (e.target.classList.contains("nw-card") || e.target.classList.contains("nw-row"))) { e.preventDefault(); openFromCard(e.target); } });
    $("nwQ").addEventListener("input", debounce(function () { S.q = $("nwQ").value; if (S.tab === "discover") loadTab(); }, 280));
    tabsEl.addEventListener("click", function (e) { var b = e.target.closest("[data-tab]"); if (b) setTab(b.getAttribute("data-tab")); });

    /* chat events */
    chat.addEventListener("click", function (e) {
      var a = e.target.closest("[data-nw]");
      if (a) { var k = a.getAttribute("data-nw"); if (k === "chat-back") closeChat(); else if (k === "info") openInfo(); else if (k === "clear") askClear(); else if (k === "join-current") joinCurrent(); return; }
      var q = e.target.closest(".nm-quote"); if (q) jumpTo(q.getAttribute("data-reply-id"));
      var more = e.target.closest("[data-more]"); if (more) loadEarlier();
    });
    bannerEl.querySelector("button").addEventListener("click", function () { clearMode(true); });
    sendEl.addEventListener("mousedown", function (e) { e.preventDefault(); });      /* keep the keyboard open */
    sendEl.addEventListener("click", function () { send(); });
    inputEl.addEventListener("input", function () {
      grow(); sendEl.disabled = !inputEl.value.trim();
      if (S.member) { if (inputEl.value.trim()) K.typing.ping(); else K.typing.stop(); }
    });
    inputEl.addEventListener("blur", function () { K.typing.stop(); });
    inputEl.addEventListener("keydown", function (e) {
      if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); }
    });
    $("nwAttach").addEventListener("mousedown", function (e) { e.preventDefault(); });
    $("nwAttach").addEventListener("click", function () {
      if (!me()) { say("Please sign in to send photos"); try { openLogin(); } catch (e) {} return; }
      if (!S.member) { say("Join this network to send photos or documents"); return; }
      if (window.efPlusMenu) window.efPlusMenu.open($("nwAttach"), "nw"); else $("nwPhoto").click();
    });
    if (window.efDocs) $("nwDoc").setAttribute("accept", window.efDocs.ACCEPT);
    $("nwDoc").addEventListener("change", function (e) { var f = (e.target.files || [])[0]; e.target.value = ""; if (f) sendDocument(f); });
    $("nwPhoto").addEventListener("change", async function (e) { var list = Array.prototype.slice.call(e.target.files || [], 0, 10); e.target.value = ""; for (var i = 0; i < list.length; i++) { if (list.length > 1) say("Sending photo " + (i + 1) + " of " + list.length + "…"); await sendPhoto(list[i]); } });
    msgsEl.addEventListener("click", function (e) { var im = e.target.closest("img.nm-img"); if (im && im.getAttribute("src")) openViewer(im.getAttribute("src")); });

    K.bind(msgsEl, {
      rowSel: ".nm-row", bubbleSel: ".nm-bubble", scroller: msgsEl,
      getMessage: function (row) { return S.msgs.get(row.dataset.messageId) || null; },
      isMine: function (m) { var u = me(); return !!u && m.sender_id === u.id; },
      actionsFor: function (m) {
        if (!m || m.deleted_at || m._pending) return [];
        var u = me(), mine = !!u && m.sender_id === u.id, a = [];
        if (S.member) a.push({ id: "reply", label: "Reply", icon: "reply" });
        if (m.text) a.push({ id: "copy", label: "Copy", icon: "copy" });
        if (mine && m.text && !m.image_path && !m.file_path) a.push({ id: "edit", label: "Edit", icon: "edit" });
        if (mine) a.push({ id: "unsend", label: "Unsend", icon: "unsend", danger: true, confirm: "Unsend this message for everyone? This can't be undone." });
        if (!mine && S.role === "owner") a.push({ id: "remove", label: "Remove message", icon: "trash", danger: true, confirm: "Remove this message for everyone in the network?" });
        a.push({ id: "delete", label: "Delete", icon: "trash", danger: true });
        return a;
      },
      onAction: onMsgAction,
      onReply: function (m) { if (S.member && !m.deleted_at && !m._pending) startReply(m); }
    });
    K.typing.stickLast(msgsEl);

    /* keyboard-aware height (iPhone does not shrink the page by itself) */
    if (window.visualViewport) {
      var fit = function () {
        if (!chatEl.classList.contains("show")) return;
        chatEl.style.height = window.visualViewport.height + "px"; chatEl.style.top = window.visualViewport.offsetTop + "px";
      };
      window.visualViewport.addEventListener("resize", fit, { passive: true });
      window.visualViewport.addEventListener("scroll", fit, { passive: true });
    }
    document.addEventListener("keydown", function (e) {
      if (e.key !== "Escape") return;
      if (pv && pv.classList.contains("show")) closeViewer(); else if ($("nwDialog")) closeDialog(); else if (chatEl.classList.contains("show")) closeChat(); else if (page.classList.contains("show")) closeList();
    });
    window.addEventListener("popstate", function () { if ($("nwDialog")) closeDialog(); else if (chatEl.classList.contains("show")) closeChat(); else if (page.classList.contains("show")) closeList(); });
  }
  function debounce(fn, ms) { var t; return function () { clearTimeout(t); t = setTimeout(fn, ms); }; }
  function grow() { inputEl.style.height = "auto"; inputEl.style.height = Math.min(inputEl.scrollHeight, 120) + "px"; }
  function lock() { root.classList.toggle("nw-lock", !!(document.querySelector(".nw-page.show,.nw-chat.show"))); }

  /* =========================================================
     LIST SCREEN
     ========================================================= */
  async function openList() {
    build();
    try { if (typeof closeMenu === "function") closeMenu(); } catch (e) {}
    $("efNet").classList.add("show"); lock();
    if (S.tab === "discover" && me() && AL.nets.length && !S.pickedTab) S.tab = "mine";   /* something new in your networks: show them first */
    setTab(S.tab, true);
    refreshInviteBadge();
  }
  function closeList() { var p = $("efNet"); if (p) p.classList.remove("show"); lock(); refreshInviteBadge(); }
  function setTab(t, keep) {
    S.tab = t; if (!keep) S.pickedTab = true;
    tabsEl.querySelectorAll("[data-tab]").forEach(function (b) { b.classList.toggle("on", b.getAttribute("data-tab") === t); });
    $("nwSearch").style.display = t === "discover" ? "" : "none";
    loadTab();
  }
  function skeleton() { return '<div class="nw-skel"><i></i><i></i><i></i></div>'; }
  function empty(icon, title, text, btn) {
    return '<div class="nw-empty"><span>' + icon + "</span><strong>" + esc(title) + "</strong><p>" + esc(text) + "</p>" + (btn || "") + "</div>";
  }
  var tabTok = 0;
  function paint(h) { var t = document.createElement("template"); t.innerHTML = h; if (t.innerHTML !== listEl.innerHTML) listEl.innerHTML = h; }
  async function loadTab(quiet) {
    var tab = S.tab, k = "ef_nw_" + tab + "_" + ((me() || {}).id || ""), c = null;
    try { c = !S.q && localStorage.getItem(k); } catch (e) {}
    if (c && quiet !== true) { listEl.innerHTML = c; quiet = true; }
    var p = loadTab0(quiet);   /* show the last list at once, then refresh */
    await p;
    try { if (!S.q && S.tab === tab && !listEl.querySelector(".nw-skel,.nw-empty")) localStorage.setItem(k, listEl.innerHTML); } catch (e) {}
  }
  async function loadTab0(quiet) {
    var tab = S.tab, tok = ++tabTok, u = me();
    if (!db()) { listEl.innerHTML = empty(efIcon("offline",30), "Offline", "Could not reach the server. Check your connection."); return; }
    if (quiet !== true) listEl.innerHTML = skeleton();
    try {
      if (tab === "discover") {
        var q = (S.q || "").trim().replace(/[%_,()]/g, "");
        var req = db().from("networks").select("*").eq("type", "public").order("created_at", { ascending: false }).limit(60);
        if (q) req = req.ilike("name", "%" + q + "%");
        var r = await req; if (tok !== tabTok) return;
        if (r.error) throw r.error;
        var nets = r.data || [];
        if (u) await loadJoined();
        var counts = await memberCounts(nets.map(function (n) { return n.id; }));
        if (tok !== tabTok) return;
        paint(nets.length ? nets.map(function (n) {
          return cardHtml(n, { count: counts[n.id], joined: S.joined.has(n.id), discover: true });
        }).join("") : empty(efIcon("globe",30), q ? "No networks found" : "No public networks yet", q ? "Try a different name." : "Be the first - create a network for builders like you.", '<button type="button" class="nw-primary" data-nw="create">Create a network</button>'));
      } else if (!u) {
        listEl.innerHTML = empty(efIcon("lock",30), "Sign in to continue", tab === "mine" ? "Your networks will appear here." : "Invitations to private networks appear here.", '<button type="button" class="nw-primary" data-nw="login">Sign in</button>');
      } else if (tab === "mine") {
        var mem = await db().from("network_members").select("network_id").eq("user_id", u.id); if (tok !== tabTok) return;
        if (mem.error) throw mem.error;
        var ids = (mem.data || []).map(function (x) { return x.network_id; });
        S.joined = new Set(ids);
        if (!ids.length) { listEl.innerHTML = empty(efIcon("comment",30), "No networks yet", "Join a public network or create your own.", '<button type="button" class="nw-primary" data-nw="create">Create a network</button>'); return; }
        var res = await Promise.all([
          db().from("networks").select("*").in("id", ids),
          db().from("network_messages").select("network_id,sender_id,text,image_path,file_path,created_at,deleted_at").in("network_id", ids).order("created_at", { ascending: false }).limit(Math.min(400, ids.length * 25)),
          memberCounts(ids)
        ]);
        if (tok !== tabTok) return;
        var list = res[0].data || [], latest = {};
        (res[1].data || []).forEach(function (m) { var ca = window.efChatClear ? window.efChatClear.at("network", m.network_id) : null; if (ca && m.created_at <= ca) return; if (!latest[m.network_id]) latest[m.network_id] = m; });
        await loadProfiles(Object.keys(latest).map(function (k) { return latest[k].sender_id; }));
        list.sort(function (a, b) { return new Date((latest[b.id] || b).created_at) - new Date((latest[a.id] || a).created_at); });
        var withNew = list.filter(function (n) { return isNew(n.id, latest[n.id], u.id); }).map(function (n) { return n.id; });
        var unreadBy = withNew.length ? await countUnread(withNew, u.id) : {};
        if (tok !== tabTok) return;
        var top = listEl.scrollTop;
        paint(list.map(function (n) {
          var l = latest[n.id], unread = isNew(n.id, l, u.id);
          return cardHtml(n, { count: res[2][n.id], latest: l, unread: unread, unreadN: unread ? Math.max(1, unreadBy[n.id] || 1) : 0, mine: true });
        }).join(""));
        if (quiet === true && top) listEl.scrollTop = top;
      } else {
        var inv = await db().from("network_invites").select("*").eq("invited_user_id", u.id).eq("status", "pending").order("created_at", { ascending: false }); if (tok !== tabTok) return;
        if (inv.error) throw inv.error;
        var invs = inv.data || []; setBadge(invs.length);
        if (!invs.length) { listEl.innerHTML = empty(efIcon("mail",30), "No invitations", "When someone invites you to a private network, it shows up here."); return; }
        var nr = await db().from("networks").select("*").in("id", invs.map(function (i) { return i.network_id; }));
        await loadProfiles(invs.map(function (i) { return i.invited_by; }));
        if (tok !== tabTok) return;
        var byId = {}; (nr.data || []).forEach(function (n) { byId[n.id] = n; });
        listEl.innerHTML = invs.map(function (i) { var n = byId[i.network_id]; return n ? cardHtml(n, { invite: i }) : ""; }).join("");
      }
    } catch (err) {
      if (tok !== tabTok) return;
      listEl.innerHTML = isSetupError(err) ? empty(efIcon("tool",30), "One-time setup needed", SETUP_MSG) : empty(efIcon("alert",30), "Could not load", "Please try again in a moment.", '<button type="button" class="nw-primary" data-nw="retry">Try again</button>');
    }
  }
  async function loadJoined() {
    var u = me(); if (!u) { S.joined = new Set(); return; }
    var r = await db().from("network_members").select("network_id").eq("user_id", u.id);
    S.joined = new Set((r.data || []).map(function (x) { return x.network_id; }));
  }
  async function memberCounts(ids) {
    var out = {}; if (!ids.length) return out;
    try { var r = await db().rpc("network_member_counts", { ids: ids }); (r.data || []).forEach(function (x) { out[x.network_id] = Number(x.n); }); } catch (e) {}
    return out;
  }
  /* Every network is a row like in Messages: round photo, name, last message, time and the unread count on the right */
  function netAvaRound(n) {
    var h = 0, nm = String(n.name || "?"); for (var i = 0; i < nm.length; i++) h = (h * 31 + nm.charCodeAt(i)) >>> 0;
    return '<span class="nw-ava nw-ava-round" style="background:' + ["#1f6f54", "#c2542d", "#3f5f7a", "#6b5b3e", "#4d6b5a", "#8a4b38"][h % 6] + '">' + esc(nm.trim().slice(0, 1).toUpperCase()) +
      (n.type === "private" ? '<i class="nw-ava-lock">' + ICON.lock + "</i>" : "") + "</span>";
  }
  function cardHtml(n, o) {
    var count = o.count != null ? o.count + (o.count === 1 ? " member" : " members") : "";
    var sub = "", trail = "", u = me();
    if (o.latest) {
      var l = o.latest, who = (u && l.sender_id === u.id) ? "You" : String(nameOf(l.sender_id)).split(/\s+/)[0];
      var body = l.deleted_at ? "Message deleted" : (l.image_path && !l.text ? "Sent a photo" : l.file_path && !l.text ? "Sent a document" : String(l.text || "").replace(/\s+/g, " ").trim().slice(0, 80));
      sub = l.deleted_at ? body : who + ": " + body;
      trail = '<time>' + esc(ago(l.created_at)) + '</time>' + (o.unread ? '<i class="nw-count" aria-label="' + o.unreadN + ' new messages">' + badgeText(o.unreadN || 1) + "</i>" : "");
    } else if (o.mine) {
      sub = count || "No messages yet";
    } else if (o.invite) {
      sub = "Invited by " + nameOf(o.invite.invited_by);
    } else {
      sub = n.description ? String(n.description).replace(/\s+/g, " ").trim() : "";
      if (count) sub = (sub ? sub.slice(0, 70) + " \u00b7 " : "") + count;
    }
    if (o.discover) trail = o.joined ? '<span class="nw-chip">Joined</span>' : '<button type="button" class="nw-join-btn sm" data-nw="join" data-id="' + esc(n.id) + '">Join</button>';
    if (o.invite) trail = '<div class="nw-inv-btns"><button type="button" class="nw-join-btn sm" data-nw="accept" data-inv="' + esc(o.invite.id) + '">Accept</button><button type="button" class="nw-ghost sm" data-nw="decline" data-inv="' + esc(o.invite.id) + '">Decline</button></div>';
    return '<div class="nw-row' + (o.unread ? " unread" : "") + '" data-net="' + esc(n.id) + '" role="button" tabindex="0">' + netAvaRound(n) +
      '<div class="nw-row-copy"><b>' + esc(n.name) + '</b><span class="nw-row-sub">' + esc(sub) + '</span></div>' +
      (trail ? '<div class="nw-row-trail' + (o.discover || o.invite ? " act" : "") + '">' + trail + "</div>" : "") + "</div>";
  }

  async function onPageClick(e) {
    var a = e.target.closest("[data-nw]");
    if (a) {
      var k = a.getAttribute("data-nw");
      if (k === "close") return closeList();
      if (k === "create") return openCreate();
      if (k === "login") { try { openLogin(); } catch (er) {} return; }
      if (k === "retry") return loadTab();
      if (k === "join") { e.stopPropagation(); return joinById(a.getAttribute("data-id"), a); }
      if (k === "accept") { e.stopPropagation(); return acceptInvite(a.getAttribute("data-inv"), a); }
      if (k === "decline") { e.stopPropagation(); return declineInvite(a.getAttribute("data-inv"), a); }
      return;
    }
    var card = e.target.closest(".nw-card,.nw-row"); if (card) openFromCard(card);
  }
  function openFromCard(card) { var id = card.getAttribute("data-net"); if (id) openNetwork(id); }

  async function joinById(id, btn) {
    var u = me(); if (!u) { say("Please sign in to join"); try { openLogin(); } catch (e) {} return; }
    if (btn) { btn.disabled = true; btn.textContent = "Joining…"; }
    var r = await db().from("network_members").insert({ network_id: id, user_id: u.id, role: "member" });
    if (r.error && r.error.code !== "23505") { say("Could not join" + why(r.error)); if (btn) { btn.disabled = false; btn.textContent = "Join"; } return; }
    S.joined.add(id); markRead(id); say("You joined the network");
    loadTab();
  }
  async function acceptInvite(invId, btn) {
    if (btn) { btn.disabled = true; btn.textContent = "Joining…"; }
    var r = await db().rpc("accept_network_invite", { p_invite: invId });
    if (r.error) { say("Could not accept the invitation" + why(r.error)); if (btn) { btn.disabled = false; btn.textContent = "Accept"; } return; }
    say("You joined the network"); refreshInviteBadge();
    if (r.data) { S.joined.add(r.data); markRead(r.data); openNetwork(r.data); } else loadTab();
  }
  async function declineInvite(invId, btn) {
    if (btn) btn.disabled = true;
    await db().from("network_invites").update({ status: "declined" }).eq("id", invId);
    refreshInviteBadge(); loadTab();
  }

  /* ---------- new activity: header badge, menu badge, Home strip ---------- */
  var AL = { all: {}, sigList: "", invites: [], nets: [], busy: false, again: false, t: null, chan: null, sig: "", n: 0, lastTotal: null, lastInv: null };
  function setBadge(n) { S.invCount = n; paintAlerts(); }
  function refreshInviteBadge() { scheduleAlerts(150); }
  function scheduleAlerts(ms) { clearTimeout(AL.t); AL.t = setTimeout(refreshAlerts, ms == null ? 300 : ms); }
  function unsubscribeAlerts() {
    if (AL.chan && db()) { try { db().removeChannel(AL.chan); } catch (e) {} }
    AL.chan = null; AL.sig = "";
  }
  async function refreshAlerts() {
    var u = me(), c = db();
    if (!u || !c) { AL.invites = []; AL.nets = []; AL.lastTotal = null; AL.lastInv = null; unsubscribeAlerts(); paintAlerts(); return; }
    if (AL.busy) { AL.again = true; return; }
    AL.busy = true;
    try {
      var inv = await c.from("network_invites").select("id,network_id,invited_by,created_at").eq("invited_user_id", u.id).eq("status", "pending").order("created_at", { ascending: false }).limit(20);
      if (inv.error) throw inv.error;
      var mem = await c.from("network_members").select("network_id").eq("user_id", u.id);
      if (mem.error) throw mem.error;
      if (!me() || me().id !== u.id) return;                       /* signed out or switched account while loading */
      var ids = (mem.data || []).map(function (x) { return x.network_id; }), invs = inv.data || [];
      var all = Array.from(new Set(ids.concat(invs.map(function (i) { return i.network_id; })))), nets = {}, rows = [];
      if (all.length) {
        var q = [c.from("networks").select("id,name,type").in("id", all)];
        if (ids.length) {
          var oldest = ids.map(marker).sort(function (a, b) { return new Date(a) - new Date(b); })[0];
          q.push(c.from("network_messages").select("network_id,sender_id,text,image_path,file_path,created_at,deleted_at").in("network_id", ids).gt("created_at", oldest).order("created_at", { ascending: false }).limit(300));
        }
        var res = await Promise.all(q);
        if (res[0].error) throw res[0].error;
        (res[0].data || []).forEach(function (n) { nets[n.id] = n; });
        rows = (res[1] && res[1].data) || [];
      }
      var per = {};
      rows.forEach(function (m) {
        if (!isNew(m.network_id, m, u.id)) return;
        var p = per[m.network_id] || (per[m.network_id] = { n: 0, last: m }); p.n++;
      });
      var exact = await countUnread(Object.keys(per).filter(function (k) { return !!nets[k]; }), u.id);
      Object.keys(per).forEach(function (k) { if (exact[k] != null && exact[k] > 0) per[k].n = exact[k]; });
      if (!me() || me().id !== u.id) return;
      AL.all = nets;
      await loadProfiles(Object.keys(per).map(function (k) { return per[k].last.sender_id; }).concat(invs.map(function (i) { return i.invited_by; })));
      AL.invites = invs.filter(function (i) { return nets[i.network_id]; }).map(function (i) { return { inv: i, net: nets[i.network_id] }; });
      AL.nets = Object.keys(per).filter(function (k) { return nets[k]; }).map(function (k) { return { net: nets[k], n: per[k].n, last: per[k].last }; })
        .sort(function (a, b) { return new Date(b.last.created_at) - new Date(a.last.created_at); });
      subscribeAlerts(ids);
    } catch (err) {
      if (isSetupError(err)) { AL.invites = []; AL.nets = []; } else { try { console.warn("Networks alerts:", err); } catch (e) {} }
    } finally {
      AL.busy = false; paintAlerts();
      if (AL.again) { AL.again = false; scheduleAlerts(300); }
    }
  }
  function subscribeAlerts(ids) {
    var u = me(), c = db(); if (!u || !c) return;
    var sig = u.id + "|" + ids.slice().sort().join(",");
    if (AL.chan && AL.sig === sig) return;
    unsubscribeAlerts(); AL.sig = sig;
    try {
      var ch = c.channel("nw-alerts-" + u.id + "-" + (++AL.n))
        .on("postgres_changes", { event: "*", schema: "public", table: "network_invites", filter: "invited_user_id=eq." + u.id }, function () { scheduleAlerts(400); });
      if (ids.length && ids.length <= 100) {
        ch = ch.on("postgres_changes", { event: "INSERT", schema: "public", table: "network_messages", filter: "network_id=in.(" + ids.join(",") + ")" }, function (p) {
          var m = p && p.new; if (!m || m.sender_id === u.id) return;
          if (S.cur && S.cur.id === m.network_id && chatEl && chatEl.classList.contains("show")) return;   /* already reading it */
          scheduleAlerts(500);
          /* the pop-up (glass banner + sound) is drawn by message-alert.js */
          Promise.resolve(loadProfiles([m.sender_id])).then(function () {
            var nt = AL.all && AL.all[m.network_id];
            try { window.dispatchEvent(new CustomEvent("ef-network-message", { detail: { id: m.id, networkId: m.network_id, networkName: (nt && nt.name) || "Founder Network", sender: nameOf(m.sender_id), avatar: (P[m.sender_id] && P[m.sender_id].avatar_url) || null, text: m.text ? String(m.text) : (m.image_path ? "Sent a photo" : "New message"), deleted: !!m.deleted_at } })); } catch (e) {}
          });
        });
      }
      AL.chan = ch.subscribe();
    } catch (e) { AL.chan = null; AL.sig = ""; }
  }
  function ring(btn) { if (!btn) return; btn.classList.remove("ring-now"); void btn.offsetWidth; btn.classList.add("ring-now"); }
  function paintAlerts() {
    var u = me(), inv = u ? AL.invites.length : 0, msgsN = 0;
    if (u) AL.nets.forEach(function (o) { msgsN += o.n || 0; });
    var t = inv + msgsN;
    S.invCount = inv;
    window.efNetUnread = msgsN;                                   /* unread network messages: added to the number on the app icon */
    try { if (typeof window.efBadgeRepaint === "function") window.efBadgeRepaint(); } catch (e) {}
    document.querySelectorAll(".nw-badge").forEach(function (b) { b.textContent = String(inv); b.hidden = !inv; });
    document.querySelectorAll(".nw-menu-badge").forEach(function (b) { b.textContent = t > 99 ? "99+" : String(t); b.hidden = !t; });
    var hb = $("nwBadge"), hbtn = $("nwBtn");
    if (hb) { hb.textContent = t > 99 ? "99+" : String(t); hb.style.display = t ? "flex" : "none"; }
    if (hbtn) hbtn.setAttribute("aria-label", t ? "Founder Networks, " + t + " new" : "Founder Networks");
    if (u && AL.lastTotal !== null && t > AL.lastTotal) {
      ring(hbtn);
      if (inv > (AL.lastInv || 0) && document.visibilityState === "visible") say("New network invitation");
    }
    AL.lastTotal = u ? t : null; AL.lastInv = u ? inv : null;
    renderHomeStrip();
    /* the Networks list is open on "My networks": counts and order update by themselves */
    try {
      var pg = $("efNet"), sig = u ? JSON.stringify(AL.nets.map(function (o) { return [o.net.id, o.n, o.last && o.last.created_at]; })) : "";
      if (pg && pg.classList.contains("show") && S.tab === "mine" && sig !== AL.sigList && AL.sigList !== "init") loadTab(true);
      AL.sigList = sig;
    } catch (e) {}
  }
  function stripSnippet(m) {
    if (!m) return "";
    var who = nameOf(m.sender_id), first = String(who).split(/\s+/)[0];
    return first + ": " + (m.image_path && !m.text ? "Photo" : m.file_path && !m.text ? "Document" : String(m.text || "").replace(/\s+/g, " ").trim().slice(0, 40));
  }
  function renderHomeStrip() {
    var home = $("home"); if (!home) return;
    var el = $("nwHomeStrip"), u = me(), total = AL.invites.length + AL.nets.length;
    if (!u || !total) { if (el) el.hidden = true; return; }
    var items = AL.invites.map(function (o) {
      return '<button type="button" class="nwh-card invite" data-nwh="invite" data-id="' + esc(o.net.id) + '" aria-label="Invitation to ' + esc(o.net.name) + '">' + netAva(o.net) +
        '<span class="nwh-body"><b>' + esc(o.net.name) + '</b><small>Invited by ' + esc(nameOf(o.inv.invited_by)) + '</small></span><i class="nwh-tag">Invite</i></button>';
    }).concat(AL.nets.map(function (o) {
      return '<button type="button" class="nwh-card" data-nwh="net" data-id="' + esc(o.net.id) + '" aria-label="' + esc(o.net.name) + ', ' + o.n + ' new">' + netAva(o.net) +
        '<span class="nwh-body"><b>' + esc(o.net.name) + '</b><small>' + esc(stripSnippet(o.last)) + '</small></span><i class="nwh-tag">' + (o.n > 9 ? "9+" : o.n) + '</i></button>';
    })).join("");
    var html = '<div class="section-head"><div><div class="section-title">Networks</div><div class="section-sub">' + total + ' new</div></div><button type="button" class="text-link" data-efnet="open">Open networks \u2192</button></div><div class="nwh-rail">' + items + '</div>';
    if (!el) {
      el = document.createElement("section"); el.id = "nwHomeStrip"; el.className = "section nwh";
      var dm = $("ef4DmStrip");
      if (dm && dm.parentNode === home) home.insertBefore(el, dm.nextSibling); else home.insertBefore(el, home.firstChild);
    }
    el.hidden = false;
    if (el.getAttribute("data-sig") !== html) {
      var rail = el.querySelector(".nwh-rail"), sx = rail ? rail.scrollLeft : 0;
      el.innerHTML = html; el.setAttribute("data-sig", html);
      var nr = el.querySelector(".nwh-rail"); if (nr && sx) nr.scrollLeft = sx;
    }
  }
  document.addEventListener("click", function (e) {
    var c = e.target && e.target.closest ? e.target.closest("[data-nwh]") : null; if (!c) return;
    e.preventDefault();
    if (!me()) return;
    if (c.getAttribute("data-nwh") === "invite") { openList(); setTab("invites"); } else openNetwork(c.getAttribute("data-id"));
  });

  /* =========================================================
     CREATE NETWORK
     ========================================================= */
  function closeDialog() { var d = $("nwDialog"); if (d) { d.classList.remove("in"); setTimeout(function () { d.remove(); }, 160); } }
  function openCreate() {
    var u = me();
    if (!u) { say("Please sign in to create a network"); try { openLogin(); } catch (e) {} return; }
    closeDialog();
    var d = document.createElement("div"); d.id = "nwDialog"; d.className = "nw-dialog";
    d.innerHTML =
      '<div class="nw-dialog-bg" data-d="close"></div><div class="nw-sheet" role="dialog" aria-label="Create a network">' +
        '<div class="nw-sheet-head"><b>Create a Founder Network</b><button type="button" class="nw-ib sm" data-d="close" aria-label="Close">' + ICON.x + "</button></div>" +
        '<label class="nw-field"><span>Network name</span><input id="nwName" maxlength="60" placeholder="e.g. Hyderabad SaaS Builders" autocomplete="off"></label>' +
        '<label class="nw-field"><span>What is it about? <em>(optional)</em></span><textarea id="nwDesc" rows="3" maxlength="300" placeholder="Who should join and what will you talk about?"></textarea></label>' +
        '<div class="nw-field"><span>Who can join?</span><div class="nw-types">' +
          '<button type="button" class="nw-type on" data-type="public"><i>' + ICON.globe + '</i><b>Public</b><small>Anyone can read the chat and join to talk.</small></button>' +
          '<button type="button" class="nw-type" data-type="private"><i>' + ICON.lock + '</i><b>Private</b><small>Only invited members can see and chat.</small></button>' +
        "</div></div>" +
        '<button type="button" class="nw-primary wide" id="nwCreateGo">Create network</button>' +
      "</div>";
    document.body.appendChild(d);
    requestAnimationFrame(function () { d.classList.add("in"); });
    var type = "public";
    d.addEventListener("click", function (e) {
      if (e.target.closest("[data-d=close]")) return closeDialog();
      var t = e.target.closest("[data-type]");
      if (t) { type = t.getAttribute("data-type"); d.querySelectorAll("[data-type]").forEach(function (x) { x.classList.toggle("on", x === t); }); }
    });
    $("nwCreateGo").addEventListener("click", async function () {
      var name = $("nwName").value.trim(), desc = $("nwDesc").value.trim(), btn = $("nwCreateGo");
      if (name.length < 2) { say("Give your network a name (at least 2 letters)"); $("nwName").focus(); return; }
      btn.disabled = true; btn.textContent = "Creating…";
      var r = await db().from("networks").insert({ name: name, description: desc, type: type, owner_id: u.id }).select().single();
      if (r.error || !r.data) {
        btn.disabled = false; btn.textContent = "Create network";
        say(isSetupError(r.error) ? SETUP_MSG : "Could not create the network" + why(r.error)); return;
      }
      S.joined.add(r.data.id); closeDialog(); say("Network created");
      openNetwork(r.data);
    });
    setTimeout(function () { var n = $("nwName"); if (n) n.focus(); }, 200);
  }

  /* =========================================================
     NETWORK CHAT
     ========================================================= */
  var chatTok = 0;
  async function openNetwork(idOrObj) {
    build();
    var tok = ++chatTok, u = me(), net = typeof idOrObj === "object" ? idOrObj : null;
    if (!net) {
      var r = await db().from("networks").select("*").eq("id", idOrObj).maybeSingle();
      if (tok !== chatTok) return;
      if (r.error && isSetupError(r.error)) { say(SETUP_MSG); return; }
      net = r.data;
      if (!net) { say("This network is private or no longer exists."); return; }
    }
    teardownChat();
    S.cur = net; S.member = false; S.role = null; S.msgs = new Map(); S.order = []; S.reply = null; S.edit = null; S.hasMore = false; S.oldest = null;
    $("nwCName").textContent = net.name; $("nwCAva").innerHTML = netAva(net);
    $("nwCMeta").textContent = (net.type === "private" ? "Private network" : "Public network");
    msgsEl.innerHTML = '<div class="nw-skel chat"><i></i><i></i><i></i></div>';
    composerEl.hidden = true; joinBar.hidden = true; clearMode(false);
    chatEl.classList.add("show"); lock(); fitNow();

    try { if (window.efChatClear) await window.efChatClear.load(); } catch (e) {}
    var clearedAt = window.efChatClear ? window.efChatClear.at("network", net.id) : null;   /* "Clear chat" (UPDATE 37) */
    var q0 = db().from("network_messages").select("*").eq("network_id", net.id); if (clearedAt) q0 = q0.gt("created_at", clearedAt);
    var tasks = [q0.order("created_at", { ascending: false }).limit(100), memberCounts([net.id])];
    if (u) tasks.push(db().from("network_members").select("role").eq("network_id", net.id).eq("user_id", u.id).maybeSingle());
    var res = await Promise.all(tasks);
    if (tok !== chatTok) return;
    var mr = res[2]; S.member = !!(mr && mr.data); S.role = S.member ? mr.data.role : null;
    if (!S.member && u && net.owner_id === u.id) { S.member = true; S.role = "owner"; }   /* the creator can always chat */
    var cnt = res[1][net.id]; updateMeta(cnt);
    if (res[0].error) { msgsEl.innerHTML = empty(efIcon("alert",30), "Could not load messages", isSetupError(res[0].error) ? SETUP_MSG : "Please try again."); return; }
    var rows = (res[0].data || []).slice().reverse();
    S.hasMore = (res[0].data || []).length >= 100;
    await loadProfiles(rows.map(function (m) { return m.sender_id; }).concat(rows.map(function (m) { return m.reply_to; }).filter(Boolean).length ? [] : []));
    if (tok !== chatTok) return;
    rows.forEach(function (m) { S.msgs.set(String(m.id), m); S.order.push(String(m.id)); });
    renderAll();
    paintAccess();
    markRead(net.id);
    subscribe(net.id);
    var self = u ? { id: u.id, name: (u.user_metadata && u.user_metadata.name) || "Someone", avatar: "" } : null;
    K.typing.join("net-" + net.id, self, function (list) { K.typing.render(msgsEl, list, true); });
  }
  function updateMeta(cnt) {
    var net = S.cur; if (!net) return;
    var t = net.type === "private" ? "Private" : "Public";
    $("nwCMeta").textContent = (cnt != null ? cnt + (cnt === 1 ? " member" : " members") + " · " : "") + t;
  }
  function paintAccess() {
    var u = me();
    composerEl.hidden = !S.member;
    joinBar.hidden = S.member;
    if (!S.member) $("nwJoinText").textContent = u ? "Join this network to chat" : "Sign in and join to chat";
    $("nwJoin").querySelector("button").textContent = u ? "Join" : "Sign in";
    sendEl.disabled = !inputEl.value.trim();
  }
  function fitNow() { if (window.visualViewport) { chatEl.style.height = window.visualViewport.height + "px"; chatEl.style.top = window.visualViewport.offsetTop + "px"; } }
  function teardownChat() {
    if (S.chan) { try { db().removeChannel(S.chan); } catch (e) {} S.chan = null; }
    K.typing.leave(); K.typing.render(msgsEl, [], true);
    var em = composerEl && composerEl.__ckEmoji; if (em) em.close();
  }
  function closeChat() {
    if (!chatEl) return;
    K.closePopover(true); closeDialog();
    chatChanged = true;
    chatEl.classList.remove("show"); chatEl.style.height = ""; chatEl.style.top = "";
    teardownChat(); chatTok++;
    if (S.cur) markRead(S.cur.id);
    S.cur = null; lock();
    if ($("efNet").classList.contains("show")) loadTab();
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  }
  var chatChanged = false;

  /* ---------- message rows ---------- */
  function renderAll() {
    var html = [], prev = null;
    if (S.hasMore) html.push('<button type="button" class="nw-more" data-more="1">Load earlier messages</button>');
    S.order.forEach(function (id) { var m = S.msgs.get(id); html.push(rowHtml(m, prev)); prev = m; });
    msgsEl.innerHTML = html.join("") || '<div class="nw-chat-empty"><span>' + efIcon("comment",28) + '</span><strong>No messages yet</strong><p>' + (S.member ? "Say hello and start the conversation." : "Join the network to start the conversation.") + "</p></div>";
    msgsEl.scrollTop = msgsEl.scrollHeight;
    hydrate();
  }
  function firstOfGroup(m, prev) {
    return !prev || prev.sender_id !== m.sender_id || (new Date(m.created_at) - new Date(prev.created_at)) > 5 * 60 * 1000 || !!prev.deleted_at !== !!m.deleted_at && false;
  }
  function imgHtml(m) {
    var p = m.image_path; if (!p || !IMG_PATH_OK.test(String(p))) return "";
    var r = String(p).match(/_(\d{2,5})x(\d{2,5})\.jpg$/), st = r ? ' style="aspect-ratio:' + r[1] + " / " + r[2] + '"' : "";
    return '<img class="nm-img" alt="Photo" data-nw-path="' + esc(p) + '"' + (m._localUrl ? ' src="' + esc(m._localUrl) + '"' : "") + st + ">";
  }
  var urlCache = new Map();
  async function signedUrl(path) {
    var c = urlCache.get(path); if (c && c.exp > Date.now()) return c.url;
    var r = await db().storage.from(IMG_BUCKET).createSignedUrl(path, 3600);
    if (r.error || !r.data || !r.data.signedUrl) return null;
    urlCache.set(path, { url: r.data.signedUrl, exp: Date.now() + 50 * 60 * 1000 }); return r.data.signedUrl;
  }
  function hydrate(root) {
    (root || msgsEl).querySelectorAll("img.nm-img[data-nw-path]:not([src])").forEach(function (img) {
      if (img.dataset.busy) return; img.dataset.busy = "1";
      signedUrl(img.getAttribute("data-nw-path")).then(function (u) {
        if (!u) { img.classList.add("fail"); return; }
        var pin = msgsEl.scrollHeight - msgsEl.scrollTop - msgsEl.clientHeight < 200;
        img.onload = function () { if (pin) msgsEl.scrollTop = msgsEl.scrollHeight; };
        img.src = u;
      }).catch(function () { img.classList.add("fail"); });
    });
  }
  function bodyHtml(m) {
    if (m.deleted_at) return '<div class="nm-text nm-deleted">This message was deleted</div>';
    var h = "";
    if (m.reply_to) {
      var r = S.msgs.get(String(m.reply_to));
      h += '<div class="nm-quote" data-reply-id="' + esc(m.reply_to) + '"><b>' + esc(r ? nameOf(r.sender_id) : "Message") + "</b><span>" + esc(snippet(r)) + "</span></div>";
    }
    h += imgHtml(m);
    if (m.file_path && window.efDocs) h += window.efDocs.cardHtml(m, "nw");
    if (!m.text) return h;
    var t = typeof window.efLinkify === "function" ? window.efLinkify(m.text || "") : esc(m.text || "");
    return h + '<div class="nm-text">' + t + (m.edited_at ? ' <span class="nm-edited">edited</span>' : "") + "</div>";
  }
  function rowHtml(m, prev) {
    var u = me(), mine = !!u && m.sender_id === u.id, first = firstOfGroup(m, prev);
    var ava = mine ? "" : (first ? '<span class="nm-ava">' + personAva(m.sender_id) + "</span>" : '<span class="nm-ava ghost"></span>');
    return '<div class="nm-row ' + (mine ? "mine" : "theirs") + (first ? " first" : "") + (m._pending ? " nm-pending" : "") + '" data-at="' + esc(m.created_at) + '" data-message-id="' + esc(m.id) + '" data-sender="' + esc(m.sender_id) + '" data-ts="' + esc(m.created_at) + '">' + ava +
      '<div class="nm-col">' + (!mine && first ? '<span class="nm-name">' + esc(nameOf(m.sender_id)) + "</span>" : "") +
      '<div class="nm-bubble">' + bodyHtml(m) + '</div><div class="nm-meta"><time>' + esc(time(m.created_at)) + "</time></div></div></div>";
  }
  function lastMsg() { var id = S.order[S.order.length - 1]; return id ? S.msgs.get(id) : null; }
  function appendMsg(m, forceScroll) {
    var id = String(m.id);
    if (S.msgs.has(id)) return;
    var prev = lastMsg();
    S.msgs.set(id, m); S.order.push(id);
    var empty = msgsEl.querySelector(".nw-chat-empty"); if (empty) empty.remove();
    var near = msgsEl.scrollHeight - msgsEl.scrollTop - msgsEl.clientHeight < 160;
    var t = document.createElement("div"); t.innerHTML = rowHtml(m, prev);
    var row = t.firstChild; msgsEl.appendChild(row); hydrate(row);
    if (forceScroll || near || (me() && m.sender_id === me().id)) msgsEl.scrollTo({ top: msgsEl.scrollHeight, behavior: "smooth" });
    return row;
  }
  function patchRow(m) {
    var row = msgsEl.querySelector('[data-message-id="' + CSS.escape(String(m.id)) + '"]'); if (!row) return;
    var b = row.querySelector(".nm-bubble"); if (b) { b.innerHTML = bodyHtml(m); hydrate(b); }
    row.classList.toggle("nm-pending", !!m._pending);
    /* refresh quotes pointing at this message */
    msgsEl.querySelectorAll('.nm-quote[data-reply-id="' + CSS.escape(String(m.id)) + '"]').forEach(function (q) {
      q.querySelector("span").textContent = snippet(m);
    });
  }
  function removeRow(id) {
    var row = msgsEl.querySelector('[data-message-id="' + CSS.escape(String(id)) + '"]');
    S.msgs.delete(String(id)); S.order = S.order.filter(function (x) { return x !== String(id); });
    if (row) { row.style.transition = "opacity .18s ease, transform .18s ease"; row.style.opacity = "0"; row.style.transform = "scale(.95)"; setTimeout(function () { row.remove(); }, 190); }
  }
  async function loadEarlier() {
    if (!S.hasMore || !S.cur) return;
    var firstId = S.order[0], first = firstId && S.msgs.get(firstId); if (!first) return;
    var ca2 = window.efChatClear ? window.efChatClear.at("network", S.cur.id) : null;
    var q2 = db().from("network_messages").select("*").eq("network_id", S.cur.id).lt("created_at", first.created_at); if (ca2) q2 = q2.gt("created_at", ca2);
    var r = await q2.order("created_at", { ascending: false }).limit(100);
    var rows = (r.data || []).slice().reverse();
    S.hasMore = (r.data || []).length >= 100;
    await loadProfiles(rows.map(function (m) { return m.sender_id; }));
    var keep = msgsEl.scrollHeight - msgsEl.scrollTop;
    rows.forEach(function (m) { S.msgs.set(String(m.id), m); });
    S.order = rows.map(function (m) { return String(m.id); }).concat(S.order);
    renderAll();
    msgsEl.scrollTop = msgsEl.scrollHeight - keep;
  }
  function jumpTo(id) {
    var row = msgsEl.querySelector('[data-message-id="' + CSS.escape(String(id)) + '"]');
    if (!row) { say("Original message not found"); return; }
    row.scrollIntoView({ block: "center", behavior: "smooth" });
    row.classList.remove("nm-flash"); void row.offsetWidth; row.classList.add("nm-flash");
    setTimeout(function () { row.classList.remove("nm-flash"); }, 1400);
  }

  /* ---------- realtime ---------- */
  function subscribe(netId) {
    if (S.chan) { try { db().removeChannel(S.chan); } catch (e) {} }
    S.chan = db().channel("nw-" + netId)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "network_messages", filter: "network_id=eq." + netId }, async function (p) {
        if (!S.cur || S.cur.id !== netId || !p || !p.new) return;
        var m = p.new, id = String(m.id), u = me();
        if (S.msgs.has(id)) {                                   /* our own optimistic bubble coming back */
          var mine = S.msgs.get(id); mine._pending = false; patchRow(mine); return;
        }
        await loadProfiles([m.sender_id]);
        if (!S.cur || S.cur.id !== netId) return;
        K.typing.clear(m.sender_id);
        appendMsg(m);
        if (!u || m.sender_id !== u.id) markRead(netId);
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "network_messages", filter: "network_id=eq." + netId }, function (p) {
        if (!S.cur || S.cur.id !== netId || !p || !p.new) return;
        var id = String(p.new.id), old = S.msgs.get(id) || {};
        var merged = Object.assign({}, old, p.new, { _pending: false }); S.msgs.set(id, merged); patchRow(merged);
      })
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "network_messages" }, function (p) {
        var id = p && p.old && p.old.id; if (id && S.msgs.has(String(id))) removeRow(id);
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "network_members", filter: "network_id=eq." + netId }, async function () {
        var c = await memberCounts([netId]); if (S.cur && S.cur.id === netId) updateMeta(c[netId]);
      })
      .subscribe();
  }

  /* ---------- sending ---------- */
  function showBanner(title, text) { bannerEl.querySelector("b").textContent = title; bannerEl.querySelector("span").textContent = text; bannerEl.hidden = false; }
  function clearMode(restore) {
    if (S.edit && restore && inputEl) { inputEl.value = S.edit.draft || ""; grow(); }
    S.reply = null; S.edit = null; if (bannerEl) bannerEl.hidden = true;
    if (sendEl && inputEl) sendEl.disabled = !inputEl.value.trim();
  }
  function startReply(m) {
    if (S.edit) clearMode(true);
    S.reply = m; showBanner("Replying to " + nameOf(m.sender_id), snippet(m));
    inputEl.focus();
  }
  function startEdit(m) {
    if (!S.edit) S.edit = { id: m.id, draft: inputEl.value }; else S.edit.id = m.id;
    S.reply = null;
    inputEl.value = m.text || ""; grow(); sendEl.disabled = !inputEl.value.trim();
    showBanner("Editing message", snippet(m)); inputEl.focus();
    try { inputEl.setSelectionRange(inputEl.value.length, inputEl.value.length); } catch (e) {}
  }
  async function send() {
    var u = me(); if (!u) { try { openLogin(); } catch (e) {} return; }
    if (!S.cur) return;
    if (!S.member) { say("Join this network to send messages"); return; }
    var text = inputEl.value.trim(); if (!text) return;
    K.typing.stop();
    if (S.edit) {
      var id = S.edit.id, old = S.msgs.get(String(id));
      if (!old || old.text === text) { S.edit = null; inputEl.value = ""; grow(); clearMode(false); return; }
      var r = await db().from("network_messages").update({ text: text, edited_at: new Date().toISOString() }).eq("id", id).eq("sender_id", u.id).select().maybeSingle();
      if (r.error || !r.data) { say("Could not save your edit. Please try again."); return; }
      S.msgs.set(String(id), Object.assign({}, old, r.data)); patchRow(S.msgs.get(String(id)));
      S.edit = null; inputEl.value = ""; grow(); clearMode(false); return;
    }
    var m = { id: uuid(), network_id: S.cur.id, sender_id: u.id, text: text, reply_to: S.reply ? S.reply.id : null, created_at: new Date().toISOString(), _pending: true };
    var row = appendMsg(m, true);
    inputEl.value = ""; grow(); sendEl.disabled = true; clearMode(false);
    var ins = await db().from("network_messages").insert({ id: m.id, network_id: m.network_id, sender_id: m.sender_id, text: m.text, reply_to: m.reply_to });
    if (ins.error) {
      removeRow(m.id);
      if (!inputEl.value) { inputEl.value = text; grow(); sendEl.disabled = false; }
      say(isSetupError(ins.error) ? SETUP_MSG : "Message could not be sent" + why(ins.error));
      return;
    }
    m._pending = false; patchRow(m);
    markRead(m.network_id);
  }
  async function onMsgAction(id, m) {
    var u = me();
    if (id === "reply") return startReply(m);
    if (id === "edit") return startEdit(m);
    if (id === "copy") return K.copy(m.text || "");
    if (id === "delete") {
      K.hide(m.id);
      var row = msgsEl.querySelector('[data-message-id="' + CSS.escape(String(m.id)) + '"]');
      if (row) { row.style.transition = "opacity .2s ease, transform .2s ease"; row.style.opacity = "0"; row.style.transform = "scale(.96)"; setTimeout(function () { row.classList.add("ck-hidden"); row.style.cssText = ""; }, 200); }
      return say("Deleted for you");
    }
    if (id === "unsend") {
      var r = await db().from("network_messages").update({ deleted_at: new Date().toISOString(), text: "" }).eq("id", m.id).eq("sender_id", u.id).select().maybeSingle();
      if (r.error || !r.data) return say("Could not unsend this message");
      if (m.file_path) { try { db().storage.from("network-files").remove([m.file_path]).catch(function () {}); } catch (e) {} }
      S.msgs.set(String(m.id), Object.assign({}, m, r.data)); patchRow(S.msgs.get(String(m.id)));
      if (S.reply && String(S.reply.id) === String(m.id)) clearMode(false);
      return;
    }
    if (id === "remove") {
      var d = await db().from("network_messages").delete().eq("id", m.id);
      if (d.error) return say("Could not remove this message");
      removeRow(m.id);
    }
  }

  /* ---------- photos ---------- */
  async function compress(file) {
    var src;
    try { src = await createImageBitmap(file, { imageOrientation: "from-image" }); }
    catch (e) {
      src = await new Promise(function (res, rej) { var u = URL.createObjectURL(file), im = new Image(); im.onload = function () { URL.revokeObjectURL(u); res(im); }; im.onerror = function () { URL.revokeObjectURL(u); rej(new Error("read")); }; im.src = u; });
    }
    var w0 = src.width || src.naturalWidth, h0 = src.height || src.naturalHeight;
    if (!w0 || !h0) throw new Error("empty");
    var k = Math.min(1, MAX_EDGE / Math.max(w0, h0)), w = Math.max(1, Math.round(w0 * k)), h = Math.max(1, Math.round(h0 * k));
    var cv = document.createElement("canvas"); cv.width = w; cv.height = h;
    var cx = cv.getContext("2d"); cx.fillStyle = "#fff"; cx.fillRect(0, 0, w, h); cx.drawImage(src, 0, 0, w, h);
    if (src.close) src.close();
    var blob = await new Promise(function (r) { cv.toBlob(r, "image/jpeg", QUALITY); });
    if (!blob) throw new Error("compress");
    return { blob: blob, w: w, h: h };
  }
  async function sendPhoto(file) {
    var u = me(); if (!u) { try { openLogin(); } catch (e) {} return; }
    if (!S.cur) return;
    if (!S.member) { say("Join this network to send photos"); return; }
    if (!/^image\//.test(file.type) && !/\.(jpe?g|png|gif|webp|heic|heif)$/i.test(file.name || "")) { say("Please choose an image"); return; }
    if (file.size > MAX_PICK) { say("Image is too large (max 15 MB)"); return; }
    var c; try { c = await compress(file); } catch (e) { say("Could not read this image"); return; }
    if (!S.cur) return;
    var id = uuid(), net = S.cur, path = net.id + "/" + id + "_" + c.w + "x" + c.h + ".jpg", caption = inputEl.value.trim();
    var m = { id: id, network_id: net.id, sender_id: u.id, text: caption, image_path: path, reply_to: S.reply ? S.reply.id : null, created_at: new Date().toISOString(), _pending: true, _localUrl: URL.createObjectURL(c.blob) };
    appendMsg(m, true);
    inputEl.value = ""; grow(); sendEl.disabled = true; clearMode(false);
    var up = await db().storage.from(IMG_BUCKET).upload(path, c.blob, { contentType: "image/jpeg", cacheControl: "3600", upsert: false });
    if (up.error) {
      removeRow(id); if (caption && !inputEl.value) { inputEl.value = caption; grow(); sendEl.disabled = false; }
      say(isSetupError(up.error) || /bucket not found/i.test(String(up.error.message || "")) ? "Photo storage isn't set up yet. Run the new part of founder-networks.sql." : "Photo could not be uploaded" + why(up.error)); return;
    }
    var ins = await db().from("network_messages").insert({ id: id, network_id: net.id, sender_id: u.id, text: caption, image_path: path, reply_to: m.reply_to });
    if (ins.error) {
      removeRow(id); try { db().storage.from(IMG_BUCKET).remove([path]); } catch (e) {}
      say(isSetupError(ins.error) ? "Photos need the new part of founder-networks.sql (image_path column)." : "Photo could not be sent" + why(ins.error)); return;
    }
    m._pending = false; patchRow(m); markRead(net.id);
  }
  /* ---------- documents (UPDATE 29) ---------- */
  var sendingDoc = false;
  async function sendDocument(file) {
    var u = me(); if (!u) { try { openLogin(); } catch (e) {} return; }
    if (!S.cur || !window.efDocs) return;
    if (!S.member) { say("Join this network to send documents"); return; }
    if (sendingDoc) { say("Please wait, a document is still sending"); return; }
    var v = window.efDocs.check(file); if (!v.ok) { say(v.err); return; }
    var net = S.cur, id = uuid(), path = net.id + "/" + id + "_" + v.safe, caption = inputEl.value.trim();
    var name = String(file.name || v.safe).slice(0, 120);
    var m = { id: id, network_id: net.id, sender_id: u.id, text: caption, file_path: path, file_name: name, file_size: file.size, reply_to: S.reply ? S.reply.id : null, created_at: new Date().toISOString(), _pending: true };
    sendingDoc = true; say("Sending document…");
    try {
      appendMsg(m, true);
      inputEl.value = ""; grow(); sendEl.disabled = true; clearMode(false);
      var up = await db().storage.from("network-files").upload(path, file, { contentType: v.mime, cacheControl: "3600", upsert: false });
      if (up.error) {
        removeRow(id); if (caption && !inputEl.value) { inputEl.value = caption; grow(); sendEl.disabled = false; }
        say("Document could not be uploaded" + why(up.error)); return;
      }
      var ins = await db().from("network_messages").insert({ id: id, network_id: net.id, sender_id: u.id, text: caption, file_path: path, file_name: name, file_size: file.size, reply_to: m.reply_to });
      if (ins.error) {
        removeRow(id); try { db().storage.from("network-files").remove([path]); } catch (e) {}
        say("Document could not be sent" + why(ins.error)); return;
      }
      m._pending = false; patchRow(m); markRead(net.id);
    } catch (err) { removeRow(id); say("Document could not be sent. Please try again."); }
    finally { sendingDoc = false; }
  }
  var pv = null;
  function openViewer(src) {
    if (!pv) {
      pv = document.createElement("div"); pv.id = "nwPhotoViewer"; pv.className = "ef-photo-viewer";
      pv.setAttribute("role", "dialog"); pv.setAttribute("aria-modal", "true"); pv.setAttribute("aria-label", "Photo viewer");
      pv.innerHTML = '<div class="ef-pv-bar"><button type="button" class="ef-pv-btn" data-pv="close">&#8592; Back</button></div><div class="ef-pv-stage" data-pv="stage"><img alt="Photo"></div><div class="ef-pv-hint">Tap the photo to zoom</div>';
      document.body.appendChild(pv);
      if (typeof window.efRegisterOverlay === "function") { try { window.efRegisterOverlay("nwphoto", pv, closeViewer); } catch (e) {} }   /* phone Back closes the photo */
      pv.addEventListener("click", function (e) {
        var t = e.target.closest("[data-pv]"); if (!t) return;
        var a = t.getAttribute("data-pv"), im = pv.querySelector("img");
        if (a === "close") closeViewer(); else if (a === "stage" && e.target === im) pv.classList.toggle("zoomed"); else if (a === "stage") closeViewer();
      });
    }
    pv.classList.remove("zoomed"); pv.querySelector("img").src = src; pv.classList.add("show"); root.classList.add("ef-pv-open");
  }
  function closeViewer() { if (!pv) return; pv.classList.remove("show", "zoomed"); root.classList.remove("ef-pv-open"); pv.querySelector("img").removeAttribute("src"); }

  /* ---------- join from inside a public network ---------- */
  async function joinCurrent() {
    var u = me(); if (!S.cur) return;
    if (!u) { say("Please sign in to join"); try { openLogin(); } catch (e) {} return; }
    var b = joinBar.querySelector("button"); b.disabled = true; b.textContent = "Joining…";
    var r = await db().from("network_members").insert({ network_id: S.cur.id, user_id: u.id, role: "member" });
    b.disabled = false;
    if (r.error && r.error.code !== "23505") { b.textContent = "Join"; say("Could not join" + why(r.error)); return; }
    S.member = true; S.role = "member"; S.joined.add(S.cur.id);
    K.typing.leave();
    K.typing.join("net-" + S.cur.id, { id: u.id, name: (u.user_metadata && u.user_metadata.name) || "Someone", avatar: "" }, function (list) { K.typing.render(msgsEl, list, true); });
    paintAccess(); say("You joined the network");
    var c = await memberCounts([S.cur.id]); updateMeta(c[S.cur.id]);
    if (!S.order.length) renderAll();
  }

  /* =========================================================
     INFO PANEL: members, invite, leave, delete
     ========================================================= */
  async function openInfo() {
    var net = S.cur; if (!net) return;
    closeDialog();
    var u = me();
    var d = document.createElement("div"); d.id = "nwDialog"; d.className = "nw-dialog";
    d.innerHTML = '<div class="nw-dialog-bg" data-d="close"></div><div class="nw-sheet tall" role="dialog" aria-label="Network info"><div class="nw-sheet-head"><b>Network info</b><button type="button" class="nw-ib sm" data-d="close" aria-label="Close">' + ICON.x + '</button></div><div id="nwInfoBody"><div class="nw-skel"><i></i><i></i></div></div></div>';
    document.body.appendChild(d); requestAnimationFrame(function () { d.classList.add("in"); });
    d.addEventListener("click", function (e) { if (e.target.closest("[data-d=close]")) closeDialog(); });

    var res = await Promise.all([db().from("network_members").select("user_id,role,joined_at").eq("network_id", net.id).order("joined_at", { ascending: true }).limit(200)]);
    var members = res[0].data || [];
    await loadProfiles(members.map(function (x) { return x.user_id; }).concat([net.owner_id]));
    var body = $("nwInfoBody"); if (!body) return;
    var isOwner = S.role === "owner";
    var html = '<div class="nw-info-top">' + netAva(net) + '<div><b>' + esc(net.name) + '</b><span class="nw-pill ' + net.type + '">' + (net.type === "private" ? ICON.lock + " Private" : ICON.globe + " Public") + "</span></div></div>" +
      (net.description ? '<p class="nw-info-desc">' + esc(net.description) + "</p>" : "") +
      '<div class="nw-info-sub">' + (net.type === "private" ? "Only members can see this chat." : "Anyone can read this chat. Joining lets you talk.") + "</div>";
    if (S.member) {
      html += '<div class="nw-sec">Invite people</div><div class="nw-invite"><input id="nwInvQ" placeholder="Search founders by name" autocomplete="off" aria-label="Search people"><div id="nwInvRes" class="nw-invres"></div></div>';
    }
    if (net.type === "public") html += '<button type="button" class="nw-ghost wide" id="nwShare">Copy invite link</button>';
    html += '<div class="nw-sec">Members · ' + members.length + '</div><div class="nw-members">' + members.map(function (x) {
      return '<div class="nw-mem"><span class="nm-ava">' + personAva(x.user_id) + "</span><b>" + esc(nameOf(x.user_id)) + "</b>" + (x.role === "owner" ? '<span class="nw-chip">Owner</span>' : "") + "</div>";
    }).join("") + "</div>";
    if (S.member && !isOwner) html += '<button type="button" class="nw-danger wide" id="nwLeave">Leave network</button>';
    if (isOwner) html += '<button type="button" class="nw-danger wide" id="nwDelete">Delete network</button>';
    body.innerHTML = html;

    var share = $("nwShare");
    if (share) share.addEventListener("click", function () { K.copy(location.origin + "/?network=" + net.id); });
    var leave = $("nwLeave");
    if (leave) leave.addEventListener("click", twoStep(leave, "Tap again to leave", async function () {
      var r = await db().from("network_members").delete().eq("network_id", net.id).eq("user_id", u.id);
      if (r.error) return say("Could not leave. Please try again.");
      S.joined.delete(net.id); closeDialog(); closeChat(); say("You left the network");
    }));
    var del = $("nwDelete");
    if (del) del.addEventListener("click", twoStep(del, "Tap again to delete for everyone", async function () {
      var r = await db().from("networks").delete().eq("id", net.id);
      if (r.error) return say("Could not delete the network.");
      S.joined.delete(net.id); closeDialog(); closeChat(); say("Network deleted");
    }));
    var q = $("nwInvQ");
    if (q) {
      var memberIds = new Set(members.map(function (x) { return x.user_id; }));
      q.addEventListener("input", debounce(async function () {
        var term = q.value.trim().replace(/[%_,()]/g, ""), box = $("nwInvRes"); if (!box) return;
        if (term.length < 2) { box.innerHTML = ""; return; }
        var r = await db().from("profiles").select("id,name,avatar_url").ilike("name", "%" + term + "%").limit(8);
        (r.data || []).forEach(function (p) { P[p.id] = p; });
        var list = (r.data || []).filter(function (p) { return p.id !== u.id && !memberIds.has(p.id); });
        box.innerHTML = list.length ? list.map(function (p) {
          return '<div class="nw-mem"><span class="nm-ava">' + personAva(p.id) + "</span><b>" + esc(p.name || "Member") + '</b><button type="button" class="nw-join-btn sm" data-inv-user="' + esc(p.id) + '">Invite</button></div>';
        }).join("") : '<div class="nw-hint">No one found.</div>';
      }, 260));
      $("nwInvRes").addEventListener("click", async function (e) {
        var b = e.target.closest("[data-inv-user]"); if (!b) return;
        b.disabled = true; b.textContent = "…";
        var r = await db().from("network_invites").insert({ network_id: net.id, invited_user_id: b.getAttribute("data-inv-user"), invited_by: u.id });
        if (r.error && r.error.code === "23505") { b.textContent = "Invited"; return say("Already invited"); }
        if (r.error) { b.disabled = false; b.textContent = "Invite"; return say("Could not send the invitation" + why(r.error)); }
        b.textContent = "Invited ✓"; say("Invitation sent");
      });
    }
  }
  function twoStep(btn, label, fn) {
    var armed = false, orig = btn.textContent, t;
    return function () {
      if (!armed) { armed = true; btn.textContent = label; btn.classList.add("armed"); t = setTimeout(function () { armed = false; btn.textContent = orig; btn.classList.remove("armed"); }, 3200); return; }
      clearTimeout(t); armed = false; btn.disabled = true; fn();
    };
  }

  /* =========================================================
     ENTRY POINTS: side menu, home button, share links
     ========================================================= */
  var NET_ICON = ICON.net;
  function addMenuButton() {
    var nav = document.querySelector("#drawer .drawer-nav");
    if (!nav || nav.querySelector(".nw-menu-btn")) return;
    var b = document.createElement("button");
    b.type = "button"; b.className = "nw-menu-btn"; b.setAttribute("data-efnet", "open");
    b.innerHTML = '<span class="nw-menu-ico">' + NET_ICON + '</span><span>Founder Networks</span><i class="nw-menu-badge" hidden></i>';
    nav.appendChild(b);
  }
  document.addEventListener("click", function (e) {
    var t = e.target && e.target.closest ? e.target.closest("[data-efnet='open']") : null;
    if (!t) return;
    e.preventDefault(); e.stopPropagation();
    if (!me()) { say("Log in to use Founder Networks."); try { if (typeof closeMenu === "function") closeMenu(); openLogin(); } catch (er) {} return; }
    openList();
  }, true);

  function init() {
    addMenuButton();
    /* deep link: /?network=<id> */
    try {
      var id = new URLSearchParams(location.search).get("network");
      if (id && /^[0-9a-f-]{36}$/i.test(id)) {
        var tries = 0, iv = setInterval(function () { tries++; if (db()) { clearInterval(iv); build(); openList(); openNetwork(id); } else if (tries > 30) clearInterval(iv); }, 300);
      }
    } catch (e) {}
    base();
    var n = 0, iv2 = setInterval(function () { n++; if (me()) { clearInterval(iv2); refreshInviteBadge(); } else if (n > 20) clearInterval(iv2); }, 1500);
    setInterval(function () { if (me() && document.visibilityState === "visible") scheduleAlerts(0); }, 45000);
    document.addEventListener("visibilitychange", function () { if (document.visibilityState === "visible" && me()) scheduleAlerts(200); });
    var c = db(); if (c && c.auth && c.auth.onAuthStateChange) { try { c.auth.onAuthStateChange(function () { setTimeout(refreshInviteBadge, 600); if (built) { S.joined = new Set(); if ($("efNet") && $("efNet").classList.contains("show")) loadTab(); } }); } catch (e) {} }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();

  window.efNetworks = { open: openList, openNetwork: openNetwork, setTab: function (t) { setTab(t); }, current: function () { return S.cur; }, member: function () { return !!S.member; } };
})();
