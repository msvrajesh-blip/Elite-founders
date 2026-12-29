/* =========================================================
   UPDATE 28
   1) Optional link + capsule button on every post type   (efLinks)
   2) Polls in direct chats and Founder Networks            (efPolls)
   3) Tap a name in a chat to open that person's profile
   4) Instagram-style scrolling post viewer                 (efPostViewer)
   Works on top of the existing code: nothing here replaces an existing screen.
   ========================================================= */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return typeof escapeHtml === "function" ? escapeHtml(String(s == null ? "" : s)) : String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function sb() { return typeof efSupabase !== "undefined" ? efSupabase : null; }
  function me() { return typeof currentUser !== "undefined" ? currentUser : null; }
  function say(t) { if (typeof toast === "function") toast(t); }
  var ARROW = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7M8 7h9v9"/></svg>';
  var LINKI = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1"/></svg>';

  /* ---------------------------------------------------------
     1) LINK + CAPSULE BUTTON
     --------------------------------------------------------- */
  var TYPES = {
    post:   { modal: "postModal",    submit: "submit-post",    label: "Visit post",   list: "dbPosts",    edit: "openEditPost" },
    idea:   { modal: "ideaModal",    submit: "submit-idea",    label: "View idea",    list: "dbIdeas",    edit: "openEditIdea" },
    launch: { modal: "launchModal",  submit: "submit-launch",  label: "Visit launch", list: "dbLaunches", edit: "openEditLaunch", linkId: "launchUrl" },
    tool:   { modal: "toolModal",    submit: "submit-tool",    label: "Visit tool",   list: "dbTools",    edit: "openEditTool",   linkId: "toolUrl" },
    news:   { modal: "startupModal", submit: "submit-startup", label: "Visit link",   list: "dbStartups", edit: "openEditStartup" },
    project:{ label: "Visit project" }
  };
  var SUGGEST = ["Try the product", "Explore the project", "View the demo", "Join the launch", "Visit website"];

  /* a link is kept exactly as typed, only "https://" is added when it is missing */
  function cleanUrl(raw) {
    var v = String(raw || "").trim();
    if (!v || /\s/.test(v)) return "";
    if (!/^[a-z][a-z0-9+.-]*:/i.test(v)) v = "https://" + v.replace(/^\/+/, "");
    try {
      var u = new URL(v);
      if (u.protocol !== "http:" && u.protocol !== "https:") return "";
      if (!/^[^.]+\..{2,}$/.test(u.hostname) && u.hostname !== "localhost") return "";
      return v;
    } catch (e) { return ""; }
  }
  function hostOf(u) { try { return new URL(u).hostname.replace(/^www\./, ""); } catch (e) { return u; } }
  function labelFor(type, custom) { var c = String(custom || "").trim(); return c || (TYPES[type] && TYPES[type].label) || "Visit link"; }

  function boxOf(type) { var t = TYPES[type]; return t && t.modal ? document.querySelector("#" + t.modal + " .lk-box") : null; }
  function q(box, s) { return box.querySelector(s); }

  function build(type) {
    var t = TYPES[type]; if (!t || !t.modal) return;
    var modal = $(t.modal); if (!modal || modal.querySelector(".lk-box")) return;
    var btn = modal.querySelector('[data-action="' + t.submit + '"]'); if (!btn) return;
    var own = !!t.linkId;
    var box = document.createElement("div");
    box.className = "lk-box"; box.setAttribute("data-lk", type);
    box.innerHTML =
      (own ? "" : '<div class="field full lk-linkfield"><label for="lkLink_' + type + '">Link <span class="lk-opt">(optional)</span></label><input id="lkLink_' + type + '" class="lk-link" type="url" inputmode="url" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="https://your-link.com"></div>') +
      '<label class="lk-switch"><input type="checkbox" class="lk-on"><span class="lk-track" aria-hidden="true"><i></i></span><span class="lk-switch-text"><b>Add a button</b><small>A button under your post that opens a link</small></span></label>' +
      '<div class="lk-cta" hidden>' +
        '<div class="field full"><label for="lkUrl_' + type + '">Button link</label><input id="lkUrl_' + type + '" class="lk-url" type="url" inputmode="url" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="https://"></div>' +
        '<div class="field full"><label for="lkLab_' + type + '">Button label</label><input id="lkLab_' + type + '" class="lk-label" maxlength="28" autocomplete="off" placeholder="' + esc(t.label) + '"></div>' +
        '<div class="lk-chips" role="group" aria-label="Label ideas">' + SUGGEST.map(function (s) { return '<button type="button" class="lk-chip">' + esc(s) + "</button>"; }).join("") + "</div>" +
        '<div class="lk-prev"><span class="lk-prev-h">Preview</span><span class="ef-cta ef-cta-demo">' + '<span class="lk-prev-t">' + esc(t.label) + "</span>" + ARROW + "</span></div>" +
      "</div>" +
      '<p class="lk-err" role="alert" hidden></p>';
    btn.parentNode.insertBefore(box, btn);

    var on = q(box, ".lk-on"), cta = q(box, ".lk-cta"), url = q(box, ".lk-url"), lab = q(box, ".lk-label"), prevT = q(box, ".lk-prev-t"), link = q(box, ".lk-link"), err = q(box, ".lk-err");
    function linkVal() { return link ? link.value : ($(t.linkId) ? $(t.linkId).value : ""); }
    function paint() { prevT.textContent = labelFor(type, lab.value); }
    function clearErr() { err.hidden = true; box.querySelectorAll(".is-bad").forEach(function (e) { e.classList.remove("is-bad"); }); }
    on.addEventListener("change", function () {
      cta.hidden = !on.checked; clearErr();
      if (on.checked && !url.value.trim()) url.value = linkVal().trim();   /* start from the post's own link, the creator can change it */
      paint();
    });
    lab.addEventListener("input", function () { paint(); clearErr(); });
    url.addEventListener("input", clearErr);
    if (link) link.addEventListener("input", clearErr);
    box.addEventListener("click", function (e) { var c = e.target.closest(".lk-chip"); if (!c) return; lab.value = c.textContent; paint(); clearErr(); });
  }

  function resetBox(type) {
    var box = boxOf(type); if (!box) return;
    box.removeAttribute("data-edit");
    var l = q(box, ".lk-link"); if (l) l.value = "";
    q(box, ".lk-on").checked = false; q(box, ".lk-cta").hidden = true;
    q(box, ".lk-url").value = ""; q(box, ".lk-label").value = "";
    q(box, ".lk-prev-t").textContent = TYPES[type].label;
    q(box, ".lk-err").hidden = true;
  }
  function fillBox(type, row) {
    var box = boxOf(type); if (!box || !row) return;
    box.setAttribute("data-edit", "1");
    var l = q(box, ".lk-link"); if (l) l.value = row.link_url || "";
    var on = !!row.cta_enabled;
    q(box, ".lk-on").checked = on; q(box, ".lk-cta").hidden = !on;
    q(box, ".lk-url").value = row.cta_url || ""; q(box, ".lk-label").value = row.cta_label || "";
    q(box, ".lk-prev-t").textContent = labelFor(type, row.cta_label);
  }

  /* Called by the publish functions in auth.js before anything is uploaded or saved. */
  function check(type) {
    var box = boxOf(type), t = TYPES[type];
    if (!box) return { ok: true, payload: {} };
    var own = !!t.linkId, err = q(box, ".lk-err");
    function bad(msg, el) { err.textContent = msg; err.hidden = false; if (el) { el.classList.add("is-bad"); try { el.focus(); } catch (e) {} } box.scrollIntoView({ block: "center", behavior: "smooth" }); return { ok: false, payload: {} }; }
    var linkEl = own ? $(t.linkId) : q(box, ".lk-link");
    var linkRaw = linkEl ? linkEl.value.trim() : "", link = cleanUrl(linkRaw);
    if (!own && linkRaw && !link) return bad("That link doesn't look right. Use something like https://example.com", linkEl);
    var on = q(box, ".lk-on").checked, ctaRaw = q(box, ".lk-url").value.trim(), cta = cleanUrl(ctaRaw);
    if (on && !cta) return bad(ctaRaw ? "The button link doesn't look right. Use something like https://example.com" : "Add a link for the button, or turn the button off.", q(box, ".lk-url"));
    var label = q(box, ".lk-label").value.trim().slice(0, 28);
    var editing = box.getAttribute("data-edit") === "1";
    var payload = {};
    if (link || on || editing || label) {
      if (!own) payload.link_url = link || null;
      payload.cta_enabled = !!on;
      payload.cta_url = on ? cta : null;
      payload.cta_label = on && label ? label : null;
    }
    return { ok: true, payload: payload };
  }

  function fields(r) { r = r || {}; return { link_url: r.link_url || "", cta_enabled: !!r.cta_enabled, cta_url: r.cta_url || "", cta_label: r.cta_label || "" }; }

  /* what a published card shows: the link, then the capsule button (only when switched on and the URL is valid) */
  function cardHtml(x, type) {
    if (!x) return "";
    var h = "", own = !!(TYPES[type] && TYPES[type].linkId);
    var link = !own ? cleanUrl(x.link_url) : "";
    if (link) h += '<a class="ef-link-row" href="' + esc(link) + '" target="_blank" rel="noopener noreferrer nofollow ugc">' + LINKI + "<span>" + esc(hostOf(link)) + "</span></a>";
    var cta = x.cta_enabled ? cleanUrl(x.cta_url) : "";
    if (cta) h += '<div class="ef-cta-row"><a class="ef-cta" href="' + esc(cta) + '" target="_blank" rel="noopener noreferrer nofollow ugc" data-cta="' + esc(type) + '"><span>' + esc(labelFor(type, x.cta_label)) + "</span>" + ARROW + "</a></div>";
    return h;
  }

  function initLinks() {
    Object.keys(TYPES).forEach(function (k) {
      var t = TYPES[k]; if (!t.modal) return;
      build(k);
      var m = $(t.modal);
      if (m && !m.__lkWatch) {
        m.__lkWatch = true;
        new MutationObserver(function () { if (!m.classList.contains("show")) resetBox(k); }).observe(m, { attributes: true, attributeFilter: ["class"] });
      }
      var fn = t.edit && window[t.edit];
      if (typeof fn === "function" && !fn.__lk) {
        var w = function (id) {
          var r = fn.apply(this, arguments);
          try { var arr = (0, eval)("typeof " + t.list + '!=="undefined"?' + t.list + ":[]"); fillBox(k, arr.find(function (x) { return String(x.id) === String(id); })); } catch (e) {}
          return r;
        };
        w.__lk = true; window[t.edit] = w;
      }
    });
  }
  window.efLinks = Object.assign(window.efLinks || {}, { check: check });   /* fields / cardHtml / imageHtml live in links-core.js */

  /* ---------------------------------------------------------
     2) POLLS  (a poll is a normal chat message that starts with the poll marker, plus a row in `polls`)
     --------------------------------------------------------- */
  var PREFIX = "\uD83D\uDCCA Poll: ";
  var polls = new Map();        /* message id -> poll */
  var absent = new Map();       /* message id -> { t, n } : looked up, nothing found (yet) */
  var queue = new Set(), qTimer = null, voting = new Set();
  var PIC = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>';
  var TICK = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 5 5 9-10"/></svg>';

  function shape(r) {
    var uid = me() && me().id, votes = r.poll_votes || [];
    var opts = (r.poll_options || []).slice().sort(function (a, b) { return a.position - b.position; }).map(function (o) {
      return { id: o.id, label: o.label, n: votes.filter(function (v) { return v.option_id === o.id; }).length };
    });
    var voters = {}; votes.forEach(function (v) { voters[v.user_id] = 1; });
    return { id: r.id, ref: r.message_ref, question: r.question, multiple: !!r.multiple, options: opts, mine: new Set(votes.filter(function (v) { return v.user_id === uid; }).map(function (v) { return v.option_id; })), voters: Object.keys(voters).length, total: votes.length };
  }
  async function fetchPolls(refs) {
    var c = sb(); if (!c || !refs.length) return;
    var r = await c.from("polls").select("id,message_ref,question,multiple,poll_options(id,label,position),poll_votes(option_id,user_id)").in("message_ref", refs);
    if (r.error) { return; }   /* tables not created yet, or no access: the message simply stays a normal text message */
    var found = {};
    (r.data || []).forEach(function (row) { polls.set(String(row.message_ref), shape(row)); found[row.message_ref] = 1; });
    refs.forEach(function (ref) { if (!found[ref] && !polls.has(ref)) { var a = absent.get(ref) || { t: 0, n: 0 }; absent.set(ref, { t: Date.now(), n: a.n + 1 }); } });
  }
  function pollHtml(p) {
    var max = Math.max.apply(null, [1].concat(p.options.map(function (o) { return o.n; })));
    var base = p.multiple ? p.total : p.total;   /* percentage of all votes cast */
    var h = '<div class="ef-poll" data-poll="' + esc(p.id) + '" data-ref="' + esc(p.ref) + '"><div class="ef-poll-q">' + esc(p.question) + '</div><div class="ef-poll-hint">' + (p.multiple ? "Choose one or more" : "Choose one") + "</div>";
    p.options.forEach(function (o) {
      var pct = base ? Math.round(o.n * 100 / base) : 0, on = p.mine.has(o.id);
      h += '<button type="button" class="ef-poll-opt' + (on ? " on" : "") + '" data-opt="' + esc(o.id) + '" aria-pressed="' + on + '"><i class="ef-poll-bar" style="width:' + (o.n ? Math.max(4, Math.round(o.n * 100 / max)) : 0) + '%"></i>' +
        '<span class="ef-poll-chk" aria-hidden="true">' + (on ? TICK : "") + '</span><span class="ef-poll-lab">' + esc(o.label) + '</span><span class="ef-poll-n">' + o.n + (p.total ? " \u00B7 " + pct + "%" : "") + "</span></button>";
    });
    return h + '<div class="ef-poll-foot">' + p.voters + (p.voters === 1 ? " person" : " people") + " voted</div></div>";
  }
  function rows() { return document.querySelectorAll(".msg-row[data-message-id], .nm-row[data-message-id]"); }
  function paintRow(row) {
    var b = row.querySelector(".msg-bubble, .nm-bubble"); if (!b) return false;
    var ref = row.getAttribute("data-message-id"), p = polls.get(ref);
    if (!p) return false;
    var cur = b.querySelector(".ef-poll");
    var html = pollHtml(p);
    if (cur && cur.__sig === html) return true;
    var q = b.querySelector(".nm-quote");          /* keep a reply quote above the card */
    b.innerHTML = (q ? q.outerHTML : "") + html;
    b.classList.add("has-poll");
    var el = b.querySelector(".ef-poll"); if (el) el.__sig = html;
    return true;
  }
  var hydQ = 0;
  function hydrate() {
    hydQ = 0;
    var need = [];
    rows().forEach(function (row) {
      var b = row.querySelector(".msg-bubble, .nm-bubble"); if (!b) return;
      var ref = row.getAttribute("data-message-id");
      if (polls.has(ref)) { paintRow(row); return; }
      if (b.querySelector(".ef-poll")) return;
      var txt = (b.textContent || "").trim();
      if (txt.indexOf(PREFIX.trim()) !== 0 && txt.indexOf("Poll: ") === -1) return;
      var a = absent.get(ref);
      if (a && (a.n >= 4 || Date.now() - a.t < 1500)) return;
      need.push(ref);
    });
    if (need.length) { need.forEach(function (r) { queue.add(r); }); clearTimeout(qTimer); qTimer = setTimeout(flush, 60); }
  }
  async function flush() {
    var refs = Array.from(queue); queue.clear();
    try { await fetchPolls(refs); } catch (e) {}
    hydrate(); ensureChannel();
    if (refs.some(function (r) { return !polls.has(r); })) setTimeout(function () { schedule(); }, 1600);
  }
  function schedule() { if (!hydQ) hydQ = requestAnimationFrame(hydrate); }

  var chan = null, rt = null;
  function ensureChannel() {
    var c = sb(); if (chan || !c || !polls.size) return;
    try {
      chan = c.channel("ef-poll-votes").on("postgres_changes", { event: "*", schema: "public", table: "poll_votes" }, function () {
        clearTimeout(rt); rt = setTimeout(async function () {
          var refs = Array.from(polls.keys()).filter(function (r) { return document.querySelector('[data-message-id="' + (window.CSS && CSS.escape ? CSS.escape(r) : r) + '"]'); });
          try { await fetchPolls(refs); } catch (e) {} hydrate();
        }, 350);
      }).subscribe();
    } catch (e) { chan = null; }
  }

  async function vote(el) {
    var wrap = el.closest(".ef-poll"); if (!wrap) return;
    var u = me(), c = sb();
    if (!u || !c) { say("Please sign in to vote"); return; }
    var ref = wrap.getAttribute("data-ref"), p = polls.get(ref), opt = el.getAttribute("data-opt");
    if (!p || voting.has(p.id + opt)) return;
    voting.add(p.id + opt);
    var had = p.mine.has(opt), snap = { mine: new Set(p.mine), options: p.options.map(function (o) { return { id: o.id, label: o.label, n: o.n }; }), total: p.total, voters: p.voters };
    /* instant feedback */
    function bump(id, d) { p.options.forEach(function (o) { if (o.id === id) o.n = Math.max(0, o.n + d); }); p.total = Math.max(0, p.total + d); }
    if (had) { p.mine.delete(opt); bump(opt, -1); }
    else {
      if (!p.multiple) p.mine.forEach(function (id) { bump(id, -1); }), p.mine.clear();
      p.mine.add(opt); bump(opt, 1);
    }
    p.voters = Math.max(p.mine.size ? 1 : 0, p.voters);
    var row = wrap.closest("[data-message-id]"); if (row) paintRow(row);
    try {
      var r = had ? await c.from("poll_votes").delete().eq("poll_id", p.id).eq("option_id", opt).eq("user_id", u.id) : await c.from("poll_votes").insert({ poll_id: p.id, option_id: opt, user_id: u.id });
      if (r.error) throw r.error;
    } catch (e) {
      p.mine = snap.mine; p.options = snap.options; p.total = snap.total; p.voters = snap.voters;
      say(/join this network/i.test(String(e && e.message)) ? "Join this network to vote" : "Your vote could not be saved. Please try again.");
    }
    voting.delete(p.id + opt);
    try { await fetchPolls([ref]); } catch (e) {}
    if (row && row.isConnected) paintRow(row);
  }

  /* ----- creating a poll ----- */
  var sheet = null, ctx = null;
  function buildSheet() {
    if (sheet) return;
    sheet = document.createElement("div");
    sheet.id = "efPollSheet"; sheet.className = "ef-poll-sheet"; sheet.setAttribute("role", "dialog"); sheet.setAttribute("aria-modal", "true"); sheet.setAttribute("aria-label", "Create a poll");
    sheet.innerHTML =
      '<div class="ef-poll-card"><div class="ef-poll-head"><b>Create a poll</b><button type="button" class="ef-poll-x" data-pl="close" aria-label="Close">&times;</button></div>' +
      '<label class="ef-pl-l" for="plQ">Question</label><input id="plQ" class="ef-pl-in" maxlength="300" autocomplete="off" placeholder="Ask the group something">' +
      '<label class="ef-pl-l">Options</label><div id="plOpts"></div>' +
      '<button type="button" class="ef-pl-add" data-pl="add">+ Add option</button>' +
      '<label class="lk-switch ef-pl-multi"><input type="checkbox" id="plMulti"><span class="lk-track" aria-hidden="true"><i></i></span><span class="lk-switch-text"><b>Allow multiple answers</b><small>Off: each person picks one option</small></span></label>' +
      '<p class="lk-err" id="plErr" role="alert" hidden></p>' +
      '<button type="button" class="btn primary ef-pl-send" data-pl="send">Send poll</button></div>';
    document.body.appendChild(sheet);
    if (typeof window.efRegisterOverlay === "function") { try { window.efRegisterOverlay("pollsheet", sheet, closeSheet); } catch (e) {} }
    sheet.addEventListener("click", function (e) {
      if (e.target === sheet) { closeSheet(); return; }
      var b = e.target.closest("[data-pl]"); if (!b) return;
      var a = b.getAttribute("data-pl");
      if (a === "close") closeSheet();
      else if (a === "add") addOpt("", true);
      else if (a === "rm") { var list = $("plOpts"); if (list.children.length > 2) b.parentNode.remove(); renum(); }
      else if (a === "send") sendPoll(b);
    });
    sheet.addEventListener("keydown", function (e) { if (e.key === "Escape") { e.stopPropagation(); closeSheet(); } });
  }
  function renum() { Array.prototype.forEach.call($("plOpts").children, function (r, i) { r.querySelector("input").placeholder = "Option " + (i + 1); r.querySelector("[data-pl=rm]").hidden = $("plOpts").children.length <= 2; }); }
  function addOpt(v, focus) {
    var list = $("plOpts"); if (list.children.length >= 10) { say("A poll can have up to 10 options"); return; }
    var d = document.createElement("div"); d.className = "ef-pl-opt";
    d.innerHTML = '<input class="ef-pl-in" maxlength="120" autocomplete="off"><button type="button" class="ef-pl-rm" data-pl="rm" aria-label="Remove option">&times;</button>';
    d.querySelector("input").value = v || ""; list.appendChild(d); renum();
    if (focus) d.querySelector("input").focus();
  }
  function openSheet(c) {
    ctx = c; buildSheet();
    $("plQ").value = ""; $("plMulti").checked = false; $("plErr").hidden = true; $("plOpts").innerHTML = "";
    addOpt(""); addOpt("");
    sheet.classList.add("show"); setTimeout(function () { $("plQ").focus(); }, 80);
  }
  function closeSheet() { if (sheet) sheet.classList.remove("show"); ctx = null; }
  function sheetErr(m) { var e = $("plErr"); e.textContent = m; e.hidden = false; }

  async function sendPoll(btn) {
    var c = sb(), u = me(); if (!c || !u || !ctx) return;
    var q = $("plQ").value.trim().replace(/\s+/g, " ");
    var opts = Array.prototype.map.call($("plOpts").querySelectorAll("input"), function (i) { return i.value.trim().replace(/\s+/g, " "); }).filter(Boolean);
    var seen = {}, dup = false; opts.forEach(function (o) { var k = o.toLowerCase(); if (seen[k]) dup = true; seen[k] = 1; });
    if (!q) return sheetErr("Write the question first.");
    if (opts.length < 2) return sheetErr("Add at least two options.");
    if (dup) return sheetErr("Two options are the same. Make each one different.");
    var multiple = $("plMulti").checked, cx = ctx;
    btn.disabled = true; btn.textContent = "Sending...";
    var ref = null, kind = cx.kind, netId = cx.networkId || null;
    try {
      if (kind === "network") {
        ref = (crypto.randomUUID ? crypto.randomUUID() : null);
        var mi = await c.from("network_messages").insert({ id: ref, network_id: netId, sender_id: u.id, text: PREFIX + q });
        if (mi.error) throw mi.error;
      } else {
        var conv = (typeof currentConversationId !== "undefined") ? currentConversationId : null;
        if (!conv) throw new Error("Open a chat first");
        var md = await c.from("messages").insert({ conversation_id: conv, sender_id: u.id, text: PREFIX + q }).select("id").single();
        if (md.error) throw md.error;
        ref = String(md.data.id);
      }
      var pr = await c.from("polls").insert({ kind: kind, message_ref: ref, network_id: netId, question: q, multiple: multiple }).select("id").single();
      if (pr.error) throw pr.error;
      var oi = await c.from("poll_options").insert(opts.map(function (label, i) { return { poll_id: pr.data.id, label: label, position: i }; }));
      if (oi.error) { await c.from("polls").delete().eq("id", pr.data.id); throw oi.error; }
      closeSheet();
      absent.delete(ref); await fetchPolls([ref]); hydrate();
    } catch (e) {
      /* never leave a half-made poll in the chat */
      try { if (ref) await c.from(kind === "network" ? "network_messages" : "messages").delete().eq("id", ref); } catch (x) {}
      var msg = String(e && e.message || "");
      sheetErr(/relation .*polls|schema cache|does not exist/i.test(msg) ? "Polls need the update28.sql setup in Supabase first." : "The poll could not be sent. Please try again.");
    }
    btn.disabled = false; btn.textContent = "Send poll";
  }

  function addPollButtons() {
    /* UPDATE 29: the "+" menu replaces the separate poll buttons */
    Array.prototype.forEach.call(document.querySelectorAll(".ef-chat-composer > .ef-poll-btn, #nwComposer > .ef-poll-btn"), function (b) { b.remove(); });
    return;
    var dm = document.querySelector(".ef-chat-composer");
    if (dm && !dm.querySelector(".ef-poll-btn")) {
      var b = document.createElement("button"); b.type = "button"; b.className = "ef-chat-attach ef-poll-btn"; b.setAttribute("data-pl", "open-dm"); b.setAttribute("aria-label", "Create a poll"); b.innerHTML = PIC;
      var at = $("chatAttachBtn"); if (at && at.parentNode === dm) at.insertAdjacentElement("afterend", b); else dm.insertBefore(b, dm.firstChild);
    }
    var nw = $("nwComposer");
    if (nw && !nw.querySelector(".ef-poll-btn")) {
      var b2 = document.createElement("button"); b2.type = "button"; b2.className = "nw-attach ef-poll-btn"; b2.setAttribute("data-pl", "open-nw"); b2.setAttribute("aria-label", "Create a poll"); b2.innerHTML = PIC;
      var at2 = $("nwAttach"); if (at2 && at2.parentNode === nw) at2.insertAdjacentElement("afterend", b2); else nw.insertBefore(b2, nw.firstChild);
    }
  }

  /* ---------------------------------------------------------
     3) TAP A NAME IN A CHAT TO OPEN THAT PERSON'S PROFILE
     --------------------------------------------------------- */
  function openProfile(id) {
    if (!id || typeof viewProfile !== "function") return;
    var n = 0;
    while (window.efOverlayInfo && window.efOverlayInfo().open > 0 && n++ < 8) { if (!window.efCloseTopOverlay || !window.efCloseTopOverlay()) break; }
    var cm = $("chatModal");
    if (cm && cm.classList.contains("show") && typeof closeChat === "function") { try { closeChat(); } catch (e) {} }
    var ib = $("inboxModal");
    if (ib && ib.classList.contains("show") && typeof closeModal === "function") { try { closeModal("inboxModal"); } catch (e) {} }
    setTimeout(function () { viewProfile(String(id)); }, 70);
  }
  function nameTarget(t) {
    var el = t.closest(".nm-name, .nm-ava");
    if (el) { var row = el.closest(".nm-row"); var sid = row && row.getAttribute("data-sender"); if (sid && !(me() && sid === me().id)) return sid; return null; }
    el = t.closest("#chatPersonName, #chatPhotoDisplay");
    if (el) { var o = $("chatOtherId"); return o && o.value ? o.value : null; }
    return null;
  }
  function markNames() {
    document.querySelectorAll(".nm-row.theirs .nm-name:not([data-tap]), .nm-row.theirs .nm-ava:not(.ghost):not([data-tap])").forEach(function (el) { el.setAttribute("data-tap", "1"); el.setAttribute("role", "link"); el.setAttribute("tabindex", "0"); el.setAttribute("aria-label", "Open profile"); });
    ["chatPersonName", "chatPhotoDisplay"].forEach(function (id) { var el = $(id); if (el && !el.getAttribute("data-tap")) { el.setAttribute("data-tap", "1"); el.setAttribute("role", "link"); el.setAttribute("tabindex", "0"); el.setAttribute("aria-label", "Open profile"); } });
  }

  /* ---------------------------------------------------------
     4) INSTAGRAM-STYLE POST VIEWER
     --------------------------------------------------------- */
  var pv = null, pvList = null, pvScroll = null, pvSentinel = null, pvIO = null;
  var pvSeen = new Set(), pvLast = null, pvDone = false, pvBusy = false, pvAuthor = null, pvTok = 0;
  var pvStage = 0, pvCursor = null;   /* UPDATE 33: where the "keep scrolling" loader is (see STAGES) */

  function mapPost(p) {
    return { id: p.id, image_url: p.image_url, caption: p.caption || "", person: (p.profiles && p.profiles.name) || "Community member", avatar_url: (p.profiles && p.profiles.avatar_url) || null, profile_id: p.profile_id || null, created_at: p.created_at || null, link_url: p.link_url || "", cta_enabled: !!p.cta_enabled, cta_url: p.cta_url || "", cta_label: p.cta_label || "", video_url: p.video_url || "", video_meta: p.video_meta || null, gallery: p.gallery || null, audio_url: p.audio_url || "", audio_meta: p.audio_meta || null };
  }
  function buildViewer() {
    if (pv) return;
    pv = document.createElement("div");
    pv.id = "efPostViewer"; pv.className = "ef-pv"; pv.setAttribute("role", "dialog"); pv.setAttribute("aria-modal", "true"); pv.setAttribute("aria-label", "Posts");
    pv.innerHTML = '<div class="ef-pv-bar"><button type="button" class="ef-pv-back" data-pv="close" aria-label="Back">&#8592;</button><span class="ef-pv-title">Posts</span></div><div class="ef-pv-scroll"><div class="ef-pv-list"></div><div class="ef-pv-end" hidden>You are all caught up</div><div class="ef-pv-sentinel" aria-hidden="true"></div></div>';
    document.body.appendChild(pv);
    pvScroll = pv.querySelector(".ef-pv-scroll"); pvList = pv.querySelector(".ef-pv-list"); pvSentinel = pv.querySelector(".ef-pv-sentinel");
    pv.addEventListener("click", function (e) { if (e.target.closest("[data-pv=close]")) closeViewer(); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && pv.classList.contains("show") && !document.querySelector(".modal.show")) { e.stopImmediatePropagation(); closeViewer(); } }, true);
    if (typeof window.efRegisterOverlay === "function") { try { window.efRegisterOverlay("postviewer", pv, closeViewer); } catch (e) {} }
    if ("IntersectionObserver" in window) {
      pvIO = new IntersectionObserver(function (en) { if (en[0] && en[0].isIntersecting) loadMore(); }, { root: pvScroll, rootMargin: "900px 0px" });
      pvIO.observe(pvSentinel);
    }
  }
  var CARD_FN = { post: "postCard", idea: "ideaCard", startup: "startupCard", tool: "toolCard", launch: "launchCard" };
  function itemHtml(x, type) {
    var fn = window[CARD_FN[type || "post"]];
    return '<div class="ef-pv-item" data-pv-id="' + esc(x.id) + '">' + (typeof fn === "function" ? fn(x) : "") + "</div>";
  }
  function seenKey(x) { return (x.__type || "post") + ":" + x.id; }
  function addItems(items, atEnd) {
    var fresh = items.filter(function (x) { return x && (x.__type && x.__type !== "post" || x.image_url) && !pvSeen.has(seenKey(x)); });
    fresh.forEach(function (x) { pvSeen.add(seenKey(x)); });
    if (!fresh.length) return 0;
    /* (the type is passed explicitly: handing itemHtml straight to .map() used to pass the list index as the type, which left every card after the first one empty) */
    var html = fresh.map(function (x) { return itemHtml(x, x.__type || "post"); }).join("");
    if (atEnd) pvList.insertAdjacentHTML("beforeend", html); else pvList.insertAdjacentHTML("afterbegin", html);
    return fresh.length;
  }
  /* The scrolling feed keeps loading in this order: videos first, then photo posts, then every other kind of post.
     Inside each step, newest first. Each step is paged on its own, so nothing is loaded twice and nothing is skipped. */
  var PV_PAGE = 8;
  var STAGES = [
    { type: "post",    table: "posts",        sel: "*, profiles!posts_profile_id_fkey(name,avatar_url)", mode: "video" },
    { type: "launch",  table: "launches",     sel: "*",                            mode: "video" },
    { type: "post",    table: "posts",        sel: "*, profiles!posts_profile_id_fkey(name,avatar_url)", mode: "photo" },
    { type: "launch",  table: "launches",     sel: "*",                            mode: "photo" },
    { type: "idea",    table: "ideas",        sel: "*, profiles(name)" },
    { type: "startup", table: "startup_news", sel: "*, profiles(name)" },
    { type: "tool",    table: "tools",        sel: "*, profiles(name)" }
  ];
  function nextStage() { pvStage++; pvCursor = null; if (pvStage >= STAGES.length) pvDone = true; }
  async function loadMore() {
    if (pvBusy || pvDone || !sb()) return;
    pvBusy = true; var tok = pvTok, added = 0, guard = 0;
    try {
      while (!added && !pvDone && guard++ < 40) {
        var st = STAGES[pvStage];
        if (pvAuthor && st.type !== "post") { nextStage(); continue; }   /* a profile's own feed stays posts only */
        var qy = sb().from(st.table).select(st.sel);
        if (st.mode === "video") qy = qy.not("video_url", "is", null);
        else if (st.mode === "photo") qy = qy.is("video_url", null);
        if (pvCursor) qy = qy.lt("created_at", pvCursor);
        if (pvAuthor) qy = qy.eq("profile_id", pvAuthor);
        var r = await qy.order("created_at", { ascending: false }).limit(PV_PAGE);
        if (tok !== pvTok) return;
        if (r.error) { nextStage(); continue; }   /* one source failing never stops the rest of the feed */
        var rows = r.data || [];
        if (rows.length < PV_PAGE) nextStage(); else pvCursor = rows[rows.length - 1].created_at;
        var items = rows.map(function (row) { var it = st.type === "post" ? mapPost(row) : mapShared(st.type, row); it.__type = st.type; return it; });
        try { await attachLikesToItems(items, st.type); } catch (e) {}
        if (tok !== pvTok) return;
        added += addItems(items, true);
      }
    } finally { pvBusy = false; }
    if (pvDone) pv.querySelector(".ef-pv-end").hidden = !pvList.children.length;
    /* a short page (the last few videos, say) can leave the end of the list still close to the screen, and the observer only fires when the
       end comes into view, so keep going while less than about two screens of content is left below */
    if (!pvDone && pvScroll && pv.classList.contains("show") && (pvScroll.scrollHeight - pvScroll.scrollTop - pvScroll.clientHeight) < 1200) setTimeout(loadMore, 50);
  }
  /* The tapped post comes first, then the feed continues: videos, photos, everything else. */
  async function openViewer(card) {
    var key = String(card.getAttribute("data-content-key") || "").replace(/^post:/, "");
    if (!key || typeof postCard !== "function" || !sb()) return false;
    buildViewer();
    var page = card.closest(".page"); pvAuthor = null;
    var tok = ++pvTok;
    pvSeen = new Set(); pvStage = 0; pvCursor = null; pvDone = false; pvBusy = false; pvList.innerHTML = ""; pv.querySelector(".ef-pv-end").hidden = true;
    var item = (typeof dbPosts !== "undefined" ? dbPosts : []).find(function (p) { return String(p.id) === key; });
    if (!item) {
      try {
        var r = await sb().from("posts").select("*, profiles!posts_profile_id_fkey(name,avatar_url)").eq("id", key).maybeSingle();
        if (r && r.data) { item = mapPost(r.data); try { await attachLikesToItems([item], "post"); } catch (e) {} }
      } catch (e) {}
      if (tok !== pvTok) return true;
    }
    if (!item) return false;
    if (page && page.id === "profile" && item.profile_id) pvAuthor = item.profile_id;
    addItems([Object.assign({}, item, { __type: "post" })], true);
    pv.querySelector(".ef-pv-title").textContent = "Posts";
    pv.classList.add("show"); document.documentElement.classList.add("ef-pp-open");
    pvScroll.scrollTop = 0;
    return true;
  }
  function closeViewer() {
    if (!pv) return; pvTok++;
    pv.classList.remove("show"); document.documentElement.classList.remove("ef-pp-open");
    pvList.innerHTML = "";
  }
  /* open one item (a shared post, idea, launch...) straight in the viewer, no feed needed */
  function openItem(type, x, title) {
    buildViewer();
    pvTok++; pvSeen = new Set(); pvStage = 0; pvCursor = null; pvBusy = false; pvAuthor = null; pvDone = true;
    pvList.innerHTML = ""; pv.querySelector(".ef-pv-end").hidden = true;
    pv.querySelector(".ef-pv-title").textContent = title || "Post";
    x = Object.assign({}, x, { __type: type || "post" });
    pvList.insertAdjacentHTML("beforeend", itemHtml(x, x.__type)); pvSeen.add(seenKey(x));
    if (type === "post") pvDone = false;   /* the feed keeps loading below, like the normal viewer: videos, photos, everything else */
    pv.classList.add("show"); document.documentElement.classList.add("ef-pp-open");
    pvScroll.scrollTop = 0;
    if (type === "post") setTimeout(loadMore, 120);
  }
  var SHARE_SRC = { post: ["posts", "*, profiles!posts_profile_id_fkey(name,avatar_url)"], idea: ["ideas", "*, profiles(name)"], startup: ["startup_news", "*, profiles(name)"], tool: ["tools", "*, profiles(name)"], launch: ["launches", "*"] };
  var SHARE_TITLE = { post: "Post", idea: "Idea", startup: "Startup news", tool: "Tool", launch: "Launch" };
  function mapShared(type, r) {
    var person = (r.profiles && r.profiles.name) || "";
    if (!person) { try { var pp = (typeof dbPeople !== "undefined" ? dbPeople : []).find(function (p) { return p.id === r.profile_id; }); person = pp ? pp.name : ""; } catch (e) {} }
    var o = { id: r.id, person: person || "Community member", profile_id: r.profile_id || null, created_at: r.created_at || null };
    if (window.efLinks) Object.assign(o, window.efLinks.fields(r));
    if (type === "post") Object.assign(o, { image_url: r.image_url, caption: r.caption || "", avatar_url: (r.profiles && r.profiles.avatar_url) || null });
    else if (type === "idea") Object.assign(o, { title: r.title || "Untitled idea", text: r.description || "", type: r.category || "Idea", category: r.category || "Idea", skills: r.skills || "", image_url: r.image_url || null });
    else if (type === "startup") Object.assign(o, { title: r.title || "Untitled", text: r.description || "", image_url: r.image_url || null });
    else if (type === "tool") Object.assign(o, { name: r.name || "Untitled tool", text: r.description || "", url: r.url || "", category: r.category || "Tool", image_url: r.image_url || null });
    else if (type === "launch") Object.assign(o, { title: r.title || "Untitled launch", text: r.discription || "", category: r.category || "Launch", url: r.url || "", image_url: r.image_url || null });
    return o;
  }
  function closeOverlaysForShare() {
    var n = 0;
    while (window.efOverlayInfo && window.efOverlayInfo().open > 0 && n++ < 8) { if (!window.efCloseTopOverlay || !window.efCloseTopOverlay()) break; }
    var cm = $("chatModal"); if (cm && cm.classList.contains("show") && typeof closeChat === "function") { try { closeChat(); } catch (e) {} }
    var ib = $("inboxModal"); if (ib && ib.classList.contains("show") && typeof closeModal === "function") { try { closeModal("inboxModal"); } catch (e) {} }
    var net = document.querySelector(".nw-chat.show,.nw-page.show"); if (net) { net.classList.remove("show"); document.documentElement.classList.remove("nw-lock"); }
  }
  async function openShared(type, id) {
    if (type === "profile") { closeOverlaysForShare(); try { viewProfile(id); } catch (e) {} return; }
    if (type === "flash" && window.efOpenFlash) { closeOverlaysForShare(); window.efOpenFlash(id); return; }
    var src = SHARE_SRC[type], c = sb();
    if (!src || !id || !c) { say("That link does not look right."); return; }
    closeOverlaysForShare();
    var r = null;
    try { r = await c.from(src[0]).select(src[1]).eq("id", id).maybeSingle(); } catch (e) { r = { error: e }; }
    if (!r || r.error || !r.data) { say("That item may have been removed."); return; }
    /* a shared video post opens on the Reels screen */
    if (type === "post" && window.efReels && window.efReels.playable(r.data.video_url)) { window.efReels.open(id); return; }
    var x = mapShared(type, r.data);
    try { await attachLikesToItems([x], type); } catch (e) {}
    openItem(type, x, SHARE_TITLE[type]);
  }
  window.efOpenShared = openShared;
  window.efPostViewer = { openItem: openItem, open: function (card) { try { openViewer(card).then(function (ok) { if (ok === false && window.efPostPreviewOpen) window.efPostPreviewOpen(card); }); return true; } catch (e) { return false; } } };

  /* ---------------------------------------------------------
     wiring
     --------------------------------------------------------- */
  document.addEventListener("click", function (e) {
    var t = e.target; if (!t || !t.closest) return;
    var o = t.closest(".ef-poll-opt");
    if (o) { e.stopPropagation(); e.preventDefault(); vote(o); return; }
    var pb = t.closest("[data-pl=open-dm], [data-pl=open-nw]");
    if (pb) {
      e.stopPropagation(); e.preventDefault();
      if (!me()) { say("Please sign in first"); return; }
      if (pb.getAttribute("data-pl") === "open-nw") {
        var cur = window.efNetworks && window.efNetworks.current && window.efNetworks.current();
        if (!cur || !cur.id) { say("Open a network chat first"); return; }
        openSheet({ kind: "network", networkId: cur.id });
      } else openSheet({ kind: "dm" });
      return;
    }
    var pid = nameTarget(t);
    if (pid) { e.stopPropagation(); e.preventDefault(); openProfile(pid); }
  }, true);
  document.addEventListener("keydown", function (e) {
    if (e.key !== "Enter" && e.key !== " ") return;
    var pid = e.target && e.target.closest ? nameTarget(e.target) : null;
    if (pid) { e.preventDefault(); openProfile(pid); }
  }, true);

  var mo = 0;
  function onMutations() { if (mo) return; mo = requestAnimationFrame(function () { mo = 0; addPollButtons(); markNames(); hydrate(); initLinks(); }); }
  function start() {
    initLinks(); addPollButtons(); markNames(); hydrate();
    try { var dl = window.__efDeepLink; if (dl) { window.__efDeepLink = null; var pr = String(dl).split("~"); if (pr[1] && pr[2]) setTimeout(function () { openShared(pr[1], pr[2]); }, 150); } } catch (e) {}
    new MutationObserver(onMutations).observe(document.body, { childList: true, subtree: true });
    window.addEventListener("ef-poll-refresh", function () { hydrate(); });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
