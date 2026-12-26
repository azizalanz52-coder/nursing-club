import { onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword } from 'firebase/auth';
import { getDownloadURL, ref, uploadBytes, uploadBytesResumable } from 'firebase/storage';
import { auth, storage } from './firebase';

export const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;
export const MAX_IMAGE_UPLOAD_BYTES = 8 * 1024 * 1024;
export const MAX_VIDEO_UPLOAD_BYTES = 8 * 1024 * 1024;

/**
 * معرض الأنشطة (discover-events).
 * كل صورة حدها 8 ميغابايت، والصور تجتمع تحت اسم فعالية واحدة بحد 50 صورة.
 * سقف 20 ميغابايت غير مستخدم لأن قاعدة التخزين تقف عند 8 ميغابايت.
 */
export const DISCOVER_GALLERY_FOLDER = 'discover-events';
export const DISCOVER_GALLERY_MEMBER_MAX_BYTES = 20 * 1024 * 1024;
export const DISCOVER_GALLERY_MAX_PHOTOS = 50;
const FIRESTORE_SAFE_BYTES = 450 * 1024;

function isVideoFile(file: File) {
  return file.type.startsWith('video/') || /\.(mp4|mov|webm|m4v)$/i.test(file.name);
}

function isImageFile(file: File) {
  return file.type.startsWith('image/') || /\.(jpe?g|png|webp|gif|heic|heif)$/i.test(file.name);
}

function isPdfFile(file: File) {
  return file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
}

function uploadTimeoutMs(file: File) {
  const megaBytes = Math.max(0.2, file.size / (1024 * 1024));
  if (isVideoFile(file) || isPdfFile(file)) return Math.min(90000, 20000 + megaBytes * 12000);
  return Math.min(35000, 12000 + megaBytes * 8000);
}

export function isOverUploadLimit(file: File) {
  return file.size > MAX_UPLOAD_BYTES;
}

export function isOverMediaUploadLimit(file: File) {
  return isVideoFile(file) ? file.size > MAX_VIDEO_UPLOAD_BYTES : file.size > MAX_IMAGE_UPLOAD_BYTES;
}

export function uploadLimitMessage() {
  return 'حجم الملف أكبر من 8 ميغابايت. صغّر الملف ثم أعد المحاولة.';
}

export function mediaUploadLimitMessage(file?: File) {
  if (file && isVideoFile(file)) {
    return 'المقطع أكبر من 8 ميغابايت. صغّره ثم أعد المحاولة، أو فعّل التخزين السحابي لرفع مقاطع أكبر.';
  }
  return 'الصورة أكبر من 8 ميغابايت. صغّرها ثم أعد المحاولة.';
}

export function assertUploadSize(file: File) {
  if (isOverUploadLimit(file)) {
    throw new Error(uploadLimitMessage());
  }
}

export function filterFilesWithinLimit(files: File[]) {
  const accepted: File[] = [];
  const rejected: File[] = [];
  for (const file of files) {
    if (isOverUploadLimit(file)) rejected.push(file);
    else accepted.push(file);
  }
  return { accepted, rejected };
}

export function uploadingLabel(isUploading: boolean, progress: number, idleText: string) {
  if (!isUploading) return idleText;
  if (progress <= 0) return 'جاري بدء الرفع...';
  if (progress < 18) return `جاري تجهيز الملف... ${progress}%`;
  if (progress >= 95) return `جاري حفظ السجل... ${progress}%`;
  return `جاري رفع الملف... ${progress}%`;
}

const STORAGE_PLAN_MESSAGE =
  'التخزين السحابي مقفل في Firebase حتى تُرقّى الخطة. من الكونسول اضغط Upgrade project واختر Blaze، ثم ادخل Storage واضغط Get started. التكلفة للنادي شبه صفر، وبعدها الرفع يشتغل.';

