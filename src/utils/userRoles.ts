import { User, UserRole } from '../types';

export interface RoleAwareUser {
  role?: UserRole | string;
  is_teacher?: boolean;
  is_search_only?: boolean;
  grade_section?: string;
}

export function isTeacherAccount(user?: RoleAwareUser | null): boolean {
  if (!user) return false;
  return user.role === 'teacher' || Boolean(user.is_teacher);
}

export function isStudentAccount(user?: RoleAwareUser | null): boolean {
  if (!user) return false;
  return user.role === 'student' && !user.is_teacher;
}

export function getUserRoleLabel(user?: RoleAwareUser | null): string {
  if (!user) return 'طالب';
  if (user.is_search_only || user.role === 'search_only') {
    return 'حساب بحث فقط';
  }
  const hasTeacherFlag = Boolean(user.is_teacher);
  switch (user.role) {
    case 'admin':
      return hasTeacherFlag ? 'مشرف عام · معلم' : 'مشرف عام';
    case 'manager':
      return hasTeacherFlag ? 'مسؤول المكتبة · معلم' : 'مسؤول المكتبة';
    case 'librarian':
      return hasTeacherFlag ? 'موظف إعارة · معلم' : 'موظف إعارة';
    case 'teacher':
      return 'معلم';
    case 'student':
      return hasTeacherFlag ? 'معلم' : 'طالب';
    default:
      return hasTeacherFlag ? 'معلم' : 'طالب';
  }
}

export function getStudentGradeDisplay(user?: RoleAwareUser | null): string {
  if (!user) return '';
  if (!isStudentAccount(user)) return '';
  return (user.grade_section || '').trim();
}
