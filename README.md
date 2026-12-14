# YatraIQ — AI Trip Planner for India 🧭

**Plan • Explore • Travel Smarter**

YatraIQ plans a complete, budget-friendly trip anywhere in India — transport, stays, food and an hour-by-hour itinerary — and then lets you book trains, buses, flights and hotels in a few taps. It works **only for users located in India**.

## How to run

You don't need to install or build anything. It is plain HTML, CSS and JavaScript.

- **Easiest:** double-click `index.html`.
- **Recommended** (photos, the footer video and the location check work best from a local server):
  ```bash
  python -m http.server 5500
  ```
  Then open <http://localhost:5500>.

> **Testing from outside India / on a VPN?** Open `index.html#dev-india`. This developer override skips the location check, for demos only.

## Features

| Area | What it does |
|---|---|
| 🇮🇳 India-only gate | Checks your IP country (ipapi.co) and falls back to the device time zone (`Asia/Kolkata`). Anyone outside India gets a polite block screen. |
| 🧠 Smart planning engine | Works out distances, then compares Sleeper / 3AC / 2AC trains, non-AC and Volvo buses, flights and Andaman ships. It picks the best travel class and stay type that fits your budget, and adds a 7% safety buffer. |
| 🗺️ Itinerary | A timeline for each day with times, entry fees, insider tips, and estimated meal and local-travel costs per day. |
| 💰 Budget | Animated donut chart, a budget meter against your limit, and "savings vs a package tour". Changing the train class or hotel recalculates everything live. |
| 🎟️ Booking (demo) | Passenger details with Indian mobile validation, interactive seat maps (train berths LB/MB/UB/SL/SU, bus 2+2 and sleeper, flight A–F), UPI / QR / net-banking checkout, coupons (`BHARAT10`, `STUDENT`, `PEHLIYATRA`), and an e-ticket with PNR and QR plus PDF download. |
| 🏨 Hotels | Hostels, homestays and boutique stays with ratings and amenities; choose room type and number of rooms, then get a voucher. |
| 🧳 My Trips | All bookings (view, download, cancel) and saved plans, kept in `localStorage`. |
| 🎡 Surprise wheel | Spins between destinations that fit your budget, putting in-season places first. |
| 🎒 Pack & Tips | A packing checklist based on season and destination type, money hacks, local phrases (tap to hear them in Hindi voice) and emergency numbers. |
| 🎨 Design | Clean editorial travel look: off-white background, serif headings, vivid orange buttons and a deep forest-green footer. The hero has a pill-shaped quick search (From, To, When, Travellers, Budget), and there are photo-style cards, an exclusive-deals row with copyable coupon codes, and a day/evening theme toggle. Scenic card illustrations (beaches, peaks, palaces, ghats, backwaters, dunes, cities) are drawn in code (`js/scenes.js`), so it works offline with no image downloads. |
| 📄 Share | Print-ready PDF plan and WhatsApp share. |
| 🏘️ All of Bharat | Shows the official Census 2011 totals: **4,041 statutory towns** and **3,894 census towns** (7,935 in all) across **36 states and UTs**. You can browse each state's towns (filter statutory or census, sort by population or A–Z) and plan a trip **from or to any of them**. |
| 🔎 Smart town search | Autocomplete for From and To that searches every town. It understands old and new names (Bombay → Mumbai, Gurugram → Gurgaon, Trivandrum → Thiruvananthapuram) and spelling variants (Darjeeling / Darjiling, Dharamsala / Dharmsala). |

The app has **29 hand-picked destinations** (Goa, Manali, Leh-Ladakh, Andaman, Varanasi, Darjeeling, Hampi, Meghalaya…) with detailed guides, and **32 major hub cities**. Beyond those, **any of 7,875 Census towns** in every state and UT works as a starting point or a destination.

### How town trips are planned

For a town that isn't one of the hand-picked destinations, the engine:

- works out its **railhead**. Larger towns are assumed to have their own station. Small towns, hill stations (Darjeeling, Nilgiris, Idukki, Kodagu, Himachal, Uttarakhand hills) and states without a rail network (most of the Northeast, Ladakh) use the nearest mainline station, plus a bus or shared-taxi last mile;
- finds the **nearest airport** among the major hubs;
- uses **Port Blair / Agatti** flights and ships for Andaman and Lakshadweep;
- adds **state cuisine** to the itinerary, plus **day trips** to any hand-picked destination within about 100 km.

### Photos

