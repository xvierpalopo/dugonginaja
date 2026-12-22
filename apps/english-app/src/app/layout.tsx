import type { Metadata, Viewport } from 'next';
import { AppShell } from '@/components/layout/AppShell';
import { MascotBubbleLayer } from '@/components/MascotSpeechBubble';
import { LearningProvider } from '@/components/providers/LearningProvider';
import './globals.css';

export const metadata: Metadata = {
  title: 'Dugongin Inggris: latihan ngomong Inggris A1–A2',
  description:
    'Latihan percakapan bahasa Inggris A1–A2 dengan ejaan gaya Indonesia, audio lambat, dan pilihan aksen Amerika atau British.',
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
        </LearningProvider>
      </body>
    </html>
  );
}
