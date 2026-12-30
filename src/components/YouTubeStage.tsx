import React, { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { loadYouTubeIframeApi, type YTPlayerInstance } from '../lib/youtube';

export interface YouTubeStageHandle {
  play: () => void;
  pause: () => void;
  seekTo: (seconds: number) => void;
  setVolume: (volume0to1: number) => void;
  setMuted: (muted: boolean) => void;
  setPlaybackRate: (rate: number) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
}

interface YouTubeStageProps {
  videoId: string;
  autoPlay: boolean;
  repeatOne: boolean;
  volume: number;
  muted: boolean;
  playbackRate: number;
  isPlaying: boolean;
  onPlayStateChange: (playing: boolean) => void;
  onProgress: (currentTime: number, duration: number) => void;
  onEnded: () => void;
  onError: (message: string) => void;
}

export const YouTubeStage = forwardRef<YouTubeStageHandle, YouTubeStageProps>(
  (
    {
      videoId,
      autoPlay,
      repeatOne,
      volume,
      muted,
      playbackRate,
      isPlaying,
      onPlayStateChange,
      onProgress,
      onEnded,
      onError,
    },
    ref
  ) => {
    const hostRef = useRef<HTMLDivElement | null>(null);
    const playerRef = useRef<YTPlayerInstance | null>(null);
    const readyRef = useRef(false);

    const callbacksRef = useRef({
      repeatOne,
      volume,
      muted,
      playbackRate,
      autoPlay,
      onPlayStateChange,
      onProgress,
      onEnded,
      onError,
    });
    callbacksRef.current = {
      repeatOne,
      volume,
      muted,
      playbackRate,
      autoPlay,
      onPlayStateChange,
      onProgress,
      onEnded,
      onError,
    };

    useImperativeHandle(ref, () => ({
      play: () => {
        if (!readyRef.current) return;
        try {
          playerRef.current?.playVideo();
        } catch {
          // Ignore transient player states
        }
      },
      pause: () => {
        if (!readyRef.current) return;
        try {
          playerRef.current?.pauseVideo();
        } catch {
          // Ignore
        }
      },
      seekTo: (seconds: number) => {
        if (!readyRef.current) return;
        try {
          playerRef.current?.seekTo(Math.max(0, seconds), true);
        } catch {
          // Ignore
        }
      },
      setVolume: (vol: number) => {
        if (!readyRef.current) return;
        try {
          playerRef.current?.setVolume(Math.round(Math.max(0, Math.min(1, vol)) * 100));
        } catch {
          // Ignore
        }
      },
      setMuted: (isMuted: boolean) => {
        if (!readyRef.current) return;
        try {
          if (isMuted) playerRef.current?.mute();
          else playerRef.current?.unMute();
        } catch {
          // Ignore
        }
      },
      setPlaybackRate: (rate: number) => {
        if (!readyRef.current) return;
        try {
          // YouTube official player supports discrete rates closest to target (0.75, 1, 1.25...)
          const supported = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2];
          const nearest = supported.reduce((best, curr) =>
            Math.abs(curr - rate) < Math.abs(best - rate) ? curr : best
          );
          playerRef.current?.setPlaybackRate(nearest);
        } catch {
          // Ignore
        }
      },
      getCurrentTime: () => {
        if (!readyRef.current) return 0;
        try {
          return playerRef.current?.getCurrentTime() ?? 0;
        } catch {
          return 0;
        }
      },
      getDuration: () => {
        if (!readyRef.current) return 0;
        try {
          return playerRef.current?.getDuration() ?? 0;
        } catch {
          return 0;
        }
      },
    }));

    // Mount / swap video cleanly using YouTube's official IFrame Player API
    useEffect(() => {
      let cancelled = false;

      async function initOrLoad() {
        if (readyRef.current && playerRef.current) {
          try {
            if (callbacksRef.current.autoPlay) {
              playerRef.current.loadVideoById(videoId);
            } else {
              playerRef.current.cueVideoById(videoId);
            }
          } catch {
            // Fall through to full re-init if needed
          }
          return;
        }

        try {
          const YT = await loadYouTubeIframeApi();
          if (cancelled || !hostRef.current) return;

          // Clear container before creating new player iframe
          hostRef.current.innerHTML = '';
          const mountNode = document.createElement('div');
          hostRef.current.appendChild(mountNode);

          const player = new YT.Player(mountNode, {
            videoId,
            width: '100%',
            height: '100%',
            playerVars: {
              autoplay: callbacksRef.current.autoPlay ? 1 : 0,
              controls: 1,
              rel: 0,
              playsinline: 1,
              modestbranding: 1,
              enablejsapi: 1,
              origin: window.location.origin,
            },
            events: {
              onReady: (e) => {
                if (cancelled) return;
                readyRef.current = true;
                playerRef.current = e.target;
                try {
                  e.target.setVolume(Math.round(callbacksRef.current.volume * 100));
                  if (callbacksRef.current.muted) e.target.mute();
                  else e.target.unMute();
                  if (callbacksRef.current.playbackRate < 0.95) {
                    e.target.setPlaybackRate(0.75);
                  }
                  const dur = e.target.getDuration();
                  if (Number.isFinite(dur) && dur > 0) {
                    callbacksRef.current.onProgress(0, dur);
                  }
                } catch {
                  // Ignore initialization quirks
                }
              },
              onStateChange: (e) => {
                if (cancelled) return;
                // 1 = PLAYING, 2 = PAUSED, 0 = ENDED
                if (e.data === 1) {
                  callbacksRef.current.onPlayStateChange(true);
                  try {
                    const dur = e.target.getDuration();
                    const pos = e.target.getCurrentTime();
                    if (Number.isFinite(dur) && dur > 0) {
                      callbacksRef.current.onProgress(pos, dur);
                    }
                  } catch {
                    // Ignore
                  }
                } else if (e.data === 2) {
                  callbacksRef.current.onPlayStateChange(false);
                } else if (e.data === 0) {
                  if (callbacksRef.current.repeatOne) {
                    try {
                      e.target.seekTo(0, true);
                      e.target.playVideo();
                    } catch {
                      callbacksRef.current.onEnded();
                    }
                  } else {
                    callbacksRef.current.onEnded();
                  }
                }
              },
              onError: (e) => {
                if (cancelled) return;
                callbacksRef.current.onPlayStateChange(false);
                if (e.data === 101 || e.data === 150) {
                  callbacksRef.current.onError(
                    'The uploader disabled embedded playback for this video. Try another YouTube upload or lyric video.'
                  );
                } else if (e.data === 100) {
                  callbacksRef.current.onError('This YouTube video is private or unavailable.');
                } else {
                  callbacksRef.current.onError('Could not play this YouTube link.');
                }
              },
            },
          });

          playerRef.current = player;
        } catch {
          if (!cancelled) {
            callbacksRef.current.onError('Could not load YouTube player. Check your connection.');
          }
        }
      }

      void initOrLoad();

      return () => {
        cancelled = true;
      };
    }, [videoId]);

    // Destroy player cleanly when unmounting YouTubeStage
    useEffect(() => {
      return () => {
        readyRef.current = false;
        try {
          playerRef.current?.destroy();
        } catch {
          // Ignore
        }
        playerRef.current = null;
      };
    }, []);

    // Sync volume, mute, and playback speed changes to active YouTube player
    useEffect(() => {
      if (!readyRef.current || !playerRef.current) return;
      try {
        playerRef.current.setVolume(Math.round(Math.max(0, Math.min(1, volume)) * 100));
        if (muted) playerRef.current.mute();
        else playerRef.current.unMute();
      } catch {
        // Ignore
      }
    }, [volume, muted]);

    useEffect(() => {
      if (!readyRef.current || !playerRef.current) return;
      try {
        const supported = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2];
        const nearest = supported.reduce((best, curr) =>
          Math.abs(curr - playbackRate) < Math.abs(best - playbackRate) ? curr : best
        );
        playerRef.current.setPlaybackRate(nearest);
      } catch {
        // Ignore
      }
    }, [playbackRate]);

    // Smooth progress polling while playing so progress bar, timestamps, and A–B loop stay live
    useEffect(() => {
      if (!isPlaying) return;
      const timer = window.setInterval(() => {
        if (!readyRef.current || !playerRef.current) return;
        try {
          const cur = playerRef.current.getCurrentTime();
          const dur = playerRef.current.getDuration();
          if (Number.isFinite(cur) && Number.isFinite(dur) && dur > 0) {
            callbacksRef.current.onProgress(cur, dur);
          }
        } catch {
          // Ignore
        }
      }, 250);
      return () => window.clearInterval(timer);
    }, [isPlaying]);

    return (
      <div className="relative w-full max-w-[440px] mx-auto select-none">
        {/* Ambient midnight-blue glow behind the visible YouTube player */}
        <div
          aria-hidden="true"
          data-playing={isPlaying ? 'true' : 'false'}
          className="rain-halo pointer-events-none absolute -inset-6 rounded-[40px] transition-opacity duration-700"
          style={{
            background: repeatOne
              ? 'radial-gradient(circle, rgba(59,130,246,0.34) 0%, rgba(30,78,140,0.16) 46%, rgba(2,5,10,0) 76%)'
              : 'radial-gradient(circle, rgba(37,99,235,0.22) 0%, rgba(15,43,89,0.1) 48%, rgba(2,5,10,0) 76%)',
          }}
        />
        <div className="relative w-full aspect-video rounded-3xl overflow-hidden bg-[#030712] ring-1 ring-[#93c5fd]/22 shadow-[0_24px_70px_-16px_rgba(0,0,0,0.92),0_0_44px_-12px_rgba(37,99,235,0.38)]">
          <div ref={hostRef} className="w-full h-full" />
        </div>
      </div>
    );
  }
);

YouTubeStage.displayName = 'YouTubeStage';
