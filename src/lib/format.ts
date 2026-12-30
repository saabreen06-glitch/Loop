export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) {
    return '0:00';
  }
  const total = Math.floor(seconds);
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function formatCountdown(msRemaining: number): string {
  if (!Number.isFinite(msRemaining) || msRemaining <= 0) {
    return '0:00';
  }
  return formatTime(Math.ceil(msRemaining / 1000));
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB';
  const units = ['B', 'KB', 'MB', 'GB'];
  let value = bytes;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  return `${value >= 10 || unitIndex === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[unitIndex]}`;
}

/**
 * Cleanly extracts a readable song title and optional artist from an audio filename.
 * Handles common patterns like "Artist - Song Title.mp3" and "my_song_final.mp3".
 */
export function parseAudioFileName(fileName: string): { title: string; artist: string } {
  const withoutExt = fileName.replace(/\.(mp3|m4a|wav|ogg|flac|aac|webm|opus|mp4|mov|m4v|3gp|mkv)$/i, '');
  const cleaned = withoutExt.replace(/_/g, ' ').replace(/\s+/g, ' ').trim();

  const dashParts = cleaned.split(/\s+[-–—]\s+/);
  if (dashParts.length >= 2) {
    const artist = dashParts[0].trim();
    const title = dashParts.slice(1).join(' - ').trim();
    if (artist.length > 0 && title.length > 0) {
      return { title, artist };
    }
  }

  return {
    title: cleaned || 'Untitled Audio',
    artist: 'Local audio',
  };
}

export function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export function getAudioDurationFromBlob(blob: Blob): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const probe = new Audio();
    probe.preload = 'metadata';

    const cleanup = (duration: number) => {
      probe.removeAttribute('src');
      probe.load();
      URL.revokeObjectURL(url);
      resolve(Number.isFinite(duration) && duration > 0 ? duration : 0);
    };

    const timeout = window.setTimeout(() => cleanup(0), 5000);

    probe.addEventListener(
      'loadedmetadata',
      () => {
        window.clearTimeout(timeout);
        cleanup(probe.duration);
      },
      { once: true }
    );

    probe.addEventListener(
      'error',
      () => {
        window.clearTimeout(timeout);
        cleanup(0);
      },
      { once: true }
    );

    probe.src = url;
  });
}
