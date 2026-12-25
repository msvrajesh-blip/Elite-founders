/* push.js - real push notifications for the installed app (Android TWA) and the website.
   - asks permission only when the person taps a button
   - saves this device's push address in Supabase (table push_subscriptions, protected by RLS)
   - opens the right chat / network / profile / post when a notification is tapped
   Everything secret (VAPID private key, service-role key) lives only on the Vercel server. */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  function uid() { try { return (typeof currentUser !== "undefined" && currentUser && currentUser.id) || null; } catch (e) { return null; } }
  function sb() { try { return typeof efSupabase !== "undefined" ? efSupabase : null; } catch (e) { return null; } }
  function say(t) { try { toast(t); } catch (e) {} }
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} return null; }
  var supported = ("serviceWorker" in navigator) && ("PushManager" in window) && ("Notification" in window);
  var S = { active: false, busy: false, releasing: false, key: null, prefs: { messages: true, networks: true, activity: true }, ep: null };
  window.efPushActive = false;

  function b64uToU8(s) { var p = "=".repeat((4 - s.length % 4) % 4), b = atob((s + p).replace(/-/g, "+").replace(/_/g, "/")), o = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) o[i] = b.charCodeAt(i); return o; }
  function sameKey(buf, b64u) { var a = new Uint8Array(buf), b = b64uToU8(b64u); if (a.length !== b.length) return false; for (var i = 0; i < a.length; i++) if (a[i] !== b[i]) return false; return true; }
  function optKey() { return "ef_push_" + uid(); }

  async function getKey() {
    if (S.key) return S.key;
    var r = await fetch("/api/push-config", { cache: "no-store" });
    if (!r.ok && r.status !== 503) throw new Error("push_not_configured");
    var j = {}; try { j = await r.json(); } catch (e) {}
    if (!j.publicKey) throw new Error("push_not_configured");
    return (S.key = j.publicKey);
  }
  async function getReg() {
    var reg = await navigator.serviceWorker.getRegistration();
    if (!reg) reg = await navigator.serviceWorker.register("/sw.js");
    return navigator.serviceWorker.ready;
  }
  /* a valid session token: restores the session from storage and refreshes it when it is about to expire (or when asked to) */
  async function token(force) {
    var c = sb(); if (!c) return "";
    try {
      var s = ((await c.auth.getSession()).data || {}).session;
      if (force || !s || (s.expires_at && s.expires_at * 1000 - Date.now() < 90000)) {
        var r = await c.auth.refreshSession();
        if (r && r.data && r.data.session) s = r.data.session;
      }
      return (s && s.access_token) || "";
    } catch (e) { return ""; }
  }

  async function save(sub) {
    var j = sub.toJSON(), k = j.keys || {};
    if (!j.endpoint || !k.p256dh || !k.auth) return false;
    var r = await sb().rpc("save_push_subscription", { p_endpoint: j.endpoint, p_p256dh: k.p256dh, p_auth: k.auth, p_user_agent: String(navigator.userAgent || "").slice(0, 250) });
    if (r && r.error) { console.warn("push save:", r.error.message); return false; }
    S.ep = j.endpoint; ls("ef_push_saved_" + uid(), String(Date.now()));
    return true;
  }
  async function currentSub() { try { var reg = await getReg(); return await reg.pushManager.getSubscription(); } catch (e) { return null; } }

  async function enable() {
    if (!uid()) { say("Log in to turn on notifications."); try { openLogin(); } catch (e) {} return false; }
    if (!supported) { say("This device does not support push notifications."); return false; }
    if (S.busy) return false; S.busy = true; ui();
    try {
      var perm = Notification.permission;
      if (perm === "default") perm = await Notification.requestPermission();
      if (perm !== "granted") { say(perm === "denied" ? "Notifications are blocked. Turn them on in your phone settings for EliteFounders." : "Notifications were not turned on."); return false; }
      var key = await getKey(), reg = await getReg(), sub = await reg.pushManager.getSubscription();
      if (sub && sub.options && sub.options.applicationServerKey && !sameKey(sub.options.applicationServerKey, key)) { await sub.unsubscribe(); sub = null; }
      if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64uToU8(key) });
      if (!(await save(sub))) throw new Error("save_failed");
      ls(optKey(), "1"); ls("ef_update3_notifications_" + uid(), "yes");
      S.active = true; window.efPushActive = true; await loadPrefs();
      say("Notifications are on.");
      var box = $("ef4AlertPrompt"); if (box) box.hidden = true;
      return true;
    } catch (e) {
      console.warn("push enable:", e && e.message);
      say(e && e.message === "push_not_configured" ? "Notifications are not set up on the server yet." : "Could not turn on notifications. Please try again.");
      return false;
    } finally { S.busy = false; ui(); }
  }

  async function disable() {
    S.busy = true; ui();
    try {
      var sub = await currentSub();
      if (sub) { var ep = sub.endpoint; try { await sb().from("push_subscriptions").delete().eq("endpoint", ep); } catch (e) {} try { await sub.unsubscribe(); } catch (e) {} }
      ls(optKey(), null); ls("ef_update3_notifications_" + uid(), null);
      S.active = false; window.efPushActive = false; S.ep = null;
      say("Notifications are off.");
    } finally { S.busy = false; ui(); }
  }

  /* called right before sign-out so the next person on this phone never gets your alerts */
  async function release() {
    if (!supported || !uid()) return;
    S.releasing = true;                                   /* stop sync() re-subscribing while we sign out */
    var job = (async function () {
      var sub = await currentSub();
      if (sub) { try { await sb().from("push_subscriptions").delete().eq("endpoint", sub.endpoint); } catch (e) {} try { await sub.unsubscribe(); } catch (e) {} }
    })();
    await Promise.race([job, new Promise(function (r) { setTimeout(r, 2500); })]);
    S.active = false; window.efPushActive = false;
  }

  async function loadPrefs() {
    if (!S.ep || !sb()) return;
    try {
      var r = await sb().from("push_subscriptions").select("pref_messages,pref_networks,pref_activity").eq("endpoint", S.ep).maybeSingle();
      if (r && r.data) S.prefs = { messages: r.data.pref_messages !== false, networks: r.data.pref_networks !== false, activity: r.data.pref_activity !== false };
    } catch (e) {}
  }
  async function setPref(name, val) {
    S.prefs[name] = !!val; ui();
    if (!S.ep) return;
    var col = { messages: "pref_messages", networks: "pref_networks", activity: "pref_activity" }[name], patch = {}; patch[col] = !!val;
    try { var r = await sb().from("push_subscriptions").update(patch).eq("endpoint", S.ep); if (r && r.error) throw r.error; }
    catch (e) { S.prefs[name] = !val; ui(); say("Could not save that setting."); }
  }
  async function test() {
    if (!S.active) { say("Turn on notifications first."); return; }
    async function call(force) {
      var tok = await token(force); if (!tok) return { status: 0, j: { reason: "no_session" } };
      var r = await fetch("/api/push-test", { method: "POST", headers: { Authorization: "Bearer " + tok } });
      var j = {}; try { j = await r.json(); } catch (e) {} return { status: r.status, j: j };
    }
    function nice(m) { return String(m || "").replace(/^push_failed$/, "The server could not send the test. Please try again."); }
    try {
      var o = await call(false);
      if (o.status === 401) o = await call(true);                      /* one retry with a freshly refreshed session */
      var j = o.j || {};
      /* the server has no saved address for this phone: save it now and try once more */
      if (o.status === 200 && j.ok === false && j.devices === 0) {
        var sub = await currentSub();
        if (sub && (await save(sub))) { say("Registering this phone, one moment..."); await new Promise(function (r) { setTimeout(r, 8500); }); o = await call(false); j = o.j || {}; }
        else { say("This phone could not be registered. Turn notifications off and on again."); return; }
      }
      if (o.status === 0) say("Your session has expired. Please log in again.");
      else if (o.status === 429) say(j.error || "Please wait a few seconds.");
      else if (o.status === 503 && j.missing && j.missing.length) say("Server is missing: " + j.missing.join(", ") + ". Add it in Vercel, then Redeploy.");
      else if (o.status === 503) say(nice(j.error) || "Notifications are not set up on the server yet.");
      else if (o.status === 401) say(j.error || "Your login could not be verified. Please log out and log in again.");
      else if (o.status >= 500) say(nice(j.error));
      else if (j.ok) say("Test sent. It should arrive in a few seconds.");
      else {
        var w = (j.why || []).join(",");
        if (/401|403/.test(w)) say("The push service rejected the keys. VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY in Vercel must be one matching pair.");
        else if (/404|410/.test(w)) say("This phone's address expired. Turn notifications off and on again.");
        else if (/vapid_key_invalid/.test(w)) say("VAPID_PRIVATE_KEY in Vercel is not valid. Make a new pair and Redeploy.");
        else say(nice(j.error) || ("The test could not be delivered" + (w ? " (" + w + ")" : "") + "."));
      }
    } catch (e) { say("Could not reach the server."); }
  }

  /* keep this device registered while signed in (and tidy up if permission was taken away) */
  var lastUid = null, syncing = false;
  async function sync() {
    var id = uid(); if (!supported) return;
    if (id !== lastUid) { lastUid = id; S.releasing = false; S.active = false; window.efPushActive = false; S.ep = null; if (id) setTimeout(maybeAsk, isInstalled() ? 2500 : 7000); }
    if (!id || syncing || S.releasing) { ui(); return; }
    if (ls("ef_push_" + id) !== "1") { ui(); return; }
    syncing = true;
    try {
      if (Notification.permission !== "granted") { S.active = false; window.efPushActive = false; ls("ef_push_" + id, null); ui(); return; }
      var sub = await currentSub();
      if (!sub) { var key = await getKey(), reg = await getReg(); sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64uToU8(key) }); await save(sub); }
      else { S.ep = sub.endpoint; var last = +ls("ef_push_saved_" + id) || 0; if (Date.now() - last > 6 * 3600e3) await save(sub); }
      if (!S.active) { S.active = true; window.efPushActive = true; await loadPrefs(); }
    } catch (e) { /* offline or server not configured: try again later */ }
    finally { syncing = false; ui(); }
  }

  /* is this the installed app (home-screen icon / Android app) and not a browser tab? */
  function isInstalled() {
    try {
      return !!((window.matchMedia && (matchMedia("(display-mode: standalone)").matches || matchMedia("(display-mode: fullscreen)").matches || matchMedia("(display-mode: minimal-ui)").matches)) ||
        window.navigator.standalone === true || String(document.referrer || "").indexOf("android-app://") === 0);
    } catch (e) { return false; }
  }
  /* one polite question after sign-in. In the INSTALLED app it is asked on the very first opening (even if it was dismissed in the browser before),
     so members never have to hunt for it in Settings. After "Not now" it waits 7 days. */
  function maybeAsk() {
    var id = uid(); if (!id || !supported || Notification.permission !== "default") return;
    var t = +ls("ef_push_ask_" + id) || 0;
    var firstInstalled = isInstalled() && ls("ef_push_inst_" + id) !== "1";
    if (!firstInstalled && Date.now() - t < 7 * 864e5) return;
    var first = document.getElementById("ef2OnboardingTitle");   /* the "first connection" dialog has its own wrapper */
    if ((first && first.offsetParent) || document.querySelector(".modal.show,#efOnboard,.eg-page.show,.nw-page.show,.ef-sheet-wrap.show")) { setTimeout(maybeAsk, 15000); return; }
    if (firstInstalled) ls("ef_push_inst_" + id, "1");
    var w = $("efPushAsk");
    if (!w) {
      w = document.createElement("div"); w.id = "efPushAsk"; w.className = "ef-sheet-wrap"; w.setAttribute("role", "dialog");
      w.innerHTML = '<div class="ef-sheet-bg" data-pa="later"></div><div class="ef-sheet"><div class="ef-sheet-grab"></div>' +
        '<div class="ef-push-ask"><span class="ef-push-ico">' + (typeof efIcon === "function" ? efIcon("comment", 26) : "") + '</span><b>Allow notifications from The EliteFounders?</b>' +
        '<p>Get a notification when someone messages you, writes in a Founder Network, follows you or reacts to your posts. It works even when the app is closed.</p>' +
        '<button type="button" class="ef-sheet-send" data-pa="yes">Allow notifications</button><button type="button" class="ef-push-later" data-pa="later">Not now</button></div></div>';
      document.body.appendChild(w);
      w.addEventListener("click", function (e) {
        var b = e.target.closest("[data-pa]"); if (!b) return; var k = b.getAttribute("data-pa");
        ls("ef_push_ask_" + uid(), String(Date.now())); w.classList.remove("show");
        if (k === "yes") enable();
      });
      if (typeof window.efRegisterOverlay === "function") { try { window.efRegisterOverlay("pushask", w, function () { w.classList.remove("show"); ls("ef_push_ask_" + uid(), String(Date.now())); }); } catch (e) {} }
    }
    requestAnimationFrame(function () { w.classList.add("show"); });
  }

  /* ---------- Settings / alerts UI ---------- */
  window.efPushNotifyUI = function (btns, notes, set) {
    if (!supported) return false;
    if (!uid()) { set("Enable", "Log in to get message and activity alerts.", false); return true; }
    if (Notification.permission === "denied") { set("Blocked", "Blocked. Allow notifications for EliteFounders in your phone settings.", true); return true; }
    if (S.busy) { set("Please wait", "Turning notifications on...", true); return true; }
    if (S.active) { set("Turn off", "On. You will be alerted even when the app is closed.", false); return true; }
    set("Enable", "Get message and activity alerts, even when the app is closed.", false); return true;
  };
  function sw(on, key) { return '<button type="button" class="ef4-switch" role="switch" aria-checked="' + (on ? "true" : "false") + '" data-efpush-pref="' + key + '"></button>'; }
  function prefRow(title, sub, key) { return '<div class="ef4-set-row" data-efpush-row><span><strong>' + title + '</strong><small>' + sub + '</small></span>' + sw(S.prefs[key], key) + '</div>'; }
  /* plain-words result of the last message alert THIS phone sent to someone else (see js/push-notify.js) */
  function lastAlertText() {
    var o = null; try { o = window.efPushLast || JSON.parse(ls("ef_push_last") || "null"); } catch (e) {}
    if (!o) return "No message sent from this phone yet.";
    var r = String(o.reason || ""), map = {
      sent: "Delivered to the other person's phone.",
      ok: "Accepted by the server.",
      recipient_has_no_phone_registered: "The other person has not turned on notifications on any phone, so there was nobody to alert.",
      push_service_refused: "The push service refused it" + (o.why && o.why.length ? " (" + o.why.join(",") + ")" : "") + ".",
      message_not_found: "The server could not find the message you just sent.",
      message_too_old: "The server thought the message was too old.",
      conversation_not_found: "The server could not find this conversation.",
      sender_not_in_conversation: "The server did not recognise you in this conversation.",
      network_not_found: "The server could not find this network.",
      no_recipient: "Nobody to alert for this message.",
      no_session: "You were signed out. Log in again.",
      no_connection: "The phone could not reach the server.",
      push_not_configured: "Notifications are not set up on the server.",
      already_sent: "Delivered (the server had already sent it).",
      message_deleted: "The message was deleted before it could be sent."
    };
    return map[r] || ("Server answer: " + (r || o.status || "unknown") + ".");
  }
  /* closed-app test: the server waits a few seconds, so the app can be closed first - this is the real background-delivery check */
  async function testClosed() {
    if (!S.active) { say("Turn on notifications first."); return; }
    var tok = await token(false); if (!tok) { say("Your session has expired. Please log in again."); return; }
    say("Now close the app completely. A test alert arrives in about 8 seconds.");
    try { fetch("/api/push-test", { method: "POST", headers: { Authorization: "Bearer " + tok, "Content-Type": "application/json" }, body: JSON.stringify({ delay: 7 }), keepalive: true }).catch(function () {}); } catch (e) {}
  }
  function ui() {
    try { if (typeof window.efRefreshAlertUI === "function") window.efRefreshAlertUI(); } catch (e) {}
    var status = document.querySelector('[data-ef3="notify-status"]'); if (!status) return;
    var row = status.closest(".ef4-set-row"); if (!row) return;
    var old = document.querySelectorAll("[data-efpush-row]"); old.forEach(function (n) { n.remove(); });
    if (!S.active) return;
    var html = prefRow("Messages", "Chats and replies in your conversations", "messages") + prefRow("Founder Networks", "New messages and invitations", "networks") + prefRow("Activity", "Likes, comments, replies and new followers", "activity") +
      '<div class="ef4-set-row" data-efpush-row><span><strong>Send a test notification</strong><small>Checks that this phone receives alerts</small></span><button type="button" class="ef4-btn" data-efpush-test>Test</button></div>' +
      '<div class="ef4-set-row" data-efpush-row><span><strong>Test with the app closed</strong><small>Tap, then close the app. The alert arrives in about 8 seconds</small></span><button type="button" class="ef4-btn" data-efpush-test-closed>Test</button></div>' +
      '<div class="ef4-set-row" data-efpush-row><span><strong>Last alert this phone received</strong><small data-efpush-last>checking...</small></span></div>' +
      '<div class="ef4-set-row" data-efpush-row><span><strong>Alert late or only when you open the app?</strong><small>Our server sends it in about a second; some phones hold it back to save battery. On your phone: Settings \u203a Apps \u203a Chrome and this app \u203a Battery \u203a Unrestricted, and Notifications \u203a set to Pop on screen (Urgent). On Xiaomi, Oppo, Vivo, Realme also allow Autostart.</small></span></div>' +
      '<div class="ef4-set-row" data-efpush-row><span><strong>Last message alert you sent</strong><small>' + lastAlertText().replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }) + '</small></span></div>';
    row.insertAdjacentHTML("afterend", html);
    try {
      caches.open("ef-push-log").then(function (c) { return c.match("/__last-push"); }).then(function (r) { return r ? r.json() : null; }).then(function (o) {
        var el = document.querySelector("[data-efpush-last]"); if (!el) return;
        if (!o) { el.textContent = "Nothing received yet on this phone."; return; }
        var t = new Date(o.at), hh = t.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
        el.textContent = hh + " - " + (o.kind || "alert") + " - " + (o.shown ? "shown" + (o.via === "fallback" ? " (plain)" : "") : (o.why === "app_on_screen" ? "app was open" : "NOT shown" + (o.why ? ": " + o.why : ""))) + (o.sentAt ? " - arrived " + Math.max(0, Math.round((o.at - o.sentAt) / 1000)) + "s after it was sent" : "");
      }).catch(function () {});
    } catch (e) {}
  }
  document.addEventListener("click", function (e) {
    var n = e.target.closest && e.target.closest('[data-ef3="notify"]');
    if (n && supported) { e.preventDefault(); e.stopImmediatePropagation(); if (S.active) disable(); else enable(); return; }
    var p = e.target.closest && e.target.closest("[data-efpush-pref]");
    if (p) { var k = p.getAttribute("data-efpush-pref"); setPref(k, !S.prefs[k]); return; }
    if (e.target.closest && e.target.closest("[data-efpush-test-closed]")) { testClosed(); return; }
    if (e.target.closest && e.target.closest("[data-efpush-test]")) test();
  }, true);

  /* ---------- opening the right screen from a notification ---------- */
  function whenSignedIn(fn) { var t = 0, iv = setInterval(function () { if (uid() && sb()) { clearInterval(iv); fn(); } else if (++t > 40) clearInterval(iv); }, 300); }
  function openLink(raw) {
    var h; try { h = new URL(raw, location.origin).hash.replace(/^#/, ""); } catch (e) { h = String(raw || "").replace(/^#/, ""); }
    var p = h.split("~"); if (!p.length) return;
    if (p[0] === "share") { whenSignedIn(function () { if (window.efOpenShared) window.efOpenShared(p[1], p[2]); else location.hash = "#" + h; }); return; }
    if (p[0] !== "open") return;
    whenSignedIn(function () {
      try { if (typeof closeMenu === "function") closeMenu(); } catch (e) {}
      var what = p[1], id = p[2];
      try {
        if (what === "chat" && id) openChat(id);
        else if (what === "network" && id && window.efNetworks) { window.efNetworks.open(); window.efNetworks.openNetwork(id); }
        else if (what === "netinvites" && window.efNetworks) { window.efNetworks.open(); window.efNetworks.setTab("invites"); }
        else if (what === "profile" && id) viewProfile(id);
        else if (what === "notifications") openNotifications();
        else if (what === "people") showPage("people");
        else if (what === "call" && id && window.efCalls) window.efCalls.openFromLink(id);
      } catch (e) { console.warn("open link:", e && e.message); }
    });
  }
  window.efPushOpenLink = openLink;
  if (supported) {
    navigator.serviceWorker.addEventListener("message", function (e) {
      var d = e.data || {};
      if (d.type === "ef-open" && d.url) openLink(d.url);
      else if (d.type === "ef-push") {
        try { if (e.ports && e.ports[0]) e.ports[0].postMessage({ handled: document.visibilityState === "visible" }); } catch (x) {}   /* tells the worker the app is on screen, so no second pop-up */
        try { if (typeof scheduleNotificationBadgeRefresh === "function") scheduleNotificationBadgeRefresh(0); } catch (x) {}
        try { if (typeof window.refreshBadges === "function") window.refreshBadges(); } catch (x) {}
      }
      else if (d.type === "ef-resubscribed") { ls("ef_push_saved_" + uid(), "0"); sync(); }
    });
  }
  if (window.__efOpenLink) { var first = window.__efOpenLink; window.__efOpenLink = null; setTimeout(function () { openLink("#" + first); try { history.replaceState(history.state, "", "#home"); } catch (e) {} }, 400); }

  /* sign out: remove this phone's push address first */
  function wrapSignOut() {
    var o = window.signOutUser; if (typeof o !== "function" || o.__push) return;
    window.signOutUser = async function () { try { await release(); } catch (e) {} return o.apply(this, arguments); };
    window.signOutUser.__push = true;
  }
  wrapSignOut(); window.addEventListener("load", wrapSignOut);

  window.efPush = { enable: enable, disable: disable, test: test, state: S, supported: supported, sync: sync, release: release };
  if (supported) { setInterval(sync, 2500); document.addEventListener("visibilitychange", function () { if (document.visibilityState === "visible") sync(); }); setTimeout(sync, 800); }
})();
