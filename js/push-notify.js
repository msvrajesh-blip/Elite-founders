/* push-notify.js - after a chat or network message is saved, ask the server to send the phone alert to the other person(s).
   Wraps only the insert on "messages" and "network_messages"; sending itself is unchanged and never waits for this. */
(function () {
  "use strict";
  if (window.__efPushNotify) return; window.__efPushNotify = true;
  var sb = null; try { sb = typeof efSupabase !== "undefined" ? efSupabase : null; } catch (e) {}
  if (!sb || typeof sb.from !== "function") return;

  /* remembers what the server said about the last alert this phone triggered, so Settings > Notifications can show it */
  function remember(o) { try { o.at = Date.now(); window.efPushLast = o; localStorage.setItem("ef_push_last", JSON.stringify(o)); } catch (e) {} }

  async function notify(table, row, attempt) {
    try {
      var s = ((await sb.auth.getSession()).data || {}).session; var tok = s && s.access_token;
      if (!tok) { remember({ reason: "no_session" }); return; }
      var body = table === "messages" ? { kind: "chat", conversation_id: row.conversation_id } : table === "notifications" ? { kind: "activity", recipient_id: row.recipient_id } : { kind: "network", network_id: row.network_id, message_id: row.id };
      var r = await fetch("/api/push-message", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + tok }, body: JSON.stringify(body), keepalive: true });
      var j = {}; try { j = await r.json(); } catch (e) {}
      if (r.status >= 500 && !attempt) { setTimeout(function () { notify(table, row, 1); }, 1500); return; }     /* one quiet retry */
      remember({ status: r.status, reason: j.reason || j.error || (j.ok ? "ok" : "error"), devices: j.devices, sent: j.sent, failed: j.failed, why: j.why });
    } catch (e) {
      if (!attempt) { setTimeout(function () { notify(table, row, 1); }, 1500); return; }
      remember({ reason: "no_connection" });
    }
  }

  var origFrom = sb.from.bind(sb);
  sb.from = function (table) {
    var b = origFrom.apply(null, arguments);
    if ((table !== "messages" && table !== "network_messages" && table !== "notifications") || !b || typeof b.insert !== "function") return b;
    var origInsert = b.insert;
    b.insert = function (values) {
      var q = origInsert.apply(b, arguments);
      var row = Array.isArray(values) ? values[0] : values;
      if (!row || typeof q.then !== "function") return q;
      if (table === "notifications" && String(row.type || "") !== "follow") return q;      /* only new followers are announced from here */
      var fired = false, origThen = q.then;
      q.then = function (onOk, onErr) {
        return origThen.call(q, function (res) {
          if (!fired && res && !res.error) { fired = true; notify(table, row); }
          return onOk ? onOk(res) : res;
        }, onErr);
      };
      return q;
    };
    return b;
  };
})();
