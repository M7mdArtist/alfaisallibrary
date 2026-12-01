import { compareBooksByShelfLocation } from './shelfSorter';

/**
 * Arabic text normalization and intelligent fuzzy search utilities
 * Provides high-precision Arabic search:
 * - Unifies Alef variations (أ, إ, آ, ٱ -> ا) - e.g. "قرآن" matches "قران"
 * - Unifies Yaa & Alef Maqsura (ى, ئ -> ي) - e.g. "البخاري" matches "البخارى"
 * - Unifies Taa Marbuta & Haa (ة -> ه) - e.g. "مكتبة" matches "مكتبه", "سيرة" matches "سيره"
 * - Unifies Waw with Hamza (ؤ -> و) - e.g. "مؤلف" matches "مولف"
 * - Strips all Tashkeel / Harakat (َ ً ُ ٌ ِ ٍ ْ ّ)
 * - Strips Tatweel / Kashida (ـ)
 * - Normalizes Eastern Arabic-Indic numerals (٠-٩ -> 0-9)
 * - Definite article (الـ) tolerance: searches for "قران" match "القرآن" and vice-versa
 * - Multi-word keyword search with Arabic stop-word filtering and strict relevance ranking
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
    // Replace punctuation with spaces for clean tokenization
    .replace(/[(),:;.\-_/\\\[\]{}""'']/g, ' ')
    // Collapse multiple whitespace
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Strips leading definite article "الـ" if word is sufficiently long (>= 4 chars)
 * (e.g. "القران" -> "قران", "الكريم" -> "كريم", but preserves short words like "الف")
 */
export function stripLeadingAl(word: string): string {
  if (!word) return '';
  if (word.startsWith('ال') && word.length > 3) {
    return word.slice(2);
  }
  return word;
}

/**
 * Checks if target string matches query using Arabic linguistic normalization.
 * Matches if:
 * 1. Full normalized query is a substring of target, OR
 * 2. Every significant token in query is found in the target string.
 */
