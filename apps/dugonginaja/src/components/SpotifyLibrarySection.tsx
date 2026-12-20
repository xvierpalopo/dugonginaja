'use client';

import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, LayoutGroup, motion } from 'framer-motion';
import {
  ArrowLeft,
  ChevronRight,
  Disc3,
  Heart,
  History,
  ListMusic,
  Loader2,
} from 'lucide-react';
import {
  DETAILS_SETTLE_DELAY_SEC,
  EASE_IN,
  EASE_OUT,
  LIST_STAGGER_SEC,
  PRESS_SCALE,
} from '@/lib/motion';
import {
  fetchSpotifyPlaylistTracks,
  fetchSpotifyPlaylists,
  fetchSpotifyRecentlyPlayed,
  fetchSpotifySavedTracks,
  disconnectAndReauthorizeSpotify,
  SpotifyApiError,
  startSpotifyLogin,
} from '@/lib/spotify-auth';
import type { SpotifyPlaylistItem, SpotifyTrackItem } from '@/lib/types';
import { describeNetworkError, isNetworkFailure } from '@/lib/network-errors';
import { ArtworkImage } from './ArtworkImage';
import { LAYOUT_MORPH_TRANSITION } from './MotionPrimitives';
import { SpotifyCapabilityBadge } from './SpotifyCapabilityBadge';
import { useSpotify } from './providers/SpotifyProvider';
import { isSpotifyDevModeError } from '@/lib/spotify-capability';

/** Raw fetch failures ("Failed to fetch") become a readable Indonesian message; Spotify API errors already are. */
function describeSpotifyError(err: unknown, fallback: string): string {
  if (err instanceof SpotifyApiError) return err.message;
  if (isNetworkFailure(err)) return describeNetworkError(err, fallback);
  return err instanceof Error && err.message ? err.message : fallback;
}

type SpotifyLibTab = 'recent' | 'liked' | 'playlists';

interface SpotifyLibrarySectionProps {
  onSelectTrack: (track: SpotifyTrackItem, queue?: SpotifyTrackItem[]) => void;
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
  const { capability, disconnect, markDevModeBlocked } = useSpotify();
  const [activeTab, setActiveTab] = useState<SpotifyLibTab>('recent');

  const [recentTracks, setRecentTracks] = useState<SpotifyTrackItem[]>([]);
  const [recentNextUrl, setRecentNextUrl] = useState<string | null>(null);

  const [likedTracks, setLikedTracks] = useState<SpotifyTrackItem[]>([]);
  const [likedNextUrl, setLikedNextUrl] = useState<string | null>(null);

  const [playlists, setPlaylists] = useState<SpotifyPlaylistItem[]>([]);
  const [playlistsNextUrl, setPlaylistsNextUrl] = useState<string | null>(null);

  const [selectedPlaylist, setSelectedPlaylist] = useState<SpotifyPlaylistItem | null>(
    null
  );
  const [playlistTracks, setPlaylistTracks] = useState<SpotifyTrackItem[]>([]);
  const [playlistNextUrl, setPlaylistNextUrl] = useState<string | null>(null);

  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [errorStatus, setErrorStatus] = useState<number | null>(null);
  /** True when the failed request was "Muat lebih banyak", so Coba Lagi repeats that instead of reloading the tab. */
  const [loadMoreFailed, setLoadMoreFailed] = useState(false);
  /** Bumped by Coba Lagi to re-run the tab's initial load effect. */
  const [reloadKey, setReloadKey] = useState(0);
  const openSeqRef = useRef(0);

