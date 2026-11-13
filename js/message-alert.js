/* message-alert.js - while the app is open, a new chat message shows a banner (sender + text), plays a short sound and vibrates.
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

  function ding() {
    if (!soundOn()) return;
    try {
      if (!ctx) return;                                   /* the person has not touched the page yet: the browser would block it anyway */
      if (ctx.state === "suspended") ctx.resume();
      var t = ctx.currentTime;
      [[880, 0], [1318.5, 0.13]].forEach(function (n) {
        var o = ctx.createOscillator(), g = ctx.createGain();
        o.type = "sine"; o.frequency.value = n[0];
        g.gain.setValueAtTime(0.0001, t + n[1]);
        g.gain.exponentialRampToValueAtTime(0.3, t + n[1] + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + n[1] + 0.5);
        o.connect(g); g.connect(ctx.destination);
        o.start(t + n[1]); o.stop(t + n[1] + 0.55);
      });
    } catch (e) {}
  }
  function buzz() { try { if (navigator.vibrate) navigator.vibrate([70, 40, 70]); } catch (e) {} }

  /* ---------- banner ---------- */
  function injectStyle() {
    if (document.getElementById("efMsgAlertCss")) return;
    var st = document.createElement("style"); st.id = "efMsgAlertCss";
    st.textContent =
      ".ef-mb{position:fixed;left:50%;top:calc(env(safe-area-inset-top,0px) + 10px);transform:translate(-50%,-140%);width:min(420px,calc(100vw - 20px));z-index:9000;display:flex;align-items:center;gap:11px;padding:11px 12px;border-radius:16px;background:#fff;color:#211e18;border:1px solid #ddd5c4;box-shadow:0 10px 30px rgba(33,30,24,.18);transition:transform .28s cubic-bezier(.2,.9,.3,1.1),opacity .2s;opacity:0;cursor:pointer;touch-action:pan-x}" +
      ".ef-mb.show{transform:translate(-50%,0);opacity:1}" +
      ".ef-mb-av{width:40px;height:40px;border-radius:50%;background:#e3efe8;color:#1f6f54;display:grid;place-items:center;font-weight:800;font-size:15px;overflow:hidden;flex:none}" +
      ".ef-mb-av img{width:100%;height:100%;object-fit:cover}" +
      ".ef-mb-tx{min-width:0;flex:1;display:grid;gap:1px}" +
      ".ef-mb-tx b{font-size:13.5px;font-weight:700;color:#1f6f54;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}" +
      ".ef-mb-tx span{font-size:13px;color:#4a463b;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}" +
      ".ef-mb-x{flex:none;width:30px;height:30px;border:0;border-radius:50%;background:transparent;color:#8a8474;font-size:20px;line-height:1}" +
      "html[data-theme=\"dark\"] .ef-mb{background:#25221b;color:#efe9dc;border-color:#3b362b;box-shadow:0 10px 30px rgba(0,0,0,.45)}" +
      "html[data-theme=\"dark\"] .ef-mb-tx span{color:#cfc8b8}html[data-theme=\"dark\"] .ef-mb-tx b{color:#7fcaa6}html[data-theme=\"dark\"] .ef-mb-av{background:#2f3b34;color:#7fcaa6}";
    document.head.appendChild(st);
  }

  function hide() {
    clearTimeout(hideTimer);
    if (banner) banner.classList.remove("show");
  }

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
        var other = banner.getAttribute("data-other"); hide();
        try { if (other && typeof openChat === "function") openChat(other); } catch (x) {}
      });
    }
    var initial = (info.name || "?").trim().slice(0, 1).toUpperCase();
    banner.setAttribute("data-other", info.other);
    banner.innerHTML =
      '<div class="ef-mb-av">' + (info.avatar ? '<img src="' + esc(info.avatar) + '" alt="">' : esc(initial)) + '</div>' +
      '<div class="ef-mb-tx"><b>' + esc(info.name || "New message") + '</b><span>' + esc(info.text) + '</span></div>' +
      '<button type="button" class="ef-mb-x" aria-label="Dismiss">\u00d7</button>';
    void banner.offsetWidth;
    banner.classList.add("show");
    clearTimeout(hideTimer);
    hideTimer = setTimeout(hide, 5500);
    ding(); buzz();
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
      var text = m.text ? trunc(m.text, 90) : (m.image_path ? "Sent you a photo" : "New message");
      show({ other: other, name: p.name || "New message", avatar: p.avatar_url, text: text });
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
      var r = await sb().from("messages").select("id,conversation_id,sender_id,text,image_path,deleted_at,created_at")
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

  /* test hook for the browser console: efTestMessageAlert() */
  window.efTestMessageAlert = function () { unlock(); show({ other: "", name: "Test", avatar: null, text: "This is how a new message looks." }); };
})();
