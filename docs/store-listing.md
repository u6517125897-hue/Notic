# Store listing texts

Ready to paste into App Store Connect and Google Play Console. Every field is
within the store's limit (checked). Screenshots and graphics are in `store/`
(regenerate with `scripts/store-screenshots.cjs`).

## Names

| Field | Text | Limit |
|---|---|---|
| App name (both stores) | Luxury Marine: Tides | 30 |
| Name under the icon | Tides | set in the app |
| App Store subtitle | Low tide times & coast planner | 30 |
| Play short description | When is low tide, how long it lasts, when water returns. Plus surf and fishing. | 80 |

App Store names must be unique. If "Luxury Marine: Tides" is taken, try
"Luxury Marine Tide Planner" or "Tides by Luxury Marine".

## App Store promotional text (170)

Know the next low tide at a glance, how long the water stays low and when it comes back. Plan beach walks, rock pooling, surf and fishing on the best days.

## App Store keywords (100)

```
tide,tides,low tide,tide table,tide chart,surf,fishing,beach,coast,sea,swell,waves,wind,marine
```

## Description (both stores, under 4000)

```
When is the next low tide, how long does the water stay low, and when does it come back?

Luxury Marine answers that the moment you open it, for any coast in the world, then helps you plan the best days and hours to be on the shore.

AT A GLANCE
• The next low tide, its height and a countdown
• How long the water stays near its lowest, and when it turns
• Today’s full tide curve with night and the low-water window marked

PLAN AHEAD
• A 15-day outlook that rates each day for a low-tide outing
• The best arrival time for each low tide, with wind, waves and weather for your stay
• Tide tables up to 35 days ahead

SURF AND FISHING
• Surf rated hour by hour for your level, from wave size, swell period and wind direction
• Fishing windows from tide flow, dawn and dusk, the moon and the weather

MARINE FORECAST
• Hourly wind, gusts, waves, swell, sea temperature, rain and pressure
• Charts to compare the days ahead
• Sunrise, sunset, moon phase and solunar periods

REMINDERS
• Alerts before each low tide, or the evening before an exceptionally low one
• Delivered by your phone, even when the app is closed
• Or add any low tide to your calendar

CLEAR ABOUT ITS DATA
• Official NOAA predictions in the United States
• Elsewhere, predictions computed from ocean models, labelled with their confidence
• No invented numbers: when data is missing, the app says so
• A built-in glossary explains every tide, wave and weather term

NO ADS, NO ACCOUNT, NO TRACKING
Your places and reminders stay on your phone. Works offline with the last forecast.

Forecasts are predictions. Always check local conditions, official tide tables and warnings before going out; the app never declares a place or time safe.

Weather and marine data: Open-Meteo. US tides: NOAA CO-OPS. Maps: © OpenStreetMap contributors, © CARTO.
```

## What's new (first release)

```
First release: next low tide at a glance, 15-day outlook, coastal planner, surf and fishing ratings, marine charts, glossary and tide reminders.
```

## Categories and ratings

| | App Store | Google Play |
|---|---|---|
| Category | Weather (secondary: Travel) | Weather |
| Age rating | 4+ (answer "None" to every content question) | Everyone (IARC questionnaire: no violence, no user content, no purchases, no gambling) |
| Price | Free | Free, no ads, no in-app purchases |
| Contains ads | — | No |

## Privacy answers

Both stores ask what data the app collects. The facts (also in
`public/privacy.html`): no account, analytics, ads or tracking; places,
reminders and settings stay on the device; to get forecasts the app sends the
**coordinates of the places you view** to Open-Meteo (and NOAA, CARTO for the
map, and WorldTides or Stormglass only with your own key). The developer receives nothing.

My reading of the two questionnaires is below. These answers have legal
weight, so check them against the stores' current definitions yourself.

**App Store Connect → App Privacy:** *Data Not Collected.* Apple counts data
as collected when it leaves the device in a way that lets you or a partner
keep it longer than needed to answer the request. The coordinates go
straight to the forecast services, only to answer each request.

**Play Console → Data safety:**
- Does the app collect or share user data? **Yes**: Google counts any data
  sent off the device, even to a service that only answers the request.
- Data type: **Location → Approximate location** (and **Precise location**,
  because "Use my location" uses the GPS position).
  - Collected: yes. Shared: no (the forecast services act on the user's request).
  - Processed ephemerally: **yes**. Required: **yes** (forecasts need a place).
  - Purpose: **App functionality**.
- Encrypted in transit: **yes** (HTTPS only).
- Deletion: no data is kept by the developer; uninstalling removes everything.

## App Review notes (App Store)

```
No account or login is needed. On first launch, tap "Agadir, Morocco" (or search any coast) to see a full forecast.

Native features: tide reminders are scheduled as local notifications (Bell icon → create a reminder) and arrive with the app closed; "Add to calendar" uses the share sheet; forecasts are cached for offline use. Location is requested only when "Use my location" is tapped on the Locations tab.
```

Apple sometimes rejects apps it sees as a website in a wrapper (guideline
4.2). The notes above point the reviewer to what works only in the installed
app: alerts with the app closed, offline use, sharing.

## Contact and URLs

| Field | Value |
|---|---|
| Privacy policy URL | where `privacy.html` is hosted, e.g. `https://<your-site>/privacy.html` |
| Support URL (App Store, required) | where `support.html` is hosted, e.g. `https://<your-site>/support.html` |
| Contact email (Play, required) | your support address |
