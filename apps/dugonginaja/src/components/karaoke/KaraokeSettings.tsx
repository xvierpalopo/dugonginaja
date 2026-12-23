'use client';

import { useEffect } from 'react';
import {
  Check,
  ChevronDown,
  Download,
  FileAudio,
  FileText,
  Hand,
  Moon,
  RefreshCw,
  RotateCcw,
  Sun,
  Upload,
  Video,
} from 'lucide-react';
import { SORAMIMI_TARGET_CHOICES, isValidSoramimiLang } from '@dugongin/phonetic-engine/phonetics/soramimi';
import { PLAYBACK_RATES } from '@/hooks/usePersistentKaraokePlayer';
import type { UseSoramimiResult } from '@/hooks/useSoramimi';
import {
  buildLrcSubtitle,
  buildSrtSubtitle,
  triggerTextDownload,
  type SubtitleFormat,
  type SubtitleLanguageMode,
} from '@/lib/export/subtitles';
import type { YoutubeCandidate, YoutubeCandidateCategory } from '@/lib/karaoke-contracts';
import {
  LYRIC_TEXT_SIZES,
  lyricSourceName,
  lyricTimingName,
  tempoText,
  toggleLayer,
  type StagePrefs,
} from '@/lib/karaoke-layers';
import { TARGET_SCRIPT_CHOICES } from '@/lib/languages';
import { formatClock, formatOffset } from '@/lib/lyrics/lrc-parser';
import { ArtworkImage } from '../ArtworkImage';
import { useKaraokePlayer } from '../providers/KaraokePlayerProvider';
import { usePreferences } from '../providers/PreferencesProvider';
import { ActionRow, Choice, Section, SelectField, Toggle } from '../SettingsControls';

const CATEGORY_LABEL: Record<YoutubeCandidateCategory, string> = {
  official_audio: 'Audio Resmi',
  official_lyric: 'Lyric Video Resmi',
  official_mv: 'Video Musik Resmi',
  fallback: 'Unggahan Lain',
};

const OFFSET_STEPS = [-0.5, -0.1, 0, 0.1, 0.5] as const;
const RATE_OPTIONS = PLAYBACK_RATES.map((rate) => ({ id: rate, label: `${rate.toFixed(2).replace(/0$/, '')}×` }));
const BACKGROUNDS = [
  { id: 'video_blur', label: 'Sampul' },
  { id: 'ambient', label: 'Lembut' },
  { id: 'plain', label: 'Polos' },
] as const;
const STYLES = [
  { id: 'santai', label: 'Santai' },
  { id: 'rapi', label: 'Rapi' },
] as const;
const MEANING_LANGS = [
  { id: 'id', label: 'Indonesia' },
  { id: 'en', label: 'Inggris' },
] as const;
const DOWNLOADS: ReadonlyArray<[SubtitleFormat, SubtitleLanguageMode, string]> = [
  ['srt', 'dugong', 'Cara baca (.srt)'],
  ['srt', 'bilingual', 'Cara baca + lirik asli (.srt)'],
  ['lrc', 'dugong', 'Cara baca (.lrc)'],
  ['lrc', 'bilingual', 'Cara baca + lirik asli (.lrc)'],
];

const stepText = (sec: number) => `${sec > 0 ? '+' : '−'}${Math.abs(sec).toFixed(1).replace('.', ',')}`;

interface KaraokeSettingsProps {
  prefs: StagePrefs;
  updatePrefs: (change: (prev: StagePrefs) => StagePrefs) => void;
  soramimi: UseSoramimiResult;
  /** Tapping a line sets the timing instead of jumping there. Always so for lyrics without timestamps. */
  tapSync: boolean;
  onTapSync: (on: boolean) => void;
  onPaste: () => void;
  onClose: () => void;
}

