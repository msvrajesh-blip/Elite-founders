/* boot.js - start-up skeleton controller.
   The skeleton (#efBoot) is painted by CSS before any script runs (see index.html). This file only decides when to remove it:
   once the Home data has loaded (and, for signed-in people, the Messages strip had a moment to appear), so the real
   screen appears in one go with no empty sections and no layout jumps. Slow network / errors get a clear message. */
(function () {
  "use strict";
  var el = document.getElementById("efBoot"), root = document.documentElement;
  if (!el || !root.classList.contains("ef-boot")) { if (el) el.remove(); return; }
  var t0 = Date.now(), done = false, loadedAt = 0, signedIn = root.classList.contains("ef-boot-in");
  var msg = el.querySelector(".efb-msg");
  function realReady() { var hp = document.getElementById("homePosts"); return !!(hp && hp.dataset.hasLoaded === "true"); }
  function stripReady() { return !!document.querySelector(".ef4-dm-rail"); }
  function finish() {
    if (done) return; done = true; clearInterval(iv); clearTimeout(slow); clearTimeout(hard);
    var wait = Math.max(0, 260 - (Date.now() - t0));                 /* never flash: keep it on screen for at least a moment */
    setTimeout(function () {
      el.classList.add("out");
      setTimeout(function () { root.classList.remove("ef-boot", "ef-boot-in"); el.remove(); }, 240);
    }, wait);
  }
  function showMessage(title, sub) {
    if (done || !msg) return; msg.hidden = false;
    msg.querySelector(".efb-msg-t").textContent = title; msg.querySelector(".efb-msg-s").textContent = sub;
  }
  function dailyReady() { return !!document.getElementById("ef2DailyTask"); }   /* the "daily builder task" card pops in a moment after the data */
  var iv = setInterval(function () {
    if (!realReady()) return;
    if (!loadedAt) loadedAt = Date.now();
    var grace = Date.now() - loadedAt > 1200;                        /* some people simply have no messages yet - do not wait for ever */
    if (!signedIn || ((stripReady() || grace) && (dailyReady() || grace))) finish();
  }, 100);
  /* slow connection: say so and offer a way out, but keep waiting */
  var slow = setTimeout(function () { showMessage("Still loading...", "This is taking longer than usual. Check your connection."); }, 7000);
  /* the data library never came up (offline / blocked): don't leave people staring at placeholders */
  setTimeout(function () {
    if (done || realReady()) return;
    var noLib = typeof efSupabase === "undefined" || !efSupabase;
    if (noLib || navigator.onLine === false) showMessage("You appear to be offline", "Your saved content will show once you are back online.");
  }, 1800);
  var hard = setTimeout(finish, 15000);                                /* last resort: always reveal the real screen */
  el.addEventListener("click", function (e) {
    var b = e.target.closest("[data-efb]"); if (!b) return;
    if (b.getAttribute("data-efb") === "retry") { try { location.reload(); } catch (er) {} } else finish();
  });
  window.addEventListener("online", function () { if (!done && msg && !msg.hidden) { msg.hidden = true; try { if (typeof loadCommunityData === "function") loadCommunityData(); } catch (e) {} } });
  window.efBootDone = finish;
})();
