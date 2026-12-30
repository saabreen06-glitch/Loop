import React from 'react';
import { Check, Infinity as InfinityIcon, Moon, X } from 'lucide-react';
import type { TimerMinutes } from '../types/audio';
import { formatCountdown } from '../lib/format';

interface TimerSheetProps {
  isOpen: boolean;
  activeMinutes: TimerMinutes;
  remainingMs: number | null;
  onSelect: (minutes: TimerMinutes) => void;
  onClose: () => void;
}

const TIMER_OPTIONS: Array<{ value: TimerMinutes; label: string; hint: string }> = [
  { value: 15, label: '15 minutes', hint: 'Short rest' },
  { value: 30, label: '30 minutes', hint: 'Wind down' },
  { value: 60, label: '1 hour', hint: 'Deep focus or sleep' },
  { value: 120, label: '2 hours', hint: 'Late-night session' },
  { value: null, label: 'Unlimited', hint: 'Play until you stop' },
];

export const TimerSheet: React.FC<TimerSheetProps> = ({
  isOpen,
  activeMinutes,
  remainingMs,
  onSelect,
  onClose,
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#010308]/85 p-0 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Sleep timer"
    >
      <div
        className="animate-sheet-in w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl bg-[#071121] border-t sm:border border-[#93c5fd]/15 shadow-[0_-18px_60px_rgba(0,0,0,0.8)] sm:shadow-[0_24px_80px_rgba(0,0,0,0.85)] pb-safe"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile grab handle */}
        <div className="sm:hidden w-10 h-1 rounded-full bg-[#93c5fd]/25 mx-auto mt-3" />

        <div className="flex items-center justify-between px-6 pt-5 pb-3">
          <div className="flex items-center gap-2.5">
            <Moon className="w-4 h-4 text-[#60a5fa]" />
            <h2
              className="text-lg font-semibold text-[#e8f0fe] tracking-tight"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Sleep timer
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sleep timer"
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-full text-[#93c5fd]/70 hover:text-[#e8f0fe] hover:bg-[#93c5fd]/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {remainingMs !== null && remainingMs > 0 && (
          <div className="mx-6 mb-3 py-3 border-y border-[#93c5fd]/12 flex items-center justify-between">
            <span className="text-xs text-[#93c5fd]/75">Stops softly in</span>
            <span
              className="text-base font-medium text-[#dbeafe] tabular-nums"
              style={{ fontFamily: 'var(--font-mono)' }}
            >
              {formatCountdown(remainingMs)}
            </span>
          </div>
        )}

        <div className="px-3 pb-3">
          {TIMER_OPTIONS.map((option) => {
            const isSelected = activeMinutes === option.value;
            return (
              <button
                key={option.label}
                type="button"
                onClick={() => {
                  onSelect(option.value);
                  onClose();
                }}
                className={`w-full min-h-[54px] px-4 rounded-2xl flex items-center justify-between transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-[#2563eb]/20 text-[#dbeafe]'
                    : 'text-[#e8f0fe]/90 hover:bg-[#93c5fd]/8'
                }`}
              >
                <div className="flex items-center gap-3 text-left">
                  {option.value === null ? (
                    <InfinityIcon
                      className={`w-4 h-4 ${isSelected ? 'text-[#60a5fa]' : 'text-[#93c5fd]/55'}`}
                    />
                  ) : (
                    <span
                      className={`w-4 text-center text-xs tabular-nums ${
                        isSelected ? 'text-[#60a5fa]' : 'text-[#93c5fd]/45'
                      }`}
                    >
                      {option.value === 60 ? '1h' : option.value === 120 ? '2h' : `${option.value}`}
                    </span>
                  )}
                  <div>
                    <div className="text-[15px] font-medium leading-tight">{option.label}</div>
                    <div className="text-xs text-[#93c5fd]/55 mt-0.5">{option.hint}</div>
                  </div>
                </div>
                {isSelected && <Check className="w-4 h-4 text-[#60a5fa] shrink-0" />}
              </button>
            );
          })}
        </div>

        <p className="px-6 pb-5 pt-1 text-xs text-[#93c5fd]/50 leading-relaxed">
          Volume fades smoothly over the final 10 seconds before playback pauses.
        </p>
      </div>
    </div>
  );
};
