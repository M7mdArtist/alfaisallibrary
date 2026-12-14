import React, { useState, useEffect } from 'react';
import {
  Settings,
  User,
  Sliders,
  Smartphone,
  Mail,
  Lock,
  KeyRound,
  CheckCircle2,
  AlertCircle,
  X,
  CreditCard,
  Printer,
  Sparkles,
  BookOpen,
  Award,
  Check,
  Calendar,
  Home,
  School,
  ShieldCheck,
  QrCode,
  RotateCcw,
  Eye,
  Type,
  Palette,
  Sun,
  Coffee,
  LayoutGrid,
  List,
  Rows,
  Volume2,
  VolumeX,
  FileText,
  Target,
  Bookmark,
  Share2,
  Download,
  Star,
  Compass,
  Search,
  CheckSquare,
  Square
} from 'lucide-react';
import { getUserRoleLabel, isStudentAccount } from '../utils/userRoles';
import { User as UserType, Book, BorrowRecord, BorrowRequest } from '../types';
import { getStoredAuthHeaders } from '../utils/authInterceptor';
import { AvatarUploaderControl } from './AvatarUploaderControl';
import { UserAvatar } from './UserAvatar';

export interface StudentPreferences {
  defaultLoanType: 'external' | 'internal';
  reminderDays: '1' | '2' | '3' | '0' | 'off';
  fontSize: 'small' | 'normal' | 'large' | 'xlarge';
  fontFamily: 'sans' | 'naskh' | 'amiri';
  colorTheme: 'light' | 'warm';
  accentColor: 'blue' | 'emerald' | 'violet' | 'amber' | 'rose';
  defaultSort: 'shelf' | 'newest' | 'available' | 'title';
  cardDensity: 'grid' | 'compact' | 'minimal';
  cardColorStyle: 'navy' | 'emerald' | 'gold' | 'carbon' | 'ruby' | 'purple';
  cardHonorTitle: string;
  cardBarcodeType: 'barcode' | 'qr' | 'both';
  showPhoneOnCard: boolean;
  defaultRequestNote: string;
  soundAlerts: boolean;
  readingTarget: number;
  favoriteGenres: string[];
  showDeweyOnCards: boolean;
}

interface StudentSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: UserType | null;
  studentLoans: BorrowRecord[];
  studentRequests: BorrowRequest[];
  onUpdateUser?: (updated: UserType) => void;
  onPreferencesChange?: (prefs: StudentPreferences) => void;
  librarySettings?: Record<string, any> | null;
}

