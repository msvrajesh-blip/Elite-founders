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
    var r=await c.from("promos").select("name,label,text").order("created_at",{ascending:false}).limit(3);
    if(!r.data||!r.data.length||document.getElementById("ef44Promo")) return;
    f.insertAdjacentHTML("afterend",'<section class="section" id="ef44Promo"><div class="section-title">Promoted companies</div>'+r.data.map(function(p){return '<article class="ef44-card"><small>'+esc(p.label||"Promoted")+'</small><strong>'+esc(p.name)+'</strong><p>'+esc(p.text)+'</p></article>'}).join("")+'</section>');
  }
  function run(){ping().catch(function(){});promos().catch(function(){})}
  addEventListener("load",function(){setTimeout(run,1500);setTimeout(run,5000)});
  document.addEventListener("visibilitychange",run);
})();
