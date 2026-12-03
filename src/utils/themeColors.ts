export interface ThemeColorPalette {
  primary: string;
  secondary: string;
  buttonBg: string;
  buttonText: string;
  background: string;
  surface: string;
  surfaceAlt: string;
  headerBg: string;
  headerText: string;
  textPrimary: string;
  textSecondary: string;
  border: string;
}

export interface SiteThemeColorsConfig {
  light: ThemeColorPalette;
  dark: ThemeColorPalette;
}

export const DEFAULT_LIGHT_PALETTE: ThemeColorPalette = {
  primary: '#2563eb',
  secondary: '#4f46e5',
  buttonBg: '#2563eb',
  buttonText: '#ffffff',
  background: '#f8fafc',
  surface: '#ffffff',
  surfaceAlt: '#f1f5f9',
  headerBg: '#ffffff',
  headerText: '#0f172a',
  textPrimary: '#0f172a',
  textSecondary: '#64748b',
  border: '#e2e8f0',
};

export const DEFAULT_DARK_PALETTE: ThemeColorPalette = {
  primary: '#3b82f6',
  secondary: '#6366f1',
  buttonBg: '#2563eb',
  buttonText: '#ffffff',
  background: '#020617',
  surface: '#0f172a',
  surfaceAlt: '#1e293b',
  headerBg: '#0f172a',
  headerText: '#f8fafc',
  textPrimary: '#f1f5f9',
  textSecondary: '#94a3b8',
  border: '#1e293b',
};

export interface ThemePresetItem {
  id: string;
  label: string;
  palette: ThemeColorPalette;
}

export const LIGHT_THEME_PRESETS: ThemePresetItem[] = [
  {
    id: 'default-light',
    label: 'الفيصل الكلاسيكي (افتراضي)',
    palette: DEFAULT_LIGHT_PALETTE,
  },
  {
    id: 'royal-emerald',
    label: 'الأخضر الملكي التعليمي',
    palette: {
      primary: '#059669',
      secondary: '#0d9488',
      buttonBg: '#059669',
      buttonText: '#ffffff',
      background: '#f0fdf4',
      surface: '#ffffff',
      surfaceAlt: '#ecfdf5',
      headerBg: '#064e3b',
      headerText: '#ffffff',
      textPrimary: '#064e3b',
      textSecondary: '#475569',
      border: '#d1fae5',
    },
  },
  {
    id: 'academic-purple',
    label: 'البنفسجي الأكاديمي',
    palette: {
      primary: '#7c3aed',
      secondary: '#6366f1',
      buttonBg: '#7c3aed',
      buttonText: '#ffffff',
      background: '#faf5ff',
      surface: '#ffffff',
      surfaceAlt: '#f3e8ff',
      headerBg: '#ffffff',
      headerText: '#2e1065',
      textPrimary: '#1e1b4b',
      textSecondary: '#6b7280',
      border: '#e9d5ff',
    },
  },
  {
    id: 'warm-sand',
    label: 'التراثي الدافئ (الرمال)',
    palette: {
      primary: '#b45309',
      secondary: '#0f766e',
      buttonBg: '#b45309',
      buttonText: '#ffffff',
      background: '#fffbeb',
      surface: '#ffffff',
      surfaceAlt: '#fef3c7',
      headerBg: '#78350f',
      headerText: '#fffbeb',
      textPrimary: '#292524',
      textSecondary: '#78716c',
      border: '#fde68a',
    },
  },
  {
    id: 'crimson-scholar',
    label: 'العنابي الرسمي',
    palette: {
      primary: '#be123c',
      secondary: '#9f1239',
      buttonBg: '#be123c',
      buttonText: '#ffffff',
      background: '#fff1f2',
      surface: '#ffffff',
      surfaceAlt: '#ffe4e6',
      headerBg: '#ffffff',
      headerText: '#881337',
      textPrimary: '#1e293b',
      textSecondary: '#64748b',
      border: '#fecdd3',
    },
  },
];

