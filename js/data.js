const signals=[
 {label:"Technology",title:"A quieter way to follow what is changing",text:"A concise selection of developments, products and ideas worth exploring.",meta:"Editorial · 4 min"},
 {label:"Tools",title:"Tools builders are trying",text:"A considered collection of products that can help people create, research and work.",meta:"Curated · Tools"},
 {label:"Startups",title:"Small products, serious ideas",text:"Interesting early-stage projects and experiments from independent builders.",meta:"Community · Startups"}
];
const ideas=[
 {title:"Local-language learning companion",text:"A learning assistant built around explanations in regional languages.",person:"Arjun",skills:["AI","Education","Product"],type:"Idea"},
 {title:"Simple CRM for service businesses",text:"A focused mobile workspace for small businesses that do not need complex software.",person:"Maya",skills:["Web","Design","Business"],type:"Looking for builders"},
 {title:"Creator launch kit",text:"A simple toolkit to help creators turn an idea into a small, testable product.",person:"Dev",skills:["SaaS","Marketing","Design"],type:"Idea"}
];
const launches=[
 {title:"FocusFlow",text:"A minimal workspace designed around focused work.",person:"Nikhil",category:"Productivity"},
 {title:"LocalLens",text:"A discovery experiment for finding interesting local businesses.",person:"Sara",category:"Discovery"},
 {title:"BuildLog",text:"A public building journal for small product experiments.",person:"Kiran",category:"Community"}
];
const people=[
 {name:"Arjun Rao",handle:"@arjunbuilds",role:"AI builder",skills:"AI · Product",initial:"AR"},
 {name:"Maya Dev",handle:"@mayadev",role:"Product designer",skills:"Design · UX",initial:"MD"},
 {name:"Nikhil S",handle:"@nikhilships",role:"Independent builder",skills:"Web · SaaS",initial:"NS"},
 {name:"Sara K",handle:"@sarak",role:"Startup explorer",skills:"Marketing · Research",initial:"SK"},
 {name:"Kiran V",handle:"@kiranbuilds",role:"Developer",skills:"JavaScript · Web",initial:"KV"},
 {name:"Dev Mehta",handle:"@devmehta",role:"Founder",skills:"Business · Product",initial:"DM"}
];
const promos=[
 {name:"LaunchLab",text:"Resources for turning an idea into a real product.",label:"Startup"},
 {name:"MakerStack",text:"A considered toolkit for independent builders.",label:"Tools"},
 {name:"Founders Weekly",text:"A newsletter for people exploring and building startups.",label:"Media"}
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
  const avatar=x.avatar_url?`<img src="${escapeHtml(x.avatar_url)}" alt="">`:initials;
  const nameEl=x.profile_id
    ? `<button class="text-link post-name-btn" data-action="view-profile" data-profile-id="${escapeHtml(x.profile_id)}">${name}</button>`
    : `<span class="post-name-btn">${name}</span>`;
  return `<div class="post-header"><div class="post-avatar">${avatar}</div>${nameEl}</div>`;
}

function expandableText(value, limit=190, className=""){
  const raw=String(value??"");
  if(raw.length<=limit) return `<p class="${className}">${escapeHtml(raw)}</p>`;
  const preview=raw.slice(0,limit).trimEnd()+"…";
  return `<div class="expandable-wrap ${className}" data-expanded="false"><p class="expandable-preview">${escapeHtml(preview)}</p><p class="expandable-full" hidden>${escapeHtml(raw)}</p><button type="button" class="text-link read-more-btn" data-action="toggle-read-more">Read more</button></div>`;
}

function engagementBlock(type,id,likeCount,likedByMe){
  if(!id)return "";
  const heart = likedByMe ? "❤" : "🤍";
  return `<div class="engagement-row"><button class="text-link like-btn" data-action="toggle-like" data-post-type="${type}" data-post-id="${escapeHtml(id)}">${heart} <span>${likeCount||0}</span></button><button class="text-link" data-action="toggle-comments" data-post-type="${type}" data-post-id="${escapeHtml(id)}">💬 Comments</button></div><div class="comments-section" id="comments-${type}-${escapeHtml(id)}" style="display:none"></div>`;
}

function signalCard(x){return `<article class="card"><div class="card-label">${escapeHtml(x.label||"")}</div><h3>${escapeHtml(x.title||"")}</h3><p>${escapeHtml(x.text||x.description||"")}</p><div class="meta"><span>${escapeHtml(x.meta||"")}</span><span>•</span><span>EliteFounders</span></div></article>`}

function ideaCard(x){
  const skills=Array.isArray(x.skills)?x.skills:String(x.skills||x.category||"").split(",").map(s=>s.trim()).filter(Boolean);
  const isOwn = typeof currentUser!=="undefined" && currentUser && x.profile_id && x.profile_id===currentUser.id;
  const ownControls = isOwn ? `<div class="meta" style="margin-top:10px;gap:10px"><button class="text-link" data-action="edit-idea" data-idea-id="${escapeHtml(x.id||"")}">Edit</button><button class="text-link" data-action="delete-idea" data-idea-id="${escapeHtml(x.id||"")}" style="color:#b3413c">Delete</button></div>` : "";
  return `<article class="card idea-card" data-content-type="idea" data-content-id="${escapeHtml(x.id||"")}"><div class="idea-icon">◇</div><div><div class="card-label">${escapeHtml(x.type||x.category||"Idea")}</div><h3>${escapeHtml(x.title||"Untitled idea")}</h3>${expandableText(x.text||x.description||"")}<div class="skills">${skills.map(s=>`<span class="skill">${escapeHtml(s)}</span>`).join("")}</div><div class="meta">${byLine(x,"by")}<span>EliteFounders</span></div>${ownControls}${engagementBlock("idea",x.id,x.like_count,x.liked_by_me)}</div></article>`
}

