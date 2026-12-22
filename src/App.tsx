import React, { useState, useEffect, useRef, useCallback, lazy, Suspense } from 'react';
import { StudentPortal } from './components/StudentPortal';
import { OfflineIndicator } from './components/OfflineIndicator';
import { UserAvatar } from './components/UserAvatar';
import { useDarkMode } from './hooks/useDarkMode';

const SupervisorAlertsModule = lazy(() =>
  import('./components/SupervisorAlertsModule').then((m) => ({ default: m.SupervisorAlertsModule }))
);
const BorrowRequestsReviewModule = lazy(() =>
  import('./components/BorrowRequestsReviewModule').then((m) => ({ default: m.BorrowRequestsReviewModule }))
);
const PatronsModule = lazy(() =>
  import('./components/PatronsModule').then((m) => ({ default: m.PatronsModule }))
);
const CatalogingModule = lazy(() =>
  import('./components/CatalogingModule').then((m) => ({ default: m.CatalogingModule }))
);
const CirculationDesk = lazy(() =>
  import('./components/CirculationDesk').then((m) => ({ default: m.CirculationDesk }))
);
const StatsModule = lazy(() =>
  import('./components/StatsModule').then((m) => ({ default: m.StatsModule }))
);
const VpsDashboard = lazy(() =>
  import('./components/VpsDashboard').then((m) => ({ default: m.VpsDashboard }))
);
const AuditLogsModule = lazy(() =>
  import('./components/AuditLogsModule').then((m) => ({ default: m.AuditLogsModule }))
);
const SettingsModule = lazy(() =>
  import('./components/SettingsModule').then((m) => ({ default: m.SettingsModule }))
);
const AuthModal = lazy(() =>
  import('./components/AuthModal').then((m) => ({ default: m.AuthModal }))
);
const SupervisorProfileModal = lazy(() =>
  import('./components/SupervisorProfileModal').then((m) => ({ default: m.SupervisorProfileModal }))
);
const MagazinesPortalPage = lazy(() =>
  import('./components/MagazinesPortalPage').then((m) => ({ default: m.MagazinesPortalPage }))
);
const MagazinesManagerModule = lazy(() =>
  import('./components/MagazinesManagerModule').then((m) => ({ default: m.MagazinesManagerModule }))
);
const QuotesManagerModule = lazy(() =>
  import('./components/QuotesManagerModule').then((m) => ({ default: m.QuotesManagerModule }))
);
import {
  applyCustomSiteTheme,
  loadThemeConfigFromCache,
  parseThemeConfigFromSettings,
  saveThemeConfigToCache,
  SITE_COLORS_EVENT,
  SiteThemeColorsConfig,
} from './utils/themeColors';
import {
  applyCustomTypography,
  loadTypographyConfigFromCache,
  parseTypographyConfigFromSettings,
  saveTypographyConfigToCache,
  SITE_TYPOGRAPHY_EVENT,
  SiteTypographyConfig,
} from './utils/siteTypography';
import { saveCatalogOffline, loadCatalogOffline, clearCatalogOffline } from './utils/offlineCatalogStorage';
import { restoreKioskSession, saveKioskSessionLocally, clearKioskSessionLocally } from './utils/kioskPersistence';
import { getUserRoleLabel } from './utils/userRoles';
import { getStoredAuthHeaders } from './utils/authInterceptor';
import { syncDocumentSeo } from './utils/seoManager';
import { LegalPageKey, parseLegalPagesConfig } from './utils/legalPages';
import { NotFoundPage } from './components/NotFoundPage';
import { LegalPagesModal } from './components/LegalPagesModal';
import {
  Book,
  Category,
  BorrowRecord,
  User,
  DashboardStats,
  DatabaseStatus,
  BorrowRequest,
  SupervisorAlertsResponse,
  SavedBookItem,
  SavedBookListType,
  MagazineQuote,
} from './types';
import {
  BookOpen,
  Bell,
  Inbox,
  Users,
  PlusCircle,
  ArrowLeftRight,
  BarChart3,
  Server,
  LogOut,
  Eye,
  Shield,
  CheckCircle2,
  AlertCircle,
  ChevronLeft,
  Sparkles,
  ClipboardList,
  Settings,
  Lock,
  Sun,
  Moon,
  Newspaper,
  Quote,
} from 'lucide-react';

const normalizePathname = (pathname: string): string => {
  const cleaned = (pathname || '/').replace(/\/+$/, '');
  return cleaned || '/';
};

