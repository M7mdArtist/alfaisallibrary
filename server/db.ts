import mysql, { Pool } from 'mysql2/promise';
import fs from 'fs';
import path from 'path';
import { INITIAL_BOOKS, INITIAL_CATEGORIES, INITIAL_BORROW_RECORDS, INITIAL_BORROW_REQUESTS, getSeedUsers } from './initial-data.ts';
import { matchesArabic, normalizeArabic, searchAndRankBooks } from './arabicSearch.ts';
import { searchBestBookCover, generateBookCoverSvg, buildCompactCoverUrl } from './coverFinder.ts';
import {
  sortBooksByShelfLocation,
  parseColumnAndShelf,
  sanitizeColumnNumber,
  sanitizeShelfLetter,
  formatColumnAndShelfLocation,
} from './shelfSorter.ts';
import { routeLogToBotChannel } from './discordBotService.ts';
import { sendDiscordNotification } from './discordService.ts';

export interface DBUser {
  id: number;
  username: string;
  password_hash: string;
  full_name: string;
  role: 'admin' | 'manager' | 'librarian' | 'student' | 'teacher' | 'search_only';
  student_id?: string;
  grade_section?: string;
  phone?: string;
  email?: string;
  barcode?: string;
  max_borrow_limit: number;
  status: 'active' | 'suspended';
  login_enabled?: boolean;
  is_search_only?: boolean;
  is_teacher?: boolean;
  is_reading_group?: boolean;
  avatar_url?: string;
  created_at: string;
}

export interface DBKioskDevice {
  device_id: string;
  user_id: number;
  username: string;
  user_full_name: string;
  ip?: string;
  user_agent?: string;
  registered_at: string;
  last_seen_at: string;
  active: boolean;
}

export interface DBBook {
  id: number;
  isbn?: string;
  title: string;
  author: string;
  publisher?: string;
  publish_year?: number;
  category_id?: number;
  category_name?: string;
  dewey_code?: string;
  shelf_location?: string;
  column_number?: string;
  shelf_letter?: string;
  total_copies: number;
  available_copies: number;
  barcode: string;
  cover_url?: string;
  description?: string;
  pages?: number;
  language?: string;
  created_at: string;
}

export interface DBBorrowRecord {
  id: number;
  book_id: number;
  book_title: string;
  book_barcode: string;
  book_author?: string;
  loan_type?: 'external' | 'internal';
  user_id: number;
  user_name: string;
  user_student_id?: string;
  user_phone?: string;
  user_grade?: string;
  user_role?: string;
  user_is_teacher?: boolean;
  borrow_date: string;
  due_date: string;
  return_date?: string | null;
  status: 'active' | 'returned' | 'overdue' | 'renewed';
  renewal_count: number;
  fine_amount: number;
  notes?: string;
  processed_by?: string;
}

export interface DBBorrowRequest {
  id: number;
  book_id: number;
  book_title: string;
  book_barcode: string;
  book_author?: string;
  book_cover_url?: string;
  loan_type?: 'external' | 'internal';
  requested_days?: number;
  available_copies?: number;
  total_copies?: number;
  shelf_location?: string;
  user_id: number;
  user_name: string;
  user_student_id: string;
  user_grade: string;
  user_role?: string;
  user_is_teacher?: boolean;
  user_phone?: string;
  request_date: string;
  status: 'pending' | 'approved' | 'rejected' | 'completed';
  notes?: string;
  reject_reason?: string;
  processed_by?: string;
  processed_at?: string;
  loan_id?: number;
  loan_status?: DBBorrowRecord['status'];
  loan_return_date?: string | null;
  completed_at?: string;
}

export type DBLogActionType =
  | 'borrow_request_created'   // إنشاء طلب استعارة
  | 'borrow_request_approved'  // اعتماد وقبول طلب استعارة
  | 'borrow_request_rejected'  // رفض طلب استعارة
  | 'book_borrowed'            // إعارة فورية من المكتب
  | 'book_returned'            // استلام وإرجاع كتاب
  | 'loan_renewed'             // تجديد فترة إعارة
  | 'book_created'             // فهرسة وإضافة كتاب جديد
  | 'book_updated'             // تعديل بيانات كتاب
  | 'book_deleted'             // حذف كتاب من الفهرس
  | 'books_bulk_imported'      // استيراد كتب جماعي من قوقل شيت
  | 'book_saved_toggled'       // حفظ أو إزالة كتاب في المفضلة / القراءة لاحقاً
  | 'user_created'             // تسجيل مستخدم/طالب جديد
  | 'user_updated'             // تعديل بيانات مستخدم
  | 'user_profile_updated'     // تعديل بيانات الحساب الشخصي
  | 'user_avatar_updated'      // تحديث أو حذف الصورة الشخصية للحساب
  | 'user_status_changed'      // تجميد / تنشيط حساب مستخدم
  | 'user_deleted'             // حذف حساب مستخدم
  | 'category_created'         // إنشاء تصنيف/قسم جديد
  | 'category_updated'         // تعديل بيانات تصنيف/قسم
  | 'category_deleted'         // حذف تصنيف/قسم
  | 'catalog_recalculated'     // إعادة حساب الأقسام والإحصائيات
  | 'settings_updated'         // تعديل قواعد وإعدادات النظام
  | 'kiosk_device_changed'     // تفعيل أو فك قفل جهاز بحث آلي
  | 'backup_exported'          // تصدير نسخة احتياطية للنظام
  | 'magazine_uploaded'        // رفع إصدار جديد من مجلة الفيصل
  | 'magazine_updated'         // تعديل بيانات إصدار من مجلة الفيصل
  | 'magazine_featured'        // تمييز أو إلغاء تمييز إصدار مجلة الفيصل
  | 'magazine_deleted'         // حذف إصدار من مجلة الفيصل
  | 'magazine_downloaded'      // تحميل ملف PDF لإصدار مجلة الفيصل
  | 'magazine_quote_created'   // تسجيل اقتباس جديد لمجلة الفيصل
  | 'magazine_quote_updated'   // تحديث حالة اقتباس مجلة الفيصل
  | 'magazine_quote_deleted'   // حذف اقتباس مجلة الفيصل
  | 'magazine_quote_settings_updated' // تفعيل أو تعطيل ميزة اقتباسات المجلة
  | 'user_login';              // تسجيل دخول إلى النظام

export interface DBMagazineIssue {
  id: number;
  title: string;
  issue_number: string;
  issue_date: string;
  hijri_date?: string;
  topic?: string;
  summary?: string;
  file_name: string;
  stored_file_name: string;
  file_size: number;
  is_featured: boolean;
  uploaded_by?: string;
  uploaded_by_id?: number;
  created_at: string;
  updated_at?: string;
}

export interface DBMagazineReaderInfo {
  user_id: number;
  full_name: string;
  role: string;
  is_teacher?: boolean;
  is_reading_group?: boolean;
  grade_section?: string;
  avatar_url?: string;
  read_at: string;
}

export interface DBMagazineReadSummary {
  read_count: number;
  account_readers_count: number;
  guest_readers_count: number;
  readers: DBMagazineReaderInfo[];
}

export interface DBMagazineRead {
  id: number;
  magazine_id: number;
  user_id: number | null;
  visitor_key?: string | null;
  reader_name?: string;
  reader_role?: string;
  reader_grade?: string;
  read_at: string;
}

export interface DBMagazineQuote {
  id: number;
  quote_text: string;
  book_title?: string;
  quote_source?: string;
  quote_category?: string;
  magazine_id?: number | null;
  issue_number?: string;
  issue_title?: string;
  page_number?: string;
  submitted_by_name: string;
  class_grade?: string;
  class_section?: string;
  submitted_by_grade?: string;
  submitted_by_user_id?: number | null;
  submitted_by_role?: string;
  image_url?: string;
  reviewed_by?: string;
  reviewed_by_id?: number | null;
  reviewed_by_role?: string;
  reviewed_by_title?: string;
  reviewed_at?: string;
  rejection_reason?: string;
  allow_resubmit?: boolean;
  revision_count?: number;
  last_resubmitted_at?: string;
  needs_higher_review?: boolean;
  returned_for_review_by?: string;
  returned_for_review_by_id?: number | null;
  returned_for_review_by_role?: string;
  returned_for_review_at?: string;
  returned_for_review_reason?: string;
  deleted_by_student?: boolean;
  deleted_by_student_at?: string;
  archived_by?: string;
  archived_by_id?: number | null;
  archived_by_role?: string;
  archived_at?: string;
  archive_reason?: string;
  archive_reason_preset?: string;
  archive_note?: string;
  status: 'pending_review' | 'approved' | 'rejected' | 'hidden';
  created_at: string;
  updated_at?: string;
}

export interface DBLog {
  id: string;
  timestamp: string;
  action_type: DBLogActionType;
  actor_id?: number;
  actor_name: string;
  actor_role: 'admin' | 'manager' | 'librarian' | 'student' | 'teacher' | 'search_only' | 'system';
  actor_identifier?: string;
  target_type?: 'circulation' | 'request' | 'book' | 'user' | 'category' | 'system' | 'magazine';
  target_id?: string | number;
  target_title?: string;
  details: {
    borrower_name?: string;
    borrower_id?: string | number;
    borrower_role?: string;
    borrower_phone?: string;
    borrower_grade?: string;

    loan_type?: 'external' | 'internal';
    loan_type_label?: string;

    lender_name?: string;
    lender_role?: string;

    book_title?: string;
    book_barcode?: string;
    book_shelf?: string;
    book_category?: string;

    request_created_at?: string;
    request_approved_at?: string;
    request_rejected_at?: string;
    rejection_reason?: string;

    loan_days?: number;
    due_date?: string;
    return_date?: string;
    is_overdue?: boolean;
    days_overdue?: number;
    fine_amount?: number;

    summary: string;
    extra?: any;
  };
}

export interface DBSavedBook {
  id: number;
  user_id: number;
  book_id: number;
  list_type: 'favorite' | 'read_later';
  created_at: string;
}

class DatabaseManager {
  private pool: Pool | null = null;
  private dbType: 'mysql' | 'local_fallback' = 'local_fallback';
  private connectionMessage = 'لم يتم الاتصال بقاعدة بيانات MySQL الخارجية بعد. يعمل النظام حالياً بنمط التخزين المحلي الآمن.';
  private isInitialized = false;

  // Local fallback storage
  private localUsers: DBUser[] = [];
  private localBooks: DBBook[] = [];
  private localCategories: any[] = [];
  private localLoans: DBBorrowRecord[] = [];
  private localRequests: DBBorrowRequest[] = [];
  private localLogs: DBLog[] = [];
  private localKioskDevices: DBKioskDevice[] = [];
  private localSavedBooks: DBSavedBook[] = [];
  private localMagazines: DBMagazineIssue[] = [];
  private localMagazineReads: DBMagazineRead[] = [];
  private localMagazineQuotes: DBMagazineQuote[] = [];
  private localSettings: Record<string, string> = {
    school_name: 'ثانوية الفيصل',
    library_name: 'مكتبة ثانوية الفيصل',
    default_loan_days: '14',
    max_books_per_student: '3',
    max_renewals: '2',
    fine_per_day: '0.50',
    student_show_settings_btn: 'true',
    student_show_profile: 'true',
    student_allow_profile_edit: 'true',
    student_allow_avatar_change: 'true',
    student_allow_saved_books: 'true',
    student_show_goals: 'true',
    student_allow_goals_edit: 'true',
    student_show_theme: 'true',
    student_allow_theme_change: 'true',
    student_allow_density_change: 'true',
    student_allow_dewey_toggle: 'true',
    student_show_preferences: 'true',
    student_allow_loan_type: 'true',
    student_allow_reminder_days: 'true',
    student_allow_sound_toggle: 'true',
    student_show_card: 'true',
    student_allow_card_customization: 'true',
    portal_allow_card_print: 'true',
    portal_allow_student_requests: 'true',
    student_show_passport: 'true',
    portal_allow_reading_certificate: 'true',
    student_show_password: 'true',
    student_allow_password_change: 'true',
    discord_webhook_url: '',
    discord_daily_backup_enabled: 'false',
    discord_daily_backup_hour: '03',
    discord_daily_backup_last_date: '',
    discord_backup_schedules: '[]',
    discord_daily_backup_last_runs: '{}',
    discord_send_logs: 'true',
    discord_bot_token: '',
    discord_guild_id: '',
    discord_category_id: '',
    discord_channel_loans: '',
    discord_channel_requests: '',
    discord_channel_returns: '',
    discord_channel_books: '',
    discord_channel_categories: '',
    discord_channel_patrons: '',
    discord_channel_security: '',
    discord_channel_system: '',
    discord_channel_backups: '',
    theme_colors_light: '',
    theme_colors_dark: '',
    site_typography_config: '',
    magazines_enabled: 'true',
    magazines_upload_roles: 'admin,manager',
    magazines_quotes_enabled: 'true',
    magazines_quotes_manager_toggle_visible: 'true',
    magazines_quotes_require_auth: 'true',
    magazines_quotes_view_roles: 'admin,manager,librarian',
    magazines_quotes_student_visibility: 'reading_group',
    magazines_quotes_allowed_user_ids: '[]',
    magazines_quotes_blocked_user_ids: '[]',
    magazines_quotes_reviewer_user_id: '',
    magazines_quotes_reviewer_title: 'مراجع الاقتباسات',
    magazines_quotes_pending_view_mode: 'reviewer_and_admin',
    magazines_quotes_pending_view_user_ids: '[]',
    magazines_quotes_allow_manager_delete: 'false',
    magazines_quotes_allow_manager_rereview: 'false',
    magazines_quotes_archive_reasons: JSON.stringify([
      'خطأ لغوي أو إملائي',
      'خارج موضوع المجلة',
      'اقتباس مكرر',
      'معلومات المصدر غير مكتملة',
      'انتهت مدة العرض أو تم نشره',
    ]),
    magazines_quotes_archive_allow_note: 'true',
    magazines_quotes_pledge_enabled: 'true',
    magazines_quotes_pledge_text: 'أتعهد أن المعلومات المرفقة أعلاه صحيحة ودقيقة لغوياً',
    magazines_quotes_notice_text: 'علمًا أنه لن يُعتمد اقتباسك في مجلة الفيصل إذا كان غير دقيق لغوياً',
    magazines_quotes_notice_visible: 'true',
    reading_group_name: 'مجموعة القراءة',
    restrict_external_low_copies_enabled: 'true',
    restrict_external_min_copies: '1',
    restrict_external_copies_basis: 'total',
    restrict_external_allow_staff_override: 'false',
    borrowing_terms_pledge: 'أتعهد أنا المستعير أن أحافظ على الكتاب المعار وسلامته، وأن أعيده للمكتبة قبل انتهاء موعد الاستحقاق.',
    legal_pages_enabled: 'true',
    privacy_policy_enabled: 'true',
    privacy_policy_text: 'نلتزم في مكتبة ثانوية الفيصل بالحفاظ على خصوصية بيانات الطلاب والمعلمين وأعضاء الهيئة التعليمية.\n\n1. البيانات التي يتم حفظها:\nتقتصر البيانات المسجلة على الاسم، ورقم الهوية أو الرقم الأكاديمي، والصف الدراسي، وسجل الاستعارات والاقتباسات المعتمدة لأغراض تنظيم المكتبة فقط.\n\n2. استخدام البيانات:\nتُستخدم هذه المعلومات لتسهيل عمليات البحث، واعتماد طلبات الاستعارة، ومتابعة إرجاع الكتب، ونشر الاقتباسات المعتمدة في مجلة الفيصل وفق الصلاحيات المحددة.\n\n3. حماية المعلومات:\nلا يتم مشاركة بيانات المستعيرين مع أي جهات خارجية، وتقتصر إدارتها على مشرفي المكتبة المخولين فقط.',
    terms_of_use_enabled: 'true',
    terms_of_use_text: 'يخضع استخدام بوابة مكتبة ثانوية الفيصل والخدمات المرتبطة بها للضوابط الآتية:\n\n1. المحافظة على الكتب:\nيلتزم المستعير بالمحافظة على سلامة الكتاب المعار ونظافته وعدم الكتابة عليه أو إتلافه.\n\n2. الالتزام بمواعيد الإعارة:\nتُعاد الكتب المستعارة قبل انتهاء المدة المحددة، وفي حال الاستعارة الداخلية تقتصر القراءة داخل قاعة المكتبة.\n\n3. الاستخدام المسؤول للمنصة:\nيُحظر مشاركة بيانات الدخول مع الغير أو إساءة استخدام نظام طلبات الاستعارة أو إرسال اقتباسات مخالفة للذوق العام أو الدقة اللغوية.',
    help_faq_enabled: 'true',
    help_faq_text: 'أهلاً بك في مركز المساعدة لبوابة مكتبة ثانوية الفيصل:\n\n• كيف أبحث عن كتاب؟\nاستخدم شريط البحث في الصفحة الرئيسية للبحث بالعنوان أو اسم المؤلف أو التصنيف أو رقم الرف والعمود.\n\n• كيف أعرف مكان الكتاب في المكتبة؟\nتظهر بطاقة كل كتاب رقم العمود وحرف الرف والرمز التصنيفي لمساعدتك في الوصول السريع إليه داخل القاعة.\n\n• كيف أطلب استعارة كتاب؟\nسجل دخولك بحسابك المدرسي، ثم اضغط على زر "طلب استعارة" في تفاصيل الكتاب، وسيقوم أمين المكتبة بمراجعة الطلب واعتماده.\n\n• هل واجهت مشكلة في حسابك أو بيانات الدخول؟\nيرجى مراجعة مشرف المكتبة في قاعة مصادر التعلم أو التواصل عبر القنوات الموضحة أدناه.',
    footer_copyright_text: 'جميع الحقوق محفوظة © 2026 مكتبة ثانوية الفيصل',
    footer_creator_ar: '',
    footer_creator_en: ''
  };

  private storageFile = path.join(process.cwd(), 'local-library-db.json');
  private lastLoadedTime = 0;
  private lastStatCheckTime = 0;

  async init() {
    if (!this.isInitialized) {
      // Load initial fallback data first
      await this.initLocalStore();

      // Check if MySQL environment credentials are provided
      const host = process.env.MYSQL_HOST || 'localhost';
      const user = process.env.MYSQL_USER;
      const password = process.env.MYSQL_PASSWORD || '';
      const database = process.env.MYSQL_DATABASE || 'school_library';
      const port = Number(process.env.MYSQL_PORT) || 3306;

      if (user) {
        try {
          console.log(`[DB] محاولة الاتصال بـ MySQL على: ${host}:${port} (قاعدة البيانات: ${database})...`);
          const testPool = mysql.createPool({
            host,
            port,
            user,
            password,
            database,
            waitForConnections: true,
            connectionLimit: 10,
            queueLimit: 0,
            connectTimeout: 4000
          });

          // Test ping
          await testPool.query('SELECT 1');
          this.pool = testPool;
          this.dbType = 'mysql';
          this.connectionMessage = `متصل بنجاح بقاعدة بيانات MySQL على السيرفر: ${host}`;
          console.log(`[DB] ✅ ${this.connectionMessage}`);

          // Ensure tables exist or initialize
          await this.ensureMySQLTables();
        } catch (err: any) {
          console.warn(`[DB] ⚠️ تعذر الاتصال بـ MySQL (${err.message}). جاري الانتقال لنمط التخزين المحلي الاحتياطي.`);
          this.dbType = 'local_fallback';
          this.connectionMessage = `تعذر الاتصال بـ MySQL (${err.code || err.message}). يعمل النظام الآن في نمط التخزين المحلي مع جاهزية كاملة للـ VPS.`;
        }
      } else {
        console.log(`[DB] لم يتم تعيين MYSQL_USER في البيئة. يعمل النظام بنمط التخزين المحلي المتكامل (جاهز للربط مع MySQL على الـ VPS).`);
      }

      this.isInitialized = true;
    }

    // Always reload latest state from file if external scripts modified it
    this.reloadLocalStore();
  }

  private reloadLocalStore() {
    if (this.dbType === 'mysql') return;
    const now = Date.now();
    if (this.isInitialized && now - this.lastStatCheckTime < 1500) {
      return;
    }
    this.lastStatCheckTime = now;
    if (!fs.existsSync(this.storageFile)) {
      if (this.lastLoadedTime > 0) {
        console.log('[DB] تم حذف ملف local-library-db.json من السيرفر، جاري تفريغ الكتب من الذاكرة.');
        this.localBooks = [];
        this.localCategories = [];
        this.localLoans = [];
        this.localRequests = [];
        this.lastLoadedTime = 0;
      }
      return;
    }
    try {
      const stats = fs.statSync(this.storageFile);
      if (stats.mtimeMs > this.lastLoadedTime) {
        const raw = fs.readFileSync(this.storageFile, 'utf-8');
        const data = JSON.parse(raw);
        this.localUsers = (data.users || []).map((u: any) => this.normalizeUser(u));
        this.localBooks = sortBooksByShelfLocation(data.books || []);
        this.localCategories = data.categories || [];
        this.localLoans = data.loans || [];
        this.localRequests = data.requests || [];
        this.localLogs = data.logs || [];
        this.localKioskDevices = data.kioskDevices || [];
        this.localSavedBooks = data.savedBooks || [];
        this.localMagazines = Array.isArray(data.magazines) ? data.magazines : [];
        this.localMagazineReads = Array.isArray(data.magazineReads) ? data.magazineReads : [];
        this.localMagazineQuotes = Array.isArray(data.magazineQuotes) ? data.magazineQuotes : [];
        this.localSettings = { ...this.localSettings, ...data.settings };
        this.lastLoadedTime = stats.mtimeMs;
      }
    } catch (e) {
      console.error('Error reloading local db:', e);
    }
  }

  private async initLocalStore() {
    if (fs.existsSync(this.storageFile)) {
      try {
        const raw = fs.readFileSync(this.storageFile, 'utf-8');
        const data = JSON.parse(raw);
        // Check if data contains old placeholder usernames or missing requests
        const hasLegacyNames = (data.users || []).some((u: any) => u.username === 'sultan2024' || u.full_name?.includes('القحطاني'));
        if (!hasLegacyNames && data.requests) {
          this.localUsers = (data.users || []).map((u: any) => this.normalizeUser(u));
          this.localBooks = sortBooksByShelfLocation(data.books || []);
          const rawCats = Array.isArray(data.categories) ? data.categories : [];
          this.localCategories = rawCats.filter((c: any) => c && c.id && c.name && String(c.name).trim());
          this.localLoans = data.loans || [];
          this.localRequests = data.requests || [];
          this.localLogs = data.logs || [];
          this.localKioskDevices = data.kioskDevices || [];
          this.localSavedBooks = data.savedBooks || [];
          this.localMagazines = Array.isArray(data.magazines) ? data.magazines : [];
          this.localMagazineReads = Array.isArray(data.magazineReads) ? data.magazineReads : [];
          this.localMagazineQuotes = Array.isArray(data.magazineQuotes) ? data.magazineQuotes : [];
          this.localSettings = { ...this.localSettings, ...data.settings };
          this.lastLoadedTime = fs.statSync(this.storageFile).mtimeMs;
          return;
        }
      } catch (e) {
        console.error('Error reading local db file, re-seeding:', e);
      }
    }

    // Seed clean defaults for Faisal High School
    this.localUsers = await getSeedUsers();
    this.localBooks = INITIAL_BOOKS.map((b) => ({
      ...b,
      category_name: this.localCategories.find((c) => c.id === b.category_id)?.name,
      created_at: new Date().toISOString()
    }));
    this.localCategories = [];
    this.localLoans = INITIAL_BORROW_RECORDS.map((l) => ({ ...l }));
    this.localRequests = INITIAL_BORROW_REQUESTS.map((r) => ({ ...r }));
    this.localLogs = [];
    this.localSavedBooks = [];
    this.localMagazines = [];
    this.localMagazineReads = [];
    this.localMagazineQuotes = [];
    this.saveLocalStore();
  }

  private isTeacherAccount(u?: { role?: string; is_teacher?: any } | null): boolean {
    return Boolean(u && (u.role === 'teacher' || Boolean(u.is_teacher)));
  }

  private getBorrowerRoleLabel(u?: { role?: string; is_teacher?: any } | null): string {
    if (!u) return 'طالب';
    const isTeacher = Boolean(u.is_teacher);
    if (u.role === 'student') return isTeacher ? 'معلم' : 'طالب';
    if (u.role === 'teacher') return 'معلم';
    if (u.role === 'manager') return isTeacher ? 'مسؤول مكتبة · معلم' : 'مسؤول مكتبة';
    if (u.role === 'librarian') return isTeacher ? 'أمين مكتبة · معلم' : 'أمين مكتبة';
    if (u.role === 'admin') return isTeacher ? 'مشرف عام · معلم' : 'مشرف عام';
    return isTeacher ? 'معلم' : (u.role || 'طالب');
  }

  private normalizeUser(row: any): DBUser {
    const isTeacher = row?.role === 'teacher' || (Boolean(row?.is_teacher) && row?.role !== 'student');
    const isSearchOnly = row?.role === 'search_only' || Boolean(row?.is_search_only);
    const loginEnabled = row?.login_enabled === undefined || row?.login_enabled === null ? true : Boolean(row.login_enabled);
    const cleanGrade = isTeacher ? '' : (row?.grade_section || '');
    return {
      ...row,
      is_teacher: isTeacher,
      is_search_only: isSearchOnly,
      is_reading_group: Boolean(row?.is_reading_group),
      login_enabled: loginEnabled,
      grade_section: cleanGrade,
      avatar_url: typeof row?.avatar_url === 'string' ? row.avatar_url : '',
    };
  }

  getUserSync(idOrUsername: number | string): DBUser | null {
    if (!idOrUsername) return null;
    this.reloadLocalStore();
    if (typeof idOrUsername === 'number' || (!isNaN(Number(idOrUsername)) && String(idOrUsername).trim() !== '')) {
      const numId = Number(idOrUsername);
      const byId = this.localUsers.find((u) => u.id === numId);
      if (byId) return byId;
    }
    const needle = String(idOrUsername).trim().toLowerCase();
    return this.localUsers.find((u) => (u.username && u.username.toLowerCase() === needle) || (u.student_id && u.student_id.toLowerCase() === needle)) || null;
  }

