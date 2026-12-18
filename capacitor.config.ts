import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Native shells for Android and iOS. The web app in dist/ is copied into
 * each native project by `npx cap sync`.
 *
 * appId is the store identifier (reverse domain). It cannot be changed after
 * the app is published on Google Play or the App Store, so replace the
 * placeholder with a domain you own before the first release.
 */
const config: CapacitorConfig = {
  appId: 'app.luxurymarine.tides',
  appName: 'Luxury Marine',
  webDir: 'dist',
  backgroundColor: '#071521',
  android: {
    backgroundColor: '#071521',
  },
  ios: {
    backgroundColor: '#071521',
    contentInset: 'never',
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 600,
      launchAutoHide: true,
      backgroundColor: '#071521',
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
      iconColor: '#D6B779',
    },
  },
};

export default config;
