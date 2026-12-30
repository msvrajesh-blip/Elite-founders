/* =========================================================
   ELITEFOUNDERS — LOADING & INTERNET STATUS
   ========================================================= */

(function(){
  const loadingScreen = document.getElementById("loadingScreen");
  const offlineScreen = document.getElementById("offlineScreen");
  const retryButton = document.getElementById("retryButton");

  let appReady = false;

  function showOfflineScreen(){
    if(!offlineScreen) return;
    offlineScreen.style.display = "flex";
    if(loadingScreen){ loadingScreen.style.display = "none"; }
  }

  function hideOfflineScreen(){
    if(!offlineScreen) return;
    offlineScreen.style.display = "none";
  }

  let hideTimer = null, hideTimer2 = null;
  /* Keep the intro animation on screen long enough to finish its first beat (no half-played flash on fast loads). */
  const MIN_LOADER_MS = 0;

  function hideLoadingScreen(){
    if(!loadingScreen || hideTimer) return;
    const wait = Math.max(0, MIN_LOADER_MS - (window.performance ? performance.now() : MIN_LOADER_MS));
    hideTimer = setTimeout(()=>{
      hideTimer = null;
      loadingScreen.classList.add("is-leaving");
      loadingScreen.style.pointerEvents = "none";
      hideTimer2 = setTimeout(()=>{ hideTimer2 = null; if(loadingScreen){ loadingScreen.style.display = "none"; } },460);
    }, wait);
  }

  function showLoadingScreen(){
    if(!loadingScreen) return;
    clearTimeout(hideTimer); clearTimeout(hideTimer2); hideTimer = hideTimer2 = null;
    loadingScreen.classList.remove("is-leaving");
    loadingScreen.style.display = "flex";
    loadingScreen.style.opacity = "";
    loadingScreen.style.pointerEvents = "auto";
  }

  function handleConnection(){
    if(!navigator.onLine){ showOfflineScreen(); return; }
    hideOfflineScreen();
    if(appReady){ hideLoadingScreen(); }
  }

  window.addEventListener("offline",()=>{ showOfflineScreen(); });
  window.addEventListener("online",()=>{ hideOfflineScreen(); if(appReady){ hideLoadingScreen(); } });

  if(retryButton){
    retryButton.addEventListener("click",()=>{
      if(!navigator.onLine){ toast("Still offline. Please check your connection."); return; }
      hideOfflineScreen();
      showLoadingScreen();
      window.location.reload();
    });
  }

  if(!navigator.onLine){ showOfflineScreen(); }

  window.__EFStatus = {
    ready(){
      appReady = true;
      if(navigator.onLine){ hideOfflineScreen(); hideLoadingScreen(); }
      else{ showOfflineScreen(); }
    },
    loading(){
      appReady = false;
      if(navigator.onLine){ hideOfflineScreen(); showLoadingScreen(); }
      else{ showOfflineScreen(); }
    },
    check: handleConnection
  };
})();

/* =========================================================
   ELITEFOUNDERS — MAIN UI
   ========================================================= */

document.querySelectorAll(".modal").forEach(m=>{
  m.addEventListener("click",e=>{
    if(e.target===m){ m.classList.remove("show"); }
  });
});

function toast(msg,type){
  /* UPDATE 31: every toast is the glass banner from message-alert.js (same wording, look picked from success/error/warning/info). The old plain bar below is only a fallback. */
  if(window.efToast){ try{ return window.efToast(msg,type); }catch(e){} }
  let t=document.getElementById("toast");
  if(!t) return;
  t.textContent=msg;
  t.classList.add("show");
  clearTimeout(window.__t);
  window.__t=setTimeout(()=>{ t.classList.remove("show"); },2600);
}

/* =========================================================
   CLICK HANDLER
   ========================================================= */

