/* Emoji reactions for personal and network chats. Long-press a message to react. */
(function(){
var EM=['❤️','😂','👍','🔥','😮','😢'],cache=[],key='',last=null,me=null,chan=null,t;
function db(){return typeof efSupabase!=='undefined'?efSupabase:null}
function rows(){return [].filter.call(document.querySelectorAll('.msg-row[data-message-id],.nm-row[data-message-id]'),function(r){return r.offsetParent&&/^[0-9a-f-]{36}$/i.test(r.dataset.messageId)}).slice(-100)}
function paint(){rows().forEach(function(r){
 var n={};cache.forEach(function(x){if(x.message_id===r.dataset.messageId)n[x.emoji]=(n[x.emoji]||0)+1});
 var s=Object.keys(n).map(function(e){return e+(n[e]>1?' '+n[e]:'')}).join('  '),c=r.querySelector('.ef-rx');
 if(!s){if(c)c.remove();return}
 if(!c){c=document.createElement('span');c.className='ef-rx';c.style.cssText='margin-left:6px;font-size:13px';(r.querySelector('.msg-meta,.nm-meta')||r).appendChild(c)}
 if(c.textContent!==s)c.textContent=s})}
async function load(force){
 var d=db(),ids=rows().map(function(r){return r.dataset.messageId});if(!d||!ids.length)return;
 if(!force&&ids.join()===key)return paint();key=ids.join();
 var s=await d.auth.getSession();me=s.data.session&&s.data.session.user.id;if(!me)return;
 if(!chan)chan=d.channel('ef-rx').on('postgres_changes',{event:'*',schema:'public',table:'message_reactions'},function(){load(true)}).subscribe();
 var r=await d.from('message_reactions').select('*').in('message_id',ids);if(!r.error){cache=r.data;paint()}}
async function react(id,e){
 var d=db(),mine=cache.find(function(x){return x.message_id===id&&x.user_id===me}),q=d.from('message_reactions'),r;
 if(mine&&mine.emoji===e)r=await q.delete().eq('message_id',id).eq('user_id',me);
 else r=await q.upsert({message_id:id,user_id:me,emoji:e},{onConflict:'message_id,user_id'});
 if(r.error&&window.toast)toast('Could not add your reaction.');load(true)}
function addBar(){
 var m=document.querySelector('.ck-menu');if(!m||!last||m.querySelector('.ef-rxbar'))return;
 var id=last,b=document.createElement('div');b.className='ef-rxbar';b.style.cssText='display:flex;flex-wrap:wrap;justify-content:space-between';
 EM.forEach(function(e){var x=document.createElement('button');x.type='button';x.textContent=e;x.style.cssText='border:0;background:none;font-size:21px;padding:5px 3px';
  x.onclick=function(ev){ev.stopPropagation();react(id,e);window.efChatKit&&efChatKit.closePopover()};b.appendChild(x)});
 var more=document.createElement('button');more.type='button';more.textContent='+';more.setAttribute('aria-label','More emoji');more.style.cssText='border:1px solid currentColor;border-radius:50%;width:30px;height:30px;align-self:center;background:none;color:inherit;font-size:18px';
 more.onclick=function(ev){ev.stopPropagation();pick(id)};b.appendChild(more);
 m.prepend(b);
 var w=m.offsetWidth,h=m.offsetHeight;
 m.style.left=Math.max(8,Math.min(parseFloat(m.style.left)||8,innerWidth-w-8))+'px';
 m.style.top=Math.max(8,Math.min(parseFloat(m.style.top)||8,innerHeight-h-8))+'px'}
function pick(id){
 var i=document.createElement('input');i.placeholder='Pick an emoji';i.setAttribute('aria-label','Pick an emoji');
 i.style.cssText='position:fixed;left:50%;top:30%;transform:translateX(-50%);z-index:2147483647;width:200px;padding:12px;border-radius:14px;border:1px solid #8886;text-align:center;font-size:18px';
 document.body.appendChild(i);i.focus();
 i.oninput=function(){var v=i.value,first=window.Intl&&Intl.Segmenter?([...new Intl.Segmenter().segment(v)][0]||{}).segment:[...v][0];
  if(first&&/\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(first)&&[...first].length<=8){react(id,first);i.blur()}else i.value=''};
 i.onblur=function(){i.remove()};
 window.efChatKit&&efChatKit.closePopover();i.focus()}
['pointerdown','contextmenu'].forEach(function(n){document.addEventListener(n,function(e){var r=e.target.closest&&e.target.closest('.msg-row[data-message-id],.nm-row[data-message-id]');if(r)last=r.dataset.messageId},true)});
new MutationObserver(function(){addBar();clearTimeout(t);t=setTimeout(load,300)}).observe(document.body,{childList:true,subtree:true});
})();
