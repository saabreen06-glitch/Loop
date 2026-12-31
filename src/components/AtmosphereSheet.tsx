import React from 'react';
import {
  CloudLightning,
  CloudRain,
  Disc3,
  Flame,
  RotateCcw,
  Sparkles,
  Waves,
  Wind,
  X,
} from 'lucide-react';
import { formatTime } from '../lib/format';
import { AMBIENT_SOUNDS } from '../lib/atmosphere';
import type { AmbientSoundId, DiscStyle } from '../types/audio';

interface AtmosphereSheetProps {
  isOpen: boolean;
  onClose: () => void;
  rainEnabled: boolean;
  activeSound: AmbientSoundId;
  rainVolume: number;
  onToggleRain: () => void;
  onSelectSound: (sound: AmbientSoundId) => void;
  onRainVolumeChange: (val: number) => void;
  discStyle: DiscStyle;
  onDiscStyleChange: (style: DiscStyle) => void;
  playbackRate: number;
  onPlaybackRateChange: (rate: number) => void;
  reverbAmount: number;
  onReverbAmountChange: (amount: number) => void;
  loopStart: number | null;
  loopEnd: number | null;
  hasTrack: boolean;
  currentTime: number;
  onSetLoopA: () => void;
  onSetLoopB: () => void;
  onClearLoopAB: () => void;
  onApplySlowedReverbPreset: () => void;
  onResetSound: () => void;
}

const SPEED_OPTIONS = [
  { value: 1.0, label: '1.0x' },
  { value: 0.92, label: '0.92x' },
  { value: 0.85, label: '0.85x' },
  { value: 0.78, label: '0.78x' },
];

const SOUND_ICONS: Record<AmbientSoundId, React.ComponentType<{ className?: string }>> = {
  rain: CloudRain,
  storm: CloudLightning,
  ocean: Waves,
  fireplace: Flame,
  vinyl: Disc3,
  wind: Wind,
};

