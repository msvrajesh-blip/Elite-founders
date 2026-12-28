/* opportunity.js (UPDATE 37)
   - Opportunity page: members raise problems; others find them, open the full page and contact the founder.
   - Build Board: EliteFounders officials only write; everyone reads (work, collaborations, helped projects/startups).
   - Clear chat (for you only): shared helper + the private chat menu.
   - People card: whole card opens the profile (keyboard too).
   Needs js/item-preview.js (window.ef37) and supabase/update37.sql. */
(function () {
  "use strict";
  var A = window.ef37; if (!A) return;
  var $ = function (id) { return document.getElementById(id); };
  var esc = A.esc, db = A.db, me = A.me, say = A.say, ic = A.ic, httpUrl = A.httpUrl;

  /* small in-app confirm (no browser dialog) */
  function confirmSheet(o) {
    var old = $("ef37Confirm"); if (old) old.remove();
    var w = document.createElement("div"); w.id = "ef37Confirm"; w.className = "ef37-confirm";
    w.innerHTML = '<div class="ef37-cbg" data-c="no"></div><div class="ef37-csheet" role="alertdialog" aria-modal="true"><b>' + esc(o.title) + "</b><p>" + esc(o.text) + '</p><div class="ef37-cbtn"><button type="button" class="btn" data-c="no">Cancel</button><button type="button" class="btn ' + (o.danger ? "ef37-danger" : "primary") + '" data-c="yes">' + esc(o.ok || "OK") + "</button></div></div>";
    document.body.appendChild(w);
    requestAnimationFrame(function () { w.classList.add("show"); });
    w.addEventListener("click", function (e) {
      var b = e.target.closest("[data-c]"); if (!b) return;
      w.classList.remove("show"); setTimeout(function () { w.remove(); }, 200);
      if (b.getAttribute("data-c") === "yes" && o.onOk) o.onOk();
    });
  }
  A.confirmSheet = confirmSheet;

  /* =========================================================
     CLEAR CHAT (per person; the other side keeps their copy)
     ========================================================= */
  var CL = { map: {}, uid: null, p: null };
  function clReset() { CL.map = {}; CL.uid = null; CL.p = null; }
  window.efChatClear = {
    at: function (kind, id) { var u = me(); if (!u || CL.uid !== u.id) return null; return CL.map[kind + ":" + id] || null; },
    load: function () {
      var u = me(), c = db(); if (!u || !c) { clReset(); return Promise.resolve(); }
      if (CL.uid === u.id && CL.p) return CL.p;
      CL.uid = u.id; CL.map = {};
      CL.p = Promise.resolve(c.from("chat_clears").select("kind,ref_id,cleared_at").limit(1000)).then(function (r) {
        if (r && !r.error) (r.data || []).forEach(function (x) { CL.map[x.kind + ":" + x.ref_id] = x.cleared_at; });
        else console.warn("chat_clears", r && r.error && r.error.message);
      }).catch(function () {});
      return CL.p;
    },
    save: async function (kind, id) {
      var u = me(), c = db(); if (!u || !c || !id) return null;
      try {
        await c.from("chat_clears").delete().eq("kind", kind).eq("ref_id", id).eq("user_id", u.id);
        var r = await c.from("chat_clears").insert({ user_id: u.id, kind: kind, ref_id: id }).select("cleared_at").single();
        if (r.error || !r.data) throw (r.error || new Error("no row"));
        if (CL.uid !== u.id) { CL.uid = u.id; CL.map = {}; CL.p = Promise.resolve(); }
        CL.map[kind + ":" + id] = r.data.cleared_at;
        return r.data.cleared_at;
      } catch (e) { console.warn("clear chat", e && e.message); return null; }
    }
  };

  var DOTS = '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><circle cx="12" cy="5" r="1.9"/><circle cx="12" cy="12" r="1.9"/><circle cx="12" cy="19" r="1.9"/></svg>';
  function initChatMenu() {
    var head = document.querySelector("#chatModal .ef-chat-head");
    if (!head || head.querySelector(".ef37-chatdots")) return;
    var close = head.querySelector(".close");
    var b = document.createElement("button"); b.type = "button"; b.className = "ef37-chatdots"; b.setAttribute("data-e37c", "menu"); b.setAttribute("aria-label", "Chat options"); b.innerHTML = DOTS;
    var m = document.createElement("div"); m.className = "ef37-cmenu"; m.hidden = true; m.innerHTML = '<button type="button" data-e37c="clear">Clear chat</button>';
    head.insertBefore(b, close); head.appendChild(m);
    var seen = document.getElementById("seenToggle"); if (seen) m.prepend(seen.parentElement);
    head.addEventListener("click", function (e) {
      var t = e.target.closest("[data-e37c]"); if (!t) return;
      var a = t.getAttribute("data-e37c");
      if (a === "menu") { m.hidden = !m.hidden; return; }
      if (a === "clear") { m.hidden = true; askClearDm(); }
    });
    document.addEventListener("click", function (e) { if (!m.hidden && !e.target.closest(".ef37-chatdots,.ef37-cmenu")) m.hidden = true; });
    new MutationObserver(function () { if (!$("chatModal").classList.contains("show")) m.hidden = true; }).observe($("chatModal"), { attributes: true, attributeFilter: ["class"] });
  }
  function askClearDm() {
    var conv = typeof currentConversationId !== "undefined" ? currentConversationId : null;
    if (!conv) { say("Open a chat first"); return; }
    confirmSheet({ title: "Clear this chat?", text: "All messages are removed from your screen. The other person keeps their copy.", ok: "Clear chat", danger: true, onOk: async function () {
      var at = await window.efChatClear.save("dm", conv);
      if (!at) { say("Could not clear the chat. Please try again.", "error"); return; }
      try { await db().from("messages").update({ seen: true }).eq("conversation_id", conv).neq("sender_id", me().id).eq("seen", false); } catch (e) {}
      try { if (typeof renderMessages === "function") renderMessages([]); } catch (e) {}
      try { if (typeof efChatStoreSet === "function") efChatStoreSet([]); } catch (e) {}
      try { if (typeof window.efClearMessageCache === "function") window.efClearMessageCache(); if (typeof scheduleMessageBadgeRefresh === "function") scheduleMessageBadgeRefresh(0); } catch (e) {}
      say("Chat cleared");
    } });
  }

  /* =========================================================
     OPPORTUNITY (problems)
     ========================================================= */
  var P = { items: [], filter: "all", q: "", loaded: false, loading: null, editing: null, saving: false };
  window.efProblems = P.items;
  var CATS = ["Technology", "Finance", "Education", "Health", "Retail & business", "Agriculture", "Logistics", "Marketing", "Legal & compliance", "Other"];

  function mapProblem(r) {
    var pr = r.profiles || {};
    return { id: r.id, profile_id: r.profile_id, title: r.title || "", text: r.description || "", category: r.category || "", business_name: r.business_name || "", founders: r.founders || "", location: r.location || "",
      urgency: r.urgency || "medium", help_needed: r.help_needed || "", budget: r.budget || "", image_url: r.image_url || null, gallery: Array.isArray(r.gallery) ? r.gallery : [], link_url: r.link_url || "", status: r.status || "open",
      created_at: r.created_at, person: pr.name || "Community member", avatar_url: pr.avatar_url || null };
  }
  async function loadProblems() {
    var c = db(); if (!c) return;
    if (P.loading) return P.loading;
    P.loading = (async function () {
      try {
        var res = await Promise.all([
          c.from("problems").select("*, profiles(name,avatar_url)").order("created_at", { ascending: false }).limit(120),
          c.from("likes").select("post_id,profile_id").eq("post_type", "problem")
        ]);
        if (res[0].error) { console.warn("problems", res[0].error.message); P.error = true; }
        else {
          P.error = false;
          var counts = {}, mine = {}, u = me();
          (res[1].data || []).forEach(function (l) { counts[l.post_id] = (counts[l.post_id] || 0) + 1; if (u && l.profile_id === u.id) mine[l.post_id] = true; });
          P.items = (res[0].data || []).map(mapProblem);
          P.items.forEach(function (x) { x.like_count = counts[x.id] || 0; x.liked_by_me = !!mine[x.id]; });
          window.efProblems = P.items;
        }
        P.loaded = true;
      } catch (e) { console.warn("problems", e && e.message); P.error = true; P.loaded = true; }
      P.loading = null; renderProblems();
    })();
    return P.loading;
  }
  function problemCard(x) {
    var img = httpUrl(x.image_url), ug = x.urgency || "medium";
    var tags = '<span class="card-label">' + esc(x.category || "Problem") + '</span><span class="ef37-tag urg-' + esc(ug) + '">' + esc(ug.charAt(0).toUpperCase() + ug.slice(1)) + "</span>" + (x.status === "solved" ? '<span class="ef37-tag ok">Solved</span>' : "");
    var by = typeof byLine === "function" ? byLine(x, "Raised by") : "<span>" + esc(x.person) + "</span>";
    return '<article data-content-key="problem:' + esc(x.id) + '" class="card ef37-pcard' + (x.status === "solved" ? " is-solved" : "") + '">' +
      (img ? '<div class="ef-card-img"><img src="' + esc(img) + '" alt="" loading="lazy" decoding="async"></div>' : "") +
      '<div class="ef37-ptop">' + tags + "</div><h3>" + esc(x.title) + "</h3>" +
      '<div class="ef37-psnip">' + esc(x.text) + "</div>" +
      '<div class="meta">' + by + (x.help_needed ? "<span>Needs: " + esc(x.help_needed) + "</span>" : "") + "</div>" +
      A.cardRow("problem", x) +
      (typeof engagementBlock === "function" ? engagementBlock("problem", x.id, x.like_count, x.liked_by_me) : "") + "</article>";
  }
  function filtered() {
    var q = P.q.trim().toLowerCase(), u = me();
    return P.items.filter(function (x) {
      if (P.filter === "open" && x.status === "solved") return false;
      if (P.filter === "solved" && x.status !== "solved") return false;
      if (P.filter === "urgent" && !(x.urgency === "high" && x.status !== "solved")) return false;
      if (P.filter === "mine" && !(u && x.profile_id === u.id)) return false;
      if (q && (x.title + " " + x.text + " " + x.category + " " + x.business_name + " " + x.location + " " + x.help_needed + " " + x.person).toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
  }
  function renderProblems() {
    var g = $("opportunityGrid"); if (!g) return;
    var list = filtered(), h;
    if (!P.loaded) h = '<div class="empty" style="grid-column:1/-1">Loading problems…</div>';
    else if (P.error) h = '<div class="empty" style="grid-column:1/-1">Could not load problems. Please check your connection and try again.</div>';
    else if (!list.length) h = '<div class="empty" style="grid-column:1/-1">' + (P.items.length ? "No problems match this filter." : "No problems raised yet. Be the first to raise one.") + "</div>";
    else h = list.map(problemCard).join("");
    if (g.__h !== h) { g.__h = h; g.innerHTML = h; }
    try { if (A.R && A.R.loaded === false && A.loadRatings) A.loadRatings(); } catch (e) {}
    var cnt = $("opportunityCount"); if (cnt) cnt.textContent = P.loaded && !P.error ? P.items.filter(function (x) { return x.status !== "solved"; }).length + " open" : "";
    window.efProblems = P.items;
  }

  /* ---- raise / edit a problem ---- */
  function buildModal() {
    var m = $("problemModal"); if (m) return m;
    m = document.createElement("div"); m.className = "modal"; m.id = "problemModal";
    m.innerHTML = '<div class="modal-box"><div class="modal-head"><div><b id="pbTitle">Raise a problem</b><div style="font-size:11px;color:var(--muted);margin-top:4px">Describe a real problem. Founders who can solve it will contact you.</div></div><button class="close" data-action="close-problem" type="button">×</button></div>' +
      '<div class="form-grid" id="pbGrid">' +
      '<div class="field full"><label>Problem title</label><input id="pbTitleIn" maxlength="140" placeholder="e.g. Small shops can\'t track customer credit"></div>' +
      '<div class="field full"><label>Category</label><select id="pbCat">' + CATS.map(function (c) { return "<option>" + esc(c) + "</option>"; }).join("") + "</select></div>" +
      '<div class="field full"><label>Describe the problem</label><textarea id="pbDesc" maxlength="4000" placeholder="Who faces it, what goes wrong, what you have tried"></textarea></div>' +
      '<div class="field full"><label>Urgency</label><select id="pbUrg"><option value="low">Low</option><option value="medium" selected>Medium</option><option value="high">High</option></select></div>' +
      '<div class="field full"><label>Help needed <span class="ef37-opt">(optional)</span></label><input id="pbHelp" maxlength="200" placeholder="e.g. Developer, Co-founder, Mentor, Investor"></div>' +
      '<div class="field full"><label>Budget <span class="ef37-opt">(optional)</span></label><input id="pbBudget" maxlength="80" placeholder="e.g. \u20B95,000 or Equity"></div>' +
      '<div class="field full"><label>Link <span class="ef37-opt">(optional)</span></label><input id="pbLink" placeholder="https://"></div>' +
      '</div><button class="btn primary" id="pbSave" type="button" style="width:100%;margin-top:16px" data-action="submit-problem">Raise problem</button></div>';
    document.body.appendChild(m);
    A.buildExtras($("pbGrid"), "problem", { max: 5, photoLabel: "Photos", bizLabel: "Business / startup name" });
    new MutationObserver(function () { if (!m.classList.contains("show")) { A.extrasReset($("pbGrid"), "problem"); P.editing = null; } }).observe(m, { attributes: true, attributeFilter: ["class"] });
    return m;
  }
  function openProblemForm(item) {
    var u = me();
    if (!u) { say("Please sign in to raise a problem"); try { openLogin(); } catch (e) {} return; }
    var m = buildModal(); P.editing = item ? item.id : null;
    $("pbTitle").textContent = item ? "Edit your problem" : "Raise a problem";
    $("pbSave").textContent = item ? "Save changes" : "Raise problem";
    $("pbTitleIn").value = item ? item.title : ""; $("pbDesc").value = item ? item.text : "";
    $("pbCat").value = item && CATS.indexOf(item.category) >= 0 ? item.category : CATS[0];
    $("pbUrg").value = item ? item.urgency : "medium"; $("pbHelp").value = item ? item.help_needed : ""; $("pbBudget").value = item ? item.budget : ""; $("pbLink").value = item ? item.link_url : "";
    var photos = item ? [item.image_url].concat(item.gallery || []).filter(httpUrl) : [];
    A.extrasFill($("pbGrid"), "problem", item ? Object.assign({}, item, { gallery: photos }) : null);
    m.classList.add("show");
  }
  async function saveProblem() {
    if (P.saving) return;
    var u = me(), c = db(); if (!u || !c) { say("Please sign in"); return; }
    var title = $("pbTitleIn").value.trim(), desc = $("pbDesc").value.trim();
    if (title.length < 4) { say("Please describe the problem in a short title"); return; }
    if (desc.length < 10) { say("Please add a few more details"); return; }
    var link = "";
    if ($("pbLink").value.trim()) { link = window.efLinks ? window.efLinks.cleanUrl($("pbLink").value) : $("pbLink").value.trim(); if (!link) { say("That link does not look right"); return; } }
    P.saving = true; var btn = $("pbSave"), label = btn.textContent; btn.disabled = true; btn.textContent = "Saving…";
    try {
      if (!(await A.extrasUpload("problem", "problems"))) return;
      var ex = A.extrasValues($("pbGrid"), "problem"), photos = ex.gallery;
      var row = { title: title, description: desc, category: $("pbCat").value, urgency: $("pbUrg").value, help_needed: $("pbHelp").value.trim() || null, budget: $("pbBudget").value.trim() || null,
        link_url: link || null, business_name: ex.business_name, founders: ex.founders, location: ex.location, image_url: photos[0] || null, gallery: photos.slice(1, 6), updated_at: new Date().toISOString() };
      var r = P.editing ? await c.from("problems").update(row).eq("id", P.editing).eq("profile_id", u.id) : await c.from("problems").insert(Object.assign({ profile_id: u.id }, row));
      if (r.error) { say("Problem could not be saved: " + r.error.message, "error"); return; }
      var was = !!P.editing; $("problemModal").classList.remove("show");
      say(was ? "Problem updated" : "Problem raised");
      await loadProblems();
    } catch (e) { say("Problem could not be saved. Please try again.", "error"); }
    finally { P.saving = false; btn.disabled = false; btn.textContent = label; }
  }
  async function removeProblem(id) {
    var u = me(), c = db(); if (!u || !c) return;
    confirmSheet({ title: "Delete this problem?", text: "This cannot be undone.", ok: "Delete", danger: true, onOk: async function () {
      var r = await c.from("problems").delete().eq("id", id).eq("profile_id", u.id);
      if (r.error) { say("Could not delete: " + r.error.message, "error"); return; }
      say("Problem deleted"); await loadProblems();
    } });
  }
  async function toggleSolved(id) {
    var u = me(), c = db(), it = P.items.find(function (x) { return String(x.id) === String(id); }); if (!u || !c || !it) return;
    var next = it.status === "solved" ? "open" : "solved";
    var r = await c.from("problems").update({ status: next, updated_at: new Date().toISOString() }).eq("id", id).eq("profile_id", u.id);
    if (r.error) { say("Could not update: " + r.error.message, "error"); return; }
    it.status = next; renderProblems(); say(next === "solved" ? "Marked as solved" : "Marked as open");
  }
  async function openProblem(id) {
    if (!P.loaded) await loadProblems();
    var it = P.items.find(function (x) { return String(x.id) === String(id); });
    if (!it) { var r = await db().from("problems").select("*, profiles(name,avatar_url)").eq("id", id).maybeSingle(); if (r && r.data) { it = mapProblem(r.data); it.like_count = 0; } }
    if (!it) { say("That problem may have been removed."); return; }
    A.openItem("problem", it.id, it);
  }
  window.efOpportunity = { reload: function () { if (P.loaded || $("opportunity") && $("opportunity").classList.contains("active")) loadProblems(); checkOfficial(); window.efChatClear.load(); }, edit: function (id) { var it = P.items.find(function (x) { return String(x.id) === String(id); }); if (it) openProblemForm(it); }, remove: removeProblem, toggleSolved: toggleSolved, openProblem: openProblem };

  /* =========================================================
     BUILD BOARD (EliteFounders officials only)
     ========================================================= */
  var B = { items: [], official: false, loaded: false, error: false, editing: null, saving: false, imgFile: null, imgUrl: "", open: {} };
  var KIND = { work: "Our work", collab: "Collaboration", helped: "Helped project / startup" };
  var KIND_WITH = { work: "For", collab: "With", helped: "Helped" };
  async function checkOfficial() {
    var u = me(), c = db(), was = B.official;
    if (!u || !c) B.official = false;
    else { try { var r = await c.from("ef_officials").select("email").limit(1); B.official = !!(r && !r.error && r.data && r.data.length); } catch (e) { B.official = false; } }
    if (was !== B.official) renderBoardUI();
    paintBoardAdd();
  }
  function paintBoardAdd() { var b = $("boardAdd"); if (b) b.hidden = !B.official; }
  async function loadBoard() {
    var c = db(); if (!c) return;
    try {
      var r = await c.from("build_board").select("*").order("created_at", { ascending: false }).limit(200);
      if (r.error) { console.warn("build_board", r.error.message); B.error = true; } else { B.items = r.data || []; B.error = false; }
    } catch (e) { B.error = true; }
    B.loaded = true; renderBoardUI();
  }
  function boardCard(x) {
    var img = httpUrl(x.image_url), link = httpUrl(x.link_url), long = (x.description || "").length > 160, open = !!B.open[x.id];
    return '<article class="card ef37-bcard" data-bid="' + esc(x.id) + '">' + (img ? '<div class="ef-card-img"><img src="' + esc(img) + '" alt="" loading="lazy" decoding="async"></div>' : "") +
      '<div class="card-label">' + esc(KIND[x.kind] || "EliteFounders") + "</div><h3>" + esc(x.title) + "</h3>" +
      (x.partner_name ? '<div class="ef37-bwith">' + esc(KIND_WITH[x.kind] || "With") + " <b>" + esc(x.partner_name) + "</b></div>" : "") +
      (x.description ? '<div class="ef37-bdesc' + (open ? "" : " clamp") + '">' + esc(x.description) + "</div>" + (long ? '<button type="button" class="text-link" data-e37b="more">' + (open ? "Show less" : "Read more") + "</button>" : "") : "") +
      (link ? '<div class="meta"><a href="' + esc(link) + '" target="_blank" rel="noopener noreferrer">' + esc(window.efLinks ? window.efLinks.hostOf(link) : "Open") + " \u2192</a></div>" : "") +
      (B.official ? '<div class="meta" style="margin-top:10px;gap:10px"><button type="button" class="text-link" data-e37b="edit">Edit</button><button type="button" class="text-link" data-e37b="del" style="color:#b3413c">Delete</button></div>' : "") + "</article>";
  }
  function renderBoardUI() {
    var g = $("boardGrid"); if (!g) return;
    var f = typeof boardFilter !== "undefined" ? boardFilter : "All";
    var list = f === "All" ? B.items : B.items.filter(function (x) { return x.kind === f; }), h;
    if (!B.loaded) h = '<div class="empty" style="grid-column:1/-1">Loading…</div>';
    else if (B.error) h = '<div class="empty" style="grid-column:1/-1">Could not load the Build Board. Please try again.</div>';
    else if (!list.length) h = '<div class="empty" style="grid-column:1/-1">' + (B.official ? "Nothing here yet. Tap \u201C+ Add entry\u201D to share what EliteFounders built, a collaboration, or a project you helped." : "EliteFounders will share what it has built, its collaborations, and the projects and startups it has helped here.") + "</div>";
    else h = list.map(boardCard).join("");
    if (g.__h !== h) { g.__h = h; g.innerHTML = h; }
    paintBoardAdd();
  }
  window.renderBoard = renderBoardUI;   /* render.js calls renderBoard(); this replaces the old idea list */

  function buildBoardModal() {
    var m = $("boardModal"); if (m) return m;
    m = document.createElement("div"); m.className = "modal"; m.id = "boardModal";
    m.innerHTML = '<div class="modal-box"><div class="modal-head"><div><b id="bbHead">Add to the Build Board</b><div style="font-size:11px;color:var(--muted);margin-top:4px">Only EliteFounders officials can add entries.</div></div><button class="close" data-action="close-board" type="button">×</button></div><div class="form-grid">' +
      '<div class="field full"><label>Type</label><select id="bbKind"><option value="work">Our work (built by EliteFounders)</option><option value="collab">Collaboration</option><option value="helped">Helped project / startup</option></select></div>' +
      '<div class="field full"><label>Title</label><input id="bbTitle" maxlength="140" placeholder="e.g. Ramana Tailors ordering app"></div>' +
      '<div class="field full"><label>Client / partner / startup <span class="ef37-opt">(optional)</span></label><input id="bbPartner" maxlength="120" placeholder="Who it was for or with"></div>' +
      '<div class="field full"><label>What was done</label><textarea id="bbDesc" maxlength="3000" placeholder="What EliteFounders built or helped with, and the result"></textarea></div>' +
      '<div class="field full"><label>Link <span class="ef37-opt">(optional)</span></label><input id="bbLink" placeholder="https://"></div>' +
      '<div class="field full"><label>Photo <span class="ef37-opt">(optional)</span></label><div class="ef37-thumbs" id="bbThumb"></div><label class="btn small ef37-addph">Choose photo<input type="file" id="bbFile" accept="image/*" hidden></label></div>' +
      '</div><button class="btn primary" id="bbSave" type="button" style="width:100%;margin-top:16px" data-action="submit-board">Save entry</button></div>';
    document.body.appendChild(m);
    $("bbFile").addEventListener("change", function (e) {
      var f = e.target.files && e.target.files[0]; e.target.value = ""; if (!f || !/^image\//i.test(f.type)) return;
      B.imgFile = f; try { B.imgUrl = URL.createObjectURL(f); } catch (er) { B.imgUrl = ""; } paintBoardThumb();
    });
    $("bbThumb").addEventListener("click", function (e) { if (e.target.closest("[data-rm]")) { B.imgFile = null; B.imgUrl = ""; paintBoardThumb(); } });
    return m;
  }
  function paintBoardThumb() { var t = $("bbThumb"); t.hidden = !B.imgUrl; t.innerHTML = B.imgUrl ? '<span class="ef37-th"><img src="' + esc(B.imgUrl) + '" alt=""><button type="button" data-rm="1" aria-label="Remove photo">&times;</button></span>' : ""; }
  function openBoardForm(item) {
    if (!B.official) { say("Only EliteFounders officials can add to the Build Board"); return; }
    var m = buildBoardModal(); B.editing = item ? item.id : null; B.imgFile = null; B.imgUrl = item && item.image_url ? item.image_url : "";
    $("bbHead").textContent = item ? "Edit entry" : "Add to the Build Board";
    $("bbKind").value = item ? item.kind : "work"; $("bbTitle").value = item ? item.title : ""; $("bbPartner").value = item ? item.partner_name || "" : "";
    $("bbDesc").value = item ? item.description || "" : ""; $("bbLink").value = item ? item.link_url || "" : ""; paintBoardThumb(); m.classList.add("show");
  }
  async function saveBoard() {
    if (B.saving) return; var c = db(); if (!c || !B.official) return;
    var title = $("bbTitle").value.trim(); if (title.length < 2) { say("Please add a title"); return; }
    var link = ""; if ($("bbLink").value.trim()) { link = window.efLinks ? window.efLinks.cleanUrl($("bbLink").value) : $("bbLink").value.trim(); if (!link) { say("That link does not look right"); return; } }
    B.saving = true; var btn = $("bbSave"), lab = btn.textContent; btn.disabled = true; btn.textContent = "Saving…";
    try {
      var img = B.imgUrl && !B.imgFile ? B.imgUrl : null;
      if (B.imgFile) img = await A.uploadImage(B.imgFile, "board");
      var row = { kind: $("bbKind").value, title: title, partner_name: $("bbPartner").value.trim() || null, description: $("bbDesc").value.trim() || null, link_url: link || null, image_url: img, updated_at: new Date().toISOString() };
      var r = B.editing ? await c.from("build_board").update(row).eq("id", B.editing) : await c.from("build_board").insert(row);
      if (r.error) { say("Could not save: " + r.error.message, "error"); return; }
      $("boardModal").classList.remove("show"); say("Saved to the Build Board"); await loadBoard();
    } catch (e) { say("Could not save. " + ((e && e.message) || ""), "error"); }
    finally { B.saving = false; btn.disabled = false; btn.textContent = lab; }
  }
  function removeBoard(id) {
    confirmSheet({ title: "Delete this entry?", text: "It will be removed from the Build Board.", ok: "Delete", danger: true, onOk: async function () {
      var r = await db().from("build_board").delete().eq("id", id);
      if (r.error) { say("Could not delete: " + r.error.message, "error"); return; }
      say("Entry deleted"); await loadBoard();
    } });
  }

  /* =========================================================
     WIRING
     ========================================================= */
  document.addEventListener("click", function (e) {
    var t = e.target; if (!t || !t.closest) return;
    var a = t.closest("[data-action]"), act = a && a.getAttribute("data-action");
    if (act === "openProblem") { openProblemForm(null); return; }
    if (act === "close-problem") { $("problemModal").classList.remove("show"); return; }
    if (act === "submit-problem") { saveProblem(); return; }
    if (act === "close-board") { $("boardModal").classList.remove("show"); return; }
    if (act === "submit-board") { saveBoard(); return; }
    var f = t.closest("[data-opp-filter]");
    if (f) { P.filter = f.getAttribute("data-opp-filter"); document.querySelectorAll("#opportunityFilters .filter").forEach(function (b) { b.classList.toggle("active", b === f); }); renderProblems(); return; }
    var bb = t.closest("[data-e37b]");
    if (bb) {
      var card = bb.closest("[data-bid]"), id = card && card.getAttribute("data-bid"), k = bb.getAttribute("data-e37b");
      if (k === "more") { B.open[id] = !B.open[id]; renderBoardUI(); }
      else if (k === "edit") openBoardForm(B.items.find(function (x) { return x.id === id; }));
      else if (k === "del") removeBoard(id);
      return;
    }
    if (t.closest("#boardAdd")) { openBoardForm(null); return; }
    var go = t.closest("[data-e37go]");
    if (go && go.getAttribute("data-e37go") === "ideas") {
      try { showPage("explore"); var fb = document.querySelector('#exploreFilters [data-explore-filter="idea"]'); if (fb) fb.click(); } catch (er) {}
    }
  });
  document.addEventListener("input", function (e) { if (e.target && e.target.id === "opportunitySearch") { P.q = e.target.value; renderProblems(); } });

  /* whole People card opens the profile with Enter / Space too */
  document.addEventListener("keydown", function (e) {
    if (e.key !== "Enter" && e.key !== " ") return;
    var c = e.target && e.target.classList && e.target.classList.contains("ef37-person") ? e.target : null; if (!c) return;
    e.preventDefault(); var id = c.getAttribute("data-profile-id"); if (id && typeof viewProfile === "function") viewProfile(id);
  });

  function watchPage(id, fn) {
    var el = $(id); if (!el) return;
    new MutationObserver(function () { if (el.classList.contains("active")) fn(); }).observe(el, { attributes: true, attributeFilter: ["class"] });
    if (el.classList.contains("active")) fn();
  }
  function init() {
    initChatMenu();
    watchPage("opportunity", function () { loadProblems(); });
    watchPage("board", function () { loadBoard(); checkOfficial(); });
    checkOfficial(); window.efChatClear.load();
    renderBoardUI(); renderProblems();
    /* sign-in / sign-out: refresh what depends on who you are */
    var last = me() && me().id;
    setInterval(function () { var id = me() && me().id; if (id !== last) { last = id; clReset(); checkOfficial(); window.efChatClear.load(); if (P.loaded) loadProblems(); } }, 2500);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
