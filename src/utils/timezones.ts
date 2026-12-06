export interface BackupScheduleItem {
  id: string;
  name: string;
  time: string; // HH:MM (24-hour)
  continent: string;
  timezone: string;
  enabled: boolean;
}

export interface ContinentOption {
  id: string;
  labelAr: string;
  labelEn: string;
}

export interface TimezoneEntry {
  timezone: string;
  continent: string;
  cityLabelEn: string;
  labelAr: string;
  offsetLabel: string;
  searchText: string;
}

export const CONTINENT_OPTIONS: ContinentOption[] = [
  { id: 'Asia', labelAr: 'آسيا', labelEn: 'Asia' },
  { id: 'Africa', labelAr: 'أفريقيا', labelEn: 'Africa' },
  { id: 'Europe', labelAr: 'أوروبا', labelEn: 'Europe' },
  { id: 'America', labelAr: 'الأمريكتان', labelEn: 'America' },
  { id: 'Australia', labelAr: 'أستراليا', labelEn: 'Australia' },
  { id: 'Pacific', labelAr: 'المحيط الهادئ', labelEn: 'Pacific' },
  { id: 'Atlantic', labelAr: 'المحيط الأطلسي', labelEn: 'Atlantic' },
  { id: 'Indian', labelAr: 'المحيط الهندي', labelEn: 'Indian' },
  { id: 'Arctic', labelAr: 'القطب الشمالي', labelEn: 'Arctic' },
  { id: 'Antarctica', labelAr: 'القارة القطبية الجنوبية', labelEn: 'Antarctica' },
];

