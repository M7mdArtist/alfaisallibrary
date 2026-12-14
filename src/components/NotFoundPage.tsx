import React from 'react';
import { BookOpen, Newspaper, ArrowRight, Compass } from 'lucide-react';

interface NotFoundPageProps {
  requestedPath: string;
  libraryName?: string;
  magazinesEnabled?: boolean;
  onGoHome: () => void;
  onGoMagazines: () => void;
}

export const NotFoundPage: React.FC<NotFoundPageProps> = ({
  requestedPath,
  libraryName = 'مكتبة ثانوية الفيصل',
  magazinesEnabled = true,
  onGoHome,
  onGoMagazines,
}) => {
  const handleGoBack = () => {
    if (window.history.length > 1) {
      window.history.back();
    } else {
      onGoHome();
    }
  };

  return (
    <main className="flex-1 flex items-center justify-center px-4 py-12 sm:py-20">
      <div className="max-w-2xl w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 sm:p-10 shadow-xs text-center space-y-6">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] font-bold text-slate-600 dark:text-slate-300">
          <Compass className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
          <span>{libraryName}</span>
        </div>

        <div className="space-y-2">
          <p
            dir="ltr"
            className="text-5xl sm:text-6xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100 tabular-nums font-mono"
          >
            404
          </p>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-slate-100">
            عذراً، الصفحة المطلوبة غير موجودة
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
            ربما تم نقل هذا الرابط أو كتابة عنوان الصفحة بشكل غير صحيح. يمكنك المتابعة إلى الفهرس المدرسي أو أرشيف المجلة.
          </p>
        </div>

        {requestedPath && requestedPath !== '/' && (
          <div className="inline-flex items-center gap-2 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 px-3.5 py-1.5 rounded-xl text-[11px] text-slate-500 dark:text-slate-400 max-w-full overflow-hidden">
            <span className="shrink-0 font-semibold">المسار المطلوب:</span>
            <code dir="ltr" className="font-mono text-slate-700 dark:text-slate-200 truncate">
              {requestedPath}
            </code>
          </div>
        )}

        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={onGoHome}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-bold px-5 py-2.5 rounded-xl transition cursor-pointer shadow-2xs"
          >
            <BookOpen className="w-4 h-4" />
            <span>الانتقال إلى فهرس الكتب</span>
          </button>

          {magazinesEnabled && (
            <button
              type="button"
              onClick={onGoMagazines}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-bold px-5 py-2.5 rounded-xl transition cursor-pointer"
            >
              <Newspaper className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>مجلة الفيصل الأسبوعية</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleGoBack}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white text-xs font-bold px-4 py-2.5 rounded-xl transition cursor-pointer"
          >
            <ArrowRight className="w-4 h-4" />
            <span>رجوع</span>
          </button>
        </div>
      </div>
    </main>
  );
};
