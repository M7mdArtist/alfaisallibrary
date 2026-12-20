import React, { useState, useEffect, useMemo, useDeferredValue, lazy, Suspense } from 'react';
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
  HardDrive,
  Heart,
  Bookmark,
  Newspaper,
  ChevronLeft,
  Camera,
  Quote,
  Archive,
  Image as ImageIcon,
  Maximize2,
  Calendar,
  Trash2,
  Edit3,
  RotateCcw
} from 'lucide-react';
import { getUserRoleLabel, isStudentAccount } from '../utils/userRoles';
import { isSafeQuoteImageUrl } from '../utils/quoteImage';
import { Book, Category, User as UserType, BorrowRequest, BorrowRecord, SavedBookItem, SavedBookListType, MagazineQuote } from '../types';
import { matchesArabic, searchAndRankBooks, getBookStickerCode } from '../utils/arabicSearch';
import { sortBooksByShelfLocation } from '../utils/shelfSorter';
import { evaluateExternalBorrowRestriction } from '../utils/borrowRestrictions';
import type { StudentPreferences } from './StudentSettingsModal';
const StudentSettingsModal = lazy(() =>
  import('./StudentSettingsModal').then((m) => ({ default: m.StudentSettingsModal }))
);
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { useDarkMode } from '../hooks/useDarkMode';
import { saveCatalogOffline, getOfflineCatalogMeta } from '../utils/offlineCatalogStorage';
import { PWAInstallButton } from './PWAInstallButton';
import { SupervisorKioskExitModal } from './SupervisorKioskExitModal';
import { UserAvatar } from './UserAvatar';
import { AvatarUploaderControl } from './AvatarUploaderControl';
import { clearKioskSessionLocally } from '../utils/kioskPersistence';
import { getStoredAuthHeaders } from '../utils/authInterceptor';

interface StudentPortalProps {
  books: Book[];
  categories: Category[];
  currentUser: UserType | null;
  studentRequests: BorrowRequest[];
  studentLoans: BorrowRecord[];
  savedBooks?: SavedBookItem[];
  studentQuotes?: MagazineQuote[];
  approvedQuotesFeed?: MagazineQuote[];
  quotesFeedAllowed?: boolean;
  siteSettings?: Record<string, any> | null;
  onLoginClick: () => void;
  onRegisterClick: () => void;
  onSupervisorLoginClick?: () => void;
  onLogout: () => void;
  onSubmitBorrowRequest: (
    bookId: number,
    notes?: string,
    phone?: string,
    loanType?: 'external' | 'internal',
    civilId?: string,
    requestedDays?: number,
    pledgeAccepted?: boolean
  ) => Promise<boolean>;
  onToggleSavedBook?: (
    bookId: number,
    listType: SavedBookListType
  ) => Promise<{ saved: boolean; message?: string } | null>;
  onRefreshStudentData: () => void;
  onUpdateUser?: (user: UserType) => void;
  magazinesEnabled?: boolean;
  magazineQuotesEnabled?: boolean;
  onOpenMagazines?: () => void;
  onOpenMagazineQuoteSubmit?: () => void;
}