/** Everything that is not needed while singing, in the order people look for it. */
export function KaraokeSettings({
  prefs,
  updatePrefs,
  soramimi,
  tapSync,
  onTapSync,
  onPaste,
  onClose,
}: KaraokeSettingsProps) {
  const app = usePreferences();
  const player = useKaraokePlayer();
  const {
    trackMeta,
    displayLines,
    durationSec,
    offsetSec,
    shiftOffsetSec,
    tempoScale,
    tapProgress,
    resetSync,
    lineStartSec,
    syncSource,
    playbackRate,
    setPlaybackRate,
    adaptiveSyncInfo,
    autoTempoScale,
    setAutoTempoScale,
    versionMatches,
  } = player;
  const { layers } = prefs;
  const isMoved = offsetSec !== 0 || tempoScale !== 1 || tapProgress !== 'none';
  const tappedTempo = trackMeta.isSynced ? tempoText(tempoScale) : null;
  const viaSpotify = syncSource === 'spotify' || syncSource === 'spotify_companion';

  const flip = (key: keyof StagePrefs['layers']) =>
    updatePrefs((prev) => ({ ...prev, layers: toggleLayer(prev.layers, key) }));

  const download = (format: SubtitleFormat, mode: SubtitleLanguageMode) => {
    const name =
      trackMeta.title
        .toLowerCase()
        .replace(/[^\p{L}\p{N}]+/gu, '-')
        .replace(/^-|-$/g, '') || 'lirik';
    const content =
      format === 'lrc'
        ? buildLrcSubtitle(displayLines, lineStartSec, mode, trackMeta)
        : buildSrtSubtitle(displayLines, lineStartSec, mode, durationSec);
    triggerTextDownload(`${name}-${mode === 'bilingual' ? 'dua-baris' : 'cara-baca'}.${format}`, content);
  };

  return (
    <div className="space-y-6 pb-2">
      <Section
        title="Geser sinkronisasi"
        hint={
          trackMeta.isSynced
            ? 'Lirik telat? Tekan +. Lirik duluan? Tekan −.'
            : 'Ketuk dua baris saat dinyanyikan, lalu rapikan di sini.'
        }
      >
        <p
          data-testid="sync-offset-readout"
          aria-live="polite"
          className="text-center font-display text-2xl font-bold tabular-nums text-[var(--accent)]"
        >
          {formatOffset(offsetSec)}
          {tappedTempo ? (
            <span data-testid="sync-tempo-readout" className="block text-[13px] font-semibold text-[var(--ink-muted)]">
              Videonya {tappedTempo}, liriknya ikut
            </span>
          ) : null}
        </p>
        <div role="group" aria-label="Geser sinkronisasi" className="grid grid-cols-5 gap-1.5">
          {OFFSET_STEPS.map((step) => (
            <button
              key={step}
              type="button"
              disabled={step === 0 && !isMoved}
              onClick={() => (step === 0 ? resetSync() : shiftOffsetSec(step))}
              data-testid={step === 0 ? 'sync-reset' : undefined}
              aria-label={step === 0 ? 'Reset geseran dan tempo' : `Geser ${stepText(step)} detik`}
              className="flex h-13 cursor-pointer flex-col items-center justify-center rounded-2xl bg-[var(--surface-subtle)] text-sm leading-tight font-bold tabular-nums text-[var(--ink)] hover:bg-[var(--surface-high)] disabled:cursor-default disabled:opacity-45"
            >
              {step === 0 ? (
                'Reset'
              ) : (
                <>
                  {stepText(step)}
                  <span className="text-xs font-medium text-[var(--ink-muted)]">dtk</span>
                </>
              )}
            </button>
          ))}
        </div>
        <p className="text-center text-xs text-[var(--ink-muted)]">Tersimpan otomatis untuk lagu ini.</p>
        {trackMeta.isSynced && displayLines.length > 0 ? (
          <ActionRow
            icon={tapSync ? <RotateCcw size={16} /> : <Hand size={16} />}
            label={tapSync ? 'Berhenti menyamakan' : 'Samakan dengan ketukan'}
            onClick={() => onTapSync(!tapSync)}
            testId="tap-sync-toggle"
          />
        ) : null}
        {adaptiveSyncInfo.hasDurationMismatch && tapProgress === 'none' ? (
          <Toggle
            label="Samakan tempo dengan lagu"
            on={autoTempoScale}
            onToggle={() => setAutoTempoScale((v) => !v)}
            testId="adaptive-tempo-toggle"
          />
        ) : null}
      </Section>

      <SourceSection />
      <VideoSourceSection />

      <Section
        title="Kecepatan putar"
        hint={viaSpotify ? 'Spotify tidak bisa diputar lebih pelan. Pindah ke YouTube dulu.' : undefined}
      >
        <Choice
          label="Kecepatan putar"
          value={viaSpotify ? 1 : playbackRate}
          options={RATE_OPTIONS}
          onChange={setPlaybackRate}
          disabled={viaSpotify}
        />
      </Section>

      <Section title="Lapisan lirik">
        <Toggle label="Lirik asli" on={layers.original} onToggle={() => flip('original')} testId="layer-original" />
        <Toggle label="Cara baca" on={layers.reading} onToggle={() => flip('reading')} testId="layer-reading" />
        <Toggle label="Plesetan" on={layers.soramimi} onToggle={() => flip('soramimi')} testId="layer-soramimi" />
        {layers.soramimi ? (
          <SelectField
            label="Plesetkan ke bahasa"
            value={app.soramimiTargetLang}
            options={SORAMIMI_TARGET_CHOICES.map(({ id, label }) => ({ id, label: `Plesetan ${label}` }))}
            onChange={(next) => {
              if (isValidSoramimiLang(next)) app.setSoramimiTargetLang(next);
            }}
          />
        ) : null}
        {layers.soramimi && soramimi.maxVariants > 1 ? (
          <ActionRow
            icon={<RefreshCw size={16} />}
            label={`Variasi lain (${(soramimi.variantIndex % soramimi.maxVariants) + 1}/${soramimi.maxVariants})`}
            onClick={soramimi.cycleVariant}
          />
        ) : null}
        <Toggle
          label="Arti"
          on={app.showTranslation}
          onToggle={app.toggleShowTranslation}
          testId="karaoke-toggle-translation"
        />
        {app.showTranslation ? (
          <Choice
            label="Bahasa arti"
            value={app.translationTargetLang}
            options={MEANING_LANGS}
            onChange={app.setTranslationTargetLang}
          />
        ) : null}
        <Toggle label="Sorot kata demi kata" on={layers.words} onToggle={() => flip('words')} testId="layer-words" />
      </Section>

      <Section title="Ukuran teks lirik">
        <Choice
          label="Ukuran teks lirik"
          value={LYRIC_TEXT_SIZES.find((size) => size.scale === prefs.textScale)?.id ?? 'custom'}
          options={LYRIC_TEXT_SIZES as ReadonlyArray<{ id: string; label: string }>}
          onChange={(id) => {
            const size = LYRIC_TEXT_SIZES.find((s) => s.id === id);
            if (size) updatePrefs((prev) => ({ ...prev, textScale: size.scale }));
          }}
        />
      </Section>

      <Section title="Lirik dan lagu sendiri">
        <ActionRow icon={<FileText size={16} />} label="Tempel lirik sendiri" onClick={onPaste} />
        <label className="flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-2xl bg-[var(--surface-subtle)] px-4 text-sm font-medium text-[var(--ink)] focus-within:outline-2 focus-within:outline-[var(--accent)]">
          <Upload size={16} className="shrink-0 text-[var(--accent)]" />
          <span className="truncate">Pakai lagu dari perangkat</span>
          <input
            type="file"
            accept="audio/*"
            onChange={(e) => {
              player.handleLoadAudioFile(e.target.files?.[0]);
              e.target.value = '';
              onClose();
            }}
            className="sr-only"
          />
        </label>
        {syncSource === 'audio' && player.audioFileName ? (
          <ActionRow
            icon={<FileAudio size={16} />}
            label={`Lepas ${player.audioFileName}`}
            onClick={player.handleClearAudioFile}
          />
        ) : null}
      </Section>

      {versionMatches.length > 1 ? (
        <Fold title={`Versi lirik (${versionMatches.length})`}>
          <div role="group" aria-label="Pilih versi lirik" className="space-y-1.5">
            {versionMatches.map((version) => {
              const current = version.id === trackMeta.id;
              return (
                <button
                  key={version.id}
                  type="button"
                  aria-pressed={current}
                  onClick={() => player.handleSelectLrclibTrack(version, versionMatches, true)}
                  className={`flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-2xl px-4 py-2 text-left text-sm text-[var(--ink)] ${
                    current ? 'bg-[var(--accent-tint)] font-bold' : 'bg-[var(--surface-subtle)]'
                  }`}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{version.trackName}</span>
                    <span className="block truncate text-xs font-normal text-[var(--ink-muted)]">
                      {[
                        version.artistName,
                        version.duration ? formatClock(version.duration) : '',
                        version.syncedLyrics ? 'Sinkron' : 'Teks',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </span>
                  {current ? <Check size={16} className="shrink-0 text-[var(--accent)]" /> : null}
                </button>
              );
            })}
          </div>
        </Fold>
      ) : null}

      <Fold title="Tampilan dan gaya baca">
        <Choice
          label="Latar panggung"
          value={prefs.background}
          options={BACKGROUNDS}
          onChange={(background) => updatePrefs((prev) => ({ ...prev, background }))}
        />
        <Choice label="Gaya baca" value={app.readingStyle} options={STYLES} onChange={app.setReadingStyle} />
        <SelectField
          label="Cara baca ditulis dengan huruf"
          value={app.targetScript}
          options={TARGET_SCRIPT_CHOICES}
          onChange={(next) => {
            const choice = TARGET_SCRIPT_CHOICES.find((c) => c.id === next);
            if (choice) app.changeTargetScript(choice.id);
          }}
        />
        <Toggle label="Biarkan nama dan merek apa adanya" on={app.protectEntities} onToggle={app.toggleProtectEntities} />
        <Toggle
          label="Ubah juga kata Inggris di lagu campuran"
          on={app.convertEnglishInMixed}
          onToggle={app.toggleConvertEnglishInMixed}
        />
        <ActionRow
          icon={app.theme === 'light' ? <Moon size={16} /> : <Sun size={16} />}
          label={app.theme === 'light' ? 'Ubah ke tema gelap' : 'Ubah ke tema terang'}
          onClick={app.toggleTheme}
        />
      </Fold>

      <Fold title="Unduh lirik">
        {DOWNLOADS.map(([format, mode, label]) => (
          <ActionRow
            key={`${format}-${mode}`}
            icon={<Download size={16} />}
            label={label}
            disabled={displayLines.length === 0}
            onClick={() => download(format, mode)}
          />
        ))}
      </Fold>
    </div>
  );
}

function Fold({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <details className="group border-t border-[var(--border)] pt-2">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 text-sm font-bold text-[var(--ink)] [&::-webkit-details-marker]:hidden">
        {title}
        <ChevronDown
          size={18}
          aria-hidden="true"
          className="shrink-0 text-[var(--ink-muted)] transition-transform duration-150 ease-[cubic-bezier(0,0,0.2,1)] group-open:rotate-180 motion-reduce:transition-none"
        />
      </summary>
      <div className="space-y-2 pt-1 pb-2">{children}</div>
    </details>
  );
}

/** Where the music and the words come from. Quiet facts for the curious; the stage itself stays silent about them. */
function SourceSection() {
  const { syncSource, ytVideoId, videoChoices, trackMeta, displayLines, audioFileName, tapProgress } = useKaraokePlayer();
  const video = videoChoices.items.find((item) => item.videoId === ytVideoId);
  const audio =
    syncSource === 'youtube' && ytVideoId
      ? { name: video ? CATEGORY_LABEL[video.category] : 'Video YouTube', detail: video?.channelName }
      : syncSource === 'spotify' || syncSource === 'spotify_companion'
        ? { name: 'Spotify', detail: undefined }
        : syncSource === 'audio'
          ? { name: 'File dari perangkat', detail: audioFileName ?? undefined }
          : { name: 'Tanpa musik', detail: 'lirik berjalan sendiri' };
  const hasLyrics = displayLines.length > 0;
  const measured = trackMeta.tempoRatio ? tempoText(1 / trackMeta.tempoRatio) : null;
  const rows = [
    { label: 'Audio', testId: 'source-audio', ...audio },
    {
      label: 'Lirik',
      testId: 'source-lyrics',
      name: hasLyrics ? lyricSourceName(trackMeta.source) : 'Belum ada',
      detail: hasLyrics ? lyricTimingName(trackMeta.source, trackMeta.isSynced, tapProgress === 'locked') : undefined,
    },
    ...(measured ? [{ label: 'Tempo', testId: 'source-tempo', name: `Videonya ${measured}`, detail: 'liriknya sudah ikut' }] : []),
  ];
  return (
    <Section title="Sumber lagu ini">
      <dl data-testid="karaoke-sources" className="space-y-2 rounded-2xl bg-[var(--surface-subtle)] px-4 py-3 text-[13px]">
        {rows.map(({ label, testId, name, detail }) => (
          <div key={label} data-testid={testId} className="flex gap-3">
            <dt className="w-12 shrink-0 text-[var(--ink-muted)]">{label}</dt>
            <dd className="min-w-0 flex-1 text-[var(--ink)]">
              <span className="font-semibold">{name}</span>
              {detail ? <span className="block truncate text-[var(--ink-muted)]">{detail}</span> : null}
            </dd>
          </div>
        ))}
      </dl>
    </Section>
  );
}

function VideoSourceSection() {
  const {
    syncSource,
    ytVideoId,
    videoChoices,
    failedVideoIds,
    loadVideoChoices,
    handleSelectVideo,
    handleSwitchSpotifyToYouTube,
    currentTrackKey,
    lyricsLoading,
    resolvingLink,
  } = useKaraokePlayer();

  // Ask only once the panel is open; a song that is still being identified has no name to search for.
  const waiting = lyricsLoading || resolvingLink;
  useEffect(() => {
    if (!waiting) void loadVideoChoices();
  }, [loadVideoChoices, currentTrackKey, waiting]);

  const isCurrent = (video: YoutubeCandidate) => syncSource === 'youtube' && video.videoId === ytVideoId;
  const { status, items } = videoChoices;

  return (
    <Section title="Sumber video" hint="Kalau videonya kurang pas, pilih yang lain. Lagunya mulai dari awal.">
      {syncSource === 'spotify' ? (
        <ActionRow
          icon={<Video size={16} />}
          label="Putar lewat YouTube"
          onClick={() => void handleSwitchSpotifyToYouTube()}
        />
      ) : null}

      {status === 'loading' || (status === 'idle' && waiting) ? (
        <div role="status" aria-label="Mencari video" className="space-y-1.5">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-[68px] rounded-2xl bg-[var(--surface-subtle)] motion-safe:animate-pulse" />
          ))}
        </div>
      ) : null}

      {status === 'error' ? (
        <>
          <p className="text-[13px] text-[var(--ink-muted)]">Daftar videonya belum bisa dimuat.</p>
          <ActionRow icon={<RefreshCw size={16} />} label="Coba lagi" onClick={() => void loadVideoChoices()} />
        </>
      ) : null}

      {status === 'ready' && items.length === 0 ? (
        <p className="text-[13px] text-[var(--ink-muted)]">Belum ada video lain untuk lagu ini.</p>
      ) : null}

      {items.length > 0 && syncSource === 'youtube' && !items.some(isCurrent) ? (
        <p className="text-[13px] text-[var(--ink-muted)]">Sekarang memakai video pilihanmu sendiri.</p>
      ) : null}

      {items.length > 0 ? (
        <div role="group" aria-label="Pilih sumber video" className="space-y-1.5" data-testid="video-source-list">
          {items.map((video) => {
            const current = isCurrent(video);
            const failed = failedVideoIds.has(video.videoId);
            return (
              <button
                key={video.videoId}
                type="button"
                aria-pressed={current}
                disabled={failed}
                data-video-id={video.videoId}
                data-video-category={video.category}
                onClick={() => handleSelectVideo(video)}
                className={`flex w-full cursor-pointer items-center gap-3 rounded-2xl p-2 pr-3 text-left disabled:cursor-not-allowed disabled:opacity-50 ${
                  current ? 'bg-[var(--accent-tint)] ring-1 ring-[var(--accent)]' : 'bg-[var(--surface-subtle)]'
                }`}
              >
                <span className="aspect-video w-[84px] shrink-0 overflow-hidden rounded-xl bg-[#090A0F]">
                  <ArtworkImage src={video.thumbnailUrl} ytVideoId={video.videoId} alt="" className="h-full w-full object-cover" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] font-bold text-[var(--ink)]">
                    {CATEGORY_LABEL[video.category]} · {formatClock(video.durationSec)}
                  </span>
                  <span className="block truncate text-xs text-[var(--ink-muted)]">{video.channelName}</span>
                  <span className="line-clamp-2 text-xs leading-snug text-[var(--ink-muted)]">
                    {failed ? 'Tidak bisa diputar di sini' : video.reason}
                  </span>
                </span>
                {current ? <Check size={18} className="shrink-0 text-[var(--accent)]" /> : null}
              </button>
            );
          })}
        </div>
      ) : null}
    </Section>
  );
}
