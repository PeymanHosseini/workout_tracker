import './globals.css';
import type { Metadata, Viewport } from 'next';
import { ServiceWorker } from '../components/ServiceWorker';

export const metadata: Metadata = {
  title: 'Fitness Tracker',
  description: 'Track nutrition, body weight and workouts.',
  applicationName: 'Fitness Tracker',
  // Added to the home screen on an iPhone: full screen, dark or light status bar to match.
  appleWebApp: { capable: true, title: 'Fitness', statusBarStyle: 'default' },
  icons: { apple: '/icons/apple-touch-icon.png' },
  formatDetection: { telephone: false },
  // Chrome deprecated the apple-prefixed one that `appleWebApp` emits; both are needed for now.
  other: { 'mobile-web-app-capable': 'yes' },
};

export const viewport: Viewport = {
  // The page colour, so the status bar and the browser's chrome match the app in either theme.
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f3f4f9' },
    { media: '(prefers-color-scheme: dark)', color: '#09090b' },
  ],
  // Draw under the notch and the home indicator; the safe-area padding in globals.css keeps
  // anything tappable clear of them.
  viewportFit: 'cover',
  width: 'device-width',
  initialScale: 1,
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
      <body>
        {children}
        <ServiceWorker />
      </body>
    </html>
  );
}
