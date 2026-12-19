# Earning money and switching to a business

*Researched 19 December 2026. Figures come mostly from third-party guides and benchmark
sites; check the official pages before deciding.*

## The short version

1. **You don't need a company to earn money.** Individual Apple and Google accounts can
   show ads and sell subscriptions. A company matters for liability, taxes and showing a
   company name as the seller, not for permission.
2. **Earning anything makes the app commercial.** Open-Meteo's paid plan (about $29 a
   month) then becomes required, so the app must earn more than that before it profits.
3. **Ads pay little in a tide app.** People open it briefly, a few times a day. Expect
   roughly $1 to $5 a month per 100 daily users (estimate below), and ads clash with the
   "luxury, ad-free" brand.
4. **A premium tier usually fits this kind of app better:** a free app plus an optional
   subscription or one-time unlock. The stores keep 15% under their small-business terms.
5. **Suggested order:** publish free as a personal project, watch the daily-user numbers in
   App Store Connect and Play Console, and decide once you have a few thousand regular users.

## Option A: ads (Google AdMob)

**What it takes**
- An AdMob account, with an ad unit per format and platform.
- The plugin `@capacitor-community/admob` (version 9.1.0 supports Capacitor 9, checked on npm).
- **Consent:** users in the EU, EEA and UK must see a consent form (Google's UMP). Without
  consent, AdMob serves them no ads.
- **iPhone:** Apple's App Tracking Transparency prompt for personalised ads.
- An `app-ads.txt` file on the website listed in your store pages.
- **Updated privacy disclosures:** the privacy policy, Apple's App Privacy answers and Google's Data safety
  form. They change from "no data collected" to device identifiers, usage data and approximate
  location shared with Google for advertising. The stores show a "Contains ads" label.
- **Wording changes:** remove "No ads" from the store texts, the privacy policy and Settings.

**What it pays (rough)**

| Format | eCPM, rich countries | Notes |
|---|---|---|
| Banner | $0.30–1.50 | Much lower in North Africa and many other regions |
| Interstitial (full screen) | $4–14 | Annoying in a quick-glance app |
| Rewarded (opt-in video) | $10–25 | E.g. "watch an ad to unlock the 35-day table today" |

Example: 1,000 daily users, 3 banners and 1 interstitial each per day, European
rates: 3 × $0.50 + 1 × $5 ≈ $6.50 a day, about $200 a month. Subtract Open-Meteo ($29), and
the result is far lower with mostly Moroccan users. Treat these as orders of magnitude.

## Option B: premium tier (subscription or one-time unlock)

**Fits the brand:** the free app stays ad-free. Premium could add the 35-day tables, unlimited
places and reminders, surf and fishing views, and later widgets.

- Store commission: **15%** under Apple's Small Business Program (enrol; up to $1M a year)
  and Google Play's 15% for subscriptions.
- **Plugin:** `@revenuecat/purchases-capacitor` (supports Capacitor 8 and later, checked on npm).
  RevenueCat handles receipts, restoring purchases and the "is this user premium" check on both
  stores, so no server of your own is needed.
- **Store setup:** Apple's *Paid Apps Agreement* with bank and tax details; a Google payments
  (merchant) profile; then the products in each console.
- A tip jar ("Support the app") is the lightest version: one-time purchases, no locked features.

## Switching to a business

**Apple:** in developer.apple.com → *Membership details*, choose *Switch to organization
membership*.
- You must be the company's founder or co-founder.
- You need a registered legal entity with a **D-U-N-S number** (free through Apple's D-U-N-S lookup).
  Trade names and DBAs are not accepted.
- Apple may ask for company documents.
- Apps, reviews and TestFlight stay with the account.

**Google:** in Play Console, look for *Change account type* (Developer account → About you).
- It requires an organisation payments profile and a verified company website.
- If the option isn't offered, create an organisation account and use *App transfer*: ratings
  and reviews move with the app.
- Organisation accounts skip the 12-testers-for-14-days rule.

**Also budget for:**
- Open-Meteo Standard, about $29 a month.
- The CARTO map stays free up to 1 million tile requests a month with a (free) key.
- Company registration and accounting costs in your country.

## Sources

- AdMob plugin and consent: [capacitor-community/admob](https://github.com/capacitor-community/admob),
  [consent docs](https://github.com/capacitor-community/admob/blob/main/docs/consent.md),
  [Google: disclose to EEA users](https://developers.google.com/admob/android/privacy/gdpr)
- eCPM benchmarks: [revenuelab.fyi](https://www.revenuelab.fyi/blog/admob-ecpm-benchmarks-2026),
  [metacto](https://www.metacto.com/blogs/admob-cost-guide-integration-setup-and-maintenance-expenses),
  [appadrevenue](https://www.appadrevenue.com/guides/how-much-do-mobile-ads-pay)
- Commission: [RevenueCat on App Store fees](https://www.revenuecat.com/blog/engineering/small-business-program),
  [Adapty: Small Business Program](https://adapty.io/blog/app-store-small-business-program/)
- Apple account switch: [LetsDeployIt](https://letsdeploy.it/blog/apple-developer-account-individual-to-organization),
  [developer-company.com](https://www.developer-company.com/en/blog/apple-developer-individual-to-organization/)
- Google account type: [Play Console Help](https://support.google.com/googleplay/android-developer/answer/16260648?hl=en),
  [TesterBee on app transfer](https://testerbee.com/blog/google-play-developer-account-transfer)
- Open-Meteo pricing: [openapipricing.com](https://openapipricing.com/blog/weather/open-meteo);
  CARTO terms: [carto.com/legal/basemap-terms](https://carto.com/legal/basemap-terms/)
