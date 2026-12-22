'use client';

import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useDragControls, useReducedMotion } from 'framer-motion';
import { X } from 'lucide-react';
import { useOverlay } from '@/hooks/useOverlay';
import { MODAL_ENTER, MODAL_EXIT } from '@/lib/motion';

interface MobileSheetProps {
  open: boolean;
  onClose: () => void;
  label: string;
  isLight: boolean;
  sheetRef?: RefObject<HTMLDivElement | null>;
  /** Lower and with a clear backdrop, so what is being adjusted stays in view above it. */
  peek?: boolean;
  children: ReactNode;
}

export function useIsPhone(): boolean {
  const [isPhone, setIsPhone] = useState(false);
  useEffect(() => {
    const query = window.matchMedia('(max-width: 767px)');
    const sync = () => setIsPhone(query.matches);
    sync();
    query.addEventListener('change', sync);
    return () => query.removeEventListener('change', sync);
  }, []);
  return isPhone;
}

/** Phone-only (< 768px) slide-up bottom sheet. Closes by dragging the header down, X, backdrop tap or Escape. */
export default function MobileSheet({
  open,
  onClose,
  label,
  isLight,
  sheetRef,
  peek = false,
  children,
}: MobileSheetProps) {
  const dragControls = useDragControls();
  const reduceMotion = useReducedMotion();
  const ownRef = useRef<HTMLDivElement | null>(null);
  const panelRef = sheetRef ?? ownRef;
  const isPhone = useIsPhone();
  const shown = open && isPhone;
  useOverlay(shown, onClose, panelRef);
  if (typeof document === 'undefined') return null;

  // Portaled to <body>: a parent with its own stacking context (e.g. a z-10 <main>) would otherwise bury the sheet under the dock/nav.
  return createPortal(
    <AnimatePresence>
      {shown ? (
        <>
          <motion.div
            key="mobile-sheet-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: MODAL_ENTER }}
            exit={{ opacity: 0, pointerEvents: 'none', transition: MODAL_EXIT }}
            onClick={onClose}
            className={`fixed inset-0 z-50 md:hidden ${peek ? 'bg-black/10' : 'bg-black/60'}`}
            aria-hidden="true"
          />
          <motion.div
            key="mobile-sheet"
            ref={panelRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label={label}
            initial={reduceMotion ? { opacity: 0 } : { y: '100%' }}
            animate={reduceMotion ? { opacity: 1 } : { y: 0, transition: MODAL_ENTER }}
            exit={
              reduceMotion
                ? { opacity: 0, transition: MODAL_EXIT }
                : { y: '100%', pointerEvents: 'none', transition: MODAL_EXIT }
            }
            drag="y"
            dragControls={dragControls}
            dragListener={false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.5 }}
            onDragEnd={(_, info) => {
              if (info.offset.y > 90 || info.velocity.y > 500) onClose();
            }}
            onClick={(e) => e.stopPropagation()}
            className={`fixed inset-x-0 bottom-0 z-50 overflow-y-auto overscroll-contain rounded-t-3xl border-t px-6 pl-[max(1.5rem,env(safe-area-inset-left))] pr-[max(1.5rem,env(safe-area-inset-right))] pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-2xl outline-none md:hidden ${peek ? 'max-h-[60dvh]' : 'max-h-[82dvh]'} ${
              isLight
                ? 'border-[var(--border)] bg-[#FFFDF9] text-[#071B2B]'
                : 'border-white/15 bg-[#0B0D13] text-[#F8FAFC]'
            }`}
          >
            <div
              onPointerDown={(e) => dragControls.start(e)}
              className={`sticky top-0 z-10 -mx-6 mb-3 cursor-grab touch-none px-6 pt-3 pb-2 ${
                isLight ? 'bg-[#FFFDF9]' : 'bg-[#0B0D13]'
              }`}
            >
              <div
                aria-hidden="true"
                className={`mx-auto h-1.5 w-12 rounded-full ${
                  isLight ? 'bg-[#071B2B]/15' : 'bg-white/20'
                }`}
              />
              <div className="mt-1 flex items-center justify-between gap-3">
                <span className="font-display text-base font-bold">{label}</span>
                <button
                  type="button"
                  onClick={onClose}
                  onPointerDown={(e) => e.stopPropagation()}
                  aria-label="Tutup"
                  className={`-mr-2 inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full ${
                    isLight ? 'text-[#0E6370]' : 'text-[#94A3B8]'
                  }`}
                >
                  <X size={20} strokeWidth={2.25} />
                </button>
              </div>
            </div>
            {children}
          </motion.div>
        </>
      ) : null}
    </AnimatePresence>,
    document.body
  );
}
