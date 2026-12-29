const SUPABASE_URL = "https://npsavcypmxmluoivcufg.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_RqGwY3QOP-y36XRgx-cKGw_7zvxbf2D";
let efSupabase = null;

if (window.supabase && typeof window.supabase.createClient === "function") {
  efSupabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
} else {
  console.warn("Supabase library did not load. UI navigation still works, but account/database actions need an internet connection.");
}

function requireSupabase() {
  if (efSupabase) return true;
  toast("Supabase is not loaded. Check your internet connection and reload the page.");
  return false;
}

/* Shrinks a big photo on the phone before it is uploaded (posts, launches, profile and cover photos), so the feed loads faster for everyone.
   Small files, GIFs and anything that cannot be re-encoded are returned unchanged - it can never block an upload. */
async function efShrinkImage(file, maxEdge) {
  try {
    if (!file || !/^image\/(jpeg|png|webp)$/i.test(file.type || "") || file.size < 350 * 1024) return file;
    let src;
    try { src = await createImageBitmap(file, { imageOrientation: "from-image" }); } catch (e) { return file; }
    const w0 = src.width, h0 = src.height; if (!w0 || !h0) return file;
    const k = Math.min(1, (maxEdge || 1600) / Math.max(w0, h0));
    const w = Math.max(1, Math.round(w0 * k)), h = Math.max(1, Math.round(h0 * k));
    const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
    cv.getContext("2d").drawImage(src, 0, 0, w, h);
    if (src.close) src.close();
    const type = String(file.type).toLowerCase();                                  /* same format as the original, so storage rules never object */
    const blob = await new Promise(r => cv.toBlob(r, type, 0.82));
    if (!blob || blob.type !== type || blob.size >= file.size) return file;        /* only use it when it is really smaller */
    const ext = type === "image/png" ? "png" : type === "image/webp" ? "webp" : "jpg";
    return new File([blob], (file.name || "photo").replace(/\.[^.]+$/, "") + "." + ext, { type });
  } catch (e) { return file; }
}

let efPeopleCacheLoaded = false;
let efPeopleCacheLoading = null;

async function loadPeopleFromDatabase(query = "") {
  if (!requireSupabase()) return false;
  /* Avoid refetching and replacing the whole People grid on every keystroke.
     The search is performed locally by renderPeople() against the cached profiles. */
  if (efPeopleCacheLoaded) {
    if (!window.__efCommunityLoading) renderPeople(false);
    return true;
  }
  if (efPeopleCacheLoading) return efPeopleCacheLoading;
  efPeopleCacheLoading = (async () => {
  const { data, error } = await efSupabase.from("profiles").select("id,name,avatar_url,offer,looking_for,created_at,verified");

  if (error) {
    console.error("People/profile query failed:", error);
    const grid = document.getElementById("peopleGrid");
    if (grid) grid.innerHTML = `<div class="empty" style="grid-column:1/-1"><strong>Could not load profiles.</strong><br><small>${escapeHtml(error.message || "Supabase rejected the profiles request.")}</small></div>`;
    return false;
  }

  const rows = (data || []).map(p => ({
    id: p.id,
    name: p.name || "Founder",
    avatar_url: p.avatar_url || null,
    offer: p.offer || "Builder",
    looking_for: p.looking_for || "Open to building",
    created_at: p.created_at || null,
    verified: !!p.verified,
    handle: "@" + (p.name || "founder").toLowerCase().replace(/[^a-z0-9]+/g, ""),
    role: p.offer || "Builder",
    skills: p.looking_for || "Community"
  }));

  dbPeople = rows;
  dbPeople.sort((a, b) => {
    const aa = a.created_at ? Date.parse(a.created_at) : 0;
    const bb = b.created_at ? Date.parse(b.created_at) : 0;
    return bb - aa;
  });
  efPeopleCacheLoaded = true;
  if (!window.__efCommunityLoading) renderPeople(false);
  return true;
  })();
  try { return await efPeopleCacheLoading; }
  finally { efPeopleCacheLoading = null; }
}

function showCommunitySkeletons(){
  const skeleton=(kind="card")=>`<div class="skeleton-card ${kind}" aria-hidden="true"><span class="skeleton-line wide"></span><span class="skeleton-line"></span><span class="skeleton-line short"></span><span class="skeleton-block"></span></div>`;
  ["homePosts","homeIdeas","homePeople","homeLaunches","exploreGrid","boardGrid","launchGrid","peopleGrid"].forEach(id=>{
    const el=document.getElementById(id);
    if(el && !el.dataset.hasLoaded) el.innerHTML=Array.from({length:id.startsWith("home")?3:4},()=>skeleton()).join("");
  });
}

async function loadCommunityData() {
  if (!requireSupabase()) return;
  window.__efCommunityLoading = true;
  showCommunitySkeletons();

  const peoplePromise = loadPeopleFromDatabase(document.getElementById("peopleSearch")?.value || "");

  const [peopleOk, ideasRes, launchesRes, startupsRes, toolsRes, likesRes, postsRes] = await Promise.all([
    peoplePromise,
    efSupabase.from("ideas").select("*, profiles(name)").order("created_at", { ascending: false }).limit(window.EF_LIMIT || 40),
    efSupabase.from("launches").select("*").order("created_at", { ascending: false }).limit(window.EF_LIMIT || 40),
    efSupabase.from("startup_news").select("*, profiles(name)").order("created_at", { ascending: false }).limit(window.EF_LIMIT || 40),
    efSupabase.from("tools").select("*, profiles(name)").order("created_at", { ascending: false }).limit(window.EF_LIMIT || 40),
    efSupabase.from("likes").select("post_type,post_id,profile_id"),
    efSupabase.from("posts").select("*, profiles!posts_profile_id_fkey(name,avatar_url)").order("created_at", { ascending: false }).limit(window.EF_LIMIT || 40)
  ]);

  if (ideasRes.error) console.warn("ideas", ideasRes.error.message);
  if (launchesRes.error) console.warn("launches", launchesRes.error.message);
  if (startupsRes.error) console.warn("startup_news", startupsRes.error.message);
  if (toolsRes.error) console.warn("tools", toolsRes.error.message);
  if (likesRes.error) console.warn("likes", likesRes.error.message);
  if (postsRes.error) console.warn("posts", postsRes.error.message);

  dbIdeas = (ideasRes.data || []).map(i => ({
    id: i.id,
    title: i.title || "Untitled idea",
    text: i.description || "",
    person: i.profiles?.name || "Community member",
    type: i.category || "Idea",
    category: i.category || "Idea",
    skills: i.skills || "",
    profile_id: i.profile_id || null,
    created_at: i.created_at || null,
    ...(window.efLinks ? window.efLinks.fields(i) : {})
  }));

  dbLaunches = (launchesRes.data || []).map(l => ({
    id: l.id,
    title: l.title || "Untitled launch",
    text: l.discription || "",
    person: (dbPeople.find(p => p.id === l.profile_id) || {}).name || "Community member",
    category: l.category || "Launch",
    url: l.url || "",
    image_url: l.image_url || null,
    profile_id: l.profile_id || null,
    created_at: l.created_at || null,
    ...(window.efLinks ? window.efLinks.fields(l) : {})
  }));

  dbStartups = (startupsRes.data || []).map(s => ({
    id: s.id,
    title: s.title || "Untitled",
    text: s.description || "",
    person: s.profiles?.name || "Community member",
    profile_id: s.profile_id || null,
    created_at: s.created_at || null,
    ...(window.efLinks ? window.efLinks.fields(s) : {})
  }));

  dbTools = (toolsRes.data || []).map(t => ({
    id: t.id,
    name: t.name || "Untitled tool",
    text: t.description || "",
    url: t.url || "",
    category: t.category || "Tool",
    person: t.profiles?.name || "Community member",
    profile_id: t.profile_id || null,
    created_at: t.created_at || null,
    ...(window.efLinks ? window.efLinks.fields(t) : {})
  }));

  dbPosts = (postsRes.data || []).map(p => ({
    id: p.id,
    image_url: p.image_url,
    caption: p.caption || "",
    person: p.profiles?.name || "Community member",
    avatar_url: p.profiles?.avatar_url || null,
    profile_id: p.profile_id || null,
    created_at: p.created_at || null,
    ...(window.efLinks ? window.efLinks.fields(p) : {})
  }));

  const likeCounts = {};
  const likedByMeSet = new Set();

  (likesRes.data || []).forEach(l => {
    const key = `${l.post_type}:${l.post_id}`;
    likeCounts[key] = (likeCounts[key] || 0) + 1;
    if (currentUser && l.profile_id === currentUser.id) likedByMeSet.add(key);
  });

  function attachLikes(arr, type) {
    arr.forEach(x => {
      const key = `${type}:${x.id}`;
      x.like_count = likeCounts[key] || 0;
      x.liked_by_me = likedByMeSet.has(key);
    });
  }

  attachLikes(dbIdeas, "idea");
  attachLikes(dbStartups, "startup");
  attachLikes(dbTools, "tool");
  attachLikes(dbLaunches, "launch");
  attachLikes(dbPosts, "post");

  renderAll();
  window.__efCommunityLoading = false;
  ["homePosts","homeIdeas","homePeople","homeLaunches","exploreGrid","boardGrid","launchGrid","peopleGrid"].forEach(id=>{const el=document.getElementById(id);if(el)el.dataset.hasLoaded="true";});
}

function findPostOwner(type, id) {
  const arr = type === "post" ? dbPosts :
    type === "idea" ? dbIdeas :
    type === "startup" ? dbStartups :
    type === "tool" ? dbTools :
    type === "launch" ? dbLaunches : [];
  const item = arr.find(x => String(x.id) === String(id));
  return item ? item.profile_id : null;
}

let editingProfile = false;
let profilePhotoFile = null;
let profileLocationWasSkipped = false;
let currentUser = (typeof window !== "undefined" && window.__efKnownUser) || null;   /* saved sign-in read by js/fastboot.js: no logged-out flash */
let editingLaunchId = null;
let launchImageFile = null;
let editingIdeaId = null;
let editingStartupId = null;
let editingToolId = null;
let editingPostId = null;
let postImageFile = null;

function openLogin() {
  closeModal("signupModal");
  if (currentUser) {
    showPage("profile");
    return;
  }
  efaPrepareLogin();
  document.getElementById("loginModal").classList.add("show");
}

function openSignup(edit = false) {
  if (!currentUser && !edit) closeModal("loginModal");
  editingProfile = edit;
  resetSignupSteps();
  if (edit) loadProfileIntoEditor();
  document.getElementById("signupModal").classList.add("show");
}

function editProfile() {
  if (!currentUser) {
    openLogin();
    return;
  }
  openSignup(true);
}

function openPromo() {
  document.getElementById("promoModal").classList.add("show");
}

function closeModal(id) {
  document.getElementById(id).classList.remove("show");
}

function resetSignupSteps() {
  const meetStep = document.getElementById("setupMeet");
  if (meetStep) meetStep.classList.toggle("active", !editingProfile);   /* new accounts start on the name + Instagram step */
  document.getElementById("setupAccount").classList.remove("active");
  if (!editingProfile) { ["meetName", "meetInstagram", "signupEmail", "signupPassword", "signupConfirm"].forEach(id => { const f = document.getElementById(id); if (f) f.value = ""; }); efaResetSignupUI(); }
  document.getElementById("setupProfile").classList.toggle("active", editingProfile);
  document.getElementById("signupModal").classList.toggle("ef-edit-mode", !!editingProfile);   /* editing = its own clean screen, not the sign-up steps */
  document.getElementById("signupTitle").textContent = editingProfile ? "Edit your profile" : "Create your account";
  document.getElementById("signupSub").textContent = editingProfile ? "Update the details the community sees." : "Set up your founder profile.";
  const accField = document.getElementById("accountEmailField");
  if (accField) accField.style.display = editingProfile ? "" : "none";
  const submitBtn = document.querySelector("#setupProfile .btn.primary");
  if (submitBtn) submitBtn.textContent = editingProfile ? "Save changes" : "Create profile";
}

function nextProfileStep() {
  /* step 1 of creating an account: name and Instagram ID (both required); what they are building is optional */
  const name = document.getElementById("meetName").value.trim();
  if (!name) {
    efaBad("meetName", "Please enter your name");
    return;
  }
  const ig = efValidateInstagram(document.getElementById("meetInstagram").value);
  if (!ig.ok) {
    efaBad("meetInstagram", ig.msg);
    return;
  }
  document.getElementById("meetInstagram").value = ig.value;
  efaShowStep("setupAccount");
}

function backToMeetStep() {
  efaShowStep("setupMeet");
}

function backFromSignup() {
  if (document.getElementById("setupAccount").classList.contains("active")) backToMeetStep();
  else openLogin();
}

async function createAccountNow() {
  if (!requireSupabase()) return;
  const name = document.getElementById("meetName").value.trim();
  const igCheck = efValidateInstagram(document.getElementById("meetInstagram").value);
  const instagram = igCheck.value;
  const email = document.getElementById("signupEmail").value.trim();
  const password = document.getElementById("signupPassword").value;
  const confirm = document.getElementById("signupConfirm").value;
  if (!name) { backToMeetStep(); efaBad("meetName", "Please enter your name"); return; }
  if (!igCheck.ok) { backToMeetStep(); efaBad("meetInstagram", igCheck.msg); return; }
  if (!/^\S+@\S+\.\S+$/.test(email)) { efaBad("signupEmail", "Enter a valid email address"); return; }
  if (password.length < 6) { efaBad("signupPassword", "Use a password with at least 6 characters"); return; }
  if (confirm !== password) { efaBad("signupConfirm", "The two passwords do not match"); return; }

  const building = efaChosenChips();
  const tagline = building.filter(c => c.k !== "cofounder").map(c => c.label).join(" · ");
  const lookingFor = building.some(c => c.k === "cofounder") ? "Co-founders" : "";

  const button = document.getElementById("efaCreate");
  efaBusy(button, true);
  try {
    const { data, error } = await efSupabase.auth.signUp({
      email,
      password,
      options: { data: { name, building: building.map(c => c.label) }, emailRedirectTo: window.location.origin + "/" }
    });
    if (error) { toast(error.message); return; }
    if (!data?.user) { toast("Account could not be created"); return; }
    // Supabase hides "already registered" by returning a user with an empty identities list.
    if (Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      toast("This email already has an account. Please sign in instead.");
      return;
    }

    // Signed in straight away: signUp returns a session when "Confirm email" is off in Supabase;
    // otherwise try a normal sign-in with the same details.
    let session = data.session || null;
    if (!session) {
      try {
        const r = await efSupabase.auth.signInWithPassword({ email, password });
        if (!r.error && r.data?.session) session = r.data.session;
      } catch (e) { /* email confirmation is still required */ }
    }

    const profile = { name, avatar_url: null, tagline, instagram, contact_email: "", location: "", bio: "", offer: "", looking_for: lookingFor };
    if (!session) {
      localStorage.setItem("elitefounders_pending_profile", JSON.stringify({ profile, projects: [] }));
      closeModal("signupModal");
      toast("Almost there! Tap the link we emailed you and you will be signed in automatically.");
      return;
    }

    currentUser = session.user;
    try { localStorage.setItem("ef_show_guide", "1"); } catch (e) {}   /* the instruction slides open once the profile is showing */
    if (typeof window.efTrackEvent === "function") window.efTrackEvent("sign_up", session.user.id);
    await saveProfileToDatabase(currentUser, profile, []);   /* a failure shows its own message; the profile row is also auto-created on sign-in */
    editingProfile = false;
    closeModal("signupModal");
    await loadCurrentProfile();
    await loadPeopleFromDatabase("");
    showPage("profile");
    updateAuthUI();
  } finally {
    efaBusy(button, false);
  }
}

function backToAccountStep() {
  if (editingProfile) {
    closeModal("signupModal");
    return;
  }
  document.getElementById("setupProfile").classList.remove("active");
  document.getElementById("setupAccount").classList.add("active");
}

