'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type TouchEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowLeft, GraduationCap, Languages, LocateFixed, RefreshCw, Repeat, Search, SlidersHorizontal, Volume2, X } from 'lucide-react';
import {
  SORAMIMI_TARGET_CHOICES,
  getSoramimiTargetOption,
  isSoramimiNonLatin,
  isValidSoramimiLang,
} from '@dugongin/phonetic-engine/phonetics/soramimi';
import { useRectVars } from '@/hooks/useRectVars';
import { useEngineState } from '@/hooks/useEngineState';
import { useLyricAutoScroll } from '@/hooks/useLyricAutoScroll';
import { useSoramimi } from '@/hooks/useSoramimi';
import { useStagePrefs } from '@/hooks/useStagePrefs';
import { useTranslations } from '@/hooks/useTranslations';
import { practiceHrefFor, songLessonHrefFor } from '@/lib/cross-app';
import { clampTextScale, showReading, showSoramimi, stageNote, tempoText, type StagePrefs } from '@/lib/karaoke-layers';
import { MIN_TAP_LINES } from '@/lib/karaoke-sync-engine';
import { formatOffset } from '@/lib/lyrics/lrc-parser';
import { POPOVER_ENTER, POPOVER_EXIT, VIEW_ENTER, VIEW_EXIT } from '@/lib/motion';
import type { AlignedWord, ProcessedLyricLine } from '@/lib/types';
import { ArtworkImage } from '../ArtworkImage';
import { InteractiveParticleField } from '../InteractiveParticleField';
import { LyricsFallbackCard } from '../LyricsFallbackCard';
import MobileSheet, { useIsPhone } from '../MobileSheet';
import { useKaraokePlayer } from '../providers/KaraokePlayerProvider';
import { usePreferences } from '../providers/PreferencesProvider';
import { SoundwaveRibbon } from '../SoundwaveRibbon';
import { WordOverridePopover } from '../WordOverridePopover';
import { InterludeCountdown } from './InterludeCountdown';
import { KaraokeSettings } from './KaraokeSettings';
import { LyricLine } from './LyricLine';

interface KaraokeStageProps {
  onSpeak: (text: string) => void;
  onHome: () => void;
  onSearch: () => void;
  onPaste: () => void;
  /** Search again by hand for the song on stage. */
  onFindVideo: () => void;
}

const ICON_BUTTON =
  'inline-flex h-11 min-w-11 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-full px-3 text-sm font-semibold text-[var(--ink)] hover:bg-[var(--surface-high)]';

