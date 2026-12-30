import type {
  PlayerSettings,
  PlaylistRecord,
  StorageStats,
  TrackMeta,
  TrackRecord,
} from '../types/audio';

const DB_NAME = 'loop_audio_db';
const DB_VERSION = 1;

const TRACKS_STORE = 'tracks';
const PLAYLISTS_STORE = 'playlists';
const META_STORE = 'meta';

let dbPromise: Promise<IDBDatabase> | null = null;

function openDatabase(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this browser.'));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(TRACKS_STORE)) {
        const trackStore = db.createObjectStore(TRACKS_STORE, { keyPath: 'id' });
        trackStore.createIndex('addedAt', 'addedAt', { unique: false });
      }
      if (!db.objectStoreNames.contains(PLAYLISTS_STORE)) {
        db.createObjectStore(PLAYLISTS_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(META_STORE)) {
        db.createObjectStore(META_STORE, { keyPath: 'key' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      dbPromise = null;
      reject(request.error || new Error('Could not open local audio storage.'));
    };
  });

  return dbPromise;
}

function wrapRequest<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Storage operation failed.'));
  });
}

export async function saveTrack(track: TrackRecord): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(TRACKS_STORE, 'readwrite');
    const store = tx.objectStore(TRACKS_STORE);
    store.put(track);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed to save audio file.'));
    tx.onabort = () => reject(tx.error || new Error('Storage transaction aborted.'));
  });
}

/**
 * Fetches track metadata via a cursor without pulling large audio blobs into memory all at once.
 * Note: browsers return full record on cursor.value, so we strip blob references immediately
 * so React state stays feather-light even with large local libraries.
 */
export async function getAllTrackMeta(): Promise<TrackMeta[]> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(TRACKS_STORE, 'readonly');
    const store = tx.objectStore(TRACKS_STORE);
    const items: TrackMeta[] = [];

    const req = store.openCursor();
    req.onsuccess = () => {
      const cursor = req.result;
      if (cursor) {
        const record = cursor.value as TrackRecord;
        items.push({
          id: record.id,
          title: record.title,
          artist: record.artist,
          duration: record.duration,
          size: record.size,
          mimeType: record.mimeType,
          fileName: record.fileName,
          addedAt: record.addedAt,
          hasCover: Boolean(record.coverBlob || record.hasCover),
          sourceUrl: record.sourceUrl,
          youtubeId: record.youtubeId,
        });
        cursor.continue();
      } else {
        items.sort((a, b) => a.addedAt - b.addedAt);
        resolve(items);
      }
    };
    req.onerror = () => reject(req.error || new Error('Could not read saved tracks.'));
  });
}

export async function getTrackBlob(id: string): Promise<Blob | null> {
  const db = await openDatabase();
  const tx = db.transaction(TRACKS_STORE, 'readonly');
  const record = (await wrapRequest(
    tx.objectStore(TRACKS_STORE).get(id)
  )) as TrackRecord | undefined;
  return record?.blob ?? null;
}

export async function updateTrackDuration(id: string, duration: number): Promise<void> {
  if (!Number.isFinite(duration) || duration <= 0) return;
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(TRACKS_STORE, 'readwrite');
    const store = tx.objectStore(TRACKS_STORE);
    const getReq = store.get(id);
    getReq.onsuccess = () => {
      const record = getReq.result as TrackRecord | undefined;
      if (!record) return;
      record.duration = duration;
      store.put(record);
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed to update track duration.'));
  });
}

export async function getTrackCoverBlob(id: string): Promise<Blob | null> {
  const db = await openDatabase();
  const tx = db.transaction(TRACKS_STORE, 'readonly');
  const record = (await wrapRequest(
    tx.objectStore(TRACKS_STORE).get(id)
  )) as TrackRecord | undefined;
  return record?.coverBlob ?? null;
}

export async function updateTrackDetails(
  id: string,
  updates: { title: string; artist: string; coverBlob?: Blob | null }
): Promise<boolean> {
  const db = await openDatabase();
  let hasCover = false;
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(TRACKS_STORE, 'readwrite');
    const store = tx.objectStore(TRACKS_STORE);
    const getReq = store.get(id);
    getReq.onsuccess = () => {
      const record = getReq.result as TrackRecord | undefined;
      if (!record) return;
      record.title = updates.title;
      record.artist = updates.artist;
      if (updates.coverBlob === null) {
        record.coverBlob = null;
        record.hasCover = false;
      } else if (updates.coverBlob instanceof Blob) {
        record.coverBlob = updates.coverBlob;
        record.hasCover = true;
      }
      hasCover = Boolean(record.coverBlob);
      store.put(record);
    };
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed to update song details.'));
  });
  return hasCover;
}

export async function deleteTrackRecord(id: string): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(TRACKS_STORE, 'readwrite');
    tx.objectStore(TRACKS_STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed to delete track.'));
  });
}

export async function getPlaylists(): Promise<PlaylistRecord[]> {
  const db = await openDatabase();
  const tx = db.transaction(PLAYLISTS_STORE, 'readonly');
  const all = (await wrapRequest(tx.objectStore(PLAYLISTS_STORE).getAll())) as PlaylistRecord[];
  return all.sort((a, b) => a.createdAt - b.createdAt);
}

export async function savePlaylist(playlist: PlaylistRecord): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(PLAYLISTS_STORE, 'readwrite');
    tx.objectStore(PLAYLISTS_STORE).put(playlist);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed to save playlist.'));
  });
}

export async function deletePlaylistRecord(id: string): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(PLAYLISTS_STORE, 'readwrite');
    tx.objectStore(PLAYLISTS_STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed to delete playlist.'));
  });
}

export async function saveSetting<K extends keyof PlayerSettings>(
  key: K,
  value: PlayerSettings[K]
): Promise<void> {
  try {
    const db = await openDatabase();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(META_STORE, 'readwrite');
      tx.objectStore(META_STORE).put({ key, value });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Non-fatal: player still works in current session even if setting persistence fails
  }
}

export async function getAllSettings(): Promise<Partial<PlayerSettings>> {
  try {
    const db = await openDatabase();
    const tx = db.transaction(META_STORE, 'readonly');
    const rows = (await wrapRequest(tx.objectStore(META_STORE).getAll())) as Array<{
      key: keyof PlayerSettings;
      value: unknown;
    }>;
    const settings: Partial<PlayerSettings> = {};
    for (const row of rows) {
      (settings as Record<string, unknown>)[row.key] = row.value;
    }
    return settings;
  } catch {
    return {};
  }
}

export async function getStorageEstimate(): Promise<StorageStats | null> {
  try {
    if (navigator.storage && typeof navigator.storage.estimate === 'function') {
      const estimate = await navigator.storage.estimate();
      return {
        usage: estimate.usage ?? 0,
        quota: estimate.quota ?? 0,
      };
    }
  } catch {
    // Ignore unsupported browsers
  }
  return null;
}

export function isQuotaError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const err = error as { name?: string; code?: number };
  return (
    err.name === 'QuotaExceededError' ||
    err.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    err.code === 22 ||
    err.code === 1014
  );
}
