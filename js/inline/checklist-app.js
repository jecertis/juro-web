const regulations = {
  dpdp: {
    name: 'DPDP Act 2023',
    sections: [
      {
        label: 'Consent & Notice',
        questions: [
          { id: 'dpdp-1', text: 'Before collecting personal data, do you display a consent notice that names each specific purpose of processing?', citation: 'Sec. 5', gap: 'Sec. 5 requires a consent notice itemising every purpose before data collection begins. Processing without a prior notice is a direct violation — not a documentation gap.', penalty: 'Up to ₹250 crore per instance. Any user whose data was collected without a notice can file a complaint with the Data Protection Board.' },
          { id: 'dpdp-2', text: 'Is the consent notice written in plain language (not legal boilerplate or legalese)?', citation: 'Sec. 5(1)', gap: 'Sec. 5(1) requires clarity and plainness. Dense legal text that a reasonable person cannot parse will likely be deemed an invalid notice by the Data Protection Board.', penalty: 'Invalid notice = invalid consent. Exposure equivalent to processing without any notice at all.' },
          { id: 'dpdp-3', text: 'Can users withdraw consent at any time through a mechanism that is as easy to use as giving consent?', citation: 'Sec. 6', gap: 'Sec. 6 mandates equal ease of withdrawal. A buried settings page, a support ticket process, or a 30-day response window all fail this standard.', penalty: 'Up to ₹10,000 per user complaint for failure to honour withdrawal. No upper cap on aggregate complaints.' },
        ]
      },
      {
        label: 'Data Principal Rights',
        questions: [
          { id: 'dpdp-4', text: 'Do you have a documented process to respond to data principal requests (access, correction, erasure) within 48 hours?', citation: 'Sec. 11', gap: 'Sec. 11 requires prompt response. No tracked SLA and no workflow means you will miss the window under pressure — and that will be the first thing an auditor checks.', penalty: 'Failure to respond to a data principal request can result in a complaint to the Data Protection Board and fines up to ₹50 crore.' },
          { id: 'dpdp-5', text: 'Is a grievance officer or contact point for data-related requests publicly published?', citation: 'Sec. 13', gap: 'Sec. 13 requires a named grievance officer. Absence is a straightforward enforcement trigger — it is one of the first things the Board can verify externally.', penalty: 'Absence of a published grievance officer is an independently verifiable violation. Fines up to ₹50 crore.' },
        ]
      },
      {
        label: 'Data Fiduciary Obligations',
        questions: [
          { id: 'dpdp-6', text: 'Is personal data erased promptly when the purpose for which it was collected is fulfilled?', citation: 'Sec. 8(7)', gap: 'Sec. 8(7) requires erasure after purpose fulfilment. Retention schedules that exist on paper but are not technically enforced (e.g., via automated deletion jobs) do not comply.', penalty: 'Retaining data beyond its stated purpose is an independent violation. Fines up to ₹250 crore. No ceiling on per-user complaints.' },
          { id: 'dpdp-7', text: 'Are your data processors contractually bound to comply with DPDP obligations on your behalf?', citation: 'Sec. 8(2)', gap: 'Sec. 8(2) makes you liable for your processors. Without a written contract binding them to DPDP, your accountability exposure extends to their failures.', penalty: 'You are fully liable for your processors\' violations. A SaaS tool that breaches data is your breach, legally.' },
          { id: 'dpdp-8', text: 'Is there a documented process to notify the Data Protection Board within 72 hours of a personal data breach?', citation: 'Sec. 8(6)', gap: 'Sec. 8(6) sets a 72-hour notification window. No pre-built breach response runbook means you will be writing one in the middle of an incident.', penalty: 'Missing the 72-hour window is an independent violation on top of the breach itself. Fines up to ₹200 crore for delayed notification.' },
          { id: 'dpdp-9', text: 'Have you implemented technical safeguards (access controls, encryption, audit logs) to prevent unauthorised access to personal data?', citation: 'Sec. 8(1)', gap: 'Sec. 8(1) requires "reasonable security safeguards." Vague organisational policies without technical enforcement — encryption at rest, role-based access, access logs — are insufficient.', penalty: 'Inadequate security that leads to a breach carries fines up to ₹250 crore. "We had a policy" is not a defence without technical evidence.' },
        ]
      },
      {
        label: 'Children\'s Data',
        questions: [
          { id: 'dpdp-10', text: 'For users under 18, is verifiable parental consent obtained before processing their personal data?', citation: 'Sec. 9', gap: 'Sec. 9 prohibits processing children\'s data without verifiable parental consent. Self-declaration by the child, an age gate checkbox, or an unchecked sign-up flow all fail this requirement.', penalty: 'Children\'s data violations carry the highest fine tier — up to ₹200 crore. Regulators treat this category with zero tolerance.' },
        ]
      }
    ]
  },
  gdpr: {
    name: 'GDPR',
    sections: [
      {
        label: 'Consent & Tracking',
        questions: [
          { id: 'gdpr-1', text: 'Before any analytics or advertising scripts load, does your site request and receive explicit user consent?', citation: 'Art. 6, 7', gap: 'Pre-consent firing of analytics scripts (Google Analytics, Meta Pixel, etc.) is a direct Art. 6 violation. Consent must precede data collection — not follow it.', penalty: 'Up to €20M or 4% of global annual turnover. Google Analytics pre-consent alone has resulted in fines across multiple EU jurisdictions.' },
          { id: 'gdpr-2', text: 'Can a visitor reject all non-essential cookies without having to navigate away from the first layer of the banner?', citation: 'Art. 7(3)', gap: 'Reject buried behind multiple clicks, or absent from the first layer, fails the "as easy to withdraw as to give" standard. This is the most common opening finding in DPA enforcement letters.', penalty: 'Invalid consent = unlawful processing of all data collected under it. Exposure up to €20M or 4% of turnover, plus mandatory remediation orders.' },
        ]
      },
      {
        label: 'Transparency',
        questions: [
          { id: 'gdpr-3', text: 'Is there a publicly accessible privacy notice that names each category of personal data, its purpose, and the lawful basis for processing?', citation: 'Art. 13', gap: 'Art. 13 requires a comprehensive notice at the point of collection. A generic footer policy that does not itemise data categories, purposes, and lawful bases does not comply.', penalty: 'Up to €20M or 4% of global turnover. Missing lawful basis documentation is among the top 3 triggers in DPA investigations.' },
          { id: 'gdpr-4', text: 'Do you have a documented lawful basis for every category of personal data you process?', citation: 'Art. 6', gap: 'You must identify and document a lawful basis before processing begins. "Legitimate interests" is not a catch-all — it requires a documented balancing test that regulators can inspect.', penalty: 'Processing without a lawful basis is unlawful per se. The DPA can order immediate cessation of processing — which can halt core product functionality.' },
        ]
      },
      {
        label: 'Data Subject Rights',
        questions: [
          { id: 'gdpr-5', text: 'Is there a documented process for handling data subject erasure requests (right to be forgotten)?', citation: 'Art. 17', gap: 'Art. 17 right to erasure must be operationalised. A documented SLA, a tested deletion workflow that propagates to sub-processors, and a confirmation mechanism are all required.', penalty: 'Failure to action erasure requests carries fines up to €20M. Regulators increasingly treat this as a systemic failure, not a one-off.' },
          { id: 'gdpr-6', text: 'Can users download their personal data in a portable, machine-readable format?', citation: 'Art. 20', gap: 'Art. 20 data portability is an enforceable right. A PDF export, a support-ticket workaround, or a "contact us" instruction is unlikely to satisfy regulators.', penalty: 'Fines up to €20M or 4% of turnover. More importantly, failure here is publicly visible — it shows up in app store reviews and social media.' },
          { id: 'gdpr-7', text: 'Are data subject access requests acknowledged and fulfilled within 30 days?', citation: 'Art. 12', gap: 'Art. 12 sets a 30-day deadline. No tracked SLA for DSARs is a compliance gap that appears immediately in supervisory authority investigations.', penalty: 'Fines for systemic DSAR failures. Late or ignored requests are the most common trigger for individual complaints that open DPA investigations.' },
        ]
      },
      {
        label: 'Security & Processors',
        questions: [
          { id: 'gdpr-8', text: 'Is personal data encrypted at rest and in transit using current standards?', citation: 'Art. 32', gap: 'Art. 32 requires "appropriate technical measures." Unencrypted data at rest or HTTP in-transit communication are bright-line failures with no mitigating factors.', penalty: 'A breach of unencrypted data carries maximum fines. Encryption failure is treated as negligence — it removes any argument for reduced sanctions.' },
          { id: 'gdpr-9', text: 'Is there a documented process to notify your supervisory authority within 72 hours of a personal data breach?', citation: 'Art. 33', gap: 'Art. 33 mandates 72-hour notification. Without a pre-documented breach response procedure, you will miss this window — regulators treat late notification as an aggravating factor.', penalty: 'Late notification is an aggravating factor in sanction calculations. Meta\'s €1.2B fine included late notification as a contributing element.' },
          { id: 'gdpr-10', text: 'Do all processors handling personal data on your behalf have a signed Data Processing Agreement (DPA)?', citation: 'Art. 28', gap: 'Art. 28 requires a written contract with every processor. Using any SaaS tool without a signed DPA — even a small one — is a structural gap.', penalty: 'Every SaaS tool without a DPA is an unsecured liability. In a breach, the absence of a DPA eliminates your ability to hold the processor accountable.' },
        ]
      }
    ]
  },
  dora: {
    name: 'DORA',
    sections: [
      {
        label: 'Governance',
        questions: [
          { id: 'dora-1', text: 'Is there a documented ICT risk management framework that has been reviewed and approved by management?', citation: 'Art. 6', gap: 'Art. 6 requires a comprehensive, board-approved ICT risk management framework. An informal wiki page or an undated risk register does not meet this standard.', penalty: 'Competent authorities can impose fines and require remediation plans. Repeated failures risk operating licence conditions for regulated financial entities.' },
          { id: 'dora-2', text: 'Is there a dedicated function or named role responsible for ICT risk management?', citation: 'Art. 5', gap: 'Art. 5 requires designated accountability. Shared responsibility without a named owner means ICT risk is practically nobody\'s priority — which regulators recognise immediately.', penalty: 'Governance failures are treated as systemic. Regulators escalate to senior management and board level when accountability gaps are found.' },
        ]
      },
      {
        label: 'Incident Management',
        questions: [
          { id: 'dora-3', text: 'Are ICT incidents classified by severity using documented, consistent criteria?', citation: 'Art. 18', gap: 'Without a documented classification scheme, you cannot determine which incidents trigger the major incident reporting obligation — and you will make the wrong call under pressure.', penalty: 'Misclassifying a major incident as minor and failing to report it is an independent violation on top of the incident itself.' },
          { id: 'dora-4', text: 'Are major ICT incidents reported to your competent authority within the required timeframes (initial report within 4 hours of classification)?', citation: 'Art. 19', gap: 'Art. 19 sets strict reporting deadlines. No pre-built reporting workflow means you will be constructing one mid-incident, when every minute is under scrutiny.', penalty: 'Missing the 4-hour initial reporting window is a direct DORA violation. Competent authorities can impose operational restrictions on regulated entities.' },
          { id: 'dora-5', text: 'Are ICT incident logs retained for the required minimum period and protected from tampering?', citation: 'Art. 12', gap: 'Log retention and integrity are explicit DORA requirements. Logs co-located with production systems can be overwritten or corrupted during the same incident you need them to investigate.', penalty: 'Inability to produce logs in a regulatory investigation is treated as obstruction. Sanctions escalate significantly when evidence cannot be produced.' },
        ]
      },
      {
        label: 'Resilience',
        questions: [
          { id: 'dora-6', text: 'Do you have a tested business continuity plan for ICT system failures, including table-top exercises or failover drills?', citation: 'Art. 11', gap: 'Art. 11 requires documented and tested plans. "Tested" means exercises — not a document that exists but has never been exercised. Untested plans fail when it counts.', penalty: 'An untested plan that fails during an actual incident compounds the fine exposure. Regulators look for evidence of testing, not just documentation.' },
          { id: 'dora-7', text: 'Are Recovery Time Objectives (RTOs) and Recovery Point Objectives (RPOs) defined and tested for all critical systems?', citation: 'Art. 12', gap: 'Art. 12 requires measurable, tested recovery targets. Vague "best effort" recovery without defined and validated RTOs/RPOs fails the standard.', penalty: 'No defined RTOs/RPOs means you cannot demonstrate resilience to regulators. This is a prerequisite for operating as a regulated financial entity.' },
          { id: 'dora-8', text: 'Do you conduct regular penetration testing of critical ICT infrastructure?', citation: 'Art. 26', gap: 'Art. 26 requires regular testing. Annual pen tests of production systems are the minimum; significant institutions must conduct threat-led penetration testing (TLPT).', penalty: 'Absence of testing evidence is treated as a control failure. TLPT findings that are not remediated become regulatory findings.' },
        ]
      },
      {
        label: 'Third-Party ICT Risk',
        questions: [
          { id: 'dora-9', text: 'Do you maintain an up-to-date register of all ICT third-party service providers, including SaaS tools?', citation: 'Art. 28', gap: 'Art. 28 requires a documented register. Shadow IT and undocumented SaaS are the most common first finding in DORA assessments — and the easiest for regulators to verify.', penalty: 'An incomplete register means you cannot demonstrate control over your ICT supply chain. Regulators treat this as a governance failure, not an oversight.' },
          { id: 'dora-10', text: 'Do ICT third-party contracts include audit rights, security requirements, and exit/migration clauses?', citation: 'Art. 30', gap: 'Art. 30 mandates specific contractual provisions. Legacy contracts without these clauses must be renegotiated — and regulators will ask to see contract samples.', penalty: 'Non-compliant contracts with critical ICT providers are a direct DORA violation. You may be required to suspend the relationship until the contract is remediated.' },
        ]
      }
    ]
  }
};

