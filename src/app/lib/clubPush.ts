import { Firestore, doc, runTransaction } from 'firebase/firestore';
import { auth } from './firebase';
import { canonicalPhone } from './certificatesLookup';

export const PUSH_DEVICES_DOC = ['site_settings', 'push_devices'] as const;

/** المفتاح العام للتثبيت. المفتاح الخاص يبقى على السيرفر فقط. */
export const VAPID_PUBLIC_KEY = 'BEALOO7zvwnjczSDSU3AzjXipMtqplXepqxf8_Gd5xhiqRskIifBtQGIF638g6mHz3ap1UJRUPSVSnCUKJNMmWY';

export type ClubPushNote = {
  title: string;
  body: string;
  href?: string;
};

type StoredDevice = {
  phone: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  caseDay: string;
};

function urlBase64ToUint8Array(value: string) {
  const padding = '='.repeat((4 - (value.length % 4)) % 4);
  const base64 = (value + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  return Uint8Array.from(raw, (char) => char.charCodeAt(0));
}

async function deviceKey(endpoint: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(endpoint));
  return Array.from(new Uint8Array(digest)).slice(0, 10).map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function writeDevice(db: Firestore, phone: string, device: StoredDevice) {
  const key = await deviceKey(device.endpoint);
  const ref = doc(db, PUSH_DEVICES_DOC[0], PUSH_DEVICES_DOC[1]);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    const devices = { ...(snap.data()?.devices || {}) };
    const previous = devices[key] || {};
    devices[key] = {
      ...previous,
      ...device,
      caseDay: device.caseDay || previous.caseDay || '',
    };
    tx.set(ref, { devices }, { merge: true });
  });
}

export type PushEnableResult = { ok: boolean; reason: string };

function iosDevice() {
  const ua = navigator.userAgent || '';
  return /iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

function openedFromHomeScreen() {
  const iosStandalone = 'standalone' in navigator && Boolean((navigator as Navigator & { standalone?: boolean }).standalone);
  return window.matchMedia('(display-mode: standalone)').matches || iosStandalone;
}

export async function enableClubPush(db: Firestore, phone: string): Promise<PushEnableResult> {
  const key = canonicalPhone(phone) || String(phone || '').trim();
  if (!key) return { ok: false, reason: 'سجّل دخولك أولاً' };
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
    return { ok: false, reason: 'هذا المتصفح ما يدعم التنبيهات' };
  }
  if (iosDevice() && !openedFromHomeScreen()) {
    return { ok: false, reason: 'افتح الموقع من أيقونة الشاشة الرئيسية ثم فعّل' };
  }
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return { ok: false, reason: 'السماح بالإشعارات مرفوض' };
  let registration: ServiceWorkerRegistration;
  try {
    registration = await navigator.serviceWorker.register('/sw.js');
    await navigator.serviceWorker.ready;
  } catch {
    return { ok: false, reason: 'ما تجهز ملف التنبيهات' };
  }
  let subscription = await registration.pushManager.getSubscription();
  if (!subscription) {
    try {
      const applicationServerKey = urlBase64ToUint8Array(VAPID_PUBLIC_KEY).buffer;
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey,
      });
    } catch {
      return { ok: false, reason: 'المتصفح رفض تسجيل التنبيهات' };
    }
  }
  const json = subscription.toJSON();
  if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) {
    return { ok: false, reason: 'المتصفح ما أعطى بيانات الجهاز' };
  }
  try {
    await auth.authStateReady();
  } catch {
    return { ok: false, reason: 'ادخل بحسابك ثم فعّل التنبيهات' };
  }
  if (!auth.currentUser) return { ok: false, reason: 'ادخل بحسابك ثم فعّل التنبيهات' };
  try {
    await writeDevice(db, key, {
      phone: key,
      endpoint: json.endpoint,
      p256dh: json.keys.p256dh,
      auth: json.keys.auth,
      caseDay: '',
    });
  } catch {
    return { ok: false, reason: 'ما انحفظ الجهاز' };
  }
  return { ok: true, reason: 'التنبيهات مفعّلة' };
}

export async function markCasePushDay(db: Firestore, phone: string, day: string) {
  const key = canonicalPhone(phone) || String(phone || '').trim();
  if (!key || !day) return;
  const ref = doc(db, PUSH_DEVICES_DOC[0], PUSH_DEVICES_DOC[1]);
  await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    const devices = { ...(snap.data()?.devices || {}) } as Record<string, StoredDevice>;
    let changed = false;
    for (const id of Object.keys(devices)) {
      if (canonicalPhone(devices[id]?.phone) !== key) continue;
      devices[id] = { ...devices[id], caseDay: day };
      changed = true;
    }
    if (changed) tx.set(ref, { devices }, { merge: true });
  });
}

export type PushSendResult = { sent: number; reason: string };

export function pushIssuedCertificate(phone: string, title: string) {
  return pushClubNotice(phone, {
    title: 'تم إصدار شهادة لك',
    body: title || 'شهادتك جاهزة في الموقع.',
    href: '/certificates',
  });
}

export function pushMissNote(result: PushSendResult, everyone = false) {
  if (result.sent > 0) return everyone ? ` ووصل الإشعار إلى ${result.sent} جهاز.` : ' والإشعار انرسل.';
  if (result.reason === 'no-devices') {
    return everyone ? ' ما فيه أجهزة مفعّلة للتنبيهات.' : ' الإشعار ما انرسل لأن الجهاز مو مسجّل.';
  }
  if (result.reason === 'no-key') return ' الإشعار ما انرسل لأن مفاتيح الإرسال مو على السيرفر.';
  if (result.reason === 'no-auth') return ' الإشعار ما انرسل لأن جلسة الدخول انقطعت.';
  return ' الإشعار ما انرسل.';
}

export function pushNecessaryEvent(title: string, detail: string) {
  const name = title.trim();
  if (!name) return Promise.resolve({ sent: 0, reason: 'skipped' });
  const place = detail.trim();
  return pushClubNotice('', {
    title: 'إعلان فعالية',
    body: place ? `${name}. ${place}` : name,
    href: '/events',
  }, true);
}

export async function pushClubNotice(phone: string, note: ClubPushNote, everyone = false): Promise<PushSendResult> {
  const key = canonicalPhone(phone) || String(phone || '').trim();
  if ((!everyone && !key) || !note.title) return { sent: 0, reason: 'skipped' };
  try {
    await auth.authStateReady();
  } catch {
    return { sent: 0, reason: 'no-auth' };
  }
  const token = await auth.currentUser?.getIdToken().catch(() => '');
  if (!token) return { sent: 0, reason: 'no-auth' };
  try {
    const response = await fetch('/api/push', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        phone: everyone ? '' : key,
        audience: everyone ? 'all' : 'one',
        title: note.title,
        body: note.body,
        href: note.href || '/',
      }),
    });
    const data = await response.json().catch(() => ({}));
    return {
      sent: Number(data?.sent || 0),
      reason: String(data?.reason || (response.ok ? 'failed' : 'failed')),
    };
  } catch {
    return { sent: 0, reason: 'failed' };
  }
}
