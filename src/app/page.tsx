'use client';

import React from 'react';
import Link from 'next/link';
import Hero from "./components/Hero";
import HomeScroll from "./components/home/HomeScroll";
import About from "./components/home/About";
import SponsorsStrip from "./components/home/SponsorsStrip";
import EventsPreview from "./components/home/EventsPreview";
import CaseStudyCard from "./components/home/CaseStudyCard";
import WhatsAppCommunity from "./components/home/WhatsAppCommunity";
import SuggestionBox from "./components/home/SuggestionBox";
import Footer from "./components/Footer";
import MonthCelebrationBanner from "./components/MonthCelebrationBanner";
import { ClubIcon, CommitteeIcon } from "./components/icons";

const COMMITTEES = [
  { id: 'design', name: 'التصميم' },
  { id: 'media', name: 'الإعلام' },
  { id: 'events-org', name: 'تنظيم الفعاليات' },
  { id: 'hr', name: 'الموارد البشرية' },
  { id: 'pr', name: 'العلاقات العامة' },
  { id: 'scientific', name: 'المحتوى العلمي' },
  { id: 'quality', name: 'الجودة والتطوير' },
];

const NEWS_TOPICS = [
  { icon: 'calendar' as const, title: 'جداول الاختبارات', text: 'مواعيد دفعات الكلية' },
  { icon: 'book' as const, title: 'مصادر الهيئة', text: 'مراجعة واختبارات الهيئة' },
  { icon: 'newspaper' as const, title: 'تحديثات النادي', text: 'أخبار وتنبيهات مباشرة' },
];
import RcqButton from "./components/RcqButton";