export function KaraokeStage({ onSpeak, onHome, onSearch, onPaste, onFindVideo }: KaraokeStageProps) {
  const app = usePreferences();
  const player = useKaraokePlayer();
  const {
    trackMeta,
    currentTrackKey,
    displayLines,
    activeLineIdx,
    batchProgress,
    isPlaying,
    offsetSec,
    lyricsLoading,
    seekToLine,
    tapLine,
    tapProgress,
    getTime,
    handleRepeatLine,
  } = player;
  const { theme, showTranslation, soramimiTargetLang, customDict } = app;
  const isLight = theme === 'light';
  const isPhone = useIsPhone();
  const { prefs, updatePrefs } = useStagePrefs(app.displayMode);
  const { layers, textScale } = prefs;

  const [settingsOpen, setSettingsOpen] = useState(false);
  const settingsButtonRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLElement | null>(null);
  const headerRef = useRef<HTMLElement | null>(null);
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const videoSlotRef = useRef<HTMLDivElement | null>(null);
  const stripRef = useRef<HTMLDivElement | null>(null);
  const hasVideo = player.syncSource === 'youtube' && Boolean(player.ytVideoId);
  useRectVars(videoSlotRef, '--video', [headerRef, stripRef], hasVideo);
  // Offline and error notices start under the video and the strip, never on top of them.
  useRectVars(stripRef, '--stage-strip', [headerRef, videoSlotRef]);

  const closeSettings = useCallback(() => {
    setSettingsOpen(false);
    settingsButtonRef.current?.focus({ preventScroll: true });
  }, []);

  // The panel beside the lyrics is not modal: tapping lines and singing go on, Escape closes it.
  useEffect(() => {
    if (!settingsOpen || isPhone) return;
    panelRef.current?.focus({ preventScroll: true });
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) closeSettings();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [settingsOpen, isPhone, closeSettings]);

  // ── Layers ──────────────────────────────────────────────────────────────────────────────────────
  const originals = useMemo(() => displayLines.map((l) => l.originalLine), [displayLines]);
  const { translations, status: translationStatus } = useTranslations(
    showTranslation,
    originals,
    app.selectedLang,
    app.translationTargetLang
  );
  const soramimi = useSoramimi(
    layers.soramimi,
    originals,
    app.selectedLang,
    soramimiTargetLang,
    app.convertEnglishInMixed
  );
  const soramimiHasReading = isSoramimiNonLatin(soramimiTargetLang);
  const soramimiRows = useMemo(
    () =>
      layers.soramimi
        ? displayLines.map((line, i) => {
            const candidates = soramimi.lineResults[i]?.candidates ?? [];
            const pick = candidates.length > 0 ? candidates[soramimi.variantIndex % candidates.length] : null;
            return {
              text: pick?.text ?? (layers.reading || layers.original ? '' : line.originalLine),
              reading: soramimiHasReading ? (pick?.reading ?? '') : null,
            };
          })
        : null,
    [layers, displayLines, soramimi.lineResults, soramimi.variantIndex, soramimiHasReading]
  );

  // ── Scrolling ───────────────────────────────────────────────────────────────────────────────────
  // On a phone the settings sheet covers the lower part: the active line moves up to stay visible.
  const { paused: scrollPaused, resume: resumeScroll } = useLyricAutoScroll({
    scrollerRef,
    activeLineIdx,
    isPlaying,
    songKey: currentTrackKey,
    anchor: settingsOpen && isPhone ? 0.04 : 0.45,
    layoutKey: [
      displayLines.length,
      displayLines[0]?.tokens.length ?? 0,
      textScale,
      layers.original,
      layers.reading,
      layers.soramimi,
      soramimi.status,
      soramimi.variantIndex,
      showTranslation,
      translationStatus,
      settingsOpen,
    ].join('|'),
  });

  // ── Lines ───────────────────────────────────────────────────────────────────────────────────────
  const [tapHint, setTapHint] = useState<string | null>(null);
  /** Timed lyrics jump to the tapped line; in this mode the tap sets the timing, as it always does without times. */
  const [tapSync, setTapSync] = useState(false);
  useEffect(() => {
    if (!tapHint) return;
    const timer = setTimeout(() => setTapHint(null), 5000);
    return () => clearTimeout(timer);
  }, [tapHint]);
  useEffect(() => {
    setTapSync(false);
    setTapHint(null);
  }, [currentTrackKey]);

  const changeTapSync = useCallback(
    (on: boolean) => {
      setTapSync(on);
      setTapHint(null);
      // On a phone the sheet covers the lines that are to be tapped.
      if (on && isPhone) setSettingsOpen(false);
    },
    [isPhone]
  );

  const { isSynced } = trackMeta;
  const lessonHref = songLessonHrefFor({ videoId: player.ytVideoId, title: trackMeta.title, artist: trackMeta.artist });
  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;
  const handleSelectLine = useCallback(
    (index: number) => {
      if (isSynced && !tapSync) {
        seekToLine(index);
      } else if (!isPlayingRef.current && getTime() < 0.5) {
        setTapHint('Putar lagunya dulu, lalu ketuk baris yang sedang dinyanyikan.');
        return;
      } else {
        const fit = tapLine(index);
        if (fit?.locked) {
          // Against guessed times the taps say nothing about the speed of the video.
          const tempo = tempoText(fit.tempoScale);
          setTapHint(
            !isSynced
              ? 'Terkunci. Liriknya mengikuti ketukanmu.'
              : tempo
                ? `Terkunci. Videonya ${tempo}, liriknya ikut.`
                : 'Terkunci. Liriknya pas sampai akhir lagu.'
          );
          setTapSync(false);
        } else if (fit && fit.tempoScale !== 1) {
          setTapHint('Baris ini pas, tapi jarak dua ketukan itu belum cocok. Ketuk satu baris lagi nanti.');
        } else if (fit) {
          setTapHint(`Pas dari sini. Ketuk satu baris lagi nanti, minimal ${MIN_TAP_LINES} baris setelahnya, untuk mengunci temponya.`);
        }
      }
      resumeScroll(index);
    },
    [getTime, isSynced, resumeScroll, seekToLine, tapLine, tapSync]
  );

  const [editing, setEditing] = useState<{
    word: AlignedWord;
    line: string;
    rect: { top: number; left: number; width: number };
  } | null>(null);
  const handleEditWord = useCallback((word: AlignedWord, line: ProcessedLyricLine, el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    setEditing({ word, line: line.originalLine, rect: { top: r.bottom, left: r.left, width: r.width } });
  }, []);
  const closeEditing = useCallback(() => setEditing(null), []);
  useEffect(() => setEditing(null), [currentTrackKey]);

  // Two fingers change the text size.
  const pinchRef = useRef<{ distance: number; scale: number } | null>(null);
  const spread = (e: TouchEvent) =>
    Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY) || 1;
  const handleTouchStart = (e: TouchEvent) => {
    if (e.touches.length === 2) pinchRef.current = { distance: spread(e), scale: textScale };
  };
  const handleTouchMove = (e: TouchEvent) => {
    const pinch = pinchRef.current;
    if (e.touches.length !== 2 || !pinch) return;
    const next = clampTextScale((pinch.scale * spread(e)) / pinch.distance);
    if (next !== textScale) updatePrefs((prev) => ({ ...prev, textScale: next }));
  };

  const tapsSetTiming = tapSync || (!isSynced && tapProgress !== 'locked');
  const activeLine = activeLineIdx >= 0 ? displayLines[activeLineIdx] : undefined;
  const note = displayLines.length > 0 ? stageNote(trackMeta.source, isSynced, tapProgress === 'locked') : null;
  const settingsBody = (
    <KaraokeSettings
      prefs={prefs}
      updatePrefs={updatePrefs}
      soramimi={soramimi}
      tapSync={tapSync}
      onTapSync={changeTapSync}
      onClose={closeSettings}
      onPaste={() => {
        setSettingsOpen(false);
        onPaste();
      }}
    />
  );

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1, transition: VIEW_ENTER }}
      exit={{ opacity: 0, transition: VIEW_EXIT }}
      data-testid="karaoke-stage"
      className="relative flex h-dvh w-full flex-col overflow-hidden bg-[var(--bg)] pb-[var(--dock-h,76px)] text-[var(--ink)]"
    >
      <StageBackdrop background={prefs.background} isLight={isLight} />
      <SoundwaveRibbon isPlaying={isPlaying} theme={theme} />
      <InteractiveParticleField theme={theme} className="!absolute inset-0 z-[2]" />

      <header
        ref={headerRef}
        className="relative z-20 shrink-0 space-y-2 px-3 pt-[max(0.75rem,env(safe-area-inset-top,0px))] pb-2 sm:px-6"
      >
        <div className="ocean-glass mx-auto flex h-14 max-w-7xl items-center gap-1 rounded-full px-1.5 sm:gap-2">
          <button type="button" onClick={onHome} aria-label="Kembali ke Beranda Karaoke" className={ICON_BUTTON}>
            <ArrowLeft size={18} strokeWidth={2} />
            <span className="hidden sm:inline">Beranda</span>
          </button>
          <div className="min-w-0 flex-1 px-1">
            <h1 className="truncate font-display text-[15px] leading-tight font-bold sm:text-base">{trackMeta.title}</h1>
            {trackMeta.artist ? (
              <p className="truncate text-[13px] leading-tight text-[var(--ink-muted)]">{trackMeta.artist}</p>
            ) : null}
          </div>
          <button type="button" onClick={onSearch} aria-label="Cari lagu lain" className={ICON_BUTTON}>
            <Search size={18} strokeWidth={2} />
            <span className="hidden md:inline">Cari</span>
          </button>
          <button
            ref={settingsButtonRef}
            type="button"
            data-testid="karaoke-settings-btn"
            onClick={() => (settingsOpen ? closeSettings() : setSettingsOpen(true))}
            aria-expanded={settingsOpen}
            aria-label={offsetSec === 0 ? 'Pengaturan Karaoke' : `Pengaturan Karaoke, geseran ${formatOffset(offsetSec)}`}
            className={`${ICON_BUTTON} ${settingsOpen ? 'bg-[var(--accent-tint)]' : ''}`}
          >
            <SlidersHorizontal size={18} strokeWidth={2} />
            <span className="hidden md:inline">Pengaturan</span>
            {offsetSec !== 0 ? (
              <span className="text-xs font-bold tabular-nums text-[var(--accent)]">{formatOffset(offsetSec)}</span>
            ) : null}
          </button>
        </div>

        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-x-3 gap-y-1.5 [@media(max-height:480px)]:hidden">
          <div
            role="group"
            aria-label="Mode lirik"
            className="grid w-full grid-cols-3 gap-1 rounded-full border border-[var(--border)] bg-[var(--bg)]/85 p-1 sm:w-auto sm:min-w-[400px]"
          >
            <StageTab
              label="Cara Baca"
              testId="karaoke-mode-reading"
              active={!layers.soramimi || layers.reading}
              onClick={() => updatePrefs((p) => ({ ...p, layers: showReading(p.layers) }))}
            />
            <StageTab
              label="Plesetan"
              testId="karaoke-mode-soramimi"
              active={layers.soramimi}
              onClick={() => updatePrefs((p) => ({ ...p, layers: showSoramimi(p.layers) }))}
            />
            <button
              type="button"
              data-testid="karaoke-stage-paste-btn"
              aria-haspopup="dialog"
              onClick={onPaste}
              className="h-11 cursor-pointer whitespace-nowrap rounded-full px-2 text-sm font-semibold text-[var(--ink-muted)] hover:text-[var(--ink)]"
            >
              Tempel Lirik
            </button>
          </div>

          {layers.soramimi ? (
            <SoramimiControls soramimi={soramimi} />
          ) : null}
        </div>
      </header>

      <div className="relative z-10 mx-auto flex min-h-0 w-full max-w-[1328px] flex-1">
        {/* The video stands above the lyrics; next to them where the screen is wide, or too low for both. */}
        <div
          className={`flex min-h-0 min-w-0 flex-1 flex-col [@media(max-height:480px)]:flex-row ${settingsOpen ? 'xl:flex-row' : 'lg:flex-row'}`}
        >
        {hasVideo ? (
          // The player itself lives in the provider and lies down exactly here.
          <div
            ref={videoSlotRef}
            data-testid="video-slot"
            className={`mx-auto aspect-video min-h-[200px] w-[min(480px,calc(100%-24px))] shrink-0 self-start rounded-2xl bg-black [@media(max-height:480px)]:mx-3 [@media(max-height:480px)]:w-[356px] ${
              settingsOpen ? 'xl:mx-6 xl:w-[400px]' : 'lg:mx-6 lg:w-[420px] xl:w-[480px]'
            }`}
          />
        ) : null}
        <div
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={() => (pinchRef.current = null)}
          className="relative flex min-h-0 min-w-0 flex-1 flex-col"
        >
          {/* Always this high, so the lyrics never move and nothing has to lie on top of them. */}
          <div
            ref={stripRef}
            data-testid="stage-strip"
            className="flex h-9 shrink-0 items-center justify-center gap-4 px-4 text-[13px] font-medium whitespace-nowrap text-[var(--ink-muted)]"
          >
            {displayLines.length > 0 ? <ReadingProgress batch={batchProgress} /> : null}
            {note && !batchProgress ? (
              <p role="status" data-testid="stage-note" className="truncate">
                {note}
              </p>
            ) : null}
            <InterludeCountdown />
          </div>
          <div className="relative flex min-h-0 flex-1 flex-col">
          <StageNotices
            tapHint={tapHint ?? (tapSync ? 'Ketuk baris yang sedang dinyanyikan.' : null)}
            onStopTapping={tapSync ? () => changeTapSync(false) : undefined}
            translationFailed={showTranslation && translationStatus === 'fallback'}
            onFindVideo={onFindVideo}
          />

          <div className="relative min-h-0 flex-1 [container-type:size]">
            <div
              ref={scrollerRef}
              data-testid="karaoke-lyric-scroller"
              className="h-full overflow-x-hidden overflow-y-auto overscroll-contain px-3 [overflow-anchor:none] sm:px-8"
              style={{
                maskImage: 'linear-gradient(to bottom, transparent 0, black 28px, black calc(100% - 28px), transparent 100%)',
                WebkitMaskImage:
                  'linear-gradient(to bottom, transparent 0, black 28px, black calc(100% - 28px), transparent 100%)',
              }}
            >
              {displayLines.length > 0 ? (
                // Enough room above and below for the first and the last line to reach the reading position.
                <div className="mx-auto flex max-w-4xl flex-col gap-1.5 pt-[30cqh] pb-[52cqh]">
                  {displayLines.map((line, idx) => (
                    <LyricLine
                      key={`${line.id}-${idx}`}
                      line={line}
                      index={idx}
                      isActive={idx === activeLineIdx}
                      distance={
                        activeLineIdx < 0 ? 1 : (Math.min(3, Math.abs(idx - activeLineIdx)) as 0 | 1 | 2 | 3)
                      }
                      nextLineSec={displayLines[idx + 1]?.timeSec ?? null}
                      isSynced={isSynced}
                      isLight={isLight}
                      layers={layers}
                      textScale={textScale}
                      soramimi={soramimiRows?.[idx]}
                      translation={
                        showTranslation ? translations[idx] || (translationStatus === 'loading' ? '…' : '') : undefined
                      }
                      onSelect={handleSelectLine}
                      onEditWord={tapsSetTiming ? undefined : handleEditWord}
                    />
                  ))}
                </div>
              ) : (
                <div className="flex min-h-full flex-col items-center justify-center py-8">
                  {lyricsLoading || player.resolvingLink ? (
                    <LyricSkeleton label={player.ytStatus ?? 'Mencari lirik...'} />
                  ) : (
                    <LyricsFallbackCard
                      title={trackMeta.title}
                      artist={trackMeta.artist}
                      isLight={isLight}
                      readingStyle={app.readingStyle}
                      protectEntities={app.protectEntities}
                      convertEnglishInMixed={app.convertEnglishInMixed}
                      targetScript={app.targetScript}
                      onPaste={onPaste}
                    />
                  )}
                </div>
              )}
            </div>

            <AnimatePresence>
              {scrollPaused && activeLineIdx >= 0 ? (
                <motion.div
                  key="resume-auto-scroll"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0, transition: POPOVER_ENTER }}
                  exit={{ opacity: 0, y: 8, transition: POPOVER_EXIT }}
                  className="pointer-events-none absolute inset-x-0 bottom-3 z-20 flex justify-center"
                >
                  <button
                    type="button"
                    data-testid="resume-auto-scroll"
                    onClick={() => resumeScroll()}
                    className="ocean-pill-btn ocean-active-pill pointer-events-auto inline-flex h-12 cursor-pointer items-center gap-2 px-5 text-sm font-bold whitespace-nowrap"
                  >
                    <LocateFixed size={16} strokeWidth={2.25} />
                    Kembali ke baris aktif
                  </button>
                </motion.div>
              ) : null}
            </AnimatePresence>
          </div>

          </div>

          {displayLines.length > 0 ? (
            <div
              role="group"
              aria-label="Aksi baris"
              className={`mx-auto grid w-full shrink-0 gap-2 px-3 pt-1 pb-2 [@media(max-height:480px)]:hidden ${lessonHref ? 'max-w-lg grid-cols-4' : 'max-w-md grid-cols-3'}`}
            >
              <LineAction
                icon={<Repeat size={16} strokeWidth={2} />}
                label={lessonHref ? 'Ulangi' : 'Ulangi baris'}
                disabled={!activeLine || player.syncSource === 'spotify_companion'}
                onClick={() => handleRepeatLine(activeLineIdx)}
                testId="repeat-line"
              />
              <LineAction
                icon={<Volume2 size={16} strokeWidth={2} />}
                label="Dengar"
                disabled={!activeLine}
                onClick={() => activeLine && onSpeak(activeLine.originalLine)}
              />
              <LineAction
                icon={<Languages size={16} strokeWidth={2} />}
                label="Arti"
                pressed={showTranslation}
                onClick={app.toggleShowTranslation}
                testId="toggle-meaning"
              />
              {lessonHref ? (
                <a
                  href={lessonHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="song-lesson-link"
                  className="ocean-active-pill inline-flex h-11 items-center justify-center gap-1.5 rounded-full px-2 text-[13px] font-bold whitespace-nowrap"
                >
                  <GraduationCap size={16} strokeWidth={2} />
                  Belajar
                </a>
              ) : null}
            </div>
          ) : null}
        </div>
        </div>

        {/* From tablet width up the settings sit beside the lyrics instead of on top of them. */}
        {settingsOpen && !isPhone ? (
          <motion.aside
            ref={panelRef}
            tabIndex={-1}
            aria-label="Pengaturan Karaoke"
            data-testid="karaoke-settings-panel"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: POPOVER_ENTER }}
            className="mb-3 flex w-[320px] shrink-0 flex-col overflow-hidden rounded-3xl border border-[var(--border-strong)] bg-[var(--bg)] outline-none sm:mr-6 lg:w-[360px]"
          >
            <div className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-[var(--border)] pr-1.5 pl-5">
              <h2 className="font-display text-base font-bold">Pengaturan Karaoke</h2>
              <button type="button" onClick={closeSettings} aria-label="Tutup pengaturan" className={ICON_BUTTON}>
                <X size={20} strokeWidth={2.25} />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4">{settingsBody}</div>
          </motion.aside>
        ) : null}
      </div>

      <MobileSheet open={settingsOpen} onClose={closeSettings} label="Pengaturan Karaoke" isLight={isLight} peek>
        {settingsBody}
      </MobileSheet>

      <AnimatePresence>
        {editing ? (
          <WordOverridePopover
            key={`${editing.word.wordIndex}-${editing.word.sourceText}`}
            sourceText={editing.word.sourceText}
            currentReading={editing.word.readingText}
            isCustomOverride={Boolean(editing.word.isCustomOverride)}
            practiceHref={practiceHrefFor(editing.word, { context: editing.line, videoId: player.ytVideoId || null })}
            anchorRect={editing.rect}
            customDictCount={Object.keys(customDict).length}
            onSave={app.saveCustomWord}
            onResetWord={app.resetCustomWord}
            onClearAllDict={app.clearAllCustomDict}
            onExportDict={app.exportCustomDict}
            onSpeakWord={onSpeak}
            onClose={closeEditing}
          />
        ) : null}
      </AnimatePresence>
    </motion.div>
  );
}

