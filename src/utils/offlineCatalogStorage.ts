import { Book, Category } from '../types';

const STORAGE_KEY_BOOKS = 'faisal_offline_catalog_books';
const STORAGE_KEY_CATEGORIES = 'faisal_offline_catalog_categories';
const STORAGE_KEY_TIMESTAMP = 'faisal_offline_catalog_last_synced';
const STORAGE_KEY_COUNT = 'faisal_offline_catalog_count';
const STORAGE_KEY_FINGERPRINT = 'faisal_offline_catalog_fingerprint';

let idleSaveTimer: ReturnType<typeof setTimeout> | null = null;

export interface OfflineCatalogMeta {
  isAvailable: boolean;
  booksCount: number;
  categoriesCount: number;
  lastSynced: string | null;
  lastSyncedFormatted: string | null;
}

function compactBooksForStorage(books: Book[]): Book[] {
  return books.map((b) => {
    if (b.cover_url && b.cover_url.startsWith('data:image/svg+xml')) {
      const params = new URLSearchParams();
      params.set('t', (b.title || 'كتاب مدرسي').trim().slice(0, 120));
      if (b.author && b.author.trim() && b.author.trim() !== 'المكتبة المدرسية') {
        params.set('a', b.author.trim().slice(0, 80));
      }
      if (b.category_name && b.category_name.trim()) {
        params.set('c', b.category_name.trim().slice(0, 60));
      }
      return {
        ...b,
        cover_url: `/api/books/cover?${params.toString()}`,
      };
    }
    return b;
  });
}

function buildCatalogFingerprint(books: Book[], categories: Category[]): string {
  const firstId = books[0]?.id ?? 0;
  const lastId = books[books.length - 1]?.id ?? 0;
  const availSum = books.reduce((acc, b) => acc + (b.available_copies || 0), 0);
  return `${books.length}:${categories.length}:${firstId}:${lastId}:${availSum}`;
}

export function saveCatalogOffline(books: Book[], categories: Category[], immediate = false): boolean {
  if (!Array.isArray(books)) return false;

  const fingerprint = buildCatalogFingerprint(books, categories || []);
  try {
    const prevFingerprint = localStorage.getItem(STORAGE_KEY_FINGERPRINT);
    if (!immediate && prevFingerprint === fingerprint && localStorage.getItem(STORAGE_KEY_BOOKS)) {
      return true;
    }
  } catch {}

  const writeNow = () => {
    try {
      const timestamp = new Date().toISOString();
      const compactBooks = compactBooksForStorage(books);
      localStorage.setItem(STORAGE_KEY_BOOKS, JSON.stringify(compactBooks));
      localStorage.setItem(STORAGE_KEY_CATEGORIES, JSON.stringify(categories || []));
      localStorage.setItem(STORAGE_KEY_TIMESTAMP, timestamp);
      localStorage.setItem(STORAGE_KEY_COUNT, String(books.length));
      localStorage.setItem(STORAGE_KEY_FINGERPRINT, fingerprint);
    } catch (err) {
      console.warn('[OfflineStorage] Error saving offline catalog:', err);
    }
  };

  if (immediate) {
    if (idleSaveTimer) {
      clearTimeout(idleSaveTimer);
      idleSaveTimer = null;
    }
    writeNow();
    return true;
  }

  // Update lightweight meta immediately so UI indicators reflect sync count without blocking main thread
  try {
    localStorage.setItem(STORAGE_KEY_TIMESTAMP, new Date().toISOString());
    localStorage.setItem(STORAGE_KEY_COUNT, String(books.length));
  } catch {}

  if (idleSaveTimer) clearTimeout(idleSaveTimer);
  idleSaveTimer = setTimeout(() => {
    idleSaveTimer = null;
    if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
      (window as any).requestIdleCallback(writeNow, { timeout: 1000 });
    } else {
      writeNow();
    }
  }, 120);

  return true;
}

export function clearCatalogOffline(): void {
  try {
    if (idleSaveTimer) {
      clearTimeout(idleSaveTimer);
      idleSaveTimer = null;
    }
    localStorage.removeItem(STORAGE_KEY_BOOKS);
    localStorage.removeItem(STORAGE_KEY_CATEGORIES);
    localStorage.removeItem(STORAGE_KEY_TIMESTAMP);
    localStorage.removeItem(STORAGE_KEY_COUNT);
    localStorage.removeItem(STORAGE_KEY_FINGERPRINT);
  } catch (err) {
    console.warn('[OfflineStorage] Error clearing offline catalog:', err);
  }
}

export function loadCatalogOffline(): { books: Book[]; categories: Category[]; lastSynced: string | null } | null {
  try {
    const rawBooks = localStorage.getItem(STORAGE_KEY_BOOKS);
    if (!rawBooks) return null;
    const books = JSON.parse(rawBooks) as Book[];
    if (!Array.isArray(books) || books.length === 0) return null;

    let categories: Category[] = [];
    const rawCats = localStorage.getItem(STORAGE_KEY_CATEGORIES);
    if (rawCats) {
      try {
        categories = JSON.parse(rawCats) as Category[];
      } catch (_) {}
    }

    const lastSynced = localStorage.getItem(STORAGE_KEY_TIMESTAMP);
    return { books, categories, lastSynced };
  } catch (err) {
    console.warn('[OfflineStorage] Error loading offline catalog:', err);
    return null;
  }
}

export function getOfflineCatalogMeta(): OfflineCatalogMeta {
  try {
    const lastSynced = localStorage.getItem(STORAGE_KEY_TIMESTAMP);
    const countStr = localStorage.getItem(STORAGE_KEY_COUNT);
    const booksCount = countStr ? parseInt(countStr, 10) : 0;

    let lastSyncedFormatted: string | null = null;
    if (lastSynced) {
      try {
        const d = new Date(lastSynced);
        lastSyncedFormatted = d.toLocaleDateString('ar-SA', {
          year: 'numeric',
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        });
      } catch (_) {}
    }

    return {
      isAvailable: booksCount > 0,
      booksCount,
      categoriesCount: 0,
      lastSynced,
      lastSyncedFormatted,
    };
  } catch (_) {
    return {
      isAvailable: false,
      booksCount: 0,
      categoriesCount: 0,
      lastSynced: null,
      lastSyncedFormatted: null,
    };
  }
}
