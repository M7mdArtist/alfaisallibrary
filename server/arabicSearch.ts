import { compareBooksByShelfLocation } from './shelfSorter.ts';

/**
 * Server-side Arabic text normalization and intelligent fuzzy search utilities
 */

export const ARABIC_STOPWORDS = new Set([
  'في', 'من', 'عن', 'على', 'الى', 'الي', 'مع', 'هذا', 'هذه', 'التي', 'الذي',
  'الذين', 'اللاتي', 'ما', 'لا', 'ان', 'او', 'ثم', 'هو', 'هي', 'له', 'لها',
  'بين', 'كل', 'قد', 'كان', 'كانت', 'انها', 'انه', 'حتى', 'اذا', 'عند'
]);

export function normalizeArabic(text: string | null | undefined): string {
  if (!text) return '';
  return text
    .toString()
    .toLowerCase()
    // Remove Tashkeel (harakat)
    .replace(/[\u064B-\u0652\u0670\u0653\u0654\u0655]/g, '')
    // Remove Tatweel / Kashida (ـ)
    .replace(/\u0640/g, '')
    // Normalize Alef variations (أ, إ, آ, ٱ -> ا)
    .replace(/[أإآٱ]/g, 'ا')
    // Normalize Yaa / Alef Maqsura / Nabira (ى, ئ -> ي)
    .replace(/[ىئ]/g, 'ي')
    // Normalize Taa Marbuta (ة -> ه)
    .replace(/ة/g, 'ه')
    // Normalize Waw with Hamza (ؤ -> و)
    .replace(/ؤ/g, 'و')
    // Normalize Eastern Arabic numbers
    .replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d).toString())
    // Replace punctuation with space
    .replace(/[(),:;.\-_/\\\[\]{}""'']/g, ' ')
    // Collapse multiple whitespace
    .replace(/\s+/g, ' ')
    .trim();
}

export function stripLeadingAl(word: string): string {
  if (!word) return '';
  if (word.startsWith('ال') && word.length > 3) {
    return word.slice(2);
  }
  return word;
}

export function matchesArabic(target: string | undefined | null, query: string): boolean {
  if (!query || !query.trim()) return true;
  if (!target) return false;

  const normTarget = normalizeArabic(target);
  const normQuery = normalizeArabic(query);

  if (!normTarget || !normQuery) return false;

  if (normTarget.includes(normQuery)) return true;

  const normQueryNoAl = normQuery.split(' ').map(stripLeadingAl).join(' ');
  if (normQueryNoAl && normTarget.includes(normQueryNoAl)) return true;

  const targetWords = normTarget.split(' ').filter(Boolean);
  const targetWordsNoAl = targetWords.map(stripLeadingAl);

  const rawQueryTokens = normQuery.split(' ').filter(Boolean);
  const significantTokens = rawQueryTokens.filter((t) => !ARABIC_STOPWORDS.has(t) && t.length > 1);
  const queryTokens = significantTokens.length > 0 ? significantTokens : rawQueryTokens;

  return queryTokens.every((token) => {
    if (normTarget.includes(token)) return true;

    const tokenNoAl = stripLeadingAl(token);
    if (tokenNoAl !== token && normTarget.includes(tokenNoAl)) return true;

    return targetWords.some((tWord, idx) => {
      const tWordNoAl = targetWordsNoAl[idx];
      return (
        tWord === token ||
        tWord === tokenNoAl ||
        tWordNoAl === tokenNoAl ||
        (token.length >= 3 && tWord.includes(token)) ||
        (tokenNoAl.length >= 3 && tWordNoAl.includes(tokenNoAl))
      );
    });
  });
}

export interface BookSearchable {
  id: number;
  title: string;
  author?: string;
  barcode?: string;
  isbn?: string;
  dewey_code?: string;
  call_number?: string;
  shelf_location?: string;
  category_name?: string;
  [key: string]: any;
}

export interface BookSearchOptions {
  includeShelfLocation?: boolean;
}