export const DARK_THEME_PRESETS: ThemePresetItem[] = [
  {
    id: 'default-dark',
    label: 'الليلي الكلاسيكي (افتراضي)',
    palette: DEFAULT_DARK_PALETTE,
  },
  {
    id: 'midnight-emerald',
    label: 'الفحمي الزمردي',
    palette: {
      primary: '#10b981',
      secondary: '#14b8a6',
      buttonBg: '#059669',
      buttonText: '#ffffff',
      background: '#030d0a',
      surface: '#0a1914',
      surfaceAlt: '#132a22',
      headerBg: '#06130f',
      headerText: '#ecfdf5',
      textPrimary: '#ecfdf5',
      textSecondary: '#94a3b8',
      border: '#1b3b30',
    },
  },
  {
    id: 'obsidian-violet',
    label: 'الليلي البنفسجي',
    palette: {
      primary: '#a78bfa',
      secondary: '#818cf8',
      buttonBg: '#7c3aed',
      buttonText: '#ffffff',
      background: '#090614',
      surface: '#130e24',
      surfaceAlt: '#1f1838',
      headerBg: '#0f0b1c',
      headerText: '#f5f3ff',
      textPrimary: '#f5f3ff',
      textSecondary: '#a5b4fc',
      border: '#2e2452',
    },
  },
  {
    id: 'carbon-amber',
    label: 'الكربوني الذهبي',
    palette: {
      primary: '#f59e0b',
      secondary: '#ea580c',
      buttonBg: '#d97706',
      buttonText: '#ffffff',
      background: '#0c0a09',
      surface: '#1c1917',
      surfaceAlt: '#292524',
      headerBg: '#171412',
      headerText: '#fef3c7',
      textPrimary: '#fafaf9',
      textSecondary: '#a8a29e',
      border: '#3f3834',
    },
  },
];

const SITE_COLORS_CACHE_KEY = 'faisal_site_theme_colors';
export const SITE_COLORS_EVENT = 'faisal-site-colors-change';

export function normalizeHex(hex: string | undefined, fallback: string): string {
  if (!hex || typeof hex !== 'string') return fallback;
  const trimmed = hex.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const r = trimmed[1];
    const g = trimmed[2];
    const b = trimmed[3];
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return fallback;
}

export function sanitizePalette(raw: any, defaults: ThemeColorPalette): ThemeColorPalette {
  const obj = raw && typeof raw === 'object' ? raw : {};
  return {
    primary: normalizeHex(obj.primary, defaults.primary),
    secondary: normalizeHex(obj.secondary, defaults.secondary),
    buttonBg: normalizeHex(obj.buttonBg, defaults.buttonBg),
    buttonText: normalizeHex(obj.buttonText, defaults.buttonText),
    background: normalizeHex(obj.background, defaults.background),
    surface: normalizeHex(obj.surface, defaults.surface),
    surfaceAlt: normalizeHex(obj.surfaceAlt, defaults.surfaceAlt),
    headerBg: normalizeHex(obj.headerBg, defaults.headerBg),
    headerText: normalizeHex(obj.headerText, defaults.headerText),
    textPrimary: normalizeHex(obj.textPrimary, defaults.textPrimary),
    textSecondary: normalizeHex(obj.textSecondary, defaults.textSecondary),
    border: normalizeHex(obj.border, defaults.border),
  };
}

export function parsePaletteSetting(rawValue: unknown, defaults: ThemeColorPalette): ThemeColorPalette {
  if (!rawValue) return { ...defaults };
  try {
    const parsed = typeof rawValue === 'string' ? JSON.parse(rawValue) : rawValue;
    return sanitizePalette(parsed, defaults);
  } catch {
    return { ...defaults };
  }
}

export function parseThemeConfigFromSettings(settings: Record<string, any> | null | undefined): SiteThemeColorsConfig {
  return {
    light: parsePaletteSetting(settings?.theme_colors_light, DEFAULT_LIGHT_PALETTE),
    dark: parsePaletteSetting(settings?.theme_colors_dark, DEFAULT_DARK_PALETTE),
  };
}

export function saveThemeConfigToCache(config: SiteThemeColorsConfig) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(SITE_COLORS_CACHE_KEY, JSON.stringify(config));
    window.dispatchEvent(new CustomEvent<SiteThemeColorsConfig>(SITE_COLORS_EVENT, { detail: config }));
  } catch {
    // Ignore storage write errors
  }
}

export function loadThemeConfigFromCache(): SiteThemeColorsConfig {
  if (typeof window === 'undefined') {
    return { light: { ...DEFAULT_LIGHT_PALETTE }, dark: { ...DEFAULT_DARK_PALETTE } };
  }
  try {
    const raw = localStorage.getItem(SITE_COLORS_CACHE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        light: sanitizePalette(parsed?.light, DEFAULT_LIGHT_PALETTE),
        dark: sanitizePalette(parsed?.dark, DEFAULT_DARK_PALETTE),
      };
    }
  } catch {
    // Ignore parse errors
  }
  return { light: { ...DEFAULT_LIGHT_PALETTE }, dark: { ...DEFAULT_DARK_PALETTE } };
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = normalizeHex(hex, '#2563eb').slice(1);
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
  );
}

