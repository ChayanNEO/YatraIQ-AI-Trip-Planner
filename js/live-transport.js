/* YatraIQ: live transport. Asks /api/transport (see api/transport.js) for real options on each leg and swaps them
   in for the estimated ones of that mode. Modes without a configured provider keep their estimates, which the
   Getting there tab labels as estimates. Also builds "check live" search links for every option. */
window.LiveTransport = (function () {
  const E = window.Engine;
  const slug = (s) => String(s || '').toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const legInfo = (p, leg) => {
    const out = leg === 'out', d = new Date(p.input.start + 'T00:00:00'); if (!out) d.setDate(d.getDate() + p.input.days - 1);
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const o = p.origin, t = p.dest;
    const oAir = o.air || '', tAir = t.air ? t.air[0] : '', oRail = o.rail ? (Array.isArray(o.rail) ? o.rail[0] : o.rail) : '', tRail = t.rail ? t.rail[0] : '';
    return { iso, ddmmyyyy: `${iso.slice(8)}${iso.slice(5, 7)}${iso.slice(0, 4)}`, fromName: out ? o.name : t.name, toName: out ? t.name : o.name,
      fromAir: out ? oAir : tAir, toAir: out ? tAir : oAir, fromRail: out ? oRail : tRail, toRail: out ? tRail : oRail };
  };

  // "check live" search links (plain URLs: nothing is scraped)
  function links(p, leg, o) {
    const i = legInfo(p, leg);
    if (o.mode === 'flight') return { label: 'Check live fares', url: `https://www.google.com/travel/flights?q=${encodeURIComponent(`Flights from ${i.fromAir || i.fromName} to ${i.toAir || i.toName} on ${i.iso}`)}` };
    if (o.mode === 'train') return { label: 'Check live trains', url: i.fromRail && i.toRail ? `https://www.ixigo.com/search/result/train/${i.fromRail}/${i.toRail}/${i.ddmmyyyy}//1/0/0/0/ALL` : 'https://www.ixigo.com/trains' };
    if (o.mode === 'bus') return { label: 'Check live buses', url: `https://www.redbus.in/bus-tickets/${slug(i.fromName)}-to-${slug(i.toName)}` };
    return null;
  }

  const off = (m) => sessionStorage.getItem('yiq_live_off_' + m) === '1';
  async function fetchMode(p, leg, mode) {
    const i = legInfo(p, leg);
    const from = mode === 'flight' ? i.fromAir : mode === 'train' ? i.fromRail : i.fromName, to = mode === 'flight' ? i.toAir : mode === 'train' ? i.toRail : i.toName;
    if (!from || !to || off(mode) || !p.transport[leg].some((o) => o.mode === mode)) return null;
    try {
      const r = await fetch(`/api/transport?mode=${mode}&from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&date=${i.iso}&adults=${Math.max(1, p.input.adults)}`, { cache: 'no-store' });
      if (r.status === 501 || r.status === 404) { sessionStorage.setItem('yiq_live_off_' + mode, '1'); return null; } // not configured: stop asking this session
      if (!r.ok) return null;
      const j = await r.json(); return j && Array.isArray(j.options) && j.options.length ? j : null;
    } catch { return null; }
  }

  async function load(p, done) {
    let changed = false;
    const jobs = [];
    ['out', 'ret'].forEach((leg) => ['flight', 'train', 'bus'].forEach((mode) => jobs.push(fetchMode(p, leg, mode).then((j) => {
      if (!j) return;
      const old = p.transport[leg].filter((o) => o.mode === mode), ref = old[0] || {};
      const live = j.options.map((o, k) => ({
        id: `live-${mode}-${leg}-${k}`, mode, live: true, source: j.source, updated: j.updated, name: o.name, number: o.number,
        fromLbl: ref.fromLbl || '', toLbl: ref.toLbl || '', dep: o.dep, arr: o.arr, dayOffset: o.dayOffset || 0, hrs: o.hrs, km: ref.km || 0,
        stops: o.stops || '', last: ref.last || null, bookUrl: o.url || '',
        classes: [{ code: 'LV', name: 'Live fare', fare: o.fare, avail: o.seats ? `${o.seats} seat${o.seats > 1 ? 's' : ''} left` : 'Live' }],
      })).filter((o) => o.classes[0].fare > 0);
      if (!live.length) return;
      p.transport[leg] = p.transport[leg].filter((o) => o.mode !== mode).concat(live);
      const selKey = leg + 'Sel', sel = p.transport[selKey];
      if (!sel || !p.transport[leg].some((o) => o.id === sel.id)) { // the picked option was swapped out: pick the cheapest now
        const best = p.transport[leg].reduce((a, o) => (E.minClass(o).fare < E.minClass(a).fare ? o : a));
        p.transport[selKey] = { id: best.id, ci: best.classes ? best.classes.indexOf(E.minClass(best)) : 0 };
      }
      changed = true;
    }))));
    await Promise.all(jobs);
    if (changed && done) done();
  }
  return { load, links };
})();
