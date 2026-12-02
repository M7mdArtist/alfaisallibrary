import React from 'react';
import { BarChart3, BookOpen, Layers, Clock, AlertTriangle, Users, TrendingUp } from 'lucide-react';
import { DashboardStats, Category, Book } from '../types';

interface StatsModuleProps {
  stats: DashboardStats | null;
  categories: Category[];
  books: Book[];
}

export const StatsModule: React.FC<StatsModuleProps> = ({ stats, categories, books }) => {
  if (!stats) return <div className="p-8 text-center text-slate-400 dark:text-slate-500">جاري تحميل الإحصائيات...</div>;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-6 border border-slate-200 dark:border-slate-800 shadow-sm">
        <div className="flex items-center gap-2 text-blue-600 dark:text-blue-400 mb-1">
          <BarChart3 className="w-5 h-5" />
          <span className="text-xs font-bold uppercase tracking-wider">مؤشرات الأداء المكتبي (Koha Reports)</span>
        </div>
        <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100">إحصائيات وحركة المكتبة المدرسية</h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
          نظرة شاملة على النشاط القرائي للطلاب، حجم المقتنيات، ومعدلات الإعارة والتداول.
        </p>
      </div>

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
        <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
          <Layers className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          <span>توزيع المقتنيات وفق أقسام وتصنيفات الكتب</span>
        </h3>

        {categories.length === 0 ? (
          <div className="bg-slate-50 dark:bg-slate-800/50 border border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-6 text-center text-xs text-slate-500 dark:text-slate-400">
            لم يقم المشرف بإضافة أقسام أو تصنيفات حتى الآن. يمكن للمشرف إنشاء وإدارة وتسمية الأقسام بحرية من شاشة فهرسة وإدخال الكتب.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {categories.map((cat) => {
              const count = books.filter((b) => b.category_id === cat.id).length;
              const percentage = books.length > 0 ? Math.round((count / books.length) * 100) : 0;

              return (
                <div
                  key={cat.id}
                  className="bg-slate-50 dark:bg-slate-800/60 rounded-xl p-3.5 border border-slate-200/80 dark:border-slate-700 space-y-2"
                >
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: cat.color || '#2563eb' }}></span>
                      <strong className="text-slate-800 dark:text-slate-100">{cat.name}</strong>
                    </div>
                  </div>

                  <div className="w-full bg-slate-200 dark:bg-slate-700 h-1.5 rounded-full overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{
                        width: `${Math.max(percentage, 5)}%`,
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
          </div>
        )}
      </div>
    </div>
  );
};
