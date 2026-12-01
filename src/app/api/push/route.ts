import { NextResponse } from 'next/server';
import { canonicalPhone } from '../../lib/certificatesLookup';
import { loadPushDevices, sendWebPush } from '../../lib/webPushSend';

const ADMIN_PHONE = '0553731265';
const PROJECT_ID = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || 'nursing-club-62994';
const API_KEY = process.env.NEXT_PUBLIC_FIREBASE_API_KEY || process.env.FIREBASE_API_KEY || '';
const STAFF_ROLE = /System Admin|General Supervisor|رئيس|نائب|قائد|قائدة|مشرف|جودة/;

async function callerPhone(idToken: string) {
  const response = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${API_KEY}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    }
  );
  const data = await response.json().catch(() => ({}));
  const email = String(data?.users?.[0]?.email || '');
  if (!email.endsWith('@accounts.nursing-club.app')) return '';
  return canonicalPhone(email.split('@')[0] || '');
}

async function canSend(idToken: string, phone: string) {
  if (!phone) return false;
  if (phone === ADMIN_PHONE) return true;
  const response = await fetch(
    `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/users/${phone}`,
    { headers: { Authorization: `Bearer ${idToken}` } }
  );
  if (!response.ok) return false;
  const data = await response.json();
  return STAFF_ROLE.test(String(data?.fields?.role?.stringValue || ''));
}

export async function POST(request: Request) {
  const header = request.headers.get('authorization') || '';
  const idToken = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!idToken || !API_KEY) return NextResponse.json({ ok: false }, { status: 401 });

  const body = await request.json().catch(() => ({}));
  const everyone = body.audience === 'all';
  const phone = canonicalPhone(String(body.phone || ''));
  const title = String(body.title || '').trim();
  const text = String(body.body || '').trim();
  const href = String(body.href || '/').trim() || '/';
  if ((!everyone && !phone) || !title) return NextResponse.json({ ok: false }, { status: 400 });

  const sender = await callerPhone(idToken);
  if (!await canSend(idToken, sender)) return NextResponse.json({ ok: false }, { status: 403 });

  const devices = (await loadPushDevices()).filter((device) => everyone || canonicalPhone(device.phone) === phone);
  const result = await sendWebPush(devices, { title, body: text, href });
  return NextResponse.json({ ok: true, sent: result.sent, reason: result.reason });
}
