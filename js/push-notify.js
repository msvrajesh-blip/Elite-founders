/* push-notify.js - after a chat or network message is saved, ask the server to send the phone alert to the other person(s).
   Wraps only the insert on "messages" and "network_messages"; sending itself is unchanged and never waits for this. */
(function () {
  "use strict";
  if (window.__efPushNotify) return; window.__efPushNotify = true;
  var sb = null; try { sb = typeof efSupabase !== "undefined" ? efSupabase : null; } catch (e) {}
  if (!sb || typeof sb.from !== "function") return;

  async function notify(table, row) {
    try {
      var s = ((await sb.auth.getSession()).data || {}).session; var tok = s && s.access_token; if (!tok) return;
      var body = table === "messages" ? { kind: "chat", conversation_id: row.conversation_id } : { kind: "network", network_id: row.network_id, message_id: row.id };
      fetch("/api/push-message", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + tok }, body: JSON.stringify(body), keepalive: true }).catch(function () {});
    } catch (e) {}
  }

  var origFrom = sb.from.bind(sb);
  sb.from = function (table) {
    var b = origFrom.apply(null, arguments);
    if ((table !== "messages" && table !== "network_messages") || !b || typeof b.insert !== "function") return b;
    var origInsert = b.insert;
    b.insert = function (values) {
      var q = origInsert.apply(b, arguments);
      var row = Array.isArray(values) ? values[0] : values;
      if (!row || typeof q.then !== "function") return q;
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