export const AtmosphereSheet: React.FC<AtmosphereSheetProps> = ({
  isOpen,
  onClose,
  rainEnabled,
  activeSound,
  rainVolume,
  onToggleRain,
  onSelectSound,
  onRainVolumeChange,
  discStyle,
  onDiscStyleChange,
  playbackRate,
  onPlaybackRateChange,
  reverbAmount,
  onReverbAmountChange,
  loopStart,
  loopEnd,
  hasTrack,
  currentTime,
  onSetLoopA,
  onSetLoopB,
  onClearLoopAB,
  onApplySlowedReverbPreset,
  onResetSound,
}) => {
  if (!isOpen) return null;

  const rainPct = `${Math.round(rainVolume * 100)}%`;
  const reverbPct = `${Math.round(reverbAmount * 100)}%`;
  const isSlowedActive = Math.abs(playbackRate - 1) > 0.01 || reverbAmount > 0.01;
  const activeMeta = AMBIENT_SOUNDS.find((s) => s.id === activeSound) ?? AMBIENT_SOUNDS[0];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#010308]/85 p-0 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Atmosphere and loop controls"
    >
      <div
        className="animate-sheet-in w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-[#071121] border-t sm:border border-[#93c5fd]/15 shadow-[0_-18px_60px_rgba(0,0,0,0.8)] sm:shadow-[0_24px_80px_rgba(0,0,0,0.85)] pb-safe max-h-[85dvh] overflow-y-auto loop-scroll"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden w-10 h-1 rounded-full bg-[#93c5fd]/25 mx-auto mt-3" />

        <div className="flex items-center justify-between px-6 pt-5 pb-3">
          <div className="flex items-center gap-2.5">
            <CloudRain className="w-4 h-4 text-[#60a5fa]" />
            <h2
              className="text-lg font-semibold text-[#e8f0fe] tracking-tight"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Atmosphere
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close atmosphere panel"
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-full text-[#93c5fd]/70 hover:text-[#e8f0fe] hover:bg-[#93c5fd]/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-6 pb-6 space-y-6">
          {/* 1. Offline Ambient Soundscapes */}
          <section className="space-y-3.5">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h3 className="text-sm font-medium text-[#e8f0fe]">Ambient sound</h3>
                <p className="text-xs text-[#93c5fd]/55 mt-0.5 truncate">
                  {rainEnabled ? activeMeta.description : 'Tap any sound to layer behind your music'}
                </p>
              </div>
              <button
                type="button"
                onClick={onToggleRain}
                aria-pressed={rainEnabled}
                className={`min-h-[38px] px-4 rounded-full text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  rainEnabled
                    ? 'bg-[#2563eb] text-white shadow-[0_0_20px_rgba(37,99,235,0.45)]'
                    : 'bg-[#0e203d] text-[#93c5fd]/80 hover:text-[#dbeafe]'
                }`}
              >
                {rainEnabled ? 'On' : 'Off'}
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {AMBIENT_SOUNDS.map((sound) => {
                const Icon = SOUND_ICONS[sound.id];
                const isSelected = activeSound === sound.id;
                const isPlayingThis = rainEnabled && isSelected;
                return (
                  <button
                    key={sound.id}
                    type="button"
                    onClick={() => onSelectSound(sound.id)}
                    aria-pressed={isPlayingThis}
                    className={`min-h-[54px] px-2 rounded-2xl flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors cursor-pointer ${
                      isPlayingThis
                        ? 'bg-[#2563eb] text-white shadow-[0_0_18px_rgba(37,99,235,0.42)]'
                        : isSelected
                          ? 'bg-[#122a50] text-[#dbeafe] ring-1 ring-[#60a5fa]/35'
                          : 'bg-[#0d1c36] text-[#93c5fd]/80 hover:text-[#dbeafe] hover:bg-[#142b52]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="whitespace-nowrap">{sound.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-3">
              <span className="text-xs text-[#93c5fd]/60 w-16 shrink-0">Level</span>
              <input
                type="range"
                aria-label="Ambient sound volume"
                min={0}
                max={1}
                step={0.01}
                value={rainVolume}
                onChange={(e) => onRainVolumeChange(Number(e.target.value))}
                className="loop-slider"
                style={
                  {
                    '--slider-track': `linear-gradient(to right, #3b82f6 0%, #93c5fd ${rainPct}, rgba(147,197,253,0.16) ${rainPct}, rgba(147,197,253,0.16) 100%)`,
                  } as React.CSSProperties
                }
              />
              <span
                className="text-xs text-[#93c5fd]/75 w-9 text-right tabular-nums shrink-0"
                style={{ fontFamily: 'var(--font-mono)' }}
              >
                {rainPct}
              </span>
            </div>
          </section>

          <div className="border-t border-[#93c5fd]/10" />

          {/* 2. Slowed + Reverb Mode */}
          <section className="space-y-3.5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-medium text-[#e8f0fe]">Slowed + reverb</h3>
                <p className="text-xs text-[#93c5fd]/55 mt-0.5">
                  Dreamy late-night speed and room space
                </p>
              </div>
              <button
                type="button"
                onClick={isSlowedActive ? onResetSound : onApplySlowedReverbPreset}
                className={`min-h-[38px] px-3.5 rounded-full text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isSlowedActive
                    ? 'bg-[#2563eb]/25 text-[#dbeafe] ring-1 ring-[#60a5fa]/40'
                    : 'bg-[#0e203d] text-[#93c5fd]/85 hover:text-[#dbeafe]'
                }`}
              >
                {isSlowedActive ? (
                  <>
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Preset</span>
                  </>
                )}
              </button>
            </div>

            <div className="grid grid-cols-4 gap-2">
              {SPEED_OPTIONS.map((opt) => {
                const active = Math.abs(playbackRate - opt.value) < 0.015;
                return (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => onPlaybackRateChange(opt.value)}
                    className={`min-h-[40px] rounded-xl text-xs font-medium tabular-nums transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#2563eb] text-white'
                        : 'bg-[#0d1c36] text-[#93c5fd]/80 hover:text-[#dbeafe] hover:bg-[#142b52]'
                    }`}
                    style={{ fontFamily: 'var(--font-mono)' }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-3">
              <span className="text-xs text-[#93c5fd]/60 w-16 shrink-0">Reverb</span>
              <input
                type="range"
                aria-label="Room reverb amount"
                min={0}
                max={0.85}
                step={0.01}
                value={reverbAmount}
                onChange={(e) => onReverbAmountChange(Number(e.target.value))}
                className="loop-slider"
                style={
                  {
                    '--slider-track': `linear-gradient(to right, #3b82f6 0%, #93c5fd ${reverbPct}, rgba(147,197,253,0.16) ${reverbPct}, rgba(147,197,253,0.16) 100%)`,
                  } as React.CSSProperties
                }
              />
              <span
                className="text-xs text-[#93c5fd]/75 w-9 text-right tabular-nums shrink-0"
                style={{ fontFamily: 'var(--font-mono)' }}
              >
                {reverbPct}
              </span>
            </div>
          </section>

          <div className="border-t border-[#93c5fd]/10" />

          {/* 3. Favorite Section Loop (A–B Repeat) */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-medium text-[#e8f0fe]">Section loop (A–B)</h3>
                <p className="text-xs text-[#93c5fd]/55 mt-0.5">
                  Repeat one favorite verse, bridge, or chorus
                </p>
              </div>
              {(loopStart !== null || loopEnd !== null) && (
                <button
                  type="button"
                  onClick={onClearLoopAB}
                  className="text-xs font-medium text-[#93c5fd] hover:text-[#dbeafe] cursor-pointer whitespace-nowrap"
                >
                  Clear
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={!hasTrack}
                onClick={onSetLoopA}
                className={`min-h-[46px] px-3 rounded-xl text-xs font-medium flex items-center justify-between transition-colors disabled:opacity-35 cursor-pointer ${
                  loopStart !== null
                    ? 'bg-[#2563eb]/20 text-[#dbeafe] ring-1 ring-[#60a5fa]/40'
                    : 'bg-[#0d1c36] text-[#93c5fd]/85 hover:bg-[#142b52]'
                }`}
              >
                <span>{loopStart !== null ? 'Point A' : 'Set A here'}</span>
                <span
                  className="tabular-nums text-[#bfdbfe]"
                  style={{ fontFamily: 'var(--font-mono)' }}
                >
                  {formatTime(loopStart !== null ? loopStart : currentTime)}
                </span>
              </button>

              <button
                type="button"
                disabled={!hasTrack || loopStart === null}
                onClick={onSetLoopB}
                className={`min-h-[46px] px-3 rounded-xl text-xs font-medium flex items-center justify-between transition-colors disabled:opacity-35 cursor-pointer ${
                  loopEnd !== null
                    ? 'bg-[#2563eb]/20 text-[#dbeafe] ring-1 ring-[#60a5fa]/40'
                    : 'bg-[#0d1c36] text-[#93c5fd]/85 hover:bg-[#142b52]'
                }`}
              >
                <span>{loopEnd !== null ? 'Point B' : 'Set B here'}</span>
                <span
                  className="tabular-nums text-[#bfdbfe]"
                  style={{ fontFamily: 'var(--font-mono)' }}
                >
                  {formatTime(loopEnd !== null ? loopEnd : currentTime)}
                </span>
              </button>
            </div>
          </section>

          <div className="border-t border-[#93c5fd]/10" />

          {/* 4. Spinning Center Disc (Existing Vinyl or Animated GIF) */}
          <section className="space-y-3">
            <div>
              <h3 className="text-sm font-medium text-[#e8f0fe]">Center disc</h3>
              <p className="text-xs text-[#93c5fd]/55 mt-0.5">
                Switch between your vinyl art and animated GIF
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => onDiscStyleChange('vinyl')}
                aria-pressed={discStyle === 'vinyl'}
                className={`min-h-[44px] rounded-xl text-xs font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                  discStyle === 'vinyl'
                    ? 'bg-[#2563eb] text-white shadow-[0_0_18px_rgba(37,99,235,0.4)]'
                    : 'bg-[#0d1c36] text-[#93c5fd]/80 hover:text-[#dbeafe] hover:bg-[#142b52]'
                }`}
              >
                <Disc3 className="w-4 h-4 shrink-0" />
                <span>Vinyl</span>
              </button>

              <button
                type="button"
                onClick={() => onDiscStyleChange('gif')}
                aria-pressed={discStyle === 'gif'}
                className={`min-h-[44px] rounded-xl text-xs font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                  discStyle === 'gif'
                    ? 'bg-[#2563eb] text-white shadow-[0_0_18px_rgba(37,99,235,0.4)]'
                    : 'bg-[#0d1c36] text-[#93c5fd]/80 hover:text-[#dbeafe] hover:bg-[#142b52]'
                }`}
              >
                <Sparkles className="w-4 h-4 shrink-0" />
                <span>Animated GIF</span>
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
