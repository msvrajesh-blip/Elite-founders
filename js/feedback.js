/* feedback.js - a one-time "before you go" popup, shown the first time someone presses Back on Home to leave.
   Shown once per phone. The answer goes to the app_feedback table (see supabase/feedback.sql). */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} return null; }
  function me() { try { return (typeof currentUser !== "undefined" && currentUser) || null; } catch (e) { return null; } }
  function say(t) { try { toast(t); } catch (e) {} }
  var STAR = '<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.8l2.5 5.2 5.7.8-4.1 4 1 5.7L12 16.8 6.9 19.5l1-5.7-4.1-4 5.7-.8z"/></svg>';
  var LABELS = ["", "Poor", "Needs work", "Okay", "Good", "Great"];
  var rating = 0, api = null;

  function sheet() {
    var w = $("efFeedback"); if (w) return w;
    w = document.createElement("div"); w.id = "efFeedback"; w.className = "ef-sheet-wrap"; w.setAttribute("role", "dialog"); w.setAttribute("aria-modal", "true"); w.setAttribute("aria-label", "Feedback");
    var stars = ""; for (var i = 1; i <= 5; i++) stars += '<button type="button" class="ef-fb-star" data-fb-star="' + i + '" aria-label="' + i + ' of 5">' + STAR + '</button>';
    w.innerHTML = '<div class="ef-sheet-bg"></div><div class="ef-sheet"><div class="ef-sheet-grab"></div><div class="ef-fb">' +
      '<b class="ef-fb-title">Before you go</b><p class="ef-fb-sub">How is The EliteFounders working for you? It takes ten seconds and helps us improve.</p>' +
      '<div class="ef-fb-stars" role="group" aria-label="Rating">' + stars + '</div><div class="ef-fb-label" id="efFbLabel">Tap a star</div>' +
      '<textarea id="efFbText" rows="3" maxlength="800" placeholder="Suggestions? What should we add or fix? (optional)"></textarea>' +
      '<button type="button" class="ef-sheet-send" id="efFbSend" data-fb="send" disabled>Send feedback</button>' +
      '<button type="button" class="ef-push-later" data-fb="skip">Skip</button></div></div>';
    document.body.appendChild(w);
    w.addEventListener("click", function (e) {
      var s = e.target.closest("[data-fb-star]");
      if (s) { rating = +s.getAttribute("data-fb-star"); paint(); return; }
      var b = e.target.closest("[data-fb]"); if (!b) return;
      if (b.getAttribute("data-fb") === "send") send(); else close();
    });
    w.addEventListener("input", paint);
    return w;
  }
  function paint() {
    var w = $("efFeedback"); if (!w) return;
    w.querySelectorAll("[data-fb-star]").forEach(function (b) { b.classList.toggle("on", +b.getAttribute("data-fb-star") <= rating); });
    $("efFbLabel").textContent = rating ? LABELS[rating] : "Tap a star";
    $("efFbSend").disabled = !(rating || ($("efFbText").value || "").trim());
  }
  function close() { var w = $("efFeedback"); if (w) w.classList.remove("show"); if (api && api.stay) { var a = api; api = null; a.stay(); } }
  function payload() {
    var u = me(), t = ($("efFbText").value || "").trim().slice(0, 800);
    return { rating: rating || null, message: t || null, app_mode: document.documentElement.classList.contains("ef-twa") ? "android-app" : "web", user_agent: String(navigator.userAgent || "").slice(0, 250), user_id: u ? u.id : null };
  }
  async function post(row) {
    var c = (typeof efSupabase !== "undefined") ? efSupabase : null; if (!c) throw new Error("offline");
    var r = await c.from("app_feedback").insert(row); if (r && r.error) throw r.error;
  }
  async function send() {
    var row = payload(); ls("ef_feedback_sent", "1"); $("efFbSend").disabled = true; $("efFbSend").textContent = "Sending...";
    setTimeout(function () { $("efFbSend").textContent = "Send feedback"; }, 1500);
    try { await post(row); say("Thank you for your feedback!"); }
    catch (e) { ls("ef_feedback_pending", JSON.stringify(row)); say("Thanks! We will send it as soon as you are online."); }
    close();
  }
  /* called by nav.js on the first Back press on Home. Returns true when the popup took over. */
  window.efFeedbackOnExit = function (a) {
    if (ls("ef_feedback_sent") === "1" || sessionStorage.getItem("ef_fb_asked")) return false;
    sessionStorage.setItem("ef_fb_asked", "1");                     /* once, ever */
    api = a || null; rating = 0;
    var w = sheet(); $("efFbText").value = ""; paint();
    requestAnimationFrame(function () { w.classList.add("show"); });
    return true;
  };
  window.efOpenFeedback = function () {
    api = null; rating = 0;
    var w = sheet(); w.querySelector(".ef-fb-title").textContent = "Send feedback";
    $("efFbText").value = ""; $("efFbSend").textContent = "Send feedback"; paint();
    requestAnimationFrame(function () { w.classList.add("show"); });
  };
  document.addEventListener("click", function (e) {
    if (!e.target.closest('[data-action="ef-feedback"]')) return;
    if (typeof closeMenu === "function") closeMenu();
    else { var bd = document.getElementById("backdrop"); if (bd) bd.click(); }
    window.efOpenFeedback();
  });
  /* retry an answer that could not be sent earlier */
  setTimeout(function () {
    var p = ls("ef_feedback_pending"); if (!p) return;
    try { post(JSON.parse(p)).then(function () { ls("ef_feedback_pending", null); }).catch(function () {}); } catch (e) {}
  }, 6000);
})();
