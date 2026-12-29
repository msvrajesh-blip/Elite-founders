(function(){
  var last=0;
  function db(){try{return efSupabase}catch(e){return null}}
  function esc(s){return String(s||"").replace(/[&<>"']/g,function(c){return"&#"+c.charCodeAt(0)+";"})}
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
      list=w.map(function(q){return {req:q,name:q.company,label:"Waiting for your approval",text:q.description,link:q.website,media_url:q.media_url,media_type:q.media_type}}).concat(list);
    }
    if(!list.length||document.getElementById("ef44Promo")) return;
    f.insertAdjacentHTML("afterend",'<section class="section" id="ef44Promo"><div class="section-title">Promoted companies</div><div style="display:flex;gap:10px;overflow-x:auto;scroll-snap-type:x mandatory">'+list.map(function(p,n){
      var m=!p.media_url?"":p.media_type==="video"?'<video src="'+h(p.media_url)+'" controls playsinline preload="metadata" style="width:100%;max-height:300px"></video>':'<img src="'+h(p.media_url)+'" alt="" loading="lazy" style="width:100%;max-height:300px;object-fit:contain">';
      return '<article class="ef44-card" style="flex:0 0 '+(list.length>1?'86%':'100%')+';scroll-snap-align:start"><small>'+h(p.label||"Promoted")+'</small><strong>'+h(p.name)+'</strong>'+m+'<p>'+h(p.text)+'</p>'+(/^https?:\/\//i.test(p.link||"")?'<a href="'+h(p.link)+'" target="_blank" rel="noopener">Visit</a>':'')+(p.req?'<div><button type="button" class="btn primary" data-pa="'+n+'">Approve</button> <button type="button" class="btn" data-pr="'+n+'">Reject</button></div>':'')+'</article>'}).join("")+'</div></section>');
    document.getElementById("ef44Promo").onclick=async function(e){
      var b=e.target.closest("[data-pa],[data-pr]"); if(!b) return; b.disabled=true;
      var ok=b.hasAttribute("data-pa"),p=list[b.getAttribute(ok?"data-pa":"data-pr")],r={};
      if(ok) r=await c.from("promos").insert({name:p.name,label:"Promoted",text:p.text||"",link:p.link,media_url:p.media_url,media_type:p.media_type});
      if(!r.error) r=await c.from("promo_requests").update({status:ok?"approved":"rejected"}).eq("id",p.req.id);
      if(r.error){b.disabled=false; window.toast&&toast("That did not work. Try again."); return}
      document.getElementById("ef44Promo").remove(); promos();
    };
  }
  function run(){ping().catch(function(){});promos().catch(function(){})}
  addEventListener("load",function(){setTimeout(run,1500);setTimeout(run,5000)});
  document.addEventListener("visibilitychange",run);
})();
