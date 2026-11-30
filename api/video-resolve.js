/* GET /api/video-resolve?url=<video link>          (signed-in members only)
     -> { ok, provider, video?, poster?, dur?, reason? }
        Instagram : tries to find the real video file + cover image of a PUBLIC reel/post, so the app can play it in its own player.
        YouTube / Vimeo / Dailymotion / TikTok : the cover image (and length where the site tells it).
   GET /api/video-resolve?img=<https image link>    (signed-in members only)
     -> the image bytes, only from the known video/cover hosts below. The browser uses this to turn a cover into a normal photo
        for the post (same-origin, so no CORS problem).
   Nothing is stored here. Instagram file links expire, so they are looked up each time a reel is played (the app keeps them ~25 min).
   Instagram has no public API for the video file: this reads the public embed page, which Instagram may change or block from
   server addresses at any time. When that happens it answers { ok:false, reason } and the app falls back to Instagram's own player. */
"use strict";
const core = require("../lib/push-core");

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36";
const IMG_HOSTS = [
  /(^|\.)cdninstagram\.com$/, /(^|\.)fbcdn\.net$/, /^i\.ytimg\.com$/, /^img\.youtube\.com$/, /(^|\.)vimeocdn\.com$/,
  /(^|\.)dmcdn\.net$/, /(^|\.)tiktokcdn(-[a-z]+)?\.com$/, /(^|\.)tiktokcdn\.com$/, /(^|\.)muscdn\.com$/
];
const MEDIA_HOSTS = [/(^|\.)cdninstagram\.com$/, /(^|\.)fbcdn\.net$/];
const MAX_IMG = 3 * 1024 * 1024;

function hostOk(u, list) {
  try { const x = new URL(u); return x.protocol === "https:" && list.some((re) => re.test(x.hostname.toLowerCase())); } catch (e) { return false; }
}
async function fetchT(url, opts, ms) {
  const ctrl = new AbortController(); const timer = setTimeout(() => ctrl.abort(), ms || 6000);
  try { return await fetch(url, Object.assign({ redirect: "follow", signal: ctrl.signal }, opts || {})); }
  finally { clearTimeout(timer); }
}

/* ---- the same text can be JSON inside JSON inside HTML: flatten the escapes so one pattern finds it ---- */
function norm(html) {
  return String(html || "")
    .replace(/\\+u0026/gi, "&").replace(/\\+u002f/gi, "/").replace(/\\+u003d/gi, "=")
    .replace(/\\+\//g, "/").replace(/\\+"/g, '"')
    .replace(/&amp;/g, "&").replace(/&quot;/g, '"');
}
function pick(s, res) {
  for (const re of res) { const m = s.match(re); if (m && m[1]) return m[1]; }
  return "";
}
function extractInstagram(html) {
  const s = norm(html);
  const video = pick(s, [
    /"video_url"\s*:\s*"(https:[^"]+)"/,
    /<meta[^>]+property="og:video(?::secure_url|:url)?"[^>]+content="(https:[^"]+)"/i,
    /<meta[^>]+content="(https:[^"]+)"[^>]+property="og:video(?::secure_url|:url)?"/i,
    /<video[^>]*\ssrc="(https:[^"]+)"/i,
    /"video_versions"\s*:\s*\[\s*\{[^}]*?"url"\s*:\s*"(https:[^"]+)"/,
    /"playable_url(?:_quality_hd)?"\s*:\s*"(https:[^"]+)"/
  ]);
  const poster = pick(s, [
    /"display_url"\s*:\s*"(https:[^"]+)"/,
    /"thumbnail_src"\s*:\s*"(https:[^"]+)"/,
    /<img[^>]+class="EmbeddedMediaImage"[^>]+src="(https:[^"]+)"/i,
    /<meta[^>]+property="og:image"[^>]+content="(https:[^"]+)"/i,
    /<meta[^>]+content="(https:[^"]+)"[^>]+property="og:image"/i
  ]);
  const d = pick(s, [/"video_duration"\s*:\s*([\d.]+)/]);
  const dur = d ? Math.round(parseFloat(d)) : 0;
  return {
    video: hostOk(video, MEDIA_HOSTS) ? video : "",
    poster: hostOk(poster, IMG_HOSTS) ? poster : "",
    dur: dur > 0 && dur < 36000 ? dur : 0,
    loginWall: /accounts\/login|"require_login"\s*:\s*true|Log in to Instagram|Log into Instagram/i.test(s)
  };
}

async function instagram(kind, code) {
  const pages = [
    "https://www.instagram.com/" + kind + "/" + code + "/embed/captioned/",
    "https://www.instagram.com/" + kind + "/" + code + "/embed/"
  ];
  let reason = "no-video-found", poster = "", dur = 0;
  for (const p of pages) {
    let r;
    try { r = await fetchT(p, { headers: { "User-Agent": UA, "Accept": "text/html,application/xhtml+xml", "Accept-Language": "en-US,en;q=0.9" } }, 7000); }
    catch (e) { reason = "network"; continue; }
    if (r.status === 404) return { ok: false, provider: "instagram", reason: "not-found" };
    if (r.status === 429 || r.status === 403) { reason = "blocked"; continue; }
    if (!r.ok) { reason = "http-" + r.status; continue; }
    const html = await r.text();
    const x = extractInstagram(html);
    if (x.poster && !poster) poster = x.poster;
    if (x.dur && !dur) dur = x.dur;
    if (x.video) return { ok: true, provider: "instagram", video: x.video, poster: poster || x.poster, dur: dur || x.dur };
    reason = x.loginWall ? "login-wall" : "no-video-found";
  }
  return { ok: false, provider: "instagram", reason, poster };
}

