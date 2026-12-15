'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { db } from '../lib/firebase';
import { loadCloudCollection, peekCloudCollection } from '../lib/cloudCache';
import { DISCOVER_GALLERY_FILES_COL, eventGalleryUrls, mapDiscoverGalleryFile, visibleGalleryAlbums, type DiscoverGalleryFile } from '../lib/discoverGallery';
import GalleryPhoto from '../components/GalleryPhoto';
import { type StudentAchievement } from '../components/AchievementGallery';
import DiscoverSummaryCarousel from '../components/DiscoverSummaryCarousel';
import DiscoverIdentity from '../components/DiscoverIdentity';
import DiscoverPartners from '../components/DiscoverPartners';
import HallExperience from '../components/HallExperience';

const DEFAULT_PASSION_SLIDES = [
  {
    id: '1',
    image: '/header-banner.png',
    quote: '«التمريض ليس مجرد مهنة، بل هو فن وعِلم يلامس حياة الإنسان في أصعب لحظاته.»'
  },
  {
    id: '2',
    image: '/logo.png',
    quote: '«بالعطاء المستمر والعمل الجماعي نصنع أثراً يخلده الزمن في قلوب المجتمع.»'
  },
  {
    id: '3',
    image: '/header-banner.png',
    quote: '«نطمح لأن نكون المنارة التي تضيء دروب التميز لكل ممرض وممرضة في جامعة حفر الباطن.»'
  }
];

const DEFAULT_DISCOVER_EVENTS = [
  {
    id: '1',
    title: 'ملتقى التمريض السنوي التفاعلي',
    category: 'أنشطة كبرى',
    description: 'ملتقى شامل يستعرض أحدث الممارسات التمريضية وورش العمل التطبيقية لطلاب وطالبات الكلية.',
    images: ['/header-banner.png', '/logo.png']
  },
  {
    id: '2',
    title: 'حملة القياسات الحيوية والتثقيف الصحي',
    category: 'خدمة المجتمع',
    description: 'فعالية توعوية ميدانية لقياس العلامات الحيوية وتقديم الاستشارات للزوار.',
    images: ['/logo.png', '/header-banner.png']
  },
  {
    id: '3',
    title: 'ورشة الإسعافات الأولية المتقدمة',
    category: 'ورش تدريبية',
    description: 'دورة تدريبية مكثفة بالتعاون مع الكوادر الطبية المتخصصة لتمكين الأعضاء من التعامل مع الحالات الحرجة.',
    images: ['/header-banner.png', '/logo.png']
  }
];

const DEFAULT_PARTNERS: Array<{
  id: string;
  name: string;
  category: string;
  logo: string;
  websiteUrl?: string;
  offerType?: string;
  offerCode?: string;
}> = [];

interface PartnerItem {
  id: string;
  name: string;
  category: string;
  logo: string;
  websiteUrl?: string;
  offerType?: string;
  offerCode?: string;
}

function Reveal({
  children,
  className = '',
  delay = 0,
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        setShown(true);
        io.disconnect();
      },
      { threshold: 0, rootMargin: '160px 0px 160px 0px' }
    );
    io.observe(el);
    const fallback = window.setTimeout(() => setShown(true), 180);
    return () => {
      io.disconnect();
      window.clearTimeout(fallback);
    };
  }, []);

  return (
    <div
      ref={ref}
      className={`discover-reveal ${shown ? 'is-in' : ''} ${className}`}
      style={{ transitionDelay: `${delay}ms` }}
    >
      {children}
    </div>
  );
}