document.addEventListener("click", async (event)=>{

  const filter=event.target.closest("[data-explore-filter]");
  if(filter){
    document.querySelectorAll("#exploreFilters .filter").forEach(v=>v.classList.remove("active"));
    filter.classList.add("active");
    category=filter.dataset.exploreFilter;
    renderExplore();
    return;
  }

  const boardBtn=event.target.closest("[data-board-filter]");
  if(boardBtn){
    document.querySelectorAll("#boardFilters .filter").forEach(v=>v.classList.remove("active"));
    boardBtn.classList.add("active");
    boardFilter=boardBtn.dataset.boardFilter;
    renderBoard();
    return;
  }

  const tabBtn=event.target.closest(".profile-tab");
  if(tabBtn){
    document.querySelectorAll(".profile-tab").forEach(b=>b.classList.remove("active"));
    tabBtn.classList.add("active");
    const box=document.getElementById("profileBox");
    await renderProfileTab(box?.dataset.profileId, box?.dataset.isOwn==="true", tabBtn.dataset.tab);
    return;
  }

  const pageBtn=event.target.closest("[data-page]");
  if(pageBtn && pageBtn.dataset.action!=="open-notifications"){
    event.preventDefault();
    /* "My Profile" in the menu (and the menu user card) must always show YOUR profile, never the last one you opened */
    if(pageBtn.dataset.page==="profile"){
      if(!currentUser){ toast("Please sign in to see your profile"); openLogin(); return; }
      try{ if(document.getElementById("profileBox")?.dataset.profileId !== currentUser.id && typeof efResetProfileView==="function") efResetProfileView(); }catch(e){}
      showPage("profile");
      try{ await loadCurrentProfile(); }catch(e){}
      return;
    }
    showPage(pageBtn.dataset.page);
    return;
  }

  const el=event.target.closest("[data-action]");
  if(!el) return;

  const action=el.dataset.action;

  try{
    if(action==="open-create-sheet"){
      if(typeof window.efOpenCreateSheet === "function") window.efOpenCreateSheet();
    }
    else if(action==="openMenu") openMenu();
    else if(action==="closeMenu") closeMenu();
    else if(action.startsWith("page-")) showPage(action.slice(5));
    else if(action==="openLogin") openLogin();
    else if(action==="my-profile"){
      if(!currentUser){ toast("Please sign in to see your profile"); openLogin(); return; }
      // If the page still holds somebody else's profile, clear it first so it is never shown as yours while loading.
      try{ if(document.getElementById("profileBox")?.dataset.profileId !== currentUser.id && typeof efResetProfileView==="function") efResetProfileView(); }catch(e){}
      showPage("profile");
      if(currentUser){
        if(el.classList.contains("ef-tab")){
          // Tab bar button: keep its icon + label intact, just pulse while loading.
          el.classList.add("ef-tab-loading");
          try{ await loadCurrentProfile(); } finally { el.classList.remove("ef-tab-loading"); }
        } else {
          el.innerHTML=`<span class="btn-spinner"></span>${el.textContent.trim()}`;
          await loadCurrentProfile();
        }
      }
    }
    else if(action==="openSignup") openSignup();
    else if(action==="editProfile") editProfile();
    else if(action==="openPromo") openPromo();
    else if(action==="close-login") closeModal("loginModal");
    else if(action==="close-signup") closeModal("signupModal");
    else if(action==="close-promo") closeModal("promoModal");
    else if(action==="google") await signInWithGoogle();
    else if(action==="github") await signInWithGithub();
    else if(action==="toggle-pass") togglePasswordField(el);
    else if(action==="signup-back") backFromSignup();
    else if(action==="email-login") await signInWithEmail();
    else if(action==="next-profile") nextProfileStep();
    else if(action==="back-account") backToAccountStep();
    else if(action==="back-meet") backToMeetStep();
    else if(action==="create-account") await createAccountNow();
    else if(action==="skip-photo") skipProfilePhoto();
    else if(action==="finish-profile") await finishProfileSetup();
    else if(action==="add-project") addProject();
    else if(action==="remove-project") removeProject(el);
    else if(action==="view-profile") await viewProfile(el.dataset.profileId || "");
    else if(action==="toggle-follow") await toggleFollow(el.dataset.profileId || "");
    else if(action==="load-people") await loadPeopleFromDatabase("");
    else if(action==="logout") await signOutUser();
    else if(action==="submit-promo") submitPromoRequest();
    else if(action==="openLaunch"){
      if(!currentUser){ toast("Please sign in to launch a product"); openLogin(); return; }
      resetLaunchForm();
      document.getElementById("launchModal").classList.add("show");
    }
    else if(action==="close-launch"){ closeModal("launchModal"); resetLaunchForm(); }
    else if(action==="submit-launch") await submitLaunch();
    else if(action==="edit-launch") openEditLaunch(el.dataset.launchId);
    else if(action==="delete-launch") await deleteLaunch(el.dataset.launchId);
    else if(action==="skip-launch-photo") skipLaunchPhoto();
    else if(action==="openIdea"){
      if(!currentUser){ toast("Please sign in to post an idea"); openLogin(); return; }
      resetIdeaForm();
      document.getElementById("ideaModal").classList.add("show");
    }
    else if(action==="close-idea"){ closeModal("ideaModal"); resetIdeaForm(); }
    else if(action==="submit-idea") await submitIdea();
    else if(action==="edit-idea") openEditIdea(el.dataset.ideaId);
    else if(action==="delete-idea") await deleteIdea(el.dataset.ideaId);
    else if(action==="openStartup"){
      if(!currentUser){ toast("Please sign in to post startup news"); openLogin(); return; }
      resetStartupForm();
      document.getElementById("startupModal").classList.add("show");
    }
    else if(action==="close-startup"){ closeModal("startupModal"); resetStartupForm(); }
    else if(action==="submit-startup") await submitStartup();
    else if(action==="edit-startup") openEditStartup(el.dataset.startupId);
    else if(action==="delete-startup") await deleteStartup(el.dataset.startupId);
    else if(action==="openTool"){
      if(!currentUser){ toast("Please sign in to share a tool"); openLogin(); return; }
      resetToolForm();
      document.getElementById("toolModal").classList.add("show");
    }
    else if(action==="close-tool"){ closeModal("toolModal"); resetToolForm(); }
    else if(action==="submit-tool") await submitTool();
    else if(action==="edit-tool") openEditTool(el.dataset.toolId);
    else if(action==="delete-tool") await deleteTool(el.dataset.toolId);
    else if(action==="openPost"){
      if(!currentUser){ toast("Please sign in to post"); openLogin(); return; }
      resetPostForm();
      document.getElementById("postModal").classList.add("show");
    }
    else if(action==="close-post"){ closeModal("postModal"); resetPostForm(); }
    else if(action==="submit-post") await submitPost();
    else if(action==="edit-post") openEditPost(el.dataset.postId);
    else if(action==="delete-post") await deletePost(el.dataset.postId);
    else if(action==="toggle-comments") await toggleComments(el.dataset.postType, el.dataset.postId, el);
    else if(action==="reply-comment"){
      const wrap=findCommentsWrap(el, el.dataset.postType, el.dataset.postId);
      startCommentReply(el, wrap);
    }
    else if(action==="cancel-reply"){
      cancelCommentReply(el.closest(".comments-section"));
    }
    else if(action==="open-notification-target"){
      closeModal("notificationsModal");
      if(el.dataset.targetType==="flash"&&window.efOpenFlash){ await window.efOpenFlash(el.dataset.targetId); return; }
      if(window.efOpenShared && ["post","idea","startup","tool","launch","problem"].includes(el.dataset.targetType)){ await window.efOpenShared(el.dataset.targetType, el.dataset.targetId); return; }
      showPage("explore");
      const targetType=el.dataset.targetType, targetId=el.dataset.targetId;
      if(typeof loadCommunityData==="function") await loadCommunityData();
      setTimeout(()=>{
        const key=`${targetType}:${targetId}`;
        const target=[...document.querySelectorAll("#exploreGrid [data-content-key]")].find(node=>node.dataset.contentKey===key);
        if(target){target.scrollIntoView({behavior:"smooth",block:"center"});target.classList.add("notification-target-highlight");setTimeout(()=>target.classList.remove("notification-target-highlight"),1800);}
        else toast("That item may have been removed or is no longer available.");
      },80);
    }
    else if(action==="submit-comment"){
      const wrap=el.closest(".card")?.querySelector(".comments-section") || document.getElementById(`comments-${el.dataset.postType}-${el.dataset.postId}`);
      if(wrap) await submitComment(el.dataset.postType, el.dataset.postId, wrap);
    }
    else if(action==="delete-comment"){
      const wrap=el.closest(".card")?.querySelector(".comments-section") || document.getElementById(`comments-${el.dataset.postType}-${el.dataset.postId}`);
      if(wrap) await deleteComment(el.dataset.commentId, el.dataset.postType, el.dataset.postId, wrap);
    }
    else if(action==="toggle-like"){
      el.classList.add("liked-anim");
      setTimeout(()=>el.classList.remove("liked-anim"),400);
      await toggleLike(el.dataset.postType, el.dataset.postId);
    }
    else if(action==="open-notifications"){
      if(!currentUser){ toast("Please sign in to view notifications"); openLogin(); return; }
      document.getElementById("notificationsModal").classList.add("show");
      document.getElementById("notificationsList").innerHTML=`<div class="profile-empty">Loading…</div>`;
      await openNotifications();
    }
    else if(action==="close-notifications") closeModal("notificationsModal");
    else if(action==="open-chat-btn") await openChat(el.dataset.profileId);
    else if(action==="close-chat") closeChat();
    else if(action==="send-message") await sendMessage();
    else if(action==="open-inbox"){
      if(!currentUser){ toast("Please sign in to view messages"); openLogin(); return; }
      document.getElementById("inboxModal").classList.add("show");
      document.getElementById("inboxList").innerHTML=`<div class="profile-empty">Loading…</div>`;
      await openInbox();
    }
    else if(action==="close-inbox") closeModal("inboxModal");
    else if(action==="open-chat-from-inbox"){
      closeModal("inboxModal");
      await openChat(el.dataset.otherId);
    }
    else if(action==="toggle-seen-status") await toggleSeenStatus();
  }catch(err){
    console.error("EliteFounders UI action failed:", err);
    toast("Something went wrong. Please try again.");
  }
});