function previewProfilePhoto(e) {
  const file = e.target.files?.[0];
  if (!file) return;
  profilePhotoFile = file;
  const reader = new FileReader();
  reader.onload = () => {
    document.getElementById("setupPhotoPreview").innerHTML = `<img src="${reader.result}" alt="Profile photo">`;
  };
  reader.readAsDataURL(file);
}

function skipProfilePhoto() {
  profilePhotoFile = null;
  document.getElementById("setupPhotoPreview").innerHTML = "Photo";
  document.getElementById("profilePhotoInput").value = "";
  toast("You can add a photo later");
}

function addProject(data = {}) {
  const wrap = document.getElementById("projectInputs");
  if (!wrap) return;

  const title = typeof data === "string" ? data : (data.title || "");
  const url = data.url || "";
  const tags = data.tags || "";
  const status = data.status || "Building";
  const icon = data.icon || "◆";

  const row = document.createElement("div");
  row.className = "project-row-full";
  if (data && typeof data === "object" && data.id != null) row.dataset.projectId = String(data.id);
  row.innerHTML = `<div class="project-row"><input class="project-icon" placeholder="◆" maxlength="4" value="${escapeHtml(icon)}"><input class="project-name" placeholder="Project name" value="${escapeHtml(title)}"><button type="button" class="remove-project" data-action="remove-project">×</button></div><div class="project-sub-grid"><input class="project-url" placeholder="Project link (https://)" value="${escapeHtml(url)}"><input class="project-tags" placeholder="Tags, comma separated" value="${escapeHtml(tags)}"><select class="project-status"><option value="Building"${status === "Building" ? " selected" : ""}>Building</option><option value="Launched"${status === "Launched" ? " selected" : ""}>Launched</option></select></div>`;
  wrap.appendChild(row);
}

function removeProject(btn) {
  const rows = document.querySelectorAll("#projectInputs .project-row-full");
  if (rows.length === 1) {
    const r = rows[0];
    r.querySelector(".project-name").value = "";
    r.querySelector(".project-url").value = "";
    r.querySelector(".project-tags").value = "";
    r.querySelector(".project-icon").value = "◆";
    r.querySelector(".project-status").value = "Building";
    return;
  }
  btn.closest(".project-row-full")?.remove();
}

async function signInWithEmail() {
  if (!requireSupabase()) return;
  const email = document.getElementById("loginEmail").value.trim();
  const password = document.getElementById("loginPassword").value;
  if (!email) { efaBad("loginEmail", "Enter your email address"); return; }
  if (!password) { efaBad("loginPassword", "Enter your password"); return; }

  const button = document.querySelector('#loginModal [data-action="email-login"]');
  efaBusy(button, true);
  try {
    const { error } = await efSupabase.auth.signInWithPassword({ email, password });
    if (error) {
      efaBad("loginPassword", error.message);
      return;
    }
    efaRememberEmail(email);
    closeModal("loginModal");
    toast("Signed in");
  } finally {
    efaBusy(button, false);
  }
}

async function signInWithGoogle() {
  if (!requireSupabase()) return;
  const { error } = await efSupabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: window.location.origin + window.location.pathname }
  });
  if (error) toast(error.message);
}

async function signInWithGithub() {
  if (!requireSupabase()) return;
  const { error } = await efSupabase.auth.signInWithOAuth({
    provider: "github",
    options: { redirectTo: window.location.origin + window.location.pathname }
  });
  if (error) toast(error.message);
}

/* ---------- sign-in / create-account screens (UPDATE 22) ---------- */
const EFA_EMAIL_KEY = "ef_remember_email";

function efaPrepareLogin() {
  try {
    const saved = localStorage.getItem(EFA_EMAIL_KEY) || "";
    const email = document.getElementById("loginEmail");
    const box = document.getElementById("loginRemember");
    if (email && !email.value) email.value = saved;
    if (box) box.checked = !!saved;
  } catch (e) {}
  const pw = document.getElementById("loginPassword");
  if (pw) { pw.value = ""; efaSetPasswordVisible(pw, false); }
  document.querySelectorAll("#loginModal .is-bad").forEach(n => n.classList.remove("is-bad"));
}

function efaRememberEmail(email) {
  try {
    const box = document.getElementById("loginRemember");
    if (box && box.checked) localStorage.setItem(EFA_EMAIL_KEY, email);
    else localStorage.removeItem(EFA_EMAIL_KEY);
  } catch (e) {}
}

function efaBad(id, message) {
  const input = document.getElementById(id);
  const wrap = input && input.closest(".efa-field");
  if (wrap) {
    wrap.classList.remove("is-bad");
    void wrap.offsetWidth;   /* restart the shake */
    wrap.classList.add("is-bad");
  }
  if (input) { try { input.focus({ preventScroll: false }); } catch (e) { input.focus(); } }
  if (message) toast(message);
}

function efaBusy(button, on) {
  if (!button) return;
  button.classList.toggle("is-busy", !!on);
  button.disabled = !!on;
}

function efaSetPasswordVisible(input, visible) {
  if (!input) return;
  input.type = visible ? "text" : "password";
  const eye = input.closest(".efa-field")?.querySelector(".efa-eye");
  if (eye) {
    eye.setAttribute("aria-pressed", visible ? "true" : "false");
    eye.setAttribute("aria-label", visible ? "Hide password" : "Show password");
  }
}

function togglePasswordField(button) {
  const input = document.getElementById(button.dataset.target || "");
  if (!input) return;
  efaSetPasswordVisible(input, input.type === "password");
}

function efaChosenChips() {
  return Array.from(document.querySelectorAll("#efaSignup .efa-chip[aria-pressed='true']")).map(c => ({ k: c.dataset.chip, label: c.dataset.label }));
}

function efaSyncStep(stepId) {
  const second = stepId === "setupAccount";
  const label = document.getElementById("efaStepLabel");
  const bar = document.getElementById("efaBar");
  const sub = document.getElementById("efaSignupSub");
  if (label) label.textContent = second ? "Step 2 of 2" : "Step 1 of 2";
  if (bar) bar.style.width = second ? "100%" : "50%";
  if (sub) sub.textContent = second ? "Last step. Choose the email and password you will sign in with." : "Join the founder community and become part of something bigger.";
}

function efaShowStep(stepId) {
  const root = document.getElementById("efaSignup");
  const from = root && root.querySelector(".setup-step.active");
  const to = document.getElementById(stepId);
  if (!root || !to || from === to) return;
  const calm = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const swap = () => {
    if (from) from.classList.remove("active", "efa-leave");
    root.classList.add("efa-switching");
    to.classList.add("active");
    efaSyncStep(stepId);
    const modal = document.getElementById("signupModal");
    if (modal) modal.scrollTop = 0;
    if (stepId === "setupAccount") setTimeout(() => { const f = document.getElementById("signupEmail"); if (f && to.classList.contains("active")) f.focus({ preventScroll: true }); }, 380);
  };
  if (from && !calm) { from.classList.add("efa-leave"); setTimeout(swap, 170); } else swap();
}

function efaResetSignupUI() {
  const root = document.getElementById("efaSignup");
  if (root) root.classList.remove("efa-switching");
  document.querySelectorAll("#efaSignup .efa-chip").forEach(c => c.setAttribute("aria-pressed", "false"));
  document.querySelectorAll("#efaSignup .is-bad").forEach(n => n.classList.remove("is-bad"));
  ["signupPassword", "signupConfirm"].forEach(id => efaSetPasswordVisible(document.getElementById(id), false));
  document.querySelectorAll("#efaSignup .setup-step").forEach(n => n.classList.remove("efa-leave"));
  efaSyncStep("setupMeet");
}

(function efaWire() {
  /* chips: pick any that fit */
  document.addEventListener("click", e => {
    const chip = e.target.closest && e.target.closest("#efaSignup .efa-chip");
    if (chip) chip.setAttribute("aria-pressed", chip.getAttribute("aria-pressed") === "true" ? "false" : "true");
  });
  /* typing clears a red field */
  document.addEventListener("input", e => {
    const f = e.target.closest && e.target.closest(".efa-field.is-bad");
    if (f) f.classList.remove("is-bad");
  });
  /* Enter sends the form */
  document.addEventListener("keydown", e => {
    if (e.key !== "Enter" || e.isComposing || !e.target.matches || !e.target.matches(".efa .efa-field input")) return;
    const scope = e.target.closest("#setupMeet, #setupAccount, .efa-panel");
    const go = scope && scope.querySelector("[data-action='next-profile'], [data-action='create-account'], [data-action='email-login']");
    if (go) { e.preventDefault(); go.click(); }
  });
  /* the status bar takes the screen colour while these screens are open */
  const sync = (() => {
    let saved = null;
    return () => {
      const meta = document.querySelector('meta[name="theme-color"]');
      if (!meta) return;
      const l = document.getElementById("loginModal"), g = document.getElementById("signupModal");
      const open = (l && l.classList.contains("show")) || (g && g.classList.contains("show") && !g.classList.contains("ef-edit-mode"));
      if (open) { if (saved === null) saved = meta.getAttribute("content"); meta.setAttribute("content", "#021326"); }
      else if (saved !== null) { meta.setAttribute("content", saved); saved = null; }
    };
  })();
  ["loginModal", "signupModal"].forEach(id => {
    const el = document.getElementById(id);
    if (el && window.MutationObserver) new MutationObserver(sync).observe(el, { attributes: true, attributeFilter: ["class"] });
  });
})();

async function signOutUser() {
  if (!requireSupabase()) return;
  const { error } = await efSupabase.auth.signOut();
  if (error) {
    toast(error.message);
    return;
  }
  currentUser = null;
  closeModal("signupModal");
  showPage("home");
  updateAuthUI();
  toast("Logged out");
}

function updateAuthUI() {
  const btn = document.querySelector(".header-join");
  if (btn) {
    btn.textContent = currentUser ? "My Profile" : "Join / Login";
    btn.dataset.action = currentUser ? "my-profile" : "openLogin";
  }

  const old = document.getElementById("drawerLogout");
  if (old) old.remove();

  if (currentUser) {
    const nav = document.querySelectorAll(".drawer-nav")[1];
    if (nav) {
      const b = document.createElement("button");
      b.id = "drawerLogout";
      b.type = "button";
      b.textContent = "Log out";
      b.dataset.action = "logout";
      nav.appendChild(b);
    }
  }
}

async function uploadProfilePhoto(userId, file) {
  if (!requireSupabase() || !file) return null;
  file = await efShrinkImage(file, 800);
  const ext = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "");
  const path = `${userId}/${Date.now()}.${ext || "jpg"}`;

  const { error } = await efSupabase.storage.from("avatars").upload(path, file, {
    upsert: true,
    contentType: file.type || "image/jpeg"
  });

  if (error) {
    toast("Photo upload failed: create the avatars bucket and storage policies in Supabase");
    return null;
  }

  const { data } = efSupabase.storage.from("avatars").getPublicUrl(path);
  return data.publicUrl;
}

