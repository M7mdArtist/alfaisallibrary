#!/usr/bin/env bash
# =======================================================
# سكربت إنشاء أو ترقية حساب المشرف العام في الخادم
# School Library - Supervisor (Admin) Creation Script
# =======================================================

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$ROOT_DIR"

if ! command -v node >/dev/null 2>&1; then
  echo "❌ خطأ: Node.js غير مثبت في البيئة."
  exit 1
fi

echo "======================================================="
echo "   تشغيل سكربت إنشاء المشرف العام (Supervisor Setup)   "
echo "======================================================="

npx tsx "$SCRIPT_DIR/create-admin.ts" "$@"
