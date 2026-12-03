export type FontTargetKey = 'body' | 'brandTitle' | 'header' | 'bookTitle' | 'heading' | 'button' | 'input';

export type FontWeightOption = 'default' | '400' | '500' | '600' | '700' | '800';

export interface FontTargetSetting {
  fontFamily: string; // 'inherit' (except body) or font name like 'Cairo', 'Amiri', or customFontName
  weight: FontWeightOption;
  scale: number; // 0.85 to 1.35 (1 = 100%)
}

export interface SiteTypographyConfig {
  body: FontTargetSetting;
  brandTitle: FontTargetSetting;
  header: FontTargetSetting;
  bookTitle: FontTargetSetting;
  heading: FontTargetSetting;
  button: FontTargetSetting;
  input: FontTargetSetting;
  customFontName: string;
  customFontCssUrl: string;
}

export interface ArabicFontDefinition {
  family: string;
  label: string;
  category: 'modern' | 'editorial' | 'display';
  categoryLabel: string;
  googleSpec: string;
  sampleText: string;
  description: string;
}

export const ARABIC_FONTS_CATALOG: ArabicFontDefinition[] = [
  {
    family: 'Cairo',
    label: 'القاهرة (Cairo) — الافتراضي',
    category: 'modern',
    categoryLabel: 'حديث ومتوازن',
    googleSpec: 'Cairo:wght@400;500;600;700;800',
    sampleText: 'مكتبة ثانوية الفيصل الرقمية',
    description: 'خط حديث واضح ومريح للقراءة في العناوين والنصوص',
  },
  {
    family: 'Tajawal',
    label: 'تجول (Tajawal)',
    category: 'modern',
    categoryLabel: 'حديث ومتوازن',
    googleSpec: 'Tajawal:wght@400;500;700;800',
    sampleText: 'بوابة البحث والاستعارة المدرسية',
    description: 'هندسي ناعم وأنيق ومثالي لواجهات البوابات الحديثة',
  },
  {
    family: 'Almarai',
    label: 'المراعي (Almarai)',
    category: 'modern',
    categoryLabel: 'حديث ومتوازن',
    googleSpec: 'Almarai:wght@400;700;800',
    sampleText: 'فهرس الكتب والمراجع العلمية',
    description: 'واضح للغاية ومناسب للنصوص القصيرة والبطاقات',
  },
  {
    family: 'Readex Pro',
    label: 'ريدكس برو (Readex Pro)',
    category: 'modern',
    categoryLabel: 'حديث ومتوازن',
    googleSpec: 'Readex+Pro:wght@400;500;600;700',
    sampleText: 'تجربة قراءة عالية الوضوح',
    description: 'مصمم لسهولة المسح البصري السريع على الشاشات',
  },
  {
    family: 'IBM Plex Sans Arabic',
    label: 'آي بي إم بلكس عربي (IBM Plex Sans Arabic)',
    category: 'modern',
    categoryLabel: 'حديث ومتوازن',
    googleSpec: 'IBM+Plex+Sans+Arabic:wght@400;500;600;700',
    sampleText: 'نظام إدارة المكتبة المدرسية',
    description: 'طابع مؤسسي تقني منظم للأزرار ولوحات الإدارة',
  },
  {
    family: 'Alexandria',
    label: 'الإسكندرية (Alexandria)',
    category: 'modern',
    categoryLabel: 'حديث ومتوازن',
    googleSpec: 'Alexandria:wght@400;500;600;700;800',
    sampleText: 'القراءة مفتاح المعرفة والابتكار',
    description: 'خط شبابي مشرق وممتاز لعناوين الأقسام والأزرار',
  },
  {
    family: 'Noto Sans Arabic',
    label: 'نوتو سانس عربي (Noto Sans Arabic)',
    category: 'modern',
    categoryLabel: 'حديث ومتوازن',
    googleSpec: 'Noto+Sans+Arabic:wght@400;500;600;700;800',
    sampleText: 'مصادر التعلم والبحث الأكاديمي',
    description: 'توازن عالٍ في الأحرف العربية واللاتينية معاً',
  },
  {
    family: 'Rubik',
    label: 'روبيك (Rubik)',
    category: 'modern',
    categoryLabel: 'حديث ومتوازن',
    googleSpec: 'Rubik:wght@400;500;600;700;800',
    sampleText: 'تصفح أرفف المكتبة الرقمية',
    description: 'حواف مستديرة لطيفة تناسب الأزرار وحقول البحث',
  },
  {
    family: 'Changa',
    label: 'تشانجا (Changa)',
    category: 'modern',
    categoryLabel: 'حديث ومتوازن',
    googleSpec: 'Changa:wght@400;500;600;700;800',
    sampleText: 'معرض الكتب والإصدارات الجديدة',
    description: 'طابع هندسي حاد يمنح الهيدر حضوراً قوياً',
  },
  {
    family: 'El Messiri',
    label: 'المسيري (El Messiri)',
    category: 'modern',
    categoryLabel: 'حديث ومتوازن',
    googleSpec: 'El+Messiri:wght@400;500;600;700',
    sampleText: 'روائع الأدب والتاريخ العربي',
    description: 'يمزج بين العصرية واللمسة الأدبية الراقية للعناوين',
  },
  {
    family: 'Amiri',
    label: 'الأميري (Amiri)',
    category: 'editorial',
    categoryLabel: 'نسخي وتراثي',
    googleSpec: 'Amiri:wght@400;700',
    sampleText: 'البيان والتبيين في تراث الأدب العربي',
    description: 'خط نسخ مطبعي كلاسيكي مثالي لعناوين الكتب الأدبية',
  },
  {
    family: 'Noto Naskh Arabic',
    label: 'نوتو نسخ عربي (Noto Naskh Arabic)',
    category: 'editorial',
    categoryLabel: 'نسخي وتراثي',
    googleSpec: 'Noto+Naskh+Arabic:wght@400;500;600;700',
    sampleText: 'موسوعة المعارف الإسلامية والتاريخية',
    description: 'نسخي مقروء بوضوح ممتاز في عناوين الكتب الطويلة',
  },
  {
    family: 'Noto Kufi Arabic',
    label: 'نوتو كوفي عربي (Noto Kufi Arabic)',
    category: 'editorial',
    categoryLabel: 'نسخي وتراثي',
    googleSpec: 'Noto+Kufi+Arabic:wght@400;500;600;700;800',
    sampleText: 'ثانوية الفيصل — مركز مصادر التعلم',
    description: 'كوفي هندسي وقور يناسب الهيدر والعناوين الرسمية',
  },
  {
    family: 'Scheherazade New',
    label: 'شهرزاد (Scheherazade New)',
    category: 'editorial',
    categoryLabel: 'نسخي وتراثي',
    googleSpec: 'Scheherazade+New:wght@400;500;600;700',
    sampleText: 'حكايات التراث والعلوم الإنسانية',
    description: 'نسخ تقليدي عريق ومريح لعناوين الكتب التراثية',
  },
  {
    family: 'Lateef',
    label: 'لطيف (Lateef)',
    category: 'editorial',
    categoryLabel: 'نسخي وتراثي',
    googleSpec: 'Lateef:wght@400;500;600;700;800',
    sampleText: 'ديوان الشعر العربي الفصيح',
    description: 'خط نسخ انسيابي خفيف مستلهم من الخط الباكستاني/العربي',
  },
  {
    family: 'Aref Ruqaa',
    label: 'عارف رقعة (Aref Ruqaa)',
    category: 'display',
    categoryLabel: 'عناوين وزخرفي',
    googleSpec: 'Aref+Ruqaa:wght@400;700',
    sampleText: 'مكتبة ثانوية الفيصل',
    description: 'خط رقعة عربي مميز يمنح العناوين أو الهيدر طابعاً فنياً',
  },
  {
    family: 'Rakkas',
    label: 'رقّاص (Rakkas)',
    category: 'display',
    categoryLabel: 'عناوين وزخرفي',
    googleSpec: 'Rakkas&display=swap',
    sampleText: 'أسبوع القراءة الثقافي',
    description: 'عناوين رئيسية عريضة ولافتة للأنظار بأسلوب ملصقات الكتب',
  },
  {
    family: 'Lalezar',
    label: 'لاليزار (Lalezar)',
    category: 'display',
    categoryLabel: 'عناوين وزخرفي',
    googleSpec: 'Lalezar&display=swap',
    sampleText: 'اكتشف كتابك القادم',
    description: 'خط عناوين جريء وعريض للشعارات الترحيبية الكبيرة',
  },
  {
    family: 'Marhey',
    label: 'مرحي (Marhey)',
    category: 'display',
    categoryLabel: 'عناوين وزخرفي',
    googleSpec: 'Marhey:wght@400;500;600;700',
    sampleText: 'نادي القراءة الطلابي',
    description: 'عناوين مرنة وحيوية بأسلوب عصري مميز',
  },
];