export const StudentPortal: React.FC<StudentPortalProps> = ({
  books,
  categories,
  currentUser,
  studentRequests,
  studentLoans,
  savedBooks = [],
  studentQuotes = [],
  approvedQuotesFeed = [],
  quotesFeedAllowed = false,
  siteSettings = null,
  onLoginClick,
  onRegisterClick,
  onLogout,
  onSubmitBorrowRequest,
  onToggleSavedBook,
  onRefreshStudentData,
  onUpdateUser,
  magazinesEnabled = false,
  magazineQuotesEnabled = false,
  onOpenMagazines,
  onOpenMagazineQuoteSubmit,
}) => {
  const readingGroupName =
    String(siteSettings?.reading_group_name || '').trim() || 'مجموعة القراءة';
  const { isDark } = useDarkMode();
  // Search & Filter State
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategories, setSelectedCategories] = useState<number[]>([]);
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [onlyExternalBorrowable, setOnlyExternalBorrowable] = useState(false);
  const [listFilter, setListFilter] = useState<'all' | 'favorites' | 'read_later'>('all');

  const toggleCategoryFilter = (catId: number) => {
    setSelectedCategories((prev) =>
      prev.includes(catId) ? prev.filter((id) => id !== catId) : [...prev, catId]
    );
  };

  // Modals
  const [isAccountModalOpen, setIsAccountModalOpen] = useState(false);
  const [accountActiveTab, setAccountActiveTab] = useState<
    'requests' | 'loans' | 'quotes' | 'quotes_feed' | 'favorites' | 'read_later' | 'avatar' | 'password' | 'settings'
  >('requests');
  const [quotesFeedSearch, setQuotesFeedSearch] = useState('');
  const [quoteImageLightboxUrl, setQuoteImageLightboxUrl] = useState<string | null>(null);
  const [quoteActionNotice, setQuoteActionNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [confirmDeleteStudentQuoteId, setConfirmDeleteStudentQuoteId] = useState<number | null>(null);
  const [deletingStudentQuoteId, setDeletingStudentQuoteId] = useState<number | null>(null);
  const [editingQuote, setEditingQuote] = useState<MagazineQuote | null>(null);
  const [editQuoteText, setEditQuoteText] = useState('');
  const [editBookTitle, setEditBookTitle] = useState('');
  const [editPageNumber, setEditPageNumber] = useState('');
  const [editQuoteCategory, setEditQuoteCategory] = useState('');
  const [editClassGrade, setEditClassGrade] = useState('');
  const [editClassSection, setEditClassSection] = useState('');
  const [editSubmittedByName, setEditSubmittedByName] = useState('');
  const [editQuoteError, setEditQuoteError] = useState<string | null>(null);
  const [savingEditQuote, setSavingEditQuote] = useState(false);

  const openEditQuoteModal = (quote: MagazineQuote) => {
    setEditingQuote(quote);
    setEditQuoteText(quote.quote_text || '');
    setEditBookTitle(quote.book_title || quote.quote_source || '');
    setEditPageNumber(quote.page_number || '');
    setEditQuoteCategory(quote.quote_category || '');
    setEditClassGrade(quote.class_grade || '');
    setEditClassSection(quote.class_section || '');
    setEditSubmittedByName(quote.submitted_by_name || currentUser?.full_name || '');
    setEditQuoteError(null);
  };

  const handleStudentResubmitQuote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingQuote) return;
    setEditQuoteError(null);
    if (editQuoteText.trim().length < 5) {
      setEditQuoteError('يرجى كتابة نص الاقتباس (5 أحرف على الأقل).');
      return;
    }
    if (editBookTitle.trim().length < 2) {
      setEditQuoteError('يرجى إدخال اسم الكتاب أو المصدر.');
      return;
    }
    setSavingEditQuote(true);
    try {
      const res = await fetch(`/api/magazines/quotes/${editingQuote.id}/resubmit`, {
        method: 'PUT',
        headers: {
          ...getStoredAuthHeaders(),
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          quote_text: editQuoteText.trim(),
          book_title: editBookTitle.trim(),
          page_number: editPageNumber.trim(),
          quote_category: editQuoteCategory.trim(),
          class_grade: editClassGrade.trim(),
          class_section: editClassSection.trim(),
          submitted_by_name: editSubmittedByName.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || 'تعذر إعادة إرسال الاقتباس.');
      }
      setEditingQuote(null);
      setQuoteActionNotice({
        type: 'success',
        text: data?.message || 'تم تعديل الاقتباس وإعادة إرساله للمراجعة بنجاح.',
      });
      onRefreshStudentData();
    } catch (err: any) {
      setEditQuoteError(err?.message || 'حدث خطأ أثناء إعادة إرسال الاقتباس.');
    } finally {
      setSavingEditQuote(false);
    }
  };

  const handleStudentDeleteRejectedQuote = async (quoteId: number) => {
    setDeletingStudentQuoteId(quoteId);
    setQuoteActionNotice(null);
    try {
      const res = await fetch(`/api/magazines/quotes/${quoteId}/student`, {
        method: 'DELETE',
        headers: {
          ...getStoredAuthHeaders(),
        },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || 'تعذر حذف الاقتباس من حسابك.');
      }
      setConfirmDeleteStudentQuoteId(null);
      setQuoteActionNotice({
        type: 'success',
        text: data?.message || 'تم حذف الاقتباس من حسابك وحفظه في سجل الإدارة.',
      });
      onRefreshStudentData();
    } catch (err: any) {
      setQuoteActionNotice({
        type: 'error',
        text: err?.message || 'حدث خطأ أثناء حذف الاقتباس.',
      });
    } finally {
      setDeletingStudentQuoteId(null);
    }
  };
  const [selectedBookModal, setSelectedBookModal] = useState<Book | null>(null);
  const [showInlineAvatarEditor, setShowInlineAvatarEditor] = useState(false);

  useEffect(() => {
    if (isAccountModalOpen && currentUser) {
      onRefreshStudentData();
    }
  }, [isAccountModalOpen, currentUser?.id]);

  // Student Profile & Settings State
  const [isSettingsModalOpen, setIsSettingsModalOpen] = useState(false);
  const [librarySettings, setLibrarySettings] = useState<any>(siteSettings);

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

  // Sync library settings from parent App and refresh only when needed
  useEffect(() => {
    if (siteSettings) {
      setLibrarySettings(siteSettings);
    }
  }, [siteSettings]);

  useEffect(() => {
    if (siteSettings && !isSettingsModalOpen) return;
    fetch('/api/settings', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) setLibrarySettings(data);
      })
      .catch(() => {});
  }, [isSettingsModalOpen, siteSettings]);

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
        headers: {
          ...getStoredAuthHeaders(),
          'Content-Type': 'application/json',
        },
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
  const defaultExternalLoanDays = useMemo(() => {
    const parsed = parseInt(String(librarySettings?.default_loan_days || '14'), 10);
    return Number.isFinite(parsed) && parsed >= 1 && parsed <= 365 ? parsed : 14;
  }, [librarySettings?.default_loan_days]);
  const [requestDays, setRequestDays] = useState<number>(() =>
    (studentPrefs.defaultLoanType || 'external') === 'internal' ? 0 : 14
  );
  const [isCustomRequestDays, setIsCustomRequestDays] = useState(false);
  const [customRequestDaysValue, setCustomRequestDaysValue] = useState('10');
  const [durationError, setDurationError] = useState<string | null>(null);
  const [civilError, setCivilError] = useState<string | null>(null);
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [pledgeAccepted, setPledgeAccepted] = useState(false);
  const [pledgeError, setPledgeError] = useState<string | null>(null);
  const [isSubmittingRequest, setIsSubmittingRequest] = useState(false);
  const [requestSuccessNotice, setRequestSuccessNotice] = useState<string | null>(null);

  const borrowingPledgeText = useMemo(() => {
    const customText = String(librarySettings?.borrowing_terms_pledge || '').trim();
    return (
      customText ||
      'أتعهد أنا المستعير أن أحافظ على الكتاب المعار وسلامته، وأن أعيده للمكتبة قبل انتهاء موعد الاستحقاق.'
    );
  }, [librarySettings?.borrowing_terms_pledge]);

  useEffect(() => {
    if (currentUser) {
      setRequestCivilId(currentUser.student_id || '');
      if (currentUser.phone) setRequestPhone(currentUser.phone);
    }
  }, [currentUser]);

  const selectedBookExternalRestriction = useMemo(
    () =>
      evaluateExternalBorrowRestriction(selectedBookModal, librarySettings, {
        isStaffAction: false,
      }),
    [selectedBookModal, librarySettings]
  );

  useEffect(() => {
    if (selectedBookModal) {
      const restriction = evaluateExternalBorrowRestriction(selectedBookModal, librarySettings, {
        isStaffAction: false,
      });
      const preferredType = restriction.blocked
        ? 'internal'
        : studentPrefs.defaultLoanType || 'external';
      setRequestLoanType(preferredType);
      setRequestDays(preferredType === 'internal' ? 0 : defaultExternalLoanDays);
      setIsCustomRequestDays(false);
      setCustomRequestDaysValue(preferredType === 'internal' ? '2' : String(defaultExternalLoanDays));
      setDurationError(null);
      setCivilError(null);
      setPhoneError(null);
      setPledgeAccepted(false);
      setPledgeError(null);
    }
  }, [selectedBookModal, studentPrefs.defaultLoanType, defaultExternalLoanDays, librarySettings]);

  useEffect(() => {
    if (selectedBookExternalRestriction.blocked && requestLoanType === 'external') {
      setRequestLoanType('internal');
      setRequestDays(0);
      setIsCustomRequestDays(false);
      setDurationError(null);
    }
  }, [selectedBookExternalRestriction.blocked, requestLoanType]);

  const effectiveRequestDays = useMemo(() => {
    const min = requestLoanType === 'internal' ? 0 : 1;
    if (isCustomRequestDays) {
      const parsed = parseInt(customRequestDaysValue, 10);
      if (Number.isNaN(parsed)) return min;
      return Math.max(min, Math.min(365, parsed));
    }
    return Math.max(min, Math.min(365, requestDays));
  }, [isCustomRequestDays, customRequestDaysValue, requestDays, requestLoanType]);

  const expectedReturnDateLabel = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + effectiveRequestDays);
    return d.toLocaleDateString('ar-SA', { weekday: 'long', year: 'numeric', month: 'short', day: 'numeric' });
  }, [effectiveRequestDays]);

  const isSearchOnlyUser = Boolean(currentUser && (currentUser.is_search_only || currentUser.role === 'search_only'));
  const isStudentRole = isStudentAccount(currentUser);
  const allowStudentAvatarChange = !isStudentRole || librarySettings?.student_allow_avatar_change !== 'false';
  const allowStudentSavedBooks = !isStudentRole || librarySettings?.student_allow_saved_books !== 'false';
  const allowStudentRequests = !isStudentRole || librarySettings?.portal_allow_student_requests !== 'false';
  const allowStudentPasswordTab =
    !isStudentRole ||
    (librarySettings?.student_show_password !== 'false' && librarySettings?.student_allow_password_change !== 'false');
  const allowStudentSettingsAccess =
    !isStudentRole || librarySettings?.student_show_settings_btn !== 'false';

  const favoriteBookIds = useMemo(
    () => new Set(savedBooks.filter((s) => s.list_type === 'favorite').map((s) => s.book_id)),
    [savedBooks]
  );

  const readLaterBookIds = useMemo(
    () => new Set(savedBooks.filter((s) => s.list_type === 'read_later').map((s) => s.book_id)),
    [savedBooks]
  );

  const favoriteBooks = useMemo(() => {
    const bookMap = new Map(books.map((b) => [b.id, b]));
    return savedBooks
      .filter((s) => s.list_type === 'favorite')
      .map((s) => bookMap.get(s.book_id))
      .filter((b): b is Book => Boolean(b));
  }, [books, savedBooks]);

  const readLaterBooks = useMemo(() => {
    const bookMap = new Map(books.map((b) => [b.id, b]));
    return savedBooks
      .filter((s) => s.list_type === 'read_later')
      .map((s) => bookMap.get(s.book_id))
      .filter((b): b is Book => Boolean(b));
  }, [books, savedBooks]);

  useEffect(() => {
    if (!currentUser || isSearchOnlyUser || !allowStudentSavedBooks) {
      setListFilter('all');
    }
  }, [currentUser, isSearchOnlyUser, allowStudentSavedBooks]);

  useEffect(() => {
    if (!allowStudentAvatarChange) {
      setShowInlineAvatarEditor(false);
      if (accountActiveTab === 'avatar') {
        setAccountActiveTab('requests');
      }
    }
    if (!allowStudentSavedBooks && (accountActiveTab === 'favorites' || accountActiveTab === 'read_later')) {
      setAccountActiveTab('requests');
    }
    if (!allowStudentPasswordTab && accountActiveTab === 'password') {
      setAccountActiveTab('requests');
    }
    if (isSearchOnlyUser && accountActiveTab === 'quotes') {
      setAccountActiveTab('requests');
    }
  }, [allowStudentAvatarChange, allowStudentSavedBooks, allowStudentPasswordTab, isSearchOnlyUser, accountActiveTab]);

  const deferredSearchQuery = useDeferredValue(searchQuery);

  // Filter books with Arabic linguistic normalization and high-precision relevance ranking
  const filteredBooks = useMemo(() => {
    let result = books;
    if (listFilter === 'favorites') {
      result = result.filter((b) => favoriteBookIds.has(b.id));
    } else if (listFilter === 'read_later') {
      result = result.filter((b) => readLaterBookIds.has(b.id));
    }
    if (selectedCategories.length > 0) {
      result = result.filter(
        (b) => b.category_id !== undefined && b.category_id !== null && selectedCategories.includes(b.category_id)
      );
    }
    if (onlyAvailable) {
      result = result.filter((b) => b.available_copies > 0);
    }
    if (onlyExternalBorrowable) {
      result = result.filter(
        (b) =>
          b.available_copies > 0 &&
          !evaluateExternalBorrowRestriction(b, librarySettings, { isStaffAction: false }).blocked
      );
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
  }, [books, listFilter, favoriteBookIds, readLaterBookIds, selectedCategories, onlyAvailable, onlyExternalBorrowable, librarySettings, deferredSearchQuery, studentPrefs.defaultSort]);

  // Incremental rendering window to keep DOM lightweight on low-end school devices
  const PAGE_SIZE = 24;
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [searchQuery, listFilter, selectedCategories, onlyAvailable, onlyExternalBorrowable, studentPrefs.defaultSort, studentPrefs.cardDensity]);

  const visibleBooks = useMemo(
    () => filteredBooks.slice(0, visibleCount),
    [filteredBooks, visibleCount]
  );

  const pendingRequestedBookIds = useMemo(
    () => new Set(studentRequests.filter((r) => r.status === 'pending').map((r) => r.book_id)),
    [studentRequests]
  );

  const pendingRequestsCount = studentRequests.filter((r) => r.status === 'pending').length;
  const activeStudentLoans = useMemo(
    () =>
      studentLoans.filter(
        (l) => l.status === 'active' || l.status === 'renewed' || l.status === 'overdue'
      ),
    [studentLoans]
  );
  const returnedStudentLoans = useMemo(
    () => studentLoans.filter((l) => l.status === 'returned'),
    [studentLoans]
  );
  const activeLoansCount = activeStudentLoans.length;
  const totalAccountBadge = pendingRequestsCount + activeLoansCount;

  const [savedToast, setSavedToast] = useState<string | null>(null);

  const handleToggleBookSave = async (
    e: React.MouseEvent | null,
    book: Book,
    listType: SavedBookListType
  ) => {
    if (e) e.stopPropagation();
    if (!currentUser) {
      onLoginClick();
      return;
    }
    if (isSearchOnlyUser || !onToggleSavedBook) return;
    if (!allowStudentSavedBooks) {
      setSavedToast('تم تعطيل قوائم المفضلة والقراءة لاحقاً للطلاب من إعدادات المكتبة.');
      setTimeout(() => setSavedToast(null), 2800);
      return;
    }
    playSoftTone(580);
    const res = await onToggleSavedBook(book.id, listType);
    if (res?.message) {
      setSavedToast(`${res.message}: "${book.title}"`);
      setTimeout(() => setSavedToast(null), 2600);
    }
  };

  const handleRequestBorrow = async (book: Book) => {
    if (!currentUser) {
      onLoginClick();
      return;
    }

    if (currentUser.is_search_only || currentUser.role === 'search_only') {
      setBorrowErrorNotice('عذراً: هذا الحساب مخصص للبحث في الفهرس فقط ولا يمكنه تقديم طلبات استعارة.');
      return;
    }

    if (!allowStudentRequests) {
      setBorrowErrorNotice('تم تعطيل تقديم طلبات الاستعارة الإلكترونية للطلاب حالياً من إعدادات المكتبة. يرجى مراجعة مكتب الإعارة.');
      return;
    }

    const restriction = evaluateExternalBorrowRestriction(book, librarySettings, {
      isStaffAction: false,
    });
    if (requestLoanType === 'external' && restriction.blocked) {
      setBorrowErrorNotice(restriction.reason);
      setRequestLoanType('internal');
      setRequestDays(0);
      setIsCustomRequestDays(false);
      return;
    }

    const studentCivil = requestCivilId.trim() || currentUser.student_id?.trim() || '';
    if (!studentCivil) {
      setCivilError('السجل المدني إلزامي لإتمام طلب الاستعارة وتوثيق الهوية');
      return;
    }

    const minDays = requestLoanType === 'internal' ? 0 : 1;
    let chosenDays = requestDays;
    if (isCustomRequestDays) {
      const parsed = parseInt(customRequestDaysValue, 10);
      if (Number.isNaN(parsed) || parsed < minDays || parsed > 365) {
        setDurationError(
          requestLoanType === 'internal'
            ? 'يرجى إدخال عدد أيام صحيح بين 0 (نفس اليوم) و 365 يوماً'
            : 'يرجى إدخال عدد أيام صحيح بين 1 و 365 يوماً'
        );
        return;
      }
      chosenDays = parsed;
    }

    if (!pledgeAccepted) {
      setPledgeError('يرجى الموافقة على تعهد المحافظة على الكتاب قبل تأكيد الاستعارة');
      return;
    }

    setDurationError(null);
    setCivilError(null);
    setPhoneError(null);
    setPledgeError(null);
    setBorrowErrorNotice(null);

    const studentPhone = requestPhone.trim() || currentUser.phone?.trim() || '';
    const durationText = chosenDays === 0 ? 'نفس اليوم' : `${chosenDays} يوم`;

    setIsSubmittingRequest(true);
    setRequestSuccessNotice(null);
    try {
      const ok = await onSubmitBorrowRequest(
        book.id,
        requestNotes,
        studentPhone,
        requestLoanType,
        studentCivil,
        chosenDays,
        true
      );
      if (ok) {
        setRequestSuccessNotice(
          requestLoanType === 'internal'
            ? `تم إرسال طلب استعارة داخلية لكتاب "${book.title}" لمدة (${durationText}) بنجاح! سيتم مراجعته واعتماده للمطالعة داخل القاعة.`
            : `تم إرسال طلب استعارة خارجية لكتاب "${book.title}" لمدة (${durationText}) بنجاح! سيتم مراجعته واعتماده.`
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
    <div
      className={`min-h-dvh pb-20 sm:pb-16 flex flex-col transition-colors duration-200 ${
        !isDark && studentPrefs.colorTheme === 'warm'
          ? 'bg-amber-50/40 text-stone-900'
          : 'app-page-bg bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100'
      }`}
    >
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

      {/* Saved Book Toast */}
      {savedToast && (
        <div className="fixed bottom-20 sm:bottom-5 left-1/2 -translate-x-1/2 z-[60] bg-slate-900 dark:bg-slate-800 text-white text-xs font-bold px-4 py-2.5 rounded-full shadow-lg border border-slate-700 flex items-center gap-2 animate-in fade-in max-w-[92vw]">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="max-w-xs sm:max-w-md truncate">{savedToast}</span>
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
      <header className="site-header bg-white dark:bg-slate-900 border-b border-slate-200/80 dark:border-slate-800 relative sm:sticky top-0 z-40 shadow-xs transition-colors duration-200">
        <div className="max-w-6xl mx-auto px-3 sm:px-6 py-2 sm:py-3 flex items-center justify-between gap-2 sm:gap-4">
          {/* Right: School Name & Official Logo */}
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
            <img
              src="/logo.png"
              alt="شعار مكتبة ثانوية الفيصل"
              width={40}
              height={40}
              decoding="async"
              className="w-8 h-8 sm:w-10 sm:h-10 object-contain rounded-xl bg-white p-0.5 border border-slate-200/80 shadow-xs shrink-0"
            />
            <div className="min-w-0">
              <h1 className="site-header-title text-sm sm:text-lg font-bold text-slate-900 dark:text-slate-100 leading-tight truncate">مكتبة ثانوية الفيصل</h1>
              <p className="site-header-subtitle text-[10px] text-slate-500 dark:text-slate-400 hidden sm:block">البوابة المدرسية الرقمية للبحث والاستعارة</p>
            </div>
          </div>

          {/* Left: Magazine Link (desktop) + PWA Install + Login / Profile Button */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {magazinesEnabled && !isSearchOnlyUser && onOpenMagazines && (
              <button
                id="btn-header-alfaisal-magazine"
                type="button"
                onClick={onOpenMagazines}
                className="site-header-action-btn hidden sm:flex items-center justify-center gap-1.5 bg-slate-50 dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 hover:border-blue-300 dark:hover:border-blue-500 text-slate-800 dark:text-slate-100 min-h-[40px] px-3 py-1.5 rounded-xl transition cursor-pointer text-xs font-bold whitespace-nowrap shrink-0"
              >
                <Newspaper className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                <span>مجلة الفيصل</span>
              </button>
            )}

            {quotesFeedAllowed && !isSearchOnlyUser && currentUser && (
              <button
                id="btn-header-reading-group-quotes"
                type="button"
                onClick={() => {
                  setAccountActiveTab('quotes_feed');
                  setIsAccountModalOpen(true);
                  onRefreshStudentData();
                }}
                className="site-header-action-btn hidden sm:flex items-center justify-center gap-1.5 bg-teal-50 dark:bg-teal-950/60 hover:bg-teal-100 dark:hover:bg-teal-900/70 border border-teal-200 dark:border-teal-800 text-teal-800 dark:text-teal-200 min-h-[40px] px-3 py-1.5 rounded-xl transition cursor-pointer text-xs font-bold whitespace-nowrap shrink-0"
              >
                <Sparkles className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
                <span>اقتباسات القراءة</span>
              </button>
            )}

            {/* PWA Install Button (Compact in Header) */}
            <PWAInstallButton variant="header" />

            {currentUser ? (
              (currentUser.is_search_only || currentUser.role === 'search_only') ? (
                /* Pure & Ultra-Simple Search Header: NO Settings, NO Avatar/Profile, NO Public Logout */
                <div className="flex items-center gap-1.5 sm:gap-2">
                  <span className="text-[11px] font-bold text-purple-900 dark:text-purple-200 bg-purple-50 dark:bg-purple-950/60 border border-purple-200/90 dark:border-purple-800/70 px-2.5 sm:px-3 py-1.5 rounded-full flex items-center gap-1.5 shadow-2xs">
                    <Search className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400 shrink-0" />
                    <span className="hidden xs:inline">فهرس البحث الآلي المباشر</span>
                    <span className="xs:hidden">بحث آلي</span>
                  </span>

                  {/* Discreet Supervisor Lock Button (Requires Supervisor credentials to unlock and exit) */}
                  <button
                    onClick={() => setIsKioskExitModalOpen(true)}
                    title="تسجيل خروج جهاز البحث (خاص بمسؤول المكتبة)"
                    className="site-header-action-btn w-10 h-10 sm:w-8 sm:h-8 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 flex items-center justify-center transition cursor-pointer border border-slate-200/80 dark:border-slate-700 shadow-2xs"
                  >
                    <Lock className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-1.5 sm:gap-2">
                  {/* Dedicated Student Settings Button */}
                  {allowStudentSettingsAccess && (
                    <button
                      id="btn-student-settings-nav"
                      onClick={() => setIsSettingsModalOpen(true)}
                      title="إعدادات وتفضيلات الطالب والبطاقة الرقمية"
                      className="site-header-action-btn flex items-center justify-center gap-1.5 bg-slate-50 dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 hover:border-blue-300 dark:hover:border-blue-500 text-slate-700 dark:text-slate-200 hover:text-blue-700 dark:hover:text-blue-300 min-w-[40px] min-h-[40px] sm:min-w-0 sm:min-h-0 px-2.5 sm:px-3 py-1.5 rounded-full transition cursor-pointer text-xs font-bold shadow-2xs group"
                    >
                      <Settings className="w-4 h-4 text-blue-600 dark:text-blue-400 site-header-settings-gear-icon group-hover:rotate-45 transition-transform" />
                      <span className="hidden sm:inline">الإعدادات</span>
                    </button>
                  )}

                  {/* User Profile Picture/Avatar Button - Clicking opens Requests & Loans */}
                  <button
                    id="btn-student-profile-avatar"
                    onClick={() => {
                      setIsAccountModalOpen(true);
                      onRefreshStudentData();
                    }}
                    title={allowStudentAvatarChange ? 'اضغط لعرض حسابك وتغيير صورتك الشخصية واستعاراتك' : 'اضغط لعرض حسابك واستعاراتك'}
                    className="site-header-profile-chip flex items-center gap-2.5 bg-slate-50 dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 hover:border-blue-300 dark:hover:border-blue-500 min-h-[40px] px-2 sm:px-3 py-1 rounded-full transition cursor-pointer group shadow-2xs"
                  >
                    <div className="relative">
                      <UserAvatar
                        user={currentUser}
                        sizeClass="w-8 h-8"
                        className="site-header-avatar shadow-xs ring-2 ring-white dark:ring-slate-900"
                      />
                      {totalAccountBadge > 0 && (
                        <span className="site-header-avatar-badge absolute -top-1 -right-1 bg-rose-500 text-white text-[9px] font-bold w-4 h-4 rounded-full flex items-center justify-center border-2 border-white dark:border-slate-900">
                          {totalAccountBadge}
                        </span>
                      )}
                    </div>
                    <div className="text-right hidden sm:block">
                      <span className="site-header-profile-name text-xs font-bold text-slate-800 dark:text-slate-100 block leading-tight max-w-[120px] truncate group-hover:text-blue-700 dark:group-hover:text-blue-300">
                        {currentUser.full_name}
                      </span>
                      <span className="site-header-profile-role text-[10px] text-slate-500 dark:text-slate-400 block">
                        {isStudentAccount(currentUser) ? (currentUser.grade_section || 'حسابي واستعاراتي') : getUserRoleLabel(currentUser)}
                      </span>
                    </div>
                  </button>
                </div>
              )
            ) : (
              /* Not Logged In: Prominent Login Button at Top Left */
              <div className="flex items-center gap-1.5 sm:gap-2">
                <button
                  id="btn-student-top-login"
                  onClick={onLoginClick}
                  className="bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-bold min-h-[40px] px-3 sm:px-4 py-2 rounded-xl shadow-xs transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <LogIn className="w-4 h-4" />
                  <span>تسجيل الدخول</span>
                </button>
                <button
                  id="btn-student-top-register"
                  onClick={onRegisterClick}
                  className="site-header-action-btn bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs sm:text-sm font-bold min-h-[40px] px-3 sm:px-3.5 py-2 rounded-xl transition hidden xs:flex items-center gap-1.5 cursor-pointer border border-transparent dark:border-slate-700 whitespace-nowrap"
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
      <main className="flex-1 max-w-6xl w-full mx-auto px-3.5 sm:px-6">
        {/* CENTERED LARGE SEARCH ENGINE */}
        <section className="pt-4 sm:pt-9 pb-4 sm:pb-8 text-center max-w-3xl mx-auto">
          <div className="mb-2.5 sm:mb-4 flex justify-center">
            <img
              src="/logo.png"
              alt="شعار مكتبة ثانوية الفيصل"
              width={224}
              height={224}
              decoding="async"
              fetchPriority="high"
              className="w-20 h-20 sm:w-48 sm:h-48 md:w-56 md:h-56 object-contain rounded-2xl sm:rounded-3xl bg-white p-1.5 sm:p-3 shadow-sm border border-slate-200/80"
            />
          </div>
          <h2 className="text-xl sm:text-3xl font-extrabold text-slate-900 dark:text-slate-50 tracking-tight mb-1 sm:mb-2">
            ابحث في مكتبة ثانوية الفيصل
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mb-4 sm:mb-8 max-w-xl mx-auto">
            ابحث عن الكتب والمراجع المدرسية، واكتشف أماكن الرفوف وتوفر النسخ فورياً
          </p>

          {/* Big Search Bar */}
          <div className="relative max-w-2xl mx-auto w-full group">
            <Search className="w-5 h-5 sm:w-6 sm:h-6 text-slate-400 dark:text-slate-500 absolute right-3.5 sm:right-4 top-1/2 -translate-y-1/2 pointer-events-none group-focus-within:text-blue-600 dark:group-focus-within:text-blue-400 transition" />
            <input
              id="input-student-search-central"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ابحث بالعنوان، المؤلف، ملصق الكعب، أو الرف..."
              className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 group-hover:border-slate-400 dark:group-hover:border-slate-600 rounded-2xl pr-11 sm:pr-14 pl-11 sm:pl-12 py-3 sm:py-4 text-base sm:text-lg text-slate-900 dark:text-slate-100 shadow-sm focus:shadow-md focus:border-blue-500 dark:focus:border-blue-400 focus:ring-4 focus:ring-blue-100 dark:focus:ring-blue-900/40 outline-none transition placeholder:text-slate-400 dark:placeholder:text-slate-500"
              autoComplete="off"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute left-2 sm:left-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 w-10 h-10 sm:w-7 sm:h-7 flex items-center justify-center rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-sm cursor-pointer"
                title="مسح البحث"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Primary Main-Screen Entry Buttons for Al-Faisal Weekly Magazine & Reading Group Quotes */}
          {!isSearchOnlyUser && ((magazinesEnabled && onOpenMagazines) || (quotesFeedAllowed && currentUser)) && (
            <div className="mt-3 sm:mt-4 flex flex-wrap items-center justify-center gap-2 sm:gap-2.5">
              {magazinesEnabled && onOpenMagazines && (
                <button
                  id="btn-main-alfaisal-magazine"
                  type="button"
                  onClick={onOpenMagazines}
                  className="bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-bold px-4 sm:px-5 py-2.5 rounded-xl shadow-xs transition inline-flex items-center justify-center gap-1.5 sm:gap-2 cursor-pointer whitespace-nowrap shrink-0 min-h-[44px] flex-1 sm:flex-initial max-w-[220px]"
                >
                  <Newspaper className="w-4 h-4 shrink-0" />
                  <span>مجلة الفيصل</span>
                  <ChevronLeft className="w-4 h-4 shrink-0" />
                </button>
              )}

              {quotesFeedAllowed && currentUser && (
                <button
                  id="btn-main-reading-group-quotes"
                  type="button"
                  onClick={() => {
                    setAccountActiveTab('quotes_feed');
                    setIsAccountModalOpen(true);
                    onRefreshStudentData();
                  }}
                  className="bg-teal-600 hover:bg-teal-700 text-white text-xs sm:text-sm font-bold px-4 sm:px-5 py-2.5 rounded-xl shadow-xs transition inline-flex items-center justify-center gap-1.5 sm:gap-2 cursor-pointer whitespace-nowrap shrink-0 min-h-[44px] flex-1 sm:flex-initial max-w-[260px]"
                >
                  <BookOpen className="w-4 h-4 shrink-0" />
                  <span className="truncate">اقتباسات {readingGroupName} ({approvedQuotesFeed.length})</span>
                  <ChevronLeft className="w-4 h-4 shrink-0" />
                </button>
              )}
            </div>
          )}

          {/* Library Schedule & Announcement Banner (from Admin Settings) */}
          {librarySettings?.status_banner_message && (
            <div className="mt-3.5 bg-blue-50/90 dark:bg-blue-950/40 border border-blue-200/90 dark:border-blue-800/70 rounded-2xl p-2.5 sm:px-4 text-xs flex items-center justify-between gap-3 text-blue-900 dark:text-blue-200 max-w-2xl mx-auto shadow-2xs">
              <div className="flex items-center gap-2 text-right">
                <Info className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                <span className="font-medium text-[11px] sm:text-xs leading-relaxed">
                  {librarySettings.status_banner_message}
                </span>
              </div>
              {librarySettings.library_status && librarySettings.library_status !== 'open' && (
                <span className="text-[10px] bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 font-bold px-2 py-0.5 rounded-full shrink-0">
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
              <div className="inline-flex items-center gap-2 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 px-3.5 py-1.5 rounded-full text-xs border border-slate-200/90 dark:border-slate-700 shadow-2xs">
                <Search className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400 shrink-0" />
                <span className="font-bold text-slate-900 dark:text-slate-100">شاشة البحث الآلي في فهرس المكتبة</span>
                <span className="text-slate-400">•</span>
                {isOnline ? (
                  <span className="text-[10px] text-emerald-700 dark:text-emerald-400 font-bold flex items-center gap-1">
                    <Wifi className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                    <span>متصل</span>
                  </span>
                ) : (
                  <span className="text-[10px] text-amber-700 dark:text-amber-400 font-bold flex items-center gap-1 animate-pulse">
                    <WifiOff className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                    <span>يعمل بدون نت</span>
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Category Filter Pills & Availability Checkbox (Single-row swipe strip on mobile, wrapped on sm+) */}
          <div className="mt-4 sm:mt-5 flex flex-nowrap sm:flex-wrap items-center justify-start sm:justify-center gap-2 overflow-x-auto sm:overflow-visible scrollbar-none -mx-3.5 px-3.5 sm:mx-0 sm:px-0 py-1 touch-pan-x">
            <button
              type="button"
              onClick={() => setSelectedCategories([])}
              className={`min-h-[40px] sm:min-h-0 px-3.5 sm:px-3 py-1.5 rounded-full text-xs font-bold transition cursor-pointer shrink-0 ${
                selectedCategories.length === 0
                  ? 'bg-slate-900 dark:bg-blue-600 text-white shadow-xs'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              جميع الكتب ({books.length})
            </button>

            {categories.map((cat) => {
              const isSelected = selectedCategories.includes(cat.id);
              return (
                <button
                  key={cat.id}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => toggleCategoryFilter(cat.id)}
                  className={`inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-0 px-3.5 sm:px-3 py-1.5 rounded-full text-xs font-bold transition cursor-pointer shrink-0 ${
                    isSelected
                      ? 'bg-blue-600 text-white shadow-xs ring-2 ring-blue-200 dark:ring-blue-900/60'
                      : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {isSelected && <Check className="w-3.5 h-3.5 shrink-0" />}
                  <span>{cat.name}</span>
                </button>
              );
            })}

            <label className="inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-0 px-3.5 sm:px-3 py-1.5 rounded-full text-xs font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer select-none shrink-0">
              <input
                type="checkbox"
                checked={onlyAvailable}
                onChange={(e) => setOnlyAvailable(e.target.checked)}
                className="rounded text-blue-600 w-4 h-4 sm:w-3.5 sm:h-3.5"
              />
              <span>المتوفر فقط</span>
            </label>

            <button
              type="button"
              aria-pressed={onlyExternalBorrowable}
              onClick={() => setOnlyExternalBorrowable((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-0 px-3.5 sm:px-3 py-1.5 rounded-full text-xs font-bold transition cursor-pointer shrink-0 ${
                onlyExternalBorrowable
                  ? 'bg-blue-600 text-white shadow-xs ring-2 ring-blue-200 dark:ring-blue-900/60'
                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-blue-50 dark:hover:bg-blue-950/40'
              }`}
              title="تصفية الكتب المتاحة للاستعارة الخارجية (للمنزل) فقط"
            >
              <Home className={`w-3.5 h-3.5 shrink-0 ${onlyExternalBorrowable ? 'text-white' : 'text-blue-600 dark:text-blue-400'}`} />
              <span>متاح للإعارة الخارجية</span>
              {onlyExternalBorrowable && <Check className="w-3.5 h-3.5 shrink-0" />}
            </button>

            {currentUser && !isSearchOnlyUser && allowStudentSavedBooks && (
              <>
                <button
                  type="button"
                  onClick={() => setListFilter((prev) => (prev === 'favorites' ? 'all' : 'favorites'))}
                  className={`inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-0 px-3.5 sm:px-3 py-1.5 rounded-full text-xs font-bold transition cursor-pointer shrink-0 ${
                    listFilter === 'favorites'
                      ? 'bg-rose-600 text-white shadow-xs ring-2 ring-rose-200 dark:ring-rose-900/60'
                      : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-rose-50 dark:hover:bg-rose-950/40'
                  }`}
                >
                  <Heart className={`w-3.5 h-3.5 ${listFilter === 'favorites' ? 'fill-white text-white' : 'text-rose-500'}`} />
                  <span>المفضلة ({favoriteBooks.length})</span>
                </button>

                <button
                  type="button"
                  onClick={() => setListFilter((prev) => (prev === 'read_later' ? 'all' : 'read_later'))}
                  className={`inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-0 px-3.5 sm:px-3 py-1.5 rounded-full text-xs font-bold transition cursor-pointer shrink-0 ${
                    listFilter === 'read_later'
                      ? 'bg-amber-600 text-white shadow-xs ring-2 ring-amber-200 dark:ring-amber-900/60'
                      : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-amber-50 dark:hover:bg-amber-950/40'
                  }`}
                >
                  <Bookmark className={`w-3.5 h-3.5 ${listFilter === 'read_later' ? 'fill-white text-white' : 'text-amber-500'}`} />
                  <span>قراءة لاحقاً ({readLaterBooks.length})</span>
                </button>
              </>
            )}
          </div>
        </section>

        {/* Results Count & Layout Density Switcher */}
        <div className="flex items-center justify-between border-b border-slate-200/80 dark:border-slate-800 pb-3 mb-4 sm:mb-6 text-xs text-slate-500 dark:text-slate-400 flex-wrap gap-2">
          <div className="flex items-center gap-2">
            <span>عرض </span>
            <strong className="text-slate-800 dark:text-slate-100 font-bold">{filteredBooks.length}</strong>
            <span> كتاب</span>
            {(searchQuery || selectedCategories.length > 0 || onlyAvailable || onlyExternalBorrowable || listFilter !== 'all') && (
              <span className="text-blue-600 dark:text-blue-400 mr-1 font-bold">
                (مُصفى{selectedCategories.length > 1 ? ` - ${selectedCategories.length} تصنيفات` : ''})
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {/* Instant Layout Density Buttons (Freedom in View) */}
            <div className="flex items-center bg-slate-100 dark:bg-slate-900 p-0.5 rounded-xl border border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => handleUpdateDensity('grid')}
                className={`min-w-[40px] min-h-[38px] sm:min-w-0 sm:min-h-0 p-2 sm:p-1.5 rounded-lg flex items-center justify-center transition cursor-pointer ${
                  studentPrefs.cardDensity === 'grid'
                    ? 'bg-white dark:bg-slate-800 text-blue-600 dark:text-blue-400 shadow-2xs font-bold'
                    : 'text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300'
                }`}
                title="عرض شبكي مفصل (Grid)"
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => handleUpdateDensity('compact')}
                className={`min-w-[40px] min-h-[38px] sm:min-w-0 sm:min-h-0 p-2 sm:p-1.5 rounded-lg flex items-center justify-center transition cursor-pointer ${
                  studentPrefs.cardDensity === 'compact'
                    ? 'bg-white dark:bg-slate-800 text-blue-600 dark:text-blue-400 shadow-2xs font-bold'
                    : 'text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300'
                }`}
                title="عرض مدمج (Compact)"
              >
                <List className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => handleUpdateDensity('minimal')}
                className={`min-w-[40px] min-h-[38px] sm:min-w-0 sm:min-h-0 p-2 sm:p-1.5 rounded-lg flex items-center justify-center transition cursor-pointer ${
                  studentPrefs.cardDensity === 'minimal'
                    ? 'bg-white dark:bg-slate-800 text-blue-600 dark:text-blue-400 shadow-2xs font-bold'
                    : 'text-slate-400 dark:text-slate-500 hover:text-slate-600 dark:hover:text-slate-300'
                }`}
                title="جدول نصوص مبسط (Minimal)"
              >
                <Rows className="w-4 h-4" />
              </button>
            </div>

            {(searchQuery || selectedCategories.length > 0 || onlyAvailable || onlyExternalBorrowable || listFilter !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategories([]);
                  setOnlyAvailable(false);
                  setOnlyExternalBorrowable(false);
                  setListFilter('all');
                }}
                className="text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 font-semibold cursor-pointer"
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
                  className="book-perf-compact bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 p-3 shadow-2xs hover:shadow-md hover:border-blue-300 dark:hover:border-blue-600 transition-all flex items-center justify-between gap-3 group"
                >
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    <div className="w-16 h-20 bg-slate-100 dark:bg-slate-800 rounded-xl overflow-hidden shrink-0 flex items-center justify-center border border-slate-100 dark:border-slate-700">
                      {book.cover_url ? (
                        <img
                          src={book.cover_url}
                          alt={book.title}
                          width={64}
                          height={80}
                          loading="lazy"
                          decoding="async"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-105 transition"
                        />
                      ) : (
                        <BookOpen className="w-6 h-6 text-slate-300 dark:text-slate-600" />
                      )}
                    </div>

                    <div className="space-y-1 flex-1 min-w-0">
                      <span className="text-[10px] font-bold text-blue-600 dark:text-blue-400 block">
                        {book.category_name}
                      </span>
                      <h4 className="book-title-text text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 leading-snug line-clamp-1">
                        {book.title}
                      </h4>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-1">المؤلف: {book.author}</p>
                      <div className="flex items-center gap-2 flex-wrap text-[10px]">
                        <span
                          className={`font-bold px-1.5 py-0.5 rounded-md ${
                            hasCopies
                              ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                              : 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                          }`}
                        >
                          {hasCopies ? `متوفر: ${book.available_copies}` : 'نفدت النسخ'}
                        </span>
                        {studentPrefs.showDeweyOnCards && sticker && (
                          <span className="font-mono text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 px-1.5 py-0.5 rounded-md border border-amber-200/60 dark:border-amber-800/60">
                            {sticker}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col gap-1.5 shrink-0">
                    {!isSearchOnlyUser && allowStudentSavedBooks && (
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={(e) => handleToggleBookSave(e, book, 'favorite')}
                          title={favoriteBookIds.has(book.id) ? 'إزالة من المفضلة' : 'حفظ في المفضلة'}
                          className={`min-w-[38px] min-h-[38px] sm:min-w-0 sm:min-h-0 p-2 sm:p-1.5 rounded-lg border flex items-center justify-center transition cursor-pointer ${
                            favoriteBookIds.has(book.id)
                              ? 'bg-rose-50 dark:bg-rose-950/60 border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400'
                              : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-400 hover:text-rose-500'
                          }`}
                        >
                          <Heart className={`w-4 h-4 sm:w-3.5 sm:h-3.5 ${favoriteBookIds.has(book.id) ? 'fill-current' : ''}`} />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => handleToggleBookSave(e, book, 'read_later')}
                          title={readLaterBookIds.has(book.id) ? 'إزالة من قراءة لاحقاً' : 'حفظ للقراءة لاحقاً'}
                          className={`min-w-[38px] min-h-[38px] sm:min-w-0 sm:min-h-0 p-2 sm:p-1.5 rounded-lg border flex items-center justify-center transition cursor-pointer ${
                            readLaterBookIds.has(book.id)
                              ? 'bg-amber-50 dark:bg-amber-950/60 border-amber-200 dark:border-amber-800 text-amber-600 dark:text-amber-400'
                              : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-400 hover:text-amber-500'
                          }`}
                        >
                          <Bookmark className={`w-4 h-4 sm:w-3.5 sm:h-3.5 ${readLaterBookIds.has(book.id) ? 'fill-current' : ''}`} />
                        </button>
                      </div>
                    )}
                    <button
                      onClick={() => setSelectedBookModal(book)}
                      className="min-h-[38px] sm:min-h-0 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold px-3 py-2 sm:py-1.5 rounded-xl transition cursor-pointer"
                    >
                      التفاصيل
                    </button>
                    {(!currentUser || allowStudentRequests) && (isRequested ? (
                      <span className="bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/70 text-[10px] font-bold px-2 py-2 sm:py-1.5 rounded-xl text-center">
                        قيد المراجعة
                      </span>
                    ) : (
                      <button
                        onClick={() => {
                          if (!currentUser) onLoginClick();
                          else setSelectedBookModal(book);
                        }}
                        disabled={!hasCopies}
                        className={`min-h-[40px] sm:min-h-0 text-[11px] font-bold px-3 py-2 sm:py-1.5 rounded-xl transition cursor-pointer shadow-2xs ${
                          hasCopies
                            ? 'bg-blue-600 hover:bg-blue-700 text-white'
                            : 'bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed'
                        }`}
                      >
                        {hasCopies ? 'استعارة' : 'غير متوفر'}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* 2. MINIMAL DENSITY MODE (Table / Rows) */}
        {studentPrefs.cardDensity === 'minimal' && (
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-2xs divide-y divide-slate-100 dark:divide-slate-800">
            {visibleBooks.map((book) => {
              const isRequested = isBookAlreadyRequested(book.id);
              const hasCopies = book.available_copies > 0;
              const sticker = getBookStickerCode(book);

              return (
                <div
                  key={book.id}
                  className="book-perf-compact p-3.5 sm:px-4 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 text-xs"
                >
                  <div className="flex items-start sm:items-center justify-between gap-2.5 flex-1 min-w-0">
                    <div className="flex items-center gap-2.5 sm:gap-3 flex-1 min-w-0">
                      {studentPrefs.showDeweyOnCards && (
                        <span className="font-mono text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 px-2 py-1 rounded-lg shrink-0 border border-slate-200 dark:border-slate-700">
                          {sticker || '---'}
                        </span>
                      )}
                      <div className="flex-1 min-w-0">
                        <strong className="book-title-text text-xs sm:text-sm text-slate-900 dark:text-slate-100 block truncate">{book.title}</strong>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 block truncate">
                          {book.author} · {book.category_name}
                        </span>
                      </div>
                    </div>

                    <span
                      className={`sm:hidden text-[10px] font-bold px-2 py-0.5 rounded-md shrink-0 ${
                        hasCopies
                          ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                          : 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                      }`}
                    >
                      {hasCopies ? `${book.available_copies} نسخ` : 'نفدت'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-2 sm:gap-3 shrink-0 pt-1 sm:pt-0 border-t sm:border-t-0 border-slate-100 dark:border-slate-800/60">
                    <span
                      className={`hidden sm:inline-block text-[10px] font-bold px-2 py-0.5 rounded-md ${
                        hasCopies
                          ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                          : 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                      }`}
                    >
                      {hasCopies ? `${book.available_copies} نسخ` : 'نفدت'}
                    </span>

                    {!isSearchOnlyUser && allowStudentSavedBooks && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={(e) => handleToggleBookSave(e, book, 'favorite')}
                          title={favoriteBookIds.has(book.id) ? 'إزالة من المفضلة' : 'حفظ في المفضلة'}
                          className={`min-w-[38px] min-h-[38px] sm:min-w-0 sm:min-h-0 p-2 sm:p-1.5 rounded-lg flex items-center justify-center transition cursor-pointer ${
                            favoriteBookIds.has(book.id)
                              ? 'text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/60'
                              : 'text-slate-400 hover:text-rose-500 hover:bg-slate-100 dark:hover:bg-slate-800'
                          }`}
                        >
                          <Heart className={`w-4 h-4 sm:w-3.5 sm:h-3.5 ${favoriteBookIds.has(book.id) ? 'fill-current' : ''}`} />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => handleToggleBookSave(e, book, 'read_later')}
                          title={readLaterBookIds.has(book.id) ? 'إزالة من قراءة لاحقاً' : 'حفظ للقراءة لاحقاً'}
                          className={`min-w-[38px] min-h-[38px] sm:min-w-0 sm:min-h-0 p-2 sm:p-1.5 rounded-lg flex items-center justify-center transition cursor-pointer ${
                            readLaterBookIds.has(book.id)
                              ? 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/60'
                              : 'text-slate-400 hover:text-amber-500 hover:bg-slate-100 dark:hover:bg-slate-800'
                          }`}
                        >
                          <Bookmark className={`w-4 h-4 sm:w-3.5 sm:h-3.5 ${readLaterBookIds.has(book.id) ? 'fill-current' : ''}`} />
                        </button>
                      </div>
                    )}

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => setSelectedBookModal(book)}
                        className="min-h-[38px] sm:min-h-0 px-2.5 sm:px-0 py-1.5 sm:py-0 rounded-xl sm:rounded-none bg-slate-100 sm:bg-transparent dark:bg-slate-800 sm:dark:bg-transparent text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white text-xs font-bold sm:underline cursor-pointer"
                      >
                        تفاصيل
                      </button>

                      {(!currentUser || allowStudentRequests) && (isRequested ? (
                        <span className="text-amber-700 dark:text-amber-400 text-[11px] font-bold">بانتظار الموافقة</span>
                      ) : (
                        <button
                          onClick={() => {
                            if (!currentUser) onLoginClick();
                            else setSelectedBookModal(book);
                          }}
                          disabled={!hasCopies}
                          className={`min-h-[38px] sm:min-h-0 text-xs font-bold px-3.5 sm:px-3 py-2 sm:py-1.5 rounded-xl transition cursor-pointer ${
                            hasCopies
                              ? 'bg-blue-600 hover:bg-blue-700 text-white'
                              : 'bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed'
                          }`}
                        >
                          استعارة
                        </button>
                      ))}
                    </div>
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
            const isFav = favoriteBookIds.has(book.id);
            const isLater = readLaterBookIds.has(book.id);

            return (
              <div
                key={book.id}
                className="book-perf-card bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/90 dark:border-slate-800 overflow-hidden shadow-2xs hover:shadow-md hover:border-blue-300 dark:hover:border-blue-600 transition-all duration-200 flex flex-col justify-between group"
              >
                <div>
                  {/* Book Cover Image */}
                  <div className="relative h-44 bg-slate-100 dark:bg-slate-800 overflow-hidden flex items-center justify-center">
                    {book.cover_url ? (
                      <img
                        src={book.cover_url}
                        alt={book.title}
                        width={260}
                        height={176}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                      />
                    ) : (
                      <div className="text-slate-300 dark:text-slate-600 flex flex-col items-center gap-1">
                        <BookOpen className="w-10 h-10" />
                        <span className="text-[10px] text-slate-400 dark:text-slate-500">غلاف المكتبة</span>
                      </div>
                    )}

                    {book.category_name && (
                      <div className="absolute top-2.5 right-2.5 bg-slate-900/90 text-white text-[10px] px-2 py-0.5 rounded-md font-medium">
                        {book.category_name}
                      </div>
                    )}

                    {/* Quick Favorite & Read Later Buttons */}
                    {!isSearchOnlyUser && allowStudentSavedBooks && (
                      <div className="absolute top-2 left-2 flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={(e) => handleToggleBookSave(e, book, 'favorite')}
                          title={isFav ? 'إزالة من المفضلة' : 'حفظ في المفضلة'}
                          className={`w-10 h-10 sm:w-7 sm:h-7 rounded-full flex items-center justify-center shadow-sm backdrop-blur-xs transition cursor-pointer ${
                            isFav
                              ? 'bg-rose-600 text-white'
                              : 'bg-white/90 dark:bg-slate-900/85 text-slate-600 dark:text-slate-300 hover:text-rose-600 dark:hover:text-rose-400'
                          }`}
                        >
                          <Heart className={`w-4 h-4 sm:w-3.5 sm:h-3.5 ${isFav ? 'fill-white' : ''}`} />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => handleToggleBookSave(e, book, 'read_later')}
                          title={isLater ? 'إزالة من قراءة لاحقاً' : 'حفظ للقراءة لاحقاً'}
                          className={`w-10 h-10 sm:w-7 sm:h-7 rounded-full flex items-center justify-center shadow-sm backdrop-blur-xs transition cursor-pointer ${
                            isLater
                              ? 'bg-amber-500 text-white'
                              : 'bg-white/90 dark:bg-slate-900/85 text-slate-600 dark:text-slate-300 hover:text-amber-600 dark:hover:text-amber-400'
                          }`}
                        >
                          <Bookmark className={`w-4 h-4 sm:w-3.5 sm:h-3.5 ${isLater ? 'fill-white' : ''}`} />
                        </button>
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
                    <span className="text-[11px] font-bold text-blue-600 dark:text-blue-400 block">
                      {book.category_name}
                    </span>
                    <h3 className="book-title-text text-sm font-bold text-slate-900 dark:text-slate-100 leading-snug line-clamp-2">
                      {book.title}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1">المؤلف: {book.author}</p>

                    {book.shelf_location && (
                      <div className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400 pt-1">
                        <MapPin className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" />
                        <span className="line-clamp-1">موقع الرف: {book.shelf_location}</span>
                      </div>
                    )}

                    {/* Spine Sticker Badge */}
                    {(() => {
                      const sticker = getBookStickerCode(book);
                      if (!sticker || studentPrefs.showDeweyOnCards === false) return null;
                      return (
                        <div className="pt-1">
                          <span className="inline-flex items-center gap-1 bg-amber-50 dark:bg-amber-950/50 text-amber-900 dark:text-amber-200 border border-amber-200/90 dark:border-amber-800/60 text-[10px] font-bold px-2 py-0.5 rounded-lg shadow-2xs">
                            <Tag className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                            <span>كعب الكتاب:</span>
                            <span className="font-mono text-amber-800 dark:text-amber-300">{sticker}</span>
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
                      className="w-full min-h-[44px] sm:min-h-0 bg-purple-50 dark:bg-purple-950/60 hover:bg-purple-100 dark:hover:bg-purple-900/60 text-purple-800 dark:text-purple-200 text-xs font-bold py-2.5 sm:py-2 rounded-xl border border-purple-200 dark:border-purple-800/70 transition flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs"
                    >
                      <Search className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                      <span>عرض التفاصيل وموقع الرف</span>
                    </button>
                  ) : (
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => setSelectedBookModal(book)}
                        className="flex-1 min-h-[44px] sm:min-h-0 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold py-2.5 sm:py-2 rounded-xl border border-slate-200 dark:border-slate-700 transition cursor-pointer"
                      >
                        التفاصيل
                      </button>

                      {(!currentUser || allowStudentRequests) && (isRequested ? (
                        <button
                          disabled
                          className="flex-1 min-h-[44px] sm:min-h-0 bg-amber-50 text-amber-800 border border-amber-200 text-xs font-bold py-2.5 sm:py-2 rounded-xl cursor-default flex items-center justify-center gap-1"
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
                          className={`flex-1 min-h-[44px] sm:min-h-0 text-xs font-bold py-2.5 sm:py-2 rounded-xl transition flex items-center justify-center gap-1 shadow-2xs ${
                            hasCopies
                              ? 'bg-blue-600 hover:bg-blue-700 text-white cursor-pointer'
                              : 'bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed'
                          }`}
                        >
                          <BookmarkCheck className="w-3.5 h-3.5" />
                          <span>{hasCopies ? 'طلب استعارة' : 'غير متوفر'}</span>
                        </button>
                      ))}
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
            <p className="text-xs text-slate-500 dark:text-slate-400">
              يتم عرض <strong className="text-slate-800 dark:text-slate-100">{visibleBooks.length}</strong> من أصل{' '}
              <strong className="text-slate-800 dark:text-slate-100">{filteredBooks.length}</strong> كتاب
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
          <div className="bg-white dark:bg-slate-900 rounded-3xl p-12 text-center border border-slate-200 dark:border-slate-800 space-y-3 my-8 max-w-md mx-auto shadow-xs">
            <BookOpen className="w-12 h-12 text-slate-300 dark:text-slate-600 mx-auto" />
            <h3 className="text-base font-bold text-slate-700 dark:text-slate-200">لم يتم العثور على نتائج</h3>
            <p className="text-xs text-slate-400 dark:text-slate-400 leading-relaxed">
              جرّب البحث بكلمة أخرى، أو تأكد من خلو خانة البحث، أو تصفح الأقسام والتصنيفات المتاحة.
            </p>
            <button
              onClick={() => {
                setSearchQuery('');
                setSelectedCategories([]);
                setOnlyAvailable(false);
                setOnlyExternalBorrowable(false);
                setListFilter('all');
              }}
              className="bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/60 text-xs font-bold px-4 py-2 rounded-xl transition cursor-pointer"
            >
              عرض جميع الكتب
            </button>
          </div>
        )}
      </main>

      {/* ACCOUNT MODAL: طلباتي واستعاراتي تظهر عند الضغط على صورة الحساب */}
      {isAccountModalOpen && currentUser && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 dark:bg-slate-950/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl max-w-2xl w-full overflow-hidden shadow-2xl border border-slate-200 dark:border-slate-800 animate-in slide-in-from-bottom sm:slide-in-from-bottom-0 sm:zoom-in-95 duration-200 max-h-[92dvh] flex flex-col">
            {/* Modal Header: Student Info */}
            <div className="bg-slate-900 dark:bg-slate-950 text-white pt-2.5 pb-4 px-4 sm:p-5 shrink-0 border-b border-slate-800">
              <div className="sm:hidden w-10 h-1.5 rounded-full bg-slate-600/80 mx-auto mb-3" />
              <div className="flex items-start sm:items-center justify-between gap-2.5">
              <div className="flex items-center gap-3 min-w-0 flex-1">
                {!(currentUser.is_search_only || currentUser.role === 'search_only') && allowStudentAvatarChange ? (
                  <button
                    type="button"
                    onClick={() => setShowInlineAvatarEditor((prev) => !prev)}
                    title="اضغط لتغيير الصورة الشخصية"
                    className="relative group shrink-0 cursor-pointer"
                  >
                    <UserAvatar
                      user={currentUser}
                      sizeClass="w-11 h-11 sm:w-12 sm:h-12"
                      roundedClass="rounded-2xl"
                      textClass="font-bold text-base sm:text-lg"
                      className="shadow-sm ring-2 ring-white/20 group-hover:ring-blue-400 transition"
                    />
                    <span className="absolute -bottom-1 -left-1 bg-blue-600 text-white text-[9px] font-bold px-1.5 py-0.5 rounded-full border border-slate-900 shadow-xs">
                      تغيير
                    </span>
                  </button>
                ) : (
                  <div className="relative shrink-0">
                    <UserAvatar
                      user={currentUser}
                      sizeClass="w-11 h-11 sm:w-12 sm:h-12"
                      roundedClass="rounded-2xl"
                      textClass="font-bold text-base sm:text-lg"
                      className="shadow-sm ring-2 ring-white/20"
                    />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                    <h3 className="text-sm sm:text-base font-bold text-white truncate">{currentUser.full_name}</h3>
                    {currentUser.is_reading_group && (
                      <span className="bg-emerald-500/25 text-emerald-200 border border-emerald-400/50 text-[10px] font-bold px-2 py-0.5 rounded-full inline-flex items-center gap-1">
                        <Sparkles className="w-2.5 h-2.5" />
                        <span>مجموعة القراءة</span>
                      </span>
                    )}
                    {(currentUser.is_search_only || currentUser.role === 'search_only') && (
                      <span className="bg-purple-500/30 text-purple-200 border border-purple-400/50 text-[10px] font-bold px-2 py-0.5 rounded-full inline-flex items-center gap-1">
                        <Search className="w-2.5 h-2.5" />
                        <span>حساب بحث واستعلام فقط</span>
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-x-2 gap-y-0.5 text-[11px] sm:text-xs text-slate-400 mt-0.5 flex-wrap">
                    <span>{isStudentAccount(currentUser) ? (currentUser.grade_section || 'طالب') : getUserRoleLabel(currentUser)}</span>
                    {currentUser.is_reading_group && (
                      <span className="bg-teal-500/20 text-teal-300 border border-teal-400/30 px-2 py-0.5 rounded-full text-[10px] font-bold">
                        {readingGroupName}
                      </span>
                    )}
                    <span>•</span>
                    <span className="truncate">اسم المستخدم: {currentUser.username}</span>
                    {currentUser.student_id && (
                      <>
                        <span className="hidden sm:inline">•</span>
                        <span className="hidden sm:inline">السجل المدني: {currentUser.student_id}</span>
                      </>
                    )}
                    {currentUser.phone && (
                      <>
                        <span className="hidden sm:inline">•</span>
                        <span className="hidden sm:inline">رقم الجوال: {currentUser.phone}</span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                {!(currentUser.is_search_only || currentUser.role === 'search_only') && allowStudentAvatarChange && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowInlineAvatarEditor(false);
                      setAccountActiveTab('avatar');
                    }}
                    className="bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-bold min-h-[38px] sm:min-h-0 px-2.5 sm:px-3 py-1.5 rounded-xl transition flex items-center gap-1.5 cursor-pointer shadow-xs"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span className="hidden xs:inline">تغيير الصورة</span>
                  </button>
                )}

                <button
                  onClick={() => {
                    setShowInlineAvatarEditor(false);
                    setIsAccountModalOpen(false);
                  }}
                  className="text-slate-400 hover:text-white w-10 h-10 sm:w-8 sm:h-8 flex items-center justify-center rounded-full hover:bg-white/10 transition cursor-pointer shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              </div>
            </div>

            {showInlineAvatarEditor && allowStudentAvatarChange && (
              <div className="p-4 bg-slate-50 dark:bg-slate-900/90 border-b border-slate-200 dark:border-slate-800 shrink-0">
                <AvatarUploaderControl user={currentUser} onUserUpdated={onUpdateUser} compact />
              </div>
            )}

            {/* Sub-tabs: طلباتي vs استعاراتي vs المفضلة vs قراءة لاحقاً vs تغيير كلمة المرور */}
            <div className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 px-3 sm:px-5 flex items-center gap-1.5 sm:gap-3 shrink-0 overflow-x-auto scrollbar-none touch-pan-x">
              <button
                onClick={() => {
                  setAccountActiveTab('requests');
                  onRefreshStudentData();
                }}
                className={`py-3 px-3 text-xs sm:text-sm font-bold border-b-2 transition flex items-center gap-2 cursor-pointer shrink-0 ${
                  accountActiveTab === 'requests'
                    ? 'border-blue-600 text-blue-700 dark:text-blue-400 bg-white dark:bg-slate-900'
                    : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <Clock className="w-4 h-4" />
                <span>طلباتي ({studentRequests.length})</span>
                {pendingRequestsCount > 0 && (
                  <span className="bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 text-[10px] px-1.5 py-0.5 rounded-full font-bold">
                    {pendingRequestsCount} قيد المراجعة
                  </span>
                )}
              </button>

              <button
                onClick={() => {
                  setAccountActiveTab('loans');
                  onRefreshStudentData();
                }}
                className={`py-3 px-3 text-xs sm:text-sm font-bold border-b-2 transition flex items-center gap-2 cursor-pointer shrink-0 ${
                  accountActiveTab === 'loans'
                    ? 'border-blue-600 text-blue-700 dark:text-blue-400 bg-white dark:bg-slate-900'
                    : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                <BookMarked className="w-4 h-4" />
                <span>استعاراتي الحالية ({activeLoansCount})</span>
                {activeLoansCount > 0 && (
                  <span className="bg-blue-100 dark:bg-blue-950/70 text-blue-800 dark:text-blue-300 text-[10px] px-1.5 py-0.5 rounded-full font-bold">
                    {activeLoansCount} كتاب
                  </span>
                )}
              </button>

              {!isSearchOnlyUser && (
                <button
                  onClick={() => {
                    setAccountActiveTab('quotes');
                    onRefreshStudentData();
                  }}
                  className={`py-3 px-3 text-xs sm:text-sm font-bold border-b-2 transition flex items-center gap-2 cursor-pointer shrink-0 ${
                    accountActiveTab === 'quotes'
                      ? 'border-emerald-600 text-emerald-700 dark:text-emerald-400 bg-white dark:bg-slate-900'
                      : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  <Quote className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>اقتباساتي ({studentQuotes.length})</span>
                </button>
              )}

              {!isSearchOnlyUser && quotesFeedAllowed && (
                <button
                  onClick={() => {
                    setAccountActiveTab('quotes_feed');
                    onRefreshStudentData();
                  }}
                  className={`py-3 px-3 text-xs sm:text-sm font-bold border-b-2 transition flex items-center gap-2 cursor-pointer shrink-0 ${
                    accountActiveTab === 'quotes_feed'
                      ? 'border-indigo-600 text-indigo-700 dark:text-indigo-400 bg-white dark:bg-slate-900'
                      : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  <Sparkles className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  <span>اقتباسات القراءة ({approvedQuotesFeed.length})</span>
                </button>
              )}

              {allowStudentSavedBooks && (
                <>
                  <button
                    onClick={() => setAccountActiveTab('favorites')}
                    className={`py-3 px-3 text-xs sm:text-sm font-bold border-b-2 transition flex items-center gap-2 cursor-pointer shrink-0 ${
                      accountActiveTab === 'favorites'
                        ? 'border-rose-600 text-rose-700 dark:text-rose-400 bg-white dark:bg-slate-900'
                        : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    <Heart className={`w-4 h-4 ${accountActiveTab === 'favorites' ? 'fill-current text-rose-600 dark:text-rose-400' : 'text-rose-500'}`} />
                    <span>المفضلة ({favoriteBooks.length})</span>
                  </button>

                  <button
                    onClick={() => setAccountActiveTab('read_later')}
                    className={`py-3 px-3 text-xs sm:text-sm font-bold border-b-2 transition flex items-center gap-2 cursor-pointer shrink-0 ${
                      accountActiveTab === 'read_later'
                        ? 'border-amber-600 text-amber-700 dark:text-amber-400 bg-white dark:bg-slate-900'
                        : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    <Bookmark className={`w-4 h-4 ${accountActiveTab === 'read_later' ? 'fill-current text-amber-600 dark:text-amber-400' : 'text-amber-500'}`} />
                    <span>قراءة لاحقاً ({readLaterBooks.length})</span>
                  </button>
                </>
              )}

              {!(currentUser.is_search_only || currentUser.role === 'search_only') && allowStudentAvatarChange && (
                <button
                  onClick={() => {
                    setShowInlineAvatarEditor(false);
                    setAccountActiveTab('avatar');
                  }}
                  className={`py-3 px-3 text-xs sm:text-sm font-bold border-b-2 transition flex items-center gap-2 cursor-pointer shrink-0 ${
                    accountActiveTab === 'avatar'
                      ? 'border-blue-600 text-blue-700 dark:text-blue-400 bg-white dark:bg-slate-900'
                      : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  <Camera className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <span>الصورة الشخصية</span>
                </button>
              )}

              {allowStudentPasswordTab && (
                <button
                  onClick={() => {
                    setAccountActiveTab('password');
                    setPasswordChangeMessage(null);
                  }}
                  className={`py-3 px-3 text-xs sm:text-sm font-bold border-b-2 transition flex items-center gap-2 cursor-pointer shrink-0 ${
                    accountActiveTab === 'password'
                      ? 'border-blue-600 text-blue-700 dark:text-blue-400 bg-white dark:bg-slate-900'
                      : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  <KeyRound className="w-4 h-4" />
                  <span>تغيير كلمة المرور</span>
                </button>
              )}

              {allowStudentSettingsAccess && (
                <button
                  onClick={() => {
                    setIsAccountModalOpen(false);
                    setIsSettingsModalOpen(true);
                  }}
                  className="py-3 px-3 text-xs sm:text-sm font-bold border-b-2 border-transparent text-slate-600 dark:text-slate-400 hover:text-blue-700 dark:hover:text-blue-300 transition flex items-center gap-1.5 cursor-pointer shrink-0"
                >
                  <Settings className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <span>الإعدادات والتفضيلات</span>
                </button>
              )}
            </div>

            {/* Modal Body: Requests or Loans List */}
            <div className="p-5 overflow-y-auto flex-1 space-y-3.5 text-slate-900 dark:text-slate-100">
              {/* TAB 1: طلباتي */}
              {accountActiveTab === 'requests' && (
                <>
                  {studentRequests.length === 0 ? (
                    <div className="text-center py-10 text-slate-400 space-y-2">
                      <Clock className="w-10 h-10 mx-auto text-slate-300 dark:text-slate-600" />
                      <p className="text-sm font-bold text-slate-600 dark:text-slate-300">لا توجد طلبات استعارة حالية</p>
                      <p className="text-xs text-slate-400 dark:text-slate-500">
                        تصفح الفهرس واختر أي كتاب متاح لتقديم طلب استعارة مباشر.
                      </p>
                    </div>
                  ) : (
                    studentRequests.map((req) => (
                      <div
                        key={req.id}
                        className="bg-slate-50 dark:bg-slate-800/70 rounded-2xl p-3.5 border border-slate-200 dark:border-slate-700 flex items-start justify-between gap-3"
                      >
                        <div className="flex items-start gap-3">
                          {req.book_cover_url ? (
                            <img
                              src={req.book_cover_url}
                              alt={req.book_title}
                              referrerPolicy="no-referrer"
                              className="w-12 h-16 object-cover rounded-lg border border-slate-200 dark:border-slate-700 shrink-0"
                            />
                          ) : (
                            <div className="w-12 h-16 bg-white dark:bg-slate-900 rounded-lg flex items-center justify-center text-slate-400 shrink-0 border border-slate-200 dark:border-slate-700">
                              <BookOpen className="w-5 h-5" />
                            </div>
                          )}
                          <div className="space-y-1">
                            <h4 className="book-title-text text-sm font-bold text-slate-900 dark:text-slate-100">{req.book_title}</h4>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                تاريخ التقديم: {new Date(req.request_date).toLocaleDateString('ar-SA')}
                              </span>
                              {req.loan_type === 'internal' ? (
                                <span className="inline-flex items-center gap-1 bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-800/70 text-[10px] font-bold px-2 py-0.5 rounded-full">
                                  <School className="w-3 h-3 text-amber-700 dark:text-amber-400" />
                                  <span>استعارة داخلية (قاعة المكتبة)</span>
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 bg-blue-100 dark:bg-blue-950/60 text-blue-900 dark:text-blue-200 border border-blue-200 dark:border-blue-800/70 text-[10px] font-bold px-2 py-0.5 rounded-full">
                                  <Home className="w-3 h-3 text-blue-700 dark:text-blue-400" />
                                  <span>استعارة خارجية (للمنزل)</span>
                                </span>
                              )}
                              {req.requested_days !== undefined && (
                                <span className="inline-flex items-center gap-1 bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-[10px] font-bold px-2 py-0.5 rounded-full">
                                  <Clock className="w-3 h-3 text-blue-600 dark:text-blue-400" />
                                  <span>
                                    المدة: {req.requested_days === 0 ? 'نفس اليوم' : `${req.requested_days} يوم`}
                                  </span>
                                </span>
                              )}
                            </div>
                            {req.notes && (
                              <p className="text-[11px] text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 p-1.5 rounded-md border border-slate-200/60 dark:border-slate-700">
                                ملاحظتك: {req.notes}
                              </p>
                            )}
                            {req.reject_reason && (
                              <p className="text-[11px] text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 p-1.5 rounded-md border border-rose-200 dark:border-rose-800/70">
                                سبب الاعتذار: {req.reject_reason}
                              </p>
                            )}
                          </div>
                        </div>

                        <div>
                          {req.status === 'pending' && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 px-2.5 py-1 rounded-full whitespace-nowrap">
                              <Clock className="w-3 h-3" />
                              <span>قيد المراجعة والاعتماد</span>
                            </span>
                          )}
                          {(req.status === 'completed' ||
                            req.loan_status === 'returned' ||
                            (req.status === 'approved' &&
                              !activeStudentLoans.some((l) => l.book_id === req.book_id) &&
                              returnedStudentLoans.some((l) => l.book_id === req.book_id))) ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200 px-2.5 py-1 rounded-full whitespace-nowrap">
                              <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                              <span>تم الاستلام والإرجاع (مكتمل)</span>
                            </span>
                          ) : req.status === 'approved' ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 px-2.5 py-1 rounded-full whitespace-nowrap">
                              <CheckCircle2 className="w-3 h-3" />
                              <span>معتمد - جاهز للاستلام</span>
                            </span>
                          ) : null}
                          {req.status === 'rejected' && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 px-2.5 py-1 rounded-full whitespace-nowrap">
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
                  {activeStudentLoans.length === 0 ? (
                    <div className="text-center py-8 text-slate-400 space-y-2">
                      <BookMarked className="w-10 h-10 mx-auto text-slate-300 dark:text-slate-600" />
                      <p className="text-sm font-bold text-slate-600 dark:text-slate-300">لا توجد كتب مستعارة حالياً</p>
                      <p className="text-xs text-slate-400 dark:text-slate-500">
                        جميع كتبك المستعارة تم إرجاعها للمكتبة.
                      </p>
                    </div>
                  ) : (
                    activeStudentLoans.map((loan) => {
                      const todayStr = new Date().toISOString().split('T')[0];
                      const isOverdue =
                        loan.status !== 'returned' &&
                        (loan.status === 'overdue' || loan.due_date < todayStr);
                      return (
                        <div
                          key={loan.id}
                          className={`rounded-2xl p-4 border transition space-y-2.5 ${
                            isOverdue
                              ? 'border-rose-300 dark:border-rose-800/70 bg-rose-50/30 dark:bg-rose-950/30'
                              : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <h4 className="book-title-text text-sm font-bold text-slate-900 dark:text-slate-100">{loan.book_title}</h4>
                              <div className="mt-1">
                                {loan.loan_type === 'internal' ? (
                                  <span className="inline-flex items-center gap-1 bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-800/70 text-[10px] font-bold px-2 py-0.5 rounded-full">
                                    <School className="w-3 h-3 text-amber-700 dark:text-amber-400" />
                                    <span>استعارة داخلية (قاعة المكتبة)</span>
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 bg-blue-100 dark:bg-blue-950/60 text-blue-900 dark:text-blue-200 border border-blue-200 dark:border-blue-800/70 text-[10px] font-bold px-2 py-0.5 rounded-full">
                                    <Home className="w-3 h-3 text-blue-700 dark:text-blue-400" />
                                    <span>استعارة خارجية (للمنزل)</span>
                                  </span>
                                )}
                              </div>
                            </div>
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                isOverdue
                                  ? 'bg-rose-100 dark:bg-rose-950/70 text-rose-800 dark:text-rose-300'
                                  : 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300'
                              }`}
                            >
                              {isOverdue ? 'متأخر عن موعد الإرجاع' : loan.status === 'renewed' ? 'إعارة مجددة' : 'إعارة نشطة'}
                            </span>
                          </div>

                          <div className="grid grid-cols-2 gap-2 text-xs text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 p-2.5 rounded-xl border border-slate-200/60 dark:border-slate-700">
                            <div>تاريخ الاستعارة: <strong>{loan.borrow_date}</strong></div>
                            <div>
                              موعد التسليم: <strong className={isOverdue ? 'text-rose-600 dark:text-rose-400' : 'text-slate-800 dark:text-slate-100'}>{loan.due_date}</strong>
                            </div>
                            <div>رقم الإعارة: <strong className="font-mono">#{loan.id}</strong></div>
                            <div>مرات التجديد: {loan.renewal_count}</div>
                          </div>

                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            يرجى تسليم الكتاب للمكتبة المدرسية قبل انتهاء موعد الاستحقاق لإتاحته لزملائك الطلاب.
                          </p>
                        </div>
                      );
                    })
                  )}

                  {returnedStudentLoans.length > 0 && (
                    <div className="pt-3 mt-2 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                      <h5 className="text-xs font-extrabold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                        <span>سجل الكتب المرجعة ({returnedStudentLoans.length})</span>
                      </h5>
                      {returnedStudentLoans.map((loan) => (
                        <div
                          key={`ret-${loan.id}`}
                          className="rounded-2xl p-3.5 border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 space-y-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <h4 className="book-title-text text-sm font-bold text-slate-800 dark:text-slate-100">{loan.book_title}</h4>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                رقم الإعارة: <strong className="font-mono">#{loan.id}</strong> • تاريخ الاستعارة: {loan.borrow_date}
                                {loan.return_date ? ` • تاريخ الإرجاع: ${loan.return_date}` : ''}
                              </div>
                            </div>
                            <span className="inline-flex items-center gap-1 text-[10px] font-bold bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 px-2.5 py-0.5 rounded-full whitespace-nowrap">
                              <CheckCircle2 className="w-3 h-3" />
                              <span>تم الإرجاع للمكتبة</span>
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}

              {/* TAB 2.5: المفضلة */}
              {accountActiveTab === 'favorites' && allowStudentSavedBooks && (
                <>
                  {favoriteBooks.length === 0 ? (
                    <div className="text-center py-10 text-slate-400 space-y-2">
                      <Heart className="w-10 h-10 mx-auto text-slate-300 dark:text-slate-600" />
                      <p className="text-sm font-bold text-slate-600 dark:text-slate-300">قائمة المفضلة فارغة</p>
                      <p className="text-xs text-slate-400 dark:text-slate-500">
                        اضغط على أيقونة القلب بجانب أي كتاب لحفظه في مفضلتك والرجوع إليه بسرعة.
                      </p>
                    </div>
                  ) : (
                    favoriteBooks.map((book) => (
                      <div
                        key={`fav-${book.id}`}
                        className="bg-slate-50 dark:bg-slate-800/70 rounded-2xl p-3.5 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          {book.cover_url ? (
                            <img
                              src={book.cover_url}
                              alt={book.title}
                              referrerPolicy="no-referrer"
                              className="w-12 h-16 object-cover rounded-lg border border-slate-200 dark:border-slate-700 shrink-0"
                            />
                          ) : (
                            <div className="w-12 h-16 bg-white dark:bg-slate-900 rounded-lg flex items-center justify-center text-slate-400 shrink-0 border border-slate-200 dark:border-slate-700">
                              <BookOpen className="w-5 h-5" />
                            </div>
                          )}
                          <div className="min-w-0 space-y-1">
                            <h4 className="book-title-text text-sm font-bold text-slate-900 dark:text-slate-100 truncate">{book.title}</h4>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              {book.author} {book.category_name ? `• ${book.category_name}` : ''}
                            </p>
                            <div className="flex items-center gap-1.5 flex-wrap text-[10px]">
                              <span
                                className={`font-bold px-2 py-0.5 rounded-full ${
                                  book.available_copies > 0
                                    ? 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300'
                                    : 'bg-rose-100 dark:bg-rose-950/70 text-rose-800 dark:text-rose-300'
                                }`}
                              >
                                {book.available_copies > 0 ? `متوفر: ${book.available_copies} نسخ` : 'غير متوفر حالياً'}
                              </span>
                              {book.shelf_location && (
                                <span className="text-slate-500 dark:text-slate-400 font-mono">
                                  الرف: {book.shelf_location}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-col sm:flex-row items-end sm:items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setIsAccountModalOpen(false);
                              setSelectedBookModal(book);
                            }}
                            className="min-h-[38px] sm:min-h-0 bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold px-3 py-1.5 rounded-xl transition cursor-pointer"
                          >
                            عرض / استعارة
                          </button>
                          <button
                            type="button"
                            onClick={(e) => handleToggleBookSave(e, book, 'favorite')}
                            className="min-h-[38px] sm:min-h-0 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 border border-rose-200 dark:border-rose-800/70 text-[11px] font-bold px-3 py-1.5 rounded-xl transition cursor-pointer"
                          >
                            إزالة
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </>
              )}

              {/* TAB 2.6: قراءة لاحقاً */}
              {accountActiveTab === 'read_later' && allowStudentSavedBooks && (
                <>
                  {readLaterBooks.length === 0 ? (
                    <div className="text-center py-10 text-slate-400 space-y-2">
                      <Bookmark className="w-10 h-10 mx-auto text-slate-300 dark:text-slate-600" />
                      <p className="text-sm font-bold text-slate-600 dark:text-slate-300">قائمة القراءة لاحقاً فارغة</p>
                      <p className="text-xs text-slate-400 dark:text-slate-500">
                        اضغط على أيقونة الحفظ بجانب أي كتاب لإضافته إلى قائمة القراءة لاحقاً.
                      </p>
                    </div>
                  ) : (
                    readLaterBooks.map((book) => (
                      <div
                        key={`later-${book.id}`}
                        className="bg-slate-50 dark:bg-slate-800/70 rounded-2xl p-3.5 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          {book.cover_url ? (
                            <img
                              src={book.cover_url}
                              alt={book.title}
                              referrerPolicy="no-referrer"
                              className="w-12 h-16 object-cover rounded-lg border border-slate-200 dark:border-slate-700 shrink-0"
                            />
                          ) : (
                            <div className="w-12 h-16 bg-white dark:bg-slate-900 rounded-lg flex items-center justify-center text-slate-400 shrink-0 border border-slate-200 dark:border-slate-700">
                              <BookOpen className="w-5 h-5" />
                            </div>
                          )}
                          <div className="min-w-0 space-y-1">
                            <h4 className="book-title-text text-sm font-bold text-slate-900 dark:text-slate-100 truncate">{book.title}</h4>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              {book.author} {book.category_name ? `• ${book.category_name}` : ''}
                            </p>
                            <div className="flex items-center gap-1.5 flex-wrap text-[10px]">
                              <span
                                className={`font-bold px-2 py-0.5 rounded-full ${
                                  book.available_copies > 0
                                    ? 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300'
                                    : 'bg-rose-100 dark:bg-rose-950/70 text-rose-800 dark:text-rose-300'
                                }`}
                              >
                                {book.available_copies > 0 ? `متوفر: ${book.available_copies} نسخ` : 'غير متوفر حالياً'}
                              </span>
                              {book.shelf_location && (
                                <span className="text-slate-500 dark:text-slate-400 font-mono">
                                  الرف: {book.shelf_location}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-col sm:flex-row items-end sm:items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setIsAccountModalOpen(false);
                              setSelectedBookModal(book);
                            }}
                            className="min-h-[38px] sm:min-h-0 bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold px-3 py-1.5 rounded-xl transition cursor-pointer"
                          >
                            عرض / استعارة
                          </button>
                          <button
                            type="button"
                            onClick={(e) => handleToggleBookSave(e, book, 'read_later')}
                            className="min-h-[38px] sm:min-h-0 text-amber-700 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/50 border border-amber-200 dark:border-amber-800/70 text-[11px] font-bold px-3 py-1.5 rounded-xl transition cursor-pointer"
                          >
                            إزالة
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </>
              )}

              {/* TAB 2.7: اقتباساتي لمجلة الفيصل */}
              {accountActiveTab === 'quotes' && !isSearchOnlyUser && (
                <div className="space-y-3.5">
                  <div className="bg-blue-50/80 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800/70 rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="flex items-start gap-2.5 text-xs text-blue-900 dark:text-blue-200">
                      <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                      <span>
                        تمر الاقتباسات المرسلة بمراجعة الإدارة قبل اعتمادها وظهورها لأمناء المكتبة المصرح لهم.
                      </span>
                    </div>
                    {magazinesEnabled && magazineQuotesEnabled && onOpenMagazineQuoteSubmit && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsAccountModalOpen(false);
                          onOpenMagazineQuoteSubmit();
                        }}
                        className="bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold px-3.5 py-2 rounded-xl transition inline-flex items-center gap-1.5 cursor-pointer shrink-0 self-start sm:self-auto"
                      >
                        <Quote className="w-3.5 h-3.5" />
                        <span>تسجيل اقتباس جديد</span>
                      </button>
                    )}
                  </div>

                  {quoteActionNotice && (
                    <div
                      className={`rounded-xl px-3.5 py-2.5 border text-xs font-bold flex items-center justify-between gap-2 ${
                        quoteActionNotice.type === 'success'
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
                          : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-300'
                      }`}
                    >
                      <span className="inline-flex items-center gap-1.5">
                        {quoteActionNotice.type === 'success' ? (
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                        ) : (
                          <AlertCircle className="w-4 h-4 shrink-0" />
                        )}
                        <span>{quoteActionNotice.text}</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setQuoteActionNotice(null)}
                        className="text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}

                  {studentQuotes.length === 0 ? (
                    <div className="text-center py-10 text-slate-400 space-y-2.5">
                      <Quote className="w-10 h-10 mx-auto text-slate-300 dark:text-slate-600" />
                      <p className="text-sm font-bold text-slate-600 dark:text-slate-300">
                        لم تقم بإرسال أي اقتباسات لمجلة الفيصل بعد
                      </p>
                      <p className="text-xs text-slate-400 dark:text-slate-500 max-w-md mx-auto">
                        عند إرسالك أي اقتباس من صفحة مجلة الفيصل، سيظهر هنا بالكامل لمتابعته والرجوع إليه في أي وقت.
                      </p>
                      {magazinesEnabled && magazineQuotesEnabled && onOpenMagazineQuoteSubmit && (
                        <div className="pt-2">
                          <button
                            type="button"
                            onClick={() => {
                              setIsAccountModalOpen(false);
                              onOpenMagazineQuoteSubmit();
                            }}
                            className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold px-4 py-2 rounded-xl transition inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Quote className="w-3.5 h-3.5" />
                            <span>إرسال اقتباسك الأول</span>
                          </button>
                        </div>
                      )}
                    </div>
                  ) : (
                    studentQuotes.map((quote) => {
                      const createdDateStr = quote.created_at
                        ? new Date(quote.created_at).toLocaleString('ar-SA', {
                            year: 'numeric',
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : '';
                      const updatedDateStr =
                        quote.updated_at && quote.updated_at !== quote.created_at
                          ? new Date(quote.updated_at).toLocaleString('ar-SA', {
                              year: 'numeric',
                              month: 'short',
                              day: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                          : '';
                      const archivedDateStr = quote.archived_at
                        ? new Date(quote.archived_at).toLocaleString('ar-SA', {
                            year: 'numeric',
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : '';
                      const isHidden = quote.status === 'hidden';
                      const isPending = quote.status === 'pending_review';
                      const isRejected = quote.status === 'rejected';
                      const safeImage = isSafeQuoteImageUrl(quote.image_url) ? quote.image_url! : null;
                      return (
                        <div
                          key={`my-quote-${quote.id}`}
                          className={`rounded-2xl p-4 border space-y-3 ${
                            isRejected
                              ? 'bg-rose-50/45 dark:bg-rose-950/20 border-rose-200 dark:border-rose-800/70'
                              : isPending
                              ? 'bg-sky-50/45 dark:bg-sky-950/20 border-sky-200 dark:border-sky-800/70'
                              : isHidden
                              ? 'bg-amber-50/40 dark:bg-amber-950/15 border-amber-200 dark:border-amber-800/60'
                              : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
                              <span className="bg-slate-200/80 dark:bg-slate-700 text-slate-700 dark:text-slate-200 px-2 py-0.5 rounded-full font-mono font-bold tabular-nums">
                                #{quote.id}
                              </span>
                              {quote.quote_category && (
                                <span className="bg-blue-100 dark:bg-blue-950/70 text-blue-800 dark:text-blue-300 px-2.5 py-0.5 rounded-full font-bold">
                                  {quote.quote_category}
                                </span>
                              )}
                              {(quote.class_grade || quote.class_section) && (
                                <span className="bg-slate-200/80 dark:bg-slate-700 text-slate-700 dark:text-slate-200 px-2.5 py-0.5 rounded-full font-semibold tabular-nums">
                                  {quote.class_grade ? `الفصل ${quote.class_grade}` : ''}
                                  {quote.class_grade && quote.class_section ? ' · ' : ''}
                                  {quote.class_section ? `شعبة ${quote.class_section}` : ''}
                                </span>
                              )}
                              {Number(quote.revision_count || 0) > 0 && (
                                <span className="bg-indigo-100 dark:bg-indigo-950/70 text-indigo-800 dark:text-indigo-300 px-2 py-0.5 rounded-full font-bold tabular-nums inline-flex items-center gap-1">
                                  <RotateCcw className="w-3 h-3" />
                                  <span>مُعدّل {quote.revision_count}×</span>
                                </span>
                              )}
                            </div>

                            <span
                              className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full inline-flex items-center gap-1 ${
                                isRejected
                                  ? 'bg-rose-100 dark:bg-rose-950/70 text-rose-800 dark:text-rose-300'
                                  : isPending
                                  ? 'bg-sky-100 dark:bg-sky-950/70 text-sky-800 dark:text-sky-300'
                                  : isHidden
                                  ? 'bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300'
                                  : 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300'
                              }`}
                            >
                              {isHidden && <Archive className="w-3 h-3" />}
                              {isPending && <Clock className="w-3 h-3" />}
                              {isRejected && <XCircle className="w-3 h-3" />}
                              {!isHidden && !isPending && !isRejected && <CheckCircle2 className="w-3 h-3" />}
                              <span>
                                {isRejected
                                  ? 'مرفوض'
                                  : isPending
                                  ? 'قيد المراجعة'
                                  : isHidden
                                  ? 'مؤرشف لدى الإدارة'
                                  : 'معتمد ومنشور'}
                              </span>
                            </span>
                          </div>

                          <blockquote className="text-xs sm:text-sm text-slate-800 dark:text-slate-100 leading-relaxed whitespace-pre-wrap bg-white dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-700/80 rounded-xl p-3">
                            «{quote.quote_text}»
                          </blockquote>

                          {safeImage && (
                            <div className="bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 rounded-xl p-2 space-y-1.5">
                              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 px-1">
                                <span className="inline-flex items-center gap-1 font-bold text-slate-700 dark:text-slate-300">
                                  <ImageIcon className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                                  <span>صورة مرفقة مع الاقتباس</span>
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setQuoteImageLightboxUrl(safeImage)}
                                  className="inline-flex items-center gap-1 font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                                >
                                  <Maximize2 className="w-3 h-3" />
                                  <span>تكبير</span>
                                </button>
                              </div>
                              <button
                                type="button"
                                onClick={() => setQuoteImageLightboxUrl(safeImage)}
                                className="block w-full overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-950 cursor-zoom-in"
                              >
                                <img
                                  src={safeImage}
                                  alt="صورة مرفقة مع الاقتباس"
                                  loading="lazy"
                                  className="w-full max-h-56 object-contain mx-auto"
                                />
                              </button>
                            </div>
                          )}

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px] text-slate-600 dark:text-slate-300 bg-white/70 dark:bg-slate-900/50 border border-slate-200/60 dark:border-slate-700/60 rounded-xl px-3 py-2">
                            {(quote.book_title || quote.quote_source) && (
                              <div className="inline-flex items-center gap-1 font-semibold">
                                <BookOpen className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                                <span className="text-slate-400">المصدر:</span>
                                <span>{quote.book_title || quote.quote_source}</span>
                              </div>
                            )}
                            {quote.page_number && (
                              <div className="inline-flex items-center gap-1 tabular-nums">
                                <span className="text-slate-400">رقم الصفحة:</span>
                                <strong className="text-slate-700 dark:text-slate-200">{quote.page_number}</strong>
                              </div>
                            )}
                            {(quote.issue_title || quote.issue_number) && (
                              <div className="inline-flex items-center gap-1">
                                <Newspaper className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                                <span className="text-slate-400">الإصدار:</span>
                                <span>
                                  {quote.issue_title || ''}
                                  {quote.issue_number ? ` (${quote.issue_number})` : ''}
                                </span>
                              </div>
                            )}
                            {createdDateStr && (
                              <div className="inline-flex items-center gap-1 tabular-nums">
                                <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                <span className="text-slate-400">تاريخ الإرسال:</span>
                                <span>{createdDateStr}</span>
                              </div>
                            )}
                            {updatedDateStr && (
                              <div className="inline-flex items-center gap-1 tabular-nums">
                                <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                <span className="text-slate-400">آخر تحديث:</span>
                                <span>{updatedDateStr}</span>
                              </div>
                            )}
                          </div>

                          {/* Reviewer Custom Title when reviewed */}
                          {quote.reviewed_by_title && !isPending && (
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              القرار بواسطة:{' '}
                              <strong className="text-slate-700 dark:text-slate-200">
                                {quote.reviewed_by_title}
                              </strong>
                              {quote.reviewed_at && (
                                <span className="tabular-nums mr-1.5">
                                  · {new Date(quote.reviewed_at).toLocaleString('ar-SA', {
                                    year: 'numeric',
                                    month: 'short',
                                    day: 'numeric',
                                    hour: '2-digit',
                                    minute: '2-digit',
                                  })}
                                </span>
                              )}
                            </div>
                          )}

                          {/* Rejected Quote Notice & Actions */}
                          {isRejected && (
                            <div className="bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/70 rounded-xl p-3 space-y-2.5 text-[11px]">
                              <div className="flex items-center justify-between gap-2 flex-wrap font-extrabold text-rose-900 dark:text-rose-200">
                                <span className="inline-flex items-center gap-1.5">
                                  <XCircle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0" />
                                  <span>تم رفض هذا الاقتباس</span>
                                </span>
                                <span className="text-[10px] font-bold">
                                  {quote.allow_resubmit ? 'متاح للتعديل وإعادة الإرسال' : 'غير متاح للتعديل'}
                                </span>
                              </div>
                              {quote.rejection_reason && (
                                <div className="text-rose-900/90 dark:text-rose-200/90 bg-white/70 dark:bg-slate-900/60 border border-rose-200/80 dark:border-rose-800/60 rounded-lg p-2">
                                  <span className="text-rose-700 dark:text-rose-400">السبب: </span>
                                  <strong className="font-semibold">{quote.rejection_reason}</strong>
                                </div>
                              )}
                              <div className="flex items-center gap-2 flex-wrap">
                                {quote.allow_resubmit && (
                                  <button
                                    type="button"
                                    onClick={() => openEditQuoteModal(quote)}
                                    className="bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold px-3 py-1.5 rounded-lg inline-flex items-center gap-1 cursor-pointer transition"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                    <span>تعديل وإعادة إرسال</span>
                                  </button>
                                )}
                                {confirmDeleteStudentQuoteId === quote.id ? (
                                  <div className="inline-flex items-center gap-1.5 bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-800 px-2.5 py-1 rounded-lg">
                                    <button
                                      type="button"
                                      disabled={deletingStudentQuoteId === quote.id}
                                      onClick={() => handleStudentDeleteRejectedQuote(quote.id)}
                                      className="text-[11px] font-bold text-rose-700 dark:text-rose-300 hover:underline cursor-pointer"
                                    >
                                      {deletingStudentQuoteId === quote.id ? 'جاري الحذف...' : 'تأكيد الحذف من حسابي'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteStudentQuoteId(null)}
                                      className="text-[11px] text-slate-500 hover:text-slate-700 cursor-pointer"
                                    >
                                      إلغاء
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteStudentQuoteId(quote.id)}
                                    className="bg-white dark:bg-slate-900 hover:bg-rose-100 dark:hover:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-[11px] font-bold px-3 py-1.5 rounded-lg inline-flex items-center gap-1 cursor-pointer transition"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    <span>حذف الاقتباس</span>
                                  </button>
                                )}
                              </div>
                            </div>
                          )}

                          {isHidden && (
                            <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 rounded-xl p-3 space-y-1.5 text-[11px]">
                              <div className="flex items-center gap-1.5 font-extrabold text-amber-900 dark:text-amber-200">
                                <Archive className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                                <span>تفاصيل أرشفة الاقتباس</span>
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-amber-900/90 dark:text-amber-200/90">
                                <div>
                                  <span className="text-amber-700 dark:text-amber-400">أُرشف بواسطة: </span>
                                  <strong>{quote.archived_by || 'إدارة المكتبة'}</strong>
                                  {quote.archived_by_role && (
                                    <span className="text-[10px] opacity-80">
                                      {' '}({getUserRoleLabel(quote.archived_by_role)})
                                    </span>
                                  )}
                                </div>
                                {archivedDateStr && (
                                  <div className="tabular-nums">
                                    <span className="text-amber-700 dark:text-amber-400">وقت الأرشفة: </span>
                                    <strong>{archivedDateStr}</strong>
                                  </div>
                                )}
                                <div className="sm:col-span-2">
                                  <span className="text-amber-700 dark:text-amber-400">سبب الأرشفة: </span>
                                  <span className="font-semibold">
                                    {quote.archive_reason_preset
                                      ? `${quote.archive_reason_preset}${quote.archive_note ? ` — ${quote.archive_note}` : ''}`
                                      : quote.archive_reason || 'أرشفة إدارية بدون سبب مرفق'}
                                  </span>
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              )}

              {/* TAB 2.75: اقتباسات القراءة المعتمدة (لمن سمح لهم المشرف العام فقط) */}
              {accountActiveTab === 'quotes_feed' && quotesFeedAllowed && !isSearchOnlyUser && (
                <div className="space-y-3.5">
                  <div className="bg-indigo-50/80 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800/70 rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="flex items-start gap-2.5 text-xs text-indigo-900 dark:text-indigo-200">
                      <Sparkles className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
                      <span>
                        تظهر هذه القائمة من الاقتباسات المعتمدة حصرياً للحسابات المصرح لها و{readingGroupName}.
                      </span>
                    </div>
                  </div>

                  {approvedQuotesFeed.length > 0 && (
                    <div className="relative">
                      <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={quotesFeedSearch}
                        onChange={(e) => setQuotesFeedSearch(e.target.value)}
                        placeholder="ابحث داخل الاقتباسات أو أسماء الكتب أو التصنيف..."
                        className="w-full pr-9 pl-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-indigo-500"
                      />
                    </div>
                  )}

                  {(() => {
                    const q = quotesFeedSearch.trim().toLowerCase();
                    const visibleFeed = approvedQuotesFeed.filter((quote) => {
                      if (!q) return true;
                      const hay = `${quote.quote_text || ''} ${quote.book_title || ''} ${quote.quote_category || ''} ${quote.submitted_by_name || ''}`.toLowerCase();
                      return hay.includes(q);
                    });

                    if (visibleFeed.length === 0) {
                      return (
                        <div className="text-center py-10 text-slate-400 space-y-2">
                          <Quote className="w-10 h-10 mx-auto text-slate-300 dark:text-slate-600" />
                          <p className="text-sm font-bold text-slate-600 dark:text-slate-300">
                            {approvedQuotesFeed.length === 0
                              ? 'لا توجد اقتباسات معتمدة معروضة حالياً'
                              : 'لا توجد نتائج مطابقة للبحث'}
                          </p>
                        </div>
                      );
                    }

                    return visibleFeed.map((quote) => {
                      const createdDateStr = quote.created_at
                        ? new Date(quote.created_at).toLocaleString('ar-SA', {
                            year: 'numeric',
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : '';
                      const updatedDateStr =
                        quote.updated_at && quote.updated_at !== quote.created_at
                          ? new Date(quote.updated_at).toLocaleString('ar-SA', {
                              year: 'numeric',
                              month: 'short',
                              day: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                          : '';
                      const safeImage = isSafeQuoteImageUrl(quote.image_url) ? quote.image_url! : null;
                      return (
                        <div
                          key={`feed-quote-${quote.id}`}
                          className="bg-slate-50 dark:bg-slate-800/70 rounded-2xl p-4 border border-slate-200 dark:border-slate-700 space-y-3"
                        >
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
                              <span className="bg-slate-200/80 dark:bg-slate-700 text-slate-700 dark:text-slate-200 px-2 py-0.5 rounded-full font-mono font-bold tabular-nums">
                                #{quote.id}
                              </span>
                              {quote.submitted_by_name && (
                                <span className="font-bold text-slate-900 dark:text-slate-100">
                                  {quote.submitted_by_name}
                                </span>
                              )}
                              {quote.submitter_role && (
                                <span className="bg-slate-200/80 dark:bg-slate-700 text-slate-700 dark:text-slate-200 px-2 py-0.5 rounded-full font-semibold text-[10px]">
                                  {getUserRoleLabel(quote.submitter_role)}
                                </span>
                              )}
                              {quote.submitter_is_reading_group && (
                                <span className="bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 px-2 py-0.5 rounded-full font-bold text-[10px]">
                                  {readingGroupName}
                                </span>
                              )}
                              {quote.quote_category && (
                                <span className="bg-indigo-100 dark:bg-indigo-950/70 text-indigo-800 dark:text-indigo-300 px-2.5 py-0.5 rounded-full font-bold">
                                  {quote.quote_category}
                                </span>
                              )}
                            </div>

                            {(quote.class_grade || quote.class_section) && (
                              <span className="bg-slate-200/80 dark:bg-slate-700 text-slate-700 dark:text-slate-200 px-2.5 py-0.5 rounded-full text-[10px] font-semibold tabular-nums">
                                {quote.class_grade ? `الفصل ${quote.class_grade}` : ''}
                                {quote.class_grade && quote.class_section ? ' · ' : ''}
                                {quote.class_section ? `شعبة ${quote.class_section}` : ''}
                              </span>
                            )}
                          </div>

                          <blockquote className="text-xs sm:text-sm text-slate-800 dark:text-slate-100 leading-relaxed whitespace-pre-wrap bg-white dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-700/80 rounded-xl p-3">
                            «{quote.quote_text}»
                          </blockquote>

                          {safeImage && (
                            <div className="bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-700 rounded-xl p-2 space-y-1.5">
                              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 px-1">
                                <span className="inline-flex items-center gap-1 font-bold text-slate-700 dark:text-slate-300">
                                  <ImageIcon className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                                  <span>صورة مرفقة مع الاقتباس</span>
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setQuoteImageLightboxUrl(safeImage)}
                                  className="inline-flex items-center gap-1 font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                                >
                                  <Maximize2 className="w-3 h-3" />
                                  <span>تكبير</span>
                                </button>
                              </div>
                              <button
                                type="button"
                                onClick={() => setQuoteImageLightboxUrl(safeImage)}
                                className="block w-full overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-950 cursor-zoom-in"
                              >
                                <img
                                  src={safeImage}
                                  alt="صورة مرفقة مع الاقتباس"
                                  loading="lazy"
                                  className="w-full max-h-56 object-contain mx-auto"
                                />
                              </button>
                            </div>
                          )}

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px] text-slate-600 dark:text-slate-300 bg-white/70 dark:bg-slate-900/50 border border-slate-200/60 dark:border-slate-700/60 rounded-xl px-3 py-2">
                            {(quote.book_title || quote.quote_source) && (
                              <div className="inline-flex items-center gap-1 font-semibold">
                                <BookOpen className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                                <span className="text-slate-400">المصدر:</span>
                                <span>{quote.book_title || quote.quote_source}</span>
                              </div>
                            )}
                            {quote.page_number && (
                              <div className="inline-flex items-center gap-1 tabular-nums">
                                <span className="text-slate-400">رقم الصفحة:</span>
                                <strong className="text-slate-700 dark:text-slate-200">{quote.page_number}</strong>
                              </div>
                            )}
                            {(quote.issue_title || quote.issue_number) && (
                              <div className="inline-flex items-center gap-1">
                                <Newspaper className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                                <span className="text-slate-400">الإصدار:</span>
                                <span>
                                  {quote.issue_title || ''}
                                  {quote.issue_number ? ` (${quote.issue_number})` : ''}
                                </span>
                              </div>
                            )}
                            {createdDateStr && (
                              <div className="inline-flex items-center gap-1 tabular-nums">
                                <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                <span className="text-slate-400">تاريخ الإرسال:</span>
                                <span>{createdDateStr}</span>
                              </div>
                            )}
                            {updatedDateStr && (
                              <div className="inline-flex items-center gap-1 tabular-nums">
                                <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                <span className="text-slate-400">آخر تحديث:</span>
                                <span>{updatedDateStr}</span>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    });
                  })()}
                </div>
              )}

              {/* TAB 2.8: الصورة الشخصية */}
              {accountActiveTab === 'avatar' && !(currentUser.is_search_only || currentUser.role === 'search_only') && allowStudentAvatarChange && (
                <div className="max-w-lg mx-auto py-2 space-y-4">
                  <AvatarUploaderControl user={currentUser} onUserUpdated={onUpdateUser} />
                </div>
              )}

              {/* TAB 3: تغيير كلمة المرور */}
              {accountActiveTab === 'password' && allowStudentPasswordTab && (
                <form onSubmit={handleChangePassword} className="space-y-4 max-w-lg mx-auto py-2">
                  <div className="bg-blue-50/80 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800/70 rounded-2xl p-4 flex items-start gap-3">
                    <KeyRound className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                    <div className="text-xs text-blue-900 dark:text-blue-200 leading-relaxed">
                      <p className="font-bold mb-1">أمان حسابك المكتبي</p>
                      <p className="text-blue-800/90 dark:text-blue-300">
                        يمكنك هنا تعيين كلمة مرور خاصة بحسابك. احرص على حفظها لتتمكن من تسجيل الدخول والاطلاع على كتبك وطلباتك في أي وقت.
                      </p>
                    </div>
                  </div>

                  {passwordChangeMessage && (
                    <div
                      className={`p-3.5 rounded-2xl border text-xs font-bold flex items-center gap-2.5 ${
                        passwordChangeMessage.type === 'success'
                          ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800/70'
                          : 'bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-300 border-rose-300 dark:border-rose-800/70'
                      }`}
                    >
                      {passwordChangeMessage.type === 'success' ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      ) : (
                        <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                      )}
                      <span>{passwordChangeMessage.text}</span>
                    </div>
                  )}

                  <div className="space-y-3 bg-slate-50 dark:bg-slate-800/70 p-4 rounded-2xl border border-slate-200 dark:border-slate-700">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        كلمة المرور الحالية (إن وُجدت)
                      </label>
                      <div className="relative">
                        <input
                          type="password"
                          value={currentPassword}
                          onChange={(e) => setCurrentPassword(e.target.value)}
                          placeholder="أدخل كلمة المرور الحالية (اتركها فارغة إن لم تكن تملك كلمة مرور)"
                          className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-base sm:text-xs text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-blue-500 outline-none font-mono placeholder:text-slate-400 dark:placeholder:text-slate-500"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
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
                          className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-base sm:text-xs text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-blue-500 outline-none font-mono placeholder:text-slate-400 dark:placeholder:text-slate-500"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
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
                          className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-base sm:text-xs text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-blue-500 outline-none font-mono placeholder:text-slate-400 dark:placeholder:text-slate-500"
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
            <div className="bg-slate-50 dark:bg-slate-800/60 p-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0 safe-bottom">
              <button
                onClick={() => {
                  setIsAccountModalOpen(false);
                  onLogout();
                }}
                className="text-xs font-bold text-rose-600 dark:text-rose-400 hover:text-rose-700 bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 dark:hover:bg-rose-900/60 px-3.5 py-2 rounded-xl transition flex items-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>تسجيل الخروج</span>
              </button>

              <button
                onClick={() => setIsAccountModalOpen(false)}
                className="bg-slate-900 dark:bg-slate-700 hover:bg-slate-800 dark:hover:bg-slate-600 text-white text-xs font-bold px-4 py-2 rounded-xl transition cursor-pointer"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Book Detail & Request Borrow Modal */}
      {selectedBookModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 dark:bg-slate-950/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl max-w-lg w-full overflow-hidden shadow-2xl border border-slate-200 dark:border-slate-800 animate-in slide-in-from-bottom sm:slide-in-from-bottom-0 sm:zoom-in-95 duration-200 max-h-[92dvh] flex flex-col">
            {/* Modal Header */}
            <div className="bg-slate-900 dark:bg-slate-950 text-white pt-2.5 pb-4 px-4 sm:p-5 shrink-0 border-b border-slate-800">
              <div className="sm:hidden w-10 h-1.5 rounded-full bg-slate-600/80 mx-auto mb-2.5" />
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <BookOpen className="w-5 h-5 text-blue-400" />
                  <h3 className="text-sm font-bold">تفاصيل الكتاب وطلب الاستعارة</h3>
                </div>
                <button
                  onClick={() => setSelectedBookModal(null)}
                  className="text-slate-400 hover:text-white w-10 h-10 sm:w-8 sm:h-8 flex items-center justify-center rounded-full hover:bg-white/10 text-base cursor-pointer shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Modal Body */}
            <div className="p-4 sm:p-6 space-y-4 overflow-y-auto flex-1 overscroll-contain text-slate-900 dark:text-slate-100">
              <div className="flex gap-3 sm:gap-4">
                {selectedBookModal.cover_url ? (
                  <img
                    src={selectedBookModal.cover_url}
                    alt={selectedBookModal.title}
                    referrerPolicy="no-referrer"
                    className="w-20 sm:w-24 h-28 sm:h-34 object-cover rounded-xl border border-slate-200 dark:border-slate-700 shrink-0 shadow-xs"
                  />
                ) : (
                  <div className="w-20 sm:w-24 h-28 sm:h-34 bg-slate-100 dark:bg-slate-800 rounded-xl flex items-center justify-center text-slate-400 dark:text-slate-500 shrink-0">
                    <BookOpen className="w-8 h-8" />
                  </div>
                )}

                <div className="space-y-1 sm:space-y-1.5 flex-1 min-w-0">
                  <span className="text-[11px] sm:text-xs font-bold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/60 px-2 py-0.5 rounded inline-block">
                    {selectedBookModal.category_name}
                  </span>
                  <h3 className="book-title-text text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 leading-snug">{selectedBookModal.title}</h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300">المؤلف: {selectedBookModal.author}</p>
                  <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
                    {selectedBookModal.publisher ? `الناشر: ${selectedBookModal.publisher} ` : ''}
                    {selectedBookModal.publish_year ? `(${selectedBookModal.publish_year}م)` : ''}
                  </p>

                  <div className="flex flex-wrap items-center gap-1.5 pt-1 text-xs">
                    <span
                      className={`font-bold px-2 py-0.5 rounded text-[11px] ${
                        selectedBookModal.available_copies > 0
                          ? 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300'
                          : 'bg-rose-100 dark:bg-rose-950/70 text-rose-800 dark:text-rose-300'
                      }`}
                    >
                      {selectedBookModal.available_copies > 0
                        ? `المتوفر: ${selectedBookModal.available_copies} نسخ`
                        : 'غير متوفر حالياً'}
                    </span>
                    <span className="font-mono text-slate-500 dark:text-slate-300 text-[11px] bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded">
                      الرف: {selectedBookModal.shelf_location || 'المكتبة المدرسية'}
                    </span>
                    {(() => {
                      const sticker = getBookStickerCode(selectedBookModal);
                      if (!sticker) return null;
                      return (
                        <span className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-amber-900 dark:text-amber-200 bg-amber-100/90 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-800/70 px-2 py-0.5 rounded shadow-2xs">
                          <Tag className="w-3 h-3 text-amber-700 dark:text-amber-400" />
                          <span>ملصق الكعب: {sticker}</span>
                        </span>
                      );
                    })()}
                  </div>
                </div>
              </div>

              {selectedBookModal.description && (
                <div className="bg-slate-50 dark:bg-slate-800/70 p-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                  <h4 className="font-bold text-slate-900 dark:text-slate-100 mb-1">نبذة عن الكتاب:</h4>
                  <p>{selectedBookModal.description}</p>
                </div>
              )}

              {/* Save to Favorites / Read Later Buttons */}
              {!isSearchOnlyUser && allowStudentSavedBooks && (
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      if (!currentUser) {
                        setSelectedBookModal(null);
                        onLoginClick();
                      } else {
                        handleToggleBookSave(null, selectedBookModal, 'favorite');
                      }
                    }}
                    className={`py-2.5 px-3 rounded-xl border text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer ${
                      favoriteBookIds.has(selectedBookModal.id)
                        ? 'bg-rose-50 dark:bg-rose-950/60 border-rose-300 dark:border-rose-700 text-rose-700 dark:text-rose-300 shadow-2xs'
                        : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-rose-50/70 dark:hover:bg-rose-950/40 hover:border-rose-200 dark:hover:border-rose-800'
                    }`}
                  >
                    <Heart className={`w-4 h-4 ${favoriteBookIds.has(selectedBookModal.id) ? 'fill-current text-rose-600 dark:text-rose-400' : 'text-rose-500'}`} />
                    <span>{favoriteBookIds.has(selectedBookModal.id) ? 'محفوظ في المفضلة' : 'إضافة للمفضلة'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (!currentUser) {
                        setSelectedBookModal(null);
                        onLoginClick();
                      } else {
                        handleToggleBookSave(null, selectedBookModal, 'read_later');
                      }
                    }}
                    className={`py-2.5 px-3 rounded-xl border text-xs font-bold transition flex items-center justify-center gap-2 cursor-pointer ${
                      readLaterBookIds.has(selectedBookModal.id)
                        ? 'bg-amber-50 dark:bg-amber-950/60 border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300 shadow-2xs'
                        : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-amber-50/70 dark:hover:bg-amber-950/40 hover:border-amber-200 dark:hover:border-amber-800'
                    }`}
                  >
                    <Bookmark className={`w-4 h-4 ${readLaterBookIds.has(selectedBookModal.id) ? 'fill-current text-amber-600 dark:text-amber-400' : 'text-amber-500'}`} />
                    <span>{readLaterBookIds.has(selectedBookModal.id) ? 'محفوظ للقراءة لاحقاً' : 'حفظ للقراءة لاحقاً'}</span>
                  </button>
                </div>
              )}

              {/* Borrow Request Form if logged in */}
              {currentUser ? (
                (currentUser.is_search_only || currentUser.role === 'search_only') ? (
                  <div className="bg-purple-50/90 dark:bg-purple-950/40 border border-purple-200/90 dark:border-purple-800/70 rounded-2xl p-4 text-right space-y-2.5">
                    <div className="flex items-center gap-2 text-purple-950 dark:text-purple-200 font-bold text-xs">
                      <Search className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                      <span>حساب مخصص للبحث والاستعلام فقط</span>
                    </div>
                    <p className="text-xs text-purple-800 dark:text-purple-300 leading-relaxed">
                      أنت مسجل الدخول بحساب مخصص للبحث والاستعلام في الفهرس الآلي. يمكنك تصفح تفاصيل الكتاب وموقعه في الرف ورمز التصنيف وتوفر النسخ، بينما طلبات الاستعارة غير متاحة لهذا الحساب.
                    </p>
                    <div className="text-[11px] text-purple-700 dark:text-purple-200 bg-white/80 dark:bg-slate-900/80 p-2.5 rounded-xl border border-purple-200/60 dark:border-purple-800/60 flex items-center gap-2">
                      <span>💡</span>
                      <span>لتقديم طلب استعارة، يرجى تسجيل الدخول بحسابك الطلابي الشخصي أو مراجعة أمين المكتبة في مكتب الإعارة.</span>
                    </div>
                  </div>
                ) : !allowStudentRequests ? (
                  <div className="bg-amber-50/90 dark:bg-amber-950/40 border border-amber-200/90 dark:border-amber-800/70 rounded-2xl p-4 text-right space-y-2">
                    <div className="flex items-center gap-2 text-amber-950 dark:text-amber-200 font-bold text-xs">
                      <Lock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                      <span>طلبات الاستعارة الإلكترونية معطلة حالياً للطلاب</span>
                    </div>
                    <p className="text-xs text-amber-800 dark:text-amber-300 leading-relaxed">
                      تم إيقاف إرسال طلبات الاستعارة عبر بوابة الطلاب مؤقتاً من إعدادات المكتبة. يمكنك الاطلاع على بيانات الكتاب وموقعه على الرف والتوجه لمكتب الإعارة للاستفادة منه.
                    </p>
                  </div>
                ) : (
                  <div className="bg-blue-50/70 dark:bg-blue-950/30 p-3.5 sm:p-4 rounded-2xl border border-blue-200/70 dark:border-blue-800/60 space-y-3">
                    <h4 className="text-xs font-bold text-blue-900 dark:text-blue-200">
                      طلب استعارة هذا الكتاب {isStudentAccount(currentUser) ? 'للطالب' : 'للمستفيد'}: {currentUser.full_name}
                    </h4>
                  
                  {/* Select loan type */}
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1.5 flex items-center justify-between">
                      <span>نوع الاستعارة المطلوبة *</span>
                      <span className="text-[10px] text-blue-700 dark:text-blue-400 font-medium">حدد نمط الاستفادة من الكتاب</span>
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={selectedBookExternalRestriction.blocked}
                        onClick={() => {
                          if (selectedBookExternalRestriction.blocked) return;
                          setRequestLoanType('external');
                          setIsCustomRequestDays(false);
                          setRequestDays(defaultExternalLoanDays);
                          setDurationError(null);
                        }}
                        className={`p-2.5 rounded-xl border text-right transition flex items-start gap-2.5 ${
                          selectedBookExternalRestriction.blocked
                            ? 'bg-slate-100 dark:bg-slate-900/50 border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-500 opacity-75 cursor-not-allowed'
                            : requestLoanType === 'external'
                            ? 'bg-blue-600 text-white border-blue-600 shadow-2xs ring-2 ring-blue-200 dark:ring-blue-500/40 cursor-pointer'
                            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-blue-50/50 dark:hover:bg-slate-800 cursor-pointer'
                        }`}
                      >
                        <Home
                          className={`w-4 h-4 shrink-0 mt-0.5 ${
                            selectedBookExternalRestriction.blocked
                              ? 'text-slate-400'
                              : requestLoanType === 'external'
                              ? 'text-white'
                              : 'text-blue-600 dark:text-blue-400'
                          }`}
                        />
                        <div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <strong className="text-xs font-bold block">استعارة خارجية (للمنزل)</strong>
                            {selectedBookExternalRestriction.blocked && (
                              <span className="inline-flex items-center gap-0.5 text-[9px] font-bold px-1.5 py-0.5 rounded bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/70">
                                <Lock className="w-2.5 h-2.5" />
                                <span>غير متاحة</span>
                              </span>
                            )}
                          </div>
                          <span
                            className={`text-[10px] block mt-0.5 ${
                              selectedBookExternalRestriction.blocked
                                ? 'text-slate-400 dark:text-slate-500'
                                : requestLoanType === 'external'
                                ? 'text-blue-100'
                                : 'text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            {selectedBookExternalRestriction.blocked
                              ? 'متاح للمطالعة الداخلية داخل المكتبة فقط'
                              : 'أخذ الكتاب إلى المنزل بالمدة التي تحددها'}
                          </span>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setRequestLoanType('internal');
                          setIsCustomRequestDays(false);
                          setRequestDays(0);
                          setDurationError(null);
                        }}
                        className={`p-2.5 rounded-xl border text-right transition cursor-pointer flex items-start gap-2.5 ${
                          requestLoanType === 'internal'
                            ? 'bg-amber-600 text-white border-amber-600 shadow-2xs ring-2 ring-amber-200 dark:ring-amber-500/40'
                            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-amber-50/50 dark:hover:bg-slate-800'
                        }`}
                      >
                        <School className={`w-4 h-4 shrink-0 mt-0.5 ${requestLoanType === 'internal' ? 'text-white' : 'text-amber-600 dark:text-amber-400'}`} />
                        <div>
                          <strong className="text-xs font-bold block">استعارة داخلية (قاعة المكتبة)</strong>
                          <span className={`text-[10px] block mt-0.5 ${requestLoanType === 'internal' ? 'text-amber-100' : 'text-slate-500 dark:text-slate-400'}`}>
                            مطالعة داخل مركز مصادر التعلم لليوم نفسه أو المدة المحددة
                          </span>
                        </div>
                      </button>
                    </div>
                    {selectedBookExternalRestriction.blocked && (
                      <div className="mt-2 bg-amber-50/90 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 rounded-xl p-2.5 flex items-start gap-2 text-[11px] text-amber-900 dark:text-amber-200 font-semibold">
                        <Lock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                        <span>{selectedBookExternalRestriction.reason}</span>
                      </div>
                    )}
                  </div>

                  {/* Select loan duration */}
                  <div className="bg-white dark:bg-slate-900/80 p-3 rounded-xl border border-blue-200/80 dark:border-slate-700 space-y-2.5">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <label className="text-[11px] font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                        <span>{requestLoanType === 'internal' ? 'مدة الاستعارة الداخلية المطلوبة *' : 'مدة الاستعارة المطلوبة *'}</span>
                      </label>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800/70">
                        {effectiveRequestDays === 0 ? 'نفس اليوم' : `${effectiveRequestDays} يوم`}
                      </span>
                    </div>

                    {requestLoanType === 'internal' ? (
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                        {[
                          { days: 0, label: 'نفس اليوم' },
                          { days: 1, label: 'يوم واحد' },
                          { days: 2, label: 'يومان' },
                          { days: 3, label: '3 أيام' },
                        ].map((item) => (
                          <button
                            key={item.days}
                            type="button"
                            onClick={() => {
                              setRequestDays(item.days);
                              setIsCustomRequestDays(false);
                              setDurationError(null);
                            }}
                            className={`min-h-[42px] sm:min-h-0 py-2 px-1.5 text-[11px] font-bold rounded-xl border transition cursor-pointer text-center ${
                              !isCustomRequestDays && requestDays === item.days
                                ? 'bg-amber-600 text-white border-amber-600 shadow-2xs'
                                : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                            }`}
                          >
                            {item.label}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => {
                            setIsCustomRequestDays(true);
                            if (!customRequestDaysValue) setCustomRequestDaysValue('4');
                            setDurationError(null);
                          }}
                          className={`col-span-2 sm:col-span-1 min-h-[42px] sm:min-h-0 py-2 px-1.5 text-[11px] font-bold rounded-xl border transition cursor-pointer text-center ${
                            isCustomRequestDays
                              ? 'bg-amber-600 text-white border-amber-600 shadow-2xs ring-2 ring-amber-200 dark:ring-amber-500/40'
                              : 'bg-white dark:bg-slate-900 border-dashed border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40'
                          }`}
                        >
                          مدة مخصصة
                        </button>
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                        {[
                          { days: 3, label: '3 أيام' },
                          { days: 7, label: 'أسبوع (7)' },
                          { days: 14, label: 'أسبوعان (14)' },
                          { days: 30, label: 'شهر (30)' },
                        ].map((item) => (
                          <button
                            key={item.days}
                            type="button"
                            onClick={() => {
                              setRequestDays(item.days);
                              setIsCustomRequestDays(false);
                              setDurationError(null);
                            }}
                            className={`min-h-[42px] sm:min-h-0 py-2 px-1.5 text-[11px] font-bold rounded-xl border transition cursor-pointer text-center ${
                              !isCustomRequestDays && requestDays === item.days
                                ? 'bg-blue-600 text-white border-blue-600 shadow-2xs'
                                : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                            }`}
                          >
                            {item.label}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => {
                            setIsCustomRequestDays(true);
                            if (!customRequestDaysValue) setCustomRequestDaysValue('10');
                            setDurationError(null);
                          }}
                          className={`col-span-2 sm:col-span-1 min-h-[42px] sm:min-h-0 py-2 px-1.5 text-[11px] font-bold rounded-xl border transition cursor-pointer text-center ${
                            isCustomRequestDays
                              ? 'bg-blue-600 text-white border-blue-600 shadow-2xs ring-2 ring-blue-200 dark:ring-blue-500/40'
                              : 'bg-white dark:bg-slate-900 border-dashed border-blue-300 dark:border-blue-700 text-blue-800 dark:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-950/40'
                          }`}
                        >
                          مدة مخصصة
                        </button>
                      </div>
                    )}

                    {isCustomRequestDays && (
                      <div className="bg-slate-50 dark:bg-slate-800/80 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 space-y-1.5 animate-in fade-in duration-150">
                        <div className="flex items-center justify-between text-[11px] font-bold text-slate-700 dark:text-slate-200">
                          <span>حدد عدد الأيام المطلوبة:</span>
                          <span className="text-[10px] text-slate-500 dark:text-slate-400 font-mono">
                            {requestLoanType === 'internal' ? 'من 0 إلى 365 يوماً' : 'من 1 إلى 365 يوماً'}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              const min = requestLoanType === 'internal' ? 0 : 1;
                              const cur = parseInt(customRequestDaysValue, 10);
                              const next = Number.isNaN(cur) ? min : Math.max(min, cur - 1);
                              setCustomRequestDaysValue(String(next));
                              setDurationError(null);
                            }}
                            className="w-11 h-11 sm:w-8 sm:h-8 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 font-bold flex items-center justify-center transition cursor-pointer"
                          >
                            -
                          </button>
                          <input
                            type="number"
                            min={requestLoanType === 'internal' ? 0 : 1}
                            max={365}
                            value={customRequestDaysValue}
                            onChange={(e) => {
                              setCustomRequestDaysValue(e.target.value);
                              if (durationError) setDurationError(null);
                            }}
                            placeholder={requestLoanType === 'internal' ? '0 لنفس اليوم، أو اكتب الأيام' : 'مثال: 10'}
                            className="flex-1 text-center font-bold font-mono py-2 sm:py-1.5 px-3 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg text-base sm:text-xs outline-none focus:ring-2 focus:ring-blue-500"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              const min = requestLoanType === 'internal' ? 0 : 1;
                              const cur = parseInt(customRequestDaysValue, 10);
                              const next = Number.isNaN(cur) ? min : Math.min(365, cur + 1);
                              setCustomRequestDaysValue(String(next));
                              setDurationError(null);
                            }}
                            className="w-11 h-11 sm:w-8 sm:h-8 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 font-bold flex items-center justify-center transition cursor-pointer"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    )}

                    {durationError && (
                      <p className="text-[11px] text-rose-600 dark:text-rose-400 font-bold flex items-center gap-1">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>{durationError}</span>
                      </p>
                    )}

                    <p className="text-[10px] text-slate-500 dark:text-slate-400">
                      تاريخ الإرجاع المقترح (عند الاعتماد اليوم):{' '}
                      <strong className="text-slate-700 dark:text-slate-200">{expectedReturnDateLabel}</strong>
                    </p>
                  </div>

                  {/* Civil registry input required for borrowing */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1 flex items-center justify-between">
                        <span className="flex items-center gap-1">
                          <ShieldCheck className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                          <span>السجل المدني للمستعير *</span>
                        </span>
                        <span className="text-[10px] text-emerald-700 dark:text-emerald-300 font-bold bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/60 px-1.5 py-0.5 rounded">إلزامي</span>
                      </label>
                      <input
                        type="text"
                        value={requestCivilId}
                        onChange={(e) => {
                          setRequestCivilId(e.target.value);
                          if (civilError) setCivilError(null);
                        }}
                        placeholder="أدخل رقم السجل المدني (10 أرقام)"
                        className="w-full bg-white dark:bg-slate-900 border border-blue-200 dark:border-slate-700 rounded-xl px-3 py-2 text-base sm:text-xs text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-blue-500 font-mono placeholder:text-slate-400 dark:placeholder:text-slate-500"
                        required
                      />
                      {civilError && (
                        <p className="mt-1 text-[11px] text-red-600 dark:text-red-400 font-medium flex items-center gap-1">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                          <span>{civilError}</span>
                        </p>
                      )}
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1 flex items-center justify-between">
                        <span className="flex items-center gap-1">
                          <Phone className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                          <span>رقم الجوال</span>
                        </span>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400 font-medium">اختياري للتواصل</span>
                      </label>
                      <input
                        type="text"
                        value={requestPhone}
                        onChange={(e) => {
                          setRequestPhone(e.target.value);
                          if (phoneError) setPhoneError(null);
                        }}
                        placeholder="05xxxxxxxx"
                        className="w-full bg-white dark:bg-slate-900 border border-blue-200 dark:border-slate-700 rounded-xl px-3 py-2 text-base sm:text-xs text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-blue-500 font-mono placeholder:text-slate-400 dark:placeholder:text-slate-500"
                      />
                      {phoneError && (
                        <p className="mt-1 text-[11px] text-red-600 dark:text-red-400 font-medium flex items-center gap-1">
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                          <span>{phoneError}</span>
                        </p>
                      )}
                    </div>
                  </div>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 -mt-1">
                    يُستخدم السجل المدني لتوثيق الاستعارة في السجل المدرسي، ورقم الجوال للتذكير بموعد الإرجاع.
                  </p>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                      ملاحظة أو موضوع بحثك (اختياري):
                    </label>
                    <textarea
                      rows={2}
                      value={requestNotes}
                      onChange={(e) => setRequestNotes(e.target.value)}
                      placeholder="اكتب ملاحظة أو سبب الاستعارة (اختياري)..."
                      className="w-full bg-white dark:bg-slate-900 border border-blue-200 dark:border-slate-700 rounded-xl p-2.5 text-base sm:text-xs text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-blue-500 placeholder:text-slate-400 dark:placeholder:text-slate-500"
                    />
                  </div>

                  {/* Mandatory Borrower Preservation Pledge */}
                  <div
                    className={`rounded-xl border p-3.5 space-y-2.5 transition ${
                      pledgeAccepted
                        ? 'bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-700'
                        : pledgeError
                        ? 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-300 dark:border-rose-700'
                        : 'bg-amber-50/70 dark:bg-amber-950/25 border-amber-200 dark:border-amber-800/70'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                        <ShieldCheck
                          className={`w-4 h-4 shrink-0 ${
                            pledgeAccepted
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-amber-600 dark:text-amber-400'
                          }`}
                        />
                        <span>تعهد المحافظة على الكتاب *</span>
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-white/80 dark:bg-slate-900/70 text-amber-800 dark:text-amber-300 border border-amber-200/80 dark:border-amber-800/60">
                        إلزامي
                      </span>
                    </div>

                    <p className="text-xs font-semibold text-slate-800 dark:text-slate-100 leading-relaxed bg-white/90 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-700/80 rounded-xl p-2.5">
                      {borrowingPledgeText}
                    </p>

                    <label className="flex items-start gap-2.5 cursor-pointer select-none pt-0.5">
                      <input
                        type="checkbox"
                        checked={pledgeAccepted}
                        onChange={(e) => {
                          setPledgeAccepted(e.target.checked);
                          if (pledgeError) setPledgeError(null);
                        }}
                        className="mt-0.5 w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer shrink-0"
                      />
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-200 leading-snug">
                        أقر وأوافق على هذا التعهد وألتزم بالمحافظة على الكتاب.
                      </span>
                    </label>

                    {pledgeError && (
                      <p className="text-[11px] text-rose-600 dark:text-rose-400 font-bold flex items-center gap-1">
                        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        <span>{pledgeError}</span>
                      </p>
                    )}
                  </div>
                </div>
              )) : (
                <div className="bg-amber-50 dark:bg-amber-950/40 p-3 rounded-xl border border-amber-200 dark:border-amber-800/70 text-amber-800 dark:text-amber-200 text-xs flex items-center gap-2">
                  <Info className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
                  <span>لاستعارة هذا الكتاب، يرجى تسجيل الدخول بحساب الطالب أو إنشاء حساب جديد.</span>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="bg-slate-50 dark:bg-slate-800/60 p-3.5 sm:p-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0 safe-bottom">
              <button
                onClick={() => setSelectedBookModal(null)}
                className="min-h-[44px] sm:min-h-0 text-xs text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                إغلاق
              </button>

              <div className="flex-1 sm:flex-initial flex justify-end">
                {currentUser ? (
                  (currentUser.is_search_only || currentUser.role === 'search_only') ? (
                    <span className="text-xs font-bold text-purple-900 dark:text-purple-200 bg-purple-100 dark:bg-purple-950/60 border border-purple-200 dark:border-purple-800/70 px-3.5 py-2 rounded-xl flex items-center gap-1.5 shadow-2xs">
                      <Search className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                      <span>حساب بحث فقط</span>
                    </span>
                  ) : !allowStudentRequests ? (
                    <span className="text-xs font-bold text-amber-900 dark:text-amber-200 bg-amber-100 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800/70 px-3.5 py-2 rounded-xl flex items-center gap-1.5 shadow-2xs">
                      <Lock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                      <span>الطلب الإلكتروني معطّل</span>
                    </span>
                  ) : (
                    <button
                      onClick={() => handleRequestBorrow(selectedBookModal)}
                      disabled={selectedBookModal.available_copies <= 0 || isSubmittingRequest}
                      className="w-full sm:w-auto min-h-[44px] sm:min-h-0 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-4 sm:px-5 py-2.5 rounded-xl shadow-xs transition flex items-center justify-center gap-1.5 cursor-pointer disabled:bg-slate-300 dark:disabled:bg-slate-700"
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
                    className="w-full sm:w-auto min-h-[44px] sm:min-h-0 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold px-4 sm:px-5 py-2.5 rounded-xl shadow-xs transition flex items-center justify-center gap-1.5 cursor-pointer"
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
      {isSettingsModalOpen && (
        <Suspense fallback={null}>
          <StudentSettingsModal
            isOpen={isSettingsModalOpen}
            onClose={() => setIsSettingsModalOpen(false)}
            currentUser={currentUser}
            studentLoans={studentLoans}
            studentRequests={studentRequests}
            onUpdateUser={onUpdateUser}
            onPreferencesChange={(newPrefs) => {
              setStudentPrefs(newPrefs);
            }}
            librarySettings={librarySettings}
          />
        </Suspense>
      )}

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
      {/* Quote Image Lightbox Modal */}
      {quoteImageLightboxUrl && (
        <div
          className="fixed inset-0 z-[100] bg-slate-950/85 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setQuoteImageLightboxUrl(null)}
        >
          <div
            className="relative max-w-4xl w-full bg-slate-900 rounded-2xl border border-slate-700 overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-800 text-white text-xs font-bold">
              <span className="inline-flex items-center gap-1.5">
                <ImageIcon className="w-4 h-4 text-emerald-400" />
                <span>معاينة الصورة المرفقة مع الاقتباس</span>
              </span>
              <button
                type="button"
                onClick={() => setQuoteImageLightboxUrl(null)}
                className="w-10 h-10 sm:w-8 sm:h-8 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 flex items-center justify-center transition cursor-pointer"
                aria-label="إغلاق المعاينة"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-3 sm:p-5 bg-slate-950 flex items-center justify-center max-h-[80vh]">
              <img
                src={quoteImageLightboxUrl}
                alt="معاينة الصورة المرفقة"
                className="max-w-full max-h-[72vh] object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}

      {/* Edit & Resubmit Rejected Quote Modal */}
      {editingQuote && (
        <div
          className="fixed inset-0 z-[105] bg-slate-950/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          dir="rtl"
          onClick={() => !savingEditQuote && setEditingQuote(null)}
        >
          <form
            onSubmit={handleStudentResubmitQuote}
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-t-3xl sm:rounded-2xl max-w-lg w-full shadow-2xl overflow-hidden flex flex-col max-h-[92dvh]"
          >
            <div className="px-4 py-3.5 sm:px-5 bg-slate-900 text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2 text-sm font-extrabold">
                <Edit3 className="w-4 h-4 text-blue-400" />
                <span>تعديل وإعادة إرسال الاقتباس #{editingQuote.id}</span>
              </div>
              <button
                type="button"
                disabled={savingEditQuote}
                onClick={() => setEditingQuote(null)}
                className="w-8 h-8 rounded-full hover:bg-white/10 text-slate-300 hover:text-white flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 sm:p-5 space-y-3.5 overflow-y-auto flex-1 text-xs">
              {editingQuote.rejection_reason && (
                <div className="bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/70 rounded-xl p-3 text-rose-900 dark:text-rose-200">
                  <span className="font-bold block mb-0.5">سبب الرفض السابق:</span>
                  <span>{editingQuote.rejection_reason}</span>
                </div>
              )}

              {editQuoteError && (
                <div className="bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-xl p-2.5 text-rose-800 dark:text-rose-300 font-bold">
                  {editQuoteError}
                </div>
              )}

              <div className="space-y-1">
                <label className="block font-bold text-slate-700 dark:text-slate-200">نص الاقتباس *</label>
                <textarea
                  rows={4}
                  required
                  maxLength={1000}
                  value={editQuoteText}
                  onChange={(e) => setEditQuoteText(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl p-3 text-xs sm:text-sm text-slate-900 dark:text-slate-100 outline-none focus:border-blue-500 resize-y"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block font-bold text-slate-700 dark:text-slate-200">اسم الكتاب / المصدر *</label>
                  <input
                    type="text"
                    required
                    maxLength={200}
                    value={editBookTitle}
                    onChange={(e) => setEditBookTitle(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-slate-100 outline-none focus:border-blue-500"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block font-bold text-slate-700 dark:text-slate-200">رقم الصفحة</label>
                  <input
                    type="text"
                    maxLength={30}
                    value={editPageNumber}
                    onChange={(e) => setEditPageNumber(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-slate-100 outline-none focus:border-blue-500 tabular-nums"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block font-bold text-slate-700 dark:text-slate-200">تصنيف الاقتباس</label>
                  <input
                    type="text"
                    maxLength={100}
                    value={editQuoteCategory}
                    onChange={(e) => setEditQuoteCategory(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-slate-100 outline-none focus:border-blue-500"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block font-bold text-slate-700 dark:text-slate-200">الاسم المرسل</label>
                  <input
                    type="text"
                    maxLength={120}
                    value={editSubmittedByName}
                    onChange={(e) => setEditSubmittedByName(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-slate-100 outline-none focus:border-blue-500"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block font-bold text-slate-700 dark:text-slate-200">الفصل</label>
                  <input
                    type="text"
                    maxLength={40}
                    value={editClassGrade}
                    onChange={(e) => setEditClassGrade(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-slate-100 outline-none focus:border-blue-500"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block font-bold text-slate-700 dark:text-slate-200">الشعبة</label>
                  <input
                    type="text"
                    maxLength={40}
                    value={editClassSection}
                    onChange={(e) => setEditClassSection(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-slate-100 outline-none focus:border-blue-500"
                  />
                </div>
              </div>
            </div>

            <div className="p-4 bg-slate-50 dark:bg-slate-800/50 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2 shrink-0 safe-bottom">
              <button
                type="button"
                disabled={savingEditQuote}
                onClick={() => setEditingQuote(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={savingEditQuote}
                className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{savingEditQuote ? 'جاري الإرسال...' : 'إعادة إرسال للمراجعة'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Sleek Mobile Bottom Navigation Bar (< sm, hidden in kiosk search_only mode) */}
      {!isSearchOnlyUser && (
        <nav
          aria-label="التنقل السريع للجوال"
          className="sm:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 shadow-[0_-4px_20px_rgba(15,23,42,0.08)] px-1.5 pt-1.5 safe-bottom-nav"
        >
          <div className="flex items-center justify-around gap-1 max-w-md mx-auto">
            <button
              type="button"
              onClick={() => {
                setListFilter('all');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className={`flex-1 min-h-[44px] py-1 px-1.5 rounded-xl flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold transition cursor-pointer ${
                listFilter === 'all' && !isAccountModalOpen && !isSettingsModalOpen
                  ? 'text-blue-600 dark:text-blue-400 bg-blue-50/70 dark:bg-blue-950/40'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <BookOpen className="w-4 h-4 shrink-0" />
              <span>الفهرس</span>
            </button>

            {currentUser && allowStudentSavedBooks && (
              <button
                type="button"
                onClick={() => {
                  setListFilter((prev) => (prev === 'favorites' ? 'all' : 'favorites'));
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className={`flex-1 min-h-[44px] py-1 px-1.5 rounded-xl flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold transition cursor-pointer relative ${
                  listFilter === 'favorites'
                    ? 'text-rose-600 dark:text-rose-400 bg-rose-50/70 dark:bg-rose-950/40'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Heart className={`w-4 h-4 shrink-0 ${listFilter === 'favorites' ? 'fill-current' : ''}`} />
                <span>المفضلة</span>
              </button>
            )}

            {magazinesEnabled && onOpenMagazines && (
              <button
                type="button"
                onClick={onOpenMagazines}
                className="flex-1 min-h-[44px] py-1 px-1.5 rounded-xl flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                <Newspaper className="w-4 h-4 shrink-0 text-blue-600 dark:text-blue-400" />
                <span>المجلة</span>
              </button>
            )}

            {currentUser ? (
              <button
                type="button"
                onClick={() => {
                  setIsAccountModalOpen(true);
                  onRefreshStudentData();
                }}
                className={`flex-1 min-h-[44px] py-1 px-1.5 rounded-xl flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold transition cursor-pointer relative ${
                  isAccountModalOpen
                    ? 'text-blue-600 dark:text-blue-400 bg-blue-50/70 dark:bg-blue-950/40'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <div className="relative">
                  <User className="w-4 h-4 shrink-0" />
                  {totalAccountBadge > 0 && (
                    <span className="absolute -top-1 -right-2 bg-rose-500 text-white text-[9px] font-bold min-w-[14px] h-[14px] px-0.5 rounded-full flex items-center justify-center">
                      {totalAccountBadge}
                    </span>
                  )}
                </div>
                <span>حسابي</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onLoginClick}
                className="flex-1 min-h-[44px] py-1 px-1.5 rounded-xl flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40 transition cursor-pointer"
              >
                <LogIn className="w-4 h-4 shrink-0" />
                <span>دخول</span>
              </button>
            )}

            {currentUser ? (
              allowStudentSettingsAccess && (
                <button
                  type="button"
                  onClick={() => setIsSettingsModalOpen(true)}
                  className={`flex-1 min-h-[44px] py-1 px-1.5 rounded-xl flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold transition cursor-pointer ${
                    isSettingsModalOpen
                      ? 'text-blue-600 dark:text-blue-400 bg-blue-50/70 dark:bg-blue-950/40'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <Settings className="w-4 h-4 shrink-0" />
                  <span>الإعدادات</span>
                </button>
              )
            ) : (
              <button
                type="button"
                onClick={onRegisterClick}
                className="flex-1 min-h-[44px] py-1 px-1.5 rounded-xl flex flex-col items-center justify-center gap-0.5 text-[10px] font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                <UserPlus className="w-4 h-4 shrink-0" />
                <span>حساب جديد</span>
              </button>
            )}
          </div>
        </nav>
      )}
    </div>
  );
};
