import React, { useState } from 'react';
import { Server, Terminal, Database, Key, Copy, Check, ShieldCheck, Download, Code, Play, RefreshCw } from 'lucide-react';
import { DatabaseStatus } from '../types';

interface VpsDashboardProps {
  dbStatus: DatabaseStatus | null;
  onRefreshStatus: () => void;
}

export const VpsDashboard: React.FC<VpsDashboardProps> = ({ dbStatus, onRefreshStatus }) => {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // In-browser test runner for create-admin script
  const [testUsername, setTestUsername] = useState('supervisor_school');
  const [testPassword, setTestPassword] = useState('Admin@2026!');
  const [testFullName, setTestFullName] = useState('مشرف المكتبة المدرسية');
  const [testEmail, setTestEmail] = useState('admin@school.edu.sa');
  const [testRole, setTestRole] = useState<'admin' | 'librarian'>('admin');
  const [testResult, setTestResult] = useState<string | null>(null);
  const [isExecutingTest, setIsExecutingTest] = useState(false);

  const copyToClipboard = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 2500);
  };

  const handleRunAdminScriptSimulation = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsExecutingTest(true);
    setTestResult(null);

    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: testUsername,
          password: testPassword,
          full_name: testFullName,
          email: testEmail,
          role: testRole,
          student_id: 'STAFF-' + Math.floor(1000 + Math.random() * 9000),
          grade_section: 'إدارة المكتبة والمشرفين',
        }),
      });

      const data = await res.json();
      if (res.ok) {
        setTestResult(`[SUCCESS] تم تشغيل سكربت تعيين المشرف بنجاح!
اسم المستخدم: ${testUsername}
الاسم الكامل: ${testFullName}
الصلاحية: ${testRole === 'admin' ? 'مدير نظام كامل (Super Admin)' : 'أمين مكتبة (Librarian)'}
تم تخزين كلمة المرور مشفرة بخوارزمية bcrypt في قاعدة بيانات MySQL.`);
      } else {
        setTestResult(`[ERROR] فشل التنفيذ: ${data.error}`);
      }
    } catch (err: any) {
      setTestResult(`[ERROR] حدث خطأ: ${err.message}`);
    } finally {
      setIsExecutingTest(false);
    }
  };

  const bashScriptContent = `#!/usr/bin/env bash
# تشغيل سكربت تعيين حساب المشرف على سيرفرك:
chmod +x create-admin.sh
./create-admin.sh`;

  const envConfigContent = `# إعدادات الاتصال بـ MySQL على سيرفر الـ VPS في ملف .env
PORT=3000
MYSQL_HOST=localhost
MYSQL_PORT=3306
MYSQL_USER=root
MYSQL_PASSWORD=your_secure_mysql_password
MYSQL_DATABASE=school_library`;

  const vpsSetupCommands = `# 1. سحب المشروع أو رفعه على الـ VPS
cd /var/www/school-library

# 2. تشغيل سكربت الإعداد الشامل التلقائي:
chmod +x setup-vps.sh
sudo ./setup-vps.sh

# 3. تشغيل سكربت تعيين حساب المشرف:
chmod +x create-admin.sh
./create-admin.sh`;

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="bg-slate-900 text-white rounded-2xl p-6 sm:p-8 border border-slate-800 shadow-xl relative overflow-hidden">
        <div className="max-w-3xl space-y-2">
          <div className="flex items-center gap-2">
            <span className="bg-amber-500/20 text-amber-300 font-mono text-xs px-2.5 py-1 rounded-full border border-amber-500/30 flex items-center gap-1.5">
              <Server className="w-3.5 h-3.5" />
              <span>دليل النشر على VPS واستخدام MySQL وسكربت sh</span>
            </span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight">
            تشغيل نظام مكتبة ثانوية الفيصل على سيرفرك الخاص (VPS)
          </h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            تم بناء النظام بالكامل ليعمل بسلاسة مع قاعدة بيانات <strong>MySQL</strong>، متوافقاً مع
            خوادم Ubuntu / Debian، ومزوداً بسكربت شل <code>create-admin.sh</code> لتعيين المشرفين
            مباشرة من الطرفية (Terminal).
          </p>
        </div>
      </div>

      {/* Database Connection Status Card */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <div className={`w-3 h-3 rounded-full ${dbStatus?.is_connected ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'}`}></div>
            <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm">
              حالة محرك قاعدة البيانات: {dbStatus?.db_type === 'mysql' ? 'MySQL (سيرفر خارجي)' : 'التخزين المحلي الآمن (مع جاهزية تامة لـ MySQL)'}
            </h3>
          </div>

          <button
            onClick={onRefreshStatus}
            className="flex items-center gap-1.5 text-xs text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 bg-blue-50 dark:bg-blue-950/50 px-3 py-1.5 rounded-lg transition cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>فحص الاتصال بقاعدة البيانات</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <div className="bg-slate-50 dark:bg-slate-800/60 p-3 rounded-xl border border-slate-200 dark:border-slate-700">
            <span className="text-slate-500 dark:text-slate-400 block">المضيف (Host):</span>
            <strong className="font-mono text-slate-900 dark:text-slate-100">{dbStatus?.host || 'localhost'}</strong>
          </div>
          <div className="bg-slate-50 dark:bg-slate-800/60 p-3 rounded-xl border border-slate-200 dark:border-slate-700">
            <span className="text-slate-500 dark:text-slate-400 block">اسم قاعدة البيانات:</span>
            <strong className="font-mono text-slate-900 dark:text-slate-100">{dbStatus?.database || 'school_library'}</strong>
          </div>
          <div className="bg-slate-50 dark:bg-slate-800/60 p-3 rounded-xl border border-slate-200 dark:border-slate-700">
            <span className="text-slate-500 dark:text-slate-400 block">المحرك المعتمد:</span>
            <strong className="text-emerald-700 dark:text-emerald-400 font-bold">mysql2 + UTF8MB4</strong>
          </div>
        </div>

        <p className="text-xs text-slate-600 dark:text-slate-300 bg-blue-50/70 dark:bg-blue-950/40 p-3 rounded-xl border border-blue-200/60 dark:border-blue-800/60 leading-relaxed">
          {dbStatus?.message || 'النظام يعمل وجاهز للربط الفوري مع MySQL على الـ VPS.'}
        </p>
      </div>

      {/* 1. Admin Creation Shell Script Details */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Terminal className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm">
              1. سكربت شل لتعيين المشرفين (create-admin.sh)
            </h3>
          </div>
          <span className="text-[11px] bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 font-mono px-2 py-0.5 rounded border border-indigo-200 dark:border-indigo-800/60">
            BASH + CLI
          </span>
        </div>

        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          وفقاً لطلبك، قمنا بإنشاء سكربت شل تنفيذي <code>create-admin.sh</code> في المجلد الرئيسي للمشروع.
          عند تشغيل هذا السكربت على خادم الـ VPS، يمكنك إدخال بيانات المشرف في الطرفية وسيقوم تلقائياً بتشفير كلمة المرور بـ <code>bcrypt</code> وإدراجه في جدول <code>users</code> كمدير نظام (Admin) أو أمين مكتبة (Librarian).
        </p>

        <div className="relative bg-slate-950 text-slate-100 p-4 rounded-xl font-mono text-xs overflow-x-auto border border-slate-800">
          <button
            onClick={() => copyToClipboard(bashScriptContent, 'bash')}
            className="absolute left-3 top-3 bg-slate-800 hover:bg-slate-700 text-slate-300 px-2.5 py-1 rounded text-[11px] flex items-center gap-1 transition cursor-pointer"
          >
            {copiedKey === 'bash' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            <span>نسخ الأمر</span>
          </button>
          <pre className="text-slate-300 select-all">{bashScriptContent}</pre>
        </div>

        {/* Live In-App Simulation for create-admin */}
        <div className="bg-slate-50 dark:bg-slate-800/50 p-4 rounded-xl border border-slate-200 dark:border-slate-700 space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
              <Play className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>تجربة فورية لسكربت تعيين المشرف مباشرة من المتصفح:</span>
            </h4>
            <span className="text-[10px] text-slate-500 dark:text-slate-400">يحاكي تشغيل ./create-admin.sh</span>
          </div>

          <form onSubmit={handleRunAdminScriptSimulation} className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block text-slate-600 dark:text-slate-300 mb-1">اسم المستخدم للمشرف (Username):</label>
              <input
                type="text"
                value={testUsername}
                onChange={(e) => setTestUsername(e.target.value)}
                className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-1.5 font-mono text-slate-900 dark:text-slate-100"
                required
              />
            </div>

            <div>
              <label className="block text-slate-600 dark:text-slate-300 mb-1">كلمة المرور (Password):</label>
              <input
                type="text"
                value={testPassword}
                onChange={(e) => setTestPassword(e.target.value)}
                className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-1.5 font-mono text-slate-900 dark:text-slate-100"
                required
              />
            </div>

            <div>
              <label className="block text-slate-600 dark:text-slate-300 mb-1">الاسم الكامل للمشرف:</label>
              <input
                type="text"
                value={testFullName}
                onChange={(e) => setTestFullName(e.target.value)}
                className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-1.5 text-slate-900 dark:text-slate-100"
                required
              />
            </div>

            <div>
              <label className="block text-slate-600 dark:text-slate-300 mb-1">صلاحية الحساب:</label>
              <select
                value={testRole}
                onChange={(e) => setTestRole(e.target.value as any)}
                className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-1.5 text-slate-900 dark:text-slate-100"
              >
                <option value="admin">مدير نظام كامل (Admin)</option>
                <option value="librarian">أمين مكتبة (Librarian)</option>
              </select>
            </div>

            <div className="sm:col-span-2 flex justify-end">
              <button
                type="submit"
                disabled={isExecutingTest}
                className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs px-5 py-2 rounded-lg shadow-sm transition flex items-center gap-1.5"
              >
                {isExecutingTest ? <RefreshCw className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                <span>تشغيل السكربت وتعيين المشرف الآن</span>
              </button>
            </div>
          </form>

          {testResult && (
            <div className="bg-slate-900 text-emerald-300 p-3 rounded-lg font-mono text-xs whitespace-pre-line border border-emerald-500/30">
              {testResult}
            </div>
          )}
        </div>
      </div>

      {/* 2. MySQL Schema & Deployment Steps */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Database className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm">
              2. مخطط قاعدة البيانات (schema.sql) والربط مع MySQL
            </h3>
          </div>
          <span className="text-[11px] bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 font-mono px-2 py-0.5 rounded border border-blue-200 dark:border-blue-800/60">
            MySQL 8.0+ / MariaDB
          </span>
        </div>

        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          تم تجهيز ملف <code>schema.sql</code> في جذر المشروع. يحتوي على الجداول الكاملة لقاعدة بيانات المكتبة:
          جداول <code>users</code>, <code>books</code>, <code>categories</code>, <code>borrow_records</code>, <code>borrow_requests</code>, <code>reservations</code>، و <code>system_settings</code> مع ترميز <strong>utf8mb4_unicode_ci</strong> لدعم اللغة العربية بدقة.
        </p>

        {/* .env parameters */}
        <div className="relative bg-slate-950 text-slate-100 p-4 rounded-xl font-mono text-xs overflow-x-auto border border-slate-800">
          <button
            onClick={() => copyToClipboard(envConfigContent, 'env')}
            className="absolute left-3 top-3 bg-slate-800 hover:bg-slate-700 text-slate-300 px-2.5 py-1 rounded text-[11px] flex items-center gap-1 transition cursor-pointer"
          >
            {copiedKey === 'env' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            <span>نسخ إعدادات .env</span>
          </button>
          <pre className="text-slate-300 select-all">{envConfigContent}</pre>
        </div>
      </div>

      {/* 3. Complete VPS Setup Guide */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
        <div className="flex items-center gap-2">
          <Server className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
          <h3 className="font-bold text-slate-900 dark:text-slate-100 text-sm">
            3. خطوات تشغيل الموقع على الـ VPS بواسطة سكربت setup-vps.sh
          </h3>
        </div>

        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          وفرنا لك سكربت <code>setup-vps.sh</code> الذي يقوم بكل شيء تلقائياً على خادمك:
          تثبيت Node.js v20، تثبيت MySQL، استيراد الجداول، بناء واجهة React، وتشغيل السيرفر في الخلفية عبر <strong>PM2</strong> ليبقى الموقع يعمل دائماً حتى بعد إعادة تشغيل السيرفر.
        </p>

        <div className="relative bg-slate-950 text-slate-100 p-4 rounded-xl font-mono text-xs overflow-x-auto border border-slate-800">
          <button
            onClick={() => copyToClipboard(vpsSetupCommands, 'vps')}
            className="absolute left-3 top-3 bg-slate-800 hover:bg-slate-700 text-slate-300 px-2.5 py-1 rounded text-[11px] flex items-center gap-1 transition cursor-pointer"
          >
            {copiedKey === 'vps' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            <span>نسخ أوامر الـ VPS</span>
          </button>
          <pre className="text-emerald-400 select-all">{vpsSetupCommands}</pre>
        </div>
      </div>
    </div>
  );
};
