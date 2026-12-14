import { chromium } from 'playwright';
import { createTemporarySuperAdmin, cleanupTemporarySuperAdmin, TempAdminAccount } from './temp-admin.ts';
import { VisualTestHud, ControlInterruptError, StepSummaryItem } from './visual-hud.ts';
import { getSmokeTestSuite, getDeepTestSuite, E2ETestStep } from './test-suites.ts';

function verifyTerminalAndLocalGuard(): {
  baseUrl: string;
  mode: 'smoke' | 'deep';
  manualMode: boolean;
  headless: boolean;
} {
  const terminalSecret = (process.env.E2E_TERMINAL_SECRET || '').trim();
  if (!terminalSecret || terminalSecret.length < 16) {
    console.error('❌ رفض التشغيل: يجب تشغيل الاختبارات حصرياً من الطرفية عبر ملف ./run-tests.sh.');
    process.exit(1);
  }

  const baseUrl = (process.env.E2E_BASE_URL || 'http://127.0.0.1:3000').replace(/\/+$/, '');
  let parsed: URL;
  try {
    parsed = new URL(baseUrl);
  } catch {
    console.error('❌ رابط الخادم غير صالح.');
    process.exit(1);
  }

  const allowedHosts = new Set(['localhost', '127.0.0.1', '::1']);
  if (!allowedHosts.has(parsed.hostname)) {
    console.error(`❌ رفض التشغيل الأمني: مسموح بالتشغيل حصرياً ضد البيئة المحلية (localhost / 127.0.0.1)، وليس (${parsed.hostname}).`);
    process.exit(1);
  }

  const rawMode = (process.env.E2E_MODE || 'smoke').toLowerCase();
  const mode: 'smoke' | 'deep' = rawMode === 'deep' ? 'deep' : 'smoke';
  const manualMode = process.env.E2E_MANUAL_MODE !== 'false';
  const headless = process.env.E2E_HEADLESS === 'true';

  return { baseUrl, mode, manualMode, headless };
}

function isBenignViteWsConsole(text: string): boolean {
  return (
    text.includes('WebSocket') ||
    text.includes('@vite/client') ||
    text.includes('createWebSocketModuleRunnerTransport') ||
    text.includes('[vite]')
  );
}

async function checkServerReady(baseUrl: string): Promise<void> {
  const res = await fetch(`${baseUrl}/api/health`).catch(() => null);
  if (!res || !res.ok) {
    throw new Error(
      `الخادم المحلي لا يستجيب على ${baseUrl}. تأكد من تشغيل التطبيق أولاً (npm run dev).`
    );
  }
}

