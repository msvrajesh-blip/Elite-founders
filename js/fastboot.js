/* fastboot.js - the app already knows who you are the moment it opens.
   The sign-in session is saved on the phone. Before, the app drew the LOGGED-OUT screen first and only switched to your account
   after the server had answered. Now the saved sign-in is read straight away (no network), so the very first screen is already yours,
   and the last-seen name, photo and counts are shown while the fresh data loads.
   If the saved session turns out to be expired, the normal sign-in check still runs and moves you to the logged-out screen. */
(function () {
  "use strict";
  var u = null;
  try {
    var key = null;
    for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i) || ""; if (/^sb-.*-auth-token$/.test(k)) { key = k; break; } }
    if (!key) return;
    var j = JSON.parse(localStorage.getItem(key) || "null");
    var s = j && (j.currentSession || j);
    u = s && s.user;
    if (!u || !u.id || !(s.refresh_token || (j && j.refresh_token))) return;
    window.__efKnownUser = { id: u.id, email: u.email || "", user_metadata: u.user_metadata || {}, app_metadata: u.app_metadata || {}, aud: u.aud || "authenticated" };
    document.documentElement.classList.add("ef-known-in");
  } catch (e) { return; }

  /* last-seen copy of your own profile (written by loadCurrentProfile) - shown only for the same account */
  try {
    var c = JSON.parse(localStorage.getItem("ef_me_v1") || "null");
    if (!c || c.uid !== u.id || !c.p) return;
    var p = c.p, $ = function (id) { return document.getElementById(id); };
    var set = function (id, t) { var el = $(id); if (el && t != null) el.textContent = t; };
    set("profileName", p.name || ""); 
    set("profileHandle", "@" + String(p.name || "founder").toLowerCase().replace(/[^a-z0-9]+/g, ""));
    set("profileTagline", p.tagline || "");
    if (p.bio) set("profileHeadline", p.bio);
    set("statProjects", p.projects != null ? p.projects : 0);
    set("statFollowers", p.followers != null ? p.followers : 0);
    set("statFollowing", p.following != null ? p.following : 0);
    set("statLikes", p.likes != null ? p.likes : 0);
    var ph = $("profilePhoto");
    if (ph && /^https:\/\//i.test(p.avatar_url || "")) { var im = document.createElement("img"); im.alt = ""; im.src = p.avatar_url; ph.textContent = ""; ph.appendChild(im); }
  } catch (e) {}
})();
