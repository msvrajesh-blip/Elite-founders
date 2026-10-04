/* =========================================================
   ELITEFOUNDERS — LOADING & INTERNET STATUS
   ========================================================= */

(function(){

  // IMPORTANT:
  // These IDs must match the IDs used in index.html
  const loadingScreen = document.getElementById("loadingScreen");
  const offlineScreen = document.getElementById("offlineScreen");
  const retryButton = document.getElementById("retryButton");

  let appReady = false;

  function showOfflineScreen(){

    if(!offlineScreen) return;

    offlineScreen.style.display = "flex";

    if(loadingScreen){
      loadingScreen.style.display = "none";
    }

  }


  function hideOfflineScreen(){

    if(!offlineScreen) return;

    offlineScreen.style.display = "none";

  }


  function hideLoadingScreen(){

    if(!loadingScreen) return;

    loadingScreen.style.opacity = "0";
    loadingScreen.style.pointerEvents = "none";

    setTimeout(()=>{

      if(loadingScreen){
        loadingScreen.style.display = "none";
      }

    },220);

  }


  function showLoadingScreen(){

    if(!loadingScreen) return;

    loadingScreen.style.display = "flex";
    loadingScreen.style.opacity = "1";
    loadingScreen.style.pointerEvents = "auto";

  }


  function handleConnection(){

    if(!navigator.onLine){

      showOfflineScreen();

      return;
    }

    hideOfflineScreen();

    if(appReady){
      hideLoadingScreen();
    }

  }


  window.addEventListener("offline",()=>{

    showOfflineScreen();

  });


  window.addEventListener("online",()=>{

    hideOfflineScreen();

    if(appReady){
      hideLoadingScreen();
    }

  });


  if(retryButton){

    retryButton.addEventListener("click",()=>{

      if(!navigator.onLine){

        toast(
          "Still offline. Please check your connection."
        );

        return;
      }

      hideOfflineScreen();
      showLoadingScreen();

      window.location.reload();

    });

  }


  if(!navigator.onLine){

    showOfflineScreen();

  }


  window.__EFStatus = {

    ready(){

      appReady = true;

      if(navigator.onLine){

        hideOfflineScreen();

        hideLoadingScreen();

      }else{

        showOfflineScreen();

      }

    },


    loading(){

      appReady = false;

      if(navigator.onLine){

        hideOfflineScreen();
        showLoadingScreen();

      }else{

        showOfflineScreen();

      }

    },


    check: handleConnection

  };

})();



/* =========================================================
   ELITEFOUNDERS — MAIN UI
   ========================================================= */

document.querySelectorAll(".modal").forEach(m=>{

  m.addEventListener("click",e=>{

    if(e.target===m){
      m.classList.remove("show");
    }

  });

});



function toast(msg){

  let t=document.getElementById("toast");

  if(!t) return;

  t.textContent=msg;

  t.classList.add("show");

  clearTimeout(window.__t);

  window.__t=setTimeout(()=>{

    t.classList.remove("show");

  },2600);

}



/* =========================================================
   CLICK HANDLER
   ========================================================= */

