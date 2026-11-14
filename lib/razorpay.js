/* lib/razorpay.js - EliteFounders Premium (Razorpay). Server-side only. No npm packages needed.
   Secrets come from Vercel environment variables and never leave the server:
     RAZORPAY_KEY_ID          (public key id, also sent to the browser so Checkout can open)
     RAZORPAY_KEY_SECRET      (private - signs orders / verifies payments)
     RAZORPAY_WEBHOOK_SECRET  (private - verifies Razorpay's webhook calls)
   It reuses SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY and the sign-in check that the push system already uses. */
const crypto = require("crypto");
const core = require("./push-core");

/* THE prices. The browser only sends the plan NAME; the amount always comes from here.
   Days are applied by the database function ef_grant_premium (30 / 365) - keep the two in step if you ever change them. */
const PLANS = {
  month: { id: "month", label: "1 month", amount_paise: 2000, days: 30 },
  year: { id: "year", label: "1 year", amount_paise: 3000, days: 365 },
};

function creds() {
  const keyId = core.env("RAZORPAY_KEY_ID"), keySecret = core.env("RAZORPAY_KEY_SECRET");
  return keyId && keySecret ? { keyId, keySecret } : null;
}
function missingEnv(needWebhook) {
  const names = ["RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET"].concat(needWebhook ? ["RAZORPAY_WEBHOOK_SECRET"] : []);
  return names.filter((n) => !core.env(n)).concat(core.sbEnv() ? [] : ["SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY"]);
}
function webhookSecret() { return core.env("RAZORPAY_WEBHOOK_SECRET"); }

