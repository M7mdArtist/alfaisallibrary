/**
 * Client-side utilities for validating, resizing, and safely rendering user profile avatars.
 */

const SAFE_DATA_IMAGE_REGEX = /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i;
const MAX_AVATAR_DATA_URL_LENGTH = 450_000;
const MAX_RAW_FILE_BYTES = 8 * 1024 * 1024; // 8 MB

export function isSafeAvatarUrl(url?: string | null): boolean {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > MAX_AVATAR_DATA_URL_LENGTH) return false;
  if (SAFE_DATA_IMAGE_REGEX.test(trimmed)) return true;
  if (trimmed.startsWith('/uploads/') || trimmed.startsWith('/assets/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

/**
 * Validates a chosen File object and center-crops/resizes it to a compact 256x256 square data URL
 * (strips EXIF metadata and guarantees small storage size).
 */
export async function processAvatarFile(file: File): Promise<string> {
  if (!file) {
    throw new Error('لم يتم اختيار أي ملف صورة.');
  }

  const allowedTypes = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif'];
  if (!allowedTypes.includes(file.type.toLowerCase())) {
    throw new Error('صيغة الصورة غير مدعومة. يرجى اختيار صورة بصيغة PNG أو JPG أو WebP.');
  }

  if (file.size > MAX_RAW_FILE_BYTES) {
    throw new Error('حجم الصورة كبير جداً. الحد الأقصى المسموح به هو 8 ميجابايت.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('تعذر قراءة ملف الصورة. تأكد من سلامة الصورة.'));
      image.src = objectUrl;
    });

    const targetSize = 256;
    const canvas = document.createElement('canvas');
    canvas.width = targetSize;
    canvas.height = targetSize;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('متصفحك لا يدعم معالجة الصور.');
    }

    // Center-crop to square
    const srcW = img.naturalWidth || img.width;
    const srcH = img.naturalHeight || img.height;
    if (!srcW || !srcH) {
      throw new Error('أبعاد الصورة غير صالحة.');
    }
    const minSide = Math.min(srcW, srcH);
    const sx = Math.floor((srcW - minSide) / 2);
    const sy = Math.floor((srcH - minSide) / 2);

    ctx.clearRect(0, 0, targetSize, targetSize);
    ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, targetSize, targetSize);

    // Prefer WebP for crisp small payload, fallback to JPEG
    let result = canvas.toDataURL('image/webp', 0.86);
    if (!result.startsWith('data:image/webp')) {
      result = canvas.toDataURL('image/jpeg', 0.86);
    }

    if (result.length > MAX_AVATAR_DATA_URL_LENGTH) {
      result = canvas.toDataURL('image/jpeg', 0.72);
    }

    if (!isSafeAvatarUrl(result)) {
      throw new Error('تعذر تحويل الصورة إلى صيغة آمنة.');
    }

    return result;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
