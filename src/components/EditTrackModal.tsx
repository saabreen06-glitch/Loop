import React, { useEffect, useRef, useState } from 'react';
import { ImagePlus, RotateCcw, X } from 'lucide-react';
import type { TrackMeta } from '../types/audio';
import { compressCoverImage } from '../lib/atmosphere';

interface EditTrackModalProps {
  track: TrackMeta | null;
  currentCoverUrl: string | null;
  defaultArtworkUrl: string;
  onSave: (
    trackId: string,
    updates: { title: string; artist: string; coverBlob?: Blob | null }
  ) => Promise<void>;
  onClose: () => void;
}

export const EditTrackModal: React.FC<EditTrackModalProps> = ({
  track,
  currentCoverUrl,
  defaultArtworkUrl,
  onSave,
  onClose,
}) => {
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [pendingCoverBlob, setPendingCoverBlob] = useState<Blob | null | undefined>(undefined);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!track) return;
    setTitle(track.title);
    setArtist(track.artist);
    setPendingCoverBlob(undefined);
    setPreviewUrl(currentCoverUrl);
    setErrorMsg(null);
  }, [track, currentCoverUrl]);

  useEffect(() => {
    return () => {
      if (previewUrl && previewUrl !== currentCoverUrl && previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl, currentCoverUrl]);

  if (!track) return null;

  const handleCoverPick = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Please select an image file (JPG, PNG, or WebP).');
      return;
    }
    setErrorMsg(null);
    try {
      const compressed = await compressCoverImage(file, 640);
      if (previewUrl && previewUrl !== currentCoverUrl && previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(previewUrl);
      }
      setPendingCoverBlob(compressed);
      setPreviewUrl(URL.createObjectURL(compressed));
    } catch {
      setErrorMsg('Could not process that image. Try another photo.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setErrorMsg('Song title cannot be empty.');
      return;
    }
    setSaving(true);
    try {
      await onSave(track.id, {
        title: cleanTitle,
        artist: artist.trim() || 'Local audio',
        coverBlob: pendingCoverBlob,
      });
      onClose();
    } catch {
      setErrorMsg('Could not save changes locally.');
    } finally {
      setSaving(false);
    }
  };

  const shownImage = pendingCoverBlob === null ? defaultArtworkUrl : previewUrl || defaultArtworkUrl;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#010308]/88 p-0 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Edit song details"
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        onClick={(e) => e.stopPropagation()}
        className="animate-sheet-in w-full sm:max-w-sm rounded-t-3xl sm:rounded-3xl bg-[#071121] border-t sm:border border-[#93c5fd]/18 p-6 pb-safe shadow-2xl space-y-5"
      >
        <div className="flex items-center justify-between">
          <h2
            className="text-lg font-semibold text-[#e8f0fe]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Edit song
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close editor"
            className="min-h-[40px] min-w-[40px] -mr-2 flex items-center justify-center rounded-full text-[#93c5fd]/70 hover:text-[#e8f0fe] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Cover picker */}
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="relative w-20 h-20 rounded-full overflow-hidden ring-1 ring-[#93c5fd]/25 shrink-0 group cursor-pointer"
            aria-label="Choose custom cover art"
          >
            <img
              src={shownImage}
              alt="Song cover preview"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-[#02050a]/45 group-hover:bg-[#02050a]/60 flex items-center justify-center transition-colors">
              <ImagePlus className="w-5 h-5 text-[#dbeafe]" />
            </div>
          </button>

          <input
            ref={fileRef}
            type="file"
            accept="image/*,.jpg,.jpeg,.png,.webp,.heic"
            className="sr-only"
            onChange={(e) => {
              void handleCoverPick(e.target.files?.[0]);
              if (fileRef.current) fileRef.current.value = '';
            }}
          />

          <div className="space-y-1.5 min-w-0">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="min-h-[36px] px-3.5 rounded-full bg-[#132b54] hover:bg-[#1a3a70] text-xs font-medium text-[#dbeafe] transition-colors cursor-pointer"
            >
              Change cover photo
            </button>
            {(currentCoverUrl || pendingCoverBlob) && pendingCoverBlob !== null && (
              <div>
                <button
                  type="button"
                  onClick={() => {
                    setPendingCoverBlob(null);
                    setPreviewUrl(null);
                  }}
                  className="text-xs text-[#93c5fd]/70 hover:text-[#dbeafe] inline-flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Use default blue art</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Title & artist inputs */}
        <div className="space-y-3">
          <label className="block space-y-1">
            <span className="text-xs text-[#93c5fd]/70">Title</span>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={80}
              className="w-full h-11 px-3.5 rounded-xl bg-[#040a14] border border-[#93c5fd]/20 text-sm text-[#e8f0fe] focus:outline-none focus:border-[#60a5fa]"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs text-[#93c5fd]/70">Artist</span>
            <input
              type="text"
              value={artist}
              onChange={(e) => setArtist(e.target.value)}
              maxLength={60}
              className="w-full h-11 px-3.5 rounded-xl bg-[#040a14] border border-[#93c5fd]/20 text-sm text-[#e8f0fe] focus:outline-none focus:border-[#60a5fa]"
            />
          </label>
        </div>

        {errorMsg && <p className="text-xs text-[#fda4af]">{errorMsg}</p>}

        <div className="flex items-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 min-h-[44px] rounded-full bg-[#0d1c36] hover:bg-[#142b52] text-sm font-medium text-[#dbeafe] transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="flex-1 min-h-[44px] rounded-full bg-[#2563eb] hover:bg-[#1d4ed8] disabled:opacity-50 text-sm font-medium text-white transition-colors cursor-pointer"
          >
            {saving ? 'Saving...' : 'Save'}
          </button>
        </div>
      </form>
    </div>
  );
};
