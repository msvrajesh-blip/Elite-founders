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
    if (body.kind === "chat" && events.isId(body.conversation_id)) {
      const rows = await core.sbGet("messages?select=*&conversation_id=eq." + encodeURIComponent(body.conversation_id) + "&sender_id=eq." + encodeURIComponent(uid) + "&order=created_at.desc&limit=1");
      row = rows[0]; if (row) event = { type: "INSERT", table: "messages", record: row };
    } else if (body.kind === "network" && events.isId(body.network_id)) {
      const q = events.isId(body.message_id) ? "&id=eq." + encodeURIComponent(body.message_id) : "";
      const rows = await core.sbGet("network_messages?select=*&network_id=eq." + encodeURIComponent(body.network_id) + "&sender_id=eq." + encodeURIComponent(uid) + q + "&order=created_at.desc&limit=1");
      row = rows[0]; if (row) event = { type: "INSERT", table: "network_messages", record: row };
    } else if (body.kind === "call" && events.isId(body.call_id)) {
      const rows = await core.sbGet("calls?select=*&id=eq." + encodeURIComponent(body.call_id) + "&started_by=eq." + encodeURIComponent(uid) + "&limit=1");
      if (rows && rows[0]) { row = Object.assign({ created_at: rows[0].started_at, sender_id: uid }, rows[0]); event = { type: "INSERT", table: "calls", record: row }; }
    } else if (body.kind === "activity" && events.isUuid(body.recipient_id)) {
      /* a new follower: the caller's own newest "follow" row for that person */
      const rows = await core.sbGet("notifications?select=*&actor_id=eq." + encodeURIComponent(uid) + "&recipient_id=eq." + encodeURIComponent(body.recipient_id) + "&type=eq.follow&order=created_at.desc&limit=1");
      row = rows[0]; if (row) event = { type: "INSERT", table: "notifications", record: row };
    } else return res.status(400).json({ error: "bad_request", reason: "bad_request" });

    /* only a message that was saved a moment ago, and only the caller's own.
       A timestamp without a time zone ("2026-11-11T08:00:00") is UTC in Supabase - add the Z so it is never read as local time. */
    if (!row) return done(res, { ok: true, skipped: true, reason: "message_not_found" });
    if ((row.sender_id || row.actor_id) !== uid) return done(res, { ok: true, skipped: true, reason: "not_your_message" });
    const ca = String(row.created_at || ""), t = ca ? new Date(/(Z|[+-]\d\d:?\d\d)$/i.test(ca) ? ca : ca + "Z").getTime() : NaN;
    if (!isFinite(t)) return done(res, { ok: true, skipped: true, reason: "no_timestamp" });
    if (now - t > 120000) return done(res, { ok: true, skipped: true, reason: "message_too_old" });
    const job = await events.build(event);
    if (!job || job.skip) return done(res, { ok: true, skipped: true, reason: (job && job.skip) || "skipped" });
    const dkey = job.payload.mid ? job.payload.kind + ":" + job.payload.mid : "";
    if (dkey && core.wasSent(dkey)) return done(res, { ok: true, skipped: true, reason: "already_sent" });
    const subs = await core.subscriptionsFor(job.recipients, job.kind);
    if (!subs.length) return done(res, { ok: true, devices: 0, reason: "recipient_has_no_phone_registered" });
    const r = await core.deliver(subs, job.payload, job.opts);
    if (dkey && r.sent) core.markSent(dkey);
    return done(res, { ok: true, devices: subs.length, sent: r.sent, failed: r.failed, why: r.why || [], reason: r.sent ? "sent" : "push_service_refused" });
  } catch (e) {
    console.error("push-message error:", e && e.message);
    return res.status(500).json({ error: "push_failed", reason: String((e && e.message) || "error").replace(/[^A-Za-z0-9 _:.-]/g, "").slice(0, 60) });
  }
};

/* every outcome is written to the Vercel function log (names and counts only, never message text) and returned to the app */
function done(res, out) { console.log("push-message:", JSON.stringify({ reason: out.reason, devices: out.devices, sent: out.sent, failed: out.failed, why: out.why })); return res.status(200).json(out); }
