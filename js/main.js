document.querySelectorAll(".modal").forEach(m=>m.addEventListener("click",e=>{if(e.target===m)m.classList.remove("show")}));
function toast(msg){let t=document.getElementById("toast");t.textContent=msg;t.classList.add("show");clearTimeout(window.__t);window.__t=setTimeout(()=>t.classList.remove("show"),2600)}

document.addEventListener("click", async (event)=>{
  const filter=event.target.closest("[data-explore-filter]");
  if(filter){
    document.querySelectorAll("#exploreFilters .filter").forEach(v=>v.classList.remove("active"));
    filter.classList.add("active");
    category=filter.dataset.exploreFilter==="Launches"?"launch":filter.dataset.exploreFilter;
    renderExplore();
    return;
  }
  const pageBtn=event.target.closest("[data-page]");
  if(pageBtn){event.preventDefault();showPage(pageBtn.dataset.page);return;}
  const el=event.target.closest("[data-action]");
  if(!el)return;
  const action=el.dataset.action;
  try{
    if(action==="openMenu")openMenu();
    else if(action==="closeMenu")closeMenu();
    else if(action.startsWith("page-"))showPage(action.slice(5));
    else if(action==="openLogin")openLogin();
    else if(action==="my-profile"){if(currentUser)await loadCurrentProfile();showPage("profile");}
    else if(action==="openSignup")openSignup();
    else if(action==="editProfile")editProfile();
    else if(action==="openPromo")openPromo();
    else if(action==="close-login")closeModal("loginModal");
    else if(action==="close-signup")closeModal("signupModal");
    else if(action==="close-promo")closeModal("promoModal");
    else if(action==="google")await signInWithGoogle();
    else if(action==="email-login")await signInWithEmail();
    else if(action==="next-profile")nextProfileStep();
    else if(action==="back-account")backToAccountStep();
    else if(action==="skip-photo")skipProfilePhoto();
    else if(action==="finish-profile")await finishProfileSetup();
    else if(action==="add-project")addProject();
    else if(action==="remove-project")removeProject(el);
    else if(action==="view-profile")await viewProfile(el.dataset.profileId||"");
    else if(action==="load-people")await loadPeople();
    else if(action==="logout")await signOutUser();
    else if(action==="submit-promo"){toast("Request saved for the frontend demo");closeModal("promoModal");}
    else if(action==="openLaunch"){if(!currentUser){toast("Please sign in to launch a product");openLogin();return}resetLaunchForm();document.getElementById("launchModal").classList.add("show");}
    else if(action==="close-launch"){closeModal("launchModal");resetLaunchForm();}
    else if(action==="submit-launch")await submitLaunch();
    else if(action==="edit-launch")openEditLaunch(el.dataset.launchId);
    else if(action==="delete-launch")await deleteLaunch(el.dataset.launchId);
    else if(action==="skip-launch-photo")skipLaunchPhoto();
  }catch(err){
    console.error("EliteFounders UI action failed:",err);
    toast("Something went wrong. Please try again.");
  }
});

document.addEventListener("input",event=>{
  if(event.target.id==="exploreSearch")renderExplore();
  if(event.target.id==="peopleSearch"){loadPeopleFromDatabase(event.target.value||"");}
});
document.addEventListener("change",event=>{
  if(event.target.id==="profilePhotoInput")previewProfilePhoto(event);
  if(event.target.id==="launchImageInput")previewLaunchPhoto(event);
});

// ---- Bootstrap ----
renderAll();
setupFilters();
(async()=>{
  try{await initAuth();}catch(err){console.error("EliteFounders auth init failed:",err);toast("Authentication could not be initialized.");}
  try{await loadCommunityData();}catch(err){console.error("EliteFounders community load failed:",err);}
})();