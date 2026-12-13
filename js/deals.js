/* YatraIQ: live deals. Fetches /api/deals (see api/deals.js) and fills the Exclusive deals section.
   If the feed isn't configured or can't be reached, the built-in offers in the HTML stay as they are. */
(function () {
  const $ = (s, r = document) => r.querySelector(s);
  const sec = $('#deals'), chips = $('#dealChips'), grid = $('#dealGrid');
  if (!sec || !chips || !grid) return;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const CAT = { train: ['🚆', 'Trains'], flight: ['✈️', 'Flights'], hotel: ['🏨', 'Stays'], bus: ['🚌', 'Buses'], cab: ['🚕', 'Cabs'], holiday: ['🏝️', 'Holidays'] };
  const fallback = { chips: chips.innerHTML, grid: grid.innerHTML };
  let all = [], cat = 'all', q = '', shown = 24, live = false, updated = null;


  // ---------- offer details (opens when a deal card is clicked) ----------
  // The built-in offers are real coupons: booking.js applies them at checkout.
  const OWN = {
    PEHLIYATRA: { title: 'PEHLI YATRA: ₹100 off', tag: 'Welcome offer', what: 'A flat ₹100 off your booking total.', cats: 'Trains, flights and stays', how: ['Plan your trip and pick your train, flight or stay.', 'On the payment step, type PEHLIYATRA in the coupon box and tap Apply.', 'The ₹100 is taken off your total straight away.'], terms: ['Flat ₹100 discount, applied once per booking.', 'Works on any booking made through YatraIQ.'] },
    STUDENT: { title: 'Student special: ₹150 off', tag: 'For students', what: 'A flat ₹150 off your booking total.', cats: 'Trains, flights and stays', how: ['Plan your trip and pick your train or stay.', 'On the payment step, type STUDENT in the coupon box and tap Apply.', 'Carry your college ID while travelling, as operators may ask to see it.'], terms: ['Flat ₹150 discount, applied once per booking.', 'Keep a valid college ID with you during the journey.'] },
    BHARAT10: { title: 'Flat 10% off', tag: 'Every booking', what: '10% off your booking total, up to ₹500.', cats: 'Trains, flights and stays', how: ['Plan your trip and pick your train, flight or stay.', 'On the payment step, type BHARAT10 in the coupon box and tap Apply.', 'Ten per cent is taken off, capped at ₹500.'], terms: ['Maximum saving ₹500 per booking (reached on bookings of ₹5,000 or more).', 'Works on any booking made through YatraIQ.'] },
  };
  async function copyCode(code) {
    try { await navigator.clipboard.writeText(code); } catch { /* clipboard may be blocked; the toast still shows the code */ }
    if (window.FX) FX.toast(`Code ${code} copied. Paste it at checkout.`, '🎟️');
  }
  function openDetails(html, code) {
    if (!window.Modal) return;
    const body = Modal.open(html, {});
    body.querySelectorAll('[data-copy]').forEach((b) => b.addEventListener('click', () => copyCode(b.dataset.copy)));
    const go = body.querySelector('[data-plan]'); if (go) go.addEventListener('click', () => { Modal.close(); const pl = $('#planner'); if (pl) pl.scrollIntoView({ behavior: 'smooth' }); });
  }
  function ownDetails(code) {
    const o = OWN[code]; if (!o) return;
    openDetails(`<h3>🎟️ ${esc(o.title)}</h3><p class="sub">${esc(o.tag)}: ${esc(o.what)}</p>
      <div class="od-code"><span>Coupon code</span><button class="deal-code ld-code" data-copy="${esc(code)}">${esc(code)} ⧉</button></div>
      <h4 class="od-h">Applies to</h4><p>${esc(o.cats)}</p>
      <h4 class="od-h">How to use it</h4><ol class="od-list">${o.how.map((x) => `<li>${esc(x)}</li>`).join('')}</ol>
      <h4 class="od-h">Good to know</h4><ul class="od-list">${o.terms.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
      <div class="modal-foot"><span></span><button class="btn btn-primary" data-plan>Plan a trip with this →</button></div>`);
  }
  function liveDetails(d) {
    const [em, lbl] = CAT[d.category] || ['🎟️', 'Offer'];
    let host = ''; try { host = new URL(d.url).hostname.replace(/^www\./, ''); } catch { /* ignore */ }
    const days = d.expires ? left(d.expires) : null;
    openDetails(`<h3>${em} ${esc(d.title)}</h3><p class="sub">${d.merchant ? esc(d.merchant) + ' · ' : ''}${esc(lbl)}</p>
      ${d.image ? `<img class="od-img" src="${esc(d.image)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()" />` : ''}
      ${d.description ? `<h4 class="od-h">Offer details</h4><p class="od-desc">${esc(d.description)}</p>` : ''}
      ${d.code ? `<div class="od-code"><span>Coupon code</span><button class="deal-code ld-code" data-copy="${esc(d.code)}">${esc(d.code)} ⧉</button></div>` : '<p class="muted">No code needed: the discount is applied on the offer page.</p>'}
      <h4 class="od-h">Valid till</h4><p>${d.expires ? `${new Date(d.expires).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}${days <= 2 ? ' (ending soon)' : ''}` : 'No end date listed by the provider'}</p>
      <p class="muted od-note">Terms, eligibility and the final price are set by ${esc(d.merchant || 'the provider')}. Check them on their page before you pay.</p>
      <div class="modal-foot"><span class="muted">${host ? 'Opens ' + esc(host) : ''}</span><a class="btn btn-primary" href="${esc(d.url)}" target="_blank" rel="noopener noreferrer sponsored">Go to offer ↗</a></div>`);
  }
  // built-in cards: make the whole card open its details (the code button still just copies)
  function decorateOwn() {
    grid.querySelectorAll('.deal').forEach((c) => {
      const code = c.querySelector('.deal-code'); if (!code || c.querySelector('.deal-more')) return;
      c.tabIndex = 0; c.setAttribute('role', 'button'); c.dataset.own = code.dataset.code; c.classList.add('clickable');
      const m = document.createElement('span'); m.className = 'deal-more'; m.textContent = 'View offer details →'; c.appendChild(m);
    });
  }
  grid.addEventListener('click', (e) => {
    if (e.target.closest('.deal-code, .ld-code, a')) return;
    const own = e.target.closest('.deal[data-own]'); if (own) { ownDetails(own.dataset.own); return; }
    const live = e.target.closest('.ldeal[data-i]'); if (live && all[+live.dataset.i]) liveDetails(all[+live.dataset.i]);
  });
  grid.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const own = e.target.closest('.deal[data-own]'); if (own && e.target === own) { e.preventDefault(); ownDetails(own.dataset.own); }
    const live = e.target.closest('.ldeal[data-i]'); if (live && e.target === live && all[+live.dataset.i]) { e.preventDefault(); liveDetails(all[+live.dataset.i]); }
  });

  // status line + search, added once above the chips
  const bar = document.createElement('div'); bar.className = 'ld-bar reveal in'; bar.hidden = true;
  bar.innerHTML = '<span class="ld-status" id="ldStatus"></span><input type="search" id="ldSearch" placeholder="🔍 Search deals, e.g. IRCTC, Goa, hotel…" aria-label="Search deals" />';
  chips.parentNode.insertBefore(bar, chips);

  const fmtDate = (iso) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  const left = (iso) => Math.ceil((Date.parse(iso) - Date.now()) / 86400000);
  function card(d, i) {
    const [em, lbl] = CAT[d.category] || ['🎟️', 'Offer'];
    const days = d.expires ? left(d.expires) : null;
    const exp = d.expires ? `<span class="ld-exp${days <= 2 ? ' soon' : ''}">${days <= 0 ? 'Ends today' : days === 1 ? 'Ends tomorrow' : 'Till ' + fmtDate(d.expires)}</span>` : '';
    return `<article class="ldeal clickable" data-i="${all.indexOf(d)}" tabindex="0" role="button">
      <div class="ld-top"><span class="ld-cat">${em} ${lbl}</span>${exp}</div>
      ${d.merchant ? `<small class="ld-merchant">${esc(d.merchant)}</small>` : ''}
      <h3>${esc(d.title)}</h3>
      ${d.description ? `<p>${esc(d.description.length > 140 ? d.description.slice(0, 137) + '…' : d.description)}</p>` : ''}
      <div class="ld-act">
        ${d.code ? `<button class="deal-code ld-code" data-code="${esc(d.code)}" title="Copy code">${esc(d.code)} ⧉</button>` : ''}
        <a class="btn btn-primary btn-sm" href="${esc(d.url)}" target="_blank" rel="noopener noreferrer sponsored">Get deal ↗</a>
      </div><span class="deal-more">View offer details →</span></article>`;
  }
  function draw() {
    const nq = q.trim().toLowerCase();
    const rows = all.filter((d) => (cat === 'all' || d.category === cat) && (!nq || `${d.title} ${d.description} ${d.merchant} ${d.code}`.toLowerCase().includes(nq)));
    grid.classList.add('ld-grid');
    grid.innerHTML = rows.length ? rows.slice(0, shown).map(card).join('') + (rows.length > shown ? `<button class="btn btn-ghost ld-more" id="ldMore">Show more (${rows.length - shown} left)</button>` : '') : '<p class="muted ld-empty">No deals match. Try another search or category.</p>';
    const more = $('#ldMore'); if (more) more.addEventListener('click', () => { shown += 24; draw(); });
  }
  function drawChips() {
    const counts = {}; all.forEach((d) => { counts[d.category] = (counts[d.category] || 0) + 1; });
    chips.innerHTML = `<button data-v="all" class="${cat === 'all' ? 'on' : ''}">All (${all.length})</button>` +
      Object.keys(CAT).filter((c) => counts[c]).map((c) => `<button data-v="${c}" class="${cat === c ? 'on' : ''}">${CAT[c][0]} ${CAT[c][1]} (${counts[c]})</button>`).join('');
  }
  chips.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-v]'); if (!b || !live) return;
    cat = b.dataset.v; shown = 24; drawChips(); draw();
  }, true);
  $('#ldSearch').addEventListener('input', (e) => { q = e.target.value; shown = 24; draw(); });
  grid.addEventListener('click', (e) => { const b = e.target.closest('.ld-code[data-code]'); if (b) copyCode(b.dataset.code); });
  const stamp = () => { const s = $('#ldStatus'); if (s && updated) s.innerHTML = `<i class="ld-dot"></i> Live · ${all.length} offers across India · updated ${updated.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}`; };

  async function load() {
    try {
      const r = await fetch('/api/deals', { cache: 'no-store' });
      if (!r.ok) throw new Error('feed ' + r.status);
      const j = await r.json();
      if (!j || !Array.isArray(j.deals) || !j.deals.length) throw new Error('empty');
      all = j.deals; updated = new Date(j.updated || Date.now());
      if (!live) { live = true; bar.hidden = false; }
      if (cat !== 'all' && !all.some((d) => d.category === cat)) cat = 'all';
      drawChips(); draw(); stamp();
    } catch {
      if (live) return; // keep showing the last good data if a refresh fails
      chips.innerHTML = fallback.chips; grid.innerHTML = fallback.grid; grid.classList.remove('ld-grid'); bar.hidden = true; decorateOwn();
    }
  }
  decorateOwn(); load(); setInterval(load, 15 * 60 * 1000);
})();
