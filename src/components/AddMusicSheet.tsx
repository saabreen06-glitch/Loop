import React, { useState } from 'react';
import {
  CheckCircle2,
  FileAudio,
  FolderOpen,
  HardDrive,
  Link2,
  Loader2,
  Terminal,
  Upload,
  X,
} from 'lucide-react';
import { extractYouTubeVideoId } from '../lib/youtube';

interface AddMusicSheetProps {
  isOpen: boolean;
  isUploading: boolean;
  fileInputId: string;
  fileInputAnyId: string;
  supportsFileSystemAccess: boolean;
  onOpenSystemPicker: () => void;
  onAddYouTube: (videoId: string, customTitle?: string) => void;
  onAddLink: (url: string, title?: string) => void;
  onClose: () => void;
}

export const AddMusicSheet: React.FC<AddMusicSheetProps> = ({
  isOpen,
  isUploading,
  fileInputId,
  fileInputAnyId,
  supportsFileSystemAccess,
  onOpenSystemPicker,
  onAddYouTube,
  onAddLink,
  onClose,
}) => {
  const [url, setUrl] = useState('');
  const [title, setTitle] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [termuxUrl, setTermuxUrl] = useState('');
  const [termuxStatus, setTermuxStatus] = useState<'idle' | 'loading' | 'success' | 'error'>('idle');
  const [termuxMessage, setTermuxMessage] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleTermuxConvert = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = termuxUrl.trim();
    if (!trimmed) {
      setTermuxStatus('error');
      setTermuxMessage('Paste a media URL first.');
      return;
    }

    setTermuxStatus('loading');
    setTermuxMessage(null);

    try {
      const response = await fetch('http://127.0.0.1:5000/convert', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: trimmed }),
      });

      let data: { status?: string; error?: string; message?: string } = {};
      try {
        data = (await response.json()) as { status?: string; error?: string; message?: string };
      } catch {
        // Non-JSON response body
      }

      if (response.ok && data.status === 'ok') {
        setTermuxStatus('success');
        setTermuxMessage('Saved to Downloads/Loop — tap Upload to play it');
        setTermuxUrl('');
      } else {
        setTermuxStatus('error');
        setTermuxMessage(
          data.error || data.message || 'Termux converter returned an unexpected response.'
        );
      }
    } catch {
      setTermuxStatus('error');
      setTermuxMessage('Could not reach http://127.0.0.1:5000. Make sure your Termux server is running.');
    }
  };

  const handleLinkSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = url.trim();
    if (!trimmed) {
      setError('Paste a YouTube link or direct audio link first.');
      return;
    }

    // 1. Official YouTube embed support (zero downloads, zero phone storage used)
    const ytId = extractYouTubeVideoId(trimmed);
    if (ytId) {
      setError(null);
      onAddYouTube(ytId, title.trim() || undefined);
      setUrl('');
      setTitle('');
      onClose();
      return;
    }

    // 2. Direct audio URL fallback (.mp3, .m4a, .wav, .ogg...)
    let parsed: URL;
    try {
      parsed = new URL(trimmed);
    } catch {
      setError('Paste a valid YouTube link or a direct audio link starting with https://.');
      return;
    }

    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      setError('Only https:// or http:// links are supported.');
      return;
    }

    const host = parsed.hostname.toLowerCase();
    if (host.includes('spotify.com') || host.includes('music.apple.com')) {
      setError('Spotify and Apple Music links cannot be embedded here. Try a YouTube link or a local file.');
      return;
    }

    setError(null);
    onAddLink(trimmed, title.trim() || undefined);
    setUrl('');
    setTitle('');
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#010308]/85 p-0 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Add music"
    >
      <div
        className="animate-sheet-in w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-[#061021] border-t sm:border border-[#93c5fd]/16 p-6 pb-safe shadow-2xl space-y-5 max-h-[88dvh] overflow-y-auto loop-scroll"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden w-10 h-1 rounded-full bg-[#93c5fd]/25 mx-auto -mt-2" />

        <div className="flex items-center justify-between">
          <h2
            className="text-lg font-semibold text-[#e8f0fe] tracking-tight"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Add music
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close add music"
            className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-full text-[#93c5fd]/70 hover:text-[#e8f0fe] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Option 1: Direct YouTube or audio stream link */}
        <form onSubmit={handleLinkSubmit} className="space-y-3">
          <div className="flex items-center gap-2 text-xs text-[#93c5fd]/85">
            <Link2 className="w-3.5 h-3.5 text-[#60a5fa]" />
            <span>Paste a YouTube link or direct MP3 link</span>
          </div>

          <input
            type="url"
            inputMode="url"
            value={url}
            onChange={(e) => {
              setUrl(e.target.value);
              if (error) setError(null);
            }}
            placeholder="https://youtu.be/... or https://.../song.mp3"
            autoFocus
            className="w-full h-11 px-3.5 rounded-xl bg-[#030812] border border-[#60a5fa]/30 text-sm text-[#e8f0fe] placeholder:text-[#93c5fd]/38 focus:outline-none focus:border-[#60a5fa]"
          />

          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Custom title (optional)"
            maxLength={80}
            className="w-full h-11 px-3.5 rounded-xl bg-[#030812] border border-[#93c5fd]/18 text-sm text-[#e8f0fe] placeholder:text-[#93c5fd]/35 focus:outline-none focus:border-[#60a5fa]"
          />

          {error && <p className="text-xs text-[#fda4af] leading-relaxed">{error}</p>}

          <button
            type="submit"
            disabled={!url.trim()}
            className="w-full min-h-[46px] rounded-full bg-[#2563eb] hover:bg-[#1d4ed8] disabled:opacity-35 text-sm font-medium text-white transition-colors cursor-pointer"
          >
            Add & loop
          </button>
          <p className="text-[11px] text-[#93c5fd]/55 leading-relaxed text-center">
            YouTube links play via YouTube&apos;s official player — zero downloads, zero phone storage used.
          </p>
        </form>

        {/* Quiet divider */}
        <div className="flex items-center gap-3 text-xs text-[#93c5fd]/45">
          <div className="flex-1 h-px bg-[#93c5fd]/12" />
          <span>or</span>
          <div className="flex-1 h-px bg-[#93c5fd]/12" />
        </div>

        {/* Option 2: Direct native <label> linked to permanently mounted <input type="file" accept="audio/*"> */}
        <div className="space-y-2.5">
          <label
            htmlFor={fileInputId}
            className={`w-full min-h-[58px] px-4 rounded-2xl bg-[#0d1f3c] hover:bg-[#142d57] border border-[#93c5fd]/18 flex items-center gap-3.5 transition-colors cursor-pointer ${
              isUploading ? 'opacity-60 pointer-events-none' : ''
            }`}
          >
            <div className="w-10 h-10 rounded-full bg-[#1d4ed8]/30 flex items-center justify-center text-[#93c5fd] shrink-0">
              {isUploading ? <Upload className="w-4 h-4" /> : <FileAudio className="w-4 h-4" />}
            </div>
            <div className="min-w-0 text-left">
              <div className="text-sm font-medium text-[#e8f0fe]">
                {isUploading ? 'Adding your song...' : 'Choose audio file'}
              </div>
              <div className="text-xs text-[#93c5fd]/60 mt-0.5">
                Plays directly with zero extra memory
              </div>
            </div>
          </label>

          {/* Fallback pickers for Android apps/folders that hide audio MIME types, plus File System Access */}
          <div className="grid grid-cols-2 gap-2">
            <label
              htmlFor={fileInputAnyId}
              className={`min-h-[44px] px-3 rounded-xl bg-[#07152b] hover:bg-[#0e2447] border border-[#93c5fd]/14 flex items-center justify-center gap-2 text-xs font-medium text-[#bfdbfe] transition-colors cursor-pointer ${
                isUploading ? 'opacity-60 pointer-events-none' : ''
              }`}
            >
              <FolderOpen className="w-3.5 h-3.5 text-[#60a5fa] shrink-0" />
              <span className="truncate">All files / video</span>
            </label>

            {supportsFileSystemAccess ? (
              <button
                type="button"
                onClick={onOpenSystemPicker}
                disabled={isUploading}
                className="min-h-[44px] px-3 rounded-xl bg-[#07152b] hover:bg-[#0e2447] border border-[#93c5fd]/14 flex items-center justify-center gap-2 text-xs font-medium text-[#bfdbfe] transition-colors cursor-pointer disabled:opacity-60"
              >
                <HardDrive className="w-3.5 h-3.5 text-[#60a5fa] shrink-0" />
                <span className="truncate">Device browser</span>
              </button>
            ) : (
              <div className="min-h-[44px] px-3 rounded-xl border border-dashed border-[#93c5fd]/14 flex items-center justify-center text-[11px] text-[#93c5fd]/55 text-center leading-tight">
                Or drop files here
              </div>
            )}
          </div>
        </div>

        {/* Quiet divider */}
        <div className="flex items-center gap-3 text-xs text-[#93c5fd]/45">
          <div className="flex-1 h-px bg-[#93c5fd]/12" />
          <span>local helper</span>
          <div className="flex-1 h-px bg-[#93c5fd]/12" />
        </div>

        {/* Option 3: Link to MP3 (Local Termux Server) */}
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <Terminal className="w-3.5 h-3.5 text-[#60a5fa] shrink-0" />
            <div>
              <h3 className="text-sm font-medium text-[#e8f0fe]">Link to MP3 (Termux)</h3>
              <p className="text-xs text-[#93c5fd]/55 mt-0.5">
                Sends link to your local Termux helper on this phone
              </p>
            </div>
          </div>

          <form onSubmit={(e) => void handleTermuxConvert(e)} className="space-y-2.5">
            <input
              type="url"
              inputMode="url"
              value={termuxUrl}
              disabled={termuxStatus === 'loading'}
              onChange={(e) => {
                setTermuxUrl(e.target.value);
                if (termuxStatus !== 'idle') {
                  setTermuxStatus('idle');
                  setTermuxMessage(null);
                }
              }}
              placeholder="https://... media URL"
              aria-label="Media URL for Termux converter"
              className="w-full h-11 px-3.5 rounded-xl bg-[#030812] border border-[#93c5fd]/18 text-sm text-[#e8f0fe] placeholder:text-[#93c5fd]/35 focus:outline-none focus:border-[#60a5fa] disabled:opacity-50"
            />

            <button
              type="submit"
              disabled={termuxStatus === 'loading' || !termuxUrl.trim()}
              className="w-full min-h-[44px] rounded-xl bg-[#10264a] hover:bg-[#18386b] disabled:opacity-45 text-sm font-medium text-[#dbeafe] flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              {termuxStatus === 'loading' ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-[#93c5fd]" />
                  <span>Converting...</span>
                </>
              ) : (
                <span>Convert &amp; Save</span>
              )}
            </button>

            {termuxMessage && (
              <p
                role="status"
                aria-live="polite"
                className={`text-xs leading-relaxed flex items-start gap-1.5 ${
                  termuxStatus === 'success' ? 'text-[#93c5fd]' : 'text-[#fda4af]'
                }`}
              >
                {termuxStatus === 'success' && (
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#60a5fa]" />
                )}
                <span>{termuxMessage}</span>
              </p>
            )}
          </form>
        </section>
      </div>
    </div>
  );
};
