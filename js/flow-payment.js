// Payment result popups (BL-MKT-133, founder request 2026-12-18).
// Success: shown only AFTER the signed webhook has granted access (we poll GET /flow/me), never on the browser callback alone.
// Failure / cancelled: shown on Razorpay payment.failed, when the checkout modal is dismissed, or on ?checkout=failed|cancelled.
// Everything is built with textContent (API and Razorpay strings are never HTML). Confetti is a small canvas script of our own.
(function () {
  var F = window.JuroFlow;
  var P = (F.pay = {});
  var NS = 'http://www.w3.org/2000/svg';
  var POLL_MS = 2000, POLL_MAX = 15;        // every 2s, about 30s
  var CONFETTI_MS = 3000;
  var COLORS = ['#F5C400', '#FFD84D', '#0A0A0A', '#FFFFFF', '#E0A800', '#3A3A3A'];
  var PLAN_NAME = { year: 'Yearly monitoring', month: 'Monthly monitoring', once: 'One-time report' };
  var SEEN_KEY = 'juro_pay_seen';
  var KIND_KEY = 'juro_pay_kind';

  function reduced() { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } }
  function svg(tag, attrs) { var n = document.createElementNS(NS, tag); Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); }); return n; }

  // ---- remembered plan kind (set when checkout starts; no PII) --------------------------------
  P.rememberKind = function (kind) { try { sessionStorage.setItem(KIND_KEY, kind); } catch (e) {} };
  function takeKind() { var k = ''; try { k = sessionStorage.getItem(KIND_KEY) || ''; } catch (e) {} return PLAN_NAME[k] ? k : ''; }

  // ---- visuals -----------------------------------------------------------------------------------
  function successIcon() {
    var s = svg('svg', { viewBox: '0 0 64 64', width: '72', height: '72', 'aria-hidden': 'true', focusable: 'false', 'class': 'pay-ico pay-ico-ok' });
    s.appendChild(svg('circle', { cx: '32', cy: '32', r: '29', 'class': 'pay-ring', fill: '#F5C400' }));
    s.appendChild(svg('path', { d: 'M19 33l9 9 18-20', 'class': 'pay-tick', fill: 'none', stroke: '#0A0A0A', 'stroke-width': '5', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
    return s;
  }
  // Sad face on a cracked card. The crack and the tear animate (CSS); with reduced motion it is a static drawing.
  function failIcon(soft) {
    var s = svg('svg', { viewBox: '0 0 96 72', width: '112', height: '84', 'aria-hidden': 'true', focusable: 'false', 'class': 'pay-ico pay-ico-bad' + (soft ? ' soft' : '') });
    s.appendChild(svg('rect', { x: '6', y: '8', width: '84', height: '56', rx: '9', fill: '#FFF', stroke: soft ? '#6B6B6B' : '#B91C1C', 'stroke-width': '3', 'class': 'pay-card' }));
    s.appendChild(svg('rect', { x: '6', y: '18', width: '84', height: '9', fill: soft ? '#6B6B6B' : '#B91C1C', 'class': 'pay-stripe' }));
    s.appendChild(svg('circle', { cx: '36', cy: '43', r: '3.4', fill: '#0A0A0A' }));
    s.appendChild(svg('circle', { cx: '60', cy: '43', r: '3.4', fill: '#0A0A0A' }));
    s.appendChild(svg('path', { d: 'M35 56q13-11 26 0', fill: 'none', stroke: '#0A0A0A', 'stroke-width': '3', 'stroke-linecap': 'round' }));
    s.appendChild(svg('path', { d: 'M62 47q3 5 0 8q-3-3 0-8z', fill: '#4A90D9', 'class': 'pay-tear' }));
    if (!soft) s.appendChild(svg('path', { d: 'M54 8l-7 14 9 6-8 14 6 8', 'class': 'pay-crack', fill: 'none', stroke: '#B91C1C', 'stroke-width': '3', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
    return s;
  }
  function clockIcon() {
    var s = svg('svg', { viewBox: '0 0 64 64', width: '72', height: '72', 'aria-hidden': 'true', focusable: 'false', 'class': 'pay-ico pay-ico-pend' });
    s.appendChild(svg('circle', { cx: '32', cy: '32', r: '27', fill: '#FFF', stroke: '#F5C400', 'stroke-width': '5' }));
    s.appendChild(svg('path', { d: 'M32 17v16l10 6', fill: 'none', stroke: '#0A0A0A', 'stroke-width': '4', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
    return s;
  }
  function spinnerIcon() {
    var s = svg('svg', { viewBox: '0 0 50 50', width: '56', height: '56', 'aria-hidden': 'true', focusable: 'false', 'class': 'pay-ico pay-spin' });
    s.appendChild(svg('circle', { cx: '25', cy: '25', r: '20', fill: 'none', stroke: '#E4E4E4', 'stroke-width': '5' }));
    s.appendChild(svg('path', { d: 'M25 5a20 20 0 0 1 20 20', fill: 'none', stroke: '#F5C400', 'stroke-width': '5', 'stroke-linecap': 'round' }));
    return s;
  }

  // ---- confetti: own canvas, brand colours, stops itself after ~3s, removes itself ---------------
  P.confetti = function (host) {
    if (reduced()) return null;
    var c = document.createElement('canvas');
    c.className = 'pay-confetti'; c.setAttribute('aria-hidden', 'true');
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var W = window.innerWidth, H = window.innerHeight;
    c.width = Math.round(W * dpr); c.height = Math.round(H * dpr);
    host.appendChild(c);
    var ctx = c.getContext('2d');
    if (!ctx) { c.remove(); return null; }
    ctx.scale(dpr, dpr);
    var N = W < 500 ? 90 : 160, parts = [];
    for (var i = 0; i < N; i++) {
      var side = i % 2 ? 1 : -1;               // two bursts from the lower corners, then gravity
      var sp = 10 + Math.random() * 12;
      parts.push({ x: side > 0 ? W * 0.1 : W * 0.9, y: H * 0.9, vx: side * (1.5 + Math.random() * 7), vy: -sp,
        w: 6 + Math.random() * 6, h: 3 + Math.random() * 5, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4, col: COLORS[i % COLORS.length], circ: i % 5 === 0 });
    }
    var start = null, raf = 0, dead = false;
    function stop() { if (dead) return; dead = true; cancelAnimationFrame(raf); if (c.parentNode) c.parentNode.removeChild(c); }
    function tick(t) {
      if (dead) return;
      if (start === null) start = t;
      var el = t - start;
      if (el > CONFETTI_MS) return stop();
      ctx.clearRect(0, 0, W, H);
      var fade = el > CONFETTI_MS - 600 ? Math.max(0, (CONFETTI_MS - el) / 600) : 1;
      ctx.globalAlpha = fade;
      for (var j = 0; j < parts.length; j++) {
        var p = parts[j];
        p.vy += 0.32; p.vx *= 0.992; p.x += p.vx; p.y += p.vy; p.r += p.vr;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.col;
        if (p.circ) { ctx.beginPath(); ctx.arc(0, 0, p.w / 2.2, 0, 6.2832); ctx.fill(); } else ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      }
      raf = requestAnimationFrame(tick);
    }
    raf = requestAnimationFrame(tick);
    return { stop: stop };
  };

  // ---- the dialog --------------------------------------------------------------------------------
  var cur = null;   // { dlg, box, opener, confetti, onClose }

  function focusables(d) {
    return Array.prototype.filter.call(d.querySelectorAll('a[href],button:not([disabled]),[tabindex]:not([tabindex="-1"])'), function (n) { return !n.hidden && n.offsetParent !== null || n === document.activeElement; });
  }
  function close() {
    if (!cur) return;
    var c = cur; cur = null;
    if (c.confetti) c.confetti.stop();
    if (c.timer) clearTimeout(c.timer);
    if (c.dlg.open) c.dlg.close();
    if (c.dlg.parentNode) c.dlg.parentNode.removeChild(c.dlg);
    if (c.opener && c.opener.focus && document.contains(c.opener)) { try { c.opener.focus(); } catch (e) {} }
    if (c.onClose) c.onClose();
  }
  P.close = close;

  /** Open (or replace the content of) the popup. Returns the dialog box. kind: 'ok' | 'bad' | 'soft' | 'wait' | 'pend'. */
  function show(kind, o) {
    var first = !cur;
    if (first) {
      var dlg = document.createElement('dialog');
      dlg.className = 'pay-dialog';
      dlg.addEventListener('cancel', function (e) { e.preventDefault(); close(); });         // ESC
      dlg.addEventListener('keydown', function (e) {                                            // trap Tab inside
        if (e.key !== 'Tab') return;
        var f = focusables(dlg); if (!f.length) { e.preventDefault(); return; }
        var a = f[0], z = f[f.length - 1];
        if (e.shiftKey && (document.activeElement === a || document.activeElement === dlg)) { e.preventDefault(); z.focus(); }
        else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
      });
      cur = { dlg: dlg, opener: o.opener || document.activeElement, confetti: null, timer: 0, onClose: null };
      document.body.appendChild(dlg);
      dlg.showModal();
    }
    var d = cur.dlg;
    if (cur.confetti) { cur.confetti.stop(); cur.confetti = null; }
    d.textContent = '';
    d.setAttribute('aria-modal', 'true');
    d.setAttribute('role', kind === 'bad' || kind === 'soft' ? 'alertdialog' : 'dialog');
    var box = F.el('div', 'pay-box ' + (kind === 'bad' ? 'is-bad' : kind === 'soft' ? 'is-soft' : kind === 'ok' ? 'is-ok' : kind === 'pend' ? 'is-pend' : 'is-wait'));
    var art = F.el('div', 'pay-art');
    art.appendChild(kind === 'ok' ? successIcon() : kind === 'bad' ? failIcon(false) : kind === 'soft' ? failIcon(true) : kind === 'pend' ? clockIcon() : spinnerIcon());
    box.appendChild(art);
    var h = F.el('h2', 'pay-title', o.title); h.id = 'pay-title'; h.tabIndex = -1; box.appendChild(h);
    d.setAttribute('aria-labelledby', 'pay-title');
    var live = F.el('div', 'pay-body'); live.id = 'pay-body'; live.setAttribute('role', 'status'); live.setAttribute('aria-live', kind === 'bad' ? 'assertive' : 'polite');
    (o.lines || []).forEach(function (t) { live.appendChild(F.el('p', null, t)); });
    if (o.reason) { var rs = F.el('p', 'pay-reason'); rs.appendChild(F.el('b', null, 'Reason: ')); rs.appendChild(document.createTextNode(o.reason)); live.appendChild(rs); }
    box.appendChild(live);
    d.setAttribute('aria-describedby', 'pay-body');
    var acts = F.el('div', 'pay-actions');
    var primary = null;
    (o.buttons || []).forEach(function (b, i) {
      var n = b.href ? F.el('a', 'btn ' + (i === 0 ? 'yellow' : 'ghost'), b.label) : F.el('button', 'btn ' + (i === 0 ? 'yellow' : 'ghost'), b.label);
      if (b.href) n.href = b.href; else n.type = 'button';
      if (b.id) n.setAttribute('data-pay', b.id);
      n.addEventListener('click', function (e) { if (b.onClick) { if (b.href) e.preventDefault(); b.onClick(); } });
      acts.appendChild(n); if (i === 0) primary = n;
    });
    if (o.link) {
      var l = F.el('button', 'linkbtn pay-link', o.link.label); l.type = 'button'; l.addEventListener('click', o.link.onClick); acts.appendChild(l);
    }
    box.appendChild(acts);
    if (o.closeBtn !== false) {
      var x = F.el('button', 'pay-close', 'Close'); x.type = 'button'; x.setAttribute('data-pay', 'close'); x.addEventListener('click', close);
      box.appendChild(x);
    }
    d.appendChild(box);
    cur.box = box;
    cur.onClose = o.onClose || null;
    if (kind === 'ok') cur.confetti = P.confetti(d);
    (primary || h).focus();
    return box;
  }
  P._show = show;

  // ---- failure / cancelled -----------------------------------------------------------------------
  /**
   * opts: { variant: 'failed'|'cancelled', reason?: string (Razorpay error.description, shown as text only),
   *         onRetry?: fn (reopens checkout), retryHref?: string, kind? }
   */
  P.failure = function (opts) {
    var soft = opts.variant === 'cancelled';
    if (!opts.fromReturn) F.trackEvent('flow_checkout_returned', soft ? 'cancelled' : 'failed');
    var reason = typeof opts.reason === 'string' ? opts.reason.replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 200) : '';
    var retry = { label: 'Try again' };
    if (opts.onRetry) retry.onClick = function () { close(); opts.onRetry(); };
    else { retry.href = opts.retryHref || '/account/checkout.html?plan=' + (takeKindPeek() || 'year'); }
    show(soft ? 'soft' : 'bad', {
      title: soft ? 'Payment not completed' : 'Payment failed',
      lines: [
        soft ? 'The checkout was closed before the payment finished. Your report has not been unlocked.' : 'The payment did not go through. Your report has not been unlocked.',
        'If any amount was debited, it will show in your Razorpay payment receipt; contact us from the dashboard if it does not resolve.'
      ],
      reason: soft ? '' : reason,
      opener: opts.opener,
      buttons: [retry, { label: 'Back to pricing', href: '/account/pricing.html' }]
    });
    if (!soft && !reduced()) { var b = cur.box; b.classList.add('shake'); }
  };
  function takeKindPeek() { var k = ''; try { k = sessionStorage.getItem(KIND_KEY) || ''; } catch (e) {} return PLAN_NAME[k] ? k : ''; }

  // ---- success: confirm through the webhook-backed API, then celebrate ---------------------------
  function paidKey(me, kind) {
    var ot = Array.isArray(me.one_time) ? me.one_time : [];
    var e = me.entitlement;
    if (kind !== 'year' && kind !== 'month' && ot.length) return 'once:' + (ot[ot.length - 1].purchase_id || 'x');
    if (kind === 'once') return ot.length ? 'once:' + (ot[ot.length - 1].purchase_id || 'x') : '';
    if (e && e.active) return 'sub:' + (e.interval || '') + ':' + (e.first_charge_at || e.period_end || '');
    if (!kind && ot.length) return 'once:' + (ot[ot.length - 1].purchase_id || 'x');
    return '';
  }
  function planOf(me, kind) {
    if (PLAN_NAME[kind]) return kind;
    if (me.entitlement && me.entitlement.active) return me.entitlement.interval === 'annual' ? 'year' : 'month';
    return 'once';
  }
  function seen(key) { try { return (sessionStorage.getItem(SEEN_KEY) || '').split('|').indexOf(key) >= 0; } catch (e) { return false; } }
  function markSeen(key) { try { var a = (sessionStorage.getItem(SEEN_KEY) || '').split('|').filter(Boolean); a.push(key); sessionStorage.setItem(SEEN_KEY, a.slice(-8).join('|')); } catch (e) {} }
  function clearParam() { try { history.replaceState(null, '', location.pathname + (location.hash || '')); } catch (e) {} }

  /**
   * Called on /account/?checkout=success with the first /flow/me body.
   * cfg: { me, onConfirmed(me) (re-render the dashboard with the paid data), onHelp() (open the enquiry), toReport() }
   */
  P.returnSuccess = function (cfg) {
    var kind = takeKind();
    var tries = 0, stopped = false;
    function done() { stopped = true; clearParam(); }
    function celebrate(me) {
      var key = paidKey(me, kind);
      if (seen(key)) { done(); if (cfg.onConfirmed) cfg.onConfirmed(me); close(); return; }      // already celebrated this payment
      markSeen(key);
      done();
      try { sessionStorage.removeItem(KIND_KEY); } catch (e) {}
      if (cfg.onConfirmed) cfg.onConfirmed(me);
      var plan = planOf(me, kind);
      F.trackEvent('flow_checkout_returned', 'confirmed');
      show('ok', {
        title: 'Payment confirmed',
        lines: [plan === 'once' ? 'Your report is unlocked. You can now see how to fix each finding and download the signed PDF.' : 'Monitoring is active. Fixes, re-scans and the signed report are open.', 'Plan: ' + PLAN_NAME[plan]],
        buttons: [
          { label: 'View my report', onClick: function () { close(); if (cfg.toReport) cfg.toReport(); } },
          { label: 'Go to dashboard', onClick: function () { close(); window.scrollTo(0, 0); } }
        ]
      });
    }
    function giveUp() {
      done();
      F.trackEvent('flow_checkout_returned', 'unconfirmed');
      show('pend', {
        title: 'Payment received, access is being activated',
        lines: ['We have not had the confirmation from the payment provider yet. This usually takes under a minute, and access opens by itself once it arrives.'],
        buttons: [
          { label: 'Check again', id: 'again', onClick: function () { stopped = false; tries = 0; wait(); poll(); } },
          { label: 'Close', onClick: close }
        ],
        link: cfg.onHelp ? { label: 'Contact us from the dashboard', onClick: function () { close(); cfg.onHelp(); } } : null
      });
    }
    function wait() {
      show('wait', {
        title: 'Confirming your payment...',
        lines: ['Please keep this page open. This usually takes a few seconds.'],
        buttons: [], closeBtn: true,
        onClose: function () { stopped = true; }
      });
    }
    function poll() {
      if (stopped) return;
      F.call('GET', '/flow/me').then(function (r) {
        if (stopped) return;
        if (r.status === 401) { stopped = true; close(); F.clearSession(); location.href = '/account/'; return; }
        if (r.ok && paidKey(r.body, kind)) return celebrate(r.body);
        tries++;
        if (tries >= POLL_MAX) return giveUp();
        schedule();
      }).catch(function () { if (stopped) return; tries++; if (tries >= POLL_MAX) giveUp(); else schedule(); });
    }
    function schedule() { var t = setTimeout(poll, POLL_MS); if (cur) cur.timer = t; }
    // First look at the data we already have, then wait.
    if (paidKey(cfg.me, kind)) return celebrate(cfg.me);
    wait();
    schedule();
  };

  // ---- ?checkout= return handler (called by the dashboard after its first render) -----------------
  P.handleReturn = function (cfg) {
    var q = new URLSearchParams(location.search).get('checkout');
    if (q === 'success') return P.returnSuccess(cfg);
    if (q === 'failed' || q === 'cancelled') {
      clearParam();
      P.failure({ variant: q, fromReturn: true, retryHref: '/account/checkout.html?plan=' + (takeKindPeek() || 'year') });
    }
  };
})();
