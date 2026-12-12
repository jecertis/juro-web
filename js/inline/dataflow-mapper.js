// ---------- data (unchanged from source tool) ----------
const Q1 = [
  { id: "rag", ic: "\u{1F4AC}", h: "RAG / retrieval chatbot", p: "Answers from a knowledge base or vector store" },
  { id: "finetune", ic: "\u{1F527}", h: "Fine-tuned model", p: "You adapt a base model on your own or a client's data" },
  { id: "scratch", ic: "\u{1F9F1}", h: "Trained from scratch", p: "You build and train the model on collected data" },
  { id: "ondevice", ic: "\u{1F4F1}", h: "On-device / edge", p: "Inference or learning happens on the user's device" },
  { id: "scrape", ic: "\u{1F310}", h: "Trained on scraped / public data", p: "Data gathered from the open web or third parties" },
];
const Q2 = [
  { id: "users", ic: "\u{1F464}", h: "Directly from our users", p: "They gave it to us, with some form of consent" },
  { id: "client", ic: "\u{1F91D}", h: "From a client, on their behalf", p: "We process it; they own the relationship" },
  { id: "public", ic: "\u{1F50D}", h: "Public or scraped sources", p: "Open web, third-party datasets, purchased lists" },
  { id: "legacy", ic: "\u{1F5C4}", h: "Old / legacy datasets", p: "Collected before, purpose or consent unclear" },
];
const Q3 = [
  { id: "we", ic: "\u{1F3AF}", h: "We do", p: "We set the purpose and hold the data" },
  { id: "client", ic: "\u{1F4CB}", h: "Our client does", p: "We act on their instructions" },
  { id: "both", ic: "\u{1F501}", h: "Both, on different flows", p: "We're fiduciary for some data, processor for other" },
];

const state = { q1: null, q2: null, q3: null };

// role logic
function roleFor(stage) {
  // returns 'F', 'P', or 'both' based on q3 + stage
  if (state.q3 === "we") return "F";
  if (state.q3 === "client") return "P";
  // both
  if (stage === "collect" || stage === "deploy") return "both";
  return state.q1 === "finetune" ? "P" : "F";
}

// build the lifecycle stages relevant to the chosen system
function stagesFor() {
  const sys = state.q1;
  const base = [];

  // Collection (always)
  base.push({
    key: "collect", stage: "01 Collection",
    where: sourceWhere(),
    pets: sourcePets(),
    erasure: "Delete the source record and log it. This layer is the easy one.",
    verdict: ["easy", "Usually easy"],
  });

  if (sys === "scratch" || sys === "scrape") {
    base.push({
      key: "train", stage: "02 Training",
      where: "Personal data becomes <strong>encoded in the model weights</strong>. It may be memorised verbatim or spread across parameters. You can't see it or query it, but it's there.",
      pets: "<strong>Differential privacy</strong> to limit memorisation, <strong>anonymisation</strong> upstream, encryption and access logs on the training set.",
      erasure: "Hard. Deleting the source row does not un-train the model. Prefer designing so the model never learns identifiable data in the first place.",
      verdict: ["hard", "The hard one"],
    });
  }
  if (sys === "finetune") {
    base.push({
      key: "finetune", stage: "02 Fine-tuning",
      where: "Client or user data adapts the weights. Anything memorised <strong>travels with the model</strong> when handed over.",
      pets: "<strong>Isolation</strong> per engagement, <strong>minimisation</strong> (fine-tune on the least data needed), pseudonymise the dataset first.",
      erasure: "Split by role. Delete the raw dataset on completion. Memorised data in the weights is the hard part, and it becomes whoever holds the model's problem. Agree this in the contract before a request arrives.",
      verdict: ["hard", "The hard one"],
    });
  }
  if (sys === "rag") {
    base.push({
      key: "retrieval", stage: "02 Retrieval (RAG)",
      where: "Personal data is embedded into a <strong>vector store</strong> for retrieval. This is <strong>live personal data</strong>, not just training data, and it is directly deletable.",
      pets: "<strong>Pseudonymise before embedding</strong>, per-user access control on the vector store, log every retrieval, ground answers in non-personal sources where possible.",
      erasure: "Manageable. Delete the person's entries from the vector store and any retrieval cache. Because you retrieve rather than train on it, there's usually no weights problem, as long as you didn't also fine-tune on this data.",
      verdict: ["watch", "Deletable, if designed right"],
    });
  }
  if (sys === "ondevice") {
    base.push({
      key: "ondevice", stage: "02 On-device processing",
      where: "Raw data stays on the user's device. Only <strong>model updates or noised signals</strong> leave it, if anything does.",
      pets: "<strong>Federated learning</strong> so raw data never moves, <strong>differential privacy</strong> on the gradients, on-device inference.",
      erasure: "Often trivial centrally, because there's little or no identifiable data held server-side to delete. Confirm nothing identifiable was aggregated up.",
      verdict: ["easy", "Low exposure by design"],
    });
  }

  // Deployment (always)
  base.push({
    key: "deploy", stage: "03 Deployment",
    where: "User inputs and outputs flow through your system, and often through a <strong>model provider</strong> you don't control. Predictions and generated content about a person live here too.",
    pets: "<strong>Rights endpoints</strong> that actually work, processor contracts with your LLM provider (security, logging, retention, no secondary use), output filtering.",
    erasure: "Filter outputs going forward using generic rules, not a per-person blacklist. Confirm your model provider retains nothing under contract.",
    verdict: ["watch", "Contract-dependent"],
  });

  return base;
}

