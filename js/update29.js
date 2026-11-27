/* =========================================================
   UPDATE 29
   1) One "+" menu in direct chats and network chats (Photo / Poll / Document)
   ========================================================= */
(function () {
  "use strict";
  var menu = null, anchor = null, scope = "";
  var I = {
    photo: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="1.6"/><path d="m21 16-5-5-8 8"/></svg>',
    poll: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>',
    doc: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/></svg>'
  };
  function $(id) { return document.getElementById(id); }
  function build() {
    if (menu) return;
    menu = document.createElement("div");
    menu.id = "efPlusMenu"; menu.className = "ef-plus-menu"; menu.setAttribute("role", "menu"); menu.hidden = true;
    menu.innerHTML =
      '<button type="button" role="menuitem" data-plus-act="photo"><span class="ef-plus-ic">' + I.photo + '</span><span>Photo</span></button>' +
      '<button type="button" role="menuitem" data-plus-act="poll"><span class="ef-plus-ic">' + I.poll + '</span><span>Poll</span></button>' +
      '<button type="button" role="menuitem" data-plus-act="doc"><span class="ef-plus-ic">' + I.doc + '</span><span>Document</span></button>';
    document.body.appendChild(menu);
  }
  function close() {
    if (!menu || menu.hidden) return;
    menu.hidden = true;
    if (anchor) { anchor.setAttribute("aria-expanded", "false"); anchor.classList.remove("open"); }
    anchor = null;
  }
  function open(btn, sc) {
    build();
    if (!menu.hidden && anchor === btn) { close(); return; }
    close();
    anchor = btn; scope = sc;
    btn.setAttribute("aria-expanded", "true"); btn.classList.add("open");
    /* the Poll item reuses the poll sheet's own opener (update28.js) */
    menu.querySelector('[data-plus-act="poll"]').setAttribute("data-pl", sc === "nw" ? "open-nw" : "open-dm");
    menu.hidden = false;
    var r = btn.getBoundingClientRect(), vw = window.innerWidth, vh = window.innerHeight;
    var w = menu.offsetWidth || 190;
    menu.style.left = Math.max(10, Math.min(r.left, vw - w - 10)) + "px";
    menu.style.bottom = Math.max(10, vh - r.top + 10) + "px";
  }
  window.efPlusMenu = { open: open, close: close };

  document.addEventListener("click", function (e) {
    var t = e.target; if (!t || !t.closest) return;
    var plus = t.closest(".ef-plus[data-plus]");
    if (plus) {
      var sc = plus.getAttribute("data-plus");
      if (sc === "nw") return;   /* network chat checks sign-in / membership first, then calls efPlusMenu.open itself */
      e.preventDefault(); e.stopPropagation();
      open(plus, sc); return;
    }
    var it = t.closest("#efPlusMenu [data-plus-act]");
    if (it) {
      var act = it.getAttribute("data-plus-act"), sc2 = scope;
      close();
      if (act === "photo") { var p = $(sc2 === "nw" ? "nwPhoto" : "chatPhotoInput"); if (p) p.click(); }
      else if (act === "doc") { var d = $(sc2 === "nw" ? "nwDoc" : "chatDocInput"); if (d) d.click(); }
      /* "poll" is opened by update28.js through the item's data-pl attribute */
      return;
    }
    if (menu && !menu.hidden && !t.closest("#efPlusMenu")) close();
  }, true);
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") close(); });
  window.addEventListener("resize", close);
  window.addEventListener("orientationchange", close);
  document.addEventListener("scroll", close, true);
})();

/* =========================================================
   2) An image on every kind of post (ideas, startup news, tools - posts and launches already had one)
   Big photos are shrunk on the phone first (efShrinkImage), then stored in the public "avatars" bucket
   under <user id>/<folder>/..., the same place post and launch pictures already live.
   ========================================================= */
(function () {
  "use strict";
  var FOLDER = { idea: "ideas", startup: "news", tool: "tools" };
  var MAX_PICK = 15 * 1024 * 1024;
  var S = {};   /* kind -> { file } to upload, or { removed:true } to clear the saved picture */
  function $(id) { return document.getElementById(id); }
  function say(t) { try { if (typeof window.toast === "function") window.toast(t); } catch (e) {} }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function preview(kind, src) {
    var p = $(kind + "PhotoPreview"); if (!p) return;
    p.innerHTML = src ? '<img src="' + esc(src) + '" alt="Selected image">' : "Image";
  }
  function input(kind) { return $(kind + "ImageInput"); }
  async function upload(userId, kind, file) {
    if (typeof requireSupabase === "function" && !requireSupabase()) return null;
    try { if (typeof efShrinkImage === "function") file = await efShrinkImage(file, 1600); } catch (e) {}
    var ext = ((file.name || "").split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
    var path = userId + "/" + FOLDER[kind] + "/" + Date.now() + "." + ext;
    var up = await efSupabase.storage.from("avatars").upload(path, file, { upsert: true, contentType: file.type || "image/jpeg" });
    if (up.error) { say("Image upload failed: " + up.error.message); return null; }
    return efSupabase.storage.from("avatars").getPublicUrl(path).data.publicUrl;
  }
  window.efPostImg = {
    reset: function (kind) { S[kind] = null; preview(kind, null); var i = input(kind); if (i) i.value = ""; },
    show: function (kind, url) { S[kind] = null; preview(kind, url || null); var i = input(kind); if (i) i.value = ""; },
    clear: function (kind) { S[kind] = { removed: true }; preview(kind, null); var i = input(kind); if (i) i.value = ""; },
    /* {} = leave the picture alone, {image_url} = new / removed picture, null = upload failed (do not save) */
    payload: async function (kind, userId) {
      var s = S[kind]; if (!s) return {};
      if (s.removed) return { image_url: null };
      if (s.file) { var u = await upload(userId, kind, s.file); if (!u) return null; return { image_url: u }; }
      return {};
    }
  };
  document.addEventListener("change", function (e) {
    var t = e.target; if (!t || !t.getAttribute) return;
    var kind = t.getAttribute("data-ef-img"); if (!kind) return;
    var f = t.files && t.files[0]; if (!f) return;
    if (!/^image\//i.test(f.type || "") && !/\.(jpe?g|png|gif|webp|heic|heif)$/i.test(f.name || "")) { say("Please choose an image"); t.value = ""; return; }
    if (f.size > MAX_PICK) { say("Image is too large (max 15 MB)"); t.value = ""; return; }
    S[kind] = { file: f };
    var r = new FileReader(); r.onload = function () { preview(kind, r.result); }; r.readAsDataURL(f);
  });
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-ef-img-remove]"); if (!b) return;
    e.preventDefault(); window.efPostImg.clear(b.getAttribute("data-ef-img-remove"));
  });
})();
