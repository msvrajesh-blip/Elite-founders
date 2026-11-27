/* =========================================================
   CHAT ACTIONS
   - Long-press (or right-click) a message: floating menu with Reply / Copy / Edit / Unsend / Delete; swipe a message to reply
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
    if(m.deleted_at) return "Message deleted";
    if(m.image_path&&!m.text) return "Photo";
    if(m.file_path&&!m.text) return "Document: "+oneLine(m.file_name,40);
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
    banner.innerHTML='<div class="ef-chat-banner-text"><b></b><span></span></div><button type="button" class="ef-chat-banner-x" aria-label="Cancel">&times;</button>';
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
  window.efChatReset=function(){ closeMenu(); clearMode(true); try{ var c=document.querySelector(".ef-chat-composer"); if(c&&c.__ckEmoji) c.__ckEmoji.close(); }catch(e){} };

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
    if(!m||m.sender_id!==meId()||m.deleted_at||m.image_path||m.file_path) return {error:{message:"This message can't be edited"}};
    if(String(m.text||"")===text) return {};
    var r=await efSupabase.from("messages").update({text:text,edited_at:new Date().toISOString()}).eq("id",id).eq("sender_id",meId()).select().maybeSingle();
    if(r.error) return r;
    if(!r.data) return {error:{message:"Not allowed or message no longer exists"}};
    window.efChatApplyUpdate(r.data);
    return {};
  };

  /* ---------- delete ---------- */
  async function doDelete(m){
    if(!m||m.sender_id!==meId()) return;
    var r=await efSupabase.from("messages").update({deleted_at:new Date().toISOString(),text:"",image_path:null,file_path:null,file_name:null,file_size:null}).eq("id",m.id).eq("sender_id",meId()).select().maybeSingle();
    if(r.error||!r.data){ toast("Could not delete this message"); return; }
    if(m.image_path){ try{ efSupabase.storage.from(BUCKET).remove([m.image_path]).catch(function(){}); }catch(e){} }
    if(m.file_path){ try{ efSupabase.storage.from("chat-files").remove([m.file_path]).catch(function(){}); }catch(e){} }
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
    var changed=!old||old.text!==merged.text||old.image_path!==merged.image_path||old.file_path!==merged.file_path||old.deleted_at!==merged.deleted_at||old.edited_at!==merged.edited_at||old.reply_to!==merged.reply_to;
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

  /* ---------- message menu: Instagram-style floating menu (see chatkit.js) ---------- */
  function closeMenu(){ if(window.efChatKit) window.efChatKit.closePopover(true); }
  function chatCfg(){
    return {
      rowSel:".msg-row", bubbleSel:".msg-bubble", scroller:document.getElementById("chatMessages"),
      getMessage:function(row){ var id=row&&row.dataset&&row.dataset.messageId; return id?(store.get(String(id))||null):null; },
      isMine:function(m){ return m.sender_id===meId(); },
      actionsFor:function(m){
        if(!m||m.deleted_at) return [];
        var mine=m.sender_id===meId(), a=[{id:"reply",label:"Reply",icon:"reply"}];
        if(m.text) a.push({id:"copy",label:"Copy",icon:"copy"});
        if(mine&&m.text&&!m.image_path&&!m.file_path) a.push({id:"edit",label:"Edit",icon:"edit"});
        if(mine) a.push({id:"unsend",label:"Unsend",icon:"unsend",danger:true,confirm:"Unsend this message for everyone? This can't be undone."});
        a.push({id:"delete",label:"Delete",icon:"trash",danger:true});
        return a;
      },
      onAction:function(id,m,row){
        if(id==="reply") return startReply(m);
        if(id==="edit") return startEdit(m);
        if(id==="copy") return window.efChatKit.copy(m.text||"");
        if(id==="unsend") return doDelete(m);
        if(id==="delete"){                       /* delete for me only: hidden on this device */
          window.efChatKit.hide(m.id);
          if(row){ row.style.transition="opacity .2s ease, transform .2s ease"; row.style.opacity="0"; row.style.transform="scale(.96)"; setTimeout(function(){ row.classList.add("ck-hidden"); row.style.cssText=""; },200); }
          if(mode.replyId&&String(mode.replyId)===String(m.id)) clearMode(true);
          toast("Deleted for you");
        }
      },
      onReply:function(m){ if(m&&!m.deleted_at) startReply(m); }
    };
  }

  /* ---------- redraw only what changed (no flicker when the list is refreshed) ---------- */
  window.efChatSync=function(wrap,messages){
    try{
      var rows=wrap.querySelectorAll(".msg-row[data-message-id]"); if(!rows.length||!messages||!messages.length) return false;
      var domIds=[]; rows.forEach(function(r){ domIds.push(r.dataset.messageId); });
      var incoming=messages.map(function(m){ return String(m.id); }), domSet={}, inSet={};
      domIds.forEach(function(i){ domSet[i]=1; }); incoming.forEach(function(i){ inSet[i]=1; });
      var i, last=-1;
      for(i=0;i<domIds.length;i++){ if(!inSet[domIds[i]]) return false; var ix=incoming.indexOf(domIds[i]); if(ix<last) return false; last=ix; }
      for(i=0;i<incoming.length;i++){ if(!domSet[incoming[i]]&&i<last) return false; }
      messages.forEach(function(m){
        if(domSet[String(m.id)]) window.efChatApplyUpdate(m);
        else if(typeof appendMessageWithoutFlicker==="function") appendMessageWithoutFlicker(m);
      });
      window.efChatStoreSet(messages);
      return true;
    }catch(e){ return false; }
  };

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

  /* ---------- wire up the shared chat kit: menu, swipe-reply, emoji, typing ---------- */
  function initKit(){
    var K=window.efChatKit, wrap=document.getElementById("chatMessages"); if(!K||!wrap) return;
    K.bind(wrap,chatCfg());
    var comp=document.querySelector(".ef-chat-composer"), input=document.getElementById("chatInput");
    if(comp&&input){
      /* emoji button removed from the normal chat (still available in Founder Networks) */
      input.addEventListener("input",function(){ if(input.value.trim()) K.typing.ping(); else K.typing.stop(); });
      input.addEventListener("blur",function(){ K.typing.stop(); });
      document.addEventListener("click",function(e){ if(e.target.closest&&e.target.closest("#sendMessageBtn")) K.typing.stop(); },true);
      document.addEventListener("keypress",function(e){ if(e.target===input&&e.key==="Enter") K.typing.stop(); },true);
    }
    var modal=document.getElementById("chatModal"), joined=null;
    function myName(){ try{ return (currentUser.user_metadata&&currentUser.user_metadata.name)||"Someone"; }catch(e){ return "Someone"; } }
    function sync(){
      if(!modal) return;
      var open=modal.classList.contains("show"), cid=null;
      try{ cid=(typeof currentConversationId!=="undefined")?currentConversationId:null; }catch(e){}
      if(open&&cid){
        if(joined!==cid){
          joined=cid;
          K.typing.join("dm-"+cid,{id:meId(),name:myName(),avatar:""},function(list){
            var img=document.querySelector("#chatPhotoDisplay img"), nm=otherName();
            K.typing.render(wrap,list.length?[{id:list[0].id,name:nm,avatar:img?img.getAttribute("src"):""}]:[],false);
          });
          K.typing.stickLast(wrap);
        }
      } else if(joined){
        joined=null; K.typing.leave(); K.typing.render(wrap,[],false);
        var em=comp&&comp.__ckEmoji; if(em) em.close();
      }
    }
    if(modal){ new MutationObserver(sync).observe(modal,{attributes:true,attributeFilter:["class"]}); setInterval(function(){ if(modal.classList.contains("show")||joined) sync(); },600); }
  }
  if(document.readyState==="loading") document.addEventListener("DOMContentLoaded",initKit); else initKit();
})();
