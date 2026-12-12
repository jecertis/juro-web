  // Directory listing render (BL-MKT-099 display feature, 2026-08-29).
  // Reverses the 2026-08-28 "do not build display right now" call --
  // founder-approved 2026-08-29 because outreach drafts to DPO/legal firms
  // were blocked waiting for a real render path to point them at.
  //
  // Data source: /data/directory-listings.json, a flat JSON array. This is a
  // static site (GitHub Pages, no backend/DB) -- adding an approved firm is a
  // one-line PR against that file, not an admin panel. Schema per entry:
  //   {
  //     "id": "kebab-case-slug",           // stable, used only as a DOM key
  //     "name": "Firm Name",               // required
  //     "category": "dpo|audit|regtech|legal",  // required, see CATEGORY_LABELS
  //     "description": "One-line practice description (self-reported).",
  //     "logoUrl": "/directory-logos/firm-slug.svg", // optional; omit/null -> initials fallback
  //     "website": "https://firm.example",  // optional; renders the name as a link if present
  //     "approvedDate": "2026-08-29"        // optional, for the founder's own record-keeping
  //   }
  // Entries are only ever added here after the founder has approved a firm's
  // submission by email -- never auto-published from the intake form. No
  // entry currently ships (file is `[]`): zero submissions have been
  // approved as of 2026-08-29, so the empty state below is accurate, not a
  // placeholder.
  //
  // Note for whenever the first real entry lands: this script also rewrites
  // #directoryPostSub away from "No listings yet" once the array is
  // non-empty, but FAQ #2 ("Why is the directory empty right now?", both the
  // visible answer and its FAQPage JSON-LD twin near the top of this file)
  // is intentionally NOT auto-updated -- that copy needs a human edit once
  // there's something real to say instead, and silently rewriting FAQ copy
  // client-side would desync it from its JSON-LD counterpart.
  (function () {
    var emptyEl = document.getElementById('directoryEmpty');
    var gridEl = document.getElementById('directoryGrid');
    var subEl = document.getElementById('directoryPostSub');
    if (!emptyEl || !gridEl) return;

    var CATEGORY_LABELS = {
      dpo: 'DPO-as-a-service',
      audit: 'Audit & attestation',
      regtech: 'RegTech',
      legal: 'Legal / Advisory'
    };

    function initials(name) {
      return String(name || '')
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map(function (w) { return w.charAt(0); })
        .join('')
        .toUpperCase();
    }

    // Only ever set href/src from a value that looks like an https URL or a
    // site-relative path -- rejects `javascript:` and similar. Returns null
    // (caller should then omit the attribute) rather than an empty string.
    function safeUrl(value) {
      var v = String(value || '').trim();
      if (/^https:\/\//i.test(v) || /^\//.test(v)) return v;
      return null;
    }

    function renderCard(listing) {
      var card = document.createElement('div');
      card.className = 'directory-card';

      var logoUrl = safeUrl(listing.logoUrl);
      if (logoUrl) {
        var img = document.createElement('img');
        img.className = 'directory-card-logo';
        img.loading = 'lazy';
        img.width = 48;
        img.height = 48;
        img.alt = '';
        img.setAttribute('src', logoUrl);
        card.appendChild(img);
      } else {
        var fallback = document.createElement('div');
        fallback.className = 'directory-card-logo directory-card-logo-fallback';
        fallback.setAttribute('aria-hidden', 'true');
        fallback.textContent = initials(listing.name);
        card.appendChild(fallback);
      }

      var body = document.createElement('div');
      body.className = 'directory-card-body';

      var nameEl = document.createElement('div');
      nameEl.className = 'directory-card-name';
      var siteUrl = safeUrl(listing.website);
      if (siteUrl) {
        var link = document.createElement('a');
        link.setAttribute('href', siteUrl);
        link.target = '_blank';
        link.rel = 'noopener noreferrer nofollow';
        link.textContent = listing.name || '';
        nameEl.appendChild(link);
      } else {
        nameEl.textContent = listing.name || '';
      }
      body.appendChild(nameEl);

      var categoryEl = document.createElement('div');
      categoryEl.className = 'directory-card-category';
      categoryEl.textContent = CATEGORY_LABELS[listing.category] || 'Other';
      body.appendChild(categoryEl);

      if (listing.description) {
        var descEl = document.createElement('p');
        descEl.className = 'directory-card-desc';
        descEl.textContent = listing.description;
        body.appendChild(descEl);
      }

      var disclaimerEl = document.createElement('p');
      disclaimerEl.className = 'directory-card-disclaimer';
      disclaimerEl.textContent = 'Self-reported listing. Not vetted, ranked, or endorsed by Juro.';
      body.appendChild(disclaimerEl);

      card.appendChild(body);
      return card;
    }

    fetch('/data/directory-listings.json')
      .then(function (res) {
        if (!res.ok) throw new Error('fetch_failed');
        return res.json();
      })
      .then(function (listings) {
        if (!Array.isArray(listings) || listings.length === 0) return;

        listings.forEach(function (listing) {
          if (listing && listing.name) gridEl.appendChild(renderCard(listing));
        });

        if (gridEl.childElementCount === 0) return;

        emptyEl.hidden = true;
        gridEl.hidden = false;
        if (subEl) {
          subEl.textContent = 'DPO consultants, audit firms, RegTech vendors, and legal/advisory practices, listed by the firms themselves, not ranked by Juro.';
        }
      })
      .catch(function () {
        // Fetch failed (offline, malformed JSON from a hand-edit, 404, etc.)
        // -- leave the static empty state visible. This is a progressive
        // enhancement layer over a page that already works without it; a
        // broken data file must never take down the whole page.
      });
  })();
