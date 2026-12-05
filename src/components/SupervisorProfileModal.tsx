import React from 'react';
import { X, ShieldCheck } from 'lucide-react';
import { User as UserType } from '../types';
import { getUserRoleLabel } from '../utils/userRoles';
import { AvatarUploaderControl } from './AvatarUploaderControl';

interface SupervisorProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: UserType | null;
  onUpdateUser: (user: UserType) => void;
}

export const SupervisorProfileModal: React.FC<SupervisorProfileModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  onUpdateUser,
}) => {
  if (!isOpen || !currentUser) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 dark:bg-slate-950/80 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl max-w-lg w-full overflow-hidden shadow-2xl border border-slate-200 dark:border-slate-800 animate-in slide-in-from-bottom sm:slide-in-from-bottom-0 sm:zoom-in-95 duration-200 max-h-[92dvh] flex flex-col">
        {/* Header */}
        <div className="bg-slate-900 dark:bg-slate-950 text-white p-4 sm:p-5 flex items-center justify-between border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-blue-400 shrink-0" />
            <div>
              <h3 className="text-sm sm:text-base font-bold text-white">الملف الشخصي والصورة الشخصية</h3>
              <p className="text-[11px] text-slate-400">تحديث الصورة الشخصية لحسابك الإداري</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white w-10 h-10 sm:w-8 sm:h-8 flex items-center justify-center rounded-full hover:bg-white/10 transition cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1 overscroll-contain">
          <AvatarUploaderControl user={currentUser} onUserUpdated={onUpdateUser} />

          <div className="grid grid-cols-1 xs:grid-cols-2 gap-3 text-xs bg-slate-50 dark:bg-slate-800/50 p-3.5 rounded-2xl border border-slate-200/70 dark:border-slate-700">
            <div>
              <span className="text-slate-400 block text-[10px]">الاسم الكامل</span>
              <strong className="text-slate-900 dark:text-slate-100">{currentUser.full_name}</strong>
            </div>
            <div>
              <span className="text-slate-400 block text-[10px]">الصفة / الرتبة</span>
              <strong className="text-blue-700 dark:text-blue-300">{getUserRoleLabel(currentUser)}</strong>
            </div>
            <div>
              <span className="text-slate-400 block text-[10px]">اسم المستخدم</span>
              <strong className="font-mono text-slate-900 dark:text-slate-100">{currentUser.username}</strong>
            </div>
            <div>
              <span className="text-slate-400 block text-[10px]">السجل المدني / الوظيفي</span>
              <strong className="font-mono text-slate-900 dark:text-slate-100">{currentUser.student_id || '-'}</strong>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="bg-slate-50 dark:bg-slate-800/60 px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 flex justify-end shrink-0 safe-bottom">
          <button
            type="button"
            onClick={onClose}
            className="bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-700 text-white text-xs font-bold px-5 py-2.5 sm:py-2 rounded-xl transition cursor-pointer"
          >
            إغلاق
          </button>
        </div>
      </div>
    </div>
  );
};
