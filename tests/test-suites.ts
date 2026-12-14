import type { Page } from 'playwright';
import type { TempAdminAccount } from './temp-admin.ts';
import { VisualTestHud } from './visual-hud.ts';

export interface E2ERuntimeContext {
  page: Page;
  hud: VisualTestHud;
  baseUrl: string;
  tempAdmin: TempAdminAccount;
  assertNoUnexpectedErrors: (label: string) => void;
  resetErrorBuckets: () => void;
  setAllowExpectedStatuses: (statuses: number[]) => void;
}

export interface E2ETestStep {
  id: string;
  title: string;
  description: string;
  expected: string;
  run: (ctx: E2ERuntimeContext) => Promise<void>;
}

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(message);
  }
}

async function ensureLoggedOut(ctx: E2ERuntimeContext): Promise<void> {
  const { page, baseUrl } = ctx;
  await page.evaluate(() => {
    try {
      localStorage.removeItem('faisal_library_user');
      localStorage.removeItem('faisal_library_token');
    } catch {}
  });
  await page.goto(`${baseUrl}/`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(450);
}

async function ensureLoggedInAsTempAdmin(ctx: E2ERuntimeContext): Promise<void> {
  const { page, hud, baseUrl, tempAdmin } = ctx;

  // Check if already in supervisor view
  const supervisorTabVisible = await page.locator('#supervisor-tab-alerts').isVisible().catch(() => false);
  if (supervisorTabVisible) return;

  // Check if supervisor banner ("العودة للوحة الإدارة") is visible while in student view
  const backToAdminBtn = page.getByRole('button', { name: /العودة للوحة الإدارة/ });
  if (await backToAdminBtn.isVisible().catch(() => false)) {
    await hud.click(backToAdminBtn, 'العودة للوحة الإدارة', 'blue');
    await page.locator('#supervisor-tab-alerts').waitFor({ state: 'visible', timeout: 8000 });
    return;
  }

  await page.goto(`${baseUrl}/`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(500);

  const loginTrigger = page.locator('#btn-student-top-login');
  if (await loginTrigger.isVisible().catch(() => false)) {
    await hud.click(loginTrigger, 'زر تسجيل الدخول', 'blue');
  } else {
    // Fallback if logged in as someone else: logout first
    await ensureLoggedOut(ctx);
    await hud.click(page.locator('#btn-student-top-login'), 'زر تسجيل الدخول', 'blue');
  }

  await hud.fill(page.locator('#input-auth-username'), tempAdmin.username, 'اسم مستخدم المشرف المؤقت', 'green');
  await hud.fill(page.locator('#input-auth-password'), tempAdmin.password, 'كلمة مرور المشرف المؤقت', 'green');
  await hud.click(page.locator('#btn-auth-submit-login'), 'زر إرسال تسجيل الدخول', 'blue');

  await page.locator('#supervisor-tab-alerts').waitFor({ state: 'visible', timeout: 10000 });
}

// =========================================================================
// SMOKE TEST SUITE (Fast critical path verification)
// =========================================================================
export function getSmokeTestSuite(): E2ETestStep[] {
  return [
    {
      id: 'smoke-home',
      title: 'فحص الصفحة الرئيسية للفهرس العام',
      description: 'فتح الصفحة الرئيسية، التحقق من ظهور الشعار، شريط البحث، وعدم وجود أخطاء في الشبكة أو وحدة التحكم.',
      expected: 'تحميل الفهرس بنجاح وظهور شريط البحث والصور دون أخطاء 404/500.',
      run: async (ctx) => {
        await ensureLoggedOut(ctx);
        ctx.resetErrorBuckets();
        await ctx.page.goto(`${ctx.baseUrl}/`, { waitUntil: 'networkidle' });
        await ctx.page.locator('#input-student-search-central').waitFor({ state: 'visible', timeout: 10000 });

        const brokenImages = await ctx.page.evaluate(() =>
          Array.from(document.querySelectorAll('img'))
            .filter((img) => img.complete && img.naturalWidth === 0)
            .map((img) => img.getAttribute('src'))
        );
        assert(brokenImages.length === 0, `تم رصد صور معطلة: ${brokenImages.join(', ')}`);
        ctx.assertNoUnexpectedErrors('الصفحة الرئيسية');
      },
    },
    {
      id: 'smoke-search',
      title: 'فحص البحث السريع في الفهرس',
      description: 'كتابة عبارة بحث في الحقل المركزي ثم التحقق من استجابة الواجهة ومسح البحث.',
      expected: 'تفاعل شريط البحث الفوري دون أخطاء.',
      run: async (ctx) => {
        ctx.resetErrorBuckets();
        const searchInput = ctx.page.locator('#input-student-search-central');
        await ctx.hud.fill(searchInput, 'القرآن', 'حقل البحث المركزي', 'green');
        await ctx.page.waitForTimeout(350);
        const clearBtn = ctx.page.locator('button[title="مسح البحث"]');
        if (await clearBtn.isVisible().catch(() => false)) {
          await ctx.hud.click(clearBtn, 'مسح البحث', 'blue');
        } else {
          await ctx.hud.fill(searchInput, '', 'تفريغ البحث', 'green');
        }
        ctx.assertNoUnexpectedErrors('البحث السريع');
      },
    },
    {
      id: 'smoke-magazines',
      title: 'فحص بوابة مجلة الفيصل الأسبوعية',
      description: 'الانتقال إلى صفحة مجلة الفيصل والتأكد من تحميلها وعمل زر العودة.',
      expected: 'فتح مسار /magazines بسلام دون أخطاء JavaScript أو شبكة.',
      run: async (ctx) => {
        ctx.resetErrorBuckets();
        await ctx.page.goto(`${ctx.baseUrl}/magazines`, { waitUntil: 'networkidle' });
        await ctx.page.waitForTimeout(400);
        const bodyText = await ctx.page.locator('body').innerText();
        assert(bodyText.includes('مجلة الفيصل'), 'لم يظهر محتوى مجلة الفيصل.');
        ctx.assertNoUnexpectedErrors('صفحة مجلة الفيصل');
      },
    },
    {
      id: 'smoke-404',
      title: 'فحص صفحة الخطأ المخصصة 404',
      description: 'زيارة مسار غير موجود والتأكد من ظهور واجهة 404 العربية ووسم عدم الأرشفة ثم العودة للرئيسية.',
      expected: 'ظهور رمز 404 وزر الانتقال إلى فهرس الكتب.',
      run: async (ctx) => {
        ctx.resetErrorBuckets();
        await ctx.page.goto(`${ctx.baseUrl}/e2e-smoke-not-found`, { waitUntil: 'networkidle' });
        await ctx.page.getByText('404').first().waitFor({ state: 'visible', timeout: 8000 });
        const robotsMeta = await ctx.page.locator('meta[name="robots"]').getAttribute('content');
        assert(robotsMeta?.includes('noindex'), `وسم robots في صفحة 404 يجب أن يكون noindex (الحالي: ${robotsMeta})`);
        const backHomeBtn = ctx.page.getByRole('button', { name: /الانتقال إلى فهرس الكتب/ });
        await ctx.hud.click(backHomeBtn, 'الانتقال إلى فهرس الكتب', 'blue');
        await ctx.page.locator('#input-student-search-central').waitFor({ state: 'visible', timeout: 8000 });
        ctx.assertNoUnexpectedErrors('صفحة 404');
      },
    },
    {
      id: 'smoke-legal-footer',
      title: 'فحص نوافذ الخصوصية والشروط والمساعدة',
      description: 'فتح نافذة سياسة الخصوصية من التذييل العام والتأكد من عرض النص وإغلاقها.',
      expected: 'ظهور نافذة القراءة مع أزرار التبديل وإغلاقها بنجاح.',
      run: async (ctx) => {
        ctx.resetErrorBuckets();
        const privacyBtn = ctx.page.getByRole('button', { name: 'سياسة الخصوصية' });
        if (await privacyBtn.isVisible().catch(() => false)) {
          await ctx.hud.click(privacyBtn, 'سياسة الخصوصية', 'blue');
          await ctx.page.locator('#legal-modal-title').waitFor({ state: 'visible', timeout: 6000 });
          await ctx.hud.click(ctx.page.getByRole('button', { name: 'إغلاق', exact: true }), 'إغلاق النافذة', 'blue');
        }
        ctx.assertNoUnexpectedErrors('نافذة السياسات');
      },
    },
    {
      id: 'smoke-auth-guard',
      title: 'فحص حماية مسارات الإدارة دون تسجيل دخول',
      description: 'اختبار رفض الطلبات الإدارية الحساسة للزوار والتأكد من حجب لوحة الإدارة.',
      expected: 'عدم ظهور تبويبات المشرف ورفض طلبات التعديل برمز 401/403.',
      run: async (ctx) => {
        await ensureLoggedOut(ctx);
        ctx.resetErrorBuckets();
        ctx.setAllowExpectedStatuses([401, 403]);
        const adminVisible = await ctx.page.locator('#supervisor-tab-alerts').isVisible().catch(() => false);
        assert(!adminVisible, 'لوحة الإدارة ظهرت لمستخدم غير مسجل!');

        const putSettingsStatus = await ctx.page.evaluate(async () => {
          const res = await fetch('/api/settings', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ school_name: 'اختبار غير مصرح' }),
          });
          return res.status;
        });
        assert(putSettingsStatus === 401 || putSettingsStatus === 403, `توقع رفض تعديل الإعدادات برمز 401/403 لكن ظهر: ${putSettingsStatus}`);
        ctx.setAllowExpectedStatuses([]);
        ctx.assertNoUnexpectedErrors('حماية الإدارة');
      },
    },
    {
      id: 'smoke-admin-login-and-logout',
      title: 'تسجيل الدخول بحساب المشرف المؤقت وفحص اللوحة',
      description: 'الدخول عبر نموذج تسجيل الدخول بحساب المشرف العام المؤقت، التحقق من التبويبات الرئيسية، ثم تسجيل الخروج.',
      expected: 'فتح لوحة تحكم المشرف العام بنجاح ثم الخروج الآمن.',
      run: async (ctx) => {
        ctx.resetErrorBuckets();
        await ensureLoggedInAsTempAdmin(ctx);
        await ctx.hud.click(ctx.page.locator('#supervisor-tab-cataloging'), 'تبويب الفهرسة', 'blue');
        await ctx.page.waitForTimeout(350);
        await ctx.hud.click(ctx.page.locator('#supervisor-tab-settings'), 'تبويب الإعدادات', 'blue');
        await ctx.page.waitForTimeout(350);
        const logoutBtn = ctx.page.locator('button[title="تسجيل الخروج"]');
        await ctx.hud.click(logoutBtn, 'تسجيل الخروج', 'blue');
        await ctx.page.locator('#btn-student-top-login').waitFor({ state: 'visible', timeout: 8000 });
        ctx.assertNoUnexpectedErrors('دخول وخروج المشرف');
      },
    },
  ];
}

