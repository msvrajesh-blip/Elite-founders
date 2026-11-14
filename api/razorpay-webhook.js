/* POST /api/razorpay-webhook  - called by Razorpay itself (no sign-in). This is the safety net: if someone pays and then
   closes the app before the app can call /api/razorpay-verify, Razorpay still tells us and Premium is granted anyway.
   Every call is checked with the webhook secret (HMAC of the raw body) before anything is read.
   Razorpay dashboard: Webhooks -> URL https://<your-domain>/api/razorpay-webhook, events: payment.captured and order.paid. */
const rp = require("../lib/razorpay");

module.exports = async function handler(req, res) {
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  if (rp.missingEnv(true).length) return res.status(503).json({ error: "payments_not_configured" });

  let raw;
  try { raw = await rp.readRaw(req); } catch (e) { return res.status(400).json({ error: "bad_body" }); }
  if (!rp.webhookSignatureOk(raw, req.headers["x-razorpay-signature"])) return res.status(401).json({ error: "bad_signature" });

  let evt; try { evt = JSON.parse(raw.toString("utf8")); } catch (e) { return res.status(400).json({ error: "bad_json" }); }
  const type = String((evt && evt.event) || "");
  if (type !== "payment.captured" && type !== "order.paid") return res.status(200).json({ ok: true, ignored: type.slice(0, 40) });

  const pay = evt.payload && evt.payload.payment && evt.payload.payment.entity;
  const orderId = pay && pay.order_id, paymentId = pay && pay.id;
  if (!rp.isOrderId(orderId) || !rp.isPaymentId(paymentId)) return res.status(200).json({ ok: true, ignored: "no_order" });

  try {
    const r = await rp.settle(orderId, paymentId);
    if (!r.ok && r.error === "order_not_found") return res.status(200).json({ ok: true, ignored: "not_an_ef_order" }); /* someone else's payment on this account: nothing to do, no retry */
    if (!r.ok) { console.error("razorpay-webhook rejected:", r.error, r.payment_status || ""); return res.status(r.status >= 500 ? 500 : 200).json({ ok: false, error: r.error }); }
    return res.status(200).json({ ok: true, granted: true });
  } catch (e) {
    console.error("razorpay-webhook failed:", e.message, e.code || "");
    return res.status(500).json({ error: "webhook_failed" }); /* a 5xx makes Razorpay retry later */
  }
};
/* Razorpay signs the exact bytes it sends, so the body must not be parsed before it is checked. */
module.exports.config = { api: { bodyParser: false } };
