import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import readline from 'readline';
import { db } from '../server/db.ts';

dotenv.config();

function prompt(query: string): Promise<string> {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  return new Promise((resolve) =>
    rl.question(query, (ans) => {
      rl.close();
      resolve(ans.trim());
    })
  );
}

async function main() {
  if (process.argv.includes('--help') || process.argv.includes('-h')) {
    console.log('====================================================');
    console.log('  سكربت إنشاء حساب المشرف العام (Admin / Supervisor) ');
    console.log('====================================================');
    console.log('الاستخدام:');
    console.log('  ./create-admin.sh [اسم_المستخدم] [كلمة_المرور] [الاسم_الكامل] [البريد_الإلكتروني]\n');
    console.log('أمثلة:');
    console.log('  ./create-admin.sh supervisor 123456 "المشرف العام" admin@school.edu.sa');
    console.log('  أو قم بتشغيل: ./create-admin.sh بدون مدخلات للإدخال التفاعلي خطوة بخطوة.\n');
    console.log('* ملاحظة: حساب المشرف العام يملك الصلاحيات العليا ويتم إنشاؤه حصرياً عبر هذا السكربت.');
    console.log('====================================================');
    process.exit(0);
  }

  console.log('====================================================');
  console.log('  نظام إدارة المكتبة المدرسية - سكربت إنشاء حساب المشرف');
  console.log('====================================================\n');

  let username = process.argv[2];
  let password = process.argv[3];
  let fullName = process.argv[4];
  let email = process.argv[5];
  let role = process.argv[6] || 'admin';

  if (!username) {
    username = await prompt('أدخل اسم المستخدم للمشرف (Username): ');
  }
  if (!password) {
    password = await prompt('أدخل كلمة المرور (Password): ');
  }
  if (!fullName) {
    fullName = await prompt('أدخل الاسم الكامل للمشرف (Full Name): ');
  }
  if (!email) {
    email = await prompt('أدخل البريد الإلكتروني (اختياري): ');
  }

  if (!username || !password || !fullName) {
    console.error('❌ خطأ: اسم المستخدم وكلمة المرور والاسم الكامل حقول مطلوبة.');
    process.exit(1);
  }

  const validRoles = ['admin', 'manager', 'librarian'];
  if (!validRoles.includes(role)) {
    role = 'admin';
  }

  try {
    console.log('\nجاري الاتصال والتحقق من الحساب...');
    await db.init();

    // Check if user exists
    const existing = await db.getUserByUsername(username);
    const passwordHash = await bcrypt.hash(password, 10);

    if (existing) {
      console.log(`⚠️ اسم المستخدم "${username}" موجود بالفعل.`);
      const confirm = await prompt('هل ترغب في ترقية الحساب وتحديث كلمة المرور؟ (y/n): ');
      if (confirm.toLowerCase() === 'y' || confirm.toLowerCase() === 'نعم') {
        await db.updateUserRoleAndPassword(existing.id, role as 'admin' | 'manager' | 'librarian', passwordHash, fullName, email);
        console.log(`✅ تم تحديث حساب "${username}" بنجاح بصلاحية: ${role}!`);
      } else {
        console.log('تم الإلغاء.');
        process.exit(0);
      }
    } else {
      const newUser = await db.createUser({
        username,
        password_hash: passwordHash,
        full_name: fullName,
        email: email || `${username}@school.edu.sa`,
        role: role as 'admin' | 'manager' | 'librarian',
        student_id: 'STAFF-' + Math.floor(1000 + Math.random() * 9000),
        status: 'active',
        max_borrow_limit: 10,
      });

      console.log('\n====================================================');
      console.log('🎉 تم إنشاء الحساب الإداري بنجاح!');
      console.log('----------------------------------------------------');
      console.log(`- اسم المستخدم: ${newUser.username}`);
      console.log(`- الاسم: ${newUser.full_name}`);
      console.log(`- الصلاحية: ${newUser.role === 'admin' ? 'مشرف عام (Admin)' : newUser.role === 'manager' ? 'مسؤول (Manager)' : 'أمين مكتبة (Librarian)'}`);
      console.log('----------------------------------------------------');
      console.log('يمكنك الآن تسجيل الدخول مباشرة من صفحة الدخول في الموقع.');
      console.log('====================================================\n');
    }
  } catch (err: any) {
    console.error('❌ حدث خطأ أثناء إنشاء الحساب:', err.message);
    process.exit(1);
  }

  process.exit(0);
}

main();
