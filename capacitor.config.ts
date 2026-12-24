import type { CapacitorConfig } from '@capacitor/cli';

const LIVE_SITE_URL = 'https://raseedi-app-steel.vercel.app/';

const config: CapacitorConfig = {
  appId: 'com.raseedi.app',
  appName: 'Raseedi / رَصِيدِي',
  webDir: 'dist',
  server: {
    url: LIVE_SITE_URL,
    androidScheme: 'https',
    cleartext: false,
    allowNavigation: ['raseedi-app-steel.vercel.app'],
    errorPath: 'offline.html',
  },
  plugins: {
    SplashScreen: {
      launchAutoHide: false,
      launchShowDuration: 10000,
      backgroundColor: '#F5EFE3',
      androidScaleType: 'CENTER_INSIDE',
      showSpinner: false,
      splashFullScreen: false,
      splashImmersive: false,
    },
  },
};

export default config;
