/**
 * Utilities for parsing, formatting, and sorting library books by column (number) and shelf (letter)
 * Order: Column ascending (1, 2, 3...) -> Shelf ascending (1 أ, 1 ب, 1 ج... then 2 أ, 2 ب...)
 */

export interface ParsedShelfLocation {
  col: number;
  shelf: string;
  stickerCode?: string;
  raw: string;
}

const ARABIC_ALPHABET = [
  'ا', 'ب', 'ت', 'ث', 'ج', 'ح', 'خ', 'د', 'ذ', 'ر',
  'ز', 'س', 'ش', 'ص', 'ض', 'ط', 'ظ', 'ع', 'غ', 'ف',
  'ق', 'ك', 'ل', 'م', 'ن', 'ه', 'و', 'ي'
];

export const COMMON_SHELF_LETTERS = [
  'أ', 'ب', 'ج', 'د', 'هـ', 'و', 'ز', 'ح', 'ط', 'ي',
  'ك', 'ل', 'م', 'ن', 'س', 'ع', 'ف', 'ص', 'ق', 'ر',
  'ش', 'ت', 'ث', 'خ', 'ذ', 'ض', 'ظ', 'غ'
];

export function normalizeArabicDigits(value = ''): string {
  return String(value)
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
}

export function sanitizeColumnNumber(value?: string | number | null): string {
  if (value === undefined || value === null) return '';
  const normalized = normalizeArabicDigits(String(value)).trim();
  const match = normalized.match(/\d+/);
  if (!match) return '';
  const num = parseInt(match[0], 10);
  if (!Number.isFinite(num) || num <= 0) return '';
  return String(Math.min(9999, num));
}

export function sanitizeShelfLetter(value?: string | null): string {
  if (value === undefined || value === null) return '';
  let clean = String(value).trim().replace(/^رف\s+/i, '').trim();
  if (!clean) return '';
  if (clean.startsWith('هـ')) return 'هـ';
  const match = clean.match(/[\u0621-\u064A\u0671-\u06D3a-zA-Z]/);
  if (!match) return '';
  const ch = match[0];
  return /[a-z]/.test(ch) ? ch.toUpperCase() : ch;
}

export function formatColumnAndShelfLocation(options: {
  columnNumber?: string | number | null;
  shelfLetter?: string | null;
  stickerCode?: string | null;
  fallbackLocation?: string | null;
}): string {
  const col = sanitizeColumnNumber(options.columnNumber);
  const shelf = sanitizeShelfLetter(options.shelfLetter);
  const sticker = String(options.stickerCode || '').trim();
  const parts: string[] = [];
  if (col) parts.push(`عامود ${col}`);
  if (shelf) parts.push(`رف ${shelf}`);

  if (parts.length > 0) {
    if (sticker) parts.push(`(ملصق: ${sticker})`);
    return parts.join(' - ').slice(0, 100);
  }

  const cleanFallback = String(options.fallbackLocation || '').trim();
  if (cleanFallback) {
    if (sticker && !/\(ملصق:\s*[^)]+\)/i.test(cleanFallback)) {
      return `${cleanFallback} - (ملصق: ${sticker})`.slice(0, 100);
    }
    return cleanFallback.slice(0, 100);
  }

  return sticker ? `(ملصق: ${sticker})`.slice(0, 100) : 'المكتبة المدرسية';
}

/**
 * Extract column number and shelf letter/name from a shelf location string
 */
