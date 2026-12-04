'use client';

import { useEffect, useState } from 'react';
import { auth, db } from '../lib/firebase';
import {
  FINALS_CHOICE_LABEL,
  FINALS_POLL_CLOSES_LABEL,
  FINALS_POLL_COPY,
  hasExistingFinalsVote,
  hasLocalFinalsVote,
  hasSessionFinalsLater,
  isFinalsPollOpen,
  markSessionFinalsLater,
  submitFinalsVote,
  type FinalsChoice,
} from '../lib/caseStudyFinalsPoll';
import { ClubIcon } from './icons';

export default function CaseStudyFinalsPoll({
  onBlockingChange,
}: {
  onBlockingChange?: (blocking: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  const [choice, setChoice] = useState<FinalsChoice | null>(null);
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!isFinalsPollOpen() || hasLocalFinalsVote() || hasSessionFinalsLater()) {
      onBlockingChange?.(false);
      return;
    }
    setOpen(true);
    onBlockingChange?.(true);
    const phone = localStorage.getItem('userPhone') || localStorage.getItem('phone') || '';
    hasExistingFinalsVote(db, phone)
      .then((exists) => {
        if (!exists || hasSessionFinalsLater()) return;
        setOpen(false);
        onBlockingChange?.(false);
      })
      .catch(() => undefined);
  }, [onBlockingChange]);

  const enterChallenge = () => {
    markSessionFinalsLater();
    setOpen(false);
    onBlockingChange?.(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isFinalsPollOpen()) {
      alert('انتهى وقت الاستبيان.');
      setOpen(false);
      onBlockingChange?.(false);
      return;
    }
    if (!choice) {
      alert('اختر رأيك قبل الإرسال.');
      return;
    }
    const phone = localStorage.getItem('userPhone') || localStorage.getItem('phone') || '';
    if (!phone) {
      alert('ادخل بحسابك ثم أرسل رأيك.');
      return;
    }
    try {
      await auth.authStateReady();
    } catch {
      alert('ادخل بحسابك ثم أرسل رأيك.');
      return;
    }
    if (!auth.currentUser) {
      alert('ادخل بحسابك ثم أرسل رأيك.');
      return;
    }
    setSending(true);
    try {
      await submitFinalsVote(db, {
        choice,
        name: localStorage.getItem('userName') || localStorage.getItem('fullName') || '',
        phone,
      });
      setDone(true);
      window.setTimeout(() => {
        setOpen(false);
        onBlockingChange?.(false);
      }, 1200);
    } catch (err) {
      console.error(err);
      alert('تعذر حفظ رأيك. ادخل بحسابك ثم حاول مرة أخرى.');
    } finally {
      setSending(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[440] flex items-center justify-center p-4" dir="rtl">
      <div className="absolute inset-0 bg-black/55 backdrop-blur-sm" />
      <div className="relative w-full max-w-lg rounded-[1.8rem] bg-white border-2 border-[#F5D061]/50 shadow-[0_25px_60px_rgba(99,5,23,0.28)]">
        <div className="h-1.5 bg-gradient-to-l from-[#F5D061] via-amber-300 to-[#630517]" />
        {!done ? (
          <button
            type="button"
            onClick={enterChallenge}
            className="absolute top-3 left-3 w-8 h-8 rounded-full bg-slate-100 text-slate-500 font-bold hover:bg-slate-200 flex items-center justify-center cursor-pointer z-10"
            aria-label="إغلاق ومتابعة التحدي"
          >
            ✕
          </button>
        ) : null}
        <form onSubmit={handleSubmit} className="p-5 sm:p-7 space-y-5">
          <div className="space-y-2 text-center">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#630517]/10 text-[#630517] text-[11px] font-black">
              <ClubIcon name="lightbulb" size={13} />
              استبيان الاختبارات النهائية
            </span>
            <h2 className="text-xl sm:text-2xl font-black text-[#630517]">{FINALS_POLL_COPY.title}</h2>
            <p className="text-sm text-slate-600 font-medium leading-7">{FINALS_POLL_COPY.intro}</p>
            <p className="text-[11px] font-bold text-amber-800 leading-6">ينتهي {FINALS_POLL_CLOSES_LABEL}</p>
          </div>

          {done ? (
            <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-8 text-center text-sm font-black text-emerald-800 leading-7">
              شكراً لمشاركتكم. لن يُعرض هذا الاستبيان مرة أخرى.
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-2">
                {(['pause', 'continue'] as const).map((id) => {
                  const active = choice === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setChoice(id)}
                      className={`py-3 rounded-2xl text-xs font-black border-2 cursor-pointer ${
                        active
                          ? 'bg-[#630517] text-[#F5D061] border-[#630517]'
                          : 'bg-white text-[#630517] border-[#630517]/20 hover:bg-[#630517]/5'
                      }`}
                    >
                      {FINALS_CHOICE_LABEL[id]}
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-slate-500 font-medium leading-6 text-right">{FINALS_POLL_COPY.note}</p>
              <button
                type="submit"
                disabled={sending || !choice}
                className="w-full py-3.5 rounded-2xl bg-[#630517] text-[#F5D061] font-black text-sm cursor-pointer hover:brightness-110 disabled:opacity-50 inline-flex items-center justify-center gap-2"
              >
                <ClubIcon name="send" size={15} />
                {sending ? 'جارٍ الإرسال...' : 'إرسال الإجابة'}
              </button>
              <button
                type="button"
                onClick={enterChallenge}
                className="w-full py-2.5 rounded-2xl text-xs font-bold text-slate-500 hover:text-[#630517] cursor-pointer"
              >
                متابعة التحدي
              </button>
            </>
          )}
        </form>
      </div>
    </div>
  );
}