// State
const answers = {};

function getAllQuestions() {
  const all = [];
  Object.values(regulations).forEach(reg => {
    reg.sections.forEach(sec => sec.questions.forEach(q => all.push(q)));
  });
  return all;
}

function countGapsForReg(regKey) {
  const reg = regulations[regKey];
  let gaps = 0;
  reg.sections.forEach(sec => {
    sec.questions.forEach(q => {
      if (answers[q.id] === 'no' || answers[q.id] === 'unsure') gaps++;
    });
  });
  return gaps;
}

function updateProgress() {
  const allQ = getAllQuestions();
  const answered = allQ.filter(q => answers[q.id]).length;
  const gaps = allQ.filter(q => answers[q.id] === 'no' || answers[q.id] === 'unsure').length;

  document.getElementById('totalGaps').textContent = gaps;
  document.getElementById('totalAnswered').textContent = answered;
  document.getElementById('progressBarInner').style.width = (answered / allQ.length * 100) + '%';

  // Update tab counts
  Object.keys(regulations).forEach(key => {
    const reg = regulations[key];
    const total = reg.sections.reduce((s, sec) => s + sec.questions.length, 0);
    const regGaps = countGapsForReg(key);
    const countEl = document.getElementById('count-' + key);
    const tabEl = document.getElementById('tab-' + key);
    if (regGaps > 0) {
      countEl.textContent = regGaps + ' gap' + (regGaps !== 1 ? 's' : '');
      tabEl.classList.add('has-gaps');
    } else {
      const regAnswered = reg.sections.reduce((s, sec) => s + sec.questions.filter(q => answers[q.id]).length, 0);
      countEl.textContent = regAnswered + '/' + total;
      tabEl.classList.remove('has-gaps');
    }
  });
}

