import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CloudRain,
  Download,
  ListMusic,
  Moon,
  Pause,
  Play,
  Repeat,
  Repeat1,
  RotateCcw,
  SkipBack,
  SkipForward,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  deletePlaylistRecord,
  deleteTrackRecord,
  getAllSettings,
  getAllTrackMeta,
  getPlaylists,
  getStorageEstimate,
  getTrackBlob,
  getTrackCoverBlob,
  isQuotaError,
  savePlaylist,
  saveSetting,
  saveTrack,
  saveTrackMeta,
  updateTrackDetails,
  updateTrackDuration,
} from './lib/db';
import {
  deletePersistedAudioFile,
  getOPFSAudioFile,
  isNativeAndroidOrIOS,
  resolveNativeAudioUrl,
  saveAudioFilePermanently,
} from './lib/audioStorage';
import {
  createId,
  formatCountdown,
  formatTime,
  parseAudioFileName,
} from './lib/format';
import { RainEngine, createRoomReverbImpulse } from './lib/atmosphere';
import type {
  AmbientSoundId,
  DiscStyle,
  PlaylistRecord,
  RepeatMode,
  StorageStats,
  TimerMinutes,
  TrackMeta,
  TrackRecord,
} from './types/audio';
import { VinylDisc } from './components/VinylDisc';
import { TimerSheet } from './components/TimerSheet';
import { PlaylistPanel } from './components/PlaylistPanel';
import { InstallGuideModal } from './components/InstallGuideModal';
import { AtmosphereSheet } from './components/AtmosphereSheet';
import { EditTrackModal } from './components/EditTrackModal';
import { AddMusicSheet } from './components/AddMusicSheet';
import { YouTubeStage, type YouTubeStageHandle } from './components/YouTubeStage';
import { AboutModal } from './components/AboutModal';
import { fetchYouTubeMeta } from './lib/youtube';
import { usePWAInstall } from './hooks/usePWAInstall';
import {
  ensureNotificationPermission,
  registerMediaActionHandlers,
  syncMediaMetadata,
  syncMediaPlaybackState,
  syncMediaPositionState,
} from './lib/mediaSession';

const VINYL_ARTWORK_SRC = '/src/assets/images/still_blue_vinyl_art_1798668204286.jpg';
const CENTER_GIF_SRC = '/055940e5c2d8cf261bf11d4e3eea0da1.gif';
const RAIN_BACKDROP_SRC = '/src/assets/images/rain_window_backdrop_1798668204874.jpg';
const FADE_OUT_MS = 10_000;
const FILE_INPUT_ID = 'loop-file-input';
const FILE_INPUT_ANY_ID = 'loop-file-input-any';