export const DEFAULT_FONT_TARGET_BODY: FontTargetSetting = {
  fontFamily: 'Cairo',
  weight: 'default',
  scale: 1,
};

export const DEFAULT_FONT_TARGET_INHERIT: FontTargetSetting = {
  fontFamily: 'inherit',
  weight: 'default',
  scale: 1,
};

export const DEFAULT_TYPOGRAPHY_CONFIG: SiteTypographyConfig = {
  body: { ...DEFAULT_FONT_TARGET_BODY },
  brandTitle: { ...DEFAULT_FONT_TARGET_INHERIT },
  header: { ...DEFAULT_FONT_TARGET_INHERIT },
  bookTitle: { ...DEFAULT_FONT_TARGET_INHERIT },
  heading: { ...DEFAULT_FONT_TARGET_INHERIT },
  button: { ...DEFAULT_FONT_TARGET_INHERIT },
  input: { ...DEFAULT_FONT_TARGET_INHERIT },
  customFontName: '',
  customFontCssUrl: '',
};

export interface TypographyPresetItem {
  id: string;
  label: string;
  description: string;
  config: Partial<SiteTypographyConfig>;
}

export const TYPOGRAPHY_PRESETS: TypographyPresetItem[] = [
  {
    id: 'classic-cairo',
    label: 'الفيصل الكلاسيكي (افتراضي)',
    description: 'خط القاهرة الموحد والمتوازن لجميع أجزاء الموقع',
    config: {
      body: { fontFamily: 'Cairo', weight: 'default', scale: 1 },
      brandTitle: { fontFamily: 'inherit', weight: 'default', scale: 1 },
      header: { fontFamily: 'inherit', weight: 'default', scale: 1 },
      bookTitle: { fontFamily: 'inherit', weight: 'default', scale: 1 },
      heading: { fontFamily: 'inherit', weight: 'default', scale: 1 },
      button: { fontFamily: 'inherit', weight: 'default', scale: 1 },
      input: { fontFamily: 'inherit', weight: 'default', scale: 1 },
    },
  },
  {
    id: 'heritage-library',
    label: 'المكتبة الأدبية التراثية',
    description: 'عناوين الكتب بخط الأميري النسخي، الشعار بالكوفي، والنصوص بتجول',
    config: {
      body: { fontFamily: 'Tajawal', weight: 'default', scale: 1 },
      brandTitle: { fontFamily: 'Noto Kufi Arabic', weight: '700', scale: 1.05 },
      header: { fontFamily: 'Tajawal', weight: '600', scale: 1 },
      bookTitle: { fontFamily: 'Amiri', weight: '700', scale: 1.1 },
      heading: { fontFamily: 'El Messiri', weight: '700', scale: 1.05 },
      button: { fontFamily: 'Tajawal', weight: '700', scale: 1 },
      input: { fontFamily: 'Tajawal', weight: 'default', scale: 1 },
    },
  },
  {
    id: 'academic-modern',
    label: 'الأكاديمي المؤسسي الحديث',
    description: 'IBM Plex للنصوص والأزرار، والإسكندرية للشعار وعناوين الكتب',
    config: {
      body: { fontFamily: 'IBM Plex Sans Arabic', weight: 'default', scale: 1 },
      brandTitle: { fontFamily: 'Alexandria', weight: '800', scale: 1.05 },
      header: { fontFamily: 'IBM Plex Sans Arabic', weight: '600', scale: 1 },
      bookTitle: { fontFamily: 'Alexandria', weight: '700', scale: 1.05 },
      heading: { fontFamily: 'Alexandria', weight: '800', scale: 1.05 },
      button: { fontFamily: 'IBM Plex Sans Arabic', weight: '600', scale: 1 },
      input: { fontFamily: 'IBM Plex Sans Arabic', weight: 'default', scale: 1 },
    },
  },
  {
    id: 'artistic-calligraphy',
    label: 'الخط العربي المميز',
    description: 'اسم «مكتبة ثانوية الفيصل» بخط الرقعة، الكتب بنوتو نسخ، والنصوص بالمراعي',
    config: {
      body: { fontFamily: 'Almarai', weight: 'default', scale: 1 },
      brandTitle: { fontFamily: 'Aref Ruqaa', weight: '700', scale: 1.15 },
      header: { fontFamily: 'Almarai', weight: '700', scale: 1 },
      bookTitle: { fontFamily: 'Noto Naskh Arabic', weight: '700', scale: 1.1 },
      heading: { fontFamily: 'El Messiri', weight: '700', scale: 1.1 },
      button: { fontFamily: 'Almarai', weight: '700', scale: 1 },
      input: { fontFamily: 'Almarai', weight: 'default', scale: 1 },
    },
  },
];

