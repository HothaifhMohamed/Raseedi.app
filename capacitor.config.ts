import type { CapacitorConfig } from '@capacitor/cli';

const LIVE_SITE_URL = 'https://raseedi-app-steel.vercel.app/';

const config: CapacitorConfig = {
  appId: 'com.raseedi.app',
  appName: 'Raseedi',
  webDir: 'dist',
  server: {
    url: LIVE_SITE_URL,
    androidScheme: 'https',
    cleartext: false,
    allowNavigation: [
      'raseedi-app-steel.vercel.app',
      'gen-lang-client-0083178756.firebaseapp.com',
      'accounts.google.com',
    ],
    errorPath: 'offline.html',
  },
  android: {
    allowMixedContent: false,
    includePlugins: [
      '@capacitor/app',
      '@capacitor/browser',
      '@capacitor/camera',
      '@capacitor/filesystem',
      '@capacitor/network',
      '@capacitor/share',
      '@capacitor/splash-screen',
    ],
  },
  plugins: {
    SplashScreen: {
      launchAutoHide: true,
      launchShowDuration: 3000,
      launchFadeOutDuration: 200,
      backgroundColor: '#F5EFE3',
      androidScaleType: 'CENTER_INSIDE',
      showSpinner: false,
      splashFullScreen: false,
      splashImmersive: false,
    },
  },
};

export default config;
