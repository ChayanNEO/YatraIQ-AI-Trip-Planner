/* =========================================================
   YatraIQ — PlacePhoto
   Fetches a real photo of ANY Indian place (state, city, census town) from
   Wikipedia / Wikimedia Commons at runtime, so every banner shows the actual
   place instead of an illustration.

   Lookup order
     1. Wikipedia lead photo for "Town, State", "Town (State)", "Town"
        (skips maps, flags, seals, logos, disambiguation pages, and pages whose
        coordinates are far from the town)
     2. Wikimedia Commons photos geotagged within 10 km of the town
     3. Wikimedia Commons text search ("Town State")
   Results (and misses) are cached in localStorage.

   PlacePhoto.get(place)               → Promise<photo | null>
   PlacePhoto.apply(el, place, shade)  → sets el's background + credit chip
   ========================================================= */
window.PlacePhoto = (function () {
  const WP = 'https://en.wikipedia.org/w/api.php';
  const CM = 'https://commons.wikimedia.org/w/api.php';
  const CK = 'sn_place_photos_v2';
  const MISS_TTL = 24 * 3600 * 1000; // retry places with no photo after a day
  let cache = {};
  try { cache = JSON.parse(localStorage.getItem(CK) || '{}'); } catch { cache = {}; }
  const inflight = {};
  const save = () => { try { localStorage.setItem(CK, JSON.stringify(cache)); } catch { /* storage full: keep in memory */ } };

  const BAD = /(map|locator|location|flag|seal|emblem|logo|coat[_ ]of[_ ]arms|icon|symbol|signature|diagram|chart|graph|plan\b|\.svg|\.gif|\.tiff?$)/i;
  // photos that are real but say nothing about the place (space shots, wildlife close-ups, vehicles, people, documents...)
  const JUNK = /(\bISS\d|view of earth|nasa|satellite|landsat|sentinel|lycodon|snake|python|cobra|lizard|gecko|frog|toad|insect|butterfly|moth|beetle|spider|dragonfly|\bbee\b|\bant\b|bird|eagle|owl|egret|heron|kingfisher|sparrow|crow|myna|parrot|\bfish|aquatic|specimen|herbarium|flower of|\bleaf\b|\bseed|fungus|mushroom|locomotive|\bW[ADP][GMP]\b|\bW[ADP][GMP]\d|\bloco\b|engine|truck|lorry|\bcar\b|\bbike\b|scooter|portrait|selfie|wedding|\bman\b|\bwoman\b|\bboy\b|\bgirl\b|people|students|\bteam\b|meeting|award|ceremony|hospital|office|screenshot|document|certificate|newspaper|\bbook\b|stamp|\bcoin|currency|poster|signboard|sign board|inscription|plaque|museum|statue of|bust of|graffiti|x-ray)/i;
  const api = (base, params) => fetch(`${base}?${new URLSearchParams({ format: 'json', origin: '*', ...params })}`).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
  const rad = (x) => (x * Math.PI) / 180;
  const km = (a, b) => { const x = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2; return 12742 * Math.asin(Math.sqrt(x)); };
  const text = (html) => { const d = document.createElement('div'); d.innerHTML = html || ''; return d.textContent.replace(/\s+/g, ' ').trim().slice(0, 80); };
  const META = 'Artist|LicenseShortName|LicenseUrl|ImageDescription';

  // ---------- 1. Wikipedia lead image ----------
  async function fromWikipedia(titles, near) {
    const r = await api(WP, { action: 'query', redirects: 1, prop: 'pageimages|coordinates|pageprops', piprop: 'thumbnail|name', pithumbsize: 1600, pilicense: 'any', titles: titles.join('|') });
    const qy = r.query || {};
    const hop = (t) => { (qy.normalized || []).forEach((n) => { if (n.from === t) t = n.to; }); (qy.redirects || []).forEach((n) => { if (n.from === t) t = n.to; }); return t; };
    const pages = Object.values(qy.pages || {});
    for (const t of titles) {
      const p = pages.find((x) => x.title === hop(t));
      if (!p || 'missing' in p || !p.thumbnail || !p.pageimage) continue;
      if (p.pageprops && 'disambiguation' in p.pageprops) continue;
      if (BAD.test(p.pageimage)) continue;
      if (p.thumbnail.width < 500) continue;
      const c = p.coordinates && p.coordinates[0];
      if (near && c && km(near, { lat: c.lat, lng: c.lon }) > 35) continue; // same name, different place
      const credit = await fileCredit(p.pageimage).catch(() => ({}));
      return { src: p.thumbnail.source, subject: p.title, page: `https://en.wikipedia.org/wiki/${encodeURIComponent(p.title.replace(/ /g, '_'))}`, source: 'Wikipedia', ...credit };
    }
    return null;
  }
  async function fileCredit(file) {
    const r = await api(WP, { action: 'query', prop: 'imageinfo', iiprop: 'extmetadata|url', iiextmetadatafilter: META, titles: 'File:' + file });
    const p = Object.values((r.query || {}).pages || {})[0];
    const ii = p && p.imageinfo && p.imageinfo[0];
    if (!ii) return {};
    const m = ii.extmetadata || {};
    return { author: text(m.Artist && m.Artist.value) || 'Wikimedia contributor', license: text(m.LicenseShortName && m.LicenseShortName.value), licenseUrl: (m.LicenseUrl && m.LicenseUrl.value) || '', filePage: ii.descriptionurl };
  }

  // ---------- 2. Wikipedia articles geotagged near the town (temples, forts, lakes, stations...) ----------
  async function fromWikipediaNear(near, name) {
    const r = await api(WP, { action: 'query', generator: 'geosearch', ggscoord: `${near.lat}|${near.lng}`, ggsradius: 10000, ggslimit: 30, prop: 'pageimages|pageprops', piprop: 'thumbnail|name', pithumbsize: 1600, pilicense: 'any' });
    const nm = (name || '').toLowerCase();
    const pages = Object.values((r.query || {}).pages || {})
      .filter((p) => p.thumbnail && p.pageimage && !BAD.test(p.pageimage) && !JUNK.test(p.pageimage) && !JUNK.test(p.title) && p.thumbnail.width >= 800 && p.thumbnail.width >= p.thumbnail.height * 1.1 && !(p.pageprops && 'disambiguation' in p.pageprops))
      .map((p) => ({ p, score: (p.title.toLowerCase().includes(nm) ? 10 : 0) - (p.index || 0) / 10 }))
      .sort((a, b) => b.score - a.score);
    if (!pages.length) return null;
    const p = pages[0].p;
    const credit = await fileCredit(p.pageimage).catch(() => ({}));
    return { src: p.thumbnail.source, subject: p.title.toLowerCase().includes(nm) ? p.title : `${p.title}, near ${name}`, page: `https://en.wikipedia.org/wiki/${encodeURIComponent(p.title.replace(/ /g, '_'))}`, source: 'Wikipedia', ...credit };
  }

  // ---------- 3 & 4. Wikimedia Commons ----------
  function pickCommons(r, words) {
    const ws = (words || []).filter(Boolean).map((w) => w.toLowerCase());
    const pages = Object.values((r.query || {}).pages || {})
      .map((p) => ({ p, score: ws.reduce((t, w, i) => t + (p.title.toLowerCase().includes(w) ? (i ? 3 : 10) : 0), 0) - (p.index || 0) / 10 }))
      .sort((a, b) => b.score - a.score).map((x) => x.p);
    for (const p of pages) {
      const ii = p.imageinfo && p.imageinfo[0];
      if (!ii || ii.mime !== 'image/jpeg' || BAD.test(p.title) || JUNK.test(p.title)) continue;
      const desc = ii.extmetadata && ii.extmetadata.ImageDescription ? text(ii.extmetadata.ImageDescription.value) : '';
      if (desc && JUNK.test(desc)) continue;
      if (ii.width < 1000 || ii.width < ii.height * 1.15) continue; // landscape photos only, for banners
      const m = ii.extmetadata || {};
      return { src: ii.thumburl || ii.url, subject: p.title.replace(/^File:/, '').replace(/\.[a-z]+$/i, '').replace(/[_-]+/g, ' ').slice(0, 70), author: text(m.Artist && m.Artist.value) || 'Wikimedia contributor', license: text(m.LicenseShortName && m.LicenseShortName.value), licenseUrl: (m.LicenseUrl && m.LicenseUrl.value) || '', page: ii.descriptionurl, source: 'Wikimedia Commons' };
    }
    return null;
  }
  const II = { prop: 'imageinfo', iiprop: 'url|size|mime|extmetadata', iiurlwidth: 1600, iiextmetadatafilter: META };
  const fromCommonsGeo = (near, words) => api(CM, { action: 'query', generator: 'geosearch', ggscoord: `${near.lat}|${near.lng}`, ggsradius: 10000, ggslimit: 50, ggsnamespace: 6, ...II }).then((r) => pickCommons(r, words));
  const fromCommonsSearch = (q, words) => api(CM, { action: 'query', generator: 'search', gsrsearch: `${q} filetype:bitmap`, gsrnamespace: 6, gsrlimit: 25, ...II }).then((r) => pickCommons(r, words));

  // make sure the picture actually loads before we show it
  const preload = (src) => new Promise((ok, bad) => { const i = new Image(); const t = setTimeout(() => bad(new Error('timeout')), 15000); i.onload = () => { clearTimeout(t); ok(); }; i.onerror = () => { clearTimeout(t); bad(new Error('load')); }; i.src = src; });

  const STATE_TITLE = { 'Andaman and Nicobar': 'Andaman and Nicobar Islands', 'Jammu and Kashmir': 'Jammu and Kashmir (union territory)', Delhi: 'Delhi' };

  async function lookup(place) {
    const near = Number.isFinite(place.lat) && Number.isFinite(place.lng) ? { lat: place.lat, lng: place.lng } : null;
    const steps = [];
    if (place.kind === 'state') {
      const t = STATE_TITLE[place.name] || place.name;
      steps.push(() => fromWikipedia([t, `Tourism in ${t}`]));
      steps.push(() => fromCommonsSearch(`${place.name} landscape India`, [place.name]));
    } else {
      const n = place.name, st = place.state;
      const titles = [st && `${n}, ${st}`, st && `${n} (${st})`, place.district && place.district !== n && `${n}, ${place.district}`, n].filter(Boolean);
      const words = [n, place.district, st];
      steps.push(() => fromWikipedia(titles, near));
      if (near) steps.push(() => fromWikipediaNear(near, n));
      if (near) steps.push(() => fromCommonsGeo(near, words));
      steps.push(() => fromCommonsSearch(`${n} ${st || 'India'}`, words));
      if (place.district && place.district !== n) steps.push(() => fromWikipedia([`${place.district} district`, place.district], null));
    }
    for (const step of steps) {
      try {
        const p = await step();
        if (p) { await preload(p.src); return p; }
      } catch (e) { /* try the next source */ }
    }
    return null;
  }

  function keyFor(place) { return place.kind === 'state' ? 'state:' + place.name : place.id || `${place.name}|${place.state || ''}`; }

  function get(place) {
    if (!place || !place.name) return Promise.resolve(null);
    const k = keyFor(place);
    const hit = cache[k];
    if (hit && hit.src) return Promise.resolve(hit);
    if (hit && hit.miss && Date.now() - hit.miss < MISS_TTL) return Promise.resolve(null);
    if (!inflight[k]) {
      inflight[k] = lookup(place).then((p) => {
        cache[k] = p || { miss: Date.now() }; save(); delete inflight[k]; return p;
      }, () => { delete inflight[k]; return null; });
    }
    return inflight[k];
  }

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const cssUrl = (u) => `url("${String(u).replace(/["\\\n]/g, encodeURIComponent)}")`;

  // Paint a fetched photo onto a banner element (keeps the shade gradient on top)
  function apply(el, place, shade, fallbackBg, isCurrent) {
    if (!el) return Promise.resolve(null);
    el.classList.add('ph-loading');
    return get(place).then((p) => {
      if (isCurrent && !isCurrent()) return p;
      el.classList.remove('ph-loading');
      if (!p) return null;
      el.style.background = `${shade ? shade + ', ' : ''}${cssUrl(p.src)} center/cover${fallbackBg ? ', ' + fallbackBg : ''}`;
      el.classList.add('ph-in');
      let chip = el.querySelector(':scope > .ph-credit');
      if (!chip) { chip = document.createElement('a'); chip.className = 'ph-credit'; chip.target = '_blank'; chip.rel = 'noopener'; el.appendChild(chip); }
      chip.href = p.filePage || p.page;
      chip.textContent = `📷 ${p.author || 'Wikimedia'}${p.license ? ' · ' + p.license : ''}`;
      chip.title = `${p.subject || place.name}: photo via ${p.source}. Click for source and licence.`;
      return p;
    });
  }

  return { get, apply, esc };
})();
