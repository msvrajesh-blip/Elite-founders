/* POST /api/push-test  (Authorization: Bearer <signed-in user's session token>)
   Sends a test notification to the CALLER's own devices only. */
const core = require("../lib/push-core");
const last = new Map();

module.exports = async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  if (!core.getVapid() || !core.sbEnv()) return res.status(503).json({ error: "push_not_configured" });
  const authHeader = req.headers.authorization || req.headers.Authorization || "";
  const user = await core.verifyUserToken(authHeader);
  if (!user) return res.status(401).json({ error: "Your session is missing or expired. Please sign in again." });
  const now = Date.now();
  if (now - (last.get(user.id) || 0) < 8000) return res.status(429).json({ error: "Please wait a few seconds and try again." });
  last.set(user.id, now); if (last.size > 500) last.clear();
  try {
    const rows = await core.sbGet("push_subscriptions?select=id,user_id,endpoint,p256dh,auth&user_id=eq." + encodeURIComponent(user.id));
    if (!rows.length) return res.status(200).json({ ok: false, devices: 0, error: "No device is registered for push yet." });
    const r = await core.deliver(rows, { title: "Notifications are on", body: "You will get message and activity alerts from The EliteFounders, even when the app is closed.", tag: "ef-test", url: "/#home", ts: Date.now(), kind: "test" }, { urgency: "high", ttl: 600 });
    return res.status(200).json({ ok: r.sent > 0, devices: rows.length, sent: r.sent, failed: r.failed });
  } catch (e) { console.error("push-test error:", e && e.message); return res.status(500).json({ error: "push_failed" }); }
};