const SITE_TYPOGRAPHY_CACHE_KEY = 'faisal_site_typography';
export const SITE_TYPOGRAPHY_EVENT = 'faisal-site-typography-change';

const VALID_WEIGHTS = new Set<FontWeightOption>(['default', '400', '500', '600', '700', '800']);

export function sanitizeFontFamilyName(raw: unknown, fallback = 'inherit'): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw
    .trim()
    .replace(/['";:{}\\/<>()]/g, '')
    .replace(/\s+/g, ' ')
    .slice(0, 80);
  if (!cleaned) return fallback;
  if (cleaned === 'inherit') return fallback === 'Cairo' ? 'Cairo' : 'inherit';
  if (!/^[\p{L}\p{N}\s\-_]+$/u.test(cleaned)) return fallback;
  return cleaned;
}

export function sanitizeGoogleFontCssUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return '';
    if (parsed.hostname !== 'fonts.googleapis.com') return '';
    if (!parsed.pathname.startsWith('/css')) return '';
    return parsed.toString();
  } catch {
    return '';
  }
}

export function sanitizeFontWeight(raw: unknown): FontWeightOption {
  if (typeof raw === 'string' && VALID_WEIGHTS.has(raw as FontWeightOption)) {
    return raw as FontWeightOption;
  }
  return 'default';
}

