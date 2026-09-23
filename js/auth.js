// 05 — Authentication, profiles, projects and Supabase persistence

async function signInWithEmail(){if(!requireSupabase())return;const email=document.getElementById("loginEmail").value.trim();const password=document.getElementById("loginPassword").value;if(!email||!password){toast("Enter your email and password");return}const {error}=await efSupabase.auth.signInWithPassword({email,password});if(error){toast(error.message);return}closeModal("loginModal");toast("Signed in")}
async function signInWithGoogle(){if(!requireSupabase())return;const {error}=await efSupabase.auth.signInWithOAuth({provider:"google",options:{redirectTo:window.location.origin+window.location.pathname}});if(error)toast(error.message)}
async function signOutUser(){if(!requireSupabase())return;const {error}=await efSupabase.auth.signOut();if(error){toast(error.message);return}currentUser=null;closeModal("signupModal");showPage("home");updateAuthUI();toast("Logged out")}
function updateAuthUI(){
  const btn=document.querySelector(".header-join");
  if(btn){
    btn.textContent=currentUser?"My Profile":"Join / Login";
    btn.dataset.action=currentUser?"my-profile":"openLogin";
  }
  const old=document.getElementById("drawerLogout");
  if(old)old.remove();
  const oldEdit=document.getElementById("drawerEditProfile");
  if(oldEdit)oldEdit.remove();
  if(currentUser){
    const nav=document.querySelectorAll(".drawer-nav")[1];
    if(nav){
      const edit=document.createElement("button");
      edit.id="drawerEditProfile"; edit.type="button"; edit.textContent="Edit profile"; edit.dataset.action="editProfile";
      nav.appendChild(edit);
      const b=document.createElement("button");
      b.id="drawerLogout"; b.type="button"; b.textContent="Log out"; b.dataset.action="logout";
      nav.appendChild(b);
    }
  }
}

