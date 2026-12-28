(function(){
var menu=document.getElementById('efChatMenu'),dots=document.getElementById('efChatDots'),sheetBtn=document.querySelector('.ef-sheet-opt');
if(dots&&menu)document.addEventListener('click',function(e){
  if(dots.contains(e.target)){menu.hidden=!menu.hidden;dots.setAttribute('aria-expanded',!menu.hidden)}
  else if(!menu.contains(e.target)){menu.hidden=true;dots.setAttribute('aria-expanded','false')}
},true);
if(sheetBtn){var b=sheetBtn.cloneNode(true);b.removeAttribute('data-action');b.removeAttribute('data-prefill');b.querySelector('.ef-sheet-label').textContent='Flash';
  b.addEventListener('click',function(){window.efAddFlash&&window.efAddFlash()});sheetBtn.parentElement.appendChild(b)}
})();
