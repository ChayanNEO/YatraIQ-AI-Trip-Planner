/* =========================================================
   YatraIQ — Planning engine
   Builds a complete, budget-fitted trip plan offline.
   ========================================================= */
window.Engine = (function () {
  const { ORIGINS, DESTINATIONS, PHRASES, EMERGENCY, FESTIVALS } = window.DATA;

  // ---------- helpers ----------
  function hashStr(s) {
    let h = 1779033703 ^ s.length;
    for (let i = 0; i < s.length; i++) {
      h = Math.imul(h ^ s.charCodeAt(i), 3432918353);
      h = (h << 13) | (h >>> 19);
    }
    return h >>> 0;
  }
  function rngFrom(seed) {
    let a = typeof seed === 'number' ? seed : hashStr(String(seed));
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const pick = (r, arr) => arr[Math.floor(r() * arr.length)];
  const round10 = (n) => Math.round(n / 10) * 10;
  const inr = (n) => '₹' + Math.round(n).toLocaleString('en-IN');
  function haversine(a, b) {
    const R = 6371, toRad = (d) => (d * Math.PI) / 180;
    const dLat = toRad(b.lat - a.lat), dLng = toRad(b.lng - a.lng);
    const x = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(x));
  }
  const hhmm = (h) => {
    h = ((h % 24) + 24) % 24;
    const hr = Math.floor(h), mn = Math.round((h - hr) * 60 / 5) * 5;
    return String(mn === 60 ? hr + 1 : hr).padStart(2, '0') + ':' + String(mn === 60 ? 0 : mn).padStart(2, '0');
  };
  const durStr = (h) => { const hr = Math.floor(h), m = Math.round((h - hr) * 60); return `${hr}h ${String(m).padStart(2, '0')}m`; };

  // Curated hubs first; otherwise any of India's 7,900+ Census towns (js/bharat.js)
  const B = () => window.Bharat;
  const findOrigin = (name) => {
    const q = String(name == null ? '' : name).trim().toLowerCase();
    if (!q) return undefined;
    const vs = B() ? B().variants(q) : [q];
    const o = ORIGINS.find((x) => vs.includes(x.name.toLowerCase()) || `${x.name}, ${x.state}`.toLowerCase() === q);
    if (o) return o;
    const t = B() && B().find(name);
    return t ? B().originFor(t) : undefined;
  };
  const destCache = new Map();
  const townDest = (t) => { if (!destCache.has(t.code)) destCache.set(t.code, B().destFor(t)); return destCache.get(t.code); };
  const findDest = (q) => {
    q = String(q == null ? '' : q).trim().toLowerCase();
    if (!q) return undefined;
    const vs = B() ? B().variants(q) : [q];
    const exact = DESTINATIONS.find((d) => d.id === q || vs.includes(d.name.toLowerCase()) || `${d.name}, ${d.state}`.toLowerCase() === q ||
      vs.includes(d.name.toLowerCase().split(/ & |-| /)[0]));
    if (exact) return exact;
    const t = B() && B().find(q);
    if (t) return townDest(t);
    return q.length > 2 ? DESTINATIONS.find((d) => d.name.toLowerCase().includes(q) || d.state.toLowerCase() === q) : undefined;
  };

  // ---------- transport ----------
  const AIRLINES = [['Mayur Air', '6M'], ['Saras Airways', 'SR'], ['Neelkanth Jet', 'NK'], ['Kesari Wings', 'KW']];
  const BUS_OPS = ['Safar Express Travels', 'Mahalaxmi Tours', 'State RTC Volvo', 'Shubh Yatra Travels', 'Highway Kings Coaches'];
  const TRAIN_SUFFIX = ['Superfast Express', 'Mail', 'Express', 'Humsafar Express', 'Intercity SF'];
  const AVAIL = (r) => { const x = r(); return x < 0.55 ? `AVL ${Math.floor(r() * 120) + 5}` : x < 0.8 ? `RAC ${Math.floor(r() * 30) + 1}` : `WL ${Math.floor(r() * 40) + 1}`; };

  function legOptions(from, to, r, isReturn) {
    // from/to are {name, lat, lng, rail, air, ...}; one of them is a destination object (has .id)
    const dest = to.id ? to : from;
    const origin = to.id ? from : to;
    const km = Math.max(30, haversine(origin, dest) * 1.25);
    const opts = [];
    if (km < 45) {
      opts.push({ mode: 'local', id: 'local', name: 'Local cab / metro', fare: 150, hrs: 1, dep: '09:00', arr: '10:00', dayOffset: 0, km: Math.round(km) });
      return { km: Math.round(km), opts };
    }
    const fromLabel = (p) => (p.town ? `${p.id ? p.rail[1] : p.railName} station` : p.id ? (p.rail ? `${p.rail[1]} (${p.rail[0]})` : p.name) : `${p.name} (${p.rail})`);

    // Trains
    if (!dest.islands && dest.rail && origin.rail) {
      for (let i = 0; i < 2; i++) {
        const hrs = km / (i === 0 ? 58 : 50) + 0.4;
        const dep = isReturn ? 15 + r() * 8 : 16 + r() * 7;
        const hubName = dest.rail[1].split(' ')[0];
        const baseName = isReturn ? `${hubName} – ${origin.name}` : `${origin.name} – ${hubName}`;
        const sl = round10(Math.max(180, km * 0.48 + 40)), a3 = round10(Math.max(560, km * 1.25 + 60)), a2 = round10(Math.max(820, km * 1.8 + 80));
        opts.push({
          mode: 'train', id: `train${i}`, name: `${baseName} ${TRAIN_SUFFIX[(i + Math.floor(r() * 4)) % TRAIN_SUFFIX.length]}`,
          number: String((i === 0 ? 12000 : 22000) + Math.floor(r() * 999)),
          fromLbl: isReturn ? fromLabel(dest) : fromLabel(origin), toLbl: isReturn ? fromLabel(origin) : fromLabel(dest),
          dep: hhmm(dep), arr: hhmm(dep + hrs), dayOffset: Math.floor((dep + hrs) / 24), hrs, km: Math.round(km),
          classes: [
            { code: 'SL', name: 'Sleeper', fare: sl, avail: AVAIL(r) },
            { code: '3A', name: 'AC 3-Tier', fare: a3, avail: AVAIL(r) },
            { code: '2A', name: 'AC 2-Tier', fare: a2, avail: AVAIL(r) },
          ],
          last: dest.railLast || null,
        });
      }
    }
    // Buses
    if (!dest.islands && km <= 1150) {
      const hrs = km / 45 + 0.5;
      const dep = 19 + r() * 3.5;
      opts.push({
        mode: 'bus', id: 'bus', name: pick(r, BUS_OPS), fromLbl: isReturn ? dest.name : origin.name, toLbl: isReturn ? origin.name : dest.name,
        dep: hhmm(dep), arr: hhmm(dep + hrs), dayOffset: Math.floor((dep + hrs) / 24), hrs, km: Math.round(km),
        classes: [
          { code: 'NS', name: 'Non-AC Seater', fare: round10(Math.max(160, km * 1.05)), avail: `${Math.floor(r() * 25) + 4} seats` },
          { code: 'AS', name: 'AC Sleeper (Volvo)', fare: round10(Math.max(450, km * 1.75)), avail: `${Math.floor(r() * 18) + 2} berths` },
        ],
        last: null,
      });
    }
    // Flights
    if (dest.air && (origin.air || dest.islands) && km > 280) {
      for (let i = 0; i < 2; i++) {
        const [al, code] = AIRLINES[(Math.floor(r() * AIRLINES.length) + i) % AIRLINES.length];
        const airKm = km / 1.25;
        const stop = airKm > 1900 || (dest.islands && !['Chennai', 'Kolkata', 'Delhi', 'Bengaluru'].includes(origin.name));
        const hrs = 0.9 + airKm / 700 + (stop ? 2.2 : 0);
        const dep = 6 + r() * 15;
        const fare = round10(1800 + airKm * (i === 0 ? 2.6 : 3.1) + r() * 700 + (stop ? 900 : 0));
        opts.push({
          mode: 'flight', id: `flight${i}`, name: al, number: `${code} ${100 + Math.floor(r() * 899)}`,
          fromLbl: isReturn ? `${dest.air[1]} (${dest.air[0]})` : origin.air ? `${origin.airCity || origin.name} (${origin.air})` : `${origin.name} (nearest airport)`,
          toLbl: isReturn ? (origin.air ? `${origin.airCity || origin.name} (${origin.air})` : origin.name) : `${dest.air[1]} (${dest.air[0]})`,
          dep: hhmm(dep), arr: hhmm(dep + hrs), dayOffset: Math.floor((dep + hrs) / 24), hrs, km: Math.round(km), stops: stop ? '1 stop' : 'Non-stop',
          classes: [
            { code: 'EC', name: 'Economy Saver', fare, avail: `${Math.floor(r() * 9) + 1} left at this fare` },
            { code: 'EF', name: 'Economy Flexi', fare: round10(fare * 1.22), avail: 'Free date change' },
          ],
          last: dest.airLast || null,
        });
      }
    }
    // Ship (Andaman)
    if (dest.islands && dest.shipFrom && dest.shipFrom.includes(origin.name)) {
      const hrs = (dest.shipHrs || 60) + r() * 8;
      opts.push({
        mode: 'ship', id: 'ship', name: 'Govt. Passenger Ship', fromLbl: isReturn ? (dest.port || 'Haddo Wharf, Port Blair') : `${origin.name} Port`,
        toLbl: isReturn ? `${origin.name} Port` : (dest.port || 'Haddo Wharf, Port Blair'), dep: '10:00', arr: hhmm(10 + hrs), dayOffset: Math.floor((10 + hrs) / 24), hrs, km: Math.round(km),
        classes: [{ code: 'BK', name: 'Bunk class', fare: 2600, avail: 'Limited' }, { code: 'C2', name: '2nd class cabin', fare: 5400, avail: 'Limited' }],
        last: null,
      });
    }
    return { km: Math.round(km), opts };
  }

  function minClass(o) { return o.classes ? o.classes.reduce((a, c) => (c.fare < a.fare ? c : a)) : { code: 'L', name: 'Local', fare: o.fare }; }
  function lastMileCost(o) { return o.last ? o.last[2] : 0; }

  // pick option+class for tier
  function chooseForTier(opts, tier) {
    const all = [];
    opts.forEach((o) => (o.classes || [{ code: 'L', name: 'Local', fare: o.fare }]).forEach((c, ci) => all.push({ o, c, ci, cost: c.fare + lastMileCost(o) })));
    if (!all.length) return null;
    const by = (filter) => all.filter(filter).sort((a, b) => a.cost - b.cost)[0];
    let ch;
    if (tier === 0) ch = by((x) => ['SL', 'NS', 'BK', 'L', 'EC'].includes(x.c.code) && (x.o.mode !== 'flight' || !all.some((y) => y.o.mode !== 'flight')));
    else if (tier === 1) ch = by((x) => ['3A', 'AS', 'C2', 'L'].includes(x.c.code)) || by((x) => x.o.mode === 'flight' && x.c.code === 'EC');
    else ch = by((x) => x.o.mode === 'flight' && x.c.code === 'EC') || by((x) => ['2A', 'AS', 'C2', 'L'].includes(x.c.code));
    return ch || all.sort((a, b) => a.cost - b.cost)[0];
  }

  // ---------- hotels ----------
  const HOTEL_NAMES = [
    ['{D} Backpackers Hive', 'The Wandering Owl Hostel', 'Nomad Nest {D}', 'Bunk & Brew {D}', 'Moonlit Dorms'],
    ['Hotel Shanti Residency', 'Green Leaf Homestay', 'Hotel Annapurna Inn', '{D} Stay Cosy', 'Hotel Sai Comforts', 'Ghar Jaisa Homestay'],
    ['The Heritage Courtyard', '{D} Grand Retreat', 'Lotus Bay Suites', 'Aranya Boutique Stay', 'Kesar Palace Hotel'],
  ];
  const TIER_META = [
    { type: 'Hostel · Dorm bed', emoji: '🛏️', amen: ['Free Wi-Fi', 'Lockers', 'Common kitchen', 'Social events', 'Hot water'] },
    { type: 'Budget Hotel / Homestay', emoji: '🏠', amen: ['Free Wi-Fi', 'Breakfast incl.', 'Hot water', 'TV', 'Room service', 'Power backup'] },
    { type: 'Boutique Comfort', emoji: '🏨', amen: ['Free Wi-Fi', 'Breakfast incl.', 'AC', 'Pool / Spa', 'Restaurant', 'Airport pickup'] },
  ];
  function hotelsFor(dest, r) {
    const list = [];
    [0, 1, 2].forEach((t) => {
      const names = HOTEL_NAMES[t].slice().sort(() => r() - 0.5).slice(0, 2);
      names.forEach((n, i) => {
        const meta = TIER_META[t];
        list.push({
          id: `h${t}${i}`, tier: t, name: n.replace('{D}', dest.name.split(' ')[0]), type: meta.type, emoji: meta.emoji,
          price: round10(dest.stay[t] * (0.85 + r() * 0.35)), rating: (3.8 + r() * 1.0).toFixed(1), reviews: Math.floor(120 + r() * 2400),
          dist: (0.3 + r() * 3.5).toFixed(1), amen: meta.amen.slice().sort(() => r() - 0.5).slice(0, 4),
          perk: pick(r, ['Free cancellation', 'Pay at hotel', 'Couple friendly', 'Student discount 10%', 'Top rated for cleanliness', 'Great view']),
        });
      });
    });
    return list;
  }

  // ---------- itinerary ----------
  const THEMES = {
    beach: 'Beach Bliss', heritage: 'Royal Heritage Trail', spiritual: 'Soul & Serenity', nature: 'Into the Wild Green',
    adventure: 'Adrenaline Day', food: 'Foodie Trail', shopping: 'Bazaar Hopping', culture: 'Local Culture Deep-dive',
    snow: 'Snow Day', nightlife: 'City Lights', mountains: 'Mountain Magic',
  };
  const TAG_ICON = { beach: '🏝️', heritage: '🏛️', spiritual: '🛕', nature: '🌿', adventure: '🧗', food: '🍛', shopping: '🛍️', culture: '🎭', snow: '❄️', nightlife: '🌃', mountains: '⛰️', meal: '🍽️', travel: '🚆', stay: '🛎️', free: '☕' };
  const FILLERS = [
    ['Free time: wander the local market', 0, 'shopping', 'No plan is the best plan — chat with shopkeepers for hidden gems.'],
    ['Café hopping & people-watching', 0, 'food', 'Order the local speciality, not pasta 😉'],
    ['Leisure walk to a sunset viewpoint', 0, 'nature', 'Ask your homestay host for their favourite spot.'],
    ['Slow morning & rest at your stay', 0, 'free', 'Recharge — a tired traveller overspends!'],
    ['Sunrise stroll & a roadside chai', 0, 'nature', 'Early mornings are the quietest, cheapest and most photogenic.'],
    ['Browse a local handicraft lane', 0, 'shopping', 'Look first, bargain politely, buy last.'],
    ['Evening walk along the main promenade', 0, 'nightlife', 'Street snacks and people-watching cost almost nothing.'],
    ['Visit a neighbourhood temple, church or mosque', 0, 'spiritual', 'Dress modestly and remove your shoes where asked.'],
  ];
  // Extra meal ideas, used only once a destination's own list of dishes has been used up (so no meal repeats)
  const EXTRA_MEALS = [
    ['Regional thali', '₹120–250'], ['Street-food crawl', '₹100–200'], ['Café brunch', '₹200–400'], ['Home-style dhaba meal', '₹100–220'],
    ['Local sweets & snacks round', '₹80–180'], ['Rooftop or lakeside dinner', '₹300–600'], ['Bakery breakfast & filter coffee', '₹80–180'], ['Seafood or veg special at a popular eatery', '₹200–450'],
  ];
  const POP_MOST = 'Most visited', POP_LESS = 'Less visited';

  // All named spots at a destination, de-duplicated by name and tagged by popularity.
  // The data in js/data.js lists each destination's spots from most to least iconic,
  // so the first ~35% are flagged "Most visited" and the rest "Less visited".
  function spotsFor(dest) {
    const seen = new Set();
    const uniq = dest.spots.filter((s) => (seen.has(s[0]) ? false : (seen.add(s[0]), true)));
    const cut = Math.max(1, Math.ceil(uniq.length * 0.35));
    return uniq.map((s, i) => ({ name: s[0], fee: s[1], tag: s[2], tip: s[3], popularity: i < cut ? POP_MOST : POP_LESS, isDayTrip: !!s[4] }));
  }

  // Split a list into `groups` equal-as-possible buckets by round-robin (no duplicates, no drops).
  function splitSpots(list, groups) {
    groups = Math.max(1, groups);
    const out = Array.from({ length: groups }, () => []);
    list.forEach((s, i) => out[i % groups].push(s));
    return out;
  }

  // Deterministic day-by-day spot allocation for a plan input — same seed logic as plan(),
  // so the preview shown to the user before generating matches the final itinerary exactly.
  function spotGroups(dest, input) {
    const origin = findOrigin(input.from) || { name: input.from };
    const seed = `${origin.label || origin.name}|${dest.id}|${input.start}|${input.days}|${input.adults}|${input.kids}|${input.budget}|${input.style}|${(input.interests || []).join(',')}|${input.variant || 0}it`;
    const r = rngFrom(seed);
    const interests = input.interests || [];
    const ordered = spotsFor(dest).map((s) => ({ s, score: (interests.includes(s.tag) ? 2 : 0) + r() * 1.2 })).sort((a, b) => b.score - a.score).map((x) => x.s);
    const groups = splitSpots(ordered, input.days);
    // day trips are longer outings — keep them off the (short) arrival/departure days where a same-day swap exists
    if (groups.length > 2) {
      [0, groups.length - 1].forEach((e) => {
        groups[e].forEach((s, i) => {
          if (!s.isDayTrip) return;
          for (let m = 1; m < groups.length - 1; m++) {
            const j = groups[m].findIndex((x) => !x.isDayTrip);
            if (j !== -1) { groups[e][i] = groups[m][j]; groups[m][j] = s; break; }
          }
        });
      });
    }
    return groups;
  }

  function spotsOverview(input) {
    const dest = findDest(input.to);
    if (!dest) return null;
    return { dest, all: spotsFor(dest), groups: spotGroups(dest, input) };
  }

  function buildItinerary(dest, input, groups, outLeg, retLeg) {
    const N = input.days;
    let fi = 0, foodI = 0;
    const fillerAsSpot = () => { const f = FILLERS[fi++ % FILLERS.length]; return { name: f[0], fee: f[1], tag: f[2], tip: f[3], popularity: null, isFiller: true }; };
    const pool = dest.foods.concat(EXTRA_MEALS);
    const nextFood = () => { const f = pool[foodI % pool.length]; foodI++; return foodI > pool.length ? [`${f[0]} (try a different place)`, f[1]] : f; };
    const usedTitles = new Set();
    // one-of-a-kind day names: try each spot's theme, then a spot-based name, then number it
    const uniqueTitle = (today, fallback) => {
      const cands = today.map((x) => THEMES[x.tag]).filter(Boolean);
      for (const c of cands) if (!usedTitles.has(c)) { usedTitles.add(c); return c; }
      if (today[0]) { const t = `Around ${today[0].name}`; if (!usedTitles.has(t)) { usedTitles.add(t); return t; } }
      let t = fallback, k = 2; while (usedTitles.has(t)) t = `${fallback} ${k++}`;
      usedTitles.add(t); return t;
    };
    const payPax = input.adults + input.kids * 0.5;
    const start = new Date(input.start + 'T00:00:00');
    const days = [];

    const spotSlot = (time, s) => ({ time, icon: TAG_ICON[s.tag] || '📍', title: s.name, desc: s.tip, cost: Math.round(s.fee * payPax), tag: s.tag, popularity: s.popularity, place: s.isFiller ? '' : s.name });
    const mealSlot = (time, label) => { const f = nextFood(); return { time, icon: TAG_ICON.meal, title: `${label}: ${f[0]}`, desc: `Roughly ${f[1]} per plate (estimate).`, cost: 0, tag: 'meal' }; };
    // evenly spaced clock times for k spots between startH and endH
    const timesFor = (k, startH, endH) => {
      if (k <= 0) return [];
      if (k === 1) return [(startH + endH) / 2];
      const step = (endH - startH) / (k - 1);
      return Array.from({ length: k }, (_, i) => startH + step * i);
    };

    for (let d = 0; d < N; d++) {
      const date = new Date(start); date.setDate(start.getDate() + d);
      const slots = [];
      let title;
      const today = groups[d] || [];
      if (d === 0) {
        title = uniqueTitle(today, 'Arrival & First Impressions');
        let reach = 10;
        if (outLeg && outLeg.o.mode !== 'local') {
          const overnight = outLeg.o.dayOffset > 0;
          const [ah, am] = outLeg.o.arr.split(':').map(Number);
          reach = (ah + am / 60 + (outLeg.o.last ? outLeg.o.last[1] : 0)) % 24;
          if (reach < 6) reach = 6;
          slots.push({ time: hhmm(reach), icon: TAG_ICON.travel, title: `Reach ${dest.name}`, desc: `Arrive by ${outLeg.o.name}${overnight ? ' (an overnight journey, so you board the evening before)' : ''}. ${outLeg.o.last ? `Then ${outLeg.o.last[0]} (about ${outLeg.o.last[1]}h, roughly ${inr(outLeg.o.last[2])}, estimate).` : ''}`, cost: 0, tag: 'travel' });
        }
        const checkinT = Math.min(reach + 0.5, 23.9);
        slots.push({ time: hhmm(checkinT), icon: TAG_ICON.stay, title: 'Check-in & freshen up', desc: 'Drop bags, grab a chai, ask the host for local tips.', cost: 0, tag: 'stay' });
        const exploreStart = Math.min(Math.max(checkinT + 0.5, reach < 13 ? 14 : reach + 1), 19);
        if (today.length) {
          const times = timesFor(today.length, exploreStart, 19.5);
          today.forEach((s, i) => slots.push(spotSlot(hhmm(times[i]), s)));
        } else if (reach < 18) {
          slots.push(spotSlot(hhmm(Math.max(reach + 2, 18)), fillerAsSpot()));
        }
        if (reach < 13) slots.push(mealSlot(hhmm(Math.max(reach + 2, 13.5)), 'Lunch'));
        if (reach < 21.5) slots.push(mealSlot(hhmm(Math.max(20.5, reach + 1.5)), 'Dinner'));
      } else if (d === N - 1) {
        title = 'Last Bites & Goodbyes'; usedTitles.add(title);
        if (today.length) {
          const times = timesFor(today.length, 7.5, 10.5);
          today.forEach((s, i) => slots.push(spotSlot(hhmm(times[i]), s)));
        } else {
          slots.push(spotSlot('07:30', fillerAsSpot()));
        }
        slots.push({ time: '11:00', icon: TAG_ICON.shopping, title: 'Check-out & souvenir shopping', desc: `Pick up ${dest.foods[0][0]} or local crafts to take home.`, cost: 0, tag: 'shopping' });
        slots.push(mealSlot('13:00', 'Farewell lunch'));
        if (retLeg && retLeg.o.mode !== 'local') {
          slots.push({ time: retLeg.o.dep, icon: TAG_ICON.travel, title: `Depart: ${retLeg.o.name}`, desc: `${retLeg.o.fromLbl} → ${retLeg.o.toLbl} · ${durStr(retLeg.o.hrs)}${retLeg.o.last ? ` (reach the station/airport early — ${retLeg.o.last[0]} ~${retLeg.o.last[1]}h)` : ''}`, cost: 0, tag: 'travel' });
        }
      } else {
        title = uniqueTitle(today, 'Explore Like a Local');
        const half = Math.ceil(today.length / 2);
        const morning = today.slice(0, half), evening = today.slice(half);
        if (!morning.length && !evening.length) morning.push(fillerAsSpot());
        const tM = timesFor(morning.length, 8, 12.5), tE = timesFor(evening.length, 14.5, 18.5);
        morning.forEach((s, i) => slots.push(spotSlot(hhmm(tM[i]), s)));
        slots.push(mealSlot('13:30', 'Lunch'));
        evening.forEach((s, i) => slots.push(spotSlot(hhmm(tE[i]), s)));
        slots.push(mealSlot('20:00', 'Dinner'));
      }
      slots.sort((x, y) => x.time.localeCompare(y.time));
      const sights = slots.reduce((t, s) => t + s.cost, 0);
      days.push({ n: d + 1, date: date.toISOString().slice(0, 10), title, slots, sights });
    }
    return days;
  }

  // ---------- season, packing, tips ----------
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function seasonInfo(dest, month) {
    const ok = dest.best.includes(month);
    const bestStr = dest.best.slice().sort((a, b) => a - b).map((m) => MONTHS[m - 1]).join(', ');
    let note = ok ? `Great choice! ${MONTHS[month - 1]} is one of the best months to visit ${dest.name}.` : `Heads-up: ${MONTHS[month - 1]} isn’t peak season for ${dest.name}. Best months: ${bestStr}.`;
    if (!ok && [6, 7, 8, 9].includes(month) && dest.tags.includes('beach')) note += ' Expect heavy monsoon rain & rough seas — but also 40–50% cheaper hotels!';
    if (!ok && [4, 5, 6].includes(month) && ['Rajasthan', 'Uttar Pradesh', 'Delhi'].includes(dest.state)) note += ' It will be very hot (40°C+) — plan sightseeing early morning & evening.';
    if (!ok && [12, 1, 2].includes(month) && dest.id === 'leh') note += ' Many roads & passes are closed in winter.';
    const alts = ok ? [] : DESTINATIONS.filter((x) => x.id !== dest.id && x.best.includes(month) && x.tags.some((t) => dest.tags.includes(t))).slice(0, 3);
    return { ok, note, bestStr, alts };
  }

  function packingList(dest, month) {
    const L = ['Govt. photo ID (Aadhaar / DL) — needed for trains & hotels', 'Phone charger & power bank', 'Reusable water bottle', 'Basic meds: ORS, paracetamol, band-aids', 'Sanitiser & wet wipes', 'UPI app + ₹500–1,000 cash backup'];
    const cold = [11, 12, 1, 2].includes(month) || dest.tags.includes('snow') || dest.id === 'leh';
    if (cold && (dest.tags.includes('mountains') || dest.tags.includes('snow'))) L.push('Thermals, down jacket, gloves & woollen cap', 'Lip balm & moisturiser (dry cold air)');
    else if ([11, 12, 1].includes(month)) L.push('Light jacket / hoodie for evenings');
    if ([6, 7, 8, 9].includes(month)) L.push('Raincoat / umbrella', 'Quick-dry clothes & waterproof phone pouch', 'Anti-fungal powder');
    if ([3, 4, 5].includes(month) || dest.tags.includes('beach')) L.push('Sunscreen SPF 50, cap & sunglasses', 'Light cotton clothes');
    if (dest.tags.includes('beach')) L.push('Swimwear & flip-flops');
    if (dest.tags.includes('spiritual')) L.push('Modest clothes covering shoulders & knees + a scarf');
    if (dest.tags.includes('adventure') || dest.tags.includes('mountains')) L.push('Good grip trekking shoes', 'Small day-backpack');
    if (dest.id === 'leh') L.push('Consult a doctor about altitude sickness meds', 'Postpaid SIM (prepaid from other states may not work)');
    if (dest.islands) L.push('Reef-safe sunscreen & snorkel-friendly swimwear');
    return [...new Set(L)];
  }

  function moneyTips(dest, input, over) {
    const tips = [dest.localTip,
      'Book trains on IRCTC as early as possible (up to 60 days ahead). Tatkal opens 1 day before — 10 AM for AC, 11 AM for non-AC.',
      'Travel overnight by train/bus — you save one hotel night every time.',
      'Students: carry your college ID — many ASI monuments & museums give big discounts.',
      'Eat where locals queue. A thali is almost always the best-value meal.',
      'Pay via UPI everywhere to avoid ATM fees; keep small cash for autos & stalls.',
      'Weekday hotel rates are 20–30% lower than weekends — shift by a day if you can.'];
    if (input.adults + input.kids >= 3) tips.push('Group of 3+? Hire one cab for the day instead of separate autos — it’s cheaper per head.');
    if (over) tips.unshift('💡 Over budget? Try fewer days, Sleeper class, a hostel dorm, or the “Surprise Me” wheel for cheaper destinations nearby.');
    return tips;
  }

  // ---------- main plan ----------
  function plan(input) {
    const origin = findOrigin(input.from);
    const dest = findDest(input.to);
    if (!origin) throw new Error('Please choose a departure city from the list.');
    if (!dest) throw new Error('We couldn’t find that destination in India. Try one from the list!');
    const seed = `${origin.label || origin.name}|${dest.id}|${input.start}|${input.days}|${input.adults}|${input.kids}|${input.budget}|${input.style}|${(input.interests || []).join(',')}|${input.variant || 0}`;
    const r = rngFrom(seed);
    const month = new Date(input.start + 'T00:00:00').getMonth() + 1;
    const out = legOptions(origin, dest, r, false);
    const ret = legOptions(dest, origin, r, true);
    const hotels = hotelsFor(dest, r);
    const N = input.days, nights = Math.max(1, N - 1);
    const pax = input.adults + input.kids;
    const kidT = input.kids * 0.5;

    // Build itinerary using cheapest outbound as placeholder for times
    const tierCost = (t) => {
      const oc = chooseForTier(out.opts, t), rc = chooseForTier(ret.opts, t);
      const transport = oc ? (oc.c.fare * (input.adults + kidT) + lastMileCost(oc.o) * pax) + (rc.c.fare * (input.adults + kidT) + lastMileCost(rc.o) * pax) : 0;
      const hotel = hotels.filter((h) => h.tier === t).sort((a, b) => a.price - b.price)[0];
      const rooms = t === 0 ? pax : Math.max(1, Math.ceil(input.adults / 2)) + (input.kids > input.adults ? 1 : 0);
      const stay = hotel.price * rooms * nights;
      const food = dest.food[t] * (input.adults + input.kids * 0.6) * N;
      const local = dest.local[t] * (input.adults + input.kids * 0.5) * N;
      return { t, oc, rc, hotel, rooms, transport, stay, food, local };
    };
    const maxTier = input.style === 'backpacker' ? 0 : input.style === 'comfort' ? 2 : 1;
    const minTier = input.style === 'comfort' ? 1 : 0;
    const tiers = [0, 1, 2].map(tierCost);

    // same day-by-day spot allocation the user previewed before generating — no repeats, divided evenly
    const groups = spotGroups(dest, input);
    // build itinerary with tier0 legs first to compute sightseeing
    const days0 = buildItinerary(dest, input, groups, tiers[0].oc, tiers[0].rc);
    const sights = days0.reduce((t, d) => t + d.sights, 0);
    const totalOf = (tc) => { const sub = tc.transport + tc.stay + tc.food + tc.local + sights; return { sub, buffer: Math.round(sub * 0.07), total: Math.round(sub * 1.07) }; };

    let chosen = null;
    for (let t = maxTier; t >= minTier; t--) { if (totalOf(tiers[t]).total <= input.budget) { chosen = tiers[t]; break; } }
    // If even the cheapest allowed doesn't fit, take the cheapest tier overall
    const fits = !!chosen;
    if (!chosen) chosen = tiers[0];
    const days = buildItinerary(dest, input, groups, chosen.oc, chosen.rc);
    const tot = totalOf(chosen);
    // "typical" = what a standard package tour would charge (comfort-ish tier + agent margin)
    const typical = Math.round(Math.max(totalOf(tiers[1]).total, tot.total) * 1.35);
    const season = seasonInfo(dest, month);
    const phrases = PHRASES[dest.state] && PHRASES[dest.state].length ? PHRASES[dest.state] : PHRASES.default;
    const fest = FESTIVALS.filter((f) => f.m === month);

    return {
      id: 'P' + hashStr(seed).toString(36).toUpperCase(),
      createdAt: Date.now(), input: { ...input }, origin, dest, km: out.km, month, season,
      transport: { out: out.opts, ret: ret.opts, outSel: chosen.oc ? { id: chosen.oc.o.id, ci: chosen.oc.ci } : null, retSel: chosen.rc ? { id: chosen.rc.o.id, ci: chosen.rc.ci } : null },
      hotels, hotelSel: chosen.hotel.id, rooms: chosen.rooms, nights, tier: chosen.t,
      days, aiWritten: false,
      budget: {
        transport: Math.round(chosen.transport), stay: Math.round(chosen.stay), food: Math.round(chosen.food), local: Math.round(chosen.local),
        sights, buffer: tot.buffer, total: tot.total, user: input.budget, fits, perPerson: Math.round(tot.total / pax), typical, saved: Math.max(0, typical - tot.total),
      },
      packing: packingList(dest, month), tips: moneyTips(dest, input, !fits), phrases, emergency: EMERGENCY, festivals: fest,
    };
  }

  // recompute budget after user changes transport / hotel selection
  function recalc(p) {
    const inp = p.input, pax = inp.adults + inp.kids, kidT = inp.kids * 0.5;
    const legCost = (opts, sel) => { if (!sel) return 0; const o = opts.find((x) => x.id === sel.id); if (!o) return 0; const c = o.classes ? o.classes[sel.ci] : { fare: o.fare }; return c.fare * (inp.adults + kidT) + lastMileCost(o) * pax; };
    const h = p.hotels.find((x) => x.id === p.hotelSel);
    const rooms = h.tier === 0 ? pax : Math.max(1, Math.ceil(inp.adults / 2)) + (inp.kids > inp.adults ? 1 : 0);
    const b = p.budget;
    b.transport = Math.round(legCost(p.transport.out, p.transport.outSel) + legCost(p.transport.ret, p.transport.retSel));
    b.stay = Math.round(h.price * rooms * p.nights);
    p.rooms = rooms;
    const sub = b.transport + b.stay + b.food + b.local + b.sights;
    b.buffer = Math.round(sub * 0.07); b.total = Math.round(sub * 1.07);
    b.fits = b.total <= b.user; b.perPerson = Math.round(b.total / pax); b.saved = Math.max(0, b.typical - b.total);
    return p;
  }

  // Rough "from ₹" per person estimate for a destination card
  function estimateFrom(originName, dest, days = 4) {
    const origin = findOrigin(originName) || ORIGINS[0];
    const km = haversine(origin, dest) * 1.25;
    const travel = dest.islands ? 2 * (1800 + km * 2.7 + 1500) : km < 45 ? 300 : 2 * Math.max(180, km * 0.48 + 40) + 2 * (dest.railLast ? dest.railLast[2] : 0);
    return round10(travel + dest.stay[0] * (days - 1) + (dest.food[0] + dest.local[0]) * days + 300);
  }

  // Fisher-Yates — a real shuffle, not a sort-by-random comparator (which is biased and unstable)
  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  // A fresh random spin of in-budget destinations every time it's called —
  // in-season ones are favoured but the set and order always change.
  function surprisePicks(input, count = 8) {
    const month = new Date(input.start + 'T00:00:00').getMonth() + 1;
    const pax = input.adults + input.kids;
    const eligible = DESTINATIONS.filter((d) => d.name !== input.from)
      .map((d) => ({ d, est: estimateFrom(input.from, d, input.days) * pax, inSeason: d.best.includes(month) }))
      .filter((x) => x.est <= input.budget * 1.05);
    const inSeason = shuffle(eligible.filter((x) => x.inSeason));
    const rest = shuffle(eligible.filter((x) => !x.inSeason));
    return inSeason.concat(rest).slice(0, count);
  }

  return { plan, recalc, estimateFrom, surprisePicks, shuffle, findOrigin, findDest, haversine, inr, durStr, minClass, rngFrom, MONTHS, TAG_ICON, spotsFor, spotGroups, spotsOverview };
})();
