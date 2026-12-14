import React, { useState, useMemo, useEffect, useDeferredValue, lazy, Suspense } from 'react';
import { PlusCircle, Book, Tag, Printer, Trash2, Edit3, Check, Layers, RefreshCw, FileSpreadsheet, X, AlertCircle, Sparkles, FolderPlus, Search, CheckCircle2, Image as ImageIcon, SlidersHorizontal, RotateCcw, Filter, Bookmark, Columns3, MapPin } from 'lucide-react';
import { Book as BookType, Category } from '../types';
import { matchesArabic, searchAndRankBooks, getBookStickerCode } from '../utils/arabicSearch';

const GoogleSheetsImporterModal = lazy(() =>
  import('./GoogleSheetsImporterModal').then((m) => ({ default: m.GoogleSheetsImporterModal }))
);
import {
  sortBooksByShelfLocation,
  parseColumnAndShelf,
  sanitizeColumnNumber,
  sanitizeShelfLetter,
  formatColumnAndShelfLocation,
  COMMON_SHELF_LETTERS,
} from '../utils/shelfSorter';
import { evaluateExternalBorrowRestriction } from '../utils/borrowRestrictions';
import { BookSpineInput, QuickSpineModal, SpineLabelData, parseSpineCode, formatSpineCode } from './BookSpineEditor';

export interface SyncBookLocationsResult {
  success: boolean;
  totalBooks?: number;
  syncedCount?: number;
  alreadySyncedCount?: number;
  missingCount?: number;
  missingBooks?: Array<{
    id: number;
    title: string;
    author: string;
    shelf_location?: string;
    column_number?: string;
    shelf_letter?: string;
  }>;
  message?: string;
  error?: string;
}

interface CatalogingModuleProps {
  books: BookType[];
  categories: Category[];
  siteSettings?: Record<string, any> | null;
  onAddBook: (bookData: Partial<BookType>) => Promise<boolean>;
  onUpdateBook: (id: number, bookData: Partial<BookType>) => Promise<boolean>;
  onDeleteBook: (id: number) => Promise<boolean>;
  onBulkImportBooks?: (books: Partial<BookType>[]) => Promise<{ success: boolean; count: number; message?: string }>;
  onRefreshCategories?: () => void;
  onClearAllBooks?: () => Promise<boolean>;
  onRecalculateLibrary?: () => Promise<any>;
  onSyncBookLocations?: (
    updates?: Array<{ id: number; column_number?: string; shelf_letter?: string; shelf_location?: string }>
  ) => Promise<SyncBookLocationsResult>;
}

