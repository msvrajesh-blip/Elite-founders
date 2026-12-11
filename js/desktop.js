/* desktop.js - PC layout helpers (1024px and wider). Phones are not affected.
   Adds "Create post" to the left menu, highlights the current page there, and shows the conversation
   list beside an open chat. */
(function () {
  "use strict";
  var mq = window.matchMedia("(min-width:1024px)");
  var $ = function (id) { return document.getElementById(id); };
  var query = "", drafts = {}, lastKey = "";

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function myId() { try { return currentUser ? currentUser.id : ""; } catch (e) { return ""; } }

  /* ---- left menu ---- */
  function setupMenu() {
    var drawer = $("drawer");
    if (!drawer) return;
    var head = drawer.querySelector(".drawer-head");
    if (head && !drawer.querySelector(".efd-create")) {
      var b = document.createElement("button");
      b.type = "button"; b.className = "efd-create"; b.setAttribute("data-action", "open-create-sheet");
      b.textContent = "Create post";
      head.insertAdjacentElement("afterend", b);
    }
    function mark() {
      var page = document.querySelector(".page.active");
      drawer.querySelectorAll(".drawer-nav button[data-page]").forEach(function (btn) {
        btn.classList.toggle("active", mq.matches && !!page && btn.getAttribute("data-page") === page.id);
      });
    }
    var obs = new MutationObserver(mark);
    document.querySelectorAll(".page").forEach(function (p) { obs.observe(p, { attributes: true, attributeFilter: ["class"] }); });
    mark();
  }

  /* ---- conversation list beside the chat ---- */
  function chatOpen() { var m = $("chatModal"); return !!(m && m.classList.contains("show")); }

  function panel() {
    var m = $("chatModal");
    if (!m) return null;
    var p = m.querySelector(".efd-threads");
    if (p) return p;
    p = document.createElement("aside");
    p.className = "efd-threads"; p.setAttribute("aria-label", "Conversations");
    p.innerHTML = '<div class="efd-head">Messages</div><input type="search" class="efd-search" placeholder="Search conversations" aria-label="Search conversations" autocomplete="off"><div class="efd-list"></div>';
    m.appendChild(p);
    p.querySelector(".efd-search").addEventListener("input", function (e) { query = e.target.value.trim().toLowerCase(); render(); });
    p.addEventListener("click", function (e) {
      var row = e.target.closest("[data-desk-thread]");
      if (!row) return;
      var id = row.getAttribute("data-desk-thread"), cur = $("chatOtherId");
      if (cur && cur.value === id) return;
      /* close then reopen in one step: this resets reply/edit state for the previous person */
      if (typeof window.closeChat === "function") window.closeChat();
      window.openChat(id);
    });
    return p;
  }

  function render() {
    if (!mq.matches || !chatOpen()) return;
    var p = panel();
    if (!p) return;
    var list = p.querySelector(".efd-list");
    var all = window.efDesk && window.efDesk.threads();
    var active = ($("chatOtherId") || {}).value;
    var html;
    if (!all) html = '<div class="efd-empty">Loading conversations...</div>';
    else {
      var rows = all.filter(function (t) { return !query || String(t.name || "").toLowerCase().indexOf(query) >= 0; });
      html = rows.map(function (t) {
        var unread = t.otherId === active ? 0 : t.unread;
        var ava = t.avatar ? '<img src="' + esc(t.avatar) + '" alt="">' : esc(String(t.name || "?").charAt(0).toUpperCase());
        return '<button type="button" class="efd-row' + (t.otherId === active ? " on" : "") + '" data-desk-thread="' + esc(t.otherId) + '">' +
          '<span class="efd-ava">' + ava + '</span><span class="efd-copy"><b>' + esc(t.name || "Founder") + "</b><small>" + esc(t.preview || "") + "</small></span>" +
          (unread ? '<span class="efd-count">' + (unread > 99 ? "99+" : unread) + "</span>" : "") + "</button>";
      }).join("") || '<div class="efd-empty">' + (query ? "No match" : "No conversations yet") + "</div>";
    }
    if (list.__sig !== html) { var top = list.scrollTop; list.innerHTML = html; list.__sig = html; list.scrollTop = top; }
  }
  window.efDeskPaint = render;

  function setupChat() {
    var open = window.openChat;
    if (typeof open !== "function") return;
    window.openChat = function (otherId) {
      var input = $("chatInput"), key = myId() + ":" + otherId;
      /* each conversation keeps its own unsent text, so it can never be sent to the wrong person */
      if (mq.matches && input && lastKey && lastKey !== key) {
        drafts[lastKey] = input.value;
        input.value = drafts[key] || "";
      }
      lastKey = key;
      var result = open.apply(this, arguments);
      render();
      if (mq.matches && chatOpen() && window.efDesk) window.efDesk.refresh().then(render);
      return result;
    };
  }

  function init() {
    setupMenu();
    setupChat();
    if (mq.addEventListener) mq.addEventListener("change", render);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
