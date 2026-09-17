import type { ThemeMode } from './types';

export const THEME_STORAGE_KEY = 'cut-tracker-theme';

/** Resolve 'system' against the device setting. */
export function resolveTheme(mode: ThemeMode): 'light' | 'dark' {
  if (mode !== 'system') return mode;
  if (typeof window === 'undefined') return 'dark';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

/**
 * Apply the theme to <html> and mirror the choice to localStorage, so the inline script in
 * the layout can set it before first paint (the real value lives on the user's profile,
 * which isn't known until after load — without the mirror the page would flash).
 */
export function applyTheme(mode: ThemeMode) {
  if (typeof document === 'undefined') return;
  const resolved = resolveTheme(mode);
  document.documentElement.classList.toggle('dark', resolved === 'dark');
  document.documentElement.style.colorScheme = resolved;
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, mode);
  } catch {
    // Blocked storage only costs us the no-flash mirror.
  }
}
