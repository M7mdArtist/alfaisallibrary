-- =======================================================
-- نظام إدارة مكتبة ثانوية الفيصل
-- سكربت إنشاء قاعدة بيانات MySQL
-- =======================================================

CREATE DATABASE IF NOT EXISTS `school_library` 
CHARACTER SET utf8mb4 
COLLATE utf8mb4_unicode_ci;

USE `school_library`;

-- جدول المستخدمين (المشرفين، أمناء المكتبة، الطلاب، المعلمين)
CREATE TABLE IF NOT EXISTS `users` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `username` VARCHAR(60) NOT NULL UNIQUE,
  `password_hash` VARCHAR(255) NOT NULL,
  `full_name` VARCHAR(120) NOT NULL,
  `role` ENUM('admin', 'manager', 'librarian', 'student', 'teacher', 'search_only') NOT NULL DEFAULT 'student',
  `student_id` VARCHAR(50) NULL COMMENT 'الرقم الأكاديمي أو السجل المدني',
  `grade_section` VARCHAR(50) NULL COMMENT 'الصف والشعبة',
  `phone` VARCHAR(30) NULL,
  `email` VARCHAR(120) NULL,
  `barcode` VARCHAR(60) NULL UNIQUE,
  `max_borrow_limit` INT NOT NULL DEFAULT 3,
  `status` ENUM('active', 'suspended') NOT NULL DEFAULT 'active',
  `login_enabled` TINYINT(1) NOT NULL DEFAULT 1,
  `is_search_only` TINYINT(1) NOT NULL DEFAULT 0,
  `is_teacher` TINYINT(1) NOT NULL DEFAULT 0,
  `is_reading_group` TINYINT(1) NOT NULL DEFAULT 0,
  `avatar_url` MEDIUMTEXT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX `idx_username` (`username`),
  INDEX `idx_student_id` (`student_id`),
  INDEX `idx_barcode` (`barcode`),
  INDEX `idx_role` (`role`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- جدول تصنيفات الكتب (تصنيف ديوي العشري)
CREATE TABLE IF NOT EXISTS `categories` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `name` VARCHAR(100) NOT NULL,
  `dewey_code` VARCHAR(20) NOT NULL,
  `description` TEXT NULL,
  `color` VARCHAR(30) DEFAULT '#0284c7',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- جدول الكتب والفهرسة الببليوغرافية
CREATE TABLE IF NOT EXISTS `books` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `isbn` VARCHAR(30) NULL,
  `title` VARCHAR(255) NOT NULL,
  `author` VARCHAR(150) NOT NULL,
  `publisher` VARCHAR(150) NULL,
  `publish_year` INT NULL,
  `category_id` INT NULL,
  `dewey_code` VARCHAR(50) NULL COMMENT 'رمز تصنيف ديوي العشري',
  `shelf_location` VARCHAR(100) NULL COMMENT 'موقع الرف والقسم',
  `total_copies` INT NOT NULL DEFAULT 1,
  `available_copies` INT NOT NULL DEFAULT 1,
  `barcode` VARCHAR(60) NOT NULL UNIQUE,
  `cover_url` TEXT NULL,
  `description` TEXT NULL,
  `pages` INT NULL,
  `language` VARCHAR(40) DEFAULT 'العربية',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX `idx_isbn` (`isbn`),
  INDEX `idx_title` (`title`),
  INDEX `idx_author` (`author`),
  INDEX `idx_barcode` (`barcode`),
  INDEX `idx_category` (`category_id`),
  CONSTRAINT `fk_book_category` FOREIGN KEY (`category_id`) REFERENCES `categories` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- جدول سجلات الإعارة وحركة الكتب
CREATE TABLE IF NOT EXISTS `borrow_records` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `book_id` INT NOT NULL,
  `user_id` INT NOT NULL,
  `borrow_date` DATE NOT NULL,
  `due_date` DATE NOT NULL,
  `return_date` DATE NULL,
  `status` ENUM('active', 'returned', 'overdue', 'renewed') NOT NULL DEFAULT 'active',
  `renewal_count` INT NOT NULL DEFAULT 0,
  `fine_amount` DECIMAL(8,2) NOT NULL DEFAULT 0.00,
  `notes` TEXT NULL,
  `processed_by` VARCHAR(60) NULL COMMENT 'اسم أمين المكتبة الذي قام بالعملية',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX `idx_borrow_status` (`status`),
  INDEX `idx_borrow_due_date` (`due_date`),
  CONSTRAINT `fk_borrow_book` FOREIGN KEY (`book_id`) REFERENCES `books` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_borrow_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- جدول حجوزات الكتب
CREATE TABLE IF NOT EXISTS `reservations` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `book_id` INT NOT NULL,
  `user_id` INT NOT NULL,
  `request_date` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `status` ENUM('pending', 'ready', 'completed', 'cancelled') NOT NULL DEFAULT 'pending',
  `notes` TEXT NULL,
  CONSTRAINT `fk_res_book` FOREIGN KEY (`book_id`) REFERENCES `books` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_res_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- جدول طلبات الاستعارة (المقدمة من الطلاب وتراجع وتعتمد من المشرف)
CREATE TABLE IF NOT EXISTS `borrow_requests` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `book_id` INT NOT NULL,
  `user_id` INT NOT NULL,
  `request_date` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `status` ENUM('pending', 'approved', 'rejected', 'completed') NOT NULL DEFAULT 'pending',
  `notes` TEXT NULL,
  `reject_reason` TEXT NULL,
  `processed_by` VARCHAR(60) NULL,
  `processed_at` TIMESTAMP NULL,
  CONSTRAINT `fk_req_book` FOREIGN KEY (`book_id`) REFERENCES `books` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_req_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- جدول إعدادات النظام وقواعد الإعارة
CREATE TABLE IF NOT EXISTS `system_settings` (
  `setting_key` VARCHAR(60) PRIMARY KEY,
  `setting_value` TEXT NOT NULL,
  `description` VARCHAR(255) NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- جدول إصدارات مجلة الفيصل الأسبوعية
CREATE TABLE IF NOT EXISTS `magazines` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `title` VARCHAR(255) NOT NULL,
  `issue_number` VARCHAR(60) NOT NULL,
  `issue_date` DATE NOT NULL,
  `hijri_date` VARCHAR(80) NULL,
  `topic` VARCHAR(160) NULL,
  `summary` TEXT NULL,
  `file_name` VARCHAR(255) NOT NULL,
  `stored_file_name` VARCHAR(255) NOT NULL UNIQUE,
  `file_size` BIGINT NOT NULL DEFAULT 0,
  `is_featured` TINYINT(1) NOT NULL DEFAULT 0,
  `uploaded_by` VARCHAR(120) NULL,
  `uploaded_by_id` INT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX `idx_magazine_issue_date` (`issue_date`),
  INDEX `idx_magazine_featured` (`is_featured`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- جدول تتبع قراء مجلة الفيصل الأسبوعية (يُحسب كل حساب مرة واحدة فقط)
CREATE TABLE IF NOT EXISTS `magazine_reads` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `magazine_id` INT NOT NULL,
  `user_id` INT NULL,
  `visitor_key` VARCHAR(120) NULL,
  `reader_name` VARCHAR(140) NULL,
  `reader_role` VARCHAR(40) NULL,
  `reader_grade` VARCHAR(100) NULL,
  `read_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY `uq_magazine_user_read` (`magazine_id`, `user_id`),
  UNIQUE KEY `uq_magazine_visitor_read` (`magazine_id`, `visitor_key`),
  INDEX `idx_mr_magazine_id` (`magazine_id`),
  INDEX `idx_mr_user_id` (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- جدول اقتباسات مجلة الفيصل الأسبوعية
CREATE TABLE IF NOT EXISTS `magazine_quotes` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `quote_text` TEXT NOT NULL,
  `book_title` VARCHAR(220) NULL,
  `quote_source` VARCHAR(180) NULL,
  `quote_category` VARCHAR(120) NULL,
  `magazine_id` INT NULL,
  `issue_number` VARCHAR(60) NULL,
  `issue_title` VARCHAR(255) NULL,
  `page_number` VARCHAR(40) NULL,
  `submitted_by_name` VARCHAR(140) NOT NULL,
  `class_grade` VARCHAR(10) NULL,
  `class_section` VARCHAR(10) NULL,
  `submitted_by_grade` VARCHAR(100) NULL,
  `submitted_by_user_id` INT NULL,
  `submitted_by_role` VARCHAR(40) NULL,
  `image_url` VARCHAR(600) NULL,
  `reviewed_by` VARCHAR(140) NULL,
  `reviewed_by_id` INT NULL,
  `reviewed_by_role` VARCHAR(40) NULL,
  `reviewed_by_title` VARCHAR(120) NULL,
  `reviewed_at` VARCHAR(64) NULL,
  `rejection_reason` TEXT NULL,
  `allow_resubmit` TINYINT(1) NOT NULL DEFAULT 0,
  `revision_count` INT NOT NULL DEFAULT 0,
  `last_resubmitted_at` VARCHAR(64) NULL,
  `needs_higher_review` TINYINT(1) NOT NULL DEFAULT 0,
  `returned_for_review_by` VARCHAR(140) NULL,
  `returned_for_review_by_id` INT NULL,
  `returned_for_review_by_role` VARCHAR(40) NULL,
  `returned_for_review_at` VARCHAR(64) NULL,
  `returned_for_review_reason` TEXT NULL,
  `deleted_by_student` TINYINT(1) NOT NULL DEFAULT 0,
  `deleted_by_student_at` VARCHAR(64) NULL,
  `archived_by` VARCHAR(140) NULL,
  `archived_by_id` INT NULL,
  `archived_by_role` VARCHAR(40) NULL,
  `archived_at` VARCHAR(64) NULL,
  `archive_reason` TEXT NULL,
  `archive_reason_preset` VARCHAR(220) NULL,
  `archive_note` TEXT NULL,
  `status` ENUM('pending_review', 'approved', 'rejected', 'hidden') NOT NULL DEFAULT 'pending_review',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX `idx_mq_status` (`status`),
  INDEX `idx_mq_created_at` (`created_at`),
  INDEX `idx_mq_magazine_id` (`magazine_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- إدخال إعدادات النظام الافتراضية
INSERT INTO `system_settings` (`setting_key`, `setting_value`, `description`) VALUES
('school_name', 'ثانوية الفيصل', 'اسم المدرسة'),
('library_name', 'مكتبة ثانوية الفيصل', 'اسم المكتبة'),
('default_loan_days', '14', 'مدة الإعارة الافتراضية بالأيام للطلاب'),
('max_books_per_student', '3', 'الحد الأقصى للكتب المستعارة للطالب'),
('max_renewals', '2', 'الحد الأقصى لمرات تجديد الإعارة'),
('fine_per_day', '0.50', 'غرامة التأخير اليومية (ريال) - اختيارية'),
('magazines_enabled', 'true', 'تفعيل أو تعطيل قسم مجلة الفيصل الأسبوعية'),
('magazines_upload_roles', 'admin,manager', 'الرتب الإدارية المخولة برفع وإدارة إصدارات مجلة الفيصل'),
('magazines_quotes_enabled', 'true', 'تفعيل أو تعطيل ميزة تسجيل اقتباس لمجلة الفيصل'),
('magazines_quotes_manager_toggle_visible', 'true', 'إظهار خيار تفعيل/تعطيل الاقتباسات للمسؤول في خانة مجلة الفيصل'),
('magazines_quotes_require_auth', 'true', 'اشتراط إنشاء حساب أو تسجيل الدخول لإرسال اقتباس لمجلة الفيصل'),
('magazines_quotes_view_roles', 'admin,manager,librarian', 'الرتب الإدارية التي يظهر لها تبويب الاقتباسات'),
('magazines_quotes_student_visibility', 'reading_group', 'نطاق إظهار الاقتباسات المعتمدة للطلبة (none | reading_group | all)'),
('magazines_quotes_allowed_user_ids', '[]', 'معرفات الحسابات المصرح لها بعرض الاقتباسات استثنائياً'),
('magazines_quotes_blocked_user_ids', '[]', 'معرفات الحسابات المحجوبة عن عرض الاقتباسات'),
('magazines_quotes_reviewer_user_id', '', 'معرف المراجع المعيّن لاقتباسات مجلة الفيصل'),
('magazines_quotes_reviewer_title', 'مراجع الاقتباسات', 'اللقب المخصص لمراجع اقتباسات مجلة الفيصل'),
('magazines_quotes_pending_view_mode', 'reviewer_and_admin', 'سياسة رؤية الاقتباسات قيد المراجعة'),
('magazines_quotes_pending_view_user_ids', '[]', 'معرفات الحسابات المسموح لها برؤية الاقتباسات قيد المراجعة عند التخصيص'),
('magazines_quotes_allow_manager_delete', 'false', 'السماح لمسؤول المكتبة بحذف الاقتباسات نهائياً'),
('magazines_quotes_allow_manager_rereview', 'false', 'السماح لمسؤول المكتبة بمراجعة الاقتباسات المُرجَعة للمراجعة العليا'),
('magazines_quotes_archive_reasons', '["خطأ لغوي أو إملائي","خارج موضوع المجلة","اقتباس مكرر","معلومات المصدر غير مكتملة","انتهت مدة العرض أو تم نشره"]', 'قائمة أسباب الأرشفة الجاهزة للاقتباسات'),
('magazines_quotes_archive_allow_note', 'true', 'السماح بإضافة ملاحظة أو سبب آخر عند أرشفة الاقتباس'),
('reading_group_name', 'مجموعة القراءة', 'المسمى المخصص لمجموعة القراءة في الموقع'),
('borrowing_terms_pledge', 'أتعهد أنا المستعير أن أحافظ على الكتاب المعار وسلامته، وأن أعيده للمكتبة قبل انتهاء موعد الاستحقاق.', 'نص تعهد المستعير بالمحافظة على الكتاب عند الاستعارة'),
('footer_copyright_text', 'جميع الحقوق محفوظة © 2026 مكتبة ثانوية الفيصل', 'نص حقوق النشر والتذييل أسفل الموقع')
ON DUPLICATE KEY UPDATE `setting_key`=`setting_key`;

-- إدخال تصنيفات ديوي العشرية المدرسية الأساسية
INSERT INTO `categories` (`id`, `name`, `dewey_code`, `description`, `color`) VALUES
(1, 'المعارف العامة والحاسوب', '000', 'الموسوعات، علم المعلومات، البرمجة والذكاء الاصطناعي', '#0284c7'),
(2, 'الفلسفة وعلم النفس', '100', 'تطوير الذات، علم النفس السلوكي، الأخلاق', '#7c3aed'),
(3, 'العلوم الإسلامية والديانات', '200', 'القرآن الكريم، الحديث النبوي، الفقه، السيرة النبوية', '#059669'),
(4, 'العلوم الاجتماعية والتربية', '300', 'المجتمع، الاقتصاد، القانون، التعليم والمناهج', '#d97706'),
(5, 'اللغات والمعاجم', '400', 'اللغة العربية، النحو، المعاجم، اللغات الأجنبية', '#ea580c'),
(6, 'العلوم الطبيعية والرياضيات', '500', 'الفيزياء، الكيمياء، الأحياء، الفلك، الرياضيات', '#2563eb'),
(7, 'التقنية والعلوم التطبيقية', '600', 'الهندسة، الطب، الزراعة، الروبوتات والذكاء الاصطناعي', '#0d9488'),
(8, 'الفنون والرياضة', '700', 'الرسم، الخط العربي، العمارة، التربية البدنية', '#db2777'),
(9, 'الأدب والشعر والروايات', '800', 'الروايات والقصص، الشعر العربي، المسرحيات والخطب', '#dc2626'),
(10, 'التاريخ والجغرافيا والتراجم', '900', 'تاريخ المملكة والعالم، الجغرافيا، أعلام وشخصيات', '#4b5563')
ON DUPLICATE KEY UPDATE `id`=`id`;
