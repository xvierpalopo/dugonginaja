import Link from 'next/link';
import type { ReactNode } from 'react';

export interface InfoSection {
  title: string;
  body: ReactNode;
}

/** Plain reading page: title, one opening line, short sections. */
export function InfoPage({ title, intro, sections }: { title: string; intro: string; sections: InfoSection[] }) {
  return (
    <article className="w-full pb-6">
      <h1 className="text-[28px] font-bold sm:text-[32px]">{title}</h1>
      <p className="mt-2 text-[17px] leading-relaxed text-[var(--ink-muted)]">{intro}</p>
      {sections.map((section) => (
        <section key={section.title} className="mt-7 border-t-2 border-[var(--line)] pt-6">
          <h2 className="text-[20px] font-bold">{section.title}</h2>
          <div className="mt-2 space-y-3 text-[16px] leading-relaxed text-[var(--ink-muted)]">{section.body}</div>
        </section>
      ))}
    </article>
  );
}

export function InfoLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="-mx-2 px-2 py-[13px] font-bold text-[var(--accent)] underline-offset-4 hover:underline">
      {children}
    </Link>
  );
}
