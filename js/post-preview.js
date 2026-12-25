/* =========================================================
   POST PREVIEW SCREEN
   Tap a post's photo or caption (feed, Explore or a profile) to open a
   full-screen preview. The caption is shortened to 3 lines with a
   "Read more" / "Show less" button.
   ========================================================= */
(function(){
  "use strict";
  var engage=null, actionsBox=null, commentsBox=null, curId=null;
  var pv=null, scroll=null, headBox=null, mediaBox=null, capEl=null, moreBtn=null;

  function build(){
    if(pv) return;
    pv=document.createElement("div");
    pv.id="efPostPreview"; pv.className="ef-post-preview";
    pv.setAttribute("role","dialog"); pv.setAttribute("aria-modal","true"); pv.setAttribute("aria-label","Post preview");
    pv.innerHTML=
      '<div class="ef-pp-bar"><button type="button" class="ef-pp-back" data-pp="close" aria-label="Close preview">&#8592; Back</button><span class="ef-pp-title">Post</span></div>'+
      '<div class="ef-pp-scroll"><div class="ef-pp-head"></div><div class="ef-pp-media"></div>'+
      '<div class="ef-pp-body"><div class="ef-pp-caption clamped"></div><button type="button" class="ef-pp-more" data-pp="more" hidden>Read more</button>'+
      '<div class="ef-pp-engage card" hidden><div class="engagement-row ef-pp-actions"></div><div class="comments-section" style="display:none"></div></div></div></div>';
    document.body.appendChild(pv);
    scroll=pv.querySelector(".ef-pp-scroll"); headBox=pv.querySelector(".ef-pp-head");
    mediaBox=pv.querySelector(".ef-pp-media"); capEl=pv.querySelector(".ef-pp-caption"); moreBtn=pv.querySelector(".ef-pp-more"); engage=pv.querySelector(".ef-pp-engage"); actionsBox=engage.querySelector(".ef-pp-actions"); commentsBox=engage.querySelector(".comments-section");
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
    var rich=card.querySelector(".post-image.ef-car,.post-image.ef-has-aud");
    if(rich){ var copy=rich.cloneNode(true); copy.querySelectorAll(".ef-aud").forEach(function(a){ a.setAttribute("aria-pressed","false"); }); mediaBox.appendChild(copy); mediaBox.hidden=false; }
    else if(src){ var im=document.createElement("img"); im.alt="Post photo"; im.src=src; mediaBox.appendChild(im); mediaBox.hidden=false; }
    else mediaBox.hidden=true;

    var text=cap?cap.textContent:"";
    if(text){
      capEl.hidden=false;
      if(typeof efLinkify==="function") capEl.innerHTML=efLinkify(text); else capEl.textContent=text;
    } else { capEl.hidden=true; capEl.textContent=""; }
    capEl.classList.add("clamped"); moreBtn.hidden=true; moreBtn.textContent="Read more";
    pv.classList.toggle("ef-no-cap",!text);   /* no caption: the action row sits right under the picture */

    /* Like / Comment / Share (reuses the same handlers as the feed cards) */
    curId=key;
    if(key&&typeof efIcon==="function"){
      var cardLike=card.querySelector(".like-btn");
      var likeHtml=cardLike?cardLike.innerHTML:(efIcon("heart",16)+" <span>0</span>");
      actionsBox.innerHTML=
        '<button type="button" class="text-link like-btn" data-action="toggle-like" data-post-type="post" data-post-id="'+key+'">'+likeHtml+'</button>'+
        '<button type="button" class="text-link" data-action="toggle-comments" data-post-type="post" data-post-id="'+key+'">'+efIcon("comment",16)+' Comments</button>'+
        '<button type="button" class="text-link" data-action="share-item" data-post-type="post" data-post-id="'+key+'">'+efIcon("share",16)+' Share</button>';
      commentsBox.style.display="none"; commentsBox.innerHTML="";
      engage.hidden=false;
    } else { engage.hidden=true; }
    pv.classList.add("show"); document.documentElement.classList.add("ef-pp-open");
    scroll.scrollTop=0;
    // show "Read more" only when the caption is really longer than 3 lines
    requestAnimationFrame(function(){
      if(!capEl.hidden&&capEl.scrollHeight>capEl.clientHeight+1) moreBtn.hidden=false;
      else capEl.classList.remove("clamped");
    });
  }
  function syncLike(){
    if(!curId||!actionsBox) return;
    var src=document.querySelector('[data-content-key="post:'+curId+'"] .like-btn');
    var mine=actionsBox.querySelector(".like-btn");
    if(src&&mine) mine.innerHTML=src.innerHTML;
  }
  document.addEventListener("click",function(e){
    var b=e.target&&e.target.closest&&e.target.closest("#efPostPreview .like-btn");
    if(b){ setTimeout(syncLike,500); setTimeout(syncLike,1600); }
  });
  function close(){
    if(!pv) return;
    pv.classList.remove("show"); document.documentElement.classList.remove("ef-pp-open");
  }

  window.efPostPreviewOpen=function(card){ open(card); };
  document.addEventListener("click",function(e){
    var t=e.target; if(!t||!t.closest) return;
    if(t.closest("summary,button,a,input,textarea,select,label,[data-action]")) return;
    if(t.closest("#efPostViewer")) return;   /* UPDATE 33: already inside the scrolling viewer - a tap on a photo must not rebuild the list */
    var hit=t.closest(".post-card .post-image, .post-card .post-caption"); if(!hit) return;
    var card=hit.closest(".post-card"); if(!card) return;
    /* UPDATE 28: open the scrolling post viewer; the old single-post preview stays as the fallback */
    var vp=typeof dbPosts!=="undefined"&&dbPosts.find(function(p){return "post:"+p.id===card.getAttribute("data-content-key");});
    if(vp&&window.efReels&&window.efReels.playable(vp.video_url)){window.efReels.open(vp.id);return;}
    if(window.efPostViewer&&window.efPostViewer.open(card)) return;
    open(card);
  });
  document.addEventListener("keydown",function(e){
    if(e.key==="Escape"&&pv&&pv.classList.contains("show")){ e.stopImmediatePropagation(); close(); }
  },true);
})();
