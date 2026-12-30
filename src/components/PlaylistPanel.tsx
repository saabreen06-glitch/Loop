import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ListMusic,
  Music2,
  Pencil,
  Plus,
  Repeat,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { PlaylistRecord, StorageStats, TrackMeta } from '../types/audio';
import { formatBytes, formatTime } from '../lib/format';

interface PlaylistPanelProps {
  tracks: TrackMeta[];
  playlists: PlaylistRecord[];
  activePlaylistId: string | null;
  currentTrackId: string | null;
  isPlaying: boolean;
  isUploading: boolean;
  storageStats: StorageStats | null;
  onUploadClick: () => void;
  onSelectTrack: (trackId: string, playlistId: string | null) => void;
  onEditTrack: (track: TrackMeta) => void;
  onDeleteTrack: (trackId: string) => void;
  onSelectPlaylist: (playlistId: string | null) => void;
  onCreatePlaylist: (name: string) => void;
  onDeletePlaylist: (playlistId: string) => void;
  onToggleTrackInPlaylist: (playlistId: string, trackId: string) => void;
  onMoveTrackInPlaylist: (playlistId: string, trackId: string, direction: -1 | 1) => void;
  onPlayPlaylistLoop: (playlistId: string) => void;
  onOpenAbout: () => void;
  onCloseMobile?: () => void;
  variant: 'sheet' | 'sidebar';
}