export function searchAndRankBooks<T extends BookSearchable>(
  books: T[],
  rawQuery: string,
  options?: BookSearchOptions
): T[] {
  if (!rawQuery || !rawQuery.trim()) return books;

  const q = rawQuery.trim();
  const qLower = q.toLowerCase();
  const normQ = normalizeArabic(q);
  if (!normQ) return books;

  const allTokens = normQ.split(' ').filter(Boolean);
  const significantTokens = allTokens.filter((t) => !ARABIC_STOPWORDS.has(t) && t.length > 1);
  const searchTokens = significantTokens.length > 0 ? significantTokens : allTokens;

  return books
    .map((b) => {
      const normTitle = normalizeArabic(b.title || '');
      const normAuthor = normalizeArabic(b.author || '');
      const barcode = (b.barcode || '').toLowerCase().trim();
      const isbn = (b.isbn || '').toLowerCase().trim();
      const dewey = (b.dewey_code || '').toString().trim();
      const callNumber = (b.call_number || '').toLowerCase().trim();

      let score = 0;

      // 1. Exact unique identifier matches
      if (barcode === qLower || isbn === qLower || dewey === q || callNumber === qLower) {
        return { item: b, score: 10000 };
      }

      // Barcode / ISBN partial match ONLY if query is an alphanumeric code / scanner input (not Arabic word)
      const isCodeQuery = /^[a-zA-Z0-9\-_#]+$/.test(q);
      const isDeweyQuery = /^\d{2,4}(\.\d+)?$/.test(q.trim());

      if (isCodeQuery && q.length >= 3) {
        if (barcode.includes(qLower) || (isbn && isbn.includes(qLower))) {
          score += 8500;
        }
      }
      if (isDeweyQuery) {
        if (dewey === q.trim() || dewey.startsWith(q.trim())) {
          score += 8000;
        }
      }

      // 2. Exact Title match
      if (normTitle === normQ) {
        return { item: b, score: 9500 };
      }

      // 3. Title Starts With Full Query
      if (normTitle.startsWith(normQ)) {
        score += 6500;
      }
      // 4. Title Contains Full Query Phrase
      else if (normTitle.includes(normQ)) {
        score += 5000;
      }

      // 5. Keyword Token Matching in Title
      const titleWords = normTitle.split(' ').filter(Boolean);
      const titleWordsNoAl = titleWords.map(stripLeadingAl);

      const matchedTitleTokens = searchTokens.filter((token) => {
        const tokenNoAl = stripLeadingAl(token);
        return titleWords.some((tw, i) => {
          const twNoAl = titleWordsNoAl[i];
          return (
            tw === token ||
            tw === tokenNoAl ||
            twNoAl === tokenNoAl ||
            (token.length >= 3 && tw.includes(token)) ||
            (tokenNoAl.length >= 3 && twNoAl.includes(tokenNoAl))
          );
        });
      });

      // 6. Keyword Token Matching in Author (excluding generic placeholder authors)
      const rawAuthor = (b.author || '').trim();
      const isPlaceholderAuthor =
        rawAuthor === 'المكتبة المدرسية' ||
        rawAuthor === 'المكتبه المدرسيه' ||
        rawAuthor === 'غير محدد';
      const cleanNormAuthor = isPlaceholderAuthor ? '' : normAuthor;

      let matchedAuthorTokens: string[] = [];
      if (cleanNormAuthor) {
        const authorWords = cleanNormAuthor.split(' ').filter(Boolean);
        const authorWordsNoAl = authorWords.map(stripLeadingAl);

        matchedAuthorTokens = searchTokens.filter((token) => {
          const tokenNoAl = stripLeadingAl(token);
          return authorWords.some((aw, i) => {
            const awNoAl = authorWordsNoAl[i];
            return (
              aw === token ||
              aw === tokenNoAl ||
              awNoAl === tokenNoAl ||
              (token.length >= 3 && aw.includes(token)) ||
              (tokenNoAl.length >= 3 && awNoAl.includes(tokenNoAl))
            );
          });
        });
      }

      const allTokensInTitle = matchedTitleTokens.length === searchTokens.length;
      const allTokensInAuthor = cleanNormAuthor.length > 0 && matchedAuthorTokens.length === searchTokens.length;
      const allTokensAcrossBoth = searchTokens.every(
        (token) => matchedTitleTokens.includes(token) || matchedAuthorTokens.includes(token)
      );

      if (allTokensInTitle) {
        score += 3500 + matchedTitleTokens.length * 300;
      } else if (allTokensInAuthor) {
        score += 2500 + matchedAuthorTokens.length * 200;
      } else if (allTokensAcrossBoth) {
        score += 2000;
      } else {
        if (searchTokens.length >= 4) {
          const matchedCount = searchTokens.filter(
            (token) => matchedTitleTokens.includes(token) || matchedAuthorTokens.includes(token)
          ).length;
          if (matchedCount >= Math.ceil(searchTokens.length * 0.75)) {
            score += 1500;
          } else {
            score = 0;
          }
        } else if (searchTokens.length > 1) {
          score = 0;
        } else if (matchedTitleTokens.length > 0) {
          score += 1000;
        } else if (matchedAuthorTokens.length > 0) {
          score += 500;
        }
      }

      // 7. Shelf location match (only when specifically included, and query indicates shelf/location search)
      if (options?.includeShelfLocation && b.shelf_location) {
        const normShelf = normalizeArabic(b.shelf_location);
        const hasShelfIndicator =
          normQ.includes('رف') ||
          normQ.includes('عامود') ||
          normQ.includes('مستودع') ||
          normQ.includes('دولاب') ||
          normQ.includes('جناح') ||
          normQ.includes('طابق') ||
          normQ.includes('قسم');

        if (hasShelfIndicator && normShelf.includes(normQ)) {
          score = Math.max(score, 100);
        }
      }

      return { item: b, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return compareBooksByShelfLocation(a.item, b.item);
    })
    .map((x) => x.item);
}
