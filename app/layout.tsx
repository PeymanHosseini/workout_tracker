import './globals.css';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Cut Tracker',
  description: 'Weekly cut tracker for calories, macros, and daily weigh-ins.',
};

/**
 * Applies the stored theme before first paint. Without it the page renders in one theme and
 * flips once React has loaded the user's preference.
 */
const themeScript = `
try {
  var mode = localStorage.getItem('cut-tracker-theme') || 'system';
  var dark = mode === 'dark' || (mode === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('dark', dark);
  document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
  document.documentElement.classList.toggle('glass', localStorage.getItem('cut-tracker-glass') === '1');
} catch (e) {}
`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