function storageErrorMessage(error: unknown) {
  const code = typeof error === 'object' && error && 'code' in error ? String((error as { code?: string }).code) : '';
  const message = error instanceof Error ? error.message : String(error || '');
  let extra = '';
  try {
    extra = JSON.stringify(error ?? {});
  } catch {
    extra = '';
  }
  const hay = `${code} ${message} ${extra}`.toLowerCase();
  if (
    hay.includes('billing') ||
    hay.includes('upgrade') ||
    hay.includes('pricing') ||
    hay.includes('blaze') ||
    hay.includes('pay-as-you-go') ||
    hay.includes('bucket') ||
    hay.includes('404') ||
    (hay.includes('unknown') && (hay.includes('server') || hay.includes('storage')))
  ) {
    return STORAGE_PLAN_MESSAGE;
  }
  if (code.includes('unauthorized') || message.includes('unauthorized')) {
    return 'صلاحية الرفع مرفوضة. سجّل الدخول مرة أخرى ثم أعد المحاولة.';
  }
  if (code.includes('unauthenticated') || message.includes('unauthenticated')) {
    return 'سجّل الدخول ثم أعد رفع الملف.';
  }
  if (code.includes('retry-limit') || code.includes('network') || message.includes('network')) {
    return 'ضعف في الاتصال أثناء الرفع. أعد المحاولة.';
  }
  if (
    code.includes('canceled') ||
    message.toLowerCase().includes('canceled') ||
    message.toLowerCase().includes('cancelled') ||
    message.includes('STORAGE_TIMEOUT') ||
    message.includes('FILE_READ_TIMEOUT')
  ) {
    return 'الرفع تأخر أو انقطع الاتصال. أعد المحاولة على واي فاي، أو اختر صورة أصغر.';
  }
  return message || 'تعذر رفع الملف. حاول مرة أخرى.';
}

function safeExtension(file: File) {
  const fromName = file.name.toLowerCase().match(/\.(jpe?g|png|gif|webp|heic|heif|mp4|mov|webm|pdf)$/i);
  if (fromName) return fromName[0];

  const fromType: Record<string, string> = {
    'image/jpeg': '.jpg',
    'image/png': '.png',
    'image/webp': '.webp',
    'image/gif': '.gif',
    'image/heic': '.heic',
    'video/mp4': '.mp4',
    'video/webm': '.webm',
    'video/quicktime': '.mov',
    'application/pdf': '.pdf',
  };
  return fromType[file.type] || '';
}

export async function readyAuthUser(timeoutMs = 2500) {
  if (auth.currentUser) return auth.currentUser;
  await Promise.race([
    auth.authStateReady().catch(() => undefined),
    new Promise((resolve) => setTimeout(resolve, timeoutMs)),
  ]);
  if (auth.currentUser) return auth.currentUser;
  await new Promise((resolve) => setTimeout(resolve, 700));
  return auth.currentUser;
}

const UPLOAD_SESSION_KEY = 'nurs_upload_session_v1';

function readUploadSession() {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(UPLOAD_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { email?: string; password?: string };
    if (!parsed.email || !parsed.password) return null;
    return { email: parsed.email, password: parsed.password };
  } catch {
    return null;
  }
}

function writeUploadSession(email: string, password: string) {
  localStorage.setItem(UPLOAD_SESSION_KEY, JSON.stringify({ email, password }));
}

