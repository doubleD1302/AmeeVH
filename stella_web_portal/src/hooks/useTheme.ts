import { useCallback, useEffect, useState } from 'react';

export type Theme = 'light' | 'dark';

const KEY = 'ssvh-theme';
const darkQuery = '(prefers-color-scheme: dark)';

function systemTheme(): Theme {
  return typeof window.matchMedia === 'function' && window.matchMedia(darkQuery).matches ? 'dark' : 'light';
}

function storedTheme(): Theme | null {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'light' || v === 'dark' ? v : null;
  } catch {
    return null;
  }
}

function syncMeta(theme: Theme) {
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#0a1224' : '#f4f7fb');
}

/**
 * Light/dark theme. Follows the system until the visitor picks one, then the
 * choice is remembered (best effort: storage may be blocked). index.html sets
 * `data-theme` before first paint so there is no flash.
 */
export function useTheme() {
  const [theme, setTheme] = useState<Theme>(() => storedTheme() ?? systemTheme());

  useEffect(() => {
    syncMeta(theme);
  }, [theme]);

  // Track the system setting while the visitor has not chosen.
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const media = window.matchMedia(darkQuery);
    const onChange = () => {
      if (!storedTheme()) setTheme(media.matches ? 'dark' : 'light');
    };
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);

  const toggle = useCallback(() => {
    setTheme((prev) => {
      const next: Theme = prev === 'dark' ? 'light' : 'dark';
      const root = document.documentElement;
      // suppress every transition for one frame so the swap is instant, not a 300ms smear
      root.classList.add('no-transition');
      root.dataset.theme = next;
      requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('no-transition')));
      try {
        localStorage.setItem(KEY, next);
      } catch {
        /* not remembered, still applied */
      }
      return next;
    });
  }, []);

  return { theme, toggle };
}
