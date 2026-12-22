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
  XCircle,
  Clock,
  RotateCcw,
} from 'lucide-react';
import { MagazineQuote, MagazineQuotesWorkflowConfig, User } from '../types';
import { getStoredAuthHeaders } from '../utils/authInterceptor';
import { isSafeQuoteImageUrl } from '../utils/quoteImage';

type QuoteStatusFilter = 'all' | 'pending_review' | 'approved' | 'rejected' | 'hidden';

interface QuotePermissions {
  canReview: boolean;
  canViewPending: boolean;
  canDelete: boolean;
  canArchive: boolean;
  canRereviewEscalated: boolean;
}

const DEFAULT_ARCHIVE_REASONS = [
  'اقتباس مكرر',
  'تمت مراجعته وحفظه في الأرشيف',
  'معلومات الكتاب أو الصفحة غير مكتملة',
  'غير مطابق لمعايير النشر',
];

function getQuoteStatusBadge(status: MagazineQuote['status']): { label: string; className: string } {
  switch (status) {
    case 'pending_review':
      return {
        label: 'قيد المراجعة',
        className: 'bg-sky-50 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300 border border-sky-200 dark:border-sky-800/70',
      };
    case 'rejected':
      return {
        label: 'مرفوض',
        className: 'bg-rose-50 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300 border border-rose-200 dark:border-rose-800/70',
      };
    case 'hidden':
      return {
        label: 'مؤرشف',
        className: 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60',
      };
    case 'approved':
    default:
      return {
        label: 'معتمد ومنشور',
        className: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-800/60',
      };
  }
}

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
  isLimitedQuotesPanel?: boolean;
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
  isLimitedQuotesPanel = false,
  onOpenSubmitQuote,
  onOpenVisibilitySettings,
  onOpenPatrons,
  onRefreshSettings,
}) => {
  const [quotes, setQuotes] = useState<MagazineQuote[]>([]);
  const [quotesLoading, setQuotesLoading] = useState(true);
  const [quoteSearch, setQuoteSearch] = useState('');
  const [quoteStatusFilter, setQuoteStatusFilter] = useState<QuoteStatusFilter>('all');
  const [readingGroupOnly, setReadingGroupOnly] = useState(false);

  const [workflow, setWorkflow] = useState<MagazineQuotesWorkflowConfig | null>(null);
  const [permissions, setPermissions] = useState<QuotePermissions>({
    canReview: currentUser?.role === 'admin',
    canViewPending: currentUser?.role === 'admin',
    canDelete: currentUser?.role === 'admin',
    canArchive: true,
    canRereviewEscalated: currentUser?.role === 'admin',
  });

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
  const [archivePresetInput, setArchivePresetInput] = useState('');
  const [archiveNoteInput, setArchiveNoteInput] = useState('');
  const [rejectModalQuote, setRejectModalQuote] = useState<MagazineQuote | null>(null);
  const [rejectReasonInput, setRejectReasonInput] = useState('');
  const [rejectAllowResubmit, setRejectAllowResubmit] = useState(true);
  const [returnModalQuote, setReturnModalQuote] = useState<MagazineQuote | null>(null);
  const [returnReasonInput, setReturnReasonInput] = useState('');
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
      if (data?.workflow && typeof data.workflow === 'object') {
        setWorkflow(data.workflow as MagazineQuotesWorkflowConfig);
      }
      if (data?.permissions && typeof data.permissions === 'object') {
        setPermissions({
          canReview: Boolean(data.permissions.canReview),
          canViewPending: Boolean(data.permissions.canViewPending),
          canDelete: Boolean(data.permissions.canDelete),
          canArchive: data.permissions.canArchive !== false,
          canRereviewEscalated: Boolean(data.permissions.canRereviewEscalated),
        });
      }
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

  const archiveReasonsList =
    workflow?.archiveReasons && workflow.archiveReasons.length > 0
      ? workflow.archiveReasons
      : DEFAULT_ARCHIVE_REASONS;
  const archiveAllowNote = workflow ? workflow.archiveAllowNote !== false : true;
  const canSeePendingOrRejected = permissions.canViewPending || permissions.canReview;
  const canSeePendingTab = canSeePendingOrRejected || permissions.canRereviewEscalated;

  const openArchiveModal = (quote: MagazineQuote) => {
    setArchiveModalQuote(quote);
    setArchivePresetInput(archiveReasonsList[0] || '');
    setArchiveNoteInput('');
  };

  const openRejectModal = (quote: MagazineQuote) => {
    setRejectModalQuote(quote);
    setRejectReasonInput(quote.rejection_reason || '');
    setRejectAllowResubmit(quote.allow_resubmit !== false);
  };

  const openReturnModal = (quote: MagazineQuote) => {
    setReturnModalQuote(quote);
    setReturnReasonInput('');
  };

  const handleUpdateQuoteStatus = async (
    quote: MagazineQuote,
    nextStatus: 'approved' | 'rejected' | 'hidden' | 'pending_review',
    opts?: {
      archiveReasonPreset?: string;
      archiveNote?: string;
      rejectionReason?: string;
      allowResubmit?: boolean;
      returnReason?: string;
    }
  ) => {
    setUpdatingQuoteId(quote.id);
    setNotice(null);
    try {
      const payload: Record<string, any> = { status: nextStatus };
      if (nextStatus === 'hidden') {
        const preset = (opts?.archiveReasonPreset || '').trim();
        const note = (opts?.archiveNote || '').trim();
        payload.archive_reason_preset = preset;
        payload.archive_note = note;
        payload.archive_reason =
          preset === 'سبب آخر'
            ? note || 'سبب آخر'
            : note && preset
            ? `${preset} — ${note}`
            : preset || note;
      } else if (nextStatus === 'rejected') {
        payload.rejection_reason = (opts?.rejectionReason || '').trim();
        payload.allow_resubmit = Boolean(opts?.allowResubmit);
      } else if (nextStatus === 'pending_review') {
        payload.return_reason = (opts?.returnReason || '').trim();
      }

      const res = await fetch(`/api/magazines/quotes/${quote.id}`, {
        method: 'PUT',
        headers: {
          ...getStoredAuthHeaders(),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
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
      setArchivePresetInput('');
      setArchiveNoteInput('');
      setRejectModalQuote(null);
      setRejectReasonInput('');
      setReturnModalQuote(null);
      setReturnReasonInput('');
      setNotice({ type: 'success', text: data?.message || 'تم تحديث حالة الاقتباس.' });
    } catch (err: any) {
      setNotice({ type: 'error', text: err?.message || 'فشل تحديث حالة الاقتباس' });
    } finally {
      setUpdatingQuoteId(null);
    }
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

  const statusCounts = {
    all: quotes.length,
    pending_review: quotes.filter((q) => q.status === 'pending_review').length,
    approved: quotes.filter((q) => q.status === 'approved').length,
    rejected: quotes.filter((q) => q.status === 'rejected').length,
    hidden: quotes.filter((q) => q.status === 'hidden').length,
  };

  const isDesignatedReviewer = Boolean(
    currentUser && workflow?.reviewerUserId && currentUser.id === workflow.reviewerUserId
  );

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
            {isDesignatedReviewer && workflow?.reviewerTitle ? (
              <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 inline-flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>{workflow.reviewerTitle}</span>
              </span>
            ) : (
              <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 inline-flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>محمي بصلاحيات الظهور</span>
              </span>
            )}
          </div>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            مراجعة واعتماد الاقتباسات المرسلة عبر <span className="font-mono text-slate-700 dark:text-slate-200">/magazines/submit</span>، وأرشفة الاقتباسات المعتمدة وفق الإعدادات.
            {workflow?.reviewerName && (
              <span className="mr-2 text-slate-600 dark:text-slate-300">
                · المراجع المعين: <strong>{workflow.reviewerName}</strong> ({workflow.reviewerTitle})
              </span>
            )}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          {!isLimitedQuotesPanel && onOpenPatrons && (
            <button
              type="button"
              onClick={onOpenPatrons}
              className="bg-teal-50 dark:bg-teal-950/40 hover:bg-teal-100 dark:hover:bg-teal-950/70 text-teal-800 dark:text-teal-300 border border-teal-200 dark:border-teal-800 text-xs font-bold px-3.5 py-2 rounded-xl transition inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <BookOpen className="w-4 h-4" />
              <span>تعيين {readingGroupName}</span>
            </button>
          )}

          {!isLimitedQuotesPanel && currentUser?.role === 'admin' && onOpenVisibilitySettings && (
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
      {!isLimitedQuotesPanel && (currentUser?.role === 'admin' || localManagerToggleVisible) && (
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

            <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl text-xs font-bold flex-wrap">
              {(
                [
                  { id: 'all' as QuoteStatusFilter, label: 'الكل', count: statusCounts.all, show: true },
                  {
                    id: 'pending_review' as QuoteStatusFilter,
                    label: 'قيد المراجعة',
                    count: statusCounts.pending_review,
                    show: canSeePendingTab,
                  },
                  { id: 'approved' as QuoteStatusFilter, label: 'المعتمدة', count: statusCounts.approved, show: true },
                  {
                    id: 'rejected' as QuoteStatusFilter,
                    label: 'المرفوضة',
                    count: statusCounts.rejected,
                    show: canSeePendingOrRejected,
                  },
                  { id: 'hidden' as QuoteStatusFilter, label: 'المؤرشفة', count: statusCounts.hidden, show: true },
                ]
              )
                .filter((t) => t.show)
                .map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setQuoteStatusFilter(tab.id)}
                    className={`px-3 py-1.5 rounded-lg transition cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap ${
                      quoteStatusFilter === tab.id
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span className="tabular-nums text-[10px] opacity-70">{tab.count}</span>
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
                    {(() => {
                      const badge = getQuoteStatusBadge(item.status);
                      return (
                        <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${badge.className}`}>
                          {badge.label}
                        </span>
                      );
                    })()}
                    {Number(item.revision_count || 0) > 0 && (
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 tabular-nums inline-flex items-center gap-1">
                        <RotateCcw className="w-3 h-3" />
                        <span>مُعدّل {item.revision_count}×</span>
                      </span>
                    )}
                    {item.deleted_by_student && (
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border border-slate-300 dark:border-slate-700">
                        محذوف من قِبل الطالب — محفوظ في السجل
                      </span>
                    )}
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

                  {/* Reviewer Decision Meta */}
                  {(item.reviewed_by || item.reviewed_by_title) && item.status !== 'pending_review' && (
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
                      <span>
                        القرار بواسطة:{' '}
                        <strong className="text-slate-700 dark:text-slate-200">
                          {item.reviewed_by_title || 'مراجع الاقتباسات'}
                        </strong>
                        {item.reviewed_by ? ` (${item.reviewed_by})` : ''}
                      </span>
                      {item.reviewed_at && (
                        <span className="tabular-nums">
                          · {new Date(item.reviewed_at).toLocaleString('ar-SA-u-nu-latn')}
                        </span>
                      )}
                      {item.last_resubmitted_at && (
                        <span className="tabular-nums text-indigo-600 dark:text-indigo-400">
                          · آخر إعادة إرسال: {new Date(item.last_resubmitted_at).toLocaleString('ar-SA-u-nu-latn')}
                        </span>
                      )}
                    </div>
                  )}

                  {/* Escalated Return-for-Review Notice */}
                  {item.needs_higher_review && item.status === 'pending_review' && (
                    <div className="bg-amber-50/95 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700/80 rounded-xl p-3 text-xs space-y-1">
                      <div className="font-extrabold text-amber-900 dark:text-amber-200 flex items-center gap-1.5 flex-wrap">
                        <RotateCcw className="w-3.5 h-3.5 text-amber-700 dark:text-amber-400 shrink-0" />
                        <span>مُرجَع للمراجعة العليا — يتطلب المشرف العام أو مسؤولاً مصرحاً</span>
                      </div>
                      <div className="text-amber-900/90 dark:text-amber-200/90 flex flex-wrap gap-x-3 gap-y-0.5">
                        {item.returned_for_review_by && (
                          <span>
                            أُرجع بواسطة:{' '}
                            <strong>
                              {item.returned_for_review_by}
                              {item.returned_for_review_by_role ? ` (${formatRoleArabic(item.returned_for_review_by_role)})` : ''}
                            </strong>
                          </span>
                        )}
                        {item.returned_for_review_at && (
                          <span className="tabular-nums">
                            بتاريخ: <strong>{new Date(item.returned_for_review_at).toLocaleString('ar-SA-u-nu-latn')}</strong>
                          </span>
                        )}
                      </div>
                      {item.returned_for_review_reason && (
                        <div className="text-amber-950 dark:text-amber-100">
                          سبب الإرجاع: <strong>{item.returned_for_review_reason}</strong>
                        </div>
                      )}
                      {item.can_review_item === false && (
                        <div className="text-[11px] font-bold text-amber-800 dark:text-amber-300 pt-0.5">
                          للعلم فقط: بانتظار قرار رتبة أعلى مصرح لها بمراجعة الاقتباسات المُرجَعة.
                        </div>
                      )}
                    </div>
                  )}

                  {/* Pending Resubmission Notice */}
                  {item.status === 'pending_review' && Number(item.revision_count || 0) > 0 && (
                    <div className="bg-indigo-50/80 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800/70 rounded-xl px-3 py-2 text-xs text-indigo-900 dark:text-indigo-200 flex items-center gap-2">
                      <Clock className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        تم تعديل هذا الاقتباس وإعادة إرساله من الطالب (عدد التعديلات:{' '}
                        <strong className="tabular-nums">{item.revision_count}</strong>)
                        {item.last_resubmitted_at
                          ? ` بتاريخ ${new Date(item.last_resubmitted_at).toLocaleString('ar-SA-u-nu-latn')}`
                          : ''}
                      </span>
                    </div>
                  )}

                  {/* Rejected Details Box */}
                  {item.status === 'rejected' && (
                    <div className="bg-rose-50/85 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/70 rounded-xl p-3 text-xs space-y-1.5">
                      <div className="font-extrabold text-rose-900 dark:text-rose-200 flex items-center justify-between gap-2 flex-wrap">
                        <span className="inline-flex items-center gap-1.5">
                          <XCircle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                          <span>تفاصيل رفض الاقتباس</span>
                        </span>
                        <span className="text-[11px] font-bold">
                          {item.allow_resubmit ? 'متاح للتعديل وإعادة الإرسال' : 'غير متاح للتعديل'}
                        </span>
                      </div>
                      <div className="text-rose-900/90 dark:text-rose-200/90">
                        سبب الرفض:{' '}
                        <strong>{item.rejection_reason || 'لم يُذكر سبب للرفض'}</strong>
                      </div>
                      {item.deleted_by_student && (
                        <div className="text-slate-600 dark:text-slate-300 text-[11px]">
                          أزال الطالب هذا الاقتباس من حسابه
                          {item.deleted_by_student_at
                            ? ` بتاريخ ${new Date(item.deleted_by_student_at).toLocaleString('ar-SA-u-nu-latn')}`
                            : ''}
                          {' '}— ويبقى محفوظاً في سجل المرفوضات لدى الإدارة.
                        </div>
                      )}
                    </div>
                  )}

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
                        <strong>
                          {item.archive_reason_preset
                            ? `${item.archive_reason_preset}${item.archive_note ? ` — ${item.archive_note}` : ''}`
                            : item.archive_reason || 'أرشفة إدارية بدون سبب مضاف'}
                        </strong>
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

                  {item.status !== 'approved' && (item.can_review_item ?? permissions.canReview) && (
                    <button
                      type="button"
                      disabled={updatingQuoteId === item.id}
                      onClick={() => handleUpdateQuoteStatus(item, 'approved')}
                      className="text-xs font-bold px-3 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-600 hover:bg-emerald-700 text-white transition inline-flex items-center gap-1 cursor-pointer whitespace-nowrap disabled:opacity-60"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{item.status === 'pending_review' ? 'اعتماد ونشر' : 'إعادة اعتماد'}</span>
                    </button>
                  )}

                  {(item.status === 'pending_review' || item.status === 'approved') && (item.can_review_item ?? permissions.canReview) && (
                    <button
                      type="button"
                      disabled={updatingQuoteId === item.id}
                      onClick={() => openRejectModal(item)}
                      className="text-xs font-bold px-3 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 text-rose-700 dark:text-rose-300 transition inline-flex items-center gap-1 cursor-pointer whitespace-nowrap disabled:opacity-60"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>رفض</span>
                    </button>
                  )}

                  {item.status === 'approved' && item.can_return_to_review === true && (
                    <button
                      type="button"
                      disabled={updatingQuoteId === item.id}
                      onClick={() => openReturnModal(item)}
                      className="text-xs font-bold px-3 py-1.5 rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/50 hover:bg-amber-100 text-amber-900 dark:text-amber-200 transition inline-flex items-center gap-1 cursor-pointer whitespace-nowrap disabled:opacity-60"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>إرجاع للمراجعة</span>
                    </button>
                  )}

                  {((permissions.canArchive && item.status === 'approved') ||
                    ((item.can_review_item ?? permissions.canReview) &&
                      (item.status === 'pending_review' || item.status === 'rejected'))) && (
                    <button
                      type="button"
                      disabled={updatingQuoteId === item.id}
                      onClick={() => openArchiveModal(item)}
                      className="text-xs font-bold px-3 py-1.5 rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 hover:bg-amber-100 text-amber-800 dark:text-amber-300 transition inline-flex items-center gap-1 cursor-pointer whitespace-nowrap disabled:opacity-60"
                    >
                      <Archive className="w-3.5 h-3.5" />
                      <span>أرشفة</span>
                    </button>
                  )}

                  {permissions.canDelete && (
                    confirmDeleteQuoteId === item.id ? (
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
                    )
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

              <div className="space-y-2.5">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                  اختر سبب الأرشفة
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    ...archiveReasonsList,
                    ...(archiveAllowNote ? ['سبب آخر'] : []),
                  ].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setArchivePresetInput(preset)}
                      className={`text-[11px] font-bold px-3 py-1.5 rounded-lg border transition cursor-pointer ${
                        archivePresetInput === preset
                          ? 'bg-amber-600 text-white border-amber-600'
                          : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:bg-amber-50 dark:hover:bg-amber-950/60 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>

                {archiveAllowNote && (
                  <div className="space-y-1.5 pt-1">
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                      {archivePresetInput === 'سبب آخر'
                        ? 'اكتب سبب الأرشفة'
                        : 'ملاحظة إضافية (اختياري)'}
                    </label>
                    <textarea
                      rows={3}
                      maxLength={400}
                      value={archiveNoteInput}
                      onChange={(e) => setArchiveNoteInput(e.target.value)}
                      placeholder={
                        archivePresetInput === 'سبب آخر'
                          ? 'اكتب سبب الأرشفة بوضوح...'
                          : 'ملاحظة اختيارية تظهر في تفاصيل الأرشفة وسجل الرقابة...'
                      }
                      className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl p-3 text-xs sm:text-sm text-slate-900 dark:text-slate-100 outline-none focus:border-amber-500 resize-y"
                    />
                  </div>
                )}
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
                disabled={
                  updatingQuoteId === archiveModalQuote.id ||
                  (archivePresetInput === 'سبب آخر' && !archiveNoteInput.trim())
                }
                onClick={() =>
                  handleUpdateQuoteStatus(archiveModalQuote, 'hidden', {
                    archiveReasonPreset: archivePresetInput,
                    archiveNote: archiveNoteInput,
                  })
                }
                className="px-4 py-2.5 rounded-xl text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 disabled:opacity-60 inline-flex items-center gap-1.5 cursor-pointer min-h-[42px] sm:min-h-0"
              >
                <Archive className="w-3.5 h-3.5" />
                <span>{updatingQuoteId === archiveModalQuote.id ? 'جاري الأرشفة...' : 'تأكيد الأرشفة'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reject Quote Modal (with optional reason & allow_resubmit toggle) */}
      {rejectModalQuote && (
        <div className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4" dir="rtl">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-t-3xl sm:rounded-2xl max-w-lg w-full shadow-2xl overflow-hidden flex flex-col max-h-[92dvh] animate-in slide-in-from-bottom sm:slide-in-from-bottom-0 sm:zoom-in-95 duration-200">
            <div className="sm:hidden flex justify-center pt-2.5 pb-1 bg-rose-50 dark:bg-rose-950/40 shrink-0">
              <span className="w-10 h-1.5 rounded-full bg-rose-300 dark:bg-rose-700/70" />
            </div>
            <div className="px-4 py-3 sm:p-5 bg-rose-50 dark:bg-rose-950/40 border-b border-rose-200 dark:border-rose-800/70 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2 text-rose-900 dark:text-rose-200 font-extrabold text-sm sm:text-base">
                <XCircle className="w-5 h-5 text-rose-600 dark:text-rose-400" />
                <span>رفض الاقتباس #{rejectModalQuote.id}</span>
              </div>
              <button
                type="button"
                onClick={() => setRejectModalQuote(null)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 w-10 h-10 sm:w-8 sm:h-8 flex items-center justify-center rounded-full hover:bg-rose-100/70 dark:hover:bg-slate-800 cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 sm:p-5 space-y-4 text-xs sm:text-sm overflow-y-auto flex-1 overscroll-contain">
              <div className="bg-slate-50 dark:bg-slate-800/60 rounded-xl p-3 border border-slate-200 dark:border-slate-700 space-y-1">
                <div className="font-bold text-slate-900 dark:text-slate-100">
                  المرسل: {rejectModalQuote.submitted_by_name}
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                  «{rejectModalQuote.quote_text}»
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                  سبب الرفض (اختياري — يظهر للطالب)
                </label>
                <textarea
                  rows={3}
                  maxLength={400}
                  value={rejectReasonInput}
                  onChange={(e) => setRejectReasonInput(e.target.value)}
                  placeholder="مثال: يرجى مراجعة الضبط اللغوي أو التأكد من رقم الصفحة..."
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl p-3 text-xs sm:text-sm text-slate-900 dark:text-slate-100 outline-none focus:border-rose-500 resize-y"
                />
              </div>

              <div className="space-y-2">
                <span className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                  هل يُسمح للطالب بتعديل الاقتباس وإعادة إرساله؟
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setRejectAllowResubmit(true)}
                    className={`p-3 rounded-xl border text-right transition cursor-pointer ${
                      rejectAllowResubmit
                        ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-400 text-emerald-900 dark:text-emerald-200'
                        : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <strong className="text-xs font-bold block">متاح للتعديل</strong>
                    <span className="text-[11px] opacity-80 block mt-0.5">
                      يمكن للطالب تعديله وإعادة إرساله للمراجعة.
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setRejectAllowResubmit(false)}
                    className={`p-3 rounded-xl border text-right transition cursor-pointer ${
                      !rejectAllowResubmit
                        ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-400 text-rose-900 dark:text-rose-200'
                        : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <strong className="text-xs font-bold block">غير متاح للتعديل</strong>
                    <span className="text-[11px] opacity-80 block mt-0.5">
                      رفض نهائي (يمكن للطالب حذفه من حسابه فقط).
                    </span>
                  </button>
                </div>
              </div>
            </div>

            <div className="p-4 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2 shrink-0 safe-bottom">
              <button
                type="button"
                onClick={() => setRejectModalQuote(null)}
                className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 cursor-pointer min-h-[42px] sm:min-h-0"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={updatingQuoteId === rejectModalQuote.id}
                onClick={() =>
                  handleUpdateQuoteStatus(rejectModalQuote, 'rejected', {
                    rejectionReason: rejectReasonInput,
                    allowResubmit: rejectAllowResubmit,
                  })
                }
                className="px-4 py-2.5 rounded-xl text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-60 inline-flex items-center gap-1.5 cursor-pointer min-h-[42px] sm:min-h-0"
              >
                <XCircle className="w-3.5 h-3.5" />
                <span>{updatingQuoteId === rejectModalQuote.id ? 'جاري الرفض...' : 'تأكيد الرفض'}</span>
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
                {(() => {
                  const badge = getQuoteStatusBadge(selectedQuoteModal.status);
                  return (
                    <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${badge.className}`}>
                      {badge.label}
                    </span>
                  );
                })()}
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

              {/* Review Decision / Resubmission History Section */}
              {(selectedQuoteModal.reviewed_by || selectedQuoteModal.reviewed_by_title || Number(selectedQuoteModal.revision_count || 0) > 0) && (
                <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-2xl p-4 space-y-2 text-xs">
                  <div className="font-extrabold text-slate-900 dark:text-slate-100 flex items-center justify-between gap-2 flex-wrap">
                    <span className="inline-flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                      <span>بيانات المراجعة والتعديلات</span>
                    </span>
                    {Number(selectedQuoteModal.revision_count || 0) > 0 && (
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 tabular-nums">
                        مُعدّل {selectedQuoteModal.revision_count}×
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-slate-600 dark:text-slate-300">
                    {(selectedQuoteModal.reviewed_by || selectedQuoteModal.reviewed_by_title) && (
                      <div>
                        <span className="opacity-80">القرار بواسطة: </span>
                        <strong className="text-slate-900 dark:text-slate-100">
                          {selectedQuoteModal.reviewed_by_title || 'مراجع الاقتباسات'}
                        </strong>
                        {selectedQuoteModal.reviewed_by ? ` (${selectedQuoteModal.reviewed_by})` : ''}
                      </div>
                    )}
                    {selectedQuoteModal.reviewed_at && (
                      <div className="tabular-nums">
                        <span className="opacity-80">وقت القرار: </span>
                        <strong>{new Date(selectedQuoteModal.reviewed_at).toLocaleString('ar-SA-u-nu-latn')}</strong>
                      </div>
                    )}
                    {selectedQuoteModal.last_resubmitted_at && (
                      <div className="sm:col-span-2 tabular-nums text-indigo-700 dark:text-indigo-300">
                        <span className="opacity-80">آخر تعديل وإعادة إرسال: </span>
                        <strong>{new Date(selectedQuoteModal.last_resubmitted_at).toLocaleString('ar-SA-u-nu-latn')}</strong>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Escalated Return-for-Review Section */}
              {selectedQuoteModal.needs_higher_review && selectedQuoteModal.status === 'pending_review' && (
                <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700/80 rounded-2xl p-4 space-y-2 text-xs">
                  <div className="font-extrabold text-amber-900 dark:text-amber-200 flex items-center gap-2 text-sm">
                    <RotateCcw className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0" />
                    <span>مُرجَع للمراجعة العليا — يتطلب المشرف العام أو مسؤولاً مصرحاً</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-amber-900 dark:text-amber-200">
                    {selectedQuoteModal.returned_for_review_by && (
                      <div>
                        <span className="opacity-80">أُرجع بواسطة: </span>
                        <strong>
                          {selectedQuoteModal.returned_for_review_by}
                          {selectedQuoteModal.returned_for_review_by_role ? ` (${formatRoleArabic(selectedQuoteModal.returned_for_review_by_role)})` : ''}
                        </strong>
                      </div>
                    )}
                    {selectedQuoteModal.returned_for_review_at && (
                      <div className="tabular-nums">
                        <span className="opacity-80">التاريخ والوقت: </span>
                        <strong>{new Date(selectedQuoteModal.returned_for_review_at).toLocaleString('ar-SA-u-nu-latn')}</strong>
                      </div>
                    )}
                    {selectedQuoteModal.returned_for_review_reason && (
                      <div className="sm:col-span-2 bg-white/70 dark:bg-slate-900/60 border border-amber-200/80 dark:border-amber-800/60 rounded-xl p-2.5">
                        <span className="opacity-80 block mb-0.5">سبب الإرجاع:</span>
                        <strong>{selectedQuoteModal.returned_for_review_reason}</strong>
                      </div>
                    )}
                  </div>
                  {selectedQuoteModal.can_review_item === false && (
                    <div className="text-[11px] font-bold text-amber-800 dark:text-amber-300">
                      للعلم فقط: هذا الاقتباس بانتظار مراجعة المشرف العام أو مسؤول مكتبة مصرح له في الإعدادات.
                    </div>
                  )}
                </div>
              )}

              {/* Rejected Details Section */}
              {selectedQuoteModal.status === 'rejected' && (
                <div className="bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/70 rounded-2xl p-4 space-y-2 text-xs">
                  <div className="font-extrabold text-rose-900 dark:text-rose-200 flex items-center justify-between gap-2 flex-wrap">
                    <span className="inline-flex items-center gap-2 text-sm">
                      <XCircle className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                      <span>تفاصيل رفض الاقتباس</span>
                    </span>
                    <span className="text-[11px] font-bold">
                      {selectedQuoteModal.allow_resubmit ? 'متاح للتعديل وإعادة الإرسال' : 'غير متاح للتعديل'}
                    </span>
                  </div>
                  <div className="bg-white/70 dark:bg-slate-900/60 border border-rose-200/80 dark:border-rose-800/60 rounded-xl p-2.5 text-rose-900 dark:text-rose-200">
                    <span className="opacity-80 block mb-0.5">سبب الرفض:</span>
                    <strong>{selectedQuoteModal.rejection_reason || 'لم يُذكر سبب للرفض'}</strong>
                  </div>
                  {selectedQuoteModal.deleted_by_student && (
                    <div className="text-slate-600 dark:text-slate-300 text-[11px]">
                      محذوف من قِبل الطالب
                      {selectedQuoteModal.deleted_by_student_at
                        ? ` بتاريخ ${new Date(selectedQuoteModal.deleted_by_student_at).toLocaleString('ar-SA-u-nu-latn')}`
                        : ''}
                      {' '}— محفوظ في سجل المرفوضات.
                    </div>
                  )}
                </div>
              )}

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
                      <strong>
                        {selectedQuoteModal.archive_reason_preset
                          ? `${selectedQuoteModal.archive_reason_preset}${selectedQuoteModal.archive_note ? ` — ${selectedQuoteModal.archive_note}` : ''}`
                          : selectedQuoteModal.archive_reason || 'أرشفة إدارية بدون سبب مضاف'}
                      </strong>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="p-4 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 flex-wrap shrink-0 safe-bottom">
              <div className="flex items-center gap-2 flex-wrap">
                {selectedQuoteModal.status !== 'approved' && (selectedQuoteModal.can_review_item ?? permissions.canReview) && (
                  <button
                    type="button"
                    disabled={updatingQuoteId === selectedQuoteModal.id}
                    onClick={() => handleUpdateQuoteStatus(selectedQuoteModal, 'approved')}
                    className="text-xs font-bold px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white transition cursor-pointer inline-flex items-center gap-1.5 min-h-[42px] sm:min-h-0"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{selectedQuoteModal.status === 'pending_review' ? 'اعتماد ونشر' : 'إعادة اعتماد وإظهار'}</span>
                  </button>
                )}
                {(selectedQuoteModal.status === 'pending_review' || selectedQuoteModal.status === 'approved') &&
                  (selectedQuoteModal.can_review_item ?? permissions.canReview) && (
                    <button
                      type="button"
                      disabled={updatingQuoteId === selectedQuoteModal.id}
                      onClick={() => openRejectModal(selectedQuoteModal)}
                      className="text-xs font-bold px-4 py-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-100 transition cursor-pointer inline-flex items-center gap-1.5 min-h-[42px] sm:min-h-0"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>رفض</span>
                    </button>
                  )}
                {selectedQuoteModal.status === 'approved' && selectedQuoteModal.can_return_to_review === true && (
                  <button
                    type="button"
                    disabled={updatingQuoteId === selectedQuoteModal.id}
                    onClick={() => openReturnModal(selectedQuoteModal)}
                    className="text-xs font-bold px-4 py-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 hover:bg-amber-100 transition cursor-pointer inline-flex items-center gap-1.5 min-h-[42px] sm:min-h-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>إرجاع للمراجعة</span>
                  </button>
                )}
                {((permissions.canArchive && selectedQuoteModal.status === 'approved') ||
                  ((selectedQuoteModal.can_review_item ?? permissions.canReview) &&
                    (selectedQuoteModal.status === 'pending_review' || selectedQuoteModal.status === 'rejected'))) && (
                  <button
                    type="button"
                    disabled={updatingQuoteId === selectedQuoteModal.id}
                    onClick={() => openArchiveModal(selectedQuoteModal)}
                    className="text-xs font-bold px-4 py-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 hover:bg-amber-100 transition cursor-pointer inline-flex items-center gap-1.5 min-h-[42px] sm:min-h-0"
                  >
                    <Archive className="w-3.5 h-3.5" />
                    <span>أرشفة الاقتباس</span>
                  </button>
                )}
              </div>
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

      {/* Return Approved Quote to Higher Review Modal */}
      {returnModalQuote && (
        <div className="fixed inset-0 z-[55] bg-slate-950/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4" dir="rtl">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-t-3xl sm:rounded-2xl max-w-lg w-full shadow-2xl overflow-hidden flex flex-col max-h-[92dvh] animate-in slide-in-from-bottom sm:slide-in-from-bottom-0 sm:zoom-in-95 duration-200">
            <div className="sm:hidden flex justify-center pt-2.5 pb-1 bg-amber-50 dark:bg-amber-950/40 shrink-0">
              <span className="w-10 h-1.5 rounded-full bg-amber-300 dark:bg-amber-700/70" />
            </div>
            <div className="px-4 py-3 sm:p-5 bg-amber-50 dark:bg-amber-950/40 border-b border-amber-200 dark:border-amber-800/70 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2 font-extrabold text-amber-900 dark:text-amber-200 text-sm sm:text-base">
                <RotateCcw className="w-4 h-4 text-amber-700 dark:text-amber-400" />
                <span>إرجاع الاقتباس #{returnModalQuote.id} للمراجعة العليا</span>
              </div>
              <button
                type="button"
                onClick={() => setReturnModalQuote(null)}
                className="text-amber-800/70 hover:text-amber-900 dark:text-amber-300 p-1 cursor-pointer"
                aria-label="إغلاق"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 sm:p-5 space-y-4 overflow-y-auto">
              <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-xs space-y-1">
                <div className="font-bold text-slate-600 dark:text-slate-300">
                  المرسل: {returnModalQuote.submitted_by_name}
                </div>
                <p className="text-slate-900 dark:text-slate-100 leading-relaxed line-clamp-3">
                  «{returnModalQuote.quote_text}»
                </p>
              </div>

              <div className="bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/60 rounded-xl p-3 text-[11px] font-semibold text-amber-900 dark:text-amber-200 leading-relaxed">
                عند إرجاع هذا الاقتباس المعتمد، سيُحوَّل إلى حالة «قيد المراجعة» ولا يُسمح باعتماده أو رفضه إلا من المشرف العام أو مسؤول المكتبة (إن كان مسموحاً له في الإعدادات).
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                  سبب الإرجاع للمراجعة (اختياري)
                </label>
                <textarea
                  rows={3}
                  maxLength={500}
                  value={returnReasonInput}
                  onChange={(e) => setReturnReasonInput(e.target.value)}
                  placeholder="مثال: بحاجة لتدقيق لغوي إضافي أو التحقق من صحة المصدر..."
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-amber-500 resize-none"
                />
              </div>
            </div>

            <div className="p-4 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2 shrink-0 safe-bottom">
              <button
                type="button"
                onClick={() => setReturnModalQuote(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={updatingQuoteId === returnModalQuote.id}
                onClick={() =>
                  handleUpdateQuoteStatus(returnModalQuote, 'pending_review', {
                    returnReason: returnReasonInput,
                  })
                }
                className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{updatingQuoteId === returnModalQuote.id ? 'جاري الإرجاع...' : 'تأكيد الإرجاع للمراجعة'}</span>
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
