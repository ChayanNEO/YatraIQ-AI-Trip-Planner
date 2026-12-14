/* YatraIQ: live stays. Asks /api/stays (see api/stays.js) for real bookable hotel prices at the destination and swaps
   them in for the estimated ones. Without a configured provider the Stays tab keeps its estimates, labelled as such.
   Also builds "check live" hotel search links. */
window.LiveStays = (function () {
  const E = window.Engine;
  const dates = (p) => {
    const f = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const a = new Date(p.input.start + 'T00:00:00'), b = new Date(a); b.setDate(b.getDate() + Math.max(1, p.nights));
    return { checkin: f(a), checkout: f(b) };
  };
  function links(p, hotelName) {
    const { checkin, checkout } = dates(p), t = p.dest.name, ad = Math.max(1, p.input.adults), q = encodeURIComponent(hotelName ? `${hotelName} ${t}` : `${t}, ${p.dest.state || ''}, India`);
    return [
      { label: 'Booking.com', url: `https://www.booking.com/searchresults.html?ss=${q}&checkin=${checkin}&checkout=${checkout}&group_adults=${ad}&no_rooms=${Math.max(1, p.rooms || 1)}` },
      { label: 'Google Hotels', url: `https://www.google.com/travel/search?q=${encodeURIComponent(`${hotelName || 'hotels'} in ${t}`)}` },
      { label: 'Airbnb', url: `https://www.airbnb.co.in/s/${encodeURIComponent(`${t}, India`)}/homes?checkin=${checkin}&checkout=${checkout}&adults=${ad}` },
    ];
  }
  async function load(p, done) {
    if (sessionStorage.getItem('yiq_live_off_stays') === '1' || !p.dest.lat) return;
    const { checkin, checkout } = dates(p);
    let j;
    try {
      const r = await fetch(`/api/stays?lat=${p.dest.lat}&lng=${p.dest.lng}&checkin=${checkin}&checkout=${checkout}&adults=${Math.max(1, p.input.adults)}&town=${encodeURIComponent(p.dest.name)}`, { cache: 'no-store' });
      if (r.status === 501 || r.status === 404) { sessionStorage.setItem('yiq_live_off_stays', '1'); return; }
      if (!r.ok) return;
      j = await r.json();
    } catch { return; }
    if (!j || !Array.isArray(j.hotels) || !j.hotels.length) return;
    const mid = (p.dest.stay[1] + p.dest.stay[2]) / 2;
    const live = j.hotels.map((h, i) => ({
      id: `lh${i}`, live: true, source: j.source, tier: h.price >= mid ? 2 : 1, name: h.name, type: h.type || 'Hotel', emoji: h.price >= mid ? '🏨' : '🏠',
      price: h.price, rating: h.rating ? h.rating.toFixed(1) : '', reviews: h.reviews || 0,
      dist: h.lat && h.lng ? E.haversine(p.dest, { lat: h.lat, lng: h.lng }).toFixed(1) : '', amen: [], perk: 'Live price for your dates', bookUrl: h.url || '',
    }));
    p.hotels = live;
    // keep the plan on the live stay closest to the budget style that was picked (cheapest if the plan was a backpacker one)
    const target = p.dest.stay[Math.min(2, p.tier)] || live[0].price;
    p.hotelSel = (p.tier === 0 ? live.slice() : live.slice().sort((a, b) => Math.abs(a.price - target) - Math.abs(b.price - target)))[0].id;
    if (p.tier === 0) p.hotelSel = live.slice().sort((a, b) => a.price - b.price)[0].id;
    done();
  }
  return { load, links };
})();
