import type { Metadata, Viewport } from 'next';
import { AppShell } from '@/components/layout/AppShell';
import { MascotBubbleLayer } from '@/components/MascotSpeechBubble';
import { StreakScreens } from '@/components/streak/StreakScreens';
import { CelebrationLayer } from '@/components/victory/CelebrationLayer';
import { SoundHost } from '@/components/victory/SoundHost';
import { LearningProvider } from '@/components/providers/LearningProvider';
import './globals.css';

export const metadata: Metadata = {
  title: 'DugonginBahasa: latihan ngomong 16 bahasa',
  description:
    'Belajar Inggris, Korea, Jepang, dan 13 bahasa lain. Dengar kalimatnya, baca ejaan yang kebaca, lalu tirukan.',
  applicationName: 'DugonginBahasa',
  openGraph: {
    title: 'DugonginBahasa: latihan ngomong 16 bahasa',
    description: 'Dengar kalimatnya, baca ejaan yang kebaca, lalu tirukan.',
    siteName: 'DugonginBahasa',
    locale: 'id_ID',
    type: 'website',
  },
  manifest: '/manifest.json',
  icons: {
    icon: [
      { url: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: { url: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png' },
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#FFFDF9' },
    { media: '(prefers-color-scheme: dark)', color: '#090A0F' },
  ],
};

const THEME_INIT_SCRIPT = `
(function() {
  try {
    var saved = localStorage.getItem('englishapp-theme');
    var theme = saved === 'dark' || saved === 'light'
      ? saved
      : (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
    var prefs = JSON.parse(localStorage.getItem('englishapp-prefs-v1') || '{}');
    var root = document.documentElement;
    if (prefs.courseId && prefs.courseId !== 'en') root.dataset.coursePending = '';
    if (prefs.uiLocale && prefs.uiLocale !== 'id') {
      root.dataset.localePending = '';
      setTimeout(function() { delete root.dataset.localePending; }, 5000);
    }
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" data-theme="light" suppressHydrationWarning>
      <head>
        <meta name="color-scheme" content="light dark" />
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="antialiased selection:bg-[var(--accent-tint)] selection:text-[var(--ink)]">
        <LearningProvider>
          <AppShell>{children}</AppShell>
          <MascotBubbleLayer />
          <SoundHost />
          <CelebrationLayer />
          <StreakScreens />
        </LearningProvider>
      </body>
    </html>
  );
}
