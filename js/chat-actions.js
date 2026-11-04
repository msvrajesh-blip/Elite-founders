/* =========================================================
   CHAT ACTIONS
   - Long-press (or right-click) a message: Reply / Copy / Edit / Delete
   - Reply: quoted message shown above the reply; tap the quote to jump to it
   - Edit: your own text messages, shows "edited"
   - Delete: your own messages (text or photo), shows "This message was deleted"
   - Live updates: edits / deletes appear instantly for both people
   ========================================================= */
(function(){
  "use strict";
  var BUCKET="chat-images";
  var LONG_PRESS_MS=420;
  var store=new Map();                       // message id -> message row
  var mode={editId:null,replyId:null,draft:""};
  var menu=null, banner=null, current=null, selectedBubble=null;
  var menuOpenedAt=0, lpTimer=null, lpStart=null, suppressUntil=0;

  function meId(){ try{ return currentUser&&currentUser.id; }catch(e){ return null; } }
  function otherName(){ var n=document.getElementById("chatPersonName"); return (n&&n.textContent)||"Them"; }
  function oneLine(t,n){ return String(t||"").replace(/\s+/g," ").trim().slice(0,n||90); }
  function snippetOf(m){
    if(!m) return "Original message unavailable";
    if(m.deleted_at) return "🚫 Message deleted";
    if(m.image_path&&!m.text) return "📷 Photo";
    return oneLine(m.text,90)||"…";
  }

  /* ---------- message store ---------- */
  window.efChatStoreSet=function(list){ store.clear(); (list||[]).forEach(function(m){ if(m&&m.id!=null) store.set(String(m.id),m); }); };
  window.efChatStoreOne=function(m){ if(m&&m.id!=null) store.set(String(m.id),m); };

  /* ---------- quoted message block (used by chat-media.js) ---------- */
  window.efChatQuoteHtml=function(replyId){
    var r=store.get(String(replyId)), who;
    if(!r) who="Message";
    else who=(r.sender_id===meId())?"You":otherName();
    return '<div class="msg-quote" data-reply-id="'+escapeHtml(String(replyId))+'"><b>'+escapeHtml(who)+'</b><span>'+escapeHtml(snippetOf(r))+'</span></div>';
  };

  /* ---------- composer banner + modes ---------- */
  function ensureBanner(){
    if(banner) return banner;
    var comp=document.querySelector(".ef-chat-composer");
    if(!comp||!comp.parentNode) return null;
    banner=document.createElement("div");
    banner.className="ef-chat-banner"; banner.hidden=true;
    banner.innerHTML='<div class="ef-chat-banner-text"><b></b><span></span></div><button type="button" class="ef-chat-banner-x" aria-label="Cancel">✕</button>';
    comp.parentNode.insertBefore(banner,comp);
    banner.querySelector("button").addEventListener("click",function(){ clearMode(true); });
    return banner;
  }
  function showBanner(title,text){
    var b=ensureBanner(); if(!b) return;
    b.querySelector("b").textContent=title;
    b.querySelector("span").textContent=text;
    b.hidden=false;
  }
  function clearMode(restoreDraft){
    var input=document.getElementById("chatInput");
    if(mode.editId&&input&&restoreDraft!==false) input.value=mode.draft||"";
    mode.editId=null; mode.replyId=null; mode.draft="";
    if(banner) banner.hidden=true;
  }
  window.efChatComposerMode=function(){ return {editId:mode.editId,replyId:mode.replyId}; };
  window.efChatClearMode=function(){ clearMode(true); };
  window.efChatReset=function(){ closeMenu(); clearMode(true); };

  function startReply(m){
    var input=document.getElementById("chatInput");
    if(mode.editId) clearMode(true);
    mode.replyId=m.id;
    showBanner("Replying to "+((m.sender_id===meId())?"yourself":otherName()),snippetOf(m));
    if(input) input.focus();
  }
  function startEdit(m){
    var input=document.getElementById("chatInput"); if(!input) return;
    if(!mode.editId) mode.draft=input.value;
    mode.editId=m.id; mode.replyId=null;
    input.value=m.text||"";
    showBanner("Editing message",oneLine(m.text,90));
    input.focus();
    try{ input.setSelectionRange(input.value.length,input.value.length); }catch(e){}
  }

  /* ---------- save edit (called from sendMessage) ---------- */
  window.efChatSaveEdit=async function(id,text){
    var m=store.get(String(id));
    if(!m||m.sender_id!==meId()||m.deleted_at||m.image_path) return {error:{message:"This message can't be edited"}};
    if(String(m.text||"")===text) return {};
    var r=await efSupabase.from("messages").update({text:text,edited_at:new Date().toISOString()}).eq("id",id).eq("sender_id",meId()).select().maybeSingle();
    if(r.error) return r;
    if(!r.data) return {error:{message:"Not allowed or message no longer exists"}};
    window.efChatApplyUpdate(r.data);
    return {};
  };

  /* ---------- delete ---------- */
  function doDeleteForMe(m){
    if(!m||m.id==null)return;
    var key="ef-hidden-messages-"+meId()+"-"+(typeof currentConversationId!=="undefined"?currentConversationId:"");
    var ids=[];try{ids=JSON.parse(localStorage.getItem(key)||"[]");}catch(e){}
    if(!ids.includes(String(m.id)))ids.push(String(m.id));
    try{localStorage.setItem(key,JSON.stringify(ids));}catch(e){}
    var row=document.querySelector('.msg-row[data-message-id="'+CSS.escape(String(m.id))+'"]');if(row)row.remove();
    closeMenu();toast("Message deleted from your view");
  }
  async function doDelete(m){
    if(!m||m.sender_id!==meId()) return;
    var r=await efSupabase.from("messages").update({deleted_at:new Date().toISOString(),text:"",image_path:null}).eq("id",m.id).eq("sender_id",meId()).select().maybeSingle();
    if(r.error||!r.data){ toast("Could not delete this message"); return; }
    if(m.image_path){ try{ efSupabase.storage.from(BUCKET).remove([m.image_path]).catch(function(){}); }catch(e){} }
    if(mode.replyId&&String(mode.replyId)===String(m.id)) clearMode(true);
    if(mode.editId&&String(mode.editId)===String(m.id)) clearMode(true);
    window.efChatApplyUpdate(r.data);
  }

  /* ---------- live update of one row (edit / delete / seen) ---------- */
  window.efChatApplyUpdate=function(m){
    if(!m||m.id==null) return;
    var key=String(m.id), old=store.get(key), merged=Object.assign({},old||{},m);
    store.set(key,merged);
    var wrap=document.getElementById("chatMessages"); if(!wrap) return;
    var row=wrap.querySelector('[data-message-id="'+CSS.escape(key)+'"]'); if(!row) return;
    var bubble=row.querySelector(".msg-bubble");
    var changed=!old||old.text!==merged.text||old.image_path!==merged.image_path||old.deleted_at!==merged.deleted_at||old.edited_at!==merged.edited_at||old.reply_to!==merged.reply_to;
    if(changed&&bubble){
      bubble.className="msg-bubble"+((typeof efMsgHasPhoto==="function"&&efMsgHasPhoto(merged))?" has-photo":"");
      bubble.innerHTML=(typeof efMsgBodyHtml==="function")?efMsgBodyHtml(merged):escapeHtml(merged.text||"");
      if(typeof efHydrateChatImages==="function") efHydrateChatImages(row);
      // refresh quotes of this message inside other bubbles
      wrap.querySelectorAll('.msg-quote[data-reply-id="'+CSS.escape(key)+'"]').forEach(function(q){
        var t=document.createElement("div"); t.innerHTML=window.efChatQuoteHtml(key);
        if(t.firstChild) q.replaceWith(t.firstChild);
      });
    }
    var meta=row.querySelector(".msg-meta");
    if(meta&&merged.sender_id===meId()){
      var tag=meta.querySelector(".msg-seen");
      var want=!!merged.seen&&(typeof efShowSeenStatus==="undefined"||efShowSeenStatus);
      if(want&&!tag) meta.insertAdjacentHTML("beforeend",'<span class="msg-seen">Seen</span>');
      else if(!want&&tag) tag.remove();
    }
  };

  /* ---------- action menu (bottom sheet) ---------- */
  function buildMenu(){
    if(menu) return;
    menu=document.createElement("div");
    menu.id="efMsgMenu"; menu.className="ef-msg-menu";
    menu.setAttribute("role","dialog"); menu.setAttribute("aria-modal","true"); menu.setAttribute("aria-label","Message options");
    menu.innerHTML='<div class="ef-msg-sheet"><div class="ef-msg-preview"></div><div class="ef-msg-actions"></div></div>';
    document.body.appendChild(menu);
    menu.addEventListener("click",function(e){
      if(e.target===menu){ if(Date.now()-menuOpenedAt>500) closeMenu(); return; }
      var b=e.target.closest("[data-mm]"); if(b) runAction(b.getAttribute("data-mm"));
    });
  }
  function setActions(list,previewText){
    menu.querySelector(".ef-msg-preview").textContent=previewText;
    var box=menu.querySelector(".ef-msg-actions"); box.innerHTML="";
    list.forEach(function(a){
      var b=document.createElement("button");
      b.type="button"; b.className="ef-msg-btn"+(a[2]?" "+a[2]:""); b.setAttribute("data-mm",a[0]); b.textContent=a[1];
      box.appendChild(b);
    });
  }
  function clearSelected(){ if(selectedBubble){ selectedBubble.classList.remove("msg-selected"); selectedBubble=null; } }
  function openMenu(bubble){
    var row=bubble.closest(".msg-row"), id=row&&row.dataset.messageId;
    var m=id&&store.get(String(id));
    if(!m||m.deleted_at) return;
    buildMenu(); current=m;
    clearSelected(); selectedBubble=bubble; bubble.classList.add("msg-selected");
    var mine=m.sender_id===meId(), acts=[["reply","Reply"]];
    if(m.text) acts.push(["copy","Copy text"]);
    if(mine&&m.text&&!m.image_path) acts.push(["edit","Edit"]);
    if(mine) acts.push(["unsend","Unsend","danger"]);
    acts.push(["delete","Delete for me","danger"]);
    acts.push(["cancel","Cancel","muted"]);
    setActions(acts,snippetOf(m));
    var rect=bubble.getBoundingClientRect(), sheet=menu.querySelector(".ef-msg-sheet");
    var width=Math.min(300,window.innerWidth-24);
    sheet.style.left=Math.max(12,Math.min(rect.left,window.innerWidth-width-12))+"px";
    sheet.style.top=Math.max(12,Math.min(rect.top-125,window.innerHeight-190))+"px";
    sheet.style.bottom="auto"; sheet.style.position="fixed";
    menu.classList.add("show"); menuOpenedAt=Date.now();
  }
  function closeMenu(){ if(menu) menu.classList.remove("show"); clearSelected(); }
  function runAction(a){
    var m=current; if(!m) return closeMenu();
    if(a==="cancel") return closeMenu();
    if(a==="reply"){ closeMenu(); return startReply(m); }
    if(a==="edit"){ closeMenu(); return startEdit(m); }
    if(a==="copy"){ closeMenu(); return copyText(m.text||""); }
    if(a==="unsend"){
      setActions([["confirm-delete","Unsend for everyone","danger"],["cancel","Cancel","muted"]],"Remove this message for everyone? This can't be undone.");
      return;
    }
    if(a==="delete"){ closeMenu(); return doDeleteForMe(m); }
    if(a==="confirm-delete"){ closeMenu(); return doDelete(m); }
  }
  function copyText(t){
    function fallback(){
      var ta=document.createElement("textarea"); ta.value=t; ta.style.cssText="position:fixed;opacity:0;top:0;left:0";
      document.body.appendChild(ta); ta.select();
      try{ document.execCommand("copy"); toast("Copied"); }catch(e){ toast("Could not copy"); }
      ta.remove();
    }
    if(navigator.clipboard&&navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(function(){ toast("Copied"); },fallback);
    else fallback();
  }

  /* ---------- long-press detection ---------- */
  function bubbleFrom(t){ return t&&t.closest?t.closest("#chatMessages .msg-bubble"):null; }
  document.addEventListener("touchstart",function(e){
    var b=bubbleFrom(e.target); if(!b||!e.touches||e.touches.length!==1) return;
    var t=e.touches[0]; lpStart={x:t.clientX,y:t.clientY};
    clearTimeout(lpTimer);
    lpTimer=setTimeout(function(){
      lpTimer=null; suppressUntil=Date.now()+800; openMenu(b);
      try{ if(navigator.vibrate) navigator.vibrate(12); }catch(_){}
    },LONG_PRESS_MS);
  },{passive:true});
  document.addEventListener("touchmove",function(e){
    if(!lpTimer||!e.touches||!e.touches[0]||!lpStart) return;
    var t=e.touches[0];
    if(Math.abs(t.clientX-lpStart.x)>10||Math.abs(t.clientY-lpStart.y)>10){ clearTimeout(lpTimer); lpTimer=null; }
  },{passive:true});
  ["touchend","touchcancel"].forEach(function(n){
    document.addEventListener(n,function(){ if(lpTimer){ clearTimeout(lpTimer); lpTimer=null; } },{passive:true});
  });
  // mouse right-click / browsers that fire contextmenu on long-press
  document.addEventListener("contextmenu",function(e){
    var b=bubbleFrom(e.target); if(!b) return;
    e.preventDefault();
    if(Date.now()<suppressUntil) return;
    suppressUntil=Date.now()+800; openMenu(b);
  });
  // swallow the tap that follows a long-press (so a photo/link doesn't also open)
  document.addEventListener("click",function(e){
    if(Date.now()<suppressUntil&&bubbleFrom(e.target)){ e.preventDefault(); e.stopImmediatePropagation(); }
  },true);

  /* ---------- tap a quote -> jump to the original ---------- */
  document.addEventListener("click",function(e){
    var q=e.target.closest&&e.target.closest("#chatMessages .msg-quote"); if(!q) return;
    var id=q.getAttribute("data-reply-id");
    var row=document.querySelector('#chatMessages [data-message-id="'+CSS.escape(id)+'"]');
    if(!row){ toast("Original message not found"); return; }
    row.scrollIntoView({block:"center",behavior:"smooth"});
    row.classList.remove("msg-flash"); void row.offsetWidth; row.classList.add("msg-flash");
    setTimeout(function(){ row.classList.remove("msg-flash"); },1400);
  });

  // Esc closes the menu first (without closing the chat behind it)
  document.addEventListener("keydown",function(e){
    if(e.key==="Escape"&&menu&&menu.classList.contains("show")){ e.stopImmediatePropagation(); closeMenu(); }
  },true);
})();
