/* EliteFounders Update 2 — first-time onboarding + daily engagement.
   Uses existing profiles columns only when those fields are blank. All UI is scoped to ef2-*.
*/
(function(){
  "use strict";
  const KEY_PREFIX = "ef_update2_";
  let lastUserId = null;
  let currentAnswers = { building: "", people: "" };
  let pendingDailyCompletion = false;

  const $ = (id) => document.getElementById(id);
  const safeText = (value) => String(value == null ? "" : value).replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[ch]));
  const localDateKey = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}-${String(date.getDate()).padStart(2,"0")}`;
  const storageKey = (userId, suffix) => `${KEY_PREFIX}${suffix}_${userId}`;
  function getUserId(){ try { return typeof currentUser !== "undefined" && currentUser ? currentUser.id : null; } catch (_) { return null; } }
  function getJSON(key, fallback){ try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch (_) { return fallback; } }
  function setJSON(key, value){ try { localStorage.setItem(key, JSON.stringify(value)); } catch (_) {} }
  function getProgress(userId){ return getJSON(storageKey(userId,"daily"), {lastDate:"", streak:0, completedDate:""}); }

  function injectUI(){
    if (!$('ef2DailyTask')) {
      const home = $('home');
      const hero = home?.querySelector('.hero');
      if (home && hero) {
        const daily = document.createElement('section');
        daily.className = 'ef2-daily'; daily.id = 'ef2DailyTask';
        daily.innerHTML = `<div class="ef2d-top"><span class="ef2d-ico" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="5" width="17" height="15.5" rx="3.5"/><path d="M8 3v4M16 3v4M3.5 10h17"/><circle cx="16" cy="15.3" r="1.7" fill="currentColor" stroke="none"/></svg></span><span class="ef2-eyebrow">Daily builder task</span><span class="ef2d-pill" id="ef2DonePill" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="currentColor"/><path d="m7.5 12.3 3 3 6-6.3" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>Completed</span></div><div class="ef2d-mid"><div class="ef2d-text"><h2 id="ef2TaskTitle">Meet one <em>builder</em> today</h2><p id="ef2TaskDescription">Visit a builder&#39;s profile and discover what they&#39;re working on. Small connections make strong communities.</p></div><div class="ef2-streak"><strong id="ef2StreakCount">0</strong><span>Day streak</span></div></div><div class="ef2d-foot"><button type="button" class="ef2d-status" id="ef2TaskAction">Meet a builder <svg class="ef2d-arr" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></button><button type="button" class="ef2d-link" id="ef2EditAnswers" style="display:none">Update goals <svg class="ef2d-arr" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></button></div>`;
        hero.insertAdjacentElement('afterend', daily);
      }
      const rec = document.createElement('section');
      rec.className = 'ef2-recommend'; rec.id = 'ef2Recommended';
      rec.innerHTML = `<div class="ef2-recommend-head"><div><h3>Builders you could meet</h3><p>Real EliteFounders members to help you make your first connection.</p></div><button type="button" class="ef2-btn" id="ef2SeePeople">See all</button></div><div class="ef2-recommend-grid" id="ef2RecommendedGrid"><div class="ef2-empty">Sign in to discover members from the community.</div></div>`;
      const homePeople = $('homePeople')?.closest('.section');
      if (homePeople) homePeople.insertAdjacentElement('beforebegin', rec);
      else if (home) home.appendChild(rec);
    }
    if (!$('ef2OnboardingBackdrop')) {
      const backdrop = document.createElement('div');
      backdrop.className = 'ef2-modal-backdrop'; backdrop.id = 'ef2OnboardingBackdrop'; backdrop.setAttribute('role','dialog'); backdrop.setAttribute('aria-modal','true'); backdrop.setAttribute('aria-labelledby','ef2OnboardingTitle');
      backdrop.innerHTML = `<div class="ef2-modal"><div class="ef2-modal-head"><div><h2 id="ef2OnboardingTitle">Let's make your first connection</h2><p>Tell the community a little about your goals. You can skip this and update it later.</p></div><button type="button" class="ef2-close" id="ef2OnboardingClose" aria-label="Close">×</button></div><form id="ef2OnboardingForm"><div class="ef2-field"><label for="ef2BuildingInput">What are you building?</label><textarea id="ef2BuildingInput" maxlength="500" placeholder="A project, startup idea, app, or skill you're exploring…"></textarea></div><div class="ef2-field"><label for="ef2PeopleInput">Who do you want to meet?</label><textarea id="ef2PeopleInput" maxlength="300" placeholder="Developers, designers, co-founders, mentors, early users…"></textarea></div><div class="ef2-modal-foot"><small>Your answers are saved on this device. Blank profile fields may also be filled in.</small><div style="display:flex;gap:8px"><button type="button" class="ef2-btn" id="ef2SkipOnboarding">Skip for now</button><button type="submit" class="ef2-btn primary">Save goals</button></div></div></form></div>`;
      document.body.appendChild(backdrop);
    }
  }

  function closeOnboarding(markSkipped){
    const userId = getUserId();
    if (userId && markSkipped) setJSON(storageKey(userId,'onboarding'), {done:true, skipped:true, at:Date.now()});
    $('ef2OnboardingBackdrop')?.classList.remove('show');
  }
  async function showOnboarding(userId){
    const saved = getJSON(storageKey(userId,'answers'), {building:'',people:''});
    currentAnswers = saved;
    $('ef2BuildingInput').value = saved.building || '';
    $('ef2PeopleInput').value = saved.people || '';
    $('ef2OnboardingBackdrop')?.classList.add('show');
  }

  async function saveGoalsToExistingProfile(userId, building, people){
    // Do not add schema or overwrite existing profile information.
    const db = (typeof efSupabase !== 'undefined') ? efSupabase : null;
    if (!db || (!building.trim() && !people.trim())) return;
    try {
      const {data, error} = await db.from('profiles').select('bio,looking_for').eq('id', userId).maybeSingle();
      if (error || !data) return;
      const update = {};
      if (building.trim() && !String(data.bio || '').trim()) update.bio = building.trim();
      if (people.trim() && !String(data.looking_for || '').trim()) update.looking_for = people.trim();
      if (Object.keys(update).length) {
        update.updated_at = new Date().toISOString();
        const result = await db.from('profiles').update(update).eq('id', userId);
        if (result.error) console.warn('Update 2: profile goal sync skipped:', result.error.message);
      }
    } catch (error) { console.warn('Update 2: profile goal sync skipped.', error); }
  }

  async function saveOnboarding(event){
    event.preventDefault();
    const userId = getUserId(); if (!userId) { closeOnboarding(true); return; }
    const building = $('ef2BuildingInput').value.trim();
    const people = $('ef2PeopleInput').value.trim();
    currentAnswers = {building, people};
    setJSON(storageKey(userId,'answers'), currentAnswers);
    setJSON(storageKey(userId,'onboarding'), {done:true, skipped:false, at:Date.now()});
    const submit = $('ef2OnboardingForm')?.querySelector('[type="submit"]');
    if (submit) { submit.disabled = true; submit.textContent = 'Saving…'; }
    await saveGoalsToExistingProfile(userId, building, people);
    if (submit) { submit.disabled = false; submit.textContent = 'Save goals'; }
    $('ef2OnboardingBackdrop')?.classList.remove('show');
    updateRecommendations(userId);
    if (typeof toast === 'function') toast('Your goals are saved. Start by meeting a builder.');
  }

  /* paints the daily task card: not done / done (same elements and ids as before) */
  function paintDaily(done){
    const title = $('ef2TaskTitle'), desc = $('ef2TaskDescription'), btn = $('ef2TaskAction'), pill = $('ef2DonePill'), card = $('ef2DailyTask');
    const setTitle = (t, accent) => { if (!title) return; title.innerHTML = t.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(accent, '<em>' + accent + '</em>'); };
    if (card) card.classList.toggle('is-done', !!done);
    if (pill) pill.hidden = !done;
    if (done) {
      setTitle('Daily task complete', 'complete');
      if (desc) desc.textContent = 'You connected with a builder today.';
      if (btn) { btn.innerHTML = '<svg class="ef2d-ok" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="currentColor"/><path d="m7.5 12.3 3 3 6-6.3" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>Completed today'; btn.disabled = true; }
    } else {
      setTitle('Meet one builder today', 'builder');
      if (desc) desc.textContent = 'Visit a builder’s profile and discover what they’re working on. Small connections make strong communities.';
      if (btn) { btn.innerHTML = 'Meet a builder <svg class="ef2d-arr" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>'; btn.disabled = false; }
    }
  }
  function updateDailyUI(userId){
    const progress = getProgress(userId);
    $('ef2StreakCount').textContent = String(progress.streak || 0);
    paintDaily(progress.completedDate === localDateKey());
    const edit = $('ef2EditAnswers'); if (edit) edit.style.display = 'inline-flex';
  }

  function markDailyComplete(userId){
    if (!userId) return;
    const today = localDateKey();
    const progress = getProgress(userId);
    if (progress.completedDate === today) return;
    const yesterday = new Date(); yesterday.setDate(yesterday.getDate()-1);
    const yesterdayKey = localDateKey(yesterday);
    const nextStreak = progress.completedDate === yesterdayKey ? (Number(progress.streak)||0)+1 : 1;
    setJSON(storageKey(userId,'daily'), {lastDate:today, streak:nextStreak, completedDate:today});
    updateDailyUI(userId);
    if (typeof toast === 'function') toast(`Daily task complete — ${nextStreak} day${nextStreak===1?'':'s'} in a row!`);
  }

  function updateRecommendations(userId){
    const grid = $('ef2RecommendedGrid'); if (!grid) return;
    if (!userId) { grid.innerHTML = '<div class="ef2-empty">Sign in to discover members from the community.</div>'; return; }
    let people = [];
    try { people = Array.isArray(dbPeople) ? dbPeople.filter(p => p && p.id && p.id !== userId) : []; } catch (_) {}
    const answers = getJSON(storageKey(userId,'answers'), {building:'',people:''});
    const target = `${answers.building||''} ${answers.people||''}`.toLowerCase().split(/[^a-z0-9]+/).filter(w=>w.length>2);
    people = people.map((p, index) => {
      const text = `${p.name||''} ${p.offer||''} ${p.looking_for||''}`.toLowerCase();
      const score = target.reduce((sum, word) => sum + (text.includes(word) ? 2 : 0), 0);
      return {p, score, index};
    }).sort((a,b)=>b.score-a.score || a.index-b.index).slice(0,5).map(x=>x.p);
    if (!people.length) { grid.innerHTML = '<div class="ef2-empty">No other member profiles are available yet. Check back as more builders join, or open People to see the community.</div>'; return; }
    grid.innerHTML = people.map(p => {
      const name = p.name || 'Founder';
      const initials = name.split(/\s+/).map(part=>part[0]||'').join('').slice(0,2).toUpperCase();
      const avatar = p.avatar_url ? `<img src="${safeText(p.avatar_url)}" alt="" loading="lazy">` : safeText(initials);
      return `<article class="ef2-person"><div class="avatar">${avatar}</div><h4>${safeText(name)}</h4><p>${safeText(p.offer || p.role || 'Builder')} · ${safeText(p.looking_for || p.skills || 'Open to building')}</p><div class="ef2-person-actions"><button type="button" class="ef2-btn" data-ef2-view="${safeText(p.id)}">View profile</button><button type="button" class="ef2-btn primary" data-ef2-message="${safeText(p.id)}">Message</button></div></article>`;
    }).join('');
  }

  function refreshForUser(userId){
    if (!userId) {
      lastUserId = null;
      updateRecommendations(null);
      $('ef2OnboardingBackdrop')?.classList.remove('show');
      if ($('ef2StreakCount')) $('ef2StreakCount').textContent = '0';
      paintDaily(false);
      return;
    }
    if (lastUserId === userId) { updateRecommendations(userId); return; }
    lastUserId = userId;
    updateDailyUI(userId);
    updateRecommendations(userId);
    const onboarding = getJSON(storageKey(userId,'onboarding'), null);
    if (!onboarding?.done) setTimeout(() => { if (getUserId() === userId && !getJSON(storageKey(userId,'onboarding'), null)?.done) showOnboarding(userId); }, 900);
  }

  function bindEvents(){
    $('ef2OnboardingForm')?.addEventListener('submit', saveOnboarding);
    $('ef2OnboardingClose')?.addEventListener('click',()=>closeOnboarding(true));
    $('ef2SkipOnboarding')?.addEventListener('click',()=>closeOnboarding(true));
    $('ef2OnboardingBackdrop')?.addEventListener('click',e=>{if(e.target===$('ef2OnboardingBackdrop')) closeOnboarding(true);});
    $('ef2EditAnswers')?.addEventListener('click',()=>{const id=getUserId();if(id)showOnboarding(id);});
    $('ef2TaskAction')?.addEventListener('click',()=>{if(!getUserId()){if(typeof openLogin==='function')openLogin();return;}if(typeof showPage==='function')showPage('people');});
    $('ef2SeePeople')?.addEventListener('click',()=>{if(typeof showPage==='function')showPage('people');});
    document.addEventListener('click', async e=>{
      const view = e.target.closest('[data-ef2-view]');
      if (view) {
        const id=view.getAttribute('data-ef2-view');
        if (!getUserId()) { if(typeof openLogin==='function')openLogin(); return; }
        if (typeof viewProfile==='function') { pendingDailyCompletion=true; await viewProfile(id); }
        return;
      }
      const message = e.target.closest('[data-ef2-message]');
      if (message) {
        const id=message.getAttribute('data-ef2-message');
        if (!getUserId()) { if(typeof openLogin==='function')openLogin(); return; }
        if (typeof openChat==='function') await openChat(id);
      }
    });
    // Existing person-card clicks use the established profile viewer; count only after it actually renders.
    if (typeof window.viewProfile === 'function' && !window.viewProfile.__ef2Wrapped) {
      const original = window.viewProfile;
      const wrapped = async function(id){
        const before = $('profileBox')?.dataset.profileId || '';
        const result = await original.apply(this, arguments);
        const after = $('profileBox')?.dataset.profileId || '';
        if (id && String(id)!==String(getUserId()) && after && String(after)===String(id)) markDailyComplete(getUserId());
        return result;
      };
      wrapped.__ef2Wrapped=true;
      window.viewProfile=wrapped;
    }
  }

  function init(){
    injectUI(); bindEvents();
    const userId = getUserId(); if (userId) refreshForUser(userId);
    // Auth is initialized by the existing auth.js. Poll only for a changed session identity.
    window.setInterval(()=>{
      const id=getUserId();
      if (id !== lastUserId) refreshForUser(id);
    }, 1800);
    // Refresh member suggestions when the existing people cache finishes loading.
    const peopleGrid=$('peopleGrid');
    if (peopleGrid && window.MutationObserver) new MutationObserver(()=>{const id=getUserId();if(id)updateRecommendations(id);}).observe(peopleGrid,{childList:true,subtree:true});
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',init,{once:true}); else init();
})();
