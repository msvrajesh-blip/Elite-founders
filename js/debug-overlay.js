/* debug-overlay.js — shows JavaScript errors on screen so you can read them on a phone.
   OFF by default. Turn on by opening the site with ?debug=1 ; turn off with ?debug=0 */
(function(){
  var on=false, q=location.search;
  try{
    if(/[?&]debug=0\b/.test(q)) localStorage.removeItem("ef_debug");
    else if(/[?&]debug=1\b/.test(q)) localStorage.setItem("ef_debug","1");
    on=/[?&]debug=1\b/.test(q)||(!/[?&]debug=0\b/.test(q)&&localStorage.getItem("ef_debug")==="1");
  }catch(e){ on=/[?&]debug=1\b/.test(q); }
  if(!on) return;
  var box=null;
  function show(msg){
    if(!document.body){ document.addEventListener("DOMContentLoaded",function(){show(msg);}); return; }
    if(!box){
      box=document.createElement("div");
      box.style.cssText="position:fixed;left:0;right:0;top:0;z-index:99999;max-height:45vh;overflow:auto;background:#7a0b0b;color:#fff;font:12px/1.45 monospace;padding:8px 10px;white-space:pre-wrap;word-break:break-word";
      var b=document.createElement("button");
      b.textContent="Clear ✕"; b.style.cssText="float:right;margin:0 0 6px 8px;padding:4px 8px";
      b.onclick=function(){ box.remove(); box=null; };
      box.appendChild(b); document.body.appendChild(box);
    }
    var d=document.createElement("div"); d.style.cssText="margin:0 0 6px;padding-top:4px;border-top:1px solid rgba(255,255,255,.25)";
    d.textContent=msg; box.appendChild(d);
  }
  window.addEventListener("error",function(e){
    var t=e.target;
    if(t&&t!==window&&(t.tagName==="SCRIPT"||t.tagName==="LINK")){ show("FAILED TO LOAD: "+(t.src||t.href)); return; }
    show("ERROR: "+e.message+"  @ "+String(e.filename||"").split("/").slice(-2).join("/")+":"+e.lineno+":"+e.colno);
  },true);
  window.addEventListener("unhandledrejection",function(e){
    var r=e.reason; show("PROMISE: "+((r&&r.message)||r));
  });
  var ce=console.error;
  console.error=function(){
    try{ show("console.error: "+Array.prototype.map.call(arguments,function(a){ return a&&a.stack?String(a.stack).split("\n").slice(0,3).join(" | "):String(a); }).join(" ")); }catch(_){}
    return ce.apply(console,arguments);
  };
})();
