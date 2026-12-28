(function(){
var $=function(s){return document.querySelector(s)};
function label(d){var t=new Date(),y=new Date(Date.now()-864e5);return d.toDateString()===t.toDateString()?'Today':d.toDateString()===y.toDateString()?'Yesterday':d.toLocaleDateString([],{day:'numeric',month:'long',year:'numeric'})}
function chat(el){
 if(!el||el.__d)return;el.__d=1;var fresh=false;
 function paint(){var last='';el.querySelectorAll('[data-at]').forEach(function(r){var d=new Date(r.dataset.at);if(isNaN(d))return;var k=d.toDateString();if(k!==last)r.dataset.day=label(d);else delete r.dataset.day;last=k})}
 function end(){if(fresh&&el.querySelector('[data-at]')){el.scrollTop=el.scrollHeight;setTimeout(function(){el.scrollTop=el.scrollHeight;fresh=false},350)}}
 new MutationObserver(function(){paint();end()}).observe(el,{childList:true,subtree:true});
 new IntersectionObserver(function(e){if(e[0].isIntersecting){fresh=true;paint();end()}}).observe(el);
}
function init(){chat($('#chatMessages'));chat($('#nwMsgs'))}
init();new MutationObserver(init).observe(document.body,{childList:true,subtree:true});
var x,y,ok,pull;
function onHome(){return $('#home.active')&&!$('.modal.show')}
function sideScroll(n){for(;n&&n!==document.body;n=n.parentElement)if(n.scrollWidth>n.clientWidth+8&&/auto|scroll/.test(getComputedStyle(n).overflowX))return true}
addEventListener('touchstart',function(e){var t=e.touches[0];x=t.clientX;y=t.clientY;ok=onHome()&&!sideScroll(e.target);pull=ok&&scrollY<=0},{capture:true,passive:true});
addEventListener('touchend',function(e){if(!ok)return;var t=e.changedTouches[0],dx=t.clientX-x,dy=t.clientY-y;
 if(dx<-80&&Math.abs(dy)<50){e.stopPropagation();var b=$('#msgBtn');b&&b.click()}
 else if(pull&&dy>110&&Math.abs(dx)<60&&typeof loadCommunityData==='function'){var s=document.createElement('div');s.className='ef-ptr';document.body.appendChild(s);Promise.resolve(loadCommunityData()).finally(function(){s.remove()})}
},{capture:true,passive:true});
})();
