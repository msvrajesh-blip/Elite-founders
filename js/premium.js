/* premium.js - EliteFounders Premium (Razorpay).
   What Premium gives: a gold Premium badge next to the name, a highlighted card in People, and launches shown first ("Boosted").
   What this file does:
   - Own profile: a Premium card with "Get Premium" (hidden completely until payments are switched on on the server).
   - Checkout: asks /api/razorpay-order for an order, opens Razorpay Checkout, then asks /api/razorpay-verify to confirm.
   - Shows the badge / highlight / boost for every active Premium member (read-only from the premium_members table).
   Security: the browser never decides a price and never writes Premium status. Only the server can, after Razorpay's signature is checked.
   Nothing here changes login, profiles, chat or the existing blue tick. */
(function () {
  "use strict";
  if (window.__efPremium) return; window.__efPremium = true;

  var CHECKOUT_SRC = "https://checkout.razorpay.com/v1/checkout.js";
  var K_PENDING = "ef_pm_pending";
  var S = { map: new Map(), cfg: null, cfgState: "unknown", busy: false, pollUntil: 0 };

  function $(id) { return document.getElementById(id); }
  function sb() { try { return typeof efSupabase !== "undefined" ? efSupabase : null; } catch (e) { return null; } }
  function me() { try { return (typeof currentUser !== "undefined" && currentUser && currentUser.id) || null; } catch (e) { return null; } }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function say(msg) { try { if (typeof toast === "function") toast(msg); } catch (e) {} }
  function isPm(id) { return !!id && (S.map.get(id) || 0) > Date.now(); }
  function fmtDate(ms) { try { return new Date(ms).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }); } catch (e) { return ""; } }
  function rupees(paise) { var r = paise / 100; return "\u20B9" + (r % 1 ? r.toFixed(2) : r); }
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) {} return null; }
  window.efPremium = { has: isPm };

  /* ---------- styles (all colours come from the app's theme variables, so dark mode works) ---------- */
  (function css() {
    if ($("efPmCss")) return;
    var st = document.createElement("style"); st.id = "efPmCss";
    st.textContent =
      ".ef-pmb{display:inline-flex;align-items:center;justify-content:center;width:15px;height:15px;margin-left:5px;border-radius:50%;background:linear-gradient(135deg,#e2b04a,#b9801d);color:#fff;vertical-align:-2px;flex:none}" +
      ".ef-pmb svg{width:9px;height:9px;fill:#fff}" +
      ".ef-pm-card{border-color:#d9a441!important;background-image:linear-gradient(180deg,rgba(217,164,65,.13),rgba(217,164,65,0) 55%)}" +
      ".ef-pm-tag{display:inline-block;margin-left:8px;padding:2px 7px;border-radius:999px;font-size:10px;font-weight:700;letter-spacing:.4px;text-transform:uppercase;background:rgba(217,164,65,.18);color:#9a6b12}" +
      "#efPremium .ef-pm-perks{margin:10px 0 14px;padding:0;list-style:none;font-size:13px;color:var(--muted)}" +
      "#efPremium .ef-pm-perks li{padding:3px 0 3px 20px;position:relative}" +
      "#efPremium .ef-pm-perks li:before{content:'\\2605';position:absolute;left:0;color:#b9801d}" +
      ".ef-pm-sheet{padding:6px 4px 4px}.ef-pm-sheet h3{font-family:var(--font-head);font-size:22px;font-weight:500;margin:6px 0 4px;text-align:center}" +
      ".ef-pm-sheet p{font-size:13px;color:var(--muted);text-align:center;margin:0 0 14px}" +
      ".ef-pm-plan{display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%;margin:0 0 10px;padding:14px 16px;border:1.5px solid var(--line);border-radius:14px;background:var(--surface);color:var(--ink);font-size:15px;font-weight:650;text-align:left}" +
      ".ef-pm-plan small{display:block;font-size:12px;font-weight:500;color:var(--muted);margin-top:2px}" +
      ".ef-pm-plan.best{border-color:#d9a441}.ef-pm-plan[disabled]{opacity:.55}" +
      ".ef-pm-note{font-size:11.5px;color:var(--muted);text-align:center;margin-top:6px}";
    document.head.appendChild(st);
  })();

  var STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3 6.1 20.6l1.3-6.6L2.5 9.4l6.6-.8z"/></svg>';
  function badge(id) { var s = document.createElement("span"); s.className = "ef-pmb"; s.dataset.pid = id || ""; s.title = "EliteFounders Premium"; s.innerHTML = STAR; return s; }

  /* ---------- data ---------- */
  async function token() { try { var r = await sb().auth.getSession(); return r && r.data && r.data.session && r.data.session.access_token || ""; } catch (e) { return ""; } }
  async function api(method, path, body) {
    var t = await token(), opts = { method: method, headers: { "Content-Type": "application/json" } };
    if (t) opts.headers.Authorization = "Bearer " + t;
    if (body) opts.body = JSON.stringify(body);
    var res = await fetch(path, opts), data = null; try { data = await res.json(); } catch (e) {}
    if (!res.ok) { var err = new Error((data && data.error) || ("http_" + res.status)); err.status = res.status; err.data = data; throw err; }
    return data;
  }
  async function loadMembers() {
    var c = sb(); if (!c || !me()) { S.map = new Map(); soon(); return; }
    try {
      var r = await c.from("premium_members").select("user_id,premium_until").gt("premium_until", new Date().toISOString());
      if (r.error) throw r.error;
      var m = new Map(); (r.data || []).forEach(function (x) { m.set(x.user_id, Date.parse(x.premium_until)); });
      S.map = m;
    } catch (e) { console.warn("premium members:", e && e.message); }
    soon();
  }
  async function loadConfig() {
    if (S.cfgState === "ok") return S.cfg;
    try { var d = await api("GET", "/api/razorpay-config"); S.cfg = d; S.cfgState = "ok"; }
    catch (e) { S.cfg = null; S.cfgState = e.status === 503 ? "off" : "error"; }
    soon(); return S.cfg;
  }
  function loadCheckout() {
    return new Promise(function (resolve, reject) {
      if (window.Razorpay) return resolve();
      var s = document.createElement("script"); s.src = CHECKOUT_SRC; s.async = true;
      s.onload = function () { window.Razorpay ? resolve() : reject(new Error("checkout_missing")); };
      s.onerror = function () { reject(new Error("checkout_blocked")); };
      document.head.appendChild(s);
    });
  }

  /* ---------- buying ---------- */
  async function verifyPayment(resp) {
    ls(K_PENDING, JSON.stringify({ uid: me(), order: resp.razorpay_order_id, pay: resp.razorpay_payment_id, sig: resp.razorpay_signature }));
    var last = null;
    for (var i = 0; i < 4; i++) {
      try {
        var d = await api("POST", "/api/razorpay-verify", { razorpay_order_id: resp.razorpay_order_id, razorpay_payment_id: resp.razorpay_payment_id, razorpay_signature: resp.razorpay_signature });
        ls(K_PENDING, null); return d;
      } catch (e) {
        last = e;
        if (e.status && e.status < 500 && e.status !== 409 && e.status !== 429) { ls(K_PENDING, null); last.final = true; throw last; } /* a definite "no" - retrying will not help */
        if (i < 3) await new Promise(function (r) { setTimeout(r, 1500 * (i + 1)); }); /* no pointless wait after the last try */
      }
    }
    last = last || new Error("verify_failed"); last.pending = true; /* still unconfirmed: kept so it is retried; the server webhook also covers it */
    throw last;
  }
  async function buy(planId) {
    if (S.busy) return; if (!me()) { say("Please log in first"); return; }
    S.busy = true; renderSheet();
    try {
      var o = await api("POST", "/api/razorpay-order", { plan: planId });
      await loadCheckout();
      var resp = await new Promise(function (resolve, reject) {
        var rz = new window.Razorpay({
          key: o.key_id, amount: o.amount, currency: o.currency, order_id: o.order_id,
          name: "EliteFounders", description: "Premium \u00B7 " + o.label,
          prefill: { email: (typeof currentUser !== "undefined" && currentUser && currentUser.email) || "" },
          theme: { color: "#1f6f54" },
          handler: function (r) { resolve(r); },
          modal: { ondismiss: function () { reject(new Error("dismissed")); } },
        });
        rz.on("payment.failed", function (r) { say((r && r.error && r.error.description) || "Payment failed. You can try again."); }); /* not final: the person can retry inside Checkout */
        rz.open();
      });
      closeSheet(); say("Payment received. Turning on Premium...");
      var done = await verifyPayment(resp);
      await loadMembers(); say("Premium is on until " + fmtDate(Date.parse(done.premium_until)));
    } catch (e) {
      if (e.message === "dismissed") { /* closed without paying: nothing to do */ }
      else if (e.message === "checkout_blocked" || e.message === "checkout_missing") say("Could not open the payment window. Check your internet and try again.");
      else if (e.pending) { say("We received your payment. Premium will turn on in a minute."); S.pollUntil = Date.now() + 120000; }
      else if (e.final) say("We could not confirm that payment (" + (e.message || "error") + "). If money was deducted, message us with your payment ID.");
      else say("Could not start the payment (" + (e.message || "error") + "). You have not been charged.");
    } finally { S.busy = false; renderSheet(); soon(); }
  }
  /* if the app was closed right after paying, finish the confirmation now (the webhook also does this on the server) */
  async function resumePending() {
    var raw = ls(K_PENDING); if (!raw || !me()) return;
    var p; try { p = JSON.parse(raw); } catch (e) { ls(K_PENDING, null); return; }
    if (!p || p.uid !== me()) return;
    try { await verifyPayment({ razorpay_order_id: p.order, razorpay_payment_id: p.pay, razorpay_signature: p.sig }); await loadMembers(); say("Premium is on. Thank you!"); }
    catch (e) { if (e.status && e.status < 500 && e.status !== 409 && e.status !== 429) ls(K_PENDING, null); }
  }

  /* ---------- sheet ---------- */
  function sheet() {
    var w = $("efPmSheet"); if (w) return w;
    w = document.createElement("div"); w.id = "efPmSheet"; w.className = "ef-sheet-wrap"; w.setAttribute("role", "dialog");
    w.innerHTML = '<div class="ef-sheet-bg" data-pm="close"></div><div class="ef-sheet"><div class="ef-sheet-grab"></div><div class="ef-pm-sheet" id="efPmBody"></div></div>';
    document.body.appendChild(w);
    w.addEventListener("click", function (e) {
      var b = e.target.closest("[data-pm]"); if (!b) return; var k = b.getAttribute("data-pm");
      if (k === "close") { if (!S.busy) closeSheet(); } else if (k === "plan") buy(b.getAttribute("data-plan"));
    });
    if (typeof window.efRegisterOverlay === "function") { try { window.efRegisterOverlay("premium", w, function () { w.classList.remove("show"); }); } catch (e) {} }
    return w;
  }
  function renderSheet() {
    var body = $("efPmBody"); if (!body || !S.cfg) return;
    var active = isPm(me()), test = S.cfg.mode === "test";
    var plans = (S.cfg.plans || []).map(function (p) {
      var best = p.id === "year";
      return '<button type="button" class="ef-pm-plan' + (best ? " best" : "") + '" data-pm="plan" data-plan="' + esc(p.id) + '"' + (S.busy ? " disabled" : "") + '><span>' + esc(p.label) +
        '<small>' + (best ? "Best value \u00B7 one-time payment" : "One-time payment") + '</small></span><span>' + rupees(p.amount_paise) + '</span></button>';
    }).join("");
    body.innerHTML = '<h3>' + (active ? "Extend Premium" : "EliteFounders Premium") + '</h3><p>Premium badge, a highlighted card in People and launches shown first. No auto-renewal.</p>' + plans +
      '<div class="ef-pm-note">' + (S.busy ? "Please wait..." : "Pay with UPI, card or netbanking. Passes stack if you buy again.") + (test ? "<br><b>Test mode: no real money is charged.</b>" : "") + '</div>';
  }
  function openSheet() {
    loadConfig().then(function (cfg) {
      if (!cfg) { say("Premium is not available right now."); return; }
      var w = sheet(); renderSheet(); requestAnimationFrame(function () { w.classList.add("show"); });
    });
  }
  function closeSheet() { var w = $("efPmSheet"); if (w) w.classList.remove("show"); }

  /* ---------- page decoration (same idea as verified.js: only touch the DOM when something changed) ---------- */
  function ownCard() {
    var box = $("profileBox"), own = box && me() && box.dataset.isOwn === "true", el = $("efPremium");
    if (!box || !own || S.cfgState !== "ok") { if (el) el.remove(); return; }
    var until = S.map.get(me()) || 0, active = until > Date.now();
    var html = '<div class="card-label">Premium</div><h3>' + (active ? "You're Premium" : "Get EliteFounders Premium") + '</h3>' +
      (active ? '<p>Your Premium is active until <b>' + esc(fmtDate(until)) + '</b>.</p>' : "") +
      '<ul class="ef-pm-perks"><li>Premium badge next to your name</li><li>Highlighted card in People</li><li>Your launches shown first</li></ul>' +
      '<button type="button" class="btn primary" data-pm-open>' + (active ? "Extend Premium" : "Get Premium") + '</button>';
    if (!el) {
      el = document.createElement("div"); el.id = "efPremium"; el.className = "profile-detail-card";
      var anchor = $("efVerify") || $("efGrow") || box; anchor.insertAdjacentElement("afterend", el);
      el.addEventListener("click", function (e) { if (e.target.closest("[data-pm-open]")) openSheet(); });
    }
    if (el.dataset.sig !== html) { el.innerHTML = html; el.dataset.sig = html; }
  }
  /* Premium owners first, everyone else keeps their existing order. Only touches the DOM when the order is wrong. */
  function order(container, selector, ownerOf) {
    if (!container) return;
    var kids = Array.prototype.filter.call(container.children, function (n) { return n.matches && n.matches(selector); });
    if (kids.length < 2) return;
    var want = kids.filter(function (n) { return isPm(ownerOf(n)); }).concat(kids.filter(function (n) { return !isPm(ownerOf(n)); }));
    if (want.every(function (n, i) { return n === kids[i]; })) return;
    var anchor = kids[kids.length - 1].nextSibling;
    want.forEach(function (n) { container.insertBefore(n, anchor); });
  }
  function decorate() {
    if (typeof dbPeople === "undefined") return;
    /* badges whose owner is no longer Premium are removed */
    document.querySelectorAll(".ef-pmb").forEach(function (b) { if (!isPm(b.dataset.pid)) b.remove(); });
    document.querySelectorAll('button[data-action="view-profile"][data-profile-id]').forEach(function (b) {
      if (b.querySelector(".ef-pmb") || /view profile/i.test(b.textContent)) return;
      if (isPm(b.dataset.profileId)) b.appendChild(badge(b.dataset.profileId));
    });
    /* People: badge + highlight */
    document.querySelectorAll(".people-card").forEach(function (c) {
      var art = c.closest("article"), id = art && art.querySelector("[data-profile-id]") && art.querySelector("[data-profile-id]").dataset.profileId, h = c.querySelector("h3");
      if (!art || !id) return;
      var on = isPm(id);
      if (on && !art.classList.contains("ef-pm-card")) art.classList.add("ef-pm-card");
      if (!on && art.classList.contains("ef-pm-card")) art.classList.remove("ef-pm-card");
      if (on && h && !h.querySelector(".ef-pmb")) h.appendChild(badge(id));
      art._efPid = id;
    });
    order($("peopleGrid"), "article", function (n) { return n._efPid; });
    /* own / opened profile header */
    var nm = $("profileName"), box = $("profileBox"), pid = box && box.dataset.profileId;
    if (nm && pid && isPm(pid) && !nm.querySelector(".ef-pmb")) nm.appendChild(badge(pid));
    /* Launches: Boosted first */
    var owners = {};
    try { (typeof dbLaunches !== "undefined" ? dbLaunches : []).forEach(function (l) { owners[String(l.id)] = l.profile_id; }); } catch (e) {}
    ["launchGrid", "homeLaunches"].forEach(function (gid) {
      var g = $(gid); if (!g) return;
      Array.prototype.forEach.call(g.querySelectorAll('article[data-content-key^="launch:"]'), function (a) {
        var owner = owners[a.getAttribute("data-content-key").slice(7)]; a._efOwner = owner;
        var lab = a.querySelector(".card-label"), tag = a.querySelector(".ef-pm-tag");
        if (isPm(owner) && lab && !tag) { var t = document.createElement("span"); t.className = "ef-pm-tag"; t.textContent = "Boosted"; lab.appendChild(t); }
        else if (!isPm(owner) && tag) tag.remove();
      });
      order(g, 'article[data-content-key^="launch:"]', function (n) { return n._efOwner; });
    });
    ownCard();
  }

  var t = null; function soon() { clearTimeout(t); t = setTimeout(function () { try { decorate(); } catch (e) { console.warn("premium", e && e.message); } }, 60); }
  new MutationObserver(soon).observe(document.body, { childList: true, subtree: true });
  function wrap(name, isAsync, extra) {
    var o = window[name]; if (typeof o !== "function") return;
    window[name] = isAsync
      ? async function () { var r = await o.apply(this, arguments); if (extra) extra(); soon(); return r; }
      : function () { var r = o.apply(this, arguments); soon(); return r; };
  }
  ["renderAll", "renderPeople", "renderProfile", "showPage"].forEach(function (n) { wrap(n, false); });
  wrap("loadCommunityData", true, loadMembers); wrap("handleAuthState", true, function () { loadMembers(); loadConfig(); resumePending(); });
  setInterval(function () { soon(); if (S.pollUntil > Date.now()) { resumePending(); loadMembers(); } }, 8000);
  setInterval(loadMembers, 300000);

  loadConfig(); loadMembers(); setTimeout(resumePending, 2500); soon();
})();
