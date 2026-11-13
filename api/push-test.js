/* POST /api/push-test  (Authorization: Bearer <signed-in user's session token>)
   Sends a test notification to the CALLER's own devices only. */
const core = require("../lib/push-core");
const last = new Map();

module.exports = async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  const missing = core.missingEnv();
  if (missing.length || !core.getVapid() || !core.sbEnv()) return res.status(503).json({ error: "push_not_configured", missing });   /* names only, never values */
  const auth = await core.verifyUser(req.headers.authorization);
  if (!auth.user) {
    const msg = { no_token: "Your session was not sent. Please close and reopen the app, then try again.", invalid_token: "Your login could not be verified. Please log out and log in again.", auth_unreachable: "Could not verify your login right now. Please try again in a moment." }[auth.error] || "Please log in first.";
    return res.status(auth.status || 401).json({ error: msg, reason: auth.error });
  }
  const user = auth.user;
  const now = Date.now();
  if (now - (last.get(user.id) || 0) < 8000) return res.status(429).json({ error: "Please wait a few seconds and try again." });
  last.set(user.id, now); if (last.size > 500) last.clear();
  try {
    let delay = 0;
    try { let b = req.body; if (typeof b === "string") b = JSON.parse(b); delay = Math.max(0, Math.min(7, Number(b && b.delay) || 0)); } catch (e) { delay = 0; }
    const rows = await core.sbGet("push_subscriptions?select=id,user_id,endpoint,p256dh,auth&user_id=eq." + encodeURIComponent(user.id));
    if (!rows.length) return res.status(200).json({ ok: false, devices: 0, error: "No device is registered for push yet." });
    if (delay) await new Promise((ok) => setTimeout(ok, delay * 1000));      /* lets the person close the app first, to prove closed-app delivery */
    const r = await core.deliver(rows, { title: "Notifications are on", body: "You will get message and activity alerts from The EliteFounders, even when the app is closed.", tag: "ef-test", url: "/#home", ts: Date.now(), kind: "test" }, { urgency: "high", ttl: 600 });
    return res.status(200).json({ ok: r.sent > 0, devices: rows.length, sent: r.sent, failed: r.failed, why: r.why || [] });
  } catch (e) {
    const m = String((e && e.message) || ""); console.error("push-test error:", m);
    const q = m.match(/^supabase_(\d{3})(?:_(.+))?$/); let msg, reason = "unknown";
    if (q) {
      const st = +q[1], code = q[2] || ""; reason = "supabase_" + st + (code ? "_" + code : "");
      if (st === 401 || st === 403) {
        const d = core.keyDiag(); reason += " key=" + d.kind + (d.role ? "/" + d.role : "") + " len=" + d.len;
        if (code === "42501") msg = "Permission denied on push_subscriptions (" + reason + "). In Supabase SQL Editor run: grant all on public.push_subscriptions to service_role;";
        else if (d.kind === "publishable") msg = "SUPABASE_SERVICE_ROLE_KEY holds the PUBLISHABLE key. Put the Secret key (sb_secret_...) there, then Redeploy.";
        else if (d.kind === "personal-access-token") msg = "SUPABASE_SERVICE_ROLE_KEY holds an access token (sbp_...). Use the Secret key from API Keys instead.";
        else if (d.kind === "jwt" && d.role && d.role !== "service_role") msg = "SUPABASE_SERVICE_ROLE_KEY holds the " + d.role + " key. Use the service_role key (or an sb_secret_ key), then Redeploy.";
        else if (d.kind === "jwt" && d.keyRef && d.urlRef && d.keyRef !== d.urlRef) msg = "The key is from project " + d.keyRef + " but SUPABASE_URL is project " + d.urlRef + ". Use the key and URL of the same project.";
        else if (d.kind === "unknown") msg = "SUPABASE_SERVICE_ROLE_KEY does not look like a Supabase key (length " + d.len + "). Copy the Secret key again.";
        else msg = "Supabase refused the " + d.kind + " key (" + reason + "). The key may be disabled or copied incompletely. Create a new key, paste it, Redeploy.";
      }
      else if (st === 404 || code === "42P01" || code === "PGRST205") msg = "Table push_subscriptions was not found. Run supabase/push-notifications.sql in Supabase.";
      else if (st === 400) msg = "push_subscriptions has a missing column. Run supabase/push-notifications.sql again.";
      else msg = "Database error (" + reason + ").";
    } else if (m === "supabase_not_configured") { msg = "SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is missing in Vercel."; reason = m; }
    else { msg = "Test could not run (" + (m.replace(/[^A-Za-z0-9 _:.-]/g, "").slice(0, 60) || "unknown") + ")."; }
    return res.status(500).json({ error: msg, reason });
  }
};