export function mixHex(colorA: string, colorB: string, weightA: number): string {
  const [r1, g1, b1] = hexToRgb(colorA);
  const [r2, g2, b2] = hexToRgb(colorB);
  const w = Math.max(0, Math.min(1, weightA));
  return rgbToHex(r1 * w + r2 * (1 - w), g1 * w + g2 * (1 - w), b1 * w + b2 * (1 - w));
}

function getRelativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((channel) => {
    const s = channel / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function getContrastRatio(hexA: string, hexB: string): number {
  const l1 = getRelativeLuminance(hexA);
  const l2 = getRelativeLuminance(hexB);
  const brightest = Math.max(l1, l2);
  const darkest = Math.min(l1, l2);
  return (brightest + 0.05) / (darkest + 0.05);
}

function pickContrastSafeAccent(accentHex: string, bgHex: string, isLightBg: boolean): string {
  if (getContrastRatio(accentHex, bgHex) >= 4.2) {
    return accentHex;
  }
  const target = isLightBg ? '#0f172a' : '#ffffff';
  for (const weight of [0.7, 0.45, 0.25, 0.1]) {
    const candidate = mixHex(accentHex, target, weight);
    if (getContrastRatio(candidate, bgHex) >= 4.5) {
      return candidate;
    }
  }
  return target;
}

function setOrClearScale(root: HTMLElement, tokenName: 'blue' | 'indigo', baseHex: string, defaultHex: string, isDark: boolean) {
  const shades = ['50', '100', '200', '300', '400', '500', '600', '700', '800', '900', '950'] as const;
  if (baseHex.toLowerCase() === defaultHex.toLowerCase()) {
    shades.forEach((s) => root.style.removeProperty(`--color-${tokenName}-${s}`));
    return;
  }

  const lightAnchor = isDark ? '#ffffff' : '#ffffff';
  const darkAnchor = '#050816';
  const scale: Record<typeof shades[number], string> = {
    '50': mixHex(baseHex, lightAnchor, 0.08),
    '100': mixHex(baseHex, lightAnchor, 0.16),
    '200': mixHex(baseHex, lightAnchor, 0.30),
    '300': mixHex(baseHex, lightAnchor, 0.50),
    '400': mixHex(baseHex, lightAnchor, 0.72),
    '500': isDark ? baseHex : mixHex(baseHex, lightAnchor, 0.86),
    '600': isDark ? mixHex(baseHex, darkAnchor, 0.88) : baseHex,
    '700': mixHex(baseHex, darkAnchor, 0.76),
    '800': mixHex(baseHex, darkAnchor, 0.60),
    '900': mixHex(baseHex, darkAnchor, 0.44),
    '950': mixHex(baseHex, darkAnchor, 0.25),
  };

  shades.forEach((s) => {
    root.style.setProperty(`--color-${tokenName}-${s}`, scale[s]);
  });
}

function setToggleAttr(root: HTMLElement, attr: string, active: boolean) {
  if (active) {
    root.setAttribute(attr, 'true');
  } else {
    root.removeAttribute(attr);
  }
}

export function applyCustomSiteTheme(mode: 'light' | 'dark', config: SiteThemeColorsConfig) {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const defaults = mode === 'dark' ? DEFAULT_DARK_PALETTE : DEFAULT_LIGHT_PALETTE;
  const palette = sanitizePalette(mode === 'dark' ? config.dark : config.light, defaults);

  // 1. Primary & Secondary scales (override Tailwind v4 --color-blue-* / --color-indigo-*)
  setOrClearScale(root, 'blue', palette.primary, defaults.primary, mode === 'dark');
  setOrClearScale(root, 'indigo', palette.secondary, defaults.secondary, mode === 'dark');

  root.style.setProperty('--site-primary', palette.primary);
  root.style.setProperty('--site-secondary', palette.secondary);

  // 2. Primary Buttons
  const isBtnCustom =
    palette.buttonBg !== defaults.buttonBg || palette.buttonText !== defaults.buttonText;
  setToggleAttr(root, 'data-theme-btn-custom', isBtnCustom);
  root.style.setProperty('--site-btn-bg', palette.buttonBg);
  root.style.setProperty('--site-btn-hover', mixHex(palette.buttonBg, '#000000', 0.86));
  root.style.setProperty('--site-btn-text', palette.buttonText);

  // 3. Page Background
  const isBgCustom = palette.background !== defaults.background;
  setToggleAttr(root, 'data-theme-bg-custom', isBgCustom);
  root.style.setProperty('--site-bg', palette.background);

  // 4. Card / Modal Surface
  const isSurfaceCustom = palette.surface !== defaults.surface;
  setToggleAttr(root, 'data-theme-surface-custom', isSurfaceCustom);
  root.style.setProperty('--site-surface', palette.surface);

  // 5. Alt Surface (inputs, subtle panels)
  const isSurfaceAltCustom = palette.surfaceAlt !== defaults.surfaceAlt;
  setToggleAttr(root, 'data-theme-surface-alt-custom', isSurfaceAltCustom);
  root.style.setProperty('--site-surface-alt', palette.surfaceAlt);

  // 6. Header (with contrast-safe child tokens for light and dark headers)
  const isHeaderCustom =
    palette.headerBg !== defaults.headerBg || palette.headerText !== defaults.headerText;
  setToggleAttr(root, 'data-theme-header-custom', isHeaderCustom);

  const isLightHeader = getRelativeLuminance(palette.headerBg) > 0.42;
  const safeHeaderText =
    getContrastRatio(palette.headerText, palette.headerBg) >= 3.2
      ? palette.headerText
      : isLightHeader
      ? '#0f172a'
      : '#f8fafc';
  const headerToneAnchor = isLightHeader ? '#0f172a' : '#ffffff';
  const headerMuted = mixHex(safeHeaderText, palette.headerBg, 0.72);
  const headerBorder = isLightHeader
    ? mixHex(palette.border, palette.headerBg, 0.85)
    : mixHex(palette.headerBg, '#ffffff', 0.84);
  const headerChipBg = mixHex(palette.headerBg, headerToneAnchor, isLightHeader ? 0.94 : 0.89);
  const headerChipHoverBg = mixHex(palette.headerBg, headerToneAnchor, isLightHeader ? 0.88 : 0.82);
  const headerChipBorder = mixHex(palette.headerBg, headerToneAnchor, isLightHeader ? 0.84 : 0.78);
  const headerBadgeInk = pickContrastSafeAccent(palette.primary, palette.headerBg, isLightHeader);
  const headerBadgeBg = mixHex(palette.headerBg, headerBadgeInk, isLightHeader ? 0.9 : 0.86);
  const headerBadgeBorder = mixHex(palette.headerBg, headerBadgeInk, isLightHeader ? 0.76 : 0.72);
  const headerTabText = mixHex(safeHeaderText, palette.headerBg, 0.84);
  const headerActiveBg =
    getContrastRatio(palette.buttonBg, palette.headerBg) >= 1.4
      ? palette.buttonBg
      : pickContrastSafeAccent(palette.primary, palette.headerBg, isLightHeader);
  const headerActiveText =
    getContrastRatio(palette.buttonText, headerActiveBg) >= 3.2
      ? palette.buttonText
      : getRelativeLuminance(headerActiveBg) > 0.42
      ? '#0f172a'
      : '#ffffff';

  root.setAttribute('data-theme-header-tone', isLightHeader ? 'light' : 'dark');
  root.style.setProperty('--site-header-bg', palette.headerBg);
  root.style.setProperty('--site-header-text', safeHeaderText);
  root.style.setProperty('--site-header-muted', headerMuted);
  root.style.setProperty('--site-header-border', headerBorder);
  root.style.setProperty('--site-header-chip-bg', headerChipBg);
  root.style.setProperty('--site-header-chip-hover-bg', headerChipHoverBg);
  root.style.setProperty('--site-header-chip-border', headerChipBorder);
  root.style.setProperty('--site-header-chip-text', safeHeaderText);
  root.style.setProperty('--site-header-chip-muted', headerMuted);
  root.style.setProperty('--site-header-badge-bg', headerBadgeBg);
  root.style.setProperty('--site-header-badge-text', headerBadgeInk);
  root.style.setProperty('--site-header-badge-border', headerBadgeBorder);
  root.style.setProperty('--site-header-tab-text', headerTabText);
  root.style.setProperty('--site-header-tab-hover-bg', headerChipBg);
  root.style.setProperty('--site-header-active-bg', headerActiveBg);
  root.style.setProperty('--site-header-active-text', headerActiveText);

  // 7. Text Colors
  const isTextPrimaryCustom = palette.textPrimary !== defaults.textPrimary;
  const isTextSecondaryCustom = palette.textSecondary !== defaults.textSecondary;
  setToggleAttr(root, 'data-theme-text-custom', isTextPrimaryCustom || isTextSecondaryCustom);
  root.style.setProperty('--site-text', palette.textPrimary);
  root.style.setProperty('--site-text-muted', palette.textSecondary);

  // 8. Borders
  const isBorderCustom = palette.border !== defaults.border;
  setToggleAttr(root, 'data-theme-border-custom', isBorderCustom);
  root.style.setProperty('--site-border', palette.border);
}