async function saveProfileToDatabase(user, profile, projects) {
  if (!requireSupabase() || !user?.id) return false;

  let avatarUrl = profile.avatar_url || null;
  if (profilePhotoFile) {
    const uploadedAvatar = await uploadProfilePhoto(user.id, profilePhotoFile);
    if (!uploadedAvatar) return false; // Keep the existing avatar if upload fails.
    avatarUrl = uploadedAvatar;
  }

  const profilePayload = {
    id: user.id,
    name: profile.name,
    avatar_url: avatarUrl,
    tagline: profile.tagline,
    instagram: profile.instagram,
    contact_email: profile.contact_email,
    location: profile.location,
    bio: profile.bio,
    offer: profile.offer,
    looking_for: profile.looking_for,
    updated_at: new Date().toISOString()
  };

  let { error: profileError } = await efSupabase.from("profiles").upsert(profilePayload, { onConflict: "id" });
  let locationWasSkipped = false;
  profileLocationWasSkipped = false;

  // Some existing EliteFounders databases do not yet have the optional location column.
  // Retry only for that specific schema mismatch; do not hide unrelated database errors.
  if (profileError && /(?:column .*location.* does not exist|could not find the ['"]location['"] column)/i.test(profileError.message || "")) {
    const compatiblePayload = { ...profilePayload };
    delete compatiblePayload.location;
    const retry = await efSupabase.from("profiles").upsert(compatiblePayload, { onConflict: "id" });
    profileError = retry.error;
    locationWasSkipped = !profileError;
  }

  if (profileError) {
    console.error("EliteFounders profile save failed:", profileError);
    toast("Profile save failed: " + (profileError.message || "Supabase rejected the update"));
    return false;
  }

  // Update existing projects by their IDs instead of deleting every row and recreating them.
  // This preserves project IDs and avoids wiping projects when a delete/insert policy is missing.
  const { data: existingProjects, error: readProjectsError } = await efSupabase
    .from("projects")
    .select("id")
    .eq("profile_id", user.id);

  if (readProjectsError) {
    console.error("EliteFounders project lookup failed:", readProjectsError);
    toast("Profile saved, but projects could not be checked: " + readProjectsError.message);
    return false;
  }

  const existingIds = new Set((existingProjects || []).map(p => String(p.id)));
  const submittedIds = new Set(projects.map(p => String(p.id || "")).filter(id => id && existingIds.has(id)));

  for (const project of projects) {
    const row = {
      profile_id: user.id,
      title: project.title,
      url: project.url || "",
      tags: project.tags || "",
      status: project.status || "Building",
      icon: project.icon || "◆"
    };

    let result;
    const projectId = project.id == null ? "" : String(project.id);
    if (projectId && existingIds.has(projectId)) {
      result = await efSupabase.from("projects").update(row)
        .eq("id", project.id).eq("profile_id", user.id);
    } else {
      result = await efSupabase.from("projects").insert(row);
    }

    if (result.error) {
      console.error("EliteFounders project save failed:", result.error);
      toast("Profile saved, but a project could not be saved: " + result.error.message);
      return false;
    }
  }

  // Delete only projects the user removed from the form, and check every result.
  const removedIds = [...existingIds].filter(id => !submittedIds.has(id));
  for (const id of removedIds) {
    const { error } = await efSupabase.from("projects").delete()
      .eq("id", id).eq("profile_id", user.id);
    if (error) {
      console.error("EliteFounders project removal failed:", error);
      toast("Profile and project edits saved, but a removed project could not be deleted: " + error.message);
      return false;
    }
  }

  profileLocationWasSkipped = locationWasSkipped;
  return true;
}

async function finishProfileSetup() {
  if (!requireSupabase()) return;

  const name = document.getElementById("signupName").value.trim();
  const email = document.getElementById("signupEmail").value.trim();

  if (!name) {
    toast("Please enter your name");
    return;
  }
  const igEdit = efValidateInstagram(document.getElementById("signupInstagram").value);
  if (!igEdit.ok) {
    efaBad("signupInstagram", igEdit.msg);
    return;
  }
  document.getElementById("signupInstagram").value = igEdit.value;

  const projects = [...document.querySelectorAll("#projectInputs .project-row-full")]
    .map(row => ({
      id: row.dataset.projectId || null,
      title: row.querySelector(".project-name").value.trim(),
      url: row.querySelector(".project-url").value.trim(),
      tags: row.querySelector(".project-tags").value.trim(),
      status: row.querySelector(".project-status").value,
      icon: row.querySelector(".project-icon").value.trim() || "◆"
    }))
    .filter(p => p.title);

  const existingAvatarImg = document.querySelector("#setupPhotoPreview img");
  const profile = {
    name,
    avatar_url: existingAvatarImg ? existingAvatarImg.src : null,
    tagline: document.getElementById("signupTagline").value.trim(),
    instagram: document.getElementById("signupInstagram").value.trim(),
    contact_email: document.getElementById("signupContactEmail").value.trim(),
    location: document.getElementById("signupLocation").value.trim(),
    bio: document.getElementById("signupBio").value.trim(),
    offer: efTags(document.getElementById("signupOffer").value).join(", "),
    looking_for: efTags(document.getElementById("signupLooking").value).join(", ")
  };

  const button = document.querySelector("#setupProfile .btn.primary");
  if (button) {
    button.disabled = true;
    button.textContent = editingProfile ? "Saving…" : "Creating…";
  }

  try {
    if (!editingProfile) {
      const password = document.getElementById("signupPassword").value;
      if (!email || !password) {
        toast("Enter your email and password");
        return;
      }

      const { data, error } = await efSupabase.auth.signUp({
        email,
        password,
        options: {
          data: { name },
          emailRedirectTo: window.location.origin + "/"
        }
      });

      if (error) {
        toast(error.message);
        return;
      }

      if (!data?.user) {
        toast("Account could not be created");
        return;
      }

      // Supabase hides "already registered" by returning a user with an empty identities list.
      if (Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        toast("This email already has an account. Please log in instead.");
        return;
      }

      // Log the new member in straight away so they never have to type the email and password again.
      // If "Confirm email" is off in Supabase, signUp already returns a session. If it did not,
      // try a normal sign-in with the same details (it only fails while email confirmation is still required).
      let session = data.session || null;
      if (!session) {
        try {
          const signedIn = await efSupabase.auth.signInWithPassword({ email, password });
          if (!signedIn.error && signedIn.data?.session) session = signedIn.data.session;
        } catch (e) { /* handled by the email-confirmation message below */ }
      }

      // Analytics is optional and must never block account creation.
      if (typeof window.efTrackEvent === "function") {
        window.efTrackEvent("sign_up", session?.user?.id || null);
      }

      currentUser = session?.user || null;
      if (!session) {
        localStorage.setItem("elitefounders_pending_profile", JSON.stringify({ profile, projects }));
        closeModal("signupModal");
        toast("Account created. Check your email, then return to EliteFounders.");
        return;
      }
    }

    if (!currentUser) {
      toast("Please verify your email, then sign in to finish your profile");
      return;
    }

    const wasEditing = editingProfile;
    const missing = [["name","name"],["tagline","tagline"],["bio","about"],["location","location"],["instagram","Instagram ID"],["offer","what I build"],["looking_for","looking for"]].filter(f => !String(profile[f[0]] || "").trim()).map(f => f[1]);
    if (!profile.avatar_url && !profilePhotoFile) missing.unshift("profile photo");
    const ok = await saveProfileToDatabase(currentUser, profile, projects);
    if (ok && missing.length) setTimeout(() => toast("Still missing in your profile: " + missing.join(", ")), 2500);
    if (!ok) return;

    let emailChanged = false;
    if (wasEditing) {
      const newEmail = document.getElementById("signupAccountEmail").value.trim();
      if (newEmail && currentUser?.email && newEmail !== currentUser.email) {
        const { error: emailError } = await efSupabase.auth.updateUser({ email: newEmail });
        if (emailError) {
          toast("Profile saved, but email could not be updated: " + emailError.message);
        } else {
          emailChanged = true;
        }
      }
    }

    localStorage.removeItem("elitefounders_pending_profile");
    profilePhotoFile = null;
    editingProfile = false;
    closeModal("signupModal");

    await loadCurrentProfile();
    await loadPeopleFromDatabase("");
    showPage("profile");
    updateAuthUI();

    const successMessage = emailChanged
      ? "Profile saved. Check your new email to confirm the change."
      : (wasEditing ? "Profile updated" : "Profile created");
    toast(profileLocationWasSkipped
      ? successMessage + " Location was skipped because its database column is missing."
      : successMessage);
    profileLocationWasSkipped = false;
  } finally {
    if (button) {
      button.disabled = false;
      button.textContent = editingProfile ? "Save changes" : "Create profile";
    }
  }
}

async function loadProfileIntoEditor() {
  if (!requireSupabase()) return;
  if (!currentUser) {
    toast("Please sign in first");
    return;
  }

  const { data, error } = await efSupabase
    .from("profiles")
    .select("*")
    .eq("id", currentUser.id)
    .maybeSingle();

  if (error) {
    toast(error.message);
    return;
  }

  document.getElementById("signupName").value = data?.name || currentUser.user_metadata?.name || "";
  document.getElementById("signupEmail").value = currentUser.email || "";
  document.getElementById("signupAccountEmail").value = currentUser.email || "";
  document.getElementById("signupPassword").value = "";
  document.getElementById("signupTagline").value = data?.tagline || "";
  document.getElementById("signupLocation").value = data?.location || "";
  document.getElementById("signupInstagram").value = data?.instagram || "";
  document.getElementById("signupContactEmail").value = data?.contact_email || "";
  document.getElementById("signupBio").value = data?.bio || "";
  document.getElementById("signupOffer").value = data?.offer || "";
  document.getElementById("signupLooking").value = data?.looking_for || "";

  document.getElementById("setupPhotoPreview").innerHTML = data?.avatar_url
    ? `<img src="${escapeHtml(data.avatar_url)}" alt="Profile photo">`
    : "Photo";

  profilePhotoFile = null;
  document.getElementById("profilePhotoInput").value = "";

  const { data: projects } = await efSupabase
    .from("projects")
    .select("id,title,url,tags,status,icon")
    .eq("profile_id", currentUser.id)
    .order("created_at", { ascending: true });

  if (projects === null) {
    toast("Projects could not be loaded for editing. Please try again.");
    return;
  }

  document.getElementById("projectInputs").innerHTML = "";
  (projects?.length ? projects : [{}]).forEach(p => addProject(p));

  document.getElementById("setupAccount").classList.remove("active");
  document.getElementById("setupProfile").classList.add("active");
}

/* Instagram ID is required. Accepts "@name", "name" or an instagram.com link and returns the clean username. */
function efValidateInstagram(raw) {
  let v = String(raw || "").trim();
  if (!v) return { ok: false, value: "", msg: "Instagram ID is required" };
  const m = v.match(/^(?:https?:\/\/)?(?:www\.|m\.)?instagram\.com\/([^\/?#\s]+)/i);
  if (m) v = m[1];
  v = v.replace(/^@+/, "");
  if (v.length > 30) return { ok: false, value: v, msg: "Instagram usernames have at most 30 characters" };
  if (!/^[A-Za-z0-9._]+$/.test(v)) return { ok: false, value: v, msg: "Use only letters, numbers, dots and underscores" };
  if (/^\.|\.$|\.\./.test(v)) return { ok: false, value: v, msg: "A username cannot start or end with a dot or have two dots in a row" };
  return { ok: true, value: v, msg: "" };
}

/* Google / GitHub sign-ups have no Instagram field, so a brand-new account is stopped here until it is filled in. Nothing is saved before that. */
async function efShowInstagramGate(user, fallbackName) {
  /* Make sure there really is no profile row yet (a slow network must never show this to an existing member or overwrite their name). */
  try {
    const chk = await efSupabase.from("profiles").select("id").eq("id", user.id).maybeSingle();
    if (chk.error || chk.data) return;
  } catch (e) { return; }
  if (!currentUser || currentUser.id !== user.id) return;
  let box = document.getElementById("igGate");
  if (!box) {
    box = document.createElement("div");
    box.id = "igGate";
    box.className = "modal show ig-gate";
    box.setAttribute("role", "dialog");
    box.setAttribute("aria-modal", "true");
    box.setAttribute("aria-label", "Add your Instagram ID");
    box.innerHTML = '<div class="ig-card"><h2>One last step</h2><p>Add your Instagram ID to finish setting up your account. It is required for every EliteFounders member.</p>' +
      '<label class="ig-field" for="igGateInput"><span aria-hidden="true">@</span><input id="igGateInput" type="text" inputmode="text" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="60" placeholder="your_username" aria-required="true"></label>' +
      '<p class="ig-err" id="igGateErr" role="alert" hidden></p>' +
      '<button type="button" class="btn primary ig-save" id="igGateSave">Finish setup</button>' +
      '<button type="button" class="ig-out" id="igGateOut">Sign out</button></div>';
    document.body.appendChild(box);
  }
  box.classList.add("show");
  const input = document.getElementById("igGateInput"), err = document.getElementById("igGateErr"), save = document.getElementById("igGateSave");
  const fail = (m) => { err.textContent = m; err.hidden = false; input.classList.add("is-bad"); };
  input.oninput = () => { err.hidden = true; input.classList.remove("is-bad"); };
  input.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); save.click(); } };
  document.getElementById("igGateOut").onclick = async () => { box.classList.remove("show"); try { await signOutUser(); } catch (e) {} };
  save.onclick = async () => {
    const r = efValidateInstagram(input.value);
    if (!r.ok) { fail(r.msg); input.focus(); return; }
    save.disabled = true; save.textContent = "Saving...";
    try {
      const { error } = await efSupabase.from("profiles").upsert({ id: user.id, name: fallbackName, instagram: r.value, updated_at: new Date().toISOString() }, { onConflict: "id" });
      if (error) { fail("Could not save: " + (error.message || "please try again")); return; }
      box.classList.remove("show");
      try { localStorage.setItem("ef_show_guide", "1"); } catch (e) {}
      await loadCurrentProfile();
      await loadPeopleFromDatabase("");
      updateAuthUI();
    } finally { save.disabled = false; save.textContent = "Finish setup"; }
  };
  setTimeout(() => { try { input.focus(); } catch (e) {} }, 120);
}

function normalizeInstagram(v) {
  const s = String(v || "").trim();
  if (!s) return "";
  if (/^https?:\/\//i.test(s)) return s;
  return "https://instagram.com/" + s.replace(/^@/, "");
}

async function computeAutoVerified(profileId) {
  if (!requireSupabase() || !profileId) return false;

  try {
    const [l, p, i] = await Promise.all([
      efSupabase.from("launches").select("id", { count: "exact", head: true }).eq("profile_id", profileId),
      efSupabase.from("projects").select("id", { count: "exact", head: true }).eq("profile_id", profileId),
      efSupabase.from("ideas").select("id", { count: "exact", head: true }).eq("profile_id", profileId)
    ]);
    return (l.count || 0) >= 20 && (p.count || 0) >= 20 && (i.count || 0) >= 10;
  } catch (e) {
    console.error("Badge eligibility check failed", e);
    return false;
  }
}

async function computeLikesReceived(profileId) {
  if (!requireSupabase() || !profileId) return 0;
  const [postsRes, ideasRes, startupsRes, toolsRes, launchesRes] = await Promise.all([
    efSupabase.from("posts").select("id").eq("profile_id", profileId),
    efSupabase.from("ideas").select("id").eq("profile_id", profileId),
    efSupabase.from("startup_news").select("id").eq("profile_id", profileId),
    efSupabase.from("tools").select("id").eq("profile_id", profileId),
    efSupabase.from("launches").select("id").eq("profile_id", profileId)
  ]);
  const allIds = [...(postsRes.data || []), ...(ideasRes.data || []), ...(startupsRes.data || []), ...(toolsRes.data || []), ...(launchesRes.data || [])].map(x => x.id);
  if (!allIds.length) return 0;
  const { count } = await efSupabase.from("likes").select("id", { count: "exact", head: true }).in("post_id", allIds);
  return count || 0;
}

async function attachLikesToItems(items, type) {
  if (!items.length) return;
  const ids = items.map(x => x.id);
  const { data } = await efSupabase.from("likes").select("post_id,profile_id").eq("post_type", type).in("post_id", ids);
  const counts = {}; const mine = new Set();
  (data || []).forEach(l => { counts[l.post_id] = (counts[l.post_id] || 0) + 1; if (currentUser && l.profile_id === currentUser.id) mine.add(l.post_id); });
  items.forEach(x => { x.like_count = counts[x.id] || 0; x.liked_by_me = mine.has(x.id); });
}

function emptyTabState(tab, isOwn) {
  const label = tab === "posts" ? "posts" : tab === "projects" ? "projects" : tab === "ideas" ? "ideas" : tab === "launches" ? "launches" : "liked items";
  const cta = (isOwn && tab === "posts") ? `<div style="margin-top:12px"><button class="btn primary small" data-action="openPost">+ Create Your First Post</button></div>` : "";
  return `<div class="empty" style="grid-column:1/-1">No ${label} yet.${cta}</div>`;
}

// Only the newest profile / tab request may paint the screen, so a slow answer for a profile you opened earlier can never overwrite the one you are looking at now.
let efProfileSeq = 0;
let efProfileTabSeq = 0;

function efResetProfileView() {
  const text = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
  const name = document.getElementById("profileName");
  if (name) name.textContent = "Loading…";
  ["profileHandle", "profileTagline", "profileHeadline"].forEach(id => text(id, ""));
  ["statProjects", "statFollowers", "statFollowing", "statLikes"].forEach(id => text(id, "–"));
  ["profilePhoto", "profileMetaRow", "profileConnect"].forEach(id => { const el = document.getElementById(id); if (el) el.innerHTML = ""; });
  const cover = document.getElementById("profileCover");
  if (cover) cover.style.backgroundImage = "";
  ["followActionWrap", "profileActionsTop"].forEach(id => { const el = document.getElementById(id); if (el) el.style.display = "none"; });
  const box = document.getElementById("profileBox");
  if (box) box.dataset.profileId = "";
  const tabs = document.getElementById("profileTabContent");
  if (tabs) tabs.innerHTML = `<div class="profile-empty">Loading…</div>`;
}

async function renderProfileTab(profileId, isOwn, tab) {
  if (!requireSupabase() || !profileId) return;
  const realWrap = document.getElementById("profileTabContent");
  if (!realWrap) return;
  const tabSeq = ++efProfileTabSeq;
  // Writes from an older request (another tab or another person) are dropped.
  const wrap = {
    get innerHTML() { return realWrap.innerHTML; },
    set innerHTML(html) {
      const box = document.getElementById("profileBox");
      if (tabSeq !== efProfileTabSeq) return;
      if (box && box.dataset.profileId && String(box.dataset.profileId) !== String(profileId)) return;
      realWrap.innerHTML = html;
    }
  };
  wrap.innerHTML = `<div class="profile-empty">Loading…</div>`;
  if (tab === "posts") {
    const { data } = await efSupabase.from("posts").select("*, profiles!posts_profile_id_fkey(name,avatar_url)").or("profile_id.eq." + profileId + ",collaborator_id.eq." + profileId).order("created_at", { ascending: false });
    const items = (data || []).map(p => ({ id: p.id, image_url: p.image_url, caption: p.caption || "", person: p.profiles?.name || "Community member", avatar_url: p.profiles?.avatar_url || null, profile_id: p.profile_id, ...(window.efLinks ? window.efLinks.fields(p) : {}) }));
    await attachLikesToItems(items, "post");
    wrap.innerHTML = items.length ? items.map(postCard).join("") : emptyTabState("posts", isOwn);
  } else if (tab === "projects") {
    const { data } = await efSupabase.from("projects").select("title,url,tags,status,icon").eq("profile_id", profileId).order("created_at", { ascending: true });
    wrap.innerHTML = (data && data.length) ? data.map(projectItemPro).join("") : emptyTabState("projects", isOwn);
  } else if (tab === "ideas") {
    const { data } = await efSupabase.from("ideas").select("*, profiles(name)").eq("profile_id", profileId).order("created_at", { ascending: false });
    const items = (data || []).map(i => ({ id: i.id, title: i.title, text: i.description || "", person: i.profiles?.name || "Community member", type: i.category, category: i.category, skills: i.skills || "", profile_id: i.profile_id, ...(window.efLinks ? window.efLinks.fields(i) : {}) }));
    await attachLikesToItems(items, "idea");
    wrap.innerHTML = items.length ? items.map(ideaCard).join("") : emptyTabState("ideas", isOwn);
  } else if (tab === "launches") {
    const { data } = await efSupabase.from("launches").select("*").eq("profile_id", profileId).order("created_at", { ascending: false });
    const items = (data || []).map(l => ({ id: l.id, title: l.title, text: l.discription || "", person: (dbPeople.find(p => p.id === l.profile_id) || {}).name || (currentUser && l.profile_id === currentUser.id ? (document.getElementById("profileName")?.firstChild?.textContent || "").trim() : "") || "", category: l.category, url: l.url, image_url: l.image_url, profile_id: l.profile_id, ...(window.efLinks ? window.efLinks.fields(l) : {}) }));
    await attachLikesToItems(items, "launch");
    wrap.innerHTML = items.length ? items.map(launchCard).join("") : emptyTabState("launches", isOwn);
  } else if (tab === "liked") {
    if (!currentUser || profileId !== currentUser.id) { wrap.innerHTML = `<div class="profile-empty">Only visible on your own profile.</div>`; return; }
    const { data } = await efSupabase.from("likes").select("post_type,post_id").eq("profile_id", currentUser.id);
    wrap.innerHTML = (data && data.length) ? `<div class="profile-empty">You've liked ${data.length} item${data.length === 1 ? "" : "s"}. Browse Explore to see them.</div>` : emptyTabState("liked", isOwn);
  }
}

async function uploadCoverPhotoFromInput(e) {
  let file = e.target.files?.[0];
  if (!file || !currentUser) return;
  toast("Uploading cover photo...");
  file = await efShrinkImage(file, 1600);
  const ext = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "");
  const path = `${currentUser.id}/cover/${Date.now()}.${ext || "jpg"}`;
  const { error } = await efSupabase.storage.from("avatars").upload(path, file, { upsert: true, contentType: file.type || "image/jpeg" });
  if (error) { toast("Cover upload failed: " + error.message); return }
  const { data } = efSupabase.storage.from("avatars").getPublicUrl(path);
  await efSupabase.from("profiles").update({ cover_url: data.publicUrl }).eq("id", currentUser.id);
  toast("Cover photo updated");
  await loadCurrentProfile();
}

// ---- Follow system ----

async function getFollowInfo(profileId) {
  if (!requireSupabase() || !profileId) {
    return { followers: 0, following: 0, isFollowing: false };
  }

  const [followersRes, followingRes, meRes] = await Promise.all([
    efSupabase.from("follows")
      .select("follower_id", { count: "exact", head: true })
      .eq("following_id", profileId),
    efSupabase.from("follows")
      .select("following_id", { count: "exact", head: true })
      .eq("follower_id", profileId),
    currentUser
      ? efSupabase.from("follows")
          .select("follower_id")
          .eq("follower_id", currentUser.id)
          .eq("following_id", profileId)
          .maybeSingle()
      : Promise.resolve({ data: null })
  ]);

  return {
    followers: followersRes.count || 0,
    following: followingRes.count || 0,
    isFollowing: !!meRes.data
  };
}

/* New follower -> a "follow" row in the other person's Notifications. Best effort: it never blocks or breaks following.
   Remembered on this phone, so following / unfollowing / following again does not send the same person many alerts. */
async function efNotifyFollow(targetId) {
  try {
    if (!currentUser || !targetId || targetId === currentUser.id) return;
    const key = "ef_follow_notified_" + currentUser.id;
    let done = [];
    try { done = JSON.parse(localStorage.getItem(key) || "[]"); } catch (_) { done = []; }
    if (!Array.isArray(done)) done = [];
    if (done.indexOf(targetId) !== -1) return;
    const { error } = await efSupabase.from("notifications").insert({
      recipient_id: targetId,
      actor_id: currentUser.id,
      type: "follow",
      preview: null
    });
    if (error) { console.warn("Follow notification not saved:", error.message); return; }
    done.push(targetId);
    try { localStorage.setItem(key, JSON.stringify(done.slice(-500))); } catch (_) {}
  } catch (_e) {}
}

async function toggleFollow(profileId) {
  if (!requireSupabase()) return;
  if (toggleFollow._busy) return;
  toggleFollow._busy = true;
  setTimeout(() => (toggleFollow._busy = false), 800);

  if (!currentUser) {
    toast("Please sign in to follow");
    openLogin();
    return;
  }

  if (profileId === currentUser.id) {
    toast("You can't follow yourself");
    return;
  }

  const { data: existing } = await efSupabase.from("follows")
    .select("follower_id")
    .eq("follower_id", currentUser.id)
    .eq("following_id", profileId)
    .maybeSingle();

  if (existing) {
    const { error } = await efSupabase.from("follows")
      .delete()
      .eq("follower_id", currentUser.id)
      .eq("following_id", profileId);

    if (error) {
      toast("Could not unfollow: " + error.message);
      return;
    }
  } else {
    const { error } = await efSupabase.from("follows").insert({
      follower_id: currentUser.id,
      following_id: profileId
    });

    if (error) {
      toast("Could not follow: " + error.message);
      return;
    }
    efNotifyFollow(profileId);   // best effort: the person sees "started following you" in Notifications and as a phone alert
  }

  const btn = document.getElementById("followBtn");
  if (btn) {
    btn.classList.add("anim-swap");
    setTimeout(() => btn.classList.remove("anim-swap"), 350);
  }

  await viewProfile(profileId);
}

function projectItemPro(p) {
  const tags = (p.tags || "").split(",").map(t => t.trim()).filter(Boolean);
  const status = p.status || "Building";
  const statusClass = status.toLowerCase() === "launched" ? "status-launched" : "";
  const safeUrl = normalizeUrl(p.url);

  return `<div class="project-item-pro"><div class="project-icon-box">${escapeHtml(p.icon || "◆")}</div><div class="project-item-body"><h4>${escapeHtml(p.title || "Untitled project")}</h4>${tags.length ? `<div class="tag-row">${tags.map(t => `<span class="tag-pill">${escapeHtml(t)}</span>`).join("")}</div>` : ""}</div><div class="project-item-actions"><span class="status-pill ${statusClass}">${escapeHtml(status)}</span>${safeUrl ? `<a class="ef-cta ef-cta-sm" href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer"><span>${escapeHtml(window.efLinks ? window.efLinks.labelFor("project") : "Visit project")}</span></a>` : ""}</div></div>`;
}

/* only your own profile cards open Edit profile */
function efOwnCards(own) {
  ["highlightOffer", "highlightLooking", "highlightBio"].forEach(k => {
    const c = document.getElementById(k)?.closest(".highlight-card");
    if (c) own ? c.setAttribute("data-action", "editProfile") : c.removeAttribute("data-action");
  });
}
function renderProfile(p, isOwn = true) {
  document.getElementById("profileName").innerHTML = escapeHtml(p.name || "Your Founder Profile") + (p.verified ? ` <span class="verified-badge">${efIcon("check",12)}</span>` : "");
  document.getElementById("profileHandle").textContent = "@" + (p.name || "founder").toLowerCase().replace(/[^a-z0-9]+/g, "");
  document.getElementById("profileTagline").textContent = p.tagline || "";
  document.getElementById("profileHeadline").textContent = p.bio || "Add a short bio so people know what you're building.";
  document.getElementById("profileHeadline").classList.toggle("profile-empty", !p.bio);
  document.getElementById("profilePhoto").innerHTML = p.avatar_url
    ? `<img src="${escapeHtml(p.avatar_url)}" alt="${escapeHtml(p.name || "Profile photo")}">`
    : `<span>${(p.name || "EF").split(/\s+/).map(x => x[0]).join("").slice(0, 2).toUpperCase()}</span>`;

  const cover = document.getElementById("profileCover");
  if (cover) cover.style.backgroundImage = p.cover_url ? `url(${JSON.stringify(p.cover_url).slice(1, -1)})` : "";
  const coverBtn = document.getElementById("coverUploadBtn");
  if (coverBtn) coverBtn.style.display = (isOwn && currentUser) ? "" : "none";

  const metaRow = document.getElementById("profileMetaRow");
  if (metaRow) {
    const parts = [];
    if (p.location) parts.push(`${efIcon("pin",14)} ${escapeHtml(p.location)}`);
    parts.push(`${efIcon("calendar",14)} Joined ${p.created_at ? new Date(p.created_at).toLocaleDateString(undefined, { month: "short", year: "numeric" }) : "—"}`);
    metaRow.innerHTML = parts.join(" &nbsp;·&nbsp; ");
  }

  const connectWrap = document.getElementById("profileConnect");
  if (connectWrap) {
    const links = [];
    if (p.contact_email) links.push(`<a class="btn small" href="mailto:${escapeHtml(p.contact_email)}"><span class="brand-ico ico-email"><svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/></svg></span>Email</a>`);
    if (p.instagram) links.push(`<a class="btn small" href="${escapeHtml(normalizeInstagram(p.instagram))}" target="_blank" rel="noopener"><span class="brand-ico ico-instagram"><svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.5" cy="6.5" r="1" fill="#fff" stroke="none"/></svg></span>Instagram</a>`);
    // Share profile sits right next to the contact links (works for your own profile and anyone you view).
    if (p.id) links.push(`<button type="button" class="btn small" data-ef="share-profile" data-profile-id="${escapeHtml(p.id)}"><span class="brand-ico ico-share"><svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/></svg></span>Share profile</button>`);
    connectWrap.innerHTML = links.length ? links.join("") : "";
  }

  // Badge counts are now owned by badges.js (global, realtime).

  document.getElementById("statProjects").textContent = (p.projects || []).length;
  document.getElementById("statFollowers").textContent = p.followers_count || 0;
  document.getElementById("statFollowing").textContent = p.following_count || 0;
  document.getElementById("statLikes").textContent = p.likes_received || 0;

  document.getElementById("highlightOffer").innerHTML = efTagChips(p.offer) || "Add your skills, experience or resources.";
  document.getElementById("highlightOffer").classList.toggle("profile-empty", !p.offer);
  document.getElementById("highlightLooking").innerHTML = efTagChips(p.looking_for) || "Add the people, skills or opportunities you want.";
  document.getElementById("highlightLooking").classList.toggle("profile-empty", !p.looking_for);
  efOwnCards(isOwn || !!(currentUser && p.id === currentUser.id));
  document.getElementById("highlightBio").textContent = p.bio || "Add a short bio.";
  document.getElementById("highlightBio").classList.toggle("profile-empty", !p.bio);

  const projects = p.projects || [];
  const building = [...projects].reverse().find(x => (x.status || "Building") === "Building");
  const buildingCard = document.getElementById("buildingCard");
  if (building) {
    buildingCard.style.display = "";
    document.getElementById("buildingTitle").textContent = building.title || "";
    const tagLine = (building.tags || "").split(",").map(t => t.trim()).filter(Boolean).join(" • ");
    document.getElementById("buildingDesc").textContent = tagLine || "";
    document.getElementById("buildingDesc").classList.toggle("profile-empty", !tagLine);
  } else {
    buildingCard.style.display = "none";
  }

  const actionsTop = document.getElementById("profileActionsTop");
  if (actionsTop) actionsTop.style.display = isOwn ? "" : "none";

  const followWrap = document.getElementById("followActionWrap");
  if (followWrap) {
    if (isOwn) { followWrap.style.display = "none"; }
    else {
      followWrap.style.display = "";
      const btn = document.getElementById("followBtn");
      btn.innerHTML = `<span class="btn-label">${p.is_following ? "Following" : "Follow"}</span>`;
      btn.classList.toggle("following-state", !!p.is_following);
      btn.dataset.profileId = p.id || "";
      const msgBtn = document.getElementById("messageBtn");
      if (msgBtn) msgBtn.dataset.profileId = p.id || "";
    }
  }

  const box = document.getElementById("profileBox");
  if (box) { box.dataset.profileId = p.id || ""; box.dataset.isOwn = isOwn ? "true" : "false"; }
  document.querySelectorAll(".profile-tab").forEach(b => b.classList.remove("active"));
  document.querySelector('.profile-tab[data-tab="posts"]')?.classList.add("active");
  if (p.id) renderProfileTab(p.id, isOwn, "posts");
}

/* Fills the profile page the moment a profile button is tapped, so the page switches at once and never shows the previous person.
   Only the name, photo and join date come from the already-loaded People list; everything else waits for the real data. */
function efProfileSkeleton(id) {
  const el = x => document.getElementById(x);
  const cached = (typeof dbPeople !== "undefined" && Array.isArray(dbPeople) && dbPeople.find(x => String(x.id) === String(id))) || null;
  const box = el("profileBox");
  if (box) { box.dataset.profileId = id; box.dataset.isOwn = "false"; }
  const name = cached ? cached.name : "";
  if (el("profileName")) el("profileName").innerHTML = escapeHtml(name) + (cached && cached.verified ? ` <span class="verified-badge">${efIcon("check",12)}</span>` : "");
  if (el("profileHandle")) el("profileHandle").textContent = cached ? (cached.handle || "") : "";
  if (el("profileTagline")) el("profileTagline").textContent = "";
  if (el("profileHeadline")) { el("profileHeadline").textContent = ""; el("profileHeadline").classList.remove("profile-empty"); }
  if (el("profilePhoto")) el("profilePhoto").innerHTML = cached && cached.avatar_url
    ? `<img src="${escapeHtml(cached.avatar_url)}" alt="${escapeHtml(name)}">`
    : `<span>${(name || "EF").split(/\s+/).map(w => w[0]).join("").slice(0, 2).toUpperCase()}</span>`;
  if (el("profileCover")) el("profileCover").style.backgroundImage = "";
  if (el("coverUploadBtn")) el("coverUploadBtn").style.display = "none";
  if (el("profileMetaRow")) el("profileMetaRow").innerHTML = "";
  if (el("profileConnect")) el("profileConnect").innerHTML = "";
  ["statProjects", "statFollowers", "statFollowing", "statLikes"].forEach(k => { if (el(k)) el(k).textContent = "–"; });
  efOwnCards(false);
  ["highlightOffer", "highlightLooking", "highlightBio"].forEach(k => { if (el(k)) { el(k).textContent = ""; el(k).classList.remove("profile-empty"); } });
  if (el("buildingCard")) el("buildingCard").style.display = "none";
  if (el("profileActionsTop")) el("profileActionsTop").style.display = "none";
  if (el("followActionWrap")) el("followActionWrap").style.display = "none";
  if (el("profileTabContent")) el("profileTabContent").innerHTML = `<div class="profile-empty">Loading…</div>`;
  document.querySelectorAll(".profile-tab").forEach(b => b.classList.remove("active"));
  document.querySelector('.profile-tab[data-tab="posts"]')?.classList.add("active");
}

async function viewProfile(id) {
  if (!requireSupabase() || !id) return;
  const seq = ++efProfileSeq;

  // 1) Go to the profile page immediately (before any request). Skipped when that same profile is already on screen (e.g. after Follow).
  const box = document.getElementById("profileBox");
  const here = !!(box && String(box.dataset.profileId || "") === String(id) && document.getElementById("profile")?.classList.contains("active"));
  if (!here) {
    efProfileSkeleton(id);
    showPage("profile");
  }

  // 2) Everything the page needs is asked for AT THE SAME TIME (before: profile, then projects, then follows, then likes, one after the other).
  const [profRes, projRes, followInfo, likesReceived] = await Promise.all([
    efSupabase.from("profiles").select("*").eq("id", id).maybeSingle(),
    efSupabase.from("projects").select("title,url,tags,status,icon").eq("profile_id", id).order("created_at", { ascending: true }),
    getFollowInfo(id),
    computeLikesReceived(id)
  ]);

  // The person opened another profile (or their own) while this one was loading: drop this answer.
  if (seq !== efProfileSeq) return;

  const data = profRes && profRes.data;
  if (!data || (profRes && profRes.error)) {
    const hl = document.getElementById("profileHeadline");
    if (hl) { hl.textContent = "This profile could not be loaded. Go back and try again."; hl.classList.add("profile-empty"); }
    toast("Profile could not be loaded", "error");
    return;
  }

  renderProfile(
    {
      ...data,
      id,
      verified: !!data.verified,
      projects: (projRes && projRes.data) || [],
      followers_count: followInfo.followers,
      following_count: followInfo.following,
      is_following: followInfo.isFollowing,
      likes_received: likesReceived
    },
    false
  );
}

async function loadCurrentProfile() {
  if (!requireSupabase() || !currentUser) return false;
  const seq = ++efProfileSeq;
  const uidNow = currentUser.id;

  /* All the pieces of your profile are asked for AT THE SAME TIME (before: one after the other, about six round trips in a row). */
  const [profRes, unreadRes, followInfo, likesReceived, projRes] = await Promise.all([
    efSupabase.from("profiles").select("*").eq("id", uidNow).maybeSingle(),
    efSupabase.from("notifications").select("id", { count: "exact", head: true }).eq("recipient_id", uidNow).eq("read", false),
    getFollowInfo(uidNow),
    computeLikesReceived(uidNow),
    efSupabase.from("projects").select("title,url,tags,status,icon").eq("profile_id", uidNow).order("created_at", { ascending: true })
  ]);

  const { data, error } = profRes;
  if (error) {
    console.error("Current profile load failed", error);
    return false;
  }
  const unreadCount = unreadRes && unreadRes.count;
  if (!currentUser) return !!data;

  if (!data) {
    if (seq !== efProfileSeq) return false;
    renderProfile(
      {
        id: currentUser.id,
        name: currentUser.user_metadata?.name || currentUser.email?.split("@")[0] || "Your Founder Profile",
        tagline: "",
        bio: "",
        offer: "",
        looking_for: "",
        avatar_url: null,
        projects: [],
        created_at: null,
        verified: false,
        unread_notifications: unreadCount || 0,
        followers_count: followInfo.followers,
        following_count: followInfo.following,
        is_following: false,
        likes_received: likesReceived
      },
      true
    );
    return false;
  }

  const projects = projRes && projRes.data;

  // A newer profile request (for example opening someone else's profile) is already running: do not paint over it.
  if (seq !== efProfileSeq || !currentUser) return true;

  /* remember a small copy so the next start can show your name, photo and counts at once (see js/fastboot.js) */
  try {
    localStorage.setItem("ef_me_v1", JSON.stringify({ uid: uidNow, ts: Date.now(), p: {
      name: data.name || "", tagline: data.tagline || "", bio: data.bio || "", avatar_url: data.avatar_url || "",
      projects: (projects || []).length, followers: followInfo.followers, following: followInfo.following, likes: likesReceived } }));
  } catch (e) {}

  renderProfile(
    {
      ...data,
      id: currentUser.id,
      verified: !!data.verified,
      unread_notifications: unreadCount || 0,
      projects: projects || [],
      followers_count: followInfo.followers,
      following_count: followInfo.following,
      is_following: false,
      likes_received: likesReceived
    },
    true
  );

  return true;
}

let efLastAuthUserId = null;

async function handleAuthState(user) {
  currentUser = user;
  efLastAuthUserId = user ? user.id : null;
  updateAuthUI();
  if (typeof efBadgesSync === "function") efBadgesSync(user);

  if (!user) {
    try { localStorage.removeItem("ef_me_v1"); if (typeof window.efClearMessageCache === "function") window.efClearMessageCache(); } catch (e) {}
    stopMessageBadgeUpdates();
    stopNotificationBadgeUpdates();
    renderProfile({
      name: "Your Founder Profile",
      tagline: "",
      bio: "Create an account to build your profile.",
      offer: "",
      looking_for: "",
      avatar_url: null,
      projects: [],
      created_at: null,
      verified: false,
      unread_notifications: 0,
      followers_count: 0,
      following_count: 0,
      is_following: false
    }, true);
    return;
  }

  startMessageBadgeUpdates();
  startNotificationBadgeUpdates();
  const hasProfile = await loadCurrentProfile();
  const pending = localStorage.getItem("elitefounders_pending_profile");

  if (pending && !hasProfile) {
    try {
      const parsed = JSON.parse(pending);
      editingProfile = true;
      document.getElementById("signupName").value = parsed.profile?.name || user.user_metadata?.name || "";
      document.getElementById("signupEmail").value = user.email || "";
      document.getElementById("signupPassword").value = "";
      document.getElementById("signupTagline").value = parsed.profile?.tagline || "";
      document.getElementById("signupInstagram").value = parsed.profile?.instagram || "";
      document.getElementById("signupContactEmail").value = parsed.profile?.contact_email || "";
      document.getElementById("signupBio").value = parsed.profile?.bio || "";
      document.getElementById("signupOffer").value = parsed.profile?.offer || "";
      document.getElementById("signupLooking").value = parsed.profile?.looking_for || "";

      document.getElementById("projectInputs").innerHTML = "";
      (parsed.projects?.length ? parsed.projects : [{}]).forEach(addProject);

      document.getElementById("setupAccount").classList.remove("active");
      document.getElementById("setupProfile").classList.add("active");
      document.getElementById("accountEmailField").style.display = "none";
      document.getElementById("signupTitle").textContent = "Finish your profile";
      document.getElementById("signupSub").textContent = "Complete the details the community sees.";
      document.getElementById("signupModal").classList.add("ef-edit-mode");
      document.getElementById("signupModal").classList.add("show");
    } catch (e) {
      console.error(e);
      localStorage.removeItem("elitefounders_pending_profile");
    }
  } else if (!hasProfile) {
    // User is authenticated (e.g. via Google or GitHub) but has never had a profiles row.
    // The Instagram ID is required, so the row is only created once it has been entered
    // (see efShowInstagramGate). RLS is untouched: a user still only writes their own row.
    const fallbackName =
      user.user_metadata?.full_name ||
      user.user_metadata?.name ||
      user.user_metadata?.user_name ||
      user.email?.split("@")[0] ||
      "Founder";
    efShowInstagramGate(user, fallbackName);
  }
}

async function initAuth() {
  if (!requireSupabase()) return;
  const { data } = await efSupabase.auth.getSession();
  const startUser = data.session?.user || null;
  /* A signed-in person is recognised right here; the profile / counts keep loading in the background instead of holding up the whole start-up. */
  const authDone = handleAuthState(startUser).catch(e => console.warn("EliteFounders auth state:", e && e.message));
  if (!startUser) await authDone;
  efSupabase.auth.onAuthStateChange((_event, session) => {
    // Supabase repeats SIGNED_IN / TOKEN_REFRESHED every time the tab comes back to the front.
    // For the same signed-in person that must not rebuild the profile page (it replaced the profile you were viewing).
    const nextId = session?.user?.id || null;
    if (nextId && nextId === efLastAuthUserId) { currentUser = session.user; return; }
    setTimeout(() => handleAuthState(session?.user || null), 0);
  });
}

function previewLaunchPhoto(e) {
  const file = e.target.files?.[0];
  if (!file) return;
  launchImageFile = file;
  const reader = new FileReader();
  reader.onload = () => {
    document.getElementById("launchPhotoPreview").innerHTML = `<img src="${reader.result}" alt="Product image">`;
  };
  reader.readAsDataURL(file);
}

function skipLaunchPhoto() {
  launchImageFile = null;
  document.getElementById("launchPhotoPreview").innerHTML = "Image";
  document.getElementById("launchImageInput").value = "";
}

async function uploadLaunchImage(userId, file) {
  if (!requireSupabase() || !file) return null;
  file = await efShrinkImage(file, 1600);
  const ext = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "");
  const path = `${userId}/launches/${Date.now()}.${ext || "jpg"}`;

  const { error } = await efSupabase.storage.from("avatars").upload(path, file, {
    upsert: true,
    contentType: file.type || "image/jpeg"
  });

  if (error) {
    toast("Image upload failed: " + error.message);
    return null;
  }
  const { data } = efSupabase.storage.from("avatars").getPublicUrl(path);
  return data.publicUrl;
}

// ---- Posts ----

function previewPostPhoto(e) {
  if (window.efPostMedia) return window.efPostMedia.pickPhotos(e);   /* one or several photos */
  const file = e.target.files?.[0];
  if (!file) return;
  postImageFile = file;
  const reader = new FileReader();
  reader.onload = () => {
    document.getElementById("postPhotoPreview").innerHTML = `<img src="${reader.result}" alt="Post photo">`;
  };
  reader.readAsDataURL(file);
}

async function uploadPostImage(userId, file) {
  if (!requireSupabase() || !file) return null;
  file = await efShrinkImage(file, 1600);
  const ext = (file.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "");
  const path = `${userId}/posts/${Date.now()}-${Math.random().toString(36).slice(2, 6)}.${ext || "jpg"}`;

  const { error } = await efSupabase.storage.from("avatars").upload(path, file, {
    upsert: true,
    contentType: file.type || "image/jpeg"
  });

  if (error) {
    throw new Error("Image upload failed: " + error.message);   // shown by submitPost in the same notification that said "Posting your update..."
  }
  const { data } = efSupabase.storage.from("avatars").getPublicUrl(path);
  return data.publicUrl;
}

/* Optional link + capsule button (js/update28.js). Nothing is added to the saved row unless the member filled something in.
   If the database has not had supabase/update28.sql run yet, the post is still saved without the link instead of failing. */
function efLinkCheck(type) { return window.efLinks && window.efLinks.check ? window.efLinks.check(type) : { ok: true, payload: {} }; }
async function efWithLinks(run, lk) {
  let res = await run(lk || {});
  if (res.error && lk && Object.keys(lk).length && /link_url|cta_enabled|cta_url|cta_label|video_url|video_meta|schema cache|column/i.test(res.error.message || "")) {
    res = await run({});
    if (!res.error) toast("Saved without the link, button or video. Run the latest supabase/*.sql once in Supabase to turn them on.");
  }
  return res;
}

function resetPostForm() {
  if (window.efReels) window.efReels.clear();
  if (window.efPostMedia) window.efPostMedia.reset();
  editingPostId = null;
  postImageFile = null;
  document.getElementById("postCaption").value = "";
  document.getElementById("postPhotoPreview").innerHTML = "Image";
  document.getElementById("postImageInput").value = "";
  document.querySelector("#postModal .modal-head b").textContent = "Create a post";
  document.querySelector('#postModal [data-action="submit-post"]').textContent = "Post";
}

function openEditPost(id) {
  const post = dbPosts.find(x => String(x.id) === String(id));
  if (!post) {
    toast("Post not found");
    return;
  }

  editingPostId = post.id;
  postImageFile = null;
  document.getElementById("postCaption").value = post.caption || "";
  document.getElementById("postPhotoPreview").innerHTML = post.image_url
    ? `<img src="${escapeHtml(post.image_url)}" alt="Post photo">`
    : "Image";
  document.getElementById("postImageInput").value = "";
  document.querySelector("#postModal .modal-head b").textContent = "Edit your post";
  document.querySelector('#postModal [data-action="submit-post"]').textContent = "Save changes";
  if (window.efPostMedia) window.efPostMedia.edit(post);
  document.getElementById("postModal").classList.add("show");
}

let efPostBusy = false;   // true while a post is being uploaded / saved: a second tap on Post does nothing

async function submitPost() {
  if (efPostBusy) return;
  if (!requireSupabase()) return;

  if (!currentUser) {
    toast("Please sign in to create a post");
    openLogin();
    return;
  }

  const caption = document.getElementById("postCaption").value.trim();
  const lkr = efLinkCheck("post");
  if (!lkr.ok) return;
  const lk = lkr.payload;
  let imageUrl = null;
  if (!editingPostId && window.efReels && window.efReels.pending()) return window.efReels.publish(caption, lk);

  if (editingPostId) {
    const existing = dbPosts.find(x => String(x.id) === String(editingPostId));
    imageUrl = existing?.image_url || null;
  }

  // UPDATE 34: a post with a video link needs no photo - the cover is made from the video automatically
  if (!postImageFile && !imageUrl && lk.video_url && window.efVideo && window.efVideo.autoThumb) {
    const coverBtn = document.querySelector('#postModal [data-action="submit-post"]');
    efPostBusy = true;
    if (coverBtn) { coverBtn.disabled = true; coverBtn.textContent = "Getting the cover..."; }
    try { postImageFile = await window.efVideo.autoThumb(lk.video_url); } catch (e) { postImageFile = null; }
    finally {
      efPostBusy = false;
      if (coverBtn) { coverBtn.disabled = false; coverBtn.textContent = editingPostId ? "Save changes" : "Post"; }
    }
  }

  if (!postImageFile && !imageUrl) {
    toast("Please choose a photo", "warning");
    return;
  }

  // From here on the post is really being published: lock the button and tell the person straight away,
  // BEFORE the photo upload or any database call starts.
  efPostBusy = true;
  const wasEdit = !!editingPostId, editId = editingPostId;
  const media = window.efPostMedia ? window.efPostMedia.begin(lk) : null;   /* inside the tap, so audio is allowed to run */
  if (window.efPostMedia && !media) { efPostBusy = false; return; }
  let saved = false;
  const submitBtn = document.querySelector('#postModal [data-action="submit-post"]');
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.textContent = postImageFile ? "Uploading..." : (wasEdit ? "Saving..." : "Posting...");
  }
  const note = window.efToast ? window.efToast.progress(wasEdit ? "Saving your changes..." : "Posting your update...") : null;
  const finish = (type, msg) => { if (note) note[type](msg); else toast(msg, type); };

  try {
    if (postImageFile) {
      try {
        const uploaded = await uploadPostImage(currentUser.id, postImageFile);
        if (uploaded) imageUrl = uploaded;
      } catch (upErr) {
        finish("error", (upErr && upErr.message) || "Image upload failed");
        return;
      }
      if (!imageUrl) { finish("error", "Image upload failed"); return; }
    }

    const extra = media ? await window.efPostMedia.upload(media, currentUser.id, wasEdit, t => { if (submitBtn) submitBtn.textContent = t; }) : {};
    if (submitBtn) submitBtn.textContent = wasEdit ? "Saving..." : "Posting...";

    let error;
    if (wasEdit) {
      ({ error } = await efWithLinks(x => efSupabase.from("posts")
        .update({ caption, image_url: imageUrl, ...x, ...extra })
        .eq("id", editId)
        .eq("profile_id", currentUser.id), lk));
    } else {
      ({ error } = await efWithLinks(x => efSupabase.from("posts").insert({
        profile_id: currentUser.id,
        caption,
        image_url: imageUrl,
        ...x,
        ...extra
      }), lk));
    }

    if (error) {
      finish("error", (wasEdit ? "Post could not be updated: " : "Post could not be published: ") + error.message);
      return;
    }

    if (!wasEdit && typeof window.efTrackFirstEvent === "function") {
      window.efTrackFirstEvent("first_post", currentUser.id);
    }
    saved = true;
    resetPostForm();
    closeModal("postModal");
    finish("success", wasEdit ? "Post updated" : "Posted");
    await loadCommunityData();
  } catch (err) {
    finish("error", (wasEdit ? "Post could not be updated: " : "Post could not be published: ") + ((err && err.message) || "network error"));
  } finally {
    efPostBusy = false;
    if (media) window.efPostMedia.end(media, !saved);   /* a failed post leaves no stray files behind */
    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = editingPostId ? "Save changes" : "Post";
    }
  }
}

