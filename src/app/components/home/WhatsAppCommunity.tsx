'use client';

import React from 'react';
import { ClubIcon, SocialIcon } from '../icons';

export default function WhatsAppCommunity() {
  // يمكنك استبدال هذا الرابط برابط مجتمع الواتساب الخاص بكم
  const communityLink = "https://chat.whatsapp.com/Hz2RnzkW0oEHh1vvttSiPF";

  return (
    <section data-home-mobile className="relative overflow-hidden bg-gradient-to-br from-[#630517] via-[#4d0312] to-[#31010a] py-10 sm:py-16" dir="rtl">
      <div className="pointer-events-none absolute left-1/2 top-1/2 h-[420px] w-[420px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#F5D061]/10 blur-[120px]" />

      <div className="relative z-10 mx-auto max-w-5xl px-4 sm:px-6">
        
        <div data-home-panel data-rcq-clear="whatsapp" className="relative space-y-5 overflow-hidden rounded-3xl border-2 border-[#D4AF37]/70 bg-gradient-to-r from-[#630517] via-[#850E24] to-[#630517] p-6 text-center text-white shadow-[0_16px_36px_rgba(0,0,0,0.22)] sm:space-y-6 sm:p-10">
          
          {/* شارة علوية */}
          <div data-home-reveal className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-white/10 backdrop-blur-md border border-[#D4AF37]/40 text-[#D4AF37] text-xs sm:text-sm font-black tracking-widest uppercase shadow-lg">
            <ClubIcon name="bell" size={14} />
            <span>مجتمع الكلية على واتساب</span>
          </div>

          {/* العنوان الرئيسي */}
          <div className="space-y-3">
            <h2 data-home-reveal className="text-3xl sm:text-4xl lg:text-5xl font-black text-white tracking-tight drop-shadow-md">
              انضم إلى مجتمع التمريض الرسمي على الواتساب
            </h2>
            <p data-home-reveal className="max-w-2xl mx-auto text-sm sm:text-base text-amber-50/90 leading-relaxed font-medium">
              إعلانات الكلية والتنبيهات الأكاديمية لكل الدفعات تصل هنا.
            </p>
          </div>

          {/* زر الانضمام الفخم */}
          <div data-home-reveal className="pt-1">
            <a
              href={communityLink}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-3 bg-emerald-500 hover:bg-emerald-600 text-white font-black px-10 py-4 rounded-full shadow-xl shadow-emerald-900/30 hover:scale-105 active:scale-95 transition-all duration-300 text-base sm:text-lg cursor-pointer"
            >
              <SocialIcon name="whatsapp" size={20} title="واتساب" />
              <span>انضم للمجتمع الرسمي</span>
            </a>
          </div>

          <p data-home-reveal className="text-xs text-amber-100/70 font-semibold">
            لكل دفعات كلية التمريض
          </p>

        </div>

      </div>
    </section>
  );
}