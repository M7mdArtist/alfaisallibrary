import React, { useState, useRef, useMemo } from 'react';
import { 
  FileSpreadsheet, 
  Upload, 
  Clipboard, 
  CheckCircle2, 
  AlertTriangle, 
  X, 
  Layers, 
  Sparkles,
  Check,
  PlusCircle,
  HelpCircle,
  RefreshCw,
  Info
} from 'lucide-react';
import { Book as BookType, Category } from '../types';
import { extractSpineLetters } from './BookSpineEditor';

interface GoogleSheetsImporterModalProps {
  isOpen: boolean;
  onClose: () => void;
  categories: Category[];
  onBulkImport: (
    books: Partial<BookType>[],
    onProgress?: (current: number, total: number) => void
  ) => Promise<{ success: boolean; count: number; message?: string }>;
  onRefreshCategories?: () => void;
}

interface ParsedBookRow {
  serial?: string;
  title: string;
  author?: string;
  columnNum: string;
  shelfLetter: string;
  letter1: string;
  letter2: string;
  letter3: string;
  letters: string[];
  numberCode: string;
  stickerCode: string;
  copies: number;
  isCopiesDefaulted: boolean;
  categoryRaw: string;
  categoryId?: number;
  categoryName: string;
  isNewCategory: boolean;
  shelfLocation: string;
  barcode: string;
  duplicateMergedCount?: number;
}