async function jget(url, ms) {
  const r = await fetchT(url, { headers: { "User-Agent": UA, Accept: "application/json" } }, ms || 5000);
  if (!r.ok) throw new Error("http " + r.status);
  return r.json();
}
async function resolve(raw) {
  let u;
  try { u = new URL(raw); } catch (e) { return { ok: false, reason: "bad-link" }; }
  if (u.protocol !== "https:" && u.protocol !== "http:") return { ok: false, reason: "bad-link" };
  const host = u.hostname.toLowerCase().replace(/^www\./, ""), path = u.pathname;
  const is = (d) => host === d || host.endsWith("." + d);
  let m;
  try {
    if (is("instagram.com") || host === "instagr.am") {
      m = path.match(/(?:^|\/)(p|reels?|tv)\/([A-Za-z0-9_-]{5,})/i);
      if (!m || /^\/share\//i.test(path)) return { ok: false, provider: "instagram", reason: "bad-link" };
      const k = m[1].toLowerCase();
      return await instagram(k === "p" ? "p" : k === "tv" ? "tv" : "reel", m[2]);
    }
    if (is("youtube.com") || is("youtube-nocookie.com") || host === "youtu.be") {
      let id = "";
      if (host === "youtu.be") id = path.slice(1).split("/")[0];
      else if (path === "/watch") id = u.searchParams.get("v") || "";
      else if ((m = path.match(/^\/(?:embed|shorts|live|v)\/([\w-]{11})(?:[/?]|$)/))) id = m[1];
      if (!/^[\w-]{11}$/.test(id)) return { ok: false, provider: "youtube", reason: "bad-link" };
      let poster = "https://i.ytimg.com/vi/" + id + "/maxresdefault.jpg";
      try { const h = await fetchT(poster, { method: "HEAD", headers: { "User-Agent": UA } }, 3000); if (!h.ok) poster = "https://i.ytimg.com/vi/" + id + "/hqdefault.jpg"; }
      catch (e) { poster = "https://i.ytimg.com/vi/" + id + "/hqdefault.jpg"; }
      return { ok: true, provider: "youtube", poster };
    }
    if (is("vimeo.com")) {
      const j = await jget("https://vimeo.com/api/oembed.json?url=" + encodeURIComponent(u.href));
      return { ok: !!j.thumbnail_url, provider: "vimeo", poster: hostOk(j.thumbnail_url, IMG_HOSTS) ? j.thumbnail_url : "", dur: Math.round(+j.duration || 0) };
    }
    if (is("dailymotion.com") || host === "dai.ly") {
      const id = host === "dai.ly" ? path.slice(1).split("/")[0] : ((path.match(/\/video\/([a-z0-9]+)/i) || [])[1] || "");
      if (!/^[a-z0-9]{4,}$/i.test(id)) return { ok: false, provider: "dailymotion", reason: "bad-link" };
      const j = await jget("https://api.dailymotion.com/video/" + id + "?fields=thumbnail_720_url,duration");
      return { ok: !!j.thumbnail_720_url, provider: "dailymotion", poster: hostOk(j.thumbnail_720_url, IMG_HOSTS) ? j.thumbnail_720_url : "", dur: Math.round(+j.duration || 0) };
    }
    if (is("tiktok.com")) {
      const j = await jget("https://www.tiktok.com/oembed?url=" + encodeURIComponent(u.href));
      return { ok: !!j.thumbnail_url, provider: "tiktok", poster: hostOk(j.thumbnail_url, IMG_HOSTS) ? j.thumbnail_url : "" };
    }
  } catch (e) { return { ok: false, reason: "lookup-failed" }; }
  return { ok: false, reason: "no-poster" };
}

/* light per-person limit (best effort: each server instance counts for itself) */
const hits = new Map();
function limited(id) {
  const now = Date.now(), arr = (hits.get(id) || []).filter((t) => now - t < 60000);
  arr.push(now); hits.set(id, arr);
  if (hits.size > 2000) hits.clear();
  return arr.length > 40;
}

async function handler(req, res) {
  if (req.method !== "GET") { res.setHeader("Cache-Control", "no-store"); return res.status(405).json({ error: "Method not allowed" }); }
  const auth = await core.verifyUser(req.headers.authorization);
  if (!auth.user) { res.setHeader("Cache-Control", "no-store"); return res.status(auth.status || 401).json({ error: auth.error || "unauthorized" }); }
  if (limited(auth.user.id)) { res.setHeader("Cache-Control", "no-store"); return res.status(429).json({ error: "slow_down" }); }
  const q = req.query || {};

  if (q.img) {
    const src = String(q.img);
    if (!hostOk(src, IMG_HOSTS)) return res.status(400).json({ error: "host_not_allowed" });
    try {
      const r = await fetchT(src, { headers: { "User-Agent": UA, Accept: "image/*" } }, 7000);
      const ct = String(r.headers.get("content-type") || "").toLowerCase();
      if (!r.ok || !/^image\/(jpeg|png|webp)/.test(ct)) return res.status(502).json({ error: "not_an_image" });
      const buf = Buffer.from(await r.arrayBuffer());
      if (buf.length > MAX_IMG || buf.length < 200) return res.status(502).json({ error: "bad_size" });
      res.setHeader("Content-Type", ct.split(";")[0]);
      res.setHeader("Cache-Control", "private, max-age=3600");
      return res.status(200).end(buf);
    } catch (e) { return res.status(502).json({ error: "fetch_failed" }); }
  }

  res.setHeader("Cache-Control", "no-store");
  const url = String(q.url || "");
  if (!url || url.length > 2048) return res.status(400).json({ ok: false, reason: "bad-link" });
  return res.status(200).json(await resolve(url));
}

module.exports = handler;
module.exports.extractInstagram = extractInstagram;
module.exports.resolve = resolve;
