/* =========================================================
   ELITEFOUNDERS — INSTALLABLE APP (PWA)
   - Registers the service worker
   - Shows an "Install app" banner when the browser allows it
   - iPhone/iPad (no install event): shows Add to Home Screen steps
   ========================================================= */
(function () {
  const DISMISS_KEY = "ef_install_dismissed_at";
  const INSTALLED_KEY = "ef_installed";
  const COOLDOWN = 7 * 24 * 60 * 60 * 1000; // ask again after 7 days
  const ua = navigator.userAgent || "";
  const isIOS = /iphone|ipad|ipod/i.test(ua) && !window.MSStream;
  const isIOSSafari = isIOS && /safari/i.test(ua) && !/crios|fxios|edgios|opios/i.test(ua);
  const isStandalone = () =>
    window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true;

  let deferredPrompt = null;
  let banner = null;

  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (_) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (_) {} }
  };

  // ---- Service worker ----
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("sw.js").catch(err => console.warn("Service worker failed:", err));
    });
  }

  function recentlyDismissed() {
    const t = parseInt(store.get(DISMISS_KEY) || "0", 10);
    return t && Date.now() - t < COOLDOWN;
  }

  function buildBanner(mode) {
    if (banner) banner.remove();
    banner = document.createElement("div");
    banner.className = "install-banner";
    banner.setAttribute("role", "dialog");
    banner.setAttribute("aria-label", "Install EliteFounders");
    const sub = mode === "ios"
      ? 'Tap <b>Share</b> <span aria-hidden="true">⎙</span>, then <b>Add to Home Screen</b>.'
      : "Add it to your home screen. Opens faster and feels like a real app.";
    banner.innerHTML =
      '<img class="install-icon" src="/icon-192.png?v=43" alt="">' +
      '<div class="install-copy"><b>Install EliteFounders</b><span>' + sub + "</span></div>" +
      '<div class="install-actions">' +
      (mode === "ios" ? "" : '<button type="button" class="btn primary small" data-install="yes">Install</button>') +
      '<button type="button" class="btn small" data-install="no">' + (mode === "ios" ? "Got it" : "Not now") + "</button>" +
      "</div>";
    document.body.appendChild(banner);
    requestAnimationFrame(() => requestAnimationFrame(() => banner.classList.add("show")));
  }

  function hideBanner() {
    if (!banner) return;
    banner.classList.remove("show");
    const b = banner;
    banner = null;
    setTimeout(() => b.remove(), 300);
  }

  function showBanner(force) {
    if (isStandalone() || store.get(INSTALLED_KEY)) return;
    if (!force && recentlyDismissed()) return;
    if (deferredPrompt) buildBanner("native");
    else if (isIOSSafari) buildBanner("ios");
  }

  function addMenuItem() {
    if (document.getElementById("installAppBtn")) return;
    const nav = document.querySelectorAll(".drawer-nav")[1];
    if (!nav) return;
    const b = document.createElement("button");
    b.id = "installAppBtn";
    b.type = "button";
    b.textContent = "Install app";
    b.dataset.install = "menu";
    nav.insertBefore(b, nav.firstChild);
  }

  function removeMenuItem() {
    const b = document.getElementById("installAppBtn");
    if (b) b.remove();
  }

  async function runInstall() {
    if (!deferredPrompt) return;
    const p = deferredPrompt;
    deferredPrompt = null;
    hideBanner();
    p.prompt();
    try {
      const choice = await p.userChoice;
      if (choice && choice.outcome === "dismissed") store.set(DISMISS_KEY, String(Date.now()));
    } catch (_) {}
    removeMenuItem();
  }

  window.addEventListener("beforeinstallprompt", e => {
    e.preventDefault();
    deferredPrompt = e;
    if (!isStandalone()) addMenuItem();
    // wait for the app to finish loading, then show the banner
    setTimeout(() => showBanner(false), 2500);
  });

  window.addEventListener("appinstalled", () => {
    store.set(INSTALLED_KEY, "1");
    deferredPrompt = null;
    hideBanner();
    removeMenuItem();
    if (typeof toast === "function") toast("EliteFounders installed");
  });

  document.addEventListener("click", e => {
    const el = e.target.closest("[data-install]");
    if (!el) return;
    const kind = el.dataset.install;
    if (kind === "yes") runInstall();
    else if (kind === "menu") {
      if (typeof closeMenu === "function") closeMenu();
      if (deferredPrompt) runInstall();
    } else {
      store.set(DISMISS_KEY, String(Date.now()));
      hideBanner();
    }
  });

  // iPhone/iPad Safari never fires beforeinstallprompt, so show the manual steps
  if (isIOSSafari && !isStandalone()) {
    window.addEventListener("load", () => setTimeout(() => showBanner(false), 3500));
  }
})();
