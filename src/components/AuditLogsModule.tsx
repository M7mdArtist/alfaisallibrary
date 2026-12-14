import React, { useState, useEffect, useMemo } from 'react';
import {
  ClipboardList,
  Search,
  Calendar,
  Download,
  Printer,
  RefreshCw,
  Shield,
  ShieldAlert,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  Clock,
  User,
  Users,
  BookOpen,
  ArrowLeftRight,
  FileText,
  X,
  Eye,
  BookmarkCheck,
  Tag,
  Settings,
  LogIn,
  RotateCcw,
  Sparkles,
  Camera,
  Heart,
  Newspaper,
  Star,
  Monitor,
  Database,
  UserCheck,
  Archive,
  Quote,
  Image as ImageIcon
} from 'lucide-react';
import { AuditLog, LogActionType, User as UserType } from '../types';
import { getStoredAuthHeaders } from '../utils/authInterceptor';

interface AuditLogsModuleProps {
  currentUser: UserType | null;
}

export const AuditLogsModule: React.FC<AuditLogsModuleProps> = ({ currentUser }) => {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'circulation' | 'books' | 'users' | 'magazines' | 'system'>('all');
  const [dateFilter, setDateFilter] = useState<'all' | 'today' | 'week' | 'month'>('all');
  const [roleFilter, setRoleFilter] = useState<'all' | 'admin' | 'manager' | 'librarian' | 'teacher' | 'student'>('all');
  const [selectedLog, setSelectedLog] = useState<AuditLog | null>(null);
  const LOGS_PAGE_SIZE = 40;
  const [visibleLogsCount, setVisibleLogsCount] = useState(LOGS_PAGE_SIZE);

  useEffect(() => {
    setVisibleLogsCount(LOGS_PAGE_SIZE);
  }, [searchQuery, categoryFilter, dateFilter, roleFilter]);

  const fetchLogs = async () => {
    setIsLoading(true);
    setFetchError(null);
    try {
      const authHeaders = getStoredAuthHeaders();
      const res = await fetch('/api/logs', {
        headers: {
          ...authHeaders,
          'x-caller-role': currentUser?.role || authHeaders['x-caller-role'] || '',
          'x-caller-name': encodeURIComponent(currentUser?.full_name || ''),
          ...(currentUser?.id ? { 'x-caller-id': String(currentUser.id) } : {}),
        },
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && Array.isArray(data.logs)) {
        setLogs(data.logs);
      } else {
        setFetchError(data.error || 'تعذر تحميل سجل العمليات والرقابة من الخادم.');
      }
    } catch (err: any) {
      console.error('Error fetching logs:', err);
      setFetchError(err?.message || 'حدث خطأ في الاتصال بالخادم أثناء جلب السجلات.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchLogs();
  }, [currentUser]);

  // Format Dates nicely in Arabic
  const formatDateTime = (isoString?: string) => {
    if (!isoString) return '—';
    try {
      const d = new Date(isoString);
      return new Intl.DateTimeFormat('ar-SA', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      }).format(d);
    } catch {
      return isoString;
    }
  };

  const getRelativeTime = (isoString?: string) => {
    if (!isoString) return '';
    try {
      const diffMs = Date.now() - new Date(isoString).getTime();
      const diffMins = Math.floor(diffMs / 60000);
      if (diffMins < 1) return 'الآن';
      if (diffMins < 60) return `منذ ${diffMins} دقيقة`;
      const diffHours = Math.floor(diffMins / 60);
      if (diffHours < 24) return `منذ ${diffHours} ساعة`;
      const diffDays = Math.floor(diffHours / 24);
      if (diffDays === 1) return 'أمس';
      if (diffDays < 30) return `منذ ${diffDays} يوم`;
      return '';
    } catch {
      return '';
    }
  };

  // Helper for action badges & icons
  const getActionBadge = (actionType: LogActionType, log?: AuditLog) => {
    const securityEvent = log?.details?.extra?.securityEvent;
    switch (actionType) {
      case 'borrow_request_approved':
        return {
          label: 'قبول واعتماد طلب استعارة',
          icon: CheckCircle2,
          bgColor: 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-900/40 dark:text-emerald-300 dark:border-emerald-700',
          dotColor: 'bg-emerald-500',
        };
      case 'borrow_request_created':
        return {
          label: 'إنشاء طلب استعارة',
          icon: Clock,
          bgColor: 'bg-blue-50 text-blue-800 border-blue-200 dark:bg-blue-900/40 dark:text-blue-300 dark:border-blue-700',
          dotColor: 'bg-blue-500',
        };
      case 'borrow_request_rejected':
        return {
          label: 'رفض طلب استعارة',
          icon: XCircle,
          bgColor: 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-900/40 dark:text-rose-300 dark:border-rose-700',
          dotColor: 'bg-rose-500',
        };
      case 'book_borrowed':
        return {
          label: 'إعارة فورية من المكتب',
          icon: ArrowLeftRight,
          bgColor: 'bg-purple-50 text-purple-800 border-purple-200 dark:bg-purple-900/40 dark:text-purple-300 dark:border-purple-700',
          dotColor: 'bg-purple-500',
        };
      case 'book_returned':
        return {
          label: 'استلام وإرجاع كتاب',
          icon: BookmarkCheck,
          bgColor: 'bg-teal-50 text-teal-800 border-teal-200 dark:bg-teal-900/40 dark:text-teal-300 dark:border-teal-700',
          dotColor: 'bg-teal-500',
        };
      case 'loan_renewed':
        return {
          label: 'تجديد فترة إعارة',
          icon: RotateCcw,
          bgColor: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-900/40 dark:text-amber-300 dark:border-amber-700',
          dotColor: 'bg-amber-500',
        };
      case 'book_created':
        return {
          label: 'فهرسة كتاب جديد',
          icon: BookOpen,
          bgColor: 'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-900/40 dark:text-sky-300 dark:border-sky-700',
          dotColor: 'bg-sky-500',
        };
      case 'book_updated':
        return {
          label: 'تعديل بيانات كتاب',
          icon: BookOpen,
          bgColor: 'bg-cyan-50 text-cyan-800 border-cyan-200 dark:bg-cyan-900/40 dark:text-cyan-300 dark:border-cyan-700',
          dotColor: 'bg-cyan-500',
        };
      case 'book_deleted':
        return {
          label: 'حذف كتاب من الفهرس',
          icon: XCircle,
          bgColor: 'bg-red-50 text-red-800 border-red-200 dark:bg-red-900/40 dark:text-red-300 dark:border-red-700',
          dotColor: 'bg-red-500',
        };
      case 'books_bulk_imported':
        return {
          label: 'استيراد كتب من قوقل شيت',
          icon: Sparkles,
          bgColor: 'bg-indigo-50 text-indigo-800 border-indigo-200 dark:bg-indigo-900/40 dark:text-indigo-300 dark:border-indigo-700',
          dotColor: 'bg-indigo-500',
        };
      case 'book_saved_toggled':
        return {
          label: log?.details?.extra?.saved ? 'حفظ كتاب في القائمة' : 'إزالة كتاب من المحفوظات',
          icon: Heart,
          bgColor: 'bg-pink-50 text-pink-800 border-pink-200 dark:bg-pink-900/40 dark:text-pink-300 dark:border-pink-700',
          dotColor: 'bg-pink-500',
        };
      case 'user_created':
        return {
          label: 'تسجيل مستخدم جديد',
          icon: User,
          bgColor: 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-900/40 dark:text-emerald-300 dark:border-emerald-700',
          dotColor: 'bg-emerald-500',
        };
      case 'user_updated':
        return {
          label: 'تحديث بيانات مستخدم',
          icon: Users,
          bgColor: 'bg-slate-100 text-slate-800 border-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700',
          dotColor: 'bg-slate-500',
        };
      case 'user_profile_updated':
        return {
          label: 'تحديث الملف الشخصي',
          icon: UserCheck,
          bgColor: 'bg-indigo-50 text-indigo-800 border-indigo-200 dark:bg-indigo-900/40 dark:text-indigo-300 dark:border-indigo-700',
          dotColor: 'bg-indigo-500',
        };
      case 'user_avatar_updated':
        return {
          label: log?.details?.extra?.avatar_action === 'removed' ? 'إزالة الصورة الشخصية' : 'تحديث الصورة الشخصية',
          icon: Camera,
          bgColor: 'bg-fuchsia-50 text-fuchsia-800 border-fuchsia-200 dark:bg-fuchsia-900/40 dark:text-fuchsia-300 dark:border-fuchsia-700',
          dotColor: 'bg-fuchsia-500',
        };
      case 'user_status_changed':
        return {
          label: 'تغيير حالة مستخدم (تجميد/تنشيط)',
          icon: Shield,
          bgColor: 'bg-orange-50 text-orange-800 border-orange-200 dark:bg-orange-900/40 dark:text-orange-300 dark:border-orange-700',
          dotColor: 'bg-orange-500',
        };
      case 'user_deleted':
        return {
          label: 'حذف حساب مستخدم',
          icon: XCircle,
          bgColor: 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-900/40 dark:text-rose-300 dark:border-rose-700',
          dotColor: 'bg-rose-500',
        };
      case 'category_created':
      case 'category_updated':
      case 'category_deleted':
        return {
          label: 'إدارة الأقسام والتصنيفات',
          icon: Tag,
          bgColor: 'bg-violet-50 text-violet-800 border-violet-200 dark:bg-violet-900/40 dark:text-violet-300 dark:border-violet-700',
          dotColor: 'bg-violet-500',
        };
      case 'catalog_recalculated':
        return {
          label: 'إعادة حساب الأقسام والإحصائيات',
          icon: RefreshCw,
          bgColor: 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-900/40 dark:text-emerald-300 dark:border-emerald-700',
          dotColor: 'bg-emerald-500',
        };
      case 'settings_updated':
        return {
          label: 'تحديث قواعد وإعدادات النظام',
          icon: Settings,
          bgColor: 'bg-slate-100 text-slate-800 border-slate-300 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700',
          dotColor: 'bg-slate-600 dark:bg-slate-400',
        };
      case 'kiosk_device_changed':
        return {
          label: securityEvent === 'kiosk_activated' ? 'تفعيل جهاز بحث آلي (Kiosk)' : 'فك قفل / إيقاف جهاز بحث آلي',
          icon: Monitor,
          bgColor: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-900/40 dark:text-amber-300 dark:border-amber-700',
          dotColor: 'bg-amber-500',
        };
      case 'backup_exported':
        return {
          label: 'تصدير نسخة احتياطية',
          icon: Database,
          bgColor: 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-900/40 dark:text-emerald-300 dark:border-emerald-700',
          dotColor: 'bg-emerald-500',
        };
      case 'magazine_uploaded':
        return {
          label: 'نشر إصدار مجلة الفيصل',
          icon: Newspaper,
          bgColor: 'bg-blue-50 text-blue-800 border-blue-200 dark:bg-blue-900/40 dark:text-blue-300 dark:border-blue-700',
          dotColor: 'bg-blue-500',
        };
      case 'magazine_updated':
        return {
          label: 'تعديل إصدار مجلة الفيصل',
          icon: FileText,
          bgColor: 'bg-cyan-50 text-cyan-800 border-cyan-200 dark:bg-cyan-900/40 dark:text-cyan-300 dark:border-cyan-700',
          dotColor: 'bg-cyan-500',
        };
      case 'magazine_featured':
        return {
          label: log?.details?.extra?.is_featured ? 'تمييز إصدار مجلة الفيصل' : 'إلغاء تمييز إصدار المجلة',
          icon: Star,
          bgColor: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-900/40 dark:text-amber-300 dark:border-amber-700',
          dotColor: 'bg-amber-500',
        };
      case 'magazine_downloaded':
        return {
          label: 'تحميل إصدار مجلة الفيصل PDF',
          icon: Download,
          bgColor: 'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-900/40 dark:text-sky-300 dark:border-sky-700',
          dotColor: 'bg-sky-500',
        };
      case 'magazine_deleted':
        return {
          label: 'حذف إصدار مجلة الفيصل',
          icon: XCircle,
          bgColor: 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-900/40 dark:text-rose-300 dark:border-rose-700',
          dotColor: 'bg-rose-500',
        };
      case 'magazine_quote_created':
        return {
          label: 'تسجيل اقتباس لمجلة الفيصل',
          icon: Sparkles,
          bgColor: 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-900/40 dark:text-emerald-300 dark:border-emerald-700',
          dotColor: 'bg-emerald-500',
        };
      case 'magazine_quote_updated':
        return {
          label: 'تحديث حالة اقتباس المجلة',
          icon: Eye,
          bgColor: 'bg-indigo-50 text-indigo-800 border-indigo-200 dark:bg-indigo-900/40 dark:text-indigo-300 dark:border-indigo-700',
          dotColor: 'bg-indigo-500',
        };
      case 'magazine_quote_deleted':
        return {
          label: 'حذف اقتباس مجلة الفيصل',
          icon: XCircle,
          bgColor: 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-900/40 dark:text-rose-300 dark:border-rose-700',
          dotColor: 'bg-rose-500',
        };
      case 'magazine_quote_settings_updated':
        return {
          label: 'تعديل حالة ميزة اقتباسات المجلة',
          icon: Settings,
          bgColor: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-900/40 dark:text-amber-300 dark:border-amber-700',
          dotColor: 'bg-amber-500',
        };
      case 'user_login':
        if (securityEvent && securityEvent.startsWith('login_')) {
          return {
            label: 'محاولة تسجيل دخول مرفوضة',
            icon: ShieldAlert,
            bgColor: 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-900/40 dark:text-rose-300 dark:border-rose-700',
            dotColor: 'bg-rose-500',
          };
        }
        return {
          label: 'تسجيل دخول إلى النظام',
          icon: LogIn,
          bgColor: 'bg-gray-100 text-gray-800 border-gray-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
          dotColor: 'bg-gray-500',
        };
      default:
        return {
          label: 'عملية نظام',
          icon: FileText,
          bgColor: 'bg-slate-50 text-slate-800 border-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700',
          dotColor: 'bg-slate-400',
        };
    }
  };

  const getRoleBadgeLabel = (role: string) => {
    switch (role) {
      case 'admin':
        return { text: 'مشرف عام', style: 'bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-900/40 dark:text-rose-300 dark:border-rose-700' };
      case 'manager':
        return { text: 'مسؤول المكتبة', style: 'bg-blue-100 text-blue-800 border-blue-300 dark:bg-blue-900/40 dark:text-blue-300 dark:border-blue-700' };
      case 'librarian':
        return { text: 'أمين / موظف إعارة', style: 'bg-teal-100 text-teal-800 border-teal-300 dark:bg-teal-900/40 dark:text-teal-300 dark:border-teal-700' };
      case 'teacher':
        return { text: 'معلم', style: 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-900/40 dark:text-amber-300 dark:border-amber-700' };
      case 'student':
        return { text: 'طالب مستعير', style: 'bg-indigo-100 text-indigo-800 border-indigo-300 dark:bg-indigo-900/40 dark:text-indigo-300 dark:border-indigo-700' };
      default:
        return { text: 'النظام', style: 'bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700' };
    }
  };

  // Filter Logic
  const filteredLogs = useMemo(() => {
    let result = [...logs];

    // Category filter
    if (categoryFilter === 'circulation') {
      result = result.filter((l) =>
        [
          'borrow_request_created',
          'borrow_request_approved',
          'borrow_request_rejected',
          'book_borrowed',
          'book_returned',
          'loan_renewed',
        ].includes(l.action_type)
      );
    } else if (categoryFilter === 'books') {
      result = result.filter((l) =>
        [
          'book_created',
          'book_updated',
          'book_deleted',
          'books_bulk_imported',
          'book_saved_toggled',
          'category_created',
          'category_updated',
          'category_deleted',
          'catalog_recalculated',
        ].includes(l.action_type)
      );
    } else if (categoryFilter === 'users') {
      result = result.filter((l) =>
        [
          'user_created',
          'user_updated',
          'user_profile_updated',
          'user_avatar_updated',
          'user_status_changed',
          'user_deleted',
        ].includes(l.action_type)
      );
    } else if (categoryFilter === 'magazines') {
      result = result.filter((l) =>
        [
          'magazine_uploaded',
          'magazine_updated',
          'magazine_featured',
          'magazine_deleted',
          'magazine_downloaded',
          'magazine_quote_created',
          'magazine_quote_updated',
          'magazine_quote_deleted',
          'magazine_quote_settings_updated',
        ].includes(l.action_type)
      );
    } else if (categoryFilter === 'system') {
      result = result.filter((l) =>
        ['settings_updated', 'kiosk_device_changed', 'backup_exported', 'user_login'].includes(l.action_type)
      );
    }

    // Date filter
    const now = Date.now();
    if (dateFilter === 'today') {
      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);
      result = result.filter((l) => new Date(l.timestamp).getTime() >= todayStart.getTime());
    } else if (dateFilter === 'week') {
      const oneWeekAgo = now - 7 * 24 * 3600 * 1000;
      result = result.filter((l) => new Date(l.timestamp).getTime() >= oneWeekAgo);
    } else if (dateFilter === 'month') {
      const oneMonthAgo = now - 30 * 24 * 3600 * 1000;
      result = result.filter((l) => new Date(l.timestamp).getTime() >= oneMonthAgo);
    }

    // Role filter (if admin)
    if (roleFilter !== 'all') {
      result = result.filter((l) => l.actor_role === roleFilter);
    }

    // Text Search
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      result = result.filter((l) => {
        const s = (l.details.summary || '').toLowerCase();
        const b = (l.details.book_title || '').toLowerCase();
        const bc = (l.details.book_barcode || '').toLowerCase();
        const bn = (l.details.borrower_name || '').toLowerCase();
        const ln = (l.details.lender_name || '').toLowerCase();
        const an = (l.actor_name || '').toLowerCase();
        const ai = (l.actor_identifier || '').toLowerCase();
        const tt = (l.target_title || '').toLowerCase();
        const id = (l.id || '').toLowerCase();
        const cf = Array.isArray(l.details.extra?.changed_fields)
          ? l.details.extra.changed_fields.join(' ').toLowerCase()
          : '';
        const cl = Array.isArray(l.details.extra?.changed_labels)
          ? l.details.extra.changed_labels.join(' ').toLowerCase()
          : '';
        const iss = String(l.details.extra?.issue_number || '').toLowerCase();
        return (
          s.includes(q) ||
          b.includes(q) ||
          bc.includes(q) ||
          bn.includes(q) ||
          ln.includes(q) ||
          an.includes(q) ||
          ai.includes(q) ||
          tt.includes(q) ||
          id.includes(q) ||
          cf.includes(q) ||
          cl.includes(q) ||
          iss.includes(q)
        );
      });
    }

    return result;
  }, [logs, categoryFilter, dateFilter, roleFilter, searchQuery]);

  // Counts for KPI
  const stats = useMemo(() => {
    const total = logs.length;
    const circulation = logs.filter((l) =>
      [
        'borrow_request_created',
        'borrow_request_approved',
        'borrow_request_rejected',
        'book_borrowed',
        'book_returned',
        'loan_renewed',
      ].includes(l.action_type)
    ).length;
    const books = logs.filter((l) =>
      [
        'book_created',
        'book_updated',
        'book_deleted',
        'books_bulk_imported',
        'book_saved_toggled',
        'category_created',
        'category_updated',
        'category_deleted',
      ].includes(l.action_type)
    ).length;
    const users = logs.filter((l) =>
      [
        'user_created',
        'user_updated',
        'user_profile_updated',
        'user_avatar_updated',
        'user_status_changed',
        'user_deleted',
      ].includes(l.action_type)
    ).length;
    const magazines = logs.filter((l) =>
      [
        'magazine_uploaded',
        'magazine_updated',
        'magazine_featured',
        'magazine_deleted',
        'magazine_downloaded',
        'magazine_quote_created',
        'magazine_quote_updated',
        'magazine_quote_deleted',
        'magazine_quote_settings_updated',
      ].includes(l.action_type)
    ).length;
    const system = logs.filter((l) =>
      ['settings_updated', 'kiosk_device_changed', 'backup_exported', 'user_login'].includes(l.action_type)
    ).length;

    return { total, circulation, books, users, magazines, system };
  }, [logs]);

  // Export to CSV
  const handleExportCsv = () => {
    if (filteredLogs.length === 0) {
      alert('لا توجد سجلات لتصديرها');
      return;
    }

    const headers = [
      'معرف السجل',
      'التاريخ والوقت',
      'نوع العملية',
      'المنفذ / المعير',
      'رتبة المنفذ',
      'المستعير',
      'بيانات المستعير',
      'عنوان الكتاب',
      'باركود الكتاب',
      'موقع الرف',
      'تاريخ إنشاء الطلب',
      'تاريخ قبول الطلب',
      'تاريخ الاستحقاق',
      'تفاصيل العملية',
    ];

    const rows = filteredLogs.map((l) => [
      `"${l.id}"`,
      `"${l.timestamp}"`,
      `"${getActionBadge(l.action_type, l).label}"`,
      `"${l.actor_name || l.details.lender_name || '—'}"`,
      `"${l.actor_role}"`,
      `"${l.details.borrower_name || '—'}"`,
      `"${l.details.borrower_grade ? l.details.borrower_grade + ' - ' : ''}${l.details.borrower_phone || ''}"`,
      `"${l.details.book_title || '—'}"`,
      `"${l.details.book_barcode || '—'}"`,
      `"${l.details.book_shelf || '—'}"`,
      `"${l.details.request_created_at || '—'}"`,
      `"${l.details.request_approved_at || '—'}"`,
      `"${l.details.due_date || '—'}"`,
      `"${(l.details.summary || '').replace(/"/g, '""')}"`,
    ]);

    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `library_audit_logs_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Print Report
  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-6">
      {/* 1. Header & Role Transparency Notice */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs p-5 sm:p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0 border border-amber-500/20">
              <ClipboardList className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-xl font-black text-slate-900 dark:text-white tracking-tight">سجل العمليات والرقابة الشامل (Audit Logs)</h2>
                <span className="text-[11px] bg-emerald-50 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-300 font-bold px-2.5 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-700 flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  صلاحية الكادر الإداري (كشف كامل السجلات والعمليات)
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                سجل موثق ودقيق لكافة الحركات: الإعارة والفهرسة، صور الحسابات والملفات الشخصية، مجلة الفيصل، وإعدادات النظام والأمان.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={fetchLogs}
              disabled={isLoading}
              className="bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              title="تحديث السجلات"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              <span>تحديث</span>
            </button>

            <button
              onClick={handleExportCsv}
              className="bg-emerald-600 hover:bg-emerald-500 text-white px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-xs"
              title="تصدير السجل كملف Excel / CSV"
            >
              <Download className="w-3.5 h-3.5" />
              <span>تصدير Excel/CSV</span>
            </button>

            <button
              onClick={handlePrint}
              className="bg-slate-800 hover:bg-slate-700 dark:bg-slate-700 dark:hover:bg-slate-600 text-white px-3.5 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-xs"
              title="طباعة تقرير السجل"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>طباعة</span>
            </button>
          </div>
        </div>
      </div>

      {/* 2. KPI Stat Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400">إجمالي العمليات</span>
            <div className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center justify-center text-xs">
              <ClipboardList className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-black text-slate-900 dark:text-white">{stats.total}</div>
          <div className="text-[11px] text-slate-400 mt-0.5">عملية مسجلة وموثقة</div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400">الإعارة والطلبات</span>
            <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-900/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center text-xs">
              <ArrowLeftRight className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-black text-emerald-600 dark:text-emerald-400">{stats.circulation}</div>
          <div className="text-[11px] text-emerald-600/80 dark:text-emerald-400/80 mt-0.5">استعارة، إرجاع، واعتماد</div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400">الفهرسة والكتب</span>
            <div className="w-8 h-8 rounded-xl bg-sky-50 dark:bg-sky-900/40 text-sky-600 dark:text-sky-400 flex items-center justify-center text-xs">
              <BookOpen className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-black text-sky-600 dark:text-sky-400">{stats.books}</div>
          <div className="text-[11px] text-sky-600/80 dark:text-sky-400/80 mt-0.5">إدخال، حفظ، وتعديل</div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400">الحسابات والصور</span>
            <div className="w-8 h-8 rounded-xl bg-indigo-50 dark:bg-indigo-900/40 text-indigo-600 dark:text-indigo-400 flex items-center justify-center text-xs">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-black text-indigo-600 dark:text-indigo-400">{stats.users}</div>
          <div className="text-[11px] text-indigo-600/80 dark:text-indigo-400/80 mt-0.5">تسجيل، صور، وتعديل</div>
        </div>

        <div className="col-span-2 sm:col-span-1 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400">مجلة الفيصل</span>
            <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-900/40 text-blue-600 dark:text-blue-400 flex items-center justify-center text-xs">
              <Newspaper className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-black text-blue-600 dark:text-blue-400">{stats.magazines}</div>
          <div className="text-[11px] text-blue-600/80 dark:text-blue-400/80 mt-0.5">نشر، تمييز، وتحميل PDF</div>
        </div>
      </div>

      {/* 3. Filters & Search Toolbar */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 p-4 shadow-2xs space-y-3">
        <div className="flex flex-col md:flex-row gap-3">
          {/* Search bar */}
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ابحث باسم المستعير، المعير، عنوان الكتاب، الباركود، أو تفاصيل العملية..."
              className="w-full pl-9 pr-10 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 rounded-xl text-xs sm:text-sm focus:outline-hidden focus:ring-2 focus:ring-blue-500 focus:bg-white dark:focus:bg-slate-800 transition"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Date Filter Chips */}
          <div className="flex items-center gap-1 overflow-x-auto pb-1 md:pb-0 scrollbar-none text-xs">
            <span className="text-slate-400 font-bold ml-1 flex items-center gap-1">
              <Calendar className="w-3.5 h-3.5" />
              <span>الفترة:</span>
            </span>
            <button
              onClick={() => setDateFilter('all')}
              className={`px-3 py-1.5 rounded-lg font-bold transition cursor-pointer whitespace-nowrap ${
                dateFilter === 'all' ? 'bg-slate-800 dark:bg-blue-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              الكل
            </button>
            <button
              onClick={() => setDateFilter('today')}
              className={`px-3 py-1.5 rounded-lg font-bold transition cursor-pointer whitespace-nowrap ${
                dateFilter === 'today' ? 'bg-slate-800 dark:bg-blue-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              اليوم
            </button>
            <button
              onClick={() => setDateFilter('week')}
              className={`px-3 py-1.5 rounded-lg font-bold transition cursor-pointer whitespace-nowrap ${
                dateFilter === 'week' ? 'bg-slate-800 dark:bg-blue-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              آخر 7 أيام
            </button>
            <button
              onClick={() => setDateFilter('month')}
              className={`px-3 py-1.5 rounded-lg font-bold transition cursor-pointer whitespace-nowrap ${
                dateFilter === 'month' ? 'bg-slate-800 dark:bg-blue-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              آخر شهر
            </button>
          </div>
        </div>

        {/* Category Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pt-2 border-t border-slate-100 dark:border-slate-800 scrollbar-none text-xs font-bold">
          <button
            onClick={() => setCategoryFilter('all')}
            className={`px-3 py-1.5 rounded-xl transition cursor-pointer whitespace-nowrap ${
              categoryFilter === 'all'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            جميع العمليات ({logs.length})
          </button>
          <button
            onClick={() => setCategoryFilter('circulation')}
            className={`px-3 py-1.5 rounded-xl transition cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
              categoryFilter === 'circulation'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            <span>الإعارات والطلبات ({stats.circulation})</span>
          </button>
          <button
            onClick={() => setCategoryFilter('books')}
            className={`px-3 py-1.5 rounded-xl transition cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
              categoryFilter === 'books'
                ? 'bg-sky-600 text-white shadow-xs'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>الفهرسة والكتب ({stats.books})</span>
          </button>
          <button
            onClick={() => setCategoryFilter('users')}
            className={`px-3 py-1.5 rounded-xl transition cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
              categoryFilter === 'users'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>الحسابات والصور ({stats.users})</span>
          </button>
          <button
            onClick={() => setCategoryFilter('magazines')}
            className={`px-3 py-1.5 rounded-xl transition cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
              categoryFilter === 'magazines'
                ? 'bg-blue-700 text-white shadow-xs'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            <Newspaper className="w-3.5 h-3.5" />
            <span>مجلة الفيصل ({stats.magazines})</span>
          </button>
          <button
            onClick={() => setCategoryFilter('system')}
            className={`px-3 py-1.5 rounded-xl transition cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
              categoryFilter === 'system'
                ? 'bg-slate-800 dark:bg-slate-600 text-white shadow-xs'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            <Settings className="w-3.5 h-3.5" />
            <span>النظام والأمان ({stats.system})</span>
          </button>

          {/* Staff filter by actor role */}
          {(currentUser?.role === 'admin' || currentUser?.role === 'manager' || currentUser?.role === 'librarian') && (
            <div className="mr-auto flex items-center gap-1.5 shrink-0">
              <span className="text-[11px] text-slate-400 font-semibold">تصفية حسب المنفذ:</span>
              <select
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value as any)}
                className="bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-xs py-1 px-2 font-semibold text-slate-700 dark:text-slate-200 focus:outline-hidden"
              >
                <option value="all">كافة الأدوار</option>
                {currentUser?.role === 'admin' && (
                  <option value="admin">سلوك المشرف العام (Admin)</option>
                )}
                <option value="manager">سلوك مسؤول المكتبة (Manager)</option>
                <option value="librarian">سلوك موظف الإعارة (Librarian)</option>
                <option value="teacher">سلوك المعلمين (Teacher)</option>
                <option value="student">سلوك الطلاب (Student)</option>
              </select>
            </div>
          )}
        </div>
      </div>

      {/* 4. Logs List */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs overflow-hidden">
        <div className="p-4 bg-slate-50/70 dark:bg-slate-800/60 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-300">
          <span>نتائج السجلات المعروضة: ({filteredLogs.length} عملية)</span>
          <span className="text-[11px] text-slate-400 font-normal">مرتبة تنازلياً حسب الأحدث</span>
        </div>

        {fetchError && (
          <div className="m-4 p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs font-bold flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>{fetchError}</span>
            </div>
            <button
              type="button"
              onClick={fetchLogs}
              className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] cursor-pointer"
            >
              إعادة المحاولة
            </button>
          </div>
        )}

        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-16 space-y-3">
            <div className="w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
            <p className="text-xs font-bold text-slate-500 dark:text-slate-400">جاري قراءة وتجهيز سجلات العمليات والرقابة...</p>
          </div>
        ) : filteredLogs.length === 0 ? (
          <div className="text-center py-16 px-4">
            <div className="w-12 h-12 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center mx-auto mb-3">
              <ClipboardList className="w-6 h-6" />
            </div>
            <h4 className="text-sm font-bold text-slate-700 dark:text-slate-200">لا توجد عمليات تطابق معايير البحث المحددة</h4>
            <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
              جرب تغيير عبارة البحث، إلغاء فلاتر التصفية، أو الضغط على زر التحديث.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {filteredLogs.slice(0, visibleLogsCount).map((log) => {
              const badge = getActionBadge(log.action_type, log);
              const BadgeIcon = badge.icon;
              const roleBadge = getRoleBadgeLabel(log.actor_role);
              const extra = log.details?.extra || {};
              const changedTags: string[] = Array.isArray(extra.changed_labels)
                ? extra.changed_labels
                : Array.isArray(extra.changed_fields)
                ? extra.changed_fields
                : [];
              const isCirculationAction = [
                'borrow_request_created',
                'borrow_request_approved',
                'borrow_request_rejected',
                'book_borrowed',
                'book_returned',
                'loan_renewed',
              ].includes(log.action_type);
              const isMagazineAction = log.action_type.startsWith('magazine_');

              return (
                <div
                  key={log.id}
                  className="p-4 sm:p-5 hover:bg-slate-50/80 dark:hover:bg-slate-800/50 transition flex flex-col md:flex-row md:items-start justify-between gap-4"
                >
                  <div className="space-y-2.5 flex-1 min-w-0">
                    {/* Top line: Action badge, time, actor */}
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold border ${badge.bgColor}`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${badge.dotColor}`}></span>
                        <BadgeIcon className="w-3.5 h-3.5" />
                        <span>{badge.label}</span>
                      </span>

                      <span className="text-[11px] font-bold text-slate-400 flex items-center gap-1">
                        <Clock className="w-3 h-3 text-slate-400" />
                        <span title={log.timestamp}>{formatDateTime(log.timestamp)}</span>
                        {getRelativeTime(log.timestamp) && (
                          <span className="text-slate-500 dark:text-slate-300 font-semibold bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded text-[10px]">
                            {getRelativeTime(log.timestamp)}
                          </span>
                        )}
                      </span>

                      {/* Actor Badge */}
                      <span
                        className={`text-[11px] px-2 py-0.5 rounded-full border font-bold flex items-center gap-1 ${roleBadge.style}`}
                        title={`المنفذ: ${log.actor_name || 'النظام'}`}
                      >
                        <User className="w-3 h-3" />
                        <span>المنفذ: <strong>{log.actor_name || 'النظام'}</strong></span>
                        <span className="opacity-75">({roleBadge.text})</span>
                      </span>

                      <span className="text-[10px] text-slate-400 font-mono">#{log.id}</span>
                    </div>

                    {/* Summary text */}
                    <p className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 leading-relaxed">
                      {log.details.summary}
                    </p>

                    {/* Rich Data Highlight for Circulation/Loan/Request (User requested all details) */}
                    {isCirculationAction && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 bg-slate-50 dark:bg-slate-800/70 p-3 rounded-xl border border-slate-200/60 dark:border-slate-700/70 text-xs">
                        {/* Borrower Information */}
                        {log.details.borrower_name && (
                          <div className="space-y-0.5">
                            <span className="text-[10px] font-bold text-slate-400 block">👤 المستعير:</span>
                            <div className="font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1 truncate">
                              <span>{log.details.borrower_name}</span>
                              {log.details.borrower_role && (
                                <span className="text-[10px] text-slate-500 dark:text-slate-400 font-normal">
                                  ({log.details.borrower_role})
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-2">
                              {log.details.borrower_grade && <span>{log.details.borrower_grade}</span>}
                              {log.details.borrower_phone && (
                                <span className="font-mono text-[10px] bg-white dark:bg-slate-900 px-1 rounded border border-slate-200 dark:border-slate-700">
                                  {log.details.borrower_phone}
                                </span>
                              )}
                            </div>
                          </div>
                        )}

                        {/* Lender Information */}
                        {log.details.lender_name && (
                          <div className="space-y-0.5">
                            <span className="text-[10px] font-bold text-slate-400 block">👔 المعير / المنفذ:</span>
                            <div className="font-bold text-slate-800 dark:text-slate-100 truncate">
                              {log.details.lender_name}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">
                              {log.details.lender_role === 'admin'
                                ? 'مشرف عام'
                                : log.details.lender_role === 'manager'
                                ? 'مسؤول المكتبة'
                                : 'أمين / موظف إعارة'}
                            </div>
                          </div>
                        )}

                        {/* Book Information */}
                        {log.details.book_title && (
                          <div className="space-y-0.5 sm:col-span-2 lg:col-span-1">
                            <span className="text-[10px] font-bold text-slate-400 block">📖 الكتاب المعار / المطلوب:</span>
                            <div className="font-bold text-blue-900 dark:text-blue-300 truncate" title={log.details.book_title}>
                              {log.details.book_title}
                            </div>
                            <div className="text-[10px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 font-mono">
                              <span>باركود: {log.details.book_barcode || '—'}</span>
                              {log.details.book_shelf && (
                                <span className="bg-white dark:bg-slate-900 px-1 rounded border border-slate-200 dark:border-slate-700 font-sans">
                                  {log.details.book_shelf}
                                </span>
                              )}
                            </div>
                          </div>
                        )}

                        {/* Timeline: Request date vs Approval date */}
                        {(log.details.request_created_at || log.details.request_approved_at || log.details.due_date) && (
                          <div className="sm:col-span-2 lg:col-span-3 pt-2 mt-1 border-t border-slate-200/60 dark:border-slate-700/70 flex items-center gap-3 sm:gap-6 flex-wrap text-[11px]">
                            {log.details.request_created_at && (
                              <div className="flex items-center gap-1 text-slate-600 dark:text-slate-300">
                                <Clock className="w-3.5 h-3.5 text-blue-500 dark:text-blue-400" />
                                <span>تاريخ إنشاء طلب الاستعارة:</span>
                                <strong className="font-mono">{formatDateTime(log.details.request_created_at)}</strong>
                              </div>
                            )}

                            {log.details.request_approved_at && (
                              <div className="flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                                <span>تاريخ قبول واعتماد الطلب:</span>
                                <strong className="font-mono">{formatDateTime(log.details.request_approved_at)}</strong>
                              </div>
                            )}

                            {log.details.due_date && (
                              <div className="flex items-center gap-1 text-purple-700 dark:text-purple-400">
                                <Calendar className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                                <span>تاريخ الاستحقاق:</span>
                                <strong className="font-mono">{log.details.due_date}</strong>
                                {log.details.loan_days && (
                                  <span className="text-[10px] text-slate-400">({log.details.loan_days} يوم)</span>
                                )}
                              </div>
                            )}

                            {log.details.return_date && (
                              <div className="flex items-center gap-1 text-teal-700 dark:text-teal-400">
                                <BookmarkCheck className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                                <span>تاريخ الإرجاع:</span>
                                <strong className="font-mono">{log.details.return_date}</strong>
                              </div>
                            )}

                            {log.details.rejection_reason && (
                              <div className="flex items-center gap-1 text-rose-700 dark:text-rose-400 w-full">
                                <XCircle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                                <span>سبب الرفض:</span>
                                <span className="font-semibold">{log.details.rejection_reason}</span>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Rich Metadata Chips for Avatars, Profiles, Magazines, Quotes, Settings, Saved Books & System */}
                    {!isCirculationAction && (changedTags.length > 0 || isMagazineAction || extra.avatar_action || extra.device_id || log.details.book_title || extra.securityEvent || extra.quote_id || extra.archived_by || extra.archive_reason || extra.has_image) && (
                      <div className="flex flex-wrap items-center gap-2 bg-slate-50/90 dark:bg-slate-800/60 px-3 py-2 rounded-xl border border-slate-200/60 dark:border-slate-700/70 text-[11px]">
                        {log.details.book_title && (
                          <span className="inline-flex items-center gap-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-2 py-0.5 rounded-lg font-bold text-slate-700 dark:text-slate-200">
                            <BookOpen className="w-3 h-3 text-sky-500" />
                            <span>{log.details.book_title}</span>
                            {log.details.book_barcode && <span className="font-mono text-[10px] text-slate-400">({log.details.book_barcode})</span>}
                          </span>
                        )}

                        {extra.quote_id && (
                          <span className="inline-flex items-center gap-1 bg-emerald-50 dark:bg-emerald-900/30 border border-emerald-200 dark:border-emerald-800 px-2 py-0.5 rounded-lg font-bold text-emerald-800 dark:text-emerald-300 tabular-nums">
                            <Quote className="w-3 h-3" />
                            <span>اقتباس #{extra.quote_id}</span>
                          </span>
                        )}

                        {extra.submitted_by_name && (
                          <span className="inline-flex items-center gap-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-2 py-0.5 rounded-lg font-semibold text-slate-700 dark:text-slate-200">
                            <User className="w-3 h-3 text-slate-400" />
                            <span>مرسل الاقتباس: {extra.submitted_by_name}</span>
                          </span>
                        )}

                        {extra.quote_category && (
                          <span className="inline-flex items-center gap-1 bg-indigo-50 dark:bg-indigo-900/30 border border-indigo-200 dark:border-indigo-800 px-2 py-0.5 rounded-lg font-bold text-indigo-800 dark:text-indigo-300">
                            <Tag className="w-3 h-3" />
                            <span>{extra.quote_category}</span>
                          </span>
                        )}

                        {extra.page_number && (
                          <span className="inline-flex items-center gap-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-2 py-0.5 rounded-lg font-semibold text-slate-600 dark:text-slate-300 tabular-nums">
                            <span>صفحة {extra.page_number}</span>
                          </span>
                        )}

                        {extra.has_image && (
                          <span className="inline-flex items-center gap-1 bg-sky-50 dark:bg-sky-900/30 border border-sky-200 dark:border-sky-800 px-2 py-0.5 rounded-lg font-bold text-sky-800 dark:text-sky-300">
                            <ImageIcon className="w-3 h-3" />
                            <span>مرفق صورة</span>
                          </span>
                        )}

                        {extra.archived_by && (
                          <span className="inline-flex items-center gap-1 bg-amber-50 dark:bg-amber-900/30 border border-amber-200 dark:border-amber-800 px-2 py-0.5 rounded-lg font-bold text-amber-800 dark:text-amber-300">
                            <Archive className="w-3 h-3" />
                            <span>أُرشف بواسطة: {extra.archived_by}</span>
                            {extra.archived_at && <span className="opacity-75">· {formatDateTime(extra.archived_at)}</span>}
                          </span>
                        )}

                        {extra.archive_reason && (
                          <span className="inline-flex items-center gap-1 bg-amber-50/80 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 px-2 py-0.5 rounded-lg font-semibold text-amber-900 dark:text-amber-200">
                            <span>سبب الأرشفة: {extra.archive_reason}</span>
                          </span>
                        )}

                        {isMagazineAction && extra.issue_number && (
                          <span className="inline-flex items-center gap-1 bg-blue-50 dark:bg-blue-900/30 border border-blue-200 dark:border-blue-800 px-2 py-0.5 rounded-lg font-bold text-blue-800 dark:text-blue-300">
                            <Newspaper className="w-3 h-3" />
                            <span>الإصدار {extra.issue_number}</span>
                            {extra.issue_date && <span className="opacity-75">· {extra.issue_date}</span>}
                            {extra.hijri_date && <span className="opacity-75">· {extra.hijri_date}</span>}
                          </span>
                        )}

                        {isMagazineAction && extra.topic && (
                          <span className="inline-flex items-center gap-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-2 py-0.5 rounded-lg font-semibold text-slate-600 dark:text-slate-300">
                            <span>المحور: {extra.topic}</span>
                          </span>
                        )}

                        {extra.avatar_action && (
                          <span className="inline-flex items-center gap-1 bg-fuchsia-50 dark:bg-fuchsia-900/30 border border-fuchsia-200 dark:border-fuchsia-800 px-2 py-0.5 rounded-lg font-bold text-fuchsia-800 dark:text-fuchsia-300">
                            <Camera className="w-3 h-3" />
                            <span>
                              {extra.avatar_action === 'removed'
                                ? 'تمت إزالة الصورة'
                                : extra.avatar_source === 'uploaded_image'
                                ? 'صورة مرفوعة من الجهاز'
                                : 'رابط صورة خارجي'}
                            </span>
                            {extra.self_service && <span className="opacity-75">(تعديل ذاتي)</span>}
                          </span>
                        )}

                        {extra.device_id && (
                          <span className="inline-flex items-center gap-1 bg-amber-50 dark:bg-amber-900/30 border border-amber-200 dark:border-amber-800 px-2 py-0.5 rounded-lg font-mono font-bold text-amber-800 dark:text-amber-300">
                            <Monitor className="w-3 h-3" />
                            <span>الجهاز: {extra.device_id}</span>
                          </span>
                        )}

                        {changedTags.map((tag, idx) => (
                          <span
                            key={`${tag}-${idx}`}
                            className="inline-flex items-center bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-2 py-0.5 rounded-lg font-semibold text-slate-700 dark:text-slate-300"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Actions column */}
                  <div className="flex items-center md:flex-col justify-end gap-2 shrink-0">
                    <button
                      onClick={() => setSelectedLog(log)}
                      className="bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-2xs whitespace-nowrap"
                    >
                      <Eye className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                      <span>عرض كامل التفاصيل</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {visibleLogsCount < filteredLogs.length && (
          <div className="p-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 flex flex-col items-center gap-2">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              عرض <strong className="text-slate-800 dark:text-white">{Math.min(visibleLogsCount, filteredLogs.length)}</strong> من أصل{' '}
              <strong className="text-slate-800 dark:text-white">{filteredLogs.length}</strong> سجل
            </p>
            <button
              type="button"
              onClick={() => setVisibleLogsCount((prev) => prev + LOGS_PAGE_SIZE)}
              className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold px-5 py-2 rounded-xl shadow-xs transition cursor-pointer"
            >
              عرض {Math.min(LOGS_PAGE_SIZE, filteredLogs.length - visibleLogsCount)} سجل إضافي
            </button>
          </div>
        )}
      </div>

      {/* 5. Detailed Modal for a single log */}
      {selectedLog && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 dark:bg-slate-950/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white dark:bg-slate-900 w-full max-w-2xl rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden max-h-[92dvh] flex flex-col animate-in slide-in-from-bottom sm:slide-in-from-bottom-0 sm:zoom-in-95 duration-200">
            <div className="sm:hidden flex justify-center pt-2.5 pb-1 bg-slate-900 dark:bg-slate-950 shrink-0">
              <span className="w-10 h-1.5 rounded-full bg-slate-700" />
            </div>
            {/* Modal Header */}
            <div className="px-4 py-3.5 sm:p-6 bg-slate-900 dark:bg-slate-950 text-white flex items-center justify-between border-b border-slate-800 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-blue-600 flex items-center justify-center text-white shrink-0">
                  <ClipboardList className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm sm:text-lg font-bold truncate">بطاقة العملية والرقابة التفصيلية</h3>
                  <p className="text-[11px] sm:text-xs text-slate-400 font-mono truncate">معرف السجل: {selectedLog.id}</p>
                </div>
              </div>
              <button
                onClick={() => setSelectedLog(null)}
                className="text-slate-400 hover:text-white w-10 h-10 sm:w-8 sm:h-8 flex items-center justify-center rounded-full hover:bg-slate-800 transition cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-4 sm:p-6 space-y-5 flex-1 overflow-y-auto overscroll-contain text-xs sm:text-sm">
              {/* Action summary header */}
              <div className="bg-blue-50/70 dark:bg-blue-950/40 p-4 rounded-2xl border border-blue-200/80 dark:border-blue-800/60">
                <div className="flex items-center justify-between gap-2 mb-2 flex-wrap">
                  <span className="font-black text-blue-900 dark:text-blue-200 text-sm">
                    {getActionBadge(selectedLog.action_type, selectedLog).label}
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400 font-bold">
                    {formatDateTime(selectedLog.timestamp)}
                  </span>
                </div>
                <p className="text-slate-700 dark:text-slate-200 leading-relaxed font-semibold">
                  {selectedLog.details.summary}
                </p>
              </div>

              {/* Data Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Performer / Actor */}
                <div className="bg-slate-50 dark:bg-slate-800/70 p-3.5 rounded-xl border border-slate-200/80 dark:border-slate-700/70 space-y-1">
                  <span className="text-[11px] font-bold text-slate-400 block">المنفذ / المعير:</span>
                  <div className="font-black text-slate-800 dark:text-white text-sm">{selectedLog.actor_name || 'النظام'}</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    الرتبة: <strong>{getRoleBadgeLabel(selectedLog.actor_role).text}</strong>
                  </div>
                  {selectedLog.actor_identifier && (
                    <div className="text-[11px] text-slate-400 font-mono">
                      المعرف: {selectedLog.actor_identifier}
                    </div>
                  )}
                </div>

                {/* Borrower / Patron / Target */}
                <div className="bg-slate-50 dark:bg-slate-800/70 p-3.5 rounded-xl border border-slate-200/80 dark:border-slate-700/70 space-y-1">
                  <span className="text-[11px] font-bold text-slate-400 block">
                    {selectedLog.details.borrower_name ? 'المستعير / الحساب المعني:' : 'العنصر / الهدف المعني:'}
                  </span>
                  <div className="font-black text-slate-800 dark:text-white text-sm">
                    {selectedLog.details.borrower_name || selectedLog.target_title || 'غير محدد في هذه العملية'}
                  </div>
                  {selectedLog.details.borrower_role && (
                    <div className="text-xs text-sky-700 dark:text-sky-300 font-semibold">الصفة: {selectedLog.details.borrower_role}</div>
                  )}
                  {selectedLog.details.borrower_grade && (!selectedLog.details.borrower_role || selectedLog.details.borrower_role === 'طالب') && (
                    <div className="text-xs text-slate-600 dark:text-slate-300">الصف: {selectedLog.details.borrower_grade}</div>
                  )}
                  {selectedLog.details.borrower_id && (
                    <div className="text-xs text-slate-600 dark:text-slate-300 font-mono">السجل المدني: {selectedLog.details.borrower_id}</div>
                  )}
                  {selectedLog.details.borrower_phone && (
                    <div className="text-xs text-slate-600 dark:text-slate-300 font-mono">رقم الجوال: {selectedLog.details.borrower_phone}</div>
                  )}
                </div>

                {/* Book Details (only when relevant) */}
                {(selectedLog.details.book_title || selectedLog.details.book_barcode) && (
                  <div className="bg-slate-50 dark:bg-slate-800/70 p-3.5 rounded-xl border border-slate-200/80 dark:border-slate-700/70 space-y-1 sm:col-span-2">
                    <span className="text-[11px] font-bold text-slate-400 block">الكتاب المعني:</span>
                    <div className="font-black text-slate-800 dark:text-white text-sm">
                      {selectedLog.details.book_title || '—'}
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1 text-xs text-slate-600 dark:text-slate-300">
                      <div>الباركود: <strong className="font-mono">{selectedLog.details.book_barcode || '—'}</strong></div>
                      <div>موقع الرف: <strong>{selectedLog.details.book_shelf || '—'}</strong></div>
                      <div>القسم: <strong>{selectedLog.details.book_category || '—'}</strong></div>
                    </div>
                  </div>
                )}

                {/* Extra Changes / Magazine / Security Metadata */}
                {selectedLog.details.extra && Object.keys(selectedLog.details.extra).length > 0 && (
                  <div className="bg-slate-50 dark:bg-slate-800/70 p-3.5 rounded-xl border border-slate-200/80 dark:border-slate-700/70 space-y-2 sm:col-span-2">
                    <span className="text-[11px] font-bold text-slate-400 block">تفاصيل التغييرات والبيانات الإضافية:</span>
                    <div className="flex flex-wrap gap-1.5 text-xs">
                      {Array.isArray(selectedLog.details.extra.changed_fields) &&
                        selectedLog.details.extra.changed_fields.map((f: string, idx: number) => (
                          <span key={`cf-${idx}`} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-2.5 py-1 rounded-lg font-semibold text-slate-700 dark:text-slate-200">
                            {f}
                          </span>
                        ))}
                      {Array.isArray(selectedLog.details.extra.changed_labels) &&
                        selectedLog.details.extra.changed_labels.map((l: string, idx: number) => (
                          <span key={`cl-${idx}`} className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-2.5 py-1 rounded-lg font-semibold text-slate-700 dark:text-slate-200">
                            {l}
                          </span>
                        ))}
                      {selectedLog.details.extra.quote_id && (
                        <span className="bg-emerald-50 dark:bg-emerald-900/30 border border-emerald-200 dark:border-emerald-800 px-2.5 py-1 rounded-lg font-bold text-emerald-800 dark:text-emerald-300 tabular-nums">
                          رقم الاقتباس: #{selectedLog.details.extra.quote_id}
                        </span>
                      )}
                      {selectedLog.details.extra.submitted_by_name && (
                        <span className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-2.5 py-1 rounded-lg font-semibold text-slate-700 dark:text-slate-200">
                          مرسل الاقتباس: {selectedLog.details.extra.submitted_by_name}
                        </span>
                      )}
                      {selectedLog.details.extra.quote_category && (
                        <span className="bg-indigo-50 dark:bg-indigo-900/30 border border-indigo-200 dark:border-indigo-800 px-2.5 py-1 rounded-lg font-bold text-indigo-800 dark:text-indigo-300">
                          تصنيف الاقتباس: {selectedLog.details.extra.quote_category}
                        </span>
                      )}
                      {selectedLog.details.extra.page_number && (
                        <span className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-2.5 py-1 rounded-lg font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
                          الصفحة: {selectedLog.details.extra.page_number}
                        </span>
                      )}
                      {selectedLog.details.extra.has_image && (
                        <span className="bg-sky-50 dark:bg-sky-900/30 border border-sky-200 dark:border-sky-800 px-2.5 py-1 rounded-lg font-bold text-sky-800 dark:text-sky-300">
                          يحتوي على صورة مرفقة
                        </span>
                      )}
                      {selectedLog.details.extra.issue_number && (
                        <span className="bg-blue-50 dark:bg-blue-900/30 border border-blue-200 dark:border-blue-800 px-2.5 py-1 rounded-lg font-bold text-blue-800 dark:text-blue-300">
                          الإصدار: {selectedLog.details.extra.issue_number}
                        </span>
                      )}
                      {selectedLog.details.extra.issue_date && (
                        <span className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-2.5 py-1 rounded-lg font-semibold text-slate-700 dark:text-slate-200">
                          تاريخ الإصدار: {selectedLog.details.extra.issue_date}
                        </span>
                      )}
                      {selectedLog.details.extra.hijri_date && (
                        <span className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-2.5 py-1 rounded-lg font-semibold text-slate-700 dark:text-slate-200">
                          الهجري: {selectedLog.details.extra.hijri_date}
                        </span>
                      )}
                      {selectedLog.details.extra.avatar_action && (
                        <span className="bg-fuchsia-50 dark:bg-fuchsia-900/30 border border-fuchsia-200 dark:border-fuchsia-800 px-2.5 py-1 rounded-lg font-bold text-fuchsia-800 dark:text-fuchsia-300">
                          إجراء الصورة: {selectedLog.details.extra.avatar_action === 'removed' ? 'إزالة الصورة' : selectedLog.details.extra.avatar_action === 'added' ? 'إضافة صورة' : 'تحديث الصورة'}
                        </span>
                      )}
                      {selectedLog.details.extra.device_id && (
                        <span className="bg-amber-50 dark:bg-amber-900/30 border border-amber-200 dark:border-amber-800 px-2.5 py-1 rounded-lg font-mono font-bold text-amber-800 dark:text-amber-300">
                          معرف الجهاز: {selectedLog.details.extra.device_id}
                        </span>
                      )}
                    </div>

                    {(selectedLog.details.extra.archived_by ||
                      selectedLog.details.extra.archived_at ||
                      selectedLog.details.extra.archive_reason) && (
                      <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/70 rounded-xl p-3 space-y-1 text-xs">
                        <div className="font-extrabold text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
                          <Archive className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                          <span>تفاصيل أرشفة الاقتباس</span>
                        </div>
                        {selectedLog.details.extra.archived_by && (
                          <div className="text-amber-900 dark:text-amber-100">
                            <span className="text-amber-700 dark:text-amber-400">أُرشف بواسطة: </span>
                            <strong>{selectedLog.details.extra.archived_by}</strong>
                          </div>
                        )}
                        {selectedLog.details.extra.archived_at && (
                          <div className="text-amber-900 dark:text-amber-100 tabular-nums">
                            <span className="text-amber-700 dark:text-amber-400">وقت الأرشفة: </span>
                            <strong>{formatDateTime(selectedLog.details.extra.archived_at)}</strong>
                          </div>
                        )}
                        {selectedLog.details.extra.archive_reason && (
                          <div className="text-amber-900 dark:text-amber-100">
                            <span className="text-amber-700 dark:text-amber-400">سبب الأرشفة: </span>
                            <span className="font-semibold">{selectedLog.details.extra.archive_reason}</span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Timeline info */}
                {(selectedLog.details.request_created_at || selectedLog.details.request_approved_at || selectedLog.details.due_date) && (
                  <div className="bg-slate-50 dark:bg-slate-800/70 p-3.5 rounded-xl border border-slate-200/80 dark:border-slate-700/70 space-y-2 sm:col-span-2">
                    <span className="text-[11px] font-bold text-slate-400 block">الجدول الزمني للإعارة والطلب:</span>
                    <div className="space-y-1.5 text-xs">
                      {selectedLog.details.request_created_at && (
                        <div className="flex items-center justify-between">
                          <span className="text-slate-500 dark:text-slate-400">متى أُنشئ طلب الاستعارة:</span>
                          <strong className="font-mono text-slate-800 dark:text-slate-100">{formatDateTime(selectedLog.details.request_created_at)}</strong>
                        </div>
                      )}
                      {selectedLog.details.request_approved_at && (
                        <div className="flex items-center justify-between text-emerald-700 dark:text-emerald-400">
                          <span>متى تم قبول واعتماد الطلب:</span>
                          <strong className="font-mono">{formatDateTime(selectedLog.details.request_approved_at)}</strong>
                        </div>
                      )}
                      {selectedLog.details.loan_days && (
                        <div className="flex items-center justify-between">
                          <span className="text-slate-500 dark:text-slate-400">مدة الإعارة المعتمدة:</span>
                          <strong className="text-slate-800 dark:text-slate-100">{selectedLog.details.loan_days} يوماً</strong>
                        </div>
                      )}
                      {selectedLog.details.due_date && (
                        <div className="flex items-center justify-between text-purple-700 dark:text-purple-400">
                          <span>تاريخ الاستحقاق المحدد:</span>
                          <strong className="font-mono">{selectedLog.details.due_date}</strong>
                        </div>
                      )}
                      {selectedLog.details.return_date && (
                        <div className="flex items-center justify-between text-teal-700 dark:text-teal-400">
                          <span>تاريخ الإرجاع الفعلي:</span>
                          <strong className="font-mono">{selectedLog.details.return_date}</strong>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Raw JSON Audit Trace */}
              <div className="space-y-1.5">
                <span className="text-[11px] font-bold text-slate-400 block font-mono">
                  البصمة الرقمية للعملية (Audit Payload):
                </span>
                <pre className="bg-slate-900 dark:bg-slate-950 text-emerald-400 p-3.5 rounded-xl text-[11px] font-mono overflow-x-auto max-h-40 leading-relaxed border border-slate-800" dir="ltr">
                  {JSON.stringify(selectedLog, null, 2)}
                </pre>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-4 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0 safe-bottom">
              <span className="text-[11px] text-slate-400">سجل غير قابل للتعديل لضمان الأمان والنزاهة</span>
              <button
                onClick={() => setSelectedLog(null)}
                className="bg-slate-800 hover:bg-slate-700 dark:bg-slate-700 dark:hover:bg-slate-600 text-white px-5 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer min-h-[42px] sm:min-h-0"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