async function deletePost(id) {
  if (!requireSupabase() || !currentUser) return;
  if (!(await window.efConfirm("Delete this post? This cannot be undone."))) return;

  const { error } = await efSupabase.from("posts")
    .delete()
    .eq("id", id)
    .eq("profile_id", currentUser.id);

  if (error) {
    toast("Post could not be deleted: " + error.message);
    return;
  }

  toast("Post deleted");
  await loadCommunityData();
}

function resetLaunchForm() {
  editingLaunchId = null;
  launchImageFile = null;
  document.getElementById("launchTitle").value = "";
  document.getElementById("launchCategory").value = "";
  document.getElementById("launchDescription").value = "";
  document.getElementById("launchUrl").value = "";
  document.getElementById("launchPhotoPreview").innerHTML = "Image";
  document.getElementById("launchImageInput").value = "";
  document.querySelector("#launchModal .modal-head b").textContent = "Launch your product";
  document.querySelector('#launchModal [data-action="submit-launch"]').textContent = "Publish launch";
}

function openEditLaunch(id) {
  const launch = dbLaunches.find(x => String(x.id) === String(id));
  if (!launch) {
    toast("Launch not found");
    return;
  }

  editingLaunchId = launch.id;
  launchImageFile = null;
  document.getElementById("launchTitle").value = launch.title || "";
  document.getElementById("launchCategory").value = launch.category || "";
  document.getElementById("launchDescription").value = launch.text || "";
  document.getElementById("launchUrl").value = launch.url || "";
  document.getElementById("launchPhotoPreview").innerHTML = launch.image_url
    ? `<img src="${escapeHtml(launch.image_url)}" alt="Product image">`
    : "Image";
  document.getElementById("launchImageInput").value = "";
  document.querySelector("#launchModal .modal-head b").textContent = "Edit your launch";
  document.querySelector('#launchModal [data-action="submit-launch"]').textContent = "Save changes";
  document.getElementById("launchModal").classList.add("show");
}