const ARABIC_ZONE_LABELS: Record<string, string> = {
  'Asia/Riyadh': 'الرياض · السعودية',
  'Asia/Dubai': 'دبي · الإمارات',
  'Asia/Kuwait': 'الكويت',
  'Asia/Qatar': 'الدوحة · قطر',
  'Asia/Bahrain': 'المنامة · البحرين',
  'Asia/Muscat': 'مسقط · عُمان',
  'Asia/Aden': 'عدن · اليمن',
  'Asia/Amman': 'عمّان · الأردن',
  'Asia/Baghdad': 'بغداد · العراق',
  'Asia/Beirut': 'بيروت · لبنان',
  'Asia/Damascus': 'دمشق · سوريا',
  'Asia/Jerusalem': 'القدس',
  'Asia/Gaza': 'غزة · فلسطين',
  'Asia/Hebron': 'الخليل · فلسطين',
  'Asia/Istanbul': 'إسطنبول · تركيا',
  'Asia/Tehran': 'طهران · إيران',
  'Asia/Karachi': 'كراتشي · باكستان',
  'Asia/Kolkata': 'كولكاتا · الهند',
  'Asia/Dhaka': 'دكا · بنغلاديش',
  'Asia/Jakarta': 'جاكرتا · إندونيسيا',
  'Asia/Kuala_Lumpur': 'كوالالمبور · ماليزيا',
  'Asia/Singapore': 'سنغافورة',
  'Asia/Bangkok': 'بانكوك · تايلاند',
  'Asia/Shanghai': 'شنغهاي · الصين',
  'Asia/Hong_Kong': 'هونغ كونغ',
  'Asia/Tokyo': 'طوكيو · اليابان',
  'Asia/Seoul': 'سيول · كوريا الجنوبية',
  'Asia/Manila': 'مانيلا · الفلبين',
  'Asia/Tashkent': 'طشقند · أوزبكستان',
  'Asia/Baku': 'باكو · أذربيجان',
  'Africa/Cairo': 'القاهرة · مصر',
  'Africa/Casablanca': 'الدار البيضاء · المغرب',
  'Africa/Tunis': 'تونس',
  'Africa/Algiers': 'الجزائر',
  'Africa/Tripoli': 'طرابلس · ليبيا',
  'Africa/Khartoum': 'الخرطوم · السودان',
  'Africa/Nouakchott': 'نواكشوط · موريتانيا',
  'Africa/Djibouti': 'جيبوتي',
  'Africa/Mogadishu': 'مقديشو · الصومال',
  'Africa/Nairobi': 'نيروبي · كينيا',
  'Africa/Addis_Ababa': 'أديس أبابا · إثيوبيا',
  'Africa/Lagos': 'لاغوس · نيجيريا',
  'Africa/Johannesburg': 'جوهانسبرغ · جنوب أفريقيا',
  'Europe/London': 'لندن · بريطانيا',
  'Europe/Paris': 'باريس · فرنسا',
  'Europe/Berlin': 'برلين · ألمانيا',
  'Europe/Madrid': 'مدريد · إسبانيا',
  'Europe/Rome': 'روما · إيطاليا',
  'Europe/Amsterdam': 'أمستردام · هولندا',
  'Europe/Brussels': 'بروكسل · بلجيكا',
  'Europe/Zurich': 'زيورخ · سويسرا',
  'Europe/Vienna': 'فيينا · النمسا',
  'Europe/Stockholm': 'ستوكهولم · السويد',
  'Europe/Oslo': 'أوسلو · النرويج',
  'Europe/Copenhagen': 'كوبنهاغن · الدنمارك',
  'Europe/Athens': 'أثينا · اليونان',
  'Europe/Moscow': 'موسكو · روسيا',
  'Europe/Istanbul': 'إسطنبول · أوروبا',
  'Europe/Lisbon': 'لشبونة · البرتغال',
  'Europe/Dublin': 'دبلن · أيرلندا',
  'Europe/Warsaw': 'وارسو · بولندا',
  'America/New_York': 'نيويورك · أمريكا',
  'America/Chicago': 'شيكاغو · أمريكا',
  'America/Denver': 'دنفر · أمريكا',
  'America/Los_Angeles': 'لوس أنجلوس · أمريكا',
  'America/Phoenix': 'فينيكس · أمريكا',
  'America/Toronto': 'تورونتو · كندا',
  'America/Vancouver': 'فانكوفر · كندا',
  'America/Mexico_City': 'مكسيكو سيتي · المكسيك',
  'America/Sao_Paulo': 'ساو باولو · البرازيل',
  'America/Argentina/Buenos_Aires': 'بوينس آيرس · الأرجنتين',
  'America/Bogota': 'بوغوتا · كولومبيا',
  'America/Lima': 'ليما · بيرو',
  'America/Santiago': 'سانتياغو · تشيلي',
  'Australia/Sydney': 'سيدني · أستراليا',
  'Australia/Melbourne': 'ملبورن · أستراليا',
  'Australia/Perth': 'بيرث · أستراليا',
  'Australia/Brisbane': 'بريزبان · أستراليا',
  'Pacific/Auckland': 'أوكلاند · نيوزيلندا',
  'Pacific/Honolulu': 'هونولولو · هاواي',
  'Pacific/Fiji': 'فيجي',
  'Atlantic/Reykjavik': 'ريكيافيك · آيسلندا',
  'Atlantic/Azores': 'الأزور · البرتغال',
  'Indian/Maldives': 'المالديف',
  'Indian/Mauritius': 'موريشيوس',
};

const FALLBACK_TIMEZONES = Object.keys(ARABIC_ZONE_LABELS);

const CONTINENT_IDS = new Set(CONTINENT_OPTIONS.map((c) => c.id));

function normalizeSearch(str: string): string {
  return str
    .toLowerCase()
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[_/\\\-·]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getTimezoneOffsetLabel(timeZone: string): string {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      timeZoneName: 'shortOffset',
    }).formatToParts(new Date());
    return parts.find((p) => p.type === 'timeZoneName')?.value || 'GMT';
  } catch {
    return 'GMT';
  }
}

export function getContinentLabelAr(continentId: string): string {
  return CONTINENT_OPTIONS.find((c) => c.id === continentId)?.labelAr || continentId;
}

let cachedCatalog: TimezoneEntry[] | null = null;