/* =========================================================
   PROMO REQUEST (opens the user's email app with the details filled in)
   ========================================================= */

async function efShrink(file,ac){
  try{
    if(file.type.startsWith("video")&&window.efReels){
      const r=await window.efReels.compress(file,ac,()=>{});
      return r.blob===file?file:new File([r.blob],r.type.includes("mp4")?"video.mp4":"video.webm",{type:r.type.split(";")[0]});
    }
    if(file.type.startsWith("image")&&file.type!=="image/gif"){
      const img=await createImageBitmap(file,{imageOrientation:"from-image"});
      const k=Math.min(1,1600/Math.max(img.width,img.height)), c=document.createElement("canvas");
      c.width=Math.round(img.width*k); c.height=Math.round(img.height*k);
      const x=c.getContext("2d"); x.fillStyle="#fff"; x.fillRect(0,0,c.width,c.height); x.drawImage(img,0,0,c.width,c.height);
      const blob=await new Promise(res=>c.toBlob(res,"image/jpeg",0.82));
      if(blob&&blob.size<file.size) return new File([blob],"photo.jpg",{type:"image/jpeg"});
    }
  }catch(e){ console.warn("compression skipped",e); }
  return file;
}
async function submitPromoRequest(){
  const val=id=>(document.getElementById(id)?.value||"").trim();
  const row={company:val("promoCompany").slice(0,160),website:val("promoWebsite").slice(0,300)||null,description:val("promoDesc").slice(0,2000)||null,contact:val("promoContact").slice(0,300)};
  if(!row.company||!row.contact){ toast("Please add your company name and a contact"); return; }
  if(!requireSupabase()) return;
  const btn=document.querySelector('[data-action="submit-promo"]'); if(btn){ if(btn.disabled) return; btn.disabled=true; }
  try{
    const files=[...(document.getElementById("promoMedia")?.files||[])];
    if(files.length){
      if(files.length>6){ toast("Choose up to 6 files."); return; }
      if(files.some(f=>f.size>104857600)){ toast("Each file must be 100 MB or smaller."); return; }
      const uid=(await efSupabase.auth.getSession()).data.session?.user.id;
      if(!uid){ toast("Please log in to attach photos or videos."); return; }
      toast("Compressing and uploading...");
      const ac=new (window.AudioContext||window.webkitAudioContext)();
      row.media=[];
      for(const [n,original] of files.entries()){
        const file=await efShrink(original,ac);
        if(file.size>26214400){ toast("A file is still over 25 MB after compression."); return; }
        const path=uid+"/"+Date.now()+"-"+n+"."+(file.name.split(".").pop()||"bin").toLowerCase().replace(/[^a-z0-9]/g,"");
        const up=await efSupabase.storage.from("promo-media").upload(path,file,{contentType:file.type});
        if(up.error) throw up.error;
        row.media.push({url:efSupabase.storage.from("promo-media").getPublicUrl(path).data.publicUrl,type:file.type.startsWith("video")?"video":"image"});
      }
      row.media_url=row.media[0].url; row.media_type=row.media[0].type;
    }
    const {error}=await efSupabase.from("promo_requests").insert(row);
    if(error) throw error;
    ["promoCompany","promoWebsite","promoDesc","promoContact","promoMedia"].forEach(id=>{const f=document.getElementById(id);if(f)f.value="";});
    closeModal("promoModal"); toast("Request sent. We will review it soon.");
  }catch(e){ toast("Could not send your request. Please try again."); }
  finally{ if(btn) btn.disabled=false; }
}

