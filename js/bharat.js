/* =========================================================
   YatraIQ — Bharat directory (every Census 2011 town)
   Decodes js/towns.js and turns ANY town into a plannable
   origin or destination for the engine.
   ========================================================= */
window.Bharat = (function () {
  const T = window.TOWNS_DATA;
  const { ORIGINS, DESTINATIONS } = window.DATA;
  const R = 6371, rad = (d) => (d * Math.PI) / 180;
  const dist = (a, b) => {
    const x = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(x));
  };
  const norm = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const round10 = (n) => Math.round(n / 10) * 10;
  // spelling skeleton so Dharamsala = Dharamshala, Darjeeling = Darjiling, Varanasi ≈ Vaaranasi …
  const skel = (s) => norm(s).replace(/ /g, '').replace(/([a-z])h/g, '$1').replace(/ee|ii/g, 'i').replace(/oo|uu/g, 'u').replace(/aa/g, 'a').replace(/w/g, 'v').replace(/z/g, 'j').replace(/y/g, 'i').replace(/(.)\1+/g, '$1').replace(/a$/, '');

  // ---------- decode ----------
  const towns = T.rows.split(';').map((row) => {
    const [name, si, di, lat, lng, type, pop, exact, ci, code] = row.split('|');
    return { code: +code, name, si: +si, state: T.states[+si], district: T.districts[+di].replace(/\s+District$/i, ''), lat: +lat, lng: +lng, type, pop: +pop, exact: exact === '1', civic: T.civics[+ci], n: norm(name) };
  });
  const seen = {};
  towns.forEach((t) => { const k = t.n + '|' + t.si; seen[k] = (seen[k] || 0) + 1; });
  towns.forEach((t) => { t.sk = skel(t.name); });
  towns.forEach((t) => { t.label = seen[t.n + '|' + t.si] > 1 ? `${t.name} (${t.district}), ${t.state}` : `${t.name}, ${t.state}`; t.nl = norm(t.label); });
  const byCode = new Map(towns.map((t) => [t.code, t]));
  const byLabel = new Map(towns.map((t) => [t.nl, t]));
  const byState = T.states.map(() => []);
  towns.forEach((t) => byState[t.si].push(t));

  // ---------- old / new / popular names ----------
  const GROUPS = [['mumbai', 'bombay'], ['kolkata', 'calcutta'], ['chennai', 'madras'], ['bengaluru', 'bangalore'], ['gurugram', 'gurgaon'],
    ['thiruvananthapuram', 'trivandrum'], ['kochi', 'cochin'], ['vadodara', 'baroda'], ['prayagraj', 'allahabad'], ['mangaluru', 'mangalore'],
    ['belagavi', 'belgaum'], ['kalaburagi', 'gulbarga'], ['kozhikode', 'calicut'], ['tiruchirappalli', 'trichy', 'tiruchi'], ['puducherry', 'pondicherry', 'pondy'],
    ['mysuru', 'mysore'], ['shimla', 'simla'], ['pune', 'poona'], ['varanasi', 'banaras', 'benares', 'kashi'], ['visakhapatnam', 'vizag', 'vishakhapatnam'],
    ['ooty', 'udhagamandalam'], ['jhumri tilaiya', 'jhumri telaiya'], ['dharamshala', 'dharamsala', 'dharmshala', 'dharmsala'], ['nashik', 'nasik'],
    ['hubballi', 'hubli', 'hubli dharwad'], ['panaji', 'panjim'], ['ahmedabad', 'ahmadabad', 'amdavad'], ['thoothukudi', 'tuticorin'], ['shivamogga', 'shimoga'],
    ['ballari', 'bellary'], ['tumakuru', 'tumkur'], ['vijayapura', 'bijapur'], ['guwahati', 'gauhati'], ['rourkela', 'raurkela'], ['berhampur', 'brahmapur', 'berhampur odisha'],
    ['ayodhya', 'faizabad'], ['bhubaneswar', 'bhubaneshwar'], ['new delhi', 'delhi'], ['vijayawada', 'bezawada'], ['kanyakumari', 'cape comorin'], ['puri', 'jagannath puri'], ['panaji', 'goa'], ['leh ladakh', 'leh'], ['port blair', 'andaman'], ['kavaratti', 'lakshadweep']];
  const ALT = new Map();
  GROUPS.forEach((g) => g.forEach((n) => ALT.set(n, g)));
  const variants = (q) => { const n = norm(q); return [n, ...(ALT.get(n) || []).filter((x) => x !== n)]; };

  // ---------- search ----------
  function search(q, limit = 8, filter) {
    q = norm(q);
    if (!q) return [];
    const sq = q.length > 3 ? skel(q) : null;
    const a = [], b = [], c = [];
    const alts = (ALT.get(q) || []).filter((x) => x !== q);
    if (alts.length) towns.forEach((t) => { if (alts.includes(t.n) && (!filter || filter(t))) a.push(t); });
    for (const t of towns) {
      if (filter && !filter(t)) continue;
      if (a.includes(t)) continue;
      if (t.n.startsWith(q)) a.push(t);
      else if (t.n.includes(' ' + q) || t.nl.startsWith(q)) b.push(t);
      else if ((sq && t.sk.startsWith(sq)) || (q.length > 2 && (t.n.includes(q) || norm(t.district).startsWith(q) || norm(t.state).startsWith(q)))) c.push(t);
      if (a.length >= limit) break;
    }
    return a.concat(b, c).slice(0, limit);
  }
  function find(q) {
    if (q == null) return null;
    const s = String(q).trim();
    const m = /^town:(\d+)$/.exec(s);
    if (m) return byCode.get(+m[1]) || null;
    const n = norm(s);
    if (byLabel.has(n)) return byLabel.get(n);
    for (const v of variants(n)) { const t = towns.find((x) => x.n === v); if (t) return t; } // largest town with that name (list is sorted by population)
    if (n.length < 5) return null;
    const sk = skel(s);
    return towns.find((t) => t.sk === sk) || null;
  }

  // ---------- geography helpers ----------
  const NO_RAIL = new Set(['Himachal Pradesh', 'Sikkim', 'Meghalaya', 'Manipur', 'Mizoram', 'Lakshadweep', 'Andaman and Nicobar', 'Ladakh', 'Arunachal Pradesh', 'Nagaland']);
  const HILLS = new Set(['Himachal Pradesh', 'Uttarakhand', 'Jammu and Kashmir', 'Sikkim', 'Arunachal Pradesh', 'Meghalaya', 'Nagaland', 'Manipur', 'Mizoram']);
  // Hill districts served only by toy trains or roads: use the nearest mainline railhead
  const HILL_DIST = new Set(['Darjiling', 'Darjeeling', 'The Nilgiris', 'Idukki', 'Kodagu']);
  const isHill = (t) => HILLS.has(t.state) || t.state === 'Ladakh' || (HILL_DIST.has(t.district) && t.name !== 'Siliguri');
  const EXTRA_RAIL = [['Una', 31.47, 76.27], ['Mettupalayam', 11.30, 76.94], ['Aluva', 10.11, 76.35], ['Mysuru', 12.30, 76.64], ['Dimapur', 25.91, 93.73], ['Naharlagun', 27.10, 93.69], ['New Jalpaiguri', 26.68, 88.44], ['Jammu Tawi', 32.71, 74.88], ['Pathankot', 32.27, 75.65], ['Kalka', 30.84, 76.94], ['Kathgodam', 29.27, 79.54], ['Haridwar', 29.95, 78.16], ['Jiribam', 24.80, 93.11], ['Bairabi', 24.19, 92.53], ['Mendipathar', 25.92, 90.64], ['Rishikesh', 30.09, 78.27], ['Chennai', 13.08, 80.27], ['Kochi', 9.93, 76.27]];
  const railHubs = towns.filter((t) => t.pop >= 100000 && !NO_RAIL.has(t.state) && !(HILL_DIST.has(t.district) && t.name !== 'Siliguri')).concat(ORIGINS.map((o) => ({ name: o.name, lat: o.lat, lng: o.lng, state: o.state })), EXTRA_RAIL.map(([name, lat, lng]) => ({ name, lat, lng })));
  const airports = [];
  ORIGINS.forEach((o) => o.air && airports.push({ code: o.air, city: o.name, lat: o.lat, lng: o.lng }));
  DESTINATIONS.forEach((d) => d.air && !airports.some((a) => a.code === d.air[0]) && airports.push({ code: d.air[0], city: d.air[1], lat: d.lat, lng: d.lng }));
  const nearest = (p, list, skip) => list.reduce((best, x) => { if (skip && skip(x)) return best; const d = dist(p, x); return !best || d < best.d ? { x, d } : best; }, null);

  function railheadFor(t) {
    const hill = isHill(t), noRail = NO_RAIL.has(t.state) || (HILL_DIST.has(t.district) && t.name !== 'Siliguri');
    if (!noRail && (t.pop >= (hill ? 100000 : 20000) || t.state === 'Delhi')) return { name: t.name, d: 0 };
    const h = nearest(t, railHubs, (x) => x.name === t.name);
    if (!noRail && !hill && h.d > 140) return { name: t.name, d: 0 };
    return { name: h.x.name, d: h.d };
  }
  const roadHrs = (km, hills) => Math.max(0.5, Math.round((km * 1.3) / (hills ? 28 : 40) * 2) / 2);
  const roadFare = (km) => round10(Math.max(60, km * 1.3 * 1.6));

  // ---------- regional flavour ----------
  const FOOD = {
    'Andaman and Nicobar': [['Fish curry & rice', '₹150–250'], ['Grilled lobster (shared)', '₹600–900'], ['Coconut prawn curry', '₹250–350'], ['Tender coconut', '₹40–60']],
    'Andhra Pradesh': [['Andhra meals (unlimited)', '₹120–200'], ['Pesarattu with upma', '₹50–80'], ['Gongura pickle rice', '₹80–120'], ['Punugulu', '₹30–50']],
    'Arunachal Pradesh': [['Thukpa', '₹80–120'], ['Momos', '₹60–100'], ['Apong (rice beer) tasting', '₹50–100'], ['Pika pila & rice', '₹100–150']],
    'Assam': [['Assamese thali', '₹150–250'], ['Masor tenga (sour fish curry)', '₹150–220'], ['Pitha', '₹30–60'], ['Assam tea', '₹15–30']],
    'Bihar': [['Litti chokha', '₹40–70'], ['Sattu paratha', '₹40–60'], ['Khaja', '₹30–60'], ['Thekua', '₹30–50']],
    'Chandigarh': [['Chole bhature', '₹80–140'], ['Amritsari kulcha', '₹70–120'], ['Lassi', '₹50–80'], ['Rajma chawal', '₹80–120']],
    'Chhattisgarh': [['Chila & chutney', '₹30–60'], ['Fara', '₹30–50'], ['Muthia', '₹30–50'], ['Bafauri', '₹40–60']],
    'Dadra and Nagar Haveli and Daman and Diu': [['Coastal fish thali', '₹180–280'], ['Gujarati thali', '₹150–220'], ['Prawn fry', '₹200–300'], ['Ubadiyu', '₹100–150']],
    'Delhi': [['Chole bhature', '₹80–140'], ['Parathe Wali Gali paratha', '₹70–120'], ['Chaat platter', '₹50–100'], ['Butter chicken', '₹250–380']],
    'Goa': [['Goan fish curry rice', '₹150–250'], ['Ros omelette', '₹60–90'], ['Bebinca', '₹60–100'], ['Chicken xacuti', '₹200–300']],
    'Gujarat': [['Gujarati thali', '₹150–250'], ['Dhokla & khandvi', '₹40–80'], ['Fafda jalebi', '₹50–80'], ['Dabeli', '₹25–40']],
    'Haryana': [['Bajra roti & saag', '₹80–120'], ['Kachri ki sabzi', '₹70–100'], ['Lassi', '₹40–70'], ['Mixed veg paratha', '₹50–80']],
    'Himachal Pradesh': [['Siddu', '₹60–100'], ['Chana madra', '₹100–150'], ['Trout fish', '₹300–450'], ['Himachali dham', '₹150–250']],
    'Jammu and Kashmir': [['Rajma chawal', '₹100–150'], ['Kashmiri wazwan (shared)', '₹500–900'], ['Kahwa', '₹40–80'], ['Noon chai & girda', '₹40–70']],
    'Jharkhand': [['Dhuska', '₹30–50'], ['Rugra curry', '₹100–160'], ['Pitha', '₹30–50'], ['Litti chokha', '₹40–70']],
    'Karnataka': [['Masala dosa', '₹50–90'], ['Bisi bele bath', '₹60–100'], ['Ragi mudde meal', '₹80–120'], ['Mysore pak', '₹40–80']],
    'Kerala': [['Kerala sadya', '₹150–250'], ['Appam & stew', '₹80–140'], ['Karimeen fry', '₹250–400'], ['Pazham pori', '₹20–40']],
    'Ladakh': [['Thukpa', '₹100–150'], ['Skyu', '₹120–180'], ['Butter tea', '₹30–50'], ['Momos', '₹80–120']],
    'Lakshadweep': [['Tuna curry & rice', '₹150–250'], ['Mas podichathu', '₹120–180'], ['Octopus fry', '₹250–350'], ['Coconut halwa', '₹50–80']],
    'Madhya Pradesh': [['Poha jalebi', '₹30–60'], ['Dal bafla', '₹80–140'], ['Bhutte ka kees', '₹50–80'], ['Mawa bati', '₹30–50']],
    'Maharashtra': [['Vada pav', '₹15–30'], ['Misal pav', '₹60–100'], ['Puran poli', '₹40–70'], ['Pithla bhakri', '₹70–110']],
    'Manipur': [['Eromba & rice', '₹100–150'], ['Singju', '₹50–80'], ['Chak-hao kheer', '₹60–90'], ['Kangshoi', '₹80–120']],
    'Meghalaya': [['Jadoh', '₹80–130'], ['Dohneiiong', '₹120–180'], ['Tungrymbai', '₹80–120'], ['Pumaloi', '₹40–60']],
    'Mizoram': [['Bai', '₹80–120'], ['Vawksa rep', '₹150–220'], ['Koat pitha', '₹30–50'], ['Sawhchiar', '₹80–120']],
    'Nagaland': [['Smoked pork with bamboo shoot', '₹200–300'], ['Axone curry', '₹150–220'], ['Galho', '₹80–120'], ['Momos', '₹60–100']],
    'Odisha': [['Dalma & rice', '₹80–130'], ['Pakhala bhata', '₹60–100'], ['Chhena poda', '₹40–70'], ['Dahi bara aloo dum', '₹30–50']],
    'Puducherry': [['Creole fish curry', '₹200–300'], ['Croissant & filter coffee', '₹80–140'], ['South Indian meals', '₹100–160'], ['Crêpes', '₹120–200']],
    'Punjab': [['Sarson da saag & makki di roti', '₹120–180'], ['Amritsari kulcha', '₹70–120'], ['Lassi', '₹40–80'], ['Dal makhani', '₹120–200']],
    'Rajasthan': [['Dal baati churma', '₹120–200'], ['Pyaaz kachori', '₹20–40'], ['Ker sangri', '₹100–150'], ['Ghewar', '₹50–100']],
    'Sikkim': [['Momos', '₹60–100'], ['Thukpa', '₹80–120'], ['Phagshapa', '₹150–220'], ['Sel roti', '₹20–40']],
    'Tamil Nadu': [['Idli, dosa & filter coffee', '₹50–90'], ['Chettinad meals', '₹150–250'], ['Pongal', '₹40–70'], ['Kothu parotta', '₹80–120']],
    'Telangana': [['Hyderabadi biryani', '₹150–280'], ['Irani chai & Osmania biscuit', '₹20–40'], ['Pesarattu', '₹40–70'], ['Double ka meetha', '₹60–100']],
    'Tripura': [['Mui borok', '₹100–150'], ['Chakhwi', '₹80–120'], ['Berma bangwi', '₹80–120'], ['Gudok', '₹80–120']],
    'Uttar Pradesh': [['Kachori sabzi', '₹30–60'], ['Tokri chaat', '₹50–80'], ['Kebab & paratha', '₹100–180'], ['Petha / peda', '₹40–80']],
    'Uttarakhand': [['Kafuli & rice', '₹80–130'], ['Aloo ke gutke', '₹50–80'], ['Bal mithai', '₹40–70'], ['Mandua roti', '₹40–60']],
    'West Bengal': [['Machher jhol & bhaat', '₹100–180'], ['Kathi roll', '₹50–90'], ['Rosogolla & mishti doi', '₹30–60'], ['Telebhaja & muri', '₹20–40']],
  };
  const DEFAULT_FOOD = [['Local thali', '₹100–180'], ['Street-side chaat', '₹30–60'], ['Masala chai', '₹10–20'], ['Regional sweets', '₹30–60']];

  // ---------- town → origin ----------
  function originFor(t) {
    const rh = railheadFor(t);
    const ap = nearest(t, airports);
    return {
      name: t.name, label: t.label, state: t.state, lat: t.lat, lng: t.lng, town: true, code: t.code,
      rail: rh.name, railName: rh.name,
      air: ap && ap.d <= 200 ? ap.x.code : null, airCity: ap ? ap.x.city : null,
    };
  }

  // ---------- town → destination ----------
  function destFor(t) {
    const hills = isHill(t);
    const rh = railheadFor(t);
    const ap = nearest(t, airports);
    const big = t.pop >= 100000, mid = t.pop >= 30000;
    const foods = FOOD[t.state] || DEFAULT_FOOD;
    const islands = t.state === 'Andaman and Nicobar' || t.state === 'Lakshadweep';
    const near = DESTINATIONS.map((d) => ({ d, km: dist(t, d) })).filter((x) => x.km > 8 && x.km < 70).sort((a, b) => a.km - b.km).slice(0, 3);
    const spots = [
      [`${t.name} old town & main bazaar walk`, 0, 'shopping', 'Go in the morning when stalls are fresh. Bargain politely and pay by UPI.'],
      [`Most-loved temple / dargah / church of ${t.name}`, 0, 'spiritual', 'Ask your host which shrine locals love most. Dress modestly and carry a scarf.'],
      [`${t.district} district heritage & museum stop`, 30, 'heritage', 'District museums and ASI sites cost ₹10–50 and are rarely crowded.'],
      [`Street-food trail: ${foods[0][0]}`, 0, 'food', `Follow the longest local queue. ${foods[0][0]} costs about ${foods[0][1]}.`],
      [hills ? 'Sunrise at a hill viewpoint' : 'Sunset by the nearest river ghat, lake or park', 0, 'nature', 'Ask an auto driver for "sunset point" and agree the fare before you go.'],
      ['Weekly haat & local handloom shopping', 0, 'culture', 'Each area has its own haat day. Ask at your stay. It is the cheapest place for local crafts.'],
    ];
    near.forEach(({ d, km }) => spots.splice(2, 0, [`Day trip: ${d.spots[0][0]} (${d.name}, ~${Math.round(km * 1.3)} km)`, d.spots[0][1] + roadFare(km) * 2, d.spots[0][2], `${d.spots[0][3]} Go by shared jeep or a state bus to keep it cheap.`, 'daytrip']));
    const tags = ['culture', 'food', 'heritage', hills ? 'mountains' : 'shopping', ...new Set(near.flatMap((x) => x.d.tags))].filter((v, i, a) => a.indexOf(v) === i).slice(0, 6);
    const dest = {
      id: `town:${t.code}`, town: true, name: t.name, label: t.label, state: t.state, district: t.district, pop: t.pop, type: t.type,
      emoji: big ? '🏙️' : t.type === 'C' ? '🏡' : hills ? '⛰️' : '🏘️', grad: ['#b08a5a', '#7d5f3a'],
      tagline: `${t.type === 'S' ? 'Statutory town' : 'Census town'} · ${t.district} district${t.pop ? ` · pop. ${t.pop.toLocaleString('en-IN')} (2011)` : ''}`,
      tags, lat: t.lat, lng: t.lng,
      best: t.state === 'Ladakh' ? [5, 6, 7, 8, 9] : hills ? [3, 4, 5, 6, 9, 10, 11] : [10, 11, 12, 1, 2, 3],
      stay: big ? [550, 1400, 3600] : mid ? [450, 1100, 2800] : [400, 900, 2200],
      food: big ? [300, 550, 1100] : [250, 450, 900],
      local: big ? [150, 350, 900] : [120, 280, 750],
      localTip: big ? `Use city buses, shared autos or metro in ${t.name}. They cost about a tenth of app cabs.` : `${t.name} is easy to see on foot or by shared auto. Use full-day cabs only for the day trips.`,
      spots, foods,
    };
    if (islands) {
      Object.assign(dest, t.state === 'Lakshadweep'
        ? { islands: true, air: ['AGX', 'Agatti'], airLast: ['Inter-island boat', 2, 600], shipFrom: ['Kochi'], port: 'Kochi / island jetty', shipHrs: 16, permit: true }
        : { islands: true, air: ['IXZ', 'Port Blair (Veer Savarkar)'], airLast: t.name === 'Port Blair' ? ['Auto', 0.3, 200] : ['Govt. ferry / bus', 2, 400], shipFrom: ['Chennai', 'Kolkata', 'Visakhapatnam'] });
      return dest;
    }
    dest.rail = ['', rh.name];
    if (rh.d > 3) dest.railLast = [`Bus / shared taxi from ${rh.name}`, roadHrs(rh.d, hills), roadFare(rh.d)];
    if (ap && ap.d < 260) {
      dest.air = [ap.x.code, ap.x.city];
      if (ap.d > 20) dest.airLast = [`Cab / bus to ${t.name}`, roadHrs(ap.d, hills), roadFare(ap.d) * (ap.d > 80 ? 1 : 2)];
    }
    return dest;
  }

  // ---------- official stats ----------
  const stats = {
    official: T.official,
    directory: towns.length,
    statutory: towns.filter((t) => t.type === 'S').length,
    census: towns.filter((t) => t.type === 'C').length,
    states: T.states.map((s, i) => ({ name: s, i, towns: byState[i].length, S: byState[i].filter((t) => t.type === 'S').length, C: byState[i].filter((t) => t.type === 'C').length, top: byState[i][0] })),
  };

  return { towns, byState, states: T.states, search, find, variants, originFor, destFor, stats, source: T.source, dist };
})();
