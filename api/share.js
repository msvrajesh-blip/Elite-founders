/* link preview for other apps: Open Graph tags, then into the app */
const core = require("../lib/push-core");
const T = { post: "posts", launch: "launches", idea: "ideas", startup: "startups", tool: "tools" };
const esc = (s) => String(s || "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
module.exports = async (req, res) => {
  const t = String(req.query.t || ""), id = String(req.query.id || "");
  const ok = Object.prototype.hasOwnProperty.call(T, t) && /^[\w-]{1,64}$/.test(id);
  let x = {};
  if (ok) try { const rows = await core.sbGet(T[t] + "?select=*&limit=1&id=eq." + id); x = (rows && rows[0]) || {}; } catch (e) {}
  const to = ok ? "/#share~" + t + "~" + id : "/";
  const name = esc(String(x.title || x.name || x.caption || "EliteFounders").slice(0, 90));
  const text = esc(String(x.description || x.caption || "See it on EliteFounders").slice(0, 200));
  const img = x.image_url || x.cover_url || x.logo_url || "";
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "public, max-age=300");
  res.status(200).send(`<!doctype html><meta charset="utf-8"><title>${name}</title><meta property="og:title" content="${name}"><meta property="og:description" content="${text}">` +
    (/^https:/.test(img) ? `<meta property="og:image" content="${esc(img)}"><meta name="twitter:card" content="summary_large_image">` : "") +
    `<meta http-equiv="refresh" content="0;url=${to}"><a href="${to}">Open in EliteFounders</a>`);
};
