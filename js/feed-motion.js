/* Feed motion (update 38)
   1) The bottom tab bar slides away while scrolling down and comes back while scrolling up.
   2) The top header is hidden on Explore (phones) - the class is set here, the rule lives in the CSS.
   3) Uploaded videos play by themselves (silent, like Instagram) while a post is on screen; tap the video for sound and the full player.
   4) A post with audio plays its sound by itself while it is on screen, and stops when it is scrolled away.
   Nothing here changes how posts are saved or drawn: it only watches the cards that are already on the page. */
(function () {
  "use strict";
  var root = document.documentElement;

  /* ---------- 1) tab bar: away on scroll down, back on scroll up ---------- */
  var away = false, lastY = Math.max(0, window.pageYOffset || 0), dir = 0, anchor = lastY, ticking = false;
  function setAway(v) {
    if (v === away) return;
    away = v;
    root.classList.toggle("ef-tabbar-away", v);
  }
  function step() {
    ticking = false;
    var y = Math.max(0, window.pageYOffset || 0);
    if (y < 56) { setAway(false); anchor = y; dir = 0; lastY = y; return; }
    if (y > lastY) {
      if (dir !== 1) { dir = 1; anchor = lastY; }
      if (y - anchor > 24) setAway(true);
    } else if (y < lastY) {
      if (dir !== -1) { dir = -1; anchor = lastY; }
      if (anchor - y > 14) setAway(false);
    }
    lastY = y;
  }
  window.addEventListener("scroll", function () {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(step);
  }, { passive: true });

  /* ---------- 2) Explore has no header ---------- */
  function syncPage() {
    var a = document.querySelector("main > .page.active");
    root.classList.toggle("ef-on-explore", !!a && a.id === "explore");
    setAway(false);          /* a new page always starts with the tab bar showing */
    lastY = Math.max(0, window.pageYOffset || 0); dir = 0; anchor = lastY;
  }
  function watchPages() {
    var pages = document.querySelectorAll("main > .page");
    if (!pages.length) return;
    var mo = new MutationObserver(syncPage);
    pages.forEach(function (p) { mo.observe(p, { attributes: true, attributeFilter: ["class"] }); });
    syncPage();
  }

  /* ---------- 3 + 4) posts that move or talk while they are on screen ---------- */
  if (!("IntersectionObserver" in window)) { if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", watchPages); else watchPages(); return; }

  var saveData = !!(navigator.connection && navigator.connection.saveData);
  var seen = typeof WeakSet === "function" ? new WeakSet() : { has: function () { return false; }, add: function () {} };
  var ratios = new Map();            /* box -> how much of it is on screen */
  var made = [];                     /* boxes that own a <video>, oldest first */
  var heard = new Set();             /* audio boxes that were the one playing */
  var queued = false;

  function visibleHit(box) {
    if (!box || !box.isConnected) return false;
    var r = box.getBoundingClientRect();
    var top = Math.max(0, r.top), bottom = Math.min(innerHeight, r.bottom), left = Math.max(0, r.left), right = Math.min(innerWidth, r.right);
    if (bottom - top < 8 || right - left < 8) return false;
    var hit = document.elementFromPoint((left + right) / 2, (top + bottom) / 2);
    return !!hit && (box.contains(hit) || !!hit.closest(".topbar,.ef-liquid-tabbar,.toast"));
  }
  function best(selector) {
    var pick = null, top = 0;
    ratios.forEach(function (ratio, box) {
      if (!box.isConnected) { ratios.delete(box); return; }
      if (!box.matches(selector) || ratio < 0.6 || !visibleHit(box)) return;
      if (ratio > top + 0.02 || (pick && Math.abs(ratio - top) <= 0.02 && box.getBoundingClientRect().top < pick.getBoundingClientRect().top)) { pick = box; top = ratio; }
    });
    return pick;
  }

  /* --- video --- */
  function directVideo(box) {
    var b = box.querySelector(".ef-vplay[data-vsrc]");
    if (!b || !window.efVideo || !window.efVideo.parse) return null;
    try { return window.efVideo.parse(b.getAttribute("data-vsrc")).kind === "direct" ? b : null; } catch (e) { return null; }
  }
  function dispose(box) {
    var v = box.__efv; if (!v) return;
    try { v.pause(); v.removeAttribute("src"); v.load(); } catch (e) {}
    v.remove(); box.__efv = null; box.classList.remove("ef-vid-on");
    made = made.filter(function (m) { return m !== box; });
  }
  function playBox(box) {
    var v = box.__efv;
    if (!v) {
      var btn = directVideo(box); if (!btn) return;
      v = document.createElement("video");
      v.className = "ef-feed-vid"; v.muted = true; v.defaultMuted = true; v.loop = true; v.playsInline = true;
      v.setAttribute("playsinline", ""); v.setAttribute("muted", ""); v.setAttribute("aria-hidden", "true"); v.tabIndex = -1;
      v.preload = "auto";
      var img = box.querySelector("img"); if (img && img.getAttribute("src")) v.poster = img.getAttribute("src");
      v.addEventListener("playing", function () { box.classList.add("ef-vid-on"); });
      v.addEventListener("pause", function () { box.classList.remove("ef-vid-on"); });
      v.src = btn.getAttribute("data-vsrc");
      box.insertBefore(v, btn);
      box.__efv = v; made.push(box);
      while (made.length > 3) { var old = made.shift(); if (old !== box) dispose(old); }   /* keep at most three decoders alive */
    }
    var p = v.play(); if (p && p.catch) p.catch(function () {});
  }
  function pauseBox(box) { if (box.__efv && !box.__efv.paused) box.__efv.pause(); }

  function evaluate() {
    queued = false;
    made = made.filter(function (b) { if (b.isConnected) return true; dispose(b); return false; });
    /* video */
    var vid = (document.hidden || saveData) ? null : best(".post-image.has-video");
    if (vid && !directVideo(vid)) vid = null;
    made.slice().forEach(function (b) { if (b !== vid) pauseBox(b); });
    if (vid) playBox(vid);
    /* audio */
    var aud = document.hidden ? null : best(".post-image.ef-has-aud");
    heard.forEach(function (b) {
      if (b !== aud && (!b.isConnected || !(ratios.get(b) >= 0.35))) {
        heard.delete(b);
        var bt = b.querySelector(".ef-aud"); if (bt && window.efPostMedia && window.efPostMedia.release) window.efPostMedia.release(bt);
      }
    });
    if (aud && window.efPostMedia && window.efPostMedia.auto) {
      var btn2 = aud.querySelector(".ef-aud");
      if (btn2) { heard.add(aud); window.efPostMedia.auto(btn2); }
    }
  }
  function soon() { if (queued) return; queued = true; requestAnimationFrame(evaluate); }

  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (e.isIntersecting) ratios.set(e.target, e.intersectionRatio); else ratios.delete(e.target);
    });
    soon();
  }, { threshold: [0, 0.2, 0.35, 0.5, 0.6, 0.75, 0.9, 1] });

  function scan() {
    document.querySelectorAll(".post-image.has-video, .post-image.ef-has-aud").forEach(function (box) {
      if (seen.has(box)) return;
      seen.add(box); io.observe(box);
    });
  }
  var scanQueued = false;
  new MutationObserver(function () {
    if (scanQueued) return;
    scanQueued = true;
    requestAnimationFrame(function () { scanQueued = false; scan(); });
  }).observe(document.body || root, { childList: true, subtree: true });

  /* tapping a video opens the full player: stop the silent preview first */
  document.addEventListener("click", function (e) {
    if (e.target && e.target.closest && e.target.closest(".ef-vplay")) made.forEach(pauseBox);
  }, true);
  document.addEventListener("visibilitychange", soon);
  window.addEventListener("scroll", soon, { passive: true });
  setInterval(function () { if (!document.hidden) soon(); }, 700);    /* notices when the player, a page or a sheet opens or closes on top */

  function start() { watchPages(); scan(); soon(); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
