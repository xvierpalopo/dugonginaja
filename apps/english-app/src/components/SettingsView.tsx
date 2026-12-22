'use client';

import { useEffect, useId, useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import { MASCOT_RIGS } from '@dugongin/mascot';
import { CompanionMascot } from '@/components/CompanionMascot';
import { CourseFlag } from '@/components/CourseFlag';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { MascotPickerModal } from '@/components/MascotPickerModal';
import { VoicePreview } from '@/components/VoicePreview';
import { MiniFooter } from '@/components/layout/RightRail';
import { useLearning } from '@/components/providers/LearningProvider';
import { DAILY_LESSONS, todayIsoDate } from '@/lib/progress';
import { soundEngine, type SoundLevel } from '@/lib/sound-engine';
import { getSpeechRecognitionCtor } from '@/lib/speech';
import { openPromise, openStreak } from '@/lib/streak-screen';
import type { DailyLessons, LearningAccent } from '@/lib/types';

const ACCENTS: { value: LearningAccent; label: string }[] = [
  { value: 'en-us', label: 'Inggris Amerika (US)' },
  { value: 'en-gb', label: 'Inggris Inggris (UK)' },
];
const TARGET_LABELS: Record<DailyLessons, string> = { 1: 'Santai', 2: 'Reguler', 3: 'Serius', 4: 'Intens' };
const LEVELS: { value: SoundLevel; label: string }[] = [
  { value: 'off', label: 'Mati' },
  { value: 'soft', label: 'Pelan' },
  { value: 'normal', label: 'Normal' },
];
const SPEEDS: { value: 'normal' | 'slow'; label: string }[] = [
  { value: 'normal', label: 'Normal' },
  { value: 'slow', label: 'Pelan' },
];

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} id={title === 'Progres' ? 'progres' : undefined} className="mt-8 scroll-mt-20">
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

