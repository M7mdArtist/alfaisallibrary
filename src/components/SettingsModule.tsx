import React, { useState, useEffect, useRef } from 'react';
import {
  Settings,
  Shield,
  BookOpen,
  Save,
  CheckCircle2,
  AlertCircle,
  Download,
  RotateCcw,
  Sliders,
  Bell,
  Printer,
  Database,
  Building,
  Calendar,
  Sparkles,
  Info,
  Clock,
  Layers,
  FileCheck,
  Upload,
  MessageSquare,
  Copy,
  Check,
  Ban,
  Tag,
  HelpCircle,
  Eye,
  AlertTriangle,
  Palette,
  UserCheck,
  Zap,
  Repeat,
  FileText,
  Smartphone,
  Phone,
  Layout,
  Award,
  Star,
  Lock,
  Volume2,
  Table,
  CheckSquare,
  Bookmark,
  Users,
  X,
  Search,
  KeyRound,
  CreditCard,
  Target,
  User,
  Unlock,
  EyeOff,
  Send,
  Bot,
  Hash,
  FolderTree,
  ExternalLink,
  Newspaper,
  Globe,
  Plus,
  Trash2,
  Edit3,
  Archive,
  ArrowUp,
  ArrowDown,
} from 'lucide-react';
import { User as UserType } from '../types';
import { getStoredAuthHeaders } from '../utils/authInterceptor';
import {
  BackupScheduleItem,
  getAvailableContinents,
  filterTimezones,
  getContinentLabelAr,
  getTimezoneDisplayLabel,
  formatLiveClockInTimezone,
  formatTime24ToArabic12,
} from '../utils/timezones';
import { ThemeColorsCustomizer } from './ThemeColorsCustomizer';
import { TypographyCustomizer } from './TypographyCustomizer';
import {
  ThemeColorPalette,
  DEFAULT_LIGHT_PALETTE,
  DEFAULT_DARK_PALETTE,
  parsePaletteSetting,
  saveThemeConfigToCache,
  loadThemeConfigFromCache,
  SITE_COLORS_EVENT,
  SiteThemeColorsConfig,
} from '../utils/themeColors';
import {
  SiteTypographyConfig,
  DEFAULT_TYPOGRAPHY_CONFIG,
  parseTypographyConfigFromSettings,
  saveTypographyConfigToCache,
  loadTypographyConfigFromCache,
  SITE_TYPOGRAPHY_EVENT,
} from '../utils/siteTypography';
import {
  DEFAULT_PRIVACY_POLICY_TEXT,
  DEFAULT_TERMS_OF_USE_TEXT,
  DEFAULT_HELP_FAQ_TEXT,
} from '../utils/legalPages';

interface SettingsModuleProps {
  currentUser: UserType | null;
  onRefreshData?: () => void;
  initialSubTab?: 'general' | 'magazines';
}

