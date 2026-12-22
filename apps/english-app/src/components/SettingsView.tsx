'use client';

import { useId, useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import { MASCOT_RIGS } from '@dugongin/mascot';
import { CompanionMascot } from '@/components/CompanionMascot';
import { CourseFlag } from '@/components/CourseFlag';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { UiLocaleSwitcher } from '@/components/UiLocaleSwitcher';
import { MascotPickerModal } from '@/components/MascotPickerModal';
import { VoicePreview } from '@/components/VoicePreview';
import { MiniFooter } from '@/components/layout/RightRail';
import { useLearning } from '@/components/providers/LearningProvider';
import { DAILY_LESSONS, todayIsoDate } from '@/lib/progress';
import { soundEngine, type SoundLevel } from '@/lib/sound-engine';
import { openPromise, openStreak } from '@/lib/streak-screen';
import type { DailyLessons, LearningAccent } from '@/lib/types';
import { t, type MessageKey } from '@/lib/i18n';

const ACCENTS: { value: LearningAccent; label: MessageKey }[] = [
  { value: 'en-us', label: 'settings.accentUs' },
  { value: 'en-gb', label: 'settings.accentUk' },
];
const TARGET_LABELS: Record<DailyLessons, MessageKey> = { 1: 'settings.target1', 2: 'settings.target2', 3: 'settings.target3', 4: 'settings.target4' };
const LEVELS: { value: SoundLevel; label: MessageKey }[] = [
  { value: 'off', label: 'settings.off' },
  { value: 'soft', label: 'settings.soft' },
  { value: 'normal', label: 'settings.normal' },
];
const SPEEDS: { value: 'normal' | 'slow'; label: MessageKey }[] = [
  { value: 'normal', label: 'settings.normal' },
  { value: 'slow', label: 'common.slow' },
];

/** Choices whose labels are texts of the app. */
const named = <T extends string>(options: readonly { value: T; label: MessageKey }[]) => options.map(({ value, label }) => ({ value, label: t(label) }));

function Group({ title, id, children }: { title: string; id?: string; children: ReactNode }) {
  return (
    <section aria-label={title} id={id} className="mt-8 scroll-mt-20">
      <h2 className="border-b-2 border-[var(--line)] pb-3 text-[22px] font-bold sm:text-[24px]">{title}</h2>
      {children}
    </section>
  );
}

function Row({ title, note, inline = false, children }: { title: string; note?: string; inline?: boolean; children: ReactNode }) {
  return (
    <div
      className={`flex gap-3 pt-6 sm:flex-row sm:items-center sm:justify-between sm:gap-6 ${
        inline ? 'items-center justify-between' : 'flex-col'
      }`}
    >
      <div className="min-w-0">
        <h3 className="text-[18px] leading-snug font-bold">{title}</h3>
        {note ? <p className="mt-0.5 text-[14px] leading-snug text-[var(--ink-muted)]">{note}</p> : null}
      </div>
      <div className={inline ? 'shrink-0' : 'w-full shrink-0 sm:w-[300px]'}>{children}</div>
    </div>
  );
}

function Toggle({ label, on, onChange }: { label: string; on: boolean; onChange: (next: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className="toggle hit-44"
    >
      <span />
    </button>
  );
}

function Choices<T extends string | number>({
  label,
  value,
  options,
  onChange,
  stacked = false,
  grid = false,
}: {
  label: string;
  value: T;
  options: { value: T; label: ReactNode }[];
  onChange: (next: T) => void;
  stacked?: boolean;
  grid?: boolean;
}) {
  const name = useId();
  return (
    <div role="radiogroup" aria-label={label} className={grid ? 'grid grid-cols-2 gap-2' : stacked ? 'flex flex-col gap-2' : 'flex gap-2'}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={`${name}-${option.value}`}
            type="button"
            role="radio"
            aria-checked={selected}
            data-state={selected ? 'selected' : 'default'}
            onClick={() => onChange(option.value)}
            className="tactile-option flex min-h-12 flex-1 items-center justify-center gap-2.5 rounded-xl px-3 text-[14px] font-bold whitespace-nowrap"
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

export function SettingsView() {
  const {
    course,
    accent,
    setAccent,
    prefs,
    setPref,
    theme,
    toggleTheme,
    mascotId,
    setMascotId,
    progress,
    setDailyLessons,
    exportBackup,
    importBackup,
  } = useLearning();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const [backupNote, setBackupNote] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const promise = progress.commitment.current;
  const promiseNote =
    promise?.status === 'active' ? t('settings.promiseActive', { kept: promise.kept, days: promise.days }) : t(promise?.status === 'won' ? 'settings.promiseWon' : 'settings.promiseNone');

  const handleDownload = () => {
    const url = URL.createObjectURL(new Blob([exportBackup()], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `dugongin-progres-${todayIsoDate()}.json`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setBackupNote(t('settings.downloaded'));
  };

  const handleFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setBackupNote('');
    setPending(await file.text());
  };

  const handleRestore = () => {
    if (pending === null) return;
    setBackupNote(t(importBackup(pending) ? 'settings.restored' : 'settings.badFile'));
    setPending(null);
  };

  return (
    <div className="w-full pb-6">
      <h1 className="text-[28px] font-bold sm:text-[32px]">{t('nav.settings')}</h1>

      <Group title={t('settings.study')}>
        <Row title={t('ui.title')} note={t('settings.uiNote')}>
          <UiLocaleSwitcher wide className="w-full" />
        </Row>
        <Row title={t('settings.course')} note={t('settings.courseNote')}>
          <LanguageSwitcher wide className="w-full" />
        </Row>

        {course.id === 'en' ? (
          <Row title={t('settings.accent')} note={t('settings.accentNote')}>
            <Choices
              label={t('settings.accentAria')}
              value={accent}
              onChange={setAccent}
              stacked
              options={ACCENTS.map(({ value, label }) => ({
                value,
                label: (
                  <>
                    <CourseFlag courseId="en" accent={value} className="h-5 w-7.5" />
                    <span className="flex-1 text-left">{t(label)}</span>
                  </>
                ),
              }))}
            />
          </Row>
        ) : null}

        <Row title={t('settings.target')} note={t('settings.targetNote')}>
          <Choices
            label={t('settings.target')}
            value={progress.dailyLessons}
            onChange={setDailyLessons}
            grid
            options={DAILY_LESSONS.map((lessons) => ({
              value: lessons,
              label: (
                <span className="flex flex-col items-center py-1.5 leading-tight">
                  <span className="text-[15px]">{t(TARGET_LABELS[lessons])}</span>
                  <span className="mt-0.5 text-[12px] font-semibold text-[var(--ink-muted)] tabular-nums">
                    {t(lessons === 1 ? 'settings.targetOne' : 'settings.targetLine', { minutes: lessons * 5, lessons: lessons === 4 ? '4+' : lessons })}
                  </span>
                </span>
              ),
            }))}
          />
        </Row>

        <Row title={t('settings.promise')} note={promiseNote}>
          <button type="button" onClick={() => (promise ? openStreak() : openPromise())} className="tactile-secondary min-h-12 w-full rounded-2xl px-4 text-[14px] font-bold">
            {t(promise ? 'settings.promiseSee' : 'settings.promiseMake')}
          </button>
        </Row>

        <Row title={t('settings.listening')} note={t('settings.listeningNote')} inline>
          <Toggle label={t('settings.listening')} on={prefs.listening} onChange={(on) => setPref('listening', on)} />
        </Row>
        <Row title={t('settings.speaking')} note={t('settings.speakingNote')} inline>
          <Toggle label={t('settings.speaking')} on={prefs.speaking} onChange={(on) => setPref('speaking', on)} />
        </Row>
        <Row title={t('settings.showReading')} note={t('settings.showReadingNote')} inline>
          <Toggle label={t('settings.showReading')} on={prefs.showReading} onChange={(on) => setPref('showReading', on)} />
        </Row>
        <Row title={t('settings.showMeaning')} note={t('settings.showMeaningNote')} inline>
          <Toggle label={t('settings.showMeaning')} on={prefs.showMeaning} onChange={(on) => setPref('showMeaning', on)} />
        </Row>

        <Row title={t('settings.effects')} note={t('settings.effectsNote')}>
          <Choices
            label={t('settings.effects')}
            value={prefs.soundLevel}
            onChange={(level) => {
              setPref('soundLevel', level);
              soundEngine.setLevel(level);
              soundEngine.play('correct');
            }}
            options={named(LEVELS)}
          />
        </Row>
        <Row title={t('settings.song')} note={t('settings.songNote')} inline>
          <Toggle label={t('settings.song')} on={prefs.victorySong} onChange={(on) => setPref('victorySong', on)} />
        </Row>
        <Row title={t('settings.speed')}>
          <Choices label={t('settings.speed')} value={prefs.slowVoice ? 'slow' : 'normal'} onChange={(speed) => setPref('slowVoice', speed === 'slow')} options={named(SPEEDS)} />
        </Row>
      </Group>

      <Group title={t('settings.look')}>
        <Row title={t('settings.dark')} inline>
          <Toggle label={t('settings.dark')} on={theme === 'dark'} onChange={toggleTheme} />
        </Row>

        <Row title={t('settings.buddy')} note={t('settings.buddyNote', { name: MASCOT_RIGS[mascotId].displayName })}>
          <div className="flex items-center gap-3">
            <CompanionMascot character={mascotId} size={96} activity voice />
            <div className="flex min-w-0 flex-1 flex-col gap-2.5">
              <VoicePreview character={mascotId} />
              <button
                type="button"
                onClick={() => setPickerOpen(true)}
                className="tactile-secondary min-h-12 rounded-2xl px-4 text-[14px] font-bold"
              >
                {t('settings.changeBuddy')}
              </button>
            </div>
          </div>
        </Row>

      </Group>

      <Group title={t('settings.progress')} id="progres">
        <Row title={t('settings.backup')} note={t('settings.backupNote')}>
          <div className="space-y-2.5">
            {pending === null ? (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleDownload}
                  className="tactile-secondary min-h-12 flex-1 rounded-2xl px-3 text-[14px] font-bold"
                >
                  {t('settings.download')}
                </button>
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="tactile-secondary min-h-12 flex-1 rounded-2xl px-3 text-[14px] font-bold"
                >
                  {t('settings.restore')}
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                <p className="text-[13px] font-semibold">{t('settings.replaceWarning')}</p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setPending(null)}
                    className="tactile-secondary min-h-12 flex-1 rounded-2xl px-3 text-[14px] font-bold"
                  >
                    {t('common.cancel')}
                  </button>
                  <button
                    type="button"
                    onClick={handleRestore}
                    className="tactile-danger min-h-12 flex-1 rounded-2xl px-3 text-[14px] font-bold"
                  >
                    {t('settings.replace')}
                  </button>
                </div>
              </div>
            )}
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              onChange={handleFile}
              aria-label={t('settings.pickFile')}
              tabIndex={-1}
              className="sr-only"
            />
            <p role="status" className="text-[13px] font-semibold text-[var(--accent)] empty:hidden">
              {backupNote}
            </p>
          </div>
        </Row>
      </Group>

      <MiniFooter className="mt-10 lg:hidden" />

      <MascotPickerModal
        open={pickerOpen}
        value={mascotId}
        onSelect={setMascotId}
        onClose={() => setPickerOpen(false)}
      />
    </div>
  );
}
