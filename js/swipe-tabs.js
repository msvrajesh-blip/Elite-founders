/* Swipe left / right to move between the tab-bar screens: Home, Explore, People, Networks. ("Post" opens a sheet, so it is skipped.) */
(function () {
  "use strict";
  var ORDER = ["home", "explore", "search", "networks"], g = null;
  var $ = function (id) { return document.getElementById(id); };
  var tab = function (name) { return document.querySelector('#efLiquidTabbar [data-bottom-tab="' + name + '"]'); };
  /* card rows and filter chips scroll sideways themselves: a swipe that moves one of them belongs to it */
  function rows(t) {
    var out = [];
    for (var n = t; n && n !== document.body; n = n.parentElement) {
      if (n.scrollWidth > n.clientWidth + 2 && /auto|scroll/.test(getComputedStyle(n).overflowX)) out.push([n, n.scrollLeft]);
    }
    return out;
  }
  function signedIn() { try { return !!currentUser; } catch (e) { return false; } }
  function shown(sel) { return !!document.querySelector(sel); }
  /* where the finger started: null = this touch must not change screens */
  function where(t) {
    var bar = $("efLiquidTabbar");
    if (!bar || getComputedStyle(bar).display === "none") return null;           /* phones only */
    if (!t || !t.closest || t.closest("input,textarea,select,video,audio,iframe,[contenteditable],.ef-car,[data-no-swipe]")) return null;
    if (shown("#efNet.show")) return t.closest("#efNet") && !shown("#efNetChat.show,#nwDialog") ? "networks" : null;
    /* anything open on top (sheet, chat, preview, Eagle, reels, menu) keeps its own gestures */
    if (shown(".modal.show,.drawer.show,.ef-create-sheet.show,#efReels,#efPostViewer.show,#efPostPreview.show,#eaglePage.show,#efOnboard")) return null;
    var main = document.querySelector("main");
    if (t !== document.body && !(main && main.contains(t))) return null;
    var page = document.querySelector(".page.active"), id = page && page.id;
    return id === "home" || id === "explore" ? id : id === "people" ? "search" : null;
  }
  function go(from, step) {
    var to = ORDER[ORDER.indexOf(from) + step];
    if (!to) return;
    if (from === "networks") {
      var back = document.querySelector('#efNet [data-nw="close"]'); if (back) back.click();
      /* let the Back-button history settle before changing the page */
      setTimeout(function () { var el = tab("search"); if (el) el.click(); }, 350);
      return;
    }
    var btn = tab(to);
    if (!btn || (to === "networks" && !signedIn())) return;   /* a swipe never pops up the login box */
    btn.click();
    if (to === "networks") return;
    var page = document.querySelector(".page.active"), cls = step > 0 ? "ef-swipe-next" : "ef-swipe-prev";
    if (!page) return;
    page.classList.add(cls);
    setTimeout(function () { page.classList.remove(cls); }, 260);
  }
  document.addEventListener("touchstart", function (e) {
    g = null;
    if (e.touches.length !== 1) return;
    var p = e.touches[0];
    if (p.clientX < 24 || p.clientX > innerWidth - 24) return;   /* screen edges belong to Android's Back gesture */
    var from = where(e.target);
    if (from) g = { from: from, x: p.clientX, y: p.clientY, at: Date.now(), flat: false, rows: rows(e.target) };
  }, { passive: true });
  document.addEventListener("touchmove", function (e) {
    if (!g) return;
    if (e.touches.length !== 1) { g = null; return; }
    if (g.flat) return;
    var dx = Math.abs(e.touches[0].clientX - g.x), dy = Math.abs(e.touches[0].clientY - g.y);
    if (dy > 14 && dy > dx) g = null;                   /* it is a scroll */
    else if (dx > 14 && dx > dy * 1.5) g.flat = true;
  }, { passive: true });
  document.addEventListener("touchend", function (e) {
    var s = g; g = null;
    if (!s || Date.now() - s.at > 700 || String(window.getSelection && window.getSelection()).length) return;
    var p = e.changedTouches[0], dx = p.clientX - s.x, dy = p.clientY - s.y;
    if (Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 1.6) return;
    if (s.rows.some(function (r) { return Math.abs(r[0].scrollLeft - r[1]) > 1; })) return;   /* a row moved, so the swipe was for the row */
    go(s.from, dx < 0 ? 1 : -1);
  }, { passive: true });
  document.addEventListener("touchcancel", function () { g = null; }, { passive: true });
})();