export default function App() {
  const { isDark, toggleTheme, setTheme } = useDarkMode();
  const [currentPath, setCurrentPath] = useState<string>(() => normalizePathname(window.location.pathname));
  const isMagazinesSubmitRoute = currentPath === '/magazines/submit';
  const isMagazinesRoute = currentPath === '/magazines' || isMagazinesSubmitRoute;
  const isNotFoundRoute = currentPath !== '/' && !isMagazinesRoute;
  const [legalModalPage, setLegalModalPage] = useState<LegalPageKey | null>(null);
  const [themeColorsConfig, setThemeColorsConfig] = useState<SiteThemeColorsConfig>(loadThemeConfigFromCache);
  const [siteTypographyConfig, setSiteTypographyConfig] = useState<SiteTypographyConfig>(loadTypographyConfigFromCache);
  // View mode: student is primary and default
  const [viewMode, setViewMode] = useState<'student' | 'supervisor'>('student');
  const [supervisorTab, setSupervisorTab] = useState<
    'alerts' | 'requests' | 'patrons' | 'cataloging' | 'circulation' | 'magazines' | 'quotes' | 'stats' | 'vps' | 'logs' | 'settings'
  >('alerts');
  const [settingsInitialSubTab, setSettingsInitialSubTab] = useState<'general' | 'magazines'>('general');

  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'register'>('login');
  const pendingRouteAfterAuthRef = useRef<string | null>(null);
  const [isSupervisorProfileOpen, setIsSupervisorProfileOpen] = useState(false);

  // Core Data
  const [books, setBooks] = useState<Book[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [activeLoans, setActiveLoans] = useState<BorrowRecord[]>([]);
  const [patrons, setPatrons] = useState<any[]>([]);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [dbStatus, setDbStatus] = useState<DatabaseStatus | null>(null);

  // Borrow Requests & Alerts
  const [borrowRequests, setBorrowRequests] = useState<BorrowRequest[]>([]);
  const [supervisorAlerts, setSupervisorAlerts] = useState<SupervisorAlertsResponse | null>(null);
  const [studentRequests, setStudentRequests] = useState<BorrowRequest[]>([]);
  const [studentLoans, setStudentLoans] = useState<BorrowRecord[]>([]);
  const [savedBooks, setSavedBooks] = useState<SavedBookItem[]>([]);
  const [studentQuotes, setStudentQuotes] = useState<MagazineQuote[]>([]);
  const [approvedQuotesFeed, setApprovedQuotesFeed] = useState<MagazineQuote[]>([]);
  const [quotesFeedAllowed, setQuotesFeedAllowed] = useState<boolean>(false);
  const [serverQuotesTabAllowed, setServerQuotesTabAllowed] = useState<boolean | null>(null);
  const [isLimitedQuotesPanel, setIsLimitedQuotesPanel] = useState<boolean>(false);
  const [quotesReviewerTitle, setQuotesReviewerTitle] = useState<string>('');

  // Cross-module states
  const [preselectedBook, setPreselectedBook] = useState<Book | null>(null);
  const [loadingInitial, setLoadingInitial] = useState(true);
  const [rawSiteSettings, setRawSiteSettings] = useState<Record<string, any> | null>(null);

  // Check saved session & sync with database state, plus preload offline catalog
  useEffect(() => {
    // 1. Immediately load offline cached catalog if available (works 100% without internet)
    const offlineCatalog = loadCatalogOffline();
    if (offlineCatalog && offlineCatalog.books.length > 0) {
      setBooks(offlineCatalog.books);
      if (offlineCatalog.categories.length > 0) {
        setCategories(offlineCatalog.categories);
      }
      setLoadingInitial(false);
    }

    // 2. Check and restore persistent kiosk session (survives clearing localStorage/cookies!)
    restoreKioskSession().then((kioskResult) => {
      if (kioskResult.user) {
        setCurrentUser(kioskResult.user);
        setViewMode('student');
        return;
      }

      // 3. Otherwise, check standard saved session
      fetch('/api/auth/system-status')
        .then((res) => (res.ok ? res.json() : null))
        .then((status) => {
          if (status && status.totalUsers === 0) {
            localStorage.removeItem('faisal_library_user');
            setCurrentUser(null);
            setViewMode('student');
            return;
          }
          const savedUser = localStorage.getItem('faisal_library_user');
          const savedToken = localStorage.getItem('faisal_library_token');
          if (savedUser) {
            try {
              const u = JSON.parse(savedUser);
              setCurrentUser(u);
              if (u.role === 'admin' || u.role === 'manager' || u.role === 'librarian') {
                setViewMode('supervisor');
              }
              if (savedToken) {
                fetch('/api/auth/me', {
                  cache: 'no-store',
                  headers: { Authorization: `Bearer ${savedToken}` },
                })
                  .then(async (r) => {
                    if (r.status === 401) {
                      localStorage.removeItem('faisal_library_token');
                      localStorage.removeItem('faisal_library_user');
                      setCurrentUser(null);
                      setViewMode('student');
                      return;
                    }
                    if (!r.ok) return;
                    const meData = await r.json().catch(() => null);
                    if (meData?.user) {
                      setCurrentUser(meData.user);
                      localStorage.setItem('faisal_library_user', JSON.stringify(meData.user));
                    }
                    if (meData?.quotesAccess && typeof meData.quotesAccess.canViewTab === 'boolean') {
                      setServerQuotesTabAllowed(meData.quotesAccess.canViewTab);
                    }
                    if (meData?.quotesAccess && typeof meData.quotesAccess.canViewFeed === 'boolean') {
                      setQuotesFeedAllowed(meData.quotesAccess.canViewFeed);
                    }
                    if (meData?.quotesAccess) {
                      const limited = Boolean(meData.quotesAccess.isLimitedQuotesPanel);
                      setIsLimitedQuotesPanel(limited);
                      setQuotesReviewerTitle(String(meData.quotesAccess.reviewerTitle || ''));
                      if (limited) {
                        setSupervisorTab('quotes');
                        setViewMode('supervisor');
                      }
                    }
                  })
                  .catch(() => {});
              }
            } catch (e) {
              console.error(e);
            }
          }
        })
        .catch(() => {
          const savedUser = localStorage.getItem('faisal_library_user');
          if (savedUser) {
            try {
              const u = JSON.parse(savedUser);
              setCurrentUser(u);
            } catch (e) {
              console.error(e);
            }
          }
        });
    });
  }, []);

  const navigateToPath = useCallback((targetPath: string) => {
    const normalized = normalizePathname(targetPath);
    if (normalizePathname(window.location.pathname) !== normalized) {
      window.history.pushState({}, '', normalized);
    }
    setCurrentPath(normalized);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      setCurrentPath(normalizePathname(window.location.pathname));
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Guard: librarian must not have access to settings
  useEffect(() => {
    if (currentUser?.role === 'librarian' && supervisorTab === 'settings') {
      setSupervisorTab('circulation');
    }
  }, [currentUser?.role, supervisorTab]);

  const safeJson = async <T,>(res: Response, fallback: T): Promise<T> => {
    try {
      if (!res.ok) return fallback;
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) return fallback;
      return await res.json();
    } catch {
      return fallback;
    }
  };

  const lastSettingsSignatureRef = useRef<string>('');

  const applySettingsFromServer = useCallback((settingsData: Record<string, any> | null) => {
    if (!settingsData || typeof settingsData !== 'object') return;
    setRawSiteSettings(settingsData);
    const nextSignature = JSON.stringify({
      l: settingsData.theme_colors_light || '',
      d: settingsData.theme_colors_dark || '',
      t: settingsData.site_typography_config || '',
    });
    if (nextSignature === lastSettingsSignatureRef.current) return;
    lastSettingsSignatureRef.current = nextSignature;

    const parsedColors = parseThemeConfigFromSettings(settingsData);
    setThemeColorsConfig(parsedColors);
    saveThemeConfigToCache(parsedColors);

    const parsedTypography = parseTypographyConfigFromSettings(settingsData);
    setSiteTypographyConfig(parsedTypography);
    saveTypographyConfigToCache(parsedTypography);
  }, []);

  const syncSiteSettings = useCallback(async () => {
    try {
      const res = await fetch('/api/settings', { cache: 'no-store' });
      if (!res.ok) return;
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) return;
      const settingsData = await res.json();
      applySettingsFromServer(settingsData);
    } catch {
      // Ignore transient offline errors
    }
  }, [applySettingsFromServer]);

  // Fetch core system data (staff-only endpoints skipped for guests & students)
  const refreshData = async () => {
    const isStaff =
      currentUser?.role === 'admin' ||
      currentUser?.role === 'manager' ||
      currentUser?.role === 'librarian';

    try {
      const [booksRes, catsRes, settingsRes] = await Promise.all([
        fetch('/api/books'),
        fetch('/api/categories'),
        fetch('/api/settings', { cache: 'no-store' }),
      ]);

      const booksData = await safeJson(booksRes, []);
      const catsData = await safeJson(catsRes, []);
      const settingsData = await safeJson<Record<string, any> | null>(settingsRes, null);

      applySettingsFromServer(settingsData);

      if (booksRes.ok && Array.isArray(booksData)) {
        setBooks(booksData);
        saveCatalogOffline(booksData, Array.isArray(catsData) ? catsData : []);
      } else {
        const offlineCatalog = loadCatalogOffline();
        if (offlineCatalog && offlineCatalog.books.length > 0) {
          setBooks(offlineCatalog.books);
        }
      }

      if (catsRes.ok && Array.isArray(catsData)) {
        setCategories(catsData);
      } else {
        const offlineCatalog = loadCatalogOffline();
        if (offlineCatalog && offlineCatalog.categories.length > 0) {
          setCategories(offlineCatalog.categories);
        }
      }

      if (!isStaff) {
        const storedToken = localStorage.getItem('faisal_library_token');
        const isKiosk = Boolean(currentUser?.is_search_only || currentUser?.role === 'search_only');
        if (currentUser && !isKiosk && storedToken) {
          const authHeaders: Record<string, string> = {
            ...getStoredAuthHeaders(),
            authorization: `Bearer ${storedToken}`,
            'x-auth-token': storedToken,
          };
          const [meRes, statsRes] = await Promise.all([
            fetch('/api/auth/me', { headers: authHeaders, cache: 'no-store' }),
            fetch('/api/stats', { cache: 'no-store' }),
          ]);
          const [meData, statsData] = await Promise.all([
            safeJson<any>(meRes, null),
            safeJson(statsRes, null),
          ]);
          if (statsData) setStats(statsData);
          if (meData?.quotesAccess) {
            if (typeof meData.quotesAccess.canViewTab === 'boolean') {
              setServerQuotesTabAllowed(meData.quotesAccess.canViewTab);
            }
            if (typeof meData.quotesAccess.canViewFeed === 'boolean') {
              setQuotesFeedAllowed(meData.quotesAccess.canViewFeed);
            }
            const limited = Boolean(meData.quotesAccess.isLimitedQuotesPanel);
            setIsLimitedQuotesPanel(limited);
            setQuotesReviewerTitle(String(meData.quotesAccess.reviewerTitle || ''));
            if (!limited) {
              setViewMode((prev) => (prev === 'supervisor' ? 'student' : prev));
            }
          }
        }
        return;
      }

      // Fetch staff-only endpoints in parallel
      const storedToken = localStorage.getItem('faisal_library_token');
      const authHeaders: Record<string, string> = {
        ...getStoredAuthHeaders(),
        ...(storedToken ? { authorization: `Bearer ${storedToken}`, 'x-auth-token': storedToken } : {}),
      };
      const [circRes, statsRes, dbRes, patronsRes, alertsRes, reqRes, meRes] = await Promise.all([
        fetch('/api/circulation/active', { cache: 'no-store' }),
        fetch('/api/stats'),
        fetch('/api/db-status'),
        fetch('/api/patrons', {
          cache: 'no-store',
          headers: {
            ...authHeaders,
            'x-caller-role': currentUser?.role || '',
          },
        }),
        fetch('/api/supervisor/alerts'),
        fetch('/api/circulation/requests', { cache: 'no-store' }),
        storedToken ? fetch('/api/auth/me', { headers: authHeaders, cache: 'no-store' }) : Promise.resolve(null),
      ]);

      const [circData, statsData, dbData, patronsData, alertsData, reqData, meData] = await Promise.all([
        safeJson(circRes, []),
        safeJson(statsRes, null),
        safeJson(dbRes, null),
        safeJson(patronsRes, []),
        safeJson(alertsRes, null),
        safeJson(reqRes, []),
        meRes ? safeJson<any>(meRes, null) : Promise.resolve(null),
      ]);

      setActiveLoans(Array.isArray(circData) ? circData : []);
      if (statsData) setStats(statsData);
      if (dbData) setDbStatus(dbData);
      setPatrons(Array.isArray(patronsData) ? patronsData : []);
      if (alertsData) setSupervisorAlerts(alertsData);
      setBorrowRequests(Array.isArray(reqData) ? reqData : []);
      if (meData?.user) {
        setCurrentUser(meData.user);
        if (!meData.user.is_search_only && meData.user.role !== 'search_only') {
          localStorage.setItem('faisal_library_user', JSON.stringify(meData.user));
        }
      }
      if (meData?.quotesAccess && typeof meData.quotesAccess.canViewTab === 'boolean') {
        setServerQuotesTabAllowed(meData.quotesAccess.canViewTab);
      }
      if (meData?.quotesAccess && typeof meData.quotesAccess.canViewFeed === 'boolean') {
        setQuotesFeedAllowed(meData.quotesAccess.canViewFeed);
      }
      if (meData?.quotesAccess) {
        setIsLimitedQuotesPanel(Boolean(meData.quotesAccess.isLimitedQuotesPanel));
        setQuotesReviewerTitle(String(meData.quotesAccess.reviewerTitle || ''));
      }
    } catch (err) {
      console.warn('Error fetching data (device might be offline):', err);
      const offlineCatalog = loadCatalogOffline();
      if (offlineCatalog && offlineCatalog.books.length > 0) {
        setBooks(offlineCatalog.books);
        if (offlineCatalog.categories.length > 0) {
          setCategories(offlineCatalog.categories);
        }
      }
    } finally {
      setLoadingInitial(false);
    }
  };

  // Fetch student specific data (requests, loans, saved books & submitted quotes)
  const refreshStudentData = async () => {
    if (!currentUser) {
      setStudentRequests([]);
      setStudentLoans([]);
      setSavedBooks([]);
      setStudentQuotes([]);
      setApprovedQuotesFeed([]);
      setQuotesFeedAllowed(false);
      setServerQuotesTabAllowed(null);
      setIsLimitedQuotesPanel(false);
      setQuotesReviewerTitle('');
      return;
    }
    const isKiosk = Boolean(currentUser.is_search_only || currentUser.role === 'search_only');
    const storedToken = localStorage.getItem('faisal_library_token');
    const authHeaders: Record<string, string> = {
      ...getStoredAuthHeaders(),
      ...(storedToken ? { authorization: `Bearer ${storedToken}`, 'x-auth-token': storedToken } : {}),
    };
    try {
      const [reqRes, loansRes, savedRes, quotesRes, feedRes] = await Promise.all([
        fetch(`/api/circulation/requests/my/${currentUser.id}`, { cache: 'no-store' }),
        fetch(`/api/circulation/patron/${currentUser.id}`, { cache: 'no-store' }),
        isKiosk ? Promise.resolve(null) : fetch(`/api/user/saved-books/${currentUser.id}`, { cache: 'no-store' }),
        isKiosk || !storedToken
          ? Promise.resolve(null)
          : fetch('/api/magazines/quotes/my', { cache: 'no-store', headers: authHeaders }),
        isKiosk || !storedToken
          ? Promise.resolve(null)
          : fetch('/api/magazines/quotes/feed', { cache: 'no-store', headers: authHeaders }),
      ]);

      const reqData = await safeJson(reqRes, []);
      setStudentRequests(Array.isArray(reqData) ? reqData : []);

      const loansData = await safeJson(loansRes, []);
      setStudentLoans(Array.isArray(loansData) ? loansData : []);

      if (savedRes) {
        const savedData = await safeJson(savedRes, []);
        setSavedBooks(Array.isArray(savedData) ? savedData : []);
      } else {
        setSavedBooks([]);
      }

      if (quotesRes) {
        const quotesPayload = await safeJson<{ quotes?: MagazineQuote[] }>(quotesRes, { quotes: [] });
        setStudentQuotes(Array.isArray(quotesPayload?.quotes) ? quotesPayload.quotes : []);
      } else {
        setStudentQuotes([]);
      }

      if (feedRes) {
        const feedPayload = await safeJson<{ allowed?: boolean; quotes?: MagazineQuote[] }>(feedRes, {
          allowed: false,
          quotes: [],
        });
        setQuotesFeedAllowed(Boolean(feedPayload?.allowed));
        setApprovedQuotesFeed(feedPayload?.allowed && Array.isArray(feedPayload?.quotes) ? feedPayload.quotes : []);
      } else {
        setQuotesFeedAllowed(false);
        setApprovedQuotesFeed([]);
      }
    } catch (err) {
      console.error('Error fetching student data:', err);
    }
  };

  const currentUserId = currentUser?.id ?? 0;
  const currentUserRole = currentUser?.role ?? 'guest';

  useEffect(() => {
    refreshStudentData();
    refreshData();
  }, [currentUserId, currentUserRole]);

  useEffect(() => {
    if (viewMode === 'student' && currentUserId > 0) {
      refreshStudentData();
    }
  }, [viewMode, currentUserId]);

  // Auth Handlers
  const handleLoginSuccess = async (user: User) => {
    setCurrentUser(user);
    if (user.is_search_only || user.role === 'search_only') {
      await saveKioskSessionLocally(user);
      setTheme('light');
      setViewMode('student');
    } else {
      localStorage.setItem('faisal_library_user', JSON.stringify(user));
      if (user.role === 'admin' || user.role === 'manager' || user.role === 'librarian') {
        setIsLimitedQuotesPanel(false);
        if (user.role !== 'admin' && (supervisorTab === 'settings' || supervisorTab === 'vps')) {
          setSupervisorTab('alerts');
        }
        setViewMode('supervisor');
      } else {
        setTheme('light');
        const token = localStorage.getItem('faisal_library_token');
        let openedLimited = false;
        if (token) {
          try {
            const meRes = await fetch('/api/auth/me', {
              cache: 'no-store',
              headers: { Authorization: `Bearer ${token}` },
            });
            if (meRes.ok) {
              const meData = await meRes.json().catch(() => null);
              if (meData?.quotesAccess?.isLimitedQuotesPanel) {
                setIsLimitedQuotesPanel(true);
                setServerQuotesTabAllowed(true);
                setQuotesReviewerTitle(String(meData.quotesAccess.reviewerTitle || ''));
                setSupervisorTab('quotes');
                setViewMode('supervisor');
                openedLimited = true;
              }
            }
          } catch {
            // fallback to student view
          }
        }
        if (!openedLimited) {
          setIsLimitedQuotesPanel(false);
          setViewMode('student');
          setSupervisorTab('alerts');
        }
      }
      if (pendingRouteAfterAuthRef.current) {
        const targetPath = pendingRouteAfterAuthRef.current;
        pendingRouteAfterAuthRef.current = null;
        navigateToPath(targetPath);
      }
    }
  };

  const handleUpdateUser = (updatedUser: User) => {
    setCurrentUser(updatedUser);
    if (!updatedUser.is_search_only && updatedUser.role !== 'search_only') {
      localStorage.setItem('faisal_library_user', JSON.stringify(updatedUser));
    }
  };

  const handleLogout = async () => {
    await clearKioskSessionLocally();
    setCurrentUser(null);
    localStorage.removeItem('faisal_library_user');
    localStorage.removeItem('faisal_library_token');
    setTheme('light');
    setViewMode('student');
    setSupervisorTab('alerts');
    setStudentRequests([]);
    setStudentLoans([]);
    setSavedBooks([]);
    setStudentQuotes([]);
    setIsLimitedQuotesPanel(false);
    setQuotesReviewerTitle('');
    setServerQuotesTabAllowed(null);
    setQuotesFeedAllowed(false);
  };

  // Student Borrow Request submission
  const handleSubmitBorrowRequest = async (
    bookId: number,
    notes?: string,
    phone?: string,
    loanType: 'external' | 'internal' = 'external',
    civilId?: string,
    requestedDays?: number,
    pledgeAccepted: boolean = true
  ): Promise<boolean> => {
    if (!currentUser) {
      setAuthModalMode('login');
      setAuthModalOpen(true);
      return false;
    }

    try {
      const res = await fetch('/api/circulation/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bookId,
          userId: currentUser.id,
          notes,
          phone,
          civilId,
          loan_type: loanType,
          requested_days: requestedDays,
          pledge_accepted: pledgeAccepted,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        alert(data.error || 'فشل إرسال طلب الاستعارة');
        return false;
      }

      if (data.user) {
        setCurrentUser(data.user);
        if (!data.user.is_search_only && data.user.role !== 'search_only') {
          localStorage.setItem('faisal_library_user', JSON.stringify(data.user));
        }
      }

      await Promise.all([refreshData(), refreshStudentData()]);
      return true;
    } catch (err: any) {
      alert(err.message || 'حدث خطأ في الاتصال بالخادم');
      return false;
    }
  };

  // Toggle favorite or read-later saved book for current user
  const handleToggleSavedBook = async (
    bookId: number,
    listType: SavedBookListType
  ): Promise<{ saved: boolean; message?: string } | null> => {
    if (!currentUser) {
      setAuthModalMode('login');
      setAuthModalOpen(true);
      return null;
    }

    if (currentUser.is_search_only || currentUser.role === 'search_only') {
      return null;
    }

    const previous = savedBooks;
    const exists = savedBooks.some((item) => item.book_id === bookId && item.list_type === listType);

    // Optimistic update for snappy feedback
    if (exists) {
      setSavedBooks((prev) => prev.filter((item) => !(item.book_id === bookId && item.list_type === listType)));
    } else {
      setSavedBooks((prev) => [
        {
          id: Date.now(),
          user_id: currentUser.id,
          book_id: bookId,
          list_type: listType,
          created_at: new Date().toISOString(),
        },
        ...prev,
      ]);
    }

    try {
      const res = await fetch('/api/user/saved-books/toggle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: currentUser.id,
          bookId,
          listType,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSavedBooks(previous);
        return null;
      }
      if (Array.isArray(data.items)) {
        setSavedBooks(data.items);
      }
      return { saved: Boolean(data.saved), message: data.message };
    } catch {
      setSavedBooks(previous);
      return null;
    }
  };

  // Helper to get authenticated caller headers for API calls
  const getAuthHeaders = () => {
    if (!currentUser) return {};
    const token = localStorage.getItem('faisal_library_token');
    const headers: Record<string, string> = {
      'x-caller-id': String(currentUser.id || ''),
      'x-caller-name': encodeURIComponent(currentUser.full_name || currentUser.username || ''),
      'x-caller-role': currentUser.role || 'student',
      'x-caller-username': encodeURIComponent(currentUser.username || ''),
    };
    if (token) {
      headers['authorization'] = `Bearer ${token}`;
      headers['x-auth-token'] = token;
    }
    return headers;
  };

  // Supervisor approve request
  const handleApproveBorrowRequest = async (
    requestId: number,
    days?: number,
    loanType?: 'external' | 'internal'
  ): Promise<boolean> => {
    try {
      const res = await fetch(`/api/circulation/requests/${requestId}/approve`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders(),
        },
        body: JSON.stringify({
          processedBy: currentUser?.full_name || 'مشرف المكتبة',
          caller_name: currentUser?.full_name || currentUser?.username,
          caller_role: currentUser?.role,
          caller_id: currentUser?.id,
          days,
          loan_type: loanType,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        alert(data.error || 'فشلت الموافقة على الطلب');
        return false;
      }

      await Promise.all([refreshData(), refreshStudentData()]);
      return true;
    } catch (err: any) {
      alert(err.message || 'حدث خطأ أثناء الموافقة');
      return false;
    }
  };

  // Supervisor reject request
  const handleRejectBorrowRequest = async (requestId: number, reason: string): Promise<boolean> => {
    try {
      const res = await fetch(`/api/circulation/requests/${requestId}/reject`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders(),
        },
        body: JSON.stringify({
          rejectReason: reason,
          processedBy: currentUser?.full_name || 'مشرف المكتبة',
          caller_name: currentUser?.full_name || currentUser?.username,
          caller_role: currentUser?.role,
          caller_id: currentUser?.id,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        alert(data.error || 'فشل تسجيل رفض الطلب');
        return false;
      }

      await Promise.all([refreshData(), refreshStudentData()]);
      return true;
    } catch (err: any) {
      alert(err.message || 'حدث خطأ أثناء الرفض');
      return false;
    }
  };

  // Circulation Handlers (Direct checkout / checkin)
  const handleBorrow = async (
    barcode: string,
    studentIdOrUsername: string,
    days: number,
    patronPhone?: string,
    loanType: 'external' | 'internal' = 'external',
    userId?: number
  ) => {
    try {
      const res = await fetch('/api/circulation/borrow', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders(),
        },
        body: JSON.stringify({
          bookBarcodeOrId: barcode,
          userIdentifier: studentIdOrUsername,
          userId: userId,
          days,
          patronPhone,
          loan_type: loanType,
          overrideLimit: true,
          allowOverdue: true,
          processedBy: currentUser?.full_name || 'مشرف المكتبة',
          caller_name: currentUser?.full_name || currentUser?.username,
          caller_role: currentUser?.role,
          caller_id: currentUser?.id,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        return { success: false, message: data.error || 'فشلت عملية الإعارة' };
      }

      await Promise.all([refreshData(), refreshStudentData()]);
      return { success: true, message: data.message || 'تمت الإعارة بنجاح' };
    } catch (err: any) {
      return { success: false, message: err.message || 'حدث خطأ في الاتصال' };
    }
  };

  const handleReturn = async (recordIdOrBarcode: number | string) => {
    try {
      const res = await fetch('/api/circulation/return', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders(),
        },
        body: JSON.stringify({
          recordIdOrBarcode,
          processedBy: currentUser?.full_name || 'مشرف المكتبة',
          caller_name: currentUser?.full_name || currentUser?.username,
          caller_role: currentUser?.role,
          caller_id: currentUser?.id,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        return { success: false, message: data.error || 'فشلت عملية إرجاع الكتاب' };
      }

      await Promise.all([refreshData(), refreshStudentData()]);
      return { success: true, message: data.message || 'تم استلام الكتاب بنجاح' };
    } catch (err: any) {
      return { success: false, message: err.message || 'حدث خطأ في الاتصال' };
    }
  };

  const handleRenew = async (recordId: number, extraDays: number) => {
    try {
      const res = await fetch('/api/circulation/renew', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders(),
        },
        body: JSON.stringify({
          recordId,
          extraDays,
          processedBy: currentUser?.full_name || 'مشرف المكتبة',
          caller_name: currentUser?.full_name || currentUser?.username,
          caller_role: currentUser?.role,
          caller_id: currentUser?.id,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        return { success: false, message: data.error || 'فشل تجديد الإعارة' };
      }

      await Promise.all([refreshData(), refreshStudentData()]);
      return { success: true, message: data.message || 'تم تجديد الإعارة بنجاح' };
    } catch (err: any) {
      return { success: false, message: err.message || 'حدث خطأ في الاتصال' };
    }
  };

  // Cataloging Handlers (Add, Update, Delete Books)
  const handleAddBook = async (bookData: Partial<Book>) => {
    try {
      const res = await fetch('/api/books', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders(),
        },
        body: JSON.stringify({
          ...bookData,
          caller_name: currentUser?.full_name || currentUser?.username,
          caller_role: currentUser?.role,
          caller_id: currentUser?.id,
        }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'فشل إضافة الكتاب');
      }

      await refreshData();
      return true;
    } catch (err) {
      throw err;
    }
  };

  const handleBulkImportBooks = async (
    booksList: Partial<Book>[],
    onProgress?: (current: number, total: number) => void
  ) => {
    try {
      const CHUNK_SIZE = 80;
      let totalImported = 0;
      const callerHeaders = getAuthHeaders();
      const callerPayload = {
        caller_name: currentUser?.full_name || currentUser?.username,
        caller_role: currentUser?.role,
        caller_id: currentUser?.id,
      };

      if (booksList.length <= CHUNK_SIZE) {
        const res = await fetch('/api/books/bulk-import', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...callerHeaders,
          },
          body: JSON.stringify({ books: booksList, ...callerPayload }),
        });

        const data = await safeJson<{ success?: boolean; count?: number; message?: string; error?: string }>(res, {});
        if (!res.ok) {
          throw new Error(data.error || 'فشل استيراد الكتب');
        }
        totalImported = data.count || booksList.length;
        if (onProgress) onProgress(totalImported, booksList.length);
      } else {
        // Divide large payloads into chunks to guarantee smooth processing regardless of proxy/server limits
        for (let i = 0; i < booksList.length; i += CHUNK_SIZE) {
          const chunk = booksList.slice(i, i + CHUNK_SIZE);
          const res = await fetch('/api/books/bulk-import', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...callerHeaders,
            },
            body: JSON.stringify({ books: chunk, ...callerPayload }),
          });

          const data = await safeJson<{ success?: boolean; count?: number; message?: string; error?: string }>(res, {});
          if (!res.ok) {
            throw new Error(data.error || `فشل استيراد الدفعة (${i + 1} إلى ${Math.min(i + CHUNK_SIZE, booksList.length)})`);
          }
          totalImported += data.count || chunk.length;
          if (onProgress) onProgress(totalImported, booksList.length);
        }
      }

      await refreshData();
      return { success: true, count: totalImported, message: `تم استيراد وفهرسة ${totalImported} كتاب بنجاح في نظام المكتبة.` };
    } catch (err: any) {
      await refreshData().catch(() => {});
      throw err;
    }
  };

  const handleUpdateBook = async (id: number, bookData: Partial<Book>) => {
    try {
      const res = await fetch(`/api/books/${id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders(),
        },
        body: JSON.stringify({
          ...bookData,
          caller_name: currentUser?.full_name || currentUser?.username,
          caller_role: currentUser?.role,
          caller_id: currentUser?.id,
        }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'فشل تعديل الكتاب');
      }

      await refreshData();
      return true;
    } catch (err) {
      throw err;
    }
  };

  const handleDeleteBook = async (id: number) => {
    try {
      const res = await fetch(`/api/books/${id}`, {
        method: 'DELETE',
        headers: {
          ...getAuthHeaders(),
        },
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'فشل حذف الكتاب');
      }

      await refreshData();
      return true;
    } catch (err) {
      throw err;
    }
  };

  const handleClearAllBooks = async () => {
    try {
      const res = await fetch('/api/books/clear-all', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders(),
        },
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'فشل تفريغ الكتب');
      }

      clearCatalogOffline();
      setBooks([]);
      await refreshData();
      return true;
    } catch (err: any) {
      alert(err.message || 'حدث خطأ أثناء تفريغ الكتب');
      return false;
    }
  };

  const handleRecalculateLibrary = async () => {
    try {
      const res = await fetch('/api/library/recalculate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders(),
        },
        body: JSON.stringify({
          caller_name: currentUser?.full_name || currentUser?.username,
          caller_role: currentUser?.role,
          caller_id: currentUser?.id,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return {
          success: false,
          error: data.error || 'تعذر إعادة حساب الأقسام والإحصائيات',
        };
      }
      await refreshData();
      return data;
    } catch (err: any) {
      return {
        success: false,
        error: err?.message || 'حدث خطأ في الاتصال بالخادم أثناء إعادة الحساب',
      };
    }
  };

  const handleSyncBookLocations = async (
    updates?: Array<{ id: number; column_number?: string; shelf_letter?: string; shelf_location?: string }>
  ) => {
    try {
      const res = await fetch('/api/books/sync-locations', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders(),
        },
        body: JSON.stringify({
          updates,
          caller_name: currentUser?.full_name || currentUser?.username,
          caller_role: currentUser?.role,
          caller_id: currentUser?.id,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return {
          success: false,
          error: data.error || 'تعذر مزامنة مواقع الكتب الحالية',
        };
      }
      await refreshData();
      return data;
    } catch (err: any) {
      return {
        success: false,
        error: err?.message || 'حدث خطأ في الاتصال بالخادم أثناء مزامنة المواقع',
      };
    }
  };

  const handleSyncCirculation = async (): Promise<{
    success: boolean;
    message?: string;
    overdueUpdated?: number;
    repairedCopies?: number;
    activeLoansCount?: number;
    pendingRequestsCount?: number;
  }> => {
    try {
      const res = await fetch('/api/circulation/sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders(),
        },
        body: JSON.stringify({
          caller_name: currentUser?.full_name || currentUser?.username,
          caller_role: currentUser?.role,
          caller_id: currentUser?.id,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        return {
          success: false,
          message: data?.error || 'تعذر مزامنة الإعارات مع الخادم.',
        };
      }
      await Promise.all([refreshData(), refreshStudentData()]);
      return {
        success: true,
        message: data.message,
        overdueUpdated: data.overdueUpdated,
        repairedCopies: data.repairedCopies,
        activeLoansCount: data.activeLoansCount,
        pendingRequestsCount: data.pendingRequestsCount,
      };
    } catch (err: any) {
      return {
        success: false,
        message: err?.message || 'حدث خطأ في الاتصال بالخادم أثناء مزامنة الإعارات.',
      };
    }
  };

  // Patron status toggling
  const handleTogglePatronStatus = async (patronId: number, status: 'active' | 'suspended') => {
    try {
      const res = await fetch(`/api/patrons/${patronId}/status`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders(),
        },
        body: JSON.stringify({
          status,
          caller_name: currentUser?.full_name || currentUser?.username,
          caller_role: currentUser?.role,
          caller_id: currentUser?.id,
        }),
      });

      if (res.ok) {
        await refreshData();
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Permanent patron deletion (Super Admin only)
  const handleDeletePatron = async (
    patronId: number
  ): Promise<{ success: boolean; message?: string; error?: string }> => {
    try {
      const res = await fetch(`/api/patrons/${patronId}`, {
        method: 'DELETE',
        headers: {
          ...getAuthHeaders(),
        },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        return { success: false, error: data.error || 'تعذر حذف الحساب' };
      }
      await refreshData();
      return { success: true, message: data.message || 'تم حذف الحساب بنجاح' };
    } catch (err: any) {
      return { success: false, error: err?.message || 'حدث خطأ في الاتصال بالخادم' };
    }
  };

  const pendingRequestsCount = borrowRequests.filter((r) => r.status === 'pending').length;
  const urgentAlertsCount = supervisorAlerts?.counts?.urgent || 0;
  const isSupervisorUser = Boolean(
    currentUser &&
      (currentUser.role === 'admin' || currentUser.role === 'manager' || currentUser.role === 'librarian')
  );
  const magazinesEnabled = rawSiteSettings ? rawSiteSettings.magazines_enabled !== 'false' : true;
  const magazineQuotesEnabled = rawSiteSettings ? rawSiteSettings.magazines_quotes_enabled !== 'false' : true;
  const magazineQuotesRequireAuth = rawSiteSettings
    ? rawSiteSettings.magazines_quotes_require_auth !== 'false'
    : true;
  const magazineQuotesManagerToggleVisible = rawSiteSettings
    ? rawSiteSettings.magazines_quotes_manager_toggle_visible !== 'false'
    : true;
  const magazineQuotesPledgeEnabled = rawSiteSettings
    ? rawSiteSettings.magazines_quotes_pledge_enabled !== 'false'
    : true;
  const magazineQuotesPledgeText =
    String(rawSiteSettings?.magazines_quotes_pledge_text || '').trim() ||
    'أتعهد أن المعلومات المرفقة أعلاه صحيحة ودقيقة لغوياً';
  const magazineQuotesNoticeText =
    String(rawSiteSettings?.magazines_quotes_notice_text || '').trim() ||
    'علمًا أنه لن يُعتمد اقتباسك في مجلة الفيصل إذا كان غير دقيق لغوياً';
  const magazineQuotesNoticeVisible = rawSiteSettings
    ? rawSiteSettings.magazines_quotes_notice_visible !== 'false'
    : true;
  const readingGroupName =
    String(rawSiteSettings?.reading_group_name || '').trim() || 'مجموعة القراءة';
  const allowedMagazineRoles = String(rawSiteSettings?.magazines_upload_roles || 'admin,manager')
    .split(',')
    .map((r) => r.trim())
    .filter(Boolean);
  const canManageMagazines = Boolean(
    currentUser && (currentUser.role === 'admin' || allowedMagazineRoles.includes(currentUser.role))
  );
  const allowedQuotesViewRoles = String(
    rawSiteSettings?.magazines_quotes_view_roles ?? rawSiteSettings?.magazines_upload_roles ?? 'admin,manager,librarian'
  )
    .split(',')
    .map((r) => r.trim())
    .filter(Boolean);
  const canAccessAdminPanel = isSupervisorUser || isLimitedQuotesPanel;
  const canViewQuotesTab = Boolean(
    currentUser &&
      (currentUser.role === 'admin' ||
        isLimitedQuotesPanel ||
        (isSupervisorUser &&
          (serverQuotesTabAllowed !== null
            ? serverQuotesTabAllowed
            : allowedQuotesViewRoles.includes(currentUser.role))))
  );

  useEffect(() => {
    if (isLimitedQuotesPanel) {
      if (supervisorTab !== 'quotes' && supervisorTab !== 'stats') {
        setSupervisorTab('quotes');
      }
      return;
    }
    if (supervisorTab === 'magazines' && !canManageMagazines) {
      setSupervisorTab('alerts');
    }
    if (supervisorTab === 'quotes' && !canViewQuotesTab) {
      setSupervisorTab('alerts');
    }
  }, [supervisorTab, canManageMagazines, canViewQuotesTab, isLimitedQuotesPanel]);

  // Enforce: Dark Mode is strictly limited to supervisors only
  useEffect(() => {
    if (!isSupervisorUser && isDark) {
      setTheme('light');
    }
  }, [isSupervisorUser, isDark, setTheme]);

  // Listen for live custom site color changes from Super Admin Settings
  useEffect(() => {
    const onColorsChange = (e: Event) => {
      const custom = e as CustomEvent<SiteThemeColorsConfig>;
      if (custom.detail) {
        setThemeColorsConfig(custom.detail);
      }
    };
    window.addEventListener(SITE_COLORS_EVENT, onColorsChange);
    return () => window.removeEventListener(SITE_COLORS_EVENT, onColorsChange);
  }, []);

  // Listen for live custom site typography changes from Super Admin Settings
  useEffect(() => {
    const onTypographyChange = (e: Event) => {
      const custom = e as CustomEvent<SiteTypographyConfig>;
      if (custom.detail) {
        setSiteTypographyConfig(custom.detail);
      }
    };
    window.addEventListener(SITE_TYPOGRAPHY_EVENT, onTypographyChange);
    return () => window.removeEventListener(SITE_TYPOGRAPHY_EVENT, onTypographyChange);
  }, []);

  // Keep typography & site colors synced for ALL users across focus, other tabs, and background polling
  useEffect(() => {
    const handleVisibility = () => {
      if (!document.hidden) {
        syncSiteSettings();
      }
    };
    const handleStorageSync = (e: StorageEvent) => {
      if (e.key === 'faisal_site_typography' && e.newValue) {
        setSiteTypographyConfig(loadTypographyConfigFromCache());
      } else if (e.key === 'faisal_site_colors' && e.newValue) {
        setThemeColorsConfig(loadThemeConfigFromCache());
      }
    };

    window.addEventListener('focus', syncSiteSettings);
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('storage', handleStorageSync);
    const intervalId = window.setInterval(syncSiteSettings, 15000);

    return () => {
      window.removeEventListener('focus', syncSiteSettings);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('storage', handleStorageSync);
      window.clearInterval(intervalId);
    };
  }, [syncSiteSettings]);

  // Apply custom Light/Dark site colors globally whenever theme mode or palette changes
  useEffect(() => {
    const effectiveMode = isSupervisorUser && isDark ? 'dark' : 'light';
    applyCustomSiteTheme(effectiveMode, themeColorsConfig);
  }, [isSupervisorUser, isDark, themeColorsConfig]);

  // Apply custom per-element site fonts globally
  useEffect(() => {
    applyCustomTypography(siteTypographyConfig);
  }, [siteTypographyConfig]);

  // Synchronize page title, meta tags, canonical URL, robots policy, and JSON-LD structured data
  useEffect(() => {
    syncDocumentSeo({
      currentPath,
      viewMode,
      isNotFound: isNotFoundRoute,
      libraryName: rawSiteSettings?.library_name,
      schoolName: rawSiteSettings?.school_name,
      heroSubtitle: rawSiteSettings?.library_hero_subtitle,
    });
  }, [
    currentPath,
    viewMode,
    isNotFoundRoute,
    rawSiteSettings?.library_name,
    rawSiteSettings?.school_name,
    rawSiteSettings?.library_hero_subtitle,
  ]);

  const legalConfig = parseLegalPagesConfig(rawSiteSettings);

  return (
    <div className="app-page-bg min-h-dvh bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-sans flex flex-col selection:bg-blue-100 dark:selection:bg-blue-900/50 selection:text-blue-900 dark:selection:text-blue-100 transition-colors duration-200" dir="rtl">
      {isNotFoundRoute ? (
        <NotFoundPage
          requestedPath={currentPath}
          libraryName={String(rawSiteSettings?.library_name || 'مكتبة ثانوية الفيصل').trim() || 'مكتبة ثانوية الفيصل'}
          magazinesEnabled={magazinesEnabled}
          onGoHome={() => navigateToPath('/')}
          onGoMagazines={() => navigateToPath('/magazines')}
        />
      ) : isMagazinesRoute ? (
        <Suspense
          fallback={
            <div className="flex-1 flex flex-col items-center justify-center py-20 space-y-3">
              <div className="w-10 h-10 border-4 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
              <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">جاري تحميل مجلة الفيصل...</p>
            </div>
          }
        >
          <MagazinesPortalPage
            isEnabled={magazinesEnabled}
            quotesEnabled={magazineQuotesEnabled}
            quotesRequireAuth={magazineQuotesRequireAuth}
            quotesPledgeEnabled={magazineQuotesPledgeEnabled}
            quotesPledgeText={magazineQuotesPledgeText}
            quotesNoticeText={magazineQuotesNoticeText}
            quotesNoticeVisible={magazineQuotesNoticeVisible}
            isSubmitMode={isMagazinesSubmitRoute}
            currentUser={currentUser}
            onBackToHome={() => navigateToPath('/')}
            onNavigate={(path) => navigateToPath(path)}
            onQuoteSubmitted={refreshStudentData}
            onOpenAuth={(mode, redirectAfterAuth) => {
              pendingRouteAfterAuthRef.current = redirectAfterAuth || null;
              setAuthModalMode(mode);
              setAuthModalOpen(true);
            }}
          />
        </Suspense>
      ) : (
        <>
          {/* 1. If currently in Student View AND logged in as supervisor / external quotes manager: Show Quick Banner to return */}
          {viewMode === 'student' && canAccessAdminPanel && (
            <div className="bg-slate-900 text-slate-200 px-3 sm:px-4 py-2 border-b border-slate-800 text-xs z-50">
              <div className="max-w-6xl mx-auto w-full flex flex-col sm:flex-row items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-center sm:text-right">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0"></span>
                  <span>
                    أنت مسجل كـ <strong>{currentUser.full_name}</strong> ({isLimitedQuotesPanel ? (quotesReviewerTitle || 'مدير الاقتباسات') : getUserRoleLabel(currentUser)}) وتستعرض واجهة الطالب حالياً.
                  </span>
                </div>
                <button
                  onClick={() => {
                    if (isLimitedQuotesPanel && supervisorTab !== 'quotes' && supervisorTab !== 'stats') {
                      setSupervisorTab('quotes');
                    }
                    setViewMode('supervisor');
                  }}
                  className="bg-blue-600 hover:bg-blue-500 text-white font-bold px-3 py-1.5 rounded-lg flex items-center justify-center gap-1.5 transition cursor-pointer w-full sm:w-auto shrink-0 shadow-xs"
                >
                  <Shield className="w-3.5 h-3.5" />
                  <span>{isLimitedQuotesPanel ? 'العودة للوحة الاقتباسات والإحصائيات' : 'العودة للوحة الإدارة والتنبيهات'}</span>
                  {!isLimitedQuotesPanel && pendingRequestsCount > 0 && (
                    <span className="bg-rose-500 text-white px-1.5 py-0.2 rounded-full text-[10px]">
                      {pendingRequestsCount}
                    </span>
                  )}
                </button>
              </div>
            </div>
          )}

          {/* 2. SUPERVISOR INTERFACE */}
          {viewMode === 'supervisor' ? (
        <div className="flex-1 flex flex-col">
          {/* Top Supervisor Header */}
          <header className="site-header bg-slate-900 text-white border-b border-slate-800 relative sm:sticky top-0 z-40 shadow-lg">
            <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-2 sm:py-3 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 sm:gap-4">
              {/* Brand */}
              <div className="flex items-center gap-2.5 sm:gap-3">
                <img
                  src="/logo.png"
                  alt="شعار مكتبة ثانوية الفيصل"
                  width={40}
                  height={40}
                  decoding="async"
                  className="w-8 h-8 sm:w-10 sm:h-10 object-contain rounded-xl bg-white p-0.5 shadow-md shrink-0"
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h1 className="site-header-title text-sm sm:text-lg font-bold text-white tracking-tight">مكتبة ثانوية الفيصل</h1>
                    <span className="site-header-role-badge text-[10px] sm:text-[11px] bg-blue-500/20 text-blue-300 font-bold px-2 py-0.5 rounded-full border border-blue-400/30 whitespace-nowrap">
                      {isLimitedQuotesPanel
                        ? (quotesReviewerTitle || 'مدير الاقتباسات')
                        : currentUser?.role === 'admin'
                        ? 'لوحة تحكم المشرف'
                        : currentUser?.role === 'manager'
                        ? 'لوحة تحكم المسؤول'
                        : 'لوحة أمانة المكتبة'}
                    </span>
                  </div>
                  <p className="site-header-subtitle hidden sm:block text-[11px] sm:text-xs text-slate-400 truncate">
                    {isLimitedQuotesPanel
                      ? 'إدارة ومراجعة الاقتباسات ومطالعة التقارير والإحصائيات'
                      : 'إدارة الفهرسة، مراجعة طلبات الاستعارة، والتنبيهات المدرسية'}
                  </p>
                </div>
              </div>

              {/* Header Actions */}
              <div className="flex items-center justify-between sm:justify-end gap-1.5 sm:gap-3 flex-wrap">
                {/* Dark Mode Toggle (Supervisors Only) */}
                {isSupervisorUser && (
                  <button
                    id="btn-theme-toggle-supervisor"
                    type="button"
                    onClick={toggleTheme}
                    title={isDark ? 'التبديل إلى الوضع الفاتح' : 'التبديل إلى الوضع الليلي'}
                    aria-label={isDark ? 'التبديل إلى الوضع الفاتح' : 'التبديل إلى الوضع الليلي'}
                    className="site-header-action-btn bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white min-w-[40px] min-h-[40px] sm:min-w-0 sm:min-h-0 p-2 rounded-xl border border-slate-700 transition flex items-center justify-center cursor-pointer shadow-xs shrink-0"
                  >
                    {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-sky-300 site-header-moon-icon" />}
                  </button>
                )}

                {/* Switch to student view */}
                <button
                  id="btn-switch-to-student"
                  onClick={() => setViewMode('student')}
                  className="site-header-action-btn bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white min-h-[40px] sm:min-h-0 px-2.5 sm:px-3.5 py-1.5 rounded-xl border border-slate-700 text-xs font-bold transition flex items-center gap-1.5 sm:gap-2 cursor-pointer shadow-xs whitespace-nowrap"
                >
                  <Eye className="w-4 h-4 text-emerald-400 site-header-eye-icon" />
                  <span className="hidden xs:inline">معاينة واجهة الطالب</span>
                  <span className="xs:hidden">واجهة الطالب</span>
                </button>

                {/* Supervisor User profile info (Click to update profile picture) */}
                <button
                  type="button"
                  onClick={() => setIsSupervisorProfileOpen(true)}
                  title="تغيير الصورة الشخصية وعرض بيانات الحساب"
                  className="site-header-profile-chip flex items-center gap-2 bg-slate-800/90 hover:bg-slate-700/90 min-h-[40px] sm:min-h-0 px-2.5 sm:px-3 py-1.5 rounded-xl border border-slate-700 hover:border-blue-500/60 text-xs transition cursor-pointer"
                >
                  <UserAvatar
                    user={currentUser}
                    sizeClass="w-7 h-7"
                    fallbackLabel="م"
                    className="site-header-avatar ring-1 ring-white/20"
                  />
                  <div className="text-right">
                    <p className="site-header-profile-name font-bold text-slate-200 text-xs truncate max-w-[100px] sm:max-w-none">{currentUser?.full_name || 'مشرف المكتبة'}</p>
                    <p className="site-header-profile-role text-[10px] text-slate-400">
                      {getUserRoleLabel(currentUser)}
                    </p>
                  </div>
                </button>

                <button
                  onClick={handleLogout}
                  title="تسجيل الخروج"
                  className="site-header-logout-btn text-slate-400 hover:text-rose-400 min-w-[40px] min-h-[40px] sm:min-w-0 sm:min-h-0 p-2 rounded-xl border border-slate-800 hover:border-slate-700 hover:bg-slate-800 transition flex items-center justify-center cursor-pointer shrink-0"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Supervisor Navigation Tabs */}
            <div className="site-header-tabs-bar max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 border-t border-slate-800 flex items-center gap-1.5 overflow-x-auto touch-pan-x py-2 scrollbar-none text-xs sm:text-sm font-semibold">
              {!isLimitedQuotesPanel && (
                <>
                  {/* 1. Alerts */}
                  <button
                    id="supervisor-tab-alerts"
                    onClick={() => setSupervisorTab('alerts')}
                    className={`site-header-tab flex items-center gap-2 px-3.5 py-2 rounded-xl transition whitespace-nowrap cursor-pointer ${
                      supervisorTab === 'alerts'
                        ? 'site-header-tab-active bg-blue-600 text-white shadow-sm'
                        : 'site-header-tab-inactive text-slate-300 hover:bg-slate-800 hover:text-white'
                    }`}
                  >
                    <Bell className="w-4 h-4 text-amber-400" />
                    <span>خانة التنبيهات المهمة</span>
                    {(urgentAlertsCount > 0 || pendingRequestsCount > 0) && (
                      <span className="bg-rose-500 text-white text-[11px] font-bold px-2 py-0.5 rounded-full">
                        {urgentAlertsCount + pendingRequestsCount}
                      </span>
                    )}
                  </button>

                  {/* 2. Borrow Requests */}
                  <button
                    id="supervisor-tab-requests"
                    onClick={() => setSupervisorTab('requests')}
                    className={`site-header-tab flex items-center gap-2 px-3.5 py-2 rounded-xl transition whitespace-nowrap cursor-pointer ${
                      supervisorTab === 'requests'
                        ? 'site-header-tab-active bg-blue-600 text-white shadow-sm'
                        : 'site-header-tab-inactive text-slate-300 hover:bg-slate-800 hover:text-white'
                    }`}
                  >
                    <Inbox className="w-4 h-4 text-indigo-400" />
                    <span>مراجعة طلبات الاستعارة</span>
                    {pendingRequestsCount > 0 && (
                      <span className="bg-amber-500 text-slate-900 text-[11px] font-bold px-2 py-0.5 rounded-full">
                        {pendingRequestsCount} جديد
                      </span>
                    )}
                  </button>

                  {/* 3. Patrons & Staff */}
                  <button
                    id="supervisor-tab-patrons"
                    onClick={() => setSupervisorTab('patrons')}
                    className={`site-header-tab flex items-center gap-2 px-3.5 py-2 rounded-xl transition whitespace-nowrap cursor-pointer ${
                      supervisorTab === 'patrons'
                        ? 'site-header-tab-active bg-blue-600 text-white shadow-sm'
                        : 'site-header-tab-inactive text-slate-300 hover:bg-slate-800 hover:text-white'
                    }`}
                  >
                    <Users className="w-4 h-4 text-emerald-400" />
                    <span>سجل المستعيرين والإداريين ({patrons.length})</span>
                  </button>

                  {/* 4. Cataloging */}
                  <button
                    id="supervisor-tab-cataloging"
                    onClick={() => setSupervisorTab('cataloging')}
                    className={`site-header-tab flex items-center gap-2 px-3.5 py-2 rounded-xl transition whitespace-nowrap cursor-pointer ${
                      supervisorTab === 'cataloging'
                        ? 'site-header-tab-active bg-blue-600 text-white shadow-sm'
                        : 'site-header-tab-inactive text-slate-300 hover:bg-slate-800 hover:text-white'
                    }`}
                  >
                    <PlusCircle className="w-4 h-4 text-sky-400" />
                    <span>إدخال وفهرسة الكتب</span>
                  </button>

                  {/* 5. Circulation Desk */}
                  <button
                    id="supervisor-tab-circulation"
                    onClick={() => setSupervisorTab('circulation')}
                    className={`site-header-tab flex items-center gap-2 px-3.5 py-2 rounded-xl transition whitespace-nowrap cursor-pointer ${
                      supervisorTab === 'circulation'
                        ? 'site-header-tab-active bg-blue-600 text-white shadow-sm'
                        : 'site-header-tab-inactive text-slate-300 hover:bg-slate-800 hover:text-white'
                    }`}
                  >
                    <ArrowLeftRight className="w-4 h-4 text-purple-400" />
                    <span>مكتب الإعارة الفوري ({activeLoans.length})</span>
                  </button>

                  {/* 5b. Al-Faisal Weekly Magazine (Visible to roles permitted by Super Admin) */}
                  {canManageMagazines && (
                    <button
                      id="supervisor-tab-magazines"
                      onClick={() => setSupervisorTab('magazines')}
                      className={`site-header-tab flex items-center gap-2 px-3.5 py-2 rounded-xl transition whitespace-nowrap cursor-pointer ${
                        supervisorTab === 'magazines'
                          ? 'site-header-tab-active bg-blue-600 text-white shadow-sm'
                          : 'site-header-tab-inactive text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      <Newspaper className="w-4 h-4 text-sky-300" />
                      <span>مجلة الفيصل</span>
                    </button>
                  )}
                </>
              )}

              {/* 5c. Quotes Tab (Dedicated tab governed by Super Admin visibility rules) */}
              {canViewQuotesTab && (
                <button
                  id="supervisor-tab-quotes"
                  onClick={() => setSupervisorTab('quotes')}
                  className={`site-header-tab flex items-center gap-2 px-3.5 py-2 rounded-xl transition whitespace-nowrap cursor-pointer ${
                    supervisorTab === 'quotes'
                      ? 'site-header-tab-active bg-emerald-600 text-white shadow-sm'
                      : 'site-header-tab-inactive text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  <Quote className="w-4 h-4 text-emerald-300" />
                  <span>الاقتباسات</span>
                </button>
              )}

              {/* 6. Stats */}
              <button
                id="supervisor-tab-stats"
                onClick={() => setSupervisorTab('stats')}
                className={`site-header-tab flex items-center gap-2 px-3.5 py-2 rounded-xl transition whitespace-nowrap cursor-pointer ${
                  supervisorTab === 'stats'
                    ? 'site-header-tab-active bg-blue-600 text-white shadow-sm'
                    : 'site-header-tab-inactive text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <BarChart3 className="w-4 h-4 text-teal-400" />
                <span>تقارير وإحصائيات</span>
              </button>

              {/* 7. VPS & MySQL (Only visible to admin) */}
              {currentUser?.role === 'admin' && (
                <button
                  id="supervisor-tab-vps"
                  onClick={() => setSupervisorTab('vps')}
                  className={`site-header-tab flex items-center gap-2 px-3.5 py-2 rounded-xl transition whitespace-nowrap cursor-pointer ${
                    supervisorTab === 'vps'
                      ? 'site-header-tab-active bg-blue-600 text-white shadow-sm'
                      : 'site-header-tab-inactive text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  <Server className="w-4 h-4 text-rose-400" />
                  <span>إعداد VPS و MySQL</span>
                </button>
              )}

              {/* 8. Audit Logs (Visible to library managers and above) */}
              {(currentUser?.role === 'admin' || currentUser?.role === 'manager') && (
                <button
                  id="supervisor-tab-logs"
                  onClick={() => setSupervisorTab('logs')}
                  className={`site-header-tab flex items-center gap-2 px-3.5 py-2 rounded-xl transition whitespace-nowrap cursor-pointer ${
                    supervisorTab === 'logs'
                      ? 'site-header-tab-active bg-blue-600 text-white shadow-sm'
                      : 'site-header-tab-inactive text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  <ClipboardList className="w-4 h-4 text-amber-400" />
                  <span>سجل العمليات والرقابة (Logs)</span>
                </button>
              )}

              {/* 9. System & Library Settings (Strictly restricted to Super Admin only) */}
              {currentUser?.role === 'admin' && (
                <button
                  id="supervisor-tab-settings"
                  onClick={() => setSupervisorTab('settings')}
                  className={`site-header-tab flex items-center gap-2 px-3.5 py-2 rounded-xl transition whitespace-nowrap cursor-pointer ${
                    supervisorTab === 'settings'
                      ? 'site-header-tab-active bg-blue-600 text-white shadow-sm'
                      : 'site-header-tab-inactive text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  <Settings className="w-4 h-4 text-slate-300 site-header-settings-icon" />
                  <span>إعدادات النظام والمكتبة</span>
                </button>
              )}
            </div>
          </header>

          {/* Supervisor Main Area */}
          <main className="flex-1 max-w-7xl w-full mx-auto p-3 sm:p-6 lg:p-8">
            {loadingInitial ? (
              <div className="flex flex-col items-center justify-center py-20 space-y-4">
                <div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
                <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">جاري تحميل لوحة المشرف...</p>
              </div>
            ) : (
              <Suspense
                fallback={
                  <div className="flex flex-col items-center justify-center py-16 space-y-3">
                    <div className="w-9 h-9 border-4 border-blue-600 border-t-transparent rounded-full animate-spin"></div>
                    <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">جاري تحميل القسم...</p>
                  </div>
                }
              >
                {/* 1. Alerts & Notifications */}
                {supervisorTab === 'alerts' && (
                  <SupervisorAlertsModule
                    alertsData={supervisorAlerts}
                    onRefreshAlerts={refreshData}
                    onApproveRequest={(id) => handleApproveBorrowRequest(id, 14)}
                    onRejectRequest={(id, reason) => handleRejectBorrowRequest(id, reason)}
                    onNavigateToTab={(tab: string) => {
                      if ((tab === 'settings' || tab === 'vps') && currentUser?.role !== 'admin') {
                        return;
                      }
                      if (['alerts', 'requests', 'patrons', 'cataloging', 'circulation', 'stats', 'vps', 'settings'].includes(tab)) {
                        setSupervisorTab(tab as any);
                      }
                    }}
                  />
                )}

                {/* 2. Borrow Requests Review */}
                {supervisorTab === 'requests' && (
                  <BorrowRequestsReviewModule
                    requests={borrowRequests}
                    books={books}
                    siteSettings={rawSiteSettings}
                    onRefresh={handleSyncCirculation}
                    onApprove={handleApproveBorrowRequest}
                    onReject={handleRejectBorrowRequest}
                  />
                )}

                {/* 3. Patrons Management & Student Search */}
                {supervisorTab === 'patrons' && (
                  <PatronsModule
                    patrons={patrons}
                    onOpenRegister={() => {
                      setAuthModalMode('register');
                      setAuthModalOpen(true);
                    }}
                    onToggleStatus={handleTogglePatronStatus}
                    onDeletePatron={handleDeletePatron}
                    currentUser={currentUser}
                    onRefreshPatrons={refreshData}
                    readingGroupName={readingGroupName}
                  />
                )}

                {/* 4. Cataloging & Book Entry */}
                {supervisorTab === 'cataloging' && (
                  <CatalogingModule
                    books={books}
                    categories={categories}
                    siteSettings={rawSiteSettings}
                    onAddBook={handleAddBook}
                    onUpdateBook={handleUpdateBook}
                    onDeleteBook={handleDeleteBook}
                    onBulkImportBooks={handleBulkImportBooks}
                    onRefreshCategories={refreshData}
                    onClearAllBooks={handleClearAllBooks}
                    onRecalculateLibrary={handleRecalculateLibrary}
                    onSyncBookLocations={handleSyncBookLocations}
                  />
                )}

                {/* 5. Circulation Desk */}
                {supervisorTab === 'circulation' && (
                  <CirculationDesk
                    books={books}
                    patrons={patrons}
                    activeLoans={activeLoans}
                    siteSettings={rawSiteSettings}
                    onBorrow={handleBorrow}
                    onReturn={handleReturn}
                    onRenew={handleRenew}
                    currentUser={currentUser}
                    preselectedBook={preselectedBook}
                    onClearPreselectedBook={() => setPreselectedBook(null)}
                    onRefreshPatrons={refreshData}
                    onSyncLoans={handleSyncCirculation}
                  />
                )}

                {/* 5b. Al-Faisal Weekly Magazine Upload & Archive Management */}
                {supervisorTab === 'magazines' && canManageMagazines && (
                  <MagazinesManagerModule
                    currentUser={currentUser}
                    magazinesEnabled={magazinesEnabled}
                    onOpenPublicMagazines={() => navigateToPath('/magazines')}
                  />
                )}

                {/* 5c. Dedicated Quotes Management Tab */}
                {supervisorTab === 'quotes' && canViewQuotesTab && (
                  <QuotesManagerModule
                    currentUser={currentUser}
                    magazinesEnabled={magazinesEnabled}
                    quotesEnabled={magazineQuotesEnabled}
                    managerQuoteToggleVisible={isLimitedQuotesPanel ? false : magazineQuotesManagerToggleVisible}
                    readingGroupName={readingGroupName}
                    isLimitedQuotesPanel={isLimitedQuotesPanel}
                    onOpenSubmitQuote={() => navigateToPath('/magazines/submit')}
                    onOpenVisibilitySettings={() => {
                      setSettingsInitialSubTab('magazines');
                      setSupervisorTab('settings');
                    }}
                    onOpenPatrons={isLimitedQuotesPanel ? undefined : () => setSupervisorTab('patrons')}
                    onRefreshSettings={refreshData}
                  />
                )}

                {/* 6. Reports & Statistics */}
                {supervisorTab === 'stats' && (
                  <StatsModule
                    stats={stats}
                    categories={categories}
                    books={books}
                    onRecalculateLibrary={isLimitedQuotesPanel ? undefined : handleRecalculateLibrary}
                  />
                )}

                {/* 7. VPS & MySQL Setup */}
                {!isLimitedQuotesPanel && supervisorTab === 'vps' && currentUser?.role === 'admin' && (
                  <VpsDashboard dbStatus={dbStatus} onRefreshStatus={refreshData} />
                )}

                {/* 8. Audit Logs & System Activity */}
                {!isLimitedQuotesPanel && supervisorTab === 'logs' && (currentUser?.role === 'admin' || currentUser?.role === 'manager') && (
                  <AuditLogsModule currentUser={currentUser} />
                )}

                {/* 9. System & Library Settings (Strictly Super Admin only) */}
                {!isLimitedQuotesPanel && supervisorTab === 'settings' && currentUser?.role === 'admin' && (
                  <SettingsModule
                    currentUser={currentUser}
                    onRefreshData={refreshData}
                    initialSubTab={settingsInitialSubTab}
                  />
                )}
              </Suspense>
            )}
          </main>
        </div>
      ) : (
        /* 3. PRIMARY STUDENT INTERFACE (Default View) */
        <div className="flex-1 flex flex-col">
          <StudentPortal
            books={books}
            categories={categories}
            currentUser={currentUser}
            studentRequests={studentRequests}
            studentLoans={studentLoans}
            savedBooks={savedBooks}
            studentQuotes={studentQuotes}
            approvedQuotesFeed={approvedQuotesFeed}
            quotesFeedAllowed={quotesFeedAllowed}
            siteSettings={rawSiteSettings}
            magazinesEnabled={magazinesEnabled}
            magazineQuotesEnabled={magazineQuotesEnabled}
            onOpenMagazines={() => navigateToPath('/magazines')}
            onOpenMagazineQuoteSubmit={() => navigateToPath('/magazines/submit')}
            onLoginClick={() => {
              setAuthModalMode('login');
              setAuthModalOpen(true);
            }}
            onRegisterClick={() => {
              setAuthModalMode('register');
              setAuthModalOpen(true);
            }}
            onSupervisorLoginClick={() => {
              if (canAccessAdminPanel) {
                if (isLimitedQuotesPanel && supervisorTab !== 'quotes' && supervisorTab !== 'stats') {
                  setSupervisorTab('quotes');
                }
                setViewMode('supervisor');
              } else {
                setAuthModalMode('login');
                setAuthModalOpen(true);
              }
            }}
            onLogout={handleLogout}
            onSubmitBorrowRequest={handleSubmitBorrowRequest}
            onToggleSavedBook={handleToggleSavedBook}
            onRefreshStudentData={refreshStudentData}
            onUpdateUser={handleUpdateUser}
          />
        </div>
      )}
        </>
      )}

      {/* Global Footer */}
      {(() => {
        const creatorAr = String(rawSiteSettings?.footer_creator_ar || '').trim();
        const creatorEn = String(rawSiteSettings?.footer_creator_en || '').trim();
        const libraryTitle = String(rawSiteSettings?.library_name || 'مكتبة ثانوية الفيصل').trim() || 'مكتبة ثانوية الفيصل';
        const copyrightText =
          String(rawSiteSettings?.footer_copyright_text || '').trim() ||
          `جميع الحقوق محفوظة © ${new Date().getFullYear()} ${libraryTitle}`;
        const showBothPlaceholders = !creatorAr && !creatorEn;
        const hasStudentMobileBottomNav =
          !isNotFoundRoute &&
          !isMagazinesRoute &&
          viewMode !== 'supervisor' &&
          !(currentUser?.is_search_only || currentUser?.role === 'search_only');
        const hasAnyLegalPage =
          legalConfig.privacyEnabled || legalConfig.termsEnabled || legalConfig.helpEnabled;
        return (
          <footer
            className={`bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 pt-5 ${
              hasStudentMobileBottomNav ? 'pb-24 sm:pb-5' : 'pb-5'
            } text-xs text-slate-500 dark:text-slate-400 transition-colors duration-200`}
          >
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-3">
              <div className="flex flex-col items-center justify-center text-center gap-1.5">
                <div className="flex items-center gap-2">
                  <img
                    src="/logo.png"
                    alt="شعار مكتبة الفيصل"
                    className="w-6 h-6 object-contain rounded-md bg-white p-0.5 border border-slate-200 dark:border-slate-700 shrink-0"
                  />
                  <span className="font-bold text-slate-700 dark:text-slate-200">{libraryTitle}</span>
                  <span>-</span>
                  <span>بوابة الفهرسة والبحث والاستعارة المدرسية المباشرة</span>
                </div>
                <p
                  dir="rtl"
                  className="text-[11px] sm:text-xs font-semibold text-slate-600 dark:text-slate-300"
                >
                  {copyrightText}
                </p>

                {hasAnyLegalPage && (
                  <nav
                    aria-label="الروابط التنظيمية والمساعدة"
                    className="pt-1 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[11px] sm:text-xs"
                  >
                    {legalConfig.privacyEnabled && (
                      <button
                        type="button"
                        onClick={() => setLegalModalPage('privacy')}
                        className="text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 font-semibold transition cursor-pointer"
                      >
                        سياسة الخصوصية
                      </button>
                    )}
                    {legalConfig.privacyEnabled && legalConfig.termsEnabled && (
                      <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">•</span>
                    )}
                    {legalConfig.termsEnabled && (
                      <button
                        type="button"
                        onClick={() => setLegalModalPage('terms')}
                        className="text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 font-semibold transition cursor-pointer"
                      >
                        شروط الاستخدام
                      </button>
                    )}
                    {(legalConfig.privacyEnabled || legalConfig.termsEnabled) && legalConfig.helpEnabled && (
                      <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">•</span>
                    )}
                    {legalConfig.helpEnabled && (
                      <button
                        type="button"
                        onClick={() => setLegalModalPage('help')}
                        className="text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 font-semibold transition cursor-pointer"
                      >
                        المساعدة والتواصل
                      </button>
                    )}
                  </nav>
                )}
              </div>

              <div
                dir="rtl"
                className="pt-3 border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 text-[11px] sm:text-xs"
              >
                {/* يمين: الاسم بالعربي */}
                <div dir="rtl" className="text-right text-slate-500 dark:text-slate-400">
                  {(showBothPlaceholders || creatorAr) && (
                    <span>
                      تم إنشاؤه بواسطة
                      {creatorAr ? (
                        <>
                          {' '}
                          <span className="font-bold text-slate-700 dark:text-slate-200">{creatorAr}</span>
                        </>
                      ) : null}
                    </span>
                  )}
                </div>

                {/* يسار: الاسم بالإنجليزي */}
                <div dir="ltr" className="text-left text-slate-500 dark:text-slate-400">
                  {(showBothPlaceholders || creatorEn) && (
                    <span>
                      Created by
                      {creatorEn ? (
                        <>
                          {' '}
                          <span className="font-bold text-slate-700 dark:text-slate-200">{creatorEn}</span>
                        </>
                      ) : null}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </footer>
        );
      })()}

      {/* Legal & Help Modal (Privacy, Terms, Help/FAQ) */}
      {legalModalPage && (
        <LegalPagesModal
          isOpen={true}
          activePage={legalModalPage}
          onSelectPage={(page) => setLegalModalPage(page)}
          onClose={() => setLegalModalPage(null)}
          config={legalConfig}
          libraryName={String(rawSiteSettings?.library_name || 'مكتبة ثانوية الفيصل').trim() || 'مكتبة ثانوية الفيصل'}
        />
      )}

      {/* Supervisor Profile & Avatar Modal */}
      {isSupervisorProfileOpen && (
        <Suspense fallback={null}>
          <SupervisorProfileModal
            isOpen={isSupervisorProfileOpen}
            onClose={() => setIsSupervisorProfileOpen(false)}
            currentUser={currentUser}
            onUpdateUser={handleUpdateUser}
          />
        </Suspense>
      )}

      {/* Authentication Modal */}
      {authModalOpen && (
        <Suspense fallback={null}>
          <AuthModal
            isOpen={authModalOpen}
            onClose={() => {
              pendingRouteAfterAuthRef.current = null;
              setAuthModalOpen(false);
            }}
            initialMode={authModalMode}
            onLoginSuccess={handleLoginSuccess}
          />
        </Suspense>
      )}

      {/* Global Offline Mode Indicator */}
      <OfflineIndicator />
    </div>
  );
}
