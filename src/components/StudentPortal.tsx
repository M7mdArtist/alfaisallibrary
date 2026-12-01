import React, { useState, useEffect, useMemo, useDeferredValue } from 'react';
import {
  BookOpen,
  Search,
  CheckCircle2,
  Clock,
  XCircle,
  BookmarkCheck,
  User,
  LogIn,
  UserPlus,
  LogOut,
  MapPin,
  AlertCircle,
  ShieldCheck,
  BookMarked,
  Info,
  X,
  Check,
  Home,
  School,
  KeyRound,
  Lock,
  Tag,
  Phone,
  Settings,
  Sliders,
  Mail,
  Smartphone,
  Save,
  QrCode,
  Sparkles,
  LayoutGrid,
  List,
  Rows,
  Star,
  Target,
  Wifi,
  WifiOff,
  CloudDownload,
  RefreshCw,
  HardDrive
} from 'lucide-react';
import { Book, Category, User as UserType, BorrowRequest, BorrowRecord } from '../types';
import { matchesArabic, searchAndRankBooks, getBookStickerCode } from '../utils/arabicSearch';
import { sortBooksByShelfLocation } from '../utils/shelfSorter';
import { StudentSettingsModal, StudentPreferences } from './StudentSettingsModal';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { saveCatalogOffline, getOfflineCatalogMeta } from '../utils/offlineCatalogStorage';
import { PWAInstallButton } from './PWAInstallButton';
import { SupervisorKioskExitModal } from './SupervisorKioskExitModal';
import { clearKioskSessionLocally } from '../utils/kioskPersistence';

interface StudentPortalProps {
  books: Book[];
  categories: Category[];
  currentUser: UserType | null;
  studentRequests: BorrowRequest[];
  studentLoans: BorrowRecord[];
  onLoginClick: () => void;
  onRegisterClick: () => void;
  onSupervisorLoginClick?: () => void;
  onLogout: () => void;
  onSubmitBorrowRequest: (
    bookId: number,
    notes?: string,
    phone?: string,
    loanType?: 'external' | 'internal',
    civilId?: string
  ) => Promise<boolean>;
  onRefreshStudentData: () => void;
  onUpdateUser?: (user: UserType) => void;
}

