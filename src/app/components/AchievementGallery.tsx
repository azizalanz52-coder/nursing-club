'use client';

import Link from 'next/link';

export interface StudentAchievement {
  id: string;
  studentName?: string;
  studentNames?: string[];
  awardName: string;
  image: string;
  description: string;
  createdAt?: string;
}

export default function AchievementGallery({ items }: { items: StudentAchievement[] }) {
  const count = items.length;

  return (
    <section
      className="relative overflow-hidden border-b border-[#F5D061]/25 bg-gradient-to-br from-[#140308] via-[#3a020c] to-[#630517] py-16 text-[#FFF6D6] sm:py-20"
      dir="rtl"
    >
      <div
        className="pointer-events-none absolute inset-0 opacity-60"
        style={{
          background:
            'radial-gradient(ellipse at 85% 15%, rgba(245,208,97,.22), transparent 40%), radial-gradient(ellipse at 5% 90%, rgba(255,246,214,.08), transparent 45%)',
        }}
      />
      <div className="relative mx-auto max-w-3xl px-6 text-center">
        <p className="text-xs font-bold tracking-[0.18em] text-[#F5D061]">نادي التمريض</p>
        <h2 className="mt-3 text-4xl font-black leading-tight text-white sm:text-5xl">رواق الإنجازات</h2>
        <p className="mx-auto mt-4 max-w-xl text-sm font-medium leading-8 text-[#FFF6D6]/85 sm:text-base">
          مساحة رقمية لعرض إنجازات طلبة كلية التمريض. يُستعرض كل إنجاز داخل الرواق، مع بيان المشاركين وتفاصيله عند الاختيار.
        </p>
        {count > 0 ? (
          <p className="mt-3 text-xs font-bold text-[#F5D061]/90">
            {count} {count === 1 ? 'إنجاز موثّق' : 'إنجازات موثّقة'}
          </p>
        ) : null}
        <Link
          href="/hall"
          className="mt-8 inline-flex min-h-11 items-center gap-2 rounded-full bg-[#F5D061] px-6 text-sm font-black text-[#140308] transition hover:bg-[#fff0b8]"
        >
          الدخول إلى الرواق
          <span aria-hidden="true">←</span>
        </Link>
      </div>
    </section>
  );
}