export const CatalogingModule: React.FC<CatalogingModuleProps> = ({
  books,
  categories,
  siteSettings,
  onAddBook,
  onUpdateBook,
  onDeleteBook,
  onBulkImportBooks,
  onRefreshCategories,
  onClearAllBooks,
  onRecalculateLibrary,
  onSyncBookLocations,
}) => {
  const [isAddingNew, setIsAddingNew] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [printModalBook, setPrintModalBook] = useState<BookType | null>(null);
  const [isImporterOpen, setIsImporterOpen] = useState(false);
  const [isClearConfirmOpen, setIsClearConfirmOpen] = useState(false);
  const [isClearingAll, setIsClearingAll] = useState(false);

  // Sync Existing Book Locations Modal State
  const [isSyncLocationsOpen, setIsSyncLocationsOpen] = useState(false);
  const [isSyncingLocations, setIsSyncingLocations] = useState(false);
  const [syncLocationsResult, setSyncLocationsResult] = useState<SyncBookLocationsResult | null>(null);
  const [manualLocationEdits, setManualLocationEdits] = useState<Record<number, { col: string; letter: string }>>({});

  // Category Manager Modal State
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [catNameInput, setCatNameInput] = useState('');
  const [catColorInput, setCatColorInput] = useState('#2563eb');
  const [catDescInput, setCatDescInput] = useState('');
  const [editingCat, setEditingCat] = useState<Category | null>(null);
  const [isCatSubmitting, setIsCatSubmitting] = useState(false);
  const [isRecalculatingCats, setIsRecalculatingCats] = useState(false);
  const [catMsg, setCatMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Form State
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [isbn, setIsbn] = useState('');
  const [publisher, setPublisher] = useState('');
  const [publishYear, setPublishYear] = useState<number | ''>('');
  const [categoryId, setCategoryId] = useState<number | ''>(categories[0]?.id || '');
  const [columnNumber, setColumnNumber] = useState('');
  const [shelfLetter, setShelfLetter] = useState('');
  const [shelfLocation, setShelfLocation] = useState('');
  const [showCustomShelfNote, setShowCustomShelfNote] = useState(false);
  const [totalCopies, setTotalCopies] = useState<number>(1);
  const [barcode, setBarcode] = useState(`BOOK-${Math.floor(100000 + Math.random() * 900000)}`);
  const [coverUrl, setCoverUrl] = useState('');
  const [description, setDescription] = useState('');
  const [pages, setPages] = useState<number | ''>('');
  const [catalogSearch, setCatalogSearch] = useState('');
  const deferredCatalogSearch = useDeferredValue(catalogSearch);

  const computedShelfLocation = useMemo(() => {
    const cleanCol = sanitizeColumnNumber(columnNumber);
    const cleanLetter = sanitizeShelfLetter(shelfLetter);
    if (cleanCol || cleanLetter) {
      return formatColumnAndShelfLocation({
        columnNumber: cleanCol || undefined,
        shelfLetter: cleanLetter || undefined,
      });
    }
    return shelfLocation.trim() || 'المكتبة المدرسية';
  }, [columnNumber, shelfLetter, shelfLocation]);

  const locationStats = useMemo(() => {
    const missingList: Array<{
      id: number;
      title: string;
      author: string;
      shelf_location?: string;
      column_number: string;
      shelf_letter: string;
    }> = [];
    let withBoth = 0;

    for (const b of books) {
      const parsed = parseColumnAndShelf(b.shelf_location || '', b.column_number, b.shelf_letter);
      const col = sanitizeColumnNumber(b.column_number) || (parsed.col < 99999 ? String(parsed.col) : '');
      const letter = sanitizeShelfLetter(b.shelf_letter) || sanitizeShelfLetter(parsed.shelf);
      if (col && letter) {
        withBoth++;
      } else {
        missingList.push({
          id: b.id,
          title: b.title,
          author: b.author,
          shelf_location: b.shelf_location,
          column_number: col,
          shelf_letter: letter,
        });
      }
    }

    return {
      total: books.length,
      withBoth,
      missingCount: missingList.length,
      missingList,
    };
  }, [books]);

  // Book Spine Label State (كعب الكتاب: خانة للرقم و 3 خانات للحروف وكعب مخصص مختلف)
  const [spineData, setSpineData] = useState<SpineLabelData>({
    number: '',
    letter1: '',
    letter2: '',
    letter3: '',
    isCustomDistinct: false,
    customStyle: 'standard',
    customPrefix: '',
    colorTag: '#2563eb',
    customFreeText: ''
  });
  const [quickSpineBook, setQuickSpineBook] = useState<BookType | null>(null);

  // Advanced Book Search State (خانة البحث المتقدم في مقتنيات الكتب عند الإداريين)
  const [showAdvBookSearch, setShowAdvBookSearch] = useState(false);
  const [advBookTitle, setAdvBookTitle] = useState('');
  const [advBookAuthor, setAdvBookAuthor] = useState('');
  const [advBookCatId, setAdvBookCatId] = useState<number | 'all'>('all');
  const [advBookShelf, setAdvBookShelf] = useState('');
  const [advBookBarcode, setAdvBookBarcode] = useState('');
  const [advBookAvailableOnly, setAdvBookAvailableOnly] = useState(false);
  const [advBookExternalOnly, setAdvBookExternalOnly] = useState(false);
  const [advBookYear, setAdvBookYear] = useState('');

  const activeAdvBookFilterCount = [
    advBookTitle.trim(),
    advBookAuthor.trim(),
    advBookCatId !== 'all',
    advBookShelf.trim(),
    advBookBarcode.trim(),
    advBookAvailableOnly,
    advBookExternalOnly,
    advBookYear.trim(),
  ].filter(Boolean).length;

  const handleResetAdvBookSearch = () => {
    setAdvBookTitle('');
    setAdvBookAuthor('');
    setAdvBookCatId('all');
    setAdvBookShelf('');
    setAdvBookBarcode('');
    setAdvBookAvailableOnly(false);
    setAdvBookExternalOnly(false);
    setAdvBookYear('');
  };

  // Auto-search Cover matching title State
  const [isSearchingCover, setIsSearchingCover] = useState(false);
  const [coverCandidates, setCoverCandidates] = useState<Array<{ url: string; title: string; source: string }>>([]);
  const [coverSearchMsg, setCoverSearchMsg] = useState<string | null>(null);

  const displayedBooks = useMemo(() => {
    let result = [...books];

    // Advanced search criteria
    if (advBookCatId !== 'all') {
      result = result.filter((b) => b.category_id === advBookCatId);
    }
    if (advBookAvailableOnly) {
      result = result.filter((b) => (b.available_copies ?? b.total_copies ?? 0) > 0);
    }
    if (advBookExternalOnly) {
      result = result.filter(
        (b) =>
          (b.available_copies ?? b.total_copies ?? 0) > 0 &&
          !evaluateExternalBorrowRestriction(b, siteSettings, { isStaffAction: false }).blocked
      );
    }
    if (advBookTitle.trim()) {
      result = result.filter((b) => matchesArabic(b.title || '', advBookTitle.trim()));
    }
    if (advBookAuthor.trim()) {
      result = result.filter((b) => matchesArabic(b.author || '', advBookAuthor.trim()));
    }
    if (advBookShelf.trim()) {
      result = result.filter((b) => matchesArabic(b.shelf_location || '', advBookShelf.trim()));
    }
    if (advBookBarcode.trim()) {
      const qCode = advBookBarcode.trim().toLowerCase();
      result = result.filter((b) =>
        (b.barcode && b.barcode.toLowerCase().includes(qCode)) ||
        (b.isbn && b.isbn.toLowerCase().includes(qCode))
      );
    }
    if (advBookYear.trim()) {
      result = result.filter((b) => String(b.publish_year || '').includes(advBookYear.trim()));
    }

    const trimmedSearch = deferredCatalogSearch.trim();
    if (!trimmedSearch) return sortBooksByShelfLocation(result);
    return searchAndRankBooks(result, trimmedSearch, { includeShelfLocation: true });
  }, [books, deferredCatalogSearch, advBookCatId, advBookAvailableOnly, advBookExternalOnly, siteSettings, advBookTitle, advBookAuthor, advBookShelf, advBookBarcode, advBookYear]);

  const ITEMS_PER_PAGE = 25;
  const [currentPage, setCurrentPage] = useState(1);

  useEffect(() => {
    setCurrentPage(1);
  }, [catalogSearch, advBookCatId, advBookAvailableOnly, advBookTitle, advBookAuthor, advBookShelf, advBookBarcode, advBookYear]);

  const totalPages = Math.max(1, Math.ceil(displayedBooks.length / ITEMS_PER_PAGE));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedBooks = useMemo(
    () => displayedBooks.slice((safePage - 1) * ITEMS_PER_PAGE, safePage * ITEMS_PER_PAGE),
    [displayedBooks, safePage]
  );

  const handleSearchCover = async (searchTitle = title, searchAuthor = author) => {
    const qTitle = searchTitle.trim();
    if (!qTitle) return;
    setIsSearchingCover(true);
    setCoverSearchMsg(null);
    try {
      const selectedCat = categories.find((c) => c.id === categoryId);
      const res = await fetch(
        `/api/books/search-cover?title=${encodeURIComponent(qTitle)}&author=${encodeURIComponent(searchAuthor.trim())}&category=${encodeURIComponent(selectedCat?.name || '')}`
      );
      const data = await res.json();
      if (res.ok && data.coverUrl) {
        setCoverUrl(data.coverUrl);
        setCoverCandidates(data.candidates || []);
        const primarySource = data.candidates?.[0]?.source || 'المكتبة';
        setCoverSearchMsg(`تم العثور على أقرب صورة مطابقة لعنوان الكتاب من (${primarySource})`);
      } else {
        setCoverSearchMsg('تم توليد غلاف مخصص أنيق للعنوان.');
      }
    } catch {
      setCoverSearchMsg('تعذر البحث عن غلاف عبر الإنترنت، تم استخدام الغلاف المخصص.');
    } finally {
      setIsSearchingCover(false);
    }
  };

  // Debounced auto-search when title changes on new book
  useEffect(() => {
    if (editingId) return;
    const cleanT = title.trim();
    if (!cleanT || cleanT.length < 2) return;

    const timer = setTimeout(() => {
      // Only auto-search if user hasn't typed a custom external URL
      if (!coverUrl || coverUrl.startsWith('data:image/svg')) {
        handleSearchCover(cleanT, author);
      }
    }, 700);

    return () => clearTimeout(timer);
  }, [title]);

  const updateShelfWithSpine = (shelf: string, spineCode: string) => {
    if (!spineCode) return shelf;
    if (/\(ملصق:\s*[^)]+\)/i.test(shelf)) {
      return shelf.replace(/\(ملصق:\s*[^)]+\)/i, `(ملصق: ${spineCode})`);
    }
    if (shelf.trim()) {
      return `${shelf.trim()} - (ملصق: ${spineCode})`;
    }
    return `(ملصق: ${spineCode})`;
  };

  const updateDescWithSpine = (desc: string, spineCode: string) => {
    if (!spineCode) return desc;
    if (/ملصق الكعب:\s*[^|\n]+/i.test(desc)) {
      return desc.replace(/ملصق الكعب:\s*[^|\n]+/i, `ملصق الكعب: ${spineCode}`);
    }
    if (desc.trim()) {
      return `ملصق الكعب: ${spineCode} | ${desc.trim()}`;
    }
    return `ملصق الكعب: ${spineCode}`;
  };

  const handleSaveQuickSpine = async (bookId: number, newSpineData: SpineLabelData): Promise<boolean> => {
    try {
      const targetBook = books.find((b) => b.id === bookId);
      if (!targetBook) return false;
      const newSpineCode = formatSpineCode(newSpineData);
      const updatedShelf = updateShelfWithSpine(targetBook.shelf_location || '', newSpineCode);
      const updatedDesc = updateDescWithSpine(targetBook.description || '', newSpineCode);
      const ok = await onUpdateBook(bookId, {
        dewey_code: newSpineData.number || newSpineCode,
        shelf_location: updatedShelf,
        description: updatedDesc
      });
      if (ok) {
        if (printModalBook && printModalBook.id === bookId) {
          setPrintModalBook({
            ...printModalBook,
            dewey_code: newSpineData.number || newSpineCode,
            shelf_location: updatedShelf,
            description: updatedDesc
          });
        }
      }
      return !!ok;
    } catch (err) {
      console.error('Failed to quick-save spine:', err);
      return false;
    }
  };

  const resetForm = () => {
    setTitle('');
    setAuthor('');
    setIsbn('');
    setPublisher('');
    setPublishYear('');
    setCategoryId(categories[0]?.id || '');
    setColumnNumber('');
    setShelfLetter('');
    setShelfLocation('');
    setShowCustomShelfNote(false);
    setTotalCopies(1);
    setBarcode(`BOOK-${Math.floor(100000 + Math.random() * 900000)}`);
    setCoverUrl('');
    setDescription('');
    setPages('');
    setEditingId(null);
    setCoverCandidates([]);
    setCoverSearchMsg(null);
    setSpineData({
      number: '',
      letter1: '',
      letter2: '',
      letter3: '',
      isCustomDistinct: false,
      customStyle: 'standard',
      customPrefix: '',
      colorTag: '#2563eb',
      customFreeText: ''
    });
  };

  const handleGenerateBarcode = () => {
    setBarcode(`BOOK-${Math.floor(100000 + Math.random() * 900000)}`);
  };

  // Category CRUD Handlers
  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catNameInput.trim()) return;

    setIsCatSubmitting(true);
    setCatMsg(null);
    try {
      if (editingCat) {
        const res = await fetch(`/api/categories/${editingCat.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: catNameInput.trim(),
            color: catColorInput,
            description: catDescInput.trim(),
          }),
        });
        if (!res.ok) throw new Error('تعذر تحديث بيانات القسم');
        setCatMsg({ type: 'success', text: `تم تحديث قسم "${catNameInput.trim()}" بنجاح` });
        setEditingCat(null);
      } else {
        const res = await fetch('/api/categories', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: catNameInput.trim(),
            color: catColorInput,
            description: catDescInput.trim(),
          }),
        });
        if (!res.ok) throw new Error('تعذر إضافة القسم الجديد');
        const createdCat = await res.json();
        setCatMsg({ type: 'success', text: `تمت إضافة قسم "${createdCat.name}" بنجاح` });
        setCategoryId(createdCat.id);
      }
      setCatNameInput('');
      setCatDescInput('');
      setCatColorInput('#2563eb');
      if (onRefreshCategories) {
        onRefreshCategories();
      }
    } catch (err: any) {
      setCatMsg({ type: 'error', text: err.message || 'حدث خطأ أثناء حفظ القسم' });
    } finally {
      setIsCatSubmitting(false);
    }
  };

  const handleDeleteCategory = async (id: number, name: string) => {
    if (!confirm(`هل أنت متأكد من حذف قسم "${name}"؟ الكتب المسجلة تحته ستظل محفوظة ولكن بدون قسم محدد.`)) {
      return;
    }
    setIsCatSubmitting(true);
    setCatMsg(null);
    try {
      const res = await fetch(`/api/categories/${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('تعذر حذف القسم');
      setCatMsg({ type: 'success', text: `تم حذف قسم "${name}" بنجاح` });
      if (categoryId === id) {
        setCategoryId('');
      }
      if (onRefreshCategories) {
        onRefreshCategories();
      }
    } catch (err: any) {
      setCatMsg({ type: 'error', text: err.message || 'حدث خطأ أثناء حذف القسم' });
    } finally {
      setIsCatSubmitting(false);
    }
  };

  const handleStartEditCat = (cat: Category) => {
    setEditingCat(cat);
    setCatNameInput(cat.name);
    setCatColorInput(cat.color || '#2563eb');
    setCatDescInput(cat.description || '');
  };

  const handleCancelEditCat = () => {
    setEditingCat(null);
    setCatNameInput('');
    setCatColorInput('#2563eb');
    setCatDescInput('');
  };

  const handleRecalculateCats = async () => {
    if (!onRecalculateLibrary || isRecalculatingCats) return;
    setIsRecalculatingCats(true);
    setCatMsg(null);
    try {
      const res = await onRecalculateLibrary();
      if (!res || res.success === false) {
        setCatMsg({ type: 'error', text: res?.error || 'تعذر إعادة حساب الأقسام والإحصائيات' });
        return;
      }
      const details: string[] = [];
      if ((res.createdCategories || 0) > 0) details.push(`استعادة/إنشاء ${res.createdCategories} قسم`);
      if ((res.mergedCategories || 0) > 0) details.push(`دمج ${res.mergedCategories} قسم مكرر`);
      if ((res.repairedBooks || 0) > 0) details.push(`ربط ${res.repairedBooks} كتاب`);
      setCatMsg({
        type: 'success',
        text: `تمت إعادة حساب الأقسام والإحصائيات بنجاح (${res.totalCategories ?? categories.length} قسم)${
          details.length > 0 ? `: ${details.join('، ')}` : ' — جميع الأقسام متطابقة.'
        }`,
      });
    } catch (err: any) {
      setCatMsg({ type: 'error', text: err?.message || 'حدث خطأ أثناء إعادة حساب الأقسام' });
    } finally {
      setIsRecalculatingCats(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title || !author) {
      alert('يرجى إدخال عنوان الكتاب واسم المؤلف');
      return;
    }

    setIsSubmitting(true);
    const selectedCat = categories.find((c) => c.id === categoryId);
    const cleanCol = sanitizeColumnNumber(columnNumber);
    const cleanLetter = sanitizeShelfLetter(shelfLetter);
    const spineCode = formatSpineCode(spineData);
    const baseLocation =
      cleanCol || cleanLetter
        ? formatColumnAndShelfLocation({
            columnNumber: cleanCol || undefined,
            shelfLetter: cleanLetter || undefined,
          })
        : shelfLocation.trim() || 'المكتبة المدرسية';
    const finalShelf = updateShelfWithSpine(baseLocation, spineCode);
    const finalDesc = updateDescWithSpine(description, spineCode);

    try {
      if (editingId) {
        await onUpdateBook(editingId, {
          title,
          author,
          isbn,
          publisher,
          publish_year: publishYear ? Number(publishYear) : undefined,
          category_id: categoryId ? Number(categoryId) : undefined,
          category_name: selectedCat?.name || undefined,
          dewey_code: spineData.number || spineCode || undefined,
          column_number: cleanCol || '',
          shelf_letter: cleanLetter || '',
          shelf_location: finalShelf,
          total_copies: totalCopies,
          cover_url: coverUrl,
          description: finalDesc,
          pages,
        });
        alert('تم تحديث بيانات الكتاب وكعب التصنيف بنجاح.');
        resetForm();
      } else {
        await onAddBook({
          title,
          author,
          isbn,
          publisher,
          publish_year: publishYear ? Number(publishYear) : undefined,
          category_id: categoryId ? Number(categoryId) : undefined,
          category_name: selectedCat?.name || undefined,
          dewey_code: spineData.number || spineCode || undefined,
          column_number: cleanCol || undefined,
          shelf_letter: cleanLetter || undefined,
          shelf_location: finalShelf,
          total_copies: totalCopies,
          available_copies: totalCopies,
          barcode,
          cover_url: coverUrl,
          description: finalDesc,
          pages,
        });
        alert('تمت إضافة وفهرسة الكتاب الجديد وكعب التصنيف بنجاح في النظام.');
        resetForm();
      }
    } catch (err: any) {
      alert(err.message || 'حدث خطأ أثناء حفظ الكتاب');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleStartEdit = (book: BookType) => {
    setEditingId(book.id);
    setTitle(book.title);
    setAuthor(book.author);
    setIsbn(book.isbn || '');
    setPublisher(book.publisher || '');
    setPublishYear(book.publish_year || '');
    setCategoryId(book.category_id || categories[0]?.id || '');
    // Clean physical shelf location and parse structured column & shelf
    const cleanShelf = (book.shelf_location || '')
      .replace(/\s*-\s*\(ملصق:[^)]*\)/gi, '')
      .replace(/\s*\(ملصق:[^)]*\)/gi, '')
      .replace(/\s*\|\s*ملصق الكعب:[^|]*/gi, '')
      .trim();
    const parsedLoc = parseColumnAndShelf(cleanShelf, book.column_number, book.shelf_letter);
    const parsedCol = sanitizeColumnNumber(book.column_number) || (parsedLoc.col < 99999 ? String(parsedLoc.col) : '');
    const parsedLetter = sanitizeShelfLetter(book.shelf_letter) || sanitizeShelfLetter(parsedLoc.shelf);
    setColumnNumber(parsedCol);
    setShelfLetter(parsedLetter);
    setShelfLocation(cleanShelf);
    setShowCustomShelfNote(!parsedCol && !parsedLetter && !!cleanShelf);

    setTotalCopies(book.total_copies);
    setBarcode(book.barcode);
    setCoverUrl(book.cover_url || '');

    // Clean description to avoid duplicating sticker prefix
    const cleanDesc = (book.description || '')
      .replace(/ملصق الكعب:[^|]*\|?/gi, '')
      .trim();
    setDescription(cleanDesc);

    setPages(book.pages || 200);

    // Extract exact spine sticker code from book metadata (e.g. 020 ف م م)
    const stickerCode = getBookStickerCode(book) || book.dewey_code;
    const parsedSpine = parseSpineCode(stickerCode, book.dewey_code);
    setSpineData(parsedSpine);

    setIsAddingNew(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenSyncLocations = () => {
    setSyncLocationsResult(null);
    const draft: Record<number, { col: string; letter: string }> = {};
    for (const item of locationStats.missingList) {
      draft[item.id] = { col: item.column_number || '', letter: item.shelf_letter || '' };
    }
    setManualLocationEdits(draft);
    setIsSyncLocationsOpen(true);
  };

  const handleRunAutoSyncLocations = async () => {
    if (!onSyncBookLocations || isSyncingLocations) return;
    setIsSyncingLocations(true);
    try {
      const res = await onSyncBookLocations();
      setSyncLocationsResult(res);
      const nextDraft: Record<number, { col: string; letter: string }> = {};
      for (const item of res.missingBooks || []) {
        nextDraft[item.id] = { col: item.column_number || '', letter: item.shelf_letter || '' };
      }
      setManualLocationEdits(nextDraft);
    } finally {
      setIsSyncingLocations(false);
    }
  };

  const handleSaveManualSyncedLocations = async () => {
    if (!onSyncBookLocations || isSyncingLocations) return;
    const entries = Object.entries(manualLocationEdits) as Array<[string, { col: string; letter: string }]>;
    const updates = entries
      .map(([idStr, val]) => ({
        id: Number(idStr),
        column_number: sanitizeColumnNumber(val?.col),
        shelf_letter: sanitizeShelfLetter(val?.letter),
      }))
      .filter((u) => u.id > 0 && (u.column_number || u.shelf_letter));

    if (updates.length === 0) {
      await handleRunAutoSyncLocations();
      return;
    }

    setIsSyncingLocations(true);
    try {
      const res = await onSyncBookLocations(updates);
      setSyncLocationsResult(res);
      const nextDraft: Record<number, { col: string; letter: string }> = {};
      for (const item of res.missingBooks || []) {
        nextDraft[item.id] = { col: item.column_number || '', letter: item.shelf_letter || '' };
      }
      setManualLocationEdits(nextDraft);
    } finally {
      setIsSyncingLocations(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-6 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400 mb-1">
            <PlusCircle className="w-5 h-5" />
            <span className="text-xs font-bold uppercase tracking-wider">مكتبة ثانوية الفيصل - فهرسة وإدخال الكتب الجديدة</span>
          </div>
          <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100">إدخال وفهرسة الكتب وبطاقات ملصقات الكعب والتصنيف</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            إدخال المقتنيات الجديدة للمكتبة، تصنيف الكتب وتحديد أقسامها، مواقع الأرفف، وطباعة ملصقات الكعب والتصنيف.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-2.5 w-full lg:w-auto">
          <button
            onClick={() => setIsCategoryModalOpen(true)}
            className="bg-indigo-50 dark:bg-indigo-950/40 hover:bg-indigo-100 dark:hover:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 text-xs font-bold px-4 py-2.5 rounded-xl shadow-2xs transition flex items-center justify-center gap-2 cursor-pointer w-full sm:w-auto"
          >
            <Layers className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <span>إدارة وتخصيص الأقسام ({categories.length})</span>
          </button>

          {onSyncBookLocations && (
            <button
              type="button"
              id="btn-sync-book-locations"
              onClick={handleOpenSyncLocations}
              className="bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-950/70 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 text-xs font-bold px-4 py-2.5 rounded-xl shadow-2xs transition flex items-center justify-center gap-2 cursor-pointer w-full sm:w-auto"
              title="مزامنة وتوحيد خانات العامود والرف لجميع الكتب الحالية"
            >
              <RefreshCw className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <span>مزامنة الكتب الحالية</span>
              {locationStats.missingCount > 0 && (
                <span className="bg-amber-600 text-white text-[10px] font-black px-1.5 py-0.5 rounded-full">
                  {locationStats.missingCount}
                </span>
              )}
            </button>
          )}

          <button
            onClick={() => setIsImporterOpen(true)}
            className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-4 py-2.5 rounded-xl shadow-sm transition flex items-center justify-center gap-2 cursor-pointer w-full sm:w-auto"
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>استيراد الكتب من قوقل شيت</span>
          </button>

          <button
            onClick={() => {
              resetForm();
              setIsAddingNew(!isAddingNew);
            }}
            className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold px-4 py-2.5 rounded-xl shadow-sm transition flex items-center justify-center gap-2 cursor-pointer w-full sm:w-auto"
          >
            <PlusCircle className="w-4 h-4" />
            <span>{editingId ? 'إلغاء التعديل' : isAddingNew ? 'إغلاق نموذج الإدخال' : 'إدخال كتاب يدوي'}</span>
          </button>

          {onClearAllBooks && books.length > 0 && (
            <button
              type="button"
              onClick={() => setIsClearConfirmOpen(true)}
              className="bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-950/70 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 text-xs font-bold px-3 py-2.5 rounded-xl shadow-2xs transition flex items-center justify-center gap-1.5 cursor-pointer w-full sm:w-auto"
              title="تفريغ وحذف جميع الكتب من الفهرس بالكامل"
            >
              <Trash2 className="w-4 h-4 text-rose-600 dark:text-rose-400" />
              <span>تفريغ الفهرس ({books.length})</span>
            </button>
          )}
        </div>
      </div>

      {/* Cataloging Form Card */}
      {isAddingNew && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 shadow-sm space-y-5">
          <div className="flex flex-wrap items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3 gap-2">
            <h3 className="font-bold text-slate-800 dark:text-slate-100 text-sm flex items-center gap-2">
              <Book className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>{editingId ? 'تعديل بيانات كتاب مفهرس' : 'إدخال بيانات وفهرسة كتاب جديد'}</span>
            </h3>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
              {/* Title */}
              <div className="sm:col-span-2">
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">عنوان الكتاب الرئيسي *</label>
                <input
                  id="input-cat-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="عنوان الكتاب"
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none focus:bg-white dark:focus:bg-slate-800 focus:ring-2 focus:ring-blue-500"
                  required
                />
              </div>

              {/* Author */}
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">اسم المؤلف *</label>
                <input
                  id="input-cat-author"
                  type="text"
                  value={author}
                  onChange={(e) => setAuthor(e.target.value)}
                  placeholder="اسم المؤلف"
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none focus:bg-white dark:focus:bg-slate-800 focus:ring-2 focus:ring-blue-500"
                  required
                />
              </div>

              {/* Category */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block font-bold text-slate-700 dark:text-slate-300">القسم والتصنيف العام</label>
                  <button
                    type="button"
                    onClick={() => setIsCategoryModalOpen(true)}
                    className="text-[11px] text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Layers className="w-3 h-3" />
                    <span>إدارة الأقسام</span>
                  </button>
                </div>
                {categories.length > 0 ? (
                  <select
                    value={categoryId}
                    onChange={(e) => {
                      const newId = e.target.value ? Number(e.target.value) : '';
                      setCategoryId(newId);
                      if (newId) {
                        const cat = categories.find((c) => c.id === newId);
                        if (cat?.dewey_code && !spineData.number) {
                          setSpineData((prev) => ({ ...prev, number: cat.dewey_code || '' }));
                        }
                      }
                    }}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-slate-100 outline-none focus:bg-white dark:focus:bg-slate-800 focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="">-- اختر القسم أو التصنيف --</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <button
                    type="button"
                    onClick={() => setIsCategoryModalOpen(true)}
                    className="w-full bg-blue-50 dark:bg-blue-950/40 hover:bg-blue-100 dark:hover:bg-blue-950/70 text-blue-700 dark:text-blue-300 border border-dashed border-blue-300 dark:border-blue-700 rounded-lg py-2 px-3 text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer text-right"
                  >
                    <PlusCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>لا توجد تصنيفات بعد - اضغط لإنشاء أقسام وتصنيفات المكتبة</span>
                  </button>
                )}
              </div>

              {/* Column (Number) & Shelf (Letter) Dedicated Inputs */}
              <div className="sm:col-span-2 bg-slate-50/90 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-slate-800 dark:text-slate-100 font-bold text-xs">
                    <Columns3 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                    <span>تحديد موقع الكتاب بالعامود والرف</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-bold bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 px-2.5 py-0.5 rounded-lg">
                      الموقع النهائي: {computedShelfLocation}
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowCustomShelfNote(!showCustomShelfNote)}
                      className="text-[10px] font-bold text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 underline cursor-pointer"
                    >
                      {showCustomShelfNote ? 'إخفاء الوصف الحر' : 'ملاحظة موقع نصية'}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {/* Column Number Input */}
                  <div>
                    <label htmlFor="input-cat-column" className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      العامود <span className="text-[10px] font-normal text-slate-500 dark:text-slate-400">(رقم)</span>
                    </label>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          const cur = Number(sanitizeColumnNumber(columnNumber) || '0');
                          setColumnNumber(cur > 1 ? String(cur - 1) : '');
                        }}
                        className="w-11 h-11 sm:w-8 sm:h-9 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 font-bold text-slate-700 dark:text-slate-200 cursor-pointer shrink-0 flex items-center justify-center"
                        title="إنقاص رقم العامود"
                      >
                        -
                      </button>
                      <input
                        id="input-cat-column"
                        type="text"
                        inputMode="numeric"
                        value={columnNumber}
                        onChange={(e) => {
                          const raw = e.target.value;
                          if (!raw.trim()) {
                            setColumnNumber('');
                            return;
                          }
                          const normalized = sanitizeColumnNumber(raw);
                          if (normalized) setColumnNumber(normalized);
                        }}
                        placeholder="رقم العامود (مثال: 1)"
                        className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 font-mono font-bold text-center text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none focus:ring-2 focus:ring-blue-500"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const cur = Number(sanitizeColumnNumber(columnNumber) || '0');
                          setColumnNumber(String(Math.min(9999, cur + 1)));
                        }}
                        className="w-11 h-11 sm:w-8 sm:h-9 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 font-bold text-slate-700 dark:text-slate-200 cursor-pointer shrink-0 flex items-center justify-center"
                        title="زيادة رقم العامود"
                      >
                        +
                      </button>
                    </div>
                  </div>

                  {/* Shelf Letter Input */}
                  <div>
                    <label htmlFor="input-cat-shelf-letter" className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                      الرف <span className="text-[10px] font-normal text-slate-500 dark:text-slate-400">(حرف)</span>
                    </label>
                    <input
                      id="input-cat-shelf-letter"
                      type="text"
                      maxLength={2}
                      value={shelfLetter}
                      onChange={(e) => {
                        const raw = e.target.value;
                        if (!raw.trim()) {
                          setShelfLetter('');
                          return;
                        }
                        if (raw.trim() === 'هـ') {
                          setShelfLetter('هـ');
                          return;
                        }
                        const cleaned = sanitizeShelfLetter(raw);
                        if (cleaned) setShelfLetter(cleaned);
                      }}
                      placeholder="حرف الرف (أ، ب، ج...)"
                      className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 font-bold text-center text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>

                {/* Quick Shelf Letter Picker Chips */}
                <div className="flex flex-nowrap sm:flex-wrap items-center gap-1.5 overflow-x-auto scrollbar-none touch-pan-x pb-1 pt-0.5">
                  <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 ml-1 shrink-0">اختيار سريع للحرف:</span>
                  {COMMON_SHELF_LETTERS.slice(0, 14).map((letter) => (
                    <button
                      key={letter}
                      type="button"
                      onClick={() => setShelfLetter(shelfLetter === letter ? '' : letter)}
                      className={`min-w-[34px] min-h-[34px] sm:min-w-0 sm:min-h-0 px-2.5 py-1 sm:px-2 sm:py-0.5 rounded-md text-[11px] font-bold border transition cursor-pointer shrink-0 flex items-center justify-center ${
                        shelfLetter === letter
                          ? 'bg-blue-600 text-white border-blue-600 shadow-2xs'
                          : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-blue-400'
                      }`}
                    >
                      {letter}
                    </button>
                  ))}
                </div>

                {showCustomShelfNote && (
                  <div className="pt-1">
                    <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                      موقع نصي بديل (يُستخدم فقط عند ترك العامود والرف فارغين)
                    </label>
                    <input
                      type="text"
                      value={shelfLocation}
                      onChange={(e) => setShelfLocation(e.target.value)}
                      placeholder="مثال: خزانة المراجع النادرة"
                      className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-1.5 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                )}
              </div>

              {/* Book Spine Label & Call Number Editor (كعب الكتاب وبطاقة التصنيف المادي) */}
              <div className="sm:col-span-2 lg:col-span-3">
                <BookSpineInput
                  spineData={spineData}
                  onChange={setSpineData}
                  title={title}
                  author={author}
                  categoryName={categories.find((c) => c.id === categoryId)?.name}
                  shelfLocation={computedShelfLocation}
                  barcode={barcode}
                />
              </div>

              {/* ISBN */}
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">الرقم المعياري الدولي (ISBN)</label>
                <input
                  type="text"
                  value={isbn}
                  onChange={(e) => setIsbn(e.target.value)}
                  placeholder="الرقم المعياري الدولي"
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 font-mono text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none focus:bg-white dark:focus:bg-slate-800 focus:ring-2 focus:ring-blue-500"
                />
              </div>

              {/* Publisher */}
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">دار النشر</label>
                <input
                  type="text"
                  value={publisher}
                  onChange={(e) => setPublisher(e.target.value)}
                  placeholder="دار النشر"
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none focus:bg-white dark:focus:bg-slate-800 focus:ring-2 focus:ring-blue-500"
                />
              </div>

              {/* Publish Year */}
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                  سنة النشر <span className="text-xs font-normal text-slate-400 dark:text-slate-500">(اختياري للكتب القديمة)</span>
                </label>
                <input
                  type="number"
                  value={publishYear}
                  onChange={(e) => setPublishYear(e.target.value ? Number(e.target.value) : '')}
                  placeholder="بدون تاريخ طبع"
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 font-mono text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none focus:bg-white dark:focus:bg-slate-800 focus:ring-2 focus:ring-blue-500"
                />
                <span className="text-[10px] text-slate-400 dark:text-slate-500 mt-1 block">
                  يمكن تركه فارغاً إذا كان الكتاب قديماً ولا يحمل تاريخ طبع
                </span>
              </div>

              {/* Total Copies */}
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">عدد النسخ الإجمالي</label>
                <input
                  type="number"
                  min="1"
                  max="100"
                  value={totalCopies}
                  onChange={(e) => setTotalCopies(Number(e.target.value))}
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 font-mono text-slate-900 dark:text-slate-100 outline-none focus:bg-white dark:focus:bg-slate-800 focus:ring-2 focus:ring-blue-500"
                />
              </div>

              {/* Smart Auto Cover Search & Preview */}
              <div className="sm:col-span-2 lg:col-span-3 bg-gradient-to-r from-blue-50/70 via-indigo-50/50 to-slate-50 dark:from-blue-950/40 dark:via-indigo-950/30 dark:to-slate-800/60 border border-blue-200/80 dark:border-blue-900/60 rounded-2xl p-4 space-y-3">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                      <Sparkles className="w-4 h-4" />
                    </div>
                    <div>
                      <label className="font-bold text-slate-800 dark:text-slate-100 text-xs sm:text-sm block">
                        البحث الذكي التلقائي عن أقرب غلاف لعنوان الكتاب
                      </label>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        يبحث النظام تلقائياً في ويكيبيديا، OpenLibrary، والمستودعات العالمية عن أقرب صورة لعنوان الكتاب ويضعها تلقائياً.
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleSearchCover()}
                    disabled={isSearchingCover || !title.trim()}
                    className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white px-3.5 py-1.5 rounded-xl font-bold text-xs flex items-center gap-1.5 transition cursor-pointer shadow-xs whitespace-nowrap"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isSearchingCover ? 'animate-spin' : ''}`} />
                    <span>{isSearchingCover ? 'جاري البحث عن أقرب صورة...' : 'بحث عن أقرب غلاف للعنوان'}</span>
                  </button>
                </div>

                {coverSearchMsg && (
                  <div className="text-[11px] text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-3 py-1.5 rounded-lg flex items-center gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span>{coverSearchMsg}</span>
                  </div>
                )}

                <div className="flex flex-col sm:flex-row items-start gap-4 pt-1">
                  {/* Preview Thumbnail */}
                  <div className="relative group shrink-0">
                    {coverUrl ? (
                      <div className="relative">
                        <img
                          src={coverUrl}
                          alt="غلاف الكتاب"
                          className="w-20 h-28 object-cover rounded-xl border border-slate-300 dark:border-slate-700 shadow-md bg-white dark:bg-slate-800"
                          referrerPolicy="no-referrer"
                        />
                        <span className="absolute bottom-1 right-1 bg-black/70 text-white text-[9px] px-1 rounded font-bold">
                          معاينة
                        </span>
                      </div>
                    ) : (
                      <div className="w-20 h-28 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 flex flex-col items-center justify-center text-slate-400 dark:text-slate-500 bg-white/60 dark:bg-slate-800/60 p-2 text-center text-[10px]">
                        <Book className="w-6 h-6 mb-1 text-slate-300 dark:text-slate-600" />
                        <span>سيتم وضع الغلاف تلقائياً</span>
                      </div>
                    )}
                  </div>

                  {/* Input & Candidates */}
                  <div className="flex-1 space-y-2.5 w-full">
                    <div>
                      <span className="text-[11px] text-slate-600 dark:text-slate-300 font-bold block mb-1">
                        رابط صورة الغلاف المحدد:
                      </span>
                      <input
                        type="text"
                        value={coverUrl}
                        onChange={(e) => setCoverUrl(e.target.value)}
                        placeholder="سيتم جلب أقرب غلاف للعنوان تلقائياً، أو يمكنك لصق رابط صورة مباشر..."
                        className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none focus:ring-2 focus:ring-blue-500 text-xs font-mono"
                      />
                    </div>

                    {/* Candidates Selector if multiple found */}
                    {coverCandidates.length > 1 && (
                      <div className="space-y-1.5 pt-1">
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 font-bold block">
                          أغلفة مطابقة إضافية تم العثور عليها (اضغط على أي منها لاختياره مباشرة):
                        </span>
                        <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
                          {coverCandidates.map((cand, idx) => (
                            <button
                              key={idx}
                              type="button"
                              onClick={() => {
                                setCoverUrl(cand.url);
                                setCoverSearchMsg(`تم اختيار: ${cand.title} (${cand.source})`);
                              }}
                              className={`flex items-center gap-2 p-1.5 rounded-xl border transition text-right cursor-pointer shrink-0 ${
                                coverUrl === cand.url
                                  ? 'bg-blue-100/80 dark:bg-blue-950/60 border-blue-500 ring-2 ring-blue-500/20'
                                  : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
                              }`}
                              title={cand.title}
                            >
                              <img
                                src={cand.url}
                                alt=""
                                className="w-8 h-11 object-cover rounded shadow-2xs shrink-0"
                                referrerPolicy="no-referrer"
                              />
                              <div className="text-[10px] max-w-[130px] truncate leading-tight">
                                <span className="font-bold text-slate-800 dark:text-slate-100 block truncate">{cand.title}</span>
                                <span className="text-slate-400 dark:text-slate-500 text-[9px] block">{cand.source}</span>
                              </div>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Description */}
            <div className="text-xs">
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">نبذة وملخص عن محتوى الكتاب</label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="أدخل موجزاً عن أهم موضوعات الكتاب والفئة العمرية المستهدفة..."
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg p-3 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none focus:bg-white dark:focus:bg-slate-800 focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={resetForm}
                className="text-xs text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                مسح الحقول
              </button>
              <button
                id="btn-save-catalog-book"
                type="submit"
                disabled={isSubmitting}
                className="bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs px-6 py-2.5 rounded-lg shadow-sm transition flex items-center gap-2 cursor-pointer"
              >
                {isSubmitting ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                <span>{editingId ? 'حفظ التعديلات' : 'حفظ الكتاب في الفهرس الآلي'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Cataloged Books Table / Cards */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-bold text-slate-900 dark:text-slate-100 text-base">سجل المقتنيات والكتب المفهرسة</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {catalogSearch || activeAdvBookFilterCount > 0
                ? `نتائج البحث: ${displayedBooks.length} من إجمالي ${books.length} كتاب`
                : `إجمالي العناوين: ${books.length} كتاب`}
            </p>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-72">
              <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute right-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={catalogSearch}
                onChange={(e) => setCatalogSearch(e.target.value)}
                placeholder="بحث سريع (عنوان، مؤلف، تصنيف...)"
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl pr-9 pl-9 py-2 text-base sm:text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none focus:bg-white dark:focus:bg-slate-800 focus:ring-2 focus:ring-blue-500 focus:border-blue-500 transition"
              />
              {catalogSearch && (
                <button
                  type="button"
                  onClick={() => setCatalogSearch('')}
                  className="absolute left-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 text-xs w-8 h-8 sm:w-6 sm:h-6 flex items-center justify-center rounded-full cursor-pointer"
                >
                  ✕
                </button>
              )}
            </div>

            <button
              type="button"
              id="btn-toggle-adv-book-search"
              onClick={() => setShowAdvBookSearch(!showAdvBookSearch)}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold transition cursor-pointer shrink-0 border ${
                showAdvBookSearch || activeAdvBookFilterCount > 0
                  ? 'bg-blue-600 text-white border-blue-600 shadow-sm'
                  : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
              }`}
              title="البحث المتقدم في مقتنيات المكتبة"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span className="hidden xs:inline">بحث متقدم</span>
              {activeAdvBookFilterCount > 0 && (
                <span className="bg-white text-blue-700 text-[10px] font-black w-4 h-4 rounded-full flex items-center justify-center">
                  {activeAdvBookFilterCount}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Advanced Book Search Box / خانة البحث المتقدم في الكتب */}
        {showAdvBookSearch && (
          <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-2xl p-4 sm:p-5 space-y-4 animate-in fade-in duration-200">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 dark:border-slate-700 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 flex items-center justify-center font-bold">
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                </div>
                <div>
                  <h4 className="font-bold text-slate-900 dark:text-slate-100 text-xs sm:text-sm">خانة البحث المتقدم في الفهرس ومقتنيات الكتب</h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">تصفية دقيقة للكتب حسب العنوان، المؤلف، القسم، موقع الرف، وسنة النشر</p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {activeAdvBookFilterCount > 0 && (
                  <button
                    type="button"
                    onClick={handleResetAdvBookSearch}
                    className="text-xs text-rose-600 dark:text-rose-400 hover:text-rose-700 dark:hover:text-rose-300 font-bold flex items-center gap-1 px-2.5 py-1 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 border border-rose-200/60 dark:border-rose-800/60 transition cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>إعادة ضبط ({activeAdvBookFilterCount})</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowAdvBookSearch(false)}
                  className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 p-1 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 transition cursor-pointer"
                  title="إغلاق"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">عنوان الكتاب</label>
                <input
                  type="text"
                  value={advBookTitle}
                  onChange={(e) => setAdvBookTitle(e.target.value)}
                  placeholder="ابحث بالعنوان..."
                  className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl px-3 py-2 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">المؤلف</label>
                <input
                  type="text"
                  value={advBookAuthor}
                  onChange={(e) => setAdvBookAuthor(e.target.value)}
                  placeholder="اسم المؤلف..."
                  className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl px-3 py-2 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">القسم والتصنيف</label>
                <select
                  value={advBookCatId}
                  onChange={(e) => setAdvBookCatId(e.target.value === 'all' ? 'all' : Number(e.target.value))}
                  className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl px-3 py-2 text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-blue-500 font-medium"
                >
                  <option value="all">جميع الأقسام والتصنيفات</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">موقع الرف</label>
                <input
                  type="text"
                  value={advBookShelf}
                  onChange={(e) => setAdvBookShelf(e.target.value)}
                  placeholder="مثال: رف A-1..."
                  className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl px-3 py-2 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">الباركود / ISBN</label>
                <input
                  type="text"
                  value={advBookBarcode}
                  onChange={(e) => setAdvBookBarcode(e.target.value)}
                  placeholder="رقم الباركود أو الردمك..."
                  className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl px-3 py-2 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none focus:ring-2 focus:ring-blue-500 font-mono"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">سنة النشر</label>
                <input
                  type="text"
                  value={advBookYear}
                  onChange={(e) => setAdvBookYear(e.target.value)}
                  placeholder="مثال: 1445 أو 2024..."
                  className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl px-3 py-2 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none focus:ring-2 focus:ring-blue-500 font-mono"
                />
              </div>

              <div className="sm:col-span-2 flex flex-col sm:flex-row items-stretch gap-2.5 pb-1">
                <label className="flex items-center gap-2 cursor-pointer select-none text-xs text-slate-700 dark:text-slate-300 font-bold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-600 px-3.5 py-2.5 rounded-xl flex-1">
                  <input
                    type="checkbox"
                    checked={advBookAvailableOnly}
                    onChange={(e) => setAdvBookAvailableOnly(e.target.checked)}
                    className="w-4 h-4 text-emerald-600 rounded border-slate-300 dark:border-slate-600 focus:ring-emerald-500"
                  />
                  <span className="text-emerald-700 dark:text-emerald-400">عرض الكتب المتاحة للإعارة فقط (نسخ متوفرة &gt; 0)</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer select-none text-xs text-slate-700 dark:text-slate-300 font-bold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-600 px-3.5 py-2.5 rounded-xl flex-1">
                  <input
                    type="checkbox"
                    checked={advBookExternalOnly}
                    onChange={(e) => setAdvBookExternalOnly(e.target.checked)}
                    className="w-4 h-4 text-blue-600 rounded border-slate-300 dark:border-slate-600 focus:ring-blue-500"
                  />
                  <span className="text-blue-700 dark:text-blue-400">المتوفر للإعارة الخارجية فقط (حسب قاعدة النسخ)</span>
                </label>
              </div>
            </div>
          </div>
        )}

        {/* Active Advanced Filter Summary Badge when panel is collapsed */}
        {activeAdvBookFilterCount > 0 && !showAdvBookSearch && (
          <div className="flex flex-wrap items-center justify-between gap-2 bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-blue-900 dark:text-blue-200 text-xs px-3.5 py-2 rounded-xl">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400 shrink-0" />
              <span className="font-bold">فلاتر البحث المتقدم نشطة ({activeAdvBookFilterCount}):</span>
              <span className="text-slate-600 dark:text-slate-300">
                (النتائج المطابقة: {displayedBooks.length} كتاب)
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowAdvBookSearch(true)}
                className="text-blue-700 dark:text-blue-400 underline hover:text-blue-900 dark:hover:text-blue-300 text-[11px] font-bold cursor-pointer"
              >
                تعديل الفلاتر
              </button>
              <button
                type="button"
                onClick={handleResetAdvBookSearch}
                className="text-rose-600 dark:text-rose-400 hover:text-rose-700 dark:hover:text-rose-300 text-[11px] font-bold cursor-pointer flex items-center gap-0.5"
              >
                <X className="w-3 h-3" />
                <span>إلغاء الفلاتر</span>
              </button>
            </div>
          </div>
        )}

        {/* MOBILE CARDS VIEW */}
        <div className="block sm:hidden space-y-3">
          {displayedBooks.length === 0 ? (
            <div className="text-center py-8 text-slate-400 dark:text-slate-500 text-xs bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-dashed border-slate-200 dark:border-slate-700">
              {catalogSearch ? 'لا توجد كتب مطابقة لبحثك.' : 'لا توجد كتب مفهرسة حتى الآن.'}
            </div>
          ) : (
            paginatedBooks.map((b) => (
              <div key={`mob-book-${b.id}`} className="book-perf-card p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-3 shadow-xs">
                <div className="flex items-start gap-3">
                  {b.cover_url ? (
                    <img src={b.cover_url} alt="" loading="lazy" decoding="async" className="w-12 h-16 object-cover rounded shadow-xs shrink-0" referrerPolicy="no-referrer" />
                  ) : (
                    <div className="w-12 h-16 bg-slate-100 dark:bg-slate-800 rounded flex items-center justify-center text-slate-400 dark:text-slate-500 shrink-0">
                      <Book className="w-6 h-6" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="book-title-text font-bold text-slate-900 dark:text-slate-100 text-xs leading-snug line-clamp-2">{b.title}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{b.author}</p>
                    <div className="flex flex-wrap items-center gap-1.5 mt-2">
                      {b.category_name && (
                        <span className="text-[10px] bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 px-1.5 py-0.5 rounded font-bold">
                          {b.category_name}
                        </span>
                      )}
                      {b.shelf_location && (
                        <span className="text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 px-1.5 py-0.5 rounded">
                          {b.shelf_location}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="bg-slate-50 dark:bg-slate-800/70 p-2.5 rounded-lg text-[11px] flex items-center justify-between">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(() => {
                      const p = parseColumnAndShelf(b.shelf_location || '', b.column_number, b.shelf_letter);
                      const col = b.column_number || (p.col < 99999 ? String(p.col) : '');
                      const letter = b.shelf_letter || sanitizeShelfLetter(p.shelf);
                      if (col || letter) {
                        return (
                          <>
                            {col && (
                              <span className="bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 px-1.5 py-0.5 rounded font-bold">
                                عامود {col}
                              </span>
                            )}
                            {letter && (
                              <span className="bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 px-1.5 py-0.5 rounded font-bold">
                                رف {letter}
                              </span>
                            )}
                          </>
                        );
                      }
                      return (
                        <span className="text-slate-800 dark:text-slate-200 font-medium">
                          {b.shelf_location || 'القسم العام'}
                        </span>
                      );
                    })()}
                  </div>
                  <div>
                    <span className="text-slate-500 dark:text-slate-400">النسخ: </span>
                    <span className={`font-bold ${b.available_copies > 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'}`}>
                      {b.available_copies} / {b.total_copies}
                    </span>
                  </div>
                </div>

                {/* Spine Badge on Mobile */}
                <div className="flex items-center justify-between text-xs px-1">
                  <span className="text-slate-500 dark:text-slate-400 text-[11px] font-bold">كعب الكتاب:</span>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono font-bold text-[11px] bg-amber-50 dark:bg-amber-950/50 text-amber-900 dark:text-amber-300 border border-amber-300 dark:border-amber-800 px-2 py-0.5 rounded shadow-2xs">
                      {getBookStickerCode(b) || b.dewey_code || '—'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setQuickSpineBook(b)}
                      className="text-[10px] font-bold text-purple-700 dark:text-purple-300 hover:text-purple-900 dark:hover:text-purple-200 bg-purple-50 dark:bg-purple-950/50 hover:bg-purple-100 dark:hover:bg-purple-900/60 px-2 py-0.5 rounded border border-purple-200 dark:border-purple-800 cursor-pointer"
                    >
                      تغيير الكعب
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-1.5 pt-1">
                  <button
                    onClick={() => setQuickSpineBook(b)}
                    className="flex items-center justify-center gap-1 py-2 rounded-lg bg-purple-50 dark:bg-purple-950/40 hover:bg-purple-100 dark:hover:bg-purple-950/70 text-purple-700 dark:text-purple-300 text-xs font-semibold cursor-pointer"
                    title="تعديل كعب الكتاب"
                  >
                    <Bookmark className="w-3.5 h-3.5" />
                    <span>الكعب</span>
                  </button>
                  <button
                    onClick={() => setPrintModalBook(b)}
                    className="flex items-center justify-center gap-1 py-2 rounded-lg bg-blue-50 dark:bg-blue-950/40 hover:bg-blue-100 dark:hover:bg-blue-950/70 text-blue-700 dark:text-blue-300 text-xs font-semibold cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>الملصق</span>
                  </button>
                  <button
                    onClick={() => handleStartEdit(b)}
                    className="flex items-center justify-center gap-1 py-2 rounded-lg bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 dark:hover:bg-amber-950/70 text-amber-700 dark:text-amber-300 text-xs font-semibold cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>تعديل</span>
                  </button>
                  <button
                    onClick={async () => {
                      if (confirm(`هل أنت متأكد من حذف كتاب "${b.title}" من الفهرس؟`)) {
                        await onDeleteBook(b.id);
                      }
                    }}
                    className="flex items-center justify-center gap-1 py-2 rounded-lg bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-950/70 text-rose-700 dark:text-rose-300 text-xs font-semibold cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>حذف</span>
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* DESKTOP TABLE */}
        <div className="hidden sm:block overflow-x-auto">
          <table className="w-full text-right text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 border-y border-slate-200 dark:border-slate-700">
              <tr>
                <th className="py-3 px-3">العنوان والمؤلف</th>
                <th className="py-3 px-3">القسم / التصنيف</th>
                <th className="py-3 px-3">موقع الرف</th>
                <th className="py-3 px-3">كعب الكتاب / التصنيف</th>
                <th className="py-3 px-3">النسخ المتاحة</th>
                <th className="py-3 px-3 text-center">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {displayedBooks.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-400 dark:text-slate-500 text-xs">
                    {catalogSearch ? 'لا توجد كتب مطابقة لكلمة البحث.' : 'لا توجد كتب مفهرسة حتى الآن.'}
                  </td>
                </tr>
              ) : (
                paginatedBooks.map((b) => (
                <tr key={b.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition">
                  <td className="py-3 px-3">
                    <div className="flex items-center gap-2.5">
                      {b.cover_url ? (
                        <img src={b.cover_url} alt="" loading="lazy" decoding="async" className="w-8 h-10 object-cover rounded shadow-xs" referrerPolicy="no-referrer" />
                      ) : (
                        <div className="w-8 h-10 bg-slate-100 dark:bg-slate-800 rounded flex items-center justify-center text-slate-400 dark:text-slate-500">
                          <Book className="w-4 h-4" />
                        </div>
                      )}
                      <div>
                        <p className="book-title-text font-bold text-slate-900 dark:text-slate-100 text-xs">{b.title}</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">{b.author}</p>
                      </div>
                    </div>
                  </td>
                  <td className="py-3 px-3 font-semibold text-slate-700 dark:text-slate-300">
                    {b.category_name || 'عام'}
                  </td>
                  <td className="py-3 px-3 text-slate-600 dark:text-slate-400">
                    {(() => {
                      const p = parseColumnAndShelf(b.shelf_location || '', b.column_number, b.shelf_letter);
                      const col = b.column_number || (p.col < 99999 ? String(p.col) : '');
                      const letter = b.shelf_letter || sanitizeShelfLetter(p.shelf);
                      if (col || letter) {
                        return (
                          <div className="flex flex-wrap items-center gap-1">
                            {col && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                                عامود {col}
                              </span>
                            )}
                            {letter && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-bold bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                                رف {letter}
                              </span>
                            )}
                          </div>
                        );
                      }
                      return <span>{b.shelf_location || 'المستودع الرئيسي'}</span>;
                    })()}
                  </td>
                  <td className="py-3 px-3">
                    <div className="flex flex-col gap-1 items-start">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono font-bold text-[11px] bg-amber-50 dark:bg-amber-950/50 text-amber-900 dark:text-amber-300 border border-amber-300 dark:border-amber-800 px-2 py-0.5 rounded shadow-2xs">
                          {getBookStickerCode(b) || b.dewey_code || '—'}
                        </span>
                        <button
                          type="button"
                          onClick={() => setQuickSpineBook(b)}
                          className="text-[10px] text-purple-700 dark:text-purple-300 hover:text-purple-900 dark:hover:text-purple-200 bg-purple-50 dark:bg-purple-950/50 hover:bg-purple-100 dark:hover:bg-purple-900/60 px-1.5 py-0.5 rounded border border-purple-200 dark:border-purple-800 cursor-pointer font-bold"
                          title="تعديل وتخصيص كعب الكتاب مباشرة"
                        >
                          تغيير الكعب
                        </button>
                      </div>
                      {b.isbn && (
                        <span className="text-[10px] text-slate-400 dark:text-slate-500 font-mono">ISBN: {b.isbn}</span>
                      )}
                    </div>
                  </td>
                  <td className="py-3 px-3 font-semibold">
                    <span className={b.available_copies > 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'}>
                      {b.available_copies} / {b.total_copies}
                    </span>
                  </td>
                  <td className="py-3 px-3 text-center">
                    <div className="flex items-center justify-center gap-1.5">
                      <button
                        onClick={() => setQuickSpineBook(b)}
                        className="p-1.5 text-slate-600 dark:text-slate-400 hover:text-purple-600 dark:hover:text-purple-400 hover:bg-purple-50 dark:hover:bg-purple-950/40 rounded-lg transition cursor-pointer"
                        title="تعديل وتخصيص كعب الكتاب"
                      >
                        <Bookmark className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => setPrintModalBook(b)}
                        className="p-1.5 text-slate-600 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 rounded-lg transition cursor-pointer"
                        title="طباعة بطاقة كعب الكتاب"
                      >
                        <Printer className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleStartEdit(b)}
                        className="p-1.5 text-slate-600 dark:text-slate-400 hover:text-amber-600 dark:hover:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/40 rounded-lg transition cursor-pointer"
                        title="تعديل بيانات الكتاب"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        onClick={async () => {
                          if (confirm(`هل أنت متأكد من حذف كتاب "${b.title}" من الفهرس؟`)) {
                            await onDeleteBook(b.id);
                          }
                        }}
                        className="p-1.5 text-slate-400 dark:text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition cursor-pointer"
                        title="حذف الكتاب"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              )))}
            </tbody>
          </table>
        </div>

        {/* Pagination Controls */}
        {displayedBooks.length > ITEMS_PER_PAGE && (
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-400">
            <span>
              عرض <strong className="text-slate-900 dark:text-slate-100">{(safePage - 1) * ITEMS_PER_PAGE + 1}</strong>–
              <strong className="text-slate-900 dark:text-slate-100">{Math.min(safePage * ITEMS_PER_PAGE, displayedBooks.length)}</strong> من أصل{' '}
              <strong className="text-slate-900 dark:text-slate-100">{displayedBooks.length}</strong> كتاب
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={safePage <= 1}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 disabled:opacity-40 disabled:cursor-not-allowed font-bold cursor-pointer"
              >
                السابق
              </button>
              <span className="px-2.5 py-1 bg-slate-100 dark:bg-slate-800 rounded-lg font-mono font-bold text-slate-800 dark:text-slate-200">
                {safePage} / {totalPages}
              </span>
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={safePage >= totalPages}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 disabled:opacity-40 disabled:cursor-not-allowed font-bold cursor-pointer"
              >
                التالي
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Book Spine Label & Barcode Modal (Printable) */}
      {printModalBook && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 dark:bg-slate-950/80 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-2xl max-w-md w-full shadow-2xl overflow-hidden border border-slate-200 dark:border-slate-800 animate-in slide-in-from-bottom sm:slide-in-from-bottom-0 sm:zoom-in-95 duration-200 max-h-[92dvh] flex flex-col">
            <div className="sm:hidden flex justify-center pt-2.5 pb-1 bg-slate-900 dark:bg-slate-950 shrink-0">
              <span className="w-10 h-1.5 rounded-full bg-slate-700" />
            </div>
            <div className="bg-slate-900 dark:bg-slate-950 text-white px-4 py-3 sm:p-4 flex items-center justify-between shrink-0">
              <h4 className="text-sm font-bold flex items-center gap-2">
                <Printer className="w-4 h-4" />
                <span>بطاقة وملصق كعب الكتاب (Book Spine Label)</span>
              </h4>
              <button
                onClick={() => setPrintModalBook(null)}
                className="text-slate-400 hover:text-white w-10 h-10 sm:w-8 sm:h-8 flex items-center justify-center rounded-full hover:bg-white/10 text-base cursor-pointer shrink-0"
              >
                ✕
              </button>
            </div>

            <div className="p-4 sm:p-6 space-y-4 sm:space-y-6 overflow-y-auto flex-1 overscroll-contain">
              {/* Physical Spine Preview */}
              {(() => {
                const printSpine = parseSpineCode(
                  printModalBook.shelf_location || printModalBook.description,
                  printModalBook.dewey_code
                );
                return (
                  <div className="bg-slate-100 dark:bg-slate-800/70 p-4 sm:p-6 rounded-xl border border-slate-300 dark:border-slate-700 flex flex-col items-center justify-center gap-3">
                    <div className="w-56 bg-white border-2 border-slate-800 rounded-md p-3.5 text-center shadow-md space-y-2 font-sans relative overflow-hidden">
                      {/* Spine Color Ribbon */}
                      <div
                        className="w-full h-2.5 rounded-xs transition-colors mb-1"
                        style={{ backgroundColor: printSpine.colorTag || '#2563eb' }}
                      />

                      <p className="text-[10px] uppercase tracking-wider font-bold text-slate-800 border-b border-slate-300 pb-1">
                        المكتبة المدرسية
                      </p>

                      {/* Custom Distinctive Badge if customized */}
                      {printSpine.isCustomDistinct && printSpine.customPrefix && (
                        <div
                          className="py-0.5 px-2 rounded text-[10px] font-black text-white shadow-2xs mx-auto"
                          style={{ backgroundColor: printSpine.colorTag }}
                        >
                          [{printSpine.customPrefix}]
                        </div>
                      )}

                      {/* Spine Call Label Sticker */}
                      <div className="bg-slate-50 border-2 border-slate-800 py-2 px-2.5 rounded text-center space-y-1.5">
                        <div className="border-b border-dashed border-slate-300 pb-1">
                          <span className="text-[8px] text-slate-400 block">رقم التصنيف</span>
                          <strong className="text-base font-black font-mono text-slate-900 block">
                            {printSpine.number || '---'}
                          </strong>
                        </div>

                        {/* 3 Letters in 3 boxes */}
                        <div>
                          <span className="text-[8px] text-slate-400 block mb-1">رمز المؤلف والعنوان</span>
                          <div className="grid grid-cols-3 gap-1 px-2">
                            <div className="bg-white border border-slate-400 rounded py-0.5 font-black text-xs font-mono text-slate-900">
                              {printSpine.letter1 || '—'}
                            </div>
                            <div className="bg-white border border-slate-400 rounded py-0.5 font-black text-xs font-mono text-slate-900">
                              {printSpine.letter2 || '—'}
                            </div>
                            <div className="bg-white border border-slate-400 rounded py-0.5 font-black text-xs font-mono text-slate-900">
                              {printSpine.letter3 || '—'}
                            </div>
                          </div>
                        </div>

                        <div className="border-t border-slate-200 pt-1 text-[9px] text-slate-600 truncate">
                          الرف: {printModalBook.shelf_location || 'المستودع الرئيسي'}
                        </div>
                      </div>

                      {/* Book Identification */}
                      <div className="pt-1.5 border-t border-slate-200 text-center space-y-0.5">
                        <p className="text-xs font-bold text-slate-900 line-clamp-2">
                          {printModalBook.title}
                        </p>
                        <p className="text-[10px] text-slate-500 truncate">
                          المؤلف: {printModalBook.author}
                        </p>
                      </div>

                      <div className="text-[9px] font-mono text-slate-400 tracking-widest pt-1">
                        ||| |||| || | {printModalBook.barcode}
                      </div>
                    </div>

                    {/* Button to edit spine directly before printing */}
                    <button
                      type="button"
                      onClick={() => {
                        setQuickSpineBook(printModalBook);
                      }}
                      className="text-xs font-bold text-purple-700 dark:text-purple-300 bg-purple-50 dark:bg-purple-950/50 hover:bg-purple-100 dark:hover:bg-purple-900/60 border border-purple-200 dark:border-purple-800 px-3 py-1.5 rounded-xl transition flex items-center gap-1.5 cursor-pointer shadow-2xs"
                    >
                      <Bookmark className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                      <span>تعديل وتخصيص الكعب لهذا الكتاب</span>
                    </button>
                  </div>
                );
              })()}

              <p className="text-xs text-slate-500 dark:text-slate-400 text-center">
                يمكن طباعة هذا الملصق ولصقه على كعب الكتاب وغلافه لسهولة تنظيمه والاستدلال عليه في رفوف المكتبة.
              </p>
            </div>

            <div className="bg-slate-50 dark:bg-slate-800/60 px-4 sm:px-6 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0 safe-bottom">
              <button
                onClick={() => setPrintModalBook(null)}
                className="text-xs text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white px-4 py-2 cursor-pointer"
              >
                إلغاء
              </button>
              <button
                onClick={() => {
                  window.print();
                }}
                className="bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs px-5 py-2.5 rounded-xl flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>إرسال للطابعة</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick Spine Label Modal (for editing any book's spine on the fly) */}
      <QuickSpineModal
        book={quickSpineBook}
        isOpen={!!quickSpineBook}
        onClose={() => setQuickSpineBook(null)}
        onSaveSpine={handleSaveQuickSpine}
      />
      {/* Google Sheets Importer Modal */}
      {onBulkImportBooks && isImporterOpen && (
        <Suspense fallback={null}>
          <GoogleSheetsImporterModal
            isOpen={isImporterOpen}
            onClose={() => setIsImporterOpen(false)}
            categories={categories}
            onBulkImport={onBulkImportBooks}
            onRefreshCategories={onRefreshCategories}
          />
        </Suspense>
      )}

      {/* Category Manager Modal */}
      {isCategoryModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 dark:bg-slate-950/80 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-2xl max-w-2xl w-full shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col max-h-[92dvh] animate-in slide-in-from-bottom sm:slide-in-from-bottom-0 sm:zoom-in-95 duration-200">
            <div className="sm:hidden flex justify-center pt-2.5 pb-1 bg-slate-900 dark:bg-slate-950 shrink-0">
              <span className="w-10 h-1.5 rounded-full bg-slate-700" />
            </div>
            {/* Modal Header */}
            <div className="bg-slate-900 dark:bg-slate-950 text-white px-4 py-3.5 sm:p-5 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-blue-500/20 border border-blue-400/30 flex items-center justify-center text-blue-400 shrink-0">
                  <Layers className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm sm:text-base font-bold text-white truncate">إدارة وتخصيص أقسام وتصنيفات الكتب</h3>
                  <p className="text-[11px] sm:text-xs text-slate-300 line-clamp-1">
                    أنت كمشرف من يحدد أقسام وتصنيفات المكتبة بحرية كاملة دون تصنيفات افتراضية مفروضة
                  </p>
                </div>
              </div>
              <button
                onClick={() => {
                  setIsCategoryModalOpen(false);
                  handleCancelEditCat();
                  setCatMsg(null);
                }}
                className="text-slate-400 hover:text-white w-10 h-10 sm:w-8 sm:h-8 flex items-center justify-center rounded-full hover:bg-slate-800 transition cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-4 sm:p-6 space-y-5 flex-1 overflow-y-auto overscroll-contain">
              {/* Notification Banner */}
              {catMsg && (
                <div
                  className={`p-3 rounded-xl text-xs font-semibold flex items-center gap-2 ${
                    catMsg.type === 'success'
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 border border-emerald-200 dark:border-emerald-800'
                      : 'bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200 border border-rose-200 dark:border-rose-800'
                  }`}
                >
                  {catMsg.type === 'success' ? <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" /> : <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400" />}
                  <span>{catMsg.text}</span>
                </div>
              )}

              {/* Add / Edit Category Form */}
              <div className="bg-slate-50 dark:bg-slate-800/70 rounded-xl p-4 border border-slate-200 dark:border-slate-700 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                    <FolderPlus className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                    <span>{editingCat ? `تعديل قسم: ${editingCat.name}` : 'إضافة قسم أو تصنيف جديد للمكتبة'}</span>
                  </h4>
                  {editingCat && (
                    <button
                      type="button"
                      onClick={handleCancelEditCat}
                      className="text-xs text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 underline cursor-pointer"
                    >
                      إلغاء التعديل
                    </button>
                  )}
                </div>

                <form onSubmit={handleSaveCategory} className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                        اسم القسم / التصنيف *
                      </label>
                      <input
                        type="text"
                        value={catNameInput}
                        onChange={(e) => setCatNameInput(e.target.value)}
                        placeholder="مثال: روايات وقصص، علوم وحاسب، دراسات إسلامية..."
                        className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none focus:ring-2 focus:ring-blue-500"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                        لون تمييز القسم
                      </label>
                      <div className="flex items-center gap-1.5 pt-1">
                        {[
                          '#2563eb', // Blue
                          '#059669', // Emerald
                          '#7c3aed', // Purple
                          '#d97706', // Amber
                          '#dc2626', // Red
                          '#0d9488', // Teal
                          '#db2777', // Pink
                          '#475569', // Slate
                        ].map((c) => (
                          <button
                            key={c}
                            type="button"
                            onClick={() => setCatColorInput(c)}
                            className={`w-6 h-6 rounded-full border-2 transition cursor-pointer shrink-0 ${
                              catColorInput === c ? 'border-slate-900 dark:border-white scale-110 shadow-xs' : 'border-transparent hover:scale-105'
                            }`}
                            style={{ backgroundColor: c }}
                            title={c}
                          />
                        ))}
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                      وصف مختصر للقسم (اختياري)
                    </label>
                    <input
                      type="text"
                      value={catDescInput}
                      onChange={(e) => setCatDescInput(e.target.value)}
                      placeholder="وصف مختصر لمحتوى هذا القسم والكتب المدرجة فيه"
                      className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>

                  <div className="flex justify-end gap-2 pt-1">
                    <button
                      type="submit"
                      disabled={isCatSubmitting || !catNameInput.trim()}
                      className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold text-xs px-4 py-2 rounded-lg flex items-center gap-1.5 transition cursor-pointer"
                    >
                      {editingCat ? <Check className="w-3.5 h-3.5" /> : <PlusCircle className="w-3.5 h-3.5" />}
                      <span>{isCatSubmitting ? 'جارٍ الحفظ...' : editingCat ? 'تحديث القسم' : 'إضافة القسم للمكتبة'}</span>
                    </button>
                  </div>
                </form>

                {/* Quick supervisor suggestions */}
                {!editingCat && categories.length === 0 && (
                  <div className="pt-2 border-t border-slate-200/70 dark:border-slate-700">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold mb-1.5 flex items-center gap-1">
                      <Sparkles className="w-3 h-3 text-amber-500" />
                      <span>مقترحات سريعة يمكنك الضغط عليها لتعبئة الاسم مباشرة:</span>
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        { name: 'روايات وقصص عالمية', color: '#dc2626' },
                        { name: 'علوم وتقنية وحاسب', color: '#2563eb' },
                        { name: 'دراسات ومصادر إسلامية', color: '#059669' },
                        { name: 'تاريخ وجغرافيا وسير', color: '#475569' },
                        { name: 'تطوير الذات والمهارات', color: '#7c3aed' },
                        { name: 'اللغة العربية وبلاغتها', color: '#d97706' },
                      ].map((item) => (
                        <button
                          key={item.name}
                          type="button"
                          onClick={() => {
                            setCatNameInput(item.name);
                            setCatColorInput(item.color);
                          }}
                          className="text-[11px] bg-white dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-950/50 text-slate-700 dark:text-slate-300 hover:text-blue-700 dark:hover:text-blue-300 border border-slate-200 dark:border-slate-600 hover:border-blue-300 dark:hover:border-blue-700 rounded-md px-2 py-1 transition cursor-pointer"
                        >
                          + {item.name}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Current Categories List */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                    <Layers className="w-4 h-4 text-slate-600 dark:text-slate-400" />
                    <span>أقسام وتصنيفات المكتبة الحالية ({categories.length})</span>
                  </h4>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      إجمالي الكتب المفهرسة: {books.length} كتاب
                    </span>
                    {onRecalculateLibrary && (
                      <button
                        type="button"
                        onClick={handleRecalculateCats}
                        disabled={isRecalculatingCats}
                        className="bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-[11px] font-bold px-3 py-1.5 rounded-lg transition flex items-center gap-1.5 cursor-pointer shadow-2xs"
                        title="فحص الكتب وإعادة ربط الأقسام المفقودة وإعادة حساب الإحصائيات"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${isRecalculatingCats ? 'animate-spin' : ''}`} />
                        <span>{isRecalculatingCats ? 'جاري إعادة الحساب...' : 'إعادة حساب الأقسام والإحصائيات'}</span>
                      </button>
                    )}
                  </div>
                </div>

                {categories.length === 0 ? (
                  <div className="text-center py-8 px-4 bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-dashed border-slate-300 dark:border-slate-700">
                    <Layers className="w-8 h-8 text-slate-400 dark:text-slate-500 mx-auto mb-2 opacity-60" />
                    <p className="text-xs font-bold text-slate-700 dark:text-slate-200">لا توجد أي تصنيفات مضافة بعد</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 max-w-md mx-auto">
                      المكتبة تبدأ بدون تصنيفات مسبقة. استخدم النموذج أعلاه لإنشاء وتحديد الأقسام والتصنيفات المناسبة لنظام مدرستكم.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {categories.map((cat) => {
                      const bookCount = books.filter((b) => b.category_id === cat.id).length;
                      return (
                        <div
                          key={cat.id}
                          className="bg-white dark:bg-slate-800/80 rounded-xl p-3 border border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 transition flex items-center justify-between gap-2 shadow-2xs"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className="w-3.5 h-3.5 rounded-full shrink-0 shadow-2xs"
                              style={{ backgroundColor: cat.color || '#2563eb' }}
                            />
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">{cat.name}</p>
                              {cat.description && (
                                <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">{cat.description}</p>
                              )}
                              <span className="text-[10px] text-blue-600 dark:text-blue-400 font-semibold">
                                {bookCount} كتاب
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleStartEditCat(cat)}
                              className="w-9 h-9 sm:w-auto sm:h-auto sm:p-1.5 flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 rounded-lg transition cursor-pointer"
                              title="تعديل اسم أو لون القسم"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteCategory(cat.id, cat.name)}
                              className="w-9 h-9 sm:w-auto sm:h-auto sm:p-1.5 flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition cursor-pointer"
                              title="حذف هذا القسم"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Modal Footer */}
            <div className="bg-slate-50 dark:bg-slate-800/60 p-4 border-t border-slate-200 dark:border-slate-800 flex justify-end shrink-0 safe-bottom">
              <button
                type="button"
                onClick={() => {
                  setIsCategoryModalOpen(false);
                  handleCancelEditCat();
                  setCatMsg(null);
                }}
                className="bg-slate-900 hover:bg-slate-800 dark:bg-slate-700 dark:hover:bg-slate-600 text-white font-bold text-xs px-5 py-2.5 rounded-xl transition cursor-pointer min-h-[42px] sm:min-h-0"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Clear All Books Confirmation Modal */}
      {isClearConfirmOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl max-w-md w-full overflow-hidden shadow-2xl border border-slate-200 dark:border-slate-800 text-right max-h-[92dvh] flex flex-col">
            <div className="sm:hidden flex justify-center pt-2.5 pb-0.5 bg-rose-600 shrink-0">
              <span className="w-10 h-1.5 rounded-full bg-white/35" />
            </div>
            <div className="bg-rose-600 text-white px-5 py-4 sm:p-5 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-white/20 text-white flex items-center justify-center shrink-0">
                  <Trash2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold">تفريغ وحذف جميع كتب الفهرس</h3>
                  <p className="text-[10px] text-rose-100">تحذير: هذا الإجراء لا يمكن التراجع عنه</p>
                </div>
              </div>
              <button
                onClick={() => setIsClearConfirmOpen(false)}
                className="w-10 h-10 sm:w-8 sm:h-8 rounded-full text-white/70 hover:text-white hover:bg-white/10 flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto overscroll-contain safe-bottom">
              <div className="bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-2xl p-4 text-xs text-rose-900 dark:text-rose-200 leading-relaxed flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold mb-1">هل أنت متأكد من تفريغ الفهرس؟</p>
                  <p>
                    سيتم حذف جميع الكتب الحالية ({books.length} كتاب) نهائياً من قاعدة بيانات السيرفر ومن الموقع والذاكرة المحلية، وتصفير الفهرس للبدء بكتب مدرستك الحقيقية.
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  disabled={isClearingAll}
                  onClick={() => setIsClearConfirmOpen(false)}
                  className="px-4 py-2.5 text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl cursor-pointer min-h-[42px] sm:min-h-0"
                >
                  إلغاء
                </button>
                <button
                  type="button"
                  disabled={isClearingAll}
                  onClick={async () => {
                    if (!onClearAllBooks) return;
                    setIsClearingAll(true);
                    try {
                      const ok = await onClearAllBooks();
                      if (ok) {
                        setIsClearConfirmOpen(false);
                      } else {
                        alert('حدث خطأ أثناء تفريغ الكتب');
                      }
                    } finally {
                      setIsClearingAll(false);
                    }
                  }}
                  className="bg-rose-600 hover:bg-rose-700 disabled:bg-slate-400 dark:disabled:bg-slate-700 text-white px-5 py-2.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-xs min-h-[42px] sm:min-h-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{isClearingAll ? 'جاري التفريغ...' : 'نعم، تفريغ وحذف كل الكتب'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Sync Existing Book Locations Modal (مزامنة العامود والرف للكتب الحالية) */}
      {isSyncLocationsOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 dark:bg-slate-950/80 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-2xl max-w-3xl w-full shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col max-h-[92dvh] animate-in slide-in-from-bottom sm:slide-in-from-bottom-0 sm:zoom-in-95 duration-200">
            <div className="sm:hidden flex justify-center pt-2.5 pb-1 bg-slate-900 dark:bg-slate-950 shrink-0">
              <span className="w-10 h-1.5 rounded-full bg-slate-700" />
            </div>
            <div className="bg-slate-900 dark:bg-slate-950 text-white px-4 py-3.5 sm:p-5 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-amber-500/20 border border-amber-400/30 flex items-center justify-center text-amber-400 shrink-0">
                  <Columns3 className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm sm:text-base font-bold text-white truncate">مزامنة مواقع العامود والرف للكتب الحالية</h3>
                  <p className="text-[11px] sm:text-xs text-slate-300 line-clamp-1">
                    استخراج وتوحيد رقم العامود وحرف الرف لجميع الكتب المسجلة وإعادة ترتيب الفهرس تلقائياً
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsSyncLocationsOpen(false)}
                className="text-slate-400 hover:text-white w-10 h-10 sm:w-8 sm:h-8 flex items-center justify-center rounded-full hover:bg-slate-800 transition cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 sm:p-6 space-y-4 sm:space-y-5 flex-1 overflow-y-auto overscroll-contain text-right">
              {/* Summary Stats */}
              <div className="grid grid-cols-3 gap-2 sm:gap-3 text-center">
                <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl p-3">
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold">إجمالي الكتب</p>
                  <p className="text-lg font-black text-slate-900 dark:text-slate-100 font-mono mt-0.5">
                    {syncLocationsResult?.totalBooks ?? locationStats.total}
                  </p>
                </div>
                <div className="bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 rounded-xl p-3">
                  <p className="text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold">مكتملة (عامود + رف)</p>
                  <p className="text-lg font-black text-emerald-700 dark:text-emerald-300 font-mono mt-0.5">
                    {syncLocationsResult
                      ? (syncLocationsResult.totalBooks || 0) - (syncLocationsResult.missingCount || 0)
                      : locationStats.withBoth}
                  </p>
                </div>
                <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-xl p-3">
                  <p className="text-[11px] text-amber-700 dark:text-amber-400 font-semibold">ينقصها عامود أو رف</p>
                  <p className="text-lg font-black text-amber-700 dark:text-amber-300 font-mono mt-0.5">
                    {syncLocationsResult?.missingCount ?? locationStats.missingCount}
                  </p>
                </div>
              </div>

              {/* Result Message Banner */}
              {syncLocationsResult && (
                <div
                  className={`p-3.5 rounded-xl text-xs font-semibold flex items-start gap-2.5 border ${
                    syncLocationsResult.success
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200 border-emerald-200 dark:border-emerald-800'
                      : 'bg-rose-50 dark:bg-rose-950/40 text-rose-900 dark:text-rose-200 border-rose-200 dark:border-rose-800'
                  }`}
                >
                  {syncLocationsResult.success ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                  )}
                  <div className="space-y-1">
                    {syncLocationsResult.success ? (
                      <>
                        <p className="font-bold">
                          تمت مزامنة الكتب بنجاح: تم تحديث وتوحيد ({syncLocationsResult.syncedCount ?? 0}) كتاب، وتطابق ({syncLocationsResult.alreadySyncedCount ?? 0}) كتاب مسبقاً.
                        </p>
                        {(syncLocationsResult.missingCount ?? 0) > 0 ? (
                          <p className="text-[11px] opacity-90">
                            تبقى {syncLocationsResult.missingCount} كتاب بدون رقم عامود أو حرف رف؛ يمكنك إضافتها مباشرة من القائمة أدناه ثم الحفظ.
                          </p>
                        ) : (
                          <p className="text-[11px] opacity-90">جميع الكتب الآن تحتوي على رقم العامود وحرف الرف ومرتبة تلقائياً.</p>
                        )}
                      </>
                    ) : (
                      <p>{syncLocationsResult.error || 'تعذر مزامنة الكتب الحالية'}</p>
                    )}
                  </div>
                </div>
              )}

              {/* Primary Auto Sync Action */}
              <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <p className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                    <MapPin className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <span>مزامنة وتوحيد بيانات المواقع تلقائياً</span>
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    يفحص النصوص المسجلة سابقاً (مثل: 3 د، عمود ٤ رف هـ، وصف الكتاب) ويستخرج العامود والرف ويرتب الكتب تصاعدياً.
                  </p>
                </div>
                <button
                  type="button"
                  id="btn-run-auto-sync-locations"
                  onClick={handleRunAutoSyncLocations}
                  disabled={isSyncingLocations || books.length === 0}
                  className="bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-bold px-4 py-2.5 rounded-xl shadow-xs transition flex items-center gap-2 cursor-pointer shrink-0 w-full sm:w-auto justify-center"
                >
                  <RefreshCw className={`w-4 h-4 ${isSyncingLocations ? 'animate-spin' : ''}`} />
                  <span>{isSyncingLocations ? 'جاري المزامنة...' : 'مزامنة الكتب الحالية تلقائياً'}</span>
                </button>
              </div>

              {/* Quick Bulk Fill for Books Missing Column or Shelf */}
              {(() => {
                const itemsToFix = syncLocationsResult?.missingBooks ?? locationStats.missingList;
                if (itemsToFix.length === 0) {
                  return (
                    <div className="text-center py-6 bg-emerald-50/60 dark:bg-emerald-950/20 rounded-xl border border-dashed border-emerald-300 dark:border-emerald-800">
                      <CheckCircle2 className="w-7 h-7 text-emerald-600 dark:text-emerald-400 mx-auto mb-1.5" />
                      <p className="text-xs font-bold text-emerald-800 dark:text-emerald-200">
                        جميع الكتب في الفهرس مضبوطة برقم العامود وحرف الرف.
                      </p>
                    </div>
                  );
                }

                return (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h4 className="text-xs font-bold text-slate-800 dark:text-slate-100">
                        كتب ينقصها رقم العامود أو حرف الرف ({itemsToFix.length})
                      </h4>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        أدخل العامود (رقم) والرف (حرف) مباشرة ثم احفظ
                      </span>
                    </div>

                    <div className="border border-slate-200 dark:border-slate-700 rounded-xl divide-y divide-slate-100 dark:divide-slate-800 max-h-64 overflow-y-auto">
                      {itemsToFix.map((item) => {
                        const draft = manualLocationEdits[item.id] || {
                          col: item.column_number || '',
                          letter: item.shelf_letter || '',
                        };
                        return (
                          <div
                            key={`sync-miss-${item.id}`}
                            className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 bg-white dark:bg-slate-900"
                          >
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">{item.title}</p>
                              <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                                {item.author} • المسجل حالياً: {item.shelf_location || 'غير محدد'}
                              </p>
                            </div>
                            <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto">
                              <input
                                type="text"
                                inputMode="numeric"
                                value={draft.col}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  const cleaned = val.trim() ? sanitizeColumnNumber(val) : '';
                                  setManualLocationEdits((prev) => ({
                                    ...prev,
                                    [item.id]: { ...draft, col: val.trim() ? (cleaned || draft.col) : '' },
                                  }));
                                }}
                                placeholder="العامود (رقم)"
                                className="flex-1 sm:flex-none sm:w-24 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-2 sm:py-1.5 text-xs text-center font-mono font-bold text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-blue-500"
                              />
                              <input
                                type="text"
                                maxLength={2}
                                value={draft.letter}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  const cleaned =
                                    val.trim() === 'هـ'
                                      ? 'هـ'
                                      : val.trim()
                                        ? sanitizeShelfLetter(val)
                                        : '';
                                  setManualLocationEdits((prev) => ({
                                    ...prev,
                                    [item.id]: { ...draft, letter: val.trim() ? (cleaned || draft.letter) : '' },
                                  }));
                                }}
                                placeholder="الرف (حرف)"
                                className="flex-1 sm:flex-none sm:w-24 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-2 sm:py-1.5 text-xs text-center font-bold text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-blue-500"
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={handleSaveManualSyncedLocations}
                        disabled={isSyncingLocations}
                        className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-bold px-5 py-2.5 rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer shadow-xs w-full sm:w-auto min-h-[42px] sm:min-h-0"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>حفظ ومزامنة المواقع المدخلة</span>
                      </button>
                    </div>
                  </div>
                );
              })()}
            </div>

            <div className="bg-slate-50 dark:bg-slate-800/60 p-4 border-t border-slate-200 dark:border-slate-800 flex justify-end shrink-0 safe-bottom">
              <button
                type="button"
                onClick={() => setIsSyncLocationsOpen(false)}
                className="bg-slate-900 hover:bg-slate-800 dark:bg-slate-700 dark:hover:bg-slate-600 text-white font-bold text-xs px-5 py-2.5 rounded-xl transition cursor-pointer min-h-[42px] sm:min-h-0"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