export default function App() {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputAnyRef = useRef<HTMLInputElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const directLoadedTrackIdRef = useRef<string | null>(null);
  const pendingSeekRef = useRef<number | null>(null);
  const shouldAutoPlayRef = useRef(false);
  const pausedByTransientLossRef = useRef(false);
  const manualPauseRef = useRef(true);
  const transientResumeTimerRef = useRef<number | null>(null);
  const duckRestoreTimerRef = useRef<number | null>(null);
  const timerEndRef = useRef<number | null>(null);
  const baseVolumeRef = useRef<number>(0.85);
  const noticeTimeoutRef = useRef<number | null>(null);
  const lastSavedPosRef = useRef<number>(0);
  const lastMediaPosSyncRef = useRef<number>(0);
  const coverUrlRef = useRef<string | null>(null);
  const rainEngineRef = useRef<RainEngine | null>(null);
  const sessionBlobsRef = useRef<Map<string, Blob>>(new Map());
  const ytStageRef = useRef<YouTubeStageHandle | null>(null);
  const reverbNodesRef = useRef<{
    ctx: AudioContext;
    source: MediaElementAudioSourceNode;
    dryGain: GainNode;
    wetGain: GainNode;
    convolver: ConvolverNode;
  } | null>(null);

  const [isBooted, setIsBooted] = useState(false);
  const [tracks, setTracks] = useState<TrackMeta[]>([]);
  const [playlists, setPlaylists] = useState<PlaylistRecord[]>([]);
  const [activePlaylistId, setActivePlaylistId] = useState<string | null>(null);
  const [currentTrackId, setCurrentTrackId] = useState<string | null>(null);
  const [currentCoverUrl, setCurrentCoverUrl] = useState<string | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isSeeking, setIsSeeking] = useState(false);

  const [repeatMode, setRepeatMode] = useState<RepeatMode>('one');
  const [volume, setVolume] = useState(0.85);
  const [muted, setMuted] = useState(false);

  const [rainEnabled, setRainEnabled] = useState(false);
  const [rainVolume, setRainVolume] = useState(0.35);
  const [ambientSound, setAmbientSound] = useState<AmbientSoundId>('rain');
  const [discStyle, setDiscStyle] = useState<DiscStyle>('vinyl');
  const [playbackRate, setPlaybackRate] = useState(1.0);
  const [reverbAmount, setReverbAmount] = useState(0);
  const [loopStart, setLoopStart] = useState<number | null>(null);
  const [loopEnd, setLoopEnd] = useState<number | null>(null);

  const [timerMinutes, setTimerMinutes] = useState<TimerMinutes>(null);
  const [timerRemainingMs, setTimerRemainingMs] = useState<number | null>(null);

  const [isTimerOpen, setIsTimerOpen] = useState(false);
  const [isAtmosphereOpen, setIsAtmosphereOpen] = useState(false);
  const [isLibraryOpen, setIsLibraryOpen] = useState(false);
  const [isAddMusicOpen, setIsAddMusicOpen] = useState(false);
  const [isAboutOpen, setIsAboutOpen] = useState(false);
  const [isInstallGuideOpen, setIsInstallGuideOpen] = useState(false);
  const [editingTrack, setEditingTrack] = useState<TrackMeta | null>(null);
  const [editingCoverUrl, setEditingCoverUrl] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [storageStats, setStorageStats] = useState<StorageStats | null>(null);

  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  const showNotice = useCallback((message: string, durationMs = 4200) => {
    setNotice(message);
    if (noticeTimeoutRef.current) {
      window.clearTimeout(noticeTimeoutRef.current);
    }
    noticeTimeoutRef.current = window.setTimeout(() => {
      setNotice(null);
      noticeTimeoutRef.current = null;
    }, durationMs);
  }, []);

  const revokeObjectUrl = useCallback(() => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
  }, []);

  const refreshStorageStats = useCallback(async () => {
    const stats = await getStorageEstimate();
    setStorageStats(stats);
  }, []);

  // Derive the ordered queue based on the active playlist or entire library
  const trackMap = useMemo(() => {
    const map = new Map<string, TrackMeta>();
    for (const track of tracks) map.set(track.id, track);
    return map;
  }, [tracks]);

  const activePlaylist = useMemo(
    () => playlists.find((p) => p.id === activePlaylistId) ?? null,
    [playlists, activePlaylistId]
  );

  const queue = useMemo<TrackMeta[]>(() => {
    if (!activePlaylist) return tracks;
    return activePlaylist.trackIds
      .map((id) => trackMap.get(id))
      .filter((t): t is TrackMeta => Boolean(t));
  }, [activePlaylist, tracks, trackMap]);

  const currentTrack = useMemo(
    () => (currentTrackId ? trackMap.get(currentTrackId) ?? null : null),
    [currentTrackId, trackMap]
  );

  // Refs holding latest state for stable Media Session & audio event callbacks
  const stateRef = useRef({
    tracks,
    queue,
    currentTrackId,
    repeatMode,
    volume,
    muted,
    activePlaylistId,
  });
  stateRef.current = {
    tracks,
    queue,
    currentTrackId,
    repeatMode,
    volume,
    muted,
    activePlaylistId,
  };

  // Load saved library, playlists, and settings from IndexedDB on startup
  useEffect(() => {
    let cancelled = false;

    async function boot() {
      try {
        const [tracksRes, playlistsRes, settingsRes] = await Promise.allSettled([
          getAllTrackMeta(),
          getPlaylists(),
          getAllSettings(),
        ]);

        if (cancelled) return;

        const savedTracks = tracksRes.status === 'fulfilled' ? tracksRes.value : [];
        const savedPlaylists = playlistsRes.status === 'fulfilled' ? playlistsRes.value : [];
        const savedSettings = settingsRes.status === 'fulfilled' ? settingsRes.value : {};

        setTracks(savedTracks);
        setPlaylists(savedPlaylists);

        if (typeof savedSettings.volume === 'number') {
          const clampedVol = Math.max(0, Math.min(1, savedSettings.volume));
          setVolume(clampedVol);
          baseVolumeRef.current = clampedVol;
        }
        if (typeof savedSettings.muted === 'boolean') {
          setMuted(savedSettings.muted);
        }
        if (typeof savedSettings.rainVolume === 'number') {
          setRainVolume(Math.max(0, Math.min(1, savedSettings.rainVolume)));
        }
        if (
          savedSettings.ambientSound === 'rain' ||
          savedSettings.ambientSound === 'storm' ||
          savedSettings.ambientSound === 'ocean' ||
          savedSettings.ambientSound === 'fireplace' ||
          savedSettings.ambientSound === 'vinyl' ||
          savedSettings.ambientSound === 'wind'
        ) {
          setAmbientSound(savedSettings.ambientSound);
        }
        if (savedSettings.discStyle === 'vinyl' || savedSettings.discStyle === 'gif') {
          setDiscStyle(savedSettings.discStyle);
        }
        if (typeof savedSettings.playbackRate === 'number') {
          setPlaybackRate(Math.max(0.75, Math.min(1.25, savedSettings.playbackRate)));
        }
        if (
          savedSettings.repeatMode === 'one' ||
          savedSettings.repeatMode === 'playlist' ||
          savedSettings.repeatMode === 'off'
        ) {
          setRepeatMode(savedSettings.repeatMode);
        }

        const validPlaylistId =
          savedSettings.lastPlaylistId &&
          savedPlaylists.some((p) => p.id === savedSettings.lastPlaylistId)
            ? savedSettings.lastPlaylistId
            : null;
        setActivePlaylistId(validPlaylistId);

        const preferredTrack =
          savedSettings.lastTrackId && savedTracks.some((t) => t.id === savedSettings.lastTrackId)
            ? savedSettings.lastTrackId
            : savedTracks[0]?.id ?? null;

        if (preferredTrack) {
          if (typeof savedSettings.lastPosition === 'number' && savedSettings.lastPosition > 0) {
            pendingSeekRef.current = savedSettings.lastPosition;
          }
          setCurrentTrackId(preferredTrack);
        }

        void refreshStorageStats();
      } catch {
        showNotice('Local storage is unavailable. Uploaded songs will play for this session.');
      } finally {
        if (!cancelled) setIsBooted(true);
      }
    }

    void boot();

    return () => {
      cancelled = true;
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
      if (coverUrlRef.current) {
        URL.revokeObjectURL(coverUrlRef.current);
        coverUrlRef.current = null;
      }
      rainEngineRef.current?.dispose();
      rainEngineRef.current = null;
      if (reverbNodesRef.current) {
        void reverbNodesRef.current.ctx.close().catch(() => {});
        reverbNodesRef.current = null;
      }
      if (noticeTimeoutRef.current) {
        window.clearTimeout(noticeTimeoutRef.current);
      }
    };
  }, [refreshStorageStats, showNotice]);

  // Synchronize native HTML5 <audio> loop property for rock-solid background Repeat One
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.loop = repeatMode === 'one';
  }, [repeatMode, currentTrackId]);

  // Synchronize audio volume & mute when not actively fading out
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    baseVolumeRef.current = volume;
    audio.muted = muted;

    const isFading =
      timerEndRef.current !== null && timerEndRef.current - Date.now() <= FADE_OUT_MS;
    if (!isFading) {
      audio.volume = volume;
    }
  }, [volume, muted]);

  // Apply playback speed (with dreamy tape-slow warmth when slowed below 1.0x)
  useEffect(() => {
    const audio = audioRef.current as
      | (HTMLAudioElement & { preservesPitch?: boolean; webkitPreservesPitch?: boolean })
      | null;
    if (!audio) return;
    audio.playbackRate = playbackRate;
    const isSlowed = playbackRate < 0.99;
    try {
      if ('preservesPitch' in audio) audio.preservesPitch = !isSlowed;
      if ('webkitPreservesPitch' in audio) audio.webkitPreservesPitch = !isSlowed;
    } catch {
      // Ignore unsupported pitch properties
    }
  }, [playbackRate, currentTrackId]);

  // Manage ambient soundscape engine cleanly in sync with user selection & sleep timer fade
  useEffect(() => {
    if (!rainEnabled) {
      rainEngineRef.current?.stop();
      return;
    }
    if (!rainEngineRef.current) {
      rainEngineRef.current = new RainEngine();
    }
    void rainEngineRef.current.start(rainVolume, ambientSound);
  }, [rainEnabled, rainVolume, ambientSound]);

  // Lazy-connect dreamy room reverb only when the user actually turns reverb above 0
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    if (reverbAmount <= 0.001 && !reverbNodesRef.current) {
      return;
    }

    if (!reverbNodesRef.current && reverbAmount > 0.001) {
      // Never hijack a remote HTTP stream without CORS via createMediaElementSource (it silences audio)
      const activeSrc = audio.currentSrc || audio.src || '';
      const isRemoteHttp =
        /^https?:\/\//i.test(activeSrc) &&
        !activeSrc.startsWith(window.location.origin) &&
        !activeSrc.includes('/_capacitor_file_');
      if (isRemoteHttp) {
        showNotice('Reverb works on saved local songs (skipped for remote streams).');
        return;
      }

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      (window as unknown as { __loopAmbienceGraceUntil?: number }).__loopAmbienceGraceUntil =
        Date.now() + 2600;

      try {
        const ctx = new AudioCtx();
        const source = ctx.createMediaElementSource(audio);
        const dryGain = ctx.createGain();
        const wetGain = ctx.createGain();
        const convolver = ctx.createConvolver();
        convolver.buffer = createRoomReverbImpulse(ctx, 2.7, 2.6);

        source.connect(dryGain);
        dryGain.connect(ctx.destination);

        source.connect(convolver);
        convolver.connect(wetGain);
        wetGain.connect(ctx.destination);

        reverbNodesRef.current = { ctx, source, dryGain, wetGain, convolver };
      } catch {
        return;
      }
    }

    const nodes = reverbNodesRef.current;
    if (!nodes) return;

    (window as unknown as { __loopAmbienceGraceUntil?: number }).__loopAmbienceGraceUntil =
      Date.now() + 2000;

    if (nodes.ctx.state === 'suspended') {
      void nodes.ctx.resume().catch(() => {});
    }

    const wet = Math.max(0, Math.min(0.85, reverbAmount));
    const dry = 1 - wet * 0.35;
    nodes.dryGain.gain.setTargetAtTime(dry, nodes.ctx.currentTime, 0.08);
    nodes.wetGain.gain.setTargetAtTime(wet * 0.72, nodes.ctx.currentTime, 0.08);
  }, [reverbAmount, showNotice]);

  // Load custom cover art blob URL for the active track when available
  useEffect(() => {
    let cancelled = false;

    async function loadCover() {
      if (!currentTrackId || !currentTrack?.hasCover) {
        if (coverUrlRef.current) {
          URL.revokeObjectURL(coverUrlRef.current);
          coverUrlRef.current = null;
        }
        setCurrentCoverUrl(null);
        return;
      }
      try {
        const blob = await getTrackCoverBlob(currentTrackId);
        if (cancelled) return;
        if (coverUrlRef.current) {
          URL.revokeObjectURL(coverUrlRef.current);
          coverUrlRef.current = null;
        }
        if (blob) {
          const url = URL.createObjectURL(blob);
          coverUrlRef.current = url;
          setCurrentCoverUrl(url);
        } else {
          setCurrentCoverUrl(null);
        }
      } catch {
        if (!cancelled) setCurrentCoverUrl(null);
      }
    }

    void loadCover();
    return () => {
      cancelled = true;
    };
  }, [currentTrackId, currentTrack?.hasCover]);

  // Clear A–B section markers when switching songs
  useEffect(() => {
    setLoopStart(null);
    setLoopEnd(null);
  }, [currentTrackId]);

  // Load selected track Blob from IndexedDB into the single HTML5 Audio element
  useEffect(() => {
    if (!currentTrackId) {
      const audio = audioRef.current;
      if (audio) {
        audio.pause();
        audio.removeAttribute('src');
        audio.load();
      }
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = null;
      }
      setIsPlaying(false);
      setCurrentTime(0);
      setDuration(0);
      return;
    }

    let cancelled = false;
    const targetTrackId = currentTrackId;

    async function loadAudioBlob() {
      const audio = audioRef.current;
      if (!audio) return;

      try {
        const meta =
          stateRef.current.queue.find((t) => t.id === targetTrackId) ??
          stateRef.current.tracks.find((t) => t.id === targetTrackId);

        // If handleFilesSelected already passed URL.createObjectURL(file) directly to <audio>,
        // keep it untouched instead of revoking and recreating the URL.
        if (directLoadedTrackIdRef.current === targetTrackId) {
          directLoadedTrackIdRef.current = null;
          void saveSetting('lastTrackId', targetTrackId);
          return;
        }

        revokeObjectUrl();

        // YouTube tracks are played directly by the official visible YouTubeStage iframe
        if (meta?.youtubeId) {
          audio.pause();
          audio.removeAttribute('src');
          audio.load();
          setCurrentTime(0);
          setDuration(meta.duration || 0);
          void saveSetting('lastTrackId', targetTrackId);
          return;
        }

        if (meta?.sourceUrl) {
          audio.src = meta.sourceUrl;
        } else if (meta?.nativePath) {
          const nativeUrl = await resolveNativeAudioUrl(meta.nativePath);
          if (cancelled) return;
          if (nativeUrl) {
            audio.src = nativeUrl;
          } else {
            const fallbackBlob = sessionBlobsRef.current.get(targetTrackId) ?? (await getTrackBlob(targetTrackId));
            if (cancelled) return;
            if (!fallbackBlob) {
              showNotice('Re-add this song once to save it permanently inside Loop.', 5500);
              return;
            }
            const nextUrl = URL.createObjectURL(fallbackBlob);
            objectUrlRef.current = nextUrl;
            audio.src = nextUrl;
          }
        } else {
          let blob: Blob | null = sessionBlobsRef.current.get(targetTrackId) ?? null;
          if (!blob && meta?.opfsPath) {
            blob = await getOPFSAudioFile(meta.opfsPath);
          }
          if (!blob) {
            blob = await getTrackBlob(targetTrackId);
          }
          if (cancelled) return;

          if (!blob) {
            showNotice('Re-add this song once to save it permanently inside Loop.', 5500);
            return;
          }

          const nextUrl = URL.createObjectURL(blob);
          objectUrlRef.current = nextUrl;
          audio.src = nextUrl;
        }

        audio.loop = stateRef.current.repeatMode === 'one';
        audio.muted = stateRef.current.muted;
        audio.volume = stateRef.current.volume;
        audio.load();

        void saveSetting('lastTrackId', targetTrackId);

        if (shouldAutoPlayRef.current) {
          shouldAutoPlayRef.current = false;
          try {
            await audio.play();
          } catch {
            setIsPlaying(false);
            showNotice('Tap Play to start audio on this browser.');
          }
        }
      } catch {
        if (!cancelled) {
          showNotice('Unable to read audio file from browser storage.');
        }
      }
    }

    void loadAudioBlob();

    return () => {
      cancelled = true;
    };
  }, [currentTrackId, revokeObjectUrl, showNotice]);

  // Play / Pause action (works for local files, direct MP3 URLs, and YouTube links)
  const togglePlayPause = useCallback(async () => {
    const audio = audioRef.current;
    if (!currentTrackId) {
      setIsAddMusicOpen(true);
      return;
    }

    if (currentTrack?.youtubeId) {
      if (isPlaying) ytStageRef.current?.pause();
      else {
        ytStageRef.current?.setVolume(baseVolumeRef.current);
        ytStageRef.current?.play();
      }
      return;
    }

    if (!audio) return;

    if (audio.paused) {
      audio.volume = baseVolumeRef.current;
      if (reverbNodesRef.current?.ctx.state === 'suspended') {
        void reverbNodesRef.current.ctx.resume().catch(() => {});
      }
      try {
        manualPauseRef.current = false;
        void ensureNotificationPermission();
        syncMediaPlaybackState('playing');
        await audio.play();
      } catch {
        manualPauseRef.current = true;
        syncMediaPlaybackState('paused');
        showNotice('Playback was blocked by the browser. Tap Play again.');
      }
    } else {
      manualPauseRef.current = true;
      pausedByTransientLossRef.current = false;
      if (transientResumeTimerRef.current) {
        window.clearTimeout(transientResumeTimerRef.current);
        transientResumeTimerRef.current = null;
      }
      audio.pause();
      syncMediaPlaybackState('paused');
    }
  }, [currentTrackId, currentTrack?.youtubeId, isPlaying, showNotice]);

  // Restart current track from 0:00 and play
  const handleRestart = useCallback(async () => {
    if (!currentTrackId) return;

    if (currentTrack?.youtubeId) {
      ytStageRef.current?.seekTo(0);
      ytStageRef.current?.setVolume(baseVolumeRef.current);
      ytStageRef.current?.play();
      setCurrentTime(0);
      return;
    }

    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = 0;
    setCurrentTime(0);
    lastSavedPosRef.current = 0;
    void saveSetting('lastPosition', 0);
    if (audio.paused) {
      audio.volume = baseVolumeRef.current;
      try {
        await audio.play();
      } catch {
        // Ignore autoplay rejection
      }
    }
  }, [currentTrackId, currentTrack?.youtubeId]);

  // Deterministic track switching (never shuffled)
  const playAdjacentTrack = useCallback(
    (direction: 1 | -1, forceAutoPlay = true) => {
      const { queue: activeQueue, currentTrackId: activeId } = stateRef.current;
      if (activeQueue.length === 0) return;

      const idx = activeQueue.findIndex((t) => t.id === activeId);
      const nextIdx =
        idx === -1
          ? 0
          : (idx + direction + activeQueue.length) % activeQueue.length;
      const nextTrack = activeQueue[nextIdx];

      if (!nextTrack) return;
      if (nextTrack.id === activeId) {
        void handleRestart();
        return;
      }

      shouldAutoPlayRef.current = forceAutoPlay;
      pendingSeekRef.current = 0;
      setCurrentTime(0);
      setCurrentTrackId(nextTrack.id);
    },
    [handleRestart]
  );

  const handleSelectTrack = useCallback(
    (trackId: string, playlistId: string | null) => {
      setActivePlaylistId(playlistId);
      void saveSetting('lastPlaylistId', playlistId);

      if (trackId === currentTrackId) {
        const audio = audioRef.current;
        if (audio && audio.paused) {
          audio.volume = baseVolumeRef.current;
          void audio.play().catch(() => {});
        }
        setIsLibraryOpen(false);
        return;
      }

      shouldAutoPlayRef.current = true;
      pendingSeekRef.current = 0;
      setCurrentTime(0);
      setCurrentTrackId(trackId);
      setIsLibraryOpen(false);
    },
    [currentTrackId]
  );

  // Cycle Repeat Mode: one -> playlist -> off -> one
  const cycleRepeatMode = useCallback(() => {
    setRepeatMode((prev) => {
      const next: RepeatMode =
        prev === 'one' ? 'playlist' : prev === 'playlist' ? 'off' : 'one';
      void saveSetting('repeatMode', next);
      if (audioRef.current) {
        audioRef.current.loop = next === 'one';
      }
      return next;
    });
  }, []);

  // Explicitly toggle Repeat One on/off
  const toggleRepeatOne = useCallback(() => {
    setRepeatMode((prev) => {
      const next: RepeatMode = prev === 'one' ? 'playlist' : 'one';
      void saveSetting('repeatMode', next);
      if (audioRef.current) {
        audioRef.current.loop = next === 'one';
      }
      return next;
    });
  }, []);

  // Native Capacitor + Web Media Session for Android notification bar & lock-screen controls
  useEffect(() => {
    if (!currentTrack) return;
    const artworkUrl =
      currentCoverUrl || new URL(VINYL_ARTWORK_SRC, window.location.origin).href;
    syncMediaMetadata({
      title: currentTrack.title,
      artist: currentTrack.artist || 'Loop',
      album: activePlaylist?.name || 'Loop',
      artworkUrl,
    });
  }, [currentTrack, activePlaylist, currentCoverUrl]);

  useEffect(() => {
    return registerMediaActionHandlers({
      play: () => {
        const audio = audioRef.current;
        if (!audio) return;
        manualPauseRef.current = false;
        audio.volume = baseVolumeRef.current;
        void ensureNotificationPermission();
        syncMediaPlaybackState('playing');
        void audio.play().catch(() => {
          syncMediaPlaybackState('paused');
        });
      },
      pause: () => {
        manualPauseRef.current = true;
        pausedByTransientLossRef.current = false;
        if (transientResumeTimerRef.current) {
          window.clearTimeout(transientResumeTimerRef.current);
          transientResumeTimerRef.current = null;
        }
        audioRef.current?.pause();
        syncMediaPlaybackState('paused');
      },
      stop: () => {
        const audio = audioRef.current;
        if (!audio) return;
        manualPauseRef.current = true;
        pausedByTransientLossRef.current = false;
        if (transientResumeTimerRef.current) {
          window.clearTimeout(transientResumeTimerRef.current);
          transientResumeTimerRef.current = null;
        }
        audio.pause();
        audio.currentTime = 0;
        setCurrentTime(0);
        syncMediaPlaybackState('paused');
      },
      previoustrack: () => {
        const audio = audioRef.current;
        if (audio && audio.currentTime > 3) {
          void handleRestart();
        } else {
          playAdjacentTrack(-1, true);
        }
      },
      nexttrack: () => {
        playAdjacentTrack(1, true);
      },
      seekto: (seekTime) => {
        const audio = audioRef.current;
        if (!audio) return;
        audio.currentTime = seekTime;
        setCurrentTime(seekTime);
        syncMediaPositionState({
          duration: audio.duration,
          position: seekTime,
          playbackRate: audio.playbackRate || 1,
        });
      },
      seekbackward: (offset) => {
        const audio = audioRef.current;
        if (!audio) return;
        const nextTime = Math.max(0, audio.currentTime - offset);
        audio.currentTime = nextTime;
        setCurrentTime(nextTime);
        syncMediaPositionState({
          duration: audio.duration,
          position: nextTime,
          playbackRate: audio.playbackRate || 1,
        });
      },
      seekforward: (offset) => {
        const audio = audioRef.current;
        if (!audio || !Number.isFinite(audio.duration)) return;
        const nextTime = Math.min(audio.duration, audio.currentTime + offset);
        audio.currentTime = nextTime;
        setCurrentTime(nextTime);
        syncMediaPositionState({
          duration: audio.duration,
          position: nextTime,
          playbackRate: audio.playbackRate || 1,
        });
      },
    });
  }, [handleRestart, playAdjacentTrack]);

  // Keep Android foreground service & lock-screen playback state synced
  useEffect(() => {
    syncMediaPlaybackState(isPlaying ? 'playing' : 'paused');
  }, [isPlaying]);

  // Native Android AudioFocus (duck on notifications, auto-resume after message pings/calls)
  // & Bluetooth / wired earphone unplug auto-pause (ACTION_AUDIO_BECOMING_NOISY)
  useEffect(() => {
    const clearAutoTimers = () => {
      if (transientResumeTimerRef.current) {
        window.clearTimeout(transientResumeTimerRef.current);
        transientResumeTimerRef.current = null;
      }
      if (duckRestoreTimerRef.current) {
        window.clearTimeout(duckRestoreTimerRef.current);
        duckRestoreTimerRef.current = null;
      }
    };

    const restoreVolume = () => {
      const audio = audioRef.current;
      const isFading =
        timerEndRef.current !== null && timerEndRef.current - Date.now() <= FADE_OUT_MS;
      if (audio && !isFading) {
        audio.volume = baseVolumeRef.current;
      }
      ytStageRef.current?.setVolume(baseVolumeRef.current);
    };

    const attemptResumeIfNeeded = () => {
      const audio = audioRef.current;
      if (manualPauseRef.current || !audio || audio.ended || !audio.src) return;
      if (!audio.paused) return;
      pausedByTransientLossRef.current = false;
      audio.loop = stateRef.current.repeatMode === 'one';
      restoreVolume();
      syncMediaPlaybackState('playing');
      void audio.play().catch(() => {
        syncMediaPlaybackState('paused');
      });
    };

    const pauseForDisconnect = () => {
      clearAutoTimers();
      manualPauseRef.current = true;
      pausedByTransientLossRef.current = false;
      let wasPlaying = false;
      const audio = audioRef.current;
      if (audio && !audio.paused) {
        audio.pause();
        wasPlaying = true;
      }
      if (stateRef.current.currentTrackId) {
        ytStageRef.current?.pause();
      }
      syncMediaPlaybackState('paused');
      if (wasPlaying) {
        showNotice('Paused — earphones disconnected.');
      }
    };

    const bridge = {
      onBecomingNoisy: () => {
        pauseForDisconnect();
      },
      onDuck: () => {
        // Notification popped up: softly dip volume, KEEP PLAYING, and auto-restore volume
        const audio = audioRef.current;
        if (audio && !audio.paused) {
          audio.volume = Math.max(0.05, baseVolumeRef.current * 0.25);
        }
        ytStageRef.current?.setVolume(Math.max(0.05, baseVolumeRef.current * 0.25));
        if (duckRestoreTimerRef.current) {
          window.clearTimeout(duckRestoreTimerRef.current);
        }
        duckRestoreTimerRef.current = window.setTimeout(() => {
          duckRestoreTimerRef.current = null;
          restoreVolume();
          attemptResumeIfNeeded();
        }, 2600);
      },
      onPauseTransient: () => {
        // Ignore transient focus blips caused by Loop starting its own Rain/Ambient/Reverb audio
        const graceUntil =
          (window as unknown as { __loopAmbienceGraceUntil?: number }).__loopAmbienceGraceUntil ?? 0;
        if (Date.now() < graceUntil) {
          attemptResumeIfNeeded();
          return;
        }
        // Short message ping / notification / brief alert: remember to auto-resume smoothly
        const audio = audioRef.current;
        if (audio && (!audio.paused || !manualPauseRef.current)) {
          pausedByTransientLossRef.current = true;
          audio.pause();
          syncMediaPlaybackState('paused');
          if (transientResumeTimerRef.current) {
            window.clearTimeout(transientResumeTimerRef.current);
          }
          transientResumeTimerRef.current = window.setTimeout(() => {
            transientResumeTimerRef.current = null;
            attemptResumeIfNeeded();
          }, 1900);
        }
      },
      onFocusGain: () => {
        clearAutoTimers();
        restoreVolume();
        if (pausedByTransientLossRef.current || !manualPauseRef.current) {
          attemptResumeIfNeeded();
        }
      },
      onFocusLoss: () => {
        // Ignore focus loss caused by Loop's own Web AudioContext (Rain/Storm/Reverb) inside Android WebView!
        const graceUntil =
          (window as unknown as { __loopAmbienceGraceUntil?: number }).__loopAmbienceGraceUntil ?? 0;
        if (Date.now() < graceUntil) {
          attemptResumeIfNeeded();
          return;
        }
        // Another media app intentionally took over audio
        clearAutoTimers();
        manualPauseRef.current = true;
        pausedByTransientLossRef.current = false;
        audioRef.current?.pause();
        ytStageRef.current?.pause();
        syncMediaPlaybackState('paused');
      },
    };

    (window as unknown as { __loopNativeAudio?: typeof bridge }).__loopNativeAudio = bridge;

    // Web browser fallback: detect Bluetooth/headphone unplug via mediaDevices devicechange
    let prevOutputCount: number | null = null;
    const mediaDevices = typeof navigator !== 'undefined' ? navigator.mediaDevices : undefined;
    const handleDeviceChange = async () => {
      if (!mediaDevices?.enumerateDevices) return;
      try {
        const devices = await mediaDevices.enumerateDevices();
        const outputs = devices.filter((d) => d.kind === 'audiooutput').length;
        if (prevOutputCount !== null && outputs < prevOutputCount) {
          pauseForDisconnect();
        }
        prevOutputCount = outputs;
      } catch {
        // Ignore browsers blocking enumerateDevices
      }
    };

    if (mediaDevices?.enumerateDevices && mediaDevices.addEventListener) {
      void mediaDevices
        .enumerateDevices()
        .then((devices) => {
          prevOutputCount = devices.filter((d) => d.kind === 'audiooutput').length;
        })
        .catch(() => {});
      mediaDevices.addEventListener('devicechange', handleDeviceChange);
    }

    return () => {
      delete (window as unknown as { __loopNativeAudio?: typeof bridge }).__loopNativeAudio;
      if (mediaDevices?.removeEventListener) {
        mediaDevices.removeEventListener('devicechange', handleDeviceChange);
      }
    };
  }, [showNotice]);

  // Drift-free sleep timer with smooth 10-second fade-out
  useEffect(() => {
    if (timerMinutes === null) {
      timerEndRef.current = null;
      setTimerRemainingMs(null);
      if (audioRef.current) {
        audioRef.current.volume = baseVolumeRef.current;
      }
      return;
    }

    const tick = () => {
      const end = timerEndRef.current;
      if (!end) return;

      const remaining = end - Date.now();
      const audio = audioRef.current;

      if (remaining <= 0) {
        timerEndRef.current = null;
        manualPauseRef.current = true;
        pausedByTransientLossRef.current = false;
        if (transientResumeTimerRef.current) {
          window.clearTimeout(transientResumeTimerRef.current);
          transientResumeTimerRef.current = null;
        }
        setTimerMinutes(null);
        setTimerRemainingMs(null);
        if (audio) {
          audio.pause();
          audio.volume = baseVolumeRef.current;
        }
        ytStageRef.current?.pause();
        ytStageRef.current?.setVolume(baseVolumeRef.current);
        if (rainEnabled) {
          setRainEnabled(false);
          rainEngineRef.current?.stop();
        }
        showNotice('Sleep timer ended.');
        return;
      }

      setTimerRemainingMs(remaining);

      if (remaining <= FADE_OUT_MS) {
        const factor = Math.max(0, remaining / FADE_OUT_MS);
        if (audio && !audio.paused) {
          audio.volume = baseVolumeRef.current * factor;
        }
        ytStageRef.current?.setVolume(baseVolumeRef.current * factor);
        if (rainEnabled) {
          rainEngineRef.current?.setVolume(rainVolume * factor);
        }
      }
    };

    tick();
    const interval = window.setInterval(tick, 500);
    return () => window.clearInterval(interval);
  }, [timerMinutes, rainEnabled, rainVolume, showNotice]);

  const handleSelectTimer = useCallback(
    (minutes: TimerMinutes) => {
      if (minutes === null) {
        timerEndRef.current = null;
        setTimerMinutes(null);
        setTimerRemainingMs(null);
        if (audioRef.current) {
          audioRef.current.volume = baseVolumeRef.current;
        }
        showNotice('Timer set to unlimited.');
      } else {
        const endAt = Date.now() + minutes * 60 * 1000;
        timerEndRef.current = endAt;
        setTimerMinutes(minutes);
        setTimerRemainingMs(minutes * 60 * 1000);
        if (audioRef.current) {
          audioRef.current.volume = baseVolumeRef.current;
        }
        const label = minutes === 60 ? '1 hour' : minutes === 120 ? '2 hours' : `${minutes} minutes`;
        showNotice(`Playback will stop softly in ${label}.`);
      }
    },
    [showNotice]
  );

  // Keyboard shortcuts for desktop convenience
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
      ) {
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        void togglePlayPause();
      } else if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        toggleRepeatOne();
      } else if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        setMuted((prev) => {
          const next = !prev;
          void saveSetting('muted', next);
          return next;
        });
      } else if (e.code === 'ArrowRight' && audioRef.current && Number.isFinite(audioRef.current.duration)) {
        const next = Math.min(audioRef.current.duration, audioRef.current.currentTime + 10);
        audioRef.current.currentTime = next;
        setCurrentTime(next);
      } else if (e.code === 'ArrowLeft' && audioRef.current) {
        const next = Math.max(0, audioRef.current.currentTime - 10);
        audioRef.current.currentTime = next;
        setCurrentTime(next);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [togglePlayPause, toggleRepeatOne]);

  // Handle selecting one or more audio/media files via direct URL.createObjectURL(file)
  // Zero FileReader, zero readAsDataURL, zero Base64, zero ArrayBuffer copying, zero localStorage.
  const handleFilesSelected = useCallback(
    async (fileList: FileList | File[] | null) => {
      if (!fileList || fileList.length === 0) return;

      const MEDIA_EXT_RE = /\.(mp3|m4a|wav|ogg|flac|aac|webm|opus|mp4|mov|m4v|3gp|mkv|amr|wma)$/i;
      const IMAGE_EXT_RE = /\.(jpg|jpeg|png|gif|webp|heic|heif|bmp|svg)$/i;
      const DOC_EXT_RE = /\.(pdf|txt|doc|docx|xls|xlsx|zip|rar|json|csv|apk)$/i;

      const resetInputs = () => {
        if (fileInputRef.current) fileInputRef.current.value = '';
        if (fileInputAnyRef.current) fileInputAnyRef.current.value = '';
      };

      let skippedImageCount = 0;
      const acceptedFiles = Array.from(fileList).filter((file) => {
        const type = (file.type || '').toLowerCase();
        const name = (file.name || '').toLowerCase();

        if (type.startsWith('audio/') || type.startsWith('video/')) return true;
        if (MEDIA_EXT_RE.test(name)) return true;

        if (type.startsWith('image/') || IMAGE_EXT_RE.test(name)) {
          skippedImageCount += 1;
          return false;
        }

        if (DOC_EXT_RE.test(name)) return false;

        // Android content URIs / WhatsApp / Telegram audio often have an empty MIME type
        if (!type) return true;
        return false;
      });

      if (acceptedFiles.length === 0) {
        if (skippedImageCount > 0) {
          showNotice(
            'Photos can be used as vinyl cover art via Edit. Pick an audio or video file to play.',
            5500
          );
        } else {
          showNotice('Please pick an audio file (MP3, M4A, WAV, FLAC) or a video from Gallery.');
        }
        resetInputs();
        return;
      }

      setIsAddMusicOpen(false);
      setIsUploading(true);
      const newlyAdded: TrackMeta[] = [];
      let quotaHit = false;
      let sessionOnlyCount = 0;
      let lastErrorMsg: string | null = null;
      let directLoadedFirst = false;

      for (let i = 0; i < acceptedFiles.length; i++) {
        const file = acceptedFiles[i];
        try {
          const inferredType =
            file.type && file.type.length > 0
              ? file.type
              : /\.(mp4|m4v|3gp)$/i.test(file.name)
                ? 'video/mp4'
                : /\.mov$/i.test(file.name)
                  ? 'video/quicktime'
                  : /\.m4a$/i.test(file.name)
                    ? 'audio/mp4'
                    : /\.wav$/i.test(file.name)
                      ? 'audio/wav'
                      : /\.ogg$/i.test(file.name)
                        ? 'audio/ogg'
                        : /\.flac$/i.test(file.name)
                          ? 'audio/flac'
                          : /\.webm$/i.test(file.name)
                            ? 'audio/webm'
                            : 'audio/mpeg';

          const { title, artist } = parseAudioFileName(file.name || 'Local track');
          const id = createId('trk');

          // Keep only a lightweight File reference in the session map (never copied into RAM)
          sessionBlobsRef.current.set(id, file);

          // Immediately wire the first selected file (when picking 1 file or when nothing is loaded)
          // directly to the HTML5 <audio> element via URL.createObjectURL(file)
          const shouldLoadImmediately =
            i === 0 && (!currentTrackId || acceptedFiles.length === 1);
          if (shouldLoadImmediately && audioRef.current) {
            revokeObjectUrl();
            const nextUrl = URL.createObjectURL(file);
            objectUrlRef.current = nextUrl;
            directLoadedTrackIdRef.current = id;

            const audio = audioRef.current;
            audio.src = nextUrl;
            audio.loop = stateRef.current.repeatMode === 'one';
            audio.muted = stateRef.current.muted;
            audio.volume = stateRef.current.volume;
            audio.load();
            directLoadedFirst = true;
            setCurrentTime(0);
            setDuration(0);
          }

          // Persist song bytes permanently on disk in small ~512 KB chunks:
          // Android/iOS APK -> private Directory.Data (survives app close, swipe-away, reboot)
          // Web/PWA -> OPFS (or safe IndexedDB Blob fallback for files <= 60 MB)
          let nativePath: string | undefined;
          let opfsPath: string | undefined;
          let savedPermanently = false;

          try {
            const loc = await saveAudioFilePermanently(id, file, inferredType);
            nativePath = loc.nativePath;
            opfsPath = loc.opfsPath;
            savedPermanently = Boolean(nativePath || opfsPath);
          } catch (persistErr) {
            if (isQuotaError(persistErr)) {
              quotaHit = true;
            }
            lastErrorMsg =
              persistErr instanceof Error ? persistErr.message : 'Could not save file on device.';
          }

          const record: TrackRecord = {
            id,
            title,
            artist,
            duration: 0,
            size: file.size,
            mimeType: inferredType,
            fileName: file.name || `${title}`,
            addedAt: Date.now() + newlyAdded.length,
            nativePath,
            opfsPath,
          };

          try {
            if (savedPermanently) {
              // Audio file already lives safely on disk — store only lightweight metadata in IndexedDB
              await saveTrackMeta(record);
            } else if (!isNativeAndroidOrIOS() && file.size <= 60 * 1024 * 1024) {
              // Web fallback when OPFS isn't available: clone bytes into a real Blob (not a temp File URI)
              const bytes = await file.arrayBuffer();
              await saveTrack({ ...record, blob: new Blob([bytes], { type: inferredType }) });
              savedPermanently = true;
            } else {
              await saveTrackMeta(record);
              sessionOnlyCount += 1;
            }
          } catch (storageErr) {
            if (isQuotaError(storageErr)) {
              quotaHit = true;
            }
            if (!savedPermanently) {
              sessionOnlyCount += 1;
            }
          }

          newlyAdded.push({
            id: record.id,
            title: record.title,
            artist: record.artist,
            duration: record.duration,
            size: record.size,
            mimeType: record.mimeType,
            fileName: record.fileName,
            addedAt: record.addedAt,
            nativePath: record.nativePath,
            opfsPath: record.opfsPath,
          });
        } catch (err) {
          lastErrorMsg =
            err instanceof Error ? err.message : 'Unable to read that file from your device.';
        }
      }

      if (newlyAdded.length > 0) {
        setTracks((prev) => [...prev, ...newlyAdded]);

        if (activePlaylistId) {
          setPlaylists((prev) =>
            prev.map((pl) => {
              if (pl.id !== activePlaylistId) return pl;
              const updated: PlaylistRecord = {
                ...pl,
                trackIds: [...pl.trackIds, ...newlyAdded.map((t) => t.id)],
                updatedAt: Date.now(),
              };
              void savePlaylist(updated);
              return updated;
            })
          );
        }

        if (directLoadedFirst) {
          pendingSeekRef.current = 0;
          setCurrentTrackId(newlyAdded[0].id);
          void saveSetting('lastTrackId', newlyAdded[0].id);
          if (audioRef.current && (!currentTrackId || acceptedFiles.length === 1)) {
            try {
              void ensureNotificationPermission();
              syncMediaPlaybackState('playing');
              await audioRef.current.play();
            } catch {
              syncMediaPlaybackState('paused');
              setIsPlaying(false);
            }
          }
        } else if (!currentTrackId) {
          shouldAutoPlayRef.current = true;
          pendingSeekRef.current = 0;
          setCurrentTrackId(newlyAdded[0].id);
        }

        void refreshStorageStats();
      }

      if (quotaHit && sessionOnlyCount > 0 && newlyAdded.length > 0) {
        showNotice(
          'Storage is full, so this song is playing for this session only.',
          5500
        );
      } else if (sessionOnlyCount > 0 && newlyAdded.length > 0) {
        showNotice(
          lastErrorMsg
            ? `Playing for this session — ${lastErrorMsg}`
            : `Added “${newlyAdded[0].title}” for this session (could not copy into app storage).`,
          6000
        );
      } else if (newlyAdded.length > 0) {
        showNotice(
          newlyAdded.length === 1
            ? `Saved “${newlyAdded[0].title}” offline.`
            : `Saved ${newlyAdded.length} songs offline.`
        );
      } else {
        showNotice(lastErrorMsg || 'Could not read the selected file.');
      }

      setIsUploading(false);
      resetInputs();
    },
    [activePlaylistId, currentTrackId, refreshStorageStats, revokeObjectUrl, showNotice]
  );

  const supportsFileSystemAccess =
    typeof window !== 'undefined' &&
    typeof (window as unknown as { showOpenFilePicker?: unknown }).showOpenFilePicker === 'function';

  const handleOpenSystemPicker = useCallback(async () => {
    const win = window as unknown as {
      showOpenFilePicker?: (opts?: {
        multiple?: boolean;
        types?: Array<{ description?: string; accept: Record<string, string[]> }>;
        excludeAcceptAllOption?: boolean;
      }) => Promise<Array<{ getFile: () => Promise<File> }>>;
    };

    if (typeof win.showOpenFilePicker !== 'function') {
      fileInputAnyRef.current?.click();
      return;
    }

    try {
      const handles = await win.showOpenFilePicker({
        multiple: true,
        excludeAcceptAllOption: false,
        types: [
          {
            description: 'Audio files',
            accept: {
              'audio/*': ['.mp3', '.m4a', '.wav', '.ogg', '.flac', '.aac', '.opus', '.webm'],
            },
          },
        ],
      });
      const files = await Promise.all(handles.map((handle) => handle.getFile()));
      await handleFilesSelected(files);
    } catch (err) {
      // Ignore user cancelling the picker
      if (err && typeof err === 'object' && (err as { name?: string }).name === 'AbortError') {
        return;
      }
      // Graceful fallback to the mounted <input type="file">
      fileInputAnyRef.current?.click();
    }
  }, [handleFilesSelected]);

  // Add a direct audio URL (MP3/M4A/WAV/OGG) that streams with zero device RAM/storage usage
  const handleAddAudioLink = useCallback(
    async (url: string, customTitle?: string) => {
      let fallbackTitle = 'Audio link';
      try {
        const pathName = new URL(url).pathname.split('/').filter(Boolean).pop() || '';
        const decoded = decodeURIComponent(pathName);
        if (decoded) fallbackTitle = parseAudioFileName(decoded).title;
      } catch {
        // Keep friendly fallback title
      }

      const record: TrackRecord = {
        id: createId('trk'),
        title: customTitle || fallbackTitle,
        artist: 'Audio stream',
        duration: 0,
        size: 0,
        mimeType: 'audio/mpeg',
        fileName: customTitle || fallbackTitle,
        addedAt: Date.now(),
        sourceUrl: url,
      };

      const meta: TrackMeta = {
        id: record.id,
        title: record.title,
        artist: record.artist,
        duration: 0,
        size: 0,
        mimeType: record.mimeType,
        fileName: record.fileName,
        addedAt: record.addedAt,
        sourceUrl: url,
      };

      try {
        await saveTrack(record);
      } catch {
        // Still playable in memory for this session
      }

      setTracks((prev) => [...prev, meta]);

      if (activePlaylistId) {
        setPlaylists((prev) =>
          prev.map((pl) => {
            if (pl.id !== activePlaylistId) return pl;
            const updated: PlaylistRecord = {
              ...pl,
              trackIds: [...pl.trackIds, meta.id],
              updatedAt: Date.now(),
            };
            void savePlaylist(updated);
            return updated;
          })
        );
      }

      shouldAutoPlayRef.current = true;
      pendingSeekRef.current = 0;
      setCurrentTime(0);
      setCurrentTrackId(meta.id);
      setIsLibraryOpen(false);
      showNotice(`Added “${meta.title}”.`);
    },
    [activePlaylistId, showNotice]
  );

  // Add a YouTube link using YouTube's official embed player (zero downloads, zero phone memory used)
  const handleAddYouTube = useCallback(
    async (videoId: string, customTitle?: string) => {
      const id = createId('yt');
      const tempTitle = customTitle || 'YouTube track';

      const record: TrackRecord = {
        id,
        title: tempTitle,
        artist: 'YouTube',
        duration: 0,
        size: 0,
        mimeType: 'video/youtube',
        fileName: videoId,
        addedAt: Date.now(),
        youtubeId: videoId,
      };

      const meta: TrackMeta = {
        id,
        title: record.title,
        artist: record.artist,
        duration: 0,
        size: 0,
        mimeType: record.mimeType,
        fileName: record.fileName,
        addedAt: record.addedAt,
        youtubeId: videoId,
      };

      try {
        await saveTrack(record);
      } catch {
        // Still playable in session
      }

      setTracks((prev) => [...prev, meta]);

      if (activePlaylistId) {
        setPlaylists((prev) =>
          prev.map((pl) => {
            if (pl.id !== activePlaylistId) return pl;
            const updated: PlaylistRecord = {
              ...pl,
              trackIds: [...pl.trackIds, meta.id],
              updatedAt: Date.now(),
            };
            void savePlaylist(updated);
            return updated;
          })
        );
      }

      shouldAutoPlayRef.current = true;
      pendingSeekRef.current = 0;
      setCurrentTime(0);
      setDuration(0);
      setCurrentTrackId(meta.id);
      setIsLibraryOpen(false);
      showNotice(customTitle ? `Added “${customTitle}”.` : 'Loaded YouTube track.');

      // Fetch clean real title & artist via YouTube's public oEmbed endpoint if not custom-named
      if (!customTitle) {
        const fetched = await fetchYouTubeMeta(videoId);
        if (fetched) {
          setTracks((prev) =>
            prev.map((t) =>
              t.id === id ? { ...t, title: fetched.title, artist: fetched.author } : t
            )
          );
          void updateTrackDetails(id, { title: fetched.title, artist: fetched.author });
        }
      }
    },
    [activePlaylistId, showNotice]
  );

  // Delete a track from permanent disk storage, IndexedDB, and any playlist references
  const handleDeleteTrack = useCallback(
    async (trackId: string) => {
      const targetMeta = stateRef.current.tracks.find((t) => t.id === trackId);
      sessionBlobsRef.current.delete(trackId);
      if (targetMeta?.nativePath || targetMeta?.opfsPath) {
        void deletePersistedAudioFile({
          nativePath: targetMeta.nativePath,
          opfsPath: targetMeta.opfsPath,
        });
      }
      try {
        await deleteTrackRecord(trackId);
      } catch {
        // Track may have been session-only
      }

      setTracks((prev) => {
        const remaining = prev.filter((t) => t.id !== trackId);
        if (currentTrackId === trackId) {
          const next = remaining[0]?.id ?? null;
          shouldAutoPlayRef.current = false;
          setCurrentTrackId(next);
          if (!next) {
            void saveSetting('lastTrackId', null);
            void saveSetting('lastPosition', 0);
          }
        }
        return remaining;
      });

      setPlaylists((prev) =>
        prev.map((pl) => {
          if (!pl.trackIds.includes(trackId)) return pl;
          const updated = {
            ...pl,
            trackIds: pl.trackIds.filter((id) => id !== trackId),
            updatedAt: Date.now(),
          };
          void savePlaylist(updated);
          return updated;
        })
      );

      void refreshStorageStats();
    },
    [currentTrackId, refreshStorageStats, showNotice]
  );

  // Playlist CRUD handlers
  const handleCreatePlaylist = useCallback(
    async (name: string) => {
      const playlist: PlaylistRecord = {
        id: createId('pl'),
        name,
        trackIds: currentTrackId ? [currentTrackId] : [],
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };
      await savePlaylist(playlist);
      setPlaylists((prev) => [...prev, playlist]);
      setActivePlaylistId(playlist.id);
      void saveSetting('lastPlaylistId', playlist.id);
      showNotice(`Created playlist “${name}”.`);
    },
    [currentTrackId, showNotice]
  );

  const handleDeletePlaylist = useCallback(
    async (playlistId: string) => {
      await deletePlaylistRecord(playlistId);
      setPlaylists((prev) => prev.filter((p) => p.id !== playlistId));
      if (activePlaylistId === playlistId) {
        setActivePlaylistId(null);
        void saveSetting('lastPlaylistId', null);
      }
    },
    [activePlaylistId]
  );

  const handleToggleTrackInPlaylist = useCallback((playlistId: string, trackId: string) => {
    setPlaylists((prev) =>
      prev.map((pl) => {
        if (pl.id !== playlistId) return pl;
        const exists = pl.trackIds.includes(trackId);
        const updated: PlaylistRecord = {
          ...pl,
          trackIds: exists
            ? pl.trackIds.filter((id) => id !== trackId)
            : [...pl.trackIds, trackId],
          updatedAt: Date.now(),
        };
        void savePlaylist(updated);
        return updated;
      })
    );
  }, []);

  const handleMoveTrackInPlaylist = useCallback(
    (playlistId: string, trackId: string, direction: -1 | 1) => {
      setPlaylists((prev) =>
        prev.map((pl) => {
          if (pl.id !== playlistId) return pl;
          const idx = pl.trackIds.indexOf(trackId);
          const swapIdx = idx + direction;
          if (idx < 0 || swapIdx < 0 || swapIdx >= pl.trackIds.length) return pl;
          const nextIds = [...pl.trackIds];
          [nextIds[idx], nextIds[swapIdx]] = [nextIds[swapIdx], nextIds[idx]];
          const updated: PlaylistRecord = { ...pl, trackIds: nextIds, updatedAt: Date.now() };
          void savePlaylist(updated);
          return updated;
        })
      );
    },
    []
  );

  const handlePlayPlaylistLoop = useCallback(
    (playlistId: string) => {
      const playlist = playlists.find((p) => p.id === playlistId);
      if (!playlist) return;
      const validIds = playlist.trackIds.filter((id) => trackMap.has(id));
      if (validIds.length === 0) return;

      setActivePlaylistId(playlistId);
      void saveSetting('lastPlaylistId', playlistId);

      setRepeatMode('playlist');
      void saveSetting('repeatMode', 'playlist');
      if (audioRef.current) {
        audioRef.current.loop = false;
      }

      const firstId = validIds[0];
      if (currentTrackId === firstId) {
        void handleRestart();
      } else {
        shouldAutoPlayRef.current = true;
        pendingSeekRef.current = 0;
        setCurrentTrackId(firstId);
      }

      setIsLibraryOpen(false);
      showNotice(`Repeating playlist “${playlist.name}”.`);
    },
    [currentTrackId, handleRestart, playlists, showNotice, trackMap]
  );

  // Audio element event callbacks
  const handleLoadedMetadata = () => {
    const audio = audioRef.current;
    if (!audio) return;
    const validDuration = Number.isFinite(audio.duration) ? audio.duration : 0;
    setDuration(validDuration);

    if (currentTrackId && validDuration > 0 && (!currentTrack || currentTrack.duration === 0)) {
      void updateTrackDuration(currentTrackId, validDuration);
      setTracks((prev) =>
        prev.map((t) => (t.id === currentTrackId ? { ...t, duration: validDuration } : t))
      );
    }

    if (pendingSeekRef.current !== null) {
      const target = Math.min(pendingSeekRef.current, Math.max(0, validDuration - 0.5));
      pendingSeekRef.current = null;
      if (target > 0) {
        audio.currentTime = target;
        setCurrentTime(target);
      }
    }
  };

  const handleTimeUpdate = () => {
    const audio = audioRef.current;
    if (!audio || isSeeking) return;
    const time = audio.currentTime;

    // A–B favorite section repeat loop
    if (loopStart !== null && loopEnd !== null && loopEnd > loopStart + 0.5 && time >= loopEnd) {
      audio.currentTime = loopStart;
      setCurrentTime(loopStart);
      if (audio.paused) {
        void audio.play().catch(() => {});
      }
      return;
    }

    // Bulletproof Repeat One guard for Android WebViews that stall at the last ~150ms of blob URLs
    if (
      stateRef.current.repeatMode === 'one' &&
      Number.isFinite(audio.duration) &&
      audio.duration > 2 &&
      time >= audio.duration - 0.15
    ) {
      audio.loop = true;
      audio.currentTime = loopStart ?? 0;
      setCurrentTime(loopStart ?? 0);
      void audio.play().catch(() => {});
      return;
    }

    setCurrentTime(time);

    if (Math.abs(time - lastSavedPosRef.current) >= 4) {
      lastSavedPosRef.current = time;
      void saveSetting('lastPosition', time);
    }

    const now = Date.now();
    if (
      Number.isFinite(audio.duration) &&
      audio.duration > 0 &&
      now - lastMediaPosSyncRef.current >= 1000
    ) {
      lastMediaPosSyncRef.current = now;
      syncMediaPositionState({
        duration: audio.duration,
        position: time,
        playbackRate: audio.playbackRate || 1,
      });
    }
  };

  // Edit song title, artist & custom cover art handlers
  const handleOpenEditTrack = useCallback(async (track: TrackMeta) => {
    setEditingTrack(track);
    if (track.hasCover) {
      try {
        const blob = await getTrackCoverBlob(track.id);
        setEditingCoverUrl(blob ? URL.createObjectURL(blob) : null);
      } catch {
        setEditingCoverUrl(null);
      }
    } else {
      setEditingCoverUrl(null);
    }
  }, []);

  const handleCloseEditTrack = useCallback(() => {
    setEditingTrack(null);
    setEditingCoverUrl((prev) => {
      if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
      return null;
    });
  }, []);

  const handleSaveTrackDetails = useCallback(
    async (
      trackId: string,
      updates: { title: string; artist: string; coverBlob?: Blob | null }
    ) => {
      const hasCover = await updateTrackDetails(trackId, updates);
      setTracks((prev) =>
        prev.map((t) =>
          t.id === trackId
            ? { ...t, title: updates.title, artist: updates.artist, hasCover }
            : t
        )
      );
      if (trackId === currentTrackId) {
        if (updates.coverBlob === null) {
          if (coverUrlRef.current) {
            URL.revokeObjectURL(coverUrlRef.current);
            coverUrlRef.current = null;
          }
          setCurrentCoverUrl(null);
        } else if (updates.coverBlob instanceof Blob) {
          if (coverUrlRef.current) {
            URL.revokeObjectURL(coverUrlRef.current);
          }
          const url = URL.createObjectURL(updates.coverBlob);
          coverUrlRef.current = url;
          setCurrentCoverUrl(url);
        }
      }
      showNotice(`Saved “${updates.title}”.`);
    },
    [currentTrackId, showNotice]
  );

  // A–B marker helpers
  const handleSetLoopA = useCallback(() => {
    const t = audioRef.current?.currentTime ?? currentTime;
    setLoopStart(t);
    setLoopEnd((prev) => (prev !== null && prev > t + 0.5 ? prev : null));
    showNotice(`Loop start A set at ${formatTime(t)}.`);
  }, [currentTime, showNotice]);

  const handleSetLoopB = useCallback(() => {
    if (loopStart === null) return;
    const t = audioRef.current?.currentTime ?? currentTime;
    if (t <= loopStart + 0.5) {
      showNotice('Point B needs to be after point A.');
      return;
    }
    setLoopEnd(t);
    showNotice(`Looping section ${formatTime(loopStart)}–${formatTime(t)}.`);
  }, [currentTime, loopStart, showNotice]);

  const handleClearLoopAB = useCallback(() => {
    setLoopStart(null);
    setLoopEnd(null);
    showNotice('Section loop cleared.');
  }, [showNotice]);

  const handleEnded = () => {
    const { repeatMode: mode, queue: activeQueue, currentTrackId: activeId } = stateRef.current;

    // Bulletproof Repeat One: restart immediately (with retry if focus briefly blipped)
    if (mode === 'one') {
      const activeMeta =
        activeQueue.find((t) => t.id === activeId) ??
        stateRef.current.tracks.find((t) => t.id === activeId);
      if (activeMeta?.youtubeId) {
        ytStageRef.current?.seekTo(loopStart ?? 0);
        ytStageRef.current?.play();
        setCurrentTime(loopStart ?? 0);
        return;
      }

      const audio = audioRef.current;
      if (audio) {
        const restartAt = loopStart ?? 0;
        audio.loop = true;
        audio.currentTime = restartAt;
        setCurrentTime(restartAt);
        audio.play().catch(() => {
          window.setTimeout(() => {
            const retryAudio = audioRef.current;
            if (!retryAudio || stateRef.current.repeatMode !== 'one') return;
            retryAudio.loop = true;
            retryAudio.currentTime = restartAt;
            void retryAudio.play().catch(() => {});
          }, 150);
        });
      }
      return;
    }

    // In Repeat Playlist mode, advance strictly in order and loop around forever.
    if (mode === 'playlist' && activeQueue.length > 0) {
      if (activeQueue.length === 1) {
        const audio = audioRef.current;
        if (audio) {
          audio.currentTime = loopStart ?? 0;
          void audio.play().catch(() => {});
        }
        return;
      }
      const idx = activeQueue.findIndex((t) => t.id === activeId);
      const nextTrack = activeQueue[(idx + 1) % activeQueue.length];
      if (nextTrack) {
        shouldAutoPlayRef.current = true;
        pendingSeekRef.current = 0;
        setCurrentTime(0);
        setCurrentTrackId(nextTrack.id);
        return;
      }
    }

    // Otherwise stop cleanly without randomly switching songs.
    setIsPlaying(false);
    setCurrentTime(0);
  };

  const handleAudioError = () => {
    setIsPlaying(false);
    const code = audioRef.current?.error?.code;
    if (code === 2) {
      showNotice('Could not read the saved audio file. Try re-adding it once.', 5500);
    } else if (code === 3) {
      showNotice('Audio file could not be decoded. Re-add the song or try MP3/M4A.', 5500);
    } else if (code === 4) {
      showNotice('Saved file is missing or unsupported. Re-add it once to save offline.', 5500);
    } else {
      showNotice('Could not play this audio file. Try re-adding it once.', 5500);
    }
  };

  // Drag & drop audio files anywhere on desktop
  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingFile(false);
    if (e.dataTransfer?.files?.length) {
      void handleFilesSelected(e.dataTransfer.files);
    }
  };

  const progressRatio = duration > 0 ? Math.min(1, Math.max(0, currentTime / duration)) : 0;
  const progressPct = `${(progressRatio * 100).toFixed(2)}%`;
  const effectiveVolume = muted ? 0 : volume;
  const volumePct = `${(effectiveVolume * 100).toFixed(0)}%`;

  const hasAtmosphereActive =
    rainEnabled ||
    Math.abs(playbackRate - 1) > 0.01 ||
    reverbAmount > 0.01 ||
    (loopStart !== null && loopEnd !== null);

  const modeSummary =
    loopStart !== null && loopEnd !== null
      ? `Looping ${formatTime(loopStart)}–${formatTime(loopEnd)}`
      : repeatMode === 'one'
        ? 'Repeating one song'
        : repeatMode === 'playlist'
          ? activePlaylist
            ? `Looping ${activePlaylist.name}`
            : 'Repeating library'
          : 'Single play';

  return (
    <div
      className="relative min-h-dvh w-full bg-[#02050a] text-[#e8f0fe] overflow-x-hidden flex flex-col lg:flex-row"
      onDragOver={(e) => {
        e.preventDefault();
        if (!isDraggingFile) setIsDraggingFile(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget.contains(e.relatedTarget as Node)) return;
        setIsDraggingFile(false);
      }}
      onDrop={handleDrop}
    >
      {/* Hidden native HTML5 Audio Engine */}
      <audio
        ref={audioRef}
        preload="metadata"
        playsInline
        loop={repeatMode === 'one'}
        onPlay={() => {
          const audio = audioRef.current;
          if (audio) {
            audio.loop = stateRef.current.repeatMode === 'one';
          }
          manualPauseRef.current = false;
          pausedByTransientLossRef.current = false;
          if (transientResumeTimerRef.current) {
            window.clearTimeout(transientResumeTimerRef.current);
            transientResumeTimerRef.current = null;
          }
          setIsPlaying(true);
          void ensureNotificationPermission();
          syncMediaPlaybackState('playing');
        }}
        onPause={() => {
          setIsPlaying(false);
          syncMediaPlaybackState('paused');
          // Safety net: if a message notification silently paused WebView audio without user intent,
          // automatically resume instead of forcing the user to reopen the app.
          const audio = audioRef.current;
          if (!manualPauseRef.current && audio && !audio.ended && audio.src) {
            if (transientResumeTimerRef.current) {
              window.clearTimeout(transientResumeTimerRef.current);
            }
            transientResumeTimerRef.current = window.setTimeout(() => {
              transientResumeTimerRef.current = null;
              const currentAudio = audioRef.current;
              if (
                !manualPauseRef.current &&
                currentAudio &&
                currentAudio.paused &&
                !currentAudio.ended &&
                currentAudio.src
              ) {
                currentAudio.loop = stateRef.current.repeatMode === 'one';
                syncMediaPlaybackState('playing');
                void currentAudio.play().catch(() => {
                  syncMediaPlaybackState('paused');
                });
              }
            }, 1100);
          }
        }}
        onLoadedMetadata={handleLoadedMetadata}
        onTimeUpdate={handleTimeUpdate}
        onEnded={handleEnded}
        onError={handleAudioError}
        onWaiting={() => {
          // Keep UI quiet on local blobs; handle genuine interruptions smoothly
        }}
      />

      {/* Permanently mounted audio/* file input (never unmounted while picker is open) */}
      <input
        id={FILE_INPUT_ID}
        ref={fileInputRef}
        type="file"
        accept="audio/*"
        multiple
        className="sr-only"
        onChange={(e) => void handleFilesSelected(e.target.files)}
      />

      {/* Permanently mounted fallback input for Android videos / untagged audio MIME types */}
      <input
        id={FILE_INPUT_ANY_ID}
        ref={fileInputAnyRef}
        type="file"
        multiple
        className="sr-only"
        onChange={(e) => void handleFilesSelected(e.target.files)}
      />

      {/* Lightweight midnight-blue backdrop (pure CSS gradient on mobile to save RAM) */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
        <img
          src={RAIN_BACKDROP_SRC}
          alt=""
          referrerPolicy="no-referrer"
          className="hidden sm:block w-full h-full object-cover opacity-[0.42] scale-105"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 50% 34%, rgba(28, 78, 158, 0.28) 0%, rgba(5, 13, 28, 0.72) 46%, rgba(2, 5, 10, 0.98) 84%)',
          }}
        />
      </div>

      {/* Desktop drag-and-drop overlay */}
      {isDraggingFile && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-[#02050a]/90">
          <div className="px-10 py-8 rounded-3xl border border-dashed border-[#60a5fa]/60 bg-[#0a1930]/80 text-center">
            <Upload className="w-8 h-8 text-[#93c5fd] mx-auto mb-3" />
            <p
              className="text-lg font-medium text-[#dbeafe]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Drop MP3 files to save & loop
            </p>
          </div>
        </div>
      )}

      {/* Main Player Sanctuary */}
      <div className="relative z-10 flex-1 flex flex-col min-h-dvh">
        {/* Minimal single-row header */}
        <header className="pt-safe px-5 sm:px-8 h-[60px] flex items-center justify-between gap-4 shrink-0">
          <span
            className="text-xl font-semibold tracking-tight text-[#e8f0fe] whitespace-nowrap shrink-0"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Loop
          </span>

          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            {!isInstalled && (isInstallable || isIOS) && (
              <button
                type="button"
                onClick={() => {
                  if (isInstallable) {
                    void install();
                  } else {
                    setIsInstallGuideOpen(true);
                  }
                }}
                aria-label="Install Loop app"
                className="min-h-[40px] px-3 rounded-full text-xs font-medium text-[#93c5fd] hover:text-[#dbeafe] hover:bg-[#93c5fd]/10 flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span className="hidden sm:inline">Install</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setIsAtmosphereOpen(true)}
              aria-label="Open atmosphere, rain, and A–B loop controls"
              className={`min-h-[40px] px-3 rounded-full flex items-center gap-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                hasAtmosphereActive
                  ? 'bg-[#2563eb]/25 text-[#dbeafe]'
                  : 'text-[#93c5fd]/80 hover:text-[#dbeafe] hover:bg-[#93c5fd]/10'
              }`}
            >
              <CloudRain className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">Sound</span>
            </button>

            <button
              type="button"
              onClick={() => setIsTimerOpen(true)}
              aria-label="Open sleep timer"
              className={`min-h-[40px] px-3 rounded-full flex items-center gap-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                timerRemainingMs !== null
                  ? 'bg-[#2563eb]/25 text-[#dbeafe]'
                  : 'text-[#93c5fd]/80 hover:text-[#dbeafe] hover:bg-[#93c5fd]/10'
              }`}
            >
              <Moon className="w-4 h-4 shrink-0" />
              <span className="tabular-nums" style={timerRemainingMs !== null ? { fontFamily: 'var(--font-mono)' } : undefined}>
                {timerRemainingMs !== null ? formatCountdown(timerRemainingMs) : 'Timer'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setIsAddMusicOpen(true)}
              disabled={isUploading}
              aria-label="Add music"
              className="min-h-[40px] min-w-[40px] sm:px-3.5 rounded-full bg-[#10264a] hover:bg-[#18386b] text-[#dbeafe] flex items-center justify-center gap-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <Upload className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">{isUploading ? 'Adding...' : 'Add music'}</span>
            </button>

            <button
              type="button"
              onClick={() => setIsLibraryOpen(true)}
              aria-label="Open library and playlists"
              className="lg:hidden min-h-[44px] min-w-[44px] rounded-full text-[#93c5fd]/85 hover:text-[#dbeafe] hover:bg-[#93c5fd]/10 flex items-center justify-center transition-colors shrink-0 cursor-pointer"
            >
              <ListMusic className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Subtle transient feedback line */}
        <div className="h-7 px-6 flex items-center justify-center shrink-0">
          {notice && (
            <div
              role="status"
              aria-live="polite"
              className="flex items-center gap-2 text-xs text-[#bfdbfe] max-w-full"
            >
              <span className="truncate">{notice}</span>
              <button
                type="button"
                onClick={() => setNotice(null)}
                aria-label="Dismiss message"
                className="text-[#93c5fd]/60 hover:text-[#e8f0fe] cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Center Stage: Vinyl + Song Info + Primary Controls */}
        <main className="flex-1 flex flex-col items-center justify-center px-6 sm:px-10 pb-safe max-w-xl mx-auto w-full gap-7 sm:gap-8">
          {/* Center Artwork: Official YouTube Player for YT links, Rotating Rainy-Blue Vinyl for local audio */}
          {currentTrack?.youtubeId ? (
            <YouTubeStage
              ref={ytStageRef}
              videoId={currentTrack.youtubeId}
              autoPlay={shouldAutoPlayRef.current || isPlaying}
              repeatOne={repeatMode === 'one'}
              volume={volume}
              muted={muted}
              playbackRate={playbackRate}
              isPlaying={isPlaying}
              onPlayStateChange={(playing) => {
                setIsPlaying(playing);
                if (playing) shouldAutoPlayRef.current = false;
              }}
              onProgress={(cur, dur) => {
                if (isSeeking) return;
                if (
                  loopStart !== null &&
                  loopEnd !== null &&
                  loopEnd > loopStart + 0.5 &&
                  cur >= loopEnd
                ) {
                  ytStageRef.current?.seekTo(loopStart);
                  setCurrentTime(loopStart);
                  return;
                }
                setCurrentTime(cur);
                if (dur > 0) setDuration(dur);
              }}
              onEnded={handleEnded}
              onError={(msg) => showNotice(msg, 5500)}
            />
          ) : (
            <VinylDisc
              isPlaying={isPlaying}
              hasTrack={Boolean(currentTrack)}
              artworkSrc={
                discStyle === 'gif'
                  ? CENTER_GIF_SRC
                  : currentCoverUrl || VINYL_ARTWORK_SRC
              }
              fallbackArtworkSrc={currentCoverUrl || VINYL_ARTWORK_SRC}
              isGif={discStyle === 'gif'}
              progressRatio={progressRatio}
              repeatOneActive={repeatMode === 'one'}
              onPrimaryClick={() => void togglePlayPause()}
              trackTitle={currentTrack?.title}
            />
          )}

          {/* Track Title & Quiet Metadata */}
          <div className="w-full text-center space-y-1.5 min-h-[60px]">
            <h1
              className="text-[24px] sm:text-[28px] font-semibold text-[#f1f6ff] tracking-tight leading-tight truncate"
              style={{ fontFamily: 'var(--font-display)', textWrap: 'balance' }}
            >
              {currentTrack
                ? currentTrack.title
                : isBooted
                  ? 'Add a song to loop'
                  : 'Loading your library...'}
            </h1>
            <p className="text-sm text-[#93c5fd]/70 flex items-center justify-center gap-2 truncate">
              <span className="truncate">
                {currentTrack ? currentTrack.artist : 'Zero interruptions, plays anywhere'}
              </span>
              {currentTrack && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="whitespace-nowrap shrink-0 text-[#93c5fd]/85">
                    {modeSummary}
                  </span>
                </>
              )}
            </p>
          </div>

          {/* Interactive Progress Scrubber & Timestamps */}
          <div className="w-full space-y-1">
            <div className="relative w-full">
              {duration > 0 && loopStart !== null && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 -translate-y-1/2 h-2.5 rounded-full bg-[#60a5fa]/35"
                  style={{
                    left: `${Math.min(100, (loopStart / duration) * 100)}%`,
                    width:
                      loopEnd !== null && loopEnd > loopStart
                        ? `${Math.max(1, ((loopEnd - loopStart) / duration) * 100)}%`
                        : '3px',
                  }}
                />
              )}
              <input
                type="range"
                aria-label="Playback progress"
                min={0}
                max={duration > 0 ? duration : 100}
                step={0.1}
                value={duration > 0 ? Math.min(currentTime, duration) : 0}
                disabled={!currentTrack || duration <= 0}
                onChange={(e) => {
                  const nextTime = Number(e.target.value);
                  setIsSeeking(true);
                  setCurrentTime(nextTime);
                }}
                onPointerUp={(e) => {
                  const nextTime = Number((e.target as HTMLInputElement).value);
                  if (currentTrack?.youtubeId) {
                    ytStageRef.current?.seekTo(nextTime);
                  } else if (audioRef.current) {
                    audioRef.current.currentTime = nextTime;
                  }
                  setIsSeeking(false);
                }}
                onKeyUp={(e) => {
                  const nextTime = Number((e.target as HTMLInputElement).value);
                  if (currentTrack?.youtubeId) {
                    ytStageRef.current?.seekTo(nextTime);
                  } else if (audioRef.current) {
                    audioRef.current.currentTime = nextTime;
                  }
                  setIsSeeking(false);
                }}
                className="loop-slider disabled:opacity-40 relative z-10"
                style={
                  {
                    '--slider-track': `linear-gradient(to right, #4a8fe7 0%, #93c5fd ${progressPct}, rgba(147,197,253,0.16) ${progressPct}, rgba(147,197,253,0.16) 100%)`,
                  } as React.CSSProperties
                }
              />
            </div>
            <div
              className="flex items-center justify-between text-[12px] text-[#93c5fd]/65 tabular-nums px-0.5"
              style={{ fontFamily: 'var(--font-mono)' }}
            >
              <span>{formatTime(currentTime)}</span>
              {loopStart !== null && loopEnd !== null && (
                <button
                  type="button"
                  onClick={handleClearLoopAB}
                  className="text-[11px] text-[#93c5fd] hover:text-[#dbeafe] cursor-pointer"
                  style={{ fontFamily: 'var(--font-sans)' }}
                >
                  A–B on · Clear
                </button>
              )}
              <span>{duration > 0 ? formatTime(duration) : '--:--'}</span>
            </div>
          </div>

          {/* Primary Transport Controls — Large Central Play/Pause & Prominent Repeat One */}
          <div className="w-full flex items-center justify-between sm:justify-center sm:gap-5 max-w-sm mx-auto">
            {/* Restart current song */}
            <button
              type="button"
              onClick={() => void handleRestart()}
              disabled={!currentTrack}
              aria-label="Restart song"
              title="Restart"
              className="min-h-[48px] min-w-[48px] rounded-full flex items-center justify-center text-[#93c5fd]/75 hover:text-[#dbeafe] hover:bg-[#93c5fd]/10 active:scale-95 transition disabled:opacity-30 cursor-pointer"
            >
              <RotateCcw className="w-5 h-5" />
            </button>

            {/* Previous track (if queue > 1) */}
            <button
              type="button"
              onClick={() => playAdjacentTrack(-1, isPlaying)}
              disabled={queue.length === 0}
              aria-label="Previous song"
              title="Previous"
              className="min-h-[48px] min-w-[48px] rounded-full flex items-center justify-center text-[#dbeafe]/80 hover:text-white hover:bg-[#93c5fd]/10 active:scale-95 transition disabled:opacity-30 cursor-pointer"
            >
              <SkipBack className="w-5 h-5" />
            </button>

            {/* Dominant central Play / Pause */}
            <button
              type="button"
              onClick={() => void togglePlayPause()}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="w-[74px] h-[74px] sm:w-[80px] sm:h-[80px] rounded-full flex items-center justify-center text-[#02050a] bg-gradient-to-br from-[#dbeafe] via-[#93c5fd] to-[#3b82f6] shadow-[0_14px_40px_-8px_rgba(59,130,246,0.68),0_0_0_1px_rgba(219,234,254,0.45)] hover:brightness-105 active:scale-95 transition cursor-pointer shrink-0"
            >
              {isPlaying ? (
                <Pause className="w-8 h-8 fill-current" />
              ) : (
                <Play className="w-8 h-8 fill-current ml-0.5" />
              )}
            </button>

            {/* Next track */}
            <button
              type="button"
              onClick={() => playAdjacentTrack(1, isPlaying)}
              disabled={queue.length === 0}
              aria-label="Next song"
              title="Next"
              className="min-h-[48px] min-w-[48px] rounded-full flex items-center justify-center text-[#dbeafe]/80 hover:text-white hover:bg-[#93c5fd]/10 active:scale-95 transition disabled:opacity-30 cursor-pointer"
            >
              <SkipForward className="w-5 h-5" />
            </button>

            {/* Prominent Repeat One toggle */}
            <button
              type="button"
              onClick={toggleRepeatOne}
              aria-label={
                repeatMode === 'one'
                  ? 'Repeat one active — tap to repeat playlist'
                  : 'Tap to repeat one song forever'
              }
              aria-pressed={repeatMode === 'one'}
              title={repeatMode === 'one' ? 'Repeating one song' : 'Repeat one'}
              className={`min-h-[48px] min-w-[48px] rounded-full flex items-center justify-center active:scale-95 transition cursor-pointer ${
                repeatMode === 'one'
                  ? 'bg-[#2563eb] text-white shadow-[0_0_24px_rgba(37,99,235,0.65)] ring-1 ring-[#93c5fd]/55'
                  : 'text-[#93c5fd]/70 hover:text-[#dbeafe] hover:bg-[#93c5fd]/10'
              }`}
            >
              <Repeat1 className="w-5 h-5" />
            </button>
          </div>

          {/* Quiet secondary control row: Explicit Repeat Mode button + Volume slider */}
          <div className="w-full max-w-sm flex items-center justify-between gap-4 pt-1 pb-2">
            {/* Explicit Repeat Mode cycle button (Repeat One / Repeat Playlist / Off) */}
            <button
              type="button"
              onClick={cycleRepeatMode}
              className={`min-h-[40px] px-3.5 rounded-full text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                repeatMode === 'one'
                  ? 'bg-[#2563eb]/20 text-[#dbeafe] ring-1 ring-[#60a5fa]/40'
                  : repeatMode === 'playlist'
                    ? 'bg-[#1d4ed8]/20 text-[#bfdbfe] ring-1 ring-[#60a5fa]/30'
                    : 'text-[#93c5fd]/65 hover:text-[#e8f0fe] hover:bg-[#93c5fd]/10'
              }`}
            >
              {repeatMode === 'one' ? (
                <>
                  <Repeat1 className="w-3.5 h-3.5 text-[#93c5fd]" />
                  <span>Repeat 1</span>
                </>
              ) : repeatMode === 'playlist' ? (
                <>
                  <Repeat className="w-3.5 h-3.5 text-[#93c5fd]" />
                  <span>Repeat list</span>
                </>
              ) : (
                <>
                  <Repeat className="w-3.5 h-3.5" />
                  <span>Repeat off</span>
                </>
              )}
            </button>

            {/* Volume slider */}
            <div className="flex items-center gap-2 flex-1 max-w-[168px]">
              <button
                type="button"
                onClick={() =>
                  setMuted((prev) => {
                    const next = !prev;
                    void saveSetting('muted', next);
                    return next;
                  })
                }
                aria-label={muted || volume === 0 ? 'Unmute' : 'Mute'}
                className="min-h-[40px] min-w-[36px] flex items-center justify-center rounded-full text-[#93c5fd]/75 hover:text-[#dbeafe] transition-colors shrink-0 cursor-pointer"
              >
                {muted || volume === 0 ? (
                  <VolumeX className="w-4 h-4" />
                ) : (
                  <Volume2 className="w-4 h-4" />
                )}
              </button>
              <input
                type="range"
                aria-label="Volume"
                min={0}
                max={1}
                step={0.01}
                value={effectiveVolume}
                onChange={(e) => {
                  const next = Number(e.target.value);
                  setVolume(next);
                  baseVolumeRef.current = next;
                  if (muted && next > 0) {
                    setMuted(false);
                    void saveSetting('muted', false);
                  }
                  void saveSetting('volume', next);
                }}
                className="loop-slider"
                style={
                  {
                    '--slider-track': `linear-gradient(to right, #3b82f6 0%, #93c5fd ${volumePct}, rgba(147,197,253,0.16) ${volumePct}, rgba(147,197,253,0.16) 100%)`,
                  } as React.CSSProperties
                }
              />
            </div>
          </div>
        </main>
      </div>

      {/* Desktop Integrated Library & Playlist Sidebar */}
      <aside className="hidden lg:flex lg:flex-col relative z-10 w-[370px] xl:w-[410px] h-dvh sticky top-0 border-l border-[#93c5fd]/10 bg-[#040b18]/80 backdrop-blur-xl shrink-0">
        <PlaylistPanel
          tracks={tracks}
          playlists={playlists}
          activePlaylistId={activePlaylistId}
          currentTrackId={currentTrackId}
          isPlaying={isPlaying}
          isUploading={isUploading}
          storageStats={storageStats}
          onUploadClick={() => setIsAddMusicOpen(true)}
          onSelectTrack={handleSelectTrack}
          onEditTrack={(track) => void handleOpenEditTrack(track)}
          onDeleteTrack={(id) => void handleDeleteTrack(id)}
          onSelectPlaylist={(id) => {
            setActivePlaylistId(id);
            void saveSetting('lastPlaylistId', id);
          }}
          onCreatePlaylist={(name) => void handleCreatePlaylist(name)}
          onDeletePlaylist={(id) => void handleDeletePlaylist(id)}
          onToggleTrackInPlaylist={handleToggleTrackInPlaylist}
          onMoveTrackInPlaylist={handleMoveTrackInPlaylist}
          onPlayPlaylistLoop={handlePlayPlaylistLoop}
          onOpenAbout={() => setIsAboutOpen(true)}
          variant="sidebar"
        />
      </aside>

      {/* Mobile Library & Playlist Bottom Sheet */}
      {isLibraryOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 flex items-end bg-[#010308]/85"
          onClick={() => setIsLibraryOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Library and playlists"
        >
          <div
            className="animate-sheet-in w-full h-[80dvh] rounded-t-3xl bg-[#050e1f] border-t border-[#93c5fd]/15 shadow-[0_-18px_60px_rgba(0,0,0,0.85)] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <PlaylistPanel
              tracks={tracks}
              playlists={playlists}
              activePlaylistId={activePlaylistId}
              currentTrackId={currentTrackId}
              isPlaying={isPlaying}
              isUploading={isUploading}
              storageStats={storageStats}
              onUploadClick={() => {
                setIsLibraryOpen(false);
                setIsAddMusicOpen(true);
              }}
              onSelectTrack={handleSelectTrack}
              onEditTrack={(track) => void handleOpenEditTrack(track)}
              onDeleteTrack={(id) => void handleDeleteTrack(id)}
              onSelectPlaylist={(id) => {
                setActivePlaylistId(id);
                void saveSetting('lastPlaylistId', id);
              }}
              onCreatePlaylist={(name) => void handleCreatePlaylist(name)}
              onDeletePlaylist={(id) => void handleDeletePlaylist(id)}
              onToggleTrackInPlaylist={handleToggleTrackInPlaylist}
              onMoveTrackInPlaylist={handleMoveTrackInPlaylist}
              onPlayPlaylistLoop={handlePlayPlaylistLoop}
              onOpenAbout={() => {
                setIsLibraryOpen(false);
                setIsAboutOpen(true);
              }}
              onCloseMobile={() => setIsLibraryOpen(false)}
              variant="sheet"
            />
          </div>
        </div>
      )}

      {/* Atmosphere, Ambient Rain, Slowed + Reverb & A–B Loop Sheet */}
      <AtmosphereSheet
        isOpen={isAtmosphereOpen}
        onClose={() => setIsAtmosphereOpen(false)}
        rainEnabled={rainEnabled}
        activeSound={ambientSound}
        rainVolume={rainVolume}
        onToggleRain={() => setRainEnabled((prev) => !prev)}
        onSelectSound={(sound) => {
          if (rainEnabled && ambientSound === sound) {
            setRainEnabled(false);
            return;
          }
          setAmbientSound(sound);
          void saveSetting('ambientSound', sound);
          setRainEnabled(true);
        }}
        onRainVolumeChange={(val) => {
          setRainVolume(val);
          void saveSetting('rainVolume', val);
        }}
        discStyle={discStyle}
        onDiscStyleChange={(style) => {
          setDiscStyle(style);
          void saveSetting('discStyle', style);
        }}
        playbackRate={playbackRate}
        onPlaybackRateChange={(rate) => {
          setPlaybackRate(rate);
          void saveSetting('playbackRate', rate);
        }}
        reverbAmount={reverbAmount}
        onReverbAmountChange={setReverbAmount}
        loopStart={loopStart}
        loopEnd={loopEnd}
        hasTrack={Boolean(currentTrack)}
        currentTime={currentTime}
        onSetLoopA={handleSetLoopA}
        onSetLoopB={handleSetLoopB}
        onClearLoopAB={handleClearLoopAB}
        onApplySlowedReverbPreset={() => {
          setPlaybackRate(0.85);
          void saveSetting('playbackRate', 0.85);
          setReverbAmount(0.42);
          showNotice('Slowed + reverb preset on.');
        }}
        onResetSound={() => {
          setPlaybackRate(1.0);
          void saveSetting('playbackRate', 1.0);
          setReverbAmount(0);
          showNotice('Playback speed and reverb reset.');
        }}
      />

      {/* Sleep Timer Sheet / Modal */}
      <TimerSheet
        isOpen={isTimerOpen}
        activeMinutes={timerMinutes}
        remainingMs={timerRemainingMs}
        onSelect={handleSelectTimer}
        onClose={() => setIsTimerOpen(false)}
      />

      {/* Custom Cover Art & Title Editor Modal */}
      <EditTrackModal
        track={editingTrack}
        currentCoverUrl={editingCoverUrl}
        defaultArtworkUrl={VINYL_ARTWORK_SRC}
        onSave={handleSaveTrackDetails}
        onClose={handleCloseEditTrack}
      />

      {/* Universal Add Music Sheet (YouTube links + direct audio URLs + local pickers) */}
      <AddMusicSheet
        isOpen={isAddMusicOpen}
        isUploading={isUploading}
        fileInputId={FILE_INPUT_ID}
        fileInputAnyId={FILE_INPUT_ANY_ID}
        supportsFileSystemAccess={supportsFileSystemAccess}
        onOpenSystemPicker={() => void handleOpenSystemPicker()}
        onAddYouTube={(videoId, title) => void handleAddYouTube(videoId, title)}
        onAddLink={(url, title) => void handleAddAudioLink(url, title)}
        onClose={() => setIsAddMusicOpen(false)}
      />

      {/* About & Privacy modal for commercial store readiness */}
      <AboutModal
        isOpen={isAboutOpen}
        onClose={() => setIsAboutOpen(false)}
      />

      {/* iOS Home Screen Install Guide Modal */}
      <InstallGuideModal
        isOpen={isInstallGuideOpen}
        onClose={() => setIsInstallGuideOpen(false)}
      />
    </div>
  );
}