function startupCard(x){
  const isOwn = typeof currentUser!=="undefined" && currentUser && x.profile_id && x.profile_id===currentUser.id;
  const ownControls = isOwn ? `<div class="meta" style="margin-top:10px;gap:10px"><button class="text-link" data-action="edit-startup" data-startup-id="${escapeHtml(x.id||"")}">Edit</button><button class="text-link" data-action="delete-startup" data-startup-id="${escapeHtml(x.id||"")}" style="color:#b3413c">Delete</button></div>` : "";
  return `<article class="card" data-content-type="startup" data-content-id="${escapeHtml(x.id||"")}"><div class="card-label">Startup news</div><h3>${escapeHtml(x.title||"Untitled")}</h3>${expandableText(x.text||x.description||"")}<div class="meta">${byLine(x,"by")}</div>${ownControls}${engagementBlock("startup",x.id,x.like_count,x.liked_by_me)}</article>`
}

function toolCard(x){
  const isOwn = typeof currentUser!=="undefined" && currentUser && x.profile_id && x.profile_id===currentUser.id;
  const ownControls = isOwn ? `<div class="meta" style="margin-top:10px;gap:10px"><button class="text-link" data-action="edit-tool" data-tool-id="${escapeHtml(x.id||"")}">Edit</button><button class="text-link" data-action="delete-tool" data-tool-id="${escapeHtml(x.id||"")}" style="color:#b3413c">Delete</button></div>` : "";
  const safeUrl=normalizeUrl(x.url);
  return `<article class="card" data-content-type="tool" data-content-id="${escapeHtml(x.id||"")}"><div class="card-label">${escapeHtml(x.category||"Tool")}</div><h3>${escapeHtml(x.name||x.title||"Untitled tool")}</h3>${expandableText(x.text||x.description||"")}<div class="meta">${byLine(x,"by")}${safeUrl?`<a href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener">Visit tool →</a>`:""}</div>${ownControls}${engagementBlock("tool",x.id,x.like_count,x.liked_by_me)}</article>`
}

function launchCard(x){
  const isOwn = typeof currentUser!=="undefined" && currentUser && x.profile_id && x.profile_id===currentUser.id;
  const ownControls = isOwn ? `<div class="meta" style="margin-top:10px;gap:10px"><button class="text-link" data-action="edit-launch" data-launch-id="${escapeHtml(x.id||"")}">Edit</button><button class="text-link" data-action="delete-launch" data-launch-id="${escapeHtml(x.id||"")}" style="color:#b3413c">Delete</button></div>` : "";
  const safeUrl=normalizeUrl(x.url);
  const cover = x.image_url
    ? `<div class="launch-cover" style="padding:0;overflow:hidden"><img src="${escapeHtml(x.image_url)}" alt="${escapeHtml(x.title||"Launch")}" style="width:100%;height:100%;object-fit:cover"></div>`
    : `<div class="launch-cover">${escapeHtml(x.title||"Launch")}</div>`;
  const coverLinked = safeUrl ? `<a href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener">${cover}</a>` : cover;
  return `<article class="card" data-content-type="launch" data-content-id="${escapeHtml(x.id||"")}">${coverLinked}<div class="card-label">${escapeHtml(x.category||"Launch")}</div><h3>${escapeHtml(x.title||"Untitled launch")}</h3>${expandableText(x.text||x.description||"")}<div class="meta">${byLine(x,"Built by")}${safeUrl?`<a href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener">View project →</a>`:""}</div>${ownControls}${engagementBlock("launch",x.id,x.like_count,x.liked_by_me)}</article>`
}

function personCard(x){const name=x.name||"Founder";const initials=name.split(/\s+/).map(v=>v[0]).join("").slice(0,2).toUpperCase();const avatar=x.avatar_url?`<img src="${escapeHtml(x.avatar_url)}" alt="">`:escapeHtml(initials);return `<article class="card"><div class="people-card"><div class="avatar">${avatar}</div><div><h3>${escapeHtml(name)}</h3><div class="handle">${x.handle?escapeHtml(x.handle):"EliteFounders member"}</div><div class="role">${escapeHtml(x.offer||x.role||"Builder")}</div><div class="skills"><span class="skill">${escapeHtml(x.looking_for||x.skills||"Open to building")}</span></div></div></div><div class="rule"></div><button class="text-link" data-action="view-profile" data-profile-id="${escapeHtml(x.id||"")}">View profile →</button></article>`}

function promoCard(x){return `<article class="card"><div class="card-label">${escapeHtml(x.label||"")}</div><h3>${escapeHtml(x.name||"")}</h3><p>${escapeHtml(x.text||"")}</p><div class="meta"><span>Featured</span></div></article>`}

function postCard(x){
  const isOwn = typeof currentUser!=="undefined" && currentUser && x.profile_id && x.profile_id===currentUser.id;
  const ownControls = isOwn ? `<div class="meta" style="margin-top:10px;gap:10px"><button class="text-link" data-action="edit-post" data-post-id="${escapeHtml(x.id||"")}">Edit</button><button class="text-link" data-action="delete-post" data-post-id="${escapeHtml(x.id||"")}" style="color:#b3413c">Delete</button></div>` : "";
  return `<article class="card post-card" data-content-type="post" data-content-id="${escapeHtml(x.id||"")}">${postHeader(x)}<div class="post-image"><img src="${escapeHtml(x.image_url)}" alt=""></div>${x.caption?expandableText(x.caption,190,"post-caption-wrap"):""}${engagementBlock("post",x.id,x.like_count,x.liked_by_me)}${ownControls}</article>`
}