import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import {
  MediaSession,
  type MediaImage,
  type MediaSessionAction,
  type MediaSessionPlaybackState,
} from '@capgo/capacitor-media-session';

let notificationPromptAttempted = false;

/**
 * Requests Android 13+ POST_NOTIFICATIONS runtime permission once on native Android
 * so the system allows Loop's mediaPlayback notification bar to appear.
 */
export async function ensureNotificationPermission(): Promise<void> {
  if (notificationPromptAttempted) return;
  if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== 'android') return;

  notificationPromptAttempted = true;
  try {
    const status = await LocalNotifications.checkPermissions();
    if (status.display !== 'granted') {
      await LocalNotifications.requestPermissions();
    }
  } catch {
    // Non-fatal: never block audio playback if permission check fails
  }
}

export function syncMediaMetadata(options: {
  title: string;
  artist: string;
  album: string;
  artworkUrl?: string | null;
}): void {
  const artwork: MediaImage[] = [];

  if (Capacitor.isNativePlatform()) {
    // Native Android HttpURLConnection cannot decode blob: URLs or Capacitor's https://localhost proxy.
    // Only attach public https:// artwork URLs on native so metadata updates remain instant and reliable.
    if (options.artworkUrl && /^https:\/\/(?!localhost\b)/i.test(options.artworkUrl)) {
      artwork.push({ src: options.artworkUrl, sizes: '512x512', type: 'image/jpeg' });
    }
  } else {
    if (options.artworkUrl) {
      artwork.push({ src: options.artworkUrl, sizes: '512x512', type: 'image/jpeg' });
    }
    artwork.push(
      { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
      { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png' }
    );
  }

  void MediaSession.setMetadata({
    title: options.title,
    artist: options.artist,
    album: options.album,
    ...(artwork.length > 0 ? { artwork } : {}),
  }).catch(() => {});
}

export function syncMediaPlaybackState(playbackState: MediaSessionPlaybackState): void {
  void MediaSession.setPlaybackState({ playbackState }).catch(() => {});
}

export function syncMediaPositionState(options: {
  duration: number;
  position: number;
  playbackRate: number;
}): void {
  if (!Number.isFinite(options.duration) || options.duration <= 0) return;
  const safePosition = Math.min(options.duration, Math.max(0, options.position));
  const safeRate = Number.isFinite(options.playbackRate) && options.playbackRate > 0 ? options.playbackRate : 1;
  void MediaSession.setPositionState({
    duration: options.duration,
    position: safePosition,
    playbackRate: safeRate,
  }).catch(() => {});
}

export interface MediaActionHandlers {
  play: () => void;
  pause: () => void;
  stop: () => void;
  previoustrack: () => void;
  nexttrack: () => void;
  seekto: (seekTime: number) => void;
  seekbackward: (offset: number) => void;
  seekforward: (offset: number) => void;
}

export function registerMediaActionHandlers(handlers: MediaActionHandlers): () => void {
  const safeSet = (
    action: MediaSessionAction,
    handler: ((details: { action: MediaSessionAction; seekTime?: number | null }) => void) | null
  ) => {
    try {
      void MediaSession.setActionHandler({ action }, handler).catch(() => {});
    } catch {
      // Ignore unsupported actions
    }
  };

  safeSet('play', () => handlers.play());
  safeSet('pause', () => handlers.pause());
  safeSet('stop', () => handlers.stop());
  safeSet('previoustrack', () => handlers.previoustrack());
  safeSet('nexttrack', () => handlers.nexttrack());
  safeSet('seekto', (details) => {
    if (typeof details?.seekTime === 'number' && Number.isFinite(details.seekTime)) {
      handlers.seekto(details.seekTime);
    }
  });
  safeSet('seekbackward', () => handlers.seekbackward(10));
  safeSet('seekforward', () => handlers.seekforward(10));

  return () => {
    safeSet('play', null);
    safeSet('pause', null);
    safeSet('stop', null);
    safeSet('previoustrack', null);
    safeSet('nexttrack', null);
    safeSet('seekto', null);
    safeSet('seekbackward', null);
    safeSet('seekforward', null);
  };
}
