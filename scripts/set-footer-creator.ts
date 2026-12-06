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
    console.log('  تحديد اسم المنشئ في التذييل (عربي يمين / إنجليزي يسار)');
    console.log('====================================================');
    console.log('الاستخدام:');
    console.log('  ./set-creator.sh');
    console.log('  ./set-creator.sh "الاسم بالعربي" "English Name"');
    console.log('  ./set-creator.sh --clear   (لمسح الأسماء المحفوظة)\n');
    console.log('====================================================');
    process.exit(0);
  }

  console.log('====================================================');
  console.log('  مكتبة ثانوية الفيصل - إعداد اسم المنشئ في التذييل');
  console.log('====================================================\n');

  try {
    await db.init();
    const current = await db.getSettings();
    const currentAr = String(current.footer_creator_ar || '').trim();
    const currentEn = String(current.footer_creator_en || '').trim();

    if (process.argv.includes('--clear')) {
      await db.updateSettings(
        { footer_creator_ar: '', footer_creator_en: '' },
        { role: 'system', name: 'الخادم (CLI)' }
      );
      console.log('✅ تم مسح اسم المنشئ بالعربي والإنجليزي من التذييل بنجاح.');
      await new Promise((r) => setTimeout(r, 150));
      process.exit(0);
    }

    if (currentAr || currentEn) {
      console.log('القيم الحالية المحفوظة:');
      console.log(`  • يمين (عربي): ${currentAr || '(فارغ)'}`);
      console.log(`  • يسار (إنجليزي): ${currentEn || '(فارغ)'}\n`);
    }

    const argAr = process.argv[2];
    const argEn = process.argv[3];

    let nextAr = argAr !== undefined ? argAr.trim() : '';
    let nextEn = argEn !== undefined ? argEn.trim() : '';

    if (argAr === undefined) {
      const hintAr = currentAr ? ` [الحالي: ${currentAr} — اضغط Enter للإبقاء عليه]` : '';
      const inputAr = await prompt(`أدخل الاسم بالعربي (يظهر يمين التذييل)${hintAr}: `);
      nextAr = inputAr || currentAr;
    }

    if (argEn === undefined) {
      const hintEn = currentEn ? ` [الحالي: ${currentEn} — اضغط Enter للإبقاء عليه]` : '';
      const inputEn = await prompt(`أدخل الاسم بالإنجليزي (يظهر يسار التذييل)${hintEn}: `);
      nextEn = inputEn || currentEn;
    }

    if (!nextAr && !nextEn) {
      console.error('❌ لم يتم إدخال أي اسم بالعربي أو الإنجليزي. لم يتم إجراء أي تعديل.');
      process.exit(1);
    }

    await db.updateSettings(
      {
        footer_creator_ar: nextAr,
        footer_creator_en: nextEn,
      },
      { role: 'system', name: 'الخادم (CLI)' }
    );

    console.log('\n====================================================');
    console.log('✅ تم تحديث تذييل الموقع بنجاح!');
    console.log('----------------------------------------------------');
    console.log(`- يمين التذييل (عربي):  تم إنشاؤه بواسطة ${nextAr || '(غير محدد)'}`);
    console.log(`- يسار التذييل (إنجليزي): Created by ${nextEn || '(غير محدد)'}`);
    console.log('----------------------------------------------------');
    console.log('سيظهر التحديث مباشرة في الموقع دون الحاجة لإعادة البناء.');
    console.log('====================================================\n');

    await new Promise((r) => setTimeout(r, 150));
    process.exit(0);
  } catch (err: any) {
    console.error('❌ حدث خطأ أثناء تحديث التذييل:', err?.message || err);
    process.exit(1);
  }
}

main();