/* =========================================================
   KEYBOARD: Escape closes menu + modals
   ========================================================= */

document.addEventListener("keydown",e=>{
  if(e.key!=="Escape") return;
  closeMenu();
  document.querySelectorAll(".modal.show").forEach(m=>m.classList.remove("show"));
});

/* =========================================================
   KEYPRESS HANDLERS
   ========================================================= */

document.addEventListener("keypress",e=>{
  if(e.target && e.target.id==="chatInput" && e.key==="Enter"){
    e.preventDefault();
    sendMessage();
  }
});

/* =========================================================
   INPUT HANDLERS
   ========================================================= */

document.addEventListener("input",event=>{
  if(event.target.id==="exploreSearch"){ renderExplore(); }
  if(event.target.id==="peopleSearch"){
    /* Search the already-loaded profile cache; don't refetch/repaint the page
       on every character typed. */
    if (typeof renderPeople === "function") renderPeople(false);
  }
});

/* =========================================================
   CHANGE HANDLERS
   ========================================================= */

document.addEventListener("change",event=>{
  if(event.target.id==="profilePhotoInput"){ previewProfilePhoto(event); }
  if(event.target.id==="launchImageInput"){ previewLaunchPhoto(event); }
  if(event.target.id==="postImageInput"){ previewPostPhoto(event); }
  if(event.target.id==="coverPhotoInput"){ uploadCoverPhotoFromInput(event); }
});

