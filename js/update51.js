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
 ids.forEach(function(id){var n=(p.find(function(x){return x.id===id})||{}).name||'Founder',c=btn(id===me?'Your Flash':n,function(){view(by[id],me,n)},'fl-card');t.appendChild(c);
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
function view(list,me,name){
 var o=overlay(),body=el('div','fl-body'),n=0;o.appendChild(body);
 async function show(){
  var f=list[n],mine=f.user_id===me;body.textContent='';
  var im=el('img','fl-img');body.append(el('b','',name+'  '+(n+1)+'/'+list.length),im,el('p','',f.caption||''));
  im.onclick=function(e){var next=e.offsetX>im.clientWidth/2?n+1:n-1;if(next>=list.length)return o.remove();if(next>=0){n=next;show()}};
  db().storage.from('flash').createSignedUrl(f.image_path,3600).then(function(s){if(s.data)im.src=s.data.signedUrl});
  var likes=(await db().from('flash_likes').select('user_id').eq('flash_id',f.id)).data||[],coms=(await db().from('flash_comments').select('text').eq('flash_id',f.id).order('created_at')).data||[];
  if(f!==list[n])return;
  coms.forEach(function(c){body.appendChild(el('p','',c.text))});
  if(mine){body.append(el('p','',likes.length+' likes'),btn('Delete Flash',async function(){await db().from('flashes').delete().eq('id',f.id);await db().storage.from('flash').remove([f.image_path]);o.remove();tray()}));return}
  var liked=likes.length>0,lb=btn(liked?'Unlike':'Like',async function(){var q=db().from('flash_likes');await(liked?q.delete().eq('flash_id',f.id).eq('user_id',me):q.insert({flash_id:f.id}));liked=!liked;lb.textContent=liked?'Unlike':'Like'});
  var inp=el('input','fl-in');inp.placeholder='Add a comment';inp.maxLength=300;
  body.append(lb,inp,btn('Send',async function(){var t=inp.value.trim();if(!t)return;var r=await db().from('flash_comments').insert({flash_id:f.id,text:t});if(r.error)return say('Comment was not sent.');show()}));
 }
 show();
}
async function blockBtn(){
 var other=($('#chatOtherId')||{}).value,m=$('#chatModal.show');if(!m||!other)return;
 var b=m.querySelector('.fl-block');if(!b){b=btn('Block',null,'fl-btn fl-block');$('#efChatMenu').appendChild(b)}
 if(b.dataset.id===other)return;b.dataset.id=other;
 var on=((await db().from('blocks').select('blocked_id').eq('blocked_id',other)).data||[]).length>0;
 function paint(){b.textContent=on?'Unblock':'Block'}paint();
 b.onclick=async function(){if(!on&&!confirm('Block this person? Neither of you can message the other.'))return;
  var q=db().from('blocks'),r=await(on?q.delete().eq('blocked_id',other):q.insert({blocked_id:other}));if(r.error)return say('That did not work. Try again.');on=!on;paint()};
}
new MutationObserver(function(ms){ms.forEach(function(m){var t=m.target;if(t.id==='inboxModal'&&t.classList.contains('show'))tray();if(t.id==='chatModal')blockBtn()})}).observe(document.body,{subtree:true,attributes:true,attributeFilter:['class']});
})();
