function emptyRail(message){return `<div class="rail-empty">${escapeHtml(message)}</div>`}

// ---- Live data pulled from the database (populated by auth.js) ----
let boardFilter="All";
let dbIdeas=[],dbLaunches=[],dbPeople=[],dbProjects=[],dbStartups=[],dbTools=[],dbPosts=[];

function renderAll(){
  const visibleIdeas=dbIdeas;
  const visibleLaunches=dbLaunches;
  const signalsEl=document.getElementById("homeSignals");
  if(signalsEl) signalsEl.innerHTML=signals.map(signalCard).join("");
  const homePosts=document.getElementById("homePosts");
  if(homePosts) homePosts.innerHTML=(dbPosts.slice(0,10).map(postCard).join("")) || emptyRail("Posts will appear here when the community shares them.");
  const homeLaunches=document.getElementById("homeLaunches");
  if(homeLaunches) homeLaunches.innerHTML=(visibleLaunches.slice(0,10).map(launchCard).join("")) || emptyRail("New launches will appear here as members share their products.");
  const homeIdeas=document.getElementById("homeIdeas");
  if(homeIdeas) homeIdeas.innerHTML=(visibleIdeas.slice(0,10).map(ideaCard).join("")) || emptyRail("Be the first to share an idea.");
  const homePeople=document.getElementById("homePeople");
  if(homePeople) homePeople.innerHTML=([...dbPeople].sort((x,y)=>(efPct(y)||0)-(efPct(x)||0)).slice(0,10).map(personCard).join("")) || emptyRail("New builder profiles will appear here.");
  renderBoard();
  document.getElementById("launchGrid").innerHTML=visibleLaunches.map(launchCard).join("")||`<div class="empty" style="grid-column:1/-1">No launches yet. Be the first to launch your product.</div>`;
  efPromos(`<div class="empty" style="grid-column:1/-1">No featured companies yet. Request a feature to appear here.</div>`);
  renderPeople();renderExplore();
}

function renderBoard(){
  const grid=document.getElementById("boardGrid");
  if(!grid)return;
  const all=dbIdeas;
  const list=boardFilter==="All"?all:all.filter(x=>(x.category||x.type||"Idea")===boardFilter);
  grid.innerHTML=list.length?list.map(ideaCard).join(""):`<div class="empty" style="grid-column:1/-1">Nothing here yet. Be the first to post.</div>`;
}

/* Rebuild only when the cards really changed: rebuilding made avatars and badges blink. */
function efPut(el,html){
  if(el.__efHtml===html&&el.__efFirst&&el.__efFirst.parentNode===el)return;
  el.innerHTML=html;el.__efHtml=html;el.__efFirst=el.firstElementChild;
}

function renderPeople(){
  const input=document.getElementById("peopleSearch");
  const q=(input?.value||"").trim().toLowerCase();
  const arr=dbPeople.filter(x=>efMatch(x,q)).sort((x,y)=>(efMatch(y,q)-efMatch(x,q))||((efPct(y)||0)-(efPct(x)||0)));
  const grid=document.getElementById("peopleGrid");
  if(!grid)return;
  efPut(grid,arr.length
    ?arr.map(personCard).join("")
    :`<div class="empty" style="grid-column:1/-1">No profiles found yet.</div>`);
  const homePeople=document.getElementById("homePeople");
  if(homePeople) efPut(homePeople,dbPeople.slice(0,10).map(personCard).join("") || emptyRail("New builder profiles will appear here."));
}

let category="All";