export const SettingsModule: React.FC<SettingsModuleProps> = ({ currentUser, onRefreshData, initialSubTab }) => {
  const [activeSubTab, setActiveSubTab] = useState<
    'circulation' | 'branding' | 'colors' | 'typography' | 'magazines' | 'portal_control' | 'student_settings' | 'registration' | 'schedule' | 'overdue' | 'templates' | 'labels' | 'backup'
  >(() => (initialSubTab === 'magazines' && currentUser?.role === 'admin' ? 'magazines' : 'circulation'));
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (initialSubTab === 'magazines' && currentUser?.role === 'admin') {
      setActiveSubTab('magazines');
    }
  }, [initialSubTab, currentUser?.role]);

  // File input ref for restore
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isRestoring, setIsRestoring] = useState(false);
  const [isExportingBackup, setIsExportingBackup] = useState(false);
  const [backupExportSuccess, setBackupExportSuccess] = useState(false);
  const [backupDataPreview, setBackupDataPreview] = useState<any | null>(null);
  const [showBackupModal, setShowBackupModal] = useState(false);
  const [copiedBackupJson, setCopiedBackupJson] = useState(false);
  const [backupActiveFilter, setBackupActiveFilter] = useState<'loans' | 'patrons' | 'books' | 'json'>('loans');
  const [restoreResult, setRestoreResult] = useState<{
    success: boolean;
    restoredBooks?: number;
    restoredCategories?: number;
    restoredLoans?: number;
    restoredPatrons?: number;
    message?: string;
  } | null>(null);

  // 1. Circulation & Numeric Freedom Settings
  const [schoolName, setSchoolName] = useState('ثانوية الفيصل');
  const [libraryName, setLibraryName] = useState('مكتبة ثانوية الفيصل');
  const [defaultLoanDays, setDefaultLoanDays] = useState('14');
  const [maxBooksPerStudent, setMaxBooksPerStudent] = useState('3');
  const [maxRenewals, setMaxRenewals] = useState('2');
  const [finePerDay, setFinePerDay] = useState('0');
  const [allowInternalLoans, setAllowInternalLoans] = useState('true');
  const [reservationHoldDays, setReservationHoldDays] = useState('3');
  const [allowStudentSelfRenewal, setAllowStudentSelfRenewal] = useState('true');
  const [instantAutoApprove, setInstantAutoApprove] = useState('false');
  const [allowWeekendBorrow, setAllowWeekendBorrow] = useState('true');
  const [allowReserveUnavailable, setAllowReserveUnavailable] = useState('true');
  const [minReturnHours, setMinReturnHours] = useState('0');
  const [conductPointsFine, setConductPointsFine] = useState('0');
  const [restrictExternalLowCopiesEnabled, setRestrictExternalLowCopiesEnabled] = useState<'true' | 'false'>('true');
  const [restrictExternalMinCopies, setRestrictExternalMinCopies] = useState('1');
  const [restrictExternalCopiesBasis, setRestrictExternalCopiesBasis] = useState<'total' | 'available'>('total');
  const [restrictExternalAllowStaffOverride, setRestrictExternalAllowStaffOverride] = useState<'true' | 'false'>('false');

  // 2. Branding, Theme & School Emblem Freedom
  const [libraryAccentColor, setLibraryAccentColor] = useState<'blue' | 'emerald' | 'indigo' | 'rose' | 'purple' | 'slate'>('blue');
  const [schoolEmblemIcon, setSchoolEmblemIcon] = useState<'falcon' | 'book' | 'pen' | 'palm' | 'cap'>('falcon');
  const [bannerAlertStyle, setBannerAlertStyle] = useState<'info' | 'warning' | 'emerald' | 'urgent'>('info');
  const [libraryHeroTitle, setLibraryHeroTitle] = useState('ابحث في مكتبة ثانوية الفيصل');
  const [libraryHeroSubtitle, setLibraryHeroSubtitle] = useState('ابحث عن الكتب والمراجع المدرسية، واكتشف أماكن الرفوف وتوفر النسخ فورياً');
  const [libraryWhatsappContact, setLibraryWhatsappContact] = useState('');
  const [libraryEmailContact, setLibraryEmailContact] = useState('');
  const [borrowingTermsPledge, setBorrowingTermsPledge] = useState(
    'أتعهد أنا المستعير أن أحافظ على الكتاب المعار وسلامته، وأن أعيده للمكتبة قبل انتهاء موعد الاستحقاق.'
  );
  const [footerCopyrightText, setFooterCopyrightText] = useState(
    'جميع الحقوق محفوظة © 2026 مكتبة ثانوية الفيصل'
  );
  const [legalPagesEnabled, setLegalPagesEnabled] = useState<'true' | 'false'>('true');
  const [privacyPolicyEnabled, setPrivacyPolicyEnabled] = useState<'true' | 'false'>('true');
  const [privacyPolicyText, setPrivacyPolicyText] = useState(DEFAULT_PRIVACY_POLICY_TEXT);
  const [termsOfUseEnabled, setTermsOfUseEnabled] = useState<'true' | 'false'>('true');
  const [termsOfUseText, setTermsOfUseText] = useState(DEFAULT_TERMS_OF_USE_TEXT);
  const [helpFaqEnabled, setHelpFaqEnabled] = useState<'true' | 'false'>('true');
  const [helpFaqText, setHelpFaqText] = useState(DEFAULT_HELP_FAQ_TEXT);

  // 2b. Full Site Light & Dark Theme Colors (Super Admin Only)
  const [themeColorsLight, setThemeColorsLight] = useState<ThemeColorPalette>(() => loadThemeConfigFromCache().light);
  const [themeColorsDark, setThemeColorsDark] = useState<ThemeColorPalette>(() => loadThemeConfigFromCache().dark);
  const [liveColorPreview, setLiveColorPreview] = useState(true);

  const broadcastLiveColors = (light: ThemeColorPalette, dark: ThemeColorPalette) => {
    window.dispatchEvent(
      new CustomEvent<SiteThemeColorsConfig>(SITE_COLORS_EVENT, {
        detail: { light, dark },
      })
    );
  };

  const handleLightPaletteChange = (next: ThemeColorPalette) => {
    setThemeColorsLight(next);
    if (liveColorPreview) {
      broadcastLiveColors(next, themeColorsDark);
    }
  };

  const handleDarkPaletteChange = (next: ThemeColorPalette) => {
    setThemeColorsDark(next);
    if (liveColorPreview) {
      broadcastLiveColors(themeColorsLight, next);
    }
  };

  const handleToggleLiveColorPreview = (enabled: boolean) => {
    setLiveColorPreview(enabled);
    if (enabled) {
      broadcastLiveColors(themeColorsLight, themeColorsDark);
    } else {
      const saved = loadThemeConfigFromCache();
      broadcastLiveColors(saved.light, saved.dark);
    }
  };

  // 2c. Full Site Per-Element Typography (Super Admin Only)
  const [siteTypography, setSiteTypography] = useState<SiteTypographyConfig>(() => loadTypographyConfigFromCache());
  const [liveTypographyPreview, setLiveTypographyPreview] = useState(true);
  const [typographyAutoSyncStatus, setTypographyAutoSyncStatus] = useState<'idle' | 'syncing' | 'synced' | 'error'>('idle');
  const typographyAutoSaveTimerRef = useRef<number | null>(null);

  const broadcastLiveTypography = (next: SiteTypographyConfig) => {
    window.dispatchEvent(
      new CustomEvent<SiteTypographyConfig>(SITE_TYPOGRAPHY_EVENT, {
        detail: next,
      })
    );
  };

  const persistTypographyGlobally = async (next: SiteTypographyConfig, silentLog = true) => {
    if (currentUser?.role !== 'admin') return;
    setTypographyAutoSyncStatus('syncing');
    try {
      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: {
          ...getStoredAuthHeaders(),
          'Content-Type': 'application/json',
          'x-caller-name': encodeURIComponent(currentUser?.full_name || currentUser?.username || 'مشرف المكتبة'),
          'x-caller-role': currentUser?.role || 'admin',
          'x-caller-id': String(currentUser?.id || 0),
        },
        body: JSON.stringify({
          site_typography_config: JSON.stringify(next),
          silent_log: silentLog,
        }),
      });
      if (!res.ok) {
        setTypographyAutoSyncStatus('error');
        return;
      }
      saveTypographyConfigToCache(next);
      setTypographyAutoSyncStatus('synced');
      if (onRefreshData) onRefreshData();
    } catch {
      setTypographyAutoSyncStatus('error');
    }
  };

  useEffect(() => {
    return () => {
      if (typographyAutoSaveTimerRef.current) {
        window.clearTimeout(typographyAutoSaveTimerRef.current);
      }
    };
  }, []);

  const handleTypographyChange = (next: SiteTypographyConfig) => {
    setSiteTypography(next);
    if (liveTypographyPreview) {
      broadcastLiveTypography(next);
      if (currentUser?.role === 'admin') {
        setTypographyAutoSyncStatus('syncing');
        if (typographyAutoSaveTimerRef.current) {
          window.clearTimeout(typographyAutoSaveTimerRef.current);
        }
        typographyAutoSaveTimerRef.current = window.setTimeout(() => {
          persistTypographyGlobally(next, true);
        }, 500);
      }
    }
  };

  const handleToggleLiveTypographyPreview = (enabled: boolean) => {
    setLiveTypographyPreview(enabled);
    if (enabled) {
      broadcastLiveTypography(siteTypography);
    } else {
      broadcastLiveTypography(loadTypographyConfigFromCache());
    }
  };

  // 3. Portal Control & Student Feature Permissions Freedom (NEW!)
  const [portalAllowCardPrint, setPortalAllowCardPrint] = useState('true');
  const [portalAllowRatings, setPortalAllowRatings] = useState('true');
  const [portalAllowRecommendations, setPortalAllowRecommendations] = useState('true');
  const [portalAllowReadingCertificate, setPortalAllowReadingCertificate] = useState('true');
  const [portalAllowStudentRequests, setPortalAllowStudentRequests] = useState('true');
  const [portalSoundEffects, setPortalSoundEffects] = useState('true');
  const [portalShowShelfLocation, setPortalShowShelfLocation] = useState('true');
  const [portalShowCopiesCount, setPortalShowCopiesCount] = useState('true');

  // 3b. Al-Faisal Weekly Magazine & Quotes Visibility Controls (Super Admin Only)
  const [magazinesEnabled, setMagazinesEnabled] = useState('true');
  const [magazinesUploadRoles, setMagazinesUploadRoles] = useState<string[]>(['admin', 'manager']);
  const [magazinesQuotesEnabled, setMagazinesQuotesEnabled] = useState('true');
  const [magazinesQuotesRequireAuth, setMagazinesQuotesRequireAuth] = useState('true');
  const [magazinesQuotesManagerToggleVisible, setMagazinesQuotesManagerToggleVisible] = useState('true');
  const [magazinesQuotesViewRoles, setMagazinesQuotesViewRoles] = useState<string[]>(['admin', 'manager', 'librarian']);
  const [magazinesQuotesStudentVisibility, setMagazinesQuotesStudentVisibility] = useState<'none' | 'reading_group' | 'all'>('reading_group');
  const [magazinesQuotesPledgeEnabled, setMagazinesQuotesPledgeEnabled] = useState<'true' | 'false'>('true');
  const [magazinesQuotesPledgeText, setMagazinesQuotesPledgeText] = useState(
    'أتعهد أن المعلومات المرفقة أعلاه صحيحة ودقيقة لغوياً'
  );
  const [magazinesQuotesNoticeText, setMagazinesQuotesNoticeText] = useState(
    'علمًا أنه لن يُعتمد اقتباسك في مجلة الفيصل إذا كان غير دقيق لغوياً'
  );
  const [magazinesQuotesNoticeVisible, setMagazinesQuotesNoticeVisible] = useState<'true' | 'false'>('true');
  const [readingGroupName, setReadingGroupName] = useState('مجموعة القراءة');
  const [magazinesQuotesAllowedUserIds, setMagazinesQuotesAllowedUserIds] = useState<number[]>([]);
  const [magazinesQuotesBlockedUserIds, setMagazinesQuotesBlockedUserIds] = useState<number[]>([]);
  // Quote Review, Archive & Delete Workflow Settings (Super Admin Only)
  const DEFAULT_QUOTE_ARCHIVE_REASONS = [
    'اقتباس مكرر',
    'تمت مراجعته وحفظه في الأرشيف',
    'معلومات الكتاب أو الصفحة غير مكتملة',
    'غير مطابق لمعايير النشر',
  ];
  const [quoteReviewerUserId, setQuoteReviewerUserId] = useState<string>('');
  const [quoteReviewerTitle, setQuoteReviewerTitle] = useState<string>('مراجع الاقتباسات');
  const [quotePendingViewMode, setQuotePendingViewMode] = useState<'reviewer_and_admin' | 'managers_and_reviewer' | 'custom'>('reviewer_and_admin');
  const [quotePendingViewUserIds, setQuotePendingViewUserIds] = useState<number[]>([]);
  const [quoteAllowManagerDelete, setQuoteAllowManagerDelete] = useState<'true' | 'false'>('false');
  const [quoteAllowManagerRereview, setQuoteAllowManagerRereview] = useState<'true' | 'false'>('false');
  const [quoteArchiveReasons, setQuoteArchiveReasons] = useState<string[]>(DEFAULT_QUOTE_ARCHIVE_REASONS);
  const [quoteArchiveAllowNote, setQuoteArchiveAllowNote] = useState<'true' | 'false'>('true');
  const [newArchiveReasonDraft, setNewArchiveReasonDraft] = useState('');
  const [editingArchiveReasonIdx, setEditingArchiveReasonIdx] = useState<number | null>(null);
  const [editingArchiveReasonVal, setEditingArchiveReasonVal] = useState('');
  const [quoteWorkflowSyncStatus, setQuoteWorkflowSyncStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [visibilityUsersList, setVisibilityUsersList] = useState<UserType[]>([]);
  const [loadingVisibilityUsers, setLoadingVisibilityUsers] = useState(false);
  const [visibilitySearch, setVisibilitySearch] = useState('');
  const [visibilityFilterMode, setVisibilityFilterMode] = useState<'all' | 'students' | 'reading_group' | 'staff' | 'custom'>('all');
  const [magazinesSyncStatus, setMagazinesSyncStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');

  // Student Settings Visibility & Detailed Permissions (Controlled by Admins!)
  const [studentShowSettingsBtn, setStudentShowSettingsBtn] = useState('true');
  const [studentShowProfile, setStudentShowProfile] = useState('true');
  const [studentAllowProfileEdit, setStudentAllowProfileEdit] = useState('true');
  const [studentAllowAvatarChange, setStudentAllowAvatarChange] = useState('true');
  const [studentAllowSavedBooks, setStudentAllowSavedBooks] = useState('true');
  const [studentShowGoals, setStudentShowGoals] = useState('true');
  const [studentAllowGoalsEdit, setStudentAllowGoalsEdit] = useState('true');
  const [studentShowTheme, setStudentShowTheme] = useState('true');
  const [studentAllowThemeChange, setStudentAllowThemeChange] = useState('true');
  const [studentAllowDensityChange, setStudentAllowDensityChange] = useState('true');
  const [studentAllowDeweyToggle, setStudentAllowDeweyToggle] = useState('true');
  const [studentShowPreferences, setStudentShowPreferences] = useState('true');
  const [studentAllowLoanType, setStudentAllowLoanType] = useState('true');
  const [studentAllowReminderDays, setStudentAllowReminderDays] = useState('true');
  const [studentAllowSoundToggle, setStudentAllowSoundToggle] = useState('true');
  const [studentShowCard, setStudentShowCard] = useState('true');
  const [studentAllowCardCustomization, setStudentAllowCardCustomization] = useState('true');
  const [studentShowPassport, setStudentShowPassport] = useState('true');
  const [studentShowPassword, setStudentShowPassword] = useState('true');
  const [studentAllowPasswordChange, setStudentAllowPasswordChange] = useState('true');

  const applyStudentSettingsPreset = (preset: 'all' | 'balanced' | 'strict' | 'hidden') => {
    if (preset === 'all') {
      setStudentShowSettingsBtn('true');
      setStudentShowProfile('true');
      setStudentAllowProfileEdit('true');
      setStudentAllowAvatarChange('true');
      setStudentAllowSavedBooks('true');
      setStudentShowGoals('true');
      setStudentAllowGoalsEdit('true');
      setStudentShowTheme('true');
      setStudentAllowThemeChange('true');
      setStudentAllowDensityChange('true');
      setStudentAllowDeweyToggle('true');
      setStudentShowPreferences('true');
      setStudentAllowLoanType('true');
      setStudentAllowReminderDays('true');
      setStudentAllowSoundToggle('true');
      setStudentShowCard('true');
      setStudentAllowCardCustomization('true');
      setPortalAllowCardPrint('true');
      setStudentShowPassport('true');
      setPortalAllowReadingCertificate('true');
      setStudentShowPassword('true');
      setStudentAllowPasswordChange('true');
    } else if (preset === 'balanced') {
      setStudentShowSettingsBtn('true');
      setStudentShowProfile('true');
      setStudentAllowProfileEdit('false');
      setStudentAllowAvatarChange('true');
      setStudentAllowSavedBooks('true');
      setStudentShowGoals('true');
      setStudentAllowGoalsEdit('true');
      setStudentShowTheme('true');
      setStudentAllowThemeChange('true');
      setStudentAllowDensityChange('true');
      setStudentAllowDeweyToggle('true');
      setStudentShowPreferences('true');
      setStudentAllowLoanType('true');
      setStudentAllowReminderDays('true');
      setStudentAllowSoundToggle('true');
      setStudentShowCard('true');
      setStudentAllowCardCustomization('false');
      setPortalAllowCardPrint('true');
      setStudentShowPassport('true');
      setPortalAllowReadingCertificate('true');
      setStudentShowPassword('false');
      setStudentAllowPasswordChange('false');
    } else if (preset === 'strict') {
      setStudentShowSettingsBtn('true');
      setStudentShowProfile('true');
      setStudentAllowProfileEdit('false');
      setStudentAllowAvatarChange('false');
      setStudentAllowSavedBooks('true');
      setStudentShowGoals('true');
      setStudentAllowGoalsEdit('false');
      setStudentShowTheme('false');
      setStudentAllowThemeChange('false');
      setStudentAllowDensityChange('false');
      setStudentAllowDeweyToggle('false');
      setStudentShowPreferences('false');
      setStudentAllowLoanType('false');
      setStudentAllowReminderDays('false');
      setStudentAllowSoundToggle('false');
      setStudentShowCard('true');
      setStudentAllowCardCustomization('false');
      setPortalAllowCardPrint('false');
      setStudentShowPassport('true');
      setPortalAllowReadingCertificate('false');
      setStudentShowPassword('false');
      setStudentAllowPasswordChange('false');
    } else if (preset === 'hidden') {
      setStudentShowSettingsBtn('false');
      setStudentShowProfile('false');
      setStudentAllowAvatarChange('false');
      setStudentAllowSavedBooks('false');
      setStudentShowGoals('false');
      setStudentShowTheme('false');
      setStudentShowPreferences('false');
      setStudentShowCard('false');
      setStudentShowPassport('false');
      setStudentShowPassword('false');
      setStudentAllowPasswordChange('false');
    }
  };

  // 4. Student Registration & Account Policies
  const [allowStudentSelfRegistration, setAllowStudentSelfRegistration] = useState('true');
  const [requireCivilId, setRequireCivilId] = useState('false');
  const [requirePhone, setRequirePhone] = useState('true');
  const [allowStudentEditPhone, setAllowStudentEditPhone] = useState('true');

  // 5. Schedule & Library Status
  const [libraryStatus, setLibraryStatus] = useState<'open' | 'inventory' | 'exams' | 'closed'>('open');
  const [showStatusBanner, setShowStatusBanner] = useState('true');
  const [statusBannerMessage, setStatusBannerMessage] = useState(
    'أهلاً بكم في مركز مصادر التعلم بثانوية الفيصل. الاستعارة متاحة يومياً خلال الفسحة وحصص الأنشطة.'
  );
  const [freezeDuringExams, setFreezeDuringExams] = useState('false');
  const [openDuringFirstBreak, setOpenDuringFirstBreak] = useState('true');
  const [openDuringSecondBreak, setOpenDuringSecondBreak] = useState('true');
  const [openDuringFreePeriods, setOpenDuringFreePeriods] = useState('true');

  // 6. Overdue & Sanctions Policies
  const [autoBlockOverdue, setAutoBlockOverdue] = useState('true');
  const [lowStockThreshold, setLowStockThreshold] = useState('1');
  const [noticeGraceDays, setNoticeGraceDays] = useState('3');
  const [urgentNoticeDays, setUrgentNoticeDays] = useState('7');
  const [notifyOnNewRequest, setNotifyOnNewRequest] = useState('true');

  // 7. Templates & WhatsApp Messaging
  const [officialMinistryHeader, setOfficialMinistryHeader] = useState('المملكة العربية السعودية - وزارة التعليم');
  const [librarianSignatureName, setLibrarianSignatureName] = useState('أ. فهد القحطاني');
  const [whatsappReminderTemplate, setWhatsappReminderTemplate] = useState(
    'عزيزي ولي أمر الطالب {اسم_الطالب}، نود تذكيركم بموعد إعادة كتاب ({عنوان_الكتاب}) لمكتبة {اسم_المكتبة} والمقرر في تاريخ {موعد_الإرجاع}. شاكرين حرصكم واهتمامكم.'
  );
  const [copiedTemplate, setCopiedTemplate] = useState(false);

  // 8. Spine Labels & Dewey Decimal Stickers
  const [spineLabelFontSize, setSpineLabelFontSize] = useState('medium');
  const [deweyStickerPrefix, setDeweyStickerPrefix] = useState('م.ف');
  const [deweyStickerSize, setDeweyStickerSize] = useState<'standard' | 'compact' | 'large'>('standard');
  const [deweyStickerBarcode, setDeweyStickerBarcode] = useState('true');
  const [deweyStickerAuthorLetters, setDeweyStickerAuthorLetters] = useState('true');

  // 9. Discord Bot & Multi-Channel Reliability Settings (Super Admin Only)
  const [discordBotToken, setDiscordBotToken] = useState('');
  const [discordGuildId, setDiscordGuildId] = useState('');
  const [showBotToken, setShowBotToken] = useState(false);
  const [discordCategoryId, setDiscordCategoryId] = useState('');
  const [discordChannelLoans, setDiscordChannelLoans] = useState('');
  const [discordChannelRequests, setDiscordChannelRequests] = useState('');
  const [discordChannelReturns, setDiscordChannelReturns] = useState('');
  const [discordChannelBooks, setDiscordChannelBooks] = useState('');
  const [discordChannelCategories, setDiscordChannelCategories] = useState('');
  const [discordChannelPatrons, setDiscordChannelPatrons] = useState('');
  const [discordChannelSecurity, setDiscordChannelSecurity] = useState('');
  const [discordChannelSystem, setDiscordChannelSystem] = useState('');
  const [discordChannelBackups, setDiscordChannelBackups] = useState('');
  const [discordWebhookUrl, setDiscordWebhookUrl] = useState('');
  const [discordDailyBackupEnabled, setDiscordDailyBackupEnabled] = useState('false');
  const [discordDailyBackupHour, setDiscordDailyBackupHour] = useState('03');
  const [backupSchedules, setBackupSchedules] = useState<BackupScheduleItem[]>([]);
  const [isScheduleEditorOpen, setIsScheduleEditorOpen] = useState(false);
  const [editingScheduleId, setEditingScheduleId] = useState<string | null>(null);
  const [schedNameInput, setSchedNameInput] = useState('');
  const [schedTimeInput, setSchedTimeInput] = useState('03:00');
  const [schedContinentInput, setSchedContinentInput] = useState('Asia');
  const [schedTimezoneInput, setSchedTimezoneInput] = useState('Asia/Riyadh');
  const [schedTimezoneSearch, setSchedTimezoneSearch] = useState('');
  const [schedFormError, setSchedFormError] = useState<string | null>(null);
  const [isSavingSchedule, setIsSavingSchedule] = useState(false);
  const [scheduleStatusMsg, setScheduleStatusMsg] = useState<string | null>(null);
  const [discordSendLogs, setDiscordSendLogs] = useState('true');
  const [isSettingUpDiscordBot, setIsSettingUpDiscordBot] = useState(false);
  const [discordSetupResult, setDiscordSetupResult] = useState<any | null>(null);
  const [isSendingDiscordBackup, setIsSendingDiscordBackup] = useState(false);
  const [discordDispatchMessage, setDiscordDispatchMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [discordGatewayStatus, setDiscordGatewayStatus] = useState<{
    state: 'disconnected' | 'connecting' | 'online' | 'reconnecting' | 'error';
    connected: boolean;
    botTag: string | null;
    latencyMs: number | null;
    connectedSince: string | null;
    lastError: string | null;
  } | null>(null);
  const [isRefreshingDiscordStatus, setIsRefreshingDiscordStatus] = useState(false);

  // System Health Check state
  const [isCheckingHealth, setIsCheckingHealth] = useState(false);
  const [healthCheckData, setHealthCheckData] = useState<any | null>(null);

  const fetchDiscordGatewayStatus = async () => {
    if (currentUser?.role !== 'admin') return;
    setIsRefreshingDiscordStatus(true);
    try {
      const res = await fetch('/api/settings/discord/status', {
        headers: {
          ...getStoredAuthHeaders(),
          'x-caller-role': currentUser?.role || 'admin',
          'x-caller-id': String(currentUser?.id || 0),
        },
      });
      if (res.ok) {
        const data = await res.json();
        if (data.gateway) {
          setDiscordGatewayStatus(data.gateway);
        }
        if (data.channels) {
          if (data.channels.categoryId !== undefined) setDiscordCategoryId(data.channels.categoryId || '');
          if (data.channels.loans !== undefined) setDiscordChannelLoans(data.channels.loans || '');
          if (data.channels.requests !== undefined) setDiscordChannelRequests(data.channels.requests || '');
          if (data.channels.returns !== undefined) setDiscordChannelReturns(data.channels.returns || '');
          if (data.channels.books !== undefined) setDiscordChannelBooks(data.channels.books || '');
          if (data.channels.categories !== undefined) setDiscordChannelCategories(data.channels.categories || '');
          if (data.channels.patrons !== undefined) setDiscordChannelPatrons(data.channels.patrons || '');
          if (data.channels.security !== undefined) setDiscordChannelSecurity(data.channels.security || '');
          if (data.channels.system !== undefined) setDiscordChannelSystem(data.channels.system || '');
          if (data.channels.backups !== undefined) setDiscordChannelBackups(data.channels.backups || '');
        }
      }
    } catch {
      // ignore silent poll failure
    } finally {
      setIsRefreshingDiscordStatus(false);
    }
  };

  // Load settings on mount
  useEffect(() => {
    let isMounted = true;
    setLoading(true);
    fetch('/api/settings', {
      cache: 'no-store',
      headers: {
        ...getStoredAuthHeaders(),
      },
    })
      .then((res) => (res.ok ? res.json() : {}))
      .then((data: Record<string, any>) => {
        if (!isMounted) return;
        if (data.school_name) setSchoolName(data.school_name);
        if (data.library_name) setLibraryName(data.library_name);
        if (data.default_loan_days) setDefaultLoanDays(String(data.default_loan_days));
        if (data.max_books_per_student) setMaxBooksPerStudent(String(data.max_books_per_student));
        if (data.max_renewals) setMaxRenewals(String(data.max_renewals));
        if (data.fine_per_day !== undefined) setFinePerDay(String(data.fine_per_day));
        if (data.allow_internal_loans !== undefined) setAllowInternalLoans(String(data.allow_internal_loans));
        if (data.reservation_hold_days) setReservationHoldDays(String(data.reservation_hold_days));
        if (data.allow_student_self_renewal !== undefined) setAllowStudentSelfRenewal(String(data.allow_student_self_renewal));
        if (data.instant_auto_approve !== undefined) setInstantAutoApprove(String(data.instant_auto_approve));
        if (data.allow_weekend_borrow !== undefined) setAllowWeekendBorrow(String(data.allow_weekend_borrow));
        if (data.allow_reserve_unavailable !== undefined) setAllowReserveUnavailable(String(data.allow_reserve_unavailable));
        if (data.min_return_hours !== undefined) setMinReturnHours(String(data.min_return_hours));
        if (data.conduct_points_fine !== undefined) setConductPointsFine(String(data.conduct_points_fine));
        if (data.restrict_external_low_copies_enabled !== undefined) {
          setRestrictExternalLowCopiesEnabled(
            String(data.restrict_external_low_copies_enabled) === 'false' ? 'false' : 'true'
          );
        }
        if (data.restrict_external_min_copies !== undefined) {
          const parsedMin = parseInt(String(data.restrict_external_min_copies), 10);
          setRestrictExternalMinCopies(String(Number.isFinite(parsedMin) ? Math.max(1, Math.min(100, parsedMin)) : 1));
        }
        if (data.restrict_external_copies_basis !== undefined) {
          setRestrictExternalCopiesBasis(data.restrict_external_copies_basis === 'available' ? 'available' : 'total');
        }
        if (data.restrict_external_allow_staff_override !== undefined) {
          setRestrictExternalAllowStaffOverride(
            String(data.restrict_external_allow_staff_override) === 'true' ? 'true' : 'false'
          );
        }

        if (data.library_accent_color) setLibraryAccentColor(data.library_accent_color as any);
        if (data.school_emblem_icon) setSchoolEmblemIcon(data.school_emblem_icon as any);
        if (data.banner_alert_style) setBannerAlertStyle(data.banner_alert_style as any);
        if (data.library_hero_title) setLibraryHeroTitle(data.library_hero_title);
        if (data.library_hero_subtitle) setLibraryHeroSubtitle(data.library_hero_subtitle);
        if (data.library_whatsapp_contact !== undefined) setLibraryWhatsappContact(data.library_whatsapp_contact);
        if (data.library_email_contact !== undefined) setLibraryEmailContact(data.library_email_contact);
        if (data.borrowing_terms_pledge) setBorrowingTermsPledge(data.borrowing_terms_pledge);
        if (data.footer_copyright_text) setFooterCopyrightText(data.footer_copyright_text);
        if (data.legal_pages_enabled !== undefined) {
          setLegalPagesEnabled(String(data.legal_pages_enabled) === 'false' ? 'false' : 'true');
        }
        if (data.privacy_policy_enabled !== undefined) {
          setPrivacyPolicyEnabled(String(data.privacy_policy_enabled) === 'false' ? 'false' : 'true');
        }
        if (data.privacy_policy_text) setPrivacyPolicyText(data.privacy_policy_text);
        if (data.terms_of_use_enabled !== undefined) {
          setTermsOfUseEnabled(String(data.terms_of_use_enabled) === 'false' ? 'false' : 'true');
        }
        if (data.terms_of_use_text) setTermsOfUseText(data.terms_of_use_text);
        if (data.help_faq_enabled !== undefined) {
          setHelpFaqEnabled(String(data.help_faq_enabled) === 'false' ? 'false' : 'true');
        }
        if (data.help_faq_text) setHelpFaqText(data.help_faq_text);
        if (data.theme_colors_light !== undefined) {
          setThemeColorsLight(parsePaletteSetting(data.theme_colors_light, DEFAULT_LIGHT_PALETTE));
        }
        if (data.theme_colors_dark !== undefined) {
          setThemeColorsDark(parsePaletteSetting(data.theme_colors_dark, DEFAULT_DARK_PALETTE));
        }
        if (data.site_typography_config !== undefined) {
          const parsedTypo = parseTypographyConfigFromSettings(data);
          setSiteTypography(parsedTypo);
          setTypographyAutoSyncStatus('synced');
        }

        if (data.portal_allow_card_print !== undefined) setPortalAllowCardPrint(String(data.portal_allow_card_print));
        if (data.portal_allow_ratings !== undefined) setPortalAllowRatings(String(data.portal_allow_ratings));
        if (data.portal_allow_recommendations !== undefined) setPortalAllowRecommendations(String(data.portal_allow_recommendations));
        if (data.portal_allow_reading_certificate !== undefined) setPortalAllowReadingCertificate(String(data.portal_allow_reading_certificate));
        if (data.portal_allow_student_requests !== undefined) setPortalAllowStudentRequests(String(data.portal_allow_student_requests));
        if (data.portal_sound_effects !== undefined) setPortalSoundEffects(String(data.portal_sound_effects));
        if (data.portal_show_shelf_location !== undefined) setPortalShowShelfLocation(String(data.portal_show_shelf_location));
        if (data.portal_show_copies_count !== undefined) setPortalShowCopiesCount(String(data.portal_show_copies_count));

        if (data.student_show_settings_btn !== undefined) setStudentShowSettingsBtn(String(data.student_show_settings_btn));
        if (data.student_show_profile !== undefined) setStudentShowProfile(String(data.student_show_profile));
        if (data.student_allow_profile_edit !== undefined) setStudentAllowProfileEdit(String(data.student_allow_profile_edit));
        if (data.student_allow_avatar_change !== undefined) setStudentAllowAvatarChange(String(data.student_allow_avatar_change));
        if (data.student_allow_saved_books !== undefined) setStudentAllowSavedBooks(String(data.student_allow_saved_books));
        if (data.student_show_goals !== undefined) setStudentShowGoals(String(data.student_show_goals));
        if (data.student_allow_goals_edit !== undefined) setStudentAllowGoalsEdit(String(data.student_allow_goals_edit));
        if (data.student_show_theme !== undefined) setStudentShowTheme(String(data.student_show_theme));
        if (data.student_allow_theme_change !== undefined) setStudentAllowThemeChange(String(data.student_allow_theme_change));
        if (data.student_allow_density_change !== undefined) setStudentAllowDensityChange(String(data.student_allow_density_change));
        if (data.student_allow_dewey_toggle !== undefined) setStudentAllowDeweyToggle(String(data.student_allow_dewey_toggle));
        if (data.student_show_preferences !== undefined) setStudentShowPreferences(String(data.student_show_preferences));
        if (data.student_allow_loan_type !== undefined) setStudentAllowLoanType(String(data.student_allow_loan_type));
        if (data.student_allow_reminder_days !== undefined) setStudentAllowReminderDays(String(data.student_allow_reminder_days));
        if (data.student_allow_sound_toggle !== undefined) setStudentAllowSoundToggle(String(data.student_allow_sound_toggle));
        if (data.student_show_card !== undefined) setStudentShowCard(String(data.student_show_card));
        if (data.student_allow_card_customization !== undefined) setStudentAllowCardCustomization(String(data.student_allow_card_customization));
        if (data.student_show_passport !== undefined) setStudentShowPassport(String(data.student_show_passport));
        if (data.student_show_password !== undefined) setStudentShowPassword(String(data.student_show_password));
        if (data.student_allow_password_change !== undefined) setStudentAllowPasswordChange(String(data.student_allow_password_change));

        if (data.allow_student_self_registration !== undefined) setAllowStudentSelfRegistration(String(data.allow_student_self_registration));
        if (data.require_civil_id !== undefined) setRequireCivilId(String(data.require_civil_id));
        if (data.require_phone !== undefined) setRequirePhone(String(data.require_phone));
        if (data.allow_student_edit_phone !== undefined) setAllowStudentEditPhone(String(data.allow_student_edit_phone));

        if (data.library_status) setLibraryStatus(data.library_status as any);
        if (data.show_status_banner !== undefined) setShowStatusBanner(String(data.show_status_banner));
        if (data.status_banner_message) setStatusBannerMessage(data.status_banner_message);
        if (data.freeze_during_exams !== undefined) setFreezeDuringExams(String(data.freeze_during_exams));
        if (data.open_during_first_break !== undefined) setOpenDuringFirstBreak(String(data.open_during_first_break));
        if (data.open_during_second_break !== undefined) setOpenDuringSecondBreak(String(data.open_during_second_break));
        if (data.open_during_free_periods !== undefined) setOpenDuringFreePeriods(String(data.open_during_free_periods));

        if (data.auto_block_overdue !== undefined) setAutoBlockOverdue(String(data.auto_block_overdue));
        if (data.low_stock_threshold) setLowStockThreshold(String(data.low_stock_threshold));
        if (data.notice_grace_days) setNoticeGraceDays(String(data.notice_grace_days));
        if (data.urgent_notice_days) setUrgentNoticeDays(String(data.urgent_notice_days));
        if (data.notify_on_new_request !== undefined) setNotifyOnNewRequest(String(data.notify_on_new_request));

        if (data.official_ministry_header) setOfficialMinistryHeader(data.official_ministry_header);
        if (data.librarian_signature_name) setLibrarianSignatureName(data.librarian_signature_name);
        if (data.whatsapp_reminder_template) setWhatsappReminderTemplate(data.whatsapp_reminder_template);

        if (data.spine_label_font_size) setSpineLabelFontSize(data.spine_label_font_size);
        if (data.dewey_sticker_prefix) setDeweyStickerPrefix(data.dewey_sticker_prefix);
        if (data.dewey_sticker_size) setDeweyStickerSize(data.dewey_sticker_size as any);
        if (data.dewey_sticker_barcode !== undefined) setDeweyStickerBarcode(String(data.dewey_sticker_barcode));
        if (data.dewey_sticker_author_letters !== undefined) setDeweyStickerAuthorLetters(String(data.dewey_sticker_author_letters));

        if (data.discord_bot_token !== undefined) setDiscordBotToken(data.discord_bot_token);
        if (data.discord_guild_id !== undefined) setDiscordGuildId(data.discord_guild_id);
        if (data.discord_category_id !== undefined) setDiscordCategoryId(data.discord_category_id);
        if (data.discord_channel_loans !== undefined) setDiscordChannelLoans(data.discord_channel_loans);
        if (data.discord_channel_requests !== undefined) setDiscordChannelRequests(data.discord_channel_requests);
        if (data.discord_channel_returns !== undefined) setDiscordChannelReturns(data.discord_channel_returns);
        if (data.discord_channel_books !== undefined) setDiscordChannelBooks(data.discord_channel_books);
        if (data.discord_channel_categories !== undefined) setDiscordChannelCategories(data.discord_channel_categories);
        if (data.discord_channel_patrons !== undefined) setDiscordChannelPatrons(data.discord_channel_patrons);
        if (data.discord_channel_security !== undefined) setDiscordChannelSecurity(data.discord_channel_security);
        if (data.discord_channel_system !== undefined) setDiscordChannelSystem(data.discord_channel_system);
        if (data.discord_channel_backups !== undefined) setDiscordChannelBackups(data.discord_channel_backups);
        if (data.discord_webhook_url !== undefined) setDiscordWebhookUrl(data.discord_webhook_url);
        if (data.discord_daily_backup_enabled !== undefined) setDiscordDailyBackupEnabled(String(data.discord_daily_backup_enabled));
        if (data.discord_daily_backup_hour !== undefined) {
          const parsedHour = Number.parseInt(String(data.discord_daily_backup_hour), 10);
          if (Number.isInteger(parsedHour) && parsedHour >= 0 && parsedHour <= 23) {
            setDiscordDailyBackupHour(String(parsedHour).padStart(2, '0'));
          }
        }
        if (data.discord_backup_schedules !== undefined) {
          try {
            const parsed = JSON.parse(String(data.discord_backup_schedules || '[]'));
            if (Array.isArray(parsed)) {
              setBackupSchedules(parsed);
            }
          } catch {
            setBackupSchedules([]);
          }
        }
        if (data.discord_send_logs !== undefined) setDiscordSendLogs(String(data.discord_send_logs));
        if (data.magazines_enabled !== undefined) {
          setMagazinesEnabled(String(data.magazines_enabled) === 'false' ? 'false' : 'true');
        }
        if (data.magazines_quotes_enabled !== undefined) {
          setMagazinesQuotesEnabled(String(data.magazines_quotes_enabled) === 'false' ? 'false' : 'true');
        }
        if (data.magazines_quotes_require_auth !== undefined) {
          setMagazinesQuotesRequireAuth(
            String(data.magazines_quotes_require_auth) === 'false' ? 'false' : 'true'
          );
        }
        if (data.magazines_quotes_manager_toggle_visible !== undefined) {
          setMagazinesQuotesManagerToggleVisible(
            String(data.magazines_quotes_manager_toggle_visible) === 'false' ? 'false' : 'true'
          );
        }
        if (data.magazines_upload_roles !== undefined) {
          const parsedRoles = String(data.magazines_upload_roles || 'admin,manager')
            .split(',')
            .map((r: string) => r.trim())
            .filter((r: string) => r === 'admin' || r === 'manager' || r === 'librarian');
          if (!parsedRoles.includes('admin')) parsedRoles.unshift('admin');
          setMagazinesUploadRoles(Array.from(new Set(parsedRoles)));
        }
        if (data.magazines_quotes_view_roles !== undefined) {
          const parsedQuoteRoles = String(data.magazines_quotes_view_roles || 'admin,manager,librarian')
            .split(',')
            .map((r: string) => r.trim())
            .filter((r: string) => r === 'admin' || r === 'manager' || r === 'librarian');
          if (!parsedQuoteRoles.includes('admin')) parsedQuoteRoles.unshift('admin');
          setMagazinesQuotesViewRoles(Array.from(new Set(parsedQuoteRoles)));
        }
        if (data.magazines_quotes_student_visibility !== undefined) {
          const vis = String(data.magazines_quotes_student_visibility || 'reading_group').trim();
          setMagazinesQuotesStudentVisibility(
            vis === 'none' || vis === 'all' ? vis : 'reading_group'
          );
        }
        if (data.magazines_quotes_pledge_enabled !== undefined) {
          setMagazinesQuotesPledgeEnabled(
            String(data.magazines_quotes_pledge_enabled) === 'false' ? 'false' : 'true'
          );
        }
        if (data.magazines_quotes_pledge_text !== undefined) {
          setMagazinesQuotesPledgeText(
            String(data.magazines_quotes_pledge_text || '').trim() ||
              'أتعهد أن المعلومات المرفقة أعلاه صحيحة ودقيقة لغوياً'
          );
        }
        if (data.magazines_quotes_notice_text !== undefined) {
          setMagazinesQuotesNoticeText(
            String(data.magazines_quotes_notice_text || '').trim() ||
              'علمًا أنه لن يُعتمد اقتباسك في مجلة الفيصل إذا كان غير دقيق لغوياً'
          );
        }
        if (data.magazines_quotes_notice_visible !== undefined) {
          setMagazinesQuotesNoticeVisible(
            String(data.magazines_quotes_notice_visible) === 'false' ? 'false' : 'true'
          );
        }
        if (data.reading_group_name !== undefined) {
          setReadingGroupName(String(data.reading_group_name || '').trim() || 'مجموعة القراءة');
        }
        if (data.magazines_quotes_allowed_user_ids !== undefined) {
          const parsedIds = Array.from(
            new Set(
              String(data.magazines_quotes_allowed_user_ids || '')
                .split(',')
                .map((x: string) => Number(x.trim()))
                .filter((n: number) => Number.isInteger(n) && n > 0)
            )
          );
          setMagazinesQuotesAllowedUserIds(parsedIds);
        }
        if (data.magazines_quotes_blocked_user_ids !== undefined) {
          const parsedIds = Array.from(
            new Set(
              String(data.magazines_quotes_blocked_user_ids || '')
                .split(',')
                .map((x: string) => Number(x.trim()))
                .filter((n: number) => Number.isInteger(n) && n > 0)
            )
          );
          setMagazinesQuotesBlockedUserIds(parsedIds);
        }
        if (data.magazines_quotes_reviewer_user_id !== undefined) {
          const rid = Number(data.magazines_quotes_reviewer_user_id);
          setQuoteReviewerUserId(Number.isInteger(rid) && rid > 0 ? String(rid) : '');
        }
        if (data.magazines_quotes_reviewer_title !== undefined) {
          setQuoteReviewerTitle(String(data.magazines_quotes_reviewer_title || '').trim() || 'مراجع الاقتباسات');
        }
        if (data.magazines_quotes_pending_view_mode !== undefined) {
          const m = String(data.magazines_quotes_pending_view_mode || '').trim();
          setQuotePendingViewMode(
            m === 'managers_and_reviewer' || m === 'custom' ? m : 'reviewer_and_admin'
          );
        }
        if (data.magazines_quotes_pending_view_user_ids !== undefined) {
          const parsedPendingIds = Array.from(
            new Set(
              String(data.magazines_quotes_pending_view_user_ids || '')
                .split(',')
                .map((x: string) => Number(x.trim()))
                .filter((n: number) => Number.isInteger(n) && n > 0)
            )
          );
          setQuotePendingViewUserIds(parsedPendingIds);
        }
        if (data.magazines_quotes_allow_manager_delete !== undefined) {
          setQuoteAllowManagerDelete(
            String(data.magazines_quotes_allow_manager_delete) === 'true' ? 'true' : 'false'
          );
        }
        if (data.magazines_quotes_allow_manager_rereview !== undefined) {
          setQuoteAllowManagerRereview(
            String(data.magazines_quotes_allow_manager_rereview) === 'true' ? 'true' : 'false'
          );
        }
        if (data.magazines_quotes_archive_reasons !== undefined) {
          try {
            const raw = String(data.magazines_quotes_archive_reasons || '').trim();
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed)) {
              const cleaned = parsed
                .map((x) => String(x || '').trim())
                .filter(Boolean);
              setQuoteArchiveReasons(cleaned.length > 0 ? cleaned : DEFAULT_QUOTE_ARCHIVE_REASONS);
            }
          } catch {
            // keep default reasons on malformed value
          }
        }
        if (data.magazines_quotes_archive_allow_note !== undefined) {
          setQuoteArchiveAllowNote(
            String(data.magazines_quotes_archive_allow_note) === 'false' ? 'false' : 'true'
          );
        }
      })
      .catch((err) => {
        console.error('Error fetching settings:', err);
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    if (currentUser?.role === 'admin') {
      fetchDiscordGatewayStatus();
    }

    return () => {
      isMounted = false;
    };
  }, []);

  const fetchVisibilityUsers = async () => {
    if (currentUser?.role !== 'admin') return;
    setLoadingVisibilityUsers(true);
    try {
      const res = await fetch('/api/patrons', {
        cache: 'no-store',
        headers: {
          ...getStoredAuthHeaders(),
        },
      });
      if (res.ok) {
        const list = await res.json();
        if (Array.isArray(list)) {
          setVisibilityUsersList(list.filter((u: any) => !u.is_search_only && u.role !== 'search_only'));
        }
      }
    } catch {
      // ignore silent error
    } finally {
      setLoadingVisibilityUsers(false);
    }
  };

  useEffect(() => {
    if (activeSubTab === 'backup' && currentUser?.role === 'admin') {
      fetchDiscordGatewayStatus();
    }
    if (activeSubTab === 'magazines' && currentUser?.role === 'admin') {
      fetchVisibilityUsers();
    }
  }, [activeSubTab]);

  const handleSaveSettings = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (typographyAutoSaveTimerRef.current) {
      window.clearTimeout(typographyAutoSaveTimerRef.current);
      typographyAutoSaveTimerRef.current = null;
    }
    setSaving(true);
    setSaveSuccess(false);
    setErrorMessage(null);

    const payload = {
      school_name: schoolName.trim(),
      library_name: libraryName.trim(),
      default_loan_days: defaultLoanDays,
      max_books_per_student: maxBooksPerStudent,
      max_renewals: maxRenewals,
      fine_per_day: finePerDay,
      allow_internal_loans: allowInternalLoans,
      reservation_hold_days: reservationHoldDays,
      allow_student_self_renewal: allowStudentSelfRenewal,
      instant_auto_approve: instantAutoApprove,
      allow_weekend_borrow: allowWeekendBorrow,
      allow_reserve_unavailable: allowReserveUnavailable,
      min_return_hours: minReturnHours,
      conduct_points_fine: conductPointsFine,
      restrict_external_low_copies_enabled: restrictExternalLowCopiesEnabled,
      restrict_external_min_copies: String(Math.max(1, Math.min(100, parseInt(restrictExternalMinCopies, 10) || 1))),
      restrict_external_copies_basis: restrictExternalCopiesBasis,
      restrict_external_allow_staff_override: restrictExternalAllowStaffOverride,

      library_accent_color: libraryAccentColor,
      school_emblem_icon: schoolEmblemIcon,
      banner_alert_style: bannerAlertStyle,
      library_hero_title: libraryHeroTitle.trim(),
      library_hero_subtitle: libraryHeroSubtitle.trim(),
      library_whatsapp_contact: libraryWhatsappContact.trim(),
      library_email_contact: libraryEmailContact.trim(),
      borrowing_terms_pledge: borrowingTermsPledge.trim(),
      footer_copyright_text: footerCopyrightText.trim(),
      legal_pages_enabled: legalPagesEnabled,
      privacy_policy_enabled: privacyPolicyEnabled,
      privacy_policy_text: privacyPolicyText.trim(),
      terms_of_use_enabled: termsOfUseEnabled,
      terms_of_use_text: termsOfUseText.trim(),
      help_faq_enabled: helpFaqEnabled,
      help_faq_text: helpFaqText.trim(),

      portal_allow_card_print: portalAllowCardPrint,
      portal_allow_ratings: portalAllowRatings,
      portal_allow_recommendations: portalAllowRecommendations,
      portal_allow_reading_certificate: portalAllowReadingCertificate,
      portal_allow_student_requests: portalAllowStudentRequests,
      portal_sound_effects: portalSoundEffects,
      portal_show_shelf_location: portalShowShelfLocation,
      portal_show_copies_count: portalShowCopiesCount,

      student_show_settings_btn: studentShowSettingsBtn,
      student_show_profile: studentShowProfile,
      student_allow_profile_edit: studentAllowProfileEdit,
      student_allow_avatar_change: studentAllowAvatarChange,
      student_allow_saved_books: studentAllowSavedBooks,
      student_show_goals: studentShowGoals,
      student_allow_goals_edit: studentAllowGoalsEdit,
      student_show_theme: studentShowTheme,
      student_allow_theme_change: studentAllowThemeChange,
      student_allow_density_change: studentAllowDensityChange,
      student_allow_dewey_toggle: studentAllowDeweyToggle,
      student_show_preferences: studentShowPreferences,
      student_allow_loan_type: studentAllowLoanType,
      student_allow_reminder_days: studentAllowReminderDays,
      student_allow_sound_toggle: studentAllowSoundToggle,
      student_show_card: studentShowCard,
      student_allow_card_customization: studentAllowCardCustomization,
      student_show_passport: studentShowPassport,
      student_show_password: studentShowPassword,
      student_allow_password_change: studentAllowPasswordChange,

      allow_student_self_registration: allowStudentSelfRegistration,
      require_civil_id: requireCivilId,
      require_phone: requirePhone,
      allow_student_edit_phone: allowStudentEditPhone,

      library_status: libraryStatus,
      show_status_banner: showStatusBanner,
      status_banner_message: statusBannerMessage.trim(),
      freeze_during_exams: freezeDuringExams,
      open_during_first_break: openDuringFirstBreak,
      open_during_second_break: openDuringSecondBreak,
      open_during_free_periods: openDuringFreePeriods,

      auto_block_overdue: autoBlockOverdue,
      low_stock_threshold: lowStockThreshold,
      notice_grace_days: noticeGraceDays,
      urgent_notice_days: urgentNoticeDays,
      notify_on_new_request: notifyOnNewRequest,

      official_ministry_header: officialMinistryHeader.trim(),
      librarian_signature_name: librarianSignatureName.trim(),
      whatsapp_reminder_template: whatsappReminderTemplate.trim(),

      spine_label_font_size: spineLabelFontSize,
      dewey_sticker_prefix: deweyStickerPrefix.trim(),
      dewey_sticker_size: deweyStickerSize,
      dewey_sticker_barcode: deweyStickerBarcode,
      dewey_sticker_author_letters: deweyStickerAuthorLetters,
      show_shelf_to_students: portalShowShelfLocation,
      show_copies_count_to_students: portalShowCopiesCount,

      discord_bot_token: discordBotToken.trim(),
      discord_guild_id: discordGuildId.trim(),
      discord_category_id: discordCategoryId,
      discord_channel_loans: discordChannelLoans,
      discord_channel_requests: discordChannelRequests,
      discord_channel_returns: discordChannelReturns,
      discord_channel_books: discordChannelBooks,
      discord_channel_categories: discordChannelCategories,
      discord_channel_patrons: discordChannelPatrons,
      discord_channel_security: discordChannelSecurity,
      discord_channel_system: discordChannelSystem,
      discord_channel_backups: discordChannelBackups,
      discord_webhook_url: discordWebhookUrl.trim(),
      discord_daily_backup_enabled: discordDailyBackupEnabled,
      discord_daily_backup_hour: discordDailyBackupHour,
      discord_backup_schedules: JSON.stringify(backupSchedules),
      discord_send_logs: discordSendLogs,
      ...(currentUser?.role === 'admin'
        ? {
            theme_colors_light: JSON.stringify(themeColorsLight),
            theme_colors_dark: JSON.stringify(themeColorsDark),
            site_typography_config: JSON.stringify(siteTypography),
            magazines_enabled: magazinesEnabled,
            magazines_quotes_enabled: magazinesQuotesEnabled,
            magazines_quotes_require_auth: magazinesQuotesRequireAuth,
            magazines_quotes_manager_toggle_visible: magazinesQuotesManagerToggleVisible,
            magazines_upload_roles: Array.from(new Set(['admin', ...magazinesUploadRoles])).join(','),
            magazines_quotes_view_roles: Array.from(new Set(['admin', ...magazinesQuotesViewRoles])).join(','),
            magazines_quotes_student_visibility: magazinesQuotesStudentVisibility,
            reading_group_name: readingGroupName.trim() || 'مجموعة القراءة',
            magazines_quotes_allowed_user_ids: magazinesQuotesAllowedUserIds.join(','),
            magazines_quotes_blocked_user_ids: magazinesQuotesBlockedUserIds.join(','),
            magazines_quotes_reviewer_user_id: quoteReviewerUserId.trim(),
            magazines_quotes_reviewer_title: quoteReviewerTitle.trim() || 'مراجع الاقتباسات',
            magazines_quotes_pending_view_mode: quotePendingViewMode,
            magazines_quotes_pending_view_user_ids: quotePendingViewUserIds.join(','),
            magazines_quotes_allow_manager_delete: quoteAllowManagerDelete,
            magazines_quotes_allow_manager_rereview: quoteAllowManagerRereview,
            magazines_quotes_archive_reasons: JSON.stringify(quoteArchiveReasons),
            magazines_quotes_archive_allow_note: quoteArchiveAllowNote,
          }
        : {}),
    };

    try {
      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: {
          ...getStoredAuthHeaders(),
          'Content-Type': 'application/json',
          'x-caller-name': encodeURIComponent(currentUser?.full_name || currentUser?.username || 'مشرف المكتبة'),
          'x-caller-role': currentUser?.role || 'admin',
          'x-caller-id': String(currentUser?.id || 0),
        },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'فشل حفظ الإعدادات');
      }

      if (currentUser?.role === 'admin') {
        saveThemeConfigToCache({ light: themeColorsLight, dark: themeColorsDark });
        saveTypographyConfigToCache(siteTypography);
        setTypographyAutoSyncStatus('synced');
        setTimeout(() => fetchDiscordGatewayStatus(), 1200);
      }
      setSaveSuccess(true);
      if (onRefreshData) onRefreshData();
      setTimeout(() => setSaveSuccess(false), 4000);
    } catch (err: any) {
      setErrorMessage(err.message || 'حدث خطأ أثناء حفظ الإعدادات');
    } finally {
      setSaving(false);
    }
  };

  const persistMagazinesSettings = async (
    nextEnabled: string,
    nextRoles: string[],
    nextQuotesEnabled = magazinesQuotesEnabled,
    nextManagerToggleVisible = magazinesQuotesManagerToggleVisible,
    nextQuotesRequireAuth = magazinesQuotesRequireAuth,
    nextQuotesViewRoles = magazinesQuotesViewRoles,
    nextQuotesStudentVisibility = magazinesQuotesStudentVisibility,
    nextAllowedIds = magazinesQuotesAllowedUserIds,
    nextBlockedIds = magazinesQuotesBlockedUserIds,
    nextReadingGroupName = readingGroupName,
    nextQuotePledgeText = magazinesQuotesPledgeText,
    nextQuoteNoticeText = magazinesQuotesNoticeText,
    nextQuoteNoticeVisible = magazinesQuotesNoticeVisible,
    nextQuotePledgeEnabled = magazinesQuotesPledgeEnabled
  ) => {
    if (currentUser?.role !== 'admin') return;
    setMagazinesSyncStatus('saving');
    const normalizedRoles = Array.from(new Set(['admin', ...nextRoles]));
    const normalizedQuoteRoles = Array.from(new Set(['admin', ...nextQuotesViewRoles]));
    const normalizedRgName = String(nextReadingGroupName || '').trim() || 'مجموعة القراءة';
    const normalizedPledgeText =
      String(nextQuotePledgeText || '').trim() ||
      'أتعهد أن المعلومات المرفقة أعلاه صحيحة ودقيقة لغوياً';
    const normalizedNoticeText =
      String(nextQuoteNoticeText || '').trim() ||
      'علمًا أنه لن يُعتمد اقتباسك في مجلة الفيصل إذا كان غير دقيق لغوياً';
    try {
      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: {
          ...getStoredAuthHeaders(),
          'Content-Type': 'application/json',
          'x-caller-name': encodeURIComponent(currentUser?.full_name || currentUser?.username || 'مشرف المكتبة'),
          'x-caller-role': currentUser?.role || 'admin',
          'x-caller-id': String(currentUser?.id || 0),
        },
        body: JSON.stringify({
          magazines_enabled: nextEnabled,
          magazines_quotes_enabled: nextQuotesEnabled,
          magazines_quotes_require_auth: nextQuotesRequireAuth,
          magazines_quotes_manager_toggle_visible: nextManagerToggleVisible,
          magazines_upload_roles: normalizedRoles.join(','),
          magazines_quotes_view_roles: normalizedQuoteRoles.join(','),
          magazines_quotes_student_visibility: nextQuotesStudentVisibility,
          reading_group_name: normalizedRgName,
          magazines_quotes_allowed_user_ids: nextAllowedIds.join(','),
          magazines_quotes_blocked_user_ids: nextBlockedIds.join(','),
          magazines_quotes_pledge_enabled: nextQuotePledgeEnabled,
          magazines_quotes_pledge_text: normalizedPledgeText,
          magazines_quotes_notice_text: normalizedNoticeText,
          magazines_quotes_notice_visible: nextQuoteNoticeVisible,
        }),
      });
      if (!res.ok) {
        setMagazinesSyncStatus('error');
        return;
      }
      setMagazinesSyncStatus('saved');
      if (onRefreshData) onRefreshData();
      setTimeout(() => setMagazinesSyncStatus('idle'), 2500);
    } catch {
      setMagazinesSyncStatus('error');
    }
  };

  const persistQuoteWorkflowSettings = async (overrides?: {
    reviewerUserId?: string;
    reviewerTitle?: string;
    pendingViewMode?: 'reviewer_and_admin' | 'managers_and_reviewer' | 'custom';
    pendingViewUserIds?: number[];
    allowManagerDelete?: 'true' | 'false';
    allowManagerRereview?: 'true' | 'false';
    archiveReasons?: string[];
    archiveAllowNote?: 'true' | 'false';
  }) => {
    if (currentUser?.role !== 'admin') return;
    setQuoteWorkflowSyncStatus('saving');
    const nextReviewerId = overrides?.reviewerUserId ?? quoteReviewerUserId;
    const nextReviewerTitle = (overrides?.reviewerTitle ?? quoteReviewerTitle).trim() || 'مراجع الاقتباسات';
    const nextPendingMode = overrides?.pendingViewMode ?? quotePendingViewMode;
    const nextPendingIds = overrides?.pendingViewUserIds ?? quotePendingViewUserIds;
    const nextAllowMgrDelete = overrides?.allowManagerDelete ?? quoteAllowManagerDelete;
    const nextAllowMgrRereview = overrides?.allowManagerRereview ?? quoteAllowManagerRereview;
    const nextReasons = (overrides?.archiveReasons ?? quoteArchiveReasons)
      .map((s) => s.trim())
      .filter(Boolean);
    const nextAllowNote = overrides?.archiveAllowNote ?? quoteArchiveAllowNote;
    try {
      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: {
          ...getStoredAuthHeaders(),
          'Content-Type': 'application/json',
          'x-caller-name': encodeURIComponent(currentUser?.full_name || currentUser?.username || 'مشرف المكتبة'),
          'x-caller-role': currentUser?.role || 'admin',
          'x-caller-id': String(currentUser?.id || 0),
        },
        body: JSON.stringify({
          magazines_quotes_reviewer_user_id: nextReviewerId.trim(),
          magazines_quotes_reviewer_title: nextReviewerTitle,
          magazines_quotes_pending_view_mode: nextPendingMode,
          magazines_quotes_pending_view_user_ids: nextPendingIds.join(','),
          magazines_quotes_allow_manager_delete: nextAllowMgrDelete,
          magazines_quotes_allow_manager_rereview: nextAllowMgrRereview,
          magazines_quotes_archive_reasons: JSON.stringify(
            nextReasons.length > 0 ? nextReasons : DEFAULT_QUOTE_ARCHIVE_REASONS
          ),
          magazines_quotes_archive_allow_note: nextAllowNote,
        }),
      });
      if (!res.ok) {
        setQuoteWorkflowSyncStatus('error');
        return;
      }
      setQuoteWorkflowSyncStatus('saved');
      if (onRefreshData) onRefreshData();
      setTimeout(() => setQuoteWorkflowSyncStatus('idle'), 2800);
    } catch {
      setQuoteWorkflowSyncStatus('error');
    }
  };

  const handleToggleMagazineEnabled = (nextVal: 'true' | 'false') => {
    setMagazinesEnabled(nextVal);
    persistMagazinesSettings(
      nextVal,
      magazinesUploadRoles,
      magazinesQuotesEnabled,
      magazinesQuotesManagerToggleVisible,
      magazinesQuotesRequireAuth
    );
  };

  const handleToggleMagazineQuotesEnabled = (nextVal: 'true' | 'false') => {
    setMagazinesQuotesEnabled(nextVal);
    persistMagazinesSettings(
      magazinesEnabled,
      magazinesUploadRoles,
      nextVal,
      magazinesQuotesManagerToggleVisible,
      magazinesQuotesRequireAuth
    );
  };

  const handleToggleMagazineQuotesManagerVisibility = (nextVal: 'true' | 'false') => {
    setMagazinesQuotesManagerToggleVisible(nextVal);
    persistMagazinesSettings(
      magazinesEnabled,
      magazinesUploadRoles,
      magazinesQuotesEnabled,
      nextVal,
      magazinesQuotesRequireAuth
    );
  };

  const handleToggleMagazineQuotesRequireAuth = (nextVal: 'true' | 'false') => {
    setMagazinesQuotesRequireAuth(nextVal);
    persistMagazinesSettings(
      magazinesEnabled,
      magazinesUploadRoles,
      magazinesQuotesEnabled,
      magazinesQuotesManagerToggleVisible,
      nextVal
    );
  };

  const handleToggleMagazineRole = (roleKey: 'manager' | 'librarian') => {
    const exists = magazinesUploadRoles.includes(roleKey);
    const nextRoles = exists
      ? magazinesUploadRoles.filter((r) => r !== roleKey)
      : [...magazinesUploadRoles, roleKey];
    const finalRoles = Array.from(new Set(['admin', ...nextRoles]));
    setMagazinesUploadRoles(finalRoles);
    persistMagazinesSettings(
      magazinesEnabled,
      finalRoles,
      magazinesQuotesEnabled,
      magazinesQuotesManagerToggleVisible,
      magazinesQuotesRequireAuth
    );
  };

  const handleToggleQuotesViewRole = (roleKey: 'manager' | 'librarian') => {
    const exists = magazinesQuotesViewRoles.includes(roleKey);
    const nextRoles = exists
      ? magazinesQuotesViewRoles.filter((r) => r !== roleKey)
      : [...magazinesQuotesViewRoles, roleKey];
    const finalRoles = Array.from(new Set(['admin', ...nextRoles]));
    setMagazinesQuotesViewRoles(finalRoles);
    persistMagazinesSettings(
      magazinesEnabled,
      magazinesUploadRoles,
      magazinesQuotesEnabled,
      magazinesQuotesManagerToggleVisible,
      magazinesQuotesRequireAuth,
      finalRoles,
      magazinesQuotesStudentVisibility,
      magazinesQuotesAllowedUserIds,
      magazinesQuotesBlockedUserIds
    );
  };

  const handleChangeQuotesStudentVisibility = (nextVal: 'none' | 'reading_group' | 'all') => {
    setMagazinesQuotesStudentVisibility(nextVal);
    persistMagazinesSettings(
      magazinesEnabled,
      magazinesUploadRoles,
      magazinesQuotesEnabled,
      magazinesQuotesManagerToggleVisible,
      magazinesQuotesRequireAuth,
      magazinesQuotesViewRoles,
      nextVal,
      magazinesQuotesAllowedUserIds,
      magazinesQuotesBlockedUserIds
    );
  };

  const handleSetUserQuoteVisibility = (userId: number, mode: 'default' | 'allow' | 'block') => {
    let nextAllowed = magazinesQuotesAllowedUserIds.filter((id) => id !== userId);
    let nextBlocked = magazinesQuotesBlockedUserIds.filter((id) => id !== userId);
    if (mode === 'allow') {
      nextAllowed = [...nextAllowed, userId];
    } else if (mode === 'block') {
      nextBlocked = [...nextBlocked, userId];
    }
    setMagazinesQuotesAllowedUserIds(nextAllowed);
    setMagazinesQuotesBlockedUserIds(nextBlocked);
    persistMagazinesSettings(
      magazinesEnabled,
      magazinesUploadRoles,
      magazinesQuotesEnabled,
      magazinesQuotesManagerToggleVisible,
      magazinesQuotesRequireAuth,
      magazinesQuotesViewRoles,
      magazinesQuotesStudentVisibility,
      nextAllowed,
      nextBlocked
    );
  };

  const fetchLatestBackupData = async () => {
    const callerRole = currentUser?.role || 'admin';
    const callerName = currentUser?.full_name || currentUser?.username || 'مشرف المكتبة';
    const callerId = String(currentUser?.id || 0);

    const res = await fetch(
      `/api/settings/backup?caller_role=${callerRole}&caller_name=${encodeURIComponent(callerName)}`,
      {
        headers: {
          ...getStoredAuthHeaders(),
          'x-caller-name': encodeURIComponent(callerName),
          'x-caller-role': callerRole,
          'x-caller-id': callerId,
        },
      }
    );

    if (!res.ok) {
      const errJson = await res.json().catch(() => ({}));
      throw new Error(errJson.error || 'فشل تحميل النسخة الاحتياطية من الخادم');
    }

    const backupJson = await res.json();
    setBackupDataPreview(backupJson);
    return backupJson;
  };

  const handleDownloadBackup = async () => {
    try {
      setIsExportingBackup(true);
      setErrorMessage(null);
      setBackupExportSuccess(false);

      const backupJson = await fetchLatestBackupData();
      const jsonStr = JSON.stringify(backupJson, null, 2);

      // 1. Attempt programmatic file download
      let downloadTriggered = false;
      try {
        const blob = new Blob([jsonStr], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `koha-library-backup-${new Date().toISOString().split('T')[0]}.json`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(() => URL.revokeObjectURL(url), 2000);
        downloadTriggered = true;
      } catch (e) {
        console.warn('Programmatic download failed or blocked in iframe:', e);
      }

      // 2. Also try writing to clipboard for immediate convenience
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(jsonStr);
          setCopiedBackupJson(true);
          setTimeout(() => setCopiedBackupJson(false), 5000);
        }
      } catch {
        // clipboard requires permission
      }

      setBackupExportSuccess(true);
      setShowBackupModal(true);
      setTimeout(() => setBackupExportSuccess(false), 6000);
    } catch (err: any) {
      setErrorMessage(err.message || 'حدث خطأ أثناء تصدير النسخة الاحتياطية');
    } finally {
      setIsExportingBackup(false);
    }
  };

  const handleCopyBackupToClipboard = async () => {
    try {
      setIsExportingBackup(true);
      setErrorMessage(null);

      const backupJson = backupDataPreview || (await fetchLatestBackupData());
      const jsonStr = JSON.stringify(backupJson, null, 2);

      await navigator.clipboard.writeText(jsonStr);
      setCopiedBackupJson(true);
      setBackupExportSuccess(true);
      setTimeout(() => setCopiedBackupJson(false), 5000);
      setTimeout(() => setBackupExportSuccess(false), 5000);
    } catch (err: any) {
      setErrorMessage(err.message || 'فشل نسخ كود النسخة الاحتياطية للحافظة');
    } finally {
      setIsExportingBackup(false);
    }
  };

  const handleOpenBackupInspector = async () => {
    try {
      setIsExportingBackup(true);
      setErrorMessage(null);
      await fetchLatestBackupData();
      setShowBackupModal(true);
    } catch (err: any) {
      setErrorMessage(err.message || 'فشل جلب تفاصيل النسخة الاحتياطية');
    } finally {
      setIsExportingBackup(false);
    }
  };

  const handleExportCatalogCSV = async () => {
    try {
      const res = await fetch('/api/books');
      if (!res.ok) throw new Error('فشل جلب قائمة الكتب');
      const booksData = await res.json();
      const headers = ['المعرف', 'عنوان الكتاب', 'المؤلف', 'التصنيف', 'النسخ المتوفرة', 'إجمالي النسخ', 'موقع الرف', 'الرقم التسلسلي'];
      const rows = booksData.map((b: any) => [
        b.id,
        `"${(b.title || '').replace(/"/g, '""')}"`,
        `"${(b.author || '').replace(/"/g, '""')}"`,
        `"${(b.category_name || '').replace(/"/g, '""')}"`,
        b.available_copies,
        b.total_copies,
        `"${(b.shelf_location || '').replace(/"/g, '""')}"`,
        `"${(b.barcode || '').replace(/"/g, '""')}"`
      ]);
      const csvContent = '\uFEFF' + [headers.join(','), ...rows.map((r: any) => r.join(','))].join('\n');
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.setAttribute('href', url);
      link.setAttribute('download', `koha-books-catalog-${new Date().toISOString().split('T')[0]}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (e: any) {
      setErrorMessage(e.message || 'فشل تصدير الفهرس');
    }
  };

  const handleRestoreFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        setIsRestoring(true);
        setRestoreResult(null);
        setErrorMessage(null);

        const content = evt.target?.result as string;
        const backupJson = JSON.parse(content);

        const res = await fetch('/api/settings/restore', {
          method: 'POST',
          headers: {
            ...getStoredAuthHeaders(),
            'Content-Type': 'application/json',
            'x-caller-name': encodeURIComponent(currentUser?.full_name || currentUser?.username || 'مشرف المكتبة'),
            'x-caller-role': currentUser?.role || 'admin',
            'x-caller-id': String(currentUser?.id || 0),
          },
          body: JSON.stringify({ backupData: backupJson }),
        });

        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'فشلت استعادة النسخة الاحتياطية');
        }

        setRestoreResult({
          success: true,
          restoredBooks: data.details?.restoredBooks,
          restoredCategories: data.details?.restoredCategories,
          restoredLoans: data.details?.restoredLoans,
          restoredPatrons: data.details?.restoredPatrons,
          message: 'تمت استعادة النسخة الاحتياطية بنجاح وتحديث كافة السجلات والبيانات!',
        });

        if (onRefreshData) onRefreshData();
      } catch (err: any) {
        setErrorMessage(err.message || 'ملف النسخة الاحتياطية غير صالح أو تالف');
      } finally {
        setIsRestoring(false);
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    };
    reader.readAsText(file);
  };

  const handleSetupDiscordBot = async () => {
    if (!discordBotToken.trim()) {
      setDiscordDispatchMessage({ type: 'error', text: 'يرجى إدخال رمز توكن البوت (Bot Token) أولاً' });
      return;
    }
    if (!discordGuildId.trim()) {
      setDiscordDispatchMessage({ type: 'error', text: 'يرجى إدخال معرّف السيرفر (Server / Guild ID) أولاً' });
      return;
    }

    setIsSettingUpDiscordBot(true);
    setDiscordDispatchMessage(null);
    setDiscordSetupResult(null);

    try {
      const res = await fetch('/api/settings/discord/setup', {
        method: 'POST',
        headers: {
          ...getStoredAuthHeaders(),
          'Content-Type': 'application/json',
          'x-caller-role': currentUser?.role || 'admin',
          'x-caller-name': encodeURIComponent(currentUser?.full_name || currentUser?.username || 'المشرف العام'),
          'x-caller-id': String(currentUser?.id || 0),
        },
        body: JSON.stringify({
          bot_token: discordBotToken.trim(),
          guild_id: discordGuildId.trim(),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'فشل تهيئة قنوات بوت ديسكورد');
      }

      setDiscordSetupResult(data);
      if (data.channels) {
        setDiscordCategoryId(data.channels.categoryId || '');
        setDiscordChannelLoans(data.channels.loans || '');
        setDiscordChannelRequests(data.channels.requests || '');
        setDiscordChannelReturns(data.channels.returns || '');
        setDiscordChannelBooks(data.channels.books || '');
        setDiscordChannelCategories(data.channels.categories || '');
        setDiscordChannelPatrons(data.channels.patrons || '');
        setDiscordChannelSecurity(data.channels.security || '');
        setDiscordChannelSystem(data.channels.system || '');
        setDiscordChannelBackups(data.channels.backups || '');
      }
      if (data.gateway) {
        setDiscordGatewayStatus(data.gateway);
      }
      setTimeout(() => fetchDiscordGatewayStatus(), 2000);

      setDiscordDispatchMessage({
        type: 'success',
        text: '✓ تم التحقق بنجاح! تم اعتماد تصنيف "📁 مكتبة الفيصل" وتجهيز جميع قنوات السجلات وتفعيل اتصال البوت المستمر.',
      });
    } catch (err: any) {
      setDiscordDispatchMessage({
        type: 'error',
        text: err.message || 'حدث خطأ أثناء الاتصال بديسكورد أو تهيئة القنوات',
      });
    } finally {
      setIsSettingUpDiscordBot(false);
    }
  };

  const handleSendDiscordBackup = async () => {
    if (!discordBotToken.trim() && !discordWebhookUrl.trim()) {
      setDiscordDispatchMessage({
        type: 'error',
        text: 'يرجى تهيئة بوت ديسكورد أولاً أو إدخال رابط Webhook قبل إجراء الاختبار.'
      });
      return;
    }

    setIsSendingDiscordBackup(true);
    setDiscordDispatchMessage(null);
    try {
      const res = await fetch('/api/settings/backup/discord', {
        method: 'POST',
        headers: {
          ...getStoredAuthHeaders(),
          'Content-Type': 'application/json',
          'x-caller-name': encodeURIComponent(currentUser?.full_name || currentUser?.username || 'المشرف العام'),
          'x-caller-role': currentUser?.role || 'admin',
          'x-caller-id': String(currentUser?.id || 0),
        },
        body: JSON.stringify({
          bot_token: discordBotToken.trim(),
          webhook_url: discordWebhookUrl.trim(),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'فشل إرسال النسخة الاحتياطية إلى ديسكورد');
      }

      setDiscordDispatchMessage({
        type: 'success',
        text: '✓ تم إرسال ملف النسخة الاحتياطية والتقرير الإحصائي إلى قناة #النسخ-الاحتياطي في ديسكورد بنجاح!'
      });
    } catch (err: any) {
      setDiscordDispatchMessage({
        type: 'error',
        text: err.message || 'حدث خطأ أثناء الاتصال بسيرفر ديسكورد'
      });
    } finally {
      setIsSendingDiscordBackup(false);
    }
  };

  const availableContinents = getAvailableContinents();
  const filteredTimezones = filterTimezones(schedContinentInput, schedTimezoneSearch);

  const persistBackupSchedules = async (
    nextSchedules: BackupScheduleItem[],
    nextEnabled?: string,
    successNotice?: string
  ): Promise<boolean> => {
    setIsSavingSchedule(true);
    setSchedFormError(null);
    setScheduleStatusMsg(null);
    try {
      const res = await fetch('/api/settings', {
        method: 'PUT',
        headers: {
          ...getStoredAuthHeaders(),
          'Content-Type': 'application/json',
          'x-caller-name': encodeURIComponent(currentUser?.full_name || currentUser?.username || 'مشرف المكتبة'),
          'x-caller-role': currentUser?.role || 'admin',
          'x-caller-id': String(currentUser?.id || 0),
        },
        body: JSON.stringify({
          discord_backup_schedules: JSON.stringify(nextSchedules),
          ...(nextEnabled !== undefined ? { discord_daily_backup_enabled: nextEnabled } : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setSchedFormError(data.error || 'تعذر حفظ مواعيد النسخ التلقائي.');
        return false;
      }
      setBackupSchedules(nextSchedules);
      if (nextEnabled !== undefined) {
        setDiscordDailyBackupEnabled(nextEnabled);
      }
      if (successNotice) {
        setScheduleStatusMsg(successNotice);
      }
      if (onRefreshData) onRefreshData();
      return true;
    } catch (err: any) {
      setSchedFormError(err?.message || 'حدث خطأ أثناء حفظ موعد النسخ التلقائي.');
      return false;
    } finally {
      setIsSavingSchedule(false);
    }
  };

  const openNewScheduleEditor = () => {
    setEditingScheduleId(null);
    setSchedNameInput('');
    setSchedTimeInput(`${discordDailyBackupHour || '03'}:00`);
    setSchedContinentInput('Asia');
    setSchedTimezoneInput('Asia/Riyadh');
    setSchedTimezoneSearch('');
    setSchedFormError(null);
    setScheduleStatusMsg(null);
    setIsScheduleEditorOpen(true);
  };

  const openEditScheduleEditor = (item: BackupScheduleItem) => {
    setEditingScheduleId(item.id);
    setSchedNameInput(item.name);
    setSchedTimeInput(item.time);
    setSchedContinentInput(item.continent || item.timezone.split('/')[0] || 'Asia');
    setSchedTimezoneInput(item.timezone);
    setSchedTimezoneSearch('');
    setSchedFormError(null);
    setScheduleStatusMsg(null);
    setIsScheduleEditorOpen(true);
  };

  const handleContinentSelectChange = (nextContinent: string) => {
    setSchedContinentInput(nextContinent);
    const matches = filterTimezones(nextContinent, schedTimezoneSearch);
    if (matches.length > 0 && !matches.some((m) => m.timezone === schedTimezoneInput)) {
      const riyadh = matches.find((m) => m.timezone === 'Asia/Riyadh');
      setSchedTimezoneInput(riyadh ? riyadh.timezone : matches[0].timezone);
    }
  };

  const handleTimezoneSearchChange = (q: string) => {
    setSchedTimezoneSearch(q);
    const matches = filterTimezones(schedContinentInput, q);
    if (matches.length > 0 && !matches.some((m) => m.timezone === schedTimezoneInput)) {
      setSchedTimezoneInput(matches[0].timezone);
    }
  };

  const handleSaveScheduleItem = async () => {
    const cleanName = schedNameInput.trim();
    if (!cleanName) {
      setSchedFormError('يرجى كتابة اسم للموعد (مثال: نسخة نهاية الدوام).');
      return;
    }
    if (!/^([01]\d|2[0-3]):([0-5]\d)$/.test(schedTimeInput)) {
      setSchedFormError('يرجى تحديد الوقت بشكل صحيح.');
      return;
    }
    if (!schedTimezoneInput) {
      setSchedFormError('يرجى اختيار المنطقة الزمنية.');
      return;
    }

    const derivedContinent =
      schedContinentInput && schedContinentInput !== 'all'
        ? schedContinentInput
        : schedTimezoneInput.split('/')[0] || 'Asia';

    let nextList: BackupScheduleItem[];
    if (editingScheduleId) {
      nextList = backupSchedules.map((s) =>
        s.id === editingScheduleId
          ? {
              ...s,
              name: cleanName,
              time: schedTimeInput,
              continent: derivedContinent,
              timezone: schedTimezoneInput,
            }
          : s
      );
    } else {
      const newItem: BackupScheduleItem = {
        id: `sched_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: cleanName,
        time: schedTimeInput,
        continent: derivedContinent,
        timezone: schedTimezoneInput,
        enabled: true,
      };
      nextList = [...backupSchedules, newItem];
    }

    const ok = await persistBackupSchedules(
      nextList,
      discordDailyBackupEnabled === 'false' ? 'true' : undefined,
      editingScheduleId ? `تم تحديث موعد "${cleanName}" بنجاح.` : `تمت إضافة موعد "${cleanName}" وحفظه بنجاح.`
    );
    if (ok) {
      setIsScheduleEditorOpen(false);
      setEditingScheduleId(null);
    }
  };

  const handleToggleScheduleItem = async (id: string) => {
    const nextList = backupSchedules.map((s) => (s.id === id ? { ...s, enabled: !s.enabled } : s));
    await persistBackupSchedules(nextList);
  };

  const handleDeleteScheduleItem = async (id: string) => {
    const target = backupSchedules.find((s) => s.id === id);
    const nextList = backupSchedules.filter((s) => s.id !== id);
    await persistBackupSchedules(
      nextList,
      undefined,
      target ? `تم حذف موعد "${target.name}".` : 'تم حذف الموعد.'
    );
  };

  const handleRunHealthCheck = async () => {
    setIsCheckingHealth(true);
    try {
      const res = await fetch('/api/system/health-check', {
        headers: {
          ...getStoredAuthHeaders(),
          'x-caller-name': encodeURIComponent(currentUser?.full_name || currentUser?.username || 'مشرف المكتبة'),
          'x-caller-role': currentUser?.role || 'admin',
          'x-caller-id': String(currentUser?.id || 0),
        }
      });
      const data = await res.json();
      if (res.ok) {
        setHealthCheckData(data);
      }
    } catch (err) {
      console.error('Health check error:', err);
    } finally {
      setIsCheckingHealth(false);
    }
  };

  const handleResetToStandard = () => {
    setSchoolName('ثانوية الفيصل');
    setLibraryName('مكتبة ثانوية الفيصل');
    setDefaultLoanDays('14');
    setMaxBooksPerStudent('3');
    setMaxRenewals('2');
    setFinePerDay('0');
    setAllowInternalLoans('true');
    setReservationHoldDays('3');
    setAllowStudentSelfRenewal('true');
    setInstantAutoApprove('false');
    setAllowWeekendBorrow('true');
    setAllowReserveUnavailable('true');
    setMinReturnHours('0');
    setConductPointsFine('0');

    setLibraryAccentColor('blue');
    setSchoolEmblemIcon('falcon');
    setBannerAlertStyle('info');
    setLibraryHeroTitle('ابحث في مكتبة ثانوية الفيصل');
    setLibraryHeroSubtitle('ابحث عن الكتب والمراجع المدرسية، واكتشف أماكن الرفوف وتوفر النسخ فورياً');
    setBorrowingTermsPledge(
      'أتعهد أنا المستعير أن أحافظ على الكتاب المعار وسلامته، وأن أعيده للمكتبة قبل انتهاء موعد الاستحقاق.'
    );
    setFooterCopyrightText('جميع الحقوق محفوظة © 2026 مكتبة ثانوية الفيصل');
    setReadingGroupName('مجموعة القراءة');

    setPortalAllowCardPrint('true');
    setPortalAllowRatings('true');
    setPortalAllowRecommendations('true');
    setPortalAllowReadingCertificate('true');
    setPortalSoundEffects('true');
    setPortalShowShelfLocation('true');
    setPortalShowCopiesCount('true');

    setAllowStudentSelfRegistration('true');
    setRequireCivilId('false');
    setRequirePhone('true');
    setAllowStudentEditPhone('true');

    setLibraryStatus('open');
    setShowStatusBanner('true');
    setStatusBannerMessage('أهلاً بكم في مركز مصادر التعلم بثانوية الفيصل. الاستعارة متاحة يومياً.');
    setFreezeDuringExams('false');
    setOpenDuringFirstBreak('true');
    setOpenDuringSecondBreak('true');
    setOpenDuringFreePeriods('true');

    setAutoBlockOverdue('true');
    setLowStockThreshold('1');
    setNoticeGraceDays('3');
    setUrgentNoticeDays('7');
    setNotifyOnNewRequest('true');

    setOfficialMinistryHeader('المملكة العربية السعودية - وزارة التعليم');
    setLibrarianSignatureName('أ. فهد القحطاني');
    setSpineLabelFontSize('medium');
    setDeweyStickerPrefix('ف');
    setDeweyStickerSize('standard');
    setDeweyStickerBarcode('true');
    setDeweyStickerAuthorLetters('true');

    if (currentUser?.role === 'admin') {
      const defLight = { ...DEFAULT_LIGHT_PALETTE };
      const defDark = { ...DEFAULT_DARK_PALETTE };
      setThemeColorsLight(defLight);
      setThemeColorsDark(defDark);
      if (liveColorPreview) {
        broadcastLiveColors(defLight, defDark);
      }
      const defTypo = { ...DEFAULT_TYPOGRAPHY_CONFIG };
      setSiteTypography(defTypo);
      if (liveTypographyPreview) {
        broadcastLiveTypography(defTypo);
      }
    }
  };

  const copySampleWhatsapp = () => {
    const sample = whatsappReminderTemplate
      .replace('{اسم_الطالب}', 'محمد خالد العتيبي')
      .replace('{عنوان_الكتاب}', 'تاريخ المملكة العربية السعودية')
      .replace('{موعد_الإرجاع}', '1447/09/20هـ')
      .replace('{اسم_المكتبة}', libraryName);

    navigator.clipboard.writeText(sample);
    setCopiedTemplate(true);
    setTimeout(() => setCopiedTemplate(false), 2500);
  };

  if (currentUser?.role !== 'admin') {
    return (
      <div className="bg-white dark:bg-slate-900 rounded-3xl p-8 border border-rose-200 dark:border-rose-900/60 shadow-sm text-center space-y-3 max-w-lg mx-auto my-8">
        <div className="w-12 h-12 rounded-2xl bg-rose-100 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto">
          <Lock className="w-6 h-6" />
        </div>
        <h3 className="text-base font-black text-slate-900 dark:text-slate-100">صلاحية مقيدة بالمشرف العام</h3>
        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
          عذراً، إعدادات النظام والمكتبة متاحة حصرياً لحساب المشرف العام فقط.
        </p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center py-20 space-y-3">
        <div className="w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
        <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">جاري قراءة إعدادات وسياسات المكتبة...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Top Banner */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl sm:rounded-3xl p-4 sm:p-6 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3 sm:gap-4">
          <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-blue-600 text-white flex items-center justify-center shadow-lg shadow-blue-500/20 shrink-0">
            <Settings className="w-6 h-6 sm:w-7 sm:h-7" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-slate-100">إعدادات النظام والسياسات المتقدمة</h2>
              <span className="text-[11px] bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 font-bold px-2.5 py-0.5 rounded-full border border-blue-200 dark:border-blue-800">
                حرية تحكم وتخصيص كامل 100%
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              تحكم مطلق في مدد وسياسات الإعارة، صلاحيات بوابة الطلاب، الهوية المدرسية، وقوالب الرسائل والنسخ الاحتياطي.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 w-full md:w-auto">
          <button
            type="button"
            onClick={handleResetToStandard}
            className="min-h-[42px] sm:min-h-0 px-3.5 py-2.5 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 transition flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
            title="استعادة القيم الموصى بها لوزارة التعليم"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden xs:inline">القواعد المعيارية</span>
          </button>

          <button
            type="button"
            onClick={() => handleSaveSettings()}
            disabled={saving}
            className="flex-1 md:flex-initial min-h-[42px] sm:min-h-0 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold px-5 py-2.5 rounded-xl transition flex items-center justify-center gap-2 shadow-xs cursor-pointer disabled:bg-slate-300 dark:disabled:bg-slate-700"
          >
            {saving ? (
              <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
            ) : (
              <Save className="w-4 h-4" />
            )}
            <span>حفظ كافة الإعدادات</span>
          </button>
        </div>
      </div>

      {/* Notifications */}
      {saveSuccess && (
        <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-xs font-bold flex items-center gap-2 animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>تم حفظ الإعدادات وتحديث قواعد النظام بنجاح! تم تسجيل التعديل في سجل الرقابة المدرسية.</span>
        </div>
      )}

      {backupExportSuccess && (
        <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-xs font-bold flex items-center gap-2 animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>تم تصدير وتحميل ملف النسخة الاحتياطية بنجاح إلى جهازك!</span>
        </div>
      )}

      {errorMessage && (
        <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-300 text-xs font-bold flex items-center gap-2 animate-in fade-in">
          <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      {restoreResult && (
        <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 text-xs font-bold flex items-center gap-2 animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          <span>
            {restoreResult.message} (تمت استعادة {restoreResult.restoredBooks || 0} كتاباً و{' '}
            {restoreResult.restoredCategories || 0} قسماً).
          </span>
        </div>
      )}

      {/* Sub Tabs Navigation */}
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 rounded-2xl shadow-xs overflow-x-auto scrollbar-none touch-pan-x">
        <button
          onClick={() => setActiveSubTab('circulation')}
          className={`flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold transition whitespace-nowrap cursor-pointer ${
            activeSubTab === 'circulation'
              ? 'bg-blue-600 text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Sliders className="w-4 h-4" />
          <span>قواعد وسياسات الإعارة</span>
        </button>

        <button
          onClick={() => setActiveSubTab('branding')}
          className={`flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold transition whitespace-nowrap cursor-pointer ${
            activeSubTab === 'branding'
              ? 'bg-blue-600 text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Palette className="w-4 h-4" />
          <span>الهوية والمظهر والتصميم</span>
        </button>

        {currentUser?.role === 'admin' && (
          <>
            <button
              id="settings-subtab-colors"
              onClick={() => setActiveSubTab('colors')}
              className={`flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                activeSubTab === 'colors'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Sparkles className="w-4 h-4" />
              <span>ألوان الموقع (فاتح/داكن)</span>
              <span className="text-[10px] bg-indigo-500 text-white px-1.5 py-0.5 rounded-full font-black">
                المشرف العام
              </span>
            </button>

            <button
              id="settings-subtab-typography"
              onClick={() => setActiveSubTab('typography')}
              className={`flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                activeSubTab === 'typography'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <FileText className="w-4 h-4" />
              <span>خطوط الموقع والتخصيص</span>
            </button>

            <button
              id="settings-subtab-magazines"
              onClick={() => setActiveSubTab('magazines')}
              className={`flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold transition whitespace-nowrap cursor-pointer ${
                activeSubTab === 'magazines'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Newspaper className="w-4 h-4" />
              <span>مجلة الفيصل الأسبوعية</span>
            </button>
          </>
        )}

        <button
          onClick={() => setActiveSubTab('portal_control')}
          className={`flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold transition whitespace-nowrap cursor-pointer ${
            activeSubTab === 'portal_control'
              ? 'bg-blue-600 text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Shield className="w-4 h-4" />
          <span>صلاحيات بوابة الطلاب</span>
        </button>

        <button
          onClick={() => setActiveSubTab('student_settings')}
          className={`flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold transition whitespace-nowrap cursor-pointer ${
            activeSubTab === 'student_settings'
              ? 'bg-blue-600 text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Sliders className="w-4 h-4" />
          <span>تخصيص إعدادات الطلاب</span>
          <span className="text-[10px] bg-amber-400 text-slate-950 px-1.5 py-0.5 rounded-full font-black">
            تحكم الإدارة
          </span>
        </button>

        <button
          onClick={() => setActiveSubTab('registration')}
          className={`flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold transition whitespace-nowrap cursor-pointer ${
            activeSubTab === 'registration'
              ? 'bg-blue-600 text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <UserCheck className="w-4 h-4" />
          <span>شروط وحسابات الطلاب</span>
        </button>

        <button
          onClick={() => setActiveSubTab('schedule')}
          className={`flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold transition whitespace-nowrap cursor-pointer ${
            activeSubTab === 'schedule'
              ? 'bg-blue-600 text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Clock className="w-4 h-4" />
          <span>أوقات العمل وحالة المركز</span>
        </button>

        <button
          onClick={() => setActiveSubTab('overdue')}
          className={`flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold transition whitespace-nowrap cursor-pointer ${
            activeSubTab === 'overdue'
              ? 'bg-blue-600 text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Ban className="w-4 h-4" />
          <span>سياسات التأخير والرقابة</span>
        </button>

        <button
          onClick={() => setActiveSubTab('templates')}
          className={`flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold transition whitespace-nowrap cursor-pointer ${
            activeSubTab === 'templates'
              ? 'bg-blue-600 text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <MessageSquare className="w-4 h-4" />
          <span>قوالب الرسائل والواتساب</span>
        </button>

        <button
          onClick={() => setActiveSubTab('labels')}
          className={`flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold transition whitespace-nowrap cursor-pointer ${
            activeSubTab === 'labels'
              ? 'bg-blue-600 text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Tag className="w-4 h-4" />
          <span>كعوب الكتب وتصنيف ديوي</span>
        </button>

        <button
          onClick={() => setActiveSubTab('backup')}
          className={`flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold transition whitespace-nowrap cursor-pointer ${
            activeSubTab === 'backup'
              ? 'bg-blue-600 text-white shadow-xs'
              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Database className="w-4 h-4" />
          <span>النسخ الاحتياطي وإدارة البيانات</span>
        </button>
      </div>

      {/* SUB-TAB 1: Circulation Policies & Numeric Freedom */}
      {activeSubTab === 'circulation' && (
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-sm space-y-6">
          <div className="border-b border-slate-100 dark:border-slate-800 pb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Sliders className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>حرية ضبط مدد الإعارة والحدود الأكاديمية (أدخل أي قيمة مرغوبة)</span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                يمكنك كتابة أي عدد من الأيام أو الكتب بحرية كاملة دون التقيد باختيارات محددة.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* 1. Default Loan Days */}
            <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 space-y-2">
              <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">
                مدة الإعارة الخارجية (بالأيام)
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min="1"
                  max="365"
                  value={defaultLoanDays}
                  onChange={(e) => setDefaultLoanDays(e.target.value)}
                  className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 text-xs font-bold text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-blue-500"
                />
                <span className="text-xs font-bold text-slate-500 dark:text-slate-400 shrink-0">يوماً</span>
              </div>
              <div className="flex items-center gap-1 pt-1 flex-wrap">
                {['7', '14', '21', '30'].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDefaultLoanDays(d)}
                    className="text-[10px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-2 py-0.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                  >
                    {d} يوم
                  </button>
                ))}
              </div>
            </div>

            {/* 2. Max Books Per Student */}
            <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 space-y-2">
              <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">
                الحد الأقصى للكتب المستعارة للطالب
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min="1"
                  max="50"
                  value={maxBooksPerStudent}
                  onChange={(e) => setMaxBooksPerStudent(e.target.value)}
                  className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 text-xs font-bold text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-blue-500"
                />
                <span className="text-xs font-bold text-slate-500 dark:text-slate-400 shrink-0">كتب</span>
              </div>
              <div className="flex items-center gap-1 pt-1 flex-wrap">
                {['1', '2', '3', '5'].map((b) => (
                  <button
                    key={b}
                    type="button"
                    onClick={() => setMaxBooksPerStudent(b)}
                    className="text-[10px] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-2 py-0.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
                  >
                    {b} كتب
                  </button>
                ))}
              </div>
            </div>

            {/* 3. Max Renewals */}
            <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 space-y-2">
              <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">
                مرات التجديد المسموحة للكتاب
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min="0"
                  max="10"
                  value={maxRenewals}
                  onChange={(e) => setMaxRenewals(e.target.value)}
                  className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 text-xs font-bold text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-blue-500"
                />
                <span className="text-xs font-bold text-slate-500 dark:text-slate-400 shrink-0">مرات</span>
              </div>
              <span className="text-[10px] text-slate-400 dark:text-slate-500 block">0 = لا يُسمح بالتجديد نهائياً</span>
            </div>

            {/* 4. Reservation Hold Days */}
            <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 space-y-2">
              <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">
                مهلة حجز الكتاب قبل إلغاء الطلب
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min="1"
                  max="30"
                  value={reservationHoldDays}
                  onChange={(e) => setReservationHoldDays(e.target.value)}
                  className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 text-xs font-bold text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-blue-500"
                />
                <span className="text-xs font-bold text-slate-500 dark:text-slate-400 shrink-0">أيام</span>
              </div>
              <span className="text-[10px] text-slate-400 dark:text-slate-500 block">مدة إبقاء الكتاب محجوزاً للطالب بعد الاعتماد</span>
            </div>
          </div>

          {/* Toggle Switches */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-2">
            <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between gap-2">
              <div>
                <strong className="text-xs font-bold text-slate-800 dark:text-slate-200 block">السماح بالإعارة الداخلية (قاعة المكتبة)</strong>
                <span className="text-[10px] text-slate-400 dark:text-slate-500">للمطالعة داخل المدرسة أثناء الدوام</span>
              </div>
              <select
                value={allowInternalLoans}
                onChange={(e) => setAllowInternalLoans(e.target.value)}
                className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl px-2 py-1 text-xs font-bold"
              >
                <option value="true">مفعّل</option>
                <option value="false">معطّل</option>
              </select>
            </div>

            <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between gap-2">
              <div>
                <strong className="text-xs font-bold text-slate-800 dark:text-slate-200 block">السماح بالإعارة خلال نهاية الأسبوع</strong>
                <span className="text-[10px] text-slate-400 dark:text-slate-500">إمكانية رفع الطلبات في الإجازات</span>
              </div>
              <select
                value={allowWeekendBorrow}
                onChange={(e) => setAllowWeekendBorrow(e.target.value)}
                className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl px-2 py-1 text-xs font-bold"
              >
                <option value="true">مسموح</option>
                <option value="false">فقط أثناء الدوام</option>
              </select>
            </div>

            <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between gap-2">
              <div>
                <strong className="text-xs font-bold text-slate-800 dark:text-slate-200 block">قائمة الانتظار وحجز الكتب المنتهية</strong>
                <span className="text-[10px] text-slate-400 dark:text-slate-500">حجز الكتب عند نفاد النسخ المتاحة</span>
              </div>
              <select
                value={allowReserveUnavailable}
                onChange={(e) => setAllowReserveUnavailable(e.target.value)}
                className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl px-2 py-1 text-xs font-bold"
              >
                <option value="true">مسموح</option>
                <option value="false">معطّل</option>
              </select>
            </div>

            <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between gap-2">
              <div>
                <strong className="text-xs font-bold text-slate-800 dark:text-slate-200 block">الاعتماد التلقائي الفوري للطلبات</strong>
                <span className="text-[10px] text-slate-400 dark:text-slate-500">بدون الحاجة لموافقة المشرف مسبقاً</span>
              </div>
              <select
                value={instantAutoApprove}
                onChange={(e) => setInstantAutoApprove(e.target.value)}
                className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl px-2 py-1 text-xs font-bold"
              >
                <option value="false">يتطلب مراجعة المشرف</option>
                <option value="true">اعتماد فوري تلقائي</option>
              </select>
            </div>

            <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between gap-2">
              <div>
                <strong className="text-xs font-bold text-slate-800 dark:text-slate-200 block">خصم نقاط السلوك عند التأخير</strong>
                <span className="text-[10px] text-slate-400 dark:text-slate-500">حسم رمزي من درجات المواظبة</span>
              </div>
              <select
                value={conductPointsFine}
                onChange={(e) => setConductPointsFine(e.target.value)}
                className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl px-2 py-1 text-xs font-bold"
              >
                <option value="0">بدون حسم نقاط</option>
                <option value="1">حسم نصف درجة يومياً</option>
                <option value="2">حسم درجة كاملة يومياً</option>
              </select>
            </div>

            <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between gap-2">
              <div>
                <strong className="text-xs font-bold text-slate-800 dark:text-slate-200 block">الحد الأدنى لزمن الإبقاء على الكتاب</strong>
                <span className="text-[10px] text-slate-400 dark:text-slate-500">قبل إمكانية تأكيد الإرجاع</span>
              </div>
              <select
                value={minReturnHours}
                onChange={(e) => setMinReturnHours(e.target.value)}
                className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl px-2 py-1 text-xs font-bold"
              >
                <option value="0">فوري ومباشر</option>
                <option value="1">بعد ساعة واحدة</option>
                <option value="24">بعد 24 ساعة (يوم كامل)</option>
              </select>
            </div>
          </div>

          {/* Low-Copy External Borrowing Restriction Settings (Super Admin) */}
          <div className="bg-slate-50/90 dark:bg-slate-800/60 p-5 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h4 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                    <Lock className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                    <span>منع الاستعارة الخارجية للكتب ذات النسخ القليلة</span>
                  </h4>
                  <span
                    className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${
                      restrictExternalLowCopiesEnabled === 'true'
                        ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/70'
                        : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-300 dark:border-slate-700'
                    }`}
                  >
                    {restrictExternalLowCopiesEnabled === 'true'
                      ? `مفعّل (منع عند ${Math.max(1, Math.min(100, parseInt(restrictExternalMinCopies, 10) || 1))} ${
                          (parseInt(restrictExternalMinCopies, 10) || 1) === 1 ? 'نسخة فقط' : 'نسخ فأقل'
                        })`
                      : 'معطّل حالياً'}
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-1">
                  يتيح لك التحكم في إيقاف الاستعارة الخارجية للكتب التي يقل عدد نسخها عن حد معين وإلزام قراءتها داخل المكتبة فقط.
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0 flex-wrap">
                <button
                  type="button"
                  onClick={() => {
                    setRestrictExternalLowCopiesEnabled('true');
                    setRestrictExternalMinCopies('1');
                    setRestrictExternalCopiesBasis('total');
                    setRestrictExternalAllowStaffOverride('false');
                  }}
                  className="bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 text-[11px] font-bold px-3 py-1.5 rounded-xl transition flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>الافتراضي (نسخة واحدة)</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSaveSettings()}
                  disabled={saving}
                  className="bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-700 disabled:opacity-60 text-white text-[11px] font-bold px-3.5 py-1.5 rounded-xl transition flex items-center gap-1 cursor-pointer shadow-2xs"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{saving ? 'جاري الحفظ...' : 'حفظ القاعدة'}</span>
                </button>
              </div>
            </div>

            {/* Master Enable / Disable Toggle */}
            <div className="bg-white dark:bg-slate-900 p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <strong className="text-xs font-bold text-slate-800 dark:text-slate-200 block">حالة الميزة</strong>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  يمكنك إيقاف هذا القيد مؤقتاً أو نهائياً للسماح بالاستعارة الخارجية لجميع الكتب مهما كان عدد نسخها
                </span>
              </div>
              <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 p-1 bg-slate-100 dark:bg-slate-800 shrink-0">
                <button
                  type="button"
                  onClick={() => setRestrictExternalLowCopiesEnabled('true')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                    restrictExternalLowCopiesEnabled === 'true'
                      ? 'bg-emerald-600 text-white shadow-2xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  تفعيل المنع
                </button>
                <button
                  type="button"
                  onClick={() => setRestrictExternalLowCopiesEnabled('false')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                    restrictExternalLowCopiesEnabled === 'false'
                      ? 'bg-rose-600 text-white shadow-2xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  إيقاف الميزة
                </button>
              </div>
            </div>

            {restrictExternalLowCopiesEnabled === 'true' && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 animate-in fade-in duration-150">
                {/* Threshold Copies Count */}
                <div className="bg-white dark:bg-slate-900 p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2.5">
                  <label className="text-xs font-bold text-slate-800 dark:text-slate-200 block">
                    عدد النسخ المشمولة بالمنع (فأقل)
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const cur = parseInt(restrictExternalMinCopies, 10) || 1;
                        setRestrictExternalMinCopies(String(Math.max(1, cur - 1)));
                      }}
                      className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-slate-800 dark:text-slate-100 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                    >
                      -
                    </button>
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={restrictExternalMinCopies}
                      onChange={(e) => setRestrictExternalMinCopies(e.target.value)}
                      onBlur={() => {
                        const parsed = parseInt(restrictExternalMinCopies, 10);
                        setRestrictExternalMinCopies(String(Number.isFinite(parsed) ? Math.max(1, Math.min(100, parsed)) : 1));
                      }}
                      className="flex-1 text-center font-bold font-mono py-1.5 px-2 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg text-xs outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const cur = parseInt(restrictExternalMinCopies, 10) || 1;
                        setRestrictExternalMinCopies(String(Math.min(100, cur + 1)));
                      }}
                      className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-slate-800 dark:text-slate-100 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {[
                      { val: '1', label: 'نسخة واحدة (1)' },
                      { val: '2', label: 'نسختين فأقل (2)' },
                      { val: '3', label: '3 نسخ فأقل' },
                    ].map((preset) => (
                      <button
                        key={preset.val}
                        type="button"
                        onClick={() => setRestrictExternalMinCopies(preset.val)}
                        className={`text-[10px] font-bold px-2 py-1 rounded-lg border transition cursor-pointer ${
                          String(parseInt(restrictExternalMinCopies, 10) || 1) === preset.val
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Basis Selector (total_copies vs available_copies) */}
                <div className="bg-white dark:bg-slate-900 p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2">
                  <label className="text-xs font-bold text-slate-800 dark:text-slate-200 block">
                    معيار احتساب عدد النسخ
                  </label>
                  <select
                    value={restrictExternalCopiesBasis}
                    onChange={(e) =>
                      setRestrictExternalCopiesBasis(e.target.value === 'available' ? 'available' : 'total')
                    }
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl px-2.5 py-2 text-xs font-bold outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="total">إجمالي نسخ الكتاب في الفهرس</option>
                    <option value="available">النسخ المتوفرة حالياً على الرف</option>
                  </select>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-relaxed">
                    {restrictExternalCopiesBasis === 'total'
                      ? 'يُطبق المنع إذا كان إجمالي نسخ الكتاب المسجلة في المكتبة ضمن الحد المحدد.'
                      : 'يُطبق المنع إذا كان المتبقي المتوفر حالياً ضمن الحد المحدد (لحفظ آخر نسخة بالمكتبة).'}
                  </p>
                </div>

                {/* Staff Override Selector */}
                <div className="bg-white dark:bg-slate-900 p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2">
                  <label className="text-xs font-bold text-slate-800 dark:text-slate-200 block">
                    نطاق تطبيق المنع
                  </label>
                  <select
                    value={restrictExternalAllowStaffOverride}
                    onChange={(e) =>
                      setRestrictExternalAllowStaffOverride(e.target.value === 'true' ? 'true' : 'false')
                    }
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl px-2.5 py-2 text-xs font-bold outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="false">منع شامل (الطلاب ومكتب الإعارة)</option>
                    <option value="true">منع للطلاب فقط (يسمح للمشرف بالاستثناء)</option>
                  </select>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-relaxed">
                    {restrictExternalAllowStaffOverride === 'false'
                      ? 'تُمنع الاستعارة الخارجية تماماً في البوابة ولوحة الإدارة وتُتاح الداخلية فقط.'
                      : 'لا يستطيع الطالب طلب استعارة خارجية، بينما يستطيع المشرف الموافقة أو الإعارة استثنائياً.'}
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Editable Borrower Preservation Pledge (Super Admin) */}
          <div className="bg-amber-50/70 dark:bg-amber-950/20 p-5 rounded-2xl border border-amber-200 dark:border-amber-800/60 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h4 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  <Shield className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                  <span>نص تعهد المستعير بالمحافظة على الكتاب (عند الاستعارة)</span>
                </h4>
                <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                  يظهر هذا التعهد إلزامياً للطالب داخل نافذة طلب استعارة الكتاب، ولا يُرسل الطلب إلا بعد موافقته عليه.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    setBorrowingTermsPledge(
                      'أتعهد أنا المستعير أن أحافظ على الكتاب المعار وسلامته، وأن أعيده للمكتبة قبل انتهاء موعد الاستحقاق.'
                    )
                  }
                  className="bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 text-[11px] font-bold px-3 py-1.5 rounded-xl transition flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>استعادة الافتراضي</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSaveSettings()}
                  disabled={saving}
                  className="bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white text-[11px] font-bold px-3.5 py-1.5 rounded-xl transition flex items-center gap-1 cursor-pointer shadow-2xs"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{saving ? 'جاري الحفظ...' : 'حفظ نص التعهد'}</span>
                </button>
              </div>
            </div>

            <textarea
              rows={3}
              maxLength={600}
              value={borrowingTermsPledge}
              onChange={(e) => setBorrowingTermsPledge(e.target.value)}
              placeholder="اكتب نص التعهد الذي يوافق عليه الطالب عند الاستعارة..."
              className="w-full bg-white dark:bg-slate-900 border border-amber-300/80 dark:border-slate-700 rounded-xl p-3 text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-amber-500 leading-relaxed resize-y"
            />

            <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
              <span>إذا تُرك النص فارغاً سيتم اعتماد النص الافتراضي تلقائياً.</span>
              <span className="tabular-nums font-mono">{borrowingTermsPledge.trim().length} / 600 حرف</span>
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 2: Branding, Design & School Mascot Freedom */}
      {activeSubTab === 'branding' && (
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-sm space-y-6">
          <div className="border-b border-slate-100 dark:border-slate-800 pb-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Palette className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>هوية المدرسة، ألوان المركز، وشعار الواجهة</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              تخصيص الاسم الرسمي للمدرسة، ألوان الواجهة، والرسائل الترحيبية المعروضة للطلاب.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 space-y-2">
              <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">الاسم الرسمي للمدرسة</label>
              <input
                type="text"
                value={schoolName}
                onChange={(e) => setSchoolName(e.target.value)}
                placeholder="ثانوية الفيصل"
                className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 text-xs font-bold text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 space-y-2">
              <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">مسمى مركز مصادر التعلم / المكتبة</label>
              <input
                type="text"
                value={libraryName}
                onChange={(e) => setLibraryName(e.target.value)}
                placeholder="مكتبة ثانوية الفيصل"
                className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 text-xs font-bold text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          {/* School Emblem Mascot Selector */}
          <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 space-y-3">
            <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">أيقونة وشعار المدرسة المعتمد</label>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {[
                { id: 'falcon', label: 'صقر الفيصل', icon: Award },
                { id: 'book', label: 'كتاب المعرفة', icon: BookOpen },
                { id: 'pen', label: 'ريشة العلم', icon: FileText },
                { id: 'palm', label: 'نخلة وسيفين', icon: Shield },
                { id: 'cap', label: 'قبعة التخرج', icon: Sparkles },
              ].map((item) => {
                const IconComponent = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSchoolEmblemIcon(item.id as any)}
                    className={`p-3 rounded-xl border text-center transition cursor-pointer flex flex-col items-center gap-1.5 ${
                      schoolEmblemIcon === item.id
                        ? 'border-blue-600 dark:border-blue-500 bg-white dark:bg-blue-950/60 text-blue-900 dark:text-blue-200 font-bold shadow-xs'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <IconComponent className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                    <span className="text-[11px]">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Color & Alert Style */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 space-y-2">
              <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">اللون المميز للمكتبة (Accent Color)</label>
              <select
                value={libraryAccentColor}
                onChange={(e) => setLibraryAccentColor(e.target.value as any)}
                className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 text-xs font-bold text-slate-800 dark:text-slate-100"
              >
                <option value="blue">أزرق فيصلي ملكي (افتراضي)</option>
                <option value="emerald">أخضر زمردي تعليمي</option>
                <option value="indigo">نيلي أكاديمي وقور</option>
                <option value="purple">أرجواني إبداعي</option>
                <option value="rose">ياقوتي عصري</option>
                <option value="slate">رمادي حديث هادئ</option>
              </select>
            </div>

            <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 space-y-2">
              <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">طراز شريط إعلانات الواجهة</label>
              <select
                value={bannerAlertStyle}
                onChange={(e) => setBannerAlertStyle(e.target.value as any)}
                className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 text-xs font-bold text-slate-800 dark:text-slate-100"
              >
                <option value="info">إرشادي معلوماتي (أزرق هادئ)</option>
                <option value="warning">تنبيه مواعيد مهمة (ذهبي عنبري)</option>
                <option value="emerald">احتفائي ومسابقات (أخضر زمردي)</option>
                <option value="urgent">إغلاق طارئ أو اختبارات (وردي تحذيري)</option>
              </select>
            </div>
          </div>

          {/* Hero Titles */}
          <div className="space-y-3">
            <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 space-y-2">
              <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">عنوان الترحيب الرئيسي في البوابة</label>
              <input
                type="text"
                value={libraryHeroTitle}
                onChange={(e) => setLibraryHeroTitle(e.target.value)}
                placeholder="ابحث في مكتبة ثانوية الفيصل"
                className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 text-xs font-bold text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 space-y-2">
              <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">الوصف الفرعي أسفل العنوان</label>
              <input
                type="text"
                value={libraryHeroSubtitle}
                onChange={(e) => setLibraryHeroSubtitle(e.target.value)}
                placeholder="ابحث عن الكتب والمراجع المدرسية، واكتشف أماكن الرفوف وتوفر النسخ فورياً"
                className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          {/* Footer Copyright Notice (Super Admin Editable) */}
          <div className="bg-blue-50/60 dark:bg-blue-950/20 p-5 rounded-2xl border border-blue-200 dark:border-blue-800/60 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h4 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  <Shield className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <span>نص حقوق النشر أسفل الموقع (جميع الحقوق محفوظة...)</span>
                </h4>
                <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                  يظهر هذا النص في تذييل كافة صفحات الموقع، ويمكنك تعديله بحرية في أي وقت.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setFooterCopyrightText('جميع الحقوق محفوظة © 2026 مكتبة ثانوية الفيصل')}
                  className="bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 text-[11px] font-bold px-3 py-1.5 rounded-xl transition flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>استعادة الافتراضي</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSaveSettings()}
                  disabled={saving}
                  className="bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-[11px] font-bold px-3.5 py-1.5 rounded-xl transition flex items-center gap-1 cursor-pointer shadow-2xs"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{saving ? 'جاري الحفظ...' : 'حفظ نص الحقوق'}</span>
                </button>
              </div>
            </div>

            <input
              type="text"
              maxLength={300}
              value={footerCopyrightText}
              onChange={(e) => setFooterCopyrightText(e.target.value)}
              placeholder="جميع الحقوق محفوظة © 2026 مكتبة ثانوية الفيصل"
              className="w-full bg-white dark:bg-slate-900 border border-blue-300/80 dark:border-slate-700 rounded-xl p-3 text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-blue-500"
            />

            <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400 flex-wrap">
              <span>إذا تُرك الحقل فارغاً فسيظهر النص الافتراضي تلقائياً.</span>
              <span className="tabular-nums font-mono">{footerCopyrightText.trim().length} / 300 حرف</span>
            </div>
          </div>

          {/* Configurable & Toggleable Footer Legal & Help Pages (Privacy, Terms, Help) */}
          <div className="bg-slate-50 dark:bg-slate-800/50 p-5 rounded-2xl border border-slate-200 dark:border-slate-700/80 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200/80 dark:border-slate-700/80 pb-4">
              <div>
                <h4 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  <FileCheck className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <span>صفحات التذييل: سياسة الخصوصية، شروط الاستخدام، والمساعدة</span>
                </h4>
                <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                  نصوص جاهزة وقابلة للتعديل بالكامل مع إمكانية إخفاء أي صفحة أو تعطيل القسم بالكامل من تذييل الموقع.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setLegalPagesEnabled((prev) => (prev === 'true' ? 'false' : 'true'))}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border transition cursor-pointer ${
                    legalPagesEnabled === 'true'
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700'
                      : 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border-rose-300 dark:border-rose-700'
                  }`}
                >
                  {legalPagesEnabled === 'true' ? 'القسم مفعّل في التذييل' : 'القسم معطّل ومخفي'}
                </button>
                <button
                  type="button"
                  onClick={() => handleSaveSettings()}
                  disabled={saving}
                  className="bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-[11px] font-bold px-3.5 py-1.5 rounded-xl transition flex items-center gap-1 cursor-pointer shadow-2xs"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{saving ? 'جاري الحفظ...' : 'حفظ الصفحات'}</span>
                </button>
              </div>
            </div>

            {legalPagesEnabled === 'false' && (
              <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-amber-800 dark:text-amber-200 rounded-xl px-3.5 py-2.5 text-[11px] font-semibold">
                روابط الخصوصية والشروط والمساعدة معطلة حالياً ولن تظهر للزوار في التذييل العام، مع إمكانية إعادة تفعيلها في أي وقت.
              </div>
            )}

            <div className="space-y-4">
              {/* 1. Privacy Policy */}
              <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-slate-900 dark:text-slate-100">1. سياسة الخصوصية</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setPrivacyPolicyText(DEFAULT_PRIVACY_POLICY_TEXT)}
                      className="text-[11px] font-bold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white bg-slate-100 dark:bg-slate-800 px-2.5 py-1 rounded-lg transition inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>الافتراضي</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPrivacyPolicyEnabled((prev) => (prev === 'true' ? 'false' : 'true'))}
                      className={`text-[11px] font-bold px-2.5 py-1 rounded-lg border transition cursor-pointer ${
                        privacyPolicyEnabled === 'true'
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {privacyPolicyEnabled === 'true' ? 'مفعّلة' : 'معطّلة'}
                    </button>
                  </div>
                </div>
                <textarea
                  rows={5}
                  maxLength={8000}
                  value={privacyPolicyText}
                  onChange={(e) => setPrivacyPolicyText(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-xs text-slate-800 dark:text-slate-100 leading-relaxed outline-none focus:ring-2 focus:ring-blue-500"
                />
                <div className="text-left text-[10px] text-slate-400 font-mono tabular-nums">
                  {privacyPolicyText.trim().length} / 8000
                </div>
              </div>

              {/* 2. Terms of Use */}
              <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-slate-900 dark:text-slate-100">2. شروط الاستخدام</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setTermsOfUseText(DEFAULT_TERMS_OF_USE_TEXT)}
                      className="text-[11px] font-bold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white bg-slate-100 dark:bg-slate-800 px-2.5 py-1 rounded-lg transition inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>الافتراضي</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setTermsOfUseEnabled((prev) => (prev === 'true' ? 'false' : 'true'))}
                      className={`text-[11px] font-bold px-2.5 py-1 rounded-lg border transition cursor-pointer ${
                        termsOfUseEnabled === 'true'
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {termsOfUseEnabled === 'true' ? 'مفعّلة' : 'معطّلة'}
                    </button>
                  </div>
                </div>
                <textarea
                  rows={5}
                  maxLength={8000}
                  value={termsOfUseText}
                  onChange={(e) => setTermsOfUseText(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-xs text-slate-800 dark:text-slate-100 leading-relaxed outline-none focus:ring-2 focus:ring-blue-500"
                />
                <div className="text-left text-[10px] text-slate-400 font-mono tabular-nums">
                  {termsOfUseText.trim().length} / 8000
                </div>
              </div>

              {/* 3. Help & FAQ */}
              <div className="bg-white dark:bg-slate-900 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-slate-900 dark:text-slate-100">3. المساعدة والتواصل</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setHelpFaqText(DEFAULT_HELP_FAQ_TEXT)}
                      className="text-[11px] font-bold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white bg-slate-100 dark:bg-slate-800 px-2.5 py-1 rounded-lg transition inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>الافتراضي</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setHelpFaqEnabled((prev) => (prev === 'true' ? 'false' : 'true'))}
                      className={`text-[11px] font-bold px-2.5 py-1 rounded-lg border transition cursor-pointer ${
                        helpFaqEnabled === 'true'
                          ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {helpFaqEnabled === 'true' ? 'مفعّلة' : 'معطّلة'}
                    </button>
                  </div>
                </div>
                <textarea
                  rows={5}
                  maxLength={8000}
                  value={helpFaqText}
                  onChange={(e) => setHelpFaqText(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl p-3 text-xs text-slate-800 dark:text-slate-100 leading-relaxed outline-none focus:ring-2 focus:ring-blue-500"
                />
                <div className="flex items-center justify-between gap-2 text-[10px] text-slate-400">
                  <span>تُعرض قنوات التواصل (البريد والواتساب) تلقائياً في نافذة المساعدة عند إضافتها.</span>
                  <span className="font-mono tabular-nums">{helpFaqText.trim().length} / 8000</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 2B: Full Light & Dark Color Customizer (Super Admin Only) */}
      {activeSubTab === 'colors' && currentUser?.role === 'admin' && (
        <ThemeColorsCustomizer
          lightPalette={themeColorsLight}
          darkPalette={themeColorsDark}
          onChangeLight={handleLightPaletteChange}
          onChangeDark={handleDarkPaletteChange}
          livePreviewEnabled={liveColorPreview}
          onToggleLivePreview={handleToggleLiveColorPreview}
          onSaveAll={() => handleSaveSettings()}
          saving={saving}
        />
      )}

      {/* SUB-TAB 2C: Per-Element Typography & Fonts Customizer (Super Admin Only) */}
      {activeSubTab === 'typography' && currentUser?.role === 'admin' && (
        <TypographyCustomizer
          config={siteTypography}
          onChange={handleTypographyChange}
          livePreviewEnabled={liveTypographyPreview}
          onToggleLivePreview={handleToggleLiveTypographyPreview}
          onSaveAll={() => handleSaveSettings()}
          saving={saving}
          autoSyncStatus={typographyAutoSyncStatus}
        />
      )}

      {/* SUB-TAB: Al-Faisal Weekly Magazine Toggle & Upload Roles (Super Admin Only) */}
      {activeSubTab === 'magazines' && currentUser?.role === 'admin' && (
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-sm space-y-6">
          <div className="border-b border-slate-100 dark:border-slate-800 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Newspaper className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                <span>إعدادات مجلة الفيصل الأسبوعية (/magazines)</span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                تحكم في تفعيل أو تعطيل قسم مجلة الفيصل في القائمة الرئيسية والرابط الخاص، وحدد الرتب المخولة برفع وإدارة إصدارات PDF.
              </p>
            </div>
            {magazinesSyncStatus !== 'idle' && (
              <span
                className={`text-xs font-bold ${
                  magazinesSyncStatus === 'saving'
                    ? 'text-blue-600 dark:text-blue-400'
                    : magazinesSyncStatus === 'saved'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {magazinesSyncStatus === 'saving'
                  ? 'جاري الحفظ...'
                  : magazinesSyncStatus === 'saved'
                  ? 'تم الحفظ والمزامنة فوراً'
                  : 'تعذر حفظ التغيير'}
              </span>
            )}
          </div>

          {/* 1. Enable / Disable Section */}
          <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <strong className="text-sm font-bold text-slate-900 dark:text-slate-100 block">
                حالة تفعيل مجلة الفيصل الأسبوعية
              </strong>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                عند التفعيل يظهر زر «مجلة الفيصل» في الشاشة الرئيسية ويعمل الرابط <span className="font-mono">/magazines</span> للجميع؛ وعند التعطيل يختفي الزر تماماً ويتوقف الرابط عن العمل.
              </p>
            </div>
            <div className="flex items-center gap-2 bg-white dark:bg-slate-900 p-1 rounded-xl border border-slate-200 dark:border-slate-700 shrink-0">
              <button
                type="button"
                onClick={() => handleToggleMagazineEnabled('true')}
                className={`px-4 py-2 rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                  magazinesEnabled === 'true'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                مفعّلة
              </button>
              <button
                type="button"
                onClick={() => handleToggleMagazineEnabled('false')}
                className={`px-4 py-2 rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                  magazinesEnabled === 'false'
                    ? 'bg-rose-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                معطّلة
              </button>
            </div>
          </div>

          {/* 2. Role Permissions for Uploading & Managing Magazines */}
          <div className="space-y-3">
            <div>
              <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                الرتب الإدارية المسموح لها برفع وإدارة إصدارات المجلة
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                حدد الرتب التي يظهر لها تبويب «مجلة الفيصل» داخل لوحة الإدارة وتستطيع رفع ملفات PDF وتعديلها أو حذفها.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {/* Super Admin (Always Active) */}
              <div className="p-4 rounded-2xl border border-blue-200 dark:border-blue-800/70 bg-blue-50/60 dark:bg-blue-950/30 flex items-start gap-3">
                <input
                  type="checkbox"
                  checked={true}
                  disabled
                  className="mt-1 w-4 h-4 rounded text-blue-600"
                />
                <div>
                  <strong className="text-xs font-bold text-slate-900 dark:text-slate-100 block">
                    المشرف العام (admin)
                  </strong>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    صلاحية دائمة للرفع والإدارة وضبط الإعدادات.
                  </span>
                </div>
              </div>

              {/* Library Manager */}
              <label className="p-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 hover:border-blue-400 transition flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={magazinesUploadRoles.includes('manager')}
                  onChange={() => handleToggleMagazineRole('manager')}
                  className="mt-1 w-4 h-4 rounded text-blue-600 cursor-pointer"
                />
                <div>
                  <strong className="text-xs font-bold text-slate-900 dark:text-slate-100 block">
                    مسؤول المكتبة (manager)
                  </strong>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    يستطيع رفع إصدارات المجلة الأسبوعية وتعديل بياناتها وحذفها.
                  </span>
                </div>
              </label>

              {/* Circulation Librarian */}
              <label className="p-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 hover:border-blue-400 transition flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={magazinesUploadRoles.includes('librarian')}
                  onChange={() => handleToggleMagazineRole('librarian')}
                  className="mt-1 w-4 h-4 rounded text-blue-600 cursor-pointer"
                />
                <div>
                  <strong className="text-xs font-bold text-slate-900 dark:text-slate-100 block">
                    موظف الإعارة / أمين المكتبة (librarian)
                  </strong>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    السماح لموظف الإعارة برفع وإدارة إصدارات مجلة الفيصل.
                  </span>
                </div>
              </label>
            </div>
          </div>

          {/* 3. Magazine Quotes Submission & Manager Visibility Control */}
          <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div>
              <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                إعدادات ميزة تسجيل اقتباس لمجلة الفيصل (/magazines/submit)
              </h4>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                تحكّم بتفعيل ميزة استقبال اقتباسات القراء عبر الرابط الخاص، وبإظهار أو إخفاء زر التفعيل والتعطيل للمسؤول داخل خانة «مجلة الفيصل».
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <strong className="text-xs font-bold text-slate-900 dark:text-slate-100 block">
                    حالة ميزة تسجيل اقتباس لمجلة الفيصل
                  </strong>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 block leading-relaxed">
                    تشغيل أو إيقاف نموذج تسجيل الاقتباسات على <span className="font-mono">/magazines/submit</span> لإرسالها إلى إدارة المكتبة والمشرفين فقط.
                  </span>
                </div>
                <div className="flex items-center gap-1.5 bg-white dark:bg-slate-900 p-1 rounded-xl border border-slate-200 dark:border-slate-700 shrink-0 self-start sm:self-auto">
                  <button
                    type="button"
                    onClick={() => handleToggleMagazineQuotesEnabled('true')}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                      magazinesQuotesEnabled === 'true'
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    مفعّلة
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleMagazineQuotesEnabled('false')}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                      magazinesQuotesEnabled === 'false'
                        ? 'bg-rose-600 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    معطّلة
                  </button>
                </div>
              </div>

              <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <strong className="text-xs font-bold text-slate-900 dark:text-slate-100 block">
                    إظهار خيار تفعيل/تعطيل الاقتباسات للمسؤول
                  </strong>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 block leading-relaxed">
                    يحدد ما إذا كان يظهر للمسؤول خيار تشغيل أو إيقاف الميزة داخل خانة «مجلة الفيصل» أم يقتصر على المشرف العام.
                  </span>
                </div>
                <div className="flex items-center gap-1.5 bg-white dark:bg-slate-900 p-1 rounded-xl border border-slate-200 dark:border-slate-700 shrink-0 self-start sm:self-auto">
                  <button
                    type="button"
                    onClick={() => handleToggleMagazineQuotesManagerVisibility('true')}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                      magazinesQuotesManagerToggleVisible === 'true'
                        ? 'bg-blue-600 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    يظهر للمسؤول
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleMagazineQuotesManagerVisibility('false')}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                      magazinesQuotesManagerToggleVisible === 'false'
                        ? 'bg-slate-700 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    مخفي عن المسؤول
                  </button>
                </div>
              </div>

              <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 lg:col-span-2">
                <div className="space-y-1">
                  <strong className="text-xs font-bold text-slate-900 dark:text-slate-100 block">
                    اشتراط إنشاء حساب أو تسجيل الدخول لإرسال اقتباس
                  </strong>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 block leading-relaxed">
                    عند التفعيل، يظهر للطالب غير المسجل نافذة إنشاء حساب عند الضغط على «تسجيل اقتباس» ولا يمكنه إرسال الاقتباس إلا بعد التسجيل.
                  </span>
                </div>
                <div className="flex items-center gap-1.5 bg-white dark:bg-slate-900 p-1 rounded-xl border border-slate-200 dark:border-slate-700 shrink-0 self-start sm:self-auto">
                  <button
                    type="button"
                    onClick={() => handleToggleMagazineQuotesRequireAuth('true')}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                      magazinesQuotesRequireAuth === 'true'
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    يتطلب تسجيل حساب
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleMagazineQuotesRequireAuth('false')}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                      magazinesQuotesRequireAuth === 'false'
                        ? 'bg-amber-600 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    مفتوح بدون تسجيل
                  </button>
                </div>
              </div>

              {/* Quote Submission Pledge & Notice Controls */}
              <div className="bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800/60 rounded-2xl p-4 space-y-3 lg:col-span-2">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <strong className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                      <Shield className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                      <span>تعهد الاقتباس والتنويه أسفله (/magazines/submit)</span>
                    </strong>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 block mt-0.5">
                      تحكّم بوجود التعهد أو إزالته، وعدّل نص التعهد ونص التنويه أسفله أو أخفِ التنويه.
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 flex-wrap">
                    <button
                      type="button"
                      onClick={() => {
                        const defPledge = 'أتعهد أن المعلومات المرفقة أعلاه صحيحة ودقيقة لغوياً';
                        const defNotice = 'علمًا أنه لن يُعتمد اقتباسك في مجلة الفيصل إذا كان غير دقيق لغوياً';
                        setMagazinesQuotesPledgeEnabled('true');
                        setMagazinesQuotesPledgeText(defPledge);
                        setMagazinesQuotesNoticeText(defNotice);
                        setMagazinesQuotesNoticeVisible('true');
                        persistMagazinesSettings(
                          magazinesEnabled,
                          magazinesUploadRoles,
                          magazinesQuotesEnabled,
                          magazinesQuotesManagerToggleVisible,
                          magazinesQuotesRequireAuth,
                          magazinesQuotesViewRoles,
                          magazinesQuotesStudentVisibility,
                          magazinesQuotesAllowedUserIds,
                          magazinesQuotesBlockedUserIds,
                          readingGroupName,
                          defPledge,
                          defNotice,
                          'true',
                          'true'
                        );
                      }}
                      className="bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 text-[11px] font-bold px-3 py-1.5 rounded-xl transition flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>استعادة الافتراضي</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        persistMagazinesSettings(
                          magazinesEnabled,
                          magazinesUploadRoles,
                          magazinesQuotesEnabled,
                          magazinesQuotesManagerToggleVisible,
                          magazinesQuotesRequireAuth,
                          magazinesQuotesViewRoles,
                          magazinesQuotesStudentVisibility,
                          magazinesQuotesAllowedUserIds,
                          magazinesQuotesBlockedUserIds,
                          readingGroupName,
                          magazinesQuotesPledgeText,
                          magazinesQuotesNoticeText,
                          magazinesQuotesNoticeVisible,
                          magazinesQuotesPledgeEnabled
                        )
                      }
                      disabled={magazinesSyncStatus === 'saving'}
                      className="bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white text-[11px] font-bold px-3.5 py-1.5 rounded-xl transition flex items-center gap-1 cursor-pointer shadow-2xs"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{magazinesSyncStatus === 'saving' ? 'جاري الحفظ...' : 'حفظ التعهد والتنويه'}</span>
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <label className="block text-[11px] font-bold text-slate-800 dark:text-slate-200">
                      نص التعهد عند إرسال الاقتباس
                    </label>
                    <div className="flex items-center gap-1 bg-white dark:bg-slate-900 p-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-bold">
                      <button
                        type="button"
                        onClick={() => {
                          setMagazinesQuotesPledgeEnabled('true');
                          persistMagazinesSettings(
                            magazinesEnabled,
                            magazinesUploadRoles,
                            magazinesQuotesEnabled,
                            magazinesQuotesManagerToggleVisible,
                            magazinesQuotesRequireAuth,
                            magazinesQuotesViewRoles,
                            magazinesQuotesStudentVisibility,
                            magazinesQuotesAllowedUserIds,
                            magazinesQuotesBlockedUserIds,
                            readingGroupName,
                            magazinesQuotesPledgeText,
                            magazinesQuotesNoticeText,
                            magazinesQuotesNoticeVisible,
                            'true'
                          );
                        }}
                        className={`px-2.5 py-1 rounded-md transition cursor-pointer ${
                          magazinesQuotesPledgeEnabled === 'true'
                            ? 'bg-emerald-600 text-white'
                            : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        موجود (إلزامي)
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMagazinesQuotesPledgeEnabled('false');
                          persistMagazinesSettings(
                            magazinesEnabled,
                            magazinesUploadRoles,
                            magazinesQuotesEnabled,
                            magazinesQuotesManagerToggleVisible,
                            magazinesQuotesRequireAuth,
                            magazinesQuotesViewRoles,
                            magazinesQuotesStudentVisibility,
                            magazinesQuotesAllowedUserIds,
                            magazinesQuotesBlockedUserIds,
                            readingGroupName,
                            magazinesQuotesPledgeText,
                            magazinesQuotesNoticeText,
                            magazinesQuotesNoticeVisible,
                            'false'
                          );
                        }}
                        className={`px-2.5 py-1 rounded-md transition cursor-pointer ${
                          magazinesQuotesPledgeEnabled === 'false'
                            ? 'bg-rose-600 text-white'
                            : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        مُزال (بدون تعهد)
                      </button>
                    </div>
                  </div>
                  <textarea
                    rows={2}
                    maxLength={500}
                    value={magazinesQuotesPledgeText}
                    onChange={(e) => setMagazinesQuotesPledgeText(e.target.value)}
                    disabled={magazinesQuotesPledgeEnabled === 'false'}
                    placeholder="أتعهد أن المعلومات المرفقة أعلاه صحيحة ودقيقة لغوياً"
                    className={`w-full bg-white dark:bg-slate-900 border border-amber-300/80 dark:border-slate-700 rounded-xl p-2.5 text-xs font-semibold text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-amber-500 leading-relaxed resize-y ${
                      magazinesQuotesPledgeEnabled === 'false' ? 'opacity-50 cursor-not-allowed' : ''
                    }`}
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <label className="block text-[11px] font-bold text-slate-800 dark:text-slate-200">
                      نص التنويه أسفل التعهد
                    </label>
                    <div className="flex items-center gap-1 bg-white dark:bg-slate-900 p-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-bold">
                      <button
                        type="button"
                        onClick={() => {
                          setMagazinesQuotesNoticeVisible('true');
                          persistMagazinesSettings(
                            magazinesEnabled,
                            magazinesUploadRoles,
                            magazinesQuotesEnabled,
                            magazinesQuotesManagerToggleVisible,
                            magazinesQuotesRequireAuth,
                            magazinesQuotesViewRoles,
                            magazinesQuotesStudentVisibility,
                            magazinesQuotesAllowedUserIds,
                            magazinesQuotesBlockedUserIds,
                            readingGroupName,
                            magazinesQuotesPledgeText,
                            magazinesQuotesNoticeText,
                            'true',
                            magazinesQuotesPledgeEnabled
                          );
                        }}
                        className={`px-2.5 py-1 rounded-md transition cursor-pointer ${
                          magazinesQuotesNoticeVisible === 'true'
                            ? 'bg-emerald-600 text-white'
                            : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        ظاهر
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMagazinesQuotesNoticeVisible('false');
                          persistMagazinesSettings(
                            magazinesEnabled,
                            magazinesUploadRoles,
                            magazinesQuotesEnabled,
                            magazinesQuotesManagerToggleVisible,
                            magazinesQuotesRequireAuth,
                            magazinesQuotesViewRoles,
                            magazinesQuotesStudentVisibility,
                            magazinesQuotesAllowedUserIds,
                            magazinesQuotesBlockedUserIds,
                            readingGroupName,
                            magazinesQuotesPledgeText,
                            magazinesQuotesNoticeText,
                            'false',
                            magazinesQuotesPledgeEnabled
                          );
                        }}
                        className={`px-2.5 py-1 rounded-md transition cursor-pointer ${
                          magazinesQuotesNoticeVisible === 'false'
                            ? 'bg-slate-700 text-white'
                            : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        مخفي
                      </button>
                    </div>
                  </div>
                  <textarea
                    rows={2}
                    maxLength={500}
                    value={magazinesQuotesNoticeText}
                    onChange={(e) => setMagazinesQuotesNoticeText(e.target.value)}
                    disabled={magazinesQuotesNoticeVisible === 'false'}
                    placeholder="علمًا أنه لن يُعتمد اقتباسك في مجلة الفيصل إذا كان غير دقيق لغوياً"
                    className={`w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 text-xs font-semibold text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-blue-500 leading-relaxed resize-y ${
                      magazinesQuotesNoticeVisible === 'false' ? 'opacity-50 cursor-not-allowed' : ''
                    }`}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* 4. Super Admin Quote Visibility & Reading Group Settings */}
          <div className="space-y-4 pt-4 border-t border-slate-100 dark:border-slate-800">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Eye className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>التحكم في من تظهر له الاقتباسات ومن لا تظهر له</span>
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  حدد الرتب الإدارية التي يظهر لها تبويب «الاقتباسات»، وفئة الطلبة المسموح لها بمشاهدة الاقتباسات المعتمدة (مثل {readingGroupName.trim() || 'مجموعة القراءة'})، أو خصّص حسابات بعينها بالسماح أو الحجب.
                </p>
              </div>
            </div>

            {/* 4.0 Custom Reading Group Name */}
            <div className="bg-teal-50/70 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800/70 rounded-2xl p-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <strong className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                    <BookOpen className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
                    <span>تغيير اسم «مجموعة القراءة» في الموقع</span>
                  </strong>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 block mt-0.5">
                    سيتم اعتماد المسمى الجديد في سجل المستعيرين، واقتباسات المجلة، وواجهة الطلاب، وسجلات التوثيق.
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      const def = 'مجموعة القراءة';
                      setReadingGroupName(def);
                      persistMagazinesSettings(
                        magazinesEnabled,
                        magazinesUploadRoles,
                        magazinesQuotesEnabled,
                        magazinesQuotesManagerToggleVisible,
                        magazinesQuotesRequireAuth,
                        magazinesQuotesViewRoles,
                        magazinesQuotesStudentVisibility,
                        magazinesQuotesAllowedUserIds,
                        magazinesQuotesBlockedUserIds,
                        def
                      );
                    }}
                    className="bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 text-[11px] font-bold px-3 py-1.5 rounded-xl transition flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>الافتراضي</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      persistMagazinesSettings(
                        magazinesEnabled,
                        magazinesUploadRoles,
                        magazinesQuotesEnabled,
                        magazinesQuotesManagerToggleVisible,
                        magazinesQuotesRequireAuth,
                        magazinesQuotesViewRoles,
                        magazinesQuotesStudentVisibility,
                        magazinesQuotesAllowedUserIds,
                        magazinesQuotesBlockedUserIds,
                        readingGroupName
                      )
                    }
                    disabled={magazinesSyncStatus === 'saving'}
                    className="bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white text-[11px] font-bold px-3.5 py-1.5 rounded-xl transition flex items-center gap-1 cursor-pointer shadow-2xs"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{magazinesSyncStatus === 'saving' ? 'جاري الحفظ...' : 'حفظ الاسم'}</span>
                  </button>
                </div>
              </div>
              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                <input
                  id="input-reading-group-name"
                  type="text"
                  maxLength={60}
                  value={readingGroupName}
                  onChange={(e) => setReadingGroupName(e.target.value)}
                  placeholder="مجموعة القراءة"
                  className="flex-1 bg-white dark:bg-slate-900 border border-teal-300/80 dark:border-slate-700 rounded-xl p-2.5 text-xs sm:text-sm font-bold text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-teal-500"
                />
                <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums font-mono shrink-0">
                  {readingGroupName.trim().length} / 60
                </span>
              </div>
            </div>

            {/* 4a. Staff Quotes Tab Roles */}
            <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-2xl p-4 space-y-3">
              <div>
                <strong className="text-xs font-bold text-slate-900 dark:text-slate-100 block">
                  ١. الرتب الإدارية التي يظهر لها تبويب «الاقتباسات»
                </strong>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  يتحكم في ظهور تبويب «الاقتباسات» المنفصل وإدارته للمسؤولين وموظفي الإعارة.
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="p-3.5 rounded-xl border border-blue-200 dark:border-blue-800/70 bg-blue-50/70 dark:bg-blue-950/30 flex items-start gap-2.5">
                  <input type="checkbox" checked={true} disabled className="mt-1 w-4 h-4 rounded text-blue-600" />
                  <div>
                    <strong className="text-xs font-bold text-slate-900 dark:text-slate-100 block">المشرف العام (admin)</strong>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">صلاحية دائمة للعرض والإدارة.</span>
                  </div>
                </div>

                <label className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900/70 hover:border-emerald-400 transition flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={magazinesQuotesViewRoles.includes('manager')}
                    onChange={() => handleToggleQuotesViewRole('manager')}
                    className="mt-1 w-4 h-4 rounded text-emerald-600 cursor-pointer"
                  />
                  <div>
                    <strong className="text-xs font-bold text-slate-900 dark:text-slate-100 block">مسؤول المكتبة (manager)</strong>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">يرى الاقتباسات في تبويب «الاقتباسات» ويديرها.</span>
                  </div>
                </label>

                <label className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900/70 hover:border-emerald-400 transition flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={magazinesQuotesViewRoles.includes('librarian')}
                    onChange={() => handleToggleQuotesViewRole('librarian')}
                    className="mt-1 w-4 h-4 rounded text-emerald-600 cursor-pointer"
                  />
                  <div>
                    <strong className="text-xs font-bold text-slate-900 dark:text-slate-100 block">موظف الإعارة / أمين المكتبة (librarian)</strong>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">السماح لموظف الإعارة بمشاهدة تبويب الاقتباسات.</span>
                  </div>
                </label>
              </div>
            </div>

            {/* 4b. Student / Reading Group Visibility Policy */}
            <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-2xl p-4 space-y-3">
              <div>
                <strong className="text-xs font-bold text-slate-900 dark:text-slate-100 block">
                  ٢. إظهار الاقتباسات المعتمدة للطلبة و{readingGroupName.trim() || 'مجموعة القراءة'}
                </strong>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  تظل الاقتباسات مخفية عن العامة دائماً، ويحدد هذا الخيار من يحق له من الطلبة المسجلين الاطلاع على الاقتباسات المعتمدة داخل حسابه.
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                <button
                  type="button"
                  onClick={() => handleChangeQuotesStudentVisibility('none')}
                  className={`p-3.5 rounded-xl border text-right transition cursor-pointer ${
                    magazinesQuotesStudentVisibility === 'none'
                      ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100 shadow-xs'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-400'
                  }`}
                >
                  <strong className="text-xs font-bold block">مخفي عن جميع الطلبة</strong>
                  <span className={`text-[11px] block mt-0.5 ${magazinesQuotesStudentVisibility === 'none' ? 'opacity-85' : 'text-slate-500 dark:text-slate-400'}`}>
                    لا تظهر الاقتباسات لأي طالب إلا من تحدده يدوياً بالأسفل.
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => handleChangeQuotesStudentVisibility('reading_group')}
                  className={`p-3.5 rounded-xl border text-right transition cursor-pointer ${
                    magazinesQuotesStudentVisibility === 'reading_group'
                      ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-emerald-400'
                  }`}
                >
                  <strong className="text-xs font-bold block">تظهر لأعضاء {readingGroupName.trim() || 'مجموعة القراءة'} فقط (الافتراضي)</strong>
                  <span className={`text-[11px] block mt-0.5 ${magazinesQuotesStudentVisibility === 'reading_group' ? 'text-emerald-50' : 'text-slate-500 dark:text-slate-400'}`}>
                    كل حساب معيّن ضمن «{readingGroupName.trim() || 'مجموعة القراءة'}» تظهر له الاقتباسات المعتمدة تلقائياً.
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => handleChangeQuotesStudentVisibility('all')}
                  className={`p-3.5 rounded-xl border text-right transition cursor-pointer ${
                    magazinesQuotesStudentVisibility === 'all'
                      ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-blue-400'
                  }`}
                >
                  <strong className="text-xs font-bold block">تظهر لجميع الطلبة المسجلين</strong>
                  <span className={`text-[11px] block mt-0.5 ${magazinesQuotesStudentVisibility === 'all' ? 'text-blue-50' : 'text-slate-500 dark:text-slate-400'}`}>
                    كافة الحسابات المسجلة (ما عدا المحجوبين يدوياً أدناه).
                  </span>
                </button>
              </div>
            </div>

            {/* 4c. Explicit Per-User Allow / Block Overrides */}
            <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-2xl p-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <strong className="text-xs font-bold text-slate-900 dark:text-slate-100 block">
                    ٣. تخصيص حسابات محددة (من تظهر له ومن لا تظهر له الاقتباسات)
                  </strong>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    اختر أي طالب أو موظف للسماح له برؤية الاقتباسات أو حجبه عنها بشكل مباشر (أولوية التخصيص الفردي تتجاوز القاعدة العامة).
                  </span>
                </div>
                <div className="flex items-center gap-2 text-[11px] font-bold shrink-0">
                  <span className="bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 px-2.5 py-1 rounded-full">
                    سماح خاص: {magazinesQuotesAllowedUserIds.length}
                  </span>
                  <span className="bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 px-2.5 py-1 rounded-full">
                    محجوب: {magazinesQuotesBlockedUserIds.length}
                  </span>
                </div>
              </div>

              <div className="flex flex-col md:flex-row items-stretch md:items-center gap-2.5">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={visibilitySearch}
                    onChange={(e) => setVisibilitySearch(e.target.value)}
                    placeholder="ابحث بالاسم أو اسم المستخدم أو رقم الجوال..."
                    className="w-full pr-9 pl-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {[
                    { key: 'all', label: 'الكل' },
                    { key: 'reading_group', label: readingGroupName.trim() || 'مجموعة القراءة' },
                    { key: 'students', label: 'الطلبة' },
                    { key: 'staff', label: 'المشرفون' },
                    { key: 'custom', label: 'المخصّصون' },
                  ].map((f) => (
                    <button
                      key={f.key}
                      type="button"
                      onClick={() => setVisibilityFilterMode(f.key as any)}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                        visibilityFilterMode === f.key
                          ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                          : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={fetchVisibilityUsers}
                    className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    تحديث
                  </button>
                </div>
              </div>

              {loadingVisibilityUsers ? (
                <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                  جاري تحميل قائمة الحسابات...
                </div>
              ) : (
                <div className="max-h-80 overflow-y-auto space-y-2 pr-1">
                  {(() => {
                    const q = visibilitySearch.trim().toLowerCase();
                    const filtered = visibilityUsersList.filter((u) => {
                      if (u.role === 'admin') return false;
                      const isAllowed = magazinesQuotesAllowedUserIds.includes(u.id);
                      const isBlocked = magazinesQuotesBlockedUserIds.includes(u.id);
                      if (visibilityFilterMode === 'reading_group' && !u.is_reading_group) return false;
                      if (visibilityFilterMode === 'students' && u.role !== 'student') return false;
                      if (visibilityFilterMode === 'staff' && u.role !== 'manager' && u.role !== 'librarian') return false;
                      if (visibilityFilterMode === 'custom' && !isAllowed && !isBlocked) return false;
                      if (q) {
                        const hay = `${u.full_name || ''} ${u.username || ''} ${u.phone || ''}`.toLowerCase();
                        if (!hay.includes(q)) return false;
                      }
                      return true;
                    });
                    if (filtered.length === 0) {
                      return (
                        <div className="py-6 text-center text-xs text-slate-500 dark:text-slate-400 bg-white dark:bg-slate-900 rounded-xl border border-dashed border-slate-200 dark:border-slate-700">
                          لا توجد حسابات مطابقة للتصفية الحالية.
                        </div>
                      );
                    }
                    return filtered.slice(0, 80).map((u) => {
                      const isAllowed = magazinesQuotesAllowedUserIds.includes(u.id);
                      const isBlocked = magazinesQuotesBlockedUserIds.includes(u.id);
                      const mode: 'default' | 'allow' | 'block' = isBlocked ? 'block' : isAllowed ? 'allow' : 'default';
                      const roleLabel =
                        u.role === 'manager'
                          ? 'مسؤول مكتبة'
                          : u.role === 'librarian'
                            ? 'موظف إعارة'
                            : 'طالب';

                      return (
                        <div
                          key={u.id}
                          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                                {u.full_name || u.username}
                              </span>
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                                {roleLabel}
                              </span>
                              {u.is_reading_group && (
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
                                  {readingGroupName.trim() || 'مجموعة القراءة'}
                                </span>
                              )}
                            </div>
                            <span className="text-[10px] text-slate-400 font-mono">@{u.username}</span>
                          </div>

                          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg shrink-0 self-start sm:self-auto">
                            <button
                              type="button"
                              onClick={() => handleSetUserQuoteVisibility(u.id, 'default')}
                              className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition cursor-pointer ${
                                mode === 'default'
                                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                                  : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                              }`}
                            >
                              افتراضي
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSetUserQuoteVisibility(u.id, 'allow')}
                              className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition cursor-pointer ${
                                mode === 'allow'
                                  ? 'bg-emerald-600 text-white shadow-xs'
                                  : 'text-slate-500 dark:text-slate-400 hover:text-emerald-700'
                              }`}
                            >
                              تظهر له
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSetUserQuoteVisibility(u.id, 'block')}
                              className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition cursor-pointer ${
                                mode === 'block'
                                  ? 'bg-rose-600 text-white shadow-xs'
                                  : 'text-slate-500 dark:text-slate-400 hover:text-rose-700'
                              }`}
                            >
                              لا تظهر له
                            </button>
                          </div>
                        </div>
                      );
                    });
                  })()}
                </div>
              )}
            </div>
          </div>

          {/* Section 5: Quote Review Workflow, Reviewer Title, Pending Visibility, Delete RBAC & Archive Reasons */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-6 shadow-xs space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
              <div className="space-y-1">
                <h4 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>5. مسار مراجعة واعتماد وأرشفة وحذف الاقتباسات</span>
                </h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  كل اقتباس جديد يدخل بحالة «قيد المراجعة» حتى يعتمده المراجع المعين أو المشرف العام، ثم يظهر تلقائياً لجميع أمناء المكتبة المصرح لهم.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0 self-start sm:self-auto">
                {quoteWorkflowSyncStatus === 'saved' && (
                  <span className="text-[11px] font-bold text-emerald-600 dark:text-emerald-400 inline-flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>تم الحفظ</span>
                  </span>
                )}
                {quoteWorkflowSyncStatus === 'error' && (
                  <span className="text-[11px] font-bold text-rose-600 dark:text-rose-400 inline-flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5" />
                    <span>تعذر الحفظ</span>
                  </span>
                )}
                <button
                  type="button"
                  disabled={quoteWorkflowSyncStatus === 'saving'}
                  onClick={() => persistQuoteWorkflowSettings()}
                  className="bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold px-4 py-2 rounded-xl transition inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{quoteWorkflowSyncStatus === 'saving' ? 'جاري الحفظ...' : 'حفظ إعدادات المراجعة'}</span>
                </button>
              </div>
            </div>

            {/* 5a. Reviewer Designation & Custom Title */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-2xl p-4 space-y-2">
                <label
                  htmlFor="select-quote-reviewer"
                  className="block text-xs font-bold text-slate-900 dark:text-slate-100"
                >
                  المراجع المعين للاقتباسات
                </label>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  يمكنك اختيار مسؤول أو أمين مكتبة، أو أي حساب من خارج الإدارة (مثل طالب أو معلم). عند اختيار حساب من خارج الإدارة ستظهر له لوحة إدارة مخصصة تحتوي على تبويبي «الاقتباسات» و«تقارير وإحصائيات» فقط.
                </p>
                <select
                  id="select-quote-reviewer"
                  value={quoteReviewerUserId}
                  onChange={(e) => setQuoteReviewerUserId(e.target.value)}
                  className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2.5 text-xs font-bold text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="">المشرف العام فقط (لا يوجد مراجع معين)</option>
                  <optgroup label="الكادر الإداري (مسؤول / أمين مكتبة)">
                    {visibilityUsersList
                      .filter((u) => u.status !== 'suspended' && (u.role === 'manager' || u.role === 'librarian'))
                      .map((u) => (
                        <option key={`reviewer-${u.id}`} value={String(u.id)}>
                          {u.full_name || u.username} — {u.role === 'manager' ? 'مسؤول مكتبة' : 'أمين مكتبة'} (@{u.username})
                        </option>
                      ))}
                  </optgroup>
                  <optgroup label="من خارج الإدارة (طلبة / معلمون / حسابات أخرى)">
                    {visibilityUsersList
                      .filter(
                        (u) =>
                          u.status !== 'suspended' &&
                          u.role !== 'admin' &&
                          u.role !== 'manager' &&
                          u.role !== 'librarian' &&
                          u.role !== 'search_only' &&
                          !u.is_search_only
                      )
                      .map((u) => (
                        <option key={`reviewer-ext-${u.id}`} value={String(u.id)}>
                          {u.full_name || u.username} — {u.role === 'teacher' ? 'معلم' : 'طالب'} (@{u.username})
                        </option>
                      ))}
                  </optgroup>
                </select>
                {quoteReviewerUserId &&
                  !visibilityUsersList.some((u) => String(u.id) === quoteReviewerUserId && u.status !== 'suspended') &&
                  !loadingVisibilityUsers && (
                    <span className="text-[11px] text-amber-600 dark:text-amber-400 block">
                      الحساب المحدد (#{quoteReviewerUserId}) غير ظاهر في القائمة الحالية أو تم تعطيله.
                    </span>
                  )}
              </div>

              <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-2xl p-4 space-y-2">
                <label
                  htmlFor="input-quote-reviewer-title"
                  className="block text-xs font-bold text-slate-900 dark:text-slate-100"
                >
                  اللقب المخصص للمراجع
                </label>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  يظهر هذا اللقب مع قرارات المراجعة للطالب ولإدارة المكتبة (مثل: محرر مجلة الفيصل).
                </p>
                <input
                  id="input-quote-reviewer-title"
                  type="text"
                  maxLength={60}
                  value={quoteReviewerTitle}
                  onChange={(e) => setQuoteReviewerTitle(e.target.value)}
                  placeholder="مراجع الاقتباسات"
                  className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2.5 text-xs font-bold text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>

            {/* 5b. Pending Quotes Visibility */}
            <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-2xl p-4 space-y-3">
              <div>
                <strong className="text-xs font-bold text-slate-900 dark:text-slate-100 block">
                  من يمكنه رؤية الاقتباسات الجديدة «قيد المراجعة» قبل اعتمادها؟
                </strong>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  لا تظهر الاقتباسات قيد المراجعة لبقية أمناء المكتبة إلا بعد اعتمادها ونشرها.
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                {[
                  {
                    id: 'reviewer_and_admin' as const,
                    title: 'المراجع والمشرف العام فقط',
                    desc: 'الوضع الافتراضي والأكثر خصوصية.',
                  },
                  {
                    id: 'managers_and_reviewer' as const,
                    title: 'المراجع + جميع مسؤولي المكتبة',
                    desc: 'يتيح لجميع المسؤولين الاطلاع قبل الاعتماد.',
                  },
                  {
                    id: 'custom' as const,
                    title: 'تخصيص حسابات إضافية',
                    desc: 'اختر موظفين محددين لرؤية قائمة المراجعة.',
                  },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setQuotePendingViewMode(opt.id)}
                    className={`p-3 rounded-xl border text-right transition cursor-pointer ${
                      quotePendingViewMode === opt.id
                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-emerald-400'
                    }`}
                  >
                    <strong className="text-xs font-bold block">{opt.title}</strong>
                    <span className={`text-[11px] block mt-0.5 ${quotePendingViewMode === opt.id ? 'text-emerald-50' : 'text-slate-500 dark:text-slate-400'}`}>
                      {opt.desc}
                    </span>
                  </button>
                ))}
              </div>

              {quotePendingViewMode === 'custom' && (
                <div className="pt-2 space-y-2">
                  <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block">
                    اختر الحسابات الإضافية المصرح لها برؤية الاقتباسات قيد المراجعة:
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-48 overflow-y-auto">
                    {visibilityUsersList
                      .filter((u) => u.role === 'manager' || u.role === 'librarian')
                      .map((u) => {
                        const checked = quotePendingViewUserIds.includes(u.id);
                        return (
                          <label
                            key={`pending-viewer-${u.id}`}
                            className={`flex items-center gap-2 p-2.5 rounded-xl border text-xs cursor-pointer transition ${
                              checked
                                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700 text-emerald-900 dark:text-emerald-200'
                                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() =>
                                setQuotePendingViewUserIds((prev) =>
                                  prev.includes(u.id) ? prev.filter((id) => id !== u.id) : [...prev, u.id]
                                )
                              }
                              className="w-4 h-4 rounded text-emerald-600 cursor-pointer"
                            />
                            <span className="truncate font-semibold">
                              {u.full_name || u.username}
                              <span className="text-[10px] opacity-70 mr-1">
                                ({u.role === 'manager' ? 'مسؤول' : 'أمين مكتبة'})
                              </span>
                            </span>
                          </label>
                        );
                      })}
                  </div>
                </div>
              )}
            </div>

            {/* 5c. Permanent Deletion Permissions */}
            <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <strong className="text-xs font-bold text-slate-900 dark:text-slate-100 block">
                  صلاحية الحذف النهائي للاقتباسات
                </strong>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                  لا يمكن لأمين المكتبة (librarian) حذف الاقتباسات نهائياً في أي حال، ويمكنه الأرشفة فقط.
                </span>
              </div>
              <div className="flex items-center gap-1 bg-white dark:bg-slate-900 p-1 rounded-xl border border-slate-200 dark:border-slate-700 shrink-0 self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => setQuoteAllowManagerDelete('false')}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer whitespace-nowrap ${
                    quoteAllowManagerDelete === 'false'
                      ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  المشرف العام فقط
                </button>
                <button
                  type="button"
                  onClick={() => setQuoteAllowManagerDelete('true')}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer whitespace-nowrap ${
                    quoteAllowManagerDelete === 'true'
                      ? 'bg-rose-600 text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  السماح للمسؤول أيضاً
                </button>
              </div>
            </div>

            {/* 5c-2. Higher-Rank Re-Review Permission for Returned Quotes */}
            <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <strong className="text-xs font-bold text-slate-900 dark:text-slate-100 block">
                  صلاحية مراجعة الاقتباسات المُرجَعة للمراجعة العليا
                </strong>
                <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                  عندما تقوم رتبة أعلى بإرجاع اقتباس معتمد إلى المراجعة، لا يُسمح إلا للمشرف العام بمراجعته أو لمسؤول المكتبة عند تفعيل هذا الخيار.
                </span>
              </div>
              <div className="flex items-center gap-1 bg-white dark:bg-slate-900 p-1 rounded-xl border border-slate-200 dark:border-slate-700 shrink-0 self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => setQuoteAllowManagerRereview('false')}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer whitespace-nowrap ${
                    quoteAllowManagerRereview === 'false'
                      ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  المشرف العام فقط
                </button>
                <button
                  type="button"
                  onClick={() => setQuoteAllowManagerRereview('true')}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer whitespace-nowrap ${
                    quoteAllowManagerRereview === 'true'
                      ? 'bg-amber-600 text-white'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  السماح لمسؤول المكتبة أيضاً
                </button>
              </div>
            </div>

            {/* 5d. Archive Reasons List & Optional Note Toggle */}
            <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-2xl p-4 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <strong className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                    <Archive className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                    <span>قائمة أسباب الأرشفة الجاهزة</span>
                  </strong>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    تظهر لأمناء المكتبة والمراجع عند أرشفة الاقتباسات.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setQuoteArchiveReasons(DEFAULT_QUOTE_ARCHIVE_REASONS)}
                  className="text-[11px] font-bold text-slate-600 dark:text-slate-300 hover:text-amber-700 dark:hover:text-amber-400 inline-flex items-center gap-1 cursor-pointer self-start sm:self-auto"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>استعادة الأسباب الافتراضية</span>
                </button>
              </div>

              <div className="space-y-2">
                {quoteArchiveReasons.map((reason, idx) => (
                  <div
                    key={`arch-reason-${idx}`}
                    className="flex items-center gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2"
                  >
                    {editingArchiveReasonIdx === idx ? (
                      <>
                        <input
                          type="text"
                          maxLength={120}
                          value={editingArchiveReasonVal}
                          onChange={(e) => setEditingArchiveReasonVal(e.target.value)}
                          className="flex-1 bg-slate-50 dark:bg-slate-800 border border-amber-400 rounded-lg px-2.5 py-1 text-xs text-slate-900 dark:text-slate-100 outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const cleaned = editingArchiveReasonVal.trim();
                            if (cleaned) {
                              setQuoteArchiveReasons((prev) => prev.map((r, i) => (i === idx ? cleaned : r)));
                            }
                            setEditingArchiveReasonIdx(null);
                          }}
                          className="p-1.5 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
                          title="حفظ"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingArchiveReasonIdx(null)}
                          className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
                          title="إلغاء"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </>
                    ) : (
                      <>
                        <span className="text-xs font-semibold text-slate-800 dark:text-slate-100 flex-1 min-w-0 truncate">
                          {reason}
                        </span>
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() =>
                            setQuoteArchiveReasons((prev) => {
                              if (idx === 0) return prev;
                              const copy = [...prev];
                              [copy[idx - 1], copy[idx]] = [copy[idx], copy[idx - 1]];
                              return copy;
                            })
                          }
                          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 disabled:opacity-30 cursor-pointer"
                          title="تحريك للأعلى"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === quoteArchiveReasons.length - 1}
                          onClick={() =>
                            setQuoteArchiveReasons((prev) => {
                              if (idx >= prev.length - 1) return prev;
                              const copy = [...prev];
                              [copy[idx + 1], copy[idx]] = [copy[idx], copy[idx + 1]];
                              return copy;
                            })
                          }
                          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 disabled:opacity-30 cursor-pointer"
                          title="تحريك للأسفل"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingArchiveReasonIdx(idx);
                            setEditingArchiveReasonVal(reason);
                          }}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-blue-600 dark:hover:text-blue-400 cursor-pointer"
                          title="تعديل"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={quoteArchiveReasons.length <= 1}
                          onClick={() => setQuoteArchiveReasons((prev) => prev.filter((_, i) => i !== idx))}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 disabled:opacity-30 cursor-pointer"
                          title="حذف"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                ))}
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  maxLength={120}
                  value={newArchiveReasonDraft}
                  onChange={(e) => setNewArchiveReasonDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      const cleaned = newArchiveReasonDraft.trim();
                      if (cleaned && !quoteArchiveReasons.includes(cleaned)) {
                        setQuoteArchiveReasons((prev) => [...prev, cleaned]);
                        setNewArchiveReasonDraft('');
                      }
                    }
                  }}
                  placeholder="أضف سبب أرشفة جديداً..."
                  className="flex-1 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-amber-500"
                />
                <button
                  type="button"
                  onClick={() => {
                    const cleaned = newArchiveReasonDraft.trim();
                    if (cleaned && !quoteArchiveReasons.includes(cleaned)) {
                      setQuoteArchiveReasons((prev) => [...prev, cleaned]);
                      setNewArchiveReasonDraft('');
                    }
                  }}
                  className="bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold px-4 py-2 rounded-xl inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>إضافة السبب</span>
                </button>
              </div>

              <label className="flex items-center gap-2.5 pt-2 border-t border-slate-200/70 dark:border-slate-700/70 cursor-pointer">
                <input
                  type="checkbox"
                  checked={quoteArchiveAllowNote === 'true'}
                  onChange={(e) => setQuoteArchiveAllowNote(e.target.checked ? 'true' : 'false')}
                  className="w-4 h-4 rounded text-amber-600 cursor-pointer"
                />
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  السماح لأمين المكتبة والمراجع بكتابة ملاحظة إضافية أو اختيار «سبب آخر» عند الأرشفة
                </span>
              </label>
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 3: Student Portal Control & Permissions Freedom (NEW!) */}
      {activeSubTab === 'portal_control' && (
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-sm space-y-6">
          <div className="border-b border-slate-100 dark:border-slate-800 pb-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Shield className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>التحكم في صلاحيات وخيارات بوابة الطلاب</span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                حرية كاملة لتمكين أو تعطيل المزايا المتاحة للطلاب في واجهتهم وتجربة استخدامهم (تغيير الصورة، القوائم المحفوظة، الطلبات، والشهادات).
              </p>
            </div>

            <button
              type="button"
              onClick={() => handleSaveSettings()}
              disabled={saving}
              className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-xs shrink-0 cursor-pointer self-start md:self-auto"
            >
              {saving ? (
                <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              <span>حفظ صلاحيات بوابة الطلاب</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2">
              <div>
                <strong className="text-xs font-bold text-slate-800 dark:text-slate-200 block">تغيير الصورة الشخصية للطلاب</strong>
                <span className="text-[10px] text-slate-400 dark:text-slate-500">السماح للطلاب برفع أو إزالة صور حساباتهم</span>
              </div>
              <select
                value={studentAllowAvatarChange}
                onChange={(e) => setStudentAllowAvatarChange(e.target.value)}
                className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl px-2 py-1 text-xs font-bold"
              >
                <option value="true">مسموح للطلاب</option>
                <option value="false">معطّل</option>
              </select>
            </div>

            <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2">
              <div>
                <strong className="text-xs font-bold text-slate-800 dark:text-slate-200 block">المفضلة والقراءة لاحقاً</strong>
                <span className="text-[10px] text-slate-400 dark:text-slate-500">حفظ الكتب في قوائم الحساب الشخصية</span>
              </div>
              <select
                value={studentAllowSavedBooks}
                onChange={(e) => setStudentAllowSavedBooks(e.target.value)}
                className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl px-2 py-1 text-xs font-bold"
              >
                <option value="true">مسموح للطلاب</option>
                <option value="false">معطّل</option>
              </select>
            </div>

            <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2">
              <div>
                <strong className="text-xs font-bold text-slate-800 dark:text-slate-200 block">تقديم طلبات الاستعارة الإلكترونية</strong>
                <span className="text-[10px] text-slate-400 dark:text-slate-500">إرسال طلبات استعارة من بوابة الطالب</span>
              </div>
              <select
                value={portalAllowStudentRequests}
                onChange={(e) => setPortalAllowStudentRequests(e.target.value)}
                className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl px-2 py-1 text-xs font-bold"
              >
                <option value="true">مسموح للطلاب</option>
                <option value="false">معطّل (من المكتب فقط)</option>
              </select>
            </div>

            <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2">
              <div>
                <strong className="text-xs font-bold text-slate-800 dark:text-slate-200 block">طباعة بطاقة الاستعارة الرقمية</strong>
                <span className="text-[10px] text-slate-400 dark:text-slate-500">إتاحة تنزيل وطباعة البطاقة المدرسية</span>
              </div>
              <select
                value={portalAllowCardPrint}
                onChange={(e) => setPortalAllowCardPrint(e.target.value)}
                className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl px-2 py-1 text-xs font-bold"
              >
                <option value="true">مسموح للطلاب</option>
                <option value="false">معطّل</option>
              </select>
            </div>

            <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2">
              <div>
                <strong className="text-xs font-bold text-slate-800 dark:text-slate-200 block">طباعة شهادة إنجاز القراءة</strong>
                <span className="text-[10px] text-slate-400 dark:text-slate-500">شهادة تقدير رسمية للطلاب الملتزمين</span>
              </div>
              <select
                value={portalAllowReadingCertificate}
                onChange={(e) => setPortalAllowReadingCertificate(e.target.value)}
                className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl px-2 py-1 text-xs font-bold"
              >
                <option value="true">مسموح للطلاب</option>
                <option value="false">معطّل</option>
              </select>
            </div>

            <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2">
              <div>
                <strong className="text-xs font-bold text-slate-800 dark:text-slate-200 block">إظهار موقع الرف في الفهرس</strong>
                <span className="text-[10px] text-slate-400 dark:text-slate-500">عرض موقع الكتاب الفعلي على الرف</span>
              </div>
              <select
                value={portalShowShelfLocation}
                onChange={(e) => setPortalShowShelfLocation(e.target.value)}
                className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl px-2 py-1 text-xs font-bold"
              >
                <option value="true">إظهار للطلاب</option>
                <option value="false">إخفاء</option>
              </select>
            </div>

            <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2">
              <div>
                <strong className="text-xs font-bold text-slate-800 dark:text-slate-200 block">إظهار عدد النسخ المتاحة</strong>
                <span className="text-[10px] text-slate-400 dark:text-slate-500">عرض أرقام النسخ المتوفرة حالياً</span>
              </div>
              <select
                value={portalShowCopiesCount}
                onChange={(e) => setPortalShowCopiesCount(e.target.value)}
                className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl px-2 py-1 text-xs font-bold"
              >
                <option value="true">إظهار للطلاب</option>
                <option value="false">إخفاء</option>
              </select>
            </div>

            <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2">
              <div>
                <strong className="text-xs font-bold text-slate-800 dark:text-slate-200 block">تجديد الإعارة الذاتي للطلاب</strong>
                <span className="text-[10px] text-slate-400 dark:text-slate-500">التجديد من حساب الطالب بضغطة زر</span>
              </div>
              <select
                value={allowStudentSelfRenewal}
                onChange={(e) => setAllowStudentSelfRenewal(e.target.value)}
                className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl px-2 py-1 text-xs font-bold"
              >
                <option value="true">مسموح للطلاب</option>
                <option value="false">معطّل (مراجعة المشرف)</option>
              </select>
            </div>

            <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2">
              <div>
                <strong className="text-xs font-bold text-slate-800 dark:text-slate-200 block">المؤثرات الصوتية التفاعلية</strong>
                <span className="text-[10px] text-slate-400 dark:text-slate-500">أصوات تأكيد لطيفة عند الاستعارة</span>
              </div>
              <select
                value={portalSoundEffects}
                onChange={(e) => setPortalSoundEffects(e.target.value)}
                className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl px-2 py-1 text-xs font-bold"
              >
                <option value="true">مفعّل</option>
                <option value="false">صامت كلياً</option>
              </select>
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB: Student Settings Visibility & Detailed Permissions (NEW!) */}
      {activeSubTab === 'student_settings' && (
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-sm space-y-6">
          <div className="border-b border-slate-100 dark:border-slate-800 pb-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Sliders className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>تحديد وتخصيص الإعدادات التي تظهر لدى الطلاب</span>
                <span className="text-[10px] bg-blue-100 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 font-bold px-2 py-0.5 rounded-full">
                  صلاحيات حصرية للإدارة
                </span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                يمكن للإداريين هنا تحديد أي من أقسام وتبويبات شاشة الإعدادات تظهر للطلاب في بوابتهم، وتحديد ما إذا كان يُسمح لهم بتعديلها أو الاكتفاء بالقراءة، أو إخفائها بالكامل.
              </p>
            </div>

            {/* Save Button shortcut */}
            <button
              type="button"
              onClick={() => handleSaveSettings()}
              disabled={saving}
              className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-xs shrink-0 cursor-pointer self-start md:self-auto"
            >
              {saving ? (
                <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              <span>حفظ خيارات الطلاب</span>
            </button>
          </div>

          {/* Quick Presets Bar */}
          <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-amber-500" />
                <span>أوضاع جاهزة بضغطة زر واحدة (Presets):</span>
              </span>
              <span className="text-[10px] text-slate-400 dark:text-slate-500">انقر لتطبيق النمط فوراً ثم اضغط حفظ الإعدادات</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <button
                type="button"
                onClick={() => applyStudentSettingsPreset('all')}
                className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-emerald-500 hover:bg-emerald-50/40 dark:hover:bg-emerald-950/30 text-right transition cursor-pointer flex flex-col justify-between group"
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-bold text-slate-900 dark:text-slate-100 group-hover:text-emerald-700 dark:group-hover:text-emerald-300">حرية كاملة وشاملة</span>
                  <span className="text-xs">🌟</span>
                </div>
                <span className="text-[10px] text-slate-500 dark:text-slate-400">إظهار كافة التبويبات والسماح بتعديل المظهر، الأهداف، البطاقة، وتغيير كلمة المرور.</span>
              </button>

              <button
                type="button"
                onClick={() => applyStudentSettingsPreset('balanced')}
                className="p-3 rounded-xl border border-blue-200 dark:border-blue-800 bg-blue-50/50 dark:bg-blue-950/40 hover:border-blue-500 hover:bg-blue-50 dark:hover:bg-blue-950/70 text-right transition cursor-pointer flex flex-col justify-between group"
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-bold text-blue-900 dark:text-blue-200">الوضع المتوازن (موصى به)</span>
                  <span className="text-xs">🎓</span>
                </div>
                <span className="text-[10px] text-slate-500 dark:text-slate-400">إظهار الأهداف والمظهر والبطاقة والشهادة، مع قفل تغيير كلمة المرور والبيانات الرسمية.</span>
              </button>

              <button
                type="button"
                onClick={() => applyStudentSettingsPreset('strict')}
                className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-amber-500 hover:bg-amber-50/40 dark:hover:bg-amber-950/30 text-right transition cursor-pointer flex flex-col justify-between group"
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-bold text-slate-900 dark:text-slate-100 group-hover:text-amber-800 dark:group-hover:text-amber-300">الوضع المقيد والمبسط</span>
                  <span className="text-xs">🔒</span>
                </div>
                <span className="text-[10px] text-slate-500 dark:text-slate-400">إخفاء تخصيص المظهر وتفضيلات الاستعارة؛ قراءة بيانات الهوية والبطاقة فقط دون تعديل.</span>
              </button>

              <button
                type="button"
                onClick={() => applyStudentSettingsPreset('hidden')}
                className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-rose-500 hover:bg-rose-50/40 dark:hover:bg-rose-950/30 text-right transition cursor-pointer flex flex-col justify-between group"
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-bold text-slate-900 dark:text-slate-100 group-hover:text-rose-700 dark:group-hover:text-rose-300">إخفاء الإعدادات بالكامل</span>
                  <span className="text-xs">🚫</span>
                </div>
                <span className="text-[10px] text-slate-500 dark:text-slate-400">إخفاء زر الإعدادات كلياً من بوابة الطالب وشريط التنقل ومنع وصول الطلاب إليها.</span>
              </button>
            </div>
          </div>

          {/* Master Toggle Banner */}
          <div className={`p-4 rounded-2xl border transition-colors flex items-center justify-between gap-3 ${
            studentShowSettingsBtn === 'true'
              ? 'bg-blue-50/70 dark:bg-blue-950/40 border-blue-200 dark:border-blue-800 text-blue-950 dark:text-blue-200'
              : 'bg-rose-50/70 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-950 dark:text-rose-200'
          }`}>
            <div className="flex items-center gap-3">
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold shrink-0 ${
                studentShowSettingsBtn === 'true' ? 'bg-blue-600 text-white' : 'bg-rose-600 text-white'
              }`}>
                {studentShowSettingsBtn === 'true' ? <Eye className="w-5 h-5" /> : <EyeOff className="w-5 h-5" />}
              </div>
              <div>
                <strong className="text-xs font-bold block">
                  زر الإعدادات والتفضيلات في بوابة الطلاب (Navigation & Profile Menu)
                </strong>
                <span className="text-[11px] opacity-80">
                  {studentShowSettingsBtn === 'true'
                    ? 'الزر ظاهر في الشريط العلوي وقائمة الملف الشخصي للطالب، ويمكنه النقر لفتح نافذة الإعدادات.'
                    : 'الزر مخفي تماماً عن الطلاب؛ لن يظهر في الشريط العلوي أو القائمة الجانبية.'}
                </span>
              </div>
            </div>

            <select
              value={studentShowSettingsBtn}
              onChange={(e) => setStudentShowSettingsBtn(e.target.value)}
              className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl px-3 py-1.5 text-xs font-bold shadow-2xs"
            >
              <option value="true">ظاهر ومتاح للطلاب</option>
              <option value="false">مخفي بالكامل عن الطلاب</option>
            </select>
          </div>

          {/* Granular Cards Grid */}
          <div className="space-y-4">
            <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center gap-2">
              <Sliders className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              <span>التحكم التفصيلي في تبويبات وخيارات نافذة إعدادات الطالب:</span>
            </h4>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* CARD 1: Profile, Avatar & Identity */}
              <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-3">
                <div className="flex items-center justify-between border-b border-slate-200/80 dark:border-slate-700 pb-2.5">
                  <div className="flex items-center gap-2">
                    <User className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                    <div>
                      <strong className="text-xs font-bold text-slate-900 dark:text-slate-100 block">1. تبويب «بياناتي وهويتي»</strong>
                      <span className="text-[10px] text-slate-400 dark:text-slate-500">الهوية المدرسية والصورة الشخصية وبيانات الاتصال</span>
                    </div>
                  </div>
                  <select
                    value={studentShowProfile}
                    onChange={(e) => setStudentShowProfile(e.target.value)}
                    className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl px-2.5 py-1 text-xs font-bold"
                  >
                    <option value="true">يظهر للطالب</option>
                    <option value="false">مخفي</option>
                  </select>
                </div>

                <div className="space-y-2">
                  <div className="bg-white dark:bg-slate-900 p-3 rounded-xl border border-slate-200/70 dark:border-slate-700 flex items-center justify-between gap-2">
                    <div>
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block">سماح للطالب بتغيير صورته الشخصية</span>
                      <span className="text-[10px] text-slate-400 dark:text-slate-500">رفع أو تحديث أو إزالة صورة الحساب الشخصي</span>
                    </div>
                    <select
                      value={studentAllowAvatarChange}
                      onChange={(e) => setStudentAllowAvatarChange(e.target.value)}
                      className="bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl px-2 py-1 text-xs font-bold"
                    >
                      <option value="true">مسموح للطلاب</option>
                      <option value="false">مقفل (المشرف فقط)</option>
                    </select>
                  </div>

                  <div className="bg-white dark:bg-slate-900 p-3 rounded-xl border border-slate-200/70 dark:border-slate-700 flex items-center justify-between gap-2">
                    <div>
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block">سماح للطالب بتحديث رقم الجوال والبريد</span>
                      <span className="text-[10px] text-slate-400 dark:text-slate-500">عند التعطيل تصبح الحقول للقراءة فقط مع قفل الحفظ</span>
                    </div>
                    <select
                      value={studentAllowProfileEdit}
                      onChange={(e) => setStudentAllowProfileEdit(e.target.value)}
                      className="bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl px-2 py-1 text-xs font-bold"
                    >
                      <option value="true">مسموح بالتعديل</option>
                      <option value="false">للقراءة فقط (مقفل)</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* CARD 2: Goals & Reading Targets */}
              <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-3">
                <div className="flex items-center justify-between border-b border-slate-200/80 dark:border-slate-700 pb-2.5">
                  <div className="flex items-center gap-2">
                    <Target className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                    <div>
                      <strong className="text-xs font-bold text-slate-900 dark:text-slate-100 block">2. تبويب «أهدافي القرائية»</strong>
                      <span className="text-[10px] text-slate-400 dark:text-slate-500">الهدف القرائي الفصلي ومعدل القراءة المنجزة</span>
                    </div>
                  </div>
                  <select
                    value={studentShowGoals}
                    onChange={(e) => setStudentShowGoals(e.target.value)}
                    className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl px-2.5 py-1 text-xs font-bold"
                  >
                    <option value="true">يظهر للطالب</option>
                    <option value="false">مخفي</option>
                  </select>
                </div>

                <div className="bg-white dark:bg-slate-900 p-3 rounded-xl border border-slate-200/70 dark:border-slate-700 flex items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block">سماح للطالب بتعديل هدفه القرائي</span>
                    <span className="text-[10px] text-slate-400 dark:text-slate-500">تحديد عدد كتب الفصل الدراسي المستهدفة</span>
                  </div>
                  <select
                    value={studentAllowGoalsEdit}
                    onChange={(e) => setStudentAllowGoalsEdit(e.target.value)}
                    className="bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl px-2 py-1 text-xs font-bold"
                  >
                    <option value="true">مسموح بالتعديل</option>
                    <option value="false">عرض فقط (مقفل)</option>
                  </select>
                </div>
              </div>

              {/* CARD 3: Appearance & Display Theme */}
              <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-3">
                <div className="flex items-center justify-between border-b border-slate-200/80 dark:border-slate-700 pb-2.5">
                  <div className="flex items-center gap-2">
                    <Palette className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                    <div>
                      <strong className="text-xs font-bold text-slate-900 dark:text-slate-100 block">3. تبويب «المظهر والعرض»</strong>
                      <span className="text-[10px] text-slate-400 dark:text-slate-500">سمات الواجهة وألوان التمييز وطرق عرض الفهرس</span>
                    </div>
                  </div>
                  <select
                    value={studentShowTheme}
                    onChange={(e) => setStudentShowTheme(e.target.value)}
                    className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl px-2.5 py-1 text-xs font-bold"
                  >
                    <option value="true">يظهر للطالب</option>
                    <option value="false">مخفي</option>
                  </select>
                </div>

                <div className="space-y-2">
                  <div className="bg-white dark:bg-slate-900 p-3 rounded-xl border border-slate-200/70 dark:border-slate-700 flex items-center justify-between gap-2">
                    <div>
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block">تغيير السمة اللونية ونمط القراءة</span>
                      <span className="text-[10px] text-slate-400 dark:text-slate-500">الوضع الفاتح / الليلي / الدافئ وألوان الأزرار</span>
                    </div>
                    <select
                      value={studentAllowThemeChange}
                      onChange={(e) => setStudentAllowThemeChange(e.target.value)}
                      className="bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl px-2 py-1 text-xs font-bold"
                    >
                      <option value="true">مسموح</option>
                      <option value="false">مقفل</option>
                    </select>
                  </div>

                  <div className="bg-white dark:bg-slate-900 p-3 rounded-xl border border-slate-200/70 dark:border-slate-700 flex items-center justify-between gap-2">
                    <div>
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block">تغيير كثافة ونمط بطاقات الفهرس</span>
                      <span className="text-[10px] text-slate-400 dark:text-slate-500">شبكة بطاقات مفصلة أو قائمة سريعة أو جدول</span>
                    </div>
                    <select
                      value={studentAllowDensityChange}
                      onChange={(e) => setStudentAllowDensityChange(e.target.value)}
                      className="bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl px-2 py-1 text-xs font-bold"
                    >
                      <option value="true">مسموح</option>
                      <option value="false">مقفل</option>
                    </select>
                  </div>

                  <div className="bg-white dark:bg-slate-900 p-3 rounded-xl border border-slate-200/70 dark:border-slate-700 flex items-center justify-between gap-2">
                    <div>
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block">إظهار/إخفاء رمز ديوي العشري</span>
                      <span className="text-[10px] text-slate-400 dark:text-slate-500">تمكين الطالب من تشغيل أو تعطيل أرقام الرفوف</span>
                    </div>
                    <select
                      value={studentAllowDeweyToggle}
                      onChange={(e) => setStudentAllowDeweyToggle(e.target.value)}
                      className="bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl px-2 py-1 text-xs font-bold"
                    >
                      <option value="true">مسموح</option>
                      <option value="false">مقفل</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* CARD 4: Circulation Preferences */}
              <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-3">
                <div className="flex items-center justify-between border-b border-slate-200/80 dark:border-slate-700 pb-2.5">
                  <div className="flex items-center gap-2">
                    <Sliders className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                    <div>
                      <strong className="text-xs font-bold text-slate-900 dark:text-slate-100 block">4. تبويب «تفضيلات الاستعارة»</strong>
                      <span className="text-[10px] text-slate-400 dark:text-slate-500">نوع الإعارة الافتراضي والتنبيهات المسبقة</span>
                    </div>
                  </div>
                  <select
                    value={studentShowPreferences}
                    onChange={(e) => setStudentShowPreferences(e.target.value)}
                    className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl px-2.5 py-1 text-xs font-bold"
                  >
                    <option value="true">يظهر للطالب</option>
                    <option value="false">مخفي</option>
                  </select>
                </div>

                <div className="space-y-2">
                  <div className="bg-white dark:bg-slate-900 p-3 rounded-xl border border-slate-200/70 dark:border-slate-700 flex items-center justify-between gap-2">
                    <div>
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block">اختيار نوع الاستعارة المفضل</span>
                      <span className="text-[10px] text-slate-400 dark:text-slate-500">استعارة خارجية للمنزل أو داخلية بالقاعة</span>
                    </div>
                    <select
                      value={studentAllowLoanType}
                      onChange={(e) => setStudentAllowLoanType(e.target.value)}
                      className="bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl px-2 py-1 text-xs font-bold"
                    >
                      <option value="true">مسموح</option>
                      <option value="false">مقفل</option>
                    </select>
                  </div>

                  <div className="bg-white dark:bg-slate-900 p-3 rounded-xl border border-slate-200/70 dark:border-slate-700 flex items-center justify-between gap-2">
                    <div>
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block">ضبط أيام التنبيه قبل موعد الإرجاع</span>
                      <span className="text-[10px] text-slate-400 dark:text-slate-500">تحديد عدد الأيام لتلقي إشعارات الاستحقاق</span>
                    </div>
                    <select
                      value={studentAllowReminderDays}
                      onChange={(e) => setStudentAllowReminderDays(e.target.value)}
                      className="bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl px-2 py-1 text-xs font-bold"
                    >
                      <option value="true">مسموح</option>
                      <option value="false">مقفل</option>
                    </select>
                  </div>

                  <div className="bg-white dark:bg-slate-900 p-3 rounded-xl border border-slate-200/70 dark:border-slate-700 flex items-center justify-between gap-2">
                    <div>
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block">التحكم في المؤثرات الصوتية</span>
                      <span className="text-[10px] text-slate-400 dark:text-slate-500">تشغيل أو كتم أصوات التأكيد التفاعلية</span>
                    </div>
                    <select
                      value={studentAllowSoundToggle}
                      onChange={(e) => setStudentAllowSoundToggle(e.target.value)}
                      className="bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl px-2 py-1 text-xs font-bold"
                    >
                      <option value="true">مسموح</option>
                      <option value="false">مقفل</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* CARD 5: Digital Library Card */}
              <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-3">
                <div className="flex items-center justify-between border-b border-slate-200/80 dark:border-slate-700 pb-2.5">
                  <div className="flex items-center gap-2">
                    <CreditCard className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                    <div>
                      <strong className="text-xs font-bold text-slate-900 dark:text-slate-100 block">5. تبويب «بطاقة الاستعارة الرقمية»</strong>
                      <span className="text-[10px] text-slate-400 dark:text-slate-500">بطاقة الطالب الذكية والباركود المعتمد</span>
                    </div>
                  </div>
                  <select
                    value={studentShowCard}
                    onChange={(e) => setStudentShowCard(e.target.value)}
                    className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl px-2.5 py-1 text-xs font-bold"
                  >
                    <option value="true">يظهر للطالب</option>
                    <option value="false">مخفي</option>
                  </select>
                </div>

                <div className="space-y-2">
                  <div className="bg-white dark:bg-slate-900 p-3 rounded-xl border border-slate-200/70 dark:border-slate-700 flex items-center justify-between gap-2">
                    <div>
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block">سماح بتخصيص طراز ولون البطاقة واللقب</span>
                      <span className="text-[10px] text-slate-400 dark:text-slate-500">اختيار الألوان واللقب التقديري للبطاقة</span>
                    </div>
                    <select
                      value={studentAllowCardCustomization}
                      onChange={(e) => setStudentAllowCardCustomization(e.target.value)}
                      className="bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl px-2 py-1 text-xs font-bold"
                    >
                      <option value="true">مسموح بالتخصيص</option>
                      <option value="false">نمط موحد (مقفل)</option>
                    </select>
                  </div>

                  <div className="bg-white dark:bg-slate-900 p-3 rounded-xl border border-slate-200/70 dark:border-slate-700 flex items-center justify-between gap-2">
                    <div>
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block">طباعة وتنزيل بطاقة الاستعارة</span>
                      <span className="text-[10px] text-slate-400 dark:text-slate-500">إمكانية تصدير بطاقة العضوية وطباعتها ورقياً</span>
                    </div>
                    <select
                      value={portalAllowCardPrint}
                      onChange={(e) => setPortalAllowCardPrint(e.target.value)}
                      className="bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl px-2 py-1 text-xs font-bold"
                    >
                      <option value="true">مسموح بالطباعة</option>
                      <option value="false">معطل</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* CARD 6: Reading Passport & Certificate */}
              <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-3">
                <div className="flex items-center justify-between border-b border-slate-200/80 dark:border-slate-700 pb-2.5">
                  <div className="flex items-center gap-2">
                    <Award className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                    <div>
                      <strong className="text-xs font-bold text-slate-900 dark:text-slate-100 block">6. تبويب «سجل الإنجاز والشهادة»</strong>
                      <span className="text-[10px] text-slate-400 dark:text-slate-500">إحصائيات القراءة ونسبة الانضباط وشهادة التقدير</span>
                    </div>
                  </div>
                  <select
                    value={studentShowPassport}
                    onChange={(e) => setStudentShowPassport(e.target.value)}
                    className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl px-2.5 py-1 text-xs font-bold"
                  >
                    <option value="true">يظهر للطالب</option>
                    <option value="false">مخفي</option>
                  </select>
                </div>

                <div className="bg-white dark:bg-slate-900 p-3 rounded-xl border border-slate-200/70 dark:border-slate-700 flex items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block">طباعة شهادة إنجاز القراءة المدرسية</span>
                    <span className="text-[10px] text-slate-400 dark:text-slate-500">شهادة شكر رسمية للطلاب الملتزمين</span>
                  </div>
                  <select
                    value={portalAllowReadingCertificate}
                    onChange={(e) => setPortalAllowReadingCertificate(e.target.value)}
                    className="bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl px-2 py-1 text-xs font-bold"
                  >
                    <option value="true">مسموح بالطباعة</option>
                    <option value="false">معطل (مراجعة المشرف)</option>
                  </select>
                </div>
              </div>

              {/* CARD 7: Account Password Security */}
              <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-3 md:col-span-2">
                <div className="flex items-center justify-between border-b border-slate-200/80 dark:border-slate-700 pb-2.5">
                  <div className="flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                    <div>
                      <strong className="text-xs font-bold text-slate-900 dark:text-slate-100 block">7. تبويب «أمان الحساب وتغيير كلمة المرور»</strong>
                      <span className="text-[10px] text-slate-400 dark:text-slate-500">حماية حساب الطالب الموحد وتغيير كلمة المرور الشخصية</span>
                    </div>
                  </div>
                  <select
                    value={studentShowPassword}
                    onChange={(e) => setStudentShowPassword(e.target.value)}
                    className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl px-2.5 py-1 text-xs font-bold"
                  >
                    <option value="true">يظهر للطالب</option>
                    <option value="false">مخفي</option>
                  </select>
                </div>

                <div className="bg-white dark:bg-slate-900 p-3 rounded-xl border border-slate-200/70 dark:border-slate-700 flex items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block">سماح للطلاب بتغيير كلمة المرور بأنفسهم</span>
                    <span className="text-[10px] text-slate-400 dark:text-slate-500">
                      عند التعطيل، لا يمكن للطالب تغيير كلمة المرور إلا بمراجعة مشرف المكتبة وإعادة ضبطها.
                    </span>
                  </div>
                  <select
                    value={studentAllowPasswordChange}
                    onChange={(e) => setStudentAllowPasswordChange(e.target.value)}
                    className="bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl px-2 py-1 text-xs font-bold"
                  >
                    <option value="true">مسموح للطالب</option>
                    <option value="false">مقفل (المشرف فقط)</option>
                  </select>
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Action Footer */}
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between flex-wrap gap-3">
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500 dark:text-slate-400 font-bold">
                حالة الإعدادات:
              </span>
              <span className="text-xs bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 font-bold px-2.5 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-800">
                تم تهيئة صلاحيات شاشة الطلاب
              </span>
            </div>

            <button
              type="button"
              onClick={() => handleSaveSettings()}
              disabled={saving}
              className="bg-blue-600 hover:bg-blue-700 text-white px-5 py-2.5 rounded-xl text-xs font-bold transition flex items-center gap-2 shadow-xs cursor-pointer"
            >
              {saving ? (
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
              ) : (
                <Save className="w-4 h-4" />
              )}
              <span>حفظ وتطبيق إعدادات الطلاب الآن</span>
            </button>
          </div>
        </div>
      )}

      {/* SUB-TAB 4: Student Accounts & Registration */}
      {activeSubTab === 'registration' && (
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-sm space-y-6">
          <div className="border-b border-slate-100 dark:border-slate-800 pb-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>سياسات تسجيل الطلاب والحسابات المدرسية</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              تحديد متطلبات التسجيل، إلزامية الهوية الوطنية، وإمكانية تعديل أرقام الجوالات.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between gap-2">
              <div>
                <strong className="text-xs font-bold text-slate-800 dark:text-slate-200 block">التسجيل الذاتي للطلاب الجدد</strong>
                <span className="text-[10px] text-slate-400 dark:text-slate-500">إمكانية إنشاء حساب جديد من بوابة الطلاب</span>
              </div>
              <select
                value={allowStudentSelfRegistration}
                onChange={(e) => setAllowStudentSelfRegistration(e.target.value)}
                className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl px-3 py-1.5 text-xs font-bold"
              >
                <option value="true">مسموح بالتسجيل الذاتي</option>
                <option value="false">مغلق (إضافة بواسطة المشرف فقط)</option>
              </select>
            </div>

            <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between gap-2">
              <div>
                <strong className="text-xs font-bold text-slate-800 dark:text-slate-200 block">إلزامية السجل المدني (الهوية)</strong>
                <span className="text-[10px] text-slate-400 dark:text-slate-500">اشتراط رقم الهوية عند طلب الاستعارة</span>
              </div>
              <select
                value={requireCivilId}
                onChange={(e) => setRequireCivilId(e.target.value)}
                className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl px-3 py-1.5 text-xs font-bold"
              >
                <option value="false">اختياري</option>
                <option value="true">إلزامي للمطابقة الرسمية</option>
              </select>
            </div>

            <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between gap-2">
              <div>
                <strong className="text-xs font-bold text-slate-800 dark:text-slate-200 block">إلزامية رقم الجوال</strong>
                <span className="text-[10px] text-slate-400 dark:text-slate-500">لتلقي إشعارات الواتساب والمتابعة</span>
              </div>
              <select
                value={requirePhone}
                onChange={(e) => setRequirePhone(e.target.value)}
                className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl px-3 py-1.5 text-xs font-bold"
              >
                <option value="true">إلزامي</option>
                <option value="false">اختياري</option>
              </select>
            </div>

            <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-between gap-2">
              <div>
                <strong className="text-xs font-bold text-slate-800 dark:text-slate-200 block">سماح للطالب بتحديث جواله وإيميله</strong>
                <span className="text-[10px] text-slate-400 dark:text-slate-500">من خلال شاشة الإعدادات في حسابه</span>
              </div>
              <select
                value={allowStudentEditPhone}
                onChange={(e) => setAllowStudentEditPhone(e.target.value)}
                className="bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 rounded-xl px-3 py-1.5 text-xs font-bold"
              >
                <option value="true">مسموح للطالب</option>
                <option value="false">مقفل (تعديل بواسطة المشرف فقط)</option>
              </select>
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 5: Operating Schedule & Centre Status */}
      {activeSubTab === 'schedule' && (
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-sm space-y-6">
          <div className="border-b border-slate-100 dark:border-slate-800 pb-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Clock className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>أوقات العمل، الفسح، وحالة مركز مصادر التعلم</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              تحديد حالة فتح المركز، فترات الفسحة والأنشطة، وشريط الإعلانات الترحيبي.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 space-y-2">
              <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">حالة المركز الحالية</label>
              <select
                value={libraryStatus}
                onChange={(e) => setLibraryStatus(e.target.value as any)}
                className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 text-xs font-bold text-slate-800 dark:text-slate-100"
              >
                <option value="open">مفتوح ومتاح للاستعارة والمطالعة (طبيعي)</option>
                <option value="inventory">مغلق مؤقتاً لأعمال الجرد السنوي</option>
                <option value="exams">فترة اختبارات (مطالعة داخلية فقط)</option>
                <option value="closed">مغلق في الإجازات الرسمية</option>
              </select>
            </div>

            <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 space-y-2">
              <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">إظهار شريط الإعلانات في واجهة الطلاب</label>
              <select
                value={showStatusBanner}
                onChange={(e) => setShowStatusBanner(e.target.value)}
                className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 text-xs font-bold text-slate-800 dark:text-slate-100"
              >
                <option value="true">إظهار الشريط الإعلاني بالأعلى</option>
                <option value="false">إخفاء الشريط</option>
              </select>
            </div>
          </div>

          <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 space-y-2">
            <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">نص الإعلان أو التنبيه المعروض للطلاب</label>
            <input
              type="text"
              value={statusBannerMessage}
              onChange={(e) => setStatusBannerMessage(e.target.value)}
              placeholder="أهلاً بكم في مركز مصادر التعلم بثانوية الفيصل..."
              className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 text-xs font-bold text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1">
            <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200">الاستعارة أثناء الفسحة الأولى</span>
              <input
                type="checkbox"
                checked={openDuringFirstBreak === 'true'}
                onChange={(e) => setOpenDuringFirstBreak(e.target.checked ? 'true' : 'false')}
                className="w-4 h-4 accent-blue-600 cursor-pointer"
              />
            </div>

            <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200">الاستعارة أثناء الفسحة الثانية</span>
              <input
                type="checkbox"
                checked={openDuringSecondBreak === 'true'}
                onChange={(e) => setOpenDuringSecondBreak(e.target.checked ? 'true' : 'false')}
                className="w-4 h-4 accent-blue-600 cursor-pointer"
              />
            </div>

            <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200">حصص النشاط والانتظار</span>
              <input
                type="checkbox"
                checked={openDuringFreePeriods === 'true'}
                onChange={(e) => setOpenDuringFreePeriods(e.target.checked ? 'true' : 'false')}
                className="w-4 h-4 accent-blue-600 cursor-pointer"
              />
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 6: Overdue & Sanctions Policies */}
      {activeSubTab === 'overdue' && (
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-sm space-y-6">
          <div className="border-b border-slate-100 dark:border-slate-800 pb-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Ban className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>سياسات التأخير، الإنذارات، والإيقاف المؤقت</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              تحديد مهل السماح، الإنذارات العاجلة، وإجراءات المتابعة التلقائية.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 space-y-2">
              <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">فترة السماح قبل الإنذار الأول</label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min="0"
                  max="30"
                  value={noticeGraceDays}
                  onChange={(e) => setNoticeGraceDays(e.target.value)}
                  className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 text-xs font-bold text-slate-800 dark:text-slate-100 outline-none focus:ring-2 focus:ring-blue-500"
                />
                <span className="text-xs font-bold text-slate-500 dark:text-slate-400 shrink-0">أيام</span>
              </div>
            </div>

            <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 space-y-2">
              <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">الإنذار العاجل لولي الأمر</label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min="1"
                  max="60"
                  value={urgentNoticeDays}
                  onChange={(e) => setUrgentNoticeDays(e.target.value)}
                  className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 text-xs font-bold text-slate-800 dark:text-slate-100 outline-none focus:ring-2 focus:ring-blue-500"
                />
                <span className="text-xs font-bold text-slate-500 dark:text-slate-400 shrink-0">أيام</span>
              </div>
            </div>

            <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 space-y-2">
              <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">عتبة تنبيه نقص النسخ</label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min="1"
                  max="10"
                  value={lowStockThreshold}
                  onChange={(e) => setLowStockThreshold(e.target.value)}
                  className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 text-xs font-bold text-slate-800 dark:text-slate-100 outline-none focus:ring-2 focus:ring-blue-500"
                />
                <span className="text-xs font-bold text-slate-500 dark:text-slate-400 shrink-0">نسخ</span>
              </div>
            </div>

            <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 space-y-2">
              <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">إيقاف الاستعارة تلقائياً للمتأخر</label>
              <select
                value={autoBlockOverdue}
                onChange={(e) => setAutoBlockOverdue(e.target.value)}
                className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 text-xs font-bold text-slate-800 dark:text-slate-100"
              >
                <option value="true">نعم، تجميد الحساب فوراً</option>
                <option value="false">تنبيه فقط بدون إيقاف</option>
              </select>
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 7: Message Templates & WhatsApp Freedom */}
      {activeSubTab === 'templates' && (
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-sm space-y-6">
          <div className="border-b border-slate-100 dark:border-slate-800 pb-4 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>قوالب رسائل التذكير وتواصل الواتساب الرسمية</span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                تخصيص صيغ الرسائل المرسلة للطلاب وأولياء الأمور مع المتغيرات الذكية.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 space-y-2">
              <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">ترويسة المطبوعات الرسمية (Header)</label>
              <input
                type="text"
                value={officialMinistryHeader}
                onChange={(e) => setOfficialMinistryHeader(e.target.value)}
                placeholder="المملكة العربية السعودية - وزارة التعليم"
                className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 text-xs font-bold text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 space-y-2">
              <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">اسم وتوقيع أمين المكتبة / المشرف</label>
              <input
                type="text"
                value={librarianSignatureName}
                onChange={(e) => setLibrarianSignatureName(e.target.value)}
                placeholder="أ. فهد القحطاني"
                className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 text-xs font-bold text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          {/* WhatsApp Template */}
          <div className="bg-slate-50 dark:bg-slate-800/60 p-5 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 space-y-3">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <label className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <Smartphone className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>صيغة رسالة التذكير بموعد الإرجاع (WhatsApp)</span>
              </label>
              <span className="text-[10px] text-slate-400 dark:text-slate-500">
                المتغيرات المدعومة: {'{اسم_الطالب}'} ، {'{عنوان_الكتاب}'} ، {'{موعد_الإرجاع}'} ، {'{اسم_المكتبة}'}
              </span>
            </div>

            <textarea
              rows={4}
              value={whatsappReminderTemplate}
              onChange={(e) => setWhatsappReminderTemplate(e.target.value)}
              className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl p-3 text-xs leading-relaxed text-slate-800 dark:text-slate-100 outline-none focus:ring-2 focus:ring-blue-500"
            />

            {/* Live Preview of WhatsApp message */}
            <div className="bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 rounded-xl p-3.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1">
                  <Eye className="w-3.5 h-3.5" />
                  <span>معاينة فورية لنموذج الرسالة:</span>
                </span>
                <button
                  type="button"
                  onClick={copySampleWhatsapp}
                  className="text-[10px] bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300 px-2 py-1 rounded-lg font-bold flex items-center gap-1 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 cursor-pointer"
                >
                  {copiedTemplate ? <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedTemplate ? 'تم النسخ!' : 'نسخ الرسالة التجريبية'}</span>
                </button>
              </div>
              <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed font-sans bg-white dark:bg-slate-900 p-3 rounded-lg border border-emerald-100 dark:border-emerald-800/60">
                {whatsappReminderTemplate
                  .replace('{اسم_الطالب}', 'محمد خالد العتيبي')
                  .replace('{عنوان_الكتاب}', 'تاريخ المملكة العربية السعودية')
                  .replace('{موعد_الإرجاع}', '1447/09/20هـ')
                  .replace('{اسم_المكتبة}', libraryName)}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 8: Spine Labels & Dewey Layout */}
      {activeSubTab === 'labels' && (
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-sm space-y-6">
          <div className="border-b border-slate-100 dark:border-slate-800 pb-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Tag className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>ملصقات كعوب الكتب ونظام ديوي العشري المطور</span>
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              تخصيص مقاس ملصقات الأرفف، باركود الكعب، وبادئة رمز تصنيف المدرسة.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 space-y-2">
              <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">حجم خط ملصق كعب الكتاب</label>
              <select
                value={spineLabelFontSize}
                onChange={(e) => setSpineLabelFontSize(e.target.value)}
                className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 text-xs font-bold text-slate-800 dark:text-slate-100"
              >
                <option value="small">صغير (10pt)</option>
                <option value="medium">متوسط قياسي (12pt)</option>
                <option value="large">كبير واضح (14pt)</option>
              </select>
            </div>

            <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 space-y-2">
              <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">رمز بادئة تصنيف المكتبة</label>
              <input
                type="text"
                value={deweyStickerPrefix}
                onChange={(e) => setDeweyStickerPrefix(e.target.value)}
                placeholder="ف"
                className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 text-xs font-bold text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none focus:ring-2 focus:ring-blue-500"
              />
              <span className="text-[10px] text-slate-400 dark:text-slate-500 block">مثال: ف = ثانوية الفيصل</span>
            </div>

            <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 space-y-2">
              <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">مقاس ورقة الملصقات</label>
              <select
                value={deweyStickerSize}
                onChange={(e) => setDeweyStickerSize(e.target.value as any)}
                className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 text-xs font-bold text-slate-800 dark:text-slate-100"
              >
                <option value="standard">قياسي (2×1 إنش)</option>
                <option value="compact">مدمج نحيف (1.5×0.75 إنش)</option>
                <option value="wide">عريض مفصل (3×1.5 إنش)</option>
              </select>
            </div>

            <div className="bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200/80 dark:border-slate-700/80 space-y-2">
              <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">تضمين الباركود على الملصق</label>
              <select
                value={deweyStickerBarcode}
                onChange={(e) => setDeweyStickerBarcode(e.target.value)}
                className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 text-xs font-bold text-slate-800 dark:text-slate-100"
              >
                <option value="true">نعم، مع الباركود</option>
                <option value="false">أرقام التصنيف فقط</option>
              </select>
            </div>
          </div>

          {/* Spine Sticker Live Preview */}
          <div className="bg-amber-50/50 dark:bg-amber-950/20 border border-amber-200/80 dark:border-amber-800/60 rounded-2xl p-5 space-y-3">
            <h4 className="text-xs font-bold text-amber-950 dark:text-amber-300 flex items-center gap-1.5">
              <Eye className="w-4 h-4 text-amber-700 dark:text-amber-400" />
              <span>معاينة حية لشكل ملصق كعب الكتاب النموذجي:</span>
            </h4>

            <div className="flex items-center gap-4 flex-wrap">
              <div className="w-36 h-28 bg-white border-2 border-slate-800 rounded-lg p-2.5 shadow-sm text-center flex flex-col justify-between">
                <div className="text-[10px] font-bold text-slate-600 border-b border-slate-200 pb-0.5">
                  {schoolName}
                </div>
                <div className="font-mono font-black text-sm text-slate-900 tracking-wider">
                  {deweyStickerPrefix} / 953.8
                </div>
                <div className="text-[10px] font-bold text-slate-500">ع.ت.ي</div>
                {deweyStickerBarcode === 'true' && (
                  <div className="text-[8px] font-mono tracking-widest text-slate-400 border-t border-slate-100 pt-0.5">
                    ||||||||||||||
                  </div>
                )}
              </div>

              <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1">
                <p>• بادئة المدرسة: <strong className="font-mono">{deweyStickerPrefix}</strong></p>
                <p>• رقم ديوي العشري: <strong className="font-mono">953.8</strong> (تاريخ المملكة)</p>
                <p>• حروف المؤلف: <strong className="font-mono">ع.ت.ي</strong> (العتيبي)</p>
                <p>• باركود التتبع: <strong>{deweyStickerBarcode === 'true' ? 'مفعّل' : 'معطّل'}</strong></p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 9: Backup & Data Management */}
      {activeSubTab === 'backup' && (
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-6 border border-slate-200 dark:border-slate-800 shadow-sm space-y-6">
          <div className="border-b border-slate-100 dark:border-slate-800 pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Database className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>النسخ الاحتياطي، الاستعادة، وتصدير الفهرس</span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                تصدير قاعدة البيانات الشاملة (الكتب، الطلاب، الإعارات، والطلبات)، نسخ كود JSON للحافظة، ومعاينة كافة السجلات فورياً.
              </p>
            </div>

            <div className="flex items-center gap-2 self-start sm:self-auto">
              <button
                type="button"
                onClick={handleOpenBackupInspector}
                disabled={isExportingBackup}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 transition cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span>فحص سجلات النسخة الحالية</span>
              </button>
            </div>
          </div>

          {/* Quick Success Toast for Backup / Copy */}
          {(backupExportSuccess || copiedBackupJson) && (
            <div className="bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 rounded-2xl p-4 flex items-center justify-between gap-3 animate-in fade-in">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <div>
                  <strong className="text-xs font-bold block">
                    {copiedBackupJson
                      ? '✓ تم نسخ كود النسخة الاحتياطية (JSON) للحافظة بنجاح!'
                      : '✓ تم تجهيز النسخة الاحتياطية بنجاح!'}
                  </strong>
                  <span className="text-[11px] text-emerald-700 dark:text-emerald-400">
                    تشمل النسخة جميع الكتب وحسابات المستعيرين وسجلات الإعارة النشطة والسابقة.
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => { setBackupExportSuccess(false); setCopiedBackupJson(false); }}
                className="text-emerald-700 dark:text-emerald-300 hover:text-emerald-900 dark:hover:text-white p-1 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Restore Result Card */}
          {restoreResult && (
            <div className="bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800 text-blue-900 dark:text-blue-200 rounded-2xl p-4 space-y-2">
              <div className="flex items-center gap-2 font-bold text-xs text-blue-950 dark:text-blue-100">
                <CheckCircle2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>{restoreResult.message}</span>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs text-blue-800 dark:text-blue-300 pt-1">
                {restoreResult.restoredBooks !== undefined && (
                  <span className="bg-white/80 dark:bg-slate-900/80 px-2.5 py-1 rounded-lg border border-blue-200 dark:border-blue-800">
                    📚 الكتب المستعادة: <strong>{restoreResult.restoredBooks}</strong>
                  </span>
                )}
                {restoreResult.restoredCategories !== undefined && (
                  <span className="bg-white/80 dark:bg-slate-900/80 px-2.5 py-1 rounded-lg border border-blue-200 dark:border-blue-800">
                    🏷️ التصنيفات: <strong>{restoreResult.restoredCategories}</strong>
                  </span>
                )}
                {restoreResult.restoredLoans !== undefined && (
                  <span className="bg-white/80 dark:bg-slate-900/80 px-2.5 py-1 rounded-lg border border-blue-200 dark:border-blue-800">
                    📖 سجلات الإعارة: <strong>{restoreResult.restoredLoans}</strong>
                  </span>
                )}
                {restoreResult.restoredPatrons !== undefined && (
                  <span className="bg-white/80 dark:bg-slate-900/80 px-2.5 py-1 rounded-lg border border-blue-200 dark:border-blue-800">
                    👥 حسابات المستعيرين: <strong>{restoreResult.restoredPatrons}</strong>
                  </span>
                )}
              </div>
            </div>
          )}

          {/* 4 Main Action Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* 1. Export JSON File */}
            <div className="bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/80 rounded-2xl p-4 space-y-3 flex flex-col justify-between">
              <div className="space-y-1.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-xs">
                  <Download className="w-4 h-4" />
                </div>
                <h4 className="text-xs font-bold text-emerald-950 dark:text-emerald-200">تنزيل كملف (JSON)</h4>
                <p className="text-[11px] text-emerald-800 dark:text-emerald-300/90 leading-relaxed">
                  تنزيل ملف كامل لقاعدة البيانات وحفظه على جهازك الشخصي.
                </p>
              </div>

              <div className="space-y-1.5 pt-2">
                <button
                  type="button"
                  disabled={isExportingBackup}
                  onClick={handleDownloadBackup}
                  className="w-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold py-2 rounded-xl transition flex items-center justify-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-50"
                >
                  {isExportingBackup ? (
                    <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                  ) : (
                    <Download className="w-3.5 h-3.5" />
                  )}
                  <span>{isExportingBackup ? 'جارٍ التصدير...' : 'تنزيل ملف JSON'}</span>
                </button>
                <button
                  type="button"
                  disabled={isExportingBackup}
                  onClick={handleOpenBackupInspector}
                  className="w-full text-center text-[10px] text-emerald-700 dark:text-emerald-400 hover:text-emerald-900 dark:hover:text-emerald-200 underline font-medium py-0.5 cursor-pointer disabled:opacity-50"
                >
                  أو عرض ونسخ محتوى النسخة مباشرة ↗
                </button>
              </div>
            </div>

            {/* 2. Copy JSON directly to clipboard */}
            <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-2xl p-4 space-y-3 flex flex-col justify-between">
              <div className="space-y-1.5">
                <div className="w-9 h-9 rounded-xl bg-slate-800 dark:bg-slate-700 text-white flex items-center justify-center shadow-xs">
                  <Copy className="w-4 h-4" />
                </div>
                <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100">نسخ كود النسخة (JSON)</h4>
                <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                  نسخ محتوى النسخة الشاملة مباشرة للحافظة للصقها في أي ملف دون قيود التحميل.
                </p>
              </div>

              <button
                type="button"
                disabled={isExportingBackup}
                onClick={handleCopyBackupToClipboard}
                className="w-full bg-slate-800 dark:bg-slate-700 hover:bg-slate-900 dark:hover:bg-slate-600 text-white text-xs font-bold py-2 rounded-xl transition flex items-center justify-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-50"
              >
                {copiedBackupJson ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedBackupJson ? 'تم النسخ للحافظة ✓' : 'نسخ كود JSON بالكامل'}</span>
              </button>
            </div>

            {/* 3. Export Catalog to Excel/CSV */}
            <div className="bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/80 rounded-2xl p-4 space-y-3 flex flex-col justify-between">
              <div className="space-y-1.5">
                <div className="w-9 h-9 rounded-xl bg-amber-600 text-white flex items-center justify-center shadow-xs">
                  <Table className="w-4 h-4" />
                </div>
                <h4 className="text-xs font-bold text-amber-950 dark:text-amber-200">فهرس الكتب (CSV/Excel)</h4>
                <p className="text-[11px] text-amber-800 dark:text-amber-300/90 leading-relaxed">
                  ملف إكسل عربي متوافق يحتوي على جميع الكتب وأرقام الرفوف والنسخ.
                </p>
              </div>

              <button
                type="button"
                onClick={handleExportCatalogCSV}
                className="w-full bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold py-2 rounded-xl transition flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
              >
                <Table className="w-3.5 h-3.5" />
                <span>تصدير ملف CSV</span>
              </button>
            </div>

            {/* 4. Restore from JSON */}
            <div className="bg-blue-50/70 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-800/80 rounded-2xl p-4 space-y-3 flex flex-col justify-between">
              <div className="space-y-1.5">
                <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-xs">
                  <Upload className="w-4 h-4" />
                </div>
                <h4 className="text-xs font-bold text-blue-950 dark:text-blue-200">استعادة من ملف JSON</h4>
                <p className="text-[11px] text-blue-800 dark:text-blue-300/90 leading-relaxed">
                  ارفع ملف JSON تم تصديره سابقاً لإعادة الكتب والطلاب وسجلات الإعارة.
                </p>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleRestoreFileSelected}
                className="hidden"
              />

              <button
                type="button"
                disabled={isRestoring}
                onClick={() => fileInputRef.current?.click()}
                className="w-full bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold py-2 rounded-xl transition flex items-center justify-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-50"
              >
                {isRestoring ? (
                  <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                ) : (
                  <Upload className="w-3.5 h-3.5" />
                )}
                <span>{isRestoring ? 'جاري الاستعادة...' : 'رفع ملف واستعادة'}</span>
              </button>
            </div>
          </div>

          {/* Discord Bot & Multi-Channel Reliability Card (SUPER ADMIN ONLY) */}
          {currentUser?.role === 'admin' && (
            <div
              id="card-settings-discord-bot"
              className="bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800/80 rounded-3xl p-5 sm:p-6 space-y-5 shadow-2xs"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-indigo-100 dark:border-indigo-900/70 pb-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shadow-xs shrink-0">
                    <Bot className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-indigo-950 dark:text-indigo-100 flex items-center gap-2 flex-wrap">
                      <span>بوت ديسكورد الرسمي لمكتبة الفيصل (Discord Bot)</span>
                      <span className="text-[10px] bg-indigo-200/90 dark:bg-indigo-900 text-indigo-900 dark:text-indigo-200 font-bold px-2 py-0.5 rounded-full">
                        خاص بالمشرف العام حصراً
                      </span>
                    </h4>
                    <p className="text-xs text-indigo-800/80 dark:text-indigo-300/80 mt-0.5">
                      ربط البوت مع بقائه متصلاً (Online) بشكل دائم لإنشاء تصنيف «📁 مكتبة الفيصل» مع 9 قنوات متخصصة وتوجيه كل حركة لقناتها تلقائياً.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    className={`inline-flex items-center gap-1.5 text-[11px] font-bold px-3 py-1 rounded-full border ${
                      discordGatewayStatus?.connected
                        ? 'bg-emerald-100/90 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800'
                        : discordGatewayStatus?.state === 'connecting' || discordGatewayStatus?.state === 'reconnecting'
                        ? 'bg-blue-100/90 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 border-blue-300 dark:border-blue-800'
                        : discordGatewayStatus?.state === 'error'
                        ? 'bg-rose-100/90 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300 border-rose-300 dark:border-rose-800'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full ${
                        discordGatewayStatus?.connected
                          ? 'bg-emerald-500 animate-pulse'
                          : discordGatewayStatus?.state === 'connecting' || discordGatewayStatus?.state === 'reconnecting'
                          ? 'bg-blue-500 animate-pulse'
                          : discordGatewayStatus?.state === 'error'
                          ? 'bg-rose-500'
                          : 'bg-slate-400'
                      }`}
                    />
                    {discordGatewayStatus?.connected
                      ? `متصل الآن (Online)${discordGatewayStatus.latencyMs ? ` • ${discordGatewayStatus.latencyMs}ms` : ''}`
                      : discordGatewayStatus?.state === 'connecting' || discordGatewayStatus?.state === 'reconnecting'
                      ? 'جارٍ الاتصال بديسكورد...'
                      : discordGatewayStatus?.state === 'error'
                      ? 'خطأ في اتصال البوت'
                      : 'غير متصل بالبوابة'}
                  </span>
                  <span
                    className={`text-[11px] font-bold px-3 py-1 rounded-full border ${
                      discordCategoryId && discordChannelLoans
                        ? 'bg-emerald-100/90 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-800'
                        : 'bg-amber-100/90 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-800'
                    }`}
                  >
                    {discordCategoryId && discordChannelLoans
                      ? '✓ القنوات مهيأة'
                      : 'بانتظار التهيئة'}
                  </span>
                </div>
              </div>

              {discordGatewayStatus?.state === 'error' && discordGatewayStatus?.lastError && (
                <div className="p-3 rounded-2xl text-xs font-bold border bg-rose-50 dark:bg-rose-950/50 text-rose-900 dark:text-rose-200 border-rose-300 dark:border-rose-800 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                  <span>{discordGatewayStatus.lastError}</span>
                </div>
              )}

              {discordDispatchMessage && (
                <div
                  className={`p-3.5 rounded-2xl text-xs font-bold border flex items-center gap-2 animate-in fade-in duration-200 ${
                    discordDispatchMessage.type === 'success'
                      ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-200 border-emerald-300 dark:border-emerald-800'
                      : 'bg-rose-50 dark:bg-rose-950/50 text-rose-900 dark:text-rose-200 border-rose-300 dark:border-rose-800'
                  }`}
                >
                  {discordDispatchMessage.type === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                  )}
                  <span>{discordDispatchMessage.text}</span>
                </div>
              )}

              {/* Bot Token & Guild ID Inputs */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">
                    رمز توكن البوت (Discord Bot Token) *
                  </label>
                  <div className="relative">
                    <input
                      type={showBotToken ? 'text' : 'password'}
                      dir="ltr"
                      value={discordBotToken}
                      onChange={(e) => setDiscordBotToken(e.target.value)}
                      placeholder="MTI3ODk0..."
                      className="w-full bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-800 rounded-xl px-3 py-2 pe-10 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 font-mono outline-none focus:ring-2 focus:ring-indigo-500 shadow-2xs"
                    />
                    <button
                      type="button"
                      onClick={() => setShowBotToken(!showBotToken)}
                      className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition cursor-pointer"
                      title={showBotToken ? 'إخفاء التوكن' : 'إظهار التوكن'}
                    >
                      {showBotToken ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400">
                    * استخرج التوكن من بوابة مطوري ديسكورد (Discord Developer Portal ➔ Applications ➔ Bot ➔ Reset/Copy Token).
                  </p>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">
                    معرف السيرفر المستهدف (Server / Guild ID) *
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={discordGuildId}
                    onChange={(e) => setDiscordGuildId(e.target.value)}
                    placeholder="مثال: 123456789012345678"
                    className="w-full bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-800 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 font-mono outline-none focus:ring-2 focus:ring-indigo-500 shadow-2xs"
                  />
                  <p className="text-[10px] text-slate-500 dark:text-slate-400">
                    * فعّل Developer Mode في ديسكورد ثم اضغط بزر الفأرة الأيمن على السيرفر واختر Copy Server ID.
                  </p>
                </div>
              </div>

              {/* Bot Control Buttons */}
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  id="btn-setup-discord-bot"
                  disabled={isSettingUpDiscordBot}
                  onClick={handleSetupDiscordBot}
                  className="bg-indigo-600 hover:bg-indigo-700 active:scale-95 text-white text-xs font-bold px-4 py-2.5 rounded-xl transition flex items-center gap-2 shadow-xs cursor-pointer disabled:opacity-50"
                >
                  {isSettingUpDiscordBot ? (
                    <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                  ) : (
                    <FolderTree className="w-4 h-4" />
                  )}
                  <span>
                    {isSettingUpDiscordBot
                      ? 'جارٍ التحقق وتجهيز القنوات في ديسكورد...'
                      : 'التحقق والتهيئة الذكية لقنوات مكتبة الفيصل'}
                  </span>
                </button>

                <button
                  type="button"
                  id="btn-test-discord-backup"
                  disabled={isSendingDiscordBackup || (!discordChannelBackups && !discordWebhookUrl)}
                  onClick={handleSendDiscordBackup}
                  className="bg-slate-800 dark:bg-slate-700 hover:bg-slate-900 dark:hover:bg-slate-600 active:scale-95 text-white text-xs font-bold px-4 py-2.5 rounded-xl transition flex items-center gap-2 shadow-xs cursor-pointer disabled:opacity-50"
                  title="إرسال ملف JSON إحصائي تجريبي إلى قناة النسخ الاحتياطي"
                >
                  {isSendingDiscordBackup ? (
                    <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                  <span>{isSendingDiscordBackup ? 'جارٍ الإرسال...' : 'إرسال نسخة احتياطية تجريبية'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleSaveSettings}
                  disabled={saving}
                  className="bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 text-xs font-bold px-3.5 py-2.5 rounded-xl transition cursor-pointer"
                >
                  حفظ البيانات
                </button>
                <button
                  type="button"
                  onClick={fetchDiscordGatewayStatus}
                  disabled={isRefreshingDiscordStatus}
                  className="bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-300 dark:border-slate-700 text-xs font-bold px-3.5 py-2.5 rounded-xl transition flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Repeat className={`w-3.5 h-3.5 ${isRefreshingDiscordStatus ? 'animate-spin' : ''}`} />
                  <span>تحديث حالة الاتصال</span>
                </button>
              </div>

              {/* Channels Status Grid under 'مكتبة الفيصل' Category */}
              <div className="bg-white/90 dark:bg-slate-900/90 border border-indigo-100 dark:border-indigo-900/80 rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                    <FolderTree className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                    <span>حالة تصنيف «📁 مكتبة الفيصل» وقنوات السجلات في السيرفر (9 قنوات متخصصة):</span>
                  </span>
                  {discordCategoryId && (
                    <span className="text-[10px] font-mono text-slate-400 dark:text-slate-500">
                      معرف التصنيف: {discordCategoryId}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {[
                    { name: 'سجلات-الإعارة', val: discordChannelLoans, desc: 'الإعارة الفورية والتداول' },
                    { name: 'طلبات-الاستعارة', val: discordChannelRequests, desc: 'طلبات الطلاب والاعتماد/الرفض' },
                    { name: 'الإرجاع-والتمديد', val: discordChannelReturns, desc: 'الإرجاع والتمديد والتأخير' },
                    { name: 'سجلات-الكتب', val: discordChannelBooks, desc: 'إضافة وتعديل وحذف واستيراد الكتب' },
                    { name: 'الأقسام-والتصنيفات', val: discordChannelCategories, desc: 'إدارة التصنيفات والأقسام' },
                    { name: 'سجلات-المستعيرين', val: discordChannelPatrons, desc: 'حسابات الطلاب والمعلمين والإداريين' },
                    { name: 'الأمان-وتسجيل-الدخول', val: discordChannelSecurity, desc: 'تسجيل الدخول وكلمات المرور والكيوسك' },
                    { name: 'إعدادات-النظام', val: discordChannelSystem, desc: 'الإعدادات والقواعد واستعادة النسخ' },
                    { name: 'النسخ-الاحتياطي', val: discordChannelBackups, desc: 'ملفات النسخ الاحتياطي وتقاريرها' },
                  ].map((ch) => (
                    <div
                      key={ch.name}
                      className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/60 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <Hash className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                          <span className="font-bold text-slate-800 dark:text-slate-200 truncate">{ch.name}</span>
                        </div>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate mt-0.5">{ch.desc}</p>
                      </div>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                          ch.val
                            ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                            : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {ch.val ? '✓ متصلة' : 'بانتظار الربط'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Toggles & Multi-Timezone Auto Backup Schedules */}
              <div className="space-y-4 pt-1">
                <div className="bg-white dark:bg-slate-900 border border-indigo-100 dark:border-indigo-900/80 rounded-2xl p-3.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200">التوجيه اللحظي للسجلات (Live Logs)</span>
                    <input
                      type="checkbox"
                      checked={discordSendLogs === 'true'}
                      onChange={(e) => setDiscordSendLogs(e.target.checked ? 'true' : 'false')}
                      className="w-4 h-4 text-indigo-600 rounded cursor-pointer"
                    />
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                    توجيه فوري لكل عملية (إعارات، طلبات، إرجاع، كتب، تصنيفات، مستعيرين، أمان، إعدادات) إلى قناتها المخصصة في ديسكورد.
                  </p>
                </div>

                <div className="bg-white dark:bg-slate-900 border border-indigo-100 dark:border-indigo-900/80 rounded-2xl p-4 space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <input
                        id="toggle-auto-backup"
                        type="checkbox"
                        checked={discordDailyBackupEnabled === 'true'}
                        onChange={(e) => setDiscordDailyBackupEnabled(e.target.checked ? 'true' : 'false')}
                        className="w-4 h-4 text-indigo-600 rounded cursor-pointer"
                      />
                      <label htmlFor="toggle-auto-backup" className="text-xs font-bold text-slate-800 dark:text-slate-200 cursor-pointer">
                        النسخ الاحتياطي التلقائي المجدول
                      </label>
                    </div>

                    <button
                      type="button"
                      onClick={openNewScheduleEditor}
                      className="bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold px-3 py-1.5 rounded-xl transition flex items-center gap-1.5 cursor-pointer shadow-2xs"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>إنشاء وقت جديد</span>
                    </button>
                  </div>

                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                    يمكنك إنشاء وقت أو أكثر للنسخ الاحتياطي التلقائي مع تسمية كل موعد واختيار القارة والمنطقة الزمنية ليتم إرسال النسخة تلقائياً إلى قناة #النسخ-الاحتياطي في ديسكورد.
                  </p>

                  {scheduleStatusMsg && (
                    <div className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-[11px] font-semibold text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <span>{scheduleStatusMsg}</span>
                    </div>
                  )}

                  {schedFormError && !isScheduleEditorOpen && (
                    <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-[11px] font-semibold text-rose-800 dark:text-rose-200 flex items-center gap-2">
                      <AlertCircle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0" />
                      <span>{schedFormError}</span>
                    </div>
                  )}

                  {/* Configured Schedules List */}
                  {backupSchedules.length === 0 ? (
                    <div className="bg-slate-50 dark:bg-slate-800/50 border border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-4 text-center space-y-2">
                      <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                        لم تقم بإنشاء أي مواعيد مخصصة للنسخ التلقائي بعد.
                      </p>
                      <button
                        type="button"
                        onClick={openNewScheduleEditor}
                        className="inline-flex items-center gap-1.5 text-[11px] font-bold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 border border-indigo-200 dark:border-indigo-800 px-3 py-1.5 rounded-lg transition cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>أضف أول موعد الآن</span>
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      {backupSchedules.map((sched) => (
                        <div
                          key={sched.id}
                          className={`rounded-xl p-3 border transition flex items-start justify-between gap-2.5 ${
                            sched.enabled
                              ? 'bg-slate-50 dark:bg-slate-800/70 border-indigo-200 dark:border-indigo-800/80'
                              : 'bg-slate-100/60 dark:bg-slate-800/30 border-slate-200 dark:border-slate-700 opacity-70'
                          }`}
                        >
                          <div className="space-y-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                                {sched.name}
                              </span>
                              <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-md bg-indigo-100 dark:bg-indigo-950/70 text-indigo-800 dark:text-indigo-200">
                                {formatTime24ToArabic12(sched.time)} ({sched.time})
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-600 dark:text-slate-300 flex items-center gap-1 truncate">
                              <Globe className="w-3 h-3 text-indigo-500 shrink-0" />
                              <span className="truncate">
                                {getContinentLabelAr(sched.continent)} · {getTimezoneDisplayLabel(sched.timezone)}
                              </span>
                            </p>
                            <p className="text-[10px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
                              <Clock className="w-3 h-3 shrink-0" />
                              <span>الوقت الآن هناك: {formatLiveClockInTimezone(sched.timezone)}</span>
                            </p>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <input
                              type="checkbox"
                              checked={sched.enabled}
                              onChange={() => handleToggleScheduleItem(sched.id)}
                              disabled={isSavingSchedule}
                              title={sched.enabled ? 'تعطيل هذا الموعد مؤقتاً' : 'تفعيل هذا الموعد'}
                              className="w-4 h-4 text-indigo-600 rounded cursor-pointer me-1"
                            />
                            <button
                              type="button"
                              onClick={() => openEditScheduleEditor(sched)}
                              disabled={isSavingSchedule}
                              className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 rounded-lg transition cursor-pointer"
                              title="تعديل الموعد"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteScheduleItem(sched.id)}
                              disabled={isSavingSchedule}
                              className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition cursor-pointer"
                              title="حذف الموعد"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Create / Edit Schedule Panel */}
                  {isScheduleEditorOpen && (
                    <div className="bg-indigo-50/60 dark:bg-slate-800/80 border border-indigo-200 dark:border-indigo-800 rounded-2xl p-4 space-y-3.5 animate-in fade-in duration-150">
                      <div className="flex items-center justify-between border-b border-indigo-200/70 dark:border-slate-700 pb-2">
                        <h4 className="text-xs font-bold text-indigo-950 dark:text-indigo-200 flex items-center gap-1.5">
                          <Clock className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                          <span>{editingScheduleId ? 'تعديل موعد النسخ التلقائي' : 'إنشاء وقت جديد للنسخ التلقائي'}</span>
                        </h4>
                        <button
                          type="button"
                          onClick={() => {
                            setIsScheduleEditorOpen(false);
                            setEditingScheduleId(null);
                            setSchedFormError(null);
                          }}
                          className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 p-1 rounded-lg cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>

                      {schedFormError && (
                        <div className="p-2.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-[11px] font-semibold text-rose-800 dark:text-rose-200 flex items-center gap-2">
                          <AlertCircle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0" />
                          <span>{schedFormError}</span>
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                            اسم الموعد *
                          </label>
                          <input
                            type="text"
                            value={schedNameInput}
                            onChange={(e) => setSchedNameInput(e.target.value)}
                            placeholder="مثال: نسخة نهاية الدوام، نسخة منتصف الليل..."
                            maxLength={80}
                            className="w-full bg-white dark:bg-slate-900 border border-indigo-200 dark:border-slate-600 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 outline-none focus:ring-2 focus:ring-indigo-500"
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                            وقت التنفيذ اليومي *
                          </label>
                          <input
                            type="time"
                            dir="ltr"
                            value={schedTimeInput}
                            onChange={(e) => setSchedTimeInput(e.target.value)}
                            className="w-full bg-white dark:bg-slate-900 border border-indigo-200 dark:border-slate-600 rounded-xl px-3 py-2 text-xs font-mono font-bold text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-indigo-500"
                          />
                        </div>
                      </div>

                      {/* Search Box for Continent / Timezone */}
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                          بحث سريع عن المدينة أو الدولة أو المنطقة الزمنية
                        </label>
                        <div className="relative">
                          <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            type="text"
                            value={schedTimezoneSearch}
                            onChange={(e) => handleTimezoneSearchChange(e.target.value)}
                            placeholder="ابحث بالعربي أو الإنجليزي: الرياض، دبي، القاهرة، لندن، Riyadh، London، GMT+3..."
                            className="w-full bg-white dark:bg-slate-900 border border-indigo-200 dark:border-slate-600 rounded-xl ps-9 pe-8 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 outline-none focus:ring-2 focus:ring-indigo-500"
                          />
                          {schedTimezoneSearch && (
                            <button
                              type="button"
                              onClick={() => handleTimezoneSearchChange('')}
                              className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 absolute left-2.5 top-1/2 -translate-y-1/2 cursor-pointer"
                              title="مسح البحث"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Step 1: Continent -> Step 2: Timezone */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                            1. اختر القارة
                          </label>
                          <select
                            value={schedContinentInput}
                            onChange={(e) => handleContinentSelectChange(e.target.value)}
                            className="w-full bg-white dark:bg-slate-900 border border-indigo-200 dark:border-slate-600 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
                          >
                            <option value="all">جميع القارات</option>
                            {availableContinents.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.labelAr} ({c.labelEn})
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                            2. اختر المنطقة الزمنية ({filteredTimezones.length})
                          </label>
                          {filteredTimezones.length > 0 ? (
                            <select
                              value={
                                filteredTimezones.some((z) => z.timezone === schedTimezoneInput)
                                  ? schedTimezoneInput
                                  : filteredTimezones[0].timezone
                              }
                              onChange={(e) => setSchedTimezoneInput(e.target.value)}
                              className="w-full bg-white dark:bg-slate-900 border border-indigo-200 dark:border-slate-600 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100 outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
                            >
                              {filteredTimezones.map((tz) => (
                                <option key={tz.timezone} value={tz.timezone}>
                                  {tz.labelAr !== tz.cityLabelEn
                                    ? `${tz.labelAr} — ${tz.timezone} (${tz.offsetLabel})`
                                    : `${tz.cityLabelEn} — ${tz.timezone} (${tz.offsetLabel})`}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <div className="bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 rounded-xl px-3 py-2 text-[11px] text-amber-800 dark:text-amber-200 flex items-center justify-between gap-2">
                              <span>لا توجد نتائج في هذه القارة</span>
                              <button
                                type="button"
                                onClick={() => handleContinentSelectChange('all')}
                                className="text-indigo-600 dark:text-indigo-400 font-bold underline cursor-pointer shrink-0"
                              >
                                بحث في كل القارات
                              </button>
                            </div>
                          )}
                        </div>
                      </div>

                      {schedTimezoneInput && (
                        <div className="bg-white/90 dark:bg-slate-900/90 border border-indigo-100 dark:border-slate-700 rounded-xl px-3 py-2 text-[11px] text-slate-700 dark:text-slate-200 flex flex-wrap items-center justify-between gap-2">
                          <span className="flex items-center gap-1.5">
                            <Globe className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                            <span>
                              المحدد: <strong>{getTimezoneDisplayLabel(schedTimezoneInput)}</strong>
                            </span>
                          </span>
                          <span className="font-semibold text-indigo-700 dark:text-indigo-300">
                            الوقت الآن هناك: {formatLiveClockInTimezone(schedTimezoneInput)}
                          </span>
                        </div>
                      )}

                      <div className="flex items-center justify-end gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setIsScheduleEditorOpen(false);
                            setEditingScheduleId(null);
                            setSchedFormError(null);
                          }}
                          className="bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-600 text-xs font-bold px-3.5 py-2 rounded-xl transition cursor-pointer"
                        >
                          إلغاء
                        </button>
                        <button
                          type="button"
                          onClick={handleSaveScheduleItem}
                          disabled={isSavingSchedule || filteredTimezones.length === 0}
                          className="bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold px-4 py-2 rounded-xl transition flex items-center gap-1.5 cursor-pointer shadow-xs"
                        >
                          <Save className="w-3.5 h-3.5" />
                          <span>{isSavingSchedule ? 'جاري الحفظ...' : editingScheduleId ? 'حفظ التعديل' : 'إضافة وحفظ الموعد'}</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Database Health & Integrity Check */}
          <div className="bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-2xl p-4 sm:p-5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <FileCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <div>
                  <strong className="text-xs text-slate-800 dark:text-slate-200 block">فحص سلامة وتناسق بيانات النظام (Integrity Health Check)</strong>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    التحقق التلقائي من عدم وجود كتب مفقودة الباركود أو إعارات معلقة لسجلات قديمة.
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={handleRunHealthCheck}
                  disabled={isCheckingHealth}
                  className="text-xs font-bold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-700 px-3.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 transition cursor-pointer shrink-0 shadow-2xs"
                >
                  {isCheckingHealth ? 'جارٍ الفحص...' : 'تشغيل فحص السلامة الآن'}
                </button>
                <button
                  type="button"
                  onClick={handleOpenBackupInspector}
                  className="text-xs font-bold text-emerald-800 dark:text-emerald-300 bg-emerald-100 dark:bg-emerald-950/60 hover:bg-emerald-200 dark:hover:bg-emerald-950 px-3.5 py-1.5 rounded-xl border border-emerald-300 dark:border-emerald-800 transition cursor-pointer shrink-0"
                >
                  عرض سجلات الإعارة في النسخة ↗
                </button>
              </div>
            </div>

            {healthCheckData && (
              <div className="bg-white dark:bg-slate-900 rounded-xl p-3 border border-slate-200 dark:border-slate-700 text-xs space-y-2 animate-in fade-in">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className={`w-2.5 h-2.5 rounded-full ${healthCheckData.healthy ? 'bg-emerald-500' : 'bg-amber-500'}`}></span>
                    <strong className="text-slate-800 dark:text-slate-200">{healthCheckData.status_text}</strong>
                  </div>
                  <span className="text-[10px] text-slate-400 dark:text-slate-500 font-mono">
                    آخر فحص: {new Date(healthCheckData.checked_at).toLocaleTimeString('ar-SA')}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 border-t border-slate-100 dark:border-slate-800 text-[11px]">
                  <div className="p-2 bg-slate-50 dark:bg-slate-800 rounded-lg">
                    <span className="text-slate-400 dark:text-slate-500 block text-[10px]">الكتب المفهرسة:</span>
                    <strong className="text-slate-800 dark:text-slate-200">{healthCheckData.counts.books}</strong>
                  </div>
                  <div className="p-2 bg-slate-50 dark:bg-slate-800 rounded-lg">
                    <span className="text-slate-400 dark:text-slate-500 block text-[10px]">المستعيرون:</span>
                    <strong className="text-slate-800 dark:text-slate-200">{healthCheckData.counts.patrons}</strong>
                  </div>
                  <div className="p-2 bg-slate-50 dark:bg-slate-800 rounded-lg">
                    <span className="text-slate-400 dark:text-slate-500 block text-[10px]">الإعارات النشطة:</span>
                    <strong className="text-emerald-700 dark:text-emerald-400">{healthCheckData.counts.active_loans}</strong>
                  </div>
                  <div className="p-2 bg-slate-50 dark:bg-slate-800 rounded-lg">
                    <span className="text-slate-400 dark:text-slate-500 block text-[10px]">حالة قاعدة البيانات:</span>
                    <strong className="text-blue-700 dark:text-blue-400">{healthCheckData.database.connected ? 'متصلة (MySQL)' : 'تخزين محلي آمن'}</strong>
                  </div>
                </div>

                {healthCheckData.issues.length > 0 && (
                  <div className="p-2.5 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-lg space-y-1">
                    <strong className="text-[11px] text-amber-900 dark:text-amber-300 block">الملاحظات المكتشفة:</strong>
                    <ul className="list-disc list-inside text-[10px] text-amber-800 dark:text-amber-300/90 space-y-0.5">
                      {healthCheckData.issues.map((issue: string, idx: number) => (
                        <li key={idx}>{issue}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* BACKUP INSPECTOR MODAL */}
      {showBackupModal && backupDataPreview && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 dark:bg-slate-950/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-5 animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl max-w-4xl w-full max-h-[92dvh] shadow-2xl flex flex-col border border-slate-200 dark:border-slate-800 overflow-hidden animate-in slide-in-from-bottom sm:slide-in-from-bottom-0 sm:zoom-in-95 duration-200">
            <div className="sm:hidden flex justify-center pt-2.5 pb-1 bg-slate-50 dark:bg-slate-800/70 shrink-0">
              <span className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-600" />
            </div>
            {/* Modal Header */}
            <div className="px-4 py-3.5 sm:p-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-800/70 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-xs shrink-0">
                  <Database className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                    فاحص ومعاين النسخة الاحتياطية الشاملة
                  </h3>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 block truncate">
                    تاريخ التصدير: {new Date(backupDataPreview.export_date || Date.now()).toLocaleString('ar-SA')} • المصدر: {backupDataPreview.exported_by || 'مشرف المكتبة'}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowBackupModal(false)}
                className="w-10 h-10 sm:w-8 sm:h-8 rounded-full sm:rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center justify-center transition cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Quick Stat Badges */}
            <div className="bg-white dark:bg-slate-900 border-b border-slate-100 dark:border-slate-800 px-4 sm:px-5 py-2.5 sm:py-3 flex flex-nowrap sm:flex-wrap items-center gap-2 overflow-x-auto scrollbar-none touch-pan-x shrink-0">
              <span className="text-xs font-bold bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 border border-blue-200 dark:border-blue-800 px-3 py-1 rounded-xl shrink-0">
                📖 سجلات الإعارة: <strong>{backupDataPreview.loans?.length || 0}</strong>
              </span>
              <span className="text-xs font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 px-3 py-1 rounded-xl shrink-0">
                👥 حسابات المستعيرين: <strong>{backupDataPreview.patrons?.length || backupDataPreview.users?.length || 0}</strong>
              </span>
              <span className="text-xs font-bold bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 px-3 py-1 rounded-xl shrink-0">
                📚 الكتب المشمولة: <strong>{backupDataPreview.books?.length || 0}</strong>
              </span>
              <span className="text-xs font-bold bg-purple-50 dark:bg-purple-950/60 text-purple-800 dark:text-purple-300 border border-purple-200 dark:border-purple-800 px-3 py-1 rounded-xl shrink-0">
                📨 الطلبات: <strong>{backupDataPreview.requests?.length || 0}</strong>
              </span>
            </div>

            {/* Sub-Tabs Selector inside Modal */}
            <div className="bg-slate-50/80 dark:bg-slate-800/40 px-4 sm:px-5 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center gap-1.5 overflow-x-auto scrollbar-none touch-pan-x text-xs shrink-0">
              <button
                type="button"
                onClick={() => setBackupActiveFilter('loans')}
                className={`px-3 py-1.5 rounded-xl font-bold transition cursor-pointer flex items-center gap-1.5 ${
                  backupActiveFilter === 'loans'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>سجلات الإعارة ({backupDataPreview.loans?.length || 0})</span>
              </button>

              <button
                type="button"
                onClick={() => setBackupActiveFilter('patrons')}
                className={`px-3 py-1.5 rounded-xl font-bold transition cursor-pointer flex items-center gap-1.5 ${
                  backupActiveFilter === 'patrons'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>حسابات المستعيرين ({backupDataPreview.patrons?.length || backupDataPreview.users?.length || 0})</span>
              </button>

              <button
                type="button"
                onClick={() => setBackupActiveFilter('books')}
                className={`px-3 py-1.5 rounded-xl font-bold transition cursor-pointer flex items-center gap-1.5 ${
                  backupActiveFilter === 'books'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Table className="w-3.5 h-3.5" />
                <span>الكتب ({backupDataPreview.books?.length || 0})</span>
              </button>

              <button
                type="button"
                onClick={() => setBackupActiveFilter('json')}
                className={`px-3 py-1.5 rounded-xl font-bold transition cursor-pointer flex items-center gap-1.5 ${
                  backupActiveFilter === 'json'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>كود JSON الخام</span>
              </button>
            </div>

            {/* Modal Body Content */}
            <div className="p-5 overflow-y-auto flex-1 max-h-[55vh] space-y-3">
              {/* 1. LOANS TAB */}
              {backupActiveFilter === 'loans' && (
                <div className="space-y-2.5">
                  <div className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center justify-between pb-1">
                    <span>قائمة الإعارات المشمولة في النسخة الاحتياطية الحالية:</span>
                    <span className="text-slate-500 dark:text-slate-400 font-normal">
                      تتضمن كافة الحسابات المنشأة من مكتب الإعارة
                    </span>
                  </div>

                  {!backupDataPreview.loans || backupDataPreview.loans.length === 0 ? (
                    <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-slate-200 dark:border-slate-700">
                      لا توجد سجلات إعارة حالياً.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {backupDataPreview.loans.map((loan: any) => (
                        <div
                          key={loan.id}
                          className="bg-white dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-2xl p-3.5 shadow-2xs space-y-2 text-xs"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <strong className="text-slate-900 dark:text-slate-100 block font-bold">
                                {loan.book_title || 'كتاب بدون عنوان'}
                              </strong>
                              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                                باركود: {loan.book_barcode || '—'}
                              </span>
                            </div>
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                loan.status === 'active'
                                  ? 'bg-blue-100 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300'
                                  : loan.status === 'returned'
                                  ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                                  : 'bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300'
                              }`}
                            >
                              {loan.status === 'active' ? 'إعارة نشطة' : loan.status === 'returned' ? 'مسترجع' : 'متأخر'}
                            </span>
                          </div>

                          <div className="bg-slate-50 dark:bg-slate-900/70 rounded-xl p-2.5 space-y-1 text-[11px] text-slate-700 dark:text-slate-300">
                            <div className="flex justify-between">
                              <span className="text-slate-500 dark:text-slate-400">المستعير:</span>
                              <strong className="text-blue-900 dark:text-blue-300">
                                {loan.user_name || loan.user_student_id || `مستعير رقم ${loan.user_id}`}
                              </strong>
                            </div>
                            {loan.user_student_id && (
                              <div className="flex justify-between">
                                <span className="text-slate-500 dark:text-slate-400">السجل / المعرف:</span>
                                <span className="font-mono">{loan.user_student_id}</span>
                              </div>
                            )}
                            {loan.user_grade && (
                              <div className="flex justify-between">
                                <span className="text-slate-500 dark:text-slate-400">الصف:</span>
                                <span>{loan.user_grade}</span>
                              </div>
                            )}
                            <div className="flex justify-between border-t border-slate-200 dark:border-slate-700 pt-1">
                              <span className="text-slate-500 dark:text-slate-400">تاريخ الإعارة:</span>
                              <span className="font-mono">{loan.borrow_date || '—'}</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-slate-500 dark:text-slate-400">موعد الاستحقاق:</span>
                              <span className="font-mono text-amber-800 dark:text-amber-400 font-bold">{loan.due_date || '—'}</span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-slate-500 dark:text-slate-400">النمط:</span>
                              <span>{loan.loan_type === 'internal' ? 'داخلية (مطالعة)' : 'خارجية'}</span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* 2. PATRONS TAB */}
              {backupActiveFilter === 'patrons' && (
                <div className="space-y-2.5">
                  <div className="text-xs font-bold text-slate-700 dark:text-slate-300 pb-1">
                    حسابات المستعيرين المحفوظة في النسخة الاحتياطية ({backupDataPreview.patrons?.length || backupDataPreview.users?.length || 0}):
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {(backupDataPreview.patrons || backupDataPreview.users || []).map((p: any) => (
                      <div
                        key={p.id}
                        className="bg-white dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-2xl p-3.5 shadow-2xs space-y-1.5 text-xs"
                      >
                        <div className="flex items-center justify-between">
                          <strong className="text-slate-900 dark:text-slate-100 font-bold text-sm">
                            {p.full_name || p.username}
                          </strong>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200">
                            {p.role === 'teacher' ? 'معلم' : p.role === 'admin' ? 'مشرف عام' : p.role === 'manager' ? 'مسؤول' : 'طالب'}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 space-y-0.5">
                          <p>• اسم المستخدم: <span className="font-mono text-slate-800 dark:text-slate-200 font-bold">@{p.username}</span></p>
                          {p.student_id && <p>• السجل المدني: <span className="font-mono text-slate-700 dark:text-slate-300">{p.student_id}</span></p>}
                          {p.grade_section && <p>• الصف والشعبة: {p.grade_section}</p>}
                          {p.phone && <p>• رقم الجوال: <span className="font-mono">{p.phone}</span></p>}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 3. BOOKS TAB */}
              {backupActiveFilter === 'books' && (
                <div className="space-y-2.5">
                  <div className="text-xs font-bold text-slate-700 dark:text-slate-300 pb-1">
                    عناوين الكتب المشمولة ({backupDataPreview.books?.length || 0}):
                  </div>

                  <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl bg-white dark:bg-slate-800/50 overflow-hidden text-xs">
                    {(backupDataPreview.books || []).slice(0, 50).map((b: any) => (
                      <div key={b.id} className="p-3 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800">
                        <div>
                          <strong className="text-slate-900 dark:text-slate-100 block font-bold">{b.title}</strong>
                          <span className="text-[11px] text-slate-500 dark:text-slate-400">المؤلف: {b.author || '—'} • التصنيف: {b.category_name || 'عام'}</span>
                        </div>
                        <div className="text-left shrink-0 font-mono text-[11px] text-slate-600 dark:text-slate-400">
                          {b.barcode || `ID: ${b.id}`}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 4. RAW JSON TAB */}
              {backupActiveFilter === 'json' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-300">كود النسخة الاحتياطية بصيغة JSON:</span>
                    <button
                      type="button"
                      onClick={handleCopyBackupToClipboard}
                      className="text-xs font-bold bg-slate-800 dark:bg-slate-700 hover:bg-slate-900 dark:hover:bg-slate-600 text-white px-3 py-1 rounded-xl flex items-center gap-1.5 transition cursor-pointer"
                    >
                      {copiedBackupJson ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedBackupJson ? 'تم النسخ ✓' : 'نسخ الكود'}</span>
                    </button>
                  </div>

                  <pre className="bg-slate-900 dark:bg-slate-950 text-emerald-400 p-4 rounded-2xl text-[11px] font-mono overflow-x-auto max-h-96 select-all border border-slate-800">
                    {JSON.stringify(backupDataPreview, null, 2)}
                  </pre>
                </div>
              )}
            </div>

            {/* Modal Footer Actions */}
            <div className="p-4 bg-slate-50 dark:bg-slate-800/70 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shrink-0 safe-bottom">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadBackup}
                  disabled={isExportingBackup}
                  className="flex-1 sm:flex-initial justify-center bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-4 py-2.5 rounded-xl transition flex items-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-50 min-h-[42px] sm:min-h-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>تنزيل ملف JSON</span>
                </button>

                <button
                  type="button"
                  onClick={handleCopyBackupToClipboard}
                  className="flex-1 sm:flex-initial justify-center bg-slate-800 dark:bg-slate-700 hover:bg-slate-900 dark:hover:bg-slate-600 text-white text-xs font-bold px-4 py-2.5 rounded-xl transition flex items-center gap-1.5 shadow-xs cursor-pointer min-h-[42px] sm:min-h-0"
                >
                  {copiedBackupJson ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedBackupJson ? 'تم النسخ للحافظة ✓' : 'نسخ للحافظة'}</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => setShowBackupModal(false)}
                className="text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-700 transition cursor-pointer min-h-[42px] sm:min-h-0"
              >
                إغلاق المعاينة
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
