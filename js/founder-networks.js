/* EliteFounders Founder Networks — additive module.
   Requires the SQL migration in founder-networks.sql. */
(function(){
"use strict";
if(window.__efFounderNetworks) return; window.__efFounderNetworks=true;
const $=s=>document.querySelector(s), esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]));
let active=null, channel=null, typingTimer=null, typingOff=null, networkRows=[], selected=null, networkMessageCache=new Map();
const client=()=>typeof efSupabase!=="undefined"?efSupabase:null;
function toastMsg(t){ if(typeof toast==="function") toast(t); }
function modal(){
 let m=$("#efNetworkModal"); if(m)return m;
 m=document.createElement("div");m.id="efNetworkModal";m.className="efn-modal";
 m.innerHTML=`<section class="efn-shell"><header class="efn-head"><button class="efn-back" data-efn="back" aria-label="Back">‹</button><div><b id="efnTitle">Founder Networks</b><small id="efnSub">Build with people who understand the journey</small></div><button class="efn-close" data-efn="close">×</button></header><main id="efnBody"></main></section>`;
 document.body.appendChild(m);
 m.addEventListener("click",e=>{const b=e.target.closest("[data-efn]");if(!b)return;const a=b.dataset.efn;
 if(a==="close"||a==="back"){if(active){leaveNetwork();renderHome();}else close();} 
 else if(a==="create")renderCreate();
 else if(a==="browse")renderHome("public");
 else if(a==="mine")renderHome("mine");
 else if(a==="create-submit")createNetwork();
 else if(a==="open")openNetwork(b.dataset.id);
 else if(a==="join")joinNetwork(b.dataset.id);
 else if(a==="join-active")joinActiveNetwork();
 else if(a==="accept")acceptInvite(b.dataset.id);
 else if(a==="invite")inviteMember();
 else if(a==="send")sendNetworkMessage();
 else if(a==="emoji")toggleEmoji();
 else if(a==="theme")toggleTheme();
 else if(a==="menu")showMessageMenu(b.dataset.id,b);
 else if(a==="copy")copyMessage();
 else if(a==="edit")editMessage();
 else if(a==="delete")deleteMessage();
 else if(a==="reply")replyMessage();
 else if(a==="cancel-menu")hideMessageMenu();
 else if(a==="show-invites")renderInvites();
 });
 m.addEventListener("submit",e=>{if(e.target.id==="efnCreateForm"){e.preventDefault();createNetwork();}});
 return m;
}
function close(){leaveNetwork();const m=$("#efNetworkModal");if(m)m.classList.remove("show");}
function show(){const m=modal();m.classList.toggle("dark",localStorage.getItem("efn-theme")==="dark");m.classList.add("show");}
function head(t,s){$("#efnTitle").textContent=t;$("#efnSub").textContent=s||"";}
function body(h){$("#efnBody").innerHTML=h;}
function id(){return typeof currentUser!=="undefined"&&currentUser?currentUser.id:null;}
function ensureAuth(){if(!client()||!id()){toastMsg("Please sign in to use Founder Networks");if(typeof openLogin==="function")openLogin();return false;}return true;}
window.efOpenFounderNetworks=function(){if(!ensureAuth())return;active=null;show();renderHome();};
async function renderHome(mode="mine"){
 leaveNetwork();head("Founder Networks","Connect, share ideas and build together");
 body(`<div class="efn-toolbar"><button data-efn="mine" class="${mode==="mine"?"on":""}">My networks</button><button data-efn="browse" class="${mode==="public"?"on":""}">Discover public</button><button data-efn="show-invites">Invitations</button></div><button class="efn-create" data-efn="create">＋ Create a founder network</button><div id="efnList" class="efn-list"><p class="efn-muted">Loading networks…</p></div>`);
 let q=client().from("founder_networks").select("*").order("created_at",{ascending:false});
 if(mode==="public") q=q.eq("visibility","public");
 else q=q.in("id",(await client().from("founder_network_members").select("network_id").eq("user_id",id()).eq("status","joined")).data?.map(x=>x.network_id)||["00000000-0000-0000-0000-000000000000"]);
 const {data,error}=await q.limit(60);
 const list=$("#efnList");if(!list)return;
 if(error){list.innerHTML='<p class="efn-muted">Could not load networks. Check that the Founder Networks SQL migration has been run.</p>';return;}
 networkRows=data||[];
 if(!networkRows.length){list.innerHTML=`<div class="efn-empty"><b>${mode==="public"?"No public networks yet":"Your network space starts here"}</b><span>${mode==="public"?"Be the first to create a public founder network.":"Create a network or discover public founder communities."}</span></div>`;return;}
 list.innerHTML=networkRows.map(n=>`<article class="efn-card"><div class="efn-card-top"><span class="efn-lock">${n.visibility==="public"?"◉":"🔒"} ${n.visibility==="public"?"PUBLIC":"PRIVATE"}</span></div><b>${esc(n.name)}</b><p>${esc(n.description||"A founder community on EliteFounders.")}</p><button data-efn="${mode==="public"?"join":"open"}" data-id="${esc(n.id)}">${mode==="public"?"View & join":"Open network"} →</button></article>`).join("");
}
function renderCreate(){head("Create a network","Choose who can discover and join");body(`<form id="efnCreateForm" class="efn-form"><label>Network name<input id="efnName" maxlength="60" required placeholder="e.g. AI Founders India"></label><label>Description<textarea id="efnDescription" maxlength="240" placeholder="What is this network about?"></textarea></label><div class="efn-choice"><label><input type="radio" name="efnVisibility" value="public" checked><span><b>◉ Public network</b><small>Anyone can discover, join and chat.</small></span></label><label><input type="radio" name="efnVisibility" value="private"><span><b>🔒 Private network</b><small>Only invited members can see and chat.</small></span></label></div><button class="efn-primary" type="submit">Create network</button></form>`);}
async function createNetwork(){if(!ensureAuth())return;const name=$("#efnName")?.value.trim();if(!name)return;const visibility=document.querySelector('input[name="efnVisibility"]:checked')?.value||"public";
 const {data,error}=await client().from("founder_networks").insert({name,description:$("#efnDescription")?.value.trim()||"",visibility,created_by:id()}).select().single();
 if(error){toastMsg("Could not create network: "+error.message);return;}
 const r=await client().from("founder_network_members").insert({network_id:data.id,user_id:id(),role:"owner",status:"joined"});
 if(r.error){toastMsg("Network created, but membership setup failed. Run the SQL migration and retry.");return;}
 toastMsg("Founder network created");renderHome("mine");
}
async function joinNetwork(nid){if(!ensureAuth())return;await openNetwork(nid);}
async function joinActiveNetwork(){if(!active||active.visibility!=="public")return;const {error}=await client().from("founder_network_members").upsert({network_id:active.id,user_id:id(),role:"member",status:"joined"},{onConflict:"network_id,user_id"});if(error){toastMsg("Could not join network: "+error.message);return;}openNetwork(active.id);}
async function acceptInvite(nid){const {error}=await client().from("founder_network_members").update({status:"joined"}).eq("network_id",nid).eq("user_id",id());if(error){toastMsg("Could not accept invitation");return;}openNetwork(nid);}
async function renderInvites(){leaveNetwork();head("Invitations","Private founder networks you've been invited to");body('<div id="efnList" class="efn-list">Loading…</div>');
 const {data,error}=await client().from("founder_network_members").select("network_id, founder_networks(id,name,description,visibility)").eq("user_id",id()).eq("status","invited");
 const list=$("#efnList");if(error){list.textContent="Could not load invitations.";return;}if(!data?.length){list.innerHTML='<p class="efn-muted">No pending invitations.</p>';return;}
 list.innerHTML=data.map(x=>`<article class="efn-card"><b>${esc(x.founder_networks?.name||"Private network")}</b><p>${esc(x.founder_networks?.description||"")}</p><button data-efn="accept" data-id="${esc(x.network_id)}">Accept invitation</button></article>`).join("");
}
async function openNetwork(nid){leaveNetwork();const {data:n,error}=await client().from("founder_networks").select("*").eq("id",nid).single();if(error||!n){toastMsg("Network is unavailable");return;}
 const {data:mem}=await client().from("founder_network_members").select("status,role").eq("network_id",nid).eq("user_id",id()).maybeSingle();
 if(n.visibility==="private"&&mem?.status!=="joined"){head(n.name,"Private network");body('<div class="efn-empty">This is a private network. You need an invitation to join.</div>');return;}
 const joined=mem?.status==="joined";
 active={...n,role:mem?.role||"member",joined};head(n.name,(n.visibility==="public"?"Public":"Private")+" network");
 body(`<div class="efn-room-info"><span>${esc(n.description||"Founder community")}</span><button data-efn="theme" title="Toggle dark mode">◐</button></div>${joined?"":'<button class="efn-primary" data-efn="join-active">Join this public network to send messages</button>'}<div id="efnMembers" class="efn-members">Loading members…</div><div id="efnMessages" class="efn-messages"><p class="efn-muted">Loading conversation…</p></div><div id="efnTyping" class="efn-typing" aria-live="polite"></div><div id="efnReply" class="efn-reply" hidden></div>${joined?'<div class="efn-composer"><button data-efn="emoji" aria-label="Emoji">☺</button><input id="efnInput" autocomplete="off" placeholder="Message the network…"><button data-efn="send" class="efn-send">➤</button></div>':'<div class="efn-muted">Join this public network to take part in the conversation.</div>'}<div id="efnEmoji" class="efn-emoji" hidden>${["😀","😂","❤️","🔥","👏","🚀","💡","🤝","🎉","🙏","👀","💪"].map(e=>`<button type="button">${e}</button>`).join("")}</div>${active.role==="owner"||active.role==="admin"?'<div class="efn-invitebar"><input id="efnInviteSearch" placeholder="Find a founder to invite"><button data-efn="invite">Invite</button><div id="efnInviteResults"></div></div>':""}`);
 await loadNetworkMembers(nid);await loadNetworkMessages(nid);subscribeNetwork(nid);
 const input=$("#efnInput");input?.addEventListener("input",broadcastTyping);input?.addEventListener("keydown",e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();sendNetworkMessage();}});
 $("#efnEmoji")?.addEventListener("click",e=>{if(e.target.tagName==="BUTTON"){input.value+=e.target.textContent;input.focus();}});
 $("#efnMessages")?.addEventListener("touchstart",startSwipe,{passive:true});$("#efnMessages")?.addEventListener("touchend",endSwipe,{passive:true});
}
async function loadNetworkMembers(nid){const {data,error}=await client().from("founder_network_members").select("user_id,role,status").eq("network_id",nid).eq("status","joined");
 const el=$("#efnMembers");if(!el)return;if(error){el.textContent="";return;}const ids=(data||[]).map(x=>x.user_id);const {data:profiles}=ids.length?await client().from("profiles").select("id,name").in("id",ids):{data:[]};const namesById={};(profiles||[]).forEach(p=>namesById[p.id]=p.name);el.innerHTML=`<span>${data?.length||0} members</span> · ${(data||[]).slice(0,5).map(x=>esc(namesById[x.user_id]||"Founder")).join(", ")}`;
}
async function loadNetworkMessages(nid){const {data,error}=await client().from("founder_network_messages").select("*").eq("network_id",nid).order("created_at",{ascending:true}).limit(200);
 const el=$("#efnMessages");if(!el)return;if(error){el.innerHTML='<p class="efn-muted">Could not load messages.</p>';return;}networkMessageCache.clear();(data||[]).forEach(m=>networkMessageCache.set(String(m.id),m));el.innerHTML=(data||[]).map(renderBubble).join("")||'<div class="efn-empty">Start the conversation. Share what you are building.</div>';el.scrollTop=el.scrollHeight;
}
function renderBubble(m){const mine=m.sender_id===id(),quoted=m.reply_to?networkMessageCache.get(String(m.reply_to)):null,quote=quoted?`<div class="efn-quote">${esc(quoted.sender_name||"Founder")}: ${esc(quoted.text||"Message deleted").slice(0,90)}</div>`:"";return `<article class="efn-msg ${mine?"mine":""}" data-mid="${esc(m.id)}"><div class="efn-msg-name">${mine?"You":esc(m.sender_name||"Founder")}</div>${quote}<div class="efn-bubble" data-mid="${esc(m.id)}">${m.deleted_at?"Message deleted":esc(m.text||"")}${m.edited_at&&!m.deleted_at?'<small> · edited</small>':""}</div><time>${m.created_at?new Date(m.created_at).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"}):""}</time></article>`;}
async function sendNetworkMessage(){if(!active||!active.joined||!id())return;const input=$("#efnInput"),text=input?.value.trim();if(!text)return;input.value="";const draft={id:"pending-"+Date.now(),sender_id:id(),sender_name:(typeof currentUser!=="undefined"&&currentUser?.user_metadata?.name)||"You",text,created_at:new Date().toISOString()};$("#efnMessages")?.insertAdjacentHTML("beforeend",renderBubble(draft));$("#efnMessages").scrollTop=$("#efnMessages").scrollHeight;
 const {data:p}=await client().from("profiles").select("name").eq("id",id()).maybeSingle();
 const {data:sent,error}=await client().from("founder_network_messages").insert({network_id:active.id,sender_id:id(),sender_name:p?.name||"Founder",text,reply_to:replyId}).select().single();
 if(error){toastMsg("Message not sent. Please try again.");input.value=text;const pending=document.querySelector(`[data-mid="${CSS.escape(draft.id)}"]`);pending?.remove();return;}
 networkMessageCache.set(String(sent.id),sent);const pending=document.querySelector(`[data-mid="${CSS.escape(draft.id)}"]`);if(pending)pending.outerHTML=renderBubble(sent);
 replyId=null;$("#efnReply").hidden=true;
}
let replyId=null, swipeStart=null, menuTarget=null;
function startSwipe(e){const b=e.target.closest(".efn-bubble");if(!b)return;swipeStart={id:b.dataset.mid,y:e.touches[0].clientY,x:e.touches[0].clientX};}
function endSwipe(e){if(!swipeStart)return;const t=e.changedTouches[0],dy=t.clientY-swipeStart.y,dx=t.clientX-swipeStart.x;if(dy>42&&Math.abs(dx)<55)replyTo(swipeStart.id);swipeStart=null;}
function replyTo(mid){replyId=mid;const m=document.querySelector(`[data-mid="${CSS.escape(mid)}"] .efn-bubble`);const box=$("#efnReply");box.hidden=false;box.textContent="↳ Replying to: "+(m?.textContent||"message").slice(0,90);$("#efnInput").focus();}
function subscribeNetwork(nid){const ch=client().channel("efn-network-"+nid);
 ch.on("postgres_changes",{event:"INSERT",schema:"public",table:"founder_network_messages",filter:`network_id=eq.${nid}`},payload=>{if(active?.id!==nid||payload.new.sender_id===id())return;networkMessageCache.set(String(payload.new.id),payload.new);const el=$("#efnMessages");if(el){el.insertAdjacentHTML("beforeend",renderBubble(payload.new));el.scrollTop=el.scrollHeight;}});
 ch.on("postgres_changes",{event:"UPDATE",schema:"public",table:"founder_network_messages",filter:`network_id=eq.${nid}`},payload=>{if(active?.id!==nid)return;const row=document.querySelector(`#efnMessages [data-mid="${CSS.escape(payload.new.id)}"] .efn-bubble`);if(row){row.textContent=payload.new.deleted_at?"Message deleted":payload.new.text||"";if(payload.new.edited_at&&!payload.new.deleted_at)row.insertAdjacentHTML("beforeend","<small> · edited</small>");}});
 ch.on("broadcast",{event:"typing"},p=>{if(p.payload?.user!==id()){$("#efnTyping").textContent=(p.payload?.name||"A founder")+" is typing…";clearTimeout(typingOff);typingOff=setTimeout(()=>$("#efnTyping").textContent="",1800);}});
 ch.subscribe();channel=ch;
}
function broadcastTyping(){if(!channel||!active)return;channel.send({type:"broadcast",event:"typing",payload:{user:id(),name:(typeof currentUser!=="undefined"&&currentUser?.user_metadata?.name)||"A founder"}});}
function leaveNetwork(){if(channel&&client()){client().removeChannel(channel);channel=null;}active=null;clearTimeout(typingOff);}
function toggleEmoji(){const p=$("#efnEmoji");if(p)p.hidden=!p.hidden;}
function toggleTheme(){const m=$("#efNetworkModal");m.classList.toggle("dark");localStorage.setItem("efn-theme",m.classList.contains("dark")?"dark":"light");}
function showMessageMenu(mid,button){menuTarget=mid;let old=$("#efnMsgMenu");old?.remove();const row=button.closest(".efn-msg"),mine=row?.classList.contains("mine");const m=document.createElement("div");m.id="efnMsgMenu";m.className="efn-msg-menu";m.innerHTML=`<button data-efn="reply">Reply</button><button data-efn="copy">Copy</button>${mine?'<button data-efn="edit">Edit</button><button data-efn="delete">Delete</button>':""}<button data-efn="cancel-menu">Cancel</button>`;row.appendChild(m);}
async function copyMessage(){const b=document.querySelector(`[data-mid="${CSS.escape(menuTarget)}"] .efn-bubble`);try{await navigator.clipboard.writeText(b?.textContent||"");toastMsg("Copied");}catch(e){toastMsg("Copy unavailable");}hideMessageMenu();}
function hideMessageMenu(){$("#efnMsgMenu")?.remove();}
async function editMessage(){const row=document.querySelector(`[data-mid="${CSS.escape(menuTarget)}"]`),b=row?.querySelector(".efn-bubble");if(!b)return;const next=prompt("Edit message",b.textContent);if(next===null||!next.trim())return;const {error}=await client().from("founder_network_messages").update({text:next.trim(),edited_at:new Date().toISOString()}).eq("id",menuTarget).eq("sender_id",id());if(error)toastMsg("Edit failed");else{b.textContent=next.trim();b.insertAdjacentHTML("beforeend","<small> · edited</small>");}hideMessageMenu();}
async function deleteMessage(){const {error}=await client().from("founder_network_messages").update({text:"",deleted_at:new Date().toISOString()}).eq("id",menuTarget).eq("sender_id",id());if(error)toastMsg("Delete failed");else{const b=document.querySelector(`[data-mid="${CSS.escape(menuTarget)}"] .efn-bubble`);if(b)b.textContent="Message deleted";}hideMessageMenu();}
function replyMessage(){replyTo(menuTarget);hideMessageMenu();}
async function inviteMember(){const input=$("#efnInviteSearch"),q=input?.value.trim();if(!q)return;const {data,error}=await client().from("profiles").select("id,name,avatar_url").ilike("name",`%${q}%`).neq("id",id()).limit(6);const box=$("#efnInviteResults");if(error||!data?.length){box.textContent="No matching founders found.";return;}box.innerHTML=data.map(p=>`<button type="button" data-invite-id="${esc(p.id)}">${esc(p.name||"Founder")} · Invite</button>`).join("");box.querySelectorAll("[data-invite-id]").forEach(b=>b.onclick=async()=>{const {error:e}=await client().from("founder_network_members").upsert({network_id:active.id,user_id:b.dataset.inviteId,role:"member",status:"invited"},{onConflict:"network_id,user_id"});if(e)toastMsg("Invitation failed");else{b.textContent="Invitation sent";b.disabled=true;}});}
document.addEventListener("pointerdown",e=>{const b=e.target.closest("#efnMessages .efn-bubble");if(!b)return;clearTimeout(window.__efnLong);window.__efnLong=setTimeout(()=>showMessageMenu(b.dataset.mid,b),520);});
document.addEventListener("pointerup",()=>clearTimeout(window.__efnLong),{passive:true});
document.addEventListener("contextmenu",e=>{const b=e.target.closest("#efnMessages .efn-bubble");if(b){e.preventDefault();showMessageMenu(b.dataset.mid,b);}});
document.addEventListener("touchend",()=>clearTimeout(window.__efnLong),{passive:true});
/* Direct chat: theme preference, emoji insert and swipe-down-to-reply. */
function enhanceDirectChat(){
 const chat=$("#chatModal"),head=chat?.querySelector(".ef-chat-head"),composer=chat?.querySelector(".ef-chat-composer"),input=$("#chatInput");
 if(!chat||!head||!composer||!input)return;
 chat.dataset.theme=localStorage.getItem("ef-direct-chat-theme")||"light";
 if(!head.querySelector("[data-ef-direct-theme]")){const b=document.createElement("button");b.type="button";b.dataset.efDirectTheme="1";b.className="efn-entry";b.textContent="◐";b.title="Toggle chat theme";head.appendChild(b);b.onclick=()=>{chat.dataset.theme=chat.dataset.theme==="dark"?"light":"dark";localStorage.setItem("ef-direct-chat-theme",chat.dataset.theme);};}
 if(!composer.querySelector("[data-ef-direct-emoji]")){const b=document.createElement("button");b.type="button";b.dataset.efDirectEmoji="1";b.className="ef-chat-attach";b.textContent="☺";b.title="Add emoji";composer.insertBefore(b,input);b.onclick=()=>{let p=$("#efDirectEmojiPanel");if(!p){p=document.createElement("div");p.id="efDirectEmojiPanel";p.className="efn-emoji";p.innerHTML=["😀","😂","❤️","🔥","👏","🚀","💡","🤝","🎉","🙏","👀","💪"].map(x=>`<button type="button">${x}</button>`).join("");composer.parentNode.insertBefore(p,composer);}else p.hidden=!p.hidden;};}
 if(!composer.parentNode.querySelector("#efDirectEmojiPanel")){const p=document.createElement("div");p.id="efDirectEmojiPanel";p.className="efn-emoji";p.hidden=true;p.innerHTML=["😀","😂","❤️","🔥","👏","🚀","💡","🤝","🎉","🙏","👀","💪"].map(x=>`<button type="button">${x}</button>`).join("");composer.parentNode.insertBefore(p,composer);}
 const panel=$("#efDirectEmojiPanel");if(panel&&!panel.dataset.bound){panel.dataset.bound="1";panel.addEventListener("click",e=>{if(e.target.tagName!=="BUTTON")return;const a=input.selectionStart,b=input.selectionEnd;input.setRangeText(e.target.textContent,a,b,"end");input.focus();});}
 const wrap=$("#chatMessages");if(wrap&&!wrap.dataset.swipeReply){wrap.dataset.swipeReply="1";let start=null;wrap.addEventListener("touchstart",e=>{const row=e.target.closest(".msg-row");if(row)start={id:row.dataset.messageId,y:e.touches[0].clientY,x:e.touches[0].clientX};},{passive:true});wrap.addEventListener("touchend",e=>{if(!start)return;const p=e.changedTouches[0];if(p.clientY-start.y>48&&Math.abs(p.clientX-start.x)<55){const row=wrap.querySelector(`[data-message-id="${CSS.escape(start.id)}"]`),bubble=row?.querySelector(".msg-bubble");if(row&&bubble){const ev=new Event("contextmenu",{bubbles:true,cancelable:true});bubble.dispatchEvent(ev);const reply=$("#efMsgMenu [data-mm='reply']");reply?.click();}}start=null;},{passive:true});}
}
const directObs=new MutationObserver(enhanceDirectChat);directObs.observe(document.body,{childList:true,subtree:true});enhanceDirectChat();
/* Add a clear entry point to the existing inbox without changing its layout. */
function addEntry(){const head=$("#inboxModal .ef-page-head");if(!head||head.querySelector("[data-open-founder-networks]"))return;const b=document.createElement("button");b.className="efn-entry";b.dataset.openFounderNetworks="1";b.textContent="＋ Networks";head.appendChild(b);b.onclick=window.efOpenFounderNetworks;}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",addEntry);else addEntry();
const observer=new MutationObserver(addEntry);observer.observe(document.body,{childList:true,subtree:true});
})();
