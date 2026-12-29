/* Three plain "how it works" steps shown on Home. (The earlier invented members, products and
   sponsors that lived here were removed - everything shown on the site now comes from real members.) */
const signals=[
 {label:"Step 1",title:"Share what you're building",text:"Post an idea, a launch or a weekly update so people can follow your progress."},
 {label:"Step 2",title:"Find people to build with",text:"Search members by skill, message them directly, or join a Founder Network."},
 {label:"Step 3",title:"Launch and get feedback",text:"Put your product in front of other builders and learn from their comments."}
];

function escapeHtml(v){return String(v??"").replace(/[&<>"']/g,m=>({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[m]))}

function normalizeUrl(u){
  const v=String(u||"").trim();
  if(!v)return "";
  if(/^https?:\/\//i.test(v))return v;
  if(/^[a-z][a-z0-9+.-]*:/i.test(v))return "";
  return "https://"+v;
}

function byLine(x, prefix){
  const name=escapeHtml(x.person||"Community member");
  if(x.profile_id){
    return `<button class="text-link" data-action="view-profile" data-profile-id="${escapeHtml(x.profile_id)}" style="font-size:10px">${escapeHtml(prefix)} ${name}</button>`;
  }
  return `<span>${escapeHtml(prefix)} ${name}</span>`;
}

function postHeader(x){
  const name=escapeHtml(x.person||"Community member");
  const initials=name.split(/\s+/).map(w=>w[0]).join("").slice(0,2).toUpperCase();
  const avatar=x.avatar_url?`<img src="${escapeHtml(x.avatar_url)}" alt="" loading="lazy" decoding="async">`:initials;
  const nameEl=x.profile_id
    ? `<button class="text-link post-name-btn" data-action="view-profile" data-profile-id="${escapeHtml(x.profile_id)}">${name}</button>`
    : `<span class="post-name-btn">${name}</span>`;
  return `<div class="post-header"><div class="post-avatar">${avatar}</div>${nameEl}</div>`;
}

function engagementBlock(type,id,likeCount,likedByMe){
  if(!id)return "";
  const heart = efIcon("heart",16,!!likedByMe);
  return `<div class="engagement-row"><button class="text-link like-btn" data-action="toggle-like" data-post-type="${type}" data-post-id="${escapeHtml(id)}">${heart} <span>${likeCount||0}</span></button><button class="text-link" data-action="toggle-comments" data-post-type="${type}" data-post-id="${escapeHtml(id)}">${efIcon("comment",16)} Comments</button><button class="text-link" data-action="share-item" data-post-type="${type}" data-post-id="${escapeHtml(id)}">${efIcon("share",16)} Share</button></div><div class="comments-section" id="comments-${type}-${escapeHtml(id)}" style="display:none"></div>`;
}

function signalCard(x){return `<article class="card step-card"><div class="card-label">${escapeHtml(x.label||"")}</div><h3>${escapeHtml(x.title||"")}</h3><p>${escapeHtml(x.text||"")}</p></article>`}

function ideaCard(x){
  const skills=Array.isArray(x.skills)?x.skills:String(x.skills||x.category||"").split(",").map(s=>s.trim()).filter(Boolean);
  const isOwn = typeof currentUser!=="undefined" && currentUser && x.profile_id && x.profile_id===currentUser.id;
  const ownControls = isOwn ? `<details class="ef-more"><summary aria-label="Post options">⋮</summary><div><button class="text-link" data-action="edit-idea" data-idea-id="${escapeHtml(x.id||"")}">Edit</button><button class="text-link" data-action="delete-idea" data-idea-id="${escapeHtml(x.id||"")}" style="color:#b3413c">Delete</button></div></details>` : "";
  return `<article data-content-key="idea:${escapeHtml(x.id||"")}" class="card idea-card"><div class="idea-icon">◇</div><div><div class="card-label">${escapeHtml(x.type||x.category||"Idea")}</div><h3>${escapeHtml(x.title||"Untitled idea")}</h3>${window.efLinks?window.efLinks.imageHtml(x):""}<p>${escapeHtml(x.text||x.description||"")}</p><div class="skills">${skills.map(s=>`<span class="skill">${escapeHtml(s)}</span>`).join("")}</div><div class="meta">${byLine(x,"by")}<span>EliteFounders</span></div>${window.efLinks?window.efLinks.cardHtml(x,"idea"):""}${ownControls}${engagementBlock("idea",x.id,x.like_count,x.liked_by_me)}</div></article>`
}

function startupCard(x){
  const isOwn = typeof currentUser!=="undefined" && currentUser && x.profile_id && x.profile_id===currentUser.id;
  const ownControls = isOwn ? `<details class="ef-more"><summary aria-label="Post options">⋮</summary><div><button class="text-link" data-action="edit-startup" data-startup-id="${escapeHtml(x.id||"")}">Edit</button><button class="text-link" data-action="delete-startup" data-startup-id="${escapeHtml(x.id||"")}" style="color:#b3413c">Delete</button></div></details>` : "";
  return `<article data-content-key="startup:${escapeHtml(x.id||"")}" class="card"><div class="card-label">Startup news</div><h3>${escapeHtml(x.title||"Untitled")}</h3>${window.efLinks?window.efLinks.imageHtml(x):""}<p>${escapeHtml(x.text||x.description||"")}</p><div class="meta">${byLine(x,"by")}</div>${window.efLinks?window.efLinks.cardHtml(x,"news"):""}${window.ef37?ef37.cardRow("startup",x):""}${ownControls}${engagementBlock("startup",x.id,x.like_count,x.liked_by_me)}</article>`
}

function toolCard(x){
  const isOwn = typeof currentUser!=="undefined" && currentUser && x.profile_id && x.profile_id===currentUser.id;
  const ownControls = isOwn ? `<details class="ef-more"><summary aria-label="Post options">⋮</summary><div><button class="text-link" data-action="edit-tool" data-tool-id="${escapeHtml(x.id||"")}">Edit</button><button class="text-link" data-action="delete-tool" data-tool-id="${escapeHtml(x.id||"")}" style="color:#b3413c">Delete</button></div></details>` : "";
  const safeUrl=normalizeUrl(x.url);
  return `<article data-content-key="tool:${escapeHtml(x.id||"")}" class="card"><div class="card-label">${escapeHtml(x.category||"Tool")}</div><h3>${escapeHtml(x.name||x.title||"Untitled tool")}</h3>${window.efLinks?window.efLinks.imageHtml(x):""}<p>${escapeHtml(x.text||x.description||"")}</p><div class="meta">${byLine(x,"by")}${safeUrl?`<a href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener">Visit tool →</a>`:""}</div>${window.efLinks?window.efLinks.cardHtml(x,"tool"):""}${ownControls}${engagementBlock("tool",x.id,x.like_count,x.liked_by_me)}</article>`
}

function launchCard(x){
  const isOwn = typeof currentUser!=="undefined" && currentUser && x.profile_id && x.profile_id===currentUser.id;
  const ownControls = isOwn ? `<details class="ef-more"><summary aria-label="Post options">⋮</summary><div><button class="text-link" data-action="edit-launch" data-launch-id="${escapeHtml(x.id||"")}">Edit</button><button class="text-link" data-action="delete-launch" data-launch-id="${escapeHtml(x.id||"")}" style="color:#b3413c">Delete</button></div></details>` : "";
  const safeUrl=normalizeUrl(x.url);
  const coverImg = x.image_url || (window.efVideo ? window.efVideo.thumbFor(x) : "");
  let cover = coverImg
    ? `<div class="launch-cover has-img"><img src="${escapeHtml(coverImg)}" alt="${escapeHtml(x.title||"Launch")}" loading="lazy" decoding="async"></div>`
    : `<div class="launch-cover">${escapeHtml(x.title||"Launch")}</div>`;
  const vbadge = window.efVideo ? window.efVideo.badge(x, { poster: coverImg, title: x.title || "Launch video" }) : "";
  if (vbadge) cover = `<div class="ef-vwrap">${cover}${vbadge}</div>`;
  const coverLinked = (safeUrl && !vbadge) ? `<a href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener">${cover}</a>` : cover;
  return `<article data-content-key="launch:${escapeHtml(x.id||"")}" class="card">${coverLinked}<div class="card-label">${escapeHtml(x.category||"Launch")}</div><h3>${escapeHtml(x.title||"Untitled launch")}</h3><p>${escapeHtml(x.text||x.description||"")}</p><div class="meta">${byLine(x,"Built by")}${safeUrl?`<a href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener">View project →</a>`:""}</div>${window.efLinks?window.efLinks.cardHtml(x,"launch"):""}${window.ef37?ef37.cardRow("launch",x):""}${ownControls}${engagementBlock("launch",x.id,x.like_count,x.liked_by_me)}</article>`
}

function personCard(x){const isSelf=typeof currentUser!=="undefined"&&currentUser&&x.id===currentUser.id;const name=x.name||"Founder";const initials=name.split(/\s+/).map(v=>v[0]).join("").slice(0,2).toUpperCase();const avatar=x.avatar_url?`<img src="${escapeHtml(x.avatar_url)}" alt="" loading="lazy" decoding="async">`:escapeHtml(initials);const msgIcon='<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5.5h16v10.5H9.5L5.5 20v-4H4z"/></svg>';return `<article class="card ef37-person" data-action="view-profile" data-profile-id="${escapeHtml(x.id||"")}" role="link" tabindex="0" aria-label="Open ${escapeHtml(name)}'s profile"><div class="people-card" data-profile-id="${escapeHtml(x.id||"")}"><div class="avatar">${avatar}</div><div><h3>${escapeHtml(name)}</h3><div class="handle">${x.handle?escapeHtml(x.handle):"EliteFounders member"}</div><div class="skills">${efTagChips(x.offer||x.role||"Builder")}</div><div class="skills">${efTagChips(x.looking_for||x.skills||"Open to building")}</div></div></div>${x.id&&!isSelf?`<div class="person-actions"><button type="button" class="ef37-msg ef4-msg-link" data-action="open-chat-btn" data-profile-id="${escapeHtml(x.id)}" aria-label="Message ${escapeHtml(name)}" title="Message">${msgIcon}</button></div>`:""}</article>`}

async function efPromoOwners(c,list){
  const ids=[...new Set(list.map(p=>p.user_id).filter(Boolean))];
  if(!ids.length) return list;
  const r=await c.from("profiles").select("id,name,avatar_url").in("id",ids);
  list.forEach(p=>p.by=(r.data||[]).find(u=>u.id===p.user_id));
  return list;
}
function efPromoBody(p){
  const h=v=>String(v||"").replace(/[&<>"']/g,c=>"&#"+c.charCodeAt(0)+";");
  const items=Array.isArray(p.media)&&p.media.length?p.media:p.media_url?[{url:p.media_url,type:p.media_type}]:[];
  const media=items.length?`<div class="ef-pm${items.length>1?" many":""}">`+items.filter(m=>/^https:\/\//.test(m.url)).map(m=>m.type==="video"?`<video src="${h(m.url)}" controls playsinline preload="metadata"></video>`:`<img src="${h(m.url)}" alt="" loading="lazy">`).join("")+"</div>":"";
  let url=String(p.link||"").trim();
  if(url&&!/^[a-z][a-z0-9+.-]*:/i.test(url)) url="https://"+url;
  const link=/^https?:\/\//i.test(url)?`<a class="ef-pl" href="${h(url)}" target="_blank" rel="noopener">${h(url.replace(/^https?:\/\//i,""))} ↗</a>`:"";
  const u=p.by, by=u?`<button type="button" class="ef-pby" data-action="view-profile" data-profile-id="${h(u.id)}">${u.avatar_url?`<img src="${h(u.avatar_url)}" alt="">`:`<i>${h((u.name||"F")[0])}</i>`}<span><b>${h(u.name||"Founder")}</b><small>Requested by · View profile</small></span></button>`:"";
  return media+`<p>${h(p.text)}</p>`+link+by;
}
function promoCard(x){return `<article class="card"><div class="card-label">${escapeHtml(x.label||"")}</div><h3>${escapeHtml(x.name||"")}</h3>${efPromoBody(x)}</article>`}

function postCard(x){
  const isOwn = typeof currentUser!=="undefined" && currentUser && x.profile_id && x.profile_id===currentUser.id;
  const ownControls = isOwn ? `<details class="ef-more"><summary aria-label="Post options">⋮</summary><div><button class="text-link" data-action="edit-post" data-post-id="${escapeHtml(x.id||"")}">Edit</button><button class="text-link" data-action="delete-post" data-post-id="${escapeHtml(x.id||"")}" style="color:#b3413c">Delete</button></div></details>` : "";
  const vbadge = window.efVideo ? window.efVideo.badge(x, { poster: x.image_url, title: (x.caption||"").trim().slice(0,90) || "Video" }) : "";
  const media = (!vbadge && window.efPostMedia && window.efPostMedia.html(x)) || `<div class="post-image${vbadge?" has-video":""}"><img src="${escapeHtml(x.image_url)}" alt="" loading="lazy" decoding="async">${vbadge}</div>`;
  return `<article data-content-key="post:${escapeHtml(x.id||"")}" class="card post-card">${postHeader(x)}${media}${x.caption?`<p class="post-caption">${escapeHtml(x.caption)}</p>`:""}${window.ef37c?ef37c.row(x):""}${window.efLinks?window.efLinks.cardHtml(x,"post"):""}${engagementBlock("post",x.id,x.like_count,x.liked_by_me)}${ownControls}</article>`
}
/* "What I build" / "Looking for" as words */
function efTags(v){
  const stop=new Set("i am im a an the to for of in on with my we our looking want wants need needs who can is are be build building builds make making some someone people that this or me also like".split(" "));
  const out=[],seen=new Set();
  const add=t=>{t=t.trim().replace(/^[-.!?:]+|[-.!?:]+$/g,"");const k=t.toLowerCase();if(t&&!seen.has(k)&&out.length<12){seen.add(k);out.push(t);}};
  String(v||"").split(/[,;\n|\/·•&]+|\band\b/i).forEach(part=>{
    const w=part.trim().split(/\s+/);
    if(w.length<=3&&!stop.has(w[0].toLowerCase())) add(w.join(" "));
    else w.forEach(x=>{if(!stop.has(x.toLowerCase().replace(/[^a-z]/g,"")))add(x);});
  });
  return out;
}
function efTagChips(v){return efTags(v).map(t=>`<button type="button" class="skill ef-tag" data-ef-tag="${escapeHtml(t)}">${escapeHtml(t)}</button>`).join("");}
function efMatch(x,q){const h=`${x.name||""} ${x.offer||""} ${x.looking_for||""}`.toLowerCase();const w=String(q||"").toLowerCase().split(/[\s,]+/).filter(Boolean);return w.length?w.filter(t=>h.includes(t)).length:1;}
document.addEventListener("click",e=>{
  const b=e.target.closest&&e.target.closest("[data-ef-tag]"); if(!b) return;
  e.preventDefault(); e.stopPropagation();
  showPage("people");
  const i=document.getElementById("peopleSearch"); if(i){i.value=b.dataset.efTag;renderPeople();}
  window.scrollTo(0,0);
},true);

/* in-app delete confirmation */
window.efConfirm=msg=>new Promise(done=>{
  const d=document.createElement("dialog"), b="flex:1;padding:12px;border:0;border-radius:12px;font:600 15px inherit;";
  d.style.cssText="position:fixed;inset:0;margin:auto;height:fit-content;width:min(320px,86vw);padding:22px;border:1px solid #332e48;border-radius:20px;background:#1b1826;color:#eee";
  d.innerHTML=`<p style="margin:0 0 20px;line-height:1.5"></p><form method="dialog" style="display:flex;gap:10px"><button value="no" style="${b}background:#2c2840;color:#eee">Cancel</button><button value="yes" style="${b}background:#d9534f;color:#fff">Delete</button></form>`;
  d.querySelector("p").textContent=msg;
  d.onclose=()=>{d.remove();done(d.returnValue==="yes");};
  document.body.appendChild(d); d.showModal();
});
/* founder match %: what each side looks for vs what the other builds */
function efWords(v){return [...new Set((String(v||"").toLowerCase().match(/[a-z]{3,}/g)||[]).filter(w=>!["open","building","builder","and","the","for"].includes(w)))];}
function efPct(x){
  if(typeof currentUser==="undefined"||!currentUser||x.id===currentUser.id)return null;
  const me=dbPeople.find(p=>p.id===currentUser.id); if(!me)return null;
  const a=efWords(me.looking_for), b=efWords(x.looking_for), mine=efWords(me.offer), theirs=efWords(x.offer);
  const hit=(l,r)=>l.filter(w=>r.includes(w)).length;
  const total=(theirs.length?a.length+mine.length:0)+(mine.length?b.length:0);
  return total?Math.round(100*(hit(a,theirs)+hit(b,mine)+hit(mine,theirs))/total):null;
}
const efBaseCard=personCard;
personCard=x=>{const h=efBaseCard(x);
  if(typeof currentUser==="undefined"||!currentUser||x.id===currentUser.id)return h;
  const p=efPct(x);
  return h.replace("</h3>",'</h3><small class="ef-match" style="display:block;color:#9b87f5;font-weight:700">'+(p===null?"Match: details missing":p+"% match")+"</small>");};
