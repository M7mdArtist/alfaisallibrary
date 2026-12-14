import React, { useState, useMemo, useEffect } from 'react';
import {
  Users,
  UserCheck,
  UserX,
  Search,
  PlusCircle,
  History,
  Phone,
  Mail,
  Shield,
  ShieldCheck,
  BookCheck,
  GraduationCap,
  Briefcase,
  Lock,
  User as UserIcon,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  X,
  Sparkles,
  Edit2,
  SlidersHorizontal,
  RotateCcw,
  Filter,
  Trash2,
  BookOpen
} from 'lucide-react';
import { User as UserType, BorrowRecord, UserRole } from '../types';
import { matchesArabic } from '../utils/arabicSearch';
import { getStoredAuthHeaders } from '../utils/authInterceptor';
import { isTeacherAccount, getUserRoleLabel } from '../utils/userRoles';
import { UserAvatar } from './UserAvatar';
import { processAvatarFile } from '../utils/avatar';

interface PatronsModuleProps {
  patrons: any[];
  onOpenRegister?: () => void;
  onToggleStatus: (patronId: number, status: 'active' | 'suspended') => Promise<void>;
  onDeletePatron?: (patronId: number) => Promise<{ success: boolean; message?: string; error?: string }>;
  currentUser: UserType | null;
  onRefreshPatrons?: () => Promise<void>;
  readingGroupName?: string;
}

