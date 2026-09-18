import type { MetadataRoute } from 'next';

/**
 * What iOS and Android read when the app is added to the home screen: the name under the icon,
 * the icons themselves, and `display: standalone` so it opens without browser chrome.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Fitness Tracker',
    short_name: 'Fitness',
    description: 'Track nutrition, body weight and workouts.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    // Matches the page colour in globals.css, so the splash doesn't flash a different shade.
    background_color: '#f3f4f9',
    theme_color: '#f3f4f9',
    categories: ['health', 'fitness', 'lifestyle'],
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
