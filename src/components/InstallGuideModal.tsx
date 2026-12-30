import React from 'react';
import { X } from 'lucide-react';

interface InstallGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const InstallGuideModal: React.FC<InstallGuideModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#010308]/85 p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Add Loop to home screen"
    >
      <div
        className="animate-sheet-in w-full max-w-sm rounded-3xl bg-[#071121] border border-[#93c5fd]/18 p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-3">
          <h2
            className="text-lg font-semibold text-[#e8f0fe]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Add Loop to home screen
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close instructions"
            className="min-h-[40px] min-w-[40px] -mr-2 flex items-center justify-center rounded-full text-[#93c5fd]/70 hover:text-[#e8f0fe] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <p className="text-sm text-[#93c5fd]/80 leading-relaxed">
          Install Loop for smoother full-screen listening and lock-screen controls:
        </p>
        <ol className="mt-4 space-y-2 text-sm text-[#dbeafe]/90 leading-relaxed list-decimal list-inside">
          <li>Tap the Share button in Safari.</li>
          <li>Choose Add to Home Screen.</li>
          <li>Open Loop directly from your home screen.</li>
        </ol>
        <button
          type="button"
          onClick={onClose}
          className="mt-6 w-full min-h-[44px] rounded-full bg-[#2563eb] hover:bg-[#1d4ed8] text-sm font-medium text-white transition-colors cursor-pointer"
        >
          Got it
        </button>
      </div>
    </div>
  );
};
