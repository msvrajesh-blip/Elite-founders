(function(){
  var last=0;
  function db(){try{return efSupabase}catch(e){return null}}
  function esc(s){return String(s||"").replace(/[&<>"']/g,function(c){return"&#"+c.charCodeAt(0)+";"})}
  var css=document.createElement("style"),R="#ef44Promo .ef44-row>.ef44-card",C="#ef44Promo .ef44-card";
  css.textContent="#ef44Promo>.ef44-row{display:flex;flex-direction:row;align-items:stretch;gap:12px;overflow-x:auto!important;scroll-snap-type:x mandatory;scrollbar-width:none}"
   +R+"{flex:0 0 84%!important;width:auto;max-width:420px;min-width:0;display:flex;flex-direction:column;gap:6px;margin:0;scroll-snap-align:start}"
   +R+":only-child{flex-basis:100%!important}"
   +C+">.ef-pmc,"+C+">.ef-pm{order:-1;margin:-14px -14px 4px}"
   +C+" p{margin:0;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;overflow:hidden}"+C+" p.open{display:block}"
   +C+" .ef-pl{margin:2px 0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}"+C+" .ef-pby{margin-top:auto}"
   +"#ef44Promo .ef-pm{display:block}#ef44Promo .ef-pm img,#ef44Promo .ef-pm video{display:block;width:100%;height:auto;aspect-ratio:4/3;max-height:none;object-fit:contain;border-radius:15px 15px 0 0;background:rgba(127,127,127,.12)}"
   +".ef-pmc{min-width:0}.ef-pmc .ef-pm.many{display:flex!important;gap:0;margin:0;overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none}"
   +".ef-pmc .ef-pm.many>*{flex:0 0 100%;width:100%;min-width:0;scroll-snap-align:start;scroll-snap-stop:always}"
   +".ef-pmc .ef-pm.many img{height:auto;aspect-ratio:4/3}"
   +".ef-dots{display:flex;justify-content:center;gap:5px;padding:8px 0 2px}.ef-dots i{width:6px;height:6px;border-radius:3px;background:var(--muted);opacity:.4}.ef-dots i.on{width:16px;background:var(--accent);opacity:1}";
  document.head.appendChild(css);
  function carousel(root){
    root.querySelectorAll(".ef-pm.many").forEach(function(m){
      if(m.parentNode.classList.contains("ef-pmc")||m.children.length<2) return;
      var box=document.createElement("div"),dots=document.createElement("div");
      box.className="ef-pmc"; box.setAttribute("data-no-swipe",""); dots.className="ef-dots";
      dots.innerHTML=new Array(m.children.length+1).join("<i></i>"); dots.firstChild.className="on";
      m.parentNode.insertBefore(box,m); box.appendChild(m); box.appendChild(dots);
      m.addEventListener("scroll",function(){
        var n=Math.round(m.scrollLeft/(m.clientWidth||1));
        Array.prototype.forEach.call(dots.children,function(d,i){d.className=i===n?"on":""});
        Array.prototype.forEach.call(m.children,function(v,i){if(i!==n&&v.pause) v.pause()});
      },{passive:true});
    });
  }
  async function ping(){
    var c=db(); if(!c||document.hidden||Date.now()-last<6e5) return;
    var s=(await c.auth.getSession()).data.session; if(!s) return;
    last=Date.now();
    await c.from("ef_activity").upsert({user_id:s.user.id,last_seen:new Date().toISOString()});
  }
  async function promos(){
    var c=db(),f=document.getElementById("ef3FounderSpotlight");
    if(!c||!f||document.getElementById("ef44Promo")) return;
    var h=function(v){return String(v||"").replace(/[&<>"']/g,function(x){return "&#"+x.charCodeAt(0)+";"})};
    var list=(await c.from("promos").select("*").order("created_at",{ascending:false}).limit(10)).data||[];
    var s=(await c.auth.getSession()).data.session;
    if(s&&s.user.email==="msvrajesh2010@gmail.com"){
      var w=(await c.from("promo_requests").select("*").neq("status","approved").neq("status","rejected").limit(10)).data||[];
      list=w.map(function(q){return {req:q,name:q.company,label:"Waiting for your approval",text:q.description,link:q.website,media_url:q.media_url,media_type:q.media_type,media:q.media,user_id:q.user_id}}).concat(list);
    }
    await efPromoOwners(c,list);
    if(!list.length||document.getElementById("ef44Promo")) return;
    f.insertAdjacentHTML("afterend",'<section class="section" id="ef44Promo"><div class="section-title">Promoted companies</div><div class="ef44-row"'+(list.length>1?' data-no-swipe':'')+'>'+list.map(function(p,n){
      return '<article class="ef44-card"><small>'+h(p.label||"Promoted")+'</small><strong>'+h(p.name)+'</strong>'+efPromoBody(p)+(p.req?'<div><button type="button" class="btn primary" data-pa="'+n+'">Approve</button> <button type="button" class="btn" data-pr="'+n+'">Reject</button></div>':'')+'</article>'}).join("")+'</div></section>');
    var sec=document.getElementById("ef44Promo"); carousel(sec);
    sec.onclick=async function(e){
      var t=e.target.closest("p"); if(t){t.classList.toggle("open"); return}
      var b=e.target.closest("[data-pa],[data-pr]"); if(!b) return; b.disabled=true;
      var ok=b.hasAttribute("data-pa"),p=list[b.getAttribute(ok?"data-pa":"data-pr")],r={};
      if(ok) r=await c.from("promos").insert({name:p.name,label:"Promoted",text:p.text||"",link:p.link,media_url:p.media_url,media_type:p.media_type,media:p.media,user_id:p.user_id});
      if(!r.error) r=await c.from("promo_requests").update({status:ok?"approved":"rejected"}).eq("id",p.req.id);
      if(r.error){b.disabled=false; window.toast&&toast("That did not work. Try again."); return}
      document.getElementById("ef44Promo").remove(); promos();
    };
  }
  var grid=document.getElementById("promoGrid");
  if(grid){carousel(grid); new MutationObserver(function(){carousel(grid)}).observe(grid,{childList:true})}
  function run(){ping().catch(function(){});promos().catch(function(){})}
  addEventListener("load",function(){setTimeout(run,1500);setTimeout(run,5000)});
  document.addEventListener("visibilitychange",run);
})();
