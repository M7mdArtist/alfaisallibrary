import React, { useRef } from 'react';
import {
  Tag,
  Sparkles,
  Sliders,
  Palette,
  Bookmark,
  Check,
  X,
  RefreshCw,
  Printer,
  HelpCircle,
  FolderPlus
} from 'lucide-react';
import { Book as BookType } from '../types';
import { getBookStickerCode } from '../utils/arabicSearch';

export interface SpineLabelData {
  number: string;            // خانة الرقم (مثل 106 أو 210 أو 813.4)
  letter1: string;           // خانة الحرف الأول
  letter2: string;           // خانة الحرف الثاني
  letter3: string;           // خانة الحرف الثالث
  isCustomDistinct: boolean; // هل هو كعب مخصص مختلف عن باقي كعوب المكتبة
  customStyle: string;       // standard, reference, novel, rare, youth, gifted, periodical, custom
  customPrefix: string;      // بادئة مميزة مثل [مرجع]، [نادر]، [روايات]، [ناشئة]
  colorTag: string;          // لون شريط تمييز الكعب
  customFreeText?: string;   // نص حر للكعب إذا أراد شكلاً غير رقم و3 حروف
}

export const SPINE_PRESETS = [
  {
    id: 'standard',
    name: 'كعب قياسي موحد',
    desc: 'النمط الافتراضي لكتب المكتبة العامة (رقم تصنيف + 3 حروف)',
    prefix: '',
    color: '#3b82f6', // blue
    badge: 'افتراضي'
  },
  {
    id: 'reference',
    name: 'قسم المراجع والمعاجم',
    desc: 'مخصص للقواميس والموسوعات (مطالعة داخلية فقط)',
    prefix: 'مرجع',
    color: '#7c3aed', // purple
    badge: 'مرجع'
  },
  {
    id: 'novel',
    name: 'ركن الروايات والقصص',
    desc: 'تمييز لوني جذاب لقصص الأدب والناشئة لسرعة الجرد والترتيب',
    prefix: 'روايات',
    color: '#e11d48', // rose / crimson
    badge: 'روايات'
  },
  {
    id: 'rare',
    name: 'مقتنيات ثمينة وكتب نادرة',
    desc: 'شريط ذهبي فاخر للكتب القيمة ومجموعات التكريم',
    prefix: 'نادر',
    color: '#d97706', // amber / gold
    badge: 'نادر'
  },
  {
    id: 'youth',
    name: 'ركن الناشئة واليافعين',
    desc: 'شريط زمردي حيوي لتبسيط الوصول لطلاب المراحل الأولى',
    prefix: 'ناشئة',
    color: '#16a34a', // emerald green
    badge: 'ناشئة'
  },
  {
    id: 'gifted',
    name: 'ركن الموهوبين والبحوث',
    desc: 'تمييز بحوث الطلبة والمشاريع العلمية والجوائز',
    prefix: 'موهوبين',
    color: '#0284c7', // sky / ocean
    badge: 'موهوبين'
  },
  {
    id: 'periodical',
    name: 'الدوريات والمجلات المدرسية',
    desc: 'مخصص للمجلات والصحف الدورية والأعداد الخاصة',
    prefix: 'دورية',
    color: '#0d9488', // teal
    badge: 'دورية'
  },
  {
    id: 'custom',
    name: 'كعب استثنائي مخصص',
    desc: 'تحديد حر بالكامل للبادئة واللون والترقيم',
    prefix: 'خاص',
    color: '#475569', // slate
    badge: 'مخصص'
  }
];

export const COLOR_PALETTE = [
  { name: 'أزرق كلاسيكي', hex: '#2563eb' },
  { name: 'أرجواني ملكي', hex: '#7c3aed' },
  { name: 'قرمزي / أحمر', hex: '#dc2626' },
  { name: 'عنبري / ذهبي', hex: '#d97706' },
  { name: 'زمردي / أخضر', hex: '#16a34a' },
  { name: 'تركوازي / مائي', hex: '#0891b2' },
  { name: 'وردي زاهي', hex: '#db2777' },
  { name: 'فحمي داكن', hex: '#0f172a' },
];

