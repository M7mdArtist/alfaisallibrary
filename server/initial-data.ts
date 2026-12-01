import bcrypt from 'bcryptjs';

export const INITIAL_CATEGORIES: any[] = [];

export const INITIAL_BOOKS: any[] = [];

export async function getSeedUsers(): Promise<any[]> {
  const adminPasswordHash = await bcrypt.hash('admin', 10);
  return [
    {
      id: 1,
      username: 'admin',
      password_hash: adminPasswordHash,
      full_name: 'مسؤول المكتبة',
      role: 'manager',
      student_id: 'admin',
      grade_section: 'مسؤولية المكتبة',
      barcode: 'STAFF-admin',
      email: 'admin@school.edu.sa',
      status: 'active',
      max_borrow_limit: 20,
      created_at: new Date().toISOString()
    }
  ];
}

export const INITIAL_BORROW_REQUESTS: any[] = [];

export const INITIAL_BORROW_RECORDS: any[] = [];

