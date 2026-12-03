import React, { useEffect, useRef, useState } from 'react';
import {
  Type,
  RotateCcw,
  Save,
  Eye,
  Sparkles,
  BookOpen,
  Search,
  Check,
  Sliders,
  Plus,
  AlertCircle,
  Shield,
  Layout,
  MousePointerClick,
  Heading,
  FileText,
} from 'lucide-react';
import {
  ARABIC_FONTS_CATALOG,
  DEFAULT_TYPOGRAPHY_CONFIG,
  DEFAULT_FONT_TARGET_BODY,
  DEFAULT_FONT_TARGET_INHERIT,
  FontTargetKey,
  FontTargetSetting,
  FontWeightOption,
  SiteTypographyConfig,
  TYPOGRAPHY_PRESETS,
  ensureCatalogPreviewFontsLoaded,
  getTargetDisplayFontStack,
  sanitizeFontFamilyName,
  sanitizeGoogleFontCssUrl,
} from '../utils/siteTypography';

interface TypographyCustomizerProps {
  config: SiteTypographyConfig;
  onChange: (next: SiteTypographyConfig) => void;
  livePreviewEnabled: boolean;
  onToggleLivePreview: (enabled: boolean) => void;
  onSaveAll: () => void;
  saving: boolean;
  autoSyncStatus?: 'idle' | 'syncing' | 'synced' | 'error';
}

interface TargetMeta {
  key: FontTargetKey;
  title: string;
  subtitle: string;
  sample: string;
  icon: React.ComponentType<{ className?: string }>;
}

const TARGET_ITEMS: TargetMeta[] = [
  {
    key: 'brandTitle',
    title: 'خط نص «مكتبة ثانوية الفيصل» لحاله',
    subtitle: 'يغيّر خط وحجم وسُمك اسم المكتبة «مكتبة ثانوية الفيصل» في الشريط العلوي فقط دون التأثير على باقي الهيدر',
    sample: 'مكتبة ثانوية الفيصل',
    icon: Sparkles,
  },
  {
    key: 'header',
    title: 'خط الهيدر والشريط العلوي',
    subtitle: 'الوصف الفرعي وأزرار التبويبات ومعلومات الحساب في الشريط العلوي',
    sample: 'إدارة الفهرسة، مراجعة طلبات الاستعارة',
    icon: Layout,
  },
  {
    key: 'bookTitle',
    title: 'خط عناوين الكتب',
    subtitle: 'عناوين الكتب في البطاقات، القائمة المختصرة، المفضلة، ونافذة التفاصيل',
    sample: 'تاريخ الأدب العربي والعلوم الإنسانية',
    icon: BookOpen,
  },
  {
    key: 'heading',
    title: 'خط العناوين الرئيسية والأقسام',
    subtitle: 'عناوين الترحيب الكبيرة، عناوين النوافذ، ورؤوس الأقسام',
    sample: 'ابحث في مكتبة ثانوية الفيصل',
    icon: Heading,
  },
  {
    key: 'body',
    title: 'الخط الأساسي للنصوص والوصف',
    subtitle: 'الخط العام للفقرات، أسماء المؤلفين، والتفاصيل في كافة الصفحات',
    sample: 'اكتشف الكتب المتاحة ومواقع الرفوف وتفاصيل الاستعارة بسهولة.',
    icon: FileText,
  },
  {
    key: 'button',
    title: 'خط الأزرار والتبويبات',
    subtitle: 'أزرار الاستعارة، الحفظ، الفلاتر، والتنقل التفاعلية',
    sample: 'طلب استعارة الآن · تصفح الكتب',
    icon: MousePointerClick,
  },
  {
    key: 'input',
    title: 'خط حقول البحث والإدخال',
    subtitle: 'صندوق البحث الرئيسي، قوائم الاختيار، وحقول النماذج',
    sample: 'ابحث باسم الكتاب أو المؤلف أو رقم الرف...',
    icon: Search,
  },
];

const WEIGHT_OPTIONS: Array<{ value: FontWeightOption; label: string }> = [
  { value: 'default', label: 'الوزن الافتراضي للعنصر' },
  { value: '400', label: 'عادي (400)' },
  { value: '500', label: 'متوسط (500)' },
  { value: '600', label: 'شبه عريض (600)' },
  { value: '700', label: 'عريض (700)' },
  { value: '800', label: 'سميك جداً (800)' },
];

