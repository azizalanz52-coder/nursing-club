'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { db } from '../../lib/firebase';
import { loadCloudCollection, peekCloudCollection } from '../../lib/cloudCache';
import { latestClubEvents, type ClubEvent } from '../../lib/clubEvents';
import { ClubIcon } from '../icons';
import EventMetaChip from '../EventMetaChip';

export default function EventsPreview() {
  const [eventsList, setEventsList] = useState<ClubEvent[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const cached = peekCloudCollection<ClubEvent>('site_events');
    if (cached) {
      setEventsList(latestClubEvents(cached, 3));
      setLoaded(true);
    }
    void loadCloudCollection<ClubEvent>(db, 'site_events')
      .then((list) => {
        if (!cancelled) setEventsList(latestClubEvents(list, 3));
      })
      .catch((err) => console.error('Error fetching cloud events preview:', err))
      .finally(() => {
        if (!cancelled) setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <section data-home="events" className="py-20 bg-[#630517] text-white" dir="rtl">
      <div className="max-w-7xl mx-auto px-6">

        <div data-home-panel data-home-mobile className="flex flex-row justify-between items-center mb-16 gap-4">
          <div className="space-y-3 text-right">
            <span className="inline-block px-4 py-1.5 rounded-full bg-[#F5D061]/20 text-[#F5D061] text-xs font-black tracking-widest uppercase border border-[#F5D061]/30">
              أنشطة وفعاليات النادي
            </span>
            <h2 className="text-4xl sm:text-5xl font-black tracking-tight text-white">
              أحدث الفعاليات
            </h2>
            <p className="text-slate-200 text-sm sm:text-base">
              آخر ثلاث فعاليات نُشرت لنادي التمريض بجامعة حفر الباطن.
            </p>
          </div>

          <Link
            href="/events"
            className="px-6 py-3 rounded-2xl bg-[#F5D061] text-[#630517] font-black text-xs sm:text-sm shadow-lg hover:brightness-110 transition-all shrink-0"
          >
            عرض كل الفعاليات ←
          </Link>
        </div>

        {!loaded ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {[0, 1, 2].map((slot) => (
              <div key={slot} className="min-h-[420px] rounded-3xl bg-black/20 border border-[#F5D061]/20 animate-pulse" />
            ))}
          </div>
        ) : eventsList.length === 0 ? (
          <div className="rounded-3xl border border-[#F5D061]/25 bg-black/20 px-6 py-16 text-center space-y-3">
            <p className="text-lg font-black text-white">لا توجد فعاليات حديثة للعرض هنا بعد.</p>
            <p className="text-sm text-amber-50/80">تظهر في هذا القسم آخر ثلاث فعاليات تُنشر من لوحة التحكم.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {eventsList.map((event, index) => (
              <div
                key={event.id || `${event.title}-${index}`}
                data-home-card
                className="relative rounded-3xl overflow-hidden shadow-2xl flex flex-col justify-between group min-h-[420px] bg-slate-950 border border-[#F5D061]/30 transition-all hover:scale-[1.02]"
              >
                <div className="absolute inset-0 z-0 overflow-hidden bg-slate-950">
                  <img
                    src={event.poster && event.poster.trim() !== "" ? event.poster : "/header-banner.png"}
                    alt={event.title}
                    data-home-photo
                    className="w-full h-full object-cover opacity-80 group-hover:scale-105 transition-transform duration-700"
                    onError={(e) => {
                      (e.target as HTMLImageElement).src = "/header-banner.png";
                    }}
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/75 to-slate-950/40" />
                </div>

                <div className="relative z-10 p-6 flex justify-end">
                  <span className={`px-4 py-1.5 rounded-full text-xs font-black shadow-lg ${
                    event.status === 'upcoming' || event.status === 'قريباً'
                      ? 'bg-[#F5D061] text-slate-950'
                      : 'bg-slate-800 text-slate-200 border border-slate-700'
                  }`}>
                    {event.status === 'upcoming' || event.status === 'قريباً' ? (
                      <span className="inline-flex items-center gap-1.5"><ClubIcon name="clock" size={12} /> قريبًا</span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5"><ClubIcon name="check" size={12} /> انتهت</span>
                    )}
                  </span>
                </div>

                <div className="relative z-10 p-6 space-y-4 flex-1 flex flex-col justify-end text-right">
                  <div className="space-y-2">
                    <h3 className="text-xl sm:text-2xl font-black text-white group-hover:text-[#F5D061] transition-colors line-clamp-1 drop-shadow-md">
                      {event.title}
                    </h3>
                    {event.description && (
                      <p className="text-slate-200 text-xs sm:text-sm line-clamp-2 leading-relaxed drop-shadow">
                        {event.description}
                      </p>
                    )}
                  </div>

                  <div className="pt-3 border-t border-white/20 space-y-2">
                    <EventMetaChip icon="mapPin" value={event.location} />
                    <EventMetaChip icon="calendar" value={event.date} />
                  </div>
                </div>

              </div>
            ))}
          </div>
        )}

      </div>
    </section>
  );
}