export function sanitizeFontScale(raw: unknown): number {
  const num = typeof raw === 'number' ? raw : parseFloat(String(raw ?? 1));
  if (!Number.isFinite(num)) return 1;
  const clamped = Math.max(0.85, Math.min(1.35, Math.round(num * 20) / 20));
  return clamped;
}

function sanitizeTargetSetting(raw: unknown, isBody: boolean): FontTargetSetting {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const fallbackFamily = isBody ? 'Cairo' : 'inherit';
  return {
    fontFamily: sanitizeFontFamilyName(obj.fontFamily, fallbackFamily),
    weight: sanitizeFontWeight(obj.weight),
    scale: sanitizeFontScale(obj.scale),
  };
}

export function sanitizeTypographyConfig(raw: unknown): SiteTypographyConfig {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    body: sanitizeTargetSetting(obj.body, true),
    brandTitle: sanitizeTargetSetting(obj.brandTitle, false),
    header: sanitizeTargetSetting(obj.header, false),
    bookTitle: sanitizeTargetSetting(obj.bookTitle, false),
    heading: sanitizeTargetSetting(obj.heading, false),
    button: sanitizeTargetSetting(obj.button, false),
    input: sanitizeTargetSetting(obj.input, false),
    customFontName: sanitizeFontFamilyName(obj.customFontName, ''),
    customFontCssUrl: sanitizeGoogleFontCssUrl(obj.customFontCssUrl),
  };
}

export function parseTypographyConfigFromSettings(
  settings: Record<string, unknown> | null | undefined
): SiteTypographyConfig {
  const rawValue = settings?.site_typography_config;
  if (!rawValue) return sanitizeTypographyConfig(DEFAULT_TYPOGRAPHY_CONFIG);
  try {
    const parsed = typeof rawValue === 'string' ? JSON.parse(rawValue) : rawValue;
    return sanitizeTypographyConfig(parsed);
  } catch {
    return sanitizeTypographyConfig(DEFAULT_TYPOGRAPHY_CONFIG);
  }
}