export const StudentPortal: React.FC<StudentPortalProps> = ({
  books,
  categories,
  currentUser,
  studentRequests,
  studentLoans,
  onLoginClick,
  onRegisterClick,
  onLogout,
  onSubmitBorrowRequest,
  onRefreshStudentData,
  onUpdateUser,
}) => {
  // Search & Filter State
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<number | null>(null);
  const [onlyAvailable, setOnlyAvailable] = useState(false);

  // Modals
  const [isAccountModalOpen, setIsAccountModalOpen] = useState(false);
  const [accountActiveTab, setAccountActiveTab] = useState<'requests' | 'loans' | 'password' | 'settings'>('requests');
  const [selectedBookModal, setSelectedBookModal] = useState<Book | null>(null);

  // Student Profile & Settings State
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
  const [librarySettings, setLibrarySettings] = useState<any>(null);

  // Student Preferences (saved in localStorage)
  const [studentPrefs, setStudentPrefs] = useState<StudentPreferences>(() => {
    const saved = localStorage.getItem(`faisal_student_prefs_${currentUser?.id || 0}`);
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {}
    }
    return {
      defaultLoanType: (localStorage.getItem('koha_pref_loan_type') as any) || 'external',
      reminderDays: (localStorage.getItem('koha_pref_reminder_days') as any) || '3',
      fontSize: (localStorage.getItem('koha_pref_font_size') as any) || 'normal',
      fontFamily: 'sans',
      colorTheme: 'light',
      defaultSort: 'shelf',
      cardDensity: 'grid',
      cardColorStyle: 'navy',
      accentColor: 'blue',
      cardHonorTitle: 'عضو نادي القراءة المدرسي',
      cardBarcodeType: 'both',
      showPhoneOnCard: true,
      defaultRequestNote: '',
      soundAlerts: true,
      readingTarget: 5,
      favoriteGenres: ['تاريخ وحضارة وتاريخ المملكة', 'العلوم والفيزياء والفضاء'],
      showDeweyOnCards: true,
    };
  });

  const [borrowErrorNotice, setBorrowErrorNotice] = useState<string | null>(null);

  // Offline status & catalog caching
  const isOnline = useOnlineStatus();
  const [offlineSyncMessage, setOfflineSyncMessage] = useState<string | null>(null);
  const [offlineMeta, setOfflineMeta] = useState(() => getOfflineCatalogMeta());
  const [isKioskExitModalOpen, setIsKioskExitModalOpen] = useState(false);

  useEffect(() => {
    if (books && books.length > 0) {
      setOfflineMeta(getOfflineCatalogMeta());
    }
  }, [books.length]);

  const handleManualOfflineSync = () => {
    if (books.length > 0) {
      saveCatalogOffline(books, categories, true);
      const updatedMeta = getOfflineCatalogMeta();
      setOfflineMeta(updatedMeta);
      setOfflineSyncMessage(`تم حفظ وتأمين ${books.length} كتاب في ذاكرة هذا الجهاز بنجاح! يمكنك الآن البحث في أي وقت دون اتصال بالإنترنت.`);
      playSoftTone(640);
      setTimeout(() => setOfflineSyncMessage(null), 5000);
    }
  };

  const playSoftTone = (freq = 520) => {
    if (!studentPrefs.soundAlerts) return;
    try {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      gain.gain.setValueAtTime(0.06, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.12);
    } catch (e) {}
  };

  const handleUpdateDensity = (density: 'grid' | 'compact' | 'minimal') => {
    const updated: StudentPreferences = { ...studentPrefs, cardDensity: density };
    setStudentPrefs(updated);
    if (currentUser) {
      localStorage.setItem(`faisal_student_prefs_${currentUser.id}`, JSON.stringify(updated));
    }
    playSoftTone(440);
  };

  // Self-renewal state
  const [renewingLoanId, setRenewingLoanId] = useState<number | null>(null);
  const [renewNotice, setRenewNotice] = useState<{ loanId: number; message: string; type: 'success' | 'error' } | null>(null);

  const handleStudentRenew = async (loanId: number) => {
    setRenewingLoanId(loanId);
    setRenewNotice(null);
    try {
      const res = await fetch('/api/circulation/renew', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-caller-name': encodeURIComponent(currentUser?.full_name || currentUser?.username || 'طالب'),
          'x-caller-role': 'student',
          'x-caller-id': String(currentUser?.id || 0),
        },
        body: JSON.stringify({ recordId: loanId, extraDays: 7 }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'تعذر تجديد الإعارة');
      }
      setRenewNotice({ loanId, message: data.message || 'تم تجديد الإعارة بنجاح (+7 أيام)!', type: 'success' });
      onRefreshStudentData();
      setTimeout(() => setRenewNotice(null), 4000);
    } catch (err: any) {
      setRenewNotice({ loanId, message: err.message || 'فشل التجديد', type: 'error' });
    } finally {
      setRenewingLoanId(null);
    }
  };

  // Load library settings on mount or when opening settings modal
  useEffect(() => {
    fetch('/api/settings')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) setLibrarySettings(data);
      })
      .catch(() => {});
  }, [isSettingsModalOpen]);

  const [profilePhone, setProfilePhone] = useState(currentUser?.phone || '');
  const [profileEmail, setProfileEmail] = useState(currentUser?.email || '');
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [profileMessage, setProfileMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (currentUser) {
      setProfilePhone(currentUser.phone || '');
      setProfileEmail(currentUser.email || '');
    }
  }, [currentUser]);

  const handleUpdateStudentProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    setIsSavingProfile(true);
    setProfileMessage(null);
    try {
      const res = await fetch('/api/auth/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: currentUser.id,
          phone: profilePhone.trim(),
          email: profileEmail.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'فشل تحديث البيانات');
      }
      setProfileMessage({ type: 'success', text: 'تم حفظ وتحديث بياناتك بنجاح!' });
      if (data.user && onUpdateUser) {
        onUpdateUser(data.user);
      }
      setTimeout(() => setProfileMessage(null), 3500);
    } catch (err: any) {
      setProfileMessage({ type: 'error', text: err.message || 'فشل التحديث' });
    } finally {
      setIsSavingProfile(false);
    }
  };

  // Change Password Form State
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [passwordChangeMessage, setPasswordChangeMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    if (!newPassword || newPassword.trim().length < 4) {
      setPasswordChangeMessage({ type: 'error', text: 'كلمة المرور الجديدة يجب ألا تقل عن 4 أحرف أو أرقام' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordChangeMessage({ type: 'error', text: 'كلمة المرور الجديدة وتأكيدها غير متطابقين' });
      return;
    }

    setIsChangingPassword(true);
    setPasswordChangeMessage(null);
    try {
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: currentUser.id,
          currentPassword,
          newPassword: newPassword.trim(),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'فشل تغيير كلمة المرور');
      }

      setPasswordChangeMessage({
        type: 'success',
        text: 'تم تغيير كلمة مرور حسابك بنجاح! يمكنك الآن استخدامها لتسجيل الدخول مستقبلاً.',
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err: any) {
      setPasswordChangeMessage({
        type: 'error',
        text: err.message || 'حدث خطأ أثناء تغيير كلمة المرور',
      });
    } finally {
      setIsChangingPassword(false);
    }
  };

  // Borrow Request Form State
  const [requestNotes, setRequestNotes] = useState('');
  const [requestCivilId, setRequestCivilId] = useState(currentUser?.student_id || '');
  const [requestPhone, setRequestPhone] = useState(currentUser?.phone || '');
  const [requestLoanType, setRequestLoanType] = useState<'external' | 'internal'>(studentPrefs.defaultLoanType || 'external');
  const [civilError, setCivilError] = useState<string | null>(null);
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [isSubmittingRequest, setIsSubmittingRequest] = useState(false);
  const [requestSuccessNotice, setRequestSuccessNotice] = useState<string | null>(null);

  useEffect(() => {
    if (currentUser) {
      if (currentUser.student_id) setRequestCivilId(currentUser.student_id);
      if (currentUser.phone) setRequestPhone(currentUser.phone);
    }
  }, [currentUser]);

  const deferredSearchQuery = useDeferredValue(searchQuery);

  // Filter books with Arabic linguistic normalization and high-precision relevance ranking
  const filteredBooks = useMemo(() => {
    let result = books;
    if (selectedCategory) {
      result = result.filter((b) => b.category_id === selectedCategory);
    }
    if (onlyAvailable) {
      result = result.filter((b) => b.available_copies > 0);
    }
    if (deferredSearchQuery.trim()) {
      result = searchAndRankBooks(result, deferredSearchQuery.trim());
    } else {
      if (studentPrefs.defaultSort === 'newest') {
        result = [...result].sort((a, b) => b.id - a.id);
      } else if (studentPrefs.defaultSort === 'available') {
        result = [...result].sort((a, b) => b.available_copies - a.available_copies);
      } else if (studentPrefs.defaultSort === 'title') {
        result = [...result].sort((a, b) => a.title.localeCompare(b.title, 'ar'));
      } else {
        result = sortBooksByShelfLocation(result);
      }
    }
    return result;
  }, [books, selectedCategory, onlyAvailable, deferredSearchQuery, studentPrefs.defaultSort]);

  // Incremental rendering window to keep DOM lightweight on low-end school devices
  const PAGE_SIZE = 24;
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [searchQuery, selectedCategory, onlyAvailable, studentPrefs.defaultSort, studentPrefs.cardDensity]);

  const visibleBooks = useMemo(
    () => filteredBooks.slice(0, visibleCount),
    [filteredBooks, visibleCount]
  );

  const pendingRequestedBookIds = useMemo(
    () => new Set(studentRequests.filter((r) => r.status === 'pending').map((r) => r.book_id)),
    [studentRequests]
  );

  const pendingRequestsCount = studentRequests.filter((r) => r.status === 'pending').length;
  const activeLoansCount = studentLoans.filter((l) => l.status === 'active' || l.status === 'overdue').length;
  const totalAccountBadge = pendingRequestsCount + activeLoansCount;

  const handleRequestBorrow = async (book: Book) => {
    if (!currentUser) {
      onLoginClick();
      return;
    }

    if (currentUser.is_search_only || currentUser.role === 'search_only') {
      setBorrowErrorNotice('عذراً: هذا الحساب مخصص للبحث في الفهرس فقط ولا يمكنه تقديم طلبات استعارة.');
      return;
    }

    const studentCivil = requestCivilId.trim() || currentUser.student_id?.trim() || '';
    if (!studentCivil) {
      setCivilError('السجل المدني إلزامي لإتمام طلب الاستعارة وتوثيق الهوية');
      return;
    }
    setCivilError(null);
    setPhoneError(null);
    setBorrowErrorNotice(null);

    const studentPhone = requestPhone.trim() || currentUser.phone?.trim() || '';

    setIsSubmittingRequest(true);
    setRequestSuccessNotice(null);
    try {
      const ok = await onSubmitBorrowRequest(book.id, requestNotes, studentPhone, requestLoanType, studentCivil);
      if (ok) {
        setRequestSuccessNotice(
          requestLoanType === 'internal'
            ? `تم إرسال طلب استعارة داخلية لكتاب "${book.title}" بنجاح! سيتم مراجعته واعتماده للمطالعة داخل القاعة.`
            : `تم إرسال طلب استعارة خارجية لكتاب "${book.title}" بنجاح! سيتم مراجعته واعتماده.`
        );
        playSoftTone(660);
        setSelectedBookModal(null);
        setRequestNotes('');
        onRefreshStudentData();
      }
    } catch (err: any) {
      setBorrowErrorNotice(err.message || 'فشل إرسال طلب الاستعارة');
    } finally {
      setIsSubmittingRequest(false);
    }
  };

  const isBookAlreadyRequested = (bookId: number) => {
    return pendingRequestedBookIds.has(bookId);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 pb-16 flex flex-col">
      {/* Top Success Notification Toast */}
      {requestSuccessNotice && (
        <div className="bg-emerald-600 text-white px-4 py-3 shadow-md sticky top-0 z-50 animate-in fade-in flex items-center justify-between">
          <div className="max-w-5xl mx-auto w-full flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs md:text-sm font-bold">
              <CheckCircle2 className="w-5 h-5 shrink-0" />
              <span>{requestSuccessNotice}</span>
            </div>
            <button
              onClick={() => setRequestSuccessNotice(null)}
              className="text-white hover:text-emerald-200 text-xs px-2.5 py-1 rounded-lg bg-emerald-700/60 cursor-pointer"
            >
              حسناً
            </button>
          </div>
        </div>
      )}

      {/* Top Error Notification Toast */}
      {borrowErrorNotice && (
        <div className="bg-rose-600 text-white px-4 py-3 shadow-md sticky top-0 z-50 animate-in fade-in flex items-center justify-between">
          <div className="max-w-5xl mx-auto w-full flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs md:text-sm font-bold">
              <AlertCircle className="w-5 h-5 shrink-0" />
              <span>{borrowErrorNotice}</span>
            </div>
            <button
              onClick={() => setBorrowErrorNotice(null)}
              className="text-white hover:text-rose-200 text-xs px-2.5 py-1 rounded-lg bg-rose-700/60 cursor-pointer"
            >
              إغلاق
            </button>
          </div>
        </div>
      )}

      {/* Clean, Simple Top Navigation Header */}
      <header className="bg-white border-b border-slate-200/80 sticky top-0 z-40 shadow-xs">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-4">
          {/* Right: School Name & Minimal Logo */}
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-xs shrink-0">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-bold text-slate-900 leading-tight">مكتبة ثانوية الفيصل</h1>
              <p className="text-[10px] text-slate-500 hidden sm:block">البوابة المدرسية الرقمية للبحث والاستعارة</p>
            </div>
          </div>

          {/* Left: Login / Profile Button in Top Left ("تسجيل الدخول في الأعلى يسار") */}
          <div className="flex items-center gap-2">
            {/* PWA Install Button (Compact in Header) */}
            <PWAInstallButton variant="header" />

            {currentUser ? (
              (currentUser.is_search_only || currentUser.role === 'search_only') ? (
                /* Pure & Ultra-Simple Search Header: NO Settings, NO Avatar/Profile, NO Public Logout */
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold text-purple-900 bg-purple-50 border border-purple-200/90 px-3 py-1.5 rounded-full flex items-center gap-1.5 shadow-2xs">
                    <Search className="w-3.5 h-3.5 text-purple-600" />
                    <span>فهرس البحث الآلي المباشر</span>
                  </span>

                  {/* Discreet Supervisor Lock Button (Requires Supervisor credentials to unlock and exit) */}
                  <button
                    onClick={() => setIsKioskExitModalOpen(true)}
                    title="تسجيل خروج جهاز البحث (خاص بمسؤول المكتبة)"
                    className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-400 hover:text-slate-700 flex items-center justify-center transition cursor-pointer border border-slate-200/80 shadow-2xs"
                  >
                    <Lock className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  {/* Dedicated Student Settings Button */}
                  {librarySettings?.student_show_settings_btn !== 'false' && (
                    <button
                      id="btn-student-settings-nav"
                      onClick={() => setIsSettingsModalOpen(true)}
                      title="إعدادات وتفضيلات الطالب والبطاقة الرقمية"
                      className="flex items-center gap-1.5 bg-slate-50 hover:bg-blue-50 border border-slate-200 hover:border-blue-300 text-slate-700 hover:text-blue-700 px-3 py-1.5 rounded-full transition cursor-pointer text-xs font-bold shadow-2xs group"
                    >
                      <Settings className="w-4 h-4 text-blue-600 group-hover:rotate-45 transition-transform" />
                      <span className="hidden sm:inline">الإعدادات</span>
                    </button>
                  )}

                  {/* User Profile Picture/Avatar Button - Clicking opens Requests & Loans */}
                  <button
                    id="btn-student-profile-avatar"
                    onClick={() => setIsAccountModalOpen(true)}
                    title="اضغط لعرض طلباتي واستعاراتي وبيانات الحساب"
                    className="flex items-center gap-2.5 bg-slate-50 hover:bg-blue-50 border border-slate-200 hover:border-blue-300 px-2 sm:px-3 py-1.5 rounded-full transition cursor-pointer group shadow-2xs"
                  >
                    <div className="relative">
                      <div className="w-8 h-8 rounded-full bg-blue-600 text-white font-bold text-xs flex items-center justify-center shadow-xs ring-2 ring-white">
                        {currentUser.full_name ? currentUser.full_name.charAt(0) : <User className="w-4 h-4" />}
                      </div>
                      {totalAccountBadge > 0 && (
                        <span className="absolute -top-1 -right-1 bg-rose-500 text-white text-[9px] font-bold w-4 h-4 rounded-full flex items-center justify-center border-2 border-white">
                          {totalAccountBadge}
                        </span>
                      )}
                    </div>
                    <div className="text-right hidden sm:block">
                      <span className="text-xs font-bold text-slate-800 block leading-tight max-w-[120px] truncate group-hover:text-blue-700">
                        {currentUser.full_name}
                      </span>
                      <span className="text-[10px] text-slate-500 block">
                        {currentUser.grade_section || 'حسابي واستعاراتي'}
                      </span>
                    </div>
                  </button>
                </div>
              )
            ) : (
              /* Not Logged In: Prominent Login Button at Top Left */
              <div className="flex items-center gap-2">
                <button
                  id="btn-student-top-login"
                  onClick={onLoginClick}
                  className="bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-bold px-3.5 sm:px-4 py-2 rounded-xl shadow-xs transition flex items-center gap-1.5 cursor-pointer"
                >
                  <LogIn className="w-4 h-4" />
                  <span>تسجيل الدخول</span>
                </button>
                <button
                  id="btn-student-top-register"
                  onClick={onRegisterClick}
                  className="bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs sm:text-sm font-bold px-3 sm:px-3.5 py-2 rounded-xl transition hidden xs:flex items-center gap-1.5 cursor-pointer"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>حساب جديد</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6">
        {/* CENTERED LARGE SEARCH ENGINE ("محرك البحث في المنتصف وكبير") */}
        <section className="pt-8 sm:pt-14 pb-6 sm:pb-8 text-center max-w-3xl mx-auto">
          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight mb-2">
            ابحث في مكتبة ثانوية الفيصل
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mb-6 sm:mb-8">
            ابحث عن الكتب والمراجع المدرسية، واكتشف أماكن الرفوف وتوفر النسخ فورياً
          </p>

          {/* Big Search Bar */}
          <div className="relative max-w-2xl mx-auto w-full group">
            <Search className="w-5 h-5 sm:w-6 sm:h-6 text-slate-400 absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none group-focus-within:text-blue-600 transition" />
            <input
              id="input-student-search-central"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ابحث بالعنوان، المؤلف، ملصق الكعب (مثال: سعا116 أو س ع ا 116)، أو الرف..."
              className="w-full bg-white border border-slate-300 group-hover:border-slate-400 rounded-2xl pr-12 sm:pr-14 pl-12 py-3.5 sm:py-4 text-base sm:text-lg text-slate-900 shadow-sm focus:shadow-md focus:border-blue-500 focus:ring-4 focus:ring-blue-100 outline-none transition placeholder:text-slate-400"
              autoComplete="off"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 w-7 h-7 flex items-center justify-center rounded-full hover:bg-slate-100 text-sm cursor-pointer"
                title="مسح البحث"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Library Schedule & Announcement Banner (from Admin Settings) */}
          {librarySettings?.status_banner_message && (
            <div className="mt-3.5 bg-blue-50/90 border border-blue-200/90 rounded-2xl p-2.5 sm:px-4 text-xs flex items-center justify-between gap-3 text-blue-900 max-w-2xl mx-auto shadow-2xs">
              <div className="flex items-center gap-2 text-right">
                <Info className="w-4 h-4 text-blue-600 shrink-0" />
                <span className="font-medium text-[11px] sm:text-xs leading-relaxed">
                  {librarySettings.status_banner_message}
                </span>
              </div>
              {librarySettings.library_status && librarySettings.library_status !== 'open' && (
                <span className="text-[10px] bg-amber-100 text-amber-800 font-bold px-2 py-0.5 rounded-full shrink-0">
                  {librarySettings.library_status === 'inventory'
                    ? 'أعمال جرد'
                    : librarySettings.library_status === 'exams'
                    ? 'فترة اختبارات'
                    : 'مغلقة مؤقتاً'}
                </span>
              )}
            </div>
          )}

          {/* Search-Only Mode Banner (Ultra-Simple & Clean) */}
          {currentUser && (currentUser.is_search_only || currentUser.role === 'search_only') && (
            <div className="mt-3.5 max-w-xl mx-auto text-center">
              <div className="inline-flex items-center gap-2 bg-slate-100 text-slate-700 px-3.5 py-1.5 rounded-full text-xs border border-slate-200/90 shadow-2xs">
                <Search className="w-3.5 h-3.5 text-purple-600 shrink-0" />
                <span className="font-bold text-slate-900">شاشة البحث الآلي في فهرس المكتبة</span>
                <span className="text-slate-400">•</span>
                {isOnline ? (
                  <span className="text-[10px] text-emerald-700 font-bold flex items-center gap-1">
                    <Wifi className="w-3 h-3 text-emerald-600" />
                    <span>متصل</span>
                  </span>
                ) : (
                  <span className="text-[10px] text-amber-700 font-bold flex items-center gap-1 animate-pulse">
                    <WifiOff className="w-3 h-3 text-amber-600" />
                    <span>يعمل بدون نت</span>
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Category Filter Pills & Availability Checkbox */}
          <div className="mt-4 sm:mt-5 flex flex-wrap items-center justify-center gap-2">
            <button
              onClick={() => setSelectedCategory(null)}
              className={`px-3 py-1.5 rounded-full text-xs font-bold transition cursor-pointer shrink-0 ${
                selectedCategory === null
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
              }`}
            >
              جميع الكتب ({books.length})
            </button>

            {categories.map((cat) => (
              <button
                key={cat.id}
                onClick={() => setSelectedCategory(selectedCategory === cat.id ? null : cat.id)}
                className={`px-3 py-1.5 rounded-full text-xs font-bold transition cursor-pointer shrink-0 ${
                  selectedCategory === cat.id
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                }`}
              >
                {cat.name}
              </button>
            ))}

            <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer select-none shrink-0">
              <input
                type="checkbox"
                checked={onlyAvailable}
                onChange={(e) => setOnlyAvailable(e.target.checked)}
                className="rounded text-blue-600 w-3.5 h-3.5"
              />
              <span>المتوفر فقط</span>
            </label>
          </div>
        </section>

        {/* Results Count & Layout Density Switcher */}
        <div className="flex items-center justify-between border-b border-slate-200/80 pb-3 mb-6 text-xs text-slate-500 flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <span>عرض </span>
            <strong className="text-slate-800 font-bold">{filteredBooks.length}</strong>
            <span> كتاب</span>
            {(searchQuery || selectedCategory !== null || onlyAvailable) && (
              <span className="text-blue-600 mr-1 font-bold">(مُصفى)</span>
            )}
          </div>

          <div className="flex items-center gap-3">
            {/* Instant Layout Density Buttons (Freedom in View) */}
            <div className="flex items-center bg-slate-100 p-0.5 rounded-xl border border-slate-200">
              <button
                type="button"
                onClick={() => handleUpdateDensity('grid')}
                className={`p-1.5 rounded-lg transition cursor-pointer ${
                  studentPrefs.cardDensity === 'grid'
                    ? 'bg-white text-blue-600 shadow-2xs font-bold'
                    : 'text-slate-400 hover:text-slate-600'
                }`}
                title="عرض شبكي مفصل (Grid)"
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => handleUpdateDensity('compact')}
                className={`p-1.5 rounded-lg transition cursor-pointer ${
                  studentPrefs.cardDensity === 'compact'
                    ? 'bg-white text-blue-600 shadow-2xs font-bold'
                    : 'text-slate-400 hover:text-slate-600'
                }`}
                title="عرض مدمج (Compact)"
              >
                <List className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => handleUpdateDensity('minimal')}
                className={`p-1.5 rounded-lg transition cursor-pointer ${
                  studentPrefs.cardDensity === 'minimal'
                    ? 'bg-white text-blue-600 shadow-2xs font-bold'
                    : 'text-slate-400 hover:text-slate-600'
                }`}
                title="جدول نصوص مبسط (Minimal)"
              >
                <Rows className="w-4 h-4" />
              </button>
            </div>

            {(searchQuery || selectedCategory !== null || onlyAvailable) && (
              <button
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategory(null);
                  setOnlyAvailable(false);
                }}
                className="text-blue-600 hover:text-blue-800 font-semibold cursor-pointer"
              >
                إلغاء التصفية
              </button>
            )}
          </div>
        </div>

        {/* 1. COMPACT DENSITY MODE */}
        {studentPrefs.cardDensity === 'compact' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
            {visibleBooks.map((book) => {
              const isRequested = isBookAlreadyRequested(book.id);
              const hasCopies = book.available_copies > 0;
              const sticker = getBookStickerCode(book);

              return (
                <div
                  key={book.id}
                  className="bg-white rounded-2xl border border-slate-200/90 p-3 shadow-2xs hover:shadow-md hover:border-blue-300 transition-all flex items-center justify-between gap-3 group"
                >
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    <div className="w-16 h-20 bg-slate-100 rounded-xl overflow-hidden shrink-0 flex items-center justify-center border border-slate-100">
                      {book.cover_url ? (
                        <img
                          src={book.cover_url}
                          alt={book.title}
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-105 transition"
                        />
                      ) : (
                        <BookOpen className="w-6 h-6 text-slate-300" />
                      )}
                    </div>

                    <div className="space-y-1 flex-1 min-w-0">
                      <span className="text-[10px] font-bold text-blue-600 block">
                        {book.category_name}
                      </span>
                      <h4 className="text-xs sm:text-sm font-bold text-slate-900 leading-snug line-clamp-1">
                        {book.title}
                      </h4>
                      <p className="text-[11px] text-slate-500 line-clamp-1">المؤلف: {book.author}</p>
                      <div className="flex items-center gap-2 flex-wrap text-[10px]">
                        <span
                          className={`font-bold px-1.5 py-0.5 rounded-md ${
                            hasCopies ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                          }`}
                        >
                          {hasCopies ? `متوفر: ${book.available_copies}` : 'نفدت النسخ'}
                        </span>
                        {studentPrefs.showDeweyOnCards && sticker && (
                          <span className="font-mono text-amber-800 bg-amber-50 px-1.5 py-0.5 rounded-md border border-amber-200/60">
                            {sticker}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5 shrink-0">
                    <button
                      onClick={() => setSelectedBookModal(book)}
                      className="bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold px-3 py-1.5 rounded-xl transition cursor-pointer"
                    >
                      التفاصيل
                    </button>
                    {isRequested ? (
                      <span className="bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold px-2 py-1.5 rounded-xl text-center">
                        قيد المراجعة
                      </span>
                    ) : (
                      <button
                        onClick={() => {
                          if (!currentUser) onLoginClick();
                          else setSelectedBookModal(book);
                        }}
                        disabled={!hasCopies}
                        className={`text-[11px] font-bold px-3 py-1.5 rounded-xl transition cursor-pointer shadow-2xs ${
                          hasCopies
                            ? 'bg-blue-600 hover:bg-blue-700 text-white'
                            : 'bg-slate-200 text-slate-400 cursor-not-allowed'
                        }`}
                      >
                        {hasCopies ? 'استعارة' : 'غير متوفر'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* 2. MINIMAL DENSITY MODE (Table / Rows) */}
        {studentPrefs.cardDensity === 'minimal' && (
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs divide-y divide-slate-100">
            {visibleBooks.map((book) => {
              const isRequested = isBookAlreadyRequested(book.id);
              const hasCopies = book.available_copies > 0;
              const sticker = getBookStickerCode(book);

              return (
                <div
                  key={book.id}
                  className="p-3 sm:px-4 hover:bg-slate-50 transition flex items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    {studentPrefs.showDeweyOnCards && (
                      <span className="font-mono text-[10px] bg-slate-100 text-slate-700 px-2 py-1 rounded-lg shrink-0 border border-slate-200">
                        {sticker || '---'}
                      </span>
                    )}
                    <div className="flex-1 min-w-0">
                      <strong className="text-slate-900 block truncate">{book.title}</strong>
                      <span className="text-[11px] text-slate-400 block truncate">
                        {book.author} · {book.category_name}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                        hasCopies ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'
                      }`}
                    >
                      {hasCopies ? `${book.available_copies} نسخ` : 'نفدت'}
                    </span>

                    <button
                      onClick={() => setSelectedBookModal(book)}
                      className="text-slate-600 hover:text-slate-900 text-xs font-bold underline cursor-pointer"
                    >
                      تفاصيل
                    </button>

                    {isRequested ? (
                      <span className="text-amber-700 text-[11px] font-bold">بانتظار الموافقة</span>
                    ) : (
                      <button
                        onClick={() => {
                          if (!currentUser) onLoginClick();
                          else setSelectedBookModal(book);
                        }}
                        disabled={!hasCopies}
                        className={`text-xs font-bold px-3 py-1.5 rounded-xl transition cursor-pointer ${
                          hasCopies
                            ? 'bg-blue-600 hover:bg-blue-700 text-white'
                            : 'bg-slate-200 text-slate-400 cursor-not-allowed'
                        }`}
                      >
                        استعارة
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* 3. GRID DENSITY MODE (Full Visual Cards) */}
        {studentPrefs.cardDensity === 'grid' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5">
          {visibleBooks.map((book) => {
            const isRequested = isBookAlreadyRequested(book.id);
            const hasCopies = book.available_copies > 0;

            return (
              <div
                key={book.id}
                className="bg-white rounded-2xl border border-slate-200/90 overflow-hidden shadow-2xs hover:shadow-md hover:border-blue-300 transition-all duration-200 flex flex-col justify-between group"
              >
                <div>
                  {/* Book Cover Image */}
                  <div className="relative h-44 bg-slate-100 overflow-hidden flex items-center justify-center">
                    {book.cover_url ? (
                      <img
                        src={book.cover_url}
                        alt={book.title}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                      />
                    ) : (
                      <div className="text-slate-300 flex flex-col items-center gap-1">
                        <BookOpen className="w-10 h-10" />
                        <span className="text-[10px] text-slate-400">غلاف المكتبة</span>
                      </div>
                    )}

                    {book.category_name && (
                      <div className="absolute top-2.5 right-2.5 bg-slate-900/90 text-white text-[10px] px-2 py-0.5 rounded-md font-medium">
                        {book.category_name}
                      </div>
                    )}

                    <div
                      className={`absolute bottom-2.5 right-2.5 text-[10px] font-bold px-2 py-0.5 rounded-md shadow-xs ${
                        hasCopies
                          ? 'bg-emerald-600 text-white'
                          : 'bg-rose-600 text-white'
                      }`}
                    >
                      {hasCopies ? `متوفر: ${book.available_copies} نسخ` : 'نفدت النسخ حالياً'}
                    </div>
                  </div>

                  {/* Book Information */}
                  <div className="p-4 space-y-1.5">
                    <span className="text-[11px] font-bold text-blue-600 block">
                      {book.category_name}
                    </span>
                    <h3 className="text-sm font-bold text-slate-900 leading-snug line-clamp-2">
                      {book.title}
                    </h3>
                    <p className="text-xs text-slate-500 line-clamp-1">المؤلف: {book.author}</p>

                    {book.shelf_location && (
                      <div className="flex items-center gap-1 text-[11px] text-slate-500 pt-1">
                        <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="line-clamp-1">موقع الرف: {book.shelf_location}</span>
                      </div>
                    )}

                    {/* Spine Sticker Badge */}
                    {(() => {
                      const sticker = getBookStickerCode(book);
                      if (!sticker || studentPrefs.showDeweyOnCards === false) return null;
                      return (
                        <div className="pt-1">
                          <span className="inline-flex items-center gap-1 bg-amber-50 text-amber-900 border border-amber-200/90 text-[10px] font-bold px-2 py-0.5 rounded-lg shadow-2xs">
                            <Tag className="w-3 h-3 text-amber-600" />
                            <span>كعب الكتاب:</span>
                            <span className="font-mono text-amber-800">{sticker}</span>
                          </span>
                        </div>
                      );
                    })()}
                  </div>
                </div>

                {/* Book Card Actions */}
                <div className="p-4 pt-0">
                  {currentUser && (currentUser.is_search_only || currentUser.role === 'search_only') ? (
                    <button
                      onClick={() => setSelectedBookModal(book)}
                      className="w-full bg-purple-50 hover:bg-purple-100 text-purple-800 text-xs font-bold py-2 rounded-xl border border-purple-200 transition flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs"
                    >
                      <Search className="w-3.5 h-3.5 text-purple-600" />
                      <span>عرض التفاصيل وموقع الرف</span>
                    </button>
                  ) : (
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => setSelectedBookModal(book)}
                        className="flex-1 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold py-2 rounded-xl border border-slate-200 transition cursor-pointer"
                      >
                        التفاصيل
                      </button>

                      {isRequested ? (
                        <button
                          disabled
                          className="flex-1 bg-amber-50 text-amber-800 border border-amber-200 text-xs font-bold py-2 rounded-xl cursor-default flex items-center justify-center gap-1"
                        >
                          <Clock className="w-3.5 h-3.5" />
                          <span>طلبك قيد المراجعة</span>
                        </button>
                      ) : (
                        <button
                          onClick={() => {
                            if (!currentUser) {
                              onLoginClick();
                            } else {
                              setSelectedBookModal(book);
                            }
                          }}
                          disabled={!hasCopies}
                          className={`flex-1 text-xs font-bold py-2 rounded-xl transition flex items-center justify-center gap-1 shadow-2xs ${
                            hasCopies
                              ? 'bg-blue-600 hover:bg-blue-700 text-white cursor-pointer'
                              : 'bg-slate-200 text-slate-400 cursor-not-allowed'
                          }`}
                        >
                          <BookmarkCheck className="w-3.5 h-3.5" />
                          <span>{hasCopies ? 'طلب استعارة' : 'غير متوفر'}</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        )}

        {/* Load More Pagination Bar */}
        {visibleBooks.length < filteredBooks.length && (
          <div className="pt-6 pb-2 flex flex-col items-center gap-2.5">
            <p className="text-xs text-slate-500">
              يتم عرض <strong className="text-slate-800">{visibleBooks.length}</strong> من أصل{' '}
              <strong className="text-slate-800">{filteredBooks.length}</strong> كتاب
            </p>
            <button
              type="button"
              onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
              className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold px-5 py-2.5 rounded-xl shadow-xs transition cursor-pointer"
            >
              عرض {Math.min(PAGE_SIZE, filteredBooks.length - visibleBooks.length)} كتاباً إضافياً
            </button>
          </div>
        )}

        {/* Empty Search State */}
        {filteredBooks.length === 0 && (
          <div className="bg-white rounded-3xl p-12 text-center border border-slate-200 space-y-3 my-8 max-w-md mx-auto shadow-xs">
            <BookOpen className="w-12 h-12 text-slate-300 mx-auto" />
            <h3 className="text-base font-bold text-slate-700">لم يتم العثور على نتائج</h3>
            <p className="text-xs text-slate-400 leading-relaxed">
              جرّب البحث بكلمة أخرى، أو تأكد من خلو خانة البحث، أو تصفح الأقسام والتصنيفات المتاحة.
            </p>
            <button
              onClick={() => {
                setSearchQuery('');
                setSelectedCategory(null);
                setOnlyAvailable(false);
              }}
              className="bg-blue-50 text-blue-700 hover:bg-blue-100 text-xs font-bold px-4 py-2 rounded-xl transition cursor-pointer"
            >
              عرض جميع الكتب
            </button>
          </div>
        )}
      </main>

      {/* ACCOUNT MODAL: طلباتي واستعاراتي تظهر عند الضغط على صورة الحساب */}
      {isAccountModalOpen && currentUser && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-3xl max-w-2xl w-full overflow-hidden shadow-2xl border border-slate-200 animate-in zoom-in-95 duration-200 max-h-[90vh] flex flex-col">
            {/* Modal Header: Student Info */}
            <div className="bg-slate-900 text-white p-5 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-blue-600 text-white flex items-center justify-center font-bold text-lg shadow-sm">
                  {currentUser.full_name ? currentUser.full_name.charAt(0) : <User className="w-6 h-6" />}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base font-bold text-white">{currentUser.full_name}</h3>
                    {(currentUser.is_search_only || currentUser.role === 'search_only') && (
                      <span className="bg-purple-500/30 text-purple-200 border border-purple-400/50 text-[10px] font-bold px-2 py-0.5 rounded-full inline-flex items-center gap-1">
                        <Search className="w-2.5 h-2.5" />
                        <span>حساب بحث واستعلام فقط</span>
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 text-xs text-slate-400 mt-0.5 flex-wrap">
                    <span>{currentUser.grade_section || 'طالب'}</span>
                    <span>•</span>
                    <span>اسم المستخدم: {currentUser.username}</span>
                    {currentUser.student_id && (
                      <>
                        <span>•</span>
                        <span>السجل المدني: {currentUser.student_id}</span>
                      </>
                    )}
                    {currentUser.phone && (
                      <>
                        <span>•</span>
                        <span>رقم الجوال: {currentUser.phone}</span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <button
                onClick={() => setIsAccountModalOpen(false)}
                className="text-slate-400 hover:text-white w-8 h-8 flex items-center justify-center rounded-full hover:bg-white/10 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Sub-tabs: طلباتي vs استعاراتي vs تغيير كلمة المرور */}
            <div className="border-b border-slate-200 bg-slate-50 px-5 flex items-center gap-2 sm:gap-3 shrink-0 overflow-x-auto">
              <button
                onClick={() => setAccountActiveTab('requests')}
                className={`py-3 px-3 text-xs sm:text-sm font-bold border-b-2 transition flex items-center gap-2 cursor-pointer shrink-0 ${
                  accountActiveTab === 'requests'
                    ? 'border-blue-600 text-blue-700 bg-white'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                <Clock className="w-4 h-4" />
                <span>طلباتي ({studentRequests.length})</span>
                {pendingRequestsCount > 0 && (
                  <span className="bg-amber-100 text-amber-800 text-[10px] px-1.5 py-0.5 rounded-full font-bold">
                    {pendingRequestsCount} قيد المراجعة
                  </span>
                )}
              </button>

              <button
                onClick={() => setAccountActiveTab('loans')}
                className={`py-3 px-3 text-xs sm:text-sm font-bold border-b-2 transition flex items-center gap-2 cursor-pointer shrink-0 ${
                  accountActiveTab === 'loans'
                    ? 'border-blue-600 text-blue-700 bg-white'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                <BookMarked className="w-4 h-4" />
                <span>استعاراتي الحالية ({studentLoans.length})</span>
                {activeLoansCount > 0 && (
                  <span className="bg-blue-100 text-blue-800 text-[10px] px-1.5 py-0.5 rounded-full font-bold">
                    {activeLoansCount} كتاب
                  </span>
                )}
              </button>

              <button
                onClick={() => {
                  setAccountActiveTab('password');
                  setPasswordChangeMessage(null);
                }}
                className={`py-3 px-3 text-xs sm:text-sm font-bold border-b-2 transition flex items-center gap-2 cursor-pointer shrink-0 ${
                  accountActiveTab === 'password'
                    ? 'border-blue-600 text-blue-700 bg-white'
                    : 'border-transparent text-slate-600 hover:text-slate-900'
                }`}
              >
                <KeyRound className="w-4 h-4" />
                <span>تغيير كلمة المرور</span>
              </button>

              {librarySettings?.student_show_settings_btn !== 'false' && (
                <button
                  onClick={() => {
                    setIsAccountModalOpen(false);
                    setIsSettingsModalOpen(true);
                  }}
                  className="py-3 px-3 text-xs sm:text-sm font-bold border-b-2 border-transparent text-slate-600 hover:text-blue-700 transition flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Settings className="w-4 h-4 text-blue-600" />
                  <span>الإعدادات والتفضيلات</span>
                </button>
              )}
            </div>

            {/* Modal Body: Requests or Loans List */}
            <div className="p-5 overflow-y-auto flex-1 space-y-3.5">
              {/* TAB 1: طلباتي */}
              {accountActiveTab === 'requests' && (
                <>
                  {studentRequests.length === 0 ? (
                    <div className="text-center py-10 text-slate-400 space-y-2">
                      <Clock className="w-10 h-10 mx-auto text-slate-300" />
                      <p className="text-sm font-bold text-slate-600">لا توجد طلبات استعارة حالية</p>
                      <p className="text-xs text-slate-400">
                        تصفح الفهرس واختر أي كتاب متاح لتقديم طلب استعارة مباشر.
                      </p>
                    </div>
                  ) : (
                    studentRequests.map((req) => (
                      <div
                        key={req.id}
                        className="bg-slate-50 rounded-2xl p-3.5 border border-slate-200 flex items-start justify-between gap-3"
                      >
                        <div className="flex items-start gap-3">
                          {req.book_cover_url ? (
                            <img
                              src={req.book_cover_url}
                              alt={req.book_title}
                              referrerPolicy="no-referrer"
                              className="w-12 h-16 object-cover rounded-lg border border-slate-200 shrink-0"
                            />
                          ) : (
                            <div className="w-12 h-16 bg-white rounded-lg flex items-center justify-center text-slate-400 shrink-0 border border-slate-200">
                              <BookOpen className="w-5 h-5" />
                            </div>
                          )}
                          <div className="space-y-1">
                            <h4 className="text-sm font-bold text-slate-900">{req.book_title}</h4>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-[11px] text-slate-500">
                                تاريخ التقديم: {new Date(req.request_date).toLocaleDateString('ar-SA')}
                              </span>
                              {req.loan_type === 'internal' ? (
                                <span className="inline-flex items-center gap-1 bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-bold px-2 py-0.5 rounded-full">
                                  <School className="w-3 h-3 text-amber-700" />
                                  <span>استعارة داخلية (قاعة المكتبة)</span>
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 bg-blue-100 text-blue-900 border border-blue-200 text-[10px] font-bold px-2 py-0.5 rounded-full">
                                  <Home className="w-3 h-3 text-blue-700" />
                                  <span>استعارة خارجية (للمنزل)</span>
                                </span>
                              )}
                            </div>
                            {req.notes && (
                              <p className="text-[11px] text-slate-600 bg-white p-1.5 rounded-md border border-slate-200/60">
                                ملاحظتك: {req.notes}
                              </p>
                            )}
                            {req.reject_reason && (
                              <p className="text-[11px] text-rose-700 bg-rose-50 p-1.5 rounded-md border border-rose-200">
                                سبب الاعتذار: {req.reject_reason}
                              </p>
                            )}
                          </div>
                        </div>

                        <div>
                          {req.status === 'pending' && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold bg-amber-100 text-amber-800 px-2.5 py-1 rounded-full whitespace-nowrap">
                              <Clock className="w-3 h-3" />
                              <span>قيد المراجعة والاعتماد</span>
                            </span>
                          )}
                          {req.status === 'approved' && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold bg-emerald-100 text-emerald-800 px-2.5 py-1 rounded-full whitespace-nowrap">
                              <CheckCircle2 className="w-3 h-3" />
                              <span>معتمد - جاهز للاستلام</span>
                            </span>
                          )}
                          {req.status === 'rejected' && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold bg-rose-100 text-rose-800 px-2.5 py-1 rounded-full whitespace-nowrap">
                              <XCircle className="w-3 h-3" />
                              <span>تم الاعتذار</span>
                            </span>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </>
              )}

              {/* TAB 2: استعاراتي */}
              {accountActiveTab === 'loans' && (
                <>
                  {studentLoans.length === 0 ? (
                    <div className="text-center py-10 text-slate-400 space-y-2">
                      <BookMarked className="w-10 h-10 mx-auto text-slate-300" />
                      <p className="text-sm font-bold text-slate-600">لا توجد كتب مستعارة حالياً</p>
                      <p className="text-xs text-slate-400">
                        جميع كتبك المستعارة تم إرجاعها للمكتبة.
                      </p>
                    </div>
                  ) : (
                    studentLoans.map((loan) => {
                      const isOverdue =
                        loan.status === 'overdue' ||
                        loan.due_date < new Date().toISOString().split('T')[0];
                      return (
                        <div
                          key={loan.id}
                          className={`rounded-2xl p-4 border transition space-y-2.5 ${
                            isOverdue ? 'border-rose-300 bg-rose-50/30' : 'border-slate-200 bg-slate-50'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <h4 className="text-sm font-bold text-slate-900">{loan.book_title}</h4>
                              <div className="mt-1">
                                {loan.loan_type === 'internal' ? (
                                  <span className="inline-flex items-center gap-1 bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-bold px-2 py-0.5 rounded-full">
                                    <School className="w-3 h-3 text-amber-700" />
                                    <span>استعارة داخلية (قاعة المكتبة)</span>
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 bg-blue-100 text-blue-900 border border-blue-200 text-[10px] font-bold px-2 py-0.5 rounded-full">
                                    <Home className="w-3 h-3 text-blue-700" />
                                    <span>استعارة خارجية (للمنزل)</span>
                                  </span>
                                )}
                              </div>
                            </div>
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                isOverdue
                                  ? 'bg-rose-100 text-rose-800'
                                  : 'bg-emerald-100 text-emerald-800'
                              }`}
                            >
                              {isOverdue ? 'متأخر عن موعد الإرجاع' : 'إعارة نشطة'}
                            </span>
                          </div>

                          <div className="grid grid-cols-2 gap-2 text-xs text-slate-600 bg-white p-2.5 rounded-xl border border-slate-200/60">
                            <div>تاريخ الاستعارة: <strong>{loan.borrow_date}</strong></div>
                            <div>
                              موعد التسليم: <strong className={isOverdue ? 'text-rose-600' : 'text-slate-800'}>{loan.due_date}</strong>
                            </div>
                            <div>رقم الإعارة: <strong className="font-mono">#{loan.id}</strong></div>
                            <div>مرات التجديد: {loan.renewal_count}</div>
                          </div>

                          <p className="text-[11px] text-slate-500">
                            يرجى تسليم الكتاب للمكتبة المدرسية قبل انتهاء موعد الاستحقاق لإتاحته لزملائك الطلاب.
                          </p>
                        </div>
                      );
                    })
                  )}
                </>
              )}

              {/* TAB 3: تغيير كلمة المرور */}
              {accountActiveTab === 'password' && (
                <form onSubmit={handleChangePassword} className="space-y-4 max-w-lg mx-auto py-2">
                  <div className="bg-blue-50/80 border border-blue-200 rounded-2xl p-4 flex items-start gap-3">
                    <KeyRound className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
                    <div className="text-xs text-blue-900 leading-relaxed">
                      <p className="font-bold mb-1">أمان حسابك المكتبي</p>
                      <p className="text-blue-800/90">
                        يمكنك هنا تعيين كلمة مرور خاصة بحسابك. احرص على حفظها لتتمكن من تسجيل الدخول والاطلاع على كتبك وطلباتك في أي وقت.
                      </p>
                    </div>
                  </div>

                  {passwordChangeMessage && (
                    <div
                      className={`p-3.5 rounded-2xl border text-xs font-bold flex items-center gap-2.5 ${
                        passwordChangeMessage.type === 'success'
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                          : 'bg-rose-50 text-rose-800 border-rose-300'
                      }`}
                    >
                      {passwordChangeMessage.type === 'success' ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      ) : (
                        <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                      )}
                      <span>{passwordChangeMessage.text}</span>
                    </div>
                  )}

                  <div className="space-y-3 bg-slate-50 p-4 rounded-2xl border border-slate-200">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        كلمة المرور الحالية (إن وُجدت)
                      </label>
                      <div className="relative">
                        <input
                          type="password"
                          value={currentPassword}
                          onChange={(e) => setCurrentPassword(e.target.value)}
                          placeholder="أدخل كلمة المرور الحالية (اتركها فارغة إن لم تكن تملك كلمة مرور)"
                          className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 focus:ring-2 focus:ring-blue-500 outline-none font-mono"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        كلمة المرور الجديدة *
                      </label>
                      <div className="relative">
                        <input
                          type="password"
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          placeholder="كلمة مرور جديدة (4 خانات على الأقل)"
                          required
                          minLength={4}
                          className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 focus:ring-2 focus:ring-blue-500 outline-none font-mono"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        تأكيد كلمة المرور الجديدة *
                      </label>
                      <div className="relative">
                        <input
                          type="password"
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder="أعد كتابة كلمة المرور الجديدة للتأكيد"
                          required
                          minLength={4}
                          className="w-full bg-white border border-slate-300 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 focus:ring-2 focus:ring-blue-500 outline-none font-mono"
                        />
                      </div>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isChangingPassword}
                    className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-2.5 px-4 rounded-xl text-xs transition flex items-center justify-center gap-2 shadow-xs cursor-pointer disabled:opacity-50"
                  >
                    <KeyRound className="w-4 h-4" />
                    <span>{isChangingPassword ? 'جارٍ حفظ كلمة المرور...' : 'حفظ كلمة المرور الجديدة'}</span>
                  </button>
                </form>
              )}
            </div>

            {/* Modal Footer */}
            <div className="bg-slate-50 p-4 border-t border-slate-200 flex items-center justify-between shrink-0">
              <button
                onClick={() => {
                  setIsAccountModalOpen(false);
                  onLogout();
                }}
                className="text-xs font-bold text-rose-600 hover:text-rose-700 bg-rose-50 hover:bg-rose-100 px-3.5 py-2 rounded-xl transition flex items-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>تسجيل الخروج</span>
              </button>

              <button
                onClick={() => setIsAccountModalOpen(false)}
                className="bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold px-4 py-2 rounded-xl transition cursor-pointer"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Book Detail & Request Borrow Modal */}
      {selectedBookModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white rounded-t-3xl sm:rounded-3xl max-w-lg w-full overflow-hidden shadow-2xl border border-slate-200 animate-in slide-in-from-bottom sm:slide-in-from-bottom-0 sm:zoom-in-95 duration-200 max-h-[92vh] flex flex-col">
            {/* Modal Header */}
            <div className="bg-slate-900 text-white p-4 sm:p-5 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-blue-400" />
                <h3 className="text-sm font-bold">تفاصيل الكتاب وطلب الاستعارة</h3>
              </div>
              <button
                onClick={() => setSelectedBookModal(null)}
                className="text-slate-400 hover:text-white w-8 h-8 flex items-center justify-center rounded-full hover:bg-white/10 text-base cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-4 sm:p-6 space-y-4 overflow-y-auto flex-1 overscroll-contain">
              <div className="flex gap-3 sm:gap-4">
                {selectedBookModal.cover_url ? (
                  <img
                    src={selectedBookModal.cover_url}
                    alt={selectedBookModal.title}
                    referrerPolicy="no-referrer"
                    className="w-20 sm:w-24 h-28 sm:h-34 object-cover rounded-xl border border-slate-200 shrink-0 shadow-xs"
                  />
                ) : (
                  <div className="w-20 sm:w-24 h-28 sm:h-34 bg-slate-100 rounded-xl flex items-center justify-center text-slate-400 shrink-0">
                    <BookOpen className="w-8 h-8" />
                  </div>
                )}

                <div className="space-y-1 sm:space-y-1.5 flex-1 min-w-0">
                  <span className="text-[11px] sm:text-xs font-bold text-blue-600 bg-blue-50 px-2 py-0.5 rounded inline-block">
                    {selectedBookModal.category_name}
                  </span>
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 leading-snug">{selectedBookModal.title}</h3>
                  <p className="text-xs text-slate-600">المؤلف: {selectedBookModal.author}</p>
                  <p className="text-[11px] sm:text-xs text-slate-500">
                    {selectedBookModal.publisher ? `الناشر: ${selectedBookModal.publisher} ` : ''}
                    {selectedBookModal.publish_year ? `(${selectedBookModal.publish_year}م)` : ''}
                  </p>

                  <div className="flex flex-wrap items-center gap-1.5 pt-1 text-xs">
                    <span
                      className={`font-bold px-2 py-0.5 rounded text-[11px] ${
                        selectedBookModal.available_copies > 0
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-rose-100 text-rose-800'
                      }`}
                    >
                      {selectedBookModal.available_copies > 0
                        ? `المتوفر: ${selectedBookModal.available_copies} نسخ`
                        : 'غير متوفر حالياً'}
                    </span>
                    <span className="font-mono text-slate-500 text-[11px] bg-slate-100 px-2 py-0.5 rounded">
                      الرف: {selectedBookModal.shelf_location || 'المكتبة المدرسية'}
                    </span>
                    {(() => {
                      const sticker = getBookStickerCode(selectedBookModal);
                      if (!sticker) return null;
                      return (
                        <span className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-amber-900 bg-amber-100/90 border border-amber-300 px-2 py-0.5 rounded shadow-2xs">
                          <Tag className="w-3 h-3 text-amber-700" />
                          <span>ملصق الكعب: {sticker}</span>
                        </span>
                      );
                    })()}
                  </div>
                </div>
              </div>

              {selectedBookModal.description && (
                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs text-slate-700 leading-relaxed">
                  <h4 className="font-bold text-slate-900 mb-1">نبذة عن الكتاب:</h4>
                  <p>{selectedBookModal.description}</p>
                </div>
              )}

              {/* Borrow Request Form if logged in */}
              {currentUser ? (
                (currentUser.is_search_only || currentUser.role === 'search_only') ? (
                  <div className="bg-purple-50/90 border border-purple-200/90 rounded-2xl p-4 text-right space-y-2.5">
                    <div className="flex items-center gap-2 text-purple-950 font-bold text-xs">
                      <Search className="w-4 h-4 text-purple-600" />
                      <span>حساب مخصص للبحث والاستعلام فقط</span>
                    </div>
                    <p className="text-xs text-purple-800 leading-relaxed">
                      أنت مسجل الدخول بحساب مخصص للبحث والاستعلام في الفهرس الآلي. يمكنك تصفح تفاصيل الكتاب وموقعه في الرف ورمز التصنيف وتوفر النسخ، بينما طلبات الاستعارة غير متاحة لهذا الحساب.
                    </p>
                    <div className="text-[11px] text-purple-700 bg-white/80 p-2.5 rounded-xl border border-purple-200/60 flex items-center gap-2">
                      <span>💡</span>
                      <span>لتقديم طلب استعارة، يرجى تسجيل الدخول بحسابك الطلابي الشخصي أو مراجعة أمين المكتبة في مكتب الإعارة.</span>
                    </div>
                  </div>
                ) : (
                  <div className="bg-blue-50/70 p-3.5 sm:p-4 rounded-2xl border border-blue-200/70 space-y-3">
                    <h4 className="text-xs font-bold text-blue-900">طلب استعارة هذا الكتاب للطالب: {currentUser.full_name}</h4>
                  
                  {/* Select loan type */}
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1.5 flex items-center justify-between">
                      <span>نوع الاستعارة المطلوبة *</span>
                      <span className="text-[10px] text-blue-700 font-medium">حدد نمط الاستفادة من الكتاب</span>
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setRequestLoanType('external')}
                        className={`p-2.5 rounded-xl border text-right transition cursor-pointer flex items-start gap-2.5 ${
                          requestLoanType === 'external'
                            ? 'bg-blue-600 text-white border-blue-600 shadow-2xs ring-2 ring-blue-200'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-blue-50/50'
                        }`}
                      >
                        <Home className={`w-4 h-4 shrink-0 mt-0.5 ${requestLoanType === 'external' ? 'text-white' : 'text-blue-600'}`} />
                        <div>
                          <strong className="text-xs font-bold block">استعارة خارجية (للمنزل)</strong>
                          <span className={`text-[10px] block mt-0.5 ${requestLoanType === 'external' ? 'text-blue-100' : 'text-slate-500'}`}>
                            أخذ الكتاب إلى المنزل للقراءة لمدة أسبوعين
                          </span>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setRequestLoanType('internal')}
                        className={`p-2.5 rounded-xl border text-right transition cursor-pointer flex items-start gap-2.5 ${
                          requestLoanType === 'internal'
                            ? 'bg-amber-600 text-white border-amber-600 shadow-2xs ring-2 ring-amber-200'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-amber-50/50'
                        }`}
                      >
                        <School className={`w-4 h-4 shrink-0 mt-0.5 ${requestLoanType === 'internal' ? 'text-white' : 'text-amber-600'}`} />
                        <div>
                          <strong className="text-xs font-bold block">استعارة داخلية (قاعة المكتبة)</strong>
                          <span className={`text-[10px] block mt-0.5 ${requestLoanType === 'internal' ? 'text-amber-100' : 'text-slate-500'}`}>
                            مطالعة داخل مركز مصادر التعلم لليوم نفسه
                          </span>
                        </div>
                      </button>
                    </div>
                  </div>

                  {/* Civil registry input required for borrowing */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1 flex items-center justify-between">
                        <span className="flex items-center gap-1">
                          <ShieldCheck className="w-3.5 h-3.5 text-blue-600" />
                          <span>السجل المدني للمستعير *</span>
                        </span>
                        <span className="text-[10px] text-emerald-700 font-bold bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded">إلزامي</span>
                      </label>
                      <input
                        type="text"
                        value={requestCivilId}
                        onChange={(e) => {
                          setRequestCivilId(e.target.value);
                          if (civilError) setCivilError(null);
                        }}
                        placeholder="أدخل رقم السجل المدني (10 أرقام)"
                        className="w-full bg-white border border-blue-200 rounded-xl px-3 py-2 text-base sm:text-xs text-slate-900 outline-none focus:ring-2 focus:ring-blue-500 font-mono"
                        required
                      />
                      {civilError && (
                        <p className="mt-1 text-[11px] text-red-600 font-medium flex items-center gap-1">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                          <span>{civilError}</span>
                        </p>
                      )}
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 mb-1 flex items-center justify-between">
                        <span className="flex items-center gap-1">
                          <Phone className="w-3.5 h-3.5 text-blue-600" />
                          <span>رقم الجوال</span>
                        </span>
                        <span className="text-[10px] text-slate-500 font-medium">اختياري للتواصل</span>
                      </label>
                      <input
                        type="text"
                        value={requestPhone}
                        onChange={(e) => {
                          setRequestPhone(e.target.value);
                          if (phoneError) setPhoneError(null);
                        }}
                        placeholder="05xxxxxxxx"
                        className="w-full bg-white border border-blue-200 rounded-xl px-3 py-2 text-base sm:text-xs text-slate-900 outline-none focus:ring-2 focus:ring-blue-500 font-mono"
                      />
                      {phoneError && (
                        <p className="mt-1 text-[11px] text-red-600 font-medium flex items-center gap-1">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                          <span>{phoneError}</span>
                        </p>
                      )}
                    </div>
                  </div>
                  <p className="text-[10px] text-slate-500 -mt-1">
                    يُستخدم السجل المدني لتوثيق الاستعارة في السجل المدرسي، ورقم الجوال للتذكير بموعد الإرجاع.
                  </p>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      ملاحظة أو موضوع بحثك (اختياري):
                    </label>
                    <textarea
                      rows={2}
                      value={requestNotes}
                      onChange={(e) => setRequestNotes(e.target.value)}
                      placeholder="اكتب ملاحظة أو سبب الاستعارة (اختياري)..."
                      className="w-full bg-white border border-blue-200 rounded-xl p-2.5 text-base sm:text-xs text-slate-900 outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>
              )) : (
                <div className="bg-amber-50 p-3 rounded-xl border border-amber-200 text-amber-800 text-xs flex items-center gap-2">
                  <Info className="w-4 h-4 shrink-0 text-amber-600" />
                  <span>لاستعارة هذا الكتاب، يرجى تسجيل الدخول بحساب الطالب أو إنشاء حساب جديد.</span>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="bg-slate-50 p-3.5 sm:p-4 border-t border-slate-200 flex items-center justify-between shrink-0 safe-bottom">
              <button
                onClick={() => setSelectedBookModal(null)}
                className="text-xs text-slate-600 hover:text-slate-900 px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-100 cursor-pointer"
              >
                إغلاق
              </button>

              <div>
                {currentUser ? (
                  (currentUser.is_search_only || currentUser.role === 'search_only') ? (
                    <span className="text-xs font-bold text-purple-900 bg-purple-100 border border-purple-200 px-3.5 py-2 rounded-xl flex items-center gap-1.5 shadow-2xs">
                      <Search className="w-3.5 h-3.5 text-purple-600" />
                      <span>حساب بحث فقط (الاستعارة غير متاحة)</span>
                    </span>
                  ) : (
                    <button
                      onClick={() => handleRequestBorrow(selectedBookModal)}
                      disabled={selectedBookModal.available_copies <= 0 || isSubmittingRequest}
                      className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-4 sm:px-5 py-2.5 rounded-xl shadow-xs transition flex items-center gap-1.5 cursor-pointer disabled:bg-slate-300"
                    >
                      {isSubmittingRequest ? (
                        <span>جاري الإرسال...</span>
                      ) : (
                        <>
                          <BookmarkCheck className="w-4 h-4" />
                          <span>تأكيد طلب الاستعارة</span>
                        </>
                      )}
                    </button>
                  )
                ) : (
                  <button
                    onClick={() => {
                      setSelectedBookModal(null);
                      onLoginClick();
                    }}
                    className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold px-4 sm:px-5 py-2.5 rounded-xl shadow-xs transition flex items-center gap-1.5 cursor-pointer"
                  >
                    <LogIn className="w-4 h-4" />
                    <span>تسجيل الدخول للاستعارة</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Student Settings & Digital Card Modal */}
      <StudentSettingsModal
        isOpen={isSettingsModalOpen}
        onClose={() => setIsSettingsModalOpen(false)}
        currentUser={currentUser}
        studentLoans={studentLoans}
        studentRequests={studentRequests}
        onUpdateUser={onUpdateUser}
        onPreferencesChange={(newPrefs) => setStudentPrefs(newPrefs)}
        librarySettings={librarySettings}
      />

      {/* Secret / Dedicated Supervisor Kiosk Exit Modal */}
      <SupervisorKioskExitModal
        isOpen={isKioskExitModalOpen}
        onClose={() => setIsKioskExitModalOpen(false)}
        deviceId={typeof localStorage !== 'undefined' ? localStorage.getItem('faisal_kiosk_device_id') : null}
        onLogoutSuccess={async () => {
          await clearKioskSessionLocally();
          if (onLogout) {
            onLogout();
          }
        }}
      />
    </div>
  );
};
