import React, { useState } from 'react';
import {
  Bell,
  AlertTriangle,
  Clock,
  BookX,
  UserX,
  CheckCircle2,
  ExternalLink,
  RefreshCw,
  Search,
  Filter,
  Phone,
  BookmarkCheck,
  ChevronRight,
  ShieldAlert,
  Info
} from 'lucide-react';
import { SupervisorAlert, SupervisorAlertsResponse, BorrowRequest } from '../types';

interface SupervisorAlertsModuleProps {
  alertsData: SupervisorAlertsResponse | null;
  onRefreshAlerts: () => void;
  onApproveRequest?: (requestId: number) => Promise<boolean>;
  onRejectRequest?: (requestId: number, reason: string) => Promise<boolean>;
  onNavigateToTab: (tab: string) => void;
  onSelectBookForEdit?: (book: any) => void;
}

export const SupervisorAlertsModule: React.FC<SupervisorAlertsModuleProps> = ({
  alertsData,
  onRefreshAlerts,
  onNavigateToTab,
}) => {
  const [filterType, setFilterType] = useState<'all' | 'borrow_request' | 'overdue_loan' | 'low_stock' | 'patron_issue'>('all');
  const [filterSeverity, setFilterSeverity] = useState<'all' | 'urgent' | 'warning' | 'info'>('all');
  const [search, setSearch] = useState('');

  const alerts = alertsData?.alerts || [];
  const counts = alertsData?.counts || {
    total: 0,
    urgent: 0,
    pending_requests: 0,
    overdue_loans: 0,
    low_stock: 0,
    suspended_patrons: 0,
  };

  const filteredAlerts = alerts.filter((alert) => {
    if (filterType !== 'all' && alert.type !== filterType) return false;
    if (filterSeverity !== 'all' && alert.severity !== filterSeverity) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        alert.title.toLowerCase().includes(q) ||
        alert.message.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Module Header */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-6 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-rose-600 dark:text-rose-400 mb-1">
            <Bell className="w-5 h-5 animate-pulse" />
            <span className="text-xs font-bold uppercase tracking-wider">لوحة تنبيهات مشرف مكتبة ثانوية الفيصل</span>
          </div>
          <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100">خانة الإشعارات والتنبيهات المهمة للمشرف</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
            متابعة فورية ومباشرة للطلبات المعلقة، إشعارات تأخير إرجاع الكتب للطلاب، وتنبيهات انخفاض مخزون الكتب بالمكتبة.
          </p>
        </div>

        <button
          onClick={onRefreshAlerts}
          className="bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 transition flex items-center gap-2 cursor-pointer shadow-xs w-full sm:w-auto justify-center"
        >
          <RefreshCw className="w-4 h-4" />
          <span>تحديث التنبيهات الآن</span>
        </button>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
        <div
          onClick={() => { setFilterType('all'); setFilterSeverity('urgent'); }}
          className={`cursor-pointer rounded-2xl p-4 border transition ${
            filterSeverity === 'urgent' && filterType === 'all'
              ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-400 dark:border-rose-600 ring-2 ring-rose-200 dark:ring-rose-900/50'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-rose-300 dark:hover:border-rose-700'
          }`}
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-slate-600 dark:text-slate-300">عاجل وهام</span>
            <div className="w-7 h-7 rounded-lg bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-400 flex items-center justify-center font-bold text-xs">
              <ShieldAlert className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-rose-600 dark:text-rose-400">{counts.urgent}</div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">يتطلب تدخلاً سريعاً</p>
        </div>

        <div
          onClick={() => { setFilterType('borrow_request'); setFilterSeverity('all'); }}
          className={`cursor-pointer rounded-2xl p-4 border transition ${
            filterType === 'borrow_request'
              ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-400 dark:border-amber-600 ring-2 ring-amber-200 dark:ring-amber-900/50'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-amber-300 dark:hover:border-amber-700'
          }`}
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-slate-600 dark:text-slate-300">طلبات الاستعارة</span>
            <div className="w-7 h-7 rounded-lg bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 flex items-center justify-center font-bold text-xs">
              <BookmarkCheck className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-amber-600 dark:text-amber-400">{counts.pending_requests}</div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">بانتظار المراجعة والاعتماد</p>
        </div>

        <div
          onClick={() => { setFilterType('overdue_loan'); setFilterSeverity('all'); }}
          className={`cursor-pointer rounded-2xl p-4 border transition ${
            filterType === 'overdue_loan'
              ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-400 dark:border-rose-600 ring-2 ring-rose-200 dark:ring-rose-900/50'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-rose-300 dark:hover:border-rose-700'
          }`}
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-slate-600 dark:text-slate-300">كتب متأخرة</span>
            <div className="w-7 h-7 rounded-lg bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-400 flex items-center justify-center font-bold text-xs">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-rose-600 dark:text-rose-400">{counts.overdue_loans}</div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">تجاوزت موعد التسليم</p>
        </div>

        <div
          onClick={() => { setFilterType('low_stock'); setFilterSeverity('all'); }}
          className={`cursor-pointer rounded-2xl p-4 border transition ${
            filterType === 'low_stock'
              ? 'bg-sky-50 dark:bg-sky-950/40 border-sky-400 dark:border-sky-600 ring-2 ring-sky-200 dark:ring-sky-900/50'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-sky-300 dark:hover:border-sky-700'
          }`}
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-slate-600 dark:text-slate-300">تنبيهات المخزون</span>
            <div className="w-7 h-7 rounded-lg bg-sky-100 dark:bg-sky-950/60 text-sky-700 dark:text-sky-400 flex items-center justify-center font-bold text-xs">
              <BookX className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-sky-600 dark:text-sky-400">{counts.low_stock}</div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">نفدت أو قاربت النسخ</p>
        </div>

        <div
          onClick={() => { setFilterType('patron_issue'); setFilterSeverity('all'); }}
          className={`cursor-pointer rounded-2xl p-4 border transition ${
            filterType === 'patron_issue'
              ? 'bg-slate-100 dark:bg-slate-800 border-slate-400 dark:border-slate-500 ring-2 ring-slate-200 dark:ring-slate-700'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
          }`}
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-slate-600 dark:text-slate-300">حسابات موقوفة</span>
            <div className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center justify-center font-bold text-xs">
              <UserX className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-slate-700 dark:text-slate-200">{counts.suspended_patrons}</div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">تحتاج مراجعة وتدقيق</p>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col md:flex-row items-center justify-between gap-4">
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث في محتوى التنبيهات أو أسماء الطلاب..."
            className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl pr-10 pl-4 py-2.5 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:bg-white dark:focus:bg-slate-800 focus:ring-2 focus:ring-blue-500 outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
          <button
            onClick={() => { setFilterType('all'); setFilterSeverity('all'); }}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
              filterType === 'all' && filterSeverity === 'all'
                ? 'bg-slate-900 dark:bg-blue-600 text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            جميع التنبيهات ({alerts.length})
          </button>
          <button
            onClick={() => setFilterType('borrow_request')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
              filterType === 'borrow_request'
                ? 'bg-amber-600 text-white'
                : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50'
            }`}
          >
            طلبات الاستعارة ({counts.pending_requests})
          </button>
          <button
            onClick={() => setFilterType('overdue_loan')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
              filterType === 'overdue_loan'
                ? 'bg-rose-600 text-white'
                : 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/50'
            }`}
          >
            التأخيرات ({counts.overdue_loans})
          </button>
          <button
            onClick={() => setFilterType('low_stock')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
              filterType === 'low_stock'
                ? 'bg-sky-600 text-white'
                : 'bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 hover:bg-sky-100 dark:hover:bg-sky-900/50'
            }`}
          >
            المخزون ({counts.low_stock})
          </button>
        </div>
      </div>

      {/* Alerts List */}
      <div className="space-y-3">
        {filteredAlerts.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-12 border border-slate-200 dark:border-slate-800 text-center space-y-3">
            <div className="w-14 h-14 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 rounded-full flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <h3 className="text-base font-bold text-slate-800 dark:text-slate-100">لا توجد تنبيهات عاجلة حالياً</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              جميع العمليات منتظمة، ولا توجد طلبات استعارة معلقة أو تأخيرات غير معالجة في مكتبة ثانوية الفيصل.
            </p>
          </div>
        ) : (
          filteredAlerts.map((alert) => {
            const isBorrowReq = alert.type === 'borrow_request';
            const isOverdue = alert.type === 'overdue_loan';
            const isLowStock = alert.type === 'low_stock';
            const isPatronIssue = alert.type === 'patron_issue';

            return (
              <div
                key={alert.id}
                className={`bg-white dark:bg-slate-900 rounded-2xl p-5 border transition shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4 ${
                  alert.severity === 'urgent'
                    ? 'border-rose-200 dark:border-rose-800/70 hover:border-rose-300 dark:hover:border-rose-700 bg-rose-50/20 dark:bg-rose-950/20'
                    : alert.severity === 'warning'
                    ? 'border-amber-200 dark:border-amber-800/70 hover:border-amber-300 dark:hover:border-amber-700 bg-amber-50/20 dark:bg-amber-950/20'
                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div className="flex items-start gap-3.5">
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 text-white ${
                      isBorrowReq
                        ? 'bg-amber-500'
                        : isOverdue
                        ? 'bg-rose-500'
                        : isLowStock
                        ? 'bg-sky-500'
                        : 'bg-slate-700'
                    }`}
                  >
                    {isBorrowReq && <BookmarkCheck className="w-5 h-5" />}
                    {isOverdue && <Clock className="w-5 h-5" />}
                    {isLowStock && <BookX className="w-5 h-5" />}
                    {isPatronIssue && <UserX className="w-5 h-5" />}
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">{alert.title}</h4>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          alert.severity === 'urgent'
                            ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                            : alert.severity === 'warning'
                            ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {alert.severity === 'urgent' ? 'عاجل' : alert.severity === 'warning' ? 'تنبيه' : 'معلومة'}
                      </span>
                    </div>

                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{alert.message}</p>

                    {/* Metadata details */}
                    {isBorrowReq && alert.metadata && (
                      <div className="pt-1 flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
                        {alert.metadata.user_grade && (
                          <span>الصف: <strong className="text-slate-700 dark:text-slate-200">{alert.metadata.user_grade}</strong></span>
                        )}
                        {alert.metadata.user_student_id && (
                          <span className="flex items-center gap-1">
                            <span className="text-slate-500 dark:text-slate-400">السجل المدني:</span>
                            <strong className="text-slate-700 dark:text-slate-200 font-mono">{alert.metadata.user_student_id}</strong>
                          </span>
                        )}
                        {alert.metadata.user_phone && (
                          <span className="flex items-center gap-1">
                            <span className="text-slate-500 dark:text-slate-400">رقم الجوال:</span>
                            <strong className="text-slate-700 dark:text-slate-200 font-mono">{alert.metadata.user_phone}</strong>
                          </span>
                        )}
                        {alert.metadata.notes && (
                          <span className="text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 px-2 py-0.5 rounded border border-amber-200/60 dark:border-amber-800/60">
                            ملاحظة المستعير: {alert.metadata.notes}
                          </span>
                        )}
                      </div>
                    )}

                    {isOverdue && alert.metadata && (
                      <div className="pt-1 flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
                        {alert.metadata.user_student_id && (
                          <span className="flex items-center gap-1">
                            <span className="text-slate-500 dark:text-slate-400">السجل المدني:</span>
                            <strong className="text-slate-700 dark:text-slate-200 font-mono">{alert.metadata.user_student_id}</strong>
                          </span>
                        )}
                        {alert.metadata.user_phone && (
                          <span className="flex items-center gap-1">
                            <span className="text-slate-500 dark:text-slate-400">رقم الجوال:</span>
                            <strong className="text-slate-700 dark:text-slate-200 font-mono">{alert.metadata.user_phone}</strong>
                          </span>
                        )}
                        <span>تاريخ الإعارة: <strong className="text-slate-700 dark:text-slate-200">{alert.metadata.borrow_date}</strong></span>
                        <span className="text-rose-700 dark:text-rose-400 font-bold">تاريخ الاستحقاق: {alert.metadata.due_date}</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Quick Action Buttons */}
                <div className="flex flex-wrap items-center gap-2 w-full md:w-auto md:self-center shrink-0 pt-2 md:pt-0 border-t border-slate-100 dark:border-slate-800 md:border-t-0">
                  {isBorrowReq && (
                    <button
                      onClick={() => onNavigateToTab('requests')}
                      className="w-full md:w-auto justify-center bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold px-4 py-2 rounded-xl transition flex items-center gap-1.5 shadow-xs cursor-pointer"
                    >
                      <BookmarkCheck className="w-4 h-4" />
                      <span>مراجعة طلبات الاستعارة</span>
                      <ChevronRight className="w-3.5 h-3.5 rotate-180" />
                    </button>
                  )}

                  {isOverdue && (
                    <button
                      onClick={() => onNavigateToTab('circulation')}
                      className="w-full md:w-auto justify-center bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold px-3.5 py-2 rounded-xl transition flex items-center gap-1.5 shadow-xs cursor-pointer"
                    >
                      <span>مكتب التداول والإرجاع</span>
                      <ChevronRight className="w-3.5 h-3.5 rotate-180" />
                    </button>
                  )}

                  {isLowStock && (
                    <button
                      onClick={() => onNavigateToTab('cataloging')}
                      className="w-full md:w-auto justify-center bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold px-3.5 py-2 rounded-xl transition flex items-center gap-1.5 shadow-xs cursor-pointer"
                    >
                      <span>إدارة نسخ الكتاب بالفهرس</span>
                      <ChevronRight className="w-3.5 h-3.5 rotate-180" />
                    </button>
                  )}

                  {isPatronIssue && (
                    <button
                      onClick={() => onNavigateToTab('patrons')}
                      className="w-full md:w-auto justify-center bg-slate-800 dark:bg-slate-700 hover:bg-slate-900 dark:hover:bg-slate-600 text-white text-xs font-bold px-3.5 py-2 rounded-xl transition flex items-center gap-1.5 shadow-xs cursor-pointer"
                    >
                      <span>مراجعة حسابات الطلاب</span>
                      <ChevronRight className="w-3.5 h-3.5 rotate-180" />
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
