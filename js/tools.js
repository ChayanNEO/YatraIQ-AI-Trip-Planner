/* =========================================================
   YatraIQ — Traveller tools (Menu)
   • Live GPS: real-time position, trail, speed, nearest town,
     a real road route to your destination (OSRM), distance/bearing,
     nearby help (OpenStreetMap)
   • Travel Emergency Intelligence: SOS, location sharing, live
     seasonal/regional advisories, nearby hospitals & police, playbooks
   • Local Etiquette & Cultural Assistant: state customs, phrases,
     festivals and an offline Q&A
   • Travel Negotiator: fair-price ranges, opening offers, scripts
   No sign-in. Everything runs in the browser.
   ========================================================= */
(function () {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const TD = window.TOOLS_DATA, B = window.Bharat, E = window.Engine, DATA = window.DATA;
  const inr = (v) => '₹' + Math.round(v).toLocaleString('en-IN');
  const r10 = (v) => Math.max(10, Math.round(v / 10) * 10);
  const rad = (x) => (x * Math.PI) / 180;
  const km = (a, b) => { const x = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2; return 12742 * Math.asin(Math.sqrt(x)); };
  const bearing = (a, b) => { const y = Math.sin(rad(b.lng - a.lng)) * Math.cos(rad(b.lat)); const x = Math.cos(rad(a.lat)) * Math.sin(rad(b.lat)) - Math.sin(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.cos(rad(b.lng - a.lng)); return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360; };
  const CARD = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const cardinal = (deg) => CARD[Math.round(deg / 45) % 8];
  const fmtKm = (k) => (k < 1 ? `${Math.round(k * 1000)} m` : `${k < 10 ? k.toFixed(1) : Math.round(k).toLocaleString('en-IN')} km`);
  const toast = (m, i) => (window.FX && FX.toast ? FX.toast(m, i) : null);
  const STATES = (B && B.states) || Object.keys(TD.CULTURE);

  // ---------------- where is the traveller? ----------------
  const ctx = { pos: null, near: null }; // near = { town, km }
  function nearestTown(lat, lng) {
    if (!B || !B.towns) return null;
    let best = null, bd = Infinity;
    const p = { lat, lng };
    for (const t of B.towns) {
      if (Math.abs(t.lat - lat) > 1 || Math.abs(t.lng - lng) > 1) continue;
      const d = km(p, t); if (d < bd) { bd = d; best = t; }
    }
    if (!best) for (const t of B.towns) { const d = km(p, t); if (d < bd) { bd = d; best = t; } }
    return best ? { town: best, km: bd } : null;
  }
  function tripDest() {
    try { const f = JSON.parse(localStorage.getItem('sn_lastform') || 'null'); const d = f && E.findDest(f.to); return d && Number.isFinite(d.lat) ? d : null; } catch { return null; }
  }
  const currentState = () => (ctx.near && ctx.near.town.state) || (tripDest() || {}).state || 'Delhi';
  const stateSelect = (id, sel) => `<select id="${id}" class="tl-select">${STATES.map((s) => `<option ${s === sel ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select>`;
  const mapsLink = (p) => `https://www.google.com/maps?q=${p.lat.toFixed(6)},${p.lng.toFixed(6)}`;
  const dirLink = (from, to) => `https://www.google.com/maps/dir/?api=1${from ? `&origin=${from.lat},${from.lng}` : ''}&destination=${to.lat},${to.lng}`;

  // one-off position (used by Emergency when GPS isn't running)
  function locateOnce() {
    if (ctx.pos) return Promise.resolve(ctx.pos);
    return new Promise((ok, bad) => {
      if (!navigator.geolocation) return bad(new Error('Location is not supported on this device'));
      navigator.geolocation.getCurrentPosition((p) => { setPos(p); ok(ctx.pos); }, (e) => bad(geoError(e)), { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 });
    });
  }
  function geoError(e) {
    if (!window.isSecureContext) return new Error('Location needs a secure page. Open the site from http://localhost:5500 or https.');
    return new Error({ 1: 'Location permission was denied. Allow location for this site in your browser settings, then try again.', 2: 'Your position is unavailable. Turn on GPS / location services and try again.', 3: 'Getting your location timed out. Move to open sky or check that location is on.' }[e && e.code] || (e && e.message) || 'Could not get your location');
  }
  function setPos(p) {
    const c = p.coords;
    const pos = { lat: c.latitude, lng: c.longitude, acc: c.accuracy, speed: c.speed, heading: c.heading, alt: c.altitude, t: p.timestamp || Date.now() };
    if (!ctx.near || !ctx.pos || km(ctx.pos, pos) > 0.3) ctx.near = nearestTown(pos.lat, pos.lng);
    ctx.pos = pos;
    return pos;
  }
  async function shareLocation() {
    let p;
    try { p = await locateOnce(); } catch (e) { toast(e.message, '📍'); return; }
    const where = ctx.near ? ` (near ${ctx.near.town.name}, ${ctx.near.town.state})` : '';
    const text = `My live location${where}: ${mapsLink(p)}`;
    if (navigator.share) { try { await navigator.share({ title: 'My location', text }); return; } catch { /* cancelled: fall through to copy */ } }
    try { await navigator.clipboard.writeText(text); toast('Location link copied: paste it in WhatsApp or SMS', '📋'); } catch { window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener'); }
  }

  // ---------------- nearby help (OpenStreetMap Overpass) ----------------
  const KINDS = { hospital: ['🏥', 'Hospital'], clinic: ['🩺', 'Clinic'], doctors: ['🩺', 'Doctor'], pharmacy: ['💊', 'Pharmacy'], police: ['👮', 'Police'], atm: ['🏧', 'ATM'], fuel: ['⛽', 'Fuel'], toilets: ['🚻', 'Toilets'], station: ['🚉', 'Railway station'] };
  const nearbyCache = {};
  const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];
  async function fetchNearby(p, kinds) {
    const key = `${p.lat.toFixed(3)},${p.lng.toFixed(3)}|${kinds.join(',')}`;
    if (nearbyCache[key]) return nearbyCache[key];
    const amen = kinds.filter((k) => k !== 'station');
    const run = async (radius) => {
      const q = `[out:json][timeout:20];(${amen.length ? `nwr(around:${radius},${p.lat},${p.lng})[amenity~"^(${amen.join('|')})$"];` : ''}${kinds.includes('station') ? `nwr(around:${radius},${p.lat},${p.lng})[railway=station];` : ''});out center 120;`;
      let j = null;
      for (const url of OVERPASS) { // public servers get busy: try mirrors in turn
        const ac = new AbortController(); const timer = setTimeout(() => ac.abort(), 12000);
        try {
          const res = await fetch(url, { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, signal: ac.signal });
          if (res.ok) { const jj = await res.json(); if (jj && Array.isArray(jj.elements)) { j = jj; break; } }
        } catch { /* next mirror */ } finally { clearTimeout(timer); }
      }
      if (!j) throw new Error('Nearby search is busy, try again in a minute');
      return (j.elements || []).map((el) => {
        const lat = el.lat ?? (el.center && el.center.lat), lng = el.lon ?? (el.center && el.center.lon);
        const kind = el.tags.railway === 'station' ? 'station' : el.tags.amenity;
        return { kind, name: el.tags.name || el.tags['name:en'] || KINDS[kind][1], phone: el.tags.phone || el.tags['contact:phone'] || '', lat, lng, km: km(p, { lat, lng }) };
      }).filter((x) => Number.isFinite(x.lat) && KINDS[x.kind]).sort((a, b) => a.km - b.km);
    };
    let list;
    try {
      list = await run(3000);
      if (list.length < 4) list = await run(10000);
    } catch (e) {
      list = await nominatimNearby(p, kinds); // Overpass down or busy: fall back to OSM Nominatim search
      if (!list.length) throw e;
    }
    nearbyCache[key] = list;
    return list;
  }
  // Fallback: OpenStreetMap Nominatim keyword search inside a box around the traveller (max 1 request/second)
  const NOM_Q = { hospital: 'hospital', clinic: 'clinic', doctors: 'doctor', pharmacy: 'pharmacy', police: 'police', atm: 'atm', fuel: 'fuel', toilets: 'toilets', station: 'railway station' };
  async function nominatimNearby(p, kinds) {
    const out = [], seen = new Set();
    const want = kinds.filter((k) => k !== 'doctors').slice(0, 4);
    for (const [i, k] of want.entries()) {
      if (i) await new Promise((r) => setTimeout(r, 1100));
      for (const d of [0.05, 0.15]) {
        const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=10&bounded=1&q=${encodeURIComponent(NOM_Q[k])}&viewbox=${p.lng - d},${p.lat + d},${p.lng + d},${p.lat - d}`;
        let res;
        try { res = await (await fetch(url, { headers: { Accept: 'application/json' } })).json(); } catch { res = []; }
        const hits = (res || []).filter((x) => (k === 'station' ? x.type === 'station' || x.category === 'railway' : x.type === k || x.category === 'amenity'));
        hits.forEach((x) => {
          if (seen.has(x.osm_id)) return; seen.add(x.osm_id);
          const lat = +x.lat, lng = +x.lon, kind = KINDS[x.type] ? x.type : k;
          out.push({ kind, name: x.name || KINDS[kind][1], phone: '', lat, lng, km: km(p, { lat, lng }) });
        });
        if (hits.length) break;
        await new Promise((r) => setTimeout(r, 1100));
      }
    }
    return out.sort((a, b) => a.km - b.km);
  }
  const nearbyHTML = (list, from) => (list.length ? list.slice(0, 14).map((x) => `<a class="tl-near" href="${dirLink(from, x)}" target="_blank" rel="noopener"><span class="tl-near-ic">${KINDS[x.kind][0]}</span><span><b>${esc(x.name)}</b><small>${KINDS[x.kind][1]} · ${fmtKm(x.km)} ${cardinal(bearing(from, x))}${x.phone ? ' · ' + esc(x.phone) : ''}</small></span><span class="tl-go">Directions ↗</span></a>`).join('') : '<p class="muted tl-empty">Nothing found nearby on OpenStreetMap. Use the emergency numbers above.</p>');

  // =========================================================
  // MENU PANEL
  // =========================================================
  const TOOLS = [
    ['gps', '🛰️', 'Live GPS', 'Your position, trail, speed and nearby help, updated live'],
    ['sos', '🚨', 'Travel Emergency Intelligence', 'SOS, share location, live advisories and what to do'],
    ['culture', '🙏', 'Local Etiquette & Culture', 'Customs, phrases and festivals for any state'],
    ['deal', '🤝', 'Travel Negotiator', 'Fair prices and scripts for local bargaining'],
  ];
  const panel = document.createElement('aside');
  panel.className = 'tl-panel'; panel.id = 'toolsPanel'; panel.setAttribute('aria-hidden', 'true'); panel.setAttribute('aria-label', 'Menu');
  const navLinks = $$('#navLinks a');
  panel.innerHTML = `
    <div class="tl-head"><b>Menu</b><button class="icon-btn" data-tl-close aria-label="Close menu">✕</button></div>
    <p class="tl-kicker">Traveller tools · no sign-in needed</p>
    <div class="tl-tools">${TOOLS.map(([id, ic, name, sub]) => `<button class="tl-tool" data-tool="${id}"><span class="tl-ic">${ic}</span><span><b>${name}</b><small>${sub}</small></span><span class="tl-arrow">→</span></button>`).join('')}</div>
    <div class="tl-live" id="tlLive" hidden></div>
    <p class="tl-kicker">Go to</p>
    <div class="tl-links" id="tlLinks"></div>`;
  // page links live in the Menu only (the top-bar copies are hidden but still drive the actions and trip count)
  const drawLinks = () => { $('#tlLinks', panel).innerHTML = navLinks.map((a, i) => `<a href="${esc(a.getAttribute('href'))}" data-nav="${i}">${a.innerHTML.replace(/\sid="[^"]*"/g, '')}</a>`).join(''); };
  drawLinks();
  document.body.appendChild(panel);
  const scrim = document.createElement('div'); scrim.className = 'tl-scrim'; document.body.appendChild(scrim);
  const openPanel = () => { drawLinks(); panel.classList.add('open'); scrim.classList.add('open'); panel.setAttribute('aria-hidden', 'false'); renderLive(); };
  const closePanel = () => { panel.classList.remove('open'); scrim.classList.remove('open'); panel.setAttribute('aria-hidden', 'true'); };
  $('#menuBtn').addEventListener('click', openPanel);
  scrim.addEventListener('click', closePanel);
  panel.addEventListener('click', (e) => {
    if (e.target.closest('[data-tl-close]')) return closePanel();
    const t = e.target.closest('[data-tool]'); if (t) { closePanel(); OPEN[t.dataset.tool](); return; }
    const n = e.target.closest('[data-nav]'); if (n) { e.preventDefault(); closePanel(); navLinks[+n.dataset.nav].click(); if (navLinks[+n.dataset.nav].getAttribute('href').startsWith('#') && navLinks[+n.dataset.nav].getAttribute('href') !== '#') location.hash = navLinks[+n.dataset.nav].getAttribute('href'); }
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && panel.classList.contains('open')) closePanel(); });

  // =========================================================
  // LIVE GPS
  // =========================================================
  const gps = { watch: null, track: [], dist: 0, started: 0, follow: true, map: null, L: null, layers: {}, target: null, view: null, nearby: null, route: null, manual: null, editingLoc: false };
  // "Where am I" for route/target/nearby purposes: a manually chosen starting point if set, else the real live GPS fix.
  // Raw ctx.pos (live sensor data) is left untouched so Share location / SOS always use the traveller's real position.
  function myPos() {
    return gps.manual ? { lat: gps.manual.lat, lng: gps.manual.lng, acc: null, speed: null, heading: null, alt: null, t: null } : ctx.pos;
  }
  const chip = document.createElement('button');
  chip.className = 'gps-chip'; chip.hidden = true; chip.setAttribute('aria-label', 'Open live GPS');
  chip.addEventListener('click', () => openGPS());
  document.body.appendChild(chip);

  function startGPS() {
    if (gps.watch != null) return;
    if (!navigator.geolocation) { toast('Location is not supported on this device', '📍'); return; }
    gps.started = Date.now(); gps.track = []; gps.dist = 0;
    gps.watch = navigator.geolocation.watchPosition(onPos, (e) => { const err = geoError(e); toast(err.message, '📍'); if (e.code === 1) stopGPS(); updateView(err.message); }, { enableHighAccuracy: true, maximumAge: 2000, timeout: 25000 });
    updateChip(); updateView();
  }
  function stopGPS() {
    if (gps.watch != null) navigator.geolocation.clearWatch(gps.watch);
    gps.watch = null; updateChip(); updateView(); renderLive();
  }
  function onPos(p) {
    const prev = gps.track[gps.track.length - 1];
    const pos = setPos(p);
    if (!prev) gps.track.push(pos);
    else {
      const d = km(prev, pos);
      // ignore GPS jitter: count movement only when it is larger than the accuracy circle
      if (d * 1000 > Math.max(8, Math.min(pos.acc || 30, 60) * 0.6)) { gps.dist += d; gps.track.push(pos); if (gps.track.length > 3000) gps.track.shift(); }
    }
    updateChip(); updateView(); renderLive();
  }
  function updateChip() {
    const on = gps.watch != null;
    chip.hidden = !on || !!gps.view;
    chip.innerHTML = `<i class="gps-dot"></i><span>Live${ctx.near ? ' · ' + esc(ctx.near.town.name) : ''}</span>`;
  }
  function renderLive() {
    const el = $('#tlLive'); if (!el) return;
    if (gps.watch == null || !ctx.pos) { el.hidden = true; return; }
    el.hidden = false;
    el.innerHTML = `<i class="gps-dot"></i><div><b>GPS is live</b><small>${ctx.near ? `Near ${esc(ctx.near.town.name)}, ${esc(ctx.near.town.state)}` : 'Locating…'} · ±${Math.round(ctx.pos.acc)} m</small></div>`;
  }

  function loadLeaflet() {
    if (window.L) return Promise.resolve(window.L);
    if (loadLeaflet.p) return loadLeaflet.p;
    loadLeaflet.p = new Promise((ok, bad) => {
      const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css'; document.head.appendChild(css);
      const s = document.createElement('script'); s.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js'; s.async = true;
      s.onload = () => ok(window.L); s.onerror = () => { loadLeaflet.p = null; bad(new Error('Map could not load (offline?)')); };
      document.head.appendChild(s);
    });
    return loadLeaflet.p;
  }

  // ---------------- starting point: live GPS by default, or a manually chosen town ----------------
  function renderLocMode() {
    const body = gps.view; if (!body) return;
    const el = $('#gpsLocMode', body); if (!el) return;
    if (gps.editingLoc) {
      el.innerHTML = `<div class="gps-target-row"><input id="gpsLocInput" placeholder="Any town or city in India" autocomplete="off" value="${esc(gps.manual ? gps.manual.name : '')}" /><button class="btn btn-sm btn-ghost" id="gpsLocGo">Set</button><button class="btn btn-sm btn-ghost" id="gpsLocCancel" title="Cancel">✕</button></div>`;
      if (window.BharatUI) BharatUI.autocomplete($('#gpsLocInput', body), 'to');
      $('#gpsLocGo', body).addEventListener('click', setManualLoc);
      $('#gpsLocInput', body).addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); setManualLoc(); } });
      $('#gpsLocInput', body).addEventListener('change', setManualLoc); // picking a suggestion applies instantly, no "Set" click needed
      $('#gpsLocCancel', body).addEventListener('click', () => { gps.editingLoc = false; renderLocMode(); });
      $('#gpsLocInput', body).focus();
    } else if (gps.manual) {
      el.innerHTML = `<div class="gps-loc-chip"><span>📍 ${esc(gps.manual.name)}, ${esc(gps.manual.state)}</span><small>Manually set — live sensor stats are off while this is on</small></div>
        <div class="gps-loc-actions"><button class="btn btn-sm btn-ghost" id="gpsLocEdit">✏️ Change</button><button class="btn btn-sm btn-ghost" id="gpsLocLive" title="Use my live location">📡 Use live location</button></div>`;
      $('#gpsLocEdit', body).addEventListener('click', () => { gps.editingLoc = true; renderLocMode(); });
      $('#gpsLocLive', body).addEventListener('click', () => { gps.manual = null; afterLocChange(); });
    } else {
      el.innerHTML = `<div class="gps-loc-chip live"><span>📡 Using your live location</span><small>${ctx.near ? `Near ${esc(ctx.near.town.name)}, ${esc(ctx.near.town.state)}` : 'Waiting for a GPS fix…'}</small></div>
        <div class="gps-loc-actions"><button class="btn btn-sm btn-ghost" id="gpsLocEdit">✏️ Set a different starting point</button></div>`;
      $('#gpsLocEdit', body).addEventListener('click', () => { gps.editingLoc = true; renderLocMode(); });
    }
  }
  function setManualLoc() {
    const body = gps.view; if (!body) return;
    const v = $('#gpsLocInput', body).value.trim(); const d = v && E.findDest(v);
    if (!d || !Number.isFinite(d.lat)) { toast('Pick a town from the suggestions', '📍'); return; }
    gps.manual = { name: d.name, state: d.state, lat: d.lat, lng: d.lng };
    gps.editingLoc = false;
    afterLocChange();
  }
  function afterLocChange() {
    gps.route = null; lastRouteTarget = null; lastRoutePos = null; lastNearPos = null;
    renderLocMode(); drawMap(true); updateView(); // updateView triggers a fresh nearby/route fetch since the caches above were just cleared
  }

  function openGPS() {
    const body = Modal.open(`<h3>🛰️ Live GPS</h3><p class="sub">Your live position on the map, updated as you move. Nothing is sent to us: the location stays in this browser.</p>
      <div class="gps-wrap">
        <div class="gps-map-box"><div id="gpsMap" class="gps-map"><div class="gps-map-msg" id="gpsMapMsg">Loading map…</div></div>
          <div class="gps-map-tools"><button class="btn btn-sm btn-ghost" id="gpsCenter" title="Follow my position">◎ Recenter</button><button class="btn btn-sm btn-ghost" id="gpsFit" title="Show me and my destination">⤢ Fit route</button></div></div>
        <div class="gps-side">
          <div class="gps-target gps-loc" id="gpsLocBox"><label>Starting point</label><div id="gpsLocMode"></div></div>
          <div class="gps-status" id="gpsStatus"></div>
          <div class="gps-stats" id="gpsStats"></div>
          <div class="gps-target"><label>Navigate to</label><div class="gps-target-row"><input id="gpsTarget" placeholder="Any town or city in India" value="${esc(gps.target ? gps.target.name : '')}" autocomplete="off" /><button class="btn btn-sm btn-ghost" id="gpsTargetGo">Set</button></div><div id="gpsTargetInfo" class="gps-target-info"></div></div>
          <div class="gps-actions"><button class="btn btn-primary" id="gpsToggle"></button><button class="btn btn-ghost" id="gpsShare">📤 Share location</button><a class="btn btn-ghost" id="gpsDir" target="_blank" rel="noopener">🧭 Directions</a></div>
        </div>
      </div>
      <div class="gps-near-head"><h4>Nearby help</h4><div class="chips" id="gpsNearChips">${[['hospital,clinic,doctors', '🏥 Medical'], ['police', '👮 Police'], ['pharmacy', '💊 Pharmacy'], ['atm', '🏧 ATM'], ['fuel', '⛽ Fuel'], ['station', '🚉 Station'], ['toilets', '🚻 Toilets']].map(([k, l], i) => `<button data-k="${k}" class="${i === 0 ? 'on' : ''}">${l}</button>`).join('')}</div></div>
      <div id="gpsNear" class="tl-near-list"><p class="muted tl-empty">Start GPS to see what is around you.</p></div>
      <p class="tl-foot">Map © OpenStreetMap contributors. Road route by OSRM (follows real roads, not a straight line). Nearby places from OpenStreetMap (Overpass). Directions open in Google Maps.</p>`, { wide: true });
    gps.view = body; gps.follow = true; gps.nearby = 'hospital,clinic,doctors'; gps.editingLoc = false;
    updateChip();
    Modal.onClose = () => { if (gps.map) { gps.map.remove(); gps.map = null; gps.layers = {}; } gps.view = null; updateChip(); };
    renderLocMode();
    if (window.BharatUI) BharatUI.autocomplete($('#gpsTarget', body), 'to');
    const setTarget = () => {
      const v = $('#gpsTarget', body).value.trim(); const d = v && E.findDest(v);
      if (!d || !Number.isFinite(d.lat)) { toast('Pick a town from the suggestions', '📍'); return; }
      gps.target = { name: d.name, state: d.state, lat: d.lat, lng: d.lng }; drawMap(true); updateView();
    };
    $('#gpsTargetGo', body).addEventListener('click', setTarget);
    $('#gpsTarget', body).addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); setTarget(); } });
    $('#gpsTarget', body).addEventListener('change', setTarget); // picking a suggestion (click or Enter) routes instantly, no "Set" click needed
    $('#gpsToggle', body).addEventListener('click', () => (gps.watch == null ? startGPS() : stopGPS()));
    $('#gpsShare', body).addEventListener('click', shareLocation);
    $('#gpsCenter', body).addEventListener('click', () => { gps.follow = true; const p = myPos(); if (gps.map && p) gps.map.setView([p.lat, p.lng], Math.max(gps.map.getZoom(), 15)); });
    $('#gpsFit', body).addEventListener('click', () => drawMap(true));
    $$('#gpsNearChips button', body).forEach((b) => b.addEventListener('click', () => { $$('#gpsNearChips button', body).forEach((x) => x.classList.toggle('on', x === b)); gps.nearby = b.dataset.k; loadNearby(true); }));
    loadLeaflet().then((L) => {
      if (gps.view !== body) return;
      gps.L = L;
      const p0 = myPos();
      const start = p0 ? [p0.lat, p0.lng] : gps.target ? [gps.target.lat, gps.target.lng] : [22.6, 79.0];
      gps.map = L.map($('#gpsMap', body), { zoomControl: true, attributionControl: true }).setView(start, p0 ? 15 : gps.target ? 10 : 4);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap contributors' }).addTo(gps.map);
      gps.map.on('dragstart', () => { gps.follow = false; });
      $('#gpsMapMsg', body) && $('#gpsMapMsg', body).remove();
      drawMap(!p0);
    }).catch((e) => { const m = $('#gpsMapMsg', body); if (m) m.textContent = e.message + ' Your live position still updates on the right.'; });
    if (gps.watch == null) startGPS();
    updateView();
  }

  function drawMap(fit) {
    const L = gps.L, map = gps.map; if (!L || !map) return;
    const ly = gps.layers, p = myPos();
    if (p) {
      const ll = [p.lat, p.lng];
      if (gps.manual) {
        if (ly.acc) { map.removeLayer(ly.acc); ly.acc = null; }
        if (ly.trail) { map.removeLayer(ly.trail); ly.trail = null; }
        if (!ly.me || !ly.meManual) {
          if (ly.me) map.removeLayer(ly.me);
          ly.me = L.marker(ll, { icon: L.divIcon({ className: 'gps-manual-pin', html: '📍', iconSize: [26, 26], iconAnchor: [13, 24] }), zIndexOffset: 1000, title: 'Starting point (manually set)' }).addTo(map);
          ly.meManual = true;
        } else ly.me.setLatLng(ll);
      } else {
        if (ly.meManual) { map.removeLayer(ly.me); ly.me = null; ly.meManual = false; }
        if (!ly.me) {
          ly.acc = L.circle(ll, { radius: p.acc || 30, color: '#f0561f', weight: 1, fillColor: '#f0561f', fillOpacity: 0.12 }).addTo(map);
          ly.me = L.marker(ll, { icon: L.divIcon({ className: 'gps-me', html: '<i></i>', iconSize: [22, 22] }), zIndexOffset: 1000, title: 'You are here' }).addTo(map);
        } else { ly.me.setLatLng(ll); if (ly.acc) ly.acc.setLatLng(ll).setRadius(p.acc || 30); }
        const pts = gps.track.map((pt) => [pt.lat, pt.lng]);
        if (!ly.trail) ly.trail = L.polyline(pts, { color: '#1f4d3f', weight: 4, opacity: 0.8 }).addTo(map); else ly.trail.setLatLngs(pts);
      }
    }
    if (gps.target) {
      const tl = [gps.target.lat, gps.target.lng];
      if (!ly.target) ly.target = L.marker(tl, { icon: L.divIcon({ className: 'gps-flag', html: '🚩', iconSize: [26, 26], iconAnchor: [6, 24] }), title: gps.target.name }).addTo(map);
      else ly.target.setLatLng(tl);
      ly.target.bindTooltip(esc(gps.target.name));
      const roadPts = gps.route && gps.route.coords && gps.route.coords.length > 1 ? gps.route.coords : null;
      if (roadPts) {
        if (!ly.route) ly.route = L.polyline(roadPts, { color: '#1f4d3f', weight: 5, opacity: 0.85, lineJoin: 'round' }).addTo(map); else ly.route.setLatLngs(roadPts);
        if (ly.line) { map.removeLayer(ly.line); ly.line = null; }
      } else {
        if (ly.route) { map.removeLayer(ly.route); ly.route = null; }
        const line = p ? [[p.lat, p.lng], tl] : [];
        if (!ly.line) ly.line = L.polyline(line, { color: '#f0561f', weight: 2, dashArray: '6 8', opacity: 0.9 }).addTo(map); else ly.line.setLatLngs(line);
      }
    } else {
      if (ly.route) { map.removeLayer(ly.route); ly.route = null; }
      if (ly.line) { map.removeLayer(ly.line); ly.line = null; }
    }
    if (fit) {
      const b = ly.route ? ly.route.getLatLngs().slice() : [];
      if (!b.length) { if (p) b.push([p.lat, p.lng]); if (gps.target) b.push([gps.target.lat, gps.target.lng]); }
      if (b.length >= 2) { gps.follow = false; map.fitBounds(b, { padding: [40, 40], maxZoom: 15 }); } else if (b.length) map.setView(b[0], p ? 15 : 10);
    } else if (gps.follow && !gps.manual && p) map.panTo([p.lat, p.lng], { animate: true });
  }

  let lastNearPos = null;
  async function loadNearby(force) {
    const body = gps.view, p = myPos(); if (!body || !p) return;
    if (!force && lastNearPos && km(lastNearPos, p) < 0.5) return; // refresh after moving 500 m
    lastNearPos = { ...p };
    const box = $('#gpsNear', body); box.innerHTML = '<p class="muted tl-empty">Searching around you…</p>';
    try {
      const list = await fetchNearby(p, gps.nearby.split(','));
      if (gps.view !== body) return;
      box.innerHTML = nearbyHTML(list, p);
      if (gps.map && gps.L) {
        if (gps.layers.near) gps.layers.near.remove();
        gps.layers.near = gps.L.layerGroup(list.slice(0, 14).map((x) => gps.L.marker([x.lat, x.lng], { icon: gps.L.divIcon({ className: 'gps-poi', html: KINDS[x.kind][0], iconSize: [24, 24] }), title: x.name }).bindTooltip(esc(x.name)))).addTo(gps.map);
      }
    } catch (e) { box.innerHTML = `<p class="muted tl-empty">${esc(e.message || 'Nearby search failed')}. <a href="https://www.google.com/maps/search/${encodeURIComponent((gps.nearby.split(',')[0]) + ' near me')}" target="_blank" rel="noopener">Search on Google Maps ↗</a></p>`; }
  }

  // ---------------- road route (OSRM — follows real roads, not a straight line) ----------------
  async function fetchRoadRoute(from, to) {
    const url = `https://router.project-osrm.org/route/v1/driving/${from.lng},${from.lat};${to.lng},${to.lat}?overview=full&geometries=geojson`;
    const ac = new AbortController(); const timer = setTimeout(() => ac.abort(), 12000);
    try {
      const res = await fetch(url, { signal: ac.signal });
      const j = await res.json();
      if (!res.ok || j.code !== 'Ok' || !j.routes || !j.routes.length) return null;
      const r = j.routes[0];
      return { coords: r.geometry.coordinates.map(([lng, lat]) => [lat, lng]), km: r.distance / 1000, mins: r.duration / 60 };
    } catch { return null; } finally { clearTimeout(timer); }
  }
  let lastRoutePos = null, lastRouteTarget = null, routeReq = 0;
  async function loadRoute(force) {
    const body = gps.view, p = myPos(); if (!body || !p || !gps.target) return;
    const targetChanged = lastRouteTarget !== gps.target;
    if (targetChanged) { gps.route = null; lastRouteTarget = gps.target; lastRoutePos = null; }
    if (!force && !targetChanged && gps.route && lastRoutePos && km(lastRoutePos, p) < 1) return; // refresh only after moving 1 km
    const reqTarget = gps.target, reqPos = { ...p };
    lastRoutePos = reqPos;
    const myReq = ++routeReq;
    const r = await fetchRoadRoute(reqPos, reqTarget);
    if (myReq !== routeReq || gps.view !== body || gps.target !== reqTarget) return; // stale: target or modal changed meanwhile
    if (r) gps.route = r; // on failure, keep any previous good route for this target rather than blanking it
    drawMap(false);
    renderTargetInfo();
  }

  function renderTargetInfo() {
    const body = gps.view; if (!body) return;
    const p = myPos(), info = $('#gpsTargetInfo', body), dir = $('#gpsDir', body);
    if (!info) return;
    if (gps.target) {
      const d = p ? km(p, gps.target) : null;
      const rt = p && gps.route && lastRouteTarget === gps.target ? gps.route : null;
      const road = rt ? rt.km : (d != null ? d * 1.3 : null);
      const spd = p && p.speed > 2 ? p.speed * 3.6 : 40;
      const etaMin = rt ? rt.mins : (road != null ? (road / spd) * 60 : null);
      const etaStr = etaMin != null ? (etaMin < 60 ? `${Math.round(etaMin)} min` : `${(etaMin / 60).toFixed(1)} h`) : '';
      info.innerHTML = d != null
        ? `<b>${esc(gps.target.name)}</b> is <b>${fmtKm(d)}</b> away (straight line) towards <b>${cardinal(bearing(p, gps.target))}</b> · ${rt ? `<b>${fmtKm(road)}</b> by road route, ~${etaStr}` : `about ${fmtKm(road)} by road (estimate), ~${etaStr} at ${Math.round(spd)} km/h`}`
        : `<b>${esc(gps.target.name)}</b>, ${esc(gps.target.state || '')}`;
      dir.href = dirLink(p, gps.target); dir.removeAttribute('aria-disabled');
    } else { info.innerHTML = '<span class="muted">Plan a trip or pick a town to see distance and direction.</span>'; dir.href = p ? mapsLink(p) : '#'; }
  }

  function updateView(errMsg) {
    const body = gps.view; if (!body) return;
    const on = gps.watch != null, p = ctx.pos;
    $('#gpsToggle', body).textContent = on ? '■ Stop GPS' : '▶ Start live GPS';
    $('#gpsStatus', body).innerHTML = errMsg ? `<span class="gps-err">⚠️ ${esc(errMsg)}</span>` : on ? (p ? `<span class="gps-on"><i class="gps-dot"></i>Live · updated ${new Date(p.t).toLocaleTimeString('en-IN')}</span>` : '<span class="gps-on"><i class="gps-dot"></i>Finding your position… allow location if asked</span>') : '<span class="muted">GPS is off</span>';
    const mins = gps.started && on ? Math.round((Date.now() - gps.started) / 60000) : 0;
    const stat = (k, v) => `<div><small>${k}</small><b>${v}</b></div>`;
    $('#gpsStats', body).innerHTML = gps.manual
      ? '<p class="muted">Using a manually set starting point — live sensor stats (speed, heading, accuracy) need live GPS. Switch back with “📡 Use live location” above.</p>'
      : (p ? [
        stat('Near', ctx.near ? `${esc(ctx.near.town.name)}<em>${esc(ctx.near.town.district)}, ${esc(ctx.near.town.state)} · ${fmtKm(ctx.near.km)}</em>` : '—'),
        stat('Coordinates', `${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}`),
        stat('Accuracy', `±${Math.round(p.acc)} m`),
        stat('Speed', p.speed != null && p.speed >= 0 ? `${(p.speed * 3.6).toFixed(p.speed * 3.6 < 10 ? 1 : 0)} km/h` : '—'),
        stat('Heading', p.heading != null && !Number.isNaN(p.heading) ? `${Math.round(p.heading)}° ${cardinal(p.heading)}` : '—'),
        stat('Altitude', p.alt != null ? `${Math.round(p.alt)} m` : '—'),
        stat('Travelled', fmtKm(gps.dist)),
        stat('Tracking', on ? `${mins} min` : '—'),
      ].join('') : '<p class="muted">Your live stats appear here once GPS has a fix.</p>');
    if (!gps.editingLoc && !gps.manual) renderLocMode(); // keep the "near <town>" live subtitle fresh; skip while typing or when manual (static)
    renderTargetInfo();
    drawMap(false);
    const mp = myPos();
    if (mp) { loadNearby(false); if (gps.target) loadRoute(false); }
  }

  // =========================================================
  // TRAVEL EMERGENCY INTELLIGENCE
  // =========================================================
  function openSOS() {
    let st = currentState();
    const month = new Date().getMonth() + 1;
    const mName = new Date().toLocaleString('en-IN', { month: 'long' });
    const body = Modal.open(`<h3>🚨 Travel Emergency Intelligence</h3><p class="sub">One-tap help, live advice for where you are, and step-by-step guides. Works without sign-in.</p>
      <div class="sos-top">
        <a class="sos-call" href="tel:112"><span>📞</span><b>Call 112</b><small>Police · Fire · Ambulance</small></a>
        <button class="sos-btn" id="sosShare"><span>📤</span><b>Share my location</b><small>Send a map link to family</small></button>
        <button class="sos-btn" id="sosNear"><span>🏥</span><b>Nearest help</b><small>Hospitals, police, pharmacies</small></button>
      </div>
      <div id="sosNearList" class="tl-near-list" hidden></div>
      <div class="sos-ctx"><span>Advice for</span>${stateSelect('sosState', st)}<span class="muted">in ${mName}</span><span class="sos-where" id="sosWhere"></span></div>
      <div id="sosAdv" class="sos-adv"></div>
      <h4 class="tl-h4">Emergency numbers (free from any phone)</h4>
      <div class="emg-grid">${TD.NUMBERS.map(([ic, name, no]) => `<a class="emg" href="tel:${no}"><span>${ic}</span><div><b>${no}</b><small>${esc(name)}</small></div></a>`).join('')}</div>
      <h4 class="tl-h4">What to do if…</h4>
      <div class="tl-acc">${TD.PLAYBOOKS.map(([ic, t, steps]) => `<details><summary><span>${ic}</span>${esc(t)}</summary><ol>${steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol></details>`).join('')}</div>`, { wide: true });
    const drawAdv = () => {
      $('#sosAdv', body).innerHTML = TD.advisories(st, month).map((a) => `<div class="adv adv-${a.level}"><span class="adv-ic">${a.icon}</span><div><b>${esc(a.title)}</b><span class="adv-lvl">${{ high: 'High', medium: 'Caution', info: 'Good to know' }[a.level]}</span><p>${esc(a.text)}</p></div></div>`).join('');
      $('#sosWhere', body).textContent = ctx.near ? `📍 You are near ${ctx.near.town.name}` : '';
    };
    drawAdv();
    $('#sosState', body).addEventListener('change', (e) => { st = e.target.value; drawAdv(); });
    $('#sosShare', body).addEventListener('click', shareLocation);
    $('#sosNear', body).addEventListener('click', async () => {
      const box = $('#sosNearList', body); box.hidden = false; box.innerHTML = '<p class="muted tl-empty">Getting your location…</p>';
      try {
        const p = await locateOnce();
        if (ctx.near && ctx.near.town.state !== st) { st = ctx.near.town.state; $('#sosState', body).value = st; }
        drawAdv();
        box.innerHTML = '<p class="muted tl-empty">Searching for hospitals, police and pharmacies…</p>';
        box.innerHTML = nearbyHTML(await fetchNearby(p, ['hospital', 'clinic', 'police', 'pharmacy']), p);
      } catch (e) { box.innerHTML = `<p class="muted tl-empty">${esc(e.message)} <a href="https://www.google.com/maps/search/hospital+near+me" target="_blank" rel="noopener">Search hospitals on Google Maps ↗</a></p>`; }
    });
  }

  // =========================================================
  // LOCAL ETIQUETTE & CULTURAL ASSISTANT
  // =========================================================
  function phrasesFor(state) { return (DATA.PHRASES && (DATA.PHRASES[state] || DATA.PHRASES.default)) || []; }
  function speak(text) {
    if (!('speechSynthesis' in window)) { toast('Speech is not supported in this browser', '🔇'); return; }
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text); u.lang = 'hi-IN'; u.rate = 0.9; speechSynthesis.speak(u);
  }
  function openCulture() {
    let st = currentState();
    const month = new Date().getMonth() + 1;
    const body = Modal.open(`<h3>🙏 Local Etiquette & Cultural Assistant</h3><p class="sub">Know the customs before you arrive. Pick a state, or ask a question.</p>
      <div class="cu-ask"><input id="cuQ" placeholder="Ask anything, e.g. “Can I wear shorts in a temple?” or “How much should I tip?”" autocomplete="off" /><button class="btn btn-primary" id="cuGo">Ask</button></div>
      <div id="cuAns" class="cu-ans" hidden></div>
      <div class="cu-sugg">${TD.QA.slice(0, 6).map((q) => `<button data-q="${esc(q[1])}">${esc(q[1])}</button>`).join('')}</div>
      <div class="sos-ctx"><span>Customs in</span>${stateSelect('cuSel', st)}</div>
      <div id="cuState" class="cu-state"></div>
      <h4 class="tl-h4">Everywhere in India</h4>
      <div class="cu-grid">${TD.GENERAL.map(([ic, t, d]) => `<div class="cu-card"><span>${ic}</span><b>${esc(t)}</b><p>${esc(d)}</p></div>`).join('')}</div>`, { wide: true });
    const drawState = () => {
      const c = TD.CULTURE[st] || { lang: 'Hindi', hello: 'Namaste', tips: [] };
      const fest = (DATA.FESTIVALS || []).filter((f) => f.m === month || f.m === (month % 12) + 1);
      $('#cuState', body).innerHTML = `
        <div class="cu-hero"><div><small>Language</small><b>${esc(c.lang)}</b></div><div><small>Say hello</small><b>${esc(c.hello)}</b></div></div>
        <ul class="cu-tips">${c.tips.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
        <h4 class="tl-h4">Useful phrases</h4>
        <div class="cu-phr">${phrasesFor(st).map(([local, en]) => `<button class="cu-p" data-say="${esc(local)}" title="Listen"><b>${esc(local)}</b><small>${esc(en)}</small><span>🔊</span></button>`).join('')}</div>
        ${fest.length ? `<h4 class="tl-h4">Festivals this month & next</h4><div class="cu-fest">${fest.map((f) => `<span>${f.emoji} <b>${esc(f.name)}</b> · ${esc(f.place)}</span>`).join('')}</div>` : ''}`;
      $$('.cu-p', body).forEach((b) => b.addEventListener('click', () => speak(b.dataset.say)));
    };
    drawState();
    $('#cuSel', body).addEventListener('change', (e) => { st = e.target.value; drawState(); });
    const ask = (q) => {
      const t = (q || '').toLowerCase().trim(); if (!t) return;
      const scored = TD.QA.map((x) => ({ x, s: x[0].reduce((n, k) => n + (t.includes(k) ? k.length : 0), 0) })).filter((y) => y.s > 0).sort((a, b) => b.s - a.s).slice(0, 2);
      const c = TD.CULTURE[st];
      const local = c && c.tips.filter((tip) => t.split(/\W+/).some((w) => w.length > 3 && tip.toLowerCase().includes(w)));
      const box = $('#cuAns', body); box.hidden = false;
      box.innerHTML = scored.length || (local && local.length) ? `${scored.map(({ x }) => `<div class="cu-a"><b>${esc(x[1])}</b><p>${esc(x[2])}</p></div>`).join('')}${local && local.length ? `<div class="cu-a"><b>In ${esc(st)}</b><p>${local.map(esc).join(' ')}</p></div>` : ''}` : `<div class="cu-a"><b>No exact answer</b><p>Try words like dress, tip, photo, alcohol, temple, food, women or bargain. The customs for ${esc(st)} are listed below.</p></div>`;
    };
    $('#cuGo', body).addEventListener('click', () => ask($('#cuQ', body).value));
    $('#cuQ', body).addEventListener('keydown', (e) => { if (e.key === 'Enter') ask(e.target.value); });
    $$('.cu-sugg button', body).forEach((b) => b.addEventListener('click', () => { $('#cuQ', body).value = b.dataset.q; ask(b.dataset.q); }));
  }

  // =========================================================
  // TRAVEL NEGOTIATOR
  // =========================================================
  function openDeal() {
    let st = currentState(), deal = TD.DEALS[0];
    const body = Modal.open(`<h3>🤝 Travel Negotiator</h3><p class="sub">Know the fair price before you haggle. Enter what you were quoted and get an opening offer, a target and a walk-away price, plus what to say.</p>
      <div class="ng-cats" id="ngCats">${TD.DEALS.map((d, i) => `<button data-i="${i}" class="${i === 0 ? 'on' : ''}"><span>${d.icon}</span>${esc(d.name)}</button>`).join('')}</div>
      <div class="ng-form" id="ngForm"></div>
      <div class="ng-out" id="ngOut"></div>`, { wide: true });
    const drawForm = () => {
      $('#ngForm', body).innerHTML = deal.fixed ? '' : `
        <label>Price they quoted (₹)<input type="number" id="ngQuote" min="1" inputmode="numeric" placeholder="e.g. 1200" /></label>
        ${deal.distance ? `<label>Distance (km)<input type="number" id="ngKm" min="0.5" step="0.5" inputmode="decimal" placeholder="e.g. 6" /></label>
          <label>Time<select id="ngTime"><option value="day">Day (5 AM–11 PM)</option><option value="night">Night (11 PM–5 AM)</option></select></label>` : `
          <label>Where<select id="ngSpot"><option value="tourist">Tourist hotspot / near a monument</option><option value="local">Local market (where locals shop)</option></select></label>`}
        <label>City size<select id="ngTier"><option value="metro">Metro (Mumbai, Delhi, Bengaluru…)</option><option value="city" selected>City</option><option value="town">Small town</option></select></label>
        <label>Phrases in<select id="ngState">${STATES.map((s) => `<option ${s === st ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select></label>`;
      $$('#ngForm input, #ngForm select', body).forEach((el) => el.addEventListener('input', calc));
      calc();
    };
    const phr = (state, re, fallback) => { const p = phrasesFor(state).find(([, en]) => re.test(en)) || (DATA.PHRASES.default || []).find(([, en]) => re.test(en)); return p ? p[0] : fallback; };
    function calc() {
      const out = $('#ngOut', body);
      if (deal.fixed) { out.innerHTML = `<div class="ng-verdict ng-fixed"><b>🏷️ Don’t bargain here</b><p>These are fixed-price purchases.</p></div><ul class="ng-tips">${deal.tips.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>`; return; }
      const q = +($('#ngQuote', body) || {}).value || 0;
      const tier = TD.TIER[$('#ngTier', body).value] || 1;
      st = $('#ngState', body).value;
      let low, high, open, target, walk, verdict = '', vClass = '';
      if (deal.distance) {
        const k = +$('#ngKm', body).value || 0;
        if (!k) { out.innerHTML = `<p class="muted tl-empty">Enter the distance (check it on the GPS tool or Google Maps) to see the fair fare.</p>${tipsHTML()}`; return; }
        const night = $('#ngTime', body).value === 'night' ? (deal.id === 'taxi' ? 1.2 : 1.5) : 1;
        const fair = (deal.rate.base + Math.max(0, k - deal.rate.baseKm) * deal.rate.perKm) * tier * night;
        low = fair * 0.95; high = fair * 1.2; open = r10(fair * 0.9); target = r10(fair); walk = r10(fair * 1.3);
        if (q) { const ratio = q / fair; [verdict, vClass] = ratio <= 1.2 ? ['Fair quote: take it 👍', 'good'] : ratio <= 1.6 ? [`A bit high: about ${Math.round((ratio - 1) * 100)}% over the usual fare`, 'mid'] : [`Overpriced: about ${ratio.toFixed(1)}× the usual fare`, 'bad']; }
      } else {
        if (!q) { out.innerHTML = `<p class="muted tl-empty">Enter the price you were quoted.</p>${tipsHTML()}`; return; }
        const bump = TD.SPOT[$('#ngSpot', body).value] || 0;
        const tAdj = tier > 1 ? 0.04 : tier < 1 ? -0.04 : 0; // metros: slightly firmer prices
        low = Math.min(0.92, deal.band[0] + bump + tAdj); high = Math.min(0.97, deal.band[1] + bump + tAdj);
        open = r10(q * low * 0.85); target = r10(q * (low + high) / 2); walk = r10(q * high);
        low *= q; high *= q;
        verdict = `Expect to pay about ${Math.round((1 - target / q) * 100)}% less than the first quote`; vClass = 'mid';
      }
      const hello = phr(st, /hello|greet/i, 'Namaste'), how = phr(st, /how much/i, 'Kitne ka hai?'), less = phr(st, /reduce/i, 'Thoda kam kijiye'), thanks = phr(st, /thank/i, 'Dhanyavaad');
      out.innerHTML = `
        ${verdict ? `<div class="ng-verdict ng-${vClass}"><b>${esc(verdict)}</b></div>` : ''}
        <div class="ng-nums">
          <div><small>Fair range</small><b>${inr(low)} – ${inr(high)}</b></div>
          <div class="ng-open"><small>Open with</small><b>${inr(open)}</b></div>
          <div class="ng-target"><small>Aim for</small><b>${inr(target)}</b></div>
          <div class="ng-walk"><small>Walk away above</small><b>${inr(walk)}</b></div>
        </div>
        <h4 class="tl-h4">What to say</h4>
        <ol class="ng-script">
          <li><b>Greet first:</b> “${esc(hello)}” <button class="ng-say" data-say="${esc(hello)}">🔊</button> A smile and a greeting lower the price more than anything else.</li>
          <li><b>Ask the price:</b> “${esc(how)}” <button class="ng-say" data-say="${esc(how)}">🔊</button>${q ? ` They said ${inr(q)}.` : ''}</li>
          <li><b>Counter calmly:</b> “${esc(less)}… ${inr(open)}?” <button class="ng-say" data-say="${esc(less)}">🔊</button> Look interested but unhurried.</li>
          <li><b>Meet in the middle</b> around <b>${inr(target)}</b>. ${deal.distance ? 'Agree the fare before you sit down.' : 'Ask for a combo price if you buy more than one.'}</li>
          <li><b>Walk away politely</b> above ${inr(walk)}: “${esc(thanks)}” <button class="ng-say" data-say="${esc(thanks)}">🔊</button> Sellers often call you back with a better price.</li>
        </ol>
        ${tipsHTML()}`;
      $$('.ng-say', out).forEach((b) => b.addEventListener('click', () => speak(b.dataset.say)));
    }
    const tipsHTML = () => `<h4 class="tl-h4">Tips for ${esc(deal.name.toLowerCase())}</h4><ul class="ng-tips">${deal.tips.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>`;
    $$('#ngCats button', body).forEach((b) => b.addEventListener('click', () => { $$('#ngCats button', body).forEach((x) => x.classList.toggle('on', x === b)); deal = TD.DEALS[+b.dataset.i]; drawForm(); }));
    drawForm();
  }

  const OPEN = { gps: openGPS, sos: openSOS, culture: openCulture, deal: openDeal };
  window.Tools = { open: (id) => OPEN[id] && OPEN[id](), openPanel, startGPS, stopGPS, ctx };
})();
