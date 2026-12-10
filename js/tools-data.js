/* =========================================================
   YatraIQ — Traveller tools knowledge base (offline)
   Used by js/tools.js: Emergency Intelligence, Etiquette & Culture
   assistant and the Travel Negotiator. No sign-in, no server.
   ========================================================= */
window.TOOLS_DATA = (function () {
  // ---------------- Emergency numbers (all free, all-India) ----------------
  const NUMBERS = [
    ['🚨', 'National emergency (police, fire, ambulance)', '112'],
    ['👮', 'Police', '100'],
    ['🚑', 'Ambulance (emergency)', '108'],
    ['🚒', 'Fire', '101'],
    ['🤰', 'Ambulance (govt / pregnancy)', '102'],
    ['👩', 'Women helpline', '1091'],
    ['🧒', 'Child helpline', '1098'],
    ['🧳', 'Tourist helpline (24×7, many languages)', '1363'],
    ['🚆', 'Railway help & security', '139'],
    ['🛣️', 'Highway accident / breakdown', '1033'],
    ['💳', 'Cyber & UPI fraud', '1930'],
    ['🌊', 'Disaster helpline', '1078'],
  ];

  // ---------------- Region groups ----------------
  const HILLS = ['Himachal Pradesh', 'Uttarakhand', 'Jammu and Kashmir', 'Ladakh', 'Sikkim', 'Arunachal Pradesh', 'Meghalaya', 'Mizoram', 'Nagaland', 'Manipur', 'Tripura'];
  const NE = ['Arunachal Pradesh', 'Assam', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Sikkim', 'Tripura'];
  const EAST_COAST = ['Odisha', 'Andhra Pradesh', 'Tamil Nadu', 'West Bengal', 'Puducherry', 'Andaman and Nicobar'];
  const WEST_COAST = ['Gujarat', 'Maharashtra', 'Goa', 'Karnataka', 'Kerala', 'Dadra and Nagar Haveli and Daman and Diu', 'Lakshadweep'];
  const HEAT = ['Rajasthan', 'Delhi', 'Uttar Pradesh', 'Madhya Pradesh', 'Haryana', 'Punjab', 'Gujarat', 'Maharashtra', 'Telangana', 'Andhra Pradesh', 'Bihar', 'Jharkhand', 'Odisha', 'Chhattisgarh', 'Chandigarh'];
  const FOG = ['Delhi', 'Punjab', 'Haryana', 'Uttar Pradesh', 'Bihar', 'Chandigarh', 'Rajasthan'];
  const SMOG = ['Delhi', 'Haryana', 'Punjab', 'Uttar Pradesh', 'Bihar', 'Chandigarh'];
  const SNOW = ['Ladakh', 'Jammu and Kashmir', 'Himachal Pradesh', 'Uttarakhand', 'Sikkim', 'Arunachal Pradesh'];
  const BEACH = ['Goa', 'Kerala', 'Karnataka', 'Maharashtra', 'Tamil Nadu', 'Odisha', 'Andhra Pradesh', 'Puducherry', 'Gujarat', 'Andaman and Nicobar', 'Lakshadweep', 'West Bengal'];
  const ZONE5 = ['Arunachal Pradesh', 'Assam', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Tripura', 'Sikkim', 'Jammu and Kashmir', 'Ladakh', 'Himachal Pradesh', 'Uttarakhand', 'Andaman and Nicobar'];
  const FLOOD = ['Assam', 'Bihar', 'West Bengal', 'Uttar Pradesh', 'Odisha', 'Kerala'];
  const DRY = ['Gujarat', 'Bihar', 'Nagaland', 'Mizoram', 'Lakshadweep'];

  const inM = (m, ...ms) => ms.includes(m);

  // ---------------- Rule-based advisories ("intelligence") ----------------
  // level: high | medium | info
  function advisories(state, month) {
    const a = [];
    const add = (level, icon, title, text) => a.push({ level, icon, title, text });
    if (!state) return a;
    if (HILLS.includes(state) && inM(month, 6, 7, 8, 9)) add('high', '⛰️', 'Monsoon landslide risk', 'Roads in the hills can close for hours or days after heavy rain. Start drives early, avoid night driving, keep a buffer day and check the state disaster authority or local police updates before you set out.');
    if (state === 'Kerala' && inM(month, 6, 7, 8)) add('high', '🌧️', 'Heavy monsoon rain', 'The Western Ghats get very heavy rain. Hill roads (Munnar, Wayanad) can see landslides; follow district collector alerts and avoid waterfalls and rivers in spate.');
    if (state === 'West Bengal' && inM(month, 6, 7, 8, 9)) add('medium', '⛰️', 'Darjeeling hills in monsoon', 'NH10 to Sikkim and roads around Darjeeling and Kalimpong often see landslides. Check road status at the taxi stand before leaving.');
    if (FLOOD.includes(state) && inM(month, 6, 7, 8, 9)) add('medium', '🌊', 'Flood season', 'River flooding can cut roads and rail links. Keep your phone charged, follow district alerts and do not wade through flowing water.');
    if (state === 'Maharashtra' && inM(month, 6, 7, 8, 9)) add('medium', '🌧️', 'Mumbai & Konkan rain', 'Heavy showers flood low-lying roads and slow local trains. Leave extra time for airports and stations.');
    if (EAST_COAST.includes(state) && inM(month, 10, 11, 12, 5)) add('medium', '🌀', 'Cyclone season (Bay of Bengal)', 'Cyclones can form with a few days’ warning. Watch IMD alerts; if a warning is issued, stay away from beaches and move inland as advised.');
    if (['Gujarat', 'Maharashtra', 'Goa', 'Kerala', 'Karnataka'].includes(state) && inM(month, 5, 6)) add('medium', '🌀', 'Arabian Sea cyclone window', 'Early-monsoon cyclones are possible. Follow IMD and coastal police advice.');
    if (BEACH.includes(state) && inM(month, 6, 7, 8, 9)) add('high', '🏖️', 'Rough sea: no swimming', 'Monsoon seas have strong currents. Most beaches fly red flags and lifeguards may stop swimming. Never enter the sea after drinking.');
    if (HEAT.includes(state) && inM(month, 4, 5, 6)) add('high', '🔥', 'Heatwave season', 'Afternoon temperatures can cross 45°C. Sightsee before 11 AM and after 4 PM, carry ORS, drink water often and cover your head.');
    if (FOG.includes(state) && inM(month, 12, 1)) add('medium', '🌫️', 'Dense fog delays', 'Morning fog delays trains by hours and can cancel flights. Avoid tight connections and night road trips.');
    if (SMOG.includes(state) && inM(month, 10, 11, 12, 1)) add('medium', '😷', 'Poor air quality', 'AQI is often “very poor”. Carry an N95 mask, limit outdoor exercise and check the AQI each morning.');
    if (SNOW.includes(state) && inM(month, 12, 1, 2, 3)) add('high', '❄️', 'Snow & road closures', 'High passes (Zojila, Rohtang, Nathula, Sela) can close without notice. Carry warm layers, chains/4×4 for some roads, and keep flexible dates.');
    if (state === 'Ladakh' || state === 'Sikkim') add(state === 'Ladakh' ? 'high' : 'info', '🫁', 'High altitude', state === 'Ladakh' ? 'Leh is at 3,500 m. Rest fully for 36–48 hours after arriving, drink water, skip alcohol, and go down at once if you get a severe headache, confusion or breathlessness.' : 'North Sikkim (Gurudongmar, Yumthang) is above 4,000 m. Acclimatise in Lachung or Lachen and descend if you feel unwell.');
    if (state === 'Himachal Pradesh') add('info', '🫁', 'Spiti & Lahaul altitude', 'Spiti, Lahaul and passes above 3,500 m can cause altitude sickness. Ascend slowly and stay hydrated.');
    if (['Arunachal Pradesh', 'Nagaland', 'Mizoram', 'Manipur'].includes(state)) add('high', '🪪', 'Inner Line Permit needed', 'Indian visitors need an Inner Line Permit (ILP) to enter. Apply online on the state ILP portal before travel and carry printed copies and photo ID.');
    if (state === 'Lakshadweep') add('high', '🪪', 'Entry permit needed', 'All visitors need a Lakshadweep entry permit, arranged with your tour package or through the Lakshadweep administration.');
    if (state === 'Sikkim') add('medium', '🪪', 'Permits for protected areas', 'Nathula, Tsomgo Lake and North Sikkim need permits, arranged by a registered local tour operator with your ID and photos.');
    if (state === 'Ladakh') add('medium', '🪪', 'Fees & permits', 'Indian visitors pay a Ladakh environment fee; foreigners need a Protected Area Permit for Nubra, Pangong and Tso Moriri. Carry several ID photocopies for checkposts.');
    if (state === 'Andaman and Nicobar') add('info', '🪪', 'Restricted areas', 'Tribal reserves are strictly off-limits and photography of tribes is illegal. Carry ID for inter-island ferries.');
    if (state === 'Jammu and Kashmir') add('medium', '🛡️', 'Check local advisories', 'Follow J&K Police and tourism department advisories, carry ID at all times and use registered taxis and guides.');
    if (state === 'Manipur') add('medium', '🛡️', 'Check current situation', 'Check the latest district advisories before travel; some areas may have curfews or internet restrictions.');
    if (ZONE5.includes(state) || state === 'Gujarat') add('info', '🏚️', 'Earthquake-prone region', 'If you feel shaking: drop, cover and hold on; move to open ground away from buildings and slopes once it stops.');
    if (DRY.includes(state)) add('info', '🚫', 'Alcohol is restricted', `${state} has prohibition laws. Buying, carrying or drinking alcohol can be an offence (some permit or tourist exceptions apply).`);
    if (NE.includes(state) && inM(month, 6, 7, 8, 9)) add('info', '🦟', 'Mosquito-borne illness', 'Use repellent and long sleeves at dusk; dengue and malaria rise in the monsoon.');
    if (!a.length) add('info', '✅', 'No special seasonal warnings', 'Normal travel precautions apply. Keep emergency numbers saved and share your live location with family on long journeys.');
    const rank = { high: 0, medium: 1, info: 2 };
    return a.sort((x, y) => rank[x.level] - rank[y.level]);
  }

  // ---------------- Emergency playbooks ----------------
  const PLAYBOOKS = [
    ['🏥', 'Medical emergency', ['Call 108 (free ambulance) or 112.', 'Share your live location from the GPS tool with the dispatcher.', 'Government hospitals treat emergencies free; private hospitals may ask for a deposit (UPI/cards accepted).', 'Carry your ID and any prescriptions; ask for a printed bill for insurance.']],
    ['📱', 'Phone or wallet lost / stolen', ['Block your SIM by calling your operator from another phone, and block UPI/bank cards from your bank app or helpline.', 'Report a lost phone on the CEIR portal (sancharsaathi.gov.in) to block the IMEI.', 'File a police complaint (many states allow online e-FIR for lost items) and keep the acknowledgement.', 'Call 1930 at once if money was stolen digitally.']],
    ['🪪', 'Lost ID or passport', ['File a police report: you will need it for replacements.', 'Use DigiLocker copies of Aadhaar, driving licence or PAN, which most hotels and trains accept.', 'Foreign visitors: contact your embassy and the local FRRO.']],
    ['🚆', 'Train trouble', ['Missed your train? File a TDR on IRCTC within the time limit for a partial refund.', 'For safety issues on board call 139 or tell the TTE / RPF.', 'Keep your PNR and ID handy; e-tickets on your phone are valid with ID.']],
    ['👩', 'Women’s safety', ['Call 112 or 1091. The 112 India app has an SOS button that alerts police and your contacts.', 'Prefer app cabs and share the trip; sit behind the driver.', 'Ladies’ compartments and ladies’ quota seats exist on trains and city buses.']],
    ['⚠️', 'Scam or overcharging', ['Walk away politely; do not argue in isolated places.', 'Insist on the meter or a prepaid booth fare for autos and taxis.', 'Packaged goods cannot legally be sold above MRP: point to the printed price.', 'Report touts to the tourist police or call 1363.']],
    ['🚗', 'Road accident', ['Call 112 or 1033 on national highways.', 'Good Samaritans who help victims are protected by law from harassment.', 'Note the vehicle number and take photos for the police report and insurance.']],
    ['🌊', 'Flood, landslide or earthquake', ['Follow district alerts and the 1078 disaster helpline.', 'Move to higher ground in floods; avoid slopes and riverbanks in heavy rain.', 'During shaking: drop, cover, hold on. Afterwards stay out of damaged buildings.']],
    ['🫁', 'Altitude sickness', ['Symptoms: headache, nausea, breathlessness, poor sleep.', 'Stop climbing, rest, drink water and avoid alcohol.', 'If it gets worse (confusion, unsteady walking, breathless at rest), descend at once and get oxygen.']],
    ['🤢', 'Food or water sickness', ['Sip ORS (sold at every chemist) and drink only sealed or filtered water.', 'Eat plain rice, curd, bananas and khichdi.', 'See a doctor if you have blood in stools, high fever or cannot keep fluids down.']],
  ];

  // ---------------- Culture by state ----------------
  // lang, greeting, tips[]
  const CULTURE = {
    'Andaman and Nicobar': { lang: 'Hindi, Bengali, Tamil', hello: 'Namaste', tips: ['Do not photograph or try to meet tribal communities: it is illegal.', 'Coral and shells must not be collected or taken home.', 'Dress modestly away from the beaches.'] },
    'Andhra Pradesh': { lang: 'Telugu', hello: 'Namaskaram', tips: ['At Tirumala, wear traditional dress for darshan and follow the queue rules.', 'Meals are often served on banana leaves: eat with your right hand and fold the leaf towards you when done.', 'Food can be very spicy: ask for “karam takkuva” (less spicy).'] },
    'Arunachal Pradesh': { lang: 'Hindi, English, many tribal languages', hello: 'Namaste / Jai Hind', tips: ['Carry your Inner Line Permit at all times.', 'Ask before photographing people, especially at monasteries and villages.', 'Walk clockwise around stupas and prayer wheels in Tawang.'] },
    Assam: { lang: 'Assamese', hello: 'Nomoskar', tips: ['A gamosa (white-red cotton towel) is offered as a mark of respect: accept it with both hands.', 'At Kamakhya temple, expect queues and follow the priests’ instructions.', 'Tea garden visits need permission from the estate.'] },
    Bihar: { lang: 'Hindi, Bhojpuri, Maithili', hello: 'Pranam', tips: ['Bihar is a dry state: alcohol is prohibited.', 'At Bodh Gaya, keep silence near the Mahabodhi tree and remove shoes.', 'During Chhath Puja, ghats are crowded and sacred: watch respectfully.'] },
    Chandigarh: { lang: 'Hindi, Punjabi, English', hello: 'Sat Sri Akal / Namaste', tips: ['Traffic rules are strictly enforced: wear helmets and seat belts.', 'Littering is fined in sectors and gardens.'] },
    Chhattisgarh: { lang: 'Hindi, Chhattisgarhi', hello: 'Jai Johar', tips: ['Tribal haats (weekly markets) are welcoming, but always ask before taking photos.', 'Respect sacred groves and village shrines: do not enter without permission.'] },
    'Dadra and Nagar Haveli and Daman and Diu': { lang: 'Gujarati, Hindi', hello: 'Kem cho', tips: ['Alcohol is allowed here, unlike neighbouring Gujarat; do not carry it across the border.', 'Churches and forts: dress modestly inside.'] },
    Delhi: { lang: 'Hindi, English, Punjabi, Urdu', hello: 'Namaste', tips: ['At gurudwaras cover your head and remove shoes; free langar food is open to all.', 'Mosques (Jama Masjid): dress modestly; robes are lent at the gate.', 'Use the metro: the first coach is for women.'] },
    Goa: { lang: 'Konkani, Marathi, English', hello: 'Dev borem korum (thank you)', tips: ['Swimwear is fine on beaches but cover up in towns, churches and temples.', 'Drinking on beaches and in public places can be fined.', 'Rent bikes only with papers and a helmet: police checks are common.'] },
    Gujarat: { lang: 'Gujarati', hello: 'Kem cho', tips: ['Gujarat is a dry state: alcohol needs a permit.', 'Much of the food is vegetarian and slightly sweet; many temples and towns (Palitana) are fully vegetarian.', 'Jain temples: leather items are not allowed inside.'] },
    Haryana: { lang: 'Hindi, Haryanvi', hello: 'Ram Ram', tips: ['Rural areas are conservative: dress modestly.', 'At Kurukshetra’s ghats, remove shoes and avoid photography of rituals.'] },
    'Himachal Pradesh': { lang: 'Hindi, Pahari', hello: 'Namaste / Julley (Spiti)', tips: ['Plastic bags are banned: carry a cloth bag.', 'Walk clockwise around monasteries and do not touch prayer flags or statues.', 'Ask before photographing temples in Kullu and Kinnaur; some are closed to outsiders.'] },
    'Jammu and Kashmir': { lang: 'Kashmiri, Urdu, Dogri, Hindi', hello: 'Assalam-o-alaikum / Namaste', tips: ['Dress modestly; women may cover their head at shrines like Hazratbal.', 'During Ramzan avoid eating openly in public during the day in the Valley.', 'Agree shikara and pony rates before starting.'] },
    Jharkhand: { lang: 'Hindi, Santhali, Nagpuri', hello: 'Johar', tips: ['Tribal villages are warm hosts; ask permission before photos and village visits.', 'Respect sacred sites like Sarna groves.'] },
    Karnataka: { lang: 'Kannada', hello: 'Namaskara', tips: ['Remove shoes before entering homes and temples.', 'Some temples ask men to remove shirts (Udupi region).', 'Learn “Swalpa adjust maadi” (please adjust a little): it is beloved in Bengaluru.'] },
    Kerala: { lang: 'Malayalam', hello: 'Namaskaram', tips: ['Many temples are closed to non-Hindus; men may need to remove shirts and wear a mundu.', 'On houseboats, agree what is included (meals, AC hours) before boarding.', 'Toddy shops are local culture but do not drive afterwards.'] },
    Ladakh: { lang: 'Ladakhi, Hindi', hello: 'Julley!', tips: ['Walk clockwise around stupas, mani walls and prayer wheels.', 'Do not wear revealing clothes in monasteries; take off hats inside.', 'Water is precious: avoid long showers and plastic bottles (refill stations exist in Leh).'] },
    Lakshadweep: { lang: 'Malayalam, Jeseri', hello: 'Assalam-o-alaikum', tips: ['Islands are conservative: swimwear only at designated resort beaches.', 'Alcohol is banned except on Bangaram.', 'Do not touch or collect coral.'] },
    'Madhya Pradesh': { lang: 'Hindi', hello: 'Ram Ram / Namaste', tips: ['At Khajuraho, respect the temples: climbing on carvings is not allowed.', 'In Ujjain and Omkareshwar follow temple dress codes and queue rules.'] },
    Maharashtra: { lang: 'Marathi', hello: 'Namaskar', tips: ['Mumbai locals have ladies’ coaches; do not board them if you are a man.', 'Remove shoes at temples like Siddhivinayak; bags may be checked.', 'Respect queues at bus stops: Mumbaikars take them seriously.'] },
    Manipur: { lang: 'Meiteilon (Manipuri)', hello: 'Khurumjari', tips: ['Carry your Inner Line Permit.', 'At Ima Keithel (women’s market) bargain gently: it is run entirely by women.', 'Remove shoes at temples and Shree Govindajee.'] },
    Meghalaya: { lang: 'Khasi, Garo, English', hello: 'Khublei', tips: ['Khasi society is matrilineal: respect village councils and their entry fees.', 'Living root bridges are fragile: do not climb on the roots.', 'Ask before photographing people in villages like Mawlynnong.'] },
    Mizoram: { lang: 'Mizo', hello: 'Chibai', tips: ['Carry your Inner Line Permit; alcohol is restricted.', 'Sunday is a quiet church day: most shops close.', 'Mizos are famously orderly: queue up and do not litter.'] },
    Nagaland: { lang: 'Nagamese, English, tribal languages', hello: 'Kuknalim (Ao)', tips: ['Carry your Inner Line Permit; Nagaland is a dry state.', 'Ask permission before entering morungs (village halls) or photographing elders.', 'Sundays are for church: plan sightseeing around it.'] },
    Odisha: { lang: 'Odia', hello: 'Namaskar', tips: ['Jagannath Temple in Puri is open to Hindus only; view it from the Raghunandan library roof.', 'Do not carry leather or phones into Puri temple.', 'At Konark, guides should be government-approved (ID card).'] },
    Puducherry: { lang: 'Tamil, French, English', hello: 'Vanakkam / Bonjour', tips: ['The Aurobindo Ashram and Auroville ask for silence and modest clothes.', 'Swimming at Promenade beach is not allowed: use Paradise or Serenity beach.'] },
    Punjab: { lang: 'Punjabi', hello: 'Sat Sri Akal', tips: ['At the Golden Temple cover your head, remove shoes, wash feet and do not smoke or drink nearby.', 'Accept karah prasad with both hands cupped.', 'Langar is free for all: sit on the floor and eat what you take.'] },
    Rajasthan: { lang: 'Hindi, Rajasthani', hello: 'Khamma Ghani', tips: ['Pushkar is vegetarian and alcohol-free; do not accept “flower puja” from strangers at the ghats.', 'Ask before photographing women in villages.', 'Agree on camel safari inclusions (meals, overnight) in writing.'] },
    Sikkim: { lang: 'Nepali, Bhutia, Lepcha', hello: 'Tashi Delek / Namaste', tips: ['Plastic water bottles are banned in some areas: carry a refillable bottle.', 'Walk clockwise around monasteries; do not point feet at altars.', 'Smoking in public is fined.'] },
    'Tamil Nadu': { lang: 'Tamil', hello: 'Vanakkam', tips: ['Temples: shoulders and knees covered; some sanctums are open only to Hindus.', 'Meals on banana leaves: eat with your right hand.', 'Learn “Nandri” (thank you): Tamil is a matter of great pride.'] },
    Telangana: { lang: 'Telugu, Urdu', hello: 'Namaskaram / Adaab', tips: ['At Mecca Masjid and Charminar area dress modestly.', 'Hyderabadi biryani is serious business: order “one by two” to share.'] },
    Tripura: { lang: 'Bengali, Kokborok', hello: 'Nomoskar / Khulumkha', tips: ['Remove shoes at Tripura Sundari temple.', 'Areas near the Bangladesh border may have checkpoints: carry ID.'] },
    'Uttar Pradesh': { lang: 'Hindi, Urdu', hello: 'Namaste / Adaab', tips: ['At Varanasi ghats, do not photograph cremations at Manikarnika.', 'Taj Mahal is closed on Fridays; food and tripods are not allowed inside.', 'Ayodhya and Mathura temples have strict phone and bag rules: use lockers.'] },
    Uttarakhand: { lang: 'Hindi, Garhwali, Kumaoni', hello: 'Namaste / Jai Badri Vishal', tips: ['Rishikesh and Haridwar are vegetarian and alcohol-free.', 'Char Dham pilgrims must register online before travel.', 'Do not litter on treks; carry your waste back.'] },
    'West Bengal': { lang: 'Bengali', hello: 'Nomoshkar', tips: ['During Durga Puja, pandals are crowded: keep valuables safe and follow one-way routes.', 'Kolkata’s yellow taxis should run on meter; ask for it.', 'In Darjeeling monasteries, walk clockwise and ask before photos.'] },
  };

  const GENERAL = [
    ['👟', 'Shoes off', 'Remove footwear before entering temples, gurudwaras, mosques, monasteries and most homes.'],
    ['🤚', 'Use your right hand', 'Eat, give and receive money or gifts with your right hand (or both hands).'],
    ['👗', 'Dress for shrines', 'Cover shoulders and knees at religious places; women may need a scarf for gurudwaras and some mosques.'],
    ['📸', 'Ask before photos', 'Always ask before photographing people, rituals or inside temples; some charge a camera fee or ban photos.'],
    ['🙏', 'Greet with Namaste', 'Palms together with a slight nod works everywhere. A handshake is fine between men; wait for a woman to offer her hand.'],
    ['🦶', 'Feet and heads', 'Do not point your feet at people or idols, and avoid touching anyone’s head.'],
    ['💑', 'Go easy on PDA', 'Public kissing or hugging can attract stares or trouble in smaller towns.'],
    ['💸', 'Tipping', '10% in sit-down restaurants (if no service charge); ₹20–50 for porters and hotel staff; round up taxi fares.'],
    ['🍽️', 'Food customs', 'Many places are vegetarian; beef is banned or taboo in many states. Do not offer food from your plate (jootha).'],
    ['🗣️', 'The head wobble', 'A side-to-side head tilt usually means “yes / okay / I understand”.'],
  ];

  // Q&A for the culture assistant (keyword matched, offline)
  const QA = [
    [['shorts', 'dress', 'wear', 'clothes', 'skirt', 'sleeveless'], 'What should I wear?', 'In cities, anything modest works. At temples, mosques and gurudwaras cover shoulders and knees, and carry a scarf for your head. Beachwear is fine only on the beach in Goa, Kerala and the islands.'],
    [['shoe', 'footwear', 'barefoot', 'sock'], 'Do I remove shoes?', 'Yes at every religious place and most homes. Temples have shoe stands (₹2–10). Socks are usually fine but some temples ask for bare feet.'],
    [['tip', 'tipping', 'service charge'], 'How much should I tip?', 'About 10% in restaurants if no service charge is added, ₹20–50 for porters, bellboys and housekeeping, and ₹100–300 per day for a full-day driver or guide.'],
    [['left hand', 'hand', 'eat with hand', 'fingers'], 'Which hand should I use?', 'Use your right hand for eating and passing things. The left hand is considered unclean in traditional settings.'],
    [['beef', 'pork', 'meat', 'vegetarian', 'veg'], 'Is meat a problem?', 'Many holy towns (Rishikesh, Haridwar, Pushkar, Palitana, Tirumala) are fully vegetarian. Beef is banned in most states. Pork is uncommon except in the Northeast and Goa.'],
    [['alcohol', 'beer', 'drink', 'liquor', 'dry state', 'wine'], 'Can I drink alcohol?', 'Gujarat, Bihar, Nagaland, Mizoram and Lakshadweep restrict alcohol. Holy towns are alcohol-free. Drinking in public places can be fined almost everywhere. “Dry days” close liquor shops on national holidays and elections.'],
    [['photo', 'camera', 'picture', 'drone', 'selfie'], 'Can I take photos?', 'Ask people first. Many temples ban photos inside the sanctum. Drones need DGCA permission and are banned near airports, military areas and monuments. Never photograph cremations, airports or defence sites.'],
    [['kiss', 'hug', 'pda', 'couple', 'hold hands'], 'Is public affection okay?', 'Holding hands is fine in cities. Kissing in public is frowned upon and can attract unwanted attention in smaller towns.'],
    [['woman', 'women', 'female', 'solo', 'girl'], 'Tips for women travellers?', 'Dress modestly in small towns, use women-only metro coaches and train quotas, share live location on app cabs, and call 112 or 1091 in an emergency. Locals, especially families, are usually very helpful.'],
    [['greet', 'hello', 'namaste', 'handshake'], 'How do I greet people?', 'Namaste with palms together works everywhere. Use the local greeting for a smile: Vanakkam (Tamil Nadu), Nomoshkar (Bengal), Sat Sri Akal (Punjab), Julley (Ladakh), Khamma Ghani (Rajasthan).'],
    [['temple', 'mosque', 'church', 'gurudwara', 'monastery', 'religious'], 'Rules at religious places?', 'Remove shoes, dress modestly, walk clockwise around shrines and stupas, do not touch idols unless invited, and keep your voice low. Some temples are open only to Hindus.'],
    [['head', 'wobble', 'nod'], 'What does the head wobble mean?', 'A side-to-side head tilt means yes, okay or “I’m listening”. Context and a smile tell you the rest.'],
    [['queue', 'line', 'crowd'], 'How do queues work?', 'Queues can be loose, so stand close and hold your place politely. Women often have separate queues at stations, temples and security checks.'],
    [['bargain', 'haggle', 'price', 'negotiate'], 'Should I bargain?', 'Yes at street markets and with unmetered autos. No at malls, government emporiums, pharmacies, restaurants and anything with a printed MRP. Open the Travel Negotiator for scripts.'],
    [['feet', 'foot', 'point'], 'Anything about feet?', 'Feet are considered impure: do not point them at people or idols, and apologise (touch the person and then your forehead) if you accidentally kick someone.'],
    [['gift', 'present', 'invite', 'home', 'visit'], 'Visiting a local home?', 'Bring sweets or fruit, remove your shoes, accept tea or food (refusing can seem rude), and eat with your right hand. Wait to be shown where to sit.'],
    [['festival', 'holi', 'diwali', 'puja'], 'Festival etiquette?', 'Join in! On Holi wear old clothes and protect your eyes; during Diwali expect firecrackers late into the night; at Durga Puja pandal-hop with locals. Hotels fill up, so book early.'],
    [['smoke', 'smoking', 'cigarette'], 'Can I smoke?', 'Smoking in public places is banned and fined across India (₹200+). Sikkim and Chandigarh enforce it strictly.'],
    [['water', 'tap', 'drink water'], 'Is tap water safe?', 'Drink sealed bottled water or filtered (RO) water. Many cafés and stations have refill points. Avoid ice in street drinks.'],
    [['language', 'english', 'speak', 'hindi'], 'Will people understand English?', 'In cities and tourist spots, yes. In villages, a few local words go a long way. See the phrases card for this state.'],
  ];

  // ---------------- Negotiator ----------------
  // band = fair final price as a share of the first quote [low, high] at a tourist hotspot
  const DEALS = [
    { id: 'auto', icon: '🛺', name: 'Auto-rickshaw', distance: true, rate: { base: 30, baseKm: 1.5, perKm: 16 }, tips: ['Ask for the meter first (“Meter se chalo”). In big cities it is the law.', 'Check the fare on Uber, Ola or Rapido first and use it as your anchor.', 'Night fares (11 PM–5 AM) are officially 1.25–1.5× the day fare.', 'At stations and airports use the prepaid auto booth.'] },
    { id: 'taxi', icon: '🚕', name: 'Taxi / cab (local)', distance: true, rate: { base: 60, baseKm: 2, perKm: 22 }, tips: ['Prepaid taxi booths at airports and stations have fixed government rates.', 'For full-day hire, agree on hours, km limit, tolls, parking and driver food in advance.', 'Compare with app cabs before agreeing.'] },
    { id: 'erick', icon: '🛵', name: 'E-rickshaw / cycle rickshaw', distance: true, rate: { base: 10, baseKm: 1, perKm: 10 }, tips: ['Shared e-rickshaws charge ₹10–20 per seat on fixed routes.', 'Agree on the fare before sitting down.'] },
    { id: 'souvenir', icon: '🪆', name: 'Handicrafts & souvenirs', band: [0.4, 0.6], tips: ['Tourist markets often open at 2–3× the real price.', 'Compare at the government emporium (fixed prices) first.', 'Buying several items gives you more leverage: ask for a combo price.'] },
    { id: 'textile', icon: '🧣', name: 'Shawls, sarees & clothes', band: [0.5, 0.7], tips: ['Real Pashmina and silk need certification: ask for the GI tag or Silk Mark.', 'Burn-test claims are a sales trick; do not fall for them.', 'Ready-made clothes in local markets: offer half and settle around 60–70%.'] },
    { id: 'jewel', icon: '💍', name: 'Jewellery & gems', band: [0.4, 0.65], tips: ['Never buy gems on a “resell abroad for profit” pitch: it is a classic scam.', 'For gold insist on the BIS hallmark and a bill.', 'Silver and costume jewellery in markets are very negotiable.'] },
    { id: 'market', icon: '🛍️', name: 'Street market (general)', band: [0.6, 0.8], tips: ['Prices drop near closing time.', 'Locals pay less: watch what they pay before asking.', 'Cash gets a better deal than UPI at some stalls.'] },
    { id: 'spice', icon: '🌶️', name: 'Spices, tea & dry fruits', band: [0.6, 0.8], tips: ['Buy loose by weight from busy local shops, not “tourist-packed” boxes.', 'Saffron is often fake: buy from certified shops.'] },
    { id: 'boat', icon: '🛶', name: 'Boat / shikara / ghat ride', band: [0.6, 0.8], tips: ['Many lakes and ghats have an official rate board: ask to see it.', 'Agree on duration and stops before boarding.', 'Pay at the end of the ride.'] },
    { id: 'guide', icon: '🧭', name: 'Local guide', band: [0.65, 0.85], tips: ['Prefer government-approved guides with an ID card (ASI / tourism dept).', 'Fix the duration, language and sites covered.', 'Decline “free” guides who lead you to shops.'] },
    { id: 'porter', icon: '🧳', name: 'Railway porter (coolie)', band: [0.7, 0.9], tips: ['Official porter rates are displayed at stations; ask the porter for his badge number.', 'Agree per bag and to which platform before he lifts anything.'] },
    { id: 'hotel', icon: '🏨', name: 'Hotel walk-in room', band: [0.65, 0.85], tips: ['Walk-in rates late in the evening are the most negotiable.', 'Check the room, hot water and Wi-Fi before agreeing.', 'Ask for breakfast or late checkout instead of a lower price.'] },
    { id: 'rental', icon: '🏍️', name: 'Bike / scooter rental', band: [0.7, 0.85], tips: ['Check papers, helmet and fuel level; take photos of scratches.', 'Longer rentals get lower per-day rates.', 'Never hand over your original ID as a deposit: give a copy and cash deposit.'] },
    { id: 'fixed', icon: '🏷️', name: 'Pharmacy, mall, MRP items, food', fixed: true, tips: ['These are fixed-price. Packaged goods cannot legally be sold above the printed MRP.', 'If overcharged, ask for a bill and complain on the National Consumer Helpline (1915).'] },
  ];
  const TIER = { metro: 1.15, city: 1, town: 0.85 };
  const SPOT = { tourist: 0, local: 0.12 }; // local markets: smaller mark-ups

  return { NUMBERS, advisories, PLAYBOOKS, CULTURE, GENERAL, QA, DEALS, TIER, SPOT };
})();
