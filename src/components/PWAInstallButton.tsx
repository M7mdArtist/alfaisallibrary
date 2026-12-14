import React, { useState } from 'react';
import { Download, Smartphone, X, Check } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'full' | 'header';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'header' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [isInstalling, setIsInstalling] = useState(false);

  // If already running as an installed standalone PWA, hide
  if (isInstalled) {
    return null;
  }

  // Chromium / Android / Desktop flow
  if (isInstallable) {
    return (
      <button
        onClick={async () => {
          setIsInstalling(true);
          try {
            await install();
          } finally {
            setIsInstalling(false);
          }
        }}
        disabled={isInstalling}
        title="تثبيت مكتبة ثانوية الفيصل كتطبيق مستقل على هذا الجهاز للعمل بدون إنترنت"
        className={`inline-flex items-center gap-1.5 rounded-xl font-bold transition cursor-pointer shadow-xs ${
          variant === 'compact'
            ? 'px-2.5 py-1.5 text-xs bg-blue-600 hover:bg-blue-700 text-white'
            : variant === 'full'
            ? 'w-full justify-center px-4 py-2.5 text-xs bg-blue-600 hover:bg-blue-700 text-white'
            : 'site-header-action-btn px-3 py-1.5 text-xs bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 hover:border-slate-600'
        }`}
      >
        <Download className="w-3.5 h-3.5 text-blue-400 shrink-0" />
        <span className="sm:hidden">{isInstalling ? 'تثبيت...' : 'تثبيت'}</span>
        <span className="hidden sm:inline">{isInstalling ? 'جاري التثبيت...' : 'تثبيت التطبيق على الجهاز'}</span>
      </button>
    );
  }

  // iOS Safari flow
  if (isIOS) {
    return (
      <>
        <button
          onClick={() => setShowIOSGuide(true)}
          title="إضافة المكتبة إلى الشاشة الرئيسية للآيفون والآيباد"
          className={`inline-flex items-center gap-1.5 rounded-xl font-bold transition cursor-pointer min-h-[40px] sm:min-h-0 ${
            variant === 'compact'
              ? 'px-2.5 py-1.5 text-xs bg-slate-800 text-slate-200 hover:bg-slate-700 border border-slate-700'
              : variant === 'full'
              ? 'w-full justify-center px-4 py-2.5 text-xs bg-slate-800 text-slate-200 hover:bg-slate-700 border border-slate-700'
              : 'site-header-action-btn px-2.5 sm:px-3 py-1.5 text-xs bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700'
          }`}
        >
          <Smartphone className="w-3.5 h-3.5 text-blue-400 shrink-0" />
          <span className="sm:hidden">تثبيت</span>
          <span className="hidden sm:inline">تثبيت على الآيفون</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/70 backdrop-blur-xs p-0 sm:p-4 animate-in fade-in">
            <div className="w-full max-w-sm rounded-t-3xl sm:rounded-3xl bg-white dark:bg-slate-900 p-5 safe-bottom shadow-2xl border border-slate-200 dark:border-slate-800 text-right max-h-[90dvh] overflow-y-auto">
              <div className="sm:hidden w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto mb-3" />
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400 flex items-center justify-center">
                    <Smartphone className="w-4 h-4" />
                  </div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">تثبيت على iPhone / iPad</h3>
                </div>
                <button
                  onClick={() => setShowIOSGuide(false)}
                  className="w-10 h-10 sm:w-8 sm:h-8 rounded-full text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="py-4 space-y-3 text-xs text-slate-600 dark:text-slate-300">
                <p className="font-semibold text-slate-800 dark:text-slate-100">
                  لتشغيل المكتبة كتطبيق دائم يعمل بدون إنترنت على جهازك:
                </p>
                <div className="bg-slate-50 dark:bg-slate-800/70 p-3 rounded-2xl border border-slate-200/80 dark:border-slate-700 space-y-2">
                  <div className="flex items-start gap-2">
                    <span className="w-5 h-5 rounded-full bg-blue-600 text-white text-[11px] font-bold flex items-center justify-center shrink-0">1</span>
                    <span>اضغط على زر <strong>المشاركة (Share)</strong> في شريط متصفح سفاري بالأسفل.</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <span className="w-5 h-5 rounded-full bg-blue-600 text-white text-[11px] font-bold flex items-center justify-center shrink-0">2</span>
                    <span>مرر لأسفل واختر <strong>«إضافة إلى الصفحة الرئيسية» (Add to Home Screen)</strong>.</span>
                  </div>
                  <div className="flex items-start gap-2">
                    <span className="w-5 h-5 rounded-full bg-blue-600 text-white text-[11px] font-bold flex items-center justify-center shrink-0">3</span>
                    <span>اضغط على <strong>«إضافة» (Add)</strong> في الزاوية العلوية.</span>
                  </div>
                </div>
              </div>

              <button
                onClick={() => setShowIOSGuide(false)}
                className="w-full rounded-xl bg-blue-600 text-white py-2.5 text-xs font-bold hover:bg-blue-700 transition cursor-pointer"
              >
                فهمت ذلك
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};
