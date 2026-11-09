/* GET /api/push-config -> { publicKey }   (the VAPID PUBLIC key; safe to expose) */
module.exports = function handler(req, res) {
  res.setHeader("Cache-Control", "public, max-age=300");
  const core = require("../lib/push-core");
  const pub = core.env("VAPID_PUBLIC_KEY");
  if (!pub) return res.status(503).json({ error: "push_not_configured", missing: ["VAPID_PUBLIC_KEY"] });
  return res.status(200).json({ publicKey: pub });
};