function sourceWhere() {
  switch (state.q2) {
    case "users": return "Identifiers, contact details, and whatever your users submit. <strong>Consent</strong> is your likely basis, so it must be specific, informed, and withdrawable.";
    case "client": return "The client's data, flowing through your system. You hold it but don't own the relationship. Your duties come through <strong>contract</strong>.";
    case "public": return "Scraped or purchased data. <strong>'Publicly available' is not the same as consented to.</strong> The exemption is narrow and being tightened globally.";
    case "legacy": return "Old data with <strong>unclear provenance or consent</strong>. Check permissions and lineage before any reuse. This is a common hidden liability.";
    default: return "Personal data enters your pipeline here.";
  }
}
function sourcePets() {
  switch (state.q2) {
    case "users": return "A <strong>consent record store</strong> (purpose, timestamp, notice version), a working withdrawal endpoint, granular per-purpose consent.";
    case "client": return "A <strong>processor contract</strong> with clear instructions, isolation from your other clients, security and breach-reporting obligations.";
    case "public": return "Provenance logging, <strong>minimisation</strong>, and a hard look at whether you have any lawful basis at all. When in doubt, don't ingest it.";
    case "legacy": return "<strong>Provenance and permissions audit</strong> before reuse. Fresh notice and consent if the original basis doesn't cover your new purpose.";
    default: return "Appropriate safeguards for the collection stage.";
  }
}

function takeawayFor() {
  const sys = state.q1;
  const q = "If a user asked you tomorrow to delete every trace of them, could you actually do it?";
  const list = [];
  if (sys === "scratch" || sys === "scrape") {
    list.push("Can you delete a person from your <strong>trained model</strong>, or only from the training set? If only the set, you have a real gap.");
    list.push("Should the next model version be trained on anonymised data so this problem disappears?");
  }
  if (sys === "finetune") {
    list.push("Who owns the erasure request once the fine-tuned model is handed over, you or the client? Is that in the contract?");
    list.push("Could you use retrieval instead of fine-tuning on personal data, to keep it deletable?");
  }
  if (sys === "rag") {
    list.push("Do you have a tested delete path for the <strong>vector store</strong>, not just the source database?");
    list.push("Have you accidentally fine-tuned on the same personal data, creating a weights problem behind the retrieval one?");
  }
  if (sys === "ondevice") {
    list.push("Have you confirmed nothing identifiable is aggregated server-side that would fall under an erasure request?");
    list.push("Is your differential-privacy budget documented and defensible?");
  }
  if (state.q2 === "public" || state.q2 === "legacy") {
    list.push("Do you have a <strong>lawful basis</strong> for the data you ingested, or are you relying on a 'public' exemption that may not hold?");
  }
  if (state.q3 === "both") {
    list.push("Have you mapped <strong>each data flow</strong> separately? You're fiduciary for some and processor for others, and the duties differ.");
  }
  list.push("Where's the weakest link in this map, and who on your team owns fixing it?");
  return { q, list };
}

const sysNames = {
  rag: "RAG / retrieval chatbot",
  finetune: "Fine-tuned model",
  scratch: "Model trained from scratch",
  ondevice: "On-device / edge system",
  scrape: "Model trained on scraped data",
};

// ---------- render ----------
function renderChoices(el, arr, key, nextBtn) {
  el.innerHTML = "";
  arr.forEach((c) => {
    const d = document.createElement("button");
    d.className = "choice" + (state[key] === c.id ? " sel" : "");
    d.type = "button";
    d.innerHTML = `<span class="ic">${c.ic}</span><span class="body"><h3>${c.h}</h3><p>${c.p}</p></span>`;
    d.onclick = () => {
      state[key] = c.id;
      renderChoices(el, arr, key, nextBtn);
      document.getElementById(nextBtn).disabled = false;
    };
    el.appendChild(d);
  });
}

