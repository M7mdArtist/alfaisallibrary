import React, { useState, useEffect } from 'react';
import {
  Quote,
  Search,
  Copy,
  Check,
  ExternalLink,
  Eye,
  EyeOff,
  Trash2,
  CheckCircle2,
  AlertCircle,
  X,
  BookOpen,
  ShieldCheck,
  SlidersHorizontal,
  RefreshCw,
  Archive,
  Calendar,
  User as UserIcon,
  Image as ImageIcon,
  Info,
  Maximize2,
} from 'lucide-react';
import { MagazineQuote, User } from '../types';
import { getStoredAuthHeaders } from '../utils/authInterceptor';
import { isSafeQuoteImageUrl } from '../utils/quoteImage';

function formatRoleArabic(role?: string): string {
  switch (role) {
    case 'admin':
      return 'مشرف عام';
    case 'manager':
      return 'مسؤول المكتبة';
    case 'librarian':
      return 'موظف إعارة';
    case 'teacher':
      return 'معلم';
    case 'student':
      return 'طالب';
    default:
      return role || 'غير محدد';
  }
}

interface QuotesManagerModuleProps {
  currentUser: User | null;
  magazinesEnabled: boolean;
  quotesEnabled: boolean;
  managerQuoteToggleVisible: boolean;
  readingGroupName?: string;
  onOpenSubmitQuote?: () => void;
  onOpenVisibilitySettings?: () => void;
  onOpenPatrons?: () => void;
  onRefreshSettings?: () => void | Promise<void>;
}

