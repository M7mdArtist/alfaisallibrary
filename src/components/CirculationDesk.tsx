import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  BookCheck,
  ArrowLeftRight,
  Clock,
  AlertCircle,
  CheckCircle,
  Search,
  RefreshCw,
  User,
  Users,
  BookOpen,
  Calendar,
  ShieldCheck,
  QrCode,
  ChevronDown,
  Check,
  X,
  Home,
  School,
  UserPlus,
  UserCheck,
  Sparkles,
  Wifi,
  WifiOff,
  Lock
} from 'lucide-react';
import { Book, BorrowRecord, User as UserType } from '../types';
import { matchesArabic, searchAndRankBooks } from '../utils/arabicSearch';
import { getStoredAuthHeaders } from '../utils/authInterceptor';
import { getUserRoleLabel, isTeacherAccount, isStudentAccount } from '../utils/userRoles';
import { evaluateExternalBorrowRestriction } from '../utils/borrowRestrictions';
import { UserAvatar } from './UserAvatar';

interface CirculationDeskProps {
  books: Book[];
  patrons?: UserType[];
  activeLoans: BorrowRecord[];
  siteSettings?: Record<string, any> | null;
  onBorrow: (barcode: string, studentId: string, days: number, patronPhone?: string, loanType?: 'external' | 'internal', userId?: number) => Promise<{ success: boolean; message: string }>;
  onReturn: (recordIdOrBarcode: number | string) => Promise<{ success: boolean; message: string }>;
  onRenew: (recordId: number, extraDays: number) => Promise<{ success: boolean; message: string }>;
  currentUser: UserType | null;
  preselectedBook?: Book | null;
  onClearPreselectedBook?: () => void;
  onRefreshPatrons?: () => Promise<void> | void;
  onSyncLoans?: () => Promise<{
    success: boolean;
    message?: string;
    overdueUpdated?: number;
    repairedCopies?: number;
    activeLoansCount?: number;
    pendingRequestsCount?: number;
  }>;
}

