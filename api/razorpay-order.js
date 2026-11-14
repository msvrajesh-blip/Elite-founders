/* POST /api/razorpay-order  { plan: "month" | "year" }   (Authorization: Bearer <signed-in user's session token>)
   Creates the Razorpay order on the server. The price comes from lib/razorpay.js, never from the browser,
   and the order is stored against the signed-in user's id. */
const rp = require("../lib/razorpay");
const core = require("../lib/push-core");

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  if (rp.missingEnv(false).length) return res.status(503).json({ error: "payments_not_configured" });
  const auth = await core.verifyUser(req.headers.authorization);
  if (!auth.user) return res.status(auth.status || 401).json({ error: auth.error || "unauthorized" });
  const uid = auth.user.id;
  if (rp.limited(uid, 8, 60000)) return res.status(429).json({ error: "slow_down" });

  const body = rp.jsonBody(req); if (!body) return res.status(400).json({ error: "bad_json" });
  const plan = Object.prototype.hasOwnProperty.call(rp.PLANS, body.plan) ? rp.PLANS[body.plan] : null;
  if (!plan) return res.status(400).json({ error: "bad_plan" });

  try {
    const order = await rp.createOrder(plan, uid);
    if (!order || !rp.isOrderId(order.id) || Number(order.amount) !== plan.amount_paise) return res.status(502).json({ error: "razorpay_bad_order" });
    await rp.insertOrder({ user_id: uid, razorpay_order_id: order.id, plan: plan.id, amount_paise: plan.amount_paise, currency: "INR", status: "created" });
    return res.status(200).json({ ok: true, order_id: order.id, amount: plan.amount_paise, currency: "INR", plan: plan.id, label: plan.label, key_id: rp.creds().keyId });
  } catch (e) {
    console.error("razorpay-order failed:", e.message, e.code || "", e.description || "");
    return res.status(502).json({ error: "order_failed", reason: String(e.message || "").slice(0, 60) });
  }
};
