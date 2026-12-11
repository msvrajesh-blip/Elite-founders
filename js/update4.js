/* =========================================================
   EliteFounders Update 4
   - Messages + Notifications as full-screen pages (Android back button closes them)
   - Much faster messages / notifications (cached, fewer round trips, background prefetch)
   - Chat opens instantly, simple "search a builder and message" flow
   - Home: Instagram-style strip of people who messaged you
   - Settings page (alerts, install, privacy, log out), Followers / Following lists
   - Forgot password + set-new-password screens
   Wraps existing functions only; every call is guarded so it can never take the app down.
   ========================================================= */
(function () {
  "use strict";

  /* ---------------------------------------------------------
     helpers
     --------------------------------------------------------- */
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (v) { return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) { return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]; }); };
  function me() { try { return (typeof currentUser !== "undefined" && currentUser) ? currentUser : null; } catch (_) { return null; } }
  function uid() { var u = me(); return u ? u.id : null; }
  function db() { try { return (typeof efSupabase !== "undefined" && efSupabase) || null; } catch (_) { return null; } }
  function people() { try { return Array.isArray(dbPeople) ? dbPeople : []; } catch (_) { return []; } }
  function person(id) { var l = people(); for (var i = 0; i < l.length; i++) if (l[i] && l[i].id === id) return l[i]; return null; }
  function say(m) { try { toast(m); } catch (_) {} }
  function first(n) { return String(n || "").trim().split(/\s+/)[0] || ""; }
  function rel(t) { try { return typeof efRelativeTime === "function" ? efRelativeTime(t) : ""; } catch (_) { return ""; } }
  function avatarInner(name, url) {
    return url ? '<img src="' + esc(url) + '" alt="" loading="lazy" decoding="async">'
               : "<span>" + esc(String(name || "?").trim().slice(0, 1).toUpperCase() || "?") + "</span>";
  }
  function lsGet(k) { try { return localStorage.getItem(k); } catch (_) { return null; } }
  function guard(fn) { return function () { try { return fn.apply(this, arguments); } catch (e) { console.warn("EliteFounders update4:", e && e.message); } }; }
  function wrap(name, after, before) {
    var orig = window[name];
    if (typeof orig !== "function") return;
    window[name] = function () {
      if (before) { try { before.apply(this, arguments); } catch (e) { console.warn(e); } }
      var r = orig.apply(this, arguments);
      try { after.apply(this, arguments); } catch (e) { console.warn("EliteFounders update4:", e && e.message); }
      return r;
    };
  }
  var ICON_PENCIL = '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>';

  /* =========================================================
     1. FULL-SCREEN PAGES + BACK BUTTON (history stack)
     ========================================================= */
  var OV = { stack: [], swallow: 0, settle: [] }, OVERLAYS = {};
  function pageId() { var a = document.querySelector(".page.active"); return a ? a.id : "home"; }
  function flushSettle() { var q = OV.settle.splice(0); q.forEach(function (f) { try { f(); } catch (e) { console.warn(e); } }); }

  function registerOverlay(name, el, closeFn) {
    if (!el) return;
    OVERLAYS[name] = { el: el, close: closeFn };
    new MutationObserver(function () {
      var open = el.classList.contains("show"), idx = OV.stack.indexOf(name);
      if (open && idx < 0) {
        OV.stack.push(name);
        try { history.pushState({ efPage: pageId(), efDepth: OV.stack.length }, "", location.href); } catch (_) {}
      } else if (!open && idx >= 0) {
        OV.stack.splice(idx, 1); window.__efOverlayClosedAt = Date.now();
        var st = history.state;
        if (st && st.efDepth > OV.stack.length) { OV.swallow++; try { history.back(); } catch (_) { OV.swallow = 0; Promise.resolve().then(flushSettle); } }
        else Promise.resolve().then(flushSettle);
      }
    }).observe(el, { attributes: true, attributeFilter: ["class"] });
  }

  /* nav.js uses these when the browser skips history entries (it does this for entries made without a tap) */
  window.efOverlayInfo = function () { return { open: OV.stack.length, busy: OV.swallow > 0 }; };
  window.efOverlaySwallow = function () { if (OV.swallow > 0) { OV.swallow--; setTimeout(flushSettle, 0); return true; } return false; };
  window.efCloseTopOverlay = function () {
    var name = OV.stack.pop(), o = name && OVERLAYS[name];
    if (!o) return false;
    try { o.close(); } catch (e) { console.warn(e); }
    setTimeout(flushSettle, 0); return true;
  };
  window.efRegisterOverlay = registerOverlay;   /* lets Eagle, Networks and the new sheets join the Back-button stack */

  /* runs before the app's own popstate handler, so Back closes the top page instead of jumping Home */
  window.addEventListener("popstate", function (e) {
    if (OV.swallow > 0) { OV.swallow--; e.stopImmediatePropagation(); setTimeout(flushSettle, 0); return; }
    var depth = (e.state && e.state.efDepth) || 0;
    if (depth < OV.stack.length) {
      e.stopImmediatePropagation();
      while (OV.stack.length > depth) {
        var name = OV.stack.pop(), o = OVERLAYS[name];
        try { if (o) o.close(); } catch (err) { console.warn(err); }
      }
      setTimeout(flushSettle, 0);
      return;
    }
    if (depth > OV.stack.length) { e.stopImmediatePropagation(); try { history.back(); } catch (_) {} }
  }, true);

  /* close a page, wait for the browser history to settle, then navigate (avoids history races) */
  function closeThen(name, fn) {
    var o = OVERLAYS[name];
    if (!o || !o.el.classList.contains("show")) { fn(); return; }
    OV.settle.push(fn);
    o.close();
    setTimeout(flushSettle, 450);
  }

  /* =========================================================
     2. SIGNED-IN LOOK (header "My Profile" button removed after login)
     ========================================================= */
  function syncAuthLook() { document.body.classList.toggle("ef-authed", !!me()); }

  /* =========================================================
     3. MESSAGES: one fast data layer for the badge, Home strip and Messages page
     ========================================================= */
  var TH = { list: [], loaded: false, error: false, uid: null, at: 0, loading: null, again: false, prev: {} };
  function resetTH() { TH.list = []; TH.loaded = false; TH.error = false; TH.uid = null; TH.at = 0; TH.prev = {}; TH.quiet = false; }

  /* last-seen copy of the Messages list, kept on this phone only (cleared when you log out).
     The Home message strip is drawn from it the instant the app opens, then refreshed from the server. */
  var TH_KEY = "ef_threads_v1";
  function saveThreadCache(id, list) {
    try { localStorage.setItem(TH_KEY, JSON.stringify({ uid: id, ts: Date.now(), list: list.slice(0, 30) })); } catch (_) {}
  }
  function loadThreadCache(id) {
    try {
      var c = JSON.parse(localStorage.getItem(TH_KEY) || "null");
      if (!c || c.uid !== id || !Array.isArray(c.list) || !c.list.length || Date.now() - c.ts > 14 * 864e5) return false;
      TH.list = c.list; TH.loaded = true; TH.uid = id; TH.at = 0; TH.quiet = true;   /* quiet: no "new message" toasts for things already shown last time */
      return true;
    } catch (_) { return false; }
  }
  window.efClearMessageCache = function () { try { localStorage.removeItem(TH_KEY); } catch (_) {} };

  function previewOf(m, myId) {
    if (!m) return "Say hello";
    var body = m.deleted_at ? "Message deleted" : (m.text ? String(m.text).replace(/\s+/g, " ").slice(0, 70) : (m.image_path ? "Sent a photo" : (m.file_path ? "Sent a document" : "")));
    return (m.sender_id === myId ? "You: " : "") + body;
  }

  function fetchThreads() {
    var id = uid(), c = db();
    return Promise.resolve(c.from("conversations").select("id,user_a,user_b,created_at").or("user_a.eq." + id + ",user_b.eq." + id)).then(function (r1) {
      if (r1.error) throw r1.error;
      var convs = r1.data || [], ids = convs.map(function (x) { return x.id; });
      if (!ids.length) return [];
      var others = []; convs.forEach(function (cv) { var o = cv.user_a === id ? cv.user_b : cv.user_a; if (o && others.indexOf(o) < 0) others.push(o); });
      var unknown = others.filter(function (o) { return !person(o); });
      return Promise.resolve(window.efChatClear ? window.efChatClear.load() : null).then(function () { return Promise.all([
        c.from("messages").select("id,conversation_id,sender_id,text,image_path,file_path,deleted_at,created_at").in("conversation_id", ids).order("created_at", { ascending: false }).limit(Math.min(500, ids.length * 20)),
        c.from("messages").select("conversation_id").in("conversation_id", ids).neq("sender_id", id).eq("seen", false),
        unknown.length ? c.from("profiles").select("id,name,avatar_url").in("id", unknown) : Promise.resolve({ data: [] })
      ]).then(function (rs) {
        if (rs[0].error) throw rs[0].error;
        var latest = {}, unread = {}, extra = {};
        (rs[0].data || []).forEach(function (m) { var ca = window.efChatClear ? window.efChatClear.at("dm", m.conversation_id) : null; if (ca && m.created_at <= ca) return; if (!latest[m.conversation_id]) latest[m.conversation_id] = m; });
        (rs[1].data || []).forEach(function (m) { unread[m.conversation_id] = (unread[m.conversation_id] || 0) + 1; });
        (rs[2].data || []).forEach(function (p) { extra[p.id] = p; });
        var out = convs.map(function (cv) {
          var other = cv.user_a === id ? cv.user_b : cv.user_a, p = person(other) || extra[other] || {}, m = latest[cv.id];
          return { convId: cv.id, otherId: other, name: p.name || "Community member", avatar: p.avatar_url || null,
                   preview: m ? previewOf(m, id) : "Say hello", time: (m && m.created_at) || cv.created_at, unread: unread[cv.id] || 0 };
        });
        out.sort(function (a, b) { return new Date(b.time) - new Date(a.time); });
        return out;
      }); });
    });
  }

  function refreshThreads(force) {
    var id = uid();
    if (!id || !db()) { if (TH.loaded || TH.list.length) { resetTH(); paintMessages(); } return Promise.resolve([]); }
    if (TH.uid && TH.uid !== id) resetTH();
    if (TH.loading) { TH.again = true; return TH.loading; }
    if (!force && TH.loaded && Date.now() - TH.at < 8000) return Promise.resolve(TH.list);
    TH.loading = fetchThreads().then(function (list) {
      if (uid() !== id) return TH.list;
      announceIncoming(list);
      TH.list = list; TH.loaded = true; TH.error = false; TH.uid = id; TH.at = Date.now();
      saveThreadCache(id, list);
      paintMessages();
      return list;
    }).catch(function (e) {
      console.warn("EliteFounders messages:", (e && e.message) || e);
      if (!TH.loaded) { TH.error = true; paintMessages(); }
      return TH.list;
    }).then(function (r) {
      TH.loading = null;
      if (TH.again) { TH.again = false; refreshThreads(true); }
      return r;
    });
    return TH.loading;
  }

  function chatOpenWith(otherId) {
    var m = $("chatModal"), o = $("chatOtherId");
    return !!(m && m.classList.contains("show") && o && o.value === otherId);
  }
  function announceIncoming(list) {
    if (TH.loaded && !TH.quiet && document.visibilityState === "visible") {
      list.forEach(function (t) {
        if (t.unread > (TH.prev[t.otherId] || 0) && !chatOpenWith(t.otherId)) say((first(t.name) || "New message") + ": " + String(t.preview).slice(0, 44));
      });
    }
    var next = {}; list.forEach(function (t) { next[t.otherId] = t.unread; }); TH.prev = next; TH.quiet = false;
  }

  function unreadTotal() { return TH.list.reduce(function (n, t) { return n + (t.unread || 0); }, 0); }
  function paintBadge() {
    var b = $("msgBadge"), btn = $("msgBtn"), n = uid() ? unreadTotal() : 0;
    if (b) { b.textContent = n > 99 ? "99+" : String(n); b.style.display = n > 0 ? "flex" : "none"; }
    if (btn) btn.setAttribute("aria-label", n ? "Messages, " + n + " unread" : "Messages");
  }
  function chatIsOpen() { var m = $("chatModal"); return !!(m && m.classList.contains("show")); }
  window.efDesk = { threads: function () { return TH.loaded ? TH.list : null; }, refresh: function () { return refreshThreads(false); } };
  function paintMessages() {
    paintBadge();
    if (window.efDeskPaint) window.efDeskPaint();                  /* PC: conversation list beside the chat */
    /* While a chat is open, do not redraw the Home strip / Messages list underneath it (extra work = jank).
       They are redrawn as soon as the chat closes. */
    if (chatIsOpen()) { TH.dirty = true; return; }
    TH.dirty = false;
    renderStrip();
    if ($("inboxModal") && $("inboxModal").classList.contains("show")) renderInbox();
  }

  /* ---- Home strip: profiles with messages, like Instagram ---- */
  function renderStrip() {
    var home = $("home"), el = $("ef4DmStrip");
    if (!home) return;
    if (!uid() || !TH.loaded || !TH.list.length) { if (el) el.hidden = true; return; }
    if (!el) { el = document.createElement("section"); el.id = "ef4DmStrip"; el.className = "section ef4-dm"; home.insertBefore(el, home.firstChild); }
    el.hidden = false;
    var items = TH.list.slice().sort(function (a, b) { return (b.unread > 0) - (a.unread > 0) || new Date(b.time) - new Date(a.time); }).slice(0, 14).map(function (t) {
      return '<button type="button" class="ef4-dm-item' + (t.unread ? " unread" : "") + '" data-ef4-thread="' + esc(t.otherId) + '" aria-label="Open chat with ' + esc(t.name) + (t.unread ? ", " + t.unread + " unread" : "") + '">' +
        '<span class="ef4-dm-ava"><span>' + avatarInner(t.name, t.avatar) + "</span>" + (t.unread ? "<em>" + (t.unread > 9 ? "9+" : t.unread) + "</em>" : "") + "</span>" +
        "<b>" + esc(first(t.name) || "Member") + "</b><small>" + esc(String(t.preview).replace(/^You: /, "")) + "</small></button>";
    }).join("");
    var n = unreadTotal();
    var html = '<div class="section-head"><div><div class="section-title">Messages</div><div class="section-sub">' + (n ? n + " unread" : "Pick up where you left off.") + '</div></div><button class="text-link" data-action="open-inbox">Open inbox →</button></div><div class="ef4-dm-rail">' + items + "</div>";
    if (el.getAttribute("data-sig") !== html) { var rail = el.querySelector(".ef4-dm-rail"), sx = rail ? rail.scrollLeft : 0; el.innerHTML = html; el.setAttribute("data-sig", html); var nr = el.querySelector(".ef4-dm-rail"); if (nr && sx) nr.scrollLeft = sx; }
  }

  /* ---- Messages page ---- */
  var IB = { q: "" };
  function skeletonRows(n) { var s = ""; for (var i = 0; i < n; i++) s += '<div class="ef4-skel" aria-hidden="true"><i></i><span><b></b><b></b></span></div>'; return '<div role="status" aria-label="Loading">' + s + "</div>"; }
  function emptyBox(title, text, extra) { return '<div class="ef4-empty"><strong>' + esc(title) + "</strong>" + esc(text) + (extra || "") + "</div>"; }
  function personRow(p) {
    var sub = [p.offer && p.offer !== "Builder" ? p.offer : "", p.looking_for && p.looking_for !== "Open to building" ? "Looking for " + p.looking_for : ""].filter(Boolean).join(" · ") || "EliteFounders member";
    return '<button type="button" class="inbox-item ef4-row" data-ef4-thread="' + esc(p.id) + '"><span class="inbox-avatar">' + avatarInner(p.name, p.avatar_url) + '</span><span class="inbox-copy"><strong>' + esc(p.name || "Founder") + '</strong><span class="inbox-preview">' + esc(sub) + '</span></span><span class="ef4-btn primary">Message</span></button>';
  }
  function threadRow(t) {
    return '<button type="button" class="inbox-item' + (t.unread ? " has-unread" : "") + '" data-ef4-thread="' + esc(t.otherId) + '" aria-label="Open conversation with ' + esc(t.name) + (t.unread ? ", " + t.unread + " unread" : "") + '"><span class="inbox-avatar">' + avatarInner(t.name, t.avatar) + '</span><span class="inbox-copy"><strong>' + esc(t.name) + '</strong><span class="inbox-preview">' + esc(t.preview) + '</span></span><span class="inbox-trailing"><time>' + esc(rel(t.time)) + "</time>" + (t.unread ? '<span class="ef4-udot"></span>' : "") + "</span></button>";
  }
  function suggestions(n) {
    return people().filter(function (p) { return p && p.id && p.id !== uid(); }).slice(0, n).map(personRow).join("");
  }
  function renderInbox() {
    var list = $("inboxList"); if (!list) return;
    var q = IB.q.trim().toLowerCase(), html;
    if (q) {
      var res = people().filter(function (p) { return p && p.id && p.id !== uid() && (String(p.name || "") + " " + String(p.offer || "") + " " + String(p.looking_for || "")).toLowerCase().indexOf(q) >= 0; }).slice(0, 25);
      html = res.length ? '<div class="ef4-group">People</div>' + res.map(personRow).join("") : emptyBox("No builders found", "Try a different name or skill.");
    } else if (!TH.loaded) {
      html = TH.error ? emptyBox("Could not load messages", "Check your connection and try again.", '<div style="margin-top:12px"><button type="button" class="ef4-btn primary" data-ef4="retry-threads">Try again</button></div>') : skeletonRows(6);
    } else if (!TH.list.length) {
      var sug = suggestions(6);
      html = emptyBox("No conversations yet", "Search a builder above, or say hi to someone below.") + (sug ? '<div class="ef4-suggest-title">Suggested builders</div>' + sug : "");
    } else {
      html = TH.list.map(threadRow).join("");
    }
    if (list.__efSig === html && list.firstElementChild && !list.querySelector(".ef-list-loading")) return; /* nothing changed: do not touch the DOM */
    var top = list.scrollTop; list.innerHTML = html; list.__efSig = html; if (top) list.scrollTop = top;
  }
  window.openInbox = async function () {
    if (!db()) { if (typeof requireSupabase === "function") requireSupabase(); return; }
    if (!me()) { say("Please sign in to view messages"); if (typeof openLogin === "function") openLogin(); return; }
    IB.q = ""; var inp = $("ef4MsgSearch"); if (inp) inp.value = "";
    var il = $("inboxList"); if (il) il.__efSig = null;
    renderInbox();
    await refreshThreads(!TH.loaded || Date.now() - TH.at > 3000);
    renderInbox();
  };
  var badgeTimer = null;
  window.refreshMessageBadge = function () {
    /* While chatting, batch the background refreshes (sent + seen + echo events) into one. */
    if (chatIsOpen()) {
      clearTimeout(badgeTimer);
      badgeTimer = setTimeout(function () { refreshThreads(true); }, 1500);
      return Promise.resolve(TH.list);
    }
    return refreshThreads(true);
  };

  /* ---- Chat opens instantly (name + photo from cache), data loads in parallel ---- */
  var chatTok = 0, SEEN = { uid: null, ready: false, val: true };
  function seenPref() {
    var id = uid(), c = db();
    if (SEEN.uid === id && SEEN.ready) return Promise.resolve(SEEN.val);
    if (!c || !id) return Promise.resolve(true);
    return Promise.resolve(c.from("profiles").select("show_seen_status").eq("id", id).maybeSingle()).then(function (r) {
      SEEN = { uid: id, ready: true, val: !(r && r.data && r.data.show_seen_status === false) }; return SEEN.val;
    }, function () { return true; });
  }
  function paintChatHead(p) {
    var n = $("chatPersonName"), ph = $("chatPhotoDisplay");
    if (n) n.textContent = (p && p.name) || "Chat";
    if (ph) ph.innerHTML = p && p.avatar_url ? '<img src="' + esc(p.avatar_url) + '" alt="">' : esc(String((p && p.name) || "?").slice(0, 1).toUpperCase());
  }
  window.openChat = async function (otherId) {
    if (typeof requireSupabase === "function" && !requireSupabase()) return;
    if (!me()) { say("Please sign in to message"); if (typeof openLogin === "function") openLogin(); return; }
    if (!otherId) return;
    if (otherId === uid()) { say("You can't message yourself"); return; }
    var tok = ++chatTok, known = person(otherId), c = db();
    try { if (typeof messagesChannel !== "undefined" && messagesChannel) { c.removeChannel(messagesChannel); messagesChannel = null; } } catch (_) {}
    try { currentConversationId = null; } catch (_) {}
    paintChatHead(known);
    $("chatOtherId").value = otherId;
    $("chatMessages").innerHTML = '<div class="ef4-chat-skel" aria-hidden="true"><i></i><i></i><i></i></div>';
    var send = $("sendMessageBtn"); if (send) send.disabled = true;
    $("chatModal").classList.add("show");

    var convP = getOrCreateConversation(otherId);
    var profP = known ? Promise.resolve(known) : Promise.resolve(c.from("profiles").select("name,avatar_url").eq("id", otherId).maybeSingle()).then(function (r) { return r && r.data; }, function () { return null; });
    var seenP = seenPref();
    var res = await Promise.all([convP, seenP]);
    if (tok !== chatTok) return;
    var convId = res[0];
    if (!convId) { closeChat(); return; }
    currentConversationId = convId;
    efShowSeenStatus = res[1];
    var st = $("seenToggle"); if (st) st.checked = res[1];
    if (send) send.disabled = false;
    profP.then(function (p) { if (tok === chatTok && p) paintChatHead(p); });
    await loadMessages(convId, otherId);
    if (tok !== chatTok) return;
    subscribeToMessages(convId, otherId);
  };
  wrap("closeChat", function () { setTimeout(function () { if (TH.dirty) paintMessages(); refreshThreads(true); }, 120); }, function () { chatTok++; });
  wrap("toggleSeenStatus", function () { SEEN.ready = false; });

  /* =========================================================
     4. NOTIFICATIONS: cached + one query (names come from the people cache)
     ========================================================= */
  var NF = { list: [], loaded: false, error: false, uid: null, at: 0, loading: null, marked: {} };
  function resetNF() { NF.list = []; NF.loaded = false; NF.error = false; NF.uid = null; NF.at = 0; NF.marked = {}; }

  function fetchNotifs() {
    var id = uid(), c = db();
    return Promise.resolve(c.from("notifications").select("*").eq("recipient_id", id).order("created_at", { ascending: false }).limit(40)).then(function (r) {
      if (r.error) throw r.error;
      var rows = r.data || [], need = [];
      rows.forEach(function (x) { if (x.actor_id && !person(x.actor_id) && need.indexOf(x.actor_id) < 0) need.push(x.actor_id); });
      var extra = {};
      var pr = need.length ? Promise.resolve(c.from("profiles").select("id,name,avatar_url").in("id", need)).then(function (q) { (q.data || []).forEach(function (p) { extra[p.id] = p; }); }, function () {}) : Promise.resolve();
      var fids = []; rows.forEach(function (x) { if (String(x.type).toLowerCase() === "follow" && x.actor_id && fids.indexOf(x.actor_id) < 0) fids.push(x.actor_id); });
      var mine = {};
      var fp = fids.length ? Promise.resolve(c.from("follows").select("following_id").eq("follower_id", id).in("following_id", fids)).then(function (q) { ((q && q.data) || []).forEach(function (f) { mine[f.following_id] = true; }); }, function () {}) : Promise.resolve();
      return Promise.all([pr, fp]).then(function () {
        return rows.map(function (x) { x._actor = person(x.actor_id) || extra[x.actor_id] || null; x._new = !x.read; x._iFollow = !!mine[x.actor_id]; return x; });
      });
    });
  }
  function refreshNotifs(force) {
    var id = uid();
    if (!id || !db()) { resetNF(); return Promise.resolve([]); }
    if (NF.uid && NF.uid !== id) resetNF();
    if (NF.loading) return NF.loading;
    if (!force && NF.loaded && Date.now() - NF.at < 8000) return Promise.resolve(NF.list);
    NF.loading = fetchNotifs().then(function (list) {
      if (uid() !== id) return NF.list;
      NF.list = list; NF.loaded = true; NF.error = false; NF.uid = id; NF.at = Date.now(); return list;
    }).catch(function (e) {
      console.warn("EliteFounders notifications:", (e && e.message) || e);
      if (!NF.loaded) NF.error = true;
      return NF.list;
    }).then(function (r) { NF.loading = null; return r; });
    return NF.loading;
  }
  function verbOf(r) {
    var t = String(r.type || "comment").toLowerCase();
    var label = ({ post: "post", project: "project", idea: "idea", launch: "launch", tool: "tool" })[String(r.post_type || "post").toLowerCase()] || "post";
    if (t === "follow") return "started following you";
    if (t === "collab") return "added you as a collaborator on a post";
    if (t === "message") return "sent you a message";
    if (t === "like") return "liked your " + label;
    if (t === "reply") return "replied to your comment on " + label;
    if (t === "comment") return "commented on your " + label;
    return "interacted with your " + label;
  }
  /* ---- Instagram-style notifications: grouped by time, one clean line each, a small type icon on the photo, Follow back on new followers ---- */
  var NI = {
    like: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 2.7 5 6 5c2 0 3.4 1 4.2 2.3h3.6C14.6 6 16 5 18 5c3.3 0 5.1 3.4 3.6 6.8C19.5 16.4 12 21 12 21z" transform="translate(0 -.5) scale(.98)"/></svg>',
    comment: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M4 4h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-5 4v-4H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z"/></svg>',
    follow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2 20c.5-3.3 3-5 6-5M17 8v6M14 11h6"/></svg>',
    message: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3.4 20.4 21 12 3.4 3.6 3.3 10l12.6 2-12.6 2z"/></svg>'
  };
  function nfKind(r) { var t = String(r.type || "").toLowerCase(); return t === "reply" ? "comment" : (NI[t] ? t : "comment"); }
  function shortAgo(ts) {
    var d = (Date.now() - new Date(ts).getTime()) / 1000;
    if (!isFinite(d) || d < 60) return "now";
    if (d < 3600) return Math.floor(d / 60) + "m";
    if (d < 86400) return Math.floor(d / 3600) + "h";
    if (d < 604800) return Math.floor(d / 86400) + "d";
    return Math.floor(d / 604800) + "w";
  }
  function nfBucket(ts) {
    var d = (Date.now() - new Date(ts).getTime()) / 86400000;
    return d < 1 ? "Today" : d < 7 ? "This week" : d < 30 ? "This month" : "Earlier";
  }
  function nfFollowBtn(r) {
    var on = !!r._iFollow;
    return '<button type="button" class="nf-follow' + (on ? " on" : "") + '" data-nf-follow="' + esc(r.actor_id) + '" data-on="' + (on ? "1" : "0") + '">' + (on ? "Following" : "Follow back") + "</button>";
  }
  function notifRow(r, i) {
    var a = r._actor || {}, name = a.name || "A community member", t = String(r.type || "").toLowerCase(), k = nfKind(r);
    var line;
    if ((t === "comment" || t === "reply") && r.preview) line = "<b>" + esc(name) + "</b> " + (t === "reply" ? "replied: " : "commented: ") + '<span class="nf-q">' + esc(r.preview) + "</span>";
    else line = "<b>" + esc(name) + "</b> " + esc(verbOf(r)) + (r.preview && t === "message" ? ': <span class="nf-q">' + esc(r.preview) + "</span>" : ".");
    var right = t === "follow" && r.actor_id ? nfFollowBtn(r) : (r._new ? '<i class="nf-dot" aria-hidden="true"></i>' : "");
    return '<div class="nf-row' + (r._new ? " unread" : "") + '" role="button" tabindex="0" data-ef4-notif="' + i + '" aria-label="' + esc(name + " " + verbOf(r)) + '">' +
      '<span class="nf-ava">' + avatarInner(name, a.avatar_url) + '<i class="nf-type nf-t-' + k + '">' + NI[k] + "</i></span>" +
      '<span class="nf-copy">' + line + ' <time class="nf-time">' + esc(shortAgo(r.created_at)) + "</time></span>" + right + "</div>";
  }
  function renderNotifs() {
    var list = $("notificationsList"); if (!list) return;
    var html;
    if (!NF.loaded) html = NF.error ? emptyBox("Could not load notifications", "Check your connection and try again.", '<div style="margin-top:12px"><button type="button" class="ef4-btn primary" data-ef4="retry-notifs">Try again</button></div>') : skeletonRows(6);
    else if (!NF.list.length) html = '<div class="nf-empty"><span class="nf-empty-ico">' + NI.like + '</span><strong>No notifications yet</strong><p>When someone follows you, likes your post or comments, you will see it here.</p></div>';
    else {
      var groups = [], idx = {};
      NF.list.forEach(function (r, i) {
        var g = r._new ? "New" : nfBucket(r.created_at);
        if (idx[g] == null) { idx[g] = groups.length; groups.push({ n: g, rows: [] }); }
        groups[idx[g]].rows.push(notifRow(r, i));
      });
      html = groups.map(function (g) { return '<div class="ef4-group">' + g.n + "</div>" + g.rows.join(""); }).join("");
    }
    var top = list.scrollTop; list.innerHTML = html; if (top) list.scrollTop = top;
  }
  /* Follow back / Following straight from the notification */
  function nfToggleFollow(btn) {
    var id = btn.getAttribute("data-nf-follow"), c = db(), u = uid();
    if (!c || !u || !id || btn.disabled) return;
    var was = btn.getAttribute("data-on") === "1";
    btn.disabled = true;
    var op = was ? c.from("follows").delete().eq("follower_id", u).eq("following_id", id) : c.from("follows").insert({ follower_id: u, following_id: id });
    Promise.resolve(op).then(function (res) {
      btn.disabled = false;
      if (res && res.error && !(!was && /duplicate|23505/i.test(String(res.error.code || "") + String(res.error.message || "")))) { say("Could not update. Please try again."); return; }
      NF.list.forEach(function (r) { if (r.actor_id === id && String(r.type).toLowerCase() === "follow") r._iFollow = !was; });
      btn.setAttribute("data-on", was ? "0" : "1"); btn.classList.toggle("on", !was); btn.textContent = was ? "Follow back" : "Following";
      if (!was && typeof efNotifyFollow === "function") efNotifyFollow(id);
    }, function () { btn.disabled = false; say("Could not update. Please try again."); });
  }
  function markNotifsRead() {
    var ids = NF.list.filter(function (r) { return r._new && !r.read && !NF.marked[r.id]; }).map(function (r) { return r.id; });
    if (!ids.length || !db()) return;
    ids.forEach(function (i) { NF.marked[i] = 1; });
    var b = $("notifBadge"); if (b) { b.textContent = ""; b.style.display = "none"; }
    Promise.resolve(db().from("notifications").update({ read: true }).in("id", ids)).then(function (r) {
      if (r && r.error) { ids.forEach(function (i) { delete NF.marked[i]; }); return; }
      if (typeof scheduleNotificationBadgeRefresh === "function") scheduleNotificationBadgeRefresh(0);
    }, function () { ids.forEach(function (i) { delete NF.marked[i]; }); });
  }
  function alertPromptWanted() {
    if (!uid() || !("Notification" in window)) return false;
    if (window.efPushActive) return false;
    if (Notification.permission === "denied") return false;
    return !(Notification.permission === "granted" && lsGet("ef_update3_notifications_" + uid()) === "yes");
  }
  function renderAlertPrompt() {
    var box = $("ef4AlertPrompt"); if (!box) return;
    if (!alertPromptWanted()) { box.hidden = true; return; }
    box.hidden = false;
    box.innerHTML = '<span><b>Turn on notifications</b><br>Get alerts for new messages and activity, even when the app is closed.</span><button type="button" class="ef4-btn primary" data-ef3="notify">Enable</button>';
    if (typeof window.efRefreshAlertUI === "function") window.efRefreshAlertUI();
  }
  window.openNotifications = async function () {
    if (!db()) { if (typeof requireSupabase === "function") requireSupabase(); return; }
    if (!me()) { say("Please sign in to view notifications"); if (typeof openLogin === "function") openLogin(); return; }
    renderAlertPrompt();
    renderNotifs();
    await refreshNotifs(!NF.loaded || Date.now() - NF.at > 3000);
    renderNotifs();
    markNotifsRead();
  };
  wrap("refreshNotificationBadge", function () {
    var m = $("notificationsModal");
    if (m && m.classList.contains("show") && Date.now() - NF.at > 1500) refreshNotifs(true).then(function () { renderNotifs(); markNotifsRead(); });
  });
  function fireAction(attrs) {
    var b = document.createElement("button"); b.type = "button"; b.style.display = "none";
    Object.keys(attrs).forEach(function (k) { b.setAttribute(k, attrs[k]); });
    document.body.appendChild(b); try { b.click(); } finally { b.remove(); }
  }
  function openNotifTarget(r) {
    var t = String(r.type || "").toLowerCase();
    if (t === "message" && r.actor_id) { openChat(r.actor_id); return; }
    if (t === "follow" && r.actor_id) { closeThen("notifications", function () { if (typeof viewProfile === "function") viewProfile(r.actor_id); }); return; }
    if (r.post_type && r.post_id) {
      closeThen("notifications", function () { fireAction({ "data-action": "open-notification-target", "data-target-type": r.post_type, "data-target-id": r.post_id }); });
    }
  }

  /* =========================================================
     5. SETTINGS + FOLLOWERS pages (created here, same full-screen style)
     ========================================================= */
  function makePage(id, title, sub, bodyId, withSearch) {
    var el = document.createElement("div");
    el.className = "modal ef-page"; el.id = id; el.setAttribute("aria-label", title);
    el.innerHTML = '<div class="modal-box ef-page-box"><div class="modal-head ef-page-head"><button type="button" class="close" data-ef4="close-page" data-page-id="' + id + '" aria-label="Back">×</button><div class="ef-page-title"><b id="' + id + 'Title">' + esc(title) + '</b><div class="ef-modal-subtitle">' + esc(sub) + '</div></div></div><div class="ef4-scroll" id="' + bodyId + '"></div></div>';
    document.body.appendChild(el);
    return el;
  }
  function setRow(title, small, right, attrs) {
    var tag = attrs ? "button" : "div";
    return "<" + tag + ' class="ef4-set-row' + (attrs && attrs.indexOf("danger") >= 0 ? " danger" : "") + '"' + (attrs ? ' type="button" ' + attrs.replace("danger", "") : "") + "><span><strong>" + title + "</strong>" + (small ? "<small>" + small + "</small>" : "") + "</span>" + (right || "") + "</" + tag + ">";
  }
  function renderSettings() {
    var body = $("ef4SettingsBody"); if (!body) return;
    var u = me(), p = u ? person(u.id) : null, html = "";
    if (u) {
      html += '<div class="ef4-me"><span class="inbox-avatar">' + avatarInner((p && p.name) || (u.user_metadata && u.user_metadata.name) || u.email, p && p.avatar_url) + '</span><span><strong>' + esc((p && p.name) || (u.user_metadata && u.user_metadata.name) || "Your account") + "</strong><small>" + esc(u.email || "") + "</small></span></div>";
      html += setRow("Edit profile", "Photo, bio, what you build and who you want to meet", "›", 'data-ef4="set-edit"');
      html += setRow("View my profile", "See how others see you", "›", 'data-ef4="set-profile"');
    } else {
      html += setRow("Sign in or create an account", "Join the community of builders", "›", 'data-ef4="set-login"');
    }
    html += '<div class="ef4-set-group">Alerts</div>';
    html += setRow("Notifications", '<span data-ef3="notify-status"></span>', '<button type="button" class="ef4-btn" data-ef3="notify">Enable</button>');
    if (u) html += '<div class="ef4-set-group">Privacy</div>' + setRow("Show seen status in chats", "Let people see when you have read their message", '<button type="button" class="ef4-switch" role="switch" aria-checked="true" id="ef4SeenSwitch" data-ef4="seen" aria-label="Show seen status" disabled></button>');
    html += '<div class="ef4-set-group">App</div>';
    html += setRow("Install app", '<span data-ef3="install-status"></span>', '<button type="button" class="ef4-btn" data-ef3="install">Install</button>');
    html += '<div class="ef4-set-group">About</div>';
    html += setRow("Privacy Policy", "", "›", 'data-ef4="go" data-go="privacy"') + setRow("Terms & Conditions", "", "›", 'data-ef4="go" data-go="terms"') + setRow("Cookies Policy", "", "›", 'data-ef4="go" data-go="cookies"') + setRow("About EliteFounders", "", "›", 'data-ef4="go" data-go="about"');
    html += '<div class="ef4-set-group">Support</div>';
    html += '<a class="ef4-set-row" style="text-decoration:none" href="mailto:msvrajesh2010@gmail.com?subject=EliteFounders%20support"><span><strong>Contact support</strong><small>msvrajesh2010@gmail.com</small></span><span>›</span></a>';
    if (u) {
      html += '<a class="ef4-set-row" style="text-decoration:none" href="mailto:msvrajesh2010@gmail.com?subject=Account%20deletion%20request&body=Please%20delete%20my%20EliteFounders%20account%20(' + encodeURIComponent(u.email || "") + ').">' + "<span><strong>Request account deletion</strong><small>We will process it by email</small></span><span>›</span></a>";
      html += setRow("Log out", "", "", 'data-ef4="set-logout" danger');
    }
    body.innerHTML = html;
    if (typeof window.efRefreshAlertUI === "function") window.efRefreshAlertUI();
    if (u) seenPref().then(function (v) { var sw = $("ef4SeenSwitch"); if (sw) { sw.setAttribute("aria-checked", v ? "true" : "false"); sw.disabled = false; } });
  }
  function openSettings() {
    try { if (typeof closeMenu === "function") closeMenu(); } catch (_) {}
    renderSettings(); $("ef4Settings").classList.add("show");
  }

  var FL = { token: 0 };
  async function openFollowList(kind, pid) {
    var c = db(); if (!c || !pid) return;
    var tok = ++FL.token, body = $("ef4PeopleBody");
    $("ef4PeopleTitle").textContent = kind === "followers" ? "Followers" : "Following";
    body.innerHTML = skeletonRows(6); $("ef4People").classList.add("show");
    try {
      var col = kind === "followers" ? "following_id" : "follower_id", sel = kind === "followers" ? "follower_id" : "following_id";
      var r = await c.from("follows").select(sel).eq(col, pid).limit(300);
      if (tok !== FL.token) return;
      if (r.error) throw r.error;
      var ids = []; (r.data || []).forEach(function (x) { if (x[sel] && ids.indexOf(x[sel]) < 0) ids.push(x[sel]); });
      if (ids.some(function (i) { return !person(i); }) && typeof loadPeopleFromDatabase === "function") { try { await loadPeopleFromDatabase(""); } catch (_) {} }
      if (tok !== FL.token) return;
      var list = ids.map(person).filter(Boolean);
      body.innerHTML = list.length ? list.map(function (p) {
        var self = p.id === uid();
        return '<div class="ef4-row"><button type="button" class="inbox-item ef4-row" style="flex:1;padding:0!important" data-ef4="open-person" data-id="' + esc(p.id) + '"><span class="inbox-avatar">' + avatarInner(p.name, p.avatar_url) + '</span><span class="inbox-copy"><strong>' + esc(p.name || "Founder") + '</strong><span class="inbox-preview">' + esc(p.offer && p.offer !== "Builder" ? p.offer : "EliteFounders member") + "</span></span></button>" + (self ? "" : '<button type="button" class="ef4-btn" data-ef4-thread="' + esc(p.id) + '">Message</button>') + "</div>";
      }).join("") : emptyBox(kind === "followers" ? "No followers yet" : "Not following anyone yet", kind === "followers" ? "When people follow this profile they will appear here." : "Find builders in People and tap Follow.");
    } catch (e) {
      if (tok === FL.token) body.innerHTML = emptyBox("Could not load this list", "Check your connection and try again.");
      console.warn("EliteFounders follow list:", e && e.message);
    }
  }

  /* =========================================================
     6. FORGOT PASSWORD + SET NEW PASSWORD
     ========================================================= */
  var RESET_URL = "https://www.elitefounders.online/";
  async function sendReset() {
    var c = db(), inp = $("loginEmail"), email = inp ? inp.value.trim() : "";
    if (!c) { say("Please check your connection and try again"); return; }
    if (!email) { say("Type your email above, then tap Forgot password"); if (inp) inp.focus(); return; }
    try {
      var r = await c.auth.resetPasswordForEmail(email, { redirectTo: RESET_URL });
      if (r && r.error) { say(r.error.message || "Could not send the reset email"); return; }
      say("If that email has an account, a reset link is on its way.");
    } catch (e) { say("Could not send the reset email. Please try again."); }
  }
  var resetShown = false;
  function showReset() {
    if (resetShown) return; resetShown = true;
    var m = $("ef4ResetModal"); if (m) { try { document.querySelectorAll(".modal.show").forEach(function (x) { if (x !== m && x.id !== "ef4ResetModal") x.classList.remove("show"); }); } catch (_) {} m.classList.add("show"); }
  }
  async function savePassword() {
    var a = $("ef4NewPw").value, b = $("ef4NewPw2").value, c = db();
    if (a.length < 6) { say("Use at least 6 characters"); return; }
    if (a !== b) { say("The two passwords do not match"); return; }
    if (!c) return;
    var btn = document.querySelector('#ef4ResetModal [data-ef4="save-pw"]'); if (btn) btn.disabled = true;
    try {
      var r = await c.auth.updateUser({ password: a });
      if (r && r.error) { say(r.error.message || "Could not save the password"); return; }
      $("ef4ResetModal").classList.remove("show"); $("ef4NewPw").value = ""; $("ef4NewPw2").value = "";
      say("Password updated. You are signed in.");
      try { history.replaceState({ efPage: "home" }, "", location.pathname + "#home"); } catch (_) {}
    } catch (e) { say("Could not save the password. Please try again."); }
    finally { if (btn) btn.disabled = false; }
  }

  /* =========================================================
     7. CLICKS
     ========================================================= */
  document.addEventListener("click", function (e) {
    var t = e.target;
    if (!t || !t.closest) return;

    var th = t.closest("[data-ef4-thread]");
    if (th) { e.preventDefault(); openChat(th.getAttribute("data-ef4-thread")); return; }

    var nfb = t.closest("[data-nf-follow]");
    if (nfb) { e.preventDefault(); e.stopPropagation(); nfToggleFollow(nfb); return; }

    var nt = t.closest("[data-ef4-notif]");
    if (nt) { var r = NF.list[Number(nt.getAttribute("data-ef4-notif"))]; if (r) openNotifTarget(r); return; }

    if (t.closest('[data-action="ef-settings"]')) { e.preventDefault(); openSettings(); return; }

    if (t.closest('[data-ef3="notify"]')) { setTimeout(function () { renderAlertPrompt(); }, 1600); }

    var a = t.closest("[data-ef4]");
    if (a) {
      var k = a.getAttribute("data-ef4");
      if (k === "forgot") sendReset();
      else if (k === "save-pw") savePassword();
      else if (k === "retry-threads") { TH.error = false; renderInbox(); refreshThreads(true); }
      else if (k === "retry-notifs") { NF.error = false; renderNotifs(); refreshNotifs(true).then(function () { renderNotifs(); markNotifsRead(); }); }
      else if (k === "close-page") { var pg = $(a.getAttribute("data-page-id")); if (pg) pg.classList.remove("show"); }
      else if (k === "go") { var go = a.getAttribute("data-go"); closeThen("settings", function () { if (typeof showPage === "function") showPage(go); }); }
      else if (k === "set-edit") closeThen("settings", function () { if (typeof editProfile === "function") editProfile(); });
      else if (k === "set-profile") closeThen("settings", function () { var b = document.querySelector('[data-action="my-profile"]'); if (b) b.click(); else if (typeof showPage === "function") showPage("profile"); });
      else if (k === "set-login") closeThen("settings", function () { if (typeof openLogin === "function") openLogin(); });
      else if (k === "set-logout") closeThen("settings", function () { if (typeof signOutUser === "function") signOutUser(); });
      else if (k === "open-person") { var pid = a.getAttribute("data-id"); closeThen("people", function () { if (typeof viewProfile === "function") viewProfile(pid); }); }
      else if (k === "seen") {
        var c = db(), sw = a, on = sw.getAttribute("aria-checked") !== "true";
        if (c && uid()) {
          sw.setAttribute("aria-checked", on ? "true" : "false"); sw.disabled = true;
          Promise.resolve(c.from("profiles").update({ show_seen_status: on }).eq("id", uid())).then(function (r) {
            sw.disabled = false;
            if (r && r.error) { sw.setAttribute("aria-checked", on ? "false" : "true"); say("Could not update the setting"); return; }
            SEEN = { uid: uid(), ready: true, val: on }; try { efShowSeenStatus = on; } catch (_) {}
            say(on ? "Seen status is now visible" : "Seen status is now hidden");
          }, function () { sw.disabled = false; sw.setAttribute("aria-checked", on ? "false" : "true"); });
        }
      }
      return;
    }

    var stat = t.closest(".profile-box-pro .stat-pro");
    if (stat) {
      var box = $("profileBox"), pid2 = (box && box.dataset.profileId) || ((box && box.dataset.isOwn === "true") ? uid() : null);
      if (stat.querySelector("#statFollowers")) openFollowList("followers", pid2);
      else if (stat.querySelector("#statFollowing")) openFollowList("following", pid2);
    }
  });

  document.addEventListener("input", function (e) {
    if (e.target && e.target.id === "ef4MsgSearch") { IB.q = e.target.value || ""; renderInbox(); }
  });

  /* =========================================================
     8. WIRING
     ========================================================= */
  var lastUid = undefined;
  function onUserChange() {
    syncAuthLook();
    var id = uid();
    if (id === lastUid) return;
    lastUid = id;
    resetTH(); resetNF(); SEEN.ready = false;
    if (id) loadThreadCache(id);                                     /* Home strip appears at once from the last-seen list */
    paintMessages();
    if (id) { refreshThreads(true); setTimeout(function () { refreshNotifs(false); }, 250); } /* prefetch so both pages open instantly */
  }

  function init() {
    /* pages that do not exist in the HTML */
    var settings = makePage("ef4Settings", "Settings", "Account, alerts and app", "ef4SettingsBody");
    var follow = makePage("ef4People", "Followers", "People in this community", "ef4PeopleBody");
    var reset = document.createElement("div");
    reset.className = "modal"; reset.id = "ef4ResetModal"; reset.setAttribute("role", "dialog"); reset.setAttribute("aria-modal", "true");
    reset.innerHTML = '<div class="modal-box auth-box"><div class="modal-head"><div><b>Set a new password</b><div class="auth-sub">Choose a password you have not used before.</div></div></div><div class="form-grid"><div class="field full"><label>New password</label><input id="ef4NewPw" type="password" autocomplete="new-password" placeholder="At least 6 characters"></div><div class="field full"><label>Confirm password</label><input id="ef4NewPw2" type="password" autocomplete="new-password" placeholder="Type it again"></div></div><button type="button" class="btn primary auth-submit" data-ef4="save-pw">Save password</button></div>';
    document.body.appendChild(reset);

    /* compose shortcut in the Messages header: focus the search box */
    var head = document.querySelector("#inboxModal .ef-page-head");
    if (head && !head.querySelector(".ef4-headbtn")) {
      var b = document.createElement("button"); b.type = "button"; b.className = "ef4-headbtn"; b.setAttribute("aria-label", "New message"); b.innerHTML = ICON_PENCIL;
      b.addEventListener("click", function () { var i = $("ef4MsgSearch"); if (i) { i.focus(); i.scrollIntoView({ block: "nearest" }); } });
      head.appendChild(b);
    }

    registerOverlay("inbox", $("inboxModal"), function () { closeModal("inboxModal"); });
    registerOverlay("notifications", $("notificationsModal"), function () { closeModal("notificationsModal"); });
    registerOverlay("chat", $("chatModal"), function () { closeChat(); });
    registerOverlay("settings", settings, function () { settings.classList.remove("show"); });
    registerOverlay("people", follow, function () { follow.classList.remove("show"); });

    wrap("updateAuthUI", syncAuthLook);
    wrap("loadCommunityData", function () {
      Promise.resolve().then(function () {
        if (typeof window.efRenderFallbacks === "function") window.efRenderFallbacks();
        renderStrip();
      });
    });

    /* password recovery link: Supabase tells us, and we also read the URL as a backup */
    var c = db();
    var recoveryInUrl = /type=recovery/.test(location.hash || "");
    if (c && c.auth && typeof c.auth.onAuthStateChange === "function") {
      try { c.auth.onAuthStateChange(function (ev) { if (ev === "PASSWORD_RECOVERY") setTimeout(showReset, 300); }); } catch (_) {}
    }
    if (recoveryInUrl) { var tries = 0, iv = setInterval(function () { tries++; if (uid()) { clearInterval(iv); showReset(); } else if (tries > 40) clearInterval(iv); }, 500); }

    onUserChange();
    setInterval(onUserChange, 1200);
    document.addEventListener("visibilitychange", function () { if (!document.hidden && uid()) { refreshThreads(false); } });
    window.addEventListener("online", function () { if (uid()) { refreshThreads(true); refreshNotifs(true); } });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", guard(init), { once: true });
  else guard(init)();
})();
