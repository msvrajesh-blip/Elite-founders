/* EliteFounders lightweight analytics.
   Events are best-effort: analytics errors must never interrupt core features.
   Requires the existing Supabase client created by auth.js and the optional
   ef_analytics_events table documented in analytics-schema.sql. */
(function () {
  "use strict";

  const TABLE = "ef_analytics_events";
  let visitRecorded = false;

  function getClient() {
    // Supabase is a top-level lexical binding in the existing auth.js file.
    if (typeof efSupabase !== "undefined" && efSupabase) return efSupabase;
    return window.efSupabase || null;
  }

  function getUserId() {
    if (typeof currentUser !== "undefined" && currentUser?.id) return currentUser.id;
    return window.currentUser?.id || null;
  }

  async function record(eventName, userId, details) {
    try {
      const client = getClient();
      if (!client || typeof client.from !== "function") return false;
      const row = {
        event_name: eventName,
        user_id: userId || null,
        page: String(location.hash || "#home").slice(0, 80),
        details: details && typeof details === "object" ? details : {}
      };
      const { error } = await client.from(TABLE).insert(row);
      if (error) {
        // Missing table/policies should not break sign-in, posting, or chat.
        console.info("[EliteFounders analytics] Event was not stored. Apply analytics-schema.sql in Supabase.", error.message);
        return false;
      }
      return true;
    } catch (err) {
      console.info("[EliteFounders analytics] Tracking skipped.", err);
      return false;
    }
  }

  async function recordFirst(eventName, userId) {
    const client = getClient();
    if (!userId || !client) return false;
    try {
      const { data, error } = await client
        .from(TABLE).select("id").eq("event_name", eventName).eq("user_id", userId).limit(1);
      if (error) return false;
      if (data && data.length) return false;
      return await record(eventName, userId);
    } catch (_) {
      return false;
    }
  }

  window.efTrackEvent = record;
  window.efTrackFirstEvent = recordFirst;

  function trackVisit() {
    if (visitRecorded) return;
    visitRecorded = true;
    record("visit", getUserId());
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", trackVisit, { once: true });
  } else {
    trackVisit();
  }
  window.addEventListener("hashchange", function () {
    // Count page visits/navigation separately without collecting URL query data.
    record("page_view", getUserId());
  });
})();
