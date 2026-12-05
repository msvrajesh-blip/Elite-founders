/* collab.js (UPDATE 37, part 2) - Collaboration while posting
   1) "Open to collaboration" badge on a post.
   2) Tag a co-founder: the post shows "with <name>" and also appears on their profile; they get a notification
      and can tap "Remove me" on the post.
   Needs supabase: posts.open_to_collab, posts.collaborator_id, ef_collab_remove_me() (applied, see supabase/update37.sql). */
(function () {
  "use strict";
  var A = window.ef37; if (!A) return;
  var $ = function (id) { return document.getElementById(id); };
  var esc = A.esc, db = A.db, me = A.me, say = A.say, ic = A.ic;
  var C = { id: null, name: "", prev: null };
  var NAMES = {};

  function nameOf(id) {
    if (!id) return "";
    if (NAMES[id]) return NAMES[id];
    try { var p = (typeof dbPeople !== "undefined" ? dbPeople : []).find(function (q) { return q.id === id; }); if (p && p.name) return (NAMES[id] = p.name); } catch (e) {}
    return "";
  }
  var pending = {}, timer = null;
  function fetchNames(id) {
    if (pending[id] || NAMES[id] || !db()) return; pending[id] = 1;
    clearTimeout(timer);
    timer = setTimeout(async function () {
      var ids = Object.keys(pending); pending = {};
      try {
        var r = await db().from("profiles").select("id,name").in("id", ids);
        (r.data || []).forEach(function (p) { NAMES[p.id] = p.name || "a co-founder"; });
        document.querySelectorAll("[data-e37cn]").forEach(function (el) { var n = NAMES[el.getAttribute("data-e37cn")]; if (n) el.textContent = n; });
      } catch (e) {}
    }, 80);
  }

  /* badges row on post cards (data.js calls this) */
  window.ef37c = {
    row: function (x) {
      if (!x || (!x.open_to_collab && !x.collaborator_id)) return "";
      var u = me(), h = '<div class="ef37-collab">';
      if (x.open_to_collab) h += '<span class="ef37-open">' + ic("users", 14) + " Open to collaboration</span>";
      if (x.collaborator_id) {
        var n = nameOf(x.collaborator_id); if (!n) fetchNames(x.collaborator_id);
        h += '<span class="ef37-with">with <button type="button" class="ef37-link" data-action="view-profile" data-profile-id="' + esc(x.collaborator_id) + '" data-e37cn="' + esc(x.collaborator_id) + '">' + esc(n || "a co-founder") + "</button></span>";
        if (u && u.id === x.collaborator_id) h += '<button type="button" class="ef37-rmme" data-e37c="rm" data-post-id="' + esc(x.id) + '">Remove me</button>';
      }
      return h + "</div>";
    }
  };

  /* ---- post form ---- */
  function build() {
    var grid = document.querySelector("#postModal .form-grid");
    if (!grid || $("pcOpen")) return;
    var f = document.createElement("div"); f.className = "field full ef37-cf";
    f.innerHTML = '<label class="ef37-toggle"><input type="checkbox" id="pcOpen"><span><b>Open to collaboration</b><small>Shows a badge so other founders know they can reach out</small></span></label>' +
      '<label for="pcSearch">Tag a co-founder <span class="ef37-opt">(optional)</span></label>' +
      '<div class="ef37-chipwrap" id="pcChip" hidden></div>' +
      '<input id="pcSearch" placeholder="Search a member by name" autocomplete="off">' +
      '<div class="ef37-sug" id="pcList" hidden></div>';
    grid.appendChild(f);
    var t = null;
    $("pcSearch").addEventListener("input", function (e) {
      clearTimeout(t); var q = e.target.value.trim();
      if (q.length < 2) { $("pcList").hidden = true; return; }
      t = setTimeout(function () { search(q); }, 220);
    });
    $("pcList").addEventListener("click", function (e) {
      var b = e.target.closest("[data-pid]"); if (!b) return;
      setCollab(b.getAttribute("data-pid"), b.getAttribute("data-name")); $("pcList").hidden = true; $("pcSearch").value = "";
    });
    $("pcChip").addEventListener("click", function (e) { if (e.target.closest("[data-rm]")) setCollab(null, ""); });
    var m = $("postModal");
    new MutationObserver(function () { if (!m.classList.contains("show")) reset(); }).observe(m, { attributes: true, attributeFilter: ["class"] });
  }
  async function search(q) {
    var u = me(), list = $("pcList"), rows = [];
    try {
      var r = await db().from("profiles").select("id,name,avatar_url").ilike("name", "%" + q.replace(/[%_,()]/g, " ") + "%").limit(6);
      rows = (r.data || []);
    } catch (e) {}
    if (!rows.length) { try { rows = (dbPeople || []).filter(function (p) { return (p.name || "").toLowerCase().indexOf(q.toLowerCase()) >= 0; }).slice(0, 6); } catch (e) {} }
    rows = rows.filter(function (p) { return !u || p.id !== u.id; });
    list.innerHTML = rows.length ? rows.map(function (p) { NAMES[p.id] = p.name; return '<button type="button" data-pid="' + esc(p.id) + '" data-name="' + esc(p.name) + '"><span class="ef37-sav">' + (p.avatar_url ? '<img src="' + esc(p.avatar_url) + '" alt="">' : esc((p.name || "?").slice(0, 1).toUpperCase())) + "</span>" + esc(p.name) + "</button>"; }).join("") : '<div class="ef37-nores">No member found</div>';
    list.hidden = false;
  }
  function setCollab(id, name) {
    C.id = id || null; C.name = name || "";
    var chip = $("pcChip"); chip.hidden = !C.id;
    chip.innerHTML = C.id ? '<span class="ef37-pchip">' + esc(C.name || nameOf(C.id) || "Co-founder") + '<button type="button" data-rm="1" aria-label="Remove">&times;</button></span>' : "";
    $("pcSearch").hidden = !!C.id;
  }
  function reset() { if (!$("pcOpen")) return; $("pcOpen").checked = false; setCollab(null, ""); C.prev = null; $("pcList").hidden = true; }

  function init() {
    try { build(); } catch (e) { return; }
    if (window.efLinks && window.efLinks.check && !window.efLinks.__e37c) {
      var oc = window.efLinks.check;
      window.efLinks.check = function (type) {
        var r = oc.apply(this, arguments);
        if (r && r.ok && type === "post" && $("pcOpen")) r.payload = Object.assign({}, r.payload, { open_to_collab: $("pcOpen").checked, collaborator_id: C.id || null });
        return r;
      };
      window.efLinks.__e37c = true;
    }
    var ed = window.openEditPost;
    if (typeof ed === "function" && !ed.__e37c) {
      var we = function (id) {
        var r = ed.apply(this, arguments);
        try {
          var p = (typeof dbPosts !== "undefined" ? dbPosts : []).find(function (x) { return String(x.id) === String(id); }) || {};
          $("pcOpen").checked = !!p.open_to_collab; C.prev = p.collaborator_id || null;
          setCollab(p.collaborator_id || null, nameOf(p.collaborator_id)); if (p.collaborator_id && !nameOf(p.collaborator_id)) fetchNames(p.collaborator_id);
        } catch (e) {}
        return r;
      };
      we.__e37c = true; window.openEditPost = we;
    }
    var sp = window.submitPost;
    if (typeof sp === "function" && !sp.__e37c) {
      var ws = async function () {
        var chosen = C.id, prev = C.prev, u = me();
        var r = await sp.apply(this, arguments);
        try {
          var m = $("postModal");
          if (chosen && chosen !== prev && u && m && !m.classList.contains("show")) {            /* the post went through */
            var q = await db().from("posts").select("id").eq("profile_id", u.id).eq("collaborator_id", chosen).order("created_at", { ascending: false }).limit(1);
            var pid = q.data && q.data[0] && q.data[0].id;
            if (pid) await db().from("notifications").insert({ recipient_id: chosen, actor_id: u.id, type: "collab", post_type: "post", post_id: pid, preview: null });
          }
        } catch (e) { console.warn("collab notification", e && e.message); }
        return r;
      };
      ws.__e37c = true; window.submitPost = ws;
    }
  }

  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest('[data-e37c="rm"]'); if (!b) return;
    e.preventDefault(); e.stopPropagation();
    var id = b.getAttribute("data-post-id");
    A.confirmSheet({ title: "Remove yourself from this post?", text: "The post stays with its author. It will no longer show on your profile.", ok: "Remove me", danger: true, onOk: async function () {
      var r = await db().rpc("ef_collab_remove_me", { p_post: id });
      if (r.error) { say("Could not remove you. Please try again.", "error"); return; }
      try { var p = dbPosts.find(function (x) { return String(x.id) === String(id); }); if (p) p.collaborator_id = null; } catch (er) {}
      document.querySelectorAll('[data-content-key="post:' + id + '"] .ef37-with,[data-content-key="post:' + id + '"] .ef37-rmme').forEach(function (el) { el.remove(); });
      say("You were removed from the post");
    } });
  }, true);

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
  window.addEventListener("load", init);
})();
