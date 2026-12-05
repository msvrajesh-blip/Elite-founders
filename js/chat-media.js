/* =========================================================
   CHAT PHOTOS + SAFE LINKS
   - Photos are compressed on the phone, stored in the PRIVATE
     "chat-images" bucket and shown through short-lived signed links.
   - Tap a photo to open the full-screen viewer (tap image to zoom,
     Download button saves it).
   - Links in messages: only http/https, opened with rel="noopener".
   ========================================================= */
(function(){
  "use strict";
  var BUCKET="chat-images";
  var MAX_PICK=15*1024*1024;      // largest file we accept from the phone
  var MAX_EDGE=1280;              // longest side after compression
  var QUALITY=0.8;                // JPEG quality after compression
  var PATH_OK=/^[0-9A-Za-z_-]+\/[0-9A-Za-z._-]+$/;
  var urlCache=new Map();
  var sendingPhoto=false;

  /* ---------- safe links ---------- */
  window.efLinkify=function(text){
    var s=String(text==null?"":text);
    var re=/https?:\/\/[^\s<>"']+/gi, out="", last=0, m;
    while((m=re.exec(s))){
      var raw=m[0], tail="";
      var t=raw.match(/[.,;:!?)\]}]+$/);
      if(t){tail=t[0]; raw=raw.slice(0,-tail.length);}
      var href="";
      try{var u=new URL(raw); if(u.protocol==="http:"||u.protocol==="https:") href=u.href;}catch(e){}
      out+=escapeHtml(s.slice(last,m.index));
      out+= href
        ? '<a class="msg-link" href="'+escapeHtml(href)+'" target="_blank" rel="noopener noreferrer nofollow ugc">'+escapeHtml(raw)+'</a>'
        : escapeHtml(raw);
      out+=escapeHtml(tail);
      last=m.index+m[0].length;
    }
    return out+escapeHtml(s.slice(last));
  };

  /* ---------- message body (photo + text) ---------- */
  window.efMsgHasPhoto=function(m){ return !!(m&&!m.deleted_at&&m.image_path&&PATH_OK.test(String(m.image_path))); };

  window.efMsgBodyHtml=function(m){
    if(m&&m.deleted_at) return '<div class="msg-text msg-deleted">This message was deleted</div>';
    var h="";
    if(m&&m.reply_to&&typeof efChatQuoteHtml==="function") h+=efChatQuoteHtml(m.reply_to);
    if(efMsgHasPhoto(m)){
      var p=escapeHtml(String(m.image_path));
      h+='<button type="button" class="msg-photo" data-img-path="'+p+'" aria-label="Open photo"><img alt="Photo" data-img-path="'+p+'"></button>';
    }
    if(m&&m.file_path&&window.efDocs) h+=window.efDocs.cardHtml(m,"dm");
    if(m&&m.text) h+='<div class="msg-text">'+efLinkify(m.text)+(m.edited_at?' <span class="msg-edited">edited</span>':'')+'</div>';
    return h;
  };

  /* ---------- signed links for the private bucket ---------- */
  async function signed(path,download){
    if(!PATH_OK.test(path)||typeof efSupabase==="undefined"||!efSupabase) return null;
    var key=path+(download?"|"+download:"");
    var c=urlCache.get(key);
    if(c&&c.exp>Date.now()) return c.url;
    var opts=download?{download:download}:undefined;
    var r=await efSupabase.storage.from(BUCKET).createSignedUrl(path,3600,opts);
    if(r.error||!r.data||!r.data.signedUrl) return null;
    urlCache.set(key,{url:r.data.signedUrl,exp:Date.now()+50*60*1000});
    return r.data.signedUrl;
  }

  window.efHydrateChatImages=function(root){
    var scope=root||document;
    scope.querySelectorAll("img[data-img-path]:not([src])").forEach(function(img){
      if(img.dataset.loading) return;
      img.dataset.loading="1";
      var btn=img.closest(".msg-photo");
      signed(img.dataset.imgPath).then(function(u){
        if(!u){ if(btn) btn.classList.add("failed"); return; }
        img.onload=function(){
          if(btn) btn.classList.add("loaded");
          var wrap=document.getElementById("chatMessages");
          if(wrap&&wrap.scrollHeight-wrap.scrollTop-wrap.clientHeight<600) wrap.scrollTop=wrap.scrollHeight;
        };
        img.onerror=function(){ if(btn) btn.classList.add("failed"); };
        img.src=u;
      }).catch(function(){ if(btn) btn.classList.add("failed"); });
    });
  };

  /* ---------- compress on the phone ---------- */
  function loadImage(file){
    return new Promise(function(res,rej){
      var url=URL.createObjectURL(file), img=new Image();
      img.onload=function(){URL.revokeObjectURL(url);res(img);};
      img.onerror=function(){URL.revokeObjectURL(url);rej(new Error("Could not read image"));};
      img.src=url;
    });
  }
  async function compress(file){
    var src;
    try{ src=await createImageBitmap(file,{imageOrientation:"from-image"}); }
    catch(e){ src=await loadImage(file); }
    var w0=src.width||src.naturalWidth, h0=src.height||src.naturalHeight;
    if(!w0||!h0) throw new Error("Empty image");
    var k=Math.min(1,MAX_EDGE/Math.max(w0,h0));
    var w=Math.max(1,Math.round(w0*k)), h=Math.max(1,Math.round(h0*k));
    var cv=document.createElement("canvas"); cv.width=w; cv.height=h;
    var ctx=cv.getContext("2d");
    ctx.fillStyle="#fff"; ctx.fillRect(0,0,w,h);   // PNG transparency -> white
    ctx.drawImage(src,0,0,w,h);
    if(src.close) src.close();
    var blob=await new Promise(function(r){cv.toBlob(r,"image/jpeg",QUALITY);});
    if(!blob) throw new Error("Could not compress image");
    return blob;
  }
  function uid(){
    if(window.crypto&&crypto.randomUUID) return crypto.randomUUID();
    return Date.now().toString(36)+Math.random().toString(36).slice(2,10);
  }

  /* ---------- send a photo ---------- */
  window.efSendChatPhoto=async function(file,label){
    if(sendingPhoto) return false;
    if(typeof requireSupabase==="function"&&!requireSupabase()) return false;
    if(!currentConversationId||!currentUser){ toast("Open a chat first"); return false; }
    if(!file||!/^image\//i.test(file.type||"")){ toast("Please choose an image"); return false; }
    if(file.size>MAX_PICK){ toast("Image is too large (max 15 MB)"); return false; }
    var cm=(typeof efChatComposerMode==="function")?efChatComposerMode():{};
    if(cm.editId){ toast("Finish or cancel editing first"); return false; }
    var convId=currentConversationId, userId=currentUser.id, replyId=cm.replyId||null;
    var attach=document.getElementById("chatPlusBtn");
    sendingPhoto=true; if(attach){attach.disabled=true; attach.setAttribute("aria-busy","true");}
    toast(label||"Sending photo…");
    var path=String(convId)+"/"+uid()+".jpg";
    try{
      var blob=await compress(file);
      var up=await efSupabase.storage.from(BUCKET).upload(path,blob,{contentType:"image/jpeg",cacheControl:"3600",upsert:false});
      if(up.error){ toast("Photo upload failed: "+(up.error.message||"storage error")); return false; }
      var row={conversation_id:convId,sender_id:userId,text:"",image_path:path};
      if(replyId) row.reply_to=replyId;
      var ins=await efSupabase.from("messages").insert(row);
      if(ins.error){
        efSupabase.storage.from(BUCKET).remove([path]).catch(function(){});
        toast("Photo could not be sent: "+(ins.error.message||"database error"));
        return false;
      }
      if(replyId&&typeof efChatClearMode==="function") efChatClearMode();
      if(typeof scheduleMessageBadgeRefresh==="function") scheduleMessageBadgeRefresh(0);
      return true;
    }catch(err){
      console.warn("Photo send failed:",err&&err.message);
      toast("Photo could not be sent. Please try again.");
      return false;
    }finally{
      sendingPhoto=false; if(attach){attach.disabled=false; attach.removeAttribute("aria-busy");}
    }
  };

  /* ---------- full-screen viewer ---------- */
  var viewer=null, pvImg=null, pvPath="";
  function buildViewer(){
    if(viewer) return;
    viewer=document.createElement("div");
    viewer.id="efPhotoViewer"; viewer.className="ef-photo-viewer";
    viewer.setAttribute("role","dialog"); viewer.setAttribute("aria-modal","true"); viewer.setAttribute("aria-label","Photo viewer");
    viewer.innerHTML=
      '<div class="ef-pv-bar">'+
        '<button type="button" class="ef-pv-btn" data-pv="close" aria-label="Back"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5 8 12l7 7"/></svg><span>Back</span></button>'+
        '<button type="button" class="ef-pv-btn" data-pv="download" aria-label="Download photo"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11M7 11l5 5 5-5M5 20h14"/></svg><span>Download</span></button>'+
      '</div>'+
      '<div class="ef-pv-stage" data-pv="stage"><img id="efPvImg" alt="Photo"></div>'+
      '<div class="ef-pv-hint">Tap the photo to zoom</div>';
    document.body.appendChild(viewer);
    if(typeof window.efRegisterOverlay==="function"){ try{ window.efRegisterOverlay("chatphoto",viewer,closeViewer); }catch(e){} }   /* phone Back closes the photo */
    pvImg=viewer.querySelector("#efPvImg");
    viewer.addEventListener("click",function(e){
      var t=e.target.closest("[data-pv]"); if(!t) return;
      var a=t.getAttribute("data-pv");
      if(a==="close") closeViewer();
      else if(a==="download") downloadPhoto();
      else if(a==="stage"&&e.target===pvImg) viewer.classList.toggle("zoomed");
      else if(a==="stage") closeViewer();
    });
  }
  async function openViewer(path){
    if(!PATH_OK.test(path)) return;
    buildViewer(); pvPath=path;
    viewer.classList.remove("zoomed"); pvImg.removeAttribute("src");
    viewer.classList.add("show"); document.documentElement.classList.add("ef-pv-open");
    var u=await signed(path);
    if(!u){ toast("Could not load this photo"); closeViewer(); return; }
    if(pvPath===path) pvImg.src=u;
  }
  function closeViewer(){
    if(!viewer) return;
    viewer.classList.remove("show","zoomed"); pvPath="";
    document.documentElement.classList.remove("ef-pv-open");
    if(pvImg) pvImg.removeAttribute("src");
  }
  async function downloadPhoto(){
    if(!pvPath) return;
    var name="elitefounders-photo-"+Date.now()+".jpg";
    var u=await signed(pvPath,name);
    if(!u){ toast("Could not download this photo"); return; }
    var a=document.createElement("a");
    a.href=u; a.download=name; a.rel="noopener";
    document.body.appendChild(a); a.click(); a.remove();
  }

  /* ---------- wiring (own listeners; existing handlers untouched) ---------- */
  document.addEventListener("click",function(e){
    var p=e.target.closest&&e.target.closest(".msg-photo");
    if(p&&p.dataset.imgPath){ e.preventDefault(); openViewer(p.dataset.imgPath); return; }
  });
  document.addEventListener("change",function(e){
    if(e.target&&e.target.id==="chatPhotoInput"){
      var list=Array.prototype.slice.call(e.target.files||[]);
      e.target.value="";
      if(!list.length) return;
      if(list.length===1){ efSendChatPhoto(list[0]); return; }
      sendMany(list);
    }
  });
  /* several photos picked at once: they are sent one after another, in the order they were chosen */
  var MAX_MANY=10, sendingMany=false;
  async function sendMany(list){
    if(sendingMany) return;
    list=list.filter(function(f){return f&&/^image\//i.test(f.type||"");});
    if(!list.length){ toast("Please choose images"); return; }
    if(list.length>MAX_MANY){ toast("You can send up to "+MAX_MANY+" photos at a time"); list=list.slice(0,MAX_MANY); }
    sendingMany=true;
    var ok=0, convAtStart=currentConversationId;
    try{
      for(var i=0;i<list.length;i++){
        if(currentConversationId!==convAtStart) break;          // the person left this chat
        var done=await efSendChatPhoto(list[i],"Sending photo "+(i+1)+" of "+list.length+"…");
        if(done) ok++; else if(currentConversationId!==convAtStart) break;
      }
    }finally{ sendingMany=false; }
    if(ok&&ok<list.length) toast(ok+" of "+list.length+" photos sent");
    else if(ok) toast(ok+" photos sent");
  }

  // Esc closes the photo first, without also closing the chat underneath.
  document.addEventListener("keydown",function(e){
    if(e.key==="Escape"&&viewer&&viewer.classList.contains("show")){
      e.stopImmediatePropagation(); closeViewer();
    }
  },true);
})();