document.addEventListener("click", async (event)=>{

  const filter=event.target.closest("[data-explore-filter]");

  if(filter){

    document
      .querySelectorAll("#exploreFilters .filter")
      .forEach(v=>v.classList.remove("active"));

    filter.classList.add("active");

    category=filter.dataset.exploreFilter;

    renderExplore();

    return;

  }


  const tabBtn=event.target.closest(".profile-tab");

  if(tabBtn){

    document
      .querySelectorAll(".profile-tab")
      .forEach(b=>b.classList.remove("active"));

    tabBtn.classList.add("active");

    const box=document.getElementById("profileBox");

    await renderProfileTab(
      box?.dataset.profileId,
      box?.dataset.isOwn==="true",
      tabBtn.dataset.tab
    );

    return;

  }


  const pageBtn=event.target.closest("[data-page]");

  if(
    pageBtn &&
    pageBtn.dataset.action!=="open-notifications"
  ){

    event.preventDefault();

    showPage(pageBtn.dataset.page);

    return;

  }


  const el=event.target.closest("[data-action]");

  if(!el) return;

  const action=el.dataset.action;

  try{

    if(action==="openMenu")
      openMenu();


    else if(action==="closeMenu")
      closeMenu();


    else if(action.startsWith("page-"))
      showPage(action.slice(5));


    else if(action==="openLogin")
      openLogin();


    else if(action==="my-profile"){

      if(currentUser)
        await loadCurrentProfile();

      showPage("profile");

    }


    else if(action==="openSignup")
      openSignup();


    else if(action==="editProfile")
      editProfile();


    else if(action==="openPromo")
      openPromo();


    else if(action==="close-login")
      closeModal("loginModal");


    else if(action==="close-signup")
      closeModal("signupModal");


    else if(action==="close-promo")
      closeModal("promoModal");


    else if(action==="google")
      await signInWithGoogle();


    else if(action==="email-login")
      await signInWithEmail();


    else if(action==="next-profile")
      nextProfileStep();


    else if(action==="back-account")
      backToAccountStep();


    else if(action==="skip-photo")
      skipProfilePhoto();


    else if(action==="finish-profile")
      await finishProfileSetup();


    else if(action==="add-project")
      addProject();


    else if(action==="remove-project")
      removeProject(el);


    else if(action==="view-profile")
      await viewProfile(
        el.dataset.profileId || ""
      );


    else if(action==="toggle-follow")
      await toggleFollow(
        el.dataset.profileId || ""
      );


    else if(action==="load-people")
      await loadPeople();


    else if(action==="logout")
      await signOutUser();


    else if(action==="submit-promo"){

      toast("Request saved for the frontend demo");

      closeModal("promoModal");

    }


    else if(action==="openLaunch"){

      if(!currentUser){

        toast("Please sign in to launch a product");

        openLogin();

        return;

      }

      resetLaunchForm();

      document
        .getElementById("launchModal")
        .classList.add("show");

    }


    else if(action==="close-launch"){

      closeModal("launchModal");

      resetLaunchForm();

    }


    else if(action==="submit-launch")
      await submitLaunch();


    else if(action==="edit-launch")
      openEditLaunch(el.dataset.launchId);


    else if(action==="delete-launch")
      await deleteLaunch(el.dataset.launchId);


    else if(action==="skip-launch-photo")
      skipLaunchPhoto();


    else if(action==="openIdea"){

      if(!currentUser){

        toast("Please sign in to post an idea");

        openLogin();

        return;

      }

      resetIdeaForm();

      document
        .getElementById("ideaModal")
        .classList.add("show");

    }


    else if(action==="close-idea"){

      closeModal("ideaModal");

      resetIdeaForm();

    }


    else if(action==="submit-idea")
      await submitIdea();


    else if(action==="edit-idea")
      openEditIdea(el.dataset.ideaId);


    else if(action==="delete-idea")
      await deleteIdea(el.dataset.ideaId);


    else if(action==="openStartup"){

      if(!currentUser){

        toast("Please sign in to post startup news");

        openLogin();

        return;

      }

      resetStartupForm();

      document
        .getElementById("startupModal")
        .classList.add("show");

    }


    else if(action==="close-startup"){

      closeModal("startupModal");

      resetStartupForm();

    }


    else if(action==="submit-startup")
      await submitStartup();


    else if(action==="edit-startup")
      openEditStartup(el.dataset.startupId);


    else if(action==="delete-startup")
      await deleteStartup(el.dataset.startupId);


    else if(action==="openTool"){

      if(!currentUser){

        toast("Please sign in to share a tool");

        openLogin();

        return;

      }

      resetToolForm();

      document
        .getElementById("toolModal")
        .classList.add("show");

    }


    else if(action==="close-tool"){

      closeModal("toolModal");

      resetToolForm();

    }


    else if(action==="submit-tool")
      await submitTool();


    else if(action==="edit-tool")
      openEditTool(el.dataset.toolId);


    else if(action==="delete-tool")
      await deleteTool(el.dataset.toolId);


    else if(action==="openPost"){

      if(!currentUser){

        toast("Please sign in to post");

        openLogin();

        return;

      }

      resetPostForm();

      document
        .getElementById("postModal")
        .classList.add("show");

    }


    else if(action==="close-post"){

      closeModal("postModal");

      resetPostForm();

    }


    else if(action==="submit-post")
      await submitPost();


    else if(action==="edit-post")
      openEditPost(el.dataset.postId);


    else if(action==="delete-post")
      await deletePost(el.dataset.postId);


    else if(action==="toggle-comments")
      await toggleComments(
        el.dataset.postType,
        el.dataset.postId,
        el
      );


    else if(action==="submit-comment"){

      const wrap=document.getElementById(
        `comments-${el.dataset.postType}-${el.dataset.postId}`
      );

      await submitComment(
        el.dataset.postType,
        el.dataset.postId,
        wrap
      );

    }


    else if(action==="delete-comment"){

      const wrap=document.getElementById(
        `comments-${el.dataset.postType}-${el.dataset.postId}`
      );

      await deleteComment(
        el.dataset.commentId,
        el.dataset.postType,
        el.dataset.postId,
        wrap
      );

    }


    else if(action==="toggle-like")
      await toggleLike(
        el.dataset.postType,
        el.dataset.postId
      );


    else if(action==="open-notifications")
      await openNotifications();


    else if(action==="close-notifications")
      closeModal("notificationsModal");


    else if(action==="open-chat-btn")
      await openChat(el.dataset.profileId);


    else if(action==="close-chat")
      closeChat();


    else if(action==="send-message")
      await sendMessage();


    else if(action==="open-inbox")
      await openInbox();


    else if(action==="close-inbox")
      closeModal("inboxModal");


    else if(action==="open-chat-from-inbox"){

      closeModal("inboxModal");

      await openChat(el.dataset.otherId);

    }


    else if(action==="toggle-seen-status")
      await toggleSeenStatus();

  }catch(err){

    console.error(
      "EliteFounders UI action failed:",
      err
    );

    toast(
      "Something went wrong. Please try again."
    );

  }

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

  if(event.target.id==="exploreSearch"){

    renderExplore();

  }


  if(event.target.id==="peopleSearch"){

    loadPeopleFromDatabase(
      event.target.value || ""
    );

  }

});



