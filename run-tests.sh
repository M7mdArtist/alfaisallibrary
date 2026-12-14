#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# نظام الاختبار الآلي المتكامل (End-to-End Automated Testing Suite)
# يعمل حصرياً من الطرفية (Terminal Only) وعلى البيئة المحلية (localhost)
# يفتح نافذتي متصفح: (1) نافذة الموقع المختبَر  (2) نافذة التحكم والتفاصيل
# ==============================================================================

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

# 1. التحقق من أن التشغيل يتم عبر الطرفية / بيئة محلية فقط
if [ -n "${REMOTE_ADDR:-}" ] || [ -n "${HTTP_HOST:-}" ] || [ -n "${GATEWAY_INTERFACE:-}" ]; then
  echo "❌ خطأ أمني: لا يُسمح بتشغيل نظام الاختبار عبر الويب أو CGI."
  exit 1
fi

if ! command -v node >/dev/null 2>&1 || ! command -v npx >/dev/null 2>&1; then
  echo "❌ خطأ: يجب توفر Node.js و npx لتشغيل الاختبارات."
  exit 1
fi

BASE_URL="${E2E_BASE_URL:-http://127.0.0.1:3000}"

# منع توجيه الاختبار لأي نطاق خارجي غير محلي
if ! echo "$BASE_URL" | grep -qE '^https?://(127\.0\.0\.1|localhost)(:[0-9]+)?(/.*)?$'; then
  echo "❌ خطأ أمني: مسموح بالتشغيل حصرياً ضد البيئة المحلية (localhost / 127.0.0.1)."
  exit 1
fi

# التحقق من أن الخادم المحلي يعمل قبل إطلاق المتصفح
if ! node -e "fetch('${BASE_URL}/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))" 2>/dev/null; then
  echo "⚠️ الخادم المحلي لا يستجيب على ${BASE_URL}"
  echo "   يرجى تشغيل الخادم في نافذة أخرى أولاً بالأمر: npm run dev"
  exit 1
fi

# التأكد من تثبيت متصفح Chromium الخاص بـ Playwright
if [ ! -d "$HOME/.cache/ms-playwright" ] || [ -z "$(find "$HOME/.cache/ms-playwright" -maxdepth 1 -name 'chromium*' 2>/dev/null)" ]; then
  echo "📦 جاري تثبيت متصفح Chromium لـ Playwright لأول مرة..."
  npx playwright install chromium
fi

# توليد رمز أمان محلي مؤقت للجلسة
E2E_TERMINAL_SECRET="$(node -e "console.log(require('crypto').randomBytes(24).toString('hex'))")"
export E2E_TERMINAL_SECRET
export E2E_BASE_URL="$BASE_URL"

SELECTED_MODE=""
MANUAL_MODE="true"

for arg in "$@"; do
  case "$arg" in
    --smoke|1) SELECTED_MODE="smoke" ;;
    --deep|2) SELECTED_MODE="deep" ;;
    --auto) MANUAL_MODE="false" ;;
    --manual) MANUAL_MODE="true" ;;
  esac
done

if [ -z "$SELECTED_MODE" ]; then
  echo ""
  echo "============================================================"
  echo "   🧪 نظام الاختبار الآلي المتكامل — مكتبة ثانوية الفيصل   "
  echo "============================================================"
  echo "سيفتح السكربت نافذتي متصفح:"
  echo "  • النافذة 1: موقع مكتبة الفيصل مع التظليل البصري للعناصر"
  echo "  • النافذة 2: لوحة التحكم وتفاصيل كل اختبار + زر البدء والانتقال اليدوي"
  echo ""
  echo "اختر نوع الاختبار المطلوب:"
  echo "  1) الاختبار البسيط (Smoke Test)"
  echo "  2) الاختبار المكثف (Deep / Exhaustive E2E Test)"
  echo ""
  read -r -p "أدخل رقم الخيار [1 أو 2] (الافتراضي 1): " CHOICE || true
  case "${CHOICE:-1}" in
    2) SELECTED_MODE="deep" ;;
    *) SELECTED_MODE="smoke" ;;
  esac

  echo ""
  echo "اختر نمط الانتقال بين الاختبارات:"
  echo "  1) النمط اليدوي (الافتراضي — لا ينتقل للاختبار التالي إلا عند ضغطك على الزر)"
  echo "  2) النمط التلقائي (ينتقل تلقائياً مع إمكانية التبديل لليدوي من النافذة الثانية)"
  echo ""
  read -r -p "أدخل نمط الانتقال [1 أو 2] (الافتراضي 1): " STEP_CHOICE || true
  case "${STEP_CHOICE:-1}" in
    2) MANUAL_MODE="false" ;;
    *) MANUAL_MODE="true" ;;
  esac
fi

export E2E_MODE="$SELECTED_MODE"
export E2E_MANUAL_MODE="$MANUAL_MODE"

if [ "$(uname -s)" = "Linux" ] && [ -z "${DISPLAY:-}" ] && [ -z "${WAYLAND_DISPLAY:-}" ]; then
  if command -v xvfb-run >/dev/null 2>&1; then
    echo "🖥️ لم يتم رصد شاشة DISPLAY؛ سيتم التشغيل عبر xvfb-run..."
    exec xvfb-run -a -s "-screen 0 1440x900x24" npx tsx "$SCRIPT_DIR/tests/e2e-runner.ts"
  elif [ "${E2E_ALLOW_HEADLESS_FALLBACK:-0}" = "1" ]; then
    export E2E_HEADLESS="true"
  else
    echo "⚠️ تنبيه: لم يتم رصد واجهة رسومية (DISPLAY) لفتح نافذتي المتصفح المرئيتين."
    echo "   شغّل السكربت من طرفية جهازك الشخصي لفتح النافذتين والتفاعل معهما."
    exit 1
  fi
fi

exec npx tsx "$SCRIPT_DIR/tests/e2e-runner.ts"