function renderExplore(){
  const q=(document.getElementById("exploreSearch")?.value||"").toLowerCase();

  let all=[
    ...dbPosts.map(x=>({kind:"post",...x})),
    ...dbIdeas.map(x=>({kind:"idea",...x})),
    ...dbStartups.map(x=>({kind:"startup",...x})),
    ...dbTools.map(x=>({kind:"tool",...x})),
    ...dbLaunches.map(x=>({kind:"launch",...x}))
  ];

  all.sort((a,b)=>(Date.parse(b.created_at||0)||0)-(Date.parse(a.created_at||0)||0));

  let filtered=all.filter(x=>JSON.stringify(x).toLowerCase().includes(q));

  if(category==="following"){filtered=(typeof currentUser!=="undefined"&&currentUser&&window.efFollowing)?filtered.filter(x=>window.efFollowing.has(x.profile_id)):[];}
  else if(category!=="All")filtered=filtered.filter(x=>x.kind===category);

  const efGridHtml=filtered.map(x=>{
    let html=x.kind==="post"?postCard(x):x.kind==="idea"?ideaCard(x):x.kind==="startup"?startupCard(x):x.kind==="tool"?toolCard(x):launchCard(x);
    return html.replace('<article class="card', `<article data-content-key="${escapeHtml(x.kind)}:${escapeHtml(x.id||"")}" class="card`);
  }).join("")||`<div class="empty" style="grid-column:1/-1">${category==="following"?(typeof currentUser!=="undefined"&&currentUser?"Follow builders and their posts will show up here.":"Sign in and follow builders to build your own feed."):"No results found."}</div>`;
  /* Only touch the DOM when the cards really changed - re-rendering identical HTML made the grid flicker. */
  const efGrid=document.getElementById("exploreGrid");
  if(efGrid && efGrid.__efHtml!==efGridHtml){ efGrid.__efHtml=efGridHtml; efGrid.innerHTML=efGridHtml; }
}

function setupFilters(){
  const wrap=document.getElementById("exploreFilters");
  if(!wrap)return;
  wrap.innerHTML="";

  [["All","All"],["following","Following"],["post","Posts"],["idea","Ideas"],["startup","Startups"],["tool","Tools"],["launch","Launches"]].forEach(([val,label],i)=>{
    const b=document.createElement("button");
    b.type="button";
    b.className="filter"+(i===0?" active":"");
    b.textContent=label;
    b.dataset.exploreFilter=val;
    wrap.appendChild(b);
  });
}

// ---- Page navigation + drawer (history-aware, so back/forward work) ----
function showPage(id, pushHistory = true){
  document.querySelectorAll(".page").forEach(p=>p.classList.remove("active"));
  const page=document.getElementById(id);
  if(page)page.classList.add("active");
  // Keep the mobile liquid-glass tab bar in sync with the existing page router.
  const activeTab = id === "people" ? "search" : id === "profile" ? "profile" : id;
  document.querySelectorAll("#efLiquidTabbar [data-bottom-tab]").forEach(tab=>{
    const isActive = tab.dataset.bottomTab === activeTab;
    tab.classList.toggle("active", isActive);
    if(isActive) tab.setAttribute("aria-current", "page");
    else tab.removeAttribute("aria-current");
  });
  closeMenu();
  window.scrollTo({top:0,behavior:"smooth"});
  if(pushHistory){
    history.pushState({efPage:id}, "", "#"+id);
  }
  if(id==="people"&&efSupabase){
    loadPeopleFromDatabase(document.getElementById("peopleSearch")?.value||"");
  }
}

function openMenu(){
  document.getElementById("drawer").classList.add("show");
  document.getElementById("backdrop").classList.add("show")
}

function closeMenu(){
  document.getElementById("drawer").classList.remove("show");
  document.getElementById("backdrop").classList.remove("show")
}
var efPromoHtml="",efPromoAt=0;
function efPromos(empty){
  const g=document.getElementById("promoGrid"); if(!g) return;
  g.innerHTML=efPromoHtml||empty;
  if(Date.now()-efPromoAt<30000) return;
  let c=null; try{c=efSupabase;}catch(e){} if(!c) return;
  efPromoAt=Date.now();
  c.from("promos").select("*").order("created_at",{ascending:false}).limit(30).then(async r=>{ if(r.error) return; efPromoHtml=(await efPromoOwners(c,r.data||[])).map(promoCard).join(""); g.innerHTML=efPromoHtml||empty; });
}