async function submitLaunch() {
  if (!requireSupabase()) return;
  if (!currentUser) {
    toast("Please sign in to launch a product");
    openLogin();
    return;
  }

  const title = document.getElementById("launchTitle").value.trim();
  const category = document.getElementById("launchCategory").value.trim();
  const description = document.getElementById("launchDescription").value.trim();
  const url = normalizeUrl(document.getElementById("launchUrl").value.trim());

  if (!title) {
    toast("Please enter a product name");
    return;
  }
  const lkr = efLinkCheck("launch");
  if (!lkr.ok) return;
  const lk = lkr.payload;

  let imageUrl = null;
  if (editingLaunchId) {
    const existing = dbLaunches.find(x => String(x.id) === String(editingLaunchId));
    imageUrl = existing?.image_url || null;
  }

  // UPDATE 34: a launch with a video link and no image gets its cover from the video automatically
  if (!launchImageFile && !imageUrl && lk.video_url && window.efVideo && window.efVideo.autoThumb) {
    try { launchImageFile = await window.efVideo.autoThumb(lk.video_url); } catch (e) { launchImageFile = null; }
  }

  if (launchImageFile) {
    const uploaded = await uploadLaunchImage(currentUser.id, launchImageFile);
    if (uploaded) imageUrl = uploaded;
  }

  let error;
  if (editingLaunchId) {
    ({ error } = await efWithLinks(x => efSupabase.from("launches").update({
      title,
      discription: description,
      category: category || "Launch",
      url,
      image_url: imageUrl,
      ...x
    }).eq("id", editingLaunchId).eq("profile_id", currentUser.id), lk));
  } else {
    ({ error } = await efWithLinks(x => efSupabase.from("launches").insert({
      profile_id: currentUser.id,
      title,
      discription: description,
      category: category || "Launch",
      url,
      image_url: imageUrl,
      ...x
    }), lk));
  }

  if (error) {
    toast((editingLaunchId ? "Launch could not be updated: " : "Launch could not be published: ") + error.message);
    return;
  }

  const wasEdit = !!editingLaunchId;
  resetLaunchForm();
  closeModal("launchModal");
  toast(wasEdit ? "Launch updated" : "Launch published");
  await loadCommunityData();
}