export const PlaylistPanel: React.FC<PlaylistPanelProps> = ({
  tracks,
  playlists,
  activePlaylistId,
  currentTrackId,
  isPlaying,
  isUploading,
  storageStats,
  onUploadClick,
  onSelectTrack,
  onEditTrack,
  onDeleteTrack,
  onSelectPlaylist,
  onCreatePlaylist,
  onDeletePlaylist,
  onToggleTrackInPlaylist,
  onMoveTrackInPlaylist,
  onPlayPlaylistLoop,
  onOpenAbout,
  onCloseMobile,
  variant,
}) => {
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [pickingTracks, setPickingTracks] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const trackMap = useMemo(() => {
    const map = new Map<string, TrackMeta>();
    for (const t of tracks) map.set(t.id, t);
    return map;
  }, [tracks]);

  const activePlaylist = useMemo(
    () => playlists.find((p) => p.id === activePlaylistId) ?? null,
    [playlists, activePlaylistId]
  );

  const displayedTracks = useMemo(() => {
    if (!activePlaylist) return tracks;
    return activePlaylist.trackIds
      .map((id) => trackMap.get(id))
      .filter((t): t is TrackMeta => Boolean(t));
  }, [activePlaylist, tracks, trackMap]);

  const totalLibraryBytes = useMemo(
    () => tracks.reduce((sum, t) => sum + (t.size || 0), 0),
    [tracks]
  );

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    onCreatePlaylist(trimmed);
    setNewName('');
    setCreating(false);
  };

  return (
    <div className="flex flex-col h-full text-[#e8f0fe]">
      {/* Mobile grab handle */}
      {variant === 'sheet' && (
        <div className="w-10 h-1 rounded-full bg-[#93c5fd]/25 mx-auto mt-3 shrink-0" />
      )}

      {/* Header row */}
      <div className="flex items-center justify-between px-5 pt-5 pb-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <ListMusic className="w-4 h-4 text-[#60a5fa] shrink-0" />
          <h2
            className="text-lg font-semibold tracking-tight truncate"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Library
          </h2>
          <span className="text-xs text-[#93c5fd]/55 tabular-nums whitespace-nowrap shrink-0">
            {tracks.length} {tracks.length === 1 ? 'song' : 'songs'}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onUploadClick}
            disabled={isUploading}
            className="min-h-[40px] px-3.5 rounded-full bg-[#2563eb]/25 hover:bg-[#2563eb]/35 text-[#dbeafe] text-xs font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{isUploading ? 'Adding...' : 'Add music'}</span>
          </button>

          {variant === 'sheet' && onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close library"
              className="min-h-[44px] min-w-[44px] -mr-2 flex items-center justify-center rounded-full text-[#93c5fd]/70 hover:text-[#e8f0fe] hover:bg-[#93c5fd]/10 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>
      </div>

      {/* Playlist selector bar */}
      <div className="px-5 pb-3 flex items-center gap-2 overflow-x-auto loop-scroll shrink-0">
        <button
          type="button"
          onClick={() => {
            onSelectPlaylist(null);
            setPickingTracks(false);
          }}
          className={`min-h-[36px] px-3.5 rounded-full text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
            activePlaylistId === null
              ? 'bg-[#2563eb] text-white'
              : 'bg-[#0d1c36] text-[#93c5fd]/80 hover:text-[#e8f0fe] hover:bg-[#13294d]'
          }`}
        >
          All songs
        </button>

        {playlists.map((pl) => (
          <button
            key={pl.id}
            type="button"
            onClick={() => {
              onSelectPlaylist(pl.id);
              setPickingTracks(false);
            }}
            className={`min-h-[36px] px-3.5 rounded-full text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              activePlaylistId === pl.id
                ? 'bg-[#2563eb] text-white'
                : 'bg-[#0d1c36] text-[#93c5fd]/80 hover:text-[#e8f0fe] hover:bg-[#13294d]'
            }`}
          >
            {pl.name}
          </button>
        ))}

        <button
          type="button"
          onClick={() => setCreating((v) => !v)}
          aria-label="Create playlist"
          className="min-h-[36px] px-3 rounded-full text-xs font-medium text-[#93c5fd]/80 hover:text-[#dbeafe] bg-[#0a162b] hover:bg-[#122647] flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New</span>
        </button>
      </div>

      {/* Inline create playlist form */}
      {creating && (
        <form onSubmit={handleCreateSubmit} className="px-5 pb-3 flex items-center gap-2 shrink-0">
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Playlist name"
            maxLength={40}
            autoFocus
            className="flex-1 min-w-0 h-10 px-3.5 rounded-xl bg-[#040a14] border border-[#93c5fd]/20 text-sm text-[#e8f0fe] placeholder:text-[#93c5fd]/35 focus:outline-none focus:border-[#60a5fa]"
          />
          <button
            type="submit"
            disabled={!newName.trim()}
            className="h-10 px-4 rounded-xl bg-[#2563eb] hover:bg-[#1d4ed8] disabled:opacity-40 text-xs font-medium text-white whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            Create
          </button>
        </form>
      )}

      {/* Active playlist contextual controls */}
      {activePlaylist && (
        <div className="mx-5 mb-2 pb-2.5 border-b border-[#93c5fd]/12 flex items-center justify-between gap-2 shrink-0">
          <div className="text-xs text-[#93c5fd]/65 truncate">
            {displayedTracks.length} {displayedTracks.length === 1 ? 'track' : 'tracks'} in playlist
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => onPlayPlaylistLoop(activePlaylist.id)}
              disabled={displayedTracks.length === 0}
              className="min-h-[34px] px-2.5 rounded-lg text-xs font-medium text-[#93c5fd] hover:text-[#dbeafe] hover:bg-[#2563eb]/20 disabled:opacity-35 flex items-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer"
            >
              <Repeat className="w-3.5 h-3.5" />
              <span>Loop list</span>
            </button>
            <button
              type="button"
              onClick={() => setPickingTracks((v) => !v)}
              className={`min-h-[34px] px-2.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                pickingTracks
                  ? 'bg-[#2563eb]/25 text-[#dbeafe]'
                  : 'text-[#93c5fd]/80 hover:text-[#dbeafe] hover:bg-[#93c5fd]/10'
              }`}
            >
              {pickingTracks ? 'Done' : 'Edit'}
            </button>
            <button
              type="button"
              onClick={() => {
                onDeletePlaylist(activePlaylist.id);
                setPickingTracks(false);
              }}
              aria-label={`Delete playlist ${activePlaylist.name}`}
              className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-[#93c5fd]/55 hover:text-[#fda4af] hover:bg-[#fb7185]/10 transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Track list body */}
      <div className="flex-1 overflow-y-auto loop-scroll px-3 pb-3">
        {/* Edit mode: toggle which library songs belong to this playlist */}
        {activePlaylist && pickingTracks ? (
          tracks.length === 0 ? (
            <div className="px-4 py-12 text-center text-sm text-[#93c5fd]/55">
              Upload audio files first, then add them to {activePlaylist.name}.
            </div>
          ) : (
            <div className="space-y-0.5">
              {tracks.map((track) => {
                const included = activePlaylist.trackIds.includes(track.id);
                return (
                  <button
                    key={track.id}
                    type="button"
                    onClick={() => onToggleTrackInPlaylist(activePlaylist.id, track.id)}
                    className={`w-full min-h-[56px] px-3 rounded-xl flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                      included
                        ? 'bg-[#2563eb]/16 text-[#dbeafe]'
                        : 'text-[#e8f0fe]/75 hover:bg-[#93c5fd]/8'
                    }`}
                  >
                    <div className="min-w-0 text-left">
                      <div className="text-sm font-medium truncate">{track.title}</div>
                      <div className="text-xs text-[#93c5fd]/55 truncate tabular-nums">
                        {track.artist}
                        {track.duration > 0 ? ` · ${formatTime(track.duration)}` : ''}
                      </div>
                    </div>
                    <div
                      className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 transition-colors ${
                        included
                          ? 'bg-[#2563eb] text-white'
                          : 'border border-[#93c5fd]/30 bg-transparent'
                      }`}
                    >
                      {included && <Check className="w-3.5 h-3.5" />}
                    </div>
                  </button>
                );
              })}
            </div>
          )
        ) : displayedTracks.length === 0 ? (
          <div className="h-full min-h-[220px] flex flex-col items-center justify-center text-center px-6 py-10">
            <div className="w-12 h-12 rounded-2xl bg-[#0e203d] flex items-center justify-center text-[#60a5fa] mb-4">
              <Music2 className="w-5 h-5" />
            </div>
            <p className="text-sm font-medium text-[#dbeafe]">
              {activePlaylist ? 'This playlist is empty' : 'Your quiet space is ready'}
            </p>
            <p className="text-xs text-[#93c5fd]/55 mt-1.5 max-w-[250px] leading-relaxed">
              {activePlaylist
                ? 'Tap Edit to choose songs from your library.'
                : 'Pick a song from your phone or paste a direct audio link.'}
            </p>
            <button
              type="button"
              onClick={activePlaylist ? () => setPickingTracks(true) : onUploadClick}
              className="mt-5 min-h-[44px] px-6 rounded-full bg-[#2563eb] hover:bg-[#1d4ed8] text-sm font-medium text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              {activePlaylist ? 'Add songs' : 'Add music'}
            </button>
          </div>
        ) : (
          <div className="divide-y divide-[#93c5fd]/8">
            {displayedTracks.map((track, idx) => {
              const isCurrent = track.id === currentTrackId;
              const isConfirmingDelete = confirmDeleteId === track.id;

              return (
                <div
                  key={track.id}
                  className={`group flex items-center gap-2 min-h-[60px] px-2.5 rounded-xl transition-colors ${
                    isCurrent ? 'bg-[#2563eb]/15' : 'hover:bg-[#93c5fd]/6'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectTrack(track.id, activePlaylistId)}
                    className="flex-1 min-w-0 py-2.5 flex items-center gap-3 text-left cursor-pointer"
                  >
                    <span
                      className={`w-6 text-center text-xs tabular-nums shrink-0 ${
                        isCurrent ? 'text-[#60a5fa] font-semibold' : 'text-[#93c5fd]/40'
                      }`}
                      style={{ fontFamily: 'var(--font-mono)' }}
                    >
                      {isCurrent && isPlaying ? '▶' : idx + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div
                        className={`text-[14.5px] font-medium truncate ${
                          isCurrent ? 'text-[#dbeafe]' : 'text-[#e8f0fe]/90'
                        }`}
                      >
                        {track.title}
                      </div>
                      <div className="text-xs text-[#93c5fd]/55 truncate tabular-nums mt-0.5">
                        {track.artist}
                        {track.duration > 0 && (
                          <>
                            <span aria-hidden="true"> · </span>
                            <span>{formatTime(track.duration)}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </button>

                  {activePlaylist ? (
                    <div className="flex items-center shrink-0">
                      <button
                        type="button"
                        onClick={() => onMoveTrackInPlaylist(activePlaylist.id, track.id, -1)}
                        disabled={idx === 0}
                        aria-label={`Move ${track.title} up`}
                        className="min-h-[38px] min-w-[34px] flex items-center justify-center rounded-lg text-[#93c5fd]/55 hover:text-[#dbeafe] disabled:opacity-25 cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onMoveTrackInPlaylist(activePlaylist.id, track.id, 1)}
                        disabled={idx === displayedTracks.length - 1}
                        aria-label={`Move ${track.title} down`}
                        className="min-h-[38px] min-w-[34px] flex items-center justify-center rounded-lg text-[#93c5fd]/55 hover:text-[#dbeafe] disabled:opacity-25 cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleTrackInPlaylist(activePlaylist.id, track.id)}
                        aria-label={`Remove ${track.title} from ${activePlaylist.name}`}
                        className="min-h-[38px] min-w-[34px] flex items-center justify-center rounded-lg text-[#93c5fd]/50 hover:text-[#fda4af] cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : isConfirmingDelete ? (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteTrack(track.id);
                          setConfirmDeleteId(null);
                        }}
                        className="min-h-[34px] px-2.5 rounded-lg bg-[#be123c]/80 hover:bg-[#e11d48] text-xs font-medium text-white cursor-pointer"
                      >
                        Remove
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="min-h-[34px] px-2 rounded-lg text-xs text-[#93c5fd]/70 hover:text-[#e8f0fe] cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center shrink-0">
                      <button
                        type="button"
                        onClick={() => onEditTrack(track)}
                        aria-label={`Edit ${track.title}`}
                        className="min-h-[40px] min-w-[36px] flex items-center justify-center rounded-lg text-[#93c5fd]/40 hover:text-[#dbeafe] hover:bg-[#93c5fd]/10 transition-colors cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(track.id)}
                        aria-label={`Delete ${track.title} from device`}
                        className="min-h-[40px] min-w-[36px] flex items-center justify-center rounded-lg text-[#93c5fd]/40 hover:text-[#fda4af] hover:bg-[#fb7185]/10 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Quiet storage & privacy footer */}
      <div className="px-5 py-3.5 border-t border-[#93c5fd]/10 text-[12px] text-[#93c5fd]/55 flex items-center justify-between gap-3 shrink-0 pb-safe">
        <span className="tabular-nums truncate">
          {formatBytes(totalLibraryBytes)} saved
          {storageStats && storageStats.quota > 0
            ? ` · ${formatBytes(Math.max(0, storageStats.quota - storageStats.usage))} free`
            : ''}
        </span>
        <button
          type="button"
          onClick={onOpenAbout}
          className="text-[#93c5fd]/65 hover:text-[#dbeafe] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Privacy
        </button>
      </div>
    </div>
  );
};
