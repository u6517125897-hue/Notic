# Luxury Marine

A tide forecasting and coastal planning app built around one question:

> When is the next low tide, how long does the water stay low, and when does it come back?

It is an installable web app (PWA), also packaged as Android and iOS apps with Capacitor. It has no ads and no tracking, and it uses only real forecast data.

For a one-page overview of the project, its status and what is left to do, see **[PROJECT_SUMMARY.md](PROJECT_SUMMARY.md)**.

## Status

| | |
|---|---|
| Code | Merged to `main` (PR #1 first release, PR #2 iPhone readiness, 15-day outlook, charts, surf, fishing, glossary) |
| Checks | Type check clean, 37 unit tests passing, production build passing (locally and in GitHub Actions) |
| Hosting | **Not live yet.** The deploy job fails with "Ensure GitHub Pages has been enabled". See [Deployment](#deployment) |
| iPhone (web) | Ready to test with [docs/iphone-test.md](docs/iphone-test.md) once hosted |
| Android app | Debug APK built by GitHub Actions on every change: see [docs/native-apps.md](docs/native-apps.md) |
| iOS app | Xcode project in `ios/`; needs a Mac to sign and install: see [docs/native-apps.md](docs/native-apps.md) |

## What it does

| Screen | Purpose |
|---|---|
| **Overview** | A search field for any beach, town or tide station (Agadir is shown on first launch). The watch: a 12-hour clock with a compass (north up, wind arrow), a tide gauge and tonight's moon, with rings for low water, fishing periods and daylight over the next 12 hours and a key that explains them; drag the slider or pick a day to move it. Sunrise, sunset, moonrise and moonset, and the day's fishing periods. Next low tide (time, height, countdown), current predicted level and direction, rate of change, previous and next high tide, when the tide turns, and observed water level where a sensor exists. Below: the 30-hour tide graph, the coming low tides, the next 15 days as rated bars, today's best surf session and fishing time, and conditions now. |
| **Tides** | Interactive tide graph for any forecast day (tap, drag or use the arrow keys to read any time). Shows the day's high and low waters with durations, the upcoming tidal events, and sun and moon. Overlays for observed level (NOAA) and modelled sea level including weather (Open-Meteo). |
| **Planner** | **15-day outlook**: one bar and one row per day, rated Great, Good, Fair or Poor from that day's best low-tide outing (tide height, how long the water stays low, daylight) and its weather, wind and waves. The three best days are marked. Each day says what its rating is based on, because waves are forecast about 10 days ahead and weather 16. The Overview shows the same 15 bars. **Low tide planner**: calendar or list over 7, 14 or 30 days, ratings, previous and next high, falling and rising durations, and how long the water stays low. You can compare up to four dates side by side. **Best coastal windows**: pick 1 to 4 hours on the shore and it finds the arrival time that keeps the water lowest for your whole stay, with weather, wind and waves for that window, hazards, reminders and calendar export. |
| **Marine** | Four views. **Forecast**: hourly wind (speed, gusts, direction), waves and swell, weather, sun and moon times, moon phase and solunar periods. **Charts**: 3, 7, 16 or 35 days of daily tidal range (spring and neap, with moon phases), the lowest tide each day, the weather's effect on sea level (measured or modelled minus predicted), wind and gusts, waves and swell, swell period, air and sea temperature, rain and pressure. Every chart has a crosshair tooltip, keyboard reading and a table view. **Surf**: an hourly 0–10 rating for beginner, intermediate or advanced from wave size, swell period and wind relative to the way the beach faces (estimated from the waves, or set by you), with the best session each day. **Fishing**: an hourly 0–10 rating from solunar periods, dawn and dusk, tidal flow, the early flood, new and full moon and the barometer, minus gusts, big waves and storms, with the best one or two windows each day. |
| **Locations** | Search (places plus 3,502 NOAA stations), current location, map with stations, picking any sea point, favourites, recents, side-by-side comparison of beaches (each in its own timezone), and per-location source choice and time calibration. |

Reminders (bell icon) cover: before each low tide, low tide tomorrow (evening summary), exceptionally low tides, and a selected date. They are delivered as notifications. You can also export them as an `.ics` calendar file with alarms, which works on every phone even when the app is closed.

All times are shown in the selected location's IANA timezone. The welcome screen suggests Agadir first, then Biarritz, Essaouira, San Francisco and Cape Cod.

## Ratings and their limits

Every rating in the app compares and describes; none of them says a place is safe.

| Rating | Scale | Built from | Limits |
|---|---|---|---|
| Low tide | Exceptional → Limited | How low each low tide is compared with all lows in the forecast period | Relative to the period, not to an absolute depth |
| Outlook day | Great / Good / Fair / Poor | The day's best outing for your stay: low tide height, how long the water stays low, daylight, weather, wind and waves | Days beyond the wave (≈10 d) or weather (16 d) forecast say what they are rated on |
| Surf | 0–10, Very good → Poor, Flat, Too big | Wave size for your level (0–4), swell period (0–3), wind relative to the beach facing (−3 to +3); dark hours score 0 | The wave model forecasts open water a few km out; sheltered bays, sandbanks and reefs change the real surf. Set **Beach faces** per beach |
| Fishing | 0–10, Excellent → Poor | Solunar periods, dawn and dusk, tidal flow, early flood, new and full moon, pressure trend; minus gusts, big waves, storms | Traditional anglers' rules, not a measurement of fish |

## Data sources and how they were chosen

| Source | Coverage | Horizon | Cost / licence | Used for |
|---|---|---|---|---|
| **NOAA CO-OPS** | USA and territories, about 3,500 stations | Years | Free, public domain | Official harmonic predictions (15-min curve, or high/low with cosine interpolation at subordinate stations), plus observed water level at about 240 sensors |
| **Open-Meteo Marine** | Global open water, about 8 km grid | About 10-day model forecast | Free for non-commercial use (CC BY 4.0); commercial plans available | Sea-level model, input to harmonic analysis; waves and swell |
| **Open-Meteo Forecast** | Global | 16 days | Same | Wind, gusts, temperature, rain, cloud, pressure |
| **WorldTides** (optional key) | Global stations plus atlas | Up to a year | Paid credits; commercial terms | Higher-grade global predictions |
| **Stormglass** (optional key) | Global, nearest station | About 10 days | Free tier of 10 requests a day; paid plans | Station high/low predictions |

Official national hydrographic services (SHOM, UKHO, and others) publish high-quality predictions but generally under restrictive licences, without open APIs. Integrating one is a matter of adding a provider module (see below) once a licence is in place.

### Worldwide 30-day tides without a paid key

Open-Meteo's sea-level model only forecasts about 10 days ahead. To plan 30 days anywhere, the app downloads about a year of hourly modelled sea level for the point. It then runs a **least-squares harmonic analysis** on the device (up to 42 constituents: M2, S2, N2, K1, O1, … chosen by the Rayleigh criterion) and predicts 35 days ahead. Heights are referenced to the lowest predicted level of the year, an estimated LAT. The fit is checked against the model's own 10-day forecast, and the error is shown in the app.

`scripts/validate-model.ts` compares this estimate with official NOAA predictions:

| Station | Timing bias | Scatter |
|---|---|---|
| San Francisco | −57 min | ±11 min |
| New York (The Battery) | −98 min | ±6 min |
| Boston | −51 min | ±18 min |
| Key West | −41 min | ±6 min |
| Seattle | no model data (inland waters) | |

The model gets the *pattern* right (scatter of minutes) but runs early near shore. So model-based locations are always labelled **Model estimate, medium or low confidence**. Location settings include a **Calibrate** tool: enter one low tide time from an official table for your beach and every prediction shifts to match. Where an official source exists (NOAA in the USA, or a WorldTides key), it is used automatically.

### Predicted vs observed vs actual conditions

The app keeps these separate and labelled everywhere:

* **Predicted astronomical tide**: the main curve.
* **Observed water level**: the white line, NOAA sensors only. The hero shows the difference from the prediction.
* **Modelled sea level including weather**: the dotted overlay, Open-Meteo.
* **Actual conditions** (wind, waves, swell, rain, fog, darkness): shown per outing window as hazards. A window is never called "safe". Each screen carries a note that predicted tide ≠ safe access.

When data is unavailable (outside the forecast horizon, no model cell, API down), the app says so instead of filling in values.

## Architecture

```
src/
  lib/
    providers/    one module per source + registry (choice, caching, calibration)
    tide/         harmonic analysis, curve utilities, tide state, low-tide cycles
    planner/      best-window search, hazard rules, 15-day outlook
    activities/   surf and fishing ratings, beach orientation, tide stage
    astro/        sun & moon ephemerides (SunCalc algorithms), solunar periods
    notify/       reminder scheduling, ICS export, notification delivery
    glossary.ts   glossary entries and search
    platform.ts   iPhone / Home Screen detection, persistent storage
    native.ts     Android/iOS app bridge (Capacitor): back button, alerts, share
    time.ts       timezone-aware formatting and day arithmetic
  components/     TideChart (signature graph), TimeChart (analysis charts),
                  Outlook, Glossary, DeviceCheck, gauge, sheets
  screens/        Overview, Tides, Planner, Marine (+ MarineCharts,
                  MarineActivities for surf and fishing), Locations, Welcome
  state/          zustand store (persisted), data hooks, reminder engine
android/, ios/    native projects (Capacitor); capacitor.config.ts at the root
assets/           source images for the native icons and splash
public/
  sw.js           offline shell + asset precache + background reminder delivery
  data/noaa-stations.json   generated by scripts/fetch-noaa-stations.mjs
docs/
  iphone-test.md  step-by-step test on a real iPhone
  native-apps.md  install and build the Android and iOS apps
  store-release.md  signing keys, store records and the release workflow
  store-listing.md  store texts, privacy answers, review notes
store/            store screenshots and graphics (scripts/store-screenshots.cjs)
```

Chart colours (sea glass `#5FB8AC`, amber `#C89134`, violet `#8B7FD9`) are separate from the brand accents, chosen to stay apart for colour-blind readers and above 3:1 contrast on the dark green surface.

To add a tide source, write a function returning a `TideSeries` (curve, extremes, datum, coverage, confidence notes, attribution) and register it in `lib/providers/registry.ts`.

Forecasts are cached in IndexedDB (6 to 24 h depending on source), so recently viewed locations work offline.

## Notifications

* While the app is open (or in a background tab), reminders fire at the scheduled time.
* Installed as an app on Chromium-based browsers, the service worker also delivers due reminders through Periodic Background Sync.
* Everywhere else (and for guaranteed delivery), use **Add to calendar**. The `.ics` events carry alarms at the reminder time.
* In the Android and iOS apps, the phone itself delivers alerts, also with the app closed. The next 60 are scheduled at a time and topped up whenever the app is opened.

## Android and iOS apps

`android/` and `ios/` are Capacitor 9 projects that wrap the same build. The **Native apps** workflow builds an installable Android debug APK on every change (download it from the run's *Artifacts*) and, on demand, compiles the iOS app. Install steps are in **[docs/native-apps.md](docs/native-apps.md)**. The **Release to stores** workflow signs both apps and uploads them to Google Play and App Store Connect (TestFlight): setup in **[docs/store-release.md](docs/store-release.md)**, store texts and privacy answers in [docs/store-listing.md](docs/store-listing.md), screenshots in `store/`.

## Glossary

The book icon in the top bar opens a searchable glossary of 50+ terms: tides (spring and neap, datum, LAT, surge), waves and surf (swell, period, offshore wind), wind and weather, sun and moon, fishing, safety (rip currents, getting cut off) and the app's own ratings. Words with a dotted underline anywhere in the app open their entry.

## iPhone

The app is set up to run as a Home Screen app on iPhone: PNG icons, full-screen launch, notch and home-bar safe areas, no zoom on input focus, offline start, and storage kept between launches. Before relying on it, go through [docs/iphone-test.md](docs/iphone-test.md) on the phone. **Settings → This device** shows what the phone supports.

On iPhone, notifications work only from the Home Screen app (iOS 16.4+) and only while it is open. iOS allows background alerts for web apps only through a push server, which this app doesn't have. Calendar export (`.ics` with alarms) is the dependable way to be reminded.

## Development

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # 37 unit tests: time zones, harmonic analysis, extremes, ratings, windows, astronomy,
                   # reminders, offline cache, 15-day outlook, surf, fishing, shore geometry, native ids
npm run typecheck  # TypeScript, strict
npm run build      # production build in dist/
NODE_USE_ENV_PROXY=1 npx vite-node scripts/validate-model.ts   # model vs NOAA comparison (needs network)
node scripts/fetch-noaa-stations.mjs                           # refresh the NOAA station list
node scripts/make-icons.cjs                                    # re-render PNG app icons from the SVGs (needs Playwright)

# Native apps (Capacitor CLI needs Node 24+)
npm run build && npx cap sync   # copy the build into android/ and ios/
npx cap open android            # Android Studio
npx cap open ios                # Xcode (Mac only)
```

## Deployment

`.github/workflows/pages.yml` runs on every push to `main`: it installs, runs the tests, builds, and publishes `dist/` to GitHub Pages at **https://u6517125897-hue.github.io/Notic/**.

The build job passes; the deploy job fails until Pages is switched on:

1. Repository **Settings → Pages → Build and deployment → Source: GitHub Actions**.
2. Re-run the latest "Deploy to GitHub Pages" run (Actions tab), or push to `main`.

The repository is private. GitHub Pages for private repositories needs a paid plan (Pro, Team or Enterprise). Alternatives: make the repository public, or host `dist/` on Netlify, Vercel or Cloudflare Pages (build command `npm run build`, output folder `dist`). The app uses relative paths, so it works at a domain root or under a sub-path.

Open-Meteo is free for non-commercial use only. A paid or public release needs an Open-Meteo commercial plan, or another weather and marine provider.

## Attribution

Tide predictions and observations: NOAA CO-OPS. Sea level, waves and weather: Open-Meteo (CC BY 4.0). Map: © OpenStreetMap contributors, © CARTO. Typefaces: Jost and Cormorant Garamond (SIL OFL). Sun and moon algorithms adapted from SunCalc (BSD-2-Clause).
