/* Link + capsule-button core (loaded BEFORE every other app script).
   Cards and data mappers need these helpers the moment the first feed loads, so they must not
   depend on update28.js (which loads last). update28.js adds the form logic on top of this. */
(function () {
  "use strict";
  var LABELS = { post: "Visit post", idea: "View idea", launch: "Visit launch", tool: "Visit tool", news: "Visit link", project: "Visit project" };
  var OWN_LINK = { launch: 1, tool: 1 };   /* these types already have their own main link field */
  var ARROW = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7M8 7h9v9"/></svg>';
  var LINKI = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1"/></svg>';
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  /* a link is kept exactly as typed, only "https://" is added when it is missing */
  function cleanUrl(raw) {
    var v = String(raw || "").trim();
    if (!v || /\s/.test(v)) return "";
    if (!/^[a-z][a-z0-9+.-]*:/i.test(v)) v = "https://" + v.replace(/^\/+/, "");
    try {
      var u = new URL(v);
      if (u.protocol !== "http:" && u.protocol !== "https:") return "";
      if (!/^[^.]+\..{2,}$/.test(u.hostname) && u.hostname !== "localhost") return "";
      return v;
    } catch (e) { return ""; }
  }
  function hostOf(u) { try { return new URL(u).hostname.replace(/^www\./, ""); } catch (e) { return u; } }
  function labelFor(type, custom) { var c = String(custom || "").trim(); return c || LABELS[type] || "Visit link"; }
  function fields(r) {
    r = r || {};
    var o = { link_url: r.link_url || "", cta_enabled: !!r.cta_enabled, cta_url: r.cta_url || "", cta_label: r.cta_label || "" };
    if (r.image_url) o.image_url = r.image_url;   /* ideas, news and tools can now carry an image too */
    if (r.open_to_collab) o.open_to_collab = true;   /* UPDATE 37: collaboration on posts */
    if (r.collaborator_id) o.collaborator_id = r.collaborator_id;
    if (r.business_name) o.business_name = r.business_name;   /* UPDATE 37: preview page details */
    if (r.founders) o.founders = r.founders;
    if (r.location) o.location = r.location;
    if (Array.isArray(r.gallery) && r.gallery.length) o.gallery = r.gallery;
    if (r.audio_url) { o.audio_url = r.audio_url; o.audio_meta = r.audio_meta || null; }   /* sound on a photo post */
    if (r.video_url) { o.video_url = r.video_url; o.video_meta = r.video_meta || null; }   /* UPDATE 32: optional video (posts and launches) */
    return o;
  }
  /* the picture of an idea / news item / tool (posts and launches draw their own image) */
  function imageHtml(x, alt) {
    var u = x && x.image_url ? String(x.image_url) : "";
    if (!/^https?:\/\//i.test(u)) return "";
    return '<div class="ef-card-img"><img src="' + esc(u) + '" alt="' + esc(alt || x.title || x.name || "Image") + '" loading="lazy" decoding="async"></div>';
  }
  function cardHtml(x, type) {
    if (!x) return "";
    var h = "", link = !OWN_LINK[type] ? cleanUrl(x.link_url) : "";
    if (link) h += '<a class="ef-link-row" href="' + esc(link) + '" target="_blank" rel="noopener noreferrer nofollow ugc">' + LINKI + "<span>" + esc(hostOf(link)) + "</span></a>";
    var cta = x.cta_enabled ? cleanUrl(x.cta_url) : "";
    if (cta) h += '<div class="ef-cta-row"><a class="ef-cta" href="' + esc(cta) + '" target="_blank" rel="noopener noreferrer nofollow ugc" data-cta="' + esc(type) + '"><span>' + esc(labelFor(type, x.cta_label)) + "</span>" + ARROW + "</a></div>";
    return h;
  }
  window.efLinks = { fields: fields, imageHtml: imageHtml, cardHtml: cardHtml, cleanUrl: cleanUrl, labelFor: labelFor, hostOf: hostOf, ARROW: ARROW, LINKI: LINKI };
})();