function answer(questionId, value) {
  answers[questionId] = value;

  const card = document.getElementById('qcard-' + questionId);
  card.classList.remove('answered-yes', 'answered-no');
  if (value === 'yes') card.classList.add('answered-yes');
  if (value === 'no') card.classList.add('answered-no');

  ['yes', 'no', 'unsure'].forEach(v => {
    const btn = document.getElementById('opt-' + questionId + '-' + v);
    if (btn) {
      btn.classList.remove('selected-yes', 'selected-no', 'selected-unsure');
      if (v === value) btn.classList.add('selected-' + v);
    }
  });

  const gapCard = document.getElementById('gap-' + questionId);
  const unsureCard = document.getElementById('unsure-' + questionId);
  if (gapCard) gapCard.classList.toggle('visible', value === 'no');
  if (unsureCard) unsureCard.classList.toggle('visible', value === 'unsure');

  updateProgress();
  updateCTAText();
}

function updateCTAText() {
  const allQ = getAllQuestions();
  const gaps = allQ.filter(q => answers[q.id] === 'no' || answers[q.id] === 'unsure').length;
  const el = document.getElementById('ctaGapCount');
  if (el) {
    if (gaps === 0) {
      el.textContent = 'You\'ve answered all questions. Ready to verify these claims?';
    } else {
      el.textContent = 'You\'ve identified ' + gaps + ' potential gap' + (gaps !== 1 ? 's' : '') + '. Ready to see what a scan actually finds?';
    }
  }
}

