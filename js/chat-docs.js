/* =========================================================
   CHAT DOCUMENTS (UPDATE 29)
   Shared helpers for sending documents in direct chats and network chats.
   - Direct chats  -> PRIVATE bucket "chat-files"    (folder = conversation id)
   - Network chats -> PRIVATE bucket "network-files" (folder = network id)
   Files are opened through short-lived signed links (never public).
   Allowed: PDF, Word, Excel, PowerPoint, TXT, CSV, RTF, ZIP, OpenDocument. Max 20 MB.
   ========================================================= */
(function () {
  "use strict";
  var MAX = 20 * 1024 * 1024;
  var TYPES = {
    pdf: "application/pdf", doc: "application/msword",
    docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    xls: "application/vnd.ms-excel", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    ppt: "application/vnd.ms-powerpoint", pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    txt: "text/plain", csv: "text/csv", rtf: "application/rtf", zip: "application/zip",
    odt: "application/vnd.oasis.opendocument.text", ods: "application/vnd.oasis.opendocument.spreadsheet", odp: "application/vnd.oasis.opendocument.presentation"
  };
  var ACCEPT = Object.keys(TYPES).map(function (e) { return "." + e; }).join(",");
  var BUCKET = { dm: "chat-files", nw: "network-files" };
  var PATH_OK = /^[0-9A-Za-z_-]+\/[0-9A-Za-z._-]+$/;
  var urlCache = new Map();

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function say(t) { try { if (typeof window.toast === "function") window.toast(t); } catch (e) {} }
  function client() { try { return typeof efSupabase !== "undefined" ? efSupabase : null; } catch (e) { return null; } }
  function extOf(name) { var m = /\.([A-Za-z0-9]{1,5})$/.exec(String(name || "")); return m ? m[1].toLowerCase() : ""; }
  function uid() { return (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2, 10); }
  /* keep the file name readable but safe for a storage path */
  function safeName(name) {
    var ext = extOf(name), base = String(name || "file").replace(/\.[^.]*$/, "");
    base = base.normalize ? base.normalize("NFKD").replace(/[\u0300-\u036f]/g, "") : base;
    base = base.replace(/[^A-Za-z0-9._-]+/g, "_").replace(/^[._-]+|[._-]+$/g, "").slice(0, 60) || "file";
    return base + "." + ext;
  }
  function size(n) { n = Number(n) || 0; if (n < 1024) return n + " B"; if (n < 1048576) return Math.round(n / 1024) + " KB"; return (n / 1048576).toFixed(n < 10485760 ? 1 : 0) + " MB"; }
  function check(file) {
    if (!file) return { ok: false, err: "Choose a document" };
    var ext = extOf(file.name);
    if (!TYPES[ext]) return { ok: false, err: "This file type can't be sent. Use PDF, Word, Excel, PowerPoint, TXT, CSV or ZIP." };
    if (!file.size) return { ok: false, err: "This file is empty" };
    if (file.size > MAX) return { ok: false, err: "File is too large (max 20 MB)" };
    return { ok: true, ext: ext, mime: TYPES[ext], safe: safeName(file.name) };
  }
  function cardHtml(m, scope) {
    if (!m || m.deleted_at || !m.file_path || !PATH_OK.test(String(m.file_path))) return "";
    var name = String(m.file_name || "Document"), ext = extOf(name) || extOf(m.file_path);
    return '<button type="button" class="ef-doc" data-doc-path="' + esc(m.file_path) + '" data-doc-name="' + esc(name) + '" data-doc-scope="' + esc(scope) + '" aria-label="Open ' + esc(name) + '">' +
      '<span class="ef-doc-ic" data-ext="' + esc(ext) + '">' + esc((ext || "file").slice(0, 4).toUpperCase()) + '</span>' +
      '<span class="ef-doc-t"><b>' + esc(name) + '</b><small>' + esc(size(m.file_size)) + (ext ? " · " + esc(ext.toUpperCase()) : "") + '</small></span>' +
      '<span class="ef-doc-dl" aria-hidden="true"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11m0 0 4-4m-4 4-4-4M5 20h14"/></svg></span></button>';
  }
  async function signed(scope, path, name) {
    var c = client(); if (!c || !BUCKET[scope] || !PATH_OK.test(String(path))) return null;
    var key = scope + "|" + path + "|" + name, hit = urlCache.get(key);
    if (hit && hit.exp > Date.now()) return hit.url;
    var r = await c.storage.from(BUCKET[scope]).createSignedUrl(path, 3600, { download: name || true });
    if (r.error || !r.data || !r.data.signedUrl) return null;
    urlCache.set(key, { url: r.data.signedUrl, exp: Date.now() + 50 * 60 * 1000 });
    return r.data.signedUrl;
  }
  async function open(btn) {
    if (btn.dataset.busy) return; btn.dataset.busy = "1"; btn.classList.add("busy");
    try {
      var u = await signed(btn.dataset.docScope, btn.dataset.docPath, btn.dataset.docName);
      if (!u) { say("Could not open this document"); return; }
      var a = document.createElement("a"); a.href = u; a.download = btn.dataset.docName || "document"; a.rel = "noopener";
      document.body.appendChild(a); a.click(); a.remove();
    } catch (e) { say("Could not open this document"); }
    finally { delete btn.dataset.busy; btn.classList.remove("busy"); }
  }
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest(".ef-doc"); if (!b) return;
    e.preventDefault(); e.stopPropagation(); open(b);
  }, true);

  /* ---------- direct chat: send a document ---------- */
  var sending = false;
  async function sendDm(file) {
    if (sending) return false;
    try { if (typeof requireSupabase === "function" && !requireSupabase()) return false; } catch (e) {}
    if (typeof currentConversationId === "undefined" || !currentConversationId || typeof currentUser === "undefined" || !currentUser) { say("Open a chat first"); return false; }
    var v = check(file); if (!v.ok) { say(v.err); return false; }
    var cm = (typeof efChatComposerMode === "function") ? efChatComposerMode() : {};
    if (cm.editId) { say("Finish or cancel editing first"); return false; }
    var convId = currentConversationId, userId = currentUser.id, replyId = cm.replyId || null;
    var path = String(convId) + "/" + uid() + "_" + v.safe;
    sending = true; say("Sending document…");
    try {
      var up = await efSupabase.storage.from(BUCKET.dm).upload(path, file, { contentType: v.mime, cacheControl: "3600", upsert: false });
      if (up.error) { say("Document upload failed: " + (up.error.message || "storage error")); return false; }
      var row = { conversation_id: convId, sender_id: userId, text: "", file_path: path, file_name: String(file.name || v.safe).slice(0, 120), file_size: file.size };
      if (replyId) row.reply_to = replyId;
      var ins = await efSupabase.from("messages").insert(row);
      if (ins.error) { efSupabase.storage.from(BUCKET.dm).remove([path]).catch(function () {}); say("Document could not be sent: " + (ins.error.message || "database error")); return false; }
      if (replyId && typeof efChatClearMode === "function") efChatClearMode();
      if (typeof scheduleMessageBadgeRefresh === "function") scheduleMessageBadgeRefresh(0);
      return true;
    } catch (err) { say("Document could not be sent. Please try again."); return false; }
    finally { sending = false; }
  }
  document.addEventListener("change", function (e) {
    if (!e.target || e.target.id !== "chatDocInput") return;
    var f = (e.target.files || [])[0]; e.target.value = ""; if (f) sendDm(f);
  });

  window.efDocs = { MAX: MAX, ACCEPT: ACCEPT, BUCKET: BUCKET, check: check, cardHtml: cardHtml, safeName: safeName, uid: uid, size: size, sendDm: sendDm };
})();
