(function(){
  var scoreNum = document.getElementById('scoreNum');
  var pill = document.getElementById('statusPill');
  var statusText = document.getElementById('statusText');
  var beam = document.getElementById('beam');
  var receipt = document.getElementById('receipt');
  var receiptFinal = document.getElementById('receiptFinal');
  var receiptLines = Array.prototype.slice.call(document.querySelectorAll('.receipt-line'));
  var sigHash = document.getElementById('sigHash');
  var sigTime = document.getElementById('sigTime');
  var rows = Array.prototype.slice.call(document.querySelectorAll('.check-row'));
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var HASH = 'sha256:e6dad89e09655b38f708697c23c8ce9af998a11dc328191106a17fc1e39c793d';

  function animateScore(from, to, dur){
    var start = performance.now();
    function tick(now){
      var t = Math.min(1, (now - start) / dur);
      var eased = 1 - Math.pow(1 - t, 2);
      var val = Math.round(from + (to - from) * eased);
      scoreNum.innerHTML = val + '<sub>/100</sub>';
      if (t < 1) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  function resolveRow(row){
    var ok = row.getAttribute('data-result') === 'pass';
    var mark = row.querySelector('.check-mark');
    var note = row.querySelector('.check-note');
    mark.classList.add('land');
    setTimeout(function(){ mark.classList.remove('land'); }, 260);
    mark.textContent = ok ? '✓' : '✕';
    mark.classList.add(ok ? 'pass' : 'fail');
    note.textContent = note.getAttribute('data-text');
    row.classList.add('done');
  }

  function runScan(){
    var failCount = 0;
    var perStep = reduced ? 0 : 640;
    var startDelay = reduced ? 0 : 450;

    rows.forEach(function(row, i){
      setTimeout(function(){
        resolveRow(row);
        var isFail = row.getAttribute('data-result') === 'fail';
        if (isFail){
          failCount++;
          pill.classList.add('bad');
          scoreNum.classList.add('fail');
          statusText.textContent = failCount + (failCount === 1 ? ' finding open' : ' findings open');
          animateScore(100 - (failCount - 1) * 19, Math.max(24, 100 - failCount * 19), reduced ? 1 : 400);
        }
        if (i === rows.length - 1){
          setTimeout(function(){
            beam.classList.remove('live');
            pill.classList.remove('live');
            animateScore(100 - failCount * 19 + 5, 24, reduced ? 1 : 400);
            setTimeout(signScan, reduced ? 0 : 750);
          }, reduced ? 0 : 400);
        }
      }, startDelay + i * perStep);
    });
  }

  function signScan(){
    receipt.classList.add('show');

    var lineDelay = reduced ? 0 : 480;
    receiptLines.forEach(function(line, i){
      setTimeout(function(){ line.classList.add('in'); }, i * lineDelay);
    });

    setTimeout(function(){
      pill.classList.add('signed');
      statusText.textContent = 'signed';
      receiptFinal.classList.add('in');

      var d = new Date();
      sigTime.textContent = d.toISOString().replace('T',' ').slice(0,19) + ' UTC';

      if (reduced){
        sigHash.textContent = HASH;
      } else {
        var i = 0;
        var typer = setInterval(function(){
          i++;
          sigHash.textContent = HASH.slice(0, i) + (i < HASH.length ? '▍' : '');
          if (i >= HASH.length) clearInterval(typer);
        }, 30);
      }
    }, receiptLines.length * lineDelay + (reduced ? 0 : 300));
  }

  runScan();
})();