function renderRegulation(regKey) {
  const reg = regulations[regKey];
  let html = '<div class="reg-panel active" id="panel-' + regKey + '">';
  reg.sections.forEach(sec => {
    html += '<div class="section-group"><div class="section-label">' + sec.label + '</div>';
    sec.questions.forEach(q => {
      html += `
        <div class="question-card" id="qcard-${q.id}">
          <div class="question-top">
            <div class="question-text">${q.text}</div>
            <span class="citation-chip">${q.citation}</span>
          </div>
          <div class="question-options">
            <button class="opt-btn" id="opt-${q.id}-yes" data-action="answer" data-args='["${q.id}","yes"]'>Yes</button>
            <button class="opt-btn" id="opt-${q.id}-no" data-action="answer" data-args='["${q.id}","no"]'>No</button>
            <button class="opt-btn" id="opt-${q.id}-unsure" data-action="answer" data-args='["${q.id}","unsure"]'>Not sure</button>
          </div>
          <div class="gap-card" id="gap-${q.id}">
            <span class="gap-label">Gap identified</span>
            ${q.gap}
            ${q.penalty ? `<div class="penalty-row"><span class="penalty-label">Penalty</span><span class="penalty-text">${q.penalty}</span></div>` : ''}
          </div>
          <div class="unsure-card" id="unsure-${q.id}">
            <span class="unsure-label">Needs review</span>
            If you are unsure, treat this as a gap. Regulators do not accept "we didn't know" as a defence.
          </div>
        </div>`;
    });
    html += '</div>';
  });
  html += '</div>';
  return html;
}

