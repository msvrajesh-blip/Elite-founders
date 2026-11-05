/* =========================================================
   EliteFounders - light / dark theme switch
   - Saved on this device (ef_theme). Default stays light, exactly like before.
   - Toggle lives in Settings > App and in the side menu.
   - The page gets the saved theme before it paints (tiny script in <head>), so there is no flash.
   ========================================================= */
(function () {
  "use strict";
  var KEY = "ef_theme", root = document.documentElement;
  function get() { try { return localStorage.getItem(KEY) === "dark" ? "dark" : "light"; } catch (e) { return "light"; } }
  function apply(t) {
    if (t === "dark") root.setAttribute("data-theme", "dark"); else root.removeAttribute("data-theme");
    var m = document.querySelector('meta[name="theme-color"]');
    if (m) { if (!m.dataset.efLight) m.dataset.efLight = m.getAttribute("content") || "#f7f8fa"; m.setAttribute("content", t === "dark" ? "#0c1117" : m.dataset.efLight); }
    syncUI();
    try { document.dispatchEvent(new CustomEvent("eftheme", { detail: t })); } catch (e) {}
  }
  function set(t) { try { localStorage.setItem(KEY, t); } catch (e) {} apply(t); }
  window.efTheme = { get: get, set: set, toggle: function () { set(get() === "dark" ? "light" : "dark"); } };

  var MOON = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';
  function syncUI() {
    var on = get() === "dark";
    document.querySelectorAll("[data-eftheme-switch]").forEach(function (b) { b.setAttribute("aria-checked", on ? "true" : "false"); });
    document.querySelectorAll(".ef-theme-btn .ef-theme-state").forEach(function (s) { s.textContent = on ? "On" : "Off"; });
  }

  /* side menu entry */
  function addMenuButton() {
    var navs = document.querySelectorAll("#drawer .drawer-nav"), nav = navs[navs.length - 1];
    if (!nav || nav.querySelector(".ef-theme-btn")) return;
    var b = document.createElement("button");
    b.type = "button"; b.className = "ef-theme-btn"; b.setAttribute("data-eftheme-toggle", "1");
    b.innerHTML = '<span class="ef-theme-ico">' + MOON + '</span><span>Dark mode</span><span class="ef-theme-state"></span>';
    nav.appendChild(b); syncUI();
  }

  /* Settings page is rebuilt every time it opens, so add our row each time */
  function addSettingsRow(body) {
    if (!body || body.querySelector("[data-eftheme-row]")) return;
    var groups = body.querySelectorAll(".ef4-set-group"), appGroup = null;
    groups.forEach(function (g) { if (/^\s*App\s*$/i.test(g.textContent)) appGroup = g; });
    var row = document.createElement("div");
    row.className = "ef4-set-row"; row.setAttribute("data-eftheme-row", "1");
    row.innerHTML = '<span><strong>Dark mode</strong><small>Easier on the eyes at night</small></span><button type="button" class="ef4-switch" role="switch" aria-checked="false" aria-label="Dark mode" data-eftheme-switch="1"></button>';
    if (appGroup && appGroup.parentNode) appGroup.parentNode.insertBefore(row, appGroup.nextSibling); else body.insertBefore(row, body.firstChild);
    syncUI();
  }
  function watchSettings() {
    var body = document.getElementById("ef4SettingsBody");
    if (!body) return false;
    if (!body.__efThemeWatch) {
      body.__efThemeWatch = true;
      new MutationObserver(function () { addSettingsRow(body); }).observe(body, { childList: true });
    }
    addSettingsRow(body);
    return true;
  }

  document.addEventListener("click", function (e) {
    var t = e.target && e.target.closest ? e.target.closest("[data-eftheme-toggle],[data-eftheme-switch]") : null;
    if (!t) return;
    e.preventDefault(); e.stopPropagation();
    window.efTheme.toggle();
  }, true);

  function init() {
    apply(get());
    addMenuButton();
    if (!watchSettings()) { var n = 0, iv = setInterval(function () { if (watchSettings() || ++n > 20) clearInterval(iv); }, 400); }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
