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
  MapPin,
  Lock,
  ShieldCheck
} from 'lucide-react';
import { Book as BookType, BorrowRequest, BorrowRequestStatus } from '../types';
import { getUserRoleLabel } from '../utils/userRoles';
import { evaluateExternalBorrowRestriction } from '../utils/borrowRestrictions';

interface BorrowRequestsReviewModuleProps {
  requests: BorrowRequest[];
  books?: BookType[];
  siteSettings?: Record<string, any> | null;
  onRefresh: () => void;
  onApprove: (requestId: number, days?: number, loanType?: 'external' | 'internal') => Promise<boolean>;
  onReject: (requestId: number, reason: string) => Promise<boolean>;
}

export const BorrowRequestsReviewModule: React.FC<BorrowRequestsReviewModuleProps> = ({
  requests,
  books = [],
  siteSettings,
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
    const copies = getBookCopiesInfo(req);
    const restriction = evaluateExternalBorrowRestriction(
      { total_copies: copies.total, available_copies: copies.available },
      siteSettings,
      { isStaffAction: true }
    );
    const type: 'external' | 'internal' = restriction.blocked
      ? 'internal'
      : req.loan_type === 'internal'
      ? 'internal'
      : 'external';
    const reqDays =
      type === 'internal' && req.loan_type !== 'internal'
        ? 0
        : req.requested_days !== undefined && req.requested_days !== null
        ? req.requested_days
        : type === 'internal'
        ? 0
        : 14;
    setApprovalLoanType(type);
    const presets = type === 'internal' ? [0, 1, 2, 3] : [7, 14, 21, 30];
    if (presets.includes(reqDays)) {
      setSelectedDays(reqDays);
      setIsCustomDays(false);
      setCustomDaysValue(String(reqDays));
    } else {
      setSelectedDays(reqDays);
      setIsCustomDays(true);
      setCustomDaysValue(String(reqDays));
    }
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
  const completedCount = requests.filter((r) => r.status === 'completed').length;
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
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400 mb-1">
            <Inbox className="w-5 h-5" />
            <span className="text-xs font-bold uppercase tracking-wider">مكتبة ثانوية الفيصل - اعتماد الطلبات</span>
          </div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">مراجعة طلبات استعارة الكتب المدرسية</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            الاطلاع على طلبات الاستعارة المقدمة من الطلاب، مراجعة توفر النسخ، وتأكيد الموافقة أو الرفض مع تحديد الأسباب.
          </p>
        </div>

        <button
          type="button"
          onClick={async () => {
            setActionLoading(-1);
            try {
              await onRefresh();
            } finally {
              setActionLoading(null);
            }
          }}
          disabled={actionLoading === -1}
          className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-4 py-2.5 rounded-xl transition flex items-center gap-2 cursor-pointer shadow-xs disabled:opacity-60"
        >
          <RefreshCw className={`w-4 h-4 ${actionLoading === -1 ? 'animate-spin' : ''}`} />
          <span>{actionLoading === -1 ? 'جاري المزامنة...' : 'مزامنة الإعارات والطلبات'}</span>
        </button>
      </div>

      {/* Stats Counter */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div
          onClick={() => setStatusFilter('pending')}
          className={`p-4 rounded-2xl border transition cursor-pointer ${
            statusFilter === 'pending'
              ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-400 dark:border-amber-600 ring-2 ring-amber-200 dark:ring-amber-500/30'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-amber-300 dark:hover:border-amber-600'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-600 dark:text-slate-300">طلبات قيد المراجعة</span>
            <span className="w-7 h-7 rounded-lg bg-amber-100 dark:bg-amber-900/60 text-amber-700 dark:text-amber-300 flex items-center justify-center font-bold text-xs">
              <Clock className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl font-black text-amber-600 dark:text-amber-400 mt-2">{pendingCount}</div>
          <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-1">تنتظر قرار الاعتماد</p>
        </div>

        <div
          onClick={() => setStatusFilter('approved')}
          className={`p-4 rounded-2xl border transition cursor-pointer ${
            statusFilter === 'approved'
              ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-400 dark:border-emerald-600 ring-2 ring-emerald-200 dark:ring-emerald-500/30'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-emerald-300 dark:hover:border-emerald-600'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-600 dark:text-slate-300">طلبات مقبولة ومعتمدة</span>
            <span className="w-7 h-7 rounded-lg bg-emerald-100 dark:bg-emerald-900/60 text-emerald-700 dark:text-emerald-300 flex items-center justify-center font-bold text-xs">
              <CheckCircle2 className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-2">{approvedCount}</div>
          <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-1">تم تسليمها أو حجزها</p>
        </div>

        <div
          onClick={() => setStatusFilter('rejected')}
          className={`p-4 rounded-2xl border transition cursor-pointer ${
            statusFilter === 'rejected'
              ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-400 dark:border-rose-600 ring-2 ring-rose-200 dark:ring-rose-500/30'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-rose-300 dark:hover:border-rose-600'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-slate-600 dark:text-slate-300">طلبات مرفوضة</span>
            <span className="w-7 h-7 rounded-lg bg-rose-100 dark:bg-rose-900/60 text-rose-700 dark:text-rose-300 flex items-center justify-center font-bold text-xs">
              <XCircle className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl font-black text-rose-600 dark:text-rose-400 mt-2">{rejectedCount}</div>
          <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-1">مع أسباب الرفض المسجلة</p>
        </div>
      </div>

      {/* Search & Filter bar */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-slate-200 dark:border-slate-800 shadow-sm flex flex-col md:flex-row items-center justify-between gap-3 sm:gap-4">
        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ابحث باسم الطالب، السجل المدني، عنوان الكتاب..."
            className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl pr-10 pl-4 py-2.5 text-base sm:text-xs text-slate-900 dark:text-slate-100 focus:bg-white dark:focus:bg-slate-900 focus:ring-2 focus:ring-blue-500 outline-none placeholder:text-slate-400 dark:placeholder:text-slate-500"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 scrollbar-none w-full md:w-auto">
          <button
            onClick={() => setStatusFilter('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
              statusFilter === 'all'
                ? 'bg-slate-900 dark:bg-blue-600 text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            جميع الطلبات ({requests.length})
          </button>
          <button
            onClick={() => setStatusFilter('pending')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
              statusFilter === 'pending'
                ? 'bg-amber-600 text-white'
                : 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/60'
            }`}
          >
            قيد الانتظار ({pendingCount})
          </button>
          <button
            onClick={() => setStatusFilter('approved')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
              statusFilter === 'approved'
                ? 'bg-emerald-600 text-white'
                : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/60'
            }`}
          >
            المقبولة ({approvedCount})
          </button>
          <button
            onClick={() => setStatusFilter('completed')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
              statusFilter === 'completed'
                ? 'bg-slate-700 text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
            }`}
          >
            المكتملة / المرجعة ({completedCount})
          </button>
          <button
            onClick={() => setStatusFilter('rejected')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
              statusFilter === 'rejected'
                ? 'bg-rose-600 text-white'
                : 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-900/60'
            }`}
          >
            المرفوضة ({rejectedCount})
          </button>
        </div>
      </div>

      {/* Requests List */}
      <div className="space-y-3.5">
        {filteredRequests.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-12 border border-slate-200 dark:border-slate-800 text-center space-y-3">
            <Inbox className="w-12 h-12 text-slate-300 dark:text-slate-600 mx-auto" />
            <h3 className="text-sm font-bold text-slate-700 dark:text-slate-200">لا توجد طلبات استعارة مطابقة للبحث</h3>
            <p className="text-xs text-slate-400 dark:text-slate-500">يمكنك تغيير الفلتر أو البحث عن اسم طالب آخر.</p>
          </div>
        ) : (
          filteredRequests.map((req) => {
            const copiesInfo = getBookCopiesInfo(req);
            return (
              <div
                key={req.id}
                className="bg-white dark:bg-slate-900 rounded-2xl p-5 border border-slate-200 dark:border-slate-800 shadow-xs hover:border-slate-300 dark:hover:border-slate-700 transition flex flex-col md:flex-row items-start md:items-center justify-between gap-5"
              >
                {/* Info Left */}
                <div className="flex items-start gap-4">
                  {req.book_cover_url ? (
                    <img
                      src={req.book_cover_url}
                      alt={req.book_title}
                      referrerPolicy="no-referrer"
                      className="w-16 h-22 object-cover rounded-lg border border-slate-200 dark:border-slate-700 shrink-0 shadow-2xs"
                    />
                  ) : (
                    <div className="w-16 h-22 bg-slate-100 dark:bg-slate-800 rounded-lg flex items-center justify-center text-slate-400 dark:text-slate-500 shrink-0">
                      <BookOpen className="w-6 h-6" />
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-mono font-bold text-slate-500 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded">
                        طلب #{req.id}
                      </span>
                      <h3 className="book-title-text text-base font-bold text-slate-900 dark:text-slate-100">{req.book_title}</h3>
                      <span
                        className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                          req.status === 'pending'
                            ? 'bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300'
                            : req.status === 'approved'
                            ? 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300'
                            : req.status === 'rejected'
                            ? 'bg-rose-100 dark:bg-rose-950/70 text-rose-800 dark:text-rose-300'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {req.status === 'pending' && 'قيد المراجعة'}
                        {req.status === 'approved' && 'تمت الموافقة'}
                        {req.status === 'rejected' && 'مرفوض'}
                        {req.status === 'completed' && 'مكتمل (تم الإرجاع)'}
                      </span>

                      {req.loan_type === 'internal' ? (
                        <span className="inline-flex items-center gap-1 bg-amber-50 dark:bg-amber-950/50 text-amber-900 dark:text-amber-200 border border-amber-300 dark:border-amber-800/70 text-[10px] font-bold px-2 py-0.5 rounded-full">
                          <School className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                          <span>استعارة داخلية (قاعة المكتبة)</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 bg-blue-50 dark:bg-blue-950/50 text-blue-900 dark:text-blue-200 border border-blue-200 dark:border-blue-800/70 text-[10px] font-bold px-2 py-0.5 rounded-full">
                          <Home className="w-3 h-3 text-blue-600 dark:text-blue-400" />
                          <span>استعارة خارجية (للمنزل)</span>
                        </span>
                      )}

                      {req.requested_days !== undefined && (
                        <span className="inline-flex items-center gap-1 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-800 dark:text-indigo-200 border border-indigo-200 dark:border-indigo-800/70 text-[10px] font-bold px-2 py-0.5 rounded-full">
                          <Clock className="w-3 h-3 text-indigo-600 dark:text-indigo-400" />
                          <span>
                            المدة المطلوبة: {req.requested_days === 0 ? 'نفس اليوم' : `${req.requested_days} يوم`}
                          </span>
                        </span>
                      )}

                      {/* عدد النسخ - واضح ومميز */}
                      {copiesInfo.available > 0 ? (
                        <span
                          className="inline-flex items-center gap-1.5 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border border-emerald-300/80 dark:border-emerald-800/70 text-xs font-bold px-2.5 py-0.5 rounded-full shadow-2xs"
                          title={`المتوفر للإعارة حالياً: ${copiesInfo.available} من أصل ${copiesInfo.total} نسخ`}
                        >
                          <Layers className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          <span>
                            النسخ المتوفرة: <strong className="font-mono text-emerald-950 dark:text-emerald-200 font-black">{copiesInfo.available}</strong> من {copiesInfo.total}
                          </span>
                        </span>
                      ) : (
                        <span
                          className="inline-flex items-center gap-1.5 bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-300 border border-rose-300 dark:border-rose-800/70 text-xs font-bold px-2.5 py-0.5 rounded-full shadow-2xs"
                          title={`جميع النسخ (${copiesInfo.total}) معارة أو غير متوفرة حالياً`}
                        >
                          <AlertTriangle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                          <span>
                            نفدت النسخ: <strong className="font-mono text-rose-950 dark:text-rose-200 font-black">0</strong> من {copiesInfo.total} متوفرة
                          </span>
                        </span>
                      )}

                      {copiesInfo.shelf && (
                        <span className="inline-flex items-center gap-1 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 text-[11px] font-medium px-2 py-0.5 rounded-md">
                          <MapPin className="w-3 h-3 text-slate-500 dark:text-slate-400" />
                          <span>الرف: {copiesInfo.shelf}</span>
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      {req.book_author && <span>المؤلف: {req.book_author}</span>}
                      {req.book_barcode && (
                        <>
                          <span className="text-slate-300 dark:text-slate-600">•</span>
                          <span className="font-mono">الباركود/الكعب: <strong className="text-slate-700 dark:text-slate-200">{req.book_barcode}</strong></span>
                        </>
                      )}
                    </div>

                  {/* Student Details */}
                  <div className="flex flex-wrap items-center gap-3 pt-1 text-xs text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/70 p-2.5 rounded-xl border border-slate-200/60 dark:border-slate-700">
                    <div className="flex items-center gap-1.5 font-bold text-blue-900 dark:text-blue-300">
                      <User className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                      <span>{req.user_name}</span>
                    </div>
                    {(req.user_is_teacher || req.user_role === 'teacher' || (req.user_role && req.user_role !== 'student')) ? (
                      <>
                        <span className="text-slate-400 dark:text-slate-600">|</span>
                        <span className="bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800 px-2 py-0.5 rounded-full font-bold text-[11px]">
                          {getUserRoleLabel({ role: req.user_role, is_teacher: req.user_is_teacher })}
                        </span>
                      </>
                    ) : (
                      req.user_grade && (
                        <>
                          <span className="text-slate-400 dark:text-slate-600">|</span>
                          <span>الصف: <strong>{req.user_grade}</strong></span>
                        </>
                      )
                    )}
                    {req.user_student_id && (
                      <>
                        <span className="text-slate-400 dark:text-slate-600">|</span>
                        <span className="flex items-center gap-1 font-mono">
                          <span className="text-slate-500 dark:text-slate-400 font-sans">السجل المدني:</span>
                          <strong className="text-slate-800 dark:text-slate-100">{req.user_student_id}</strong>
                        </span>
                      </>
                    )}
                    {req.user_phone && (
                      <>
                        <span className="text-slate-400 dark:text-slate-600">|</span>
                        <span className="flex items-center gap-1 font-mono">
                          <span className="text-slate-500 dark:text-slate-400 font-sans">رقم الجوال:</span>
                          <strong className="text-slate-800 dark:text-slate-100">{req.user_phone}</strong>
                        </span>
                      </>
                    )}
                  </div>

                  {req.notes && (
                    <p className="text-xs text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/40 p-2 rounded-lg border border-amber-200/60 dark:border-amber-800/60">
                      <strong>ملاحظة الطالب:</strong> {req.notes}
                    </p>
                  )}

                  {req.reject_reason && (
                    <p className="text-xs text-rose-800 dark:text-rose-200 bg-rose-50 dark:bg-rose-950/40 p-2 rounded-lg border border-rose-200/60 dark:border-rose-800/60">
                      <strong>سبب الرفض:</strong> {req.reject_reason}
                    </p>
                  )}

                  <div className="text-[11px] text-slate-400 dark:text-slate-500 flex items-center gap-1.5">
                    <Calendar className="w-3 h-3" />
                    <span>تاريخ تقديم الطلب: {new Date(req.request_date).toLocaleString('ar-SA')}</span>
                    {req.processed_by && (
                      <span className="mr-2">بواسطة: {req.processed_by}</span>
                    )}
                  </div>
                </div>
              </div>

              {/* Actions Right */}
              <div className="flex flex-wrap items-center gap-2 w-full md:w-auto md:self-center shrink-0 pt-2 md:pt-0 border-t border-slate-100 dark:border-slate-800 md:border-t-0">
                {req.status === 'pending' ? (
                  <>
                    <button
                      onClick={() => openApproveModal(req)}
                      disabled={actionLoading === req.id}
                      className="flex-1 md:flex-initial justify-center bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold px-4 py-2.5 rounded-xl transition flex items-center gap-1.5 shadow-xs cursor-pointer disabled:bg-slate-300 dark:disabled:bg-slate-700"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>قبول الطلب</span>
                    </button>
                    <button
                      onClick={() => setRejectModalReq(req)}
                      disabled={actionLoading === req.id}
                      className="flex-1 md:flex-initial justify-center bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/70 text-xs font-bold px-4 py-2.5 rounded-xl transition flex items-center gap-1.5 cursor-pointer"
                    >
                      <XCircle className="w-4 h-4" />
                      <span>رفض الطلب</span>
                    </button>
                  </>
                ) : (
                  <span className="text-xs text-slate-400 dark:text-slate-500 italic">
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
          <div className="fixed inset-0 z-50 bg-slate-900/60 dark:bg-slate-950/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
            <div className="bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-2xl max-w-md w-full p-4 sm:p-6 shadow-xl border border-slate-200 dark:border-slate-800 space-y-4 animate-in slide-in-from-bottom sm:slide-in-from-bottom-0 sm:zoom-in-95 duration-200 max-h-[92dvh] overflow-y-auto overscroll-contain safe-bottom text-slate-900 dark:text-slate-100">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400">
                  <CheckCircle2 className="w-5 h-5" />
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">اعتماد طلب الاستعارة وتحديد المدة</h3>
                </div>
                <button
                  onClick={() => setLoanDaysModal(null)}
                  className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 w-10 h-10 sm:w-8 sm:h-8 flex items-center justify-center rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-base cursor-pointer shrink-0"
                >
                  ✕
                </button>
              </div>
              <div className="bg-slate-50 dark:bg-slate-800/70 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs flex flex-wrap items-center gap-3 text-slate-700 dark:text-slate-300">
                <span className="font-bold text-blue-900 dark:text-blue-300">{loanDaysModal.user_name}</span>
                {(loanDaysModal.user_is_teacher || loanDaysModal.user_role === 'teacher' || (loanDaysModal.user_role && loanDaysModal.user_role !== 'student')) ? (
                  <span className="bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800 px-2 py-0.5 rounded-full font-bold text-[11px]">
                    {getUserRoleLabel({ role: loanDaysModal.user_role, is_teacher: loanDaysModal.user_is_teacher })}
                  </span>
                ) : (
                  loanDaysModal.user_grade && <span>الصف: <strong>{loanDaysModal.user_grade}</strong></span>
                )}
                {loanDaysModal.user_student_id && (
                  <span className="font-mono">السجل المدني: <strong>{loanDaysModal.user_student_id}</strong></span>
                )}
                {loanDaysModal.user_phone && (
                  <span className="font-mono">رقم الجوال: <strong>{loanDaysModal.user_phone}</strong></span>
                )}
              </div>

              {/* Book & Copies Info Box */}
              <div className="bg-slate-50 dark:bg-slate-800/70 p-3 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-600 dark:text-slate-300 font-medium">حالة النسخ في المكتبة:</span>
                  {modalCopies.available > 0 ? (
                    <span className="inline-flex items-center gap-1 font-bold text-emerald-800 dark:text-emerald-300 bg-emerald-100/80 dark:bg-emerald-950/60 px-2.5 py-0.5 rounded-lg border border-emerald-300 dark:border-emerald-800/70">
                      <Layers className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                      <span>متوفر {modalCopies.available} من أصل {modalCopies.total} نسخ</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 font-bold text-rose-800 dark:text-rose-300 bg-rose-100/90 dark:bg-rose-950/60 px-2.5 py-0.5 rounded-lg border border-rose-300 dark:border-rose-800/70 animate-pulse">
                      <AlertTriangle className="w-3.5 h-3.5 text-rose-700 dark:text-rose-400" />
                      <span>نفدت النسخ (0 من {modalCopies.total} متوفرة)</span>
                    </span>
                  )}
                </div>
                {modalCopies.shelf && (
                  <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                    <MapPin className="w-3.5 h-3.5 text-slate-400" />
                    <span>موقع الرف: <strong>{modalCopies.shelf}</strong></span>
                  </div>
                )}
                {modalCopies.available === 0 && (
                  <div className="p-2 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/70 rounded-xl text-rose-800 dark:text-rose-200 text-[11px] font-bold flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0" />
                    <span>تنبيه: جميع نسخ هذا الكتاب معارة حالياً.</span>
                  </div>
                )}
              </div>

            {/* Loan Type Choice */}
            {(() => {
              const modalRestriction = evaluateExternalBorrowRestriction(
                { total_copies: modalCopies.total, available_copies: modalCopies.available },
                siteSettings,
                { isStaffAction: true }
              );
              return (
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">نوع الاستعارة المعتمدة:</label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={modalRestriction.blocked}
                      onClick={() => {
                        if (modalRestriction.blocked) return;
                        setApprovalLoanType('external');
                        if (selectedDays === 0) setSelectedDays(14);
                      }}
                      className={`p-2.5 rounded-xl border text-right transition flex items-center gap-2 ${
                        modalRestriction.blocked
                          ? 'bg-slate-100 dark:bg-slate-900/50 text-slate-400 dark:text-slate-500 border-slate-200 dark:border-slate-800 opacity-75 cursor-not-allowed'
                          : approvalLoanType === 'external'
                          ? 'bg-blue-600 text-white border-blue-600 shadow-2xs font-bold cursor-pointer'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer'
                      }`}
                    >
                      <Home className="w-4 h-4 shrink-0" />
                      <div>
                        <span className="text-xs block">
                          استعارة خارجية {modalRestriction.blocked ? '(ممنوعة)' : ''}
                        </span>
                        <span
                          className={`text-[10px] block ${
                            modalRestriction.blocked
                              ? 'text-slate-400 dark:text-slate-500'
                              : approvalLoanType === 'external'
                              ? 'text-blue-100'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {modalRestriction.blocked ? 'متاح داخلياً فقط' : 'للمنزل (أيام محددة)'}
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
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                      }`}
                    >
                      <School className="w-4 h-4 shrink-0" />
                      <div>
                        <span className="text-xs block">استعارة داخلية</span>
                        <span className={`text-[10px] block ${approvalLoanType === 'internal' ? 'text-amber-100' : 'text-slate-500 dark:text-slate-400'}`}>
                          قاعة المكتبة (نفس اليوم)
                        </span>
                      </div>
                    </button>
                  </div>
                  {modalRestriction.blocked && (
                    <div className="mt-2 p-2.5 bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/70 rounded-xl text-amber-900 dark:text-amber-200 text-[11px] font-semibold flex items-start gap-2">
                      <Lock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                      <span>{modalRestriction.reason}</span>
                    </div>
                  )}
                  {modalRestriction.matchesThreshold && !modalRestriction.blocked && (
                    <div className="mt-2 p-2.5 bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800/70 rounded-xl text-blue-900 dark:text-blue-200 text-[11px] font-semibold flex items-start gap-2">
                      <ShieldCheck className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                      <span>ملاحظة: يُسمح لك بصلاحية المشرف بالاستثناء واعتماد الاستعارة الخارجية لهذا الكتاب.</span>
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Duration Selector for Approved Loan */}
            <div className="bg-slate-50 dark:bg-slate-800/70 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-2.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <label className="block text-xs font-bold text-slate-800 dark:text-slate-200">
                  {approvalLoanType === 'internal' ? 'مدة الاستعارة الداخلية المعتمدة:' : 'مدة الإعارة الخارجية المعتمدة:'}
                </label>
                {loanDaysModal.requested_days !== undefined && (
                  <span className="inline-flex items-center gap-1 bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/70 text-[10px] font-bold px-2 py-0.5 rounded-full">
                    <Clock className="w-3 h-3" />
                    <span>
                      طلب الطالب: {loanDaysModal.requested_days === 0 ? 'نفس اليوم' : `${loanDaysModal.requested_days} يوم`}
                    </span>
                  </span>
                )}
              </div>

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
                          : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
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
                        ? 'bg-amber-600 text-white border-amber-600 shadow-2xs ring-2 ring-amber-200 dark:ring-amber-500/40'
                        : 'bg-white dark:bg-slate-900 border-dashed border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40'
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
                          : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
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
                        ? 'bg-blue-600 text-white border-blue-600 shadow-2xs ring-2 ring-blue-200 dark:ring-blue-500/40'
                        : 'bg-white dark:bg-slate-900 border-dashed border-blue-300 dark:border-blue-700 text-blue-800 dark:text-blue-300 hover:bg-blue-50 dark:hover:bg-blue-950/40'
                    }`}
                  >
                    مدة محددة ✍️
                  </button>
                </div>
              )}

              {/* Custom Number Input */}
              {isCustomDays && (
                <div className="bg-white dark:bg-slate-900 p-3 rounded-xl border-2 border-amber-300 dark:border-amber-700 space-y-1.5 animate-in fade-in duration-150">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-200">
                    <span>اكتب عدد الأيام يدوياً:</span>
                    <span className="text-[10px] text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/50 px-2 py-0.5 rounded border border-amber-200 dark:border-amber-800 font-mono">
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
                      className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 font-bold flex items-center justify-center transition cursor-pointer"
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
                      className="flex-1 text-center font-bold font-mono py-1.5 px-3 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 border border-slate-300 dark:border-slate-700 rounded-lg text-xs outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const cur = parseInt(customDaysValue, 10) || 0;
                        setCustomDaysValue((cur + 1).toString());
                      }}
                      className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 font-bold flex items-center justify-center transition cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="bg-emerald-50 dark:bg-emerald-950/40 p-3 rounded-xl border border-emerald-200 dark:border-emerald-800/70 text-emerald-800 dark:text-emerald-200 text-xs flex items-start gap-2">
              <Check className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
              <span>
                سيتم خصم نسخة واحدة من الفهرس تلقائياً وإصدار موعد استرجاع وتنبيه الطالب بالتوجه لاستلام الكتاب.
              </span>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                onClick={() => setLoanDaysModal(null)}
                className="text-xs text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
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
        <div className="fixed inset-0 z-50 bg-slate-900/60 dark:bg-slate-950/75 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-2xl max-w-md w-full p-4 sm:p-6 shadow-xl border border-slate-200 dark:border-slate-800 space-y-4 animate-in slide-in-from-bottom sm:slide-in-from-bottom-0 sm:zoom-in-95 duration-200 max-h-[92dvh] overflow-y-auto overscroll-contain safe-bottom text-slate-900 dark:text-slate-100">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-rose-600 dark:text-rose-400">
                <XCircle className="w-5 h-5" />
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">رفض طلب الاستعارة</h3>
              </div>
              <button
                onClick={() => setRejectModalReq(null)}
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 w-10 h-10 sm:w-8 sm:h-8 flex items-center justify-center rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-base cursor-pointer shrink-0"
              >
                ✕
              </button>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              أنت بصدد رفض طلب استعارة كتاب <strong>"{rejectModalReq.book_title}"</strong> للطالب{' '}
              <strong>"{rejectModalReq.user_name}"</strong>. يرجى تحديد سبب الرفض ليظهر للطالب:
            </p>

            {(() => {
              const rejectCopies = getBookCopiesInfo(rejectModalReq);
              return (
                <div className="bg-slate-50 dark:bg-slate-800/70 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs flex items-center justify-between">
                  <span className="text-slate-500 dark:text-slate-400 font-medium">حالة النسخ لهذا الكتاب:</span>
                  {rejectCopies.available > 0 ? (
                    <span className="font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800/70">
                      متوفر {rejectCopies.available} من أصل {rejectCopies.total} نسخ
                    </span>
                  ) : (
                    <span className="font-bold text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/60 px-2 py-0.5 rounded border border-rose-200 dark:border-rose-800/70">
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
                  className="flex items-center gap-2.5 p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <input
                    type="radio"
                    name="rejectReason"
                    value={reason}
                    checked={rejectReason === reason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    className="text-rose-600"
                  />
                  <span className="text-slate-700 dark:text-slate-200">{reason}</span>
                </label>
              ))}

              <div className="pt-1">
                <input
                  type="text"
                  placeholder="أو اكتب سبباً مخصصاً..."
                  value={rejectReason}
                  onChange={(e) => setRejectReason(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg p-2.5 text-base sm:text-xs text-slate-800 dark:text-slate-100 outline-none focus:bg-white dark:focus:bg-slate-900 focus:ring-2 focus:ring-rose-500 placeholder:text-slate-400 dark:placeholder:text-slate-500"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
              <button
                onClick={() => setRejectModalReq(null)}
                className="text-xs text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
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