/* ---------- Razorpay REST ---------- */
async function rz(method, path, body) {
  const c = creds(); if (!c) throw new Error("razorpay_not_configured");
  const res = await fetch("https://api.razorpay.com/v1" + path, {
    method,
    headers: { Authorization: "Basic " + Buffer.from(c.keyId + ":" + c.keySecret).toString("base64"), "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null; try { data = await res.json(); } catch (e) {}
  if (!res.ok) {
    const err = new Error("razorpay_" + res.status);
    err.status = res.status;
    err.code = String((data && data.error && data.error.code) || "").slice(0, 40);
    err.description = String((data && data.error && data.error.description) || "").slice(0, 200);
    throw err;
  }
  return data;
}
const createOrder = (plan, userId) => rz("POST", "/orders", {
  amount: plan.amount_paise, currency: "INR",
  receipt: ("ef_" + crypto.randomBytes(8).toString("hex")).slice(0, 40),
  notes: { user_id: userId, plan: plan.id, app: "elitefounders" },
});
const fetchPayment = (id) => rz("GET", "/payments/" + encodeURIComponent(id));
const capturePayment = (id, amountPaise) => rz("POST", "/payments/" + encodeURIComponent(id) + "/capture", { amount: amountPaise, currency: "INR" });

/* ---------- Supabase (service role) ---------- */
function sbHeaders(key, extra) {
  const h = Object.assign({ apikey: key, "Content-Type": "application/json" }, extra || {});
  if (/^eyJ/.test(key)) h.Authorization = "Bearer " + key;
  return h;
}
async function sbCall(method, path, body, prefer) {
  const e = core.sbEnv(); if (!e) throw new Error("supabase_not_configured");
  const res = await fetch(e.url + "/rest/v1/" + path, {
    method, headers: sbHeaders(e.key, prefer ? { Prefer: prefer } : {}), body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) {
    let code = ""; try { const b = await res.json(); code = String((b && (b.code || b.message || b.error)) || "").replace(/[^A-Za-z0-9_. -]/g, "").slice(0, 40); } catch (x) {}
    const err = new Error("supabase_" + res.status + (code ? "_" + code : "")); err.status = res.status; err.detail = code; throw err;
  }
  const text = await res.text(); return text ? JSON.parse(text) : null;
}
const insertOrder = (row) => sbCall("POST", "premium_orders", row, "return=minimal");
const findOrder = async (razorpayOrderId) => {
  const rows = await core.sbGet("premium_orders?select=user_id,plan,amount_paise,status&razorpay_order_id=eq." + encodeURIComponent(razorpayOrderId) + "&limit=1");
  return rows && rows[0] || null;
};
/* marks the order paid and extends the membership - atomic and safe to call twice (verify + webhook) */
const grantPremium = (razorpayOrderId, razorpayPaymentId) => sbCall("POST", "rpc/ef_grant_premium", { p_razorpay_order_id: razorpayOrderId, p_razorpay_payment_id: razorpayPaymentId });

/* The one place a payment becomes Premium. Used by the checkout "verify" route and by the webhook.
   It never trusts the browser: it re-reads the payment from Razorpay and checks order, amount and status first. */
async function settle(orderId, paymentId, opts) {
  const order = await findOrder(orderId);
  if (!order) return { ok: false, status: 404, error: "order_not_found" };
  if (opts && opts.userId && order.user_id !== opts.userId) return { ok: false, status: 403, error: "not_your_order" };
  let p = await fetchPayment(paymentId);
  if (!p || p.order_id !== orderId) return { ok: false, status: 400, error: "payment_order_mismatch" };
  if (Number(p.amount) !== Number(order.amount_paise) || p.currency !== "INR") return { ok: false, status: 400, error: "amount_mismatch" };
  if (p.status === "authorized") { /* account is not on automatic capture: capture it now */
    try { p = await capturePayment(paymentId, order.amount_paise); } catch (e) { p = await fetchPayment(paymentId); }
  }
  if (p.status !== "captured") return { ok: false, status: 409, error: "payment_not_captured", payment_status: String(p.status || "") };
  const until = await grantPremium(orderId, paymentId);
  return { ok: true, premium_until: until, plan: order.plan };
}

/* ---------- signatures ---------- */
const hmacHex = (secret, data) => crypto.createHmac("sha256", secret).update(data).digest("hex");
const checkoutSignatureOk = (orderId, paymentId, sig) => { const c = creds(); return !!c && core.safeEqual(hmacHex(c.keySecret, orderId + "|" + paymentId), String(sig || "").toLowerCase()); };
const webhookSignatureOk = (raw, sig) => { const s = webhookSecret(); return !!s && core.safeEqual(hmacHex(s, raw), String(sig || "").toLowerCase()); };

/* ---------- small helpers ---------- */
const isOrderId = (v) => typeof v === "string" && /^order_[A-Za-z0-9]{6,40}$/.test(v);
const isPaymentId = (v) => typeof v === "string" && /^pay_[A-Za-z0-9]{6,40}$/.test(v);
function readRaw(req) {
  return new Promise((resolve, reject) => {
    if (Buffer.isBuffer(req.body)) return resolve(req.body);
    if (typeof req.body === "string") return resolve(Buffer.from(req.body));
    if (req.body && typeof req.body === "object") return resolve(Buffer.from(JSON.stringify(req.body))); /* already parsed: best effort only */
    const chunks = []; let n = 0;
    req.on("data", (c) => { n += c.length; if (n > 1e6) { reject(new Error("too_large")); return; } chunks.push(c); });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}
function jsonBody(req) {
  let b = req.body;
  if (Buffer.isBuffer(b)) b = b.toString("utf8");
  if (typeof b === "string") { try { b = JSON.parse(b); } catch (e) { return null; } }
  return b && typeof b === "object" ? b : {};
}
/* per-person rate limit (best effort, per server instance) */
const hits = new Map();
function limited(uid, max, windowMs) {
  const now = Date.now(), h = (hits.get(uid) || []).filter((t) => now - t < windowMs);
  if (h.length >= max) return true;
  h.push(now); hits.set(uid, h); if (hits.size > 2000) hits.clear();
  return false;
}

module.exports = { settle, PLANS, creds, missingEnv, webhookSecret, createOrder, fetchPayment, capturePayment, insertOrder, findOrder, grantPremium, checkoutSignatureOk, webhookSignatureOk, isOrderId, isPaymentId, readRaw, jsonBody, limited };