/**
 * Extracts author cutter initials and title initial (3 letters)
 */
export function generateCutterLetters(author: string, title: string): {
  letter1: string;
  letter2: string;
  letter3: string;
} {
  let l1 = '';
  let l2 = '';
  let l3 = '';

  // Clean author
  const cleanAuth = (author || '')
    .trim()
    .replace(/^د\.?\s*|^أ\.?\s*|^الشيخ\s*|^الإمام\s*/g, '')
    .replace(/[^ء-يa-zA-Z]/g, '');

  if (cleanAuth.length >= 2) {
    l1 = cleanAuth[0];
    l2 = cleanAuth[1];
  } else if (cleanAuth.length === 1) {
    l1 = cleanAuth[0];
    l2 = cleanAuth[0];
  }

  // Clean title (strip 'ال' from beginning)
  let cleanTitle = (title || '').trim();
  cleanTitle = cleanTitle.replace(/^ال(?=[ء-ي])/, '');
  const titleChars = cleanTitle.replace(/[^ء-يa-zA-Z]/g, '');
  if (titleChars.length > 0) {
    l3 = titleChars[0];
  }

  return { letter1: l1 || 'أ', letter2: l2 || 'ب', letter3: l3 || 'ج' };
}

export const extractSpineLetters = (title: string, author?: string) => generateCutterLetters(author || '', title);

/**
 * Parses raw spine code from book description or shelf location
 */
export function parseSpineCode(raw?: string | null, dewey?: string | null): SpineLabelData {
  const result: SpineLabelData = {
    number: '',
    letter1: '',
    letter2: '',
    letter3: '',
    isCustomDistinct: false,
    customStyle: 'standard',
    customPrefix: '',
    colorTag: '#2563eb',
    customFreeText: ''
  };

  let text = (raw || '').trim();

  // 1. If raw contains a "(ملصق: ...)" pattern or "ملصق الكعب: ...", extract that inner sticker value first!
  const bracketMatch = text.match(/\(ملصق:\s*([^)]+)\)/i);
  if (bracketMatch && bracketMatch[1]) {
    text = bracketMatch[1].trim();
  } else {
    const keywordMatch = text.match(/(?:ملصق الكعب|رمز الملصق|ملصق)\s*[:\-]?\s*([^|\-\n()]+)/i);
    if (keywordMatch && keywordMatch[1]) {
      text = keywordMatch[1].trim();
    }
  }

  // Check bracketed prefix like [مرجع] or [نادر]
  const prefixMatch = text.match(/^\[([^\]]+)\]\s*(.*)$/);
  if (prefixMatch) {
    result.isCustomDistinct = true;
    result.customPrefix = prefixMatch[1].trim();
    text = prefixMatch[2].trim();

    // Match preset if exists
    const matchingPreset = SPINE_PRESETS.find(p => p.prefix === result.customPrefix);
    if (matchingPreset) {
      result.customStyle = matchingPreset.id;
      result.colorTag = matchingPreset.color;
    } else {
      result.customStyle = 'custom';
    }
  }

  // Split into tokens
  const parts = text.split(/\s+/).filter(Boolean);

  // Find numerical part (e.g. 106 or 813.4 or 210 or 020)
  const numIndex = parts.findIndex(p => /^[\d]+(?:\.[\d]+)?$/.test(p));
  if (numIndex !== -1) {
    result.number = parts[numIndex];
    // Remaining parts are the letters (exclude punctuation like '-' or '.')
    const otherParts = parts.filter((_, idx) => idx !== numIndex);
    const validWordParts = otherParts.filter(p => /[ء-يa-zA-Z]/.test(p));
    const letterChars = otherParts.join('').replace(/[^ء-يa-zA-Z]/g, '');
    
    if (validWordParts.length >= 3) {
      result.letter1 = validWordParts[0].replace(/[^ء-يa-zA-Z]/g, '').slice(0, 2);
      result.letter2 = validWordParts[1].replace(/[^ء-يa-zA-Z]/g, '').slice(0, 2);
      result.letter3 = validWordParts[2].replace(/[^ء-يa-zA-Z]/g, '').slice(0, 2);
    } else if (letterChars.length >= 3) {
      result.letter1 = letterChars[0];
      result.letter2 = letterChars[1];
      result.letter3 = letterChars[2];
    } else if (letterChars.length === 2) {
      result.letter1 = letterChars[0];
      result.letter2 = letterChars[1];
    } else if (letterChars.length === 1) {
      result.letter1 = letterChars[0];
    }
  } else if (dewey && dewey.trim()) {
    result.number = dewey.trim();
  } else if (text) {
    // Free text custom
    result.isCustomDistinct = true;
    result.customStyle = 'custom';
    result.customFreeText = text;
  }

  if (!result.number && dewey) {
    result.number = dewey.trim();
  }

  return result;
}

