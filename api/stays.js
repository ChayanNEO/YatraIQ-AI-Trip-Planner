/* YatraIQ: live stays proxy (Vercel serverless function).
   GET /api/stays?lat=&lng=&checkin=YYYY-MM-DD&checkout=YYYY-MM-DD&adults=2[&town=Goa]
   Returns real, bookable hotel prices from the provider you configure; an unconfigured provider answers 501 and the
   site keeps its clearly-labelled estimates.

   HOTELS via Amadeus Self-Service (https://developers.amadeus.com): AMADEUS_CLIENT_ID, AMADEUS_CLIENT_SECRET,
   AMADEUS_ENV=production for live rates (the default test environment has limited data). Amadeus doesn't return
   guest ratings here, so cards show price and distance only.

   OR any REST hotel-search provider: STAY_API_URL with placeholders {lat} {lng} {checkin} {checkout} {adults} {town},
   STAY_API_HEADERS (JSON), STAY_FIELD_MAP (JSON, dotted paths):
     {"list":"results","id":"id","name":"name","price":"price_per_night","type":"type","rating":"rating","reviews":"review_count",
      "lat":"lat","lng":"lng","url":"link","image":"photo"}
   "price" must be the price per room per night in rupees. Set these in Vercel > Settings > Environment Variables. */
const amadeus = require('./_amadeus');
const get = (o, p) => (p ? String(p).split('.').reduce((a, k) => (a == null ? undefined : a[k]), o) : o);
const num = (v) => { const n = parseFloat(String(v == null ? '' : v).replace(/[^0-9.]/g, '')); return Number.isFinite(n) ? n : 0; };
const title = (s) => String(s || '').toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase());
const nights = (a, b) => Math.max(1, Math.round((Date.parse(b) - Date.parse(a)) / 86400000));

async function fromAmadeus(q) {
  const list = await amadeus.api('/v1/reference-data/locations/hotels/by-geocode', { latitude: q.lat, longitude: q.lng, radius: '10', radiusUnit: 'KM', hotelSource: 'ALL' });
  if (!list.ok) return { status: 502, body: { error: 'provider_' + list.status } };
  const hotels = (list.json.data || []).slice(0, 36), n = nights(q.checkin, q.checkout), out = [];
  for (let i = 0; i < hotels.length; i += 12) { // small batches: one bad property code would sink a big request
    const ids = hotels.slice(i, i + 12).map((h) => h.hotelId).join(',');
    const r = await amadeus.api('/v3/shopping/hotel-offers', { hotelIds: ids, adults: q.adults, checkInDate: q.checkin, checkOutDate: q.checkout, roomQuantity: '1', currency: 'INR', bestRateOnly: 'true' });
    if (!r.ok) continue;
    for (const d of r.json.data || []) {
      const o = d.offers && d.offers[0]; if (!o || !o.price) continue;
      const total = num(o.price.total), cat = o.room && o.room.typeEstimated && o.room.typeEstimated.category;
      if (!total) continue;
      out.push({ id: d.hotel.hotelId, name: title(d.hotel.name), type: cat ? title(String(cat).replace(/_/g, ' ')) : 'Hotel', price: Math.round(total / n), rating: 0, reviews: 0, lat: +d.hotel.latitude || 0, lng: +d.hotel.longitude || 0, url: '', image: '' });
    }
  }
  return { status: 200, body: { source: 'Amadeus', hotels: out } };
}

async function fromGeneric(q) {
  const url = process.env.STAY_API_URL; if (!url) return { status: 501, body: { error: 'not_configured' } };
  let headers = { Accept: 'application/json' }, map;
  try { Object.assign(headers, JSON.parse(process.env.STAY_API_HEADERS || '{}')); map = JSON.parse(process.env.STAY_FIELD_MAP || '{}'); } catch { return { status: 500, body: { error: 'bad_config' } }; }
  const target = url.replace('{lat}', q.lat).replace('{lng}', q.lng).replace('{checkin}', q.checkin).replace('{checkout}', q.checkout).replace('{adults}', q.adults).replace('{town}', encodeURIComponent(q.town || ''));
  const r = await fetch(target, { headers, signal: AbortSignal.timeout(15000) });
  if (!r.ok) return { status: 502, body: { error: 'provider_' + r.status } };
  const list = get(await r.json(), map.list || '');
  if (!Array.isArray(list)) return { status: 502, body: { error: 'unexpected_shape' } };
  const out = list.map((o, i) => { const link = String(get(o, map.url) || ''); return {
    id: String(get(o, map.id) || 'g' + i), name: String(get(o, map.name) || '').trim(), type: String(get(o, map.type) || 'Hotel'), price: Math.round(num(get(o, map.price))),
    rating: num(get(o, map.rating)), reviews: Math.round(num(get(o, map.reviews))), lat: num(get(o, map.lat)), lng: num(get(o, map.lng)), url: /^https?:\/\//.test(link) ? link : '', image: '' }; }).filter((h) => h.name && h.price > 0);
  return { status: 200, body: { source: new URL(target).hostname, hotels: out } };
}

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  const q = req.query || Object.fromEntries(new URL(req.url, 'http://x').searchParams);
  if (!/^-?\d+(\.\d+)?$/.test(q.lat || '') || !/^-?\d+(\.\d+)?$/.test(q.lng || '') || !/^\d{4}-\d{2}-\d{2}$/.test(q.checkin || '') || !/^\d{4}-\d{2}-\d{2}$/.test(q.checkout || '')) { res.status(400).json({ error: 'bad_request' }); return; }
  q.adults = String(Math.min(9, Math.max(1, +q.adults || 2)));
  try {
    const out = amadeus.configured() ? await fromAmadeus(q) : await fromGeneric(q);
    if (out.status === 200) res.setHeader('Cache-Control', 's-maxage=600, stale-while-revalidate=1800');
    res.status(out.status).json(out.status === 200 ? { updated: new Date().toISOString(), ...out.body, hotels: out.body.hotels.sort((a, b) => a.price - b.price).slice(0, 18) } : out.body);
  } catch { res.status(502).json({ error: 'fetch_failed' }); }
};
