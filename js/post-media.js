/* Post photos carousel + audio: composer, on-phone audio compression, card markup and playback. */
(function () {
  "use strict";
  var MB = 1048576, BUCKET = "post-audio", MAX_PHOTOS = 10, MAX_SEC = 60;
  var photos = [], urls = [], audio = null, audioUrl = "", audioDur = 0, start = 0, existing = null, dropAudio = false;
  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; }); };
  var web = function (u) { return /^https?:\/\//i.test(String(u || "")); };
  var clock = function (s) { s = Math.max(0, Math.round(s || 0)); return Math.floor(s / 60) + ":" + ("0" + s % 60).slice(-2); };
  var SPEAKER = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5v5h3.5L13 19V5L7.5 9.5z"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg>';
  var PAUSE = '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/></svg>';

  /* ---------- feed cards ---------- */
  function gallery(x) { return (Array.isArray(x.gallery) ? x.gallery : []).filter(web).slice(0, MAX_PHOTOS - 1); }
  /* returns "" for an ordinary one-photo post, so its card stays exactly as before */
  function html(x) {
    var more = gallery(x), sound = web(x.audio_url) ? x.audio_url : "";
    if (!more.length && !sound) return "";
    var all = [x.image_url].concat(more), many = all.length > 1;
    var imgs = all.map(function (u, i) { return '<img src="' + esc(u) + '" alt="Photo ' + (i + 1) + " of " + all.length + '" loading="lazy" decoding="async">'; }).join("");
    var out = '<div class="post-image' + (many ? " ef-car" : "") + (sound ? " ef-has-aud" : "") + '">';
    if (many) {
      out += '<div class="ef-car-frame"><div class="ef-car-track">' + imgs + "</div>" +
        '<span class="ef-car-count">1/' + all.length + "</span>" +
        '<button type="button" class="ef-car-nav prev" data-car="-1" aria-label="Previous photo">&#8249;</button>' +
        '<button type="button" class="ef-car-nav next" data-car="1" aria-label="Next photo">&#8250;</button></div>';
    } else out += imgs;
    if (sound) {
      out += '<button type="button" class="ef-aud" data-aud="' + esc(sound) + '" aria-pressed="false" aria-label="Play audio"><span>' + SPEAKER + "</span></button>";
    }
    if (many) out += '<div class="ef-car-dots" aria-hidden="true">' + all.map(function (u, i) { return "<i" + (i ? "" : ' class="on"') + "></i>"; }).join("") + "</div>";
    return out + "</div>";
  }
  document.addEventListener("scroll", function (e) {
    var t = e.target;
    if (!t || !t.classList || !t.classList.contains("ef-car-track")) return;
    var box = t.closest(".ef-car"), n = Math.round(t.scrollLeft / Math.max(1, t.clientWidth));
    var c = box.querySelector(".ef-car-count"); if (c) c.textContent = (n + 1) + "/" + t.children.length;
    box.querySelectorAll(".ef-car-dots i").forEach(function (d, i) { d.classList.toggle("on", i === n); });
  }, true);

  /* ---------- playback: one sound at a time, and only while its button is on screen ---------- */
  var player = null, playing = "", button = null, watch = null, off = {}, waiting = null;
  function onScreen(b) {
    if (!b || !b.isConnected) return false;
    var r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    if (!r.width || x < 0 || y < 0 || x > innerWidth || y > innerHeight) return false;
    var hit = document.elementFromPoint(x, y), card = b.closest(".post-image");
    return !!hit && (card.contains(hit) || !!hit.closest(".topbar,.ef-liquid-tabbar,.toast,.ef-pv-bar"));
  }
  function paint() {
    document.querySelectorAll(".ef-aud[data-aud]").forEach(function (b) {
      var on = !!playing && b.getAttribute("data-aud") === playing;
      if (on === (b.getAttribute("aria-pressed") === "true")) return;
      b.setAttribute("aria-pressed", on); b.setAttribute("aria-label", on ? "Pause audio" : "Play audio");
      b.querySelector("span").innerHTML = on ? PAUSE : SPEAKER;
    });
  }
  function stop() { clearInterval(watch); if (player) player.pause(); playing = ""; button = null; paint(); }
  /* quiet = started by scrolling to the post (not by a tap): a phone that still blocks sound just waits for the first touch */
  function toggle(b, quiet) {
    var src = b.getAttribute("data-aud");
    if (playing === src) { if (!quiet) off[src] = 1; return stop(); }   /* paused by hand: stays paused until the post leaves the screen */
    if (!quiet) delete off[src];
    stop();
    if (!player) { player = new Audio(); player.loop = true; }
    if (player.getAttribute("src") !== src) player.src = src;
    playing = src; button = b; paint();
    player.play().catch(function () {
      stop();
      if (!quiet) return say("This audio could not be played", "error");
      waiting = b;
      var again = function () {
        ["pointerdown", "touchend", "keydown"].forEach(function (t) { document.removeEventListener(t, again, true); });
        var w = waiting; waiting = null;
        if (w && onScreen(w) && !off[w.getAttribute("data-aud")]) toggle(w, true);
      };
      ["pointerdown", "touchend", "keydown"].forEach(function (t) { document.addEventListener(t, again, true); });
    });
    watch = setInterval(function () {
      if (onScreen(button)) return paint();
      var other = Array.prototype.find.call(document.querySelectorAll(".ef-aud"), function (n) { return n.getAttribute("data-aud") === playing && onScreen(n); });
      if (other) { button = other; paint(); } else stop();   /* the card may have been redrawn */
    }, 300);
  }
  document.addEventListener("visibilitychange", function () { if (document.hidden) stop(); });
  /* a video with sound takes over; the silent previews that play by themselves in the feed do not */
  document.addEventListener("play", function (e) { if (e.target && e.target.tagName === "VIDEO" && !e.target.muted) stop(); }, true);
  function auto(b) { if (!b || off[b.getAttribute("data-aud")] || playing === b.getAttribute("data-aud")) return; toggle(b, true); }
  function release(b) { if (b) delete off[b.getAttribute("data-aud")]; }

  /* ---------- composer ---------- */
  function say(t, k) { try { toast(t, k); } catch (e) {} }
  function freeUrls() { urls.forEach(function (u) { URL.revokeObjectURL(u); }); urls = []; }
  function dropVideo() {
    if (!window.efReels || !window.efReels.pending()) return;
    window.efReels.clear(); $("postPhotoPreview").textContent = "Image";
  }
  function drawPhotos() {
    freeUrls();
    var box = $("postPhotoPreview"), strip = $("efPmThumbs");
    if (!strip) return;
    var old = existing ? [existing.image_url].concat(gallery(existing)).filter(web) : [];
    var list = photos.length ? photos.map(function (f) { var u = URL.createObjectURL(f); urls.push(u); return u; }) : old;
    strip.hidden = !(photos.length || list.length > 1);
    strip.innerHTML = list.map(function (u, i) {
      return '<figure><img src="' + esc(u) + '" alt="Photo ' + (i + 1) + '">' + (photos.length ? '<button type="button" data-pm-remove="' + i + '" aria-label="Remove photo ' + (i + 1) + '">&#215;</button>' : "") + "</figure>";
    }).join("");
    if (box) box.innerHTML = list.length ? '<img src="' + esc(list[0]) + '" alt="Post photo">' : "Image";
  }
  function pickPhotos(e) {
    var input = e.target, added = Array.prototype.slice.call(input.files || []);
    input.value = "";
    if (!added.length) return;
    dropVideo();
    photos = photos.concat(added);
    if (photos.length > MAX_PHOTOS) { photos = photos.slice(0, MAX_PHOTOS); say("A post can have up to " + MAX_PHOTOS + " photos", "warning"); }
    postImageFile = photos[0];
    drawPhotos();
  }
  function drawAudio() {
    var box = $("efPmAudioBox"); if (!box) return;
    if (audio) {
      var long = audioDur > MAX_SEC + 0.5;
      box.innerHTML = '<audio controls preload="metadata" src="' + esc(audioUrl) + '"></audio>' +
        (long ? '<label class="ef-pm-start">Starts at <b>' + clock(start) + '</b><input type="range" id="efPmStart" min="0" max="' + Math.floor(audioDur - MAX_SEC) + '" value="' + start + '"></label><small>Only 60 seconds are used.</small>' : "") +
        '<button type="button" class="text-link" data-pm-noaudio>Remove audio</button>';
    } else if (existing && web(existing.audio_url) && !dropAudio) {
      box.innerHTML = '<audio controls preload="none" src="' + esc(existing.audio_url) + '"></audio><button type="button" class="text-link" data-pm-noaudio>Remove audio</button>';
    } else box.innerHTML = "";
  }
  function freeAudio() { if (audioUrl) URL.revokeObjectURL(audioUrl); audio = null; audioUrl = ""; audioDur = 0; start = 0; var i = $("efPmAudio"); if (i) i.value = ""; }
  function pickAudio(input) {
    var f = input.files && input.files[0]; input.value = "";
    if (!f) return;
    if (!/^audio\//.test(f.type) && !/\.(mp3|m4a|aac|ogg|opus|wav|flac|webm)$/i.test(f.name)) return say("Choose an audio file", "warning");
    if (f.size > 30 * MB) return say("Choose an audio file under 30 MB", "warning");
    dropVideo(); freeAudio();
    audio = f; audioUrl = URL.createObjectURL(f); dropAudio = false;
    var probe = new Audio(); probe.preload = "metadata";
    probe.onloadedmetadata = function () { if (audio === f && isFinite(probe.duration)) { audioDur = probe.duration; drawAudio(); } };
    probe.src = audioUrl;
    drawAudio();
  }
  function reset() {
    photos = []; existing = null; dropAudio = false; freeAudio(); freeUrls();
    var s = $("efPmThumbs"); if (s) { s.innerHTML = ""; s.hidden = true; }
    drawAudio();
  }
  function edit(post) { reset(); existing = post; drawPhotos(); drawAudio(); }

  document.addEventListener("change", function (e) {
    var t = e.target;
    if (t.id === "efPmAudio") pickAudio(t);
    else if (t.id === "reelInput" && t.files && t.files.length) {   /* a video post has its own picture and sound */
      var had = photos.length || audio;
      photos = []; postImageFile = null; freeAudio(); freeUrls(); drawAudio();
      var s = $("efPmThumbs"); if (s) { s.innerHTML = ""; s.hidden = true; }
      if (had) say("Photos and audio were removed. A video is posted on its own.", "warning");
    }
  });
  document.addEventListener("input", function (e) {
    if (e.target.id !== "efPmStart") return;
    start = +e.target.value;
    e.target.parentNode.querySelector("b").textContent = clock(start);
    var p = document.querySelector("#efPmAudioBox audio"); if (p) p.currentTime = start;
  });
  document.addEventListener("click", function (e) {
    var t = e.target; if (!t || !t.closest) return;
    var b = t.closest(".ef-aud");
    if (b) { e.preventDefault(); e.stopPropagation(); toggle(b, false); return; }
    b = t.closest("[data-car]");
    if (b) { var tr = b.parentNode.querySelector(".ef-car-track"); tr.scrollBy({ left: +b.getAttribute("data-car") * tr.clientWidth, behavior: "smooth" }); e.stopPropagation(); return; }
    b = t.closest("[data-pm-remove]");
    if (b) { photos.splice(+b.getAttribute("data-pm-remove"), 1); postImageFile = photos[0] || null; drawPhotos(); return; }
    if (t.closest("[data-pm-noaudio]")) { if (audio) freeAudio(); else dropAudio = true; drawAudio(); }
  }, true);

  /* ---------- audio compression (runs on the phone) ---------- */
  function mimeOf(f) {
    var t = (f.type || "").toLowerCase(), n = (f.name || "").toLowerCase();
    if (/mpeg|mp3/.test(t) || /\.mp3$/.test(n)) return "audio/mpeg";
    if (/mp4|m4a/.test(t) || /\.m4a$/.test(n)) return "audio/mp4";
    if (/ogg|opus/.test(t) || /\.(ogg|opus)$/.test(n)) return "audio/ogg";
    if (/webm/.test(t) || /\.webm$/.test(n)) return "audio/webm";
    if (/aac/.test(t) || /\.aac$/.test(n)) return "audio/aac";
    return "";
  }
  async function compress(file, from, ac, progress) {
    var buf;
    try { buf = await ac.decodeAudioData(await file.arrayBuffer()); }
    catch (e) { throw new Error("This phone can't read that audio file. Try an MP3."); }
    from = Math.max(0, Math.min(from || 0, buf.duration - 1));
    var dur = Math.min(MAX_SEC, buf.duration - from), type = mimeOf(file);
    var whole = from < 0.05 && buf.duration <= MAX_SEC + 0.5;
    /* already small and short: upload the original, so nothing at all is lost */
    if (whole && type && file.size <= 1.5 * MB && file.size * 8 / buf.duration <= 140000) return { blob: file, type: type, dur: dur };
    var mime = ["audio/mp4;codecs=mp4a.40.2", "audio/webm;codecs=opus", "audio/webm"].find(function (m) { return window.MediaRecorder && MediaRecorder.isTypeSupported(m); });
    if (!mime) throw new Error("This browser can't compress audio. Use Chrome.");
    await ac.resume();
    if (ac.state !== "running") throw new Error("Audio could not start. Tap Post again.");
    var dest = ac.createMediaStreamDestination(), src = ac.createBufferSource(), parts = [], tick, limit;
    src.buffer = buf; src.connect(dest);
    var rec = new MediaRecorder(dest.stream, { mimeType: mime, audioBitsPerSecond: 128000 });
    rec.ondataavailable = function (e) { if (e.data.size) parts.push(e.data); };
    try {
      await new Promise(function (ok, no) {
        rec.onstop = ok; rec.onerror = function () { no(new Error("Audio compression failed.")); };
        src.onended = function () { setTimeout(function () { if (rec.state !== "inactive") rec.stop(); }, 150); };
        limit = setTimeout(function () { no(new Error("Audio compression got stuck. Keep the app open and try again.")); }, (dur + 30) * 1000);
        rec.start(1000);
        var t0 = ac.currentTime;
        src.start(0, from, dur);
        tick = setInterval(function () { progress(Math.min(99, Math.round((ac.currentTime - t0) / dur * 100))); }, 200);
      });
    } finally { clearInterval(tick); clearTimeout(limit); try { src.stop(); } catch (e) {} }
    var out = new Blob(parts, { type: mime.split(";")[0] });
    if (!out.size) throw new Error("Audio compression failed.");
    if (whole && type && out.size >= file.size && file.size <= 3 * MB) return { blob: file, type: type, dur: dur };
    return { blob: out, type: out.type, dur: dur };
  }

  /* ---------- publishing ---------- */
  /* called inside the Post tap: takes a copy of what was chosen, so closing the form can't change it half way */
  function begin(lk) {
    if ((photos.length > 1 || audio) && lk && lk.video_url) { say("Remove the video link to post several photos or audio", "warning"); return null; }
    var job = { more: photos.slice(1), replaced: photos.length > 0, audio: audio, start: start, drop: dropAudio, made: [], ac: null };
    if (audio) { job.ac = new (window.AudioContext || window.webkitAudioContext)(); job.ac.resume(); }
    return job;
  }
  async function upload(job, userId, editing, label) {
    var out = {};
    if (job.replaced && (job.more.length || editing)) {
      var list = [];
      for (var i = 0; i < job.more.length; i++) {
        label("Uploading photo " + (i + 2) + " of " + (job.more.length + 1) + "...");
        var u = await uploadPostImage(userId, job.more[i]);
        if (!u) throw new Error("Photo " + (i + 2) + " did not upload.");
        list.push(u); job.made.push(["avatars", u.split("/avatars/")[1]]);
      }
      out.gallery = list.length ? list : null;
    }
    if (job.audio) {
      label("Compressing audio...");
      var r = await compress(job.audio, job.start, job.ac, function (p) { label("Compressing audio " + p + "%"); });
      if (r.blob.size > 3 * MB) throw new Error("The audio is still too large.");
      var ext = { "audio/mpeg": "mp3", "audio/mp4": "m4a", "audio/ogg": "ogg", "audio/aac": "aac" }[r.type] || "webm";
      var path = userId + "/" + Date.now() + "." + ext;
      label("Uploading audio...");
      var up = await efSupabase.storage.from(BUCKET).upload(path, r.blob, { contentType: r.type, cacheControl: "31536000" });
      if (up.error) throw new Error("Audio upload failed: " + up.error.message);
      job.made.push([BUCKET, path]);
      out.audio_url = efSupabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
      out.audio_meta = { dur: Math.round(r.dur) };
    } else if (job.drop) { out.audio_url = null; out.audio_meta = null; }
    return out;
  }
  function end(job, failed) {
    if (!job) return;
    if (failed) job.made.forEach(function (m) { if (m[1]) efSupabase.storage.from(m[0]).remove([m[1]]); });
    job.made = [];
    if (job.ac) { job.ac.close(); job.ac = null; }
  }

  window.efPostMedia = { html: html, pickPhotos: pickPhotos, edit: edit, reset: reset, begin: begin, upload: upload, end: end, compress: compress, stop: stop, auto: auto, release: release };
})();
