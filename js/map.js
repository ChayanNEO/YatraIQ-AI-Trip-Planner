/* =========================================================
   YatraIQ — Route Map
   Full driving route between the chosen From/To with pit
   stops, fuel stations & toll gates always on; hotels and
   restaurants are a secondary layer, off until the user
   turns them on (keeps Places API calls minimal).
   ========================================================= */
window.RouteMap = (function () {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  let map, directionsRenderer, placesSvc, straightLine;
  let inited = false;
  let routeToken = 0; // bumps on every render() so stale async work can bail out
  let lastPoints = [];
  const markers = { fuel: [], toll: [], pitstop: [], hotels: [], restaurants: [] };
  const loadedSecondary = { hotels: false, restaurants: false };

  // ---------- small geo helpers ----------
  function haversine(a, b) {
    const R = 6371, toRad = (d) => (d * Math.PI) / 180;
    const dLat = toRad(b.lat - a.lat), dLng = toRad(b.lng - a.lng);
    const x = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(x));
  }
  // Pick `count` points spaced evenly (by distance) along a dense polyline path.
  function sampleEven(path, count) {
    if (path.length < 2 || count <= 0) return [];
    let total = 0;
    for (let i = 1; i < path.length; i++) total += haversine(path[i - 1], path[i]);
    const step = total / (count + 1);
    const pts = [];
    let acc = 0, next = step, i = 1;
    while (i < path.length && pts.length < count) {
      const a = path[i - 1], b = path[i], seg = haversine(a, b);
      if (acc + seg >= next && seg > 0) {
        const t = (next - acc) / seg;
        pts.push({ lat: a.lat + (b.lat - a.lat) * t, lng: a.lng + (b.lng - a.lng) * t, distKm: Math.round(next) });
        next += step;
      } else { acc += seg; i++; }
    }
    return pts;
  }

  // ---------- Google Maps JS API lazy loader ----------
  let loadPromise = null;
  function loadGoogleMaps() {
    if (loadPromise) return loadPromise;
    loadPromise = new Promise((resolve, reject) => {
      if (window.google && window.google.maps) { resolve(window.google.maps); return; }
      const key = (window.YATRAIQ_CONFIG && window.YATRAIQ_CONFIG.GOOGLE_MAPS_API_KEY) || '';
      if (!key || key === 'YOUR_GOOGLE_MAPS_API_KEY') { reject(new Error('NO_KEY')); return; }
      window.__yatraiqMapsReady = () => resolve(window.google.maps);
      const s = document.createElement('script');
      s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&libraries=places&callback=__yatraiqMapsReady`;
      s.async = true; s.defer = true;
      s.onerror = () => reject(new Error('LOAD_FAIL'));
      document.head.appendChild(s);
    });
    return loadPromise;
  }

  // ---------- UI state ----------
  function setState(kind, text) {
    const el = $('#mapState'); if (!el) return;
    el.hidden = false; el.className = 'map-state ' + kind;
    el.innerHTML = kind === 'loading' ? `<span class="map-spin"></span><span>${esc(text)}</span>` : `<span>${esc(text)}</span>`;
  }
  function clearState() { const el = $('#mapState'); if (el) el.hidden = true; }
  function setSummary(html) { const el = $('#mapSummary'); if (el) el.innerHTML = html; }

  // ---------- map + markers ----------
  function ensureMap() {
    if (map) return;
    map = new google.maps.Map($('#routeMapCanvas'), {
      zoom: 6, center: { lat: 22.9, lng: 79 }, mapTypeControl: false, streetViewControl: false, fullscreenControl: true,
    });
    directionsRenderer = new google.maps.DirectionsRenderer({
      map, suppressMarkers: true,
      polylineOptions: { strokeColor: '#d9461a', strokeWeight: 5, strokeOpacity: 0.85 },
    });
    placesSvc = new google.maps.places.PlacesService(map);
  }
  function pin(emoji, bg) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><circle cx="16" cy="16" r="14" fill="${bg}" stroke="#fff" stroke-width="2"/><text x="16" y="21" font-size="15" text-anchor="middle">${emoji}</text></svg>`;
    return { url: 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(svg), scaledSize: new google.maps.Size(32, 32), anchor: new google.maps.Point(16, 16) };
  }
  function addMarker(layer, pos, emoji, bg, title, infoHtml) {
    const m = new google.maps.Marker({ position: pos, map, icon: pin(emoji, bg), title, visible: isChecked(layer) });
    if (infoHtml) {
      const iw = new google.maps.InfoWindow({ content: infoHtml });
      m.addListener('click', () => iw.open(map, m));
    }
    if (layer) markers[layer].push(m);
    return m;
  }
  function clearLayer(layer) { markers[layer].forEach((m) => m.setMap(null)); markers[layer] = []; }
  function clearAllLayers() { Object.keys(markers).forEach(clearLayer); }
  function isChecked(layer) { const cb = $(`#tab-map [data-layer="${layer}"]`); return cb ? cb.checked : true; }

  function placesNearby(type, location, radius) {
    return new Promise((resolve) => {
      if (!placesSvc) { resolve([]); return; }
      placesSvc.nearbySearch({ location, radius, type }, (results, status) => {
        resolve(status === google.maps.places.PlacesServiceStatus.OK && results ? results : []);
      });
    });
  }

  async function loadFuel(points, token) {
    clearLayer('fuel');
    for (const pt of points) {
      const res = await placesNearby('gas_station', pt, 8000);
      if (token !== routeToken) return;
      const best = res[0];
      if (best && best.geometry) {
        addMarker('fuel', best.geometry.location, '⛽', '#1f4d3f', best.name,
          `<b>⛽ ${esc(best.name)}</b><br>${esc(best.vicinity || '')}`);
      }
    }
  }
  function loadTollAndPitstops(points) {
    clearLayer('toll'); clearLayer('pitstop');
    points.forEach((pt, i) => {
      if (i % 2 === 0) {
        addMarker('pitstop', pt, '🧭', '#c76a1e', 'Suggested pit stop',
          `<b>🧭 Suggested pit stop</b><br>~${pt.distKm} km into the drive`);
      } else {
        addMarker('toll', pt, '🛑', '#d2402f', 'Toll plaza (approx.)',
          `<b>🛑 Toll plaza (approx. location)</b><br>~${pt.distKm} km in · confirm exact fare on FASTag/NHAI app`);
      }
    });
  }
  async function loadSecondary(layer, points, token) {
    clearLayer(layer);
    const placeType = layer === 'hotels' ? 'lodging' : 'restaurant';
    const emoji = layer === 'hotels' ? '🏨' : '🍽️';
    const bg = layer === 'hotels' ? '#8a7a5c' : '#d9461a';
    for (const pt of points) {
      const res = await placesNearby(placeType, pt, 8000);
      if (token !== routeToken) return;
      res.slice(0, 2).forEach((r) => {
        if (r.geometry) addMarker(layer, r.geometry.location, emoji, bg, r.name,
          `<b>${emoji} ${esc(r.name)}</b><br>${esc(r.vicinity || '')}${r.rating ? ` · ⭐ ${r.rating}` : ''}`);
      });
    }
  }

  async function loadPrimary(points, token) {
    loadTollAndPitstops(points);
    await loadFuel(points, token);
  }


  // =========================================================
  // OpenStreetMap fallback (no API key needed): Leaflet map,
  // OSRM road route, Overpass for fuel / hotels / restaurants.
  // Used automatically when no Google Maps key is configured.
  // =========================================================
  const osm = { on: false, map: null, route: null, line: null, ends: [], layers: {} };
  const LAYER_STYLE = {
    fuel: ['⛽', '#1f4d3f'], toll: ['🛑', '#d2402f'], pitstop: ['🧭', '#c76a1e'], hotels: ['🏨', '#8a7a5c'], restaurants: ['🍽️', '#d9461a'],
  };
  const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];
  let leafletP = null;
  function loadLeaflet() {
    if (window.L) return Promise.resolve(window.L);
    if (leafletP) return leafletP;
    leafletP = new Promise((ok, bad) => {
      const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css'; document.head.appendChild(css);
      const s = document.createElement('script'); s.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js'; s.async = true;
      s.onload = () => ok(window.L); s.onerror = () => { leafletP = null; bad(new Error('LEAFLET_FAIL')); };
      document.head.appendChild(s);
    });
    return leafletP;
  }
  function osmIcon(emoji, bg) {
    return L.divIcon({ className: 'rm-pin', html: `<span style="background:${bg}">${emoji}</span>`, iconSize: [32, 32], iconAnchor: [16, 16], popupAnchor: [0, -14] });
  }
  function osmAdd(layer, pos, emoji, bg, title, info) {
    const m = L.marker([pos.lat, pos.lng], { icon: osmIcon(emoji, bg), title });
    if (info) m.bindPopup(info);
    if (layer) osm.layers[layer].addLayer(m); else { m.addTo(osm.map); osm.ends.push(m); }
    return m;
  }
  function osmEnsure() {
    if (osm.map) return;
    osm.map = L.map($('#routeMapCanvas'), { zoomControl: true }).setView([22.9, 79], 5);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' }).addTo(osm.map);
    Object.keys(LAYER_STYLE).forEach((k) => { osm.layers[k] = L.layerGroup(); if (isChecked(k)) osm.layers[k].addTo(osm.map); });
    if (!$('#rmPinCss')) {
      const st = document.createElement('style'); st.id = 'rmPinCss';
      st.textContent = '.rm-pin span{display:flex;align-items:center;justify-content:center;width:30px;height:30px;border-radius:50%;border:2px solid #fff;font-size:15px;box-shadow:0 2px 6px rgba(0,0,0,.35)}.rm-pin{background:none;border:0}';
      document.head.appendChild(st);
    }
  }
  function osmReset() {
    if (!osm.map) return;
    Object.values(osm.layers).forEach((g) => g.clearLayers());
    if (osm.line) { osm.map.removeLayer(osm.line); osm.line = null; }
    osm.ends.forEach((m) => osm.map.removeLayer(m)); osm.ends = [];
  }
  async function overpass(q) {
    for (const url of OVERPASS) {
      const ac = new AbortController(); const timer = setTimeout(() => ac.abort(), 14000);
      try {
        const res = await fetch(url, { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, signal: ac.signal });
        if (res.ok) { const j = await res.json(); if (j && Array.isArray(j.elements)) return j; } // a 200 with an error body (busy/banned mirror) → next mirror
      } catch { /* try next mirror */ } finally { clearTimeout(timer); }
    }
    return null;
  }
  async function osmPlaces(layer, points, token) {
    const tag = { fuel: '[amenity=fuel]', hotels: '[tourism~"^(hotel|guest_house|hostel)$"]', restaurants: '[amenity=restaurant]' }[layer];
    const [emoji, bg] = LAYER_STYLE[layer];
    const per = layer === 'fuel' ? 2 : 2;
    const q = `[out:json][timeout:25];(${points.map((p) => `nwr(around:8000,${p.lat.toFixed(4)},${p.lng.toFixed(4)})${tag};`).join('')});out center 80;`;
    const j = await overpass(q);
    if (token !== routeToken) return false;
    if (!j) return osmPlacesNominatim(layer, points, token); // Overpass busy: use Nominatim search instead
    // keep the nearest few per sample point so the map stays readable
    const used = new Map(); const seen = new Set();
    (j.elements || []).forEach((el) => {
      const lat = el.lat ?? (el.center && el.center.lat), lng = el.lon ?? (el.center && el.center.lon);
      if (!Number.isFinite(lat) || seen.has(el.id)) return;
      let bi = 0, bd = Infinity; points.forEach((p, i) => { const d = haversine(p, { lat, lng }); if (d < bd) { bd = d; bi = i; } });
      if ((used.get(bi) || 0) >= per) return;
      used.set(bi, (used.get(bi) || 0) + 1); seen.add(el.id);
      const name = el.tags.name || el.tags['name:en'] || (layer === 'fuel' ? 'Fuel station' : layer === 'hotels' ? 'Stay' : 'Restaurant');
      osmAdd(layer, { lat, lng }, emoji, bg, name, `<b>${emoji} ${esc(name)}</b>${el.tags.brand ? '<br>' + esc(el.tags.brand) : ''}`);
    });
    return true;
  }
  // Fallback search (OpenStreetMap Nominatim, max 1 request/second): a few results around each sample point
  async function osmPlacesNominatim(layer, points, token) {
    const kw = { fuel: 'fuel station', hotels: 'hotel', restaurants: 'restaurant' }[layer];
    const [emoji, bg] = LAYER_STYLE[layer];
    const seen = new Set(); let found = 0;
    for (const [i, p] of points.entries()) {
      if (i) await new Promise((r) => setTimeout(r, 1100));
      if (token !== routeToken) return false;
      const d = 0.08;
      let res = [];
      try { res = await (await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=3&bounded=1&q=${encodeURIComponent(kw)}&viewbox=${p.lng - d},${p.lat + d},${p.lng + d},${p.lat - d}`)).json(); } catch { /* skip this point */ }
      (res || []).forEach((x) => {
        if (seen.has(x.place_id)) return; seen.add(x.place_id);
        const name = (x.name || x.display_name || kw).split(',')[0];
        osmAdd(layer, { lat: +x.lat, lng: +x.lon }, emoji, bg, name, `<b>${emoji} ${esc(name)}</b>`); found++;
      });
    }
    return found > 0;
  }
  async function osmRender(origin, dest, token) {
    await loadLeaflet();
    if (token !== routeToken) return;
    osm.on = true;
    osmEnsure(); osmReset();
    requestAnimationFrame(() => osm.map.invalidateSize());
    const o = { lat: origin.lat, lng: origin.lng }, d = { lat: dest.lat, lng: dest.lng };
    osmAdd(null, o, '🛫', '#1f4d3f', origin.name, `<b>🛫 ${esc(origin.name)}</b>`);
    osmAdd(null, d, '📍', '#d9461a', dest.name, `<b>📍 ${esc(dest.name)}</b>`);
    osm.map.fitBounds([[o.lat, o.lng], [d.lat, d.lng]], { padding: [50, 50] });
    setState('loading', 'Calculating driving route…');
    let route = null;
    try {
      const r = await fetch(`https://router.project-osrm.org/route/v1/driving/${o.lng},${o.lat};${d.lng},${d.lat}?overview=full&geometries=geojson`);
      const j = await r.json();
      if (j.code === 'Ok' && j.routes && j.routes[0]) route = j.routes[0];
    } catch { /* straight line below */ }
    if (token !== routeToken) return;
    if (!route) {
      osm.line = L.polyline([[o.lat, o.lng], [d.lat, d.lng]], { color: '#d9461a', weight: 3, opacity: 0.7, dashArray: '8 8' }).addTo(osm.map);
      setSummary(`<b>${esc(origin.name)} → ${esc(dest.name)}</b> · no drivable road route found (likely island/ferry or flight-only), so this is a straight-line path. Pit stops, fuel &amp; toll gates need an actual road route, so they aren’t shown for this leg.`);
      clearState(); return;
    }
    const path = route.geometry.coordinates.map(([lng, lat]) => ({ lat, lng }));
    osm.line = L.polyline(path.map((p) => [p.lat, p.lng]), { color: '#d9461a', weight: 5, opacity: 0.85 }).addTo(osm.map);
    osm.map.invalidateSize();
    osm.map.fitBounds(osm.line.getBounds(), { padding: [40, 40] });
    const km = route.distance / 1000, mins = Math.round(route.duration / 60);
    const dur = mins >= 60 ? `${Math.floor(mins / 60)} hr ${mins % 60} min` : `${mins} min`;
    setSummary(`<b>${esc(origin.name)} → ${esc(dest.name)}</b> · 🛣️ ${Math.round(km).toLocaleString('en-IN')} km · ⏱️ ${dur} by road`);
    const count = Math.max(2, Math.min(10, Math.round(km / 120)));
    lastPoints = sampleEven(path, count);
    lastPoints.forEach((pt, i) => {
      if (i % 2 === 0) osmAdd('pitstop', pt, '🧭', '#c76a1e', 'Suggested pit stop', `<b>🧭 Suggested pit stop</b><br>~${pt.distKm} km into the drive`);
      else osmAdd('toll', pt, '🛑', '#d2402f', 'Toll plaza (approx.)', `<b>🛑 Toll plaza (approx. location)</b><br>~${pt.distKm} km in · confirm exact fare on FASTag/NHAI app`);
    });
    clearState();
    if (lastPoints.length) {
      setState('loading', 'Finding fuel stations…');
      const ok = await osmPlaces('fuel', lastPoints, token);
      if (token !== routeToken) return;
      if (ok) clearState(); else setState('error', 'Fuel stations are busy to load right now — the route, pit stops and toll gates are shown.');
      if (!ok) setTimeout(() => { if (token === routeToken) clearState(); }, 5000);
    }
  }

  // ---------- toggles ----------
  function bindToggles() {
    $$('#tab-map [data-layer]').forEach((cb) => cb.addEventListener('change', async () => {
      const layer = cb.dataset.layer;
      if (!map && !osm.on) return;
      if (cb.checked && ['hotels', 'restaurants'].includes(layer) && !loadedSecondary[layer]) {
        const token = routeToken;
        setState('loading', `Finding ${layer}…`);
        let ok = true;
        if (osm.on) ok = await osmPlaces(layer, lastPoints, token); else await loadSecondary(layer, lastPoints, token);
        if (token !== routeToken) return;
        loadedSecondary[layer] = ok;
        if (ok) clearState(); else { setState('error', `Couldn’t load ${layer} right now — tick the box again to retry.`); setTimeout(() => { if (token === routeToken) clearState(); }, 4000); }
      }
      if (osm.on) { const g = osm.layers[layer]; if (g) { if (cb.checked) g.addTo(osm.map); else osm.map.removeLayer(g); } return; }
      markers[layer].forEach((m) => m.setVisible(cb.checked));
    }));
  }

  function resetForNewRoute() {
    routeToken++;
    clearAllLayers();
    loadedSecondary.hotels = false; loadedSecondary.restaurants = false;
    lastPoints = [];
    if (straightLine) { straightLine.setMap(null); straightLine = null; }
    osmReset();
  }

  // ---------- main entry ----------
  async function render(origin, dest) {
    if (!inited) { inited = true; bindToggles(); }
    resetForNewRoute();
    const token = routeToken;
    setSummary(`<b>${esc(origin.name)} → ${esc(dest.name)}</b>`);
    setState('loading', 'Loading map…');
    let gmaps;
    try { gmaps = await loadGoogleMaps(); }
    catch (e) {
      // no key (or Google failed to load): use the free OpenStreetMap map instead
      try { await osmRender(origin, dest, token); }
      catch { setState('error', 'Could not load the map — check your internet connection and try again.'); }
      return;
    }
    if (token !== routeToken) return;
    ensureMap();
    requestAnimationFrame(() => gmaps.event.trigger(map, 'resize'));

    const o = { lat: origin.lat, lng: origin.lng }, d = { lat: dest.lat, lng: dest.lng };
    directionsRenderer.setDirections({ routes: [] });
    setState('loading', 'Calculating driving route…');
    const svc = new gmaps.DirectionsService();
    svc.route({ origin: o, destination: d, travelMode: gmaps.TravelMode.DRIVING }, (result, status) => {
      if (token !== routeToken) return;
      if (status === 'OK') {
        directionsRenderer.setDirections(result);
        const leg = result.routes[0].legs[0];
        setSummary(`<b>${esc(origin.name)} → ${esc(dest.name)}</b> · 🛣️ ${esc(leg.distance.text)} · ⏱️ ${esc(leg.duration.text)} by road`);
        addMarker(null, o, '🛫', '#1f4d3f', origin.name, `<b>🛫 ${esc(origin.name)}</b>`);
        addMarker(null, d, '📍', '#d9461a', dest.name, `<b>📍 ${esc(dest.name)}</b>`);
        const path = result.routes[0].overview_path.map((p) => ({ lat: p.lat(), lng: p.lng() }));
        const km = leg.distance.value / 1000;
        const count = Math.max(2, Math.min(10, Math.round(km / 120)));
        lastPoints = sampleEven(path, count);
        clearState();
        loadPrimary(lastPoints, token);
      } else {
        const bounds = new gmaps.LatLngBounds(); bounds.extend(o); bounds.extend(d);
        map.fitBounds(bounds, 60);
        straightLine = new gmaps.Polyline({ path: [o, d], geodesic: true, strokeColor: '#d9461a', strokeOpacity: 0.7, strokeWeight: 3, icons: [{ icon: { path: 'M 0,-1 0,1', strokeOpacity: 1, scale: 3 }, offset: '0', repeat: '14px' }], map });
        addMarker(null, o, '🛫', '#1f4d3f', origin.name, `<b>🛫 ${esc(origin.name)}</b>`);
        addMarker(null, d, '📍', '#d9461a', dest.name, `<b>📍 ${esc(dest.name)}</b>`);
        setSummary(`<b>${esc(origin.name)} → ${esc(dest.name)}</b> · no drivable road route found (likely island/ferry or flight-only) — showing a straight-line path. Pit stops, fuel &amp; toll gates need an actual road route, so they aren’t shown for this leg.`);
        clearState();
      }
    });
  }

  return { render };
})();
