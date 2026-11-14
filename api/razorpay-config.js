/* GET /api/razorpay-config - tells the app whether payments are switched on, the public key id and the plans.
   Only the PUBLIC key id is returned. The secret key and webhook secret never leave the server. */
const rp = require("../lib/razorpay");

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });
  const missing = rp.missingEnv(false);
  if (missing.length) return res.status(503).json({ error: "payments_not_configured", missing });
  const c = rp.creds();
  const plans = Object.values(rp.PLANS).map((p) => ({ id: p.id, label: p.label, amount_paise: p.amount_paise, days: p.days }));
  return res.status(200).json({ ok: true, keyId: c.keyId, mode: /^rzp_test_/.test(c.keyId) ? "test" : "live", plans });
};
