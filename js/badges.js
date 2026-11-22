/* =========================================================
   ELITEFOUNDERS — UNREAD BADGES (notifications + messages)
   - Counts load as soon as you are signed in (not only on My Profile)
   - Updates live via Supabase realtime, with polling as a fallback
   - Also sets the app-icon badge when installed as an app
   ========================================================= */
(function () {
  const POLL_MS = 30000;
  let channel = null, pollTimer = null, debounceT = null;
  let busy = false, queued = false, userId = null;
  let last = { notif: null, msg: null };

  function setBadge(id, n) {
    const el = document.getElementById(id);
    if (!el) return;
    el.textContent = n > 0 ? (n > 99 ? "99+" : String(n)) : "";
    el.style.display = n > 0 ? "" : "none";
  }

  function ring(btnId) {
    const b = document.getElementById(btnId);
    if (!b) return;
    b.classList.remove("ring-now");
    void b.offsetWidth;
    b.classList.add("ring-now");
    setTimeout(() => b.classList.remove("ring-now"), 700);
  }

  function setAppBadge(total) {
    try {
      if (total > 0 && navigator.setAppBadge) navigator.setAppBadge(total);
      else if (navigator.clearAppBadge) navigator.clearAppBadge();
    } catch (_) {}
    /* the service worker keeps this number, so the icon stays right when the next alert arrives with the app closed */
    try { const sw = navigator.serviceWorker && navigator.serviceWorker.controller; if (sw) sw.postMessage({ type: "ef-badge", n: total, net: window.efNetUnread || 0 }); } catch (_) {}
  }

  async function fetchCounts(me) {
    const out = { notif: null, msg: null };

    const n = await efSupabase.from("notifications")
      .select("id", { count: "exact", head: true })
      .eq("recipient_id", me).eq("read", false);
    if (!n.error) out.notif = n.count || 0;

    const convs = await efSupabase.from("conversations")
      .select("id").or(`user_a.eq.${me},user_b.eq.${me}`);
    if (!convs.error) {
      const ids = (convs.data || []).map(c => c.id);
      if (!ids.length) out.msg = 0;
      else {
        const m = await efSupabase.from("messages")
          .select("id", { count: "exact", head: true })
          .in("conversation_id", ids).neq("sender_id", me).eq("seen", false);
        if (!m.error) out.msg = m.count || 0;
      }
    }
    return out;
  }

  function apply(c, announce) {
    if (c.notif !== null) {
      setBadge("notifBadge", c.notif);
      if (announce && last.notif !== null && c.notif > last.notif) {
        ring("notifBtn");
        if (typeof toast === "function" && !document.hidden && !window.efGlassAlerts) toast("New notification");   // the glass banner replaces this toast
      }
      last.notif = c.notif;
    }
    if (c.msg !== null) {
      setBadge("msgBadge", c.msg);
      if (announce && last.msg !== null && c.msg > last.msg) {
        ring("msgBtn");
        if (typeof toast === "function" && !document.hidden && !window.efGlassAlerts) toast("New message");
      }
      last.msg = c.msg;
    }
    setAppBadge((last.notif || 0) + (last.msg || 0) + (window.efNetUnread || 0));
  }

  async function refresh(announce) {
    if (!efSupabase || !userId) return;
    if (busy) { queued = true; return; }
    busy = true;
    try {
      const counts = await fetchCounts(userId);
      if (userId) apply(counts, announce !== false && last.notif !== null);
    } catch (err) {
      console.warn("Badge refresh failed:", err);
    } finally {
      busy = false;
      if (queued) { queued = false; refresh(true); }
    }
  }

  function scheduleRefresh() {
    clearTimeout(debounceT);
    debounceT = setTimeout(() => refresh(true), 400);
  }

  function start() {
    refresh(false);
    try {
      channel = efSupabase.channel("ef-badges-" + userId)
        .on("postgres_changes", { event: "*", schema: "public", table: "notifications", filter: `recipient_id=eq.${userId}` }, scheduleRefresh)
        .on("postgres_changes", { event: "*", schema: "public", table: "messages" }, scheduleRefresh)
        .subscribe();
    } catch (err) {
      console.warn("Realtime badges unavailable, using polling:", err);
    }
    pollTimer = setInterval(() => { if (!document.hidden) refresh(true); }, POLL_MS);
  }

  function stop() {
    clearTimeout(debounceT);
    clearInterval(pollTimer);
    pollTimer = null;
    if (channel && efSupabase) { try { efSupabase.removeChannel(channel); } catch (_) {} }
    channel = null;
    userId = null;
    last = { notif: null, msg: null };
    setBadge("notifBadge", 0);
    setBadge("msgBadge", 0);
    setAppBadge(0);
  }

  // Called from handleAuthState() in auth.js
  window.efBadgesSync = function (user) {
    if (!user) { stop(); return; }
    if (userId === user.id && pollTimer) { refresh(true); return; }
    stop();
    userId = user.id;
    start();
  };

  window.refreshBadges = () => refresh(true);
  // networks.js calls this whenever the number of unread network messages changes, so the app icon number includes them
  window.efBadgeRepaint = () => { if (userId && last.notif !== null) setAppBadge((last.notif || 0) + (last.msg || 0) + (window.efNetUnread || 0)); };

  document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(true); });
  window.addEventListener("online", () => refresh(true));
  window.addEventListener("focus", () => refresh(true));
})();
