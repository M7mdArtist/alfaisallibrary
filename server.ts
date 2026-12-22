import express from 'express';
import fs from 'fs';
import path from 'path';
import multer from 'multer';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';
import { db } from './server/db.ts';
import { searchBestBookCover, buildBookCoverSvgString, buildCompactCoverUrl } from './server/coverFinder.ts';
import zlib from 'zlib';
import crypto from 'crypto';
import { sendDiscordNotification } from './server/discordService.ts';
import {
  validateBotAccess,
  setupGuildChannels,
  sendBotChannelMessage,
  syncDiscordGateway,
  getDiscordGatewayStatus
} from './server/discordBotService.ts';
dotenv.config();

// Secure Server Session Secret for tamper-proof caller tokens (persisted across restarts when env var is absent)
function resolveSessionSecret(): string {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim()) {
    return process.env.SESSION_SECRET.trim();
  }
  const secretPath = path.join(process.cwd(), 'local-session.key');
  try {
    if (fs.existsSync(secretPath)) {
      const saved = fs.readFileSync(secretPath, 'utf-8').trim();
      if (saved.length >= 32) return saved;
    }
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(secretPath, generated, { encoding: 'utf-8', mode: 0o600 });
    return generated;
  } catch {
    return crypto.randomBytes(32).toString('hex');
  }
}
const SERVER_SESSION_SECRET = resolveSessionSecret();

const SAFE_AVATAR_DATA_REGEX = /^data:image\/(png|jpeg|jpg|webp|gif);base64,([A-Za-z0-9+/=]+)$/i;
const SAFE_LOCAL_AVATAR_PATH_REGEX = /^\/uploads\/avatars\/[a-zA-Z0-9._-]+$/;
const SAFE_LOCAL_QUOTE_PATH_REGEX = /^\/uploads\/quotes\/[a-zA-Z0-9._-]+$/;
const MAX_AVATAR_DATA_URL_LENGTH = 450_000;
const MAX_QUOTE_IMAGE_DATA_URL_LENGTH = 2_400_000;
const AVATARS_UPLOAD_DIR = path.resolve(process.cwd(), 'uploads', 'avatars');
const QUOTES_UPLOAD_DIR = path.resolve(process.cwd(), 'uploads', 'quotes');
fs.mkdirSync(AVATARS_UPLOAD_DIR, { recursive: true });
fs.mkdirSync(QUOTES_UPLOAD_DIR, { recursive: true });

function sanitizeAvatarInput(raw: unknown): { valid: boolean; value: string; error?: string } {
  if (raw === null || raw === undefined) {
    return { valid: true, value: '' };
  }
  if (typeof raw !== 'string') {
    return { valid: false, value: '', error: 'صيغة الصورة غير صالحة' };
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: true, value: '' };
  }
  if (SAFE_LOCAL_AVATAR_PATH_REGEX.test(trimmed)) {
    return { valid: true, value: trimmed };
  }
  if (/^https?:\/\//i.test(trimmed) && trimmed.length <= 2048) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return { valid: true, value: parsed.toString() };
      }
    } catch {
      return { valid: false, value: '', error: 'رابط الصورة غير صالح' };
    }
  }
  if (trimmed.length > MAX_AVATAR_DATA_URL_LENGTH) {
    return { valid: false, value: '', error: 'حجم الصورة يتجاوز الحد المسموح به' };
  }
  if (!SAFE_AVATAR_DATA_REGEX.test(trimmed)) {
    return { valid: false, value: '', error: 'يرجى رفع صورة صالحة بصيغة PNG أو JPG أو WebP أو GIF فقط' };
  }
  return { valid: true, value: trimmed };
}

function persistAvatarToUploadUrl(sanitizedValue: string, userId: number): string {
  if (!sanitizedValue) return '';
  const match = sanitizedValue.match(SAFE_AVATAR_DATA_REGEX);
  if (!match) return sanitizedValue;
  const rawSubtype = match[1].toLowerCase();
  const ext = rawSubtype === 'jpeg' ? 'jpg' : rawSubtype;
  const buffer = Buffer.from(match[2], 'base64');
  fs.mkdirSync(AVATARS_UPLOAD_DIR, { recursive: true });
  const fileName = `avatar-${userId}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${ext}`;
  const targetPath = path.join(AVATARS_UPLOAD_DIR, fileName);
  fs.writeFileSync(targetPath, buffer);
  return `/uploads/avatars/${fileName}`;
}

function sanitizeQuoteImageInput(raw: unknown): { valid: boolean; value: string; error?: string } {
  if (raw === null || raw === undefined) {
    return { valid: true, value: '' };
  }
  if (typeof raw !== 'string') {
    return { valid: false, value: '', error: 'صيغة الصورة المرفقة غير صالحة' };
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: true, value: '' };
  }
  if (SAFE_LOCAL_QUOTE_PATH_REGEX.test(trimmed)) {
    return { valid: true, value: trimmed };
  }
  if (/^https?:\/\//i.test(trimmed) && trimmed.length <= 2048) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return { valid: true, value: parsed.toString() };
      }
    } catch {
      return { valid: false, value: '', error: 'رابط الصورة المرفقة غير صالح' };
    }
  }
  if (trimmed.length > MAX_QUOTE_IMAGE_DATA_URL_LENGTH) {
    return { valid: false, value: '', error: 'حجم الصورة المرفقة يتجاوز الحد المسموح به' };
  }
  if (!SAFE_AVATAR_DATA_REGEX.test(trimmed)) {
    return { valid: false, value: '', error: 'يرجى إرفاق صورة صالحة بصيغة PNG أو JPG أو WebP أو GIF فقط' };
  }
  return { valid: true, value: trimmed };
}

function persistQuoteImageToUploadUrl(sanitizedValue: string, userIdOrZero: number): string {
  if (!sanitizedValue) return '';
  const match = sanitizedValue.match(SAFE_AVATAR_DATA_REGEX);
  if (!match) return sanitizedValue;
  const rawSubtype = match[1].toLowerCase();
  const ext = rawSubtype === 'jpeg' ? 'jpg' : rawSubtype;
  const buffer = Buffer.from(match[2], 'base64');
  fs.mkdirSync(QUOTES_UPLOAD_DIR, { recursive: true });
  const fileName = `quote-${userIdOrZero || 'guest'}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${ext}`;
  const targetPath = path.join(QUOTES_UPLOAD_DIR, fileName);
  fs.writeFileSync(targetPath, buffer);
  return `/uploads/quotes/${fileName}`;
}

function resolvePublicBaseUrl(req?: express.Request): string {
  const configured = (process.env.PUBLIC_URL || process.env.APP_URL || process.env.BASE_URL || '').trim();
  if (configured) return configured.replace(/\/+$/, '');
  if (!req) return '';
  const forwardedProto = (req.headers['x-forwarded-proto'] as string)?.split(',')[0]?.trim();
  const proto = forwardedProto || req.protocol || 'https';
  const forwardedHost = (req.headers['x-forwarded-host'] as string)?.split(',')[0]?.trim();
  const host = forwardedHost || req.get('host') || '';
  return host ? `${proto}://${host}` : '';
}

export function createSecureAuthToken(userId: number, role: string, username: string): string {
  const payload = `${userId}:${role}:${username}:${Date.now()}`;
  const sig = crypto.createHmac('sha256', SERVER_SESSION_SECRET).update(payload).digest('hex');
  return Buffer.from(`${payload}:${sig}`).toString('base64');
}

export function verifySecureAuthToken(tokenStr?: string): { userId: number; role: string; username: string } | null {
  if (!tokenStr) return null;
  try {
    const raw = Buffer.from(tokenStr, 'base64').toString('utf-8');
    const parts = raw.split(':');
    if (parts.length < 5) return null;
    const [userIdStr, role, username, timestampStr, sig] = parts;
    const payload = `${userIdStr}:${role}:${username}:${timestampStr}`;
    const expectedSig = crypto.createHmac('sha256', SERVER_SESSION_SECRET).update(payload).digest('hex');
    if (crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expectedSig))) {
      return { userId: Number(userIdStr), role, username };
    }
  } catch {}
  return null;
}

function getClientIpAddress(req: express.Request): string {
  const forwarded = (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim();
  return forwarded || req.ip || req.socket?.remoteAddress || 'unknown';
}

function escapeXmlValue(value: string): string {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

interface RateLimitBucket {
  count: number;
  resetAt: number;
}

function createSlidingRateLimiter(maxAttempts: number, windowMs: number) {
  const buckets = new Map<string, RateLimitBucket>();
  let lastPrune = Date.now();

  const prune = (now: number) => {
    if (now - lastPrune < 60_000 && buckets.size < 2000) return;
    lastPrune = now;
    for (const [k, v] of buckets.entries()) {
      if (v.resetAt <= now) buckets.delete(k);
    }
  };

  return {
    check(key: string): { allowed: boolean; retryAfterSec: number } {
      const now = Date.now();
      prune(now);
      const entry = buckets.get(key);
      if (!entry || entry.resetAt <= now) {
        return { allowed: true, retryAfterSec: 0 };
      }
      if (entry.count >= maxAttempts) {
        return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)) };
      }
      return { allowed: true, retryAfterSec: 0 };
    },
    hit(key: string): void {
      const now = Date.now();
      prune(now);
      const existing = buckets.get(key);
      if (!existing || existing.resetAt <= now) {
        buckets.set(key, { count: 1, resetAt: now + windowMs });
      } else {
        existing.count += 1;
      }
    },
    reset(key: string): void {
      buckets.delete(key);
    },
  };
}

const loginIpLimiter = createSlidingRateLimiter(20, 15 * 60 * 1000);
const loginAccountLimiter = createSlidingRateLimiter(7, 15 * 60 * 1000);
const publicRegisterLimiter = createSlidingRateLimiter(10, 15 * 60 * 1000);

const DEFAULT_PRIVACY_POLICY_TEXT =
  'نلتزم في مكتبة ثانوية الفيصل بالحفاظ على خصوصية بيانات الطلاب والمعلمين وأعضاء الهيئة التعليمية.\n\n1. البيانات التي يتم حفظها:\nتقتصر البيانات المسجلة على الاسم، ورقم الهوية أو الرقم الأكاديمي، والصف الدراسي، وسجل الاستعارات والاقتباسات المعتمدة لأغراض تنظيم المكتبة فقط.\n\n2. استخدام البيانات:\nتُستخدم هذه المعلومات لتسهيل عمليات البحث، واعتماد طلبات الاستعارة، ومتابعة إرجاع الكتب، ونشر الاقتباسات المعتمدة في مجلة الفيصل وفق الصلاحيات المحددة.\n\n3. حماية المعلومات:\nلا يتم مشاركة بيانات المستعيرين مع أي جهات خارجية، وتقتصر إدارتها على مشرفي المكتبة المخولين فقط.';
const DEFAULT_TERMS_OF_USE_TEXT =
  'يخضع استخدام بوابة مكتبة ثانوية الفيصل والخدمات المرتبطة بها للضوابط الآتية:\n\n1. المحافظة على الكتب:\nيلتزم المستعير بالمحافظة على سلامة الكتاب المعار ونظافته وعدم الكتابة عليه أو إتلافه.\n\n2. الالتزام بمواعيد الإعارة:\nتُعاد الكتب المستعارة قبل انتهاء المدة المحددة، وفي حال الاستعارة الداخلية تقتصر القراءة داخل قاعة المكتبة.\n\n3. الاستخدام المسؤول للمنصة:\nيُحظر مشاركة بيانات الدخول مع الغير أو إساءة استخدام نظام طلبات الاستعارة أو إرسال اقتباسات مخالفة للذوق العام أو الدقة اللغوية.';
