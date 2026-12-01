'use client';

import { useEffect, useState } from 'react';
import { ArrowLeft, ChevronRight, Disc3, Heart, History, ListMusic } from 'lucide-react';
import {
  fetchSpotifyPlaylistTracks,
  fetchSpotifyPlaylists,
  fetchSpotifyRecentlyPlayed,
  fetchSpotifySavedTracks,
} from '@/lib/spotify-auth';
import type { SpotifyPlaylistItem, SpotifyTrackItem } from '@/lib/types';

type SpotifyLibTab = 'recent' | 'liked' | 'playlists';

interface SpotifyLibrarySectionProps {
  onSelectTrack: (track: SpotifyTrackItem) => void;
}

function formatSecClock(sec: number): string {
  const safe = Math.max(0, Math.round(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export default function SpotifyLibrarySection({
  onSelectTrack,
}: SpotifyLibrarySectionProps) {
  const [activeTab, setActiveTab] = useState<SpotifyLibTab>('recent');
  const [recentTracks, setRecentTracks] = useState<SpotifyTrackItem[]>([]);
  const [likedTracks, setLikedTracks] = useState<SpotifyTrackItem[]>([]);
  const [playlists, setPlaylists] = useState<SpotifyPlaylistItem[]>([]);
  const [selectedPlaylist, setSelectedPlaylist] = useState<SpotifyPlaylistItem | null>(
    null
  );
  const [playlistTracks, setPlaylistTracks] = useState<SpotifyTrackItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setErrorMsg(null);

    const load = async () => {
      if (activeTab === 'recent' && recentTracks.length === 0) {
        setLoading(true);
        try {
          const rows = await fetchSpotifyRecentlyPlayed();
          if (active) setRecentTracks(rows);
        } catch (err) {
          if (active) {
            setErrorMsg(
              err instanceof Error ? err.message : 'Gagal memuat riwayat Spotify.'
            );
          }
        } finally {
          if (active) setLoading(false);
        }
      } else if (activeTab === 'liked' && likedTracks.length === 0) {
        setLoading(true);
        try {
          const rows = await fetchSpotifySavedTracks();
          if (active) setLikedTracks(rows);
        } catch (err) {
          if (active) {
            setErrorMsg(
              err instanceof Error ? err.message : 'Gagal memuat lagu disukai.'
            );
          }
        } finally {
          if (active) setLoading(false);
        }
      } else if (activeTab === 'playlists' && playlists.length === 0) {
        setLoading(true);
        try {
          const rows = await fetchSpotifyPlaylists();
          if (active) setPlaylists(rows);
        } catch (err) {
          if (active) {
            setErrorMsg(
              err instanceof Error ? err.message : 'Gagal memuat daftar playlist.'
            );
          }
        } finally {
          if (active) setLoading(false);
        }
      }
    };

    load();
    return () => {
      active = false;
    };
  }, [activeTab, recentTracks.length, likedTracks.length, playlists.length]);

  const handleOpenPlaylist = async (pl: SpotifyPlaylistItem) => {
    setSelectedPlaylist(pl);
    setPlaylistTracks([]);
    setLoading(true);
    setErrorMsg(null);
    try {
      const tracks = await fetchSpotifyPlaylistTracks(pl.id);
      setPlaylistTracks(tracks);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memuat isi playlist.');
    } finally {
      setLoading(false);
    }
  };

  const shownTracks =
    activeTab === 'recent'
      ? recentTracks
      : activeTab === 'liked'
        ? likedTracks
        : selectedPlaylist
          ? playlistTracks
          : [];

  return (
    <div data-testid="spotify-library-section" className="w-full space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-full bg-[var(--surface-low)] border border-[var(--border)] p-1 gap-1">
          {(
            [
              { id: 'recent', label: 'Baru Diputar', Icon: History },
              { id: 'liked', label: 'Lagu Disukai', Icon: Heart },
              { id: 'playlists', label: 'Playlist Kamu', Icon: ListMusic },
            ] as const
          ).map(({ id, label, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setActiveTab(id);
                  if (id !== 'playlists') setSelectedPlaylist(null);
                }}
                className={`ocean-pill-btn h-8 px-3.5 inline-flex items-center gap-1.5 text-[12px] font-semibold cursor-pointer transition-all ${
                  active
                    ? 'ocean-active-pill'
                    : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                }`}
              >
                <Icon size={13} strokeWidth={1.75} />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {activeTab === 'playlists' && selectedPlaylist ? (
          <button
            type="button"
            onClick={() => {
              setSelectedPlaylist(null);
              setPlaylistTracks([]);
              setErrorMsg(null);
            }}
            className="h-8 px-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-low)] text-[12px] font-medium text-[var(--ink)] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <ArrowLeft size={13} strokeWidth={1.75} />
            <span>Semua Playlist</span>
          </button>
        ) : null}
      </div>

      {activeTab === 'playlists' && selectedPlaylist ? (
        <div className="flex items-center gap-2 text-[12.5px] font-medium text-[var(--ink-muted)] px-1">
          <span>Playlist:</span>
          <span className="text-[var(--ink)] font-semibold">{selectedPlaylist.name}</span>
        </div>
      ) : null}

      {errorMsg ? (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 text-[12.5px] text-[var(--accent)]">
          {errorMsg}
        </div>
      ) : loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className="flex items-center gap-3 p-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] animate-pulse"
            >
              <div className="w-11 h-11 rounded-lg bg-[var(--surface-subtle)] shrink-0" />
              <div className="flex-1 space-y-1.5">
                <div className="h-3.5 w-3/4 rounded bg-[var(--surface-subtle)]" />
                <div className="h-3 w-1/2 rounded bg-[var(--surface-low)]" />
              </div>
            </div>
          ))}
        </div>
      ) : activeTab === 'playlists' && !selectedPlaylist ? (
        playlists.length === 0 ? (
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 text-center text-[13px] text-[var(--ink-muted)]">
            Belum ada playlist yang dapat ditampilkan.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
            {playlists.map((pl) => (
              <button
                key={pl.id}
                type="button"
                onClick={() => handleOpenPlaylist(pl)}
                className="text-left flex items-center gap-3 p-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--border-strong)] hover:bg-[var(--surface-low)] cursor-pointer transition-colors"
              >
                {pl.artworkUrl ? (
                  <img
                    src={pl.artworkUrl}
                    alt={pl.name}
                    loading="lazy"
                    className="w-12 h-12 rounded-lg object-cover bg-[var(--surface-low)] shrink-0"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-lg bg-[var(--surface-low)] flex items-center justify-center text-[var(--ink-muted)] shrink-0">
                    <Disc3 size={18} strokeWidth={1.75} />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-[13px] font-semibold text-[var(--ink)] truncate">
                    {pl.name}
                  </p>
                  <p className="text-[11.5px] text-[var(--ink-muted)] truncate">
                    {pl.trackCount} lagu · {pl.ownerName}
                  </p>
                </div>
                <ChevronRight size={15} className="text-[var(--ink-muted)] shrink-0" />
              </button>
            ))}
          </div>
        )
      ) : shownTracks.length === 0 ? (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 text-center text-[13px] text-[var(--ink-muted)]">
          Belum ada lagu di daftar ini.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {shownTracks.map((track, idx) => (
            <button
              key={`${track.id}-${idx}`}
              type="button"
              onClick={() => onSelectTrack(track)}
              className="ocean-glass text-left flex items-center gap-3 p-2.5 rounded-2xl hover:border-[#14B8A6]/45 hover:-translate-y-0.5 cursor-pointer transition-all"
            >
              {track.artworkUrl ? (
                <img
                  src={track.artworkUrl}
                  alt={track.title}
                  loading="lazy"
                  className="w-11 h-11 rounded-lg object-cover bg-[var(--surface-low)] shrink-0"
                />
              ) : (
                <div className="w-11 h-11 rounded-lg bg-[var(--surface-low)] flex items-center justify-center text-[var(--ink-muted)] shrink-0">
                  <Disc3 size={17} strokeWidth={1.75} />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-semibold text-[var(--ink)] truncate">
                  {track.title}
                </p>
                <p className="text-[11.5px] text-[var(--ink-muted)] truncate">
                  {track.artist}
                  {track.durationSeconds > 0
                    ? ` · ${formatSecClock(track.durationSeconds)}`
                    : ''}
                </p>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
