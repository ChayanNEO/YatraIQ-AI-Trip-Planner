/* =========================================================
   YatraIQ — App controller
   ========================================================= */
(function () {
  const { ORIGINS, DESTINATIONS, FESTIVALS } = window.DATA;
  const E = window.Engine, B = window.Booking, esc = B.esc;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const PH = window.PHOTOS || {}; // real destination photos (js/photos.js)
  const state = { days: 4, adults: 2, kids: 0, style: 'balanced', interests: new Set(), plan: null, variant: 0 };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const INTEREST_OPTS = [
    { v: 'beach', label: '🏝️ Beaches' }, { v: 'mountains', label: '⛰️ Mountains' }, { v: 'heritage', label: '🏛️ Heritage' },
    { v: 'spiritual', label: '🛕 Spiritual' }, { v: 'food', label: '🍛 Food' }, { v: 'adventure', label: '🧗 Adventure' },
    { v: 'nature', label: '🌿 Nature' }, { v: 'culture', label: '🎭 Culture' }, { v: 'shopping', label: '🛍️ Shopping' }, { v: 'nightlife', label: '🌃 Nightlife' },
  ];

  // =========================================================
  // 1. INDIA-ONLY GATE
  // =========================================================
  async function isInIndia() {
    if (location.hash === '#dev-india') sessionStorage.setItem('sn_geo', 'IN'); // developer override for demos
    const cached = sessionStorage.getItem('sn_geo');
    if (cached) return cached === 'IN';
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    const tzIndia = tz === 'Asia/Kolkata' || tz === 'Asia/Calcutta';
    let verdict = tzIndia;
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 3500);
      const res = await fetch('https://ipapi.co/country/', { signal: ctrl.signal, cache: 'no-store' });
      clearTimeout(timer);
      const code = (await res.text()).trim();
      if (/^[A-Z]{2}$/.test(code)) verdict = code === 'IN';
    } catch { /* network/adblock: fall back to timezone */ }
    sessionStorage.setItem('sn_geo', verdict ? 'IN' : 'XX');
    return verdict;
  }
  async function gate() {
    const g = $('#gate');
    $('#gateChecking').hidden = false; $('#gateBlocked').hidden = true;
    const [ok] = await Promise.all([isInIndia(), sleep(900)]);
    if (ok) { g.classList.add('hide'); setTimeout(() => g.remove(), 700); boot(); }
    else { $('#gateChecking').hidden = true; $('#gateBlocked').hidden = false; }
  }
  $('#gateRetry').addEventListener('click', () => { sessionStorage.removeItem('sn_geo'); gate(); });

  // =========================================================
  // 2. BOOT
  // =========================================================
  let booted = false;
  function boot() {
    if (booted) return; booted = true;
    // Minimal theme: lanterns & cursor glow are switched off (calm, low-distraction UI)
    FX.greetings($('#greetWord'));
    FX.navScroll($('#nav'));
    FX.ripples();
    FX.counters();
    $$('.magnetic').forEach(FX.magnetic);
    $$('.tilt').forEach((el) => FX.tilt(el, 8));
    setupForm(); ticker(); renderExplore(); updateTripCount();
    FX.reveal();
  }

  // =========================================================
  // 3. THEME, NAV, MISC
  // =========================================================
  const theme = localStorage.getItem('sn_theme_v2') || 'light'; // warm day theme by default
  document.documentElement.dataset.theme = theme;
  $('#themeBtn').textContent = theme === 'dark' ? '🌙' : '☀️';
  $('#themeBtn').addEventListener('click', () => {
    const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = t; localStorage.setItem('sn_theme_v2', t);
    document.querySelector('meta[name=theme-color]').content = t === 'dark' ? '#141412' : '#f7f5f0';
    $('#themeBtn').textContent = t === 'dark' ? '🌙' : '☀️';
  });
  document.addEventListener('click', (e) => {
    const a = e.target.closest('[data-action]');
    if (!a) return;
    e.preventDefault();
    if (a.dataset.action === 'surprise') openWheel();
    if (a.dataset.action === 'mytrips') openDrawer('bookings');
  });

  function ticker() {
    const m = new Date().getMonth() + 1;
    const order = FESTIVALS.slice().sort((a, b) => ((a.m - m + 12) % 12) - ((b.m - m + 12) % 12));
    const html = order.map((f) => `<div class="ticker-item"><span>${f.emoji}</span><b>${esc(f.name)}</b><small>${esc(f.place)} · ${E.MONTHS[f.m - 1]}</small></div>`).join('');
    $('#ticker').innerHTML = html + html;
  }

  // =========================================================
  // 4. PLANNER FORM
  // =========================================================
  function setupForm() {
    const d = new Date(); d.setDate(d.getDate() + 14);
    const today = new Date().toISOString().slice(0, 10);
    $('#startDate').min = today; $('#startDate').value = d.toISOString().slice(0, 10);
    const last = JSON.parse(localStorage.getItem('sn_lastform') || 'null');
    if (last) { $('#fromInput').value = last.from || ''; }

    // ---- trip dates: Start + Till, kept in step with the Days counter ----
    const MAX_DAYS = 60;
    const ymd = (x) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
    const addDays = (iso, n) => { const x = new Date(iso + 'T00:00:00'); x.setDate(x.getDate() + n); return ymd(x); };
    const span = (a, b) => Math.round((new Date(b + 'T00:00:00') - new Date(a + 'T00:00:00')) / 864e5) + 1;
    const sd = $('#startDate'), ed = $('#endDate');
    const setDays = (n) => { state.days = Math.max(1, Math.min(MAX_DAYS, n)); $('#daysOut').textContent = state.days; updateBudgetLabel(); };
    const syncEnd = () => { if (!sd.value) return; ed.min = sd.value; ed.max = addDays(sd.value, MAX_DAYS - 1); ed.value = addDays(sd.value, state.days - 1); };
    sd.addEventListener('change', syncEnd);
    sd.addEventListener('input', syncEnd);
    ed.addEventListener('change', () => {
      if (!ed.value || !sd.value) return;
      let n = span(sd.value, ed.value);
      if (n < 1) { FX.toast('The end date can’t be before the start date', '📅'); n = 1; }
      if (n > MAX_DAYS) { FX.toast(`Trips can be up to ${MAX_DAYS} days`, '📅'); }
      setDays(n); syncEnd();
    });
    window.TripDates = { syncEnd };
    syncEnd();

    $$('.stepper[data-target]').forEach((st) => st.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      const k = st.dataset.target, lim = { days: [1, 60], adults: [1, Infinity], kids: [0, Infinity] }[k];
      state[k] = Math.max(lim[0], Math.min(lim[1], state[k] + +b.dataset.d));
      const o = $(`#${k}Out`);
      if (o.tagName === 'INPUT') o.value = state[k]; else o.textContent = state[k];
      o.animate([{ transform: 'scale(1.3)' }, { transform: 'scale(1)' }], { duration: 300 });
      if (k === 'days') syncEnd();
      updateBudgetLabel();
    }));
    // Adults and kids can also be typed in: no upper limit on group size
    [['adults', 1], ['kids', 0]].forEach(([k, min]) => {
      const el = $(`#${k}Out`);
      el.addEventListener('input', () => { const v = Math.floor(+el.value); if (Number.isFinite(v) && v >= min) { state[k] = v; updateBudgetLabel(); } });
      el.addEventListener('change', () => { el.value = state[k]; });
    });
    $('#budget').addEventListener('input', updateBudgetLabel);
    $('#interestsBtn').addEventListener('click', openInterestsModal);
    renderInterestsSummary();
    $('#swapBtn').addEventListener('click', () => {
      const f = $('#fromInput'), t = $('#toInput');
      const fromAsDest = E.findDest(f.value), toAsOrigin = E.findOrigin(t.value) || ORIGINS.find((o) => t.value && o.name.toLowerCase().startsWith(t.value.toLowerCase().slice(0, 4)));
      if (!t.value || !toAsOrigin) { FX.toast(`${t.value || 'That place'} isn’t a departure city yet`, '🙈'); return; }
      t.value = fromAsDest ? (fromAsDest.label || fromAsDest.name) : f.value; f.value = toAsOrigin.label || toAsOrigin.name;
    });
    $('#fromInput').addEventListener('change', renderExplore);
    $('#planForm').addEventListener('submit', (e) => { e.preventDefault(); const input = readForm(); if (input) showSpotsPreview(input); });
    updateBudgetLabel();
  }

  // =========================================================
  // 4b. SPOTS PREVIEW — show every spot at the destination,
  //     tagged by popularity, split evenly across days, before
  //     the full plan (with no repeated places) is generated.
  // =========================================================
  function showSpotsPreview(input) {
    const dest = E.findDest(input.to);
    const ov = E.spotsOverview(input);
    if (!dest || !ov) { generate(input); return; }
    const { all, groups } = ov;
    const popTag = (p) => p === 'Most visited' ? '<span class="pop-badge most">🔥 Most visited</span>' : p === 'Less visited' ? '<span class="pop-badge less">🌿 Less visited</span>' : '';
    const dAttr = SpotView.destAttr(dest), allNames = esc(JSON.stringify(all.map((s) => s.name)));
    const spotBtn = (name, label, cls) => `<button type="button" class="${cls}" data-spot="${esc(name)}" data-dest="${dAttr}" data-list="${allNames}" title="See a photo and map of ${esc(name)}">${label}</button>`;
    const rowHTML = (s) => `<li><span class="sp-ico">${esc(E.TAG_ICON[s.tag] || '📍')}</span><div class="sp-body">${spotBtn(s.name, `<b>${esc(s.name)}</b>`, 'spot-name')}<small>${esc(s.tip)}</small>${spotBtn(s.name, '📍 View photo &amp; map', 'spot-map')}</div>${popTag(s.popularity)}</li>`;
    const body = Modal.open(`
      <h3>📍 Spots to explore in ${esc(dest.name)}</h3>
      <p class="sub">We found <b>${all.length}</b> must-see spot${all.length === 1 ? '' : 's'} here. Every single one gets a slot — spread evenly across your <b>${input.days}-day</b> trip, with nothing repeated. Tap a name to see what it looks like.</p>
      <button type="button" class="btn btn-ghost btn-sm spots-mapall" data-spotmap="${allNames}" data-dest="${dAttr}" data-title="All spots in ${esc(dest.name)}">🗺️ See all ${all.length} spots on a map</button>
      <ul class="spots-list">${all.map(rowHTML).join('')}</ul>
      <h4 class="prev-subhead">Day-wise split</h4>
      <div class="prev-days">${groups.map((g, i) => `
        <div class="prev-day"><h5>Day ${i + 1}</h5>${g.length ? `<ul>${g.map((s) => `<li>${esc(E.TAG_ICON[s.tag] || '📍')} ${spotBtn(s.name, esc(s.name), 'spot-name inline')} ${popTag(s.popularity)}</li>`).join('')}</ul>` : '<p class="muted">Free / flexible day</p>'}</div>`).join('')}</div>
      <div class="modal-foot">
        <button class="btn btn-ghost" id="prevBack">← Edit trip details</button>
        <button class="btn btn-primary btn-lg" id="prevGo">✨ Looks good — generate my plan</button>
      </div>`, { cls: 'wide spots-modal' });
    body.querySelector('#prevBack').addEventListener('click', () => Modal.close());
    body.querySelector('#prevGo').addEventListener('click', () => { Modal.close(); generate(input); });
  }
  function renderInterestsSummary() {
    const btn = $('#interestsBtn'), picked = [...state.interests];
    btn.classList.toggle('has-picks', picked.length > 0);
    $('#interestsSummary').innerHTML = picked.length
      ? `${picked.length} picked <small class="muted">${picked.map((v) => INTEREST_OPTS.find((o) => o.v === v).label).join(' · ')}</small>`
      : `Tap to pick what you’re into <small class="muted">(optional)</small>`;
  }
  function openInterestsModal() {
    const body = Modal.open(`
      <h3>❤️ What are you into?</h3>
      <p class="sub">Pick any that apply — we’ll shape your itinerary around them.</p>
      <div class="chips" id="interestChips">${INTEREST_OPTS.map((o) => `<button type="button" data-v="${o.v}" class="${state.interests.has(o.v) ? 'on' : ''}">${o.label}</button>`).join('')}</div>
      <div class="modal-foot" style="justify-content:center"><button class="btn btn-primary btn-lg" id="interestsDone">Done</button></div>`, { cls: 'interests-modal' });
    body.querySelectorAll('#interestChips button').forEach((b) => b.addEventListener('click', () => {
      b.classList.toggle('on'); b.classList.contains('on') ? state.interests.add(b.dataset.v) : state.interests.delete(b.dataset.v);
      renderInterestsSummary();
    }));
    body.querySelector('#interestsDone').addEventListener('click', () => Modal.close());
  }
  function updateBudgetLabel() {
    const pax = state.adults + state.kids, slider = $('#budget');
    // let the budget slider grow with the group so big groups can still set a realistic budget
    const max = Math.max(200000, Math.ceil((pax * 25000) / 50000) * 50000);
    if (+slider.max !== max) slider.max = max;
    const v = +slider.value;
    $('#budgetVal').textContent = E.inr(v);
    $('#budgetPP').textContent = `${E.inr(v / pax)} / person · ${E.inr(v / pax / state.days)} / person / day`;
  }
  function readForm() {
    const from = $('#fromInput').value.trim(), to = $('#toInput').value.trim();
    let ok = true;
    if (!E.findOrigin(from)) { $('#fromInput').classList.add('err'); ok = false; FX.toast('Pick your city or town from the suggestions 🛫', '⚠️'); }
    else $('#fromInput').classList.remove('err');
    if (!to || !E.findDest(to)) {
      $('#toInput').classList.add('err'); ok = false;
      if (to) FX.toast(`“${to}” isn’t in our list of 7,800+ Indian towns. Pick one from the suggestions or tap 🎲!`, '🗺️'); else FX.toast('Where do you want to go? Or tap 🎲', '📍');
    } else $('#toInput').classList.remove('err');
    if (!$('#startDate').value) { ok = false; $('#startDate').classList.add('err'); }
    setTimeout(() => $$('.err').forEach((x) => x.classList.remove('err')), 1500);
    if (!ok) return null;
    const o = E.findOrigin(from);
    return { from: o.label || o.name, to: E.findDest(to).id, start: $('#startDate').value, days: state.days, adults: state.adults, kids: state.kids, budget: +$('#budget').value, style: state.style, interests: [...state.interests], variant: state.variant };
  }

  // =========================================================
  // 5. GENERATE (with planning loader)
  // =========================================================
  async function generate(inputOverride) {
    const input = inputOverride || readForm();
    if (!input) return;
    localStorage.setItem('sn_lastform', JSON.stringify(input));
    const steps = ['Scanning train, bus, flight & ferry routes', 'Comparing Sleeper, 3AC, Volvo & flight fares', 'Finding value stays near the action', 'Crafting your day-by-day itinerary', 'Applying money-saving hacks'];
    const ld = $('#aiLoader');
    const destName = E.findDest(input.to).name;
    let fromName = input.from;
    try { fromName = (E.findOrigin(input.from) || {}).name || input.from; } catch { /* keep typed name */ }
    $('#loaderFrom').textContent = fromName || 'Home';
    $('#loaderTo').textContent = destName;
    const lt = $('#loaderTitle'); lt.textContent = 'Planning ';
    const em = document.createElement('em'); em.textContent = destName; lt.append(em, ' for you');
    $('#loaderSteps').innerHTML = steps.map((s) => `<li><span class="st">✓</span>${s}</li>`).join('');
    $('#loaderBar').style.width = '0%';
    ld.hidden = false; document.body.classList.add('lock');
    const lis = $$('#loaderSteps li');
    const mark = (i) => { lis.forEach((li, k) => { li.classList.toggle('done', k < i); li.classList.toggle('active', k === i); }); $('#loaderBar').style.width = `${(i / steps.length) * 100}%`; };

    let plan;
    try {
      mark(0); await sleep(650);
      plan = E.plan(input);
      mark(1); await sleep(600);
      mark(2); await sleep(550);
      mark(3); await sleep(650);
      mark(4); await sleep(500);
      mark(steps.length); await sleep(300);
    } catch (err) {
      ld.hidden = true; document.body.classList.remove('lock');
      FX.toast(err.message || 'Something went wrong', '😕', 4000);
      return;
    }
    ld.hidden = true; document.body.classList.remove('lock');
    state.plan = plan;
    renderResults();
    $('#results').hidden = false;
    setTimeout(() => $('#results').scrollIntoView({ behavior: 'smooth' }), 50);
    FX.toast(plan.budget.fits ? `Trip ready! ${E.inr(plan.budget.total)} — within your budget 🎉` : `Trip ready! It’s ${E.inr(plan.budget.total - plan.budget.user)} over budget — see tips`, plan.budget.fits ? '✅' : '💡', 3500);
  }

  // =========================================================
  // 6. RESULTS RENDERING
  // =========================================================
  const CAT = [['transport', 'Transport', '#c0683a'], ['stay', 'Stay', '#d9a066'], ['food', 'Food', '#6e8b6b'], ['local', 'Local travel', '#8c5a3c'], ['sights', 'Sightseeing', '#b9a07a'], ['buffer', 'Safety buffer', '#a89a8a']];

  function renderResults() {
    const p = state.plan, d = p.dest, inp = p.input;
    const outSel = selected(p, 'out');
    const vehicle = outSel ? B.MODE_ICON[outSel.o.mode] : '🚕';
    const end = new Date(inp.start + 'T00:00:00'); end.setDate(end.getDate() + inp.days - 1);
    const fmt = (x) => x.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
    const shade = 'linear-gradient(100deg, rgba(20,18,14,.75), rgba(20,18,14,.2) 70%)', sceneBg = `${Scene.url(Scene.forDest(d), d.id)} center/cover`;
    $('#tripBanner').style.background = `${shade}, ${PH[d.id] ? `url('${PH[d.id].src}') center/cover, ` : ''}${sceneBg}`;
    $('#tripBanner').innerHTML = `
      <div class="banner-emoji">${d.emoji}</div>
      <div class="banner-top">
        <span class="tag">📍 ${esc(d.state)}</span><span class="tag">📅 ${fmt(new Date(inp.start + 'T00:00:00'))} – ${fmt(end)}</span>
        <span class="tag">👥 ${inp.adults} adult${inp.adults > 1 ? 's' : ''}${inp.kids ? ` + ${inp.kids} kid${inp.kids > 1 ? 's' : ''}` : ''}</span>
      </div>
      <h2>${inp.days} days in ${esc(d.name)}</h2>
      <p>${esc(d.tagline)} — planned the ${['backpacker', 'smart-budget', 'comfortable'][p.tier]} way for an estimated ~${E.inr(p.budget.total)}.</p>
      <div class="route-viz">
        <div class="route-line"><svg viewBox="0 0 600 60" preserveAspectRatio="none"><path class="route-path" id="routePath" d="M 10 52 Q 300 -18 590 52"/><text font-size="26" text-anchor="middle" dominant-baseline="middle"><animateMotion dur="4.5s" repeatCount="indefinite" rotate="0" path="M 10 52 Q 300 -18 590 52"/>${vehicle}</text></svg></div>
        <div class="route-ends"><div>${esc(p.origin.name)}<small>${esc(p.origin.state)}</small></div><div style="text-align:center;opacity:.9;font-size:.85rem">≈ ${p.km.toLocaleString('en-IN')} km</div><div>${esc(d.name)}<small>${esc(d.state)}</small></div></div>
      </div>`;
    // Any place without a bundled photo (all 7,900+ towns): fetch its real photo online
    if (!PH[d.id] && window.PlacePhoto) PlacePhoto.apply($('#tripBanner'), d, shade, sceneBg, () => state.plan && state.plan.dest.id === d.id);

    const s = p.season;
    $('#seasonAlert').className = 'season-alert ' + (s.ok ? 'ok' : 'warn');
    $('#seasonAlert').innerHTML = `<span class="big">${s.ok ? '☀️' : '🌦️'}</span><div><b>${s.ok ? 'Perfect timing' : 'Season check'}</b><div>${esc(s.note)}</div>
      ${p.festivals.length ? `<div style="margin-top:6px">🎉 Happening this month: ${p.festivals.map((f) => `${f.emoji} ${esc(f.name)} (${esc(f.place)})`).join(' · ')}</div>` : ''}
      ${s.alts.length ? `<div class="alts">${s.alts.map((a) => `<button class="btn btn-ghost btn-sm" data-alt="${a.id}">${a.emoji} Try ${esc(a.name)}</button>`).join('')}</div>` : ''}</div>`;
    $$('[data-alt]').forEach((b) => b.addEventListener('click', () => { $('#toInput').value = E.findDest(b.dataset.alt).name; generate({ ...state.plan.input, to: b.dataset.alt }); }));

    renderBudget();
    renderItinerary(); renderTransport(); renderStays(); renderFood(); renderTips();
    switchTab('itinerary');
    { const planNow = state.plan; if (window.LiveTransport) LiveTransport.load(planNow, () => { if (state.plan !== planNow) return; E.recalc(planNow); renderBudget(); renderItinerary(); renderTransport(); }); if (window.LiveStays) LiveStays.load(planNow, () => { if (state.plan !== planNow) return; E.recalc(planNow); renderBudget(); renderStays(); }); } // live options replace estimates where a provider is set up
  }

  function renderBudget() {
    const b = state.plan.budget;
    const C = 2 * Math.PI * 80;
    let off = 0;
    const segs = CAT.map(([k, , col]) => { const len = (b[k] / b.total) * C; const seg = `<circle r="80" cx="100" cy="100" stroke="${col}" stroke-dasharray="0 ${C}" stroke-dashoffset="${-off}" data-len="${len}"><title>${k}: ${E.inr(b[k])}</title></circle>`; off += len; return seg; });
    $('#donut').innerHTML = `<circle r="80" cx="100" cy="100" stroke="var(--border)" />` + segs.join('');
    requestAnimationFrame(() => setTimeout(() => $$('#donut circle[data-len]').forEach((c) => c.setAttribute('stroke-dasharray', `${Math.max(0, c.dataset.len - 1.5)} ${C}`)), 60));
    FX.countUp($('#donutTotal'), b.total, 1200, '₹');
    $('#donutPP').textContent = `${E.inr(b.perPerson)} / person`;
    $('#legend').innerHTML = CAT.map(([k, n, col]) => `<li><i style="background:${col}"></i>${n}<b>${E.inr(b[k])}</b></li>`).join('');
    const max = Math.max(b.total, b.user) * 1.08;
    $('#meterFill').style.width = '0%';
    $('#meterFill').classList.toggle('over', !b.fits);
    setTimeout(() => ($('#meterFill').style.width = `${(b.total / max) * 100}%`), 80);
    $('#meterMark').style.left = `${(b.user / max) * 100}%`;
    $('#meterText').innerHTML = b.fits
      ? `<b class="good">✅ ${E.inr(b.user - b.total)} under budget!</b><br><span class="muted">That’s spare cash for shopping, a splurge dinner or an extra day.</span>`
      : `<b class="bad">⚠️ ${E.inr(b.total - b.user)} over budget</b><br><span class="muted">This is the cheapest smart plan. Try fewer days, more travellers sharing, or the 🎡 wheel for cheaper picks.</span>`;
    $('#saveBox').innerHTML = `💸 You save about <b>${E.inr(b.saved)}</b> compared to a typical package tour (≈ ${E.inr(b.typical)}).`;
  }

  // ---------- itinerary ----------
  // map links (Google Maps search URLs: no key needed) so travellers can see each spot
  const mapQ = (name, dest) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([name, dest.name, dest.state && dest.state !== dest.name ? dest.state : '', 'India'].filter(Boolean).join(', '))}`;
  function dayRouteUrl(day, dest) {
    const names = day.slots.filter((s) => s.place).map((s) => `${s.place}, ${dest.name}, India`);
    if (!names.length) return '';
    if (names.length === 1) return mapQ(day.slots.find((s) => s.place).place, dest);
    const mid = names.slice(1, -1).slice(0, 8);
    return `https://www.google.com/maps/dir/?api=1&travelmode=driving&origin=${encodeURIComponent(names[0])}&destination=${encodeURIComponent(names[names.length - 1])}${mid.length ? '&waypoints=' + encodeURIComponent(mid.join('|')) : ''}`;
  }
  function renderItinerary() {
    const p = state.plan;
    const payers = p.input.adults + p.input.kids * 0.6;
    const perDayFood = p.dest.food[p.tier] * payers, perDayLocal = Math.round(p.budget.local / p.input.days);
    const dAttr = SpotView.destAttr(p.dest);
    const dayPlaces = (d) => d.slots.filter((s) => s.place).map((s) => s.place);
    const tripPlaces = [...new Set(p.days.flatMap(dayPlaces))];
    const tripList = esc(JSON.stringify(tripPlaces));
    $('#tab-itinerary').innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;gap:10px;flex-wrap:wrap">
        <span class="muted">Tap a day to collapse it · tap a place name to see its photo and map · all prices are <b>estimates</b>, real costs may be a little more or less</span>
        <span style="display:flex;gap:8px;flex-wrap:wrap">
          ${tripPlaces.length ? `<button class="btn btn-primary btn-sm" type="button" data-spotmap="${tripList}" data-dest="${dAttr}" data-title="Every spot on your ${p.input.days}-day trip">🗺️ View all spots on map</button>` : ''}
          <button class="btn btn-ghost btn-sm" id="toggleAll">↕ Collapse all</button>
        </span>
      </div>
      ${p.days.map((d) => {
        const dt = new Date(d.date + 'T00:00:00');
        return `<div class="day reveal">
          <div class="day-num">${d.n}<small>${dt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</small></div>
          <div class="glass day-card">
            <div class="day-head"><div><h4>Day ${d.n} · ${esc(d.title)}</h4><small>${dt.toLocaleDateString('en-IN', { weekday: 'long' })}</small></div><span class="chev">▾</span></div>
            <div class="day-slots">${d.slots.map((s) => `
              <div class="slot"><span class="slot-icon">${esc(s.icon)}</span>
              <div><h5>${s.place ? `<button type="button" class="spot-name" data-spot="${esc(s.place)}" data-dest="${dAttr}" data-list="${tripList}" title="See a photo and map of ${esc(s.place)}">${esc(s.title)}</button>` : esc(s.title)}${s.popularity ? ` <span class="pop-badge ${s.popularity === 'Most visited' ? 'most' : 'less'}">${s.popularity === 'Most visited' ? '🔥' : '🌿'} ${esc(s.popularity)}</span>` : ''}</h5><p>${esc(s.desc)}</p>${s.place ? `<button type="button" class="spot-map" data-spot="${esc(s.place)}" data-dest="${dAttr}" data-list="${tripList}">📍 View photo &amp; map</button>` : ''}</div>
              <span class="slot-cost ${s.cost ? '' : 'free'}" ${s.cost ? 'title="Estimated entry fee"' : ''}>${s.cost ? '~' + E.inr(s.cost) : s.tag === 'meal' ? '🍽️' : 'Free'}</span></div>`).join('')}
            </div>
            ${dayPlaces(d).length ? `<div class="day-route-row"><button type="button" class="day-route" data-spotmap="${esc(JSON.stringify(dayPlaces(d)))}" data-dest="${dAttr}" data-title="Day ${d.n} · ${esc(d.title)}">🗺️ See Day ${d.n}’s spots on a map</button><a class="day-route alt" href="${esc(dayRouteUrl(d, p.dest))}" target="_blank" rel="noopener noreferrer">🧭 Route in Google Maps ↗</a></div>` : ''}
            <div class="day-foot"><span>Estimate: 🎟️ Entry ~${E.inr(d.sights)} · 🍛 Meals ~${E.inr(perDayFood)} · 🛺 Local ~${E.inr(perDayLocal)}</span><b>~${E.inr(d.sights + perDayFood + perDayLocal)}</b></div>
          </div></div>`;
      }).join('')}`;
    $$('#tab-itinerary .day-head').forEach((h) => h.addEventListener('click', () => h.closest('.day').classList.toggle('collapsed')));
    $('#toggleAll').addEventListener('click', (e) => {
      const days = $$('#tab-itinerary .day'), collapse = !days.every((d) => d.classList.contains('collapsed'));
      days.forEach((d) => d.classList.toggle('collapsed', collapse)); e.target.textContent = collapse ? '↕ Expand all' : '↕ Collapse all';
    });
    FX.reveal($('#tab-itinerary'));
  }

  // ---------- transport ----------
  function selected(p, leg) {
    const sel = p.transport[leg + 'Sel'];
    if (!sel) return null;
    const o = p.transport[leg].find((x) => x.id === sel.id);
    return o ? { o, ci: sel.ci } : null;
  }
  function renderTransport() {
    const p = state.plan;
    const legHTML = (leg) => {
      const opts = p.transport[leg].slice().sort((a, b) => E.minClass(a).fare - E.minClass(b).fare);
      const sel = p.transport[leg + 'Sel'];
      const cheapId = opts[0] && opts[0].id;
      const fastId = opts.slice().sort((a, b) => a.hrs - b.hrs)[0].id;
      const dt = new Date(p.input.start + 'T00:00:00'); if (leg === 'ret') dt.setDate(dt.getDate() + p.input.days - 1);
      return `<h3 class="leg-title">${leg === 'out' ? '🛫 Onward' : '🛬 Return'} <small>${esc(leg === 'out' ? p.origin.name : p.dest.name)} → ${esc(leg === 'out' ? p.dest.name : p.origin.name)} · ${dt.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })}</small></h3>
        ${opts.map((o) => {
          const isSel = sel && sel.id === o.id;
          const activeCi = isSel ? sel.ci : o.classes ? o.classes.indexOf(E.minClass(o)) : 0;
          return `<div class="glass t-card ${isSel ? 'sel' : ''}">
            <div class="t-top">
              <div class="t-name"><span class="ico">${B.MODE_ICON[o.mode]}</span><div><b>${esc(o.name)}</b>${o.mode === 'local' ? '' : o.live ? ' <span class="live-badge" title="Fetched live from ' + esc(o.source || 'a travel API') + '">🟢 Live</span>' : ' <span class="est-badge" title="Estimated by YatraIQ, not a live timetable or fare">Estimate</span>'}<small>${o.number ? '#' + esc(o.number) + ' · ' : ''}${esc(o.stops || ({ train: 'Indian Railways route', bus: 'Overnight coach', ship: 'Govt. shipping service', local: 'Within city' }[o.mode] || ''))}</small></div></div>
              <div class="badges">${isSel ? '<span class="badge ai">✨ AI pick</span>' : ''}${o.id === cheapId ? '<span class="badge cheap">💰 Cheapest</span>' : ''}${o.id === fastId && opts.length > 1 ? '<span class="badge fast">⚡ Fastest</span>' : ''}</div>
            </div>
            <div class="t-times"><div class="tm"><b>${esc(o.dep)}</b><small>${esc(o.fromLbl || '')}</small></div><div class="t-dur"><span>${E.durStr(o.hrs)} · ${o.km.toLocaleString('en-IN')} km</span></div><div class="tm"><b>${esc(o.arr)}${o.dayOffset ? `<sup style="font-size:.6em;color:var(--pink)"> +${o.dayOffset}</sup>` : ''}</b><small>${esc(o.toLbl || '')}</small></div></div>
            ${o.classes ? `<div class="classes">${o.classes.map((c, ci) => {
              const av = String(c.avail).split(' ')[0];
              return `<button class="cls ${isSel && ci === activeCi ? 'on' : ''}" data-leg="${leg}" data-id="${o.id}" data-ci="${ci}"><span>${esc(c.name)}</span><b>${o.live ? '' : '~'}${E.inr(c.fare)}</b>${o.live ? `<small class="${['AVL', 'RAC', 'WL'].includes(av) ? 'av-' + av : 'muted'}">${esc(c.avail)}</small>` : '<small class="muted">estimate</small>'}</button>`;
            }).join('')}</div>` : `<div class="classes"><div class="cls on"><span>Local transfer</span><b>${E.inr(o.fare)}</b></div></div>`}
            <div class="t-foot"><span class="lm">${o.last ? `🔗 Last mile: ${esc(o.last[0])} · ~${o.last[1]}h · ${E.inr(o.last[2])}/person` : o.mode === 'train' ? '💡 Book on IRCTC up to 60 days ahead' : o.mode === 'flight' ? '💡 Fares rise closer to the date' : ''}</span>
            ${o.mode === 'local' ? '<span class="muted">No booking needed</span>' : `${(() => { const lk = window.LiveTransport && LiveTransport.links(p, leg, o); return lk ? `<a class="btn btn-ghost btn-sm" href="${esc(lk.url)}" target="_blank" rel="noopener noreferrer">🔎 ${esc(lk.label)} ↗</a>` : ''; })()}<button class="btn btn-primary btn-sm" data-book="${leg}" data-id="${o.id}" data-ci="${activeCi}">${o.live ? '🌐 Book on site ↗' : '🎟️ Demo booking'}</button>`}</div>
          </div>`;
        }).join('')}`;
    };
    const anyLive = ['out', 'ret'].some((l) => p.transport[l].some((o) => o.live)), anyEst = ['out', 'ret'].some((l) => p.transport[l].some((o) => !o.live && o.mode !== 'local'));
    $('#tab-transport').innerHTML = `<div class="live-note">${anyLive ? '🟢 <b>Live</b> options come straight from a travel API. ' : ''}${anyEst ? '<b>Estimate</b> options are worked out by YatraIQ: times, fares and seat availability are indicative, not from a live timetable. ' : ''}Use <b>Check live</b> to see real availability on the booking sites. ${anyEst ? 'Booking an estimated option is a demo and does not reserve a real ticket.' : ''}</div>` + legHTML('out') + '<div style="height:20px"></div>' + legHTML('ret');
    $$('#tab-transport .cls[data-leg]').forEach((b) => b.addEventListener('click', () => {
      const p2 = state.plan;
      p2.transport[b.dataset.leg + 'Sel'] = { id: b.dataset.id, ci: +b.dataset.ci };
      E.recalc(p2); renderBudget(); renderTransport();
      FX.toast(`Updated! New total ${E.inr(p2.budget.total)}`, '🔄');
    }));
    $$('#tab-transport [data-book]').forEach((b) => b.addEventListener('click', () => {
      const p2 = state.plan, leg = b.dataset.book;
      const o = p2.transport[leg].find((x) => x.id === b.dataset.id);
      if (o.live) { const lk = o.bookUrl ? { url: o.bookUrl } : LiveTransport.links(p2, leg, o); if (lk) window.open(lk.url, '_blank', 'noopener'); return; } // live options are booked on the provider's own site
      B.bookTransport(p2, leg, o, +b.dataset.ci);
    }));
  }

  // ---------- stays ----------
  function renderStays() {
    const p = state.plan, d = p.dest;
    const tierName = ['🎒 Backpacker', '💡 Smart', '🛋️ Comfort'];
    const anyLive = p.hotels.some((h) => h.live), srcLinks = window.LiveStays ? LiveStays.links(p) : [];
    $('#tab-stays').innerHTML = `<div class="live-note">${anyLive ? '🟢 <b>Live</b> stays come straight from a hotel API, with prices for your dates. ' : '<b>Estimate:</b> these sample stays and their prices are worked out by YatraIQ, not taken from a live hotel listing. Names are illustrative and there are no real ratings or reviews. '}Check real availability and prices: ${srcLinks.map((l) => `<a href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">${esc(l.label)} ↗</a>`).join(' · ')}${anyLive ? '' : '. Booking a sample stay is a demo and does not reserve a real room.'}</div>
      <p class="muted" style="margin-bottom:16px">${p.nights} night${p.nights > 1 ? 's' : ''} · ${anyLive ? '' : 'estimated '}prices per ${'bed/room'} per night · ${p.rooms} ${p.hotels.find((h) => h.id === p.hotelSel).tier === 0 ? 'bed' : 'room'}${p.rooms > 1 ? 's' : ''} for your group</p>
      <div class="h-grid">${p.hotels.slice().sort((a, b) => a.price - b.price).map((h) => {
        const isSel = h.id === p.hotelSel;
        return `<div class="glass h-card ${isSel ? 'sel' : ''}">
          <div class="h-img" style="background:linear-gradient(135deg, ${d.grad[0]}, ${d.grad[1]})"><span class="tag h-tier">${tierName[h.tier]}</span>${h.live ? (h.rating ? `<span class="h-rating">⭐ ${h.rating}</span>` : '') : '<span class="h-rating">Sample</span>'}${h.emoji}</div>
          <div class="h-body">
            <h4>${esc(h.name)} ${h.live ? '<span class="live-badge" title="Fetched live from ' + esc(h.source || 'a hotel API') + '">🟢 Live</span>' : '<span class="est-badge" title="Sample listing with an estimated price">Estimate</span>'}</h4>
            <div class="meta">${esc(h.type)}${h.dist ? ` · 📍 ${h.dist} km from centre` : ''}${h.live ? (h.reviews ? ` · ${h.reviews.toLocaleString('en-IN')} reviews` : '') : ''}</div>
            <div class="amen">${h.amen.map((a) => `<span>${esc(a)}</span>`).join('')}</div>
            <div class="perk">${h.live ? '✓ ' + esc(h.perk) : 'ℹ️ Typical price for this kind of stay here'}</div>
            <div class="h-price"><div><b>${h.live ? '' : '~'}${E.inr(h.price)}</b><small>per ${h.tier === 0 ? 'bed' : 'room'} / night</small></div>
              <div style="display:flex;gap:6px">${isSel ? '<span class="badge ai" style="align-self:center">✨ In plan</span>' : `<button class="btn btn-ghost btn-sm" data-hsel="${h.id}">Use in plan</button>`}<button class="btn btn-primary btn-sm" data-hbook="${h.id}">${h.live ? '🌐 Book on site ↗' : 'Demo booking'}</button></div>
            </div>
          </div></div>`;
      }).join('')}</div>`;
    $$('[data-hsel]').forEach((b) => b.addEventListener('click', () => { state.plan.hotelSel = b.dataset.hsel; E.recalc(state.plan); renderBudget(); renderStays(); FX.toast(`Stay updated · total ${E.inr(state.plan.budget.total)}`, '🏨'); }));
    $$('[data-hbook]').forEach((b) => b.addEventListener('click', () => { const h = state.plan.hotels.find((x) => x.id === b.dataset.hbook); if (h.live) { window.open(h.bookUrl || LiveStays.links(state.plan, h.name)[0].url, '_blank', 'noopener'); return; } B.bookHotel(state.plan, h); }));
  }

  // ---------- food ----------
  function foodEmoji(n) {
    n = n.toLowerCase();
    const map = [[/momo/, '🥟'], [/tea|chai/, '🍵'], [/lassi|milk/, '🥛'], [/coffee/, '☕'], [/fish|karimeen|trout/, '🐟'], [/prawn|lobster/, '🦐'], [/chocolate/, '🍫'], [/coconut/, '🥥'], [/pancake/, '🥞'], [/croissant|cr[eê]pe/, '🥐'], [/dosa|roti|paratha|kulcha|parotta|appam|puri|bread|khambir/, '🫓'], [/bebinca|petha|ghewar|pak|rosogolla|mishti|laddoo|malpua|khaja|chhena|jalebi|malaiyyo|varkey|churma|sweet/, '🍮'], [/thukpa|soup|thenthuk|stew/, '🍜'], [/roll|sandwich|vada|wrap|falafel|kachori|bhature/, '🌯'], [/biryani|rice|jadoh|bath|thali|sadya|dham|meal|prasad/, '🍛'], [/chicken|pork|mangsho|maas|meat|phagshapa/, '🍖'], [/paan/, '🌿']];
    const m = map.find(([re]) => re.test(n)); return m ? m[1] : '🍲';
  }
  function renderFood() {
    const d = state.plan.dest;
    $('#tab-food').innerHTML = `<p class="muted" style="margin-bottom:16px">Taste ${esc(d.name)} like a local — and for less. Prices are per plate at popular local joints.</p>
      <div class="food-grid">${d.foods.map((f, i) => `<div class="glass food-card reveal" style="transition-delay:${i * 60}ms"><span class="fe" style="animation-delay:${-i * 0.6}s">${foodEmoji(f[0])}</span><b>${esc(f[0])}</b><span>${esc(f[1])}</span></div>`).join('')}</div>
      <div class="glass tip-box" style="margin-top:18px"><h4>🍽️ Foodie rules for budget travellers</h4><ul class="hack-list">
        <li>Lunch thalis are often unlimited — make lunch your big meal.</li><li>Street food is safest where the turnover is high and food is cooked in front of you.</li>
        <li>Carry a refillable bottle — many cafés & stations have RO water points.</li><li>Temple langars & prasad meals (Amritsar, Puri, Manikaran) are free or nearly free.</li></ul></div>`;
    FX.reveal($('#tab-food'));
  }

  // ---------- tips ----------
  function renderTips() {
    const p = state.plan;
    const key = 'sn_pack_' + p.id;
    const done = new Set(JSON.parse(localStorage.getItem(key) || '[]'));
    $('#tab-tips').innerHTML = `<div class="tips-grid">
      <div class="glass tip-box"><h4>🎒 Packing checklist <small class="muted" id="packCount"></small></h4><div class="pack-progress"><i id="packBar"></i></div>
        <ul class="check-list">${p.packing.map((x, i) => `<li><label><input type="checkbox" data-pk="${i}" ${done.has(i) ? 'checked' : ''}/><span>${esc(x)}</span></label></li>`).join('')}</ul></div>
      <div class="glass tip-box"><h4>💰 Money-saving hacks</h4><ul class="hack-list">${p.tips.map((t) => `<li>${esc(t)}</li>`).join('')}</ul></div>
      <div class="glass tip-box"><h4>🗣️ Speak like a local <small class="muted">(tap to hear)</small></h4><div class="phrase-grid">${p.phrases.map(([a, b]) => `<div class="phrase" data-say="${esc(a)}"><b>${esc(a)}</b><small>${esc(b)}</small></div>`).join('')}</div></div>
      <div class="glass tip-box"><h4>🆘 Emergency numbers</h4><div class="sos-grid">${p.emergency.map(([ic, n, num]) => `<a class="sos" href="tel:${num}"><span>${ic}</span><b>${num}</b><small>${esc(n)}</small></a>`).join('')}</div>
        <p class="muted" style="margin-top:12px;font-size:.85rem">Save these offline. Share your live location with family while travelling solo.</p></div>
    </div>`;
    const upd = () => { const n = $$('[data-pk]:checked').length; $('#packBar').style.width = `${(n / p.packing.length) * 100}%`; $('#packCount').textContent = `${n}/${p.packing.length}`; };
    $$('[data-pk]').forEach((c) => c.addEventListener('change', () => {
      c.checked ? done.add(+c.dataset.pk) : done.delete(+c.dataset.pk);
      localStorage.setItem(key, JSON.stringify([...done])); upd();
      if (done.size === p.packing.length) { FX.toast('All packed! Shubh yatra 🧳', '🎉'); FX.confetti(90); }
    }));
    upd();
    $$('[data-say]').forEach((el) => el.addEventListener('click', () => {
      if (!('speechSynthesis' in window)) return;
      const u = new SpeechSynthesisUtterance(el.dataset.say); u.lang = 'hi-IN'; u.rate = 0.85;
      speechSynthesis.cancel(); speechSynthesis.speak(u);
    }));
  }

  // ---------- tabs ----------
  function switchTab(name) {
    $$('.tab').forEach((t) => t.classList.toggle('on', t.dataset.tab === name));
    $$('.tab-panel').forEach((p) => p.classList.toggle('on', p.id === 'tab-' + name));
    moveInk();
  }
  function moveInk() { const t = $('.tab.on'); if (!t) return; $('#tabInk').style.left = t.offsetLeft + 'px'; $('#tabInk').style.width = t.offsetWidth + 'px'; }
  let mapRenderedFor = null;
  function renderMap() {
    const p = state.plan;
    if (!p || !window.RouteMap) return;
    if (mapRenderedFor === p.id) return;
    mapRenderedFor = p.id;
    window.RouteMap.render(p.origin, p.dest);
  }
  $$('.tab').forEach((t) => t.addEventListener('click', () => {
    switchTab(t.dataset.tab);
    if (t.dataset.tab === 'map') renderMap();
    const top = $('#tabs').getBoundingClientRect().top; if (top < 70 || top > innerHeight * 0.6) $('#tabs').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }));
  addEventListener('resize', moveInk);

  // ---------- optional tabs: Food and Pack & Tips stay hidden until the traveller adds them ----------
  const OPT_TABS = [['food', '🍛 Food', 'Local dishes and where to eat'], ['tips', '🎒 Pack & Tips', 'What to carry, safety and money tips']];
  const optOn = () => { try { return JSON.parse(localStorage.getItem('yiq_opt_tabs') || '[]'); } catch { return []; } };
  function applyOptTabs(focus) {
    const on = optOn();
    OPT_TABS.forEach(([id]) => { const t = $(`.tab[data-tab="${id}"]`); if (t) t.hidden = !on.includes(id); });
    const cur = $('.tab.on');
    if (cur && cur.hidden) switchTab('itinerary');
    else moveInk();
    if (focus && on.includes(focus)) { switchTab(focus); }
    const add = $('#tabAdd'); if (add) add.textContent = on.length ? `＋ More (${on.length})` : '＋ More';
  }
  applyOptTabs();
  const addBtn = $('#tabAdd');
  if (addBtn) addBtn.addEventListener('click', () => {
    const body = Modal.open(`<h3>＋ Add to your results</h3><p class="sub">These are optional. Switch on the ones you want as tabs; your choice is remembered.</p>
      <div class="opt-list">${OPT_TABS.map(([id, label, desc]) => `<label class="opt-row"><input type="checkbox" data-opt="${id}" ${optOn().includes(id) ? 'checked' : ''} /><span><b>${esc(label)}</b><small>${esc(desc)}</small></span></label>`).join('')}</div>`, {});
    body.querySelectorAll('[data-opt]').forEach((cb) => cb.addEventListener('change', () => {
      const set = new Set(optOn()); cb.checked ? set.add(cb.dataset.opt) : set.delete(cb.dataset.opt);
      localStorage.setItem('yiq_opt_tabs', JSON.stringify([...set]));
      applyOptTabs(cb.checked ? cb.dataset.opt : null);
      if (cb.checked) Modal.close();
    }));
  });

  // ---------- result actions ----------
  $('#regenBtn').addEventListener('click', () => { if (!state.plan) return; state.variant++; generate({ ...state.plan.input, variant: state.variant }); });
  $('#saveTripBtn').addEventListener('click', () => {
    const saved = JSON.parse(localStorage.getItem('sn_saved') || '[]').filter((x) => x.id !== state.plan.id);
    saved.unshift(state.plan);
    localStorage.setItem('sn_saved', JSON.stringify(saved.slice(0, 20)));
    FX.toast('Trip saved to My Trips 💾', '✅'); updateTripCount();
  });
  $('#shareBtn').addEventListener('click', () => {
    const p = state.plan;
    const lines = [`🧭 My ${p.input.days}-day ${p.dest.name} trip plan (YatraIQ)`, `📍 ${p.origin.name} → ${p.dest.name} · ${p.input.start}`, `💰 Estimated total ~${E.inr(p.budget.total)} (~${E.inr(p.budget.perPerson)}/person), real costs may be a bit more or less`, '',
      ...p.days.map((d) => `Day ${d.n}: ${d.title} — ${d.slots.filter((s) => !['meal', 'stay'].includes(s.tag)).map((s) => s.title).slice(0, 3).join(', ')}`)];
    window.open('https://wa.me/?text=' + encodeURIComponent(lines.join('\n')), '_blank', 'noopener');
  });
  $('#printBtn').addEventListener('click', () => {
    const p = state.plan, b = p.budget, h = p.hotels.find((x) => x.id === p.hotelSel), o = selected(p, 'out'), r = selected(p, 'ret');
    const leg = (x) => (x ? `${esc(x.o.name)} ${x.o.number ? '#' + esc(x.o.number) : ''} — ${x.o.classes ? esc(x.o.classes[x.ci].name) : 'Local'} · ${esc(x.o.fromLbl || '')} ${esc(x.o.dep)} → ${esc(x.o.toLbl || '')} ${esc(x.o.arr)}` : '—');
    $('#printArea').innerHTML = `<h1><img src="assets/logo-mark.png" style="height:36px;vertical-align:middle"> ${p.input.days} days in ${esc(p.dest.name)}</h1><p>${esc(p.origin.name)} → ${esc(p.dest.name)}, ${esc(p.dest.state)} · from ${p.input.start} · ${p.input.adults} adult(s), ${p.input.kids} kid(s)</p>
      <h2>Budget — ${E.inr(b.total)} (${E.inr(b.perPerson)}/person)</h2><table><tr>${CAT.map(([, n]) => `<th>${n}</th>`).join('')}</tr><tr>${CAT.map(([k]) => `<td>${E.inr(b[k])}</td>`).join('')}</tr></table>
      <h2>Travel & stay</h2><table><tr><th>Onward</th><td>${leg(o)}</td></tr><tr><th>Return</th><td>${leg(r)}</td></tr><tr><th>Stay</th><td>${esc(h.name)} (${esc(h.type)}) · ${E.inr(h.price)}/night × ${p.nights} nights</td></tr></table>
      <h2>Itinerary</h2>${p.days.map((d) => `<div class="pday"><b>Day ${d.n} · ${esc(d.title)} (${d.date})</b><table>${d.slots.map((s) => `<tr><td>${esc(s.icon)} <b>${esc(s.title)}</b><br><small>${esc(s.desc)}</small></td><td style="width:90px">${s.cost ? '~' + E.inr(s.cost) : 'Free'}</td></tr>`).join('')}</table></div>`).join('')}
      <h2>Packing list</h2><p>${p.packing.map(esc).join(' · ')}</p><h2>Money hacks</h2><ul>${p.tips.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
      <p style="margin-top:14px;font-size:11px">Generated by YatraIQ · Prices are estimates — verify before booking. Emergency: 112</p>`;
    setTimeout(() => window.print(), 100);
  });

  // =========================================================
  // 7. EXPLORE GRID
  // =========================================================
  let exploreFilter = 'all';
  function renderExplore() {
    const q = ($('#exploreSearch').value || '').toLowerCase();
    const from = E.findOrigin($('#fromInput').value) ? $('#fromInput').value : 'Delhi';
    const m = new Date().getMonth() + 1;
    const list = DESTINATIONS.filter((d) => (exploreFilter === 'all' || (exploreFilter === 'inseason' ? d.best.includes(m) : d.tags.includes(exploreFilter))) && (!q || (d.name + d.state + d.tagline + d.tags.join(' ')).toLowerCase().includes(q)));
    $('#destGrid').innerHTML = list.length ? list.map((d, i) => `
      <article class="dest-card" data-dest="${d.id}" style="animation-delay:${Math.min(i, 12) * 40}ms">
        <div class="dc-img" style="background:${Scene.url(Scene.forDest(d), d.id)} center/cover">
          ${PH[d.id] ? `<img class="dc-photo" src="${PH[d.id].src}" alt="${esc(PH[d.id].subject)}, ${esc(d.name)}" loading="lazy" title="Photo: ${esc(PH[d.id].author)} · ${esc(PH[d.id].license)} · Wikimedia Commons" />` : ''}
          ${d.best.includes(m) ? '<span class="dc-tag">In season</span>' : ''}<span class="dc-emoji">${d.emoji}</span>
        </div>
        <div class="dc-body">
          <div class="dc-top"><h3>${esc(d.name)}</h3><span class="st">${esc(d.state)}</span></div>
          <p>${esc(d.tagline)}</p>
          <div class="dc-row"><div class="from">From ${esc(from)} · 4 days<b>${E.inr(E.estimateFrom(from, d))} <small>/ person</small></b></div><span class="go">Plan →</span></div>
        </div>
      </article>`).join('') : '<div class="empty" style="grid-column:1/-1"><span>🧭</span>No matches — try another search!</div>';
    $$('.dest-card').forEach((c) => {
      c.addEventListener('click', () => {
        $('#toInput').value = E.findDest(c.dataset.dest).name;
        $('#planner').scrollIntoView({ behavior: 'smooth' });
        $('#toInput').animate([{ boxShadow: '0 0 0 0 rgba(240,86,31,.5)' }, { boxShadow: '0 0 0 14px rgba(240,86,31,0)' }], { duration: 900, iterations: 2 });
        FX.toast(`${E.findDest(c.dataset.dest).name} selected — set dates & budget!`, E.findDest(c.dataset.dest).emoji);
      });
    });
  }
  $('#exploreSearch').addEventListener('input', renderExplore);
  $$('#exploreFilters button').forEach((b) => b.addEventListener('click', () => { $$('#exploreFilters button').forEach((x) => x.classList.toggle('on', x === b)); exploreFilter = b.dataset.v; renderExplore(); }));

  // =========================================================
  // 8. SURPRISE WHEEL
  // =========================================================
  function openWheel() {
    const from = E.findOrigin($('#fromInput').value) ? $('#fromInput').value : 'Delhi';
    const input = { from, start: $('#startDate').value || new Date().toISOString().slice(0, 10), days: state.days, adults: state.adults, kids: state.kids, budget: +$('#budget').value };
    let picks = E.surprisePicks(input);
    if (picks.length < 4) {
      const byCost = DESTINATIONS.filter((d) => d.name !== from).map((d) => ({ d, est: E.estimateFrom(from, d, input.days) * (input.adults + input.kids) })).sort((a, b) => a.est - b.est);
      picks = E.shuffle(byCost.slice(0, 14)).slice(0, 8); // cheapest-ish pool, but a fresh random 8 of it each time
    }
    const body = Modal.open(`<h3>🎡 Spin the Yatra Wheel</h3><p class="sub">Destinations that fit <b>${E.inr(input.budget)}</b> for ${input.adults + input.kids} from ${esc(from)} · in-season picks first</p>
      <div class="wheel-wrap"><div class="wheel-pin"></div><canvas id="wheel" width="760" height="760"></canvas><div class="wheel-hub"><img src="assets/logo-mark.png" alt=""></div></div>
      <div class="wheel-result" id="wheelRes"><p class="muted">Feeling lucky? Let destiny (and our AI) choose!</p></div>
      <div class="modal-foot" style="justify-content:center"><button class="btn btn-primary btn-lg shine" id="spinBtn">🎲 Spin!</button></div>`, { cls: 'wheel-modal' });
    const cv = body.querySelector('#wheel'), ctx = cv.getContext('2d'), n = picks.length, R = 380, seg = (2 * Math.PI) / n;
    const cols = ['#c0683a', '#6e8b6b', '#d9a066', '#8c5a3c', '#a8635a', '#55704f', '#b9894a', '#6f8a8c'];
    let angle = 0, spinning = false;
    const draw = () => {
      ctx.clearRect(0, 0, 760, 760); ctx.save(); ctx.translate(R, R); ctx.rotate(angle);
      picks.forEach((p, i) => {
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, R, i * seg, (i + 1) * seg); ctx.closePath();
        ctx.fillStyle = cols[i % cols.length]; ctx.fill(); ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.lineWidth = 3; ctx.stroke();
        ctx.save(); ctx.rotate(i * seg + seg / 2); ctx.textAlign = 'right'; ctx.fillStyle = '#fff'; ctx.textBaseline = 'middle';
        ctx.font = '700 30px Outfit, sans-serif'; ctx.fillText(p.d.name.length > 14 ? p.d.name.split(' ')[0] : p.d.name, R - 70, 0);
        ctx.font = '42px serif'; ctx.fillText(p.d.emoji, R - 18, 0); ctx.restore();
      });
      ctx.restore();
    };
    draw();
    body.querySelector('#spinBtn').addEventListener('click', () => {
      if (spinning) return; spinning = true;
      const target = Math.floor(Math.random() * n);
      // pointer is at top (-90deg). segment centre must land there.
      const final = -Math.PI / 2 - (target * seg + seg / 2);
      const start = angle, total = final - (start % (2 * Math.PI)) + 2 * Math.PI * (6 + Math.floor(Math.random() * 3));
      const t0 = performance.now(), dur = 4600;
      (function anim(now) {
        const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 4);
        angle = start + total * e; draw();
        if (k < 1) return requestAnimationFrame(anim);
        spinning = false;
        const p = picks[target];
        FX.confetti(120);
        body.querySelector('#wheelRes').innerHTML = `<h4>${p.d.emoji} ${esc(p.d.name)}!</h4><p class="muted">${esc(p.d.tagline)} · est. ${E.inr(p.est)} for your group</p><div style="display:flex;gap:10px;justify-content:center;margin-top:10px"><button class="btn btn-teal" id="goPlan">✨ Plan this trip</button></div>`;
        body.querySelector('#spinBtn').textContent = '🎲 Spin again';
        body.querySelector('#goPlan').addEventListener('click', () => { Modal.close(); $('#toInput').value = p.d.name; if (!E.findOrigin($('#fromInput').value)) $('#fromInput').value = from; generate(); });
      })(t0);
    });
  }

  // =========================================================
  // 9. MY TRIPS DRAWER
  // =========================================================
  function updateTripCount() {
    const n = B.all().filter((b) => b.status === 'CONFIRMED').length + JSON.parse(localStorage.getItem('sn_saved') || '[]').length;
    $('#tripCount').textContent = n;
  }
  document.addEventListener('bookings:changed', () => { updateTripCount(); if ($('#drawer').classList.contains('open')) renderDrawer(); });
  let drawerTab = 'bookings';
  function openDrawer(tab) { drawerTab = tab; $('#drawer').classList.add('open'); $('#drawerScrim').classList.add('open'); $('#drawer').setAttribute('aria-hidden', 'false'); renderDrawer(); }
  function closeDrawer() { $('#drawer').classList.remove('open'); $('#drawerScrim').classList.remove('open'); $('#drawer').setAttribute('aria-hidden', 'true'); }
  $('#drawerScrim').addEventListener('click', closeDrawer);
  $('[data-close-drawer]').addEventListener('click', closeDrawer);
  $$('.drawer-tabs button').forEach((b) => b.addEventListener('click', () => { drawerTab = b.dataset.dt; renderDrawer(); }));
  function renderDrawer() {
    $$('.drawer-tabs button').forEach((b) => b.classList.toggle('on', b.dataset.dt === drawerTab));
    const body = $('#drawerBody');
    if (drawerTab === 'bookings') {
      const list = B.all();
      body.innerHTML = list.length ? list.map((b, i) => `<div class="bk-item ${b.status === 'CANCELLED' ? 'cancelled' : ''}" style="animation-delay:${i * 50}ms">
        <div class="row"><b>${B.MODE_ICON[b.mode]} ${esc(b.title)}</b><span class="status ${b.status === 'CONFIRMED' ? 'ok' : 'cx'}">${b.status}</span></div>
        <small>${esc(b.sub)} · ${new Date(b.date + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</small>
        <div class="row"><small>${b.kind === 'hotel' ? 'Booking ID' : 'PNR'}: <b>${esc(b.pnr)}</b></small><b>${E.inr(b.amount)}</b></div>
        <div class="acts"><button class="btn btn-ghost btn-sm" data-view="${b.id}">👁️ View</button><button class="btn btn-ghost btn-sm" data-dl="${b.id}">📄 Download</button>${b.status === 'CONFIRMED' ? `<button class="btn btn-ghost btn-sm" data-cx="${b.id}">✕ Cancel</button>` : ''}</div>
      </div>`).join('') : '<div class="empty"><span>🎟️</span>No bookings yet.<br>Plan a trip and book trains, buses, flights or stays!</div>';
      const find = (id) => B.all().find((x) => x.id === id);
      $$('[data-view]', body).forEach((x) => x.addEventListener('click', () => B.showTicket(find(x.dataset.view))));
      $$('[data-dl]', body).forEach((x) => x.addEventListener('click', () => B.printTicket(find(x.dataset.dl))));
      $$('[data-cx]', body).forEach((x) => x.addEventListener('click', () => { if (confirm('Cancel this booking? (Demo — no refund processing)')) { B.cancel(x.dataset.cx); FX.toast('Booking cancelled', '🗑️'); } }));
    } else {
      const saved = JSON.parse(localStorage.getItem('sn_saved') || '[]');
      body.innerHTML = saved.length ? saved.map((p, i) => `<div class="bk-item" style="animation-delay:${i * 50}ms">
        <div class="row"><b>${p.dest.emoji} ${p.input.days} days in ${esc(p.dest.name)}</b><b>${E.inr(p.budget.total)}</b></div>
        <small>${esc(p.origin.name)} → ${esc(p.dest.name)} · ${p.input.start} · ${p.input.adults + p.input.kids} traveller(s)</small>
        <div class="acts"><button class="btn btn-ghost btn-sm" data-open="${p.id}">📂 Open</button><button class="btn btn-ghost btn-sm" data-del="${p.id}">🗑️ Delete</button></div>
      </div>`).join('') : '<div class="empty"><span>💾</span>No saved plans yet.<br>Tap “Save trip” on any plan.</div>';
      $$('[data-open]', body).forEach((x) => x.addEventListener('click', () => {
        state.plan = saved.find((p) => p.id === x.dataset.open);
        closeDrawer(); renderResults(); $('#results').hidden = false; $('#results').scrollIntoView({ behavior: 'smooth' });
      }));
      $$('[data-del]', body).forEach((x) => x.addEventListener('click', () => { localStorage.setItem('sn_saved', JSON.stringify(saved.filter((p) => p.id !== x.dataset.del))); updateTripCount(); renderDrawer(); }));
    }
  }

  // =========================================================
  gate();
})();
