export type RepeatMode = 'one' | 'playlist' | 'off';

export type AmbientSoundId = 'rain' | 'storm' | 'ocean' | 'fireplace' | 'vinyl' | 'wind';

export type DiscStyle = 'vinyl' | 'gif';

/** Duration in minutes for the sleep timer, or null for unlimited playback. */
export type TimerMinutes = 15 | 30 | 60 | 120 | null;

export interface TrackMeta {
  id: string;
  title: string;
  artist: string;
  duration: number;
  size: number;
  mimeType: string;
  fileName: string;
  addedAt: number;
  hasCover?: boolean;
  sourceUrl?: string;
  youtubeId?: string;
  nativePath?: string;
  opfsPath?: string;
}

export interface TrackRecord extends TrackMeta {
  blob?: Blob;
  coverBlob?: Blob | null;
}

export interface PlaylistRecord {
  id: string;
  name: string;
  trackIds: string[];
  createdAt: number;
  updatedAt: number;
}

export interface PlayerSettings {
  lastTrackId: string | null;
  lastPlaylistId: string | null;
  repeatMode: RepeatMode;
  volume: number;
  muted: boolean;
  lastPosition: number;
  rainVolume: number;
  ambientSound?: AmbientSoundId;
  discStyle?: DiscStyle;
  playbackRate: number;
}

export interface StorageStats {
  usage: number;
  quota: number;
}