async function main() {
  const { baseUrl, mode, manualMode, headless } = verifyTerminalAndLocalGuard();
  const suiteLabel = mode === 'deep' ? 'الاختبار المكثف الشامل (Deep E2E)' : 'الاختبار السريع (Smoke Test)';
  const steps: E2ETestStep[] = mode === 'deep' ? getDeepTestSuite() : getSmokeTestSuite();

  console.log('================================================================');
  console.log(`🚀 تهيئة ${suiteLabel}`);
  console.log(`🌐 الخادم المحلي: ${baseUrl}`);
  console.log(`🕹️ نمط التنفيذ: ${manualMode ? 'يدوي (لا ينتقل للاختبار التالي إلا عند ضغطك على الزر)' : 'تلقائي'}`);
  console.log(`📋 عدد الاختبارات: ${steps.length}`);
  console.log('================================================================');

  await checkServerReady(baseUrl);

  let tempAdmin: TempAdminAccount | null = null;
  let browser: Awaited<ReturnType<typeof chromium.launch>> | null = null;
  let cleaningUp = false;

  const emergencyCleanup = async () => {
    if (cleaningUp) return;
    cleaningUp = true;
    if (browser) {
      await browser.close().catch(() => {});
    }
    if (tempAdmin) {
      await cleanupTemporarySuperAdmin(tempAdmin);
      tempAdmin = null;
    }
  };

  process.on('SIGINT', async () => {
    console.log('\n⚠️ تم إيقاف الاختبار يدوياً، جاري تنظيف حساب المشرف المؤقت...');
    await emergencyCleanup();
    process.exit(130);
  });
  process.on('SIGTERM', async () => {
    await emergencyCleanup();
    process.exit(143);
  });

  const results: Array<{ title: string; status: 'passed' | 'failed' | 'skipped'; error?: string }> = steps.map((s) => ({
    title: s.title,
    status: 'skipped',
  }));

  try {
    console.log('👤 جاري إنشاء حساب مشرف عام مؤقت خاص بهذه الجلسة...');
    tempAdmin = await createTemporarySuperAdmin(baseUrl);
    console.log(`✅ تم إنشاء المشرف المؤقت: ${tempAdmin.username}`);

    browser = await chromium.launch({
      headless,
      args: ['--start-maximized', '--no-sandbox'],
    });

    // Window 1: Website Under Test (Clean full window)
    const appContext = await browser.newContext({
      viewport: headless ? { width: 1366, height: 860 } : null,
      locale: 'ar-SA',
    });
    const appPage = await appContext.newPage();

    // Window 2: Dedicated Test Control & Details Window
    const controlContext = await browser.newContext({
      viewport: headless ? { width: 1020, height: 820 } : { width: 980, height: 860 },
      locale: 'ar-SA',
    });
    const controlPage = await controlContext.newPage();

    const stepSummaries: StepSummaryItem[] = steps.map((s, idx) => ({
      index: idx + 1,
      id: s.id,
      title: s.title,
      description: s.description,
      expected: s.expected,
      status: 'pending',
    }));

    const hud = new VisualTestHud(appPage, controlPage, {
      suiteLabel,
      baseUrl,
      tempAdminUsername: tempAdmin.username,
      manualMode,
      steps: stepSummaries,
    });
    await hud.install();

    const consoleErrors: string[] = [];
    const networkErrors: string[] = [];
    let allowedStatuses = new Set<number>();

    appPage.on('console', (msg) => {
      if (msg.type() === 'error') {
        const txt = msg.text();
        if (isBenignViteWsConsole(txt)) return;
        const resourceStatusMatch = txt.match(/Failed to load resource: the server responded with a status of (\d{3})/);
        if (resourceStatusMatch && allowedStatuses.has(Number(resourceStatusMatch[1]))) {
          return;
        }
        consoleErrors.push(txt);
      }
    });

    appPage.on('pageerror', (err) => {
      const txt = err?.message || String(err);
      if (!isBenignViteWsConsole(txt)) {
        consoleErrors.push(`PageError: ${txt}`);
      }
    });

    appPage.on('response', (res) => {
      const status = res.status();
      if (status >= 400) {
        const url = res.url();
        const isIntentionalNotFoundPage = status === 404 && !url.includes('/api/');
        if (isIntentionalNotFoundPage) return;
        if (allowedStatuses.has(status)) return;
        networkErrors.push(`${status} ${res.request().method()} ${url}`);
      }
    });

    const resetErrorBuckets = () => {
      consoleErrors.length = 0;
      networkErrors.length = 0;
    };

    const setAllowExpectedStatuses = (statuses: number[]) => {
      allowedStatuses = new Set(statuses);
    };

    const assertNoUnexpectedErrors = (label: string) => {
      if (consoleErrors.length > 0) {
        throw new Error(`أخطاء Console في (${label}): ${consoleErrors.join(' | ')}`);
      }
      if (networkErrors.length > 0) {
        throw new Error(`أخطاء شبكة في (${label}): ${networkErrors.join(' | ')}`);
      }
    };

    // Open Window 1 on the site while waiting for user to click Start in Window 2
    await appPage.goto(`${baseUrl}/`, { waitUntil: 'domcontentloaded' });
    await controlPage.bringToFront().catch(() => {});

    console.log('🪟 تم فتح نافذة الموقع + نافذة التحكم. اضغط على زر "بدء الاختبار الآن" في النافذة الثانية...');
    const startSignal = await hud.waitForStartSignal();
    let idx = 0;
    let stopRequested = false;

    if (startSignal.action === 'stop') {
      stopRequested = true;
    } else if (startSignal.action === 'jump' && typeof startSignal.targetIndex === 'number') {
      idx = Math.max(0, Math.min(steps.length - 1, startSignal.targetIndex));
    }

    while (!stopRequested && idx < steps.length) {
      const step = steps[idx];
      const startedAt = Date.now();
      hud.consumeControlAction();
      hud.updateStepItem(idx, { status: 'running', error: undefined });
      hud.pushLog(`بدء الاختبار [${idx + 1}/${steps.length}]: ${step.title}`, 'info');

      await hud.sync({
        index: idx + 1,
        total: steps.length,
        title: step.title,
        description: step.description,
        expected: step.expected,
        status: 'running',
        lastError: undefined,
      });

      console.log(`\n▶ [${idx + 1}/${steps.length}] ${step.title}`);

      try {
        await step.run({
          page: appPage,
          hud,
          baseUrl,
          tempAdmin,
          assertNoUnexpectedErrors,
          resetErrorBuckets,
          setAllowExpectedStatuses,
        });

        const durationMs = Date.now() - startedAt;
        results[idx] = { title: step.title, status: 'passed' };
        hud.updateStepItem(idx, { status: 'passed', durationMs, error: undefined });
        hud.pushLog(`نجح الاختبار: ${step.title} (${(durationMs / 1000).toFixed(1)} ث)`, 'success');
        console.log(`   ✅ نجح`);
        await hud.sync({ status: 'passed', lastError: undefined });
      } catch (err: any) {
        await hud.clearHighlight();
        setAllowExpectedStatuses([]);

        if (err instanceof ControlInterruptError) {
          if (err.action === 'stop') {
            hud.pushLog('تم إنهاء الجلسة يدوياً من نافذة التحكم.', 'info');
            stopRequested = true;
            break;
          }
          if (err.action === 'prev') {
            hud.updateStepItem(idx, { status: 'pending' });
            hud.pushLog('تم الرجوع للاختبار السابق يدوياً.', 'info');
            idx = Math.max(0, idx - 1);
            continue;
          }
          if (err.action === 'retry') {
            hud.updateStepItem(idx, { status: 'pending' });
            hud.pushLog('إعادة تنفيذ الاختبار الحالي يدوياً.', 'info');
            continue;
          }
          if (err.action === 'jump' && typeof err.targetIndex === 'number') {
            hud.updateStepItem(idx, { status: 'pending' });
            idx = Math.max(0, Math.min(steps.length - 1, err.targetIndex));
            hud.pushLog(`الانتقال المباشر إلى الاختبار رقم ${idx + 1}.`, 'info');
            continue;
          }
          hud.updateStepItem(idx, { status: 'pending' });
          hud.pushLog('تم التخطي للاختبار التالي يدوياً.', 'info');
          idx += 1;
          continue;
        }

        const durationMs = Date.now() - startedAt;
        const errMsg = err?.message || String(err);
        results[idx] = { title: step.title, status: 'failed', error: errMsg };
        hud.updateStepItem(idx, { status: 'failed', durationMs, error: errMsg });
        hud.pushLog(`فشل الاختبار: ${errMsg}`, 'error');
        console.error(`   ❌ فشل: ${errMsg}`);
        await hud.sync({
          status: 'failed',
          lastError: errMsg,
        });
      }

      // Decide next step: Manual Mode waits strictly for user's button press in Window 2!
      if (hud.isManualMode()) {
        console.log('   ✋ النمط اليدوي مفعّل: بانتظار ضغطك على زر الانتقال في نافذة التحكم...');
        const decision = await hud.waitForManualAdvance();
        if (decision.action === 'stop') {
          stopRequested = true;
          break;
        }
        if (decision.action === 'retry') {
          continue;
        }
        if (decision.action === 'prev') {
          idx = Math.max(0, idx - 1);
          continue;
        }
        if (decision.action === 'jump' && typeof decision.targetIndex === 'number') {
          idx = Math.max(0, Math.min(steps.length - 1, decision.targetIndex));
          continue;
        }
        idx += 1;
      } else {
        const delayMs = results[idx]?.status === 'failed' ? 1800 : 800;
        const ctrl = await hud.waitWithControls(delayMs);
        if (ctrl.action === 'stop') {
          stopRequested = true;
          break;
        }
        if (ctrl.action === 'retry') continue;
        if (ctrl.action === 'prev') {
          idx = Math.max(0, idx - 1);
          continue;
        }
        if (ctrl.action === 'jump' && typeof ctrl.targetIndex === 'number') {
          idx = Math.max(0, Math.min(steps.length - 1, ctrl.targetIndex));
          continue;
        }
        idx += 1;
      }
    }

    const passedCount = results.filter((r) => r.status === 'passed').length;
    const failedCount = results.filter((r) => r.status === 'failed').length;

    if (!controlPage.isClosed()) {
      await hud.sync({
        index: steps.length,
        total: steps.length,
        title: stopRequested
          ? 'تم إيقاف الجلسة يدوياً'
          : failedCount === 0
          ? 'اكتملت جميع الاختبارات بنجاح!'
          : `اكتمل الاختبار مع ${failedCount} ملاحظات`,
        description: `النتيجة النهائية: نجح ${passedCount} من أصل ${steps.length} اختبار.`,
        expected: 'سيتم إغلاق النوافذ وحذف حساب المشرف المؤقت خلال لحظات...',
        status: 'completed',
        paused: false,
      });
      await new Promise((r) => setTimeout(r, 1800));
    }

    console.log('\n================================================================');
    console.log(`📊 التقرير النهائي (${suiteLabel})`);
    console.log(`✅ نجح: ${passedCount} | ❌ فشل: ${failedCount} | الإجمالي: ${steps.length}`);
    for (const r of results) {
      const icon = r.status === 'passed' ? '✅' : r.status === 'failed' ? '❌' : '⏭';
      console.log(`  ${icon} ${r.title}${r.error ? ` -> ${r.error}` : ''}`);
    }
    console.log('================================================================');

    if (failedCount > 0) {
      process.exitCode = 1;
    }
  } finally {
    await emergencyCleanup();
  }
}

main().catch((err) => {
  console.error('❌ خطأ فادح في محرك الاختبار:', err?.message || err);
  process.exit(1);
});
