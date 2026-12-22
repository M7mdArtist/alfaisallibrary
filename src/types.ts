export type UserRole = 'admin' | 'manager' | 'librarian' | 'student' | 'teacher' | 'search_only';
export type UserStatus = 'active' | 'suspended';
export type LoanStatus = 'active' | 'returned' | 'overdue' | 'renewed';

export interface User {
  id: number;
  username: string;
  full_name: string;
  role: UserRole;
  student_id?: string;
  grade_section?: string;
  phone?: string;
  email?: string;
  barcode?: string;
  max_borrow_limit: number;
  status: UserStatus;
  login_enabled?: boolean;
  is_search_only?: boolean;
  is_teacher?: boolean;
  is_reading_group?: boolean;
  avatar_url?: string;
  created_at: string;
}

export interface Category {
  id: number;
  name: string;
  dewey_code?: string;
  description?: string;
  color?: string;
}

export interface Book {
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

export type LoanType = 'external' | 'internal';

export interface BorrowRecord {
  id: number;
  book_id: number;
  book_title: string;
  book_barcode: string;
  book_author?: string;
  loan_type?: LoanType;
  user_id: number;
  user_name: string;
  user_student_id?: string;
  user_phone?: string;
  user_grade?: string;
  user_role?: UserRole;
  user_is_teacher?: boolean;
  borrow_date: string;
  due_date: string;
  return_date?: string | null;
  status: LoanStatus;
  renewal_count: number;
  fine_amount: number;
  notes?: string;
  processed_by?: string;
  days_remaining?: number;
}

export interface Reservation {
  id: number;
  book_id: number;
  book_title: string;
  user_id: number;
  user_name: string;
  request_date: string;
  status: 'pending' | 'ready' | 'completed' | 'cancelled';
  notes?: string;
}

export type SavedBookListType = 'favorite' | 'read_later';

export interface SavedBookItem {
  id: number;
  user_id: number;
  book_id: number;
  list_type: SavedBookListType;
  created_at: string;
}

export interface SystemSettings {
  school_name: string;
  library_name: string;
  default_loan_days: number;
  max_books_per_student: number;
  max_renewals: number;
  fine_per_day: number;
}

export interface DashboardStats {
  total_titles: number;
  total_copies: number;
  available_copies?: number;
  active_loans: number;
  overdue_loans: number;
  total_patrons: number;
  active_students: number;
  total_categories: number;
  uncategorized_books?: number;
  mismatched_category_books?: number;
  last_recalculated_at?: string;
}

export interface LibraryRecalculationResult {
  success: boolean;
  createdCategories: number;
  mergedCategories: number;
  repairedBooks: number;
  syncedBookNames: number;
  repairedCopies: number;
  totalCategories: number;
  totalBooks: number;
  uncategorizedBooks: number;
  recalculatedAt: string;
  message?: string;
  error?: string;
}

export interface DatabaseStatus {
  db_type: 'mysql' | 'local_fallback';
  is_connected: boolean;
  host: string;
  database: string;
  message: string;
}

export type BorrowRequestStatus = 'pending' | 'approved' | 'rejected' | 'completed';

export interface BorrowRequest {
  id: number;
  book_id: number;
  book_title: string;
  book_barcode: string;
  book_author?: string;
  book_cover_url?: string;
  loan_type?: LoanType;
  requested_days?: number;
  available_copies?: number;
  total_copies?: number;
  shelf_location?: string;
  user_id: number;
  user_name: string;
  user_student_id: string;
  user_grade: string;
  user_role?: UserRole;
  user_is_teacher?: boolean;
  user_phone?: string;
  request_date: string;
  status: BorrowRequestStatus;
  notes?: string;
  reject_reason?: string;
  processed_by?: string;
  processed_at?: string;
  loan_id?: number;
  loan_status?: LoanStatus;
  loan_return_date?: string | null;
  completed_at?: string;
}

export interface SupervisorAlert {
  id: string;
  type: 'borrow_request' | 'overdue_loan' | 'low_stock' | 'patron_issue';
  severity: 'urgent' | 'warning' | 'info';
  title: string;
  message: string;
  timestamp: string;
  metadata: any;
}

export interface SupervisorAlertsResponse {
  counts: {
    total: number;
    urgent: number;
    pending_requests: number;
    overdue_loans: number;
    low_stock: number;
    suspended_patrons: number;
  };
  alerts: SupervisorAlert[];
}

export type LogActionType =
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

export interface MagazineReader {
  user_id: number;
  full_name: string;
  role: string;
  is_teacher?: boolean;
  is_reading_group?: boolean;
  grade_section?: string;
  avatar_url?: string;
  read_at: string;
}

export interface MagazineIssue {
  id: number;
  title: string;
  issue_number: string;
  issue_date: string;
  hijri_date?: string;
  topic?: string;
  summary?: string;
  file_name: string;
  file_size: number;
  is_featured?: boolean;
  uploaded_by?: string;
  uploaded_by_id?: number;
  read_count?: number;
  account_readers_count?: number;
  guest_readers_count?: number;
  readers?: MagazineReader[];
  created_at: string;
  updated_at?: string;
}

export type MagazineQuoteStatus = 'pending_review' | 'approved' | 'rejected' | 'hidden';

export interface MagazineQuotesWorkflowConfig {
  reviewerUserId: number | null;
  reviewerName?: string;
  reviewerRole?: string;
  reviewerTitle: string;
  pendingViewMode: 'reviewer_and_admin' | 'managers_and_reviewer' | 'custom';
  pendingViewUserIds: number[];
  allowManagerDelete: boolean;
  allowManagerRereview: boolean;
  archiveReasons: string[];
  archiveAllowNote: boolean;
}

export interface MagazineQuote {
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
  submitter_is_reading_group?: boolean;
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
  can_review_item?: boolean;
  can_return_to_review?: boolean;
  deleted_by_student?: boolean;
  deleted_by_student_at?: string;
  archived_by?: string;
  archived_by_id?: number | null;
  archived_by_role?: string;
  archived_at?: string;
  archive_reason?: string;
  archive_reason_preset?: string;
  archive_note?: string;
  status: MagazineQuoteStatus;
  created_at: string;
  updated_at?: string;
}

export interface AuditLogDetails {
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
  extra?: Record<string, any>;
}

export interface AuditLog {
  id: string;
  timestamp: string;
  action_type: LogActionType;
  actor_id?: number;
  actor_name: string;
  actor_role: UserRole | 'system';
  actor_identifier?: string;
  target_type?: 'circulation' | 'request' | 'book' | 'user' | 'category' | 'system' | 'magazine';
  target_id?: string | number;
  target_title?: string;
  details: AuditLogDetails;
}