export function getTimezoneCatalog(): TimezoneEntry[] {
  if (cachedCatalog) return cachedCatalog;

  let rawZones: string[] = [];
  try {
    const supported = (Intl as any).supportedValuesOf?.('timeZone');
    if (Array.isArray(supported) && supported.length > 0) {
      rawZones = supported;
    }
  } catch {
    // Fallback below
  }

  if (rawZones.length === 0) {
    rawZones = FALLBACK_TIMEZONES;
  }

  const seen = new Set<string>();
  const entries: TimezoneEntry[] = [];

  for (const tz of rawZones) {
    if (!tz || seen.has(tz)) continue;
    const slashIdx = tz.indexOf('/');
    if (slashIdx <= 0) continue;
    const continent = tz.slice(0, slashIdx);
    if (!CONTINENT_IDS.has(continent)) continue;

    seen.add(tz);
    const cityLabelEn = tz.slice(slashIdx + 1).replace(/\//g, ' / ').replace(/_/g, ' ');
    const labelAr = ARABIC_ZONE_LABELS[tz] || cityLabelEn;
    const offsetLabel = getTimezoneOffsetLabel(tz);
    const continentMeta = CONTINENT_OPTIONS.find((c) => c.id === continent);

    const searchText = normalizeSearch(
      [
        tz,
        cityLabelEn,
        labelAr,
        offsetLabel,
        continentMeta?.labelAr || '',
        continentMeta?.labelEn || '',
      ].join(' ')
    );

    entries.push({
      timezone: tz,
      continent,
      cityLabelEn,
      labelAr,
      offsetLabel,
      searchText,
    });
  }

  // Sort: Arab / prioritized zones first inside each continent, then alphabetically
  entries.sort((a, b) => {
    const aHasAr = Boolean(ARABIC_ZONE_LABELS[a.timezone]);
    const bHasAr = Boolean(ARABIC_ZONE_LABELS[b.timezone]);
    if (a.timezone === 'Asia/Riyadh') return -1;
    if (b.timezone === 'Asia/Riyadh') return 1;
    if (aHasAr !== bHasAr) return aHasAr ? -1 : 1;
    return a.cityLabelEn.localeCompare(b.cityLabelEn);
  });

  cachedCatalog = entries;
  return entries;
}

export function getAvailableContinents(): ContinentOption[] {
  const catalog = getTimezoneCatalog();
  const activeIds = new Set(catalog.map((e) => e.continent));
  return CONTINENT_OPTIONS.filter((c) => activeIds.has(c.id));
}

export function filterTimezones(continent: string, query: string): TimezoneEntry[] {
  const catalog = getTimezoneCatalog();
  const normQ = normalizeSearch(query);
  const tokens = normQ ? normQ.split(' ').filter(Boolean) : [];

  return catalog.filter((entry) => {
    if (continent && continent !== 'all' && entry.continent !== continent) {
      return false;
    }
    if (tokens.length === 0) return true;
    return tokens.every((t) => entry.searchText.includes(t));
  });
}

export function getTimezoneDisplayLabel(tz: string): string {
  const entry = getTimezoneCatalog().find((e) => e.timezone === tz);
  if (!entry) return tz;
  if (entry.labelAr !== entry.cityLabelEn) {
    return `${entry.labelAr} (${entry.timezone}) · ${entry.offsetLabel}`;
  }
  return `${entry.cityLabelEn} (${entry.timezone}) · ${entry.offsetLabel}`;
}

export function formatLiveClockInTimezone(timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('ar-SA', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(new Date());
  } catch {
    return '—';
  }
}

export function formatTime24ToArabic12(time24: string): string {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec((time24 || '').trim());
  if (!match) return time24;
  const h = Number(match[1]);
  const m = match[2];
  const h12 = h % 12 === 0 ? 12 : h % 12;
  const period = h === 0 ? 'منتصف الليل' : h < 12 ? 'صباحاً' : h === 12 ? 'ظهراً' : 'مساءً';
  return `${String(h12).padStart(2, '0')}:${m} ${period}`;
}
