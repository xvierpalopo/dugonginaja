import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'DugonginAja — Panduan Baca Lirik & Teks Bahasa Asing',
  description:
    'Ubah lirik lagu dan teks bahasa asing menjadi panduan baca santai bahasa Indonesia langsung di peramban.',
  manifest: '/manifest.json',
  icons: {
    icon: { url: '/logo.jpeg', type: 'image/jpeg' },
    apple: '/logo.jpeg',
  },
};

const THEME_INIT_SCRIPT = `
(function() {
  try {
    var saved = localStorage.getItem('dugongin-theme');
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
    <html
      lang="id"
      data-theme="light"
      suppressHydrationWarning
    >
      <head>
        <meta name="color-scheme" content="light dark" />
        <meta name="theme-color" content="#090A0F" />
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="font-sans antialiased selection:bg-[var(--accent-tint)] selection:text-[var(--ink)]">
        {children}
      </body>
    </html>
  );
}