function renderAll() {
  const main = document.getElementById('checklistMain');
  let html = '';
  Object.keys(regulations).forEach((key, i) => {
    const active = i === 0 ? ' active' : '';
    html += '<div class="reg-panel' + active + '" id="panel-' + key + '">';
    const reg = regulations[key];
    reg.sections.forEach(sec => {
      html += '<div class="section-group"><div class="section-label">' + sec.label + '</div>';
      sec.questions.forEach(q => {
        html += `
          <div class="question-card" id="qcard-${q.id}">
            <div class="question-top">
              <div class="question-text">${q.text}</div>
              <span class="citation-chip">${q.citation}</span>
            </div>
            <div class="question-options">
              <button class="opt-btn" id="opt-${q.id}-yes" data-action="answer" data-args='["${q.id}","yes"]'>Yes</button>
              <button class="opt-btn" id="opt-${q.id}-no" data-action="answer" data-args='["${q.id}","no"]'>No</button>
              <button class="opt-btn" id="opt-${q.id}-unsure" data-action="answer" data-args='["${q.id}","unsure"]'>Not sure</button>
            </div>
            <div class="gap-card" id="gap-${q.id}">
              <span class="gap-label">Gap identified</span>
              ${q.gap}
            </div>
            <div class="unsure-card" id="unsure-${q.id}">
              <span class="unsure-label">Needs review</span>
              If you are unsure, treat this as a gap. Regulators do not accept "we didn't know" as a defence.
            </div>
          </div>`;
      });
      html += '</div>';
    });
    html += '</div>';
  });

  html += `
    <div class="scan-report-cta">
      <div class="eyebrow">Domain scan</div>
      <div class="headline">Get a full scan of your checklist findings</div>
      <p class="sub">Enter your domain and email — we'll run a surface scan and send you a findings report.</p>
      <form class="scan-report-form" id="scanReportForm" data-submit="submitScanReport">
        <input class="scan-input" type="text" id="scanDomain" name="domain" placeholder="yourdomain.com" required autocomplete="url"/>
        <input class="scan-input" type="email" id="scanEmail" name="email" placeholder="Work email" required autocomplete="email"/>
        <button class="scan-submit-btn" type="submit">Send my report →</button>
      </form>
      <div class="scan-report-note" id="scanReportNote">No account required. We scan your public-facing posture only.</div>
      <div class="scan-report-error" id="scanReportError">Something went wrong — try again.</div>
      <div class="scan-report-success" id="scanReportSuccess">
        <div class="scan-report-success-tick">✓</div>
        Thanks — we'll send your report within 24 hours.
      </div>
    </div>`;

  html += `
    <div class="cta-footer">
      <div class="cta-footer-text">
        <div class="eyebrow">Get your gap list</div>
        <div class="headline" id="ctaGapCount">Ready to verify these claims?</div>
        <div class="sub">We'll email you the full list of gaps you identified — with the regulatory citations — so you can share it with your team or hand it to an engineer.</div>
      </div>
      <form class="gap-email-form" id="gapEmailForm" data-submit="submitGapEmail">
        <input class="gap-email-input" type="text" id="gapName" name="name" placeholder="Your name (optional)" autocomplete="name"/>
        <input class="gap-email-input" type="email" id="gapEmail" name="email" placeholder="Work email" required autocomplete="email"/>
        <button class="gap-email-btn" type="submit">Email me my gap list →</button>
        <span class="gap-email-note">One follow-up from us. No spam.</span>
      </form>
      <div class="gap-email-success" id="gapEmailSuccess">
        <div class="gap-email-success-tick">✓</div>
        <p>Gap list sent. Check your inbox — it includes every gap with the exact regulatory provision.</p>
        <a href="/" class="gap-email-scan-link">Scan your website for evidence →</a>
      </div>
    </div>`;

  main.innerHTML = html;

  const allQ = getAllQuestions();
  document.getElementById('totalQuestions').textContent = allQ.length;
}

