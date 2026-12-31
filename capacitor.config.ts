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
  plugins: {
    MediaSession: {
      // Keep the Android mediaPlayback foreground service active so Loop isn't killed on screen lock
      foregroundService: 'always',
    },
  },
};

export default config;
