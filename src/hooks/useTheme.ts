import { useCallback, useEffect, useState } from 'react';
import type { ThemeMode } from '../types/portal';
import { loadThemePreference, saveThemePreference } from '../utils/storage';

const THEME_COLORS: Record<ThemeMode, string> = {
  light: '#1d4ed8',
  dark: '#0b1120',
};

export function useTheme() {
  const [theme, setTheme] = useState<ThemeMode>(() => loadThemePreference());

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    saveThemePreference(theme);

    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (meta) {
      meta.content = THEME_COLORS[theme];
    }
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  }, []);

  return { theme, toggleTheme };
}
