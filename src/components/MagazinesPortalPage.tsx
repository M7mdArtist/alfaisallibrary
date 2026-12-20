import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  ImagePlus,
  Info,
  Lock,
  LogIn,
  Maximize2,
  Minimize2,
  Newspaper,
  Quote,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { MagazineIssue, User } from '../types';
import { getStoredAuthHeaders } from '../utils/authInterceptor';
import { isSafeQuoteImageUrl, processQuoteImageFile } from '../utils/quoteImage';

interface MagazinesPortalPageProps {
  isEnabled: boolean;
  quotesEnabled: boolean;
  quotesRequireAuth?: boolean;
  quotesPledgeEnabled?: boolean;
  quotesPledgeText?: string;
  quotesNoticeText?: string;
  quotesNoticeVisible?: boolean;
  isSubmitMode?: boolean;
  currentUser?: User | null;
  onBackToHome: () => void;
  onNavigate?: (path: string) => void;
  onQuoteSubmitted?: () => void;
  onOpenAuth?: (mode: 'login' | 'register', redirectAfterAuth?: string) => void;
}

interface QuoteReceipt {
  id: number;
  submitted_by_name: string;
  book_title?: string;
  quote_category?: string;
  page_number?: string;
  class_grade?: string;
  class_section?: string;
  image_url?: string;
  created_at?: string;
}

function formatBytesToArabic(bytes: number): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} كيلوبايت`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} ميجابايت`;
}

function formatArabicDate(dateStr: string): string {
  if (!dateStr) return '—';
  try {
    const dt = new Date(dateStr.includes('T') ? dateStr : `${dateStr}T00:00:00`);
    if (Number.isNaN(dt.getTime())) return dateStr;
    return new Intl.DateTimeFormat('ar-SA-u-nu-latn', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    }).format(dt);
  } catch {
    return dateStr;
  }
}

