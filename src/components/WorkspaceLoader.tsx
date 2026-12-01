'use client';

import dynamic from 'next/dynamic';

const Workspace = dynamic(() => import('./Workspace'), {
  ssr: false,
  loading: () => (
    <div className="min-h-screen flex flex-col bg-[var(--bg)] text-[var(--ink)]">
      <div className="h-[52px] border-b border-[var(--border)] bg-[var(--surface)] px-6 flex items-center justify-between">
        <span className="inline-flex items-center gap-2 font-semibold text-[15px] tracking-[-0.025em]">
          <span className="inline-block w-2 h-2 rounded-[2px] bg-[var(--accent)]" />
          DugonginAja
        </span>
        <span className="text-[12px] text-[var(--ink-muted)]">
          Menyiapkan...
        </span>
      </div>
      <div className="flex-1 max-w-[1360px] w-full mx-auto px-4 sm:px-6 py-5 grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-[var(--surface)] border border-[var(--border)] rounded-[6px] min-h-[540px]" />
        <div className="bg-[var(--surface)] border border-[var(--border)] rounded-[6px] min-h-[540px]" />
      </div>
    </div>
  ),
});

export default function WorkspaceLoader() {
  return <Workspace />;
}
