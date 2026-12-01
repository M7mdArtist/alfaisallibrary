#!/usr/bin/env bash
# ==============================================================================
# سكربت التحديث والتشغيل التلقائي لنظام مكتبة الفيصل على VPS
# يقوم بسحب آخر التعديلات من GitHub وبناء المشروع وتشغيله/إعادة تشغيله عبر PM2
# الاستخدام:
#   chmod +x deploy.sh
#   ./deploy.sh
# ==============================================================================

set -euo pipefail

APP_NAME="school-library"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

echo "=========================================================="
echo "   🚀 بدء تحديث وتشغيل نظام مكتبة الفيصل ($APP_NAME)"
echo "=========================================================="

# 1. التأكد من توفر الأدوات الأساسية
for cmd in git npm node pm2; do
  if ! command -v "$cmd" >/dev/null 2>&1; then
    echo "❌ خطأ: الأداة '$cmd' غير مثبتة على السيرفر."
    exit 1
  fi
done

# 2. حفظ نسخة احتياطية سريعة لقاعدة البيانات المحلية قبل السحب
if [ -f "local-library-db.json" ]; then
  mkdir -p backups
  BACKUP_FILE="backups/local-library-db.$(date +%Y%m%d-%H%M%S).json"
  cp "local-library-db.json" "$BACKUP_FILE"
  echo "💾 تم حفظ نسخة احتياطية في: $BACKUP_FILE"
  # الاحتفاظ بآخر 10 نسخ احتياطية فقط
  ls -1t backups/local-library-db.*.json 2>/dev/null | tail -n +11 | xargs -r rm -f
fi

# 3. سحب التعديلات من GitHub
CURRENT_BRANCH="${1:-$(git rev-parse --abbrev-ref HEAD)}"
echo "📥 [1/4] سحب آخر التعديلات من GitHub (الفرع: $CURRENT_BRANCH)..."
git pull --ff-only origin "$CURRENT_BRANCH"

# 4. تثبيت أو تحديث الحزم
echo "📦 [2/4] التحقق من حزم المشروع (npm install)..."
npm install --no-audit --no-fund

# 5. بناء النسخة الإنتاجية
echo "⚙️ [3/4] بناء التطبيق للإنتاج (npm run build)..."
npm run build

# 6. التشغيل أو إعادة التشغيل عبر PM2
echo "🔄 [4/4] تشغيل التطبيق عبر PM2 ($APP_NAME)..."
if pm2 describe "$APP_NAME" >/dev/null 2>&1; then
  NODE_ENV=production pm2 restart "$APP_NAME" --update-env
else
  NODE_ENV=production pm2 start dist/server.cjs --name "$APP_NAME" --update-env
fi

pm2 save

echo ""
echo "=========================================================="
echo "✅ تم التحديث والتشغيل بنجاح!"
echo "=========================================================="
pm2 status "$APP_NAME"
