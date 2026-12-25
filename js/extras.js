/* EliteFounders extras (additive): Following feed, matching, onboarding checklist, build streak,
   weekly leaderboard, launch of the week, share links, load more. Wraps existing functions; changes no design. */
(function(){
  "use strict";
  const $=id=>document.getElementById(id), esc=s=>escapeHtml(s);
  window.efFollowing=new Set(); window.EF_LIMIT=window.EF_LIMIT||40;
  let sentMsg=false;
  const me=()=>currentUser?dbPeople.find(p=>p.id===currentUser.id):null;
  const items=()=>[...dbPosts,...dbIdeas,...dbStartups,...dbTools,...dbLaunches];
  const wk=d=>{const t=new Date(d);t.setHours(0,0,0,0);t.setDate(t.getDate()-((t.getDay()+6)%7));return Math.round(t.getTime()/6048e5)};
  const STOP=new Set(["builder","open","building","community","founder","and","the","for","with","looking"]);
  const toks=s=>new Set(String(s||"").toLowerCase().split(/[^a-z0-9+#]+/).filter(w=>w.length>2&&!STOP.has(w)));
  const overlap=(a,b)=>{let n=0;a.forEach(w=>{if(b.has(w))n++});return n};

  async function loadMeta(){
    window.efFollowing=new Set(); sentMsg=false;
    if(!currentUser||!efSupabase) return;
    try{
      const f=await efSupabase.from("follows").select("following_id").eq("follower_id",currentUser.id);
      (f.data||[]).forEach(r=>window.efFollowing.add(r.following_id));
      const m=await efSupabase.from("messages").select("id",{count:"exact",head:true}).eq("sender_id",currentUser.id);
      sentMsg=(m.count||0)>0;
    }catch(e){console.warn("extras meta",e)}
  }

  function streak(uid){
    const w=new Set(items().filter(x=>x.profile_id===uid&&x.created_at).map(x=>wk(x.created_at)));
    const cw=wk(Date.now()); let c=w.has(cw)?cw:cw-1, n=0;
    while(w.has(c)){n++;c--}
    return {n,thisWeek:w.has(cw)};
  }

  function section(id,before,title,sub){
    let el=$(id);
    if(!el){
      const anchor=$(before)?.closest(".section"); if(!anchor) return null;
      el=document.createElement("div"); el.className="section"; el.id=id;
      el.innerHTML=`<div class="section-head"><div><div class="section-title">${title}</div><div class="section-sub">${sub}</div></div></div><div class="horizontal-rail" id="${id}Body"></div>`;
      anchor.parentNode.insertBefore(el,anchor);
    }
    return el;
  }

  function renderLeaderboard(){
    const el=section("efBoardSection","homePeople","Top builders this week","Most active members since Monday.");
    if(!el) return;
    const cw=wk(Date.now()), tally={};
    items().filter(x=>x.profile_id&&x.created_at&&wk(x.created_at)===cw).forEach(x=>{
      (tally[x.profile_id]=tally[x.profile_id]||{n:0,name:x.person}).n++;
    });
    const top=Object.entries(tally).sort((a,b)=>b[1].n-a[1].n).slice(0,5);
    el.style.display=top.length?"":"none";
    $("efBoardSectionBody").innerHTML=top.length?`<article class="card"><ol style="list-style:none;display:grid;gap:10px">${top.map(([id,t],i)=>`<li style="display:flex;justify-content:space-between;gap:10px;align-items:center"><span><b>${i+1}.</b> <button class="text-link" data-action="view-profile" data-profile-id="${esc(id)}">${esc(t.name||"Member")}</button></span><span class="skill">${t.n} shipped</span></li>`).join("")}</ol><div class="rule"></div><button class="text-link" data-ef="ship">+ Share this week's update</button></article>`:"";
  }

  function renderMatches(){
    const el=section("efMatchSection","homePeople","Matched for you","People whose skills fit what you're looking for.");
    if(!el) return;
    const mine=me(); if(!currentUser||!mine){el.style.display="none";return}
    el.style.display="";
    const lf=toks(mine.looking_for), of=toks(mine.offer), body=$("efMatchSectionBody");
    if(!lf.size&&!of.size){body.innerHTML=`<div class="rail-empty">Add what you offer and what you're looking for to get matches. <button class="text-link" data-action="editProfile">Update profile →</button></div>`;return}
    const list=dbPeople.filter(p=>p.id!==currentUser.id).map(p=>{const sc=overlap(lf,toks(p.offer))*2+overlap(of,toks(p.looking_for));return {p,s:sc>0?sc+((window.efVerified&&window.efVerified.has(p.id))?0.5:0):0}}).filter(x=>x.s>0).sort((a,b)=>b.s-a.s).slice(0,10);
    body.innerHTML=list.map(x=>personCard(x.p)).join("")||`<div class="rail-empty">No matches yet. More builders join every day.</div>`;
  }

  function renderGrow(){
    const box=$("profileBox"); if(!box) return;
    let el=$("efGrow");
    if(!el){el=document.createElement("div");el.id="efGrow";el.className="profile-detail-card";box.insertAdjacentElement("afterend",el)}
    const own=currentUser&&box.dataset.isOwn==="true";
    el.style.display=own?"":"none"; if(!own) return;
    const uid=currentUser.id, mine=me()||{}, st=streak(uid);
    const steps=[["Add a profile photo",!!mine.avatar_url,"editProfile"],["Share your first post",dbPosts.some(p=>p.profile_id===uid),"openPost"],["Follow 3 builders",window.efFollowing.size>=3,"page-people"],["Send your first message",sentMsg,"page-people"]];
    const done=steps.filter(s=>s[1]).length;
    el.innerHTML=`<div class="card-label">Build streak</div><h3>${st.n?`${st.n}-week streak`:"Start your streak"}</h3><p>${st.thisWeek?"You've shipped this week. Keep it going.":"Share a post, idea, tool or launch this week to keep your streak alive."}</p><div class="hero-actions" style="margin-top:12px"><button class="btn small primary" data-ef="ship">+ Weekly update</button><button class="btn small" data-ef="share-profile">Share my profile</button></div>`+(done<steps.length?`<div class="rule" style="margin:14px 0"></div><div class="card-label">Getting started · ${done}/${steps.length}</div><div style="height:6px;border-radius:6px;background:var(--surface-soft);margin:8px 0 10px"><span style="display:block;height:100%;width:${done/steps.length*100}%;background:var(--accent);border-radius:6px"></span></div>${steps.map(s=>`<div style="display:flex;gap:8px;align-items:center;font-size:13px;padding:4px 0">${s[1]?efIcon("check",14):efIcon("x",14)} ${s[1]?`<span style="color:var(--muted);text-decoration:line-through">${s[0]}</span>`:`<button class="text-link" data-action="${s[2]}">${s[0]}</button>`}</div>`).join("")}`:"");
  }

  function renderLaunchOfWeek(){
    const grid=$("launchGrid"); if(!grid) return;
    let el=$("efLotd");
    if(!el){el=document.createElement("div");el.id="efLotd";el.className="section";grid.insertAdjacentElement("beforebegin",el)}
    const cw=wk(Date.now());
    const pool=dbLaunches.filter(x=>x.like_count>0);
    const recent=pool.filter(x=>x.created_at&&cw-wk(x.created_at)<=1);
    const top=(recent.length?recent:pool).sort((a,b)=>b.like_count-a.like_count)[0];
    el.innerHTML=top?`<div class="section-head"><div><div class="section-title">Top launch right now</div><div class="section-sub">Most liked by the community. Like launches to vote.</div></div></div><div class="grid">${launchCard(top)}</div>`:"";
  }

  function renderLoadMore(){
    const g=$("exploreGrid"); if(!g) return;
    let b=$("efLoadMore");
    if(!b){b=document.createElement("button");b.id="efLoadMore";b.className="btn";b.type="button";b.textContent="Load more";b.style.cssText="display:none;margin:18px auto";b.dataset.ef="more";g.insertAdjacentElement("afterend",b)}
    b.style.display=[dbPosts,dbIdeas,dbStartups,dbTools,dbLaunches].some(a=>a.length>=window.EF_LIMIT)?"block":"none";
  }

  function refresh(){[renderLeaderboard,renderMatches,renderGrow,renderLaunchOfWeek,renderLoadMore].forEach(f=>{try{f()}catch(e){console.warn("extras",e.message)}})}

  function openDeepLink(){
    const h=window.__efDeepLink; if(!h) return;
    const [,type,id]=h.split("~"); if(!type||!id){window.__efDeepLink=null;return}
    /* UPDATE 29: a shared link opens that exact post/idea/launch in the preview screen (update28.js).
       If that file has not loaded yet the link is kept and update28.js opens it as soon as it starts. */
    if(window.efOpenShared){window.__efDeepLink=null;window.efOpenShared(type,id);return}
    return;
    window.__efDeepLink=null;
    if(type==="profile"){viewProfile(id);return}
    showPage("explore");
    setTimeout(()=>{
      const n=[...document.querySelectorAll("#exploreGrid [data-content-key]")].find(x=>x.dataset.contentKey===`${type}:${id}`);
      if(n){n.scrollIntoView({behavior:"smooth",block:"center"});n.classList.add("notification-target-highlight");setTimeout(()=>n.classList.remove("notification-target-highlight"),1800)}
      else toast("That item may have been removed.");
    },200);
  }

  async function share(url){
    if(navigator.share){try{await navigator.share({title:"The EliteFounders",url})}catch(_){}return}
    try{await navigator.clipboard.writeText(url);toast("Link copied")}catch(_){window.prompt("Copy this link",url)}
  }
  const base=()=>location.origin+location.pathname;

  document.addEventListener("click",async e=>{
    const s=e.target.closest('[data-action="share-item"]');
    if(s){share(`${location.origin}/api/share?t=${s.dataset.postType}&id=${s.dataset.postId}`);return}
    const b=e.target.closest("[data-ef]"); if(!b) return;
    const k=b.dataset.ef;
    if(k==="ship"){
      if(!currentUser){toast("Please sign in to share an update");openLogin();return}
      resetStartupForm(); const t=$("startupTitle"); if(t) t.value="Weekly update: ";
      $("startupModal").classList.add("show");
    }else if(k==="share-profile"){
      /* works for the profile on screen (yours or anyone's); falls back to your own id */
      const pid=b.dataset.profileId||(currentUser&&currentUser.id);
      if(pid) share(`${base()}#share~profile~${pid}`);
    }
    else if(k==="more"){b.disabled=true;window.EF_LIMIT+=40;await loadCommunityData();b.disabled=false}
  });
  document.addEventListener("click",async e=>{
    if(!e.target.closest('[data-explore-filter="following"]')) return;
    await loadMeta(); renderExplore();
  });

  function wrap(name,after,isAsync){
    const o=window[name]; if(typeof o!=="function") return;
    window[name]=isAsync?async function(){const r=await o.apply(this,arguments);try{await after()}catch(e){console.warn(e)}return r}
                        :function(){const r=o.apply(this,arguments);try{after()}catch(e){console.warn(e)}return r};
  }
  wrap("renderAll",refresh); wrap("renderPeople",()=>{renderMatches();renderLeaderboard()}); wrap("renderProfile",renderGrow); wrap("showPage",()=>setTimeout(renderGrow,0));
  wrap("handleAuthState",async()=>{await loadMeta();refresh()},true);
  wrap("toggleFollow",async()=>{await loadMeta();refresh()},true);
  wrap("loadCommunityData",async()=>{await loadMeta();refresh();openDeepLink()},true);
})();
