/* YatraIQ: live transport proxy (Vercel serverless function).
   GET /api/transport?mode=flight|train|bus&from=<code or name>&to=<code or name>&date=YYYY-MM-DD[&adults=1]

   Browsers can't read booking sites (CORS, API keys), so this function calls the providers YOU configure and
   returns one clean shape. Nothing is invented: an unconfigured mode answers 501 and the site keeps its
   clearly-labelled estimates for it.

   FLIGHTS: Amadeus Self-Service API (https://developers.amadeus.com)
     AMADEUS_CLIENT_ID, AMADEUS_CLIENT_SECRET   your API key and secret
     AMADEUS_ENV                                "production" for live fares; default "test" (Amadeus test data is limited)
     `from`/`to` must be IATA airport codes (e.g. CCU, GOI).

   TRAINS / BUSES: any REST provider (e.g. a RapidAPI rail or bus-search API). For MODE = TRAIN or BUS:
     <MODE>_API_URL      endpoint; placeholders {from} {to} {date} (YYYY-MM-DD) {date_ddmmyyyy} are filled in
     <MODE>_API_HEADERS  JSON of headers to send, e.g. {"X-RapidAPI-Key":"...","X-RapidAPI-Host":"..."}
     <MODE>_FIELD_MAP    JSON mapping the provider's fields to ours (dotted paths allowed):
                         {"list":"data","name":"train_name","number":"train_number","dep":"from_std","arr":"to_sta",
                          "duration":"travel_time","fare":"fare","seats":"available","url":"link"}
                         "duration" may be "HH:MM" text; set "durationUnit":"min" if it's a number of minutes.
   Environment variables live in Vercel > Project > Settings > Environment Variables. */

const amadeus = require('./_amadeus');
const get = (o, path) => (path ? String(path).split('.').reduce((a, k) => (a == null ? undefined : a[k]), o) : o);
const hhmm = (v) => { const m = /(\d{1,2}):(\d{2})/.exec(String(v || '')); return m ? `${m[1].padStart(2, '0')}:${m[2]}` : ''; };
const isoDur = (d) => { const m = /^PT(?:(\d+)H)?(?:(\d+)M)?$/.exec(d || ''); return m ? (+m[1] || 0) + (+m[2] || 0) / 60 : 0; };
const title = (s) => String(s || '').toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase());
const num = (v) => { const n = parseFloat(String(v == null ? '' : v).replace(/[^0-9.]/g, '')); return Number.isFinite(n) ? n : 0; };
const dayDiff = (a, b) => Math.max(0, Math.round((Date.parse(String(b).slice(0, 10)) - Date.parse(String(a).slice(0, 10))) / 86400000));

async function amadeusFlights(q) {
  if (!amadeus.configured()) return { status: 501, body: { error: 'not_configured' } };
  const r = await amadeus.api('/v2/shopping/flight-offers', { originLocationCode: q.from, destinationLocationCode: q.to, departureDate: q.date, adults: String(Math.min(9, Math.max(1, +q.adults || 1))), currencyCode: 'INR', max: '15' });
  if (!r.ok) return { status: 502, body: { error: 'provider_' + r.status } };
  const j = r.json, carriers = (j.dictionaries && j.dictionaries.carriers) || {};
  const seen = new Set(), options = [];
  for (const o of j.data || []) {
    const it = o.itineraries && o.itineraries[0]; if (!it || !it.segments || !it.segments.length) continue;
    const a = it.segments[0], z = it.segments[it.segments.length - 1];
    const key = `${a.carrierCode}${a.number}${a.departure.at}`; if (seen.has(key)) continue; seen.add(key);
    options.push({
      name: title(carriers[a.carrierCode]) || a.carrierCode, number: `${a.carrierCode} ${a.number}`,
      dep: hhmm(a.departure.at), arr: hhmm(z.arrival.at), dayOffset: dayDiff(a.departure.at, z.arrival.at), hrs: isoDur(it.duration),
      stops: it.segments.length === 1 ? 'Non-stop' : `${it.segments.length - 1} stop${it.segments.length > 2 ? 's' : ''}`,
      fare: Math.round(num(o.price && (o.price.grandTotal || o.price.total))), seats: o.numberOfBookableSeats || 0,
    });
  }
  options.sort((x, y) => x.fare - y.fare);
  return { status: 200, body: { source: 'Amadeus', options: options.slice(0, 8) } };
}

async function generic(mode, q) {
  const M = mode.toUpperCase(), url = process.env[M + '_API_URL'];
  if (!url) return { status: 501, body: { error: 'not_configured' } };
  let headers = { Accept: 'application/json' }, map;
  try { Object.assign(headers, JSON.parse(process.env[M + '_API_HEADERS'] || '{}')); map = JSON.parse(process.env[M + '_FIELD_MAP'] || '{}'); }
  catch { return { status: 500, body: { error: 'bad_config' } }; }
  const [y, m, d] = q.date.split('-');
  const target = url.replace('{from}', encodeURIComponent(q.from)).replace('{to}', encodeURIComponent(q.to)).replace('{date}', q.date).replace('{date_ddmmyyyy}', `${d}${m}${y}`);
  const r = await fetch(target, { headers, signal: AbortSignal.timeout(15000) });
  if (!r.ok) return { status: 502, body: { error: 'provider_' + r.status } };
  const j = await r.json(), list = get(j, map.list || '');
  if (!Array.isArray(list)) return { status: 502, body: { error: 'unexpected_shape' } };
  const options = [];
  for (const o of list) {
    const name = String(get(o, map.name) || '').trim(); if (!name) continue;
    const dur = get(o, map.duration); let hrs = 0;
    if (typeof dur === 'number' || map.durationUnit === 'min') hrs = num(dur) / 60; else { const t = /(\d+):(\d{2})/.exec(String(dur || '')); hrs = t ? +t[1] + +t[2] / 60 : 0; }
    const link = String(get(o, map.url) || '');
    options.push({ name, number: String(get(o, map.number) || ''), dep: hhmm(get(o, map.dep)), arr: hhmm(get(o, map.arr)), dayOffset: 0, hrs, stops: '', fare: Math.round(num(get(o, map.fare))), seats: Math.round(num(get(o, map.seats))), url: /^https?:\/\//.test(link) ? link : '' });
  }
  return { status: 200, body: { source: new URL(target).hostname, options: options.filter((o) => o.dep && o.arr && o.hrs > 0).slice(0, 10) } };
}

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  const q = req.query || Object.fromEntries(new URL(req.url, 'http://x').searchParams);
  const mode = String(q.mode || '');
  if (!['flight', 'train', 'bus'].includes(mode) || !q.from || !q.to || !/^\d{4}-\d{2}-\d{2}$/.test(q.date || '')) { res.status(400).json({ error: 'bad_request' }); return; }
  if (mode === 'flight' && !(/^[A-Za-z]{3}$/.test(q.from) && /^[A-Za-z]{3}$/.test(q.to))) { res.status(400).json({ error: 'need_iata_codes' }); return; }
  try {
    const out = mode === 'flight' ? await amadeusFlights({ ...q, from: q.from.toUpperCase(), to: q.to.toUpperCase() }) : await generic(mode, q);
    if (out.status === 200) res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=900');
    res.status(out.status).json(out.status === 200 ? { mode, updated: new Date().toISOString(), ...out.body } : out.body);
  } catch { res.status(502).json({ error: 'fetch_failed' }); }
};
