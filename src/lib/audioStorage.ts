import { Capacitor } from '@capacitor/core';
import { Directory, Filesystem } from '@capacitor/filesystem';

const NATIVE_DIR = 'loop-tracks';
const OPFS_DIR = 'loop-tracks';
// Must be divisible by 3 so every base64 chunk has zero mid-file '=' padding when appended
const CHUNK_BYTES = 512 * 1023;
const WHOLE_READ_FALLBACK_LIMIT = 35 * 1024 * 1024;

export interface PersistedAudioLocation {
  nativePath?: string;
  opfsPath?: string;
}

function getSafeExtension(fileName: string, mimeType: string): string {
  const match = /\.([a-z0-9]{2,5})$/i.exec(fileName || '');
  if (match) return match[1].toLowerCase();
  const lower = (mimeType || '').toLowerCase();
  if (lower.includes('mp4') || lower.includes('m4a')) return 'm4a';
  if (lower.includes('wav')) return 'wav';
  if (lower.includes('ogg')) return 'ogg';
  if (lower.includes('opus')) return 'opus';
  if (lower.includes('flac')) return 'flac';
  if (lower.includes('webm')) return 'webm';
  if (lower.includes('aac')) return 'aac';
  if (lower.includes('video/')) return 'mp4';
  return 'mp3';
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    const slice = bytes.subarray(i, i + step);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

export function isNativeAndroidOrIOS(): boolean {
  return Capacitor.isNativePlatform();
}

export function supportsOPFS(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    Boolean(navigator.storage) &&
    typeof navigator.storage.getDirectory === 'function'
  );
}

async function writeNativeFromBytes(relativePath: string, bytes: Uint8Array): Promise<void> {
  let offset = 0;
  let isFirstChunk = true;

  while (offset < bytes.length) {
    const end = Math.min(offset + CHUNK_BYTES, bytes.length);
    const base64 = uint8ToBase64(bytes.subarray(offset, end));

    if (isFirstChunk) {
      await Filesystem.writeFile({
        path: relativePath,
        data: base64,
        directory: Directory.Data,
        recursive: true,
      });
      isFirstChunk = false;
    } else {
      await Filesystem.appendFile({
        path: relativePath,
        data: base64,
        directory: Directory.Data,
      });
    }
    offset = end;
  }
}

/**
 * Saves an audio/media File permanently to disk using small chunks (~512 KB RAM peak):
 * - On Capacitor Android/iOS APK: private app storage (`Directory.Data/loop-tracks/...`),
 *   which survives app close, swipe-away, cache clear, and phone reboot with zero permissions.
 * - On Web/PWA: Origin Private File System (OPFS) streamed directly to disk.
 */
export async function saveAudioFilePermanently(
  trackId: string,
  file: File,
  mimeType: string
): Promise<PersistedAudioLocation> {
  const ext = getSafeExtension(file.name, mimeType);
  const fileName = `${trackId}.${ext}`;

  if (isNativeAndroidOrIOS()) {
    const relativePath = `${NATIVE_DIR}/${fileName}`;
    try {
      let wroteFromSlices = false;
      try {
        if (file.size <= 0) {
          throw new Error('Selected file is empty (0 bytes).');
        }
        let offset = 0;
        let isFirstChunk = true;

        while (offset < file.size) {
          const end = Math.min(offset + CHUNK_BYTES, file.size);
          const buf = await file.slice(offset, end).arrayBuffer();
          const base64 = uint8ToBase64(new Uint8Array(buf));

          if (isFirstChunk) {
            await Filesystem.writeFile({
              path: relativePath,
              data: base64,
              directory: Directory.Data,
              recursive: true,
            });
            isFirstChunk = false;
          } else {
            await Filesystem.appendFile({
              path: relativePath,
              data: base64,
              directory: Directory.Data,
            });
          }
          offset = end;
        }
        wroteFromSlices = true;
      } catch (sliceErr) {
        // Some Android content:// URIs reject random slicing; retry once via sequential read
        if (file.size > 0 && file.size <= WHOLE_READ_FALLBACK_LIMIT) {
          const fullBuf = await file.arrayBuffer();
          await writeNativeFromBytes(relativePath, new Uint8Array(fullBuf));
          wroteFromSlices = true;
        } else {
          throw sliceErr;
        }
      }

      if (!wroteFromSlices) {
        throw new Error('Could not write song bytes to app storage.');
      }

      // Verify the file exists and is non-empty on disk before returning
      const stat = await Filesystem.stat({
        path: relativePath,
        directory: Directory.Data,
      });
      if (!stat || stat.size === 0) {
        throw new Error('Saved file ended up empty.');
      }

      return { nativePath: relativePath };
    } catch (err) {
      try {
        await Filesystem.deleteFile({ path: relativePath, directory: Directory.Data });
      } catch {
        // Ignore cleanup errors
      }
      const detail = err instanceof Error && err.message ? ` (${err.message})` : '';
      throw new Error(`Could not copy song into private app storage${detail}.`);
    }
  }

  if (supportsOPFS()) {
    const root = await navigator.storage.getDirectory();
    const dir = await root.getDirectoryHandle(OPFS_DIR, { create: true });
    const fileHandle = await dir.getFileHandle(fileName, { create: true });
    const writable = await fileHandle.createWritable();
    try {
      let offset = 0;
      while (offset < file.size) {
        const end = Math.min(offset + CHUNK_BYTES, file.size);
        const buf = await file.slice(offset, end).arrayBuffer();
        await writable.write(buf);
        offset = end;
      }
      await writable.close();
      return { opfsPath: fileName };
    } catch (err) {
      try {
        await writable.abort();
      } catch {
        // Ignore abort errors
      }
      try {
        await dir.removeEntry(fileName);
      } catch {
        // Ignore remove errors
      }
      throw err;
    }
  }

  return {};
}

/**
 * Resolves a permanent native file path to a playable WebView URL (`_capacitor_file_`).
 * Returns null if the file no longer exists on disk.
 */
export async function resolveNativeAudioUrl(nativePath: string): Promise<string | null> {
  if (!isNativeAndroidOrIOS() || !nativePath) return null;
  try {
    const stat = await Filesystem.stat({
      path: nativePath,
      directory: Directory.Data,
    });
    if (!stat || stat.size === 0) return null;
    const { uri } = await Filesystem.getUri({
      path: nativePath,
      directory: Directory.Data,
    });
    return Capacitor.convertFileSrc(uri);
  } catch {
    return null;
  }
}

/**
 * Reads an audio File back from OPFS on Web/PWA.
 */
export async function getOPFSAudioFile(opfsPath: string): Promise<File | null> {
  if (!supportsOPFS() || !opfsPath) return null;
  try {
    const root = await navigator.storage.getDirectory();
    const dir = await root.getDirectoryHandle(OPFS_DIR);
    const fileHandle = await dir.getFileHandle(opfsPath);
    return await fileHandle.getFile();
  } catch {
    return null;
  }
}

/**
 * Deletes a persisted audio file from native app storage or OPFS when the user removes a track.
 */
export async function deletePersistedAudioFile(location: PersistedAudioLocation): Promise<void> {
  if (location.nativePath && isNativeAndroidOrIOS()) {
    try {
      await Filesystem.deleteFile({
        path: location.nativePath,
        directory: Directory.Data,
      });
    } catch {
      // File may already be deleted
    }
  }
  if (location.opfsPath && supportsOPFS()) {
    try {
      const root = await navigator.storage.getDirectory();
      const dir = await root.getDirectoryHandle(OPFS_DIR);
      await dir.removeEntry(location.opfsPath);
    } catch {
      // File may already be deleted
    }
  }
}
