import type { Locator, Page } from 'playwright';

export type HudStatus = 'waiting_start' | 'running' | 'waiting_next' | 'passed' | 'failed' | 'paused' | 'completed';
export type HudControlAction = 'none' | 'start' | 'prev' | 'next' | 'retry' | 'stop' | 'jump';

export interface StepSummaryItem {
  index: number;
  id: string;
  title: string;
  description: string;
  expected: string;
  status: 'pending' | 'running' | 'passed' | 'failed';
  error?: string;
  durationMs?: number;
}

export interface HudControlSnapshot {
  index: number;
  total: number;
  title: string;
  description: string;
  expected: string;
  status: HudStatus;
  paused: boolean;
  manualMode: boolean;
  suiteLabel: string;
  baseUrl: string;
  tempAdminUsername: string;
  lastError?: string;
  actionLogs: Array<{ time: string; message: string; kind: 'info' | 'action' | 'success' | 'error' }>;
  steps: StepSummaryItem[];
}

export class ControlInterruptError extends Error {
  public readonly action: 'prev' | 'next' | 'retry' | 'stop' | 'jump';
  public readonly targetIndex?: number;
  constructor(action: 'prev' | 'next' | 'retry' | 'stop' | 'jump', targetIndex?: number) {
    super(`HUD_CONTROL_${action.toUpperCase()}`);
    this.action = action;
    this.targetIndex = targetIndex;
  }
}

