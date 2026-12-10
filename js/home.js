/* =========================================================
   YatraIQ — Home page: hero quick search, feature cards, deals
   ========================================================= */
(function () {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const E = window.Engine;

  // ---------- scenic backgrounds ----------
  $$('[data-scene]').forEach((el) => {
    const shade = el.classList.contains('deal') ? 'linear-gradient(180deg, rgba(18,16,12,.15), rgba(18,16,12,.62))' : 'linear-gradient(180deg, rgba(18,16,12,0) 35%, rgba(18,16,12,.6))';
    const ph = window.PHOTOS && PHOTOS[el.dataset.photo];
    el.style.background = `${shade}, ${ph ? `url('${ph.src}') center/cover, ` : ''}${Scene.url(el.dataset.scene, el.dataset.scene + 'home')} center/cover`;
    if (ph) el.title = `Photo: ${ph.subject} by ${ph.author} (${ph.license}, Wikimedia Commons)`;
  });

  // ---------- photo credits (required by the CC licences) ----------
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  $('#photoCredits').addEventListener('click', (e) => {
    e.preventDefault();
    const names = Object.fromEntries(window.DATA.DESTINATIONS.map((d) => [d.id, d.name]));
    Modal.open(`<h3>📷 Photo credits</h3><p class="sub">Destination photos come from Wikimedia Commons and are used under their free licences. Thank you to the photographers!</p><p class="sub">🎬 Footer background video: a 25-second loop cut from <i>india_video.mp4</i> (Andharban Forest, Western Ghats). The original video credits <b>4K Films By Adnan</b>.</p>
      <div class="credits">${Object.entries(window.PHOTOS || {}).map(([id, p]) => `<div class="credit"><img src="${p.src}" alt="" loading="lazy" /><div><b>${esc(names[id] || id)}</b>: ${esc(p.subject)}<small>by ${esc(p.author)} · ${p.licenseUrl ? `<a href="${esc(p.licenseUrl)}" target="_blank" rel="noopener">${esc(p.license)}</a>` : esc(p.license)} · <a href="${esc(p.page)}" target="_blank" rel="noopener">source</a></small></div></div>`).join('')}</div>`, { wide: true });
  });

  // ---------- full-size footer ----------
  $$('[data-jump="quick"]').forEach((a) => a.addEventListener('click', (e) => {
    e.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }); setTimeout(() => $('#qTo').focus({ preventScroll: true }), 600);
  }));
  $$('.footer [data-dest]').forEach((a) => a.addEventListener('click', (e) => {
    e.preventDefault();
    const d = E.findDest(a.dataset.dest); if (!d) return;
    $('#toInput').value = d.name; $('#qTo').value = d.name;
    $('#planner').scrollIntoView({ behavior: 'smooth' });
    FX.toast(`${d.name} selected. Set your dates and budget!`, d.emoji);
  }));
  $$('.footer [data-state-name]').forEach((a) => a.addEventListener('click', (e) => {
    e.preventDefault();
    const i = window.Bharat ? Bharat.states.indexOf(a.dataset.stateName) : -1;
    if (i >= 0 && window.BharatUI) BharatUI.openState(i); else $('#bharat').scrollIntoView({ behavior: 'smooth' });
  }));
  $('#footEmergency').addEventListener('click', (e) => {
    e.preventDefault();
    Modal.open(`<h3>🚨 Emergency numbers (India)</h3><p class="sub">Free to call from any phone, anywhere in India. Save them before you travel.</p>
      <div class="emg-grid">${window.DATA.EMERGENCY.map(([ic, name, no]) => `<a class="emg" href="tel:${no}"><span>${ic}</span><div><b>${no}</b><small>${name}</small></div></a>`).join('')}</div>`);
  });
  $('#themeLink').addEventListener('click', (e) => { e.preventDefault(); $('#themeBtn').click(); });

  // ---------- footer background video (loads only when the footer is near, pauses when off-screen) ----------
  const fv = $('#footVideo');
  if (fv && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    let loaded = false, inView = false;
    const tryPlay = () => { if (inView && document.visibilityState === 'visible') fv.play().catch(() => {}); };
    new IntersectionObserver(([en]) => {
      inView = en.isIntersecting;
      if (inView) {
        if (!loaded) { fv.querySelectorAll('source').forEach((s) => { s.src = s.dataset.src; }); fv.load(); loaded = true; }
        tryPlay();
      } else if (loaded) fv.pause();
    }, { rootMargin: '300px 0px' }).observe($('#footer'));
    document.addEventListener('visibilitychange', tryPlay); // browsers pause muted video in hidden tabs; resume on return
    fv.addEventListener('ended', () => { fv.currentTime = 0; tryPlay(); }); // recorded WebM has no fixed duration: restart manually
  }

  // ---------- hero quick search ----------
  const qDate = $('#qDate');
  const d = new Date(); d.setDate(d.getDate() + 14);
  qDate.min = new Date().toISOString().slice(0, 10);
  qDate.value = d.toISOString().slice(0, 10);
  if (window.BharatUI) { BharatUI.autocomplete($('#qFrom'), 'from'); BharatUI.autocomplete($('#qTo'), 'to'); }
  const last = JSON.parse(localStorage.getItem('sn_lastform') || 'null');
  if (last && last.from) $('#qFrom').value = last.from;

  // ---------- keep the hero quick search and the full planner in sync (both ways) ----------
  // Every value change is mirrored: typing, autocomplete picks, swap button, destination
  // cards, saved last trip… so a trip can be planned from either form with the same data.
  const qFrom = $('#qFrom'), qTo = $('#qTo'), qPax = $('#qPax'), qBudget = $('#qBudget'), qEnd = $('#qEnd');
  const pFrom = $('#fromInput'), pTo = $('#toInput'), pDate = $('#startDate'), pEnd = $('#endDate'), pAdults = $('#adultsOut'), pKids = $('#kidsOut'), pBudget = $('#budget');
  const IP = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
  const SP = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
  const desc = (el) => (el.tagName === 'SELECT' ? SP : IP);
  const raw = (el, v) => { if (desc(el).get.call(el) !== String(v)) desc(el).set.call(el, v); };
  let syncing = false;
  const once = (fn) => () => { if (syncing) return; syncing = true; try { fn(); } finally { syncing = false; } };
  const watch = (el, fn) => {
    const P = desc(el), run = once(fn);
    Object.defineProperty(el, 'value', { configurable: true, get() { return P.get.call(this); }, set(v) { P.set.call(this, v); run(); } });
    el.addEventListener('input', run); el.addEventListener('change', run);
  };
  const fire = (el) => el.dispatchEvent(new Event('input'));

  // budget: the quick menu gets an extra "Up to ₹X" choice when the slider is set to an in-between amount
  function setQuickBudget(v) {
    v = Math.round(+v) || 0;
    let opt = [...qBudget.options].find((o) => +o.value === v);
    if (!opt) {
      opt = qBudget.querySelector('option[data-custom]') || document.createElement('option');
      opt.setAttribute('data-custom', ''); opt.value = String(v); opt.textContent = `Up to ${E.inr(v)}`;
      const after = [...qBudget.options].find((o) => !o.hasAttribute('data-custom') && +o.value > v);
      if (after) qBudget.insertBefore(opt, after); else qBudget.appendChild(opt);
    }
    raw(qBudget, opt.value);
  }
  const plannerPax = () => (Math.floor(+pAdults.value) || 1) + (Math.floor(+pKids.value) || 0);

  // quick → planner
  watch(qFrom, () => raw(pFrom, qFrom.value));
  watch(qTo, () => raw(pTo, qTo.value));
  const change = (el) => el.dispatchEvent(new Event('change'));
  // the planner keeps the trip length when the start moves, and may clamp the end date: copy its result back
  watch(qDate, () => { if (qDate.value) { raw(pDate, qDate.value); change(pDate); qEnd.min = qDate.value; if (pEnd.value) raw(qEnd, pEnd.value); } });
  watch(qEnd, () => { if (qEnd.value) { raw(pEnd, qEnd.value); change(pEnd); if (pEnd.value) raw(qEnd, pEnd.value); } });
  watch(qPax, () => {
    const total = Math.floor(+qPax.value);
    if (!(total >= 1)) return; // half-typed / empty: wait
    let kids = Math.floor(+pKids.value) || 0;
    if (total - kids < 1) kids = 0; // keep kids only if at least one adult is left
    raw(pKids, kids); fire(pKids);
    raw(pAdults, total - kids); fire(pAdults);
  });
  qPax.addEventListener('change', () => raw(qPax, plannerPax()));
  watch(qBudget, () => { raw(pBudget, qBudget.value); fire(pBudget); });

  // planner → quick
  watch(pFrom, () => raw(qFrom, pFrom.value));
  watch(pTo, () => raw(qTo, pTo.value));
  watch(pDate, () => { if (pDate.value) { raw(qDate, pDate.value); qEnd.min = pDate.value; } });
  watch(pEnd, () => { if (pEnd.value) raw(qEnd, pEnd.value); });
  watch(pAdults, () => raw(qPax, plannerPax()));
  watch(pKids, () => raw(qPax, plannerPax()));
  watch(pBudget, () => setQuickBudget(pBudget.value));

  // starting values: the planner holds the saved last trip
  syncing = true;
  if (pFrom.value) raw(qFrom, pFrom.value); else raw(pFrom, qFrom.value);
  if (pTo.value) raw(qTo, pTo.value); else raw(pTo, qTo.value);
  raw(pDate, qDate.value);
  if (pEnd.value) raw(qEnd, pEnd.value);
  qEnd.min = qDate.value;
  raw(qPax, plannerPax());
  setQuickBudget(pBudget.value);
  syncing = false;

  const flag = (el) => { el.closest('.q-f').classList.add('err'); setTimeout(() => el.closest('.q-f').classList.remove('err'), 1600); };
  $('#quickForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const from = qFrom.value.trim(), to = qTo.value.trim();
    if (!E.findOrigin(from)) { flag(qFrom); FX.toast('Where are you starting from? Pick a city or town.', '🛫'); return; }
    if (!to || !E.findDest(to)) { flag(qTo); FX.toast(to ? `“${to}” isn’t in our list of Indian towns. Try a suggestion.` : 'Where do you want to go?', '📍'); return; }
    if (!(Math.floor(+qPax.value) >= 1)) { flag(qPax); FX.toast('How many travellers?', '👥'); return; }
    if (!qDate.value) { flag(qDate); FX.toast('When does your trip start?', '📅'); return; }
    if (!qEnd.value || qEnd.value < qDate.value) { flag(qEnd); FX.toast('Pick an end date on or after the start date', '📅'); return; }
    // both forms already hold the same data, so just plan it
    $('#planForm').requestSubmit();
  });

  // ---------- feature cards ----------
  $('#featHills').addEventListener('click', () => { const f = $('#exploreFilters button[data-v="mountains"]'); if (f) f.click(); });

  // ---------- deals ----------
  $$('#dealChips button').forEach((btn) => btn.addEventListener('click', () => {
    $$('#dealChips button').forEach((x) => x.classList.toggle('on', x === btn));
    const v = btn.dataset.v;
    $$('#dealGrid .deal').forEach((c) => { c.hidden = v !== 'all' && !c.dataset.cat.split(' ').includes(v); });
  }));
  $$('.deal-code').forEach((btn) => btn.addEventListener('click', async () => {
    const code = btn.dataset.code;
    try { await navigator.clipboard.writeText(code); } catch (e) { /* clipboard may be blocked; the toast still shows the code */ }
    FX.toast(`Code ${code} copied. Use it at checkout.`, '🎟️');
  }));
})();
