// Homepage-only script. The scanner (js/main.js) moved to /dpdp/ (BL-MKT-125);
// main.js assumes scanner DOM and cannot load here. Keeps the pageview beacon
// identical to main.js so analytics still fires on /.
(function beacon(){try{var base=(window.JURO_API_URL)||'http://localhost:3000';var q=new URLSearchParams(window.location.search);var payload={path:window.location.pathname,referrer:document.referrer||undefined,utm_source:q.get('utm_source')||undefined,utm_medium:q.get('utm_medium')||undefined,utm_campaign:q.get('utm_campaign')||undefined};fetch(base+'/api/v1/pageview',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),keepalive:true,mode:'cors',credentials:'omit'}).catch(function(){});}catch(_){}})();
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
