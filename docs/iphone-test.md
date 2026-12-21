# Testing on iPhone

Use this checklist the first time the app is deployed, before you rely on it.
It takes about 15 minutes. Everything happens on the phone.

## 1. Open it in Safari

1. Open the app address in **Safari**, not in an in-app browser such as Gmail or WhatsApp.
   With GitHub Pages this is `https://u6517125897-hue.github.io/Notic/`.
2. Tap **Agadir, Morocco** (or search for your own beach).
3. Check:
   - [ ] The next low tide shows within a few seconds, with a countdown.
   - [ ] The time in the top bar matches the beach's local time, not just your phone's.
   - [ ] Dragging a finger across the tide graph shows the level and time.
   - [ ] Tapping a search box does **not** zoom the page in.
   - [ ] **Overview → Next 15 days** shows 15 bars with the best days marked by a gold dot. Tapping a bar opens that day's tide curve.
   - [ ] **Marine → Charts**: dragging a finger across a chart shows a tooltip; **Table** switches to numbers.
   - [ ] **Marine → Surf** and **Fishing** each list a best time per day. In Surf, set **Beach faces** for your beach.
   - [ ] The **book icon** opens the glossary; tapping a dotted-underlined word (such as ≈LAT on Overview) opens its entry.
   - [ ] **Planner → 15-day outlook**: each row shows the day's best low tide, the time to be out, weather, wind and waves. Tapping a row opens the details. After about 10 days, waves read "Waves: later" instead of a number.

## 2. Add it to the Home Screen

1. In Safari, tap **Share** (the square with an arrow), then **Add to Home Screen**, then **Add**.
2. Open **Tides** from the Home Screen.
3. Check:
   - [ ] The icon is the gold ring with the sea-glass wave on a dark green background.
   - [ ] It opens full screen, without Safari's address bar.
   - [ ] The top bar sits below the clock and notch, and the bottom tabs sit above the home bar.
   - [ ] Your beach is there again. The Home Screen app keeps its own data, separate from Safari, so add the beach again if needed.

## 3. Notifications (Home Screen app only, iOS 16.4 or later)

1. Tap the **bell**, then **Allow notifications**, and accept the iPhone prompt.
2. Tap **Send a test notification**.
   - [ ] A notification appears.
3. Create a reminder: **Before each low tide**, 30 min.
   - [ ] "Next:" shows the time of the coming alert.

On iPhone these alerts only fire **while the app is open**: iOS lets web apps alert in the background only through a push server, which this app does not use.
For alerts when the app is closed, use the next step.

## 4. Add to calendar (works even when the app is closed)

1. In the bell sheet, tap **Add to calendar** on your reminder. Or in **Planner → Best coastal windows**, tap **Add to calendar** on a window.
2. Check:
   - [ ] iOS offers to add the events to Calendar, or saves a `.ics` file you can open from the Downloads list to add them.
   - [ ] The events are at the right local time, with an alert before each.

If nothing happens here, note whether you were in Safari or the Home Screen app: that tells me which way to fix it.

## 5. Settings → This device

Open **Settings** (the sun icon) and scroll to **This device**. In the Home Screen app it should read:

| Row | Expected |
|---|---|
| Opened from | Home Screen app |
| Notifications | Allowed (after step 3) |
| Background alerts | Calendar only (normal on iPhone) |
| Offline support | Ready |
| Saved data kept | Yes |

Tap **Copy device details** and paste them into your message if anything looks wrong.

## 6. Offline

1. Open a beach you have already viewed, then turn on Airplane Mode.
2. Close and reopen the app.
   - [ ] The app opens and still shows that beach's tides (from the cache), and does not show a blank page.

## Known limits on iPhone

- No background alerts without a push server. Use the calendar.
- Location ("Use my location") asks for permission each time Safari decides to. Searching for the beach always works.
- Safari may clear data of a site that has not been opened for 7 days. The Home Screen app is exempt.