const CONTROL_CENTER_HTML = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>مركز التحكم بالاختبارات الآلية — مكتبة ثانوية الفيصل</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800&family=JetBrains+Mono:wght@500;700&display=swap" rel="stylesheet" />
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: 'Cairo', system-ui, -apple-system, sans-serif;
      background: #090d16;
      color: #f1f5f9;
      min-height: 100vh;
      display: flex;
      flex-direction: column;
    }
    .topbar {
      background: #0f172a;
      border-bottom: 1px solid #1e293b;
      padding: 14px 20px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
    }
    .brand h1 {
      margin: 0;
      font-size: 16px;
      font-weight: 800;
      color: #ffffff;
    }
    .pill {
      font-size: 11px;
      font-weight: 800;
      padding: 4px 10px;
      border-radius: 999px;
      border: 1px solid transparent;
      white-space: nowrap;
    }
    .pill-suite {
      background: rgba(59, 130, 246, 0.16);
      color: #93c5fd;
      border-color: rgba(59, 130, 246, 0.35);
    }
    .pill-mode-btn {
      cursor: pointer;
      background: rgba(16, 185, 129, 0.16);
      color: #6ee7b7;
      border-color: rgba(16, 185, 129, 0.4);
      font-family: inherit;
      transition: all 0.15s ease;
    }
    .pill-mode-btn.auto {
      background: rgba(245, 158, 11, 0.16);
      color: #fcd34d;
      border-color: rgba(245, 158, 11, 0.4);
    }
    .layout {
      flex: 1;
      display: grid;
      grid-template-columns: 310px 1fr;
      gap: 16px;
      padding: 16px 20px;
      max-width: 1360px;
      width: 100%;
      margin: 0 auto;
    }
    @media (max-width: 860px) {
      .layout { grid-template-columns: 1fr; }
    }
    .panel {
      background: #0f172a;
      border: 1px solid #1e293b;
      border-radius: 18px;
      overflow: hidden;
      display: flex;
      flex-direction: column;
    }
    .panel-header {
      padding: 12px 16px;
      border-bottom: 1px solid #1e293b;
      font-size: 13px;
      font-weight: 800;
      color: #cbd5e1;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .steps-list {
      padding: 10px;
      overflow-y: auto;
      max-height: calc(100vh - 150px);
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .step-item {
      width: 100%;
      text-align: right;
      font-family: inherit;
      background: #111c33;
      border: 1px solid #1e293b;
      color: #cbd5e1;
      border-radius: 12px;
      padding: 9px 11px;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      font-size: 12px;
      transition: all 0.15s ease;
    }
    .step-item:hover { border-color: #3b82f6; background: #162340; }
    .step-item.active {
      border-color: #38bdf8;
      background: rgba(14, 165, 233, 0.16);
      color: #ffffff;
      font-weight: 800;
    }
    .step-item.passed { border-color: rgba(16, 185, 129, 0.4); }
    .step-item.failed { border-color: rgba(239, 68, 68, 0.5); background: rgba(127, 29, 29, 0.25); }
    .main-col {
      display: flex;
      flex-direction: column;
      gap: 14px;
    }
    .controls-card {
      background: #0f172a;
      border: 1px solid #1e293b;
      border-radius: 18px;
      padding: 16px;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .btn-row {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      align-items: center;
    }
    .btn {
      font-family: inherit;
      font-size: 13px;
      font-weight: 800;
      padding: 10px 16px;
      border-radius: 12px;
      border: 1px solid transparent;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      transition: transform 0.1s ease, opacity 0.15s ease, background 0.15s ease;
    }
    .btn:active { transform: scale(0.98); }
    .btn:disabled { opacity: 0.4; cursor: not-allowed; }
    .btn-start { background: #10b981; color: #052e16; border-color: #34d399; }
    .btn-start:hover:not(:disabled) { background: #34d399; }
    .btn-next { background: #2563eb; color: #ffffff; border-color: #60a5fa; }
    .btn-next.pulse { box-shadow: 0 0 0 4px rgba(59, 130, 246, 0.28); }
    .btn-next:hover:not(:disabled) { background: #3b82f6; }
    .btn-prev { background: #1e293b; color: #f8fafc; border-color: #475569; }
    .btn-prev:hover:not(:disabled) { background: #334155; }
    .btn-pause { background: #0284c7; color: #ffffff; border-color: #38bdf8; }
    .btn-pause.paused { background: #f59e0b; color: #0f172a; border-color: #fbbf24; }
    .btn-retry { background: #1e293b; color: #cbd5e1; border-color: #334155; }
    .btn-stop { background: rgba(239, 68, 68, 0.15); color: #fca5a5; border-color: rgba(239, 68, 68, 0.45); margin-right: auto; }
    .btn-stop:hover:not(:disabled) { background: rgba(239, 68, 68, 0.28); }
    .detail-card {
      background: #0f172a;
      border: 1px solid #1e293b;
      border-radius: 18px;
      padding: 18px;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .meta-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
      gap: 10px;
    }
    .meta-box {
      background: #111c33;
      border: 1px solid #1e293b;
      border-radius: 12px;
      padding: 10px 12px;
    }
    .meta-label { font-size: 11px; color: #94a3b8; font-weight: 700; margin-bottom: 3px; }
    .meta-val { font-size: 12px; color: #f8fafc; font-weight: 800; font-family: 'JetBrains Mono', 'Cairo', monospace; word-break: break-all; }
    .expected-box {
      background: rgba(16, 185, 129, 0.1);
      border: 1px solid rgba(16, 185, 129, 0.3);
      color: #6ee7b7;
      border-radius: 12px;
      padding: 10px 14px;
      font-size: 13px;
      font-weight: 700;
      line-height: 1.6;
    }
    .error-box {
      background: rgba(239, 68, 68, 0.14);
      border: 1px solid rgba(239, 68, 68, 0.45);
      color: #fecaca;
      border-radius: 12px;
      padding: 10px 14px;
      font-size: 12px;
      font-weight: 700;
      line-height: 1.6;
      display: none;
    }
    .manual-banner {
      background: rgba(59, 130, 246, 0.15);
      border: 1px solid rgba(96, 165, 250, 0.45);
      color: #dbeafe;
      border-radius: 12px;
      padding: 10px 14px;
      font-size: 13px;
      font-weight: 800;
      display: none;
    }
    .logs-box {
      background: #060911;
      border: 1px solid #1e293b;
      border-radius: 14px;
      padding: 12px;
      max-height: 230px;
      overflow-y: auto;
      font-size: 12px;
      line-height: 1.7;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .log-row { display: flex; gap: 8px; align-items: baseline; }
    .log-time { font-family: 'JetBrains Mono', monospace; font-size: 10px; color: #64748b; flex-shrink: 0; }
    .log-info { color: #94a3b8; }
    .log-action { color: #7dd3fc; }
    .log-success { color: #34d399; font-weight: 700; }
    .log-error { color: #f87171; font-weight: 700; }
  </style>
</head>
<body>
  <header class="topbar">
    <div class="brand">
      <h1>🧪 مركز التحكم بالاختبار الآلي — مكتبة ثانوية الفيصل</h1>
      <span id="ui-suite" class="pill pill-suite">الاختبار الآلي</span>
      <button id="btn-toggle-manual" type="button" class="pill pill-mode-btn">النمط اليدوي: مفعّل</button>
    </div>
    <div style="display:flex;align-items:center;gap:8px;">
      <span id="ui-counter" class="pill" style="background:#1e293b;color:#e2e8f0;border-color:#334155;font-family:'JetBrains Mono',monospace;">0 / 0</span>
      <span id="ui-status" class="pill">في انتظار البدء</span>
    </div>
  </header>

  <main class="layout">
    <aside class="panel">
      <div class="panel-header">
        <span>قائمة خطوات الاختبار</span>
        <span id="ui-summary-counts" style="font-size:11px;color:#94a3b8;">0 منجز</span>
      </div>
      <div id="ui-steps-list" class="steps-list"></div>
    </aside>

    <section class="main-col">
      <div class="controls-card">
        <div id="ui-manual-banner" class="manual-banner"></div>
        <div class="btn-row">
          <button id="btn-start" type="button" class="btn btn-start">▶ بدء الاختبار الآن</button>
          <button id="btn-next" type="button" class="btn btn-next">⏭ الانتقال للاختبار التالي</button>
          <button id="btn-retry" type="button" class="btn btn-retry">🔁 إعادة الاختبار الحالي</button>
          <button id="btn-prev" type="button" class="btn btn-prev">⏮ الاختبار السابق</button>
          <button id="btn-pause" type="button" class="btn btn-pause">⏸ إيقاف مؤقت</button>
          <button id="btn-stop" type="button" class="btn btn-stop">⏹ إنهاء وتنظيف</button>
        </div>
      </div>

      <div class="detail-card">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
          <h2 id="ui-title" style="margin:0;font-size:18px;font-weight:800;color:#ffffff;">جاهز لبدء الاختبار</h2>
        </div>
        <p id="ui-desc" style="margin:0;font-size:13.5px;color:#cbd5e1;line-height:1.7;"></p>
        <div id="ui-expected" class="expected-box"></div>
        <div id="ui-error" class="error-box"></div>

        <div class="meta-grid">
          <div class="meta-box">
            <div class="meta-label">عنوان الموقع المختبَر (Window 1)</div>
            <div id="ui-baseurl" class="meta-val">http://127.0.0.1:3000</div>
          </div>
          <div class="meta-box">
            <div class="meta-label">حساب المشرف العام المؤقت</div>
            <div id="ui-admin" class="meta-val">—</div>
          </div>
        </div>

        <div>
          <div style="font-size:12px;font-weight:800;color:#94a3b8;margin-bottom:6px;">سجل التفاعل المباشر على الموقع:</div>
          <div id="ui-logs" class="logs-box"></div>
        </div>
      </div>
    </section>
  </main>

  <script>
    function statusMeta(status, paused) {
      if (paused || status === 'paused') return { text: 'متوقف مؤقتاً ⏸', bg: '#f59e0b', color: '#0f172a' };
      if (status === 'waiting_start') return { text: 'في انتظار ضغط زر البدء ▶', bg: '#10b981', color: '#052e16' };
      if (status === 'waiting_next') return { text: 'بانتظار ضغطك للانتقال التالي ✋', bg: '#3b82f6', color: '#ffffff' };
      if (status === 'passed') return { text: 'نجح ✅', bg: '#10b981', color: '#052e16' };
      if (status === 'failed') return { text: 'فشل ❌', bg: '#ef4444', color: '#ffffff' };
      if (status === 'completed') return { text: 'اكتملت الجلسة 🏁', bg: '#8b5cf6', color: '#ffffff' };
      return { text: 'جاري التنفيذ ⏳', bg: '#0ea5e9', color: '#082f49' };
    }

    function escapeHtml(str) {
      return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    }

    window.__e2eRenderControlCenter = function(snap) {
      if (!snap) return;
      document.getElementById('ui-suite').textContent = snap.suiteLabel || 'الاختبار الآلي';
      document.getElementById('ui-counter').textContent = snap.index + ' / ' + snap.total;
      document.getElementById('ui-title').textContent = snap.title || '';
      document.getElementById('ui-desc').textContent = snap.description || '';
      document.getElementById('ui-expected').textContent = snap.expected ? ('النتيجة المتوقعة: ' + snap.expected) : '';
      document.getElementById('ui-baseurl').textContent = snap.baseUrl || '';
      document.getElementById('ui-admin').textContent = snap.tempAdminUsername || '—';

      const errEl = document.getElementById('ui-error');
      if (snap.lastError) {
        errEl.style.display = 'block';
        errEl.textContent = 'تفاصيل الخطأ: ' + snap.lastError;
      } else {
        errEl.style.display = 'none';
      }

      const st = statusMeta(snap.status, snap.paused);
      const stEl = document.getElementById('ui-status');
      stEl.textContent = st.text;
      stEl.style.background = st.bg;
      stEl.style.color = st.color;

      const modeBtn = document.getElementById('ui-suite') && document.getElementById('btn-toggle-manual');
      if (modeBtn) {
        modeBtn.textContent = snap.manualMode
          ? 'النمط اليدوي: مفعّل (لا ينتقل إلا بزر)'
          : 'النمط التلقائي: ينتقل آلياً';
        modeBtn.classList.toggle('auto', !snap.manualMode);
      }

      const banner = document.getElementById('ui-manual-banner');
      if (snap.status === 'waiting_start') {
        banner.style.display = 'block';
        banner.textContent = '👋 النافذة الأولى مفتوحة على الموقع. اضغط على زر "بدء الاختبار الآن" هنا للبدء بالخطوة الأولى.';
      } else if (snap.status === 'waiting_next') {
        banner.style.display = 'block';
        const isLast = snap.index >= snap.total;
        banner.textContent = isLast
          ? '✅ انتهى الاختبار الأخير. اضغط "الانتقال للاختبار التالي" لإغلاق الجلسة وحذف المشرف المؤقت أو "إعادة الاختبار الحالي".'
          : '✋ اكتمل الاختبار الحالي والنظام متوقف في النمط اليدوي. اضغط "الانتقال للاختبار التالي" لمتابعة الاختبار رقم ' + (snap.index + 1) + '.';
      } else {
        banner.style.display = 'none';
      }

      const startBtn = document.getElementById('btn-start');
      const nextBtn = document.getElementById('btn-next');
      const prevBtn = document.getElementById('btn-prev');
      const retryBtn = document.getElementById('btn-retry');
      const pauseBtn = document.getElementById('btn-pause');

      startBtn.style.display = snap.status === 'waiting_start' ? 'inline-flex' : 'none';
      nextBtn.disabled = snap.status === 'waiting_start' || snap.status === 'completed';
      nextBtn.textContent = snap.index >= snap.total && snap.status === 'waiting_next'
        ? '🏁 إنهاء وإغلاق الجلسة'
        : '⏭ الانتقال للاختبار التالي';
      nextBtn.classList.toggle('pulse', snap.status === 'waiting_next');
      prevBtn.disabled = snap.status === 'waiting_start' || snap.index <= 1;
      retryBtn.disabled = snap.status === 'waiting_start' || snap.status === 'completed';
      pauseBtn.disabled = snap.status !== 'running' && snap.status !== 'paused';
      pauseBtn.textContent = snap.paused ? '▶ استئناف التنفيذ' : '⏸ إيقاف مؤقت';
      pauseBtn.classList.toggle('paused', !!snap.paused);

      const stepsList = document.getElementById('ui-steps-list');
      const doneCount = (snap.steps || []).filter((s) => s.status === 'passed' || s.status === 'failed').length;
      document.getElementById('ui-summary-counts').textContent = doneCount + ' / ' + (snap.steps || []).length + ' منجز';

      stepsList.innerHTML = (snap.steps || []).map((s, idx) => {
        const isActive = idx + 1 === snap.index && snap.status !== 'waiting_start';
        const icon = s.status === 'passed' ? '✅' : s.status === 'failed' ? '❌' : s.status === 'running' ? '⏳' : '•';
        const cls = ['step-item', isActive ? 'active' : '', s.status === 'passed' ? 'passed' : '', s.status === 'failed' ? 'failed' : ''].filter(Boolean).join(' ');
        const dur = s.durationMs ? (' (' + (s.durationMs / 1000).toFixed(1) + 'ث)') : '';
        return '<button type="button" class="' + cls + '" data-jump-idx="' + idx + '">' +
          '<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + (idx + 1) + '. ' + escapeHtml(s.title) + '</span>' +
          '<span style="flex-shrink:0;font-size:11px;">' + icon + dur + '</span>' +
        '</button>';
      }).join('');

      stepsList.querySelectorAll('[data-jump-idx]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const idx = Number(btn.getAttribute('data-jump-idx'));
          if (typeof window.__e2eDispatchAction === 'function') {
            window.__e2eDispatchAction('jump', idx);
          }
        });
      });

      const logsBox = document.getElementById('ui-logs');
      logsBox.innerHTML = (snap.actionLogs || []).slice(-60).map((l) => {
        return '<div class="log-row"><span class="log-time">' + escapeHtml(l.time) + '</span><span class="log-' + l.kind + '">' + escapeHtml(l.message) + '</span></div>';
      }).join('');
      logsBox.scrollTop = logsBox.scrollHeight;
    };

    (function wireButtons() {
      const bind = (id, act) => {
        document.getElementById(id)?.addEventListener('click', () => {
          if (typeof window.__e2eDispatchAction === 'function') {
            window.__e2eDispatchAction(act);
          }
        });
      };
      bind('btn-start', 'start');
      bind('btn-next', 'next');
      bind('btn-prev', 'prev');
      bind('btn-retry', 'retry');
      bind('btn-pause', 'toggle_pause');
      bind('btn-stop', 'stop');
      bind('btn-toggle-manual', 'toggle_manual_mode');
    })();
  </script>
</body>
</html>`;

/**
 * Dual-Window Controller:
 * - Window 1 (appPage): Clean website under test + non-intrusive 500ms Bounding-Box element highlighter.
 * - Window 2 (controlPage): Dedicated RTL Arabic Control Center showing test details, live logs, manual step controls & Start button.
 */
export class VisualTestHud {
  private appPage: Page;
  private controlPage: Page;
  private snapshot: HudControlSnapshot;
  private pendingControl: HudControlAction = 'none';
  private pendingJumpIndex: number | undefined;
  private initialized = false;

  constructor(
    appPage: Page,
    controlPage: Page,
    options: {
      suiteLabel: string;
      baseUrl: string;
      tempAdminUsername: string;
      manualMode: boolean;
      steps: StepSummaryItem[];
    }
  ) {
    this.appPage = appPage;
    this.controlPage = controlPage;
    this.snapshot = {
      index: 0,
      total: options.steps.length,
      title: options.steps[0]?.title || 'جاهز للبدء',
      description: options.steps[0]?.description || '',
      expected: options.steps[0]?.expected || '',
      status: 'waiting_start',
      paused: false,
      manualMode: options.manualMode,
      suiteLabel: options.suiteLabel,
      baseUrl: options.baseUrl,
      tempAdminUsername: options.tempAdminUsername,
      actionLogs: [
        {
          time: new Date().toLocaleTimeString('en-GB', { hour12: false }),
          message: 'تم فتح نافذة الموقع (Window 1) ونافذة التحكم (Window 2). بانتظار ضغط زر "بدء الاختبار الآن".',
          kind: 'info',
        },
      ],
      steps: options.steps,
    };
  }

  async install(): Promise<void> {
    if (this.initialized) return;
    this.initialized = true;

    // 1. Setup Window 1: Lightweight non-blocking Bounding-Box Highlighter + subtle bottom-left corner indicator
    // Passed as raw JS string so tsx/esbuild keepNames (__name helper) never leaks into browser context.
    await this.appPage.addInitScript({
      content: `
        (function() {
          window.__name = window.__name || function(target) { return target; };
          var HIGHLIGHT_ID = 'e2e-visual-highlight-box';
          var BADGE_ID = 'e2e-app-corner-badge';

          var ensureAppOverlay = function() {
            if (!document.body) return;

            if (!document.getElementById(HIGHLIGHT_ID)) {
              var box = document.createElement('div');
              box.id = HIGHLIGHT_ID;
              box.setAttribute('data-e2e-hud', 'true');
              box.style.cssText = [
                'position: fixed',
                'display: none',
                'pointer-events: none',
                'z-index: 2147483645',
                'border-radius: 10px',
                'transition: all 0.15s ease'
              ].join(';');

              var tag = document.createElement('div');
              tag.id = HIGHLIGHT_ID + '-label';
              tag.setAttribute('dir', 'rtl');
              tag.style.cssText = [
                'position: absolute',
                'top: -26px',
                'right: 0',
                'font-family: Cairo, system-ui, sans-serif',
                'font-size: 11px',
                'font-weight: 800',
                'padding: 2px 9px',
                'border-radius: 6px',
                'white-space: nowrap',
                'color: #ffffff',
                'box-shadow: 0 4px 12px rgba(0,0,0,0.3)'
              ].join(';');
              box.appendChild(tag);
              document.body.appendChild(box);
            }

            if (!document.getElementById(BADGE_ID)) {
              var badge = document.createElement('div');
              badge.id = BADGE_ID;
              badge.setAttribute('dir', 'rtl');
              badge.style.cssText = [
                'position: fixed',
                'bottom: 10px',
                'left: 10px',
                'pointer-events: none',
                'z-index: 2147483644',
                'font-family: Cairo, system-ui, sans-serif',
                'font-size: 11px',
                'font-weight: 800',
                'padding: 5px 10px',
                'border-radius: 999px',
                'background: rgba(15, 23, 42, 0.85)',
                'color: #e2e8f0',
                'border: 1px solid rgba(56, 189, 248, 0.4)',
                'box-shadow: 0 4px 14px rgba(0,0,0,0.25)'
              ].join(';');
              badge.textContent = '🧪 نافذة العرض المختبَرة (التحكم من النافذة الثانية)';
              document.body.appendChild(badge);
            }
          };

          window.__e2eEnsureAppOverlay = ensureAppOverlay;

          if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', ensureAppOverlay);
          } else {
            ensureAppOverlay();
          }
        })();
      `,
    });

    // 2. Setup Window 2: Full Dedicated Test Control & Details Dashboard
    await this.controlPage.exposeFunction('__e2eDispatchAction', async (action: string, payload?: any) => {
      if (action === 'toggle_pause') {
        this.snapshot.paused = !this.snapshot.paused;
        if (this.snapshot.paused && this.snapshot.status === 'running') {
          this.snapshot.status = 'paused';
          this.pushLog('تم إيقاف الاختبار مؤقتاً من نافذة التحكم.', 'info');
        } else if (!this.snapshot.paused && this.snapshot.status === 'paused') {
          this.snapshot.status = 'running';
          this.pushLog('تم استئناف الاختبار.', 'info');
        }
        await this.renderControlWindow();
        return;
      }

      if (action === 'toggle_manual_mode') {
        this.snapshot.manualMode = !this.snapshot.manualMode;
        this.pushLog(
          this.snapshot.manualMode
            ? 'تم تفعيل النمط اليدوي: لن ينتقل للاختبار التالي إلا عند ضغطك على الزر.'
            : 'تم التحويل للنمط التلقائي.',
          'info'
        );
        if (!this.snapshot.manualMode && this.snapshot.status === 'waiting_next') {
          this.pendingControl = 'next';
        }
        await this.renderControlWindow();
        return;
      }

      if (action === 'start') {
        this.pendingControl = 'start';
        this.snapshot.paused = false;
        return;
      }

      if (action === 'next' || action === 'prev' || action === 'retry' || action === 'stop') {
        this.pendingControl = action;
        this.snapshot.paused = false;
        return;
      }

      if (action === 'jump' && typeof payload === 'number') {
        this.pendingControl = 'jump';
        this.pendingJumpIndex = payload;
        this.snapshot.paused = false;
      }
    });

    this.controlPage.on('close', () => {
      this.pendingControl = 'stop';
      this.snapshot.paused = false;
    });

    await this.controlPage.setContent(CONTROL_CENTER_HTML, { waitUntil: 'domcontentloaded' });
    await this.renderControlWindow();
  }

  pushLog(message: string, kind: 'info' | 'action' | 'success' | 'error' = 'info'): void {
    const time = new Date().toLocaleTimeString('en-GB', { hour12: false });
    this.snapshot.actionLogs.push({ time, message, kind });
    if (this.snapshot.actionLogs.length > 150) {
      this.snapshot.actionLogs = this.snapshot.actionLogs.slice(-120);
    }
  }

  private async renderControlWindow(): Promise<void> {
    if (this.controlPage.isClosed()) return;
    try {
      await this.controlPage.evaluate((snap) => {
        const fn = (window as any).__e2eRenderControlCenter;
        if (typeof fn === 'function') fn(snap);
      }, this.snapshot);
    } catch {}
  }

  async sync(partial: Partial<HudControlSnapshot>): Promise<void> {
    this.snapshot = { ...this.snapshot, ...partial };
    await this.renderControlWindow();
  }

  updateStepItem(index: number, patch: Partial<StepSummaryItem>): void {
    if (this.snapshot.steps[index]) {
      this.snapshot.steps[index] = { ...this.snapshot.steps[index], ...patch };
    }
  }

  isManualMode(): boolean {
    return this.snapshot.manualMode;
  }

  consumeControlAction(): { action: HudControlAction; targetIndex?: number } {
    const action = this.pendingControl;
    const targetIndex = this.pendingJumpIndex;
    this.pendingControl = 'none';
    this.pendingJumpIndex = undefined;
    return { action, targetIndex };
  }

  /**
   * Waits on the initial Waiting-To-Start screen in Window 2 until user clicks "بدء الاختبار الآن" (or jumps/stops).
   */
  async waitForStartSignal(): Promise<{ action: 'start' | 'jump' | 'stop'; targetIndex?: number }> {
    await this.sync({ status: 'waiting_start' });
    while (true) {
      const ctrl = this.consumeControlAction();
      if (ctrl.action === 'start') {
        return { action: 'start' };
      }
      if (ctrl.action === 'jump') {
        return { action: 'jump', targetIndex: ctrl.targetIndex };
      }
      if (ctrl.action === 'stop') {
        return { action: 'stop' };
      }
      await new Promise((r) => setTimeout(r, 60));
    }
  }

  /**
   * In Manual Step Mode, stays strictly paused on the completed step until user clicks Next, Prev, Retry, Jump, or Stop in Window 2.
   */
  async waitForManualAdvance(): Promise<{ action: 'next' | 'prev' | 'retry' | 'jump' | 'stop'; targetIndex?: number }> {
    await this.sync({ status: 'waiting_next', paused: false });
    while (true) {
      const ctrl = this.consumeControlAction();
      if (
        ctrl.action === 'next' ||
        ctrl.action === 'prev' ||
        ctrl.action === 'retry' ||
        ctrl.action === 'jump' ||
        ctrl.action === 'stop'
      ) {
        return { action: ctrl.action, targetIndex: ctrl.targetIndex };
      }
      await new Promise((r) => setTimeout(r, 60));
    }
  }

  /**
   * Waits for ms while immediately honoring Pause/Resume or manual interrupt clicks from Window 2.
   */
  async waitWithControls(ms: number): Promise<{ action: HudControlAction; targetIndex?: number }> {
    const stepMs = 50;
    let elapsed = 0;
    while (elapsed < ms || this.snapshot.paused) {
      if (this.pendingControl !== 'none') {
        return this.consumeControlAction();
      }
      await new Promise((r) => setTimeout(r, stepMs));
      if (!this.snapshot.paused) {
        elapsed += stepMs;
      }
    }
    return this.consumeControlAction();
  }

  /**
   * Highlights the target element on Window 1 for 500ms with a blue or green bounding box before executing the action.
   */
  async highlightElement(
    locator: Locator,
    label: string,
    variant: 'blue' | 'green' = 'blue',
    previewMs = 500
  ): Promise<void> {
    this.pushLog(label, 'action');
    await this.renderControlWindow();

    await locator.scrollIntoViewIfNeeded().catch(() => {});
    const box = await locator.boundingBox().catch(() => null);
    if (box) {
      const borderColor = variant === 'green' ? '#10b981' : '#3b82f6';
      const fillBg = variant === 'green' ? 'rgba(16, 185, 129, 0.14)' : 'rgba(59, 130, 246, 0.14)';

      try {
        await this.appPage.evaluate(
          ({ rect, text, border, fill }) => {
            const ensure = (window as any).__e2eEnsureAppOverlay;
            if (typeof ensure === 'function') ensure();
            const el = document.getElementById('e2e-visual-highlight-box');
            const lbl = document.getElementById('e2e-visual-highlight-box-label');
            if (!el) return;
            el.style.display = 'block';
            el.style.left = `${Math.max(0, rect.x - 4)}px`;
            el.style.top = `${Math.max(0, rect.y - 4)}px`;
            el.style.width = `${rect.width + 8}px`;
            el.style.height = `${rect.height + 8}px`;
            el.style.border = `3px solid ${border}`;
            el.style.background = fill;
            el.style.boxShadow = `0 0 0 4px ${fill}, 0 8px 20px rgba(0,0,0,0.22)`;
            if (lbl) {
              lbl.textContent = text;
              lbl.style.background = border;
            }
          },
          { rect: box, text: label, border: borderColor, fill: fillBg }
        );
      } catch {}
    }

    const ctrl = await this.waitWithControls(previewMs);
    await this.clearHighlight();
    if (
      ctrl.action === 'prev' ||
      ctrl.action === 'next' ||
      ctrl.action === 'retry' ||
      ctrl.action === 'stop' ||
      ctrl.action === 'jump'
    ) {
      throw new ControlInterruptError(ctrl.action, ctrl.targetIndex);
    }
  }

  async clearHighlight(): Promise<void> {
    try {
      await this.appPage.evaluate(() => {
        const el = document.getElementById('e2e-visual-highlight-box');
        if (el) el.style.display = 'none';
      });
    } catch {}
  }

  async click(locator: Locator, label: string, variant: 'blue' | 'green' = 'blue'): Promise<void> {
    await this.highlightElement(locator, `نقر: ${label}`, variant, 500);
    await locator.click();
  }

  async fill(locator: Locator, value: string, label: string, variant: 'blue' | 'green' = 'green'): Promise<void> {
    await this.highlightElement(locator, `كتابة: ${label}`, variant, 500);
    await locator.fill(value);
  }
}
