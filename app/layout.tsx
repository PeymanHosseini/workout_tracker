import './globals.css';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Cut Tracker',
  description: 'Weekly cut tracker for calories, macros, and daily weigh-ins.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
