import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

export type ThemeMode = 'light' | 'dark';
export type FontSizeStep = 'normal' | 'large' | 'xlarge';

interface PreferencesState {
  theme: ThemeMode;
  fontSize: FontSizeStep;
  highContrast: boolean;
  reduceMotion: boolean;
  sidebarCollapsed: boolean;
  favorites: string[];
}

interface ThemeContextValue extends PreferencesState {
  toggleTheme: () => void;
  setTheme: (theme: ThemeMode) => void;
  increaseFontSize: () => void;
  decreaseFontSize: () => void;
  toggleHighContrast: () => void;
  toggleReduceMotion: () => void;
  toggleSidebarCollapsed: () => void;
  toggleFavorite: (menuId: string) => void;
  isFavorite: (menuId: string) => boolean;
}

const STORAGE_KEY = 'zinc-buffet-ui-preferences-v1';

const DEFAULT_PREFERENCES: PreferencesState = {
  theme: 'light',
  fontSize: 'normal',
  highContrast: false,
  reduceMotion: false,
  sidebarCollapsed: false,
  favorites: ['eventos-agenda', 'propostas-comerciais', 'producao-cozinha', 'contas-fluxo'],
};

const FONT_SCALE_MAP: Record<FontSizeStep, string> = {
  normal: '100%',
  large: '108%',
  xlarge: '116%',
};

function loadPreferences(): PreferencesState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<PreferencesState>;
    return {
      theme: parsed.theme === 'dark' ? 'dark' : 'light',
      fontSize:
        parsed.fontSize === 'large' || parsed.fontSize === 'xlarge' ? parsed.fontSize : 'normal',
      highContrast: Boolean(parsed.highContrast),
      reduceMotion: Boolean(parsed.reduceMotion),
      sidebarCollapsed: Boolean(parsed.sidebarCollapsed),
      favorites: Array.isArray(parsed.favorites)
        ? parsed.favorites.filter((item): item is string => typeof item === 'string')
        : DEFAULT_PREFERENCES.favorites,
    };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [prefs, setPrefs] = useState<PreferencesState>(loadPreferences);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', prefs.theme === 'dark');
    root.classList.toggle('high-contrast', prefs.highContrast);
    root.classList.toggle('reduce-motion', prefs.reduceMotion);
    root.style.setProperty('--zinc-font-scale', FONT_SCALE_MAP[prefs.fontSize]);

    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // ignora erro de armazenamento local
    }
  }, [prefs]);

  const value = useMemo<ThemeContextValue>(
    () => ({
      ...prefs,
      toggleTheme: () =>
        setPrefs((p) => ({ ...p, theme: p.theme === 'dark' ? 'light' : 'dark' })),
      setTheme: (theme) => setPrefs((p) => ({ ...p, theme })),
      increaseFontSize: () =>
        setPrefs((p) => ({
          ...p,
          fontSize: p.fontSize === 'normal' ? 'large' : 'xlarge',
        })),
      decreaseFontSize: () =>
        setPrefs((p) => ({
          ...p,
          fontSize: p.fontSize === 'xlarge' ? 'large' : 'normal',
        })),
      toggleHighContrast: () => setPrefs((p) => ({ ...p, highContrast: !p.highContrast })),
      toggleReduceMotion: () => setPrefs((p) => ({ ...p, reduceMotion: !p.reduceMotion })),
      toggleSidebarCollapsed: () =>
        setPrefs((p) => ({ ...p, sidebarCollapsed: !p.sidebarCollapsed })),
      toggleFavorite: (menuId) =>
        setPrefs((p) => ({
          ...p,
          favorites: p.favorites.includes(menuId)
            ? p.favorites.filter((id) => id !== menuId)
            : [...p.favorites, menuId],
        })),
      isFavorite: (menuId) => prefs.favorites.includes(menuId),
    }),
    [prefs],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useThemePreferences(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useThemePreferences deve ser usado dentro de ThemeProvider.');
  }
  return ctx;
}