async function deleteLaunch(id) {
  if (!requireSupabase() || !currentUser) return;
  if (!(await window.efConfirm("Delete this launch? This cannot be undone."))) return;

  const { error } = await efSupabase.from("launches")
    .delete()
    .eq("id", id)
    .eq("profile_id", currentUser.id);

  if (error) {
    toast("Launch could not be deleted: " + error.message);
    return;
  }

  toast("Launch deleted");
  await loadCommunityData();
}

function resetIdeaForm() {
  editingIdeaId = null;
  if (window.efPostImg) efPostImg.reset("idea");
  document.getElementById("ideaTitle").value = "";
  document.getElementById("ideaCategory").value = "Idea";
  document.getElementById("ideaDescription").value = "";
  document.getElementById("ideaSkills").value = "";
  document.querySelector("#ideaModal .modal-head b").textContent = "Post an idea";
  document.querySelector('#ideaModal [data-action="submit-idea"]').textContent = "Post idea";
}

function openEditIdea(id) {
  const idea = dbIdeas.find(x => String(x.id) === String(id));
  if (!idea) {
    toast("Idea not found");
    return;
  }

  editingIdeaId = idea.id;
  if (window.efPostImg) efPostImg.show("idea", idea.image_url);
  document.getElementById("ideaTitle").value = idea.title || "";
  document.getElementById("ideaCategory").value = idea.category || "Idea";
  document.getElementById("ideaDescription").value = idea.text || "";
  document.getElementById("ideaSkills").value = idea.skills || "";
  document.querySelector("#ideaModal .modal-head b").textContent = "Edit your idea";
  document.querySelector('#ideaModal [data-action="submit-idea"]').textContent = "Save changes";
  document.getElementById("ideaModal").classList.add("show");
}

async function submitIdea() {
  if (!requireSupabase()) return;
  if (!currentUser) {
    toast("Please sign in to post an idea");
    openLogin();
    return;
  }

  const title = document.getElementById("ideaTitle").value.trim();
  const category = document.getElementById("ideaCategory").value;
  const description = document.getElementById("ideaDescription").value.trim();
  const skills = document.getElementById("ideaSkills").value.trim();

  if (!title) {
    toast("Please enter a title");
    return;
  }
  const lkr = efLinkCheck("idea");
  if (!lkr.ok) return;
  const imgp = window.efPostImg ? await efPostImg.payload("idea", currentUser.id) : {};
  if (imgp === null) return;
  const lk = { ...lkr.payload, ...imgp };

  let error;
  if (editingIdeaId) {
    ({ error } = await efWithLinks(x => efSupabase.from("ideas").update({
      title, description, category, skills, ...x
    }).eq("id", editingIdeaId).eq("profile_id", currentUser.id), lk));
  } else {
    ({ error } = await efWithLinks(x => efSupabase.from("ideas").insert({
      profile_id: currentUser.id, title, description, category, skills, ...x
    }), lk));
  }

  if (error) {
    toast((editingIdeaId ? "Idea could not be updated: " : "Idea could not be posted: ") + error.message);
    return;
  }

  const wasEdit = !!editingIdeaId;
  resetIdeaForm();
  closeModal("ideaModal");
  toast(wasEdit ? "Idea updated" : "Idea posted");
  await loadCommunityData();
}

async function deleteIdea(id) {
  if (!requireSupabase() || !currentUser) return;
  if (!(await window.efConfirm("Delete this idea? This cannot be undone."))) return;

  const { error } = await efSupabase.from("ideas")
    .delete()
    .eq("id", id)
    .eq("profile_id", currentUser.id);

  if (error) {
    toast("Idea could not be deleted: " + error.message);
    return;
  }
  toast("Idea deleted");
  await loadCommunityData();
}

function resetStartupForm() {
  editingStartupId = null;
  if (window.efPostImg) efPostImg.reset("startup");
  document.getElementById("startupTitle").value = "";
  document.getElementById("startupDescription").value = "";
  document.querySelector("#startupModal .modal-head b").textContent = "Share startup news";
  document.querySelector('#startupModal [data-action="submit-startup"]').textContent = "Post news";
}

function openEditStartup(id) {
  const s = dbStartups.find(x => String(x.id) === String(id));
  if (!s) {
    toast("Post not found");
    return;
  }

  editingStartupId = s.id;
  if (window.efPostImg) efPostImg.show("startup", s.image_url);
  document.getElementById("startupTitle").value = s.title || "";
  document.getElementById("startupDescription").value = s.text || "";
  document.querySelector("#startupModal .modal-head b").textContent = "Edit your post";
  document.querySelector('#startupModal [data-action="submit-startup"]').textContent = "Save changes";
  document.getElementById("startupModal").classList.add("show");
}

async function submitStartup() {
  if (!requireSupabase()) return;
  if (!currentUser) {
    toast("Please sign in to post startup news");
    openLogin();
    return;
  }

  const title = document.getElementById("startupTitle").value.trim();
  const description = document.getElementById("startupDescription").value.trim();
  if (!title) {
    toast("Please enter a title");
    return;
  }
  const lkr = efLinkCheck("news");
  if (!lkr.ok) return;
  const imgp = window.efPostImg ? await efPostImg.payload("startup", currentUser.id) : {};
  if (imgp === null) return;
  const lk = { ...lkr.payload, ...imgp };

  let error;
  if (editingStartupId) {
    ({ error } = await efWithLinks(x => efSupabase.from("startup_news").update({
      title, description, ...x
    }).eq("id", editingStartupId).eq("profile_id", currentUser.id), lk));
  } else {
    ({ error } = await efWithLinks(x => efSupabase.from("startup_news").insert({
      profile_id: currentUser.id, title, description, ...x
    }), lk));
  }

  if (error) {
    toast((editingStartupId ? "Post could not be updated: " : "Post could not be published: ") + error.message);
    return;
  }

  const wasEdit = !!editingStartupId;
  resetStartupForm();
  closeModal("startupModal");
  toast(wasEdit ? "Post updated" : "Posted");
  await loadCommunityData();
}

async function deleteStartup(id) {
  if (!requireSupabase() || !currentUser) return;
  if (!(await window.efConfirm("Delete this post? This cannot be undone."))) return;

  const { error } = await efSupabase.from("startup_news")
    .delete()
    .eq("id", id)
    .eq("profile_id", currentUser.id);

  if (error) {
    toast("Post could not be deleted: " + error.message);
    return;
  }
  toast("Post deleted");
  await loadCommunityData();
}

function resetToolForm() {
  editingToolId = null;
  if (window.efPostImg) efPostImg.reset("tool");
  document.getElementById("toolName").value = "";
  document.getElementById("toolCategory").value = "Productivity";
  document.getElementById("toolDescription").value = "";
  document.getElementById("toolUrl").value = "";
  document.querySelector("#toolModal .modal-head b").textContent = "Share a tool";
  document.querySelector('#toolModal [data-action="submit-tool"]').textContent = "Post tool";
}

function openEditTool(id) {
  const t = dbTools.find(x => String(x.id) === String(id));
  if (!t) {
    toast("Tool not found");
    return;
  }

  editingToolId = t.id;
  if (window.efPostImg) efPostImg.show("tool", t.image_url);
  document.getElementById("toolName").value = t.name || "";
  document.getElementById("toolCategory").value = t.category || "Productivity";
  document.getElementById("toolDescription").value = t.text || "";
  document.getElementById("toolUrl").value = t.url || "";
  document.querySelector("#toolModal .modal-head b").textContent = "Edit your tool";
  document.querySelector('#toolModal [data-action="submit-tool"]').textContent = "Save changes";
  document.getElementById("toolModal").classList.add("show");
}

async function submitTool() {
  if (!requireSupabase()) return;
  if (!currentUser) {
    toast("Please sign in to share a tool");
    openLogin();
    return;
  }

  const name = document.getElementById("toolName").value.trim();
  const category = document.getElementById("toolCategory").value;
  const description = document.getElementById("toolDescription").value.trim();
  const url = normalizeUrl(document.getElementById("toolUrl").value.trim());

  if (!name) {
    toast("Please enter a tool name");
    return;
  }
  const lkr = efLinkCheck("tool");
  if (!lkr.ok) return;
  const imgp = window.efPostImg ? await efPostImg.payload("tool", currentUser.id) : {};
  if (imgp === null) return;
  const lk = { ...lkr.payload, ...imgp };

  let error;
  if (editingToolId) {
    ({ error } = await efWithLinks(x => efSupabase.from("tools").update({
      name, category, description, url, ...x
    }).eq("id", editingToolId).eq("profile_id", currentUser.id), lk));
  } else {
    ({ error } = await efWithLinks(x => efSupabase.from("tools").insert({
      profile_id: currentUser.id, name, category, description, url, ...x
    }), lk));
  }

  if (error) {
    toast((editingToolId ? "Tool could not be updated: " : "Tool could not be posted: ") + error.message);
    return;
  }

  const wasEdit = !!editingToolId;
  resetToolForm();
  closeModal("toolModal");
  toast(wasEdit ? "Tool updated" : "Tool posted");
  await loadCommunityData();
}

async function deleteTool(id) {
  if (!requireSupabase() || !currentUser) return;
  if (!(await window.efConfirm("Delete this tool? This cannot be undone."))) return;

  const { error } = await efSupabase.from("tools")
    .delete()
    .eq("id", id)
    .eq("profile_id", currentUser.id);

  if (error) {
    toast("Tool could not be deleted: " + error.message);
    return;
  }
  toast("Tool deleted");
  await loadCommunityData();
}

// ---- Likes ----

async function toggleLike(type, id) {
  if (!requireSupabase()) return;
  if (toggleLike._busy) return;
  toggleLike._busy = true;
  setTimeout(() => (toggleLike._busy = false), 800);

  if (!currentUser) {
    toast("Please sign in to like posts");
    openLogin();
    return;
  }

  /* Instant feedback: flip the heart and count right away, no full-screen reload. */
  const wasLiked = likeStateOf(type, id);
  applyLikeUI(type, id, !wasLiked);

  let existing = null;
  try {
    const r0 = await efSupabase.from("likes")
      .select("id")
      .eq("post_type", type)
      .eq("post_id", id)
      .eq("profile_id", currentUser.id)
      .maybeSingle();
    existing = r0.data;
  } catch (e) { applyLikeUI(type, id, wasLiked); toast("Could not update your like. Please try again."); return; }

  if (existing) {
    const rd = await efSupabase.from("likes").delete().eq("id", existing.id);
    if (rd && rd.error) { applyLikeUI(type, id, true); toast("Could not update your like. Please try again."); return; }
    if (!wasLiked) applyLikeUI(type, id, false);
  } else {
    const { error } = await efSupabase.from("likes").insert({
      post_type: type,
      post_id: id,
      profile_id: currentUser.id
    });

    if (error) { applyLikeUI(type, id, false); toast("Could not update your like. Please try again."); return; }
    if (wasLiked) applyLikeUI(type, id, true);
    if (!error) {
      const owner = findPostOwner(type, id);
      if (owner && owner !== currentUser.id) {
        await efSupabase.from("notifications").insert({
          recipient_id: owner,
          actor_id: currentUser.id,
          type: "like",
          post_type: type,
          post_id: id,
          preview: null
        });
      }
    }
  }
}

function likeArrayFor(type) {
  return type === "post" ? dbPosts : type === "idea" ? dbIdeas : type === "startup" ? dbStartups : type === "tool" ? dbTools : type === "launch" ? dbLaunches : [];
}
function likeStateOf(type, id) {
  const item = likeArrayFor(type).find(x => String(x.id) === String(id));
  if (item && typeof item.liked_by_me === "boolean") return item.liked_by_me;
  const btn = document.querySelector(`.like-btn[data-post-type="${type}"][data-post-id="${id}"]`);
  return !!(btn && btn.querySelector('svg[fill="currentColor"]'));
}
/* Sets the liked state everywhere that item is on screen (Home, Explore, preview) and in memory. */
function applyLikeUI(type, id, liked) {
  const item = likeArrayFor(type).find(x => String(x.id) === String(id));
  let count = 0;
  if (item) {
    const was = !!item.liked_by_me;
    count = Math.max(0, (Number(item.like_count) || 0) + (liked === was ? 0 : liked ? 1 : -1));
    item.liked_by_me = liked; item.like_count = count;
  }
  document.querySelectorAll(`.like-btn[data-post-type="${type}"][data-post-id="${id}"]`).forEach(btn => {
    const span = btn.querySelector("span");
    const n = item ? count : Math.max(0, (parseInt(span ? span.textContent : "0", 10) || 0) + (liked === !!btn.querySelector('svg[fill="currentColor"]') ? 0 : liked ? 1 : -1));
    btn.innerHTML = efIcon("heart", 16, liked) + " <span>" + n + "</span>";
  });
}

// ---- Comments ----

function findCommentsWrap(trigger, type, id) {
  // The same content can appear on Home and Explore, so IDs may repeat.
  // Resolve the comments panel inside the card that was actually clicked.
  const card = trigger?.closest?.(".card");
  if (card) {
    const local = card.querySelector(".comments-section");
    if (local) return local;
  }
  return document.getElementById(`comments-${type}-${id}`);
}

async function toggleComments(type, id, btn) {
  const wrap = findCommentsWrap(btn, type, id);
  if (!wrap) {
    toast("Comments panel could not be found. Please refresh and try again.");
    return;
  }
  const isHidden = getComputedStyle(wrap).display === "none";
  if (isHidden) {
    wrap.style.display = "grid";
    await loadComments(type, id, wrap);
    revealCommentsPanel(wrap);
  } else {
    wrap.style.display = "none";
  }
}