const SCALE_OPTIONS: Array<{ value: number; label: string }> = [
  { value: 0.9, label: '90% (أصغر)' },
  { value: 0.95, label: '95%' },
  { value: 1, label: '100% (الافتراضي)' },
  { value: 1.05, label: '105%' },
  { value: 1.1, label: '110% (أوضح)' },
  { value: 1.15, label: '115%' },
  { value: 1.25, label: '125% (كبير)' },
];

export const TypographyCustomizer: React.FC<TypographyCustomizerProps> = ({
  config,
  onChange,
  livePreviewEnabled,
  onToggleLivePreview,
  onSaveAll,
  saving,
  autoSyncStatus = 'idle',
}) => {
  const [selectedTarget, setSelectedTarget] = useState<FontTargetKey>('brandTitle');
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'modern' | 'editorial' | 'display'>('all');
  const [customFontInput, setCustomFontInput] = useState(config.customFontName || '');
  const [customUrlInput, setCustomUrlInput] = useState(config.customFontCssUrl || '');
  const [customUrlError, setCustomUrlError] = useState<string | null>(null);
  const previewRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    ensureCatalogPreviewFontsLoaded();
  }, []);

  useEffect(() => {
    setCustomFontInput(config.customFontName || '');
    setCustomUrlInput(config.customFontCssUrl || '');
  }, [config.customFontName, config.customFontCssUrl]);

  useEffect(() => {
    const el = previewRef.current;
    if (!el) return;

    const resolveWeight = (w: FontWeightOption, fallback: string) => (w === 'default' ? fallback : w);

    el.style.setProperty('--typo-preview-body-font', getTargetDisplayFontStack(config, 'body'));
    el.style.setProperty('--typo-preview-body-weight', resolveWeight(config.body.weight, '400'));
    el.style.setProperty('--typo-preview-body-scale', String(config.body.scale));

    el.style.setProperty('--typo-preview-header-font', getTargetDisplayFontStack(config, 'header'));
    el.style.setProperty('--typo-preview-header-weight', resolveWeight(config.header.weight, '700'));
    el.style.setProperty('--typo-preview-header-scale', String(config.header.scale));

    el.style.setProperty('--typo-preview-brand-font', getTargetDisplayFontStack(config, 'brandTitle'));
    el.style.setProperty(
      '--typo-preview-brand-weight',
      resolveWeight(config.brandTitle.weight, resolveWeight(config.header.weight, '700'))
    );
    el.style.setProperty(
      '--typo-preview-brand-scale',
      String(Math.abs(config.brandTitle.scale - 1) > 0.001 ? config.brandTitle.scale : config.header.scale)
    );

    el.style.setProperty('--typo-preview-book-font', getTargetDisplayFontStack(config, 'bookTitle'));
    el.style.setProperty('--typo-preview-book-weight', resolveWeight(config.bookTitle.weight, '700'));
    el.style.setProperty('--typo-preview-book-scale', String(config.bookTitle.scale));

    el.style.setProperty('--typo-preview-heading-font', getTargetDisplayFontStack(config, 'heading'));
    el.style.setProperty('--typo-preview-heading-weight', resolveWeight(config.heading.weight, '800'));
    el.style.setProperty('--typo-preview-heading-scale', String(config.heading.scale));

    el.style.setProperty('--typo-preview-button-font', getTargetDisplayFontStack(config, 'button'));
    el.style.setProperty('--typo-preview-button-weight', resolveWeight(config.button.weight, '700'));
    el.style.setProperty('--typo-preview-button-scale', String(config.button.scale));

    el.style.setProperty('--typo-preview-input-font', getTargetDisplayFontStack(config, 'input'));
    el.style.setProperty('--typo-preview-input-weight', resolveWeight(config.input.weight, '500'));
    el.style.setProperty('--typo-preview-input-scale', String(config.input.scale));
  }, [config]);

  const activeTargetMeta = TARGET_ITEMS.find((t) => t.key === selectedTarget) || TARGET_ITEMS[0];
  const activeTargetSetting = config[selectedTarget];

  const updateTarget = (key: FontTargetKey, partial: Partial<FontTargetSetting>) => {
    onChange({
      ...config,
      [key]: {
        ...config[key],
        ...partial,
      },
    });
  };

  const resetSingleTarget = (key: FontTargetKey) => {
    onChange({
      ...config,
      [key]: key === 'body' ? { ...DEFAULT_FONT_TARGET_BODY } : { ...DEFAULT_FONT_TARGET_INHERIT },
    });
  };

  const handleApplyPreset = (presetConfig: Partial<SiteTypographyConfig>) => {
    onChange({
      ...config,
      body: presetConfig.body ? { ...presetConfig.body } : { ...DEFAULT_FONT_TARGET_BODY },
      brandTitle: presetConfig.brandTitle ? { ...presetConfig.brandTitle } : { ...DEFAULT_FONT_TARGET_INHERIT },
      header: presetConfig.header ? { ...presetConfig.header } : { ...DEFAULT_FONT_TARGET_INHERIT },
      bookTitle: presetConfig.bookTitle ? { ...presetConfig.bookTitle } : { ...DEFAULT_FONT_TARGET_INHERIT },
      heading: presetConfig.heading ? { ...presetConfig.heading } : { ...DEFAULT_FONT_TARGET_INHERIT },
      button: presetConfig.button ? { ...presetConfig.button } : { ...DEFAULT_FONT_TARGET_INHERIT },
      input: presetConfig.input ? { ...presetConfig.input } : { ...DEFAULT_FONT_TARGET_INHERIT },
    });
  };

  const handleApplyCustomFont = () => {
    setCustomUrlError(null);
    const cleanedName = sanitizeFontFamilyName(customFontInput, '');
    if (!cleanedName) {
      setCustomUrlError('يرجى كتابة اسم الخط بشكل صحيح (أحرف وأرقام ومسافات فقط).');
      return;
    }

    const trimmedUrl = customUrlInput.trim();
    let cleanedUrl = '';
    if (trimmedUrl) {
      cleanedUrl = sanitizeGoogleFontCssUrl(trimmedUrl);
      if (!cleanedUrl) {
        setCustomUrlError('الرابط غير مدعوم. يُسمح فقط بروابط Google Fonts الآمنة (https://fonts.googleapis.com/css2?...).');
        return;
      }
    }

    onChange({
      ...config,
      customFontName: cleanedName,
      customFontCssUrl: cleanedUrl,
      [selectedTarget]: {
        ...config[selectedTarget],
        fontFamily: cleanedName,
      },
    });
  };

  const filteredFonts = ARABIC_FONTS_CATALOG.filter(
    (font) => categoryFilter === 'all' || font.category === categoryFilter
  );

  const getTargetDisplayLabel = (key: FontTargetKey): string => {
    const fam = config[key].fontFamily;
    if (fam === 'inherit') {
      if (key === 'brandTitle' && config.header.fontFamily !== 'inherit') {
        return `يتبع خط الهيدر (${config.header.fontFamily})`;
      }
      return `يتبع الخط الأساسي (${config.body.fontFamily})`;
    }
    return fam;
  };

  return (
    <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-sm space-y-6">
      {/* Header */}
      <div className="border-b border-slate-100 dark:border-slate-800 pb-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2 flex-wrap">
            <Type className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span>استوديو تخصيص خطوط الموقع لكل عنصر</span>
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            اختر خطوطاً مستقلة للهيدر، عناوين الكتب، العناوين الرئيسية، النصوص، الأزرار، وحقول البحث مع ضبط الوزن والحجم.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <button
            type="button"
            onClick={() => onChange({ ...DEFAULT_TYPOGRAPHY_CONFIG })}
            className="px-3 py-2 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 transition flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>استعادة الخط الافتراضي</span>
          </button>

          <button
            type="button"
            onClick={onSaveAll}
            disabled={saving}
            className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'جارٍ الحفظ...' : 'حفظ وتطبيق الخطوط'}</span>
          </button>
        </div>
      </div>

      {/* Live preview bar + scope notice */}
      <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300 flex items-start sm:items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2 flex-wrap">
          <Shield className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
          <span>
            تُطبَّق الخطوط على جميع المستخدمين (الزوار والطلاب والمشرفين)، بينما تبقى أرقام التصنيف والباركود بالخط الرقمي الأحادي للحفاظ على وضوحها.
          </span>
          {autoSyncStatus === 'syncing' && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 font-bold text-[11px]">
              جارٍ التعميم لجميع المستخدمين...
            </span>
          )}
          {autoSyncStatus === 'synced' && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 font-bold text-[11px]">
              <Check className="w-3 h-3" />
              مُعمَّم ومُحفوظ للجميع
            </span>
          )}
          {autoSyncStatus === 'error' && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 font-bold text-[11px]">
              تعذر الحفظ التلقائي — اضغط «حفظ وتطبيق الخطوط»
            </span>
          )}
        </div>

        <label className="flex items-center gap-2 cursor-pointer select-none font-bold text-slate-800 dark:text-slate-100 shrink-0">
          <input
            type="checkbox"
            checked={livePreviewEnabled}
            onChange={(e) => onToggleLivePreview(e.target.checked)}
            className="w-4 h-4 rounded accent-blue-600 cursor-pointer"
          />
          <Eye className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
          <span>معاينة حية على الموقع أثناء التعديل</span>
        </label>
      </div>

      {/* Presets */}
      <div className="bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-2xl p-4 space-y-2.5">
        <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200">
          <Sparkles className="w-4 h-4 text-amber-500" />
          <span>تشكيلات خطوط جاهزة بنقرة واحدة:</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {TYPOGRAPHY_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => handleApplyPreset(preset.config)}
              className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-blue-500 text-right transition cursor-pointer shadow-2xs space-y-1"
            >
              <strong className="block text-xs font-bold text-slate-900 dark:text-slate-100">
                {preset.label}
              </strong>
              <span className="block text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                {preset.description}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Live Mini Preview Box */}
      <div className="space-y-2">
        <div className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
          <Eye className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          <span>معاينة تفاعلية فورية لتنسيق الخطوط المختارة:</span>
        </div>

        <div
          ref={previewRef}
          className="typo-preview-shell rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 overflow-hidden shadow-xs"
        >
          {/* Mini Header */}
          <div className="typo-preview-header bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 py-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <img
                src="/logo.png"
                alt="شعار"
                className="w-8 h-8 object-contain rounded-lg bg-white p-0.5 border border-slate-200 shrink-0"
              />
              <div>
                <div className="typo-preview-header-title text-sm font-bold text-slate-900 dark:text-slate-100">
                  مكتبة ثانوية الفيصل
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  شريط التنقل العلوي — خط الهيدر
                </div>
              </div>
            </div>
            <button
              type="button"
              className="typo-preview-button bg-blue-600 text-white text-xs font-bold px-3.5 py-1.5 rounded-xl whitespace-nowrap shrink-0"
            >
              تسجيل الدخول
            </button>
          </div>

          {/* Mini Content */}
          <div className="p-4 sm:p-5 space-y-4">
            <div className="text-center space-y-2">
              <h4 className="typo-preview-heading text-lg font-extrabold text-slate-900 dark:text-slate-100">
                ابحث في مكتبة ثانوية الفيصل
              </h4>
              <p className="typo-preview-body text-xs text-slate-500 dark:text-slate-400">
                هذا النص يوضّح شكل الخط الأساسي للوصف والفقرات وتفاصيل المحتوى في الموقع.
              </p>
              <div className="max-w-md mx-auto">
                <input
                  type="text"
                  readOnly
                  value="ابحث بعنوان الكتاب، المؤلف، أو موقع الرف..."
                  aria-label="معاينة حقل البحث"
                  className="typo-preview-input w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2 text-xs text-slate-700 dark:text-slate-200 outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 space-y-2">
                <span className="typo-preview-body text-[11px] font-bold text-blue-600 dark:text-blue-400 block">
                  التاريخ والحضارة
                </span>
                <h5 className="typo-preview-book-title text-sm font-bold text-slate-900 dark:text-slate-100 leading-snug">
                  تاريخ المملكة العربية السعودية في مائة عام
                </h5>
                <p className="typo-preview-body text-xs text-slate-500 dark:text-slate-400">
                  المؤلف: د. عبدالله العثيمين · الرف: A-12
                </p>
                <div className="flex items-center justify-between pt-1">
                  <span className="font-mono text-[11px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/60 px-2 py-0.5 rounded-md border border-amber-200/70 dark:border-amber-800/60">
                    س ع ا 953
                  </span>
                  <button
                    type="button"
                    className="typo-preview-button bg-blue-600 text-white text-xs font-bold px-3 py-1.5 rounded-xl whitespace-nowrap"
                  >
                    استعارة الكتاب
                  </button>
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 space-y-2">
                <span className="typo-preview-body text-[11px] font-bold text-blue-600 dark:text-blue-400 block">
                  الأدب واللغة
                </span>
                <h5 className="typo-preview-book-title text-sm font-bold text-slate-900 dark:text-slate-100 leading-snug">
                  البيان والتبيين — الطبعة المحققة الكاملة
                </h5>
                <p className="typo-preview-body text-xs text-slate-500 dark:text-slate-400">
                  المؤلف: أبو عثمان الجاحظ · متوفر: 3 نسخ
                </p>
                <div className="flex items-center justify-between pt-1">
                  <span className="font-mono text-[11px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/60 px-2 py-0.5 rounded-md border border-amber-200/70 dark:border-amber-800/60">
                    ج ا ح 814
                  </span>
                  <button
                    type="button"
                    className="typo-preview-button bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 whitespace-nowrap"
                  >
                    التفاصيل
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Split Editor: Left/Right Targets & Font Picker */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Target Elements List */}
        <div className="lg:col-span-4 space-y-2">
          <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200 pb-1">
            1. اختر العنصر المراد تعديل خطه:
          </h4>
          {TARGET_ITEMS.map((item) => {
            const Icon = item.icon;
            const isSelected = selectedTarget === item.key;
            const targetCfg = config[item.key];
            const isCustomized =
              (item.key === 'body' ? targetCfg.fontFamily !== 'Cairo' : targetCfg.fontFamily !== 'inherit') ||
              targetCfg.weight !== 'default' ||
              Math.abs(targetCfg.scale - 1) > 0.001;

            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setSelectedTarget(item.key)}
                className={`w-full text-right p-3.5 rounded-2xl border transition cursor-pointer flex items-start justify-between gap-3 ${
                  isSelected
                    ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40 ring-2 ring-blue-500/25'
                    : 'border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <div
                    className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                      isSelected
                        ? 'bg-blue-600 text-white'
                        : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <strong className="block text-xs font-bold text-slate-900 dark:text-slate-100">
                      {item.title}
                    </strong>
                    <span className="block text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                      {getTargetDisplayLabel(item.key)}
                    </span>
                  </div>
                </div>
                {isCustomized && (
                  <span className="text-[10px] font-bold text-blue-700 dark:text-blue-300 shrink-0">
                    مخصص
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Active Target Editor */}
        <div className="lg:col-span-8 bg-slate-50/70 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700 rounded-2xl p-4 sm:p-5 space-y-5">
          {/* Active Target Header + Controls */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-700 pb-4">
            <div>
              <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                تخصيص: {activeTargetMeta.title}
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {activeTargetMeta.subtitle}
              </p>
            </div>
            <button
              type="button"
              onClick={() => resetSingleTarget(selectedTarget)}
              className="px-3 py-1.5 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>استعادة الافتراضي</span>
            </button>
          </div>

          {/* Weight & Scale Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">
                سُمك / وزن الخط (Weight)
              </label>
              <select
                value={activeTargetSetting.weight}
                onChange={(e) =>
                  updateTarget(selectedTarget, { weight: e.target.value as FontWeightOption })
                }
                className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-blue-500"
              >
                {WEIGHT_OPTIONS.map((w) => (
                  <option key={w.value} value={w.value}>
                    {w.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">
                نسبة تكبير / تصغير الحجم (Size Scale)
              </label>
              <select
                value={String(activeTargetSetting.scale)}
                onChange={(e) =>
                  updateTarget(selectedTarget, { scale: parseFloat(e.target.value) || 1 })
                }
                className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-blue-500"
              >
                {SCALE_OPTIONS.map((s) => (
                  <option key={s.value} value={String(s.value)}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Font Family Category Filter + Inherit option */}
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                2. اختر نوع الخط من المكتبة العربية:
              </span>
              <div className="flex items-center gap-1 bg-white dark:bg-slate-900 p-1 rounded-xl border border-slate-200 dark:border-slate-700 overflow-x-auto">
                {[
                  { id: 'all', label: 'الكل (19)' },
                  { id: 'modern', label: 'حديث وواضح' },
                  { id: 'editorial', label: 'نسخي وتراثي' },
                  { id: 'display', label: 'عناوين وزخرفي' },
                ].map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategoryFilter(cat.id as any)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap transition cursor-pointer ${
                      categoryFilter === cat.id
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Inherit Option for non-body targets */}
            {selectedTarget !== 'body' && (
              <button
                type="button"
                onClick={() => updateTarget(selectedTarget, { fontFamily: 'inherit' })}
                className={`w-full p-3 rounded-xl border text-right transition flex items-center justify-between gap-2 cursor-pointer ${
                  activeTargetSetting.fontFamily === 'inherit'
                    ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40'
                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-600'
                }`}
              >
                <div>
                  <strong className="text-xs font-bold text-slate-900 dark:text-slate-100 block">
                    {selectedTarget === 'brandTitle' && config.header.fontFamily !== 'inherit'
                      ? `اتباع خط الهيدر (${config.header.fontFamily})`
                      : `اتباع الخط الأساسي للموقع (${config.body.fontFamily})`}
                  </strong>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    {selectedTarget === 'brandTitle'
                      ? 'يرث اسم المكتبة خط الهيدر تلقائياً أو الخط الأساسي، ما لم تختر له خطاً مستقلاً'
                      : 'يرث هذا العنصر الخط الأساسي تلقائياً مع الحفاظ على وزنه وحجمه'}
                  </span>
                </div>
                {activeTargetSetting.fontFamily === 'inherit' && (
                  <span className="w-6 h-6 rounded-full bg-blue-600 text-white flex items-center justify-center shrink-0">
                    <Check className="w-3.5 h-3.5" />
                  </span>
                )}
              </button>
            )}

            {/* Fonts Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-96 overflow-y-auto pl-1">
              {filteredFonts.map((font) => {
                const isActive = activeTargetSetting.fontFamily === font.family;
                return (
                  <button
                    key={font.family}
                    type="button"
                    onClick={() => updateTarget(selectedTarget, { fontFamily: font.family })}
                    className={`p-3.5 rounded-xl border text-right transition cursor-pointer flex flex-col justify-between gap-2 ${
                      isActive
                        ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40 ring-2 ring-blue-500/20'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-blue-400 dark:hover:border-blue-600'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <strong className="block text-xs font-bold text-slate-900 dark:text-slate-100">
                          {font.label}
                        </strong>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400">
                          {font.categoryLabel} · {font.description}
                        </span>
                      </div>
                      {isActive && (
                        <span className="w-5 h-5 rounded-full bg-blue-600 text-white flex items-center justify-center shrink-0">
                          <Check className="w-3 h-3" />
                        </span>
                      )}
                    </div>

                    <div
                      data-font-sample={font.family}
                      className="text-sm font-bold text-slate-800 dark:text-slate-100 bg-slate-50 dark:bg-slate-800/70 rounded-lg px-3 py-2 border border-slate-200/70 dark:border-slate-700/70 truncate"
                    >
                      {activeTargetMeta.sample}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Custom Google Font Entry */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl p-4 space-y-3">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200">
              <Sliders className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>إضافة خط مخصص خارجي (اختياري)</span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              يمكنك إدخال اسم خط مثبت على الجهاز أو إرفاق رابط CSS من <span dir="ltr" className="font-mono">fonts.googleapis.com</span> وتطبيقه مباشرة على العنصر المحدد حالياً ({activeTargetMeta.title}).
            </p>

            {customUrlError && (
              <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{customUrlError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                  اسم عائلة الخط (Font Family)
                </label>
                <input
                  type="text"
                  dir="ltr"
                  value={customFontInput}
                  onChange={(e) => setCustomFontInput(e.target.value)}
                  placeholder="مثال: Harmattan أو Gulzar"
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-bold text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                  رابط Google Fonts CSS (اختياري)
                </label>
                <input
                  type="url"
                  dir="ltr"
                  value={customUrlInput}
                  onChange={(e) => setCustomUrlInput(e.target.value)}
                  placeholder="https://fonts.googleapis.com/css2?family=..."
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleApplyCustomFont}
                className="bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 dark:hover:bg-slate-600 text-white text-xs font-bold px-3.5 py-2 rounded-xl transition flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>تطبيق الخط المخصص على العنصر المحدد</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
