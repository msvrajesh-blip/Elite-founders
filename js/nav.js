/* nav.js - Android-style Back button.
   - Back from any page goes to Home.
   - Back on Home shows "Press back again to exit"; a second press inside ~2s leaves the app.
   - Back closes whatever is open on top (Eagle, Networks, sheets, photo preview) first - see update4.js.
   Top-level page switches now REPLACE the history entry instead of stacking new ones, so Home is always the bottom of the app. */
(function () {
  "use strict";
  /* a notification opened the app on #open~chat~<id> etc.: keep it for push.js (main.js rewrites the address on start) */
  try { if (/^#open~/.test(location.hash || "")) window.__efOpenLink = location.hash.slice(1); } catch (e) {}
  /* running inside the installed Android app (Trusted Web Activity)? remember it so the website-only bits can hide */
  try {
    if (/^android-app:\/\//.test(document.referrer || "")) localStorage.setItem("ef_twa", "1");
    if (localStorage.getItem("ef_twa") === "1" && window.matchMedia && matchMedia("(display-mode: standalone), (display-mode: fullscreen)").matches) document.documentElement.classList.add("ef-twa");
  } catch (e) {}
  var EXIT_MS = 2200, armed = false, timer = null, origShow = null;
  var TOKENS = /access_token=|refresh_token=|type=recovery|type=magiclink|error_description=/;
  function st() { return history.state || {}; }
  function curPage() { var a = document.querySelector(".page.active"); return a ? a.id : "home"; }
  function say(t) { try { toast(t); } catch (e) {} }
  function pushBase(page) { try { history.pushState({ efPage: page || "home", efBase: 1 }, "", "#" + (page || "home")); } catch (e) {} }
  function disarm(repush) { if (!armed) return; armed = false; clearTimeout(timer); if (repush) pushBase(curPage()); }

  /* one guard entry underneath the app, so the first Back can be caught instead of closing the app */
  var ready = false, tries = 0;
  function init() {
    if (ready) return;
    if (TOKENS.test(location.hash || "")) { if (++tries < 30) setTimeout(init, 700); return; }   /* never touch the URL while Supabase reads its login tokens */
    ready = true;
    var s = st(); if (s.efRoot || s.efBase) return;
    var page = s.efPage || curPage() || "home";
    try { history.replaceState({ efRoot: 1 }, "", location.href); } catch (e) {}
    pushBase(page);
  }
  /* this file loads BEFORE main.js so its popstate listener runs first; set-up waits until every script has run */

  /* page switches replace the current entry (Home stays the only base) */
  function wrapShowPage() {
    var o = window.showPage; if (typeof o !== "function" || o.__nav) return;
    origShow = o;
    window.showPage = function (id, push) {
      var r = o.call(this, id, false);
      if (push !== false && ready) {
        var s = st();
        if (s.efRoot) pushBase(id);
        else if (!s.efDepth) { try { history.replaceState({ efPage: id, efBase: 1 }, "", "#" + id); } catch (e) {} }
      }
      return r;
    };
    window.showPage.__nav = true;
  }
  function start() { init(); wrapShowPage(); }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
  window.addEventListener("load", wrapShowPage);

  window.addEventListener("popstate", function (e) {
    var s = e.state || {};
    if (!s.efRoot) return;                  /* not our guard entry: other handlers deal with it */
    e.stopImmediatePropagation();
    /* something is open that has no history entry of its own: close it and stay where we are */
    var ob = document.querySelector("#efOnboard [data-ob=skip]");
    if (ob) { ob.click(); pushBase(curPage()); return; }
    var dr = document.getElementById("drawer");
    if (dr && (dr.classList.contains("open") || dr.classList.contains("show"))) { try { closeMenu(); } catch (er) {} pushBase(curPage()); return; }
    /* Defensive TWA fallback if Back arrives before the overlay observer has registered Eagle. */
    var eagle = document.getElementById("eaglePage");
    if (eagle && eagle.classList.contains("show")) {
      var eagleBack = eagle.querySelector("#egBack");
      if (eagleBack) eagleBack.click(); else eagle.classList.remove("show");
      pushBase(curPage()); return;
    }
    var md = document.querySelector(".modal.show");
    if (md) { md.classList.remove("show"); pushBase(curPage()); return; }
    if (curPage() !== "home") {
      try { (origShow || window.showPage)("home", false); } catch (er) {}
      pushBase("home"); return;
    }
    /* on Home: first press warns, second press (no new entry pushed) lets Android close the app */
    armed = true;
    /* the very first time ever, ask for feedback instead of the toast; Skip/Send keeps them in the app, Back again leaves */
    try { if (window.efFeedbackOnExit && window.efFeedbackOnExit({ stay: function () { armed = false; clearTimeout(timer); pushBase("home"); } })) return; } catch (er) {}
    say("Press back again to exit");
    clearTimeout(timer);
    timer = setTimeout(function () { if (armed) { armed = false; pushBase("home"); } }, EXIT_MS);
  }, true);

  /* any tap during the warning window cancels it and restores the guard */
  document.addEventListener("click", function (e) { if (e.target && e.target.closest && e.target.closest("#efFeedback")) return; disarm(true); }, true);
})();
