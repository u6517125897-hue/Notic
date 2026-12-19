# Publishing to the App Store and Google Play

GitHub Actions builds, signs and uploads both apps (`.github/workflows/release.yml`).
You don't need a Mac. You do some one-time setup in each store and add the signing keys
as GitHub secrets. Store texts, privacy answers and screenshots are in
[store-listing.md](store-listing.md) and `store/`.

## Free personal release: checklist

The plan: publish free under your personal accounts, then decide on business, ads or a
premium tier once there are regular users (see [monetization.md](monetization.md)).

1. **Map key (free).** Request a key at carto.com/basemaps/apikey (it arrives by email, no
   account needed). Save it in GitHub: *Settings → Secrets and variables → Actions →
   Variables → New repository variable*, name `CARTO_KEY`. It is a variable, not a secret,
   because a map key is public by design. Without it, the map shows an "API KEY REQUIRED"
   watermark; the release workflow refuses to run until it is set. For local builds, put
   `VITE_CARTO_KEY=...` in `.env.local`.
2. **Your name and contact email** replace `TO FILL` in `public/privacy.html` and
   `public/support.html`. With personal accounts, both stores show your legal name as the
   seller anyway. Use an address you're happy to publish; a separate one works fine.
3. **Public web address** for the privacy policy (both stores) and the support page
   (Apple). Both files are part of the web build. Free options:
   - make this repository public, so the existing GitHub Pages workflow can publish the
     whole web app: `https://u6517125897-hue.github.io/Notic/privacy.html`;
   - or a small separate public repository with just the two pages on GitHub Pages;
   - or Netlify or Cloudflare Pages connected to this private repository (free accounts),
     which also hosts the web app.
4. **App ID** stays `app.luxurymarine.tides` unless you change it now (see below).
5. **Merge to `main`**, so *Release to stores* can be started from the Actions tab.
6. **Apple** (section 1) and **Google** (section 2): app records, keys, secrets.
7. **First builds:** run *Release to stores*; install from TestFlight on the iPhone; upload
   the first Android bundle by hand and start the closed test.
8. **Google's closed test:** a personal Play account needs 12 testers who stay opted in for
   14 days before you can apply for production. Friends and family with Android phones
   work; they join through a link Play Console gives you.
9. **Submit** to App Review and, after the 14 days, apply for production on Play.

## Before anything else

1. **App ID.** It is currently `app.luxurymarine.tides`. Both stores tie the app to this ID
   for good. It only has to be unique (no domain ownership is checked). If you want a
   different one, change it in the code *before* step 2.
2. **Privacy policy and support page.** Replace the `TO FILL` placeholders (name and contact
   email) in `public/privacy.html` and `public/support.html`. The release workflow refuses
   to run until you do.
3. **Data licences.** Open-Meteo is free for non-commercial use only; CARTO's free key
   covers non-commercial use up to 5 million map tiles a month. A free personal app with
   no ads fits both. Earning money in any way (price, ads, subscriptions, promoting a paid
   service) makes it commercial: see [monetization.md](monetization.md).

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
