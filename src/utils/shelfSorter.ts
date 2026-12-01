/**
 * Utilities for sorting library books by column and shelf location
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

/**
 * Extract column number and shelf letter/name from a shelf location string
 * Examples:
 * "عامود 1 - رف أ - (ملصق: 216 س ع 1)" -> col: 1, shelf: 'أ'
 * "عامود 2 - رف ب" -> col: 2, shelf: 'ب'
 * "1 أ" or "1 - أ" -> col: 1, shelf: 'أ'
 */
export function parseColumnAndShelf(location = ''): ParsedShelfLocation {
  const raw = (location || '').trim();
  let col = 99999;
  let shelf = '';
  let stickerCode: string | undefined;

  // Extract sticker code if present: (ملصق: ...)
  const stickerMatch = raw.match(/\(ملصق:\s*([^)]+)\)/i);
  if (stickerMatch) {
    stickerCode = stickerMatch[1].trim();
  }

  // 1. Check for "عامود X" or "عمود X" or "ع X"
  const colMatch = raw.match(/(?:عامود|عمود|ع)\s*(\d+)/i) || raw.match(/^(\d+)\s*[-/]?\s*([^\d\s]+)/i);
  if (colMatch) {
    col = parseInt(colMatch[1], 10);
  }

  // 2. Check for "رف X"
  const shelfMatch = raw.match(/رف\s+([^\s\-()]+)/i);
  if (shelfMatch) {
    shelf = shelfMatch[1].trim();
  } else if (colMatch && colMatch[2]) {
    shelf = colMatch[2].trim();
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
  // Normalize Alef variations and Taa Marbuta / Ha
  clean = clean.replace(/^[أإآٱ]/, 'ا').replace(/هـ/g, 'ه');

  // Single letter shelf (or هـ)
  if (clean.length === 1 || shelf.trim() === 'هـ') {
    const idx = ARABIC_ALPHABET.indexOf(clean[0]);
    if (idx !== -1) return idx;
  }

  // Numeric shelf
  const num = parseInt(clean, 10);
  if (!isNaN(num) && String(num) === clean) {
    return 100 + num;
  }

  // Multi-word descriptive shelves
  const firstCharIdx = ARABIC_ALPHABET.indexOf(clean[0]);
  return 500 + (firstCharIdx !== -1 ? firstCharIdx : 50);
}

/**
 * Compare two books primarily by Column, then by Shelf, then by Title:
 * 1 أ comes first, then 1 ب, 1 ج ... then 2 أ, 2 ب ...
 */
export function compareBooksByShelfLocation(
  a: { shelf_location?: string; title?: string; id?: number },
  b: { shelf_location?: string; title?: string; id?: number }
): number {
  const locA = parseColumnAndShelf(a.shelf_location || '');
  const locB = parseColumnAndShelf(b.shelf_location || '');

  // 1. Column number ascending (1, 2, 3, 4...)
  if (locA.col !== locB.col) {
    return locA.col - locB.col;
  }

  // 2. Shelf rank ascending (أ، ب، ج، د...)
  const rankA = getShelfRank(locA.shelf);
  const rankB = getShelfRank(locB.shelf);

  if (rankA !== rankB) {
    return rankA - rankB;
  }

  // 3. Exact shelf string compare if ranks match
  const shelfCompare = (locA.shelf || '').localeCompare(locB.shelf || '', 'ar');
  if (shelfCompare !== 0) {
    return shelfCompare;
  }

  // 4. Secondary fallback: Title alphabetical
  const titleCompare = (a.title || '').localeCompare(b.title || '', 'ar');
  if (titleCompare !== 0) {
    return titleCompare;
  }

  return (a.id || 0) - (b.id || 0);
}

/**
 * Sort any book collection by Column then Shelf
 */
export function sortBooksByShelfLocation<T extends { shelf_location?: string; title?: string; id?: number }>(
  books: T[]
): T[] {
  return [...books].sort(compareBooksByShelfLocation);
}