async function uploadProfilePhoto(userId,file){if(!requireSupabase()||!file)return null;const ext=(file.name.split(".").pop()||"jpg").toLowerCase().replace(/[^a-z0-9]/g,"");const path=`${userId}/${Date.now()}.${ext||"jpg"}`;const {error}=await efSupabase.storage.from("avatars").upload(path,file,{upsert:true,contentType:file.type||"image/jpeg"});if(error){toast("Photo upload failed: create the avatars bucket and storage policies in Supabase");return null}const {data}=efSupabase.storage.from("avatars").getPublicUrl(path);return data.publicUrl}
async function saveProfileToDatabase(user,profile,projects){
  if (!requireSupabase()) return false;
  let avatarUrl=profile.avatar_url||null;
  if(profilePhotoFile)avatarUrl=await uploadProfilePhoto(user.id,profilePhotoFile);
  const {error:profileError}=await efSupabase.from("profiles").upsert({id:user.id,name:profile.name,avatar_url:avatarUrl,offer:profile.offer,looking_for:profile.looking_for,updated_at:new Date().toISOString()},{onConflict:"id"});
  if(profileError){toast("Profile save failed: "+profileError.message);return false}
  if(editingProfile){await efSupabase.from("projects").delete().eq("profile_id",user.id)}
  if(projects.length){const rows=projects.map(title=>({profile_id:user.id,title,description:""}));const {error}=await efSupabase.from("projects").insert(rows);if(error){toast("Projects could not be saved: "+error.message);return false}}
  return true;
}
async function finishProfileSetup(){
  if(!requireSupabase())return;
  const name=document.getElementById("signupName").value.trim();
  const email=document.getElementById("signupEmail").value.trim();
  if(!name){toast("Please enter your name");return}
  const projects=[...document.querySelectorAll("#projectInputs .project-name")].map(x=>x.value.trim()).filter(Boolean);
  const profile={name,avatar_url:null,offer:document.getElementById("signupOffer").value.trim(),looking_for:document.getElementById("signupLooking").value.trim()};
  const button=document.querySelector('#setupProfile .btn.primary');
  if(button){button.disabled=true;button.textContent=editingProfile?"Saving…":"Creating…"}
  try{
    if(!editingProfile){
      const password=document.getElementById("signupPassword").value;
      if(!email||!password){toast("Enter your email and password");return}
      const {data,error}=await efSupabase.auth.signUp({email,password,options:{data:{name},emailRedirectTo:"https://elitefounders.online/"}});
      if(error){toast(error.message);return}
      if(!data?.user){toast("Account could not be created");return}
      currentUser=data.session?.user||null;
      if(!data.session){
        localStorage.setItem("elitefounders_pending_profile",JSON.stringify({profile,projects}));
        closeModal("signupModal");
        toast("Account created. Check your email, then return to EliteFounders.");
        return;
      }
    }
    if(!currentUser){toast("Please verify your email, then sign in to finish your profile");return}
    const ok=await saveProfileToDatabase(currentUser,profile,projects);
    if(!ok)return;
    localStorage.removeItem("elitefounders_pending_profile");
    profilePhotoFile=null;
    editingProfile=false;
    closeModal("signupModal");
    await loadCurrentProfile();
    await loadPeopleFromDatabase("");
    showPage("profile");
    updateAuthUI();
    toast("Profile created");
  }finally{
    if(button){button.disabled=false;button.textContent="Create profile"}
  }
}
async function loadProfileIntoEditor(){if(!requireSupabase())return;if(!currentUser){toast("Please sign in first");return}const {data,error}=await efSupabase.from("profiles").select("*").eq("id",currentUser.id).maybeSingle();if(error){toast(error.message);return}document.getElementById("signupName").value=data?.name||currentUser.user_metadata?.name||"";document.getElementById("signupEmail").value=currentUser.email||"";document.getElementById("signupPassword").value="";document.getElementById("signupOffer").value=data?.offer||"";document.getElementById("signupLooking").value=data?.looking_for||"";document.getElementById("setupPhotoPreview").innerHTML=data?.avatar_url?`<img src="${escapeHtml(data.avatar_url)}" alt="Profile photo">`:"Photo";profilePhotoFile=null;document.getElementById("profilePhotoInput").value="";const {data:projects}=await efSupabase.from("projects").select("title").eq("profile_id",currentUser.id).order("created_at",{ascending:true});document.getElementById("projectInputs").innerHTML="";(projects?.length?projects:[{title:""}]).forEach(p=>addProject(p.title||""));document.getElementById("setupAccount").classList.remove("active");document.getElementById("setupProfile").classList.add("active")}
async function loadCurrentProfile(){
  if(!requireSupabase()||!currentUser)return false;
  const {data,error}=await efSupabase.from("profiles").select("*").eq("id",currentUser.id).maybeSingle();
  if(error){console.error("Current profile load failed",error);return false}
  if(!data){renderProfile({name:currentUser.user_metadata?.name||currentUser.email?.split("@")[0]||"Your Founder Profile",offer:"",looking_for:"",avatar_url:null,projects:[]},{publicView:false});return false}
  const {data:projects}=await efSupabase.from("projects").select("title,description").eq("profile_id",currentUser.id).order("created_at",{ascending:true});
  renderProfile({...data,projects:projects||[]},{publicView:false});
  return true;
}