export const PatronsModule: React.FC<PatronsModuleProps> = ({
  patrons,
  onToggleStatus,
  onDeletePatron,
  currentUser,
  onRefreshPatrons,
  readingGroupName = 'مجموعة القراءة',
}) => {
  const isAdmin = currentUser?.role === 'admin';
  const isManager = currentUser?.role === 'manager';
  const isLibrarian = currentUser?.role === 'librarian';

  // Strict Visibility & Stealth Isolation:
  // Admin accounts are ONLY visible to administrators (role === 'admin').
  // Managers, librarians, and staff NEVER see admin accounts in the list or counts.
  const visiblePatrons = useMemo(() => {
    if (isAdmin) return patrons;
    return patrons.filter((p) => p.role !== 'admin');
  }, [patrons, isAdmin]);

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | 'staff' | 'search_only' | 'reading_group' | UserRole>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'suspended'>('all');
  const [patronHistoryModal, setPatronHistoryModal] = useState<any | null>(null);
  const [patronLoans, setPatronLoans] = useState<BorrowRecord[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  // Advanced Search State (خانة البحث المتقدم للإداريين والمستعيرين)
  const [showAdvancedSearch, setShowAdvancedSearch] = useState(false);
  const [advFullName, setAdvFullName] = useState('');
  const [advUsername, setAdvUsername] = useState('');
  const [advRole, setAdvRole] = useState<'all' | 'staff' | 'search_only' | 'reading_group' | UserRole>('all');
  const [advCivilId, setAdvCivilId] = useState('');
  const [advPhone, setAdvPhone] = useState('');
  const [advGradeSection, setAdvGradeSection] = useState('');
  const [advStatus, setAdvStatus] = useState<'all' | 'active' | 'suspended'>('all');
  const [advOverdueOnly, setAdvOverdueOnly] = useState(false);
  const [advLoginEnabledOnly, setAdvLoginEnabledOnly] = useState<'all' | 'enabled' | 'disabled'>('all');

  // Add User Modal State
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [newFullName, setNewFullName] = useState('');
  const [newUsername, setNewUsername] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newIdOrBarcode, setNewIdOrBarcode] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('student');
  const [newGrade, setNewGrade] = useState<'1' | '2' | '3'>('1');
  const [newSection, setNewSection] = useState<'1' | '2' | '3' | '4' | '5' | '6'>('1');
  const [newGradeSection, setNewGradeSection] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newIsSearchOnly, setNewIsSearchOnly] = useState(false);
  const [newIsTeacher, setNewIsTeacher] = useState(false);
  const [newIsReadingGroup, setNewIsReadingGroup] = useState(false);
  const [isSubmittingNewUser, setIsSubmittingNewUser] = useState(false);
  const [addUserError, setAddUserError] = useState<string | null>(null);
  const [addUserSuccess, setAddUserSuccess] = useState<string | null>(null);

  // Edit Patron Modal State
  const [editingPatron, setEditingPatron] = useState<any | null>(null);
  const [editFullName, setEditFullName] = useState('');
  const [editUsername, setEditUsername] = useState('');
  const [editPassword, setEditPassword] = useState('');
  const [editStudentId, setEditStudentId] = useState('');
  const [editRole, setEditRole] = useState<UserRole>('student');
  const [editGrade, setEditGrade] = useState<'1' | '2' | '3'>('1');
  const [editSection, setEditSection] = useState<'1' | '2' | '3' | '4' | '5' | '6'>('1');
  const [editGradeSection, setEditGradeSection] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editStatus, setEditStatus] = useState<'active' | 'suspended'>('active');
  const [editLoginEnabled, setEditLoginEnabled] = useState<boolean>(true);
  const [editIsSearchOnly, setEditIsSearchOnly] = useState<boolean>(false);
  const [editIsTeacher, setEditIsTeacher] = useState<boolean>(false);
  const [editIsReadingGroup, setEditIsReadingGroup] = useState<boolean>(false);
  const [editMaxBorrowLimit, setEditMaxBorrowLimit] = useState(3);
  const [editAvatarUrl, setEditAvatarUrl] = useState('');
  const [isSubmittingEdit, setIsSubmittingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [editSuccess, setEditSuccess] = useState<string | null>(null);

  // Quick Action feedback
  const [searchOnlyLoadingId, setSearchOnlyLoadingId] = useState<number | null>(null);
  const [readingGroupLoadingId, setReadingGroupLoadingId] = useState<number | null>(null);
  const [actionNotice, setActionNotice] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  // Permanent Delete Confirmation State (Super Admin Only)
  const [deleteConfirmPatron, setDeleteConfirmPatron] = useState<any | null>(null);
  const [isDeletingPatron, setIsDeletingPatron] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const handleConfirmDeletePatron = async () => {
    if (!deleteConfirmPatron || !onDeletePatron || !isAdmin) return;
    setIsDeletingPatron(true);
    setDeleteError(null);
    try {
      const result = await onDeletePatron(deleteConfirmPatron.id);
      if (!result.success) {
        setDeleteError(result.error || 'تعذر حذف الحساب');
        return;
      }
      const deletedName = deleteConfirmPatron.full_name || deleteConfirmPatron.username;
      setDeleteConfirmPatron(null);
      setActionNotice({
        text: result.message || `تم حذف حساب "${deletedName}" نهائياً من النظام.`,
        type: 'success',
      });
      setTimeout(() => setActionNotice(null), 5000);
    } catch (err: any) {
      setDeleteError(err?.message || 'حدث خطأ غير متوقع أثناء الحذف');
    } finally {
      setIsDeletingPatron(false);
    }
  };

  // Quick toggle Search-Only designation (Authorized for Admin and Manager)
  const handleToggleSearchOnly = async (patronId: number, enable: boolean) => {
    if (!isAdmin && !isManager) {
      alert('غير مصرح: فقط المشرف العام ومسؤول المكتبة يملكان صلاحية تحديد أو إلغاء حساب البحث فقط.');
      return;
    }
    setSearchOnlyLoadingId(patronId);
    try {
      const res = await fetch(`/api/patrons/${patronId}/search-only`, {
        method: 'PUT',
        headers: {
          ...getStoredAuthHeaders(),
          'Content-Type': 'application/json',
          'x-caller-role': currentUser?.role || 'admin',
          'x-caller-name': encodeURIComponent(currentUser?.full_name || currentUser?.username || 'الإدارة'),
          'x-caller-id': String(currentUser?.id || 0),
          'x-caller-username': encodeURIComponent(currentUser?.username || ''),
        },
        body: JSON.stringify({ is_search_only: enable })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'فشلت العملية');
      }
      setActionNotice({
        text: enable
          ? 'تم تحديد الحساب كـ (حساب خاص بالبحث فقط) بنجاح! سيتمكن من البحث في الفهرس فقط دون إمكانية طلب أو تسجيل إعارات.'
          : 'تم إلغاء وضع البحث فقط وإعادة الحساب لوضع الاستعارة الطبيعي بنجاح.',
        type: 'success'
      });
      if (onRefreshPatrons) {
        await onRefreshPatrons();
      }
      setTimeout(() => setActionNotice(null), 4500);
    } catch (err: any) {
      setActionNotice({ text: err.message || 'حدث خطأ أثناء تغيير الإعداد', type: 'error' });
      setTimeout(() => setActionNotice(null), 4500);
    } finally {
      setSearchOnlyLoadingId(null);
    }
  };

  // Quick toggle Reading Group membership (Authorized for Supervisors & Librarians)
  const handleToggleReadingGroup = async (patronId: number, enable: boolean) => {
    if (!isAdmin && !isManager && !isLibrarian) return;
    setReadingGroupLoadingId(patronId);
    try {
      const res = await fetch(`/api/patrons/${patronId}/reading-group`, {
        method: 'PUT',
        headers: {
          ...getStoredAuthHeaders(),
          'Content-Type': 'application/json',
          'x-caller-role': currentUser?.role || '',
          'x-caller-name': encodeURIComponent(currentUser?.full_name || currentUser?.username || ''),
          'x-caller-id': String(currentUser?.id || ''),
          'x-caller-username': encodeURIComponent(currentUser?.username || ''),
        },
        body: JSON.stringify({ is_reading_group: enable }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        throw new Error(data.error || `تعذر تحديث عضوية ${readingGroupName}`);
      }
      setActionNotice({
        text: data.message || (enable ? `تمت الإضافة إلى ${readingGroupName} بنجاح.` : `تمت الإزالة من ${readingGroupName} بنجاح.`),
        type: 'success',
      });
      if (onRefreshPatrons) {
        await onRefreshPatrons();
      }
      setTimeout(() => setActionNotice(null), 4500);
    } catch (err: any) {
      setActionNotice({ text: err?.message || `حدث خطأ أثناء تحديث ${readingGroupName}`, type: 'error' });
      setTimeout(() => setActionNotice(null), 4500);
    } finally {
      setReadingGroupLoadingId(null);
    }
  };

  // Advanced filter count
  const activeAdvFilterCount = [
    advFullName.trim(),
    advUsername.trim(),
    advRole !== 'all',
    advCivilId.trim(),
    advPhone.trim(),
    advGradeSection.trim(),
    advStatus !== 'all',
    advOverdueOnly,
    advLoginEnabledOnly !== 'all',
  ].filter(Boolean).length;

  const handleResetAdvancedSearch = () => {
    setAdvFullName('');
    setAdvUsername('');
    setAdvRole('all');
    setAdvCivilId('');
    setAdvPhone('');
    setAdvGradeSection('');
    setAdvStatus('all');
    setAdvOverdueOnly(false);
    setAdvLoginEnabledOnly('all');
  };

  // Filtered list
  const filteredPatrons = visiblePatrons.filter((p) => {
    // 1. Role filter (support 'staff', 'search_only', 'reading_group')
    const effectiveRoleFilter = advRole !== 'all' ? advRole : roleFilter;
    if (effectiveRoleFilter === 'reading_group') {
      if (!p.is_reading_group) return false;
    } else if (effectiveRoleFilter === 'search_only') {
      if (!p.is_search_only && p.role !== 'search_only') return false;
    } else if (effectiveRoleFilter === 'staff') {
      if (p.role !== 'admin' && p.role !== 'manager' && p.role !== 'librarian') return false;
    } else if (effectiveRoleFilter === 'teacher') {
      if (!isTeacherAccount(p)) return false;
    } else if (effectiveRoleFilter === 'student') {
      if (p.role !== 'student' || p.is_search_only || p.is_teacher) return false;
    } else if (effectiveRoleFilter !== 'all' && p.role !== effectiveRoleFilter) {
      return false;
    }

    // 2. Status filter
    const effectiveStatusFilter = advStatus !== 'all' ? advStatus : statusFilter;
    if (effectiveStatusFilter !== 'all' && p.status !== effectiveStatusFilter) return false;

    // 3. Overdue filter
    if (advOverdueOnly && !p.has_overdue) return false;

    // 4. Login permission filter
    if (advLoginEnabledOnly === 'enabled' && p.login_enabled === false) return false;
    if (advLoginEnabledOnly === 'disabled' && p.login_enabled !== false) return false;

    // 5. Advanced name filter
    if (advFullName.trim()) {
      if (!matchesArabic(p.full_name || '', advFullName.trim())) return false;
    }

    // 6. Advanced username filter
    if (advUsername.trim()) {
      const qUser = advUsername.trim().toLowerCase();
      if (!matchesArabic(p.username || '', qUser) && !(p.username || '').toLowerCase().includes(qUser)) return false;
    }

    // 7. Advanced Civil ID / Barcode filter
    if (advCivilId.trim()) {
      const cleanAdvId = advCivilId.trim().replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d).toString()).replace(/[\s\-_]/g, '');
      const normalize = (val?: string) =>
        val ? val.replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d).toString()).replace(/[\s\-_]/g, '') : '';
      const matchesId =
        (p.student_id && normalize(p.student_id).includes(cleanAdvId)) ||
        (p.barcode && normalize(p.barcode).includes(cleanAdvId)) ||
        (p.username && normalize(p.username).includes(cleanAdvId));
      if (!matchesId) return false;
    }

    // 8. Advanced Phone filter
    if (advPhone.trim()) {
      const cleanAdvPhone = advPhone.trim().replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d).toString()).replace(/[\s\-_]/g, '');
      const normalize = (val?: string) =>
        val ? val.replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d).toString()).replace(/[\s\-_]/g, '') : '';
      if (!p.phone || !normalize(p.phone).includes(cleanAdvPhone)) return false;
    }

    // 9. Advanced Grade / Section / Department filter
    if (advGradeSection.trim()) {
      if (!matchesArabic(p.grade_section || '', advGradeSection.trim())) return false;
    }

    // 10. General quick search box
    if (!search.trim()) return true;

    const q = search.trim().toLowerCase();
    // Normalize Arabic-Indic digits to 0-9 and remove hyphens/spaces
    const cleanQ = q.replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d).toString()).replace(/[\s\-_]/g, '');

    // Standard text check with Arabic linguistic normalization
    const matchesText =
      matchesArabic(p.full_name, q) ||
      matchesArabic(p.username, q) ||
      (p.student_id && p.student_id.toLowerCase().includes(q)) ||
      (p.phone && p.phone.toLowerCase().includes(q)) ||
      (p.grade_section && matchesArabic(p.grade_section, q)) ||
      (p.email && p.email.toLowerCase().includes(q)) ||
      (p.barcode && p.barcode.toLowerCase().includes(q));

    if (matchesText) return true;

    // Civil Registry / ID number check with normalized numerals
    if (cleanQ.length > 0) {
      const normalizePatronNum = (val?: string) =>
        val ? val.replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d).toString()).replace(/[\s\-_]/g, '') : '';

      if (p.phone && normalizePatronNum(p.phone).includes(cleanQ)) return true;
      if (p.student_id && normalizePatronNum(p.student_id).includes(cleanQ)) return true;
      if (p.username && normalizePatronNum(p.username).includes(cleanQ)) return true;
      if (p.barcode && normalizePatronNum(p.barcode).includes(cleanQ)) return true;
    }

    return false;
  });

  const PATRONS_PAGE_SIZE = 24;
  const [visiblePatronsCount, setVisiblePatronsCount] = useState(PATRONS_PAGE_SIZE);

  useEffect(() => {
    setVisiblePatronsCount(PATRONS_PAGE_SIZE);
  }, [search, roleFilter, statusFilter, advFullName, advUsername, advRole, advCivilId, advPhone, advGradeSection, advStatus, advOverdueOnly, advLoginEnabledOnly]);

  const displayedPatrons = filteredPatrons.slice(0, visiblePatronsCount);

  const handleViewHistory = async (patron: any) => {
    setPatronHistoryModal(patron);
    setLoadingHistory(true);
    try {
      const res = await fetch(`/api/circulation/patron/${patron.id}`, { cache: 'no-store' });
      const data = await res.json();
      setPatronLoans(Array.isArray(data) ? data : []);
    } catch (e) {
      console.error(e);
    } finally {
      setLoadingHistory(false);
    }
  };

  const handleOpenAddModal = () => {
    setNewFullName('');
    setNewUsername('');
    setNewPassword('');
    setNewIdOrBarcode('');
    setNewRole('student');
    setNewGradeSection('');
    setNewPhone('');
    setNewEmail('');
    setNewIsSearchOnly(false);
    setNewIsTeacher(false);
    setNewIsReadingGroup(false);
    setAddUserError(null);
    setAddUserSuccess(null);
    setIsAddModalOpen(true);
  };

  const handleAddUserSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddUserError(null);
    setAddUserSuccess(null);

    // Strict Security Rule: Admin accounts can ONLY be created via terminal script!
    if (newRole === 'admin') {
      setAddUserError('عذراً: حساب المشرف العام يتم إنشاؤه عبر السكربت في الطرفية (create-admin.sh) فقط وليس من الواجهة.');
      return;
    }

    // Role permission rules:
    // Librarian cannot create manager or admin
    if (isLibrarian && (newRole === 'manager' || newRole === 'admin')) {
      setAddUserError('عذراً: لا يملك موظف الإعارة صلاحية إضافة حساب مسؤول أو مشرف.');
      return;
    }

    if (!newFullName.trim() || !newUsername.trim() || !newPassword.trim()) {
      setAddUserError('يرجى تعبئة الاسم الكامل واسم المستخدم وكلمة المرور');
      return;
    }

    setIsSubmittingNewUser(true);
    try {
      const effectiveIsTeacher = newRole === 'teacher' || ((newRole === 'manager' || newRole === 'librarian') && newIsTeacher);
      const finalGradeSection = newRole === 'student'
        ? `الصف ${newGrade} - شعبة ${newSection}`
        : effectiveIsTeacher
        ? ''
        : (newGradeSection.trim() || (newRole === 'manager' ? 'مسؤولية المكتبة' : 'أمانة المكتبة'));

      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: {
          ...getStoredAuthHeaders(),
          'Content-Type': 'application/json',
          'x-caller-role': currentUser?.role || '',
          'x-caller-name': encodeURIComponent(currentUser?.full_name || currentUser?.username || ''),
          'x-caller-id': String(currentUser?.id || ''),
          'x-caller-username': encodeURIComponent(currentUser?.username || ''),
        },
        body: JSON.stringify({
          full_name: newFullName.trim(),
          username: newUsername.trim(),
          password: newPassword,
          student_id: newIdOrBarcode.trim(),
          role: newRole,
          is_teacher: effectiveIsTeacher,
          grade_section: finalGradeSection,
          phone: newPhone.trim(),
          email: newEmail.trim(),
          is_search_only: Boolean(newIsSearchOnly),
          is_reading_group: !newIsSearchOnly && newRole !== 'search_only' ? Boolean(newIsReadingGroup) : false,
          caller_role: currentUser?.role,
          caller_name: currentUser?.full_name || currentUser?.username,
          caller_id: currentUser?.id,
          processedBy: currentUser?.full_name || currentUser?.username,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'فشل إنشاء الحساب');
      }

      const createdRoleLabel = getUserRoleLabel({ role: newRole, is_teacher: effectiveIsTeacher, is_search_only: newIsSearchOnly });
      setAddUserSuccess(`تم إنشاء الحساب بنجاح (${newFullName}) بصلاحية: ${createdRoleLabel}`);

      if (onRefreshPatrons) {
        await onRefreshPatrons();
      }

      setTimeout(() => {
        setIsAddModalOpen(false);
        setAddUserSuccess(null);
      }, 1400);
    } catch (err: any) {
      setAddUserError(err.message || 'حدث خطأ غير متوقع أثناء إضافة الحساب');
    } finally {
      setIsSubmittingNewUser(false);
    }
  };

  const handleOpenEditModal = (patron: any) => {
    const patronIsTeacher = Boolean(patron.is_teacher || patron.role === 'teacher');
    setEditingPatron(patron);
    setEditFullName(patron.full_name || '');
    setEditUsername(patron.username || '');
    setEditPassword('');
    setEditStudentId(patron.student_id || '');
    setEditRole(patron.role || 'student');
    setEditIsTeacher(patronIsTeacher);
    setEditGradeSection(patronIsTeacher ? '' : (patron.grade_section || ''));
    setEditPhone(patron.phone || '');
    setEditEmail(patron.email || '');
    setEditStatus(patron.status || 'active');
    setEditLoginEnabled(patron.login_enabled !== false);
    setEditIsSearchOnly(Boolean(patron.is_search_only || patron.role === 'search_only'));
    setEditIsReadingGroup(Boolean(patron.is_reading_group));
    setEditMaxBorrowLimit(patron.max_borrow_limit || (patron.role === 'student' ? 3 : 10));
    setEditAvatarUrl(patron.avatar_url || '');

    // Extract grade (1-3) and section (1-6)
    const rawGrade = patron.grade_section || '';
    if (rawGrade.includes('3') || rawGrade.includes('ثالث')) setEditGrade('3');
    else if (rawGrade.includes('2') || rawGrade.includes('ثاني')) setEditGrade('2');
    else setEditGrade('1');

    const secMatch = rawGrade.match(/(?:شعبة|\/|-|\s)([1-6])/);
    if (secMatch && secMatch[1]) {
      setEditSection(secMatch[1] as any);
    } else {
      setEditSection('1');
    }

    setEditError(null);
    setEditSuccess(null);
  };

  const handleEditUserSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPatron) return;
    setEditError(null);
    setEditSuccess(null);

    // Protection rules:
    // Admin cannot be promoted or granted via UI:
    if (editRole === 'admin' && editingPatron.role !== 'admin') {
      setEditError('عذراً: رتبة المشرف العام تُمنح عبر السكربت فقط (create-admin.sh) ولا يمكن تعيينها من الواجهة.');
      return;
    }

    // Librarian cannot elevate to manager or admin, or touch manager/admin
    if (isLibrarian && (editRole === 'admin' || editRole === 'manager')) {
      setEditError('عذراً: لا تملك صلاحية ترقية الحساب إلى رتبة مسؤول أو مشرف.');
      return;
    }

    if (!editFullName.trim() || !editUsername.trim()) {
      setEditError('الاسم الكامل واسم المستخدم حقول مطلوبة');
      return;
    }

    setIsSubmittingEdit(true);
    try {
      const effectiveIsTeacher = editRole === 'teacher' || (editRole !== 'student' && editIsTeacher);
      const finalGradeSection = editRole === 'student'
        ? `الصف ${editGrade} - شعبة ${editSection}`
        : effectiveIsTeacher
        ? ''
        : editGradeSection.trim();
      const payload: any = {
        full_name: editFullName.trim(),
        username: editUsername.trim(),
        student_id: editStudentId.trim(),
        grade_section: finalGradeSection,
        phone: editPhone.trim(),
        email: editEmail.trim(),
        role: editRole,
        is_teacher: effectiveIsTeacher,
        status: editStatus,
        login_enabled: editLoginEnabled,
        max_borrow_limit: Number(editMaxBorrowLimit) || 3,
        avatar_url: editAvatarUrl,
        caller_role: currentUser?.role,
        caller_name: currentUser?.full_name || currentUser?.username,
        caller_id: currentUser?.id,
        processedBy: currentUser?.full_name || currentUser?.username,
      };

      if (isAdmin || isManager) {
        payload.is_search_only = Boolean(editIsSearchOnly);
      }
      if (isAdmin || isManager || isLibrarian) {
        payload.is_reading_group = Boolean(editIsReadingGroup);
      }

      if (editPassword.trim()) {
        payload.password = editPassword.trim();
        payload.login_enabled = true;
      }

      const res = await fetch(`/api/patrons/${editingPatron.id}`, {
        method: 'PUT',
        headers: {
          ...getStoredAuthHeaders(),
          'Content-Type': 'application/json',
          'x-caller-role': currentUser?.role || '',
          'x-caller-name': encodeURIComponent(currentUser?.full_name || currentUser?.username || ''),
          'x-caller-id': String(currentUser?.id || ''),
          'x-caller-username': encodeURIComponent(currentUser?.username || ''),
        },
        body: JSON.stringify(payload)
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'فشل تحديث بيانات الطالب');
      }

      setEditSuccess(`تم تحديث كافة بيانات الطالب (${editFullName}) بنجاح!`);
      if (onRefreshPatrons) {
        await onRefreshPatrons();
      }

      setTimeout(() => {
        setEditingPatron(null);
        setEditSuccess(null);
      }, 1200);
    } catch (err: any) {
      setEditError(err.message || 'حدث خطأ غير متوقع أثناء تحديث البيانات');
    } finally {
      setIsSubmittingEdit(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-6 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 mb-1">
            <Users className="w-5 h-5" />
            <span className="text-xs font-bold uppercase tracking-wider">
              {isAdmin
                ? 'لوحة المشرف العام - إدارة المستخدمين ومنسوبي المكتبة'
                : isManager
                ? 'لوحة المسؤول - إدارة ومتابعة حسابات المستعيرين وأمناء المكتبة'
                : 'إدارة ومتابعة حسابات المستعيرين'}
            </span>
          </div>
          <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100">
            {isAdmin
              ? 'إدارة حسابات المستعيرين وأمناء المكتبة والمسؤولين والمشرفين'
              : isManager
              ? 'إدارة حسابات المستعيرين وأمناء المكتبة والمسؤولين'
              : 'إدارة ومتابعة حسابات المستعيرين'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {isAdmin
              ? 'بصفتك المشرف العام، يمكنك إدارة ومتابعة كافة الحسابات (مسؤولين، أمناء مكتبة، معلمين، وطلاب).'
              : isManager
              ? 'بصفتك مسؤول المكتبة، يمكنك إضافة وتعديل حسابات أمناء المكتبة والطلاب والمعلمين.'
              : 'متابعة الطلاب والمعلمين، والبحث في السجلات وإدارة الإعارات النشطة.'}
          </p>
        </div>

        <button
          id="btn-add-patron-modal"
          onClick={handleOpenAddModal}
          className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-4 py-2.5 rounded-xl shadow-sm transition flex items-center justify-center gap-2 cursor-pointer w-full sm:w-auto"
        >
          <PlusCircle className="w-4 h-4" />
          <span>
            {isAdmin
              ? 'إضافة حساب جديد (مسؤول / أمين / طالب)'
              : isManager
              ? 'إضافة حساب جديد (مسؤول / أمين / طالب)'
              : 'إضافة حساب مستعير (طالب / معلم)'}
          </span>
        </button>
      </div>

      {/* Search Bar & Advanced Search */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-sm">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="input-patrons-search"
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ابحث بالاسم، السجل المدني، اسم المستخدم، أو الصف..."
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl pr-10 pl-9 py-2.5 text-base sm:text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none focus:bg-white dark:focus:bg-slate-800 focus:ring-2 focus:ring-emerald-500 transition shadow-2xs"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute left-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 w-9 h-9 sm:w-7 sm:h-7 flex items-center justify-center rounded-full hover:bg-slate-200 dark:hover:bg-slate-700 transition cursor-pointer"
                title="مسح البحث"
              >
                <X className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
              </button>
            )}
          </div>

          {/* Toggle Advanced Search Button */}
          <button
            type="button"
            id="btn-toggle-advanced-search"
            onClick={() => setShowAdvancedSearch(!showAdvancedSearch)}
            className={`min-h-[42px] sm:min-h-0 flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer shrink-0 border shadow-xs ${
              showAdvancedSearch || activeAdvFilterCount > 0
                ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm ring-2 ring-emerald-500/20'
                : 'bg-slate-900 dark:bg-slate-800 text-white border-slate-800 dark:border-slate-700 hover:bg-slate-800 dark:hover:bg-slate-700'
            }`}
            title="فتح/إغلاق خانة البحث المتقدم"
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span>البحث المتقدم</span>
            {activeAdvFilterCount > 0 && (
              <span className="bg-white text-emerald-800 text-[10px] font-black w-4 h-4 rounded-full flex items-center justify-center">
                {activeAdvFilterCount}
              </span>
            )}
          </button>
        </div>

        {/* Quick Filter Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto touch-pan-x pt-3 border-t border-slate-100 dark:border-slate-800 scrollbar-none text-xs">
          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 pl-2 shrink-0">تصفية حسب:</span>
          <button
            type="button"
            onClick={() => setRoleFilter('all')}
            className={`min-h-[38px] sm:min-h-0 px-3 py-1.5 rounded-xl font-bold transition whitespace-nowrap cursor-pointer shrink-0 ${
              roleFilter === 'all'
                ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 shadow-xs'
                : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300'
            }`}
          >
            جميع الحسابات ({visiblePatrons.length})
          </button>
          <button
            type="button"
            onClick={() => setRoleFilter('student')}
            className={`px-3 py-1.5 rounded-xl font-bold transition whitespace-nowrap cursor-pointer shrink-0 flex items-center gap-1.5 ${
              roleFilter === 'student'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'bg-blue-50 dark:bg-blue-950/40 hover:bg-blue-100 dark:hover:bg-blue-950/70 text-blue-700 dark:text-blue-300'
            }`}
          >
            <GraduationCap className="w-3.5 h-3.5" />
            <span>الطلاب المستعيرون ({visiblePatrons.filter(p => p.role === 'student' && !p.is_search_only).length})</span>
          </button>
          <button
            type="button"
            onClick={() => setRoleFilter('search_only')}
            className={`px-3 py-1.5 rounded-xl font-bold transition whitespace-nowrap cursor-pointer shrink-0 flex items-center gap-1.5 ${
              roleFilter === 'search_only'
                ? 'bg-purple-600 text-white shadow-xs'
                : 'bg-purple-50 dark:bg-purple-950/40 hover:bg-purple-100 dark:hover:bg-purple-950/70 text-purple-700 dark:text-purple-300 border border-purple-200/70 dark:border-purple-800/60'
            }`}
          >
            <Search className="w-3.5 h-3.5" />
            <span>حسابات البحث فقط ({visiblePatrons.filter(p => p.is_search_only || p.role === 'search_only').length})</span>
          </button>
          <button
            type="button"
            onClick={() => setRoleFilter('teacher')}
            className={`px-3 py-1.5 rounded-xl font-bold transition whitespace-nowrap cursor-pointer shrink-0 flex items-center gap-1.5 ${
              roleFilter === 'teacher'
                ? 'bg-sky-600 text-white shadow-xs'
                : 'bg-sky-50 dark:bg-sky-950/40 hover:bg-sky-100 dark:hover:bg-sky-950/70 text-sky-700 dark:text-sky-300'
            }`}
          >
            <Briefcase className="w-3.5 h-3.5" />
            <span>المعلمون ({visiblePatrons.filter(p => isTeacherAccount(p)).length})</span>
          </button>
          <button
            type="button"
            onClick={() => setRoleFilter('reading_group')}
            className={`px-3 py-1.5 rounded-xl font-bold transition whitespace-nowrap cursor-pointer shrink-0 flex items-center gap-1.5 ${
              roleFilter === 'reading_group'
                ? 'bg-teal-600 text-white shadow-xs'
                : 'bg-teal-50 dark:bg-teal-950/40 hover:bg-teal-100 dark:hover:bg-teal-950/70 text-teal-800 dark:text-teal-300 border border-teal-200/70 dark:border-teal-800/60'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>{readingGroupName} ({visiblePatrons.filter(p => Boolean(p.is_reading_group)).length})</span>
          </button>
          <button
            type="button"
            onClick={() => setRoleFilter('staff')}
            className={`px-3 py-1.5 rounded-xl font-bold transition whitespace-nowrap cursor-pointer shrink-0 flex items-center gap-1.5 ${
              roleFilter === 'staff'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>الكادر الإداري ({visiblePatrons.filter(p => p.role === 'admin' || p.role === 'manager' || p.role === 'librarian').length})</span>
          </button>
        </div>
      </div>

      {/* Action Notification Alert */}
      {actionNotice && (
        <div className={`sticky top-20 z-30 p-4 rounded-2xl border text-xs font-bold flex items-center justify-between gap-3 shadow-md animate-in fade-in duration-200 ${
          actionNotice.type === 'success'
            ? 'bg-purple-50 dark:bg-purple-950/40 text-purple-900 dark:text-purple-200 border-purple-200 dark:border-purple-800'
            : 'bg-rose-50 dark:bg-rose-950/40 text-rose-900 dark:text-rose-200 border-rose-200 dark:border-rose-800'
        }`}>
          <div className="flex items-center gap-2.5">
            {actionNotice.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 text-purple-600 dark:text-purple-400 shrink-0" />
            ) : (
              <AlertCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0" />
            )}
            <span>{actionNotice.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionNotice(null)}
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Advanced Search Panel / خانة البحث المتقدم */}
      {showAdvancedSearch && (
        <div id="advanced-search-panel" className="bg-white dark:bg-slate-900 rounded-2xl p-5 border-2 border-emerald-500/30 dark:border-emerald-500/40 shadow-md space-y-4 animate-in fade-in duration-200">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 flex items-center justify-center font-bold">
                <SlidersHorizontal className="w-4 h-4" />
              </div>
              <div>
                <h4 className="font-bold text-slate-900 dark:text-slate-100 text-sm flex items-center gap-2">
                  <span>خانة البحث المتقدم في السجلات</span>
                  <span className="text-[10px] bg-purple-50 dark:bg-purple-950/50 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800 px-2 py-0.5 rounded-full font-bold">
                    للإداريين والمستعيرين
                  </span>
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  تصفية الحسابات بدقة عبر معايير متعددة تشمل الرتبة، الاسم، المعرف، الجوال، والصف/القسم
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {activeAdvFilterCount > 0 && (
                <button
                  type="button"
                  onClick={handleResetAdvancedSearch}
                  className="text-xs text-rose-600 dark:text-rose-400 hover:text-rose-700 dark:hover:text-rose-300 font-bold flex items-center gap-1.5 px-3 py-1.5 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 border border-rose-200/60 dark:border-rose-800/60 transition cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>إعادة تعيين ({activeAdvFilterCount})</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowAdvancedSearch(false)}
                className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                title="إغلاق خانة البحث المتقدم"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Form fields in a 4-column responsive grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            {/* 1. Name */}
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">الاسم الكامل</label>
              <input
                id="adv-search-fullname"
                type="text"
                value={advFullName}
                onChange={(e) => setAdvFullName(e.target.value)}
                placeholder="ابحث بجزء من الاسم..."
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:bg-white dark:focus:bg-slate-800 focus:ring-2 focus:ring-emerald-500 outline-none"
              />
            </div>

            {/* 2. Username */}
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">اسم المستخدم</label>
              <input
                id="adv-search-username"
                type="text"
                value={advUsername}
                onChange={(e) => setAdvUsername(e.target.value)}
                placeholder="مثال: admin, mohammed..."
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:bg-white dark:focus:bg-slate-800 focus:ring-2 focus:ring-emerald-500 outline-none font-mono"
              />
            </div>

            {/* 3. Role / الصلاحية */}
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">نوع الحساب / الرتبة</label>
              <select
                id="adv-search-role"
                value={advRole}
                onChange={(e) => setAdvRole(e.target.value as any)}
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-800 focus:ring-2 focus:ring-emerald-500 outline-none font-medium"
              >
                <option value="all">جميع الرتب والحسابات</option>
                <option value="student">طالب مستعير عادي</option>
                <option value="reading_group">{readingGroupName}</option>
                <option value="search_only">🔍 حساب خاص بالبحث فقط (Search Only)</option>
                <option value="teacher">كادر تعليمي / معلم</option>
                <option value="staff">{isAdmin ? 'الكادر الإداري (مشرف / مسؤول / أمين)' : 'الكادر الإداري (مسؤول / أمين)'}</option>
                {isAdmin && <option value="admin">مشرف عام (Admin)</option>}
                <option value="manager">مسؤول مكتبة (Manager)</option>
                <option value="librarian">أمين / موظف إعارة (Librarian)</option>
              </select>
            </div>

            {/* 4. Civil ID / Barcode */}
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">السجل المدني / رقم الهوية</label>
              <input
                id="adv-search-civilid"
                type="text"
                value={advCivilId}
                onChange={(e) => setAdvCivilId(e.target.value)}
                placeholder="رقم الهوية أو الباركود..."
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:bg-white dark:focus:bg-slate-800 focus:ring-2 focus:ring-emerald-500 outline-none font-mono"
              />
            </div>

            {/* 5. Phone */}
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">رقم الجوال / الهاتف</label>
              <input
                id="adv-search-phone"
                type="text"
                value={advPhone}
                onChange={(e) => setAdvPhone(e.target.value)}
                placeholder="05xxxxxxxx..."
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:bg-white dark:focus:bg-slate-800 focus:ring-2 focus:ring-emerald-500 outline-none font-mono"
              />
            </div>

            {/* 6. Grade Section or Department */}
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">الصف والشعبة أو القسم</label>
              <input
                id="adv-search-section"
                type="text"
                value={advGradeSection}
                onChange={(e) => setAdvGradeSection(e.target.value)}
                placeholder="مثال: الصف 1 - شعبة 2، أو قسم اللغة..."
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:bg-white dark:focus:bg-slate-800 focus:ring-2 focus:ring-emerald-500 outline-none"
              />
            </div>

            {/* 7. Status */}
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">حالة الحساب</label>
              <select
                id="adv-search-status"
                value={advStatus}
                onChange={(e) => setAdvStatus(e.target.value as any)}
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-800 focus:ring-2 focus:ring-emerald-500 outline-none font-medium"
              >
                <option value="all">الكل (نشط وموقوف)</option>
                <option value="active">مفعّل ونشط فقط</option>
                <option value="suspended">موقوف فقط</option>
              </select>
            </div>

            {/* 8. Login permission */}
            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">صلاحية تسجيل الدخول</label>
              <select
                id="adv-search-login"
                value={advLoginEnabledOnly}
                onChange={(e) => setAdvLoginEnabledOnly(e.target.value as any)}
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-800 focus:ring-2 focus:ring-emerald-500 outline-none font-medium"
              >
                <option value="all">الكل</option>
                <option value="enabled">مسموح له بالدخول</option>
                <option value="disabled">غير مسموح له بالدخول</option>
              </select>
            </div>
          </div>

          {/* Quick toggle check: Overdue loans */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <label className="flex items-center gap-2 cursor-pointer select-none text-xs text-slate-700 dark:text-slate-300 font-semibold">
              <input
                id="adv-search-overdue"
                type="checkbox"
                checked={advOverdueOnly}
                onChange={(e) => setAdvOverdueOnly(e.target.checked)}
                className="w-4 h-4 text-rose-600 rounded border-slate-300 dark:border-slate-600 focus:ring-rose-500"
              />
              <span className="text-rose-700 dark:text-rose-400 font-bold">عرض الحسابات التي عليها متأخرات كتب فقط</span>
            </label>

            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>النتائج المطابقة للبحث: <strong className="text-emerald-700 dark:text-emerald-400 font-bold">{filteredPatrons.length}</strong> حساب</span>
            </div>
          </div>
        </div>
      )}

      {/* Active Advanced Filter Summary Badge when panel is collapsed */}
      {activeAdvFilterCount > 0 && !showAdvancedSearch && (
        <div className="flex flex-wrap items-center justify-between gap-2 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200 text-xs px-4 py-2 rounded-xl">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
            <span className="font-bold">فلاتر البحث المتقدم نشطة ({activeAdvFilterCount}):</span>
            <span className="text-slate-600 dark:text-slate-300">
              {advRole !== 'all' ? `[الرتبة: ${advRole === 'staff' ? 'الإداريون' : advRole}] ` : ''}
              {advFullName ? `[الاسم: ${advFullName}] ` : ''}
              {advUsername ? `[المستخدم: ${advUsername}] ` : ''}
              {advCivilId ? `[الهوية: ${advCivilId}] ` : ''}
              {advPhone ? `[الجوال: ${advPhone}] ` : ''}
              {advStatus !== 'all' ? `[الحالة: ${advStatus === 'active' ? 'نشط' : 'موقوف'}] ` : ''}
              {advOverdueOnly ? `[متأخرات فقط] ` : ''}
              (النتائج: {filteredPatrons.length})
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowAdvancedSearch(true)}
              className="text-emerald-700 dark:text-emerald-400 underline hover:text-emerald-900 dark:hover:text-emerald-300 text-[11px] font-bold cursor-pointer"
            >
              تعديل الفلاتر
            </button>
            <button
              type="button"
              onClick={handleResetAdvancedSearch}
              className="text-rose-600 dark:text-rose-400 hover:text-rose-700 dark:hover:text-rose-300 text-[11px] font-bold cursor-pointer flex items-center gap-0.5"
            >
              <X className="w-3 h-3" />
              <span>إلغاء الفلاتر</span>
            </button>
          </div>
        </div>
      )}

      {/* Patrons Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredPatrons.length === 0 ? (
          <div className="col-span-full bg-white dark:bg-slate-900 rounded-2xl p-10 text-center border border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
            لا توجد حسابات تطابق معايير البحث المحددة.
          </div>
        ) : (
          displayedPatrons.map((patron) => {
            const isActive = patron.status === 'active';
            const hasOverdue = patron.has_overdue;

            return (
              <div
                key={patron.id}
                className={`book-perf-card bg-white dark:bg-slate-900 rounded-2xl border p-4 sm:p-5 shadow-sm space-y-4 transition ${
                  hasOverdue
                    ? 'border-rose-300 dark:border-rose-800/80 bg-rose-50/20 dark:bg-rose-950/20'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <UserAvatar
                      user={patron}
                      sizeClass="w-10 h-10"
                      textClass="text-white font-bold text-sm"
                      className="shadow-sm"
                      bgClass={
                        patron.role === 'admin'
                          ? 'bg-gradient-to-tr from-indigo-600 to-purple-600 text-white'
                          : patron.role === 'manager'
                          ? 'bg-gradient-to-tr from-amber-600 to-orange-600 text-white'
                          : patron.role === 'librarian'
                          ? 'bg-gradient-to-tr from-teal-600 to-emerald-600 text-white'
                          : patron.role === 'teacher'
                          ? 'bg-gradient-to-tr from-cyan-600 to-blue-600 text-white'
                          : 'bg-gradient-to-tr from-blue-600 to-indigo-600 text-white'
                      }
                    />
                    <div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm">{patron.full_name}</h3>
                        {patron.role === 'admin' && (
                          <span className="text-[10px] bg-indigo-100 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-300 font-bold px-1.5 py-0.2 rounded border border-indigo-200 dark:border-indigo-800 flex items-center gap-1">
                            <Shield className="w-2.5 h-2.5" />
                            <span>مشرف عام</span>
                          </span>
                        )}
                        {patron.role === 'manager' && (
                          <span className="text-[10px] bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 font-bold px-1.5 py-0.2 rounded border border-amber-200 dark:border-amber-800 flex items-center gap-1">
                            <ShieldCheck className="w-2.5 h-2.5" />
                            <span>مسؤول مكتبة</span>
                          </span>
                        )}
                        {patron.role === 'librarian' && (
                          <span className="text-[10px] bg-teal-100 dark:bg-teal-950/60 text-teal-800 dark:text-teal-300 font-bold px-1.5 py-0.2 rounded border border-teal-200 dark:border-teal-800 flex items-center gap-1">
                            <BookCheck className="w-2.5 h-2.5" />
                            <span>موظف إعارة</span>
                          </span>
                        )}
                        {(patron.role === 'teacher' || patron.is_teacher) && (
                          <span className="text-[10px] bg-sky-100 dark:bg-sky-950/60 text-sky-800 dark:text-sky-300 font-bold px-1.5 py-0.2 rounded border border-sky-200 dark:border-sky-800 flex items-center gap-1">
                            <Briefcase className="w-2.5 h-2.5" />
                            <span>معلم</span>
                          </span>
                        )}
                        {patron.role === 'student' && !patron.is_teacher && (
                          <span className="text-[10px] bg-blue-100 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 font-bold px-1.5 py-0.2 rounded border border-blue-200 dark:border-blue-800">
                            طالب
                          </span>
                        )}
                        {(patron.is_search_only || patron.role === 'search_only') && (
                          <span className="text-[10px] bg-purple-100 dark:bg-purple-950/60 text-purple-900 dark:text-purple-200 font-bold px-2 py-0.5 rounded-full border border-purple-300 dark:border-purple-700 flex items-center gap-1 shadow-2xs">
                            <Search className="w-2.5 h-2.5 text-purple-600 dark:text-purple-400" />
                            <span>حساب بحث فقط</span>
                          </span>
                        )}
                        {patron.is_reading_group && (
                          <span className="text-[10px] bg-teal-100 dark:bg-teal-950/60 text-teal-900 dark:text-teal-200 font-bold px-2 py-0.5 rounded-full border border-teal-300 dark:border-teal-700 flex items-center gap-1 shadow-2xs">
                            <BookOpen className="w-2.5 h-2.5 text-teal-600 dark:text-teal-400" />
                            <span>{readingGroupName}</span>
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        <span className="font-mono">{patron.username}</span>
                        {patron.role === 'student' && !patron.is_teacher && patron.grade_section ? ` • ${patron.grade_section}` : ''}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-col items-end gap-1">
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        isActive
                          ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                          : 'bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300'
                      }`}
                    >
                      {isActive ? 'حساب مفعّل' : 'موقوف'}
                    </span>
                    {patron.login_enabled === false ? (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-300 border border-amber-300 dark:border-amber-800 flex items-center gap-1">
                        <Lock className="w-2.5 h-2.5 text-amber-700 dark:text-amber-400" />
                        <span>دخول معطّل</span>
                      </span>
                    ) : (
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 flex items-center gap-1">
                        <CheckCircle2 className="w-2.5 h-2.5 text-blue-600 dark:text-blue-400" />
                        <span>دخول مفعّل</span>
                      </span>
                    )}
                  </div>
                </div>

                <div className="bg-slate-50 dark:bg-slate-800/70 rounded-xl p-3 text-xs space-y-1.5 border border-slate-100 dark:border-slate-800">
                  <div className="flex justify-between items-center">
                    <span className="text-slate-500 dark:text-slate-400">اسم المستخدم:</span>
                    <strong className="font-mono text-slate-800 dark:text-slate-200">{patron.username}</strong>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-500 dark:text-slate-400">السجل المدني:</span>
                    <span className="font-mono text-slate-700 dark:text-slate-300 text-[11px]">{patron.student_id || '—'}</span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-500 dark:text-slate-400">رقم الجوال:</span>
                    <span className="font-mono text-slate-700 dark:text-slate-300 text-[11px]">{patron.phone || <span className="text-slate-400 dark:text-slate-500 font-sans">غير مسجل</span>}</span>
                  </div>
                  {patron.email && (
                    <div className="flex justify-between items-center">
                      <span className="text-slate-500 dark:text-slate-400">البريد:</span>
                      <span className="font-mono text-slate-700 dark:text-slate-300 text-[11px]">{patron.email}</span>
                    </div>
                  )}
                  <div className="flex justify-between items-center pt-1 border-t border-slate-200/60 dark:border-slate-700/60">
                    <span className="text-slate-500 dark:text-slate-400">الكتب المستعارة حالياً:</span>
                    <div className="flex items-center gap-1">
                      <span className="font-bold text-slate-900 dark:text-slate-100">{patron.active_loans_count || 0}</span>
                      <span className="text-slate-500 dark:text-slate-400">كتب</span>
                      {hasOverdue && (
                        <span className="text-[10px] text-rose-600 dark:text-rose-300 bg-rose-100 dark:bg-rose-950/60 font-bold px-1.5 py-0.2 rounded">
                          متأخر!
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    onClick={() => handleViewHistory(patron)}
                    className="flex-1 min-w-[110px] min-h-[40px] sm:min-h-0 text-xs bg-blue-50 dark:bg-blue-950/40 hover:bg-blue-100 dark:hover:bg-blue-950/70 text-blue-700 dark:text-blue-300 py-2 px-2.5 rounded-lg font-medium transition flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <History className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    <span>سجل الإعارات</span>
                  </button>

                  {currentUser && (
                    isAdmin ||
                    isManager ||
                    (isLibrarian && patron.role !== 'admin' && patron.role !== 'manager') ||
                    (currentUser.id === patron.id)
                  ) && (
                    <button
                      onClick={() => handleOpenEditModal(patron)}
                      className="flex-1 min-w-[110px] min-h-[40px] sm:min-h-0 text-xs bg-emerald-50 dark:bg-emerald-950/40 hover:bg-emerald-100 dark:hover:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 py-2 px-2.5 rounded-lg font-medium transition flex items-center justify-center gap-1.5 cursor-pointer border border-emerald-200/60 dark:border-emerald-800/60"
                      title="تعديل وتغيير بيانات الحساب"
                    >
                      <Edit2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      <span>تعديل البيانات</span>
                    </button>
                  )}

                  {isLibrarian && (patron.role === 'manager' || patron.role === 'admin') && (
                    <span
                      className="flex-1 text-[11px] text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200/70 dark:border-amber-800/60 py-2 px-2.5 rounded-lg font-medium flex items-center justify-center gap-1.5 select-none"
                      title="حساب مسؤول محمي: لا يمكن تعديل بياناته بواسطة موظف الإعارة"
                    >
                      <ShieldCheck className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                      <span>{patron.role === 'admin' ? 'مشرف عام (للعرض فقط)' : 'مسؤول مكتبة (للعرض فقط)'}</span>
                    </span>
                  )}

                  {(isAdmin || isManager || isLibrarian) &&
                    !patron.is_search_only &&
                    patron.role !== 'search_only' &&
                    !(isLibrarian && (patron.role === 'admin' || patron.role === 'manager')) && (
                    <button
                      type="button"
                      disabled={readingGroupLoadingId === patron.id}
                      onClick={() => handleToggleReadingGroup(patron.id, !patron.is_reading_group)}
                      className={`min-h-[40px] sm:min-h-0 py-2 px-2.5 rounded-lg text-xs font-medium transition cursor-pointer border flex items-center justify-center gap-1 ${
                        patron.is_reading_group
                          ? 'bg-teal-100 dark:bg-teal-950/60 hover:bg-teal-200 dark:hover:bg-teal-900/70 text-teal-900 dark:text-teal-200 border-teal-300 dark:border-teal-700'
                          : 'text-slate-600 dark:text-slate-300 hover:text-teal-800 dark:hover:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/40 border-slate-200 dark:border-slate-700 hover:border-teal-200 dark:hover:border-teal-800'
                      }`}
                      title={
                        patron.is_reading_group
                          ? `إزالة الحساب من ${readingGroupName}`
                          : `تعيين الحساب ضمن ${readingGroupName}`
                      }
                    >
                      {readingGroupLoadingId === patron.id ? (
                        <RefreshCw className="w-3.5 h-3.5 animate-spin text-teal-600 dark:text-teal-400" />
                      ) : (
                        <BookOpen className="w-3.5 h-3.5" />
                      )}
                      <span>{patron.is_reading_group ? `في ${readingGroupName}` : readingGroupName}</span>
                    </button>
                  )}

                  {(isAdmin || isManager || isLibrarian) && patron.role !== 'admin' && patron.role !== 'manager' && (
                    <button
                      type="button"
                      disabled={searchOnlyLoadingId === patron.id}
                      onClick={() => handleToggleSearchOnly(patron.id, !patron.is_search_only)}
                      className={`min-w-[40px] min-h-[40px] sm:min-w-0 sm:min-h-0 p-2 rounded-lg transition cursor-pointer border flex items-center justify-center ${
                        patron.is_search_only
                          ? 'bg-purple-100 dark:bg-purple-950/60 hover:bg-purple-200 dark:hover:bg-purple-900/70 text-purple-900 dark:text-purple-200 border-purple-300 dark:border-purple-700'
                          : 'text-slate-500 dark:text-slate-400 hover:text-purple-700 dark:hover:text-purple-300 hover:bg-purple-50 dark:hover:bg-purple-950/40 border-slate-200 dark:border-slate-700 hover:border-purple-200 dark:hover:border-purple-800'
                      }`}
                      title={
                        patron.is_search_only
                          ? 'إلغاء صفة حساب البحث فقط (إعادة الحساب لمستعير عادي)'
                          : 'تحديد هذا الحساب كـ حساب خاص بالبحث والاستعلام فقط'
                      }
                    >
                      {searchOnlyLoadingId === patron.id ? (
                        <RefreshCw className="w-4 h-4 animate-spin text-purple-600 dark:text-purple-400" />
                      ) : (
                        <Search className="w-4 h-4" />
                      )}
                    </button>
                  )}

                  {currentUser && (
                    isAdmin ||
                    isManager ||
                    (isLibrarian && patron.role !== 'admin' && patron.role !== 'manager')
                  ) && currentUser.id !== patron.id && (
                    <button
                      onClick={() => onToggleStatus(patron.id, isActive ? 'suspended' : 'active')}
                      className={`min-w-[40px] min-h-[40px] sm:min-w-0 sm:min-h-0 p-2 rounded-lg transition cursor-pointer flex items-center justify-center ${
                        isActive
                          ? 'text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40'
                          : 'text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
                      }`}
                      title={isActive ? 'إيقاف الحساب مؤقتاً' : 'تفعيل الحساب'}
                    >
                      {isActive ? <UserX className="w-4 h-4" /> : <UserCheck className="w-4 h-4" />}
                    </button>
                  )}

                  {isAdmin && currentUser && currentUser.id !== patron.id && onDeletePatron && (
                    <button
                      type="button"
                      onClick={() => {
                        setDeleteError(null);
                        setDeleteConfirmPatron(patron);
                      }}
                      className="min-w-[40px] min-h-[40px] sm:min-w-0 sm:min-h-0 p-2 rounded-lg transition cursor-pointer text-rose-600 dark:text-rose-400 hover:text-rose-700 dark:hover:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 border border-rose-200/70 dark:border-rose-800/60 flex items-center justify-center"
                      title="حذف الحساب نهائياً (صلاحية المشرف العام)"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {displayedPatrons.length < filteredPatrons.length && (
        <div className="pt-2 flex flex-col items-center gap-2">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            عرض <strong className="text-slate-800 dark:text-slate-200">{displayedPatrons.length}</strong> من أصل{' '}
            <strong className="text-slate-800 dark:text-slate-200">{filteredPatrons.length}</strong> حساب
          </p>
          <button
            type="button"
            onClick={() => setVisiblePatronsCount((prev) => prev + PATRONS_PAGE_SIZE)}
            className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold px-5 py-2.5 rounded-xl shadow-xs transition cursor-pointer"
          >
            عرض {Math.min(PATRONS_PAGE_SIZE, filteredPatrons.length - displayedPatrons.length)} حساب إضافي
          </button>
        </div>
      )}

      {/* Add User Modal with Role-Based Constraints */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 dark:bg-slate-950/80 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-2xl max-w-lg w-full shadow-2xl overflow-hidden border border-slate-200 dark:border-slate-800 animate-in slide-in-from-bottom sm:slide-in-from-bottom-0 sm:zoom-in-95 duration-200 max-h-[92dvh] flex flex-col">
            {/* Modal Header */}
            <div className="bg-slate-900 dark:bg-slate-950 text-white p-4 sm:p-5 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-emerald-600 flex items-center justify-center text-white">
                  <PlusCircle className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">
                    {isAdmin ? 'إضافة مستخدم جديد (طالب / معلم / أمين / مشرف)' : 'إضافة مستخدم جديد إلى المكتبة'}
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    {isAdmin ? 'صلاحيات المشرف: إضافة وتعيين منسوبي المكتبة والطلاب' : 'تسجيل مستعير أو أمين مكتبة جديد'}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsAddModalOpen(false)}
                className="text-slate-400 hover:text-white w-8 h-8 flex items-center justify-center rounded-full hover:bg-white/10 text-base cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleAddUserSubmit} className="p-4 sm:p-6 space-y-4 text-xs overflow-y-auto flex-1 overscroll-contain safe-bottom">
              {addUserError && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 dark:text-rose-400" />
                  <span>{addUserError}</span>
                </div>
              )}

              {addUserSuccess && (
                <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 flex items-center gap-2 font-bold">
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <span>{addUserSuccess}</span>
                </div>
              )}

              {/* Role Selection */}
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">نوع الحساب والصلاحية الممنوحة:</label>
                <div className="grid grid-cols-2 gap-2">
                  <label
                    className={`flex items-center gap-2 p-2.5 rounded-xl border cursor-pointer transition ${
                      newRole === 'student'
                        ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-950/40 ring-1 ring-blue-500 text-blue-900 dark:text-blue-200 font-bold'
                        : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                    }`}
                  >
                    <input
                      type="radio"
                      name="role"
                      value="student"
                      checked={newRole === 'student'}
                      onChange={() => {
                        setNewRole('student');
                        setNewIsTeacher(false);
                      }}
                      className="text-blue-600"
                    />
                    <GraduationCap className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                    <span>طالب مدرسي</span>
                  </label>

                  <label
                    className={`flex items-center gap-2 p-2.5 rounded-xl border cursor-pointer transition ${
                      newRole === 'teacher'
                        ? 'border-amber-500 bg-amber-50/70 dark:bg-amber-950/40 ring-1 ring-amber-500 text-amber-900 dark:text-amber-200 font-bold'
                        : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                    }`}
                  >
                    <input
                      type="radio"
                      name="role"
                      value="teacher"
                      checked={newRole === 'teacher'}
                      onChange={() => {
                        setNewRole('teacher');
                        setNewIsTeacher(true);
                        setNewGradeSection('');
                      }}
                      className="text-amber-600"
                    />
                    <Briefcase className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <span>معلم / كادر</span>
                  </label>

                  {/* Librarian Role */}
                  <label
                    className={`flex items-center gap-2 p-2.5 rounded-xl border cursor-pointer transition ${
                      newRole === 'librarian'
                        ? 'border-teal-500 bg-teal-50/70 dark:bg-teal-950/40 ring-1 ring-teal-500 text-teal-900 dark:text-teal-200 font-bold'
                        : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                    }`}
                  >
                    <input
                      type="radio"
                      name="role"
                      value="librarian"
                      checked={newRole === 'librarian'}
                      onChange={() => setNewRole('librarian')}
                      className="text-teal-600"
                    />
                    <BookCheck className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                    <span>موظف إعارة</span>
                  </label>

                  {/* Manager Role */}
                  {(isAdmin || isManager) && (
                    <label
                      className={`flex items-center gap-2 p-2.5 rounded-xl border cursor-pointer transition ${
                        newRole === 'manager'
                          ? 'border-amber-500 bg-amber-50/70 dark:bg-amber-950/40 ring-1 ring-amber-500 text-amber-900 dark:text-amber-200 font-bold'
                          : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                      }`}
                    >
                      <input
                        type="radio"
                        name="role"
                        value="manager"
                        checked={newRole === 'manager'}
                        onChange={() => setNewRole('manager')}
                        className="text-amber-600"
                      />
                      <ShieldCheck className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                      <span>مسؤول مكتبة (Manager)</span>
                    </label>
                  )}
                </div>

                {newRole === 'manager' && (
                  <p className="text-[11px] text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/40 p-2 rounded-lg mt-2 border border-amber-200 dark:border-amber-800">
                    رتبة مسؤول المكتبة: تملك صلاحيات إدارة ومتابعة العمليات والموظفين والمستعيرين.
                  </p>
                )}

                {newRole === 'librarian' && (
                  <p className="text-[11px] text-teal-700 dark:text-teal-200 bg-teal-50 dark:bg-teal-950/40 p-2 rounded-lg mt-2 border border-teal-200 dark:border-teal-800">
                    حساب موظف الإعارة يملك صلاحيات الفهرسة، الإعارة، واعتماد الطلبات.
                  </p>
                )}

                {(newRole === 'manager' || newRole === 'librarian') && (isAdmin || isManager) && (
                  <label
                    className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition mt-2 ${
                      newIsTeacher
                        ? 'bg-sky-50 dark:bg-sky-950/40 border-sky-400 dark:border-sky-700 ring-1 ring-sky-400 dark:ring-sky-700'
                        : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={newIsTeacher}
                      onChange={(e) => {
                        setNewIsTeacher(e.target.checked);
                        if (e.target.checked) setNewGradeSection('');
                      }}
                      className="rounded text-sky-600 focus:ring-sky-500 w-4 h-4 cursor-pointer mt-0.5"
                    />
                    <div>
                      <span className="font-bold text-xs text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                        <Briefcase className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                        <span>تعيين هذا الحساب كـ معلم أيضاً</span>
                      </span>
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 block mt-0.5">
                        يجمع بين صلاحيات {newRole === 'manager' ? 'مسؤول المكتبة' : 'موظف الإعارة'} وصفة المعلم ويظهر ضمن المعلمين بدون فصل أو شعبة.
                      </span>
                    </div>
                  </label>
                )}
              </div>

              {/* Name & Username */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">الاسم الكامل *</label>
                  <input
                    type="text"
                    value={newFullName}
                    onChange={(e) => setNewFullName(e.target.value)}
                    placeholder="الاسم الكامل"
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-base sm:text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none focus:bg-white dark:focus:bg-slate-800 focus:ring-2 focus:ring-emerald-500"
                    required
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">اسم المستخدم للدخول *</label>
                  <input
                    type="text"
                    value={newUsername}
                    onChange={(e) => setNewUsername(e.target.value)}
                    placeholder="اسم المستخدم"
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-base sm:text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 font-mono outline-none focus:bg-white dark:focus:bg-slate-800 focus:ring-2 focus:ring-emerald-500"
                    required
                  />
                </div>
              </div>

              {/* Password & ID */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">كلمة المرور *</label>
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="كلمة المرور"
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-base sm:text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 font-mono outline-none focus:bg-white dark:focus:bg-slate-800 focus:ring-2 focus:ring-emerald-500"
                    required
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    {newRole === 'student' ? 'السجل المدني / الرقم الأكاديمي *' : 'السجل المدني / الرقم الوظيفي *'}
                  </label>
                  <input
                    type="text"
                    value={newIdOrBarcode}
                    onChange={(e) => setNewIdOrBarcode(e.target.value)}
                    placeholder="مثال: 10xxxxxxxx"
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-base sm:text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 font-mono outline-none focus:bg-white dark:focus:bg-slate-800 focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              {/* Section / Dept (Students get grade & section, Teachers get none) */}
              {newRole === 'student' ? (
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">الصف (من 1 إلى 3) *</label>
                    <select
                      value={newGrade}
                      onChange={(e) => setNewGrade(e.target.value as any)}
                      className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-slate-100 font-bold outline-none focus:bg-white dark:focus:bg-slate-800 focus:ring-2 focus:ring-emerald-500 cursor-pointer"
                    >
                      <option value="1">الصف 1 (الأول الثانوي)</option>
                      <option value="2">الصف 2 (الثاني الثانوي)</option>
                      <option value="3">الصف 3 (الثالث الثانوي)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">الشعبة (من 1 إلى 6) *</label>
                    <select
                      value={newSection}
                      onChange={(e) => setNewSection(e.target.value as any)}
                      className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-slate-100 font-bold outline-none focus:bg-white dark:focus:bg-slate-800 focus:ring-2 focus:ring-emerald-500 cursor-pointer"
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
              ) : newRole === 'teacher' || newIsTeacher ? (
                <div className="bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800/60 rounded-xl px-3.5 py-2.5 text-[11px] font-bold text-sky-800 dark:text-sky-200">
                  المعلم لا يرتبط بفصل أو شعبة دراسية.
                </div>
              ) : (
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    المسمى الإداري / القسم (اختياري)
                  </label>
                  <input
                    type="text"
                    value={newGradeSection}
                    onChange={(e) => setNewGradeSection(e.target.value)}
                    placeholder="المسمى الإداري أو القسم"
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-base sm:text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none focus:bg-white dark:focus:bg-slate-800 focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              )}

              {/* Phone & Email (Optional) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    رقم الجوال (05xxxxxxxx)
                  </label>
                  <input
                    type="text"
                    value={newPhone}
                    onChange={(e) => setNewPhone(e.target.value)}
                    placeholder="05xxxxxxxx"
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-base sm:text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 font-mono outline-none focus:bg-white dark:focus:bg-slate-800 focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">البريد الإلكتروني (اختياري)</label>
                  <input
                    type="email"
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder="البريد الإلكتروني"
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-base sm:text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 font-mono outline-none focus:bg-white dark:focus:bg-slate-800 focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              {/* Optional Search-Only toggle in Add Modal */}
              {(isAdmin || isManager) && (newRole === 'student') && (
                <label className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition ${
                  newIsSearchOnly
                    ? 'bg-purple-50 dark:bg-purple-950/40 border-purple-300 dark:border-purple-700 ring-1 ring-purple-300 dark:ring-purple-700'
                    : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                }`}>
                  <input
                    type="checkbox"
                    checked={newIsSearchOnly}
                    onChange={(e) => setNewIsSearchOnly(e.target.checked)}
                    className="rounded text-purple-600 focus:ring-purple-500 w-4 h-4 cursor-pointer mt-0.5"
                  />
                  <div>
                    <span className="font-bold text-xs text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                      <Search className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                      <span>تحديد كـ حساب خاص بالبحث فقط مباشرة</span>
                    </span>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 block mt-0.5">
                      يتيح للطالب الدخول والبحث في فهرس الكتب ومعرفة الرفوف دون صلاحية تقديم طلبات استعارة.
                    </span>
                  </div>
                </label>
              )}

              {/* Optional Reading Group toggle in Add Modal */}
              {(isAdmin || isManager || isLibrarian) && !newIsSearchOnly && newRole !== 'search_only' && (
                <label className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition ${
                  newIsReadingGroup
                    ? 'bg-teal-50 dark:bg-teal-950/40 border-teal-300 dark:border-teal-700 ring-1 ring-teal-300 dark:ring-teal-700'
                    : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                }`}>
                  <input
                    type="checkbox"
                    checked={newIsReadingGroup}
                    onChange={(e) => setNewIsReadingGroup(e.target.checked)}
                    className="rounded text-teal-600 focus:ring-teal-500 w-4 h-4 cursor-pointer mt-0.5"
                  />
                  <div>
                    <span className="font-bold text-xs text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                      <BookOpen className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                      <span>تعيين الحساب ضمن «{readingGroupName}»</span>
                    </span>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 block mt-0.5">
                      إدراج الحساب في قائمة {readingGroupName} ليتمكن من الوصول للمحتوى والاقتباسات المخصصة لأعضاء المجموعة.
                    </span>
                  </div>
                </label>
              )}

              {/* Actions */}
              <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                >
                  إلغاء
                </button>

                <button
                  type="submit"
                  disabled={isSubmittingNewUser}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-5 py-2.5 rounded-xl shadow-xs transition flex items-center gap-1.5 disabled:bg-slate-400 dark:disabled:bg-slate-700 cursor-pointer"
                >
                  {isSubmittingNewUser ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4" />
                  )}
                  <span>حفظ وإضافة الحساب</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Patron History Modal */}
      {patronHistoryModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 dark:bg-slate-950/80 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-2xl max-w-2xl w-full shadow-2xl overflow-hidden border border-slate-200 dark:border-slate-800 animate-in slide-in-from-bottom sm:slide-in-from-bottom-0 sm:zoom-in-95 duration-200 max-h-[90dvh] flex flex-col">
            <div className="bg-slate-900 dark:bg-slate-950 text-white p-4 flex items-center justify-between shrink-0">
              <div>
                <h4 className="text-sm font-bold flex items-center gap-2">
                  <History className="w-4 h-4 text-blue-400" />
                  <span>سجل إعارات المستعير: {patronHistoryModal.full_name}</span>
                </h4>
                <div className="flex items-center gap-2 text-xs text-slate-400 flex-wrap mt-0.5">
                  <span>اسم المستخدم: <strong className="text-slate-300 font-mono">{patronHistoryModal.username}</strong></span>
                  {patronHistoryModal.student_id && (
                    <span>• السجل المدني: <strong className="text-slate-300 font-mono">{patronHistoryModal.student_id}</strong></span>
                  )}
                  {patronHistoryModal.phone && (
                    <span>• رقم الجوال: <strong className="text-slate-300 font-mono">{patronHistoryModal.phone}</strong></span>
                  )}
                </div>
              </div>
              <button
                onClick={() => setPatronHistoryModal(null)}
                className="text-slate-400 hover:text-white w-8 h-8 flex items-center justify-center rounded-full hover:bg-white/10 text-base cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="p-4 sm:p-6 overflow-y-auto flex-1 overscroll-contain">
              {loadingHistory ? (
                <p className="text-center py-8 text-xs text-slate-400 dark:text-slate-500">جاري تحميل سجل الإعارات...</p>
              ) : patronLoans.length === 0 ? (
                <p className="text-center py-8 text-xs text-slate-400 dark:text-slate-500">لا توجد عمليات إعارة سابقة مسجلة لهذا المستعير.</p>
              ) : (
                <div className="space-y-3">
                  {patronLoans.map((loan) => (
                    <div
                      key={loan.id}
                      className="bg-slate-50 dark:bg-slate-800/70 p-3 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-between text-xs"
                    >
                      <div>
                        <strong className="text-slate-900 dark:text-slate-100 block">{loan.book_title}</strong>
                        <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                          <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">رقم الإعارة: #{loan.id}</span>
                          {loan.loan_type === 'internal' ? (
                            <span className="text-[10px] font-bold text-amber-800 dark:text-amber-300 bg-amber-100 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-800 px-1.5 py-0.5 rounded-full">
                              استعارة داخلية (قاعة المكتبة)
                            </span>
                          ) : (
                            <span className="text-[10px] font-bold text-blue-800 dark:text-blue-300 bg-blue-100 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 px-1.5 py-0.5 rounded-full">
                              استعارة خارجية (للمنزل)
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
                          تاريخ الإعارة: {loan.borrow_date} • تاريخ الاستحقاق: {loan.due_date}
                        </div>
                      </div>

                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          loan.status === 'returned'
                            ? 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300'
                            : loan.status === 'overdue'
                            ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300'
                            : 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                        }`}
                      >
                        {loan.status === 'returned'
                          ? 'تم الإرجاع'
                          : loan.status === 'overdue'
                          ? 'متأخر'
                          : 'مستعار حالياً'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-slate-50 dark:bg-slate-800/60 px-4 sm:px-6 py-3 border-t border-slate-200 dark:border-slate-800 text-right shrink-0 safe-bottom">
              <button
                onClick={() => setPatronHistoryModal(null)}
                className="text-xs bg-slate-800 hover:bg-slate-900 dark:bg-slate-700 dark:hover:bg-slate-600 text-white font-semibold px-5 py-2.5 rounded-xl cursor-pointer"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Student/Patron Modal (All Fields Editable by Librarian & Supervisor) */}
      {editingPatron && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 dark:bg-slate-950/80 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-2xl max-w-lg w-full shadow-2xl overflow-hidden border border-slate-200 dark:border-slate-800 animate-in slide-in-from-bottom sm:slide-in-from-bottom-0 sm:zoom-in-95 duration-200 max-h-[92dvh] flex flex-col">
            {/* Modal Header */}
            <div className="bg-slate-900 dark:bg-slate-950 text-white p-4 sm:p-5 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center text-emerald-400">
                  <Edit2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-sm sm:text-base">تعديل بيانات الطالب / المستعير</h3>
                  <p className="text-xs text-slate-300">
                    تعديل وتحديث كافة معلومات الحساب ({editingPatron.full_name})
                  </p>
                </div>
              </div>

              <button
                onClick={() => setEditingPatron(null)}
                className="w-8 h-8 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white flex items-center justify-center transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <form onSubmit={handleEditUserSubmit} className="p-4 sm:p-6 space-y-4 overflow-y-auto flex-1 overscroll-contain text-xs safe-bottom">
              {editError && (
                <div className="bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-xl p-3 flex items-center gap-2 text-rose-700 dark:text-rose-300 text-xs">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{editError}</span>
                </div>
              )}

              {editSuccess && (
                <div className="bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-xl p-3 flex items-center gap-2 text-emerald-700 dark:text-emerald-300 text-xs">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{editSuccess}</span>
                </div>
              )}

              {/* Patron Profile Picture */}
              <div className="flex items-center justify-between gap-3 p-3 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl">
                <div className="flex items-center gap-3">
                  <UserAvatar
                    user={{ ...editingPatron, full_name: editFullName || editingPatron.full_name, avatar_url: editAvatarUrl }}
                    sizeClass="w-12 h-12"
                    roundedClass="rounded-xl"
                    textClass="text-base font-bold"
                  />
                  <div>
                    <span className="font-bold text-slate-800 dark:text-slate-100 text-xs block">الصورة الشخصية للحساب</span>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400">تظهر في بطاقة المستعير والملف الشخصي</span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <label className="bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold px-3 py-1.5 rounded-lg cursor-pointer transition">
                    <span>{editAvatarUrl ? 'تغيير' : 'رفع صورة'}</span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (!file) return;
                        try {
                          const dataUrl = await processAvatarFile(file);
                          setEditAvatarUrl(dataUrl);
                          setEditError(null);
                        } catch (err: any) {
                          setEditError(err?.message || 'تعذر معالجة الصورة');
                        }
                      }}
                    />
                  </label>
                  {editAvatarUrl && (
                    <button
                      type="button"
                      onClick={() => setEditAvatarUrl('')}
                      className="bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800 text-[11px] font-bold px-2.5 py-1.5 rounded-lg cursor-pointer hover:bg-rose-100 transition"
                    >
                      إزالة
                    </button>
                  )}
                </div>
              </div>

              {/* Login Disabled Notice Banner */}
              {editingPatron.login_enabled === false && (
                <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 rounded-xl p-3 text-xs text-amber-900 dark:text-amber-200 space-y-1">
                  <div className="flex items-center gap-1.5 font-bold">
                    <Lock className="w-4 h-4 text-amber-700 dark:text-amber-400" />
                    <span>تسجيل الدخول معطّل لهذا الحساب حالياً</span>
                  </div>
                  <p className="text-[11px] text-amber-800 dark:text-amber-300 leading-relaxed">
                    تم إنشاء هذا الحساب مسبقاً من مكتب الإعارة دون تحديد كلمة مرور. يمكنك الآن تعيين اسم مستخدم وكلمة مرور جديدة وتفعيل تسجيل دخوله ليتمكن الطالب من الدخول إلى حسابه.
                  </p>
                </div>
              )}

              {/* Login Enabled Toggle */}
              <label className="flex items-center gap-2.5 p-3 bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl cursor-pointer">
                <input
                  type="checkbox"
                  checked={editLoginEnabled}
                  onChange={(e) => setEditLoginEnabled(e.target.checked)}
                  className="rounded text-blue-600 focus:ring-blue-500 w-4 h-4 cursor-pointer"
                />
                <div>
                  <span className="font-bold text-slate-800 dark:text-slate-200 text-xs block">
                    {editLoginEnabled ? '✓ تسجيل الدخول مفعّل للحساب' : '🔒 تسجيل الدخول معطّل للحساب'}
                  </span>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 block">
                    {editLoginEnabled
                      ? 'يمكن للمستعير تسجيل الدخول للنظام بالاسم وكلمة المرور'
                      : 'الحساب مخصص للإعارة المباشرة فقط من مكتب الإعارة دون تسجيل دخول'}
                  </span>
                </div>
              </label>

              {/* Search-Only Account Toggle */}
              {(isAdmin || isManager) && (
                <label className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition ${
                  editIsSearchOnly
                    ? 'bg-purple-50/80 dark:bg-purple-950/40 border-purple-300 dark:border-purple-700 ring-1 ring-purple-300 dark:ring-purple-700 text-purple-950 dark:text-purple-100'
                    : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100/70 dark:hover:bg-slate-800'
                }`}>
                  <input
                    type="checkbox"
                    checked={editIsSearchOnly}
                    onChange={(e) => setEditIsSearchOnly(e.target.checked)}
                    className="rounded text-purple-600 focus:ring-purple-500 w-4 h-4 cursor-pointer mt-0.5"
                  />
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <Search className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                      <span className="font-bold text-xs block">
                        {editIsSearchOnly ? '✓ محدد كـ حساب خاص بالبحث فقط' : 'تحديد هذا الحساب كـ حساب بحث فقط'}
                      </span>
                      {editIsSearchOnly && (
                        <span className="bg-purple-600 text-white text-[10px] font-bold px-2 py-0.2 rounded-full">
                          بحث فقط
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 block mt-1 leading-relaxed">
                      {editIsSearchOnly
                        ? 'تم تقييد الحساب: يتيح للمستخدم البحث وتصفح الفهرس الآلي ومعرفة أماكن الرفوف وتوفر النسخ، دون صلاحيات تقديم طلبات استعارة.'
                        : 'حساب مستعير طبيعي يملك إمكانية طلب استعارة الكتب.'}
                    </span>
                  </div>
                </label>
              )}

              {/* Reading Group Membership Toggle */}
              {(isAdmin || isManager || isLibrarian) && !editIsSearchOnly && (
                <label className={`flex items-start gap-3 p-3.5 rounded-xl border cursor-pointer transition ${
                  editIsReadingGroup
                    ? 'bg-teal-50/80 dark:bg-teal-950/40 border-teal-300 dark:border-teal-700 ring-1 ring-teal-300 dark:ring-teal-700 text-teal-950 dark:text-teal-100'
                    : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100/70 dark:hover:bg-slate-800'
                }`}>
                  <input
                    type="checkbox"
                    checked={editIsReadingGroup}
                    onChange={(e) => setEditIsReadingGroup(e.target.checked)}
                    className="rounded text-teal-600 focus:ring-teal-500 w-4 h-4 cursor-pointer mt-0.5"
                  />
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <BookOpen className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                      <span className="font-bold text-xs block">
                        {editIsReadingGroup ? `✓ عضو في ${readingGroupName}` : `تعيين ضمن «${readingGroupName}»`}
                      </span>
                      {editIsReadingGroup && (
                        <span className="bg-teal-600 text-white text-[10px] font-bold px-2 py-0.2 rounded-full">
                          {readingGroupName}
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 block mt-1 leading-relaxed">
                      {editIsReadingGroup
                        ? `هذا الحساب مُدرج حالياً ضمن ${readingGroupName} ويمكنه الاطلاع على اقتباسات المجموعة عند تفعيل الصلاحية.`
                        : `قم بتفعيل هذا الخيار لإدراج الطالب أو المستعير في ${readingGroupName}.`}
                    </span>
                  </div>
                </label>
              )}

              {/* Role Selection */}
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1.5">نوع الحساب / الرتبة</label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  <label
                    className={`flex items-center gap-2 p-2.5 rounded-xl border cursor-pointer transition ${
                      editRole === 'student'
                        ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-950/40 ring-1 ring-blue-500 text-blue-900 dark:text-blue-200 font-bold'
                        : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                    }`}
                  >
                    <input
                      type="radio"
                      name="edit_role"
                      value="student"
                      checked={editRole === 'student'}
                      onChange={() => {
                        setEditRole('student');
                        setEditIsTeacher(false);
                      }}
                      className="text-blue-600"
                    />
                    <GraduationCap className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                    <span>طالب مستعير</span>
                  </label>

                  <label
                    className={`flex items-center gap-2 p-2.5 rounded-xl border cursor-pointer transition ${
                      editRole === 'teacher'
                        ? 'border-amber-500 bg-amber-50/70 dark:bg-amber-950/40 ring-1 ring-amber-500 text-amber-900 dark:text-amber-200 font-bold'
                        : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                    }`}
                  >
                    <input
                      type="radio"
                      name="edit_role"
                      value="teacher"
                      checked={editRole === 'teacher'}
                      onChange={() => {
                        setEditRole('teacher');
                        setEditIsTeacher(true);
                        setEditGradeSection('');
                      }}
                      className="text-amber-600"
                    />
                    <Briefcase className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <span>معلم / كادر</span>
                  </label>

                  <label
                    className={`flex items-center gap-2 p-2.5 rounded-xl border cursor-pointer transition ${
                      editRole === 'librarian'
                        ? 'border-teal-500 bg-teal-50/70 dark:bg-teal-950/40 ring-1 ring-teal-500 text-teal-900 dark:text-teal-200 font-bold'
                        : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                    }`}
                  >
                    <input
                      type="radio"
                      name="edit_role"
                      value="librarian"
                      checked={editRole === 'librarian'}
                      onChange={() => {
                        if (editRole === 'student') setEditIsTeacher(false);
                        if (/الصف|شعبة/.test(editGradeSection)) setEditGradeSection('');
                        setEditRole('librarian');
                      }}
                      className="text-teal-600"
                    />
                    <BookCheck className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                    <span>موظف إعارة</span>
                  </label>

                  {(isAdmin || isManager) && (
                    <label
                      className={`flex items-center gap-2 p-2.5 rounded-xl border cursor-pointer transition ${
                        editRole === 'manager'
                          ? 'border-amber-500 bg-amber-50/70 dark:bg-amber-950/40 ring-1 ring-amber-500 text-amber-900 dark:text-amber-200 font-bold'
                          : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                      }`}
                    >
                      <input
                        type="radio"
                        name="edit_role"
                        value="manager"
                        checked={editRole === 'manager'}
                        onChange={() => {
                          if (editRole === 'student') setEditIsTeacher(false);
                          if (/الصف|شعبة/.test(editGradeSection)) setEditGradeSection('');
                          setEditRole('manager');
                        }}
                        className="text-amber-600"
                      />
                      <ShieldCheck className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                      <span>مسؤول مكتبة</span>
                    </label>
                  )}

                  {editingPatron.role === 'admin' && (
                    <label
                      className={`flex items-center gap-2 p-2.5 rounded-xl border cursor-pointer transition border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/40 ring-1 ring-indigo-500 text-indigo-900 dark:text-indigo-200 font-bold`}
                    >
                      <input
                        type="radio"
                        name="edit_role"
                        value="admin"
                        checked={editRole === 'admin'}
                        onChange={() => setEditRole('admin')}
                        className="text-indigo-600"
                      />
                      <Shield className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                      <span>مشرف عام (خاص بالسكربت)</span>
                    </label>
                  )}
                </div>

                {(editRole === 'manager' || editRole === 'librarian' || editRole === 'admin') && (isAdmin || isManager) && (
                  <label
                    className={`flex items-start gap-2.5 p-3 rounded-xl border cursor-pointer transition mt-2 ${
                      editIsTeacher
                        ? 'bg-sky-50 dark:bg-sky-950/40 border-sky-400 dark:border-sky-700 ring-1 ring-sky-400 dark:ring-sky-700'
                        : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={editIsTeacher}
                      onChange={(e) => {
                        setEditIsTeacher(e.target.checked);
                        if (e.target.checked) setEditGradeSection('');
                      }}
                      className="rounded text-sky-600 focus:ring-sky-500 w-4 h-4 cursor-pointer mt-0.5"
                    />
                    <div>
                      <span className="font-bold text-xs text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                        <Briefcase className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
                        <span>تعيين هذا الحساب كـ معلم أيضاً</span>
                      </span>
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 block mt-0.5">
                        يحتفظ الحساب بصلاحية {editRole === 'admin' ? 'المشرف العام' : editRole === 'manager' ? 'مسؤول المكتبة' : 'موظف الإعارة'} مع صفته كمعلم (بدون فصل وشعبة).
                      </span>
                    </div>
                  </label>
                )}
              </div>

              {/* Status & Max Borrow Limit */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 bg-slate-50 dark:bg-slate-800/70 rounded-xl border border-slate-200/70 dark:border-slate-700">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">حالة الحساب</label>
                  <select
                    value={editStatus}
                    onChange={(e) => setEditStatus(e.target.value as 'active' | 'suspended')}
                    className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-lg px-3 py-2 text-slate-900 dark:text-slate-100 font-bold outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    <option value="active">مفعّل ونشط (يسمح بالاستعارة)</option>
                    <option value="suspended">موقوف مؤقتاً (حظر الاستعارة)</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">الحد الأقصى للإعارة (كتب)</label>
                  <input
                    type="number"
                    min="1"
                    max="100"
                    value={editMaxBorrowLimit}
                    onChange={(e) => setEditMaxBorrowLimit(Number(e.target.value))}
                    className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-lg px-3 py-2 text-base sm:text-xs text-slate-900 dark:text-slate-100 font-mono outline-none focus:ring-2 focus:ring-emerald-500"
                    required
                  />
                </div>
              </div>

              {/* Name & Username */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">الاسم الكامل *</label>
                  <input
                    type="text"
                    value={editFullName}
                    onChange={(e) => setEditFullName(e.target.value)}
                    placeholder="الاسم الكامل"
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-base sm:text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none focus:bg-white dark:focus:bg-slate-800 focus:ring-2 focus:ring-emerald-500"
                    required
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">اسم المستخدم للدخول *</label>
                  <input
                    type="text"
                    value={editUsername}
                    onChange={(e) => setEditUsername(e.target.value)}
                    placeholder="اسم المستخدم"
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-base sm:text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 font-mono outline-none focus:bg-white dark:focus:bg-slate-800 focus:ring-2 focus:ring-emerald-500"
                    required
                  />
                </div>
              </div>

              {/* Password & Academic ID */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    كلمة المرور الجديدة
                    <span className="text-slate-400 dark:text-slate-500 font-normal text-[11px] mr-1">(اتركها فارغة لعدم التغيير)</span>
                  </label>
                  <input
                    type="password"
                    value={editPassword}
                    onChange={(e) => setEditPassword(e.target.value)}
                    placeholder="تغيير كلمة المرور..."
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-base sm:text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 font-mono outline-none focus:bg-white dark:focus:bg-slate-800 focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    {editRole === 'student' ? 'السجل المدني / الرقم الأكاديمي' : 'السجل المدني / الرقم الوظيفي'}
                  </label>
                  <input
                    type="text"
                    value={editStudentId}
                    onChange={(e) => setEditStudentId(e.target.value)}
                    placeholder="مثال: 10xxxxxxxx"
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-base sm:text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 font-mono outline-none focus:bg-white dark:focus:bg-slate-800 focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              {/* Grade Section / Department (Hidden for teachers) */}
              {editRole === 'student' ? (
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">الصف (من 1 إلى 3) *</label>
                    <select
                      value={editGrade}
                      onChange={(e) => setEditGrade(e.target.value as any)}
                      className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-slate-100 font-bold outline-none focus:bg-white dark:focus:bg-slate-800 focus:ring-2 focus:ring-emerald-500 cursor-pointer"
                    >
                      <option value="1">الصف 1 (الأول الثانوي)</option>
                      <option value="2">الصف 2 (الثاني الثانوي)</option>
                      <option value="3">الصف 3 (الثالث الثانوي)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">الشعبة (من 1 إلى 6) *</label>
                    <select
                      value={editSection}
                      onChange={(e) => setEditSection(e.target.value as any)}
                      className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-900 dark:text-slate-100 font-bold outline-none focus:bg-white dark:focus:bg-slate-800 focus:ring-2 focus:ring-emerald-500 cursor-pointer"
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
              ) : editRole === 'teacher' || editIsTeacher ? (
                <div className="bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800/60 rounded-xl px-3.5 py-2.5 text-[11px] font-bold text-sky-800 dark:text-sky-200">
                  المعلم لا يرتبط بفصل أو شعبة دراسية.
                </div>
              ) : (
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">
                    المسمى الإداري / القسم (اختياري)
                  </label>
                  <input
                    type="text"
                    value={editGradeSection}
                    onChange={(e) => setEditGradeSection(e.target.value)}
                    placeholder="المسمى الإداري أو القسم"
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-base sm:text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none focus:bg-white dark:focus:bg-slate-800 focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              )}

              {/* Phone & Email */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">رقم الجوال (05xxxxxxxx)</label>
                  <input
                    type="text"
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                    placeholder="05xxxxxxxx"
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-base sm:text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 font-mono outline-none focus:bg-white dark:focus:bg-slate-800 focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-300 mb-1">البريد الإلكتروني</label>
                  <input
                    type="email"
                    value={editEmail}
                    onChange={(e) => setEditEmail(e.target.value)}
                    placeholder="البريد الإلكتروني"
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-base sm:text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 font-mono outline-none focus:bg-white dark:focus:bg-slate-800 focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              {/* Actions */}
              <div className="pt-3 flex items-center justify-end gap-2 border-t border-slate-100 dark:border-slate-800 shrink-0">
                <button
                  type="button"
                  onClick={() => setEditingPatron(null)}
                  className="px-4 py-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                >
                  إلغاء
                </button>

                <button
                  type="submit"
                  disabled={isSubmittingEdit}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-6 py-2 rounded-xl shadow-xs transition flex items-center gap-1.5 disabled:bg-slate-400 dark:disabled:bg-slate-700 cursor-pointer"
                >
                  {isSubmittingEdit ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4" />
                  )}
                  <span>حفظ وتحديث البيانات</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Permanent Delete Account Confirmation Modal (Super Admin Only) */}
      {isAdmin && deleteConfirmPatron && (
        <div className="fixed inset-0 z-50 bg-slate-900/65 dark:bg-slate-950/80 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-2xl max-w-md w-full shadow-2xl overflow-hidden border border-rose-200 dark:border-rose-900/70 animate-in slide-in-from-bottom sm:slide-in-from-bottom-0 sm:zoom-in-95 duration-200">
            <div className="bg-rose-600 text-white p-4 sm:p-5 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-white/20 flex items-center justify-center">
                  <Trash2 className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold">تأكيد حذف الحساب نهائياً</h3>
                  <p className="text-[11px] text-rose-100">إجراء مقتصر على المشرف العام</p>
                </div>
              </div>
              <button
                type="button"
                disabled={isDeletingPatron}
                onClick={() => {
                  setDeleteConfirmPatron(null);
                  setDeleteError(null);
                }}
                className="text-rose-100 hover:text-white p-1 rounded-lg hover:bg-white/10 transition cursor-pointer disabled:opacity-50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-xl p-3.5 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-900 dark:text-slate-100 text-sm">{deleteConfirmPatron.full_name}</span>
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-200">
                    {deleteConfirmPatron.role === 'admin'
                      ? 'مشرف عام'
                      : deleteConfirmPatron.role === 'manager'
                      ? 'مسؤول مكتبة'
                      : deleteConfirmPatron.role === 'librarian'
                      ? 'موظف إعارة'
                      : deleteConfirmPatron.role === 'teacher'
                      ? 'معلم'
                      : deleteConfirmPatron.is_search_only || deleteConfirmPatron.role === 'search_only'
                      ? 'حساب بحث فقط'
                      : 'طالب'}
                  </span>
                </div>
                <p className="text-slate-500 dark:text-slate-400 font-mono">اسم المستخدم: {deleteConfirmPatron.username}</p>
                {deleteConfirmPatron.student_id && (
                  <p className="text-slate-500 dark:text-slate-400 font-mono">الرقم/السجل: {deleteConfirmPatron.student_id}</p>
                )}
              </div>

              <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 rounded-xl p-3 flex items-start gap-2.5 leading-relaxed">
                <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <span>
                  سيتم حذف هذا الحساب وطلبات الاستعارة المرتبطة به بشكل دائم ولا يمكن التراجع عن ذلك.
                  إذا كان لدى الحساب كتب مستعارة لم تُرجع بعد، فلن يسمح النظام بحذفه حتى يتم إرجاعها.
                </span>
              </div>

              {deleteError && (
                <div className="bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 rounded-xl p-3 flex items-start gap-2 font-bold">
                  <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                  <span>{deleteError}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  disabled={isDeletingPatron}
                  onClick={() => {
                    setDeleteConfirmPatron(null);
                    setDeleteError(null);
                  }}
                  className="px-4 py-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 font-bold transition cursor-pointer disabled:opacity-50"
                >
                  إلغاء
                </button>
                <button
                  type="button"
                  disabled={isDeletingPatron}
                  onClick={handleConfirmDeletePatron}
                  className="bg-rose-600 hover:bg-rose-700 text-white font-bold px-5 py-2 rounded-xl shadow-xs transition flex items-center gap-1.5 disabled:bg-slate-400 dark:disabled:bg-slate-700 cursor-pointer"
                >
                  {isDeletingPatron ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <Trash2 className="w-4 h-4" />
                  )}
                  <span>تأكيد الحذف النهائي</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
