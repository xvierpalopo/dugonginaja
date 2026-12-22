'use client';

import { useId, useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import { MASCOT_RIGS } from '@dugongin/mascot';
import { CompanionMascot } from '@/components/CompanionMascot';
import { CourseFlag } from '@/components/CourseFlag';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { MascotPickerModal } from '@/components/MascotPickerModal';
import { VoicePreview } from '@/components/VoicePreview';
import { MiniFooter } from '@/components/layout/RightRail';
import { useLearning } from '@/components/providers/LearningProvider';
import { DAILY_TARGETS, todayIsoDate } from '@/lib/progress';
import { soundEngine } from '@/lib/sound-engine';
import type { LearningAccent } from '@/lib/types';

const ACCENTS: { value: LearningAccent; label: string }[] = [
  { value: 'en-us', label: 'Inggris Amerika (US)' },
  { value: 'en-gb', label: 'Inggris Inggris (UK)' },
];
const TARGET_LABELS: Record<number, string> = { 20: 'Santai', 40: 'Biasa', 60: 'Serius' };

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
}: {
  label: string;
  value: T;
  options: { value: T; label: ReactNode }[];
  onChange: (next: T) => void;
  stacked?: boolean;
}) {
  const name = useId();
  return (
    <div role="radiogroup" aria-label={label} className={stacked ? 'flex flex-col gap-2' : 'flex gap-2'}>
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
    sound,
    setSound,
    theme,
    toggleTheme,
    mascotId,
    setMascotId,
    progress,
    setDailyTarget,
    exportBackup,
    importBackup,
  } = useLearning();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pending, setPending] = useState<string | null>(null);
  const [backupNote, setBackupNote] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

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

      <Group title="Belajar">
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

        <Row title="Target harian" note="Dipakai untuk misi harian.">
          <Choices
            label="Target harian"
            value={progress.dailyTargetXp}
            onChange={setDailyTarget}
            options={DAILY_TARGETS.map((xp) => ({
              value: xp as number,
              label: (
                <span className="flex flex-col items-center py-1 leading-tight">
                  {TARGET_LABELS[xp]}
                  <span className="text-[11px] font-semibold text-[var(--ink-muted)] tabular-nums">{xp} XP</span>
                </span>
              ),
            }))}
          />
        </Row>

      </Group>

      <Group title="Tampilan dan suara">
        <Row title="Suara" note="Kalimat dibacakan otomatis, jawaban diberi bunyi." inline>
          <Toggle
            label="Suara"
            on={sound}
            onChange={(next) => {
              setSound(next);
              if (!next) return;
              soundEngine.setLevel('normal');
              soundEngine.play('correct');
            }}
          />
        </Row>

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