/* =========================================================
   BROWSER BACK/FORWARD NAVIGATION
   ========================================================= */

window.addEventListener("popstate", (e)=>{
  const pageId = e.state?.efPage || "home";
  showPage(pageId, false);
});

(function initPageFromUrl(){
  const rawHash = window.location.hash || "";
  // Never touch the hash if it contains Supabase auth tokens — the client
  // needs to read and consume them first to establish the session.
  if (/access_token=|refresh_token=|type=recovery|type=magiclink|error_description=/.test(rawHash)) {
    return;
  }
  const hashId = rawHash.replace("#","");
  if(/^share~/.test(hashId)) window.__efDeepLink = hashId;
  const validIds=["home","explore","board","opportunity","launches","people","promote","about","privacy","terms","cookies","profile"];
  const startId = validIds.includes(hashId) ? hashId : "home";
  history.replaceState({efPage:startId}, "", "#"+startId);
  if(startId!=="home"){ showPage(startId,false); }
})();

/* =========================================================
   LIGHTWEIGHT SCROLL REVEALS (replays when scrolling up/down)
   ========================================================= */
(function setupScrollReveals(){
  if(!("IntersectionObserver" in window)) return;
  const selector=".page-head, .hero, .section, .grid > .card, .horizontal-rail > .card";
  const seen=new WeakSet();
  const observer=new IntersectionObserver(entries=>{
    entries.forEach(entry=>{
      if(entry.isIntersecting){
        entry.target.classList.add("ef-scroll-visible");
      }else{
        entry.target.classList.remove("ef-scroll-visible");
      }
    });
  },{root:null,rootMargin:"0px 0px -6% 0px",threshold:0.04});
  const scan=root=>{
    if(root.matches?.(selector) && !seen.has(root)){seen.add(root);root.classList.add("ef-scroll-reveal");observer.observe(root);}
    root.querySelectorAll?.(selector).forEach(el=>{if(!seen.has(el)){seen.add(el);el.classList.add("ef-scroll-reveal");observer.observe(el);}});
  };
  scan(document);
  const main=document.querySelector("main");
  if(main){
    const mutations=new MutationObserver(records=>{
      records.forEach(record=>record.addedNodes.forEach(node=>{if(node.nodeType===1)scan(node);}));
    });
    mutations.observe(main,{childList:true,subtree:true});
  }
})();

