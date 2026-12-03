import React, { useEffect, useRef, useState } from 'react';
import {
  Sun,
  Moon,
  Palette,
  RotateCcw,
  Sparkles,
  Eye,
  Save,
  Shield,
  BookOpen,
  Search,
} from 'lucide-react';
import {
  ThemeColorPalette,
  DEFAULT_LIGHT_PALETTE,
  DEFAULT_DARK_PALETTE,
  LIGHT_THEME_PRESETS,
  DARK_THEME_PRESETS,
  normalizeHex,
} from '../utils/themeColors';

interface ThemeColorsCustomizerProps {
  lightPalette: ThemeColorPalette;
  darkPalette: ThemeColorPalette;
  onChangeLight: (palette: ThemeColorPalette) => void;
  onChangeDark: (palette: ThemeColorPalette) => void;
  livePreviewEnabled: boolean;
  onToggleLivePreview: (enabled: boolean) => void;
  onSaveAll: () => void;
  saving: boolean;
}

interface ColorFieldConfig {
  key: keyof ThemeColorPalette;
  label: string;
  hint: string;
}

const PRIMARY_FIELDS: ColorFieldConfig[] = [
  { key: 'primary', label: 'اللون الأساسي (Primary)', hint: 'الأيقونات النشطة، التبويبات المحددة، الروابط، والشارات' },
  { key: 'secondary', label: 'اللون الثانوي (Secondary)', hint: 'العناصر المساندة والتدرجات والشارات الفرعية' },
  { key: 'buttonBg', label: 'لون خلفية الأزرار الرئيسية', hint: 'أزرار الحفظ، الإعارة، الإرسال، والدخول' },
  { key: 'buttonText', label: 'لون نص الأزرار', hint: 'النص والأيقونات داخل الأزرار الرئيسية' },
];

const SURFACE_FIELDS: ColorFieldConfig[] = [
  { key: 'background', label: 'خلفية صفحات الموقع', hint: 'الخلفية العامة للصفحات في هذا الوضع' },
  { key: 'surface', label: 'خلفية البطاقات والنوافذ', hint: 'البطاقات، الجداول، والقوائم المنبثقة' },
  { key: 'surfaceAlt', label: 'خلفية الحقول والعناصر الداخلية', hint: 'صناديق البحث، حقول الإدخال، والألواح الجانبية' },
  { key: 'headerBg', label: 'خلفية الشريط العلوي', hint: 'شريط التنقل العلوي في البوابة ولوحة التحكم' },
  { key: 'headerText', label: 'لون نص الشريط العلوي', hint: 'عنوان المكتبة والوصف في الشريط العلوي' },
];

const TEXT_BORDER_FIELDS: ColorFieldConfig[] = [
  { key: 'textPrimary', label: 'لون النصوص الأساسية', hint: 'العناوين الرئيسية والنصوص المهمة' },
  { key: 'textSecondary', label: 'لون النصوص الفرعية', hint: 'الوصف التوضيحي والتفاصيل الثانوية' },
  { key: 'border', label: 'لون الحدود والفواصل', hint: 'إطارات البطاقات والفواصل والخطوط' },
];