function renderProfile(p, options={}){
  const publicView=!!options.publicView;
  document.getElementById("profileName").textContent=p.name||"Your Founder Profile";
  document.getElementById("profileHeadline").textContent="Founder on The EliteFounders";
  document.getElementById("profileOffer").textContent=p.offer||"Add your skills, experience or resources.";
  document.getElementById("profileLooking").textContent=p.looking_for||"Add the people, skills or opportunities you want.";
  document.getElementById("profileOffer").classList.toggle("profile-empty",!p.offer);
  document.getElementById("profileLooking").classList.toggle("profile-empty",!p.looking_for);
  document.getElementById("profilePhoto").innerHTML=p.avatar_url?`<img src="${escapeHtml(p.avatar_url)}" alt="${escapeHtml(p.name||"Profile photo")}">`:`<span>${(p.name||"EF").split(/\s+/).map(x=>x[0]).join("").slice(0,2).toUpperCase()}</span>`;
  document.getElementById("profileProjects").innerHTML=p.projects?.length?p.projects.map(x=>`<div class="project-item"><strong>${escapeHtml(x.title||x)}</strong><span>Project</span></div>`).join(""):`<div class="profile-empty">No projects listed yet.</div>`;
}
async function viewProfile(id){
  if(!requireSupabase()||!id)return;
  const {data,error}=await efSupabase.from("profiles").select("*").eq("id",id).maybeSingle();
  if(error||!data){toast("Profile could not be loaded");return}
  const {data:projects}=await efSupabase.from("projects").select("title,description").eq("profile_id",id).order("created_at",{ascending:true});
  renderProfile({...data,projects:projects||[]},{publicView:true});
  showPage("profile");
}
async function openLaunch(){
  if(!currentUser){openLogin();toast("Sign in to launch a project");return}
  const {data,error}=await efSupabase.from("profiles").select("id").eq("id",currentUser.id).maybeSingle();
  if(error){toast(error.message);return}
  if(!data){toast("Complete your founder profile before launching a project");showPage("profile");return}
  document.getElementById("launchTitle").value="";
  document.getElementById("launchCategory").value="Startup";
  document.getElementById("launchUrl").value="";
  document.getElementById("launchDescription").value="";
  document.getElementById("launchModal").classList.add("show");
}
async function submitLaunch(){
  if(!requireSupabase()||!currentUser){openLogin();return}
  const title=document.getElementById("launchTitle").value.trim();
  const description=document.getElementById("launchDescription").value.trim();
  const category=document.getElementById("launchCategory").value;
  const url=document.getElementById("launchUrl").value.trim();
  if(!title||!description){toast("Add a project name and description");return}
  const button=document.querySelector('#launchModal [data-action="submit-launch"]');
  if(button){button.disabled=true;button.textContent="Launching…"}
  try{
    const {error}=await efSupabase.from("launches").insert({profile_id:currentUser.id,title,description,category,url:url||null});
    if(error){console.error("Launch insert failed",error);toast("Could not launch: "+error.message);return}
    closeModal("launchModal");
    await loadCommunityData();
    showPage("launches");
    toast("Project launched");
  }finally{
    if(button){button.disabled=false;button.textContent="Launch project"}
  }
}
async function handleAuthState(user){
  currentUser=user;
  updateAuthUI();
  if(!user){
    renderProfile({name:"Your Founder Profile",offer:"",looking_for:"",avatar_url:null,projects:[]},{publicView:false});
    return;
  }
  const hasProfile=await loadCurrentProfile();
  const pending=localStorage.getItem("elitefounders_pending_profile");
  if(pending && !hasProfile){
    try{
      const parsed=JSON.parse(pending);
      editingProfile=true;
      document.getElementById("signupName").value=parsed.profile?.name||user.user_metadata?.name||"";
      document.getElementById("signupEmail").value=user.email||"";
      document.getElementById("signupPassword").value="";
      document.getElementById("signupOffer").value=parsed.profile?.offer||"";
      document.getElementById("signupLooking").value=parsed.profile?.looking_for||"";
      document.getElementById("projectInputs").innerHTML="";
      (parsed.projects?.length?parsed.projects:[""]).forEach(addProject);
      document.getElementById("setupAccount").classList.remove("active");
      document.getElementById("setupProfile").classList.add("active");
      document.getElementById("signupTitle").textContent="Finish your profile";
      document.getElementById("signupSub").textContent="Complete the details the community sees.";
      document.getElementById("signupModal").classList.add("show");
    }catch(e){console.error(e);localStorage.removeItem("elitefounders_pending_profile")}
  }
}

async function initAuth(){if(!requireSupabase())return;const {data}=await efSupabase.auth.getSession();await handleAuthState(data.session?.user||null);efSupabase.auth.onAuthStateChange((_event,session)=>{setTimeout(()=>handleAuthState(session?.user||null),0)});}