export default function DiscoverPage() {
  const [currentSlide, setCurrentSlide] = useState(0);
  const [passionSlides, setPassionSlides] = useState(DEFAULT_PASSION_SLIDES);
  const [discoverEvents, setDiscoverEvents] = useState(DEFAULT_DISCOVER_EVENTS);
  const [galleryFiles, setGalleryFiles] = useState<DiscoverGalleryFile[]>([]);
  const [clubEvents, setClubEvents] = useState<Array<{ id: string; title: string; description?: string; date?: string; poster?: string }>>([]);
  const [partners, setPartners] = useState<PartnerItem[]>(DEFAULT_PARTNERS);
  const [studentAchievements, setStudentAchievements] = useState<StudentAchievement[]>([]);
  const [selectedEvent, setSelectedEvent] = useState<(typeof DEFAULT_DISCOVER_EVENTS)[number] | null>(null);

  useEffect(() => {
    if (passionSlides.length < 2) return;
    const timer = setInterval(() => {
      setCurrentSlide((prev) => (prev + 1) % passionSlides.length);
    }, 4500);
    return () => clearInterval(timer);
  }, [passionSlides.length]);

  useEffect(() => {
    const hash = window.location.hash.replace('#', '');
    if (!hash) return;
    const t = window.setTimeout(() => {
      document.getElementById(hash)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
    return () => window.clearTimeout(t);
  }, []);

  useEffect(() => {
    let cancelled = false;

    const cachedPassion = peekCloudCollection<(typeof DEFAULT_PASSION_SLIDES)[number]>('site_passion_slides');
    const cachedDiscover = peekCloudCollection<(typeof DEFAULT_DISCOVER_EVENTS)[number]>('site_discover_events');
    const cachedPartners = peekCloudCollection<PartnerItem>('site_partners');
    const cachedAchievements = peekCloudCollection<StudentAchievement>('student_achievements');
    if (cachedPassion?.length) setPassionSlides(cachedPassion);
    if (cachedDiscover?.length) setDiscoverEvents(cachedDiscover);
    if (cachedPartners?.length) setPartners(cachedPartners);
    if (cachedAchievements) setStudentAchievements(cachedAchievements);

    const applyIfReady = <T,>(rows: T[], setRows: (next: T[]) => void) => {
      if (!cancelled && rows.length > 0) setRows(rows);
    };

    void loadCloudCollection<(typeof DEFAULT_PASSION_SLIDES)[number]>(db, 'site_passion_slides', {
      mapDoc: (id, data) => ({
        id,
        image: String(data.image || '/header-banner.png'),
        quote: String(data.quote || ''),
      }),
    }).then((rows) => applyIfReady(rows, setPassionSlides)).catch(() => {});

    void loadCloudCollection<(typeof DEFAULT_DISCOVER_EVENTS)[number]>(db, 'site_discover_events', {
      mapDoc: (id, data) => ({
        id,
        title: String(data.title || 'فعالية'),
        category: String(data.category || ''),
        description: String(data.description || ''),
        images: Array.isArray(data.images) && data.images.length ? (data.images as string[]) : ['/header-banner.png'],
      }),
    }).then((rows) => applyIfReady(rows, setDiscoverEvents)).catch(() => {});

    void loadCloudCollection<PartnerItem>(db, 'site_partners')
      .then((rows) => applyIfReady(rows, setPartners))
      .catch(() => {});

    void loadCloudCollection<StudentAchievement>(db, 'student_achievements')
      .then((rows) => {
        if (!cancelled) setStudentAchievements(rows);
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    void loadCloudCollection<DiscoverGalleryFile>(db, DISCOVER_GALLERY_FILES_COL, {
      mapDoc: (id, data) => mapDiscoverGalleryFile(id, data),
    }).then((rows) => {
      if (!cancelled) setGalleryFiles([...rows].sort((a, b) => b.createdAt - a.createdAt));
    }).catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    void loadCloudCollection<{ id: string; title?: string; description?: string; date?: string; poster?: string }>(db, 'site_events')
      .then((rows) => {
        if (cancelled) return;
        setClubEvents(rows.map((row) => ({
          id: row.id,
          title: String(row.title || '').trim(),
          description: String(row.description || ''),
          date: String(row.date || ''),
          poster: String(row.poster || ''),
        })).filter((event) => event.title));
      })
      .catch(() => {
        if (!cancelled) setClubEvents([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const slideCount = Math.max(passionSlides.length, 1);
  const activeSlide = passionSlides[currentSlide % slideCount] || passionSlides[0];

  const getCategoryPriority = (category: string = '') => {
    const cat = category.trim();
    if (cat.includes('إستراتيجي') || cat.includes('استراتيجي') || cat.includes('ماسي')) return 1;
    if (cat.includes('ذهبي')) return 2;
    if (cat.includes('فضي')) return 3;
    if (cat.includes('برونزي')) return 4;
    return 5;
  };

  const sortedPartners = [...partners].sort((a, b) => {
    return getCategoryPriority(a.category) - getCategoryPriority(b.category);
  });

  const goldAndStrategic = sortedPartners.filter((p) => getCategoryPriority(p.category) <= 2);
  const silverPartners = sortedPartners.filter((p) => getCategoryPriority(p.category) === 3);
  const bronzeAndOthers = sortedPartners.filter((p) => getCategoryPriority(p.category) >= 4);
  const galleryAlbums = visibleGalleryAlbums(discoverEvents, clubEvents, galleryFiles);

  return (
    <main className="min-h-screen bg-slate-50 text-slate-800 selection:bg-[#630517] selection:text-[#F5D061]" dir="rtl">
      <DiscoverSummaryCarousel />

      <DiscoverIdentity
        activeSlide={activeSlide}
        passionSlides={passionSlides}
        currentSlide={currentSlide}
        setCurrentSlide={setCurrentSlide}
      />

      <section
        id="discover-hall"
        className="relative overflow-hidden border-b border-[#F5D061]/25 bg-gradient-to-b from-[#140308] via-[#3a020c] to-[#630517] px-3 py-10 text-[#FFF6D6] sm:px-6 sm:py-14 md:px-8 scroll-mt-24"
      >
        <div className="relative mx-auto mb-6 max-w-3xl text-center md:mb-8">
          <p className="text-xs font-bold tracking-[0.18em] text-[#F5D061]">نادي التمريض</p>
          <h2 className="mt-3 text-3xl font-black leading-tight text-white sm:text-4xl md:text-5xl">رواق الإنجازات</h2>
          {studentAchievements.length > 0 ? (
            <p className="mt-3 text-xs font-bold text-[#F5D061]/90">
              {studentAchievements.length}{' '}
              {studentAchievements.length === 1 ? 'إنجاز موثّق' : 'إنجازات موثّقة'}
            </p>
          ) : null}
        </div>
        <HallExperience embedded items={studentAchievements} />
      </section>

      <section id="discover-events" className="py-20 bg-slate-100/70 border-t border-slate-200 overflow-hidden scroll-mt-24">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <Reveal className="text-center max-w-2xl mx-auto mb-16 space-y-4">
            <span className="inline-block px-4 py-1.5 rounded-full bg-[#630517]/10 border border-[#630517]/20 text-[#630517] text-xs font-extrabold tracking-widest uppercase">
              معرض الأنشطة
            </span>
            <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-900">
              لقطات من فعالياتنا وبرامجنا
            </h2>
            <p className="text-slate-600 text-sm">اضغط على أي فعالية لاستعراض معرض الصور الكامل المرفوع سحابياً</p>
          </Reveal>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {galleryAlbums.map((event, index) => {
              const photos = eventGalleryUrls(event.images, galleryFiles, event.id, event.title);
              const coverImage = photos[0] || (event.images && event.images[0]) || '/header-banner.png';
              return (
                <Reveal key={event.id} delay={index * 90}>
                  <button
                    type="button"
                    onClick={() => setSelectedEvent(event)}
                    className="group relative h-80 w-full rounded-3xl overflow-hidden border border-slate-200 bg-slate-950 shadow-md transition-all duration-300 hover:shadow-2xl hover:scale-[1.02] cursor-pointer text-right"
                  >
                    <div className="absolute inset-0">
                      <img
                        src={coverImage}
                        alt={event.title}
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover opacity-85 group-hover:scale-110 transition-transform duration-700"
                        onError={(e) => {
                          (e.target as HTMLImageElement).src = '/header-banner.png';
                        }}
                      />
                    </div>
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/40 to-transparent z-10" />

                    <div className="absolute bottom-0 right-0 left-0 p-6 z-20 space-y-2 text-right">
                      <span className="inline-block px-3 py-1 rounded-full bg-[#F5D061] text-[#630517] font-bold text-xs shadow">
                        {event.category || 'فعالية'} • {photos.length || event.images?.length || 0} صور
                      </span>
                      <h4 className="text-xl font-black text-white leading-tight drop-shadow-md">{event.title}</h4>
                      <p className="text-xs text-amber-50/90 font-medium line-clamp-1 drop-shadow">{event.description}</p>
                    </div>
                  </button>
                </Reveal>
              );
            })}
          </div>
        </div>
      </section>

      {selectedEvent && (() => {
        const live = discoverEvents.find((event) => event.id === selectedEvent.id) || selectedEvent;
        const galleryPhotos = eventGalleryUrls(live.images, galleryFiles, live.id, live.title);
        const shownPhotos = galleryPhotos.length ? galleryPhotos : (live.images || []);
        return (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
          <div className="bg-white w-full max-w-5xl rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]">
            <div className="bg-[#630517] text-white p-6 flex justify-between items-center border-b border-[#F5D061]/20">
              <div>
                <span className="text-xs text-[#F5D061] font-bold">{selectedEvent.category}</span>
                <h3 className="text-xl sm:text-2xl font-black text-white">{selectedEvent.title}</h3>
              </div>
              <button
                type="button"
                aria-label="إغلاق المعرض"
                onClick={() => setSelectedEvent(null)}
                className="w-10 h-10 rounded-full bg-white/10 hover:bg-white/20 text-white font-black flex items-center justify-center transition-all cursor-pointer text-lg"
              >
                ✕
              </button>
            </div>

            <div className="p-6 sm:p-8 overflow-y-auto space-y-6">
              <p className="text-slate-700 text-sm sm:text-base font-medium leading-relaxed bg-slate-50 p-4 rounded-2xl border border-slate-200">
                {selectedEvent.description}
              </p>

              <div>
                <h4 className="font-extrabold text-slate-900 text-lg mb-4">معرض الصور ({shownPhotos.length} صورة)</h4>
                <div className="columns-1 sm:columns-2 lg:columns-3 gap-4">
                  {shownPhotos.map((img, idx) => {
                    const isVideo = img.startsWith('data:video') || /\.(mp4|webm|mov|m4v)(\?|$)/i.test(img);
                    return (
                      <figure key={`${img}-${idx}`} className="relative mb-4 break-inside-avoid">
                        {isVideo ? (
                          <video
                            src={img}
                            controls
                            className="w-full h-auto rounded-2xl border border-slate-200 shadow-sm bg-slate-950"
                          />
                        ) : (
                          <GalleryPhoto
                            src={img}
                            alt={`${selectedEvent.title} ${idx + 1}`}
                            className="w-full h-auto rounded-2xl border border-slate-200 shadow-sm bg-slate-100"
                          />
                        )}
                        <div className="absolute top-3 right-3 bg-black/60 text-[#F5D061] px-2.5 py-1 rounded-lg text-xs font-black">
                          #{idx + 1}
                        </div>
                      </figure>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="p-4 bg-slate-100 border-t border-slate-200 text-center">
              <button
                type="button"
                onClick={() => setSelectedEvent(null)}
                className="px-6 py-2.5 rounded-xl bg-[#630517] text-[#F5D061] font-black text-xs shadow hover:brightness-110 cursor-pointer"
              >
                إغلاق المعرض
              </button>
            </div>
          </div>
        </div>
        );
      })()}

      <DiscoverPartners
        gold={goldAndStrategic}
        silver={silverPartners}
        bronze={bronzeAndOthers.length ? bronzeAndOthers : (goldAndStrategic.length || silverPartners.length ? [] : sortedPartners)}
      />

      <div className="py-12 text-center bg-slate-50 border-t border-slate-200">
        <Link
          href="/"
          className="inline-block bg-[#630517] text-[#F5D061] px-8 py-3.5 rounded-full font-black text-sm hover:brightness-110 hover:scale-105 transition-all shadow-lg"
        >
          العودة للرئيسية
        </Link>
      </div>
    </main>
  );
}
