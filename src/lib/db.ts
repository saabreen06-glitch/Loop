import type {
  PlayerSettings,
  PlaylistRecord,
  StorageStats,
  TrackMeta,
  TrackRecord,
} from '../types/audio';

const DB_NAME = 'loop_audio_db';
const DB_VERSION = 2;

const TRACKS_STORE = 'tracks';
const TRACKS_META_STORE = 'tracks_meta';
const PLAYLISTS_STORE = 'playlists';
const META_STORE = 'meta';

let dbPromise: Promise<IDBDatabase> | null = null;

function toMeta(record: TrackRecord | TrackMeta): TrackMeta {
  const full = record as TrackRecord;
  return {
    id: record.id,
    title: record.title,
    artist: record.artist,
    duration: record.duration || 0,
    size: record.size || 0,
    mimeType: record.mimeType || 'audio/mpeg',
    fileName: record.fileName || record.title,
    addedAt: record.addedAt || Date.now(),
    hasCover: Boolean(full.coverBlob || record.hasCover),
    sourceUrl: record.sourceUrl,
    youtubeId: record.youtubeId,
    nativePath: record.nativePath,
    opfsPath: record.opfsPath,
  };
}

function openDatabase(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this browser.'));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = request.result;
      const tx = request.transaction;

      if (!db.objectStoreNames.contains(TRACKS_STORE)) {
        const trackStore = db.createObjectStore(TRACKS_STORE, { keyPath: 'id' });
        trackStore.createIndex('addedAt', 'addedAt', { unique: false });
      }
      if (!db.objectStoreNames.contains(TRACKS_META_STORE)) {
        const metaStore = db.createObjectStore(TRACKS_META_STORE, { keyPath: 'id' });
        metaStore.createIndex('addedAt', 'addedAt', { unique: false });
      }
      if (!db.objectStoreNames.contains(PLAYLISTS_STORE)) {
        db.createObjectStore(PLAYLISTS_STORE, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(META_STORE)) {
        db.createObjectStore(META_STORE, { keyPath: 'key' });
      }

      // Non-destructive v1 -> v2 migration: copy lightweight track metadata into tracks_meta
      // so listing the library never touches large or stale audio blobs.
      if (event.oldVersion > 0 && event.oldVersion < 2 && tx) {
        try {
          const oldStore = tx.objectStore(TRACKS_STORE);
          const newMetaStore = tx.objectStore(TRACKS_META_STORE);
          const cursorReq = oldStore.openCursor();
          cursorReq.onsuccess = () => {
            const cursor = cursorReq.result;
            if (cursor) {
              try {
                newMetaStore.put(toMeta(cursor.value as TrackRecord));
              } catch {
                // Skip any corrupt legacy record without breaking the rest of the library
              }
              cursor.continue();
            }
          };
        } catch {
          // Keep upgrade moving smoothly
        }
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

/**
 * Always writes lightweight metadata to `tracks_meta` so your library list and playlists
 * survive app restarts even on strict Android WebViews.
 */
export async function saveTrackMeta(meta: TrackMeta): Promise<void> {
  const db = await openDatabase();
  const cleanMeta = toMeta(meta);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(TRACKS_META_STORE, 'readwrite');
    tx.objectStore(TRACKS_META_STORE).put(cleanMeta);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed to save track info.'));
    tx.onabort = () => reject(tx.error || new Error('Track info save aborted.'));
  });
}

/**
 * Saves track metadata to `tracks_meta`, and optionally saves a blob/cover to `tracks`.
 * If saving the blob fails (e.g., quota or Android WebView restriction), metadata is still kept.
 */
export async function saveTrack(track: TrackRecord): Promise<void> {
  await saveTrackMeta(track);

  if (!track.blob && !track.coverBlob) return;

  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(TRACKS_STORE, 'readwrite');
    tx.objectStore(TRACKS_STORE).put(track);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed to save audio file.'));
    tx.onabort = () => reject(tx.error || new Error('Storage transaction aborted.'));
  });
}

/**
 * Reads all track metadata from `tracks_meta` (zero audio blobs touched = instant, never crashes).
 * Falls back gracefully to reading `tracks` if `tracks_meta` is empty from an older install.
 */
