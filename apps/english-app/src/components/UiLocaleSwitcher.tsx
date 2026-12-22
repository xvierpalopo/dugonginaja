'use client';

import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown, Globe, X } from 'lucide-react';
import { useLearning } from '@/components/providers/LearningProvider';
import { useOverlay } from '@/hooks/useOverlay';
import { UI_LOCALES, t, uiLocale, type UiLocale } from '@/lib/i18n';
import { POPOVER_ENTER, POPOVER_EXIT } from '@/lib/motion';

/** The four languages of the app, each in its own words. */
export function UiLocaleOptions({ value, onPick }: { value: UiLocale; onPick: (locale: UiLocale) => void }) {
  return (
    <div role="radiogroup" aria-label={t('ui.title')} className="flex flex-col gap-2.5">
      {UI_LOCALES.map(({ id, name }) => (
        <button
          key={id}
          type="button"
          role="radio"
          lang={id}
          aria-checked={id === value}
          data-ui-locale={id}
          data-state={id === value ? 'selected' : 'default'}
          onClick={() => onPick(id)}
          className="tactile-option flex min-h-14 items-center rounded-2xl px-4 text-left text-[17px] font-bold"
        >
          {name}
        </button>
      ))}
    </div>
  );
}

function UiLocaleDialog({ onClose }: { onClose: () => void }) {
  const { setUiLocale } = useLearning();
  const panelRef = useRef<HTMLDivElement>(null);
  useOverlay(true, onClose, panelRef);
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6">
      <motion.div
        aria-hidden="true"
        onClick={onClose}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.16 }}
        className="absolute inset-0 bg-black/55"
      />
      <motion.div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="ui-locale-title"
        tabIndex={-1}
        data-testid="ui-locale-dialog"
        initial={{ opacity: 0, y: 36 }}
        animate={{ opacity: 1, y: 0, transition: POPOVER_ENTER }}
        exit={{ opacity: 0, y: 28, transition: POPOVER_EXIT }}
        className="relative w-full max-w-md rounded-t-3xl border-2 border-[var(--line)] bg-[var(--bg)] outline-none sm:rounded-3xl"
      >
        <div className="flex items-center justify-between gap-3 border-b-2 border-[var(--line)] px-5 py-3.5">
          <h2 id="ui-locale-title" className="text-[20px] font-bold">
            {t('ui.title')}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('common.close')}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[var(--ink-muted)] hover:text-[var(--ink)]"
          >
            <X className="h-6 w-6" aria-hidden="true" />
          </button>
        </div>
        <div className="px-4 pt-4 pb-[calc(env(safe-area-inset-bottom,0px)+1.5rem)] sm:px-5">
          <UiLocaleOptions
            value={uiLocale()}
            onPick={(id) => {
              onClose();
              setUiLocale(id);
            }}
          />
        </div>
      </motion.div>
    </div>
  );
}

/** Changes the language of the app itself. `wide` is a full select field, as in the settings. */
export function UiLocaleSwitcher({ wide = false, className = '' }: { wide?: boolean; className?: string }) {
  const [open, setOpen] = useState(false);
  const { name } = UI_LOCALES.find(({ id }) => id === uiLocale())!;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-label={t('ui.aria', { language: name })}
        data-testid="ui-locale-switcher"
        className={`inline-flex min-h-11 items-center gap-2 text-[15px] font-bold ${
          wide ? 'tactile-secondary rounded-xl px-3.5' : 'rounded-xl px-2 hover:bg-[var(--surface-subtle)]'
        } ${className}`}
      >
        <Globe className="h-5 w-5 shrink-0 text-[var(--ink-muted)]" aria-hidden="true" />
        <span className={wide ? 'flex-1 truncate text-left' : 'uppercase'}>{wide ? name : uiLocale()}</span>
        <ChevronDown className="h-4 w-4 shrink-0 text-[var(--ink-muted)]" aria-hidden="true" />
      </button>
      {typeof document === 'undefined'
        ? null
        : createPortal(<AnimatePresence>{open ? <UiLocaleDialog onClose={() => setOpen(false)} /> : null}</AnimatePresence>, document.body)}
    </>
  );
}