/* =========================================================
   READ MORE (long text on every post type collapses to a few lines)
   ========================================================= */
(function setupReadMore(){
  const selector=".post-caption, [data-content-key] > p, [data-content-key] > div > p";
  const seen=new WeakSet();
  const measure=el=>{
    if(!el.isConnected || el.classList.contains("ef-expanded")) return;
    const overflowing=el.scrollHeight>el.clientHeight+1;
    const next=el.nextElementSibling;
    const btn=next&&next.classList.contains("ef-read-more")?next:null;
    if(overflowing&&!btn){
      const b=document.createElement("button");
      b.type="button";b.className="text-link ef-read-more";b.textContent="Read more";
      b.setAttribute("aria-expanded","false");
      el.insertAdjacentElement("afterend",b);
    }else if(!overflowing&&btn){
      btn.remove();
    }
  };
  // Elements on hidden pages are measured once they actually become visible.
  const io="IntersectionObserver" in window ? new IntersectionObserver(entries=>{
    entries.forEach(entry=>{ if(entry.isIntersecting) measure(entry.target); });
  },{rootMargin:"200px 0px"}) : null;
  const scan=root=>{
    const found=[];
    if(root.matches?.(selector)) found.push(root);
    root.querySelectorAll?.(selector).forEach(el=>found.push(el));
    found.forEach(el=>{
      if(seen.has(el)) return;
      seen.add(el);
      el.classList.add("ef-clamp");
      if(io) io.observe(el); else measure(el);
    });
  };
  scan(document);
  /* UPDATE 29: watch the whole page, so cards inside the post viewer overlay also get "Read more" */
  new MutationObserver(records=>{
    records.forEach(r=>r.addedNodes.forEach(n=>{ if(n.nodeType===1) scan(n); }));
  }).observe(document.body,{childList:true,subtree:true});
  let resizeTimer=null;
  window.addEventListener("resize",()=>{
    clearTimeout(resizeTimer);
    resizeTimer=setTimeout(()=>document.querySelectorAll(".ef-clamp").forEach(el=>{ if(el.offsetParent!==null) measure(el); }),180);
  });
  document.addEventListener("click",e=>{
    const btn=e.target.closest?.(".ef-read-more");
    if(!btn) return;
    const text=btn.previousElementSibling;
    if(!text) return;
    const open=!text.classList.contains("ef-expanded");
    text.classList.toggle("ef-expanded",open);
    btn.textContent=open?"Show less":"Read more";
    btn.setAttribute("aria-expanded",String(open));
    if(!open && text.getBoundingClientRect().top<72){
      text.scrollIntoView({behavior:"smooth",block:"center"});
    }
  });
})();

/* =========================================================
   SMOOTH SCROLL LOADER (thin bar that fills/drains as you scroll down/up)
   ========================================================= */
