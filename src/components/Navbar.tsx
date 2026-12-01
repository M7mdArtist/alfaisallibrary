import React from 'react';
import { BookOpen, User, LogIn, LogOut, Server, BookCheck, Users, ShieldAlert, BarChart3, PlusCircle, ClipboardList } from 'lucide-react';
import { User as UserType, DatabaseStatus } from '../types';
import { PWAInstallButton } from './PWAInstallButton';

interface NavbarProps {
  activeTab: string;
  setActiveTab: (tab: any) => void;
  currentUser: UserType | null;
  onOpenAuth?: (mode: 'login' | 'register') => void;
  onOpenLogin?: () => void;
  onOpenRegister?: () => void;
  onLogout: () => void;
  dbStatus?: DatabaseStatus | null;
  dbMode?: string;
  overdueCount: number;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  setActiveTab,
  currentUser,
  onOpenAuth,
  onOpenLogin,
  onOpenRegister,
  onLogout,
  dbStatus,
  dbMode,
  overdueCount,
}) => {
  const isStaff = currentUser && (currentUser.role === 'admin' || currentUser.role === 'manager' || currentUser.role === 'librarian');

  const handleOpenAuth = (mode: 'login' | 'register') => {
    if (onOpenAuth) {
      onOpenAuth(mode);
    } else if (mode === 'login' && onOpenLogin) {
      onOpenLogin();
    } else if (mode === 'register' && onOpenRegister) {
      onOpenRegister();
    }
  };

  const isConnected = dbStatus?.is_connected || dbMode === 'mysql';
  const [isOnline, setIsOnline] = React.useState(typeof navigator !== 'undefined' ? navigator.onLine : true);

  React.useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return (
    <header className="bg-slate-900 text-white border-b border-slate-800 shadow-md sticky top-0 z-40">
      {/* Top Utility Bar */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-2.5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2.5 flex-wrap">
          <div
            id="badge-system-status"
            className="flex items-center gap-2 text-slate-200 bg-slate-800/90 px-3 py-1 rounded-full border border-slate-700/80 font-medium shadow-xs"
          >
            <span className={`w-2 h-2 rounded-full ${isOnline ? 'bg-emerald-400 ring-2 ring-emerald-400/20' : 'bg-rose-400 ring-2 ring-rose-400/20 animate-pulse'}`}></span>
            <span>{isOnline ? 'نظام كوها المكتبي المدرسي' : 'وضع عدم الاتصال (أوفلاين)'}</span>
          </div>

          {/* Visual Network / Database State Badge */}
          <div
            className={`flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
              !isOnline
                ? 'bg-rose-950/80 text-rose-300 border-rose-800'
                : isConnected
                ? 'bg-emerald-950/80 text-emerald-300 border-emerald-800'
                : 'bg-amber-950/80 text-amber-300 border-amber-800'
            }`}
            title={
              !isOnline
                ? 'لا يوجد اتصال بالإنترنت، يعمل النظام في وضع الطوارئ المحلي'
                : isConnected
                ? 'قاعدة البيانات متصلة بالكامل والشبكة نشطة'
                : 'يعمل النظام بنمط التخزين المحلي الآمن والسريع'
            }
          >
            <span className={`w-1.5 h-1.5 rounded-full ${!isOnline ? 'bg-rose-400' : isConnected ? 'bg-emerald-400' : 'bg-amber-400'}`}></span>
            <span>
              {!isOnline
                ? 'انقطاع الشبكة (طوارئ)'
                : isConnected
                ? 'الشبكة والبيانات نشطة'
                : 'التخزين المحلي الآمن'}
            </span>
          </div>

          <button
            id="btn-vps-status"
            onClick={() => setActiveTab('vps')}
            className="flex items-center gap-2 px-3 py-1 rounded-full transition border font-medium bg-slate-800/90 text-slate-200 border-slate-700/80 hover:bg-slate-700/90 hover:border-slate-600 shadow-xs"
          >
            <Server className={`w-3.5 h-3.5 ${isConnected ? 'text-emerald-400' : 'text-sky-400'}`} />
            <span>
              {isConnected
                ? `MySQL متصل (${dbStatus?.host || 'VPS'})`
                : 'MySQL جاهز للـ VPS'}
            </span>
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-700/90 text-slate-300">
              {isConnected ? 'نشط' : 'إعداد'}
            </span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          {currentUser ? (
            <div className="flex items-center gap-3">
              <PWAInstallButton variant="header" />
              <div className="flex items-center gap-2 bg-slate-800 px-3 py-1 rounded-lg border border-slate-700">
                <div className="w-6 h-6 rounded-full bg-blue-600 flex items-center justify-center text-xs font-bold text-white">
                  {currentUser.full_name.charAt(0)}
                </div>
                <div className="text-right">
                  <p className="font-semibold text-slate-200">{currentUser.full_name}</p>
                  <p className="text-[10px] text-slate-400">
                    {currentUser.is_search_only || currentUser.role === 'search_only'
                      ? '🔍 حساب بحث فقط'
                      : currentUser.role === 'admin'
                      ? 'مشرف عام'
                      : currentUser.role === 'manager'
                      ? 'مسؤول المكتبة'
                      : currentUser.role === 'librarian'
                      ? 'مسؤول الإعارة'
                      : currentUser.role === 'teacher'
                      ? 'معلم'
                      : 'طالب مستعير'}
                  </p>
                </div>
              </div>
              <button
                id="btn-logout"
                onClick={onLogout}
                className="flex items-center gap-1 text-slate-400 hover:text-rose-300 transition px-2 py-1"
                title="تسجيل الخروج"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>خروج</span>
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <button
                id="btn-nav-register"
                onClick={() => handleOpenAuth('register')}
                className="flex items-center gap-1.5 bg-blue-600 hover:bg-blue-500 text-white px-3.5 py-1 rounded-full font-medium transition text-xs shadow-xs"
              >
                <User className="w-3.5 h-3.5" />
                <span>تسجيل مستعير جديد</span>
              </button>
              <button
                id="btn-nav-login"
                onClick={() => handleOpenAuth('login')}
                className="flex items-center gap-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 px-3.5 py-1 rounded-full border border-slate-700 transition text-xs shadow-xs"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>تسجيل الدخول</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Main Nav Header */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex flex-wrap items-center justify-between gap-4">
        <div
          onClick={() => setActiveTab('catalog')}
          className="flex items-center gap-3 cursor-pointer select-none"
        >
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-600 flex items-center justify-center shadow-lg shadow-blue-500/20 text-white">
            <BookOpen className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-white tracking-tight flex items-center gap-2">
              <span>مكتبة ثانوية الرياض النموذجية</span>
              <span className="text-[10px] bg-blue-500/20 text-blue-300 font-mono px-1.5 py-0.5 rounded border border-blue-400/30">
                KOHA-ILS
              </span>
            </h1>
            <p className="text-xs text-slate-400">الفهرس الآلي الموحد ونظام تتبع الإعارة المدرسية</p>
          </div>
        </div>

        {/* Navigation Tabs */}
        <nav className="flex items-center gap-1 overflow-x-auto pb-1 sm:pb-0 scrollbar-none text-sm">
          <button
            id="tab-catalog"
            onClick={() => setActiveTab('catalog')}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg font-medium transition whitespace-nowrap ${
              activeTab === 'catalog'
                ? 'bg-blue-600 text-white shadow-md'
                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <BookOpen className="w-4 h-4" />
            <span>فهرس الكتب</span>
          </button>

          {isStaff && (
            <>
              <button
                id="tab-circulation"
                onClick={() => setActiveTab('circulation')}
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg font-medium transition whitespace-nowrap ${
                  activeTab === 'circulation'
                    ? 'bg-blue-600 text-white shadow-md'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <BookCheck className="w-4 h-4" />
                <span>مكتب الإعارة</span>
              </button>

              <button
                id="tab-cataloging"
                onClick={() => setActiveTab('cataloging')}
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg font-medium transition whitespace-nowrap ${
                  activeTab === 'cataloging'
                    ? 'bg-blue-600 text-white shadow-md'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <PlusCircle className="w-4 h-4" />
                <span>فهرسة كتاب جديد</span>
              </button>

              <button
                id="tab-patrons"
                onClick={() => setActiveTab('patrons')}
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg font-medium transition whitespace-nowrap ${
                  activeTab === 'patrons'
                    ? 'bg-blue-600 text-white shadow-md'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Users className="w-4 h-4" />
                <span>المستعيرون</span>
              </button>

              <button
                id="tab-overdue"
                onClick={() => setActiveTab('overdue')}
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg font-medium transition whitespace-nowrap relative ${
                  activeTab === 'overdue'
                    ? 'bg-blue-600 text-white shadow-md'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <ShieldAlert className="w-4 h-4 text-amber-400" />
                <span>المتأخرات</span>
                {overdueCount > 0 && (
                  <span className="bg-rose-500 text-white text-[10px] font-bold px-1.5 py-0.2 rounded-full">
                    {overdueCount}
                  </span>
                )}
              </button>

              <button
                id="tab-stats"
                onClick={() => setActiveTab('stats')}
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg font-medium transition whitespace-nowrap ${
                  activeTab === 'stats'
                    ? 'bg-blue-600 text-white shadow-md'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <BarChart3 className="w-4 h-4" />
                <span>الإحصائيات</span>
              </button>

              {/* Audit Logs tab: Visible to library staff and administrators */}
              {(currentUser?.role === 'admin' || currentUser?.role === 'manager' || currentUser?.role === 'librarian') && (
                <button
                  id="tab-logs"
                  onClick={() => setActiveTab('logs')}
                  className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg font-medium transition whitespace-nowrap ${
                    activeTab === 'logs'
                      ? 'bg-blue-600 text-white shadow-md'
                      : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  <ClipboardList className="w-4 h-4 text-emerald-400" />
                  <span>سجل الرقابة (Logs)</span>
                </button>
              )}
            </>
          )}

          <button
            id="tab-vps"
            onClick={() => setActiveTab('vps')}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg font-medium transition whitespace-nowrap ${
              activeTab === 'vps'
                ? 'bg-blue-600 text-white shadow-md'
                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <Server className="w-4 h-4 text-sky-400" />
            <span>إعداد VPS و MySQL</span>
          </button>
        </nav>
      </div>
    </header>
  );
};
