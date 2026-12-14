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
  Eye,
  Users,
} from 'lucide-react';
import { MagazineIssue, User } from '../types';
import { getStoredAuthHeaders } from '../utils/authInterceptor';
import { getUserRoleLabel } from '../utils/userRoles';
import { UserAvatar } from './UserAvatar';

interface MagazinesManagerModuleProps {
  currentUser: User | null;
  magazinesEnabled: boolean;
  onOpenPublicMagazines?: () => void;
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
  onOpenPublicMagazines,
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

  // Readers Details Modal
  const [readersModalIssueId, setReadersModalIssueId] = useState<number | null>(null);
  const [readersSearch, setReadersSearch] = useState('');
  const readersModalIssue = issues.find((i) => i.id === readersModalIssueId) || null;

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
    } catch (err: any) {
      setNotice({ type: 'error', text: err?.message || 'حدث خطأ أثناء تحميل الإصدارات' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadIssues();
  }, [currentUser?.id, currentUser?.role]);

  const handleCopyMagazineUrl = () => {
    const fullUrl = `${window.location.origin}/magazines`;
    navigator.clipboard?.writeText(fullUrl).catch(() => {});
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2500);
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
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-1 font-bold text-emerald-700 dark:text-emerald-400">
                      <Eye className="w-3.5 h-3.5" />
                      <span>
                        قرأه {issue.read_count ?? 0}
                        {(issue.account_readers_count ?? 0) > 0
                          ? ` (${issue.account_readers_count} حساب)`
                          : ''}
                      </span>
                    </span>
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
                    onClick={() => {
                      setReadersModalIssueId(issue.id);
                      setReadersSearch('');
                    }}
                    className="text-xs font-bold px-3 py-1.5 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 text-emerald-700 dark:text-emerald-300 transition inline-flex items-center gap-1 cursor-pointer whitespace-nowrap tabular-nums"
                  >
                    <Users className="w-3.5 h-3.5" />
                    <span>القراء ({issue.read_count ?? 0})</span>
                  </button>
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

      {/* Edit Metadata Modal */}
      {editingIssue && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-2xl max-w-xl w-full shadow-xl overflow-hidden flex flex-col max-h-[92dvh] animate-in slide-in-from-bottom sm:slide-in-from-bottom-0 sm:zoom-in-95 duration-200">
            <div className="sm:hidden flex justify-center pt-2.5 pb-0.5 shrink-0">
              <span className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700" />
            </div>
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 px-5 py-3.5 sm:p-5 shrink-0">
              <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
                تعديل بيانات الإصدار ({editingIssue.issue_number})
              </h3>
              <button
                type="button"
                onClick={() => setEditingIssue(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-white w-10 h-10 sm:w-8 sm:h-8 flex items-center justify-center rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="p-4 sm:p-6 space-y-4 overflow-y-auto flex-1 overscroll-contain safe-bottom">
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
                  className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer min-h-[42px] sm:min-h-0"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white px-5 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer min-h-[42px] sm:min-h-0"
                >
                  <Save className="w-4 h-4" />
                  <span>{savingEdit ? 'جاري الحفظ...' : 'حفظ التغييرات'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Readers Details Modal */}
      {readersModalIssue && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setReadersModalIssueId(null)}
        >
          <div
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-t-3xl sm:rounded-2xl max-w-2xl w-full max-h-[92dvh] flex flex-col overflow-hidden shadow-xl animate-in slide-in-from-bottom sm:slide-in-from-bottom-0 sm:zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sm:hidden flex justify-center pt-2.5 pb-0.5 shrink-0">
              <span className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700" />
            </div>
            <div className="px-4 py-3.5 sm:p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                  سجل قراء الإصدار ({readersModalIssue.issue_number}) — {readersModalIssue.title}
                </h3>
                <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
                  يتم احتساب كل حساب مرة واحدة فقط عند قراءة المجلة.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReadersModalIssueId(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-white w-10 h-10 sm:w-8 sm:h-8 flex items-center justify-center rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 sm:p-5 space-y-4 overflow-y-auto overscroll-contain safe-bottom">
              <div className="grid grid-cols-3 gap-2 sm:gap-3 text-center">
                <div className="bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/70 rounded-xl p-3">
                  <div className="text-xl font-extrabold text-emerald-700 dark:text-emerald-300 tabular-nums">
                    {readersModalIssue.read_count ?? 0}
                  </div>
                  <div className="text-[11px] font-bold text-emerald-800/80 dark:text-emerald-400">
                    إجمالي القراء
                  </div>
                </div>
                <div className="bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800/70 rounded-xl p-3">
                  <div className="text-xl font-extrabold text-blue-700 dark:text-blue-300 tabular-nums">
                    {readersModalIssue.account_readers_count ?? 0}
                  </div>
                  <div className="text-[11px] font-bold text-blue-800/80 dark:text-blue-400">
                    بحساب مسجل
                  </div>
                </div>
                <div className="bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl p-3">
                  <div className="text-xl font-extrabold text-slate-700 dark:text-slate-200 tabular-nums">
                    {readersModalIssue.guest_readers_count ?? 0}
                  </div>
                  <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                    زوار بدون حساب
                  </div>
                </div>
              </div>

              {(readersModalIssue.readers?.length ?? 0) > 0 && (
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={readersSearch}
                    onChange={(e) => setReadersSearch(e.target.value)}
                    placeholder="ابحث باسم القارئ أو الصف..."
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl pr-9 pl-3 py-2 text-xs text-slate-900 dark:text-slate-100 outline-none focus:border-blue-500"
                  />
                </div>
              )}

              {(() => {
                const q = readersSearch.trim().toLowerCase();
                const filteredReaders = (readersModalIssue.readers || []).filter((r) => {
                  if (!q) return true;
                  return (
                    r.full_name.toLowerCase().includes(q) ||
                    (r.grade_section || '').toLowerCase().includes(q) ||
                    getUserRoleLabel({ role: r.role, is_teacher: r.is_teacher }).toLowerCase().includes(q)
                  );
                });

                if (filteredReaders.length === 0) {
                  return (
                    <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                      {(readersModalIssue.readers?.length ?? 0) === 0
                        ? 'لم يقرأ هذا الإصدار أي مستخدم بحساب مسجل حتى الآن.'
                        : 'لا توجد نتائج مطابقة للبحث.'}
                    </div>
                  );
                }

                return (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                    {filteredReaders.map((reader) => (
                      <div
                        key={`mgr-reader-${readersModalIssue.id}-${reader.user_id}`}
                        className="p-3 bg-white dark:bg-slate-900 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <UserAvatar
                            user={{ full_name: reader.full_name, avatar_url: reader.avatar_url }}
                            sizeClass="w-9 h-9"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                                {reader.full_name}
                              </span>
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300">
                                {getUserRoleLabel({ role: reader.role, is_teacher: reader.is_teacher })}
                              </span>
                              {reader.is_reading_group && (
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
                                  مجموعة القراءة
                                </span>
                              )}
                            </div>
                            {reader.grade_section && (
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                {reader.grade_section}
                              </div>
                            )}
                          </div>
                        </div>

                        {reader.read_at && (
                          <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                            {new Date(reader.read_at).toLocaleString('ar-SA', {
                              year: 'numeric',
                              month: 'short',
                              day: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
