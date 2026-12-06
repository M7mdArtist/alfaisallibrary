#!/usr/bin/env bash
# =======================================================
# سكربت تحديد اسم المنشئ في التذييل (يمين عربي / يسار إنجليزي)
# School Library - Footer Creator Setup Script
# =======================================================

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

if ! command -v node >/dev/null 2>&1; then
  echo "❌ خطأ: Node.js غير مثبت في البيئة."
  exit 1
fi

echo "======================================================="
echo "   إعداد اسم المنشئ في التذييل (عربي يمين / إنجليزي يسار)   "
echo "======================================================="

if [ -x "$SCRIPT_DIR/node_modules/.bin/tsx" ]; then
  "$SCRIPT_DIR/node_modules/.bin/tsx" "$SCRIPT_DIR/scripts/set-footer-creator.ts" "$@"
else
  npx tsx "$SCRIPT_DIR/scripts/set-footer-creator.ts" "$@"
fi