function StageTab({
  label,
  active,
  onClick,
  testId,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
  testId: string;
}) {
  return (
    <button
      type="button"
      data-testid={testId}
      aria-pressed={active}
      onClick={onClick}
      className={`h-11 cursor-pointer whitespace-nowrap rounded-full px-2 text-sm font-semibold ${
        active ? 'ocean-active-pill' : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
      }`}
    >
      {label}
    </button>
  );
}

function LineAction({
  icon,
  label,
  onClick,
  disabled = false,
  pressed,
  testId,
}: {
  icon: ReactNode;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  pressed?: boolean;
  testId?: string;
}) {
  return (
    <button
      type="button"
      data-testid={testId}
      disabled={disabled}
      aria-pressed={pressed}
      onClick={onClick}
      className={`inline-flex h-11 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-full border px-2 text-[13px] font-semibold disabled:cursor-not-allowed disabled:opacity-45 ${
        pressed
          ? 'border-[var(--accent)] bg-[var(--accent-tint)] text-[var(--accent)]'
          : 'border-[var(--border-strong)] bg-[var(--bg)]/85 text-[var(--ink)]'
      }`}
    >
      {icon}
      {label}
    </button>
  );
}

function SoramimiControls({ soramimi }: { soramimi: ReturnType<typeof useSoramimi> }) {
  const { soramimiTargetLang, setSoramimiTargetLang } = usePreferences();
  return (
    <div className="flex items-center justify-center gap-2">
      <label className="relative inline-flex">
        <span className="sr-only">Bahasa plesetan</span>
        <select
          data-testid="karaoke-soramimi-target-select"
          value={soramimiTargetLang}
          onChange={(e) => {
            if (isValidSoramimiLang(e.target.value)) setSoramimiTargetLang(e.target.value);
          }}
          className="h-11 cursor-pointer rounded-full border border-[var(--border-strong)] bg-[var(--bg)]/85 px-3 text-base font-semibold text-[var(--accent)] md:text-sm"
        >
          {SORAMIMI_TARGET_CHOICES.map((opt) => (
            <option key={opt.id} value={opt.id}>
              {opt.label}
            </option>
          ))}
        </select>
      </label>
      {soramimi.status === 'loading' ? (
        <span role="status" className="text-[13px] font-medium text-[var(--ink-muted)]">
          Menyiapkan plesetan {getSoramimiTargetOption(soramimiTargetLang).shortLabel}…
        </span>
      ) : soramimi.status === 'error' ? (
        <span role="alert" data-testid="karaoke-soramimi-error" className="text-[13px] font-medium text-amber-800 dark:text-amber-300">
          Plesetan gagal dimuat
        </span>
      ) : soramimi.maxVariants > 1 ? (
        <button
          type="button"
          data-testid="karaoke-soramimi-cycle-btn"
          onClick={soramimi.cycleVariant}
          className="inline-flex h-11 cursor-pointer items-center gap-2 whitespace-nowrap rounded-full border border-[var(--border-strong)] bg-[var(--bg)]/85 px-4 text-sm font-semibold text-[var(--accent)]"
        >
          <RefreshCw size={15} strokeWidth={2} />
          Variasi ({(soramimi.variantIndex % soramimi.maxVariants) + 1}/{soramimi.maxVariants})
        </button>
      ) : null}
    </div>
  );
}

