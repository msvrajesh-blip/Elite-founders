/* =========================================================
   EliteFounders Update 5 - smooth chat + steady keyboard
   - Tapping Send no longer steals focus, so the keyboard stays open (no close/reopen flicker)
   - Page behind full-screen pages is locked (no scroll jumps while the keyboard moves)
   - Chat stays pinned to the newest message when the keyboard opens or closes
   - Bottom tab bar hides while typing
   Additive: wraps nothing, edits nothing, every handler is guarded.
   ========================================================= */
(function () {
  "use strict";
  var root = document.documentElement;
  function $(id) { return document.getElementById(id); }

  if (/Android/i.test(navigator.userAgent || "")) root.classList.add("ef-android");

  /* 1) keep the keyboard open when Send is tapped */
  document.addEventListener("mousedown", function (e) {
    var t = e.target;
    if (t && t.closest && t.closest("#sendMessageBtn")) e.preventDefault();
  }, true);

  /* 2) lock the page behind full-screen pages and the chat */
  var LOCKABLE = ["chatModal", "inboxModal", "notificationsModal", "ef4Settings", "ef4People"];
  function syncLock() {
    var any = LOCKABLE.some(function (id) { var el = $(id); return el && el.classList.contains("show"); });
    root.classList.toggle("ef-lock", any);
  }
  function watch() {
    LOCKABLE.forEach(function (id) {
      var el = $(id);
      if (el && !el.__efLockWatch) { el.__efLockWatch = true; new MutationObserver(syncLock).observe(el, { attributes: true, attributeFilter: ["class"] }); }
    });
    syncLock();
  }
  watch();
  setTimeout(watch, 1500); /* Settings / Followers pages are created a moment after load */

  /* 3) hide the tab bar while a text box is focused */
  var typingTimer = null;
  function isTextField(el) {
    if (!el || !el.tagName) return false;
    var tag = el.tagName.toLowerCase();
    if (tag === "textarea") return true;
    if (tag !== "input") return false;
    return !/^(checkbox|radio|file|button|submit|range|color|hidden)$/i.test(el.type || "text");
  }
  document.addEventListener("focusin", function (e) {
    clearTimeout(typingTimer);
    if (isTextField(e.target)) root.classList.add("ef-typing");
  });
  function syncTypingState() {
    clearTimeout(typingTimer);
    if (!isTextField(document.activeElement)) root.classList.remove("ef-typing");
    else root.classList.add("ef-typing");
  }
  document.addEventListener("focusout", function () {
    clearTimeout(typingTimer);
    typingTimer = setTimeout(syncTypingState, 140);
  });
  /* TWA Back can dismiss a focused full-screen composer without a normal tap. */
  window.addEventListener("popstate", function () { setTimeout(syncTypingState, 0); });
  window.addEventListener("pageshow", syncTypingState);
  document.addEventListener("visibilitychange", function () { if (!document.hidden) setTimeout(syncTypingState, 0); });

  /* 4) stay on the newest message when the keyboard opens or closes */
  var pinned = true, queued = false;
  document.addEventListener("scroll", function (e) {
    var t = e.target;
    if (t && t.id === "chatMessages") pinned = (t.scrollHeight - t.scrollTop - t.clientHeight) < 90;
  }, true);
  function stick() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(function () {
      queued = false;
      var m = $("chatModal"), list = $("chatMessages");
      if (m && m.classList.contains("show") && list && pinned) list.scrollTop = list.scrollHeight;
    });
  }
  if (window.visualViewport) window.visualViewport.addEventListener("resize", stick, { passive: true });
  window.addEventListener("resize", stick, { passive: true });
})();
