'use client';

import { InfoLink, InfoPage } from '@/components/InfoPage';
import { rich } from '@/components/ui/Rich';
import { t, type MessageKey } from '@/lib/i18n';

interface Section {
  title: MessageKey;
  body: readonly MessageKey[];
  /** Where `<a>` and `<b>` in the text lead. */
  a?: string;
  b?: string;
}

const PAGES = {
  about: {
    title: 'footer.about',
    intro: 'info.aboutIntro',
    sections: [
      { title: 'info.about1', body: ['info.about1Text'] },
      { title: 'info.about2', body: ['info.about2Text'], a: '/settings' },
      { title: 'info.about3', body: ['info.about3Text'] },
    ],
  },
  guide: {
    title: 'footer.guide',
    intro: 'info.guideIntro',
    sections: [
      { title: 'info.guide1', body: ['info.guide1Text'] },
      { title: 'info.guide2', body: ['info.guide2a', 'info.guide2b', 'info.guide2c', 'info.guide2d'] },
      { title: 'info.guide3', body: ['info.guide3Text'], a: '/quests', b: '/leaderboard' },
      { title: 'info.guide4', body: ['info.guide4Text'] },
      { title: 'info.guide5', body: ['info.guide5Text'], a: '/practice' },
    ],
  },
  privacy: {
    title: 'footer.privacy',
    intro: 'info.privacyIntro',
    sections: [
      { title: 'info.privacy1', body: ['info.privacy1Text'], a: '/settings#progres' },
      { title: 'info.privacy2', body: ['info.privacy2Text'] },
      { title: 'info.privacy3', body: ['info.privacy3Text'] },
      { title: 'settings.song', body: ['info.privacy4Text'], a: '/settings' },
      { title: 'info.privacy5', body: ['info.privacy5Text'] },
    ],
  },
  help: {
    title: 'footer.help',
    intro: 'info.helpIntro',
    sections: [
      { title: 'info.help1', body: ['info.help1Text'] },
      { title: 'info.help2', body: ['info.help2Text'] },
      { title: 'info.help3', body: ['info.help3Text'] },
      { title: 'info.help4', body: ['info.help4Text'], a: '/settings#progres' },
    ],
  },
} as const satisfies Record<string, { title: MessageKey; intro: MessageKey; sections: readonly Section[] }>;

export function InfoContent({ page }: { page: keyof typeof PAGES }) {
  const { title, intro, sections } = PAGES[page];
  return (
    <InfoPage
      title={t(title)}
      intro={t(intro)}
      sections={sections.map(({ title: heading, body, ...links }: Section) => {
        const link = (href?: string) => (text: string) => (href ? <InfoLink href={href}>{text}</InfoLink> : text);
        const parts = body.map((key) => rich(t(key), { a: link(links.a), b: link(links.b) }));
        return {
          title: t(heading),
          body:
            parts.length === 1 ? (
              <p>{parts[0]}</p>
            ) : (
              <ul className="list-disc space-y-1.5 pl-5">
                {parts.map((part, i) => (
                  <li key={body[i]}>{part}</li>
                ))}
              </ul>
            ),
        };
      })}
    />
  );
}