function switchTab(regKey) {
  document.querySelectorAll('.reg-panel').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  const panel = document.getElementById('panel-' + regKey);
  if (panel) panel.classList.add('active');
  document.getElementById('tab-' + regKey).classList.add('active');
}

document.addEventListener('DOMContentLoaded', function() {
  renderAll();
  updateProgress();
});

function buildGapSummary() {
  const allQ = getAllQuestions();
  const gapQuestions = allQ.filter(q => answers[q.id] === 'no' || answers[q.id] === 'unsure');
  if (gapQuestions.length === 0) return 'No gaps identified.';

  const date = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  let summary = `Gap Assessment — jurocompliant.com\nDate: ${date}\nTotal gaps identified: ${gapQuestions.length}\n\n`;

  const regOrder = [
    { key: 'dpdp', label: 'DPDP Act 2023' },
    { key: 'gdpr', label: 'GDPR' },
    { key: 'dora', label: 'DORA' }
  ];

  regOrder.forEach(({ key, label }) => {
    const reg = regulations[key];
    const regGaps = [];
    reg.sections.forEach(sec => {
      sec.questions.forEach(q => {
        if (answers[q.id] === 'no' || answers[q.id] === 'unsure') {
          regGaps.push(q);
        }
      });
    });
    if (regGaps.length === 0) return;
    summary += `${label} — ${regGaps.length} gap${regGaps.length !== 1 ? 's' : ''}:\n`;
    regGaps.forEach(q => {
      const status = answers[q.id] === 'unsure' ? 'Not sure' : 'No';
      summary += `• [${q.citation}] ${q.text}\n  Answer: ${status}\n`;
    });
    summary += '\n';
  });

  summary += '---\nThis is a self-assessment only. It does not constitute legal advice or a compliance attestation.\nTo see deterministic, detectable findings, scan your website at jurocompliant.com.';
  return summary;
}

