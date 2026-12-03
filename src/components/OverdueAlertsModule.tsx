import React, { useState } from 'react';
import { ShieldAlert, AlertTriangle, Printer, Phone, Calendar, ArrowLeftRight, Clock, CheckCircle } from 'lucide-react';
import { BorrowRecord } from '../types';
import { getUserRoleLabel } from '../utils/userRoles';

interface OverdueAlertsModuleProps {
  activeLoans: BorrowRecord[];
  onReturn: (recordId: number) => Promise<{ success: boolean; message: string }>;
  onRenew: (recordId: number, extraDays: number) => Promise<{ success: boolean; message: string }>;
}

export const OverdueAlertsModule: React.FC<OverdueAlertsModuleProps> = ({
  activeLoans,
  onReturn,
  onRenew,
}) => {
  const [selectedNoticeLoan, setSelectedNoticeLoan] = useState<BorrowRecord | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  const todayStr = new Date().toISOString().split('T')[0];
  const today = new Date();

  const overdueLoans = activeLoans
    .filter((l) => l.due_date < todayStr || l.status === 'overdue')
    .map((l) => {
      const dueDate = new Date(l.due_date);
      const diffTime = today.getTime() - dueDate.getTime();
      const diffDays = Math.max(1, Math.ceil(diffTime / (1000 * 60 * 60 * 24)));
      return {
        ...l,
        daysOverdue: diffDays,
        estimatedFine: (diffDays * 0.5).toFixed(2),
      };
    });

  const handleReturn = async (loanId: number) => {
    setIsProcessing(true);
    try {
      await onReturn(loanId);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleRenew = async (loanId: number) => {
    setIsProcessing(true);
    try {
      await onRenew(loanId, 7);
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-rose-600 mb-1">
            <ShieldAlert className="w-5 h-5" />
            <span className="text-xs font-bold uppercase tracking-wider">متابعة المتأخرات والإنذارات (Koha Overdues)</span>
          </div>
          <h2 className="text-xl font-bold text-slate-900">سجل الكتب المتأخرة عن موعد الإرجاع</h2>
          <p className="text-xs text-slate-500">
            متابعة دقيقة للطلاب المتأخرين، استخراج تقارير المتابعة للمرشد الطلابي، وإصدار إشعارات التنبيه المدرسية.
          </p>
        </div>

        <div className="flex items-center gap-2 bg-rose-50 border border-rose-200 px-4 py-2 rounded-xl text-rose-800 text-xs font-bold">
          <AlertTriangle className="w-4 h-4 text-rose-600" />
          <span>إجمالي الكتب المتأخرة: {overdueLoans.length}</span>
        </div>
      </div>

      {overdueLoans.length === 0 ? (
        <div className="bg-white rounded-2xl p-8 sm:p-12 border border-slate-200 text-center space-y-3">
          <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
            <CheckCircle className="w-6 h-6" />
          </div>
          <h3 className="font-bold text-slate-900 text-base">لا توجد كتب متأخرة حالياً</h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            رائع! جميع الطلاب والمعلمين أعادوا الكتب المستعارة أو ضمن فترة الإعارة النظامية المحددة.
          </p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden p-4 sm:p-6 space-y-4">
          {/* Mobile Card-Based List */}
          <div className="block md:hidden space-y-3">
            {overdueLoans.map((loan) => (
              <div
                key={loan.id}
                className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h4 className="font-bold text-slate-900 text-sm">{loan.book_title}</h4>
                    <span className="font-mono text-[11px] text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded mt-0.5 inline-block">رقم الإعارة: #{loan.id}</span>
                  </div>
                  <span className="inline-flex items-center gap-1 bg-rose-100 text-rose-800 text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0">
                    <Clock className="w-3 h-3" />
                    <span>متأخر {loan.daysOverdue} يوم</span>
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 bg-white p-2.5 rounded-lg border border-slate-100 text-[11px]">
                  <div>
                    <span className="text-slate-400 block">المستعير:</span>
                    <strong className="text-slate-800">{loan.user_name}</strong>
                    <div className="text-slate-500 flex flex-wrap gap-1 items-center">
                      {loan.user_student_id && <span>السجل: {loan.user_student_id}</span>}
                      {(loan.user_is_teacher || loan.user_role === 'teacher' || (loan.user_role && loan.user_role !== 'student')) ? (
                        <span className="text-sky-700 font-semibold">• {getUserRoleLabel({ role: loan.user_role, is_teacher: loan.user_is_teacher })}</span>
                      ) : (
                        loan.user_grade && <span>• {loan.user_grade}</span>
                      )}
                      {loan.user_phone && <span className="text-slate-600">📞 {loan.user_phone}</span>}
                    </div>
                  </div>
                  <div>
                    <span className="text-slate-400 block">تاريخ الاستحقاق:</span>
                    <span className="font-mono text-slate-800 font-bold">{loan.due_date}</span>
                    <div className="text-rose-600 font-mono mt-0.5">الغرامة: {loan.estimatedFine} ريال</div>
                  </div>
                </div>

                <div className="pt-1 flex items-center gap-2">
                  <button
                    onClick={() => setSelectedNoticeLoan(loan)}
                    className="flex-1 bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1 transition cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>إشعار تذكير</span>
                  </button>

                  <button
                    onClick={() => handleRenew(loan.id)}
                    disabled={isProcessing}
                    className="flex-1 bg-blue-50 hover:bg-blue-100 text-blue-700 py-2 rounded-lg text-xs font-semibold transition cursor-pointer"
                  >
                    تمديد +7
                  </button>

                  <button
                    onClick={() => handleReturn(loan.id)}
                    disabled={isProcessing}
                    className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white py-2 rounded-lg text-xs font-semibold transition cursor-pointer"
                  >
                    استرجاع
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="bg-slate-50 text-slate-500 border-y border-slate-200">
                <tr>
                  <th className="py-3 px-3">الكتاب ورقم الإعارة</th>
                  <th className="py-3 px-3">المستعير والصف</th>
                  <th className="py-3 px-3">تاريخ الاستحقاق</th>
                  <th className="py-3 px-3">مدة التأخير</th>
                  <th className="py-3 px-3">الغرامة المقدرة</th>
                  <th className="py-3 px-3 text-center">إجراءات المتابعة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {overdueLoans.map((loan) => (
                  <tr key={loan.id} className="hover:bg-rose-50/40 transition">
                    <td className="py-3 px-3">
                      <p className="font-bold text-slate-900">{loan.book_title}</p>
                      <span className="font-mono text-[11px] text-blue-700 bg-blue-50 px-1 rounded">#{loan.id}</span>
                    </td>
                    <td className="py-3 px-3">
                      <strong className="text-slate-900 block">{loan.user_name}</strong>
                      <div className="text-[11px] text-slate-500 flex items-center gap-1.5 flex-wrap">
                        {loan.user_student_id && <span>السجل: {loan.user_student_id}</span>}
                        {(loan.user_is_teacher || loan.user_role === 'teacher' || (loan.user_role && loan.user_role !== 'student')) ? (
                          <span className="text-sky-700 font-semibold">• {getUserRoleLabel({ role: loan.user_role, is_teacher: loan.user_is_teacher })}</span>
                        ) : (
                          loan.user_grade && <span>• {loan.user_grade}</span>
                        )}
                        {loan.user_phone && <span className="text-slate-600 font-mono">📞 {loan.user_phone}</span>}
                      </div>
                    </td>
                    <td className="py-3 px-3 font-mono text-slate-700">{loan.due_date}</td>
                    <td className="py-3 px-3">
                      <span className="inline-flex items-center gap-1 bg-rose-100 text-rose-800 text-[10px] font-bold px-2 py-0.5 rounded-full">
                        <Clock className="w-3 h-3" />
                        <span>متأخر منذ {loan.daysOverdue} يوم</span>
                      </span>
                    </td>
                    <td className="py-3 px-3 font-mono font-bold text-slate-700">
                      {loan.estimatedFine} ريال
                    </td>
                    <td className="py-3 px-3 text-center">
                      <div className="flex items-center justify-center gap-2">
                        <button
                          onClick={() => setSelectedNoticeLoan(loan)}
                          className="bg-slate-100 hover:bg-slate-200 text-slate-800 px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 transition cursor-pointer"
                          title="طباعة إشعار تذكير رسمي للمرشد الطلابي وولي الأمر"
                        >
                          <Printer className="w-3.5 h-3.5" />
                          <span>إشعار تذكير</span>
                        </button>

                        <button
                          onClick={() => handleRenew(loan.id)}
                          disabled={isProcessing}
                          className="bg-blue-50 hover:bg-blue-100 text-blue-700 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer"
                          title="تمديد أسبوع إضافي"
                        >
                          تمديد +7
                        </button>

                        <button
                          onClick={() => handleReturn(loan.id)}
                          disabled={isProcessing}
                          className="bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer"
                          title="تسجيل استلام وإرجاع الكتاب"
                        >
                          استرجاع
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Official Overdue Notice Modal (Printable) */}
      {selectedNoticeLoan && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white rounded-t-3xl sm:rounded-2xl max-w-lg w-full shadow-2xl overflow-hidden border border-slate-200 animate-in slide-in-from-bottom sm:slide-in-from-bottom-0 sm:zoom-in-95 duration-200 max-h-[92vh] flex flex-col">
            <div className="bg-slate-900 text-white p-4 flex items-center justify-between shrink-0">
              <h4 className="text-sm font-bold flex items-center gap-2">
                <Printer className="w-4 h-4 text-rose-400" />
                <span>إشعار تذكير رسمي بإعادة كتاب مستعار</span>
              </h4>
              <button
                onClick={() => setSelectedNoticeLoan(null)}
                className="text-slate-400 hover:text-white w-8 h-8 flex items-center justify-center rounded-full hover:bg-white/10 text-base cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Official Letter Container */}
            <div className="p-4 sm:p-8 space-y-4 sm:space-y-6 text-slate-800 text-xs leading-relaxed font-sans border-b border-slate-200 bg-white overflow-y-auto flex-1 overscroll-contain">
              {/* Official Header */}
              <div className="text-center border-b-2 border-slate-800 pb-4 space-y-1">
                <p className="font-bold text-sm">المملكة العربية السعودية - وزارة التعليم</p>
                <p className="font-semibold text-xs text-slate-600">ثانوية الرياض النموذجية - إدارة شؤون المكتبة المدرسية</p>
                <div className="inline-block bg-slate-100 text-slate-800 font-mono text-[10px] px-3 py-0.5 rounded mt-1">
                  رقم الإشعار: NOT-{selectedNoticeLoan.id}-{new Date().getFullYear()}
                </div>
              </div>

              <div>
                {(selectedNoticeLoan.user_is_teacher || selectedNoticeLoan.user_role === 'teacher' || (selectedNoticeLoan.user_role && selectedNoticeLoan.user_role !== 'student')) ? (
                  <>
                    <p className="font-bold mb-1">
                      المكرم / <span className="underline">{selectedNoticeLoan.user_name}</span> ({getUserRoleLabel({ role: selectedNoticeLoan.user_role, is_teacher: selectedNoticeLoan.user_is_teacher })}) المحترم
                    </p>
                    <p className="text-slate-600 text-[11px]">
                      السجل المدني: {selectedNoticeLoan.user_student_id || '-'}
                      {selectedNoticeLoan.user_phone ? ` | رقم الجوال: ${selectedNoticeLoan.user_phone}` : ''}
                    </p>
                  </>
                ) : (
                  <>
                    <p className="font-bold mb-1">
                      المكرم ولي أمر الطالب / <span className="underline">{selectedNoticeLoan.user_name}</span> المحترم
                    </p>
                    <p className="text-slate-600 text-[11px]">
                      الصف والشعبة: {selectedNoticeLoan.user_grade || 'المرحلة الثانوية'} | السجل المدني: {selectedNoticeLoan.user_student_id}
                      {selectedNoticeLoan.user_phone ? ` | رقم الجوال: ${selectedNoticeLoan.user_phone}` : ''}
                    </p>
                  </>
                )}
              </div>

              <div className="space-y-2 text-justify">
                <p>السلام عليكم ورحمة الله وبركاته،،،</p>
                <p>
                  {(selectedNoticeLoan.user_is_teacher || selectedNoticeLoan.user_role === 'teacher' || (selectedNoticeLoan.user_role && selectedNoticeLoan.user_role !== 'student'))
                    ? 'نحيطكم علماً بأن الكتاب التالي لا يزال مسجلاً بعهدتكم من مقتنيات مكتبة المدرسة:'
                    : 'نحيطكم علماً بأن الطالب المذكور أعلاه قد قام باستعارة الكتاب التالي من مقتنيات مكتبة المدرسة:'}
                </p>
                
                <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 space-y-1">
                  <p><strong>عنوان الكتاب:</strong> {selectedNoticeLoan.book_title}</p>
                  <p><strong>رقم الإعارة:</strong> <span className="font-mono">#{selectedNoticeLoan.id}</span></p>
                  <p><strong>تاريخ الإعارة:</strong> {selectedNoticeLoan.borrow_date}</p>
                  <p className="text-rose-700 font-bold"><strong>تاريخ الإرجاع المحدد:</strong> {selectedNoticeLoan.due_date}</p>
                </div>

                <p>
                  {(selectedNoticeLoan.user_is_teacher || selectedNoticeLoan.user_role === 'teacher' || (selectedNoticeLoan.user_role && selectedNoticeLoan.user_role !== 'student'))
                    ? 'وحيث أن موعد التسليم المحدد قد انقضى، نأمل التكرم بإعادة الكتاب في أقرب وقت ممكن وفق لائحة الإعارة المدرسية المعتمدة.'
                    : 'وحيث أن موعد التسليم قد انقضى، نأمل التكرم بحث ابنكم على إعادة الكتاب في أقرب وقت لإتاحته لزملائه الطلاب وفق لائحة الإعارة المدرسية المعتمدة.'}
                </p>
              </div>

              <div className="pt-4 sm:pt-6 flex justify-between items-end border-t border-slate-200">
                <div className="text-center">
                  <p className="text-[10px] text-slate-400">ختم المكتبة المدرسية</p>
                  <div className="w-18 h-12 sm:w-20 sm:h-14 border border-dashed border-slate-300 rounded-md mt-1 flex items-center justify-center text-[10px] text-slate-300">
                    ختم معتمد
                  </div>
                </div>

                <div className="text-center space-y-1">
                  <p className="font-bold">أمين المكتبة المدرسية</p>
                  <p className="text-slate-600">أ. فهد القحطاني</p>
                </div>
              </div>
            </div>

            <div className="bg-slate-50 px-4 sm:px-6 py-3 flex items-center justify-between shrink-0 safe-bottom">
              <button
                onClick={() => setSelectedNoticeLoan(null)}
                className="text-xs text-slate-600 hover:text-slate-900 px-3 sm:px-4 py-2 cursor-pointer"
              >
                إغلاق
              </button>
              <button
                onClick={() => window.print()}
                className="bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs px-4 sm:px-5 py-2.5 rounded-xl flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <Printer className="w-4 h-4" />
                <span>طباعة الإشعار الورقي</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