export async function ensureUploadAuth() {
  const existing = await readyAuthUser();
  if (existing) return existing;

  const saved = readUploadSession();
  if (saved) {
    try {
      await signInWithEmailAndPassword(auth, saved.email, saved.password);
      if (auth.currentUser) return auth.currentUser;
    } catch {
      localStorage.removeItem(UPLOAD_SESSION_KEY);
    }
  }

  const id = typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now()}${Math.random().toString(36).slice(2)}`;
  const email = `upload.${id}@accounts.nursing-club.app`;
  const password = `Up${id.replace(/-/g, '').slice(0, 24)}9`;
  try {
    await createUserWithEmailAndPassword(auth, email, password);
  } catch {
    throw new Error('تعذر تثبيت جلسة الرفع. أعد فتح الصفحة وحاول مرة ثانية.');
  }
  writeUploadSession(email, password);
  if (!auth.currentUser) throw new Error('تعذر تثبيت جلسة الرفع. أعد فتح الصفحة وحاول مرة ثانية.');
  return auth.currentUser;
}

async function warmUploadToken(user: NonNullable<typeof auth.currentUser>) {
  try {
    await withTimeout(user.getIdToken(false), 2000, 'STORAGE_TIMEOUT');
  } catch {
    // الجلسة المحفوظة تكفي للبدء، بدون انتظار تجديد إجباري يعلّق الرفع
  }
}

export async function requireAuthUser() {
  const user = await waitForAuthUser(5000);
  await warmUploadToken(user);
  return user;
}

export async function cloneUploadFile(file: File): Promise<File> {
  const type = file.type || (isImageFile(file) ? 'image/jpeg' : 'application/octet-stream');
  const name = file.name || (isImageFile(file) ? 'certificate.jpg' : 'upload.bin');
  const buf = await new Promise<ArrayBuffer>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('تعذر قراءة الملف. أعد اختيار الصورة ثم أعد المحاولة.')), 12000);
    file.arrayBuffer().then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      }
    );
  });
  return new File([buf], name, { type, lastModified: Date.now() });
}

function waitForAuthUser(timeoutMs = 15000) {
  const existing = auth.currentUser;
  if (existing) return Promise.resolve(existing);
  return new Promise<NonNullable<typeof auth.currentUser>>((resolve, reject) => {
    const timer = setTimeout(() => {
      unsub();
      const later = auth.currentUser;
      if (later) resolve(later);
      else reject(new Error('سجّل الدخول ثم أعد رفع الملف.'));
    }, timeoutMs);
    const unsub = onAuthStateChanged(auth, (user) => {
      if (!user) return;
      clearTimeout(timer);
      unsub();
      resolve(user);
    });
  });
}

function dataUrlBytes(dataUrl: string) {
  const comma = dataUrl.indexOf(',');
  const encoded = comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl;
  return Math.ceil(encoded.length * 0.75);
}

async function compressImageToDataUrl(file: File, maxBytes = FIRESTORE_SAFE_BYTES): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      const timer = setTimeout(() => reject(new Error('تعذر قراءة الصورة.')), 15000);
      image.onload = () => {
        clearTimeout(timer);
        resolve(image);
      };
      image.onerror = () => {
        clearTimeout(timer);
        reject(new Error('تعذر قراءة الصورة.'));
      };
      image.src = objectUrl;
    });

    let width = img.naturalWidth || img.width;
    let height = img.naturalHeight || img.height;
    const maxDim = 1600;
    if (Math.max(width, height) > maxDim) {
      const scale = maxDim / Math.max(width, height);
      width = Math.round(width * scale);
      height = Math.round(height * scale);
    }

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('تعذر ضغط الصورة.');

    let quality = 0.86;
    for (let i = 0; i < 10; i++) {
      canvas.width = width;
      canvas.height = height;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);
      const dataUrl = canvas.toDataURL('image/jpeg', quality);
      if (dataUrlBytes(dataUrl) <= maxBytes) return dataUrl;
      quality -= 0.1;
      if (quality < 0.45) {
        width = Math.round(width * 0.8);
        height = Math.round(height * 0.8);
        quality = 0.72;
      }
    }

    throw new Error('الصورة كبيرة حتى بعد الضغط. اختر صورة أوضح وأصغر ثم أعد المحاولة.');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

async function compressImageForUpload(file: File): Promise<File> {
  if (!isImageFile(file) || file.size < 180 * 1024) return file;
  if (/\.(gif)$/i.test(file.name) || file.type === 'image/gif') return file;

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      const timer = setTimeout(() => reject(new Error('تعذر قراءة الصورة.')), 8000);
      image.onload = () => {
        clearTimeout(timer);
        resolve(image);
      };
      image.onerror = () => {
        clearTimeout(timer);
        reject(new Error('تعذر قراءة الصورة.'));
      };
      image.src = objectUrl;
    });

    const paint = (maxDim: number, quality: number) => {
      let width = img.naturalWidth || img.width;
      let height = img.naturalHeight || img.height;
      if (Math.max(width, height) > maxDim) {
        const scale = maxDim / Math.max(width, height);
        width = Math.round(width * scale);
        height = Math.round(height * scale);
      }
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('تعذر ضغط الصورة.');
      canvas.width = width;
      canvas.height = height;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);
      return new Promise<Blob>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('تعذر ضغط الصورة.')), 8000);
        canvas.toBlob(
          (blob) => {
            clearTimeout(timer);
            blob ? resolve(blob) : reject(new Error('تعذر ضغط الصورة.'));
          },
          'image/jpeg',
          quality
        );
      });
    };

    let blob = await paint(1280, 0.74);
    if (blob.size > 420 * 1024) blob = await paint(1080, 0.64);
    if (blob.size > 420 * 1024) blob = await paint(960, 0.58);
    if (blob.size >= file.size * 0.95) return file;
    const base = file.name.replace(/\.[^.]+$/, '') || 'certificate';
    return new File([blob], `${base}.jpg`, { type: 'image/jpeg', lastModified: Date.now() });
  } catch {
    return file;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function isRetryableUploadError(error: unknown) {
  const code = typeof error === 'object' && error && 'code' in error ? String((error as { code?: string }).code) : '';
  const message = error instanceof Error ? error.message : String(error || '');
  if (message.includes('STORAGE_TIMEOUT') || message.includes('FILE_READ_TIMEOUT')) return true;
  if (code.includes('canceled') || message.includes('canceled')) return true;
  if (code.includes('unauthorized') || message.includes('unauthorized')) return false;
  if (code.includes('unauthenticated') || message.includes('unauthenticated')) return false;
  if (code.includes('quota') || code.includes('invalid-checksum')) return false;
  if (code.includes('unknown') || message.includes('404') || message.toLowerCase().includes('billing')) return false;
  return true;
}

function withTimeout<T>(promise: Promise<T>, ms: number, label = 'STORAGE_TIMEOUT') {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(label)), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      }
    );
  });
}

function startProgressTicker(file: File, onProgress?: (percent: number) => void) {
  const megaBytes = Math.max(0.4, file.size / (1024 * 1024));
  const expectedMs = Math.max(6000, megaBytes * 3500);
  const started = Date.now();
  onProgress?.(20);
  const tick = setInterval(() => {
    const elapsed = Date.now() - started;
    const ratio = elapsed / expectedMs;
    if (ratio < 1) {
      onProgress?.(Math.round(20 + ratio * 70));
      return;
    }
    onProgress?.(Math.min(93, 88 + Math.floor((elapsed - expectedMs) / 2000)));
  }, 180);
  return () => clearInterval(tick);
}

const fileMetadata = (file: File) => ({
  contentType: file.type || 'application/octet-stream',
  cacheControl: 'public,max-age=86400',
});

async function uploadDirect(file: File, storageRef: ReturnType<typeof ref>, onProgress?: (percent: number) => void) {
  const stop = startProgressTicker(file, onProgress);
  try {
    const result = await uploadBytes(storageRef, file, fileMetadata(file));
    onProgress?.(94);
    return await withTimeout(getDownloadURL(result.ref), 10000, 'STORAGE_TIMEOUT');
  } finally {
    stop();
  }
}

async function uploadResumable(
  file: File,
  storageRef: ReturnType<typeof ref>,
  onProgress?: (percent: number) => void,
  timeoutMs?: number
) {
  const task = uploadBytesResumable(storageRef, file, fileMetadata(file));
  let lastBytes = 0;
  let lastChange = Date.now();
  let gotBytes = false;
  const stopTicker = startProgressTicker(file, (percent) => {
    if (!gotBytes) onProgress?.(percent);
  });
  const cancelTask = () => {
    try {
      task.cancel();
    } catch {
      // ignore cancel errors
    }
  };
  const stall = setInterval(() => {
    if (Date.now() - lastChange > 45000) cancelTask();
  }, 2000);
  const killer = timeoutMs ? setTimeout(cancelTask, timeoutMs) : null;
  try {
    return await new Promise<string>((resolve, reject) => {
      task.on(
        'state_changed',
        (snap) => {
          if (snap.bytesTransferred !== lastBytes) {
            lastBytes = snap.bytesTransferred;
            lastChange = Date.now();
            if (snap.bytesTransferred > 0) {
              gotBytes = true;
              stopTicker();
            }
          }
          const ratio = snap.totalBytes ? snap.bytesTransferred / snap.totalBytes : 0;
          onProgress?.(Math.min(94, Math.max(18, Math.round(18 + ratio * 76))));
        },
        reject,
        async () => {
          try {
            gotBytes = true;
            stopTicker();
            onProgress?.(95);
            resolve(await withTimeout(getDownloadURL(task.snapshot.ref), 10000, 'STORAGE_TIMEOUT'));
          } catch (error) {
            reject(error);
          }
        }
      );
    });
  } catch (error) {
    cancelTask();
    const mapped = storageErrorMessage(error);
    if (mapped.includes('تأخر') || mapped.includes('STORAGE_TIMEOUT') || String(error).toLowerCase().includes('canceled')) {
      throw new Error('STORAGE_TIMEOUT');
    }
    throw error;
  } finally {
    stopTicker();
    clearInterval(stall);
    if (killer) clearTimeout(killer);
  }
}

async function uploadToStorage(
  file: File,
  folderPath: string,
  onProgress?: (percent: number) => void,
  timeoutMs?: number
) {
  const user = await waitForAuthUser(5000);
  await warmUploadToken(user);

  const safeFileName = `${Date.now()}_${Math.random().toString(36).substring(2, 8)}${safeExtension(file)}`;
  const storageRef = ref(storage, `${folderPath}/${safeFileName}`);
  const limit = timeoutMs ?? uploadTimeoutMs(file);
  const designUpload = folderPath.includes('design');
  onProgress?.(18);

  // الصور والتصاميم: مسار مباشر قصير. إذا ما تحرك الرفع ننتقل للحفظ المضغوط بدل التعليق
  if (designUpload || isImageFile(file)) {
    const url = await withTimeout(uploadDirect(file, storageRef, onProgress), Math.min(limit, 8000));
    onProgress?.(96);
    return url;
  }

  // الملفات الصغيرة أسرع بالمسار المباشر
  if (file.size <= 2.5 * 1024 * 1024) {
    try {
      const url = await withTimeout(uploadDirect(file, storageRef, onProgress), Math.min(limit, 30000));
      onProgress?.(96);
      return url;
    } catch (error) {
      if (!isRetryableUploadError(error)) throw error;
    }
  }

  try {
    const url = await withTimeout(uploadResumable(file, storageRef, onProgress, limit), limit);
    onProgress?.(96);
    return url;
  } catch (error) {
    if (!isRetryableUploadError(error)) throw error;
    await user.getIdToken(true);
    const retryRef = ref(storage, `${folderPath}/${Date.now()}_${Math.random().toString(36).substring(2, 8)}${safeExtension(file)}`);
    const url = await withTimeout(uploadDirect(file, retryRef, onProgress), Math.min(limit, 22000));
    onProgress?.(96);
    return url;
  }
}

let storagePauseUntil = 0;

async function uploadImageFast(
  file: File,
  folderPath: string,
  onProgress?: (percent: number) => void
) {
  onProgress?.(8);
  const payload = await compressImageForUpload(file);
  onProgress?.(24);
  if (Date.now() < storagePauseUntil) {
    const dataUrl = await withTimeout(compressImageToDataUrl(payload), 8000, 'STORAGE_TIMEOUT');
    onProgress?.(100);
    return dataUrl;
  }
  try {
    const url = await uploadToStorage(payload, folderPath, onProgress, 7000);
    onProgress?.(100);
    return url;
  } catch {
    storagePauseUntil = Date.now() + 90_000;
    onProgress?.(82);
    const dataUrl = await withTimeout(compressImageToDataUrl(payload), 8000, 'STORAGE_TIMEOUT');
    onProgress?.(100);
    return dataUrl;
  }
}

export async function uploadMediaFile(
  file: File,
  folderPath: string,
  onProgress?: (percent: number) => void
): Promise<string> {
  if (isOverMediaUploadLimit(file)) {
    throw new Error(mediaUploadLimitMessage(file));
  }

  if (isImageFile(file)) {
    return uploadImageFast(file, folderPath, onProgress);
  }

  let payload = file;

  try {
    return await uploadToStorage(payload, folderPath, onProgress, uploadTimeoutMs(payload));
  } catch (error) {
    if (isImageFile(file)) {
      onProgress?.(62);
      const dataUrl = await compressImageToDataUrl(payload);
      onProgress?.(100);
      return dataUrl;
    }

    throw new Error(
      'الفيديو يحتاج تفعيل التخزين السحابي من Firebase: Upgrade project ثم Blaze ثم Storage → Get started. الصور تُرفع الآن بدون ذلك.'
    );
  }
}

export async function uploadMediaFiles(
  files: File[],
  folderPath: string,
  onProgress?: (percent: number) => void
): Promise<string[]> {
  const urls: string[] = [];
  if (files.length === 0) return urls;
  for (let i = 0; i < files.length; i++) {
    urls.push(
      await uploadMediaFile(files[i], folderPath, (percent) => {
        onProgress?.(Math.round(((i + percent / 100) / files.length) * 100));
      })
    );
  }
  return urls;
}

export function filterMediaFilesWithinLimit(files: File[]) {
  const accepted: File[] = [];
  const rejected: File[] = [];
  for (const file of files) {
    if (isOverMediaUploadLimit(file)) rejected.push(file);
    else accepted.push(file);
  }
  return { accepted, rejected };
}

export async function uploadClubFile(
  file: File,
  folderPath: string,
  onProgress?: (percent: number) => void
): Promise<string> {
  assertUploadSize(file);
  onProgress?.(6);

  if (isImageFile(file)) {
    try {
      return await uploadImageFast(file, folderPath, onProgress);
    } catch {
      throw new Error(
        folderPath.includes('design')
          ? 'تعذر رفع التصميم. صغّر الصورة أو استخدم واي فاي ثم أعد المحاولة.'
          : 'تعذر رفع الصورة. أعد المحاولة على واي فاي.'
      );
    }
  }

  let payload = await cloneUploadFile(file);
  assertUploadSize(payload);

  try {
    return await uploadToStorage(payload, folderPath, onProgress, uploadTimeoutMs(payload));
  } catch (error) {
    if (isImageFile(payload)) {
      onProgress?.(70);
      try {
        const dataUrl = await withTimeout(compressImageToDataUrl(payload), 15000, 'STORAGE_TIMEOUT');
        onProgress?.(100);
        return dataUrl;
      } catch {
        throw new Error(
          folderPath.includes('discover-events')
            ? 'تعذر رفع الصورة. أعد المحاولة على واي فاي.'
            : 'تعذر رفع صورة الشهادة. أعد اختيار الملف وجرّب على واي فاي.'
        );
      }
    }

    const mapped = storageErrorMessage(error);
    const timedOut =
      mapped.includes('STORAGE_TIMEOUT')
      || mapped.includes('تأخر')
      || String(error).includes('STORAGE_TIMEOUT')
      || mapped.includes('FILE_READ_TIMEOUT');
    const isVideo = isVideoFile(file);
    const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);

    if (timedOut) {
      throw new Error(
        isPdf
          ? 'تعذر رفع ملف PDF لأن الاتصال توقف أثناء الرفع. أبقِ الصفحة مفتوحة وأعد المحاولة على واي فاي.'
          : isVideo
            ? 'تعذر إكمال رفع المقطع لأن الاتصال توقف. أبقِ الصفحة مفتوحة حتى تظهر نسبة الرفع 100٪، ويفضّل الواي فاي.'
            : 'تعذر رفع الملف لأن الاتصال توقف أثناء الرفع. أعد المحاولة على شبكة أقوى.'
      );
    }
    throw new Error(mapped);
  }
}

export function isPlaceholderCertMedia(value: unknown) {
  const raw = String(value || '').trim();
  if (!raw || raw === 'undefined' || raw === 'null') return true;
  const lower = raw.toLowerCase();
  return lower === '/logo.png' || lower.endsWith('/logo.png');
}

export function certMediaFields(fileUrl: string) {
  if (fileUrl.startsWith('data:')) {
    return { fileUrl, image: '' };
  }
  return { fileUrl, image: fileUrl };
}

export function certDisplayUrl(cert: { fileUrl?: string; image?: string; file?: string } | null | undefined) {
  const fileUrl = String(cert?.fileUrl || '');
  const image = String(cert?.image || '');
  const file = String(cert?.file || '');
  return fileUrl || image || file;
}

export function certFileCandidates(cert: Record<string, any> | null | undefined) {
  return Array.from(
    new Set(
      [cert?.fileUrl, cert?.image, cert?.file, cert?.pdfUrl, cert?.url, cert?.mediaUrl, cert?.imageUrl]
        .map((value) => String(value || '').trim())
        .filter((value) => value && value !== 'undefined' && value !== 'null')
    )
  );
}

export type CertificatePreview = {
  src: string;
  mime: string;
  isPdf: boolean;
  title: string;
  revoke?: string;
};

function decodeCertBase64(raw: string) {
  const cleaned = raw.replace(/\s/g, '').replace(/-/g, '+').replace(/_/g, '/');
  const pad = cleaned.length % 4;
  const binary = atob(pad ? `${cleaned}${'='.repeat(4 - pad)}` : cleaned);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function sniffMime(payload: string, fallback = 'image/jpeg') {
  if (payload.startsWith('JVBERi0') || payload.includes('application/pdf')) return 'application/pdf';
  if (payload.startsWith('iVBORw0KGgo')) return 'image/png';
  if (payload.startsWith('/9j/')) return 'image/jpeg';
  if (payload.startsWith('R0lGOD')) return 'image/gif';
  if (payload.startsWith('UklGR')) return 'image/webp';
  return fallback;
}

function previewFromSource(fileData: string, title: string): CertificatePreview {
  const src = fileData.trim();
  if (!src) throw new Error('empty');

  if (/^https?:\/\//i.test(src) || src.startsWith('blob:') || src.startsWith('/')) {
    const mime = sniffMime(src, /\.pdf($|\?)/i.test(src) ? 'application/pdf' : 'image/jpeg');
    return { src, mime, isPdf: mime.includes('pdf'), title };
  }

  let mime = 'image/jpeg';
  let payload = src;
  if (src.startsWith('data:')) {
    const comma = src.indexOf(',');
    const header = comma >= 0 ? src.slice(0, comma) : src;
    const match = header.match(/:(.*?);/);
    if (match?.[1]) mime = match[1];
    payload = comma >= 0 ? src.slice(comma + 1) : '';
    try {
      const bytes = decodeCertBase64(payload);
      const blob = new Blob([bytes], { type: mime || sniffMime(payload) });
      const blobUrl = URL.createObjectURL(blob);
      mime = blob.type || mime;
      return { src: blobUrl, mime, isPdf: mime.includes('pdf'), title, revoke: blobUrl };
    } catch {
      return { src, mime: sniffMime(src, mime), isPdf: /pdf/i.test(mime + src), title };
    }
  }

  mime = sniffMime(payload);
  const bytes = decodeCertBase64(payload);
  const blob = new Blob([bytes], { type: mime });
  const blobUrl = URL.createObjectURL(blob);
  return { src: blobUrl, mime, isPdf: mime.includes('pdf'), title, revoke: blobUrl };
}

export function resolveCertificatePreview(cert: Record<string, any> | null | undefined): CertificatePreview {
  const title = String(cert?.certTitle || cert?.title || 'الشهادة');
  const candidates = certFileCandidates(cert);
  if (!candidates.length) throw new Error('empty');
  let lastError: unknown;
  for (const src of candidates) {
    try {
      return previewFromSource(src, title);
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError || new Error('unreadable');
}

export function omitHeavyCertMedia<T extends Record<string, any>>(cert: T) {
  const { fileUrl, image, file, ...rest } = cert;
  return {
    ...rest,
    hasFile: Boolean(fileUrl || image || file),
  } as Omit<T, 'fileUrl' | 'image' | 'file'> & { hasFile: boolean };
}

export async function uploadClubFiles(
  files: File[],
  folderPath: string,
  onProgress?: (percent: number) => void
): Promise<string[]> {
  const urls: string[] = [];
  if (files.length === 0) return urls;
  for (let i = 0; i < files.length; i++) {
    urls.push(
      await uploadClubFile(files[i], folderPath, (percent) => {
        onProgress?.(Math.round(((i + percent / 100) / files.length) * 100));
      })
    );
  }
  return urls;
}