export function saveTypographyConfigToCache(config: SiteTypographyConfig) {
  if (typeof window === 'undefined') return;
  try {
    const sanitized = sanitizeTypographyConfig(config);
    localStorage.setItem(SITE_TYPOGRAPHY_CACHE_KEY, JSON.stringify(sanitized));
    window.dispatchEvent(new CustomEvent<SiteTypographyConfig>(SITE_TYPOGRAPHY_EVENT, { detail: sanitized }));
  } catch {
    // Ignore storage write errors
  }
}

export function loadTypographyConfigFromCache(): SiteTypographyConfig {
  if (typeof window === 'undefined') {
    return sanitizeTypographyConfig(DEFAULT_TYPOGRAPHY_CONFIG);
  }
  try {
    const raw = localStorage.getItem(SITE_TYPOGRAPHY_CACHE_KEY);
    if (raw) {
      return sanitizeTypographyConfig(JSON.parse(raw));
    }
  } catch {
    // Ignore parse errors
  }
  return sanitizeTypographyConfig(DEFAULT_TYPOGRAPHY_CONFIG);
}

function buildFontStack(family: string): string {
  const safe = sanitizeFontFamilyName(family, 'Cairo');
  if (safe === 'Cairo' || safe === 'inherit') {
    return `'Cairo', 'Tajawal', sans-serif`;
  }
  return `'${safe}', 'Cairo', sans-serif`;
}

export function ensureCatalogPreviewFontsLoaded() {
  if (typeof document === 'undefined') return;
  const linkId = 'site-typography-catalog-preview-fonts';
  if (document.getElementById(linkId)) return;

  const specs = ARABIC_FONTS_CATALOG.filter((f) => f.family !== 'Cairo').map((f) => {
    const baseSpec = f.googleSpec.split('&')[0];
    return `family=${baseSpec}`;
  });
  const href = `https://fonts.googleapis.com/css2?${specs.join('&')}&display=swap`;
  const link = document.createElement('link');
  link.id = linkId;
  link.rel = 'stylesheet';
  link.href = href;
  document.head.appendChild(link);
}

function syncActiveGoogleFonts(config: SiteTypographyConfig) {
  if (typeof document === 'undefined') return;

  const familiesNeeded = new Set<string>([
    config.body.fontFamily,
    config.brandTitle.fontFamily,
    config.header.fontFamily,
    config.bookTitle.fontFamily,
    config.heading.fontFamily,
    config.button.fontFamily,
    config.input.fontFamily,
  ]);

  const googleSpecs: string[] = [];
  ARABIC_FONTS_CATALOG.forEach((font) => {
    if (font.family !== 'Cairo' && familiesNeeded.has(font.family)) {
      googleSpecs.push(`family=${font.googleSpec.split('&')[0]}`);
    }
  });

  const dynamicLinkId = 'site-custom-google-fonts-link';
  let dynamicLink = document.getElementById(dynamicLinkId) as HTMLLinkElement | null;
  if (googleSpecs.length > 0) {
    const href = `https://fonts.googleapis.com/css2?${googleSpecs.join('&')}&display=swap`;
    if (!dynamicLink) {
      dynamicLink = document.createElement('link');
      dynamicLink.id = dynamicLinkId;
      dynamicLink.rel = 'stylesheet';
      document.head.appendChild(dynamicLink);
    }
    if (dynamicLink.href !== href) {
      dynamicLink.href = href;
    }
  } else if (dynamicLink) {
    dynamicLink.remove();
  }

  const customUrlLinkId = 'site-custom-font-url-link';
  let customUrlLink = document.getElementById(customUrlLinkId) as HTMLLinkElement | null;
  const safeCustomUrl = sanitizeGoogleFontCssUrl(config.customFontCssUrl);
  if (safeCustomUrl) {
    if (!customUrlLink) {
      customUrlLink = document.createElement('link');
      customUrlLink.id = customUrlLinkId;
      customUrlLink.rel = 'stylesheet';
      document.head.appendChild(customUrlLink);
    }
    if (customUrlLink.href !== safeCustomUrl) {
      customUrlLink.href = safeCustomUrl;
    }
  } else if (customUrlLink) {
    customUrlLink.remove();
  }
}

function setToggleAttr(root: HTMLElement, attr: string, active: boolean) {
  if (active) {
    root.setAttribute(attr, 'true');
  } else {
    root.removeAttribute(attr);
  }
}

