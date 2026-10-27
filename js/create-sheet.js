/* EliteFounders create sheet (additive): the + button in the tab bar opens a rounded bottom sheet
   with every kind of post. Each option reuses the existing modal + login check (openPost, openLaunch, ...). */
(function(){
  "use strict";
  const $=id=>document.getElementById(id);
  const sheet=$("efCreateSheet"), back=$("efSheetBackdrop");
  if(!sheet||!back) return;
  let lastFocus=null;

  function open(){
    lastFocus=document.activeElement;
    sheet.style.transform=""; sheet.classList.add("show"); back.classList.add("show");
    sheet.setAttribute("aria-hidden","false");
    setTimeout(()=>sheet.querySelector(".ef-sheet-opt")?.focus({preventScroll:true}),60);
  }
  function close(){
    if(!sheet.classList.contains("show")) return;
    sheet.classList.remove("show"); back.classList.remove("show");
    sheet.style.transform=""; sheet.setAttribute("aria-hidden","true");
    if(lastFocus&&lastFocus.focus) try{lastFocus.focus({preventScroll:true})}catch(_){}
  }
  window.efCloseCreateSheet=close;

  document.addEventListener("click",e=>{
    const trigger=e.target.closest('[data-action="open-create-sheet"]');
    if(trigger){
      if(typeof currentUser==="undefined"||!currentUser){ toast("Please sign in to post"); openLogin(); return; }
      open(); return;
    }
    if(e.target.closest('[data-sheet="close"]')){ close(); return; }
    const opt=e.target.closest("#efCreateSheet .ef-sheet-opt");
    if(opt){
      /* main.js (registered earlier) has already opened the right modal for this option's data-action */
      const prefill=opt.dataset.prefill;
      if(prefill){
        const m=$("startupModal"), t=$("startupTitle");
        if(m&&t&&m.classList.contains("show")) t.value=prefill;
      }
      close();
    }
  });

  document.addEventListener("keydown",e=>{ if(e.key==="Escape") close(); });

  /* swipe down on the sheet to dismiss */
  let y0=null,dy=0;
  sheet.addEventListener("touchstart",e=>{y0=e.touches[0].clientY;dy=0;sheet.style.transition="none"},{passive:true});
  sheet.addEventListener("touchmove",e=>{
    if(y0===null) return;
    dy=Math.max(0,e.touches[0].clientY-y0);
    sheet.style.transform=`translate(-50%,${dy}px)`;
  },{passive:true});
  sheet.addEventListener("touchend",()=>{
    if(y0===null) return;
    sheet.style.transition=""; y0=null;
    if(dy>70) close(); else sheet.style.transform="";
  });
})();
