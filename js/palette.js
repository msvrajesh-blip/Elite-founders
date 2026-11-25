/* =========================================================
   EliteFounders - colour palettes
   - Picker lives in Settings > App > Colour palette. Saved on this device (ef_palette).
   - "ocean" is the default for everyone who has not picked a palette. "forest" is the original look (no attribute) and stays available.
   - Other palettes set <html data-palette="..."> (colours are in css/elitefounders.css).
   - Works together with light / dark mode: every palette has both.
   ========================================================= */
(function () {
  "use strict";
  var KEY = "ef_palette", root = document.documentElement;
  var LIST = [
    { id: "forest",   name: "Forest",   a: "#1f6f54", b: "#f6f1e7", c: "#c2542d" },
    { id: "ocean",    name: "Ocean",    a: "#1f5fa8", b: "#eef3f8", c: "#d9782b" },
    { id: "royal",    name: "Royal",    a: "#5b43c4", b: "#f3f1f9", c: "#d6577f" },
    { id: "sunset",   name: "Sunset",   a: "#c2541d", b: "#fbf3ea", c: "#2c7a6b" },
    { id: "rose",     name: "Rose",     a: "#c2335b", b: "#fbf1f3", c: "#3b7f8f" },
    { id: "graphite", name: "Graphite", a: "#2d2d33", b: "#f2f2f1", c: "#b8892b" }
  ];
  function valid(id) { return LIST.some(function (p) { return p.id === id; }); }
  function get() { try { var v = localStorage.getItem(KEY); return valid(v) ? v : "ocean"; } catch (e) { return "ocean"; } }
  function nameOf(id) { for (var i = 0; i < LIST.length; i++) if (LIST[i].id === id) return LIST[i].name; return "Ocean"; }

  function syncMeta() {
    requestAnimationFrame(function () {
      var m = document.querySelector('meta[name="theme-color"]');
      if (!m) return;
      var bg = "";
      try { bg = getComputedStyle(root).getPropertyValue("--bg").trim(); } catch (e) {}
      if (bg) m.setAttribute("content", bg);
    });
  }
  function syncUI() {
    var cur = get();
    document.querySelectorAll("[data-efpal]").forEach(function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-efpal") === cur ? "true" : "false"); });
    document.querySelectorAll("[data-efpal-name]").forEach(function (s) { s.textContent = nameOf(cur); });
  }
  function apply(id, animate) {
    if (animate) { root.classList.add("efp-anim"); setTimeout(function () { root.classList.remove("efp-anim"); }, 450); }
    if (id === "forest") root.removeAttribute("data-palette"); else root.setAttribute("data-palette", id);
    syncMeta(); syncUI();
    try { document.dispatchEvent(new CustomEvent("efpalette", { detail: id })); } catch (e) {}
  }
  function set(id) {
    if (!valid(id)) return;
    try { localStorage.setItem(KEY, id); } catch (e) {}
    apply(id, true);
  }
  window.efPalette = { get: get, set: set, list: LIST };

  function rowHTML() {
    var h = '<div class="efp-head"><strong>Colour palette</strong><small>Pick the colours for the whole app: <span data-efpal-name></span></small></div><div class="efp-grid" role="group" aria-label="Colour palette">';
    LIST.forEach(function (p) {
      h += '<button type="button" class="efp-sw" data-efpal="' + p.id + '" aria-pressed="false" aria-label="' + p.name + ' palette"><span class="efp-dot" style="--a:' + p.a + ';--b:' + p.b + ';--c:' + p.c + '"></span><em>' + p.name + '</em></button>';
    });
    return h + "</div>";
  }
  /* Settings is rebuilt every time it opens, so the row is added again each time */
  function addSettingsRow(body) {
    if (!body || body.querySelector("[data-efpal-row]")) return;
    var row = document.createElement("div");
    row.className = "efp-row"; row.setAttribute("data-efpal-row", "1");
    row.innerHTML = rowHTML();
    var after = body.querySelector("[data-eftheme-row]");
    if (!after) {
      body.querySelectorAll(".ef4-set-group").forEach(function (g) { if (/^\s*App\s*$/i.test(g.textContent)) after = g; });
    }
    if (after && after.parentNode) after.parentNode.insertBefore(row, after.nextSibling); else body.insertBefore(row, body.firstChild);
    syncUI();
  }
  function watchSettings() {
    var body = document.getElementById("ef4SettingsBody");
    if (!body) return false;
    if (!body.__efPalWatch) {
      body.__efPalWatch = true;
      new MutationObserver(function () { addSettingsRow(body); }).observe(body, { childList: true });
    }
    addSettingsRow(body);
    return true;
  }

  document.addEventListener("click", function (e) {
    var b = e.target && e.target.closest ? e.target.closest("[data-efpal]") : null;
    if (!b) return;
    e.preventDefault(); e.stopPropagation();
    set(b.getAttribute("data-efpal"));
  }, true);
  /* dark / light switch changes --bg, keep the browser bar colour in step */
  document.addEventListener("eftheme", syncMeta);

  function init() {
    apply(get(), false);
    if (!watchSettings()) { var n = 0, iv = setInterval(function () { if (watchSettings() || ++n > 20) clearInterval(iv); }, 400); }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