function ensureVisible(target) {
  // Smoothly scroll the page just enough that `target` sits between the sticky header
  // and the floating tab bar (scrollIntoView margins are unreliable inside the card rails).
  if (!target) return;
  requestAnimationFrame(() => {
    const r = target.getBoundingClientRect();
    const tab = document.getElementById("efLiquidTabbar");
    const tabVisible = tab && getComputedStyle(tab).display !== "none";
    const bottomLimit = (tabVisible ? tab.getBoundingClientRect().top : window.innerHeight) - 12;
    const header = document.querySelector(".topbar");
    const topLimit = (header ? header.getBoundingClientRect().bottom : 0) + 8;
    let delta = 0;
    if (r.bottom > bottomLimit) delta = r.bottom - bottomLimit;
    if (r.top - delta < topLimit) delta = r.top - topLimit;
    if (Math.abs(delta) > 1) window.scrollBy({ top: delta, behavior: "smooth" });
  });
}

function revealCommentsPanel(target) {
  ensureVisible(target);
}

function formatCommentText(text, knownNames) {
  // Highlights a leading "@Name" mention (created by Reply) without changing what is stored.
  const raw = String(text || "");
  if (raw.charAt(0) === "@") {
    const match = [...knownNames]
      .filter(n => n && raw.startsWith("@" + n))
      .sort((a, b) => b.length - a.length)[0];
    if (match) {
      return { html: `<span class="comment-mention">${escapeHtml("@" + match)}</span>${escapeHtml(raw.slice(match.length + 1))}`, isReply: true };
    }
  }
  return { html: escapeHtml(raw), isReply: false };
}

function startCommentReply(trigger, wrap) {
  const input = wrap?.querySelector(".comment-input");
  if (!input) {
    toast("Sign in to reply to comments.");
    return;
  }
  const name = trigger.dataset.replyName || "Community member";
  const mention = `@${name} `;
  // Drop any earlier mention that Reply added, then put the new one first.
  const previous = wrap.dataset.replyMention || "";
  let value = input.value;
  if (previous && value.startsWith(previous)) value = value.slice(previous.length);
  input.value = mention + value;
  wrap.dataset.replyMention = mention;
  wrap.dataset.replyToId = trigger.dataset.replyProfileId || "";
  const bar = wrap.querySelector(".comment-reply-bar");
  if (bar) {
    const label = bar.querySelector("b");
    if (label) label.textContent = name;
    bar.hidden = false;
  }
  try { input.focus({ preventScroll: true }); } catch (_e) { input.focus(); }
  const end = input.value.length;
  try { input.setSelectionRange(end, end); } catch (_e) {}
  ensureVisible(wrap.querySelector(".comment-input-row") || input);
}

function cancelCommentReply(wrap) {
  if (!wrap) return;
  const input = wrap.querySelector(".comment-input");
  const mention = wrap.dataset.replyMention || "";
  if (input && mention && input.value.startsWith(mention)) input.value = input.value.slice(mention.length);
  delete wrap.dataset.replyMention;
  delete wrap.dataset.replyToId;
  const bar = wrap.querySelector(".comment-reply-bar");
  if (bar) bar.hidden = true;
  input?.focus?.({ preventScroll: true });
}

async function loadComments(type, id, wrap) {
  if (!requireSupabase()) return;
  wrap.innerHTML = `<div class="comment-skeleton" aria-label="Loading comments"><span></span><span></span><span></span></div>`;

  const { data, error } = await efSupabase.from("comments")
    .select("*, profiles(name)")
    .eq("post_type", type)
    .eq("post_id", id)
    .order("created_at", { ascending: true });

  if (error) {
    wrap.innerHTML = `<div class="profile-empty">Could not load comments.</div>`;
    return;
  }

  const knownNames = new Set((data || []).map(c => c.profiles?.name).filter(Boolean));
  const list = (data || []).map(c => {
    const isOwn = currentUser && c.profile_id === currentUser.id;
    const commentName=c.profiles?.name || "Community member";
    const body = formatCommentText(c.text, knownNames);
    return `<div class="comment-item${body.isReply ? " is-reply" : ""}"><strong>${escapeHtml(commentName)}</strong><p>${body.html}</p><div class="comment-actions"><button class="text-link" data-action="reply-comment" data-reply-name="${escapeHtml(commentName)}" data-reply-profile-id="${escapeHtml(c.profile_id || "")}" data-post-type="${escapeHtml(type)}" data-post-id="${escapeHtml(id)}" style="font-size:11px">Reply</button>${isOwn ? `<button class="text-link" data-action="delete-comment" data-comment-id="${escapeHtml(c.id)}" data-post-type="${escapeHtml(type)}" data-post-id="${escapeHtml(id)}" style="color:#b3413c;font-size:11px">Delete</button>` : ""}</div></div>`;
  }).join("") || `<div class="profile-empty">No comments yet.</div>`;

  const inputRow = currentUser
    ? `<div class="comment-reply-bar" hidden><span>Replying to <b></b></span><button type="button" class="text-link" data-action="cancel-reply" aria-label="Cancel reply">${efIcon("x",14)}</button></div><div class="comment-input-row"><input class="comment-input" placeholder="Write a comment..."><button class="btn small" data-action="submit-comment" data-post-type="${type}" data-post-id="${id}">Post</button></div>`
    : `<div class="profile-empty">Sign in to comment.</div>`;

  delete wrap.dataset.replyMention;
  delete wrap.dataset.replyToId;
  wrap.innerHTML = `<div class="comment-list">${list}</div>${inputRow}`;
}

async function submitComment(type, id, wrap) {
  if (!requireSupabase()) return;
  if (!currentUser) {
    toast("Please sign in to comment");
    openLogin();
    return;
  }

  const input = wrap.querySelector(".comment-input");
  const text = input.value.trim();
  if (!text) return;
  const replyToId = wrap.dataset.replyToId || "";

  const { error } = await efSupabase.from("comments").insert({
    post_type: type,
    post_id: id,
    profile_id: currentUser.id,
    text
  });

  if (error) {
    toast("Comment could not be posted: " + error.message);
    return;
  }

  const owner = findPostOwner(type, id);
  if (replyToId && replyToId !== currentUser.id && replyToId !== owner) {
    // Best effort: tell the person being replied to. Never blocks the comment itself.
    try {
      await efSupabase.from("notifications").insert({
        recipient_id: replyToId,
        actor_id: currentUser.id,
        type: "reply",
        post_type: type,
        post_id: id,
        preview: text.slice(0, 80)
      });
    } catch (_e) {}
  }
  if (owner && owner !== currentUser.id) {
    await efSupabase.from("notifications").insert({
      recipient_id: owner,
      actor_id: currentUser.id,
      type: "comment",
      post_type: type,
      post_id: id,
      preview: text.slice(0, 80)
    });
  }

  await loadComments(type, id, wrap);
  const listEl = wrap.querySelector(".comment-list");
  if (listEl) listEl.scrollTop = listEl.scrollHeight;
}

async function deleteComment(commentId, type, id, wrap) {
  if (!requireSupabase() || !currentUser) return;
  const { error } = await efSupabase.from("comments")
    .delete()
    .eq("id", commentId)
    .eq("profile_id", currentUser.id);

  if (error) {
    toast("Comment could not be deleted: " + error.message);
    return;
  }
  await loadComments(type, id, wrap);
}

// ---- Notifications ----