The 29 destination cards, the trip banner, and the hero and deal cards use real photos from **[Wikimedia Commons](https://commons.wikimedia.org/)**. Each one is CC BY / CC BY-SA licensed (or public domain) and stored locally in `assets/photos/`. Every photo is credited (author, licence and source link) under **Footer → Photo credits**, as the licences require. Hover over a photo to see its credit.

**Every other place is fetched online.** When you plan a trip to any of the 7,900+ towns, or open a state in *All of Bharat*, `js/placephoto.js` looks up a real photo of that place at runtime:

1. the town's own Wikipedia lead photo (maps, flags, seals, logos and same-name places elsewhere are skipped);
2. a photo from a Wikipedia article geotagged within 10 km, such as a temple, fort, lake or station;
3. a landscape photo geotagged nearby on Wikimedia Commons (space shots, wildlife close-ups, vehicles, people and documents are filtered out);
4. a Commons search, then the district's photo.

The photo's author and licence are shown on the banner and link to the source. Results are cached in `localStorage`, so each place is looked up only once. While offline, the drawn scene is shown instead.

### Footer video

The footer background is a 25-second loop (`assets/india_video_loop.webm`, about 5 MB, with a poster image) cut from `assets/india_video.mp4` (159 MB, 20 minutes). The original stays as a fallback. The video loads only when the footer scrolls near, pauses when it's off-screen, and is skipped entirely when the OS "reduce motion" setting is on. A dark green overlay keeps the footer text readable. Credit: the original video credits 4K Films By Adnan.

### Town data and coverage

- The official totals shown are from the **Census of India 2011**: 4,041 statutory + 3,894 census = 7,935 towns.
- The searchable directory holds **7,875 of them (99.2%)**: 4,006 statutory and 3,869 census. The few dozen missing are tiny towns that merged or share a name in the source list.
- Towns are grouped under **today's** states and UTs (Telangana, Ladakh, and Dadra & Nagar Haveli and Daman & Diu).
- Coordinates come from **[GeoNames](https://www.geonames.org/)** (CC BY 4.0). Where no exact match was found, the town is placed at its district centre, marked “≈ location” in the app.
- Town list sources: Census of India 2011 town directory, via census2011.co.in ([towns](https://www.census2011.co.in/towns.php), [cities](https://www.census2011.co.in/city.php)).

## Project structure

```
index.html        Page layout (gate, hero, planner, results, explore, modals, chat)
css/style.css     All styles, animations, responsive & print rules
js/data.js        Destinations, cities, festivals, phrases, emergency numbers
js/towns.js       Generated: every Census 2011 town (name, state, district, type, population, lat/lng)
js/bharat.js      Town directory: search, aliases, railhead/airport logic, town → origin/destination
js/engine.js      Planning engine: fares, tiers, hotels, itinerary, packing, budget
js/booking.js     Modal, seat maps, payment flow, e-tickets, booking storage
js/effects.js     Lanterns, tilt, reveal, counters, confetti, toasts, QR drawing
js/scenes.js      Code-drawn SVG scene illustrations (placeholders / fallback)
js/photos.js      Generated: photo credits (author, licence, source) for assets/photos/
js/placephoto.js  Live photo lookup (Wikipedia + Wikimedia Commons) for any town or state
js/tools.js       Menu panel: Live GPS, Emergency Intelligence, Etiquette assistant, Negotiator
js/tools-data.js  Offline knowledge for the tools (advisories, playbooks, customs, bargaining bands)
js/home.js        Hero quick search, feature cards, deals
js/app.js         App controller: gate, form, rendering, wheel, drawer, chat, settings
js/bharat-ui.js   Town autocomplete, “All of Bharat” section, state town-directory modal
assets/           Logo mark, full logo & favicon (generated from Logo.png)
assets/photos/    29 destination photos from Wikimedia Commons (free licences)
```

## Traveller tools (Menu)

The **Menu** button in the top bar opens a side panel with four tools. None of them needs a sign-in, and nothing is sent to a YatraIQ server.

| Tool | What it does |
|---|---|
| 🛰️ **Live GPS** | Uses your device location (`watchPosition`) to show you live on an OpenStreetMap map (Leaflet), with your trail, accuracy, speed, heading, altitude and distance travelled. It names the nearest Census town, and shows the distance, direction and rough driving time to your trip destination or any town you pick. Nearby hospitals, police, pharmacies, ATMs, fuel, stations and toilets come from OpenStreetMap (Overpass, with Nominatim as a fallback). Tracking keeps running in the background, shown by a small **Live** chip, until you stop it. |
| 🚨 **Travel Emergency Intelligence** | One-tap **Call 112**, **share my location** (map link via the share sheet, clipboard or WhatsApp), and the nearest hospitals, police and pharmacies. It gives seasonal and regional advisories for your state and month (monsoon landslides, cyclones, heatwaves, fog, snow closures, altitude, permits, dry states), lists 12 free emergency numbers, and has step-by-step guides (medical, theft, lost ID, train trouble, women's safety, scams, accidents, disasters, altitude sickness). |
| 🙏 **Local Etiquette & Culture** | Customs, language and greeting for all 36 states and UTs, plus general Indian etiquette, local phrases you can listen to (text-to-speech), festivals this month, and an offline Q&A ("Can I wear shorts in a temple?", "How much should I tip?"). |
| 🤝 **Travel Negotiator** | Pick what you are buying (autos, taxis, e-rickshaws, souvenirs, shawls, jewellery, markets, spices, boats, guides, porters, hotels, rentals) and enter the quoted price. It shows a fair range, an opening offer, a target and a walk-away price, a 5-step script with local phrases, and tips. Autos and taxis are checked against a distance-based fare, and fixed-price items (MRP, pharmacies, malls) are flagged as no-bargain. |

The GPS needs location permission and a secure page: `http://localhost:5500` or https, not a double-clicked file.

## Important

Fares, timings and availability are realistic **estimates** generated for planning. The booking and payment flow is a **demonstration only**: no money is charged, no real payment details are collected, and the tickets are not valid for travel. Always book on official portals (IRCTC, airline and hotel websites).

## Live deals (Exclusive deals section)

The section shows live offers when a deals API is configured, and falls back to its built-in offers otherwise.
Browsers can't read deal sites directly, so `api/deals.js` (a Vercel serverless function) calls the provider you choose and keeps the key on the server.
Set these in Vercel > Project > Settings > Environment Variables:

| Variable | Purpose |
|---|---|
| `DEALS_API_URL` | The provider's "list offers/coupons" endpoint (required) |
| `DEALS_API_KEY` | Your key/token |
| `DEALS_API_KEY_HEADER` / `DEALS_API_KEY_PREFIX` | How to send it (default `Authorization: Bearer <key>`) |
| `DEALS_API_KEY_PARAM` | Send the key as a query parameter instead |
| `DEALS_FIELD_MAP` | JSON mapping the provider's fields to ours, e.g. `{"list":"data.offers","title":"name","url":"link","code":"coupon_code","merchant":"store","expires":"end"}` |
| `DEALS_TRAVEL_ONLY` | `1` (default) keeps only travel offers; `0` passes everything |

Expired offers are dropped, duplicates removed, and results are cached for 15 minutes. `localhost` with a plain static server has no `/api`, so it shows the built-in offers.

## Live transport (Getting there tab)

By default the Getting there options are **estimates** worked out by YatraIQ and are labelled as such; booking one is a demo.
When a provider is configured, live options replace the estimates for that mode and are marked 🟢 Live.
Every option also has a "Check live" link to a real search page. Set these in Vercel > Project > Settings > Environment Variables (details in `api/transport.js`):

| Mode | Variables |
|---|---|
| Flights (Amadeus Self-Service) | `AMADEUS_CLIENT_ID`, `AMADEUS_CLIENT_SECRET`, optional `AMADEUS_ENV=production` (default is the limited test environment) |
| Trains | `TRAIN_API_URL` (with `{from}` `{to}` `{date}` placeholders), `TRAIN_API_HEADERS` (JSON), `TRAIN_FIELD_MAP` (JSON) |
| Buses | `BUS_API_URL`, `BUS_API_HEADERS`, `BUS_FIELD_MAP` |

## Live stays (Stays tab)

By default the Stays tab shows **sample stays with estimated prices**, labelled as such (names are illustrative; there are no real ratings or reviews), and booking one is a demo.
With a provider configured, `api/stays.js` returns real bookable hotels and prices for your dates, marked 🟢 Live, and "Book on site" opens the provider/booking site.
Use the same `AMADEUS_CLIENT_ID` / `AMADEUS_CLIENT_SECRET` (and optional `AMADEUS_ENV=production`) as for flights, or set `STAY_API_URL`, `STAY_API_HEADERS`, `STAY_FIELD_MAP` for another hotel-search API (see the header of `api/stays.js`).
The tab always shows links to search live availability on Booking.com, Google Hotels and Airbnb for your dates.