export const QuotesManagerModule: React.FC<QuotesManagerModuleProps> = ({
  currentUser,
  magazinesEnabled,
  quotesEnabled,
  managerQuoteToggleVisible,
  readingGroupName = 'مجموعة القراءة',
  onOpenSubmitQuote,
  onOpenVisibilitySettings,
  onOpenPatrons,
  onRefreshSettings,
}) => {
  const [quotes, setQuotes] = useState<MagazineQuote[]>([]);
  const [quotesLoading, setQuotesLoading] = useState(true);
  const [quoteSearch, setQuoteSearch] = useState('');
  const [quoteStatusFilter, setQuoteStatusFilter] = useState<'all' | 'approved' | 'hidden'>('all');
  const [readingGroupOnly, setReadingGroupOnly] = useState(false);

  const [localQuotesEnabled, setLocalQuotesEnabled] = useState(quotesEnabled);
  const [localManagerToggleVisible, setLocalManagerToggleVisible] = useState(managerQuoteToggleVisible);
  const [togglingQuotes, setTogglingQuotes] = useState(false);
  const [updatingQuoteId, setUpdatingQuoteId] = useState<number | null>(null);
  const [confirmDeleteQuoteId, setConfirmDeleteQuoteId] = useState<number | null>(null);
  const [deletingQuoteId, setDeletingQuoteId] = useState<number | null>(null);
  const [copiedQuoteLink, setCopiedQuoteLink] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [selectedQuoteModal, setSelectedQuoteModal] = useState<MagazineQuote | null>(null);
  const [archiveModalQuote, setArchiveModalQuote] = useState<MagazineQuote | null>(null);
  const [archiveReasonInput, setArchiveReasonInput] = useState('');
  const [lightboxImageUrl, setLightboxImageUrl] = useState<string | null>(null);

  useEffect(() => {
    setLocalQuotesEnabled(quotesEnabled);
  }, [quotesEnabled]);

  useEffect(() => {
    setLocalManagerToggleVisible(managerQuoteToggleVisible);
  }, [managerQuoteToggleVisible]);

  const loadQuotes = async () => {
    setQuotesLoading(true);
    try {
      const res = await fetch('/api/magazines/quotes?scope=manage', {
        cache: 'no-store',
        headers: {
          ...getStoredAuthHeaders(),
        },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || 'تعذر تحميل اقتباسات مجلة الفيصل');
      }
      setQuotes(Array.isArray(data?.quotes) ? data.quotes : []);
      if (typeof data?.quotesEnabled === 'boolean') {
        setLocalQuotesEnabled(data.quotesEnabled);
      }
      if (typeof data?.managerToggleVisible === 'boolean') {
        setLocalManagerToggleVisible(data.managerToggleVisible);
      }
    } catch (err: any) {
      setNotice({ type: 'error', text: err?.message || 'تعذر تحميل الاقتباسات' });
    } finally {
      setQuotesLoading(false);
    }
  };

  useEffect(() => {
    loadQuotes();
  }, [currentUser?.id, currentUser?.role]);

  const handleCopyQuoteSubmitUrl = () => {
    const fullUrl = `${window.location.origin}/magazines/submit`;
    navigator.clipboard?.writeText(fullUrl).catch(() => {});
    setCopiedQuoteLink(true);
    setTimeout(() => setCopiedQuoteLink(false), 2500);
  };

  const handleToggleQuotesFeature = async (nextEnabled: boolean) => {
    setTogglingQuotes(true);
    setNotice(null);
    try {
      const res = await fetch('/api/magazines/quotes/toggle', {
        method: 'PUT',
        headers: {
          ...getStoredAuthHeaders(),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ enabled: nextEnabled }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || 'تعذر تغيير حالة ميزة تسجيل الاقتباسات');
      }
      setLocalQuotesEnabled(Boolean(data?.quotesEnabled));
      setNotice({
        type: 'success',
        text: data?.message || (nextEnabled ? 'تم تفعيل ميزة تسجيل الاقتباس.' : 'تم تعطيل ميزة تسجيل الاقتباس.'),
      });
      if (onRefreshSettings) await onRefreshSettings();
    } catch (err: any) {
      setNotice({ type: 'error', text: err?.message || 'حدث خطأ أثناء تحديث حالة الاقتباسات' });
    } finally {
      setTogglingQuotes(false);
    }
  };

  const handleUpdateQuoteStatus = async (quote: MagazineQuote, nextStatus: 'approved' | 'hidden', archiveReason?: string) => {
    setUpdatingQuoteId(quote.id);
    setNotice(null);
    try {
      const res = await fetch(`/api/magazines/quotes/${quote.id}`, {
        method: 'PUT',
        headers: {
          ...getStoredAuthHeaders(),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          status: nextStatus,
          archive_reason: nextStatus === 'hidden' ? (archiveReason || '').trim() : undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || 'تعذر تحديث حالة الاقتباس');
      }
      const updatedQuote: MagazineQuote = data?.quote
        ? { ...quote, ...data.quote }
        : { ...quote, status: nextStatus };
      setQuotes((prev) => prev.map((q) => (q.id === quote.id ? updatedQuote : q)));
      if (selectedQuoteModal?.id === quote.id) {
        setSelectedQuoteModal(updatedQuote);
      }
      setArchiveModalQuote(null);
      setArchiveReasonInput('');
      setNotice({ type: 'success', text: data?.message || 'تم تحديث حالة الاقتباس.' });
    } catch (err: any) {
      setNotice({ type: 'error', text: err?.message || 'فشل تحديث حالة الاقتباس' });
    } finally {
      setUpdatingQuoteId(null);
    }
  };

  const handleToggleQuoteVisibility = async (quote: MagazineQuote) => {
    if (quote.status === 'approved') {
      setArchiveModalQuote(quote);
      setArchiveReasonInput('');
      return;
    }
    await handleUpdateQuoteStatus(quote, 'approved');
  };

  const handleDeleteQuote = async (id: number) => {
    setDeletingQuoteId(id);
    setNotice(null);
    try {
      const res = await fetch(`/api/magazines/quotes/${id}`, {
        method: 'DELETE',
        headers: {
          ...getStoredAuthHeaders(),
        },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || 'تعذر حذف الاقتباس');
      }
      setConfirmDeleteQuoteId(null);
      setQuotes((prev) => prev.filter((q) => q.id !== id));
      setNotice({ type: 'success', text: data?.message || 'تم حذف الاقتباس بنجاح.' });
    } catch (err: any) {
      setNotice({ type: 'error', text: err?.message || 'فشل حذف الاقتباس' });
    } finally {
      setDeletingQuoteId(null);
    }
  };

  const filteredQuotes = quotes.filter((item) => {
    if (quoteStatusFilter !== 'all' && item.status !== quoteStatusFilter) return false;
    if (readingGroupOnly && !item.submitter_is_reading_group) return false;
    const q = quoteSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      item.quote_text.toLowerCase().includes(q) ||
      item.submitted_by_name.toLowerCase().includes(q) ||
      (item.book_title || item.quote_source || '').toLowerCase().includes(q) ||
      (item.quote_category || '').toLowerCase().includes(q) ||
      (item.class_grade || '').toLowerCase().includes(q) ||
      (item.class_section || '').toLowerCase().includes(q) ||
      (item.page_number || '').toLowerCase().includes(q) ||
      (item.submitted_by_grade || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6" dir="rtl">
      {/* Header Banner */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2.5 flex-wrap">
            <Quote className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-slate-100">
              إدارة اقتباسات مجلة الفيصل
            </h2>
            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 inline-flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>محمي بصلاحيات الظهور</span>
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            مراجعة وتنظيم جميع الاقتباسات المرسلة عبر الرابط <span className="font-mono text-slate-700 dark:text-slate-200">/magazines/submit</span> والتحكم بظهورها أو أرشفتها.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          {onOpenPatrons && (
            <button
              type="button"
              onClick={onOpenPatrons}
              className="bg-teal-50 dark:bg-teal-950/40 hover:bg-teal-100 dark:hover:bg-teal-950/70 text-teal-800 dark:text-teal-300 border border-teal-200 dark:border-teal-800 text-xs font-bold px-3.5 py-2 rounded-xl transition inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <BookOpen className="w-4 h-4" />
              <span>تعيين {readingGroupName}</span>
            </button>
          )}

          {currentUser?.role === 'admin' && onOpenVisibilitySettings && (
            <button
              type="button"
              onClick={onOpenVisibilitySettings}
              className="bg-indigo-50 dark:bg-indigo-950/40 hover:bg-indigo-100 dark:hover:bg-indigo-950/70 text-indigo-800 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 text-xs font-bold px-3.5 py-2 rounded-xl transition inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <SlidersHorizontal className="w-4 h-4" />
              <span>تحديد من تظهر له الاقتباسات</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleCopyQuoteSubmitUrl}
            className="bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs font-bold px-3.5 py-2 rounded-xl transition inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            {copiedQuoteLink ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
            <span>{copiedQuoteLink ? 'تم نسخ الرابط' : 'نسخ رابط /magazines/submit'}</span>
          </button>

          {magazinesEnabled && localQuotesEnabled && onOpenSubmitQuote && (
            <button
              type="button"
              onClick={onOpenSubmitQuote}
              className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-3.5 py-2 rounded-xl transition inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <ExternalLink className="w-4 h-4" />
              <span>فتح نموذج الاقتباس</span>
            </button>
          )}
        </div>
      </div>

      {/* Role-Gated Toggle for Magazine Quote Submissions */}
      {(currentUser?.role === 'admin' || localManagerToggleVisible) && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <Quote className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <strong className="text-sm font-bold text-slate-900 dark:text-slate-100">
                ميزة استقبال الاقتباسات عبر /magazines/submit
              </strong>
              <span
                className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                  localQuotesEnabled
                    ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                    : 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                }`}
              >
                {localQuotesEnabled ? 'مفعّلة' : 'معطّلة'}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              تفعيل أو إيقاف استقبال اقتباسات الطلاب.
              {currentUser?.role === 'admin' && !localManagerToggleVisible && (
                <span className="block text-amber-600 dark:text-amber-400 font-semibold mt-1">
                  ملاحظة: زر التفعيل/الإيقاف هذا مخفي عن المسؤول حالياً حسب الإعدادات.
                </span>
              )}
            </p>
          </div>

          <div className="flex items-center gap-2 bg-slate-50 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700 shrink-0 self-start sm:self-auto">
            <button
              type="button"
              disabled={togglingQuotes}
              onClick={() => handleToggleQuotesFeature(true)}
              className={`px-4 py-2 rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap disabled:opacity-60 ${
                localQuotesEnabled
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700'
              }`}
            >
              تفعيل
            </button>
            <button
              type="button"
              disabled={togglingQuotes}
              onClick={() => handleToggleQuotesFeature(false)}
              className={`px-4 py-2 rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap disabled:opacity-60 ${
                !localQuotesEnabled
                  ? 'bg-rose-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700'
              }`}
            >
              إيقاف
            </button>
          </div>
        </div>
      )}

      {/* Feedback Banner */}
      {notice && (
        <div
          className={`rounded-2xl p-4 border text-xs sm:text-sm font-bold flex items-center justify-between gap-3 ${
            notice.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
              : 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-300'
          }`}
        >
          <div className="flex items-center gap-2">
            {notice.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{notice.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Quotes List & Filters */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              الاقتباسات المسجلة ({filteredQuotes.length})
            </h3>
            <button
              type="button"
              onClick={loadQuotes}
              disabled={quotesLoading}
              className="text-xs font-bold text-slate-500 hover:text-blue-600 dark:text-slate-400 dark:hover:text-blue-400 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 transition cursor-pointer"
              title="تحديث قائمة الاقتباسات"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${quotesLoading ? 'animate-spin' : ''}`} />
              <span>تحديث</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setReadingGroupOnly((v) => !v)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer inline-flex items-center gap-1.5 ${
                readingGroupOnly
                  ? 'bg-teal-600 text-white border-teal-600 shadow-xs'
                  : 'bg-teal-50 dark:bg-teal-950/40 text-teal-800 dark:text-teal-300 border-teal-200 dark:border-teal-800 hover:bg-teal-100'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>{readingGroupName} فقط</span>
            </button>

            <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl text-xs font-bold">
              {(
                [
                  { id: 'all', label: 'الكل' },
                  { id: 'approved', label: 'ظاهر / معتمد' },
                  { id: 'hidden', label: 'مؤرشف' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setQuoteStatusFilter(tab.id)}
                  className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                    quoteStatusFilter === tab.id
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={quoteSearch}
                onChange={(e) => setQuoteSearch(e.target.value)}
                placeholder="بحث بالاسم، الكتاب، التصنيف، أو النص..."
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl pr-9 pl-3 py-2 text-xs text-slate-900 dark:text-slate-100 outline-none focus:border-blue-500"
              />
            </div>
          </div>
        </div>

        {quotesLoading ? (
          <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
            جاري تحميل اقتباسات مجلة الفيصل...
          </div>
        ) : filteredQuotes.length === 0 ? (
          <div className="py-10 text-center text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            لا توجد اقتباسات مطابقة للعرض حالياً.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {filteredQuotes.map((item) => (
              <div key={item.id} className="py-4 flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                <div className="space-y-2 min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                      #{item.id}
                    </span>
                    <span
                      className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                        item.status === 'approved'
                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                          : 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60'
                      }`}
                    >
                      {item.status === 'approved' ? 'ظاهر / معتمد' : 'مؤرشف'}
                    </span>
                    <span className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-slate-100">
                      {item.submitted_by_name}
                    </span>
                    {item.submitted_by_role && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                        {formatRoleArabic(item.submitted_by_role)}
                      </span>
                    )}
                    {item.submitter_is_reading_group && (
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-teal-50 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300 border border-teal-200 dark:border-teal-800 inline-flex items-center gap-1">
                        <BookOpen className="w-3 h-3" />
                        <span>{readingGroupName}</span>
                      </span>
                    )}
                    {item.class_grade || item.class_section ? (
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 tabular-nums">
                        {item.class_grade ? `الفصل ${item.class_grade}` : ''}
                        {item.class_grade && item.class_section ? ' · ' : ''}
                        {item.class_section ? `شعبة ${item.class_section}` : ''}
                      </span>
                    ) : item.submitted_by_grade ? (
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300">
                        {item.submitted_by_grade}
                      </span>
                    ) : null}
                    {item.quote_category && (
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-lg bg-purple-50 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300">
                        التصنيف: {item.quote_category}
                      </span>
                    )}
                    {item.image_url && isSafeQuoteImageUrl(item.image_url) && (
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-lg bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 inline-flex items-center gap-1">
                        <ImageIcon className="w-3 h-3" />
                        <span>صورة مرفقة</span>
                      </span>
                    )}
                  </div>

                  <blockquote className="text-sm text-slate-800 dark:text-slate-100 leading-relaxed whitespace-pre-wrap bg-slate-50 dark:bg-slate-800/50 border-r-4 border-emerald-500 rounded-xl px-3.5 py-2.5">
                    «{item.quote_text}»
                  </blockquote>

                  {item.image_url && isSafeQuoteImageUrl(item.image_url) && (
                    <div className="pt-1">
                      <button
                        type="button"
                        onClick={() => setLightboxImageUrl(item.image_url!)}
                        className="group relative inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 p-1.5 hover:border-blue-400 transition cursor-pointer"
                        title="اضغط لعرض الصورة بالحجم الكامل"
                      >
                        <img
                          src={item.image_url}
                          alt={`صورة مرفقة لاقتباس #${item.id}`}
                          className="h-24 w-auto max-w-[200px] rounded-lg object-cover"
                        />
                        <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300 px-2 inline-flex items-center gap-1 group-hover:text-blue-600 dark:group-hover:text-blue-400">
                          <Maximize2 className="w-3.5 h-3.5" />
                          <span>معاينة الصورة المرفقة</span>
                        </span>
                      </button>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                    {(item.book_title || item.quote_source) && (
                      <span>
                        الكتاب / المصدر: <strong className="text-slate-700 dark:text-slate-200">{item.book_title || item.quote_source}</strong>
                      </span>
                    )}
                    {item.page_number && (
                      <span className="tabular-nums">
                        الصفحة: <strong className="text-slate-700 dark:text-slate-200">{item.page_number}</strong>
                      </span>
                    )}
                    {(item.issue_title || item.issue_number) && (
                      <span>
                        الإصدار: <strong className="text-slate-700 dark:text-slate-200">{item.issue_title || `رقم ${item.issue_number}`}</strong>
                      </span>
                    )}
                    <span className="tabular-nums">
                      تاريخ الإرسال: {new Date(item.created_at).toLocaleString('ar-SA-u-nu-latn')}
                    </span>
                    {item.updated_at && item.updated_at !== item.created_at && (
                      <span className="tabular-nums">
                        آخر تحديث: {new Date(item.updated_at).toLocaleString('ar-SA-u-nu-latn')}
                      </span>
                    )}
                  </div>

                  {/* Archive Details Box when archived */}
                  {item.status === 'hidden' && (
                    <div className="bg-amber-50/90 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 rounded-xl p-3 text-xs space-y-1.5">
                      <div className="font-extrabold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                        <Archive className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400" />
                        <span>تفاصيل أرشفة الاقتباس</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-amber-800 dark:text-amber-300">
                        <span>
                          أُرشف بواسطة:{' '}
                          <strong>
                            {item.archived_by || 'إدارة المكتبة'}
                            {item.archived_by_role ? ` (${formatRoleArabic(item.archived_by_role)})` : ''}
                          </strong>
                        </span>
                        <span className="tabular-nums">
                          تاريخ الأرشفة:{' '}
                          <strong>
                            {item.archived_at
                              ? new Date(item.archived_at).toLocaleString('ar-SA-u-nu-latn')
                              : item.updated_at
                              ? new Date(item.updated_at).toLocaleString('ar-SA-u-nu-latn')
                              : 'غير مسجل'}
                          </strong>
                        </span>
                      </div>
                      <div className="text-amber-900/90 dark:text-amber-200/90">
                        سبب / ملاحظة الأرشفة:{' '}
                        <strong>{item.archive_reason || 'أرشفة إدارية بدون سبب مضاف'}</strong>
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2 flex-wrap shrink-0">
                  <button
                    type="button"
                    onClick={() => setSelectedQuoteModal(item)}
                    className="text-xs font-bold px-3 py-1.5 rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 hover:bg-blue-100 text-blue-700 dark:text-blue-300 transition inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    <Info className="w-3.5 h-3.5" />
                    <span>جميع التفاصيل</span>
                  </button>

                  <button
                    type="button"
                    disabled={updatingQuoteId === item.id}
                    onClick={() => handleToggleQuoteVisibility(item)}
                    className={`text-xs font-bold px-3 py-1.5 rounded-lg border transition cursor-pointer inline-flex items-center gap-1 whitespace-nowrap disabled:opacity-60 ${
                      item.status === 'approved'
                        ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 hover:bg-amber-100'
                        : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100'
                    }`}
                  >
                    {item.status === 'approved' ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    <span>{item.status === 'approved' ? 'أرشفة' : 'اعتماد وإظهار'}</span>
                  </button>

                  {confirmDeleteQuoteId === item.id ? (
                    <div className="inline-flex items-center gap-1.5 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 px-2.5 py-1 rounded-lg">
                      <button
                        type="button"
                        disabled={deletingQuoteId === item.id}
                        onClick={() => handleDeleteQuote(item.id)}
                        className="text-xs font-bold text-rose-700 dark:text-rose-300 hover:underline cursor-pointer"
                      >
                        {deletingQuoteId === item.id ? 'جاري الحذف...' : 'تأكيد الحذف'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteQuoteId(null)}
                        className="text-xs text-slate-500 hover:text-slate-700 cursor-pointer"
                      >
                        إلغاء
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteQuoteId(item.id)}
                      className="text-xs font-bold px-3 py-1.5 rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 hover:bg-rose-100 text-rose-700 dark:text-rose-300 transition inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>حذف</span>
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Archive Quote Modal (with optional archive reason) */}
      {archiveModalQuote && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4" dir="rtl">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-t-3xl sm:rounded-2xl max-w-lg w-full shadow-2xl overflow-hidden flex flex-col max-h-[92dvh] animate-in slide-in-from-bottom sm:slide-in-from-bottom-0 sm:zoom-in-95 duration-200">
            <div className="sm:hidden flex justify-center pt-2.5 pb-1 bg-amber-50 dark:bg-amber-950/40 shrink-0">
              <span className="w-10 h-1.5 rounded-full bg-amber-300 dark:bg-amber-700/70" />
            </div>
            <div className="px-4 py-3 sm:p-5 bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-800/70 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2 text-amber-900 dark:text-amber-200 font-extrabold text-sm sm:text-base">
                <Archive className="w-5 h-5 text-amber-600 dark:text-amber-400" />
                <span>أرشفة الاقتباس #{archiveModalQuote.id}</span>
              </div>
              <button
                type="button"
                onClick={() => setArchiveModalQuote(null)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 w-10 h-10 sm:w-8 sm:h-8 flex items-center justify-center rounded-full hover:bg-amber-100/70 dark:hover:bg-slate-800 cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 sm:p-5 space-y-4 text-xs sm:text-sm overflow-y-auto flex-1 overscroll-contain">
              <div className="bg-slate-50 dark:bg-slate-800/60 rounded-xl p-3 border border-slate-200 dark:border-slate-700 space-y-1">
                <div className="font-bold text-slate-900 dark:text-slate-100">
                  المرسل: {archiveModalQuote.submitted_by_name}
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                  «{archiveModalQuote.quote_text}»
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                  سبب أو ملاحظة الأرشفة (اختياري)
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    'اقتباس مكرر',
                    'تمت مراجعته وحفظه في الأرشيف',
                    'معلومات الكتاب أو الصفحة غير مكتملة',
                    'غير مطابق لمعايير النشر',
                  ].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setArchiveReasonInput(preset)}
                      className="text-[11px] font-semibold px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-amber-100 dark:hover:bg-amber-950/60 text-slate-700 dark:text-slate-200 transition cursor-pointer"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
                <textarea
                  rows={3}
                  maxLength={400}
                  value={archiveReasonInput}
                  onChange={(e) => setArchiveReasonInput(e.target.value)}
                  placeholder="اكتب سبب الأرشفة أو ملاحظة إدارية تظهر في تفاصيل الاقتباس وسجل الرقابة..."
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl p-3 text-xs sm:text-sm text-slate-900 dark:text-slate-100 outline-none focus:border-amber-500 resize-y"
                />
              </div>
            </div>

            <div className="p-4 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2 shrink-0 safe-bottom">
              <button
                type="button"
                onClick={() => setArchiveModalQuote(null)}
                className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 cursor-pointer min-h-[42px] sm:min-h-0"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={updatingQuoteId === archiveModalQuote.id}
                onClick={() => handleUpdateQuoteStatus(archiveModalQuote, 'hidden', archiveReasonInput)}
                className="px-4 py-2.5 rounded-xl text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 disabled:opacity-60 inline-flex items-center gap-1.5 cursor-pointer min-h-[42px] sm:min-h-0"
              >
                <Archive className="w-3.5 h-3.5" />
                <span>{updatingQuoteId === archiveModalQuote.id ? 'جاري الأرشفة...' : 'تأكيد الأرشفة'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Full Quote & Archiving Details Modal */}
      {selectedQuoteModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4" dir="rtl">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-t-3xl sm:rounded-3xl max-w-2xl w-full shadow-2xl overflow-hidden flex flex-col max-h-[92dvh] animate-in slide-in-from-bottom sm:slide-in-from-bottom-0 sm:zoom-in-95 duration-200">
            <div className="sm:hidden flex justify-center pt-2.5 pb-1 bg-slate-900 shrink-0">
              <span className="w-10 h-1.5 rounded-full bg-slate-700" />
            </div>
            <div className="px-4 py-3.5 sm:p-5 bg-slate-900 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5 flex-wrap min-w-0">
                <Quote className="w-5 h-5 text-emerald-400 shrink-0" />
                <h3 className="text-sm sm:text-base font-extrabold">جميع تفاصيل الاقتباس #{selectedQuoteModal.id}</h3>
                <span
                  className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                    selectedQuoteModal.status === 'approved'
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
                      : 'bg-amber-500/20 text-amber-300 border border-amber-400/30'
                  }`}
                >
                  {selectedQuoteModal.status === 'approved' ? 'ظاهر / معتمد' : 'مؤرشف'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedQuoteModal(null)}
                className="text-slate-400 hover:text-white w-10 h-10 sm:w-8 sm:h-8 flex items-center justify-center rounded-full hover:bg-white/10 transition cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 sm:p-6 overflow-y-auto space-y-4 text-xs sm:text-sm">
              {/* Full Quote Text */}
              <div className="space-y-1.5">
                <span className="text-[11px] font-bold text-slate-400 block">نص الاقتباس الكامل:</span>
                <blockquote className="text-sm sm:text-base text-slate-900 dark:text-slate-100 leading-relaxed whitespace-pre-wrap bg-slate-50 dark:bg-slate-800/70 border-r-4 border-emerald-500 rounded-2xl p-4">
                  «{selectedQuoteModal.quote_text}»
                </blockquote>
              </div>

              {/* Attached Image */}
              {selectedQuoteModal.image_url && isSafeQuoteImageUrl(selectedQuoteModal.image_url) && (
                <div className="space-y-2">
                  <span className="text-[11px] font-bold text-slate-400 block">الصورة المرفقة مع الاقتباس:</span>
                  <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-2xl p-3 space-y-2">
                    <img
                      src={selectedQuoteModal.image_url}
                      alt={`صورة مرفقة لاقتباس #${selectedQuoteModal.id}`}
                      onClick={() => setLightboxImageUrl(selectedQuoteModal.image_url!)}
                      className="max-h-80 w-auto mx-auto rounded-xl border border-slate-200 dark:border-slate-700 object-contain cursor-zoom-in bg-white dark:bg-slate-900"
                    />
                    <div className="flex justify-center">
                      <button
                        type="button"
                        onClick={() => setLightboxImageUrl(selectedQuoteModal.image_url!)}
                        className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Maximize2 className="w-3.5 h-3.5" />
                        <span>تكبير الصورة</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Submitter & Source Metadata Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="bg-slate-50 dark:bg-slate-800/70 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-1.5">
                  <div className="text-[11px] font-bold text-slate-400 flex items-center gap-1">
                    <UserIcon className="w-3.5 h-3.5" />
                    <span>بيانات المرسل</span>
                  </div>
                  <div className="font-extrabold text-slate-900 dark:text-slate-100">{selectedQuoteModal.submitted_by_name}</div>
                  <div className="text-xs text-slate-600 dark:text-slate-300">
                    الصفة: <strong>{formatRoleArabic(selectedQuoteModal.submitted_by_role)}</strong>
                    {selectedQuoteModal.submitter_is_reading_group && (
                      <span className="mr-2 inline-flex items-center gap-1 bg-teal-100 dark:bg-teal-950/70 text-teal-800 dark:text-teal-300 px-2 py-0.5 rounded-full text-[10px] font-bold">
                        {readingGroupName}
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                    الفصل والشعبة:{' '}
                    <strong>
                      {selectedQuoteModal.submitted_by_grade ||
                        `${selectedQuoteModal.class_grade ? `الفصل ${selectedQuoteModal.class_grade}` : '—'}${selectedQuoteModal.class_section ? ` - شعبة ${selectedQuoteModal.class_section}` : ''}`}
                    </strong>
                  </div>
                  {selectedQuoteModal.submitted_by_user_id && (
                    <div className="text-[11px] text-slate-400 font-mono">
                      رقم الحساب: #{selectedQuoteModal.submitted_by_user_id}
                    </div>
                  )}
                </div>

                <div className="bg-slate-50 dark:bg-slate-800/70 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-1.5">
                  <div className="text-[11px] font-bold text-slate-400 flex items-center gap-1">
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>تفاصيل الكتاب والمصدر</span>
                  </div>
                  <div className="font-extrabold text-slate-900 dark:text-slate-100">
                    {selectedQuoteModal.book_title || selectedQuoteModal.quote_source || 'غير محدد'}
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                    رقم الصفحة: <strong>{selectedQuoteModal.page_number || '—'}</strong>
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-300">
                    تصنيف الاقتباس: <strong>{selectedQuoteModal.quote_category || 'غير مصنف'}</strong>
                  </div>
                  {(selectedQuoteModal.issue_title || selectedQuoteModal.issue_number) && (
                    <div className="text-xs text-slate-600 dark:text-slate-300">
                      إصدار المجلة: <strong>{selectedQuoteModal.issue_title || `العدد ${selectedQuoteModal.issue_number}`}</strong>
                    </div>
                  )}
                </div>

                <div className="sm:col-span-2 bg-slate-50 dark:bg-slate-800/70 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300 tabular-nums">
                    <Calendar className="w-3.5 h-3.5 text-blue-500" />
                    <span>تاريخ ووقت الإرسال:</span>
                    <strong>{new Date(selectedQuoteModal.created_at).toLocaleString('ar-SA-u-nu-latn')}</strong>
                  </div>
                  {selectedQuoteModal.updated_at && (
                    <div className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300 tabular-nums">
                      <span>آخر تحديث:</span>
                      <strong>{new Date(selectedQuoteModal.updated_at).toLocaleString('ar-SA-u-nu-latn')}</strong>
                    </div>
                  )}
                </div>
              </div>

              {/* Archiving Details Section */}
              {selectedQuoteModal.status === 'hidden' && (
                <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 rounded-2xl p-4 space-y-2">
                  <div className="font-extrabold text-amber-900 dark:text-amber-200 flex items-center gap-2 text-sm">
                    <Archive className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <span>تفاصيل أرشفة الاقتباس</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-amber-900 dark:text-amber-200">
                    <div>
                      <span className="opacity-80">أُرشف بواسطة: </span>
                      <strong>
                        {selectedQuoteModal.archived_by || 'إدارة المكتبة'}
                        {selectedQuoteModal.archived_by_role ? ` (${formatRoleArabic(selectedQuoteModal.archived_by_role)})` : ''}
                      </strong>
                    </div>
                    <div className="tabular-nums">
                      <span className="opacity-80">تاريخ ووقت الأرشفة: </span>
                      <strong>
                        {selectedQuoteModal.archived_at
                          ? new Date(selectedQuoteModal.archived_at).toLocaleString('ar-SA-u-nu-latn')
                          : selectedQuoteModal.updated_at
                          ? new Date(selectedQuoteModal.updated_at).toLocaleString('ar-SA-u-nu-latn')
                          : 'غير مسجل'}
                      </strong>
                    </div>
                    <div className="sm:col-span-2 bg-white/70 dark:bg-slate-900/60 border border-amber-200/80 dark:border-amber-800/60 rounded-xl p-2.5">
                      <span className="opacity-80 block mb-0.5">سبب / ملاحظة الأرشفة:</span>
                      <strong>{selectedQuoteModal.archive_reason || 'أرشفة إدارية بدون سبب مضاف'}</strong>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="p-4 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0 safe-bottom">
              <button
                type="button"
                disabled={updatingQuoteId === selectedQuoteModal.id}
                onClick={() => {
                  if (selectedQuoteModal.status === 'approved') {
                    setArchiveModalQuote(selectedQuoteModal);
                    setArchiveReasonInput('');
                  } else {
                    handleUpdateQuoteStatus(selectedQuoteModal, 'approved');
                  }
                }}
                className={`text-xs font-bold px-4 py-2.5 rounded-xl border transition cursor-pointer inline-flex items-center gap-1.5 min-h-[42px] sm:min-h-0 ${
                  selectedQuoteModal.status === 'approved'
                    ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 hover:bg-amber-100'
                    : 'bg-emerald-600 hover:bg-emerald-700 border-emerald-600 text-white'
                }`}
              >
                {selectedQuoteModal.status === 'approved' ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                <span>{selectedQuoteModal.status === 'approved' ? 'أرشفة الاقتباس' : 'إعادة اعتماد وإظهار'}</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedQuoteModal(null)}
                className="bg-slate-800 hover:bg-slate-700 text-white px-5 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer min-h-[42px] sm:min-h-0"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Fullscreen Image Lightbox */}
      {lightboxImageUrl && (
        <div
          className="fixed inset-0 z-[60] bg-slate-950/85 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setLightboxImageUrl(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxImageUrl(null)}
            className="absolute top-4 left-4 bg-white/10 hover:bg-white/20 text-white w-11 h-11 flex items-center justify-center rounded-full transition cursor-pointer"
          >
            <X className="w-6 h-6" />
          </button>
          <img
            src={lightboxImageUrl}
            alt="معاينة الصورة المرفقة"
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[88dvh] rounded-2xl shadow-2xl object-contain bg-white dark:bg-slate-900"
          />
        </div>
      )}
    </div>
  );
};
