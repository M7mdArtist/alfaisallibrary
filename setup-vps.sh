#!/usr/bin/env bash
# ==============================================================================
# سكربت التثبيت والإعداد الشامل لنظام المكتبة المدرسية على سيرفر VPS (Ubuntu / Debian)
# يقوم بإعداد MySQL، واستيراد الجداول، وتثبيت الحزم، وإنشاء أول حساب مدير
# الاستخدام:
#   chmod +x setup-vps.sh
#   sudo ./setup-vps.sh
# ==============================================================================

set -e

echo "=========================================================="
echo "   مرحباً بك في معالج تثبيت نظام المكتبة المدرسية على VPS"
echo "=========================================================="

# 1. تحديث الحزم وتثبيت الأساسيات
echo "📦 [1/6] فحص وتثبيت البرمجيات المطلوبة (curl, git, build-essential)..."
apt-get update -y
apt-get install -y curl git build-essential

# 2. فحص وتثبيت Node.js (v20)
if ! command -v node &> /dev/null; then
    echo "📦 [2/6] تثبيت Node.js v20..."
    curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
    apt-get install -y nodejs
else
    echo "✅ [2/6] Node.js متوفر بالفعل: $(node -v)"
fi

# 3. فحص وتثبيت خادم MySQL إذا لم يكن موجوداً
if ! command -v mysql &> /dev/null; then
    echo "📦 [3/6] تثبيت MySQL Server..."
    apt-get install -y mysql-server
    systemctl start mysql
    systemctl enable mysql
else
    echo "✅ [3/6] MySQL Server متوفر."
fi

# 4. تثبيت اعتماديات المشروع
echo "📦 [4/6] تثبيت حزم npm للمشروع..."
npm install

# 5. بناء واجهة التطبيق للإنتاج
echo "⚙️ [5/6] بناء التطبيق للإنتاج (npm run build)..."
npm run build

# 6. استيراد مخطط قاعدة البيانات
echo "🗄️ [6/6] استيراد جداول المكتبة إلى MySQL..."
read -p "أدخل اسم مستخدم MySQL [الافتراضي: root]: " DB_USER
DB_USER=${DB_USER:-root}

read -s -p "أدخل كلمة مرور MySQL (اتركها فارغة إذا لم تكن مخصصة): " DB_PASS
echo ""

if [ -z "$DB_PASS" ]; then
    mysql -u "$DB_USER" < schema.sql || echo "⚠️ إذا واجهت خطأ صلاحيات، تأكد من إعداد كلمة مرور MySQL"
else
    mysql -u "$DB_USER" -p"$DB_PASS" < schema.sql
fi

# إعداد ملف .env
if [ ! -f ".env" ]; then
    RAND_SECRET=$(openssl rand -hex 32 2>/dev/null || head -c 32 /dev/urandom | od -An -tx1 | tr -d ' \n')
    cat <<EOF > .env
PORT=3000
NODE_ENV=production
APP_URL=https://alfaisallibrary.com
SESSION_SECRET=$RAND_SECRET
MYSQL_HOST=localhost
MYSQL_PORT=3306
MYSQL_USER=$DB_USER
MYSQL_PASSWORD=$DB_PASS
MYSQL_DATABASE=school_library
EOF
    echo "✅ تم إنشاء ملف .env بنجاح."
fi

# تثبيت PM2 لإبقاء الموقع يعمل في الخلفية بشكل دائم
if ! command -v pm2 &> /dev/null; then
    echo "🚀 تثبيت PM2 لتشغيل الموقع في الخلفية بشكل دائم..."
    npm install -g pm2
fi

pm2 delete school-library 2>/dev/null || true
NODE_ENV=production pm2 start dist/server.cjs --name "school-library" --update-env
pm2 save
pm2 startup || true

echo ""
echo "=========================================================="
echo "🎉 اكتمل التثبيت بنجاح! الموقع يعمل الآن على المنفذ 3000."
echo "يمكنك الوصول إليه عبر: http://YOUR_VPS_IP:3000"
echo ""
echo "لإنشاء حساب المشرف الأول الآن، قم بتشغيل:"
echo "  ./create-admin.sh"
echo "=========================================================="
