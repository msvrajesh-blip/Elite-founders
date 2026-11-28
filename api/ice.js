/* GET /api/ice  (signed-in members only) -> { iceServers: [...], turn: true|false }
   Gives the call screen the servers a phone needs to find the other phone.
   - STUN is always included (free, Google).
   - TURN is added when you configure one of these in Vercel > Settings > Environment Variables (any ONE option):
       Option A  Cloudflare Realtime TURN :  CF_TURN_KEY_ID  +  CF_TURN_API_TOKEN          (short-lived passwords are made here, per call)
       Option B  any TURN provider        :  TURN_URLS (comma separated, e.g. turn:host:3478,turns:host:5349?transport=tcp)  +  TURN_USERNAME  +  TURN_CREDENTIAL
   TURN only RELAYS the (encrypted) voice when two phones cannot reach each other directly. Nothing is recorded or stored by it.
   Without TURN most calls still connect; calls between two different mobile networks sometimes cannot. */
const core = require("../lib/push-core");

const STUN = [{ urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302", "stun:stun.cloudflare.com:3478"] }];

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "GET") return res.status(405).json({ error: "Method not allowed" });
  const auth = await core.verifyUser(req.headers.authorization);
  if (!auth.user) return res.status(auth.status || 401).json({ error: auth.error || "unauthorized" });

  const servers = STUN.slice();
  let turn = false;
  try {
    const keyId = core.env("CF_TURN_KEY_ID"), token = core.env("CF_TURN_API_TOKEN");
    const urls = core.env("TURN_URLS"), user = core.env("TURN_USERNAME"), cred = core.env("TURN_CREDENTIAL");
    if (keyId && token) {
      const ctrl = new AbortController(); const timer = setTimeout(() => ctrl.abort(), 4000);
      try {
        const r = await fetch("https://rtc.live.cloudflare.com/v1/turn/keys/" + encodeURIComponent(keyId) + "/credentials/generate-ice-servers", {
          method: "POST", headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" }, body: JSON.stringify({ ttl: 7200 }), signal: ctrl.signal
        });
        if (r.ok) {
          const j = await r.json();
          const list = Array.isArray(j && j.iceServers) ? j.iceServers : j && j.iceServers ? [j.iceServers] : [];
          list.forEach((s) => { if (s && s.urls && s.username && s.credential) { servers.push({ urls: s.urls, username: s.username, credential: s.credential }); turn = true; } });
        } else console.error("ice: cloudflare turn http " + r.status);
      } finally { clearTimeout(timer); }
    }
    if (!turn && urls && user && cred) {
      const list = urls.split(",").map((s) => s.trim()).filter((s) => /^turns?:/i.test(s));
      if (list.length) { servers.push({ urls: list, username: user, credential: cred }); turn = true; }
    }
  } catch (e) { console.error("ice error:", e && e.message); }
  return res.status(200).json({ iceServers: servers, turn });
};
