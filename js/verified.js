/* EliteFounders verified system (additive). Badge = manual `verified` flag in Supabase OR earned automatically:
   (4-week shipping streak AND 10+ likes received) OR (won a weekly challenge). Display-only; nothing is written to the DB. */
(function(){
  "use strict";
  const $=id=>document.getElementById(id);
  const RULE={streak:4,likes:10};
  const wk=d=>{const t=new Date(d);t.setHours(0,0,0,0);t.setDate(t.getDate()-((t.getDay()+6)%7));return Math.round(t.getTime()/6048e5)};
  let cache=null,key="";
  window.efVerified=new Set();

  function compute(){
    const lists=[dbPosts,dbIdeas,dbStartups,dbTools,dbLaunches];
    const k=lists.map(a=>a.length+":"+a.reduce((s,x)=>s+(x.like_count||0),0)).join("|")+"|"+dbPeople.length+"|"+dbPeople.filter(p=>p.verified).length;
    if(cache&&k===key) return cache; key=k;
    const stats={}, get=id=>stats[id]||(stats[id]={likes:0,weeks:new Set(),wins:0});
    lists.flat().forEach(x=>{if(!x.profile_id)return;const s=get(x.profile_id);s.likes+=x.like_count||0;if(x.created_at)s.weeks.add(wk(x.created_at))});
    const byWeek={}, cw=wk(Date.now());
    dbPosts.forEach(p=>{const m=/#challenge-W(\d+)/.exec(p.caption||"");if(m&&+m[1]<cw&&p.profile_id&&(p.like_count||0)>0)(byWeek[m[1]]=byWeek[m[1]]||[]).push(p)});
    Object.values(byWeek).forEach(a=>{const top=a.sort((x,y)=>y.like_count-x.like_count)[0];get(top.profile_id).wins++});
    const manual=new Set(dbPeople.filter(p=>p.verified).map(p=>p.id)), out={}, ok=new Set();
    Object.keys(stats).concat([...manual]).forEach(id=>{
      const s=get(id), w=[...s.weeks].sort((a,b)=>a-b); let best=0,run=0;
      w.forEach((v,i)=>{run=(i&&v===w[i-1]+1)?run+1:1;best=Math.max(best,run)});
      const auto=(best>=RULE.streak&&s.likes>=RULE.likes)||s.wins>0;
      out[id]={streak:best,likes:s.likes,wins:s.wins,manual:manual.has(id),auto,verified:manual.has(id)||auto};
      if(out[id].verified) ok.add(id);
    });
    window.efVerified=ok; return cache=out;
  }

  const badge=()=>{const s=document.createElement("span");s.className="verified-badge ef-vb";s.title="Verified builder";s.textContent="✔";return s};
  let only=false;

  function decorate(){
    if(typeof dbPeople==="undefined") return;
    const info=compute(), ok=window.efVerified;
    document.querySelectorAll('button[data-action="view-profile"][data-profile-id]').forEach(b=>{
      if(b.querySelector(".ef-vb")||/view profile/i.test(b.textContent)) return;
      if(ok.has(b.dataset.profileId)) b.appendChild(badge());
    });
    document.querySelectorAll(".people-card").forEach(c=>{
      const art=c.closest("article"), id=art&&art.querySelector("[data-profile-id]")?.dataset.profileId, h=c.querySelector("h3");
      if(h&&id&&ok.has(id)&&!h.querySelector(".ef-vb")) h.appendChild(badge());
      if(art&&art.closest("#peopleGrid")) art.style.display=(only&&!ok.has(id))?"none":"";
    });
    const nm=$("profileName"), box=$("profileBox");
    if(nm&&box&&ok.has(box.dataset.profileId)&&!nm.querySelector(".verified-badge")) nm.appendChild(badge());
    const hasMsg=$("efVerEmpty"), grid=$("peopleGrid");
    if(grid){
      const none=only&&![...grid.querySelectorAll(".people-card")].some(c=>c.closest("article").style.display!=="none");
      if(none&&!hasMsg){const d=document.createElement("div");d.id="efVerEmpty";d.className="empty";d.style.gridColumn="1/-1";d.textContent="No verified builders yet. Win a weekly challenge or keep a 4-week shipping streak to earn the badge.";grid.appendChild(d)}
      else if(!none&&hasMsg) hasMsg.remove();
    }
    ensureFilter(); renderProgress(info);
  }

  function ensureFilter(){
    const tb=document.querySelector("#people .toolbar"); if(!tb||$("efVerOnly")) return;
    const b=document.createElement("button");b.id="efVerOnly";b.type="button";b.className="filter";b.textContent="✔ Verified only";
    b.addEventListener("click",()=>{only=!only;b.classList.toggle("active",only);decorate()});
    tb.appendChild(b);
  }

  function renderProgress(info){
    const box=$("profileBox"); if(!box) return;
    let el=$("efVerify");
    if(!el){el=document.createElement("div");el.id="efVerify";el.className="profile-detail-card";($("efGrow")||box).insertAdjacentElement("afterend",el)}
    const own=currentUser&&box.dataset.isOwn==="true"; el.style.display=own?"":"none"; if(!own) return;
    const me=info[currentUser.id]||{streak:0,likes:0,wins:0,verified:false};
    const bar=(v,m)=>`<div style="height:6px;border-radius:6px;background:var(--surface-soft);margin:4px 0 10px"><span style="display:block;height:100%;width:${Math.min(100,v/m*100)}%;background:var(--accent);border-radius:6px"></span></div>`;
    el.innerHTML=me.verified
      ?`<div class="card-label">Verified</div><h3>✔ You're a verified builder</h3><p>${me.manual?"Confirmed by EliteFounders.":me.wins?"Earned by winning a weekly challenge.":"Earned by your shipping streak and community likes."}</p>`
      :`<div class="card-label">Get verified</div><h3>Earn your blue badge</h3><p style="font-size:13px;color:var(--muted)">Reach both goals below, or win a weekly challenge.</p><div style="font-size:13px;margin-top:10px">Shipping streak: ${Math.min(me.streak,RULE.streak)}/${RULE.streak} weeks</div>${bar(me.streak,RULE.streak)}<div style="font-size:13px">Likes received: ${Math.min(me.likes,RULE.likes)}/${RULE.likes}</div>${bar(me.likes,RULE.likes)}<button class="text-link" data-ch="join">Join this week's challenge →</button>`;
  }

  let t=null; const soon=()=>{clearTimeout(t);t=setTimeout(()=>{try{decorate()}catch(e){console.warn("verified",e.message)}},60)};
  new MutationObserver(soon).observe(document.body,{childList:true,subtree:true});
  function wrap(name,isAsync){
    const o=window[name]; if(typeof o!=="function") return;
    window[name]=isAsync?async function(){const r=await o.apply(this,arguments);soon();return r}:function(){const r=o.apply(this,arguments);soon();return r};
  }
  ["renderAll","renderPeople","renderProfile","showPage"].forEach(n=>wrap(n,false)); ["loadCommunityData","handleAuthState"].forEach(n=>wrap(n,true));
  soon();
})();
