import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { db } from '../server/db.ts';

export interface TempAdminAccount {
  id: number;
  username: string;
  password: string;
  fullName: string;
  email: string;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Creates a temporary Super Admin account exclusively for the local E2E test run.
 * Also ensures the running local Express server reloads the user store before login tests begin.
 */
export async function createTemporarySuperAdmin(baseUrl: string): Promise<TempAdminAccount> {
  await db.init();

  const suffix = `${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`;
  const username = `e2e_admin_${suffix}`;
  const password = `E2e@${crypto.randomBytes(8).toString('hex')}!`;
  const fullName = 'مشرف الاختبار المؤقت (E2E)';
  const email = `${username}@local.test`;

  const passwordHash = await bcrypt.hash(password, 10);
  const created = await db.createUser({
    username,
    password_hash: passwordHash,
    full_name: fullName,
    email,
    role: 'admin',
    student_id: `E2E-${Date.now().toString().slice(-6)}`,
    status: 'active',
    login_enabled: true,
    max_borrow_limit: 10,
  });

  // Give the running server up to ~2.5s to notice local-library-db.json mtime change (1.5s debounce in db.ts)
  await sleep(1700);

  // Verify the account can be authenticated against the running server (non-destructive preflight)
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const res = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      if (res.ok) {
        return { id: created.id, username, password, fullName, email };
      }
    } catch {
      // Retry shortly if server is reloading
    }
    await sleep(600);
  }

  return { id: created.id, username, password, fullName, email };
}

/**
 * Permanently deletes the temporary Super Admin account and any leftover E2E test artifacts.
 */
export async function cleanupTemporarySuperAdmin(account: TempAdminAccount | null): Promise<void> {
  if (!account) return;
  try {
    await db.init();
    const res = await db.deletePatron(account.id, {
      id: -1,
      role: 'admin',
      name: 'E2E Test Runner Cleanup',
    });
    if (res.success) {
      console.log(`🧹 تم حذف حساب المشرف العام المؤقت (${account.username}) بنجاح.`);
    } else {
      console.warn(`⚠️ تعذر حذف حساب المشرف المؤقت (${account.username}): ${res.error || 'غير معروف'}`);
    }

    // Remove any leftover E2E test books created during interrupted/failed runs
    const allBooks = await db.getBooks();
    const e2eBooks = allBooks.filter((b) => /^كتاب (اختبار آلي|معدل) E2E /.test(b.title || ''));
    for (const book of e2eBooks) {
      await db.deleteBook(book.id, {
        id: -1,
        role: 'admin',
        name: 'E2E Test Runner Cleanup',
      });
      console.log(`🧹 تم تنظيف كتاب الاختبار المتبقي: ${book.title}`);
    }
  } catch (err: any) {
    console.error('❌ خطأ أثناء تنظيف حساب المشرف المؤقت:', err?.message || err);
  }
}
