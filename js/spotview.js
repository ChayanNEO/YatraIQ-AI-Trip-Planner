/* =========================================================
   YatraIQ — SpotView
   Click any spot name (or "View on map") to see a live photo of the place,
   a short Wikipedia summary and an OpenStreetMap map with the spot pinned.
   "Map all spots" shows every spot of a day / trip on one map; each pin
   opens a photo popup.

   Data is fetched live from open sources, no API key needed:
     photo + summary + coordinates → Wikipedia (search near the destination)
     photo fallback                → Wikimedia Commons search
     coordinates fallback          → OpenStreetMap Nominatim (1 request/second)
   Results are cached in localStorage.

   SpotView.open(name, dest)           → spot card
   SpotView.openMap(names, dest, title) → map of many spots
   Any element with data-spot="name" data-dest="<json>" opens the card on click,
   any element with data-spotmap="<json names>" data-dest="<json>" opens the map.
   ========================================================= */
window.SpotView = (function () {
  const WP = 'https://en.wikipedia.org/w/api.php';
  const CM = 'https://commons.wikimedia.org/w/api.php';
  const NOM = 'https://nominatim.openstreetmap.org/search';
  const CK = 'sn_spot_info_v2';
  const MISS_TTL = 24 * 3600 * 1000;
  let cache = {};
  try { cache = JSON.parse(localStorage.getItem(CK) || '{}'); } catch { cache = {}; }
  const save = () => { try { localStorage.setItem(CK, JSON.stringify(cache)); } catch { /* storage full */ } };
  const inflight = {};

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const api = (base, params) => fetch(`${base}?${new URLSearchParams({ format: 'json', origin: '*', ...params })}`).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
  const rad = (x) => (x * Math.PI) / 180;
  const km = (a, b) => { const x = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2; return 12742 * Math.asin(Math.sqrt(x)); };
  const text = (html) => { const d = document.createElement('div'); d.innerHTML = html || ''; return d.textContent.replace(/\s+/g, ' ').trim(); };
  const BAD = /(map|locator|location|flag|seal|emblem|logo|coat[_ ]of[_ ]arms|icon|symbol|signature|diagram|\.svg|\.gif)/i;
  const hasDest = (d) => d && Number.isFinite(+d.lat) && Number.isFinite(+d.lng);
  const destPos = (d) => ({ lat: +d.lat, lng: +d.lng });
  const RADIUS = 90; // km: a spot further than this from the destination is a different place with the same name

  // "Anjuna Flea Market (Wed)" → "Anjuna Flea Market"; "Calangute & Baga Beach" stays (search copes)
  const clean = (n) => String(n).replace(/\([^)]*\)/g, '').replace(/\s+/g, ' ').trim();
  const words = (n) => clean(n).toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !['the', 'and', 'near', 'walk', 'visit', 'tour'].includes(w));
  // search variants: "Nahargarh Fort sunset" → "Nahargarh Fort"; "Johari & Bapu Bazaar" → "Johari Bazaar", "Bapu Bazaar"
  const ACT = /\s+(sunset|sunrise|sunset point|evening|morning|night|dinner|lunch|breakfast|village dinner|walk|walks|ride|rides|trek|trekking|cruise|boat ride|visit|tour|aarti|light show|views?|darshan|market day|food walk|shopping|day trip|excursion|picnic|photo stop)$/i;
  function variants(name) {
    const out = [clean(name)];
    let t = clean(name); for (let i = 0; i < 3 && ACT.test(t); i++) t = t.replace(ACT, '').trim();
    out.push(t);
    const amp = t.split(/\s*(?:&|\band\b|,|\/)\s*/i).filter(Boolean);
    if (amp.length > 1) {
      const last = amp[amp.length - 1].split(' ');
      const tail = last.length > 1 ? last[last.length - 1] : '';
      amp.forEach((part) => out.push(tail && !part.endsWith(tail) ? `${part} ${tail}` : part));
    }
    return [...new Set(out.filter((x) => x && x.length > 2))];
  }
  const gmaps = (name, dest) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([clean(name), dest.name, dest.state && dest.state !== dest.name ? dest.state : '', 'India'].filter(Boolean).join(', '))}`;
  const gdir = (pos, name, dest) => `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(pos ? `${pos.lat},${pos.lng}` : [clean(name), dest.name, 'India'].join(', '))}`;

  // ---------- Wikipedia: search the spot near the destination ----------
  async function fromWikipedia(name, dest) {
    const q = `${name} ${dest.name}`;
    const r = await api(WP, { action: 'query', generator: 'search', gsrsearch: q, gsrlimit: 8, prop: 'pageimages|coordinates|extracts|pageprops', piprop: 'thumbnail|name', pithumbsize: 1200, pilicense: 'any', exintro: 1, explaintext: 1, exsentences: 3, exlimit: 8, redirects: 1 });
    const ws = words(name);
    const pages = Object.values((r.query || {}).pages || {})
      .filter((p) => !(p.pageprops && 'disambiguation' in p.pageprops) && !/^(list|lists|index|outline|tourism) (of|in)\b/i.test(p.title))
      .map((p) => {
        const c = p.coordinates && p.coordinates[0];
        const pos = c ? { lat: c.lat, lng: c.lon } : null;
        const far = pos && hasDest(dest) && km(destPos(dest), pos) > RADIUS;
        const t = p.title.toLowerCase();
        const hit = ws.filter((w) => t.includes(w)).length;
        return { p, pos, far, score: hit * 4 + (pos ? 2 : 0) + (p.thumbnail ? 1 : 0) - (p.index || 0) * 0.5 };
      })
      .filter((x) => !x.far && ws.some((w) => x.p.title.toLowerCase().includes(w) || (x.p.extract || '').toLowerCase().includes(w)))
      .sort((a, b) => b.score - a.score);
    const best = pages[0];
    if (!best) return null;
    const p = best.p;
    const out = { title: p.title, page: `https://en.wikipedia.org/wiki/${encodeURIComponent(p.title.replace(/ /g, '_'))}`, summary: (p.extract || '').slice(0, 420), pos: best.pos };
    if (p.thumbnail && p.pageimage && !BAD.test(p.pageimage)) {
      out.photo = { src: p.thumbnail.source, source: 'Wikipedia', ...(await fileCredit(p.pageimage).catch(() => ({}))) };
    }
    return out;
  }
  async function fileCredit(file) {
    const r = await api(WP, { action: 'query', prop: 'imageinfo', iiprop: 'extmetadata|url', iiextmetadatafilter: 'Artist|LicenseShortName', titles: 'File:' + file });
    const p = Object.values((r.query || {}).pages || {})[0];
    const ii = p && p.imageinfo && p.imageinfo[0];
    if (!ii) return {};
    const m = ii.extmetadata || {};
    return { author: text(m.Artist && m.Artist.value).slice(0, 60) || 'Wikimedia contributor', license: text(m.LicenseShortName && m.LicenseShortName.value), filePage: ii.descriptionurl };
  }

  // ---------- Commons: photo fallback ----------
  async function fromCommons(name, dest) {
    const r = await api(CM, { action: 'query', generator: 'search', gsrsearch: `${clean(name)} ${dest.name} filetype:bitmap`, gsrnamespace: 6, gsrlimit: 15, prop: 'imageinfo', iiprop: 'url|size|mime|extmetadata', iiurlwidth: 1200, iiextmetadatafilter: 'Artist|LicenseShortName' });
    const ws = words(name);
    const pages = Object.values((r.query || {}).pages || {}).sort((a, b) => (a.index || 0) - (b.index || 0));
    for (const p of pages) {
      const ii = p.imageinfo && p.imageinfo[0];
      if (!ii || ii.mime !== 'image/jpeg' || BAD.test(p.title) || ii.width < 600) continue;
      if (!ws.some((w) => p.title.toLowerCase().includes(w))) continue;
      const m = ii.extmetadata || {};
      return { src: ii.thumburl || ii.url, source: 'Wikimedia Commons', author: text(m.Artist && m.Artist.value).slice(0, 60) || 'Wikimedia contributor', license: text(m.LicenseShortName && m.LicenseShortName.value), filePage: ii.descriptionurl };
    }
    return null;
  }

  // ---------- Nominatim: coordinates fallback (max 1 request per second, per OSM policy) ----------
  let nomQueue = Promise.resolve();
  function fromNominatim(name, dest) {
    const run = async () => {
      const params = { q: `${name}, ${dest.name}, India`, format: 'jsonv2', limit: 3, countrycodes: 'in' };
      if (hasDest(dest)) { const d = 0.8; params.viewbox = `${dest.lng - d},${dest.lat + d},${dest.lng + d},${dest.lat - d}`; }
      const r = await fetch(`${NOM}?${new URLSearchParams(params)}`, { headers: { 'Accept-Language': 'en' } }).then((x) => x.json());
      const hit = (r || []).map((x) => ({ lat: +x.lat, lng: +x.lon })).find((pos) => !hasDest(dest) || km(destPos(dest), pos) <= RADIUS);
      return hit || null;
    };
    const p = nomQueue.then(run, run);
    nomQueue = p.then(() => new Promise((ok) => setTimeout(ok, 1100)), () => new Promise((ok) => setTimeout(ok, 1100)));
    return p;
  }

  async function lookup(name, dest) {
    const info = { name: clean(name) };
    const vs = variants(name);
    // Wikipedia: take the first variant that finds a page; keep looking if it has no coordinates
    for (const v of vs) {
      let w = null;
      try { w = await fromWikipedia(v, dest); } catch { /* next */ }
      if (!w) continue;
      if (!info.title) Object.assign(info, w);
      else { if (!info.pos && w.pos) info.pos = w.pos; if (!info.photo && w.photo) info.photo = w.photo; }
      if (info.pos && info.photo) break;
    }
    for (const v of vs) { if (info.photo) break; try { info.photo = await fromCommons(v, dest); } catch { /* next */ } }
    for (const v of vs) { if (info.pos) break; try { info.pos = await fromNominatim(v, dest); } catch { /* next */ } }
    return info;
  }
  const keyFor = (name, dest) => `${clean(name)}|${dest.name}`;
  function get(name, dest) {
    const k = keyFor(name, dest);
    const hit = cache[k];
    if (hit && (hit.photo || hit.pos || hit.summary)) return Promise.resolve(hit);
    if (hit && hit.miss && Date.now() - hit.miss < MISS_TTL) return Promise.resolve({ name: clean(name) });
    if (!inflight[k]) {
      inflight[k] = lookup(name, dest).then((info) => {
        cache[k] = info.photo || info.pos || info.summary ? info : { miss: Date.now() };
        save(); delete inflight[k]; return info;
      }, () => { delete inflight[k]; return { name: clean(name) }; });
    }
    return inflight[k];
  }

  // ---------- Leaflet (loaded on demand) ----------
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
  const tiles = (L) => L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors' });
  const pin = (L, label) => L.divIcon({ className: 'sv-pin', html: `<span>${esc(label)}</span>`, iconSize: [30, 30], iconAnchor: [15, 15], popupAnchor: [0, -14] });

  // ---------- overlay (sits above the normal Modal so it also works from the spots preview) ----------
  let ov = null, map = null, token = 0;
  function teardown() {
    if (map) { map.remove(); map = null; }
    if (ov) { ov.remove(); ov = null; }
  }
  function shell(html, cls) {
    teardown();
    ov = document.createElement('div');
    ov.className = 'overlay sv-overlay';
    ov.innerHTML = `<div class="sv-card ${cls || ''}" role="dialog" aria-modal="true"><button class="modal-x sv-x" aria-label="Close">✕</button>${html}</div>`;
    document.body.appendChild(ov);
    document.body.classList.add('lock');
    ov.addEventListener('click', (e) => { if (e.target === ov || e.target.closest('.sv-x')) close(); });
    return ov.querySelector('.sv-card');
  }
  function close() {
    token++;
    teardown();
    if (document.getElementById('modal')?.hidden !== false) document.body.classList.remove('lock');
  }
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && ov) { e.stopImmediatePropagation(); close(); } }, true);

  const creditHTML = (ph) => ph ? `<a class="sv-credit" href="${esc(ph.filePage || '#')}" target="_blank" rel="noopener">📷 ${esc(ph.author || 'Wikimedia')}${ph.license ? ' · ' + esc(ph.license) : ''} · ${esc(ph.source)}</a>` : '';

  // ---------- single spot card ----------
  function open(name, dest, list) {
    if (!name || !dest) return;
    const my = ++token; // shell() below does not bump the token
    const idx = list ? list.indexOf(name) : -1;
    const card = shell(`
      <div class="sv-photo sv-loading"><div class="sv-shimmer"></div><span class="sv-ph-msg">Finding a photo of ${esc(clean(name))}…</span></div>
      <div class="sv-body">
        <p class="sv-kicker">📍 ${esc(dest.name)}${dest.state && dest.state !== dest.name ? ', ' + esc(dest.state) : ''}</p>
        <h3 class="sv-title">${esc(clean(name))}</h3>
        <p class="sv-summary muted">Looking up this place…</p>
        <div class="sv-map"><div class="sv-map-msg">Loading map…</div></div>
        <div class="sv-actions">
          <a class="btn btn-primary btn-sm sv-dir" href="${esc(gdir(null, name, dest))}" target="_blank" rel="noopener noreferrer">🧭 Directions</a>
          <a class="btn btn-ghost btn-sm" href="${esc(gmaps(name, dest))}" target="_blank" rel="noopener noreferrer">Open in Google Maps</a>
          <a class="btn btn-ghost btn-sm sv-wiki" hidden target="_blank" rel="noopener">📖 Read more</a>
        </div>
        ${list && list.length > 1 ? `<div class="sv-nav"><button class="btn btn-ghost btn-sm" data-sv-step="-1">← Previous</button><span class="muted">${idx + 1} of ${list.length}</span><button class="btn btn-ghost btn-sm" data-sv-step="1">Next →</button></div>` : ''}
      </div>`, 'sv-single');
    card.querySelectorAll('[data-sv-step]').forEach((b) => b.addEventListener('click', () => {
      const n = (idx + +b.dataset.svStep + list.length) % list.length; open(list[n], dest, list);
    }));

    get(name, dest).then(async (info) => {
      if (my !== token) return;
      const ph = card.querySelector('.sv-photo');
      ph.classList.remove('sv-loading');
      if (info.photo) {
        ph.innerHTML = `<img src="${esc(info.photo.src)}" alt="${esc(info.title || clean(name))}" />${creditHTML(info.photo)}`;
        const img = ph.querySelector('img');
        img.addEventListener('load', () => img.classList.add('in'));
        img.addEventListener('error', () => { ph.innerHTML = noPhoto(name); });
        img.addEventListener('click', () => window.open(info.photo.filePage || info.photo.src, '_blank', 'noopener'));
      } else ph.innerHTML = noPhoto(name);
      const sm = card.querySelector('.sv-summary');
      sm.textContent = info.summary || `We couldn’t find a write-up for this spot online. The map below shows the area of ${dest.name} to look for it in.`;
      if (info.page) { const w = card.querySelector('.sv-wiki'); w.href = info.page; w.hidden = false; }
      if (info.pos) card.querySelector('.sv-dir').href = gdir(info.pos, name, dest);

      const box = card.querySelector('.sv-map');
      const pos = info.pos || (hasDest(dest) ? destPos(dest) : null);
      if (!pos) { box.innerHTML = '<div class="sv-map-msg">Location not available</div>'; return; }
      try {
        const L = await loadLeaflet();
        if (my !== token) return;
        box.innerHTML = '';
        map = L.map(box, { scrollWheelZoom: false }).setView([pos.lat, pos.lng], info.pos ? 15 : 12);
        tiles(L).addTo(map);
        if (info.pos) L.marker([pos.lat, pos.lng], { icon: pin(L, '📍') }).addTo(map).bindPopup(`<b>${esc(clean(name))}</b>`);
        else box.insertAdjacentHTML('beforeend', `<div class="sv-map-note">Exact spot not found, showing ${esc(dest.name)}</div>`);
        setTimeout(() => map && map.invalidateSize(), 60);
      } catch { box.innerHTML = '<div class="sv-map-msg">Map couldn’t load. Check your connection.</div>'; }
    });
  }
  const noPhoto = (name) => `<div class="sv-nophoto"><span>🏞️</span><small>No free photo of ${esc(clean(name))} found online</small></div>`;

  // ---------- many spots on one map ----------
  async function openMap(names, dest, title) {
    names = [...new Set((names || []).filter(Boolean))];
    if (!names.length || !dest) return;
    const my = ++token; // shell() below does not bump the token
    const card = shell(`
      <div class="sv-body">
        <p class="sv-kicker">🗺️ ${esc(dest.name)}</p>
        <h3 class="sv-title">${esc(title || 'Spots on the map')}</h3>
        <p class="muted sv-hint">Tap a pin or a name to see the place’s photo.</p>
      </div>
      <div class="sv-bigmap"><div class="sv-map-msg">Loading map…</div></div>
      <ol class="sv-list">${names.map((n, i) => `<li data-i="${i}"><span class="sv-num">${i + 1}</span><button type="button" class="sv-li-name">${esc(clean(n))}</button><small class="sv-li-state">locating…</small></li>`).join('')}</ol>`, 'sv-multi');
    card.querySelectorAll('.sv-li-name').forEach((b, i) => b.addEventListener('click', () => open(names[i], dest, names)));

    let L;
    try { L = await loadLeaflet(); } catch { card.querySelector('.sv-bigmap').innerHTML = '<div class="sv-map-msg">Map couldn’t load. Check your connection.</div>'; return; }
    if (my !== token) return;
    const box = card.querySelector('.sv-bigmap'); box.innerHTML = '';
    map = L.map(box).setView(hasDest(dest) ? [dest.lat, dest.lng] : [22.9, 79], hasDest(dest) ? 12 : 5);
    tiles(L).addTo(map);
    const m = map, pts = [];
    setTimeout(() => m.invalidateSize(), 60);

    names.forEach((n, i) => get(n, dest).then((info) => {
      if (my !== token) return;
      const st = card.querySelector(`.sv-list li[data-i="${i}"] .sv-li-state`);
      if (!info.pos) { st.textContent = 'not on map'; st.classList.add('miss'); return; }
      st.textContent = ''; st.hidden = true;
      const pop = `<div class="sv-pop">${info.photo ? `<img src="${esc(info.photo.src)}" alt="" />` : ''}<b>${esc(clean(n))}</b><button type="button" class="sv-pop-open" data-i="${i}">View photo &amp; details →</button></div>`;
      L.marker([info.pos.lat, info.pos.lng], { icon: pin(L, i + 1), title: clean(n) }).addTo(m).bindPopup(pop, { maxWidth: 240, minWidth: 200 });
      pts.push([info.pos.lat, info.pos.lng]);
      if (pts.length === 1) m.setView(pts[0], 14); else m.fitBounds(pts, { padding: [36, 36], maxZoom: 15 });
    }));
    box.addEventListener('click', (e) => { const b = e.target.closest('.sv-pop-open'); if (b) open(names[+b.dataset.i], dest, names); });
  }

  // ---------- click delegation ----------
  const parse = (s) => { try { return JSON.parse(s); } catch { return null; } };
  document.addEventListener('click', (e) => {
    const s = e.target.closest('[data-spot]');
    if (s) { e.preventDefault(); e.stopPropagation(); open(s.dataset.spot, parse(s.dataset.dest), parse(s.dataset.list || 'null')); return; }
    const mp = e.target.closest('[data-spotmap]');
    if (mp) { e.preventDefault(); e.stopPropagation(); openMap(parse(mp.dataset.spotmap), parse(mp.dataset.dest), mp.dataset.title); }
  });

  // helper for templates: data attributes describing the destination
  const destAttr = (d) => esc(JSON.stringify({ name: d.name, state: d.state || '', lat: d.lat, lng: d.lng }));

  return { open, openMap, close, get, destAttr, clean };
})();
