/* GET /api/push-config -> { publicKey }   (the VAPID PUBLIC key; safe to expose) */
module.exports = function handler(req, res) {
  res.setHeader("Cache-Control", "public, max-age=300");
  const pub = String(process.env.VAPID_PUBLIC_KEY || "").trim();
  if (!pub) return res.status(503).json({ error: "push_not_configured" });
  return res.status(200).json({ publicKey: pub });
};