function Toggle({ label, on, disabled = false, onChange }: { label: string; on: boolean; disabled?: boolean; onChange: (next: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className="toggle hit-44 disabled:opacity-50"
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
  // Known only in the browser; assumed until then, so nothing jumps.
  const [canListen, setCanListen] = useState(true);
  useEffect(() => setCanListen(getSpeechRecognitionCtor() !== null), []);
  const promise = progress.commitment.current;
  const promiseNote =
    promise?.status === 'active' ? `Hari ${promise.kept} dari ${promise.days}.` : promise?.status === 'won' ? 'Hadiahmu siap diambil.' : 'Belajar tiap hari, dapat hadiah.';

  const handleDownload = () => {
    const url = URL.createObjectURL(new Blob([exportBackup()], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `dugongin-progres-${todayIsoDate()}.json`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setBackupNote('Cadangan sudah diunduh.');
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
    setBackupNote(importBackup(pending) ? 'Progresmu sudah kembali.' : 'File ini bukan cadangan DugonginBahasa.');
    setPending(null);
  };

  return (
    <div className="w-full pb-6">
      <h1 className="text-[28px] font-bold sm:text-[32px]">Pengaturan</h1>

      <Group title="Belajar & Suara">
        <Row title="Bahasa belajar" note="Progres tiap bahasa disimpan terpisah.">
          <LanguageSwitcher wide className="w-full" />
        </Row>

        {course.id === 'en' ? (
          <Row title="Aksen" note="Mengubah suara dan cara baca.">
            <Choices
              label="Aksen bahasa Inggris"
              value={accent}
              onChange={setAccent}
              stacked
              options={ACCENTS.map(({ value, label }) => ({
                value,
                label: (
                  <>
                    <CourseFlag courseId="en" accent={value} className="h-5 w-7.5" />
                    <span className="flex-1 text-left">{label}</span>
                  </>
                ),
              }))}
            />
          </Row>
        ) : null}

        <Row title="Target harian" note="Menentukan misi harianmu.">
          <Choices
            label="Target harian"
            value={progress.dailyLessons}
            onChange={setDailyLessons}
            grid
            options={DAILY_LESSONS.map((lessons) => ({
              value: lessons,
              label: (
                <span className="flex flex-col items-center py-1.5 leading-tight">
                  <span className="text-[15px]">{TARGET_LABELS[lessons]}</span>
                  <span className="mt-0.5 text-[12px] font-semibold text-[var(--ink-muted)] tabular-nums">
                    {lessons * 5} mnt / {lessons === 4 ? '4+' : lessons} pelajaran
                  </span>
                </span>
              ),
            }))}
          />
        </Row>

        <Row title="Komitmen streak" note={promiseNote}>
          <button type="button" onClick={() => (promise ? openStreak() : openPromise())} className="tactile-secondary min-h-12 w-full rounded-2xl px-4 text-[14px] font-bold">
            {promise ? 'Lihat komitmen' : 'Buat komitmen'}
          </button>
        </Row>

        <Row title="Latihan mendengarkan" note="Kalimat baru dibacakan otomatis." inline>
          <Toggle label="Latihan mendengarkan" on={prefs.listening} onChange={(on) => setPref('listening', on)} />
        </Row>
        <Row title="Latihan berbicara" note={canListen ? 'Satu kalimat di akhir pelajaran, lewat mikrofon.' : 'Browser ini belum bisa mendengar ucapanmu.'} inline>
          <Toggle label="Latihan berbicara" on={prefs.speaking && canListen} disabled={!canListen} onChange={(on) => setPref('speaking', on)} />
        </Row>
        <Row title="Tampilkan cara baca" note="Matikan kalau mau tantangan." inline>
          <Toggle label="Tampilkan cara baca" on={prefs.showReading} onChange={(on) => setPref('showReading', on)} />
        </Row>
        <Row title="Tampilkan arti" note="Arti per kata tetap muncul kalau diketuk." inline>
          <Toggle label="Tampilkan arti" on={prefs.showMeaning} onChange={(on) => setPref('showMeaning', on)} />
        </Row>

        <Row title="Efek suara" note="Bunyi tombol, jawaban, dan hadiah.">
          <Choices
            label="Efek suara"
            value={prefs.soundLevel}
            onChange={(level) => {
              setPref('soundLevel', level);
              soundEngine.setLevel(level);
              soundEngine.play('correct');
            }}
            options={LEVELS}
          />
        </Row>
        <Row title="Lagu kemenangan" note="Lagu teman belajarmu, diputar dari YouTube." inline>
          <Toggle label="Lagu kemenangan" on={prefs.victorySong} onChange={(on) => setPref('victorySong', on)} />
        </Row>
        <Row title="Kecepatan suara">
          <Choices label="Kecepatan suara" value={prefs.slowVoice ? 'slow' : 'normal'} onChange={(speed) => setPref('slowVoice', speed === 'slow')} options={SPEEDS} />
        </Row>
      </Group>

      <Group title="Tampilan">
        <Row title="Tema gelap" inline>
          <Toggle label="Tema gelap" on={theme === 'dark'} onChange={toggleTheme} />
        </Row>

        <Row title="Teman belajar" note={`Sekarang ditemani ${MASCOT_RIGS[mascotId].displayName}.`}>
          <div className="flex items-center gap-3">
            <CompanionMascot character={mascotId} size={96} activity voice />
            <div className="flex min-w-0 flex-1 flex-col gap-2.5">
              <VoicePreview character={mascotId} />
              <button
                type="button"
                onClick={() => setPickerOpen(true)}
                className="tactile-secondary min-h-12 rounded-2xl px-4 text-[14px] font-bold"
              >
                Ganti teman
              </button>
            </div>
          </div>
        </Row>

      </Group>

      <Group title="Progres">
        <Row title="Cadangan" note="Tersimpan di perangkat ini. Unduh cadangan sebelum ganti ponsel.">
          <div className="space-y-2.5">
            {pending === null ? (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleDownload}
                  className="tactile-secondary min-h-12 flex-1 rounded-2xl px-3 text-[14px] font-bold"
                >
                  Unduh
                </button>
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="tactile-secondary min-h-12 flex-1 rounded-2xl px-3 text-[14px] font-bold"
                >
                  Pulihkan
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                <p className="text-[13px] font-semibold">Progres di perangkat ini akan diganti.</p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setPending(null)}
                    className="tactile-secondary min-h-12 flex-1 rounded-2xl px-3 text-[14px] font-bold"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    onClick={handleRestore}
                    className="tactile-danger min-h-12 flex-1 rounded-2xl px-3 text-[14px] font-bold"
                  >
                    Ganti progres
                  </button>
                </div>
              </div>
            )}
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              onChange={handleFile}
              aria-label="Pilih file cadangan"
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
