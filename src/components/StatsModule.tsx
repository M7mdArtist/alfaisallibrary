import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Layers,
  Clock,
  AlertTriangle,
  Users,
  TrendingUp,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { DashboardStats, Category, Book, LibraryRecalculationResult } from '../types';

interface StatsModuleProps {
  stats: DashboardStats | null;
  categories: Category[];
  books: Book[];
  onRecalculateLibrary?: () => Promise<Partial<LibraryRecalculationResult> | null>;
}

export const StatsModule: React.FC<StatsModuleProps> = ({
  stats,
  categories,
  books,
  onRecalculateLibrary,
}) => {
  const [isRecalculating, setIsRecalculating] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const { unlinkedBooks, sampleUnlinkedNames, sortedCategories } = useMemo(() => {
    const validCatIds = new Set(categories.map((c) => c.id));
    const unlinked = books.filter(
      (b) => b.category_id === undefined || b.category_id === null || !validCatIds.has(b.category_id)
    );
    const nameSet = new Set<string>();
    for (const b of unlinked) {
      const n = (b.category_name || '').trim();
      if (n && n !== 'غير محدد' && n !== 'عام') {
        nameSet.add(n);
      }
    }
    const countsById = new Map<number, number>();
    for (const b of books) {
      if (b.category_id && validCatIds.has(b.category_id)) {
        countsById.set(b.category_id, (countsById.get(b.category_id) || 0) + 1);
      }
    }
    const sorted = [...categories].sort(
      (a, b) => (countsById.get(b.id) || 0) - (countsById.get(a.id) || 0)
    );
    return {
      unlinkedBooks: unlinked,
      sampleUnlinkedNames: Array.from(nameSet).slice(0, 4),
      sortedCategories: sorted,
    };
  }, [books, categories]);

  if (!stats) {
    return <div className="p-8 text-center text-slate-400 dark:text-slate-500">جاري تحميل الإحصائيات...</div>;
  }

  const handleRecalculate = async () => {
    if (!onRecalculateLibrary || isRecalculating) return;
    setIsRecalculating(true);
    setFeedback(null);
    try {
      const res = await onRecalculateLibrary();
      if (!res || res.success === false) {
        setFeedback({
          type: 'error',
          text: res?.error || 'تعذر إعادة حساب الأقسام والإحصائيات.',
        });
        return;
      }
      const parts: string[] = [];
      if ((res.createdCategories || 0) > 0) parts.push(`إنشاء/استعادة ${res.createdCategories} قسم`);
      if ((res.mergedCategories || 0) > 0) parts.push(`دمج ${res.mergedCategories} قسم مكرر`);
      if ((res.repairedBooks || 0) > 0) parts.push(`ربط ${res.repairedBooks} كتاب بأقسامها`);
      if ((res.repairedCopies || 0) > 0) parts.push(`تصحيح ${res.repairedCopies} رصيد نسخ`);
      const detailsText =
        parts.length > 0
          ? ` (${parts.join('، ')})`
          : ' — جميع الأقسام والإحصائيات متطابقة ومحدثة.';
      setFeedback({
        type: 'success',
        text: `تمت إعادة حساب ${res.totalCategories ?? categories.length} قسم و${res.totalBooks ?? books.length} كتاب بنجاح${detailsText}`,
      });
    } catch (err: any) {
      setFeedback({
        type: 'error',
        text: err?.message || 'حدث خطأ أثناء إعادة حساب الأقسام والإحصائيات.',
      });
    } finally {
      setIsRecalculating(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-6 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-blue-600 dark:text-blue-400 mb-1">
            <BarChart3 className="w-5 h-5" />
            <span className="text-xs font-bold uppercase tracking-wider">مؤشرات الأداء المكتبي (Koha Reports)</span>
          </div>
          <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100">إحصائيات وحركة المكتبة المدرسية</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
            نظرة شاملة على النشاط القرائي للطلاب، حجم المقتنيات، ومعدلات الإعارة والتداول.
          </p>
        </div>

        {onRecalculateLibrary && (
          <button
            type="button"
            onClick={handleRecalculate}
            disabled={isRecalculating}
            className="bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-bold px-4 py-2.5 rounded-xl shadow-sm transition flex items-center justify-center gap-2 cursor-pointer shrink-0 w-full sm:w-auto"
          >
            <RefreshCw className={`w-4 h-4 ${isRecalculating ? 'animate-spin' : ''}`} />
            <span>{isRecalculating ? 'جاري إعادة الحساب...' : 'إعادة حساب الأقسام والإحصائيات'}</span>
          </button>
        )}
      </div>

      {/* Recalculation Feedback Banner */}
      {feedback && (
        <div
          className={`p-3.5 rounded-2xl text-xs font-semibold flex items-center gap-2.5 border ${
            feedback.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200 border-emerald-200 dark:border-emerald-800'
              : 'bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200 border-rose-200 dark:border-rose-800'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Unlinked / Missing Category Alert */}
      {unlinkedBooks.length > 0 && (
        <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
            <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">
                يوجد {unlinkedBooks.length} كتاب غير ظاهر ضمن الأقسام الحالية
                {sampleUnlinkedNames.length > 0 ? ` (مثل: ${sampleUnlinkedNames.join('، ')})` : ''}.
              </p>
              <p className="text-[11px] text-amber-700 dark:text-amber-300 mt-0.5">
                اضغط على زر "إعادة حساب الأقسام والإحصائيات" لمزامنة أسماء الأقسام واستعادة التصنيفات المفقودة تلقائياً.
              </p>
            </div>
          </div>
          {onRecalculateLibrary && (
            <button
              type="button"
              onClick={handleRecalculate}
              disabled={isRecalculating}
              className="bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white text-xs font-bold px-3.5 py-2 rounded-xl transition flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRecalculating ? 'animate-spin' : ''}`} />
              <span>مزامنة وإصلاح الآن</span>
            </button>
          )}
        </div>
      )}

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-sm space-y-2">
          <div className="flex items-center justify-between text-blue-600 dark:text-blue-400">
            <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">عناوين الكتب</span>
            <BookOpen className="w-4 h-4" />
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-slate-100">{stats.total_titles}</p>
          <p className="text-[11px] text-slate-400">عنوان فريد مسجل</p>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-sm space-y-2">
          <div className="flex items-center justify-between text-indigo-600 dark:text-indigo-400">
            <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">النسخ الإجمالية</span>
            <Layers className="w-4 h-4" />
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-slate-100">{stats.total_copies}</p>
          <p className="text-[11px] text-slate-400">نسخة فيزيائية على الرفوف</p>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-sm space-y-2">
          <div className="flex items-center justify-between text-emerald-600 dark:text-emerald-400">
            <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">إعارات نشطة</span>
            <Clock className="w-4 h-4" />
          </div>
          <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">{stats.active_loans}</p>
          <p className="text-[11px] text-slate-400">كتاب بحوزة الطلاب الآن</p>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-sm space-y-2">
          <div className="flex items-center justify-between text-rose-600 dark:text-rose-400">
            <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">كتب متأخرة</span>
            <AlertTriangle className="w-4 h-4" />
          </div>
          <p className="text-2xl font-bold text-rose-600 dark:text-rose-400">{stats.overdue_loans}</p>
          <p className="text-[11px] text-slate-400">تجاوزت تاريخ الإرجاع</p>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-sm space-y-2">
          <div className="flex items-center justify-between text-teal-600 dark:text-teal-400">
            <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">المستعيرون</span>
            <Users className="w-4 h-4" />
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-slate-100">{stats.total_patrons}</p>
          <p className="text-[11px] text-slate-400">طالب ومعلم مسجل</p>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-sm space-y-2">
          <div className="flex items-center justify-between text-amber-600 dark:text-amber-400">
            <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">معدل التداول</span>
            <TrendingUp className="w-4 h-4" />
          </div>
          <p className="text-2xl font-bold text-amber-600 dark:text-amber-400">
            {stats.total_copies > 0 ? `${Math.round((stats.active_loans / stats.total_copies) * 100)}%` : '0%'}
          </p>
          <p className="text-[11px] text-slate-400">نسبة الكتب المتداولة</p>
        </div>
      </div>

      {/* Category Breakdown */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-6 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Layers className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <span>توزيع المقتنيات وفق أقسام وتصنيفات الكتب ({sortedCategories.length})</span>
          </h3>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            إجمالي العناوين: {books.length} كتاب
          </span>
        </div>

        {sortedCategories.length === 0 && unlinkedBooks.length === 0 ? (
          <div className="bg-slate-50 dark:bg-slate-800/50 border border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-6 text-center text-xs text-slate-500 dark:text-slate-400">
            لم يقم المشرف بإضافة أقسام أو تصنيفات حتى الآن. يمكن للمشرف إنشاء وإدارة وتسمية الأقسام بحرية من شاشة فهرسة وإدخال الكتب.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {sortedCategories.map((cat) => {
              const catBooks = books.filter((b) => b.category_id === cat.id);
              const count = catBooks.length;
              const copiesCount = catBooks.reduce((sum, b) => sum + (Number(b.total_copies) || 1), 0);
              const percentage = books.length > 0 ? Math.round((count / books.length) * 100) : 0;

              return (
                <div
                  key={cat.id}
                  className="bg-slate-50 dark:bg-slate-800/60 rounded-xl p-3.5 border border-slate-200/80 dark:border-slate-700 space-y-2"
                >
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: cat.color || '#2563eb' }}></span>
                      <strong className="text-slate-800 dark:text-slate-100 truncate">{cat.name}</strong>
                    </div>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 shrink-0">{copiesCount} نسخة</span>
                  </div>

                  <div className="w-full bg-slate-200 dark:bg-slate-700 h-1.5 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: count === 0 ? '0%' : `${Math.max(percentage, 4)}%`,
                        backgroundColor: cat.color || '#2563eb',
                      }}
                    ></div>
                  </div>

                  <div className="flex justify-between text-[11px] text-slate-500 dark:text-slate-400">
                    <span>{count} كتاب</span>
                    <span>{percentage}% من المجموعة</span>
                  </div>
                </div>
              );
            })}

            {unlinkedBooks.length > 0 && (
              <div className="bg-amber-50/70 dark:bg-amber-950/30 rounded-xl p-3.5 border border-amber-200 dark:border-amber-800 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="w-2.5 h-2.5 rounded-full bg-amber-500 shrink-0"></span>
                    <strong className="text-amber-900 dark:text-amber-200 truncate">كتب غير مصنفة / بحاجة لربط</strong>
                  </div>
                </div>

                <div className="w-full bg-amber-200/70 dark:bg-amber-900/50 h-1.5 rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full bg-amber-500 transition-all duration-500"
                    style={{
                      width: `${Math.max(books.length > 0 ? Math.round((unlinkedBooks.length / books.length) * 100) : 0, 4)}%`,
                    }}
                  ></div>
                </div>

                <div className="flex justify-between text-[11px] text-amber-800 dark:text-amber-300">
                  <span>{unlinkedBooks.length} كتاب</span>
                  <span>{books.length > 0 ? Math.round((unlinkedBooks.length / books.length) * 100) : 0}% من المجموعة</span>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
