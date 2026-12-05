import React, { useState, useEffect, useMemo } from 'react';
import {
  ArrowRight,
  BookOpen,
  Download,
  ExternalLink,
  FileText,
  Lock,
  Maximize2,
  Minimize2,
  Newspaper,
  Search,
  Sparkles,
  X,
  RefreshCw,
} from 'lucide-react';
import { MagazineIssue } from '../types';

interface MagazinesPortalPageProps {
  isEnabled: boolean;
  onBackToHome: () => void;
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
    const dt = new Date(`${dateStr}T00:00:00`);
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

export const MagazinesPortalPage: React.FC<MagazinesPortalPageProps> = ({
  isEnabled,
  onBackToHome,
}) => {
  const [magazines, setMagazines] = useState<MagazineIssue[]>([]);
  const [loading, setLoading] = useState(true);
  const [serverDisabled, setServerDisabled] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [selectedIssueId, setSelectedIssueId] = useState<number | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [isFullscreenReader, setIsFullscreenReader] = useState(false);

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
        setSelectedIssueId((prev) =>
          prev && list.some((m) => m.id === prev) ? prev : list[0].id
        );
      } else {
        setSelectedIssueId(null);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || 'حدث خطأ أثناء تحميل المجلة');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMagazines();
  }, [isEnabled]);

  useEffect(() => {
    if (isEnabled && !serverDisabled) {
      document.title = 'مجلة الفيصل الأسبوعية · مكتبة ثانوية الفيصل';
    } else {
      document.title = 'مكتبة ثانوية الفيصل';
    }
  }, [isEnabled, serverDisabled]);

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

  // Strictly blocked state when disabled by Super Admin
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
                تم تعطيل صفحة مجلة الفيصل الأسبوعية مؤقتاً، ولن يمكن الوصول إلى الإصدارات أو تصفحها حتى يتم إعادة تفعيلها.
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

  return (
    <div
      className="app-page-bg min-h-dvh bg-stone-50/70 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col"
      dir="rtl"
    >
      {/* Top Bar Contract (Clean 3-Zone Header) */}
      <header className="site-header bg-white dark:bg-slate-900 border-b border-stone-200/90 dark:border-slate-800 sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex items-center justify-between gap-4 sm:gap-8">
          <div className="flex items-center gap-3 min-w-0 shrink-0">
            <img
              src="/logo.png"
              alt="شعار مكتبة ثانوية الفيصل"
              width={40}
              height={40}
              className="w-9 h-9 sm:w-10 sm:h-10 object-contain rounded-xl bg-white p-0.5 border border-stone-200 shrink-0"
            />
            <span className="site-header-title site-brand-title text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 whitespace-nowrap">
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

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onBackToHome}
              className="site-header-action-btn bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-700 text-white text-xs sm:text-sm font-bold px-3.5 sm:px-4 py-2 rounded-xl transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 min-h-[40px]"
            >
              <ArrowRight className="w-4 h-4" />
              <span>فهرس المكتبة</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 space-y-12">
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

            {activeIssue && (
              <div className="flex items-center gap-2.5 flex-wrap">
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
              </div>
            )}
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
                  <div className="flex items-center justify-between gap-3 text-white px-2">
                    <div className="min-w-0">
                      <p className="text-sm font-bold truncate">{activeIssue.title}</p>
                      <p className="text-xs text-slate-300 tabular-nums">
                        الإصدار {activeIssue.issue_number} · {formatArabicDate(activeIssue.issue_date)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <a
                        href={`/api/magazines/${activeIssue.id}/pdf?download=1`}
                        className="bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold px-3.5 py-2 rounded-xl inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        <Download className="w-4 h-4" />
                        <span>تحميل</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => setIsFullscreenReader(false)}
                        className="bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold px-3.5 py-2 rounded-xl inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                      >
                        <X className="w-4 h-4" />
                        <span>إغلاق ملء الشاشة</span>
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
                      : 'w-full h-[64vh] sm:h-[76vh] min-h-[460px] rounded-xl bg-white border border-stone-200 dark:border-slate-800'
                  }
                />

                {/* Mobile & fallback quick bar */}
                {!isFullscreenReader && (
                  <div className="mt-2.5 flex flex-col sm:flex-row items-center justify-between gap-2 px-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="truncate max-w-full">
                      الملف: <strong className="text-slate-700 dark:text-slate-200">{activeIssue.file_name}</strong>
                    </span>
                    <div className="flex items-center gap-3 shrink-0">
                      <a
                        href={`/api/magazines/${activeIssue.id}/pdf`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-blue-700 dark:text-blue-400 hover:underline font-bold inline-flex items-center gap-1 whitespace-nowrap"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>فتح مباشر إذا لم يظهر العارض على الجوال</span>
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
