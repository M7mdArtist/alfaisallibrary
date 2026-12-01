import React from 'react';
import { WifiOff, CheckCircle2, CloudDownload } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { getOfflineCatalogMeta } from '../utils/offlineCatalogStorage';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  const meta = getOfflineCatalogMeta();

  if (isOnline) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-4 right-4 sm:right-auto sm:max-w-md z-50 bg-slate-900/95 backdrop-blur-md text-white p-3.5 rounded-2xl shadow-2xl border border-amber-500/40 flex items-center justify-between gap-3 animate-in slide-in-from-bottom duration-300"
    >
      <div className="flex items-center gap-3 text-right">
        <div className="w-9 h-9 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center shrink-0 border border-amber-500/30">
          <WifiOff className="w-5 h-5 animate-pulse" />
        </div>
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-amber-300">أنت الآن بدون اتصال بالإنترنت</span>
            <span className="text-[10px] bg-amber-500/30 text-amber-200 px-2 py-0.5 rounded-full border border-amber-500/40 font-mono">
              Offline
            </span>
          </div>
          <p className="text-[11px] text-slate-300 mt-0.5 leading-snug">
            {meta.isAvailable
              ? `محرك البحث يعمل بكامل كفاءته من الذاكرة المحلية (${meta.booksCount} كتاب محفوظ على هذا الجهاز).`
              : 'يمكنك تصفح الصفحات المحفوظة مؤقتاً على جهازك.'}
          </p>
        </div>
      </div>
    </div>
  );
};