/** Problems and short confirmations. They float over the lyrics instead of pushing them. */
function StageNotices({
  tapHint,
  onStopTapping,
  translationFailed,
  onFindVideo,
}: {
  tapHint: string | null;
  onStopTapping?: () => void;
  translationFailed: boolean;
  onFindVideo: () => void;
}) {
  const {
    ytError,
    ytSourceFailed,
    ytFallbackNotice,
    lyricsSelectError,
    lyricsRetry,
    ytStatus,
    displayLines,
    handleRetryLyrics,
    handleTryOtherYtSource,
  } = useKaraokePlayer();

  const problem = ytError || lyricsSelectError || lyricsRetry?.message;
  // While there are no lyrics the stage itself says what is going on.
  const info = ytFallbackNotice || tapHint || (displayLines.length > 0 ? ytStatus : null) ||
    (translationFailed ? 'Artinya belum bisa dimuat sekarang.' : null);
  if (!problem && !info) return null;

  const button =
    'h-11 cursor-pointer whitespace-nowrap rounded-full border border-[var(--border-strong)] px-4 text-sm font-semibold text-[var(--ink)]';
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 z-30 flex justify-center px-3">
      <div
        role={problem ? 'alert' : 'status'}
        data-testid="stage-notice"
        className="pointer-events-auto flex max-w-md flex-wrap items-center justify-center gap-2 rounded-3xl border border-[var(--border-strong)] bg-[var(--bg)] px-4 py-2 text-center text-[13px] font-medium text-[var(--ink)] shadow-lg"
      >
        <span>{problem || info}</span>
        {lyricsRetry && !ytError ? (
          <button type="button" onClick={handleRetryLyrics} className={button}>
            Coba lagi
          </button>
        ) : null}
        {onStopTapping && !problem ? (
          <button type="button" onClick={onStopTapping} className={button}>
            Selesai
          </button>
        ) : null}
        {ytSourceFailed ? (
          <>
            <button type="button" onClick={() => void handleTryOtherYtSource()} className={button}>
              Coba video lain
            </button>
            <button type="button" onClick={onFindVideo} className={button}>
              Cari sendiri
            </button>
          </>
        ) : null}
      </div>
    </div>
  );
}