export const ThemeColorsCustomizer: React.FC<ThemeColorsCustomizerProps> = ({
  lightPalette,
  darkPalette,
  onChangeLight,
  onChangeDark,
  livePreviewEnabled,
  onToggleLivePreview,
  onSaveAll,
  saving,
}) => {
  const [editingMode, setEditingMode] = useState<'light' | 'dark'>('light');
  const previewRef = useRef<HTMLDivElement>(null);

  const activePalette = editingMode === 'dark' ? darkPalette : lightPalette;
  const activeDefaults = editingMode === 'dark' ? DEFAULT_DARK_PALETTE : DEFAULT_LIGHT_PALETTE;
  const activePresets = editingMode === 'dark' ? DARK_THEME_PRESETS : LIGHT_THEME_PRESETS;
  const updateActivePalette = editingMode === 'dark' ? onChangeDark : onChangeLight;

  useEffect(() => {
    const el = previewRef.current;
    if (!el) return;
    el.style.setProperty('--preview-bg', activePalette.background);
    el.style.setProperty('--preview-surface', activePalette.surface);
    el.style.setProperty('--preview-surface-alt', activePalette.surfaceAlt);
    el.style.setProperty('--preview-header-bg', activePalette.headerBg);
    el.style.setProperty('--preview-header-text', activePalette.headerText);
    el.style.setProperty('--preview-btn-bg', activePalette.buttonBg);
    el.style.setProperty('--preview-btn-text', activePalette.buttonText);
    el.style.setProperty('--preview-primary', activePalette.primary);
    el.style.setProperty('--preview-secondary', activePalette.secondary);
    el.style.setProperty('--preview-text', activePalette.textPrimary);
    el.style.setProperty('--preview-text-muted', activePalette.textSecondary);
    el.style.setProperty('--preview-border', activePalette.border);
  }, [activePalette]);

  const handleFieldChange = (key: keyof ThemeColorPalette, value: string) => {
    updateActivePalette({
      ...activePalette,
      [key]: value,
    });
  };

  const handleHexBlur = (key: keyof ThemeColorPalette, value: string) => {
    updateActivePalette({
      ...activePalette,
      [key]: normalizeHex(value, activeDefaults[key]),
    });
  };

  const renderFieldCard = (field: ColorFieldConfig) => {
    const currentValue = activePalette[field.key];
    const defaultValue = activeDefaults[field.key];
    const isModified = currentValue.toLowerCase() !== defaultValue.toLowerCase();

    return (
      <div
        key={field.key}
        className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 rounded-2xl p-3.5 space-y-2.5"
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <label className="block text-xs font-bold text-slate-900 dark:text-slate-100">
              {field.label}
            </label>
            <span className="text-[10px] text-slate-500 dark:text-slate-400 block mt-0.5 leading-snug">
              {field.hint}
            </span>
          </div>
          {isModified && (
            <button
              type="button"
              onClick={() => handleFieldChange(field.key, defaultValue)}
              title="استعادة اللون الافتراضي لهذا العنصر"
              className="text-[10px] font-bold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/60 px-2 py-0.5 rounded-lg border border-blue-200 dark:border-blue-800 transition cursor-pointer shrink-0"
            >
              افتراضي
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <input
            type="color"
            value={normalizeHex(currentValue, defaultValue)}
            onChange={(e) => handleFieldChange(field.key, e.target.value)}
            aria-label={field.label}
            className="w-10 h-9 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 p-0.5 cursor-pointer shrink-0"
          />
          <input
            type="text"
            dir="ltr"
            value={currentValue}
            onChange={(e) => handleFieldChange(field.key, e.target.value)}
            onBlur={(e) => handleHexBlur(field.key, e.target.value)}
            placeholder={defaultValue}
            className="flex-1 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-2.5 py-2 text-xs font-mono font-bold text-slate-800 dark:text-slate-100 outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
      </div>
    );
  };

  return (
    <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-sm space-y-6">
      {/* Section Header */}
      <div className="border-b border-slate-100 dark:border-slate-800 pb-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2 flex-wrap">
            <Palette className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span>تخصيص ألوان الموقع بالكامل (الوضع الفاتح والوضع الداكن)</span>
            <span className="text-[10px] bg-indigo-100 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-300 font-bold px-2 py-0.5 rounded-full border border-indigo-200 dark:border-indigo-800">
              حصري للمشرف العام
            </span>
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            تحكم كامل في الألوان الأولية والثانوية والأزرار والخلفيات والنصوص والحدود بشكل مستقل لكلٍ من الوضع الفاتح والوضع الداكن.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <button
            type="button"
            onClick={() => updateActivePalette({ ...activeDefaults })}
            className="px-3 py-2 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 transition flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>استعادة افتراضي {editingMode === 'dark' ? 'الداكن' : 'الفاتح'}</span>
          </button>

          <button
            type="button"
            onClick={onSaveAll}
            disabled={saving}
            className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'جارٍ الحفظ...' : 'حفظ وتطبيق الألوان'}</span>
          </button>
        </div>
      </div>

      {/* Mode Exclusivity Notice */}
      <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300 flex items-start sm:items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2">
          <Shield className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
          <span>
            <strong>تنبيه الصلاحيات:</strong> ألوان <strong>الوضع الفاتح</strong> تُطبّق للجميع (الطلاب والزوار والمشرفين)، بينما <strong>الوضع الداكن</strong> محصور ومقتصر على حسابات المشرفين وأمناء المكتبة فقط.
          </span>
        </div>

        <label className="flex items-center gap-2 cursor-pointer select-none font-bold text-slate-800 dark:text-slate-100 shrink-0">
          <input
            type="checkbox"
            checked={livePreviewEnabled}
            onChange={(e) => onToggleLivePreview(e.target.checked)}
            className="w-4 h-4 rounded accent-blue-600 cursor-pointer"
          />
          <Eye className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
          <span>معاينة حية مباشرة أثناء التعديل</span>
        </label>
      </div>

      {/* Mode Switcher: Light vs Dark */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => setEditingMode('light')}
          className={`p-4 rounded-2xl border text-right transition flex items-center justify-between gap-3 cursor-pointer ${
            editingMode === 'light'
              ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40 ring-2 ring-blue-500/30'
              : 'border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <Sun className="w-5 h-5" />
            </div>
            <div>
              <strong className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 block">
                ألوان الوضع الفاتح (Light Mode)
              </strong>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                المظهر الأساسي لبوابة الطلاب، الزوار، والوضع الفاتح للإدارة
              </span>
            </div>
          </div>
          {editingMode === 'light' && (
            <span className="text-[10px] font-bold bg-blue-600 text-white px-2.5 py-1 rounded-full shrink-0">
              قيد التعديل
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setEditingMode('dark')}
          className={`p-4 rounded-2xl border text-right transition flex items-center justify-between gap-3 cursor-pointer ${
            editingMode === 'dark'
              ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/40 ring-2 ring-blue-500/30'
              : 'border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-slate-800 text-sky-300 flex items-center justify-center shrink-0">
              <Moon className="w-5 h-5" />
            </div>
            <div>
              <strong className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 block">
                ألوان الوضع الداكن (Dark Mode)
              </strong>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                محصور للمشرفين وأمناء المكتبة فقط عند تفعيل الوضع الليلي
              </span>
            </div>
          </div>
          {editingMode === 'dark' && (
            <span className="text-[10px] font-bold bg-blue-600 text-white px-2.5 py-1 rounded-full shrink-0">
              قيد التعديل
            </span>
          )}
        </button>
      </div>

      {/* Ready-made Presets Bar */}
      <div className="bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-2xl p-4 space-y-2.5">
        <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-200">
          <Sparkles className="w-4 h-4 text-amber-500" />
          <span>قوالب ألوان جاهزة ({editingMode === 'dark' ? 'الوضع الداكن' : 'الوضع الفاتح'}):</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {activePresets.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => updateActivePalette({ ...preset.palette })}
              className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-blue-500 text-xs font-bold text-slate-700 dark:text-slate-200 transition flex items-center gap-2 cursor-pointer shadow-2xs"
            >
              <span>{preset.label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Live Mini Preview Box */}
      <div className="space-y-2">
        <div className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
          <Eye className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          <span>نموذج معاينة فورية لـ {editingMode === 'dark' ? 'الوضع الداكن (المشرفين)' : 'الوضع الفاتح'}:</span>
        </div>

        <div
          ref={previewRef}
          className="theme-preview-shell rounded-2xl border overflow-hidden shadow-sm transition-colors"
        >
          {/* Mini Header */}
          <div className="theme-preview-header px-4 py-2.5 border-b flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <img
                src="/logo.png"
                alt="شعار"
                className="w-7 h-7 object-contain rounded-lg bg-white p-0.5 shrink-0"
              />
              <div>
                <div className="text-xs font-bold">مكتبة ثانوية الفيصل</div>
                <div className="text-[10px] opacity-75">معاينة تناسق الألوان المختارة</div>
              </div>
            </div>
            <button type="button" className="theme-preview-primary-btn text-[11px] font-bold px-3 py-1 rounded-lg">
              زر رئيسي
            </button>
          </div>

          {/* Mini Content */}
          <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="theme-preview-surface rounded-xl border p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>بطاقة كتاب نموذجية</span>
                </span>
                <span className="theme-preview-primary-badge text-[10px] font-bold px-2 py-0.5 rounded-full border">
                  لون أولي
                </span>
              </div>
              <p className="theme-preview-muted text-[11px] leading-relaxed">
                هذا النص الفرعي يوضح التباين مع خلفية البطاقة والنص الأساسي والحدود.
              </p>
              <div className="flex items-center justify-between pt-1">
                <span className="theme-preview-secondary-badge text-[10px] font-bold px-2 py-0.5 rounded-full border">
                  لون ثانوي
                </span>
                <button type="button" className="theme-preview-primary-btn text-[11px] font-bold px-3 py-1 rounded-lg">
                  طلب استعارة
                </button>
              </div>
            </div>

            <div className="theme-preview-surface rounded-xl border p-3.5 space-y-2.5">
              <div className="text-xs font-bold">حقول الإدخال والبحث</div>
              <div className="theme-preview-surface-alt rounded-lg border px-3 py-2 flex items-center gap-2 text-[11px]">
                <Search className="w-3.5 h-3.5 opacity-60" />
                <span className="theme-preview-muted">ابحث باسم الكتاب أو المؤلف...</span>
              </div>
              <p className="theme-preview-muted text-[10px]">
                تعكس الحقول والألواح الداخلية لون الخلفية البديلة وحدود الفواصل.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Group 1: Primary, Secondary & Buttons */}
      <div className="space-y-3">
        <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200 border-b border-slate-100 dark:border-slate-800 pb-2">
          1. الألوان الأساسية والأزرار
        </h4>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {PRIMARY_FIELDS.map(renderFieldCard)}
        </div>
      </div>

      {/* Group 2: Backgrounds & Header */}
      <div className="space-y-3">
        <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200 border-b border-slate-100 dark:border-slate-800 pb-2">
          2. الخلفيات والبطاقات والشريط العلوي
        </h4>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {SURFACE_FIELDS.map(renderFieldCard)}
        </div>
      </div>

      {/* Group 3: Text & Borders */}
      <div className="space-y-3">
        <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200 border-b border-slate-100 dark:border-slate-800 pb-2">
          3. النصوص والحدود والفواصل
        </h4>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {TEXT_BORDER_FIELDS.map(renderFieldCard)}
        </div>
      </div>
    </div>
  );
};