export const CirculationDesk: React.FC<CirculationDeskProps> = ({
  books,
  patrons = [],
  activeLoans,
  siteSettings,
  onBorrow,
  onReturn,
  onRenew,
  currentUser,
  preselectedBook,
  onClearPreselectedBook,
  onRefreshPatrons,
  onSyncLoans,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'checkout' | 'checkin' | 'active_list'>('checkout');

  // Checkout states
  const [bookBarcode, setBookBarcode] = useState(preselectedBook ? preselectedBook.barcode : '');
  const [patronIdentifier, setPatronIdentifier] = useState('');
  const [patronPhone, setPatronPhone] = useState('');
  const [loanType, setLoanType] = useState<'external' | 'internal'>('external');
  const [loanDays, setLoanDays] = useState(14);
  const [internalLoanDays, setInternalLoanDays] = useState(0); // 0 = same day
  const [isCustomDays, setIsCustomDays] = useState(false);
  const [customDaysValue, setCustomDaysValue] = useState<string>('');
  const [loanTypeFilter, setLoanTypeFilter] = useState<'all' | 'external' | 'internal'>('all');
  const [isProcessing, setIsProcessing] = useState(false);
  const [isSyncingLoans, setIsSyncingLoans] = useState(false);
  const [actionMessage, setActionMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Offline loan queue & connectivity state
  const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [offlineQueue, setOfflineQueue] = useState<Array<{
    id: string;
    bookKey: string;
    patronKey: string;
    days: number;
    patronPhone?: string;
    loanType: 'external' | 'internal';
    userId?: number;
    timestamp: number;
  }>>(() => {
    try {
      const saved = localStorage.getItem('koha_offline_loan_queue');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Manual and automatic sync function for offline loans queue
  const syncOfflineQueue = async () => {
    try {
      const savedQueueStr = localStorage.getItem('koha_offline_loan_queue');
      if (!savedQueueStr) return;
      const queue = JSON.parse(savedQueueStr);
      if (!Array.isArray(queue) || queue.length === 0) return;

      setIsProcessing(true);
      setActionMessage({
        type: 'success',
        text: `جاري مزامنة (${queue.length}) عمليات إعارة كانت معلقة محلياً مع الخادم...`
      });

      let syncedCount = 0;
      const remainingQueue = [...queue];

      for (const item of queue) {
        try {
          const res = await onBorrow(
            item.bookKey,
            item.patronKey,
            item.days,
            item.patronPhone,
            item.loanType,
            item.userId
          );
          if (res.success) {
            syncedCount++;
            const idx = remainingQueue.findIndex((q: any) => q.id === item.id);
            if (idx !== -1) remainingQueue.splice(idx, 1);
          }
        } catch (itemErr) {
          console.error('Failed to sync item:', item, itemErr);
        }
      }

      localStorage.setItem('koha_offline_loan_queue', JSON.stringify(remainingQueue));
      setOfflineQueue(remainingQueue);

      if (syncedCount > 0) {
        setActionMessage({
          type: 'success',
          text: `✓ تمت مزامنة (${syncedCount}) عمليات إعارة كانت مؤجلة بنجاح وحفظها في قاعدة البيانات!`
        });
      } else if (remainingQueue.length > 0) {
        setActionMessage({
          type: 'error',
          text: 'تعذر استكمال مزامنة بعض الإعارات المعلقة. تأكد من ثبات الاتصال بالخادم والمحاولة لاحقاً.'
        });
      }
    } catch (err) {
      console.error('Auto-sync queue error:', err);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleManualSyncLoans = async () => {
    if (!isOnline) {
      setActionMessage({
        type: 'error',
        text: 'لا يمكن مزامنة الإعارات مع الخادم أثناء انقطاع الاتصال. سيتم الاحتفاظ بالإعارات المؤجلة حتى عودة الشبكة.',
      });
      return;
    }
    setIsSyncingLoans(true);
    try {
      if (offlineQueue.length > 0) {
        await syncOfflineQueue();
      }
      if (onSyncLoans) {
        const res = await onSyncLoans();
        if (!res.success) {
          setActionMessage({
            type: 'error',
            text: res.message || 'تعذر مزامنة الإعارات مع الخادم.',
          });
          return;
        }
        const detailsParts: string[] = [];
        if ((res.overdueUpdated || 0) > 0) detailsParts.push(`تحديث ${res.overdueUpdated} متأخرة`);
        if ((res.repairedCopies || 0) > 0) detailsParts.push(`موازنة أرصدة ${res.repairedCopies} كتاب`);
        const extra = detailsParts.length > 0 ? ` (${detailsParts.join('، ')})` : '';
        setActionMessage({
          type: 'success',
          text: `✓ تمت مزامنة الإعارات بنجاح: ${res.activeLoansCount ?? activeLoans.length} إعارة نشطة${extra}.`,
        });
      } else if (onRefreshPatrons) {
        await onRefreshPatrons();
        setActionMessage({
          type: 'success',
          text: '✓ تم تحديث ومزامنة سجلات الإعارات بنجاح.',
        });
      }
    } catch (err: any) {
      setActionMessage({
        type: 'error',
        text: err?.message || 'حدث خطأ غير متوقع أثناء مزامنة الإعارات.',
      });
    } finally {
      setIsSyncingLoans(false);
    }
  };

  const queueOfflineLoan = (
    targetBookKey: string,
    targetPatronKey: string,
    days: number,
    phone?: string,
    lType: 'external' | 'internal' = 'external',
    uId?: number,
    bookTitle?: string
  ) => {
    const newItem = {
      id: `off_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      bookKey: targetBookKey,
      patronKey: targetPatronKey,
      days,
      patronPhone: phone,
      loanType: lType,
      userId: uId,
      timestamp: Date.now(),
      displayTitle: bookTitle || targetBookKey
    };
    const updated = [...offlineQueue, newItem];
    setOfflineQueue(updated);
    localStorage.setItem('koha_offline_loan_queue', JSON.stringify(updated));
    setActionMessage({
      type: 'success',
      text: `✓ تم حفظ إعارة كتاب "${bookTitle || targetBookKey}" محلياً في طابور الطوارئ بنجاح! ستتم المزامنة تلقائياً مع السيرفر فور عودة الاتصال.`
    });
    setBookBarcode('');
    setSelectedBookObj(null);
    setPatronIdentifier('');
    setSelectedPatronObj(null);
    setPatronPhone('');
    if (onClearPreselectedBook) onClearPreselectedBook();
  };

  // Track online/offline status and auto-sync queue when back online
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      syncOfflineQueue();
    };

    const handleOffline = () => {
      setIsOnline(false);
      setActionMessage({
        type: 'error',
        text: 'انقطع الاتصال بالإنترنت. تم تفعيل وضع الطوارئ المحلي تلقائياً: يمكنك متابعة تسجيل الإعارات وسيتم حفظها محلياً ومزامنتها فور عودة الشبكة.'
      });
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [onBorrow]);

  // Calculate current effective days and preview of due date
  const currentEffectiveDays = useMemo(() => {
    if (loanType === 'internal') {
      if (isCustomDays) {
        const parsed = parseInt(customDaysValue, 10);
        return isNaN(parsed) || parsed < 0 ? 0 : parsed;
      }
      return internalLoanDays;
    } else {
      if (isCustomDays) {
        const parsed = parseInt(customDaysValue, 10);
        return isNaN(parsed) || parsed <= 0 ? 14 : parsed;
      }
      return loanDays;
    }
  }, [loanType, isCustomDays, customDaysValue, internalLoanDays, loanDays]);

  const dueDatePreview = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + currentEffectiveDays);
    const dateStr = d.toISOString().split('T')[0];
    if (currentEffectiveDays === 0) {
      return { dateStr, text: 'اليوم نفسه (قبل نهاية الدوام المدرسي)' };
    }
    const daysLabel =
      currentEffectiveDays === 1
        ? 'يوم واحد'
        : currentEffectiveDays === 2
        ? 'يومان'
        : currentEffectiveDays <= 10
        ? `${currentEffectiveDays} أيام`
        : `${currentEffectiveDays} يوماً`;
    return { dateStr, text: `${dateStr} (بعد ${daysLabel})` };
  }, [currentEffectiveDays]);

  // Patron Mode: 'registered' (حساب مسجل) vs 'new' (تسجيل حساب جديد)
  const [patronMode, setPatronMode] = useState<'registered' | 'new'>('registered');

  // New Patron Form States
  const [newFullName, setNewFullName] = useState('');
  const [newGrade, setNewGrade] = useState<'1' | '2' | '3'>('1');
  const [newSection, setNewSection] = useState<'1' | '2' | '3' | '4' | '5' | '6'>('1');
  const [newCivilId, setNewCivilId] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newRole, setNewRole] = useState<'student' | 'teacher'>('student');
  const [newUsername, setNewUsername] = useState('');
  const [newPassword, setNewPassword] = useState('');

  // Quick return state
  const [returnBarcode, setReturnBarcode] = useState('');

  // Patrons list with fallback fetch
  const [internalPatrons, setInternalPatrons] = useState<UserType[]>(patrons || []);
  useEffect(() => {
    if (patrons && patrons.length > 0) {
      setInternalPatrons(patrons);
    } else {
      fetch('/api/patrons', {
        headers: {
          ...getStoredAuthHeaders(),
          'x-caller-role': currentUser?.role || '',
        },
      })
        .then((res) => res.json())
        .then((data) => {
          if (Array.isArray(data)) setInternalPatrons(data);
        })
        .catch(() => {});
    }
  }, [patrons, currentUser]);

  // Dropdown states for book search
  const [selectedBookObj, setSelectedBookObj] = useState<Book | null>(preselectedBook || null);
  const [isBookDropdownOpen, setIsBookDropdownOpen] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const bookContainerRef = useRef<HTMLDivElement>(null);

  // Dropdown states for patron search
  const [selectedPatronObj, setSelectedPatronObj] = useState<UserType | null>(null);
  const [isPatronDropdownOpen, setIsPatronDropdownOpen] = useState(false);
  const [patronHighlightedIndex, setPatronHighlightedIndex] = useState(-1);
  const patronContainerRef = useRef<HTMLDivElement>(null);

  // Close dropdowns on click outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (bookContainerRef.current && !bookContainerRef.current.contains(event.target as Node)) {
        setIsBookDropdownOpen(false);
      }
      if (patronContainerRef.current && !patronContainerRef.current.contains(event.target as Node)) {
        setIsPatronDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Filter matching books for dropdown options with Arabic search normalization and relevance ranking
  const matchingBooks = useMemo(() => {
    const q = bookBarcode.trim();
    if (!q) return books.slice(0, 15);
    return searchAndRankBooks(books, q).slice(0, 15);
  }, [books, bookBarcode]);

  const handleSelectBook = (b: Book) => {
    setSelectedBookObj(b);
    setBookBarcode(b.title);
    setIsBookDropdownOpen(false);
    setHighlightedIndex(-1);
  };

  const handleBookKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isBookDropdownOpen && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      setIsBookDropdownOpen(true);
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev < matchingBooks.length - 1 ? prev + 1 : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightedIndex((prev) => (prev > 0 ? prev - 1 : matchingBooks.length - 1));
    } else if (e.key === 'Enter') {
      if (isBookDropdownOpen && highlightedIndex >= 0 && matchingBooks[highlightedIndex]) {
        e.preventDefault();
        handleSelectBook(matchingBooks[highlightedIndex]);
      }
    } else if (e.key === 'Escape') {
      setIsBookDropdownOpen(false);
    }
  };

  // Filter matching patrons for dropdown options
  const matchingPatrons = internalPatrons.filter((p) => {
    const q = patronIdentifier.trim().toLowerCase();
    if (!q) return true;
    const cleanQ = q.replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d).toString()).replace(/[\s\-_]/g, '');

    const matchesText =
      (p.full_name && matchesArabic(p.full_name, q)) ||
      (p.username && matchesArabic(p.username, q)) ||
      (p.student_id && p.student_id.toLowerCase().includes(q)) ||
      (p.phone && p.phone.toLowerCase().includes(q)) ||
      (p.grade_section && matchesArabic(p.grade_section, q)) ||
      (p.barcode && p.barcode.toLowerCase().includes(q)) ||
      String(p.id) === q;

    if (matchesText) return true;

    if (cleanQ.length > 0) {
      const normalizeNum = (val?: string) =>
        val ? val.replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d).toString()).replace(/[\s\-_]/g, '') : '';

      if (p.phone && normalizeNum(p.phone).includes(cleanQ)) return true;
      if (p.student_id && normalizeNum(p.student_id).includes(cleanQ)) return true;
      if (p.username && normalizeNum(p.username).includes(cleanQ)) return true;
      if (p.barcode && normalizeNum(p.barcode).includes(cleanQ)) return true;
    }

    return false;
  }).slice(0, 15);

  const handleSelectPatron = (p: UserType) => {
    setSelectedPatronObj(p);
    setPatronIdentifier(p.full_name || p.username);
    if (p.phone) {
      setPatronPhone(p.phone);
    }
    setIsPatronDropdownOpen(false);
    setPatronHighlightedIndex(-1);
  };

  const handlePatronKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isPatronDropdownOpen && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      setIsPatronDropdownOpen(true);
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setPatronHighlightedIndex((prev) => (prev < matchingPatrons.length - 1 ? prev + 1 : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setPatronHighlightedIndex((prev) => (prev > 0 ? prev - 1 : matchingPatrons.length - 1));
    } else if (e.key === 'Enter') {
      if (isPatronDropdownOpen && patronHighlightedIndex >= 0 && matchingPatrons[patronHighlightedIndex]) {
        e.preventDefault();
        handleSelectPatron(matchingPatrons[patronHighlightedIndex]);
      }
    } else if (e.key === 'Escape') {
      setIsPatronDropdownOpen(false);
    }
  };

  // Active loans search
  const [loanSearch, setLoanSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'overdue' | 'active'>('all');
  const LOANS_PAGE_SIZE = 30;
  const [visibleLoansCount, setVisibleLoansCount] = useState(LOANS_PAGE_SIZE);

  useEffect(() => {
    setVisibleLoansCount(LOANS_PAGE_SIZE);
  }, [loanSearch, statusFilter, loanTypeFilter, activeSubTab]);

  // Preview found book & patron
  const foundBook =
    selectedBookObj ||
    books.find(
      (b) =>
        b.barcode.toLowerCase() === bookBarcode.trim().toLowerCase() ||
        (b.isbn && b.isbn.toLowerCase() === bookBarcode.trim().toLowerCase()) ||
        b.title.toLowerCase().includes(bookBarcode.trim().toLowerCase()) ||
        String(b.id) === bookBarcode.trim()
    );

  const foundPatron =
    selectedPatronObj ||
    internalPatrons.find(
      (p) =>
        p.username.toLowerCase() === patronIdentifier.trim().toLowerCase() ||
        (p.full_name && p.full_name.toLowerCase() === patronIdentifier.trim().toLowerCase()) ||
        (p.student_id && p.student_id.toLowerCase() === patronIdentifier.trim().toLowerCase()) ||
        (p.phone && p.phone.trim() === patronIdentifier.trim()) ||
        String(p.id) === patronIdentifier.trim()
    );

  const externalBorrowRestriction = useMemo(
    () =>
      evaluateExternalBorrowRestriction(foundBook, siteSettings, {
        isStaffAction: true,
      }),
    [foundBook, siteSettings]
  );

  useEffect(() => {
    if (externalBorrowRestriction.blocked && loanType === 'external') {
      setLoanType('internal');
      setIsCustomDays(false);
    }
  }, [externalBorrowRestriction.blocked, loanType]);

  const handleQuickRegisterPatron = async (): Promise<UserType | null> => {
    if (!newFullName.trim()) {
      setActionMessage({ type: 'error', text: 'يرجى إدخال اسم المستعير الكامل أولاً لإنشاء الحساب' });
      return null;
    }

    const cleanCivil = newCivilId.trim();
    const cleanFull = newFullName.trim();
    const cleanGrade = newRole === 'student' ? `الصف ${newGrade} - شعبة ${newSection}` : '';
    const hasCustomCredentials = Boolean(newUsername.trim() && newPassword.trim());
    const autoUsername = newUsername.trim() || cleanCivil || `std_${Date.now().toString().slice(-6)}`;
    const autoPassword = hasCustomCredentials ? newPassword.trim() : undefined;

    setIsProcessing(true);
    setActionMessage(null);
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: {
          ...getStoredAuthHeaders(),
          'Content-Type': 'application/json',
          'x-caller-role': currentUser?.role || 'admin',
        },
        body: JSON.stringify({
          full_name: cleanFull,
          username: autoUsername,
          password: autoPassword,
          login_enabled: hasCustomCredentials,
          student_id: cleanCivil || autoUsername,
          role: newRole,
          is_teacher: newRole === 'teacher',
          grade_section: cleanGrade,
          phone: newPhone.trim() || undefined,
          caller_role: currentUser?.role || 'admin',
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'فشل إنشاء حساب المستعير الجديد');
      }

      const createdPatron: UserType = data.user;
      setInternalPatrons((prev) => [createdPatron, ...prev.filter((p) => p.id !== createdPatron.id)]);
      if (onRefreshPatrons) onRefreshPatrons();

      setSelectedPatronObj(createdPatron);
      setPatronIdentifier(createdPatron.full_name || createdPatron.username);
      if (createdPatron.phone) setPatronPhone(createdPatron.phone);
      setPatronMode('registered');

      setActionMessage({
        type: 'success',
        text: hasCustomCredentials
          ? `تم إنشاء حساب للمستعير "${cleanFull}" بنجاح وتحديده للإعارة!`
          : `تم إنشاء حساب للمستعير "${cleanFull}" بنجاح للإعارة (تسجيل الدخول معطّل حتى يتم تعيين بيانات الدخول من تنظيم حسابات الطلبة).`,
      });

      // Reset new form
      setNewFullName('');
      setNewCivilId('');
      setNewPhone('');
      setNewUsername('');
      setNewPassword('');

      return createdPatron;
    } catch (err: any) {
      setActionMessage({ type: 'error', text: err.message || 'حدث خطأ أثناء إنشاء الحساب' });
      return null;
    } finally {
      setIsProcessing(false);
    }
  };

  const handleIssueBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookBarcode || !bookBarcode.trim()) {
      setActionMessage({ type: 'error', text: 'يرجى إدخال اسم أو باركود الكتاب أولاً' });
      return;
    }

    if (loanType === 'external' && externalBorrowRestriction.blocked) {
      setActionMessage({ type: 'error', text: externalBorrowRestriction.reason });
      setLoanType('internal');
      setIsCustomDays(false);
      return;
    }

    setIsProcessing(true);
    setActionMessage(null);
    try {
      const bookKey = foundBook ? foundBook.barcode : bookBarcode.trim();
      let finalDays: number;
      if (loanType === 'internal') {
        if (isCustomDays) {
          const parsed = parseInt(customDaysValue, 10);
          finalDays = isNaN(parsed) || parsed < 0 ? 0 : parsed;
        } else {
          finalDays = internalLoanDays;
        }
      } else {
        if (isCustomDays) {
          const parsed = parseInt(customDaysValue, 10);
          finalDays = isNaN(parsed) || parsed <= 0 ? 14 : parsed;
        } else {
          finalDays = loanDays;
        }
      }

      let patronKey = '';
      let finalPhone: string | undefined = undefined;

      // If currently offline, queue loan immediately without server call
      if (!isOnline) {
        if (patronMode === 'new') {
          setActionMessage({
            type: 'error',
            text: 'وضع عدم الاتصال: تعذر إنشاء حساب جديد بدون اتصال بالخادم. الرجاء اختيار مستعير مسجل مسبقاً أو كتابة اسمه/رقمه لتسجيل الإعارة في طابور الطوارئ.'
          });
          setIsProcessing(false);
          return;
        }

        if (!patronIdentifier || !patronIdentifier.trim()) {
          setActionMessage({ type: 'error', text: 'يرجى اختيار المستعير أو كتابة اسمه/رقمه' });
          setIsProcessing(false);
          return;
        }

        const targetPatron = selectedPatronObj || foundPatron;
        patronKey = selectedPatronObj ? (selectedPatronObj.username || selectedPatronObj.student_id || selectedPatronObj.full_name) : patronIdentifier.trim();
        finalPhone = patronPhone.trim() || targetPatron?.phone || undefined;

        queueOfflineLoan(bookKey, patronKey, finalDays, finalPhone, loanType, selectedPatronObj?.id, foundBook?.title);
        setIsProcessing(false);
        return;
      }

      if (patronMode === 'new') {
        if (!newFullName.trim()) {
          setActionMessage({ type: 'error', text: 'يرجى إدخال اسم المستعير الجديد لإنشاء حسابه وإتمام الإعارة' });
          setIsProcessing(false);
          return;
        }

        const cleanCivil = newCivilId.trim();
        const cleanFull = newFullName.trim();
        const cleanGrade = newRole === 'student' ? `الصف ${newGrade} - شعبة ${newSection}` : '';
        const hasCustomCredentials = Boolean(newUsername.trim() && newPassword.trim());
        const autoUsername = newUsername.trim() || cleanCivil || `std_${Date.now().toString().slice(-6)}`;
        const autoPassword = hasCustomCredentials ? newPassword.trim() : undefined;

        // 1. Register the new user
        const regRes = await fetch('/api/auth/register', {
          method: 'POST',
          headers: {
            ...getStoredAuthHeaders(),
            'Content-Type': 'application/json',
            'x-caller-role': currentUser?.role || 'admin',
          },
          body: JSON.stringify({
            full_name: cleanFull,
            username: autoUsername,
            password: autoPassword,
            login_enabled: hasCustomCredentials,
            student_id: cleanCivil || autoUsername,
            role: newRole,
            is_teacher: newRole === 'teacher',
            grade_section: cleanGrade,
            phone: newPhone.trim() || undefined,
            caller_role: currentUser?.role || 'admin',
          }),
        });

        const regData = await regRes.json();
        if (!regRes.ok) {
          throw new Error(regData.error || 'فشل تسجيل المستعير الجديد');
        }

        const createdUser: UserType = regData.user;
        setInternalPatrons((prev) => [createdUser, ...prev.filter((p) => p.id !== createdUser.id)]);
        if (onRefreshPatrons) onRefreshPatrons();

        patronKey = createdUser.username || createdUser.student_id || createdUser.full_name;
        finalPhone = newPhone.trim() || undefined;

        // 2. Perform borrow with explicit user ID to ensure perfect match
        const res = await onBorrow(bookKey, patronKey, finalDays, finalPhone, loanType, createdUser.id);
        if (res.success) {
          setActionMessage({
            type: 'success',
            text: hasCustomCredentials
              ? `تم إنشاء حساب جديد للمستعير "${cleanFull}" وإتمام إعارة كتاب "${foundBook?.title || bookBarcode}" بنجاح!`
              : `تم إنشاء حساب للمستعير "${cleanFull}" وإتمام الإعارة بنجاح! (تسجيل الدخول معطّل حتى يتم تعيين بيانات الدخول من تنظيم حسابات الطلبة).`,
          });
          setBookBarcode('');
          setSelectedBookObj(null);
          setPatronIdentifier('');
          setSelectedPatronObj(null);
          setPatronPhone('');
          setNewFullName('');
          setNewCivilId('');
          setNewUsername('');
          setNewPassword('');
          if (onClearPreselectedBook) onClearPreselectedBook();
        } else {
          setActionMessage({ type: 'error', text: res.message });
        }
      } else {
        // Registered Patron mode
        if (!patronIdentifier || !patronIdentifier.trim()) {
          setActionMessage({ type: 'error', text: 'يرجى اختيار المستعير أو كتابة اسمه/رقمه' });
          setIsProcessing(false);
          return;
        }

        const targetPatron = selectedPatronObj || foundPatron;
        if (targetPatron && (targetPatron.is_search_only || targetPatron.role === 'search_only')) {
          setActionMessage({
            type: 'error',
            text: 'تنبيه: هذا الحساب محدد كـ "حساب بحث فقط" في النظام ولا يمكن تسجيل إعارات عليه.'
          });
          setIsProcessing(false);
          return;
        }

        patronKey = selectedPatronObj ? (selectedPatronObj.username || selectedPatronObj.student_id || selectedPatronObj.full_name) : patronIdentifier.trim();
        finalPhone = patronPhone.trim() || (/^05\d{8}$/.test(patronIdentifier.trim()) ? patronIdentifier.trim() : (selectedPatronObj?.phone || undefined));

        const res = await onBorrow(bookKey, patronKey, finalDays, finalPhone, loanType, selectedPatronObj?.id);
        if (res.success) {
          setActionMessage({ type: 'success', text: res.message });
          setBookBarcode('');
          setSelectedBookObj(null);
          setPatronIdentifier('');
          setSelectedPatronObj(null);
          setPatronPhone('');
          if (onClearPreselectedBook) onClearPreselectedBook();
        } else {
          setActionMessage({ type: 'error', text: res.message });
        }
      }
    } catch (err: any) {
      const isNetworkError = !navigator.onLine || err.message?.includes('fetch') || err.message?.includes('Network') || err.message?.includes('network');
      if (isNetworkError) {
        const bookKey = foundBook ? foundBook.barcode : bookBarcode.trim();
        const targetPatron = selectedPatronObj || foundPatron;
        const patronKey = targetPatron ? (targetPatron.username || targetPatron.student_id || targetPatron.full_name) : (patronIdentifier.trim() || 'مستعير');
        queueOfflineLoan(bookKey, patronKey, currentEffectiveDays, patronPhone || undefined, loanType, targetPatron?.id, foundBook?.title);
      } else {
        setActionMessage({ type: 'error', text: err.message || 'حدث خطأ غير متوقع أثناء الإعارة' });
      }
    } finally {
      setIsProcessing(false);
    }
  };

  const handleReturnBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!returnBarcode) return;

    setIsProcessing(true);
    setActionMessage(null);
    try {
      const res = await onReturn(returnBarcode.trim());
      if (res.success) {
        setActionMessage({ type: 'success', text: res.message });
        setReturnBarcode('');
      } else {
        setActionMessage({ type: 'error', text: res.message });
      }
    } catch (err: any) {
      setActionMessage({ type: 'error', text: err.message });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleQuickRenew = async (recordId: number) => {
    setIsProcessing(true);
    try {
      const res = await onRenew(recordId, 7);
      setActionMessage({
        type: res.success ? 'success' : 'error',
        text: res.message,
      });
    } catch (err: any) {
      setActionMessage({ type: 'error', text: err.message });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleQuickReturnFromTable = async (recordId: number) => {
    setIsProcessing(true);
    try {
      const res = await onReturn(recordId);
      setActionMessage({
        type: res.success ? 'success' : 'error',
        text: res.message,
      });
    } catch (err: any) {
      setActionMessage({ type: 'error', text: err.message });
    } finally {
      setIsProcessing(false);
    }
  };

  // Filter active loans
  const todayStr = new Date().toISOString().split('T')[0];
  const filteredLoans = activeLoans.filter((loan) => {
    if (loanTypeFilter !== 'all' && (loan.loan_type || 'external') !== loanTypeFilter) {
      return false;
    }
    const isOverdue = loan.due_date < todayStr || loan.status === 'overdue';
    if (statusFilter === 'overdue' && !isOverdue) return false;
    if (statusFilter === 'active' && isOverdue) return false;

    if (!loanSearch.trim()) return true;
    const q = loanSearch.trim().toLowerCase();
    const cleanQ = q.replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d).toString()).replace(/[\s\-_]/g, '');

    const matchesText =
      matchesArabic(loan.book_title, q) ||
      loan.book_barcode.toLowerCase().includes(q) ||
      matchesArabic(loan.user_name, q) ||
      (loan.user_student_id && loan.user_student_id.toLowerCase().includes(q)) ||
      (loan.notes && matchesArabic(loan.notes, q));

    if (matchesText) return true;

    if (cleanQ.length > 0) {
      const normalizeNum = (val?: string) =>
        val ? val.replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d).toString()).replace(/[\s\-_]/g, '') : '';

      if (loan.user_student_id && normalizeNum(loan.user_student_id).includes(cleanQ)) return true;
      if (loan.book_barcode && normalizeNum(loan.book_barcode).includes(cleanQ)) return true;
      if (String(loan.id) === cleanQ) return true;
    }

    return false;
  });

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-6 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-blue-600 dark:text-blue-400 mb-1">
            <ArrowLeftRight className="w-5 h-5" />
            <span className="text-xs font-bold uppercase tracking-wider">مكتبة ثانوية الفيصل - التداول والإعارة المباشرة</span>
          </div>
          <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100">مكتب إعارة واسترجاع كتب المدرسة</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            تنفيذ عمليات الإعارة المباشرة للطلاب، إرجاع الكتب المستلمة، وتمديد فترات الاستعارة.
          </p>
        </div>

        {/* Sub-tabs switch + Sync Loans button */}
        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
          <div className="flex items-center p-1 bg-slate-100 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold overflow-x-auto scrollbar-none touch-pan-x flex-1 lg:flex-initial">
            <button
              id="subtab-checkout"
              onClick={() => setActiveSubTab('checkout')}
              className={`min-h-[40px] sm:min-h-0 flex items-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-lg transition whitespace-nowrap shrink-0 cursor-pointer ${
                activeSubTab === 'checkout'
                  ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 shadow-sm font-bold'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <BookCheck className="w-4 h-4" />
              <span>إعارة جديدة (Check-out)</span>
            </button>
            <button
              id="subtab-checkin"
              onClick={() => setActiveSubTab('checkin')}
              className={`min-h-[40px] sm:min-h-0 flex items-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-lg transition whitespace-nowrap shrink-0 cursor-pointer ${
                activeSubTab === 'checkin'
                  ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 shadow-sm font-bold'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <ArrowLeftRight className="w-4 h-4" />
              <span>إرجاع سريع (Check-in)</span>
            </button>
            <button
              id="subtab-active"
              onClick={() => setActiveSubTab('active_list')}
              className={`min-h-[40px] sm:min-h-0 flex items-center gap-1.5 px-3.5 sm:px-4 py-2 rounded-lg transition whitespace-nowrap shrink-0 cursor-pointer ${
                activeSubTab === 'active_list'
                  ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 shadow-sm font-bold'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Clock className="w-4 h-4" />
              <span>الكتب المعارة حالياً ({activeLoans.length})</span>
            </button>
          </div>

          <button
            id="btn-sync-circulation"
            type="button"
            onClick={handleManualSyncLoans}
            disabled={isSyncingLoans || isProcessing}
            className="w-full sm:w-auto min-h-[42px] sm:min-h-0 flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white text-xs font-bold shadow-xs transition cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60"
            title="مزامنة الإعارات النشطة والمتأخرة وأرصدة النسخ مع الخادم"
          >
            <RefreshCw className={`w-4 h-4 ${isSyncingLoans ? 'animate-spin' : ''}`} />
            <span>
              {isSyncingLoans
                ? 'جاري المزامنة...'
                : offlineQueue.length > 0
                ? `مزامنة الإعارات (${offlineQueue.length})`
                : 'مزامنة الإعارات'}
            </span>
          </button>
        </div>
      </div>

      {/* Offline Emergency Mode & Pending Queue Banner */}
      {(!isOnline || offlineQueue.length > 0) && (
        <div
          id="banner-circ-offline"
          className={`p-4 rounded-2xl border flex flex-col md:flex-row items-start md:items-center justify-between gap-4 transition-all shadow-xs ${
            !isOnline
              ? 'bg-rose-50/90 dark:bg-rose-950/50 border-rose-300 dark:border-rose-800 text-rose-950 dark:text-rose-200'
              : 'bg-amber-50/90 dark:bg-amber-950/50 border-amber-300 dark:border-amber-800 text-amber-950 dark:text-amber-200'
          }`}
        >
          <div className="flex items-start gap-3">
            <div
              className={`p-2.5 rounded-xl shrink-0 ${
                !isOnline ? 'bg-rose-100 dark:bg-rose-900/60 text-rose-600 dark:text-rose-300' : 'bg-amber-100 dark:bg-amber-900/60 text-amber-700 dark:text-amber-300'
              }`}
            >
              <WifiOff className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-bold text-sm">
                  {!isOnline
                    ? 'مكتب الإعارة يعمل بنمط الطوارئ المحلي (بدون اتصال بالإنترنت)'
                    : 'تنبيه: يوجد إعارات معلقة محلياً بانتظار المزامنة'}
                </span>
                <span
                  className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                    !isOnline ? 'bg-rose-200 dark:bg-rose-900 text-rose-900 dark:text-rose-200' : 'bg-amber-200 dark:bg-amber-900 text-amber-900 dark:text-amber-200'
                  }`}
                >
                  {offlineQueue.length} إعارات مؤجلة
                </span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                {!isOnline
                  ? 'لا تتوقف عن خدمة الطلاب! الإعارات الجديدة تُحفظ بأمان في ذاكرة الجهاز المشفرة محلياً، وسترتفع تلقائياً إلى الخادم فور استعادة الاتصال.'
                  : `تم تسجيل ${offlineQueue.length} عملية إعارة محلياً أثناء انقطاع سابق للشبكة. يمكنك الضغط على زر المزامنة الآن لترحيلها لقاعدة البيانات.`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 self-end md:self-auto shrink-0">
            {isOnline && offlineQueue.length > 0 && (
              <button
                type="button"
                id="btn-sync-offline-queue"
                onClick={syncOfflineQueue}
                disabled={isProcessing}
                className="px-4 py-2 bg-amber-600 hover:bg-amber-700 active:scale-95 text-white font-bold rounded-xl text-xs flex items-center gap-2 shadow-xs transition cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isProcessing ? 'animate-spin' : ''}`} />
                <span>مزامنة الإعارات الآن ({offlineQueue.length})</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Notifications / Flash Message */}
      {actionMessage && (
        <div
          className={`p-4 rounded-xl flex items-center justify-between border text-sm animate-in fade-in duration-200 ${
            actionMessage.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-200 border-emerald-200 dark:border-emerald-800'
              : 'bg-rose-50 dark:bg-rose-950/50 text-rose-900 dark:text-rose-200 border-rose-200 dark:border-rose-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {actionMessage.type === 'success' ? (
              <CheckCircle className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0" />
            )}
            <span>{actionMessage.text}</span>
          </div>
          <button
            onClick={() => setActionMessage(null)}
            className="text-xs font-semibold hover:opacity-75 px-2 cursor-pointer"
          >
            إغلاق
          </button>
        </div>
      )}

      {/* 1. CHECKOUT TAB */}
      {activeSubTab === 'checkout' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6">
          <div className="lg:col-span-2 bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-6 border border-slate-200 dark:border-slate-800 shadow-sm space-y-5 sm:space-y-6">
            <h3 className="text-base font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
              <BookCheck className="w-5 h-5 text-blue-600 dark:text-blue-400" />
              <span>تسجيل إعارة كتاب لطالب أو معلم</span>
            </h3>

            <form onSubmit={handleIssueBook} className="space-y-5">
              {/* Book Selection / Title or Number */}
              <div ref={bookContainerRef} className="relative">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5 flex items-center justify-between">
                  <span>اسم الكتاب أو رقمه أو الرقم المعياري (ISBN) *</span>
                  {isBookDropdownOpen && matchingBooks.length > 0 && (
                    <span className="text-[11px] text-blue-600 dark:text-blue-400 font-medium">
                      {matchingBooks.length} كتاب مطابق
                    </span>
                  )}
                </label>
                <div className="relative">
                  <input
                    id="input-circ-book-barcode"
                    type="text"
                    value={bookBarcode}
                    onFocus={() => setIsBookDropdownOpen(true)}
                    onChange={(e) => {
                      setBookBarcode(e.target.value);
                      setSelectedBookObj(null);
                      setIsBookDropdownOpen(true);
                      setHighlightedIndex(-1);
                    }}
                    onKeyDown={handleBookKeyDown}
                    placeholder="اكتب اسم الكتاب أو رقمه لتظهر لك الخيارات المنسدلة..."
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-4 py-2.5 pe-20 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:bg-white dark:focus:bg-slate-800 focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition"
                    required
                    autoComplete="off"
                  />
                  <div className="absolute left-2 top-1/2 -translate-y-1/2 flex items-center gap-0.5">
                    {bookBarcode && (
                      <button
                        type="button"
                        onClick={() => {
                          setBookBarcode('');
                          setSelectedBookObj(null);
                          setIsBookDropdownOpen(true);
                          setHighlightedIndex(-1);
                        }}
                        className="w-9 h-9 sm:w-7 sm:h-7 flex items-center justify-center hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition cursor-pointer"
                        title="مسح الحقل"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setIsBookDropdownOpen((prev) => !prev)}
                      className="w-9 h-9 sm:w-7 sm:h-7 flex items-center justify-center hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition cursor-pointer"
                      title="عرض قائمة الكتب المنسدلة"
                    >
                      <ChevronDown className={`w-4 h-4 transition-transform duration-200 ${isBookDropdownOpen ? 'rotate-180 text-blue-600 dark:text-blue-400' : ''}`} />
                    </button>
                  </div>
                </div>

                {/* Dropdown Options List */}
                {isBookDropdownOpen && (
                  <div
                    id="dropdown-circ-books"
                    className="absolute z-30 left-0 right-0 top-full mt-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800"
                  >
                    {matchingBooks.length > 0 ? (
                      matchingBooks.map((b, index) => {
                        const isSelected = foundBook?.id === b.id || bookBarcode.trim().toLowerCase() === b.title.toLowerCase();
                        const isHighlighted = highlightedIndex === index;
                        const isAvailable = b.available_copies > 0;

                        return (
                          <button
                            key={b.id}
                            type="button"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              handleSelectBook(b);
                            }}
                            onMouseEnter={() => setHighlightedIndex(index)}
                            className={`w-full text-right px-4 py-3 transition flex items-center justify-between gap-3 text-xs cursor-pointer ${
                              isHighlighted || isSelected
                                ? 'bg-blue-50/90 dark:bg-blue-950/60 text-blue-950 dark:text-blue-100'
                                : 'hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200'
                            }`}
                          >
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-slate-900 dark:text-slate-100 truncate text-sm sm:text-xs">
                                  {b.title}
                                </span>
                                {b.call_number && (
                                  <span className="text-[10px] font-mono bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700 shrink-0">
                                    {b.call_number}
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-3 mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                                {b.author && <span>المؤلف: {b.author}</span>}
                                {b.category_name && <span className="text-slate-400 dark:text-slate-500">• {b.category_name}</span>}
                                {b.barcode && <span className="font-mono text-[10px] text-slate-400 dark:text-slate-500">• باركود: {b.barcode}</span>}
                              </div>
                            </div>

                            <div className="shrink-0 flex items-center gap-2">
                              <span
                                className={`text-[10px] font-medium px-2 py-0.5 rounded-full ${
                                  isAvailable
                                    ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                                    : 'bg-red-50 dark:bg-rose-950/60 text-red-600 dark:text-rose-300 border border-red-200 dark:border-rose-800'
                                }`}
                              >
                                {isAvailable ? `متاح (${b.available_copies})` : 'مستعار بالكامل'}
                              </span>
                              {isSelected && <Check className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />}
                            </div>
                          </button>
                        );
                      })
                    ) : (
                      <div className="p-4 text-center text-xs text-slate-500 dark:text-slate-400">
                        لا توجد كتب مطابقة لبحثك «{bookBarcode}»
                      </div>
                    )}
                  </div>
                )}

                {/* Quick select buttons from available books if dropdown is closed */}
                {!isBookDropdownOpen && books.length > 0 && (
                  <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="text-slate-400 dark:text-slate-500">كتب مقترحة:</span>
                    {books.slice(0, 4).map((b) => (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => handleSelectBook(b)}
                        className="bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 transition cursor-pointer"
                      >
                        {b.title.slice(0, 20)} {b.title.length > 20 ? '...' : ''}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Patron Selection Mode: Clear Choice between Registered Account vs New Account */}
              <div className="bg-slate-50/80 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-2xl p-4 sm:p-5 space-y-4 shadow-2xs">
                {/* Header with Title and Mode Indicator */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200/80 dark:border-slate-700 pb-3">
                  <div>
                    <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                      <Users className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                      <span>بيانات المستعير (طالب / معلم)</span>
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      حدد إذا كان المستعير يمتلك حساباً مسجلاً في النظام، أو قم بإنشاء حساب جديد له فوراً
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 self-start sm:self-auto">
                    <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-blue-100/80 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                      {patronMode === 'registered' ? 'الخيار الحالي: حساب مسجل' : 'الخيار الحالي: حساب جديد فوراً'}
                    </span>
                  </div>
                </div>

                {/* Two Large Choice Selector Cards */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
                    اختر حالة حساب المستعير:
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {/* OPTION 1: REGISTERED PATRON CARD */}
                    <button
                      type="button"
                      onClick={() => setPatronMode('registered')}
                      className={`relative p-3.5 sm:p-4 rounded-2xl border-2 text-right transition-all cursor-pointer flex items-start gap-3.5 ${
                        patronMode === 'registered'
                          ? 'bg-white dark:bg-slate-900 border-blue-600 dark:border-blue-500 shadow-sm ring-4 ring-blue-500/10'
                          : 'bg-white/70 dark:bg-slate-900/50 border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 hover:bg-white dark:hover:bg-slate-900 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                          patronMode === 'registered'
                            ? 'bg-blue-600 text-white shadow-xs'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        <UserCheck className="w-5 h-5" />
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-1">
                          <strong className={`text-sm font-bold block ${patronMode === 'registered' ? 'text-blue-950 dark:text-blue-200' : 'text-slate-800 dark:text-slate-200'}`}>
                            حساب مسجل مسبقاً
                          </strong>
                          <span
                            className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition ${
                              patronMode === 'registered'
                                ? 'border-blue-600 bg-blue-600 text-white'
                                : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800'
                            }`}
                          >
                            {patronMode === 'registered' && <Check className="w-3 h-3 stroke-[3]" />}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed mt-1">
                          البحث في بيانات الطلاب والمعلمين المسجلين (بالاسم، السجل المدني، أو المعرف).
                        </p>
                        {selectedPatronObj && patronMode === 'registered' && (
                          <div className="mt-2 inline-flex items-center gap-1.5 text-[11px] text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded-md font-medium border border-emerald-200 dark:border-emerald-800">
                            <CheckCircle className="w-3 h-3" />
                            <span>محدد: {selectedPatronObj.full_name || selectedPatronObj.username}</span>
                          </div>
                        )}
                      </div>
                    </button>

                    {/* OPTION 2: NEW PATRON CARD */}
                    <button
                      type="button"
                      onClick={() => setPatronMode('new')}
                      className={`relative p-3.5 sm:p-4 rounded-2xl border-2 text-right transition-all cursor-pointer flex items-start gap-3.5 ${
                        patronMode === 'new'
                          ? 'bg-white dark:bg-slate-900 border-blue-600 dark:border-blue-500 shadow-sm ring-4 ring-blue-500/10'
                          : 'bg-white/70 dark:bg-slate-900/50 border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600 hover:bg-white dark:hover:bg-slate-900 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                          patronMode === 'new'
                            ? 'bg-blue-600 text-white shadow-xs'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        <UserPlus className="w-5 h-5" />
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <strong className={`text-sm font-bold block ${patronMode === 'new' ? 'text-blue-950 dark:text-blue-200' : 'text-slate-800 dark:text-slate-200'}`}>
                              تسجيل حساب جديد فوراً
                            </strong>
                            <span className="text-[10px] font-bold bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 px-1.5 py-0.5 rounded">
                              تسجيل فوري
                            </span>
                          </div>
                          <span
                            className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 transition ${
                              patronMode === 'new'
                                ? 'border-blue-600 bg-blue-600 text-white'
                                : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800'
                            }`}
                          >
                            {patronMode === 'new' && <Check className="w-3 h-3 stroke-[3]" />}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed mt-1">
                          إنشاء حساب جديد للمستعير مباشرة وإتمام الإعارة له في نفس الخطوة دون مغادرة المكتب.
                        </p>
                      </div>
                    </button>
                  </div>
                </div>

                {/* MODE 1 FORM: REGISTERED PATRON SEARCH & SELECT */}
                {patronMode === 'registered' && (
                  <div className="space-y-3 pt-1 animate-in fade-in duration-150">
                    {/* If a patron is currently selected, show their full info card */}
                    {selectedPatronObj ? (
                      <div className="bg-white dark:bg-slate-900 border-2 border-blue-400/80 dark:border-blue-600 rounded-2xl p-4 shadow-2xs flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <UserAvatar
                            user={selectedPatronObj}
                            sizeClass="w-12 h-12"
                            roundedClass="rounded-2xl"
                            textClass="font-bold text-base"
                            className="shadow-xs"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <h5 className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                                {selectedPatronObj.full_name || selectedPatronObj.username}
                              </h5>
                              {selectedPatronObj.is_search_only || selectedPatronObj.role === 'search_only' ? (
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-100 dark:bg-purple-950/60 text-purple-800 dark:text-purple-300 border border-purple-300 dark:border-purple-800">
                                  🔍 حساب بحث فقط (معطّل للإعارة)
                                </span>
                              ) : (
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                                  {getUserRoleLabel(selectedPatronObj)}
                                </span>
                              )}
                            </div>
                            {(selectedPatronObj.is_search_only || selectedPatronObj.role === 'search_only') && (
                              <p className="text-[11px] text-purple-700 dark:text-purple-300 font-semibold bg-purple-50 dark:bg-purple-950/50 px-2 py-1 rounded-lg border border-purple-200 dark:border-purple-800 mt-1">
                                ⚠️ تنبيه: تم تحديد هذا الحساب كـ (حساب بحث فقط) في النظام، ولا يمكن استخدامه لتسجيل إعارات.
                              </p>
                            )}
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-3 flex-wrap mt-0.5">
                              {isStudentAccount(selectedPatronObj) && selectedPatronObj.grade_section && (
                                <span className="font-medium text-slate-700 dark:text-slate-300">الصف: {selectedPatronObj.grade_section}</span>
                              )}
                              {selectedPatronObj.student_id && (
                                <span className="font-mono text-slate-600 dark:text-slate-400">السجل المدني: {selectedPatronObj.student_id}</span>
                              )}
                              {selectedPatronObj.phone && (
                                <span className="font-mono text-slate-600 dark:text-slate-400">رقم الجوال: {selectedPatronObj.phone}</span>
                              )}
                            </div>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            setSelectedPatronObj(null);
                            setPatronIdentifier('');
                            setPatronPhone('');
                            setIsPatronDropdownOpen(true);
                          }}
                          className="text-xs text-rose-600 dark:text-rose-400 hover:text-rose-700 dark:hover:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/50 px-3 py-1.5 rounded-xl border border-rose-200 dark:border-rose-800 transition cursor-pointer shrink-0 font-medium"
                        >
                          تغيير المستعير
                        </button>
                      </div>
                    ) : (
                      <div>
                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5 flex items-center justify-between">
                          <span>ابحث بالاسم أو السجل المدني أو اسم المستخدم *</span>
                          <span className="text-[10px] text-blue-600 dark:text-blue-400 font-normal">اختر من القائمة المنسدلة</span>
                        </label>
                        <div className="relative" ref={patronContainerRef}>
                          <input
                            id="input-circ-patron-id"
                            type="text"
                            value={patronIdentifier}
                            onFocus={() => setIsPatronDropdownOpen(true)}
                            onChange={(e) => {
                              const val = e.target.value;
                              setPatronIdentifier(val);
                              setSelectedPatronObj(null);
                              setIsPatronDropdownOpen(true);
                              setPatronHighlightedIndex(-1);
                              if (/^\d{6,10}$/.test(val.trim())) {
                                setPatronPhone(val.trim());
                              }
                            }}
                            onKeyDown={handlePatronKeyDown}
                            placeholder="اكتب اسم الطالب، السجل المدني، أو رقم الهوية..."
                            className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-4 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none pl-20 shadow-2xs"
                            autoComplete="off"
                          />
                          <div className="absolute left-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
                            {patronIdentifier && (
                              <button
                                type="button"
                                onClick={() => {
                                  setPatronIdentifier('');
                                  setSelectedPatronObj(null);
                                  setIsPatronDropdownOpen(true);
                                  setPatronHighlightedIndex(-1);
                                }}
                                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 rounded-md cursor-pointer"
                                title="إفراغ الحقل"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setIsPatronDropdownOpen((prev) => !prev)}
                              className="text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 p-1 rounded-md transition cursor-pointer"
                              title="فتح القائمة"
                            >
                              <ChevronDown
                                className={`w-4 h-4 transition-transform duration-200 ${
                                  isPatronDropdownOpen ? 'rotate-180 text-blue-600 dark:text-blue-400' : ''
                                }`}
                              />
                            </button>
                          </div>

                          {/* Dropdown Menu for Patrons */}
                          {isPatronDropdownOpen && (
                            <div className="absolute z-40 left-0 right-0 mt-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl shadow-xl max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                              <div className="p-2.5 bg-slate-50 dark:bg-slate-800 text-[11px] text-slate-600 dark:text-slate-300 font-medium flex items-center justify-between sticky top-0 border-b border-slate-200 dark:border-slate-700 z-10">
                                <span className="flex items-center gap-1 font-bold text-slate-800 dark:text-slate-100">
                                  <Users className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                                  اختر المستعير من القائمة ({matchingPatrons.length} مطابق)
                                </span>
                                <span className="text-[10px] text-slate-400 dark:text-slate-500">Enter للاختيار</span>
                              </div>

                              {matchingPatrons.length === 0 ? (
                                <div className="p-4 text-center text-xs text-slate-600 dark:text-slate-400 space-y-2.5">
                                  <p>لم يتم العثور على مستعير مسجل مسبقاً مطابق لـ «{patronIdentifier}».</p>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setIsPatronDropdownOpen(false);
                                      setPatronMode('new');
                                      setNewFullName(patronIdentifier);
                                    }}
                                    className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-700 dark:text-blue-300 hover:text-blue-800 dark:hover:text-blue-200 bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-950 px-3.5 py-2 rounded-xl border border-blue-200 dark:border-blue-800 cursor-pointer shadow-2xs transition"
                                  >
                                    <UserPlus className="w-4 h-4" />
                                    <span>إنشاء حساب جديد باسم «{patronIdentifier}» فوراً</span>
                                  </button>
                                </div>
                              ) : (
                                matchingPatrons.map((p, idx) => {
                                  const isSelected = selectedPatronObj?.id === p.id;
                                  const isHighlighted = idx === patronHighlightedIndex;
                                  const roleLabel = getUserRoleLabel(p);

                                  return (
                                    <div
                                      key={p.id}
                                      onClick={() => handleSelectPatron(p)}
                                      onMouseEnter={() => setPatronHighlightedIndex(idx)}
                                      className={`p-3 cursor-pointer transition flex items-center justify-between gap-3 text-right ${
                                        isSelected
                                          ? 'bg-blue-50/90 dark:bg-blue-950/60 border-r-4 border-blue-600'
                                          : isHighlighted
                                          ? 'bg-slate-50 dark:bg-slate-800'
                                          : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/70'
                                      }`}
                                    >
                                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                        <UserAvatar
                                          user={p}
                                          sizeClass="w-8 h-8"
                                          bgClass="bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300"
                                        />
                                        <div className="min-w-0">
                                          <div className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                                            {p.full_name || p.username}
                                          </div>
                                          <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-2 flex-wrap mt-0.5">
                                            {p.username && <span className="font-mono">@{p.username}</span>}
                                            {p.student_id && <span>السجل المدني: {p.student_id}</span>}
                                            {isStudentAccount(p) && p.grade_section && <span>الصف: {p.grade_section}</span>}
                                            {p.phone && <span className="font-mono text-slate-600 dark:text-slate-300">📞 {p.phone}</span>}
                                          </div>
                                        </div>
                                      </div>

                                      <div className="text-left shrink-0">
                                        <span
                                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                            isStudentAccount(p)
                                              ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                                              : isTeacherAccount(p)
                                              ? 'bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800'
                                              : 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800'
                                          }`}
                                        >
                                          {roleLabel}
                                        </span>
                                      </div>
                                    </div>
                                  );
                                })
                              )}
                            </div>
                          )}
                        </div>

                        {/* Quick suggestions if empty and closed */}
                        {!isPatronDropdownOpen && internalPatrons.length > 0 && !patronIdentifier && (
                          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
                            <span className="text-slate-400 dark:text-slate-500">مستعيرون مقترحون:</span>
                            {internalPatrons.slice(0, 4).map((p) => (
                              <button
                                key={p.id}
                                type="button"
                                onClick={() => handleSelectPatron(p)}
                                className="bg-white dark:bg-slate-900 hover:bg-blue-50 dark:hover:bg-blue-950/50 text-slate-700 dark:text-slate-300 hover:text-blue-700 dark:hover:text-blue-300 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-blue-300 dark:hover:border-blue-700 transition cursor-pointer"
                              >
                                {p.full_name || p.username}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Optional Phone input for supervisor */}
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1 flex items-center justify-between">
                        <span>رقم الجوال للتواصل</span>
                        <span className="text-[10px] text-slate-500 dark:text-slate-400 font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-2 py-0.5 rounded-full">اختياري للتواصل</span>
                      </label>
                      <input
                        id="input-circ-patron-phone"
                        type="text"
                        value={patronPhone}
                        onChange={(e) => setPatronPhone(e.target.value)}
                        placeholder="05xxxxxxxx (يُملأ تلقائياً في حال وجوده في الحساب)"
                        className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-4 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none font-mono shadow-2xs"
                      />
                    </div>
                  </div>
                )}

                {/* MODE 2 FORM: NEW PATRON REGISTRATION */}
                {patronMode === 'new' && (
                  <div className="bg-white dark:bg-slate-900 border-2 border-blue-200 dark:border-blue-800 rounded-2xl p-4 sm:p-5 space-y-4 animate-in fade-in duration-150 shadow-2xs">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
                      <div className="flex items-center gap-2.5">
                        <span className="w-8 h-8 rounded-xl bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-400 flex items-center justify-center font-bold">
                          <UserPlus className="w-4 h-4" />
                        </span>
                        <div>
                          <strong className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 block">
                            تسجيل مستعير جديد مباشرة في النظام
                          </strong>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">
                            سيتم إنشاء الحساب تلقائياً في قاعدة البيانات وتخصيص الإعارة له فورياً
                          </span>
                        </div>
                      </div>

                      {/* Role Selector: Student vs Teacher */}
                      <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl text-xs self-start sm:self-auto">
                        <button
                          type="button"
                          onClick={() => setNewRole('student')}
                          className={`px-3 py-1 rounded-lg cursor-pointer font-bold transition ${
                            newRole === 'student' ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 shadow-2xs' : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          طالب مدرسي
                        </button>
                        <button
                          type="button"
                          onClick={() => setNewRole('teacher')}
                          className={`px-3 py-1 rounded-lg cursor-pointer font-bold transition ${
                            newRole === 'teacher' ? 'bg-white dark:bg-slate-900 text-purple-700 dark:text-purple-400 shadow-2xs' : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          معلم / موظف
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      {/* Full Name */}
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1 flex items-center justify-between">
                          <span>اسم المستعير الكامل (ثلاثي أو رباعي) *</span>
                          <span className="text-[10px] text-rose-500 dark:text-rose-400 font-normal">مطلوب</span>
                        </label>
                        <input
                          type="text"
                          value={newFullName}
                          onChange={(e) => setNewFullName(e.target.value)}
                          placeholder="الاسم الكامل"
                          className="w-full bg-slate-50 dark:bg-slate-800 focus:bg-white dark:focus:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-4 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:ring-2 focus:ring-blue-500 outline-none transition"
                          required
                        />
                      </div>

                      {/* Grade and Section Selector */}
                      {newRole === 'student' ? (
                        <div className="grid grid-cols-2 gap-2.5">
                          {/* Grade 1 to 3 */}
                          <div>
                            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                              الصف (1 إلى 3) *
                            </label>
                            <select
                              value={newGrade}
                              onChange={(e) => setNewGrade(e.target.value as '1' | '2' | '3')}
                              className="w-full bg-slate-50 dark:bg-slate-800 focus:bg-white dark:focus:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-slate-100 font-bold focus:ring-2 focus:ring-blue-500 outline-none cursor-pointer"
                            >
                              <option value="1">الصف 1 (الأول الثانوي)</option>
                              <option value="2">الصف 2 (الثاني الثانوي)</option>
                              <option value="3">الصف 3 (الثالث الثانوي)</option>
                            </select>
                          </div>

                          {/* Section 1 to 6 */}
                          <div>
                            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                              الشعبة (1 إلى 6) *
                            </label>
                            <select
                              value={newSection}
                              onChange={(e) => setNewSection(e.target.value as any)}
                              className="w-full bg-slate-50 dark:bg-slate-800 focus:bg-white dark:focus:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-sm text-slate-900 dark:text-slate-100 font-bold focus:ring-2 focus:ring-blue-500 outline-none cursor-pointer"
                            >
                              <option value="1">شعبة 1</option>
                              <option value="2">شعبة 2</option>
                              <option value="3">شعبة 3</option>
                              <option value="4">شعبة 4</option>
                              <option value="5">شعبة 5</option>
                              <option value="6">شعبة 6</option>
                            </select>
                          </div>
                        </div>
                      ) : (
                        <div className="sm:col-span-2 bg-purple-50/70 dark:bg-purple-950/30 border border-purple-200 dark:border-purple-800/60 rounded-xl px-3.5 py-2.5 text-xs font-bold text-purple-800 dark:text-purple-200">
                          حساب المعلم لا يرتبط بفصل أو شعبة دراسية.
                        </div>
                      )}

                      {/* Civil ID & Phone */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1 flex items-center justify-between">
                            <span>رقم السجل المدني (10 أرقام)</span>
                            <span className="text-[10px] text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 px-1.5 py-0.5 rounded font-bold">موصى به</span>
                          </label>
                          <input
                            type="text"
                            value={newCivilId}
                            onChange={(e) => setNewCivilId(e.target.value)}
                            placeholder="مثال: 10xxxxxxxx"
                            className="w-full bg-slate-50 dark:bg-slate-800 focus:bg-white dark:focus:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:ring-2 focus:ring-blue-500 outline-none font-mono"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1 flex items-center justify-between">
                            <span>رقم الجوال</span>
                            <span className="text-[10px] text-slate-400 dark:text-slate-500 font-medium">اختياري للتواصل</span>
                          </label>
                          <input
                            type="text"
                            value={newPhone}
                            onChange={(e) => setNewPhone(e.target.value)}
                            placeholder="05xxxxxxxx"
                            className="w-full bg-slate-50 dark:bg-slate-800 focus:bg-white dark:focus:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:ring-2 focus:ring-blue-500 outline-none font-mono"
                          />
                        </div>
                      </div>

                      {/* Credentials Section with Explanation */}
                      <div className="sm:col-span-2 bg-slate-50/70 dark:bg-slate-800/70 p-3 rounded-xl border border-slate-200/80 dark:border-slate-700 space-y-2.5">
                        <div className="flex items-center justify-between">
                          <label className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                            <span>بيانات الدخول للنظام (اسم المستخدم وكلمة المرور)</span>
                          </label>
                          {newUsername.trim() && newPassword.trim() ? (
                            <span className="text-[10px] font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-100/70 dark:bg-emerald-950/60 px-2 py-0.5 rounded-full border border-emerald-300 dark:border-emerald-800">
                              ✓ تسجيل الدخول مفعّل فوراً
                            </span>
                          ) : (
                            <span className="text-[10px] font-bold text-amber-800 dark:text-amber-300 bg-amber-100/70 dark:bg-amber-950/60 px-2 py-0.5 rounded-full border border-amber-300 dark:border-amber-800">
                              🔒 تسجيل الدخول معطّل حتى التعيين
                            </span>
                          )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div>
                            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                              اسم المستخدم (اختياري)
                            </label>
                            <input
                              type="text"
                              value={newUsername}
                              onChange={(e) => setNewUsername(e.target.value)}
                              placeholder="اتركه فارغاً لتعطيل الدخول لحين التعيين"
                              className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500 focus:ring-2 focus:ring-blue-500 outline-none font-mono"
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                              كلمة المرور (اختياري)
                            </label>
                            <input
                              type="password"
                              value={newPassword}
                              onChange={(e) => setNewPassword(e.target.value)}
                              placeholder="اتركه فارغاً لتعطيل الدخول لحين التعيين"
                              className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500 focus:ring-2 focus:ring-blue-500 outline-none font-mono"
                            />
                          </div>
                        </div>

                        {/* Informative Guidance */}
                        {!(newUsername.trim() && newPassword.trim()) ? (
                          <p className="text-[11px] text-amber-800 dark:text-amber-300 bg-amber-50/90 dark:bg-amber-950/40 p-2 rounded-lg border border-amber-200/80 dark:border-amber-800/70 leading-relaxed">
                            💡 <strong>ملاحظة هامة:</strong> إذا لم تقم بتحديد اسم مستخدم وكلمة مرور الآن، سيُنشأ الحساب للإعارة الفورية فقط، ولن يتمكن الطالب من تسجيل الدخول حتى تقوم بتحديد بيانات الدخول وتفعيلها لاحقاً من <strong>قائمة تنظيم حسابات الطلبة</strong>.
                          </p>
                        ) : (
                          <p className="text-[11px] text-emerald-800 dark:text-emerald-300 bg-emerald-50/90 dark:bg-emerald-950/40 p-2 rounded-lg border border-emerald-200/80 dark:border-emerald-800/70 leading-relaxed">
                            ✓ سيتمكن الطالب من تسجيل الدخول فوراً باستخدام البيانات المحددة أعلاه.
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2.5 border-t border-slate-100 dark:border-slate-800">
                      <span className="text-[11px] text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400 shrink-0" />
                        <span>يمكنك الضغط مباشرة على زر الإعارة بالأسفل لإنشاء الحساب وإعارته معاً في خطوة واحدة!</span>
                      </span>
                      <div className="flex items-center gap-2 self-start sm:self-auto">
                        <button
                          type="button"
                          onClick={() => setPatronMode('registered')}
                          className="text-xs text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer"
                        >
                          إلغاء والعودة للبحث
                        </button>
                        <button
                          type="button"
                          onClick={handleQuickRegisterPatron}
                          disabled={isProcessing || !newFullName.trim()}
                          className="text-xs bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/60 text-blue-700 dark:text-blue-300 font-bold px-3 py-1.5 rounded-xl border border-blue-200 dark:border-blue-800 transition cursor-pointer disabled:opacity-50"
                        >
                          إنشاء الحساب وتحديده فقط
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Loan Type Selector (استعارة خارجية vs استعارة داخلية) */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5 flex items-center justify-between">
                  <span>نوع الاستعارة المطلوبة</span>
                  <span className="text-[10px] text-blue-600 dark:text-blue-400 font-normal">حدد نمط الإعارة المعتمد</span>
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={externalBorrowRestriction.blocked}
                    onClick={() => {
                      if (externalBorrowRestriction.blocked) return;
                      setLoanType('external');
                    }}
                    className={`p-3 rounded-2xl border text-right transition flex items-start gap-3 ${
                      externalBorrowRestriction.blocked
                        ? 'bg-slate-100/80 dark:bg-slate-900/50 border-slate-200 dark:border-slate-800 text-slate-400 dark:text-slate-500 opacity-75 cursor-not-allowed'
                        : loanType === 'external'
                        ? 'bg-blue-50/80 dark:bg-blue-950/50 border-blue-500 dark:border-blue-600 text-blue-900 dark:text-blue-100 shadow-2xs ring-2 ring-blue-100 dark:ring-blue-900/40 cursor-pointer'
                        : 'bg-white dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer'
                    }`}
                  >
                    <div
                      className={`p-2 rounded-xl shrink-0 ${
                        externalBorrowRestriction.blocked
                          ? 'bg-slate-200 dark:bg-slate-800 text-slate-400'
                          : loanType === 'external'
                          ? 'bg-blue-600 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      <Home className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <strong className="text-xs font-bold block">استعارة خارجية (للمنزل)</strong>
                        {externalBorrowRestriction.blocked ? (
                          <span className="inline-flex items-center gap-0.5 text-[9px] font-bold px-1.5 py-0.5 rounded bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/70">
                            <Lock className="w-2.5 h-2.5" />
                            <span>ممنوعة</span>
                          </span>
                        ) : (
                          loanType === 'external' && <Check className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                        )}
                      </div>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                        {externalBorrowRestriction.blocked
                          ? 'غير متاحة لهذا الكتاب وفق إعدادات حد النسخ (متاح داخلياً فقط).'
                          : 'خروج الكتاب خارج المدرسة للقراءة المنزلية لفترة محددة بالأيام.'}
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setLoanType('internal');
                      setIsCustomDays(false);
                    }}
                    className={`p-3 rounded-2xl border text-right transition cursor-pointer flex items-start gap-3 ${
                      loanType === 'internal'
                        ? 'bg-amber-50/80 dark:bg-amber-950/50 border-amber-500 dark:border-amber-600 text-amber-900 dark:text-amber-100 shadow-2xs ring-2 ring-amber-100 dark:ring-amber-900/40'
                        : 'bg-white dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <div className={`p-2 rounded-xl shrink-0 ${loanType === 'internal' ? 'bg-amber-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'}`}>
                      <School className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="flex items-center gap-1.5">
                        <strong className="text-xs font-bold block">استعارة داخلية (قاعة المكتبة)</strong>
                        {loanType === 'internal' && <Check className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />}
                      </div>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                        مطالعة وبحث داخل مركز مصادر التعلم / قاعة المكتبة مع تحديد المدة.
                      </p>
                    </div>
                  </button>
                </div>
                {externalBorrowRestriction.blocked && (
                  <div className="mt-2 bg-amber-50/90 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 rounded-xl p-2.5 flex items-start gap-2 text-[11px] text-amber-900 dark:text-amber-200 font-semibold">
                    <Lock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    <span>{externalBorrowRestriction.reason}</span>
                  </div>
                )}
                {externalBorrowRestriction.matchesThreshold && !externalBorrowRestriction.blocked && (
                  <div className="mt-2 bg-blue-50/80 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800/70 rounded-xl p-2.5 flex items-start gap-2 text-[11px] text-blue-900 dark:text-blue-200 font-semibold">
                    <ShieldCheck className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                    <span>ملاحظة: الاستعارة الخارجية لهذا الكتاب محظورة على الطلاب في البوابة، ويمكنك اعتمادها هنا استثنائياً بصفتك من طاقم المكتبة.</span>
                  </div>
                )}
              </div>

              {/* Loan Duration Selector - Supports both External & Internal Loans + Custom Duration */}
              <div className="bg-slate-50/80 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-2xl p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                  <label className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                    <span>
                      {loanType === 'internal' ? 'مدة الاستعارة الداخلية (قاعة المكتبة):' : 'مدة الاستعارة الخارجية (للمنزل):'}
                    </span>
                  </label>
                  <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 shadow-2xs inline-flex items-center gap-1">
                    <span>موعد الاسترجاع:</span>
                    <strong className={loanType === 'internal' ? 'text-amber-800 dark:text-amber-300' : 'text-blue-800 dark:text-blue-300'}>
                      {dueDatePreview.text}
                    </strong>
                  </span>
                </div>

                {/* Preset Options + Custom Number Option */}
                {loanType === 'internal' ? (
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    {[
                      { days: 0, label: 'نفس اليوم', sub: 'طوال اليوم المدرسي' },
                      { days: 1, label: 'يوم واحد', sub: 'إرجاع في الغد' },
                      { days: 2, label: 'يومان', sub: 'خلال 48 ساعة' },
                      { days: 3, label: '3 أيام', sub: 'فترة قصيرة' },
                    ].map((opt) => (
                      <button
                        key={opt.days}
                        type="button"
                        onClick={() => {
                          setInternalLoanDays(opt.days);
                          setIsCustomDays(false);
                        }}
                        className={`p-2.5 rounded-xl border text-center transition cursor-pointer ${
                          !isCustomDays && internalLoanDays === opt.days
                            ? 'bg-amber-500 border-amber-600 text-white font-bold shadow-xs'
                            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        <span className="block text-xs font-bold">{opt.label}</span>
                        <span className={`text-[10px] block mt-0.5 ${!isCustomDays && internalLoanDays === opt.days ? 'text-amber-100' : 'text-slate-400 dark:text-slate-500'}`}>
                          {opt.sub}
                        </span>
                      </button>
                    ))}

                    {/* Custom Duration Button: مدة محددة وانا اكتب الرقم */}
                    <button
                      type="button"
                      onClick={() => {
                        setIsCustomDays(true);
                        if (!customDaysValue) setCustomDaysValue('4');
                      }}
                      className={`p-2.5 rounded-xl border text-center transition cursor-pointer col-span-2 sm:col-span-1 ${
                        isCustomDays
                          ? 'bg-amber-600 border-amber-700 text-white font-bold shadow-xs ring-2 ring-amber-200 dark:ring-amber-900/50'
                          : 'bg-white dark:bg-slate-900 border-dashed border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40'
                      }`}
                    >
                      <span className="block text-xs font-bold">مدة محددة ✍️</span>
                      <span className={`text-[10px] block mt-0.5 ${isCustomDays ? 'text-amber-100' : 'text-amber-600 dark:text-amber-400'}`}>
                        كتابة الرقم يدوياً
                      </span>
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    {[
                      { days: 7, label: 'أسبوع (7 أيام)' },
                      { days: 14, label: 'أسبوعان (14 يوماً)' },
                      { days: 21, label: '3 أسابيع (21 يوماً)' },
                      { days: 30, label: 'شهر (30 يوماً)' },
                    ].map((opt) => (
                      <button
                        key={opt.days}
                        type="button"
                        onClick={() => {
                          setLoanDays(opt.days);
                          setIsCustomDays(false);
                        }}
                        className={`p-2.5 rounded-xl border text-center transition cursor-pointer ${
                          !isCustomDays && loanDays === opt.days
                            ? 'bg-blue-600 border-blue-700 text-white font-bold shadow-xs'
                            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        <span className="block text-xs font-bold">{opt.label}</span>
                        <span className={`text-[10px] block mt-0.5 ${!isCustomDays && loanDays === opt.days ? 'text-blue-100' : 'text-slate-400 dark:text-slate-500'}`}>
                          {opt.days} يوم
                        </span>
                      </button>
                    ))}

                    {/* Custom Duration Button: مدة محددة وانا اكتب الرقم */}
                    <button
                      type="button"
                      onClick={() => {
                        setIsCustomDays(true);
                        if (!customDaysValue) setCustomDaysValue('10');
                      }}
                      className={`p-2.5 rounded-xl border text-center transition cursor-pointer col-span-2 sm:col-span-1 ${
                        isCustomDays
                          ? 'bg-blue-600 border-blue-700 text-white font-bold shadow-xs ring-2 ring-blue-200 dark:ring-blue-900/50'
                          : 'bg-white dark:bg-slate-900 border-dashed border-blue-300 dark:border-blue-700 text-blue-800 dark:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-950/40'
                      }`}
                    >
                      <span className="block text-xs font-bold">مدة محددة ✍️</span>
                      <span className={`text-[10px] block mt-0.5 ${isCustomDays ? 'text-blue-100' : 'text-blue-600 dark:text-blue-400'}`}>
                        كتابة الرقم يدوياً
                      </span>
                    </button>
                  </div>
                )}

                {/* Custom Days Input Field when "مدة محددة" is selected */}
                {isCustomDays && (
                  <div className="bg-white dark:bg-slate-900 p-3.5 rounded-xl border-2 border-amber-400/80 dark:border-amber-600/80 shadow-xs space-y-2 animate-in fade-in duration-150">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                        <Calendar className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                        <span>اكتب مدة الاستعارة بالرقم (عدد الأيام):</span>
                      </label>
                      <span className="text-[11px] font-bold text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/60 px-2.5 py-0.5 rounded-full border border-amber-200 dark:border-amber-800">
                        مدة محددة يدوياً
                      </span>
                    </div>

                    <div className="flex items-center gap-2 max-w-sm">
                      <button
                        type="button"
                        onClick={() => {
                          const minVal = loanType === 'internal' ? 0 : 1;
                          const currentVal = parseInt(customDaysValue, 10);
                          const newVal = Math.max(minVal, (isNaN(currentVal) ? minVal : currentVal) - 1);
                          setCustomDaysValue(newVal.toString());
                        }}
                        className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 font-bold text-lg flex items-center justify-center transition cursor-pointer"
                        title="إنقاص يوم"
                      >
                        -
                      </button>

                      <div className="relative flex-1">
                        <input
                          type="number"
                          min={loanType === 'internal' ? 0 : 1}
                          max={365}
                          value={customDaysValue}
                          onChange={(e) => setCustomDaysValue(e.target.value)}
                          placeholder={loanType === 'internal' ? '0 لنفس اليوم، أو اكتب الأيام' : 'مثال: 10'}
                          className="w-full text-center text-base font-bold font-mono py-2 px-3 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500 border border-slate-300 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-amber-500 outline-none"
                          autoFocus
                        />
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs text-slate-400 dark:text-slate-500 font-medium pointer-events-none">
                          {parseInt(customDaysValue, 10) === 0 ? 'نفس اليوم' : 'يوم'}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          const currentVal = parseInt(customDaysValue, 10);
                          const newVal = (isNaN(currentVal) ? (loanType === 'internal' ? 0 : 1) : currentVal) + 1;
                          setCustomDaysValue(newVal.toString());
                        }}
                        className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 font-bold text-lg flex items-center justify-center transition cursor-pointer"
                        title="زيادة يوم"
                      >
                        +
                      </button>
                    </div>

                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                      💡 يمكنك كتابة أي عدد تريده من الأيام (مثل: {loanType === 'internal' ? '0 لنفس اليوم، 4، 5، 10' : '5، 10، 45، 60'}). سيقوم النظام آلياً بحساب موعد الاستحقاق ومتابعته.
                    </p>
                  </div>
                )}
              </div>

              {/* Submit Button */}
              <button
                id="btn-submit-issue-loan"
                type="submit"
                disabled={isProcessing}
                className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-3.5 px-6 rounded-xl shadow-md hover:shadow-lg transition flex items-center justify-center gap-2.5 disabled:bg-slate-400 dark:disabled:bg-slate-700 cursor-pointer"
              >
                {isProcessing ? (
                  <RefreshCw className="w-5 h-5 animate-spin" />
                ) : patronMode === 'new' ? (
                  <UserPlus className="w-5 h-5" />
                ) : (
                  <CheckCircle className="w-5 h-5" />
                )}
                <span>
                  {patronMode === 'new'
                    ? 'تسجيل الحساب الجديد وإتمام الإعارة فوراً'
                    : 'إتمام إعارة الكتاب للمستعير المسجل'}
                </span>
              </button>
            </form>
          </div>

          {/* Side Book & Patron & Policy Preview Cards */}
          <div className="space-y-4">
            {/* Side Book Preview Card */}
            <div className="bg-slate-50 dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800">
              <h4 className="text-xs font-bold uppercase text-slate-700 dark:text-slate-300 tracking-wider mb-3 flex items-center gap-1.5">
                <BookOpen className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>معاينة الكتاب المحدد</span>
              </h4>

              {foundBook ? (
                <div className="space-y-3">
                  <div className="flex gap-3 items-center">
                    {foundBook.cover_url && (
                      <img
                        src={foundBook.cover_url}
                        alt=""
                        className="w-12 h-16 object-cover rounded shadow-xs"
                        referrerPolicy="no-referrer"
                      />
                    )}
                    <div>
                      <h5 className="font-bold text-slate-900 dark:text-slate-100 text-xs">{foundBook.title}</h5>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">{foundBook.author}</p>
                      {foundBook.category_name && (
                        <span className="text-[10px] text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 px-1.5 py-0.5 rounded">
                          {foundBook.category_name}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="border-t border-slate-200 dark:border-slate-800 pt-2 text-xs space-y-1">
                    <div className="flex justify-between">
                      <span className="text-slate-500 dark:text-slate-400">النسخ المتاحة:</span>
                      <strong className={foundBook.available_copies > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}>
                        {foundBook.available_copies} من {foundBook.total_copies}
                      </strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500 dark:text-slate-400">موقع الرف:</span>
                      <span className="text-slate-700 dark:text-slate-300">{foundBook.shelf_location || 'القسم العام'}</span>
                    </div>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-slate-400 dark:text-slate-500 py-6 text-center">
                  اختر أو اكتب اسم الكتاب لعرض تفاصيله والتأكد من توفره.
                </p>
              )}
            </div>

            {/* Side Patron Preview Card */}
            <div className="bg-slate-50 dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800">
              <h4 className="text-xs font-bold uppercase text-slate-700 dark:text-slate-300 tracking-wider mb-3 flex items-center justify-between">
                <span className="flex items-center gap-1.5">
                  <User className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <span>معاينة المستعير المحدد</span>
                </span>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                  patronMode === 'registered' ? 'bg-blue-100 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300' : 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                }`}>
                  {patronMode === 'registered' ? 'حساب مسجل' : 'حساب جديد'}
                </span>
              </h4>

              {patronMode === 'registered' ? (
                foundPatron ? (
                  <div className="space-y-3">
                    <div className="flex gap-3 items-center">
                      <UserAvatar
                        user={foundPatron}
                        sizeClass="w-10 h-10"
                        roundedClass="rounded-xl"
                        textClass="font-bold text-sm"
                        className="shadow-xs"
                      />
                      <div className="min-w-0">
                        <h5 className="font-bold text-slate-900 dark:text-slate-100 text-xs truncate">
                          {foundPatron.full_name || foundPatron.username}
                        </h5>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          {getUserRoleLabel(foundPatron)}
                          {isStudentAccount(foundPatron) && foundPatron.grade_section && ` • ${foundPatron.grade_section}`}
                        </p>
                        {foundPatron.student_id && (
                          <span className="text-[10px] font-mono text-slate-600 dark:text-slate-400 block mt-0.5">
                            السجل المدني: {foundPatron.student_id}
                          </span>
                        )}
                        {foundPatron.phone && (
                          <span className="text-[10px] font-mono text-slate-600 dark:text-slate-400 block mt-0.5">
                            رقم الجوال: {foundPatron.phone}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="border-t border-slate-200 dark:border-slate-800 pt-2 text-xs space-y-1">
                      <div className="flex justify-between">
                        <span className="text-slate-500 dark:text-slate-400">الإعارات الحالية:</span>
                        <strong className="text-blue-700 dark:text-blue-400 font-mono">
                          {activeLoans.filter(l => l.user_id === foundPatron.id || l.student_id === foundPatron.student_id || l.user_name === foundPatron.full_name).length} كتاب
                        </strong>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500 dark:text-slate-400">حالة الحساب:</span>
                        <span className="text-emerald-700 dark:text-emerald-400 font-bold">نشط ومؤهل للإعارة</span>
                      </div>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-slate-400 dark:text-slate-500 py-4 text-center">
                    ابحث عن المستعير المسجل واختاره لعرض بياناته وإعاراته الحالية هنا.
                  </p>
                )
              ) : (
                <div className="space-y-3">
                  <div className="flex gap-3 items-center">
                    <div className="w-10 h-10 rounded-xl bg-amber-500 text-white font-bold flex items-center justify-center text-sm shadow-xs shrink-0">
                      <UserPlus className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <h5 className="font-bold text-slate-900 dark:text-slate-100 text-xs truncate">
                        {newFullName.trim() || 'اسم المستعير الجديد...'}
                      </h5>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {newRole === 'teacher' ? 'معلم (بدون فصل وشعبة)' : `طالب مدرسي • الصف ${newGrade} - شعبة ${newSection}`}
                      </p>
                      <div className="flex items-center gap-2 mt-1">
                        {newCivilId.trim() && (
                          <span className="text-[10px] font-mono text-slate-600 dark:text-slate-400 block">
                            السجل: {newCivilId.trim()}
                          </span>
                        )}
                        <span className={`text-[10px] px-1.5 py-0.2 rounded font-medium ${
                          newUsername.trim() && newPassword.trim()
                            ? 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60'
                            : 'text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/60'
                        }`}>
                          {newUsername.trim() && newPassword.trim() ? '✓ دخول مفعّل' : '🔒 دخول معطّل'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="border-t border-slate-200 dark:border-slate-800 pt-2 text-[11px] text-amber-800 dark:text-amber-300 bg-amber-50/70 dark:bg-amber-950/40 p-2.5 rounded-xl border border-amber-200 dark:border-amber-800">
                    💡 سيتم حفظ الحساب في النظام وتخصيص الإعارة له فورياً. {!(newUsername.trim() && newPassword.trim()) && 'يمكنك تفعيل تسجيل دخوله لاحقاً من تنظيم حسابات الطلبة.'}
                  </div>
                </div>
              )}
            </div>

            <div className="bg-blue-50 dark:bg-blue-950/40 rounded-2xl p-5 border border-blue-200 dark:border-blue-800/80 text-xs text-blue-900 dark:text-blue-200 space-y-2">
              <h5 className="font-bold flex items-center gap-1.5 text-blue-800 dark:text-blue-300">
                <ShieldCheck className="w-4 h-4" />
                <span>قواعد الإعارة المدرسية (Koha Rules)</span>
              </h5>
              <ul className="list-disc list-inside space-y-1 text-[11px] text-blue-800/80 dark:text-blue-300/80">
                <li>الحد الأقصى للطالب: 3 كتب في نفس الوقت.</li>
                <li>فترة الإعارة القياسية: 14 يوماً مع إمكانية التمديد مرتين.</li>
                <li>تتوقف إمكانية الإعارة آلياً إذا كان لدى الطالب كتب متأخرة.</li>
                <li>يتم إرسال إشعارات للمستعير عند انتهاء الفترة.</li>
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* 2. CHECK-IN TAB (Fast Return) */}
      {activeSubTab === 'checkin' && (
        <div className="max-w-2xl mx-auto bg-white dark:bg-slate-900 rounded-2xl p-8 border border-slate-200 dark:border-slate-800 shadow-sm space-y-6">
          <div className="text-center max-w-md mx-auto">
            <div className="w-12 h-12 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto mb-3">
              <ArrowLeftRight className="w-6 h-6" />
            </div>
            <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">إرجاع سريع لكتاب مستعار</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              اختر الكتاب أو أدخل رقم الإعارة / اسم الكتاب وسيتم فوراً تحديث حالة الإعارة وإتاحة النسخة مجدداً على الرف.
            </p>
          </div>

          <form onSubmit={handleReturnBook} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                رقم الإعارة أو اسم الكتاب المستلم
              </label>
              <input
                id="input-circ-return-barcode"
                type="text"
                value={returnBarcode}
                onChange={(e) => setReturnBarcode(e.target.value)}
                placeholder="اكتب رقم الإعارة (مثال: 1) أو اسم الكتاب المستلم..."
                className="w-full bg-slate-50 dark:bg-slate-800 border-2 border-dashed border-emerald-300 dark:border-emerald-700 rounded-xl px-4 py-3 text-center text-sm text-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500 focus:bg-white dark:focus:bg-slate-900 focus:border-emerald-500 outline-none"
                required
                autoFocus
              />
            </div>

            <button
              id="btn-submit-return-book"
              type="submit"
              disabled={isProcessing}
              className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3 px-6 rounded-xl shadow-md transition flex items-center justify-center gap-2 cursor-pointer"
            >
              {isProcessing ? <RefreshCw className="w-5 h-5 animate-spin" /> : <CheckCircle className="w-5 h-5" />}
              <span>تأكيد استلام الكتاب وإرجاعه للمكتبة</span>
            </button>
          </form>

          {/* Quick Active Book suggestions for test return */}
          <div className="border-t border-slate-100 dark:border-slate-800 pt-4">
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-2">إرجاع سريع للكتب المعارة حالياً:</p>
            <div className="flex flex-wrap gap-2">
              {activeLoans.slice(0, 12).map((loan) => (
                <button
                  key={loan.id}
                  onClick={() => setReturnBarcode(String(loan.id))}
                  className="text-xs bg-slate-100 dark:bg-slate-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/50 hover:text-emerald-800 dark:hover:text-emerald-300 p-2 rounded-lg border border-slate-200 dark:border-slate-700 transition text-right cursor-pointer"
                >
                  <span className="font-bold block text-slate-800 dark:text-slate-200">{loan.book_title}</span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">المستعير: {loan.user_name} (إعارة #{loan.id})</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 3. ACTIVE LOANS LIST & RENEWAL */}
      {activeSubTab === 'active_list' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden space-y-4 p-6">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div className="flex items-center gap-3 flex-wrap">
              <div>
                <h3 className="font-bold text-slate-900 dark:text-slate-100 text-base">سجل الإعارات النشطة</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  متابعة دقيقة لتواريخ الإرجاع، التجديدات، والكتب المتأخرة.
                </p>
              </div>
              <button
                id="btn-sync-active-loans"
                type="button"
                onClick={handleManualSyncLoans}
                disabled={isSyncingLoans || isProcessing}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-xs font-bold transition cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncingLoans ? 'animate-spin' : ''}`} />
                <span>{isSyncingLoans ? 'جاري المزامنة...' : 'مزامنة الإعارات'}</span>
              </button>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full md:w-auto">
              <div className="relative flex-1 sm:flex-initial">
                <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={loanSearch}
                  onChange={(e) => setLoanSearch(e.target.value)}
                  placeholder="بحث بالطالب، السجل المدني، أو الكتاب..."
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg pr-9 pl-3 py-2 sm:py-1.5 text-base sm:text-xs text-slate-800 dark:text-slate-100 dark:placeholder:text-slate-500 outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>

              <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg text-xs overflow-x-auto scrollbar-none">
                <button
                  onClick={() => setStatusFilter('all')}
                  className={`px-3 py-1.5 sm:py-1 rounded-md cursor-pointer whitespace-nowrap ${
                    statusFilter === 'all' ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 font-bold shadow-xs' : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  الكل ({activeLoans.length})
                </button>
                <button
                  onClick={() => setStatusFilter('active')}
                  className={`px-3 py-1.5 sm:py-1 rounded-md cursor-pointer whitespace-nowrap ${
                    statusFilter === 'active' ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 font-bold shadow-xs' : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  النشطة
                </button>
                <button
                  onClick={() => setStatusFilter('overdue')}
                  className={`px-3 py-1.5 sm:py-1 rounded-md cursor-pointer whitespace-nowrap ${
                    statusFilter === 'overdue' ? 'bg-white dark:bg-slate-900 text-rose-700 dark:text-rose-400 font-bold shadow-xs' : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  المتأخرة
                </button>
              </div>

              {/* Loan Type Filter Pills */}
              <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg text-xs overflow-x-auto scrollbar-none">
                <button
                  onClick={() => setLoanTypeFilter('all')}
                  className={`px-2.5 py-1.5 sm:py-1 rounded-md cursor-pointer whitespace-nowrap ${
                    loanTypeFilter === 'all' ? 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 font-bold shadow-xs' : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                  }`}
                >
                  كل الأنواع
                </button>
                <button
                  onClick={() => setLoanTypeFilter('external')}
                  className={`px-2.5 py-1.5 sm:py-1 rounded-md cursor-pointer whitespace-nowrap flex items-center gap-1 ${
                    loanTypeFilter === 'external' ? 'bg-blue-600 text-white font-bold shadow-xs' : 'text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  <Home className="w-3 h-3" />
                  <span>استعارة خارجية</span>
                </button>
                <button
                  onClick={() => setLoanTypeFilter('internal')}
                  className={`px-2.5 py-1.5 sm:py-1 rounded-md cursor-pointer whitespace-nowrap flex items-center gap-1 ${
                    loanTypeFilter === 'internal' ? 'bg-amber-600 text-white font-bold shadow-xs' : 'text-slate-600 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  <School className="w-3 h-3" />
                  <span>استعارة داخلية</span>
                </button>
              </div>
            </div>
          </div>

          {/* MOBILE CARDS VIEW (For small screens) */}
          <div className="block sm:hidden space-y-3">
            {filteredLoans.length === 0 ? (
              <div className="text-center py-8 text-slate-400 dark:text-slate-500 text-xs bg-slate-50 dark:bg-slate-800/50 rounded-xl border border-dashed border-slate-200 dark:border-slate-700">
                لا توجد إعارات تطابق الفلتر المحدد.
              </div>
            ) : (
              filteredLoans.slice(0, visibleLoansCount).map((loan) => {
                const isOverdue = loan.due_date < todayStr || loan.status === 'overdue';
                return (
                  <div
                    key={`mob-loan-${loan.id}`}
                    className={`book-perf-compact p-3.5 rounded-xl border space-y-2.5 transition ${
                      isOverdue
                        ? 'bg-rose-50/50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800/80'
                        : 'bg-white dark:bg-slate-800/40 border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="book-title-text font-bold text-slate-900 dark:text-slate-100 text-xs leading-snug line-clamp-2">{loan.book_title}</p>
                        <div className="flex items-center gap-1.5 flex-wrap mt-1">
                          <span className="text-[10px] text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 px-1.5 py-0.5 rounded font-mono">
                            إعارة #{loan.id}
                          </span>
                          {loan.loan_type === 'internal' ? (
                            <span className="inline-flex items-center gap-1 bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-300 border border-amber-300 dark:border-amber-800 text-[10px] font-bold px-1.5 py-0.5 rounded">
                              <School className="w-3 h-3" />
                              <span>استعارة داخلية (قاعة)</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 text-[10px] font-bold px-1.5 py-0.5 rounded">
                              <Home className="w-3 h-3" />
                              <span>استعارة خارجية (منزل)</span>
                            </span>
                          )}
                        </div>
                      </div>
                      {isOverdue ? (
                        <span className="inline-flex items-center gap-1 bg-rose-100 dark:bg-rose-950/70 text-rose-800 dark:text-rose-300 text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0">
                          <span className="w-1.5 h-1.5 rounded-full bg-rose-600 animate-ping"></span>
                          <span>متأخر</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 text-[10px] font-semibold px-2 py-0.5 rounded-full shrink-0">
                          <span>معار</span>
                        </span>
                      )}
                    </div>

                    <div className="bg-slate-50 dark:bg-slate-800/80 p-2.5 rounded-lg text-[11px] space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-500 dark:text-slate-400">المستعير:</span>
                        <span className="font-bold text-slate-800 dark:text-slate-200">{loan.user_name}</span>
                      </div>
                      {loan.user_student_id && (
                        <div className="flex items-center justify-between">
                          <span className="text-slate-500 dark:text-slate-400">السجل المدني:</span>
                          <span className="font-mono text-slate-700 dark:text-slate-300">{loan.user_student_id}</span>
                        </div>
                      )}
                      {loan.user_phone && (
                        <div className="flex items-center justify-between">
                          <span className="text-slate-500 dark:text-slate-400">رقم الجوال:</span>
                          <span className="font-mono text-slate-700 dark:text-slate-300">{loan.user_phone}</span>
                        </div>
                      )}
                      <div className="flex items-center justify-between">
                        <span className="text-slate-500 dark:text-slate-400">تاريخ الإعارة:</span>
                        <span className="font-mono text-slate-700 dark:text-slate-300">{loan.borrow_date}</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-500 dark:text-slate-400">تاريخ الاستحقاق:</span>
                        <span className={`font-mono font-bold ${isOverdue ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-slate-100'}`}>
                          {loan.due_date}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <button
                        id={`mob-btn-renew-${loan.id}`}
                        onClick={() => handleQuickRenew(loan.id)}
                        disabled={isProcessing}
                        className="w-full text-center text-xs bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/60 text-blue-700 dark:text-blue-300 font-medium py-2 rounded-lg transition cursor-pointer"
                      >
                        تجديد +7 أيام
                      </button>
                      <button
                        id={`mob-btn-return-${loan.id}`}
                        onClick={() => handleQuickReturnFromTable(loan.id)}
                        disabled={isProcessing}
                        className="w-full text-center text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-medium py-2 rounded-lg transition cursor-pointer"
                      >
                        استرجاع
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* DESKTOP Table */}
          <div className="hidden sm:block overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-500 dark:text-slate-400 border-y border-slate-200 dark:border-slate-700">
                <tr>
                  <th className="py-3 px-3">الكتاب ورقم الإعارة</th>
                  <th className="py-3 px-3">نوع الاستعارة</th>
                  <th className="py-3 px-3">المستعير (الطالب/المعلم)</th>
                  <th className="py-3 px-3">تاريخ الإعارة</th>
                  <th className="py-3 px-3">تاريخ الاستحقاق</th>
                  <th className="py-3 px-3">الحالة</th>
                  <th className="py-3 px-3 text-center">إجراءات سريعة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredLoans.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="text-center py-8 text-slate-400 dark:text-slate-500">
                      لا توجد إعارات تطابق الفلتر المحدد.
                    </td>
                  </tr>
                ) : (
                  filteredLoans.slice(0, visibleLoansCount).map((loan) => {
                    const isOverdue = loan.due_date < todayStr || loan.status === 'overdue';
                    return (
                      <tr key={loan.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition">
                        <td className="py-3 px-3">
                          <p className="book-title-text font-bold text-slate-900 dark:text-slate-100 text-xs">{loan.book_title}</p>
                          <span className="text-[11px] text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/60 px-1.5 py-0.5 rounded font-mono">
                            إعارة #{loan.id}
                          </span>
                        </td>
                        <td className="py-3 px-3">
                          {loan.loan_type === 'internal' ? (
                            <span className="inline-flex items-center gap-1.5 bg-amber-50 dark:bg-amber-950/60 text-amber-900 dark:text-amber-300 border border-amber-300 dark:border-amber-800 text-[11px] font-bold px-2.5 py-1 rounded-xl">
                              <School className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                              <span>استعارة داخلية (قاعة المكتبة)</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 bg-blue-50 dark:bg-blue-950/60 text-blue-900 dark:text-blue-300 border border-blue-200 dark:border-blue-800 text-[11px] font-bold px-2.5 py-1 rounded-xl">
                              <Home className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                              <span>استعارة خارجية (للمنزل)</span>
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3">
                          <p className="font-medium text-slate-800 dark:text-slate-200">{loan.user_name}</p>
                          <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 font-mono flex-wrap">
                            {loan.user_student_id && <span>السجل: {loan.user_student_id}</span>}
                            {(loan.user_is_teacher || loan.user_role === 'teacher' || (loan.user_role && loan.user_role !== 'student')) ? (
                              <span className="font-sans text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/50 px-1.5 py-0.2 rounded">
                                {getUserRoleLabel({ role: loan.user_role, is_teacher: loan.user_is_teacher })}
                              </span>
                            ) : (
                              loan.user_grade && <span className="text-slate-400 dark:text-slate-500">({loan.user_grade})</span>
                            )}
                            {loan.user_phone && <span className="text-slate-500 dark:text-slate-400">📞 {loan.user_phone}</span>}
                          </div>
                        </td>
                        <td className="py-3 px-3 font-mono text-slate-600 dark:text-slate-400">{loan.borrow_date}</td>
                        <td className="py-3 px-3 font-mono font-bold">
                          <span className={isOverdue ? 'text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/60 px-1.5 py-0.5 rounded' : 'text-slate-700 dark:text-slate-300'}>
                            {loan.due_date}
                          </span>
                        </td>
                        <td className="py-3 px-3">
                          {isOverdue ? (
                            <span className="inline-flex items-center gap-1 bg-rose-100 dark:bg-rose-950/70 text-rose-800 dark:text-rose-300 text-[10px] font-bold px-2 py-0.5 rounded-full">
                              <span className="w-1.5 h-1.5 rounded-full bg-rose-600 animate-ping"></span>
                              <span>متأخر عن التسليم</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 text-[10px] font-semibold px-2 py-0.5 rounded-full">
                              <span>قيد الإعارة</span>
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-center">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              id={`btn-renew-loan-${loan.id}`}
                              onClick={() => handleQuickRenew(loan.id)}
                              disabled={isProcessing}
                              className="text-xs bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/60 text-blue-700 dark:text-blue-300 font-medium px-2.5 py-1 rounded-md transition cursor-pointer"
                              title="تجديد لمدة أسبوع إضافي"
                            >
                              تجديد +7 أيام
                            </button>
                            <button
                              id={`btn-return-loan-${loan.id}`}
                              onClick={() => handleQuickReturnFromTable(loan.id)}
                              disabled={isProcessing}
                              className="text-xs bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 font-medium px-2.5 py-1 rounded-md transition cursor-pointer"
                              title="استرجاع الكتاب"
                            >
                              استرجاع
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {visibleLoansCount < filteredLoans.length && (
            <div className="pt-2 flex flex-col items-center gap-2 border-t border-slate-100 dark:border-slate-800">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                عرض <strong className="text-slate-800 dark:text-slate-200">{Math.min(visibleLoansCount, filteredLoans.length)}</strong> من أصل{' '}
                <strong className="text-slate-800 dark:text-slate-200">{filteredLoans.length}</strong> إعارة
              </p>
              <button
                type="button"
                onClick={() => setVisibleLoansCount((prev) => prev + LOANS_PAGE_SIZE)}
                className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold px-5 py-2 rounded-xl shadow-xs transition cursor-pointer"
              >
                عرض {Math.min(LOANS_PAGE_SIZE, filteredLoans.length - visibleLoansCount)} إعارة إضافية
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
