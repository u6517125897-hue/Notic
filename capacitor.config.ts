import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Native shells for Android and iOS. The web app in dist/ is copied into
 * each native project by `npx cap sync`.
 *
 * appId is the store identifier (reverse-domain style). It must be unique and
 * cannot change once the app is in Google Play or App Store Connect. To change
 * it, also update applicationId in android/app/build.gradle and
 * PRODUCT_BUNDLE_IDENTIFIER in the iOS project (docs/store-release.md).
 */
const config: CapacitorConfig = {
  appId: 'app.luxurymarine.tides',
  appName: 'Luxury Marine',
  webDir: 'dist',
  backgroundColor: '#0A231C',
  android: {
    backgroundColor: '#0A231C',
  },
  ios: {
    backgroundColor: '#0A231C',
    contentInset: 'never',
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 600,
      launchAutoHide: true,
      backgroundColor: '#0A231C',
      showSpinner: false,
    },
    // Light status-bar text on the navy app. The page draws under the bars
    // (viewport-fit=cover) and pads itself with env(safe-area-inset-*).
    SystemBars: {
      style: 'DARK',
      initialViewportFitValueHint: 'cover',
    },
    LocalNotifications: {
      smallIcon: 'ic_stat_tide',
      iconColor: '#D4B26A',
    },
  },
};

export default config;
