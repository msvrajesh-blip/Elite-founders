/* POST /api/push-message  (Authorization: Bearer <signed-in user's session token>)
   Called by the app right after a chat / network message was saved. It does NOT trust anything the browser says about
   WHO should be notified: it re-reads the sender's newest message from the database and works out the recipients itself.
   This makes message alerts work without any Supabase webhook setup. */
const core = require("../lib/push-core");
const events = require("../lib/push-events");
const hits = new Map();

module.exports = async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  if (core.missingEnv().length || !core.getVapid() || !core.sbEnv()) return res.status(503).json({ error: "push_not_configured" });
  const auth = await core.verifyUser(req.headers.authorization);
  if (!auth.user) return res.status(auth.status || 401).json({ error: auth.error || "unauthorized" });
  const uid = auth.user.id;

  /* at most 60 alerts per minute per person */
  const now = Date.now(), h = (hits.get(uid) || []).filter((t) => now - t < 60000);
  if (h.length >= 60) return res.status(429).json({ error: "slow_down" });
  h.push(now); hits.set(uid, h); if (hits.size > 2000) hits.clear();

  let body = req.body;
  if (typeof body === "string") { try { body = JSON.parse(body); } catch (e) { return res.status(400).json({ error: "bad_json" }); } }
  body = body || {};
  try {
    let event = null, row = null;
    if (body.kind === "chat" && events.isUuid(body.conversation_id)) {
      const rows = await core.sbGet("messages?select=*&conversation_id=eq." + body.conversation_id + "&sender_id=eq." + uid + "&order=created_at.desc&limit=1");
      row = rows[0]; if (row) event = { type: "INSERT", table: "messages", record: row };
    } else if (body.kind === "network" && events.isUuid(body.network_id)) {
      const q = events.isUuid(body.message_id) ? "&id=eq." + body.message_id : "";
      const rows = await core.sbGet("network_messages?select=*&network_id=eq." + body.network_id + "&sender_id=eq." + uid + q + "&order=created_at.desc&limit=1");
      row = rows[0]; if (row) event = { type: "INSERT", table: "network_messages", record: row };
    } else return res.status(400).json({ error: "bad_request" });

    /* only a message that was saved a moment ago, and only the caller's own */
    if (!row || row.sender_id !== uid || !row.created_at || now - new Date(row.created_at).getTime() > 120000) return res.status(200).json({ ok: true, skipped: true });
    const job = await events.build(event);
    if (!job) return res.status(200).json({ ok: true, skipped: true });
    const subs = await core.subscriptionsFor(job.recipients, job.kind);
    if (!subs.length) return res.status(200).json({ ok: true, devices: 0 });
    const r = await core.deliver(subs, job.payload, job.opts);
    return res.status(200).json({ ok: true, devices: subs.length, sent: r.sent, failed: r.failed });
  } catch (e) {
    console.error("push-message error:", e && e.message);
    return res.status(500).json({ error: "push_failed" });
  }
};