export const StudentSettingsModal: React.FC<StudentSettingsModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  studentLoans,
  studentRequests,
  onUpdateUser,
  onPreferencesChange,
  librarySettings,
}) => {
  // Visibility Flags set by Library Administrators:
  const showProfileTab = librarySettings?.student_show_profile !== 'false';
  const showGoalsTab = librarySettings?.student_show_goals !== 'false';
  const showThemeTab = librarySettings?.student_show_theme !== 'false';
  const showPreferencesTab = librarySettings?.student_show_preferences !== 'false';
  const showCardTab = librarySettings?.student_show_card !== 'false';
  const showPassportTab = librarySettings?.student_show_passport !== 'false';
  const showPasswordTab = librarySettings?.student_show_password !== 'false';

  const isStudentRole = isStudentAccount(currentUser);
  const allowProfileEdit = !isStudentRole || ((librarySettings?.student_allow_profile_edit !== 'false') && (librarySettings?.allow_student_edit_phone !== 'false'));
  const allowAvatarChange = !isStudentRole || librarySettings?.student_allow_avatar_change !== 'false';
  const allowGoalsEdit = !isStudentRole || librarySettings?.student_allow_goals_edit !== 'false';
  const allowThemeChange = !isStudentRole || librarySettings?.student_allow_theme_change !== 'false';
  const allowDensityChange = !isStudentRole || librarySettings?.student_allow_density_change !== 'false';
  const allowDeweyToggle = !isStudentRole || librarySettings?.student_allow_dewey_toggle !== 'false';
  const allowLoanType = !isStudentRole || librarySettings?.student_allow_loan_type !== 'false';
  const allowReminderDays = !isStudentRole || librarySettings?.student_allow_reminder_days !== 'false';
  const allowSoundToggle = !isStudentRole || librarySettings?.student_allow_sound_toggle !== 'false';
  const allowCardCustomization = !isStudentRole || librarySettings?.student_allow_card_customization !== 'false';
  const allowCardPrint = !isStudentRole || librarySettings?.portal_allow_card_print !== 'false';
  const allowReadingCertificate = !isStudentRole || librarySettings?.portal_allow_reading_certificate !== 'false';
  const allowPasswordChange = !isStudentRole || librarySettings?.student_allow_password_change !== 'false';

  const availableTabs = [
    { id: 'profile' as const, label: 'بياناتي وهويتي', icon: User, show: showProfileTab },
    { id: 'goals' as const, label: 'أهدافي القرائية', icon: Target, show: showGoalsTab },
    { id: 'theme' as const, label: 'المظهر والعرض', icon: Palette, show: showThemeTab },
    { id: 'preferences' as const, label: 'تفضيلات الاستعارة', icon: Sliders, show: showPreferencesTab },
    { id: 'card' as const, label: 'بطاقة الاستعارة', icon: CreditCard, show: showCardTab },
    { id: 'passport' as const, label: 'سجل الإنجاز والشهادة', icon: Award, show: showPassportTab },
    { id: 'password' as const, label: 'أمان الحساب', icon: KeyRound, show: showPasswordTab },
  ].filter((t) => t.show);

  const [activeTab, setActiveTab] = useState<
    'profile' | 'theme' | 'preferences' | 'goals' | 'card' | 'passport' | 'password'
  >('profile');

  // Auto-switch to first available tab if current is hidden by admin
  useEffect(() => {
    if (availableTabs.length > 0 && !availableTabs.some((t) => t.id === activeTab)) {
      setActiveTab(availableTabs[0].id);
    }
  }, [availableTabs, activeTab]);

  // Profile Form State
  const [civilId, setCivilId] = useState(currentUser?.student_id || '');
  const [phone, setPhone] = useState(currentUser?.phone || '');
  const [email, setEmail] = useState(currentUser?.email || '');
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [profileMessage, setProfileMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Student Preferences State (persisted in localStorage)
  const [prefs, setPrefs] = useState<StudentPreferences>(() => {
    const saved = localStorage.getItem(`faisal_student_prefs_${currentUser?.id || 0}`);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        return {
          defaultLoanType: parsed.defaultLoanType || 'external',
          reminderDays: parsed.reminderDays || '3',
          fontSize: parsed.fontSize || 'normal',
          fontFamily: parsed.fontFamily || 'sans',
          colorTheme: parsed.colorTheme === 'warm' ? 'warm' : 'light',
          accentColor: parsed.accentColor || 'blue',
          defaultSort: parsed.defaultSort || 'shelf',
          cardDensity: parsed.cardDensity || 'grid',
          cardColorStyle: parsed.cardColorStyle || 'navy',
          cardHonorTitle: parsed.cardHonorTitle || 'عضو نادي القراءة المدرسي',
          cardBarcodeType: parsed.cardBarcodeType || 'both',
          showPhoneOnCard: parsed.showPhoneOnCard !== undefined ? parsed.showPhoneOnCard : true,
          defaultRequestNote: parsed.defaultRequestNote || '',
          soundAlerts: parsed.soundAlerts !== undefined ? parsed.soundAlerts : true,
          readingTarget: parsed.readingTarget || 5,
          favoriteGenres: parsed.favoriteGenres || ['تاريخ وحضارة وتاريخ المملكة', 'العلوم والفيزياء والفضاء'],
          showDeweyOnCards: parsed.showDeweyOnCards !== undefined ? parsed.showDeweyOnCards : true,
        };
      } catch (e) {
        console.error(e);
      }
    }
    return {
      defaultLoanType: (localStorage.getItem('koha_pref_loan_type') as any) || 'external',
      reminderDays: (localStorage.getItem('koha_pref_reminder_days') as any) || '3',
      fontSize: (localStorage.getItem('koha_pref_font_size') as any) || 'normal',
      fontFamily: 'sans',
      colorTheme: 'light',
      accentColor: 'blue',
      defaultSort: 'shelf',
      cardDensity: 'grid',
      cardColorStyle: 'navy',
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

  const [prefsSaveNotice, setPrefsSaveNotice] = useState(false);

  // Change Password State
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [passwordMessage, setPasswordMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Certificate Modal State
  const [showCertificateView, setShowCertificateView] = useState(false);

  useEffect(() => {
    if (currentUser) {
      setCivilId(currentUser.student_id || '');
      setPhone(currentUser.phone || '');
      setEmail(currentUser.email || '');
    }
  }, [currentUser]);

  if (!isOpen || !currentUser) return null;

  // Handle Profile Update
  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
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
          student_id: civilId.trim(),
          phone: phone.trim(),
          email: email.trim(),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'تعذر تحديث البيانات');
      }

      setProfileMessage({ type: 'success', text: 'تم حفظ السجل المدني وبيانات التواصل بنجاح!' });
      if (data.user && onUpdateUser) {
        onUpdateUser(data.user);
      }
      setTimeout(() => setProfileMessage(null), 3500);
    } catch (err: any) {
      setProfileMessage({ type: 'error', text: err.message || 'حدث خطأ أثناء حفظ التعديل' });
    } finally {
      setIsSavingProfile(false);
    }
  };

  // Handle Preferences Change
  const updatePreference = <K extends keyof StudentPreferences>(key: K, value: StudentPreferences[K]) => {
    const updated = { ...prefs, [key]: value };
    setPrefs(updated);
    localStorage.setItem(`faisal_student_prefs_${currentUser.id}`, JSON.stringify(updated));
    localStorage.setItem('koha_pref_loan_type', updated.defaultLoanType);
    localStorage.setItem('koha_pref_reminder_days', updated.reminderDays);
    localStorage.setItem('koha_pref_font_size', updated.fontSize);

    if (onPreferencesChange) {
      onPreferencesChange(updated);
    }

    setPrefsSaveNotice(true);
    setTimeout(() => setPrefsSaveNotice(false), 2000);
  };

  // Handle Password Change
  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPassword || newPassword.trim().length < 4) {
      setPasswordMessage({ type: 'error', text: 'كلمة المرور الجديدة يجب ألا تقل عن 4 خانات' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordMessage({ type: 'error', text: 'كلمة المرور الجديدة وتأكيدها غير متطابقين' });
      return;
    }

    setIsChangingPassword(true);
    setPasswordMessage(null);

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

      setPasswordMessage({
        type: 'success',
        text: 'تم تعيين كلمة المرور الجديدة بنجاح! يمكنك استخدامها لتسجيل الدخول مستقبلاً.',
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err: any) {
      setPasswordMessage({ type: 'error', text: err.message || 'حدث خطأ أثناء حفظ كلمة المرور' });
    } finally {
      setIsChangingPassword(false);
    }
  };

  // Reading achievement stats
  const totalBorrowedCount = studentLoans.length;
  const returnedLoans = studentLoans.filter((l) => l.status === 'returned');
  const onTimeReturns = returnedLoans.filter((l) => {
    if (!l.return_date || !l.due_date) return true;
    return l.return_date <= l.due_date;
  }).length;

  const returnCommitmentRate = returnedLoans.length > 0 ? Math.round((onTimeReturns / returnedLoans.length) * 100) : 100;
  const targetProgress = Math.min(100, Math.round((totalBorrowedCount / (prefs.readingTarget || 5)) * 100));

  // Determine reader badge tier
  let readerTier = { label: 'قارئ مبادر', color: 'text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800/60', count: 1 };
  if (totalBorrowedCount >= 10) {
    readerTier = { label: 'قارئ ماسي متميز', color: 'text-purple-700 dark:text-purple-300 bg-purple-50 dark:bg-purple-950/50 border-purple-200 dark:border-purple-800/60', count: 4 };
  } else if (totalBorrowedCount >= 5) {
    readerTier = { label: 'قارئ ذهبي مواظب', color: 'text-yellow-700 dark:text-yellow-300 bg-yellow-50 dark:bg-yellow-950/50 border-yellow-200 dark:border-yellow-800/60', count: 3 };
  } else if (totalBorrowedCount >= 2) {
    readerTier = { label: 'قارئ فضي نشط', color: 'text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/50 border-blue-200 dark:border-blue-800/60', count: 2 };
  }

  // Print Digital Library Card directly via CSS printable section
  const handlePrintCard = () => {
    window.print();
  };

  // Card theme styling helpers
  let cardBgClass = 'from-blue-950 via-slate-900 to-indigo-950 border-blue-800/50';
  if (prefs.cardColorStyle === 'emerald') {
    cardBgClass = 'from-emerald-950 via-slate-900 to-teal-950 border-emerald-800/50';
  } else if (prefs.cardColorStyle === 'gold') {
    cardBgClass = 'from-amber-950 via-slate-900 to-yellow-950 border-amber-800/50';
  } else if (prefs.cardColorStyle === 'carbon') {
    cardBgClass = 'from-zinc-950 via-slate-900 to-stone-950 border-zinc-700/50';
  } else if (prefs.cardColorStyle === 'ruby') {
    cardBgClass = 'from-rose-950 via-slate-900 to-red-950 border-rose-800/50';
  } else if (prefs.cardColorStyle === 'purple') {
    cardBgClass = 'from-purple-950 via-slate-900 to-indigo-950 border-purple-800/50';
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 dark:bg-slate-950/80 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl max-w-2xl w-full overflow-hidden shadow-2xl border border-slate-200 dark:border-slate-800 animate-in slide-in-from-bottom sm:slide-in-from-bottom-0 sm:zoom-in-95 duration-200 max-h-[92dvh] flex flex-col">
        {/* Top Header */}
        <div className="bg-slate-900 dark:bg-slate-950 text-white pt-2.5 pb-4 px-4 sm:p-5 shrink-0 border-b border-slate-800">
          <div className="sm:hidden w-10 h-1.5 rounded-full bg-slate-600/80 mx-auto mb-2.5" />
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-blue-600 text-white flex items-center justify-center font-bold text-lg shadow-sm shrink-0">
                <Settings className="w-5 h-5 sm:w-6 sm:h-6" />
              </div>
              <div className="min-w-0">
                <h3 className="text-sm sm:text-base font-bold text-white truncate">إعدادات وتفضيلات الطالب</h3>
              </div>
            </div>

            <button
              onClick={onClose}
              className="text-slate-400 hover:text-white w-10 h-10 sm:w-8 sm:h-8 flex items-center justify-center rounded-full hover:bg-white/10 transition cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Sub-tabs Navigation (Controlled by Library Admins) */}
        {availableTabs.length > 0 ? (
          <div className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 flex items-center gap-1 shrink-0 overflow-x-auto scrollbar-none touch-pan-x">
            {availableTabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id as any)}
                  className={`min-h-[44px] py-2.5 px-3 text-xs sm:text-sm font-bold border-b-2 transition flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'border-blue-600 text-blue-700 dark:text-blue-400 bg-white dark:bg-slate-900'
                      : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="p-3 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 text-xs font-bold border-b border-amber-200 dark:border-amber-800/60 flex items-center gap-2">
            <Lock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <span>تم إخفاء أقسام وتبويبات الإعدادات من قِبل إدارة المكتبة المدرسية.</span>
          </div>
        )}

        {/* Modal Body */}
        <div className="p-5 overflow-y-auto flex-1 space-y-4">
          {/* TAB 1: Profile & Contact */}
          {activeTab === 'profile' && (
            <form onSubmit={handleSaveProfile} className="space-y-4 max-w-xl mx-auto py-1">
              {/* Profile Picture Uploader */}
              {allowAvatarChange ? (
                <AvatarUploaderControl user={currentUser} onUserUpdated={onUpdateUser} />
              ) : (
                <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-amber-900 dark:text-amber-200 p-3 rounded-2xl text-xs flex items-center gap-2">
                  <Lock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span>تغيير الصورة الشخصية للطلاب مقفل حالياً من إعدادات إدارة المكتبة.</span>
                </div>
              )}

              {/* Verified School Identity Card */}
              <div className="bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700 rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    <span>الهوية المدرسية الموثقة</span>
                  </span>
                  <span className="text-[11px] bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 font-bold px-2 py-0.5 rounded-full flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                    <span>سجل نظام نور موثق</span>
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs bg-white dark:bg-slate-900 p-3 rounded-xl border border-slate-200/60 dark:border-slate-700/70">
                  <div>
                    <span className="text-slate-400 dark:text-slate-400 block text-[10px]">الاسم الكامل</span>
                    <strong className="text-slate-900 dark:text-slate-100 text-xs">{currentUser.full_name}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 dark:text-slate-400 block text-[10px]">نوع الحساب</span>
                    {(currentUser.is_search_only || currentUser.role === 'search_only') ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-purple-700 dark:text-purple-300 bg-purple-50 dark:bg-purple-950/50 border border-purple-200 dark:border-purple-800/60 px-2 py-0.5 rounded-md mt-0.5">
                        <Search className="w-3 h-3 text-purple-600 dark:text-purple-400" />
                        <span>حساب بحث واستعلام فقط</span>
                      </span>
                    ) : (
                      <strong className="text-slate-900 dark:text-slate-100 text-xs">{getUserRoleLabel(currentUser)}</strong>
                    )}
                  </div>
                  {isStudentAccount(currentUser) && (
                    <div>
                      <span className="text-slate-400 dark:text-slate-400 block text-[10px]">الصف والشعبة</span>
                      <strong className="text-slate-900 dark:text-slate-100 text-xs">{currentUser.grade_section || 'طالب بالمرحلة الثانوية'}</strong>
                    </div>
                  )}
                  <div>
                    <span className="text-slate-400 dark:text-slate-400 block text-[10px]">السجل المدني (الهوية)</span>
                    <strong className="font-mono text-slate-900 dark:text-slate-100 text-xs">{currentUser.student_id || '-'}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400 dark:text-slate-400 block text-[10px]">اسم المستخدم</span>
                    <strong className="font-mono text-slate-900 dark:text-slate-100 text-xs">{currentUser.username}</strong>
                  </div>
                </div>
              </div>

              {/* Editable Contact Info */}
              <div className="bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700 rounded-2xl p-4 space-y-3">
                <h4 className="text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                  <Smartphone className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <span>بيانات التواصل وإشعارات الاستعارة</span>
                </h4>

                {profileMessage && (
                  <div
                    className={`p-3 rounded-xl border text-xs font-bold flex items-center gap-2 ${
                      profileMessage.type === 'success'
                        ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200 border-emerald-300 dark:border-emerald-800/60'
                        : 'bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-200 border-rose-300 dark:border-rose-800/60'
                    }`}
                  >
                    {profileMessage.type === 'success' ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    ) : (
                      <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                    )}
                    <span>{profileMessage.text}</span>
                  </div>
                )}

                {!allowProfileEdit && (
                  <div className="bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-amber-900 dark:text-amber-200 p-2.5 rounded-xl text-xs flex items-center gap-2">
                    <Lock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                    <span>تعديل رقم الجوال والبريد مقفل من قِبل إدارة المدرسة، يرجى مراجعة مشرف المكتبة للتحديث.</span>
                  </div>
                )}

                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      السجل المدني / الهوية الوطنية
                    </label>
                    <input
                      type="text"
                      value={civilId}
                      disabled={!allowProfileEdit}
                      onChange={(e) => setCivilId(e.target.value)}
                      placeholder="10xxxxxxxx"
                      className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 outline-none focus:ring-2 focus:ring-blue-500 font-mono disabled:bg-slate-100 dark:disabled:bg-slate-800/60 disabled:text-slate-500 dark:disabled:text-slate-400 disabled:cursor-not-allowed"
                      dir="ltr"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      رقم الجوال لتلقي إشعارات الإرجاع والواتساب
                    </label>
                    <div className="relative">
                      <input
                        type="tel"
                        value={phone}
                        disabled={!allowProfileEdit}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="05xxxxxxxx"
                        className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 outline-none focus:ring-2 focus:ring-blue-500 font-mono disabled:bg-slate-100 dark:disabled:bg-slate-800/60 disabled:text-slate-500 dark:disabled:text-slate-400 disabled:cursor-not-allowed"
                        dir="ltr"
                      />
                      <span className="absolute left-3 top-2.5 text-[10px] text-slate-400 font-bold">KSA (+966)</span>
                    </div>
                    <span className="text-[10px] text-slate-400 mt-1 block">
                      يُستخدم للتذكير بمواعيد تسليم الكتب وتحديثات طلبات الاستعارة.
                    </span>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      البريد الإلكتروني المعتمد (منصة مدرستي / شخصي)
                    </label>
                    <input
                      type="email"
                      value={email}
                      disabled={!allowProfileEdit}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="student@faisal.edu.sa"
                      className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 outline-none focus:ring-2 focus:ring-blue-500 font-mono disabled:bg-slate-100 dark:disabled:bg-slate-800/60 disabled:text-slate-500 dark:disabled:text-slate-400 disabled:cursor-not-allowed"
                      dir="ltr"
                    />
                  </div>
                </div>

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={!allowProfileEdit || isSavingProfile}
                    className={`w-full font-bold py-2.5 px-4 rounded-xl text-xs transition flex items-center justify-center gap-2 shadow-xs ${
                      allowProfileEdit
                        ? 'bg-blue-600 hover:bg-blue-700 text-white cursor-pointer disabled:opacity-50'
                        : 'bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400 cursor-not-allowed'
                    }`}
                  >
                    {allowProfileEdit ? <Check className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                    <span>
                      {allowProfileEdit
                        ? isSavingProfile ? 'جارٍ الحفظ...' : 'حفظ تعديلات بيانات التواصل'
                        : 'تعديل البيانات مقفل من قِبل المشرف'}
                    </span>
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* TAB 2: Reading Goals & Interests (NEW FREEDOM!) */}
          {activeTab === 'goals' && (
            <div className="space-y-4 max-w-xl mx-auto py-1">
              <div className="bg-gradient-to-r from-blue-600 to-indigo-700 text-white rounded-2xl p-4 shadow-sm space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <Target className="w-5 h-5 text-blue-200" />
                    <div>
                      <h4 className="text-sm font-bold">هدفي القرائي لهذا الفصل الدراسي</h4>
                      <p className="text-[11px] text-blue-100">حدد بنفسك عدد الكتب التي تتطلع لإنجاز قراءتها</p>
                    </div>
                  </div>
                  <span className="text-base font-black bg-white/20 px-3 py-1 rounded-xl">
                    {prefs.readingTarget} كتب
                  </span>
                </div>

                {/* Progress Bar */}
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] text-blue-100 font-bold">
                    <span>المنجز: {totalBorrowedCount} من {prefs.readingTarget}</span>
                    <span>{targetProgress}%</span>
                  </div>
                  <div className="w-full h-2.5 bg-black/20 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-amber-400 rounded-full transition-all duration-500"
                      style={{ width: `${targetProgress}%` }}
                    ></div>
                  </div>
                </div>
              </div>

              {/* Goal Selector Buttons */}
              <div className="bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-amber-500" />
                    <span>اختر أو عدّل هدفك القرائي:</span>
                  </h4>
                  {!allowGoalsEdit && (
                    <span className="text-[10px] bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 font-bold px-2 py-0.5 rounded-full flex items-center gap-1">
                      <Lock className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                      <span>محدد من المشرف</span>
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                  {[3, 5, 8, 12, 20].map((t) => (
                    <button
                      key={t}
                      type="button"
                      disabled={!allowGoalsEdit}
                      onClick={() => updatePreference('readingTarget', t)}
                      className={`min-h-[52px] p-2.5 rounded-xl border text-center transition ${
                        !allowGoalsEdit ? 'cursor-default opacity-80' : 'cursor-pointer'
                      } ${
                        prefs.readingTarget === t
                          ? 'border-blue-600 bg-blue-600 text-white font-bold shadow-xs'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span className="text-sm font-black block">{t}</span>
                      <span className="text-[10px] block opacity-80">كتب</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: Theme, Fonts, Layout & Audio */}
          {activeTab === 'theme' && (
            <div className="space-y-4 max-w-xl mx-auto py-1">
              {/* 1. Interface Theme */}
              <div className="bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700 rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                    <Palette className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                    <span>نمط مظهر الواجهة (Theme)</span>
                  </h4>
                  {!allowThemeChange && (
                    <span className="text-[10px] bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 font-bold px-2 py-0.5 rounded-full flex items-center gap-1">
                      <Lock className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                      <span>السمة معتمدة من الإدارة</span>
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={!allowThemeChange}
                    onClick={() => updatePreference('colorTheme', 'light')}
                    className={`p-3 rounded-xl border text-center transition flex flex-col items-center gap-1.5 ${
                      !allowThemeChange ? 'cursor-default opacity-80' : 'cursor-pointer'
                    } ${
                      prefs.colorTheme === 'light'
                        ? 'border-blue-600 bg-white dark:bg-slate-800 text-blue-900 dark:text-blue-300 font-bold shadow-xs'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Sun className="w-5 h-5 text-amber-500" />
                    <span className="text-xs">الوضع الفاتح</span>
                  </button>

                  <button
                    type="button"
                    disabled={!allowThemeChange}
                    onClick={() => updatePreference('colorTheme', 'warm')}
                    className={`p-3 rounded-xl border text-center transition flex flex-col items-center gap-1.5 ${
                      !allowThemeChange ? 'cursor-default opacity-80' : 'cursor-pointer'
                    } ${
                      prefs.colorTheme === 'warm'
                        ? 'border-amber-600 bg-amber-50 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 font-bold shadow-xs'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Coffee className="w-5 h-5 text-amber-700 dark:text-amber-400" />
                    <span className="text-xs">وضع القراءة الدافئ</span>
                  </button>
                </div>
              </div>

              {/* 2. Accent Color Freedom */}
              <div className="bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700 rounded-2xl p-4 space-y-3">
                <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <span>لون التمييز والأزرار المفضل (Accent Color)</span>
                </h4>

                <div className="grid grid-cols-2 xs:grid-cols-3 sm:grid-cols-5 gap-2">
                  {[
                    { id: 'blue', label: 'فيصلي أزرق', bg: 'bg-blue-600' },
                    { id: 'emerald', label: 'أخضر ملكي', bg: 'bg-emerald-600' },
                    { id: 'violet', label: 'بنفسجي', bg: 'bg-purple-600' },
                    { id: 'amber', label: 'عنبري ذهبي', bg: 'bg-amber-600' },
                    { id: 'rose', label: 'ياقوتي', bg: 'bg-rose-600' },
                  ].map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      disabled={!allowThemeChange}
                      onClick={() => updatePreference('accentColor', c.id as any)}
                      className={`min-h-[54px] p-2 rounded-xl border text-center transition flex flex-col items-center justify-center gap-1 ${
                        !allowThemeChange ? 'cursor-default opacity-80' : 'cursor-pointer'
                      } ${
                        prefs.accentColor === c.id
                          ? 'border-slate-900 dark:border-blue-500 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs font-bold ring-2 ring-blue-500'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <span className={`w-4 h-4 rounded-full ${c.bg}`}></span>
                      <span className="text-[10px]">{c.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* 3. Arabic Font Family */}
              <div className="bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700 rounded-2xl p-4 space-y-3">
                <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  <Type className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <span>الخط العربي المفضل للقراءة</span>
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => updatePreference('fontFamily', 'sans')}
                    className={`min-h-[48px] p-2.5 rounded-xl border text-center transition cursor-pointer ${
                      prefs.fontFamily === 'sans'
                        ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-900 dark:text-blue-200 font-bold shadow-xs'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <span className="text-xs block">خط حديث (Sans)</span>
                    <span className="text-[10px] text-slate-400">انسيابي عصري</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => updatePreference('fontFamily', 'naskh')}
                    className={`min-h-[48px] p-2.5 rounded-xl border text-center transition cursor-pointer font-serif ${
                      prefs.fontFamily === 'naskh'
                        ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-900 dark:text-blue-200 font-bold shadow-xs'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <span className="text-xs block font-bold">خط النسخ التعليمي</span>
                    <span className="text-[10px] text-slate-400">واضح ومريح</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => updatePreference('fontFamily', 'amiri')}
                    className={`min-h-[48px] p-2.5 rounded-xl border text-center transition cursor-pointer ${
                      prefs.fontFamily === 'amiri'
                        ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-900 dark:text-blue-200 font-bold shadow-xs'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <span className="text-xs block font-bold">الخط الأميري الكلاسيكي</span>
                    <span className="text-[10px] text-slate-400">أصالة الكتب والمراجع</span>
                  </button>
                </div>
              </div>

              {/* 4. Font Size (4 levels) */}
              <div className="bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700 rounded-2xl p-4 space-y-3">
                <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  <Type className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <span>حجم خط نصوص الكتب وتفاصيل الفهرس</span>
                </h4>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[
                    { id: 'small', label: 'صغير', desc: '12px' },
                    { id: 'normal', label: 'قياسي', desc: '14px' },
                    { id: 'large', label: 'كبير', desc: '16px' },
                    { id: 'xlarge', label: 'مكبّر جداً', desc: '18px' },
                  ].map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => updatePreference('fontSize', s.id as any)}
                      className={`min-h-[48px] p-2 rounded-xl border text-center transition cursor-pointer ${
                        prefs.fontSize === s.id
                          ? 'border-blue-600 bg-blue-600 text-white font-bold shadow-xs'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span className="text-xs block font-bold">{s.label}</span>
                      <span className={`text-[10px] block ${prefs.fontSize === s.id ? 'text-blue-100' : 'text-slate-400'}`}>
                        {s.desc}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {/* 5. Catalog Card Layout Density */}
              <div className="bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700 rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                    <LayoutGrid className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                    <span>طريقة عرض بطاقات الكتب في الفهرس</span>
                  </h4>
                  {!allowDensityChange && (
                    <span className="text-[10px] bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 font-bold px-2 py-0.5 rounded-full flex items-center gap-1">
                      <Lock className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                      <span>مقفل</span>
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    disabled={!allowDensityChange}
                    onClick={() => updatePreference('cardDensity', 'grid')}
                    className={`p-2.5 rounded-xl border text-center transition flex flex-col items-center gap-1 ${
                      !allowDensityChange ? 'cursor-default opacity-80' : 'cursor-pointer'
                    } ${
                      prefs.cardDensity === 'grid'
                        ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-900 dark:text-blue-200 font-bold shadow-xs'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <LayoutGrid className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                    <span className="text-xs font-bold">شبكة بطاقات مفصلة</span>
                    <span className="text-[10px] text-slate-400">مع صور الأغلفة</span>
                  </button>

                  <button
                    type="button"
                    disabled={!allowDensityChange}
                    onClick={() => updatePreference('cardDensity', 'compact')}
                    className={`p-2.5 rounded-xl border text-center transition flex flex-col items-center gap-1 ${
                      !allowDensityChange ? 'cursor-default opacity-80' : 'cursor-pointer'
                    } ${
                      prefs.cardDensity === 'compact'
                        ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-900 dark:text-blue-200 font-bold shadow-xs'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <List className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                    <span className="text-xs font-bold">قائمة مدمجة</span>
                    <span className="text-[10px] text-slate-400">تصفح سريع جداً</span>
                  </button>

                  <button
                    type="button"
                    disabled={!allowDensityChange}
                    onClick={() => updatePreference('cardDensity', 'minimal')}
                    className={`p-2.5 rounded-xl border text-center transition flex flex-col items-center gap-1 ${
                      !allowDensityChange ? 'cursor-default opacity-80' : 'cursor-pointer'
                    } ${
                      prefs.cardDensity === 'minimal'
                        ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-900 dark:text-blue-200 font-bold shadow-xs'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Rows className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                    <span className="text-xs font-bold">جدول نصوص مبسط</span>
                    <span className="text-[10px] text-slate-400">موجز للمطالعة</span>
                  </button>
                </div>
              </div>

              {/* 6. Sound Effects & Dewey Sticker Visibility */}
              <div className="bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700 rounded-2xl p-4 space-y-3">
                <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  <Volume2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <span>تأثيرات الصوت وتفاصيل التصنيف</span>
                </h4>

                <div className="space-y-2">
                  <div className="bg-white dark:bg-slate-900 p-3 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-between">
                    <div>
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-100 block">التأثيرات الصوتية التفاعلية</span>
                      <span className="text-[10px] text-slate-400">أصوات هادئة لطيفة عند طلب الاستعارة والتفاعل</span>
                    </div>
                    <input
                      type="checkbox"
                      disabled={!allowSoundToggle}
                      checked={prefs.soundAlerts}
                      onChange={(e) => updatePreference('soundAlerts', e.target.checked)}
                      className="w-4 h-4 accent-blue-600 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    />
                  </div>

                  <div className="bg-white dark:bg-slate-900 p-3 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-between">
                    <div>
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-100 block">إظهار كود كعب الكتاب العشري (Dewey) في بطاقات الفهرس</span>
                      <span className="text-[10px] text-slate-400">يساعد في سرعة الوصول لموقع الكتاب بالرف</span>
                    </div>
                    <input
                      type="checkbox"
                      disabled={!allowDeweyToggle}
                      checked={prefs.showDeweyOnCards}
                      onChange={(e) => updatePreference('showDeweyOnCards', e.target.checked)}
                      className="w-4 h-4 accent-blue-600 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: Preferences (Borrowing & Preset Notes) */}
          {activeTab === 'preferences' && (
            <div className="space-y-4 max-w-xl mx-auto py-1">
              {/* Default Loan Type */}
              <div className="bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700 rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                    <Sliders className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                    <span>نوع الاستعارة الافتراضي المفضل</span>
                  </h4>
                  {!allowLoanType && (
                    <span className="text-[10px] bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 font-bold px-2 py-0.5 rounded-full flex items-center gap-1">
                      <Lock className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                      <span>محدد من إدارة المكتبة</span>
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    disabled={!allowLoanType}
                    onClick={() => updatePreference('defaultLoanType', 'external')}
                    className={`p-3 rounded-xl border text-right transition flex flex-col justify-between ${
                      !allowLoanType ? 'cursor-default opacity-80' : 'cursor-pointer'
                    } ${
                      prefs.defaultLoanType === 'external'
                        ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-900 dark:text-blue-200 font-bold shadow-xs'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <Home className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                      {prefs.defaultLoanType === 'external' && <Check className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />}
                    </div>
                    <span className="text-xs font-bold block">استعارة خارجية (للمنزل)</span>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 block">للقراءة والمطالعة في المنزل لمدة أسبوعين</span>
                  </button>

                  <button
                    type="button"
                    disabled={!allowLoanType}
                    onClick={() => updatePreference('defaultLoanType', 'internal')}
                    className={`p-3 rounded-xl border text-right transition flex flex-col justify-between ${
                      !allowLoanType ? 'cursor-default opacity-80' : 'cursor-pointer'
                    } ${
                      prefs.defaultLoanType === 'internal'
                        ? 'border-amber-600 bg-amber-50 dark:bg-amber-950/50 text-amber-900 dark:text-amber-200 font-bold shadow-xs'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <School className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                      {prefs.defaultLoanType === 'internal' && <Check className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />}
                    </div>
                    <span className="text-xs font-bold block">استعارة داخلية (قاعة المكتبة)</span>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 block">للمطالعة داخل المدرسة أثناء اليوم الدراسي</span>
                  </button>
                </div>
              </div>

              {/* Reminder Days Timing */}
              <div className="bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700 rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                    <Calendar className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                    <span>توقيت التنبيه بموعد تسليم الكتاب</span>
                  </h4>
                  {!allowReminderDays && (
                    <span className="text-[10px] bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 font-bold px-2 py-0.5 rounded-full flex items-center gap-1">
                      <Lock className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                      <span>مقفل</span>
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-5 gap-2">
                  {[
                    { val: '3', label: 'قبل 3 أيام' },
                    { val: '2', label: 'قبل يومين' },
                    { val: '1', label: 'قبل يوم' },
                    { val: '0', label: 'يوم التسليم' },
                    { val: 'off', label: 'بدون تنبيه' },
                  ].map((item) => (
                    <button
                      key={item.val}
                      type="button"
                      disabled={!allowReminderDays}
                      onClick={() => updatePreference('reminderDays', item.val as any)}
                      className={`py-2 px-1 rounded-xl border text-center text-xs transition ${
                        !allowReminderDays ? 'cursor-default opacity-80' : 'cursor-pointer'
                      } ${
                        prefs.reminderDays === item.val
                          ? 'border-blue-600 bg-blue-600 text-white font-bold shadow-xs'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Default Borrow Request Note */}
              <div className="bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700 rounded-2xl p-4 space-y-2">
                <label className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <span>ملاحظة مسبقة لطلبات الاستعارة (تعبئة تلقائية)</span>
                </label>
                <input
                  type="text"
                  value={prefs.defaultRequestNote}
                  onChange={(e) => updatePreference('defaultRequestNote', e.target.value)}
                  placeholder="مثال: لأغراض البحث الصفي / قراءة إثرائية نهاية الأسبوع"
                  className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              {/* Catalog Default Sorting */}
              <div className="bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700 rounded-2xl p-4 space-y-2">
                <label className="text-xs font-bold text-slate-900 dark:text-slate-100 block">
                  الترتيب التلقائي المفضل للكتب بالفهرس
                </label>
                <select
                  value={prefs.defaultSort}
                  onChange={(e) => updatePreference('defaultSort', e.target.value as any)}
                  className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-800 dark:text-slate-100 outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="shelf">حسب ترتيب الرفوف الواقعية بالمكتبة (الموصى به)</option>
                  <option value="newest">أحدث الكتب المضافة أولاً</option>
                  <option value="available">الكتب المتوفرة للإعارة فوراً أولاً</option>
                  <option value="title">أبجدياً حسب عنوان الكتاب</option>
                </select>
              </div>
            </div>
          )}

          {/* TAB 5: Digital Library Card Customization */}
          {activeTab === 'card' && (
            <div className="space-y-4 max-w-lg mx-auto py-1">
              <div className="text-center space-y-1">
                <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">تخصيص بطاقة الاستعارة الرقمية</h4>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  اختر نمط ولون بطاقتك واللقب الشرفي المفضل لديك واطبعها بدقة عالية.
                </p>
              </div>

              {/* Card Color Style Selector */}
              <div className="flex items-center justify-center gap-1.5 flex-wrap">
                {[
                  { id: 'navy', label: 'كحلي ملكي', bg: 'bg-blue-900' },
                  { id: 'emerald', label: 'أخضر زمردي', bg: 'bg-emerald-800' },
                  { id: 'gold', label: 'ذهبي فاخر', bg: 'bg-amber-800' },
                  { id: 'carbon', label: 'أسود كربوني', bg: 'bg-zinc-800' },
                  { id: 'ruby', label: 'ياقوتي ملكي', bg: 'bg-rose-900' },
                  { id: 'purple', label: 'أرجواني', bg: 'bg-purple-900' },
                ].map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => updatePreference('cardColorStyle', st.id as any)}
                    className={`px-2.5 py-1.5 rounded-xl border text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                      prefs.cardColorStyle === st.id
                        ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-900 dark:text-blue-200 shadow-xs'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <span className={`w-3 h-3 rounded-full ${st.bg}`}></span>
                    <span>{st.label}</span>
                  </button>
                ))}
              </div>

              {/* Honor Title Selector */}
              <div className="bg-slate-50 dark:bg-slate-800/50 p-3 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-200 block">
                  اللقب القرائي التقديري على البطاقة:
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    'عضو نادي القراءة المدرسي',
                    'باحث علمي متميز',
                    'قارئ المستقبل الواعد',
                    'طالب شغوف بالمعرفة',
                  ].map((title) => (
                    <button
                      key={title}
                      type="button"
                      onClick={() => updatePreference('cardHonorTitle', title)}
                      className={`p-2 rounded-lg text-xs font-bold text-right border transition cursor-pointer ${
                        prefs.cardHonorTitle === title
                          ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-900 dark:text-blue-200'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {title}
                    </button>
                  ))}
                </div>
              </div>

              {/* Barcode & QR Preferences */}
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="bg-slate-50 dark:bg-slate-800/50 p-3 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-between">
                  <span className="font-bold text-slate-700 dark:text-slate-200">إظهار رقم الجوال</span>
                  <input
                    type="checkbox"
                    checked={prefs.showPhoneOnCard}
                    onChange={(e) => updatePreference('showPhoneOnCard', e.target.checked)}
                    className="w-4 h-4 accent-blue-600 cursor-pointer"
                  />
                </div>

                <div className="bg-slate-50 dark:bg-slate-800/50 p-3 rounded-xl border border-slate-200 dark:border-slate-700 flex items-center justify-between">
                  <span className="font-bold text-slate-700 dark:text-slate-200">نوع الشفرة:</span>
                  <select
                    value={prefs.cardBarcodeType}
                    onChange={(e) => updatePreference('cardBarcodeType', e.target.value as any)}
                    className="text-xs bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-1"
                  >
                    <option value="both">باركود + QR</option>
                    <option value="barcode">باركود فقط</option>
                    <option value="qr">رمز QR فقط</option>
                  </select>
                </div>
              </div>

              {/* The Visual Card Preview */}
              <div className={`relative overflow-hidden rounded-3xl bg-gradient-to-br ${cardBgClass} text-white p-6 shadow-xl border space-y-5 transition-all duration-300`}>
                <div className="absolute -left-10 -bottom-10 opacity-5 pointer-events-none">
                  <BookOpen className="w-56 h-56 text-white" />
                </div>

                <div className="flex items-center justify-between border-b border-white/10 pb-4">
                  <div className="flex items-center gap-2.5">
                    <img
                      src="/logo.png"
                      alt="شعار مكتبة الفيصل"
                      className="w-10 h-10 object-contain rounded-xl bg-white p-0.5 shadow-xs shrink-0"
                    />
                    <div>
                      <h4 className="text-xs font-bold text-white">ثانوية الفيصل</h4>
                      <p className="text-[10px] text-blue-200">مركز مصادر التعلم المعتمد</p>
                    </div>
                  </div>
                  <span className="text-[10px] font-mono bg-white/10 text-blue-200 px-2 py-1 rounded-lg border border-white/10">
                    {prefs.cardHonorTitle}
                  </span>
                </div>

                <div className="flex items-center gap-4">
                  <UserAvatar
                    user={currentUser}
                    sizeClass="w-16 h-16"
                    roundedClass="rounded-2xl"
                    bgClass="bg-white/15 text-white"
                    textClass="font-bold text-2xl"
                    className="shadow-inner border border-white/20"
                  />
                  <div className="space-y-1 flex-1">
                    <h3 className="text-base font-bold text-white">{currentUser.full_name}</h3>
                    <div className="text-xs text-blue-200 space-y-0.5">
                      {isStudentAccount(currentUser) ? (
                        <div>الصف: <strong>{currentUser.grade_section || 'طالب ثانوي'}</strong></div>
                      ) : (
                        <div>الصفة: <strong>{getUserRoleLabel(currentUser)}</strong></div>
                      )}
                      <div>السجل المدني: <strong className="font-mono text-white">{currentUser.student_id || '-'}</strong></div>
                      {prefs.showPhoneOnCard && currentUser.phone && (
                        <div>الجوال: <strong className="font-mono text-white">{currentUser.phone}</strong></div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Barcode & QR Box */}
                <div className="bg-white/5 border border-white/10 rounded-2xl p-3 flex items-center justify-between">
                  {(prefs.cardBarcodeType === 'barcode' || prefs.cardBarcodeType === 'both') && (
                    <div>
                      <span className="text-[10px] text-blue-300 block">شفرة الإعارة السريعة</span>
                      <span className="font-mono text-xs tracking-widest text-white">||| ||||| || ||||| |||</span>
                      <span className="text-[9px] font-mono text-blue-300 block mt-0.5">
                        #{currentUser.student_id || currentUser.username}
                      </span>
                    </div>
                  )}

                  {(prefs.cardBarcodeType === 'qr' || prefs.cardBarcodeType === 'both') && (
                    <div className="w-10 h-10 bg-white rounded-lg p-1 flex items-center justify-center shadow-xs">
                      <QrCode className="w-8 h-8 text-slate-900" />
                    </div>
                  )}
                </div>
              </div>

              {/* Action Buttons */}
              <button
                type="button"
                onClick={handlePrintCard}
                className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-2.5 px-4 rounded-xl text-xs transition flex items-center justify-center gap-2 shadow-xs cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>طباعة بطاقة الاستعارة المخصصة</span>
              </button>
            </div>
          )}

          {/* TAB 6: Reading Achievement Passport & Certificate */}
          {activeTab === 'passport' && (
            <div className="space-y-4 max-w-xl mx-auto py-1">
              <div className="bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-2xl p-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center border border-amber-200 dark:border-amber-800/60 shrink-0">
                    <Award className="w-6 h-6" />
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 block">المستوى والوسام الحالي</span>
                    <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">{readerTier.label}</h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">استعر كتباً وأعدها في موعدها لترقية وسامك</p>
                  </div>
                </div>

                <div className="text-right flex items-center gap-2">
                  <span className={`text-xs font-bold px-3 py-1 rounded-xl border ${readerTier.color}`}>
                    ★ المستوى {readerTier.count}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 text-center">
                <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-3.5 rounded-2xl shadow-2xs">
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 block">إجمالي الكتب المستعارة</span>
                  <strong className="text-lg font-black text-blue-900 dark:text-blue-400 block mt-1">{totalBorrowedCount}</strong>
                  <span className="text-[9px] text-slate-400">كتاباً</span>
                </div>

                <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-3.5 rounded-2xl shadow-2xs">
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 block">الكتب المعادة بانتظام</span>
                  <strong className="text-lg font-black text-emerald-700 dark:text-emerald-400 block mt-1">{returnedLoans.length}</strong>
                  <span className="text-[9px] text-slate-400">مكتملة</span>
                </div>

                <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-3.5 rounded-2xl shadow-2xs">
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 block">نسبة الالتزام بالموعد</span>
                  <strong className="text-lg font-black text-indigo-700 dark:text-indigo-400 block mt-1">{returnCommitmentRate}%</strong>
                  <span className="text-[9px] text-slate-400">انضباط</span>
                </div>
              </div>

              {/* Printable Certificate Button */}
              <div className="bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 rounded-2xl p-4 flex items-center justify-between gap-3">
                <div>
                  <h4 className="text-xs font-bold text-amber-900 dark:text-amber-200">شهادة إنجاز القراءة المدرسية</h4>
                  <p className="text-[11px] text-amber-700 dark:text-amber-300/90 mt-0.5">
                    وثيقة شكر وتقدير رسمية باسمك تثبت عدد الكتب المقروءة ومعدل الانضباط
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCertificateView(true)}
                  className="bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs px-3.5 py-2 rounded-xl transition flex items-center gap-1.5 shadow-2xs cursor-pointer shrink-0"
                >
                  <Award className="w-4 h-4" />
                  <span>معاينة وطباعة الشهادة</span>
                </button>
              </div>

              <div className="space-y-2">
                <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center justify-between">
                  <span>سجل الكتب الأخيرة:</span>
                  <span className="text-[10px] text-slate-400 font-normal">آخر {studentLoans.slice(0, 5).length} عمليات</span>
                </h4>

                {studentLoans.length === 0 ? (
                  <div className="text-center py-8 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-slate-200/60 dark:border-slate-700 text-slate-400 text-xs">
                    لم تستعر أي كتاب بعد. تصفح الفهرس وابدأ رحلتك القرائية!
                  </div>
                ) : (
                  <div className="space-y-2">
                    {studentLoans.slice(0, 5).map((l) => (
                      <div
                        key={l.id}
                        className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-3 rounded-xl flex items-center justify-between text-xs"
                      >
                        <div className="flex items-center gap-2">
                          <BookOpen className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                          <div>
                            <strong className="text-slate-900 dark:text-slate-100 block">{l.book_title}</strong>
                            <span className="text-[10px] text-slate-400">تاريخ الاستعارة: {l.borrow_date}</span>
                          </div>
                        </div>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            l.status === 'returned'
                              ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60'
                              : 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800/60'
                          }`}
                        >
                          {l.status === 'returned' ? 'تم الإرجاع' : 'قيد الاستعارة'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 7: Password Security */}
          {activeTab === 'password' && (
            <form onSubmit={handleChangePassword} className="space-y-4 max-w-lg mx-auto py-1">
              <div className="bg-blue-50/80 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800/60 rounded-2xl p-4 flex items-start gap-3">
                <KeyRound className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                <div className="text-xs text-blue-900 dark:text-blue-200 leading-relaxed">
                  <p className="font-bold mb-1">أمان حسابك المكتبي</p>
                  <p className="text-blue-800/90 dark:text-blue-300/90">
                    يمكنك تعيين كلمة مرور خاصة لتسجيل الدخول والاطلاع على كتبك وطلباتك دون الحاجة لمراجعة المشرف.
                  </p>
                </div>
              </div>

              {passwordMessage && (
                <div
                  className={`p-3.5 rounded-2xl border text-xs font-bold flex items-center gap-2.5 ${
                    passwordMessage.type === 'success'
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200 border-emerald-300 dark:border-emerald-800/60'
                      : 'bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-200 border-rose-300 dark:border-rose-800/60'
                  }`}
                >
                  {passwordMessage.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                  )}
                  <span>{passwordMessage.text}</span>
                </div>
              )}

              <div className="space-y-3 bg-slate-50 dark:bg-slate-800/50 p-4 rounded-2xl border border-slate-200 dark:border-slate-700">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    كلمة المرور الحالية (إن وُجدت)
                  </label>
                  <input
                    type="password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="أدخل كلمة المرور الحالية"
                    className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:ring-2 focus:ring-blue-500 outline-none font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    كلمة المرور الجديدة *
                  </label>
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="كلمة مرور جديدة (4 خانات على الأقل)"
                    required
                    minLength={4}
                    className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:ring-2 focus:ring-blue-500 outline-none font-mono"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    تأكيد كلمة المرور الجديدة *
                  </label>
                  <input
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="أعد كتابة كلمة المرور الجديدة للتأكيد"
                    required
                    minLength={4}
                    className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:ring-2 focus:ring-blue-500 outline-none font-mono"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isChangingPassword}
                className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-2.5 px-4 rounded-xl text-xs transition flex items-center justify-center gap-2 shadow-xs cursor-pointer disabled:opacity-50"
              >
                <KeyRound className="w-4 h-4" />
                <span>{isChangingPassword ? 'جارٍ الحفظ...' : 'حفظ كلمة المرور الجديدة'}</span>
              </button>
            </form>
          )}
        </div>

        {/* Modal Footer */}
        <div className="bg-slate-50 dark:bg-slate-950 p-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              مكتبة ثانوية الفيصل الرقمية · مركز مصادر التعلم
            </span>
            {prefsSaveNotice && (
              <span className="text-[10px] bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 font-bold px-2 py-0.5 rounded-full flex items-center gap-1 animate-in fade-in">
                <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                <span>حُفظ التفضيل فورياً</span>
              </span>
            )}
          </div>
          <button
            onClick={onClose}
            className="min-h-[42px] sm:min-h-0 bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 text-white text-xs font-bold px-4 py-2 rounded-xl transition cursor-pointer"
          >
            إغلاق
          </button>
        </div>
      </div>

      {/* Reading Certificate Modal View */}
      {showCertificateView && (
        <div className="fixed inset-0 z-60 bg-slate-950/80 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-3">
          <div className="bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl max-w-2xl w-full p-4 sm:p-6 safe-bottom space-y-4 shadow-2xl border border-slate-200 dark:border-slate-800 animate-in slide-in-from-bottom sm:zoom-in-95 max-h-[92dvh] overflow-y-auto print:bg-white print:border-0 print:shadow-none">
            <div className="sm:hidden w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto print:hidden" />
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3 print:hidden">
              <div className="flex items-center gap-2 min-w-0">
                <Award className="w-5 h-5 sm:w-6 sm:h-6 text-amber-600 dark:text-amber-400 shrink-0" />
                <h3 className="font-bold text-slate-900 dark:text-slate-100 text-xs sm:text-sm truncate">معاينة وطباعة شهادة إنجاز القراءة المدرسية</h3>
              </div>
              <button
                onClick={() => setShowCertificateView(false)}
                className="w-10 h-10 sm:w-8 sm:h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* The Certificate Paper */}
            <div className="border-8 border-amber-600/30 p-8 rounded-2xl bg-amber-50/20 dark:bg-slate-950/60 print:bg-amber-50/20 text-center space-y-4 shadow-inner">
              <div className="space-y-1">
                <p className="text-xs text-slate-500 dark:text-slate-400 print:text-slate-500 font-bold">المملكة العربية السعودية · وزارة التعليم</p>
                <h2 className="text-xl font-black text-slate-900 dark:text-slate-100 print:text-slate-900">ثانوية الفيصل بالرياض</h2>
                <span className="text-xs text-amber-700 dark:text-amber-300 print:text-amber-700 font-bold bg-amber-100 dark:bg-amber-950/60 print:bg-amber-100 px-3 py-1 rounded-full inline-block">
                  مركز مصادر التعلم والمكتبة المدرسية
                </span>
              </div>

              <div className="py-2">
                <h1 className="text-2xl font-black text-amber-900 dark:text-amber-300 print:text-amber-900 tracking-wide">
                  شهـادة شكر وتقدير وإنجاز قراءة
                </h1>
                <p className="text-xs text-slate-600 dark:text-slate-300 print:text-slate-600 mt-2">
                  {isStudentAccount(currentUser)
                    ? 'يسر مركز مصادر التعلم أن يشهد بأن الطالب المتميز:'
                    : 'يسر مركز مصادر التعلم أن يشهد بتكريم وتميز:'}
                </p>
                <div className="text-lg font-black text-blue-900 dark:text-blue-300 print:text-blue-900 my-2 underline decoration-amber-400 underline-offset-8">
                  {currentUser.full_name}
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 print:text-slate-600 max-w-md mx-auto leading-relaxed">
                  قد أتم بنجاح قراءة واستعارة <strong className="text-amber-800 dark:text-amber-300 print:text-amber-800 font-black">({totalBorrowedCount})</strong> كتاباً ومرجعاً علمياً
                  بنسبة التزام مدرسي بلغت <strong className="text-emerald-700 dark:text-emerald-400 print:text-emerald-700 font-black">({returnCommitmentRate}%)</strong> واستحق وسام <strong className="text-amber-700 dark:text-amber-300 print:text-amber-700">({readerTier.label})</strong>.
                </p>
              </div>

              <div className="pt-6 border-t border-amber-200/80 dark:border-amber-800/40 flex items-center justify-between text-xs text-slate-600 dark:text-slate-300 print:text-slate-600">
                <div className="text-right">
                  <span className="block font-bold text-slate-800 dark:text-slate-100 print:text-slate-800">أمين مركز مصادر التعلم:</span>
                  <span className="text-slate-500 dark:text-slate-400 print:text-slate-500">أ. فهد القحطاني</span>
                </div>

                <div className="w-14 h-14 rounded-full border-2 border-dashed border-amber-600/50 flex flex-col items-center justify-center text-[8px] text-amber-800 dark:text-amber-300 print:text-amber-800 font-bold p-1">
                  <span>الختم المعتمد</span>
                  <span>1447هـ</span>
                </div>

                <div className="text-left">
                  <span className="block font-bold text-slate-800 dark:text-slate-100 print:text-slate-800">مدير المدرسة:</span>
                  <span className="text-slate-500 dark:text-slate-400 print:text-slate-500">ثانوية الفيصل</span>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 print:hidden">
              <button
                type="button"
                onClick={() => setShowCertificateView(false)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                رجوع
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="px-5 py-2 rounded-xl text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white flex items-center gap-1.5 shadow-xs cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>طباعة الشهادة الآن</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