export function applyCustomTypography(rawConfig: SiteTypographyConfig) {
  if (typeof document === 'undefined') return;
  const config = sanitizeTypographyConfig(rawConfig);
  syncActiveGoogleFonts(config);

  const root = document.documentElement;
  const bodyStack = buildFontStack(config.body.fontFamily);
  root.style.setProperty('--site-font-body', bodyStack);

  const isBodyFontCustom = config.body.fontFamily !== 'Cairo' || config.body.weight !== 'default';
  const isBodyScaleCustom = Math.abs(config.body.scale - 1) > 0.001;
  setToggleAttr(root, 'data-font-body-custom', isBodyFontCustom);
  setToggleAttr(root, 'data-font-body-weight-custom', config.body.weight !== 'default');
  setToggleAttr(root, 'data-font-body-scale-custom', isBodyScaleCustom);
  root.style.setProperty('--site-scale-body', String(config.body.scale));
  if (config.body.weight !== 'default') {
    root.style.setProperty('--site-weight-body', config.body.weight);
  } else {
    root.style.removeProperty('--site-weight-body');
  }

  const targets: Array<{
    key: Exclude<FontTargetKey, 'body'>;
    cssVar: string;
    weightVar: string;
    scaleVar: string;
    attr: string;
    scaleAttr: string;
  }> = [
    {
      key: 'brandTitle',
      cssVar: '--site-font-brand-title',
      weightVar: '--site-weight-brand-title',
      scaleVar: '--site-scale-brand-title',
      attr: 'data-font-brand-title-custom',
      scaleAttr: 'data-font-brand-title-scale-custom',
    },
    {
      key: 'header',
      cssVar: '--site-font-header',
      weightVar: '--site-weight-header',
      scaleVar: '--site-scale-header',
      attr: 'data-font-header-custom',
      scaleAttr: 'data-font-header-scale-custom',
    },
    {
      key: 'bookTitle',
      cssVar: '--site-font-book-title',
      weightVar: '--site-weight-book-title',
      scaleVar: '--site-scale-book-title',
      attr: 'data-font-book-title-custom',
      scaleAttr: 'data-font-book-title-scale-custom',
    },
    {
      key: 'heading',
      cssVar: '--site-font-heading',
      weightVar: '--site-weight-heading',
      scaleVar: '--site-scale-heading',
      attr: 'data-font-heading-custom',
      scaleAttr: 'data-font-heading-scale-custom',
    },
    {
      key: 'button',
      cssVar: '--site-font-button',
      weightVar: '--site-weight-button',
      scaleVar: '--site-scale-button',
      attr: 'data-font-button-custom',
      scaleAttr: 'data-font-button-scale-custom',
    },
    {
      key: 'input',
      cssVar: '--site-font-input',
      weightVar: '--site-weight-input',
      scaleVar: '--site-scale-input',
      attr: 'data-font-input-custom',
      scaleAttr: 'data-font-input-scale-custom',
    },
  ];

  targets.forEach((t) => {
    const targetCfg = config[t.key];
    const inheritFallback = t.key === 'brandTitle' ? 'var(--site-font-header)' : 'var(--site-font-body)';
    const resolvedStack =
      targetCfg.fontFamily === 'inherit' ? inheritFallback : buildFontStack(targetCfg.fontFamily);
    root.style.setProperty(t.cssVar, resolvedStack);

    const hasCustomFamily =
      targetCfg.fontFamily !== 'inherit' || (t.key !== 'brandTitle' && isBodyFontCustom);
    const hasCustomWeight = targetCfg.weight !== 'default';
    const hasCustomScale = Math.abs(targetCfg.scale - 1) > 0.001;

    setToggleAttr(root, t.attr, hasCustomFamily || hasCustomWeight);
    setToggleAttr(root, t.scaleAttr, hasCustomScale);
    root.style.setProperty(t.scaleVar, String(targetCfg.scale));

    if (hasCustomWeight) {
      root.style.setProperty(t.weightVar, targetCfg.weight);
    } else {
      root.style.removeProperty(t.weightVar);
    }
  });
}

export function getTargetDisplayFontStack(
  config: SiteTypographyConfig,
  target: FontTargetKey
): string {
  let family = config[target].fontFamily;
  if (family === 'inherit') {
    family =
      target === 'brandTitle' && config.header.fontFamily !== 'inherit'
        ? config.header.fontFamily
        : config.body.fontFamily;
  }
  return buildFontStack(family);
}
