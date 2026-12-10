// /soc2/ hub script (BL-MKT-126). SOC 2 readiness signals scanner.
// DPDP-only js/main.js is intentionally not loaded here. The markup and flow
// mirror /dpdp/ (BL-MKT-129). Every API string is written with textContent;
// no API data is ever passed to innerHTML.
// Output is counts and per-signal states only: no score, grade or verdict.
// Download Report is gated behind the same email modal as /dpdp/ (BL-MKT-130);
// lead source is "soc2_report".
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
  var SCAN_COOLDOWN_MS=6e4;
  var $=function(id){return document.getElementById(id);};
  var input=$('urlInput'),box=$('consentBox'),btn=$('scanBtn');
  if(!input||!box||!btn||!$('resultsArea')||!$('findingsList'))return;
  var scanning=false,lastScanTime=0,current=null;

  /* ---- Funnel beacons: same shape as main.js fireScanEvent / fireClientError ---- */
  function fireScanEvent(event,detail){try{var p={event:event,path:window.location.pathname};if(detail!=null)p.detail=JSON.stringify(detail);fetch(API_BASE+'/api/v1/scan-event',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(p),keepalive:true,mode:'cors',credentials:'omit'}).catch(function(){});}catch(_){}}
  function fireClientError(msg){try{var p={message:String(msg),path:window.location.pathname};fetch(API_BASE+'/api/v1/client-error',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(p),keepalive:true,mode:'cors',credentials:'omit'}).catch(function(){});}catch(_){}}
  window.addEventListener('error',function(e){fireClientError(e&&e.message);});
  window.addEventListener('unhandledrejection',function(e){fireClientError('unhandledrejection: '+(e&&e.reason&&e.reason.message||e&&e.reason||''));});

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
  var UNKNOWN_NOTE='This signal could not be checked this time, for example because the request was blocked or DNS did not answer. Run the scan again later.';
  var NULL_MSG='We have a cached result for this domain but no SOC 2 signals stored with it yet. Please re-run the scan later.';
  var STATE_LABEL={observed:'Observed',not_observed:'Not observed',unknown:'Could not check'};
  // Explainer cards for the progress dialog. Plain explanations only: no statistics, no third-party numbers.
  var FACTS=['hsts','csp','x_content_type_options','frame_protection','spf','dmarc','security_txt','trust_page_link'].map(function(id){return COPY[id].mean;});

  function normalise(raw){return(raw||'').trim().toLowerCase().replace(/^https?:\/\//,'').replace(/\/+$/,'');}
  function isValid(raw){var n=normalise(raw);return !!n&&DOMAIN_REGEX.test(n);}
  function el(tag,cls,text){var e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=String(text);return e;}
  function clear(node){while(node.firstChild)node.removeChild(node.firstChild);}
  // Every signal unknown, with the page unreachable and DNS unresolved: the domain most likely does not exist.
  function isDomainNotFound(signals){
    if(!signals.length||!signals.every(function(x){return stateOf(x)==='unknown';}))return false;
    var has=function(d){return signals.some(function(x){return x&&x.detail===d;});};
    return has('page_blocked_or_unreachable')&&has('dns_unresolved');
  }
  function stateOf(sig){return STATE_LABEL[sig&&sig.state]?sig.state:'unknown';}

  /* ---- Notice dialog (same component and behaviour as /dpdp/) ---- */
  function showNotice(message,opts){
    opts=opts||{};
    $('noticeMessage').textContent=message;
    $('noticeEyebrow').textContent=opts.eyebrow||(opts.tone==='error'?'Error':'Notice');
    $('noticeCard').classList.toggle('is-error',opts.tone==='error');
    $('noticeDialog').classList.add('is-open');
    $('noticeOk').focus();
  }
  function closeNotice(){$('noticeDialog').classList.remove('is-open');}
  $('noticeOk').addEventListener('click',closeNotice);
  $('noticeDialog').addEventListener('click',function(e){if(e.target.id==='noticeDialog')closeNotice();});
  document.addEventListener('keydown',function(e){if(e.key==='Escape'&&$('noticeDialog').classList.contains('is-open'))closeNotice();});

  /* ---- Progress dialog facts ---- */
  var factIdx=0,factInterval=null;
  function showFact(){
    var ft=$('factText'),fs=$('factSource'),fd=$('factDetail');
    if(!ft||!fs||!fd)return;
    ft.style.opacity='0';
    setTimeout(function(){
      ft.textContent=FACTS[factIdx];
      fs.textContent='';fs.hidden=true;fd.textContent='';
      ft.style.opacity='1';
      factIdx=(factIdx+1)%FACTS.length;
    },200);
  }

  /* ---- Scan button label ---- */
  input.addEventListener('input',function(e){
    var raw=(e.target.value||'').trim().replace(/^https?:\/\//,'').replace(/\/+$/,'');
    if(raw.length>0&&raw.length<=40&&isValid(raw)){btn.textContent='Scan '+(raw.length>28?raw.slice(0,25)+'…':raw);}else{btn.textContent='Scan now';}
  });

  /* ---- State filters ---- */
  function applyFilter(filter){
    document.querySelectorAll('#stateFilters .metric-card').forEach(function(t){
      var active=t.dataset.filter===filter;
      t.classList.toggle('is-active',active);
      t.setAttribute('aria-pressed',active?'true':'false');
    });
    document.querySelectorAll('#findingsList .finding-card').forEach(function(c){
      c.style.display=(filter==='all'||c.classList.contains(filter))?'':'none';
    });
  }
  function resetFilter(c){
    var map={observed:c.observed,not_observed:c.not_observed,unknown:c.unknown,all:c.total};
    document.querySelectorAll('#stateFilters .metric-card').forEach(function(t){
      t.classList.toggle('is-empty',t.dataset.filter!=='all'&&!(map[t.dataset.filter]>0));
    });
    applyFilter('all');
  }
  document.querySelectorAll('#stateFilters .metric-card').forEach(function(tile){
    function activate(){if(tile.classList.contains('is-empty'))return;applyFilter(tile.dataset.filter);}
    tile.addEventListener('click',activate);
    tile.addEventListener('keydown',function(e){if(e.key==='Enter'||e.key===' '){e.preventDefault();activate();}});
  });

  /* ---- Scan target bar ---- */
  function parseScannedAt(s){if(!s||typeof s!=='string')return NaN;var iso=s.includes('T')?s:s.replace(' ','T');return Date.parse(/Z$|[+-]\d\d:?\d\d$/.test(iso)?iso:iso+'Z');}
  function formatScannedAgo(scannedAt){
    var t=parseScannedAt(scannedAt);if(!Number.isFinite(t))return '';
    var sec=Math.max(0,Math.round((Date.now()-t)/1e3));if(sec<60)return 'Scanned moments ago';
    var min=Math.round(sec/60);if(min<60)return 'Scanned '+min+' min ago';
    var hr=Math.round(min/60);if(hr<24)return 'Scanned '+hr+' hr ago';
    var d=Math.round(hr/24);return 'Scanned '+d+' day'+(d===1?'':'s')+' ago';
  }
  function setFavicon(url){
    var box=$('scanTargetFavicon'),img=$('scanTargetFaviconImg'),letter=$('scanTargetFaviconLetter');
    if(!box||!img||!letter)return;
    var raw=String(url||''),origin='';
    try{origin=new URL(/^https?:\/\//.test(raw)?raw:'https://'+raw).origin;}catch(_){origin='';}
    var host=(origin||raw).replace(/^https?:\/\//,'').replace(/^www\./,'');
    letter.textContent=(host.match(/[a-z0-9]/i)||['?'])[0];
    box.classList.remove('is-loaded');box.hidden=false;img.removeAttribute('src');
    var token=(setFavicon._token=(setFavicon._token||0)+1);
    if(!origin)return;
    var candidates=[origin+'/favicon.ico',origin+'/favicon.png',origin+'/favicon.svg',origin+'/apple-touch-icon.png'],i=0;
    function next(){
      if(token!==setFavicon._token||i>=candidates.length)return;
      var src=candidates[i++],probe=new Image();probe.referrerPolicy='no-referrer';
      probe.onload=function(){if(token!==setFavicon._token)return;if(!probe.naturalWidth){next();return;}img.referrerPolicy='no-referrer';img.src=src;box.classList.add('is-loaded');};
      probe.onerror=next;probe.src=src;
    }
    next();
  }

  /* ---- Results ---- */
  function criteriaSummary(signals){
    var map={};
    signals.forEach(function(sig){
      (Array.isArray(sig.criteria)?sig.criteria:[]).forEach(function(cr){
        var c=map[cr]||(map[cr]={id:cr,total:0,observed:0,not_observed:0,unknown:0});
        c.total++;c[stateOf(sig)]++;
      });
    });
    return Object.keys(map).sort(function(a,b){return a.localeCompare(b,undefined,{numeric:true});}).map(function(k){return map[k];});
  }
  function criterionText(c){return c.observed+' of '+c.total+' observed';}
  function criterionPill(c){return c.not_observed>0?'pill-amber':(c.unknown>0?'pill-neutral':'pill-green');}

  function renderCard(sig,idx){
    var state=stateOf(sig),copy=COPY[sig.id];
    var card=el('div','finding-card '+state);card.dataset.fid=String(sig.id);
    var head=el('div','finding-head');head.setAttribute('role','button');head.setAttribute('tabindex','0');
    var idWrap=el('div');
    idWrap.appendChild(el('div','finding-id',(Array.isArray(sig.criteria)?sig.criteria:[]).join(' · ')));
    idWrap.appendChild(el('div','finding-title',sig.label));
    head.appendChild(idWrap);
    head.appendChild(el('span','sev-pill sev-'+state,STATE_LABEL[state]));
    var body=el('div','finding-body'+(idx===0?' open':''));
    function toggle(){body.classList.toggle('open');}
    head.addEventListener('click',toggle);
    head.addEventListener('keydown',function(e){if(e.key==='Enter'||e.key===' '){e.preventDefault();toggle();}});
    if(state==='unknown'){
      body.appendChild(el('div','finding-desc',UNKNOWN_NOTE));
    }else if(copy){
      var imp=el('div','business-impact-box');
      imp.appendChild(el('span','impact-label','What this means'));
      imp.appendChild(document.createTextNode(copy.mean));
      body.appendChild(imp);
      var rem=el('div','remediation-box');
      rem.appendChild(el('span','rem-label','How to address it'));
      rem.appendChild(document.createTextNode(copy.fix));
      body.appendChild(rem);
    }
    card.appendChild(head);card.appendChild(body);
    setTimeout(function(){card.classList.add('visible');},80+idx*160);
    return card;
  }

  function renderResults(data,domain){
    var s=data.soc2_signals,signals=s.signals;
    var counts={observed:0,not_observed:0,unknown:0};
    signals.forEach(function(sig){counts[stateOf(sig)]++;});
    var c=s.counts||{};
    counts={
      observed:Number.isFinite(c.observed)?c.observed:counts.observed,
      not_observed:Number.isFinite(c.not_observed)?c.not_observed:counts.not_observed,
      unknown:Number.isFinite(c.unknown)?c.unknown:counts.unknown,
      total:Number.isFinite(c.total)?c.total:signals.length
    };
    current={domain:domain,signals:signals,counts:counts,criteria:criteriaSummary(signals),scope:s.scope_statement||'',disclaimer:s.disclaimer||''};
    $('resultsArea').style.display='block';
    $('scanTargetBar').style.display='flex';
    $('scanTargetLabel').textContent=domain;
    setFavicon(domain);
    var time=(data.cached||!data.elapsed)?formatScannedAgo(data.scanned_at||s.scanned_at):'Completed in '+data.elapsed+'s';
    $('scanTimeLabel').textContent=time;
    $('oCount').textContent=counts.observed;$('nCount').textContent=counts.not_observed;
    $('uCount').textContent=counts.unknown;$('tCount').textContent=counts.total;
    var rows=$('criteriaRows');clear(rows);
    current.criteria.forEach(function(cr){
      var row=el('div','posture-row');
      row.appendChild(el('span','posture-label',cr.id));
      row.appendChild(el('span','status-pill '+criterionPill(cr),criterionText(cr)));
      rows.appendChild(row);
    });
    var fl=$('findingsList');clear(fl);
    signals.forEach(function(sig,idx){fl.appendChild(renderCard(sig,idx));});
    resetFilter(counts);
    var scope=$('soc2Scope');clear(scope);
    if(s.scope_statement)scope.appendChild(el('p',null,s.scope_statement));
    if(s.disclaimer)scope.appendChild(el('p',null,s.disclaimer));
    var meta=[];
    if(s.rule_pack_id)meta.push('Rule pack '+s.rule_pack_id);
    if(s.scanned_at)meta.push('Scanned '+s.scanned_at);
    if(meta.length)scope.appendChild(el('p','soc2-meta',meta.join(' · ')));
    $('ctaBtn').setAttribute('href','mailto:help@jurocompliant.com?subject='+encodeURIComponent('SOC 2 readiness: '+domain));
    var cta=$('ctaBlock');cta.style.display='none';
    setTimeout(function(){cta.style.display='flex';},80+signals.length*160+500);
  }

  /* ---- Download Report (same print/HTML path as /dpdp/, email-gated) ---- */
  function buildPrintReport(){
    if(!current)return;
    $('prDomain').textContent=current.domain;
    $('prDate').textContent=new Date().toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric'});
    var sum=$('prSummary');clear(sum);
    var grid=el('div','pr-summary-grid');
    var crit=el('div','pr-box');crit.appendChild(el('div','pr-box-title','Trust Services Criteria'));
    current.criteria.forEach(function(cr){
      var r=el('div','pr-posture-row');
      r.appendChild(el('span','pr-posture-label',cr.id));
      r.appendChild(el('span','pr-posture-status',criterionText(cr)));
      crit.appendChild(r);
    });
    var cnt=el('div','pr-box');cnt.appendChild(el('div','pr-box-title','Signal Summary'));
    [['Observed',current.counts.observed],['Not observed',current.counts.not_observed],['Could not check',current.counts.unknown],['Total',current.counts.total]].forEach(function(p,i){
      var r=el('div','pr-count-row'+(i===3?' pr-count-total':''));
      r.appendChild(el('span',null,p[0]));r.appendChild(el('span','pr-count-num',p[1]));
      cnt.appendChild(r);
    });
    grid.appendChild(crit);grid.appendChild(cnt);sum.appendChild(grid);
    var list=$('prFindingsList');clear(list);
    current.signals.forEach(function(sig){
      var state=stateOf(sig),copy=COPY[sig.id];
      var f=el('div','pr-finding pr-finding-'+state);
      var h=el('div','pr-finding-head');
      h.appendChild(el('span','pr-finding-id',(Array.isArray(sig.criteria)?sig.criteria:[]).join(' · ')));
      h.appendChild(el('span','pr-finding-title',sig.label));
      h.appendChild(el('span','pr-finding-sev',STATE_LABEL[state]));
      var b=el('div','pr-finding-body');
      if(state==='unknown'){b.appendChild(el('div','pr-finding-desc',UNKNOWN_NOTE));}
      else if(copy){
        b.appendChild(el('div','pr-finding-desc',copy.mean));
        var rem=el('div','pr-finding-rem');rem.appendChild(el('span','pr-rem-label','How to address it'));rem.appendChild(el('span','pr-rem-text',copy.fix));
        b.appendChild(rem);
      }
      f.appendChild(h);f.appendChild(b);list.appendChild(f);
    });
    $('prDisclaimer').textContent=[current.scope,current.disclaimer,'JuroCompliant does not issue SOC 2 reports · jurocompliant.com · For authorised use only'].filter(Boolean).join(' · ');
  }
  function doDownload(){
    if(!current)return;
    document.querySelectorAll('#findingsList .finding-card').forEach(function(c){c.style.display='';});
    buildPrintReport();
    var domain=current.domain.replace(/[^a-z0-9.]/g,'-');
    var date=new Date().toISOString().slice(0,10);
    var printCss='';
    try{Array.from(document.styleSheets).forEach(function(sheet){try{Array.from(sheet.cssRules).forEach(function(rule){if(rule instanceof CSSMediaRule&&rule.conditionText==='print'){Array.from(rule.cssRules).forEach(function(r){printCss+=r.cssText+'\n';});}});}catch(_){}});}catch(_){}
    var html='<!DOCTYPE html>\n<html lang="en">\n<head>\n<meta charset="UTF-8">\n<title>Juro SOC 2 Signals Report - '+domain+'</title>\n<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;600&family=IBM+Plex+Sans:wght@400;500;600&display=swap" rel="stylesheet">\n<style>\nbody{margin:0;background:#fff}\n#printReport{display:block!important;font-family:\'IBM Plex Sans\',sans-serif;font-size:10.5pt;line-height:1.55;color:#0A0A0A;background:#fff}\n'+printCss+'\n</style>\n</head>\n<body>\n'+$('printReport').outerHTML+'\n</body>\n</html>';
    var blob=new Blob([html],{type:'text/html;charset=utf-8'});
    var url=URL.createObjectURL(blob);
    var a=document.createElement('a');a.href=url;a.download='juro-soc2-signals-'+domain+'-'+date+'.html';
    document.body.appendChild(a);a.click();document.body.removeChild(a);
    setTimeout(function(){URL.revokeObjectURL(url);},60000);
  }

  /* ---- Email gate (mirrors /dpdp/ emailModal; standalone, main.js not loaded) ---- */
  var LEADS_CONSENT_VERSION='2026-04';
  var EMAIL_RE=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  var modalOpener=null;
  function submitLead(o){
    var q=new URLSearchParams(window.location.search);
    var payload={email:o.email,name:o.name||undefined,source:'soc2_report',consent_version:LEADS_CONSENT_VERSION,referrer:document.referrer||undefined,utm_source:q.get('utm_source')||undefined,utm_medium:q.get('utm_medium')||undefined,utm_campaign:q.get('utm_campaign')||undefined};
    return fetch(API_BASE+'/api/v1/leads',{method:'POST',headers:{'Content-Type':'application/json','Accept':'application/json'},body:JSON.stringify(payload)});
  }
  function setGateError(msg){var e=$('modalError');e.textContent=msg||'';e.style.display=msg?'block':'none';}
  function resetGateButton(){var b=$('emailForm').querySelector('.modal-submit');b.disabled=false;b.textContent='Download report';}
  function showGate(){
    modalOpener=document.activeElement;
    $('modalDomainLabel').textContent=(current&&current.domain)||'';
    setGateError('');resetGateButton();
    var f=$('emailForm');f.style.display='flex';f.style.flexDirection='column';
    $('modalSuccess').style.display='none';
    $('emailModal').style.display='flex';
    fireScanEvent('gate_shown',null);
    $('modalName').focus();
  }
  function closeGate(){
    $('emailModal').style.display='none';
    if(modalOpener&&modalOpener.focus)modalOpener.focus();
  }
  function gateOpen(){return $('emailModal').style.display==='flex';}
  $('emailModal').addEventListener('click',function(e){if(e.target===this)closeGate();});
  $('modalDismiss').addEventListener('click',closeGate);
  document.addEventListener('keydown',function(e){
    if(!gateOpen())return;
    if(e.key==='Escape'){closeGate();return;}
    if(e.key==='Tab'){
      var f=Array.from($('emailModal').querySelectorAll('input,button')).filter(function(n){return n.offsetParent!==null&&!n.disabled;});
      if(!f.length)return;
      var first=f[0],last=f[f.length-1];
      if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}
      else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}
      else if(!$('emailModal').contains(document.activeElement)){e.preventDefault();first.focus();}
    }
  });
  $('emailForm').addEventListener('submit',async function(e){
    e.preventDefault();
    var email=$('modalEmail').value.trim();
    if(!EMAIL_RE.test(email)){setGateError('Enter a valid email address.');return;}
    setGateError('');
    var b=this.querySelector('.modal-submit');b.disabled=true;b.textContent='Sending...';
    try{
      var res=await submitLead({email:email,name:$('modalName').value.trim()});
      if(res.ok){
        localStorage.setItem('juro_email_provided','1');
        this.style.display='none';$('modalSuccess').style.display='block';
        doDownload();
        setTimeout(function(){if(gateOpen())closeGate();},1800);
      }else{setGateError('We could not save your email. Please try again.');resetGateButton();}
    }catch(_){setGateError('We could not reach the server. Please try again.');resetGateButton();}
  });
  function downloadReport(){
    if(!current)return;
    if(!localStorage.getItem('juro_email_provided')){showGate();return;}
    doDownload();
  }
  $('downloadBtn').addEventListener('click',downloadReport);

  /* ---- Scan flow ---- */
  function restoreHero(){
    $('scanModal').classList.remove('is-open');
    $('emptyState').style.display='';
    $('heroOr').style.display='';
    $('altOption').style.display='';
  }
  var STEPS=[
    {step:1,text:'Checking if the website is reachable...'},
    {step:2,text:'Loading the homepage...'},
    {step:3,text:'Reading security headers...'},
    {step:4,text:'Looking up SPF and DMARC records...'},
    {step:5,text:'Checking security and privacy page links...'},
    {step:6,text:'Building your SOC 2 signals...'}
  ];

  async function runScan(raw){
    var now=Date.now(),elapsed=now-lastScanTime;
    if(lastScanTime&&elapsed<SCAN_COOLDOWN_MS&&['localhost','127.0.0.1'].indexOf(window.location.hostname)===-1){
      showNotice('Please wait '+Math.ceil((SCAN_COOLDOWN_MS-elapsed)/1e3)+' seconds before scanning again.',{eyebrow:'Cooldown'});
      return;
    }
    lastScanTime=now;scanning=true;btn.disabled=true;btn.textContent='Scanning...';
    fireScanEvent('scan_started',null);
    var domain=normalise(raw);
    $('emptyState').style.display='none';
    $('resultsArea').style.display='none';
    $('scanModal').classList.add('is-open');
    $('heroOr').style.display='none';
    $('altOption').style.display='none';
    var status=$('progressStatus'),stepIdx=0;
    function advance(){
      if(stepIdx>=STEPS.length)return;
      var s=STEPS[stepIdx];status.textContent=s.text;
      document.querySelectorAll('.step').forEach(function(e){var st=parseInt(e.dataset.step,10);e.classList.toggle('is-active',st===s.step);e.classList.toggle('is-done',st<s.step);});
      stepIdx++;
    }
    advance();
    factIdx=0;showFact();factInterval=setInterval(showFact,3500);
    var progressInterval=setInterval(advance,3000);
    function stop(){clearInterval(progressInterval);clearInterval(factInterval);}
    try{
      var resp=await fetch(API_BASE+'/api/scan',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({url:domain,framework:'soc2'})});
      var data=null;
      try{data=await resp.json();}catch(_){data=null;}
      stop();
      if(!resp.ok||(data&&data.error)){
        restoreHero();
        fireScanEvent('api_error',{status:resp.status});
        showNotice((data&&data.error)||(resp.status===429?'Too many scans for this domain. Please try again later.':'The scan could not be completed. Please try again later.'),{eyebrow:resp.status===429?'Rate limited':'Scan failed',tone:'error'});
      }else if(!data||!data.soc2_signals||!Array.isArray(data.soc2_signals.signals)){
        restoreHero();
        fireScanEvent('api_error',{status:resp.status});
        showNotice(NULL_MSG,{eyebrow:'Signals not stored yet',tone:'error'});
      }else if(isDomainNotFound(data.soc2_signals.signals)){
        restoreHero();
        fireScanEvent('scan_success',{observed:0,not_observed:0,unknown:data.soc2_signals.signals.length});
        showNotice('We could not reach '+domain+' and its DNS did not answer. Check the spelling and try again.',{eyebrow:'Domain not found'});
      }else{
        var rc=data.soc2_signals.counts||{};
        fireScanEvent('scan_success',{observed:rc.observed,not_observed:rc.not_observed,unknown:rc.unknown});
        document.querySelectorAll('.step').forEach(function(e){e.classList.add('is-done');e.classList.remove('is-active');});
        status.textContent=STEPS[STEPS.length-1].text;
        setTimeout(function(){
          renderResults(data,domain);
          $('resultsArea').scrollIntoView({behavior:'smooth'});
          $('scanModal').classList.remove('is-open');
        },500);
      }
    }catch(_){
      stop();
      restoreHero();
      fireScanEvent('api_error',{status:0});
      showNotice('Failed to connect to scanner API. Ensure the backend is running.',{eyebrow:'Connection failed',tone:'error'});
    }finally{
      scanning=false;btn.disabled=false;btn.textContent='Scan again';
    }
  }

  function startScan(){
    if(scanning)return;
    var raw=input.value.trim();
    if(!raw)return;
    if(!isValid(raw)){fireScanEvent('validation_failed',{reason:'invalid_domain'});showNotice('Enter a domain like example.com, without the protocol.',{eyebrow:'Check the domain'});return;}
    if(!box.checked){fireScanEvent('validation_failed',{reason:'no_consent'});showNotice('Please confirm you are authorised to scan this domain.',{eyebrow:'Confirm authorisation'});return;}
    runScan(raw);
  }
  btn.addEventListener('click',startScan);
  input.addEventListener('keydown',function(e){if(e.key==='Enter')startScan();});
})();