function go(step) {
  document.querySelectorAll(".step").forEach((s) => s.classList.remove("active"));
  document.querySelector(`.step[data-step="${step}"]`).classList.add("active");
  document.getElementById("bar").style.width = (step / 4 * 100) + "%";
  window.scrollTo({ top: 0, behavior: "instant" });
  if (step === 1) renderChoices(document.getElementById("q1"), Q1, "q1", "n1");
  if (step === 2) renderChoices(document.getElementById("q2"), Q2, "q2", "n2");
  if (step === 3) renderChoices(document.getElementById("q3"), Q3, "q3", "n3");
}

function buildResult() {
  document.getElementById("sysName").textContent = sysNames[state.q1] || "Your system";
  const layers = stagesFor();
  const wrap = document.getElementById("layers");
  wrap.innerHTML = "";
  layers.forEach((L) => {
    const role = roleFor(L.key);
    const roleLabel = role === "F" ? "Fiduciary" : role === "P" ? "Processor" : "Both";
    const roleClass = role === "F" ? "" : role === "P" ? "proc" : "both";
    const card = document.createElement("div");
    card.className = "layer-card";
    card.innerHTML = `
      <div class="lc-head">
        <span class="stage">${L.stage}</span>
        <span class="role ${roleClass}" ${role === "both" ? 'data-b="F/P"' : ""}>${role === "both" ? "F / P" : roleLabel}</span>
      </div>
      <div class="lc-body">
        <div class="row"><div class="k mono">Where the data lives</div><div class="v">${L.where}</div></div>
        <div class="row"><div class="k mono">What to ship</div><div class="v">${L.pets}</div></div>
        <div class="row erasure"><div class="k mono">Erasure &nbsp;<span class="verdict-tag ${L.verdict[0]}">${L.verdict[1]}</span></div><div class="v">${L.erasure}</div></div>
      </div>`;
    wrap.appendChild(card);
  });
  const t = takeawayFor();
  document.getElementById("takeQ").textContent = t.q;
  const ul = document.getElementById("takeList");
  ul.innerHTML = "";
  t.list.forEach((li) => {
    const l = document.createElement("li");
    l.innerHTML = li;
    ul.appendChild(l);
  });
  // reset email capture UI in case this is a repeat run
  document.getElementById("dataFlowEmailForm").style.display = "";
  document.getElementById("dataFlowEmailSuccess").style.display = "none";
  document.getElementById("dataFlowEmailError").style.display = "none";
  go(4);
}

function restart() {
  state.q1 = state.q2 = state.q3 = null;
  document.getElementById("n1").disabled = true;
  document.getElementById("n2").disabled = true;
  document.getElementById("n3").disabled = true;
  go(0);
}

// ---------- email capture ----------
// This form only records a lead (POST /api/v1/leads writes a row to
// leads.ts's insertLead() — there is no mail-sending code in that path),
// so the copy promises nothing beyond "we've got your email," and success
// is still gated on a confirmed 2xx before showing that message. On
// failure (network error or non-2xx) we re-enable the form and show a
// retry prompt instead of silently claiming success. This matches the
// submitScanReport pattern in checklist.html: a checked response before
// any confirmation copy, not a fire-and-forget one.
async function submitDataFlowEmail(event) {
  event.preventDefault();
  const btn = event.target.querySelector('.ec-submit');
  const email = document.getElementById('dfEmail').value.trim();
  const name = document.getElementById('dfName').value.trim();
  if (!email) return;

  const errorEl = document.getElementById('dataFlowEmailError');
  errorEl.style.display = 'none';
  btn.disabled = true;
  btn.textContent = 'Sending…';

  const API_BASE = window.JURO_API_URL || 'http://localhost:3000';
  const q = new URLSearchParams(window.location.search);

  try {
    const res = await fetch(API_BASE + '/api/v1/leads', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify({
        email,
        name: name || undefined,
        source: 'dataflow-mapper',
        consent_version: '2026-04',
        referrer: document.referrer || undefined,
        utm_source: q.get('utm_source') || undefined,
        utm_medium: q.get('utm_medium') || undefined,
        utm_campaign: q.get('utm_campaign') || undefined,
      }),
    });
    if (!res.ok) throw new Error('non-2xx');
    document.getElementById('dataFlowEmailForm').style.display = 'none';
    document.getElementById('dataFlowEmailSuccess').style.display = 'block';
  } catch (_) {
    btn.disabled = false;
    btn.textContent = 'Notify me →';
    errorEl.style.display = 'block';
  }
}