export const GoogleSheetsImporterModal: React.FC<GoogleSheetsImporterModalProps> = ({
  isOpen,
  onClose,
  categories,
  onBulkImport,
  onRefreshCategories,
}) => {
  const [activeTab, setActiveTab] = useState<'paste' | 'file'>('paste');
  const [pasteText, setPasteText] = useState('');
  const [fileName, setFileName] = useState<string | null>(null);
  const [parsedRows, setParsedRows] = useState<ParsedBookRow[]>([]);
  const [parseError, setParseError] = useState<string | null>(null);
  const [showFormatGuide, setShowFormatGuide] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [importProgress, setImportProgress] = useState<{ current: number; total: number } | null>(null);
  const [importResult, setImportResult] = useState<{ success: boolean; count: number; message?: string } | null>(null);
  const [selectedCategoryOverride, setSelectedCategoryOverride] = useState<string>('auto');

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Match raw category text (الصنف) to supervisor-defined categories
  // إذا كان الصنف موجوداً يتم تخطيه واستخدامه، وإذا كان جديداً يُنشأ كقسم جديد
  const matchCategory = (raw: string, fallback?: string): { id?: number; name: string; isExisting: boolean } => {
    let clean = (raw || '').trim();
    
    // حماية فائقة: إذا كان النص طويلاً جداً أو به كلمات كثيرة، فهو عنوان كتاب أو ملاحظة وليس اسماً لقسم
    if (clean.length > 35 || clean.split(/\s+/).length > 5) {
      clean = fallback?.trim() || '';
    }

    if (!clean) {
      if (fallback) {
        clean = fallback.trim();
      } else if (categories.length > 0) {
        const preferred = categories.find(c => c.name === 'المعارف العامة' || c.name === 'العلوم الدينية' || c.name === 'عام');
        if (preferred) return { id: preferred.id, name: preferred.name, isExisting: true };
        return { id: categories[0].id, name: categories[0].name, isExisting: true };
      } else {
        return { name: 'عام', isExisting: false };
      }
    }

    // بحث مطابق للاسم القائم في الأقسام
    const directMatch = categories.find(
      (c) => c.name.trim().toLowerCase() === clean.toLowerCase()
    );
    if (directMatch) {
      // الصنف موجود مسبقاً -> تخطى الإنشاء واستخدم هذا القسم
      return { id: directMatch.id, name: directMatch.name, isExisting: true };
    }

    // صنف جديد صالح
    return { name: clean, isExisting: false };
  };

  // استنتاج الصنف من تصنيف ديوي العشري (الأقسام العشرية الرئيسية)
  const inferCategoryFromDewey = (code: string): string => {
    const clean = (code || '').trim();
    if (!clean) return '';
    const num = parseFloat(clean);
    if (isNaN(num)) {
      if (clean.startsWith('2')) return 'العلوم الدينية';
      if (clean.startsWith('1')) return 'الفلسفة وعلم النفس';
      if (clean.startsWith('3')) return 'العلوم الاجتماعية';
      if (clean.startsWith('4')) return 'اللغة العربية واللغات';
      if (clean.startsWith('5')) return 'العلوم البحتة والطبيعية';
      if (clean.startsWith('6')) return 'العلوم التطبيقية والتقنية';
      if (clean.startsWith('7')) return 'الفنون والرياضة';
      if (clean.startsWith('8')) return 'الأدب والبلاغة';
      if (clean.startsWith('9')) return 'التاريخ والجغرافيا';
      if (clean.startsWith('0')) return 'المعارف العامة';
      return '';
    }

    if (num >= 200 && num < 300) return 'العلوم الدينية';
    if (num >= 100 && num < 200) return 'الفلسفة وعلم النفس';
    if (num >= 300 && num < 400) return 'العلوم الاجتماعية';
    if (num >= 400 && num < 500) return 'اللغة العربية واللغات';
    if (num >= 500 && num < 600) return 'العلوم البحتة والطبيعية';
    if (num >= 600 && num < 700) return 'العلوم التطبيقية والتقنية';
    if (num >= 700 && num < 800) return 'الفنون والرياضة';
    if (num >= 800 && num < 900) return 'الأدب والبلاغة';
    if (num >= 900 && num < 1000) return 'التاريخ والجغرافيا والتراجم';
    if (num >= 0 && num < 100) return 'المعارف العامة';
    return '';
  };

  // Parse table lines (supports TSV from copy/paste and CSV from downloaded file)
  const parseRawContent = (text: string) => {
    setParseError(null);
    setImportResult(null);

    const rawLines = text
      .split(/\r?\n/)
      .map(l => l.trim())
      .filter(l => l.length > 0);

    if (rawLines.length === 0) {
      setParsedRows([]);
      return;
    }

    // Detect delimiter from sample lines
    const sample = rawLines.slice(0, 10).join('\n');
    const tabCount = (sample.match(/\t/g) || []).length;
    const semicolonCount = (sample.match(/;/g) || []).length;
    const commaCount = (sample.match(/,/g) || []).length;
    const pipeCount = (sample.match(/\|/g) || []).length;

    let delimiter = '\t';
    if (tabCount >= 2) {
      delimiter = '\t';
    } else if (semicolonCount > commaCount && semicolonCount >= 2) {
      delimiter = ';';
    } else if (commaCount >= 2) {
      delimiter = ',';
    } else if (pipeCount >= 2) {
      delimiter = '|';
    } else if (tabCount > 0) {
      delimiter = '\t';
    }

    // Split line handling quotes
    const splitRow = (line: string): string[] => {
      if (delimiter === '\t') {
        return line.split('\t').map(c => c.trim().replace(/^["']|["']$/g, ''));
      }
      if (delimiter === '|') {
        return line.split('|').map(c => c.trim().replace(/^["']|["']$/g, ''));
      }
      const cols: string[] = [];
      let inQuote = false;
      let current = '';
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          inQuote = !inQuote;
        } else if (ch === delimiter && !inQuote) {
          cols.push(current.trim().replace(/^["']|["']$/g, ''));
          current = '';
        } else {
          current += ch;
        }
      }
      cols.push(current.trim().replace(/^["']|["']$/g, ''));
      return cols;
    };

    const detectedRows: ParsedBookRow[] = [];
    const usedBarcodes = new Set<string>();
    const dedupeMap = new Map<string, ParsedBookRow>();

    let detectedCatColIdx = -1;
    let detectedTitleColIdx = -1;
    let detectedAuthorColIdx = -1;
    let detectedCopiesColIdx = -1;
    let detectedColNumIdx = -1;
    let detectedShelfIdx = -1;
    let detectedNumberCodeIdx = -1;
    let detectedSerialIdx = -1;
    const detectedLetterIndices: number[] = [];
    let headerRowIndex = -1;

    // 1. كشف صف الترويسة الرئيسي (فقط في أول 4 أسطر لتفادي إفساد الفهرسة من أسطر الكتب الداخلية)
    for (let i = 0; i < Math.min(4, rawLines.length); i++) {
      const testCols = splitRow(rawLines[i]);
      const lineStr = testCols.join(' ').toLowerCase();
      const hasKeywords = 
        (lineStr.includes('عنوان') || lineStr.includes('كتاب') || lineStr.includes('title')) &&
        (lineStr.includes('عامود') || lineStr.includes('عمود') || lineStr.includes('الرف') || lineStr.includes('رف') || lineStr.includes('صنف') || lineStr.includes('تصنيف') || lineStr.includes('قسم') || lineStr.includes('نسخ') || lineStr.includes('س') || lineStr.includes('حرف') || lineStr.includes('رقم'));
      
      const firstIsPureNum = /^\d+$/.test(testCols[0]?.trim());
      if (hasKeywords && !firstIsPureNum) {
        headerRowIndex = i;
        testCols.forEach((colRaw, cIdx) => {
          const c = colRaw.toLowerCase().trim();
          // 1. Letters columns: 'حرف' or 'الحرف' (MUST be checked before shelf to prevent 'حرف' matching 'رف'!)
          if (c === 'حرف' || c === 'الحرف' || /^حرف\s*[123١٢٣]$/.test(c) || /^الحرف\s*[123١٢٣]$/.test(c) || c.includes('حروف') || c.includes('رمز الكعب')) {
            detectedLetterIndices.push(cIdx);
          } else if (
            (c.includes('الرف') || c.includes('حرف الرف') || c === 'رف' || c.startsWith('رف ') || c.startsWith('رف(')) &&
            !c.includes('معارف') &&
            c !== 'حرف' &&
            c !== 'الحرف' &&
            !c.startsWith('حرف') &&
            !c.startsWith('الحرف')
          ) {
            detectedShelfIdx = cIdx;
          } else if (c.includes('عنوان') || c.includes('اسم الكتاب') || c === 'كتاب' || c.includes('title') || (c.includes('اسم') && !c.includes('مؤلف') && !c.includes('صنف') && !c.includes('قسم'))) {
            detectedTitleColIdx = cIdx;
          } else if ((c.includes('مؤلف') || c.includes('author') || c.includes('الكاتب')) && !c.includes('كتاب')) {
            detectedAuthorColIdx = cIdx;
          } else if ((c.includes('صنف') || c.includes('قسم') || c.includes('تصنيف') || c.includes('التصنيف') || c.includes('المجال') || c.includes('category')) && !c.includes('ديوي') && !c.includes('رقم التصنيف')) {
            detectedCatColIdx = cIdx;
          } else if (c.includes('عامود') || c.includes('عمود') || c.includes('دولاب') || c.includes('خزانة')) {
            detectedColNumIdx = cIdx;
          } else if ((c === 'رقم' || c === 'الرقم' || c.includes('ديوي') || c.includes('رقم الكعب') || c.includes('رقم التصنيف') || c.includes('رقم الملصق')) && !c.includes('عامود') && !c.includes('تسلسل') && !c.includes('مسلسل') && !c.includes('نسخ')) {
            detectedNumberCodeIdx = cIdx;
          } else if ((c.includes('نسخ') || c.includes('نسخة') || c === 'عدد' || c.includes('عدد النسخ') || c.includes('كمية') || c.includes('الكمية') || c.includes('copies')) && !c.includes('رقم')) {
            detectedCopiesColIdx = cIdx;
          } else if (c === 'س' || c === 'م' || c === '#' || c === 'ت' || c.includes('تسلسل') || c.includes('مسلسل') || c === 'م.' || c === 'رقم م') {
            detectedSerialIdx = cIdx;
          }
        });
        break;
      }
    }

    // المعالجة الذكية لخلايا حروف الكعب المدمجة أو غير المسماة (مثل: حرف;;;):
    // إذا كان هناك عمود واحد فقط معنون بـ "حرف" ويوجد بعده عمود رقم الكعب بفارق 3 أعمدة
    if (detectedLetterIndices.length === 1 && detectedNumberCodeIdx !== -1 && detectedNumberCodeIdx > detectedLetterIndices[0]) {
      const startIdx = detectedLetterIndices[0];
      const gap = detectedNumberCodeIdx - startIdx;
      if (gap === 3) {
        // الأعمدة الثلاثة للكعب بين بداية الحرف ورقم الكعب (مثلاً: أعمدة 4، 5، 6)
        detectedLetterIndices.length = 0;
        detectedLetterIndices.push(startIdx, startIdx + 1, startIdx + 2);
      } else if (gap === 2) {
        detectedLetterIndices.length = 0;
        detectedLetterIndices.push(startIdx, startIdx + 1);
      }
    } else if (detectedLetterIndices.length === 0 && detectedShelfIdx !== -1 && detectedNumberCodeIdx !== -1) {
      const gap = detectedNumberCodeIdx - detectedShelfIdx;
      if (gap === 4) {
        // الأعمدة الثلاثة للكعب بين الرف ورقم الكعب
        detectedLetterIndices.push(detectedShelfIdx + 1, detectedShelfIdx + 2, detectedShelfIdx + 3);
      } else if (gap === 3) {
        detectedLetterIndices.push(detectedShelfIdx + 1, detectedShelfIdx + 2);
      }
    }

    // القسم النشط حالياً لتمريره للكتب المتتابعة (دعم الخلايا المدمجة Merged Cells وفواصل الأقسام)
    let activeSectionCategory = '';

    for (let index = 0; index < rawLines.length; index++) {
      if (index === headerRowIndex) continue;

      const cols = splitRow(rawLines[index]);
      if (cols.length === 0 || cols.every(c => !c.trim())) continue;

      const nonBlankCols = cols.filter(c => c.trim().length > 0);
      const firstText = (cols[0] || cols[1] || '').trim();
      
      // 2. كشف الفواصل بين الأقسام (مثل سطر بعنوان: "العلوم الدينية" أو "المعارف العامة" أو "قسم العلوم الدينية")
      const isKnownCategory = categories.some(cat => 
        firstText.toLowerCase() === cat.name.toLowerCase() ||
        (firstText.length < 25 && firstText.includes(cat.name))
      );
      const isSectionBanner = 
        nonBlankCols.length <= 3 && 
        (isKnownCategory || firstText.startsWith('قسم') || firstText.startsWith('صنف') || firstText.includes('العلوم الدينية') || firstText.includes('المعارف العامة') || firstText.startsWith('---') || firstText.startsWith('==='));

      if (isSectionBanner) {
        let sectionName = firstText.replace(/^(قسم|صنف|تصنيف|القسم|الصنف)\s*[:\-]?\s*/i, '').trim();
        const matched = categories.find(c => c.name.toLowerCase() === sectionName.toLowerCase() || sectionName.includes(c.name));
        if (matched) {
          activeSectionCategory = matched.name;
        } else if (sectionName.length > 0 && sectionName.length <= 35) {
          activeSectionCategory = sectionName;
        }
        continue; // سطر عنوان قسم فاصل وليس كتاباً، نتخطاه بعد تحديث القسم النشط
      }

      // 3. قراءة أعمدة الكتاب
      let title = '';
      let author = '';
      let columnNum = '';
      let shelfLetter = '';
      let letter1 = '';
      let letter2 = '';
      let letter3 = '';
      let numberCode = '';
      let rawCopies = '';
      let categoryRaw = '';
      let serial = '';

      if (headerRowIndex !== -1 && detectedTitleColIdx !== -1) {
        // تم كشف ترويسة الجدول: مطابقة الأعمدة حسب مواقع الترويسة المكتشفة
        if (detectedTitleColIdx !== -1 && cols[detectedTitleColIdx]) title = cols[detectedTitleColIdx];
        if (detectedSerialIdx !== -1 && cols[detectedSerialIdx]) serial = cols[detectedSerialIdx];
        if (detectedColNumIdx !== -1 && cols[detectedColNumIdx]) columnNum = cols[detectedColNumIdx];
        if (detectedShelfIdx !== -1 && cols[detectedShelfIdx]) shelfLetter = cols[detectedShelfIdx];
        
        // الحروف الثلاثة للكعب
        if (detectedLetterIndices.length >= 3) {
          letter1 = cols[detectedLetterIndices[0]] || '';
          letter2 = cols[detectedLetterIndices[1]] || '';
          letter3 = cols[detectedLetterIndices[2]] || '';
        } else if (detectedLetterIndices.length === 2) {
          letter1 = cols[detectedLetterIndices[0]] || '';
          letter2 = cols[detectedLetterIndices[1]] || '';
          const idx2 = detectedLetterIndices[1] + 1;
          if (cols[idx2] && (detectedNumberCodeIdx === -1 || idx2 < detectedNumberCodeIdx)) {
            letter3 = cols[idx2];
          }
        } else if (detectedLetterIndices.length === 1) {
          const lParts = (cols[detectedLetterIndices[0]] || '').trim().split(/\s+/).filter(Boolean);
          if (lParts.length >= 3) {
            letter1 = lParts[0];
            letter2 = lParts[1];
            letter3 = lParts[2];
          } else {
            const idx0 = detectedLetterIndices[0];
            letter1 = cols[idx0] || '';
            if (cols[idx0 + 1] && (detectedNumberCodeIdx === -1 || idx0 + 1 < detectedNumberCodeIdx)) {
              letter2 = cols[idx0 + 1];
            }
            if (cols[idx0 + 2] && (detectedNumberCodeIdx === -1 || idx0 + 2 < detectedNumberCodeIdx)) {
              letter3 = cols[idx0 + 2];
            }
            if (!letter2 && !letter3) {
              const rawL = (cols[idx0] || '').replace(/[^ء-يa-zA-Z]/g, '');
              letter1 = rawL[0] || '';
              letter2 = rawL[1] || '';
              letter3 = rawL[2] || '';
            }
          }
        }
        
        if (detectedNumberCodeIdx !== -1 && cols[detectedNumberCodeIdx]) numberCode = cols[detectedNumberCodeIdx];
        if (detectedCopiesColIdx !== -1 && cols[detectedCopiesColIdx]) rawCopies = cols[detectedCopiesColIdx];
        if (detectedCatColIdx !== -1 && cols[detectedCatColIdx]) categoryRaw = cols[detectedCatColIdx];
        if (detectedAuthorColIdx !== -1 && detectedAuthorColIdx !== detectedTitleColIdx && cols[detectedAuthorColIdx]) {
          author = cols[detectedAuthorColIdx];
        }
      } else {
        // بدون ترويسة - قراءة مباشرة حسب ترتيب أعمدة الجدول المرفق:
        // [م/تسلسل, عنوان الكتاب, العامود, الرف, حرف1, حرف2, حرف3, رقم, عدد النسخ, الصنف]
        const firstColIsSerial = /^\d{1,5}$/.test(cols[0]?.trim()) && cols.length >= 7;

        if (firstColIsSerial) {
          serial = cols[0] || '';
          title = cols[1] || '';
          columnNum = cols[2] || '';
          shelfLetter = cols[3] || '';

          // فحص هل cols[4] رقم أم حرف
          const col4IsNum = /^[\d]+(?:\.[\d]+)?$/.test((cols[4] || '').trim());
          if (col4IsNum) {
            numberCode = cols[4] || '';
            letter1 = cols[5] || '';
            letter2 = cols[6] || '';
            letter3 = cols[7] || '';
            rawCopies = cols[8] || '';
            categoryRaw = cols[9] || '';
          } else {
            // التنسيق القياسي للجدول: [م, عنوان, عامود, رف, حرف1, حرف2, حرف3, رقم, عدد النسخ, الصنف]
            letter1 = cols[4] || '';
            letter2 = cols[5] || '';
            letter3 = cols[6] || '';
            numberCode = cols[7] || '';
            rawCopies = cols[8] || '';
            categoryRaw = cols[9] || '';
          }
        } else if (cols.length >= 7) {
          // التنسيق بدون عمود م: [عنوان, عامود, رف, حرف1, حرف2, حرف3, رقم, عدد النسخ, الصنف]
          title = cols[0] || '';
          columnNum = cols[1] || '';
          shelfLetter = cols[2] || '';

          const col3IsNum = /^[\d]+(?:\.[\d]+)?$/.test((cols[3] || '').trim());
          if (col3IsNum) {
            numberCode = cols[3] || '';
            letter1 = cols[4] || '';
            letter2 = cols[5] || '';
            letter3 = cols[6] || '';
            rawCopies = cols[7] || '';
            categoryRaw = cols[8] || '';
          } else {
            letter1 = cols[3] || '';
            letter2 = cols[4] || '';
            letter3 = cols[5] || '';
            numberCode = cols[6] || '';
            rawCopies = cols[7] || '';
            categoryRaw = cols[8] || '';
          }
        } else {
          // أعمدة مبسطة (مثلاً: تسلسل، عنوان، صنف، نسخ)
          if (/^\d{1,5}$/.test(cols[0]?.trim()) && cols.length >= 2) {
            serial = cols[0] || '';
            title = cols[1] || '';
            if (cols.length >= 3) categoryRaw = cols[2] || '';
            if (cols.length >= 4) rawCopies = cols[3] || '';
          } else {
            title = cols[0] || '';
            if (cols.length >= 2) categoryRaw = cols[1] || '';
            if (cols.length >= 3) rawCopies = cols[2] || '';
          }
        }
      }

      if (!title.trim()) continue;

      // تنظيف حروف الكعب الثلاثة
      let cleanL1 = (letter1 || '').trim().replace(/[^\u0600-\u06FFa-zA-Z]/g, '').slice(0, 2);
      let cleanL2 = (letter2 || '').trim().replace(/[^\u0600-\u06FFa-zA-Z]/g, '').slice(0, 2);
      let cleanL3 = (letter3 || '').trim().replace(/[^\u0600-\u06FFa-zA-Z]/g, '').slice(0, 2);

      // إذا كانت خانات الحروف فارغة، استنتاجها تلقائياً من اسم الكتاب
      if (!cleanL1 && !cleanL2 && !cleanL3 && title.trim()) {
        const autoLetters = extractSpineLetters(title, author);
        cleanL1 = autoLetters.letter1;
        cleanL2 = autoLetters.letter2;
        cleanL3 = autoLetters.letter3;
      }

      const cleanNumber = (numberCode || '').trim();
      const lettersArr = [cleanL1, cleanL2, cleanL3].filter(Boolean);
      const lettersJoined = lettersArr.join(' ');
      const stickerCode = [cleanNumber, lettersJoined].filter(Boolean).join(' ');

      // 4. فحوصات أمان وحماية الصنف:
      if (categoryRaw.trim() === title.trim() || categoryRaw.trim().length > 35 || categoryRaw.trim().split(/\s+/).length > 5) {
        categoryRaw = '';
      }

      // دعم الخلايا المدمجة (Forward-Fill): إذا كان حقل الصنف فارغاً، نورث القسم النشط
      if (!categoryRaw.trim() && activeSectionCategory) {
        categoryRaw = activeSectionCategory;
      }

      // استنتاج القسم من رقم ديوي إذا لم يتوفر أي صنف:
      if (!categoryRaw.trim() && cleanNumber) {
        categoryRaw = inferCategoryFromDewey(cleanNumber);
      }

      // إذا تم رصد صنف صالح، نجعله القسم النشط للأمام
      if (categoryRaw.trim() && categoryRaw.trim().length <= 35 && categoryRaw.trim() !== title.trim()) {
        activeSectionCategory = categoryRaw.trim();
      }

      // حساب عدد النسخ: الافتراضي 1 إذا كان الحقل فارغاً
      const cleanCopies = rawCopies.trim();
      let copies = 1;
      let isCopiesDefaulted = false;

      if (!cleanCopies || isNaN(Number(cleanCopies)) || Number(cleanCopies) <= 0) {
        copies = 1;
        isCopiesDefaulted = true;
      } else {
        copies = parseInt(cleanCopies, 10);
      }

      const locationParts: string[] = [];
      if (columnNum.trim()) locationParts.push(`عامود ${columnNum.trim()}`);
      if (shelfLetter.trim()) locationParts.push(`رف ${shelfLetter.trim()}`);
      if (stickerCode) locationParts.push(`(ملصق: ${stickerCode})`);
      const shelfLocation = locationParts.join(' - ') || 'المكتبة المدرسية';

      // Match category: إذا كان موجوداً تخطى، وإذا جديد حطه قسم
      const catMatch = matchCategory(categoryRaw, activeSectionCategory);

      // Deduplication check:
      // إذا كان هناك تكرار في القوقل شيت بنفس البيانات بالضبط:
      // (نفس العنوان، نفس العامود، نفس الرف، نفس الحروف، نفس الرقم، نفس الصنف، نفس المؤلف)
      // يُحسب التكرار تلقائياً كعدد نسخ.
      // أما إذا اختلف العامود أو الرف أو الرقم تظل كتباً منفصلة تماماً.
      const normTitle = title.trim().toLowerCase().replace(/\s+/g, ' ');
      const normAuthor = (author.trim() && author.trim() !== title.trim()) ? author.trim().toLowerCase().replace(/\s+/g, ' ') : '';
      const normCol = columnNum.trim().toLowerCase();
      const normShelf = shelfLetter.trim().toLowerCase();
      const normLetters = lettersArr.map(l => l.trim().toLowerCase()).join('-');
      const normNum = cleanNumber.toLowerCase();
      const normCat = (catMatch.name || categoryRaw || '').trim().toLowerCase();

      const dedupeKey = `${normTitle}__COL_${normCol}__SHELF_${normShelf}__NUM_${normNum}__LETTERS_${normLetters}__CAT_${normCat}__AUTH_${normAuthor}`;

      if (dedupeMap.has(dedupeKey)) {
        // نفس البيانات بالضبط -> دمج التكرار وزيادة عدد النسخ بعدد مرات التكرار
        const existing = dedupeMap.get(dedupeKey)!;
        existing.copies += copies;
        existing.duplicateMergedCount = (existing.duplicateMergedCount || 1) + 1;
        existing.isCopiesDefaulted = false;
      } else {
        const cleanCol = columnNum.trim().replace(/[^a-zA-Z0-9]/g, '');
        const cleanShelf = shelfLetter.trim().replace(/[^a-zA-Z0-9\u0600-\u06FF]/g, '');
        const cleanNum = cleanNumber.replace(/[^0-9]/g, '');
        
        // Ensure 100% unique barcode across this batch to avoid any MySQL duplicate keys
        const baseBarcode = `BK-${cleanNum || String(detectedRows.length + 101).padStart(3, '0')}-${cleanCol || '1'}${cleanShelf || 'A'}`;
        let barcodeCandidate = baseBarcode;
        let barcodeCounter = 1;
        while (usedBarcodes.has(barcodeCandidate)) {
          barcodeCandidate = `${baseBarcode}-${barcodeCounter++}`;
        }
        usedBarcodes.add(barcodeCandidate);

        const newRow: ParsedBookRow = {
          serial: serial || String(detectedRows.length + 1),
          title: title.trim(),
          author: (author.trim() && author.trim() !== title.trim()) ? author.trim() : undefined,
          columnNum: columnNum.trim(),
          shelfLetter: shelfLetter.trim(),
          letter1: cleanL1,
          letter2: cleanL2,
          letter3: cleanL3,
          letters: lettersArr,
          numberCode: cleanNumber,
          stickerCode: stickerCode || 'غير محدد',
          copies,
          isCopiesDefaulted,
          categoryRaw: categoryRaw.trim() || catMatch.name,
          categoryId: catMatch.id,
          categoryName: catMatch.name,
          isNewCategory: !catMatch.isExisting,
          shelfLocation,
          barcode: barcodeCandidate,
          duplicateMergedCount: 1,
        };

        dedupeMap.set(dedupeKey, newRow);
        detectedRows.push(newRow);
      }
    }

    if (detectedRows.length === 0) {
      setParseError('لم يتم العثور على عناوين كتب صالحة. يرجى التأكد من نسخ خلايا الجدول من قوقل شيت أو الضغط على "تجربة نموذج من أعمدتك" لرؤية الترتيب الصحيح.');
    }

    setParsedRows(detectedRows);
  };

  // Handle paste input change
  const handlePasteChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const val = e.target.value;
    setPasteText(val);
    if (val.trim()) {
      parseRawContent(val);
    } else {
      setParsedRows([]);
      setParseError(null);
    }
  };

  // Handle file upload
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      if (content) {
        parseRawContent(content);
      }
    };
    reader.readAsText(file, 'utf-8');
  };

  // Load demo template based on user's exact columns
  const handleLoadDemo = () => {
    const demo = [
      'م\tاسم الكتاب\tالعامود\tالرف\tحرف\tحرف\tحرف\tرقم\tعدد النسخ\tالصنف',
      '1\tالجواب الصحيح لمن بدل دين المسيح 1/3\t1\tب\tش\tأ\tي\t123\t1\tالعلوم الدينية',
      '2\tالجواب الصحيح لمن بدل دين المسيح 1/3\t1\tب\tش\tأ\tي\t123\t1\tالعلوم الدينية',
      '3\tالجواب الصحيح لمن بدل دين المسيح 1/3\t2\tب\tش\tأ\tي\t123\t1\tالعلوم الدينية',
      '4\tالجواب الصحيح لمن بدل دين المسيح 2/3\t1\tب\tش\tأ\tي\t123\t\tالعلوم الدينية',
      '5\tتلبيس ابليس\t1\tب\tأ\tب\tج\t263\t\tالعلوم الدينية',
      '6\tعلي ابن الجهم: حياته وشعره\t18\tج\tج\tه\tح\t974\t\tالتاريخ والجغرافيا',
      '7\tالذكاء الاصطناعي ومستقبل التعليم\t5\tأ\tذ\tك\tأ\t004\t2\tالمعارف العامة'
    ].join('\n');

    setPasteText(demo);
    parseRawContent(demo);
  };

  // Submit bulk import to server
  const handleConfirmImport = async () => {
    if (parsedRows.length === 0) return;

    setIsImporting(true);
    setParseError(null);
    setImportProgress({ current: 0, total: parsedRows.length });

    try {
      const booksToCreate: Partial<BookType>[] = parsedRows.map((r) => {
        let finalCatId = r.categoryId;
        let finalCatName = r.categoryName;

        if (selectedCategoryOverride !== 'auto') {
          const forced = categories.find(c => String(c.id) === selectedCategoryOverride || c.name === selectedCategoryOverride);
          if (forced) {
            finalCatId = forced.id;
            finalCatName = forced.name;
          }
        }

        return {
          title: r.title,
          author: (r.author && r.author.trim() !== r.title.trim()) ? r.author.trim() : 'المكتبة المدرسية',
          category_id: finalCatId,
          category_name: finalCatName,
          category_raw: finalCatName,
          shelf_location: r.shelfLocation,
          column_number: r.columnNum || undefined,
          shelf_letter: r.shelfLetter || undefined,
          dewey_code: r.numberCode || '000',
          total_copies: r.copies,
          available_copies: r.copies,
          barcode: r.barcode,
          description: `ملصق الكعب: ${r.stickerCode} | الموقع: عامود ${r.columnNum || '-'} رف ${r.shelfLetter || '-'}`,
        };
      });

      const res = await onBulkImport(booksToCreate, (current, total) => {
        setImportProgress({ current, total });
      });
      setImportResult(res);

      if (onRefreshCategories) {
        onRefreshCategories();
      }
    } catch (err: any) {
      setParseError(err.message || 'حدث خطأ أثناء استيراد الكتب إلى قاعدة البيانات. يرجى مراجعة الاتصال وتكرار المحاولة.');
    } finally {
      setIsImporting(false);
      setImportProgress(null);
    }
  };

  const defaultedCopiesCount = parsedRows.filter(r => r.isCopiesDefaulted).length;
  const totalMergedDuplicates = useMemo(() => {
    return parsedRows.reduce(
      (acc, r) => acc + ((r.duplicateMergedCount && r.duplicateMergedCount > 1) ? (r.duplicateMergedCount - 1) : 0),
      0
    );
  }, [parsedRows]);

  // Categories summary in current batch
  const uniqueBatchCategories = useMemo(() => {
    const map = new Map<string, { name: string; isExisting: boolean; count: number }>();
    parsedRows.forEach(row => {
      let catName = row.categoryName || 'عام';
      let isExisting = !row.isNewCategory;

      if (selectedCategoryOverride !== 'auto') {
        const forced = categories.find(c => String(c.id) === selectedCategoryOverride || c.name === selectedCategoryOverride);
        if (forced) {
          catName = forced.name;
          isExisting = true;
        }
      }

      const existing = map.get(catName);
      if (existing) {
        existing.count++;
      } else {
        map.set(catName, {
          name: catName,
          isExisting,
          count: 1
        });
      }
    });
    return Array.from(map.values());
  }, [parsedRows, selectedCategoryOverride, categories]);

  const newCategoriesCount = uniqueBatchCategories.filter(c => !c.isExisting).length;
  const existingCategoriesCount = uniqueBatchCategories.filter(c => c.isExisting).length;

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/70 dark:bg-slate-950/80 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-5">
      <div className="bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl max-w-4xl w-full shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col max-h-[92dvh] animate-in slide-in-from-bottom sm:slide-in-from-bottom-0 sm:zoom-in-95 duration-200">
        <div className="sm:hidden flex justify-center pt-2.5 pb-1 bg-gradient-to-r from-emerald-800 via-teal-900 to-slate-900 shrink-0">
          <span className="w-10 h-1.5 rounded-full bg-white/30" />
        </div>
        {/* Modal Header */}
        <div className="bg-gradient-to-r from-emerald-800 via-teal-900 to-slate-900 text-white px-4 py-3.5 sm:p-5 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center text-emerald-300 shrink-0">
              <FileSpreadsheet className="w-5 h-5 sm:w-6 sm:h-6" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm sm:text-base font-bold truncate">استيراد الكتب من جدول قوقل شيت (Google Sheets)</h3>
                <span className="hidden xs:inline-flex text-[10px] bg-emerald-400/20 text-emerald-200 border border-emerald-400/30 px-2 py-0.5 rounded-full font-bold shrink-0">
                  مهيأ لترتيبك الخاص
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-emerald-100/80 mt-0.5 line-clamp-1">
                متوافق 100% مع تقسيمك: (م، اسم الكتاب، العامود، الرف، 3 أعمدة حروف للكعب، رقم ديوي، عدد النسخ، الصنف)
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="w-10 h-10 sm:w-8 sm:h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Feature Notice Banner */}
        <div className="bg-emerald-50 dark:bg-emerald-950/50 border-b border-emerald-200/60 dark:border-emerald-800/60 px-5 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-800 dark:text-emerald-200 shrink-0">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>
              <strong>الدمج الذكي مفعل:</strong> إذا كان هناك تكرار لنفس البيانات بالضبط في الشيت، يُحسب التكرار تلقائياً كعدد نسخ للكتاب. وإذا اختلف العامود أو الرف أو الرقم تظل كتباً منفصلة. والصنف يُعتمد كقسم ويتخطى الموجود لتفادي التكرار.
            </span>
          </div>

          <button
            onClick={handleLoadDemo}
            className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-900/60 hover:bg-emerald-200 dark:hover:bg-emerald-800/70 px-2.5 py-1 rounded-lg transition cursor-pointer shrink-0"
          >
            تجربة نموذج من أعمدتك
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-5 overflow-y-auto space-y-4">
          {/* SUCCESS MESSAGE AFTER IMPORT */}
          {importResult && importResult.success ? (
            <div className="py-8 text-center space-y-4">
              <div className="w-16 h-16 bg-emerald-100 dark:bg-emerald-900/50 text-emerald-600 dark:text-emerald-400 rounded-full flex items-center justify-center mx-auto shadow-inner">
                <CheckCircle2 className="w-10 h-10" />
              </div>
              <div className="space-y-1">
                <h4 className="text-lg font-bold text-slate-900 dark:text-white">تم استيراد وحفظ الكتب بنجاح!</h4>
                <p className="text-sm text-slate-600 dark:text-slate-300">
                  تم إضافة <strong className="text-emerald-600 dark:text-emerald-400 font-black">{importResult.count}</strong> كتاب إلى قاعدة بيانات المكتبة وتحديث الأقسام تلقائياً.
                </p>
              </div>

              {newCategoriesCount > 0 && (
                <div className="max-w-md mx-auto bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800/60 p-3 rounded-xl text-xs text-blue-800 dark:text-blue-200 flex items-center justify-center gap-2">
                  <PlusCircle className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                  <span>تم إنشاء <strong>{newCategoriesCount}</strong> قسم جديد في تصنيفات المكتبة تلقائياً.</span>
                </div>
              )}

              <div className="pt-3">
                <button
                  onClick={onClose}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-6 py-2.5 rounded-xl text-xs shadow-md transition cursor-pointer"
                >
                  العودة إلى قائمة الكتب
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Tabs */}
              <div className="flex border-b border-slate-200 dark:border-slate-800">
                <button
                  onClick={() => setActiveTab('paste')}
                  className={`flex items-center gap-2 py-2.5 px-4 text-xs font-bold border-b-2 transition cursor-pointer ${
                    activeTab === 'paste'
                      ? 'border-emerald-600 text-emerald-700 dark:text-emerald-400 bg-emerald-50/50 dark:bg-emerald-950/40 rounded-t-xl'
                      : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  <Clipboard className="w-4 h-4" />
                  <span>نسخ ولصق من قوقل شيت (مباشر وسريع)</span>
                </button>

                <button
                  onClick={() => setActiveTab('file')}
                  className={`flex items-center gap-2 py-2.5 px-4 text-xs font-bold border-b-2 transition cursor-pointer ${
                    activeTab === 'file'
                      ? 'border-emerald-600 text-emerald-700 dark:text-emerald-400 bg-emerald-50/50 dark:bg-emerald-950/40 rounded-t-xl'
                      : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  <Upload className="w-4 h-4" />
                  <span>رفع ملف CSV / TSV</span>
                </button>
              </div>

              {/* Paste Area */}
              {activeTab === 'paste' && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-200">
                      حدد الصفوف في قوقل شيت (Ctrl + C) ثم الصقها هنا مباشرة (Ctrl + V):
                    </label>
                    <span className="text-[11px] text-slate-400">
                      يدعم اللصق من المتصفح مع أو بدون صف العناوين
                    </span>
                  </div>

                  <textarea
                    rows={6}
                    value={pasteText}
                    onChange={handlePasteChange}
                    placeholder={`الصق الخلايا مباشرة من قوقل شيت أو إكسل، الترتيب المعتمد:\nم\tاسم الكتاب\tالعامود\tالرف\tحرف\tحرف\tحرف\tرقم\tعدد النسخ\tالصنف\n1\tالجواب الصحيح 1/3\t1\tب\tش\tأ\tي\t123\t1\tالعلوم الدينية\n2\tتلبيس ابليس\t1\tب\tأ\tب\tج\t263\t1\tالعلوم الدينية\n3\tعلي ابن الجهم\t18\tج\tج\tه\tح\t974\t1\tالتاريخ`}
                    className="w-full text-xs font-mono p-3 rounded-2xl border border-slate-300 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 bg-slate-50/50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 leading-relaxed text-right"
                    dir="auto"
                  />
                </div>
              )}

              {/* File Upload Area */}
              {activeTab === 'file' && (
                <div className="space-y-3">
                  <div
                    onClick={() => fileInputRef.current?.click()}
                    className="border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-emerald-500 dark:hover:border-emerald-500 rounded-2xl p-8 text-center cursor-pointer transition bg-slate-50/50 dark:bg-slate-800/50 hover:bg-emerald-50/30 dark:hover:bg-emerald-950/30 space-y-2"
                  >
                    <Upload className="w-8 h-8 text-slate-400 mx-auto" />
                    <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                      {fileName ? `الملف المحدد: ${fileName}` : 'اضغط هنا لاختيار ملف CSV أو TSV تم تنزيله من قوقل شيت'}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      (في قوقل شيت: ملف &gt; تنزيل &gt; قيم مفصولة بفواصل CSV)
                    </p>
                    <input
                      type="file"
                      ref={fileInputRef}
                      onChange={handleFileUpload}
                      accept=".csv,.tsv,.txt"
                      className="hidden"
                    />
                  </div>
                </div>
              )}

              {/* Parse Error & Diagnostics */}
              {parseError && (
                <div className="bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 rounded-2xl p-4 text-xs space-y-2.5 animate-in fade-in">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5 text-rose-800 dark:text-rose-200">
                      <AlertTriangle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-bold text-rose-900 dark:text-rose-200 text-xs">تعذر استيراد الكتب أو قراءة البيانات:</p>
                        <p className="text-rose-700 dark:text-rose-300 mt-0.5 leading-relaxed">{parseError}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setParseError(null)}
                      className="text-rose-400 hover:text-rose-700 dark:hover:text-rose-200 p-1 rounded-lg transition cursor-pointer"
                      title="إغلاق التنبيه"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="pt-2 border-t border-rose-200/60 dark:border-rose-800/60 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <div className="flex items-center gap-1.5 text-rose-700 dark:text-rose-300">
                      <Info className="w-3.5 h-3.5 text-rose-500 dark:text-rose-400 shrink-0" />
                      <span>لحل المشكلة: تأكد من نسخ الأعمدة من قوقل شيت أو جرب النموذج النموذجي الجاهز</span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleLoadDemo}
                        className="bg-rose-100 dark:bg-rose-900/50 hover:bg-rose-200 dark:hover:bg-rose-800/60 text-rose-800 dark:text-rose-200 font-bold px-3 py-1.5 rounded-lg transition cursor-pointer flex items-center gap-1 shadow-2xs"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                        <span>تجربة النموذج النموذجي للجدول</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setShowFormatGuide(!showFormatGuide)}
                        className="bg-white dark:bg-slate-800 hover:bg-rose-50 dark:hover:bg-slate-700 text-rose-700 dark:text-rose-300 border border-rose-300 dark:border-rose-700 font-bold px-2.5 py-1.5 rounded-lg transition cursor-pointer flex items-center gap-1"
                      >
                        <HelpCircle className="w-3.5 h-3.5" />
                        <span>{showFormatGuide ? 'إخفاء الدليل' : 'دليل ترتيب الأعمدة'}</span>
                      </button>
                    </div>
                  </div>

                  {showFormatGuide && (
                    <div className="bg-white/90 dark:bg-slate-900/90 p-3 rounded-xl border border-rose-200 dark:border-rose-800/60 text-[11px] text-slate-700 dark:text-slate-300 space-y-1.5 mt-2 shadow-2xs">
                      <p className="font-bold text-slate-900 dark:text-white">ترتيب الأعمدة المدعوم من قوقل شيت وإكسل (حدد الخلايا ثم Ctrl+C والصقها مباشرة):</p>
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 text-[10px] text-center font-mono">
                        <div className="bg-slate-100 dark:bg-slate-800 p-1.5 rounded border border-slate-200 dark:border-slate-700">1. م (التسلسل)</div>
                        <div className="bg-slate-100 dark:bg-slate-800 p-1.5 rounded border border-slate-200 dark:border-slate-700 font-bold text-slate-900 dark:text-white">2. اسم الكتاب *</div>
                        <div className="bg-slate-100 dark:bg-slate-800 p-1.5 rounded border border-slate-200 dark:border-slate-700">3. العامود (رقم)</div>
                        <div className="bg-slate-100 dark:bg-slate-800 p-1.5 rounded border border-slate-200 dark:border-slate-700">4. الرف (حرف)</div>
                        <div className="bg-amber-50 dark:bg-amber-900/40 text-amber-900 dark:text-amber-200 p-1.5 rounded border border-amber-300 dark:border-amber-700 font-bold">5. حرف (الحرف 1)</div>
                        <div className="bg-amber-50 dark:bg-amber-900/40 text-amber-900 dark:text-amber-200 p-1.5 rounded border border-amber-300 dark:border-amber-700 font-bold">6. حرف (الحرف 2)</div>
                        <div className="bg-amber-50 dark:bg-amber-900/40 text-amber-900 dark:text-amber-200 p-1.5 rounded border border-amber-300 dark:border-amber-700 font-bold">7. حرف (الحرف 3)</div>
                        <div className="bg-amber-50 dark:bg-amber-900/40 text-amber-900 dark:text-amber-200 p-1.5 rounded border border-amber-300 dark:border-amber-700 font-bold">8. رقم (رقم الكعب)</div>
                        <div className="bg-slate-100 dark:bg-slate-800 p-1.5 rounded border border-slate-200 dark:border-slate-700">9. عدد النسخ (اختياري)</div>
                        <div className="bg-emerald-50 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-300 p-1.5 rounded border border-emerald-200 dark:border-emerald-700 font-bold">10. الصنف / القسم</div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Category Breakdown & Action Card */}
              {parsedRows.length > 0 && uniqueBatchCategories.length > 0 && (
                <div className="bg-gradient-to-r from-blue-50/80 via-indigo-50/70 to-slate-50 dark:from-blue-950/40 dark:via-indigo-950/30 dark:to-slate-900 border border-blue-200/80 dark:border-blue-800/60 rounded-2xl p-3.5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-xl bg-blue-600 text-white flex items-center justify-center text-sm font-bold shadow-xs">
                        <Layers className="w-4 h-4" />
                      </div>
                      <div>
                        <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                          حالة الأقسام المرصودة من عمود (الصنف):
                        </h4>
                        <p className="text-[11px] text-slate-600 dark:text-slate-300">
                          حسب توجيهك: الصنف يُعتمد كقسم، وإذا كان موجوداً يتم تخطي إنشائه، وإذا لم يكن موجوداً يُنشأ كقسم جديد.
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 text-xs">
                      {newCategoriesCount > 0 && (
                        <span className="bg-blue-600 text-white font-bold px-2.5 py-1 rounded-lg text-[11px] shadow-2xs flex items-center gap-1">
                          <PlusCircle className="w-3.5 h-3.5" />
                          <span>{newCategoriesCount} قسم جديد (سيُنشأ)</span>
                        </span>
                      )}
                      {existingCategoriesCount > 0 && (
                        <span className="bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700 font-bold px-2.5 py-1 rounded-lg text-[11px] flex items-center gap-1">
                          <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          <span>{existingCategoriesCount} قسم موجود (تخطي)</span>
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Badges of detected categories */}
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {uniqueBatchCategories.map((cat, i) => (
                      <span
                        key={i}
                        className={`text-xs px-2.5 py-1 rounded-lg font-bold flex items-center gap-1.5 transition ${
                          cat.isExisting
                            ? 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 shadow-2xs'
                            : 'bg-blue-600 text-white shadow-2xs'
                        }`}
                      >
                        {cat.isExisting ? (
                          <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                        ) : (
                          <span className="text-[10px] bg-blue-700 text-white px-1 rounded font-black">+ جديد</span>
                        )}
                        <span>{cat.name}</span>
                        <span className={`text-[10px] ${cat.isExisting ? 'text-slate-400' : 'text-blue-100'}`}>
                          ({cat.count} كتاب)
                        </span>
                      </span>
                    ))}
                  </div>

                  {/* Override Dropdown Option */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-blue-200/50 dark:border-blue-800/50">
                    <div className="flex items-center gap-2">
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-200 whitespace-nowrap">
                        تحديد الصنف لهذه الدفعة:
                      </label>
                      <select
                        value={selectedCategoryOverride}
                        onChange={(e) => setSelectedCategoryOverride(e.target.value)}
                        className="text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500 shadow-2xs cursor-pointer"
                      >
                        <option value="auto">كشف تلقائي ذكي حسب تقسيم الملف ({uniqueBatchCategories.length} أصناف)</option>
                        {categories.map((c) => (
                          <option key={c.id} value={String(c.id)}>
                            تطبيق قسم موحد لجميع الكتب: {c.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      يدعم الخلايا المدمجة وفواصل الأقسام تلقائياً دون تكرار
                    </span>
                  </div>
                </div>
              )}

              {/* LIVE PREVIEW TABLE */}
              {parsedRows.length > 0 && (
                <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
                  {/* Summary Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-100 dark:bg-slate-800/80 p-3 rounded-xl text-xs font-medium">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-2.5 py-1 rounded-lg text-slate-800 dark:text-slate-100 font-bold">
                        إجمالي العناوين: <strong className="text-emerald-600 dark:text-emerald-400 text-sm font-black">{parsedRows.length}</strong> كتاب
                      </span>
                      <span className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-2.5 py-1 rounded-lg text-slate-800 dark:text-slate-100 font-bold">
                        إجمالي النسخ: <strong className="text-blue-600 dark:text-blue-400 text-sm font-black">{parsedRows.reduce((sum, r) => sum + r.copies, 0)}</strong> نسخة
                      </span>
                      {totalMergedDuplicates > 0 && (
                        <span className="bg-amber-100 dark:bg-amber-900/50 text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-700 px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 shadow-2xs">
                          <Layers className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                          <span>تم دمج {totalMergedDuplicates} صف مكرر متطابق وزيادة عدد النسخ</span>
                        </span>
                      )}
                      {defaultedCopiesCount > 0 && (
                        <span className="bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-300 border border-emerald-300/60 dark:border-emerald-700/60 px-2.5 py-1 rounded-lg text-[11px] font-bold">
                          ✓ تم ضبط {defaultedCopiesCount} كتاب بـ (1 نسخة)
                        </span>
                      )}
                    </div>

                    <span className="text-slate-500 dark:text-slate-400 text-[11px]">
                      معاينة قبل الحفظ النهائي
                    </span>
                  </div>

                  {/* Table */}
                  <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-2xl max-h-72">
                    <table className="w-full text-right text-xs">
                      <thead className="bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 sticky top-0">
                        <tr>
                          <th className="py-2.5 px-3">م</th>
                          <th className="py-2.5 px-3">اسم الكتاب</th>
                          <th className="py-2.5 px-3 text-center">العامود</th>
                          <th className="py-2.5 px-3 text-center">الرف</th>
                          <th className="py-2.5 px-3">كعب الكتاب (رقم + 3 حروف)</th>
                          <th className="py-2.5 px-3 text-center">النسخ</th>
                          <th className="py-2.5 px-3">الصنف / القسم</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {parsedRows.slice(0, 15).map((row, idx) => (
                          <tr key={idx} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition">
                            <td className="py-2.5 px-3 text-slate-400 font-mono">{row.serial || (idx + 1)}</td>
                            <td className="py-2.5 px-3 font-bold text-slate-900 dark:text-white">{row.title}</td>
                            <td className="py-2.5 px-3 text-center text-slate-700 dark:text-slate-200">
                              <span className="bg-blue-50 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-700 px-2 py-0.5 rounded text-[11px] font-mono font-bold">
                                {row.columnNum || '-'}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-center text-slate-700 dark:text-slate-200">
                              <span className="bg-indigo-50 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-700 px-2 py-0.5 rounded text-[11px] font-bold">
                                {row.shelfLetter || '-'}
                              </span>
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="flex items-center gap-1.5 font-mono">
                                <span className="bg-amber-100 dark:bg-amber-900/50 text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-700 px-2 py-0.5 rounded font-bold text-xs" title="رقم ديوي / الكعب">
                                  {row.numberCode || '000'}
                                </span>
                                <span className="text-slate-300 dark:text-slate-600">/</span>
                                <div className="flex items-center gap-0.5" title="حروف الكعب الثلاثة">
                                  <span className="w-5 h-5 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-600 rounded flex items-center justify-center font-bold text-[11px]" title="الحرف الأول">
                                    {row.letter1 || '-'}
                                  </span>
                                  <span className="w-5 h-5 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-600 rounded flex items-center justify-center font-bold text-[11px]" title="الحرف الثاني">
                                    {row.letter2 || '-'}
                                  </span>
                                  <span className="w-5 h-5 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-600 rounded flex items-center justify-center font-bold text-[11px]" title="الحرف الثالث">
                                    {row.letter3 || '-'}
                                  </span>
                                </div>
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-center">
                              <div className="flex flex-col items-center gap-0.5">
                                <span className={`px-2 py-0.5 rounded font-bold text-[11px] ${
                                  row.duplicateMergedCount && row.duplicateMergedCount > 1
                                    ? 'bg-amber-100 dark:bg-amber-900/50 text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-700 font-black'
                                    : row.isCopiesDefaulted
                                    ? 'bg-emerald-50 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-700'
                                    : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200'
                                }`}>
                                  {row.copies} {row.copies > 1 ? 'نسخ' : 'نسخة'}
                                </span>
                                {row.duplicateMergedCount && row.duplicateMergedCount > 1 && (
                                  <span className="text-[9px] text-amber-800 dark:text-amber-300 font-bold bg-amber-50 dark:bg-amber-900/40 px-1 rounded border border-amber-200 dark:border-amber-700" title={`تم دمج ${row.duplicateMergedCount} صفوف متطابقة من الجدول`}>
                                    تكرار ({row.duplicateMergedCount} صفوف)
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300">
                              <div className="flex items-center gap-1.5">
                                {(() => {
                                  const effectiveCat = selectedCategoryOverride !== 'auto'
                                    ? (categories.find(c => String(c.id) === selectedCategoryOverride || c.name === selectedCategoryOverride)?.name || row.categoryName)
                                    : row.categoryName;
                                  const isExisting = categories.some(c => c.name.toLowerCase() === effectiveCat.toLowerCase());
                                  return (
                                    <>
                                      <span className="font-bold text-slate-800 dark:text-slate-100 text-xs">
                                        {effectiveCat}
                                      </span>
                                      {!isExisting ? (
                                        <span className="text-[10px] bg-blue-100 dark:bg-blue-900/50 text-blue-800 dark:text-blue-300 border border-blue-300 dark:border-blue-700 px-1.5 py-0.5 rounded font-bold whitespace-nowrap">
                                          + قسم جديد
                                        </span>
                                      ) : (
                                        <span className="text-[10px] bg-emerald-50 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-700 px-1.5 py-0.5 rounded font-medium whitespace-nowrap">
                                          موجود (تخطي)
                                        </span>
                                      )}
                                    </>
                                  );
                                })()}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {parsedRows.length > 15 && (
                    <p className="text-center text-[11px] text-slate-500 dark:text-slate-400">
                      ... ويوجد {parsedRows.length - 15} كتاب إضافي جاهز للاستيراد
                    </p>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        {/* Modal Footer */}
        {(!importResult || !importResult.success) && (
          <div className="bg-slate-50 dark:bg-slate-800/70 border-t border-slate-200 dark:border-slate-800 p-4 space-y-3 shrink-0">
            {isImporting && importProgress && importProgress.total > 0 && (
              <div className="bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 p-3 rounded-xl space-y-1.5 animate-in fade-in">
                <div className="flex items-center justify-between text-xs font-bold text-emerald-900 dark:text-emerald-200">
                  <span className="flex items-center gap-1.5">
                    <div className="w-3.5 h-3.5 border-2 border-emerald-600 dark:border-emerald-400 border-t-transparent rounded-full animate-spin" />
                    <span>جاري حفظ وفهرسة الكتب في قاعدة البيانات...</span>
                  </span>
                  <span className="font-mono text-emerald-700 dark:text-emerald-300">
                    {importProgress.current} / {importProgress.total} كتاب ({Math.round((importProgress.current / importProgress.total) * 100)}%)
                  </span>
                </div>
                <div className="w-full bg-emerald-200/60 dark:bg-emerald-900/50 rounded-full h-2 overflow-hidden">
                  <div 
                    className="bg-emerald-600 h-2 rounded-full transition-all duration-300"
                    style={{ width: `${Math.min(100, Math.round((importProgress.current / importProgress.total) * 100))}%` }}
                  />
                </div>
              </div>
            )}

            <div className="flex items-center justify-between gap-2 pb-1 safe-bottom">
              <button
                onClick={onClose}
                disabled={isImporting}
                className="px-4 py-2.5 text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition cursor-pointer min-h-[42px] sm:min-h-0"
              >
                إلغاء
              </button>

              <button
                onClick={handleConfirmImport}
                disabled={isImporting || parsedRows.length === 0}
                className={`px-5 sm:px-6 py-2.5 rounded-xl text-xs font-bold text-white transition flex items-center gap-2 shadow-sm cursor-pointer min-h-[42px] sm:min-h-0 ${
                  parsedRows.length > 0 && !isImporting
                    ? 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/20'
                    : 'bg-slate-300 dark:bg-slate-700 cursor-not-allowed text-slate-500 dark:text-slate-400'
                }`}
              >
                {isImporting ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    <span>
                      {importProgress && importProgress.total > 0
                        ? `جاري حفظ الكتب (${importProgress.current} من ${importProgress.total})...`
                        : 'جاري استيراد وحفظ الكتب والأقسام...'}
                    </span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>
                      تأكيد واستيراد {parsedRows.length > 0 ? `(${parsedRows.length}) كتاب` : 'الكتب'} إلى المكتبة
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
