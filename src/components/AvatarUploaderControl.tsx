import React, { useRef, useState } from 'react';
import { Camera, Trash2, Upload, Loader2, CheckCircle2, AlertCircle } from 'lucide-react';
import { User as UserType } from '../types';
import { processAvatarFile } from '../utils/avatar';
import { getStoredAuthHeaders } from '../utils/authInterceptor';
import { UserAvatar } from './UserAvatar';

interface AvatarUploaderControlProps {
  user: UserType;
  onUserUpdated?: (updatedUser: UserType) => void;
  compact?: boolean;
}

export const AvatarUploaderControl: React.FC<AvatarUploaderControlProps> = ({
  user,
  onUserUpdated,
  compact = false,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const saveAvatarToServer = async (nextAvatarUrl: string) => {
    const res = await fetch('/api/auth/avatar', {
      method: 'PUT',
      headers: {
        ...getStoredAuthHeaders(),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        userId: user.id,
        avatar_url: nextAvatarUrl,
      }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (res.status === 401) {
        throw new Error(data.error || 'انتهت صلاحية الجلسة، يرجى تسجيل الخروج ثم إعادة تسجيل الدخول لتحديث صورتك الشخصية.');
      }
      throw new Error(data.error || 'تعذر حفظ الصورة الشخصية');
    }

    if (data.user && onUserUpdated) {
      onUserUpdated(data.user);
    }
    return data.message || (nextAvatarUrl ? 'تم تحديث الصورة الشخصية بنجاح!' : 'تم حذف الصورة الشخصية.');
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setIsUploading(true);
    setFeedback(null);
    try {
      const processedDataUrl = await processAvatarFile(file);
      const msg = await saveAvatarToServer(processedDataUrl);
      setFeedback({ type: 'success', text: msg });
      setTimeout(() => setFeedback(null), 3500);
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'حدث خطأ أثناء رفع الصورة' });
    } finally {
      setIsUploading(false);
    }
  };

  const handleRemoveAvatar = async () => {
    setIsUploading(true);
    setFeedback(null);
    try {
      const msg = await saveAvatarToServer('');
      setFeedback({ type: 'success', text: msg });
      setTimeout(() => setFeedback(null), 3500);
    } catch (err: any) {
      setFeedback({ type: 'error', text: err?.message || 'تعذر إزالة الصورة' });
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div className={compact ? 'space-y-2' : 'bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700 rounded-2xl p-4 space-y-3'}>
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleFileChange}
        className="hidden"
      />

      <div className="flex flex-col sm:flex-row items-center gap-4">
        <div className="relative group shrink-0">
          <UserAvatar
            user={user}
            sizeClass={compact ? 'w-14 h-14' : 'w-20 h-20'}
            roundedClass="rounded-2xl"
            textClass={compact ? 'text-xl font-bold' : 'text-2xl font-bold'}
            className="ring-2 ring-white dark:ring-slate-800 shadow-md"
          />
          <button
            type="button"
            disabled={isUploading}
            onClick={() => fileInputRef.current?.click()}
            title="تغيير الصورة الشخصية"
            className="absolute -bottom-1.5 -left-1.5 w-7 h-7 rounded-full bg-blue-600 hover:bg-blue-700 text-white flex items-center justify-center shadow-md border-2 border-white dark:border-slate-900 transition cursor-pointer disabled:opacity-60"
          >
            {isUploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Camera className="w-3.5 h-3.5" />}
          </button>
        </div>

        <div className="flex-1 text-center sm:text-right space-y-2">
          <div>
            <h4 className="text-xs font-bold text-slate-800 dark:text-slate-100">الصورة الشخصية للحساب</h4>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              اختر صورة شخصية (PNG أو JPG أو WebP) ليتم عرضها في ملفك الشخصي وبطاقة المكتبة.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
            <button
              type="button"
              disabled={isUploading}
              onClick={() => fileInputRef.current?.click()}
              className="bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold px-3.5 py-2 rounded-xl transition flex items-center gap-1.5 shadow-2xs cursor-pointer disabled:opacity-60"
            >
              {isUploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
              <span>{user.avatar_url ? 'تغيير الصورة' : 'رفع صورة شخصية'}</span>
            </button>

            {user.avatar_url && (
              <button
                type="button"
                disabled={isUploading}
                onClick={handleRemoveAvatar}
                className="bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/70 text-xs font-bold px-3 py-2 rounded-xl transition flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>إزالة الصورة</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-2.5 rounded-xl border text-xs font-bold flex items-center gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200 border-emerald-200 dark:border-emerald-800/60'
              : 'bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-200 border-rose-200 dark:border-rose-800/60'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}
    </div>
  );
};
