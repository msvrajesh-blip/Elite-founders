/* push-core.js - Web Push (RFC 8030 / 8291 / 8292) with zero dependencies, plus tiny Supabase REST helpers.
   Used by api/push-hook.js, api/push-test.js and api/push-config.js.
   SECRETS live only in Vercel environment variables:
     VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT, PUSH_WEBHOOK_SECRET,
     SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY  (the service-role key never leaves the server). */
"use strict";
const crypto = require("crypto");

const b64u = {
  enc: (buf) => Buffer.from(buf).toString("base64url"),
  dec: (s) => Buffer.from(String(s), "base64url")
};

function hkdf(salt, ikm, info, len) {
  return Buffer.from(crypto.hkdfSync("sha256", ikm, salt, info, len));
}

/* ---- RFC 8291 message encryption (aes128gcm) ----
   opts (tests only): { asPrivate: base64url 32 bytes, salt: base64url 16 bytes } */
function encryptPayload(payload, p256dh, authSecret, opts) {
  const ua = b64u.dec(p256dh);                 /* browser public key, 65 bytes (uncompressed P-256 point) */
  const auth = b64u.dec(authSecret);           /* 16 random bytes shared at subscribe time */
  if (ua.length !== 65 || ua[0] !== 4) throw new Error("bad p256dh");
  if (auth.length < 16) throw new Error("bad auth secret");
  const ecdh = crypto.createECDH("prime256v1");
  if (opts && opts.asPrivate) ecdh.setPrivateKey(b64u.dec(opts.asPrivate)); else ecdh.generateKeys();
  const asPublic = ecdh.getPublicKey();        /* 65 bytes */
  const secret = ecdh.computeSecret(ua);
  const keyInfo = Buffer.concat([Buffer.from("WebPush: info\0", "utf8"), ua, asPublic]);
  const ikm = hkdf(auth, secret, keyInfo, 32);
  const salt = opts && opts.salt ? b64u.dec(opts.salt) : crypto.randomBytes(16);
  const cek = hkdf(salt, ikm, Buffer.from("Content-Encoding: aes128gcm\0", "utf8"), 16);
  const nonce = hkdf(salt, ikm, Buffer.from("Content-Encoding: nonce\0", "utf8"), 12);
  const body = Buffer.isBuffer(payload) ? payload : Buffer.from(String(payload), "utf8");
  if (body.length > 3800) throw new Error("payload too large");
  const plaintext = Buffer.concat([body, Buffer.from([0x02])]);       /* 0x02 = last record, no padding */
  const cipher = crypto.createCipheriv("aes-128-gcm", cek, nonce);
  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final(), cipher.getAuthTag()]);
  const rs = Buffer.alloc(4); rs.writeUInt32BE(4096, 0);
  return Buffer.concat([salt, rs, Buffer.from([asPublic.length]), asPublic, encrypted]);
}

/* the browser's side of the same maths - used by the self-test only */
function decryptPayload(bodyBuf, uaPrivateB64u, uaPublicB64u, authSecret) {
  const salt = bodyBuf.subarray(0, 16);
  const idlen = bodyBuf[20];
  const asPublic = bodyBuf.subarray(21, 21 + idlen);
  const cipherText = bodyBuf.subarray(21 + idlen);
  const ecdh = crypto.createECDH("prime256v1"); ecdh.setPrivateKey(b64u.dec(uaPrivateB64u));
  const secret = ecdh.computeSecret(asPublic);
  const ua = b64u.dec(uaPublicB64u);
  const keyInfo = Buffer.concat([Buffer.from("WebPush: info\0", "utf8"), ua, asPublic]);
  const ikm = hkdf(b64u.dec(authSecret), secret, keyInfo, 32);
  const cek = hkdf(salt, ikm, Buffer.from("Content-Encoding: aes128gcm\0", "utf8"), 16);
  const nonce = hkdf(salt, ikm, Buffer.from("Content-Encoding: nonce\0", "utf8"), 12);
  const d = crypto.createDecipheriv("aes-128-gcm", cek, nonce);
  d.setAuthTag(cipherText.subarray(cipherText.length - 16));
  const plain = Buffer.concat([d.update(cipherText.subarray(0, cipherText.length - 16)), d.final()]);
  let end = plain.length; while (end > 0 && plain[end - 1] === 0) end--;     /* strip padding, then the 0x02 delimiter */
  return plain.subarray(0, end - 1);
}