function formatHijriDate(dateStr: string): string {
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

function getOrCreateMagazineVisitorId(): string {
  const storageKey = 'faisal_magazine_visitor_id';
  try {
    const existing = localStorage.getItem(storageKey);
    if (existing && existing.trim().length >= 8) {
      return existing.trim();
    }
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `v-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(storageKey, generated);
    return generated;
  } catch {
    return `v-${Date.now()}`;
  }
}

const DEFAULT_QUOTE_PLEDGE_TEXT = 'أتعهد أن المعلومات المرفقة أعلاه صحيحة ودقيقة لغوياً';
const DEFAULT_QUOTE_NOTICE_TEXT = 'علمًا أنه لن يُعتمد اقتباسك في مجلة الفيصل إذا كان غير دقيق لغوياً';

export const MagazinesPortalPage: React.FC<MagazinesPortalPageProps> = ({
  isEnabled,
  quotesEnabled,
  quotesRequireAuth = true,
  quotesPledgeEnabled = true,
  quotesPledgeText = DEFAULT_QUOTE_PLEDGE_TEXT,
  quotesNoticeText = DEFAULT_QUOTE_NOTICE_TEXT,
  quotesNoticeVisible = true,
  isSubmitMode = false,
  currentUser = null,
  onBackToHome,
  onNavigate,
  onQuoteSubmitted,
  onOpenAuth,
}) => {
  const [magazines, setMagazines] = useState<MagazineIssue[]>([]);
  const [loading, setLoading] = useState(true);
  const [serverDisabled, setServerDisabled] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [selectedIssueId, setSelectedIssueId] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [isFullscreenReader, setIsFullscreenReader] = useState(false);
  const recordedReadsRef = useRef<Set<string>>(new Set());

  // Quotes feature toggle state (NEVER fetches or displays submitted quotes publicly)
  const [quotesServerDisabled, setQuotesServerDisabled] = useState(false);
  const [serverQuotesRequireAuth, setServerQuotesRequireAuth] = useState<boolean | null>(null);
  const [serverQuotesPledgeEnabled, setServerQuotesPledgeEnabled] = useState<boolean | null>(null);
  const [serverQuotesPledgeText, setServerQuotesPledgeText] = useState<string | null>(null);
  const [serverQuotesNoticeText, setServerQuotesNoticeText] = useState<string | null>(null);
  const [serverQuotesNoticeVisible, setServerQuotesNoticeVisible] = useState<boolean | null>(null);
  const effectiveQuotesEnabled = quotesEnabled && !quotesServerDisabled;
  const effectiveQuotesRequireAuth =
    serverQuotesRequireAuth !== null ? serverQuotesRequireAuth : quotesRequireAuth;
  const effectiveQuotesPledgeEnabled =
    serverQuotesPledgeEnabled !== null ? serverQuotesPledgeEnabled : quotesPledgeEnabled;
  const effectiveQuotesPledgeText =
    (serverQuotesPledgeText !== null ? serverQuotesPledgeText : quotesPledgeText).trim() ||
    DEFAULT_QUOTE_PLEDGE_TEXT;
  const effectiveQuotesNoticeText =
    (serverQuotesNoticeText !== null ? serverQuotesNoticeText : quotesNoticeText).trim() ||
    DEFAULT_QUOTE_NOTICE_TEXT;
  const effectiveQuotesNoticeVisible =
    serverQuotesNoticeVisible !== null ? serverQuotesNoticeVisible : quotesNoticeVisible;
  const isAuthenticatedAccount = Boolean(
    currentUser && !currentUser.is_search_only && currentUser.role !== 'search_only'
  );
  const autoOpenedAuthRef = useRef(false);

  // Quote submission form state (/magazines/submit) — all 7 mandatory fields
  const [submitterName, setSubmitterName] = useState(() => {
    const raw = (currentUser?.full_name || '').trim();
    return raw.split(/\s+/).filter(Boolean).length >= 3 ? raw : '';
  });
  const [quoteText, setQuoteText] = useState('');
  const [bookTitle, setBookTitle] = useState('');
  const [quotePageNumber, setQuotePageNumber] = useState('');
  const [classGrade, setClassGrade] = useState('');
  const [classSection, setClassSection] = useState('');
  const [quoteCategory, setQuoteCategory] = useState('');
  const [quoteImageUrl, setQuoteImageUrl] = useState('');
  const [processingQuoteImage, setProcessingQuoteImage] = useState(false);
  const [quoteImageError, setQuoteImageError] = useState<string | null>(null);
  const quoteImageInputRef = useRef<HTMLInputElement>(null);
  const [quotePledgeAccepted, setQuotePledgeAccepted] = useState(false);
  const [quotePledgeError, setQuotePledgeError] = useState<string | null>(null);
  const [submittingQuote, setSubmittingQuote] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitReceipt, setSubmitReceipt] = useState<QuoteReceipt | null>(null);

  useEffect(() => {
    if (currentUser?.full_name) {
      const raw = currentUser.full_name.trim();
      if (raw.split(/\s+/).filter(Boolean).length >= 3) {
        setSubmitterName((prev) => prev.trim() || raw);
      }
    }
    if (currentUser?.grade_section) {
      const gs = currentUser.grade_section;
      const gradeMatch = gs.match(/الصف\s*([1-3])/) || gs.match(/\b([1-3])\b/);
      const sectionMatch = gs.match(/شعبة\s*([1-6])/);
      if (gradeMatch) {
        setClassGrade((prev) => prev || gradeMatch[1]);
      }
      if (sectionMatch) {
        setClassSection((prev) => prev || sectionMatch[1]);
      }
    }
  }, [currentUser?.id, currentUser?.full_name, currentUser?.grade_section]);

  useEffect(() => {
    if (!isSubmitMode || isAuthenticatedAccount) {
      autoOpenedAuthRef.current = false;
      return;
    }
    if (
      !loading &&
      isEnabled &&
      !serverDisabled &&
      effectiveQuotesEnabled &&
      effectiveQuotesRequireAuth &&
      !autoOpenedAuthRef.current
    ) {
      autoOpenedAuthRef.current = true;
      onOpenAuth?.('register');
    }
  }, [
    isSubmitMode,
    loading,
    isEnabled,
    serverDisabled,
    effectiveQuotesEnabled,
    effectiveQuotesRequireAuth,
    isAuthenticatedAccount,
  ]);

  const navigateInternal = (path: string) => {
    if (onNavigate) {
      onNavigate(path);
    } else {
      window.location.href = path;
    }
  };

  const handleOpenSubmitQuote = () => {
    if (effectiveQuotesRequireAuth && !isAuthenticatedAccount && onOpenAuth) {
      onOpenAuth('register', '/magazines/submit');
      return;
    }
    navigateInternal('/magazines/submit');
  };

  const loadMagazines = async () => {
    if (!isEnabled) {
      setLoading(false);
      setMagazines([]);
      setServerDisabled(true);
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    setServerDisabled(false);

    try {
      const res = await fetch('/api/magazines', { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (res.status === 403 || data?.enabled === false) {
        setServerDisabled(true);
        setMagazines([]);
        return;
      }
      if (!res.ok) {
        throw new Error(data?.error || 'تعذر تحميل إصدارات مجلة الفيصل الأسبوعية');
      }
      const list: MagazineIssue[] = Array.isArray(data?.magazines) ? data.magazines : [];
      setMagazines(list);
      if (list.length > 0) {
        setSelectedIssueId((prev) => (prev && list.some((m) => m.id === prev) ? prev : list[0].id));
      } else {
        setSelectedIssueId(null);
      }
      setQuotesServerDisabled(data?.quotesEnabled === false);
      if (typeof data?.quotesRequireAuth === 'boolean') {
        setServerQuotesRequireAuth(data.quotesRequireAuth);
      }
      if (typeof data?.quotesPledgeEnabled === 'boolean') {
        setServerQuotesPledgeEnabled(data.quotesPledgeEnabled);
      }
      if (typeof data?.quotesPledgeText === 'string') {
        setServerQuotesPledgeText(data.quotesPledgeText);
      }
      if (typeof data?.quotesNoticeText === 'string') {
        setServerQuotesNoticeText(data.quotesNoticeText);
      }
      if (typeof data?.quotesNoticeVisible === 'boolean') {
        setServerQuotesNoticeVisible(data.quotesNoticeVisible);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'حدث خطأ أثناء تحميل المجلة');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMagazines();
  }, [isEnabled, quotesEnabled]);

  useEffect(() => {
    if (!isEnabled || serverDisabled) {
      document.title = 'مكتبة ثانوية الفيصل';
    } else if (isSubmitMode) {
      document.title = 'تسجيل اقتباس · مجلة الفيصل · مكتبة ثانوية الفيصل';
    } else {
      document.title = 'مجلة الفيصل الأسبوعية · مكتبة ثانوية الفيصل';
    }
  }, [isEnabled, serverDisabled, isSubmitMode]);

  const latestIssue = useMemo(() => {
    return magazines.length > 0 ? magazines[0] : null;
  }, [magazines]);

  const activeIssue = useMemo(() => {
    if (magazines.length === 0) return null;
    if (selectedIssueId) {
      const found = magazines.find((m) => m.id === selectedIssueId);
      if (found) return found;
    }
    return magazines[0];
  }, [magazines, selectedIssueId]);

  useEffect(() => {
    if (isSubmitMode || !isEnabled || serverDisabled || loading || !activeIssue?.id) {
      return;
    }
    const accountKey =
      currentUser && !currentUser.is_search_only && currentUser.role !== 'search_only'
        ? `user-${currentUser.id}`
        : 'guest';
    const dedupeKey = `${activeIssue.id}:${accountKey}`;
    if (recordedReadsRef.current.has(dedupeKey)) {
      return;
    }
    recordedReadsRef.current.add(dedupeKey);

    const visitorId = accountKey === 'guest' ? getOrCreateMagazineVisitorId() : undefined;
    fetch(`/api/magazines/${activeIssue.id}/read`, {
      method: 'POST',
      headers: {
        ...getStoredAuthHeaders(),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(visitorId ? { visitor_id: visitorId } : {}),
    }).catch(() => {});
  }, [activeIssue?.id, currentUser?.id, currentUser?.role, isSubmitMode, isEnabled, serverDisabled, loading]);

  const filteredArchive = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return magazines;
    return magazines.filter((item) => {
      return (
        item.title.toLowerCase().includes(q) ||
        item.issue_number.toLowerCase().includes(q) ||
        (item.topic || '').toLowerCase().includes(q) ||
        (item.summary || '').toLowerCase().includes(q) ||
        (item.issue_date || '').toLowerCase().includes(q) ||
        (item.hijri_date || '').toLowerCase().includes(q)
      );
    });
  }, [magazines, searchQuery]);

  const handleSelectIssue = (issueId: number) => {
    setSelectedIssueId(issueId);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectQuoteImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (quoteImageInputRef.current) {
      quoteImageInputRef.current.value = '';
    }
    if (!file) return;
    setQuoteImageError(null);
    setProcessingQuoteImage(true);
    try {
      const processed = await processQuoteImageFile(file);
      setQuoteImageUrl(processed);
    } catch (err: any) {
      setQuoteImageError(err?.message || 'تعذر معالجة الصورة المرفقة.');
    } finally {
      setProcessingQuoteImage(false);
    }
  };

  const handleSubmitQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    const trimmedName = submitterName.trim().replace(/\s+/g, ' ');
    const nameParts = trimmedName.split(/\s+/).filter(Boolean);
    const trimmedQuote = quoteText.trim();
    const trimmedBook = bookTitle.trim();
    const trimmedPage = quotePageNumber.trim();
    const trimmedCategory = quoteCategory.trim();

    if (nameParts.length < 3 || trimmedName.length < 5) {
      setSubmitError('يرجى إدخال اسم الطالب الثلاثي كاملاً (ثلاثة أسماء على الأقل).');
      return;
    }
    if (trimmedQuote.length < 5) {
      setSubmitError('يرجى كتابة نص الاقتباس (5 أحرف على الأقل).');
      return;
    }
    if (trimmedQuote.length > 1000) {
      setSubmitError('نص الاقتباس طويل جداً (الحد الأقصى 1000 حرف).');
      return;
    }
    if (trimmedBook.length < 2) {
      setSubmitError('يرجى كتابة اسم الكتاب المقتبس منه.');
      return;
    }
    if (trimmedPage.length < 1) {
      setSubmitError('يرجى إدخال رقم الصفحة.');
      return;
    }
    if (!['1', '2', '3'].includes(classGrade)) {
      setSubmitError('يرجى اختيار الفصل (من 1 إلى 3).');
      return;
    }
    if (!['1', '2', '3', '4', '5', '6'].includes(classSection)) {
      setSubmitError('يرجى اختيار الشعبة (من 1 إلى 6).');
      return;
    }
    if (trimmedCategory.length < 2) {
      setSubmitError('يرجى كتابة تصنيف الاقتباس.');
      return;
    }
    if (effectiveQuotesPledgeEnabled && !quotePledgeAccepted) {
      const msg = 'يرجى الموافقة على التعهد بصحة ودقة المعلومات المرفقة لغوياً قبل إرسال الاقتباس.';
      setQuotePledgeError(msg);
      setSubmitError(msg);
      return;
    }

    setSubmittingQuote(true);
    try {
      const res = await fetch('/api/magazines/quotes', {
        method: 'POST',
        headers: {
          ...getStoredAuthHeaders(),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          submitted_by_name: trimmedName,
          quote_text: trimmedQuote,
          book_title: trimmedBook,
          page_number: trimmedPage,
          class_grade: classGrade,
          class_section: classSection,
          quote_category: trimmedCategory,
          image_url: quoteImageUrl || undefined,
          pledge_accepted: quotePledgeAccepted,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401 || data?.requireAuth) {
        setSubmitError(data?.error || 'يجب إنشاء حساب أو تسجيل الدخول أولاً لإرسال اقتباس لمجلة الفيصل.');
        onOpenAuth?.('register');
        return;
      }
      if (!res.ok) {
        throw new Error(data?.error || 'تعذر تسجيل الاقتباس حالياً');
      }

      setSubmitReceipt(
        data?.receipt || {
          id: 0,
          submitted_by_name: trimmedName,
          book_title: trimmedBook,
          quote_category: trimmedCategory,
          page_number: trimmedPage,
          class_grade: classGrade,
          class_section: classSection,
          image_url: quoteImageUrl || undefined,
        }
      );
      setQuoteText('');
      setBookTitle('');
      setQuotePageNumber('');
      setQuoteCategory('');
      setQuoteImageUrl('');
      setQuoteImageError(null);
      setQuotePledgeAccepted(false);
      setQuotePledgeError(null);
      onQuoteSubmitted?.();
    } catch (err: any) {
      setSubmitError(err?.message || 'حدث خطأ أثناء تسجيل الاقتباس');
    } finally {
      setSubmittingQuote(false);
    }
  };

  // Strictly blocked state when magazine module is disabled by Super Admin
  if (!isEnabled || serverDisabled) {
    return (
      <div
        className="app-page-bg min-h-dvh bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col"
        dir="rtl"
      >
        <header className="site-header bg-white dark:bg-slate-900 border-b border-slate-200/80 dark:border-slate-800 sticky top-0 z-40">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5 min-w-0">
              <img
                src="/logo.png"
                alt="شعار مكتبة ثانوية الفيصل"
                width={40}
                height={40}
                className="w-9 h-9 object-contain rounded-xl bg-white p-0.5 border border-slate-200 shrink-0"
              />
              <h1 className="site-header-title text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 truncate whitespace-nowrap">
                مكتبة ثانوية الفيصل
              </h1>
            </div>
            <button
              type="button"
              onClick={onBackToHome}
              className="bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-bold px-4 py-2 rounded-xl transition flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
            >
              <ArrowRight className="w-4 h-4" />
              <span>العودة للمكتبة</span>
            </button>
          </div>
        </header>

        <main className="flex-1 flex items-center justify-center px-4 py-16">
          <div className="max-w-lg w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-8 sm:p-10 text-center space-y-5 shadow-xs">
            <div className="w-16 h-16 rounded-2xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center mx-auto text-slate-500 dark:text-slate-400">
              <Lock className="w-7 h-7" />
            </div>
            <div className="space-y-2">
              <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100">
                مجلة الفيصل غير متاحة حالياً
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                تم تعطيل صفحة مجلة الفيصل الأسبوعية مؤقتاً، ولن يمكن الوصول إلى الإصدارات أو تسجيل الاقتباسات حتى يتم إعادة تفعيلها.
              </p>
            </div>
            <div className="pt-2">
              <button
                type="button"
                onClick={onBackToHome}
                className="bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold px-6 py-2.5 rounded-xl transition inline-flex items-center gap-2 cursor-pointer"
              >
                <BookOpen className="w-4 h-4" />
                <span>العودة إلى فهرس الكتب الرئيسي</span>
              </button>
            </div>
          </div>
        </main>
      </div>
    );
  }

  // Dedicated Route: /magazines/submit
  if (isSubmitMode) {
    return (
      <div
        className="app-page-bg min-h-dvh bg-stone-50/70 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col"
        dir="rtl"
      >
        <header className="site-header bg-white dark:bg-slate-900 border-b border-stone-200/90 dark:border-slate-800 sticky top-0 z-40">
          <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-2.5 sm:py-3 flex items-center justify-between gap-2 sm:gap-4">
            <div className="flex items-center gap-2 sm:gap-3 min-w-0">
              <img
                src="/logo.png"
                alt="شعار مكتبة ثانوية الفيصل"
                width={40}
                height={40}
                className="w-8 h-8 sm:w-10 sm:h-10 object-contain rounded-xl bg-white p-0.5 border border-stone-200 shrink-0"
              />
              <button
                type="button"
                onClick={() => navigateInternal('/magazines')}
                className="site-header-title site-brand-title text-sm sm:text-lg font-bold text-slate-900 dark:text-slate-100 truncate hover:text-blue-700 dark:hover:text-blue-400 transition cursor-pointer"
              >
                مجلة الفيصل
              </button>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <button
                type="button"
                onClick={() => navigateInternal('/magazines')}
                className="bg-stone-100 dark:bg-slate-800 hover:bg-stone-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border border-stone-200 dark:border-slate-700 text-xs sm:text-sm font-bold px-2.5 sm:px-4 py-2 rounded-xl transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap min-h-[40px]"
              >
                <Newspaper className="w-4 h-4 shrink-0" />
                <span className="hidden xs:inline">صفحة مجلة الفيصل</span>
                <span className="xs:hidden">المجلة</span>
              </button>
              <button
                type="button"
                onClick={onBackToHome}
                className="site-header-action-btn bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-700 text-white text-xs sm:text-sm font-bold px-2.5 sm:px-4 py-2 rounded-xl transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap min-h-[40px]"
              >
                <ArrowRight className="w-4 h-4 shrink-0" />
                <span className="hidden xs:inline">فهرس المكتبة</span>
                <span className="xs:hidden">الفهرس</span>
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-8">
          {!effectiveQuotesEnabled ? (
            <div className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-3xl p-8 sm:p-10 text-center space-y-5 shadow-xs">
              <div className="w-16 h-16 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 flex items-center justify-center mx-auto text-amber-600 dark:text-amber-400">
                <Lock className="w-7 h-7" />
              </div>
              <div className="space-y-2">
                <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-slate-100">
                  ميزة تسجيل اقتباس لمجلة الفيصل معطّلة حالياً
                </h1>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed max-w-md mx-auto">
                  أوقفت إدارة المكتبة استقبال الاقتباسات مؤقتاً. يمكنك مواصلة قراءة أرشيف مجلة الفيصل أو العودة إلى فهرس المكتبة.
                </p>
              </div>
              <div className="flex items-center justify-center gap-3 flex-wrap pt-2">
                <button
                  type="button"
                  onClick={() => navigateInternal('/magazines')}
                  className="bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-bold px-5 py-2.5 rounded-xl transition inline-flex items-center gap-2 cursor-pointer"
                >
                  <Newspaper className="w-4 h-4" />
                  <span>العودة إلى مجلة الفيصل</span>
                </button>
                <button
                  type="button"
                  onClick={onBackToHome}
                  className="bg-stone-100 dark:bg-slate-800 hover:bg-stone-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs sm:text-sm font-bold px-5 py-2.5 rounded-xl transition inline-flex items-center gap-2 cursor-pointer"
                >
                  <BookOpen className="w-4 h-4" />
                  <span>فهرس المكتبة</span>
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Editorial Masthead */}
              <section className="border-b border-stone-200 dark:border-slate-800 pb-6 space-y-2">
                <div className="text-xs font-semibold text-blue-700 dark:text-blue-400 flex items-center gap-2">
                  <Quote className="w-4 h-4" />
                  <span>مجلة الفيصل الأسبوعية · نموذج إرسال الاقتباسات</span>
                </div>
                <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-slate-50 tracking-tight">
                  تسجيل اقتباس لمجلة الفيصل
                </h1>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed max-w-2xl">
                  أرسل اقتباسك المفضل من قراءاتك ليصل مباشرة إلى إدارة ومشرفي مكتبة ثانوية الفيصل للمراجعة والاعتماد في إصدارات المجلة.
                </p>
              </section>

              {/* Account-Required Gate OR Confirmation Card OR Submission Form */}
              {effectiveQuotesRequireAuth && !isAuthenticatedAccount ? (
                <section className="bg-white dark:bg-slate-900 border border-blue-200 dark:border-blue-800/70 rounded-3xl p-8 sm:p-10 text-center space-y-5 shadow-xs">
                  <div className="w-16 h-16 rounded-2xl bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 flex items-center justify-center mx-auto text-blue-600 dark:text-blue-400">
                    <UserPlus className="w-7 h-7" />
                  </div>
                  <div className="space-y-2 max-w-lg mx-auto">
                    <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-slate-100">
                      يجب إنشاء حساب لإرسال اقتباس
                    </h2>
                    <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                      تشترط إدارة المكتبة تسجيل الدخول بحسابك الشخصي في المكتبة قبل إرسال أي اقتباس لمجلة الفيصل. أنشئ حسابك خلال ثوانٍ أو سجّل دخولك للمتابعة.
                    </p>
                  </div>
                  <div className="flex items-center justify-center gap-3 flex-wrap pt-2">
                    <button
                      type="button"
                      onClick={() => onOpenAuth?.('register')}
                      className="bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-bold px-5 py-2.5 rounded-xl transition inline-flex items-center gap-2 cursor-pointer"
                    >
                      <UserPlus className="w-4 h-4" />
                      <span>إنشاء حساب جديد</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenAuth?.('login')}
                      className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold px-5 py-2.5 rounded-xl transition inline-flex items-center gap-2 cursor-pointer"
                    >
                      <LogIn className="w-4 h-4" />
                      <span>تسجيل الدخول لحساب حالي</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => navigateInternal('/magazines')}
                      className="bg-stone-100 dark:bg-slate-800 hover:bg-stone-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs sm:text-sm font-bold px-5 py-2.5 rounded-xl transition inline-flex items-center gap-2 cursor-pointer"
                    >
                      <Newspaper className="w-4 h-4" />
                      <span>العودة إلى مجلة الفيصل</span>
                    </button>
                  </div>
                </section>
              ) : submitReceipt ? (
                <section className="bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800 rounded-3xl p-6 sm:p-8 space-y-5 shadow-xs">
                  <div className="flex items-start gap-3">
                    <div className="w-11 h-11 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                      <CheckCircle2 className="w-6 h-6" />
                    </div>
                    <div className="space-y-1">
                      <h2 className="text-lg font-extrabold text-slate-900 dark:text-slate-100">
                        تم إرسال اقتباسك وهو الآن قيد المراجعة
                      </h2>
                      <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
                        وصل اقتباسك بنجاح إلى المراجع المعين وإدارة المكتبة. يمكنك متابعة حالته (قيد المراجعة / معتمد / مرفوض) من تبويب «اقتباساتي» في حسابك.
                      </p>
                    </div>
                  </div>

                  <div className="bg-stone-50 dark:bg-slate-800/70 border border-stone-200 dark:border-slate-700 rounded-2xl p-4 text-xs sm:text-sm text-slate-700 dark:text-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <span className="text-slate-500 dark:text-slate-400">الطالب: </span>
                      <strong>{submitReceipt.submitted_by_name}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400">الفصل والشعبة: </span>
                      <strong className="tabular-nums">
                        الفصل {submitReceipt.class_grade} · شعبة {submitReceipt.class_section}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400">الكتاب: </span>
                      <strong>{submitReceipt.book_title}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 dark:text-slate-400">الصفحة والتصنيف: </span>
                      <strong className="tabular-nums">
                        ص {submitReceipt.page_number} · {submitReceipt.quote_category}
                      </strong>
                    </div>
                  </div>

                  {submitReceipt.image_url && isSafeQuoteImageUrl(submitReceipt.image_url) && (
                    <div className="bg-stone-50 dark:bg-slate-800/70 border border-stone-200 dark:border-slate-700 rounded-2xl p-3 space-y-2">
                      <span className="block text-xs font-bold text-slate-600 dark:text-slate-300">الصورة المرفقة مع الاقتباس:</span>
                      <img
                        src={submitReceipt.image_url}
                        alt="صورة مرفقة مع الاقتباس"
                        className="max-h-60 rounded-xl border border-stone-200 dark:border-slate-700 object-contain bg-white dark:bg-slate-900"
                      />
                    </div>
                  )}

                  <div className="flex items-center gap-3 flex-wrap pt-1">
                    <button
                      type="button"
                      onClick={() => setSubmitReceipt(null)}
                      className="bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-bold px-5 py-2.5 rounded-xl transition inline-flex items-center gap-2 cursor-pointer"
                    >
                      <Quote className="w-4 h-4" />
                      <span>تسجيل اقتباس آخر</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => navigateInternal('/magazines')}
                      className="bg-stone-100 dark:bg-slate-800 hover:bg-stone-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs sm:text-sm font-bold px-5 py-2.5 rounded-xl transition inline-flex items-center gap-2 cursor-pointer"
                    >
                      <Newspaper className="w-4 h-4" />
                      <span>العودة إلى مجلة الفيصل</span>
                    </button>
                  </div>
                </section>
              ) : (
                <form
                  onSubmit={handleSubmitQuote}
                  className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-3xl p-6 sm:p-8 space-y-5 shadow-xs"
                >
                  <div className="bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200/80 dark:border-blue-800/60 rounded-2xl px-4 py-3 text-xs text-blue-900 dark:text-blue-200 flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                    <span>جميع الحقول التالية إلزامية، وتُرسل الاقتباسات لإدارة المكتبة والمشرفين فقط ولا تُعرض للطلاب أو العامة.</span>
                  </div>

                  {submitError && (
                    <div className="bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-300 rounded-xl px-4 py-3 text-xs sm:text-sm font-bold">
                      {submitError}
                    </div>
                  )}

                  {/* 1. اسم الطالب الثلاثي (إلزامي) */}
                  <div className="space-y-1.5">
                    <label className="block text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200">
                      اسم الطالب الثلاثي <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      maxLength={120}
                      value={submitterName}
                      onChange={(e) => setSubmitterName(e.target.value)}
                      placeholder="اكتب اسم الطالب الثلاثي"
                      className="w-full bg-stone-50/70 dark:bg-slate-800 border border-stone-300 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 outline-none focus:border-blue-500"
                      required
                    />
                  </div>

                  {/* 5 & 6. الفصل (1 إلى 3) + الشعبة (1 إلى 6) (إلزامي) */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-1.5">
                      <label className="block text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200">
                        الفصل (من 1 إلى 3) <span className="text-rose-500">*</span>
                      </label>
                      <select
                        value={classGrade}
                        onChange={(e) => setClassGrade(e.target.value)}
                        className="w-full bg-stone-50/70 dark:bg-slate-800 border border-stone-300 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 outline-none focus:border-blue-500"
                        required
                      >
                        <option value="">اختر الفصل (1 - 3)</option>
                        <option value="1">1 — الأول الثانوي</option>
                        <option value="2">2 — الثاني الثانوي</option>
                        <option value="3">3 — الثالث الثانوي</option>
                      </select>
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200">
                        الشعبة (من 1 إلى 6) <span className="text-rose-500">*</span>
                      </label>
                      <select
                        value={classSection}
                        onChange={(e) => setClassSection(e.target.value)}
                        className="w-full bg-stone-50/70 dark:bg-slate-800 border border-stone-300 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 outline-none focus:border-blue-500 tabular-nums"
                        required
                      >
                        <option value="">اختر الشعبة (1 - 6)</option>
                        {['1', '2', '3', '4', '5', '6'].map((sec) => (
                          <option key={sec} value={sec}>
                            شعبة {sec}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* 3 & 4. الكتاب (إلزامي) + الصفحة (إلزامي) */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="sm:col-span-2 space-y-1.5">
                      <label className="block text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200">
                        الكتاب <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        maxLength={200}
                        value={bookTitle}
                        onChange={(e) => setBookTitle(e.target.value)}
                        placeholder="اكتب اسم الكتاب المقتبس منه"
                        className="w-full bg-stone-50/70 dark:bg-slate-800 border border-stone-300 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 outline-none focus:border-blue-500"
                        required
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200">
                        الصفحة <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        maxLength={30}
                        value={quotePageNumber}
                        onChange={(e) => setQuotePageNumber(e.target.value)}
                        placeholder="مثال: 45"
                        className="w-full bg-stone-50/70 dark:bg-slate-800 border border-stone-300 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 outline-none focus:border-blue-500 tabular-nums"
                        required
                      />
                    </div>
                  </div>

                  {/* 7. تصنيف الاقتباس "هو يكتبه" (إلزامي) */}
                  <div className="space-y-1.5">
                    <label className="block text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200">
                      تصنيف الاقتباس <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      maxLength={100}
                      value={quoteCategory}
                      onChange={(e) => setQuoteCategory(e.target.value)}
                      placeholder="اكتب تصنيف الاقتباس (مثال: أدبي، علمي، تربوي، تطوير الذات...)"
                      className="w-full bg-stone-50/70 dark:bg-slate-800 border border-stone-300 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 outline-none focus:border-blue-500"
                      required
                    />
                  </div>

                  {/* 2. الاقتباس (إلزامي) */}
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="block text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200">
                        الاقتباس <span className="text-rose-500">*</span>
                      </label>
                      <span className="text-[11px] text-slate-400 tabular-nums">
                        {quoteText.trim().length} / 1000 حرف
                      </span>
                    </div>
                    <textarea
                      rows={4}
                      maxLength={1000}
                      value={quoteText}
                      onChange={(e) => setQuoteText(e.target.value)}
                      placeholder="اكتب نص الاقتباس كاملاً هنا..."
                      className="w-full bg-stone-50/70 dark:bg-slate-800 border border-stone-300 dark:border-slate-700 rounded-2xl px-4 py-3 text-sm text-slate-900 dark:text-slate-100 outline-none focus:border-blue-500 resize-y leading-relaxed"
                      required
                    />
                  </div>

                  {/* 8. إرفاق صورة مع الاقتباس (اختياري) */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <label className="block text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-200">
                        إرفاق صورة (اختياري)
                      </label>
                      <span className="text-[11px] text-slate-400">
                        PNG, JPG, WebP أو GIF — حتى 10 ميجابايت
                      </span>
                    </div>

                    <input
                      ref={quoteImageInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      onChange={handleSelectQuoteImage}
                      className="hidden"
                    />

                    {quoteImageError && (
                      <div className="bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 rounded-xl px-3.5 py-2 text-xs font-bold">
                        {quoteImageError}
                      </div>
                    )}

                    {quoteImageUrl && isSafeQuoteImageUrl(quoteImageUrl) ? (
                      <div className="bg-stone-50/80 dark:bg-slate-800/70 border border-stone-200 dark:border-slate-700 rounded-2xl p-3.5 space-y-3">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1.5">
                            <CheckCircle2 className="w-4 h-4" />
                            <span>تم إرفاق الصورة بنجاح</span>
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={processingQuoteImage}
                              onClick={() => quoteImageInputRef.current?.click()}
                              className="bg-white dark:bg-slate-900 hover:bg-stone-100 dark:hover:bg-slate-700 border border-stone-300 dark:border-slate-600 text-slate-700 dark:text-slate-200 text-xs font-bold px-3 py-1.5 rounded-xl transition inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <ImagePlus className="w-3.5 h-3.5" />
                              <span>تغيير الصورة</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setQuoteImageUrl('');
                                setQuoteImageError(null);
                              }}
                              className="bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-bold px-3 py-1.5 rounded-xl transition inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>إزالة</span>
                            </button>
                          </div>
                        </div>
                        <img
                          src={quoteImageUrl}
                          alt="معاينة الصورة المرفقة"
                          className="max-h-64 w-auto rounded-xl border border-stone-200 dark:border-slate-700 object-contain bg-white dark:bg-slate-900"
                        />
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={processingQuoteImage}
                        onClick={() => quoteImageInputRef.current?.click()}
                        className="w-full border-2 border-dashed border-stone-300 dark:border-slate-700 hover:border-blue-400 dark:hover:border-blue-500 bg-stone-50/50 dark:bg-slate-800/40 hover:bg-blue-50/40 dark:hover:bg-blue-950/20 rounded-2xl p-5 transition flex flex-col items-center justify-center gap-2 text-center cursor-pointer disabled:opacity-60"
                      >
                        <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center">
                          <ImagePlus className="w-5 h-5" />
                        </div>
                        <div className="text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-200">
                          {processingQuoteImage ? 'جاري تجهيز وضغط الصورة...' : 'اضغط لاختيار صورة من جهازك وإرفاقها مع الاقتباس'}
                        </div>
                        <p className="text-[11px] text-slate-400">
                          يمكنك تصوير صفحة الكتاب أو إرفاق صورة معبّرة مرتبطة بالاقتباس (اختياري)
                        </p>
                      </button>
                    )}
                  </div>

                  {/* 9. تعهد صحة ودقة الاقتباس (إلزامي عند التفعيل) + التنويه أسفله */}
                  {(effectiveQuotesPledgeEnabled || (effectiveQuotesNoticeVisible && effectiveQuotesNoticeText)) && (
                    <div className="space-y-3 pt-1">
                      {effectiveQuotesPledgeEnabled && (
                        <div
                          className={`rounded-2xl border p-4 space-y-3 transition ${
                            quotePledgeAccepted
                              ? 'bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-700'
                              : quotePledgeError
                              ? 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-300 dark:border-rose-700'
                              : 'bg-amber-50/70 dark:bg-amber-950/25 border-amber-200 dark:border-amber-800/70'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                              <ShieldCheck
                                className={`w-4 h-4 shrink-0 ${
                                  quotePledgeAccepted
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : 'text-amber-600 dark:text-amber-400'
                                }`}
                              />
                              <span>التعهد بصحة ودقة الاقتباس *</span>
                            </span>
                            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded bg-white/90 dark:bg-slate-900/80 text-amber-800 dark:text-amber-300 border border-amber-200/80 dark:border-amber-800/60">
                              إلزامي
                            </span>
                          </div>

                          <p className="text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 leading-relaxed bg-white/90 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-700/80 rounded-xl p-3">
                            {effectiveQuotesPledgeText}
                          </p>

                          <label className="flex items-start gap-2.5 cursor-pointer select-none pt-0.5">
                            <input
                              type="checkbox"
                              checked={quotePledgeAccepted}
                              onChange={(e) => {
                                setQuotePledgeAccepted(e.target.checked);
                                if (quotePledgeError) setQuotePledgeError(null);
                                if (submitError) setSubmitError(null);
                              }}
                              className="mt-0.5 w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer shrink-0"
                            />
                            <span className="text-xs font-bold text-slate-800 dark:text-slate-200 leading-snug">
                              أقر وأوافق على هذا التعهد.
                            </span>
                          </label>

                          {quotePledgeError && (
                            <p className="text-[11px] text-rose-600 dark:text-rose-400 font-bold flex items-center gap-1">
                              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                              <span>{quotePledgeError}</span>
                            </p>
                          )}
                        </div>
                      )}

                      {effectiveQuotesNoticeVisible && effectiveQuotesNoticeText && (
                        <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-2xl px-4 py-3 text-xs sm:text-sm text-slate-700 dark:text-slate-200 flex items-start gap-2.5 leading-relaxed">
                          <Info className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                          <span className="font-semibold">{effectiveQuotesNoticeText}</span>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="pt-2 flex justify-end border-t border-stone-100 dark:border-slate-800">
                    <button
                      type="submit"
                      disabled={submittingQuote || processingQuoteImage}
                      className="bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-bold px-6 py-2.5 rounded-xl transition inline-flex items-center justify-center gap-2 cursor-pointer min-h-[44px] w-full sm:w-auto"
                    >
                      <Send className="w-4 h-4" />
                      <span>{submittingQuote ? 'جاري الإرسال...' : 'إرسال الاقتباس للإدارة'}</span>
                    </button>
                  </div>
                </form>
              )}
            </>
          )}
        </main>
      </div>
    );
  }

  return (
    <div
      className="app-page-bg min-h-dvh bg-stone-50/70 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col"
      dir="rtl"
    >
      {/* Top Bar Contract (Clean 3-Zone Header) */}
      <header className="site-header bg-white dark:bg-slate-900 border-b border-stone-200/90 dark:border-slate-800 sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-2.5 sm:py-3 flex items-center justify-between gap-2 sm:gap-8">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <img
              src="/logo.png"
              alt="شعار مكتبة ثانوية الفيصل"
              width={40}
              height={40}
              className="w-8 h-8 sm:w-10 sm:h-10 object-contain rounded-xl bg-white p-0.5 border border-stone-200 shrink-0"
            />
            <span className="site-header-title site-brand-title text-sm sm:text-lg font-bold text-slate-900 dark:text-slate-100 truncate">
              مجلة الفيصل
            </span>
          </div>

          <nav className="hidden md:flex items-center gap-6 text-sm font-semibold text-slate-600 dark:text-slate-300">
            <a
              href="#latest-issue"
              className="hover:text-slate-950 dark:hover:text-white transition whitespace-nowrap shrink-0"
            >
              الإصدار الحالي
            </a>
            <a
              href="#magazines-archive"
              className="hover:text-slate-950 dark:hover:text-white transition whitespace-nowrap shrink-0"
            >
              أرشيف الإصدارات
            </a>
            <button
              type="button"
              onClick={onBackToHome}
              className="hover:text-slate-950 dark:hover:text-white transition whitespace-nowrap shrink-0 cursor-pointer"
            >
              فهرس المكتبة
            </button>
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {effectiveQuotesEnabled && (
              <button
                type="button"
                onClick={handleOpenSubmitQuote}
                className="bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-bold px-2.5 sm:px-4 py-2 rounded-xl transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 min-h-[40px]"
              >
                <Quote className="w-4 h-4 shrink-0" />
                <span className="hidden xs:inline">تسجيل اقتباس</span>
                <span className="xs:hidden">اقتباس</span>
              </button>
            )}
            <button
              type="button"
              onClick={onBackToHome}
              className="site-header-action-btn bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 text-white text-xs sm:text-sm font-bold px-2.5 sm:px-4 py-2 rounded-xl transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 min-h-[40px]"
            >
              <ArrowRight className="w-4 h-4 shrink-0" />
              <span className="hidden xs:inline">فهرس المكتبة</span>
              <span className="xs:hidden">الفهرس</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-3.5 sm:px-6 lg:px-8 py-5 sm:py-10 space-y-8 sm:space-y-12">
        {/* Editorial Masthead */}
        <section className="border-b border-stone-200 dark:border-slate-800 pb-6 sm:pb-8">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div className="space-y-2 max-w-3xl">
              <div className="text-xs font-semibold text-stone-500 dark:text-slate-400 flex items-center gap-2 tabular-nums">
                <span>النشرة الثقافية الأسبوعية</span>
                <span aria-hidden="true">·</span>
                <span>مكتبة ثانوية الفيصل</span>
                {magazines.length > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{magazines.length} إصدار في الأرشيف</span>
                  </>
                )}
              </div>
              <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 dark:text-slate-50 tracking-tight [text-wrap:balance]">
                مجلة الفيصل الأسبوعية
              </h1>
              <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed max-w-2xl">
                إصدار أسبوعي ثقافي ومعرفي من إعداد وإشراف مكتبة ثانوية الفيصل؛ تصفح الإصدار الأحدث واقرأ الإصدارات السابقة مباشرة أو حمّلها بصيغة PDF.
              </p>
            </div>

            <div className="flex items-center gap-2.5 flex-wrap">
              {effectiveQuotesEnabled && (
                <button
                  type="button"
                  onClick={handleOpenSubmitQuote}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold px-4 py-2.5 rounded-xl transition inline-flex items-center gap-2 whitespace-nowrap shrink-0 min-h-[42px] cursor-pointer"
                >
                  <Quote className="w-4 h-4" />
                  <span>تسجيل اقتباس</span>
                </button>
              )}
              {activeIssue && (
                <>
                  <a
                    href={`/api/magazines/${activeIssue.id}/pdf?download=1`}
                    className="bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-bold px-4 py-2.5 rounded-xl transition inline-flex items-center gap-2 whitespace-nowrap shrink-0 min-h-[42px]"
                  >
                    <Download className="w-4 h-4" />
                    <span>تحميل الإصدار (PDF)</span>
                  </a>
                  <a
                    href={`/api/magazines/${activeIssue.id}/pdf`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="bg-white dark:bg-slate-900 hover:bg-stone-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 border border-stone-300 dark:border-slate-700 text-xs sm:text-sm font-bold px-4 py-2.5 rounded-xl transition inline-flex items-center gap-2 whitespace-nowrap shrink-0 min-h-[42px]"
                  >
                    <ExternalLink className="w-4 h-4" />
                    <span>فتح في نافذة مستقلة</span>
                  </a>
                </>
              )}
            </div>
          </div>
        </section>

        {/* Loading State */}
        {loading && (
          <section className="space-y-6" aria-label="جاري تحميل المجلة">
            <div className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-2xl p-6 space-y-4 animate-pulse">
              <div className="h-4 w-48 bg-stone-200 dark:bg-slate-800 rounded"></div>
              <div className="h-8 w-2/3 bg-stone-200 dark:bg-slate-800 rounded"></div>
              <div className="h-[460px] w-full bg-stone-100 dark:bg-slate-800/70 rounded-xl"></div>
            </div>
          </section>
        )}

        {/* Error State */}
        {!loading && errorMsg && (
          <section className="bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900/60 rounded-2xl p-8 text-center space-y-4">
            <p className="text-sm font-bold text-rose-700 dark:text-rose-400">{errorMsg}</p>
            <button
              type="button"
              onClick={loadMagazines}
              className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold px-4 py-2 rounded-xl inline-flex items-center gap-2 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>إعادة المحاولة</span>
            </button>
          </section>
        )}

        {/* Empty State */}
        {!loading && !errorMsg && magazines.length === 0 && (
          <section className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-3xl p-10 sm:p-14 text-center space-y-4">
            <div className="w-16 h-16 rounded-2xl bg-stone-100 dark:bg-slate-800 border border-stone-200 dark:border-slate-700 flex items-center justify-center mx-auto text-stone-500 dark:text-slate-400">
              <Newspaper className="w-8 h-8" />
            </div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
              لا توجد إصدارات منشورة حالياً
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              بمجرد قيام مسؤول المكتبة برفع الإصدار الأسبوعي الأول من مجلة الفيصل، سيظهر هنا للقراءة المباشرة والتحميل.
            </p>
          </section>
        )}

        {/* Tier 1: Featured Latest / Selected Issue + Embedded PDF Reader */}
        {!loading && !errorMsg && activeIssue && (
          <section id="latest-issue" className="space-y-5">
            <div className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs">
              {/* Issue Editorial Details Bar */}
              <div className="p-5 sm:p-7 border-b border-stone-200/80 dark:border-slate-800 flex flex-col lg:flex-row lg:items-start justify-between gap-5">
                <div className="space-y-2.5 min-w-0">
                  <div className="text-xs font-semibold text-stone-500 dark:text-slate-400 flex flex-wrap items-center gap-2 tabular-nums">
                    {latestIssue && activeIssue.id === latestIssue.id && (
                      <>
                        <span className="text-blue-700 dark:text-blue-400 font-bold inline-flex items-center gap-1">
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>الإصدار الأحدث</span>
                        </span>
                        <span aria-hidden="true">·</span>
                      </>
                    )}
                    <span>الإصدار {activeIssue.issue_number}</span>
                    <span aria-hidden="true">·</span>
                    <span>تاريخ الإصدار: {formatArabicDate(activeIssue.issue_date)}</span>
                    {(activeIssue.hijri_date || formatHijriDate(activeIssue.issue_date)) && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{activeIssue.hijri_date || formatHijriDate(activeIssue.issue_date)}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span>{formatBytesToArabic(activeIssue.file_size)}</span>
                  </div>

                  <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-slate-50 leading-snug [text-wrap:balance]">
                    {activeIssue.title}
                  </h2>

                  {activeIssue.topic && (
                    <p className="text-sm font-semibold text-blue-700 dark:text-blue-400">
                      محور الإصدار: {activeIssue.topic}
                    </p>
                  )}

                  {activeIssue.summary && (
                    <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-3xl">
                      {activeIssue.summary}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setIsFullscreenReader((v) => !v)}
                    className="bg-stone-100 dark:bg-slate-800 hover:bg-stone-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-stone-200 dark:border-slate-700 text-xs font-bold px-3.5 py-2 rounded-xl transition inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap min-h-[40px]"
                  >
                    {isFullscreenReader ? (
                      <>
                        <Minimize2 className="w-4 h-4" />
                        <span>تصغير القارئ</span>
                      </>
                    ) : (
                      <>
                        <Maximize2 className="w-4 h-4" />
                        <span>توسيع القارئ</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Embedded PDF Viewer */}
              <div
                className={
                  isFullscreenReader
                    ? 'fixed inset-0 z-50 bg-slate-950/95 p-3 sm:p-5 flex flex-col gap-3'
                    : 'bg-stone-100 dark:bg-slate-950 p-2 sm:p-4'
                }
              >
                {isFullscreenReader && (
                  <div className="flex items-center justify-between gap-2 sm:gap-3 text-white px-1 sm:px-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-xs sm:text-sm font-bold truncate">{activeIssue.title}</p>
                      <p className="text-[11px] sm:text-xs text-slate-300 tabular-nums truncate">
                        الإصدار {activeIssue.issue_number} · {formatArabicDate(activeIssue.issue_date)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                      <a
                        href={`/api/magazines/${activeIssue.id}/pdf?download=1`}
                        className="bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold min-h-[40px] px-3 sm:px-3.5 py-2 rounded-xl inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <Download className="w-4 h-4" />
                        <span>تحميل</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => setIsFullscreenReader(false)}
                        className="bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold min-h-[40px] px-3 sm:px-3.5 py-2 rounded-xl inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <X className="w-4 h-4" />
                        <span className="hidden sm:inline">إغلاق ملء الشاشة</span>
                        <span className="sm:hidden">إغلاق</span>
                      </button>
                    </div>
                  </div>
                )}

                <iframe
                  key={activeIssue.id}
                  title={`قارئ مجلة الفيصل - ${activeIssue.title}`}
                  src={`/api/magazines/${activeIssue.id}/pdf#view=FitH`}
                  className={
                    isFullscreenReader
                      ? 'flex-1 w-full rounded-xl bg-white border border-slate-700'
                      : 'w-full h-[54dvh] sm:h-[76vh] min-h-[340px] sm:min-h-[460px] rounded-xl bg-white border border-stone-200 dark:border-slate-800'
                  }
                />

                {/* Mobile & fallback quick bar */}
                {!isFullscreenReader && (
                  <div className="mt-2.5 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 px-1 sm:px-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="truncate max-w-full text-center sm:text-right">
                      الملف: <strong className="text-slate-700 dark:text-slate-200">{activeIssue.file_name}</strong>
                    </span>
                    <div className="flex items-center justify-center sm:justify-end gap-2 shrink-0">
                      <a
                        href={`/api/magazines/${activeIssue.id}/pdf`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="w-full sm:w-auto justify-center min-h-[40px] sm:min-h-0 px-3 py-2 sm:p-0 rounded-xl sm:rounded-none bg-blue-50 dark:bg-blue-950/40 sm:bg-transparent border border-blue-200 dark:border-blue-800 sm:border-0 text-blue-700 dark:text-blue-400 hover:underline font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                        <span>فتح مباشر على الجوال (PDF)</span>
                      </a>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </section>
        )}

        {/* Tier 2 & 3: Past Issues Archive */}
        {!loading && !errorMsg && magazines.length > 0 && (
          <section id="magazines-archive" className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-stone-200 dark:border-slate-800 pb-4">
              <div>
                <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100">
                  أرشيف الإصدارات الأسبوعية
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                  اختر أي إصدار لتشغيله في العارض المدمج أو تحميل نسخة PDF مباشرة.
                </p>
              </div>

              <div className="relative w-full sm:w-80">
                <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="ابحث برقم الإصدار، العنوان، أو التاريخ..."
                  className="w-full bg-white dark:bg-slate-900 border border-stone-300 dark:border-slate-700 rounded-xl pr-10 pl-9 py-2.5 text-xs sm:text-sm text-slate-900 dark:text-slate-100 outline-none focus:border-blue-500"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
                    title="مسح البحث"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            {filteredArchive.length === 0 ? (
              <div className="bg-white dark:bg-slate-900 border border-stone-200 dark:border-slate-800 rounded-2xl p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                لم يتم العثور على إصدارات مطابقة لبحثك "{searchQuery}".
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredArchive.map((issue) => {
                  const isCurrent = activeIssue?.id === issue.id;
                  const isNewest = latestIssue?.id === issue.id;
                  return (
                    <article
                      key={issue.id}
                      className={`bg-white dark:bg-slate-900 border rounded-2xl p-5 flex flex-col justify-between gap-4 transition ${
                        isCurrent
                          ? 'border-blue-600 dark:border-blue-500 ring-2 ring-blue-100 dark:ring-blue-900/40'
                          : 'border-stone-200 dark:border-slate-800 hover:border-stone-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <div className="space-y-2.5">
                        <div className="text-xs text-stone-500 dark:text-slate-400 flex items-center flex-wrap gap-1.5 tabular-nums">
                          {isNewest && (
                            <>
                              <span className="text-blue-700 dark:text-blue-400 font-bold">الأحدث</span>
                              <span aria-hidden="true">·</span>
                            </>
                          )}
                          <span>الإصدار {issue.issue_number}</span>
                          <span aria-hidden="true">·</span>
                          <span>{formatArabicDate(issue.issue_date)}</span>
                          {(issue.hijri_date || formatHijriDate(issue.issue_date)) && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>{issue.hijri_date || formatHijriDate(issue.issue_date)}</span>
                            </>
                          )}
                        </div>

                        <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 leading-snug">
                          {issue.title}
                        </h3>

                        {issue.topic && (
                          <p className="text-xs font-semibold text-blue-700 dark:text-blue-400">
                            {issue.topic}
                          </p>
                        )}

                        {issue.summary && (
                          <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">
                            {issue.summary}
                          </p>
                        )}
                      </div>

                      <div className="pt-3 border-t border-stone-100 dark:border-slate-800 flex items-center justify-end gap-2">
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleSelectIssue(issue.id)}
                            className={`text-xs font-bold px-3 py-1.5 rounded-lg transition cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap ${
                              isCurrent
                                ? 'bg-blue-600 text-white'
                                : 'bg-stone-100 dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200'
                            }`}
                          >
                            <FileText className="w-3.5 h-3.5" />
                            <span>{isCurrent ? 'مفتوح الآن' : 'قراءة الإصدار'}</span>
                          </button>

                          <a
                            href={`/api/magazines/${issue.id}/pdf?download=1`}
                            title="تحميل PDF"
                            className="p-2 rounded-lg border border-stone-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-stone-100 dark:hover:bg-slate-800 transition inline-flex items-center justify-center"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </a>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
};
