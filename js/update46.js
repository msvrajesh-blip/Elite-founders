/* UPDATE 46: opportunities on Home, share cards in chats, Eagle context, feedback on open */
(function () {
  var db = function () { return typeof efSupabase !== "undefined" ? efSupabase : null; };
  var me = function () { return typeof currentUser !== "undefined" ? currentUser : null; };
  var T = { post: "posts", launch: "launches", idea: "ideas", startup: "startups", tool: "tools" };
  var el = function (tag, text, css) { var n = document.createElement(tag); n.textContent = text || ""; n.style.cssText = css || ""; return n; };
  var title = function (x) { return String(x.title || x.name || x.caption || x.description || "").slice(0, 120); };

  async function opportunities() {
    var at = document.getElementById("homePeople"), sec = at && at.closest(".section");
    if (!db() || !sec || document.getElementById("efHomeOpps")) return;
    var r = await db().from("problems").select("*").order("created_at", { ascending: false }).limit(3);
    if (!r.data || !r.data.length || document.getElementById("efHomeOpps")) return;
    var box = el("div", "", "margin:16px 0"); box.id = "efHomeOpps"; box.className = "section";
    box.appendChild(el("div", "New opportunities")).className = "section-title";
    r.data.forEach(function (p) {
      var b = el("button", title(p) || "Open opportunity", "display:block;width:100%;text-align:left;margin-top:8px;padding:14px;border:0;border-radius:14px;background:rgba(155,135,245,.14);color:inherit;font:inherit");
      b.type = "button"; b.onclick = function () { showPage("opportunity"); };
      box.appendChild(b);
    });
    sec.parentNode.insertBefore(box, sec);
  }

  var seen = {};
  function cards() {
    document.querySelectorAll(".msg-bubble,.nm-bubble").forEach(async function (b) {
      if (b.__card || !db()) return;
      var m = /(?:#share~|api\/share\?t=)(\w+)(?:~|&id=)([\w-]+)/.exec(b.textContent || "");
      if (!m || !T.hasOwnProperty(m[1])) return;
      b.__card = 1;
      var k = m[1] + m[2];
      seen[k] = seen[k] || Promise.resolve(db().from(T[m[1]]).select("*").eq("id", m[2]).maybeSingle());
      var x = (await seen[k]).data; if (!x) return;
      var c = el("div", "", "max-width:220px;margin-bottom:6px");
      var src = x.image_url || x.cover_url || x.logo_url;
      if (/^https:/.test(src || "")) { var i = el("img", "", "display:block;width:100%;border-radius:12px"); i.src = src; i.alt = ""; c.appendChild(i); }
      c.appendChild(el("strong", title(x), "display:block;margin-top:4px"));
      b.prepend(c);
    });
  }

  var about = {};
  async function aboutMe() {
    var u = me(); if (!u || !db()) return "";
    if (about[u.id]) return about[u.id];
    var q = function (t, col) { return db().from(t).select("*").eq(col, u.id).limit(8); };
    var r = await Promise.all([q("profiles", "id"), q("posts", "profile_id"), q("launches", "profile_id"), q("ideas", "profile_id")]);
    var p = (r[0].data || [])[0] || {};
    var work = [].concat(r[1].data || [], r[2].data || [], r[3].data || []).map(title).filter(Boolean);
    return (about[u.id] = ["Name: " + (p.name || ""), "Tagline: " + (p.tagline || ""), "Bio: " + (p.bio || ""), "Location: " + (p.location || ""),
      "Builds: " + (p.offer || ""), "Looking for: " + (p.looking_for || ""), "Own posts, launches, ideas: " + work.join("; ")].join("\n").slice(0, 2000));
  }
  var send = window.fetch;
  window.fetch = async function (url, opt) {
    if (url === "/api/eagle" && opt && typeof opt.body === "string") {
      try { var body = JSON.parse(opt.body); if (body.messages) { body.about = await aboutMe(); opt = Object.assign({}, opt, { body: JSON.stringify(body) }); } } catch (e) {}
    }
    return send.call(window, url, opt);
  };

  var timer;
  new MutationObserver(function () { clearTimeout(timer); timer = setTimeout(cards, 200); }).observe(document.documentElement, { childList: true, subtree: true });
  setTimeout(opportunities, 1500); setTimeout(opportunities, 5000);
  setTimeout(function () {
    try { if (me() && !localStorage.getItem("ef_feedback_sent") && !sessionStorage.getItem("ef_fb_asked") && window.efOpenFeedback) { sessionStorage.setItem("ef_fb_asked", "1"); window.efOpenFeedback(); } } catch (e) {}
  }, 30000);
})();
