export interface ExternalBorrowRestrictionConfig {
  enabled: boolean;
  minCopiesThreshold: number;
  copiesBasis: 'total' | 'available';
  allowStaffOverride: boolean;
}

export interface ExternalBorrowRestrictionResult {
  blocked: boolean;
  matchesThreshold: boolean;
  config: ExternalBorrowRestrictionConfig;
  basisCount: number;
  reason: string;
}

export function parseExternalBorrowRestrictionConfig(
  settings?: Record<string, any> | null
): ExternalBorrowRestrictionConfig {
  const enabled = settings?.restrict_external_low_copies_enabled !== 'false';
  const parsedMin = parseInt(String(settings?.restrict_external_min_copies ?? '1'), 10);
  const minCopiesThreshold = Number.isFinite(parsedMin)
    ? Math.max(1, Math.min(100, parsedMin))
    : 1;
  const copiesBasis: 'total' | 'available' =
    settings?.restrict_external_copies_basis === 'available' ? 'available' : 'total';
  const allowStaffOverride = settings?.restrict_external_allow_staff_override === 'true';

  return {
    enabled,
    minCopiesThreshold,
    copiesBasis,
    allowStaffOverride,
  };
}

export function formatCopiesArabic(count: number): string {
  if (count === 0) return '0 نسخة';
  if (count === 1) return 'نسخة واحدة';
  if (count === 2) return 'نسختين';
  if (count >= 3 && count <= 10) return `${count} نسخ`;
  return `${count} نسخة`;
}

export function evaluateExternalBorrowRestriction(
  bookCopies: { total_copies?: number; available_copies?: number } | null | undefined,
  settings?: Record<string, any> | null,
  options?: { isStaffAction?: boolean }
): ExternalBorrowRestrictionResult {
  const config = parseExternalBorrowRestrictionConfig(settings);
  const totalCopies = Math.max(0, Number(bookCopies?.total_copies ?? 1));
  const availableCopies = Math.max(0, Number(bookCopies?.available_copies ?? 0));
  const basisCount = config.copiesBasis === 'available' ? availableCopies : totalCopies;

  if (!config.enabled || !bookCopies) {
    return {
      blocked: false,
      matchesThreshold: false,
      config,
      basisCount,
      reason: '',
    };
  }

  const matchesThreshold = basisCount <= config.minCopiesThreshold;
  if (!matchesThreshold) {
    return {
      blocked: false,
      matchesThreshold: false,
      config,
      basisCount,
      reason: '',
    };
  }

  const isStaff = Boolean(options?.isStaffAction);
  const blocked = !(isStaff && config.allowStaffOverride);

  const basisLabel =
    config.copiesBasis === 'available'
      ? `عدد النسخ المتوفرة حالياً (${formatCopiesArabic(basisCount)})`
      : `عدد نسخ الكتاب (${formatCopiesArabic(basisCount)})`;

  const thresholdText =
    config.minCopiesThreshold === 1
      ? 'نسخة واحدة فقط'
      : `${formatCopiesArabic(config.minCopiesThreshold)} فأقل`;

  const reason = `الاستعارة الخارجية غير متاحة لأن ${basisLabel} ضمن حد المنع (${thresholdText})؛ يمكنك الاستفادة من الكتاب عبر الاستعارة الداخلية داخل قاعة المكتبة فقط.`;

  return {
    blocked,
    matchesThreshold: true,
    config,
    basisCount,
    reason,
  };
}
