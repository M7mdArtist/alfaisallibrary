import React, { useState, useEffect } from 'react';
import { User, Lock, Mail, Phone, BookOpen, ShieldCheck, Check, AlertCircle, RefreshCw, LogIn, UserPlus, Shield, BookCheck, Sparkles } from 'lucide-react';
import { User as UserType } from '../types';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialMode?: 'login' | 'register';
  onLoginSuccess: (user: UserType) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  initialMode = 'login',
  onLoginSuccess,
}) => {
  const [mode, setMode] = useState<'login' | 'register' | 'setup'>(initialMode);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [checkingStatus, setCheckingStatus] = useState(false);
  const [isSystemEmpty, setIsSystemEmpty] = useState<boolean | null>(null);

  // Login inputs
  const [loginUsername, setLoginUsername] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Register student inputs
  const [regFullName, setRegFullName] = useState('');
  const [regStudentId, setRegStudentId] = useState('');
  const [regCivilId, setRegCivilId] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regGrade, setRegGrade] = useState('أول ثانوي');
  const [regSection, setRegSection] = useState('1');
  const [regPhone, setRegPhone] = useState('');
  const [regRole, setRegRole] = useState<'student' | 'teacher'>('student');

  // First-time Setup inputs (Librarian or Manager)
  const [setupFullName, setSetupFullName] = useState('');
  const [setupUsername, setSetupUsername] = useState('');
  const [setupPassword, setSetupPassword] = useState('');
  const [setupRole, setSetupRole] = useState<'librarian' | 'manager'>('librarian');
  const [setupCivilId, setSetupCivilId] = useState('');
  const [setupPhone, setSetupPhone] = useState('');

  // Check system status on modal open
  useEffect(() => {
    if (!isOpen) return;

    let isMounted = true;
    setCheckingStatus(true);

    fetch('/api/auth/system-status')
      .then((res) => (res.ok ? res.json() : { totalUsers: 1 }))
      .then((data) => {
        if (!isMounted) return;
        const empty = data.totalUsers === 0;
        setIsSystemEmpty(empty);
        if (empty) {
          setMode('setup');
        } else if (mode === 'setup') {
          setMode('login');
        }
      })
      .catch(() => {
        if (isMounted) setIsSystemEmpty(false);
      })
      .finally(() => {
        if (isMounted) setCheckingStatus(false);
      });

    return () => {
      isMounted = false;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setErrorMsg(null);

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: loginUsername.trim(),
          password: loginPassword,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        if (data.error && data.error.includes('موقوف')) {
          throw new Error('الحساب موقوف حاليًا الرجاء مراجعة مسؤول المكتبة');
        }
        throw new Error(data.error || 'فشل تسجيل الدخول');
      }

      if (data.token) {
        localStorage.setItem('faisal_library_token', data.token);
      }
      onLoginSuccess(data.user);
      onClose();
    } catch (err: any) {
      if (err.message && err.message.includes('موقوف')) {
        setErrorMsg('الحساب موقوف حاليًا الرجاء مراجعة مسؤول المكتبة');
      } else {
        setErrorMsg(err.message);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setErrorMsg(null);

    if (!regStudentId.trim()) {
      setErrorMsg('يرجى إدخال اسم المستخدم');
      setIsSubmitting(false);
      return;
    }

    try {
      const gradeSectionStr = `${regGrade} - شعبة ${regSection}`;
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: regStudentId.trim(),
          password: regPassword,
          full_name: regFullName.trim(),
          student_id: regCivilId.trim() || regStudentId.trim(),
          grade_section: gradeSectionStr,
          phone: regPhone.trim(),
          role: regRole,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'فشل تسجيل حساب المستعير');
      }

      onLoginSuccess(data.user);
      onClose();
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSetupFirstAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setErrorMsg(null);

    if (!setupFullName.trim() || !setupUsername.trim() || !setupPassword.trim()) {
      setErrorMsg('يرجى ملء جميع الحقول المطلوبة (الاسم الكامل، اسم المستخدم، كلمة المرور)');
      setIsSubmitting(false);
      return;
    }

    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: setupUsername.trim(),
          password: setupPassword,
          full_name: setupFullName.trim(),
          role: setupRole,
          student_id: setupCivilId.trim() || setupUsername.trim(),
          phone: setupPhone.trim(),
          grade_section: setupRole === 'manager' ? 'مسؤولية المكتبة' : 'أمانة المكتبة',
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'تعذر إنشاء الحساب الإداري');
      }

      onLoginSuccess(data.user);
      onClose();
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white rounded-t-3xl sm:rounded-2xl max-w-md w-full shadow-2xl overflow-hidden border border-slate-200 animate-in slide-in-from-bottom sm:slide-in-from-bottom-0 sm:zoom-in-95 duration-200 max-h-[92vh] flex flex-col">
        {/* Modal Top Header */}
        <div className="bg-slate-900 text-white p-4 sm:p-5 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center text-white shrink-0">
              <BookOpen className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">نظام إدارة المكتبة المدرسية</h3>
              <p className="text-[11px] text-slate-400">
                {isSystemEmpty ? 'تهيئة النظام لأول مرة' : 'بوابة الدخول والاستعارة'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white w-8 h-8 flex items-center justify-center rounded-full hover:bg-white/10 text-base cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Mode Switch Tabs (If system is not empty) */}
        {!isSystemEmpty ? (
          <div className="flex border-b border-slate-200 bg-slate-50 text-xs font-bold shrink-0">
            <button
              onClick={() => {
                setMode('login');
                setErrorMsg(null);
              }}
              className={`flex-1 py-3 text-center transition flex items-center justify-center gap-1.5 cursor-pointer ${
                mode === 'login'
                  ? 'bg-white text-blue-600 border-b-2 border-blue-600 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <LogIn className="w-4 h-4" />
              <span>تسجيل الدخول</span>
            </button>
            <button
              onClick={() => {
                setMode('register');
                setErrorMsg(null);
              }}
              className={`flex-1 py-3 text-center transition flex items-center justify-center gap-1.5 cursor-pointer ${
                mode === 'register'
                  ? 'bg-white text-emerald-600 border-b-2 border-emerald-600 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <UserPlus className="w-4 h-4" />
              <span>إنشاء حساب جديد</span>
            </button>
          </div>
        ) : (
          <div className="bg-blue-50/70 border-b border-blue-100 p-3.5 px-5 flex items-center gap-2.5 text-blue-900 text-xs shrink-0">
            <Sparkles className="w-4 h-4 text-blue-600 shrink-0" />
            <div>
              <span className="font-bold block">الموقع جاهز للاستخدام</span>
              <span className="text-[11px] text-blue-700">قم بإنشاء حسابك الإداري الأول (مسؤول أو موظف إعارة) للبدء في إدارة الكتب والمستعيرين. لإنشاء حساب المشرف العام، استخدم السكربت عبر الطرفية.</span>
            </div>
          </div>
        )}

        <div className="p-4 sm:p-6 space-y-4 overflow-y-auto flex-1 overscroll-contain safe-bottom">
          {errorMsg && (
            <div id="auth-error-alert" className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
              <span id="auth-error-message">{errorMsg}</span>
            </div>
          )}

          {/* SETUP FIRST ADMIN FORM (Shown when system has 0 users) */}
          {mode === 'setup' && (
            <form onSubmit={handleSetupFirstAdmin} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">نوع الحساب الإداري الأول *</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setSetupRole('librarian')}
                    className={`p-2.5 rounded-xl border text-right font-medium transition cursor-pointer flex items-center gap-2 ${
                      setupRole === 'librarian'
                        ? 'border-blue-600 bg-blue-50 text-blue-900 font-bold'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <BookCheck className="w-4 h-4 text-blue-600" />
                    <div>
                      <span className="block text-xs">موظف إعارة</span>
                      <span className="text-[10px] text-slate-400 font-normal">إدارة الفهرس والإعارة</span>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSetupRole('manager')}
                    className={`p-2.5 rounded-xl border text-right font-medium transition cursor-pointer flex items-center gap-2 ${
                      setupRole === 'manager'
                        ? 'border-amber-600 bg-amber-50 text-amber-900 font-bold'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <ShieldCheck className="w-4 h-4 text-amber-600" />
                    <div>
                      <span className="block text-xs">مسؤول المكتبة</span>
                      <span className="text-[10px] text-slate-400 font-normal">صلاحيات إشراف ومتابعة</span>
                    </div>
                  </button>
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">الاسم الكامل *</label>
                <input
                  type="text"
                  value={setupFullName}
                  onChange={(e) => setSetupFullName(e.target.value)}
                  placeholder="أدخل الاسم الكامل"
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-900 outline-none focus:bg-white focus:ring-2 focus:ring-blue-600"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">اسم المستخدم للدخول *</label>
                  <input
                    type="text"
                    value={setupUsername}
                    onChange={(e) => setSetupUsername(e.target.value)}
                    placeholder="أدخل اسم المستخدم"
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-900 outline-none focus:bg-white focus:ring-2 focus:ring-blue-600 font-mono"
                    required
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">كلمة المرور *</label>
                  <input
                    type="password"
                    value={setupPassword}
                    onChange={(e) => setSetupPassword(e.target.value)}
                    placeholder="اختر كلمة مرور"
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-900 outline-none focus:bg-white focus:ring-2 focus:ring-blue-600 font-mono"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">السجل المدني (اختياري)</label>
                  <input
                    type="text"
                    value={setupCivilId}
                    onChange={(e) => setSetupCivilId(e.target.value)}
                    placeholder="أدخل السجل المدني"
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-900 outline-none focus:bg-white focus:ring-2 focus:ring-blue-600 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">رقم الجوال (اختياري)</label>
                  <input
                    type="text"
                    value={setupPhone}
                    onChange={(e) => setSetupPhone(e.target.value)}
                    placeholder="05xxxxxxxx"
                    className="w-full bg-slate-50 border border-slate-300 rounded-lg px-3 py-2 text-slate-900 outline-none focus:bg-white focus:ring-2 focus:ring-blue-600 font-mono"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-2.5 rounded-lg shadow-sm transition flex items-center justify-center gap-2 disabled:bg-slate-400 cursor-pointer pt-2"
              >
                {isSubmitting ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                <span>إنشاء الحساب وبدء الاستخدام</span>
              </button>
            </form>
          )}

          {/* LOGIN FORM */}
          {mode === 'login' && !isSystemEmpty && (
            <form onSubmit={handleLogin} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">اسم المستخدم</label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="input-auth-username"
                    type="text"
                    value={loginUsername}
                    onChange={(e) => setLoginUsername(e.target.value)}
                    placeholder="أدخل اسم المستخدم"
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl pr-9 pl-3 py-2.5 sm:py-2 text-base sm:text-xs text-slate-900 outline-none focus:bg-white focus:ring-2 focus:ring-blue-600"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">كلمة المرور</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="input-auth-password"
                    type="password"
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="كلمة المرور"
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl pr-9 pl-3 py-2.5 sm:py-2 text-base sm:text-xs text-slate-900 outline-none focus:bg-white focus:ring-2 focus:ring-blue-600 font-mono"
                    required
                  />
                </div>
              </div>

              <button
                id="btn-auth-submit-login"
                type="submit"
                disabled={isSubmitting}
                className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 sm:py-2.5 rounded-xl shadow-sm transition flex items-center justify-center gap-2 disabled:bg-slate-400 cursor-pointer text-xs sm:text-sm"
              >
                {isSubmitting ? <RefreshCw className="w-4 h-4 animate-spin" /> : <LogIn className="w-4 h-4" />}
                <span>تسجيل الدخول</span>
              </button>
            </form>
          )}

          {/* REGISTER FORM (For Borrowers / Students) */}
          {mode === 'register' && !isSystemEmpty && (
            <form onSubmit={handleRegister} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">الاسم الكامل للطالب / المستعير *</label>
                <input
                  id="input-reg-fullname"
                  type="text"
                  value={regFullName}
                  onChange={(e) => setRegFullName(e.target.value)}
                  placeholder="أدخل الاسم الكامل"
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2.5 sm:py-2 text-base sm:text-xs text-slate-900 outline-none focus:bg-white focus:ring-2 focus:ring-emerald-500"
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">اسم المستخدم *</label>
                  <input
                    id="input-reg-student-id"
                    type="text"
                    value={regStudentId}
                    onChange={(e) => setRegStudentId(e.target.value)}
                    placeholder="أدخل اسم المستخدم"
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2.5 sm:py-2 text-base sm:text-xs text-slate-900 outline-none focus:bg-white focus:ring-2 focus:ring-emerald-500 font-mono"
                    required
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">كلمة المرور *</label>
                  <input
                    id="input-reg-password"
                    type="password"
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    placeholder="كلمة المرور"
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2.5 sm:py-2 text-base sm:text-xs text-slate-900 outline-none focus:bg-white focus:ring-2 focus:ring-emerald-500 font-mono"
                    required
                  />
                </div>
              </div>

              {/* Grade and Section selectors */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">الصف الدراسي (1 إلى 3) *</label>
                  <select
                    id="select-reg-grade"
                    value={regGrade}
                    onChange={(e) => setRegGrade(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2.5 sm:py-2 text-base sm:text-xs text-slate-900 outline-none focus:bg-white focus:ring-2 focus:ring-emerald-500 font-bold"
                  >
                    <option value="الصف 1 (الأول الثانوي)">الصف 1 (الأول الثانوي)</option>
                    <option value="الصف 2 (الثاني الثانوي)">الصف 2 (الثاني الثانوي)</option>
                    <option value="الصف 3 (الثالث الثانوي)">الصف 3 (الثالث الثانوي)</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">الشعبة (1 إلى 6) *</label>
                  <select
                    id="select-reg-section"
                    value={regSection}
                    onChange={(e) => setRegSection(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2.5 sm:py-2 text-base sm:text-xs text-slate-900 outline-none focus:bg-white focus:ring-2 focus:ring-emerald-500 font-bold"
                  >
                    <option value="1">شعبة 1</option>
                    <option value="2">شعبة 2</option>
                    <option value="3">شعبة 3</option>
                    <option value="4">شعبة 4</option>
                    <option value="5">شعبة 5</option>
                    <option value="6">شعبة 6</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">نوع المستعير</label>
                  <select
                    id="select-reg-role"
                    value={regRole}
                    onChange={(e) => setRegRole(e.target.value as any)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2.5 sm:py-2 text-base sm:text-xs text-slate-900 outline-none focus:bg-white focus:ring-2 focus:ring-emerald-500 font-bold"
                  >
                    <option value="student">طالب</option>
                    <option value="teacher">معلم / كادر مدرسي</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    السجل المدني (اختياري)
                  </label>
                  <input
                    type="text"
                    value={regCivilId}
                    onChange={(e) => setRegCivilId(e.target.value)}
                    placeholder="10xxxxxxxx"
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2.5 sm:py-2 text-base sm:text-xs text-slate-900 outline-none focus:bg-white focus:ring-2 focus:ring-emerald-500 font-mono"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    رقم الجوال (اختياري)
                  </label>
                  <input
                    type="text"
                    value={regPhone}
                    onChange={(e) => setRegPhone(e.target.value)}
                    placeholder="05xxxxxxxx"
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2.5 sm:py-2 text-base sm:text-xs text-slate-900 outline-none focus:bg-white focus:ring-2 focus:ring-emerald-500 font-mono"
                  />
                </div>
              </div>

              <button
                id="btn-auth-submit-register"
                type="submit"
                disabled={isSubmitting}
                className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3 sm:py-2.5 rounded-xl shadow-sm transition flex items-center justify-center gap-2 disabled:bg-slate-400 cursor-pointer mt-2 text-xs sm:text-sm"
              >
                {isSubmitting ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                <span>إنشاء حساب المستعير</span>
              </button>

              <div className="text-[11px] bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-slate-500 space-y-1">
                <p className="text-slate-700 font-medium">
                  • هذا النموذج مخصص لتسجيل حسابات <strong>الطلاب والمعلمين</strong> للاستعارة.
                </p>
                <p className="text-slate-500 text-[10px]">
                  • حسابات الطاقم الإداري (<strong>مسؤول المكتبة</strong> و <strong>موظف الإعارة</strong>) يتم إضافتها بواسطة المشرف العام من داخل لوحة «المستعيرون».
                </p>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
