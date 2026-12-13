/* =========================================================
   YatraIQ — "All of Bharat" UI
   • Smart autocomplete for From / To over every Indian town
   • Official Census 2011 stats + state-wise town directory
   ========================================================= */
(function () {
  const B = window.Bharat, E = window.Engine, { ORIGINS, DESTINATIONS } = window.DATA;
  if (!B) return;
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (n) => Number(n).toLocaleString('en-IN');
  const STATE_EMOJI = {
    'Andaman and Nicobar': '🏝️', 'Andhra Pradesh': '🌶️', 'Arunachal Pradesh': '🌄', 'Assam': '🍃', 'Bihar': '📿', 'Chandigarh': '🌹', 'Chhattisgarh': '🌳',
    'Dadra and Nagar Haveli and Daman and Diu': '⚓', 'Delhi': '🛕', 'Goa': '🏖️', 'Gujarat': '🦁', 'Haryana': '🌾', 'Himachal Pradesh': '🏔️', 'Jammu and Kashmir': '🛶',
    'Jharkhand': '⛏️', 'Karnataka': '🐘', 'Kerala': '🌴', 'Ladakh': '🏍️', 'Lakshadweep': '🐚', 'Madhya Pradesh': '🐅', 'Maharashtra': '🏰', 'Manipur': '💃',
    'Meghalaya': '🌧️', 'Mizoram': '🎋', 'Nagaland': '🪶', 'Odisha': '🎡', 'Puducherry': '🥐', 'Punjab': '✨', 'Rajasthan': '🐪', 'Sikkim': '🏞️', 'Tamil Nadu': '🛕',
    'Telangana': '💎', 'Tripura': '🏯', 'Uttar Pradesh': '🕌', 'Uttarakhand': '🧘', 'West Bengal': '🐯',
  };
  const UT = new Set(['Andaman and Nicobar', 'Chandigarh', 'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Jammu and Kashmir', 'Ladakh', 'Lakshadweep', 'Puducherry']);
  const badge = (t) => `<span class="bh-badge ${t.type === 'S' ? 's' : 'c'}">${t.type === 'S' ? 'Statutory' : 'Census town'}</span>`;

  // =========================================================
  // Autocomplete
  // =========================================================
  function autocomplete(input, kind) {
    input.removeAttribute('list');
    const wrap = input.parentElement;
    wrap.classList.add('ac-wrap');
    const box = document.createElement('div');
    box.className = 'ac-box'; box.hidden = true; box.setAttribute('role', 'listbox');
    wrap.appendChild(box);
    let items = [], active = -1;

    const curated = kind === 'from'
      ? ORIGINS.map((o) => ({ value: o.name, title: o.name, sub: `${o.state} · major hub${o.air ? ' · ✈️ airport' : ''}`, icon: '⭐', key: o.name.toLowerCase() }))
      : DESTINATIONS.map((d) => ({ value: d.name, title: d.name, sub: `${d.state} · ${d.tagline}`, icon: d.emoji, key: d.name.toLowerCase(), star: true }));
    const curatedKeys = new Set(curated.map((c) => c.key));

    function build(q) {
      const nq = q.trim().toLowerCase();
      if (!nq) return curated.slice(0, 7);
      const vs = B.variants(nq);
      const c = curated.filter((x) => vs.some((v) => x.key.includes(v)) || x.sub.toLowerCase().startsWith(nq)).slice(0, 3);
      const t = B.search(nq, 9 - c.length).filter((x) => !curatedKeys.has(x.name.toLowerCase())).map((x) => ({
        value: x.label, title: x.name, sub: `${x.district} district, ${x.state}${x.pop ? ' · ' + fmt(x.pop) + ' people' : ''}`,
        icon: x.pop >= 100000 ? '🏙️' : x.type === 'C' ? '🏡' : '🏘️', badge: badge(x),
      }));
      return c.concat(t);
    }
    function render() {
      items = build(input.value);
      active = -1;
      if (!items.length) { box.innerHTML = `<div class="ac-empty">No Indian town matches “${esc(input.value)}”. Check the spelling, or try the district name.</div>`; box.hidden = false; return; }
      box.innerHTML = (input.value.trim() ? '' : `<div class="ac-head">${kind === 'from' ? 'Popular hubs. Or type any of 7,800+ towns' : 'Hand-picked destinations. Or type any town'}</div>`) +
        items.map((it, i) => `<div class="ac-item" role="option" data-i="${i}"><span class="ac-ic">${it.icon}</span><span class="ac-txt"><b>${esc(it.title)}</b>${it.star ? '<span class="bh-badge g">Curated</span>' : ''}${it.badge || ''}<small>${esc(it.sub)}</small></span></div>`).join('');
      box.hidden = false;
    }
    function choose(i) {
      const it = items[i]; if (!it) return;
      input.value = it.value; box.hidden = true;
      input.dispatchEvent(new Event('change', { bubbles: true }));
    }
    function move(d) {
      const els = box.querySelectorAll('.ac-item'); if (!els.length) return;
      active = (active + d + els.length) % els.length;
      els.forEach((el, i) => el.classList.toggle('on', i === active));
      els[active].scrollIntoView({ block: 'nearest' });
    }
    input.addEventListener('input', render);
    input.addEventListener('focus', render);
    input.addEventListener('keydown', (e) => {
      if (box.hidden) return;
      if (e.key === 'ArrowDown') { e.preventDefault(); move(1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1); }
      else if (e.key === 'Enter' && active >= 0) { e.preventDefault(); choose(active); }
      else if (e.key === 'Escape' || e.key === 'Tab') box.hidden = true;
    });
    box.addEventListener('mousedown', (e) => { const el = e.target.closest('.ac-item'); if (el) { e.preventDefault(); choose(+el.dataset.i); } });
    document.addEventListener('click', (e) => { if (!wrap.contains(e.target)) box.hidden = true; });
  }

  // =========================================================
  // Use a town in the planner
  // =========================================================
  function useTown(t, as) {
    const input = $(as === 'from' ? '#fromInput' : '#toInput');
    input.value = t.label;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    if (window.Modal) Modal.close();
    document.getElementById('planner').scrollIntoView({ behavior: 'smooth' });
    input.animate([{ boxShadow: '0 0 0 0 rgba(240,86,31,.5)' }, { boxShadow: '0 0 0 14px rgba(240,86,31,0)' }], { duration: 900, iterations: 2 });
    if (window.FX) FX.toast(as === 'from' ? `Starting from ${t.name}. Now pick where to go!` : `${t.name}, ${t.state} it is! Set your dates and budget.`, as === 'from' ? '🛫' : '📍');
  }
  // =========================================================
  // Use my location (From field) — asks for location permission,
  // then snaps to the nearest of the 7,900+ towns so the route
  // can be built straight away.
  // =========================================================
  function nearestTown(lat, lng) {
    let best = null, bestD = Infinity;
    for (const t of B.towns) {
      const d = B.dist({ lat, lng }, t);
      if (d < bestD) { bestD = d; best = t; }
    }
    return best ? { t: best, km: bestD } : null;
  }
  function wireLocationButton() {
    const btn = $('#fromLocBtn');
    if (!btn) return;
    btn.addEventListener('click', () => {
      if (!('geolocation' in navigator)) {
        if (window.FX) FX.toast('Your browser can’t share location here — just type your city instead.', '🙈');
        return;
      }
      btn.disabled = true; const prev = btn.textContent; btn.textContent = '⏳';
      const reset = () => { btn.disabled = false; btn.textContent = prev; };
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          reset();
          const found = nearestTown(pos.coords.latitude, pos.coords.longitude);
          if (!found || found.km > 60) {
            if (window.FX) FX.toast('Couldn’t match that to an Indian town — type your city instead.', '🙈');
            return;
          }
          useTown(found.t, 'from');
        },
        (err) => {
          reset();
          const msg = err.code === 1 ? 'Location permission denied — you can still type your city to build the route.'
            : err.code === 2 ? 'Couldn’t detect your location — type your city instead.'
            : 'Location request timed out — try again or type your city.';
          if (window.FX) FX.toast(msg, '📍');
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 300000 },
      );
    });
  }

  const rowHTML = (t) => `<div class="bh-row">
      <div class="bh-row-main"><b>${esc(t.name)}</b> ${badge(t)}<small>${esc(t.district)} district · ${esc(t.civic)}${t.pop ? ' · ' + fmt(t.pop) + ' people' : ''}${t.exact ? '' : ' · <span title="Map position is approximate (district level)">≈ location</span>'}</small></div>
      <div class="bh-row-act"><button class="btn btn-ghost btn-sm" data-use="from" data-code="${t.code}">🛫 From here</button><button class="btn btn-primary btn-sm" data-use="to" data-code="${t.code}">📍 Go here</button></div>
    </div>`;
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-use][data-code]'); if (!b) return;
    const t = B.find('town:' + b.dataset.code); if (t) useTown(t, b.dataset.use);
  });

  // =========================================================
  // State directory modal
  // =========================================================
  function openState(i) {
    const st = B.stats.states[i], list = B.byState[i];
    let filter = 'all', sort = 'pop', q = '', shown = 150;
    const shade = 'linear-gradient(0deg, rgba(20,18,14,.82), rgba(20,18,14,.15) 75%)', sceneBg = window.Scene ? `${Scene.url('heritage', st.name)} center/cover` : '#7d5f3a';
    const body = Modal.open(`<div class="place-hero" id="bhHero" style="background:${shade}, ${sceneBg}">
      <h3>${STATE_EMOJI[st.name] || '📍'} ${esc(st.name)} <span class="bh-ut">${UT.has(st.name) ? 'Union Territory' : 'State'}</span></h3>
      <p class="sub">${fmt(st.towns)} towns in the directory: <b>${fmt(st.S)}</b> statutory and <b>${fmt(st.C)}</b> census towns (Census 2011)</p></div>
      <div class="bh-tools">
        <input type="search" id="bhStQ" placeholder="🔍 Search towns or districts in ${esc(st.name)}…" autocomplete="off" />
        <div class="chips" id="bhStF"><button data-v="all" class="on">All</button><button data-v="S">🏛️ Statutory</button><button data-v="C">🏡 Census</button></div>
        <div class="chips" id="bhStS"><button data-v="pop" class="on">By population</button><button data-v="az">A–Z</button></div>
      </div>
      <div class="bh-list" id="bhStList"></div>`, { wide: true });
    if (window.PlacePhoto) PlacePhoto.apply(body.querySelector('#bhHero'), { kind: 'state', name: st.name }, shade, sceneBg);
    const draw = () => {
      const nq = q.trim().toLowerCase();
      let rows = list.filter((t) => (filter === 'all' || t.type === filter) && (!nq || t.name.toLowerCase().includes(nq) || t.district.toLowerCase().includes(nq)));
      if (sort === 'az') rows = rows.slice().sort((a, b) => a.name.localeCompare(b.name));
      const el = body.querySelector('#bhStList');
      el.innerHTML = rows.length ? rows.slice(0, shown).map(rowHTML).join('') + (rows.length > shown ? `<button class="btn btn-ghost bh-more" id="bhMore">Show more (${fmt(rows.length - shown)} left)</button>` : '') : '<p class="muted" style="padding:20px;text-align:center">No towns match.</p>';
      const more = el.querySelector('#bhMore'); if (more) more.addEventListener('click', () => { shown += 300; draw(); });
    };
    body.querySelector('#bhStQ').addEventListener('input', (e) => { q = e.target.value; shown = 150; draw(); });
    const seg = (id, set) => body.querySelectorAll(`#${id} button`).forEach((b) => b.addEventListener('click', () => {
      body.querySelectorAll(`#${id} button`).forEach((x) => x.classList.toggle('on', x === b)); set(b.dataset.v); shown = 150; draw();
    }));
    seg('bhStF', (v) => { filter = v; }); seg('bhStS', (v) => { sort = v; });
    draw();
  }

  // =========================================================
  // Section render
  // =========================================================
  function renderSection() {
    const grid = $('#bhGrid'); if (!grid) return;
    const max = Math.max(...B.stats.states.map((s) => s.towns));
    grid.innerHTML = B.stats.states.slice().sort((a, b) => a.name.localeCompare(b.name)).map((s) => `
      <button class="bh-card reveal" data-state="${s.i}">
        <span class="bh-em">${STATE_EMOJI[s.name] || '📍'}</span>
        <span class="bh-name">${esc(s.name)}${UT.has(s.name) ? ' <i>UT</i>' : ''}</span>
        <span class="bh-count"><b>${fmt(s.towns)}</b> towns</span>
        <span class="bh-bar" title="${s.S} statutory · ${s.C} census"><i class="s" style="width:${(s.S / max) * 100}%"></i><i class="c" style="width:${(s.C / max) * 100}%"></i></span>
        <span class="bh-mini">🏛️ ${fmt(s.S)} · 🏡 ${fmt(s.C)}${s.top ? ` · Largest: ${esc(s.top.name)}` : ''}</span>
      </button>`).join('');
    grid.addEventListener('click', (e) => { const c = e.target.closest('[data-state]'); if (c) openState(+c.dataset.state); });
    if (window.FX) { FX.reveal(); grid.querySelectorAll('.bh-card').forEach((c) => FX.tilt && FX.tilt(c, 6)); }

    const s = B.stats, o = s.official;
    $('#bhNote').innerHTML = `Official Census of India 2011 totals: <b>${fmt(o.statutory)}</b> statutory towns + <b>${fmt(o.census)}</b> census towns = <b>${fmt(o.total)}</b> towns.
      You can search and plan for ${fmt(s.directory)} of them (${((s.directory / o.total) * 100).toFixed(1)}%): ${fmt(s.statutory)} statutory and ${fmt(s.census)} census towns.
      A few dozen tiny towns that merged or share a name are missing from the source list. Places are shown under today's states and UTs (Telangana, Ladakh, and Dadra &amp; Nagar Haveli and Daman &amp; Diu).
      Town list: Census of India 2011. Map positions: <a href="https://www.geonames.org/" target="_blank" rel="noopener">GeoNames</a> (CC BY 4.0). “≈ location” means the town is placed at its district centre.`;

    const input = $('#bhSearch'), res = $('#bhResults');
    input.addEventListener('input', () => {
      const q = input.value.trim();
      if (!q) { res.innerHTML = ''; return; }
      const hits = B.search(q, 12);
      res.innerHTML = hits.length ? hits.map((t) => rowHTML(t).replace('<b>', `<b>${STATE_EMOJI[t.state] || ''} `).replace('district ·', `district, ${esc(t.state)} ·`)).join('') : `<p class="muted" style="padding:14px">No town called “${esc(q)}”. Try another spelling, e.g. Darjiling or Darjeeling.</p>`;
    });
  }

  // =========================================================
  // Default the From field to the user's current location.
  // Only auto-fills quietly if location access was already
  // granted earlier (no surprise permission prompt on load) —
  // otherwise the 📍 button lets them opt in explicitly.
  // =========================================================
  function autoFillFromLocation() {
    const input = $('#fromInput'), quick = $('#qFrom');
    if (!input || !('geolocation' in navigator)) return;
    // "From" always starts as the traveller's current location (it replaces any
    // remembered value). If they type or pick a place themselves first, we leave it alone.
    let touched = false;
    [input, quick].forEach((el) => el && el.addEventListener('input', () => { touched = true; }));
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (touched) return;
        const found = nearestTown(pos.coords.latitude, pos.coords.longitude);
        if (!found || found.km > 60) return;
        input.value = found.t.label;
        input.dispatchEvent(new Event('change', { bubbles: true }));
        if (window.FX) FX.toast('Starting from your current location: ' + found.t.label, '📍');
      },
      () => {}, // denied / unavailable: keep the remembered or typed city
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 },
    );
  }

  window.BharatUI = { autocomplete, openState };
  function init() {
    autocomplete($('#fromInput'), 'from');
    autocomplete($('#toInput'), 'to');
    wireLocationButton();
    autoFillFromLocation();
    renderSection();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