export default function Home() {
  return (
    <main data-home-root>
      <HomeScroll />
      <RcqButton />
      <Hero />
      <SponsorsStrip />
      <MonthCelebrationBanner />
      <About />
      
      {/* قسم الوصول السريع لصفحة الرؤساء والقادة - بتصميم عنابي وذهبي ملوكي متدرج */}
      <section data-home="leaders" data-home-mobile className="relative overflow-hidden border-y-2 border-[#F5D061]/30 bg-gradient-to-br from-[#630517] via-[#4d0312] to-[#31010a] px-4 py-10 text-white shadow-2xl sm:px-6 sm:py-16">
        <div className="pointer-events-none absolute left-1/2 top-1/2 h-[78%] w-[min(760px,92%)] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(245,208,97,0.2)_0%,rgba(245,208,97,0.07)_38%,transparent_70%)]" />
        <div className="pointer-events-none absolute -top-24 -right-24 h-80 w-80 rounded-full bg-[#F5D061]/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-24 h-80 w-80 rounded-full bg-[#F5D061]/5 blur-3xl" />

        <div data-home="leaders-panel" className="relative z-10 mx-auto max-w-4xl space-y-5 text-center sm:space-y-6">
          <span data-home-reveal className="inline-flex items-center gap-2 rounded-full border border-[#F5D061]/30 bg-[#F5D061]/15 px-5 py-2 text-xs font-black text-[#F5D061] shadow-inner backdrop-blur-md">
            <ClubIcon name="crown" size={14} />
            <span>الهيكل القيادي والتنظيمي</span>
          </span>

          <h2 data-home-reveal className="text-3xl font-black leading-tight tracking-tight text-white sm:text-5xl">
            رؤساء وقادة لجان <span className="text-[#F5D061] drop-shadow-md">نادي التمريض</span>
          </h2>

          <p data-home-reveal className="mx-auto max-w-xl text-sm font-medium leading-relaxed text-amber-100/90 sm:text-base">
            تعرف على رئيس النادي ونائبه وقادة اللجان السبع.
          </p>

          <div data-home-reveal className="mx-auto flex max-w-md items-center justify-center gap-3 text-xs font-black text-[#FFF6D6]">
            <span className="rounded-2xl border border-[#F5D061]/35 bg-black/20 px-3 py-2">رئيس النادي</span>
            <span className="h-px w-8 bg-[#F5D061]/60" />
            <span className="rounded-2xl border border-[#F5D061]/35 bg-black/20 px-3 py-2">نائبة الرئيس</span>
          </div>

          <div className="mx-auto flex max-w-3xl flex-wrap justify-center gap-2">
            {COMMITTEES.map((committee) => (
              <span
                key={committee.id}
                data-home-reveal
                className="inline-flex items-center gap-1.5 rounded-full border border-[#F5D061]/30 bg-[#1a0208]/35 px-3 py-1.5 text-[11px] font-bold text-[#FFF6D6]"
              >
                <CommitteeIcon id={committee.id} size={13} />
                {committee.name}
              </span>
            ))}
          </div>

          <div data-home-reveal data-rcq-clear="leaders" className="pt-1">
            <Link
              href="/team"
              className="inline-flex cursor-pointer items-center gap-2.5 rounded-2xl border border-[#F5D061] bg-gradient-to-r from-[#F5D061] via-amber-300 to-[#F5D061] px-8 py-3.5 text-xs font-black text-[#630517] shadow-[0_10px_25px_rgba(245,208,97,0.3)] transition-all hover:scale-105 hover:brightness-110 active:scale-95 sm:py-4 sm:text-sm"
            >
              <ClubIcon name="crown" size={16} />
              <span>استعراض رؤساء وقادة النادي</span>
            </Link>
          </div>
        </div>
      </section>

      <section data-home="newsletter" data-home-mobile className="bg-[#FBF8F1] px-4 py-8 sm:px-6 sm:py-14">
        <div data-home="newsletter-card" data-rcq-clear="newsletter" className="relative mx-auto max-w-4xl overflow-hidden rounded-[28px] border border-[#F5D061]/40 bg-gradient-to-br from-[#3a020c] via-[#630517] to-[#4A030F] p-6 shadow-[0_18px_40px_rgba(99,5,23,0.22)] sm:rounded-[32px] sm:p-10">
          <div className="pointer-events-none absolute -top-20 left-[-8%] h-64 w-64 rounded-full bg-[#F5D061]/15 blur-3xl" />
          <div className="relative z-10 space-y-5 text-center sm:space-y-6">
            <span data-home-reveal className="inline-block rounded-full border border-[#F5D061]/30 bg-[#F5D061]/15 px-4 py-1.5 text-xs font-black text-[#F5D061]">
              النشرة
            </span>
            <h2 data-home-reveal className="text-3xl font-black leading-tight text-white sm:text-5xl">
              النشرة الأسبوعية
            </h2>
            <p data-home-reveal className="mx-auto max-w-xl text-sm leading-relaxed text-amber-50/85">
              جداول اختبارات دفعات كلية التمريض، مصادر اختبار الهيئة، وتحديثات النادي — تُنشر من لوحة التحكم وتصل للطلاب مباشرة.
            </p>
            <div data-home-reveal className="grid gap-2 sm:grid-cols-3">
              {NEWS_TOPICS.map((topic) => (
                <div key={topic.title} className="rounded-2xl border border-[#F5D061]/25 bg-black/20 px-3 py-3 text-right shadow-inner">
                  <span className="mb-2 flex h-9 w-9 items-center justify-center rounded-xl bg-[#F5D061] text-[#630517]">
                    <ClubIcon name={topic.icon} size={16} />
                  </span>
                  <span className="block text-sm font-black text-white">{topic.title}</span>
                  <span className="mt-1 block text-[11px] font-medium text-amber-50/75">{topic.text}</span>
                </div>
              ))}
            </div>
            <div data-home-reveal>
            <Link
              href="/newsletter"
              className="inline-flex items-center gap-2 rounded-2xl bg-[#F5D061] px-8 py-3.5 text-sm font-black text-[#3b020b] shadow-[0_12px_30px_rgba(245,208,97,0.35)] ring-2 ring-[#FFF6D6]/50 transition-[filter] duration-300 hover:brightness-105"
            >
              فتح النشرة
            </Link>
            </div>
          </div>
        </div>
      </section>

      <EventsPreview />
      <CaseStudyCard />
      <WhatsAppCommunity />
      <SuggestionBox />
      <Footer />
    </main>
  );
}