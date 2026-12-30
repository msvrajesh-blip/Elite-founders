/* Video posts: on-phone compression + full-screen Reels (the reels screen covers the tab bar). */
(function () {
  "use strict";
  var MB = 1048576, BUCKET = "reel-videos", picked = null, busy = false, root = null, auto = true, muted = false, io = null, all = [];
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; }); };

  /* ---------- compressor ---------- */
  function wait(el, ev) {
    return new Promise(function (ok, no) {
      var t = setTimeout(function () { no(new Error("This video could not be read.")); }, 20000);
      el.addEventListener(ev, function () { clearTimeout(t); ok(); }, { once: true });
      el.addEventListener("error", function () { clearTimeout(t); no(new Error("This phone can't read that video format. Try an MP4.")); }, { once: true });
    });
  }
  function frame(v, c) {
    c.getContext("2d").drawImage(v, 0, 0, c.width, c.height);
  }
  function jpeg(c) { return new Promise(function (ok) { c.toBlob(ok, "image/jpeg", 0.82); }); }

  async function compress(file, ac, progress) {
    var v = document.createElement("video"), url = URL.createObjectURL(file), timer, onHide;
    v.playsInline = true; v.preload = "auto"; v.style.cssText = "position:fixed;left:0;bottom:0;width:2px;height:2px;opacity:.01;z-index:9999;pointer-events:none";
    document.body.appendChild(v);
    try {
      var ready = wait(v, "loadeddata"); v.src = url; await ready;
      var dur = v.duration, w = v.videoWidth, h = v.videoHeight;
      if (!w || !isFinite(dur)) throw new Error("This video could not be read. Try an MP4.");
      if (dur > 61) throw new Error("Videos can be up to 60 seconds.");
      var target = file.size < 10 * MB ? 2 * MB : 5 * MB;
      var aBps = target > 2 * MB ? 96000 : 64000;
      var vBps = Math.max(150000, Math.min(2500000, target * 8 * 0.95 / dur - aBps, file.size * 8 / dur));
      var long = vBps < 300000 ? 854 : 960, k = Math.min(1, long / Math.max(w, h));
      var c = document.createElement("canvas");
      c.width = Math.round(w * k / 2) * 2; c.height = Math.round(h * k / 2) * 2;
      var playable = /^video\/(mp4|webm)$/.test(file.type);
      if (file.size <= 2 * MB && playable) {
        var seeked = wait(v, "seeked"); v.currentTime = Math.min(0.5, dur / 2); await seeked; frame(v, c);
        return { blob: file, type: file.type, dur: dur, w: w, h: h, cover: await jpeg(c) };
      }
      var mime = ["video/mp4;codecs=avc1.42E01F,mp4a.40.2", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"]
        .find(function (m) { return window.MediaRecorder && MediaRecorder.isTypeSupported(m); });
      if (!mime || !c.captureStream) throw new Error("This browser can't compress video. Use Chrome.");
      await ac.resume();
      var manual = !!(v.requestVideoFrameCallback && window.CanvasCaptureMediaStreamTrack && CanvasCaptureMediaStreamTrack.prototype.requestFrame);
      var stream = c.captureStream(manual ? 0 : 30), track = stream.getVideoTracks()[0], frames = 0, gaps = 0, drawn = -1, dest = ac.createMediaStreamDestination();
      ac.createMediaElementSource(v).connect(dest);
      dest.stream.getAudioTracks().forEach(function (t) { stream.addTrack(t); });
      var rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: Math.round(vBps), audioBitsPerSecond: aBps });
      var parts = [], cover = null;
      rec.ondataavailable = function (e) { if (e.data.size) parts.push(e.data); };
      frame(v, c);
      await new Promise(function (ok, no) {
        var last = Date.now(), at = -1;
        onHide = function () { if (document.hidden) no(new Error("Compression stopped. Keep the app open until it finishes.")); };
        document.addEventListener("visibilitychange", onHide);
        rec.onstop = ok; rec.onerror = function () { no(new Error("Compression failed.")); };
        v.onended = function () { rec.stop(); };
        var onFrame = function (now, m) {
          var t = m ? m.mediaTime : v.currentTime;
          if (drawn < 0 || t - drawn >= 0.031) {          /* at most about 30 frames a second */
            if (drawn >= 0 && t - drawn > 0.06) gaps++;
            drawn = t; frames++; frame(v, c); if (manual) track.requestFrame();
          }
          if (!v.ended) next();
        };
        var next = function () { if (manual) v.requestVideoFrameCallback(onFrame); else requestAnimationFrame(onFrame); };
        next();
        timer = setInterval(function () {
          if (v.currentTime !== at) { at = v.currentTime; last = Date.now(); } else if (Date.now() - last > 15000) no(new Error("Compression got stuck. Try again."));
          if (!cover && at >= Math.min(0.5, dur / 2)) cover = jpeg(c);
          progress(Math.min(99, Math.round(at / dur * 100)));
        }, 100);
        rec.start(1000);
        v.play().catch(no);
      });
      var out = new Blob(parts, { type: mime.split(";")[0] });
      if (!out.size) throw new Error("Compression failed.");
      /* a phone that could not keep up makes a jerky copy: then the smooth original is uploaded instead */
      var keep = playable && file.size <= 8 * MB && (out.size >= file.size || gaps > frames * 0.08);
      return { blob: keep ? file : out, type: keep ? file.type : out.type, dur: dur, w: keep ? w : c.width, h: keep ? h : c.height, cover: await (cover || jpeg(c)) };
    } finally {
      clearInterval(timer); if (onHide) document.removeEventListener("visibilitychange", onHide);
      v.pause(); v.remove(); URL.revokeObjectURL(url);
    }
  }

  /* ---------- publish ---------- */
  function clear() { picked = null; var i = $("reelInput"); if (i) i.value = ""; }
  async function publish(caption, lk) {
    if (busy) return;
    busy = true;
    var file = picked, ac = new (window.AudioContext || window.webkitAudioContext)();
    var btn = document.querySelector('#postModal [data-action="submit-post"]');
    var say = function (t) { if (btn) btn.textContent = t; };
    if (btn) btn.disabled = true;
    say("Compressing...");
    var path = null;
    try {
      var r = await compress(file, ac, function (p) { say("Compressing " + p + "%"); });
      if (r.blob.size > 8 * MB) throw new Error("The video is still too large. Trim it and try again.");
      say("Uploading " + (r.blob.size / MB).toFixed(1) + " MB...");
      var p = currentUser.id + "/" + Date.now() + (r.type === "video/webm" ? ".webm" : ".mp4");
      var up = await efSupabase.storage.from(BUCKET).upload(p, r.blob, { contentType: r.type, cacheControl: "31536000" });
      if (up.error) throw up.error;
      path = p;
      var image = await uploadPostImage(currentUser.id, new File([r.cover], "cover.jpg", { type: "image/jpeg" }));
      var row = Object.assign({ profile_id: currentUser.id, caption: caption, image_url: image }, lk, {
        video_url: efSupabase.storage.from(BUCKET).getPublicUrl(p).data.publicUrl,
        video_meta: { dur: Math.round(r.dur), w: r.w, h: r.h }
      });
      var ins = await efSupabase.from("posts").insert(row);
      if (ins.error) throw ins.error;
      path = null;
      if (window.efTrackFirstEvent) window.efTrackFirstEvent("first_post", currentUser.id);
      resetPostForm(); closeModal("postModal"); toast("Video posted", "success");
      await loadCommunityData();
    } catch (e) {
      if (path) efSupabase.storage.from(BUCKET).remove([path]);
      toast("Video not posted: " + ((e && e.message) || "network error"), "error");
    } finally {
      busy = false; ac.close();
      if (btn) { btn.disabled = false; btn.textContent = "Post"; }
    }
  }

  /* ---------- reels screen ---------- */
  function saved() { try { return JSON.parse(localStorage.getItem("ef_saved_reels") || "[]"); } catch (e) { return []; } }
  function direct(u) { return !!(u && window.efVideo && window.efVideo.parse(u).kind === "direct"); }
  var clock = function (s) { s = Math.floor(s || 0); return ("0" + Math.floor(s / 60)).slice(-2) + ":" + ("0" + s % 60).slice(-2); };

  function item(x) {
    var p = x.profiles || {}, id = esc(x.id), mine = currentUser && currentUser.id === x.profile_id;
    var cap = x.caption || "";
    return '<section class="ef-reel" data-id="' + id + '" data-dur="' + (+(x.video_meta && x.video_meta.dur) || 0) + '">' +
      '<video playsinline preload="none" poster="' + esc(x.image_url) + '" data-src="' + esc(x.video_url) + '"></video>' +
      '<span class="ef-reel-paused">▶</span>' +
      '<div class="ef-reel-side card">' + engagementBlock("post", x.id, x.likes, x.liked) +
      '<button type="button" data-reel="save">' + (saved().indexOf(String(x.id)) > -1 ? "★<small>Saved</small>" : "☆<small>Save</small>") + "</button></div>" +
      '<div class="ef-reel-info"><div class="ef-reel-who"><button type="button" data-action="view-profile" data-profile-id="' + esc(x.profile_id) + '">' +
      (p.avatar_url ? '<img src="' + esc(p.avatar_url) + '" alt="">' : "") + "<b>" + esc(p.name || "Member") + "</b></button>" +
      (mine ? "" : '<button type="button" class="ef-reel-follow" data-action="toggle-follow" data-profile-id="' + esc(x.profile_id) + '">Follow</button>') + "</div>" +
      '<p data-reel="more">' + esc(cap) + "</p>" +
      '<div class="ef-reel-seek"><span>00:00</span><input type="range" min="0" max="1000" value="0" aria-label="Seek"><button type="button" data-reel="full" aria-label="Full screen">⛶</button></div>' +
      '<div class="ef-reel-opts"><button type="button" data-reel="mute">♫ Original audio</button><button type="button" data-reel="auto">Auto Next: ' + (auto ? "On" : "Off") + "</button></div></div></section>";
  }
  function length(s) { var v = s.querySelector("video"); return isFinite(v.duration) && v.duration ? v.duration : +s.dataset.dur || 0; }
  function play(s) {
    root.querySelectorAll(".ef-reel").forEach(function (o) { if (o !== s) o.querySelector("video").pause(); });
    var list = Array.prototype.slice.call(root.querySelectorAll(".ef-reel")), n = list.indexOf(s);
    list.slice(n, n + 2).forEach(function (o) { var m = o.querySelector("video"); if (!m.src) { m.src = m.dataset.src; m.preload = "auto"; } });
    var v = s.querySelector("video");
    v.muted = muted; v.loop = !auto;
    v.play().catch(function () { v.muted = true; v.play().catch(function () {}); });
  }
  function render(list, first) {
    var feed = root.querySelector(".ef-reels-feed");
    if (io) io.disconnect();
    feed.innerHTML = list.length ? list.map(item).join("") : '<p class="ef-reels-empty">No videos here yet.</p>';
    io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting && root) play(e.target); }); }, { root: feed, threshold: 0.6 });
    feed.querySelectorAll(".ef-reel").forEach(function (s) {
      var v = s.querySelector("video"), bar = s.querySelector("input"), label = s.querySelector(".ef-reel-seek span");
      v.ontimeupdate = function () { var d = length(s); if (d) bar.value = v.currentTime / d * 1000; label.textContent = clock(v.currentTime) + " / " + clock(d); };
      v.onplay = function () { s.classList.remove("is-paused"); };
      v.onpause = function () { s.classList.add("is-paused"); };
      v.onended = function () { if (auto && s.nextElementSibling) s.nextElementSibling.scrollIntoView({ behavior: "smooth" }); else v.play(); };
      bar.oninput = function () { v.currentTime = bar.value / 1000 * length(s); };
      io.observe(s);
    });
    var at = first && feed.querySelector('.ef-reel[data-id="' + first + '"]');
    feed.scrollTop = at ? at.offsetTop : 0;
  }
  async function load(first) {
    var q = function () { return efSupabase.from("posts").select("*, profiles!posts_profile_id_fkey(name,avatar_url)").not("video_url", "is", null); };
    var res = await q().order("created_at", { ascending: false }).limit(60);
    if (res.error) { toast("Could not load videos", "error"); return; }
    var rows = res.data;
    if (first && !rows.some(function (x) { return String(x.id) === first; })) rows = ((await q().eq("id", first)).data || []).concat(rows);
    rows = rows.filter(function (x) { return direct(x.video_url); });
    var likes = rows.length ? (await efSupabase.from("likes").select("post_id,profile_id").eq("post_type", "post").in("post_id", rows.map(function (x) { return x.id; }))).data || [] : [];
    rows.forEach(function (x) {
      var mine = likes.filter(function (l) { return String(l.post_id) === String(x.id); });
      x.likes = mine.length;
      x.liked = !!currentUser && mine.some(function (l) { return l.profile_id === currentUser.id; });
    });
    all = rows;
    if (root) render(rows, first);
  }
  function hide() { if (!root) return; if (io) io.disconnect(); root.remove(); root = null; document.documentElement.classList.remove("ef-reels-open"); }
  function open(first) {
    hide();
    root = document.createElement("div"); root.id = "efReels";
    root.innerHTML = '<header><button type="button" data-reel="close" aria-label="Back">‹</button><img src="/logo.png" alt="The EliteFounders">' +
      '<nav><button type="button" data-reel="explore">Explore</button><button type="button" data-reel="all" class="on">Reels</button><button type="button" data-reel="following">Following</button></nav>' +
      '<button type="button" data-reel="search" aria-label="Search">⌕</button><button type="button" data-reel="bell" aria-label="Notifications">🔔</button></header><div class="ef-reels-feed"></div>';
    document.body.appendChild(root);
    document.documentElement.classList.add("ef-reels-open");
    history.pushState({ efReels: 1 }, "");
    load(first ? String(first) : "");
  }
  async function act(name, el) {
    var s = el.closest(".ef-reel"), x;
    if (name === "close") history.back();
    else if (name === "explore" || name === "search") { hide(); var go = document.querySelector('[data-bottom-tab="' + name + '"]'); if (go) go.click(); }
    else if (name === "bell") { var b = $("notifBtn"); if (b) b.click(); }
    else if (name === "all" || name === "following") {
      var list = all;
      if (name === "following") {
        if (!currentUser) { toast("Please sign in to see who you follow"); openLogin(); return; }
        var f = (await efSupabase.from("follows").select("following_id").eq("follower_id", currentUser.id)).data || [];
        var ids = f.map(function (r) { return r.following_id; });
        list = all.filter(function (p) { return ids.indexOf(p.profile_id) > -1; });
      }
      if (!root) return;
      root.querySelectorAll("nav button").forEach(function (n) { n.classList.toggle("on", n === el); });
      render(list);
    }
    else if (name === "mute") { muted = !muted; s.querySelector("video").muted = muted; el.textContent = muted ? "🔇 Muted" : "♫ Original audio"; }
    else if (name === "auto") {
      auto = !auto;
      root.querySelectorAll('[data-reel="auto"]').forEach(function (n) { n.textContent = "Auto Next: " + (auto ? "On" : "Off"); });
      root.querySelectorAll("video").forEach(function (v) { v.loop = !auto; });
    }
    else if (name === "save") {
      var keep = saved(), i = keep.indexOf(s.dataset.id);
      if (i > -1) keep.splice(i, 1); else keep.push(s.dataset.id);
      try { localStorage.setItem("ef_saved_reels", JSON.stringify(keep)); } catch (e) {}
      el.innerHTML = i > -1 ? "☆<small>Save</small>" : "★<small>Saved</small>";
    }
    else if (name === "more") el.classList.toggle("open");
    else if (name === "full") { x = s.querySelector("video"); if (x.requestFullscreen) x.requestFullscreen(); }
  }

  document.addEventListener("change", function (e) {
    if (e.target.id !== "reelInput") return;
    var f = e.target.files[0];
    if (!f) return;
    if (f.size > 100 * MB) { clear(); toast("Choose a video under 100 MB", "warning"); return; }
    picked = f;
    $("postPhotoPreview").textContent = (f.size / MB).toFixed(1) + " MB video";
  });
  document.addEventListener("click", function (e) {
    var t = e.target;
    if (t.closest("#efLiquidTabbar")) { hide(); return; }   /* also covers tabs clicked by code (Explore / Search in the header) */
    if (root && root.contains(t)) {
      var b = t.closest("[data-reel]");
      if (b) act(b.dataset.reel, b);
      else if (t.closest('[data-action="view-profile"]')) hide();
      else if (t.tagName === "VIDEO") {
        var open_ = root.querySelector('.comments-section[style*="grid"]');
        if (open_) open_.style.display = "none"; else if (t.paused) t.play(); else t.pause();
      }
      return;
    }
    var play_ = t.closest(".ef-vplay"), card = play_ && play_.closest('[data-content-key^="post:"]');
    if (card && direct(play_.dataset.vsrc)) {
      e.preventDefault(); e.stopImmediatePropagation();
      open(card.dataset.contentKey.slice(5));
    }
  }, true);
  window.addEventListener("popstate", function (e) { if (root) { e.stopImmediatePropagation(); hide(); } }, true);
  /* ---------- our own links open inside the app (no browser tab, no restart) ---------- */
  function bare(h) { return h.replace(/^www\./, ""); }
  function appLink(raw) {
    var u; try { u = new URL(raw, location.href); } catch (e) { return null; }
    if (bare(u.hostname) !== bare(location.hostname) && bare(u.hostname) !== "elitefounders.online") return null;
    return /^#(share~\w+~[\w-]+|open~[\w~-]+)$/.test(u.hash) ? u.hash : null;
  }
  function follow(hash) {
    var p = hash.slice(1).split("~");
    if (p[0] === "open") { if (window.efPushOpenLink) window.efPushOpenLink(hash); return; }
    hide();
    if (typeof closeChat === "function" && $("chatModal") && $("chatModal").classList.contains("show")) closeChat();
    var net = document.querySelector(".nw-chat.show,.nw-page.show");
    if (net) { net.classList.remove("show"); document.documentElement.classList.remove("nw-lock"); }
    setTimeout(function () { if (window.efOpenShared) window.efOpenShared(p[1], p[2]); }, 250);
  }
  window.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("a[href]"), hash = a && appLink(a.href);
    if (!hash) return;
    e.preventDefault(); e.stopImmediatePropagation();
    follow(hash);
  }, true);
  /* a link tapped outside while the app is already running is handed to the open app */
  if ("launchQueue" in window) {
    var firstLaunch = true;
    window.launchQueue.setConsumer(function (p) {
      var url = p && p.targetURL, boot = firstLaunch; firstLaunch = false;
      if (!url || (boot && url === window.__efStartUrl)) return;
      var hash = appLink(url);
      if (hash) { follow(hash); return; }
      var u = new URL(url), page = document.getElementById(u.hash.slice(1));
      if (u.search || u.pathname !== "/" || /access_token=|type=|error_description=/.test(u.hash)) {   /* sign-in / reset links must really load */
        try { history.replaceState(null, "", url); location.reload(); } catch (e) { location.href = url; }
      } else if (page && page.classList.contains("page")) showPage(page.id);
    });
  }
  window.efReels = { close: hide, playable: direct, pending: function () { return !!picked; }, publish: publish, clear: clear, open: open, compress: compress };
})();

