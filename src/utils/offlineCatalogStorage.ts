import { Book, Category } from '../types';

const STORAGE_KEY_BOOKS = 'faisal_offline_catalog_books';
const STORAGE_KEY_CATEGORIES = 'faisal_offline_catalog_categories';
const STORAGE_KEY_TIMESTAMP = 'faisal_offline_catalog_last_synced';
const STORAGE_KEY_COUNT = 'faisal_offline_catalog_count';

export interface OfflineCatalogMeta {
  isAvailable: boolean;
  booksCount: number;
  categoriesCount: number;
  lastSynced: string | null;
  lastSyncedFormatted: string | null;
}

export function saveCatalogOffline(books: Book[], categories: Category[]): boolean {
  if (!Array.isArray(books)) return false;
  try {
    const timestamp = new Date().toISOString();
    localStorage.setItem(STORAGE_KEY_BOOKS, JSON.stringify(books));
    localStorage.setItem(STORAGE_KEY_CATEGORIES, JSON.stringify(categories || []));
    localStorage.setItem(STORAGE_KEY_TIMESTAMP, timestamp);
    localStorage.setItem(STORAGE_KEY_COUNT, String(books.length));
    return true;
  } catch (err) {
    console.warn('[OfflineStorage] Error saving offline catalog:', err);
    return false;
  }
}

export function clearCatalogOffline(): void {
  try {
    localStorage.removeItem(STORAGE_KEY_BOOKS);
    localStorage.removeItem(STORAGE_KEY_CATEGORIES);
    localStorage.removeItem(STORAGE_KEY_TIMESTAMP);
    localStorage.removeItem(STORAGE_KEY_COUNT);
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