/* =========================================================
   CHANGE HANDLERS
   ========================================================= */

document.addEventListener("change",event=>{

  if(event.target.id==="profilePhotoInput"){

    previewProfilePhoto(event);

  }


  if(event.target.id==="coverPhotoInput"){

    uploadCoverPhotoFromInput(event);

  }


  if(event.target.id==="launchImageInput"){

    previewLaunchPhoto(event);

  }


  if(event.target.id==="postImageInput"){

    previewPostPhoto(event);

  }

});



/* =========================================================
   INITIAL APP LOAD
   ========================================================= */

function safeRenderAll(){

  try{

    if(typeof renderAll==="function"){

      renderAll();

    }

  }catch(err){

    console.error(
      "EliteFounders renderAll failed:",
      err
    );

  }

}



function safeSetupFilters(){

  try{

    if(typeof setupFilters==="function"){

      setupFilters();

    }

  }catch(err){

    console.error(
      "EliteFounders filters setup failed:",
      err
    );

  }

}



safeRenderAll();

safeSetupFilters();



/* =========================================================
   AUTH + COMMUNITY DATA
   ========================================================= */

(async()=>{

  try{

    if(typeof initAuth==="function"){

      await initAuth();

    }

  }catch(err){

    console.error(
      "EliteFounders auth init failed:",
      err
    );

    toast(
      "Authentication could not be initialized."
    );

  }


  try{

    if(typeof loadCommunityData==="function"){

      await loadCommunityData();

    }

  }catch(err){

    console.error(
      "EliteFounders community load failed:",
      err
    );

  }


  /*
   * Everything required for the initial UI has now been
   * attempted. Remove the loading screen unless the device
   * is currently offline.
   */

  if(window.__EFStatus){

    window.__EFStatus.ready();

  }

})();
