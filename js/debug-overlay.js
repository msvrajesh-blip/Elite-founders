/* debug-overlay.js (build v6-debug2) — shows what is really failing, on screen, for phone debugging.
   OFF by default. Turn on: open the site with ?debug=1   Turn off: ?debug=0 */
(function(){
  var BUILD="v6-debug2", on=false, q=location.search;
  try{
    if(/[?&]debug=0\b/.test(q)) localStorage.removeItem("ef_debug");
    else if(/[?&]debug=1\b/.test(q)) localStorage.setItem("ef_debug","1");
    on=/[?&]debug=1\b/.test(q)||(!/[?&]debug=0\b/.test(q)&&localStorage.getItem("ef_debug")==="1");
  }catch(e){ on=/[?&]debug=1\b/.test(q); }
  if(!on) return;

  var box=null, list=null;
  function ensure(){
    if(box||!document.body) return !!box;
    box=document.createElement("div");
    box.style.cssText="position:fixed;left:0;right:0;top:0;z-index:99999;max-height:50vh;overflow:auto;background:#10261a;color:#fff;font:12px/1.45 monospace;padding:8px 10px;white-space:pre-wrap;word-break:break-word;border-bottom:2px solid #2ecc71";
    var head=document.createElement("div");
    head.textContent="DEBUG ON · build "+BUILD;
    head.style.cssText="font-weight:bold;margin-bottom:6px";
    var bar=document.createElement("div"); bar.style.cssText="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:6px";
    function btn(t,fn){ var b=document.createElement("button"); b.textContent=t; b.style.cssText="padding:6px 9px;font:inherit"; b.onclick=fn; bar.appendChild(b); }
    btn("Reset cache & reload",resetAll);
    btn("Clear log",function(){ list.innerHTML=""; });
    list=document.createElement("div");
    box.appendChild(head); box.appendChild(bar); box.appendChild(list);
    document.body.appendChild(box);
    return true;
  }
  var pending=[];
  function show(msg,bad){
    if(!ensure()){ pending.push([msg,bad]); return; }
    var d=document.createElement("div");
    d.style.cssText="margin:0 0 5px;padding-top:4px;border-top:1px solid rgba(255,255,255,.2);color:"+(bad===false?"#9be7b0":"#ffb4b4");
    d.textContent=msg; list.appendChild(d);
    list.parentNode.scrollTop=list.parentNode.scrollHeight;
  }
  document.addEventListener("DOMContentLoaded",function(){ var p=pending; pending=[]; p.forEach(function(x){show(x[0],x[1]);}); info(); });

  function resetAll(){
    var jobs=[];
    try{ if(navigator.serviceWorker) jobs.push(navigator.serviceWorker.getRegistrations().then(function(rs){return Promise.all(rs.map(function(r){return r.unregister();}));})); }catch(e){}
    try{ if(window.caches) jobs.push(caches.keys().then(function(ks){return Promise.all(ks.map(function(k){return caches.delete(k);}));})); }catch(e){}
    Promise.all(jobs).catch(function(){}).then(function(){ location.reload(); });
  }

  function info(){
    var sw="no service worker support", cn="";
    var jobs=[];
    if(navigator.serviceWorker){
      jobs.push(navigator.serviceWorker.getRegistrations().then(function(rs){ sw="service workers: "+rs.length; }).catch(function(){}));
    }
    if(window.caches){
      jobs.push(caches.keys().then(function(ks){ cn="caches: "+(ks.join(", ")||"none"); }).catch(function(){}));
    }
    Promise.all(jobs).then(function(){
      var scripts=[].map.call(document.scripts,function(s){return s.getAttribute("src")||"";}).filter(function(s){return /^js\//.test(s);});
      show(sw+" | "+cn,false);
      show("scripts in page: "+scripts.join(", "),false);
      show("supabase library loaded: "+(window.supabase&&typeof window.supabase.createClient==="function"?"yes":"NO"),false);
    });
  }

  window.addEventListener("error",function(e){
    var t=e.target;
    if(t&&t!==window&&(t.tagName==="SCRIPT"||t.tagName==="LINK")){ show("FAILED TO LOAD: "+(t.src||t.href)); return; }
    show("ERROR: "+e.message+"  @ "+String(e.filename||"").split("/").slice(-2).join("/")+":"+e.lineno+":"+e.colno);
  },true);
  window.addEventListener("unhandledrejection",function(e){ var r=e.reason; show("PROMISE: "+((r&&r.message)||r)); });

  var ce=console.error;
  console.error=function(){
    try{ show("console.error: "+Array.prototype.map.call(arguments,function(a){ return a&&a.stack?String(a.stack).split("\n").slice(0,3).join(" | "):(a&&a.message?a.message:String(a)); }).join(" ")); }catch(_){}
    return ce.apply(console,arguments);
  };
  var cw=console.warn;
  console.warn=function(){
    try{ show("warn: "+Array.prototype.map.call(arguments,function(a){return a&&a.message?a.message:String(a);}).join(" "),true); }catch(_){}
    return cw.apply(console,arguments);
  };

  // Log every failed network request (Supabase 400/401/403/404/500 or no connection).
  if(window.fetch){
    var of=window.fetch;
    window.fetch=function(input,init){
      var url=""; try{ url=String(typeof input==="string"?input:(input&&input.url)||""); }catch(_){}
      var short=url.replace(/^https?:\/\/[^/]+/,"").slice(0,110);
      return of.apply(this,arguments).then(function(res){
        if(!res.ok){
          res.clone().text().then(function(b){ show("HTTP "+res.status+" "+short+"\n   "+String(b).slice(0,220)); }).catch(function(){ show("HTTP "+res.status+" "+short); });
        }
        return res;
      },function(err){
        show("NETWORK FAIL "+short+"  ("+((err&&err.message)||err)+")");
        throw err;
      });
    };
  }
  setTimeout(function(){ show("Debug is running. Now tap a button / reload; errors will appear here.",false); },300);
})();
