'use client';

import type { ReactNode } from 'react';
import { motion } from 'framer-motion';
import { VIEW_ENTER } from '@/lib/motion';

/** Re-mounts per top-level route, giving every page the same short enter fade (the shell never remounts). */
export default function RootTemplate({ children }: { children: ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1, transition: VIEW_ENTER }}
      className="flex flex-1 flex-col"
    >
      {children}
    </motion.div>
  );
}
