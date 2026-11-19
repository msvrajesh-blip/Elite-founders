/* onboarding.js - short intro shown once, the first time the app is opened. */
(function () {
  "use strict";
  var KEY = "ef_onboarded_v1";
  function shouldAuto() {
    return false;   /* the slides now open only right after an account is created (see efShowOnboarding) */
    try {
      if (localStorage.getItem(KEY)) return false;
      for (var i = 0; i < localStorage.length; i++) { var k = localStorage.key(i) || ""; if (/^sb-.*auth-token$/.test(k)) return false; } /* already a signed-in member */
    } catch (e) {}
    return true;
  }

  var G = "#1f6f54", T = "#c2542d", P = "#f6f1e7", L = "#e3efe8", D = "#211e18";
  var ART = [
    /* 1 - welcome: the mark on a calm field */
    '<svg viewBox="0 0 240 190" aria-hidden="true"><circle cx="120" cy="95" r="78" fill="' + L + '"/><circle cx="120" cy="95" r="54" fill="none" stroke="' + G + '" stroke-opacity=".25" stroke-width="1.5"/>' +
    '<rect x="78" y="55" width="84" height="84" rx="20" fill="' + G + '"/><text x="120" y="108" text-anchor="middle" font-family="Source Serif 4,Georgia,serif" font-weight="700" font-size="40" fill="#fff">EF</text><rect x="100" y="118" width="40" height="4" rx="2" fill="' + T + '"/>' +
    '<circle cx="46" cy="52" r="5" fill="' + T + '"/><circle cx="198" cy="140" r="4" fill="' + G + '"/><circle cx="190" cy="48" r="3" fill="' + G + '" fill-opacity=".5"/></svg>',
    /* 2 - share what you are building: post cards */
    '<svg viewBox="0 0 240 190" aria-hidden="true"><rect x="52" y="30" width="136" height="104" rx="14" fill="' + L + '" transform="rotate(-6 120 82)"/>' +
    '<rect x="46" y="40" width="148" height="112" rx="14" fill="#fff" stroke="' + G + '" stroke-opacity=".25"/><circle cx="68" cy="62" r="10" fill="' + G + '"/><rect x="84" y="55" width="62" height="6" rx="3" fill="' + D + '" fill-opacity=".7"/><rect x="84" y="67" width="38" height="5" rx="2.5" fill="' + D + '" fill-opacity=".25"/>' +
    '<rect x="60" y="86" width="120" height="30" rx="8" fill="' + L + '"/><path d="M72 108l14-12 12 9 16-14 24 17" fill="none" stroke="' + G + '" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>' +
    '<path d="M64 134c0-5 6-8 10-4 4-4 10-1 10 4 0 6-10 11-10 11s-10-5-10-11z" fill="' + T + '" transform="translate(0 -2) scale(.9)"/><rect x="104" y="130" width="22" height="5" rx="2.5" fill="' + D + '" fill-opacity=".25"/><rect x="134" y="130" width="22" height="5" rx="2.5" fill="' + D + '" fill-opacity=".25"/></svg>',
    /* 3 - find people: connected members */
    '<svg viewBox="0 0 240 190" aria-hidden="true"><g stroke="' + G + '" stroke-opacity=".35" stroke-width="2"><path d="M120 95L64 56M120 95L178 52M120 95L60 142M120 95L182 138M64 56L60 142M178 52L182 138"/></g>' +
    '<circle cx="120" cy="95" r="26" fill="' + G + '"/><circle cx="120" cy="88" r="8" fill="#fff"/><path d="M104 112c2-9 9-12 16-12s14 3 16 12" fill="#fff"/>' +
    '<g><circle cx="64" cy="56" r="17" fill="' + L + '" stroke="' + G + '" stroke-opacity=".5"/><circle cx="64" cy="52" r="5" fill="' + G + '"/><path d="M54 66c1-6 5-8 10-8s9 2 10 8" fill="' + G + '"/></g>' +
    '<g><circle cx="178" cy="52" r="17" fill="' + L + '" stroke="' + G + '" stroke-opacity=".5"/><circle cx="178" cy="48" r="5" fill="' + T + '"/><path d="M168 62c1-6 5-8 10-8s9 2 10 8" fill="' + T + '"/></g>' +
    '<g><circle cx="60" cy="142" r="17" fill="' + L + '" stroke="' + G + '" stroke-opacity=".5"/><circle cx="60" cy="138" r="5" fill="' + T + '"/><path d="M50 152c1-6 5-8 10-8s9 2 10 8" fill="' + T + '"/></g>' +
    '<g><circle cx="182" cy="138" r="17" fill="' + L + '" stroke="' + G + '" stroke-opacity=".5"/><circle cx="182" cy="134" r="5" fill="' + G + '"/><path d="M172 148c1-6 5-8 10-8s9 2 10 8" fill="' + G + '"/></g></svg>',
    /* 4 - Founder Networks: group chat */
    '<svg viewBox="0 0 240 190" aria-hidden="true"><rect x="36" y="34" width="124" height="38" rx="14" fill="#fff" stroke="' + G + '" stroke-opacity=".3"/><rect x="50" y="46" width="70" height="6" rx="3" fill="' + D + '" fill-opacity=".6"/><rect x="50" y="57" width="44" height="5" rx="2.5" fill="' + D + '" fill-opacity=".22"/>' +
    '<rect x="80" y="82" width="124" height="38" rx="14" fill="' + G + '"/><rect x="94" y="94" width="76" height="6" rx="3" fill="#fff"/><rect x="94" y="105" width="48" height="5" rx="2.5" fill="#fff" fill-opacity=".6"/>' +
    '<rect x="36" y="130" width="104" height="34" rx="14" fill="' + L + '"/><rect x="50" y="141" width="58" height="6" rx="3" fill="' + G + '" fill-opacity=".8"/><rect x="50" y="152" width="34" height="5" rx="2.5" fill="' + G + '" fill-opacity=".4"/><circle cx="196" cy="48" r="9" fill="' + T + '"/><path d="M192 48l3 3 5-6" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  ];
  var SLIDES = [
    { t: "Welcome to The EliteFounders", d: "A community for students and first-time founders to share ideas, launch products and meet the people to build with." },
    { t: "Show what you are building", d: "Post ideas, updates and launches. Get real feedback and see what other builders are working on." },
    { t: "Find your co-founder", d: "Search members by skill, follow founders you like and message them directly." },
    { t: "Build together in Founder Networks", d: "Join group chats for your city, college or idea. Create a public or private network and invite people. Ask Eagle, the built-in assistant, when you need a second opinion." }
  ];

  function build() {
    if (document.getElementById("efOnboard")) return;
    var el = document.createElement("div"); el.id = "efOnboard"; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", "Welcome");
    var slides = SLIDES.map(function (s, i) {
      return '<section class="ob-slide" data-i="' + i + '"><div class="ob-art">' + ART[i] + '</div><h2>' + s.t + '</h2><p>' + s.d + '</p></section>';
    }).join("");
    var dots = SLIDES.map(function (s, i) { return '<i data-d="' + i + '"></i>'; }).join("");
    el.innerHTML = '<div class="ob-top"><div class="ob-brand"><img src="/logo.png" width="26" height="26" alt=""><span>The EliteFounders</span></div><button type="button" class="ob-skip" data-ob="skip">Skip</button></div>' +
      '<div class="ob-track" id="obTrack">' + slides + '</div>' +
      '<div class="ob-bottom"><div class="ob-dots" aria-hidden="true">' + dots + '</div><button type="button" class="ob-next" data-ob="next">Next</button><button type="button" class="ob-login" data-ob="login" hidden>I already have an account</button></div>';
    document.body.appendChild(el);
    document.documentElement.classList.add("ob-lock");
    var loggedIn = (typeof currentUser !== "undefined" && !!currentUser), idx = 0, track = el.querySelector("#obTrack"), nextBtn = el.querySelector(".ob-next"), loginBtn = el.querySelector(".ob-login");
    function go(n) {
      idx = Math.max(0, Math.min(SLIDES.length - 1, n));
      track.style.transform = "translateX(" + (-idx * 100) + "%)";
      [].forEach.call(el.querySelectorAll(".ob-dots i"), function (d, i) { d.classList.toggle("on", i === idx); });
      var last = idx === SLIDES.length - 1;
      nextBtn.textContent = last ? "Get started" : "Next"; loginBtn.hidden = !last || loggedIn;
      el.querySelector(".ob-skip").style.visibility = last ? "hidden" : "visible";
    }
    function done(then) {
      try { localStorage.setItem(KEY, "1"); } catch (e) {}
      el.classList.add("out"); document.documentElement.classList.remove("ob-lock");
      setTimeout(function () { el.remove(); if (then) { try { then(); } catch (e) {} } }, 220);
    }
    el.addEventListener("click", function (e) {
      var b = e.target.closest("[data-ob]"); if (!b) return; var k = b.getAttribute("data-ob");
      if (k === "next") { if (idx === SLIDES.length - 1) done(function () { if (!loggedIn && typeof openSignup === "function") openSignup(); }); else go(idx + 1); }
      else if (k === "skip") done();
      else if (k === "login") done(function () { if (typeof openLogin === "function") openLogin(); });
    });
    var x0 = null;
    el.addEventListener("touchstart", function (e) { x0 = e.touches[0].clientX; }, { passive: true });
    el.addEventListener("touchend", function (e) { if (x0 == null) return; var dx = e.changedTouches[0].clientX - x0; x0 = null; if (Math.abs(dx) > 45) go(idx + (dx < 0 ? 1 : -1)); }, { passive: true });
    document.addEventListener("keydown", function (e) { if (!document.getElementById("efOnboard")) return; if (e.key === "ArrowRight") go(idx + 1); if (e.key === "ArrowLeft") go(idx - 1); });
    go(0);
  }
  window.efShowOnboarding = function () { build(); };   /* used right after a new account is created */
  if (shouldAuto()) { if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", build); else build(); }
})();
