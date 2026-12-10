/**
 * Client-side utilities for validating, resizing (preserving aspect ratio),
 * and safely rendering optional images attached to magazine quotes.
 */

const SAFE_DATA_IMAGE_REGEX = /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i;
const MAX_QUOTE_IMAGE_DATA_URL_LENGTH = 2_400_000;
const MAX_RAW_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

export function isSafeQuoteImageUrl(url?: string | null): boolean {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > MAX_QUOTE_IMAGE_DATA_URL_LENGTH) return false;
  if (SAFE_DATA_IMAGE_REGEX.test(trimmed)) return true;
  if (trimmed.startsWith('/uploads/quotes/') || trimmed.startsWith('/assets/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

/**
 * Validates an image File and resizes it proportionally up to 1280px max edge
 * while stripping EXIF metadata and keeping payload compact.
 */
export async function processQuoteImageFile(file: File): Promise<string> {
  if (!file) {
    throw new Error('لم يتم اختيار أي ملف صورة.');
  }

  const mime = (file.type || '').toLowerCase();
  if (mime && (!mime.startsWith('image/') || mime.includes('svg'))) {
    throw new Error('صيغة الصورة غير مدعومة. يرجى اختيار صورة بصيغة PNG أو JPG أو WebP أو GIF.');
  }

  if (file.size > MAX_RAW_FILE_BYTES) {
    throw new Error('حجم الصورة كبير جداً. الحد الأقصى المسموح به هو 10 ميجابايت.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('تعذر قراءة ملف الصورة. تأكد من سلامة الملف.'));
      image.src = objectUrl;
    });

    const srcW = img.naturalWidth || img.width;
    const srcH = img.naturalHeight || img.height;
    if (!srcW || !srcH) {
      throw new Error('أبعاد الصورة غير صالحة.');
    }

    const maxEdge = 1280;
    const scale = Math.min(1, maxEdge / Math.max(srcW, srcH));
    const targetW = Math.max(1, Math.round(srcW * scale));
    const targetH = Math.max(1, Math.round(srcH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('متصفحك لا يدعم معالجة الصور.');
    }

    ctx.clearRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);

    let result = canvas.toDataURL('image/webp', 0.85);
    if (!result.startsWith('data:image/webp')) {
      result = canvas.toDataURL('image/jpeg', 0.85);
    }

    if (result.length > MAX_QUOTE_IMAGE_DATA_URL_LENGTH) {
      result = canvas.toDataURL('image/jpeg', 0.72);
    }

    if (!isSafeQuoteImageUrl(result)) {
      throw new Error('حجم الصورة بعد الضغط لا يزال أكبر من الحد المسموح به.');
    }

    return result;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
