/* =========================================================
   POST PREVIEW SCREEN
   Tap a post's photo or caption (feed, Explore or a profile) to open a
   full-screen preview. The caption is shortened to 3 lines with a
   "Read more" / "Show less" button.
   ========================================================= */
(function(){
  "use strict";
  var pv=null, scroll=null, headBox=null, mediaBox=null, capEl=null, moreBtn=null;

  function build(){
    if(pv) return;
    pv=document.createElement("div");
    pv.id="efPostPreview"; pv.className="ef-post-preview";
    pv.setAttribute("role","dialog"); pv.setAttribute("aria-modal","true"); pv.setAttribute("aria-label","Post preview");
    pv.innerHTML=
      '<div class="ef-pp-bar"><button type="button" class="ef-pp-back" data-pp="close" aria-label="Close preview">&#8592; Back</button><span class="ef-pp-title">Post</span></div>'+
      '<div class="ef-pp-scroll"><div class="ef-pp-head"></div><div class="ef-pp-media"></div>'+
      '<div class="ef-pp-body"><div class="ef-pp-caption clamped"></div><button type="button" class="ef-pp-more" data-pp="more" hidden>Read more</button></div></div>';
    document.body.appendChild(pv);
    scroll=pv.querySelector(".ef-pp-scroll"); headBox=pv.querySelector(".ef-pp-head");
    mediaBox=pv.querySelector(".ef-pp-media"); capEl=pv.querySelector(".ef-pp-caption"); moreBtn=pv.querySelector(".ef-pp-more");
    pv.addEventListener("click",function(e){
      var b=e.target.closest("[data-pp]"); if(!b) return;
      var a=b.getAttribute("data-pp");
      if(a==="close") close();
      else if(a==="more"){
        var open=capEl.classList.toggle("clamped")===false;
        moreBtn.textContent=open?"Show less":"Read more";
      }
    });
  }

  function open(card){
    build();
    var key=(card.getAttribute("data-content-key")||"").replace(/^post:/,"");
    var img=card.querySelector(".post-image img");
    var cap=card.querySelector(".post-caption");
    var nameEl=card.querySelector(".post-name-btn");
    var avatar=card.querySelector(".post-avatar");
    var when="";
    try{
      var found=(typeof dbPosts!=="undefined")?dbPosts.find(function(p){ return String(p.id)===key; }):null;
      if(found&&found.created_at) when=new Date(found.created_at).toLocaleDateString([], {day:"numeric",month:"short",year:"numeric"});
    }catch(e){}

    headBox.innerHTML="";
    if(avatar){ var a2=avatar.cloneNode(true); headBox.appendChild(a2); }
    var who=document.createElement("div"); who.className="ef-pp-who";
    var nm=document.createElement("b"); nm.textContent=(nameEl&&nameEl.textContent)||"Community member"; who.appendChild(nm);
    if(when){ var tm=document.createElement("span"); tm.textContent=when; who.appendChild(tm); }
    headBox.appendChild(who);

    mediaBox.innerHTML="";
    var src=img&&img.getAttribute("src");
    if(src){ var im=document.createElement("img"); im.alt="Post photo"; im.src=src; mediaBox.appendChild(im); mediaBox.hidden=false; }
    else mediaBox.hidden=true;

    var text=cap?cap.textContent:"";
    if(text){
      capEl.hidden=false;
      if(typeof efLinkify==="function") capEl.innerHTML=efLinkify(text); else capEl.textContent=text;
    } else { capEl.hidden=true; capEl.textContent=""; }
    capEl.classList.add("clamped"); moreBtn.hidden=true; moreBtn.textContent="Read more";

    pv.classList.add("show"); document.documentElement.classList.add("ef-pp-open");
    scroll.scrollTop=0;
    // show "Read more" only when the caption is really longer than 3 lines
    requestAnimationFrame(function(){
      if(!capEl.hidden&&capEl.scrollHeight>capEl.clientHeight+1) moreBtn.hidden=false;
      else capEl.classList.remove("clamped");
    });
  }
  function close(){
    if(!pv) return;
    pv.classList.remove("show"); document.documentElement.classList.remove("ef-pp-open");
  }

  document.addEventListener("click",function(e){
    var t=e.target; if(!t||!t.closest) return;
    if(t.closest("button,a,input,textarea,select,label,[data-action]")) return;
    var hit=t.closest(".post-card .post-image, .post-card .post-caption"); if(!hit) return;
    var card=hit.closest(".post-card"); if(card) open(card);
  });
  document.addEventListener("keydown",function(e){
    if(e.key==="Escape"&&pv&&pv.classList.contains("show")){ e.stopImmediatePropagation(); close(); }
  },true);
})();
