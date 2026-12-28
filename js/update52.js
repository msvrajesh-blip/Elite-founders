(function(){
var sheetBtn=document.querySelector('.ef-sheet-opt');
if(sheetBtn){var b=sheetBtn.cloneNode(true);b.removeAttribute('data-action');b.removeAttribute('data-prefill');b.querySelector('.ef-sheet-label').textContent='Flash';
  b.addEventListener('click',function(){window.efAddFlash&&window.efAddFlash()});sheetBtn.parentElement.appendChild(b)}
})();