export async function getAllTrackMeta(): Promise<TrackMeta[]> {
  const db = await openDatabase();

  const metaRows = await new Promise<TrackMeta[]>((resolve) => {
    try {
      const tx = db.transaction(TRACKS_META_STORE, 'readonly');
      const req = tx.objectStore(TRACKS_META_STORE).getAll();
      req.onsuccess = () => {
        const list = ((req.result as TrackMeta[]) || []).map(toMeta);
        list.sort((a, b) => a.addedAt - b.addedAt);
        resolve(list);
      };
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });

  if (metaRows.length > 0) {
    return metaRows;
  }

  // Legacy fallback: pull metadata one record at a time from `tracks` so a bad blob never hides other songs
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(TRACKS_STORE, 'readonly');
      const store = tx.objectStore(TRACKS_STORE);
      const items: TrackMeta[] = [];

      const req = store.openCursor();
      req.onsuccess = () => {
        const cursor = req.result;
        if (cursor) {
          try {
            items.push(toMeta(cursor.value as TrackRecord));
          } catch {
            // Skip unreadable legacy entry
          }
          cursor.continue();
        } else {
          items.sort((a, b) => a.addedAt - b.addedAt);
          // Best-effort backfill into tracks_meta
          if (items.length > 0) {
            void Promise.allSettled(items.map((m) => saveTrackMeta(m)));
          }
          resolve(items);
        }
      };
      req.onerror = () => resolve(items);
    } catch {
      resolve([]);
    }
  });
}

export async function getTrackBlob(id: string): Promise<Blob | null> {
  try {
    const db = await openDatabase();
    const tx = db.transaction(TRACKS_STORE, 'readonly');
    const record = (await wrapRequest(
      tx.objectStore(TRACKS_STORE).get(id)
    )) as TrackRecord | undefined;
    return record?.blob ?? null;
  } catch {
    return null;
  }
}

export async function updateTrackDuration(id: string, duration: number): Promise<void> {
  if (!Number.isFinite(duration) || duration <= 0) return;
  const db = await openDatabase();
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction([TRACKS_META_STORE, TRACKS_STORE], 'readwrite');
      const metaStore = tx.objectStore(TRACKS_META_STORE);
      const getMeta = metaStore.get(id);
      getMeta.onsuccess = () => {
        const row = getMeta.result as TrackMeta | undefined;
        if (!row) return;
        row.duration = duration;
        metaStore.put(row);
      };
      const trackStore = tx.objectStore(TRACKS_STORE);
      const getTrack = trackStore.get(id);
      getTrack.onsuccess = () => {
        const record = getTrack.result as TrackRecord | undefined;
        if (!record) return;
        record.duration = duration;
        trackStore.put(record);
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function getTrackCoverBlob(id: string): Promise<Blob | null> {
  try {
    const db = await openDatabase();
    const tx = db.transaction(TRACKS_STORE, 'readonly');
    const record = (await wrapRequest(
      tx.objectStore(TRACKS_STORE).get(id)
    )) as TrackRecord | undefined;
    return record?.coverBlob ?? null;
  } catch {
    return null;
  }
}

export async function updateTrackDetails(
  id: string,
  updates: { title: string; artist: string; coverBlob?: Blob | null }
): Promise<boolean> {
  const db = await openDatabase();
  let hasCover = false;
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([TRACKS_META_STORE, TRACKS_STORE], 'readwrite');
    const metaStore = tx.objectStore(TRACKS_META_STORE);
    const trackStore = tx.objectStore(TRACKS_STORE);

    const getMeta = metaStore.get(id);
    getMeta.onsuccess = () => {
      const row = getMeta.result as TrackMeta | undefined;
      if (!row) return;
      row.title = updates.title;
      row.artist = updates.artist;
      if (updates.coverBlob === null) {
        row.hasCover = false;
      } else if (updates.coverBlob instanceof Blob) {
        row.hasCover = true;
      }
      hasCover = Boolean(row.hasCover);
      metaStore.put(row);
    };

    const getTrack = trackStore.get(id);
    getTrack.onsuccess = () => {
      const record = getTrack.result as TrackRecord | undefined;
      if (record) {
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
        trackStore.put(record);
      } else if (updates.coverBlob instanceof Blob) {
        // Track audio lives on native/OPFS disk; create a lightweight cover-only entry in `tracks`
        trackStore.put({
          id,
          title: updates.title,
          artist: updates.artist,
          duration: 0,
          size: 0,
          mimeType: 'audio/mpeg',
          fileName: updates.title,
          addedAt: Date.now(),
          hasCover: true,
          coverBlob: updates.coverBlob,
        } satisfies TrackRecord);
        hasCover = true;
      }
    };

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('Failed to update song details.'));
  });
  return hasCover;
}

export async function deleteTrackRecord(id: string): Promise<void> {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([TRACKS_META_STORE, TRACKS_STORE], 'readwrite');
    tx.objectStore(TRACKS_META_STORE).delete(id);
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