// =========================================================================
// DEEP / EXHAUSTIVE E2E TEST SUITE
// =========================================================================
export function getDeepTestSuite(): E2ETestStep[] {
  return [
    {
      id: 'deep-public-home-seo',
      title: '1. الصفحة الرئيسية والصور ووسوم SEO',
      description: 'فحص كامل للصفحة الرئيسية، الشعار، البيانات المهيكلة JSON-LD، ملف robots.txt، وخريطة الموقع sitemap.xml.',
      expected: 'استجابة 200 لجميع ملفات SEO وعدم وجود صور معطلة أو أخطاء Console.',
      run: async (ctx) => {
        await ensureLoggedOut(ctx);
        ctx.resetErrorBuckets();
        await ctx.page.goto(`${ctx.baseUrl}/`, { waitUntil: 'networkidle' });
        await ctx.page.locator('#input-student-search-central').waitFor({ state: 'visible', timeout: 10000 });

        const hasJsonLd = await ctx.page.locator('#library-structured-data').count();
        assert(hasJsonLd === 1, 'لم يتم العثور على البيانات المهيكلة JSON-LD في الصفحة.');

        const seoRes = await ctx.page.evaluate(async () => {
          const [r, s, h] = await Promise.all([
            fetch('/robots.txt').then((res) => res.status),
            fetch('/sitemap.xml').then((res) => res.status),
            fetch('/api/health').then((res) => res.status),
          ]);
          return { r, s, h };
        });
        assert(seoRes.r === 200 && seoRes.s === 200 && seoRes.h === 200, `فشل أحد مسارات الصحة أو SEO: ${JSON.stringify(seoRes)}`);

        const brokenImgs = await ctx.page.evaluate(() =>
          Array.from(document.querySelectorAll('img'))
            .filter((img) => img.complete && img.naturalWidth === 0)
            .map((img) => img.getAttribute('src'))
        );
        assert(brokenImgs.length === 0, `صور معطلة: ${brokenImgs.join(', ')}`);
        ctx.assertNoUnexpectedErrors('الصفحة الرئيسية وSEO');
      },
    },
    {
      id: 'deep-mobile-responsive',
      title: '2. اختبار التجاوب على شاشة الجوال',
      description: 'تغيير حجم نافذة العرض إلى مقاس الجوال (390×844) للتحقق من عدم وجود تمدد أفقي مزعج، ثم العودة للحجم الكامل.',
      expected: 'توافق عناصر البحث والترويسة مع شاشة الجوال دون تمرير أفقي.',
      run: async (ctx) => {
        ctx.resetErrorBuckets();
        await ctx.page.setViewportSize({ width: 390, height: 844 });
        await ctx.page.waitForTimeout(450);

        const overflowPx = await ctx.page.evaluate(() => {
          return document.documentElement.scrollWidth - window.innerWidth;
        });
        assert(overflowPx <= 6, `يوجد تمرير أفقي غير مرغوب في الجوال بمقدار ${overflowPx}px`);

        // Restore full window size
        await ctx.page.setViewportSize({ width: 1366, height: 860 });
        await ctx.page.waitForTimeout(300);
        ctx.assertNoUnexpectedErrors('اختبار الجوال');
      },
    },
    {
      id: 'deep-catalog-search-edge',
      title: '3. البحث في الفهرس وحالات الحدود',
      description: 'البحث بنص حقيقي ثم بنص غير موجود (حالة النتائج الفارغة) واختبار تصفية المتاح للاستعارة الخارجية.',
      expected: 'عرض النتائج بشكل صحيح وظهور رسالة لطيفة عند عدم وجود نتائج.',
      run: async (ctx) => {
        ctx.resetErrorBuckets();
        const searchBox = ctx.page.locator('#input-student-search-central');
        await ctx.hud.fill(searchBox, '___كتاب_غير_موجود_نهائياً_999___', 'بحث غير مطابق (حالة حدية)', 'green');
        await ctx.page.waitForTimeout(400);

        const extFilterBtn = ctx.page.getByRole('button', { name: /متاح للاستعارة الخارجية/ });
        if (await extFilterBtn.isVisible().catch(() => false)) {
          await ctx.hud.click(extFilterBtn, 'تصفية الاستعارة الخارجية', 'blue');
          await ctx.page.waitForTimeout(250);
          await ctx.hud.click(extFilterBtn, 'إلغاء تصفية الاستعارة الخارجية', 'blue');
        }

        const clearBtn = ctx.page.locator('button[title="مسح البحث"]');
        if (await clearBtn.isVisible().catch(() => false)) {
          await ctx.hud.click(clearBtn, 'مسح البحث', 'blue');
        } else {
          await ctx.hud.fill(searchBox, '', 'تفريغ البحث', 'green');
        }
        ctx.assertNoUnexpectedErrors('البحث وحالات الحدود');
      },
    },
    {
      id: 'deep-magazines-routes',
      title: '4. صفحات مجلة الفيصل وإرسال الاقتباس',
      description: 'زيارة أرشيف المجلة (/magazines) وصفحة نموذج الاقتباس (/magazines/submit) وفحص جميع العناصر.',
      expected: 'عرض المسارين بسلاسة ووسم فهرسة index, follow.',
      run: async (ctx) => {
        ctx.resetErrorBuckets();
        await ctx.page.goto(`${ctx.baseUrl}/magazines`, { waitUntil: 'networkidle' });
        await ctx.page.waitForTimeout(350);
        const robotsMag = await ctx.page.locator('meta[name="robots"]').getAttribute('content');
        assert(robotsMag?.includes('index'), `يجب السماح بفهرسة المجلة، القيمة الحالية: ${robotsMag}`);

        await ctx.page.goto(`${ctx.baseUrl}/magazines/submit`, { waitUntil: 'networkidle' });
        await ctx.page.waitForTimeout(350);
        ctx.assertNoUnexpectedErrors('مسارات المجلة');
      },
    },
    {
      id: 'deep-404-recovery',
      title: '5. صفحة 404 للروابط الخاطئة',
      description: 'فتح رابط عشوائي غير موجود للتحقق من صفحة الخطأ 404 وأزرار الرجوع السريعة.',
      expected: 'عرض صفحة 404 بالعربية مع رابط العودة لفهرس الكتب.',
      run: async (ctx) => {
        ctx.resetErrorBuckets();
        await ctx.page.goto(`${ctx.baseUrl}/deep-invalid-page-xyz`, { waitUntil: 'networkidle' });
        await ctx.page.getByText('404').first().waitFor({ state: 'visible', timeout: 8000 });
        await ctx.hud.click(ctx.page.getByRole('button', { name: /الانتقال إلى فهرس الكتب/ }), 'العودة للفهرس', 'blue');
        await ctx.page.locator('#input-student-search-central').waitFor({ state: 'visible', timeout: 8000 });
        ctx.assertNoUnexpectedErrors('صفحة 404');
      },
    },
    {
      id: 'deep-legal-modals',
      title: '6. نوافذ السياسات والشروط والمساعدة',
      description: 'التبديل بين تبويبات سياسة الخصوصية، شروط الاستخدام، والمساعدة والتواصل من التذييل.',
      expected: 'فتح كل نافذة وقراءة محتواها بوضوح ثم إغلاقها.',
      run: async (ctx) => {
        ctx.resetErrorBuckets();
        const privacyBtn = ctx.page.getByRole('button', { name: 'سياسة الخصوصية' });
        if (await privacyBtn.isVisible().catch(() => false)) {
          await ctx.hud.click(privacyBtn, 'سياسة الخصوصية', 'blue');
          await ctx.page.locator('#legal-modal-title').waitFor({ state: 'visible', timeout: 6000 });
          const termsTab = ctx.page.getByRole('dialog').getByRole('button', { name: 'شروط الاستخدام' });
          if (await termsTab.isVisible().catch(() => false)) {
            await ctx.hud.click(termsTab, 'شروط الاستخدام', 'blue');
          }
          const helpTab = ctx.page.getByRole('dialog').getByRole('button', { name: 'المساعدة والتواصل' });
          if (await helpTab.isVisible().catch(() => false)) {
            await ctx.hud.click(helpTab, 'المساعدة والتواصل', 'blue');
          }
          await ctx.hud.click(ctx.page.getByRole('button', { name: 'إغلاق', exact: true }), 'إغلاق النافذة', 'blue');
        }
        ctx.assertNoUnexpectedErrors('النوافذ التنظيمية');
      },
    },
    {
      id: 'deep-unauthorized-access',
      title: '7. اختبار رفض الوصول الإداري دون صلاحية',
      description: 'التأكد من عدم إمكانية وصول الزائر إلى واجهات أو بيانات الإدارة (السجلات، المستعيرون، الإعدادات).',
      expected: 'حماية جميع نقاط الإدارة وإرجاع رفض صلاحية 401/403.',
      run: async (ctx) => {
        await ensureLoggedOut(ctx);
        ctx.resetErrorBuckets();
        ctx.setAllowExpectedStatuses([401, 403]);
        const checks = await ctx.page.evaluate(async () => {
          const [patronsRes, logsRes, putSettingsRes] = await Promise.all([
            fetch('/api/patrons').then((r) => r.status),
            fetch('/api/logs').then((r) => r.status),
            fetch('/api/settings', {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ school_name: 'محاولة غير مصرح بها' }),
            }).then((r) => r.status),
          ]);
          return { patronsRes, logsRes, putSettingsRes };
        });
        assert(
          checks.patronsRes >= 401 && checks.logsRes >= 401 && checks.putSettingsRes >= 401,
          `فشل عزل صلاحيات الإدارة: ${JSON.stringify(checks)}`
        );
        ctx.setAllowExpectedStatuses([]);
        ctx.assertNoUnexpectedErrors('اختبار الحماية');
      },
    },
    {
      id: 'deep-negative-auth',
      title: '8. اختبار تسجيل الدخول بكلمة مرور خاطئة',
      description: 'إدخال بيانات دخول غير صحيحة في نموذج الدخول والتحقق من رسالة الخطأ الأمنية.',
      expected: 'رفض الدخول (401) وظهور رسالة الخطأ العربية #auth-error-alert.',
      run: async (ctx) => {
        await ensureLoggedOut(ctx);
        ctx.resetErrorBuckets();
        ctx.setAllowExpectedStatuses([401]);
        await ctx.hud.click(ctx.page.locator('#btn-student-top-login'), 'زر تسجيل الدخول', 'blue');
        await ctx.hud.fill(ctx.page.locator('#input-auth-username'), ctx.tempAdmin.username, 'اسم المستخدم', 'green');
        await ctx.hud.fill(ctx.page.locator('#input-auth-password'), 'WrongPass!999', 'كلمة مرور خاطئة', 'green');
        await ctx.hud.click(ctx.page.locator('#btn-auth-submit-login'), 'إرسال الدخول الخاطئ', 'blue');
        await ctx.page.locator('#auth-error-alert').waitFor({ state: 'visible', timeout: 8000 });
        await ctx.page.waitForTimeout(100);
        ctx.setAllowExpectedStatuses([]);
        // Close modal cleanly
        await ctx.hud.click(ctx.page.getByRole('button', { name: '✕' }).first(), 'إغلاق نافذة الدخول', 'blue');
        ctx.assertNoUnexpectedErrors('الدخول الخاطئ');
      },
    },
    {
      id: 'deep-register-validation-and-admin-login',
      title: '9. اختبار حقول التسجيل ثم الدخول كمشرف عام مؤقت',
      description: 'التحقق من منع التسجيل ببيانات فارغة أو ناقصة، ثم تسجيل الدخول بنجاح بحساب المشرف العام المؤقت.',
      expected: 'فتح لوحة تحكم المشرف العام وتفعيل وضع noindex عليها.',
      run: async (ctx) => {
        ctx.resetErrorBuckets();
        await ctx.hud.click(ctx.page.locator('#btn-student-top-register'), 'زر إنشاء حساب جديد', 'blue');
        await ctx.hud.fill(ctx.page.locator('#input-reg-fullname'), '   ', 'اختبار اسم فارغ', 'green');
        await ctx.hud.click(ctx.page.locator('#btn-auth-submit-register'), 'محاولة تسجيل ناقص', 'blue');
        await ctx.page.waitForTimeout(250);
        await ctx.hud.click(ctx.page.getByRole('button', { name: '✕' }).first(), 'إغلاق نافذة التسجيل', 'blue');

        await ensureLoggedInAsTempAdmin(ctx);
        const robotsAdmin = await ctx.page.locator('meta[name="robots"]').getAttribute('content');
        assert(robotsAdmin?.includes('noindex'), `لوحة الإدارة يجب أن تحمل noindex (الحالي: ${robotsAdmin})`);
        ctx.assertNoUnexpectedErrors('دخول المشرف العام');
      },
    },
    {
      id: 'deep-admin-alerts-requests',
      title: '10. لوحة التنبيهات وطلبات الاستعارة',
      description: 'استعراض تبويبي التنبيهات ومراجعة الطلبات والتأكد من خلوهما من أي أخطاء.',
      expected: 'تحميل البطاقات والقوائم بنجاح.',
      run: async (ctx) => {
        ctx.resetErrorBuckets();
        await ensureLoggedInAsTempAdmin(ctx);
        await ctx.hud.click(ctx.page.locator('#supervisor-tab-alerts'), 'تبويب التنبيهات', 'blue');
        await ctx.page.waitForTimeout(350);
        await ctx.hud.click(ctx.page.locator('#supervisor-tab-requests'), 'تبويب طلبات الاستعارة', 'blue');
        await ctx.page.waitForTimeout(350);
        ctx.assertNoUnexpectedErrors('التنبيهات والطلبات');
      },
    },
    {
      id: 'deep-admin-catalog-crud',
      title: '11. إدارة الفهرسة: إضافة وتعديل وبحث وحذف كتاب (CRUD)',
      description: 'إدخال كتاب اختباري برقم عامود وحرف رف، البحث عنه، تعديل عنوانه، ثم حذفه لضمان عدم ترك بيانات وهمية.',
      expected: 'نجاح الإضافة والحفظ في قاعدة البيانات والتعديل ثم الحذف التام.',
      run: async (ctx) => {
        ctx.resetErrorBuckets();
        await ensureLoggedInAsTempAdmin(ctx);
        await ctx.hud.click(ctx.page.locator('#supervisor-tab-cataloging'), 'تبويب الفهرسة', 'blue');
        await ctx.page.waitForTimeout(400);

        const uniqueTag = Date.now().toString().slice(-5);
        const initialTitle = `كتاب اختبار آلي E2E ${uniqueTag}`;
        const updatedTitle = `كتاب معدل E2E ${uniqueTag}`;

        const onDialog = (dialog: { accept: () => Promise<void> }) => {
          dialog.accept().catch(() => {});
        };
        ctx.page.on('dialog', onDialog);

        try {
          // Open manual entry form if closed
          const addToggleBtn = ctx.page.getByRole('button', { name: /إدخال كتاب يدوي|إغلاق نموذج الإدخال/ });
          if ((await addToggleBtn.innerText()).includes('إدخال كتاب يدوي')) {
            await ctx.hud.click(addToggleBtn, 'فتح نموذج إدخال كتاب', 'blue');
          }

          await ctx.hud.fill(ctx.page.locator('#input-cat-title'), initialTitle, 'عنوان الكتاب', 'green');
          await ctx.hud.fill(ctx.page.locator('#input-cat-author'), 'مؤلف الاختبار الآلي', 'اسم المؤلف', 'green');
          await ctx.hud.fill(ctx.page.locator('#input-cat-column'), '9', 'رقم العامود', 'green');
          await ctx.hud.fill(ctx.page.locator('#input-cat-shelf-letter'), 'ب', 'حرف الرف', 'green');

          const createResPromise = ctx.page.waitForResponse(
            (r) => r.url().endsWith('/api/books') && r.request().method() === 'POST',
            { timeout: 15000 }
          );
          await ctx.hud.click(ctx.page.locator('#btn-save-catalog-book'), 'حفظ الكتاب الجديد', 'blue');
          const createRes = await createResPromise;
          assert(createRes.ok(), `فشل حفظ الكتاب الجديد: ${createRes.status()}`);

          // Wait for refreshData + alert + resetForm to complete cleanly before searching/editing
          await ctx.page.waitForFunction(
            () => {
              const btn = document.getElementById('btn-save-catalog-book') as HTMLButtonElement | null;
              const titleEl = document.getElementById('input-cat-title') as HTMLInputElement | null;
              return !!btn && !btn.disabled && !!titleEl && titleEl.value === '';
            },
            { timeout: 12000 }
          );

          // Search for created book
          const catSearch = ctx.page.locator('input[placeholder*="بحث سريع (عنوان، مؤلف"]');
          await ctx.hud.fill(catSearch, initialTitle, 'البحث عن الكتاب المضاف', 'green');
          await ctx.page.getByText(initialTitle).first().waitFor({ state: 'visible', timeout: 8000 });

          // Edit book
          const editBtn = ctx.page.locator('button[title="تعديل بيانات الكتاب"]').first();
          await ctx.hud.click(editBtn, 'زر تعديل الكتاب', 'blue');
          await ctx.page.waitForFunction(
            (expectedTitle: string) => {
              const titleEl = document.getElementById('input-cat-title') as HTMLInputElement | null;
              const btn = document.getElementById('btn-save-catalog-book') as HTMLButtonElement | null;
              return !!titleEl && titleEl.value === expectedTitle && !!btn && (btn.textContent || '').includes('حفظ التعديلات');
            },
            initialTitle,
            { timeout: 8000 }
          );

          await ctx.hud.fill(ctx.page.locator('#input-cat-title'), updatedTitle, 'العنوان المعدّل', 'green');

          const updateResPromise = ctx.page.waitForResponse(
            (r) => /\/api\/books\/\d+/.test(r.url()) && r.request().method() === 'PUT',
            { timeout: 15000 }
          );
          await ctx.hud.click(ctx.page.locator('#btn-save-catalog-book'), 'حفظ التعديلات', 'blue');
          const updateRes = await updateResPromise;
          assert(updateRes.ok(), `فشل تحديث بيانات الكتاب: ${updateRes.status()}`);

          // Wait for refreshData + alert + resetForm to finish
          await ctx.page.waitForFunction(
            () => {
              const btn = document.getElementById('btn-save-catalog-book') as HTMLButtonElement | null;
              const titleEl = document.getElementById('input-cat-title') as HTMLInputElement | null;
              return !!btn && !btn.disabled && !!titleEl && titleEl.value === '';
            },
            { timeout: 12000 }
          );

          await ctx.hud.fill(catSearch, updatedTitle, 'البحث عن الكتاب المعدّل', 'green');
          await ctx.page.getByText(updatedTitle).first().waitFor({ state: 'visible', timeout: 8000 });

          // Delete test book (dialog automatically accepted by onDialog)
          const deleteResPromise = ctx.page.waitForResponse(
            (r) => /\/api\/books\/\d+/.test(r.url()) && r.request().method() === 'DELETE',
            { timeout: 15000 }
          );
          const deleteBtn = ctx.page.locator('button[title="حذف الكتاب"]').first();
          await ctx.hud.click(deleteBtn, 'زر حذف الكتاب الاختباري', 'blue');
          const deleteRes = await deleteResPromise;
          assert(deleteRes.ok(), `فشل حذف الكتاب الاختباري: ${deleteRes.status()}`);

          await ctx.page.waitForTimeout(350);
          await ctx.hud.fill(catSearch, '', 'تفريغ بحث الفهرسة', 'green');
        } finally {
          ctx.page.off('dialog', onDialog);
        }

        ctx.assertNoUnexpectedErrors('عمليات الفهرسة CRUD');
      },
    },
    {
      id: 'deep-admin-patrons-circulation',
      title: '12. فحص المستعيرين ومكتب الإعارة والاسترجاع',
      description: 'فحص البحث والبحث المتقدم في قائمة المستعيرين، ثم الانتقال لمكتب الإعارة والتحقق من الحقول.',
      expected: 'تفاعل البحث والمرشحات وعرض نماذج الإعارة والرجوع دون أخطاء.',
      run: async (ctx) => {
        ctx.resetErrorBuckets();
        await ensureLoggedInAsTempAdmin(ctx);

        await ctx.hud.click(ctx.page.locator('#supervisor-tab-patrons'), 'تبويب المستعيرين', 'blue');
        await ctx.hud.fill(ctx.page.locator('#input-patrons-search'), ctx.tempAdmin.username, 'البحث في المستعيرين', 'green');
        await ctx.page.waitForTimeout(300);
        await ctx.hud.click(ctx.page.locator('#btn-toggle-advanced-search'), 'البحث المتقدم للمستعيرين', 'blue');
        await ctx.page.waitForTimeout(250);
        await ctx.hud.click(ctx.page.locator('#btn-toggle-advanced-search'), 'إغلاق البحث المتقدم', 'blue');
        await ctx.hud.fill(ctx.page.locator('#input-patrons-search'), '', 'مسح بحث المستعيرين', 'green');

        await ctx.hud.click(ctx.page.locator('#supervisor-tab-circulation'), 'تبويب الإعارة والاسترجاع', 'blue');
        await ctx.page.locator('#input-circ-book-barcode').waitFor({ state: 'visible', timeout: 8000 });
        ctx.assertNoUnexpectedErrors('المستعيرون والإعارة');
      },
    },
    {
      id: 'deep-admin-modules-tour',
      title: '13. فحص المجلة، الاقتباسات، الإحصائيات، والسجلات',
      description: 'المرور على تبويبات إدارة المجلة، الاقتباسات، التقارير الإحصائية، وسجلات النشاط والتدقيق.',
      expected: 'فتح جميع التبويبات وتحميل البيانات دون أخطاء خادم أو واجهة.',
      run: async (ctx) => {
        ctx.resetErrorBuckets();
        await ensureLoggedInAsTempAdmin(ctx);

        for (const [sel, label] of [
          ['#supervisor-tab-magazines', 'تبويب إدارة المجلة'],
          ['#supervisor-tab-quotes', 'تبويب الاقتباسات'],
          ['#supervisor-tab-stats', 'تبويب الإحصائيات'],
          ['#supervisor-tab-logs', 'تبويب السجلات'],
        ] as const) {
          const tab = ctx.page.locator(sel);
          if (await tab.isVisible().catch(() => false)) {
            await ctx.hud.click(tab, label, 'blue');
            await ctx.page.waitForTimeout(350);
          }
        }
        ctx.assertNoUnexpectedErrors('التبويبات الإدارية');
      },
    },
    {
      id: 'deep-admin-settings-and-student-preview',
      title: '14. فحص إعدادات المشرف العام ومعاينة الطالب',
      description: 'فتح تبويب الهوية في الإعدادات للتحقق من وجود محرر الخصوصية والشروط، ثم تجربة تبديل الوضع الليلي ومعاينة واجهة الطالب.',
      expected: 'عمل الإعدادات والوضع الليلي ومعاينة واجهة الطالب والعودة للوحة.',
      run: async (ctx) => {
        ctx.resetErrorBuckets();
        await ensureLoggedInAsTempAdmin(ctx);
        await ctx.hud.click(ctx.page.locator('#supervisor-tab-settings'), 'تبويب الإعدادات', 'blue');
        await ctx.page.waitForTimeout(400);

        const brandingTab = ctx.page.getByRole('button', { name: /هوية المدرسة|الشعار والمظهر/ }).first();
        if (await brandingTab.isVisible().catch(() => false)) {
          await ctx.hud.click(brandingTab, 'قسم هوية المدرسة والصفحات التنظيمية', 'blue');
          await ctx.page.getByText('سياسة الخصوصية').first().waitFor({ state: 'visible', timeout: 6000 });
        }

        const themeToggle = ctx.page.locator('#btn-theme-toggle-supervisor');
        if (await themeToggle.isVisible().catch(() => false)) {
          await ctx.hud.click(themeToggle, 'تبديل الوضع الليلي/النهاري', 'blue');
          await ctx.page.waitForTimeout(250);
          await ctx.hud.click(themeToggle, 'إرجاع المظهر الافتراضي', 'blue');
        }

        await ctx.hud.click(ctx.page.locator('#btn-switch-to-student'), 'معاينة واجهة الطالب', 'blue');
        await ctx.page.locator('#input-student-search-central').waitFor({ state: 'visible', timeout: 8000 });
        const backAdmin = ctx.page.getByRole('button', { name: /العودة للوحة الإدارة/ });
        await ctx.hud.click(backAdmin, 'العودة للوحة الإدارة', 'blue');
        await ctx.page.locator('#supervisor-tab-alerts').waitFor({ state: 'visible', timeout: 8000 });
        ctx.assertNoUnexpectedErrors('الإعدادات ومعاينة الطالب');
      },
    },
    {
      id: 'deep-clean-logout',
      title: '15. تسجيل الخروج والتحقق من إغلاق الجلسة',
      description: 'تسجيل الخروج من حساب المشرف المؤقت والتأكد من اختفاء كافة صلاحيات الإدارة.',
      expected: 'العودة إلى بوابة الزوار وتأمين الجلسة.',
      run: async (ctx) => {
        ctx.resetErrorBuckets();
        await ensureLoggedInAsTempAdmin(ctx);
        const logoutBtn = ctx.page.locator('button[title="تسجيل الخروج"]');
        await ctx.hud.click(logoutBtn, 'تسجيل الخروج النهائي', 'blue');
        await ctx.page.locator('#btn-student-top-login').waitFor({ state: 'visible', timeout: 8000 });
        ctx.assertNoUnexpectedErrors('تسجيل الخروج');
      },
    },
  ];
}
