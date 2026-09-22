// ---- Live data pulled from the database (populated by auth.js) ----
let dbIdeas=[],dbLaunches=[],dbPeople=[],dbProjects=[];

function renderAll(){
  const visibleIdeas=dbIdeas.length?dbIdeas:ideas;
  const visibleLaunches=dbLaunches.length?dbLaunches:launches;
  document.getElementById("homeSignals").innerHTML=signals.map(signalCard).join("");
  document.getElementById("homeIdeas").innerHTML=visibleIdeas.map(ideaCard).join("");
  document.getElementById("boardGrid").innerHTML=visibleIdeas.map(ideaCard).join("");
  document.getElementById("launchGrid").innerHTML=visibleLaunches.map(launchCard).join("");
  document.getElementById("promoGrid").innerHTML=promos.map(promoCard).join("");
  renderPeople();renderExplore();
}
function renderPeople(){
  const input=document.getElementById("peopleSearch");
  const q=(input?.value||"").trim().toLowerCase();
  const arr=dbPeople.filter(x=>`${x.name||""} ${x.offer||""} ${x.looking_for||""}`.toLowerCase().includes(q));
  const grid=document.getElementById("peopleGrid");
  if(!grid)return;
  grid.innerHTML=arr.length
    ?arr.map(personCard).join("")
    :`<div class="empty" style="grid-column:1/-1">No profiles found yet.</div>`;
}
let category="All";
function renderExplore(){let q=(document.getElementById("exploreSearch")?.value||"").toLowerCase();const visibleIdeas=dbIdeas.length?dbIdeas:ideas;const visibleLaunches=dbLaunches.length?dbLaunches:launches;let all=[...signals.map(x=>({kind:"signal",...x})),...visibleIdeas.map(x=>({kind:"idea",label:"Idea",...x})),...visibleLaunches.map(x=>({kind:"launch",label:x.category||"Launch",...x}))];let filtered=all.filter(x=>JSON.stringify(x).toLowerCase().includes(q));if(category!=="All")filtered=filtered.filter(x=>(x.label||"").toLowerCase()===category.toLowerCase() || (category==="launch"&&x.kind==="launch"));document.getElementById("exploreGrid").innerHTML=filtered.map(x=>x.kind==="idea"?ideaCard(x):x.kind==="launch"?launchCard(x):signalCard(x)).join("")||`<div class="empty" style="grid-column:1/-1">No results found.</div>`}
function setupFilters(){
  const wrap=document.getElementById("exploreFilters");
  if(!wrap)return;
  wrap.innerHTML="";
  ["All","Technology","Tools","Startups","Idea","Launches"].forEach((x,i)=>{
    const b=document.createElement("button");
    b.type="button";
    b.className="filter"+(i===0?" active":"");
    b.textContent=x;
    b.dataset.exploreFilter=x;
    wrap.appendChild(b);
  });
}

// ---- Page navigation + drawer ----
function showPage(id){document.querySelectorAll(".page").forEach(p=>p.classList.remove("active"));const page=document.getElementById(id);if(page)page.classList.add("active");closeMenu();window.scrollTo({top:0,behavior:"smooth"});if(id==="people"&&efSupabase){loadPeopleFromDatabase(document.getElementById("peopleSearch")?.value||"")}if(id==="profile"&&efSupabase&&currentUser){loadCurrentProfile()}}
function openMenu(){document.getElementById("drawer").classList.add("show");document.getElementById("backdrop").classList.add("show")}
function closeMenu(){document.getElementById("drawer").classList.remove("show");document.getElementById("backdrop").classList.remove("show")}
