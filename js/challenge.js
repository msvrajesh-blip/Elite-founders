/* EliteFounders weekly challenge (additive). Entries are normal posts tagged #challenge-W<week>, so likes,
   comments, sharing, streaks and the leaderboard all work with no database changes. */
(function(){
  "use strict";
  const $=id=>document.getElementById(id), esc=s=>escapeHtml(s);
  const wk=d=>{const t=new Date(d);t.setHours(0,0,0,0);t.setDate(t.getDate()-((t.getDay()+6)%7));return Math.round(t.getTime()/6048e5)};
  const PROMPTS=[
    "Ship one tiny feature of your product and show us a screenshot.",
    "Talk to 3 real customers this week. Share the one thing that surprised you.",
    "Post the ugliest first version of what you're building.",
    "Fix one thing users keep complaining about, and show before and after.",
    "Get your first (or next) paying customer. Show proof or the pitch you used.",
    "Redesign one screen of your product in under 2 hours.",
    "Share your best growth experiment this week, win or fail.",
    "Show your workspace and tell us your daily build routine.",
    "Launch something small publicly: a landing page, a demo, a post.",
    "Write down your biggest mistake this month and what you changed.",
    "Help another member: review their project and post what you suggested.",
    "Show a metric that moved this week and what moved it."
  ];
  const tag=w=>`#challenge-W${w}`;
  const entries=w=>dbPosts.filter(p=>(p.caption||"").includes(tag(w)));
  const byLikes=a=>a.slice().sort((x,y)=>(y.like_count||0)-(x.like_count||0)||new Date(y.created_at)-new Date(x.created_at));

  function render(){
    const home=$("homePosts"); if(!home) return;
    let el=$("efChallenge");
    if(!el){
      const anchor=home.closest(".section"); if(!anchor) return;
      el=document.createElement("div"); el.id="efChallenge"; el.className="section";
      anchor.parentNode.insertBefore(el,anchor);
    }
    const w=wk(Date.now()), end=new Date(w*6048e5); end.setHours(0,0,0,0);
    // week start = Monday; next Monday is the deadline
    const mon=new Date(); mon.setHours(0,0,0,0); mon.setDate(mon.getDate()-((mon.getDay()+6)%7)); const next=new Date(mon); next.setDate(next.getDate()+7);
    const days=Math.max(1,Math.ceil((next-new Date())/864e5));
    const prompt=PROMPTS[((w%PROMPTS.length)+PROMPTS.length)%PROMPTS.length];
    const now=byLikes(entries(w)), last=byLikes(entries(w-1)).filter(p=>(p.like_count||0)>0)[0];
    const joined=currentUser&&now.some(p=>p.profile_id===currentUser.id);
    el.innerHTML=`<div class="section-head"><div><div class="section-title">🏁 This week's challenge</div><div class="section-sub">${days} day${days>1?"s":""} left · ${now.length} entr${now.length===1?"y":"ies"} so far</div></div></div>
    <article class="card"><h3 style="margin-bottom:8px">${esc(prompt)}</h3>
    <p style="font-size:13px;color:var(--muted)">Post a photo or screenshot with your entry. The most liked entry wins the spot below next week.</p>
    <div class="hero-actions" style="margin-top:12px"><button class="btn small primary" data-ch="join">${joined?"+ Add another entry":"Join the challenge"}</button></div>
    ${last?`<div class="rule" style="height:1px;background:var(--line);margin:14px 0"></div><div class="card-label">👑 Last week's winner</div><p style="margin-top:6px"><button class="text-link" data-action="view-profile" data-profile-id="${esc(last.profile_id)}">${esc(last.person||last.name||"Member")}</button> · ${last.like_count} likes</p>`:""}</article>
    ${now.length?`<div class="horizontal-rail" style="margin-top:12px">${now.slice(0,6).map(postCard).join("")}</div>`:`<div class="rail-empty" style="margin-top:12px">No entries yet. Be the first to post one.</div>`}`;
  }

  document.addEventListener("click",e=>{
    if(!e.target.closest('[data-ch="join"]')) return;
    if(!currentUser){toast("Please sign in to join the challenge");openLogin();return}
    resetPostForm();
    $("postCaption").value=`🏁 ${tag(wk(Date.now()))} `;
    $("postModal").classList.add("show");
    toast("Add a photo of what you built, then post");
  });

  function wrap(name,after,isAsync){
    const o=window[name]; if(typeof o!=="function") return;
    window[name]=isAsync?async function(){const r=await o.apply(this,arguments);try{after()}catch(e){console.warn(e)}return r}
                        :function(){const r=o.apply(this,arguments);try{after()}catch(e){console.warn(e)}return r};
  }
  wrap("renderAll",render); wrap("loadCommunityData",render,true); wrap("handleAuthState",render,true);
})();
