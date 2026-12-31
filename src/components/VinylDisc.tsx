import React, { useEffect, useState } from 'react';
import { Disc3, Upload } from 'lucide-react';

interface VinylDiscProps {
  isPlaying: boolean;
  hasTrack: boolean;
  artworkSrc: string;
  fallbackArtworkSrc?: string;
  isGif?: boolean;
  progressRatio: number;
  repeatOneActive: boolean;
  onPrimaryClick: () => void;
  trackTitle?: string;
}

export const VinylDisc: React.FC<VinylDiscProps> = ({
  isPlaying,
  hasTrack,
  artworkSrc,
  fallbackArtworkSrc,
  isGif = false,
  progressRatio,
  repeatOneActive,
  onPrimaryClick,
  trackTitle,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const [fallbackFailed, setFallbackFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
    setFallbackFailed(false);
  }, [artworkSrc, fallbackArtworkSrc]);

  const resolvedSrc = !imgFailed
    ? artworkSrc
    : fallbackArtworkSrc && !fallbackFailed
      ? fallbackArtworkSrc
      : null;

  // Subtle circular progress arc painted right around the outer rim of the vinyl
  const clamped = Math.max(0, Math.min(1, progressRatio || 0));
  const radius = 49.1;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - clamped);

  return (
    <div className="relative flex items-center justify-center w-[min(74vw,300px)] h-[min(74vw,300px)] sm:w-[320px] sm:h-[320px] lg:w-[360px] lg:h-[360px] mx-auto select-none">
      {/* Ambient midnight rain halo radiating softly behind the vinyl */}
      <div
        aria-hidden="true"
        data-playing={isPlaying ? 'true' : 'false'}
        className="rain-halo pointer-events-none absolute -inset-8 rounded-full transition-opacity duration-700"
        style={{
          background: repeatOneActive
            ? 'radial-gradient(circle, rgba(59,130,246,0.34) 0%, rgba(30,78,140,0.18) 42%, rgba(2,5,10,0) 72%)'
            : 'radial-gradient(circle, rgba(37,99,235,0.24) 0%, rgba(15,43,89,0.12) 45%, rgba(2,5,10,0) 72%)',
        }}
      />

      {/* Precision circular playback progress arc */}
      <svg
        aria-hidden="true"
        viewBox="0 0 100 100"
        className="pointer-events-none absolute -inset-2.5 w-[calc(100%+20px)] h-[calc(100%+20px)] -rotate-90"
      >
        <circle
          cx="50"
          cy="50"
          r={radius}
          fill="none"
          stroke="rgba(147, 197, 253, 0.1)"
          strokeWidth="0.6"
        />
        {hasTrack && (
          <circle
            cx="50"
            cy="50"
            r={radius}
            fill="none"
            stroke="url(#loopArcGrad)"
            strokeWidth="1.05"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            className="transition-[stroke-dashoffset] duration-150 ease-linear"
          />
        )}
        <defs>
          <linearGradient id="loopArcGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#1d4ed8" />
            <stop offset="55%" stopColor="#60a5fa" />
            <stop offset="100%" stopColor="#dbeafe" />
          </linearGradient>
        </defs>
      </svg>

      {/* Interactive rotating vinyl record */}
      <button
        type="button"
        onClick={onPrimaryClick}
        aria-label={
          !hasTrack
            ? 'Upload an audio file to begin'
            : isPlaying
              ? `Pause ${trackTitle || 'current song'}`
              : `Play ${trackTitle || 'current song'}`
        }
        className="group relative w-full h-full rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#60a5fa]/70 focus-visible:ring-offset-4 focus-visible:ring-offset-[#02050a] cursor-pointer transition-transform duration-200 active:scale-[0.985]"
      >
        <div
          data-playing={isPlaying ? 'true' : 'false'}
          className="vinyl-spin relative w-full h-full rounded-full overflow-hidden shadow-[0_28px_80px_-16px_rgba(0,0,0,0.92),0_0_52px_-12px_rgba(37,99,235,0.42)] ring-1 ring-[#93c5fd]/20"
        >
          {/* Full-bleed midnight vinyl base */}
          <div className="absolute inset-0 bg-[#050b16]" />

          {/* Spinning vinyl artwork or animated GIF */}
          {resolvedSrc ? (
            <img
              src={resolvedSrc}
              alt={isGif ? 'Animated center disc artwork' : 'Midnight blue vinyl artwork'}
              referrerPolicy="no-referrer"
              onError={() => {
                if (!imgFailed) setImgFailed(true);
                else setFallbackFailed(true);
              }}
              className={`absolute inset-0 w-full h-full object-cover scale-[1.03] ${
                isGif && !imgFailed ? 'opacity-100' : 'opacity-90'
              }`}
            />
          ) : (
            <div className="absolute inset-0 flex items-center justify-center bg-[radial-gradient(circle_at_35%_30%,#1e4e8c_0%,#0a1e3f_48%,#030711_100%)]">
              <Disc3 className="w-20 h-20 text-[#93c5fd]/30" />
            </div>
          )}

          {/* Concentric physical vinyl grooves (subtle over animated GIF so motion stays crisp) */}
          <div className={`vinyl-grooves absolute inset-0 ${isGif && !imgFailed ? 'opacity-35' : ''}`} />

          {/* Inner glossy label ring */}
          <div className="absolute inset-[18%] rounded-full border border-[#93c5fd]/20 shadow-[inset_0_0_24px_rgba(2,6,14,0.75)]" />

          {/* Specular blue light sheen across vinyl */}
          <div
            aria-hidden="true"
            className="absolute inset-0 opacity-40 mix-blend-screen"
            style={{
              background:
                'conic-gradient(from 120deg at 50% 50%, transparent 0deg, rgba(147,197,253,0.22) 38deg, transparent 78deg, transparent 180deg, rgba(96,165,250,0.16) 218deg, transparent 258deg)',
            }}
          />

          {/* Center spindle hub */}
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[15%] h-[15%] rounded-full bg-[#02050a] ring-1 ring-[#93c5fd]/35 shadow-[0_0_20px_rgba(0,0,0,0.95)] flex items-center justify-center">
            <div className="w-2.5 h-2.5 rounded-full bg-[#0f2447] ring-1 ring-[#93c5fd]/50" />
          </div>
        </div>

        {/* Empty-state soft upload cue centered on the vinyl */}
        {!hasTrack && (
          <div className="absolute inset-0 rounded-full flex flex-col items-center justify-center gap-2 bg-[#02050a]/55 transition-colors group-hover:bg-[#02050a]/40">
            <div className="w-14 h-14 rounded-full bg-[#1d4ed8]/30 border border-[#60a5fa]/45 flex items-center justify-center text-[#dbeafe] shadow-[0_0_32px_rgba(37,99,235,0.45)]">
              <Upload className="w-6 h-6" />
            </div>
            <span className="text-sm font-medium text-[#dbeafe] tracking-wide">
              Add music
            </span>
          </div>
        )}
      </button>
    </div>
  );
};
