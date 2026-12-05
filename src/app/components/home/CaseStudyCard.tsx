'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ClubIcon } from '../icons';
import { CaseStudyPauseHint } from '../CaseStudyPause';

const LINKS = [
  {
    href: '/games/word',
    icon: 'trophy' as const,
    title: 'تحدي الكلمة',
    text: 'كلمة طبية خاصة فيك، ثلاث دقائق.',
  },
  {
    href: '/games/quiz',
    icon: 'zap' as const,
    title: 'دقيقة إسعاف',
    text: 'أربع حالات جديدة، ثلاث دقائق.',
  },
];

export default function CaseStudyCard() {
  const [open, setOpen] = useState(false);

  return (
    <section data-home-mobile className="w-full bg-[#FBF8F1] px-4 py-8 sm:py-14" dir="rtl">
      <div data-home-panel data-rcq-clear="games" className="relative mx-auto w-full max-w-5xl overflow-hidden rounded-[1.7rem] border-2 border-[#F5D061] bg-gradient-to-br from-[#4a0714] via-[#630517] to-[#8c1c32] p-5 text-white shadow-[0_18px_40px_rgba(99,5,23,0.28)] sm:rounded-[2.2rem] sm:p-8">
        <div className="pointer-events-none absolute -top-16 -left-10 text-[#F5D061]/15">
          <ClubIcon name="trophy" size={120} />
        </div>
        <div className="pointer-events-none absolute -bottom-10 -right-6 text-[#F5D061]/10">
          <ClubIcon name="medal" size={110} />
        </div>
        <button
          type="button"
          data-home-reveal
          onClick={() => setOpen((value) => !value)}
          className="relative z-10 flex w-full items-center justify-between gap-4 text-right"
          aria-expanded={open}
        >
          <span className="space-y-3">
            <span className="inline-flex items-center gap-2 rounded-full bg-[#F5D061] px-3 py-1 text-[11px] font-black text-[#3b020b]">
              <ClubIcon name="sparkles" size={13} />
              كل يوم تحدٍ جديد
            </span>
            <span className="block text-3xl font-black leading-tight sm:text-4xl">الألعاب والتحديات</span>
            <span className="block max-w-xl text-sm font-medium leading-relaxed text-[#fff6d6]">
              دراسة الحالة، تحدي الكلمة، ودقيقة الإسعاف. اضغط واختر وين تبي تدخل.
            </span>
            <CaseStudyPauseHint />
          </span>
          <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-3xl bg-[#F5D061] text-[#630517] shadow-lg">
            <ClubIcon name={open ? 'chevronDown' : 'award'} size={28} />
          </span>
        </button>
        {open ? (
          <div className="relative z-10 mt-6 space-y-3">
            <Link href="/case-study" className="flex items-center gap-3 rounded-3xl border border-[#F5D061]/40 bg-[#1a0208]/35 p-4 shadow-lg transition hover:-translate-y-0.5 hover:border-[#F5D061] hover:bg-[#1a0208]/70 hover:shadow-[0_14px_28px_rgba(0,0,0,0.28)] active:translate-y-0 active:scale-[0.98]">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#F5D061] text-[#630517]">
                <ClubIcon name="stethoscope" size={20} />
              </span>
              <span>
                <span className="block text-base font-black">دراسة الحالة</span>
                <span className="mt-1 block text-xs font-medium leading-relaxed text-[#fff6d6]/85">ثلاث حالات سريرية، أربع خيارات لكل حالة.</span>
                <CaseStudyPauseHint />
              </span>
            </Link>
            <div className="grid gap-3 sm:grid-cols-2">
              {LINKS.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="flex items-center gap-3 rounded-3xl border border-[#F5D061]/40 bg-[#1a0208]/35 p-4 shadow-lg transition hover:-translate-y-0.5 hover:border-[#F5D061] hover:bg-[#1a0208]/70 hover:shadow-[0_14px_28px_rgba(0,0,0,0.28)] active:translate-y-0 active:scale-[0.98]"
                >
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#F5D061] text-[#630517]">
                    <ClubIcon name={item.icon} size={20} />
                  </span>
                  <span>
                    <span className="block text-base font-black">{item.title}</span>
                    <span className="mt-1 block text-xs font-medium leading-relaxed text-[#fff6d6]/85">{item.text}</span>
                  </span>
                </Link>
              ))}
            </div>
          </div>
        ) : (
          <div className="relative z-10 mt-5 flex flex-wrap gap-2">
            <Link data-home-reveal href="/case-study" className="inline-flex items-center gap-1.5 rounded-full border border-[#F5D061]/40 bg-black/15 px-3 py-1.5 text-[11px] font-bold text-[#F5D061] transition-[background-color,color,border-color] hover:border-[#F5D061] hover:bg-[#F5D061] hover:text-[#3b020b] active:scale-95">
              <ClubIcon name="stethoscope" size={13} /> دراسة الحالة
            </Link>
            <Link data-home-reveal href="/games/word" className="inline-flex items-center gap-1.5 rounded-full border border-[#F5D061]/40 bg-black/15 px-3 py-1.5 text-[11px] font-bold text-[#F5D061] transition-[background-color,color,border-color] hover:border-[#F5D061] hover:bg-[#F5D061] hover:text-[#3b020b] active:scale-95">
              <ClubIcon name="trophy" size={13} /> تحدي الكلمة
            </Link>
            <Link data-home-reveal href="/games/quiz" className="inline-flex items-center gap-1.5 rounded-full border border-[#F5D061]/40 bg-black/15 px-3 py-1.5 text-[11px] font-bold text-[#F5D061] transition-[background-color,color,border-color] hover:border-[#F5D061] hover:bg-[#F5D061] hover:text-[#3b020b] active:scale-95">
              <ClubIcon name="zap" size={13} /> دقيقة إسعاف
            </Link>
          </div>
        )}
      </div>
    </section>
  );
}