/** How far the readings are, download included. Lives in the strip, so it costs the lyrics no room. */
function ReadingProgress({ batch }: { batch: { done: number; total: number } | null }) {
  const { phase, loadedBytes, totalBytes } = useEngineState();
  const downloading = phase === 'downloading';
  const seen = useRef({ download: false, share: 0 });
  if (!batch) {
    seen.current = { download: false, share: 0 };
    return null;
  }
  if (downloading) seen.current.download = true;
  const lines = batch.done / Math.max(1, batch.total);
  const loaded = !downloading ? 1 : totalBytes > 0 ? loadedBytes / totalBytes : 0;
  // With a download, that is the first half. The bar never moves back when another file joins in.
  const share = Math.max(seen.current.share, seen.current.download ? (loaded + lines) / 2 : lines);
  seen.current.share = share;
  return (
    <div role="status" data-testid="reading-progress" className="flex items-center gap-3">
      <span>Menyiapkan cara baca</span>
      <span aria-hidden="true" className="h-1.5 w-20 overflow-hidden rounded-full bg-[var(--surface-high)]">
        <span
          className="block h-full w-full origin-left rounded-full bg-[var(--accent)] transition-transform duration-300 ease-[cubic-bezier(0,0,0.2,1)] motion-reduce:transition-none"
          style={{ transform: `scaleX(${Math.min(1, share).toFixed(3)})` }}
        />
      </span>
    </div>
  );
}

