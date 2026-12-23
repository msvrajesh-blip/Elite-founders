/* item-preview.js (UPDATE 37)
   1) Launch + startup-news forms: business name, founder name(s), location/address and up to 4 more photos.
   2) Full preview page for launches, startup news and problems (tap a card): photos, details, links, likes,
      comments, star rating, contact. The phone Back button closes it.
   3) Star ratings (one per member, not on your own post).
   Additive: wraps existing functions, does not rewrite them. */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function db() { return typeof efSupabase !== "undefined" ? efSupabase : null; }
  function me() { return typeof currentUser !== "undefined" ? currentUser : null; }
  function say(t, k) { try { toast(t, k); } catch (e) {} }
  function ic(n, s, f) { return typeof efIcon === "function" ? efIcon(n, s || 16, f) : ""; }
  function httpUrl(u) { u = String(u || ""); return /^https?:\/\//i.test(u) ? u : ""; }
  var BACK = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5 8 12l7 7"/></svg>';
  var API = { esc: esc, db: db, me: me, say: say, ic: ic, httpUrl: httpUrl, BACK: BACK };
  window.ef37 = API;

  /* ---------- upload helper (same bucket + own-folder rule as launch photos) ---------- */
  API.uploadImage = async function (file, folder) {
    var u = me(), c = db(); if (!u || !c) throw new Error("Please sign in");
    var f = file;
    if (typeof efShrinkImage === "function") { try { f = await efShrinkImage(file, 1600); } catch (e) { f = file; } }
    var ext = ((f.name || file.name || "").split(".").pop() || "").toLowerCase().replace(/[^a-z0-9]/g, "");
    if (!ext || ext.length > 5) ext = ((f.type || "image/jpeg").split("/")[1] || "jpg").replace(/[^a-z0-9]/g, "") || "jpg";
    var path = u.id + "/" + folder + "/" + Date.now() + "-" + Math.random().toString(36).slice(2, 7) + "." + ext;
    var r = await c.storage.from("avatars").upload(path, f, { upsert: false, contentType: f.type || "image/jpeg" });
    if (r.error) throw r.error;
    return c.storage.from("avatars").getPublicUrl(path).data.publicUrl;
  };

  /* =========================================================
     1) EXTRA FIELDS + MORE PHOTOS  (builder is shared with the problem form)
     ========================================================= */
  var MAXP = 4;
  var ST = {};   /* kind -> { kept: [urls], files: [File], objs: [objectURLs] } */
  function stOf(k) { return ST[k] || (ST[k] = { kept: [], files: [], objs: [] }); }

  API.buildExtras = function (host, kind, opts) {
    opts = opts || {};
    if (!host || host.querySelector('[data-e37x="' + kind + '"]')) return;
    var max = opts.max || MAXP;
    var wrap = document.createElement("div"); wrap.className = "field full ef37-x"; wrap.setAttribute("data-e37x", kind);
    wrap.innerHTML =
      '<label>' + esc(opts.bizLabel || "Business / startup name") + ' <span class="ef37-opt">(optional)</span></label><input class="ef37-biz" maxlength="120" placeholder="e.g. Ramana Tailors" autocomplete="off">' +
      '<label>Founder name(s) <span class="ef37-opt">(optional)</span></label><input class="ef37-fnd" maxlength="200" placeholder="e.g. Rajesh, Anita" autocomplete="off">' +
      '<label>Location / address <span class="ef37-opt">(optional)</span></label><input class="ef37-loc" maxlength="240" placeholder="City, area or full address" autocomplete="off">' +
      '<label>' + esc(opts.photoLabel || "More photos") + ' <span class="ef37-opt">(up to ' + max + ')</span></label>' +
      '<div class="ef37-thumbs"></div>' +
      '<label class="btn small ef37-addph">Add photos<input type="file" class="ef37-file" accept="image/*" multiple hidden></label>';
    host.appendChild(wrap);
    wrap.querySelector(".ef37-file").addEventListener("change", function (e) {
      var s = stOf(kind), list = Array.prototype.slice.call(e.target.files || []);
      e.target.value = "";
      list = list.filter(function (f) { return /^image\//i.test(f.type || ""); });
      var room = max - s.kept.length - s.files.length;
      if (list.length > room) say(room > 0 ? "You can add " + max + " photos at most" : "You already added " + max + " photos");
      list.slice(0, Math.max(0, room)).forEach(function (f) { s.files.push(f); try { s.objs.push(URL.createObjectURL(f)); } catch (er) { s.objs.push(""); } });
      paintThumbs(kind, wrap);
    });
    wrap.addEventListener("click", function (e) {
      var b = e.target.closest("[data-e37rm]"); if (!b) return;
      var s = stOf(kind), i = +b.getAttribute("data-i");
      if (b.getAttribute("data-e37rm") === "kept") s.kept.splice(i, 1);
      else { try { URL.revokeObjectURL(s.objs[i]); } catch (er) {} s.files.splice(i, 1); s.objs.splice(i, 1); }
      paintThumbs(kind, wrap);
    });
    paintThumbs(kind, wrap);
  };
  function paintThumbs(kind, wrap) {
    var s = stOf(kind), box = wrap.querySelector(".ef37-thumbs"), h = "";
    s.kept.forEach(function (u, i) { h += '<span class="ef37-th"><img src="' + esc(u) + '" alt=""><button type="button" data-e37rm="kept" data-i="' + i + '" aria-label="Remove photo">&times;</button></span>'; });
    s.objs.forEach(function (u, i) { h += '<span class="ef37-th"><img src="' + esc(u) + '" alt=""><button type="button" data-e37rm="new" data-i="' + i + '" aria-label="Remove photo">&times;</button></span>'; });
    box.innerHTML = h; box.hidden = !h;
  }
  API.extrasValues = function (host, kind) {
    var w = host && host.querySelector('[data-e37x="' + kind + '"]');
    var v = function (c) { var el = w && w.querySelector(c); return el ? el.value.trim() : ""; };
    return { business_name: v(".ef37-biz") || null, founders: v(".ef37-fnd") || null, location: v(".ef37-loc") || null, gallery: stOf(kind).kept.slice() };
  };
  API.extrasFill = function (host, kind, item) {
    var w = host && host.querySelector('[data-e37x="' + kind + '"]'); if (!w) return;
    item = item || {};
    w.querySelector(".ef37-biz").value = item.business_name || "";
    w.querySelector(".ef37-fnd").value = item.founders || "";
    w.querySelector(".ef37-loc").value = item.location || "";
    var s = stOf(kind); s.objs.forEach(function (u) { try { URL.revokeObjectURL(u); } catch (e) {} });
    s.files = []; s.objs = []; s.kept = Array.isArray(item.gallery) ? item.gallery.filter(httpUrl).slice(0, 6) : [];
    paintThumbs(kind, w);
  };
  API.extrasReset = function (host, kind) { API.extrasFill(host, kind, null); };
  API.extrasUpload = async function (kind, folder) {
    var s = stOf(kind); if (!s.files.length) return true;
    say("Uploading photos…");
    try {
      for (var i = 0; i < s.files.length; i++) s.kept.push(await API.uploadImage(s.files[i], folder || "gallery"));
      s.objs.forEach(function (u) { try { URL.revokeObjectURL(u); } catch (e) {} });
      s.files = []; s.objs = [];
      var host = document.querySelector('[data-e37x="' + kind + '"]'); if (host) paintThumbs(kind, host);
      return true;
    } catch (e) { say("Photo upload failed: " + ((e && e.message) || "network error"), "error"); return false; }
  };

  var FORMS = {
    launch: { modal: "launchModal", title: "launchTitle", submit: "submitLaunch", edit: "openEditLaunch", list: function () { return typeof dbLaunches !== "undefined" ? dbLaunches : []; }, check: "launch" },
    startup: { modal: "startupModal", title: "startupTitle", submit: "submitStartup", edit: "openEditStartup", list: function () { return typeof dbStartups !== "undefined" ? dbStartups : []; }, check: "news" }
  };
  function initForms() {
    Object.keys(FORMS).forEach(function (k) {
      var F = FORMS[k], m = $(F.modal), grid = m && m.querySelector(".form-grid");
      if (!grid) return;
      API.buildExtras(grid, k);
      if (!m.__e37) {
        m.__e37 = true;
        new MutationObserver(function () { if (!m.classList.contains("show")) API.extrasReset(grid, k); }).observe(m, { attributes: true, attributeFilter: ["class"] });
      }
      var sub = window[F.submit];
      if (typeof sub === "function" && !sub.__e37) {
        var ws = async function () {
          var t = $(F.title);
          if (t && t.value.trim()) { var ok = await API.extrasUpload(k, "gallery"); if (!ok) return; }
          return sub.apply(this, arguments);
        };
        ws.__e37 = true; window[F.submit] = ws;
      }
      var ed = window[F.edit];
      if (typeof ed === "function" && !ed.__e37) {
        var we = function (id) {
          var r = ed.apply(this, arguments);
          try { API.extrasFill(grid, k, F.list().find(function (x) { return String(x.id) === String(id); })); } catch (e) {}
          return r;
        };
        we.__e37 = true; window[F.edit] = we;
      }
    });
    /* the values ride along with the link payload, so a missing column falls back to "saved without" instead of failing */
    if (window.efLinks && window.efLinks.check && !window.efLinks.__e37) {
      var oc = window.efLinks.check;
      window.efLinks.check = function (type) {
        var r = oc.apply(this, arguments);
        if (!r || !r.ok) return r;
        var kind = type === "launch" ? "launch" : type === "news" ? "startup" : "";
        if (!kind) return r;
        var m = $(FORMS[kind].modal), grid = m && m.querySelector(".form-grid");
        r.payload = Object.assign({}, r.payload, API.extrasValues(grid, kind));
        return r;
      };
      window.efLinks.__e37 = true;
    }
  }

  /* =========================================================
     3) RATINGS
     ========================================================= */
  var R = { stats: {}, mine: {}, loaded: false };
  API.R = R;
  function rk(t, id) { return t + ":" + id; }
  function statOf(t, id) { return R.stats[rk(t, id)] || null; }
  async function loadRatings() {
    var c = db(); if (!c) return;
    try {
      var s = await c.from("rating_stats").select("post_type,post_id,avg_stars,n").limit(2000);
      if (!s.error) { R.stats = {}; (s.data || []).forEach(function (r) { R.stats[rk(r.post_type, r.post_id)] = { avg: +r.avg_stars, n: r.n }; }); R.loaded = true; }
      var u = me(); R.mine = {};
      if (u) {
        var m = await c.from("ratings").select("post_type,post_id,stars").eq("profile_id", u.id).limit(2000);
        if (!m.error) (m.data || []).forEach(function (r) { R.mine[rk(r.post_type, r.post_id)] = r.stars; });
      }
    } catch (e) { console.warn("ratings", e && e.message); }
    paintChips();
  }
  API.loadRatings = loadRatings;
  function chipText(t, id) {
    var s = statOf(t, id);
    return s && s.n ? '<span class="ef37-star">' + ic("star", 13, true) + "</span>" + s.avg.toFixed(1) + ' <i>(' + s.n + ")</i>" : "";
  }
  function paintChips() {
    document.querySelectorAll("[data-e37rate]").forEach(function (el) {
      var k = el.getAttribute("data-e37rate").split(":"); el.innerHTML = chipText(k[0], k[1]) || '<span class="ef37-norate">No ratings yet</span>';
    });
    if (cur) paintRating();
  }
  async function refreshStat(t, id) {
    var c = db(); if (!c) return;
    var r = await c.from("rating_stats").select("avg_stars,n").eq("post_type", t).eq("post_id", id).maybeSingle();
    if (r && r.data) R.stats[rk(t, id)] = { avg: +r.data.avg_stars, n: r.data.n }; else delete R.stats[rk(t, id)];
    paintChips();
  }
  async function setRating(t, id, v) {
    var u = me(), c = db();
    if (!u) { say("Please sign in to rate"); try { openLogin(); } catch (e) {} return; }
    var k = rk(t, id), had = R.mine[k] || 0;
    R.mine[k] = v; paintRating();
    var res;
    if (had === v) { res = await c.from("ratings").delete().eq("post_type", t).eq("post_id", id).eq("profile_id", u.id); if (!res.error) delete R.mine[k]; }
    else res = await c.from("ratings").upsert({ post_type: t, post_id: id, profile_id: u.id, stars: v }, { onConflict: "post_type,post_id,profile_id" });
    if (res.error) {
      if (had) R.mine[k] = had; else delete R.mine[k];
      say(/own post/i.test(res.error.message || "") ? "You can't rate your own post" : "Could not save your rating. Please try again.", "error"); paintRating(); return;
    }
    await refreshStat(t, id);
    say(R.mine[k] ? "Thanks for rating" : "Rating removed");
  }
  function starsRo(avg) {
    var h = "";
    for (var i = 1; i <= 5; i++) h += '<span class="ef37-s' + (avg >= i - 0.25 ? " on" : avg >= i - 0.75 ? " half" : "") + '">' + ic("star", 18, true) + "</span>";
    return h;
  }
  function paintRating() {
    var box = pv && pv.querySelector(".ef37-rate"); if (!box || !cur) return;
    var s = statOf(cur.type, cur.id), mine = R.mine[rk(cur.type, cur.id)] || 0;
    box.querySelector(".ef37-rsum").innerHTML = s && s.n
      ? '<b>' + s.avg.toFixed(1) + '</b><span class="ef37-sro">' + starsRo(s.avg) + '</span><em>' + s.n + (s.n === 1 ? " rating" : " ratings") + "</em>"
      : '<em>No ratings yet. Be the first to rate.</em>';
    var inp = box.querySelector(".ef37-rin");
    if (inp) inp.querySelectorAll("button[data-v]").forEach(function (b) {
      var on = +b.getAttribute("data-v") <= mine; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on ? "true" : "false");
    });
    var hint = box.querySelector(".ef37-rhint"); if (hint) hint.textContent = mine ? "You rated " + mine + " of 5. Tap your star again to remove it." : "Tap a star to rate";
  }

  /* cards: small row under the text (business, location, rating, "View details") */
  API.cardRow = function (type, x) {
    if (!x || !x.id) return "";
    var bits = [];
    if (x.business_name) bits.push('<span class="ef37-cb">' + esc(x.business_name) + "</span>");
    if (x.location) bits.push('<span class="ef37-cl">' + ic("pin", 13) + esc(x.location) + "</span>");
    return '<div class="ef37-crow">' + bits.join("") + '<span class="ef37-chip" data-e37rate="' + type + ":" + esc(x.id) + '">' + chipText(type, x.id) + "</span>" +
      '<button type="button" class="ef37-more" data-e37open="' + type + ":" + esc(x.id) + '">View details ' + ic("arrow", 13) + "</button></div>";
  };

  /* =========================================================
     2) PREVIEW PAGE
     ========================================================= */
  var TYPES = {
    launch: { label: "Launch", by: "Built by", arr: function () { return typeof dbLaunches !== "undefined" ? dbLaunches : []; }, edit: "edit-launch", del: "delete-launch", ida: "data-launch-id", cta: "launch" },
    startup: { label: "Startup news", by: "Posted by", arr: function () { return typeof dbStartups !== "undefined" ? dbStartups : []; }, edit: "edit-startup", del: "delete-startup", ida: "data-startup-id", cta: "news" },
    problem: { label: "Problem", by: "Raised by", arr: function () { return window.efProblems || []; }, cta: "news" }
  };
  var pv = null, cur = null, zoom = null;

  function build() {
    if (pv) return;
    pv = document.createElement("div"); pv.id = "ef37Item"; pv.className = "ef37-page";
    pv.setAttribute("role", "dialog"); pv.setAttribute("aria-modal", "true"); pv.setAttribute("aria-label", "Details");
    pv.innerHTML = '<div class="ef37-bar"><button type="button" class="ef37-back" data-e37="close" aria-label="Back">' + BACK + '</button><b class="ef37-bt">Details</b><span class="ef37-bsp"></span></div><div class="ef37-scroll"></div>';
    document.body.appendChild(pv);
    pv.addEventListener("click", onPv);
    pv.addEventListener("scroll", function (e) { var g = e.target; if (g && g.classList && g.classList.contains("ef37-slides")) dots(g); }, true);
    if (typeof window.efRegisterOverlay === "function") { try { window.efRegisterOverlay("itempreview", pv, close); } catch (e) {} }
  }
  function dots(g) {
    var d = g.parentNode.querySelector(".ef37-dots"); if (!d) return;
    var i = Math.round(g.scrollLeft / Math.max(1, g.clientWidth));
    Array.prototype.forEach.call(d.children, function (el, j) { el.classList.toggle("on", j === i); });
  }
  function find(type, id) { var a = TYPES[type].arr(); for (var i = 0; i < a.length; i++) if (String(a[i].id) === String(id)) return a[i]; return null; }
  async function fetchItem(type, id) {
    var c = db(); if (!c || type === "problem") return null;
    var table = type === "launch" ? "launches" : "startup_news";
    var r = await c.from(table).select("*").eq("id", id).maybeSingle();
    if (!r || r.error || !r.data) return null;
    var d = r.data, x = { id: d.id, title: d.title || "Untitled", text: type === "launch" ? (d.discription || "") : (d.description || ""), profile_id: d.profile_id, created_at: d.created_at, category: d.category || "", url: d.url || "", image_url: d.image_url || null };
    if (window.efLinks) Object.assign(x, window.efLinks.fields(d));
    try { var p = (typeof dbPeople !== "undefined" ? dbPeople : []).find(function (q) { return q.id === d.profile_id; }); x.person = p ? p.name : ""; } catch (e) {}
    if (!x.person && d.profile_id) { var pr = await c.from("profiles").select("name").eq("id", d.profile_id).maybeSingle(); x.person = (pr && pr.data && pr.data.name) || "Community member"; }
    try { if (typeof attachLikesToItems === "function") await attachLikesToItems([x], type); } catch (e) {}
    return x;
  }
  async function open(type, id, item) {
    if (!TYPES[type]) return;
    build();
    var x = item || find(type, id);
    if (!x) { x = await fetchItem(type, id); if (!x) { say("That item may have been removed."); return; } }
    paint(type, x);
  }
  API.openItem = open;

  function imagesOf(x) {
    var out = [], seen = {};
    [x.image_url].concat(Array.isArray(x.gallery) ? x.gallery : []).forEach(function (u) { u = httpUrl(u); if (u && !seen[u]) { seen[u] = 1; out.push(u); } });
    return out;
  }
  function row(icon, label, val) { return '<div class="ef37-row"><span class="ef37-ri">' + ic(icon, 16) + '</span><div><small>' + esc(label) + "</small><div>" + val + "</div></div></div>"; }
  function dateOf(v) { try { return new Date(v).toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" }); } catch (e) { return ""; } }
  function first(n) { return String(n || "").trim().split(/\s+/)[0] || "them"; }

  function paint(type, x) {
    var T = TYPES[type], u = me(), own = !!(u && x.profile_id && x.profile_id === u.id);
    cur = { type: type, id: x.id, item: x, own: own };
    var imgs = imagesOf(x), vbadge = "";
    var poster = imgs[0] || (window.efVideo && x.video_url ? window.efVideo.thumbFor(x) : "");
    if (window.efVideo && x.video_url) vbadge = window.efVideo.badge(x, { poster: poster, title: x.title || "Video" });
    var gal = "";
    if (imgs.length || vbadge) {
      var slides = imgs.map(function (s, i) { return '<div class="ef37-slide' + (i === 0 && vbadge ? " ef-vwrap" : "") + '" data-e37img="' + i + '"><img src="' + esc(s) + '" alt="' + esc(x.title || "") + '" loading="' + (i ? "lazy" : "eager") + '" decoding="async">' + (i === 0 && vbadge ? vbadge : "") + "</div>"; });
      if (!imgs.length && vbadge) slides = ['<div class="ef37-slide ef-vwrap ef37-noimg"><div class="ef37-vph">' + esc(x.title || "") + "</div>" + vbadge + "</div>"];
      gal = '<div class="ef37-gal"><div class="ef37-slides">' + slides.join("") + "</div>" + (slides.length > 1 ? '<div class="ef37-dots">' + slides.map(function (_, i) { return "<i" + (i ? "" : ' class="on"') + "></i>"; }).join("") + "</div>" : "") + "</div>";
    }
    var tags = '<span class="ef37-tag">' + esc(T.label) + "</span>";
    if (x.category) tags += '<span class="ef37-tag soft">' + esc(x.category) + "</span>";
    if (type === "problem") {
      var ug = x.urgency || "medium";
      tags += '<span class="ef37-tag urg-' + esc(ug) + '">' + esc(ug.charAt(0).toUpperCase() + ug.slice(1)) + " urgency</span>";
      if (x.status === "solved") tags += '<span class="ef37-tag ok">Solved</span>';
    }
    var rows = "";
    if (x.business_name) rows += row("build", type === "problem" ? "Business / startup" : "Business", esc(x.business_name));
    if (x.founders) rows += row("users", "Founders", esc(x.founders));
    var who = x.profile_id ? '<button type="button" class="ef37-link" data-action="view-profile" data-profile-id="' + esc(x.profile_id) + '">' + esc(x.person || "Community member") + "</button>" : esc(x.person || "Community member");
    rows += row("flag", T.by, who);
    if (x.location) rows += row("pin", "Location", esc(x.location) + ' <a class="ef37-map" href="https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(x.location) + '" target="_blank" rel="noopener noreferrer">Open in Maps</a>');
    if (type === "problem") {
      if (x.help_needed) rows += row("bulb", "Help needed", esc(x.help_needed));
      if (x.budget) rows += row("tool", "Budget", esc(x.budget));
    }
    if (x.created_at) rows += row("calendar", "Posted", esc(dateOf(x.created_at)));

    var links = "";
    var main = type === "launch" ? httpUrl(x.url) : "";
    if (main) links += '<a class="btn primary ef37-visit" href="' + esc(main) + '" target="_blank" rel="noopener noreferrer">Visit ' + esc(window.efLinks ? window.efLinks.hostOf(main) : "project") + " " + ic("arrow", 14) + "</a>";
    if (window.efLinks) links += window.efLinks.cardHtml(x, T.cta);
    var eng = typeof engagementBlock === "function" ? engagementBlock(type, x.id, x.like_count, x.liked_by_me) : "";
    var rate = '<div class="ef37-rate"><div class="ef37-rsum"></div>' + (own ? '<div class="ef37-rhint">You can\'t rate your own post.</div>' :
      '<div class="ef37-rin" role="group" aria-label="Rate this">' + [1, 2, 3, 4, 5].map(function (v) { return '<button type="button" data-e37="rate" data-v="' + v + '" aria-label="' + v + ' star' + (v > 1 ? "s" : "") + '">' + ic("star", 28, true) + "</button>"; }).join("") + '</div><div class="ef37-rhint"></div>') + "</div>";

    var acts = "";
    if (own) {
      acts = '<div class="ef37-own">' + (type === "problem" ? '<button type="button" class="btn" data-e37="solve">' + (x.status === "solved" ? "Mark as open again" : "Mark as solved") + "</button>" : "") +
        '<button type="button" class="btn" data-e37="edit">Edit</button><button type="button" class="btn ef37-danger" data-e37="delete">Delete</button></div>';
    } else if (x.profile_id) {
      acts = type === "problem"
        ? '<div class="ef37-contact"><button type="button" class="btn primary" data-e37="help">I can help ' + ic("arrow", 14) + '</button><button type="button" class="btn" data-e37="msg">Message ' + esc(first(x.person)) + "</button></div>"
        : '<div class="ef37-contact"><button type="button" class="btn primary" data-e37="msg">Message ' + esc(first(x.person)) + "</button></div>";
    }

    pv.querySelector(".ef37-bt").textContent = T.label;
    pv.querySelector(".ef37-scroll").innerHTML = gal +
      '<div class="ef37-body"><div class="ef37-tags">' + tags + "</div>" +
      '<div class="card ef37-main" data-content-key="' + esc(type + ":" + x.id) + '"><h3 class="ef37-title">' + esc(x.title || "Untitled") + "</h3>" + rate +
      (x.text ? '<div class="ef37-desc">' + (typeof efLinkify === "function" ? efLinkify(x.text) : esc(x.text)) + "</div>" : "") +
      '<div class="ef37-rows">' + rows + "</div>" + (links ? '<div class="ef37-links">' + links + "</div>" : "") + acts + eng + "</div></div>";
    pv.classList.add("show"); document.documentElement.classList.add("ef37-open");
    pv.querySelector(".ef37-scroll").scrollTop = 0;
    paintRating();
    if (!R.loaded) loadRatings();
  }
  function close() {
    if (!pv || !pv.classList.contains("show")) return;
    pv.classList.remove("show"); document.documentElement.classList.remove("ef37-open");
    cur = null;
    var s = pv.querySelector(".ef37-scroll"); if (s) s.innerHTML = "";
  }
  API.closeItem = close;
  function later(fn, ms) { close(); setTimeout(fn, ms || 160); }

  function onPv(e) {
    var t = e.target;
    var img = t.closest && t.closest("[data-e37img]");
    if (img && !t.closest(".ef-vplay")) { openZoom(img); return; }
    var prof = t.closest('[data-action="view-profile"]');
    if (prof) { e.stopPropagation(); e.preventDefault(); var pid = prof.getAttribute("data-profile-id"); later(function () { if (typeof viewProfile === "function") viewProfile(pid); }); return; }
    var b = t.closest("[data-e37]"); if (!b || !cur) return;
    var a = b.getAttribute("data-e37"), x = cur.item, type = cur.type;
    if (a === "close") { close(); return; }
    if (a === "rate") { setRating(type, x.id, +b.getAttribute("data-v")); return; }
    if (a === "msg" || a === "help") {
      var u = me(); if (!u) { say("Please sign in to message"); try { openLogin(); } catch (er) {} return; }
      var title = x.title || "", pid2 = x.profile_id, nm = x.person;
      later(async function () {
        if (typeof openChat !== "function") return;
        await openChat(pid2);
        if (a === "help") {
          var inp = $("chatInput");
          if (inp && !inp.value) { inp.value = "Hi " + first(nm) + ", I saw your problem \u201c" + title.slice(0, 80) + "\u201d on EliteFounders Opportunity and I'd like to help. Can we talk?"; try { inp.dispatchEvent(new Event("input", { bubbles: true })); inp.focus(); } catch (er) {} }
        }
      });
      return;
    }
    if (a === "edit") {
      var id = x.id; later(function () {
        if (type === "launch" && typeof openEditLaunch === "function") openEditLaunch(id);
        else if (type === "startup" && typeof openEditStartup === "function") openEditStartup(id);
        else if (type === "problem" && window.efOpportunity) window.efOpportunity.edit(id);
      });
      return;
    }
    if (a === "delete") {
      var id2 = x.id; later(function () {
        if (type === "launch" && typeof deleteLaunch === "function") deleteLaunch(id2);
        else if (type === "startup" && typeof deleteStartup === "function") deleteStartup(id2);
        else if (type === "problem" && window.efOpportunity) window.efOpportunity.remove(id2);
      });
      return;
    }
    if (a === "solve" && window.efOpportunity) { var pid3 = x.id; window.efOpportunity.toggleSolved(pid3).then(function () { var nx = find("problem", pid3); if (nx) paint("problem", nx); }); }
  }

  /* tap a photo: full-screen zoom (Back closes it) */
  function openZoom(slide) {
    var i = +slide.getAttribute("data-e37img"), x = cur && cur.item; if (!x) return;
    var list = imagesOf(x); if (!list[i]) return;
    if (!zoom) {
      zoom = document.createElement("div"); zoom.id = "ef37Zoom"; zoom.className = "ef37-zoom"; zoom.setAttribute("role", "dialog"); zoom.setAttribute("aria-label", "Photo");
      zoom.innerHTML = '<button type="button" class="ef37-zback" data-z="close" aria-label="Back">' + BACK + ' <span>Back</span></button><div class="ef37-zstage" data-z="close"><img alt=""></div>';
      document.body.appendChild(zoom);
      zoom.addEventListener("click", function (e) { if (e.target.closest("[data-z]") && e.target.tagName !== "IMG") closeZoom(); });
      if (typeof window.efRegisterOverlay === "function") { try { window.efRegisterOverlay("itemzoom", zoom, closeZoom); } catch (e) {} }
    }
    zoom.querySelector("img").src = list[i]; zoom.classList.add("show");
  }
  function closeZoom() { if (zoom) { zoom.classList.remove("show"); var im = zoom.querySelector("img"); if (im) im.removeAttribute("src"); } }

  /* tap a launch / startup / problem card to open its page */
  document.addEventListener("click", function (e) {
    var t = e.target; if (!t || !t.closest) return;
    var mo = t.closest("[data-e37open]");
    if (mo) { e.preventDefault(); e.stopPropagation(); var k = mo.getAttribute("data-e37open").split(":"); open(k[0], k[1]); return; }
    if (t.closest("#ef37Item,#ef37Zoom")) return;
    var card = t.closest('article[data-content-key^="launch:"],article[data-content-key^="startup:"],article[data-content-key^="problem:"]');
    if (!card) return;
    if (t.closest("summary,.ef-vplay,button,input,textarea,select,label,[data-action],.comments-section,.ef-cta,.ef-link-row,.ef37-crow")) return;
    var a = t.closest("a");
    if (a && !a.querySelector(".launch-cover")) return;     /* real links keep working; only the cover link opens the page */
    var key = (card.getAttribute("data-content-key") || "").split(":");
    e.preventDefault(); open(key[0], key.slice(1).join(":"));
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") { if (zoom && zoom.classList.contains("show")) { closeZoom(); e.stopImmediatePropagation(); } else if (pv && pv.classList.contains("show")) { close(); e.stopImmediatePropagation(); } }
  }, true);

  /* a notification about a problem opens that problem */
  document.addEventListener("click", function (e) {
    var el = e.target.closest && e.target.closest('[data-action="open-notification-target"]');
    if (!el || el.dataset.targetType !== "problem") return;
    e.stopPropagation(); e.preventDefault();
    try { closeModal("notificationsModal"); } catch (er) {}
    var id = el.dataset.targetId;
    setTimeout(function () { if (window.efOpportunity) window.efOpportunity.openProblem(id); }, 200);
  }, true);

  /* shared links (#share~launch~ID ...) open the same page */
  function wrapShared() {
    var o = window.efOpenShared; if (typeof o !== "function" || o.__e37) return;
    var w = function (type, id) {
      if (type === "launch" || type === "startup") { try { var n = 0; while (window.efOverlayInfo && window.efOverlayInfo().open > 0 && n++ < 8) { if (!window.efCloseTopOverlay || !window.efCloseTopOverlay()) break; } } catch (e) {} return open(type, id); }
      if (type === "problem") { try { showPage("opportunity"); } catch (e) {} return window.efOpportunity ? window.efOpportunity.openProblem(id) : undefined; }
      return o.apply(this, arguments);
    };
    w.__e37 = true; window.efOpenShared = w;
  }

  /* likes / owners for problems use the same code as everything else */
  function wrapLikeHelpers() {
    var la = window.likeArrayFor;
    if (typeof la === "function" && !la.__e37) { var n1 = function (t) { return t === "problem" ? (window.efProblems || []) : la(t); }; n1.__e37 = true; window.likeArrayFor = n1; }
    var fo = window.findPostOwner;
    if (typeof fo === "function" && !fo.__e37) {
      var n2 = function (t, id) { if (t === "problem") { var it = (window.efProblems || []).find(function (x) { return String(x.id) === String(id); }); return it ? it.profile_id : null; } return fo(t, id); };
      n2.__e37 = true; window.findPostOwner = n2;
    }
  }
  function wrapLoad() {
    var l = window.loadCommunityData;
    if (typeof l === "function" && !l.__e37) {
      var w = async function () { var r = await l.apply(this, arguments); try { loadRatings(); if (window.efOpportunity) window.efOpportunity.reload(); } catch (e) {} return r; };
      w.__e37 = true; window.loadCommunityData = w;
    }
  }

  function init() {
    try { initForms(); wrapShared(); wrapLikeHelpers(); wrapLoad(); } catch (e) { console.warn("item-preview init", e); }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
  window.addEventListener("load", function () { init(); loadRatings(); });
})();
