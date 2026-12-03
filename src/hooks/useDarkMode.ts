import { useState, useEffect, useCallback } from 'react';

export type ThemeMode = 'light' | 'dark';

const STORAGE_KEY = 'faisal_theme_mode';
const THEME_EVENT = 'faisal-theme-change';

export function isSupervisorUserStored(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const rawUser = localStorage.getItem('faisal_library_user');
    if (!rawUser) return false;
    const user = JSON.parse(rawUser);
    return (
      user?.role === 'admin' ||
      user?.role === 'manager' ||
      user?.role === 'librarian'
    );
  } catch {
    return false;
  }
}

export function getInitialThemeMode(): ThemeMode {
  if (typeof window === 'undefined') return 'light';
  try {
    if (!isSupervisorUserStored()) {
      return 'light';
    }
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'dark') {
      return 'dark';
    }
  } catch {
    // Ignore storage access errors
  }
  return 'light';
}

export function applyThemeMode(mode: ThemeMode) {
  if (typeof document === 'undefined') return;
  const safeMode: ThemeMode = mode === 'dark' && isSupervisorUserStored() ? 'dark' : 'light';
  const isDark = safeMode === 'dark';
  document.documentElement.classList.toggle('dark', isDark);

  const themeColorMeta = document.querySelector('meta[name="theme-color"]');
  if (themeColorMeta) {
    themeColorMeta.setAttribute('content', isDark ? '#0f172a' : '#1e3a8a');
  }

  try {
    localStorage.setItem(STORAGE_KEY, safeMode);
  } catch {
    // Ignore storage write errors
  }

  window.dispatchEvent(new CustomEvent<ThemeMode>(THEME_EVENT, { detail: safeMode }));
}

export function useDarkMode() {
  const [theme, setThemeState] = useState<ThemeMode>(getInitialThemeMode);

  useEffect(() => {
    const safeMode: ThemeMode = theme === 'dark' && isSupervisorUserStored() ? 'dark' : 'light';
    const isDark = safeMode === 'dark';
    if (safeMode !== theme) {
      setThemeState(safeMode);
    }
    document.documentElement.classList.toggle('dark', isDark);

    const onThemeEvent = (e: Event) => {
      const custom = e as CustomEvent<ThemeMode>;
      if (custom.detail === 'dark' || custom.detail === 'light') {
        setThemeState(custom.detail === 'dark' && isSupervisorUserStored() ? 'dark' : 'light');
      }
    };

    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY && (e.newValue === 'dark' || e.newValue === 'light')) {
        const next: ThemeMode = e.newValue === 'dark' && isSupervisorUserStored() ? 'dark' : 'light';
        setThemeState(next);
        document.documentElement.classList.toggle('dark', next === 'dark');
      }
    };

    window.addEventListener(THEME_EVENT, onThemeEvent);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(THEME_EVENT, onThemeEvent);
      window.removeEventListener('storage', onStorage);
    };
  }, [theme]);

  const setTheme = useCallback((mode: ThemeMode) => {
    const safeMode: ThemeMode = mode === 'dark' && isSupervisorUserStored() ? 'dark' : 'light';
    setThemeState(safeMode);
    applyThemeMode(safeMode);
  }, []);

  const toggleTheme = useCallback(() => {
    if (!isSupervisorUserStored()) {
      setTheme('light');
      return;
    }
    setTheme(theme === 'dark' ? 'light' : 'dark');
  }, [theme, setTheme]);

  return {
    theme,
    isDark: theme === 'dark',
    setTheme,
    toggleTheme,
  };
}
