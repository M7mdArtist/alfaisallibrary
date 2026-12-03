import React, { useState, useMemo, useEffect } from 'react';
import { Search, Book, Bookmark, MapPin, Hash, CheckCircle2, AlertTriangle, Layers, Info, QrCode, ArrowUpDown } from 'lucide-react';
import { Book as BookType, Category, User as UserType } from '../types';
import { sortBooksByShelfLocation } from '../utils/shelfSorter';

interface OpacCatalogProps {
  books: BookType[];
  categories: Category[];
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  selectedCategory: number | null;
  setSelectedCategory: (catId: number | null) => void;
  availableOnly: boolean;
  setAvailableOnly: (avail: boolean) => void;
  currentUser: UserType | null;
  onSelectBookForBorrow: (book: BookType) => void;
  onOpenRegister: () => void;
}

export const OpacCatalog: React.FC<OpacCatalogProps> = ({
  books,
  categories,
  searchQuery,
  setSearchQuery,
  selectedCategory,
  setSelectedCategory,
  availableOnly,
  setAvailableOnly,
  currentUser,
  onSelectBookForBorrow,
  onOpenRegister,
}) => {
  const [selectedBookModal, setSelectedBookModal] = useState<BookType | null>(null);
  const [reservationNotice, setReservationNotice] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<'shelf' | 'title' | 'newest'>('shelf');

  const displayedBooks = useMemo(() => {
    const result = [...books];
    if (searchQuery.trim()) {
      return result; // search query ranking already incorporates shelf location order for ties
    }
    if (sortBy === 'shelf') {
      return sortBooksByShelfLocation(result);
    } else if (sortBy === 'title') {
      return result.sort((a, b) => (a.title || '').localeCompare(b.title || '', 'ar'));
    } else {
      return result.sort((a, b) => (b.id || 0) - (a.id || 0));
    }
  }, [books, searchQuery, sortBy]);

  const PAGE_SIZE = 24;
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [searchQuery, selectedCategory, availableOnly, sortBy]);

  const visibleBooks = useMemo(
    () => displayedBooks.slice(0, visibleCount),
    [displayedBooks, visibleCount]
  );

  const isStaff = currentUser && (currentUser.role === 'admin' || currentUser.role === 'librarian');

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Toast Notice if reserved */}
      {reservationNotice && (
        <div className="bg-emerald-600 text-white px-4 py-3 rounded-xl shadow-lg flex items-center justify-between text-xs sm:text-sm animate-in fade-in duration-200">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 shrink-0" />
            <span>{reservationNotice}</span>
          </div>
          <button
            onClick={() => setReservationNotice(null)}
            className="text-white/80 hover:text-white mr-2 text-base cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* Hero / Search Section */}
      <div className="bg-gradient-to-r from-slate-900 via-blue-950 to-slate-900 rounded-2xl p-4 sm:p-8 text-white shadow-xl relative overflow-hidden border border-slate-800">
        <div className="absolute -left-10 -bottom-10 w-48 h-48 bg-blue-500/10 rounded-full blur-3xl pointer-events-none"></div>
        <div className="absolute right-0 top-0 w-64 h-64 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none"></div>

        <div className="relative z-10 max-w-3xl">
          <span className="text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-blue-400 bg-blue-950/80 px-2.5 py-0.5 sm:px-3 sm:py-1 rounded-full border border-blue-800/80 inline-block mb-2 sm:mb-3">
            فهرس البحث العام في مقتنيات المكتبة
          </span>
          <h2 className="text-xl sm:text-3xl font-bold tracking-tight text-white mb-1.5 sm:mb-2">
            ابحث في مقتنيات مكتبة المدرسة
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 mb-4 sm:mb-6 leading-relaxed">
            ابحث بالاسم، المؤلف، الرقم المعياري الدولي (ISBN) أو التصنيف الموضوعي.
          </p>

          {/* Search Bar Input */}
          <div className="flex flex-col sm:flex-row gap-2.5 sm:gap-3">
            <div className="relative flex-1">
              <Search className="absolute right-3.5 top-1/2 -translate-y-1/2 w-4 h-4 sm:w-5 sm:h-5 text-slate-400" />
              <input
                id="input-opac-search"
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ابحث عن كتاب، مؤلف، أو موضوع..."
                className="w-full bg-slate-800/90 text-white placeholder-slate-400 pr-10 pl-4 py-2.5 sm:py-3 rounded-xl border border-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-base sm:text-sm transition shadow-inner"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-white bg-slate-700 px-2 py-0.5 rounded cursor-pointer"
                >
                  مسح
                </button>
              )}
            </div>

            <button
              id="filter-available-toggle"
              onClick={() => setAvailableOnly(!availableOnly)}
              className={`flex items-center justify-center gap-2 px-4 py-2.5 sm:py-3 rounded-xl text-xs sm:text-sm font-medium border transition cursor-pointer shrink-0 ${
                availableOnly
                  ? 'bg-emerald-600 text-white border-emerald-500'
                  : 'bg-slate-800/80 text-slate-300 border-slate-700 hover:bg-slate-700'
              }`}
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>المتاح فقط للإعارة</span>
            </button>
          </div>
        </div>
      </div>

      {/* Category Pills */}
      {categories.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none">
          <button
            onClick={() => setSelectedCategory(null)}
            className={`text-xs px-3 py-1.5 rounded-lg whitespace-nowrap font-medium transition cursor-pointer ${
              selectedCategory === null
                ? 'bg-blue-600 text-white shadow-sm'
                : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
            }`}
          >
            جميع الأقسام ({books.length})
          </button>
          {categories.map((cat) => {
            const isSelected = selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                onClick={() => setSelectedCategory(isSelected ? null : cat.id)}
                className={`text-xs px-3 py-1.5 rounded-lg whitespace-nowrap font-medium transition flex items-center gap-1.5 cursor-pointer ${
                  isSelected
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-100'
                }`}
              >
                <span>{cat.name}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Results Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between text-xs text-slate-500 gap-2 px-1">
        <p>
          عدد النتائج: <strong className="text-slate-800 font-semibold">{displayedBooks.length}</strong> كتاب
        </p>

        {/* Sort indicator & selector */}
        <div className="flex items-center gap-1.5 self-end sm:self-auto bg-white border border-slate-200 rounded-xl px-2.5 py-1.5 shadow-2xs">
          <ArrowUpDown className="w-3.5 h-3.5 text-blue-600" />
          <span className="text-slate-400 text-[11px]">الترتيب:</span>
          <select
            id="select-opac-sort"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as any)}
            className="bg-transparent text-slate-800 font-bold text-xs outline-none cursor-pointer"
          >
            <option value="shelf">حسب العواميد ثم الرفوف (1 أ، 1 ب...)</option>
            <option value="title">أبجدياً حسب العنوان (أ - ي)</option>
            <option value="newest">الأحدث تسجيلاً</option>
          </select>
        </div>
      </div>

      {/* Books Grid */}
      {displayedBooks.length === 0 ? (
        <div className="text-center py-16 bg-white rounded-2xl border border-slate-200 p-8 shadow-sm">
          <Book className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <h3 className="text-base font-bold text-slate-700 mb-1">لم يتم العثور على كتب مطابقة للبحث</h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto mb-4">
            جرب البحث بكلمات أخرى أو قم بإلغاء خيار &quot;المتاح فقط&quot; لعرض جميع الكتب المسجلة.
          </p>
          <button
            onClick={() => {
              setSearchQuery('');
              setSelectedCategory(null);
              setAvailableOnly(false);
            }}
            className="text-xs text-blue-600 hover:underline font-semibold"
          >
            إعادة تعيين البحث
          </button>
        </div>
      ) : (
        <>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {visibleBooks.map((book) => {
            const isAvailable = book.available_copies > 0;
            return (
              <div
                key={book.id}
                className="bg-white rounded-xl border border-slate-200 shadow-sm hover:shadow-md transition duration-200 flex flex-col overflow-hidden group"
              >
                {/* Book Cover / Visual Top */}
                <div className="relative h-44 bg-slate-100 overflow-hidden flex items-center justify-center">
                  {book.cover_url ? (
                    <img
                      src={book.cover_url}
                      alt={book.title}
                      loading="lazy"
                      decoding="async"
                      className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center text-slate-400 bg-slate-50">
                      <Book className="w-10 h-10 mb-1 opacity-50" />
                      <span className="text-[11px]">لا يتوفر غلاف</span>
                    </div>
                  )}

                  {/* Badges Over Cover */}
                  <div className="absolute top-2 right-2 flex flex-col gap-1 items-end">
                    {book.category_name && (
                      <span className="bg-slate-900/90 text-blue-300 text-[10px] font-medium px-2 py-0.5 rounded shadow">
                        {book.category_name}
                      </span>
                    )}
                  </div>

                  <div className="absolute bottom-2 right-2">
                    <span
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded-full shadow-sm flex items-center gap-1 ${
                        isAvailable
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                          : 'bg-rose-100 text-rose-800 border border-rose-300'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${isAvailable ? 'bg-emerald-600' : 'bg-rose-600'}`}
                      ></span>
                      <span>
                        {isAvailable
                          ? `متاح (${book.available_copies} من ${book.total_copies})`
                          : 'مستعار بالكامل'}
                      </span>
                    </span>
                  </div>
                </div>

                {/* Content */}
                <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                  <div>
                    <h3 className="book-title-text font-bold text-slate-900 text-sm line-clamp-2 hover:text-blue-600 cursor-pointer" onClick={() => setSelectedBookModal(book)}>
                      {book.title}
                    </h3>
                    <p className="text-xs text-slate-600 mt-1 flex items-center gap-1">
                      <span>المؤلف:</span>
                      <strong className="font-medium text-slate-800">{book.author}</strong>
                    </p>
                    {book.category_name && (
                      <p className="text-[11px] text-blue-600 bg-blue-50 px-2 py-0.5 rounded mt-2 inline-block">
                        {book.category_name}
                      </p>
                    )}
                  </div>

                  {/* Metadata Row */}
                  <div className="border-t border-slate-100 pt-2 text-[11px] text-slate-500 space-y-1">
                    {book.shelf_location && (
                      <div className="flex items-center gap-1 text-slate-600">
                        <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                        <span className="truncate">{book.shelf_location}</span>
                      </div>
                    )}
                    <div className="flex items-center justify-between text-slate-500 text-[11px]">
                      <span>رمز التصنيف: {book.dewey_code || 'عام'}</span>
                      {book.publish_year ? <span>{book.publish_year}م</span> : <span className="text-slate-400 text-[10px]">بدون تاريخ طبع</span>}
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="pt-2 flex items-center gap-2">
                    <button
                      id={`btn-view-book-${book.id}`}
                      onClick={() => setSelectedBookModal(book)}
                      className="flex-1 text-xs bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium py-2 rounded-lg transition text-center"
                    >
                      التفاصيل والفهرس
                    </button>

                    {isStaff ? (
                      <button
                        id={`btn-borrow-book-${book.id}`}
                        onClick={() => onSelectBookForBorrow(book)}
                        disabled={!isAvailable}
                        className={`text-xs px-3 py-2 rounded-lg font-medium transition ${
                          isAvailable
                            ? 'bg-blue-600 hover:bg-blue-700 text-white'
                            : 'bg-slate-200 text-slate-400 cursor-not-allowed'
                        }`}
                        title="إعارة فورية للطالب"
                      >
                        إعارة
                      </button>
                    ) : (
                      <button
                        onClick={() => setSelectedBookModal(book)}
                        className="text-xs px-3 py-2 bg-blue-50 text-blue-700 hover:bg-blue-100 rounded-lg font-medium transition"
                      >
                        حجز
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {visibleBooks.length < displayedBooks.length && (
          <div className="pt-4 flex flex-col items-center gap-2">
            <p className="text-xs text-slate-500">
              عرض <strong className="text-slate-800">{visibleBooks.length}</strong> من أصل{' '}
              <strong className="text-slate-800">{displayedBooks.length}</strong> كتاب
            </p>
            <button
              type="button"
              onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
              className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold px-5 py-2.5 rounded-xl shadow-xs transition cursor-pointer"
            >
              عرض {Math.min(PAGE_SIZE, displayedBooks.length - visibleBooks.length)} كتاباً إضافياً
            </button>
          </div>
        )}
        </>
      )}

      {/* Book Detail Modal */}
      {selectedBookModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white rounded-t-3xl sm:rounded-2xl max-w-2xl w-full shadow-2xl overflow-hidden border border-slate-200 animate-in slide-in-from-bottom sm:slide-in-from-bottom-0 sm:zoom-in-95 duration-200 max-h-[92vh] flex flex-col">
            {/* Modal Header */}
            <div className="bg-slate-900 text-white p-4 sm:p-5 flex items-start justify-between shrink-0">
              <div>
                <span className="text-[10px] bg-blue-600 text-white font-mono px-2 py-0.5 rounded">
                  بطاقة فهرسة الكتاب - كوها
                </span>
                <h3 className="book-title-text text-base sm:text-lg font-bold mt-1 text-white">{selectedBookModal.title}</h3>
                <p className="text-xs text-slate-300">تأليف: {selectedBookModal.author}</p>
              </div>
              <button
                onClick={() => setSelectedBookModal(null)}
                className="text-slate-400 hover:text-white w-8 h-8 flex items-center justify-center rounded-full hover:bg-white/10 text-base cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-4 sm:p-6 space-y-4 overflow-y-auto flex-1 overscroll-contain">
              <div className="flex flex-col sm:flex-row gap-4 sm:gap-5">
                <div className="w-28 sm:w-32 h-36 sm:h-44 rounded-lg bg-slate-100 overflow-hidden shrink-0 border border-slate-200 shadow-sm mx-auto sm:mx-0">
                  {selectedBookModal.cover_url ? (
                    <img
                      src={selectedBookModal.cover_url}
                      alt={selectedBookModal.title}
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-slate-400">
                      <Book className="w-8 h-8 opacity-40" />
                    </div>
                  )}
                </div>

                <div className="flex-1 space-y-2.5 text-xs">
                  <div className="grid grid-cols-2 gap-2 bg-slate-50 p-3 rounded-xl border border-slate-100">
                    <div>
                      <span className="text-slate-500 block">تصنيف الكتاب:</span>
                      <strong className="text-slate-900 text-sm">
                        {selectedBookModal.category_name || 'عام'}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block">موقع الرف:</span>
                      <strong className="text-slate-900">{selectedBookModal.shelf_location || 'المستودع الرئيسي'}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block">الرقم المعياري (ISBN):</span>
                      <strong className="font-mono text-slate-800">{selectedBookModal.isbn || 'غير متوفر'}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block">رمز التصنيف:</span>
                      <strong className="font-mono text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded text-xs">{selectedBookModal.dewey_code || 'عام'}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block">دار النشر:</span>
                      <span className="text-slate-800">{selectedBookModal.publisher || 'دار نشر وطنية'}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">سنة النشر:</span>
                      <span className="text-slate-800">{selectedBookModal.publish_year ? `${selectedBookModal.publish_year}م` : 'بدون تاريخ طبع'}</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between p-3 rounded-xl bg-slate-100 border border-slate-200">
                    <div>
                      <span className="text-slate-600 font-medium">حالة التوفر بالمكتبة:</span>
                      <p className="text-[11px] text-slate-500">
                        النسخ المتوفرة حالياً على الرف: <strong className="text-emerald-700 font-bold">{selectedBookModal.available_copies}</strong> من إجمالي {selectedBookModal.total_copies}
                      </p>
                    </div>
                    <span
                      className={`text-xs px-2.5 py-1 rounded-full font-bold ${
                        selectedBookModal.available_copies > 0
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {selectedBookModal.available_copies > 0 ? 'متاح للإعارة' : 'غير متوفر'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Description */}
              {selectedBookModal.description && (
                <div>
                  <h4 className="text-xs font-bold text-slate-700 mb-1">نبذة عن الكتاب:</h4>
                  <p className="text-xs text-slate-600 leading-relaxed bg-slate-50 p-3 rounded-lg border border-slate-200/70">
                    {selectedBookModal.description}
                  </p>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="bg-slate-50 px-4 sm:px-6 py-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 shrink-0 safe-bottom">
              <button
                onClick={() => setSelectedBookModal(null)}
                className="text-xs text-slate-600 hover:text-slate-900 font-medium px-4 py-2 rounded-lg border border-slate-200 hover:bg-slate-100 cursor-pointer"
              >
                إغلاق
              </button>

              <div className="flex items-center gap-2">
                {isStaff ? (
                  <button
                    onClick={() => {
                      const book = selectedBookModal;
                      setSelectedBookModal(null);
                      onSelectBookForBorrow(book);
                    }}
                    disabled={selectedBookModal.available_copies <= 0}
                    className="text-xs bg-blue-600 hover:bg-blue-700 text-white font-semibold px-4 py-2 rounded-lg shadow-sm disabled:bg-slate-300 cursor-pointer"
                  >
                    الانتقال لمكتب الإعارة الفورية
                  </button>
                ) : currentUser ? (
                  <button
                    onClick={() => {
                      setReservationNotice(`تم تسجيل طلب حجز كتاب "${selectedBookModal.title}" للطالب ${currentUser.full_name}. يرجى التوجه للمكتبة لاستلامه.`);
                      setSelectedBookModal(null);
                    }}
                    className="text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-semibold px-4 py-2 rounded-lg shadow-sm cursor-pointer"
                  >
                    طلب استعارة وحجز النسخة
                  </button>
                ) : (
                  <button
                    onClick={() => {
                      setSelectedBookModal(null);
                      onOpenRegister();
                    }}
                    className="text-xs bg-blue-600 hover:bg-blue-700 text-white font-semibold px-4 py-2 rounded-lg shadow-sm cursor-pointer"
                  >
                    تسجيل حساب طالب للاستعارة
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
