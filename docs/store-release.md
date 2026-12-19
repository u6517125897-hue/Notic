# Publishing to the App Store and Google Play

GitHub Actions builds, signs and uploads both apps (`.github/workflows/release.yml`).
You don't need a Mac. You do some one-time setup in each store and add the signing keys
as GitHub secrets. Store texts, privacy answers and screenshots are in
[store-listing.md](store-listing.md) and `store/`.

## 0. Before anything else

1. **App ID.** It is currently `app.luxurymarine.tides`. Both stores tie the app to this ID
   for good. It only has to be unique (no domain ownership is checked). If you want a
   different one, change it in the code *before* step 2.
2. **Privacy policy.** In `public/privacy.html`, replace the two `TO FILL` placeholders
   (publisher name and contact email). The release workflow refuses to run until you do.
   Both stores need a public URL for it: it is included in the web build
   (`/privacy.html`), so it goes live wherever the web app is hosted.
3. **Data licences.** Open-Meteo is free for non-commercial use only, and so are the
   free CARTO map tiles. If the app belongs to a business, or ever earns money (price,
   ads, subscriptions, or promoting a paid service), take Open-Meteo's commercial API plan
   and a CARTO licence (or switch map tiles) before publishing.

## 1. Apple (App Store and TestFlight)

1. **Register the app ID.** On developer.apple.com: *Certificates, IDs & Profiles →
   Identifiers → +* → App IDs → App. Bundle ID: *Explicit*, `app.luxurymarine.tides`.
   No capabilities are needed (local notifications need none).
2. **Create the app record.** On App Store Connect: *Apps → + → New App*. Platform iOS,
   name from store-listing.md, language English, bundle ID from step 1, SKU anything
   (e.g. `tides-001`).
3. **Create an API key for GitHub.** On App Store Connect: *Users and Access →
   Integrations → App Store Connect API → Team Keys → +*. Role: **Admin**, which lets
   Xcode create the distribution certificate in Apple's cloud. Download the `.p8` file
   (Apple offers the download only once). Note the **Key ID** and the **Issuer ID**
   shown above the list.
4. **Find your Team ID.** On developer.apple.com: *Account → Membership details*.
5. **Add GitHub secrets.** In the repository: *Settings → Secrets and variables →
   Actions → New repository secret*:

   | Secret | Value |
   |---|---|
   | `APPLE_TEAM_ID` | the 10-character Team ID |
   | `ASC_KEY_ID` | the Key ID |
   | `ASC_ISSUER_ID` | the Issuer ID (a UUID) |
   | `ASC_KEY_P8` | the whole `.p8` file opened in a text editor, including the `BEGIN`/`END` lines |

6. **Build and upload** (see section 3). After 5 to 30 minutes the build appears in
   App Store Connect → *TestFlight*. Add yourself as an internal tester, install
   **TestFlight** on the iPhone and open the build from there.
7. **Submit.** In the app's App Store page: screenshots from `store/screenshots/iphone-6.9`
   and `store/screenshots/ipad-13`, texts, privacy answers, review notes, choose the
   build, *Add for Review*.

## 2. Google Play

1. **Create the app.** In Play Console: *Create app*. Name, default language, *App*,
   *Free*, accept the declarations.
2. **Create an upload key** on your computer. Java is needed; Android Studio includes it
   (on Windows: `C:\Program Files\Android\Android Studio\jbr\bin\keytool.exe`).

   ```bash
   keytool -genkeypair -v -keystore upload-keystore.jks -alias upload \
     -keyalg RSA -keysize 2048 -validity 10000
   ```

   Choose a strong password. Keep the `.jks` file and password backed up somewhere safe
   (a password manager) and never commit them. Google holds the real app-signing key
   (*Play App Signing*), so a lost upload key can be reset through Play support, but it
   takes days.
3. **Add GitHub secrets.**

   | Secret | Value |
   |---|---|
   | `ANDROID_KEYSTORE_BASE64` | the `.jks` file as base64 (below) |
   | `ANDROID_KEYSTORE_PASSWORD` | the keystore password |
   | `ANDROID_KEY_ALIAS` | `upload` |
   | `ANDROID_KEY_PASSWORD` | the key password (the same one, unless you set two) |

   To get the base64 text:
   macOS: `base64 -i upload-keystore.jks | pbcopy`.
   Linux: `base64 -w0 upload-keystore.jks`.
   Windows PowerShell: `[Convert]::ToBase64String([IO.File]::ReadAllBytes("upload-keystore.jks")) | Set-Clipboard`.
4. **Build** (section 3, platform `android`), then download the
   `android-release-…` artifact from the run. Google requires the **first upload by
   hand**: Play Console → *Test and release → Testing → Internal testing → Create new
   release* → upload `app-release.aab` and accept Play App Signing.
5. **Optional: automatic uploads after the first one.** In Google Cloud Console, create a
   service account and a JSON key for it. In Play Console → *Users and permissions*,
   invite the service account's email with *Release to testing tracks* for this app.
   Save the JSON file's contents as the `PLAY_SERVICE_ACCOUNT_JSON` secret. Later runs then
   upload to the chosen track by themselves.
6. **Store listing.** Texts from store-listing.md; icon `store/play-icon-512.png`; feature
   graphic `store/play-feature-graphic.png`; phone screenshots `store/screenshots/android-phone`;
   *App content*: privacy policy URL, Data safety, ads (none), content rating, target audience.
7. **Testing before production.** Personal developer accounts created after November 2023
   must run a *closed test* with at least 12 testers for 14 days before they can apply
   for production. Organisation accounts can go straight to production.

## 3. Running a release

- **By hand:** *Actions → Release to stores → Run workflow*, choose `both`, `android` or
  `ios`. GitHub only offers this button once the workflow file is on `main`.
- **By tag:** set `"version"` in `package.json` (e.g. `1.0.1`), commit, then push the tag
  `v1.0.1`. Both apps are built and uploaded.

Version numbers: the visible version comes from `package.json`. The build number is the
workflow run number, which always goes up, as both stores require.

While the Play app has never passed review, keep **status = draft**: Google rejects
"completed" releases on a draft app. Afterwards choose `completed` to send a release
straight to its track.

iOS builds run on a macOS runner. On a private repository, its minutes count ten times
against the GitHub Actions allowance (about 10 minutes per release, so ~100 counted minutes).
