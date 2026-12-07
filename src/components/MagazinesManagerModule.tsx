import React, { useState, useEffect, useRef } from 'react';
import {
  Newspaper,
  Upload,
  FileText,
  Trash2,
  Edit3,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  Download,
  Copy,
  Check,
  Star,
  Calendar,
  Search,
  X,
  Save,
  Lock,
  Unlock,
  Quote,
  Eye,
  EyeOff,
} from 'lucide-react';
import { MagazineIssue, MagazineQuote, User } from '../types';
import { getStoredAuthHeaders } from '../utils/authInterceptor';

interface MagazinesManagerModuleProps {
  currentUser: User | null;
  magazinesEnabled: boolean;
  quotesEnabled: boolean;
  managerQuoteToggleVisible: boolean;
  onOpenPublicMagazines?: () => void;
  onOpenSubmitQuote?: () => void;
  onRefreshSettings?: () => void | Promise<void>;
}

function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function getLocalTodayIso(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatHijriFromGregorian(dateStr: string): string {
  if (!dateStr) return '';
  try {
    const dt = new Date(`${dateStr}T12:00:00`);
    if (Number.isNaN(dt.getTime())) return '';
    return new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura-nu-latn', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(dt);
  } catch {
    return '';
  }
}

export const MagazinesManagerModule: React.FC<MagazinesManagerModuleProps> = ({
  currentUser,
  magazinesEnabled,
  quotesEnabled,
  managerQuoteToggleVisible,
  onOpenPublicMagazines,
  onOpenSubmitQuote,
  onRefreshSettings,
}) => {
  const [issues, setIssues] = useState<MagazineIssue[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');

  // Upload form states
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedPdf, setSelectedPdf] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [issueNumber, setIssueNumber] = useState('');
  const [issueDate, setIssueDate] = useState(() => getLocalTodayIso());
  const [hijriDate, setHijriDate] = useState(() => formatHijriFromGregorian(getLocalTodayIso()));
  const [hijriManuallyEdited, setHijriManuallyEdited] = useState(false);
  const [topic, setTopic] = useState('');
  const [summary, setSummary] = useState('');
  const [isFeatured, setIsFeatured] = useState(true);
  const [uploading, setUploading] = useState(false);

  // Feedback
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedQuoteLink, setCopiedQuoteLink] = useState(false);

  // Quotes state & role-gated toggle
  const [quotes, setQuotes] = useState<MagazineQuote[]>([]);
  const [quotesLoading, setQuotesLoading] = useState(true);
  const [quoteSearch, setQuoteSearch] = useState('');
  const [quoteStatusFilter, setQuoteStatusFilter] = useState<'all' | 'approved' | 'hidden'>('all');
  const [localQuotesEnabled, setLocalQuotesEnabled] = useState(quotesEnabled);
  const [localManagerToggleVisible, setLocalManagerToggleVisible] = useState(managerQuoteToggleVisible);
  const [togglingQuotes, setTogglingQuotes] = useState(false);
  const [updatingQuoteId, setUpdatingQuoteId] = useState<number | null>(null);
  const [confirmDeleteQuoteId, setConfirmDeleteQuoteId] = useState<number | null>(null);
  const [deletingQuoteId, setDeletingQuoteId] = useState<number | null>(null);

  // Inline Edit Modal / Panel
  const [editingIssue, setEditingIssue] = useState<MagazineIssue | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editIssueNumber, setEditIssueNumber] = useState('');
  const [editIssueDate, setEditIssueDate] = useState('');
  const [editHijriDate, setEditHijriDate] = useState('');
  const [editHijriManuallyEdited, setEditHijriManuallyEdited] = useState(false);
  const [editTopic, setEditTopic] = useState('');
  const [editSummary, setEditSummary] = useState('');
  const [editIsFeatured, setEditIsFeatured] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);

  // Inline Delete Confirmation
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  useEffect(() => {
    setLocalQuotesEnabled(quotesEnabled);
  }, [quotesEnabled]);

  useEffect(() => {
    setLocalManagerToggleVisible(managerQuoteToggleVisible);
  }, [managerQuoteToggleVisible]);

  const loadIssues = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/magazines?scope=manage', {
        cache: 'no-store',
        headers: {
          ...getStoredAuthHeaders(),
        },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || 'تعذر جلب قائمة إصدارات المجلة');
      }
      setIssues(Array.isArray(data?.magazines) ? data.magazines : []);
      if (typeof data?.quotesEnabled === 'boolean') {
        setLocalQuotesEnabled(data.quotesEnabled);
      }
      if (typeof data?.managerQuoteToggleVisible === 'boolean') {
        setLocalManagerToggleVisible(data.managerQuoteToggleVisible);
      }
    } catch (err: any) {
      setNotice({ type: 'error', text: err?.message || 'حدث خطأ أثناء تحميل الإصدارات' });
    } finally {
      setLoading(false);
    }
  };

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
      if (res.ok) {
        setQuotes(Array.isArray(data?.quotes) ? data.quotes : []);
        if (typeof data?.quotesEnabled === 'boolean') {
          setLocalQuotesEnabled(data.quotesEnabled);
        }
        if (typeof data?.managerToggleVisible === 'boolean') {
          setLocalManagerToggleVisible(data.managerToggleVisible);
        }
      }
    } catch {
      // Ignore transient load error
    } finally {
      setQuotesLoading(false);
    }
  };

  useEffect(() => {
    loadIssues();
    loadQuotes();
  }, [currentUser?.id, currentUser?.role]);

  const handleCopyMagazineUrl = () => {
    const fullUrl = `${window.location.origin}/magazines`;
    navigator.clipboard?.writeText(fullUrl).catch(() => {});
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2500);
  };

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

  const handleToggleQuoteVisibility = async (quote: MagazineQuote) => {
    const nextStatus = quote.status === 'approved' ? 'hidden' : 'approved';
    setUpdatingQuoteId(quote.id);
    setNotice(null);
    try {
      const res = await fetch(`/api/magazines/quotes/${quote.id}`, {
        method: 'PUT',
        headers: {
          ...getStoredAuthHeaders(),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || 'تعذر تحديث حالة الاقتباس');
      }
      setQuotes((prev) => prev.map((q) => (q.id === quote.id ? { ...q, status: nextStatus } : q)));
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

  const handleFilePick = (file: File | null) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
      setNotice({ type: 'error', text: 'يرجى اختيار ملف بصيغة PDF فقط.' });
      return;
    }
    if (file.size > 250 * 1024 * 1024) {
      setNotice({ type: 'error', text: 'حجم الملف يتجاوز الحد الأقصى المسموح به (250 ميجابايت).' });
      return;
    }
    setSelectedPdf(file);
    if (!title.trim()) {
      const baseTitle = file.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').trim();
      setTitle(baseTitle || 'مجلة الفيصل الأسبوعية');
    }
    setNotice(null);
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);

    if (!selectedPdf) {
      setNotice({ type: 'error', text: 'يرجى إرفاق ملف PDF للإصدار الأسبوعي.' });
      return;
    }
    if (!title.trim() || !issueNumber.trim() || !issueDate) {
      setNotice({ type: 'error', text: 'يرجى تعبئة عنوان الإصدار ورقم الإصدار وتاريخ الإصدار.' });
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('pdf', selectedPdf);
      formData.append('title', title.trim());
      formData.append('issue_number', issueNumber.trim());
      formData.append('issue_date', issueDate);
      formData.append('hijri_date', hijriDate.trim());
      formData.append('topic', topic.trim());
      formData.append('summary', summary.trim());
      formData.append('is_featured', isFeatured ? 'true' : 'false');

      const res = await fetch('/api/magazines', {
        method: 'POST',
        headers: {
          ...getStoredAuthHeaders(),
        },
        body: formData,
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || 'فشل رفع ملف المجلة');
      }

      setNotice({ type: 'success', text: data?.message || 'تم رفع ونشر الإصدار بنجاح!' });
      setSelectedPdf(null);
      setTitle('');
      setIssueNumber('');
      setHijriManuallyEdited(false);
      setHijriDate(formatHijriFromGregorian(issueDate));
      setTopic('');
      setSummary('');
      setIsFeatured(true);
      if (fileInputRef.current) fileInputRef.current.value = '';
      await loadIssues();
    } catch (err: any) {
      setNotice({ type: 'error', text: err?.message || 'حدث خطأ أثناء رفع الإصدار' });
    } finally {
      setUploading(false);
    }
  };

  const openEditModal = (issue: MagazineIssue) => {
    const autoHijri = formatHijriFromGregorian(issue.issue_date);
    const initialHijri = issue.hijri_date || autoHijri;
    setEditingIssue(issue);
    setEditTitle(issue.title);
    setEditIssueNumber(issue.issue_number);
    setEditIssueDate(issue.issue_date);
    setEditHijriDate(initialHijri);
    setEditHijriManuallyEdited(Boolean(issue.hijri_date && autoHijri && issue.hijri_date !== autoHijri));
    setEditTopic(issue.topic || '');
    setEditSummary(issue.summary || '');
    setEditIsFeatured(Boolean(issue.is_featured));
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingIssue) return;
    setSavingEdit(true);
    setNotice(null);

    try {
      const res = await fetch(`/api/magazines/${editingIssue.id}`, {
        method: 'PUT',
        headers: {
          ...getStoredAuthHeaders(),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          title: editTitle.trim(),
          issue_number: editIssueNumber.trim(),
          issue_date: editIssueDate,
          hijri_date: editHijriDate.trim(),
          topic: editTopic.trim(),
          summary: editSummary.trim(),
          is_featured: editIsFeatured,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || 'تعذر حفظ التعديلات');
      }
      setEditingIssue(null);
      setNotice({ type: 'success', text: data?.message || 'تم تحديث بيانات الإصدار بنجاح.' });
      await loadIssues();
    } catch (err: any) {
      setNotice({ type: 'error', text: err?.message || 'تعذر تحديث بيانات الإصدار' });
    } finally {
      setSavingEdit(false);
    }
  };

  const handleToggleFeatured = async (issue: MagazineIssue) => {
    try {
      const res = await fetch(`/api/magazines/${issue.id}`, {
        method: 'PUT',
        headers: {
          ...getStoredAuthHeaders(),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ is_featured: !issue.is_featured }),
      });
      if (res.ok) {
        await loadIssues();
      }
    } catch {}
  };

  const handleDeleteIssue = async (id: number) => {
    setDeletingId(id);
    setNotice(null);
    try {
      const res = await fetch(`/api/magazines/${id}`, {
        method: 'DELETE',
        headers: {
          ...getStoredAuthHeaders(),
        },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || 'تعذر حذف الإصدار');
      }
      setConfirmDeleteId(null);
      setNotice({ type: 'success', text: data?.message || 'تم حذف الإصدار بنجاح.' });
      await loadIssues();
    } catch (err: any) {
      setNotice({ type: 'error', text: err?.message || 'فشل حذف الإصدار' });
    } finally {
      setDeletingId(null);
    }
  };

  const filteredIssues = issues.filter((item) => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return true;
    return (
      item.title.toLowerCase().includes(q) ||
      item.issue_number.toLowerCase().includes(q) ||
      (item.topic || '').toLowerCase().includes(q) ||
      (item.issue_date || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6" dir="rtl">
      {/* Header & Public Route Status */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2.5 flex-wrap">
            <Newspaper className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0" />
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-slate-100">
              إدارة مجلة الفيصل الأسبوعية
            </h2>
            <span
              className={`text-xs font-bold inline-flex items-center gap-1 ${
                magazinesEnabled
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-amber-700 dark:text-amber-400'
              }`}
            >
              {magazinesEnabled ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
              <span>{magazinesEnabled ? 'مفعّلة للجمهور' : 'معطلة حالياً'}</span>
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            ارفع ملف PDF الأسبوعي وأرفق رقم الإصدار وتاريخ الإصدار والموضوع الرئيسي ليظهر فوراً عبر الرابط الخاص <span className="font-mono text-slate-700 dark:text-slate-200">/magazines</span>.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <button
            type="button"
            onClick={handleCopyMagazineUrl}
            className="bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs font-bold px-3.5 py-2 rounded-xl transition inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            {copiedLink ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
            <span>{copiedLink ? 'تم نسخ الرابط' : 'نسخ رابط /magazines'}</span>
          </button>

          <button
            type="button"
            onClick={handleCopyQuoteSubmitUrl}
            className="bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-xs font-bold px-3.5 py-2 rounded-xl transition inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            {copiedQuoteLink ? <Check className="w-4 h-4 text-emerald-600" /> : <Quote className="w-4 h-4" />}
            <span>{copiedQuoteLink ? 'تم نسخ رابط الاقتباس' : 'نسخ رابط /magazines/submit'}</span>
          </button>

          {magazinesEnabled && localQuotesEnabled && onOpenSubmitQuote && (
            <button
              type="button"
              onClick={onOpenSubmitQuote}
              className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-3.5 py-2 rounded-xl transition inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <ExternalLink className="w-4 h-4" />
              <span>صفحة تسجيل الاقتباس</span>
            </button>
          )}

          {magazinesEnabled && onOpenPublicMagazines && (
            <button
              type="button"
              onClick={onOpenPublicMagazines}
              className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold px-4 py-2 rounded-xl transition inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <ExternalLink className="w-4 h-4" />
              <span>فتح صفحة المجلة</span>
            </button>
          )}
        </div>
      </div>

      {/* Role-Gated Toggle for Magazine Quote Submissions (Visible to Admin always, and Manager/Librarian only when allowed by Super Admin) */}
      {(currentUser?.role === 'admin' || localManagerToggleVisible) && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <Quote className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <strong className="text-sm font-bold text-slate-900 dark:text-slate-100">
                ميزة تسجيل اقتباس لمجلة الفيصل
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
              تفعيل أو إيقاف استقبال اقتباسات الطلاب عبر الرابط الخاص{' '}
              <span className="font-mono text-slate-700 dark:text-slate-200">/magazines/submit</span>؛ وتظهر الاقتباسات المرسلة للإدارة والمشرفين فقط.
              {currentUser?.role === 'admin' && !localManagerToggleVisible && (
                <span className="block text-amber-600 dark:text-amber-400 font-semibold mt-1">
                  ملاحظة: هذا الخيار مخفي عن المسؤول حالياً حسب إعدادات المشرف العام (يظهر لك بصفتك المشرف العام فقط).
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
            className="p-1 opacity-70 hover:opacity-100 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Upload Form */}
      <form
        onSubmit={handleUploadSubmit}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-5"
      >
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
            رفع إصدار جديد من مجلة الفيصل الأسبوعية
          </h3>
          <span className="text-xs text-slate-500 dark:text-slate-400">صيغة PDF · بحد أقصى 250 ميجابايت</span>
        </div>

        {/* File Picker Zone */}
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const f = e.dataTransfer?.files?.[0] || null;
            handleFilePick(f);
          }}
          className="border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-blue-500 dark:hover:border-blue-500 rounded-2xl p-5 text-center transition bg-slate-50/70 dark:bg-slate-800/40"
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="application/pdf,.pdf"
            onChange={(e) => handleFilePick(e.target.files?.[0] || null)}
            className="hidden"
          />

          {selectedPdf ? (
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 text-right">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-xl bg-blue-600/10 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                  <FileText className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                    {selectedPdf.name}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    الحجم: {formatFileSize(selectedPdf.size)} · جاهز للرفع
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline px-2 py-1 cursor-pointer"
                >
                  تغيير الملف
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedPdf(null);
                    if (fileInputRef.current) fileInputRef.current.value = '';
                  }}
                  className="text-xs font-bold text-rose-600 dark:text-rose-400 hover:underline px-2 py-1 cursor-pointer"
                >
                  إزالة
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-2 py-2">
              <Upload className="w-8 h-8 text-blue-600 dark:text-blue-400 mx-auto" />
              <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
                اسحب ملف مجلة PDF هنا أو اضغط لاختيار الملف
              </p>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:border-blue-500 text-slate-800 dark:text-slate-100 text-xs font-bold px-4 py-2 rounded-xl transition cursor-pointer"
              >
                اختيار ملف PDF من الجهاز
              </button>
            </div>
          )}
        </div>

        {/* Metadata Fields */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="lg:col-span-2 space-y-1.5">
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
              عنوان الإصدار <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="مثال: مجلة الفيصل الأسبوعية - القراءة وبناء المستقبل"
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 outline-none focus:border-blue-500"
              required
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
              رقم الإصدار <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={issueNumber}
              onChange={(e) => setIssueNumber(e.target.value)}
              placeholder="مثال: 01 أو 14"
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 outline-none focus:border-blue-500 tabular-nums"
              required
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
              تاريخ الإصدار <span className="text-rose-500">*</span>
            </label>
            <input
              type="date"
              value={issueDate}
              onChange={(e) => {
                const nextDate = e.target.value;
                setIssueDate(nextDate);
                if (!hijriManuallyEdited || !hijriDate.trim()) {
                  setHijriDate(formatHijriFromGregorian(nextDate));
                  setHijriManuallyEdited(false);
                }
              }}
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 outline-none focus:border-blue-500 tabular-nums"
              required
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                التاريخ الهجري (تلقائي)
              </label>
              {hijriManuallyEdited && (
                <button
                  type="button"
                  onClick={() => {
                    setHijriDate(formatHijriFromGregorian(issueDate));
                    setHijriManuallyEdited(false);
                  }}
                  className="text-[11px] font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  تزامن تلقائي
                </button>
              )}
            </div>
            <input
              type="text"
              value={hijriDate}
              onChange={(e) => {
                const val = e.target.value;
                setHijriDate(val);
                setHijriManuallyEdited(Boolean(val.trim()));
              }}
              placeholder="يُحسب تلقائياً حسب تاريخ الإصدار"
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 outline-none focus:border-blue-500"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
              المحور / الموضوع الرئيسي (اختياري)
            </label>
            <input
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="مثال: الابتكار الطلابي والثقافة"
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 outline-none focus:border-blue-500"
            />
          </div>

          <div className="md:col-span-2 space-y-1.5">
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
              تفاصيل ونبذة عن محتويات الإصدار (اختياري)
            </label>
            <textarea
              rows={2}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="اكتب ملخصاً موجزاً لأبرز مقالات وأبواب هذا الإصدار..."
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 outline-none focus:border-blue-500 resize-y"
            />
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
          <label className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={isFeatured}
              onChange={(e) => setIsFeatured(e.target.checked)}
              className="w-4 h-4 rounded text-blue-600"
            />
            <span>إبراز هذا الإصدار كالإصدار الحالي الأحدث في واجهة المجلة</span>
          </label>

          <button
            type="submit"
            disabled={uploading}
            className="bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-bold px-6 py-2.5 rounded-xl transition inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-4 h-4" />
            <span>{uploading ? 'جاري رفع ونشر الإصدار...' : 'رفع ونشر الإصدار (PDF)'}</span>
          </button>
        </div>
      </form>

      {/* Published Issues Archive Management */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              الإصدارات المنشورة ({issues.length})
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              يمكنك تعديل تفاصيل أي إصدار، تمييزه في المقدمة، معاينة ملفه، أو حذفه.
            </p>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="بحث في الإصدارات المنشورة..."
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl pr-9 pl-3 py-2 text-xs text-slate-900 dark:text-slate-100 outline-none focus:border-blue-500"
            />
          </div>
        </div>

        {loading ? (
          <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
            جاري تحميل قائمة الإصدارات...
          </div>
        ) : filteredIssues.length === 0 ? (
          <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
            {issues.length === 0
              ? 'لم يتم رفع أي إصدار من مجلة الفيصل حتى الآن.'
              : 'لا توجد نتائج مطابقة للبحث.'}
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {filteredIssues.map((issue) => (
              <div
                key={issue.id}
                className="py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {issue.is_featured && (
                      <>
                        <span className="text-amber-600 dark:text-amber-400 font-bold inline-flex items-center gap-1">
                          <Star className="w-3.5 h-3.5 fill-current" />
                          <span>الإصدار البارز</span>
                        </span>
                        <span aria-hidden="true">·</span>
                      </>
                    )}
                    <span>الإصدار {issue.issue_number}</span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5" />
                      <span>{issue.issue_date}</span>
                    </span>
                    {(issue.hijri_date || formatHijriFromGregorian(issue.issue_date)) && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{issue.hijri_date || formatHijriFromGregorian(issue.issue_date)}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span>{formatFileSize(issue.file_size)}</span>
                    {issue.uploaded_by && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>بواسطة: {issue.uploaded_by}</span>
                      </>
                    )}
                  </div>

                  <h4 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                    {issue.title}
                  </h4>

                  {(issue.topic || issue.summary) && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1">
                      {issue.topic ? `${issue.topic} — ` : ''}
                      {issue.summary}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2 flex-wrap shrink-0">
                  <button
                    type="button"
                    onClick={() => handleToggleFeatured(issue)}
                    title={issue.is_featured ? 'إلغاء التمييز' : 'تعيين كالإصدار البارز'}
                    className={`text-xs font-bold px-3 py-1.5 rounded-lg border transition cursor-pointer inline-flex items-center gap-1 whitespace-nowrap ${
                      issue.is_featured
                        ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-700 text-amber-700 dark:text-amber-300'
                        : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    <Star className={`w-3.5 h-3.5 ${issue.is_featured ? 'fill-current' : ''}`} />
                    <span>{issue.is_featured ? 'بارز' : 'إبراز'}</span>
                  </button>

                  <a
                    href={`/api/magazines/${issue.id}/pdf?preview=1`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-bold px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition inline-flex items-center gap-1 whitespace-nowrap"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>معاينة</span>
                  </a>

                  <a
                    href={`/api/magazines/${issue.id}/pdf?preview=1&download=1`}
                    className="text-xs font-bold px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition inline-flex items-center gap-1 whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>تحميل</span>
                  </a>

                  <button
                    type="button"
                    onClick={() => openEditModal(issue)}
                    className="text-xs font-bold px-3 py-1.5 rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 hover:bg-blue-100 text-blue-700 dark:text-blue-300 transition inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>تعديل</span>
                  </button>

                  {confirmDeleteId === issue.id ? (
                    <div className="inline-flex items-center gap-1.5 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 px-2.5 py-1 rounded-lg">
                      <button
                        type="button"
                        disabled={deletingId === issue.id}
                        onClick={() => handleDeleteIssue(issue.id)}
                        className="text-xs font-bold text-rose-700 dark:text-rose-300 hover:underline cursor-pointer"
                      >
                        {deletingId === issue.id ? 'جاري الحذف...' : 'تأكيد الحذف'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="text-xs text-slate-500 hover:text-slate-700 cursor-pointer"
                      >
                        إلغاء
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(issue.id)}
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

      {/* Magazine Quotes Management (Supervisors & Admin ONLY) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <Quote className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                اقتباسات مجلة الفيصل المسجلة ({quotes.length})
              </h3>
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                خاصة بالإدارة والمشرفين فقط
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              تظهر هذه الاقتباسات للإدارة والمشرفين فقط ولا تُعرض للطلاب أو العامة — مرسلة عبر الرابط <span className="font-mono">/magazines/submit</span>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl text-xs font-bold">
              {(
                [
                  { id: 'all', label: 'الكل' },
                  { id: 'approved', label: 'ظاهر بالإدارة' },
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
          <div className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
            جاري تحميل اقتباسات مجلة الفيصل...
          </div>
        ) : (
          (() => {
            const q = quoteSearch.trim().toLowerCase();
            const filteredQuotes = quotes.filter((item) => {
              if (quoteStatusFilter !== 'all' && item.status !== quoteStatusFilter) return false;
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

            if (filteredQuotes.length === 0) {
              return (
                <div className="py-8 text-center text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  لا توجد اقتباسات مطابقة للعرض حالياً.
                </div>
              );
            }

            return (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredQuotes.map((item) => (
                  <div key={item.id} className="py-4 flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                    <div className="space-y-2 min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                            item.status === 'approved'
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                              : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                          }`}
                        >
                          {item.status === 'approved' ? 'جديد / ظاهر' : 'مؤرشف'}
                        </span>
                        <span className="text-xs sm:text-sm font-extrabold text-slate-900 dark:text-slate-100">
                          {item.submitted_by_name}
                        </span>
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
                      </div>

                      <blockquote className="text-sm text-slate-800 dark:text-slate-100 leading-relaxed bg-slate-50 dark:bg-slate-800/50 border-r-4 border-emerald-500 rounded-xl px-3.5 py-2.5">
                        «{item.quote_text}»
                      </blockquote>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                        {(item.book_title || item.quote_source) && (
                          <span>
                            الكتاب: <strong className="text-slate-700 dark:text-slate-200">{item.book_title || item.quote_source}</strong>
                          </span>
                        )}
                        {item.page_number && (
                          <span className="tabular-nums">
                            الصفحة: <strong className="text-slate-700 dark:text-slate-200">{item.page_number}</strong>
                          </span>
                        )}
                        <span className="tabular-nums">
                          تاريخ الإرسال: {new Date(item.created_at).toLocaleString('ar-SA-u-nu-latn')}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap shrink-0">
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
                        <span>{item.status === 'approved' ? 'أرشفة' : 'استعادة'}</span>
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
            );
          })()
        )}
      </div>

      {/* Edit Metadata Modal */}
      {editingIssue && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-xl w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                تعديل بيانات الإصدار ({editingIssue.issue_number})
              </h3>
              <button
                type="button"
                onClick={() => setEditingIssue(null)}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-4">
              <div className="space-y-1">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  عنوان الإصدار
                </label>
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 outline-none focus:border-blue-500"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    رقم الإصدار
                  </label>
                  <input
                    type="text"
                    value={editIssueNumber}
                    onChange={(e) => setEditIssueNumber(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 outline-none focus:border-blue-500 tabular-nums"
                    required
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    تاريخ الإصدار
                  </label>
                  <input
                    type="date"
                    value={editIssueDate}
                    onChange={(e) => {
                      const nextDate = e.target.value;
                      setEditIssueDate(nextDate);
                      if (!editHijriManuallyEdited || !editHijriDate.trim()) {
                        setEditHijriDate(formatHijriFromGregorian(nextDate));
                        setEditHijriManuallyEdited(false);
                      }
                    }}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 outline-none focus:border-blue-500 tabular-nums"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                      التاريخ الهجري (تلقائي)
                    </label>
                    {editHijriManuallyEdited && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditHijriDate(formatHijriFromGregorian(editIssueDate));
                          setEditHijriManuallyEdited(false);
                        }}
                        className="text-[11px] font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                      >
                        تزامن تلقائي
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    value={editHijriDate}
                    onChange={(e) => {
                      const val = e.target.value;
                      setEditHijriDate(val);
                      setEditHijriManuallyEdited(Boolean(val.trim()));
                    }}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 outline-none focus:border-blue-500"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                    المحور / الموضوع
                  </label>
                  <input
                    type="text"
                    value={editTopic}
                    onChange={(e) => setEditTopic(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  التفاصيل والنبذة
                </label>
                <textarea
                  rows={3}
                  value={editSummary}
                  onChange={(e) => setEditSummary(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 outline-none focus:border-blue-500 resize-y"
                />
              </div>

              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editIsFeatured}
                  onChange={(e) => setEditIsFeatured(e.target.checked)}
                  className="w-4 h-4 rounded text-blue-600"
                />
                <span>تمييز هذا الإصدار كالإصدار الرئيسي الأحدث</span>
              </label>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setEditingIssue(null)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white px-5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>{savingEdit ? 'جاري الحفظ...' : 'حفظ التغييرات'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