const DEFAULT_HELP_FAQ_TEXT =
  'أهلاً بك في مركز المساعدة لبوابة مكتبة ثانوية الفيصل:\n\n• كيف أبحث عن كتاب؟\nاستخدم شريط البحث في الصفحة الرئيسية للبحث بالعنوان أو اسم المؤلف أو التصنيف أو رقم الرف والعمود.\n\n• كيف أعرف مكان الكتاب في المكتبة؟\nتظهر بطاقة كل كتاب رقم العمود وحرف الرف والرمز التصنيفي لمساعدتك في الوصول السريع إليه داخل القاعة.\n\n• كيف أطلب استعارة كتاب؟\nسجل دخولك بحسابك المدرسي، ثم اضغط على زر "طلب استعارة" في تفاصيل الكتاب، وسيقوم أمين المكتبة بمراجعة الطلب واعتماده.\n\n• هل واجهت مشكلة في حسابك أو بيانات الدخول؟\nيرجى مراجعة مشرف المكتبة في قاعة مصادر التعلم أو التواصل عبر القنوات الموضحة أدناه.';

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Security headers compatible with embedded preview iframes (never set X-Frame-Options DENY/SAMEORIGIN)
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-DNS-Prefetch-Control', 'off');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-site');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');

    const forwardedProto = (req.headers['x-forwarded-proto'] as string)?.split(',')[0]?.trim();
    const host = (req.headers.host || '').split(':')[0];
    const isLocalHost = host === 'localhost' || host === '127.0.0.1';
    if (!isLocalHost && (req.secure || forwardedProto === 'https')) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    next();
  });

  app.use(express.json({ limit: '50mb' }));
  app.use(express.urlencoded({ extended: true, limit: '50mb' }));

  // Lightweight Gzip compression for /api JSON responses (> 1KB)
  app.use('/api', (req, res, next) => {
    const acceptEncoding = String(req.headers['accept-encoding'] || '');
    if (!acceptEncoding.includes('gzip')) return next();

    const originalJson = res.json.bind(res);
    res.json = (body: any) => {
      try {
        const jsonStr = JSON.stringify(body);
        if (!jsonStr || jsonStr.length < 1024) {
          return originalJson(body);
        }
        zlib.gzip(Buffer.from(jsonStr, 'utf-8'), (err, compressed) => {
          if (err || res.headersSent) {
            if (!res.headersSent) originalJson(body);
            return;
          }
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.setHeader('Content-Encoding', 'gzip');
          res.setHeader('Vary', 'Accept-Encoding');
          res.setHeader('Content-Length', compressed.length);
          res.end(compressed);
        });
        return res;
      } catch {
        return originalJson(body);
      }
    };
    next();
  });

  // Initialize Database
  try {
    await db.init();
  } catch (e) {
    console.error('Initial DB connect error:', e);
  }

  // --- API Routes ---

  // System and Database Status
  const getStatusHandler = (req: any, res: any) => {
    res.json({
      status: 'ok',
      ...db.getStatus(),
      time: new Date().toISOString()
    });
  };
  app.get('/api/status', getStatusHandler);
  app.get('/api/db-status', getStatusHandler);
  app.get('/api/health', (_req, res) => {
    const dbStatusInfo = db.getStatus();
    res.json({
      ok: true,
      status: 'healthy',
      database: dbStatusInfo.db_type,
      timestamp: new Date().toISOString(),
    });
  });

  // Helper to extract authoritative caller info with anti-spoofing verification
  const getCaller = (req: any) => {
    // 1. Check for cryptographically signed authorization token (Bearer token or x-auth-token)
    const authHeader = req.headers['authorization'] as string;
    const tokenFromHeader = (authHeader && authHeader.startsWith('Bearer ')) ? authHeader.substring(7) : (req.headers['x-auth-token'] as string);
    const verifiedToken = verifySecureAuthToken(tokenFromHeader);

    let rawRole = (req.headers['x-caller-role'] as string) || req.body?.caller_role || req.query?.caller_role;
    let name = '';
    const rawHeaderName = req.headers['x-caller-name'] as string;
    if (rawHeaderName) {
      try {
        name = decodeURIComponent(rawHeaderName);
      } catch {
        name = rawHeaderName;
      }
    }
    if (!name) {
      name = (req.body?.processedBy || req.body?.caller_name || req.body?.full_name || req.query?.caller_name) || '';
    }
    const usernameHeader = req.headers['x-caller-username'] as string;
    if (!name && usernameHeader) {
      try {
        name = decodeURIComponent(usernameHeader);
      } catch {
        name = usernameHeader;
      }
    }
    let id = req.headers['x-caller-id'] ? Number(req.headers['x-caller-id']) : (req.body?.caller_id ? Number(req.body?.caller_id) : undefined);

    // If verified token exists, it overrides any unverified spoofed header
    if (verifiedToken) {
      id = verifiedToken.userId;
      rawRole = verifiedToken.role;
      if (!name) name = verifiedToken.username;
    }

    // Anti-Spoofing & Stealth Guard:
    // Verify against local user cache if available
    let userFromDb: any = null;
    if (id || usernameHeader || (verifiedToken && verifiedToken.userId)) {
      userFromDb = db.getUserSync(id || usernameHeader || (verifiedToken && verifiedToken.userId));
      if (userFromDb) {
        // Enforce the real role from DB!
        rawRole = userFromDb.role;
        name = userFromDb.full_name || userFromDb.username;
        id = userFromDb.id;
      }
    }

    // If caller claims role === 'admin' WITHOUT a verified HMAC token and no matching DB admin is found, downgrade to 'student'
    if (rawRole === 'admin' && !verifiedToken) {
      if (!userFromDb || userFromDb.role !== 'admin') {
        rawRole = 'student';
      }
    }

    const role = (rawRole || 'system') as any;
    if (!name) {
      if (role === 'admin') name = 'المشرف العام';
      else if (role === 'manager') name = 'مسؤول المكتبة';
      else if (role === 'librarian') name = 'أمين المكتبة';
      else if (role === 'teacher') name = 'معلم';
      else if (role === 'student') name = 'طالب';
      else name = 'النظام';
    }

    return { role, name, id, hasVerifiedToken: Boolean(verifiedToken) };
  };

  // Auth: System Setup Status
  app.get('/api/auth/system-status', async (req, res) => {
    try {
      const users = await db.getPatrons(undefined, 'admin');
      const books = await db.getBooks();
      res.json({
        totalUsers: users.length,
        totalBooks: books.length,
        hasStaff: users.some((u) => u.role === 'admin' || u.role === 'librarian'),
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Auth: Login
  app.post('/api/auth/login', async (req, res) => {
    try {
      const clientIp = getClientIpAddress(req);
      const { username, password } = req.body || {};
      if (!username || !password) {
        return res.status(400).json({ error: 'اسم المستخدم وكلمة المرور مطلوبان' });
      }

      const normalizedUsername = String(username).trim().toLowerCase();
      const accountKey = `${clientIp}:${normalizedUsername}`;
      const ipCheck = loginIpLimiter.check(clientIp);
      const accountCheck = loginAccountLimiter.check(accountKey);
      if (!ipCheck.allowed || !accountCheck.allowed) {
        const retrySec = Math.max(ipCheck.retryAfterSec, accountCheck.retryAfterSec);
        const waitMins = Math.max(1, Math.ceil(retrySec / 60));
        res.setHeader('Retry-After', String(retrySec));
        return res.status(429).json({
          error: `تم تجاوز الحد المسموح لمحاولات تسجيل الدخول. يرجى الانتظار ${waitMins} دقيقة ثم المحاولة مجدداً.`,
        });
      }

      let user = await db.getUserByUsername(username);
      if (!user) {
        user = await db.getUserByBarcodeOrStudentId(username);
      }

      if (!user) {
        loginIpLimiter.hit(clientIp);
        loginAccountLimiter.hit(accountKey);
        return res.status(401).json({ error: 'اسم المستخدم أو كلمة المرور غير صحيحة' });
      }

      if (user.status === 'suspended') {
        loginIpLimiter.hit(clientIp);
        loginAccountLimiter.hit(accountKey);
        db.addLog({
          action_type: 'user_login',
          actor_id: user.id,
          actor_name: user.full_name,
          actor_role: user.role,
          actor_identifier: user.username,
          target_type: 'user',
          target_id: user.id,
          target_title: user.full_name,
          details: {
            summary: `محاولة تسجيل دخول مرفوضة لحساب موقوف: ${user.full_name} (${user.username}).`,
            extra: { securityEvent: 'login_blocked_suspended' }
          }
        }).catch(() => {});
        return res.status(403).json({ error: 'الحساب موقوف حاليًا الرجاء مراجعة مسؤول المكتبة' });
      }

      if (user.login_enabled === false) {
        loginIpLimiter.hit(clientIp);
        loginAccountLimiter.hit(accountKey);
        db.addLog({
          action_type: 'user_login',
          actor_id: user.id,
          actor_name: user.full_name,
          actor_role: user.role,
          actor_identifier: user.username,
          target_type: 'user',
          target_id: user.id,
          target_title: user.full_name,
          details: {
            summary: `محاولة تسجيل دخول لحساب غير مفعّل للدخول: ${user.full_name} (${user.username}).`,
            extra: { securityEvent: 'login_blocked_disabled' }
          }
        }).catch(() => {});
        return res.status(403).json({
          error: 'حسابك غير مفعّل لتسجيل الدخول حالياً. يرجى مراجعة إدارة المكتبة لتحديد بيانات الدخول من قائمة تنظيم حسابات الطلبة.'
        });
      }

      const isMatch = await bcrypt.compare(password, user.password_hash);
      if (!isMatch) {
        loginIpLimiter.hit(clientIp);
        loginAccountLimiter.hit(accountKey);
        db.addLog({
          action_type: 'user_login',
          actor_id: user.id,
          actor_name: user.full_name,
          actor_role: user.role,
          actor_identifier: user.username,
          target_type: 'user',
          target_id: user.id,
          target_title: user.full_name,
          details: {
            summary: `محاولة تسجيل دخول فاشلة (كلمة مرور غير صحيحة) لحساب: ${user.full_name} (${user.username}).`,
            extra: { securityEvent: 'login_failed_password' }
          }
        }).catch(() => {});
        return res.status(401).json({ error: 'اسم المستخدم أو كلمة المرور غير صحيحة' });
      }

      // Clear failed attempt counter on valid login
      loginAccountLimiter.reset(accountKey);

      // Log login event
      db.addLog({
        action_type: 'user_login',
        actor_id: user.id,
        actor_name: user.full_name,
        actor_role: user.role,
        actor_identifier: user.username,
        target_type: 'user',
        target_id: user.id,
        target_title: user.full_name,
        details: {
          summary: `تسجيل دخول ناجح إلى النظام: ${user.full_name} (${user.role === 'admin' ? (user.is_teacher ? 'مشرف عام · معلم' : 'مشرف عام') : user.role === 'manager' ? (user.is_teacher ? 'مسؤول مكتبة · معلم' : 'مسؤول مكتبة') : user.role === 'librarian' ? (user.is_teacher ? 'موظف إعارة · معلم' : 'موظف إعارة') : user.role === 'teacher' ? 'معلم' : 'طالب'}).`
        }
      }).catch(() => {});

      // Safe user object (exclude password hash)
      const { password_hash, ...safeUser } = user;

      // If user is search-only account, bind device as Kiosk
      if (user.is_search_only || user.role === 'search_only') {
        const userAgent = req.headers['user-agent'] || '';
        const deviceId = req.body.device_id || `KIOSK-${Date.now()}-${Math.random().toString(36).substring(2, 8)}`;

        await db.registerKioskDevice(deviceId, user.id, clientIp, userAgent);
        res.setHeader(
          'Set-Cookie',
          `kiosk_device_id=${encodeURIComponent(deviceId)}; Path=/; Max-Age=315360000; SameSite=Lax`
        );
        const token = createSecureAuthToken(user.id, user.role, user.username);
        return res.json({ success: true, user: safeUser, token, isKiosk: true, deviceId });
      }

      const token = createSecureAuthToken(user.id, user.role, user.username);
      res.json({ success: true, user: safeUser, token });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Auth: Register / Add User (Strict RBAC)
  app.post('/api/auth/register', async (req, res) => {
    try {
      let { username, password, full_name, student_id, grade_section, phone, email, role, login_enabled, is_search_only, is_teacher, is_reading_group } = req.body;
      const caller = getCaller(req);
      const callerRole = caller.role;
      const isStaffCaller = callerRole === 'admin' || callerRole === 'manager' || callerRole === 'librarian';
      const isVerifiedStaffCaller = caller.hasVerifiedToken && isStaffCaller;

      if (!isVerifiedStaffCaller) {
        const clientIp = getClientIpAddress(req);
        const regCheck = publicRegisterLimiter.check(clientIp);
        if (!regCheck.allowed) {
          const waitMins = Math.max(1, Math.ceil(regCheck.retryAfterSec / 60));
          res.setHeader('Retry-After', String(regCheck.retryAfterSec));
          return res.status(429).json({
            error: `تم تجاوز الحد المسموح لمحاولات إنشاء الحسابات. يرجى الانتظار ${waitMins} دقيقة ثم المحاولة مجدداً.`,
          });
        }
        publicRegisterLimiter.hit(clientIp);
      }

      if (!full_name || !String(full_name).trim()) {
        return res.status(400).json({ error: 'الاسم الكامل للمستعير مطلوب' });
      }

      const hasExplicitPassword = Boolean(password && String(password).trim().length > 0);
      const hasExplicitUsername = Boolean(username && String(username).trim().length > 0);

      // Determine login_enabled status
      // If staff registers an account without password or username, login is disabled until edited in PatronsModule!
      let isLoginEnabled = true;
      if (login_enabled !== undefined) {
        isLoginEnabled = Boolean(login_enabled);
      } else if (!hasExplicitPassword || !hasExplicitUsername) {
        if (isStaffCaller) {
          isLoginEnabled = false;
        } else {
          return res.status(400).json({ error: 'يرجى إدخال اسم المستخدم وكلمة المرور' });
        }
      }

      // Keep username and Civil ID (student_id) strictly separate so username NEVER overwrites student_id!
      const explicitUsername = typeof username === 'string' ? username.trim() : '';
      const explicitStudentId = typeof student_id === 'string' ? student_id.trim() : '';
      const baseNum = (phone ? String(phone) : explicitStudentId).trim().replace(/[^0-9]/g, '');
      const defaultId = baseNum ? (baseNum.startsWith('1') || baseNum.startsWith('2') ? baseNum : `std_${baseNum}`) : `std_${Date.now().toString().slice(-6)}`;
      const finalUsername = (explicitUsername || explicitStudentId || defaultId).trim();
      const finalStudentId = explicitStudentId;

      // Check if there is any active staff in the system
      const allPatrons = await db.getPatrons(undefined, 'admin');
      const hasAnyStaff = allPatrons.some((u) => u.role === 'admin' || u.role === 'manager' || u.role === 'librarian');

      // Strict Security Rule: Admin accounts (مشرف عام) can ONLY be created via the terminal script (create-admin.sh).
      // Web UI cannot create admin accounts under any condition!
      if (role === 'admin') {
        return res.status(403).json({
          error: 'عذراً: حساب المشرف العام يتم إنشاؤه وتفعيله فقط عن طريق سكريبت الخادم (create-admin.sh) وليس من الواجهة.'
        });
      }

      let userRole: 'admin' | 'manager' | 'librarian' | 'teacher' | 'student' = 'student';

      if (role === 'manager') {
        // If there's already staff in the system, require admin or manager privileges
        if (hasAnyStaff && callerRole !== 'admin' && callerRole !== 'manager') {
          return res.status(403).json({ error: 'غير مصرح: إضافة رتبة مسؤول تتطلب صلاحية المشرف العام أو مسؤول المكتبة.' });
        }
        userRole = 'manager';
      } else if (role === 'librarian') {
        // If there's already staff in the system, require staff privileges
        if (hasAnyStaff && callerRole !== 'admin' && callerRole !== 'manager' && callerRole !== 'librarian') {
          return res.status(403).json({ error: 'غير مصرح: إضافة أمين مكتبة تتطلب صلاحية إدارية.' });
        }
        userRole = 'librarian';
      } else if (role === 'teacher') {
        userRole = 'teacher';
      } else {
        userRole = 'student';
      }

      const existingByUsername = await db.getUserByUsername(finalUsername);
      if (existingByUsername) {
        return res.status(400).json({ error: 'اسم المستخدم مسجل مسبقاً في النظام' });
      }
      if (finalStudentId) {
        const existingByStudentId = await db.getUserByExactStudentId(finalStudentId);
        if (existingByStudentId) {
          return res.status(400).json({ error: 'السجل المدني / الرقم الأكاديمي مسجل مسبقاً لحساب آخر' });
        }
      }

      let passwordHash: string;
      if (hasExplicitPassword) {
        passwordHash = await bcrypt.hash(password, 10);
      } else {
        // Locked dummy hash so login cannot succeed until configured
        passwordHash = `LOCKED_NO_LOGIN_${Math.random().toString(36)}_${Date.now()}`;
      }

      const isStaffRole = userRole === 'manager' || userRole === 'librarian';
      const canAssignTeacherToStaff = !hasAnyStaff || callerRole === 'admin' || callerRole === 'manager';
      const finalIsTeacher = userRole === 'teacher'
        ? true
        : isStaffRole && canAssignTeacherToStaff
        ? Boolean(is_teacher)
        : false;
      const finalGradeSection = (userRole === 'teacher' || finalIsTeacher)
        ? ''
        : (grade_section || (userRole === 'manager' ? 'إدارة ومسؤولية المكتبة' : userRole === 'librarian' ? 'أمانة المكتبة' : 'الصف الأول - شعبة 1'));

      const newUser = await db.createUser({
        username: finalUsername,
        password_hash: passwordHash,
        full_name: full_name.trim(),
        student_id: finalStudentId || undefined,
        barcode: isStaffRole ? (finalStudentId || `STAFF-${Date.now().toString().slice(-6)}`) : undefined,
        grade_section: finalGradeSection,
        phone,
        email,
        role: userRole,
        max_borrow_limit: isStaffRole ? 20 : 50,
        status: 'active',
        login_enabled: isLoginEnabled,
        is_search_only: Boolean(is_search_only),
        is_teacher: finalIsTeacher,
        is_reading_group: isStaffCaller && !Boolean(is_search_only) ? Boolean(is_reading_group) : false
      }, caller);

      const { password_hash, ...safeUser } = newUser;
      const token = (!isStaffCaller && isLoginEnabled)
        ? createSecureAuthToken(newUser.id, newUser.role, newUser.username)
        : undefined;
      res.json({ success: true, user: safeUser, token, message: 'تم إنشاء الحساب بنجاح!' });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Books: List / Search
  app.get('/api/books', async (req, res) => {
    try {
      const search = req.query.search as string;
      const categoryId = req.query.category ? Number(req.query.category) : undefined;
      const availableOnly = req.query.available === 'true';

      const books = await db.getBooks(search, categoryId, availableOnly);
      // Compact auto-generated inline SVG covers (~4KB each) into lazy /api/books/cover URLs
      const compactBooks = books.map((b) => {
        if (b.cover_url && b.cover_url.startsWith('data:image/svg+xml') && b.cover_url.includes('KOHA-ILS')) {
          return {
            ...b,
            cover_url: buildCompactCoverUrl(b.title, b.author, b.category_name),
          };
        }
        return b;
      });
      res.json(compactBooks);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Books: Dynamic cached SVG cover generator (replaces heavy inline base64/data-URI strings)
  app.get('/api/books/cover', (req, res) => {
    const title = String(req.query.t || req.query.title || 'كتاب مدرسي');
    const author = String(req.query.a || req.query.author || 'المكتبة المدرسية');
    const category = String(req.query.c || req.query.category || '');
    const svg = buildBookCoverSvgString(title, author, category);
    res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=604800, immutable');
    res.send(svg);
  });

  // Books: Search closest cover matching title
  app.get('/api/books/search-cover', async (req, res) => {
    try {
      const title = (req.query.title as string) || '';
      const author = (req.query.author as string) || '';
      const category = (req.query.category as string) || '';
      if (!title.trim()) {
        return res.status(400).json({ error: 'عنوان الكتاب مطلوب للبحث عن الغلاف' });
      }
      const result = await searchBestBookCover(title, author, category);
      res.json({ success: true, ...result });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Books: Single
  app.get('/api/books/:id', async (req, res) => {
    try {
      const book = await db.getBookById(Number(req.params.id));
      if (!book) return res.status(404).json({ error: 'الكتاب غير موجود' });
      res.json(book);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Books: Lookup by ID / ISBN / code
  app.get('/api/books/lookup/:barcode', async (req, res) => {
    try {
      const book = await db.getBookByBarcode(req.params.barcode);
      if (!book) return res.status(404).json({ error: 'لم يتم العثور على كتاب بهذا المعرف أو الـ ISBN' });
      res.json(book);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Books: Create (Cataloging)
  app.post('/api/books', async (req, res) => {
    try {
      const { title } = req.body;
      if (!title || !title.trim()) {
        return res.status(400).json({ error: 'عنوان الكتاب مطلوب' });
      }
      const caller = getCaller(req);
      const author = req.body.author?.trim() || 'غير محدد';

      // Automatically search and assign closest matching cover if not provided or generic
      let coverUrl = req.body.cover_url?.trim();
      if (!coverUrl || coverUrl.includes('photo-1544716278-ca5e3f4abd8c')) {
        try {
          const coverSearch = await searchBestBookCover(title, author, req.body.category_name);
          coverUrl = coverSearch.coverUrl;
        } catch {
          // fallback handled inside createBook
        }
      }

      const newBook = await db.createBook({ ...req.body, author, cover_url: coverUrl }, caller);
      res.json({ success: true, book: newBook, message: 'تم فهرسة الكتاب وإضافته بنجاح إلى الفهرس الآلي.' });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Books: Bulk Import from Google Sheets / CSV
  app.post('/api/books/bulk-import', async (req, res) => {
    try {
      const { books } = req.body;
      if (!Array.isArray(books) || books.length === 0) {
        return res.status(400).json({ error: 'قائمة الكتب فارغة أو لم يتم استخراج أي بيانات صالحة' });
      }

      const caller = getCaller(req);
      const result = await db.bulkCreateBooks(books, caller);
      res.json({
        success: true,
        count: result.count,
        errors: result.errors,
        message: `تم استيراد وفهرسة ${result.count} كتاب بنجاح في نظام المكتبة.`
      });
    } catch (err: any) {
      console.error('Bulk import error:', err);
      res.status(500).json({ error: err.message || 'فشل استيراد الكتب إلى قاعدة البيانات' });
    }
  });

  // Books: Update
  app.put('/api/books/:id', async (req, res) => {
    try {
      const caller = getCaller(req);
      const updated = await db.updateBook(Number(req.params.id), req.body, caller);
      if (!updated) return res.status(404).json({ error: 'الكتاب غير موجود' });
      res.json({ success: true, book: updated });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Books: Delete
  app.delete('/api/books/:id', async (req, res) => {
    try {
      const caller = getCaller(req);
      const ok = await db.deleteBook(Number(req.params.id), caller);
      res.json({ success: ok });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Books: Clear All Books (Wipe catalog / start fresh)
  app.post('/api/books/clear-all', async (req, res) => {
    try {
      const caller = getCaller(req);
      if (caller.role !== 'admin' && caller.role !== 'manager' && caller.role !== 'librarian') {
        return res.status(403).json({ error: 'غير مصرح: الكادر الإداري فقط يملك صلاحية تفريغ جميع الكتب.' });
      }
      const result = await db.clearAllBooks(caller);
      res.json({
        success: true,
        count: result.count,
        message: `تم تفريغ وحذف جميع الكتب من الفهرس بنجاح (تم مسح ${result.count} كتاب).`,
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Books: Sync column (number) & shelf (letter) locations across existing catalog
  app.post('/api/books/sync-locations', async (req, res) => {
    try {
      const caller = getCaller(req);
      if (caller.role !== 'admin' && caller.role !== 'manager' && caller.role !== 'librarian') {
        return res.status(403).json({ error: 'غير مصرح: الكادر الإداري فقط يملك صلاحية مزامنة مواقع الكتب.' });
      }
      const updates = Array.isArray(req.body?.updates) ? req.body.updates : undefined;
      const result = await db.syncExistingBooksLocations(caller, updates);
      res.json({
        ...result,
        message: `تمت مزامنة ${result.totalBooks} كتاب (تم تحديث ${result.syncedCount} كتاب).`,
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'تعذر مزامنة مواقع الكتب الحالية' });
    }
  });

  // Circulation: Borrow (Check-out)
  const handleBorrowHandler = async (req: any, res: any) => {
    try {
      const bookBarcodeOrId = req.body.bookBarcodeOrId || req.body.book_barcode;
      const userIdentifier = req.body.userIdentifier || req.body.student_id || req.body.userId;
      const loanType = req.body.loan_type === 'internal' ? 'internal' : 'external';
      const defaultDays = loanType === 'internal' ? 0 : 14;
      const days = req.body.days !== undefined ? req.body.days : (req.body.loan_days !== undefined ? req.body.loan_days : defaultDays);
      const caller = getCaller(req);
      const processedBy = req.body.processedBy || caller.name || 'أمين المكتبة';
      const patronPhone = req.body.patronPhone || req.body.phone;

      if (!bookBarcodeOrId || !userIdentifier) {
        return res.status(400).json({ error: 'اسم/معرف الكتاب واسم المستخدم أو رقم الجوال مطلوبان لإتمام الإعارة' });
      }
      const overrideLimit = req.body.overrideLimit === true || req.body.override_limit === true;
      const allowOverdue = req.body.allowOverdue === true || req.body.allow_overdue === true;
      const result = await db.borrowBook(bookBarcodeOrId, userIdentifier, Number(days), processedBy, patronPhone, caller.role, caller.id, true, loanType, overrideLimit, allowOverdue);
      if (!result.success) {
        return res.status(400).json({ error: result.message });
      }
      res.json(result);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  };

  app.post('/api/circulation/borrow', handleBorrowHandler);
  app.post('/api/circulation/issue', handleBorrowHandler);

  // Circulation: Return (Check-in)
  app.post('/api/circulation/return', async (req, res) => {
    try {
      const { recordIdOrBarcode } = req.body;
      if (!recordIdOrBarcode) {
        return res.status(400).json({ error: 'رقم الإعارة أو اسم الكتاب مطلوب' });
      }
      const caller = getCaller(req);
      const result = await db.returnBook(recordIdOrBarcode, caller.name, caller.role, caller.id);
      if (!result.success) {
        return res.status(400).json({ error: result.message });
      }
      res.json(result);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Circulation: Renew
  app.post('/api/circulation/renew', async (req, res) => {
    try {
      const { recordId, extraDays } = req.body;
      if (!recordId) return res.status(400).json({ error: 'رقم الإعارة مطلوب للتجديد' });
      const caller = getCaller(req);
      const result = await db.renewLoan(Number(recordId), extraDays ? Number(extraDays) : 7, caller.name, caller.role, caller.id);
      if (!result.success) {
        return res.status(400).json({ error: result.message });
      }
      res.json(result);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Circulation: Active Loans
  app.get('/api/circulation/active', async (req, res) => {
    try {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      const loans = await db.getActiveLoans();
      res.json(loans);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Circulation: Sync loans, overdue statuses & copy balances
  app.post('/api/circulation/sync', async (req, res) => {
    try {
      const authHeader = req.headers['authorization'] as string;
      const tokenFromHeader =
        authHeader && authHeader.startsWith('Bearer ')
          ? authHeader.substring(7)
          : (req.headers['x-auth-token'] as string);
      const verifiedToken = verifySecureAuthToken(tokenFromHeader);
      const liveCaller = verifiedToken ? await db.getUserById(verifiedToken.userId) : null;
      const caller = liveCaller
        ? { id: liveCaller.id, name: liveCaller.full_name || liveCaller.username, role: liveCaller.role }
        : getCaller(req);

      if (
        (liveCaller && liveCaller.status === 'suspended') ||
        (caller.role !== 'admin' && caller.role !== 'manager' && caller.role !== 'librarian')
      ) {
        return res.status(403).json({
          error: 'غير مصرح: مزامنة الإعارات متاحة للكادر الإداري وموظفي الإعارة فقط.',
        });
      }

      const result = await db.syncCirculationAndLoans(caller);
      res.json({
        ...result,
        message: `✓ تمت مزامنة الإعارات بنجاح (${result.activeLoansCount} إعارة نشطة).`,
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'تعذر مزامنة الإعارات حالياً.' });
    }
  });

  // Circulation: History
  app.get('/api/circulation/history', async (req, res) => {
    try {
      const history = await db.getAllLoansHistory(150);
      res.json(history);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Circulation: Patron specific loans
  app.get('/api/circulation/patron/:userId', async (req, res) => {
    try {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      const loans = await db.getPatronLoans(Number(req.params.userId));
      res.json(loans);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Borrow Requests: Student submit request
  app.post('/api/circulation/request', async (req, res) => {
    try {
      const { bookId, userId, notes, phone, civilId, loan_type, requested_days, days } = req.body;
      if (!bookId || !userId) {
        return res.status(400).json({ error: 'معرف الكتاب ورقم الطالب مطلوبان' });
      }
      const normalizedLoanType = loan_type === 'internal' ? 'internal' : 'external';
      const rawDays = requested_days !== undefined ? requested_days : days;
      let validatedRequestedDays: number | undefined = undefined;
      if (rawDays !== undefined && rawDays !== null && rawDays !== '') {
        const parsedDays = Number(rawDays);
        const minDays = normalizedLoanType === 'internal' ? 0 : 1;
        if (!Number.isInteger(parsedDays) || parsedDays < minDays || parsedDays > 365) {
          return res.status(400).json({
            error:
              normalizedLoanType === 'internal'
                ? 'مدة الاستعارة الداخلية يجب أن تكون عدداً صحيحاً بين 0 و 365 يوماً'
                : 'مدة الاستعارة الخارجية يجب أن تكون عدداً صحيحاً بين 1 و 365 يوماً',
          });
        }
        validatedRequestedDays = parsedDays;
      }
      const requesterUser = await db.getUserById(Number(userId));
      if (requesterUser && requesterUser.role === 'student' && !requesterUser.is_teacher) {
        const settings = await db.getSettings();
        if (settings.portal_allow_student_requests === 'false') {
          return res.status(403).json({
            error: 'عذراً، تقديم طلبات الاستعارة الإلكترونية للطلاب معطّل حالياً من إعدادات المكتبة. يرجى مراجعة مكتب الإعارة.'
          });
        }
      }
      if (req.body?.pledge_accepted !== true) {
        return res.status(400).json({
          error: 'يجب الموافقة على تعهد المحافظة على الكتاب لإتمام طلب الاستعارة.'
        });
      }
      const result = await db.createBorrowRequest({
        bookId: Number(bookId),
        userId: Number(userId),
        notes: notes ? String(notes) : undefined,
        phone: phone ? String(phone) : undefined,
        civilId: civilId ? String(civilId) : undefined,
        loan_type: normalizedLoanType,
        requested_days: validatedRequestedDays,
      });
      if (!result.success) {
        return res.status(400).json({ error: result.error });
      }
      const updatedUser = await db.getUserById(Number(userId));
      let safeUser: any = undefined;
      if (updatedUser) {
        const { password_hash, ...rest } = updatedUser;
        safeUser = rest;
      }
      res.json({ success: true, request: result.request, user: safeUser, message: 'تم إرسال طلب الاستعارة بنجاح بانتظار مراجعة المشرف' });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Borrow Requests: List all for supervisor
  app.get('/api/circulation/requests', async (req, res) => {
    try {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      const status = req.query.status as string;
      const requests = await db.getBorrowRequests(status);
      res.json(requests);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Borrow Requests: List for specific student
  app.get('/api/circulation/requests/my/:userId', async (req, res) => {
    try {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      const requests = await db.getStudentBorrowRequests(Number(req.params.userId));
      res.json(requests);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // User Saved Books: Get Favorites & Read Later lists for user
  app.get('/api/user/saved-books/:userId', async (req, res) => {
    try {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      const userId = Number(req.params.userId);
      if (!Number.isInteger(userId) || userId <= 0) {
        return res.status(400).json({ error: 'معرف المستخدم غير صالح' });
      }
      const authHeader = req.headers['authorization'] as string;
      const tokenFromHeader = (authHeader && authHeader.startsWith('Bearer ')) ? authHeader.substring(7) : (req.headers['x-auth-token'] as string);
      const verified = verifySecureAuthToken(tokenFromHeader);
      if (verified && verified.userId !== userId && verified.role !== 'admin') {
        return res.status(403).json({ error: 'غير مصرح بالوصول إلى قائمة محفوظات مستخدم آخر' });
      }
      const items = await db.getUserSavedBooks(userId);
      res.json(items);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // User Saved Books: Toggle Favorite or Read Later
  app.post('/api/user/saved-books/toggle', async (req, res) => {
    try {
      const userId = Number(req.body?.userId);
      const bookId = Number(req.body?.bookId);
      const listType = req.body?.listType;

      if (!Number.isInteger(userId) || userId <= 0 || !Number.isInteger(bookId) || bookId <= 0) {
        return res.status(400).json({ error: 'معرف المستخدم ومعرف الكتاب مطلوبان' });
      }
      if (listType !== 'favorite' && listType !== 'read_later') {
        return res.status(400).json({ error: 'نوع القائمة غير صالح' });
      }

      const authHeader = req.headers['authorization'] as string;
      const tokenFromHeader = (authHeader && authHeader.startsWith('Bearer ')) ? authHeader.substring(7) : (req.headers['x-auth-token'] as string);
      const verified = verifySecureAuthToken(tokenFromHeader);
      if (verified && verified.userId !== userId && verified.role !== 'admin') {
        return res.status(403).json({ error: 'غير مصرح بتعديل محفوظات مستخدم آخر' });
      }

      const user = await db.getUserById(userId);
      if (!user) {
        return res.status(404).json({ error: 'حساب المستخدم غير موجود' });
      }
      if (user.is_search_only || user.role === 'search_only') {
        return res.status(403).json({ error: 'حساب البحث فقط لا يدعم حفظ الكتب في الحساب' });
      }
      if (user.role === 'student' && !user.is_teacher && verified?.role !== 'admin') {
        const settings = await db.getSettings();
        if (settings.student_allow_saved_books === 'false') {
          return res.status(403).json({ error: 'عذراً، ميزة المفضلة والقراءة لاحقاً مقفلة للطلاب حالياً من إعدادات المكتبة.' });
        }
      }

      const book = await db.getBookById(bookId);
      if (!book) {
        return res.status(404).json({ error: 'الكتاب غير موجود' });
      }

      const result = await db.toggleUserSavedBook(userId, bookId, listType);
      const listLabel = listType === 'favorite' ? 'المفضلة' : 'قائمة القراءة لاحقاً';
      db.addLog({
        action_type: 'book_saved_toggled',
        actor_id: user.id,
        actor_name: user.full_name,
        actor_role: user.role,
        actor_identifier: user.username,
        target_type: 'book',
        target_id: book.id,
        target_title: book.title,
        details: {
          book_title: book.title,
          book_barcode: book.barcode,
          summary: result.saved
            ? `أضاف "${user.full_name}" كتاب "${book.title}" إلى ${listLabel}.`
            : `أزال "${user.full_name}" كتاب "${book.title}" من ${listLabel}.`,
          extra: {
            list_type: listType,
            saved: result.saved,
          },
        },
      }).catch(() => {});

      res.json({
        success: true,
        saved: result.saved,
        items: result.items,
        message: result.saved
          ? listType === 'favorite'
            ? 'تم حفظ الكتاب في المفضلة'
            : 'تم حفظ الكتاب في قائمة القراءة لاحقاً'
          : listType === 'favorite'
            ? 'تمت إزالة الكتاب من المفضلة'
            : 'تمت إزالة الكتاب من قائمة القراءة لاحقاً',
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Borrow Requests: Supervisor/Manager approve
  app.post('/api/circulation/requests/:id/approve', async (req, res) => {
    try {
      const { processedBy, days, loan_type } = req.body;
      const caller = getCaller(req);
      const approverName = processedBy || caller.name || 'مشرف المكتبة';
      const result = await db.approveBorrowRequest(
        Number(req.params.id),
        approverName,
        days !== undefined ? Number(days) : undefined,
        caller.role,
        caller.id,
        loan_type
      );
      if (!result.success) {
        return res.status(400).json({ error: result.error });
      }
      res.json({ success: true, loan: result.loan, message: 'تمت الموافقة على طلب الاستعارة وتسجيل الإعارة بنجاح' });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Borrow Requests: Supervisor/Manager reject
  app.post('/api/circulation/requests/:id/reject', async (req, res) => {
    try {
      const { rejectReason, processedBy } = req.body;
      const caller = getCaller(req);
      const rejecterName = processedBy || caller.name || 'مشرف المكتبة';
      const result = await db.rejectBorrowRequest(
        Number(req.params.id),
        rejectReason,
        rejecterName,
        caller.role,
        caller.id
      );
      if (!result.success) {
        return res.status(400).json({ error: result.error });
      }
      res.json({ success: true, message: 'تم رفض طلب الاستعارة وتسجيل سبب الرفض' });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Audit Logs (Visible to administrative staff and managers)
  app.get('/api/logs', async (req, res) => {
    try {
      const caller = getCaller(req);
      if (caller.role !== 'admin' && caller.role !== 'manager' && caller.role !== 'librarian') {
        return res.status(403).json({ error: 'عذراً، سجل العمليات والرقابة متاح للكادر الإداري والمشرفين.' });
      }

      const search = req.query.search as string;
      const actionType = req.query.action_type as string;
      const limit = req.query.limit ? Number(req.query.limit) : 500;

      const logs = await db.getLogs(caller.role, { search, actionType, limit });
      res.json({ success: true, count: logs.length, logs });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Supervisor: Alerts & Important Notifications
  app.get('/api/supervisor/alerts', async (req, res) => {
    try {
      const alertsData = await db.getSupervisorAlerts();
      res.json(alertsData);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Patrons: List (Strict RBAC: Authenticated staff only; Supervisor hidden from everyone except authenticated admins)
  app.get('/api/patrons', async (req, res) => {
    try {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      const caller = getCaller(req);
      if (!caller.hasVerifiedToken || !['admin', 'manager', 'librarian'].includes(caller.role)) {
        return res.status(caller.hasVerifiedToken ? 403 : 401).json({
          error: 'غير مصرح: عرض سجل المستعيرين مقصور على الكادر الإداري وأمناء المكتبة المعتمدين.',
        });
      }
      const search = req.query.search as string;
      const patrons = await db.getPatrons(search, caller.role);
      const safePatrons = patrons.map(({ password_hash, ...safe }) => safe);
      res.json(safePatrons);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Patrons: Lookup (Authenticated staff only)
  app.get('/api/patrons/lookup/:identifier', async (req, res) => {
    try {
      const caller = getCaller(req);
      if (!caller.hasVerifiedToken || !['admin', 'manager', 'librarian'].includes(caller.role)) {
        return res.status(caller.hasVerifiedToken ? 403 : 401).json({
          error: 'غير مصرح: الاستعلام عن بيانات المستعيرين مقصور على الكادر الإداري فقط.',
        });
      }
      const patron = await db.getUserByBarcodeOrStudentId(req.params.identifier);
      if (!patron) return res.status(404).json({ error: 'المستعير غير موجود' });
      // Strict stealth: If user is admin and caller is not admin, hide the existence of admin completely
      if (patron.role === 'admin' && caller.role !== 'admin') {
        return res.status(404).json({ error: 'المستعير غير موجود' });
      }
      const { password_hash, ...safe } = patron;
      res.json(safe);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Patrons: Status toggle
  app.put('/api/patrons/:id/status', async (req, res) => {
    try {
      const { status } = req.body;
      const caller = getCaller(req);
      if (!caller.hasVerifiedToken || !['admin', 'manager', 'librarian'].includes(caller.role)) {
        return res.status(caller.hasVerifiedToken ? 403 : 401).json({
          error: 'غير مصرح: تغيير حالة حسابات المستعيرين مقصور على الكادر الإداري فقط.',
        });
      }
      const targetUser = await db.getUserById(Number(req.params.id));
      if (!targetUser) return res.status(404).json({ error: 'المستخدم غير موجود' });
      if (caller.role === 'librarian' && (targetUser.role === 'admin' || targetUser.role === 'manager')) {
        return res.status(403).json({ error: 'غير مصرح: لا يملك موظف الإعارة صلاحية تغيير حالة حساب المسؤول أو المشرف.' });
      }
      const ok = await db.updatePatronStatus(Number(req.params.id), status, caller);
      res.json({ success: ok });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Patrons: Full Update (Librarian & Supervisor can update all student details)
  app.put('/api/patrons/:id', async (req, res) => {
    try {
      const id = Number(req.params.id);
      const caller = getCaller(req);

      if (caller.role !== 'admin' && caller.role !== 'manager' && caller.role !== 'librarian') {
        return res.status(403).json({ error: 'صلاحيات غير كافية: فقط الإدارة وأمين المكتبة يمكنهم تعديل بيانات الحسابات.' });
      }

      const {
        full_name,
        username,
        student_id,
        grade_section,
        phone,
        email,
        role,
        status,
        password,
        login_enabled,
        is_search_only,
        is_teacher,
        is_reading_group,
        max_borrow_limit,
        avatar_url,
      } = req.body;

      const updateData: any = {};
      if (full_name !== undefined) updateData.full_name = String(full_name).trim();
      if (username !== undefined) updateData.username = String(username).trim();
      if (student_id !== undefined) updateData.student_id = String(student_id).trim();
      if (grade_section !== undefined) updateData.grade_section = String(grade_section).trim();
      if (phone !== undefined) updateData.phone = String(phone).trim();
      if (email !== undefined) updateData.email = String(email).trim();
      if (role !== undefined) updateData.role = role;
      if (status !== undefined) updateData.status = status;
      if (max_borrow_limit !== undefined) updateData.max_borrow_limit = Number(max_borrow_limit);
      if (is_search_only !== undefined) updateData.is_search_only = Boolean(is_search_only);
      if (is_reading_group !== undefined) {
        updateData.is_reading_group = Boolean(is_reading_group);
      }
      if (avatar_url !== undefined) {
        const avatarCheck = sanitizeAvatarInput(avatar_url);
        if (!avatarCheck.valid) {
          return res.status(400).json({ error: avatarCheck.error || 'صورة الملف الشخصي غير صالحة' });
        }
        updateData.avatar_url = persistAvatarToUploadUrl(avatarCheck.value, id);
      }
      if (is_teacher !== undefined) {
        if (caller.role === 'admin' || caller.role === 'manager' || role === 'teacher' || role === 'student') {
          updateData.is_teacher = Boolean(is_teacher);
        }
      }

      if (login_enabled !== undefined) {
        updateData.login_enabled = Boolean(login_enabled);
      }

      if (password && String(password).trim()) {
        updateData.password_hash = await bcrypt.hash(String(password).trim(), 10);
        if (login_enabled === undefined) {
          updateData.login_enabled = true;
        }
      }

      const result = await db.updatePatron(id, updateData, caller.role, {
        ...caller,
        publicBaseUrl: resolvePublicBaseUrl(req),
      });
      if (!result.success) {
        return res.status(400).json({ error: result.error });
      }

      const { password_hash, ...safeUser } = result.user!;
      res.json({ success: true, user: safeUser, message: 'تم حفظ وتحديث بيانات الطالب/المستعير بنجاح' });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Patrons: Toggle Search-Only designation (Strictly authorized for Supervisor & Manager)
  app.put('/api/patrons/:id/search-only', async (req, res) => {
    try {
      const id = Number(req.params.id);
      const caller = getCaller(req);

      if (caller.role !== 'admin' && caller.role !== 'manager' && caller.role !== 'librarian') {
        return res.status(403).json({ error: 'غير مصرح: الكادر الإداري فقط يملك صلاحية تحديد أو إلغاء حساب البحث فقط.' });
      }

      const { is_search_only } = req.body;
      const result = await db.updatePatronSearchOnly(id, Boolean(is_search_only), caller);
      if (!result.success) {
        return res.status(400).json({ error: result.error });
      }

      const { password_hash, ...safeUser } = result.user!;
      res.json({
        success: true,
        user: safeUser,
        message: is_search_only
          ? `تم تحديد حساب "${safeUser.full_name}" كـ (حساب خاص بالبحث فقط) بنجاح.`
          : `تم إلغاء وضع البحث فقط لحساب "${safeUser.full_name}" وإعادته لحساب مستعير عادي بنجاح.`
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Patrons: Toggle Reading Group membership (Authorized for Supervisors & Librarians)
  app.put('/api/patrons/:id/reading-group', async (req, res) => {
    try {
      const authHeader = req.headers['authorization'] as string;
      const tokenFromHeader =
        authHeader && authHeader.startsWith('Bearer ')
          ? authHeader.substring(7)
          : (req.headers['x-auth-token'] as string);
      const verifiedToken = verifySecureAuthToken(tokenFromHeader);
      const liveCaller = verifiedToken ? await db.getUserById(verifiedToken.userId) : null;
      const effectiveRole = liveCaller ? liveCaller.role : getCaller(req).role;
      const effectiveCaller = liveCaller
        ? { id: liveCaller.id, name: liveCaller.full_name || liveCaller.username, role: liveCaller.role }
        : getCaller(req);

      if (
        (liveCaller && liveCaller.status === 'suspended') ||
        (effectiveRole !== 'admin' && effectiveRole !== 'manager' && effectiveRole !== 'librarian')
      ) {
        return res.status(403).json({ error: 'غير مصرح: المشرفون وأمناء المكتبة فقط يملكون صلاحية تعيين عضوية مجموعة القراءة.' });
      }

      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'معرف المستخدم غير صالح' });
      }
      const { is_reading_group } = req.body || {};
      const result = await db.updatePatronReadingGroup(id, Boolean(is_reading_group), effectiveCaller);
      if (!result.success) {
        return res.status(400).json({ error: result.error });
      }

      const { password_hash, ...safeUser } = result.user!;
      const rgName = await db.getReadingGroupName();
      res.json({
        success: true,
        user: safeUser,
        message: is_reading_group
          ? `تمت إضافة "${safeUser.full_name}" إلى ${rgName} بنجاح.`
          : `تمت إزالة "${safeUser.full_name}" من ${rgName} بنجاح.`,
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Patrons: Delete account permanently (Strictly restricted to authenticated Super Admin)
  app.delete('/api/patrons/:id', async (req, res) => {
    try {
      const authHeader = req.headers['authorization'] as string;
      const tokenStr = (authHeader && authHeader.startsWith('Bearer '))
        ? authHeader.substring(7)
        : (req.headers['x-auth-token'] as string);
      const verifiedToken = verifySecureAuthToken(tokenStr);
      const caller = getCaller(req);

      if (!verifiedToken || verifiedToken.role !== 'admin' || caller.role !== 'admin') {
        return res.status(403).json({
          error: 'غير مصرح: حذف الحسابات مقتصر حصرياً على المشرف العام الموثّق.'
        });
      }

      const id = Number(req.params.id);
      const result = await db.deletePatron(id, caller);
      if (!result.success) {
        return res.status(400).json({ error: result.error || 'تعذر حذف الحساب' });
      }

      res.json({
        success: true,
        deletedUser: result.deletedUser,
        message: `تم حذف حساب "${result.deletedUser?.full_name || ''}" بنجاح.`
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Auth: Student / User Change Password
  app.post('/api/auth/change-password', async (req, res) => {
    try {
      const { userId, currentPassword, newPassword } = req.body;
      if (!userId) {
        return res.status(400).json({ error: 'معرف المستخدم غير محدد' });
      }
      if (!newPassword || String(newPassword).trim().length < 4) {
        return res.status(400).json({ error: 'كلمة المرور الجديدة يجب ألا تقل عن 4 أحرف أو أرقام' });
      }

      const user = await db.getUserById(Number(userId));
      if (!user) {
        return res.status(404).json({ error: 'المستخدم غير موجود' });
      }

      if (user.login_enabled === false) {
        return res.status(403).json({ error: 'تسجيل الدخول غير مفعّل لهذا الحساب. يرجى مراجعة إدارة المكتبة.' });
      }
      if (user.role === 'student' && !user.is_teacher) {
        const settings = await db.getSettings();
        if (settings.student_allow_password_change === 'false' || settings.student_show_password === 'false') {
          return res.status(403).json({ error: 'عذراً، تغيير كلمة المرور ذاتياً مقفل للطلاب حالياً، يرجى مراجعة مسؤول المكتبة.' });
        }
      }

      // If user has existing password, verify current password
      if (user.password_hash && !user.password_hash.startsWith('LOCKED_NO_LOGIN_')) {
        if (!currentPassword) {
          return res.status(400).json({ error: 'يرجى إدخال كلمة المرور الحالية للتأكيد' });
        }
        const isMatch = await bcrypt.compare(String(currentPassword), user.password_hash);
        if (!isMatch) {
          return res.status(400).json({ error: 'كلمة المرور الحالية غير صحيحة' });
        }
      }

      const newHash = await bcrypt.hash(String(newPassword).trim(), 10);
      const updateResult = await db.updatePatron(Number(userId), {
        password_hash: newHash,
        login_enabled: true,
      });

      if (!updateResult.success) {
        return res.status(400).json({ error: updateResult.error || 'فشل تحديث كلمة المرور' });
      }

      db.addLog({
        action_type: 'user_updated',
        actor_id: user.id,
        actor_name: user.full_name,
        actor_role: user.role,
        target_type: 'user',
        target_id: user.id,
        target_title: user.full_name,
        details: {
          summary: `قام الطالب/المستعير "${user.full_name}" بتغيير كلمة مرور حسابه بنجاح.`,
          extra: { securityEvent: 'password_changed' }
        },
      }).catch(() => {});

      res.json({ success: true, message: 'تم تغيير كلمة المرور بنجاح!' });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // --- KIOSK HARDWARE PERSISTENCE & MULTI-STORAGE LOCK ---
  // Helper to parse cookie
  const getCookie = (req: any, name: string): string | undefined => {
    const cookieHeader = req.headers.cookie;
    if (!cookieHeader) return undefined;
    const match = cookieHeader.match(new RegExp('(?:^|;\\s*)' + name + '=([^;]*)'));
    return match ? decodeURIComponent(match[1]) : undefined;
  };

  // 1. Check Kiosk Device Status (survives clearing localStorage/cookies via server IP and device ID)
  app.get('/api/kiosk/status', async (req, res) => {
    try {
      const headerDeviceId = (req.headers['x-kiosk-device-id'] as string) || '';
      const queryDeviceId = (req.query.deviceId as string) || '';
      const cookieDeviceId = getCookie(req, 'kiosk_device_id') || '';
      const clientIp = (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.ip;

      const deviceId = headerDeviceId || queryDeviceId || cookieDeviceId;
      const kiosk = await db.getKioskDevice(deviceId, clientIp);

      if (!kiosk || !kiosk.active) {
        return res.json({ isKiosk: false });
      }

      const user = await db.getUserById(kiosk.user_id);
      if (!user || user.status === 'suspended' || (!user.is_search_only && user.role !== 'search_only')) {
        return res.json({ isKiosk: false });
      }

      const { password_hash, ...safeUser } = user;
      // Re-set persistent cookie for 10 years
      res.setHeader(
        'Set-Cookie',
        `kiosk_device_id=${encodeURIComponent(kiosk.device_id)}; Path=/; Max-Age=315360000; SameSite=Lax`
      );

      res.json({
        isKiosk: true,
        deviceId: kiosk.device_id,
        user: safeUser,
        registeredAt: kiosk.registered_at,
      });
    } catch (err: any) {
      res.status(500).json({ isKiosk: false, error: err.message });
    }
  });

  // 2. Register / Bind device as Search Kiosk
  app.post('/api/kiosk/register', async (req, res) => {
    try {
      const { deviceId, userId } = req.body;
      if (!deviceId || !userId) {
        return res.status(400).json({ error: 'deviceId and userId are required' });
      }
      const clientIp = (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.ip;
      const userAgent = req.headers['user-agent'] || '';

      const kiosk = await db.registerKioskDevice(String(deviceId), Number(userId), clientIp, userAgent);
      if (!kiosk) {
        return res.status(404).json({ error: 'المستخدم غير موجود' });
      }

      res.setHeader(
        'Set-Cookie',
        `kiosk_device_id=${encodeURIComponent(kiosk.device_id)}; Path=/; Max-Age=315360000; SameSite=Lax`
      );

      db.addLog({
        action_type: 'kiosk_device_changed',
        actor_id: kiosk.user_id,
        actor_name: kiosk.user_full_name,
        actor_role: 'search_only',
        target_type: 'system',
        target_id: kiosk.device_id,
        target_title: 'تفعيل جهاز بحث آلي (Kiosk)',
        details: {
          summary: `تم قفل وتفعيل جهاز بحث آلي لحساب "${kiosk.user_full_name}" (Device ID: ${kiosk.device_id} · IP: ${clientIp || '—'}).`,
          extra: {
            securityEvent: 'kiosk_activated',
            device_id: kiosk.device_id,
          },
        },
      }).catch(() => {});

      res.json({
        success: true,
        message: 'تم قفل هذا الجهاز بنجاح كجهاز بحث مخصص ومستمر',
        kiosk,
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // 3. Supervisor Logout: ONLY Admin/Manager credentials can log out a Kiosk device!
  app.post('/api/kiosk/supervisor-logout', async (req, res) => {
    try {
      const { supervisor_username, supervisor_password, deviceId } = req.body;
      if (!supervisor_username || !supervisor_password) {
        return res.status(400).json({ error: 'يرجى إدخال اسم المستخدم وكلمة المرور للمشرف أو المسؤول لإلغاء القفل' });
      }

      const supervisor = await db.getUserByUsername(String(supervisor_username).trim());
      if (!supervisor || (supervisor.role !== 'admin' && supervisor.role !== 'manager')) {
        return res.status(401).json({ error: 'بيانات المشرف غير صحيحة أو غير مصرح لها بإلغاء قفل جهاز البحث' });
      }

      const isMatch = await bcrypt.compare(String(supervisor_password), supervisor.password_hash);
      if (!isMatch) {
        return res.status(401).json({ error: 'كلمة المرور غير صحيحة للمشرف' });
      }

      const clientIp = (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() || req.ip;
      await db.deactivateKioskDevice(deviceId ? String(deviceId) : undefined, clientIp);

      // Clear the kiosk cookie
      res.setHeader('Set-Cookie', 'kiosk_device_id=; Path=/; Max-Age=0; SameSite=Lax');

      db.addLog({
        action_type: 'kiosk_device_changed',
        actor_id: supervisor.id,
        actor_name: supervisor.full_name,
        actor_role: supervisor.role,
        target_type: 'system',
        target_id: deviceId ? String(deviceId) : undefined,
        target_title: 'فك قفل جهاز بحث آلي (Kiosk Unlock)',
        details: {
          summary: `قام (${supervisor.full_name}) بفك قفل وتسجيل الخروج من جهاز البحث الآلي (Device ID: ${deviceId || 'N/A'}, IP: ${clientIp}).`,
          extra: { securityEvent: 'kiosk_unlocked', device_id: deviceId || 'N/A' }
        },
      }).catch(() => {});

      res.json({
        success: true,
        message: 'تم فك قفل جهاز البحث وتسجيل الخروج بنجاح بواسطة المسؤول.',
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // 4. Remote Kiosk Device Deactivation (For supervisor in PatronsModule)
  app.post('/api/kiosk/deactivate-remote', async (req, res) => {
    try {
      const caller = getCaller(req);
      if (caller.role !== 'admin' && caller.role !== 'manager' && caller.role !== 'librarian') {
        return res.status(403).json({ error: 'غير مصرح: الكادر الإداري فقط يملك هذه الصلاحية.' });
      }

      const { deviceId, ip } = req.body;
      const ok = await db.deactivateKioskDevice(deviceId, ip);
      if (ok) {
        db.addLog({
          action_type: 'kiosk_device_changed',
          actor_id: caller.id,
          actor_name: caller.name,
          actor_role: caller.role,
          target_type: 'system',
          target_id: deviceId ? String(deviceId) : undefined,
          target_title: 'إلغاء قفل جهاز بحث آلي عن بُعد',
          details: {
            summary: `قام (${caller.name}) بإلغاء قفل جهاز البحث الآلي عن بُعد (Device ID: ${deviceId || 'N/A'}${ip ? ` · IP: ${ip}` : ''}).`,
            extra: { securityEvent: 'kiosk_deactivated_remote', device_id: deviceId || 'N/A' },
          },
        }).catch(() => {});
      }
      res.json({ success: ok, message: 'تم إلغاء قفل جهاز البحث بنجاح.' });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Categories (Managed by Supervisor)
  app.get('/api/categories', async (req, res) => {
    try {
      const cats = await db.getCategories();
      res.json(cats);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/categories', async (req, res) => {
    try {
      const { name, color, description } = req.body;
      if (!name || !name.trim()) {
        return res.status(400).json({ error: 'اسم التصنيف مطلوب' });
      }
      const caller = getCaller(req);
      const category = await db.createCategory({ name, color, description }, caller);
      res.json(category);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.put('/api/categories/:id', async (req, res) => {
    try {
      const id = Number(req.params.id);
      const { name, color, description } = req.body;
      const caller = getCaller(req);
      const category = await db.updateCategory(id, { name, color, description }, caller);
      res.json(category);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.delete('/api/categories/:id', async (req, res) => {
    try {
      const id = Number(req.params.id);
      const caller = getCaller(req);
      await db.deleteCategory(id, caller);
      res.json({ success: true });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Dashboard Stats
  app.get('/api/stats', async (req, res) => {
    try {
      const stats = await db.getDashboardStats();
      res.json(stats);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Recalculate Categories & Library Statistics
  app.post('/api/library/recalculate', async (req, res) => {
    try {
      const caller = getCaller(req);
      if (caller.role !== 'admin' && caller.role !== 'manager' && caller.role !== 'librarian') {
        return res.status(403).json({
          error: 'غير مصرح: إعادة حساب الأقسام والإحصائيات مقتصرة على الكادر الإداري فقط.'
        });
      }
      const result = await db.recalculateCategoriesAndStats(caller);
      res.json({
        ...result,
        message: 'تمت إعادة حساب الأقسام وإحصائيات المكتبة بنجاح.'
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'تعذر إعادة حساب الأقسام والإحصائيات' });
    }
  });

  // System Settings
  app.get('/api/settings', async (req, res) => {
    try {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
      const caller = getCaller(req);
      const settings = await db.getSettings();
      if (caller.role !== 'admin') {
        const {
          discord_bot_token,
          discord_webhook_url,
          magazines_quotes_allowed_user_ids,
          magazines_quotes_blocked_user_ids,
          ...safeSettings
        } = settings;
        return res.json(safeSettings);
      }
      res.json(settings);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  app.put('/api/settings', async (req, res) => {
    try {
      const caller = getCaller(req);
      if (caller.role !== 'admin') {
        return res.status(403).json({ error: 'عذراً، صلاحيات تعديل إعدادات النظام والمكتبة مقصورة حصرياً على المشرف العام فقط.' });
      }
      const payload = { ...(req.body || {}) };
      const silentLog = payload.silent_log === true || payload.silent_log === 'true';
      delete payload.silent_log;
      delete payload.footer_creator_ar;
      delete payload.footer_creator_en;

      if ('site_typography_config' in payload && typeof payload.site_typography_config === 'string' && payload.site_typography_config.trim()) {
        try {
          const parsed = JSON.parse(payload.site_typography_config);
          const cleanName = (val: unknown, fb: string) => {
            if (typeof val !== 'string') return fb;
            const c = val.trim().replace(/['";:{}\\/<>()]/g, '').replace(/\s+/g, ' ').slice(0, 80);
            return c && /^[\p{L}\p{N}\s\-_]+$/u.test(c) ? c : fb;
          };
          const cleanUrl = (val: unknown) => {
            if (typeof val !== 'string' || !val.trim()) return '';
            try {
              const u = new URL(val.trim());
              return u.protocol === 'https:' && u.hostname === 'fonts.googleapis.com' && u.pathname.startsWith('/css') ? u.toString() : '';
            } catch {
              return '';
            }
          };
          const cleanTarget = (t: any, isBody: boolean) => ({
            fontFamily: cleanName(t?.fontFamily, isBody ? 'Cairo' : 'inherit'),
            weight: ['default', '400', '500', '600', '700', '800'].includes(t?.weight) ? t.weight : 'default',
            scale: Math.max(0.85, Math.min(1.35, Number.isFinite(Number(t?.scale)) ? Number(t.scale) : 1)),
          });
          payload.site_typography_config = JSON.stringify({
            body: cleanTarget(parsed?.body, true),
            brandTitle: cleanTarget(parsed?.brandTitle, false),
            header: cleanTarget(parsed?.header, false),
            bookTitle: cleanTarget(parsed?.bookTitle, false),
            heading: cleanTarget(parsed?.heading, false),
            button: cleanTarget(parsed?.button, false),
            input: cleanTarget(parsed?.input, false),
            customFontName: cleanName(parsed?.customFontName, ''),
            customFontCssUrl: cleanUrl(parsed?.customFontCssUrl),
          });
        } catch {
          return res.status(400).json({ error: 'تنسيق إعدادات الخطوط غير صالح.' });
        }
      }

      if ('magazines_enabled' in payload) {
        payload.magazines_enabled =
          payload.magazines_enabled === false || payload.magazines_enabled === 'false' ? 'false' : 'true';
      }

      if ('magazines_quotes_enabled' in payload) {
        payload.magazines_quotes_enabled =
          payload.magazines_quotes_enabled === false || payload.magazines_quotes_enabled === 'false' ? 'false' : 'true';
      }

      if ('magazines_quotes_manager_toggle_visible' in payload) {
        payload.magazines_quotes_manager_toggle_visible =
          payload.magazines_quotes_manager_toggle_visible === false ||
          payload.magazines_quotes_manager_toggle_visible === 'false'
            ? 'false'
            : 'true';
      }

      if ('magazines_quotes_require_auth' in payload) {
        payload.magazines_quotes_require_auth =
          payload.magazines_quotes_require_auth === false ||
          payload.magazines_quotes_require_auth === 'false'
            ? 'false'
            : 'true';
      }

      if ('borrowing_terms_pledge' in payload) {
        const defaultPledge =
          'أتعهد أنا المستعير أن أحافظ على الكتاب المعار وسلامته، وأن أعيده للمكتبة قبل انتهاء موعد الاستحقاق.';
        const cleanPledge = String(payload.borrowing_terms_pledge ?? '')
          .replace(/[\r\n]+/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 600);
        payload.borrowing_terms_pledge = cleanPledge || defaultPledge;
      }

      if ('magazines_quotes_pledge_enabled' in payload) {
        payload.magazines_quotes_pledge_enabled =
          payload.magazines_quotes_pledge_enabled === false ||
          payload.magazines_quotes_pledge_enabled === 'false'
            ? 'false'
            : 'true';
      }

      if ('magazines_quotes_pledge_text' in payload) {
        const defaultQuotePledge = 'أتعهد أن المعلومات المرفقة أعلاه صحيحة ودقيقة لغوياً';
        const cleanQuotePledge = String(payload.magazines_quotes_pledge_text ?? '')
          .replace(/[\r\n]+/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 500);
        payload.magazines_quotes_pledge_text = cleanQuotePledge || defaultQuotePledge;
      }

      if ('magazines_quotes_notice_text' in payload) {
        const defaultQuoteNotice = 'علمًا أنه لن يُعتمد اقتباسك في مجلة الفيصل إذا كان غير دقيق لغوياً';
        const cleanQuoteNotice = String(payload.magazines_quotes_notice_text ?? '')
          .replace(/[\r\n]+/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 500);
        payload.magazines_quotes_notice_text = cleanQuoteNotice || defaultQuoteNotice;
      }

      if ('magazines_quotes_notice_visible' in payload) {
        payload.magazines_quotes_notice_visible =
          payload.magazines_quotes_notice_visible === false ||
          payload.magazines_quotes_notice_visible === 'false'
            ? 'false'
            : 'true';
      }

      if ('magazines_quotes_reviewer_user_id' in payload) {
        const rawRid = String(payload.magazines_quotes_reviewer_user_id ?? '').trim();
        if (!rawRid) {
          payload.magazines_quotes_reviewer_user_id = '';
        } else {
          const parsedRid = Number(rawRid);
          payload.magazines_quotes_reviewer_user_id =
            Number.isInteger(parsedRid) && parsedRid > 0 ? String(parsedRid) : '';
        }
      }

      if ('magazines_quotes_reviewer_title' in payload) {
        const cleanTitle = String(payload.magazines_quotes_reviewer_title ?? '')
          .replace(/[\r\n]+/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 120);
        payload.magazines_quotes_reviewer_title = cleanTitle || 'مراجع الاقتباسات';
      }

      if ('magazines_quotes_pending_view_mode' in payload) {
        const rawMode = String(payload.magazines_quotes_pending_view_mode ?? '').trim();
        payload.magazines_quotes_pending_view_mode =
          rawMode === 'managers_and_reviewer' || rawMode === 'custom'
            ? rawMode
            : 'reviewer_and_admin';
      }

      if ('magazines_quotes_pending_view_user_ids' in payload) {
        const rawVal = payload.magazines_quotes_pending_view_user_ids;
        let ids: number[] = [];
        if (Array.isArray(rawVal)) {
          ids = rawVal.map((v) => Number(v)).filter((n) => Number.isInteger(n) && n > 0);
        } else if (typeof rawVal === 'string' && rawVal.trim()) {
          try {
            const parsed = JSON.parse(rawVal);
            if (Array.isArray(parsed)) {
              ids = parsed.map((v) => Number(v)).filter((n) => Number.isInteger(n) && n > 0);
            }
          } catch {
            ids = rawVal
              .split(',')
              .map((v) => Number(v.trim()))
              .filter((n) => Number.isInteger(n) && n > 0);
          }
        }
        payload.magazines_quotes_pending_view_user_ids = JSON.stringify(Array.from(new Set(ids)));
      }

      if ('magazines_quotes_allow_manager_delete' in payload) {
        payload.magazines_quotes_allow_manager_delete =
          payload.magazines_quotes_allow_manager_delete === true ||
          payload.magazines_quotes_allow_manager_delete === 'true'
            ? 'true'
            : 'false';
      }

      if ('magazines_quotes_allow_manager_rereview' in payload) {
        payload.magazines_quotes_allow_manager_rereview =
          payload.magazines_quotes_allow_manager_rereview === true ||
          payload.magazines_quotes_allow_manager_rereview === 'true'
            ? 'true'
            : 'false';
      }

      if ('magazines_quotes_archive_allow_note' in payload) {
        payload.magazines_quotes_archive_allow_note =
          payload.magazines_quotes_archive_allow_note === false ||
          payload.magazines_quotes_archive_allow_note === 'false'
            ? 'false'
            : 'true';
      }

      if ('magazines_quotes_archive_reasons' in payload) {
        const rawReasons = payload.magazines_quotes_archive_reasons;
        let list: string[] = [];
        if (Array.isArray(rawReasons)) {
          list = rawReasons.map((v) => String(v || '').trim().slice(0, 120)).filter(Boolean);
        } else if (typeof rawReasons === 'string' && rawReasons.trim()) {
          try {
            const parsed = JSON.parse(rawReasons);
            if (Array.isArray(parsed)) {
              list = parsed.map((v) => String(v || '').trim().slice(0, 120)).filter(Boolean);
            }
          } catch {
            list = rawReasons
              .split(/\r?\n/)
              .map((v) => v.trim().slice(0, 120))
              .filter(Boolean);
          }
        }
        payload.magazines_quotes_archive_reasons = JSON.stringify(
          Array.from(new Set(list)).slice(0, 30)
        );
      }

      if ('restrict_external_low_copies_enabled' in payload) {
        payload.restrict_external_low_copies_enabled =
          payload.restrict_external_low_copies_enabled === false ||
          payload.restrict_external_low_copies_enabled === 'false'
            ? 'false'
            : 'true';
      }

      if ('restrict_external_min_copies' in payload) {
        const parsedMin = parseInt(String(payload.restrict_external_min_copies ?? '1'), 10);
        const clampedMin = Number.isFinite(parsedMin) ? Math.max(1, Math.min(100, parsedMin)) : 1;
        payload.restrict_external_min_copies = String(clampedMin);
      }

      if ('restrict_external_copies_basis' in payload) {
        payload.restrict_external_copies_basis =
          payload.restrict_external_copies_basis === 'available' ? 'available' : 'total';
      }

      if ('restrict_external_allow_staff_override' in payload) {
        payload.restrict_external_allow_staff_override =
          payload.restrict_external_allow_staff_override === true ||
          payload.restrict_external_allow_staff_override === 'true'
            ? 'true'
            : 'false';
      }

      if ('footer_copyright_text' in payload) {
        const defaultCopyright = 'جميع الحقوق محفوظة © 2026 مكتبة ثانوية الفيصل';
        const cleanCopyright = String(payload.footer_copyright_text ?? '')
          .replace(/[\r\n]+/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
          .slice(0, 300);
        payload.footer_copyright_text = cleanCopyright || defaultCopyright;
      }

      if ('legal_pages_enabled' in payload) {
        payload.legal_pages_enabled =
          payload.legal_pages_enabled === false || payload.legal_pages_enabled === 'false' ? 'false' : 'true';
      }

      if ('privacy_policy_enabled' in payload) {
        payload.privacy_policy_enabled =
          payload.privacy_policy_enabled === false || payload.privacy_policy_enabled === 'false' ? 'false' : 'true';
      }

      if ('terms_of_use_enabled' in payload) {
        payload.terms_of_use_enabled =
          payload.terms_of_use_enabled === false || payload.terms_of_use_enabled === 'false' ? 'false' : 'true';
      }

      if ('help_faq_enabled' in payload) {
        payload.help_faq_enabled =
          payload.help_faq_enabled === false || payload.help_faq_enabled === 'false' ? 'false' : 'true';
      }

      const sanitizeLegalBodyText = (raw: unknown, fallback: string) => {
        const cleaned = String(raw ?? '')
          .replace(/\r\n/g, '\n')
          .replace(/\r/g, '\n')
          .trim()
          .slice(0, 8000);
        return cleaned || fallback;
      };

      if ('privacy_policy_text' in payload) {
        payload.privacy_policy_text = sanitizeLegalBodyText(payload.privacy_policy_text, DEFAULT_PRIVACY_POLICY_TEXT);
      }

      if ('terms_of_use_text' in payload) {
        payload.terms_of_use_text = sanitizeLegalBodyText(payload.terms_of_use_text, DEFAULT_TERMS_OF_USE_TEXT);
      }

      if ('help_faq_text' in payload) {
        payload.help_faq_text = sanitizeLegalBodyText(payload.help_faq_text, DEFAULT_HELP_FAQ_TEXT);
      }

      if ('magazines_upload_roles' in payload) {
        const rawRoles = Array.isArray(payload.magazines_upload_roles)
          ? payload.magazines_upload_roles
          : String(payload.magazines_upload_roles || '').split(',');
        const allowedSet = new Set<string>(['admin']);
        for (const r of rawRoles) {
          const cleaned = String(r).trim();
          if (cleaned === 'manager' || cleaned === 'librarian') {
            allowedSet.add(cleaned);
          }
        }
        payload.magazines_upload_roles = Array.from(allowedSet).join(',');
      }

      if ('magazines_quotes_view_roles' in payload) {
        const rawRoles = Array.isArray(payload.magazines_quotes_view_roles)
          ? payload.magazines_quotes_view_roles
          : String(payload.magazines_quotes_view_roles || '').split(',');
        const viewSet = new Set<string>(['admin']);
        for (const r of rawRoles) {
          const cleaned = String(r).trim();
          if (cleaned === 'manager' || cleaned === 'librarian') {
            viewSet.add(cleaned);
          }
        }
        payload.magazines_quotes_view_roles = Array.from(viewSet).join(',');
      }

      if ('magazines_quotes_student_visibility' in payload) {
        const cleanedVis = String(payload.magazines_quotes_student_visibility || '').trim();
        payload.magazines_quotes_student_visibility =
          cleanedVis === 'none' || cleanedVis === 'all' ? cleanedVis : 'reading_group';
      }

      if ('reading_group_name' in payload) {
        const cleanedRgName = String(payload.reading_group_name || '').trim().slice(0, 60);
        payload.reading_group_name = cleanedRgName || 'مجموعة القراءة';
      }

      const sanitizeNumericIdListInput = (raw: unknown): number[] => {
        let arr: any[] = [];
        if (Array.isArray(raw)) {
          arr = raw;
        } else if (typeof raw === 'string' && raw.trim()) {
          try {
            const parsed = JSON.parse(raw);
            arr = Array.isArray(parsed) ? parsed : raw.split(',');
          } catch {
            arr = raw.split(',');
          }
        }
        return Array.from(
          new Set(arr.map((v) => Number(v)).filter((n) => Number.isInteger(n) && n > 0))
        ).slice(0, 1000);
      };

      if ('magazines_quotes_allowed_user_ids' in payload) {
        const cleanAllowed = sanitizeNumericIdListInput(payload.magazines_quotes_allowed_user_ids);
        payload.magazines_quotes_allowed_user_ids = JSON.stringify(cleanAllowed);
      }

      if ('magazines_quotes_blocked_user_ids' in payload) {
        const cleanBlocked = sanitizeNumericIdListInput(payload.magazines_quotes_blocked_user_ids);
        payload.magazines_quotes_blocked_user_ids = JSON.stringify(cleanBlocked);
      }

      delete payload.discord_daily_backup_last_date;
      delete payload.discord_daily_backup_last_runs;

      if ('discord_daily_backup_hour' in payload) {
        const parsedHour = Number.parseInt(String(payload.discord_daily_backup_hour ?? '').trim(), 10);
        if (!Number.isInteger(parsedHour) || parsedHour < 0 || parsedHour > 23) {
          return res.status(400).json({ error: 'ساعة النسخ الاحتياطي التلقائي يجب أن تكون بين 00 و 23 بتوقيت الرياض.' });
        }
        const currentSettings = await db.getSettings();
        const normalizedHour = String(parsedHour).padStart(2, '0');
        payload.discord_daily_backup_hour = normalizedHour;
        if (currentSettings.discord_daily_backup_hour !== normalizedHour) {
          payload.discord_daily_backup_last_date = '';
        }
      }

      if ('discord_backup_schedules' in payload) {
        let rawList: any[] = [];
        try {
          rawList =
            typeof payload.discord_backup_schedules === 'string'
              ? JSON.parse(payload.discord_backup_schedules || '[]')
              : Array.isArray(payload.discord_backup_schedules)
              ? payload.discord_backup_schedules
              : [];
        } catch {
          return res.status(400).json({ error: 'صيغة مواعيد النسخ التلقائي غير صالحة.' });
        }

        if (!Array.isArray(rawList)) {
          return res.status(400).json({ error: 'قائمة مواعيد النسخ التلقائي يجب أن تكون مصفوفة صالحة.' });
        }

        const currentSettings = await db.getSettings();
        let prevSchedules: any[] = [];
        let prevLastRuns: Record<string, string> = {};
        try {
          prevSchedules = JSON.parse(currentSettings.discord_backup_schedules || '[]');
        } catch {}
        try {
          prevLastRuns = JSON.parse(currentSettings.discord_daily_backup_last_runs || '{}');
        } catch {}
        const prevMap = new Map(
          (Array.isArray(prevSchedules) ? prevSchedules : []).map((s: any) => [String(s?.id || ''), s])
        );

        const cleanedSchedules: Array<{
          id: string;
          name: string;
          time: string;
          continent: string;
          timezone: string;
          enabled: boolean;
        }> = [];
        const seenIds = new Set<string>();

        for (let idx = 0; idx < Math.min(rawList.length, 20); idx++) {
          const item = rawList[idx];
          if (!item || typeof item !== 'object') continue;
          const name = String(item.name || '').trim().slice(0, 80);
          const time = String(item.time || '').trim();
          const timezone = String(item.timezone || '').trim();
          if (!name) {
            return res.status(400).json({ error: 'يرجى إدخال اسم لكل موعد نسخ احتياطي.' });
          }
          if (!/^([01]\d|2[0-3]):([0-5]\d)$/.test(time)) {
            return res.status(400).json({ error: `صيغة الوقت غير صالحة للموعد "${name}".` });
          }
          try {
            new Intl.DateTimeFormat('en-US', { timeZone: timezone }).format(new Date());
          } catch {
            return res.status(400).json({ error: `المنطقة الزمنية غير صالحة للموعد "${name}".` });
          }
          let id = String(item.id || `sched_${Date.now()}_${idx}`).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
          if (!id || seenIds.has(id)) {
            id = `sched_${Date.now()}_${idx}`;
          }
          seenIds.add(id);
          const continent = String(item.continent || timezone.split('/')[0] || 'Asia').trim().slice(0, 40);
          cleanedSchedules.push({
            id,
            name,
            time,
            continent,
            timezone,
            enabled: item.enabled !== false,
          });
        }

        // Preserve last_runs only for unchanged schedules so edited time/zone can run today
        const nextLastRuns: Record<string, string> = {};
        for (const s of cleanedSchedules) {
          const prev = prevMap.get(s.id);
          if (prev && prev.time === s.time && prev.timezone === s.timezone && prevLastRuns[s.id]) {
            nextLastRuns[s.id] = prevLastRuns[s.id];
          }
        }

        payload.discord_backup_schedules = JSON.stringify(cleanedSchedules);
        payload.discord_daily_backup_last_runs = JSON.stringify(nextLastRuns);
      }

      const updated = await db.updateSettings(payload, caller, { skipLog: silentLog });
      if ('discord_bot_token' in payload) {
        syncDiscordGateway(updated.discord_bot_token);
      }
      res.json({ success: true, settings: updated });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // System Backup (Strictly restricted to authenticated Super Admin)
  app.get('/api/settings/backup', async (req, res) => {
    try {
      const caller = getCaller(req);
      if (caller.role !== 'admin') {
        return res.status(403).json({ error: 'عذراً، تصدير النسخ الاحتياطية وإعدادات النظام مقتصر حصرياً على المشرف العام فقط.' });
      }
      const effectiveRole = 'admin';

      const books = await db.getBooks();
      const categories = await db.getCategories();
      const settings = await db.getSettings();
      // Fetch patrons honoring caller privileges (admin accounts are NEVER included unless caller is admin!)
      const rawPatrons = await db.getPatrons(undefined, effectiveRole);
      const patrons = rawPatrons.map(({ password_hash, ...safe }) => safe);
      const rawLoans = await db.getAllLoans();
      // If caller is not admin, filter out any loans involving an admin user
      const loans = effectiveRole === 'admin' 
        ? rawLoans 
        : rawLoans.filter((l: any) => l.user_role !== 'admin' && l.lender_role !== 'admin');
      const requests = await db.getBorrowRequests();

      const backupData = {
        app: 'Koha School Library ILS',
        version: '2.0.0',
        export_date: new Date().toISOString(),
        exported_by: caller.name || (req.query.caller_name as string) || (effectiveRole === 'admin' ? 'المشرف العام' : 'مسؤول المكتبة'),
        system_stats: {
          books_count: books.length,
          patrons_count: patrons.length,
          categories_count: categories.length,
          loans_count: loans.length,
          active_loans_count: loans.filter((l) => l.status === 'active' || l.status === 'overdue' || l.status === 'renewed').length,
          requests_count: requests.length,
        },
        settings,
        categories,
        books,
        patrons,
        users: patrons,
        loans,
        requests,
      };

      const filename = `koha-library-backup-${new Date().toISOString().split('T')[0]}.json`;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      if (req.query.download === '1' || req.query.download === 'true') {
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        db.addLog({
          action_type: 'backup_exported',
          actor_id: caller.id,
          actor_name: caller.name || 'المشرف العام',
          actor_role: 'admin',
          target_type: 'system',
          target_title: filename,
          details: {
            summary: `تم تصدير وتنزيل نسخة احتياطية كاملة للنظام (${filename}) بواسطة (${caller.name || 'المشرف العام'}) — الكتب: ${books.length}، المستعيرون: ${patrons.length}، الإعارات: ${loans.length}.`,
            extra: {
              filename,
              books_count: books.length,
              patrons_count: patrons.length,
              loans_count: loans.length,
            },
          },
        }).catch(() => {});
      }
      res.json(backupData);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Restore Database from JSON Backup (Super Admin only)
  app.post('/api/settings/restore', async (req, res) => {
    try {
      const caller = getCaller(req);
      if (caller.role !== 'admin') {
        return res.status(403).json({ error: 'عذراً، استعادة النسخ الاحتياطية مقتصرة حصرياً على المشرف العام فقط.' });
      }

      const { backupData } = req.body;
      if (!backupData) {
        return res.status(400).json({ error: 'بيانات النسخة الاحتياطية مفقودة أو غير صالحة' });
      }

      const result = await db.restoreBackup(backupData, caller);
      res.json({ success: true, message: 'تمت استعادة النسخة الاحتياطية بنجاح!', details: result });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Discord Bot Setup Endpoint: Validates token, finds/creates 'مكتبة الفيصل' category & channels
  app.post('/api/settings/discord/setup', async (req, res) => {
    try {
      const caller = getCaller(req);
      if (caller.role !== 'admin') {
        return res.status(403).json({ error: 'غير مصرح: إعدادات وتهيئة بوت ديسكورد مقتصرة حصرياً على المشرف العام.' });
      }

      const { bot_token, guild_id } = req.body;
      if (!bot_token || !bot_token.trim()) {
        return res.status(400).json({ error: 'يرجى إدخال رمز توكن البوت (Bot Token)' });
      }
      if (!guild_id || !guild_id.trim()) {
        return res.status(400).json({ error: 'يرجى إدخال معرّف السيرفر (Guild ID)' });
      }

      const cleanToken = bot_token.trim();
      const cleanGuildId = guild_id.trim();

      // Run setup: checks if category and channels already exist to prevent duplication
      const setupResult = await setupGuildChannels(cleanToken, cleanGuildId);
      if (!setupResult.success) {
        return res.status(400).json({ error: setupResult.error });
      }

      // Save credentials and all specialized channel IDs in system settings
      await db.updateSettings({
        discord_bot_token: cleanToken,
        discord_guild_id: cleanGuildId,
        discord_category_id: setupResult.category?.id || '',
        discord_channel_loans: setupResult.channels?.loans || '',
        discord_channel_requests: setupResult.channels?.requests || '',
        discord_channel_returns: setupResult.channels?.returns || '',
        discord_channel_books: setupResult.channels?.books || '',
        discord_channel_categories: setupResult.channels?.categories || '',
        discord_channel_patrons: setupResult.channels?.patrons || '',
        discord_channel_security: setupResult.channels?.security || '',
        discord_channel_system: setupResult.channels?.system || '',
        discord_channel_backups: setupResult.channels?.backups || '',
      }, caller);

      // Ensure Gateway bot stays online immediately
      syncDiscordGateway(cleanToken);

      // Log setup in audit logs
      db.addLog({
        action_type: 'settings_updated',
        actor_id: caller.id,
        actor_name: caller.name,
        actor_role: 'admin',
        target_type: 'system',
        target_title: 'Discord Bot Setup',
        details: {
          summary: `تمت تهيئة وربط بوت ديسكورد بنجاح في سيرفر ${setupResult.category?.guild_id || cleanGuildId} وتجهيز قنوات السجلات تحت تصنيف "مكتبة الفيصل".`,
          extra: {
            categoryId: setupResult.category?.id,
            channels: setupResult.channels,
            createdChannels: setupResult.createdChannels,
            existingChannels: setupResult.existingChannels
          }
        }
      }).catch(() => {});

      res.json({
        success: true,
        message: 'تم التحقق من البوت وتهيئة تصنيف "مكتبة الفيصل" وجميع قنوات السجلات بنجاح!',
        category: setupResult.category,
        channels: setupResult.channels,
        createdChannels: setupResult.createdChannels,
        existingChannels: setupResult.existingChannels,
        gateway: getDiscordGatewayStatus(),
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'حدث خطأ أثناء تهيئة بوت ديسكورد' });
    }
  });

  // Discord Bot Status Endpoint (Admin Only)
  app.get('/api/settings/discord/status', async (req, res) => {
    try {
      const caller = getCaller(req);
      if (caller.role !== 'admin') {
        return res.status(403).json({ error: 'غير مصرح: هذا الإجراء متاح حصراً للمشرف العام.' });
      }

      const settings = await db.getSettings();
      const botToken = settings.discord_bot_token || '';
      const guildId = settings.discord_guild_id || '';
      const gateway = getDiscordGatewayStatus();

      if (!botToken || !guildId) {
        return res.json({
          configured: false,
          gateway,
          message: 'بوت ديسكورد غير مهيأ بعد. يرجى إدخال التوكن ومعرف السيرفر.'
        });
      }

      const access = await validateBotAccess(botToken, guildId);
      if (access.success && !gateway.connected && gateway.state === 'disconnected') {
        syncDiscordGateway(botToken);
      }

      res.json({
        configured: access.success,
        botUser: access.botUser,
        guild: access.guild,
        gateway: getDiscordGatewayStatus(),
        channels: {
          categoryId: settings.discord_category_id,
          loans: settings.discord_channel_loans,
          requests: settings.discord_channel_requests,
          returns: settings.discord_channel_returns,
          books: settings.discord_channel_books,
          categories: settings.discord_channel_categories,
          patrons: settings.discord_channel_patrons,
          security: settings.discord_channel_security,
          system: settings.discord_channel_system,
          backups: settings.discord_channel_backups,
        },
        error: access.error,
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Discord Backup Test Dispatch: Sends JSON backup to #النسخ-الاحتياطي channel (Admin Only)
  app.post('/api/settings/backup/discord', async (req, res) => {
    try {
      const caller = getCaller(req);
      if (caller.role !== 'admin') {
        return res.status(403).json({ error: 'غير مصرح: إعدادات وعمليات ديسكورد مقتصرة حصرياً على المشرف العام.' });
      }

      const settings = await db.getSettings();
      const botToken = (req.body.bot_token || settings.discord_bot_token || '').trim();
      const backupChannelId = (settings.discord_channel_backups || '').trim();
      const webhookUrl = (req.body.webhook_url || settings.discord_webhook_url || process.env.DISCORD_WEBHOOK_URL || '').trim();

      if (!botToken && !webhookUrl) {
        return res.status(400).json({ error: 'يرجى تهيئة بوت ديسكورد أولاً أو إدخال التوكن في الإعدادات.' });
      }

      const books = await db.getBooks();
      const categories = await db.getCategories();
      const rawPatrons = await db.getPatrons(undefined, 'admin');
      const patrons = rawPatrons.map(({ password_hash, ...safe }) => safe);
      const loans = await db.getAllLoans();
      const requests = await db.getBorrowRequests();
      const recentLogs = await db.getLogs('admin', { limit: 20 });

      const backupData = {
        app: 'Koha School Library ILS',
        version: '2.0.0',
        export_date: new Date().toISOString(),
        exported_by: caller.name || 'المشرف العام',
        caller_role: caller.role,
        system_stats: {
          books_count: books.length,
          patrons_count: patrons.length,
          categories_count: categories.length,
          loans_count: loans.length,
          active_loans_count: loans.filter((l) => l.status === 'active' || l.status === 'overdue' || l.status === 'renewed').length,
          requests_count: requests.length,
        },
        settings,
        categories,
        books,
        patrons,
        loans,
        requests,
      };

      const dateStr = new Date().toISOString().split('T')[0];
      const filename = `koha-backup-${dateStr}.json`;
      const jsonContent = JSON.stringify(backupData, null, 2);

      const embed = {
        title: '📦 تقرير النسخة الاحتياطية وسجلات المكتبة المدرسية',
        description: `تم تصدير النسخة الاحتياطية بنجاح وإرسالها إلى قناة **#النسخ-الاحتياطي** عبر بوت كوها المكتبي. المنفذ: **${caller.name}**.`,
        color: 0x10b981, // Emerald green
        fields: [
          { name: '📚 إجمالي الكتب', value: `${books.length}`, inline: true },
          { name: '👥 المستعيرون المسجلون', value: `${patrons.length}`, inline: true },
          { name: '📖 الإعارات النشطة', value: `${loans.filter((l) => l.status === 'active' || l.status === 'overdue').length}`, inline: true },
          { name: '📨 طلبات الاستعارة المعلقة', value: `${requests.filter((r) => r.status === 'pending').length}`, inline: true },
          { name: '🕒 تاريخ ووقت التصدير', value: new Date().toLocaleString('ar-SA'), inline: true },
          { name: '📋 أحدث السجلات الرقابية', value: recentLogs.slice(0, 5).map((l, i) => `${i + 1}. ${l.details?.summary || l.action_type}`).join('\n') || 'لا توجد سجلات حديثة', inline: false }
        ],
        footer: {
          text: 'نظام إدارة مكتبة ثانوية الفيصل • بوت ديسكورد الرسمي',
        },
        timestamp: new Date().toISOString(),
      };

      let dispatchSuccess = false;
      let errorMsg = '';

      if (botToken && backupChannelId) {
        const botRes = await sendBotChannelMessage(
          botToken,
          backupChannelId,
          '📢 **إشعار النسخ الاحتياطي والأمان - مركز مصادر التعلم**',
          [embed],
          { filename, content: jsonContent }
        );
        dispatchSuccess = botRes.success;
        errorMsg = botRes.error || '';
      } else if (webhookUrl) {
        const webhookRes = await sendDiscordNotification(
          webhookUrl,
          '📢 **إشعار النسخ الاحتياطي والأمان - مركز مصادر التعلم**',
          [embed],
          { filename, content: jsonContent }
        );
        dispatchSuccess = webhookRes.success;
        errorMsg = webhookRes.error || '';
      } else {
        return res.status(400).json({ error: 'قناة #النسخ-الاحتياطي غير معينة. يرجى الضغط على زر تهيئة القنوات أولاً.' });
      }

      if (!dispatchSuccess) {
        return res.status(500).json({ error: errorMsg || 'فشل إرسال النسخة الاحتياطية إلى ديسكورد' });
      }

      // Log dispatch in audit logs
      db.addLog({
        action_type: 'settings_updated',
        actor_id: caller.id,
        actor_name: caller.name,
        actor_role: caller.role,
        actor_identifier: String(caller.id || ''),
        target_type: 'system',
        target_title: 'Discord Backup Dispatch',
        details: {
          summary: `تم إرسال ملف النسخة الاحتياطية وسجلات الرقابة بنجاح إلى ديسكورد بواسطة (${caller.name}).`,
          extra: { filename }
        }
      }).catch(() => {});

      res.json({ success: true, message: 'تم إرسال ملف النسخة الاحتياطية والتقرير إلى قناة #النسخ-الاحتياطي في ديسكورد بنجاح!' });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // System Integrity Health Check (Detect inconsistencies and self-heal)
  app.get('/api/system/health-check', async (req, res) => {
    try {
      const caller = getCaller(req);
      if (caller.role !== 'admin' && caller.role !== 'manager' && caller.role !== 'librarian') {
        return res.status(403).json({ error: 'غير مصرح للوصول إلى فحص النظام.' });
      }

      const books = await db.getBooks();
      const patrons = await db.getPatrons(undefined, caller.role);
      const loans = await db.getAllLoans();
      const categories = await db.getCategories();
      const dbStatus = db.getStatus();

      const issues: string[] = [];

      // Check books with missing barcodes or zero copies
      const booksWithoutBarcode = books.filter(b => !b.barcode || !b.barcode.trim());
      if (booksWithoutBarcode.length > 0) {
        issues.push(`يوجد ${booksWithoutBarcode.length} كتب مسجلة بدون رمز باركود.`);
      }

      // Check loans referencing deleted books
      const bookIds = new Set(books.map(b => b.id));
      const orphanedLoans = loans.filter(l => !bookIds.has(l.book_id));
      if (orphanedLoans.length > 0) {
        issues.push(`يوجد ${orphanedLoans.length} سجلات إعارة مرتبطة بكتب تم مسحها سابقاً.`);
      }

      // Check duplicate barcodes
      const barcodeCounts = new Map<string, number>();
      for (const b of books) {
        if (b.barcode) {
          barcodeCounts.set(b.barcode, (barcodeCounts.get(b.barcode) || 0) + 1);
        }
      }
      const duplicateBarcodes = Array.from(barcodeCounts.entries()).filter(([_, count]) => count > 1);
      if (duplicateBarcodes.length > 0) {
        issues.push(`يوجد ${duplicateBarcodes.length} رمز باركود مكرر في الفهرس.`);
      }

      const isHealthy = issues.length === 0;

      res.json({
        success: true,
        healthy: isHealthy,
        checked_at: new Date().toISOString(),
        database: {
          type: dbStatus.db_type,
          connected: dbStatus.is_connected,
          message: dbStatus.message
        },
        counts: {
          books: books.length,
          patrons: patrons.length,
          categories: categories.length,
          total_loans: loans.length,
          active_loans: loans.filter(l => l.status === 'active' || l.status === 'overdue').length
        },
        issues,
        status_text: isHealthy ? 'النظام وقاعدة البيانات في حالة سليمة ومستقرة تماماً' : 'تم اكتشاف بعض الملاحظات التي يوصى بمعالجتها'
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Auth: Get current authenticated user profile
  app.get('/api/auth/me', async (req, res) => {
    try {
      const authHeader = req.headers['authorization'] as string;
      const tokenFromHeader = (authHeader && authHeader.startsWith('Bearer '))
        ? authHeader.substring(7)
        : (req.headers['x-auth-token'] as string);
      const verifiedToken = verifySecureAuthToken(tokenFromHeader);
      if (!verifiedToken) {
        return res.status(401).json({ error: 'جلسة غير صالحة أو منتهية' });
      }
      const user = await db.getUserById(verifiedToken.userId);
      if (!user) {
        return res.status(404).json({ error: 'المستخدم غير موجود' });
      }
      const { password_hash, ...safeUser } = user;
      const [canViewTab, canViewFeed, isLimitedQuotesPanel, wf] = await Promise.all([
        db.canUserAccessQuotesTab(user),
        db.canUserViewApprovedQuotes(user),
        db.isExternalQuotesManager(user),
        db.getMagazineQuotesWorkflowConfig(),
      ]);
      res.json({
        success: true,
        user: safeUser,
        quotesAccess: {
          canViewTab,
          canViewFeed,
          isLimitedQuotesPanel,
          reviewerTitle: wf.reviewerTitle,
        },
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Auth: Dedicated Avatar Update / Removal (Available to all logged-in non-kiosk users)
  app.put('/api/auth/avatar', async (req, res) => {
    try {
      const authHeader = req.headers['authorization'] as string;
      const tokenFromHeader = (authHeader && authHeader.startsWith('Bearer '))
        ? authHeader.substring(7)
        : (req.headers['x-auth-token'] as string);
      const verifiedToken = verifySecureAuthToken(tokenFromHeader);
      if (!verifiedToken) {
        return res.status(401).json({ error: 'انتهت صلاحية الجلسة، يرجى تسجيل الدخول مجدداً لتحديث الصورة الشخصية' });
      }

      const targetId = req.body?.userId ? Number(req.body.userId) : verifiedToken.userId;
      if (!Number.isInteger(targetId) || targetId <= 0) {
        return res.status(400).json({ error: 'معرف المستخدم غير صالح' });
      }

      if (verifiedToken.userId !== targetId && verifiedToken.role !== 'admin') {
        return res.status(403).json({ error: 'غير مصرح بتغيير الصورة الشخصية لحساب مستخدم آخر' });
      }

      const user = await db.getUserById(targetId);
      if (!user) {
        return res.status(404).json({ error: 'المستخدم غير موجود' });
      }
      if (user.is_search_only || user.role === 'search_only') {
        return res.status(403).json({ error: 'حساب البحث فقط لا يدعم تعديل الصورة الشخصية' });
      }
      if (verifiedToken.userId === targetId && user.role === 'student' && !user.is_teacher) {
        const settings = await db.getSettings();
        if (settings.student_allow_avatar_change === 'false') {
          return res.status(403).json({ error: 'عذراً، تم تعطيل تغيير الصورة الشخصية للطلاب من إعدادات المكتبة.' });
        }
      }

      const avatarCheck = sanitizeAvatarInput(req.body?.avatar_url);
      if (!avatarCheck.valid) {
        return res.status(400).json({ error: avatarCheck.error || 'صورة الملف الشخصي غير صالحة' });
      }
      const persistedAvatarUrl = persistAvatarToUploadUrl(avatarCheck.value, targetId);

      const actorUser = verifiedToken.userId === targetId
        ? user
        : (await db.getUserById(verifiedToken.userId)) || user;

      const updateResult = await db.updatePatron(
        targetId,
        { avatar_url: persistedAvatarUrl },
        verifiedToken.role,
        {
          id: actorUser.id,
          name: actorUser.full_name,
          role: verifiedToken.role,
          selfService: verifiedToken.userId === targetId,
          publicBaseUrl: resolvePublicBaseUrl(req),
        }
      );
      if (!updateResult.success) {
        return res.status(400).json({ error: updateResult.error || 'تعذر حفظ الصورة الشخصية' });
      }

      const updatedUser = await db.getUserById(targetId);
      if (!updatedUser) {
        return res.status(404).json({ error: 'المستخدم غير موجود' });
      }
      const { password_hash, ...safeUser } = updatedUser;
      res.json({
        success: true,
        message: persistedAvatarUrl ? 'تم تحديث صورتك الشخصية بنجاح!' : 'تمت إزالة الصورة الشخصية بنجاح.',
        user: safeUser,
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Public Avatar File Route (so browser & Discord image previews load cleanly)
  app.get('/uploads/avatars/:filename', (req, res) => {
    try {
      const filename = String(req.params.filename || '').trim();
      if (!/^[a-zA-Z0-9._-]+$/.test(filename)) {
        return res.status(400).send('Invalid filename');
      }
      const resolved = path.resolve(AVATARS_UPLOAD_DIR, filename);
      if (!resolved.startsWith(AVATARS_UPLOAD_DIR + path.sep) || !fs.existsSync(resolved)) {
        return res.status(404).send('Not found');
      }
      const ext = path.extname(filename).toLowerCase();
      const mimeMap: Record<string, string> = {
        '.png': 'image/png',
        '.jpg': 'image/jpeg',
        '.jpeg': 'image/jpeg',
        '.webp': 'image/webp',
        '.gif': 'image/gif',
      };
      const contentType = mimeMap[ext];
      if (!contentType) {
        return res.status(404).send('Not found');
      }
      res.setHeader('Content-Type', contentType);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      res.sendFile(resolved);
    } catch {
      res.status(500).send('Error');
    }
  });

  // Public Quote Attachment Image File Route
  app.get('/uploads/quotes/:filename', (req, res) => {
    try {
      const filename = String(req.params.filename || '').trim();
      if (!/^[a-zA-Z0-9._-]+$/.test(filename)) {
        return res.status(400).send('Invalid filename');
      }
      const resolved = path.resolve(QUOTES_UPLOAD_DIR, filename);
      if (!resolved.startsWith(QUOTES_UPLOAD_DIR + path.sep) || !fs.existsSync(resolved)) {
        return res.status(404).send('Not found');
      }
      const ext = path.extname(filename).toLowerCase();
      const mimeMap: Record<string, string> = {
        '.png': 'image/png',
        '.jpg': 'image/jpeg',
        '.jpeg': 'image/jpeg',
        '.webp': 'image/webp',
        '.gif': 'image/gif',
      };
      const contentType = mimeMap[ext];
      if (!contentType) {
        return res.status(404).send('Not found');
      }
      res.setHeader('Content-Type', contentType);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      res.sendFile(resolved);
    } catch {
      res.status(500).send('Error');
    }
  });

  // Auth: Student / User Update Profile (Phone, Email, Civil ID, Avatar)
  app.put('/api/auth/profile', async (req, res) => {
    try {
      const { userId, phone, email, student_id, avatar_url } = req.body;
      if (!userId) {
        return res.status(400).json({ error: 'معرف المستخدم غير محدد' });
      }
      const targetId = Number(userId);
      const authHeader = req.headers['authorization'] as string;
      const tokenFromHeader = (authHeader && authHeader.startsWith('Bearer '))
        ? authHeader.substring(7)
        : (req.headers['x-auth-token'] as string);
      const verifiedToken = verifySecureAuthToken(tokenFromHeader);
      if (!verifiedToken) {
        return res.status(401).json({ error: 'انتهت صلاحية الجلسة، يرجى تسجيل الدخول مجدداً لتحديث البيانات' });
      }
      if (verifiedToken.userId !== targetId && verifiedToken.role !== 'admin') {
        return res.status(403).json({ error: 'غير مصرح بتعديل بيانات حساب مستخدم آخر' });
      }

      const user = await db.getUserById(targetId);
      if (!user) {
        return res.status(404).json({ error: 'المستخدم غير موجود' });
      }
      if (user.is_search_only || user.role === 'search_only') {
        return res.status(403).json({ error: 'حساب البحث فقط لا يدعم تعديل بيانات الحساب' });
      }

      const isSelfStudent = verifiedToken.userId === targetId && user.role === 'student' && !user.is_teacher;
      const currentSettings = isSelfStudent ? await db.getSettings() : null;
      if (isSelfStudent && currentSettings) {
        const wantsContactEdit =
          (phone !== undefined && String(phone).trim() !== (user.phone || '')) ||
          (email !== undefined && String(email).trim() !== (user.email || '')) ||
          (student_id !== undefined && String(student_id).trim() !== (user.student_id || ''));
        if (wantsContactEdit && (currentSettings.student_allow_profile_edit === 'false' || currentSettings.allow_student_edit_phone === 'false')) {
          return res.status(403).json({ error: 'عذراً، تعديل بيانات التواصل مقفل للطلاب حالياً من إعدادات المكتبة.' });
        }
        if (avatar_url !== undefined && currentSettings.student_allow_avatar_change === 'false') {
          return res.status(403).json({ error: 'عذراً، تم تعطيل تغيير الصورة الشخصية للطلاب من إعدادات المكتبة.' });
        }
      }

      const updatePayload: Record<string, any> = {
        phone: phone !== undefined ? String(phone).trim() : user.phone,
        email: email !== undefined ? String(email).trim() : user.email,
      };
      if (student_id !== undefined) {
        updatePayload.student_id = String(student_id).trim();
      }
      if (avatar_url !== undefined) {
        const avatarCheck = sanitizeAvatarInput(avatar_url);
        if (!avatarCheck.valid) {
          return res.status(400).json({ error: avatarCheck.error || 'صورة الملف الشخصي غير صالحة' });
        }
        updatePayload.avatar_url = persistAvatarToUploadUrl(avatarCheck.value, targetId);
      }

      const actorUser = verifiedToken.userId === targetId
        ? user
        : (await db.getUserById(verifiedToken.userId)) || user;

      const updateResult = await db.updatePatron(targetId, updatePayload, verifiedToken.role, {
        id: actorUser.id,
        name: actorUser.full_name,
        role: verifiedToken.role,
        selfService: verifiedToken.userId === targetId,
        publicBaseUrl: resolvePublicBaseUrl(req),
      });

      if (!updateResult.success) {
        return res.status(400).json({ error: updateResult.error || 'فشل تحديث البيانات' });
      }

      const updatedUser = await db.getUserById(targetId);
      if (!updatedUser) {
        return res.status(404).json({ error: 'المستخدم غير موجود' });
      }
      const { password_hash, ...safeUser } = updatedUser;
      res.json({ success: true, message: 'تم تحديث بياناتك بنجاح!', user: safeUser });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // ============================================================================
  // Al-Faisal Weekly Magazine (مجلة الفيصل الأسبوعية) — Secure PDF Upload & Stream
  // ============================================================================
  const MAGAZINES_UPLOAD_DIR = path.resolve(process.cwd(), 'uploads', 'magazines');
  fs.mkdirSync(MAGAZINES_UPLOAD_DIR, { recursive: true });
  const MAX_MAGAZINE_PDF_BYTES = 250 * 1024 * 1024; // 250 MB

  const uploadMagazinePdf = multer({
    storage: multer.diskStorage({
      destination: (_req, _file, cb) => {
        fs.mkdirSync(MAGAZINES_UPLOAD_DIR, { recursive: true });
        cb(null, MAGAZINES_UPLOAD_DIR);
      },
      filename: (_req, _file, cb) => {
        cb(null, `${crypto.randomUUID()}.pdf`);
      },
    }),
    limits: { fileSize: MAX_MAGAZINE_PDF_BYTES },
    fileFilter: (_req, file, cb) => {
      const mimeOk = file.mimetype === 'application/pdf' || file.mimetype === 'application/x-pdf';
      const extOk = file.originalname.toLowerCase().endsWith('.pdf');
      if (mimeOk || extOk) {
        cb(null, true);
      } else {
        cb(new Error('يُسمح برفع ملفات PDF فقط'));
      }
    },
  });

  const toPublicMagazine = (
    m: any,
    readSummary?: {
      read_count: number;
      account_readers_count: number;
      guest_readers_count: number;
      readers: Array<{
        user_id: number;
        full_name: string;
        role: string;
        is_teacher?: boolean;
        is_reading_group?: boolean;
        grade_section?: string;
        avatar_url?: string;
        read_at: string;
      }>;
    }
  ) => {
    const { stored_file_name, ...rest } = m || {};
    if (!readSummary) {
      return rest;
    }
    return {
      ...rest,
      read_count: readSummary.read_count ?? 0,
      account_readers_count: readSummary.account_readers_count ?? 0,
      guest_readers_count: readSummary.guest_readers_count ?? 0,
      readers: readSummary.readers ?? [],
    };
  };

  const resolveSafeMagazineFilePath = (storedFileName: string): string | null => {
    if (!storedFileName) return null;
    const baseName = path.basename(storedFileName);
    if (!baseName || baseName !== storedFileName) return null;
    const resolved = path.resolve(MAGAZINES_UPLOAD_DIR, baseName);
    if (!resolved.startsWith(MAGAZINES_UPLOAD_DIR + path.sep)) return null;
    return resolved;
  };

  const computeHijriFromGregorian = (dateStr: string): string => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return '';
    try {
      const dt = new Date(`${dateStr}T12:00:00`);
      if (Number.isNaN(dt.getTime())) return '';
      return new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura-nu-latn', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }).format(dt);
    } catch {
      return '';
    }
  };

  const verifyMagazineStaffPermission = async (req: express.Request) => {
    const authHeader = req.headers['authorization'] as string;
    const tokenFromHeader =
      authHeader && authHeader.startsWith('Bearer ')
        ? authHeader.substring(7)
        : (req.headers['x-auth-token'] as string);
    const verifiedToken = verifySecureAuthToken(tokenFromHeader);
    if (!verifiedToken) {
      return { ok: false as const, status: 401, error: 'يرجى تسجيل الدخول بحساب إداري مفوض لإدارة المجلة' };
    }
    const liveUser = await db.getUserById(verifiedToken.userId);
    if (!liveUser || liveUser.status === 'suspended') {
      return { ok: false as const, status: 403, error: 'الحساب غير نشط أو غير مصرح له' };
    }
    const allowedRoles = await db.getMagazineUploadRoles();
    if (!allowedRoles.includes(liveUser.role)) {
      return {
        ok: false as const,
        status: 403,
        error: 'عذراً، رتبتك الحالية غير مخولة برفع أو تعديل إصدارات مجلة الفيصل.',
      };
    }
    return {
      ok: true as const,
      user: liveUser,
      allowedRoles,
    };
  };

  // List magazines (Public when enabled; management scope allowed for authorized staff)
  app.get('/api/magazines', async (req, res) => {
    try {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      const enabled = await db.isMagazinesEnabled();
      const quotesEnabled = await db.isMagazineQuotesEnabled();
      const quotesRequireAuth = await db.isMagazineQuotesAuthRequired();
      const quotesPledgeConfig = await db.getMagazineQuotesPledgeConfig();
      const managerQuoteToggleVisible = await db.isMagazineQuotesManagerToggleVisible();
      const uploadRoles = await db.getMagazineUploadRoles();
      const scope = String(req.query?.scope || '');

      if (scope === 'manage') {
        const perm = await verifyMagazineStaffPermission(req);
        if (!perm.ok) {
          return res.status(perm.status).json({ error: perm.error });
        }
        const list = await db.getMagazines();
        const readMap = await db.getMagazineReadSummariesMap(list.map((m) => m.id));
        return res.json({
          enabled,
          quotesEnabled,
          quotesRequireAuth,
          quotesPledgeEnabled: quotesPledgeConfig.pledgeEnabled,
          quotesPledgeText: quotesPledgeConfig.pledgeText,
          quotesNoticeText: quotesPledgeConfig.noticeText,
          quotesNoticeVisible: quotesPledgeConfig.noticeVisible,
          managerQuoteToggleVisible,
          uploadRoles,
          magazines: list.map((m) => toPublicMagazine(m, readMap.get(m.id))),
        });
      }

      if (!enabled) {
        return res.status(403).json({
          enabled: false,
          quotesEnabled,
          quotesRequireAuth,
          quotesPledgeEnabled: quotesPledgeConfig.pledgeEnabled,
          quotesPledgeText: quotesPledgeConfig.pledgeText,
          quotesNoticeText: quotesPledgeConfig.noticeText,
          quotesNoticeVisible: quotesPledgeConfig.noticeVisible,
          error: 'قسم مجلة الفيصل الأسبوعية معطّل حالياً.',
          magazines: [],
        });
      }

      const list = await db.getMagazines();
      return res.json({
        enabled: true,
        quotesEnabled,
        quotesRequireAuth,
        quotesPledgeEnabled: quotesPledgeConfig.pledgeEnabled,
        quotesPledgeText: quotesPledgeConfig.pledgeText,
        quotesNoticeText: quotesPledgeConfig.noticeText,
        quotesNoticeVisible: quotesPledgeConfig.noticeVisible,
        magazines: list.map((m) => toPublicMagazine(m)),
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Record a unique read for a Magazine Issue (once per registered account, or once per guest visitor)
  // Counts & reader identities are only exposed in the admin/management endpoint (?scope=manage).
  app.post('/api/magazines/:id/read', async (req, res) => {
    try {
      const enabled = await db.isMagazinesEnabled();
      if (!enabled) {
        return res.status(403).json({ error: 'قسم مجلة الفيصل الأسبوعية معطّل حالياً.' });
      }
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'معرف الإصدار غير صالح' });
      }
      const issue = await db.getMagazineById(id);
      if (!issue) {
        return res.status(404).json({ error: 'لم يتم العثور على هذا الإصدار' });
      }

      const authHeader = req.headers['authorization'] as string;
      const tokenFromHeader =
        authHeader && authHeader.startsWith('Bearer ')
          ? authHeader.substring(7)
          : (req.headers['x-auth-token'] as string);
      const verifiedToken = verifySecureAuthToken(tokenFromHeader);
      const liveUser = verifiedToken ? await db.getUserById(verifiedToken.userId) : null;
      const activeUser =
        liveUser &&
        liveUser.status !== 'suspended' &&
        !liveUser.is_search_only &&
        liveUser.role !== 'search_only'
          ? liveUser
          : null;

      let visitorKey = String(req.body?.visitor_id || '').trim();
      if (!activeUser && !visitorKey) {
        const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0]?.trim();
        const ip = forwarded || req.ip || 'unknown';
        const ua = String(req.headers['user-agent'] || '');
        visitorKey = `guest-${crypto.createHash('sha256').update(`${ip}|${ua}`).digest('hex').slice(0, 24)}`;
      }

      await db.recordMagazineRead(id, {
        user: activeUser,
        visitorKey: activeUser ? null : visitorKey,
      });

      return res.json({
        success: true,
        magazine_id: id,
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'تعذر تسجيل قراءة المجلة' });
    }
  });

  // Magazine Quote Submission Rate Limiter (max 15 submissions per 15 min per IP)
  const quoteSubmitRateMap = new Map<string, { count: number; resetAt: number }>();
  const QUOTE_RATE_WINDOW_MS = 15 * 60 * 1000;
  const QUOTE_RATE_MAX = 15;

  const checkQuoteSubmitRateLimit = (req: express.Request): boolean => {
    const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0]?.trim();
    const clientKey = forwarded || req.ip || 'unknown';
    const now = Date.now();
    if (quoteSubmitRateMap.size > 5000) {
      for (const [k, v] of quoteSubmitRateMap.entries()) {
        if (v.resetAt <= now) quoteSubmitRateMap.delete(k);
      }
    }
    const entry = quoteSubmitRateMap.get(clientKey);
    if (!entry || entry.resetAt <= now) {
      quoteSubmitRateMap.set(clientKey, { count: 1, resetAt: now + QUOTE_RATE_WINDOW_MS });
      return true;
    }
    if (entry.count >= QUOTE_RATE_MAX) {
      return false;
    }
    entry.count += 1;
    return true;
  };

  const verifyQuotesStaffPermission = async (req: express.Request) => {
    const authHeader = req.headers['authorization'] as string;
    const tokenFromHeader =
      authHeader && authHeader.startsWith('Bearer ')
        ? authHeader.substring(7)
        : (req.headers['x-auth-token'] as string);
    const verifiedToken = verifySecureAuthToken(tokenFromHeader);
    if (!verifiedToken) {
      return { ok: false as const, status: 401, error: 'يرجى تسجيل الدخول بحساب إداري مفوض لعرض الاقتباسات' };
    }
    const liveUser = await db.getUserById(verifiedToken.userId);
    if (!liveUser || liveUser.status === 'suspended') {
      return { ok: false as const, status: 403, error: 'الحساب غير نشط أو غير مصرح له' };
    }
    const allowed = await db.canUserAccessQuotesTab(liveUser);
    if (!allowed) {
      return {
        ok: false as const,
        status: 403,
        error: 'عذراً، الاقتباسات محجوبة عن حسابك أو غير مصرح لك بعرضها حالياً.',
      };
    }
    return {
      ok: true as const,
      user: liveUser,
    };
  };

  // List quotes submitted by the currently authenticated user ONLY
  app.get('/api/magazines/quotes/my', async (req, res) => {
    try {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      const authHeader = req.headers['authorization'] as string;
      const tokenFromHeader =
        authHeader && authHeader.startsWith('Bearer ')
          ? authHeader.substring(7)
          : (req.headers['x-auth-token'] as string);
      const verifiedToken = verifySecureAuthToken(tokenFromHeader);
      if (!verifiedToken) {
        return res.status(401).json({ error: 'يجب تسجيل الدخول لعرض اقتباساتك', quotes: [] });
      }
      const liveUser = await db.getUserById(verifiedToken.userId);
      if (!liveUser || liveUser.status === 'suspended' || liveUser.is_search_only || liveUser.role === 'search_only') {
        return res.status(401).json({ error: 'جلسة غير صالحة لعرض الاقتباسات الشخصية', quotes: [] });
      }
      const quotes = await db.getMagazineQuotesByUser(liveUser.id);
      return res.json({ quotes });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'تعذر تحميل اقتباساتك', quotes: [] });
    }
  });

  // List approved quotes ONLY for users permitted by Super Admin (e.g. Reading Group or allowed individuals)
  app.get('/api/magazines/quotes/feed', async (req, res) => {
    try {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      const authHeader = req.headers['authorization'] as string;
      const tokenFromHeader =
        authHeader && authHeader.startsWith('Bearer ')
          ? authHeader.substring(7)
          : (req.headers['x-auth-token'] as string);
      const verifiedToken = verifySecureAuthToken(tokenFromHeader);
      if (!verifiedToken) {
        return res.json({ allowed: false, quotes: [] });
      }
      const liveUser = await db.getUserById(verifiedToken.userId);
      if (!liveUser || liveUser.status === 'suspended') {
        return res.json({ allowed: false, quotes: [] });
      }
      const allowed = await db.canUserViewApprovedQuotes(liveUser);
      if (!allowed) {
        return res.json({ allowed: false, quotes: [] });
      }
      const allPatrons = await db.getPatrons(undefined, 'admin');
      const readingGroupUserIds = new Set(
        allPatrons.filter((p) => Boolean(p.is_reading_group)).map((p) => Number(p.id))
      );
      const approvedQuotes = await db.getMagazineQuotes({ includeHidden: false });
      return res.json({
        allowed: true,
        quotes: approvedQuotes.map((q) => ({
          ...q,
          submitter_is_reading_group: q.submitted_by_user_id ? readingGroupUserIds.has(Number(q.submitted_by_user_id)) : false,
        })),
      });
    } catch (err: any) {
      res.status(500).json({ allowed: false, quotes: [], error: err.message || 'تعذر جلب الاقتباسات' });
    }
  });

  // List Magazine Quotes (Strictly governed by review, pending visibility & Super Admin rules)
  app.get('/api/magazines/quotes', async (req, res) => {
    try {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      const perm = await verifyQuotesStaffPermission(req);
      if (!perm.ok) {
        return res.status(perm.status).json({ error: perm.error, quotes: [] });
      }
      const [
        quotesEnabled,
        managerToggleVisible,
        workflow,
        canReview,
        canViewPending,
        canDelete,
        isExternalQuotesManager,
      ] = await Promise.all([
        db.isMagazineQuotesEnabled(),
        db.isMagazineQuotesManagerToggleVisible(),
        db.getMagazineQuotesWorkflowConfig(),
        db.canUserReviewQuotes(perm.user),
        db.canUserViewPendingQuotes(perm.user),
        db.canUserDeleteQuotes(perm.user),
        db.isExternalQuotesManager(perm.user),
      ]);

      const canRereviewEscalated = db.canUserRereviewEscalatedQuote(perm.user, workflow);
      const includeAllPending = canViewPending || canReview;
      const includePendingAny = includeAllPending || canRereviewEscalated;

      const [rawQuotes, allPatrons] = await Promise.all([
        db.getMagazineQuotes({
          includeHidden: true,
          includePending: includePendingAny,
          includeRejected: includeAllPending,
        }),
        db.getPatrons(undefined, 'admin'),
      ]);
      const quotes = includeAllPending
        ? rawQuotes
        : rawQuotes.filter((q) => q.status !== 'pending_review' || Boolean(q.needs_higher_review));

      const readingGroupUserIds = new Set(
        allPatrons.filter((p) => Boolean(p.is_reading_group)).map((p) => Number(p.id))
      );
      return res.json({
        quotes: quotes.map((q) => ({
          ...q,
          submitter_is_reading_group: q.submitted_by_user_id ? readingGroupUserIds.has(Number(q.submitted_by_user_id)) : false,
          can_review_item: db.canUserReviewQuoteItem(perm.user, q, workflow),
          can_return_to_review: db.canUserReturnQuoteToReview(perm.user, q),
        })),
        quotesEnabled,
        managerToggleVisible:
          perm.user.role === 'admin'
            ? managerToggleVisible
            : managerToggleVisible && !isExternalQuotesManager,
        isSuperAdmin: perm.user.role === 'admin',
        workflow,
        permissions: {
          canReview,
          canViewPending: includePendingAny,
          canDelete,
          canArchive: true,
          canRereviewEscalated,
          isExternalQuotesManager,
        },
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Submit a new Al-Faisal Magazine Quote (Public route /magazines/submit when feature enabled; stored privately for supervisors)
  app.post('/api/magazines/quotes', async (req, res) => {
    try {
      const magazinesEnabled = await db.isMagazinesEnabled();
      const quotesEnabled = await db.isMagazineQuotesEnabled();
      if (!magazinesEnabled || !quotesEnabled) {
        return res.status(403).json({
          error: 'ميزة تسجيل اقتباس لمجلة الفيصل معطّلة حالياً من قِبل الإدارة.',
        });
      }

      if (!checkQuoteSubmitRateLimit(req)) {
        return res.status(429).json({
          error: 'تم إرسال عدد كبير من الاقتباسات خلال فترة قصيرة. يرجى المحاولة بعد قليل.',
        });
      }

      const authHeader = req.headers['authorization'] as string;
      const tokenFromHeader =
        authHeader && authHeader.startsWith('Bearer ')
          ? authHeader.substring(7)
          : (req.headers['x-auth-token'] as string);
      const verifiedToken = verifySecureAuthToken(tokenFromHeader);
      const liveUser = verifiedToken ? await db.getUserById(verifiedToken.userId) : null;
      const activeUser =
        liveUser &&
        liveUser.status !== 'suspended' &&
        !liveUser.is_search_only &&
        liveUser.role !== 'search_only'
          ? liveUser
          : null;

      const requireAuth = await db.isMagazineQuotesAuthRequired();
      if (requireAuth && !activeUser) {
        return res.status(401).json({
          requireAuth: true,
          error: 'يجب إنشاء حساب أو تسجيل الدخول أولاً لإرسال اقتباس لمجلة الفيصل.',
        });
      }

      const submittedByName = String(req.body?.submitted_by_name || '').trim().replace(/\s+/g, ' ').slice(0, 120);
      const quoteText = String(req.body?.quote_text || '').trim();
      const bookTitle = String(req.body?.book_title || '').trim().slice(0, 200);
      const pageNumber = String(req.body?.page_number || '').trim().slice(0, 30);
      const classGrade = String(req.body?.class_grade || '').trim();
      const classSection = String(req.body?.class_section || '').trim();
      const quoteCategory = String(req.body?.quote_category || '').trim().slice(0, 100);

      const nameParts = submittedByName.split(/\s+/).filter(Boolean);
      if (nameParts.length < 3 || submittedByName.length < 5) {
        return res.status(400).json({ error: 'يرجى إدخال اسم الطالب الثلاثي كاملاً (ثلاثة أسماء على الأقل).' });
      }
      if (quoteText.length < 5) {
        return res.status(400).json({ error: 'يرجى كتابة نص الاقتباس (5 أحرف على الأقل).' });
      }
      if (quoteText.length > 1000) {
        return res.status(400).json({ error: 'نص الاقتباس طويل جداً (الحد الأقصى 1000 حرف).' });
      }
      if (bookTitle.length < 2) {
        return res.status(400).json({ error: 'يرجى كتابة اسم الكتاب المقتبس منه.' });
      }
      if (pageNumber.length < 1) {
        return res.status(400).json({ error: 'يرجى إدخال رقم الصفحة.' });
      }
      if (!['1', '2', '3'].includes(classGrade)) {
        return res.status(400).json({ error: 'يرجى اختيار الفصل الدراسي/الصف (من 1 إلى 3).' });
      }
      if (!['1', '2', '3', '4', '5', '6'].includes(classSection)) {
        return res.status(400).json({ error: 'يرجى اختيار الشعبة (من 1 إلى 6).' });
      }
      if (quoteCategory.length < 2) {
        return res.status(400).json({ error: 'يرجى كتابة تصنيف الاقتباس.' });
      }
      const quotesPledgeConfig = await db.getMagazineQuotesPledgeConfig();
      if (quotesPledgeConfig.pledgeEnabled && req.body?.pledge_accepted !== true) {
        return res.status(400).json({
          error: 'يجب الموافقة على التعهد بصحة ودقة المعلومات المرفقة لغوياً قبل إرسال الاقتباس.',
        });
      }

      const composedGrade = `الفصل ${classGrade} - شعبة ${classSection}`;

      let resolvedMagazineId: number | null = null;
      let resolvedIssueNumber = String(req.body?.issue_number || '').trim().slice(0, 60);
      let resolvedIssueTitle = String(req.body?.issue_title || '').trim().slice(0, 240);

      if (req.body?.magazine_id !== undefined && req.body?.magazine_id !== null && String(req.body.magazine_id).trim() !== '') {
        const magId = Number(req.body.magazine_id);
        if (!Number.isInteger(magId) || magId <= 0) {
          return res.status(400).json({ error: 'معرف إصدار المجلة المحدد غير صالح.' });
        }
        const issue = await db.getMagazineById(magId);
        if (!issue) {
          return res.status(404).json({ error: 'إصدار المجلة المحدد غير موجود.' });
        }
        resolvedMagazineId = issue.id;
        resolvedIssueNumber = issue.issue_number || resolvedIssueNumber;
        resolvedIssueTitle = issue.title || resolvedIssueTitle;
      }

      const imageCheck = sanitizeQuoteImageInput(req.body?.image_url);
      if (!imageCheck.valid) {
        return res.status(400).json({ error: imageCheck.error || 'الصورة المرفقة غير صالحة' });
      }
      const persistedImageUrl = imageCheck.value
        ? persistQuoteImageToUploadUrl(imageCheck.value, activeUser ? activeUser.id : 0)
        : '';

      const created = await db.createMagazineQuote({
        quote_text: quoteText,
        book_title: bookTitle,
        quote_source: bookTitle,
        quote_category: quoteCategory,
        magazine_id: resolvedMagazineId,
        issue_number: resolvedIssueNumber,
        issue_title: resolvedIssueTitle,
        page_number: pageNumber,
        submitted_by_name: submittedByName,
        class_grade: classGrade,
        class_section: classSection,
        submitted_by_grade: composedGrade,
        submitted_by_user_id: activeUser ? activeUser.id : null,
        submitted_by_role: activeUser ? activeUser.role : 'student',
        image_url: persistedImageUrl || undefined,
      });

      return res.status(201).json({
        success: true,
        message: 'تم إرسال اقتباسك بنجاح وهو الآن قيد المراجعة من قِبل الإدارة!',
        receipt: {
          id: created.id,
          status: created.status,
          submitted_by_name: created.submitted_by_name,
          book_title: created.book_title,
          quote_category: created.quote_category,
          page_number: created.page_number,
          class_grade: created.class_grade,
          class_section: created.class_section,
          image_url: created.image_url,
          created_at: created.created_at,
        },
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'تعذر تسجيل الاقتباس' });
    }
  });

  // Toggle quote submission feature ON/OFF (Admin always; permitted staff ONLY when visible by Super Admin)
  app.put('/api/magazines/quotes/toggle', async (req, res) => {
    try {
      const perm = await verifyQuotesStaffPermission(req);
      if (!perm.ok) {
        return res.status(perm.status).json({ error: perm.error });
      }

      if (perm.user.role !== 'admin' && perm.user.role !== 'manager' && perm.user.role !== 'librarian') {
        return res.status(403).json({
          error: 'تفعيل أو تعطيل ميزة تسجيل الاقتباسات مقصور على الكادر الإداري المصرح له فقط.',
        });
      }

      const managerVisible = await db.isMagazineQuotesManagerToggleVisible();
      if (perm.user.role !== 'admin' && !managerVisible) {
        return res.status(403).json({
          error: 'خيار تفعيل أو تعطيل ميزة تسجيل الاقتباسات مخفي حالياً.',
        });
      }

      const rawEnabled = req.body?.enabled;
      const nextVal =
        rawEnabled === true || rawEnabled === 'true'
          ? 'true'
          : rawEnabled === false || rawEnabled === 'false'
          ? 'false'
          : null;
      if (!nextVal) {
        return res.status(400).json({ error: 'قيمة التفعيل غير صالحة.' });
      }

      const actorName = perm.user.full_name || perm.user.username;
      await db.updateSettings({ magazines_quotes_enabled: nextVal }, undefined, { skipLog: true });
      await db.addLog({
        action_type: 'magazine_quote_settings_updated',
        actor_id: perm.user.id,
        actor_name: actorName,
        actor_role: perm.user.role,
        target_type: 'magazine',
        target_title: 'ميزة تسجيل اقتباس لمجلة الفيصل',
        details: {
          summary: `قام (${actorName}) بـ${nextVal === 'true' ? 'تفعيل' : 'تعطيل'} ميزة تسجيل اقتباسات مجلة الفيصل (/magazines/submit).`,
          extra: {
            magazines_quotes_enabled: nextVal,
          },
        },
      });

      return res.json({
        success: true,
        quotesEnabled: nextVal === 'true',
        message: nextVal === 'true' ? 'تم تفعيل ميزة تسجيل الاقتباس بنجاح.' : 'تم تعطيل ميزة تسجيل الاقتباس بنجاح.',
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Moderate / Review Magazine Quote status (approved / rejected / hidden)
  app.put('/api/magazines/quotes/:id', async (req, res) => {
    try {
      const perm = await verifyQuotesStaffPermission(req);
      if (!perm.ok) {
        return res.status(perm.status).json({ error: perm.error });
      }
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'معرف الاقتباس غير صالح' });
      }
      const status = String(req.body?.status || '').trim();
      if (status !== 'approved' && status !== 'rejected' && status !== 'hidden' && status !== 'pending_review') {
        return res.status(400).json({ error: 'حالة الاقتباس غير صالحة' });
      }

      const existing = await db.getMagazineQuoteById(id);
      if (!existing) {
        return res.status(404).json({ error: 'لم يتم العثور على الاقتباس المطلوب' });
      }

      const [canReview, wf] = await Promise.all([
        db.canUserReviewQuotes(perm.user),
        db.getMagazineQuotesWorkflowConfig(),
      ]);

      // Escalate / return an approved quote back to review (strictly higher ranks only)
      if (status === 'pending_review') {
        if (existing.status !== 'approved') {
          return res.status(400).json({ error: 'يمكن إرجاع الاقتباسات المعتمدة فقط إلى المراجعة.' });
        }
        if (!db.canUserReturnQuoteToReview(perm.user, existing)) {
          return res.status(403).json({
            error: 'عذراً، إرجاع اقتباس معتمد إلى المراجعة متاح فقط للرتب الأعلى من من اعتمده.',
          });
        }
        const returnReason = String(req.body?.return_reason || '').trim().slice(0, 500);
        const returned = await db.returnMagazineQuoteToReview(
          id,
          {
            id: perm.user.id,
            name: perm.user.full_name || perm.user.username,
            role: perm.user.role,
          },
          returnReason
        );
        if (!returned) {
          return res.status(404).json({ error: 'لم يتم العثور على الاقتباس المطلوب' });
        }
        return res.json({
          success: true,
          quote: {
            ...returned,
            can_review_item: db.canUserReviewQuoteItem(perm.user, returned, wf),
            can_return_to_review: db.canUserReturnQuoteToReview(perm.user, returned),
          },
          message: 'تم إرجاع الاقتباس إلى المراجعة العليا بنجاح.',
        });
      }

      const isEscalatedPending = Boolean(existing.needs_higher_review && existing.status === 'pending_review');
      const canRereviewEscalated = db.canUserRereviewEscalatedQuote(perm.user, wf);

      // Escalated quotes waiting for higher-rank review can ONLY be decided by admin or authorized manager
      if (isEscalatedPending && !canRereviewEscalated) {
        return res.status(403).json({
          error: 'هذا الاقتباس أُرجع للمراجعة العليا؛ يجب أن يراجعه المشرف العام أو مسؤول المكتبة (إن كان مسموحاً له في الإعدادات).',
        });
      }

      // Approving, rejecting, or restoring archived quotes requires per-item reviewer authority
      if (status === 'approved' || status === 'rejected') {
        if (!db.canUserReviewQuoteItem(perm.user, existing, wf)) {
          return res.status(403).json({
            error: 'عذراً، صلاحية مراجعة أو اعتماد أو رفض الاقتباسات مقصورة على المراجع المعيّن والمشرف العام فقط.',
          });
        }
      }

      // Non-reviewers (librarians) can only archive approved quotes
      if (status === 'hidden' && existing.status !== 'approved' && !canReview && !isEscalatedPending) {
        return res.status(403).json({
          error: 'يمكن لأمين المكتبة أرشفة الاقتباسات المعتمدة فقط.',
        });
      }

      const rejectionReason =
        status === 'rejected'
          ? String(req.body?.rejection_reason || '').trim().slice(0, 500)
          : '';
      const allowResubmit =
        status === 'rejected' ? Boolean(req.body?.allow_resubmit) : false;

      const archivePreset =
        status === 'hidden'
          ? String(req.body?.archive_reason_preset || '').trim().slice(0, 220)
          : '';
      const archiveNote =
        status === 'hidden' && wf.archiveAllowNote
          ? String(req.body?.archive_note || '').trim().slice(0, 400)
          : '';
      const archiveReasonFallback =
        status === 'hidden'
          ? String(req.body?.archive_reason || '').trim().slice(0, 400)
          : '';

      const updated = await db.updateMagazineQuoteStatus(id, status, {
        id: perm.user.id,
        name: perm.user.full_name || perm.user.username,
        role: perm.user.role,
        rejection_reason: rejectionReason || undefined,
        allow_resubmit: allowResubmit,
        archive_reason_preset: archivePreset || undefined,
        archive_note: archiveNote || undefined,
        archive_reason: archiveReasonFallback || undefined,
      });
      if (!updated) {
        return res.status(404).json({ error: 'لم يتم العثور على الاقتباس المطلوب' });
      }
      return res.json({
        success: true,
        quote: {
          ...updated,
          can_review_item: db.canUserReviewQuoteItem(perm.user, updated, wf),
          can_return_to_review: db.canUserReturnQuoteToReview(perm.user, updated),
        },
        message:
          status === 'hidden'
            ? 'تمت أرشفة الاقتباس وتسجيل تفاصيل الأرشفة بنجاح.'
            : status === 'rejected'
            ? 'تم رفض الاقتباس وإبلاغ الطالب بقرار المراجعة.'
            : 'تم اعتماد وإظهار الاقتباس لجميع أمناء المكتبة بنجاح.',
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Student self-service: Edit & resubmit a rejected quote (ONLY if reviewer enabled allow_resubmit)
  app.put('/api/magazines/quotes/:id/resubmit', async (req, res) => {
    try {
      const authHeader = req.headers['authorization'] as string;
      const tokenFromHeader =
        authHeader && authHeader.startsWith('Bearer ')
          ? authHeader.substring(7)
          : (req.headers['x-auth-token'] as string);
      const verifiedToken = verifySecureAuthToken(tokenFromHeader);
      if (!verifiedToken) {
        return res.status(401).json({ error: 'يجب تسجيل الدخول لتعديل الاقتباس.' });
      }
      const liveUser = await db.getUserById(verifiedToken.userId);
      if (!liveUser || liveUser.status === 'suspended' || liveUser.is_search_only || liveUser.role === 'search_only') {
        return res.status(403).json({ error: 'حسابك غير مصرح له بتعديل الاقتباسات.' });
      }

      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'معرف الاقتباس غير صالح.' });
      }

      const quoteText = String(req.body?.quote_text || '').trim();
      const bookTitle = String(req.body?.book_title || '').trim().slice(0, 200);
      const pageNumber = String(req.body?.page_number || '').trim().slice(0, 30);
      const quoteCategory = String(req.body?.quote_category || '').trim().slice(0, 100);
      const classGrade = String(req.body?.class_grade || '').trim();
      const classSection = String(req.body?.class_section || '').trim();
      const submittedByName = String(req.body?.submitted_by_name || '').trim().replace(/\s+/g, ' ').slice(0, 120);

      if (quoteText.length < 5) {
        return res.status(400).json({ error: 'يرجى كتابة نص الاقتباس (5 أحرف على الأقل).' });
      }
      if (quoteText.length > 1000) {
        return res.status(400).json({ error: 'نص الاقتباس طويل جداً (الحد الأقصى 1000 حرف).' });
      }
      if (bookTitle.length < 2) {
        return res.status(400).json({ error: 'يرجى كتابة اسم الكتاب المقتبس منه.' });
      }
      if (pageNumber.length < 1) {
        return res.status(400).json({ error: 'يرجى إدخال رقم الصفحة.' });
      }
      if (!['1', '2', '3'].includes(classGrade)) {
        return res.status(400).json({ error: 'يرجى اختيار الصف (من 1 إلى 3).' });
      }
      if (!['1', '2', '3', '4', '5', '6'].includes(classSection)) {
        return res.status(400).json({ error: 'يرجى اختيار الشعبة (من 1 إلى 6).' });
      }
      if (quoteCategory.length < 2) {
        return res.status(400).json({ error: 'يرجى كتابة تصنيف الاقتباس.' });
      }

      const result = await db.resubmitRejectedMagazineQuote(id, liveUser.id, {
        quote_text: quoteText,
        book_title: bookTitle,
        page_number: pageNumber,
        quote_category: quoteCategory,
        class_grade: classGrade,
        class_section: classSection,
        submitted_by_name: submittedByName || undefined,
      });

      if (!result.success) {
        return res.status(result.status || 400).json({ error: result.error });
      }

      return res.json({
        success: true,
        quote: result.quote,
        message: 'تم تعديل الاقتباس وإعادة إرساله للمراجعة بنجاح!',
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'تعذر تعديل وإعادة إرسال الاقتباس' });
    }
  });

  // Student self-service: Soft-delete own rejected quote (remains saved in management Rejected archive)
  app.delete('/api/magazines/quotes/:id/student', async (req, res) => {
    try {
      const authHeader = req.headers['authorization'] as string;
      const tokenFromHeader =
        authHeader && authHeader.startsWith('Bearer ')
          ? authHeader.substring(7)
          : (req.headers['x-auth-token'] as string);
      const verifiedToken = verifySecureAuthToken(tokenFromHeader);
      if (!verifiedToken) {
        return res.status(401).json({ error: 'يجب تسجيل الدخول لحذف الاقتباس.' });
      }
      const liveUser = await db.getUserById(verifiedToken.userId);
      if (!liveUser || liveUser.status === 'suspended' || liveUser.is_search_only || liveUser.role === 'search_only') {
        return res.status(403).json({ error: 'حسابك غير مصرح له بتنفيذ هذا الإجراء.' });
      }

      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'معرف الاقتباس غير صالح.' });
      }

      const result = await db.softDeleteRejectedQuoteByStudent(id, liveUser.id);
      if (!result.success) {
        return res.status(result.status || 400).json({ error: result.error });
      }

      return res.json({
        success: true,
        message: 'تم حذف الاقتباس من قائمتك، مع الاحتفاظ بنسخة منه في سجل الاقتباسات المرفوضة لدى الإدارة.',
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'تعذر حذف الاقتباس' });
    }
  });

  // Permanent Delete Magazine Quote (Strictly forbidden for librarians; admin always; manager ONLY if enabled in settings)
  app.delete('/api/magazines/quotes/:id', async (req, res) => {
    try {
      const perm = await verifyQuotesStaffPermission(req);
      if (!perm.ok) {
        return res.status(perm.status).json({ error: perm.error });
      }
      const canDelete = await db.canUserDeleteQuotes(perm.user);
      if (!canDelete) {
        return res.status(403).json({
          error: 'غير مصرح: حذف الاقتباسات نهائياً غير مسموح لصلاحية حسابك الحالية.',
        });
      }
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'معرف الاقتباس غير صالح' });
      }
      const result = await db.deleteMagazineQuote(id, {
        id: perm.user.id,
        name: perm.user.full_name || perm.user.username,
        role: perm.user.role,
      });
      if (!result.success) {
        return res.status(404).json({ error: 'لم يتم العثور على الاقتباس المطلوب' });
      }
      return res.json({ success: true, message: 'تم حذف الاقتباس نهائياً بنجاح.' });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Stream / Download magazine PDF safely
  app.get('/api/magazines/:id/pdf', async (req, res) => {
    try {
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'معرف الإصدار غير صالح' });
      }

      const enabled = await db.isMagazinesEnabled();
      const isStaffPreview = req.query?.preview === '1';
      if (!enabled) {
        if (isStaffPreview) {
          const perm = await verifyMagazineStaffPermission(req);
          if (!perm.ok) {
            return res.status(403).json({ error: 'قسم مجلة الفيصل معطّل حالياً.' });
          }
        } else {
          return res.status(403).json({ error: 'قسم مجلة الفيصل الأسبوعية معطّل حالياً ولا يمكن الوصول إلى هذا الرابط.' });
        }
      }

      const issue = await db.getMagazineById(id);
      if (!issue) {
        return res.status(404).json({ error: 'لم يتم العثور على هذا الإصدار' });
      }

      const safePath = resolveSafeMagazineFilePath(issue.stored_file_name);
      if (!safePath || !fs.existsSync(safePath)) {
        return res.status(404).json({ error: 'ملف PDF غير موجود على الخادم' });
      }

      const isDownload = req.query?.download === '1';
      const cleanName = (issue.file_name || `alfaisal-issue-${issue.issue_number || issue.id}.pdf`).replace(/[\r\n"]/g, '_');
      const fallbackAsciiName = `alfaisal-magazine-${issue.id}.pdf`;

      if (isDownload && !req.headers.range) {
        const authHeader = req.headers['authorization'] as string;
        const tokenFromHeader =
          authHeader && authHeader.startsWith('Bearer ')
            ? authHeader.substring(7)
            : (req.headers['x-auth-token'] as string);
        const verifiedDownloader = verifySecureAuthToken(tokenFromHeader);
        const downloader = verifiedDownloader ? await db.getUserById(verifiedDownloader.userId) : null;
        const downloaderName = downloader?.full_name || 'زائر / قارئ المجلة';
        const downloaderRole = downloader?.role || 'system';
        db.addLog({
          action_type: 'magazine_downloaded',
          actor_id: downloader?.id,
          actor_name: downloaderName,
          actor_role: downloaderRole,
          target_type: 'magazine',
          target_id: issue.id,
          target_title: issue.title,
          details: {
            summary: `تم تحميل ملف PDF لإصدار مجلة الفيصل "${issue.title}" (الإصدار ${issue.issue_number}) بواسطة (${downloaderName}).`,
            extra: {
              issue_number: issue.issue_number,
              issue_date: issue.issue_date,
              file_name: cleanName,
              is_staff_preview: isStaffPreview,
            },
          },
        }).catch(() => {});
      }

      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, max-age=300');
      res.setHeader(
        'Content-Disposition',
        `${isDownload ? 'attachment' : 'inline'}; filename="${fallbackAsciiName}"; filename*=UTF-8''${encodeURIComponent(cleanName)}`
      );

      const stream = fs.createReadStream(safePath);
      stream.on('error', () => {
        if (!res.headersSent) {
          res.status(500).json({ error: 'تعذر قراءة ملف المجلة' });
        }
      });
      stream.pipe(res);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Upload a new Magazine PDF issue (Authorized staff roles selected by Super Admin)
  app.post('/api/magazines', async (req, res) => {
    try {
      const perm = await verifyMagazineStaffPermission(req);
      if (!perm.ok) {
        return res.status(perm.status).json({ error: perm.error });
      }

      uploadMagazinePdf.single('pdf')(req, res, async (uploadErr: any) => {
        const uploadedPath = req.file?.path;
        const cleanupUploadedFile = () => {
          if (uploadedPath) {
            fs.promises.unlink(uploadedPath).catch(() => {});
          }
        };

        if (uploadErr) {
          cleanupUploadedFile();
          const msg =
            uploadErr.code === 'LIMIT_FILE_SIZE'
              ? 'حجم ملف PDF يتجاوز الحد الأقصى المسموح به (250 ميجابايت).'
              : uploadErr.message || 'تعذر رفع ملف PDF';
          return res.status(400).json({ error: msg });
        }

        try {
          const file = req.file;
          if (!file || !file.path || file.size < 5) {
            cleanupUploadedFile();
            return res.status(400).json({ error: 'يرجى إرفاق ملف PDF صالح للمجلة.' });
          }

          // Strict PDF magic bytes verification (%PDF-)
          const fh = await fs.promises.open(file.path, 'r');
          const magicBuf = Buffer.alloc(5);
          try {
            await fh.read(magicBuf, 0, 5, 0);
          } finally {
            await fh.close();
          }
          if (magicBuf.toString('ascii') !== '%PDF-') {
            cleanupUploadedFile();
            return res.status(400).json({ error: 'الملف المرفق ليس بصيغة PDF حقيقية صالحة.' });
          }

          const title = String(req.body?.title || '').trim();
          const issueNumber = String(req.body?.issue_number || '').trim();
          const issueDate = String(req.body?.issue_date || '').trim();
          let hijriDate = String(req.body?.hijri_date || '').trim();
          const topic = String(req.body?.topic || '').trim();
          const summary = String(req.body?.summary || '').trim();
          const isFeatured = req.body?.is_featured === 'true' || req.body?.is_featured === true || req.body?.is_featured === '1';

          if (!title) {
            cleanupUploadedFile();
            return res.status(400).json({ error: 'يرجى إدخال عنوان إصدار المجلة.' });
          }
          if (!issueNumber) {
            cleanupUploadedFile();
            return res.status(400).json({ error: 'يرجى إدخال رقم الإصدار.' });
          }
          if (!/^\d{4}-\d{2}-\d{2}$/.test(issueDate)) {
            cleanupUploadedFile();
            return res.status(400).json({ error: 'يرجى تحديد تاريخ الإصدار بصيغة صحيحة (YYYY-MM-DD).' });
          }
          if (!hijriDate) {
            hijriDate = computeHijriFromGregorian(issueDate);
          }

          let decodedOriginalName = file.originalname || `issue-${issueNumber}.pdf`;
          try {
            // Handle UTF-8 filename encoding from multipart headers cleanly
            const maybeUtf8 = Buffer.from(decodedOriginalName, 'latin1').toString('utf8');
            if (/[\u0600-\u06FF]/.test(maybeUtf8)) {
              decodedOriginalName = maybeUtf8;
            }
          } catch {}
          decodedOriginalName = decodedOriginalName.replace(/[\\/:*?"<>|\r\n]/g, '_').slice(0, 180);
          if (!decodedOriginalName.toLowerCase().endsWith('.pdf')) {
            decodedOriginalName += '.pdf';
          }

          const storedFileName = path.basename(file.path);

          try {
            const created = await db.createMagazine(
              {
                title: title.slice(0, 240),
                issue_number: issueNumber.slice(0, 60),
                issue_date: issueDate,
                hijri_date: hijriDate.slice(0, 80),
                topic: topic.slice(0, 150),
                summary: summary.slice(0, 2000),
                file_name: decodedOriginalName,
                stored_file_name: storedFileName,
                file_size: file.size,
                is_featured: isFeatured,
              },
              {
                id: perm.user.id,
                name: perm.user.full_name || perm.user.username,
                role: perm.user.role,
              }
            );

            return res.status(201).json({
              success: true,
              message: 'تم رفع إصدار مجلة الفيصل ونشر بياناته بنجاح!',
              magazine: toPublicMagazine(created),
            });
          } catch (dbErr) {
            cleanupUploadedFile();
            throw dbErr;
          }
        } catch (err: any) {
          cleanupUploadedFile();
          res.status(500).json({ error: err.message || 'حدث خطأ أثناء رفع الإصدار' });
        }
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message || 'حدث خطأ أثناء رفع الإصدار' });
    }
  });

  // Update Magazine Issue Metadata
  app.put('/api/magazines/:id', async (req, res) => {
    try {
      const perm = await verifyMagazineStaffPermission(req);
      if (!perm.ok) {
        return res.status(perm.status).json({ error: perm.error });
      }

      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'معرف الإصدار غير صالح' });
      }

      const updates: Record<string, any> = {};
      if (req.body?.title !== undefined) {
        const title = String(req.body.title).trim();
        if (!title) return res.status(400).json({ error: 'عنوان الإصدار مطلوب' });
        updates.title = title.slice(0, 240);
      }
      if (req.body?.issue_number !== undefined) {
        const num = String(req.body.issue_number).trim();
        if (!num) return res.status(400).json({ error: 'رقم الإصدار مطلوب' });
        updates.issue_number = num.slice(0, 60);
      }
      if (req.body?.issue_date !== undefined) {
        const dt = String(req.body.issue_date).trim();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dt)) {
          return res.status(400).json({ error: 'صيغة تاريخ الإصدار غير صحيحة' });
        }
        updates.issue_date = dt;
      }
      if (req.body?.hijri_date !== undefined) {
        const h = String(req.body.hijri_date).trim().slice(0, 80);
        updates.hijri_date = h || (updates.issue_date ? computeHijriFromGregorian(updates.issue_date) : '');
      } else if (updates.issue_date) {
        updates.hijri_date = computeHijriFromGregorian(updates.issue_date);
      }
      if (req.body?.topic !== undefined) updates.topic = String(req.body.topic).trim().slice(0, 150);
      if (req.body?.summary !== undefined) updates.summary = String(req.body.summary).trim().slice(0, 2000);
      if (req.body?.is_featured !== undefined) updates.is_featured = Boolean(req.body.is_featured);

      const updated = await db.updateMagazine(id, updates, {
        id: perm.user.id,
        name: perm.user.full_name || perm.user.username,
        role: perm.user.role,
      });

      if (!updated) {
        return res.status(404).json({ error: 'لم يتم العثور على الإصدار المطلوب' });
      }

      res.json({
        success: true,
        message: 'تم تحديث بيانات الإصدار بنجاح!',
        magazine: toPublicMagazine(updated),
      });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // Delete Magazine Issue & Stored PDF
  app.delete('/api/magazines/:id', async (req, res) => {
    try {
      const perm = await verifyMagazineStaffPermission(req);
      if (!perm.ok) {
        return res.status(perm.status).json({ error: perm.error });
      }

      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: 'معرف الإصدار غير صالح' });
      }

      const result = await db.deleteMagazine(id, {
        id: perm.user.id,
        name: perm.user.full_name || perm.user.username,
        role: perm.user.role,
      });

      if (!result.success || !result.deleted) {
        return res.status(404).json({ error: 'لم يتم العثور على الإصدار المطلوب' });
      }

      const safePath = resolveSafeMagazineFilePath(result.deleted.stored_file_name);
      if (safePath && fs.existsSync(safePath)) {
        fs.promises.unlink(safePath).catch(() => {});
      }

      res.json({ success: true, message: 'تم حذف الإصدار وملفه بنجاح.' });
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  });

  // JSON 404 for unknown API endpoints
  app.all('/api/*', (_req, res) => {
    res.status(404).json({ error: 'نقطة الاتصال المطلوبة غير موجودة' });
  });

  // Search Engine Robots Policy (Index public catalog & magazine, block admin & private endpoints)
  app.get('/robots.txt', (req, res) => {
    const baseUrl = resolvePublicBaseUrl(req);
    const sitemapUrl = baseUrl ? `${baseUrl}/sitemap.xml` : '/sitemap.xml';
    res.type('text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(
      [
        'User-agent: *',
        'Allow: /',
        'Allow: /magazines',
        'Allow: /magazines/submit',
        'Disallow: /api/',
        'Disallow: /uploads/',
        'Disallow: /admin',
        'Disallow: /supervisor',
        '',
        `Sitemap: ${sitemapUrl}`,
        '',
      ].join('\n')
    );
  });

  // Dynamic XML Sitemap reflecting live Magazine & Quote availability
  app.get('/sitemap.xml', async (req, res) => {
    try {
      const baseUrl = resolvePublicBaseUrl(req) || `${req.protocol || 'https'}://${req.get('host') || 'localhost'}`;
      const settings = await db.getSettings();
      const today = new Date().toISOString().slice(0, 10);
      const urls: Array<{ loc: string; changefreq: string; priority: string }> = [
        { loc: `${baseUrl}/`, changefreq: 'daily', priority: '1.0' },
      ];
      if (settings.magazines_enabled !== 'false') {
        urls.push({ loc: `${baseUrl}/magazines`, changefreq: 'weekly', priority: '0.9' });
        if (settings.magazines_quotes_enabled !== 'false') {
          urls.push({ loc: `${baseUrl}/magazines/submit`, changefreq: 'monthly', priority: '0.6' });
        }
      }

      const xmlEntries = urls
        .map(
          (entry) =>
            `  <url>\n    <loc>${escapeXmlValue(entry.loc)}</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>${entry.changefreq}</changefreq>\n    <priority>${entry.priority}</priority>\n  </url>`
        )
        .join('\n');

      const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${xmlEntries}\n</urlset>\n`;
      res.setHeader('Content-Type', 'application/xml; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=1800');
      res.send(xml);
    } catch {
      res.status(500).type('text/plain').send('Unable to generate sitemap');
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  // Global Express Error Handler (prevents stack trace disclosure on invalid JSON or server faults)
  app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    if (res.headersSent) return;
    if (err instanceof SyntaxError && 'body' in err) {
      return res.status(400).json({ error: 'تنسيق البيانات المرسلة غير صالح' });
    }
    if (err?.type === 'entity.too.large') {
      return res.status(413).json({ error: 'حجم البيانات المرسلة يتجاوز الحد المسموح' });
    }
    console.error('[SERVER_ERROR]', err?.message || err);
    res.status(err?.status || 500).json({ error: 'حدث خطأ غير متوقع في الخادم' });
  });

  app.listen(PORT, '0.0.0.0', async () => {
    console.log(`[SERVER] School Library Server running on port ${PORT}`);

    // Connect Discord Bot Gateway immediately on boot if token is saved (keeps bot Always Online)
    try {
      const bootSettings = await db.getSettings();
      if (bootSettings?.discord_bot_token) {
        syncDiscordGateway(bootSettings.discord_bot_token);
      }
    } catch (err: any) {
      console.warn('[DISCORD_GATEWAY] Boot sync skipped:', err?.message);
    }

    // Automated Multi-Timezone Daily Backup Scheduler (Checks every minute across custom schedules)
    const getZonedDateTimeParts = (timeZone: string, date = new Date()) => {
      const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
      }).formatToParts(date);
      const getPart = (type: string) => parts.find((p) => p.type === type)?.value || '';
      const dateStr = `${getPart('year')}-${getPart('month')}-${getPart('day')}`;
      const hourNum = Number.parseInt(getPart('hour'), 10) % 24;
      const minuteNum = Number.parseInt(getPart('minute'), 10) % 60;
      const hour = Number.isInteger(hourNum) ? hourNum : 0;
      const minute = Number.isInteger(minuteNum) ? minuteNum : 0;
      return {
        dateStr,
        hour,
        minute,
        totalMinutes: hour * 60 + minute,
        formatted: `${dateStr} ${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
      };
    };

    let isBackupDispatchRunning = false;
    const dispatchedRunKeys = new Set<string>();

    const dispatchBackupForSchedule = async (
      settings: Record<string, string>,
      botToken: string,
      backupChannelId: string,
      webhookUrl: string,
      schedule: { id: string; name: string; time: string; timezone: string },
      zonedNow: { dateStr: string; formatted: string }
    ): Promise<boolean> => {
      console.log(
        `[BACKUP] Starting scheduled Discord backup "${schedule.name}" (${zonedNow.formatted} ${schedule.timezone})...`
      );
      const books = await db.getBooks();
      const categories = await db.getCategories();
      const rawPatrons = await db.getPatrons(undefined, 'admin');
      const patrons = rawPatrons.map(({ password_hash, ...safe }) => safe);
      const loans = await db.getAllLoans();
      const requests = await db.getBorrowRequests();
      const recentLogs = await db.getLogs('admin', { limit: 15 });

      const backupData = {
        app: 'Koha School Library ILS',
        version: '2.0.0',
        export_date: new Date().toISOString(),
        schedule_name: schedule.name,
        schedule_time: schedule.time,
        schedule_timezone: schedule.timezone,
        schedule_local_date: zonedNow.dateStr,
        exported_by: `النظام (النسخ التلقائي: ${schedule.name})`,
        system_stats: {
          books_count: books.length,
          patrons_count: patrons.length,
          categories_count: categories.length,
          loans_count: loans.length,
          active_loans_count: loans.filter((l) => l.status === 'active' || l.status === 'overdue' || l.status === 'renewed').length,
          requests_count: requests.length,
        },
        settings,
        categories,
        books,
        patrons,
        loans,
        requests,
      };

      const filename = `koha-daily-backup-${zonedNow.dateStr}.json`;
      const jsonContent = JSON.stringify(backupData, null, 2);
      const localTimeDisplay = new Date().toLocaleString('ar-SA', { timeZone: schedule.timezone });

      const embed = {
        title: `🕒 النسخة الاحتياطية التلقائية — ${schedule.name}`,
        description: `تم تصدير وحفظ النسخة الاحتياطية بنجاح وفق الموعد المجدول (${schedule.time} • ${schedule.timezone}).`,
        color: 0x3b82f6,
        fields: [
          { name: '🏷️ اسم الموعد', value: schedule.name, inline: true },
          { name: '🌍 المنطقة الزمنية', value: schedule.timezone, inline: true },
          { name: '⏰ التوقيت المحلي للمنطقة', value: localTimeDisplay, inline: true },
          { name: '📚 عدد الكتب', value: `${books.length}`, inline: true },
          { name: '👥 عدد المستعيرين', value: `${patrons.length}`, inline: true },
          {
            name: '📖 الإعارات النشطة',
            value: `${loans.filter((l) => l.status === 'active' || l.status === 'overdue').length}`,
            inline: true,
          },
          {
            name: '📋 أحدث الحركات المسجلة',
            value:
              recentLogs
                .slice(0, 4)
                .map((l, i) => `${i + 1}. ${l.details?.summary || l.action_type}`)
                .join('\n') || 'لا توجد حركات',
            inline: false,
          },
        ],
        footer: { text: `النسخ الاحتياطي التلقائي المجدول (${schedule.timezone}) • بوت ديسكورد` },
        timestamp: new Date().toISOString(),
      };

      if (botToken && backupChannelId) {
        const res = await sendBotChannelMessage(
          botToken,
          backupChannelId,
          `🔄 **النسخة الاحتياطية التلقائية: ${schedule.name}**`,
          [embed],
          { filename, content: jsonContent }
        );
        return res.success;
      }
      if (webhookUrl) {
        const res = await sendDiscordNotification(
          webhookUrl,
          `🔄 **النسخة الاحتياطية التلقائية: ${schedule.name}**`,
          [embed],
          { filename, content: jsonContent }
        );
        return Boolean(res?.success);
      }
      return false;
    };

    const runAutoDiscordBackup = async () => {
      if (isBackupDispatchRunning) return;
      isBackupDispatchRunning = true;
      try {
        const settings = await db.getSettings();
        const webhookUrl = (settings.discord_webhook_url || process.env.DISCORD_WEBHOOK_URL || '').trim();
        const isEnabled = settings.discord_daily_backup_enabled === 'true';
        if (!isEnabled) return;

        const botToken = (settings.discord_bot_token || '').trim();
        const backupChannelId = (settings.discord_channel_backups || '').trim();
        if (!((botToken && backupChannelId) || webhookUrl)) return;

        let schedules: Array<{ id: string; name: string; time: string; timezone: string; enabled: boolean }> = [];
        let hasCustomConfig = false;
        if (settings.discord_backup_schedules && settings.discord_backup_schedules.trim()) {
          try {
            const parsed = JSON.parse(settings.discord_backup_schedules);
            if (Array.isArray(parsed)) {
              hasCustomConfig = parsed.length > 0;
              schedules = parsed.filter((s: any) => s && s.enabled !== false);
            }
          } catch {}
        }

        // Legacy fallback only when no custom schedules array has been created yet
        if (!hasCustomConfig && settings.discord_backup_schedules === undefined) {
          const parsedHour = Number.parseInt(String(settings.discord_daily_backup_hour ?? '3').trim(), 10);
          const targetHour = Number.isInteger(parsedHour) && parsedHour >= 0 && parsedHour <= 23 ? parsedHour : 3;
          schedules = [
            {
              id: 'legacy_riyadh',
              name: 'النسخة اليومية (الرياض)',
              time: `${String(targetHour).padStart(2, '0')}:00`,
              timezone: 'Asia/Riyadh',
              enabled: true,
            },
          ];
        }

        if (schedules.length === 0) return;

        let lastRuns: Record<string, string> = {};
        try {
          lastRuns = JSON.parse(settings.discord_daily_backup_last_runs || '{}') || {};
        } catch {
          lastRuns = {};
        }

        let runsUpdated = false;
        for (const sched of schedules) {
          const timeMatch = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(sched.time || '').trim());
          if (!timeMatch) continue;
          const targetTotalMinutes = Number(timeMatch[1]) * 60 + Number(timeMatch[2]);

          let zonedNow;
          try {
            zonedNow = getZonedDateTimeParts(sched.timezone);
          } catch {
            continue;
          }

          const diffMinutes = zonedNow.totalMinutes - targetTotalMinutes;
          if (diffMinutes < 0 || diffMinutes > 2) continue;

          const runKey = `${sched.id}:${zonedNow.dateStr}`;
          if (dispatchedRunKeys.has(runKey) || lastRuns[sched.id] === zonedNow.dateStr) {
            continue;
          }

          dispatchedRunKeys.add(runKey);
          const ok = await dispatchBackupForSchedule(
            settings,
            botToken,
            backupChannelId,
            webhookUrl,
            sched,
            zonedNow
          );

          if (ok) {
            lastRuns[sched.id] = zonedNow.dateStr;
            runsUpdated = true;
            console.log(`[BACKUP] Dispatched "${sched.name}" (${zonedNow.formatted} ${sched.timezone}).`);
          } else {
            dispatchedRunKeys.delete(runKey);
            console.warn(`[BACKUP] Dispatch warning for "${sched.name}"; will retry on next tick.`);
          }
        }

        if (runsUpdated) {
          await db.updateSettings(
            { discord_daily_backup_last_runs: JSON.stringify(lastRuns) },
            undefined,
            { skipLog: true }
          );
        }
      } catch (err: any) {
        console.error('[BACKUP] Error running scheduled Discord backup:', err.message);
      } finally {
        isBackupDispatchRunning = false;
      }
    };

    // Check 15 seconds after server boot, then every minute across all scheduled timezones
    setTimeout(runAutoDiscordBackup, 15 * 1000);
    setInterval(runAutoDiscordBackup, 60 * 1000);
  });
}

startServer();
