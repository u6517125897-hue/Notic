# Luxury Marine: project summary

*Status as of 18 December 2026: pull request #2 merged; Android and iOS apps added on branch `claude/quirky-gates-4q3syj`.*

## In one paragraph

Luxury Marine is an ad-free tide and coastal planning app that answers one question: **when is the next low tide, how long does the water stay low, and when does it come back?** Around that it plans the best days and hours to be on the shore, and forecasts surf and fishing conditions. It shows wind, waves and weather, charts the trends, and explains sea terms in a built-in glossary. It is a web app that installs on an iPhone or Android Home Screen and works offline, and the same code is packaged as Android and iOS apps. It uses only real forecast data: it labels its confidence, and it never fills gaps with invented values.

## Where things stand

| Area | State |
|---|---|
| Features | Complete for a first test release (see below) |
| Code | On `main`: PR #1 first release, PR #2 iPhone readiness, outlook, charts, surf, fishing, glossary |
| Quality | Strict TypeScript, clean; 37 unit tests passing; production build passing locally and in GitHub Actions |
| Hosting | **Not live.** The deploy step fails because GitHub Pages is not enabled on the repository |
| iPhone (web) | Prepared and tested on an emulated iPhone 13; not yet tested on a real phone |
| Native apps | Android and iOS projects (Capacitor 9). Android APK built in GitHub Actions; iOS needs a Mac to sign and install. See [docs/native-apps.md](docs/native-apps.md) |

## What the app does

### Overview: the answer at a glance
- A search field at the top, and Agadir shown by default on first launch.
- The watch: a traditional 12-hour clock with a compass (north up, the wind arrow), a tide gauge and tonight's moon. Coloured rings round the edge show low water, fishing periods and daylight for the next 12 hours, with a key explaining each mark.
- A slider moves the dial through the day; seven day buttons move it through the week, each with that day's low water by daylight.
- Next low tide: time, height, countdown, and how long the water stays near its lowest.
- Interactive 30-hour tide graph.
- The next 15 days as rated bars.
- Today's best surf session and fishing time.
- Conditions now.

### Tides
- Tide graph for any day; drag across it to read the level at any time.
- High and low waters with durations.
- Overlays: measured water level (NOAA sensors) and modelled sea level including weather.

### Planner
- **15-day outlook:** each day rated Great, Good, Fair or Poor from its best low-tide outing and that day's weather, wind and waves. The three best days are marked.
- **Low tide planner:** calendar or list over 7, 14 or 30 days. You can compare up to four dates side by side.
- **Best coastal windows:** for a 1–4 hour stay, the arrival time that keeps the water lowest, with hazards. You can set a reminder or export it to your calendar.

### Marine
- **Forecast:** hourly wind, waves, swell and weather; sun and moon; solunar periods.
- **Charts:** nine charts over 3, 7, 16 or 35 days, each with a tooltip and a table view:
  - tidal range by day with moon phases;
  - lowest tide each day;
  - weather effect on sea level;
  - wind and gusts; waves and swell; swell period;
  - air and sea temperature; rain; pressure.
- **Surf:** hourly 0–10 rating for beginner, intermediate or advanced surfers, from wave size, swell period and wind relative to the beach. Gives the best session each day.
- **Fishing:** hourly 0–10 rating from solunar periods, dawn and dusk, tidal flow, the rising tide, moon phase and pressure trend. Gives the best one or two times each day.

### Locations
- Search places and 3,502 NOAA stations; use the current location or pick any point on the map.
- Favourites, recent beaches, and side-by-side comparison.
- Per-beach tide source, time calibration and beach orientation.

### Across the app
- **Glossary:** 54 plain-language entries covering tides, waves and surf, weather, sun and moon, fishing, safety and the app's own ratings. Dotted-underlined words link to their entry.
- **Reminders:**
  - Types: before each low tide, tomorrow's low tide, exceptional lows, and a chosen date.
  - Delivery: notifications, or calendar export (`.ics` with alarms), which works even when the app is closed.
- **Works offline:** opens without a connection and shows the last saved forecast, with its date.
- **This device panel:** Settings → This device shows what the phone supports.

## Where the data comes from

| Data | Source | Reach | Note |
|---|---|---|---|
| Official tides, USA | NOAA CO-OPS | Years | Public domain; measured levels at 239 stations |
| Tides anywhere else | Open-Meteo sea-level model, extended by harmonic analysis on the phone | 35 days | Free for non-commercial use |
| Wind and weather | Open-Meteo Forecast | 16 days | Same licence |
| Waves and swell | Open-Meteo Marine | About 10 days | Same licence |
| Optional global tides | WorldTides, Stormglass | Up to 1 year / 10 days | Need the user's own key; not yet tested |
| Sun, moon, solunar | Calculated on the device | Any date | |

### How accurate it is
- **Model tides vs official tables:** at four US stations, model low tides came 41–98 minutes early, but consistently, within about ±6 to ±18 minutes. Calibrating once against an official table removes most of the error.
- **Agadir:** uses the model, labelled "medium confidence".
- **Surf ratings:** based on a wave model of the open sea a few kilometres out. Sheltered bays such as Agadir's city beach will see smaller surf than shown.
- **Fishing ratings:** traditional anglers' rules of thumb, not a measurement of fish.

