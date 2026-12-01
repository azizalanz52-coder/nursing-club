'use client';

import { useState } from 'react';
import { ClubIcon } from './icons';
import { db } from '../lib/firebase';
import { enableClubPush } from '../lib/clubPush';

export default function EnablePushButton() {
  const [label, setLabel] = useState('تفعيل التنبيهات');
  const [busy, setBusy] = useState(false);

  const enable = async () => {
    const phone = localStorage.getItem('userPhone') || localStorage.getItem('phone') || '';
    if (!phone) {
      setLabel('سجّل دخولك أولاً');
      return;
    }
    setBusy(true);
    setLabel('جاري التفعيل...');
    const result = await enableClubPush(db, phone).catch(() => ({ ok: false, reason: 'ما تم التفعيل' }));
    setLabel(result.reason);
    setBusy(false);
  };

  return (
    <div className="mt-6 max-w-md">
      <button
        type="button"
        onClick={() => void enable()}
        disabled={busy}
        className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#630517] px-5 py-3 text-sm font-black text-[#F5D061] disabled:opacity-70"
      >
        <ClubIcon name="bell" size={16} />
        {label}
      </button>
      <p className="mt-2 text-xs font-medium text-[#630517]/75">للشهادات، وتذكير التحديات، والإنذار، والفعاليات.</p>
    </div>
  );
}
