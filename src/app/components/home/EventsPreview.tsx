'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { db } from '../../lib/firebase';
import { loadCloudCollection, peekCloudCollection } from '../../lib/cloudCache';
import { closestClubEvents, type ClubEvent } from '../../lib/clubEvents';
import { ClubIcon } from '../icons';
import EventMetaChip from '../EventMetaChip';

export default function EventsPreview() {
  const [eventsList, setEventsList] = useState<ClubEvent[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const cached = peekCloudCollection<ClubEvent>('site_events');
    if (cached) {
      setEventsList(closestClubEvents(cached, 3));
      setLoaded(true);
    }
    void loadCloudCollection<ClubEvent>(db, 'site_events')
      .then((list) => {
        if (!cancelled) setEventsList(closestClubEvents(list, 3));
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
    <section data-home="events" data-rcq-clear="events" className="bg-[#630517] py-10 text-white sm:py-20" dir="rtl">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">

        <div data-home-panel data-home-mobile className="mb-8 flex flex-row items-center justify-between gap-4 sm:mb-14">
          <div className="space-y-3 text-right">
            <span data-home-reveal className="inline-block px-4 py-1.5 rounded-full bg-[#F5D061]/20 text-[#F5D061] text-xs font-black tracking-widest uppercase border border-[#F5D061]/30">
              أنشطة وفعاليات النادي
            </span>
            <h2 data-home-reveal className="text-4xl sm:text-5xl font-black tracking-tight text-white">
              أحدث الفعاليات
            </h2>
            <p data-home-reveal className="text-slate-200 text-sm sm:text-base">
              أقرب ثلاث فعاليات بتاريخها لنادي التمريض بجامعة حفر الباطن.
            </p>
          </div>

          <div data-home-reveal className="shrink-0 self-center">
            <Link
              href="/events"
              className="inline-flex items-center gap-1 whitespace-nowrap rounded-2xl bg-[#F5D061] px-5 py-2.5 text-xs font-black text-[#630517] shadow-lg transition-[filter] hover:brightness-110 sm:px-6 sm:py-3 sm:text-sm"
            >
              عرض كل الفعاليات
              <span aria-hidden>←</span>
            </Link>
          </div>
        </div>

        {!loaded ? (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-3 md:gap-8">
            {[0, 1, 2].map((slot) => (
              <div key={slot} className="min-h-[280px] animate-pulse rounded-3xl border border-[#F5D061]/20 bg-black/20 sm:min-h-[420px]" />
            ))}
          </div>
        ) : eventsList.length === 0 ? (
          <div className="rounded-3xl border border-[#F5D061]/25 bg-black/20 px-6 py-16 text-center space-y-3">
            <p className="text-lg font-black text-white">لا توجد فعاليات حديثة للعرض هنا بعد.</p>
            <p className="text-sm text-amber-50/80">تظهر في هذا القسم آخر ثلاث فعاليات تُنشر من لوحة التحكم.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 md:grid-cols-3 md:gap-8">
            {eventsList.map((event, index) => (
              <div
                key={event.id || `${event.title}-${index}`}
                data-home-card
                data-home-reveal
                className="group relative flex min-h-[280px] flex-col justify-between overflow-hidden rounded-3xl border border-[#F5D061]/30 bg-slate-950 shadow-2xl sm:min-h-[420px]"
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
