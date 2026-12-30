import React from 'react';
import { ShieldCheck, X } from 'lucide-react';

interface AboutModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const AboutModal: React.FC<AboutModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#010308]/88 p-0 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="About Loop and privacy"
    >
      <div
        className="animate-sheet-in w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl bg-[#071121] border-t sm:border border-[#93c5fd]/18 p-6 pb-safe shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden w-10 h-1 rounded-full bg-[#93c5fd]/25 mx-auto -mt-2" />

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#60a5fa]" />
            <h2
              className="text-lg font-semibold text-[#e8f0fe]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              About & privacy
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close about panel"
            className="min-h-[40px] min-w-[40px] -mr-2 flex items-center justify-center rounded-full text-[#93c5fd]/70 hover:text-[#e8f0fe] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-3 text-sm text-[#cbd5f5]/85 leading-relaxed">
          <p>
            <strong className="text-[#e8f0fe]">Loop</strong> is a personal audio player built for
            calm, uninterrupted listening—no shuffle, no ads, and no recommendations.
          </p>
          <p>
            <strong className="text-[#e8f0fe]">Private by design:</strong> Your uploaded files,
            cover photos, and playlists stay on your own device using local storage. Loop does not
            upload your music to any server or track what you play.
          </p>
          <p className="text-xs text-[#93c5fd]/65">
            Direct audio links stream from the URL you enter. YouTube links play through
            YouTube&apos;s official embedded player without downloading or storing video files.
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full min-h-[44px] rounded-full bg-[#2563eb] hover:bg-[#1d4ed8] text-sm font-medium text-white transition-colors cursor-pointer"
        >
          Close
        </button>
      </div>
    </div>
  );
};
