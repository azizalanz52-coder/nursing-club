import { NextResponse } from 'next/server';
import { loadPushDevices, sendWebPush } from '../../../lib/webPushSend';

function riyadhDay(ms = Date.now()) {
  const bag: Record<string, string> = {};
  for (const part of new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Riyadh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(ms))) {
    if (part.type !== 'literal') bag[part.type] = part.value;
  }
  return `${bag.year}-${bag.month}-${bag.day}`;
}

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET || '';
  const header = request.headers.get('authorization') || '';
  if (!secret || header !== `Bearer ${secret}`) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  const today = riyadhDay();
  const pending = (await loadPushDevices()).filter((device) => device.caseDay !== today);
  const result = await sendWebPush(pending, {
    title: 'تذكير بحل تحديات اليوم',
    body: 'دراسة الحالة وتحديات النادي لسا بانتظارك.',
    href: '/games',
  });
  return NextResponse.json({ ok: true, sent: result.sent, reason: result.reason });
}