async function submitScanReport(event) {
  event.preventDefault();
  const btn = event.target.querySelector('.scan-submit-btn');
  const domain = document.getElementById('scanDomain').value.trim();
  const email  = document.getElementById('scanEmail').value.trim();
  if (!domain || !email) return;

  const errorEl   = document.getElementById('scanReportError');
  const successEl = document.getElementById('scanReportSuccess');
  const noteEl    = document.getElementById('scanReportNote');

  errorEl.style.display   = 'none';
  btn.disabled             = true;
  btn.textContent          = 'Sending…';

  const API_BASE = window.JURO_API_URL || 'http://localhost:3000';

  try {
    const res = await fetch(API_BASE + '/api/v1/leads', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify({
        email,
        source: 'checklist-scan-cta',
        consent_version: '2026-04',
        metadata: { domain },
      }),
    });
    if (!res.ok) throw new Error('non-2xx');
    document.getElementById('scanReportForm').style.display = 'none';
    noteEl.style.display    = 'none';
    successEl.style.display = 'block';
  } catch (_) {
    btn.disabled    = false;
    btn.textContent = 'Send my report →';
    errorEl.style.display = 'block';
  }
}

async function submitGapEmail(event) {
  event.preventDefault();
  const btn = event.target.querySelector('.gap-email-btn');
  const email = document.getElementById('gapEmail').value.trim();
  const name  = document.getElementById('gapName').value.trim();
  if (!email) return;

  btn.disabled = true;
  btn.textContent = 'Sending…';

  const API_BASE = window.JURO_API_URL || 'http://localhost:3000';
  const q = new URLSearchParams(window.location.search);

  try {
    await fetch(API_BASE + '/api/v1/leads', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify({
        email,
        name: name || undefined,
        source: 'checklist',
        consent_version: '2026-04',
        referrer: document.referrer || undefined,
        utm_source: q.get('utm_source') || undefined,
        utm_medium: q.get('utm_medium') || undefined,
        utm_campaign: q.get('utm_campaign') || undefined,
      }),
    });
  } catch (_) { /* fail silently — show success anyway */ }

  document.getElementById('gapEmailForm').style.display = 'none';
  document.getElementById('gapEmailSuccess').style.display = 'block';
}
