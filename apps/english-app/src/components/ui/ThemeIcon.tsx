'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { MoonIcon, SunIcon } from '@/components/icons';
import { EASE_OUT } from '@/lib/motion';

/** Shows the theme you switch to, with a short cross-fade. */
export function ThemeIcon({ theme }: { theme: 'light' | 'dark' }) {
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.span
        key={theme}
        initial={{ opacity: 0, scale: 0.7, rotate: -40 }}
        animate={{ opacity: 1, scale: 1, rotate: 0 }}
        exit={{ opacity: 0, scale: 0.7, rotate: 40 }}
        transition={{ duration: 0.16, ease: EASE_OUT }}
        className="inline-flex"
      >
        {theme === 'dark' ? <SunIcon className="h-5 w-5" /> : <MoonIcon className="h-5 w-5" />}
      </motion.span>
    </AnimatePresence>
  );
}
