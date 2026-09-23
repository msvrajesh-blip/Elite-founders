// 04 — Navigation, menus, profile setup UI helpers

function showPage(id){document.querySelectorAll(".page").forEach(p=>p.classList.remove("active"));const page=document.getElementById(id);if(page)page.classList.add("active");closeMenu();window.scrollTo({top:0,behavior:"smooth"});if(id==="people"&&efSupabase){loadPeopleFromDatabase(document.getElementById("peopleSearch")?.value||"")}}
function openMenu(){document.getElementById("drawer").classList.add("show");document.getElementById("backdrop").classList.add("show")}
function closeMenu(){document.getElementById("drawer").classList.remove("show");document.getElementById("backdrop").classList.remove("show")}


let editingProfile=false;let profilePhotoFile=null;let currentUser=null;
function openLogin(){closeModal("signupModal");if(currentUser){showPage("profile");return}document.getElementById("loginModal").classList.add("show")}
function openSignup(edit=false){if(!currentUser&&!edit){closeModal("loginModal")}editingProfile=edit;resetSignupSteps();if(edit)loadProfileIntoEditor();document.getElementById("signupModal").classList.add("show")}
function editProfile(){if(!currentUser){openLogin();return}openSignup(true)}
function openPromo(){document.getElementById("promoModal").classList.add("show")}
function closeModal(id){document.getElementById(id).classList.remove("show")}
function resetSignupSteps(){document.getElementById("setupAccount").classList.toggle("active",!editingProfile);document.getElementById("setupProfile").classList.toggle("active",editingProfile);document.getElementById("signupTitle").textContent=editingProfile?"Edit your profile":"Create your account";document.getElementById("signupSub").textContent=editingProfile?"Update the details the community sees.":"Set up your founder profile."}
function nextProfileStep(){const n=document.getElementById("signupName").value.trim();const e=document.getElementById("signupEmail").value.trim();const pw=document.getElementById("signupPassword").value;if(!n||!e||(!editingProfile&&!pw)){toast("Please fill in the required account details");return}document.getElementById("setupAccount").classList.remove("active");document.getElementById("setupProfile").classList.add("active")}
function backToAccountStep(){if(editingProfile){closeModal("signupModal");return}document.getElementById("setupProfile").classList.remove("active");document.getElementById("setupAccount").classList.add("active")}
function previewProfilePhoto(e){const file=e.target.files?.[0];if(!file)return;profilePhotoFile=file;const reader=new FileReader();reader.onload=()=>{document.getElementById("setupPhotoPreview").innerHTML=`<img src="${reader.result}" alt="Profile photo">`};reader.readAsDataURL(file)}
function skipProfilePhoto(){profilePhotoFile=null;document.getElementById("setupPhotoPreview").innerHTML="Photo";document.getElementById("profilePhotoInput").value="";toast("You can add a photo later")}
function addProject(value="") {
  const wrap=document.getElementById("projectInputs");
  if(!wrap)return;
  const row=document.createElement("div");
  row.className="project-row";
  row.innerHTML=`<input class="project-name" placeholder="Project name or link" value="${escapeHtml(value)}"><button type="button" class="remove-project" data-action="remove-project">×</button>`;
  wrap.appendChild(row);
}
function removeProject(btn){
  const rows=document.querySelectorAll("#projectInputs .project-row");
  if(rows.length===1){rows[0].querySelector("input").value="";return;}
  btn.closest(".project-row")?.remove();
}
function escapeHtml(v){return String(v??"").replace(/[&<>"']/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[m]))}