/**
 * Formats SpineLabelData into single coherent string
 */
export function formatSpineCode(data: SpineLabelData): string {
  if (data.isCustomDistinct && data.customStyle === 'custom' && data.customFreeText?.trim()) {
    return data.customFreeText.trim();
  }

  const letters = [data.letter1.trim(), data.letter2.trim(), data.letter3.trim()]
    .filter(Boolean)
    .join(' ');

  let code = '';
  if (data.number.trim() && letters) {
    code = `${data.number.trim()} ${letters}`;
  } else if (data.number.trim()) {
    code = data.number.trim();
  } else if (letters) {
    code = letters;
  }

  if (data.isCustomDistinct && data.customPrefix?.trim()) {
    code = `[${data.customPrefix.trim()}] ${code}`.trim();
  }

  return code;
}

interface BookSpineInputProps {
  spineData: SpineLabelData;
  onChange: (data: SpineLabelData) => void;
  title?: string;
  author?: string;
  categoryName?: string;
  shelfLocation?: string;
  barcode?: string;
}

export const BookSpineInput: React.FC<BookSpineInputProps> = ({
  spineData,
  onChange,
  title = '',
  author = '',
  categoryName = 'عام',
  shelfLocation = 'المكتبة المدرسية',
  barcode = 'BOOK-123456'
}) => {
  const inputL1Ref = useRef<HTMLInputElement>(null);
  const inputL2Ref = useRef<HTMLInputElement>(null);
  const inputL3Ref = useRef<HTMLInputElement>(null);

  const formattedCode = formatSpineCode(spineData);

  const handleNumberChange = (val: string) => {
    onChange({ ...spineData, number: val });
  };

  const handleLetter1Change = (val: string) => {
    const clean = val.replace(/[^ء-يa-zA-Z]/g, '').slice(0, 2);
    onChange({ ...spineData, letter1: clean });
    if (clean && inputL2Ref.current) {
      inputL2Ref.current.focus();
    }
  };

  const handleLetter2Change = (val: string) => {
    const clean = val.replace(/[^ء-يa-zA-Z]/g, '').slice(0, 2);
    onChange({ ...spineData, letter2: clean });
    if (clean && inputL3Ref.current) {
      inputL3Ref.current.focus();
    }
  };

  const handleLetter3Change = (val: string) => {
    const clean = val.replace(/[^ء-يa-zA-Z]/g, '').slice(0, 2);
    onChange({ ...spineData, letter3: clean });
  };

  const handleLetterKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement>,
    currentBox: 1 | 2 | 3
  ) => {
    if (e.key === 'Backspace') {
      if (currentBox === 3 && !spineData.letter3 && inputL2Ref.current) {
        inputL2Ref.current.focus();
      } else if (currentBox === 2 && !spineData.letter2 && inputL1Ref.current) {
        inputL1Ref.current.focus();
      }
    }
  };

  const handleAutoCutter = () => {
    const { letter1, letter2, letter3 } = generateCutterLetters(author, title);
    onChange({
      ...spineData,
      letter1,
      letter2,
      letter3
    });
  };

  const handleApplyPreset = (preset: typeof SPINE_PRESETS[0]) => {
    if (preset.id === 'standard') {
      onChange({
        ...spineData,
        isCustomDistinct: false,
        customStyle: 'standard',
        customPrefix: '',
        colorTag: preset.color
      });
    } else {
      onChange({
        ...spineData,
        isCustomDistinct: true,
        customStyle: preset.id,
        customPrefix: preset.prefix,
        colorTag: preset.color
      });
    }
  };

  return (
    <div className="bg-slate-50 dark:bg-slate-900/70 border border-slate-200/90 dark:border-slate-700 rounded-2xl p-4 sm:p-5 space-y-4">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-slate-200/80 dark:border-slate-700/80 pb-3">
        <div className="flex items-center gap-2">
          <div
            className="w-8 h-8 rounded-xl text-white flex items-center justify-center shrink-0 shadow-xs transition-colors"
            style={{ backgroundColor: spineData.colorTag || '#2563eb' }}
          >
            <Bookmark className="w-4 h-4" />
          </div>
          <div>
            <h4 className="font-bold text-slate-900 dark:text-slate-100 text-xs sm:text-sm flex items-center gap-2">
              <span>ملصق وكعب الكتاب (Spine Call Label)</span>
              {spineData.isCustomDistinct && (
                <span
                  className="text-[10px] font-bold px-2 py-0.5 rounded-full text-white shadow-2xs"
                  style={{ backgroundColor: spineData.colorTag }}
                >
                  كعب مخصص ({spineData.customPrefix || 'مميز'})
                </span>
              )}
            </h4>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              خانة لرقم التصنيف + 3 خانات منفصلة للحروف، مع إمكانية إنشاء كعب مخصص مختلف عن باقي كعوب المكتبة.
            </p>
          </div>
        </div>

        {/* Quick Auto-generate from Author & Title */}
        <button
          type="button"
          onClick={handleAutoCutter}
          className="text-xs font-bold text-blue-700 dark:text-blue-300 bg-blue-100/70 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/70 px-3 py-1.5 rounded-xl transition flex items-center gap-1.5 cursor-pointer self-start sm:self-auto"
          title="توليد حروف كتر الثلاثة تلقائياً من اسم المؤلف وعنوان الكتاب"
        >
          <Sparkles className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
          <span>توليد الحروف تلقائياً</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left/Main Form Fields (8 cols) */}
        <div className="lg:col-span-7 space-y-4">
          {/* 1. Main Inputs: 1 Number Box + 3 Letter Boxes */}
          <div className="bg-white dark:bg-slate-900 p-3.5 sm:p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xs space-y-3">
            <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block">
              1. بيانات ملصق الكعب (خانة الرقم + 3 خانات للحروف):
            </span>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
              {/* Box 1: Number Box (خانة الرقم) */}
              <div className="sm:col-span-5">
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                  خانة الرقم (التصنيف / ديوي):
                </label>
                <div className="relative">
                  <input
                    type="text"
                    value={spineData.number}
                    onChange={(e) => handleNumberChange(e.target.value)}
                    placeholder="مثال: 106 أو 210"
                    className="w-full bg-slate-50 dark:bg-slate-800 border-2 border-slate-300 dark:border-slate-700 focus:border-blue-500 rounded-xl px-3 py-2 text-sm font-bold font-mono text-slate-900 dark:text-slate-100 outline-none transition text-center placeholder:text-slate-400 dark:placeholder:text-slate-500"
                  />
                  <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[10px] text-slate-400 font-mono">
                    #
                  </span>
                </div>
                <span className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5 block">
                  رقم ديوي العشري أو رقم القسم
                </span>
              </div>

              {/* Box 2: 3 Letter Boxes (3 خانات للحروف "كل حرف خانة") */}
              <div className="sm:col-span-7">
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                  3 خانات للحروف (كل حرف خانة مستقلة):
                </label>

                <div className="flex items-center gap-2">
                  {/* Letter 1 */}
                  <div className="flex-1 text-center">
                    <input
                      ref={inputL1Ref}
                      type="text"
                      maxLength={2}
                      value={spineData.letter1}
                      onChange={(e) => handleLetter1Change(e.target.value)}
                      onKeyDown={(e) => handleLetterKeyDown(e, 1)}
                      placeholder="ح 1"
                      className="w-full bg-slate-50 dark:bg-slate-800 border-2 border-slate-300 dark:border-slate-700 focus:border-blue-500 focus:bg-white dark:focus:bg-slate-900 rounded-xl py-2 text-base font-black text-slate-900 dark:text-slate-100 outline-none transition text-center font-mono shadow-2xs"
                    />
                    <span className="text-[9px] text-slate-400 dark:text-slate-500 mt-0.5 block truncate">
                      حرف 1 (المؤلف)
                    </span>
                  </div>

                  <span className="text-slate-300 dark:text-slate-600 font-bold text-lg select-none">-</span>

                  {/* Letter 2 */}
                  <div className="flex-1 text-center">
                    <input
                      ref={inputL2Ref}
                      type="text"
                      maxLength={2}
                      value={spineData.letter2}
                      onChange={(e) => handleLetter2Change(e.target.value)}
                      onKeyDown={(e) => handleLetterKeyDown(e, 2)}
                      placeholder="ح 2"
                      className="w-full bg-slate-50 dark:bg-slate-800 border-2 border-slate-300 dark:border-slate-700 focus:border-blue-500 focus:bg-white dark:focus:bg-slate-900 rounded-xl py-2 text-base font-black text-slate-900 dark:text-slate-100 outline-none transition text-center font-mono shadow-2xs"
                    />
                    <span className="text-[9px] text-slate-400 dark:text-slate-500 mt-0.5 block truncate">
                      حرف 2 (المؤلف)
                    </span>
                  </div>

                  <span className="text-slate-300 dark:text-slate-600 font-bold text-lg select-none">-</span>

                  {/* Letter 3 */}
                  <div className="flex-1 text-center">
                    <input
                      ref={inputL3Ref}
                      type="text"
                      maxLength={2}
                      value={spineData.letter3}
                      onChange={(e) => handleLetter3Change(e.target.value)}
                      onKeyDown={(e) => handleLetterKeyDown(e, 3)}
                      placeholder="ح 3"
                      className="w-full bg-slate-50 dark:bg-slate-800 border-2 border-slate-300 dark:border-slate-700 focus:border-blue-500 focus:bg-white dark:focus:bg-slate-900 rounded-xl py-2 text-base font-black text-slate-900 dark:text-slate-100 outline-none transition text-center font-mono shadow-2xs"
                    />
                    <span className="text-[9px] text-slate-400 dark:text-slate-500 mt-0.5 block truncate">
                      حرف 3 (العنوان)
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Combined preview snippet */}
            <div className="bg-slate-50 dark:bg-slate-800/70 p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-between text-xs">
              <span className="text-slate-600 dark:text-slate-300 font-medium text-[11px]">رمز الكعب المكتمل:</span>
              <span className="font-mono font-bold text-blue-900 dark:text-blue-200 bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-800/70 px-2.5 py-0.5 rounded-md shadow-2xs">
                {formattedCode || 'لم يتم إدخال كعب بعد'}
              </span>
            </div>
          </div>

          {/* 2. Distinctive Custom Spine Builder (إنشاء كعب جديد مختلف عن باقي الكعوب في المكتبة) */}
          <div className="bg-white dark:bg-slate-900 p-3.5 sm:p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xs space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <Sliders className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                <span>إنشاء وتخصيص كعب جديد مختلف عن باقي الكعوب في المكتبة:</span>
              </span>

              <label className="flex items-center gap-2 cursor-pointer select-none">
                <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  {spineData.isCustomDistinct ? 'كعب مخصص مفعّل' : 'تفعيل كعب مخصص'}
                </span>
                <input
                  type="checkbox"
                  checked={spineData.isCustomDistinct}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    onChange({
                      ...spineData,
                      isCustomDistinct: checked,
                      customStyle: checked ? (spineData.customStyle !== 'standard' ? spineData.customStyle : 'reference') : 'standard',
                      customPrefix: checked ? (spineData.customPrefix || 'مرجع') : '',
                      colorTag: checked ? (spineData.colorTag || '#7c3aed') : '#2563eb'
                    });
                  }}
                  className="w-4 h-4 accent-purple-600 rounded cursor-pointer"
                />
              </label>
            </div>

            {spineData.isCustomDistinct ? (
              <div className="space-y-3.5 pt-1 animate-in fade-in duration-200">
                {/* Presets Grid */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    اختر نمطاً مخصصاً مختلفاً (أو خصص نمطك الخاص):
                  </label>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {SPINE_PRESETS.filter(p => p.id !== 'standard').map((p) => {
                      const isSelected = spineData.customStyle === p.id;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => handleApplyPreset(p)}
                          className={`p-2 rounded-xl border text-right transition cursor-pointer flex flex-col justify-between ${
                            isSelected
                              ? 'bg-purple-50/70 dark:bg-purple-950/50 border-purple-500 ring-2 ring-purple-500/20'
                              : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700/70'
                          }`}
                        >
                          <div className="flex items-center justify-between mb-1">
                            <span
                              className="w-2.5 h-2.5 rounded-full"
                              style={{ backgroundColor: p.color }}
                            />
                            <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200">
                              [{p.prefix}]
                            </span>
                          </div>
                          <span className="text-[11px] font-bold text-slate-900 dark:text-slate-100 block truncate">
                            {p.name}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Custom Prefix & Color Picker */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-slate-100 dark:border-slate-800">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                      شارة وبادئة الكعب المخصصة:
                    </label>
                    <div className="flex items-center gap-1.5">
                      <span className="text-slate-400 font-bold text-sm">[</span>
                      <input
                        type="text"
                        value={spineData.customPrefix}
                        onChange={(e) =>
                          onChange({ ...spineData, customPrefix: e.target.value })
                        }
                        placeholder="مرجع / نادر / روايات..."
                        className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-900 dark:text-slate-100 outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-purple-500 placeholder:text-slate-400 dark:placeholder:text-slate-500"
                      />
                      <span className="text-slate-400 font-bold text-sm">]</span>
                    </div>
                    <span className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5 block">
                      ستظهر كترويسة بارزة في قمة ملصق الكعب
                    </span>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                      لون شريط التمييز على الرف:
                    </label>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {COLOR_PALETTE.map((c) => (
                        <button
                          key={c.hex}
                          type="button"
                          onClick={() => onChange({ ...spineData, colorTag: c.hex })}
                          className={`w-6 h-6 rounded-full border-2 transition cursor-pointer flex items-center justify-center ${
                            spineData.colorTag === c.hex
                              ? 'border-slate-900 dark:border-white scale-110 shadow-xs'
                              : 'border-white dark:border-slate-800 hover:scale-105'
                          }`}
                          style={{ backgroundColor: c.hex }}
                          title={c.name}
                        >
                          {spineData.colorTag === c.hex && (
                            <Check className="w-3 h-3 text-white" />
                          )}
                        </button>
                      ))}
                    </div>
                    <span className="text-[10px] text-slate-400 dark:text-slate-500 mt-1 block">
                      يميز هذا الكتاب بصرياً عن بعد بين كتب الرفوف
                    </span>
                  </div>
                </div>

                {/* Optional Free-form Call Number override */}
                {spineData.customStyle === 'custom' && (
                  <div className="pt-1 border-t border-slate-100 dark:border-slate-800">
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                      صيغة حرة استثنائية للكعب (اختياري - لتجاوز نمط الرقم والحروف):
                    </label>
                    <input
                      type="text"
                      value={spineData.customFreeText || ''}
                      onChange={(e) =>
                        onChange({ ...spineData, customFreeText: e.target.value })
                      }
                      placeholder="مثال: REF-2026-ARCHIVE أو روايات-م1-أحمد"
                      className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-mono text-slate-900 dark:text-slate-100 outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-purple-500 placeholder:text-slate-400 dark:placeholder:text-slate-500"
                    />
                  </div>
                )}
              </div>
            ) : (
              <p className="text-[11px] text-slate-400 dark:text-slate-500">
                هذا الكتاب يستخدم النمط القياسي المعتمد في المكتبة (كعب موحد). انقر على خانة الاختيار أعلاه لتمييزه بنمط كعب مختلف.
              </p>
            )}
          </div>
        </div>

        {/* Right Preview Column: Realistic Physical Book Spine (5 cols) */}
        <div className="lg:col-span-5 flex flex-col items-center justify-center space-y-2.5">
          <span className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5 self-center">
            <Tag className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            <span>معاينة حية لشكل كعب الكتاب في الرف:</span>
          </span>

          {/* Realistic Book Spine Rendering */}
          <div className="w-48 bg-gradient-to-b from-slate-900 via-slate-800 to-slate-950 rounded-lg shadow-xl p-2.5 text-white border-2 border-slate-700 relative overflow-hidden flex flex-col items-center">
            {/* Spine Distinctive Color Ribbon */}
            <div
              className="w-full h-3 rounded-xs mb-2 transition-colors shadow-xs"
              style={{
                backgroundColor: spineData.colorTag || '#2563eb'
              }}
            />

            {/* School / Library Small Header */}
            <span className="text-[8px] text-slate-400 uppercase tracking-wider block mb-1 font-bold text-center">
              المكتبة المدرسية
            </span>

            {/* Distinctive Badge if custom */}
            {spineData.isCustomDistinct && spineData.customPrefix && (
              <div
                className="px-2 py-0.5 rounded text-[10px] font-black text-white mb-2 shadow-xs text-center w-full"
                style={{ backgroundColor: spineData.colorTag }}
              >
                [{spineData.customPrefix}]
              </div>
            )}

            {/* Spine Label Sticker (The Physical Sticker on the book) */}
            <div className="w-full bg-white text-slate-900 rounded border-2 border-slate-900 p-2 shadow-md space-y-1.5 text-center">
              {/* Classification Number */}
              <div className="border-b border-dashed border-slate-300 pb-1">
                <span className="text-[8px] text-slate-400 block">التصنيف</span>
                <strong className="text-base font-black font-mono tracking-wider block text-slate-900">
                  {spineData.number || '---'}
                </strong>
              </div>

              {/* 3 Letters in 3 distinct boxes */}
              <div className="pt-0.5">
                <span className="text-[8px] text-slate-400 block mb-1">رمز المؤلف والعنوان</span>
                <div className="grid grid-cols-3 gap-1 px-1">
                  <div className="bg-slate-100 border border-slate-300 rounded py-1 font-black text-xs font-mono text-slate-900">
                    {spineData.letter1 || '—'}
                  </div>
                  <div className="bg-slate-100 border border-slate-300 rounded py-1 font-black text-xs font-mono text-slate-900">
                    {spineData.letter2 || '—'}
                  </div>
                  <div className="bg-slate-100 border border-slate-300 rounded py-1 font-black text-xs font-mono text-slate-900">
                    {spineData.letter3 || '—'}
                  </div>
                </div>
              </div>

              {/* Shelf location */}
              <div className="border-t border-slate-200 pt-1 text-[8px] text-slate-500 truncate">
                {shelfLocation || 'الرف الرئيسي'}
              </div>
            </div>

            {/* Book Title (Vertical or small preview on spine) */}
            <div className="mt-3 text-center px-1 w-full border-t border-slate-700/80 pt-2">
              <p className="text-[10px] font-bold text-slate-200 truncate" title={title}>
                {title || 'عنوان الكتاب'}
              </p>
              <p className="text-[9px] text-slate-400 truncate" title={author}>
                {author || 'المؤلف'}
              </p>
            </div>

            {/* Bottom Barcode Icon */}
            <div className="mt-2 text-[9px] font-mono text-slate-400 tracking-widest text-center">
              ||| |||| || |
            </div>
          </div>

          <span className="text-[10px] text-slate-400 text-center max-w-[200px]">
            هذا الملصق سيُطبع ويلصق بدقة على كعب الكتاب ويسهل العثور عليه.
          </span>
        </div>
      </div>
    </div>
  );
};

interface QuickSpineModalProps {
  book: BookType | null;
  isOpen: boolean;
  onClose: () => void;
  onSaveSpine: (bookId: number, spineData: SpineLabelData) => Promise<boolean>;
}

export const QuickSpineModal: React.FC<QuickSpineModalProps> = ({
  book,
  isOpen,
  onClose,
  onSaveSpine
}) => {
  const [spineData, setSpineData] = React.useState<SpineLabelData>(() => {
    const sticker = book ? getBookStickerCode(book) : null;
    return parseSpineCode(sticker || book?.shelf_location || book?.description, book?.dewey_code);
  });
  const [isSaving, setIsSaving] = React.useState(false);

  React.useEffect(() => {
    if (book) {
      const sticker = getBookStickerCode(book);
      setSpineData(
        parseSpineCode(sticker || book.shelf_location || book.description, book.dewey_code)
      );
    }
  }, [book]);

  if (!isOpen || !book) return null;

  const handleSave = async () => {
    setIsSaving(true);
    try {
      const ok = await onSaveSpine(book.id, spineData);
      if (ok) {
        onClose();
      }
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 dark:bg-slate-950/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl max-w-2xl w-full shadow-2xl overflow-hidden border border-slate-200 dark:border-slate-800 animate-in slide-in-from-bottom sm:slide-in-from-bottom-0 sm:zoom-in-95 duration-200 max-h-[92dvh] flex flex-col text-slate-900 dark:text-slate-100">
        <div className="sm:hidden flex justify-center pt-2.5 pb-1 bg-slate-900 dark:bg-slate-950 shrink-0">
          <span className="w-10 h-1.5 rounded-full bg-slate-700" />
        </div>
        {/* Header */}
        <div className="bg-slate-900 dark:bg-slate-950 text-white px-4 py-3 sm:p-5 flex items-center justify-between shrink-0 border-b border-slate-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
              <Bookmark className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold truncate">
                تعديل وتخصيص كعب الكتاب (Spine Label)
              </h3>
              <p className="text-xs text-slate-300 truncate max-w-md">
                الكتاب: {book.title} ({book.author})
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white w-10 h-10 sm:w-8 sm:h-8 flex items-center justify-center rounded-full hover:bg-white/10 text-base cursor-pointer shrink-0"
          >
            ✕
          </button>
        </div>

        {/* Content */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 overscroll-contain space-y-4">
          <BookSpineInput
            spineData={spineData}
            onChange={setSpineData}
            title={book.title}
            author={book.author}
            categoryName={book.category_name}
            shelfLocation={book.shelf_location}
            barcode={book.barcode}
          />
        </div>

        {/* Footer */}
        <div className="bg-slate-50 dark:bg-slate-800/70 px-4 sm:px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0 safe-bottom">
          <button
            type="button"
            onClick={onClose}
            className="text-xs text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-800 cursor-pointer font-bold min-h-[42px] sm:min-h-0"
          >
            إلغاء
          </button>

          <button
            type="button"
            disabled={isSaving}
            onClick={handleSave}
            className="bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs px-6 py-2.5 rounded-xl shadow-xs transition flex items-center gap-2 cursor-pointer disabled:opacity-50 min-h-[42px] sm:min-h-0"
          >
            {isSaving ? (
              <RefreshCw className="w-4 h-4 animate-spin" />
            ) : (
              <Check className="w-4 h-4" />
            )}
            <span>حفظ وتطبيق الكعب الجديد</span>
          </button>
        </div>
      </div>
    </div>
  );
};
