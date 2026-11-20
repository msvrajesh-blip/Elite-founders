/* =========================================================
   EliteFounders - Edit profile screen helpers (live name/tagline preview + profile strength)
   Only reads the form. Saving is still done by finishProfileSetup() in auth.js.
   ========================================================= */
(function () {
  "use strict";
  function $(id) { return document.getElementById(id); }
  function val(id) { var e = $(id); return e ? String(e.value || "").trim() : ""; }
  function text(id, t) { var e = $(id); if (e && e.textContent !== t) e.textContent = t; }

  var CHECKS = [
    ["Add your name", function () { return val("signupName"); }],
    ["Add a profile photo", function () { return !!document.querySelector("#setupPhotoPreview img"); }],
    ["Write a tagline", function () { return val("signupTagline"); }],
    ["Add your location", function () { return val("signupLocation"); }],
    ["Write a short bio", function () { return val("signupBio"); }],
    ["Say what you can offer", function () { return val("signupOffer"); }],
    ["Say what you are looking for", function () { return val("signupLooking"); }],
    ["Add Instagram or a contact email", function () { return val("signupInstagram") || val("signupContactEmail"); }],
    ["Add a project you have built", function () {
      var ok = false;
      document.querySelectorAll("#projectInputs .project-name").forEach(function (i) { if (i.value.trim()) ok = true; });
      return ok;
    }]
  ];
  function refresh() {
    if (!$("epfPct")) return;
    text("epfName", val("signupName") || "Your name");
    text("epfTag", val("signupTagline") || "Add a tagline");
    var done = 0, next = "";
    CHECKS.forEach(function (c) { if (c[1]()) done++; else if (!next) next = c[0]; });
    var pct = Math.round(done * 100 / CHECKS.length);
    text("epfPct", pct + "%");
    var bar = $("epfBar"); if (bar) bar.style.width = pct + "%";
    text("epfHint", next ? "Next: " + next : "Your profile is complete");
  }

  document.addEventListener("input", function (e) {
    if (e.target && e.target.closest && e.target.closest("#setupProfile")) refresh();
  });
  function init() {
    var photo = $("setupPhotoPreview"), projects = $("projectInputs"), modal = $("signupModal");
    if (photo) new MutationObserver(refresh).observe(photo, { childList: true, subtree: true });
    if (projects) new MutationObserver(refresh).observe(projects, { childList: true, subtree: true });
    /* values are filled by code when the screen opens (and for "Finish your profile"), so refresh then too */
    if (modal) new MutationObserver(function () {
      if (modal.classList.contains("show")) { refresh(); setTimeout(refresh, 350); setTimeout(refresh, 1200); }
    }).observe(modal, { attributes: true, attributeFilter: ["class"] });
    /* refresh again as soon as the saved profile has been loaded into the form */
    if (typeof window.loadProfileIntoEditor === "function" && !window.loadProfileIntoEditor.__epf) {
      var orig = window.loadProfileIntoEditor;
      window.loadProfileIntoEditor = function () {
        var r = orig.apply(this, arguments);
        if (r && typeof r.then === "function") r.then(refresh, refresh); else refresh();
        return r;
      };
      window.loadProfileIntoEditor.__epf = true;
    }
    refresh();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