function efRelativeTime(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const seconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (seconds < 60) return "now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h`;
  if (seconds < 604800) return `${Math.floor(seconds / 86400)}d`;
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

async function openNotifications() {
  if (!requireSupabase()) return;
  if (!currentUser) { toast("Please sign in to view notifications"); openLogin(); return; }
  const list = document.getElementById("notificationsList");
  if (list) list.innerHTML = '<div class="ef-list-loading" role="status">Loading notifications…</div>';
  const { data, error } = await efSupabase.from("notifications").select("*")
    .eq("recipient_id", currentUser.id).order("created_at", { ascending: false }).limit(50);
  if (error) { if (list) list.innerHTML = '<div class="ef-list-empty">Could not load notifications. Please try again.</div>'; toast("Could not load notifications"); return; }
  const rows = data || [];
  const actorIds = [...new Set(rows.map(r => r.actor_id).filter(Boolean))];
  const namesById = {};
  if (actorIds.length) {
    const { data: actors } = await efSupabase.from("profiles").select("id,name,avatar_url").in("id", actorIds);
    (actors || []).forEach(a => { namesById[a.id] = a; });
  }
  const describe = r => {
    const type = String(r.type || "comment").toLowerCase();
    if (type === "like") return "liked your";
    if (type === "reply") return "replied to your comment on";
    if (type === "flash") return "posted a Flash";
    if (type === "follow") return "started following you";
    if (type === "collab") return "added you as a collaborator on a";
    if (type === "message") return "sent you a message";
    if (type === "comment") return "commented on your";
    return "interacted with your";
  };
  const targetLabel = r => ({ post: "post", project: "project", idea: "idea", launch: "launch", tool: "tool", startup: "news post", problem: "problem" }[String(r.post_type || "post").toLowerCase()] || "post");
  if (list) list.innerHTML = rows.length ? rows.map(r => {
    const actor = namesById[r.actor_id] || {};
    const name = actor.name || (r.actor_id ? "A community member" : "Elite Founders");
    const avatar = actor.avatar_url ? `<img src="${escapeHtml(actor.avatar_url)}" alt="" loading="lazy">` : `<span>${escapeHtml(name.slice(0,1).toUpperCase())}</span>`;
    const type = String(r.type || "comment").toLowerCase();
    const verb = describe(r);
    const message = !r.actor_id && r.preview ? r.preview : ["follow", "message"].includes(type) ? verb : `${verb} ${targetLabel(r)}`;
    const preview = r.preview && r.actor_id ? `<span class="notification-preview">“${escapeHtml(r.preview)}”</span>` : "";
    const canOpen = r.post_type && r.post_id;
    const attrs = canOpen ? `data-action="open-notification-target" data-target-type="${escapeHtml(r.post_type)}" data-target-id="${escapeHtml(r.post_id)}"` : "";
    return `<button type="button" class="notification-item ${r.read ? "" : "unread"}" ${attrs} aria-label="${escapeHtml(name)} ${escapeHtml(message)}"><span class="notification-avatar">${avatar}</span><span class="notification-copy"><span><strong>${escapeHtml(name)}</strong> ${escapeHtml(message)}</span>${preview}<time class="notif-time" datetime="${escapeHtml(r.created_at || "")}">${efRelativeTime(r.created_at)}</time></span>${r.read ? "" : '<span class="notification-unread-dot" aria-label="Unread"></span>'}</button>`;
  }).join("") : '<div class="ef-list-empty"><strong>You’re all caught up</strong><span>Likes, comments and community activity will appear here.</span></div>';
  const unreadIds = rows.filter(r => !r.read).map(r => r.id);
  if (unreadIds.length) {
    const { error: readError } = await efSupabase.from("notifications").update({ read: true }).in("id", unreadIds);
    if (!readError) { scheduleNotificationBadgeRefresh(0); scheduleMessageBadgeRefresh(0); }
  }
}

// ---- Reliable unread notification badge ----
let efNotificationBadgeChannel = null;
let efNotificationBadgeTimer = null;
let efNotificationBadgeInFlight = false;
async function refreshNotificationBadge() {
  const badge = document.getElementById("notifBadge");
  const button = document.getElementById("notifBtn");
  if (!badge) return;
  if (!efSupabase || !currentUser) { badge.textContent = ""; badge.style.display = "none"; return; }
  if (efNotificationBadgeInFlight) return;
  efNotificationBadgeInFlight = true;
  try {
    const { count, error } = await efSupabase.from("notifications").select("id", { count: "exact", head: true })
      .eq("recipient_id", currentUser.id).eq("read", false);
    if (error) throw error;
    const n = Number(count || 0);
    badge.textContent = n > 99 ? "99+" : String(n);
    badge.style.display = n > 0 ? "flex" : "none";
    if (button) button.setAttribute("aria-label", n ? `Notifications, ${n} unread` : "Notifications");
  } catch (err) { console.warn("Notification badge refresh failed:", err?.message || err); }
  finally { efNotificationBadgeInFlight = false; }
}
function scheduleNotificationBadgeRefresh(delay = 150) {
  clearTimeout(efNotificationBadgeTimer);
  efNotificationBadgeTimer = setTimeout(refreshNotificationBadge, delay);
}
function startNotificationBadgeUpdates() {
  if (!currentUser || !efSupabase) return;
  if (efNotificationBadgeChannel) { try { efSupabase.removeChannel(efNotificationBadgeChannel); } catch (_) {} }
  scheduleNotificationBadgeRefresh(0);
  try {
    efNotificationBadgeChannel = efSupabase.channel("ef-notification-badge-" + currentUser.id)
      .on("postgres_changes", { event: "*", schema: "public", table: "notifications", filter: `recipient_id=eq.${currentUser.id}` }, () => scheduleNotificationBadgeRefresh())
      .subscribe();
  } catch (err) { console.warn("Notification badge realtime unavailable; polling fallback remains active.", err); }
  if (!window.__efNotificationBadgePoll) window.__efNotificationBadgePoll = setInterval(() => { if (currentUser) refreshNotificationBadge(); }, 30000);
}
function stopNotificationBadgeUpdates() {
  if (efNotificationBadgeChannel && efSupabase) { try { efSupabase.removeChannel(efNotificationBadgeChannel); } catch (_) {} }
  efNotificationBadgeChannel = null;
  clearTimeout(efNotificationBadgeTimer);
  const badge = document.getElementById("notifBadge");
  if (badge) { badge.textContent = ""; badge.style.display = "none"; }
}

// ---- Reliable unread message badge (Realtime + polling fallback) ----
let efMessageBadgeChannel = null;
let efMessageBadgeTimer = null;
let efMessageBadgeRefreshInFlight = false;
async function refreshMessageBadge(){
  const badge=document.getElementById("msgBadge");
  if(!badge) return;
  if(!efSupabase || !currentUser){badge.textContent="";badge.style.display="none";return;}
  if(efMessageBadgeRefreshInFlight) return;
  efMessageBadgeRefreshInFlight=true;
  try{
    const {data:convs,error:convError}=await efSupabase.from("conversations").select("id").or(`user_a.eq.${currentUser.id},user_b.eq.${currentUser.id}`);
    if(convError) throw convError;
    const ids=(convs||[]).map(c=>c.id).filter(Boolean);
    let count=0;
    if(ids.length){
      const {count:unreadCount,error}=await efSupabase.from("messages").select("id",{count:"exact",head:true}).in("conversation_id",ids).neq("sender_id",currentUser.id).eq("seen",false);
      if(error) throw error;
      count=Number(unreadCount||0);
    }
    badge.textContent=count>99?"99+":String(count);
    badge.style.display=count>0?"flex":"none";
    const btn=document.getElementById("msgBtn");
    if(btn) btn.setAttribute("aria-label",count?`Messages, ${count} unread` : "Messages");
  }catch(err){console.warn("Message badge refresh failed:",err?.message||err);}
  finally{efMessageBadgeRefreshInFlight=false;}
}
function scheduleMessageBadgeRefresh(delay=180){clearTimeout(efMessageBadgeTimer);efMessageBadgeTimer=setTimeout(refreshMessageBadge,delay);}
function startMessageBadgeUpdates(){
  if(!currentUser || !efSupabase) return;
  if(efMessageBadgeChannel){try{efSupabase.removeChannel(efMessageBadgeChannel);}catch(_){} efMessageBadgeChannel=null;}
  scheduleMessageBadgeRefresh(0);
  try{
    efMessageBadgeChannel=efSupabase.channel("ef-message-badge-"+currentUser.id)
      .on("postgres_changes",{event:"*",schema:"public",table:"messages"},()=>scheduleMessageBadgeRefresh())
      .subscribe();
  }catch(err){console.warn("Message badge realtime unavailable; polling fallback remains active.",err);}
  if(!window.__efMessageBadgePoll) window.__efMessageBadgePoll=setInterval(()=>{if(currentUser)refreshMessageBadge();},30000);
}
function stopMessageBadgeUpdates(){
  if(efMessageBadgeChannel && efSupabase){try{efSupabase.removeChannel(efMessageBadgeChannel);}catch(_){} }
  efMessageBadgeChannel=null;
  clearTimeout(efMessageBadgeTimer);
  const badge=document.getElementById("msgBadge");if(badge){badge.textContent="";badge.style.display="none";}
}

// ---- Direct Messaging / Chat ----

let currentConversationId = null;
let messagesChannel = null;

async function getOrCreateConversation(otherId) {
  if (!currentUser) return null;
  const a = currentUser.id < otherId ? currentUser.id : otherId;
  const b = currentUser.id < otherId ? otherId : currentUser.id;
  let { data: conv } = await efSupabase.from("conversations").select("id").eq("user_a", a).eq("user_b", b).maybeSingle();
  if (!conv) {
    const { data: newConv, error } = await efSupabase.from("conversations").insert({ user_a: a, user_b: b }).select("id").single();
    if (error) {
      toast("Could not start conversation: " + error.message);
      return null;
    }
    conv = newConv;
  }
  return conv.id;
}

async function openChat(otherId) {
  if (!requireSupabase()) return;
  if (!currentUser) {
    toast("Please sign in to message");
    openLogin();
    return;
  }
  if (otherId === currentUser.id) {
    toast("You can't message yourself");
    return;
  }
  const convId = await getOrCreateConversation(otherId);
  if (!convId) return;
  currentConversationId = convId;
  const { data: otherProfile } = await efSupabase.from("profiles").select("name,avatar_url").eq("id", otherId).maybeSingle();
  document.getElementById("chatPersonName").textContent = otherProfile?.name || "Chat";
  document.getElementById("chatPhotoDisplay").innerHTML = otherProfile?.avatar_url
    ? `<img src="${escapeHtml(otherProfile.avatar_url)}" alt="">`
    : escapeHtml((otherProfile?.name || "?").slice(0, 1).toUpperCase());
  const { data: myProfile } = await efSupabase.from("profiles").select("show_seen_status").eq("id", currentUser.id).maybeSingle();
  efShowSeenStatus = myProfile?.show_seen_status !== false;
  document.getElementById("seenToggle").checked = efShowSeenStatus;
  document.getElementById("chatOtherId").value = otherId;
  await loadMessages(convId, otherId);
  document.getElementById("chatModal").classList.add("show");
  subscribeToMessages(convId, otherId);
}

async function loadMessages(convId, otherId) {
  try { if (window.efChatClear) await window.efChatClear.load(); } catch (_e) {}
  const clearedAt = window.efChatClear ? window.efChatClear.at("dm", convId) : null;   /* "Clear chat" (UPDATE 37) */
  let msgQuery = efSupabase.from("messages").select("*").eq("conversation_id", convId);
  if (clearedAt) msgQuery = msgQuery.gt("created_at", clearedAt);
  const { data, error } = await msgQuery.order("created_at", { ascending: false }).limit(500);
  if (data) data.reverse();
  if (error) {
    document.getElementById("chatMessages").innerHTML = `<div class="profile-empty">Could not load messages.</div>`;
    return;
  }
  renderMessages(data || []);
  const unseenIds = (data || []).filter(m => m.sender_id === otherId && !m.seen).map(m => m.id);
  if (unseenIds.length) {
    await efSupabase.from("messages").update({ seen: true }).in("id", unseenIds);
    scheduleNotificationBadgeRefresh(0);
    scheduleMessageBadgeRefresh(0);
  }
}

let efShowSeenStatus = true;
function renderMessages(messages) {
  const wrap = document.getElementById("chatMessages");
  if (!wrap) return;
  /* refresh in place (no flicker) when the same conversation is already on screen */
  if (typeof efChatSync === "function" && efChatSync(wrap, messages)) return;
  if (typeof efChatStoreSet === "function") efChatStoreSet(messages);
  wrap.innerHTML = messages.map(m => {
    const mine = m.sender_id === currentUser?.id;
    const seenTag = mine && m.seen && efShowSeenStatus ? '<span class="msg-seen">Seen</span>' : "";
    const time = m.created_at ? new Date(m.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "";
    return `<div class="msg-row ${mine ? "msg-mine" : "msg-theirs"}" data-at="${escapeHtml(String(m.created_at || ""))}" data-message-id="${escapeHtml(String(m.id || ""))}"><div class="msg-bubble${typeof efMsgHasPhoto==="function"&&efMsgHasPhoto(m) ? " has-photo" : ""}">${typeof efMsgBodyHtml==="function" ? efMsgBodyHtml(m) : escapeHtml(m.text)}</div><div class="msg-meta"><time>${escapeHtml(time)}</time>${seenTag}</div></div>`;
  }).join("") || '<div class="chat-empty"><span>' + efIcon("comment",28) + '</span><strong>Start the conversation</strong><p>Say hello and introduce what you’re building.</p></div>';
  if (typeof efHydrateChatImages === "function") efHydrateChatImages(wrap);
  wrap.scrollTop = wrap.scrollHeight;
}

function appendMessageWithoutFlicker(message, isPending) {
  const wrap = document.getElementById("chatMessages");
  if (!wrap || !message) return;
  // Realtime can echo a message already rendered by another path; avoid duplicates.
  if (message.id && wrap.querySelector(`[data-message-id="${CSS.escape(String(message.id))}"]`)) return;
  // Our own message coming back from the server: turn the instant (pending) bubble into the real one
  // instead of drawing a second bubble. This is what keeps sending smooth.
  if (!isPending && message.sender_id === currentUser?.id) {
    const pend = wrap.querySelector(".msg-pending");
    if (pend && pend.dataset.pendingText === String(message.text || "")) {
      pend.classList.remove("msg-pending");
      delete pend.dataset.pendingText;
      if (message.id) pend.dataset.messageId = String(message.id);
      if (typeof efChatStoreOne === "function") efChatStoreOne(message);
      const stamp = pend.querySelector(".msg-meta time");
      if (stamp && message.created_at) stamp.textContent = new Date(message.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      return;
    }
  }
  if (typeof efChatStoreOne === "function") efChatStoreOne(message);
  const empty = wrap.querySelector(".chat-empty");
  if (empty) empty.remove();
  const mine = message.sender_id === currentUser?.id;
  const seenTag = mine && message.seen && efShowSeenStatus ? '<span class="msg-seen">Seen</span>' : "";
  const time = message.created_at ? new Date(message.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "";
  const row = document.createElement("div");
  row.className = `msg-row ${mine ? "msg-mine" : "msg-theirs"}`;
  row.dataset.at = message.created_at || new Date().toISOString();
  if (message.id) row.dataset.messageId = String(message.id);
  const bubble = document.createElement("div");
  bubble.className = "msg-bubble";
  if (typeof efMsgBodyHtml === "function") {
    if (typeof efMsgHasPhoto === "function" && efMsgHasPhoto(message)) bubble.classList.add("has-photo");
    bubble.innerHTML = efMsgBodyHtml(message);
  } else {
    bubble.textContent = message.text || "";
  }
  const meta = document.createElement("div");
  meta.className = "msg-meta";
  const stamp = document.createElement("time");
  stamp.textContent = time;
  meta.appendChild(stamp);
  if (seenTag) meta.insertAdjacentHTML("beforeend", seenTag);
  row.append(bubble, meta);
  wrap.appendChild(row);
  if (typeof efHydrateChatImages === "function") efHydrateChatImages(row);
  wrap.scrollTop = wrap.scrollHeight;
}

/* Shows the message instantly while it is being sent (greyed until the server confirms). */
function efChatAddPending(text, replyId) {
  const wrap = document.getElementById("chatMessages");
  if (!wrap || !currentUser) return null;
  appendMessageWithoutFlicker({ sender_id: currentUser.id, text, reply_to: replyId || null, created_at: new Date().toISOString(), seen: false }, true);
  const row = wrap.lastElementChild;
  if (row) { row.classList.add("msg-pending"); row.dataset.pendingText = text; }
  return row;
}

function subscribeToMessages(convId, otherId) {
  if (messagesChannel) {
    efSupabase.removeChannel(messagesChannel);
    messagesChannel = null;
  }
  messagesChannel = efSupabase.channel("messages-" + convId)
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `conversation_id=eq.${convId}` }, async (payload) => {
      if (currentConversationId !== convId || !payload?.new) return;
      // Append only the incoming row instead of replacing the whole chat DOM.
      // Rebuilding the entire list on every INSERT caused visible flicker.
      appendMessageWithoutFlicker(payload.new);
      if (payload.new.sender_id === otherId) {
        await efSupabase.from("messages").update({ seen: true }).eq("id", payload.new.id);
      }
    })
    .on("postgres_changes", { event: "UPDATE", schema: "public", table: "messages", filter: `conversation_id=eq.${convId}` }, (payload) => {
      if (currentConversationId !== convId || !payload?.new) return;
      if (typeof efChatApplyUpdate === "function") efChatApplyUpdate(payload.new);
    })
    .subscribe();
}

let efSendingMessage = false;
async function sendMessage() {
  if (!requireSupabase() || !currentConversationId || !currentUser || efSendingMessage) return;
  const input = document.getElementById("chatInput");
  const messageText = input.value.trim();
  if (!messageText) return;
  const mode = typeof efChatComposerMode === "function" ? efChatComposerMode() : {};
  const btn = document.getElementById("sendMessageBtn");
  const wasFocused = document.activeElement === input;
  const convAtSend = currentConversationId;
  let pendingRow = null;
  efSendingMessage = true;
  /* The button is no longer disabled while sending (that made it flash). efSendingMessage already blocks double sends. */
  if (btn) { btn.setAttribute("aria-busy", "true"); }
  try {
    if (mode.editId) {
      const saved = await efChatSaveEdit(mode.editId, messageText);
      if (saved && saved.error) { toast("Could not save your edit. Please try again."); return; }
    } else {
      const row = { conversation_id: currentConversationId, sender_id: currentUser.id, text: messageText };
      if (mode.replyId) row.reply_to = mode.replyId;
      pendingRow = efChatAddPending(messageText, mode.replyId);
      /* clear the box right away so the bubble and the empty composer change in the same frame */
      if (input.value.trim() === messageText) input.value = "";
      const { error } = await efSupabase.from("messages").insert(row);
      if (error) {
        if (pendingRow) pendingRow.remove();
        if (!input.value) input.value = messageText;
        toast("Message could not be sent. Your text is still here; please try again.");
        return;
      }
      if (pendingRow) {
        /* safety net: if the realtime echo never arrives, reconcile once instead of leaving a grey bubble */
        setTimeout(() => {
          if (pendingRow.isConnected && pendingRow.classList.contains("msg-pending")) {
            pendingRow.classList.remove("msg-pending");
            const other = document.getElementById("chatOtherId")?.value;
            if (currentConversationId === convAtSend && other) loadMessages(convAtSend, other);
          }
        }, 6000);
      }
      if (typeof window.efTrackFirstEvent === "function") {
        window.efTrackFirstEvent("first_message", currentUser.id);
      }
    }
    // Only clear the composer if the user hasn't typed a newer message while this request was in flight.
    if (input.value.trim() === messageText) input.value = "";
    if (typeof efChatClearMode === "function") efChatClearMode();
    /* The active realtime subscription renders this INSERT once. Avoid a second
       full message-list render here, which caused the chat to visibly flicker. */
    scheduleMessageBadgeRefresh(0);
  } catch (err) {
    console.warn("Message send failed:", err);
    if (pendingRow && pendingRow.classList.contains("msg-pending")) pendingRow.remove();
    toast("Message could not be sent. Your text is still here; please try again.");
  } finally {
    efSendingMessage = false;
    if (btn) { btn.removeAttribute("aria-busy"); }
    /* Only refocus if the box lost focus. Re-focusing a box that already has focus (or one the person
       closed on purpose) is what made the keyboard close and reopen on every send. */
    if (wasFocused && input && document.activeElement !== input) input.focus({ preventScroll: true });
  }
}

function closeChat() {
  closeModal("chatModal");
  if (typeof efChatReset === "function") efChatReset();
  if (messagesChannel) {
    efSupabase.removeChannel(messagesChannel);
    messagesChannel = null;
  }
  currentConversationId = null;
}

async function toggleSeenStatus() {
  if (!requireSupabase() || !currentUser) return;
  const checked = document.getElementById("seenToggle").checked;
  const { error } = await efSupabase.from("profiles").update({ show_seen_status: checked }).eq("id", currentUser.id);
  if (error) {
    toast("Could not update setting: " + error.message);
    return;
  }
  efShowSeenStatus = checked;
  const otherId = document.getElementById("chatOtherId")?.value;
  if (currentConversationId && otherId) await loadMessages(currentConversationId, otherId);
  toast(checked ? "Seen status is now visible to others" : "Seen status is now hidden");
}

async function openInbox() {
  if (!requireSupabase()) return;
  if (!currentUser) { toast("Please sign in to view messages"); openLogin(); return; }
  const list = document.getElementById("inboxList");
  if (list) list.innerHTML = '<div class="ef-list-loading" role="status">Loading conversations…</div>';
  const { data, error } = await efSupabase.from("conversations").select("*")
    .or(`user_a.eq.${currentUser.id},user_b.eq.${currentUser.id}`).order("created_at", { ascending: false });
  if (error) { if (list) list.innerHTML = '<div class="ef-list-empty">Could not load messages. Please try again.</div>'; toast("Could not load conversations"); return; }
  const convs = data || [];
  const otherIds = [...new Set(convs.map(c => c.user_a === currentUser.id ? c.user_b : c.user_a))];
  const namesById = {};
  if (otherIds.length) {
    const { data: profilesData } = await efSupabase.from("profiles").select("id,name,avatar_url").in("id", otherIds);
    (profilesData || []).forEach(p => { namesById[p.id] = p; });
  }
  const convIds = convs.map(c => c.id);
  const unreadByConv = {}, latestByConv = {};
  if (convIds.length) {
    const [{ data: unreadRows }, { data: recentMessages }] = await Promise.all([
      efSupabase.from("messages").select("conversation_id").in("conversation_id", convIds).neq("sender_id", currentUser.id).eq("seen", false),
      efSupabase.from("messages").select("*").in("conversation_id", convIds).order("created_at", { ascending: false }).limit(Math.min(500, convIds.length * 30))
    ]);
    (unreadRows || []).forEach(r => { unreadByConv[r.conversation_id] = (unreadByConv[r.conversation_id] || 0) + 1; });
    (recentMessages || []).forEach(m => { if (!latestByConv[m.conversation_id]) latestByConv[m.conversation_id] = m; });
  }
  convs.sort((a, b) => new Date(latestByConv[b.id]?.created_at || b.created_at) - new Date(latestByConv[a.id]?.created_at || a.created_at));
  if (!list) return;
  list.innerHTML = convs.length ? convs.map(c => {
    const unreadN = unreadByConv[c.id] || 0;
    const otherId = c.user_a === currentUser.id ? c.user_b : c.user_a;
    const info = namesById[otherId] || {};
    const latest = latestByConv[c.id];
    const avatar = info.avatar_url ? `<img src="${escapeHtml(info.avatar_url)}" alt="" loading="lazy">` : `<span>${escapeHtml((info.name || "?").slice(0,1).toUpperCase())}</span>`;
    const preview = latest ? `${latest.sender_id === currentUser.id ? "You: " : ""}${latest.deleted_at ? "Message deleted" : latest.text ? String(latest.text).slice(0, 78) : (latest.image_path ? "Photo" : (latest.file_path ? "Document" : ""))}` : "Start a conversation";
    const stamp = latest?.created_at || c.created_at;
    return `<button type="button" class="inbox-item${unreadN ? " has-unread" : ""}" data-action="open-chat-from-inbox" data-other-id="${escapeHtml(otherId)}" aria-label="Open conversation with ${escapeHtml(info.name || "community member")}"><span class="inbox-avatar">${avatar}</span><span class="inbox-copy"><strong>${escapeHtml(info.name || "Community member")}</strong><span class="inbox-preview">${escapeHtml(preview)}</span></span><span class="inbox-trailing"><time>${efRelativeTime(stamp)}</time>${unreadN ? `<span class="notif-badge">${unreadN > 99 ? "99+" : unreadN}</span>` : ""}</span></button>`;
  }).join("") : '<div class="ef-list-empty"><strong>No conversations yet</strong><span>Visit a builder’s profile and tap Message to start your first conversation.</span></div>';
}