/* Shared reels open in the Reels feed; shared links in chats open inside the app. */
(function(){
  function closeOver(){
    try{ if(typeof closeChat==="function") closeChat(); }catch(e){}
    var n=document.querySelector(".nw-chat.show,.nw-page.show"); if(n){ n.classList.remove("show"); document.documentElement.classList.remove("nw-lock"); }
    var m=document.getElementById("notificationsModal"); if(m) m.classList.remove("show");
  }
  window.addEventListener("load",function(){
    var prev=window.efOpenShared;
    window.efOpenShared=async function(type,id){
      if(type==="post"){
        try{
          var r=await efSupabase.from("posts").select("video_url").eq("id",id).maybeSingle();
          if(r.data&&r.data.video_url&&window.efReels.playable(r.data.video_url)){ closeOver(); window.efReels.open(String(id)); return; }
        }catch(e){}
      }
      return prev&&prev.apply(this,arguments);
    };
  });
  document.addEventListener("click",function(e){
    var b=e.target.closest&&e.target.closest(".msg-bubble,.nm-bubble"); if(!b||e.target.closest("button")) return;
    var a=e.target.closest("a");
    var m=/(?:#share~|api\/share\?t=)(\w+)(?:~|&id=)([\w-]+)/.exec(a?a.getAttribute("href")||"":b.textContent||"");
    if(!m||!window.efOpenShared) return;
    e.preventDefault(); e.stopImmediatePropagation(); closeOver(); window.efOpenShared(m[1],m[2]);
  },true);
})();