  useEffect(() => {
    let active = true;
    setErrorMsg(null);
    setErrorStatus(null);
    setLoadMoreFailed(false);

    const load = async () => {
      if (activeTab === 'recent' && recentTracks.length === 0) {
        setLoading(true);
        try {
          const page = await fetchSpotifyRecentlyPlayed();
          if (active) {
            setRecentTracks(page.items);
            setRecentNextUrl(page.nextUrl);
          }
        } catch (err) {
          if (active) {
            setErrorMsg(
              describeSpotifyError(err, 'Gagal memuat riwayat Spotify.')
            );
            setErrorStatus(err instanceof SpotifyApiError ? err.status : null);
          }
        } finally {
          if (active) setLoading(false);
        }
      } else if (activeTab === 'liked' && likedTracks.length === 0) {
        setLoading(true);
        try {
          const page = await fetchSpotifySavedTracks();
          if (active) {
            setLikedTracks(page.items);
            setLikedNextUrl(page.nextUrl);
          }
        } catch (err) {
          if (active) {
            setErrorMsg(
              describeSpotifyError(err, 'Gagal memuat lagu disukai.')
            );
            setErrorStatus(err instanceof SpotifyApiError ? err.status : null);
          }
        } finally {
          if (active) setLoading(false);
        }
      } else if (activeTab === 'playlists' && playlists.length === 0) {
        setLoading(true);
        try {
          const page = await fetchSpotifyPlaylists();
          if (active) {
            setPlaylists(page.items);
            setPlaylistsNextUrl(page.nextUrl);
          }
        } catch (err) {
          if (active) {
            setErrorMsg(
              describeSpotifyError(err, 'Gagal memuat daftar playlist.')
            );
            setErrorStatus(err instanceof SpotifyApiError ? err.status : null);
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
  }, [activeTab, recentTracks.length, likedTracks.length, playlists.length, reloadKey]);

  const handleOpenPlaylist = async (pl: SpotifyPlaylistItem) => {
    setSelectedPlaylist(pl);
    setPlaylistTracks([]);
    setPlaylistNextUrl(null);
    setLoading(true);
    setErrorMsg(null);
    setErrorStatus(null);
    const seq = ++openSeqRef.current;
    try {
      const page = await fetchSpotifyPlaylistTracks(pl.id);
      if (seq !== openSeqRef.current) return;
      setPlaylistTracks(page.items);
      setPlaylistNextUrl(page.nextUrl);
    } catch (err) {
      if (seq !== openSeqRef.current) return;
      setErrorMsg(describeSpotifyError(err, 'Gagal memuat isi playlist.'));
      setErrorStatus(err instanceof SpotifyApiError ? err.status : null);
    } finally {
      if (seq === openSeqRef.current) setLoading(false);
    }
  };

  const handleBackToPlaylists = () => {
    openSeqRef.current++;
    setSelectedPlaylist(null);
    setPlaylistTracks([]);
    setPlaylistNextUrl(null);
    setErrorMsg(null);
    setErrorStatus(null);
    setLoading(false);
  };

  const handleLoadMore = async () => {
    if (loadingMore) return;
    setLoadingMore(true);
    setErrorMsg(null);
    setLoadMoreFailed(false);
    try {
      if (activeTab === 'recent' && recentNextUrl) {
        const page = await fetchSpotifyRecentlyPlayed(recentNextUrl);
        setRecentTracks((prev) => {
          const seen = new Set(prev.map((x) => x.id));
          return [...prev, ...page.items.filter((x) => !seen.has(x.id))];
        });
        setRecentNextUrl(page.nextUrl);
      } else if (activeTab === 'liked' && likedNextUrl) {
        const page = await fetchSpotifySavedTracks(likedNextUrl);
        setLikedTracks((prev) => {
          const seen = new Set(prev.map((x) => x.id));
          return [...prev, ...page.items.filter((x) => !seen.has(x.id))];
        });
        setLikedNextUrl(page.nextUrl);
      } else if (activeTab === 'playlists') {
        if (selectedPlaylist && playlistNextUrl) {
          const page = await fetchSpotifyPlaylistTracks(
            selectedPlaylist.id,
            playlistNextUrl
          );
          setPlaylistTracks((prev) => [...prev, ...page.items]);
          setPlaylistNextUrl(page.nextUrl);
        } else if (!selectedPlaylist && playlistsNextUrl) {
          const page = await fetchSpotifyPlaylists(playlistsNextUrl);
          setPlaylists((prev) => {
            const seen = new Set(prev.map((x) => x.id));
            return [...prev, ...page.items.filter((x) => !seen.has(x.id))];
          });
          setPlaylistsNextUrl(page.nextUrl);
        }
      }
    } catch (err) {
      setErrorMsg(describeSpotifyError(err, 'Gagal memuat halaman berikutnya.'));
      setLoadMoreFailed(true);
    } finally {
      setLoadingMore(false);
    }
  };

  const needsReauth =
    errorStatus !== 403 && (errorStatus === 401 || /token|auth/i.test(errorMsg ?? ''));

  const shownTracks =
    activeTab === 'recent'
      ? recentTracks
      : activeTab === 'liked'
        ? likedTracks
        : selectedPlaylist
          ? playlistTracks
          : [];

  const activeNextUrl =
    activeTab === 'recent'
      ? recentNextUrl
      : activeTab === 'liked'
        ? likedNextUrl
        : selectedPlaylist
          ? playlistNextUrl
          : playlistsNextUrl;

  return (
    <div
      data-testid="spotify-library-section"
      className={`w-full space-y-3.5 ${
        activeTab === 'playlists' && selectedPlaylist
          ? 'flex min-h-[50dvh] flex-col overflow-y-auto pb-32'
          : ''
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <LayoutGroup id="spotify-lib-tabs">
          <div className="inline-flex max-w-full gap-1 overflow-x-auto rounded-full border border-[var(--border)] bg-[var(--surface-low)] p-1">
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
                    if (id !== 'playlists') handleBackToPlaylists();
                  }}
                  className={`ocean-pill-btn relative inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap px-3.5 text-[12px] font-semibold transition-colors ${
                    active
                      ? 'text-[#F8FAFC]'
                      : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  {active ? (
                    <motion.span
                      layoutId="spotifyLibSubTab"
                      transition={LAYOUT_MORPH_TRANSITION}
                      className="ocean-active-pill absolute inset-0 rounded-full"
                    />
                  ) : null}
                  <Icon size={13} strokeWidth={1.75} className="relative z-10" />
                  <span className="relative z-10">{label}</span>
                </button>
              );
            })}
          </div>
        </LayoutGroup>

        <SpotifyCapabilityBadge capability={capability} className="max-w-full" />
      </div>

      {activeTab === 'playlists' && selectedPlaylist ? (
        <div>
          <button
            type="button"
            onClick={handleBackToPlaylists}
            className="mb-4 inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm font-medium text-[var(--ink)] active:scale-[0.98] transition-transform touch-manipulation"
          >
            <ArrowLeft size={15} strokeWidth={1.75} />
            <span>Kembali ke Playlist</span>
          </button>
          <div className="flex items-center gap-2 px-1 text-[12.5px] font-medium text-[var(--ink-muted)]">
            <span className="min-w-0 truncate font-semibold text-[var(--ink)]">
              {selectedPlaylist.name}
            </span>
            <span className="shrink-0 text-[11px] tabular-nums">
              ({playlistTracks.length}
              {selectedPlaylist.trackCount > 0 ? `/${selectedPlaylist.trackCount}` : ''} lagu)
            </span>
          </div>
        </div>
      ) : null}

      {errorMsg ? (
        <div
          role="alert"
          className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 text-[12.5px] text-[var(--accent)]"
        >
          {activeTab === 'playlists' && selectedPlaylist ? (
            <div className="space-y-3">
              <p className="text-sm font-semibold text-[var(--ink)]">
                {errorStatus === 403 && isSpotifyDevModeError(errorStatus, errorMsg)
                  ? 'Akun Belum Terdaftar di Akses Beta'
                  : errorStatus === 403
                    ? 'Izin Playlist Belum Diperbarui'
                    : 'Gagal memuat lagu di playlist ini'}
              </p>
              {errorStatus === 403 && isSpotifyDevModeError(errorStatus, errorMsg) ? (
                <p className="text-[12.5px] leading-relaxed text-[var(--ink-muted)]">
                  Akun Spotify ini belum masuk daftar akses beta DugonginAja. Kamu tetap bisa langsung karaoke penuh lewat YouTube tanpa perlu login.
                </p>
              ) : errorStatus === 403 ? (
                <p className="text-[12.5px] text-[var(--ink-muted)]">
                  Token kamu belum memiliki izin baca playlist atau playlist ini dibatasi oleh
                  Spotify. Silakan masuk ulang untuk menyetujui izin baru.
                </p>
              ) : null}
              <div className="flex flex-wrap gap-2">
                {errorStatus === 403 && isSpotifyDevModeError(errorStatus, errorMsg) ? (
                  <button
                    type="button"
                    onClick={() => {
                      markDevModeBlocked();
                      disconnect();
                    }}
                    className="ocean-pill-btn ocean-active-pill min-h-11 cursor-pointer px-5 text-xs font-bold"
                  >
                    Lanjut Karaoke via YouTube
                  </button>
                ) : errorStatus === 403 ? (
                  <button
                    type="button"
                    onClick={() => void disconnectAndReauthorizeSpotify()}
                    className="ocean-pill-btn min-h-11 cursor-pointer bg-[#1DB954] px-5 text-xs font-bold text-black hover:bg-[#1ED760]"
                  >
                    Perbarui Izin Spotify (Masuk Ulang)
                  </button>
                ) : null}
                {needsReauth ? (
                  <button
                    type="button"
                    onClick={() => void startSpotifyLogin()}
                    className="ocean-pill-btn ocean-active-pill min-h-11 cursor-pointer px-5 text-xs font-semibold"
                  >
                    Hubungkan Ulang Spotify
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => handleOpenPlaylist(selectedPlaylist)}
                  className={`ocean-pill-btn min-h-11 cursor-pointer px-5 text-xs font-semibold ${
                    needsReauth || (errorStatus === 403 && isSpotifyDevModeError(errorStatus, errorMsg))
                      ? 'border border-[var(--border-strong)] text-[var(--ink)]'
                      : 'ocean-active-pill'
                  }`}
                >
                  Coba Lagi
                </button>
              </div>
            </div>
          ) : errorStatus === 403 && isSpotifyDevModeError(errorStatus, errorMsg) ? (
            <div className="space-y-3">
              <p className="text-sm font-semibold text-[var(--ink)]">
                Akun Belum Terdaftar di Akses Beta
              </p>
              <p className="text-[12.5px] leading-relaxed text-[var(--ink-muted)]">
                Akun Spotify ini belum masuk daftar akses beta DugonginAja. Tenang, semua lagu dan lirik tetap bisa diputar lewat YouTube.
              </p>
              <button
                type="button"
                onClick={() => {
                  markDevModeBlocked();
                  disconnect();
                }}
                className="ocean-pill-btn ocean-active-pill min-h-10 cursor-pointer px-4 text-xs font-bold"
              >
                Lanjut Karaoke via YouTube
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p>{errorMsg}</p>
              <button
                type="button"
                onClick={() => {
                  if (loadMoreFailed) void handleLoadMore();
                  else setReloadKey((k) => k + 1);
                }}
                className="ocean-pill-btn ocean-active-pill min-h-11 cursor-pointer px-5 text-xs font-semibold"
              >
                Coba Lagi
              </button>
            </div>
          )}
        </div>
      ) : loading ? (
        <div
          data-testid="spotify-loading-skeleton"
          className={
            activeTab === 'playlists' && selectedPlaylist
              ? 'space-y-2.5'
              : 'grid grid-cols-1 gap-2.5 sm:grid-cols-2'
          }
        >
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="flex motion-safe:animate-pulse items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-2.5"
            >
              <div className="h-11 w-11 shrink-0 rounded-lg bg-[var(--surface-subtle)]" />
              <div className="flex-1 space-y-1.5">
                <div className="h-3.5 w-3/4 rounded bg-[var(--surface-subtle)]" />
                <div className="h-3 w-1/2 rounded bg-[var(--surface-low)]" />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <AnimatePresence mode="wait">
          {activeTab === 'playlists' && !selectedPlaylist ? (
            <motion.div
              key="spotify-playlist-grid"
              initial={{ opacity: 0, y: 6 }}
              animate={{
                opacity: 1,
                y: 0,
                transition: { duration: 0.2, ease: EASE_OUT },
              }}
              exit={{
                opacity: 0,
                y: -4,
                transition: { duration: 0.16, ease: EASE_IN },
              }}
              className="space-y-3.5"
            >
              {playlists.length === 0 ? (
                <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 text-center text-[13px] text-[var(--ink-muted)]">
                  Belum ada playlist yang dapat ditampilkan.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 md:grid-cols-3">
                  {playlists.map((pl, idx) => (
                    <motion.button
                      key={pl.id}
                      type="button"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{
                        opacity: 1,
                        y: 0,
                        transition: {
                          duration: 0.2,
                          delay: Math.min(idx, 18) * LIST_STAGGER_SEC,
                          ease: EASE_OUT,
                        },
                      }}
                      whileTap={{ scale: PRESS_SCALE }}
                      onClick={() => handleOpenPlaylist(pl)}
                      className="ocean-glass flex cursor-pointer touch-manipulation items-center gap-3 rounded-2xl p-2.5 text-left transition-[color,background-color,border-color,transform] hover:border-[#0E6370]/45 active:scale-[0.98] dark:hover:border-[#38BDF8]/50"
                    >
                      <ArtworkImage
                        src={pl.artworkUrl}
                        alt={pl.name}
                        loading="lazy"
                        className="h-12 w-12 shrink-0 rounded-lg bg-[var(--surface-low)] object-cover"
                        fallback={
                          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-[var(--surface-low)] text-[var(--ink-muted)]">
                            <Disc3 size={18} strokeWidth={1.75} />
                          </div>
                        }
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13px] font-semibold text-[var(--ink)]">
                          {pl.name}
                        </p>
                        <motion.p
                          initial={{ opacity: 0 }}
                          animate={{
                            opacity: 1,
                            transition: {
                              duration: 0.18,
                              delay:
                                Math.min(idx, 18) * LIST_STAGGER_SEC +
                                DETAILS_SETTLE_DELAY_SEC,
                              ease: EASE_OUT,
                            },
                          }}
                          className="truncate text-[11.5px] text-[var(--ink-muted)]"
                        >
                          {pl.trackCount} lagu · {pl.ownerName}
                        </motion.p>
                      </div>
                      <ChevronRight
                        size={15}
                        className="shrink-0 text-[var(--ink-muted)]"
                      />
                    </motion.button>
                  ))}
                </div>
              )}

              {activeNextUrl ? (
                <div className="flex justify-center pt-1">
                  <motion.button
                    type="button"
                    whileTap={{ scale: PRESS_SCALE }}
                    disabled={loadingMore}
                    onClick={handleLoadMore}
                    className="ocean-pill-btn inline-flex h-9 cursor-pointer items-center gap-2 border border-[var(--border-strong)] bg-[var(--surface-low)] px-5 text-xs font-semibold text-[var(--ink)] hover:border-[#0E6370]/50 dark:hover:border-[#38BDF8]/50 disabled:opacity-50"
                  >
                    {loadingMore ? (
                      <Loader2 size={14} className="motion-safe:animate-spin" />
                    ) : null}
                    <span>
                      {loadingMore ? 'Memuat...' : 'Tampilkan Lebih Banyak'}
                    </span>
                  </motion.button>
                </div>
              ) : null}
            </motion.div>
          ) : (
            <motion.div
              key={`spotify-tracks-${activeTab}-${selectedPlaylist?.id ?? 'root'}`}
              initial={{ opacity: 0, y: 6 }}
              animate={{
                opacity: 1,
                y: 0,
                transition: { duration: 0.2, ease: EASE_OUT },
              }}
              exit={{
                opacity: 0,
                y: -4,
                transition: { duration: 0.16, ease: EASE_IN },
              }}
              className="space-y-3.5"
            >
              {shownTracks.length === 0 ? (
                <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 text-center text-[13px] text-[var(--ink-muted)]">
                  Belum ada lagu di daftar ini.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {shownTracks.map((track, idx) => (
                    <motion.button
                      key={`${track.id}-${idx}`}
                      type="button"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{
                        opacity: 1,
                        y: 0,
                        transition: {
                          duration: 0.2,
                          delay: Math.min(idx, 20) * LIST_STAGGER_SEC,
                          ease: EASE_OUT,
                        },
                      }}
                      whileTap={{ scale: PRESS_SCALE }}
                      onClick={() => onSelectTrack(track, shownTracks)}
                      className="ocean-glass flex cursor-pointer items-center gap-3 rounded-2xl p-2.5 text-left transition-colors hover:border-[#0E6370]/45 dark:hover:border-[#38BDF8]/50"
                    >
                      <ArtworkImage
                        src={track.artworkUrl}
                        alt={track.title}
                        loading="lazy"
                        className="h-11 w-11 shrink-0 rounded-lg bg-[var(--surface-low)] object-cover"
                        fallback={
                          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[var(--surface-low)] text-[var(--ink-muted)]">
                            <Disc3 size={17} strokeWidth={1.75} />
                          </div>
                        }
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13px] font-semibold text-[var(--ink)]">
                          {track.title}
                        </p>
                        <motion.p
                          initial={{ opacity: 0 }}
                          animate={{
                            opacity: 1,
                            transition: {
                              duration: 0.18,
                              delay:
                                Math.min(idx, 20) * LIST_STAGGER_SEC +
                                DETAILS_SETTLE_DELAY_SEC,
                              ease: EASE_OUT,
                            },
                          }}
                          className="truncate text-[11.5px] text-[var(--ink-muted)]"
                        >
                          {track.artist}
                          {track.durationSeconds > 0
                            ? ` · ${formatSecClock(track.durationSeconds)}`
                            : ''}
                        </motion.p>
                      </div>
                    </motion.button>
                  ))}
                </div>
              )}

              {activeNextUrl ? (
                <div className="flex justify-center pt-1">
                  <motion.button
                    type="button"
                    whileTap={{ scale: PRESS_SCALE }}
                    disabled={loadingMore}
                    onClick={handleLoadMore}
                    className="ocean-pill-btn inline-flex h-9 cursor-pointer items-center gap-2 border border-[var(--border-strong)] bg-[var(--surface-low)] px-5 text-xs font-semibold text-[var(--ink)] hover:border-[#0E6370]/50 dark:hover:border-[#38BDF8]/50 disabled:opacity-50"
                  >
                    {loadingMore ? (
                      <Loader2 size={14} className="motion-safe:animate-spin" />
                    ) : null}
                    <span>
                      {loadingMore ? 'Memuat...' : 'Tampilkan Lebih Banyak'}
                    </span>
                  </motion.button>
                </div>
              ) : null}
            </motion.div>
          )}
        </AnimatePresence>
      )}
    </div>
  );
}
