import React, { useState } from 'react';
import {
  Inbox,
  CheckCircle2,
  XCircle,
  Clock,
  Search,
  Filter,
  User,
  BookOpen,
  Calendar,
  Phone,
  Check,
  AlertCircle,
  RefreshCw,
  Eye,
  FileText,
  Home,
  School,
  Layers,
  AlertTriangle,
  MapPin
} from 'lucide-react';
import { Book as BookType, BorrowRequest, BorrowRequestStatus } from '../types';

interface BorrowRequestsReviewModuleProps {
  requests: BorrowRequest[];
  books?: BookType[];
  onRefresh: () => void;
  onApprove: (requestId: number, days?: number, loanType?: 'external' | 'internal') => Promise<boolean>;
  onReject: (requestId: number, reason: string) => Promise<boolean>;
}

export const BorrowRequestsReviewModule: React.FC<BorrowRequestsReviewModuleProps> = ({
  requests,
  books = [],
  onRefresh,
  onApprove,
  onReject,
}) => {
  const [statusFilter, setStatusFilter] = useState<'all' | BorrowRequestStatus>('all');
  const [search, setSearch] = useState('');
  const [actionLoading, setActionLoading] = useState<number | null>(null);
  const [loanDaysModal, setLoanDaysModal] = useState<BorrowRequest | null>(null);
  const [approvalLoanType, setApprovalLoanType] = useState<'external' | 'internal'>('external');
  const [selectedDays, setSelectedDays] = useState(14);
  const [isCustomDays, setIsCustomDays] = useState(false);
  const [customDaysValue, setCustomDaysValue] = useState('4');
  const [rejectModalReq, setRejectModalReq] = useState<BorrowRequest | null>(null);
  const [rejectReason, setRejectReason] = useState('لا توجد نسخ متوفرة حالياً في المكتبة');

  const getBookCopiesInfo = (req: BorrowRequest) => {
    const book = books.find((b) => b.id === req.book_id || b.barcode === req.book_barcode);
    const available = req.available_copies !== undefined ? req.available_copies : (book?.available_copies ?? 0);
    const total = req.total_copies !== undefined ? req.total_copies : (book?.total_copies ?? 1);
    const shelf = req.shelf_location || book?.shelf_location || '';
    return { available, total, shelf };
  };

  const openApproveModal = (req: BorrowRequest) => {
    setLoanDaysModal(req);
    const type = req.loan_type === 'internal' ? 'internal' : 'external';
    setApprovalLoanType(type);
    setSelectedDays(type === 'internal' ? 0 : 14);
    setIsCustomDays(false);
    setCustomDaysValue(type === 'internal' ? '2' : '10');
  };

  const filteredRequests = requests.filter((r) => {
    if (statusFilter !== 'all' && r.status !== statusFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      const cleanQ = q.replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d).toString()).replace(/[\s\-_]/g, '');

      const matchesText =
        r.book_title.toLowerCase().includes(q) ||
        r.user_name.toLowerCase().includes(q) ||
        r.user_student_id.toLowerCase().includes(q) ||
        (r.user_phone && r.user_phone.toLowerCase().includes(q)) ||
        r.book_barcode.toLowerCase().includes(q);

      if (matchesText) return true;

      if (cleanQ.length > 0) {
        const normalizeNum = (val?: string) =>
          val ? val.replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d).toString()).replace(/[\s\-_]/g, '') : '';

        if (r.user_phone && normalizeNum(r.user_phone).includes(cleanQ)) return true;
        if (r.user_student_id && normalizeNum(r.user_student_id).includes(cleanQ)) return true;
        if (r.book_barcode && normalizeNum(r.book_barcode).includes(cleanQ)) return true;
      }

      return false;
    }
    return true;
  });

  const pendingCount = requests.filter((r) => r.status === 'pending').length;
  const approvedCount = requests.filter((r) => r.status === 'approved').length;
  const rejectedCount = requests.filter((r) => r.status === 'rejected').length;

  const handleConfirmApprove = async () => {
    if (!loanDaysModal) return;
    setActionLoading(loanDaysModal.id);
    try {
      let finalDays: number;
      if (isCustomDays) {
        const parsed = parseInt(customDaysValue, 10);
        finalDays = isNaN(parsed) || parsed < 0 ? (approvalLoanType === 'internal' ? 0 : 14) : parsed;
      } else {
        finalDays = selectedDays;
      }

      await onApprove(loanDaysModal.id, finalDays, approvalLoanType);
      setLoanDaysModal(null);
      onRefresh();
    } finally {
      setActionLoading(null);
    }
  };

  const handleConfirmReject = async () => {
    if (!rejectModalReq) return;
    setActionLoading(rejectModalReq.id);
    try {
      await onReject(rejectModalReq.id, rejectReason);
      setRejectModalReq(null);
      onRefresh();
    } finally {
      setActionLoading(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-indigo-600 mb-1">
            <Inbox className="w-5 h-5" />
            <span className="text-xs font-bold uppercase tracking-wider">مكتبة ثانوية الفيصل - اعتماد الطلبات</span>
          </div>
          <h2 className="text-xl font-bold text-slate-900">مراجعة طلبات استعارة الكتب المدرسية</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            الاطلاع على طلبات الاستعارة المقدمة من الطلاب، مراجعة توفر النسخ، وتأكيد الموافقة أو الرفض مع تحديد الأسباب.
          </p>
        </div>

        <button
          onClick={onRefresh}
          className="bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold px-4 py-2.5 rounded-xl border border-slate-200 transition flex items-center gap-2 cursor-pointer shadow-xs"
        >
          <RefreshCw className="w-4 h-4" />
          <span>تحديث الطلبات</span>
        </button>
      </div>

      {/* Stats Counter */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div
          onClick={() => setStatusFilter('pending')}
          className={`p-4 rounded-2xl border transition cursor-pointer ${
            statusFilter === 'pending'
              ? 'bg-amber-50 border-amber-400 ring-2 ring-amber-200'
              : 'bg-white border-slate-200 hover:border-amber-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-600">طلبات قيد المراجعة</span>
            <span className="w-7 h-7 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center font-bold text-xs">
              <Clock className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl font-black text-amber-600 mt-2">{pendingCount}</div>
          <p className="text-[11px] text-slate-400 mt-1">تنتظر قرار الاعتماد</p>
        </div>

        <div
          onClick={() => setStatusFilter('approved')}
          className={`p-4 rounded-2xl border transition cursor-pointer ${
            statusFilter === 'approved'
              ? 'bg-emerald-50 border-emerald-400 ring-2 ring-emerald-200'
              : 'bg-white border-slate-200 hover:border-emerald-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-600">طلبات مقبولة ومعتمدة</span>
            <span className="w-7 h-7 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center font-bold text-xs">
              <CheckCircle2 className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl font-black text-emerald-600 mt-2">{approvedCount}</div>
          <p className="text-[11px] text-slate-400 mt-1">تم تسليمها أو حجزها</p>
        </div>

        <div
          onClick={() => setStatusFilter('rejected')}
          className={`p-4 rounded-2xl border transition cursor-pointer ${
            statusFilter === 'rejected'
              ? 'bg-rose-50 border-rose-400 ring-2 ring-rose-200'
              : 'bg-white border-slate-200 hover:border-rose-300'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-600">طلبات مرفوضة</span>
            <span className="w-7 h-7 rounded-lg bg-rose-100 text-rose-700 flex items-center justify-center font-bold text-xs">
              <XCircle className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl font-black text-rose-600 mt-2">{rejectedCount}</div>
          <p className="text-[11px] text-slate-400 mt-1">مع أسباب الرفض المسجلة</p>
        </div>
      </div>

      {/* Search & Filter bar */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200 shadow-sm flex flex-col md:flex-row items-center justify-between gap-3 sm:gap-4">
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ابحث باسم الطالب، السجل المدني، عنوان الكتاب..."
            className="w-full bg-slate-50 border border-slate-200 rounded-xl pr-10 pl-4 py-2.5 text-base sm:text-xs text-slate-900 focus:bg-white focus:ring-2 focus:ring-blue-500 outline-none"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 scrollbar-none w-full md:w-auto">
          <button
            onClick={() => setStatusFilter('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
              statusFilter === 'all'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            جميع الطلبات ({requests.length})
          </button>
          <button
            onClick={() => setStatusFilter('pending')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
              statusFilter === 'pending'
                ? 'bg-amber-600 text-white'
                : 'bg-amber-50 text-amber-700 hover:bg-amber-100'
            }`}
          >
            قيد الانتظار ({pendingCount})
          </button>
          <button
            onClick={() => setStatusFilter('approved')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
              statusFilter === 'approved'
                ? 'bg-emerald-600 text-white'
                : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
            }`}
          >
            المقبولة ({approvedCount})
          </button>
          <button
            onClick={() => setStatusFilter('rejected')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
              statusFilter === 'rejected'
                ? 'bg-rose-600 text-white'
                : 'bg-rose-50 text-rose-700 hover:bg-rose-100'
            }`}
          >
            المرفوضة ({rejectedCount})
          </button>
        </div>
      </div>

      {/* Requests List */}
      <div className="space-y-3.5">
        {filteredRequests.length === 0 ? (
          <div className="bg-white rounded-2xl p-12 border border-slate-200 text-center space-y-3">
            <Inbox className="w-12 h-12 text-slate-300 mx-auto" />
            <h3 className="text-sm font-bold text-slate-700">لا توجد طلبات استعارة مطابقة للبحث</h3>
            <p className="text-xs text-slate-400">يمكنك تغيير الفلتر أو البحث عن اسم طالب آخر.</p>
          </div>
        ) : (
          filteredRequests.map((req) => {
            const copiesInfo = getBookCopiesInfo(req);
            return (
              <div
                key={req.id}
                className="bg-white rounded-2xl p-5 border border-slate-200 shadow-xs hover:border-slate-300 transition flex flex-col md:flex-row items-start md:items-center justify-between gap-5"
              >
                {/* Info Left */}
                <div className="flex items-start gap-4">
                  {req.book_cover_url ? (
                    <img
                      src={req.book_cover_url}
                      alt={req.book_title}
                      referrerPolicy="no-referrer"
                      className="w-16 h-22 object-cover rounded-lg border border-slate-200 shrink-0 shadow-2xs"
                    />
                  ) : (
                    <div className="w-16 h-22 bg-slate-100 rounded-lg flex items-center justify-center text-slate-400 shrink-0">
                      <BookOpen className="w-6 h-6" />
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-mono font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded">
                        طلب #{req.id}
                      </span>
                      <h3 className="text-base font-bold text-slate-900">{req.book_title}</h3>
                      <span
                        className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                          req.status === 'pending'
                            ? 'bg-amber-100 text-amber-800'
                            : req.status === 'approved'
                            ? 'bg-emerald-100 text-emerald-800'
                            : req.status === 'rejected'
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {req.status === 'pending' && 'قيد المراجعة'}
                        {req.status === 'approved' && 'تمت الموافقة'}
                        {req.status === 'rejected' && 'مرفوض'}
                        {req.status === 'completed' && 'مكتمل'}
                      </span>

                      {req.loan_type === 'internal' ? (
                        <span className="inline-flex items-center gap-1 bg-amber-50 text-amber-900 border border-amber-300 text-[10px] font-bold px-2 py-0.5 rounded-full">
                          <School className="w-3 h-3 text-amber-600" />
                          <span>استعارة داخلية (قاعة المكتبة)</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 bg-blue-50 text-blue-900 border border-blue-200 text-[10px] font-bold px-2 py-0.5 rounded-full">
                          <Home className="w-3 h-3 text-blue-600" />
                          <span>استعارة خارجية (للمنزل)</span>
                        </span>
                      )}

                      {/* عدد النسخ - واضح ومميز */}
                      {copiesInfo.available > 0 ? (
                        <span
                          className="inline-flex items-center gap-1.5 bg-emerald-50 text-emerald-800 border border-emerald-300/80 text-xs font-bold px-2.5 py-0.5 rounded-full shadow-2xs"
                          title={`المتوفر للإعارة حالياً: ${copiesInfo.available} من أصل ${copiesInfo.total} نسخ`}
                        >
                          <Layers className="w-3.5 h-3.5 text-emerald-600" />
                          <span>
                            النسخ المتوفرة: <strong className="font-mono text-emerald-950 font-black">{copiesInfo.available}</strong> من {copiesInfo.total}
                          </span>
                        </span>
                      ) : (
                        <span
                          className="inline-flex items-center gap-1.5 bg-rose-50 text-rose-800 border border-rose-300 text-xs font-bold px-2.5 py-0.5 rounded-full shadow-2xs"
                          title={`جميع النسخ (${copiesInfo.total}) معارة أو غير متوفرة حالياً`}
                        >
                          <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                          <span>
                            نفدت النسخ: <strong className="font-mono text-rose-950 font-black">0</strong> من {copiesInfo.total} متوفرة
                          </span>
                        </span>
                      )}

                      {copiesInfo.shelf && (
                        <span className="inline-flex items-center gap-1 bg-slate-100 text-slate-700 border border-slate-200 text-[11px] font-medium px-2 py-0.5 rounded-md">
                          <MapPin className="w-3 h-3 text-slate-500" />
                          <span>الرف: {copiesInfo.shelf}</span>
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      {req.book_author && <span>المؤلف: {req.book_author}</span>}
                      {req.book_barcode && (
                        <>
                          <span className="text-slate-300">•</span>
                          <span className="font-mono">الباركود/الكعب: <strong className="text-slate-700">{req.book_barcode}</strong></span>
                        </>
                      )}
                    </div>

                  {/* Student Details */}
                  <div className="flex flex-wrap items-center gap-3 pt-1 text-xs text-slate-700 bg-slate-50 p-2.5 rounded-xl border border-slate-200/60">
                    <div className="flex items-center gap-1.5 font-bold text-blue-900">
                      <User className="w-3.5 h-3.5 text-blue-600" />
                      <span>{req.user_name}</span>
                    </div>
                    {req.user_grade && (
                      <>
                        <span className="text-slate-400">|</span>
                        <span>الصف: <strong>{req.user_grade}</strong></span>
                      </>
                    )}
                    {req.user_student_id && (
                      <>
                        <span className="text-slate-400">|</span>
                        <span className="flex items-center gap-1 font-mono">
                          <span className="text-slate-500 font-sans">السجل المدني:</span>
                          <strong className="text-slate-800">{req.user_student_id}</strong>
                        </span>
                      </>
                    )}
                    {req.user_phone && (
                      <>
                        <span className="text-slate-400">|</span>
                        <span className="flex items-center gap-1 font-mono">
                          <span className="text-slate-500 font-sans">رقم الجوال:</span>
                          <strong className="text-slate-800">{req.user_phone}</strong>
                        </span>
                      </>
                    )}
                  </div>

                  {req.notes && (
                    <p className="text-xs text-amber-800 bg-amber-50 p-2 rounded-lg border border-amber-200/60">
                      <strong>ملاحظة الطالب:</strong> {req.notes}
                    </p>
                  )}

                  {req.reject_reason && (
                    <p className="text-xs text-rose-800 bg-rose-50 p-2 rounded-lg border border-rose-200/60">
                      <strong>سبب الرفض:</strong> {req.reject_reason}
                    </p>
                  )}

                  <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                    <Calendar className="w-3 h-3" />
                    <span>تاريخ تقديم الطلب: {new Date(req.request_date).toLocaleString('ar-SA')}</span>
                    {req.processed_by && (
                      <span className="mr-2">بواسطة: {req.processed_by}</span>
                    )}
                  </div>
                </div>
              </div>

              {/* Actions Right */}
              <div className="flex flex-wrap items-center gap-2 w-full md:w-auto md:self-center shrink-0 pt-2 md:pt-0 border-t border-slate-100 md:border-t-0">
                {req.status === 'pending' ? (
                  <>
                    <button
                      onClick={() => openApproveModal(req)}
                      disabled={actionLoading === req.id}
                      className="flex-1 md:flex-initial justify-center bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-4 py-2.5 rounded-xl transition flex items-center gap-1.5 shadow-xs cursor-pointer disabled:bg-slate-300"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>قبول الطلب</span>
                    </button>
                    <button
                      onClick={() => setRejectModalReq(req)}
                      disabled={actionLoading === req.id}
                      className="flex-1 md:flex-initial justify-center bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-bold px-4 py-2.5 rounded-xl transition flex items-center gap-1.5 cursor-pointer"
                    >
                      <XCircle className="w-4 h-4" />
                      <span>رفض الطلب</span>
                    </button>
                  </>
                ) : (
                  <span className="text-xs text-slate-400 italic">
                    تمت معالجة هذا الطلب
                  </span>
                )}
              </div>
            </div>
          );
        })
      )}
    </div>

      {/* Loan Days & Approval Confirmation Modal */}
      {loanDaysModal && (() => {
        const modalCopies = getBookCopiesInfo(loanDaysModal);
        return (
          <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
            <div className="bg-white rounded-t-3xl sm:rounded-2xl max-w-md w-full p-4 sm:p-6 shadow-xl border border-slate-200 space-y-4 animate-in slide-in-from-bottom sm:slide-in-from-bottom-0 sm:zoom-in-95 duration-200 max-h-[92vh] overflow-y-auto overscroll-contain safe-bottom">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-emerald-600">
                  <CheckCircle2 className="w-5 h-5" />
                  <h3 className="text-base font-bold text-slate-900">اعتماد طلب الاستعارة وتحديد المدة</h3>
                </div>
                <button
                  onClick={() => setLoanDaysModal(null)}
                  className="text-slate-400 hover:text-slate-600 w-8 h-8 flex items-center justify-center rounded-full hover:bg-slate-100 text-base cursor-pointer"
                >
                  ✕
                </button>
              </div>
              <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-200 text-xs flex flex-wrap items-center gap-3 text-slate-700">
                <span className="font-bold text-blue-900">{loanDaysModal.user_name}</span>
                {loanDaysModal.user_grade && <span>الصف: <strong>{loanDaysModal.user_grade}</strong></span>}
                {loanDaysModal.user_student_id && (
                  <span className="font-mono">السجل المدني: <strong>{loanDaysModal.user_student_id}</strong></span>
                )}
                {loanDaysModal.user_phone && (
                  <span className="font-mono">رقم الجوال: <strong>{loanDaysModal.user_phone}</strong></span>
                )}
              </div>

              {/* Book & Copies Info Box */}
              <div className="bg-slate-50 p-3 rounded-2xl border border-slate-200 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-600 font-medium">حالة النسخ في المكتبة:</span>
                  {modalCopies.available > 0 ? (
                    <span className="inline-flex items-center gap-1 font-bold text-emerald-800 bg-emerald-100/80 px-2.5 py-0.5 rounded-lg border border-emerald-300">
                      <Layers className="w-3.5 h-3.5 text-emerald-700" />
                      <span>متوفر {modalCopies.available} من أصل {modalCopies.total} نسخ</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 font-bold text-rose-800 bg-rose-100/90 px-2.5 py-0.5 rounded-lg border border-rose-300 animate-pulse">
                      <AlertTriangle className="w-3.5 h-3.5 text-rose-700" />
                      <span>نفدت النسخ (0 من {modalCopies.total} متوفرة)</span>
                    </span>
                  )}
                </div>
                {modalCopies.shelf && (
                  <div className="flex items-center gap-1.5 text-xs text-slate-600">
                    <MapPin className="w-3.5 h-3.5 text-slate-400" />
                    <span>موقع الرف: <strong>{modalCopies.shelf}</strong></span>
                  </div>
                )}
                {modalCopies.available === 0 && (
                  <div className="p-2 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-[11px] font-bold flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                    <span>تنبيه: جميع نسخ هذا الكتاب معارة حالياً.</span>
                  </div>
                )}
              </div>

            {/* Loan Type Choice */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">نوع الاستعارة المعتمدة:</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setApprovalLoanType('external');
                    if (selectedDays === 0) setSelectedDays(14);
                  }}
                  className={`p-2.5 rounded-xl border text-right transition cursor-pointer flex items-center gap-2 ${
                    approvalLoanType === 'external'
                      ? 'bg-blue-600 text-white border-blue-600 shadow-2xs font-bold'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <Home className="w-4 h-4 shrink-0" />
                  <div>
                    <span className="text-xs block">استعارة خارجية</span>
                    <span className={`text-[10px] block ${approvalLoanType === 'external' ? 'text-blue-100' : 'text-slate-500'}`}>
                      للمنزل (أيام محددة)
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setApprovalLoanType('internal');
                    setSelectedDays(0);
                  }}
                  className={`p-2.5 rounded-xl border text-right transition cursor-pointer flex items-center gap-2 ${
                    approvalLoanType === 'internal'
                      ? 'bg-amber-600 text-white border-amber-600 shadow-2xs font-bold'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <School className="w-4 h-4 shrink-0" />
                  <div>
                    <span className="text-xs block">استعارة داخلية</span>
                    <span className={`text-[10px] block ${approvalLoanType === 'internal' ? 'text-amber-100' : 'text-slate-500'}`}>
                      قاعة المكتبة (نفس اليوم)
                    </span>
                  </div>
                </button>
              </div>
            </div>

            {/* Duration Selector for Approved Loan */}
            <div className="bg-slate-50 p-3.5 rounded-2xl border border-slate-200 space-y-2.5">
              <label className="block text-xs font-bold text-slate-800">
                {approvalLoanType === 'internal' ? 'مدة الاستعارة الداخلية المعتمدة:' : 'مدة الإعارة الخارجية المعتمدة:'}
              </label>

              {approvalLoanType === 'internal' ? (
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                  {[
                    { days: 0, label: 'نفس اليوم' },
                    { days: 1, label: 'يوم واحد' },
                    { days: 2, label: 'يومان' },
                    { days: 3, label: '3 أيام' },
                  ].map((item) => (
                    <button
                      key={item.days}
                      type="button"
                      onClick={() => {
                        setSelectedDays(item.days);
                        setIsCustomDays(false);
                      }}
                      className={`py-2 px-1 text-xs font-bold rounded-xl border transition cursor-pointer text-center ${
                        !isCustomDays && selectedDays === item.days
                          ? 'bg-amber-600 text-white border-amber-600 shadow-2xs'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}

                  <button
                    type="button"
                    onClick={() => {
                      setIsCustomDays(true);
                      if (!customDaysValue) setCustomDaysValue('4');
                    }}
                    className={`py-2 px-1 text-xs font-bold rounded-xl border transition cursor-pointer text-center ${
                      isCustomDays
                        ? 'bg-amber-600 text-white border-amber-600 shadow-2xs ring-2 ring-amber-200'
                        : 'bg-white border-dashed border-amber-300 text-amber-800 hover:bg-amber-50'
                    }`}
                  >
                    مدة محددة ✍️
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                  {[
                    { days: 7, label: 'أسبوع (7)' },
                    { days: 14, label: 'أسبوعان (14)' },
                    { days: 21, label: '3 أسابيع (21)' },
                    { days: 30, label: 'شهر (30)' },
                  ].map((item) => (
                    <button
                      key={item.days}
                      type="button"
                      onClick={() => {
                        setSelectedDays(item.days);
                        setIsCustomDays(false);
                      }}
                      className={`py-2 px-1 text-xs font-bold rounded-xl border transition cursor-pointer text-center ${
                        !isCustomDays && selectedDays === item.days
                          ? 'bg-blue-600 text-white border-blue-600 shadow-2xs'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}

                  <button
                    type="button"
                    onClick={() => {
                      setIsCustomDays(true);
                      if (!customDaysValue) setCustomDaysValue('10');
                    }}
                    className={`py-2 px-1 text-xs font-bold rounded-xl border transition cursor-pointer text-center ${
                      isCustomDays
                        ? 'bg-blue-600 text-white border-blue-600 shadow-2xs ring-2 ring-blue-200'
                        : 'bg-white border-dashed border-blue-300 text-blue-800 hover:bg-blue-50'
                    }`}
                  >
                    مدة محددة ✍️
                  </button>
                </div>
              )}

              {/* Custom Number Input */}
              {isCustomDays && (
                <div className="bg-white p-3 rounded-xl border-2 border-amber-300 space-y-1.5 animate-in fade-in duration-150">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                    <span>اكتب عدد الأيام يدوياً:</span>
                    <span className="text-[10px] text-amber-800 bg-amber-50 px-2 py-0.5 rounded border border-amber-200 font-mono">
                      {parseInt(customDaysValue, 10) === 0 ? 'نفس اليوم' : `${parseInt(customDaysValue, 10) || 0} يوم`}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const min = approvalLoanType === 'internal' ? 0 : 1;
                        const cur = parseInt(customDaysValue, 10) || min;
                        setCustomDaysValue(Math.max(min, cur - 1).toString());
                      }}
                      className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold flex items-center justify-center transition cursor-pointer"
                    >
                      -
                    </button>
                    <input
                      type="number"
                      min={approvalLoanType === 'internal' ? 0 : 1}
                      max={365}
                      value={customDaysValue}
                      onChange={(e) => setCustomDaysValue(e.target.value)}
                      placeholder={approvalLoanType === 'internal' ? '0 لنفس اليوم، أو اكتب الأيام' : 'مثال: 10'}
                      className="flex-1 text-center font-bold font-mono py-1.5 px-3 border border-slate-300 rounded-lg text-xs outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const cur = parseInt(customDaysValue, 10) || 0;
                        setCustomDaysValue((cur + 1).toString());
                      }}
                      className="w-8 h-8 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold flex items-center justify-center transition cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="bg-emerald-50 p-3 rounded-xl border border-emerald-200 text-emerald-800 text-xs flex items-start gap-2">
              <Check className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
              <span>
                سيتم خصم نسخة واحدة من الفهرس تلقائياً وإصدار موعد استرجاع وتنبيه الطالب بالتوجه لاستلام الكتاب.
              </span>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                onClick={() => setLoanDaysModal(null)}
                className="text-xs text-slate-600 hover:text-slate-900 px-4 py-2 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer"
              >
                إلغاء
              </button>
              <button
                onClick={handleConfirmApprove}
                disabled={actionLoading === loanDaysModal.id}
                className="text-xs bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-4 py-2 rounded-lg shadow-xs cursor-pointer flex items-center gap-1.5"
              >
                {actionLoading === loanDaysModal.id && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                <span>تأكيد الإعارة والموافقة</span>
              </button>
            </div>
          </div>
        </div>
      );
    })()}

      {/* Reject Modal */}
      {rejectModalReq && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white rounded-t-3xl sm:rounded-2xl max-w-md w-full p-4 sm:p-6 shadow-xl border border-slate-200 space-y-4 animate-in slide-in-from-bottom sm:slide-in-from-bottom-0 sm:zoom-in-95 duration-200 max-h-[92vh] overflow-y-auto overscroll-contain safe-bottom">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-rose-600">
                <XCircle className="w-5 h-5" />
                <h3 className="text-base font-bold text-slate-900">رفض طلب الاستعارة</h3>
              </div>
              <button
                onClick={() => setRejectModalReq(null)}
                className="text-slate-400 hover:text-slate-600 w-8 h-8 flex items-center justify-center rounded-full hover:bg-slate-100 text-base cursor-pointer"
              >
                ✕
              </button>
            </div>
            <p className="text-xs text-slate-600">
              أنت بصدد رفض طلب استعارة كتاب <strong>"{rejectModalReq.book_title}"</strong> للطالب{' '}
              <strong>"{rejectModalReq.user_name}"</strong>. يرجى تحديد سبب الرفض ليظهر للطالب:
            </p>

            {(() => {
              const rejectCopies = getBookCopiesInfo(rejectModalReq);
              return (
                <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-200 text-xs flex items-center justify-between">
                  <span className="text-slate-500 font-medium">حالة النسخ لهذا الكتاب:</span>
                  {rejectCopies.available > 0 ? (
                    <span className="font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                      متوفر {rejectCopies.available} من أصل {rejectCopies.total} نسخ
                    </span>
                  ) : (
                    <span className="font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded border border-rose-200">
                      نفدت النسخ بالكامل (0 من {rejectCopies.total})
                    </span>
                  )}
                </div>
              );
            })()}

            <div className="space-y-2 text-xs">
              {[
                'لا توجد نسخ متوفرة حالياً في المكتبة',
                'تجاوز الطالب الحد الأقصى للإعارة المسموح به',
                'حساب المستعير موقوف مؤقتاً لمراجعة إدارة المكتبة',
                'الكتاب مخصص للمطالعة الداخلية فقط في قاعة القراءة',
              ].map((reason) => (
                <label
                  key={reason}
                  className="flex items-center gap-2.5 p-2.5 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer"
                >
                  <input
                    type="radio"
                    name="rejectReason"
                    value={reason}
                    checked={rejectReason === reason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    className="text-rose-600"
                  />
                  <span className="text-slate-700">{reason}</span>
                </label>
              ))}

              <div className="pt-1">
                <input
                  type="text"
                  placeholder="أو اكتب سبباً مخصصاً..."
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-lg p-2.5 text-base sm:text-xs text-slate-800 outline-none focus:bg-white focus:ring-2 focus:ring-rose-500"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                onClick={() => setRejectModalReq(null)}
                className="text-xs text-slate-600 hover:text-slate-900 px-4 py-2 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer"
              >
                إلغاء
              </button>
              <button
                onClick={handleConfirmReject}
                disabled={actionLoading === rejectModalReq.id}
                className="text-xs bg-rose-600 hover:bg-rose-700 text-white font-bold px-4 py-2 rounded-lg shadow-xs cursor-pointer flex items-center gap-1.5"
              >
                {actionLoading === rejectModalReq.id && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                <span>تأكيد رفض الطلب</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
