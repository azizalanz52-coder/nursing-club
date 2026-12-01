import { sendNotification, setVapidDetails } from 'web-push';

export type PushDevice = {
  phone: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  caseDay: string;
};

export type PushNote = {
  title: string;
  body: string;
  href: string;
};

const PROJECT_ID = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || 'nursing-club-62994';
const API_KEY = process.env.NEXT_PUBLIC_FIREBASE_API_KEY || process.env.FIREBASE_API_KEY || '';

function fieldText(field: { stringValue?: string } | undefined) {
  return String(field?.stringValue || '');
}

export async function loadPushDevices(): Promise<PushDevice[]> {
  if (!API_KEY) return [];
  const response = await fetch(
    `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/site_settings/push_devices?key=${API_KEY}`
  );
  if (!response.ok) return [];
  const data = await response.json();
  const fields = data?.fields?.devices?.mapValue?.fields || {};
  return Object.values(fields).map((entry) => {
    const row = (entry as { mapValue?: { fields?: Record<string, { stringValue?: string }> } }).mapValue?.fields || {};
    return {
      phone: fieldText(row.phone),
      endpoint: fieldText(row.endpoint),
      p256dh: fieldText(row.p256dh),
      auth: fieldText(row.auth),
      caseDay: fieldText(row.caseDay),
    };
  }).filter((device) => device.endpoint && device.p256dh && device.auth);
}

export async function sendWebPush(devices: PushDevice[], note: PushNote) {
  const publicKey = process.env.VAPID_PUBLIC_KEY || '';
  const privateKey = process.env.VAPID_PRIVATE_KEY || '';
  if (!publicKey || !privateKey) return { sent: 0, reason: 'no-key' };
  if (devices.length === 0) return { sent: 0, reason: 'no-devices' };
  setVapidDetails(
    process.env.VAPID_SUBJECT || 'mailto:0553731265@accounts.nursing-club.app',
    publicKey,
    privateKey
  );
  const payload = JSON.stringify({
    title: note.title.slice(0, 80),
    body: note.body.slice(0, 180),
    href: note.href || '/',
  });
  let sent = 0;
  for (const device of devices) {
    try {
      await sendNotification(
        { endpoint: device.endpoint, keys: { p256dh: device.p256dh, auth: device.auth } },
        payload
      );
      sent += 1;
    } catch (err) {
      const status = typeof err === 'object' && err && 'statusCode' in err ? Number(err.statusCode) : 0;
      console.error('push failed', status);
    }
  }
  return { sent, reason: sent > 0 ? 'sent' : 'failed' };
}
