'use client';

import Link from 'next/link';
import {
  CASE_STUDY_PAUSE_AT,
  CASE_STUDY_RETURN_AT,
  CASE_STUDY_RETURN_LABEL,
  caseStudyAccess,
  countdownParts,
  type CaseStudyAccess,
} from '../lib/caseStudyPause';

const UNITS = [
  { key: 'days', label: 'يوم' },
  { key: 'hours', label: 'ساعة' },
  { key: 'minutes', label: 'دقيقة' },
  { key: 'seconds', label: 'ثانية' },
] as const;

function Clock({ target, now }: { target: number; now: number }) {
  const parts = countdownParts(target, now);
  return (
    <div className="grid grid-cols-4 gap-2 sm:gap-3">
      {UNITS.map((unit) => (
        <div key={unit.key} className="rounded-2xl bg-[#140308] px-2 py-3 text-center border border-[#F5D061]/40">
          <span className="block font-mono text-2xl font-black text-[#F5D061] tabular-nums sm:text-4xl" suppressHydrationWarning>
            {String(parts[unit.key]).padStart(2, '0')}
          </span>
          <span className="mt-1 block text-[10px] font-bold text-[#FFF6D6]" dir="rtl">{unit.label}</span>
        </div>
      ))}
    </div>
  );
}

export function CaseStudyPauseBanner({ now }: { now: number }) {
  if (caseStudyAccess(now) !== 'closing') return null;
  return (
    <section className="bg-[#630517] text-white px-4 py-5 border-b-4 border-[#F5D061]" dir="rtl">
      <div className="mx-auto max-w-3xl space-y-4 text-center">
        <p className="text-sm sm:text-base font-black leading-8">
          آخر جولة قبل استراحة الاختبارات. عند 11:59 الليلة يتوقف التحدي، ونعود {CASE_STUDY_RETURN_LABEL} بحالات جديدة تنتظركم.
        </p>
        <p className="text-[11px] font-bold text-[#F5D061]">يتوقف التحدي بعد</p>
        <Clock target={CASE_STUDY_PAUSE_AT} now={now} />
      </div>
    </section>
  );
}

export function CaseStudyPauseLock({ now }: { now: number }) {
  return (
    <main className="min-h-screen bg-[#140308] text-white flex items-center justify-center px-4 py-16" dir="rtl">
      <div className="w-full max-w-xl space-y-6 text-center">
        <p className="inline-flex rounded-full bg-[#F5D061] px-4 py-1.5 text-[11px] font-black text-[#630517]">
          استراحة الاختبارات
        </p>
        <h1 className="text-3xl sm:text-4xl font-black leading-tight">تحدي دراسة الحالة متوقف</h1>
        <p className="text-sm sm:text-base font-bold leading-8 text-[#FFF6D6]">
          أخذنا استراحة حتى يركز الجميع على الاختبارات. نعود {CASE_STUDY_RETURN_LABEL}، والحالات الجديدة بانتظاركم.
        </p>
        <p className="text-[11px] font-bold text-[#F5D061]">نعود بعد</p>
        <Clock target={CASE_STUDY_RETURN_AT} now={now} />
        <Link href="/games" className="inline-flex rounded-2xl bg-[#F5D061] px-5 py-3 text-xs font-black text-[#630517]">
          العودة للألعاب والتحديات
        </Link>
      </div>
    </main>
  );
}

export function CaseStudyPauseHint() {
  const access: CaseStudyAccess = caseStudyAccess();
  if (access === 'open') return null;
  const text = access === 'paused'
    ? `متوقف حتى ${CASE_STUDY_RETURN_LABEL}`
    : `يتوقف الليلة 11:59 ويعود ${CASE_STUDY_RETURN_LABEL}`;
  return <span className="mt-1 block text-[11px] font-bold text-[#F5D061]">{text}</span>;
}
