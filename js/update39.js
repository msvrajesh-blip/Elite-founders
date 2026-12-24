/* UPDATE 39: capsule chat composer + 3-dot post menu */
(function () {
  var c = document.querySelector("#chatModal .ef-chat-composer"), input = document.getElementById("chatInput"), modal = document.getElementById("chatModal");
  function svg(d) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + d + '"/></svg>'; }
  if (c && input && modal) {
    var tray = document.createElement("div");
    tray.className = "ef39-tray";
    [["photo", "Photo", "M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15 9h.01"],
     ["camera", "Camera", "M4 8h4l2-3h4l2 3h4v11H4zM12 16a3 3 0 1 0 0-6 3 3 0 0 0 0 6"],
     ["doc", "File", "M6 3h8l4 4v14H6zM14 3v5h4"],
     ["poll", "Poll", "M5 20v-8M12 20V4M19 20v-11"],
     ["emoji", "Emoji", "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18M8 14q4 4 8 0M9 9h.01M15 9h.01"]].forEach(function (a) {
      var b = document.createElement("button");
      b.type = "button"; b.setAttribute("data-ef39", a[0]);
      if (a[0] === "poll") b.setAttribute("data-pl", "open-dm");
      b.innerHTML = "<i>" + svg(a[2]) + "</i><span>" + a[1] + "</span>";
      tray.appendChild(b);
    });
    c.appendChild(tray);
    var plus = document.createElement("button");
    plus.type = "button"; plus.className = "ef-chat-attach ef-plus ef39-plus"; plus.setAttribute("aria-label", "Add photo, file or poll");
    plus.innerHTML = svg("M12 5v14M5 12h14"); c.insertBefore(plus, input);
    var set = function (open) {
      c.classList.toggle("ef39-closed", !open); plus.classList.toggle("open", open); plus.setAttribute("aria-expanded", open);
    };
    c.classList.add("ef39"); input.placeholder = "Write a message…"; set(false);
    var keepKeyboard = function (e) { e.preventDefault(); };
    plus.addEventListener("mousedown", keepKeyboard);
    document.getElementById("sendMessageBtn").addEventListener("mousedown", keepKeyboard);
    plus.addEventListener("click", function () { set(c.classList.contains("ef39-closed")); });
    input.addEventListener("focus", function () { set(false); });
    tray.addEventListener("pointerup", function () { setTimeout(function () { set(false); }, 60); });
    tray.addEventListener("mousedown", function (e) { e.preventDefault(); });
    tray.addEventListener("click", function (e) {
      var b = e.target.closest("[data-ef39]"); if (!b) return;
      var act = b.getAttribute("data-ef39"), photo = document.getElementById("chatPhotoInput");
      if (act === "photo") { photo.removeAttribute("capture"); photo.multiple = true; photo.click(); }
      if (act === "camera") { photo.setAttribute("capture", "environment"); photo.multiple = false; photo.click(); }
      if (act === "doc") document.getElementById("chatDocInput").click();
      if (act === "emoji") setTimeout(function () { var em = c.querySelector(".ck-emoji-btn"); if (em) em.click(); }, 0);
    });
    document.getElementById("chatMessages").addEventListener("click", function () { set(false); if (!input.value.trim()) input.blur(); });
    new MutationObserver(function () { if (!modal.classList.contains("show")) set(false); }).observe(modal, { attributes: true, attributeFilter: ["class"] });
  }
  /* close post menus on outside tap or after choosing */
  document.addEventListener("click", function (e) {
    var keep = e.target.closest("summary") && e.target.closest("details.ef-more");
    document.querySelectorAll("details.ef-more[open]").forEach(function (d) { if (d !== keep) d.removeAttribute("open"); });
  });
})();
