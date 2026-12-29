(function(){
var db=function(){return window.efSupabase||efSupabase},$=function(s){return document.querySelector(s)};
async function uid(){var r=await db().auth.getSession();return r.data.session&&r.data.session.user.id}
function el(tag,cls,text){var e=document.createElement(tag);e.className=cls||'';if(text)e.textContent=text;return e}
function btn(text,fn,cls){var b=el('button',cls||'fl-btn',text);b.type='button';b.onclick=fn;return b}
function say(t){window.toast?toast(t):alert(t)}
function overlay(){var o=el('div','fl-over');o.appendChild(btn('Close',function(){o.remove()},'fl-btn fl-x'));document.body.appendChild(o);return o}
var busy;
async function tray(){
 var box=$('#inboxModal.show .modal-box');if(!box||busy)return;busy=1;
 try{var me=await uid();if(!me)return;
 var t=box.querySelector('.fl-tray');if(!t){t=el('div','fl-tray');box.querySelector('.modal-head').after(t)}
 var r=await db().from('flashes').select('*').gt('created_at',new Date(Date.now()-864e5).toISOString()).order('created_at');if(r.error)return;
 var by={};r.data.forEach(function(f){(by[f.user_id]=by[f.user_id]||[]).push(f)});
 var ids=Object.keys(by),p=ids.length?(await db().from('profiles').select('id,name').in('id',ids)).data||[]:[];
 t.textContent='';t.appendChild(btn('+ Add Flash',add,'fl-card'));
var people=ids.map(function(id){return {list:by[id],name:(p.find(function(x){return x.id===id})||{}).name||'Founder'}});
 ids.forEach(function(id,i){var n=(p.find(function(x){return x.id===id})||{}).name||'Founder',c=btn(id===me?'Your Flash':n,function(){view(by[id],me,n,0,people,i)},'fl-card');t.appendChild(c);
  db().storage.from('flash').createSignedUrl(by[id][0].image_path,3600).then(function(s){if(s.data)c.style.backgroundImage='url("'+s.data.signedUrl+'")'})});
 var old=(await db().storage.from('flash').list(me)).data||[],gone=old.filter(function(f){return Date.now()-new Date(f.created_at)>864e5}).map(function(f){return me+'/'+f.name});
 if(gone.length)db().storage.from('flash').remove(gone);
 }finally{busy=0}
}
function add(){
 var i=el('input');i.type='file';i.accept='image/*';
 i.onchange=async function(){
  var bm=await createImageBitmap(i.files[0]),k=Math.min(1,1280/Math.max(bm.width,bm.height)),c=el('canvas');c.width=bm.width*k;c.height=bm.height*k;c.getContext('2d').drawImage(bm,0,0,c.width,c.height);
  c.toBlob(function(blob){
   var o=overlay();o.classList.add('fl-up');var im=el('img','fl-img'),cap=el('input','fl-in'),a=el('select','fl-in');im.src=URL.createObjectURL(blob);cap.placeholder='Caption';cap.maxLength=200;
   [['everyone','Everyone'],['followers','My followers'],['following','People I follow']].forEach(function(v){a.add(new Option(v[1],v[0]))});
   var share=btn('Share Flash',async function(){share.disabled=true;var path=await uid()+'/'+crypto.randomUUID()+'.jpg';
    var up=await db().storage.from('flash').upload(path,blob,{contentType:'image/jpeg'});
    var res=up.error?up:await db().from('flashes').insert({image_path:path,caption:cap.value.trim(),audience:a.value});
    if(res.error){share.disabled=false;return say('Flash was not shared. Try again.')}o.remove();say('Flash shared');tray()});
   o.append(im,cap,a,share)},'image/jpeg',.82)};
 i.click();
}
window.efAddFlash=add;
window.efOpenFlash=async function(id){
 var me=await uid(),since=new Date(Date.now()-864e5).toISOString();
 var one=(await db().from('flashes').select('user_id').eq('id',id).gt('created_at',since).maybeSingle()).data;
 if(!one)return say('This Flash has expired or was deleted.');
 var list=(await db().from('flashes').select('*').eq('user_id',one.user_id).gt('created_at',since).order('created_at')).data||[];
 var p=(await db().from('profiles').select('name').eq('id',one.user_id).maybeSingle()).data;
 view(list,me,(p&&p.name)||'Founder',Math.max(0,list.findIndex(function(f){return String(f.id)===String(id)})));
};
function ago(t){var m=Math.max(1,Math.round((Date.now()-new Date(t))/6e4));return m<60?m+'m':Math.round(m/60)+'h'}
function view(list,me,name,start,people,who){
 var o=el('div','fl-over fl-view'),n=start||0;document.body.appendChild(o);
 async function show(){
  var f=list[n],mine=f.user_id===me;o.textContent='';
  var bars=el('div','fl-bars');list.forEach(function(x,i){bars.appendChild(el('i',i<=n?'on':''))});
  var head=el('div','fl-head');head.append(el('b','',name),el('span','',ago(f.created_at)),btn('×',function(){o.remove()},'fl-ico fl-x'));
  var stage=el('div','fl-stage'),im=el('img'),rows=el('div','fl-list'),bar=el('div','fl-bar');stage.appendChild(im);if(f.caption)stage.appendChild(el('p','fl-cap',f.caption));
  o.append(bars,head,stage,rows,bar);
  stage.onclick=function(e){var r=stage.getBoundingClientRect(),fw=e.clientX-r.left>r.width/2,next=fw?n+1:n-1;
   if(next>=0&&next<list.length){n=next;return show()}
   var w=people?who+(fw?1:-1):-1,q=people&&people[w];
   if(q){o.remove();view(q.list,me,q.name,fw?0:q.list.length-1,people,w)}else if(fw)o.remove()};
  db().storage.from('flash').createSignedUrl(f.image_path,3600).then(function(s){if(s.data)im.src=s.data.signedUrl});
  if(!mine)db().from('flash_views').insert({flash_id:f.id}).then(function(){});
  var q=await Promise.all(['flash_likes','flash_comments','flash_views'].map(function(t){return db().from(t).select('*').eq('flash_id',f.id)}));
  var likes=q[0].data||[],coms=(q[1].data||[]).sort(function(a,b){return a.created_at<b.created_at?-1:1}),views=q[2].data||[];
  var ids=likes.concat(coms,views).map(function(x){return x.user_id}),p=ids.length?(await db().from('profiles').select('id,name').in('id',ids)).data||[]:[];
  if(!bar.isConnected)return;
  function line(id,text){var r=el('p');r.append(el('b','',(id===me?'You':(p.find(function(x){return x.id===id})||{}).name||'Founder')+'  '),text);return r}
  function heart(id){return likes.some(function(l){return l.user_id===id})}
  if(mine){
   rows.hidden=true;
   views.forEach(function(v){rows.appendChild(line(v.user_id,heart(v.user_id)?'♥ liked':'viewed'))});
   coms.forEach(function(c){rows.appendChild(line(c.user_id,c.text))});
   bar.append(btn('👁 '+views.length+'    ♥ '+likes.length+'    💬 '+coms.length,function(){rows.hidden=!rows.hidden},'fl-ico fl-grow'),
    btn('Delete',async function(){if(!confirm('Delete this Flash?'))return;await db().from('flashes').delete().eq('id',f.id);await db().storage.from('flash').remove([f.image_path]);o.remove();tray()},'fl-ico'));
   return}
  coms.forEach(function(c){rows.appendChild(line(c.user_id,c.text))});
  var liked=heart(me),inp=el('input','fl-grow');inp.placeholder='Add a comment';inp.maxLength=300;
  var lb=btn(liked?'♥':'♡',async function(){var t=db().from('flash_likes');var r=await(liked?t.delete().eq('flash_id',f.id).eq('user_id',me):t.insert({flash_id:f.id}));if(r.error)return;liked=!liked;lb.textContent=liked?'♥':'♡';lb.classList.toggle('on',liked)},'fl-ico fl-heart'+(liked?' on':''));
  bar.append(inp,btn('Send',async function(){var t=inp.value.trim();if(!t)return;inp.value='';var r=await db().from('flash_comments').insert({flash_id:f.id,text:t});if(r.error){inp.value=t;return say('Comment was not sent.')}rows.appendChild(line(me,t))},'fl-ico'),lb);
 }
 show();
}
async function blockBtn(){
 var other=($('#chatOtherId')||{}).value,m=$('#chatModal.show');if(!m||!other)return;if(!$('.ef37-cmenu'))return setTimeout(blockBtn,500);
 var seen=$('#seenToggle');if(seen&&!seen.closest('.ef37-cmenu'))$('.ef37-cmenu').appendChild(seen.closest('label'));
 var b=m.querySelector('.fl-block');if(!b){b=btn('Block',null,'fl-btn fl-block');$('.ef37-cmenu').appendChild(b)}
 if(b.dataset.id===other)return;b.dataset.id=other;
 var on=((await db().from('blocks').select('blocked_id').eq('blocked_id',other)).data||[]).length>0;
 function paint(){b.textContent=on?'Unblock':'Block'}paint();
 b.onclick=async function(){if(!on&&!confirm('Block this person? Neither of you can message the other.'))return;
  var q=db().from('blocks'),r=await(on?q.delete().eq('blocked_id',other):q.insert({blocked_id:other}));if(r.error)return say('That did not work. Try again.');on=!on;paint()};
}
new MutationObserver(function(ms){ms.forEach(function(m){var t=m.target;if(t.id==='inboxModal'&&t.classList.contains('show'))tray();if(t.id==='chatModal')blockBtn()})}).observe(document.body,{subtree:true,attributes:true,attributeFilter:['class']});
})();
