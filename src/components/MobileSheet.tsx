'use client';

import type { ReactNode, Ref } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useDragControls } from 'framer-motion';
import { MODAL_ENTER, MODAL_EXIT } from '@/lib/motion';

interface MobileSheetProps {
  open: boolean;
  onClose: () => void;
  label: string;
  isLight: boolean;
  sheetRef?: Ref<HTMLDivElement>;
  children: ReactNode;
}

/** Phone-only (< 768px) slide-up bottom sheet; drag the pill handle down to dismiss. */
export default function MobileSheet({
  open,
  onClose,
  label,
  isLight,
  sheetRef,
  children,
}: MobileSheetProps) {
  const dragControls = useDragControls();
  if (typeof document === 'undefined') return null;

  // Portaled to <body>: a parent with its own stacking context (e.g. a z-10 <main>) would otherwise bury the sheet under the dock/nav.
  return createPortal(
    <AnimatePresence>
      {open ? (
        <>
          <motion.div
            key="mobile-sheet-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: MODAL_ENTER }}
            exit={{ opacity: 0, transition: MODAL_EXIT }}
            onClick={onClose}
            className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm md:hidden"
            aria-hidden="true"
          />
          <motion.div
            key="mobile-sheet"
            ref={sheetRef}
            role="dialog"
            aria-modal="true"
            aria-label={label}
            initial={{ y: '100%' }}
            animate={{ y: 0, transition: MODAL_ENTER }}
            exit={{ y: '100%', transition: MODAL_EXIT }}
            drag="y"
            dragControls={dragControls}
            dragListener={false}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.5 }}
            onDragEnd={(_, info) => {
              if (info.offset.y > 90 || info.velocity.y > 500) onClose();
            }}
            onClick={(e) => e.stopPropagation()}
            className={`fixed inset-x-0 bottom-0 z-50 max-h-[75dvh] overflow-y-auto overscroll-contain rounded-t-3xl border-t p-6 pl-[max(1.5rem,env(safe-area-inset-left))] pr-[max(1.5rem,env(safe-area-inset-right))] pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-2xl backdrop-blur-2xl md:hidden ${
              isLight
                ? 'border-[var(--border)] bg-[#FFFDF9]/95 text-[#071B2B]'
                : 'border-white/15 bg-[#090A0F]/95 text-[#F8FAFC]'
            }`}
          >
            <div
              onPointerDown={(e) => dragControls.start(e)}
              className="-mt-2 mb-2 cursor-grab touch-none py-2"
              aria-hidden="true"
            >
              <div
                className={`mx-auto h-1.5 w-12 rounded-full ${
                  isLight ? 'bg-[#071B2B]/15' : 'bg-white/20'
                }`}
              />
            </div>
            {children}
          </motion.div>
        </>
      ) : null}
    </AnimatePresence>,
    document.body
  );
}
