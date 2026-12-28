/* message-alert.js - while the app is open, a new chat message, network message or new follower shows a glass banner, plays a short sound and vibrates.
   - Banner: tap it to open the chat, swipe it up or tap x to dismiss, it hides by itself after a few seconds.
   - Sound: made with the Web Audio API (no sound file). Browsers only allow sound after the first tap on the page, so it is unlocked on the first touch.
   - No alert while you are already reading that chat, and none while the app is in the background (the phone notification covers that case).
   - Settings > Notifications > "Message sound" switches the sound off (the banner stays).
   Nothing here changes how messages are sent or stored. */
(function () {
  "use strict";
  if (window.__efMsgAlert) return; window.__efMsgAlert = true;

  var K_SOUND = "ef_msg_sound";
  var ctx = null, channel = null, subUser = null, seen = {}, convCache = {}, nameCache = {};
  var hideTimer = null, banner = null;
  window.efGlassAlerts = true;      /* the plain "New message" / "New notification" toasts step aside: this banner replaces them */

  function sb() { try { return typeof efSupabase !== "undefined" ? efSupabase : null; } catch (e) { return null; } }
  function me() { try { return (typeof currentUser !== "undefined" && currentUser && currentUser.id) || null; } catch (e) { return null; } }
  function soundOn() { try { return localStorage.getItem(K_SOUND) !== "off"; } catch (e) { return true; } }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function trunc(s, n) { s = String(s == null ? "" : s).replace(/\s+/g, " ").trim(); return s.length > n ? s.slice(0, n - 1) + "\u2026" : s; }

  /* ---------- sound ---------- */
  function unlock() {
    try {
      var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      if (!ctx) ctx = new AC();
      if (ctx.state === "suspended") ctx.resume();
    } catch (e) {}
  }
  ["touchstart", "pointerdown", "click", "keydown"].forEach(function (ev) { document.addEventListener(ev, unlock, { passive: true, capture: true }); });

  /* Eagle-free, file-free sound made with the Web Audio API: a soft "water drop" followed by glass bells.
     message  = drop + two bells (E6, B6)       network = lower drop + a quick rising chord (C6, G6, C7)       activity = one light bell (A6) */
  function bell(c, bus, t, f, dur, vol) {
    [[1, 1], [2.76, 0.26], [5.4, 0.08]].forEach(function (p) {
      var o = c.createOscillator(), g = c.createGain();
      o.type = "sine"; o.frequency.value = f * p[0];
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol * p[1]), t + 0.007);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur / (p[0] > 1 ? 1.8 : 1));
      o.connect(g); g.connect(bus); o.start(t); o.stop(t + dur + 0.05);
    });
  }
  function drop(c, bus, t, f0, f1, dur, vol) {
    var o = c.createOscillator(), g = c.createGain();
    o.type = "sine"; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.05);
    o.connect(g); g.connect(bus); o.start(t); o.stop(t + dur + 0.08);
  }
  function playSound(kind) {
    if (!soundOn()) return;
    try {
      if (!ctx) return;                                   /* the person has not touched the page yet: the browser would block it anyway */
      if (ctx.state === "suspended") ctx.resume();
      var t = ctx.currentTime + 0.02;
      var out = ctx.createGain(); out.gain.value = 0.85; out.connect(ctx.destination);
      var dry = ctx.createGain(), wet = ctx.createGain(), dl = ctx.createDelay(0.3), fb = ctx.createGain();
      dl.delayTime.value = 0.12; fb.gain.value = 0.26; wet.gain.value = 0.3;
      dry.connect(out); dry.connect(dl); dl.connect(fb); fb.connect(dl); dl.connect(wet); wet.connect(out);   /* soft echo = the "glass" shimmer */
      if (kind === "network") {
        drop(ctx, dry, t, 430, 780, 0.09, 0.2);
        bell(ctx, dry, t + 0.07, 1046.5, 0.5, 0.2); bell(ctx, dry, t + 0.16, 1568, 0.5, 0.18); bell(ctx, dry, t + 0.25, 2093, 0.6, 0.16);
      } else if (kind === "activity") {
        drop(ctx, dry, t, 700, 1180, 0.07, 0.12);
        bell(ctx, dry, t + 0.06, 1760, 0.55, 0.18);
      } else {
        drop(ctx, dry, t, 520, 980, 0.09, 0.22);
        bell(ctx, dry, t + 0.07, 1318.5, 0.55, 0.24); bell(ctx, dry, t + 0.17, 1975.5, 0.6, 0.17);
      }
      setTimeout(function () { try { out.disconnect(); } catch (e) {} }, 2200);
    } catch (e) {}
  }
  function ding(kind) { playSound(kind || "message"); }
  window.efPlaySound = playSound;
  function buzz() { try { if (navigator.vibrate) navigator.vibrate([70, 40, 70]); } catch (e) {} }

  /* ---------- banner ---------- */
  function injectStyle() {
    if (document.getElementById("efMsgAlertCss")) return;
    var st = document.createElement("style"); st.id = "efMsgAlertCss";
    st.textContent =
      ".ef-mb{position:fixed;left:50%;top:calc(env(safe-area-inset-top,0px) + 10px);transform:translate(-50%,-150%) scale(.96);width:min(420px,calc(100vw - 20px));z-index:9000;display:flex;align-items:center;gap:12px;padding:11px 12px 11px 11px;border-radius:22px;" +
        "background:linear-gradient(135deg,rgba(255,255,255,.66),rgba(255,255,255,.36));-webkit-backdrop-filter:blur(24px) saturate(180%);backdrop-filter:blur(24px) saturate(180%);" +
        "color:#1b1a16;border:1px solid rgba(255,255,255,.6);box-shadow:0 14px 38px rgba(20,32,26,.22),0 2px 6px rgba(20,32,26,.08),inset 0 1px 0 rgba(255,255,255,.8);" +
        "transition:transform .34s cubic-bezier(.2,.9,.3,1.12),opacity .22s;opacity:0;cursor:pointer;touch-action:pan-x;overflow:hidden}" +
      ".ef-mb::before{content:'';position:absolute;inset:0;border-radius:inherit;pointer-events:none;background:radial-gradient(120% 140% at 0% 0%,rgba(255,255,255,.55),rgba(255,255,255,0) 55%)}" +
      ".ef-mb.show{transform:translate(-50%,0) scale(1);opacity:1}" +
      ".ef-mb-av{position:relative;width:42px;height:42px;border-radius:50%;background:rgba(31,111,84,.16);color:var(--p-accent,#1f6f54);display:grid;place-items:center;font-weight:800;font-size:16px;flex:none}" +
      ".ef-mb-av>img,.ef-mb-av>span.t{width:100%;height:100%;border-radius:50%;object-fit:cover;display:grid;place-items:center}" +
      ".ef-mb-kind{position:absolute;right:-3px;bottom:-3px;width:18px;height:18px;border-radius:50%;display:grid;place-items:center;background:var(--p-accent,#1f6f54);color:#fff;border:2px solid rgba(255,255,255,.9)}" +
      ".ef-mb-kind svg{width:9px;height:9px;display:block}" +
      ".ef-mb-kind.heart{background:#e0453e}.ef-mb-kind.net{background:#c2542d}" +
      ".ef-mb-tx{position:relative;min-width:0;flex:1;display:grid;gap:2px}" +
      ".ef-mb-tx b{font-size:13.5px;font-weight:750;color:#14201a;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}" +
      ".ef-mb-tx span{font-size:13px;color:#3d3a31;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}" +
      ".ef-mb-time{position:relative;flex:none;align-self:flex-start;font-size:11px;font-weight:650;color:rgba(40,38,32,.55);margin-top:2px}" +
      ".ef-mb-x{position:relative;flex:none;width:28px;height:28px;border:0;border-radius:50%;background:rgba(0,0,0,.06);color:rgba(40,38,32,.6);font-size:18px;line-height:1;padding:0}" +
      "html[data-theme=\"dark\"] .ef-mb{background:linear-gradient(135deg,rgba(52,50,43,.62),rgba(22,21,17,.42));color:#efe9dc;border-color:rgba(255,255,255,.16);box-shadow:0 14px 38px rgba(0,0,0,.55),inset 0 1px 0 rgba(255,255,255,.14)}" +
      "html[data-theme=\"dark\"] .ef-mb::before{background:radial-gradient(120% 140% at 0% 0%,rgba(255,255,255,.14),rgba(255,255,255,0) 55%)}" +
      "html[data-theme=\"dark\"] .ef-mb-tx b{color:#f4efe4}html[data-theme=\"dark\"] .ef-mb-tx span{color:#cfc8b8}html[data-theme=\"dark\"] .ef-mb-time{color:rgba(239,233,220,.55)}" +
      "html[data-theme=\"dark\"] .ef-mb-av{background:rgba(127,202,166,.18);color:#7fcaa6}html[data-theme=\"dark\"] .ef-mb-kind{border-color:rgba(40,38,32,.9)}" +
      "html[data-theme=\"dark\"] .ef-mb-x{background:rgba(255,255,255,.1);color:rgba(239,233,220,.7)}" +
      "@supports not ((-webkit-backdrop-filter:blur(1px)) or (backdrop-filter:blur(1px))){.ef-mb{background:rgba(255,255,255,.96)}html[data-theme=\"dark\"] .ef-mb{background:rgba(37,34,27,.97)}}" +
      "@media (prefers-reduced-motion:reduce){.ef-mb{transition:opacity .2s}}";
    document.head.appendChild(st);
  }

  function hide() {
    clearTimeout(hideTimer);
    if (banner) banner.classList.remove("show");
  }

  var KIND_ICON = {
    message: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M3.4 20.4 21 12 3.4 3.6 3.3 10l12.6 2-12.6 2z"/></svg>',
    net: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><circle cx="9" cy="8" r="3"/><circle cx="17" cy="10" r="2.2"/><path d="M3 19c.6-3 3-4.6 6-4.6s5.4 1.6 6 4.6"/></svg>',
    follow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M8 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2 20c.5-3.3 3-5 6-5M17 8v6M14 11h6"/></svg>',
    heart: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 2.7 5 6 5c2 0 3.4 1 4.2 2.3h3.6C14.6 6 16 5 18 5c3.3 0 5.1 3.4 3.6 6.8C19.5 16.4 12 21 12 21z"/></svg>',
    comment: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M4 4h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-5 4v-4H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z"/></svg>'
  };

  /* info: { kind: "chat"|"network"|"activity", target, name, avatar, text, icon, sound } */
  function show(info) {
    injectStyle();
    if (!banner) {
      banner = document.createElement("div"); banner.className = "ef-mb"; banner.setAttribute("role", "alert");
      document.body.appendChild(banner);
      var y0 = null;
      banner.addEventListener("touchstart", function (e) { y0 = e.touches[0].clientY; }, { passive: true });
      banner.addEventListener("touchmove", function (e) { if (y0 !== null && e.touches[0].clientY - y0 < -28) { y0 = null; hide(); } }, { passive: true });
      banner.addEventListener("click", function (e) {
        if (e.target.closest(".ef-mb-x")) { hide(); return; }
        var kind = banner.getAttribute("data-kind"), target = banner.getAttribute("data-target"); hide();
        try {
          if (kind === "chat") { if (target && typeof openChat === "function") openChat(target); }
          else if (kind === "network") { if (window.efNetworks) { window.efNetworks.open(); if (target) window.efNetworks.openNetwork(target); } }
          else if (kind === "follow") { if (target && typeof viewProfile === "function") viewProfile(target); else if (typeof openNotifications === "function") openNotifications(); }
          else if (kind === "activity" && target && target.indexOf("~") > 0) {
            var p = target.split("~");
            if (p[0] === "problem" && window.efOpportunity) window.efOpportunity.openProblem(p[1]);
            else if (window.efOpenShared) window.efOpenShared(p[0], p[1]);
          }
          else if (typeof openNotifications === "function") openNotifications();
        } catch (x) {}
      });
    }
    var kind = info.kind || "chat", icon = info.icon || (kind === "network" ? "net" : "message");
    var initial = (info.name || "?").trim().slice(0, 1).toUpperCase();
    banner.setAttribute("data-kind", kind); banner.setAttribute("data-target", info.target || "");
    banner.innerHTML =
      '<div class="ef-mb-av">' + (info.avatar ? '<img src="' + esc(info.avatar) + '" alt="">' : '<span class="t">' + esc(initial) + '</span>') + '<i class="ef-mb-kind ' + (icon === "heart" ? "heart" : icon === "net" ? "net" : "") + '">' + (KIND_ICON[icon] || KIND_ICON.message) + '</i></div>' +
      '<div class="ef-mb-tx"><b>' + esc(info.name || "New message") + '</b><span>' + esc(info.text) + '</span></div>' +
      '<span class="ef-mb-time">now</span>' +
      '<button type="button" class="ef-mb-x" aria-label="Dismiss">\u00d7</button>';
    void banner.offsetWidth;
    banner.classList.add("show");
    clearTimeout(hideTimer);
    hideTimer = setTimeout(hide, 5500);
    ding(info.sound || (kind === "network" ? "network" : kind === "chat" ? "message" : "activity")); buzz();
  }

  /* ---------- incoming messages ---------- */
  function chatIsOpenFor(convId) {
    try {
      var m = document.getElementById("chatModal");
      return !!(m && m.classList.contains("show") && typeof currentConversationId !== "undefined" && String(currentConversationId) === String(convId));
    } catch (e) { return false; }
  }

  async function otherOf(convId, uid) {
    if (convCache[convId] !== undefined) return convCache[convId];
    var r = await sb().from("conversations").select("user_a,user_b").eq("id", convId).maybeSingle();
    var c = r && r.data, other = null;
    if (c && (c.user_a === uid || c.user_b === uid)) other = c.user_a === uid ? c.user_b : c.user_a;   /* not my conversation -> stays null */
    convCache[convId] = other;
    return other;
  }
  async function personOf(id) {
    if (nameCache[id]) return nameCache[id];
    var r = await sb().from("profiles").select("name,avatar_url").eq("id", id).maybeSingle();
    return (nameCache[id] = (r && r.data) || { name: "", avatar_url: null });
  }

  async function onInsert(payload) {
    try {
      var m = payload && payload.new, uid = me();
      if (!m || !uid || m.sender_id === uid || m.deleted_at) return;
      if (m.id != null) { if (seen[m.id]) return; seen[m.id] = 1; var ks = Object.keys(seen); if (ks.length > 200) delete seen[ks[0]]; }
      if (document.hidden) return;                                      /* app in the background: the phone notification handles it */
      var other = await otherOf(m.conversation_id, uid);
      if (!other) return;
      if (chatIsOpenFor(m.conversation_id)) return;                     /* already reading this chat */
      var p = await personOf(other);
      var text = m.text ? trunc(m.text, 90) : (m.image_path ? "Sent you a photo" : (m.file_path ? "Sent you a document" : "New message"));
      show({ kind: "chat", target: other, name: p.name || "New message", avatar: p.avatar_url, text: text });
    } catch (e) { console.warn("message alert:", e && e.message); }
  }

  /* ---------- backup check ----------
     The live connection can silently drop (weak signal, phone sleeping, realtime not enabled for the table).
     Every few seconds while the app is on screen, ask the database for new unread messages too.
     A message that already alerted through the live connection is never alerted twice (see "seen"). */
  var pollSince = null, polling = false;
  async function pollBase() {
    try {
      var uid = me(); if (!uid || !sb()) return;
      var r = await sb().from("messages").select("created_at").neq("sender_id", uid).order("created_at", { ascending: false }).limit(1);
      if (!r || r.error) return;
      if (me() !== uid) return;
      pollSince = (r.data && r.data[0] && r.data[0].created_at) || new Date().toISOString();
    } catch (e) {}
  }
  async function pollNow() {
    if (polling || document.hidden) return;
    var uid = me(); if (!uid || !sb() || uid !== subUser) return;
    if (!pollSince) { await pollBase(); return; }
    polling = true;
    try {
      var r = await sb().from("messages").select("id,conversation_id,sender_id,text,image_path,file_path,deleted_at,created_at")
        .neq("sender_id", uid).eq("seen", false).gt("created_at", pollSince).order("created_at", { ascending: true }).limit(10);
      if (!r || r.error || !r.data || me() !== uid) return;
      for (var i = 0; i < r.data.length; i++) {
        var m = r.data[i];
        if (m.created_at && (!pollSince || m.created_at > pollSince)) pollSince = m.created_at;
        await onInsert({ new: m });
      }
    } catch (e) { /* try again on the next tick */ }
    finally { polling = false; }
  }
  setInterval(pollNow, 10000);
  document.addEventListener("visibilitychange", function () { if (!document.hidden) setTimeout(pollNow, 600); });

  function subscribe(uid) {
    var c = sb(); if (!c || !c.channel) return;
    unsubscribe();
    subUser = uid;
    pollSince = null; pollBase();
    try {
      channel = c.channel("ef-msg-alert-" + uid)
        .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, onInsert)
        .subscribe();
    } catch (e) { console.warn("message alert channel:", e && e.message); channel = null; }
  }
  function unsubscribe() {
    var c = sb();
    if (channel && c) { try { c.removeChannel(channel); } catch (e) {} }
    channel = null; subUser = null; convCache = {}; seen = {}; pollSince = null;
    hide();
  }

  /* follow the signed-in person: subscribe after login, stop after logout or when another account signs in */
  setInterval(function () {
    var uid = me();
    if (uid && uid !== subUser) subscribe(uid);
    else if (!uid && subUser) unsubscribe();
  }, 1500);

  /* ---------- network messages (networks.js announces them while the app is open) ---------- */
  window.addEventListener("ef-network-message", function (e) {
    try {
      var d = (e && e.detail) || {};
      if (!me() || document.hidden || d.deleted) return;
      if (d.id != null) { var k = "net" + d.id; if (seen[k]) return; seen[k] = 1; }
      var who = String(d.sender || "").split(/\s+/)[0];
      show({ kind: "network", target: d.networkId, name: d.networkName || "Founder Network", avatar: d.avatar || null, text: (who ? who + ": " : "") + trunc(d.text, 80), icon: "net", sound: "network" });
    } catch (x) {}
  });

  /* ---------- new followers, likes and comments (rows in "notifications") ---------- */
  var actChannel = null, actUser = null, actSince = null, actPolling = false;
  function actText(n) {
    var t = String(n.type || "").toLowerCase(), label = ({ post: "post", project: "project", idea: "idea", launch: "launch", tool: "tool" })[String(n.post_type || "post").toLowerCase()] || "post";
    if (!n.actor_id && n.preview) return { text: n.preview, icon: "follow" };
    if (t === "flash") return { text: "posted a Flash", icon: "follow" };
    if (t === "follow") return { text: "started following you", icon: "follow" };
    if (t === "collab") return { text: "added you as a collaborator on a post", icon: "follow" };
    if (t === "like") return { text: "liked your " + label, icon: "heart" };
    if (t === "comment") return { text: n.preview ? "commented: " + trunc(n.preview, 70) : "commented on your " + label, icon: "comment" };
    if (t === "reply") return { text: n.preview ? "replied: " + trunc(n.preview, 70) : "replied to your comment", icon: "comment" };
    return { text: "interacted with your " + label, icon: "comment" };
  }
  async function onActivity(payload) {
    try {
      var n = payload && payload.new, uid = me();
      if (!n || !uid || n.recipient_id !== uid || n.actor_id === uid) return;
      if (String(n.type || "").toLowerCase() === "message") return;       /* chat messages have their own banner */
      if (n.id != null) { var k = "act" + n.id; if (seen[k]) return; seen[k] = 1; }
      if (n.created_at && (!actSince || n.created_at > actSince)) actSince = n.created_at;
      if (document.hidden) return;
      var p = n.actor_id ? await personOf(n.actor_id) : { name: "Elite Founders" }, a = actText(n);
      show({ kind: String(n.type).toLowerCase() === "follow" ? "follow" : "activity", target: String(n.type).toLowerCase() !== "follow" && n.post_id ? n.post_type + "~" + n.post_id : n.actor_id, name: p.name || "The EliteFounders", avatar: p.avatar_url, text: a.text, icon: a.icon, sound: "activity" });
    } catch (e) { console.warn("activity alert:", e && e.message); }
  }
  async function actPoll() {
    if (actPolling || document.hidden) return;
    var uid = me(); if (!uid || !sb() || uid !== actUser) return;
    actPolling = true;
    try {
      if (!actSince) {
        var b = await sb().from("notifications").select("created_at").eq("recipient_id", uid).order("created_at", { ascending: false }).limit(1);
        if (b && !b.error && me() === uid) actSince = (b.data && b.data[0] && b.data[0].created_at) || new Date().toISOString();
        return;
      }
      var r = await sb().from("notifications").select("id,recipient_id,actor_id,type,post_type,post_id,preview,created_at").eq("recipient_id", uid).eq("read", false).gt("created_at", actSince).order("created_at", { ascending: true }).limit(10);
      if (!r || r.error || !r.data || me() !== uid) return;
      for (var i = 0; i < r.data.length; i++) { await onActivity({ new: r.data[i] }); if (r.data[i].created_at > actSince) actSince = r.data[i].created_at; }
    } catch (e) {} finally { actPolling = false; }
  }
  setInterval(actPoll, 12000);
  function actSubscribe(uid) {
    var c = sb(); if (!c || !c.channel) return;
    actUnsubscribe(); actUser = uid; actSince = null; actPoll();
    try { actChannel = c.channel("ef-act-alert-" + uid).on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications", filter: "recipient_id=eq." + uid }, onActivity).subscribe(); } catch (e) { actChannel = null; }
  }
  function actUnsubscribe() {
    var c = sb(); if (actChannel && c) { try { c.removeChannel(actChannel); } catch (e) {} }
    actChannel = null; actUser = null; actSince = null;
  }
  setInterval(function () {
    var uid = me();
    if (uid && uid !== actUser) actSubscribe(uid);
    else if (!uid && actUser) actUnsubscribe();
  }, 1500);

  /* ---------- Settings > Notifications > Message sound ---------- */
  function addSoundRow() {
    var status = document.querySelector('[data-ef3="notify-status"]'); if (!status) return;
    if (document.querySelector("[data-ef-msgsound-row]")) return;
    var row = status.closest(".ef4-set-row"); if (!row) return;
    var on = soundOn();
    row.insertAdjacentHTML("afterend",
      '<div class="ef4-set-row" data-ef-msgsound-row><span><strong>Message sound</strong><small>Play a sound and vibrate when a message arrives while the app is open</small></span>' +
      '<button type="button" class="ef4-switch" role="switch" aria-checked="' + (on ? "true" : "false") + '" data-ef-msgsound></button></div>');
  }
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-ef-msgsound]"); if (!b) return;
    var on = !soundOn();
    try { localStorage.setItem(K_SOUND, on ? "on" : "off"); } catch (x) {}
    b.setAttribute("aria-checked", on ? "true" : "false");
    if (on) { unlock(); ding(); }
  }, true);

  var wrapTries = 0, wrapTimer = setInterval(function () {
    if (typeof window.efRefreshAlertUI === "function") {
      clearInterval(wrapTimer);
      var orig = window.efRefreshAlertUI;
      window.efRefreshAlertUI = function () { var r = orig.apply(this, arguments); try { addSoundRow(); } catch (e) {} return r; };
      try { addSoundRow(); } catch (e) {}
    } else if (++wrapTries > 40) clearInterval(wrapTimer);
  }, 500);

  /* ---------- unified toast (UPDATE 31) ----------
     Every toast("...") in the app now uses this same glass banner, with four looks (success / error / warning / info) and a "working" look
     for long actions. The wording of each message is unchanged. Tap a banner to read the whole message in a popup; ordinary banners hide by themselves.
       toast("Saved")                      -> look is picked from the wording
       toast("Saved", "success")           -> look chosen by the caller
       var h = efToast.progress("Posting your update...");  h.success("Posted");  h.error("...")   -> one banner that changes in place */
  var TT = null, tHide = null, tCur = 0, tLast = { m: "", y: "", t: 0 }, tState = { msg: "", type: "info" }, tPop = null;
  var T_TITLE = { success: "Done", error: "Something went wrong", warning: "Please note", info: "Notice", progress: "Working on it" };
  var T_ICON = {
    success: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    error: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.4v.1"/></svg>',
    warning: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4 2.8 19.5h18.4z"/><path d="M12 10v4.4M12 17.2v.1"/></svg>',
    info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 11v5.4M12 7.6v.1"/></svg>',
    progress: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><path d="M12 3a9 9 0 1 0 9 9" /></svg>'
  };
  function tGuess(msg) {
    var s = String(msg == null ? "" : msg).toLowerCase();
    if (/(fail|could not|couldn't|can't|cannot|error|rejected|denied|not allowed|invalid|unable|went wrong|try again|not set up|not found)/.test(s)) return "error";
    if (/^please|sign in|log in|login|required|must |choose a|select a|enter |too (large|big|long|many)|only |already|not enabled|not supported|limit/.test(s)) return "warning";
    if (/(saved|posted|published|updated|deleted|sent|installed|enabled|copied|complete|success|welcome|followed|following|unfollowed|shared|added|removed|thank|done|created|connected|verified|restored)/.test(s)) return "success";
    return "info";
  }
  function tCss() {
    if (document.getElementById("efToastCss")) return;
    var st = document.createElement("style"); st.id = "efToastCss";
    st.textContent =
      ".ef-tb{z-index:9001}.ef-tb:not(.show){pointer-events:none}" +
      ".ef-tb .ef-mb-tx span{white-space:normal;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere;line-height:1.35}" +
      ".ef-tb .ef-mb-tx b{font-size:12.5px;letter-spacing:.01em}" +
      ".ef-tb-ico{display:grid;place-items:center;width:100%;height:100%}.ef-tb-ico svg,.ef-tm-ico svg{width:20px;height:20px;display:block}" +
      ".ef-tb-success .ef-mb-av,.ef-tm-ico.t-success{background:rgba(31,111,84,.16);color:#1f6f54}" +
      ".ef-tb-error .ef-mb-av,.ef-tm-ico.t-error{background:rgba(224,69,62,.16);color:#d23b34}" +
      ".ef-tb-warning .ef-mb-av,.ef-tm-ico.t-warning{background:rgba(217,150,43,.2);color:#b87a14}" +
      ".ef-tb-info .ef-mb-av,.ef-tb-progress .ef-mb-av,.ef-tm-ico.t-info,.ef-tm-ico.t-progress{background:rgba(47,111,183,.16);color:#2f6fb7}" +
      ".ef-tb-progress .ef-tb-ico svg,.ef-tm-ico.t-progress svg{animation:efTbSpin .85s linear infinite}@keyframes efTbSpin{to{transform:rotate(360deg)}}" +
      "body.efc-live .ef-tb{top:calc(64px + env(safe-area-inset-top,0px))}" +
      ".ef-tm{position:fixed;inset:0;z-index:9100;display:grid;place-items:center;padding:20px 20px calc(20px + env(safe-area-inset-bottom,0px));background:rgba(12,14,12,.42);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);animation:efTmIn .18s ease-out}" +
      "@keyframes efTmIn{from{opacity:0}to{opacity:1}}" +
      ".ef-tm-card{box-sizing:border-box;width:min(420px,100%);max-height:min(70vh,520px);display:flex;flex-direction:column;gap:12px;padding:18px;border-radius:22px;color:#1b1a16;" +
        "background:linear-gradient(135deg,rgba(255,255,255,.9),rgba(255,255,255,.72));-webkit-backdrop-filter:blur(24px) saturate(180%);backdrop-filter:blur(24px) saturate(180%);border:1px solid rgba(255,255,255,.7);box-shadow:0 18px 48px rgba(20,32,26,.28)}" +
      ".ef-tm-head{display:flex;align-items:center;gap:10px;font-size:15px}.ef-tm-ico{flex:none;width:36px;height:36px;border-radius:50%;display:grid;place-items:center}" +
      ".ef-tm-msg{overflow:auto;-webkit-overflow-scrolling:touch;font-size:14.5px;line-height:1.5;white-space:pre-wrap;overflow-wrap:anywhere;color:#2b2922}" +
      ".ef-tm-close{align-self:flex-end;border:0;border-radius:999px;padding:10px 24px;background:var(--p-accent,#1f6f54);color:#fff;font-weight:700;font-size:14px}" +
      "html[data-theme=\"dark\"] .ef-tb-success .ef-mb-av,html[data-theme=\"dark\"] .ef-tm-ico.t-success{background:rgba(127,202,166,.18);color:#7fcaa6}" +
      "html[data-theme=\"dark\"] .ef-tb-error .ef-mb-av,html[data-theme=\"dark\"] .ef-tm-ico.t-error{background:rgba(255,138,130,.18);color:#ff8a82}" +
      "html[data-theme=\"dark\"] .ef-tb-warning .ef-mb-av,html[data-theme=\"dark\"] .ef-tm-ico.t-warning{background:rgba(242,189,98,.18);color:#f2bd62}" +
      "html[data-theme=\"dark\"] .ef-tb-info .ef-mb-av,html[data-theme=\"dark\"] .ef-tb-progress .ef-mb-av,html[data-theme=\"dark\"] .ef-tm-ico.t-info,html[data-theme=\"dark\"] .ef-tm-ico.t-progress{background:rgba(143,184,238,.18);color:#8fb8ee}" +
      "html[data-theme=\"dark\"] .ef-tm{background:rgba(0,0,0,.55)}" +
      "html[data-theme=\"dark\"] .ef-tm-card{background:linear-gradient(135deg,rgba(52,50,43,.9),rgba(22,21,17,.8));color:#efe9dc;border-color:rgba(255,255,255,.16);box-shadow:0 18px 48px rgba(0,0,0,.6)}" +
      "html[data-theme=\"dark\"] .ef-tm-msg{color:#e2dccd}" +
      "@supports not ((-webkit-backdrop-filter:blur(1px)) or (backdrop-filter:blur(1px))){.ef-tm-card{background:rgba(255,255,255,.98)}html[data-theme=\"dark\"] .ef-tm-card{background:rgba(37,34,27,.98)}}" +
      "@media (prefers-reduced-motion:reduce){.ef-tb-progress .ef-tb-ico svg,.ef-tm-ico.t-progress svg{animation:none}.ef-tm{animation:none}}";
    document.head.appendChild(st);
  }
  function tHideNow() { clearTimeout(tHide); if (TT) TT.classList.remove("show"); }
  function tClosePop() { if (tPop) { try { tPop.remove(); } catch (e) {} tPop = null; } }
  function tFillPop() {
    if (!tPop) return;
    var ty = tState.type;
    tPop.innerHTML = '<div class="ef-tm-card" role="dialog" aria-modal="true" aria-label="Notification">' +
      '<div class="ef-tm-head"><span class="ef-tm-ico t-' + ty + '">' + T_ICON[ty] + '</span><b>' + esc(T_TITLE[ty]) + '</b></div>' +
      '<div class="ef-tm-msg">' + esc(tState.msg) + '</div>' +
      '<button type="button" class="ef-tm-close">Close</button></div>';
  }
  function tOpenPop() {
    tClosePop(); tHideNow();
    tPop = document.createElement("div"); tPop.className = "ef-tm";
    tPop.addEventListener("click", function (e) { if (e.target === tPop || e.target.closest(".ef-tm-close")) tClosePop(); });
    tFillPop(); document.body.appendChild(tPop);
    var c = tPop.querySelector(".ef-tm-close"); if (c) { try { c.focus({ preventScroll: true }); } catch (e) {} }
  }
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && tPop) tClosePop(); });
  window.addEventListener("popstate", tClosePop);

  function tEnsure() {
    injectStyle(); tCss();
    if (TT && TT.isConnected) return TT;
    TT = document.createElement("div"); TT.className = "ef-mb ef-tb";
    document.body.appendChild(TT);
    var y0 = null;
    TT.addEventListener("touchstart", function (e) { y0 = e.touches[0].clientY; }, { passive: true });
    TT.addEventListener("touchmove", function (e) { if (y0 !== null && e.touches[0].clientY - y0 < -28) { y0 = null; tHideNow(); } }, { passive: true });
    TT.addEventListener("click", function (e) { if (e.target.closest(".ef-tb-x")) { tHideNow(); return; } tOpenPop(); });
    return TT;
  }
  function tRender(msg, type, sticky) {
    tState = { msg: msg, type: type };
    if (tPop) { tFillPop(); return; }                      /* the popup is open: update it in place, no second banner */
    var b = tEnsure(), was = b.classList.contains("show");
    b.className = "ef-mb ef-tb ef-tb-" + type + (was ? " show" : "");
    b.setAttribute("role", type === "error" ? "alert" : "status");
    b.innerHTML = '<div class="ef-mb-av"><i class="ef-tb-ico">' + T_ICON[type] + '</i></div>' +
      '<div class="ef-mb-tx"><b>' + esc(T_TITLE[type]) + '</b><span>' + esc(msg) + '</span></div>' +
      '<button type="button" class="ef-mb-x ef-tb-x" aria-label="Dismiss">\u00d7</button>';
    void b.offsetWidth; b.classList.add("show");
    clearTimeout(tHide);
    if (!sticky) {
      var base = { success: 3200, info: 3400, warning: 4800, error: 6500 }[type] || 3400;
      tHide = setTimeout(tHideNow, base + Math.min(msg.length, 160) * 18);
    }
  }
  function tHandle(id) {
    var h = { id: id, close: function () { if (tCur === id) tHideNow(); return h; } };
    ["success", "error", "warning", "info"].forEach(function (k) {
      h[k] = function (m) {
        m = String(m == null ? "" : m);
        if (tCur === id) { tLast = { m: m, y: k, t: Date.now() }; tRender(m, k, false); } else tShow(m, k);
        return h;
      };
    });
    return h;
  }
  function tShow(msg, type, opts) {
    opts = opts || {};
    msg = String(msg == null ? "" : msg);
    if (!msg) return tHandle(0);
    type = /^(success|error|warning|info|progress)$/.test(type) ? type : tGuess(msg);
    var now = Date.now();
    if (!opts.sticky && tLast.m === msg && tLast.y === type && now - tLast.t < 900) return tHandle(tCur);   /* same message twice in a blink = one banner */
    tLast = { m: msg, y: type, t: now };
    var id = ++tCur; tRender(msg, type, !!opts.sticky);
    return tHandle(id);
  }
  tShow.progress = function (msg) { return tShow(msg, "progress", { sticky: true }); };
  tShow.guess = tGuess;
  window.efToast = tShow;

  /* test hook for the browser console: efTestMessageAlert() */
  window.efTestMessageAlert = function () { unlock(); show({ kind: "chat", target: "", name: "Test", avatar: null, text: "This is how a new message looks." }); };
  window.efTestNetworkAlert = function () { unlock(); show({ kind: "network", target: "", name: "Founder Network", avatar: null, text: "Asha: This is how a network message looks." }); };
})();