  // --- Audit Trail & System Logs ---
  async addLog(logData: {
    action_type: DBLogActionType;
    actor_id?: number;
    actor_name: string;
    actor_role: 'admin' | 'manager' | 'librarian' | 'student' | 'teacher' | 'search_only' | 'system';
    actor_identifier?: string;
    target_type?: 'circulation' | 'request' | 'book' | 'user' | 'category' | 'system' | 'magazine';
    target_id?: string | number;
    target_title?: string;
    details: {
      loan_type?: 'external' | 'internal';
      loan_type_label?: string;
      borrower_name?: string;
      borrower_id?: string | number;
      borrower_role?: string;
      borrower_phone?: string;
      borrower_grade?: string;
      lender_name?: string;
      lender_role?: string;
      book_title?: string;
      book_barcode?: string;
      book_shelf?: string;
      book_category?: string;
      request_created_at?: string;
      request_approved_at?: string;
      request_rejected_at?: string;
      rejection_reason?: string;
      loan_days?: number;
      due_date?: string;
      return_date?: string;
      is_overdue?: boolean;
      days_overdue?: number;
      fine_amount?: number;
      summary: string;
      extra?: any;
    };
    timestamp?: string;
  }, discordExtra?: { avatar_url?: string }): Promise<DBLog> {
    await this.init();
    const newLog: DBLog = {
      id: `LOG-${Date.now()}-${Math.floor(Math.random() * 900 + 100)}`,
      timestamp: logData.timestamp || new Date().toISOString(),
      action_type: logData.action_type,
      actor_id: logData.actor_id,
      actor_name: logData.actor_name || 'النظام',
      actor_role: logData.actor_role || 'system',
      actor_identifier: logData.actor_identifier,
      target_type: logData.target_type,
      target_id: logData.target_id,
      target_title: logData.target_title,
      details: logData.details
    };

    this.localLogs.unshift(newLog);
    if (this.localLogs.length > 2000) {
      this.localLogs = this.localLogs.slice(0, 2000);
    }
    this.saveLocalStore();

    // Also persist to MySQL audit_logs when MySQL is active
    if (this.dbType === 'mysql' && this.pool) {
      this.pool
        .query(
          `INSERT INTO audit_logs (id, timestamp, action_type, actor_id, actor_name, actor_role, actor_identifier, target_type, target_id, target_title, details)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE details = VALUES(details)`,
          [
            newLog.id,
            newLog.timestamp,
            newLog.action_type,
            newLog.actor_id ?? null,
            newLog.actor_name,
            newLog.actor_role,
            newLog.actor_identifier ?? null,
            newLog.target_type ?? null,
            newLog.target_id !== undefined ? String(newLog.target_id) : null,
            newLog.target_title ?? null,
            JSON.stringify(newLog.details || {}),
          ]
        )
        .catch((err) => {
          console.warn('[DB] Failed to persist log to MySQL audit_logs:', err?.message || err);
        });
    }

    // Background asynchronous dispatch to Discord Bot channel (or Webhook fallback for avatar updates)
    try {
      const botToken = this.localSettings.discord_bot_token;
      const sendLogsEnabled = this.localSettings.discord_send_logs !== 'false';
      const hasAvatarBotChannel = Boolean(
        this.localSettings.discord_channel_patrons ||
          this.localSettings.discord_channel_security ||
          this.localSettings.discord_channel_system ||
          this.localSettings.discord_channel_loans
      );

      const discordLogPayload = discordExtra?.avatar_url
        ? {
            ...newLog,
            details: {
              ...(newLog.details || {}),
              extra: {
                ...(newLog.details?.extra || {}),
                avatar_url: discordExtra.avatar_url,
              },
            },
          }
        : newLog;

      if (botToken && sendLogsEnabled) {
        routeLogToBotChannel(
          botToken,
          {
            loans: this.localSettings.discord_channel_loans,
            requests: this.localSettings.discord_channel_requests,
            returns: this.localSettings.discord_channel_returns,
            books: this.localSettings.discord_channel_books,
            categories: this.localSettings.discord_channel_categories,
            patrons: this.localSettings.discord_channel_patrons,
            security: this.localSettings.discord_channel_security,
            system: this.localSettings.discord_channel_system,
            backups: this.localSettings.discord_channel_backups,
          },
          discordLogPayload
        ).catch(() => {});
      }

      if (newLog.action_type === 'user_avatar_updated' && sendLogsEnabled && (!botToken || !hasAvatarBotChannel)) {
        const webhookUrl = (this.localSettings.discord_webhook_url || process.env.DISCORD_WEBHOOK_URL || '').trim();
        const avatarLink = String(discordExtra?.avatar_url || '').trim();
        const hasHttpAvatar = Boolean(avatarLink && /^https?:\/\//i.test(avatarLink));
        if (webhookUrl) {
          const isRemoved = newLog.details?.extra?.avatar_action === 'removed';
          sendDiscordNotification(webhookUrl, '', [
            {
              title: isRemoved ? '🗑️ إزالة الصورة الشخصية للحساب' : '🖼️ تحديث الصورة الشخصية للحساب',
              description: String(newLog.details?.summary || 'تحديث الصورة الشخصية').slice(0, 1900),
              ...(hasHttpAvatar ? { url: avatarLink, image: { url: avatarLink } } : {}),
              color: 0x06b6d4,
              fields: [
                { name: '👤 المنفذ', value: `${newLog.actor_name} (${newLog.actor_role})`, inline: true },
                { name: '🎯 الهدف', value: String(newLog.target_title || '—').slice(0, 200), inline: true },
                ...(hasHttpAvatar ? [{ name: '🔗 رابط الصورة', value: avatarLink.slice(0, 1000), inline: false }] : []),
                { name: '🕒 التوقيت', value: new Date(newLog.timestamp).toLocaleString('ar-SA'), inline: true },
              ],
              footer: { text: `مركز مصادر التعلم • ثانوية الفيصل • ${newLog.id}` },
              timestamp: newLog.timestamp,
            },
          ]).catch(() => {});
        }
      }
    } catch {}

    return newLog;
  }

  async getLogs(callerRole: string, options?: { search?: string; actionType?: string; limit?: number }): Promise<DBLog[]> {
    await this.init();

    // 1. RBAC check: staff (admin, manager, librarian)
    if (callerRole !== 'admin' && callerRole !== 'manager' && callerRole !== 'librarian') {
      return [];
    }

    let list: DBLog[] = this.localLogs;

    if (this.dbType === 'mysql' && this.pool) {
      try {
        const [rows] = await this.pool.query<any[]>(
          'SELECT id, timestamp, action_type, actor_id, actor_name, actor_role, actor_identifier, target_type, target_id, target_title, details FROM audit_logs ORDER BY timestamp DESC LIMIT 2000'
        );
        if (Array.isArray(rows) && rows.length > 0) {
          const mysqlLogs: DBLog[] = rows.map((r) => {
            let parsedDetails: any = { summary: r.action_type };
            try {
              parsedDetails = typeof r.details === 'string' ? JSON.parse(r.details) : (r.details || parsedDetails);
            } catch {}
            return {
              id: r.id,
              timestamp: r.timestamp,
              action_type: r.action_type,
              actor_id: r.actor_id ?? undefined,
              actor_name: r.actor_name,
              actor_role: r.actor_role,
              actor_identifier: r.actor_identifier ?? undefined,
              target_type: r.target_type ?? undefined,
              target_id: r.target_id ?? undefined,
              target_title: r.target_title ?? undefined,
              details: parsedDetails,
            };
          });
          // Merge any newer in-memory localLogs not yet flushed
          const seenIds = new Set(mysqlLogs.map((l) => l.id));
          const unsyncedLocal = this.localLogs.filter((l) => !seenIds.has(l.id));
          list = [...unsyncedLocal, ...mysqlLogs].sort(
            (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
          );
        }
      } catch (err: any) {
        console.warn('[DB] Reading audit_logs from MySQL failed, using localLogs:', err?.message);
      }
    }

    // 2. Strict stealth isolation for logs:
    // Only callers with role 'admin' can view logs performed by or referencing 'admin'.
    // Managers, librarians, and all other users see logs without any admin footprint.
    if (callerRole !== 'admin') {
      list = list.filter((log) => {
        if (log.actor_role === 'admin') return false;
        if (log.details?.lender_role === 'admin') return false;
        if (log.details?.borrower_role === 'admin') return false;
        return true;
      });
    }

    // 3. Search filter if provided
    if (options?.search && options.search.trim()) {
      const q = options.search.trim().toLowerCase();
      list = list.filter((log) => {
        const s = (log.details?.summary || '').toLowerCase();
        const b = (log.details?.book_title || '').toLowerCase();
        const bc = (log.details?.book_barcode || '').toLowerCase();
        const bn = (log.details?.borrower_name || '').toLowerCase();
        const ln = (log.details?.lender_name || '').toLowerCase();
        const an = (log.actor_name || '').toLowerCase();
        return s.includes(q) || b.includes(q) || bc.includes(q) || bn.includes(q) || ln.includes(q) || an.includes(q);
      });
    }

    // 4. Action Type filter
    if (options?.actionType && options.actionType !== 'all') {
      list = list.filter((log) => log.action_type === options.actionType);
    }

    const limit = options?.limit || 500;
    return list.slice(0, limit);
  }

  private saveLocalStore() {
    try {
      fs.writeFileSync(
        this.storageFile,
        JSON.stringify({
          users: this.localUsers,
          books: this.localBooks,
          categories: this.localCategories,
          loans: this.localLoans,
          requests: this.localRequests,
          logs: this.localLogs,
          kioskDevices: this.localKioskDevices,
          savedBooks: this.localSavedBooks,
          magazines: this.localMagazines,
          magazineReads: this.localMagazineReads,
          magazineQuotes: this.localMagazineQuotes,
          settings: this.localSettings
        }),
        'utf-8'
      );
      this.lastLoadedTime = fs.statSync(this.storageFile).mtimeMs;
      this.lastStatCheckTime = Date.now();
    } catch (e) {
      console.error('Error saving local db file:', e);
    }
  }

  private async ensureMySQLTables() {
    if (!this.pool) return;
    try {
      // Check if users table exists
      const [rows] = await this.pool.query<any[]>(
        "SELECT COUNT(*) as cnt FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = 'users'"
      );
      if (rows[0].cnt === 0) {
        console.log('[DB] الجداول غير موجودة في MySQL، جاري إنشاؤها من schema.sql...');
        const schemaPath = path.join(process.cwd(), 'schema.sql');
        if (fs.existsSync(schemaPath)) {
          const sql = fs.readFileSync(schemaPath, 'utf-8');
          // Execute statements
          const statements = sql
            .split(';')
            .map((s) => s.trim())
            .filter((s) => s.length > 5);
          for (const statement of statements) {
            await this.pool.query(statement);
          }
          console.log('[DB] تم بناء جداول MySQL بنجاح.');
        }
      } else {
        // Run safe column migrations for existing tables
        try {
          await this.pool.query("ALTER TABLE users MODIFY COLUMN role ENUM('admin', 'manager', 'librarian', 'student', 'teacher', 'search_only') NOT NULL DEFAULT 'student'");
        } catch (_) {}
        try {
          await this.pool.query("ALTER TABLE users ADD COLUMN is_search_only TINYINT(1) NOT NULL DEFAULT 0");
        } catch (_) {}
        try {
          await this.pool.query("ALTER TABLE users ADD COLUMN login_enabled TINYINT(1) NOT NULL DEFAULT 1");
        } catch (_) {}
        try {
          await this.pool.query("ALTER TABLE users ADD COLUMN is_teacher TINYINT(1) NOT NULL DEFAULT 0");
        } catch (_) {}
        try {
          await this.pool.query("ALTER TABLE users ADD COLUMN is_reading_group TINYINT(1) NOT NULL DEFAULT 0");
        } catch (_) {}
        try {
          await this.pool.query("ALTER TABLE users ADD COLUMN avatar_url MEDIUMTEXT NULL");
        } catch (_) {}
      }

      // Ensure user_saved_books table exists for favorites & read_later lists
      try {
        await this.pool.query(`
          CREATE TABLE IF NOT EXISTS user_saved_books (
            id INT AUTO_INCREMENT PRIMARY KEY,
            user_id INT NOT NULL,
            book_id INT NOT NULL,
            list_type ENUM('favorite', 'read_later') NOT NULL,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            UNIQUE KEY uq_user_book_list (user_id, book_id, list_type)
          ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        `);
      } catch (_) {}

      // Ensure audit_logs table exists
      try {
        await this.pool.query(`
          CREATE TABLE IF NOT EXISTS audit_logs (
            id VARCHAR(64) PRIMARY KEY,
            timestamp VARCHAR(40) NOT NULL,
            action_type VARCHAR(60) NOT NULL,
            actor_id INT NULL,
            actor_name VARCHAR(150) NOT NULL,
            actor_role VARCHAR(40) NOT NULL,
            actor_identifier VARCHAR(120) NULL,
            target_type VARCHAR(40) NULL,
            target_id VARCHAR(120) NULL,
            target_title VARCHAR(255) NULL,
            details LONGTEXT NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            INDEX idx_logs_ts (timestamp),
            INDEX idx_logs_action (action_type),
            INDEX idx_logs_role (actor_role)
          ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        `);
      } catch (_) {}

      // Ensure site_settings table exists for global typography, colors & library policies
      try {
        await this.pool.query(`
          CREATE TABLE IF NOT EXISTS site_settings (
            setting_key VARCHAR(120) PRIMARY KEY,
            setting_value LONGTEXT NOT NULL,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
          ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        `);
        const [settingRows] = await this.pool.query<any[]>('SELECT setting_key, setting_value FROM site_settings');
        if (Array.isArray(settingRows) && settingRows.length > 0) {
          const loaded: Record<string, string> = {};
          for (const r of settingRows) {
            if (r?.setting_key) {
              loaded[String(r.setting_key)] = r.setting_value !== null && r.setting_value !== undefined ? String(r.setting_value) : '';
            }
          }
          this.localSettings = { ...this.localSettings, ...loaded };
        }
      } catch (_) {}

      // Ensure magazines table exists for Al-Faisal Weekly Magazine PDFs
      try {
        await this.pool.query(`
          CREATE TABLE IF NOT EXISTS magazines (
            id INT AUTO_INCREMENT PRIMARY KEY,
            title VARCHAR(255) NOT NULL,
            issue_number VARCHAR(60) NOT NULL,
            issue_date DATE NOT NULL,
            hijri_date VARCHAR(80) NULL,
            topic VARCHAR(160) NULL,
            summary TEXT NULL,
            file_name VARCHAR(255) NOT NULL,
            stored_file_name VARCHAR(255) NOT NULL UNIQUE,
            file_size BIGINT NOT NULL DEFAULT 0,
            is_featured TINYINT(1) NOT NULL DEFAULT 0,
            uploaded_by VARCHAR(120) NULL,
            uploaded_by_id INT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            INDEX idx_magazine_issue_date (issue_date),
            INDEX idx_magazine_featured (is_featured)
          ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        `);
      } catch (_) {}

      // Ensure magazine_reads table exists (unique read per account & per visitor)
      try {
        await this.pool.query(`
          CREATE TABLE IF NOT EXISTS magazine_reads (
            id INT AUTO_INCREMENT PRIMARY KEY,
            magazine_id INT NOT NULL,
            user_id INT NULL,
            visitor_key VARCHAR(120) NULL,
            reader_name VARCHAR(140) NULL,
            reader_role VARCHAR(40) NULL,
            reader_grade VARCHAR(100) NULL,
            read_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            UNIQUE KEY uq_magazine_user_read (magazine_id, user_id),
            UNIQUE KEY uq_magazine_visitor_read (magazine_id, visitor_key),
            INDEX idx_mr_magazine_id (magazine_id),
            INDEX idx_mr_user_id (user_id)
          ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        `);
      } catch (_) {}

      // Ensure magazine_quotes table exists for Al-Faisal Magazine Quotes
      try {
        await this.pool.query(`
          CREATE TABLE IF NOT EXISTS magazine_quotes (
            id INT AUTO_INCREMENT PRIMARY KEY,
            quote_text TEXT NOT NULL,
            book_title VARCHAR(220) NULL,
            quote_source VARCHAR(180) NULL,
            quote_category VARCHAR(120) NULL,
            magazine_id INT NULL,
            issue_number VARCHAR(60) NULL,
            issue_title VARCHAR(255) NULL,
            page_number VARCHAR(40) NULL,
            submitted_by_name VARCHAR(140) NOT NULL,
            class_grade VARCHAR(10) NULL,
            class_section VARCHAR(10) NULL,
            submitted_by_grade VARCHAR(100) NULL,
            submitted_by_user_id INT NULL,
            submitted_by_role VARCHAR(40) NULL,
            image_url VARCHAR(600) NULL,
            reviewed_by VARCHAR(140) NULL,
            reviewed_by_id INT NULL,
            reviewed_by_role VARCHAR(40) NULL,
            reviewed_by_title VARCHAR(120) NULL,
            reviewed_at VARCHAR(64) NULL,
            rejection_reason TEXT NULL,
            allow_resubmit TINYINT(1) NOT NULL DEFAULT 0,
            revision_count INT NOT NULL DEFAULT 0,
            last_resubmitted_at VARCHAR(64) NULL,
            needs_higher_review TINYINT(1) NOT NULL DEFAULT 0,
            returned_for_review_by VARCHAR(140) NULL,
            returned_for_review_by_id INT NULL,
            returned_for_review_by_role VARCHAR(40) NULL,
            returned_for_review_at VARCHAR(64) NULL,
            returned_for_review_reason TEXT NULL,
            deleted_by_student TINYINT(1) NOT NULL DEFAULT 0,
            deleted_by_student_at VARCHAR(64) NULL,
            archived_by VARCHAR(140) NULL,
            archived_by_id INT NULL,
            archived_by_role VARCHAR(40) NULL,
            archived_at VARCHAR(64) NULL,
            archive_reason TEXT NULL,
            archive_reason_preset VARCHAR(220) NULL,
            archive_note TEXT NULL,
            status ENUM('pending_review', 'approved', 'rejected', 'hidden') NOT NULL DEFAULT 'pending_review',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            INDEX idx_mq_status (status),
            INDEX idx_mq_created_at (created_at),
            INDEX idx_mq_magazine_id (magazine_id)
          ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        `);
        const extraQuoteCols: Array<{ col: string; ddl: string }> = [
          { col: 'book_title', ddl: 'VARCHAR(220) NULL AFTER quote_text' },
          { col: 'quote_category', ddl: 'VARCHAR(120) NULL AFTER quote_source' },
          { col: 'class_grade', ddl: 'VARCHAR(10) NULL AFTER submitted_by_name' },
          { col: 'class_section', ddl: 'VARCHAR(10) NULL AFTER class_grade' },
          { col: 'image_url', ddl: 'VARCHAR(600) NULL AFTER submitted_by_role' },
          { col: 'reviewed_by', ddl: 'VARCHAR(140) NULL AFTER image_url' },
          { col: 'reviewed_by_id', ddl: 'INT NULL AFTER reviewed_by' },
          { col: 'reviewed_by_role', ddl: 'VARCHAR(40) NULL AFTER reviewed_by_id' },
          { col: 'reviewed_by_title', ddl: 'VARCHAR(120) NULL AFTER reviewed_by_role' },
          { col: 'reviewed_at', ddl: 'VARCHAR(64) NULL AFTER reviewed_by_title' },
          { col: 'rejection_reason', ddl: 'TEXT NULL AFTER reviewed_at' },
          { col: 'allow_resubmit', ddl: 'TINYINT(1) NOT NULL DEFAULT 0 AFTER rejection_reason' },
          { col: 'revision_count', ddl: 'INT NOT NULL DEFAULT 0 AFTER allow_resubmit' },
          { col: 'last_resubmitted_at', ddl: 'VARCHAR(64) NULL AFTER revision_count' },
          { col: 'deleted_by_student', ddl: 'TINYINT(1) NOT NULL DEFAULT 0 AFTER last_resubmitted_at' },
          { col: 'deleted_by_student_at', ddl: 'VARCHAR(64) NULL AFTER deleted_by_student' },
          { col: 'archived_by', ddl: 'VARCHAR(140) NULL AFTER deleted_by_student_at' },
          { col: 'archived_by_id', ddl: 'INT NULL AFTER archived_by' },
          { col: 'archived_by_role', ddl: 'VARCHAR(40) NULL AFTER archived_by_id' },
          { col: 'archived_at', ddl: 'VARCHAR(64) NULL AFTER archived_by_role' },
          { col: 'archive_reason', ddl: 'TEXT NULL AFTER archived_at' },
          { col: 'archive_reason_preset', ddl: 'VARCHAR(220) NULL AFTER archive_reason' },
          { col: 'archive_note', ddl: 'TEXT NULL AFTER archive_reason_preset' },
          { col: 'needs_higher_review', ddl: 'TINYINT(1) NOT NULL DEFAULT 0' },
          { col: 'returned_for_review_by', ddl: 'VARCHAR(140) NULL' },
          { col: 'returned_for_review_by_id', ddl: 'INT NULL' },
          { col: 'returned_for_review_by_role', ddl: 'VARCHAR(40) NULL' },
          { col: 'returned_for_review_at', ddl: 'VARCHAR(64) NULL' },
          { col: 'returned_for_review_reason', ddl: 'TEXT NULL' },
        ];
        for (const item of extraQuoteCols) {
          try {
            const [cols]: any = await this.pool.query(`SHOW COLUMNS FROM magazine_quotes LIKE ?`, [item.col]);
            if (!Array.isArray(cols) || cols.length === 0) {
              await this.pool.query(`ALTER TABLE magazine_quotes ADD COLUMN \`${item.col}\` ${item.ddl}`);
            }
          } catch (_) {}
        }
        try {
          await this.pool.query(
            `ALTER TABLE magazine_quotes MODIFY COLUMN status ENUM('pending_review', 'approved', 'rejected', 'hidden') NOT NULL DEFAULT 'pending_review'`
          );
        } catch (_) {}
      } catch (_) {}
    } catch (e) {
      console.error('[DB] Error verifying MySQL tables:', e);
    }
  }

  getStatus() {
    return {
      db_type: this.dbType,
      is_connected: this.dbType === 'mysql',
      host: process.env.MYSQL_HOST || 'localhost',
      database: process.env.MYSQL_DATABASE || 'school_library',
      message: this.connectionMessage
    };
  }

  // --- Users & Patrons ---
  async getUserByUsername(username: string): Promise<DBUser | null> {
    await this.init();
    if (this.dbType === 'mysql' && this.pool) {
      const [rows] = await this.pool.query<any[]>('SELECT * FROM users WHERE username = ? LIMIT 1', [username]);
      return rows[0] ? this.normalizeUser(rows[0]) : null;
    }
    const found = this.localUsers.find((u) => u.username.toLowerCase() === username.toLowerCase());
    return found ? this.normalizeUser(found) : null;
  }

  async getUserByExactStudentId(studentId: string): Promise<DBUser | null> {
    await this.init();
    const clean = studentId.trim().toLowerCase();
    if (!clean) return null;
    if (this.dbType === 'mysql' && this.pool) {
      const [rows] = await this.pool.query<any[]>(
        'SELECT * FROM users WHERE LOWER(student_id) = ? LIMIT 1',
        [clean]
      );
      return rows[0] ? this.normalizeUser(rows[0]) : null;
    }
    const found = this.localUsers.find((u) => u.student_id && u.student_id.trim().toLowerCase() === clean);
    return found ? this.normalizeUser(found) : null;
  }

  async getUserById(id: number): Promise<DBUser | null> {
    await this.init();
    if (this.dbType === 'mysql' && this.pool) {
      const [rows] = await this.pool.query<any[]>('SELECT * FROM users WHERE id = ? LIMIT 1', [id]);
      return rows[0] ? this.normalizeUser(rows[0]) : null;
    }
    this.reloadLocalStore();
    const found = this.localUsers.find((u) => u.id === id);
    return found ? this.normalizeUser(found) : null;
  }

  private normalizeSearchDigits(val: string): string {
    return val
      .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
      .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
  }

  async getUserByBarcodeOrStudentId(identifier: string): Promise<DBUser | null> {
    await this.init();
    const cleanId = this.normalizeSearchDigits(String(identifier || '')).trim().toLowerCase();
    if (!cleanId) return null;
    const digitsOnly = cleanId.replace(/[^0-9]/g, '');
    const isNum = !isNaN(Number(cleanId)) && Number(cleanId) > 0;

    if (this.dbType === 'mysql' && this.pool) {
      const [rows] = await this.pool.query<any[]>(
        `SELECT * FROM users WHERE TRIM(LOWER(student_id)) = ? OR TRIM(LOWER(barcode)) = ? OR TRIM(LOWER(username)) = ? OR TRIM(LOWER(full_name)) = ? OR TRIM(phone) = ? OR REPLACE(REPLACE(phone, "-", ""), " ", "") = ? ${isNum ? 'OR id = ?' : ''} LIMIT 1`,
        isNum ? [cleanId, cleanId, cleanId, cleanId, cleanId, digitsOnly || cleanId, Number(cleanId)] : [cleanId, cleanId, cleanId, cleanId, cleanId, digitsOnly || cleanId]
      );
      return rows[0] ? this.normalizeUser(rows[0]) : null;
    }
    this.reloadLocalStore();
    const norm = (s?: string | null) =>
      s ? this.normalizeSearchDigits(String(s)).trim().toLowerCase() : '';
    const found =
      this.localUsers.find(
        (u) =>
          (u.student_id && norm(u.student_id) === cleanId) ||
          (u.barcode && norm(u.barcode) === cleanId) ||
          norm(u.username) === cleanId ||
          norm(u.full_name) === cleanId ||
          String(u.id) === cleanId ||
          (u.phone && (
            norm(u.phone) === cleanId ||
            (digitsOnly.length >= 7 &&
              this.normalizeSearchDigits(u.phone).replace(/[^0-9]/g, '').endsWith(digitsOnly.slice(-9)))
          ))
      ) || null;
    return found ? this.normalizeUser(found) : null;
  }

  async createUser(
    data: Partial<DBUser>,
    callerInfo?: { name?: string; role?: any; id?: number }
  ): Promise<DBUser> {
    await this.init();
    const cleanStudentId = typeof data.student_id === 'string' ? data.student_id.trim() : '';
    const barcode = data.barcode || (data.role === 'student' ? `PATRON-${cleanStudentId || Math.floor(100000 + Math.random() * 900000)}` : `STAFF-${Math.floor(1000 + Math.random() * 9000)}`);
    const maxLimit = data.max_borrow_limit || (data.role === 'student' ? 3 : 10);
    const createdAt = new Date().toISOString();

    const finalRole = data.role || 'student';
    const isTeacher = finalRole === 'teacher' || (Boolean(data.is_teacher) && finalRole !== 'student');
    const cleanGradeSection = isTeacher ? '' : (data.grade_section || '');
    const loginEnabledVal = data.login_enabled !== undefined ? Boolean(data.login_enabled) : true;
    const isSearchOnlyVal = data.is_search_only !== undefined ? Boolean(data.is_search_only) : false;
    const isReadingGroupVal = data.is_reading_group !== undefined ? Boolean(data.is_reading_group) : false;

    const cleanAvatarUrl = typeof data.avatar_url === 'string' ? data.avatar_url.trim() : '';

    let createdUser: DBUser;
    if (this.dbType === 'mysql' && this.pool) {
      const [res]: any = await this.pool.query(
        `INSERT INTO users (username, password_hash, full_name, role, student_id, grade_section, phone, email, barcode, max_borrow_limit, status, login_enabled, is_search_only, is_teacher, is_reading_group, avatar_url)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          data.username,
          data.password_hash,
          data.full_name,
          finalRole,
          cleanStudentId || null,
          cleanGradeSection || null,
          data.phone || null,
          data.email || null,
          barcode,
          maxLimit,
          data.status || 'active',
          loginEnabledVal ? 1 : 0,
          isSearchOnlyVal ? 1 : 0,
          isTeacher ? 1 : 0,
          isReadingGroupVal ? 1 : 0,
          cleanAvatarUrl || null
        ]
      );
      createdUser = (await this.getUserById(res.insertId))!;
    } else {
      const newId = this.localUsers.length > 0 ? Math.max(...this.localUsers.map((u) => u.id)) + 1 : 1;
      const newUser: DBUser = {
        id: newId,
        username: data.username!,
        password_hash: data.password_hash!,
        full_name: data.full_name!,
        role: finalRole,
        student_id: cleanStudentId || undefined,
        grade_section: cleanGradeSection,
        phone: data.phone,
        email: data.email,
        barcode,
        max_borrow_limit: maxLimit,
        status: data.status || 'active',
        login_enabled: loginEnabledVal,
        is_search_only: isSearchOnlyVal,
        is_teacher: isTeacher,
        is_reading_group: isReadingGroupVal,
        avatar_url: cleanAvatarUrl || '',
        created_at: createdAt
      };
      this.localUsers.push(newUser);
      this.saveLocalStore();
      createdUser = newUser;
    }

    const roleLabel = this.getBorrowerRoleLabel(createdUser);
    this.addLog({
      action_type: 'user_created',
      actor_id: callerInfo?.id,
      actor_name: callerInfo?.name || (callerInfo?.role === 'admin' ? 'المشرف العام' : 'مسؤول المكتبة'),
      actor_role: callerInfo?.role || 'manager',
      target_type: 'user',
      target_id: createdUser.id,
      target_title: createdUser.full_name,
      details: {
        borrower_name: createdUser.full_name,
        borrower_id: createdUser.student_id,
        borrower_role: roleLabel,
        borrower_phone: createdUser.phone,
        borrower_grade: isTeacher ? undefined : createdUser.grade_section,
        summary: `تم إنشاء حساب مستخدم جديد "${createdUser.full_name}" برتبة (${roleLabel}) بواسطة (${callerInfo?.name || 'مسؤول المكتبة'}).`
      }
    }).catch(() => {});

    return createdUser;
  }

  async updateUserRoleAndPassword(id: number, role: 'admin' | 'manager' | 'librarian' | 'student' | 'teacher', passwordHash: string, fullName?: string, email?: string) {
    await this.init();
    if (this.dbType === 'mysql' && this.pool) {
      await this.pool.query(
        'UPDATE users SET role = ?, password_hash = ?, full_name = COALESCE(?, full_name), email = COALESCE(?, email) WHERE id = ?',
        [role, passwordHash, fullName || null, email || null, id]
      );
      return;
    }
    const user = this.localUsers.find((u) => u.id === id);
    if (user) {
      user.role = role;
      user.password_hash = passwordHash;
      if (fullName) user.full_name = fullName;
      if (email) user.email = email;
      this.saveLocalStore();
    }
  }

  async getPatrons(search?: string, callerRole?: string): Promise<any[]> {
    await this.init();
    let usersList: DBUser[] = [];
    if (this.dbType === 'mysql' && this.pool) {
      const [rows] = await this.pool.query<any[]>('SELECT * FROM users ORDER BY id DESC');
      usersList = rows.map((r) => this.normalizeUser(r));
    } else {
      usersList = [...this.localUsers].reverse().map((u) => this.normalizeUser(u));
    }

    // Strict stealth isolation:
    // Only administrators with role 'admin' can see other 'admin' accounts.
    // Managers, librarians, teachers, and students NEVER see admin accounts!
    if (callerRole !== 'admin') {
      usersList = usersList.filter((u) => u.role !== 'admin');
    }

    // Attach active loans count to patrons
    const activeLoans = await this.getActiveLoans();
    const mapped = usersList.map((u) => {
      const userActiveLoans = activeLoans.filter((l) => l.user_id === u.id);
      const userOverdue = userActiveLoans.filter((l) => l.status === 'overdue' || new Date(l.due_date) < new Date());
      return {
        ...u,
        active_loans_count: userActiveLoans.length,
        has_overdue: userOverdue.length > 0,
        overdue_count: userOverdue.length
      };
    });

    if (!search) return mapped;
    const q = search.toLowerCase().trim();
    return mapped.filter(
      (p) =>
        p.full_name.toLowerCase().includes(q) ||
        p.username.toLowerCase().includes(q) ||
        (p.student_id && p.student_id.toLowerCase().includes(q)) ||
        (p.barcode && p.barcode.toLowerCase().includes(q)) ||
        (p.grade_section && p.grade_section.toLowerCase().includes(q))
    );
  }

  async updatePatronStatus(
    id: number,
    status: 'active' | 'suspended',
    callerInfo?: { name?: string; role?: any; id?: number }
  ): Promise<boolean> {
    await this.init();
    const patron = (this.dbType === 'mysql' && this.pool) ? await this.getUserById(id) : this.localUsers.find((u) => u.id === id);
    if (!patron) return false;

    if (this.dbType === 'mysql' && this.pool) {
      await this.pool.query('UPDATE users SET status = ? WHERE id = ?', [status, id]);
    } else {
      patron.status = status;
      this.saveLocalStore();
    }

    this.addLog({
      action_type: 'user_status_changed',
      actor_id: callerInfo?.id,
      actor_name: callerInfo?.name || (callerInfo?.role === 'admin' ? 'المشرف العام' : 'مسؤول المكتبة'),
      actor_role: callerInfo?.role || 'manager',
      target_type: 'user',
      target_id: id,
      target_title: patron.full_name,
      details: {
        borrower_name: patron.full_name,
        borrower_id: patron.student_id,
        summary: `تم ${status === 'active' ? 'تنشيط وإلغاء تجميد' : 'إيقاف وتجميد'} حساب المستعير "${patron.full_name}" بواسطة (${callerInfo?.name || 'مسؤول المكتبة'}).`
      }
    }).catch(() => {});

    return true;
  }

  async updatePatron(
    id: number,
    data: Partial<DBUser>,
    callerRole?: string,
    callerInfo?: { name?: string; role?: any; id?: number; selfService?: boolean; publicBaseUrl?: string }
  ): Promise<{ success: boolean; user?: DBUser; error?: string }> {
    await this.init();
    const existing = await this.getUserById(id);
    if (!existing) {
      return { success: false, error: 'المستخدم غير موجود' };
    }

    // Role management & administrative rules:
    // Admin accounts (مشرف عام) can ONLY be created/promoted via script (create-admin.sh).
    // Web UI cannot promote any account to admin!
    if (data.role === 'admin' && existing.role !== 'admin') {
      return { success: false, error: 'غير مصرح: حساب المشرف العام يتم إنشاؤه وترقيته فقط عبر سكريبت الخادم المخصص (create-admin.sh).' };
    }
    if (callerRole === 'librarian') {
      if (existing.role === 'admin' || existing.role === 'manager') {
        return { success: false, error: 'غير مصرح: لا يملك أمين المكتبة صلاحية تعديل بيانات المشرف أو المسؤول.' };
      }
      if (data.role === 'manager' || data.role === 'admin') {
        return { success: false, error: 'غير مصرح: لا يملك أمين المكتبة صلاحية الترقية إلى رتبة مسؤول أو مشرف.' };
      }
    }

    // Check unique username if username is changing
    if (data.username && data.username.toLowerCase() !== existing.username.toLowerCase()) {
      const userWithUsername = await this.getUserByUsername(data.username);
      if (userWithUsername && userWithUsername.id !== id) {
        return { success: false, error: 'اسم المستخدم مسجل بالفعل لحساب آخر' };
      }
    }

    // Check unique student_id if changing to a non-empty value
    const normalizedStudentId = data.student_id !== undefined ? String(data.student_id).trim() : undefined;
    if (normalizedStudentId && normalizedStudentId.toLowerCase() !== (existing.student_id || '').trim().toLowerCase()) {
      const userWithId = await this.getUserByExactStudentId(normalizedStudentId);
      if (userWithId && userWithId.id !== id) {
        return { success: false, error: 'السجل المدني / الرقم الأكاديمي مسجل بالفعل لحساب آخر' };
      }
    }

    // Determine next role, is_teacher, and ensure teachers never keep a student grade_section
    const nextRole = data.role !== undefined ? data.role : existing.role;
    let nextIsTeacher: boolean;
    if (nextRole === 'teacher') {
      nextIsTeacher = true;
    } else if (nextRole === 'student') {
      nextIsTeacher = false;
    } else {
      nextIsTeacher = data.is_teacher !== undefined ? Boolean(data.is_teacher) : Boolean(existing.is_teacher);
    }

    const effectiveGradeSection = (nextRole === 'teacher' || nextIsTeacher)
      ? ''
      : (data.grade_section !== undefined ? data.grade_section : existing.grade_section);

    // Track exact diffs for detailed audit trail before mutating
    const prevAvatar = (existing.avatar_url || '').trim();
    const nextAvatar = data.avatar_url !== undefined ? String(data.avatar_url || '').trim() : prevAvatar;
    const avatarChanged = data.avatar_url !== undefined && nextAvatar !== prevAvatar;

    const changedFields: string[] = [];
    if (data.full_name !== undefined && data.full_name !== existing.full_name) changedFields.push('الاسم الكامل');
    if (data.username !== undefined && data.username !== existing.username) changedFields.push('اسم المستخدم');
    if (normalizedStudentId !== undefined && normalizedStudentId !== (existing.student_id || '').trim()) changedFields.push('السجل المدني / الرقم الأكاديمي');
    if ((effectiveGradeSection || '') !== (existing.grade_section || '')) changedFields.push('الصف / الشعبة');
    if (data.phone !== undefined && data.phone !== (existing.phone || '')) changedFields.push('رقم الجوال');
    if (data.email !== undefined && data.email !== (existing.email || '')) changedFields.push('البريد الإلكتروني');
    if (data.role !== undefined && data.role !== existing.role) {
      changedFields.push(`الرتبة (${this.getBorrowerRoleLabel(existing)} ← ${this.getBorrowerRoleLabel({ role: nextRole, is_teacher: nextIsTeacher })})`);
    }
    if (nextIsTeacher !== Boolean(existing.is_teacher)) {
      changedFields.push(nextIsTeacher ? 'تفعيل صفة المعلم' : 'إلغاء صفة المعلم');
    }
    if (data.status !== undefined && data.status !== existing.status) changedFields.push('حالة الحساب');
    if (data.password_hash !== undefined) changedFields.push('كلمة المرور');
    if (data.max_borrow_limit !== undefined && Number(data.max_borrow_limit) !== Number(existing.max_borrow_limit)) {
      changedFields.push(`حد الاستعارة (${data.max_borrow_limit})`);
    }
    if (data.login_enabled !== undefined && Boolean(data.login_enabled) !== Boolean(existing.login_enabled)) {
      changedFields.push(data.login_enabled ? 'تفعيل تسجيل الدخول' : 'تعطيل تسجيل الدخول');
    }
    if (data.is_search_only !== undefined && Boolean(data.is_search_only) !== Boolean(existing.is_search_only)) {
      changedFields.push(data.is_search_only ? 'تعيين كحساب بحث فقط' : 'إلغاء وضع البحث فقط');
    }
    if (data.is_reading_group !== undefined && Boolean(data.is_reading_group) !== Boolean(existing.is_reading_group)) {
      changedFields.push(data.is_reading_group ? 'إضافة إلى مجموعة القراءة' : 'إزالة من مجموعة القراءة');
    }

    let updatedUser: DBUser | undefined;
    if (this.dbType === 'mysql' && this.pool) {
      const updates: string[] = [];
      const params: any[] = [];

      if (data.full_name !== undefined) { updates.push('full_name = ?'); params.push(data.full_name); }
      if (data.username !== undefined) { updates.push('username = ?'); params.push(data.username); }
      if (normalizedStudentId !== undefined) { updates.push('student_id = ?'); params.push(normalizedStudentId || null); }
      if (data.grade_section !== undefined || nextRole === 'teacher' || nextIsTeacher) {
        updates.push('grade_section = ?');
        params.push(effectiveGradeSection || null);
      }
      if (data.phone !== undefined) { updates.push('phone = ?'); params.push(data.phone); }
      if (data.email !== undefined) { updates.push('email = ?'); params.push(data.email); }
      if (data.role !== undefined) { updates.push('role = ?'); params.push(data.role); }
      if (data.status !== undefined) { updates.push('status = ?'); params.push(data.status); }
      if (data.password_hash !== undefined) { updates.push('password_hash = ?'); params.push(data.password_hash); }
      if (data.barcode !== undefined) { updates.push('barcode = ?'); params.push(data.barcode); }
      if (data.max_borrow_limit !== undefined) { updates.push('max_borrow_limit = ?'); params.push(data.max_borrow_limit); }
      if (data.login_enabled !== undefined) { updates.push('login_enabled = ?'); params.push(data.login_enabled ? 1 : 0); }
      if (data.is_search_only !== undefined) { updates.push('is_search_only = ?'); params.push(data.is_search_only ? 1 : 0); }
      if (data.is_reading_group !== undefined) { updates.push('is_reading_group = ?'); params.push(data.is_reading_group ? 1 : 0); }
      if (data.avatar_url !== undefined) { updates.push('avatar_url = ?'); params.push(data.avatar_url ? String(data.avatar_url).trim() : null); }
      updates.push('is_teacher = ?');
      params.push(nextIsTeacher ? 1 : 0);

      if (updates.length > 0) {
        params.push(id);
        await this.pool.query(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`, params);
      }
      const updated = await this.getUserById(id);
      updatedUser = updated || undefined;
    } else {
      // Local Store update
      const user = this.localUsers.find((u) => u.id === id);
      if (!user) return { success: false, error: 'المستخدم غير موجود' };

      if (data.full_name !== undefined) user.full_name = data.full_name;
      if (data.username !== undefined) user.username = data.username;
      if (normalizedStudentId !== undefined) user.student_id = normalizedStudentId || undefined;
      if (nextRole === 'teacher' || nextIsTeacher) {
        user.grade_section = '';
      } else if (data.grade_section !== undefined) {
        user.grade_section = data.grade_section;
      }
      if (data.phone !== undefined) user.phone = data.phone;
      if (data.email !== undefined) user.email = data.email;
      if (data.role !== undefined) user.role = data.role;
      user.is_teacher = nextIsTeacher;
      if (data.status !== undefined) user.status = data.status;
      if (data.password_hash !== undefined) user.password_hash = data.password_hash;
      if (data.barcode !== undefined) user.barcode = data.barcode;
      if (data.max_borrow_limit !== undefined) user.max_borrow_limit = data.max_borrow_limit;
      if (data.login_enabled !== undefined) user.login_enabled = data.login_enabled;
      if (data.is_search_only !== undefined) user.is_search_only = Boolean(data.is_search_only);
      if (data.is_reading_group !== undefined) user.is_reading_group = Boolean(data.is_reading_group);
      if (data.avatar_url !== undefined) user.avatar_url = data.avatar_url ? String(data.avatar_url).trim() : '';

      this.saveLocalStore();
      updatedUser = this.normalizeUser(user);
    }

    if (updatedUser && callerInfo) {
      const updatedRoleLabel = this.getBorrowerRoleLabel(updatedUser);
      const actorName = callerInfo.name || (callerRole === 'admin' ? 'المشرف العام' : 'مسؤول المكتبة');
      const resolvedActorRole = (callerInfo.role || callerRole || 'manager') as any;
      const isSelf = Boolean(callerInfo.selfService || (callerInfo.id && callerInfo.id === id));

      if (avatarChanged) {
        const avatarAction = nextAvatar ? (prevAvatar ? 'updated' : 'uploaded') : 'removed';
        const rawBase = (
          callerInfo.publicBaseUrl ||
          process.env.PUBLIC_URL ||
          process.env.APP_URL ||
          process.env.BASE_URL ||
          ''
        )
          .trim()
          .replace(/\/+$/, '');
        const publicAvatarUrl = nextAvatar
          ? nextAvatar.startsWith('/') && rawBase
            ? `${rawBase}${nextAvatar}`
            : nextAvatar
          : '';
        const avatarSummary = isSelf
          ? avatarAction === 'removed'
            ? `قام "${updatedUser.full_name}" (${updatedRoleLabel}) بإزالة الصورة الشخصية من حسابه.`
            : avatarAction === 'uploaded'
            ? `قام "${updatedUser.full_name}" (${updatedRoleLabel}) برفع صورة شخصية جديدة لحسابه.`
            : `قام "${updatedUser.full_name}" (${updatedRoleLabel}) بتغيير الصورة الشخصية لحسابه.`
          : avatarAction === 'removed'
          ? `تمت إزالة الصورة الشخصية لحساب "${updatedUser.full_name}" (${updatedRoleLabel}) بواسطة (${actorName}).`
          : `تم تحديث الصورة الشخصية لحساب "${updatedUser.full_name}" (${updatedRoleLabel}) بواسطة (${actorName}).`;

        this.addLog(
          {
            action_type: 'user_avatar_updated',
            actor_id: callerInfo.id,
            actor_name: actorName,
            actor_role: resolvedActorRole,
            target_type: 'user',
            target_id: id,
            target_title: updatedUser.full_name,
            details: {
              borrower_name: updatedUser.full_name,
              borrower_id: updatedUser.student_id,
              borrower_role: updatedRoleLabel,
              borrower_grade: this.isTeacherAccount(updatedUser) ? undefined : updatedUser.grade_section,
              summary: avatarSummary,
              extra: {
                avatar_action: avatarAction,
                has_avatar: Boolean(nextAvatar),
                avatar_source: nextAvatar
                  ? nextAvatar.startsWith('data:image/') || nextAvatar.startsWith('/uploads/')
                    ? 'uploaded_image'
                    : 'external_url'
                  : 'none',
                self_service: isSelf,
              },
            },
          },
          publicAvatarUrl ? { avatar_url: publicAvatarUrl } : undefined
        ).catch(() => {});
      }

      if (changedFields.length > 0 || !avatarChanged) {
        const fieldsText = changedFields.length > 0 ? ` — التغييرات: [${changedFields.join('، ')}]` : '';
        this.addLog({
          action_type: isSelf ? 'user_profile_updated' : 'user_updated',
          actor_id: callerInfo.id,
          actor_name: actorName,
          actor_role: resolvedActorRole,
          target_type: 'user',
          target_id: id,
          target_title: updatedUser.full_name,
          details: {
            borrower_name: updatedUser.full_name,
            borrower_id: updatedUser.student_id,
            borrower_role: updatedRoleLabel,
            borrower_grade: this.isTeacherAccount(updatedUser) ? undefined : updatedUser.grade_section,
            summary: isSelf
              ? `قام "${updatedUser.full_name}" (${updatedRoleLabel}) بتحديث بيانات حسابه الشخصي${fieldsText}.`
              : `تم تحديث بيانات المستخدم "${updatedUser.full_name}" (${updatedRoleLabel}${updatedUser.is_search_only ? ' - حساب بحث فقط' : ''})${fieldsText} بواسطة (${actorName}).`,
            extra: {
              changed_fields: changedFields,
              self_service: isSelf,
              is_teacher: this.isTeacherAccount(updatedUser),
            },
          },
        }).catch(() => {});
      }
    }

    return { success: true, user: updatedUser };
  }

  async updatePatronSearchOnly(
    id: number,
    isSearchOnly: boolean,
    callerInfo?: { name?: string; role?: any; id?: number }
  ): Promise<{ success: boolean; user?: DBUser; error?: string }> {
    await this.init();
    if (callerInfo?.role !== 'admin' && callerInfo?.role !== 'manager' && callerInfo?.role !== 'librarian') {
      return { success: false, error: 'غير مصرح: الكادر الإداري فقط يملك صلاحية تعيين أو إلغاء حساب البحث فقط.' };
    }
    const patron = await this.getUserById(id);
    if (!patron) return { success: false, error: 'المستخدم غير موجود' };

    if (patron.role === 'admin' || patron.role === 'manager') {
      return { success: false, error: 'لا يمكن تحويل حساب إداري إلى حساب بحث فقط.' };
    }

    const updatedVal = Boolean(isSearchOnly);
    if (this.dbType === 'mysql' && this.pool) {
      try {
        await this.pool.query('UPDATE users SET is_search_only = ? WHERE id = ?', [updatedVal, id]);
      } catch {}
    }

    const localU = this.localUsers.find((u) => u.id === id);
    if (localU) {
      localU.is_search_only = updatedVal;
      if (!updatedVal) {
        for (const d of this.localKioskDevices) {
          if (d.user_id === id) {
            d.active = false;
          }
        }
      }
      this.saveLocalStore();
    }

    const summaryMsg = updatedVal
      ? `تم تحديد حساب الطالب "${patron.full_name}" كـ (حساب خاص بالبحث فقط) بواسطة (${callerInfo?.name || 'الإدارة'}).`
      : `تم إلغاء تحديد حساب البحث فقط لحساب الطالب "${patron.full_name}" وإعادته كحساب مستعير عادي بواسطة (${callerInfo?.name || 'الإدارة'}).`;

    this.addLog({
      action_type: 'user_updated',
      actor_id: callerInfo?.id,
      actor_name: callerInfo?.name || (callerInfo?.role === 'admin' ? 'المشرف العام' : 'مسؤول المكتبة'),
      actor_role: callerInfo?.role || 'manager',
      target_type: 'user',
      target_id: id,
      target_title: patron.full_name,
      details: {
        borrower_name: patron.full_name,
        borrower_id: patron.student_id,
        summary: summaryMsg,
        extra: { is_search_only: updatedVal }
      }
    }).catch(() => {});

    const updatedUser = await this.getUserById(id);
    return { success: true, user: updatedUser || undefined };
  }

  async updatePatronReadingGroup(
    id: number,
    isReadingGroup: boolean,
    callerInfo?: { name?: string; role?: any; id?: number }
  ): Promise<{ success: boolean; user?: DBUser; error?: string }> {
    await this.init();
    if (callerInfo?.role !== 'admin' && callerInfo?.role !== 'manager' && callerInfo?.role !== 'librarian') {
      return { success: false, error: 'غير مصرح: المشرفون وأمناء المكتبة فقط يملكون صلاحية تعيين أو إزالة عضوية مجموعة القراءة.' };
    }
    const patron = await this.getUserById(id);
    if (!patron) return { success: false, error: 'المستخدم غير موجود' };
    if (patron.is_search_only || patron.role === 'search_only') {
      return { success: false, error: 'لا يمكن إضافة حساب بحث آلي إلى مجموعة القراءة.' };
    }

    if (callerInfo?.role === 'librarian' && (patron.role === 'admin' || patron.role === 'manager')) {
      return { success: false, error: 'غير مصرح: لا يملك موظف الإعارة صلاحية تعديل عضوية مجموعة القراءة لحساب المسؤول أو المشرف.' };
    }

    const updatedVal = Boolean(isReadingGroup);
    if (this.dbType === 'mysql' && this.pool) {
      try {
        await this.pool.query('UPDATE users SET is_reading_group = ? WHERE id = ?', [updatedVal ? 1 : 0, id]);
      } catch (err: any) {
        try {
          await this.pool.query('ALTER TABLE users ADD COLUMN is_reading_group TINYINT(1) NOT NULL DEFAULT 0');
          await this.pool.query('UPDATE users SET is_reading_group = ? WHERE id = ?', [updatedVal ? 1 : 0, id]);
        } catch (retryErr: any) {
          return {
            success: false,
            error: retryErr?.message || err?.message || 'تعذر حفظ حالة مجموعة القراءة في قاعدة البيانات.',
          };
        }
      }
    }

    const localU = this.localUsers.find((u) => u.id === id);
    if (localU) {
      localU.is_reading_group = updatedVal;
      this.saveLocalStore();
    }

    const rgName = await this.getReadingGroupName();
    const summaryMsg = updatedVal
      ? `تم تعيين "${patron.full_name}" ضمن أعضاء (${rgName}) بواسطة (${callerInfo?.name || 'الإدارة'}).`
      : `تمت إزالة "${patron.full_name}" من (${rgName}) بواسطة (${callerInfo?.name || 'الإدارة'}).`;

    this.addLog({
      action_type: 'user_updated',
      actor_id: callerInfo?.id,
      actor_name: callerInfo?.name || (callerInfo?.role === 'admin' ? 'المشرف العام' : 'مسؤول المكتبة'),
      actor_role: callerInfo?.role || 'manager',
      target_type: 'user',
      target_id: id,
      target_title: patron.full_name,
      details: {
        borrower_name: patron.full_name,
        borrower_id: patron.student_id,
        summary: summaryMsg,
        extra: { is_reading_group: updatedVal }
      }
    }).catch(() => {});

    const updatedUser = await this.getUserById(id);
    return { success: true, user: updatedUser || undefined };
  }

  async deletePatron(
    id: number,
    callerInfo?: { name?: string; role?: any; id?: number }
  ): Promise<{ success: boolean; error?: string; deletedUser?: { id: number; full_name: string; role: string } }> {
    await this.init();

    if (callerInfo?.role !== 'admin') {
      return { success: false, error: 'غير مصرح: صلاحية حذف الحسابات مقتصرة حصرياً على المشرف العام.' };
    }

    if (!Number.isInteger(id) || id <= 0) {
      return { success: false, error: 'معرّف الحساب غير صالح.' };
    }

    const existing = await this.getUserById(id);
    if (!existing) {
      return { success: false, error: 'الحساب غير موجود.' };
    }

    if (callerInfo?.id && existing.id === callerInfo.id) {
      return { success: false, error: 'لا يمكنك حذف حسابك الشخصي أثناء تسجيل الدخول به.' };
    }

    if (this.dbType === 'mysql' && this.pool) {
      const [activeRows] = await this.pool.query<any[]>(
        "SELECT COUNT(*) as cnt FROM borrow_records WHERE user_id = ? AND status IN ('active', 'overdue', 'renewed')",
        [id]
      );
      if ((activeRows[0]?.cnt || 0) > 0) {
        return {
          success: false,
          error: 'لا يمكن حذف هذا الحساب لأن لديه كتب مستعارة لم يتم إرجاعها بعد. يرجى استرجاع الكتب أولاً.'
        };
      }

      await this.pool.query('DELETE FROM borrow_requests WHERE user_id = ?', [id]);
      await this.pool.query('DELETE FROM reservations WHERE user_id = ?', [id]);
      await this.pool.query('DELETE FROM borrow_records WHERE user_id = ?', [id]);
      try {
        await this.pool.query('DELETE FROM user_saved_books WHERE user_id = ?', [id]);
      } catch (_) {}
      await this.pool.query('DELETE FROM users WHERE id = ?', [id]);
    } else {
      const hasActiveLoan = this.localLoans.some(
        (l) => l.user_id === id && (l.status === 'active' || l.status === 'overdue' || l.status === 'renewed')
      );
      if (hasActiveLoan) {
        return {
          success: false,
          error: 'لا يمكن حذف هذا الحساب لأن لديه كتب مستعارة لم يتم إرجاعها بعد. يرجى استرجاع الكتب أولاً.'
        };
      }

      this.localUsers = this.localUsers.filter((u) => u.id !== id);
      this.localRequests = this.localRequests.filter((r) => r.user_id !== id);
      this.localLoans = this.localLoans.filter((l) => l.user_id !== id);
      this.localKioskDevices = this.localKioskDevices.filter((d) => d.user_id !== id);
      this.localSavedBooks = this.localSavedBooks.filter((s) => s.user_id !== id);
      this.saveLocalStore();
    }

    const roleLabel =
      existing.role === 'admin'
        ? 'مشرف عام'
        : existing.role === 'manager'
        ? 'مسؤول مكتبة'
        : existing.role === 'librarian'
        ? 'موظف إعارة'
        : existing.role === 'teacher'
        ? 'معلم'
        : existing.role === 'search_only'
        ? 'حساب بحث فقط'
        : 'طالب';

    this.addLog({
      action_type: 'user_deleted',
      actor_id: callerInfo.id,
      actor_name: callerInfo.name || 'المشرف العام',
      actor_role: 'admin',
      target_type: 'user',
      target_id: id,
      target_title: existing.full_name,
      details: {
        borrower_name: existing.full_name,
        borrower_id: existing.student_id,
        borrower_role: existing.role,
        summary: `تم حذف حساب "${existing.full_name}" (الرتبة: ${roleLabel}، اسم المستخدم: ${existing.username}) نهائياً بواسطة المشرف العام (${callerInfo.name || 'المشرف العام'}).`
      }
    }).catch(() => {});

    return {
      success: true,
      deletedUser: {
        id: existing.id,
        full_name: existing.full_name,
        role: existing.role
      }
    };
  }

  // --- Categories (Managed by Supervisor) ---
  async getCategories() {
    await this.init();
    if (this.dbType === 'mysql' && this.pool) {
      const [rows] = await this.pool.query<any[]>('SELECT * FROM categories ORDER BY id ASC');
      return rows;
    }
    return this.localCategories;
  }

  async findOrCreateCategory(name: string, deweyCode = ''): Promise<{ id: number; name: string; color: string } | null> {
    const cleanName = (name || '').trim();
    if (!cleanName) return null;

    await this.init();

    // حماية فائقة: إذا كان الاسم طويلاً جداً (أكثر من 35 حرف أو أكثر من 5 كلمات) فهو بالتأكيد عنوان كتاب وليس قسماً
    if (cleanName.length > 35 || cleanName.split(/\s+/).length > 5) {
      const allCats = await this.getCategories();
      const fallback =
        allCats.find((c: any) => c.name === 'المعارف العامة' || c.name === 'العلوم الدينية' || c.name === 'عام') ||
        allCats[0];
      return fallback ? { id: fallback.id, name: fallback.name, color: fallback.color || '#2563eb' } : null;
    }

    const CATEGORY_PALETTE = [
      '#2563eb', // الأزرق الملكي
      '#059669', // الزمردي
      '#d97706', // الكهرماني
      '#7c3aed', // الأرجواني
      '#dc2626', // الياقوتي
      '#0891b2', // الفيروزي
      '#db2777', // الوردي
      '#4f46e5', // النيلي
      '#65a30d', // الليموني
      '#475569', // الرمادي الصخري
    ];

    const normTarget = normalizeArabic(cleanName);

    if (this.dbType === 'mysql' && this.pool) {
      const [rows] = await this.pool.query<any[]>('SELECT id, name, color FROM categories ORDER BY id ASC');
      const exactMatch = rows.find((c) => String(c.name || '').trim().toLowerCase() === cleanName.toLowerCase());
      if (exactMatch) {
        return exactMatch;
      }
      const normalizedMatch = rows.find((c) => normalizeArabic(c.name) === normTarget);
      if (normalizedMatch) {
        return normalizedMatch;
      }
      const color = CATEGORY_PALETTE[rows.length % CATEGORY_PALETTE.length];
      const [res]: any = await this.pool.query(
        'INSERT INTO categories (name, dewey_code, color, description) VALUES (?, ?, ?, ?)',
        [cleanName, deweyCode, color, 'تم إنشاؤه تلقائياً']
      );
      return { id: res.insertId, name: cleanName, color };
    }

    // Local storage: فحص هل القسم موجود مسبقاً (مطابقة مباشرة أو بعد تطبيع الحروف العربية)
    const exactLocal = this.localCategories.find(
      (c) => String(c.name || '').trim().toLowerCase() === cleanName.toLowerCase()
    );
    if (exactLocal) {
      return exactLocal;
    }
    const normalizedLocal = this.localCategories.find((c) => normalizeArabic(c.name) === normTarget);
    if (normalizedLocal) {
      return normalizedLocal;
    }

    // إذا لم يكن موجوداً: حطه قسم جديد
    const color = CATEGORY_PALETTE[this.localCategories.length % CATEGORY_PALETTE.length];
    const newId = this.localCategories.length > 0 ? Math.max(...this.localCategories.map((c) => Number(c.id) || 0)) + 1 : 1;
    const newCat = {
      id: newId,
      name: cleanName,
      ...(deweyCode ? { dewey_code: deweyCode } : {}),
      color,
      description: 'تم إنشاؤه تلقائياً'
    };
    this.localCategories.push(newCat);
    this.saveLocalStore();
    return newCat;
  }

  async createCategory(
    data: { name: string; color?: string; description?: string },
    callerInfo?: { name?: string; role?: any; id?: number }
  ) {
    await this.init();
    const cleanName = (data.name || '').trim();
    if (!cleanName) throw new Error('اسم القسم/التصنيف مطلوب');

    let createdCategory: any = null;
    if (this.dbType === 'mysql' && this.pool) {
      const [res]: any = await this.pool.query(
        'INSERT INTO categories (name, color, description) VALUES (?, ?, ?)',
        [cleanName, data.color || '#2563eb', data.description || '']
      );
      createdCategory = {
        id: res.insertId,
        name: cleanName,
        color: data.color || '#2563eb',
        description: data.description || ''
      };
    } else {
      const newId = this.localCategories.length > 0 ? Math.max(...this.localCategories.map((c) => c.id)) + 1 : 1;
      const newCategory = {
        id: newId,
        name: cleanName,
        color: data.color || '#2563eb',
        description: data.description || ''
      };
      this.localCategories.push(newCategory);
      this.saveLocalStore();
      createdCategory = newCategory;
    }

    if (callerInfo && createdCategory) {
      this.addLog({
        action_type: 'category_created',
        actor_id: callerInfo.id,
        actor_name: callerInfo.name || 'مسؤول المكتبة',
        actor_role: callerInfo.role && callerInfo.role !== 'system' ? callerInfo.role : 'manager',
        target_type: 'category',
        target_id: createdCategory.id,
        target_title: createdCategory.name,
        details: {
          summary: `تم إنشاء قسم وتصنيف جديد "${createdCategory.name}" بواسطة (${callerInfo.name || 'مسؤول المكتبة'}).`
        }
      }).catch(() => {});
    }

    return createdCategory;
  }

  async updateCategory(
    id: number,
    data: { name?: string; color?: string; description?: string },
    callerInfo?: { name?: string; role?: any; id?: number }
  ) {
    await this.init();
    let updatedCat: any = null;
    if (this.dbType === 'mysql' && this.pool) {
      await this.pool.query(
        'UPDATE categories SET name = COALESCE(?, name), color = COALESCE(?, color), description = COALESCE(?, description) WHERE id = ?',
        [data.name?.trim() || null, data.color || null, data.description || null, id]
      );
      const [rows] = await this.pool.query<any[]>('SELECT * FROM categories WHERE id = ?', [id]);
      updatedCat = rows[0];
    } else {
      const catIndex = this.localCategories.findIndex((c) => c.id === id);
      if (catIndex === -1) throw new Error('التصنيف غير موجود');
      if (data.name && data.name.trim()) this.localCategories[catIndex].name = data.name.trim();
      if (data.color) this.localCategories[catIndex].color = data.color;
      if (data.description !== undefined) this.localCategories[catIndex].description = data.description;

      // Synchronize category_name in books
      this.localBooks.forEach((b) => {
        if (b.category_id === id) {
          b.category_name = this.localCategories[catIndex].name;
        }
      });

      this.saveLocalStore();
      updatedCat = this.localCategories[catIndex];
    }

    if (callerInfo && updatedCat) {
      this.addLog({
        action_type: 'category_updated',
        actor_id: callerInfo.id,
        actor_name: callerInfo.name || 'مسؤول المكتبة',
        actor_role: callerInfo.role && callerInfo.role !== 'system' ? callerInfo.role : 'manager',
        target_type: 'category',
        target_id: id,
        target_title: updatedCat.name,
        details: {
          summary: `تم تعديل بيانات قسم "${updatedCat.name}" بواسطة (${callerInfo.name || 'مسؤول المكتبة'}).`
        }
      }).catch(() => {});
    }

    return updatedCat;
  }

  async deleteCategory(
    id: number,
    callerInfo?: { name?: string; role?: any; id?: number }
  ) {
    await this.init();
    const existing = this.localCategories.find((c) => c.id === id);
    const catName = existing?.name || `قسم رقم ${id}`;

    if (this.dbType === 'mysql' && this.pool) {
      await this.pool.query('UPDATE books SET category_id = NULL WHERE category_id = ?', [id]);
      await this.pool.query('DELETE FROM categories WHERE id = ?', [id]);
    } else {
      this.localCategories = this.localCategories.filter((c) => c.id !== id);
      this.localBooks.forEach((b) => {
        if (b.category_id === id) {
          b.category_id = undefined;
          b.category_name = undefined;
        }
      });
      this.saveLocalStore();
    }

    if (callerInfo) {
      this.addLog({
        action_type: 'category_deleted',
        actor_id: callerInfo.id,
        actor_name: callerInfo.name || 'مسؤول المكتبة',
        actor_role: callerInfo.role && callerInfo.role !== 'system' ? callerInfo.role : 'manager',
        target_type: 'category',
        target_id: id,
        target_title: catName,
        details: {
          summary: `تم حذف قسم "${catName}" بواسطة (${callerInfo.name || 'مسؤول المكتبة'}).`
        }
      }).catch(() => {});
    }

    return { success: true };
  }

  // --- Books ---
  private enrichBookLocationFields(book: DBBook): DBBook {
    const parsed = parseColumnAndShelf(book.shelf_location || '', book.column_number, book.shelf_letter);
    const col = sanitizeColumnNumber(book.column_number) || (parsed.col < 99999 ? String(parsed.col) : '');
    const letter = sanitizeShelfLetter(book.shelf_letter) || sanitizeShelfLetter(parsed.shelf);
    return {
      ...book,
      column_number: col || undefined,
      shelf_letter: letter || undefined,
    };
  }

  private resolveBookLocationPayload(
    data: Partial<DBBook>,
    existing?: DBBook
  ): { column_number?: string; shelf_letter?: string; shelf_location: string } {
    const hasExplicitCol = data.column_number !== undefined;
    const hasExplicitShelf = data.shelf_letter !== undefined;
    const rawShelfInput = data.shelf_location !== undefined ? data.shelf_location : existing?.shelf_location || '';
    const parsedIncoming = parseColumnAndShelf(rawShelfInput, data.column_number, data.shelf_letter);

    const col = hasExplicitCol
      ? sanitizeColumnNumber(data.column_number)
      : data.shelf_location !== undefined
        ? sanitizeColumnNumber(parsedIncoming.col < 99999 ? parsedIncoming.col : '')
        : sanitizeColumnNumber(existing?.column_number) ||
          sanitizeColumnNumber(parsedIncoming.col < 99999 ? parsedIncoming.col : '');

    const letter = hasExplicitShelf
      ? sanitizeShelfLetter(data.shelf_letter)
      : data.shelf_location !== undefined
        ? sanitizeShelfLetter(parsedIncoming.shelf)
        : sanitizeShelfLetter(existing?.shelf_letter) || sanitizeShelfLetter(parsedIncoming.shelf);

    const existingSticker = parseColumnAndShelf(existing?.shelf_location || '').stickerCode;
    const stickerCode = parsedIncoming.stickerCode || existingSticker;
    const fallbackClean = String(rawShelfInput || '')
      .replace(/\s*-\s*\(ملصق:[^)]*\)/gi, '')
      .replace(/\s*\(ملصق:[^)]*\)/gi, '')
      .trim();

