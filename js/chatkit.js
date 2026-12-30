/* =========================================================
   EliteFounders ChatKit - one smooth chat feel for 1:1 chats AND Founder Networks
   - Long-press a message: Instagram-style floating menu (Reply / Copy / Edit / Unsend / Delete)
   - Swipe a message sideways: reply to it
   - Emoji picker in the composer
   - Live "is typing" animation (same dots as Eagle)
   - New messages slide in smoothly; the list never re-draws what did not change
   Additive: exposes window.efChatKit, touches nothing else.
   ========================================================= */
(function () {
  "use strict";
  if (window.efChatKit) return;

  var LONG_MS = 380, SWIPE_AT = 56, SWIPE_MAX = 78;
  var ICON = {
    eagle: '<svg viewBox="0 0 48 48" fill="currentColor" fill-rule="evenodd"><path d="M9 41L10 27C10 15 17 7 27 7C32.5 7 36 9.5 38 13L40.5 14C44 15 46.5 18.5 46 23C45.7 26 44 28.5 41.5 29.5C42 27.5 41 25.5 39 24.6C36.5 23.6 33.8 24.6 32 26.5L33.5 30L30.5 31L32 35L27 35.5L28 40L23 39.5L22 42Z M31 13.6a2 2 0 1 0 .01 0z"/></svg>',
    forward: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 0 0-6 6v4"/></svg>',
    reply: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 6 6v3"/></svg>',
    copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="11" height="11" rx="2.5"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/></svg>',
    edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>',
    unsend: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7v6h6"/><path d="M3 13a9 9 0 1 0 3-7.7L3 8"/></svg>',
    trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/></svg>',
    smile: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M8 14.5s1.5 2 4 2 4-2 4-2"/><path d="M9 9.5h.01M15 9.5h.01"/></svg>',
    kbd: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="6" width="19" height="12" rx="2.5"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/></svg>'
  };
  function $el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function say(t) { try { if (typeof toast === "function") toast(t); } catch (e) {} }
  function vib(ms) { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) {} }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }

  /* ---------- copy ---------- */
  function copy(text) {
    function fallback() {
      var ta = document.createElement("textarea"); ta.value = text; ta.style.cssText = "position:fixed;opacity:0;top:0;left:0";
      document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy"); say("Copied"); } catch (e) { say("Could not copy"); }
      ta.remove();
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(function () { say("Copied"); }, fallback); else fallback();
  }

  /* ---------- "delete for me" (kept on this device) ---------- */
  var HID_KEY = "ef_hidden_msgs_v1";
  function hiddenSet() { try { return new Set(JSON.parse(localStorage.getItem(HID_KEY) || "[]")); } catch (e) { return new Set(); } }
  function hide(id) {
    if (id == null) return;
    var s = hiddenSet(); s.add(String(id));
    var arr = Array.from(s).slice(-800);
    try { localStorage.setItem(HID_KEY, JSON.stringify(arr)); } catch (e) {}
  }
  function isHidden(id) { return id != null && hiddenSet().has(String(id)); }

  /* =========================================================
     FLOATING MESSAGE MENU (Instagram style)
     ========================================================= */
  var pop = null;
  function closePopover(instant) {
    if (!pop) return;
    var p = pop; pop = null;
    if (p.bubble) p.bubble.style.visibility = "";
    document.removeEventListener("keydown", p.onKey, true);
    window.removeEventListener("resize", p.onClose);
    if (p.scroller) p.scroller.removeEventListener("scroll", p.onClose);
    if (instant) { p.layer.remove(); return; }
    p.layer.classList.add("out");
    setTimeout(function () { p.layer.remove(); }, 150);
  }
  function openPopover(row, bubble, cfg) {
    closePopover(true);
    var msg = cfg.getMessage(row);
    if (!msg) return;
    var acts = cfg.actionsFor(msg) || [];
    if (!acts.length) return;
    var mine = !!cfg.isMine(msg), vw = window.innerWidth, vh = window.innerHeight;
    var r = bubble.getBoundingClientRect();

    var layer = $el("div", "ck-pop");
    layer.setAttribute("role", "dialog"); layer.setAttribute("aria-label", "Message options");
    var bg = $el("div", "ck-pop-bg"); layer.appendChild(bg);

    /* lifted copy of the message, drawn exactly where the original is */
    var ghost = $el("div", row.className.replace(/\bck-in\b/g, "") + " ck-pop-row");
    ghost.style.left = r.left + "px"; ghost.style.top = r.top + "px"; ghost.style.width = r.width + "px";
    var clone = bubble.cloneNode(true); clone.classList.remove("msg-selected");
    ghost.appendChild(clone); layer.appendChild(ghost);

    var menu = $el("div", "ck-menu " + (mine ? "mine" : "theirs"));
    menu.setAttribute("role", "menu");
    function paintActions() {
      menu.innerHTML = "";
      acts.forEach(function (a) {
        if (a.id === "unsend") return;
        var b = $el("button", "ck-item" + (a.danger ? " danger" : ""), '<span class="ck-ico">' + (ICON[a.icon] || "") + "</span><span>" + esc(a.label) + "</span>");
        b.type = "button"; b.setAttribute("role", "menuitem");
        b.addEventListener("click", function (e) {
          e.stopPropagation();
          if (a.id === "delete") { paintDelete(a); return; }
          if (a.confirm) { paintConfirm(a); return; }
          run(a);
        });
        menu.appendChild(b);
      });
    }
    function paintDelete(del) {
      var all = acts.filter(function (x) { return x.id === "unsend"; })[0];
      menu.innerHTML = '<div class="ck-confirm"><p>Delete message?</p><div class="ck-confirm-btns" style="flex-direction:column">' +
        (all ? '<button type="button" class="ck-btn danger" data-all>Delete for everyone</button>' : "") +
        '<button type="button" class="ck-btn danger" data-me>Delete for me</button><button type="button" class="ck-btn" data-no>Cancel</button></div></div>';
      var on = function (sel, fn) { var el = menu.querySelector(sel); if (el) el.addEventListener("click", function (e) { e.stopPropagation(); fn(); }); };
      on("[data-all]", function () { run(all); }); on("[data-me]", function () { run(del); }); on("[data-no]", closePopover);
      place();
    }
    function paintConfirm(a) {
      menu.innerHTML = '<div class="ck-confirm"><p>' + esc(a.confirm) + '</p><div class="ck-confirm-btns"><button type="button" class="ck-btn danger" data-ok>' + esc(a.label) + '</button><button type="button" class="ck-btn" data-no>Cancel</button></div></div>';
      menu.querySelector("[data-ok]").addEventListener("click", function (e) { e.stopPropagation(); run(a); });
      menu.querySelector("[data-no]").addEventListener("click", function (e) { e.stopPropagation(); closePopover(); });
    }
    function run(a) { closePopover(); setTimeout(function () { try { cfg.onAction(a.id, msg, row); } catch (e) { console.warn("chat action failed", e); } }, 60); }
    paintActions();
    layer.appendChild(menu);
    document.body.appendChild(layer);

    /* message and menu never overlap: menu goes below or above; if neither fits, the message slides up */
    function place() {
      menu.style.maxHeight = ""; menu.style.overflowY = "auto"; menu.style.boxSizing = "border-box";
      var pad = 12, gap = 8, mw = menu.offsetWidth || 210, mh = menu.offsetHeight || 200;
      var spot = efMenuSpot(r.top, r.height, mh, vh, pad, gap);
      ghost.style.top = spot.msgTop + "px"; ghost.style.maxHeight = spot.msgH + "px"; ghost.style.overflow = "hidden";
      menu.style.maxHeight = spot.menuH + "px"; menu.style.top = spot.top + "px";
      menu.style.left = Math.max(pad, Math.min(mine ? r.right - mw : r.left, vw - mw - pad)) + "px";
      menu.style.transformOrigin = (mine ? "right " : "left ") + (spot.top > spot.msgTop ? "top" : "bottom");
    }
    menu.efPlace = place; place();

    bubble.style.visibility = "hidden";
    var onClose = function () { closePopover(); };
    var onKey = function (e) { if (e.key === "Escape") { e.stopImmediatePropagation(); e.preventDefault(); closePopover(); } };
    var opened = Date.now();
    bg.addEventListener("click", function () { if (Date.now() - opened > 350) closePopover(); });
    bg.addEventListener("touchstart", function (e) { if (Date.now() - opened > 350) { e.preventDefault(); closePopover(); } }, { passive: false });
    document.addEventListener("keydown", onKey, true);
    window.addEventListener("resize", onClose);
    var scroller = cfg.scroller || null;
    if (scroller) scroller.addEventListener("scroll", onClose, { passive: true });
    pop = { layer: layer, bubble: bubble, onKey: onKey, onClose: onClose, scroller: scroller };
    requestAnimationFrame(function () { layer.classList.add("in"); });
  }

  /* =========================================================
     GESTURES: long-press + swipe-to-reply
     ========================================================= */
  function bind(container, cfg) {
    if (!container) return;
    cfg.scroller = cfg.scroller || container;
    if (container.__ck) { container.__ck = cfg; return; }
    container.__ck = cfg;
    var c = function () { return container.__ck; };
    var lp = null, st = null, suppressUntil = 0;

    function rowOf(t) {
      var k = c(); var b = t && t.closest ? t.closest(k.bubbleSel) : null;
      if (!b || !container.contains(b)) return null;
      var row = b.closest(k.rowSel); return row ? { row: row, bubble: b } : null;
    }
    function isMineRow(row) { var m = c().getMessage(row); return !!(m && c().isMine(m)); }
    function endSwipe(trigger) {
      if (!st) return;
      var row = st.row, ico = st.ico;
      row.style.transition = "transform .22s cubic-bezier(.2,.9,.3,1)"; row.style.transform = "";
      if (ico) { ico.style.opacity = "0"; setTimeout(function () { ico.remove(); }, 230); }
      var msg = c().getMessage(row);
      if (trigger && msg) { try { c().onReply(msg, row); } catch (e) {} }
      setTimeout(function () { row.style.transition = ""; }, 260);
    }

    container.addEventListener("touchstart", function (e) {
      var hit = rowOf(e.target); if (!hit || !e.touches || e.touches.length !== 1) return;
      var t = e.touches[0];
      st = { x: t.clientX, y: t.clientY, row: hit.row, bubble: hit.bubble, mode: null, dir: isMineRow(hit.row) ? -1 : 1, fired: false, ico: null };
      var cur = st;
      clearTimeout(lp);
      lp = setTimeout(function () {
        if (st !== cur || cur.mode) return;
        cur.mode = "press"; suppressUntil = Date.now() + 800; vib(12);
        openPopover(cur.row, cur.bubble, c()); st = null;
      }, LONG_MS);
    }, { passive: true });

    container.addEventListener("touchmove", function (e) {
      if (!st || !e.touches || !e.touches[0]) return;
      var t = e.touches[0], dx = t.clientX - st.x, dy = t.clientY - st.y;
      if (!st.mode) {
        if (Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx)) { clearTimeout(lp); st = null; return; }  /* it is a scroll */
        if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) {
          clearTimeout(lp);
          if (dx * st.dir <= 0) { st = null; return; }                                                       /* wrong direction */
          st.mode = "swipe";
          st.ico = $el("span", "ck-swipe-ico " + (st.dir > 0 ? "left" : "right"), ICON.reply);
          st.row.appendChild(st.ico);
        } else if (Math.hypot(dx, dy) > 10) { clearTimeout(lp); }
      }
      if (st && st.mode === "swipe") {
        var p = Math.max(0, dx * st.dir), pull = p <= SWIPE_MAX ? p * 0.9 : SWIPE_MAX * 0.9 + (p - SWIPE_MAX) * 0.15;
        st.row.style.transition = "none"; st.row.style.transform = "translateX(" + (st.dir * pull) + "px)";
        var prog = Math.min(1, p / SWIPE_AT);
        st.ico.style.opacity = String(prog); st.ico.style.transform = "scale(" + (0.5 + 0.5 * prog) + ")";
        if (p >= SWIPE_AT && !st.fired) { st.fired = true; st.ico.classList.add("ready"); vib(10); }
        else if (p < SWIPE_AT && st.fired) { st.fired = false; st.ico.classList.remove("ready"); }
      }
    }, { passive: true });

    function finish() {
      clearTimeout(lp);
      if (st && st.mode === "swipe") { suppressUntil = Date.now() + 350; endSwipe(st.fired); }
      st = null;
    }
    container.addEventListener("touchend", finish, { passive: true });
    container.addEventListener("touchcancel", function () { clearTimeout(lp); if (st && st.mode === "swipe") endSwipe(false); st = null; }, { passive: true });

    /* mouse: right-click (and browsers that fire contextmenu on long-press) */
    container.addEventListener("contextmenu", function (e) {
      var hit = rowOf(e.target); if (!hit) return;
      e.preventDefault();
      if (Date.now() < suppressUntil) return;
      suppressUntil = Date.now() + 800; openPopover(hit.row, hit.bubble, c());
    });
    /* swallow the tap that follows a long-press / swipe (so a photo or link does not also open) */
    container.addEventListener("click", function (e) {
      if (Date.now() < suppressUntil && rowOf(e.target)) { e.preventDefault(); e.stopImmediatePropagation(); }
    }, true);

    watch(container, cfg);
  }

  /* =========================================================
     NEW-MESSAGE ANIMATION + "delete for me" hiding
     ========================================================= */
  function watch(container, cfg) {
    if (container.__ckWatch) return; container.__ckWatch = true;
    function applyHidden(row) { var id = row.dataset && row.dataset.messageId; if (id && isHidden(id)) row.classList.add("ck-hidden"); }
    container.querySelectorAll(cfg.rowSel).forEach(applyHidden);
    new MutationObserver(function (list) {
      var added = [];
      list.forEach(function (m) { m.addedNodes.forEach(function (n) { if (n.nodeType === 1 && n.matches && n.matches(cfg.rowSel)) added.push(n); }); });
      added.forEach(applyHidden);
      if (added.length && added.length <= 2) {          /* one or two new rows = a live message, not a full list draw */
        added.forEach(function (n) {
          if (n.classList.contains("ck-hidden")) return;
          n.classList.add("ck-in");
          n.addEventListener("animationend", function h() { n.classList.remove("ck-in"); n.removeEventListener("animationend", h); });
        });
      }
    }).observe(container, { childList: true });
    keepPinned(container);
  }

  /* stays on the newest message when the list changes size (keyboard, emoji panel, new bubble) */
  function keepPinned(scroller) {
    if (scroller.__ckPin) return; scroller.__ckPin = true;
    var pinned = true;
    scroller.addEventListener("scroll", function () { pinned = scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 90; }, { passive: true });
    if (window.ResizeObserver) {
      var ro = new ResizeObserver(function () { if (pinned) scroller.scrollTop = scroller.scrollHeight; });
      ro.observe(scroller);
    }
    scroller.__ckIsPinned = function () { return pinned; };
  }

  /* =========================================================
     TYPING ("is typing" bubble with bouncing dots)
     ========================================================= */
  var T = { ch: null, name: null, self: null, ready: false, who: {}, cb: null, last: 0 };
  function typingList() { return Object.keys(T.who).map(function (k) { return T.who[k]; }); }
  function typingSet(id, name, avatar) {
    var w = T.who[id]; if (w) clearTimeout(w.t);
    T.who[id] = { id: id, name: name || "Someone", avatar: avatar || "", t: setTimeout(function () { delete T.who[id]; if (T.cb) T.cb(typingList()); }, 4500) };
    if (T.cb) T.cb(typingList());
  }
  function typingJoin(name, self, cb) {
    typingLeave();
    if (typeof efSupabase === "undefined" || !efSupabase || !efSupabase.channel) return;
    T.name = name; T.self = self || {}; T.cb = cb; T.who = {}; T.ready = false;
    try {
      var ch = efSupabase.channel("ef-typing-" + name, { config: { broadcast: { self: false } } });
      ch.on("broadcast", { event: "typing" }, function (m) {
        var p = m && m.payload; if (!p || !p.id || p.id === T.self.id) return;
        typingSet(p.id, p.name, p.avatar);
      });
      ch.on("broadcast", { event: "stop" }, function (m) {
        var p = m && m.payload; if (!p || !T.who[p.id]) return;
        clearTimeout(T.who[p.id].t); delete T.who[p.id]; if (T.cb) T.cb(typingList());
      });
      ch.subscribe(function (s) { T.ready = s === "SUBSCRIBED"; });
      T.ch = ch;
    } catch (e) { T.ch = null; }
  }
  function typingPing() {
    if (!T.ch || !T.ready || !T.self || !T.self.id) return;
    var now = Date.now(); if (now - T.last < 2200) return; T.last = now;
    try { T.ch.send({ type: "broadcast", event: "typing", payload: { id: T.self.id, name: T.self.name, avatar: T.self.avatar || "" } }); } catch (e) {}
  }
  function typingStop() {
    if (!T.ch || !T.ready || !T.self || !T.self.id || !T.last) return;
    T.last = 0;
    try { T.ch.send({ type: "broadcast", event: "stop", payload: { id: T.self.id } }); } catch (e) {}
  }
  function typingClear(id) { var w = T.who[id]; if (!w) return; clearTimeout(w.t); delete T.who[id]; if (T.cb) T.cb(typingList()); }
  function typingLeave() {
    if (T.ch) { try { efSupabase.removeChannel(T.ch); } catch (e) {} }
    Object.keys(T.who).forEach(function (k) { clearTimeout(T.who[k].t); });
    T.ch = null; T.who = {}; T.ready = false; T.cb = null; T.last = 0;
  }
  function avatarHtml(a, name) {
    return a ? '<img src="' + esc(a) + '" alt="">' : esc(String(name || "?").slice(0, 1).toUpperCase());
  }
  /* draws / removes the typing row at the bottom of a message list */
  function renderTyping(container, list, group) {
    if (!container) return;
    var row = container.querySelector(":scope > .ck-typing-row");
    if (!list || !list.length) {
      if (row) { row.classList.add("out"); setTimeout(function () { row.remove(); }, 180); }
      return;
    }
    var label = "";
    if (group) label = list.length === 1 ? list[0].name + " is typing" : (list.length === 2 ? list[0].name + " and " + list[1].name + " are typing" : "Several people are typing");
    var wasPinned = container.__ckIsPinned ? container.__ckIsPinned() : (container.scrollHeight - container.scrollTop - container.clientHeight < 120);
    if (!row) {
      row = $el("div", "ck-typing-row");
      row.setAttribute("aria-live", "polite");
      row.innerHTML = '<span class="ck-typing-ava"></span><span class="ck-typing-col"><span class="ck-typing-bub" aria-label="typing"><i></i><i></i><i></i></span><span class="ck-typing-name"></span></span>';
      container.appendChild(row);
    } else row.classList.remove("out");
    row.querySelector(".ck-typing-ava").innerHTML = avatarHtml(list[0].avatar, list[0].name);
    row.querySelector(".ck-typing-ava").style.display = (group || list[0].avatar) ? "" : "none";
    var nm = row.querySelector(".ck-typing-name"); nm.textContent = label; nm.style.display = label ? "" : "none";
    if (container.lastElementChild !== row) container.appendChild(row);
    if (wasPinned) container.scrollTop = container.scrollHeight;
  }
  /* keep the typing row last when a real message arrives */
  function stickTypingLast(container) {
    if (container.__ckTypeObs) return; container.__ckTypeObs = true;
    var busy = false;
    new MutationObserver(function () {
      if (busy) return;
      var row = container.querySelector(":scope > .ck-typing-row");
      if (row && container.lastElementChild !== row) { busy = true; container.appendChild(row); busy = false; }
    }).observe(container, { childList: true });
  }

  /* =========================================================
     EMOJI PICKER
     ========================================================= */
  var EMOJI = [
    ["😀", "😀 😃 😄 😁 😆 😅 😂 🤣 😊 🙂 😉 😍 🥰 😘 😗 😋 😛 😜 🤪 🤗 🤔 🤨 😐 😑 😶 🙄 😏 😮 😲 🥱 😴 😌 😎 🤓 🥳 🤩 😢 😭 😤 😡 🤯 😱 😳 🥺 😇 🤝 🫡 🫠"],
    ["👍", "👍 👎 👏 🙌 🙏 🤝 💪 👌 ✌️ 🤞 🤟 🤘 👋 🤙 ☝️ 👆 👇 👉 👈 ✋ 🖐️ 🫶 🫰 ✍️ 🧠 👀 🫵 💯 🔥 ⚡ 🚀"],
    ["❤️", "❤️ 🧡 💛 💚 💙 💜 🖤 🤍 🤎 💔 ❣️ 💕 💞 💓 💗 💖 💘 💝 💯 ✨ ⭐ 🌟 💫 🎉 🎊 🏆 🥇 🎯"],
    ["💼", "💼 💡 📈 📉 📊 💰 💵 💳 🏦 📱 💻 🖥️ ⌨️ 🛠️ ⚙️ 🔧 🔒 🔑 📌 📎 🗂️ 📅 ⏰ ✅ ❌ ⚠️ 📣 📢 🎤 🧩 🔍 🌐 🤖"],
    ["🐶", "🐶 🐱 🐭 🐹 🐰 🦊 🐻 🐼 🐨 🐯 🦁 🐮 🐷 🐸 🐵 🐔 🐧 🐦 🦅 🦉 🦋 🐝 🐢 🐙 🐬 🐳 🌱 🌲 🌴 🌸 🌻 🌍"],
    ["🍕", "🍕 🍔 🍟 🌭 🌮 🌯 🍣 🍜 🍝 🍩 🍪 🎂 🍰 🍫 🍿 ☕ 🍵 🥤 🍺 🍷 🥂 🍎 🍌 🍉 🍇 🍓 🥭 🥑 🥗"],
    ["🌆", "🏠 🏢 🏫 🌆 🌃 ✈️ 🚗 🚕 🚌 🚆 🚲 🛵 ⛵ 🚀 🛸 🏖️ 🏔️ 🌋 🗺️ 📍 ⚽ 🏏 🏀 🎮 🎬 🎵 🎧 📚"]
  ];
  var REC_KEY = "ef_emoji_recent";
  function recents() { try { return JSON.parse(localStorage.getItem(REC_KEY) || "[]").slice(0, 16); } catch (e) { return []; } }
  function pushRecent(ch) { var r = recents().filter(function (x) { return x !== ch; }); r.unshift(ch); try { localStorage.setItem(REC_KEY, JSON.stringify(r.slice(0, 16))); } catch (e) {} }

  /* opts: { composer, input, host (where the panel is inserted before composer), before (element), onToggle } */
  function attachEmoji(opts) {
    var composer = opts.composer, input = opts.input;
    if (!composer || !input || composer.__ckEmoji) return composer && composer.__ckEmoji;
    var panel = $el("div", "ck-emoji"); panel.setAttribute("aria-label", "Emoji");
    var tabs = $el("div", "ck-emoji-tabs"), grid = $el("div", "ck-emoji-grid");
    panel.appendChild(tabs); panel.appendChild(grid);
    var cats = [["🕘", ""]].concat(EMOJI);
    function showCat(i) {
      tabs.querySelectorAll("button").forEach(function (b, k) { b.classList.toggle("on", k === i); });
      var list = i === 0 ? recents() : EMOJI[i - 1][1].split(" ");
      if (i === 0 && !list.length) list = EMOJI[0][1].split(" ").slice(0, 16);
      grid.innerHTML = list.map(function (ch) { return '<button type="button" class="ck-em" aria-label="' + ch + '">' + ch + "</button>"; }).join("");
      grid.scrollTop = 0;
    }
    cats.forEach(function (c, i) { var b = $el("button", "", c[0]); b.type = "button"; b.setAttribute("aria-label", "Emoji group " + i); b.addEventListener("click", function () { showCat(i); }); tabs.appendChild(b); });
    var parent = opts.host || composer.parentNode;
    parent.insertBefore(panel, opts.before || composer);

    var btn = $el("button", "ck-emoji-btn", ICON.smile);
    btn.type = "button"; btn.setAttribute("aria-label", "Emoji"); btn.setAttribute("aria-expanded", "false");
    var anchor = opts.btnBefore || input;
    composer.insertBefore(btn, anchor);

    var open = false;
    function setOpen(v) {
      if (v === open) return; open = v;
      panel.classList.toggle("open", open);
      btn.setAttribute("aria-expanded", open ? "true" : "false");
      btn.innerHTML = open ? ICON.kbd : ICON.smile;
      if (open) {
        showCat(recents().length ? 0 : 1);
        input.setAttribute("inputmode", "none");            /* hides the phone keyboard but keeps the caret */
        if (document.activeElement !== input) { try { input.focus({ preventScroll: true }); } catch (e) {} }
      } else {
        input.removeAttribute("inputmode");
        if (document.activeElement === input) { input.blur(); try { input.focus({ preventScroll: true }); } catch (e) {} }  /* bring the keyboard back */
      }
      if (opts.onToggle) opts.onToggle(open);
    }
    function keepFocus(e) { e.preventDefault(); }
    btn.addEventListener("mousedown", keepFocus); btn.addEventListener("touchstart", keepFocus, { passive: false });
    panel.addEventListener("mousedown", keepFocus); panel.addEventListener("touchstart", function (e) { if (e.target.closest(".ck-em, .ck-emoji-tabs button")) e.preventDefault(); }, { passive: false });
    btn.addEventListener("click", function () { setOpen(!open); });
    input.addEventListener("pointerdown", function () { if (open) setTimeout(function () { setOpen(false); }, 0); });
    grid.addEventListener("click", function (e) {
      var b = e.target.closest(".ck-em"); if (!b) return;
      var ch = b.textContent, s = input.selectionStart, en = input.selectionEnd;
      if (s == null) { s = en = input.value.length; }
      input.value = input.value.slice(0, s) + ch + input.value.slice(en);
      var pos = s + ch.length;
      try { input.setSelectionRange(pos, pos); } catch (er) {}
      pushRecent(ch);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    var api = { open: function () { setOpen(true); }, close: function () { setOpen(false); }, isOpen: function () { return open; }, button: btn, panel: panel };
    composer.__ckEmoji = api;
    return api;
  }

  function efMenuSpot(rTop, rH, mh, vh, pad, gap) {
    var msgH = Math.min(rH, Math.round(vh * 0.3)), menuH = Math.min(mh, vh - 2 * pad - gap - msgH), t = Math.max(pad, rTop);
    if (t + msgH + gap + menuH <= vh - pad) return { msgTop: t, msgH: msgH, menuH: menuH, top: t + msgH + gap };
    if (t - gap - menuH >= pad && t + msgH <= vh - pad) return { msgTop: t, msgH: msgH, menuH: menuH, top: t - gap - menuH };
    var up = vh - pad - menuH - gap - msgH;
    return { msgTop: up, msgH: msgH, menuH: menuH, top: up + msgH + gap };
  }
  window.efChatKit = {
    bind: bind, closePopover: closePopover, copy: copy, hide: hide, isHidden: isHidden,
    attachEmoji: attachEmoji, keepPinned: keepPinned, esc: esc,
    typing: { join: typingJoin, ping: typingPing, stop: typingStop, clear: typingClear, leave: typingLeave, render: renderTyping, stickLast: stickTypingLast }
  };
})();
