/* =========================================================
   UPDATE 30 - AUDIO CALLS (direct chat + networks)
   - The voice goes straight from phone to phone (WebRTC). It never touches the database and is never recorded.
   - Setting a call up (who is calling, the "offer / answer") travels over a temporary Realtime channel named after the call.
     It is not written anywhere and disappears when the call ends.
   - Only the facts about the call are saved (table "calls" / "call_participants"): who started it, who was in it,
     when it started, was answered and ended, and how it ended.
   ========================================================= */
(function () {
  "use strict";
  if (window.efCalls) return;

  var RING_OUT_MS = 45000;       /* the caller gives up after 45 s */
  var RING_IN_MS = 50000;        /* an incoming ring disappears after 50 s */
  var PING_MS = 25000;           /* keep-alive so a dead phone is noticed */
  var CONNECT_MS = 25000;        /* a direct call that cannot connect in 25 s is ended with a clear message */
  var FALLBACK_ICE = [{ urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] }];

  var S = null;                  /* the call this phone is in right now */
  var INC = null;                /* the ring that is showing */
  var dismissed = {};            /* calls the person already dismissed / answered / that ended */
  var PROF = {};                 /* people cache: id -> { name, avatar_url } */
  var iceCache = null;
  var watch = { uid: null, chan: null, n: 0 };

  function $(id) { return document.getElementById(id); }
  function db() { try { return (typeof efSupabase !== "undefined" && efSupabase) || null; } catch (e) { return null; } }
  function me() { try { return (typeof currentUser !== "undefined" && currentUser && currentUser.id) || null; } catch (e) { return null; } }
  function say(m) { try { toast(m); } catch (e) {} }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function rid() { var a = new Uint8Array(8); try { crypto.getRandomValues(a); } catch (e) { for (var i = 0; i < 8; i++) a[i] = Math.floor(Math.random() * 256); } return Array.prototype.map.call(a, function (b) { return ("0" + b.toString(16)).slice(-2); }).join(""); }
  function fmt(sec) { sec = Math.max(0, Math.floor(sec)); var m = Math.floor(sec / 60), s = sec % 60; return m + ":" + (s < 10 ? "0" : "") + s; }
  function isId(s) { return typeof s === "string" && /^[0-9a-f-]{36}$/i.test(s); }
  function supported() { return !!(window.RTCPeerConnection && navigator.mediaDevices && navigator.mediaDevices.getUserMedia); }

  var IC = {
    phone: '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/></svg>',
    end: '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.7 13.3a16 16 0 0 1-2.6-3.4l1.3-1.3a2 2 0 0 0 .5-2.1c-.3-.9-.6-1.8-.7-2.8A2 2 0 0 0 7.2 2h-3a2 2 0 0 0-2 2.2c.3 3 1.4 5.9 3.1 8.6M14 17.3a19.5 19.5 0 0 0 6.2 2.5 2 2 0 0 0 2-2v-3a2 2 0 0 0-1.7-2c-1-.1-1.9-.4-2.8-.7a2 2 0 0 0-2.1.5l-1.3 1.3"/><path d="m2 2 20 20"/></svg>',
    answer: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/></svg>',
    mic: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>',
    micoff: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m2 2 20 20M9 9v2a3 3 0 0 0 5.1 2.1M15 9.3V6a3 3 0 0 0-5.7-1.3M5 11a7 7 0 0 0 11.5 5.3M19 11a7 7 0 0 1-.6 2.8M12 18v3"/></svg>',
    down: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>',
    x: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>'
  };

  /* ------------------------------------------------------------------ people */
  function loadProfiles(ids, then) {
    var need = (ids || []).filter(function (id) { return isId(id) && !PROF[id]; });
    if (!need.length || !db()) { if (then) then(); return; }
    db().from("profiles").select("id,name,avatar_url").in("id", need).then(function (r) {
      (r && r.data || []).forEach(function (p) { PROF[p.id] = { name: p.name || "Member", avatar_url: p.avatar_url || "" }; });
      need.forEach(function (id) { if (!PROF[id]) PROF[id] = { name: "Member", avatar_url: "" }; });
      if (then) then();
    }, function () { if (then) then(); });
  }
  function nameOf(id) { return (PROF[id] && PROF[id].name) || "Member"; }
  function avaHtml(id, name) {
    var p = PROF[id], n = name || (p && p.name) || "?";
    if (p && p.avatar_url) return '<img src="' + esc(p.avatar_url) + '" alt="" decoding="async">';
    return "<span>" + esc(String(n).trim().slice(0, 1).toUpperCase() || "?") + "</span>";
  }

  /* ------------------------------------------------------------------ rings (made with the browser's own sound engine, no sound files) */
  var Tone = { ctx: null, timer: null, mode: "" };
  function actx() {
    try {
      if (!Tone.ctx) { var C = window.AudioContext || window.webkitAudioContext; if (!C) return null; Tone.ctx = new C(); }
      if (Tone.ctx.state === "suspended") Tone.ctx.resume().catch(function () {});
      return Tone.ctx;
    } catch (e) { return null; }
  }
  function beep(freqs, start, dur, vol) {
    var c = actx(); if (!c) return;
    try {
      var t = c.currentTime + start, g = c.createGain();
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.03);
      g.gain.setValueAtTime(vol, t + Math.max(0.04, dur - 0.06)); g.gain.linearRampToValueAtTime(0.0001, t + dur);
      g.connect(c.destination);
      freqs.forEach(function (f) { var o = c.createOscillator(); o.type = "sine"; o.frequency.value = f; o.connect(g); o.start(t); o.stop(t + dur + 0.03); });
    } catch (e) {}
  }
  function tone(mode) {
    stopTone();
    Tone.mode = mode;
    var step = function () {
      if (mode === "in") { beep([440, 480], 0, 0.45, 0.16); beep([440, 480], 0.6, 0.45, 0.16); try { navigator.vibrate && navigator.vibrate([400, 200, 400]); } catch (e) {} }
      else { beep([425], 0, 1.0, 0.07); }
    };
    step();
    Tone.timer = setInterval(step, mode === "in" ? 2600 : 3200);
  }
  function stopTone() {
    clearInterval(Tone.timer); Tone.timer = null; Tone.mode = "";
    try { navigator.vibrate && navigator.vibrate(0); } catch (e) {}
  }
  function endBeep() { beep([480], 0, 0.18, 0.08); beep([380], 0.22, 0.28, 0.08); }

  /* ------------------------------------------------------------------ servers + microphone */
  function token() {
    return db().auth.getSession().then(function (r) { return (r && r.data && r.data.session && r.data.session.access_token) || ""; }, function () { return ""; });
  }
  function iceServers() {
    if (iceCache && Date.now() - iceCache.at < 10 * 60 * 1000) return Promise.resolve(iceCache.list);
    return token().then(function (tok) {
      if (!tok) return FALLBACK_ICE;
      var ctrl = typeof AbortController === "function" ? new AbortController() : null, timer = ctrl ? setTimeout(function () { ctrl.abort(); }, 4500) : null;
      return fetch("/api/ice", { headers: { Authorization: "Bearer " + tok }, signal: ctrl ? ctrl.signal : undefined, cache: "no-store" })
        .then(function (r) { if (timer) clearTimeout(timer); return r.ok ? r.json() : null; })
        .then(function (j) { return j && Array.isArray(j.iceServers) && j.iceServers.length ? j.iceServers : FALLBACK_ICE; })
        .catch(function () { if (timer) clearTimeout(timer); return FALLBACK_ICE; });
    }).then(function (list) { iceCache = { at: Date.now(), list: list }; return list; });
  }
  function getMic() {
    if (!window.isSecureContext && location.hostname !== "localhost") { say("Calls need a secure (https) connection."); return Promise.resolve(null); }
    return navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false }).catch(function (e) {
      var n = e && e.name;
      if (n === "NotAllowedError" || n === "SecurityError" || n === "PermissionDeniedError") say("Microphone is blocked. Allow the microphone for this app in your phone or browser settings, then try again.");
      else if (n === "NotFoundError" || n === "DevicesNotFoundError") say("No microphone was found on this device.");
      else if (n === "NotReadableError") say("The microphone is being used by another app.");
      else say("Could not open the microphone.");
      return null;
    });
  }
  function stopTracks(stream) { try { stream && stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {} }
  function ringPush(id) {
    db().auth.getSession().then(function (r) {
      var t = r.data && r.data.session && r.data.session.access_token;
      if (t) return fetch("/api/push-message", { method: "POST", keepalive: true, headers: { "Content-Type": "application/json", Authorization: "Bearer " + t }, body: JSON.stringify({ kind: "call", call_id: id }) });
    }).catch(function () {});
  }
  function rpc(name, args) { return db().rpc(name, args || {}).then(function (r) { if (r.error) throw r.error; return r.data; }); }
  function reason(e) {
    var m = String((e && (e.message || e.details || e.hint)) || e || "");
    if (/busy/.test(m)) return "They are on another call right now.";
    if (/incoming_call/.test(m)) return "They are already calling you. Answer their call.";
    if (/already_in_call/.test(m)) return "You are already in a call.";
    if (/no_conversation/.test(m)) return "Open a chat with this person first.";
    if (/not_member/.test(m)) return "Join this network to take part in its calls.";
    if (/call_ended/.test(m)) return "This call has already ended.";
    if (/not_signed_in/.test(m)) return "Please sign in to call.";
    if (/Could not find the function|schema cache|does not exist/i.test(m)) return "Calls need a one-time database setup (supabase/update30.sql).";
    return "Could not start the call. Please try again.";
  }
  function guardStart() {
    if (!db() || !me()) { say("Please sign in to make calls."); return false; }
    if (!supported()) { say("Calls are not supported in this browser."); return false; }
    if (S) { showCall(); return false; }
    return true;
  }

  /* ------------------------------------------------------------------ starting / joining */
  function startDirect(otherId) {
    if (!isId(otherId) || otherId === me()) return;
    if (S) { showCall(); return; }
    if (!guardStart()) return;
    say("Starting the call…");
    Promise.all([getMic(), iceServers()]).then(function (r) {
      var mic = r[0], ice = r[1]; if (!mic) return;
      rpc("call_start", { p_kind: "direct", p_target: otherId }).then(function (id) { ringPush(id);
        begin({ id: id, kind: "direct", role: "caller", otherId: otherId, local: mic, ice: ice });
      }, function (e) { stopTracks(mic); say(reason(e)); });
    });
  }
  function startNetwork(net) {
    if (!net || !isId(net.id)) return;
    if (S) { showCall(); return; }
    if (!guardStart()) return;
    try { if (window.efNetworks && window.efNetworks.member && !window.efNetworks.member()) { say("Join this network to take part in its calls."); return; } } catch (e) {}
    say("Starting the call…");
    Promise.all([getMic(), iceServers()]).then(function (r) {
      var mic = r[0], ice = r[1]; if (!mic) return;
      rpc("call_start", { p_kind: "network", p_target: net.id }).then(function (id) { ringPush(id);
        begin({ id: id, kind: "network", role: "member", netId: net.id, netName: net.name || "Network", local: mic, ice: ice });
      }, function (e) { stopTracks(mic); say(reason(e)); });
    });
  }
  function joinCall(row) {
    if (!row || !guardStart()) return;
    Promise.all([getMic(), iceServers()]).then(function (r) {
      var mic = r[0], ice = r[1]; if (!mic) return;
      rpc("call_join", { p_call: row.id }).then(function () {
        var o = { id: row.id, kind: row.kind, role: row.kind === "direct" ? "callee" : "member", local: mic, ice: ice };
        if (row.kind === "direct") o.otherId = row.started_by === me() ? row.callee_id : row.started_by;
        else { o.netId = row.network_id; o.netName = (INC && INC.netName) || netNameNow(row.network_id) || ""; }
        begin(o);
      }, function (e) { stopTracks(mic); say(reason(e)); });
    });
  }
  function netNameNow(id) { try { var c = window.efNetworks && window.efNetworks.current && window.efNetworks.current(); return c && c.id === id ? c.name : ""; } catch (e) { return ""; } }

  function begin(o) {
    S = { id: o.id, kind: o.kind, role: o.role, otherId: o.otherId || null, netId: o.netId || null, netName: o.netName || "",
          sid: rid(), local: o.local, ice: o.ice || FALLBACK_ICE, peers: {}, chan: null, muted: false, state: o.role === "caller" ? "calling" : "connecting",
          connectedAt: 0, startedAt: Date.now(), timers: {}, ending: false, token: "", stops: [], helloN: 0, retry: {} };
    dismissed[S.id] = 1;
    closeIncoming();
    stopTone();
    loadProfiles(S.otherId ? [S.otherId, me()] : [me()], function () { renderTitle(); renderPeople(); });
    if (S.kind === "network" && !S.netName) { db().from("networks").select("name").eq("id", S.netId).maybeSingle().then(function (r) { if (S && r && r.data) { S.netName = r.data.name; renderTitle(); } }); }
    ensureUi(); showCall(); renderTitle(); renderStatus(); renderPeople(); paintHeaderBtns();
    try { document.body.classList.add("efc-live"); } catch (e) {}
    if (S.role === "caller") tone("out");
    token().then(function (t) { if (S) S.token = t; });
    watchLevel(S.local, function (v) { markSpeaking(me(), !S.muted && v > 14); }, S);

    openChannel().then(function (ok) {
      if (!S) return;
      if (!ok) { finish("Could not connect. Check your internet and try again.", { leave: true }); return; }
      sendHello();
      S.timers.hello = setInterval(function () {
        if (!S) return;
        var keys = Object.keys(S.peers), pending = keys.some(function (k) { return S.peers[k].state !== "connected"; });
        if (keys.length && !pending) return;                    /* everyone we know about is connected: newcomers announce themselves */
        if (++S.helloN > 40) return;
        sendHello();
      }, 3000);
    });
    S.timers.tick = setInterval(renderStatus, 1000);
    S.timers.ping = setInterval(pingNow, PING_MS);
    if (S.role === "caller") S.timers.ring = setTimeout(function () { if (S && S.role === "caller" && !S.everSeen) finish("No answer.", { leave: true, why: "missed" }); }, RING_OUT_MS);
    if (S.role === "callee") S.timers.conn = setTimeout(function () { connectTimeout(); }, CONNECT_MS);
    wakeLock();
  }

  function pingNow() {
    if (!S) return;
    var id = S.id;
    token().then(function (t) { if (S && S.id === id) S.token = t || S.token; });
    rpc("call_ping", { p_call: id }).then(function (st) {
      if (!S || S.id !== id) return;
      if (st === "ended" || st === "gone") remoteEnded("ended");
    }, function () {});
  }
  function connectTimeout() {
    if (!S || S.kind !== "direct" || connectedCount() > 0) return;
    finish("Could not connect the call. The two phones could not reach each other. Try again, or switch Wi-Fi / mobile data.", { leave: true });
  }

  /* ------------------------------------------------------------------ signalling channel (temporary, nothing is stored) */
  function openChannel() {
    return new Promise(function (resolve) {
      var done = false, c = db();
      if (!c) { resolve(false); return; }
      var ch = c.channel("efcall-" + S.id, { config: { broadcast: { self: false, ack: false } } });
      S.chan = ch;
      ch.on("broadcast", { event: "sig" }, function (m) { try { onSig((m && m.payload) || {}); } catch (e) { console.warn("call signal:", e && e.message); } });
      ch.subscribe(function (status) {
        if (status === "SUBSCRIBED") { if (!done) { done = true; resolve(true); } }
        else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") { if (!done) { done = true; resolve(false); } }
      });
      setTimeout(function () { if (!done) { done = true; resolve(false); } }, 9000);
    });
  }
  function send(msg) {
    if (!S || !S.chan) return;
    try { var p = S.chan.send({ type: "broadcast", event: "sig", payload: msg }); if (p && p.catch) p.catch(function () {}); } catch (e) {}
  }
  function sendHello() { send({ t: "hello", from: me(), sid: S.sid }); }

  function connectedCount() { var n = 0; Object.keys(S ? S.peers : {}).forEach(function (k) { if (S.peers[k].state === "connected") n++; }); return n; }

  function onSig(p) {
    if (!S || S.ending || !p || typeof p !== "object" || !p.t || !p.sid || p.sid === S.sid) return;
    if (!isId(p.from) || p.from === me()) return;
    if (S.kind === "direct" && p.from !== S.otherId) return;
    if (p.to && p.to !== S.sid) return;
    if (p.t === "hello" || p.t === "here") {
      var pe = ensurePeer(p);
      if (p.t === "hello") send({ t: "here", from: me(), sid: S.sid, to: p.sid });
      if (S.sid < p.sid) offerTo(pe);
      return;
    }
    var peer = S.peers[p.sid];
    if (p.t === "offer") { if (!peer) peer = ensurePeer(p); onOffer(peer, p); }
    else if (p.t === "answer") { if (peer) onAnswer(peer, p); }
    else if (p.t === "ice") { if (peer) onIce(peer, p); }
    else if (p.t === "mute") { if (peer) { peer.muted = !!p.m; renderPeople(); } }
    else if (p.t === "bye") { if (peer) dropPeer(peer, true); }
  }

  function ensurePeer(p) {
    var pe = S.peers[p.sid];
    if (pe) return pe;
    /* the same person coming back with a new session (app reopened): forget the old, dead session */
    Object.keys(S.peers).forEach(function (k) { if (S.peers[k].uid === p.from && k !== p.sid) dropPeer(S.peers[k], false); });
    pe = { sid: p.sid, uid: p.from, pc: null, pend: [], offered: false, state: "new", audio: null, muted: false, lastOffer: "", fails: 0, timer: null };
    S.peers[p.sid] = pe;
    S.everSeen = true;
    clearTimeout(S.timers.ring);
    if (S.kind === "direct" && S.role === "caller" && !S.timers.conn) S.timers.conn = setTimeout(connectTimeout, CONNECT_MS);
    makePc(pe);
    loadProfiles([p.from], renderPeople);
    renderPeople(); renderStatus();
    return pe;
  }

  function makePc(pe) {
    var pc = new RTCPeerConnection({ iceServers: S.ice, bundlePolicy: "max-bundle" });
    pe.pc = pc;
    S.local.getTracks().forEach(function (t) { pc.addTrack(t, S.local); });
    pc.onicecandidate = function (e) { if (e.candidate && S) send({ t: "ice", from: me(), sid: S.sid, to: pe.sid, c: e.candidate.toJSON ? e.candidate.toJSON() : e.candidate }); };
    pc.ontrack = function (e) { attachRemote(pe, (e.streams && e.streams[0]) || new MediaStream([e.track])); };
    pc.onconnectionstatechange = function () { onPcState(pe); };
  }

  function offerTo(pe) {
    if (!pe.pc || pe.pc.signalingState === "closed") return;
    if (pe.offered) {
      /* the other side asked again: our offer may have been lost, send it once more (they ignore a copy they already answered) */
      if (pe.pc.signalingState === "have-local-offer" && pe.pc.localDescription) send({ t: "offer", from: me(), sid: S.sid, to: pe.sid, sdp: pe.pc.localDescription.sdp });
      return;
    }
    pe.offered = true;
    makeOffer(pe, false);
  }
  function makeOffer(pe, restart) {
    var pc = pe.pc;
    pc.createOffer(restart ? { iceRestart: true } : {}).then(function (offer) { return pc.setLocalDescription(offer); }).then(function () {
      if (!S || !pc.localDescription) return;
      send({ t: "offer", from: me(), sid: S.sid, to: pe.sid, sdp: pc.localDescription.sdp });
    }).catch(function (e) { console.warn("call offer:", e && e.message); });
  }
  function onOffer(pe, p) {
    var pc = pe.pc; if (!pc || pc.signalingState === "closed" || typeof p.sdp !== "string") return;
    if (pe.lastOffer === p.sdp) {                                   /* a repeat of an offer we already took: just answer again, never process it twice */
      if (pc.localDescription && pc.signalingState === "stable") send({ t: "answer", from: me(), sid: S.sid, to: pe.sid, sdp: pc.localDescription.sdp });
      return;
    }
    pe.lastOffer = p.sdp;
    pc.setRemoteDescription({ type: "offer", sdp: p.sdp }).then(function () { return flushIce(pe); })
      .then(function () { return pc.createAnswer(); }).then(function (a) { return pc.setLocalDescription(a); }).then(function () {
        if (!S || !pc.localDescription) return;
        send({ t: "answer", from: me(), sid: S.sid, to: pe.sid, sdp: pc.localDescription.sdp });
      }).catch(function (e) { console.warn("call answer:", e && e.message); });
  }
  function onAnswer(pe, p) {
    var pc = pe.pc; if (!pc || pc.signalingState !== "have-local-offer" || typeof p.sdp !== "string") return;
    pc.setRemoteDescription({ type: "answer", sdp: p.sdp }).then(function () { return flushIce(pe); }).catch(function (e) { console.warn("call set answer:", e && e.message); });
  }
  function onIce(pe, p) {
    if (!p.c || typeof p.c !== "object") return;
    var pc = pe.pc; if (!pc || pc.signalingState === "closed") return;
    if (pc.remoteDescription && pc.remoteDescription.type) pc.addIceCandidate(p.c).catch(function () {});
    else pe.pend.push(p.c);
  }
  function flushIce(pe) {
    var list = pe.pend.splice(0);
    return Promise.all(list.map(function (c) { return pe.pc.addIceCandidate(c).catch(function () {}); }));
  }

  function onPcState(pe) {
    if (!S || !pe.pc) return;
    var st = pe.pc.connectionState;
    clearTimeout(pe.timer);
    if (st === "connected") {
      pe.state = "connected"; pe.fails = 0;
      if (!S.connectedAt) { S.connectedAt = Date.now(); S.state = "connected"; stopTone(); clearTimeout(S.timers.conn); clearTimeout(S.timers.ring); }
      S.state = "connected";
      renderStatus(); renderPeople();
    } else if (st === "disconnected") {
      pe.state = "reconnecting"; renderStatus();
      pe.timer = setTimeout(function () { restartIce(pe); }, 6000);       /* a short hiccup often heals itself */
    } else if (st === "failed") {
      pe.state = "reconnecting"; renderStatus();
      restartIce(pe);
    } else if (st === "closed") { /* handled by whoever closed it */ }
  }
  function restartIce(pe) {
    if (!S || !pe.pc || pe.state === "connected" || pe.pc.connectionState === "connected") return;
    if (++pe.fails > 3) { peerLost(pe); return; }
    if (S.sid < pe.sid) { try { pe.pc.restartIce && pe.pc.restartIce(); } catch (e) {} makeOffer(pe, true); }   /* only the side that made the first offer restarts */
    pe.timer = setTimeout(function () { if (S && pe.state !== "connected") restartIce(pe); }, 9000);
  }
  function peerLost(pe) {
    if (S.kind === "direct") { finish("The connection was lost.", { leave: true }); return; }
    dropPeer(pe, false);
  }
  function dropPeer(pe, said) {
    if (!S || !S.peers[pe.sid]) return;
    clearTimeout(pe.timer);
    try { pe.pc && pe.pc.close(); } catch (e) {}
    try { if (pe.audio && pe.audio.parentNode) pe.audio.parentNode.removeChild(pe.audio); } catch (e) {}
    try { pe.stopLevel && pe.stopLevel(); } catch (e) {}
    delete S.peers[pe.sid];
    if (said && S.kind === "direct") { finish("Call ended.", { leave: false, quiet: true }); return; }
    renderPeople(); renderStatus();
  }

  /* ------------------------------------------------------------------ remote sound */
  function attachRemote(pe, stream) {
    var box = $("efcAudio"); if (!box) return;
    var a = pe.audio;
    if (!a) { a = document.createElement("audio"); a.autoplay = true; a.setAttribute("playsinline", ""); pe.audio = a; box.appendChild(a); }
    a.srcObject = stream;
    var pr = a.play(); if (pr && pr.catch) pr.catch(function () { var s = $("efcSound"); if (s) s.hidden = false; });
    pe.stopLevel && pe.stopLevel();
    pe.stopLevel = watchLevel(stream, function (v) { markSpeaking(pe.uid, !pe.muted && v > 14); }, S);
  }
  function playAll() {
    actx();
    var s = $("efcSound"); if (s) s.hidden = true;
    if (!S) return;
    Object.keys(S.peers).forEach(function (k) { var a = S.peers[k].audio; if (a) { var pr = a.play(); if (pr && pr.catch) pr.catch(function () {}); } });
  }
  function watchLevel(stream, cb, owner) {
    try {
      var c = actx(); if (!c || !stream.getAudioTracks().length) return function () {};
      var src = c.createMediaStreamSource(stream), an = c.createAnalyser(); an.fftSize = 256; src.connect(an);
      var buf = new Uint8Array(an.frequencyBinCount);
      var iv = setInterval(function () { if (S !== owner) return; an.getByteFrequencyData(buf); var sum = 0; for (var i = 0; i < buf.length; i++) sum += buf[i]; cb(sum / buf.length); }, 220);
      var stop = function () { clearInterval(iv); try { src.disconnect(); } catch (e) {} };
      if (owner) owner.stops.push(stop);
      return stop;
    } catch (e) { return function () {}; }
  }
  function markSpeaking(uid, on) {
    var el = document.querySelector('#efcPeople [data-uid="' + uid + '"]');
    if (el) el.classList.toggle("speaking", !!on);
  }

  /* ------------------------------------------------------------------ ending */
  function wakeLock() {
    try { if (navigator.wakeLock && S) navigator.wakeLock.request("screen").then(function (l) { if (S) S.wake = l; else l.release(); }, function () {}); } catch (e) {}
  }
  function hangup() { finish("Call ended.", { leave: true }); }
  function remoteEnded(status) {
    if (!S) return;
    var m = status === "declined" ? "Call declined." : status === "missed" ? "No answer." : "Call ended.";
    finish(m, { leave: false });
  }
  function finish(message, o) {
    o = o || {};
    if (!S || S.ending) return;
    var s = S; s.ending = true;
    if (o.leave !== false) {
      send({ t: "bye", from: me(), sid: s.sid });
      rpc("call_leave", { p_call: s.id, p_reason: o.why || null }).catch(function () {});
    }
    var dur = s.connectedAt ? Math.round((Date.now() - s.connectedAt) / 1000) : 0;
    Object.keys(s.timers).forEach(function (k) { clearTimeout(s.timers[k]); clearInterval(s.timers[k]); });
    s.stops.forEach(function (f) { try { f(); } catch (e) {} });
    Object.keys(s.peers).forEach(function (k) {
      var pe = s.peers[k]; clearTimeout(pe.timer);
      try { pe.pc && pe.pc.close(); } catch (e) {}
      try { if (pe.audio) { pe.audio.srcObject = null; if (pe.audio.parentNode) pe.audio.parentNode.removeChild(pe.audio); } } catch (e) {}
    });
    stopTracks(s.local);
    try { s.chan && db() && db().removeChannel(s.chan); } catch (e) {}
    try { s.wake && s.wake.release(); } catch (e) {}
    stopTone();
    endBeep();
    var st = $("efcStatus"); if (st) st.textContent = message + (dur ? " · " + fmt(dur) : "");
    var pill = $("efcPill"); if (pill) pill.hidden = true;
    S = null;
    try { document.body.classList.remove("efc-live"); } catch (e) {}
    paintHeaderBtns();
    refreshNetBar();
    setTimeout(function () { if (!S) hideCall(); }, 1400);
    if (dur) say("Call ended · " + fmt(dur));
    else if (o.leave !== false || message !== "Call ended.") say(message);
  }
  function leaveBeacon() {
    if (!S || S.ending || !S.token) return;
    try {
      var url = (typeof SUPABASE_URL !== "undefined" ? SUPABASE_URL : "") + "/rest/v1/rpc/call_leave";
      var key = typeof SUPABASE_PUBLISHABLE_KEY !== "undefined" ? SUPABASE_PUBLISHABLE_KEY : "";
      if (!key || url.indexOf("http") !== 0) return;
      fetch(url, { method: "POST", keepalive: true, headers: { apikey: key, Authorization: "Bearer " + S.token, "Content-Type": "application/json" }, body: JSON.stringify({ p_call: S.id }) });
      send({ t: "bye", from: me(), sid: S.sid });
    } catch (e) {}
  }
  window.addEventListener("pagehide", leaveBeacon);

  /* ------------------------------------------------------------------ call screen */
  function ensureUi() {
    if ($("efCall")) return;
    var el = document.createElement("div");
    el.id = "efCall"; el.className = "efc-screen"; el.setAttribute("role", "dialog"); el.setAttribute("aria-label", "Voice call");
    el.innerHTML =
      '<div class="efc-top"><button type="button" class="efc-min" data-efc="min" aria-label="Minimise call">' + IC.down + '</button><span class="efc-tag">Voice call</span><span class="efc-sp"></span></div>' +
      '<div class="efc-main"><div class="efc-people" id="efcPeople"></div><h2 id="efcTitle" class="efc-title">Call</h2><p id="efcStatus" class="efc-status" aria-live="polite"></p>' +
        '<button type="button" id="efcSound" class="efc-sound" data-efc="sound" hidden>Tap to turn on the sound</button></div>' +
      '<div class="efc-bar"><button type="button" id="efcMute" class="efc-round" data-efc="mute" aria-pressed="false"><i>' + IC.mic + '</i><span>Mute</span></button>' +
        '<button type="button" class="efc-round end" data-efc="end" aria-label="End call"><i>' + IC.end + '</i><span>End</span></button></div>' +
      '<div id="efcAudio" hidden></div>';
    document.body.appendChild(el);
    var pill = document.createElement("button");
    pill.type = "button"; pill.id = "efcPill"; pill.className = "efc-pill"; pill.setAttribute("data-efc", "open"); pill.hidden = true;
    pill.innerHTML = '<i class="efc-dot"></i><span id="efcPillTxt">Voice call</span><b>Tap to return</b>';
    document.body.appendChild(pill);
    if (typeof window.efRegisterOverlay === "function") { try { window.efRegisterOverlay("call", el, minimise); } catch (e) {} }
  }
  function showCall() {
    ensureUi();
    var el = $("efCall"); if (!el) return;
    el.classList.add("show");
    var pill = $("efcPill"); if (pill) pill.hidden = true;
  }
  function hideCall() { var el = $("efCall"); if (el) el.classList.remove("show"); var pill = $("efcPill"); if (pill) pill.hidden = true; }
  function minimise() {
    var el = $("efCall"); if (el) el.classList.remove("show");
    var pill = $("efcPill"); if (pill && S) pill.hidden = false;
  }
  function renderTitle() {
    var t = $("efcTitle"); if (!t || !S) return;
    t.textContent = S.kind === "direct" ? nameOf(S.otherId) : (S.netName || "Network call");
  }
  function renderStatus() {
    if (!S) return;
    var el = $("efcStatus"), pill = $("efcPillTxt"), txt;
    var n = connectedCount(), total = Object.keys(S.peers).length;
    if (S.kind === "direct") {
      if (n) txt = fmt((Date.now() - S.connectedAt) / 1000);
      else if (total) txt = (S.state === "connected" ? "Reconnecting…" : "Connecting…");
      else txt = S.role === "caller" ? "Calling…" : "Connecting…";
    } else {
      if (n) txt = (n + 1) + " in the call · " + fmt((Date.now() - S.connectedAt) / 1000);
      else if (total) txt = "Connecting…";
      else txt = "Waiting for others to join…";
    }
    if (el) el.textContent = txt;
    if (pill) pill.textContent = (S.kind === "direct" ? nameOf(S.otherId) : (S.netName || "Network")) + " · " + txt;
    var ring = $("efcPeople"); if (ring) ring.classList.toggle("calling", S.role === "caller" && !total);
  }
  function renderPeople() {
    var box = $("efcPeople"); if (!box || !S) return;
    var list = [];
    if (S.kind === "direct") list.push({ uid: S.otherId, muted: peerMuted(S.otherId) });
    else {
      list.push({ uid: me(), muted: S.muted, you: true });
      var seen = {}; seen[me()] = 1;
      Object.keys(S.peers).forEach(function (k) { var u = S.peers[k].uid; if (!seen[u]) { seen[u] = 1; list.push({ uid: u, muted: S.peers[k].muted }); } });
    }
    box.className = "efc-people" + (S.kind === "direct" ? " one" : " grid") + (box.classList.contains("calling") ? " calling" : "");
    box.innerHTML = list.map(function (p) {
      var nm = p.you ? "You" : nameOf(p.uid);
      return '<div class="efc-p" data-uid="' + esc(p.uid) + '"><div class="efc-ava">' + avaHtml(p.uid, p.you ? nameOf(p.uid) : nm) + (p.muted ? '<em class="efc-mutedot" aria-label="Muted">' + IC.micoff.replace(/width="24" height="24"/, 'width="13" height="13"') + "</em>" : "") + '</div>' + (S.kind === "direct" ? "" : "<small>" + esc(nm) + "</small>") + "</div>";
    }).join("");
    renderStatus();
  }
  function peerMuted(uid) { var m = false; Object.keys(S.peers).forEach(function (k) { if (S.peers[k].uid === uid && S.peers[k].muted) m = true; }); return m; }
  function toggleMute() {
    if (!S) return;
    S.muted = !S.muted;
    S.local.getAudioTracks().forEach(function (t) { t.enabled = !S.muted; });
    var b = $("efcMute"); if (b) { b.setAttribute("aria-pressed", S.muted ? "true" : "false"); b.classList.toggle("on", S.muted); b.querySelector("i").innerHTML = S.muted ? IC.micoff : IC.mic; b.querySelector("span").textContent = S.muted ? "Unmute" : "Mute"; }
    send({ t: "mute", from: me(), sid: S.sid, m: S.muted });
    renderPeople();
  }

  /* ------------------------------------------------------------------ incoming ring */
  function ensureIncomingUi() {
    if ($("efcIn")) return;
    var el = document.createElement("div");
    el.id = "efcIn"; el.className = "efc-in"; el.setAttribute("role", "alertdialog"); el.setAttribute("aria-label", "Incoming call"); el.hidden = true;
    el.innerHTML = '<div class="efc-in-ava" id="efcInAva"></div><div class="efc-in-txt"><b id="efcInName"></b><span id="efcInSub"></span></div>' +
      '<button type="button" class="efc-in-btn no" data-efc="decline" aria-label="Decline">' + IC.x + '</button>' +
      '<button type="button" class="efc-in-btn yes" data-efc="accept" aria-label="Answer">' + IC.answer + '</button>';
    document.body.appendChild(el);
  }
  function showIncoming(row) {
    if (!row || !isId(row.id) || dismissed[row.id]) return;
    if (S) return;
    if (INC && INC.row.id === row.id) return;
    if (INC) closeIncoming();
    var direct = row.kind === "direct";
    INC = { row: row, netName: "" };
    ensureIncomingUi();
    var ids = [row.started_by];
    loadProfiles(ids, function () {
      if (!INC || INC.row.id !== row.id) return;
      var paint = function () {
        if (!INC || INC.row.id !== row.id) return;
        $("efcInAva").innerHTML = avaHtml(row.started_by);
        $("efcInName").textContent = direct ? nameOf(row.started_by) : (INC.netName || "Network");
        $("efcInSub").textContent = direct ? "Incoming voice call" : nameOf(row.started_by) + " started a voice call";
        var yes = document.querySelector("#efcIn .yes"), no = document.querySelector("#efcIn .no");
        if (yes) yes.setAttribute("aria-label", direct ? "Answer" : "Join"); if (no) no.setAttribute("aria-label", direct ? "Decline" : "Dismiss");
        $("efcIn").hidden = false;
      };
      if (direct) paint();
      else db().from("networks").select("name").eq("id", row.network_id).maybeSingle().then(function (r) { if (INC && INC.row.id === row.id && r && r.data) INC.netName = r.data.name; paint(); }, paint);
    });
    if (direct) tone("in"); else { try { navigator.vibrate && navigator.vibrate([200, 100, 200]); } catch (e) {} }
    INC.timer = setTimeout(function () { if (INC && INC.row.id === row.id) { dismissed[row.id] = 1; closeIncoming(); } }, RING_IN_MS);
  }
  function closeIncoming() {
    if (INC) clearTimeout(INC.timer);
    INC = null;
    var el = $("efcIn"); if (el) el.hidden = true;
    if (Tone.mode === "in") stopTone();
  }
  function accept() {
    if (!INC) return;
    var row = INC.row; closeIncoming(); stopTone(); dismissed[row.id] = 1;
    joinCall(row);
  }
  function decline() {
    if (!INC) return;
    var row = INC.row; closeIncoming(); stopTone(); dismissed[row.id] = 1;
    if (row.kind === "direct") rpc("call_decline", { p_call: row.id }).catch(function () {});
  }

  /* ------------------------------------------------------------------ watching for calls (live) */
  function onRow(row, isNew) {
    if (!row || !isId(row.id)) return;
    var uid = me(); if (!uid) return;
    if (S && S.id === row.id && row.ended_at) { remoteEnded(row.status); return; }
    if (INC && INC.row.id === row.id && (row.ended_at || row.status !== "ringing" && row.kind === "direct")) {
      var wasMissed = row.status === "missed";
      closeIncoming(); stopTone();
      if (wasMissed) say("Missed call from " + nameOf(row.started_by));
    }
    if (isNew && !row.ended_at && row.started_by !== uid) {
      if (row.kind === "direct" && row.callee_id === uid && row.status === "ringing") showIncoming(row);
      else if (row.kind === "network" && !netChatOpenFor(row.network_id)) showIncoming(row);
    }
    if (row.kind === "network") refreshNetBar();
  }
  function netChatOpenFor(netId) {
    try { var c = $("efNetChat"), cur = window.efNetworks && window.efNetworks.current && window.efNetworks.current(); return !!(c && c.classList.contains("show") && cur && cur.id === netId); } catch (e) { return false; }
  }
  function checkRinging() {
    var uid = me(); if (!uid || !db() || S) return;
    /* the sweep first closes calls that rang out long ago, so an old ring can never come back */
    db().rpc("call_sweep").then(function () {}, function () {}).then(function () {
      return db().from("calls").select("*").eq("callee_id", uid).eq("status", "ringing").is("ended_at", null).order("started_at", { ascending: false }).limit(1);
    }).then(function (r) {
      var row = r && r.data && r.data[0]; if (row && !S) showIncoming(row);
    }, function () {});
  }
  function startWatch() {
    var uid = me(), c = db();
    if (!c) return;
    if (watch.uid === uid) return;
    if (watch.chan) { try { c.removeChannel(watch.chan); } catch (e) {} watch.chan = null; }
    watch.uid = uid;
    if (!uid) return;
    try {
      watch.chan = c.channel("efcalls-watch-" + uid + "-" + (++watch.n))
        .on("postgres_changes", { event: "INSERT", schema: "public", table: "calls" }, function (p) { onRow(p && p.new, true); })
        .on("postgres_changes", { event: "UPDATE", schema: "public", table: "calls" }, function (p) { onRow(p && p.new, false); })
        .on("postgres_changes", { event: "*", schema: "public", table: "call_participants" }, function () { refreshNetBar(); })
        .subscribe();
    } catch (e) { console.warn("calls watch:", e && e.message); }
    checkRinging();
  }
  setInterval(function () { try { startWatch(); } catch (e) {} }, 2000);
  document.addEventListener("visibilitychange", function () { if (document.visibilityState === "visible") { checkRinging(); refreshNetBar(); if (S) wakeLock(); } });

  function openFromLink(id) {
    if (!isId(id) || !db() || !me()) return;
    db().rpc("call_sweep").then(function () {}, function () {}).then(function () { return db().from("calls").select("*").eq("id", id).maybeSingle(); }).then(function (r) {
      var row = r && r.data;
      if (!row) { say("This call is no longer available."); return; }
      if (S && S.id === row.id) { showCall(); return; }
      if (row.ended_at) { loadProfiles([row.started_by], function () { say(row.status === "missed" ? "Missed call from " + nameOf(row.started_by) : "This call has ended."); }); return; }
      delete dismissed[row.id];
      showIncoming(row);
    }, function () {});
  }

  /* ------------------------------------------------------------------ buttons in the chat headers + the network banner */
  function dmBtn() {
    var head = document.querySelector("#chatModal .ef-chat-head");
    if (!head || head.querySelector('[data-efc="call-dm"]')) return;
    var b = document.createElement("button");
    b.type = "button"; b.className = "efc-head-btn"; b.setAttribute("data-efc", "call-dm"); b.setAttribute("aria-label", "Voice call"); b.innerHTML = IC.phone;
    head.appendChild(b);
  }
  function nwBtn() {
    var head = document.querySelector("#efNetChat .nw-chead");
    if (!head || head.querySelector('[data-efc="call-nw"]')) return;
    var b = document.createElement("button");
    b.type = "button"; b.className = "nw-ib efc-head-btn nw"; b.setAttribute("data-efc", "call-nw"); b.setAttribute("aria-label", "Voice call"); b.innerHTML = IC.phone;
    head.insertBefore(b, head.lastElementChild);
    var shell = head.parentNode;
    if (shell && !$("efcNetBar")) {
      var bar = document.createElement("div");
      bar.id = "efcNetBar"; bar.className = "efc-netbar"; bar.hidden = true;
      bar.innerHTML = '<i class="efc-dot"></i><span id="efcNetTxt"></span><button type="button" id="efcNetBtn" data-efc="net-join">Join</button>';
      shell.insertBefore(bar, head.nextSibling);
    }
  }
  function paintHeaderBtns() {
    document.querySelectorAll('[data-efc="call-dm"],[data-efc="call-nw"]').forEach(function (b) { b.classList.toggle("live", !!S); });
  }
  var netTok = 0;
  function refreshNetBar() {
    var bar = $("efcNetBar"); if (!bar) return;
    var chat = $("efNetChat"), cur = null;
    try { cur = window.efNetworks && window.efNetworks.current && window.efNetworks.current(); } catch (e) {}
    if (!chat || !chat.classList.contains("show") || !cur || !db() || !me()) { bar.hidden = true; return; }
    var tok = ++netTok, nid = cur.id;
    db().rpc("call_sweep").then(function () {}, function () {}).then(function () {
      return db().from("calls").select("id,started_by,started_at,status").eq("kind", "network").eq("network_id", nid).is("ended_at", null).order("started_at", { ascending: false }).limit(1);
    }).then(function (r) {
      if (tok !== netTok) return;
      var row = r && r.data && r.data[0];
      if (!row) { bar.hidden = true; bar.removeAttribute("data-call"); return; }
      return db().from("call_participants").select("user_id,joined_at,left_at").eq("call_id", row.id).then(function (pr) {
        if (tok !== netTok) return;
        var inCall = (pr && pr.data || []).filter(function (p) { return p.joined_at && !p.left_at; });
        var mine = S && S.id === row.id;
        bar.setAttribute("data-call", row.id);
        $("efcNetTxt").textContent = "Voice call in progress · " + inCall.length + " in the call";
        $("efcNetBtn").textContent = mine ? "Open" : "Join";
        $("efcNetBtn").setAttribute("data-efc", mine ? "open" : "net-join");
        bar.hidden = false;
      });
    }).catch(function () { if (tok === netTok) bar.hidden = true; });
  }
  function injectButtons() { try { dmBtn(); nwBtn(); } catch (e) {} }
  var injT = 0;
  new MutationObserver(function () { if (injT) return; injT = setTimeout(function () { injT = 0; injectButtons(); }, 300); }).observe(document.documentElement, { childList: true, subtree: true });
  var nwWatch = null;
  setInterval(function () {
    injectButtons();
    var chat = $("efNetChat");
    if (chat && !nwWatch) {
      nwWatch = new MutationObserver(function () { refreshNetBar(); });
      nwWatch.observe(chat, { attributes: true, attributeFilter: ["class"] });
      var nm = $("nwCName"); if (nm) new MutationObserver(function () { refreshNetBar(); }).observe(nm, { childList: true, characterData: true, subtree: true });
    }
  }, 1500);
  if (document.readyState !== "loading") injectButtons(); else document.addEventListener("DOMContentLoaded", injectButtons);

  document.addEventListener("click", function (e) {
    var t = e.target && e.target.closest ? e.target.closest("[data-efc]") : null; if (!t) return;
    var a = t.getAttribute("data-efc");
    e.preventDefault(); e.stopPropagation();
    if (a === "call-dm") { var o = $("chatOtherId"); startDirect(o && o.value); }
    else if (a === "call-nw") { var cur = null; try { cur = window.efNetworks.current(); } catch (x) {} startNetwork(cur); }
    else if (a === "net-join") {
      var bar = $("efcNetBar"), id = bar && bar.getAttribute("data-call"); if (!id) return;
      try { if (window.efNetworks && window.efNetworks.member && !window.efNetworks.member()) { say("Join this network to take part in its calls."); return; } } catch (x) {}
      joinCall({ id: id, kind: "network", network_id: (window.efNetworks.current() || {}).id });
    }
    else if (a === "accept") accept();
    else if (a === "decline") decline();
    else if (a === "mute") toggleMute();
    else if (a === "end") hangup();
    else if (a === "min") minimise();
    else if (a === "open") showCall();
    else if (a === "sound") playAll();
  }, true);

  window.efCalls = { startDirect: startDirect, startNetwork: startNetwork, openFromLink: openFromLink, active: function () { return !!S; }, supported: supported };
})();