function LyricSkeleton({ label }: { label: string }) {
  return (
    <div role="status" className="flex w-full max-w-md flex-col items-center gap-4">
      {[72, 88, 64, 80].map((width) => (
        <span
          key={width}
          style={{ width: `${width}%` }}
          className="h-6 rounded-full bg-[var(--surface-high)] motion-safe:animate-pulse"
        />
      ))}
      <span className="text-center text-sm text-[var(--ink-muted)]">{label}</span>
    </div>
  );
}

function StageBackdrop({ background, isLight }: { background: StagePrefs['background']; isLight: boolean }) {
  const { trackMeta, ytVideoId } = useKaraokePlayer();
  if (background === 'plain') return null;
  const art = trackMeta.artworkUrl || (ytVideoId ? `https://i.ytimg.com/vi/${ytVideoId}/hqdefault.jpg` : null);
  const strong = background === 'video_blur';
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0 overflow-hidden">
      <div
        className={`absolute inset-0 ${
          isLight
            ? 'bg-[radial-gradient(circle_at_28%_22%,rgba(20,184,166,0.22),transparent_55%),radial-gradient(circle_at_75%_68%,rgba(245,158,11,0.14),transparent_52%),radial-gradient(circle_at_50%_50%,rgba(56,189,248,0.12),transparent_65%)]'
            : 'bg-[radial-gradient(circle_at_28%_22%,rgba(20,184,166,0.26),transparent_55%),radial-gradient(circle_at_74%_68%,rgba(56,189,248,0.18),transparent_52%),radial-gradient(circle_at_50%_50%,rgba(99,102,241,0.14),transparent_68%)]'
        }`}
      />
      {art ? (
        <ArtworkImage
          src={art}
          ytVideoId={ytVideoId}
          alt=""
          className={`h-full w-full object-cover ${
            isLight
              ? strong
                ? 'scale-125 blur-[72px] saturate-[1.4] brightness-[0.95] opacity-25'
                : 'scale-110 blur-[56px] saturate-[1.3] brightness-[0.95] opacity-20'
              : strong
                ? 'scale-125 blur-[72px] saturate-[1.8] brightness-[0.45] opacity-80'
                : 'scale-110 blur-[56px] saturate-150 brightness-[0.42] opacity-65'
          }`}
        />
      ) : null}
      <div
        className={`absolute inset-0 ${
          isLight
            ? 'bg-[radial-gradient(circle_at_center,rgba(255,253,249,0.50)_0%,rgba(255,253,249,0.88)_100%)]'
            : 'bg-[radial-gradient(circle_at_center,rgba(9,10,15,0.24)_0%,rgba(9,10,15,0.80)_100%)]'
        }`}
      />
    </div>
  );
}
