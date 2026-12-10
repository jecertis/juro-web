// Mobile nav drawer for pages without their own page script (/security.html, /pricing.html).
(function mobileNav(){
  var ham=document.getElementById('navHamburger');
  var drawer=document.getElementById('mobileNavDrawer');
  if(!ham||!drawer)return;
  function open(){drawer.classList.add('is-open');ham.setAttribute('aria-expanded','true');}
  function close(){drawer.classList.remove('is-open');ham.setAttribute('aria-expanded','false');}
  ham.addEventListener('click',function(){drawer.classList.contains('is-open')?close():open();});
  document.addEventListener('keydown',function(e){if(e.key==='Escape')close();});
  document.addEventListener('click',function(e){
    if(!drawer.classList.contains('is-open'))return;
    if(!drawer.contains(e.target)&&!ham.contains(e.target))close();
  });
})();
