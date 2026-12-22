'use client';

import { useId, useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import { MASCOT_RIGS } from '@dugongin/mascot';
import { CompanionMascot } from '@/components/CompanionMascot';
import { CourseFlag } from '@/components/CourseFlag';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { MascotPickerModal } from '@/components/MascotPickerModal';
import { useLearning } from '@/components/providers/LearningProvider';
import { DAILY_TARGETS, todayIsoDate } from '@/lib/progress';
import { playEffect } from '@/lib/sfx';
import type { LearningAccent } from '@/lib/types';

const ACCENTS: { value: LearningAccent; label: string }[] = [
  { value: 'en-us', label: 'Inggris Amerika (US)' },
  { value: 'en-gb', label: 'Inggris Inggris (UK)' },
];
const TARGET_LABELS: Record<number, string> = { 20: 'Santai', 40: 'Biasa', 60: 'Serius' };

function Row({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section
      aria-label={title}
      className="flex flex-col gap-3 px-5 py-4.5 sm:flex-row sm:items-center sm:justify-between sm:gap-6 sm:px-6"
    >
      <div className="min-w-0 space-y-0.5">
        <h2 className="text-[16px] font-bold">{title}</h2>
        {note ? <p className="text-[13px] leading-snug text-[var(--ink-muted)]">{note}</p> : null}
      </div>
      <div className="w-full shrink-0 sm:w-[300px]">{children}</div>
    </section>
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
            className="tactile-option flex min-h-12 flex-1 items-center justify-center gap-2.5 rounded-2xl px-3 text-[14px] font-bold whitespace-nowrap"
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
    <div className="flex w-full flex-col gap-5 pb-6">
      <h1 className="text-[24px] font-bold sm:text-[28px]">Pengaturan</h1>

      <div className="editor-card divide-y divide-[var(--border)] rounded-3xl">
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

        <Row title="Efek suara" note="Bunyi saat jawaban benar atau salah.">
          <Choices
            label="Efek suara"
            value={sound ? 'on' : 'off'}
            onChange={(next) => {
              setSound(next === 'on');
              if (next === 'on') playEffect('correct');
            }}
            options={[
              { value: 'on', label: 'Nyala' },
              { value: 'off', label: 'Mati' },
            ]}
          />
        </Row>

        <Row title="Tema">
          <Choices
            label="Tema"
            value={theme}
            onChange={(next) => {
              if (next !== theme) toggleTheme();
            }}
            options={[
              { value: 'light', label: 'Terang' },
              { value: 'dark', label: 'Gelap' },
            ]}
          />
        </Row>

        <Row title="Teman belajar" note={`Sekarang ditemani ${MASCOT_RIGS[mascotId].displayName}.`}>
          <div className="flex items-center gap-3">
            <CompanionMascot character={mascotId} size={88} />
            <button
              type="button"
              onClick={() => setPickerOpen(true)}
              className="tactile-secondary min-h-12 flex-1 rounded-2xl px-4 text-[14px] font-bold"
            >
              Ganti teman
            </button>
          </div>
        </Row>

        <Row title="Progres" note="Tersimpan di perangkat ini. Unduh cadangan sebelum ganti ponsel.">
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
      </div>

      <MascotPickerModal
        open={pickerOpen}
        value={mascotId}
        onSelect={setMascotId}
        onClose={() => setPickerOpen(false)}
      />
    </div>
  );
}
