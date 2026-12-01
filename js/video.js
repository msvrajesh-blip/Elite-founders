/* =========================================================
   UPDATE 32
   1) Video links on posts and launches   (efVideo.parse / badge / the "Video link" field in the two forms)
   2) EliteFounders video player          (direct files with our own controls, YouTube / Vimeo embeds)
   3) Launch preview                      (Preview -> Edit / Publish, nothing is saved until Publish)
   Works on top of the existing code: cards, forms and Back-button handling are reused, nothing is replaced.
   UPDATE 33: Instagram (reels / posts), TikTok, Facebook, X, Dailymotion, Twitch, Streamable, Loom, Google Drive and Wistia links
   play through the site's own embed page; any other link is tried as a video file first and otherwise opened as a web page inside
   the player (with an "Open original link" button). Only links that can never play anywhere else (Netflix etc.) are refused.
   ========================================================= */
(function () {
  "use strict";
  var $ = function (id) { return document.getElementById(id); };
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function say(m, t) { try { if (typeof toast === "function") toast(m, t); } catch (e) {} }
  function me() { return typeof currentUser !== "undefined" ? currentUser : null; }
  function fmt(s) {
    s = Math.max(0, Math.floor(+s || 0));
    var h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
    return (h ? h + ":" + (m < 10 ? "0" : "") + m : m) + ":" + (r < 10 ? "0" : "") + r;
  }

  var I = {
    play: '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z"/></svg>',
    pause: '<svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4.2" height="14" rx="1.2"/><rect x="13.8" y="5" width="4.2" height="14" rx="1.2"/></svg>',
    vol: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/></svg>',
    mute: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor"/><path d="m16 9.5 5 5M21 9.5l-5 5"/></svg>',
    fs: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',
    fsx: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5"/></svg>',
    back: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
    warn: '<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.5 2.8 19.5h18.4z"/><path d="M12 10v4.5M12 17.2v.1"/></svg>',
    ok: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>',
    no: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>',
    ext: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7M8 7h9v9"/></svg>'
  };

  /* ---------------------------------------------------------
     1) WHAT KIND OF LINK IS THIS?
     direct      a media file the browser can open itself (.mp4 .webm ...)
     embed       YouTube / Vimeo, played through their own embedded player
     unknown     no file ending: only treated as video after it really loads (see probe)
     unsupported sites that never allow playing outside their own app
     invalid     not a usable http(s) link
     --------------------------------------------------------- */
  var NO_EMBED = { "netflix.com": "Netflix", "primevideo.com": "Prime Video", "hotstar.com": "Hotstar", "disneyplus.com": "Disney+", "snapchat.com": "Snapchat" };
  function cleanUrl(raw) {
    var u = window.efLinks && window.efLinks.cleanUrl ? window.efLinks.cleanUrl(raw) : "";
    return u && u.length <= 2048 ? u : "";
  }
  function hostIs(h, d) { return h === d || h.slice(-(d.length + 1)) === "." + d; }
  /* any page, shown in a sandboxed frame (no top navigation, so a page can never take over the app) */
  function asWeb(info) { return { kind: "web", url: info.url, label: "Web page", embed: info.url, page: info.url, tall: false, sandbox: true }; }
  function parse(raw) {
    var u = cleanUrl(raw);
    if (!u) return { kind: "invalid", url: "", reason: "That doesn't look like a valid link. Use something like https://example.com/video.mp4" };
    var url;
    try { url = new URL(u); } catch (e) { return { kind: "invalid", url: "", reason: "That doesn't look like a valid link." }; }
    var host = url.hostname.toLowerCase().replace(/^www\./, ""), path = url.pathname, id = "", m;
    var qs = url.searchParams, par = encodeURIComponent(location.hostname || "localhost");
    function emb(provider, label, src, tall, page) { return { kind: "embed", provider: provider, label: label, id: "", url: u, embed: src, thumb: "", page: page || u, tall: !!tall, sandbox: true }; }
    function unsup(label, reason) { return { kind: "unsupported", provider: label, url: u, reason: reason }; }

    /* YouTube */
    if (hostIs(host, "youtube.com") || hostIs(host, "youtube-nocookie.com") || host === "youtu.be") {
      if (host === "youtu.be") id = path.slice(1).split("/")[0];
      else if (path === "/watch") id = url.searchParams.get("v") || "";
      else if ((m = path.match(/^\/(?:embed|shorts|live|v)\/([\w-]{11})(?:[/?]|$)/))) id = m[1];
      if (/^[\w-]{11}$/.test(id)) {
        return { kind: "embed", provider: "youtube", label: "YouTube", id: id, url: u,
          embed: "https://www.youtube-nocookie.com/embed/" + id + "?rel=0&playsinline=1&autoplay=1",
          thumb: "https://i.ytimg.com/vi/" + id + "/hqdefault.jpg", page: "https://www.youtube.com/watch?v=" + id };
      }
      return { kind: "unsupported", provider: "youtube", url: u, reason: "This YouTube link doesn't point to one video. Playlists, channels and search pages can't be played here." };
    }
    /* Vimeo */
    if (hostIs(host, "vimeo.com")) {
      m = path.match(/^\/(?:video\/|channels\/[^/]+\/|groups\/[^/]+\/videos\/)?(\d{5,12})(?:\/([0-9a-f]{8,12}))?\/?$/i);
      if (m) {
        var hash = m[2] || (url.searchParams.get("h") || "");
        if (!/^[0-9a-f]{8,12}$/i.test(hash)) hash = "";
        return { kind: "embed", provider: "vimeo", label: "Vimeo", id: m[1], url: u,
          embed: "https://player.vimeo.com/video/" + m[1] + "?autoplay=1&playsinline=1" + (hash ? "&h=" + hash : ""),
          thumb: "", page: "https://vimeo.com/" + m[1] + (hash ? "/" + hash : "") };
      }
      return { kind: "unsupported", provider: "vimeo", url: u, reason: "This Vimeo link doesn't point to one video." };
    }
    /* Instagram: reels, posts and IGTV play through Instagram's own embed page (public posts only) */
    if (hostIs(host, "instagram.com") || host === "instagr.am") {
      m = path.match(/(?:^|\/)(p|reels?|tv)\/([A-Za-z0-9_-]{5,})/i);
      if (m && !/^\/share\//i.test(path)) {
        var ik = m[1].toLowerCase(), it = ik === "p" ? "p" : ik === "tv" ? "tv" : "reel";
        return emb("instagram", "Instagram", "https://www.instagram.com/" + it + "/" + m[2] + "/embed/", true, "https://www.instagram.com/" + it + "/" + m[2] + "/");
      }
      return unsup("Instagram", "This Instagram link doesn't point to one reel or post. Open the reel in Instagram, tap Share, then Copy link, and paste that link (it looks like instagram.com/reel/\u2026).");
    }
    /* TikTok (full video links; the short vm.tiktok.com links can't be opened from here) */
    if (hostIs(host, "tiktok.com")) {
      m = path.match(/\/(?:video|embed\/v2)\/(\d{8,25})/);
      if (m) return emb("tiktok", "TikTok", "https://www.tiktok.com/embed/v2/" + m[1], true);
      return unsup("TikTok", "Use the full TikTok link that has /video/ in it (open the video in a browser and copy the address). Short links like vm.tiktok.com can't be opened from here.");
    }
    /* Facebook */
    if (hostIs(host, "facebook.com") || hostIs(host, "fb.com") || host === "fb.watch") {
      if (host === "fb.watch" || /\/(?:videos?|reels?|watch|share\/[vr])(?:[/?]|$)/i.test(path)) {
        return emb("facebook", "Facebook", "https://www.facebook.com/plugins/video.php?show_text=false&t=0&href=" + encodeURIComponent(u), false);
      }
      return unsup("Facebook", "This Facebook link doesn't point to one video or reel.");
    }
    /* X / Twitter */
    if (hostIs(host, "twitter.com") || hostIs(host, "x.com")) {
      m = path.match(/\/status(?:es)?\/(\d{5,25})/);
      if (m) return emb("x", "X", "https://platform.twitter.com/embed/Tweet.html?dnt=true&id=" + m[1], true);
      return unsup("X", "This X link doesn't point to one post with a video.");
    }
    /* Dailymotion */
    if (hostIs(host, "dailymotion.com") || host === "dai.ly") {
      id = host === "dai.ly" ? path.slice(1).split("/")[0] : ((path.match(/\/video\/([a-z0-9]+)/i) || [])[1] || "");
      if (/^[a-z0-9]{4,}$/i.test(id)) return emb("dailymotion", "Dailymotion", "https://www.dailymotion.com/embed/video/" + id + "?autoplay=1", false);
      return unsup("Dailymotion", "This Dailymotion link doesn't point to one video.");
    }
    /* Twitch (videos, clips, live channels) */
    if (hostIs(host, "twitch.tv")) {
      if ((m = path.match(/^\/(?:[\w]+\/)?videos\/(\d+)/))) return emb("twitch", "Twitch", "https://player.twitch.tv/?video=v" + m[1] + "&parent=" + par + "&autoplay=true", false);
      if (host === "clips.twitch.tv" && (m = path.match(/^\/([\w-]+)/))) return emb("twitch", "Twitch", "https://clips.twitch.tv/embed?clip=" + m[1] + "&parent=" + par + "&autoplay=true", false);
      if ((m = path.match(/\/clip\/([\w-]+)/))) return emb("twitch", "Twitch", "https://clips.twitch.tv/embed?clip=" + m[1] + "&parent=" + par + "&autoplay=true", false);
      if ((m = path.match(/^\/(\w{3,25})\/?$/))) return emb("twitch", "Twitch", "https://player.twitch.tv/?channel=" + m[1] + "&parent=" + par + "&autoplay=true", false);
      return unsup("Twitch", "This Twitch link doesn't point to one video, clip or channel.");
    }
    /* Streamable, Loom, Google Drive, Wistia */
    if (hostIs(host, "streamable.com") && (m = path.match(/^\/(?:[eos]\/)?([a-z0-9]{4,10})\/?$/i))) return emb("streamable", "Streamable", "https://streamable.com/e/" + m[1], false);
    if (hostIs(host, "loom.com") && (m = path.match(/^\/(?:share|embed)\/([a-f0-9]{16,40})/i))) return emb("loom", "Loom", "https://www.loom.com/embed/" + m[1], false);
    if (host === "drive.google.com" && ((m = path.match(/^\/file\/d\/([\w-]{10,})/)) || (m = [0, qs.get("id") || ""]) && /^[\w-]{10,}$/.test(m[1]))) return emb("drive", "Google Drive", "https://drive.google.com/file/d/" + m[1] + "/preview", false);
    if ((hostIs(host, "wistia.com") || hostIs(host, "wistia.net") || host === "wi.st") && (m = path.match(/\/(?:medias|embed\/iframe)\/([a-z0-9]{8,12})/i))) return emb("wistia", "Wistia", "https://fast.wistia.net/embed/iframe/" + m[1], false);

    /* sites that never let their videos play anywhere else (they need the site's own app and a paid account) */
    for (var k in NO_EMBED) {
      if (hostIs(host, k)) return unsup(NO_EMBED[k], NO_EMBED[k] + " videos can't be played inside EliteFounders (the service doesn't allow it). Use a YouTube, Instagram or Vimeo link, or a direct video file.");
    }
    /* direct media files */
    if (/\.(?:mp4|m4v|webm|ogv|ogg|mov)$/i.test(path)) return { kind: "direct", url: u, label: "Video file" };
    if (/\.m3u8$/i.test(path)) {
      var t = document.createElement("video");
      if (t.canPlayType && t.canPlayType("application/vnd.apple.mpegurl")) return { kind: "direct", url: u, label: "Video stream" };
      return { kind: "unsupported", url: u, reason: "This kind of stream (HLS) can't be played on this device. Use an .mp4 or .webm file instead." };
    }
    return { kind: "unknown", url: u, label: "Video link" };
  }

  /* Opens the file in a hidden <video> to learn whether it is really playable (no CORS needed) and how long it is. */
  function probe(url, ms) {
    return new Promise(function (resolve) {
      var v = document.createElement("video"), done = false, timer;
      v.preload = "metadata"; v.muted = true; v.setAttribute("playsinline", "");
      function fin(r) {
        if (done) return; done = true; clearTimeout(timer);
        try { v.removeAttribute("src"); v.load(); } catch (e) {}
        resolve(r);
      }
      timer = setTimeout(function () { fin({ ok: false, reason: "timeout" }); }, ms || 10000);
      v.onloadedmetadata = function () {
        if (!v.videoWidth) return fin({ ok: false, reason: "audio" });
        fin({ ok: true, dur: isFinite(v.duration) ? Math.round(v.duration) : 0, w: v.videoWidth, h: v.videoHeight });
      };
      v.onerror = function () { fin({ ok: false, reason: "error", code: v.error && v.error.code }); };
      v.src = url;
    });
  }

  /* ---------------------------------------------------------
     UPDATE 34  SERVER LOOKUP (api/video-resolve) + AUTOMATIC COVERS
     Instagram : the real video file of a public reel/post, so it plays in OUR player like an uploaded video
     Covers    : YouTube / Vimeo / Instagram / Dailymotion / TikTok pictures, or a frame of a direct video file,
                 or a plain branded picture - so a video post never needs a photo added by hand.
     --------------------------------------------------------- */
  function dbc() { return typeof efSupabase !== "undefined" ? efSupabase : null; }
  function authToken() {
    var c = dbc();
    if (!c || !c.auth || !c.auth.getSession) return Promise.resolve("");
    return c.auth.getSession().then(function (r) { return (r && r.data && r.data.session && r.data.session.access_token) || ""; }, function () { return ""; });
  }
  var RKEY = "efv34:";
  function resolveLink(url) {
    var key = RKEY + url, hit = null;
    try { hit = JSON.parse(sessionStorage.getItem(key) || "null"); } catch (e) {}
    if (hit && hit.r && Date.now() - hit.at < 25 * 60 * 1000) return Promise.resolve(hit.r);   /* Instagram file links expire, so they are only kept a short while */
    return authToken().then(function (tok) {
      if (!tok) return { ok: false, reason: "signed-out" };
      var ctrl = typeof AbortController === "function" ? new AbortController() : null, timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 12000) : null;
      return fetch("/api/video-resolve?url=" + encodeURIComponent(url), { headers: { Authorization: "Bearer " + tok }, cache: "no-store", signal: ctrl ? ctrl.signal : undefined })
        .then(function (r) { if (timer) clearTimeout(timer); return r.ok ? r.json() : { ok: false, reason: "http-" + r.status }; })
        .then(function (j) {
          if (j && j.ok) { try { sessionStorage.setItem(key, JSON.stringify({ at: Date.now(), r: j })); } catch (e) {} }
          return j || { ok: false, reason: "empty" };
        })
        .catch(function () { if (timer) clearTimeout(timer); return { ok: false, reason: "network" }; });
    });
  }
  /* a cover picture as a real File (read through our own server, so the browser's CORS rule never gets in the way) */
  function posterFile(posterUrl) {
    return authToken().then(function (tok) {
      if (!tok || !posterUrl) return null;
      return fetch("/api/video-resolve?img=" + encodeURIComponent(posterUrl), { headers: { Authorization: "Bearer " + tok }, cache: "no-store" })
        .then(function (r) { return r.ok ? r.blob() : null; })
        .then(function (b) {
          if (!b || b.size < 500 || !/^image\//.test(b.type)) return null;
          var ext = /png/.test(b.type) ? "png" : /webp/.test(b.type) ? "webp" : "jpg";
          return new File([b], "video-cover." + ext, { type: b.type });
        })
        .catch(function () { return null; });
    });
  }
  /* a frame of a direct video file (only possible when the file's site allows reading its pictures) */
  function frameFile(url) {
    return new Promise(function (resolve) {
      var v = document.createElement("video"), done = false, timer;
      v.crossOrigin = "anonymous"; v.muted = true; v.preload = "auto"; v.setAttribute("playsinline", "");
      function fin(f) { if (done) return; done = true; clearTimeout(timer); try { v.removeAttribute("src"); v.load(); } catch (e) {} resolve(f); }
      timer = setTimeout(function () { fin(null); }, 9000);
      v.onerror = function () { fin(null); };
      v.onloadedmetadata = function () { try { v.currentTime = Math.min(1, (isFinite(v.duration) && v.duration > 0 ? v.duration : 2) * 0.1); } catch (e) { fin(null); } };
      v.onseeked = function () {
        try {
          var w = v.videoWidth, h = v.videoHeight; if (!w || !h) return fin(null);
          var k = Math.min(1, 1280 / Math.max(w, h)), cv = document.createElement("canvas");
          cv.width = Math.round(w * k); cv.height = Math.round(h * k);
          cv.getContext("2d").drawImage(v, 0, 0, cv.width, cv.height);
          cv.toBlob(function (b) { fin(b && b.size > 800 ? new File([b], "video-cover.jpg", { type: "image/jpeg" }) : null); }, "image/jpeg", 0.85);
        } catch (e) { fin(null); }
      };
      v.src = url;
    });
  }
  /* last resort, so a video post always has a cover */
  function placeholderFile(label) {
    return new Promise(function (resolve) {
      try {
        var cv = document.createElement("canvas"); cv.width = 1280; cv.height = 720; var c = cv.getContext("2d");
        var g = c.createLinearGradient(0, 0, 1280, 720); g.addColorStop(0, "#14395f"); g.addColorStop(1, "#1f5fa8");
        c.fillStyle = g; c.fillRect(0, 0, 1280, 720);
        c.fillStyle = "rgba(255,255,255,.16)"; c.beginPath(); c.arc(640, 330, 120, 0, Math.PI * 2); c.fill();
        c.fillStyle = "#ffffff"; c.beginPath(); c.moveTo(605, 270); c.lineTo(605, 390); c.lineTo(710, 330); c.closePath(); c.fill();
        c.textAlign = "center"; c.font = "600 40px system-ui, sans-serif"; c.fillText(label || "Video", 640, 530);
        cv.toBlob(function (b) { resolve(b ? new File([b], "video-cover.jpg", { type: "image/jpeg" }) : null); }, "image/jpeg", 0.88);
      } catch (e) { resolve(null); }
    });
  }
  /* the cover for a video link, as a File ready for the normal photo upload. Never rejects; may resolve null only if the browser can't draw at all. */
  function autoThumb(raw) {
    var info = parse(raw);
    if (info.kind === "invalid" || info.kind === "unsupported") return Promise.resolve(null);
    var label = info.label || "Video", chain;
    if (info.kind === "direct" || info.kind === "unknown") chain = frameFile(info.url);
    else if (info.kind === "embed" && /^(youtube|vimeo|instagram|dailymotion|tiktok)$/.test(info.provider)) {
      chain = resolveLink(info.url).then(function (r) { return r && r.poster ? posterFile(r.poster) : null; });
    } else chain = Promise.resolve(null);
    return chain.then(function (f) { return f || placeholderFile(label); }, function () { return placeholderFile(label); });
  }

  /* ---------------------------------------------------------
     FEED PREVIEW  (badge on the photo / cover; nothing is loaded until it is tapped)
     --------------------------------------------------------- */
  function badge(x, opts) {
    if (!x || !x.video_url) return "";
    var info = parse(x.video_url);
    if (info.kind === "invalid" || info.kind === "unsupported") return "";   /* never show an unplayable link as a video */
    opts = opts || {};
    var dur = x.video_meta && +x.video_meta.dur > 0 ? Math.round(+x.video_meta.dur) : 0;
    return '<button type="button" class="ef-vplay" data-vsrc="' + esc(info.url) + '" data-vposter="' + esc(opts.poster || "") + '" data-vtitle="' + esc(opts.title || "Video") + '" data-vby="' + esc(x.person || "") + '" data-vdur="' + dur + '" aria-label="Play video' + (dur ? ", " + fmt(dur) : "") + '">' +
      '<span class="ef-vplay-ic">' + I.play + "</span>" + (dur ? '<span class="ef-vdur">' + fmt(dur) + "</span>" : "") + "</button>";
  }
  function thumbFor(x) {
    if (!x || !x.video_url) return "";
    var info = parse(x.video_url);
    return info.kind === "embed" && info.thumb ? info.thumb : "";
  }

  /* ---------------------------------------------------------
     2) THE PLAYER
     --------------------------------------------------------- */
  var pl = null, cur = null, hideT = null, lastY = 0, opener = null;
  var RATES = [0.5, 0.75, 1, 1.25, 1.5, 2];

  function buildPlayer() {
    if (pl) return;
    pl = document.createElement("div");
    pl.id = "efVideoPlayer"; pl.className = "ef-vp"; pl.setAttribute("role", "dialog"); pl.setAttribute("aria-modal", "true"); pl.setAttribute("aria-label", "Video player");
    pl.innerHTML =
      '<div class="ef-vp-bar"><button type="button" class="ef-vp-close" data-vp="close" aria-label="Close video">' + I.back + '</button><div class="ef-vp-title"></div></div>' +
      '<div class="ef-vp-stage" data-state="loading">' +
        '<div class="ef-vp-media"></div>' +
        '<div class="ef-vp-skel" aria-hidden="true"><span class="ef-vp-spin"></span></div>' +
        '<button type="button" class="ef-vp-big" data-vp="toggle" aria-label="Play" hidden>' + I.play + "</button>" +
        '<div class="ef-vp-err" role="alert" hidden><div class="ef-vp-err-ic">' + I.warn + '</div><b class="ef-vp-err-t"></b><p class="ef-vp-err-m"></p><div class="ef-vp-err-a"><button type="button" class="ef-vp-btn2" data-vp="retry">Try again</button><a class="ef-vp-btn2 ghost" data-vp-orig target="_blank" rel="noopener noreferrer nofollow">Open original link ' + I.ext + "</a></div></div>" +
        '<div class="ef-vp-controls" hidden>' +
          '<div class="ef-vp-seekrow"><span class="ef-vp-cur">0:00</span><input class="ef-vp-seek" type="range" min="0" max="1000" step="1" value="0" aria-label="Seek"><span class="ef-vp-dur">0:00</span></div>' +
          '<div class="ef-vp-btns"><button type="button" class="ef-vp-ib" data-vp="toggle" aria-label="Play">' + I.play + "</button>" +
            '<div class="ef-vp-vol"><button type="button" class="ef-vp-ib" data-vp="mute" aria-label="Mute">' + I.vol + '</button><input class="ef-vp-volr" type="range" min="0" max="100" step="1" value="100" aria-label="Volume"></div>' +
            '<span class="ef-vp-sp"></span>' +
            '<div class="ef-vp-speedwrap"><button type="button" class="ef-vp-speed" data-vp="speed" aria-label="Playback speed" aria-haspopup="true">1x</button><div class="ef-vp-speedmenu" hidden role="menu">' + RATES.map(function (r) { return '<button type="button" role="menuitem" data-rate="' + r + '">' + r + "x</button>"; }).join("") + "</div></div>" +
            '<button type="button" class="ef-vp-ib" data-vp="fs" aria-label="Fullscreen">' + I.fs + "</button></div>" +
        "</div>" +
      "</div>" +
      '<div class="ef-vp-meta"><div class="ef-vp-mt"></div><div class="ef-vp-mb"></div><div class="ef-vp-note" hidden></div></div>';
    document.body.appendChild(pl);

    pl.addEventListener("click", onClick);
    var seek = pl.querySelector(".ef-vp-seek"), volr = pl.querySelector(".ef-vp-volr");
    seek.addEventListener("input", function () {
      var v = cur && cur.video; if (!v || !isFinite(v.duration)) return;
      cur.seeking = true; paintSeek(seek.value / 1000 * v.duration, v.duration);
    });
    seek.addEventListener("change", function () {
      var v = cur && cur.video; if (!v || !isFinite(v.duration)) return;
      v.currentTime = seek.value / 1000 * v.duration; cur.seeking = false;
    });
    volr.addEventListener("input", function () { var v = cur && cur.video; if (!v) return; v.volume = volr.value / 100; v.muted = v.volume === 0; });
    pl.querySelector(".ef-vp-stage").addEventListener("click", function (e) {
      if (!cur || !cur.video) return;
      if (e.target.closest(".ef-vp-controls,.ef-vp-err,.ef-vp-big")) return;
      var st = this;
      if (st.classList.contains("ui-hidden")) showUi(); else togglePlay();
    });
    document.addEventListener("fullscreenchange", fsChanged); document.addEventListener("webkitfullscreenchange", fsChanged);
    document.addEventListener("keydown", function (e) {
      if (!pl.classList.contains("show")) return;
      var tag = (e.target && e.target.tagName) || "";
      if (e.key === "Escape") { if (!(document.fullscreenElement || document.webkitFullscreenElement)) { e.stopImmediatePropagation(); close(); } return; }
      if (!cur || !cur.video || tag === "INPUT" && e.target.type !== "range") return;
      var v = cur.video;
      if (e.key === " " || e.key === "k") { if (tag !== "BUTTON") { e.preventDefault(); togglePlay(); } }
      else if (e.key === "ArrowRight") { v.currentTime = Math.min(v.duration || 1e9, v.currentTime + 5); }
      else if (e.key === "ArrowLeft") { v.currentTime = Math.max(0, v.currentTime - 5); }
      else if (e.key === "m") { v.muted = !v.muted; }
      else if (e.key === "f") { toggleFs(); }
    }, true);
    if (typeof window.efRegisterOverlay === "function") { try { window.efRegisterOverlay("videoplayer", pl, close); } catch (e) {} }   /* phone Back closes the player */
  }

  function onClick(e) {
    var b = e.target.closest("[data-vp],[data-rate]"); if (!b) { hideSpeed(); return; }
    var a = b.getAttribute("data-vp"), v = cur && cur.video;
    if (b.hasAttribute("data-rate")) { if (v) { v.playbackRate = +b.getAttribute("data-rate"); pl.querySelector(".ef-vp-speed").textContent = b.getAttribute("data-rate") + "x"; } hideSpeed(); return; }
    if (a !== "speed") hideSpeed();
    if (a === "close") close();
    else if (a === "toggle") togglePlay();
    else if (a === "mute") { if (v) v.muted = !v.muted; }
    else if (a === "fs") toggleFs();
    else if (a === "speed") { var m = pl.querySelector(".ef-vp-speedmenu"); m.hidden = !m.hidden; showUi(); }
    else if (a === "retry") { if (cur && cur.data) start(cur.data); }
    if (v) showUi();
  }
  function hideSpeed() { var m = pl && pl.querySelector(".ef-vp-speedmenu"); if (m) m.hidden = true; }
  function setState(s) { pl.querySelector(".ef-vp-stage").setAttribute("data-state", s); }
  function paintSeek(t, d) {
    var seek = pl.querySelector(".ef-vp-seek");
    pl.querySelector(".ef-vp-cur").textContent = fmt(t);
    if (isFinite(d) && d > 0) { var p = Math.min(100, t / d * 100); seek.value = Math.round(t / d * 1000); seek.style.setProperty("--p", p + "%"); }
  }
  function paintPlay() {
    var v = cur && cur.video, playing = v && !v.paused && !v.ended;
    pl.querySelectorAll('.ef-vp-ib[data-vp="toggle"]').forEach(function (b) { b.innerHTML = playing ? I.pause : I.play; b.setAttribute("aria-label", playing ? "Pause" : "Play"); });
    var big = pl.querySelector(".ef-vp-big");
    big.hidden = !(v && !playing && pl.querySelector(".ef-vp-stage").getAttribute("data-state") !== "error" && cur.started !== false);
  }
  function paintVol() {
    var v = cur && cur.video; if (!v) return;
    var mu = v.muted || v.volume === 0, b = pl.querySelector('[data-vp="mute"]');
    b.innerHTML = mu ? I.mute : I.vol; b.setAttribute("aria-label", mu ? "Unmute" : "Mute");
    pl.querySelector(".ef-vp-volr").value = mu ? 0 : Math.round(v.volume * 100);
    pl.querySelector(".ef-vp-volr").style.setProperty("--p", (mu ? 0 : v.volume * 100) + "%");
  }
  function showUi() {
    var st = pl.querySelector(".ef-vp-stage"); st.classList.remove("ui-hidden");
    clearTimeout(hideT);
    var v = cur && cur.video;
    if (v && !v.paused) hideT = setTimeout(function () { hideSpeed(); st.classList.add("ui-hidden"); }, 2800);
  }
  function togglePlay() {
    var v = cur && cur.video; if (!v) return;
    if (v.paused || v.ended) { var p = v.play(); if (p && p.catch) p.catch(function () {}); } else v.pause();
  }
  function fsChanged() {
    var on = !!(document.fullscreenElement || document.webkitFullscreenElement);
    if (!pl) return;
    var b = pl.querySelector('[data-vp="fs"]'); b.innerHTML = on ? I.fsx : I.fs; b.setAttribute("aria-label", on ? "Exit fullscreen" : "Fullscreen");
  }
  function toggleFs() {
    var st = pl.querySelector(".ef-vp-stage"), v = cur && cur.video;
    if (document.fullscreenElement || document.webkitFullscreenElement) { (document.exitFullscreen || document.webkitExitFullscreen).call(document); return; }
    var req = st.requestFullscreen || st.webkitRequestFullscreen;
    if (req) { try { var r = req.call(st); if (r && r.catch) r.catch(function () { if (v && v.webkitEnterFullscreen) try { v.webkitEnterFullscreen(); } catch (e) {} }); } catch (e) {} }
    else if (v && v.webkitEnterFullscreen) { try { v.webkitEnterFullscreen(); } catch (e) {} }
  }

  function showError(title, msg, d) {
    setState("error");
    var st = pl.querySelector(".ef-vp-stage");
    st.querySelector(".ef-vp-err").hidden = false; st.querySelector(".ef-vp-controls").hidden = true; st.querySelector(".ef-vp-big").hidden = true;
    st.querySelector(".ef-vp-err-t").textContent = title; st.querySelector(".ef-vp-err-m").textContent = msg;
    var orig = st.querySelector("[data-vp-orig]"), safe = cleanUrl(d && d.src);
    if (safe) { orig.href = safe; orig.hidden = false; } else orig.hidden = true;
    st.querySelector('[data-vp="retry"]').hidden = !(d && d.src && cleanUrl(d.src));
  }
  var MEDIA_ERR = {
    1: ["Playback stopped", "The video was interrupted. Try again."],
    2: ["Connection problem", "The video couldn't be downloaded. Check your internet connection and try again."],
    3: ["Can't play this video", "This device can't decode the video (its format or codec isn't supported). MP4 (H.264) and WebM work best."],
    4: ["Can't play this video", "The link isn't a playable video file, or the website that hosts it doesn't allow other sites to play it."]
  };

  function cleanup() {
    clearTimeout(hideT);
    if (!pl) return;
    var media = pl.querySelector(".ef-vp-media");
    if (cur && cur.video) { try { cur.video.pause(); cur.video.removeAttribute("src"); cur.video.load(); } catch (e) {} }
    if (cur && cur.timer) clearTimeout(cur.timer);
    media.innerHTML = "";   /* removing an iframe also stops its sound */
    if (document.fullscreenElement || document.webkitFullscreenElement) { try { (document.exitFullscreen || document.webkitExitFullscreen).call(document); } catch (e) {} }
    cur = null;
  }

  /* UPDATE 35: why a reel did not open in our own player (shown in the small note, so a failed test says what to fix) */
  function igWhy(r) {
    if (!r) return "";
    if (r === "signed-out") return "Sign in to play reels inside EliteFounders";
    if (r === "blocked") return "Instagram refused the server\u2019s request";
    if (r === "login-wall") return "Instagram asked for a login for this reel";
    if (r === "no-video-found") return "Instagram\u2019s page had no video file for this reel";
    if (r === "not-found") return "Instagram couldn\u2019t find this reel - it may be private or removed";
    if (r === "file-expired") return "the video file link from Instagram stopped working";
    if (r === "http-401" || r === "http-403") return "the lookup needs you to be signed in";
    if (r === "bad-link") return "this isn\u2019t a link to one reel or post";
    return "the lookup didn\u2019t answer";
  }

  /* a provider's own player (YouTube, Instagram...) or, for any other link, the page itself, shown in a frame */
  function startFrame(info, d, why, reason) {
    var media = pl.querySelector(".ef-vp-media"), note = pl.querySelector(".ef-vp-note"), st = pl.querySelector(".ef-vp-stage");
    media.innerHTML = ""; setState("loading");
    st.querySelector(".ef-vp-controls").hidden = true; st.querySelector(".ef-vp-big").hidden = true;
    var web = info.kind === "web";
    var f = document.createElement("iframe");
    f.className = "ef-vp-frame" + (info.tall ? " tall" : "") + (web ? " fill" : ""); f.title = d.title || "Video";
    f.setAttribute("allow", "autoplay; fullscreen; picture-in-picture; encrypted-media; clipboard-write");
    f.setAttribute("allowfullscreen", ""); f.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
    if (info.sandbox) f.setAttribute("sandbox", "allow-scripts allow-same-origin allow-presentation allow-popups allow-popups-to-escape-sandbox allow-forms");   /* no top navigation: an embedded page can never take over the app */
    f.onload = function () { if (cur && cur.frame === f) { clearTimeout(cur.timer); setState("ready"); } };
    cur.frame = f; media.appendChild(f);
    var page = info.page || info.url;
    cur.timer = setTimeout(function () {
      if (!cur || cur.frame !== f) return;
      showError("This video is taking too long", web ? "The page didn't load. The site may be down or may not allow being shown inside other apps." : "It may be private, removed, or the owner may have turned off playing it on other sites.", d);
      var orig = pl.querySelector("[data-vp-orig]"); orig.href = page; orig.hidden = false;
    }, 15000);
    f.src = info.embed;
    note.hidden = false;
    note.innerHTML = (web
      ? "This link is a web page, not a video file. If it stays blank, the site doesn\u2019t allow being shown inside other apps. "
      : (why === "direct" ? "This reel couldn\u2019t be loaded directly right now, so Instagram\u2019s own player is shown." + (igWhy(reason) ? " (" + igWhy(reason) + ")" : "") + " " : "Played by " + esc(info.label) + ". ") + "If it doesn\u2019t start, the owner may have turned off playing it on other sites" + (info.provider === "instagram" ? " (only public posts and reels can play)" : "") + ". ") +
      '<a href="' + esc(page) + '" target="_blank" rel="noopener noreferrer nofollow">Open ' + (web ? "original link" : "on " + esc(info.label)) + " " + I.ext + "</a>";
  }

  function start(d) {
    cleanup();
    cur = { data: d, video: null, started: true };
    var st = pl.querySelector(".ef-vp-stage"), media = pl.querySelector(".ef-vp-media"), note = pl.querySelector(".ef-vp-note");
    st.classList.remove("ui-hidden");
    st.querySelector(".ef-vp-err").hidden = true; st.querySelector(".ef-vp-controls").hidden = true; st.querySelector(".ef-vp-big").hidden = true;
    note.hidden = true; note.innerHTML = "";
    pl.querySelector(".ef-vp-speed").textContent = "1x"; pl.querySelector(".ef-vp-seek").value = 0; pl.querySelector(".ef-vp-seek").style.setProperty("--p", "0%");
    pl.querySelector(".ef-vp-cur").textContent = "0:00"; pl.querySelector(".ef-vp-dur").textContent = d.dur ? fmt(d.dur) : "0:00";
    setState("loading");
    var info = parse(d.src);

    if (info.kind === "invalid" || info.kind === "unsupported") { showError("This video can't be played here", info.reason || "This link isn't a supported video.", d); return; }

    if (info.kind === "embed" && info.provider === "instagram") { startInstagram(info, d); return; }   /* UPDATE 34: plays in our own player when the file can be found */
    if (info.kind === "embed" || info.kind === "web") { startFrame(info, d); return; }
    startDirect(info, d, null);
  }

  /* Instagram: ask the server for the real video file; if it can't be found, fall back to Instagram's own player */
  function startInstagram(info, d) {
    var my = cur; setState("loading");
    resolveLink(info.url).then(function (r) {
      if (!cur || cur !== my) return;                          /* closed, or another video was opened meanwhile */
      if (r && r.ok && r.video) {
        if (r.poster && !d.poster) d.poster = r.poster;
        if (r.dur && !d.dur) { d.dur = r.dur; pl.querySelector(".ef-vp-dur").textContent = fmt(r.dur); }
        startDirect({ kind: "direct", url: r.video, label: "Instagram" }, d, info);
      } else startFrame(info, d, "direct", r && r.reason);
    });
  }

  /* a video file played with our own controls (uploaded-video style). igInfo is set when the file came from an Instagram link. */
  function startDirect(info, d, igInfo) {
    var st = pl.querySelector(".ef-vp-stage"), media = pl.querySelector(".ef-vp-media"), note = pl.querySelector(".ef-vp-note");
    media.innerHTML = "";
    var v = document.createElement("video");
    v.className = "ef-vp-video"; v.setAttribute("playsinline", ""); v.setAttribute("webkit-playsinline", ""); v.setAttribute("controlslist", "nodownload");
    v.preload = "metadata"; v.controls = false;
    if (d.poster && /^https?:\/\//i.test(d.poster)) v.poster = d.poster;
    cur.video = v; media.appendChild(v);
    st.querySelector(".ef-vp-controls").hidden = false;
    v.addEventListener("loadedmetadata", function () {
      pl.querySelector(".ef-vp-dur").textContent = isFinite(v.duration) ? fmt(v.duration) : "Live";
      setState("ready"); paintPlay(); paintVol();
    });
    v.addEventListener("canplay", function () { if (!v.paused || st.getAttribute("data-state") === "buffering") setState("ready"); });
    v.addEventListener("waiting", function () { setState("buffering"); });
    v.addEventListener("stalled", function () { if (!v.paused) setState("buffering"); });
    v.addEventListener("playing", function () { setState("ready"); paintPlay(); showUi(); });
    v.addEventListener("play", paintPlay); v.addEventListener("pause", function () { paintPlay(); showUi(); });
    v.addEventListener("ended", function () { paintPlay(); showUi(); });
    v.addEventListener("volumechange", paintVol);
    v.addEventListener("timeupdate", function () { if (!cur || cur.seeking) return; paintSeek(v.currentTime, v.duration); });
    v.addEventListener("progress", function () {
      try { if (v.buffered.length && isFinite(v.duration) && v.duration > 0) pl.querySelector(".ef-vp-seek").style.setProperty("--b", (v.buffered.end(v.buffered.length - 1) / v.duration * 100) + "%"); } catch (e) {}
    });
    v.addEventListener("error", function () {
      if (igInfo && cur && cur.video === v && !cur.fell) { cur.fell = true; try { v.pause(); v.removeAttribute("src"); v.load(); } catch (e) {} cur.video = null; startFrame(igInfo, d, "direct", "file-expired"); return; }   /* expired or blocked file link */
      if (info.kind === "unknown" && cur && cur.video === v && !cur.fell && /^https:\/\//i.test(d.src)) { cur.fell = true; try { v.pause(); v.removeAttribute("src"); v.load(); } catch (e) {} cur.video = null; startFrame(asWeb(info), d); return; }   /* not a video file: show the page itself */
      var c = (v.error && v.error.code) || 4, m = MEDIA_ERR[c] || MEDIA_ERR[4];
      if (location.protocol === "https:" && /^http:\/\//i.test(d.src)) m = ["Can't play this video", "This link starts with http://, which browsers block on a secure page. Ask the owner for an https:// link."];
      showError(m[0], m[1], d);
    });
    v.src = info.url;
    var p = v.play();   /* started by the person's tap on the preview; if the browser still refuses, the big Play button appears */
    if (p && p.catch) p.catch(function (err) {
      /* only "the browser wants another tap" shows the big Play button; a broken file is handled by the error event above and must never look playable */
      if (cur && cur.video === v && err && err.name === "NotAllowedError" && pl.querySelector(".ef-vp-stage").getAttribute("data-state") !== "error") { setState("ready"); paintPlay(); }
    });
    paintVol(); paintPlay();
  }

  function open(d, from) {
    buildPlayer();
    opener = from || null; lastY = window.pageYOffset || 0;
    pl.querySelector(".ef-vp-title").textContent = "Video";
    pl.querySelector(".ef-vp-mt").textContent = d.title || "Video";
    pl.querySelector(".ef-vp-mb").textContent = d.by ? "by " + d.by : "";
    pl.classList.add("show");
    start(d);
    try { pl.querySelector(".ef-vp-close").focus({ preventScroll: true }); } catch (e) {}
  }
  function close() {
    if (!pl || !pl.classList.contains("show")) return;
    cleanup();
    pl.classList.remove("show");
    /* back to exactly where the feed was. The app's own Back handling can nudge the page a moment later,
       so the saved position is put back right away and checked again shortly after. */
    var y = lastY, o = opener, pg = (document.querySelector(".page.active") || {}).id; opener = null;
    function restore() {
      if (pl.classList.contains("show")) return;                                   /* another video was opened meanwhile */
      if (((document.querySelector(".page.active") || {}).id) !== pg) return;       /* the person went to another page */
      if (Math.abs((window.pageYOffset || 0) - y) > 2) { try { window.scrollTo({ top: y, left: 0, behavior: "instant" }); } catch (e) { window.scrollTo(0, y); } }
    }
    requestAnimationFrame(function () {
      restore();
      try { if (o && document.contains(o)) o.focus({ preventScroll: true }); } catch (e) {}
    });
    setTimeout(restore, 150); setTimeout(restore, 450);
  }

  /* a cover/thumbnail that can't load (private or removed YouTube video, dead image link) falls back to a calm placeholder, never a broken-image icon */
  document.addEventListener("error", function (e) {
    var im = e.target; if (!im || im.tagName !== "IMG" || !im.closest) return;
    var cover = im.closest(".ef-vwrap .launch-cover");
    if (cover) { cover.textContent = im.getAttribute("alt") || "Launch"; return; }
    if (im.closest(".post-image.has-video")) im.style.visibility = "hidden";
  }, true);

  /* Tapping the play circle on a post, or anywhere on a launch cover, opens the player.
     Tapping the rest of a post photo is left alone so the post itself opens (the scrolling post viewer).
     Inside that viewer the whole photo of a video post plays. */
  document.addEventListener("click", function (e) {
    var t = e.target; if (!t || !t.closest) return;
    var b = t.closest(".ef-vplay");
    if (!b) {
      var wrap = t.closest(".ef-vwrap") || t.closest("#efPostViewer .post-image.has-video");
      if (!wrap) return;
      b = wrap.querySelector(".ef-vplay");
    }
    if (!b) return;
    e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
    open({ src: b.getAttribute("data-vsrc"), poster: b.getAttribute("data-vposter"), title: b.getAttribute("data-vtitle"), by: b.getAttribute("data-vby"), dur: +b.getAttribute("data-vdur") || 0 }, b);
  }, true);

  /* ---------------------------------------------------------
     VIDEO LINK FIELD in the Post and Launch forms
     --------------------------------------------------------- */
  var TYPES = { post: { modal: "postModal", submit: "submit-post", list: "dbPosts", edit: "openEditPost" }, launch: { modal: "launchModal", submit: "submit-launch", list: "dbLaunches", edit: "openEditLaunch" } };
  var S = {};   /* per form: { raw, info, state: empty|checking|ok|bad, meta, msg, tok, had } */

  function box(type) { var m = $(TYPES[type].modal); return m ? m.querySelector(".vd-box") : null; }
  function paintStatus(type) {
    var b = box(type), s = S[type]; if (!b || !s) return;
    var el = b.querySelector(".vd-status"), inp = b.querySelector(".vd-url");
    inp.classList.toggle("is-bad", s.state === "bad");
    if (s.state === "empty") { el.hidden = true; el.className = "vd-status"; el.textContent = ""; return; }
    el.hidden = false; el.className = "vd-status " + s.state;
    el.innerHTML = (s.state === "checking" ? '<span class="vd-spin" aria-hidden="true"></span>' : s.state === "ok" ? I.ok : I.no) + "<span>" + esc(s.msg) + "</span>";
  }
  function evaluate(type) {
    var b = box(type); if (!b) return;
    var raw = b.querySelector(".vd-url").value.trim(), s = S[type] || (S[type] = { had: false });
    if (raw === s.raw && s.state && s.state !== "empty") return;
    s.raw = raw; s.tok = (s.tok || 0) + 1; var tok = s.tok;
    if (!raw) { s.state = "empty"; s.info = null; s.meta = null; paintStatus(type); return; }
    var info = parse(raw); s.info = info;
    if (info.kind === "invalid" || info.kind === "unsupported") { s.state = "bad"; s.msg = info.reason; s.meta = null; paintStatus(type); return; }
    if (info.kind === "embed") { s.state = "ok"; s.meta = { k: info.provider }; s.msg = info.label + " video found. It will play inside EliteFounders."; paintStatus(type); return; }
    s.state = "checking"; s.msg = "Checking that the video can be played\u2026"; s.meta = null; paintStatus(type);
    probe(info.url).then(function (r) {
      if (!S[type] || S[type].tok !== tok) return;   /* the field changed while checking */
      if (r.ok) { s.state = "ok"; s.meta = { k: "direct", dur: r.dur || 0, w: r.w || 0, h: r.h || 0 }; s.msg = "Video found" + (r.dur ? " \u00B7 " + fmt(r.dur) : "") + ". It will play inside EliteFounders."; }
      else if (info.kind === "unknown" && r.reason !== "audio" && !(location.protocol === "https:" && /^http:\/\//i.test(info.url))) {
        s.state = "ok"; s.meta = { k: "web" };
        s.msg = "This link isn't a video file, so it will open as a web page inside EliteFounders. Some sites don't allow that; viewers can then tap Open original link.";
      }
      else {
        s.state = "bad"; s.meta = null;
        s.msg = r.reason === "audio" ? "That file has no picture (it looks like audio only). Use a video file."
          : r.reason === "timeout" ? "The video took too long to respond, so it couldn't be checked. Make sure the link is public and try again."
          : location.protocol === "https:" && /^http:\/\//i.test(info.url) ? "Links starting with http:// can't be played on a secure page. Use an https:// link."
          : info.kind === "direct" ? "That video file couldn't be loaded. Check that the link is public and the format is supported (MP4 or WebM work best)."
          : "No playable video was found at that link. Use a direct video file (.mp4, .webm), or a YouTube or Vimeo link.";
      }
      paintStatus(type);
    });
  }
  function buildBox(type) {
    var t = TYPES[type], modal = $(t.modal); if (!modal || modal.querySelector(".vd-box")) return;
    var btn = modal.querySelector('[data-action="' + t.submit + '"]'); if (!btn) return;
    var b = document.createElement("div"); b.className = "vd-box"; b.setAttribute("data-vd", type);
    b.innerHTML =
      '<div class="field full"><label for="vdUrl_' + type + '">Video link <span class="lk-opt">(optional)</span></label>' +
      '<input id="vdUrl_' + type + '" class="vd-url" type="url" inputmode="url" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="Paste a video link (YouTube, Instagram, .mp4 \u2026)"></div>' +
      '<div class="vd-status" role="status" aria-live="polite" hidden></div>' +
      '<p class="vd-hint">YouTube, Instagram reels and posts, TikTok, Facebook, X, Vimeo, Twitch, Dailymotion, Loom, Google Drive and direct video files (.mp4, .webm) play inside EliteFounders. Any other link opens as a web page.' + (type === "post" ? " The cover picture is made from the video automatically; choose your own photo only if you want a different one." : " The cover picture is made from the video automatically unless you add your own image.") + "</p>";
    var anchor = modal.querySelector(".lk-box") || btn;
    anchor.parentNode.insertBefore(b, anchor);
    var inp = b.querySelector(".vd-url"), deb;
    inp.addEventListener("input", function () { clearTimeout(deb); var s = S[type] || (S[type] = {}); if (s.state === "bad" || s.state === "ok") { s.state = "empty"; s.raw = null; paintStatus(type); } deb = setTimeout(function () { evaluate(type); }, 650); });
    inp.addEventListener("blur", function () { clearTimeout(deb); evaluate(type); });
    inp.addEventListener("paste", function () { clearTimeout(deb); setTimeout(function () { evaluate(type); }, 30); });
    S[type] = { state: "empty", had: false };
  }
  function resetBox(type) {
    var b = box(type); if (!b) return;
    b.querySelector(".vd-url").value = ""; S[type] = { state: "empty", had: false, tok: ((S[type] && S[type].tok) || 0) + 1 };
    paintStatus(type);
  }
  function fillBox(type, row) {
    var b = box(type); if (!b || !row) return;
    var s = S[type] = { state: "empty", had: !!row.video_url, tok: ((S[type] && S[type].tok) || 0) + 1 };
    b.querySelector(".vd-url").value = row.video_url || "";
    if (row.video_url) {
      var info = parse(row.video_url); s.raw = row.video_url; s.info = info;
      if (info.kind === "invalid" || info.kind === "unsupported") { s.state = "bad"; s.msg = info.reason; }
      else { s.state = "ok"; s.meta = row.video_meta || (info.kind === "embed" ? { k: info.provider } : null); s.msg = "Current video. Change or clear the link to replace it."; }
    }
    paintStatus(type);
  }
  /* what the existing publish code asks for before saving (see efLinkCheck in auth.js) */
  function videoCheck(type) {
    var b = box(type); if (!b) return { ok: true, payload: {} };
    var s = S[type] || (S[type] = { state: "empty" });
    var raw = b.querySelector(".vd-url").value.trim();
    function bad(msg) {
      s.state = "bad"; s.msg = msg; paintStatus(type);
      try { b.querySelector(".vd-url").focus({ preventScroll: true }); } catch (e) {}
      b.scrollIntoView({ block: "center", behavior: "smooth" });
      return { ok: false, payload: {} };
    }
    if (!raw) return { ok: true, payload: s.had ? { video_url: null, video_meta: null } : {} };   /* link removed while editing */
    if (s.raw !== raw || !s.state || s.state === "empty") evaluate(type);
    if (s.state === "checking") {
      paintStatus(type); b.scrollIntoView({ block: "center", behavior: "smooth" });
      say("Still checking your video link. Give it a moment and try again.", "warning");
      return { ok: false, payload: {} };
    }
    if (s.state === "bad") return bad(s.msg || "That video link can't be played.");
    return { ok: true, payload: { video_url: s.info.url, video_meta: s.meta || null } };
  }
  function wrapCheck() {
    if (!window.efLinks || window.efLinks.__vd) return;
    var orig = window.efLinks.check;
    window.efLinks.check = function (type) {
      var r = typeof orig === "function" ? orig.apply(this, arguments) : { ok: true, payload: {} };
      if (!r.ok || !TYPES[type]) return r;
      var v = videoCheck(type);
      if (!v.ok) return { ok: false, payload: {} };
      r.payload = Object.assign({}, r.payload, v.payload);
      return r;
    };
    window.efLinks.__vd = true;
  }
  function initForms() {
    Object.keys(TYPES).forEach(function (k) {
      var t = TYPES[k]; buildBox(k);
      var m = $(t.modal);
      if (m && !m.__vdWatch) {
        m.__vdWatch = true;
        new MutationObserver(function () { if (!m.classList.contains("show")) resetBox(k); }).observe(m, { attributes: true, attributeFilter: ["class"] });
      }
      var fn = window[t.edit];
      if (typeof fn === "function" && !fn.__vd) {
        var w = function (id) {
          var r = fn.apply(this, arguments);
          try { var arr = (0, eval)("typeof " + t.list + '!=="undefined"?' + t.list + ":[]"); fillBox(k, arr.find(function (x) { return String(x.id) === String(id); })); } catch (e) {}
          return r;
        };
        w.__vd = true; window[t.edit] = w;
      }
    });
    wrapCheck();
  }

  /* ---------------------------------------------------------
     3) LAUNCH PREVIEW
     --------------------------------------------------------- */
  var lp = null, lpUrl = "", lpBusy = false, lpLabel = "Publish";
  function myName() {
    var u = me(); if (!u) return "You";
    try { var p = (typeof dbPeople !== "undefined" ? dbPeople : []).find(function (x) { return x.id === u.id; }); if (p && p.name) return p.name; } catch (e) {}
    var md = u.user_metadata || {};
    return md.name || md.full_name || (u.email ? u.email.split("@")[0] : "You");
  }
  function buildPreview() {
    if (lp) return;
    lp = document.createElement("div");
    lp.id = "efLaunchPreview"; lp.className = "ef-lpv"; lp.setAttribute("role", "dialog"); lp.setAttribute("aria-modal", "true"); lp.setAttribute("aria-label", "Launch preview");
    lp.innerHTML =
      '<div class="ef-lpv-bar"><button type="button" class="ef-lpv-back" data-lpv="edit" aria-label="Back to editing">' + I.back + '</button><b>Preview</b><span class="ef-lpv-pill">Not published yet</span></div>' +
      '<div class="ef-lpv-scroll"><p class="ef-lpv-note">This is how your launch will look in the feed. Nothing is published until you tap Publish.</p><div class="ef-lpv-who"></div><div class="ef-lpv-card"></div></div>' +
      '<div class="ef-lpv-foot"><button type="button" class="btn" data-lpv="edit">Edit</button><button type="button" class="btn primary" data-lpv="publish">Publish</button></div>';
    document.body.appendChild(lp);
    lp.addEventListener("click", function (e) {
      var b = e.target.closest("[data-lpv]"); if (!b) return;
      var a = b.getAttribute("data-lpv");
      if (a === "edit") closePreview(); else if (a === "publish") publish(b);
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && lp.classList.contains("show") && !(pl && pl.classList.contains("show"))) { e.stopImmediatePropagation(); closePreview(); }
    }, true);
    if (typeof window.efRegisterOverlay === "function") { try { window.efRegisterOverlay("launchpreview", lp, closePreview); } catch (e) {} }   /* phone Back returns to editing */
  }
  function openPreview() {
    if (!me()) { say("Please sign in to launch a product"); return; }
    var title = $("launchTitle").value.trim();
    if (!title) { say("Please enter a product name"); return; }
    var lkr = typeof efLinkCheck === "function" ? efLinkCheck("launch") : { ok: true, payload: {} };
    if (!lkr.ok) return;
    var lk = lkr.payload || {}, img = null, file = typeof launchImageFile !== "undefined" ? launchImageFile : null;
    if (file) { try { lpUrl = URL.createObjectURL(file); img = lpUrl; } catch (e) {} }
    else if (typeof editingLaunchId !== "undefined" && editingLaunchId) {
      var ex = (typeof dbLaunches !== "undefined" ? dbLaunches : []).find(function (x) { return String(x.id) === String(editingLaunchId); });
      img = ex && ex.image_url || null;
    }
    var item = {
      id: "", profile_id: me().id, person: myName(), title: title,
      text: $("launchDescription").value.trim(), category: $("launchCategory").value.trim() || "Launch",
      url: typeof normalizeUrl === "function" ? normalizeUrl($("launchUrl").value.trim()) : $("launchUrl").value.trim(),
      image_url: img, created_at: new Date().toISOString(),
      cta_enabled: !!lk.cta_enabled, cta_url: lk.cta_url || "", cta_label: lk.cta_label || "",
      video_url: lk.video_url || "", video_meta: lk.video_meta || null
    };
    buildPreview();
    lp.querySelector(".ef-lpv-who").textContent = "Publishing as " + item.person;
    var holder = lp.querySelector(".ef-lpv-card");
    holder.innerHTML = typeof launchCard === "function" ? launchCard(item) : "";
    /* it is only a preview: no edit/delete buttons, nothing inside the card can be tapped except the video */
    holder.querySelectorAll('[data-action="edit-launch"],[data-action="delete-launch"]').forEach(function (b) { var p = b.closest(".meta"); if (p) p.remove(); });
    lp.classList.add("show");
    lp.querySelector(".ef-lpv-scroll").scrollTop = 0;
    lpLabel = typeof editingLaunchId !== "undefined" && editingLaunchId ? "Save changes" : "Publish";
    var pb = lp.querySelector('[data-lpv="publish"]'); pb.disabled = false; pb.textContent = lpLabel;
    try { pb.focus({ preventScroll: true }); } catch (e) {}
  }
  function closePreview() {
    if (!lp || !lp.classList.contains("show")) return;
    lp.classList.remove("show");
    lp.querySelector(".ef-lpv-card").innerHTML = "";
    if (lpUrl) { try { URL.revokeObjectURL(lpUrl); } catch (e) {} lpUrl = ""; }
  }
  async function publish(btn) {
    if (lpBusy) return; lpBusy = true;
    btn.disabled = true; btn.textContent = "Publishing\u2026";
    try { if (typeof submitLaunch === "function") await submitLaunch(); }
    catch (e) { say("Launch could not be published: " + ((e && e.message) || "network error"), "error"); }
    finally { lpBusy = false; btn.disabled = false; btn.textContent = lpLabel; }
    closePreview();   /* on success the form is already closed; on an error the person lands back in the form with their text intact */
  }
  function addPreviewButton() {
    var m = $("launchModal"); if (!m || m.querySelector(".lpv-open")) return;
    var btn = m.querySelector('[data-action="submit-launch"]'); if (!btn) return;
    var p = document.createElement("button");
    p.type = "button"; p.className = "btn lpv-open"; p.textContent = "Preview";
    p.addEventListener("click", openPreview);
    btn.insertAdjacentElement("afterend", p);
  }

  function init() {
    try { initForms(); addPreviewButton(); } catch (e) { console.warn("video init", e); }
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
  window.addEventListener("load", init);   /* the link boxes of update28 are added on load; run once more so both are in place */

  /* if the feed was drawn before this file loaded (fast cached start), draw it once more so the play badges appear */
  function redrawIfNeeded() {
    try {
      var has = function (a) { return typeof a !== "undefined" && a.some(function (x) { return x && x.video_url; }); };
      if (typeof renderAll === "function" && (has(typeof dbPosts !== "undefined" ? dbPosts : []) || has(typeof dbLaunches !== "undefined" ? dbLaunches : [])) && !document.querySelector(".ef-vplay")) renderAll();
    } catch (e) {}
  }
  window.efVideo = { autoThumb: autoThumb, resolve: resolveLink, parse: parse, asWeb: asWeb, probe: probe, badge: badge, thumbFor: thumbFor, open: open, close: close, fmt: fmt };
  redrawIfNeeded();   /* after efVideo exists, so the cards can use it */
})();
