/* =========================================================
   EliteFounders analytics (additive, Part 1)

   Records a few anonymous funnel events in the `analytics_events` table:
     visit          once per browser session
     signup         once per user, right after the profile is created
     first_post     once per user, their very first post / idea / startup news / tool / launch
     first_message  once per user, their very first private message
   plus helpers used by the first-time flow: post_created, onboarding_*, daily_task_click.

   Rules this file follows:
   - It only WRAPS existing functions (same pattern as extras.js / verified.js). It never edits them.
   - It can never break the app: every call is inside try/catch, nothing is awaited by the UI.
   - If the table does not exist yet (SQL not run), it quietly turns itself off for the session.
   - Opt-outs: browser "Do Not Track", or open the site once with ?notrack=1 (undo with ?notrack=0)
     so your own testing does not pollute the numbers.
   - Never stores the page URL, hash, message text, post text or email. Only event names and small flags.
   ========================================================= */
(function () {
  "use strict";

  var TABLE = "analytics_events";
  var CONTENT_TABLES = ["posts", "ideas", "startup_news", "tools", "launches"];
  var SIGNUP_WINDOW_MS = 48 * 3600 * 1000;

  function lsGet(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { window.localStorage.setItem(k, v); } catch (e) {} }
  function lsDel(k) { try { window.localStorage.removeItem(k); } catch (e) {} }
  function ssGet(k) { try { return window.sessionStorage.getItem(k); } catch (e) { return null; } }
  function ssSet(k, v) { try { window.sessionStorage.setItem(k, v); } catch (e) {} }

  function uuid() {
    try { if (window.crypto && crypto.randomUUID) return crypto.randomUUID(); } catch (e) {}
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function (c) {
      var r = Math.random() * 16 | 0;
      return (c === "x" ? r : (r & 3 | 8)).toString(16);
    });
  }

  /* ---------- opt-out ---------- */
  try {
    var qs = new URLSearchParams(window.location.search);
    if (qs.get("notrack") === "1") lsSet("ef_no_track", "1");
    if (qs.get("notrack") === "0") lsDel("ef_no_track");
  } catch (e) {}
  var OFF = lsGet("ef_no_track") === "1" || navigator.doNotTrack === "1" || window.doNotTrack === "1";
  var disabled = false; /* set when the table is missing / not allowed, so we stop trying this session */

  /* ---------- identity ---------- */
  var isReturning = !!lsGet("ef_anon_id");
  var anonId = lsGet("ef_anon_id");
  if (!anonId) { anonId = uuid(); lsSet("ef_anon_id", anonId); }
  var sessionId = ssGet("ef_sid");
  if (!sessionId) { sessionId = uuid(); ssSet("ef_sid", sessionId); }

  function currentUid() {
    try { return (typeof currentUser !== "undefined" && currentUser && currentUser.id) || null; } catch (e) { return null; }
  }
  function client() {
    try { return (typeof efSupabase !== "undefined" && efSupabase) || null; } catch (e) { return null; }
  }

  /* ---------- helpers ---------- */
  var PAGE_IDS = ["home", "explore", "board", "opportunity", "launches", "people", "promote", "about", "privacy", "terms", "cookies", "profile"];
  function currentPage() {
    /* only a known page id is ever stored. The hash can hold auth tokens, so it is never logged. */
    var h = (window.location.hash || "").replace("#", "");
    return PAGE_IDS.indexOf(h) >= 0 ? h : "home";
  }
  function cleanProps(p) {
    var out = {}, n = 0;
    if (!p || typeof p !== "object") return out;
    Object.keys(p).forEach(function (k) {
      if (n >= 12 || !/^[a-z0-9_]{1,30}$/i.test(k)) return;
      var v = p[k];
      if (v === null || v === undefined) return;
      if (typeof v === "string") v = v.slice(0, 80);
      else if (typeof v !== "number" && typeof v !== "boolean") return;
      out[k] = v; n++;
    });
    return out;
  }

  /* ---------- sending (with a tiny offline retry queue) ---------- */
  function classify(err) {
    if (!err) return "ok";
    var code = String(err.code || ""), msg = String(err.message || "");
    if (code === "23505") return "ok"; /* unique index: this once-per-user event is already recorded */
    if (err.network || /failed to fetch|networkerror|network request|load failed/i.test(msg)) return "retry";
    if (code === "42P01" || code === "PGRST205" || code === "42501" || /does not exist|could not find the table|row-level security|permission denied/i.test(msg)) {
      disabled = true;
      try { console.info("[EliteFounders analytics] off for this session:", msg || code); } catch (e) {}
    }
    return "drop";
  }

  function rawSend(row) {
    var c = client();
    if (!c) return Promise.resolve({ network: true, message: "no client" });
    try {
      return Promise.resolve(c.from(TABLE).insert(row)).then(
        function (r) { return (r && r.error) ? r.error : null; },
        function (e) { return { network: true, message: String((e && e.message) || e) }; }
      );
    } catch (e) {
      return Promise.resolve({ network: true, message: String((e && e.message) || e) });
    }
  }

  function readQueue() { try { return JSON.parse(lsGet("ef_an_q") || "[]") || []; } catch (e) { return []; } }
  function writeQueue(q) { lsSet("ef_an_q", JSON.stringify(q.slice(-30))); }

  function flushQueue() {
    if (OFF || disabled || !client() || !navigator.onLine) return;
    var q = readQueue();
    if (!q.length) return;
    writeQueue([]);
    q.forEach(function (row) {
      rawSend(row).then(function (err) {
        if (classify(err) === "retry") { var nq = readQueue(); nq.push(row); writeQueue(nq); }
      });
    });
  }

  /* returns Promise<boolean> : true = recorded (or already recorded) */
  function dispatch(row) {
    if (OFF || disabled) return Promise.resolve(false);
    if (!client()) return Promise.resolve(false);
    return rawSend(row).then(function (err) {
      var kind = classify(err);
      if (kind === "retry") { var q = readQueue(); q.push(row); writeQueue(q); return false; }
      return kind === "ok";
    });
  }

  function build(event, props, uidOverride) {
    return {
      event: String(event).slice(0, 40),
      user_id: uidOverride === undefined ? currentUid() : uidOverride,
      anon_id: anonId,
      session_id: sessionId,
      page: currentPage(),
      props: cleanProps(props)
    };
  }

  /* ---------- public API ---------- */
  window.efTrack = function (event, props) {
    try {
      if (!event || !/^[a-z0-9_]{2,40}$/.test(String(event))) return Promise.resolve(false);
      return dispatch(build(event, props));
    } catch (e) { return Promise.resolve(false); }
  };

  var inflightOnce = {};
  /* Once per signed-in user. Flag is stored only after the server accepted it (or said "already recorded"). */
  window.efTrackOnce = function (event, props) {
    try {
      var uid = currentUid();
      if (!uid || OFF) return Promise.resolve(false);
      var flag = "ef_an_once_" + uid + "_" + event;
      if (lsGet(flag) || inflightOnce[flag]) return Promise.resolve(false);
      inflightOnce[flag] = true;
      return dispatch(build(event, props, uid)).then(function (ok) {
        if (ok) lsSet(flag, "1");
        return ok;
      }).then(function (ok) { delete inflightOnce[flag]; return ok; },
              function () { delete inflightOnce[flag]; return false; });
    } catch (e) { return Promise.resolve(false); }
  };
  /* mark an event as "already counted" without sending it (used for people who existed before analytics) */
  function markOnce(event, uid) { if (uid) lsSet("ef_an_once_" + uid + "_" + event, "1"); }

  /* ---------- 1) visit ---------- */
  function trackVisit() {
    if (ssGet("ef_an_visit")) return;
    ssSet("ef_an_visit", "1");
    var props = {
      returning: isReturning,
      standalone: !!((window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) || navigator.standalone),
      w: window.innerWidth || 0,
      lang: (navigator.language || "").slice(0, 10)
    };
    try {
      var q = new URLSearchParams(window.location.search);
      ["utm_source", "utm_medium", "utm_campaign"].forEach(function (k) { if (q.get(k)) props[k] = q.get(k); });
    } catch (e) {}
    try {
      if (document.referrer) {
        var host = new URL(document.referrer).hostname;
        if (host && host !== window.location.hostname && !/^accounts\.google\.|supabase\.co$/.test(host)) props.ref = host;
      }
    } catch (e) {}
    window.efTrack("visit", props);
  }

  /* ---------- 2) signup ---------- */
  var signupBusy = false;
  function checkSignup() {
    var uid = currentUid(), c = client();
    if (!uid || !c || OFF || disabled) return;
    var flag = "ef_an_signup_checked_" + uid;
    if (lsGet(flag) || signupBusy) return;
    signupBusy = true;
    Promise.resolve(c.from("profiles").select("created_at").eq("id", uid).maybeSingle()).then(function (r) {
      if (!r || r.error || !r.data) return; /* profile row not there yet; we will be called again */
      var created = Date.parse(r.data.created_at || (currentUser && currentUser.created_at) || "");
      var age = Date.now() - created;
      if (!isNaN(created) && age >= -300000 && age < SIGNUP_WINDOW_MS) {
        var provider = "";
        try { provider = (currentUser.app_metadata && currentUser.app_metadata.provider) || ""; } catch (e) {}
        return window.efTrackOnce("signup", { method: provider || "email" }).then(function () { lsSet(flag, "1"); });
      }
      /* an account that existed before analytics: never count it as a new signup */
      lsSet(flag, "1");
    }).catch(function () {}).then(function () { signupBusy = false; });
  }

  /* ---------- 3) first post (any of the 5 content types) ---------- */
  function myContentKeys() {
    var uid = currentUid(), keys = {};
    if (!uid) return keys;
    try {
      [[dbPosts, "post"], [dbIdeas, "idea"], [dbStartups, "startup"], [dbTools, "tool"], [dbLaunches, "launch"]].forEach(function (pair) {
        (pair[0] || []).forEach(function (x) { if (x && x.profile_id === uid && x.id != null) keys[pair[1] + ":" + x.id] = pair[1]; });
      });
    } catch (e) {}
    return keys;
  }

  function countMyContent(uid) {
    var c = client();
    return Promise.all(CONTENT_TABLES.map(function (t) {
      return Promise.resolve(c.from(t).select("id", { count: "exact", head: true }).eq("profile_id", uid));
    })).then(function (rs) {
      var total = 0;
      for (var i = 0; i < rs.length; i++) { if (rs[i].error) return null; total += rs[i].count || 0; }
      return total;
    });
  }

  function wrapSubmit(name, type) {
    var orig = window[name];
    if (typeof orig !== "function") return;
    window[name] = function () {
      var before = myContentKeys(), self = this, args = arguments;
      var result = orig.apply(self, args);
      Promise.resolve(result).then(function () {
        try {
          var after = myContentKeys(), fresh = Object.keys(after).filter(function (k) { return !before[k]; });
          if (!fresh.length) return; /* edit, validation error, or failed save: nothing new was created */
          window.efTrack("post_created", { type: type });
          var uid = currentUid(), c = client();
          if (!uid || !c || lsGet("ef_an_once_" + uid + "_first_post")) return;
          countMyContent(uid).then(function (total) {
            if (total === null) return;
            if (total <= fresh.length) window.efTrackOnce("first_post", { type: type });
            else markOnce("first_post", uid); /* they had posted before analytics existed */
          });
        } catch (e) { /* never affect the app */ }
      }, function () {});
      return result;
    };
  }

  /* ---------- 4) first message (text or photo) ---------- */
  var msgBusy = false;
  function checkFirstMessage() {
    var uid = currentUid(), c = client();
    if (!uid || !c || OFF || disabled || msgBusy) return;
    if (lsGet("ef_an_once_" + uid + "_first_message")) return;
    msgBusy = true;
    Promise.all([
      Promise.resolve(c.from("messages").select("id", { count: "exact", head: true }).eq("sender_id", uid)),
      Promise.resolve(c.from("messages").select("created_at").eq("sender_id", uid).order("created_at", { ascending: false }).limit(1))
    ]).then(function (rs) {
      if (rs[0].error || rs[1].error) return;
      var total = rs[0].count || 0;
      if (!total) return; /* the send did not go through */
      var latest = rs[1].data && rs[1].data[0] && Date.parse(rs[1].data[0].created_at);
      var fresh = latest && (Date.now() - latest) < 5 * 60 * 1000;
      if (total === 1 && fresh) window.efTrackOnce("first_message", {});
      else markOnce("first_message", uid); /* they had messaged before analytics existed */
    }).catch(function () {}).then(function () { msgBusy = false; });
  }

  function wrapAfter(name, after) {
    var orig = window[name];
    if (typeof orig !== "function") return;
    window[name] = function () {
      var result = orig.apply(this, arguments);
      Promise.resolve(result).then(function (r) { try { after(r); } catch (e) {} }, function () {});
      return result;
    };
  }

  /* ---------- wiring ---------- */
  wrapSubmit("submitPost", "post");
  wrapSubmit("submitLaunch", "launch");
  wrapSubmit("submitIdea", "idea");
  wrapSubmit("submitStartup", "startup");
  wrapSubmit("submitTool", "tool");
  wrapAfter("sendMessage", function () { checkFirstMessage(); });
  wrapAfter("efSendChatPhoto", function () { checkFirstMessage(); });
  wrapAfter("loadCurrentProfile", function (ok) { if (ok) checkSignup(); });
  /* efSendChatPhoto is defined later by chat-media.js, so try again once everything has loaded */
  window.addEventListener("load", function () {
    if (!window.efSendChatPhoto || window.efSendChatPhoto.__efAn) return;
    wrapAfter("efSendChatPhoto", function () { checkFirstMessage(); });
    if (window.efSendChatPhoto) window.efSendChatPhoto.__efAn = true;
  });

  window.addEventListener("online", flushQueue);
  setTimeout(flushQueue, 2500);

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", trackVisit);
  else trackVisit();
})();
