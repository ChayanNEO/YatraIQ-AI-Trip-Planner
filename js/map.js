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

  // ---------- toggles ----------
  function bindToggles() {
    $$('#tab-map [data-layer]').forEach((cb) => cb.addEventListener('change', async () => {
      const layer = cb.dataset.layer;
      if (!map) return;
      if (cb.checked && ['hotels', 'restaurants'].includes(layer) && !loadedSecondary[layer]) {
        const token = routeToken;
        setState('loading', `Finding ${layer}…`);
        await loadSecondary(layer, lastPoints, token);
        if (token !== routeToken) return;
        loadedSecondary[layer] = true;
        clearState();
      }
      markers[layer].forEach((m) => m.setVisible(cb.checked));
    }));
  }

  function resetForNewRoute() {
    routeToken++;
    clearAllLayers();
    loadedSecondary.hotels = false; loadedSecondary.restaurants = false;
    lastPoints = [];
    if (straightLine) { straightLine.setMap(null); straightLine = null; }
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
      setState('error', e.message === 'NO_KEY'
        ? 'Add a Google Maps API key in js/config.js to see the live route map (enable Maps JavaScript API, Directions API & Places API, then restrict the key to your domain).'
        : 'Could not load Google Maps — check your internet connection, API key or billing on the Google Cloud project.');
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
