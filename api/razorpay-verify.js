/* POST /api/razorpay-verify  { razorpay_order_id, razorpay_payment_id, razorpay_signature }   (Bearer session token)
   Called by the app right after Checkout succeeds. Order of checks: signed-in user -> the order is THIS user's ->
   Razorpay's signature is valid -> the payment really is captured for the right amount -> only then Premium is granted. */
const rp = require("../lib/razorpay");
const core = require("../lib/push-core");

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  if (rp.missingEnv(false).length) return res.status(503).json({ error: "payments_not_configured" });
  const auth = await core.verifyUser(req.headers.authorization);
  if (!auth.user) return res.status(auth.status || 401).json({ error: auth.error || "unauthorized" });
  const uid = auth.user.id;
  if (rp.limited("v" + uid, 20, 60000)) return res.status(429).json({ error: "slow_down" });

  const b = rp.jsonBody(req); if (!b) return res.status(400).json({ error: "bad_json" });
  const orderId = b.razorpay_order_id, paymentId = b.razorpay_payment_id, sig = b.razorpay_signature;
  if (!rp.isOrderId(orderId) || !rp.isPaymentId(paymentId) || typeof sig !== "string" || !/^[a-f0-9]{64}$/i.test(sig)) return res.status(400).json({ error: "bad_request" });

  try {
    const order = await core.sbGet("premium_orders?select=user_id&razorpay_order_id=eq." + encodeURIComponent(orderId) + "&limit=1");
    if (!order[0]) return res.status(404).json({ error: "order_not_found" });
    if (order[0].user_id !== uid) return res.status(403).json({ error: "not_your_order" });
    if (!rp.checkoutSignatureOk(orderId, paymentId, sig)) return res.status(400).json({ error: "bad_signature" });
    const r = await rp.settle(orderId, paymentId, { userId: uid });
    if (!r.ok) return res.status(r.status || 400).json({ error: r.error, payment_status: r.payment_status });
    return res.status(200).json({ ok: true, premium_until: r.premium_until, plan: r.plan });
  } catch (e) {
    console.error("razorpay-verify failed:", e.message, e.code || "", e.description || "");
    return res.status(502).json({ error: "verify_failed", reason: String(e.message || "").slice(0, 60) });
  }
};
