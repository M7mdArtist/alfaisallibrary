/**
 * Server-side Utilities for sorting library books by column and shelf location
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

export function parseColumnAndShelf(location = ''): ParsedShelfLocation {
  const raw = (location || '').trim();
  let col = 99999;
  let shelf = '';
  let stickerCode: string | undefined;

  const stickerMatch = raw.match(/\(ملصق:\s*([^)]+)\)/i);
  if (stickerMatch) {
    stickerCode = stickerMatch[1].trim();
  }

  const colMatch = raw.match(/(?:عامود|عمود|ع)\s*(\d+)/i) || raw.match(/^(\d+)\s*[-/]?\s*([^\d\s]+)/i);
  if (colMatch) {
    col = parseInt(colMatch[1], 10);
  }

  const shelfMatch = raw.match(/رف\s+([^\s\-()]+)/i);
  if (shelfMatch) {
    shelf = shelfMatch[1].trim();
  } else if (colMatch && colMatch[2]) {
    shelf = colMatch[2].trim();
  }

  return { col, shelf, stickerCode, raw };
}

export function getShelfRank(shelf = ''): number {
  if (!shelf) return 9999;

  let clean = shelf.trim().replace(/^رف\s*/, '');
  clean = clean.replace(/^[أإآٱ]/, 'ا').replace(/هـ/g, 'ه');

  if (clean.length === 1 || shelf.trim() === 'هـ') {
    const idx = ARABIC_ALPHABET.indexOf(clean[0]);
    if (idx !== -1) return idx;
  }

  const num = parseInt(clean, 10);
  if (!isNaN(num) && String(num) === clean) {
    return 100 + num;
  }

  const firstCharIdx = ARABIC_ALPHABET.indexOf(clean[0]);
  return 500 + (firstCharIdx !== -1 ? firstCharIdx : 50);
}

export function compareBooksByShelfLocation(
  a: { shelf_location?: string; title?: string; id?: number },
  b: { shelf_location?: string; title?: string; id?: number }
): number {
  const locA = parseColumnAndShelf(a.shelf_location || '');
  const locB = parseColumnAndShelf(b.shelf_location || '');

  // 1. Column number ascending (1, 2, 3...)
  if (locA.col !== locB.col) {
    return locA.col - locB.col;
  }

  // 2. Shelf rank ascending (أ، ب، ج...)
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

export function sortBooksByShelfLocation<T extends { shelf_location?: string; title?: string; id?: number }>(
  books: T[]
): T[] {
  return [...books].sort(compareBooksByShelfLocation);
}
