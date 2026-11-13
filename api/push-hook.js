/* POST /api/push-hook - called by Supabase Database Webhooks (see supabase/push-notifications.sql).
   Only requests that carry the shared secret in the x-webhook-secret header are accepted. */
const core = require("../lib/push-core");
const events = require("../lib/push-events");

module.exports = async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  if (!core.safeEqual(String(req.headers["x-webhook-secret"] || "").trim(), core.env("PUSH_WEBHOOK_SECRET"))) return res.status(401).json({ error: "Unauthorized" });
  const missing = core.missingEnv();
  if (missing.length || !core.getVapid() || !core.sbEnv()) return res.status(503).json({ error: "push_not_configured", missing });
  let event = req.body;
  if (typeof event === "string") { try { event = JSON.parse(event); } catch (e) { return res.status(400).json({ error: "bad_json" }); } }
  try {
    const job = await events.build(event);
    if (!job || job.skip) { console.log("push-hook skipped:", (job && job.skip) || "skipped"); return res.status(200).json({ ok: true, skipped: true, reason: (job && job.skip) || "skipped" }); }
    const dkey = job.payload.mid ? job.payload.kind + ":" + job.payload.mid : "";
    if (dkey && core.wasSent(dkey)) return res.status(200).json({ ok: true, skipped: true, reason: "already_sent" });
    const subs = await core.subscriptionsFor(job.recipients, job.kind);
    if (!subs.length) return res.status(200).json({ ok: true, devices: 0 });
    const r = await core.deliver(subs, job.payload, job.opts);
    if (dkey && r.sent) core.markSent(dkey);
    return res.status(200).json({ ok: true, devices: subs.length, sent: r.sent, failed: r.failed, removed: r.removed });
  } catch (e) {
    console.error("push-hook error:", e && e.message);
    return res.status(500).json({ error: "push_failed" });
  }
};