/* ---- RFC 8292 VAPID ---- */
function vapidJwt(audience, subject, privB64u, pubB64u, ttlSeconds) {
  const pub = b64u.dec(pubB64u);
  if (pub.length !== 65) throw new Error("bad VAPID public key");
  const key = crypto.createPrivateKey({ key: { kty: "EC", crv: "P-256", d: privB64u, x: b64u.enc(pub.subarray(1, 33)), y: b64u.enc(pub.subarray(33, 65)) }, format: "jwk" });
  const head = b64u.enc(JSON.stringify({ typ: "JWT", alg: "ES256" }));
  const claims = b64u.enc(JSON.stringify({ aud: audience, exp: Math.floor(Date.now() / 1000) + (ttlSeconds || 12 * 3600), sub: subject }));
  const sig = crypto.sign("sha256", Buffer.from(head + "." + claims), { key, dsaEncoding: "ieee-p1363" });
  return head + "." + claims + "." + b64u.enc(sig);
}

/* values pasted into Vercel often carry quotes, spaces or a line break - remove them */
function env(name) { return String(process.env[name] || "").replace(/[\r\n]/g, "").trim().replace(/^["']+|["']+$/g, "").trim(); }
function supabaseUrl() { const v = env("SUPABASE_URL"); if (!v) return ""; try { return new URL(v).origin; } catch (e) { return v.replace(/\/+$/, ""); } }
/* names (never values) of settings that are missing or look wrong - shown to the signed-in person so it is easy to fix */
function missingEnv() {
  const out = [], pub = env("VAPID_PUBLIC_KEY"), priv = env("VAPID_PRIVATE_KEY");
  if (!pub) out.push("VAPID_PUBLIC_KEY"); else if (b64u.dec(pub).length !== 65) out.push("VAPID_PUBLIC_KEY (wrong format)");
  if (!priv) out.push("VAPID_PRIVATE_KEY"); else if (b64u.dec(priv).length !== 32) out.push("VAPID_PRIVATE_KEY (wrong format)");
  if (!supabaseUrl()) out.push("SUPABASE_URL");
  if (!env("SUPABASE_SERVICE_ROLE_KEY")) out.push("SUPABASE_SERVICE_ROLE_KEY");
  return out;
}

function getVapid() {
  const pub = env("VAPID_PUBLIC_KEY"), priv = env("VAPID_PRIVATE_KEY");
  if (!pub || !priv) return null;
  let subject = env("VAPID_SUBJECT") || "mailto:support@elitefounders.online";
  if (!/^(mailto:|https:)/i.test(subject)) subject = "mailto:" + subject;      /* people often forget the "mailto:" */
  return { pub, priv, subject };
}

/* send one push. Returns { ok, status, gone } - gone = subscription is dead and should be deleted */
async function sendPush(sub, payloadObj, opts) {
  const v = getVapid(); if (!v) return { ok: false, status: 0, error: "vapid_not_configured" };
  opts = opts || {};
  let url; try { url = new URL(sub.endpoint); } catch (e) { return { ok: false, status: 0, gone: true, error: "bad_endpoint" }; }
  if (url.protocol !== "https:") return { ok: false, status: 0, gone: true, error: "bad_endpoint" };
  let body;
  try { body = encryptPayload(JSON.stringify(payloadObj), sub.p256dh, sub.auth); }
  catch (e) { return { ok: false, status: 0, gone: true, error: String(e.message || e) }; }
  let jwt;
  try { jwt = vapidJwt(url.origin, v.subject, v.priv, v.pub); }
  catch (e) { return { ok: false, status: 0, error: "vapid_key_invalid" }; }
  const headers = {
    "Authorization": "vapid t=" + jwt + ", k=" + v.pub,
    "Content-Encoding": "aes128gcm",
    "Content-Type": "application/octet-stream",
    "TTL": String(opts.ttl != null ? opts.ttl : 86400),
    "Urgency": opts.urgency || "normal"
  };
  if (opts.topic) headers["Topic"] = String(opts.topic).replace(/[^A-Za-z0-9_-]/g, "").slice(0, 32) || undefined;
  if (!headers["Topic"]) delete headers["Topic"];
  const ctrl = new AbortController(); const timer = setTimeout(() => ctrl.abort(), opts.timeoutMs || 8000);
  try {
    const res = await fetch(sub.endpoint, { method: "POST", headers, body, signal: ctrl.signal });
    clearTimeout(timer);
    return { ok: res.status >= 200 && res.status < 300, status: res.status, gone: res.status === 404 || res.status === 410 };
  } catch (e) { clearTimeout(timer); return { ok: false, status: 0, error: e && e.name === "AbortError" ? "timeout" : "network" }; }
}

/* ---- Supabase REST with the SERVICE ROLE key (server only) ---- */
/* Supabase now has two kinds of server keys: the new "sb_secret_..." key (not a JWT, sent in "apikey" only)
   and the legacy "service_role" key ("eyJ...", sent in both headers). Both work here. */
function sbHeaders(key, extra) {
  const h = Object.assign({ apikey: key }, extra || {});
  if (/^eyJ/.test(key)) h.Authorization = "Bearer " + key;
  return h;
}
function sbEnv() {
  const url = supabaseUrl(), key = env("SUPABASE_SERVICE_ROLE_KEY");
  return url && key ? { url, key } : null;
}
async function sbGet(pathAndQuery) {
  const e = sbEnv(); if (!e) throw new Error("supabase_not_configured");
  const res = await fetch(e.url + "/rest/v1/" + pathAndQuery, { headers: sbHeaders(e.key, { Accept: "application/json" }) });
  if (!res.ok) {
    let code = ""; try { const b = await res.json(); code = String((b && (b.code || b.error)) || "").replace(/[^A-Za-z0-9_.-]/g, "").slice(0, 24); } catch (x) {}
    throw new Error("supabase_" + res.status + (code ? "_" + code : ""));
  }
  return res.json();
}
async function sbDeleteSubscriptions(ids) {
  const e = sbEnv(); if (!e || !ids.length) return;
  try { await fetch(e.url + "/rest/v1/push_subscriptions?id=in.(" + ids.map(encodeURIComponent).join(",") + ")", { method: "DELETE", headers: sbHeaders(e.key) }); } catch (x) {}
}
const inList = (arr) => "in.(" + arr.map(encodeURIComponent).join(",") + ")";

/* subscriptions of the given users that allow this kind of alert ("messages" | "networks" | "activity") */
async function subscriptionsFor(userIds, kind) {
  if (!userIds.length) return [];
  const col = { messages: "pref_messages", networks: "pref_networks", activity: "pref_activity" }[kind] || "pref_activity";
  const out = [];
  for (let i = 0; i < userIds.length; i += 100) {
    const chunk = userIds.slice(i, i + 100);
    /* a preference that was never touched is NULL - that means "on" (the app treats it the same way), so only an explicit false is excluded.
       If the preference columns do not exist yet (older SQL), fall back to "send to every registered phone" instead of sending nothing. */
    let rows;
    try { rows = await sbGet("push_subscriptions?select=id,user_id,endpoint,p256dh,auth&or=(" + col + ".is.null," + col + ".eq.true)&user_id=" + inList(chunk)); }
    catch (e) {
      if (!/^supabase_400/.test(String((e && e.message) || ""))) throw e;
      console.error("push-core: preference column missing, sending without preference filter");
      rows = await sbGet("push_subscriptions?select=id,user_id,endpoint,p256dh,auth&user_id=" + inList(chunk));
    }
    out.push.apply(out, rows);
  }
  return out;
}

/* send a payload to many subscriptions, delete the dead ones, never throw */
async function deliver(subs, payload, opts) {
  const dead = []; let sent = 0, failed = 0; const why = [];
  const queue = subs.slice();
  async function worker() {
    while (queue.length) {
      const s = queue.shift();
      const r = await sendPush(s, payload, opts);
      if (r.ok) sent++; else { failed++; if (r.gone) dead.push(s.id); const w = r.status ? String(r.status) : (r.error || "error"); if (why.indexOf(w) < 0 && why.length < 5) why.push(w); }
    }
  }
  await Promise.all(Array.from({ length: Math.min(8, Math.max(1, subs.length)) }, worker));
  if (dead.length) await sbDeleteSubscriptions(dead);
  return { sent, failed, removed: dead.length, why };
}

/* Checks the signed-in person's session token with Supabase Auth.
   Uses the PUBLISHABLE key as "apikey" - exactly like api/eagle.js, which is known to work - so it does not depend on
   which kind of server key is stored in SUPABASE_SERVICE_ROLE_KEY. Returns { user } or { error, status }. */
const PUBLISHABLE_FALLBACK = "sb_publishable_RqGwY3QOP-y36XRgx-cKGw_7zvxbf2D";   /* public key, already shipped in js/auth.js */
async function verifyUser(authHeader) {
  const url = supabaseUrl(); const m = String(authHeader || "").match(/^Bearer\s+(.+)$/i);
  if (!url) return { error: "not_configured", status: 503 };
  if (!m || m[1].length < 20) return { error: "no_token", status: 401 };
  try {
    const res = await fetch(url + "/auth/v1/user", { headers: { apikey: env("SUPABASE_ANON_KEY") || PUBLISHABLE_FALLBACK, Authorization: "Bearer " + m[1].trim() } });
    if (res.status === 401 || res.status === 403) return { error: "invalid_token", status: 401 };
    if (!res.ok) return { error: "auth_unreachable", status: 503 };
    const u = await res.json();
    return u && u.id ? { user: u } : { error: "invalid_token", status: 401 };
  } catch (x) { return { error: "auth_unreachable", status: 503 }; }
}
async function verifyUserToken(authHeader) { const r = await verifyUser(authHeader); return r.user || null; }

/* the same message can reach the server twice (app call + database webhook). Remember it briefly so the phone is alerted once.
   Best effort only: the service worker also ignores a message it already shows. */
const recent = new Map();
function wasSent(key) { const t = recent.get(key); return !!t && Date.now() - t < 120000; }
function markSent(key) {
  const now = Date.now();
  if (recent.size > 3000) { recent.forEach((t, k) => { if (now - t > 120000) recent.delete(k); }); if (recent.size > 3000) recent.clear(); }
  recent.set(key, now);
}

function safeEqual(a, b) {
  const x = Buffer.from(String(a || "")), y = Buffer.from(String(b || ""));
  return x.length === y.length && x.length > 0 && crypto.timingSafeEqual(x, y);
}

/* safe description of the server key + project address (never returns the secret itself) */
function keyDiag() {
  const key = env("SUPABASE_SERVICE_ROLE_KEY"), url = supabaseUrl();
  let urlRef = ""; try { urlRef = new URL(url).hostname.split(".")[0]; } catch (e) {}
  const d = { len: key.length, urlRef, kind: "unknown", role: "", keyRef: "" };
  if (/^sb_secret_/.test(key)) d.kind = "secret";
  else if (/^sb_publishable_/.test(key)) d.kind = "publishable";
  else if (/^eyJ/.test(key)) {
    d.kind = "jwt";
    try { const p = JSON.parse(Buffer.from(key.split(".")[1] || "", "base64url").toString("utf8")); d.role = String(p.role || ""); d.keyRef = String(p.ref || ""); } catch (e) {}
  } else if (/^sbp_/.test(key)) d.kind = "personal-access-token";
  return d;
}

module.exports = { keyDiag, env, missingEnv, b64u, encryptPayload, decryptPayload, vapidJwt, getVapid, sendPush, sbGet, sbEnv, subscriptionsFor, deliver, verifyUser, verifyUserToken, safeEqual, inList, wasSent, markSent };
