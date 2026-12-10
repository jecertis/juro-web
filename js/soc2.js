// /soc2/ hub script (BL-MKT-126). SOC 2 readiness signals scanner.
// DPDP-only js/main.js is intentionally not loaded here. Every API string is
// written with textContent; no API data is ever passed to innerHTML.
// Output is counts and per-signal states only: no score, grade or verdict.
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

(function soc2Scanner(){
  var API_BASE=window.JURO_API_URL??'http://localhost:3000';
  var DOMAIN_REGEX=/^(?=.{1,255}$)(?!-)([a-z0-9-]{1,63}(?<!-)\.)+[a-z]{2,}$/i;
  var form=document.getElementById('soc2Form');
  var input=document.getElementById('urlInput');
  var box=document.getElementById('consentBox');
  var btn=document.getElementById('scanBtn');
  var statusEl=document.getElementById('soc2Status');
  var results=document.getElementById('soc2Results');
  if(!form||!input||!box||!btn||!statusEl||!results)return;
  var scanning=false;

  // Plain-English copy per signal id: what it means, how to address it.
  var COPY={
    https_enforced:{mean:'The homepage was served over an encrypted HTTPS connection.',fix:'If not observed, serve the site over HTTPS and redirect http:// requests to https://.'},
    hsts:{mean:'The Strict-Transport-Security header tells browsers to use HTTPS only for your domain.',fix:'If not observed, add a Strict-Transport-Security header with a long max-age once HTTPS works everywhere.'},
    csp:{mean:'A Content-Security-Policy header limits which scripts and resources a page may load, which reduces the impact of injected code.',fix:'If not observed, start with a report-only policy, review what it flags, then enforce a policy that fits your site.'},
    x_content_type_options:{mean:'The X-Content-Type-Options: nosniff header stops browsers from guessing file types.',fix:'If not observed, add the header with the value nosniff on your web server or CDN. It is usually a one-line change.'},
    frame_protection:{mean:'X-Frame-Options or a CSP frame-ancestors rule controls whether other sites can embed your pages in a frame.',fix:'If not observed, add frame-ancestors to your CSP, or X-Frame-Options, set to the origins that may embed you.'},
    spf:{mean:'An SPF record lists the servers allowed to send email for your domain.',fix:'If not observed, publish an SPF TXT record at your domain that lists your mail providers.'},
    dmarc:{mean:'A DMARC record tells receiving mail servers how to handle messages that cannot be verified as coming from your domain.',fix:'If not observed, publish a DMARC TXT record at _dmarc.yourdomain, starting with a monitoring policy.'},
    security_txt:{mean:'A security.txt file at /.well-known/security.txt gives researchers a contact for reporting security issues (RFC 9116).',fix:'If not observed, publish the file with a Contact field and an Expires date, and name an owner for that mailbox.'},
    trust_page_link:{mean:'A link from the homepage to a security or trust page shows customers where your security information lives.',fix:'If not observed, publish a short security page and link it from the homepage header or footer.'},
    privacy_policy_link:{mean:'A privacy policy link on the homepage shows visitors how their personal data is handled.',fix:'If not observed, publish a privacy policy and link it from the homepage footer.'}
  };
  var STATE_LABEL={observed:'Observed',not_observed:'Not observed',unknown:'Could not check'};

  function normalise(raw){return(raw||'').trim().toLowerCase().replace(/^https?:\/\//,'').replace(/\/+$/,'');}
  function isValid(raw){var n=normalise(raw);return !!n&&DOMAIN_REGEX.test(n);}
  function el(tag,cls,text){var e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=String(text);return e;}
  function setStatus(msg){
    statusEl.textContent=msg||'';
    if(msg&&statusEl.scrollIntoView)statusEl.scrollIntoView({block:'center',behavior:'smooth'});
  }
  function clearResults(){while(results.firstChild)results.removeChild(results.firstChild);}
  function showMessage(msg){
    clearResults();results.hidden=false;
    var m=el('div','soc2-msg',msg);m.setAttribute('role','alert');results.appendChild(m);
  }

  function ctaFor(domain){
    var wrap=el('div','soc2-cta');
    var a=el('a',null,'Talk to us about SOC 2 readiness');
    a.setAttribute('href','mailto:help@jurocompliant.com?subject='+encodeURIComponent('SOC 2 readiness: '+domain));
    wrap.appendChild(a);
    return wrap;
  }

  function render(data,domain){
    clearResults();results.hidden=false;
    var s=data&&data.soc2_signals;
    if(!s||!Array.isArray(s.signals)){
      showMessage('We have a cached result for this domain but no SOC 2 signals stored with it yet. Please re-run the scan later.');
      results.appendChild(ctaFor(domain));
      return;
    }
    var c=s.counts||{};
    var counts=el('div','soc2-counts',(c.observed||0)+' observed / '+(c.not_observed||0)+' not observed / '+(c.unknown||0)+' could not check');
    counts.id='soc2Counts';
    results.appendChild(counts);
    var list=el('ul','soc2-list');
    s.signals.forEach(function(sig){
      var state=STATE_LABEL[sig.state]?sig.state:'unknown';
      var row=el('li','soc2-row');row.setAttribute('data-signal',String(sig.id));
      var head=el('div','soc2-row-head');
      head.appendChild(el('span','soc2-label',sig.label));
      (Array.isArray(sig.criteria)?sig.criteria:[]).forEach(function(cr){head.appendChild(el('span','soc2-chip',cr));});
      head.appendChild(el('span','soc2-pill is-'+state,STATE_LABEL[state]));
      row.appendChild(head);
      var copy=COPY[sig.id];
      var note=el('p','soc2-note');
      if(state==='unknown'){
        note.textContent='This signal could not be checked this time, for example because the request was blocked or DNS did not answer. Run the scan again later.';
      }else if(copy){
        var m=el('strong',null,'What this means: ');
        note.appendChild(m);note.appendChild(document.createTextNode(copy.mean+' '));
        note.appendChild(el('strong',null,'How to address it: '));note.appendChild(document.createTextNode(copy.fix));
      }
      if(note.firstChild)row.appendChild(note);
      list.appendChild(row);
    });
    results.appendChild(list);
    var scope=el('div','soc2-scope');
    if(s.scope_statement)scope.appendChild(el('p',null,s.scope_statement));
    if(s.disclaimer)scope.appendChild(el('p',null,s.disclaimer));
    var meta=[];
    if(s.rule_pack_id)meta.push('Rule pack '+s.rule_pack_id);
    if(s.scanned_at)meta.push('Scanned '+s.scanned_at);
    if(meta.length)scope.appendChild(el('p','soc2-meta',meta.join(' / ')));
    results.appendChild(scope);
    results.appendChild(ctaFor(domain));
  }

  async function run(){
    if(scanning)return;
    var raw=input.value.trim();
    if(!raw)return;
    if(!isValid(raw)){setStatus('Enter a domain like example.com, without the protocol.');return;}
    if(!box.checked){setStatus('Please confirm you are authorised to scan this domain.');return;}
    var domain=normalise(raw);
    scanning=true;btn.disabled=true;setStatus('Checking signals for '+domain+'...');
    clearResults();results.hidden=true;
    try{
      var resp=await fetch(API_BASE+'/api/scan',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url:domain,framework:'soc2'})});
      var data=null;
      try{data=await resp.json();}catch(_){data=null;}
      if(!resp.ok){
        setStatus('');
        showMessage(resp.status===429?((data&&data.error)||'Too many scans for this domain. Please try again later.'):((data&&data.error)||'The scan could not be completed. Please try again later.'));
        return;
      }
      setStatus('');
      render(data,domain);
    }catch(_){
      setStatus('');
      showMessage('The scan service could not be reached. Please try again later.');
    }finally{
      scanning=false;btn.disabled=false;
    }
  }
  form.addEventListener('submit',function(e){e.preventDefault();run();});
})();
