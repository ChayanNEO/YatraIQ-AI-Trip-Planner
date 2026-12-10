/* =========================================================
   YatraIQ — Scenic illustrations (pure SVG, works offline)
   Scene.url(kind, seed) → data: URI for CSS backgrounds
   Scene.forDest(dest)   → best scene kind for a destination
   ========================================================= */
window.Scene = (function () {
  const rng = (seed) => { let a = 0; for (const c of String(seed)) a = (a * 31 + c.charCodeAt(0)) | 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
  const W = 400, H = 260;

  const SKIES = {
    day: ['#9cc9e0', '#e9f1ee'], warm: ['#f3b27a', '#fbe3c2'], dusk: ['#5d6fa3', '#f2a679'], dawn: ['#c9d9e8', '#f6dcc5'], haze: ['#e9c79a', '#f6ead6'],
  };
  const sky = (k, sunX, sunY, sunC) => `<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${SKIES[k][0]}"/><stop offset="1" stop-color="${SKIES[k][1]}"/></linearGradient></defs>
    <rect width="${W}" height="${H}" fill="url(#s)"/><circle cx="${sunX}" cy="${sunY}" r="26" fill="${sunC}" opacity=".9"/>`;
  const ridge = (r, base, amp, n, color, op = 1) => {
    let d = `M0 ${H} L0 ${base}`;
    for (let i = 1; i <= n; i++) { const x = (W / n) * i, y = base - amp * (0.4 + r() * 0.8) * (i % 2 ? 1 : 0.45); d += ` L${x.toFixed(0)} ${y.toFixed(0)}`; }
    return `<path d="${d} L${W} ${H} Z" fill="${color}" opacity="${op}"/>`;
  };
  const hills = (base, amp, color) => `<path d="M0 ${H} L0 ${base} C ${W * 0.25} ${base - amp}, ${W * 0.45} ${base + amp * 0.3}, ${W * 0.7} ${base - amp * 0.6} S ${W} ${base - amp * 0.2}, ${W} ${base} L${W} ${H} Z" fill="${color}"/>`;
  const palm = (x, y, s, c = '#2f4a3a') => `<g transform="translate(${x} ${y}) scale(${s})" fill="${c}"><path d="M0 0 C 4 -30, 2 -60, 8 -90 L12 -90 C 7 -60, 9 -30, 6 0 Z"/>
    <path d="M10 -90 C -10 -100, -30 -95, -42 -80 C -25 -92, -8 -92, 10 -88Z"/><path d="M10 -90 C 30 -102, 52 -96, 60 -80 C 44 -92, 26 -92, 10 -88Z"/>
    <path d="M10 -90 C 0 -110, -20 -118, -34 -112 C -18 -110, -4 -102, 10 -88Z"/><path d="M10 -90 C 22 -112, 42 -116, 52 -108 C 38 -108, 22 -100, 10 -88Z"/></g>`;
  const pine = (x, y, s, c) => `<path transform="translate(${x} ${y}) scale(${s})" d="M0 0 L-10 0 L-3 -12 L-8 -12 L-2 -24 L-6 -24 L0 -38 L6 -24 L2 -24 L8 -12 L3 -12 L10 0 Z" fill="${c}"/>`;
  const waves = (y, c) => [0, 1, 2].map((i) => `<path d="M${20 + i * 120} ${y + i * 9} q 15 -6 30 0 t 30 0" stroke="${c}" stroke-width="2" fill="none" opacity=".55"/>`).join('');

  const KINDS = {
    beach(r) {
      return sky('day', 300, 70, '#fff3c9') +
        `<rect y="140" width="${W}" height="60" fill="#4f9fb5"/><rect y="140" width="${W}" height="14" fill="#7dc0cc"/>${waves(165, '#fff')}
         <path d="M0 200 C 120 180, 260 190, 400 176 L400 260 L0 260Z" fill="#ecd3a2"/><path d="M0 214 C 140 200, 280 210, 400 196 L400 260 L0 260Z" fill="#e2c38c"/>
         ${palm(60, 222, 1.05)}${palm(330 + r() * 30, 214, 0.75, '#3a5a46')}`;
    },
    mountains(r) {
      return sky('dawn', 90, 60, '#fff6dc') + ridge(r, 150, 90, 6, '#8fa7b8', 0.9) + ridge(r, 175, 70, 8, '#5e7f74') + hills(215, 30, '#3f6152') +
        [40, 70, 300, 335, 360].map((x, i) => pine(x, 228 + (i % 2) * 6, 1 + r() * 0.5, '#2b4639')).join('');
    },
    snow(r) {
      const base = 155, n = 5; let pts = [];
      for (let i = 0; i <= n; i++) pts.push([(W / n) * i, i % 2 ? base - 95 - r() * 25 : base - 20]);
      const d = 'M0 260 ' + pts.map((p) => `L${p[0].toFixed(0)} ${p[1].toFixed(0)}`).join(' ') + ' L400 260Z';
      const caps = pts.filter((_, i) => i % 2).map((p) => `<path d="M${p[0] - 26} ${p[1] + 34} L${p[0]} ${p[1]} L${p[0] + 26} ${p[1] + 34} L${p[0] + 12} ${p[1] + 28} L${p[0]} ${p[1] + 38} L${p[0] - 12} ${p[1] + 28}Z" fill="#fbfdff"/>`).join('');
      return sky('day', 320, 55, '#fffbe8') + `<path d="${d}" fill="#7d93ad"/>${caps}` + hills(205, 28, '#4f6f63') +
        [30, 60, 90, 310, 345, 375].map((x) => pine(x, 236, 1.1 + r() * 0.5, '#2a4437')).join('');
    },
    heritage(r) {
      const c = '#b8643f', c2 = '#9c5233';
      const dome = (x, y, w) => `<path d="M${x - w} ${y} C ${x - w} ${y - w * 1.3}, ${x} ${y - w * 1.6}, ${x} ${y - w * 2} C ${x} ${y - w * 1.6}, ${x + w} ${y - w * 1.3}, ${x + w} ${y}Z" fill="${c2}"/>`;
      return sky('warm', 320, 62, '#fff1d6') +
        `<rect x="110" y="120" width="180" height="90" fill="${c}"/><rect x="80" y="150" width="240" height="60" fill="${c}"/>
         ${dome(200, 122, 34)}${dome(140, 152, 16)}${dome(260, 152, 16)}
         <rect x="70" y="100" width="12" height="110" fill="${c2}"/>${dome(76, 102, 9)}<rect x="318" y="100" width="12" height="110" fill="${c2}"/>${dome(324, 102, 9)}
         ${[130, 160, 190, 220, 250].map((x) => `<path d="M${x} 210 L${x} 178 C ${x} 168, ${x + 18} 168, ${x + 18} 178 L${x + 18} 210Z" fill="#7c3f27"/>`).join('')}
         <rect y="210" width="${W}" height="50" fill="#e7c9a0"/><rect y="226" width="${W}" height="34" fill="#9fc0c4" opacity=".7"/>`;
    },
    spiritual(r) {
      const t = (x, s) => `<path transform="translate(${x} 190) scale(${s})" d="M-30 0 L-30 -40 L-18 -40 C -18 -80, -6 -100, 0 -120 C 6 -100, 18 -80, 18 -40 L30 -40 L30 0Z" fill="#a14f34"/><circle cx="${x}" cy="${190 - 122 * s}" r="${3 * s}" fill="#f2c14e"/>`;
      return sky('dusk', 200, 120, '#ffd27a') + t(120, 0.9) + t(270, 1.2) + t(190, 0.7) +
        `<rect x="0" y="180" width="${W}" height="20" fill="#8a4a33"/>${[0, 1, 2].map((i) => `<rect x="0" y="${186 + i * 6}" width="${W}" height="2" fill="#6e3826" opacity=".6"/>`).join('')}
         <rect y="200" width="${W}" height="60" fill="#d9946a"/><rect y="200" width="${W}" height="60" fill="#5b6f9c" opacity=".55"/>${waves(222, '#ffd9a6')}
         ${[90, 160, 250, 320].map((x) => `<circle cx="${x}" cy="${215 + r() * 25}" r="3" fill="#ffcf6b"/>`).join('')}`;
    },
    nature(r) {
      return sky('dawn', 300, 70, '#fff3d0') + hills(150, 40, '#9bbf95') + hills(185, 45, '#6f9d6b') +
        `<g opacity=".45">${Array.from({ length: 9 }, (_, i) => `<path d="M0 ${200 + i * 7} C 120 ${185 + i * 7}, 260 ${200 + i * 7}, 400 ${186 + i * 7}" stroke="#3f6a3e" stroke-width="2" fill="none"/>`).join('')}</g>` +
        hills(228, 18, '#4e7c4a') + [50, 85, 330, 360].map((x) => `<circle cx="${x}" cy="${206 + r() * 10}" r="${14 + r() * 8}" fill="#355b3a"/><rect x="${x - 2}" y="${215}" width="4" height="16" fill="#3a2e22"/>`).join('');
    },
    backwaters(r) {
      return sky('warm', 200, 90, '#fff0c8') +
        `<path d="M0 150 C 100 140, 300 140, 400 150 L400 260 L0 260Z" fill="#5f9e8f"/><rect y="170" width="${W}" height="90" fill="#7fb7a3"/>${waves(195, '#eaf6ef')}
         <path d="M150 205 Q 200 222 250 205 L 240 196 L160 196Z" fill="#6b4a32"/><path d="M168 196 Q 200 176 232 196Z" fill="#c8a06a"/>
         <rect y="150" width="${W}" height="10" fill="#4c7d5a"/>${palm(30, 160, 1)}${palm(85, 158, 0.8)}${palm(320, 160, 0.95)}${palm(370, 158, 0.75)}`;
    },
    desert(r) {
      return sky('haze', 300, 75, '#fff0d0') +
        `<path d="M0 170 C 90 140, 170 175, 260 150 S 400 165, 400 165 L400 260 L0 260Z" fill="#e2a868"/>
         <path d="M0 205 C 120 175, 220 215, 320 190 S 400 200, 400 200 L400 260 L0 260Z" fill="#d18f50"/>
         <path d="M0 235 C 100 220, 260 240, 400 222 L400 260 L0 260Z" fill="#bf7b3f"/>
         <g fill="#6b4226" transform="translate(110 182)"><path d="M0 0 C 6 -14, 18 -14, 22 -4 C 26 -14, 34 -12, 36 -4 L44 -12 L48 -10 L42 4 L40 18 L37 18 L36 6 L10 6 L8 18 L5 18 L4 4Z"/></g>`;
    },
    city(r) {
      let b = '';
      for (let x = 0; x < W; x += 26 + r() * 14) { const h = 50 + r() * 90, w = 20 + r() * 16; b += `<rect x="${x.toFixed(0)}" y="${(200 - h).toFixed(0)}" width="${w.toFixed(0)}" height="${h.toFixed(0)}" fill="${r() > 0.5 ? '#4a4f6a' : '#5b5f7a'}"/>`;
        for (let wy = 210 - h; wy < 192; wy += 12) if (r() > 0.45) b += `<rect x="${(x + 5).toFixed(0)}" y="${wy.toFixed(0)}" width="4" height="5" fill="#ffd38a" opacity=".85"/>`; }
      return sky('dusk', 90, 110, '#ffc98a') + b + `<rect y="200" width="${W}" height="60" fill="#3d4258"/><rect y="200" width="${W}" height="60" fill="#e59a6b" opacity=".25"/>${waves(225, '#ffc98a')}`;
    },
    rails(r) {
      return sky('warm', 300, 80, '#fff0cc') + hills(170, 40, '#a9b98d') + hills(200, 25, '#7f9a6c') +
        `<path d="M170 260 L196 168 L204 168 L230 260Z" fill="#8c7b66"/>${Array.from({ length: 9 }, (_, i) => { const y = 172 + i * i * 1.15 + i * 2; const w = 6 + i * 6; return `<rect x="${200 - w}" y="${y.toFixed(0)}" width="${w * 2}" height="${2 + i * 0.6}" fill="#5a4636"/>`; }).join('')}
         <path d="M150 260 L198 168" stroke="#c9c2b6" stroke-width="2"/><path d="M250 260 L202 168" stroke="#c9c2b6" stroke-width="2"/>
         ${[40, 80, 320, 360].map((x) => `<circle cx="${x}" cy="${190 + r() * 10}" r="${12 + r() * 6}" fill="#56744a"/>`).join('')}`;
    },
  };

  const BY_ID = { goa: 'beach', manali: 'snow', jaipur: 'heritage', udaipur: 'heritage', rishikesh: 'spiritual', varanasi: 'spiritual', darjeeling: 'nature', gangtok: 'mountains', leh: 'snow', munnar: 'nature', alleppey: 'backwaters', ooty: 'nature', coorg: 'nature', hampi: 'heritage', pondicherry: 'beach', andaman: 'beach', shillong: 'nature', agra: 'heritage', amritsar: 'spiritual', mysuru: 'heritage', kolkata: 'city', mumbai: 'city', delhi: 'heritage', jaisalmer: 'desert', shimla: 'mountains', mcleodganj: 'mountains', gokarna: 'beach', kasol: 'mountains', puri: 'beach' };
  function forDest(d) {
    if (!d) return 'rails';
    if (BY_ID[d.id]) return BY_ID[d.id];
    const t = d.tags || [];
    if (t.includes('beach')) return 'beach';
    if (t.includes('snow')) return 'snow';
    if (t.includes('mountains')) return 'mountains';
    if (d.state === 'Rajasthan') return 'desert';
    if (d.state === 'Kerala') return 'backwaters';
    if (d.pop >= 100000) return 'city';
    if (t.includes('nature')) return 'nature';
    return t.includes('spiritual') ? 'spiritual' : 'heritage';
  }
  const cache = new Map();
  function url(kind, seed = kind) {
    const k = kind + '|' + seed;
    if (!cache.has(k)) {
      const body = (KINDS[kind] || KINDS.rails)(rng(seed));
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice">${body}</svg>`;
      cache.set(k, `url('data:image/svg+xml,${encodeURIComponent(svg).replace(/'/g, '%27')}')`); // single quotes: safe inside style="…" attributes
    }
    return cache.get(k);
  }
  return { url, forDest, kinds: Object.keys(KINDS) };
})();