(function setupScrollLoader(){
  if(!document.body) return;
  const bar=document.createElement("div");
  bar.className="ef-scroll-loader";
  bar.setAttribute("aria-hidden","true");
  bar.innerHTML="<span></span>";
  document.body.appendChild(bar);
  const fill=bar.firstElementChild;
  let ticking=false,lastY=window.scrollY,hideTimer=null;
  const update=()=>{
    ticking=false;
    const max=Math.max(1,document.documentElement.scrollHeight-window.innerHeight);
    const y=Math.max(0,Math.min(window.scrollY,max));
    fill.style.transform=`scaleX(${Math.max(0.04,y/max).toFixed(4)})`;
    if(y!==lastY) bar.dataset.dir=y<lastY?"up":"down";
    lastY=y;
    bar.classList.add("is-active");
    clearTimeout(hideTimer);
    hideTimer=setTimeout(()=>bar.classList.remove("is-active"),900);
  };
  window.addEventListener("scroll",()=>{ if(!ticking){ ticking=true; requestAnimationFrame(update); } },{passive:true});
})();

/* =========================================================
   INITIAL APP LOAD
   ========================================================= */

function safeRenderAll(){
  try{ if(typeof renderAll==="function"){ renderAll(); } }
  catch(err){ console.error("EliteFounders renderAll failed:", err); }
}

function safeSetupFilters(){
  try{ if(typeof setupFilters==="function"){ setupFilters(); } }
  catch(err){ console.error("EliteFounders filters setup failed:", err); }
}

try{ if(typeof currentUser!=="undefined" && currentUser && typeof updateAuthUI==="function") updateAuthUI(); }catch(_){ }
safeRenderAll();
safeSetupFilters();

/* =========================================================
   AUTH + COMMUNITY DATA
   ========================================================= */

(async()=>{
  const uidNow=()=>{ try{ return (typeof currentUser!=="undefined" && currentUser) ? currentUser.id : null; }catch(_){ return null; } };
  let feedUser=null;

  /* Sign-in check and the community feed now load AT THE SAME TIME (before: one after the other). */
  const authP=(async()=>{
    try{
      if(typeof initAuth==="function"){ await initAuth(); }
    }catch(err){
      console.error("EliteFounders auth init failed:", err);
      toast("Authentication could not be initialized.");
    }
  })();
  const feedP=(async()=>{
    try{
      if(typeof loadCommunityData==="function"){ await loadCommunityData(); feedUser=uidNow(); }
    }catch(err){
      console.error("EliteFounders community load failed:", err);
    }
  })();

  await authP;
  /* The feed shows skeleton cards while it loads, so the splash no longer waits for it. */
  if(window.__EFStatus){ window.__EFStatus.ready(); }
  await feedP;

  /* If the feed finished before we knew who is signed in, load it once more so liked hearts are right. */
  if(uidNow() && feedUser!==uidNow()){
    try{ await loadCommunityData(); }catch(err){ console.error("EliteFounders community reload failed:", err); }
  }
})();

// Safety net: never leave users stuck on the loading screen on a slow connection
setTimeout(()=>{ if(window.__EFStatus){ window.__EFStatus.ready(); } },8000);

/* Keep the direct-message composer inside the visible Android/iOS keyboard viewport. */
(function setupChatVisualViewport(){
  /* Android (Chrome / the installed app) now resizes the page itself when the keyboard opens
     (viewport meta: interactive-widget=resizes-content), so the chat just fills the screen and no script
     has to change its height. That script was the main cause of the chat flickering on Android.
     iPhone/iPad still need it, so it stays for them, but throttled to one update per frame. */
  const isAndroid = /Android/i.test(navigator.userAgent || '');
  if (isAndroid) { document.documentElement.classList.add('ef-android'); return; }
  let last = 0, queued = false;
  const applyChatViewport = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      const modal = document.getElementById('chatModal');
      if (!modal || !window.visualViewport) return;
      const height = Math.max(260, Math.round(window.visualViewport.height));
      if (Math.abs(height - last) < 2) return;
      last = height;
      modal.style.setProperty('--ef-available-height', height + 'px');
      if (modal.classList.contains('show') && document.activeElement?.id === 'chatInput') {
        const messages = document.getElementById('chatMessages');
        if (messages) messages.scrollTop = messages.scrollHeight;
      }
    });
  };
  if (window.visualViewport) window.visualViewport.addEventListener('resize', applyChatViewport, { passive: true });
  window.addEventListener('resize', applyChatViewport, { passive: true });
  document.addEventListener('focusin', e => { if (e.target?.id === 'chatInput') setTimeout(applyChatViewport, 80); });
  applyChatViewport();
})();
