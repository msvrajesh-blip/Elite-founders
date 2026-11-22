/* EliteFounders Update 3 — install support, browser notifications, founder spotlight, and editorial fallbacks.
   No database schema changes. Editorial cards are explicitly not member posts. */
(function(){
  'use strict';
  const $ = id => document.getElementById(id);
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  let installPromptEvent = null;
  let realtimeChannel = null;
  let lastUserId = null;
  const notifiedIds = new Set();
  const SOURCES = [
    {name:'OpenAI News',url:'https://openai.com/news/',text:'Official announcements, product updates, and research from OpenAI.'},
    {name:'Google DeepMind',url:'https://deepmind.google/discover/blog/',text:'Research stories and technical updates from Google DeepMind.'},
    {name:'Anthropic News',url:'https://www.anthropic.com/news',text:'Research, product announcements, and responsible AI updates from Anthropic.'}
  ];
  function userId(){ try { return typeof currentUser !== 'undefined' && currentUser ? currentUser.id : null; } catch(_){ return null; } }
  function storageKey(id){ return 'ef_update3_notifications_' + id; }
  function isOptedIn(id){ try { return localStorage.getItem(storageKey(id)) === 'yes'; } catch(_){ return false; } }
  function setOptedIn(id, value){ try { if(value) localStorage.setItem(storageKey(id),'yes'); else localStorage.removeItem(storageKey(id)); } catch(_){} }
  function injectUI(){
    const home = $('home');
    if(home && !$('ef3FounderSpotlight')){
      const section = document.createElement('section');
      section.className = 'ef3-founder section'; section.id = 'ef3FounderSpotlight';
      section.innerHTML = '<div class="section-head"><div><div class="section-title">Founder of the day</div></div><button type="button" class="text-link" data-action="page-people">View all \u2192</button></div><div id="ef3FounderContent" class="ef3-founder-content"><div class="ef3-muted">Loading community profiles…</div></div>';
      const daily = $('ef2DailyTask');
      const signals = $('homeSignals')?.closest('.section');
      if(daily) daily.insertAdjacentElement('afterend', section); else if(signals) signals.insertAdjacentElement('beforebegin',section); else home.appendChild(section);
    }
  }
  function renderFounder(){
    const target=$('ef3FounderContent'); if(!target)return;
    let list=[]; try { list=(typeof dbPeople!=='undefined'&&Array.isArray(dbPeople)?dbPeople:[]).filter(p=>p&&p.id&&p.name); } catch(_){}
    if(!list.length){ target.innerHTML='<div class="ef3-muted">The founder spotlight will appear when member profiles are available. No fictional profiles are used.</div>'; return; }
    const today=new Date(); const dayNumber=Math.floor(Date.UTC(today.getFullYear(),today.getMonth(),today.getDate())/86400000);
    const eligible=list.filter(p=>p.id!==userId());
    const pool=eligible.length?eligible:list; const p=pool[((dayNumber%pool.length)+pool.length)%pool.length];
    if(target.dataset.profileId===String(p.id) && target.dataset.day===String(dayNumber)) return;
    target.dataset.profileId=String(p.id); target.dataset.day=String(dayNumber);
    const initials=String(p.name||'Founder').split(/\s+/).map(x=>x[0]||'').join('').slice(0,2).toUpperCase();
    const avatar=p.avatar_url?`<img src="${esc(p.avatar_url)}" alt="" loading="lazy">`:esc(initials);
    const crown=p.verified?'<span class="ef3f-crown" title="Verified member" aria-label="Verified member"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3 8l4.5 4L12 5l4.5 7L21 8l-1.8 10H4.8z"/><rect x="5" y="19.2" width="14" height="2" rx="1"/></svg></span>':'';
    const arrow='<svg class="ef3f-arr" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
    target.innerHTML=`<div class="ef3f-card"><div class="ef3f-ava"><span class="ef3f-ring"><span class="ef3-founder-avatar">${avatar}</span></span>${crown}</div><div class="ef3f-info"><h3>${esc(p.name||'Founder')}</h3><span class="ef3f-chip">${esc(p.offer||p.role||'Builder')}</span><p class="ef3f-bio" id="ef3FounderBio">${esc(p.looking_for||p.skills||'Open to building')}</p></div><button type="button" class="ef3f-view" data-ef3-profile="${esc(p.id)}">View profile ${arrow}</button></div>`;
    /* the short bio replaces the first line when the member has one (one small read of that member's own profile) */
    try{ const db=(typeof efSupabase!=='undefined')?efSupabase:null; if(db){ Promise.resolve(db.from('profiles').select('bio').eq('id',p.id).maybeSingle()).then(r=>{ const t=r&&r.data&&String(r.data.bio||'').trim(); const el=$('ef3FounderBio'); if(t&&el&&target.dataset.profileId===String(p.id)) el.textContent=t; }).catch(()=>{}); } }catch(_){}
  }
  function renderFallbacks(){
    const posts=$('homePosts');
    if(posts && posts.dataset.hasLoaded==='true' && !(typeof dbPosts!=='undefined'&&Array.isArray(dbPosts)&&dbPosts.length) && !posts.querySelector('.ef3-editorial-card')){
      posts.dataset.ef3EditorialFallback='true';
      posts.innerHTML=SOURCES.map(s=>`<article class="ef3-editorial-card"><span class="ef3-label">EDITOR'S READING LIST</span><h3>${esc(s.name)}</h3><p>${esc(s.text)}</p><a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">Read official updates ↗</a></article>`).join('');
    } else if(posts && typeof dbPosts!=='undefined'&&Array.isArray(dbPosts)&&dbPosts.length){ posts.dataset.ef3EditorialFallback='false'; }
    const launches=$('homeLaunches');
    if(launches && launches.dataset.hasLoaded==='true' && !(typeof dbLaunches!=='undefined'&&Array.isArray(dbLaunches)&&dbLaunches.length) && !launches.querySelector('.ef3-editorial-card')){
      launches.dataset.ef3EditorialFallback='true';
      launches.innerHTML='<article class="ef3-editorial-card"><span class="ef3-label">LAUNCH INSPIRATION</span><h3>Share your first build</h3><p>It can be a prototype, a useful tool, or a small experiment. Your first launch does not need to be perfect.</p><button type="button" class="ef3-btn primary" data-action="openLaunch">Launch your product</button></article><article class="ef3-editorial-card"><span class="ef3-label">BUILDER NOTE</span><h3>Show the progress, not just the finish</h3><p>Share what you tried, what you learned, and what kind of help would move the project forward.</p><button type="button" class="ef3-btn" data-action="openPost">Share an update</button></article>';
    } else if(launches && typeof dbLaunches!=='undefined'&&Array.isArray(dbLaunches)&&dbLaunches.length){ launches.dataset.ef3EditorialFallback='false'; }
  }
  function updateNotifyUI(){
    const btns=document.querySelectorAll('[data-ef3="notify"]'), notes=document.querySelectorAll('[data-ef3="notify-status"]');
    const set=(label,note,disabled)=>{ btns.forEach(b=>{b.textContent=label;b.disabled=!!disabled;}); notes.forEach(n=>{n.textContent=note;}); document.documentElement.setAttribute('data-ef-notify',disabled&&label!=='Enabled'?'off':(label==='Enabled'?'on':'ask')); };
    if(typeof window.efPushNotifyUI==='function' && window.efPushNotifyUI(btns,notes,set)) return;
    if(!('Notification' in window)){ set('Not available','This browser does not support notifications. In-app notifications still work.',true); return; }
    if(Notification.permission==='denied'){ set('Blocked','Notifications are blocked in your browser settings. The in-app bell still works.',true); return; }
    const id=userId();
    if(Notification.permission==='granted'&&id&&isOptedIn(id)){ set('Enabled','Alerts can appear while EliteFounders is open.',true); return; }
    set('Enable','Optional. Your browser will ask for permission.',false);
  }
  function updateInstallUI(){
    const standalone=(window.matchMedia&&window.matchMedia('(display-mode: standalone)').matches)||navigator.standalone;
    document.querySelectorAll('[data-ef3="install"]').forEach(b=>{ b.textContent=standalone?'Installed':'Install'; b.disabled=!!standalone; });
    document.querySelectorAll('[data-ef3="install-status"]').forEach(n=>{ n.textContent=standalone?'You are using the installed app.':(installPromptEvent?'Add EliteFounders to your home screen.':'Use your browser menu: Install app or Add to Home screen.'); });
  }
  async function installApp(){
    if(installPromptEvent){
      try{installPromptEvent.prompt();const result=await installPromptEvent.userChoice; if(result?.outcome==='accepted'&&typeof toast==='function')toast('EliteFounders installation started.');installPromptEvent=null;updateInstallUI();}
      catch(_){ if(typeof toast==='function')toast('Use your browser menu and choose Add to Home screen.'); }
    }else if(window.matchMedia&&window.matchMedia('(display-mode: standalone)').matches){if(typeof toast==='function')toast('EliteFounders is already installed.');}
    else if(typeof toast==='function')toast('In your browser menu, choose Install app or Add to Home screen.');
  }
  async function enableNotifications(){
    const id=userId();
    if(!id){if(typeof openLogin==='function')openLogin();else if(typeof toast==='function')toast('Sign in to enable community alerts.');return;}
    if(!('Notification' in window)){updateNotifyUI();return;}
    try{
      const permission=await Notification.requestPermission();
      if(permission==='granted'){setOptedIn(id,true);startRealtimeAlerts(id);if(typeof toast==='function')toast('Community alerts enabled while the app is open.');}
      else if(typeof toast==='function')toast('Notifications were not enabled. You can still use the in-app bell.');
    }catch(_){if(typeof toast==='function')toast('Could not enable browser notifications.');}
    updateNotifyUI();
  }
  function showBrowserAlert(row){
    if(window.efPushActive)return;   /* push notifications already cover this, even when the app is closed */
    if(!row||!row.id||notifiedIds.has(String(row.id)))return;
    notifiedIds.add(String(row.id)); if(notifiedIds.size>100)notifiedIds.clear();
    if(!('Notification' in window)||Notification.permission!=='granted'||!isOptedIn(userId())||document.visibilityState==='visible')return;
    const type=String(row.type||'community').toLowerCase();
    const title=type==='message'?'New message on EliteFounders':'Community update on EliteFounders';
    const body=row.preview|| (type==='message'?'You have a new message.':'Someone interacted with your profile or post.');
    try{ const n=new Notification(title,{body:String(body).slice(0,140),icon:'/logo.png?v=39',tag:'ef-'+row.id}); n.onclick=()=>{window.focus();if(typeof openNotifications==='function')openNotifications();n.close();}; }catch(_){ }
  }
  function startRealtimeAlerts(id){
    if(!id||!isOptedIn(id)||!('Notification' in window)||Notification.permission!=='granted')return;
    const db=(typeof efSupabase!=='undefined')?efSupabase:null;if(!db||typeof db.channel!=='function')return;
    if(realtimeChannel){try{db.removeChannel(realtimeChannel);}catch(_){}realtimeChannel=null;}
    try{realtimeChannel=db.channel('ef3-alerts-'+id).on('postgres_changes',{event:'INSERT',schema:'public',table:'notifications',filter:'recipient_id=eq.'+id},payload=>{const row=payload?.new;if(row&&row.actor_id!==id)showBrowserAlert(row);}).subscribe();}catch(e){console.warn('Update 3 alerts unavailable:',e?.message||e);}
  }
  function syncUser(){
    const id=userId(); if(id===lastUserId){updateNotifyUI();return;}
    lastUserId=id;
    if(realtimeChannel&&typeof efSupabase!=='undefined'&&efSupabase){try{efSupabase.removeChannel(realtimeChannel);}catch(_){}realtimeChannel=null;}
    if(id&&isOptedIn(id)&&('Notification' in window)&&Notification.permission==='granted')startRealtimeAlerts(id);
    updateNotifyUI();
  }
  function bind(){
    document.addEventListener('click',async e=>{
      if(e.target.closest('[data-ef3="install"]')){installApp();return;}
      if(e.target.closest('[data-ef3="notify"]')){enableNotifications();return;}
      const profile=e.target.closest('[data-ef3-profile]');
      if(profile&&typeof viewProfile==='function'){await viewProfile(profile.getAttribute('data-ef3-profile'));return;}
      const message=e.target.closest('[data-ef3-message]');
      if(message&&typeof openChat==='function'){if(!userId()&&typeof openLogin==='function')openLogin();else await openChat(message.getAttribute('data-ef3-message'));}
    });
    window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPromptEvent=e;updateInstallUI();});
    window.addEventListener('appinstalled',()=>{installPromptEvent=null;updateInstallUI();if(typeof toast==='function')toast('EliteFounders was installed.');});
  }
  function init(){
    injectUI();bind();renderFounder();renderFallbacks();syncUser();updateInstallUI();
    window.efInstallApp=installApp;window.efEnableNotifications=enableNotifications;window.efRenderFallbacks=renderFallbacks;window.efRenderFounder=renderFounder;window.efRefreshAlertUI=function(){updateNotifyUI();updateInstallUI();};
    const people=$('peopleGrid');if(people&&window.MutationObserver)new MutationObserver(()=>renderFounder()).observe(people,{childList:true,subtree:true});
    const launches=$('launchGrid');if(launches&&window.MutationObserver)new MutationObserver(()=>renderFallbacks()).observe(launches,{childList:true});
    const homePosts=$('homePosts');if(homePosts&&window.MutationObserver)new MutationObserver(()=>renderFallbacks()).observe(homePosts,{childList:true});
    const homeLaunches=$('homeLaunches');if(homeLaunches&&window.MutationObserver)new MutationObserver(()=>renderFallbacks()).observe(homeLaunches,{childList:true});
    window.setInterval(()=>{syncUser();},5000);
    if('serviceWorker' in navigator && location.protocol.startsWith('http'))navigator.serviceWorker.register('./sw.js').catch(e=>console.warn('Update 3 service worker registration skipped:',e?.message||e));
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
