/* EliteFounders verified + trust system (additive, display-only; nothing is written to the DB).
   BLUE TICK  = manual `verified` flag in Supabase  OR  the 24-hour daily task:
                share one update (post, idea, startup news, tool or launch) and the tick appears right away,
                then disappears 24 hours after your latest update. Share again and it comes back.
   TRUST TAG  = you uploaded a launch AND at least 3 different members liked it (i.e. others actually use it).
                Shown under the username on the profile and on people cards. */
(function(){
  "use strict";
  const $=id=>document.getElementById(id);
  const DAY=864e5, TRUST={launches:1,members:3};
  window.efVerified=new Set(); window.efTrust=new Set();
  let trustInfo={}, trustLoading=false, only=false;

  const left=ms=>{const m=Math.max(1,Math.ceil(ms/6e4)),h=Math.floor(m/60);return h?`${h}h ${m%60}m`:`${m}m`};

  /* Who currently has the blue tick? Latest update per member, plus the manual flag. */
  function compute(){
    const lists=[dbPosts,dbIdeas,dbStartups,dbTools,dbLaunches], now=Date.now(), last={};
    lists.flat().forEach(x=>{
      if(!x.profile_id||!x.created_at) return;
      const t=Date.parse(x.created_at);
      if(!isNaN(t)&&(!last[x.profile_id]||t>last[x.profile_id])) last[x.profile_id]=t;
    });
    const manual=new Set(dbPeople.filter(p=>p.verified).map(p=>p.id)), out={}, ok=new Set();
    new Set([...Object.keys(last),...manual]).forEach(id=>{
      const t=last[id], expires=t?t+DAY:0, daily=!!t&&expires>now;
      out[id]={manual:manual.has(id),daily,expires,verified:manual.has(id)||daily};
      if(out[id].verified) ok.add(id);
    });
    window.efVerified=ok; return out;
  }

  /* Trust data: launches per member + distinct OTHER members who liked them. */
  async function loadTrust(){
    if(trustLoading||typeof efSupabase==="undefined"||!efSupabase) return;
    trustLoading=true;
    try{
      const [l,k]=await Promise.all([
        efSupabase.from("launches").select("id,profile_id"),
        efSupabase.from("likes").select("post_id,profile_id").eq("post_type","launch")
      ]);
      if(l.error||k.error) throw (l.error||k.error);
      const owner={}, info={};
      (l.data||[]).forEach(r=>{
        if(!r.profile_id) return;
        owner[String(r.id)]=r.profile_id;
        (info[r.profile_id]=info[r.profile_id]||{launches:0,likers:new Set()}).launches++;
      });
      (k.data||[]).forEach(r=>{
        const o=owner[String(r.post_id)];
        if(o&&r.profile_id&&r.profile_id!==o) info[o].likers.add(r.profile_id);
      });
      const t=new Set(); trustInfo={};
      Object.entries(info).forEach(([id,v])=>{
        trustInfo[id]={launches:v.launches,members:v.likers.size};
        if(v.launches>=TRUST.launches&&v.likers.size>=TRUST.members) t.add(id);
      });
      window.efTrust=t;
    }catch(e){console.warn("trust",e.message||e)}
    finally{trustLoading=false;soon()}
  }

  const badge=vid=>{const s=document.createElement("span");s.className="verified-badge ef-vb";s.dataset.vid=vid||"";s.title="Blue tick: completed today's task";s.innerHTML=efIcon("check",11);return s};
  const trustTag=(vid,elId)=>{
    const d=document.createElement("div");d.className="ef-trust";d.dataset.vid=vid;if(elId)d.id=elId;
    d.title="Trust tag: other members like and use this builder's launches";
    d.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l7 3v5c0 4.6-3 8.4-7 10-4-1.6-7-5.4-7-10V6z"/><path d="m9 12 2 2 4-4"/></svg>Trusted builder';
    return d;
  };

  function decorate(){
    if(typeof dbPeople==="undefined") return;
    const info=compute(), ok=window.efVerified, tr=window.efTrust;

    /* ticks whose 24h window ended (or whose owner changed) are removed */
    document.querySelectorAll(".ef-vb").forEach(b=>{if(!ok.has(b.dataset.vid)) b.remove()});

    document.querySelectorAll('button[data-action="view-profile"][data-profile-id]').forEach(b=>{
      if(b.querySelector(".ef-vb")||/view profile/i.test(b.textContent)) return;
      if(ok.has(b.dataset.profileId)) b.appendChild(badge(b.dataset.profileId));
    });
    document.querySelectorAll(".people-card").forEach(c=>{
      const art=c.closest("article"), id=art&&art.querySelector("[data-profile-id]")?.dataset.profileId, h=c.querySelector("h3");
      if(h&&id&&ok.has(id)&&!h.querySelector(".ef-vb")) h.appendChild(badge(id));
      const handle=c.querySelector(".handle"), ex=c.querySelector(".ef-trust");
      if(handle&&id){
        if(tr.has(id)&&!ex) handle.insertAdjacentElement("afterend",trustTag(id));
        else if(!tr.has(id)&&ex) ex.remove();
      }
      if(art&&art.closest("#peopleGrid")) art.style.display=(only&&!ok.has(id))?"none":"";
    });

    /* profile header: blue tick next to the name, Trust tag right under the username */
    const nm=$("profileName"), box=$("profileBox"), pid=box&&box.dataset.profileId;
    if(nm&&box&&pid&&ok.has(pid)&&!nm.querySelector(".verified-badge")) nm.appendChild(badge(pid));
    const hd=$("profileHandle");
    if(hd){
      let tt=$("efTrustTag"); const want=!!pid&&tr.has(pid);
      if(tt&&(!want||tt.dataset.vid!==pid)){tt.remove();tt=null}
      if(want&&!tt) hd.insertAdjacentElement("afterend",trustTag(pid,"efTrustTag"));
    }

    const hasMsg=$("efVerEmpty"), grid=$("peopleGrid");
    if(grid){
      const none=only&&![...grid.querySelectorAll(".people-card")].some(c=>c.closest("article").style.display!=="none");
      if(none&&!hasMsg){const d=document.createElement("div");d.id="efVerEmpty";d.className="empty";d.style.gridColumn="1/-1";d.textContent="No builders have the blue tick right now. Complete the daily task (share one update) to get it for 24 hours.";grid.appendChild(d)}
      else if(!none&&hasMsg) hasMsg.remove();
    }
    ensureFilter(); renderProgress(info);
  }

  function ensureFilter(){
    const tb=document.querySelector("#people .toolbar"); if(!tb||$("efVerOnly")) return;
    const b=document.createElement("button");b.id="efVerOnly";b.type="button";b.className="filter";b.textContent="Verified only";
    b.addEventListener("click",()=>{only=!only;b.classList.toggle("active",only);decorate()});
    tb.appendChild(b);
  }

  /* Own profile: daily task card + Trust tag progress */
  function renderProgress(info){
    const box=$("profileBox"); if(!box) return;
    let el=$("efVerify");
    if(!el){el=document.createElement("div");el.id="efVerify";el.className="profile-detail-card";($("efGrow")||box).insertAdjacentElement("afterend",el)}
    const own=currentUser&&box.dataset.isOwn==="true"; el.style.display=own?"":"none"; if(!own) return;
    const me=info[currentUser.id]||{daily:false,manual:false,expires:0};
    const tr=trustInfo[currentUser.id]||{launches:0,members:0}, trusted=window.efTrust.has(currentUser.id);
    const bar=(v,m)=>`<div style="height:6px;border-radius:6px;background:var(--surface-soft);margin:4px 0 10px"><span style="display:block;height:100%;width:${Math.max(0,Math.min(100,v/m*100)).toFixed(1)}%;background:var(--accent);border-radius:6px"></span></div>`;
    const remaining=Math.ceil((me.expires-Date.now())/6e4)*6e4; /* whole minutes, so the card is identical between ticks */
    const tick=me.daily
      ?`<div class="card-label">Blue tick · daily task</div><h3>Your blue tick is active</h3><p>Today's task is done. Your tick ends in <b>${left(remaining)}</b>. Share another update after it ends to get it back.</p>${bar(remaining,DAY)}`
      :me.manual
      ?`<div class="card-label">Blue tick</div><h3>Verified by EliteFounders</h3><p>Your blue tick was confirmed by EliteFounders.</p>`
      :`<div class="card-label">Blue tick · daily task</div><h3>Get your blue tick today</h3><p>Today's task: share one update, any post, idea, startup news, tool or launch. The tick appears right away and lasts 24 hours.</p><div class="hero-actions" style="margin-top:12px"><button class="btn small primary" data-action="open-create-sheet">Complete today's task</button></div>`;
    const trust=trusted
      ?`<div class="card-label">Trust tag</div><h3>You're a Trusted builder</h3><p>Other members like and use what you launch. The tag shows under your username.</p>`
      :`<div class="card-label">Trust tag</div><h3>Earn the Trust tag</h3><p style="font-size:13px;color:var(--muted)">Upload a launch and get ${TRUST.members} different members to like it.</p><div style="font-size:13px;margin-top:10px">Launches shared: ${Math.min(tr.launches,TRUST.launches)}/${TRUST.launches}</div>${bar(tr.launches,TRUST.launches)}<div style="font-size:13px">Members who liked your launches: ${Math.min(tr.members,TRUST.members)}/${TRUST.members}</div>${bar(tr.members,TRUST.members)}${tr.launches?"":'<button class="text-link" data-action="openLaunch">Launch your product →</button>'}`;
    const html=`${tick}<div class="rule" style="height:1px;background:var(--line);margin:16px 0"></div>${trust}`;
    /* only touch the DOM when something changed, otherwise the MutationObserver below would loop forever */
    if(el.dataset.sig!==html){el.innerHTML=html;el.dataset.sig=html}
  }

  let t=null; const soon=()=>{clearTimeout(t);t=setTimeout(()=>{try{decorate()}catch(e){console.warn("verified",e.message)}},60)};
  new MutationObserver(soon).observe(document.body,{childList:true,subtree:true});
  function wrap(name,isAsync,extra){
    const o=window[name]; if(typeof o!=="function") return;
    window[name]=isAsync?async function(){const r=await o.apply(this,arguments);if(extra)extra();soon();return r}:function(){const r=o.apply(this,arguments);soon();return r};
  }
  [["renderAll"],["renderPeople"],["renderProfile"],["showPage"]].forEach(([n])=>wrap(n,false));
  wrap("loadCommunityData",true,loadTrust); wrap("handleAuthState",true);
  setInterval(soon,30000); /* ticks expire on their own while the page stays open */
  loadTrust(); soon();
})();
