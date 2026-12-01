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

export async function enableClubPush(db: Firestore, phone: string) {
  const key = canonicalPhone(phone) || String(phone || '').trim();
  if (!key) return false;
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return false;
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return false;
  const registration = await navigator.serviceWorker.ready;
  let subscription = await registration.pushManager.getSubscription();
  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
    });
  }
  const json = subscription.toJSON();
  if (!json.endpoint || !json.keys?.p256dh || !json.keys?.auth) return false;
  await writeDevice(db, key, {
    phone: key,
    endpoint: json.endpoint,
    p256dh: json.keys.p256dh,
    auth: json.keys.auth,
    caseDay: '',
  });
  return true;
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

export function pushIssuedCertificate(phone: string, title: string) {
  pushClubNotice(phone, {
    title: 'تم إصدار شهادة لك',
    body: title || 'شهادتك جاهزة في الموقع.',
    href: '/certificates',
  });
}

export function pushClubNotice(phone: string, note: ClubPushNote) {
  const key = canonicalPhone(phone) || String(phone || '').trim();
  if (!key || !note.title) return;
  void (async () => {
    const token = await auth.currentUser?.getIdToken().catch(() => '');
    if (!token) return;
    await fetch('/api/push', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        phone: key,
        title: note.title,
        body: note.body,
        href: note.href || '/',
      }),
    }).catch(() => undefined);
  })();
}