## How it was built

- **Stack:** React 18, TypeScript (strict) and Vite 5, as an installable web app with a service worker, wrapped as Android and iOS apps with Capacitor 9.
- **Libraries:**
  - Zustand for state, saved on the device;
  - IndexedDB to cache forecasts;
  - Leaflet for the map;
  - offline time-zone lookup.
- **Fonts:** Jost for text and figures (one step bolder than usual, for reading in sunlight); Cormorant Garamond for the clock numerals and the main headline.
- **Palette (Chefchaouen):**
  - backgrounds: chalk blue #DDEBF7 page, white #FFFFFF cards;
  - ink: indigo #121C52, secondary text #2F3B68 and #3A4675;
  - accents: blue #2563B8 (actions, selected tab), gold #C98612 (sun), teal #23907F (fishing), light blue #8FC0F2 (low water).
- **Modular data sources:** each source is one module that returns the same tide format. A new source, for example a licensed official table, plugs in without other changes.
- **Size:** about 6,600 lines of application code and 390 lines of tests; the production build is 1.4 MB, including fonts and the station list.

### Timeline

| Step | What changed |
|---|---|
| PR #1 (merged) | First release: Overview, Tides, Planner, Marine, Locations; NOAA and Open-Meteo sources; harmonic analysis; reminders; installable web app |
| iPhone readiness | Home Screen icons, safe areas, no zoom on input, offline start, iPhone notification guidance, This device panel, test checklist |
| 15-day outlook | Day ratings in Planner and on Overview |
| Agadir | Became the first suggested beach |
| Analysis and activities | Charts view, Surf and Fishing views, glossary, Overview surf and fishing card |
| PR #2 (merged) | All of the above |
| Native apps | Capacitor Android and iOS projects, app icons and splash, alerts delivered by the phone with the app closed, share-sheet calendar export, Android back button, CI build of the APK |
| Redesign | Racing green and gold palette, Instrument Serif, rounder shapes; the binnacle dial on Overview with a time slider and day strip; new icon and splash colours |
| Chefchaouen redesign | Light chalk-blue theme with bolder, darker text; the Overview watch with compass, tide gauge and moon; search on Overview and Agadir by default; moon card and solunar periods on Fishing; time between waves and wave size drawings on Surf; new glossary words |
| Store release | Signed builds and uploads to Play and TestFlight from GitHub Actions, privacy policy (also in Settings), store texts, screenshots; fixed small-phone layout (page wider than the screen on Tides and Locations) |

### Problems found and fixed along the way
- **Network:** the build environment blocked the tide and weather services until a network allowance was added.
- **Time zone:** a daily rate limit on a public weather service made the time zone fall back to UTC. It is now looked up offline.
- **Tide wording:** "Tide turns" pointed to the wrong low tide while the water was rising.
- **Wind direction:** a direction calculation swapped offshore and onshore wind. A unit test caught it before release.
- **Surf sessions:** a session could stretch over a whole calm day. It is now capped at 4 hours around the best hour, with a note when conditions stay similar.
- **Saved forecasts:** an old saved forecast could be re-saved with a fresh date. The fallback now keeps the original date.

## What you need to do

1. **Put the app online.** Repository Settings → Pages → Source: **GitHub Actions**, then re-run the failed deploy.
   - Pages on a private repository needs a paid GitHub plan.
   - Otherwise make the repository public, or host on Netlify, Vercel or Cloudflare Pages.
   - The address will be https://u6517125897-hue.github.io/Notic/.
2. **Test on your iPhone** with [docs/iphone-test.md](docs/iphone-test.md): Safari, Add to Home Screen, notifications, calendar, offline.
   - **Android app:** install the APK from GitHub Actions (steps in [docs/native-apps.md](docs/native-apps.md)).
   - **iPhone app:** needs a Mac with Xcode; a free Apple ID works for 7 days at a time, US$99/year for TestFlight and the App Store.
   - **Publish:** follow [docs/store-release.md](docs/store-release.md): fill in the privacy policy, create the app in both stores, add the signing keys as GitHub secrets, run *Release to stores*.
3. **Calibrate Agadir:** compare one low tide with an official table (port authority or SHOM), then use Locations → Agadir → Calibrate.
4. **Set the beach direction:** in Marine → Surf → Beach faces. Agadir's main beach probably faces west or south-west, not the estimated north-west.
5. **Check the licence before any commercial release:** Open-Meteo is free for non-commercial use only.

## Known limits

- **iPhone alerts (web version):** web notifications fire only while the Home Screen app is open. The iOS app does not have this limit.
- **iOS app:** compiled in CI but not yet run on a device; building and installing it needs a Mac.
- **Map tiles:** not checked in testing; the test environment could not load them.
- **WorldTides and Stormglass:** written but untested; they need keys.
- **Official tables:** no official tide table outside the USA without a licensed source.

## Possible next steps

- Licensed official tide tables for Morocco and Europe (for example SHOM).
- Surf spot presets with known orientation, such as Taghazout, Anza and Imsouane.
- An Arabic or French interface.
- First store release (the release workflow, listing texts, privacy policy and screenshots are ready; the accounts setup is yours).
