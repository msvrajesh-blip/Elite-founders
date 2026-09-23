// 03 — Community data loading and Explore/People rendering

let dbIdeas=[],dbLaunches=[],dbPeople=[],dbProjects=[];
async function loadPeopleFromDatabase(query=""){
  if(!requireSupabase()) return false;
  const q=String(query||"").trim().toLowerCase();

  // Read the complete public profile rows first, then filter in the browser.
  // This keeps the People page independent of optional columns and PostgREST
  // filter syntax and makes it easier to diagnose a real database/RLS error.
  const {data,error}=await efSupabase
    .from("profiles")
    .select("*");

  if(error){
    console.error("People/profile query failed:",error);
    const grid=document.getElementById("peopleGrid");
    if(grid) grid.innerHTML=`<div class="empty" style="grid-column:1/-1"><strong>Could not load profiles.</strong><br><small>${escapeHtml(error.message||"Supabase rejected the profiles request.")}</small></div>`;
    return false;
  }

  const rows=(data||[]).map(p=>({
    id:p.id,
    name:p.name||"Founder",
    avatar_url:p.avatar_url||null,
    offer:p.offer||"Builder",
    looking_for:p.looking_for||"Open to building",
    created_at:p.created_at||null,
    handle:"@"+(p.name||"founder").toLowerCase().replace(/[^a-z0-9]+/g,""),
    role:p.offer||"Builder",
    skills:p.looking_for||"Community"
  }));

  dbPeople=q
    ? rows.filter(x=>`${x.name} ${x.offer} ${x.looking_for}`.toLowerCase().includes(q))
    : rows;

  // Newest profiles first when created_at is available.
  dbPeople.sort((a,b)=>{
    const aa=a.created_at?Date.parse(a.created_at):0;
    const bb=b.created_at?Date.parse(b.created_at):0;
    return bb-aa;
  });

  renderPeople(false);
  return true;
}
async function loadCommunityData(){
  if(!requireSupabase()) return;
  const peoplePromise=loadPeopleFromDatabase(document.getElementById("peopleSearch")?.value||"");
  const [peopleOk,ideasRes,launchesRes]=await Promise.all([
    peoplePromise,
    efSupabase.from("ideas").select("*").order("created_at",{ascending:false}),
    efSupabase.from("launches").select("*").order("created_at",{ascending:false})
  ]);
  if(ideasRes.error) console.warn("ideas",ideasRes.error.message);
  if(launchesRes.error) console.warn("launches",launchesRes.error.message);
  dbIdeas=(ideasRes.data||[]).map(i=>({id:i.id,title:i.title||"Untitled idea",text:i.description||i.text||"",person:i.profile_name||i.name||"Community member",type:i.category||"Idea",category:i.category||"Idea",skills:i.skills||[]}));
  dbLaunches=(launchesRes.data||[]).map(l=>({id:l.id,title:l.title||"Untitled launch",text:l.description||l.text||"",person:l.profile_name||l.name||"Community member",category:l.category||"Launch",url:l.url||l.project_url||l.website_url||""}));
  renderAll();
}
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