export function matchesArabic(target: string | undefined | null, query: string): boolean {
  if (!query || !query.trim()) return true;
  if (!target) return false;

  const normTarget = normalizeArabic(target);
  const normQuery = normalizeArabic(query);

  if (!normTarget || !normQuery) return false;

  // Direct substring match after full normalization
  if (normTarget.includes(normQuery)) return true;

  // Check with leading 'ال' stripped from query words
  const normQueryNoAl = normQuery.split(' ').map(stripLeadingAl).join(' ');
  if (normQueryNoAl && normTarget.includes(normQueryNoAl)) return true;

  // Tokenize target into words
  const targetWords = normTarget.split(' ').filter(Boolean);
  const targetWordsNoAl = targetWords.map(stripLeadingAl);

  // Tokenize query into words
  const rawQueryTokens = normQuery.split(' ').filter(Boolean);
  const significantTokens = rawQueryTokens.filter((t) => !ARABIC_STOPWORDS.has(t) && t.length > 1);
  const queryTokens = significantTokens.length > 0 ? significantTokens : rawQueryTokens;

  return queryTokens.every((token) => {
    // 1. Direct inclusion of token in target string
    if (normTarget.includes(token)) return true;

    // 2. Token without 'ال' included in target string
    const tokenNoAl = stripLeadingAl(token);
    if (tokenNoAl !== token && normTarget.includes(tokenNoAl)) return true;

    // 3. Match against any individual target word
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

/**
 * Extracts displayable spine sticker code from book metadata
 * (e.g. "116 س ع ا" or "106 ج ب ج")
 */
export function getBookStickerCode(b: { shelf_location?: string; description?: string; dewey_code?: string; call_number?: string }): string | null {
  if (b.shelf_location) {
    const m1 = b.shelf_location.match(/\(ملصق:\s*([^)]+)\)/i);
    if (m1 && m1[1]) return m1[1].trim();
    const m2 = b.shelf_location.match(/ملصق\s*[:\-]?\s*([^|\-\n()]+)/i);
    if (m2 && m2[1]) return m2[1].trim();
  }
  if (b.description) {
    const m = b.description.match(/(?:ملصق الكعب|رمز الملصق|ملصق)\s*[:\-]?\s*([^|\-\n()]+)/i);
    if (m && m[1]) return m[1].trim();
  }
  if (b.dewey_code && b.dewey_code.trim()) {
    return b.dewey_code.trim();
  }
  if (b.call_number && b.call_number.trim()) {
    return b.call_number.trim();
  }
  return null;
}

/**
 * Extracts all candidate sticker signatures from book
 */
export function extractStickersFromBook(b: BookSearchable): Array<{
  raw: string;
  letters: string;
  digits: string;
}> {
  const stickers: Array<{ raw: string; letters: string; digits: string }> = [];

  const addCandidate = (rawText?: string | null) => {
    if (!rawText) return;
    const clean = rawText.trim();
    if (!clean) return;
    const norm = normalizeArabic(clean);
    const digits = norm.replace(/[^0-9]/g, '');
    const letters = norm.replace(/[^ء-يa-zA-Z]/g, '');
    if (digits || letters) {
      stickers.push({ raw: clean, letters, digits });
    }
  };

  // 1. From shelf_location: (ملصق: ...)
  if (b.shelf_location) {
    const m1 = b.shelf_location.match(/\(ملصق:\s*([^)]+)\)/i);
    if (m1) addCandidate(m1[1]);

    const m2 = b.shelf_location.match(/ملصق\s*[:\-]?\s*([^|\-\n()]+)/i);
    if (m2) addCandidate(m2[1]);
  }

  // 2. From description: ملصق الكعب: ...
  if (b.description) {
    const mDesc = b.description.match(/(?:ملصق الكعب|رمز الملصق|ملصق)\s*[:\-]?\s*([^|\-\n()]+)/i);
    if (mDesc) addCandidate(mDesc[1]);
  }

  // 3. From call_number
  if (b.call_number) {
    addCandidate(b.call_number);
  }

  // 4. From dewey_code + synthetic initials (author/title)
  if (b.dewey_code) {
    addCandidate(b.dewey_code);
    const cleanAuth = normalizeArabic(b.author || '').replace(/[^ء-ي]/g, '');
    const cleanTitle = normalizeArabic(b.title || '').replace(/^ال/, '').replace(/[^ء-ي]/g, '');
    if (cleanAuth.length >= 2 && cleanTitle.length >= 1) {
      const syntheticLetters = cleanAuth.slice(0, 2) + cleanTitle.slice(0, 1);
      addCandidate(`${b.dewey_code} ${syntheticLetters}`);
    }
  }

  return stickers;
}

/**
 * Searches and ranks books with high precision relevance scoring:
 * - Exact Spine Sticker / Call Label match (e.g. "سعا116", "س ع ا 116", "116سعا"): Highest priority
 * - Exact Barcode / ISBN / Dewey match: Top priority
 * - Exact title match: Very high priority
 * - Title contains full phrase or all significant keywords: High priority
 * - Author contains all significant keywords: High priority
 * - Strict multi-word matching: Multi-token queries require all tokens to match
 *   preventing 70+ random results from single prepositions or common letters.
 */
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

  // Clean query for sticker extraction (strip words like ملصق, كعب, رمز)
  const cleanedNormQ = normQ.replace(/\b(?:ملصق|كعب|رمز|بطاقه|رقم)\b/g, ' ').replace(/\s+/g, ' ').trim();
  const queryDigits = cleanedNormQ.replace(/[^0-9]/g, '');
  const queryLetters = cleanedNormQ.replace(/[^ء-يa-zA-Z]/g, '');
  const queryCompact = cleanedNormQ.replace(/[^0-9ء-يa-zA-Z]/g, '');
  const isStickerHybridQuery = queryDigits.length >= 1 && queryLetters.length >= 1;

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

      // --- 0. Spine Sticker / Call Number Match (ملصق كعب الكتاب - أولوية قصوى) ---
      const bookStickers = extractStickersFromBook(b);
      for (const cand of bookStickers) {
        if (isStickerHybridQuery) {
          // Exact letters + exact digits (e.g. "سعا116" or "س ع ا 116" vs "116 س ع ا")
          if (cand.digits === queryDigits && cand.letters === queryLetters) {
            return { item: b, score: 25000 };
          }
          // Exact digits + letters prefix or suffix
          if (cand.digits === queryDigits && (cand.letters.startsWith(queryLetters) || queryLetters.startsWith(cand.letters))) {
            score = Math.max(score, 20000);
          } else if (cand.digits === queryDigits && cand.letters.includes(queryLetters)) {
            score = Math.max(score, 18000);
          } else if (cand.letters === queryLetters && (cand.digits.startsWith(queryDigits) || queryDigits.startsWith(cand.digits))) {
            score = Math.max(score, 17000);
          }
        } else if (queryDigits.length >= 2 && queryLetters.length === 0) {
          // Pure digits query matching sticker
          if (cand.digits === queryDigits) {
            score = Math.max(score, 8800);
          } else if (cand.digits.startsWith(queryDigits)) {
            score = Math.max(score, 8200);
          }
        } else if (queryLetters.length >= 2 && queryLetters.length <= 4 && queryDigits.length === 0) {
          // Pure 2-4 letters query matching sticker letters
          if (cand.letters === queryLetters) {
            score = Math.max(score, 9200);
          } else if (cand.letters.startsWith(queryLetters)) {
            score = Math.max(score, 7800);
          }
        }
      }

      // Check shelf_location and description directly for compact sticker sequence
      if (queryCompact.length >= 3) {
        const normShelf = normalizeArabic(b.shelf_location || '').replace(/[^0-9ء-يa-zA-Z]/g, '');
        const normDesc = normalizeArabic(b.description || '').replace(/[^0-9ء-يa-zA-Z]/g, '');
        if (normShelf.includes(queryCompact) || normDesc.includes(queryCompact)) {
          return { item: b, score: 22000 };
        }
      }

      // If sticker matched with high confidence, return immediately
      if (score >= 17000) {
        return { item: b, score };
      }

      // 1. Exact Unique Identifier Matches (Top Priority)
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

      // 2. Exact Title Match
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
        // Multi-word search requires all tokens to be accounted for.
        // For long queries (4+ words), allow matching at least 75% of tokens.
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
          // If query has 2 or 3 words and they don't match, do not pollute results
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
