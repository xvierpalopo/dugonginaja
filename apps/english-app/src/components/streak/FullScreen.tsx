import { useRef, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { X } from 'lucide-react';
import { useOverlay } from '@/hooks/useOverlay';
import { POPOVER_EXIT, VIEW_ENTER } from '@/lib/motion';
import { t } from '@/lib/i18n';

/** One thing on the whole screen, in a narrow column. Escape and × close it. */
export function FullScreen({ titleId, testId, onClose, children, footer }: { titleId: string; testId: string; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  const panel = useRef<HTMLDivElement>(null);
  useOverlay(true, onClose, panel);
  return (
    <motion.div
      ref={panel}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      tabIndex={-1}
      data-testid={testId}
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0, transition: VIEW_ENTER }}
      exit={{ opacity: 0, y: 16, transition: POPOVER_EXIT }}
      className="fixed inset-0 z-50 overflow-x-hidden overflow-y-auto overscroll-contain bg-[var(--bg)] text-[var(--ink)] outline-none"
    >
      <div className="mx-auto flex min-h-[100dvh] w-full max-w-[460px] flex-col px-5 pt-[calc(env(safe-area-inset-top,0px)+0.75rem)] pb-[calc(env(safe-area-inset-bottom,0px)+1rem)]">
        <button type="button" onClick={onClose} aria-label={t('common.close')} className="-ml-2.5 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[var(--ink-muted)] hover:text-[var(--ink)]">
          <X className="h-7 w-7" aria-hidden="true" />
        </button>
        <div className="flex flex-1 flex-col justify-center py-3">{children}</div>
        {footer}
      </div>
    </motion.div>
  );
}