export function parseColumnAndShelf(
  location = '',
  explicitCol?: string | number | null,
  explicitShelf?: string | null
): ParsedShelfLocation {
  const raw = (location || '').trim();
  const normalizedRaw = normalizeArabicDigits(raw);
  let col = 99999;
  let shelf = '';
  let stickerCode: string | undefined;

  // Extract sticker code if present: (ملصق: ...)
  const stickerMatch = raw.match(/\(ملصق:\s*([^)]+)\)/i);
  if (stickerMatch) {
    stickerCode = stickerMatch[1].trim();
  }

  // 1. Explicit column if valid
  const cleanExplicitCol = sanitizeColumnNumber(explicitCol);
  if (cleanExplicitCol) {
    col = parseInt(cleanExplicitCol, 10);
  } else {
    const colMatch =
      normalizedRaw.match(/(?:عامود|عمود|ع)\s*(\d+)/i) ||
      normalizedRaw.match(/^(\d+)\s*[-/]?\s*([^\d\s()]+)/i) ||
      normalizedRaw.match(/^(\d+)$/);
    if (colMatch) {
      col = parseInt(colMatch[1], 10);
      if (!shelf && colMatch[2]) {
        shelf = colMatch[2].trim();
      }
    }
  }

  // 2. Explicit shelf if valid
  const cleanExplicitShelf = sanitizeShelfLetter(explicitShelf);
  if (cleanExplicitShelf) {
    shelf = cleanExplicitShelf;
  } else {
    const shelfMatch = normalizedRaw.match(/رف\s+([^\s\-()]+)/i);
    if (shelfMatch) {
      shelf = shelfMatch[1].trim();
    } else if (!shelf) {
      const compactMatch = normalizedRaw.match(/^(\d+)\s*[-/]?\s*([^\d\s()]+)/i);
      if (compactMatch && compactMatch[2]) {
        shelf = compactMatch[2].trim();
      }
    }
  }

  return { col, shelf, stickerCode, raw };
}

/**
 * Compute sort rank for shelf within the same column:
 * Single Arabic letters (أ، ب، ج، د... هـ، و، ي): 0..27
 * Numeric shelves (1, 2, 3...): 100..
 * Descriptive section names (العلوم الدينية...): 500..
 */
export function getShelfRank(shelf = ''): number {
  if (!shelf) return 9999;

  let clean = shelf.trim().replace(/^رف\s*/, '');
  clean = clean.replace(/^[أإآٱ]/, 'ا').replace(/هـ/g, 'ه');

  if (clean.length === 1 || shelf.trim() === 'هـ') {
    const idx = ARABIC_ALPHABET.indexOf(clean[0]);
    if (idx !== -1) return idx;
  }

  const num = parseInt(normalizeArabicDigits(clean), 10);
  if (!isNaN(num) && String(num) === normalizeArabicDigits(clean)) {
    return 100 + num;
  }

  const firstCharIdx = ARABIC_ALPHABET.indexOf(clean[0]);
  return 500 + (firstCharIdx !== -1 ? firstCharIdx : 50);
}

/**
 * Compare two books primarily by Column, then by Shelf, then by Title
 */
export function compareBooksByShelfLocation(
  a: { shelf_location?: string; column_number?: string; shelf_letter?: string; title?: string; id?: number },
  b: { shelf_location?: string; column_number?: string; shelf_letter?: string; title?: string; id?: number }
): number {
  const locA = parseColumnAndShelf(a.shelf_location || '', a.column_number, a.shelf_letter);
  const locB = parseColumnAndShelf(b.shelf_location || '', b.column_number, b.shelf_letter);

  if (locA.col !== locB.col) {
    return locA.col - locB.col;
  }

  const rankA = getShelfRank(locA.shelf);
  const rankB = getShelfRank(locB.shelf);

  if (rankA !== rankB) {
    return rankA - rankB;
  }

  const shelfCompare = (locA.shelf || '').localeCompare(locB.shelf || '', 'ar');
  if (shelfCompare !== 0) {
    return shelfCompare;
  }

  const titleCompare = (a.title || '').localeCompare(b.title || '', 'ar');
  if (titleCompare !== 0) {
    return titleCompare;
  }

  return (a.id || 0) - (b.id || 0);
}

export function sortBooksByShelfLocation<
  T extends { shelf_location?: string; column_number?: string; shelf_letter?: string; title?: string; id?: number }
>(books: T[]): T[] {
  return [...books].sort(compareBooksByShelfLocation);
}
