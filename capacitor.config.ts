import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.loopplayer.app',
  appName: 'Loop',
  webDir: 'dist',
  backgroundColor: '#02050a',
  android: {
    allowMixedContent: false,
    backgroundColor: '#02050a',
  },
  ios: {
    backgroundColor: '#02050a',
  },
  server: {
    androidScheme: 'https',
  },
};

export default config;
