/* YatraIQ: live deals proxy (Vercel serverless function, GET /api/deals).
   The browser can't read deal/affiliate sites directly (CORS, API keys), so this function
   calls the deals API YOU configure, keeps the key on the server, and returns one clean shape.

   Environment variables (Vercel > Project > Settings > Environment Variables):
     DEALS_API_URL         required. The provider's "list offers/coupons" endpoint.
     DEALS_API_KEY         the key/token from your deals or affiliate provider.
     DEALS_API_KEY_HEADER  header name to send it in. Default: Authorization
     DEALS_API_KEY_PREFIX  text before the key in that header. Default: "Bearer " (use "" for none)
     DEALS_API_KEY_PARAM   send the key as this query parameter instead (e.g. api_key)
     DEALS_FIELD_MAP       JSON mapping the provider's field names to ours. Dotted paths work.
                           Example: {"list":"data.offers","title":"title","description":"description",
                           "code":"coupon_code","url":"link","merchant":"store","image":"image",
                           "expires":"end_date","category":"category","id":"id"}
                           "list" is where the array of offers sits (omit if the response is the array).
     DEALS_TRAVEL_ONLY     "1" (default) keeps only travel offers (trains, flights, hotels, buses, cabs,
                           holidays...). Set "0" to pass everything through.
   Nothing is invented: if the provider is not configured or fails, we answer with an error and the
   site falls back to its built-in offers. */

const DEFAULT_MAP = { list: '', id: 'id', title: 'title', description: 'description', code: 'code', url: 'url', merchant: 'merchant', image: 'image', expires: 'expires', category: 'category' };
const get = (o, path) => (path ? String(path).split('.').reduce((a, k) => (a == null ? undefined : a[k]), o) : o);
const str = (v) => (v == null ? '' : String(v).replace(/<[^>]*>/g, '').trim());
const CATS = [
  ['train', /\b(train|irctc|rail|railway|tatkal)\b/i], ['flight', /\b(flight|airline|air ?india|indigo|vistara|spicejet|akasa|airfare)\b/i],
  ['hotel', /\b(hotel|stay|resort|homestay|hostel|oyo|villa|lodg)/i], ['bus', /\b(bus|redbus|abhibus)\b/i],
  ['cab', /\b(cab|taxi|car rental|self.?drive|ola|uber|zoomcar)\b/i], ['holiday', /\b(holiday|tour|getaway|travel|vacation|cruise|visa|forex|insurance)\b/i],
];
const guess = (text) => { for (const [c, re] of CATS) if (re.test(text)) return c; return ''; };

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  const url = process.env.DEALS_API_URL;
  if (!url) { res.status(501).json({ error: 'not_configured' }); return; }
  let map = DEFAULT_MAP;
  try { if (process.env.DEALS_FIELD_MAP) map = { ...DEFAULT_MAP, ...JSON.parse(process.env.DEALS_FIELD_MAP) }; }
  catch { res.status(500).json({ error: 'bad_field_map' }); return; }
  try {
    const key = process.env.DEALS_API_KEY || '', headers = { Accept: 'application/json' };
    let target = url;
    if (key) {
      if (process.env.DEALS_API_KEY_PARAM) { const u = new URL(url); u.searchParams.set(process.env.DEALS_API_KEY_PARAM, key); target = u.toString(); }
      else headers[process.env.DEALS_API_KEY_HEADER || 'Authorization'] = (process.env.DEALS_API_KEY_PREFIX ?? 'Bearer ') + key;
    }
    const r = await fetch(target, { headers, signal: AbortSignal.timeout(12000) });
    if (!r.ok) { res.status(502).json({ error: 'provider_' + r.status }); return; }
    const data = await r.json();
    const list = get(data, map.list);
    if (!Array.isArray(list)) { res.status(502).json({ error: 'unexpected_shape' }); return; }
    const travelOnly = process.env.DEALS_TRAVEL_ONLY !== '0', now = Date.now(), seen = new Set(), deals = [];
    for (const o of list) {
      const title = str(get(o, map.title)), link = str(get(o, map.url));
      if (!title || !/^https?:\/\//i.test(link)) continue;
      const description = str(get(o, map.description)), merchant = str(get(o, map.merchant));
      const exp = get(o, map.expires), expMs = exp ? Date.parse(exp) : NaN;
      if (Number.isFinite(expMs) && expMs < now) continue; // already expired
      let category = str(get(o, map.category)).toLowerCase();
      const g = guess(`${category} ${title} ${description} ${merchant}`);
      if (!CATS.some(([c]) => c === category)) category = g || (category && !travelOnly ? category : '');
      if (travelOnly && !g && !category) continue;
      const id = str(get(o, map.id)) || link;
      if (seen.has(id)) continue; seen.add(id);
      deals.push({ id, title, description, code: str(get(o, map.code)), url: link, merchant, image: /^https?:\/\//i.test(str(get(o, map.image))) ? str(get(o, map.image)) : '', expires: Number.isFinite(expMs) ? new Date(expMs).toISOString() : '', category: category || 'holiday' });
    }
    deals.sort((a, b) => (a.expires || '9').localeCompare(b.expires || '9'));
    res.setHeader('Cache-Control', 's-maxage=900, stale-while-revalidate=3600');
    res.status(200).json({ updated: new Date().toISOString(), count: deals.length, deals: deals.slice(0, 300) });
  } catch (e) { res.status(502).json({ error: 'fetch_failed' }); }
};