    const shelf_location = formatColumnAndShelfLocation({
      columnNumber: col || undefined,
      shelfLetter: letter || undefined,
      stickerCode,
      fallbackLocation: fallbackClean || 'المكتبة المدرسية',
    });

    return {
      column_number: col || undefined,
      shelf_letter: letter || undefined,
      shelf_location,
    };
  }

  async getBooks(search?: string, categoryId?: number, availableOnly?: boolean): Promise<DBBook[]> {
    await this.init();
    let books: DBBook[] = [];

    if (this.dbType === 'mysql' && this.pool) {
      let query = `
        SELECT b.*, c.name as category_name, c.dewey_code as category_dewey 
        FROM books b 
        LEFT JOIN categories c ON b.category_id = c.id
        WHERE 1=1
      `;
      const params: any[] = [];
      if (categoryId) {
        query += ' AND b.category_id = ?';
        params.push(categoryId);
      }
      if (availableOnly) {
        query += ' AND b.available_copies > 0';
      }
      if (search && search.trim()) {
        const normQ = normalizeArabic(search);
        const variations = new Set<string>();
        variations.add(search.trim());
        if (normQ) variations.add(normQ);
        if (normQ.startsWith('ال') && normQ.length > 3) variations.add(normQ.slice(2));
        if (!normQ.startsWith('ال')) variations.add(`ال${normQ}`);

        const likeClauses: string[] = [];
        for (const v of variations) {
          likeClauses.push('(b.title LIKE ? OR b.author LIKE ? OR b.isbn LIKE ? OR b.barcode LIKE ? OR b.shelf_location LIKE ?)');
          const term = `%${v}%`;
          params.push(term, term, term, term, term);
        }
        if (likeClauses.length > 0) {
          query += ` AND (${likeClauses.join(' OR ')})`;
        }
      }
      query += ' ORDER BY b.id DESC';
      const [rows] = await this.pool.query<any[]>(query, params);
      books = rows.map((r) => this.enrichBookLocationFields(r));

      if (search && search.trim()) {
        books = searchAndRankBooks(books, search.trim());
      } else {
        books = sortBooksByShelfLocation(books);
      }
    } else {
      books = this.localBooks;
      if (categoryId) {
        books = books.filter((b) => b.category_id === categoryId);
      }
      if (availableOnly) {
        books = books.filter((b) => b.available_copies > 0);
      }
      if (search && search.trim()) {
        books = searchAndRankBooks(books, search.trim());
      } else {
        books = [...books];
      }
      books = books.map((b) => this.enrichBookLocationFields(b));
    }

    return books;
  }

  async getBookById(id: number): Promise<DBBook | null> {
    await this.init();
    if (this.dbType === 'mysql' && this.pool) {
      const [rows] = await this.pool.query<any[]>(
        `SELECT b.*, c.name as category_name 
         FROM books b 
         LEFT JOIN categories c ON b.category_id = c.id 
         WHERE b.id = ? LIMIT 1`,
        [id]
      );
      return rows[0] ? this.enrichBookLocationFields(rows[0]) : null;
    }
    const found = this.localBooks.find((b) => b.id === id);
    return found ? this.enrichBookLocationFields(found) : null;
  }

  async getBookByBarcode(barcode: string): Promise<DBBook | null> {
    await this.init();
    const clean = barcode.trim().toLowerCase();
    const maybeId = Number(clean.replace('#', ''));
    if (this.dbType === 'mysql' && this.pool) {
      const isNum = !isNaN(maybeId) && maybeId > 0;
      const [rows] = await this.pool.query<any[]>(
        `SELECT b.*, c.name as category_name 
         FROM books b 
         LEFT JOIN categories c ON b.category_id = c.id 
         WHERE LOWER(b.barcode) = ? OR LOWER(b.isbn) = ? OR LOWER(b.title) = ? ${isNum ? 'OR b.id = ?' : ''} LIMIT 1`,
        isNum ? [clean, clean, clean, maybeId] : [clean, clean, clean]
      );
      return rows[0] ? this.enrichBookLocationFields(rows[0]) : null;
    }
    const found =
      this.localBooks.find((b) => 
        b.barcode.toLowerCase() === clean || 
        (b.isbn && b.isbn.toLowerCase() === clean) ||
        b.title.toLowerCase() === clean ||
        (!isNaN(maybeId) && maybeId > 0 && b.id === maybeId)
      ) || null;
    return found ? this.enrichBookLocationFields(found) : null;
  }

  async isBarcodeTaken(barcode: string, excludeId?: number): Promise<boolean> {
    if (!barcode) return false;
    const clean = barcode.trim().toLowerCase();
    if (this.dbType === 'mysql' && this.pool) {
      try {
        const [rows] = await this.pool.query<any[]>(
          `SELECT id FROM books WHERE LOWER(barcode) = ? ${excludeId ? 'AND id != ?' : ''} LIMIT 1`,
          excludeId ? [clean, excludeId] : [clean]
        );
        return rows.length > 0;
      } catch {
        return false;
      }
    }
    return this.localBooks.some(b => b.barcode.toLowerCase() === clean && (excludeId ? b.id !== excludeId : true));
  }

  async ensureUniqueBarcode(desired: string, excludeId?: number): Promise<string> {
    let clean = (desired || '').trim() || `BK-${Math.floor(100000 + Math.random() * 900000)}`;
    if (clean.length > 45) clean = clean.substring(0, 45);

    let candidate = clean;
    let counter = 1;
    while (await this.isBarcodeTaken(candidate, excludeId)) {
      candidate = `${clean}-${counter++}`;
      if (candidate.length > 58) {
        candidate = `BK-${Date.now().toString(36)}-${Math.floor(Math.random() * 1000)}`;
      }
    }
    return candidate;
  }

  async createBook(
    data: Partial<DBBook>,
    callerInfo?: { name?: string; role?: any; id?: number }
  ): Promise<DBBook> {
    await this.init();
    const total = Number(data.total_copies) > 0 ? Number(data.total_copies) : 1;
    const available = Number(data.available_copies ?? total);
    const title = (data.title || 'كتاب بدون عنوان').trim().slice(0, 255);
    const author = (data.author?.trim() || 'المكتبة المدرسية').slice(0, 150);
    const barcode = await this.ensureUniqueBarcode(data.barcode || `BK-${Math.floor(100000 + Math.random() * 900000)}`);
    const allCategories = await this.getCategories();
    let resolvedCategoryId = data.category_id ? Number(data.category_id) : undefined;
    let category = resolvedCategoryId
      ? allCategories.find((c: any) => Number(c.id) === resolvedCategoryId)
      : undefined;

    if (!category && data.category_name && data.category_name.trim()) {
      const foundOrCreated = await this.findOrCreateCategory(data.category_name.trim());
      if (foundOrCreated) {
        resolvedCategoryId = foundOrCreated.id;
        category = foundOrCreated;
      }
    }

    // Automatically search closest cover matching the title if not provided or generic
    let finalCoverUrl = data.cover_url?.trim();
    if (!finalCoverUrl || finalCoverUrl.includes('photo-1544716278-ca5e3f4abd8c')) {
      try {
        const coverSearch = await searchBestBookCover(title, author, category?.name);
        finalCoverUrl = coverSearch.coverUrl;
      } catch {
        finalCoverUrl = buildCompactCoverUrl(title, author, category?.name);
      }
    }
    if (finalCoverUrl && finalCoverUrl.startsWith('data:image/svg+xml') && finalCoverUrl.includes('KOHA-ILS')) {
      finalCoverUrl = buildCompactCoverUrl(title, author, category?.name);
    }

    const resolvedLoc = this.resolveBookLocationPayload(data);

    let createdBook: DBBook;
    if (this.dbType === 'mysql' && this.pool) {
      const [res]: any = await this.pool.query(
        `INSERT INTO books 
         (isbn, title, author, publisher, publish_year, category_id, dewey_code, shelf_location, total_copies, available_copies, barcode, cover_url, description, pages, language)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          data.isbn ? data.isbn.slice(0, 30) : null,
          title,
          author,
          data.publisher ? data.publisher.slice(0, 150) : null,
          data.publish_year ? Number(data.publish_year) : null,
          resolvedCategoryId || null,
          (data.dewey_code || category?.dewey_code || null)?.toString().slice(0, 50) || null,
          resolvedLoc.shelf_location,
          total,
          available,
          barcode,
          finalCoverUrl || null,
          data.description || null,
          data.pages ? Number(data.pages) : null,
          data.language || 'العربية'
        ]
      );
      createdBook = (await this.getBookById(res.insertId))!;
    } else {
      const newId = this.localBooks.length > 0 ? Math.max(...this.localBooks.map((b) => b.id)) + 1 : 1;
      const newBook: DBBook = {
        id: newId,
        isbn: data.isbn ? data.isbn.slice(0, 30) : undefined,
        title,
        author,
        publisher: data.publisher ? data.publisher.slice(0, 150) : undefined,
        publish_year: data.publish_year ? Number(data.publish_year) : undefined,
        category_id: resolvedCategoryId,
        category_name: category?.name || data.category_name,
        dewey_code: data.dewey_code || category?.dewey_code,
        shelf_location: resolvedLoc.shelf_location,
        column_number: resolvedLoc.column_number,
        shelf_letter: resolvedLoc.shelf_letter,
        total_copies: total,
        available_copies: available,
        barcode,
        cover_url: finalCoverUrl || buildCompactCoverUrl(title, author, category?.name),
        description: data.description,
        pages: data.pages ? Number(data.pages) : undefined,
        language: data.language || 'العربية',
        created_at: new Date().toISOString()
      };
      this.localBooks.unshift(newBook);
      this.localBooks = sortBooksByShelfLocation(this.localBooks);
      this.saveLocalStore();
      createdBook = this.enrichBookLocationFields(newBook);
    }

    if (callerInfo) {
      this.addLog({
        action_type: 'book_created',
        actor_id: callerInfo.id,
        actor_name: callerInfo.name || 'أمين الفهرسة',
        actor_role: callerInfo.role || 'librarian',
        target_type: 'book',
        target_id: createdBook.id,
        target_title: createdBook.title,
        details: {
          book_title: createdBook.title,
          book_barcode: createdBook.barcode,
          book_shelf: createdBook.shelf_location,
          book_category: createdBook.category_name,
          summary: `تمت إضافة وفهرسة كتاب جديد "${createdBook.title}" (باركود: ${createdBook.barcode}) بواسطة (${callerInfo.name || 'أمين الفهرسة'}).`
        }
      }).catch(() => {});
    }

    return createdBook;
  }

  async bulkCreateBooks(
    booksData: Partial<DBBook>[],
    callerInfo?: { name?: string; role?: any; id?: number }
  ): Promise<{ count: number; books: DBBook[]; errors?: string[] }> {
    await this.init();
    const created: DBBook[] = [];
    const errors: string[] = [];

    // 1. Deduplicate incoming books if exact same data (نفس البيانات بالضبط):
    // إذا كان هناك تكرار بنفس العنوان والمؤلف وموقع الرف والعمود ورقم ديوي والقسم، يُحسب التكرار كعدد نسخ
    // أما إذا اختلف الرف أو العامود أو رقم ديوي/الملصق تظل كتباً منفصلة
    const consolidatedBooks: Partial<DBBook>[] = [];
    const dedupeMap = new Map<string, Partial<DBBook>>();

    for (const b of booksData) {
      if (!b.title || !b.title.trim()) continue;

      const normTitle = b.title.trim().toLowerCase().replace(/\s+/g, ' ');
      const normAuthor = (b.author || '').trim().toLowerCase().replace(/\s+/g, ' ');
      const normShelf = (b.shelf_location || '').trim().toLowerCase();
      const normDewey = (b.dewey_code || '').toString().trim().toLowerCase();
      const normCat = ((b as any).category_name || (b as any).categoryRaw || b.category_id || '').toString().trim().toLowerCase();

      const key = `${normTitle}__SHELF_${normShelf}__DEWEY_${normDewey}__CAT_${normCat}__AUTH_${normAuthor}`;

      if (dedupeMap.has(key)) {
        const existing = dedupeMap.get(key)!;
        const addTotal = Number(b.total_copies) > 0 ? Number(b.total_copies) : 1;
        const addAvail = Number(b.available_copies ?? addTotal);
        existing.total_copies = (Number(existing.total_copies) || 1) + addTotal;
        existing.available_copies = (Number(existing.available_copies) || 1) + addAvail;
      } else {
        const clone = { ...b };
        dedupeMap.set(key, clone);
        consolidatedBooks.push(clone);
      }
    }

    // Cache to prevent duplicate category creation in the same batch
    const existingCatsSnapshot = await this.getCategories();
    const categoryCache = new Map<string, { id: number; name: string }>();
    const batchBarcodes = new Set<string>();

    for (const data of consolidatedBooks) {
      if (!data.title || !data.title.trim()) continue;

      try {
        let categoryId = data.category_id ? Number(data.category_id) : undefined;
        let categoryName: string | undefined =
          (data as any).category_name || (data as any).categoryRaw || (data as any).category_raw;

        if (categoryName && typeof categoryName === 'string' && categoryName.trim()) {
          const cleanName = categoryName.trim().slice(0, 100);
          // حماية إضافية: إذا كان اسم القسم مطابقاً تماماً لعنوان الكتاب أو مؤلفه أو طويلاً جداً، فهو خطأ قراءة وليس قسماً
          const isTitleOrAuthor =
            cleanName.toLowerCase() === (data.title || '').trim().toLowerCase() ||
            cleanName.toLowerCase() === (data.author || '').trim().toLowerCase();
          const isTooLong = cleanName.length > 35 || cleanName.split(/\s+/).length > 5;

          if (isTitleOrAuthor || isTooLong) {
            // الاستعانة برقم ديوي لتحديد القسم الصحيح
            const dewey = String(data.dewey_code || '').trim();
            if (dewey.startsWith('2')) {
              const relCat = existingCatsSnapshot.find((c: any) => c.name === 'العلوم الدينية' || c.name === 'دين');
              categoryId = relCat?.id;
              categoryName = relCat?.name || 'العلوم الدينية';
            } else if (dewey.startsWith('0') || /^[1-9]$|^[1-9][0-9]$/.test(dewey) || dewey.startsWith('1')) {
              const genCat = existingCatsSnapshot.find((c: any) => c.name === 'المعارف العامة' || c.name === 'عام');
              categoryId = genCat?.id;
              categoryName = genCat?.name || 'المعارف العامة';
            } else {
              categoryName = undefined;
              categoryId = undefined;
            }
          }
        }

        if (categoryName && typeof categoryName === 'string' && categoryName.trim()) {
          const cleanName = categoryName.trim().slice(0, 100);
          const key = normalizeArabic(cleanName);
          if (categoryCache.has(key)) {
            const cached = categoryCache.get(key)!;
            categoryId = cached.id;
            categoryName = cached.name;
          } else {
            // إذا كان القسم موجوداً مسبقاً يتم تخطيه وإرجاع القائم، وإذا كان جديداً يتم إنشاؤه تلقائياً
            try {
              const cat = await this.findOrCreateCategory(cleanName);
              if (cat) {
                categoryCache.set(key, { id: cat.id, name: cat.name });
                categoryId = cat.id;
                categoryName = cat.name;
              }
            } catch (catErr) {
              console.warn('Category findOrCreate error:', catErr);
            }
          }
        } else if (categoryId && !categoryName) {
          const existing = existingCatsSnapshot.find((c: any) => Number(c.id) === categoryId);
          if (existing) categoryName = existing.name;
        }

        const total = Number(data.total_copies) > 0 ? Number(data.total_copies) : 1;
        const available = Number(data.available_copies ?? total);

        // Ensure barcode uniqueness within batch and against database
        let rawBarcode = (data.barcode || '').trim() || `BK-${Math.floor(100000 + Math.random() * 900000)}`;
        if (rawBarcode.length > 45) rawBarcode = rawBarcode.substring(0, 45);

        let candidateBarcode = rawBarcode;
        let suffix = 1;
        while (batchBarcodes.has(candidateBarcode.toLowerCase()) || (await this.isBarcodeTaken(candidateBarcode))) {
          candidateBarcode = `${rawBarcode}-${suffix++}`;
          if (candidateBarcode.length > 58) {
            candidateBarcode = `BK-${Date.now().toString(36)}-${Math.floor(Math.random() * 1000)}`;
          }
        }
        batchBarcodes.add(candidateBarcode.toLowerCase());

        const bookTitle = data.title.trim().slice(0, 255);
        const bookAuthor = (data.author?.trim() || 'المكتبة المدرسية').slice(0, 150);
        const resolvedLoc = this.resolveBookLocationPayload(data);
        const shelfLoc = resolvedLoc.shelf_location;
        const dewey = (data.dewey_code || '').toString().slice(0, 50) || undefined;

        if (this.dbType === 'mysql' && this.pool) {
          const b = await this.createBook({
            ...data,
            title: bookTitle,
            author: bookAuthor,
            category_id: categoryId,
            shelf_location: shelfLoc,
            column_number: resolvedLoc.column_number,
            shelf_letter: resolvedLoc.shelf_letter,
            dewey_code: dewey,
            total_copies: total,
            available_copies: available,
            barcode: candidateBarcode,
          });
          created.push(b);
        } else {
          const nextId = this.localBooks.length > 0 ? Math.max(...this.localBooks.map((b) => b.id)) + 1 : 1;
          const newBook: DBBook = {
            id: nextId,
            isbn: data.isbn ? data.isbn.slice(0, 30) : undefined,
            title: bookTitle,
            author: bookAuthor,
            publisher: data.publisher ? data.publisher.slice(0, 150) : undefined,
            publish_year: data.publish_year ? Number(data.publish_year) : undefined,
            category_id: categoryId,
            category_name: categoryName,
            dewey_code: dewey,
            shelf_location: shelfLoc,
            column_number: resolvedLoc.column_number,
            shelf_letter: resolvedLoc.shelf_letter,
            total_copies: total,
            available_copies: available,
            barcode: candidateBarcode,
            cover_url: data.cover_url || buildCompactCoverUrl(bookTitle, bookAuthor, categoryName),
            description: data.description || `رمز الملصق: ${dewey || ''} - الموقع: ${shelfLoc}`,
            pages: data.pages ? Number(data.pages) : undefined,
            language: data.language || 'العربية',
            created_at: new Date().toISOString()
          };
          this.localBooks.unshift(newBook);
          created.push(this.enrichBookLocationFields(newBook));
        }
      } catch (err: any) {
        console.error(`Failed to bulk create book "${data.title}":`, err);
        errors.push(`فشل حفظ "${data.title}": ${err.message || 'خطأ غير معروف'}`);
      }
    }

    if (this.dbType !== 'mysql') {
      this.localBooks = sortBooksByShelfLocation(this.localBooks);
      this.saveLocalStore();
    }

    if (created.length === 0 && booksData.length > 0) {
      throw new Error(errors[0] || 'لم يتمكن النظام من حفظ أي كتاب. يرجى مراجعة صحة البيانات المدخلة.');
    }

    const actorName = callerInfo?.name && callerInfo.name !== 'النظام' ? callerInfo.name : 'مسؤول المكتبة';
    this.addLog({
      action_type: 'books_bulk_imported',
      actor_id: callerInfo?.id,
      actor_name: callerInfo?.name || 'مسؤول المكتبة',
      actor_role: callerInfo?.role && callerInfo.role !== 'system' ? callerInfo.role : 'manager',
      target_type: 'book',
      details: {
        summary: `تم استيراد وفهرسة ${created.length} كتاب بواسطة (${actorName}) من جدول قوقل شيت ودمج النسخ المتطابقة تلقائياً.`
      }
    }).catch(() => {});

    return { count: created.length, books: created, errors };
  }

  async updateBook(
    id: number,
    data: Partial<DBBook>,
    callerInfo?: { name?: string; role?: any; id?: number }
  ): Promise<DBBook | null> {
    await this.init();
    const existingBook = await this.getBookById(id);
    if (!existingBook) return null;

    const touchesLocation =
      data.column_number !== undefined ||
      data.shelf_letter !== undefined ||
      data.shelf_location !== undefined;

    const resolvedLoc = touchesLocation
      ? this.resolveBookLocationPayload(data, existingBook)
      : null;

    let updatedBook: DBBook | null = null;
    if (this.dbType === 'mysql' && this.pool) {
      await this.pool.query(
        `UPDATE books SET 
           title = COALESCE(?, title),
           author = COALESCE(?, author),
           isbn = COALESCE(?, isbn),
           publisher = COALESCE(?, publisher),
           publish_year = COALESCE(?, publish_year),
           category_id = COALESCE(?, category_id),
           dewey_code = COALESCE(?, dewey_code),
           shelf_location = COALESCE(?, shelf_location),
           total_copies = COALESCE(?, total_copies),
           available_copies = COALESCE(?, available_copies),
           cover_url = COALESCE(?, cover_url),
           description = COALESCE(?, description)
         WHERE id = ?`,
        [
          data.title || null,
          data.author || null,
          data.isbn || null,
          data.publisher || null,
          data.publish_year || null,
          data.category_id || null,
          data.dewey_code || null,
          resolvedLoc ? resolvedLoc.shelf_location : data.shelf_location || null,
          data.total_copies ?? null,
          data.available_copies ?? null,
          data.cover_url || null,
          data.description || null,
          id
        ]
      );
      updatedBook = await this.getBookById(id);
    } else {
      const book = this.localBooks.find((b) => b.id === id);
      if (!book) return null;
      Object.assign(book, data);
      if (resolvedLoc) {
        book.shelf_location = resolvedLoc.shelf_location;
        book.column_number = resolvedLoc.column_number;
        book.shelf_letter = resolvedLoc.shelf_letter;
      }
      if (data.category_id !== undefined) {
        book.category_id = data.category_id ? Number(data.category_id) : undefined;
        const cat = this.localCategories.find((c) => c.id === book.category_id);
        book.category_name = cat?.name;
      }
      this.localBooks = sortBooksByShelfLocation(this.localBooks);
      this.saveLocalStore();
      updatedBook = this.enrichBookLocationFields(book);
    }

    if (callerInfo && updatedBook) {
      this.addLog({
        action_type: 'book_updated',
        actor_id: callerInfo.id,
        actor_name: callerInfo.name || 'أمين الفهرسة',
        actor_role: callerInfo.role || 'librarian',
        target_type: 'book',
        target_id: id,
        target_title: updatedBook.title,
        details: {
          book_title: updatedBook.title,
          book_barcode: updatedBook.barcode,
          summary: `تم تعديل بيانات كتاب "${updatedBook.title}" بواسطة (${callerInfo.name || 'أمين الفهرسة'}).`
        }
      }).catch(() => {});
    }

    return updatedBook;
  }

  async deleteBook(
    id: number,
    callerInfo?: { name?: string; role?: any; id?: number }
  ): Promise<boolean> {
    await this.init();
    const bookToDelete = await this.getBookById(id);
    let ok = false;
    if (this.dbType === 'mysql' && this.pool) {
      await this.pool.query('DELETE FROM books WHERE id = ?', [id]);
      try {
        await this.pool.query('DELETE FROM user_saved_books WHERE book_id = ?', [id]);
      } catch (_) {}
      ok = true;
    } else {
      const idx = this.localBooks.findIndex((b) => b.id === id);
      if (idx !== -1) {
        this.localBooks.splice(idx, 1);
        this.localSavedBooks = this.localSavedBooks.filter((s) => s.book_id !== id);
        this.saveLocalStore();
        ok = true;
      }
    }

    if (ok && bookToDelete) {
      this.addLog({
        action_type: 'book_deleted',
        actor_id: callerInfo?.id,
        actor_name: callerInfo?.name || 'مسؤول المكتبة',
        actor_role: callerInfo?.role || 'manager',
        target_type: 'book',
        target_id: id,
        target_title: bookToDelete.title,
        details: {
          book_title: bookToDelete.title,
          book_barcode: bookToDelete.barcode,
          summary: `تم حذف كتاب "${bookToDelete.title}" من سجلات المكتبة بواسطة (${callerInfo?.name || 'مسؤول المكتبة'}).`
        }
      }).catch(() => {});
    }

    return ok;
  }

  async clearAllBooks(
    callerInfo?: { name?: string; role?: any; id?: number }
  ): Promise<{ success: boolean; count: number }> {
    await this.init();
    const count = this.localBooks.length;
    if (this.dbType === 'mysql' && this.pool) {
      try {
        await this.pool.query('DELETE FROM circulation_records');
        await this.pool.query('DELETE FROM borrow_requests');
        await this.pool.query('DELETE FROM books');
      } catch (e) {
        console.error('MySQL clear books error:', e);
      }
    }
    this.localBooks = [];
    this.localLoans = [];
    this.localRequests = [];
    this.saveLocalStore();

    if (callerInfo) {
      this.addLog({
        action_type: 'book_deleted',
        actor_id: callerInfo.id,
        actor_name: callerInfo.name || 'المشرف العام',
        actor_role: callerInfo.role && callerInfo.role !== 'system' ? callerInfo.role : 'admin',
        target_type: 'book',
        details: {
          summary: `تم تفريغ وحذف جميع الكتب من الفهرس بالكامل بواسطة (${callerInfo.name || 'المشرف العام'}) - تم مسح ${count} كتاب.`
        }
      }).catch(() => {});
    }

    return { success: true, count };
  }

  // --- Circulation (Borrow / Return / Renew) ---
  async borrowBook(
    bookBarcodeOrId: string | number,
    userIdentifier: string | number,
    days = 14,
    processedBy = 'أمين المكتبة',
    patronPhone?: string,
    callerRole: 'admin' | 'manager' | 'librarian' = 'librarian',
    callerId?: number,
    logActivity = true,
    loanType: 'external' | 'internal' = 'external',
    overrideLimit = false,
    allowOverdue = false
  ): Promise<{ success: boolean; message: string; record?: DBBorrowRecord }> {
    await this.init();

    // Find book
    let book: DBBook | null = null;
    if (typeof bookBarcodeOrId === 'number') {
      book = await this.getBookById(bookBarcodeOrId);
    } else {
      book = await this.getBookByBarcode(bookBarcodeOrId);
    }

    if (!book) {
      return { success: false, message: 'الكتاب غير موجود في السجل.' };
    }

    if (book.available_copies <= 0) {
      return { success: false, message: 'عذراً، جميع نسخ هذا الكتاب مستعارة حالياً.' };
    }

    // Find patron
    let patron: DBUser | null = null;
    if (typeof userIdentifier === 'number') {
      patron = await this.getUserById(userIdentifier);
    } else {
      patron = await this.getUserByBarcodeOrStudentId(userIdentifier);
    }

    if (!patron) {
      return { success: false, message: 'المستعير غير مسجل في النظام. يرجى تسجيل حساب المستعير أولاً.' };
    }

    if (patron.status === 'suspended') {
      return { success: false, message: 'الحساب موقوف حاليًا الرجاء مراجعة مسؤول المكتبة' };
    }

    if (patron.role === 'search_only' || patron.is_search_only) {
      return { success: false, message: 'تنبيه: هذا الحساب محدد كـ "حساب بحث فقط" في النظام ولا يمكن تسجيل إعارات عليه.' };
    }

    // Update phone if provided or if identifier looks like a phone number
    const maybePhone = (patronPhone && patronPhone.trim()) || (typeof userIdentifier === 'string' && /^05\d{8}$/.test(userIdentifier.trim()) ? userIdentifier.trim() : '');
    if (maybePhone && patron.phone !== maybePhone) {
      patron.phone = maybePhone;
      if (this.dbType === 'mysql' && this.pool) {
        await this.pool.query('UPDATE users SET phone = ? WHERE id = ?', [maybePhone, patron.id]);
      } else {
        this.saveLocalStore();
      }
    }

    // Check active loans limit (Staff Discretion & Freedom: allow override)
    const patronLoans = await this.getPatronLoans(patron.id);
    const activeLoans = patronLoans.filter((l) => l.status === 'active' || l.status === 'overdue' || l.status === 'renewed');
    const isStaff = callerRole === 'admin' || callerRole === 'manager' || callerRole === 'librarian';

    if (loanType === 'external') {
      const restriction = await this.evaluateExternalBorrowRestriction(book, { isStaffAction: isStaff });
      if (restriction.blocked) {
        return { success: false, message: restriction.reason };
      }
    }

    if (activeLoans.length >= patron.max_borrow_limit && !overrideLimit && !isStaff) {
      return { success: false, message: `تجاوز المستعير الحد الأقصى المسموح به للإعارة (${patron.max_borrow_limit} كتب).` };
    }

    const today = new Date();
    const dueDate = new Date();
    if (loanType === 'internal') {
      // Internal loan: default to same day
      dueDate.setDate(today.getDate() + (days > 0 ? days : 0));
    } else {
      // External loan: default to given days or 14
      dueDate.setDate(today.getDate() + (days > 0 ? days : 14));
    }

    const borrowDateStr = today.toISOString().split('T')[0];
    const dueDateStr = dueDate.toISOString().split('T')[0];
    const loanTypeLabel = loanType === 'internal' ? 'استعارة داخلية (قاعة المكتبة)' : 'استعارة خارجية (للمنزل)';
    const patronIsTeacher = this.isTeacherAccount(patron);
    const patronGrade = patronIsTeacher ? '' : (patron.grade_section || '');
    const patronRoleLabel = this.getBorrowerRoleLabel(patron);
    const successMsg =
      loanType === 'internal'
        ? `تم تسجيل الاستعارة الداخلية لكتاب "${book.title}" للمستعير "${patron.full_name}" بنجاح (مطالعة داخل قاعة المكتبة لليوم نفسه).`
        : `تمت إعارة كتاب "${book.title}" للمستعير "${patron.full_name}" بنجاح (استعارة خارجية حتى ${dueDateStr}).`;

    if (this.dbType === 'mysql' && this.pool) {
      const [res]: any = await this.pool.query(
        `INSERT INTO borrow_records 
         (book_id, user_id, borrow_date, due_date, status, renewal_count, fine_amount, processed_by)
         VALUES (?, ?, ?, ?, 'active', 0, 0.00, ?)`,
        [book.id, patron.id, borrowDateStr, dueDateStr, processedBy]
      );
      // Decrement available copies
      await this.pool.query('UPDATE books SET available_copies = available_copies - 1 WHERE id = ?', [book.id]);

      const record: DBBorrowRecord = {
        id: res.insertId,
        book_id: book.id,
        book_title: book.title,
        book_barcode: book.barcode,
        book_author: book.author,
        loan_type: loanType,
        user_id: patron.id,
        user_name: patron.full_name,
        user_student_id: patron.student_id,
        user_phone: patron.phone || patronPhone || '',
        user_grade: patronGrade,
        user_role: patron.role,
        user_is_teacher: patronIsTeacher,
        borrow_date: borrowDateStr,
        due_date: dueDateStr,
        status: 'active',
        renewal_count: 0,
        fine_amount: 0,
        processed_by: processedBy
      };

      if (logActivity) {
        this.addLog({
          action_type: 'book_borrowed',
          actor_id: callerId,
          actor_name: processedBy,
          actor_role: callerRole,
          target_type: 'circulation',
          target_id: record.id,
          target_title: book.title,
          details: {
            loan_type: loanType,
            loan_type_label: loanTypeLabel,
            borrower_name: patron.full_name,
            borrower_id: patron.student_id || patron.id,
            borrower_role: patronRoleLabel,
            borrower_phone: patron.phone || patronPhone,
            borrower_grade: patronGrade || undefined,
            lender_name: processedBy,
            lender_role: callerRole,
            book_title: book.title,
            book_barcode: book.barcode,
            book_shelf: book.shelf_location,
            book_category: book.category_name,
            due_date: dueDateStr,
            loan_days: days,
            summary: `تمت ال${loanType === 'internal' ? 'استعارة الداخلية' : 'إعارة الخارجية'} لكتاب "${book.title}" للمستعير "${patron.full_name}" بواسطة (${processedBy}) حتى ${dueDateStr}.`
          }
        }).catch(() => {});
      }

      return { success: true, message: successMsg, record };
    }

    // Local fallback
    book.available_copies = Math.max(0, book.available_copies - 1);
    const newId = this.localLoans.length > 0 ? Math.max(...this.localLoans.map((l) => l.id)) + 1 : 1;
    const record: DBBorrowRecord = {
      id: newId,
      book_id: book.id,
      book_title: book.title,
      book_barcode: book.barcode,
      book_author: book.author,
      loan_type: loanType,
      user_id: patron.id,
      user_name: patron.full_name,
      user_student_id: patron.student_id,
      user_phone: patron.phone || patronPhone || '',
      user_grade: patronGrade,
      user_role: patron.role,
      user_is_teacher: patronIsTeacher,
      borrow_date: borrowDateStr,
      due_date: dueDateStr,
      return_date: null,
      status: 'active',
      renewal_count: 0,
      fine_amount: 0,
      processed_by: processedBy
    };
    this.localLoans.unshift(record);
    this.saveLocalStore();

    if (logActivity) {
      this.addLog({
        action_type: 'book_borrowed',
        actor_id: callerId,
        actor_name: processedBy,
        actor_role: callerRole,
        target_type: 'circulation',
        target_id: record.id,
        target_title: book.title,
        details: {
          loan_type: loanType,
          loan_type_label: loanTypeLabel,
          borrower_name: patron.full_name,
          borrower_id: patron.student_id || patron.id,
          borrower_role: patronRoleLabel,
          borrower_phone: patron.phone || patronPhone,
          borrower_grade: patronGrade || undefined,
          lender_name: processedBy,
          lender_role: callerRole,
          book_title: book.title,
          book_barcode: book.barcode,
          book_shelf: book.shelf_location,
          book_category: book.category_name,
          due_date: dueDateStr,
          loan_days: days,
          summary: `تمت ال${loanType === 'internal' ? 'استعارة الداخلية' : 'إعارة الخارجية'} لكتاب "${book.title}" للمستعير "${patron.full_name}" بواسطة (${processedBy}) حتى ${dueDateStr}.`
        }
      }).catch(() => {});
    }

    return { success: true, message: successMsg, record };
  }

  async returnBook(
    recordIdOrBarcode: number | string,
    processedBy = 'أمين المكتبة',
    callerRole: 'admin' | 'manager' | 'librarian' = 'librarian',
    callerId?: number
  ): Promise<{ success: boolean; message: string }> {
    await this.init();
    const today = new Date();
    const returnDateStr = today.toISOString().split('T')[0];

    let loan: DBBorrowRecord | null = null;
    const cleanStr = String(recordIdOrBarcode).trim().toLowerCase();
    const maybeNum = Number(cleanStr.replace('#', ''));

    if (!isNaN(maybeNum) && maybeNum > 0) {
      loan = this.localLoans.find((l) => l.id === maybeNum && (l.status === 'active' || l.status === 'overdue' || l.status === 'renewed')) || null;
    }
    if (!loan) {
      loan = this.localLoans.find((l) => 
        (l.book_barcode.toLowerCase() === cleanStr || l.book_title.toLowerCase().includes(cleanStr)) && 
        (l.status === 'active' || l.status === 'overdue' || l.status === 'renewed')
      ) || null;
    }

    if (this.dbType === 'mysql' && this.pool) {
      let query = 'SELECT b.*, bk.title as book_title, bk.barcode as book_barcode, bk.id as real_book_id FROM borrow_records b JOIN books bk ON b.book_id = bk.id WHERE b.status IN ("active", "overdue", "renewed")';
      const params: any[] = [];
      if (!isNaN(maybeNum) && maybeNum > 0) {
        query += ' AND (b.id = ? OR LOWER(bk.barcode) = ? OR LOWER(bk.title) LIKE ?) LIMIT 1';
        params.push(maybeNum, cleanStr, `%${cleanStr}%`);
      } else {
        query += ' AND (LOWER(bk.barcode) = ? OR LOWER(bk.isbn) = ? OR LOWER(bk.title) LIKE ?) LIMIT 1';
        params.push(cleanStr, cleanStr, `%${cleanStr}%`);
      }
      const [rows] = await this.pool.query<any[]>(query, params);
      if (rows.length === 0) {
        return { success: false, message: 'لم يتم العثور على إعارة نشطة لهذا الكتاب أو الرقم.' };
      }
      const dbLoan = rows[0];
      await this.pool.query('UPDATE borrow_records SET status = "returned", return_date = ? WHERE id = ?', [returnDateStr, dbLoan.id]);
      await this.pool.query('UPDATE books SET available_copies = available_copies + 1 WHERE id = ?', [dbLoan.book_id]);

      const localMirror = this.localLoans.find((l) => l.id === dbLoan.id);
      if (localMirror) {
        localMirror.status = 'returned';
        localMirror.return_date = returnDateStr;
      }
      await this.reconcileApprovedRequestsWithLoans({
        id: dbLoan.id,
        user_id: dbLoan.user_id,
        book_id: dbLoan.book_id,
        return_date: returnDateStr,
      });

      this.addLog({
        action_type: 'book_returned',
        actor_id: callerId,
        actor_name: processedBy,
        actor_role: callerRole,
        target_type: 'circulation',
        target_id: dbLoan.id,
        target_title: dbLoan.book_title,
        details: {
          borrower_name: dbLoan.user_name,
          borrower_id: dbLoan.user_student_id,
          lender_name: processedBy,
          lender_role: callerRole,
          book_title: dbLoan.book_title,
          book_barcode: dbLoan.book_barcode,
          return_date: returnDateStr,
          due_date: dbLoan.due_date,
          is_overdue: dbLoan.due_date < returnDateStr,
          summary: `تم استلام وإرجاع كتاب "${dbLoan.book_title}" من المستعير "${dbLoan.user_name}" بواسطة (${processedBy}).`
        }
      }).catch(() => {});

      return { success: true, message: `تم استرجاع كتاب "${dbLoan.book_title}" وتحديث حالة النسخة بنجاح.` };
    }

    if (!loan) {
      return { success: false, message: 'لم يتم العثور على إعارة نشطة لهذا الكتاب.' };
    }

    loan.status = 'returned';
    loan.return_date = returnDateStr;
    const book = this.localBooks.find((b) => b.id === loan!.book_id);
    if (book) {
      book.available_copies = Math.min(book.total_copies, book.available_copies + 1);
    }
    this.saveLocalStore();
    await this.reconcileApprovedRequestsWithLoans({
      id: loan.id,
      user_id: loan.user_id,
      book_id: loan.book_id,
      return_date: returnDateStr,
    });

    this.addLog({
      action_type: 'book_returned',
      actor_id: callerId,
      actor_name: processedBy,
      actor_role: callerRole,
      target_type: 'circulation',
      target_id: loan.id,
      target_title: loan.book_title,
      details: {
        borrower_name: loan.user_name,
        borrower_id: loan.user_student_id,
        borrower_grade: loan.user_grade,
        lender_name: processedBy,
        lender_role: callerRole,
        book_title: loan.book_title,
        book_barcode: loan.book_barcode,
        return_date: returnDateStr,
        due_date: loan.due_date,
        is_overdue: loan.due_date < returnDateStr,
        summary: `تم استلام وإرجاع كتاب "${loan.book_title}" من المستعير "${loan.user_name}" بواسطة (${processedBy}).`
      }
    }).catch(() => {});

    return { success: true, message: `تم استرجاع كتاب "${loan.book_title}" وتحديث حالة النسخة بنجاح.` };
  }

  async renewLoan(
    recordId: number,
    extraDays = 7,
    processedBy = 'أمين المكتبة',
    callerRole: 'admin' | 'manager' | 'librarian' | 'student' | 'teacher' | 'system' = 'librarian',
    callerId?: number
  ): Promise<{ success: boolean; message: string }> {
    await this.init();
    const maxRenewals = Number(this.localSettings.max_renewals) || 2;

    if (this.dbType === 'mysql' && this.pool) {
      const [rows] = await this.pool.query<any[]>(
        `SELECT br.*, b.title as book_title, b.barcode as book_barcode, u.full_name as user_name, u.student_id as user_student_id
         FROM borrow_records br
         JOIN books b ON br.book_id = b.id
         JOIN users u ON br.user_id = u.id
         WHERE br.id = ? LIMIT 1`,
        [recordId]
      );
      if (rows.length === 0) return { success: false, message: 'سجل الإعارة غير موجود.' };
      const loan = rows[0];
      const isStaff = callerRole === 'admin' || callerRole === 'manager' || callerRole === 'librarian';
      if (!isStaff && loan.renewal_count >= maxRenewals) {
        return { success: false, message: `تم استنفاذ الحد الأقصى لمرات التجديد (${maxRenewals} مرات).` };
      }
      const currentDue = new Date(loan.due_date);
      currentDue.setDate(currentDue.getDate() + extraDays);
      const newDueStr = currentDue.toISOString().split('T')[0];
      await this.pool.query(
        'UPDATE borrow_records SET due_date = ?, renewal_count = renewal_count + 1, status = "renewed" WHERE id = ?',
        [newDueStr, recordId]
      );

      this.addLog({
        action_type: 'loan_renewed',
        actor_id: callerId,
        actor_name: processedBy,
        actor_role: callerRole,
        target_type: 'circulation',
        target_id: loan.id,
        target_title: loan.book_title,
        details: {
          borrower_name: loan.user_name,
          borrower_id: loan.user_student_id,
          lender_name: processedBy,
          lender_role: callerRole,
          book_title: loan.book_title,
          book_barcode: loan.book_barcode,
          due_date: newDueStr,
          loan_days: extraDays,
          summary: `تم تجديد فترة إعارة كتاب "${loan.book_title}" للمستعير "${loan.user_name}" (${extraDays} أيام إضافية) حتى ${newDueStr}.`
        }
      }).catch(() => {});

      return { success: true, message: `تم تمديد الإعارة بنجاح لمدة ${extraDays} أيام إضافية حتى ${newDueStr}.` };
    }

    const loan = this.localLoans.find((l) => l.id === recordId);
    if (!loan) return { success: false, message: 'سجل الإعارة غير موجود.' };
    const isStaff = callerRole === 'admin' || callerRole === 'manager' || callerRole === 'librarian';
    if (!isStaff && loan.renewal_count >= maxRenewals) {
      return { success: false, message: `تم استنفاذ الحد الأقصى لمرات التجديد (${maxRenewals} مرات).` };
    }

    const currentDue = new Date(loan.due_date);
    currentDue.setDate(currentDue.getDate() + extraDays);
    loan.due_date = currentDue.toISOString().split('T')[0];
    loan.renewal_count += 1;
    loan.status = 'renewed';
    this.saveLocalStore();

    this.addLog({
      action_type: 'loan_renewed',
      actor_id: callerId,
      actor_name: processedBy,
      actor_role: callerRole,
      target_type: 'circulation',
      target_id: loan.id,
      target_title: loan.book_title,
      details: {
        borrower_name: loan.user_name,
        borrower_id: loan.user_student_id,
        lender_name: processedBy,
        lender_role: callerRole,
        book_title: loan.book_title,
        book_barcode: loan.book_barcode,
        due_date: loan.due_date,
        loan_days: extraDays,
        summary: `تم تجديد فترة إعارة كتاب "${loan.book_title}" للمستعير "${loan.user_name}" (${extraDays} أيام إضافية) حتى ${loan.due_date}.`
      }
    }).catch(() => {});

    return { success: true, message: `تم تمديد الإعارة بنجاح لمدة ${extraDays} أيام إضافية حتى ${loan.due_date}.` };
  }

  async getActiveLoans(): Promise<DBBorrowRecord[]> {
    await this.init();
    const todayStr = new Date().toISOString().split('T')[0];

    if (this.dbType === 'mysql' && this.pool) {
      const [rows] = await this.pool.query<any[]>(
        `SELECT br.*, 
                b.title as book_title, b.barcode as book_barcode, b.author as book_author,
                u.full_name as user_name, u.student_id as user_student_id, u.grade_section as user_grade,
                u.role as user_role, u.is_teacher as user_is_teacher
         FROM borrow_records br
         JOIN books b ON br.book_id = b.id
         JOIN users u ON br.user_id = u.id
         WHERE br.status IN ('active', 'renewed', 'overdue')
         ORDER BY br.due_date ASC`
      );
      return rows.map((r) => {
        const isOverdue = r.due_date < todayStr;
        const userIsTeacher = r.user_role === 'teacher' || Boolean(r.user_is_teacher);
        return {
          ...r,
          user_is_teacher: userIsTeacher,
          user_grade: userIsTeacher || r.user_role !== 'student' ? '' : (r.user_grade || ''),
          status: isOverdue ? 'overdue' : r.status
        };
      });
    }

    return this.localLoans
      .filter((l) => l.status === 'active' || l.status === 'renewed' || l.status === 'overdue')
      .map((l) => {
        const isOverdue = l.due_date < todayStr;
        const user = this.localUsers.find((u) => u.id === l.user_id);
        const userRole = user?.role || l.user_role;
        const userIsTeacher = userRole === 'teacher' || Boolean(user?.is_teacher ?? l.user_is_teacher);
        return {
          ...l,
          user_role: userRole,
          user_is_teacher: userIsTeacher,
          user_grade: userIsTeacher || (userRole && userRole !== 'student') ? '' : (user?.grade_section ?? l.user_grade ?? ''),
          status: isOverdue ? 'overdue' : l.status
        };
      });
  }

  async getPatronLoans(userId: number): Promise<DBBorrowRecord[]> {
    await this.init();
    const todayStr = new Date().toISOString().split('T')[0];
    if (this.dbType === 'mysql' && this.pool) {
      const [rows] = await this.pool.query<any[]>(
        `SELECT br.*, 
                b.title as book_title, b.barcode as book_barcode, b.author as book_author,
                u.full_name as user_name, u.student_id as user_student_id, u.grade_section as user_grade,
                u.role as user_role, u.is_teacher as user_is_teacher
         FROM borrow_records br
         JOIN books b ON br.book_id = b.id
         JOIN users u ON br.user_id = u.id
         WHERE br.user_id = ?
         ORDER BY br.id DESC`,
        [userId]
      );
      return rows.map((r) => {
        const userIsTeacher = r.user_role === 'teacher' || Boolean(r.user_is_teacher);
        const isReturned = r.status === 'returned';
        const effectiveStatus: DBBorrowRecord['status'] = isReturned
          ? 'returned'
          : (r.status === 'active' || r.status === 'renewed') && r.due_date < todayStr
          ? 'overdue'
          : r.status;
        return {
          ...r,
          status: effectiveStatus,
          user_is_teacher: userIsTeacher,
          user_grade: userIsTeacher || r.user_role !== 'student' ? '' : (r.user_grade || ''),
        };
      });
    }
    const user = this.localUsers.find((u) => u.id === userId);
    const userRole = user?.role;
    const userIsTeacher = this.isTeacherAccount(user);
    return this.localLoans
      .filter((l) => l.user_id === userId)
      .sort((a, b) => b.id - a.id)
      .map((l) => {
        const isReturned = l.status === 'returned';
        const effectiveStatus: DBBorrowRecord['status'] = isReturned
          ? 'returned'
          : (l.status === 'active' || l.status === 'renewed') && l.due_date < todayStr
          ? 'overdue'
          : l.status;
        return {
          ...l,
          status: effectiveStatus,
          user_role: userRole || l.user_role,
          user_is_teacher: userIsTeacher || Boolean(l.user_is_teacher),
          user_grade: userIsTeacher || (userRole && userRole !== 'student') ? '' : (user?.grade_section ?? l.user_grade ?? ''),
        };
      });
  }

  async getAllLoansHistory(limit = 100): Promise<DBBorrowRecord[]> {
    await this.init();
    if (this.dbType === 'mysql' && this.pool) {
      const [rows] = await this.pool.query<any[]>(
        `SELECT br.*, 
                COALESCE(b.title, br.book_title, 'كتاب') as book_title, 
                COALESCE(b.barcode, br.book_barcode, '') as book_barcode, 
                COALESCE(b.author, br.book_author, '') as book_author,
                COALESCE(u.full_name, br.user_name, 'مستعير') as user_name, 
                COALESCE(u.student_id, br.user_student_id, '') as user_student_id, 
                COALESCE(u.grade_section, br.user_grade, '') as user_grade,
                u.role as user_role,
                u.is_teacher as user_is_teacher
         FROM borrow_records br
         LEFT JOIN books b ON br.book_id = b.id
         LEFT JOIN users u ON br.user_id = u.id
         ORDER BY br.id DESC
         LIMIT ?`,
        [limit]
      );
      return rows.map((r) => {
        const userIsTeacher = r.user_role === 'teacher' || Boolean(r.user_is_teacher);
        return {
          ...r,
          user_is_teacher: userIsTeacher,
          user_grade: userIsTeacher || (r.user_role && r.user_role !== 'student') ? '' : (r.user_grade || ''),
        };
      });
    }
    return this.localLoans.slice(0, limit).map((loan) => {
      const user = this.localUsers.find((u) => u.id === loan.user_id || (u.student_id && u.student_id === loan.user_student_id));
      const book = this.localBooks.find((b) => b.id === loan.book_id || (b.barcode && b.barcode === loan.book_barcode));
      const userRole = user?.role || loan.user_role;
      const userIsTeacher = userRole === 'teacher' || Boolean(user?.is_teacher ?? loan.user_is_teacher);
      return {
        ...loan,
        user_name: loan.user_name || user?.full_name || 'مستعير',
        user_student_id: loan.user_student_id || user?.student_id || '',
        user_role: userRole,
        user_is_teacher: userIsTeacher,
        user_grade: userIsTeacher || (userRole && userRole !== 'student') ? '' : (user?.grade_section || loan.user_grade || ''),
        user_phone: loan.user_phone || user?.phone || '',
        book_title: loan.book_title || book?.title || 'كتاب',
        book_barcode: loan.book_barcode || book?.barcode || '',
        book_author: loan.book_author || book?.author || '',
      };
    });
  }

  async getAllLoans(): Promise<DBBorrowRecord[]> {
    await this.init();
    if (this.dbType === 'mysql' && this.pool) {
      const [rows] = await this.pool.query<any[]>(
        `SELECT br.*, 
                COALESCE(b.title, br.book_title, 'كتاب') as book_title, 
                COALESCE(b.barcode, br.book_barcode, '') as book_barcode, 
                COALESCE(b.author, br.book_author, '') as book_author,
                COALESCE(u.full_name, br.user_name, 'مستعير') as user_name, 
                COALESCE(u.student_id, br.user_student_id, '') as user_student_id, 
                COALESCE(u.grade_section, br.user_grade, '') as user_grade,
                u.role as user_role,
                u.is_teacher as user_is_teacher
         FROM borrow_records br
         LEFT JOIN books b ON br.book_id = b.id
         LEFT JOIN users u ON br.user_id = u.id
         ORDER BY br.id DESC`
      );
      return rows.map((r) => {
        const userIsTeacher = r.user_role === 'teacher' || Boolean(r.user_is_teacher);
        return {
          ...r,
          user_is_teacher: userIsTeacher,
          user_grade: userIsTeacher || (r.user_role && r.user_role !== 'student') ? '' : (r.user_grade || ''),
        };
      });
    }
    return this.localLoans.map((loan) => {
      const user = this.localUsers.find((u) => u.id === loan.user_id || (u.student_id && u.student_id === loan.user_student_id));
      const book = this.localBooks.find((b) => b.id === loan.book_id || (b.barcode && b.barcode === loan.book_barcode));
      const userRole = user?.role || loan.user_role;
      const userIsTeacher = userRole === 'teacher' || Boolean(user?.is_teacher ?? loan.user_is_teacher);
      return {
        ...loan,
        user_name: loan.user_name || user?.full_name || 'مستعير',
        user_student_id: loan.user_student_id || user?.student_id || '',
        user_role: userRole,
        user_is_teacher: userIsTeacher,
        user_grade: userIsTeacher || (userRole && userRole !== 'student') ? '' : (user?.grade_section || loan.user_grade || ''),
        user_phone: loan.user_phone || user?.phone || '',
        book_title: loan.book_title || book?.title || 'كتاب',
        book_barcode: loan.book_barcode || book?.barcode || '',
        book_author: loan.book_author || book?.author || '',
      };
    });
  }

  // --- Dashboard Statistics & Library Recalculation ---
  private inferCategoryFromDeweyNumber(rawCode?: string | null, rawDesc?: string | null): { name: string; dewey: string } | null {
    const candidates = [rawCode, rawDesc].filter(Boolean).map((v) => String(v));
    let numericStr = '';
    for (const c of candidates) {
      const match = c.match(/(?:^|\D)(\d{1,3})(?:\.\d+)?(?:\D|$)/);
      if (match && match[1]) {
        numericStr = match[1];
        break;
      }
    }
    if (!numericStr) return null;
    const padded = numericStr.length <= 2 ? numericStr.padStart(3, '0') : numericStr;
    const num = Number(padded);
    if (isNaN(num)) return null;

    if (num >= 0 && num < 100) return { name: 'المعارف العامة', dewey: '000' };
    if (num >= 100 && num < 200) return { name: 'الفلسفة وعلم النفس', dewey: '100' };
    if (num >= 200 && num < 300) return { name: 'العلوم الدينية', dewey: '200' };
    if (num >= 300 && num < 400) return { name: 'العلوم الاجتماعية', dewey: '300' };
    if (num >= 400 && num < 500) return { name: 'اللغة العربية واللغات', dewey: '400' };
    if (num >= 500 && num < 600) return { name: 'العلوم الطبيعية والرياضيات', dewey: '500' };
    if (num >= 600 && num < 700) return { name: 'العلوم التطبيقية والتقنية', dewey: '600' };
    if (num >= 700 && num < 800) return { name: 'الفنون والرياضة', dewey: '700' };
    if (num >= 800 && num < 900) return { name: 'الأدب والبلاغة', dewey: '800' };
    if (num >= 900 && num < 1000) return { name: 'التاريخ والجغرافيا', dewey: '900' };
    return null;
  }

  private extractValidBookCategoryName(book: any): string | null {
    const raw = (book?.category_name || book?.categoryRaw || book?.category_raw || '').toString().trim();
    if (!raw) return null;
    const ignored = new Set(['غير محدد', 'بدون', 'بدون قسم', 'لا يوجد', '-', '—', 'null', 'undefined', 'n/a']);
    if (ignored.has(raw.toLowerCase())) return null;
    const normTitle = (book?.title || '').trim().toLowerCase();
    const normAuthor = (book?.author || '').trim().toLowerCase();
    if (raw.toLowerCase() === normTitle || (normAuthor && raw.toLowerCase() === normAuthor)) {
      return null;
    }
    if (raw.length > 35 || raw.split(/\s+/).length > 5) {
      return null;
    }
    return raw.slice(0, 100);
  }

  async recalculateCategoriesAndStats(
    callerInfo?: { name?: string; role?: any; id?: number }
  ): Promise<{
    success: boolean;
    createdCategories: number;
    mergedCategories: number;
    repairedBooks: number;
    syncedBookNames: number;
    repairedCopies: number;
    totalCategories: number;
    totalBooks: number;
    uncategorizedBooks: number;
    categories: any[];
    stats: any;
    recalculatedAt: string;
  }> {
    await this.init();

    let createdCategories = 0;
    let mergedCategories = 0;
    let repairedBooks = 0;
    let syncedBookNames = 0;
    let repairedCopies = 0;

    // 1. Deduplicate categories sharing the exact same normalized Arabic name
    let categories = [...(await this.getCategories())];
    const primaryByNorm = new Map<string, any>();
    const duplicateToPrimaryId = new Map<number, number>();

    for (const cat of categories.sort((a: any, b: any) => Number(a.id) - Number(b.id))) {
      const normName = normalizeArabic(cat.name);
      if (!normName) continue;
      if (primaryByNorm.has(normName)) {
        const primary = primaryByNorm.get(normName)!;
        duplicateToPrimaryId.set(Number(cat.id), Number(primary.id));
      } else {
        primaryByNorm.set(normName, cat);
      }
    }

    if (duplicateToPrimaryId.size > 0) {
      if (this.dbType === 'mysql' && this.pool) {
        for (const [dupId, primaryId] of duplicateToPrimaryId.entries()) {
          await this.pool.query('UPDATE books SET category_id = ? WHERE category_id = ?', [primaryId, dupId]);
          await this.pool.query('DELETE FROM categories WHERE id = ?', [dupId]);
          mergedCategories++;
        }
      } else {
        for (const b of this.localBooks) {
          if (b.category_id && duplicateToPrimaryId.has(Number(b.category_id))) {
            const primaryId = duplicateToPrimaryId.get(Number(b.category_id))!;
            const primaryCat = categories.find((c: any) => Number(c.id) === primaryId);
            b.category_id = primaryId;
            if (primaryCat) b.category_name = primaryCat.name;
            repairedBooks++;
          }
        }
        this.localCategories = this.localCategories.filter(
          (c: any) => !duplicateToPrimaryId.has(Number(c.id))
        );
        mergedCategories = duplicateToPrimaryId.size;
      }
      categories = [...(await this.getCategories())];
    }

    const catById = new Map<number, any>();
    const catByNormName = new Map<string, any>();
    for (const c of categories) {
      catById.set(Number(c.id), c);
      const norm = normalizeArabic(c.name);
      if (norm && !catByNormName.has(norm)) {
        catByNormName.set(norm, c);
      }
    }

    const findMatchingExistingByDewey = (dewey: string, inferredName: string): any | null => {
      const normInferred = normalizeArabic(inferredName);
      if (catByNormName.has(normInferred)) return catByNormName.get(normInferred);

      const hundreds = dewey.charAt(0);
      const byDewey = categories.find((c: any) => String(c.dewey_code || '').trim().startsWith(hundreds));
      if (byDewey) return byDewey;

      // Keyword fallback for custom names matching standard Dewey domains
      if (hundreds === '0') {
        return categories.find((c: any) => normalizeArabic(c.name).includes('معارف')) || null;
      }
      if (hundreds === '2') {
        return (
          categories.find((c: any) => {
            const n = normalizeArabic(c.name);
            return n.includes('دين') || n.includes('اسلام');
          }) || null
        );
      }
      return null;
    };

    const resolveOrCreateCategory = async (targetName: string, deweyHint = ''): Promise<any | null> => {
      const clean = targetName.trim();
      if (!clean) return null;
      const norm = normalizeArabic(clean);
      if (catByNormName.has(norm)) {
        return catByNormName.get(norm);
      }
      const created = await this.findOrCreateCategory(clean, deweyHint);
      if (created) {
        if (!catById.has(Number(created.id))) {
          createdCategories++;
        }
        catById.set(Number(created.id), created);
        catByNormName.set(normalizeArabic(created.name), created);
      }
      return created;
    };

    // 2. Scan all books & repair/link categories + verify available_copies against active loans
    const activeLoans = await this.getActiveLoans();
    const activeLoansCountByBookId = new Map<number, number>();
    for (const loan of activeLoans) {
      const bId = Number(loan.book_id);
      activeLoansCountByBookId.set(bId, (activeLoansCountByBookId.get(bId) || 0) + 1);
    }

    const booksList = this.dbType === 'mysql' ? await this.getBooks() : this.localBooks;

    for (const book of booksList) {
      const currentCatId = book.category_id ? Number(book.category_id) : undefined;
      const validCat = currentCatId ? catById.get(currentCatId) : undefined;

      if (validCat) {
        if (this.dbType !== 'mysql' && book.category_name !== validCat.name) {
          book.category_name = validCat.name;
          syncedBookNames++;
        }
      } else {
        // Book has missing or broken category_id -> resolve from category_name or Dewey code
        const explicitName = this.extractValidBookCategoryName(book);
        const deweyGuess = this.inferCategoryFromDeweyNumber(book.dewey_code, book.description);

        let targetCat: any | null = null;
        if (explicitName && explicitName !== 'عام') {
          targetCat = await resolveOrCreateCategory(explicitName, deweyGuess?.dewey || '');
        } else if (deweyGuess) {
          targetCat =
            findMatchingExistingByDewey(deweyGuess.dewey, deweyGuess.name) ||
            (await resolveOrCreateCategory(deweyGuess.name, deweyGuess.dewey));
        } else if (explicitName === 'عام') {
          targetCat = await resolveOrCreateCategory('عام');
        }

        if (targetCat) {
          if (this.dbType === 'mysql' && this.pool) {
            await this.pool.query('UPDATE books SET category_id = ? WHERE id = ?', [targetCat.id, book.id]);
          } else {
            book.category_id = Number(targetCat.id);
            book.category_name = targetCat.name;
          }
          repairedBooks++;
        }
      }

      // Check available_copies integrity vs active loans
      const totalCopies = Math.max(1, Number(book.total_copies) || 1);
      const activeCount = activeLoansCountByBookId.get(Number(book.id)) || 0;
      const expectedAvailable = Math.max(0, totalCopies - activeCount);
      if (Number(book.available_copies) !== expectedAvailable) {
        if (this.dbType === 'mysql' && this.pool) {
          await this.pool.query('UPDATE books SET available_copies = ? WHERE id = ?', [expectedAvailable, book.id]);
        } else {
          book.available_copies = expectedAvailable;
        }
        repairedCopies++;
      }
    }

    if (this.dbType !== 'mysql') {
      this.saveLocalStore();
    }

    const freshCategories = await this.getCategories();
    const freshStats = await this.getDashboardStats();
    const recalculatedAt = new Date().toISOString();

    const actorName = callerInfo?.name || 'مسؤول المكتبة';
    const actorRole = callerInfo?.role && callerInfo.role !== 'system' ? callerInfo.role : 'manager';

    this.addLog({
      action_type: 'catalog_recalculated',
      actor_id: callerInfo?.id,
      actor_name: actorName,
      actor_role: actorRole,
      target_type: 'system',
      target_title: 'إعادة حساب الأقسام والإحصائيات',
      details: {
        summary: `تمت إعادة حساب الأقسام والإحصائيات بواسطة (${actorName}): ${freshCategories.length} قسم، ${freshStats.total_titles} عنوان كتاب (تم إنشاء/استعادة ${createdCategories} قسم، ربط ${repairedBooks} كتاب، ومزامنة ${syncedBookNames} اسم قسم، وتصحيح ${repairedCopies} رصيد نسخ).`,
        extra: {
          createdCategories,
          mergedCategories,
          repairedBooks,
          syncedBookNames,
          repairedCopies,
          totalCategories: freshCategories.length,
          totalBooks: freshStats.total_titles,
          uncategorizedBooks: freshStats.uncategorized_books || 0,
        },
      },
    }).catch(() => {});

    return {
      success: true,
      createdCategories,
      mergedCategories,
      repairedBooks,
      syncedBookNames,
      repairedCopies,
      totalCategories: freshCategories.length,
      totalBooks: freshStats.total_titles,
      uncategorizedBooks: freshStats.uncategorized_books || 0,
      categories: freshCategories,
      stats: { ...freshStats, last_recalculated_at: recalculatedAt },
      recalculatedAt,
    };
  }

  async syncExistingBooksLocations(
    callerInfo?: { name?: string; role?: any; id?: number },
    manualUpdates?: Array<{ id: number; column_number?: string; shelf_letter?: string; shelf_location?: string }>
  ): Promise<{
    success: boolean;
    totalBooks: number;
    syncedCount: number;
    alreadySyncedCount: number;
    missingCount: number;
    missingBooks: Array<{
      id: number;
      title: string;
      author: string;
      shelf_location?: string;
      column_number?: string;
      shelf_letter?: string;
    }>;
    syncedAt: string;
  }> {
    await this.init();
    if (this.dbType !== 'mysql') {
      this.reloadLocalStore();
    }

    const manualMap = new Map<
      number,
      { column_number?: string; shelf_letter?: string; shelf_location?: string }
    >();
    if (Array.isArray(manualUpdates)) {
      for (const item of manualUpdates) {
        const bId = Number(item?.id);
        if (bId > 0) {
          manualMap.set(bId, item);
        }
      }
    }

    const booksList = this.dbType === 'mysql' ? await this.getBooks() : this.localBooks;
    let syncedCount = 0;
    let alreadySyncedCount = 0;
    const missingBooks: Array<{
      id: number;
      title: string;
      author: string;
      shelf_location?: string;
      column_number?: string;
      shelf_letter?: string;
    }> = [];

    for (const book of booksList) {
      const manual = manualMap.get(Number(book.id));
      const parsedFromLoc = parseColumnAndShelf(
        book.shelf_location || '',
        book.column_number,
        book.shelf_letter
      );

      let descCol = '';
      let descLetter = '';
      if (parsedFromLoc.col >= 99999 || !parsedFromLoc.shelf) {
        const descMatch = String(book.description || '').match(/الموقع:\s*([^\n|]+)/i);
        if (descMatch) {
          const parsedDesc = parseColumnAndShelf(descMatch[1].trim());
          if (parsedDesc.col < 99999) descCol = String(parsedDesc.col);
          descLetter = sanitizeShelfLetter(parsedDesc.shelf);
        }
      }

      let finalCol =
        manual && manual.column_number !== undefined
          ? sanitizeColumnNumber(manual.column_number)
          : sanitizeColumnNumber(book.column_number) ||
            (parsedFromLoc.col < 99999 ? String(parsedFromLoc.col) : '') ||
            descCol;

      let finalLetter =
        manual && manual.shelf_letter !== undefined
          ? sanitizeShelfLetter(manual.shelf_letter)
          : sanitizeShelfLetter(book.shelf_letter) ||
            sanitizeShelfLetter(parsedFromLoc.shelf) ||
            descLetter;

      const stickerCode = parsedFromLoc.stickerCode;
      const cleanExistingFallback = String(book.shelf_location || '')
        .replace(/\s*-\s*\(ملصق:[^)]*\)/gi, '')
        .replace(/\s*\(ملصق:[^)]*\)/gi, '')
        .trim();

      const finalShelfLocation =
        finalCol || finalLetter
          ? formatColumnAndShelfLocation({
              columnNumber: finalCol || undefined,
              shelfLetter: finalLetter || undefined,
              stickerCode,
            })
          : manual?.shelf_location?.trim()
            ? formatColumnAndShelfLocation({
                stickerCode,
                fallbackLocation: manual.shelf_location.trim(),
              })
            : book.shelf_location || cleanExistingFallback || 'المكتبة المدرسية';

      const prevCol = sanitizeColumnNumber(book.column_number);
      const prevLetter = sanitizeShelfLetter(book.shelf_letter);
      const prevLoc = (book.shelf_location || '').trim();

      const changed =
        prevCol !== finalCol ||
        prevLetter !== finalLetter ||
        prevLoc !== finalShelfLocation;

      if (changed) {
        if (this.dbType === 'mysql' && this.pool) {
          await this.pool.query('UPDATE books SET shelf_location = ? WHERE id = ?', [
            finalShelfLocation,
            book.id,
          ]);
        } else {
          book.column_number = finalCol || undefined;
          book.shelf_letter = finalLetter || undefined;
          book.shelf_location = finalShelfLocation;
        }
        syncedCount++;
      } else {
        alreadySyncedCount++;
      }

      if (!finalCol || !finalLetter) {
        missingBooks.push({
          id: book.id,
          title: book.title,
          author: book.author,
          shelf_location: finalShelfLocation,
          column_number: finalCol || '',
          shelf_letter: finalLetter || '',
        });
      }
    }

    if (this.dbType !== 'mysql') {
      this.localBooks = sortBooksByShelfLocation(this.localBooks);
      this.saveLocalStore();
    }

    const syncedAt = new Date().toISOString();
    const actorName = callerInfo?.name || 'أمين الفهرسة';
    const actorRole = callerInfo?.role && callerInfo.role !== 'system' ? callerInfo.role : 'librarian';

    this.addLog({
      action_type: 'catalog_recalculated',
      actor_id: callerInfo?.id,
      actor_name: actorName,
      actor_role: actorRole,
      target_type: 'book',
      target_title: 'مزامنة مواقع العامود والرف للكتب الحالية',
      details: {
        summary: `تمت مزامنة مواقع العامود والرف لـ ${booksList.length} كتاب بواسطة (${actorName}): تم تحديث ${syncedCount} كتاب، وتبقي ${missingBooks.length} كتاب بحاجة لتحديد العامود أو الرف.`,
      },
    }).catch(() => {});

    return {
      success: true,
      totalBooks: booksList.length,
      syncedCount,
      alreadySyncedCount,
      missingCount: missingBooks.length,
      missingBooks,
      syncedAt,
    };
  }

  async syncCirculationAndLoans(callerInfo?: {
    name?: string;
    role?: any;
    id?: number;
  }): Promise<{
    success: boolean;
    overdueUpdated: number;
    repairedCopies: number;
    activeLoansCount: number;
    pendingRequestsCount: number;
    syncedAt: string;
  }> {
    await this.init();
    const todayStr = new Date().toISOString().split('T')[0];
    let overdueUpdated = 0;
    let repairedCopies = 0;

    if (this.dbType === 'mysql' && this.pool) {
      const [overdueRes]: any = await this.pool.query(
        "UPDATE borrow_records SET status = 'overdue' WHERE status IN ('active', 'renewed') AND due_date < ?",
        [todayStr]
      );
      overdueUpdated = Number(overdueRes?.affectedRows || 0);
    } else {
      for (const loan of this.localLoans) {
        if ((loan.status === 'active' || loan.status === 'renewed') && loan.due_date < todayStr) {
          loan.status = 'overdue';
          overdueUpdated++;
        }
      }
    }

    const activeLoans = await this.getActiveLoans();
    const activeCountByBook = new Map<number, number>();
    for (const loan of activeLoans) {
      const bId = Number(loan.book_id);
      activeCountByBook.set(bId, (activeCountByBook.get(bId) || 0) + 1);
    }

    const booksList = this.dbType === 'mysql' ? await this.getBooks() : this.localBooks;
    for (const book of booksList) {
      const totalCopies = Math.max(1, Number(book.total_copies) || 1);
      const activeCount = activeCountByBook.get(Number(book.id)) || 0;
      const expectedAvailable = Math.max(0, totalCopies - activeCount);
      if (Number(book.available_copies) !== expectedAvailable) {
        if (this.dbType === 'mysql' && this.pool) {
          await this.pool.query('UPDATE books SET available_copies = ? WHERE id = ?', [expectedAvailable, book.id]);
        } else {
          book.available_copies = expectedAvailable;
        }
        repairedCopies++;
      }
    }

    if (this.dbType !== 'mysql') {
      this.saveLocalStore();
    }

    await this.reconcileApprovedRequestsWithLoans();
    const allRequests = await this.getBorrowRequests();
    const pendingRequestsCount = allRequests.filter((r) => r.status === 'pending').length;
    const syncedAt = new Date().toISOString();
    const actorName = callerInfo?.name || 'مسؤول المكتبة';
    const actorRole = callerInfo?.role && callerInfo.role !== 'system' ? callerInfo.role : 'librarian';

    this.addLog({
      action_type: 'catalog_recalculated',
      actor_id: callerInfo?.id,
      actor_name: actorName,
      actor_role: actorRole,
      target_type: 'circulation',
      target_title: 'مزامنة الإعارات',
      details: {
        summary: `تمت مزامنة الإعارات والنسخ بواسطة (${actorName}): ${activeLoans.length} إعارة نشطة، تحديث ${overdueUpdated} متأخرة، وتصحيح ${repairedCopies} رصيد نسخ.`,
        extra: {
          overdueUpdated,
          repairedCopies,
          activeLoansCount: activeLoans.length,
          pendingRequestsCount,
          syncedAt,
        },
      },
    }).catch(() => {});

    return {
      success: true,
      overdueUpdated,
      repairedCopies,
      activeLoansCount: activeLoans.length,
      pendingRequestsCount,
      syncedAt,
    };
  }

  // --- Dashboard Statistics ---
  async getDashboardStats() {
    await this.init();
    const [books, categories, activeLoans, patrons] = await Promise.all([
      this.getBooks(),
      this.getCategories(),
      this.getActiveLoans(),
      this.getPatrons()
    ]);
    const todayStr = new Date().toISOString().split('T')[0];

    const categoryIds = new Set<number>(categories.map((c: any) => Number(c.id)));
    const totalTitles = books.length;
    const totalCopies = books.reduce((acc, b) => acc + (Number(b.total_copies) || 1), 0);
    const availableCopies = books.reduce((acc, b) => acc + Math.max(0, Number(b.available_copies) || 0), 0);
    const overdueLoans = activeLoans.filter((l) => l.due_date < todayStr || l.status === 'overdue').length;
    const activeStudents = patrons.filter((p) => p.role === 'student' && p.active_loans_count > 0).length;

    let uncategorizedBooks = 0;
    let mismatchedCategoryBooks = 0;
    for (const b of books) {
      const catId = b.category_id ? Number(b.category_id) : undefined;
      if (!catId || !categoryIds.has(catId)) {
        uncategorizedBooks++;
        if (this.extractValidBookCategoryName(b) || (b.dewey_code && String(b.dewey_code).trim())) {
          mismatchedCategoryBooks++;
        }
      }
    }

    return {
      total_titles: totalTitles,
      total_copies: totalCopies,
      available_copies: availableCopies,
      active_loans: activeLoans.length,
      overdue_loans: overdueLoans,
      total_patrons: patrons.length,
      active_students: activeStudents,
      total_categories: categories.length,
      uncategorized_books: uncategorizedBooks,
      mismatched_category_books: mismatchedCategoryBooks,
    };
  }

  // --- Borrow Requests (طلبات الاستعارة المقدمة من الطلاب) ---
  async createBorrowRequest(data: {
    bookId: number;
    userId: number;
    notes?: string;
    phone?: string;
    civilId?: string;
    loan_type?: 'external' | 'internal';
    requested_days?: number;
  }): Promise<{ success: boolean; request?: DBBorrowRequest; error?: string }> {
    await this.init();
    const user = await this.getUserById(data.userId);
    if (!user) return { success: false, error: 'المستخدم غير موجود في النظام' };
    if (user.status === 'suspended') {
      return { success: false, error: 'حساب موقوف حاليًا الرجاء مراجعة مسؤول المكتبة' };
    }

    if (user.role === 'search_only' || user.is_search_only) {
      return { success: false, error: 'غير مصرح: هذا الحساب مخصص للبحث في الفهرس فقط ولا يمكنه تقديم طلبات استعارة.' };
    }

    // Update civil registry (student_id) if provided
    const providedCivil = data.civilId?.trim() || user.student_id?.trim();
    if (data.civilId && data.civilId.trim() && user.student_id !== data.civilId.trim()) {
      user.student_id = data.civilId.trim();
      if (this.dbType === 'mysql' && this.pool) {
        await this.pool.query('UPDATE users SET student_id = ? WHERE id = ?', [data.civilId.trim(), user.id]);
      } else {
        this.saveLocalStore();
      }
    }

    // Update mobile phone if provided
    const providedPhone = data.phone?.trim() || user.phone?.trim();
    if (data.phone && data.phone.trim() && user.phone !== data.phone.trim()) {
      user.phone = data.phone.trim();
      if (this.dbType === 'mysql' && this.pool) {
        await this.pool.query('UPDATE users SET phone = ? WHERE id = ?', [data.phone.trim(), user.id]);
      } else {
        this.saveLocalStore();
      }
    }

    // Require civil ID for student when requesting borrow
    if (!providedCivil && !user.student_id) {
      return { success: false, error: 'يلزم إدخال السجل المدني للتوثيق قبل إرسال طلب الاستعارة' };
    }

    const book = await this.getBookById(data.bookId);
    if (!book) return { success: false, error: 'الكتاب المطلوب غير موجود في فهرس المكتبة' };

    // Check if user already has an active pending request for this exact book
    const existingPending = this.localRequests.find(
      (r) => r.user_id === data.userId && r.book_id === data.bookId && r.status === 'pending'
    );
    if (existingPending) {
      return { success: false, error: 'لديك طلب استعارة معلق بالفعل لهذا الكتاب بانتظار مراجعة المشرف' };
    }

    // Check active loans count
    const activeLoans = (await this.getPatronLoans(data.userId)).filter(
      (l) => l.status === 'active' || l.status === 'overdue' || l.status === 'renewed'
    );
    if (activeLoans.length >= (user.max_borrow_limit || 3)) {
      return {
        success: false,
        error: `لقد بلغت الحد الأقصى للإعارة المسموح به (${user.max_borrow_limit || 3} كتب). يرجى إعادة الكتب المعارة لديك أولاً.`
      };
    }

    const finalLoanType = data.loan_type === 'internal' ? 'internal' : 'external';
    const settingsObj = await this.getSettings();
    if (finalLoanType === 'external') {
      const restriction = await this.evaluateExternalBorrowRestriction(book, {
        isStaffAction: false,
        settings: settingsObj,
      });
      if (restriction.blocked) {
        return { success: false, error: restriction.reason };
      }
    }
    const defaultExternalDays = Math.max(
      1,
      Math.min(365, parseInt(String(settingsObj?.default_loan_days || '14'), 10) || 14)
    );
    const minDays = finalLoanType === 'internal' ? 0 : 1;
    let finalRequestedDays = finalLoanType === 'internal' ? 0 : defaultExternalDays;
    if (data.requested_days !== undefined && data.requested_days !== null && !Number.isNaN(Number(data.requested_days))) {
      const parsedDays = Math.trunc(Number(data.requested_days));
      finalRequestedDays = Math.max(minDays, Math.min(365, parsedDays));
    }

    const userIsTeacher = this.isTeacherAccount(user);
    const cleanUserGrade = userIsTeacher || user.role !== 'student' ? '' : (user.grade_section || '');
    const borrowerRoleLabel = this.getBorrowerRoleLabel(user);

    const newReq: DBBorrowRequest = {
      id: this.localRequests.length > 0 ? Math.max(...this.localRequests.map((r) => r.id)) + 1 : 1,
      book_id: book.id,
      book_title: book.title,
      book_barcode: book.barcode,
      book_author: book.author,
      book_cover_url: book.cover_url,
      loan_type: finalLoanType,
      requested_days: finalRequestedDays,
      available_copies: book.available_copies,
      total_copies: book.total_copies,
      shelf_location: book.shelf_location,
      user_id: user.id,
      user_name: user.full_name,
      user_student_id: user.student_id || providedCivil || '',
      user_grade: cleanUserGrade,
      user_role: user.role,
      user_is_teacher: userIsTeacher,
      user_phone: user.phone || providedPhone || '',
      request_date: new Date().toISOString(),
      status: 'pending',
      notes: data.notes || ''
    };

    this.localRequests.unshift(newReq);
    this.saveLocalStore();

    const durationLabel = finalRequestedDays === 0 ? 'نفس اليوم' : `${finalRequestedDays} يوم`;

    // Log request creation
    this.addLog({
      action_type: 'borrow_request_created',
      actor_id: user.id,
      actor_name: user.full_name,
      actor_role: user.role,
      actor_identifier: user.student_id || user.username,
      target_type: 'request',
      target_id: newReq.id,
      target_title: book.title,
      details: {
        loan_type: finalLoanType,
        loan_type_label: finalLoanType === 'internal' ? 'استعارة داخلية (قاعة المكتبة)' : 'استعارة خارجية',
        loan_days: finalRequestedDays,
        borrower_name: user.full_name,
        borrower_id: user.student_id || user.id,
        borrower_role: borrowerRoleLabel,
        borrower_phone: providedPhone,
        borrower_grade: cleanUserGrade || undefined,
        book_title: book.title,
        book_barcode: book.barcode,
        book_shelf: book.shelf_location,
        book_category: book.category_name,
        request_created_at: newReq.request_date,
        summary: `قدم المستعير ${user.full_name} طلب ${finalLoanType === 'internal' ? 'استعارة داخلية (قراءة في قاعة المكتبة)' : 'استعارة خارجية'} لكتاب "${book.title}" (باركود: ${book.barcode}) لمدة (${durationLabel}).`
      }
    }).catch(() => {});

    return { success: true, request: newReq };
  }

  private async getAllRawLoansForReconcile(): Promise<Array<{ id: number; user_id: number; book_id: number; status: string; return_date?: string | null }>> {
    if (this.dbType === 'mysql' && this.pool) {
      const [rows] = await this.pool.query<any[]>(
        'SELECT id, user_id, book_id, status, return_date FROM borrow_records ORDER BY id DESC'
      );
      return rows || [];
    }
    return this.localLoans;
  }

  private async reconcileApprovedRequestsWithLoans(specificLoan?: {
    id?: number;
    user_id: number;
    book_id: number;
    return_date?: string | null;
  }): Promise<void> {
    if (this.localRequests.length === 0) return;
    let changed = false;

    if (specificLoan?.id) {
      for (const req of this.localRequests) {
        if (req.status === 'approved' && req.loan_id === specificLoan.id) {
          req.status = 'completed';
          req.completed_at = specificLoan.return_date || new Date().toISOString();
          changed = true;
        }
      }
    }

    const approvedReqs = this.localRequests.filter((r) => r.status === 'approved');
    if (approvedReqs.length === 0) {
      if (changed) this.saveLocalStore();
      return;
    }

    const loans = await this.getAllRawLoansForReconcile();
    const loansById = new Map<number, { id: number; user_id: number; book_id: number; status: string; return_date?: string | null }>();
    for (const l of loans) {
      loansById.set(Number(l.id), l);
    }

    const claimedLoanIds = new Set<number>();
    for (const req of this.localRequests) {
      if (req.loan_id) {
        claimedLoanIds.add(Number(req.loan_id));
      }
    }

    // 1. Complete any approved request whose linked loan is already returned
    for (const req of approvedReqs) {
      if (req.loan_id) {
        const linked = loansById.get(Number(req.loan_id));
        if (linked && linked.status === 'returned') {
          req.status = 'completed';
          req.completed_at = req.completed_at || linked.return_date || new Date().toISOString();
          changed = true;
        }
      }
    }

    // 2. Reconcile legacy approved requests (without loan_id) per (user_id, book_id)
    const legacyGroups = new Map<string, DBBorrowRequest[]>();
    for (const req of this.localRequests) {
      if (req.status === 'approved' && !req.loan_id) {
        const key = `${req.user_id}:${req.book_id}`;
        const list = legacyGroups.get(key) || [];
        list.push(req);
        legacyGroups.set(key, list);
      }
    }

    for (const [, reqs] of legacyGroups.entries()) {
      const first = reqs[0];
      const matchingLoans = loans.filter(
        (l) => Number(l.user_id) === Number(first.user_id) && Number(l.book_id) === Number(first.book_id) && !claimedLoanIds.has(Number(l.id))
      );
      const activeLoans = matchingLoans.filter((l) => l.status === 'active' || l.status === 'renewed' || l.status === 'overdue');
      const returnedLoans = matchingLoans
        .filter((l) => l.status === 'returned')
        .sort((a, b) => Number(a.id) - Number(b.id));

      if (returnedLoans.length === 0) continue;

      const sortedReqs = [...reqs].sort((a, b) => Number(a.id) - Number(b.id));
      const keepActiveCount = Math.min(sortedReqs.length, activeLoans.length);
      const reqsToCompleteCount = sortedReqs.length - keepActiveCount;

      for (let i = 0; i < reqsToCompleteCount && i < returnedLoans.length; i++) {
        const reqToComplete = sortedReqs[i];
        const matchedReturned = returnedLoans[i];
        reqToComplete.status = 'completed';
        reqToComplete.loan_id = Number(matchedReturned.id);
        reqToComplete.completed_at = reqToComplete.completed_at || matchedReturned.return_date || new Date().toISOString();
        claimedLoanIds.add(Number(matchedReturned.id));
        changed = true;
      }
    }

    if (changed) {
      this.saveLocalStore();
    }
  }

  async getBorrowRequests(status?: string): Promise<DBBorrowRequest[]> {
    await this.init();
    await this.reconcileApprovedRequestsWithLoans();
    const loans = await this.getAllRawLoansForReconcile();
    const loansById = new Map<number, { id: number; user_id: number; book_id: number; status: string; return_date?: string | null }>();
    for (const l of loans) loansById.set(Number(l.id), l);

    let list = this.localRequests;
    if (status && status !== 'all') {
      list = this.localRequests.filter((r) => r.status === status);
    }
    return list.map((r) => {
      const book = this.localBooks.find((b) => b.id === r.book_id || b.barcode === r.book_barcode);
      const user = this.localUsers.find((u) => u.id === r.user_id);
      const userRole = user?.role || r.user_role;
      const userIsTeacher = userRole === 'teacher' || Boolean(user?.is_teacher ?? r.user_is_teacher);
      const linkedLoan = r.loan_id
        ? loansById.get(Number(r.loan_id))
        : loans.find((l) => Number(l.user_id) === Number(r.user_id) && Number(l.book_id) === Number(r.book_id));
      return {
        ...r,
        loan_status: (linkedLoan?.status as DBBorrowRecord['status']) || undefined,
        loan_return_date: linkedLoan?.return_date ?? null,
        user_role: userRole,
        user_is_teacher: userIsTeacher,
        user_grade: userIsTeacher || (userRole && userRole !== 'student') ? '' : (user?.grade_section ?? r.user_grade ?? ''),
        available_copies: book ? book.available_copies : (r.available_copies ?? 0),
        total_copies: book ? book.total_copies : (r.total_copies ?? 1),
        shelf_location: book ? book.shelf_location : r.shelf_location,
      };
    });
  }

  async getStudentBorrowRequests(userId: number): Promise<DBBorrowRequest[]> {
    await this.init();
    await this.reconcileApprovedRequestsWithLoans();
    const userLoans = await this.getPatronLoans(userId);
    const loansById = new Map<number, DBBorrowRecord>();
    for (const l of userLoans) loansById.set(Number(l.id), l);

    const user = this.localUsers.find((u) => u.id === userId);
    const userRole = user?.role;
    const userIsTeacher = this.isTeacherAccount(user);
    return this.localRequests
      .filter((r) => r.user_id === userId)
      .map((r) => {
        const book = this.localBooks.find((b) => b.id === r.book_id || b.barcode === r.book_barcode);
        const linkedLoan = r.loan_id
          ? loansById.get(Number(r.loan_id))
          : userLoans.find((l) => Number(l.book_id) === Number(r.book_id));
        return {
          ...r,
          loan_status: linkedLoan?.status,
          loan_return_date: linkedLoan?.return_date ?? null,
          user_role: userRole || r.user_role,
          user_is_teacher: userIsTeacher || Boolean(r.user_is_teacher),
          user_grade: userIsTeacher || (userRole && userRole !== 'student') ? '' : (user?.grade_section ?? r.user_grade ?? ''),
          available_copies: book ? book.available_copies : (r.available_copies ?? 0),
          total_copies: book ? book.total_copies : (r.total_copies ?? 1),
          shelf_location: book ? book.shelf_location : r.shelf_location,
        };
      });
  }

  async approveBorrowRequest(
    requestId: number,
    processedBy = 'مشرف المكتبة',
    days?: number,
    callerRole: 'admin' | 'manager' | 'librarian' = 'manager',
    callerId?: number,
    overrideLoanType?: 'external' | 'internal'
  ): Promise<{ success: boolean; loan?: DBBorrowRecord; error?: string }> {
    await this.init();
    if (this.dbType !== 'mysql') {
      this.reloadLocalStore();
    }
    const req = this.localRequests.find((r) => r.id === requestId);
    if (!req) return { success: false, error: 'طلب الاستعارة غير موجود' };
    if (req.status !== 'pending') {
      return { success: false, error: `الطلب تمت معالجته مسبقاً بحالة: ${req.status}` };
    }

    const book =
      (req.book_id ? await this.getBookById(Number(req.book_id)) : null) ||
      (req.book_barcode ? await this.getBookByBarcode(req.book_barcode) : null);
    if (!book || book.available_copies <= 0) {
      return { success: false, error: 'عذراً، لا توجد نسخ متوفرة حالياً من هذا الكتاب لإتمام الإعارة' };
    }

    // Resolve the requester account reliably: user_id first, then civil/student_id, phone, or full name
    let patron: DBUser | null = null;
    if (req.user_id && Number(req.user_id) > 0) {
      patron = await this.getUserById(Number(req.user_id));
    }
    if (!patron && req.user_student_id) {
      patron = await this.getUserByBarcodeOrStudentId(req.user_student_id);
    }
    if (!patron && req.user_phone) {
      patron = await this.getUserByBarcodeOrStudentId(req.user_phone);
    }
    if (!patron && req.user_name) {
      patron = await this.getUserByBarcodeOrStudentId(req.user_name);
    }
    if (!patron) {
      return {
        success: false,
        error: 'تعذر اعتماد الطلب: حساب المستعير غير موجود أو تم حذفه من النظام.',
      };
    }

    const finalLoanType = overrideLoanType || req.loan_type || 'external';
    const isStaff = callerRole === 'admin' || callerRole === 'manager' || callerRole === 'librarian';
    if (finalLoanType === 'external') {
      const restriction = await this.evaluateExternalBorrowRestriction(book, { isStaffAction: isStaff });
      if (restriction.blocked) {
        return { success: false, error: restriction.reason };
      }
    }
    const finalDays =
      days !== undefined
        ? days
        : req.requested_days !== undefined
        ? req.requested_days
        : finalLoanType === 'internal'
        ? 0
        : 14;

    // Process checkout loan using exact numeric book.id and patron.id
    const loanResult = await this.borrowBook(
      book.id,
      patron.id,
      finalDays,
      processedBy,
      req.user_phone,
      callerRole,
      callerId,
      false, // don't duplicate direct borrow log since we log approveBorrowRequest with full metadata below
      finalLoanType
    );

    if (!loanResult.success) {
      return { success: false, error: loanResult.message };
    }

    req.status = 'approved';
    req.loan_id = loanResult.record?.id;
    req.processed_by = processedBy;
    req.processed_at = new Date().toISOString();
    this.saveLocalStore();

    const borrowerUser = await this.getUserById(req.user_id);
    const borrowerRoleLabel = this.getBorrowerRoleLabel(borrowerUser);
    const borrowerGrade = this.isTeacherAccount(borrowerUser) || (borrowerUser && borrowerUser.role !== 'student')
      ? undefined
      : (borrowerUser?.grade_section || req.user_grade || undefined);

    this.addLog({
      action_type: 'borrow_request_approved',
      actor_id: callerId,
      actor_name: processedBy,
      actor_role: callerRole,
      target_type: 'request',
      target_id: req.id,
      target_title: book.title,
      details: {
        loan_type: finalLoanType,
        loan_type_label: finalLoanType === 'internal' ? 'استعارة داخلية (قاعة المكتبة)' : 'استعارة خارجية',
        borrower_name: req.user_name,
        borrower_id: req.user_student_id || req.user_id,
        borrower_role: borrowerRoleLabel,
        borrower_phone: req.user_phone,
        borrower_grade: borrowerGrade,
        lender_name: processedBy,
        lender_role: callerRole,
        book_title: book.title,
        book_barcode: book.barcode,
        book_shelf: book.shelf_location,
        book_category: book.category_name,
        request_created_at: req.request_date,
        request_approved_at: req.processed_at,
        loan_days: finalDays,
        due_date: loanResult.record?.due_date,
        summary: `قام المعير (${processedBy}) باعتماد وقبول طلب ال${finalLoanType === 'internal' ? 'استعارة الداخلية (قاعة المكتبة)' : 'استعارة الخارجية'} لكتاب "${book.title}" للمستعير "${req.user_name}". تاريخ إنشاء الطلب: ${req.request_date.split('T')[0]} وتاريخ الاعتماد: ${req.processed_at.split('T')[0]}.`
      }
    }).catch(() => {});

    return { success: true, loan: loanResult.record };
  }

  async rejectBorrowRequest(
    requestId: number,
    rejectReason: string,
    processedBy = 'مشرف المكتبة',
    callerRole: 'admin' | 'manager' | 'librarian' = 'manager',
    callerId?: number
  ): Promise<{ success: boolean; error?: string }> {
    await this.init();
    const req = this.localRequests.find((r) => r.id === requestId);
    if (!req) return { success: false, error: 'طلب الاستعارة غير موجود' };
    req.status = 'rejected';
    req.reject_reason = rejectReason || 'تم الاعتذار عن الطلب لعدم توفر النسخة حالياً أو تجاوز الحد';
    req.processed_by = processedBy;
    req.processed_at = new Date().toISOString();
    this.saveLocalStore();

    const borrowerUser = await this.getUserById(req.user_id);
    const borrowerRoleLabel = this.getBorrowerRoleLabel(borrowerUser);
    const borrowerGrade = this.isTeacherAccount(borrowerUser) || (borrowerUser && borrowerUser.role !== 'student')
      ? undefined
      : (borrowerUser?.grade_section || req.user_grade || undefined);

    this.addLog({
      action_type: 'borrow_request_rejected',
      actor_id: callerId,
      actor_name: processedBy,
      actor_role: callerRole,
      target_type: 'request',
      target_id: req.id,
      target_title: req.book_title,
      details: {
        borrower_name: req.user_name,
        borrower_id: req.user_student_id || req.user_id,
        borrower_role: borrowerRoleLabel,
        borrower_phone: req.user_phone,
        borrower_grade: borrowerGrade,
        lender_name: processedBy,
        lender_role: callerRole,
        book_title: req.book_title,
        book_barcode: req.book_barcode,
        request_created_at: req.request_date,
        request_rejected_at: req.processed_at,
        rejection_reason: req.reject_reason,
        summary: `رفض المعير (${processedBy}) طلب استعارة كتاب "${req.book_title}" للمستعير "${req.user_name}". السبب: ${req.reject_reason}`
      }
    }).catch(() => {});

    return { success: true };
  }

  // --- Supervisor Alerts (خانة تنبيهات المشرف للإشعارات المهمة) ---
  async getSupervisorAlerts() {
    await this.init();
    const pendingRequests = await this.getBorrowRequests('pending');
    const activeLoans = await this.getActiveLoans();
    const todayStr = new Date().toISOString().split('T')[0];
    const overdueLoans = activeLoans.filter((l) => l.due_date < todayStr || l.status === 'overdue');
    const books = await this.getBooks();
    const lowStockBooks = books.filter((b) => b.available_copies <= 1);
    const patrons = await this.getPatrons();
    const suspendedStudents = patrons.filter((p) => p.status === 'suspended');

    const alerts: Array<{
      id: string;
      type: 'borrow_request' | 'overdue_loan' | 'low_stock' | 'patron_issue';
      severity: 'urgent' | 'warning' | 'info';
      title: string;
      message: string;
      timestamp: string;
      metadata: any;
    }> = [];

    // 1. Pending Borrow Requests (عاجل للمشرف)
    for (const req of pendingRequests) {
      const roleWord = req.user_is_teacher || req.user_role === 'teacher' ? 'المعلم' : req.user_role === 'manager' ? 'مسؤول المكتبة' : 'الطالب';
      const gradePart = req.user_grade ? ` (${req.user_grade})` : '';
      alerts.push({
        id: `req-${req.id}`,
        type: 'borrow_request',
        severity: 'urgent',
        title: `طلب استعارة جديد ينتظر المراجعة والاعتماد (#${req.id})`,
        message: `${roleWord}: ${req.user_name}${gradePart} طلب استعارة كتاب: "${req.book_title}"`,
        timestamp: req.request_date,
        metadata: req
      });
    }

    // 2. Overdue loans
    for (const loan of overdueLoans) {
      const gradePart = loan.user_grade ? ` (${loan.user_grade})` : '';
      alerts.push({
        id: `overdue-${loan.id}`,
        type: 'overdue_loan',
        severity: 'urgent',
        title: `تأخير في إعادة كتاب (${loan.book_title})`,
        message: `المستعير ${loan.user_name}${gradePart} تجاوز موعد التسليم المحدد (${loan.due_date}). إعارة رقم: #${loan.id}`,
        timestamp: loan.due_date,
        metadata: loan
      });
    }

    // 3. Low stock books
    for (const book of lowStockBooks) {
      alerts.push({
        id: `stock-${book.id}`,
        type: 'low_stock',
        severity: book.available_copies === 0 ? 'warning' : 'info',
        title: book.available_copies === 0 ? `نفاد نسخ الكتاب: ${book.title}` : `نسخة وحيدة متبقية: ${book.title}`,
        message: `المتوفر حالياً بالمكتبة: ${book.available_copies} من أصل ${book.total_copies} نسخ. موقع الرف: ${book.shelf_location || 'جناح الكتب'}`,
        timestamp: new Date().toISOString(),
        metadata: book
      });
    }

    // 4. Suspended accounts
    for (const patron of suspendedStudents) {
      const gradePart = (!this.isTeacherAccount(patron) && patron.role === 'student' && patron.grade_section)
        ? ` - الصف والشعبة: ${patron.grade_section}`
        : ` - ${this.getBorrowerRoleLabel(patron)}`;
      alerts.push({
        id: `patron-${patron.id}`,
        type: 'patron_issue',
        severity: 'warning',
        title: `تنبيه: حساب مستعير موقوف عن الاستعارة (${patron.full_name})`,
        message: `اسم المستخدم: ${patron.username || patron.student_id}${gradePart}`,
        timestamp: patron.created_at,
        metadata: patron
      });
    }

    return {
      counts: {
        total: alerts.length,
        urgent: alerts.filter((a) => a.severity === 'urgent').length,
        pending_requests: pendingRequests.length,
        overdue_loans: overdueLoans.length,
        low_stock: lowStockBooks.length,
        suspended_patrons: suspendedStudents.length
      },
      alerts
    };
  }

  // --- Settings ---
  async getSettings() {
    await this.init();
    if (this.dbType === 'mysql' && this.pool) {
      try {
        const [rows] = await this.pool.query<any[]>('SELECT setting_key, setting_value FROM site_settings');
        if (Array.isArray(rows) && rows.length > 0) {
          const loaded: Record<string, string> = {};
          for (const r of rows) {
            if (r?.setting_key) {
              loaded[String(r.setting_key)] = r.setting_value !== null && r.setting_value !== undefined ? String(r.setting_value) : '';
            }
          }
          this.localSettings = { ...this.localSettings, ...loaded };
        }
      } catch (err: any) {
        console.warn('[DB] Reading site_settings from MySQL failed:', err?.message);
      }
    } else {
      this.reloadLocalStore();
    }
    return { ...this.localSettings };
  }

  async evaluateExternalBorrowRestriction(
    book: Pick<DBBook, 'total_copies' | 'available_copies'> | null | undefined,
    options?: { isStaffAction?: boolean; settings?: Record<string, string> }
  ): Promise<{ blocked: boolean; reason: string; basisCount: number; threshold: number; basis: 'total' | 'available' }> {
    const settingsObj = options?.settings || (await this.getSettings());
    const enabled = settingsObj?.restrict_external_low_copies_enabled !== 'false';
    const parsedThreshold = parseInt(String(settingsObj?.restrict_external_min_copies ?? '1'), 10);
    const threshold = Number.isFinite(parsedThreshold)
      ? Math.max(1, Math.min(100, parsedThreshold))
      : 1;
    const basis: 'total' | 'available' =
      settingsObj?.restrict_external_copies_basis === 'available' ? 'available' : 'total';
    const allowStaffOverride = settingsObj?.restrict_external_allow_staff_override === 'true';

    const totalCopies = Math.max(0, Number(book?.total_copies ?? 1));
    const availableCopies = Math.max(0, Number(book?.available_copies ?? 0));
    const basisCount = basis === 'available' ? availableCopies : totalCopies;

    if (!enabled || !book) {
      return { blocked: false, reason: '', basisCount, threshold, basis };
    }

    if (basisCount > threshold) {
      return { blocked: false, reason: '', basisCount, threshold, basis };
    }

    if (options?.isStaffAction && allowStaffOverride) {
      return { blocked: false, reason: '', basisCount, threshold, basis };
    }

    const formatCount = (n: number) => {
      if (n === 0) return '0 نسخة';
      if (n === 1) return 'نسخة واحدة';
      if (n === 2) return 'نسختين';
      if (n >= 3 && n <= 10) return `${n} نسخ`;
      return `${n} نسخة`;
    };

    const basisLabel =
      basis === 'available'
        ? `النسخ المتوفرة حالياً (${formatCount(basisCount)})`
        : `نسخ هذا الكتاب (${formatCount(basisCount)})`;
    const thresholdLabel = threshold === 1 ? 'نسخة واحدة فقط' : `${formatCount(threshold)} فأقل`;

    return {
      blocked: true,
      basisCount,
      threshold,
      basis,
      reason: `عذراً، الاستعارة الخارجية ممنوعة لهذا الكتاب لأن ${basisLabel} ضمن حد التقييد (${thresholdLabel}). يمكنك استعارته استعارة داخلية داخل قاعة المكتبة فقط.`,
    };
  }

  async updateSettings(
    settings: Record<string, string>,
    callerInfo?: { name?: string; role?: any; id?: number },
    options?: { skipLog?: boolean }
  ) {
    await this.init();
    if (callerInfo && callerInfo.role !== 'admin' && callerInfo.role !== 'system') {
      throw new Error('غير مصرح: تعديل إعدادات النظام والمكتبة مقتصر حصرياً على المشرف العام فقط.');
    }

    const sanitizedEntries: Record<string, string> = {};
    for (const [k, v] of Object.entries(settings || {})) {
      if (typeof k !== 'string' || !k.trim() || k === 'silent_log') continue;
      sanitizedEntries[k] = v === undefined || v === null ? '' : String(v);
    }

    const SETTING_LABELS: Record<string, string> = {
      school_name: 'اسم المدرسة',
      library_name: 'اسم المكتبة',
      default_loan_days: 'مدة الإعارة الافتراضية',
      max_books_per_student: 'الحد الأقصى للكتب المستعارة',
      max_renewals: 'الحد الأقصى للتجديد',
      fine_per_day: 'غرامة التأخير اليومية',
      borrowing_terms_pledge: 'نص تعهد المستعير بالمحافظة على الكتاب',
      magazines_enabled: 'تفعيل/تعطيل مجلة الفيصل',
      magazines_upload_roles: 'رتب رفع مجلة الفيصل',
      magazines_quotes_enabled: 'تفعيل/تعطيل ميزة تسجيل اقتباس لمجلة الفيصل',
      magazines_quotes_manager_toggle_visible: 'إظهار خيار تفعيل/تعطيل الاقتباسات للمسؤول',
      magazines_quotes_require_auth: 'اشتراط حساب مسجل لإرسال اقتباسات المجلة',
      magazines_quotes_view_roles: 'رتب المشرفين المصرح لها برؤية الاقتباسات',
      magazines_quotes_student_visibility: 'نطاق إظهار الاقتباسات للطلبة ومجموعة القراءة',
      magazines_quotes_allowed_user_ids: 'الحسابات المصرح لها برؤية الاقتباسات استثنائياً',
      magazines_quotes_blocked_user_ids: 'الحسابات المحجوبة عن رؤية الاقتباسات',
      magazines_quotes_reviewer_user_id: 'المراجع المعيّن لاقتباسات مجلة الفيصل',
      magazines_quotes_reviewer_title: 'اللقب المخصص لمراجع الاقتباسات',
      magazines_quotes_pending_view_mode: 'سياسة رؤية الاقتباسات قيد المراجعة',
      magazines_quotes_pending_view_user_ids: 'الحسابات المسموح لها برؤية الاقتباسات قيد المراجعة',
      magazines_quotes_allow_manager_delete: 'السماح لمسؤول المكتبة بحذف الاقتباسات نهائياً',
      magazines_quotes_allow_manager_rereview: 'السماح لمسؤول المكتبة بمراجعة الاقتباسات المُرجَعة للمراجعة العليا',
      magazines_quotes_archive_reasons: 'قائمة أسباب الأرشفة الجاهزة للاقتباسات',
      magazines_quotes_archive_allow_note: 'السماح بإضافة ملاحظة أو سبب آخر عند أرشفة الاقتباس',
      magazines_quotes_pledge_enabled: 'تفعيل/إزالة تعهد تسجيل الاقتباس (مجلة الفيصل)',
      magazines_quotes_pledge_text: 'نص تعهد صحة ودقة الاقتباس (مجلة الفيصل)',
      magazines_quotes_notice_text: 'نص التنويه أسفل تعهد الاقتباس (مجلة الفيصل)',
      magazines_quotes_notice_visible: 'إظهار/إخفاء التنويه أسفل تعهد الاقتباس',
      reading_group_name: 'اسم مجموعة القراءة المخصص',
      restrict_external_low_copies_enabled: 'تفعيل/إيقاف منع الاستعارة الخارجية حسب عدد النسخ',
      restrict_external_min_copies: 'الحد الأقصى لعدد النسخ الممنوعة من الاستعارة الخارجية',
      restrict_external_copies_basis: 'معيار احتساب النسخ لمنع الاستعارة الخارجية',
      restrict_external_allow_staff_override: 'سماح المشرفين بالاستثناء من منع الاستعارة الخارجية',
      site_typography_config: 'إعدادات الخطوط (بما فيها خط عنوان المكتبة)',
      site_theme_config: 'ألوان وهوية الموقع',
      portal_allow_card_print: 'طباعة بطاقة المكتبة',
      portal_allow_reading_certificate: 'طباعة شهادة القراءة',
      portal_allow_ratings: 'تقييمات الكتب',
      portal_allow_recommendations: 'التوصيات والاقتراحات',
      portal_allow_student_requests: 'طلبات استعارة الطلاب',
      portal_show_shelf_location: 'إظهار موقع الرف للطلاب',
      portal_show_copies_count: 'إظهار عدد النسخ للطلاب',
      allow_student_self_renewal: 'التجديد الذاتي للطلاب',
      allow_student_self_registration: 'التسجيل الذاتي للطلاب',
      student_show_settings_btn: 'إظهار زر إعدادات الطلاب',
      student_show_profile: 'إظهار تبويب بيانات وهوية الطالب',
      student_allow_profile_edit: 'سماح تعديل بيانات التواصل للطالب',
      student_allow_avatar_change: 'سماح تغيير الصورة الشخصية للطلاب',
      student_allow_saved_books: 'سماح حفظ الكتب (المفضلة وقراءة لاحقاً) للطلاب',
      student_show_goals: 'إظهار الأهداف القرائية للطلاب',
      student_allow_goals_edit: 'سماح تعديل الهدف القرائي للطالب',
      student_show_theme: 'إظهار المظهر والعرض للطلاب',
      student_allow_theme_change: 'سماح تغيير سمة العرض للطالب',
      student_allow_density_change: 'سماح تغيير نمط بطاقات الفهرس للطالب',
      student_allow_dewey_toggle: 'سماح إظهار/إخفاء رمز ديوي للطالب',
      student_show_preferences: 'إظهار تفضيلات الاستعارة للطلاب',
      student_allow_loan_type: 'سماح اختيار نوع الاستعارة للطالب',
      student_allow_reminder_days: 'سماح ضبط أيام التنبيه للطالب',
      student_allow_sound_toggle: 'سماح التحكم بالأصوات للطالب',
      student_show_card: 'إظهار بطاقة الاستعارة الرقمية للطلاب',
      student_allow_card_customization: 'سماح تخصيص بطاقة الطالب',
      student_show_passport: 'إظهار سجل الإنجاز والشهادة للطلاب',
      student_show_password: 'إظهار تبويب أمان الحساب للطلاب',
      student_allow_password_change: 'سماح تغيير كلمة المرور ذاتياً للطلاب',
      discord_bot_token: 'توكن بوت ديسكورد',
      discord_guild_id: 'معرف سيرفر ديسكورد',
      discord_send_logs: 'إرسال السجلات إلى ديسكورد',
      footer_copyright_text: 'نص حقوق النشر والتذييل أسفل الموقع',
      footer_creator_ar: 'اسم المنشئ في التذييل (عربي)',
      footer_creator_en: 'اسم المنشئ في التذييل (إنجليزي)',
      legal_pages_enabled: 'تفعيل/تعطيل صفحات الخصوصية والشروط والمساعدة في التذييل',
      privacy_policy_enabled: 'إظهار/إخفاء صفحة سياسة الخصوصية',
      privacy_policy_text: 'نص سياسة الخصوصية',
      terms_of_use_enabled: 'إظهار/إخفاء صفحة شروط الاستخدام',
      terms_of_use_text: 'نص شروط الاستخدام',
      help_faq_enabled: 'إظهار/إخفاء صفحة المساعدة والتواصل',
      help_faq_text: 'نص صفحة المساعدة والأسئلة الشائعة',
    };

    const changedKeys: string[] = [];
    const changedLabels: string[] = [];
    for (const [k, nextVal] of Object.entries(sanitizedEntries)) {
      const prevVal = this.localSettings[k] ?? '';
      if (nextVal !== prevVal) {
        changedKeys.push(k);
        if (k === 'magazines_enabled') {
          changedLabels.push(nextVal === 'false' ? 'تعطيل مجلة الفيصل الأسبوعية' : 'تفعيل مجلة الفيصل الأسبوعية');
        } else if (k === 'magazines_upload_roles') {
          changedLabels.push(`تحديث رتب رفع المجلة (${nextVal})`);
        } else if (k === 'magazines_quotes_enabled') {
          changedLabels.push(nextVal === 'false' ? 'تعطيل ميزة تسجيل اقتباس للمجلة' : 'تفعيل ميزة تسجيل اقتباس للمجلة');
        } else if (k === 'magazines_quotes_manager_toggle_visible') {
          changedLabels.push(
            nextVal === 'false'
              ? 'إخفاء خيار التحكم باقتباسات المجلة عن المسؤول'
              : 'إظهار خيار التحكم باقتباسات المجلة للمسؤول'
          );
        } else if (k === 'magazines_quotes_require_auth') {
          changedLabels.push(
            nextVal === 'false'
              ? 'السماح بإرسال اقتباسات المجلة بدون تسجيل حساب'
              : 'اشتراط تسجيل حساب لإرسال اقتباسات المجلة'
          );
        } else {
          changedLabels.push(SETTING_LABELS[k] || k);
        }
      }
    }

    this.localSettings = { ...this.localSettings, ...sanitizedEntries };

    if (this.dbType === 'mysql' && this.pool) {
      for (const [k, v] of Object.entries(sanitizedEntries)) {
        await this.pool.query(
          `INSERT INTO site_settings (setting_key, setting_value)
           VALUES (?, ?)
           ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
          [k, v]
        );
      }
    }

    this.saveLocalStore();

    if (callerInfo && !options?.skipLog && changedKeys.length > 0) {
      const actorName = callerInfo.name || 'المشرف العام';
      const detailSuffix = changedLabels.length > 0 ? ` — البنود المحدّثة: [${changedLabels.join('، ')}]` : '';
      this.addLog({
        action_type: 'settings_updated',
        actor_id: callerInfo.id,
        actor_name: actorName,
        actor_role: callerInfo.role && callerInfo.role !== 'system' ? callerInfo.role : 'admin',
        target_type: 'system',
        target_title: changedLabels.slice(0, 3).join('، '),
        details: {
          summary: `تم تحديث وضبط إعدادات وقواعد المكتبة${detailSuffix} بواسطة (${actorName}).`,
          extra: {
            changed_keys: changedKeys,
            changed_labels: changedLabels,
            ...(sanitizedEntries.magazines_enabled !== undefined ? { magazines_enabled: sanitizedEntries.magazines_enabled } : {}),
            ...(sanitizedEntries.magazines_upload_roles !== undefined ? { magazines_upload_roles: sanitizedEntries.magazines_upload_roles } : {}),
          },
        },
      }).catch(() => {});
    }

    return { ...this.localSettings };
  }

  async restoreBackup(backupData: any, callerInfo?: { name?: string; role?: any; id?: number }) {
    await this.init();
    if (!backupData || typeof backupData !== 'object') {
      throw new Error('ملف النسخة الاحتياطية غير صالح أو تالف');
    }

    let restoredBooks = 0;
    let restoredCategories = 0;
    let restoredLoans = 0;
    let restoredRequests = 0;

    if (Array.isArray(backupData.books) && backupData.books.length > 0) {
      this.localBooks = backupData.books;
      restoredBooks = backupData.books.length;
    }
    if (Array.isArray(backupData.categories) && backupData.categories.length > 0) {
      this.localCategories = backupData.categories;
      restoredCategories = backupData.categories.length;
    }
    if (Array.isArray(backupData.loans)) {
      this.localLoans = backupData.loans;
      restoredLoans = backupData.loans.length;
    }
    if (Array.isArray(backupData.requests)) {
      this.localRequests = backupData.requests;
      restoredRequests = backupData.requests.length;
    }
    if (backupData.settings && typeof backupData.settings === 'object') {
      this.localSettings = { ...this.localSettings, ...backupData.settings };
    }
    const patronsList = Array.isArray(backupData.patrons) ? backupData.patrons : (Array.isArray(backupData.users) ? backupData.users : []);
    let restoredPatrons = 0;
    if (patronsList.length > 0) {
      for (const p of patronsList) {
        const idx = this.localUsers.findIndex((u) => u.id === p.id || (u.student_id && u.student_id === p.student_id) || (u.username && u.username === p.username));
        if (idx >= 0) {
          this.localUsers[idx] = { ...this.localUsers[idx], ...p };
        } else {
          this.localUsers.push(p);
        }
        restoredPatrons++;
      }
    }

    this.saveLocalStore();

    if (callerInfo) {
      this.addLog({
        action_type: 'settings_updated',
        actor_id: callerInfo.id,
        actor_name: callerInfo.name || 'المشرف العام',
        actor_role: callerInfo.role && callerInfo.role !== 'system' ? callerInfo.role : 'admin',
        target_type: 'system',
        details: {
          summary: `تمت استعادة نسخة احتياطية للنظام بواسطة (${callerInfo.name || 'المشرف العام'}). الكتب: ${restoredBooks}، التصنيفات: ${restoredCategories}، الإعارات: ${restoredLoans}، المستعيرون: ${restoredPatrons}.`
        }
      }).catch(() => {});
    }

    return {
      success: true,
      restoredBooks,
      restoredCategories,
      restoredLoans,
      restoredRequests,
      restoredPatrons,
      settings: this.localSettings,
    };
  }

  // --- Kiosk Devices Management (Hardware & Multi-Storage Session Lock) ---
  async registerKioskDevice(
    deviceId: string,
    userId: number,
    ip?: string,
    userAgent?: string
  ): Promise<DBKioskDevice | null> {
    await this.init();
    const user = await this.getUserById(userId);
    if (!user) return null;

    const existingIndex = this.localKioskDevices.findIndex((d) => d.device_id === deviceId);
    const now = new Date().toISOString();
    const record: DBKioskDevice = {
      device_id: deviceId,
      user_id: user.id,
      username: user.username,
      user_full_name: user.full_name,
      ip: ip || (existingIndex >= 0 ? this.localKioskDevices[existingIndex].ip : undefined),
      user_agent: userAgent,
      registered_at: existingIndex >= 0 ? this.localKioskDevices[existingIndex].registered_at : now,
      last_seen_at: now,
      active: true,
    };

    if (existingIndex >= 0) {
      this.localKioskDevices[existingIndex] = record;
    } else {
      this.localKioskDevices.push(record);
    }
    this.saveLocalStore();
    return record;
  }

  async getKioskDevice(deviceId?: string, ip?: string): Promise<DBKioskDevice | null> {
    await this.init();
    this.reloadLocalStore();
    if (deviceId) {
      const found = this.localKioskDevices.find((d) => d.device_id === deviceId && d.active);
      if (found) {
        found.last_seen_at = new Date().toISOString();
        if (ip) found.ip = ip;
        return found;
      }
    }
    if (ip && ip !== '127.0.0.1' && ip !== '::1') {
      const foundByIp = this.localKioskDevices.find((d) => d.ip === ip && d.active);
      if (foundByIp) {
        foundByIp.last_seen_at = new Date().toISOString();
        return foundByIp;
      }
    }
    return null;
  }

  async deactivateKioskDevice(deviceId?: string, ip?: string): Promise<boolean> {
    await this.init();
    let updated = false;
    for (const d of this.localKioskDevices) {
      if ((deviceId && d.device_id === deviceId) || (ip && d.ip === ip)) {
        d.active = false;
        updated = true;
      }
    }
    if (updated) {
      this.saveLocalStore();
    }
    return updated;
  }

  async getActiveKiosks(): Promise<DBKioskDevice[]> {
    await this.init();
    this.reloadLocalStore();
    return this.localKioskDevices.filter((d) => d.active);
  }

  // --- User Saved Books (Favorites & Read Later) ---
  async getUserSavedBooks(userId: number): Promise<DBSavedBook[]> {
    await this.init();
    if (!Number.isInteger(userId) || userId <= 0) return [];
    if (this.dbType === 'mysql' && this.pool) {
      const [rows] = await this.pool.query<any[]>(
        'SELECT id, user_id, book_id, list_type, created_at FROM user_saved_books WHERE user_id = ? ORDER BY created_at DESC',
        [userId]
      );
      return rows || [];
    }
    this.reloadLocalStore();
    return this.localSavedBooks
      .filter((s) => s.user_id === userId)
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  }

  async toggleUserSavedBook(
    userId: number,
    bookId: number,
    listType: 'favorite' | 'read_later'
  ): Promise<{ saved: boolean; items: DBSavedBook[] }> {
    await this.init();
    if (this.dbType === 'mysql' && this.pool) {
      const [existingRows] = await this.pool.query<any[]>(
        'SELECT id FROM user_saved_books WHERE user_id = ? AND book_id = ? AND list_type = ? LIMIT 1',
        [userId, bookId, listType]
      );
      let saved = false;
      if (existingRows.length > 0) {
        await this.pool.query('DELETE FROM user_saved_books WHERE id = ?', [existingRows[0].id]);
        saved = false;
      } else {
        await this.pool.query(
          'INSERT INTO user_saved_books (user_id, book_id, list_type, created_at) VALUES (?, ?, ?, NOW())',
          [userId, bookId, listType]
        );
        saved = true;
      }
      const items = await this.getUserSavedBooks(userId);
      return { saved, items };
    }

    this.reloadLocalStore();
    const idx = this.localSavedBooks.findIndex(
      (s) => s.user_id === userId && s.book_id === bookId && s.list_type === listType
    );
    let saved = false;
    if (idx !== -1) {
      this.localSavedBooks.splice(idx, 1);
      saved = false;
    } else {
      const nextId = this.localSavedBooks.reduce((max, s) => Math.max(max, s.id || 0), 0) + 1;
      this.localSavedBooks.unshift({
        id: nextId,
        user_id: userId,
        book_id: bookId,
        list_type: listType,
        created_at: new Date().toISOString()
      });
      saved = true;
    }
    this.saveLocalStore();
    const items = await this.getUserSavedBooks(userId);
    return { saved, items };
  }

  // --- Al-Faisal Weekly Magazine (مجلة الفيصل الأسبوعية) ---
  private normalizeMagazineRow(row: any): DBMagazineIssue {
    let cleanIssueDate = '';
    if (row?.issue_date instanceof Date) {
      cleanIssueDate = row.issue_date.toISOString().split('T')[0];
    } else if (row?.issue_date) {
      cleanIssueDate = String(row.issue_date).split('T')[0];
    }
    return {
      id: Number(row.id),
      title: String(row.title || ''),
      issue_number: String(row.issue_number || ''),
      issue_date: cleanIssueDate,
      hijri_date: row.hijri_date ? String(row.hijri_date) : '',
      topic: row.topic ? String(row.topic) : '',
      summary: row.summary ? String(row.summary) : '',
      file_name: String(row.file_name || 'magazine.pdf'),
      stored_file_name: String(row.stored_file_name || ''),
      file_size: Number(row.file_size || 0),
      is_featured: Boolean(row.is_featured),
      uploaded_by: row.uploaded_by ? String(row.uploaded_by) : undefined,
      uploaded_by_id: row.uploaded_by_id ? Number(row.uploaded_by_id) : undefined,
      created_at: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at || new Date().toISOString()),
      updated_at: row.updated_at instanceof Date ? row.updated_at.toISOString() : (row.updated_at ? String(row.updated_at) : undefined),
    };
  }

  private sortMagazinesList(list: DBMagazineIssue[]): DBMagazineIssue[] {
    return [...list].sort((a, b) => {
      if (a.is_featured !== b.is_featured) return a.is_featured ? -1 : 1;
      const dateCmp = String(b.issue_date || '').localeCompare(String(a.issue_date || ''));
      if (dateCmp !== 0) return dateCmp;
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });
  }

  async getMagazineUploadRoles(): Promise<string[]> {
    const settings = await this.getSettings();
    const raw = String(settings.magazines_upload_roles || 'admin,manager');
    const parsed = raw
      .split(',')
      .map((r) => r.trim())
      .filter((r) => r === 'admin' || r === 'manager' || r === 'librarian');
    if (!parsed.includes('admin')) {
      parsed.unshift('admin');
    }
    return Array.from(new Set(parsed));
  }

  async isMagazinesEnabled(): Promise<boolean> {
    const settings = await this.getSettings();
    return String(settings.magazines_enabled ?? 'true') !== 'false';
  }

  async getMagazines(): Promise<DBMagazineIssue[]> {
    await this.init();
    if (this.dbType === 'mysql' && this.pool) {
      const [rows] = await this.pool.query<any[]>(
        'SELECT * FROM magazines ORDER BY is_featured DESC, issue_date DESC, created_at DESC'
      );
      return (rows || []).map((r) => this.normalizeMagazineRow(r));
    }
    this.reloadLocalStore();
    return this.sortMagazinesList(this.localMagazines.map((m) => this.normalizeMagazineRow(m)));
  }

  async getMagazineById(id: number): Promise<DBMagazineIssue | null> {
    await this.init();
    if (!Number.isInteger(id) || id <= 0) return null;
    if (this.dbType === 'mysql' && this.pool) {
      const [rows] = await this.pool.query<any[]>('SELECT * FROM magazines WHERE id = ? LIMIT 1', [id]);
      return rows[0] ? this.normalizeMagazineRow(rows[0]) : null;
    }
    this.reloadLocalStore();
    const found = this.localMagazines.find((m) => m.id === id);
    return found ? this.normalizeMagazineRow(found) : null;
  }

  async createMagazine(
    data: {
      title: string;
      issue_number: string;
      issue_date: string;
      hijri_date?: string;
      topic?: string;
      summary?: string;
      file_name: string;
      stored_file_name: string;
      file_size: number;
      is_featured?: boolean;
    },
    callerInfo?: { id?: number; name?: string; role?: any }
  ): Promise<DBMagazineIssue> {
    await this.init();
    const nowIso = new Date().toISOString();
    const shouldFeature = Boolean(data.is_featured);

    let created: DBMagazineIssue;
    if (this.dbType === 'mysql' && this.pool) {
      if (shouldFeature) {
        await this.pool.query('UPDATE magazines SET is_featured = 0 WHERE is_featured = 1');
      }
      const [res]: any = await this.pool.query(
        `INSERT INTO magazines (title, issue_number, issue_date, hijri_date, topic, summary, file_name, stored_file_name, file_size, is_featured, uploaded_by, uploaded_by_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          data.title,
          data.issue_number,
          data.issue_date,
          data.hijri_date || null,
          data.topic || null,
          data.summary || null,
          data.file_name,
          data.stored_file_name,
          data.file_size,
          shouldFeature ? 1 : 0,
          callerInfo?.name || 'مسؤول المكتبة',
          callerInfo?.id || null,
        ]
      );
      const inserted = await this.getMagazineById(Number(res.insertId));
      created = inserted || this.normalizeMagazineRow({
        id: Number(res.insertId),
        ...data,
        is_featured: shouldFeature,
        uploaded_by: callerInfo?.name || 'مسؤول المكتبة',
        uploaded_by_id: callerInfo?.id,
        created_at: nowIso,
      });
    } else {
      if (shouldFeature) {
        this.localMagazines = this.localMagazines.map((m) => ({ ...m, is_featured: false }));
      }
      const nextId = this.localMagazines.reduce((max, m) => Math.max(max, m.id || 0), 0) + 1;
      created = {
        id: nextId,
        title: data.title,
        issue_number: data.issue_number,
        issue_date: data.issue_date,
        hijri_date: data.hijri_date || '',
        topic: data.topic || '',
        summary: data.summary || '',
        file_name: data.file_name,
        stored_file_name: data.stored_file_name,
        file_size: data.file_size,
        is_featured: shouldFeature,
        uploaded_by: callerInfo?.name || 'مسؤول المكتبة',
        uploaded_by_id: callerInfo?.id,
        created_at: nowIso,
        updated_at: nowIso,
      };
      this.localMagazines.unshift(created);
      this.saveLocalStore();
    }

    if (callerInfo) {
      this.addLog({
        action_type: 'magazine_uploaded',
        actor_id: callerInfo.id,
        actor_name: callerInfo.name || 'مسؤول المكتبة',
        actor_role: callerInfo.role || 'manager',
        target_type: 'magazine',
        target_id: created.id,
        target_title: created.title,
        details: {
          summary: `تم رفع إصدار جديد من مجلة الفيصل: "${created.title}" (الإصدار ${created.issue_number} · تاريخ الإصدار: ${created.issue_date}${created.hijri_date ? ` · ${created.hijri_date}` : ''}${created.is_featured ? ' · بارز' : ''}) بواسطة (${callerInfo.name || 'مسؤول المكتبة'}).`,
          extra: {
            issue_number: created.issue_number,
            issue_date: created.issue_date,
            hijri_date: created.hijri_date || '',
            topic: created.topic || '',
            is_featured: Boolean(created.is_featured),
            file_name: created.file_name,
            file_size: created.file_size,
          },
        },
      }).catch(() => {});
    }

    return created;
  }

  async updateMagazine(
    id: number,
    updates: {
      title?: string;
      issue_number?: string;
      issue_date?: string;
      hijri_date?: string;
      topic?: string;
      summary?: string;
      is_featured?: boolean;
    },
    callerInfo?: { id?: number; name?: string; role?: any }
  ): Promise<DBMagazineIssue | null> {
    await this.init();
    const existing = await this.getMagazineById(id);
    if (!existing) return null;

    const merged = {
      title: updates.title !== undefined ? updates.title : existing.title,
      issue_number: updates.issue_number !== undefined ? updates.issue_number : existing.issue_number,
      issue_date: updates.issue_date !== undefined ? updates.issue_date : existing.issue_date,
      hijri_date: updates.hijri_date !== undefined ? updates.hijri_date : (existing.hijri_date || ''),
      topic: updates.topic !== undefined ? updates.topic : (existing.topic || ''),
      summary: updates.summary !== undefined ? updates.summary : (existing.summary || ''),
      is_featured: updates.is_featured !== undefined ? Boolean(updates.is_featured) : existing.is_featured,
    };

    const changedFields: string[] = [];
    if (updates.title !== undefined && merged.title !== existing.title) changedFields.push('العنوان');
    if (updates.issue_number !== undefined && merged.issue_number !== existing.issue_number) changedFields.push('رقم الإصدار');
    if (updates.issue_date !== undefined && merged.issue_date !== existing.issue_date) changedFields.push('تاريخ الإصدار');
    if (updates.hijri_date !== undefined && merged.hijri_date !== (existing.hijri_date || '')) changedFields.push('التاريخ الهجري');
    if (updates.topic !== undefined && merged.topic !== (existing.topic || '')) changedFields.push('المحور / الموضوع');
    if (updates.summary !== undefined && merged.summary !== (existing.summary || '')) changedFields.push('النبذة والتفاصيل');
    const featuredToggled = updates.is_featured !== undefined && Boolean(merged.is_featured) !== Boolean(existing.is_featured);
    if (featuredToggled) changedFields.push(merged.is_featured ? 'تمييز كالإصدار البارز' : 'إلغاء التمييز');
    const isOnlyFeatureToggle = featuredToggled && changedFields.length === 1;

    if (this.dbType === 'mysql' && this.pool) {
      if (merged.is_featured) {
        await this.pool.query('UPDATE magazines SET is_featured = 0 WHERE id <> ?', [id]);
      }
      await this.pool.query(
        `UPDATE magazines
         SET title = ?, issue_number = ?, issue_date = ?, hijri_date = ?, topic = ?, summary = ?, is_featured = ?
         WHERE id = ?`,
        [
          merged.title,
          merged.issue_number,
          merged.issue_date,
          merged.hijri_date || null,
          merged.topic || null,
          merged.summary || null,
          merged.is_featured ? 1 : 0,
          id,
        ]
      );
      const updated = await this.getMagazineById(id);
      if (updated && callerInfo) {
        const actorName = callerInfo.name || 'مسؤول المكتبة';
        this.addLog({
          action_type: isOnlyFeatureToggle ? 'magazine_featured' : 'magazine_updated',
          actor_id: callerInfo.id,
          actor_name: actorName,
          actor_role: callerInfo.role || 'manager',
          target_type: 'magazine',
          target_id: id,
          target_title: updated.title,
          details: {
            summary: isOnlyFeatureToggle
              ? `تم ${updated.is_featured ? 'تمييز' : 'إلغاء تمييز'} إصدار مجلة الفيصل "${updated.title}" (الإصدار ${updated.issue_number}) بواسطة (${actorName}).`
              : `تم تعديل بيانات إصدار مجلة الفيصل "${updated.title}" (الإصدار ${updated.issue_number})${changedFields.length ? ` — [${changedFields.join('، ')}]` : ''} بواسطة (${actorName}).`,
            extra: {
              issue_number: updated.issue_number,
              issue_date: updated.issue_date,
              is_featured: Boolean(updated.is_featured),
              changed_fields: changedFields,
            },
          },
        }).catch(() => {});
      }
      return updated;
    }

    if (merged.is_featured) {
      this.localMagazines = this.localMagazines.map((m) => (m.id === id ? m : { ...m, is_featured: false }));
    }
    const idx = this.localMagazines.findIndex((m) => m.id === id);
    if (idx === -1) return null;
    this.localMagazines[idx] = {
      ...this.localMagazines[idx],
      ...merged,
      updated_at: new Date().toISOString(),
    };
    this.saveLocalStore();

    if (callerInfo) {
      const updatedLocal = this.localMagazines[idx];
      const actorName = callerInfo.name || 'مسؤول المكتبة';
      this.addLog({
        action_type: isOnlyFeatureToggle ? 'magazine_featured' : 'magazine_updated',
        actor_id: callerInfo.id,
        actor_name: actorName,
        actor_role: callerInfo.role || 'manager',
        target_type: 'magazine',
        target_id: id,
        target_title: updatedLocal.title,
        details: {
          summary: isOnlyFeatureToggle
            ? `تم ${updatedLocal.is_featured ? 'تمييز' : 'إلغاء تمييز'} إصدار مجلة الفيصل "${updatedLocal.title}" (الإصدار ${updatedLocal.issue_number}) بواسطة (${actorName}).`
            : `تم تعديل بيانات إصدار مجلة الفيصل "${updatedLocal.title}" (الإصدار ${updatedLocal.issue_number})${changedFields.length ? ` — [${changedFields.join('، ')}]` : ''} بواسطة (${actorName}).`,
          extra: {
            issue_number: updatedLocal.issue_number,
            issue_date: updatedLocal.issue_date,
            is_featured: Boolean(updatedLocal.is_featured),
            changed_fields: changedFields,
          },
        },
      }).catch(() => {});
    }

    return this.normalizeMagazineRow(this.localMagazines[idx]);
  }

  async deleteMagazine(
    id: number,
    callerInfo?: { id?: number; name?: string; role?: any }
  ): Promise<{ success: boolean; deleted?: DBMagazineIssue }> {
    await this.init();
    const existing = await this.getMagazineById(id);
    if (!existing) return { success: false };

    if (this.dbType === 'mysql' && this.pool) {
      await this.pool.query('DELETE FROM magazine_reads WHERE magazine_id = ?', [id]);
      await this.pool.query('DELETE FROM magazines WHERE id = ?', [id]);
    } else {
      this.localMagazines = this.localMagazines.filter((m) => m.id !== id);
      this.localMagazineReads = this.localMagazineReads.filter((r) => r.magazine_id !== id);
      this.saveLocalStore();
    }

    if (callerInfo) {
      this.addLog({
        action_type: 'magazine_deleted',
        actor_id: callerInfo.id,
        actor_name: callerInfo.name || 'مسؤول المكتبة',
        actor_role: callerInfo.role || 'manager',
        target_type: 'magazine',
        target_id: existing.id,
        target_title: existing.title,
        details: {
          summary: `تم حذف إصدار مجلة الفيصل "${existing.title}" (الإصدار ${existing.issue_number} · ${existing.issue_date}) بواسطة (${callerInfo.name || 'مسؤول المكتبة'}).`,
          extra: {
            issue_number: existing.issue_number,
            issue_date: existing.issue_date,
            file_name: existing.file_name,
          },
        },
      }).catch(() => {});
    }

    return { success: true, deleted: existing };
  }

  async recordMagazineRead(
    magazineId: number,
    options: { user?: DBUser | null; visitorKey?: string | null }
  ): Promise<DBMagazineReadSummary> {
    await this.init();
    const activeAccount =
      options.user &&
      !options.user.is_search_only &&
      options.user.role !== 'search_only' &&
      Number.isInteger(options.user.id) &&
      options.user.id > 0
        ? options.user
        : null;
    const cleanVisitorKey = !activeAccount
      ? String(options.visitorKey || '')
          .trim()
          .replace(/[^a-zA-Z0-9._-]/g, '')
          .slice(0, 100)
      : '';

    const nowIso = new Date().toISOString();

    if (this.dbType === 'mysql' && this.pool) {
      if (activeAccount) {
        await this.pool.query(
          `INSERT IGNORE INTO magazine_reads (magazine_id, user_id, visitor_key, reader_name, reader_role, reader_grade)
           VALUES (?, ?, NULL, ?, ?, ?)`,
          [
            magazineId,
            activeAccount.id,
            activeAccount.full_name || activeAccount.username,
            activeAccount.role,
            activeAccount.grade_section || '',
          ]
        );
      } else if (cleanVisitorKey) {
        await this.pool.query(
          `INSERT IGNORE INTO magazine_reads (magazine_id, user_id, visitor_key, reader_name, reader_role, reader_grade)
           VALUES (?, NULL, ?, NULL, 'guest', NULL)`,
          [magazineId, cleanVisitorKey]
        );
      }
      return this.getMagazineReadSummary(magazineId);
    }

    this.reloadLocalStore();
    if (activeAccount) {
      const alreadyRead = this.localMagazineReads.some(
        (r) => r.magazine_id === magazineId && r.user_id === activeAccount.id
      );
      if (!alreadyRead) {
        const nextId =
          this.localMagazineReads.reduce((max, r) => Math.max(max, r.id || 0), 0) + 1;
        this.localMagazineReads.push({
          id: nextId,
          magazine_id: magazineId,
          user_id: activeAccount.id,
          visitor_key: null,
          reader_name: activeAccount.full_name || activeAccount.username,
          reader_role: activeAccount.role,
          reader_grade: activeAccount.grade_section || '',
          read_at: nowIso,
        });
        this.saveLocalStore();
      }
    } else if (cleanVisitorKey) {
      const alreadyRead = this.localMagazineReads.some(
        (r) => r.magazine_id === magazineId && !r.user_id && r.visitor_key === cleanVisitorKey
      );
      if (!alreadyRead) {
        const nextId =
          this.localMagazineReads.reduce((max, r) => Math.max(max, r.id || 0), 0) + 1;
        this.localMagazineReads.push({
          id: nextId,
          magazine_id: magazineId,
          user_id: null,
          visitor_key: cleanVisitorKey,
          reader_role: 'guest',
          read_at: nowIso,
        });
        this.saveLocalStore();
      }
    }

    return this.getMagazineReadSummary(magazineId);
  }

  async getMagazineReadSummary(magazineId: number): Promise<DBMagazineReadSummary> {
    const map = await this.getMagazineReadSummariesMap([magazineId]);
    return (
      map.get(magazineId) || {
        read_count: 0,
        account_readers_count: 0,
        guest_readers_count: 0,
        readers: [],
      }
    );
  }

  async getMagazineReadSummariesMap(
    magazineIds: number[]
  ): Promise<Map<number, DBMagazineReadSummary>> {
    await this.init();
    const result = new Map<number, DBMagazineReadSummary>();
    const cleanIds = Array.from(
      new Set((magazineIds || []).filter((id) => Number.isInteger(id) && id > 0))
    );
    for (const id of cleanIds) {
      result.set(id, {
        read_count: 0,
        account_readers_count: 0,
        guest_readers_count: 0,
        readers: [],
      });
    }
    if (cleanIds.length === 0) return result;

    if (this.dbType === 'mysql' && this.pool) {
      const placeholders = cleanIds.map(() => '?').join(',');
      const [rows] = await this.pool.query<any[]>(
        `SELECT mr.magazine_id, mr.user_id, mr.visitor_key, mr.reader_name, mr.reader_role, mr.reader_grade, mr.read_at,
                u.full_name AS live_full_name, u.role AS live_role, u.is_teacher AS live_is_teacher,
                u.is_reading_group AS live_is_reading_group, u.grade_section AS live_grade_section,
                u.avatar_url AS live_avatar_url
         FROM magazine_reads mr
         LEFT JOIN users u ON mr.user_id = u.id
         WHERE mr.magazine_id IN (${placeholders})
         ORDER BY mr.read_at DESC`,
        cleanIds
      );
      const seenAccountsByMag = new Map<number, Set<number>>();
      const seenGuestsByMag = new Map<number, Set<string>>();

      for (const row of rows || []) {
        const magId = Number(row.magazine_id);
        const bucket = result.get(magId);
        if (!bucket) continue;
        const uid = row.user_id ? Number(row.user_id) : null;
        if (uid) {
          let seen = seenAccountsByMag.get(magId);
          if (!seen) {
            seen = new Set<number>();
            seenAccountsByMag.set(magId, seen);
          }
          if (seen.has(uid)) continue;
          seen.add(uid);
          bucket.readers.push({
            user_id: uid,
            full_name: String(row.live_full_name || row.reader_name || 'قارئ مسجل'),
            role: String(row.live_role || row.reader_role || 'student'),
            is_teacher: Boolean(row.live_is_teacher),
            is_reading_group: Boolean(row.live_is_reading_group),
            grade_section: String(row.live_grade_section || row.reader_grade || ''),
            avatar_url: row.live_avatar_url ? String(row.live_avatar_url) : undefined,
            read_at:
              row.read_at instanceof Date
                ? row.read_at.toISOString()
                : String(row.read_at || new Date().toISOString()),
          });
        } else if (row.visitor_key) {
          const vk = String(row.visitor_key);
          let seenG = seenGuestsByMag.get(magId);
          if (!seenG) {
            seenG = new Set<string>();
            seenGuestsByMag.set(magId, seenG);
          }
          if (seenG.has(vk)) continue;
          seenG.add(vk);
          bucket.guest_readers_count += 1;
        }
      }

      for (const bucket of result.values()) {
        bucket.account_readers_count = bucket.readers.length;
        bucket.read_count = bucket.account_readers_count + bucket.guest_readers_count;
      }
      return result;
    }

    this.reloadLocalStore();
    const userMap = new Map<number, DBUser>();
    for (const u of this.localUsers) {
      userMap.set(u.id, u);
    }

    const idSet = new Set(cleanIds);
    const seenAccountsByMag = new Map<number, Set<number>>();
    const seenGuestsByMag = new Map<number, Set<string>>();

    const relevantReads = this.localMagazineReads
      .filter((r) => idSet.has(r.magazine_id))
      .sort((a, b) => new Date(b.read_at).getTime() - new Date(a.read_at).getTime());

    for (const row of relevantReads) {
      const bucket = result.get(row.magazine_id);
      if (!bucket) continue;
      if (row.user_id) {
        let seen = seenAccountsByMag.get(row.magazine_id);
        if (!seen) {
          seen = new Set<number>();
          seenAccountsByMag.set(row.magazine_id, seen);
        }
        if (seen.has(row.user_id)) continue;
        seen.add(row.user_id);

        const liveUser = userMap.get(row.user_id);
        bucket.readers.push({
          user_id: row.user_id,
          full_name: String(liveUser?.full_name || row.reader_name || 'قارئ مسجل'),
          role: String(liveUser?.role || row.reader_role || 'student'),
          is_teacher: Boolean(liveUser?.is_teacher),
          is_reading_group: Boolean(liveUser?.is_reading_group),
          grade_section: String(liveUser?.grade_section || row.reader_grade || ''),
          avatar_url: liveUser?.avatar_url ? String(liveUser.avatar_url) : undefined,
          read_at: String(row.read_at || new Date().toISOString()),
        });
      } else if (row.visitor_key) {
        let seenG = seenGuestsByMag.get(row.magazine_id);
        if (!seenG) {
          seenG = new Set<string>();
          seenGuestsByMag.set(row.magazine_id, seenG);
        }
        if (seenG.has(row.visitor_key)) continue;
        seenG.add(row.visitor_key);
        bucket.guest_readers_count += 1;
      }
    }

    for (const bucket of result.values()) {
      bucket.account_readers_count = bucket.readers.length;
      bucket.read_count = bucket.account_readers_count + bucket.guest_readers_count;
    }

    return result;
  }

  // --- Al-Faisal Magazine Quotes (اقتباسات مجلة الفيصل) ---
  private readonly defaultQuoteArchiveReasons: string[] = [
    'خطأ لغوي أو إملائي',
    'خارج موضوع المجلة',
    'اقتباس مكرر',
    'معلومات المصدر غير مكتملة',
    'انتهت مدة العرض أو تم نشره',
  ];

  private parseArchiveReasonsList(raw: unknown): string[] {
    if (Array.isArray(raw)) {
      const cleaned = raw
        .map((v) => String(v || '').trim().slice(0, 120))
        .filter(Boolean);
      return Array.from(new Set(cleaned));
    }
    if (typeof raw === 'string' && raw.trim()) {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          const cleaned = parsed
            .map((v) => String(v || '').trim().slice(0, 120))
            .filter(Boolean);
          if (cleaned.length > 0) return Array.from(new Set(cleaned));
        }
      } catch {
        const lines = raw
          .split(/\r?\n|,/)
          .map((v) => v.trim().slice(0, 120))
          .filter(Boolean);
        if (lines.length > 0) return Array.from(new Set(lines));
      }
    }
    return [...this.defaultQuoteArchiveReasons];
  }

  private normalizeMagazineQuoteRow(row: any): DBMagazineQuote {
    const rawStatus = String(row.status || 'approved').trim();
    const status: DBMagazineQuote['status'] =
      rawStatus === 'pending_review' ||
      rawStatus === 'rejected' ||
      rawStatus === 'hidden'
        ? rawStatus
        : 'approved';
    return {
      id: Number(row.id),
      quote_text: String(row.quote_text || ''),
      book_title: row.book_title ? String(row.book_title) : row.quote_source ? String(row.quote_source) : '',
      quote_source: row.quote_source ? String(row.quote_source) : row.book_title ? String(row.book_title) : '',
      quote_category: row.quote_category ? String(row.quote_category) : '',
      magazine_id: row.magazine_id ? Number(row.magazine_id) : null,
      issue_number: row.issue_number ? String(row.issue_number) : '',
      issue_title: row.issue_title ? String(row.issue_title) : '',
      page_number: row.page_number ? String(row.page_number) : '',
      submitted_by_name: String(row.submitted_by_name || ''),
      class_grade: row.class_grade ? String(row.class_grade) : '',
      class_section: row.class_section ? String(row.class_section) : '',
      submitted_by_grade: row.submitted_by_grade ? String(row.submitted_by_grade) : '',
      submitted_by_user_id: row.submitted_by_user_id ? Number(row.submitted_by_user_id) : null,
      submitted_by_role: row.submitted_by_role ? String(row.submitted_by_role) : undefined,
      image_url: row.image_url ? String(row.image_url) : undefined,
      reviewed_by: row.reviewed_by ? String(row.reviewed_by) : undefined,
      reviewed_by_id: row.reviewed_by_id ? Number(row.reviewed_by_id) : null,
      reviewed_by_role: row.reviewed_by_role ? String(row.reviewed_by_role) : undefined,
      reviewed_by_title: row.reviewed_by_title ? String(row.reviewed_by_title) : undefined,
      reviewed_at: row.reviewed_at ? String(row.reviewed_at) : undefined,
      rejection_reason: row.rejection_reason ? String(row.rejection_reason) : undefined,
      allow_resubmit: Boolean(row.allow_resubmit),
      revision_count: Number.isFinite(Number(row.revision_count)) ? Math.max(0, Number(row.revision_count)) : 0,
      last_resubmitted_at: row.last_resubmitted_at ? String(row.last_resubmitted_at) : undefined,
      needs_higher_review: Boolean(row.needs_higher_review),
      returned_for_review_by: row.returned_for_review_by ? String(row.returned_for_review_by) : undefined,
      returned_for_review_by_id: row.returned_for_review_by_id ? Number(row.returned_for_review_by_id) : null,
      returned_for_review_by_role: row.returned_for_review_by_role ? String(row.returned_for_review_by_role) : undefined,
      returned_for_review_at: row.returned_for_review_at ? String(row.returned_for_review_at) : undefined,
      returned_for_review_reason: row.returned_for_review_reason ? String(row.returned_for_review_reason) : undefined,
      deleted_by_student: Boolean(row.deleted_by_student),
      deleted_by_student_at: row.deleted_by_student_at ? String(row.deleted_by_student_at) : undefined,
      archived_by: row.archived_by ? String(row.archived_by) : undefined,
      archived_by_id: row.archived_by_id ? Number(row.archived_by_id) : null,
      archived_by_role: row.archived_by_role ? String(row.archived_by_role) : undefined,
      archived_at: row.archived_at ? String(row.archived_at) : undefined,
      archive_reason: row.archive_reason ? String(row.archive_reason) : undefined,
      archive_reason_preset: row.archive_reason_preset ? String(row.archive_reason_preset) : undefined,
      archive_note: row.archive_note ? String(row.archive_note) : undefined,
      status,
      created_at:
        row.created_at instanceof Date
          ? row.created_at.toISOString()
          : String(row.created_at || new Date().toISOString()),
      updated_at:
        row.updated_at instanceof Date
          ? row.updated_at.toISOString()
          : row.updated_at
          ? String(row.updated_at)
          : undefined,
    };
  }

  async isMagazineQuotesEnabled(): Promise<boolean> {
    const settings = await this.getSettings();
    return String(settings.magazines_quotes_enabled ?? 'true') !== 'false';
  }

  async isMagazineQuotesManagerToggleVisible(): Promise<boolean> {
    const settings = await this.getSettings();
    return String(settings.magazines_quotes_manager_toggle_visible ?? 'true') !== 'false';
  }

  async isMagazineQuotesAuthRequired(): Promise<boolean> {
    const settings = await this.getSettings();
    return String(settings.magazines_quotes_require_auth ?? 'true') !== 'false';
  }

  async getMagazineQuotesPledgeConfig(): Promise<{
    pledgeEnabled: boolean;
    pledgeText: string;
    noticeText: string;
    noticeVisible: boolean;
  }> {
    const settings = await this.getSettings();
    const defaultPledge = 'أتعهد أن المعلومات المرفقة أعلاه صحيحة ودقيقة لغوياً';
    const defaultNotice = 'علمًا أنه لن يُعتمد اقتباسك في مجلة الفيصل إذا كان غير دقيق لغوياً';
    const pledgeEnabled = String(settings.magazines_quotes_pledge_enabled ?? 'true') !== 'false';
    const pledgeText =
      String(settings.magazines_quotes_pledge_text ?? '').trim() || defaultPledge;
    const noticeText =
      String(settings.magazines_quotes_notice_text ?? '').trim() || defaultNotice;
    const noticeVisible = String(settings.magazines_quotes_notice_visible ?? 'true') !== 'false';
    return { pledgeEnabled, pledgeText, noticeText, noticeVisible };
  }

  async getMagazineQuotesWorkflowConfig(): Promise<{
    reviewerUserId: number | null;
    reviewerName: string;
    reviewerRole: string;
    reviewerTitle: string;
    pendingViewMode: 'reviewer_and_admin' | 'managers_and_reviewer' | 'custom';
    pendingViewUserIds: number[];
    allowManagerDelete: boolean;
    allowManagerRereview: boolean;
    archiveReasons: string[];
    archiveAllowNote: boolean;
  }> {
    const settings = await this.getSettings();
    const rawReviewerId = Number(settings.magazines_quotes_reviewer_user_id || 0);
    let reviewerUserId: number | null =
      Number.isInteger(rawReviewerId) && rawReviewerId > 0 ? rawReviewerId : null;
    let reviewerName = '';
    let reviewerRole = '';
    if (reviewerUserId) {
      const reviewerUser = await this.getUserById(reviewerUserId);
      if (
        reviewerUser &&
        reviewerUser.status !== 'suspended' &&
        !reviewerUser.is_search_only &&
        reviewerUser.role !== 'search_only' &&
        reviewerUser.role !== 'admin'
      ) {
        reviewerName = reviewerUser.full_name || reviewerUser.username;
        reviewerRole = reviewerUser.role;
      } else {
        reviewerUserId = null;
      }
    }

    const reviewerTitle =
      String(settings.magazines_quotes_reviewer_title ?? '').trim().slice(0, 120) || 'مراجع الاقتباسات';

    const rawMode = String(settings.magazines_quotes_pending_view_mode ?? 'reviewer_and_admin').trim();
    const pendingViewMode: 'reviewer_and_admin' | 'managers_and_reviewer' | 'custom' =
      rawMode === 'managers_and_reviewer' || rawMode === 'custom'
        ? rawMode
        : 'reviewer_and_admin';

    const pendingViewUserIds = this.parseNumericIdList(settings.magazines_quotes_pending_view_user_ids);
    const allowManagerDelete = String(settings.magazines_quotes_allow_manager_delete ?? 'false') === 'true';
    const allowManagerRereview = String(settings.magazines_quotes_allow_manager_rereview ?? 'false') === 'true';
    const archiveReasons = this.parseArchiveReasonsList(settings.magazines_quotes_archive_reasons);
    const archiveAllowNote = String(settings.magazines_quotes_archive_allow_note ?? 'true') !== 'false';

    return {
      reviewerUserId,
      reviewerName,
      reviewerRole,
      reviewerTitle,
      pendingViewMode,
      pendingViewUserIds,
      allowManagerDelete,
      allowManagerRereview,
      archiveReasons,
      archiveAllowNote,
    };
  }

  private parseNumericIdList(raw: unknown): number[] {
    if (Array.isArray(raw)) {
      return Array.from(new Set(raw.map((v) => Number(v)).filter((n) => Number.isInteger(n) && n > 0)));
    }
    if (typeof raw !== 'string' || !raw.trim()) return [];
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return Array.from(new Set(parsed.map((v) => Number(v)).filter((n) => Number.isInteger(n) && n > 0)));
      }
    } catch {
      return Array.from(
        new Set(
          raw
            .split(',')
            .map((v) => Number(v.trim()))
            .filter((n) => Number.isInteger(n) && n > 0)
        )
      );
    }
    return [];
  }

  async getReadingGroupName(): Promise<string> {
    const settings = await this.getSettings();
    return String(settings.reading_group_name || '').trim() || 'مجموعة القراءة';
  }

  async getMagazineQuotesVisibilityPolicy(): Promise<{
    staffRoles: string[];
    studentVisibility: 'none' | 'reading_group' | 'all';
    allowedUserIds: number[];
    blockedUserIds: number[];
  }> {
    const settings = await this.getSettings();
    const rawRoles = String(settings.magazines_quotes_view_roles ?? 'admin,manager,librarian');
    const parsedRoles = rawRoles
      .split(',')
      .map((r) => r.trim())
      .filter((r) => r === 'admin' || r === 'manager' || r === 'librarian');
    if (!parsedRoles.includes('admin')) {
      parsedRoles.unshift('admin');
    }

    const rawVis = String(settings.magazines_quotes_student_visibility ?? 'reading_group').trim();
    const studentVisibility: 'none' | 'reading_group' | 'all' =
      rawVis === 'none' || rawVis === 'all' ? rawVis : 'reading_group';

    return {
      staffRoles: Array.from(new Set(parsedRoles)),
      studentVisibility,
      allowedUserIds: this.parseNumericIdList(settings.magazines_quotes_allowed_user_ids),
      blockedUserIds: this.parseNumericIdList(settings.magazines_quotes_blocked_user_ids),
    };
  }

  getQuoteRoleRank(role?: string | null): number {
    switch (role) {
      case 'admin':
        return 4;
      case 'manager':
        return 3;
      case 'librarian':
        return 2;
      case 'teacher':
      case 'student':
        return 1;
      default:
        return 0;
    }
  }

  async canUserReviewQuotes(user: DBUser | null | undefined): Promise<boolean> {
    if (!user || user.status === 'suspended' || user.is_search_only || user.role === 'search_only') return false;
    if (user.role === 'admin') return true;
    const wf = await this.getMagazineQuotesWorkflowConfig();
    if (wf.reviewerUserId) {
      return Number(user.id) === Number(wf.reviewerUserId);
    }
    return user.role === 'manager';
  }

  async isExternalQuotesManager(user: DBUser | null | undefined): Promise<boolean> {
    if (!user || user.status === 'suspended' || user.is_search_only || user.role === 'search_only') return false;
    if (user.role === 'admin' || user.role === 'manager' || user.role === 'librarian') return false;
    const wf = await this.getMagazineQuotesWorkflowConfig();
    return Boolean(wf.reviewerUserId && Number(user.id) === Number(wf.reviewerUserId));
  }

  canUserRereviewEscalatedQuote(
    user: DBUser | null | undefined,
    wf: { allowManagerRereview: boolean }
  ): boolean {
    if (!user || user.status === 'suspended' || user.is_search_only || user.role === 'search_only') return false;
    if (user.role === 'admin') return true;
    if (user.role === 'manager') return Boolean(wf.allowManagerRereview);
    return false;
  }

  canUserReviewQuoteItem(
    user: DBUser | null | undefined,
    quote: Pick<DBMagazineQuote, 'status' | 'needs_higher_review'>,
    wf: { reviewerUserId: number | null; allowManagerRereview: boolean }
  ): boolean {
    if (!user || user.status === 'suspended' || user.is_search_only || user.role === 'search_only') return false;
    if (quote.needs_higher_review && quote.status === 'pending_review') {
      return this.canUserRereviewEscalatedQuote(user, wf);
    }
    if (user.role === 'admin') return true;
    if (wf.reviewerUserId) {
      return Number(user.id) === Number(wf.reviewerUserId);
    }
    return user.role === 'manager';
  }

  canUserReturnQuoteToReview(
    user: DBUser | null | undefined,
    quote: Pick<DBMagazineQuote, 'status' | 'reviewed_by_role'>
  ): boolean {
    if (!user || user.status === 'suspended' || user.is_search_only || user.role === 'search_only') return false;
    if (quote.status !== 'approved') return false;
    if (user.role === 'admin') return true;
    const actorRank = this.getQuoteRoleRank(user.role);
    if (actorRank < 2) return false;
    const approverRank = this.getQuoteRoleRank(quote.reviewed_by_role);
    return actorRank > approverRank;
  }

  async canUserViewPendingQuotes(user: DBUser | null | undefined): Promise<boolean> {
    if (!user || user.status === 'suspended' || user.is_search_only || user.role === 'search_only') return false;
    if (user.role === 'admin') return true;
    const wf = await this.getMagazineQuotesWorkflowConfig();
    if (wf.reviewerUserId && Number(user.id) === Number(wf.reviewerUserId)) {
      return true;
    }
    if (!wf.reviewerUserId && user.role === 'manager') {
      return true;
    }
    if (wf.pendingViewMode === 'managers_and_reviewer' && user.role === 'manager') {
      return true;
    }
    if (wf.pendingViewMode === 'custom' && wf.pendingViewUserIds.includes(user.id)) {
      return true;
    }
    return false;
  }

  async canUserDeleteQuotes(user: DBUser | null | undefined): Promise<boolean> {
    if (!user || user.status === 'suspended' || user.is_search_only || user.role === 'search_only') return false;
    if (user.role === 'admin') return true;
    if (user.role === 'manager') {
      const wf = await this.getMagazineQuotesWorkflowConfig();
      return Boolean(wf.allowManagerDelete);
    }
    return false;
  }

  async canUserAccessQuotesTab(user: DBUser | null | undefined): Promise<boolean> {
    if (!user || user.status === 'suspended' || user.is_search_only || user.role === 'search_only') return false;
    if (user.role === 'admin') return true;
    const [policy, wf] = await Promise.all([
      this.getMagazineQuotesVisibilityPolicy(),
      this.getMagazineQuotesWorkflowConfig(),
    ]);
    // Designated reviewer always has access to the Quotes tab even if from outside admin staff
    if (wf.reviewerUserId && Number(user.id) === Number(wf.reviewerUserId)) return true;
    if (user.role === 'manager' && wf.allowManagerRereview) return true;
    if (user.role !== 'manager' && user.role !== 'librarian') return false;
    if (wf.pendingViewMode === 'custom' && wf.pendingViewUserIds.includes(user.id)) return true;
    if (policy.blockedUserIds.includes(user.id)) return false;
    if (policy.allowedUserIds.includes(user.id)) return true;
    return policy.staffRoles.includes(user.role);
  }

  async canUserViewApprovedQuotes(user: DBUser | null | undefined): Promise<boolean> {
    if (!user || user.status === 'suspended' || user.is_search_only || user.role === 'search_only') return false;
    if (user.role === 'admin') return true;
    const policy = await this.getMagazineQuotesVisibilityPolicy();
    if (policy.blockedUserIds.includes(user.id)) return false;
    if (policy.allowedUserIds.includes(user.id)) return true;
    if ((user.role === 'manager' || user.role === 'librarian') && policy.staffRoles.includes(user.role)) {
      return true;
    }
    if (policy.studentVisibility === 'all') return true;
    if (policy.studentVisibility === 'reading_group') return Boolean(user.is_reading_group);
    return false;
  }

  async getMagazineQuotes(options?: {
    includeHidden?: boolean;
    includePending?: boolean;
    includeRejected?: boolean;
  }): Promise<DBMagazineQuote[]> {
    await this.init();
    const includeHidden = Boolean(options?.includeHidden);
    const includePending = Boolean(options?.includePending);
    const includeRejected = Boolean(options?.includeRejected);

    const allowedStatuses = ['approved'];
    if (includeHidden) allowedStatuses.push('hidden');
    if (includePending) allowedStatuses.push('pending_review');
    if (includeRejected) allowedStatuses.push('rejected');

    if (this.dbType === 'mysql' && this.pool) {
      const placeholders = allowedStatuses.map(() => '?').join(', ');
      const [rows] = await this.pool.query<any[]>(
        `SELECT * FROM magazine_quotes WHERE status IN (${placeholders}) ORDER BY created_at DESC, id DESC`,
        allowedStatuses
      );
      return (rows || []).map((r) => this.normalizeMagazineQuoteRow(r));
    }
    this.reloadLocalStore();
    const statusSet = new Set(allowedStatuses);
    const list = this.localMagazineQuotes
      .map((q) => this.normalizeMagazineQuoteRow(q))
      .filter((q) => statusSet.has(q.status));
    return list.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime() || b.id - a.id);
  }

  async getMagazineQuotesByUser(userId: number): Promise<DBMagazineQuote[]> {
    await this.init();
    if (!Number.isInteger(userId) || userId <= 0) return [];
    if (this.dbType === 'mysql' && this.pool) {
      const [rows] = await this.pool.query<any[]>(
        'SELECT * FROM magazine_quotes WHERE submitted_by_user_id = ? AND (deleted_by_student IS NULL OR deleted_by_student = 0) ORDER BY created_at DESC, id DESC',
        [userId]
      );
      return (rows || []).map((r) => this.normalizeMagazineQuoteRow(r));
    }
    this.reloadLocalStore();
    const list = this.localMagazineQuotes
      .map((q) => this.normalizeMagazineQuoteRow(q))
      .filter((q) => Number(q.submitted_by_user_id) === userId && !q.deleted_by_student);
    return list.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime() || b.id - a.id);
  }

  async getMagazineQuoteById(id: number): Promise<DBMagazineQuote | null> {
    await this.init();
    if (!Number.isInteger(id) || id <= 0) return null;
    if (this.dbType === 'mysql' && this.pool) {
      const [rows] = await this.pool.query<any[]>('SELECT * FROM magazine_quotes WHERE id = ? LIMIT 1', [id]);
      return rows[0] ? this.normalizeMagazineQuoteRow(rows[0]) : null;
    }
    this.reloadLocalStore();
    const found = this.localMagazineQuotes.find((q) => q.id === id);
    return found ? this.normalizeMagazineQuoteRow(found) : null;
  }

  async createMagazineQuote(
    data: {
      quote_text: string;
      book_title: string;
      quote_source?: string;
      quote_category: string;
      magazine_id?: number | null;
      issue_number?: string;
      issue_title?: string;
      page_number: string;
      submitted_by_name: string;
      class_grade: string;
      class_section: string;
      submitted_by_grade?: string;
      submitted_by_user_id?: number | null;
      submitted_by_role?: string;
      image_url?: string;
    }
  ): Promise<DBMagazineQuote> {
    await this.init();
    const nowIso = new Date().toISOString();
    let created: DBMagazineQuote;
    const composedGrade = data.submitted_by_grade || `الفصل ${data.class_grade} - شعبة ${data.class_section}`;
    const cleanImageUrl = data.image_url ? String(data.image_url).trim() : '';

    if (this.dbType === 'mysql' && this.pool) {
      const [res]: any = await this.pool.query(
        `INSERT INTO magazine_quotes (quote_text, book_title, quote_source, quote_category, magazine_id, issue_number, issue_title, page_number, submitted_by_name, class_grade, class_section, submitted_by_grade, submitted_by_user_id, submitted_by_role, image_url, allow_resubmit, revision_count, deleted_by_student, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 0, 'pending_review')`,
        [
          data.quote_text,
          data.book_title,
          data.quote_source || data.book_title,
          data.quote_category,
          data.magazine_id || null,
          data.issue_number || null,
          data.issue_title || null,
          data.page_number,
          data.submitted_by_name,
          data.class_grade,
          data.class_section,
          composedGrade,
          data.submitted_by_user_id || null,
          data.submitted_by_role || null,
          cleanImageUrl || null,
        ]
      );
      const inserted = await this.getMagazineQuoteById(Number(res.insertId));
      created =
        inserted ||
        this.normalizeMagazineQuoteRow({
          id: Number(res.insertId),
          ...data,
          image_url: cleanImageUrl || undefined,
          submitted_by_grade: composedGrade,
          allow_resubmit: false,
          revision_count: 0,
          deleted_by_student: false,
          status: 'pending_review',
          created_at: nowIso,
        });
    } else {
      const nextId = this.localMagazineQuotes.reduce((max, q) => Math.max(max, q.id || 0), 0) + 1;
      created = {
        id: nextId,
        quote_text: data.quote_text,
        book_title: data.book_title,
        quote_source: data.quote_source || data.book_title,
        quote_category: data.quote_category,
        magazine_id: data.magazine_id || null,
        issue_number: data.issue_number || '',
        issue_title: data.issue_title || '',
        page_number: data.page_number,
        submitted_by_name: data.submitted_by_name,
        class_grade: data.class_grade,
        class_section: data.class_section,
        submitted_by_grade: composedGrade,
        submitted_by_user_id: data.submitted_by_user_id || null,
        submitted_by_role: data.submitted_by_role,
        image_url: cleanImageUrl || undefined,
        allow_resubmit: false,
        revision_count: 0,
        deleted_by_student: false,
        status: 'pending_review',
        created_at: nowIso,
        updated_at: nowIso,
      };
      this.localMagazineQuotes.unshift(created);
      this.saveLocalStore();
    }

    const validActorRoles = ['admin', 'manager', 'librarian', 'student', 'teacher', 'search_only', 'system'];
    const actorRole = validActorRoles.includes(String(data.submitted_by_role || ''))
      ? (data.submitted_by_role as DBLog['actor_role'])
      : 'student';

    this.addLog({
      action_type: 'magazine_quote_created',
      actor_id: data.submitted_by_user_id || undefined,
      actor_name: data.submitted_by_name,
      actor_role: actorRole,
      target_type: 'magazine',
      target_id: created.id,
      target_title: created.book_title || 'اقتباس لمجلة الفيصل',
      details: {
        summary: `تم إرسال اقتباس جديد (قيد المراجعة) لمجلة الفيصل بواسطة (${data.submitted_by_name} — ${composedGrade}) من كتاب "${data.book_title}" صفحة ${data.page_number} [التصنيف: ${data.quote_category}]${cleanImageUrl ? ' (مع صورة مرفقة)' : ''}: "${created.quote_text.slice(0, 120)}${created.quote_text.length > 120 ? '...' : ''}"`,
        extra: {
          quote_id: created.id,
          status: 'pending_review',
          submitted_by_name: data.submitted_by_name,
          book_title: data.book_title,
          quote_category: data.quote_category,
          class_grade: data.class_grade,
          class_section: data.class_section,
          page_number: data.page_number,
          has_image: Boolean(cleanImageUrl),
        },
      },
    }).catch(() => {});

    return created;
  }

  async updateMagazineQuoteStatus(
    id: number,
    status: 'approved' | 'rejected' | 'hidden',
    callerInfo?: {
      id?: number;
      name?: string;
      role?: any;
      reviewer_title?: string;
      rejection_reason?: string;
      allow_resubmit?: boolean;
      archive_reason?: string;
      archive_reason_preset?: string;
      archive_note?: string;
    }
  ): Promise<DBMagazineQuote | null> {
    await this.init();
    const existing = await this.getMagazineQuoteById(id);
    if (!existing) return null;

    const wf = await this.getMagazineQuotesWorkflowConfig();
    const nowIso = new Date().toISOString();
    const actorName = callerInfo?.name || 'مسؤول المكتبة';
    const actorRole = callerInfo?.role || 'manager';
    const actorTitle =
      callerInfo?.reviewer_title?.trim() ||
      (callerInfo?.id && wf.reviewerUserId && Number(callerInfo.id) === Number(wf.reviewerUserId)
        ? wf.reviewerTitle
        : actorRole === 'admin'
        ? 'المشرف العام'
        : actorRole === 'manager'
        ? 'مسؤول المكتبة'
        : 'أمين المكتبة');

    const cleanRejectionReason =
      status === 'rejected' ? String(callerInfo?.rejection_reason || '').trim().slice(0, 500) : '';
    const allowResubmit = status === 'rejected' ? Boolean(callerInfo?.allow_resubmit) : false;

    const cleanPreset =
      status === 'hidden' ? String(callerInfo?.archive_reason_preset || '').trim().slice(0, 220) : '';
    const cleanNote =
      status === 'hidden' ? String(callerInfo?.archive_note || '').trim().slice(0, 400) : '';
    const composedArchiveReason =
      status === 'hidden'
        ? [cleanPreset, cleanNote].filter(Boolean).join(' — ') ||
          String(callerInfo?.archive_reason || '').trim().slice(0, 400)
        : '';

    if (this.dbType === 'mysql' && this.pool) {
      if (status === 'hidden') {
        await this.pool.query(
          `UPDATE magazine_quotes
           SET status = 'hidden',
               needs_higher_review = 0,
               archived_by = ?, archived_by_id = ?, archived_by_role = ?, archived_at = ?,
               archive_reason = ?, archive_reason_preset = ?, archive_note = ?
           WHERE id = ?`,
          [
            actorName,
            callerInfo?.id || null,
            actorRole,
            nowIso,
            composedArchiveReason || null,
            cleanPreset || null,
            cleanNote || null,
            id,
          ]
        );
      } else if (status === 'rejected') {
        await this.pool.query(
          `UPDATE magazine_quotes
           SET status = 'rejected',
               needs_higher_review = 0,
               reviewed_by = ?, reviewed_by_id = ?, reviewed_by_role = ?, reviewed_by_title = ?, reviewed_at = ?,
               rejection_reason = ?, allow_resubmit = ?
           WHERE id = ?`,
          [
            actorName,
            callerInfo?.id || null,
            actorRole,
            actorTitle,
            nowIso,
            cleanRejectionReason || null,
            allowResubmit ? 1 : 0,
            id,
          ]
        );
      } else {
        await this.pool.query(
          `UPDATE magazine_quotes
           SET status = 'approved',
               needs_higher_review = 0,
               reviewed_by = ?, reviewed_by_id = ?, reviewed_by_role = ?, reviewed_by_title = ?, reviewed_at = ?,
               rejection_reason = NULL, allow_resubmit = 0,
               archived_by = NULL, archived_by_id = NULL, archived_by_role = NULL, archived_at = NULL,
               archive_reason = NULL, archive_reason_preset = NULL, archive_note = NULL
           WHERE id = ?`,
          [actorName, callerInfo?.id || null, actorRole, actorTitle, nowIso, id]
        );
      }
    } else {
      const idx = this.localMagazineQuotes.findIndex((q) => q.id === id);
      if (idx === -1) return null;
      const cur = this.localMagazineQuotes[idx];
      if (status === 'hidden') {
        this.localMagazineQuotes[idx] = {
          ...cur,
          status: 'hidden',
          needs_higher_review: false,
          archived_by: actorName,
          archived_by_id: callerInfo?.id || null,
          archived_by_role: actorRole,
          archived_at: nowIso,
          archive_reason: composedArchiveReason || undefined,
          archive_reason_preset: cleanPreset || undefined,
          archive_note: cleanNote || undefined,
          updated_at: nowIso,
        };
      } else if (status === 'rejected') {
        this.localMagazineQuotes[idx] = {
          ...cur,
          status: 'rejected',
          needs_higher_review: false,
          reviewed_by: actorName,
          reviewed_by_id: callerInfo?.id || null,
          reviewed_by_role: actorRole,
          reviewed_by_title: actorTitle,
          reviewed_at: nowIso,
          rejection_reason: cleanRejectionReason || undefined,
          allow_resubmit: allowResubmit,
          updated_at: nowIso,
        };
      } else {
        this.localMagazineQuotes[idx] = {
          ...cur,
          status: 'approved',
          needs_higher_review: false,
          reviewed_by: actorName,
          reviewed_by_id: callerInfo?.id || null,
          reviewed_by_role: actorRole,
          reviewed_by_title: actorTitle,
          reviewed_at: nowIso,
          rejection_reason: undefined,
          allow_resubmit: false,
          archived_by: undefined,
          archived_by_id: null,
          archived_by_role: undefined,
          archived_at: undefined,
          archive_reason: undefined,
          archive_reason_preset: undefined,
          archive_note: undefined,
          updated_at: nowIso,
        };
      }
      this.saveLocalStore();
    }

    const updated =
      (await this.getMagazineQuoteById(id)) || {
        ...existing,
        status,
        updated_at: nowIso,
      };
    if (callerInfo) {
      const bookLabel = existing.book_title || existing.quote_source || 'غير محدد';
      const summary =
        status === 'hidden'
          ? `تمت أرشفة اقتباس مجلة الفيصل (#${id}) المرسل من "${existing.submitted_by_name}" (كتاب: "${bookLabel}") بواسطة (${actorName})${composedArchiveReason ? ` — سبب الأرشفة: ${composedArchiveReason}` : ''}.`
          : status === 'rejected'
          ? `تم رفض اقتباس مجلة الفيصل (#${id}) المرسل من "${existing.submitted_by_name}" بواسطة (${actorName} — ${actorTitle})${cleanRejectionReason ? ` — السبب: ${cleanRejectionReason}` : ''} [${allowResubmit ? 'متاح للتعديل' : 'غير متاح للتعديل'}].`
          : `تم اعتماد ونشر اقتباس مجلة الفيصل (#${id}) المرسل من "${existing.submitted_by_name}" (كتاب: "${bookLabel}") بواسطة (${actorName} — ${actorTitle}).`;

      this.addLog({
        action_type: 'magazine_quote_updated',
        actor_id: callerInfo.id,
        actor_name: actorName,
        actor_role: actorRole,
        target_type: 'magazine',
        target_id: id,
        target_title: existing.book_title || existing.issue_title || 'اقتباس مجلة الفيصل',
        details: {
          book_title: bookLabel,
          rejection_reason: cleanRejectionReason || undefined,
          summary,
          extra: {
            quote_id: id,
            status,
            reviewed_by_title: actorTitle,
            allow_resubmit: allowResubmit,
            submitted_by_name: existing.submitted_by_name,
            book_title: bookLabel,
            archive_reason_preset: cleanPreset || undefined,
            archive_note: cleanNote || undefined,
            archive_reason: composedArchiveReason || undefined,
          },
        },
      }).catch(() => {});
    }
    return updated;
  }

  async returnMagazineQuoteToReview(
    id: number,
    callerInfo: { id?: number; name: string; role: 'admin' | 'manager' | 'librarian' | 'teacher' | 'student' | 'search_only' | 'system' },
    reason?: string
  ): Promise<DBMagazineQuote | null> {
    await this.init();
    const existing = await this.getMagazineQuoteById(id);
    if (!existing) return null;

    const nowIso = new Date().toISOString();
    const actorName = String(callerInfo.name || '').trim() || 'الإدارة';
    const actorRole = callerInfo.role || 'admin';
    const cleanReason = String(reason || '').trim().slice(0, 500);

    if (this.dbType === 'mysql' && this.pool) {
      await this.pool.query(
        `UPDATE magazine_quotes
         SET status = 'pending_review',
             needs_higher_review = 1,
             returned_for_review_by = ?,
             returned_for_review_by_id = ?,
             returned_for_review_by_role = ?,
             returned_for_review_at = ?,
             returned_for_review_reason = ?
         WHERE id = ?`,
        [
          actorName,
          callerInfo.id || null,
          actorRole,
          nowIso,
          cleanReason || null,
          id,
        ]
      );
    } else {
      const idx = this.localMagazineQuotes.findIndex((q) => q.id === id);
      if (idx === -1) return null;
      this.localMagazineQuotes[idx] = {
        ...this.localMagazineQuotes[idx],
        status: 'pending_review',
        needs_higher_review: true,
        returned_for_review_by: actorName,
        returned_for_review_by_id: callerInfo.id || null,
        returned_for_review_by_role: actorRole,
        returned_for_review_at: nowIso,
        returned_for_review_reason: cleanReason || undefined,
        updated_at: nowIso,
      };
      this.saveLocalStore();
    }

    const updated =
      (await this.getMagazineQuoteById(id)) || {
        ...existing,
        status: 'pending_review',
        needs_higher_review: true,
        returned_for_review_by: actorName,
        returned_for_review_by_id: callerInfo.id || null,
        returned_for_review_by_role: actorRole,
        returned_for_review_at: nowIso,
        returned_for_review_reason: cleanReason || undefined,
        updated_at: nowIso,
      };

    const bookLabel = existing.book_title || existing.quote_source || 'غير محدد';
    this.addLog({
      action_type: 'magazine_quote_updated',
      actor_id: callerInfo.id,
      actor_name: actorName,
      actor_role: actorRole,
      target_type: 'magazine',
      target_id: id,
      target_title: existing.book_title || existing.issue_title || 'اقتباس مجلة الفيصل',
      details: {
        book_title: bookLabel,
        summary: `تم إرجاع اقتباس مجلة الفيصل المعتمد (#${id}) المرسل من "${existing.submitted_by_name}" إلى المراجعة العليا بواسطة (${actorName})${cleanReason ? ` — السبب: ${cleanReason}` : ''}.`,
        extra: {
          quote_id: id,
          status: 'pending_review',
          needs_higher_review: true,
          returned_for_review_reason: cleanReason || undefined,
          submitted_by_name: existing.submitted_by_name,
          book_title: bookLabel,
        },
      },
    }).catch(() => {});

    return updated;
  }

  async resubmitRejectedMagazineQuote(
    id: number,
    userId: number,
    data: {
      quote_text: string;
      book_title: string;
      page_number: string;
      quote_category: string;
      class_grade: string;
      class_section: string;
      submitted_by_name?: string;
    }
  ): Promise<{ success: boolean; status?: number; error?: string; quote?: DBMagazineQuote }> {
    await this.init();
    const existing = await this.getMagazineQuoteById(id);
    if (!existing) {
      return { success: false, status: 404, error: 'لم يتم العثور على الاقتباس المطلوب.' };
    }
    if (Number(existing.submitted_by_user_id) !== Number(userId)) {
      return { success: false, status: 403, error: 'غير مصرح: لا يمكنك تعديل اقتباس مستخدم آخر.' };
    }
    if (existing.status !== 'rejected') {
      return { success: false, status: 400, error: 'يمكن تعديل وإعادة إرسال الاقتباسات المرفوضة فقط.' };
    }
    if (!existing.allow_resubmit) {
      return { success: false, status: 403, error: 'عذراً، هذا الاقتباس غير متاح للتعديل بقرار المراجع.' };
    }

    const nowIso = new Date().toISOString();
    const nextRevision = (existing.revision_count || 0) + 1;
    const composedGrade = `الفصل ${data.class_grade} - شعبة ${data.class_section}`;
    const cleanName = data.submitted_by_name?.trim() || existing.submitted_by_name;

    if (this.dbType === 'mysql' && this.pool) {
      await this.pool.query(
        `UPDATE magazine_quotes
         SET quote_text = ?, book_title = ?, quote_source = ?, page_number = ?, quote_category = ?,
             class_grade = ?, class_section = ?, submitted_by_grade = ?, submitted_by_name = ?,
             status = 'pending_review', revision_count = ?, last_resubmitted_at = ?,
             allow_resubmit = 0, deleted_by_student = 0, deleted_by_student_at = NULL
         WHERE id = ? AND submitted_by_user_id = ?`,
        [
          data.quote_text,
          data.book_title,
          data.book_title,
          data.page_number,
          data.quote_category,
          data.class_grade,
          data.class_section,
          composedGrade,
          cleanName,
          nextRevision,
          nowIso,
          id,
          userId,
        ]
      );
    } else {
      const idx = this.localMagazineQuotes.findIndex((q) => q.id === id);
      if (idx === -1) return { success: false, status: 404, error: 'لم يتم العثور على الاقتباس.' };
      this.localMagazineQuotes[idx] = {
        ...this.localMagazineQuotes[idx],
        quote_text: data.quote_text,
        book_title: data.book_title,
        quote_source: data.book_title,
        page_number: data.page_number,
        quote_category: data.quote_category,
        class_grade: data.class_grade,
        class_section: data.class_section,
        submitted_by_grade: composedGrade,
        submitted_by_name: cleanName,
        status: 'pending_review',
        revision_count: nextRevision,
        last_resubmitted_at: nowIso,
        allow_resubmit: false,
        deleted_by_student: false,
        deleted_by_student_at: undefined,
        updated_at: nowIso,
      };
      this.saveLocalStore();
    }

    const updated = await this.getMagazineQuoteById(id);
    this.addLog({
      action_type: 'magazine_quote_updated',
      actor_id: userId,
      actor_name: cleanName,
      actor_role: (existing.submitted_by_role as DBLog['actor_role']) || 'student',
      target_type: 'magazine',
      target_id: id,
      target_title: data.book_title,
      details: {
        book_title: data.book_title,
        summary: `قام الطالب (${cleanName}) بتعديل وإعادة إرسال الاقتباس المرفوض (#${id}) للمراجعة مجدداً (عدد مرات التعديل: ${nextRevision}).`,
        extra: {
          quote_id: id,
          status: 'pending_review',
          revision_count: nextRevision,
          resubmitted: true,
        },
      },
    }).catch(() => {});

    return { success: true, quote: updated || undefined };
  }

  async softDeleteRejectedQuoteByStudent(
    id: number,
    userId: number
  ): Promise<{ success: boolean; status?: number; error?: string }> {
    await this.init();
    const existing = await this.getMagazineQuoteById(id);
    if (!existing) {
      return { success: false, status: 404, error: 'لم يتم العثور على الاقتباس المطلوب.' };
    }
    if (Number(existing.submitted_by_user_id) !== Number(userId)) {
      return { success: false, status: 403, error: 'غير مصرح: لا يمكنك حذف اقتباس مستخدم آخر.' };
    }
    if (existing.status !== 'rejected') {
      return { success: false, status: 400, error: 'يمكن للطالب حذف الاقتباسات المرفوضة فقط.' };
    }

    const nowIso = new Date().toISOString();
    if (this.dbType === 'mysql' && this.pool) {
      await this.pool.query(
        'UPDATE magazine_quotes SET deleted_by_student = 1, deleted_by_student_at = ? WHERE id = ? AND submitted_by_user_id = ?',
        [nowIso, id, userId]
      );
    } else {
      const idx = this.localMagazineQuotes.findIndex((q) => q.id === id);
      if (idx === -1) return { success: false, status: 404, error: 'لم يتم العثور على الاقتباس.' };
      this.localMagazineQuotes[idx] = {
        ...this.localMagazineQuotes[idx],
        deleted_by_student: true,
        deleted_by_student_at: nowIso,
        updated_at: nowIso,
      };
      this.saveLocalStore();
    }

    this.addLog({
      action_type: 'magazine_quote_updated',
      actor_id: userId,
      actor_name: existing.submitted_by_name,
      actor_role: (existing.submitted_by_role as DBLog['actor_role']) || 'student',
      target_type: 'magazine',
      target_id: id,
      target_title: existing.book_title || 'اقتباس مرفوض',
      details: {
        summary: `حذف الطالب (${existing.submitted_by_name}) الاقتباس المرفوض (#${id}) من حسابه (تم الاحتفاظ به في سجل الاقتباسات المرفوضة لدى الإدارة).`,
        extra: {
          quote_id: id,
          deleted_by_student: true,
        },
      },
    }).catch(() => {});

    return { success: true };
  }

  async deleteMagazineQuote(
    id: number,
    callerInfo?: { id?: number; name?: string; role?: any }
  ): Promise<{ success: boolean; deleted?: DBMagazineQuote }> {
    await this.init();
    const existing = await this.getMagazineQuoteById(id);
    if (!existing) return { success: false };

    if (this.dbType === 'mysql' && this.pool) {
      await this.pool.query('DELETE FROM magazine_quotes WHERE id = ?', [id]);
    } else {
      this.localMagazineQuotes = this.localMagazineQuotes.filter((q) => q.id !== id);
      this.saveLocalStore();
    }

    if (callerInfo) {
      const actorName = callerInfo.name || 'مسؤول المكتبة';
      this.addLog({
        action_type: 'magazine_quote_deleted',
        actor_id: callerInfo.id,
        actor_name: actorName,
        actor_role: callerInfo.role || 'manager',
        target_type: 'magazine',
        target_id: existing.id,
        target_title: existing.issue_title || existing.book_title || 'اقتباس مجلة الفيصل',
        details: {
          summary: `تم حذف اقتباس مجلة الفيصل (#${existing.id}) نهائياً المرسل من "${existing.submitted_by_name}" بواسطة (${actorName}).`,
          extra: {
            quote_id: existing.id,
            submitted_by_name: existing.submitted_by_name,
          },
        },
      }).catch(() => {});
    }

    return { success: true, deleted: existing };
  }
}

export const db = new DatabaseManager();
