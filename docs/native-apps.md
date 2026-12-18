# Android and iPhone apps

The same web app runs inside native Android and iOS apps built with
[Capacitor](https://capacitorjs.com). The `android/` and `ios/` folders are
ordinary Android Studio and Xcode projects; `npx cap sync` copies the latest web
build (`dist/`) into them.

What the apps add over the web version:

| | Web / Home Screen app | Android and iOS apps |
|---|---|---|
| Tide alerts with the app closed | No on iPhone; partly on Android Chrome | Yes, scheduled with the phone's own notification system |
| Calendar export | Downloads a .ics file | Opens the share sheet with the .ics file |
| Android back button | Browser back | Closes a sheet, then steps back, then leaves the app |
| Offline | After the first visit (service worker) | Built in |
| Saved data cleared by Safari after 7 days unused | Possible in a Safari tab | Never |

Alerts: the app hands the phone the next 60 alerts (iOS allows 64 per app).
Each time the app is opened it recomputes them from the newest forecast, so open
it now and then if you rely on alerts more than a few weeks ahead.

## Android

### Install the test build (no computer needed)

1. On GitHub, open **Actions → Native apps**, pick the latest green run, and
   download **luxury-marine-android-debug** under *Artifacts* (a .zip).
2. Unzip it on the phone (or on a computer and send `app-debug.apk` to the phone).
3. Open `app-debug.apk`. Android asks to allow installs from that app
   (Files or Chrome): allow it, then **Install**.
4. Open **Tides**. Allow notifications when you create a reminder, and location
   when you tap *Use my location*.

For alerts on time, Android 14 and later may also need *Alarms & reminders*
allowed: **Settings → Apps → Tides → Alarms & reminders**. Without it, alerts
can arrive a few minutes late.

A debug build is for testing: it is signed with a throwaway key, so a later
Play Store version will not install over it (uninstall it first).

### Build it yourself

Needs Node 24, JDK 21 and Android Studio.

```bash
npm ci
npm run build
npx cap sync android
npx cap open android      # then Run ▶ with a phone plugged in (USB debugging on)
# or, without Android Studio's UI:
cd android && ./gradlew assembleDebug   # → app/build/outputs/apk/debug/app-debug.apk
```

### Google Play

1. A Google Play developer account (one-time US$25).
2. Change `appId` in `capacitor.config.ts` (and `applicationId`/`namespace` in
   `android/app/build.gradle`) to a domain you own. It cannot change after the
   first upload.
3. Create an upload key and build a signed bundle: Android Studio →
   *Build → Generate Signed App Bundle*. Keep the key safe.
4. Upload the `.aab` to an *Internal testing* track first.

Play asks for a privacy policy and a *Data safety* form. The app sends the
coordinates of saved places to the forecast services (Open-Meteo, NOAA and,
if you add keys, WorldTides or Stormglass) and collects nothing else.

## iPhone

Apple only builds iOS apps on a Mac, and only installs them through Xcode,
TestFlight or the App Store. This cloud workspace cannot sign or install one;
the *Native apps* workflow checks that the project compiles.

### Run it on your own iPhone (free)

Needs a Mac with Xcode 26 or later, Node 24 and an Apple ID.

```bash
npm ci
npm run build
npx cap sync ios
npx cap open ios
```

In Xcode:

1. Select the **App** target → *Signing & Capabilities* → *Team*: add your
   Apple ID and pick *(Personal Team)*. If Xcode says the bundle identifier is
   taken, change it (for example `com.yourname.tides`).
2. Plug in the iPhone, choose it as the run destination and press **Run ▶**.
3. On the iPhone: *Settings → General → VPN & Device Management*, trust your
   developer profile. Also turn on *Settings → Privacy & Security → Developer
   Mode* when asked.

With a free Apple ID the app stops opening after 7 days; run it from Xcode again.

### TestFlight and the App Store

An Apple Developer Program membership (US$99 a year) removes the 7-day limit,
lets you invite testers through TestFlight and publish on the App Store.
In Xcode: *Product → Archive → Distribute App → App Store Connect*.

App Store review needs a privacy policy URL and the *App Privacy* answers (as
for Play above). `ITSAppUsesNonExemptEncryption` is already set to `NO` (the
app only uses standard HTTPS).

## Changing things

- **Web code** (`src/`): `npm run build && npx cap sync`, then run again.
- **Icons and splash**: edit the glyph in `scripts/make-native-assets.cjs`, then
  `node scripts/make-native-assets.cjs && npx capacitor-assets generate --android --ios --iconBackgroundColor '#071521' --iconBackgroundColorDark '#071521' --splashBackgroundColor '#071521' --splashBackgroundColorDark '#071521'`.
- **Name under the icon**: `android/app/src/main/res/values/strings.xml`
  (`app_name`) and `CFBundleDisplayName` in `ios/App/App/Info.plist`.
- **Version**: `versionCode`/`versionName` in `android/app/build.gradle`;
  *Version* and *Build* of the App target in Xcode. Raise both for every store upload.
- **Plugins**: after adding a `@capacitor/*` package, run `npx cap sync`.

The Capacitor command-line tool needs Node 24 or later.
