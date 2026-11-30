'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
  type MotionValue,
} from 'framer-motion';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { loadCloudCollection, peekCloudCollection } from '../lib/cloudCache';
import type { ClubEvent } from '../lib/clubEvents';
import {
  DEFAULT_HERO_CARDS,
  HERO_CARDS_DOC,
  fallbackHeroCards,
  normalizeHeroCards,
  resolveStoredHeroCards,
  type HeroCard,
} from '../lib/heroCards';

type TunnelItem = HeroCard;

interface TunnelCardData {
  item: TunnelItem;
  angleCos: number;
  angleSin: number;
  radiusFactorX: number;
  radiusFactorY: number;
  rotationZ: number;
  index: number;
}

function layoutCards(items: TunnelItem[]): TunnelCardData[] {
  const deck = normalizeHeroCards(items);
  return deck.map((item, i) => {
    const goldenAngle = i * 137.5 * (Math.PI / 180);
    return {
      item,
      angleCos: Math.cos(goldenAngle),
      angleSin: Math.sin(goldenAngle),
      radiusFactorX: 0.28 + (i % 3) * 0.08,
      radiusFactorY: 0.26 + (i % 2) * 0.09,
      rotationZ: (i % 2 === 0 ? 1 : -1) * (3 + (i % 5) * 2),
      index: i,
    };
  });
}

const SPRING = { stiffness: 60, damping: 25, mass: 0.5 };

function useCameraParallax(enabled: boolean) {
  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const x = useSpring(rawX, SPRING);
  const y = useSpring(rawY, SPRING);

  useEffect(() => {
    if (!enabled) return;
    const onMove = (event: PointerEvent) => {
      rawX.set((event.clientX / window.innerWidth - 0.5) * 2);
      rawY.set((event.clientY / window.innerHeight - 0.5) * 2);
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, [enabled, rawX, rawY]);

  return { x, y };
}

function TunnelCard({
  card,
  clock,
  pointer,
  total,
  stage,
}: {
  card: TunnelCardData;
  clock: MotionValue<number>;
  pointer: { x: MotionValue<number>; y: MotionValue<number> };
  total: number;
  stage: { width: number; height: number; isMobile: boolean };
}) {
  const localProgress = useTransform(clock, (time) => (time - card.index / total + 1) % 1);
  const farZ = stage.isMobile ? -1100 : -1600;
  const nearZ = stage.isMobile ? 280 : 420;
  const z = useTransform(localProgress, [0, 1], [farZ, nearZ]);
  const opacity = useTransform(localProgress, [0, 0.14, 0.78, 0.96], [0, 1, 1, 0]);
  const cardWidth = stage.isMobile
    ? Math.max(128, Math.min(176, stage.width * 0.38))
    : Math.max(180, Math.min(260, stage.width * 0.18));
  const baseX = card.angleCos * (stage.width * card.radiusFactorX);
  const baseY = card.angleSin * (stage.height * card.radiusFactorY);
  const pan = stage.isMobile ? 16 : 40;

  const transform = useTransform([z, pointer.x, pointer.y], ([currZ, px, py]: number[]) => {
    const offsetX = baseX - px * pan;
    const offsetY = baseY - py * pan;
    return `translate3d(calc(-50% + ${offsetX}px), calc(-50% + ${offsetY}px), ${currZ}px) rotateZ(${card.rotationZ}deg)`;
  });

  return (
    <motion.div
      style={{ width: cardWidth, transform, opacity, zIndex: card.index + 1 }}
      className="pointer-events-none absolute left-1/2 top-1/2 aspect-[4/5] select-none"
    >
      <div className="relative h-full w-full overflow-hidden rounded-2xl bg-[#3a020c] shadow-2xl shadow-black/50 ring-1 ring-[#F5D061]/30">
        <img src={card.item.src} alt="" draggable={false} className="h-full w-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#1a0208]/85 via-transparent to-transparent" />
        <span className="absolute inset-x-0 bottom-0 line-clamp-2 p-4 text-sm font-black leading-snug text-[#FFF6D6]">{card.item.title}</span>
      </div>
    </motion.div>
  );
}

export default function Hero() {
  const rootRef = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  const [stage, setStage] = useState({ width: 1200, height: 760, isMobile: false });
  const [cards, setCards] = useState<TunnelCardData[]>(() => layoutCards(DEFAULT_HERO_CARDS));
  const clock = useMotionValue(0);
  const pointer = useCameraParallax(!reduce);

  useEffect(() => {
    const node = rootRef.current;
    if (!node) return;
    const measure = () => {
      const box = node.getBoundingClientRect();
      setStage({
        width: box.width || window.innerWidth,
        height: box.height || window.innerHeight,
        isMobile: window.innerWidth < 768,
      });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (reduce) {
      clock.set(0.42);
      return;
    }
    let frame = 0;
    const started = performance.now();
    const tick = (now: number) => {
      clock.set(((now - started) / 16000) % 1);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [clock, reduce]);

  const [cycle, setCycle] = useState(0);
  const [leaving, setLeaving] = useState(false);
  const [armed, setArmed] = useState(false);
  const [motionMobile, setMotionMobile] = useState(false);

  useEffect(() => {
    if (reduce === true) {
      setArmed(true);
      return;
    }
    const splash = window.sessionStorage.getItem('nurs_splash_seen') !== '1';
    const timer = window.setTimeout(() => {
      setMotionMobile(window.innerWidth < 768);
      setArmed(true);
    }, splash ? 2500 : 30);
    return () => window.clearTimeout(timer);
  }, [reduce]);

  useEffect(() => {
    if (!armed || reduce === true) return;
    let cancelled = false;
    let timer = 0;
    const arm = () => {
      timer = window.setTimeout(() => {
        if (cancelled) return;
        setLeaving(true);
        timer = window.setTimeout(() => {
          if (cancelled) return;
          setLeaving(false);
          setCycle((value) => value + 1);
          arm();
        }, 1600);
      }, 22000);
    };
    arm();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [armed, reduce]);

  useEffect(() => {
    let saved: HeroCard[] | null = null;
    let configured = false;
    let settingsReady = false;
    let eventsReady = false;
    let events: ClubEvent[] = [];

    const publish = () => {
      if (!settingsReady) return;
      if (configured) {
        setCards(layoutCards(saved || []));
        return;
      }
      if (!eventsReady) return;
      setCards(layoutCards(fallbackHeroCards(events)));
    };

    const unsub = onSnapshot(
      doc(db, HERO_CARDS_DOC[0], HERO_CARDS_DOC[1]),
      (snap) => {
        void (async () => {
          settingsReady = true;
          configured = snap.exists();
          saved = configured ? await resolveStoredHeroCards(db, snap.data()?.cards) : null;
          publish();
        })();
      },
      () => {
        settingsReady = true;
        configured = false;
        publish();
      }
    );

    const applyEvents = (list: ClubEvent[]) => {
      eventsReady = true;
      events = list;
      publish();
    };
    const cached = peekCloudCollection<ClubEvent>('site_events');
    if (cached) applyEvents(cached);
    void loadCloudCollection<ClubEvent>(db, 'site_events')
      .then(applyEvents)
      .catch(() => applyEvents([]));

    return () => unsub();
  }, []);

  const textEase = [0.22, 1, 0.36, 1] as const;
  const textDur = reduce === true ? 0 : leaving ? 1.5 : motionMobile ? 1.35 : 2.1;
  const textDelay = (step: number) => {
    if (!armed || leaving || reduce === true) return 0;
    const steps = motionMobile ? [0, 0.55, 1.1, 1.55, 2, 2.45] : [0.35, 0.95, 1.6, 2.2, 2.75, 3.3];
    return steps[step] ?? 0;
  };

  return (
    <section
      ref={rootRef}
      dir="rtl"
      className="relative h-[calc(100svh-4.5rem)] min-h-[640px] w-full overflow-hidden bg-[#140308] text-[#FFF6D6]"
      style={{ perspective: stage.isMobile ? '900px' : '1200px' }}
    >
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(rgba(245,208,97,0.22)_1px,transparent_1px)] [background-size:28px_28px] [mask-image:radial-gradient(ellipse_70%_70%_at_50%_50%,#000_50%,transparent_100%)] opacity-50" />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(99,5,23,0.2)_0%,rgba(20,3,8,0.2)_55%,#140308_100%)]" />
      <div className="pointer-events-none absolute left-1/2 top-1/2 h-[46vmin] w-[46vmin] -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#F5D061]/25" />
      <div className="pointer-events-none absolute left-1/2 top-1/2 h-[74vmin] w-[74vmin] -translate-x-1/2 -translate-y-1/2 rounded-full border border-dashed border-[#F5D061]/15" />

      <div className="pointer-events-none absolute left-1/2 top-1/2 z-10 h-[32vmin] w-[min(260px,52vw)] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(20,3,8,0.28)_0%,rgba(20,3,8,0.08)_42%,transparent_70%)]" />
      <div key={cycle} className="pointer-events-none relative z-30 flex h-full flex-col items-center justify-center px-6 text-center">
        <motion.p
          initial={{ opacity: 0, y: 18 }}
          animate={reduce === true || (armed && !leaving) ? { opacity: 1, y: 0 } : { opacity: 0, y: leaving ? -10 : 18 }}
          transition={{ duration: textDur, delay: textDelay(0), ease: textEase }}
          style={!armed && reduce !== true ? { opacity: 0 } : undefined}
          className="mb-4 max-w-full whitespace-nowrap px-4 text-sm font-black text-[#F5D061] sm:text-base"
        >
          جامعة حفر الباطن
        </motion.p>
        <h1 className="overflow-visible text-5xl font-black leading-[1.7] text-[#FFF6D6] drop-shadow-[0_10px_28px_rgba(0,0,0,0.75)] sm:text-8xl sm:leading-[1.5] md:text-9xl">
          <motion.span
            style={!armed && reduce !== true ? { opacity: 0 } : undefined}
            className="block overflow-visible px-3 pb-3 pt-1"
            initial={{ opacity: 0, y: 28 }}
            animate={reduce === true || (armed && !leaving) ? { opacity: 1, y: 0 } : { opacity: 0, y: leaving ? -14 : 28 }}
            transition={{ duration: textDur, delay: textDelay(1), ease: textEase }}
          >
            نادي
          </motion.span>
          <motion.span
            style={!armed && reduce !== true ? { opacity: 0 } : undefined}
            className="block overflow-visible px-3 pb-4 pt-1 text-[#F5D061]"
            initial={{ opacity: 0, y: 28 }}
            animate={reduce === true || (armed && !leaving) ? { opacity: 1, y: 0 } : { opacity: 0, y: leaving ? -14 : 28 }}
            transition={{ duration: textDur, delay: textDelay(2), ease: textEase }}
          >
            التمريض
          </motion.span>
        </h1>
        <motion.span
          aria-hidden
          initial={{ scaleX: 0, opacity: 0 }}
          animate={reduce === true || (armed && !leaving) ? { scaleX: 1, opacity: 1 } : { scaleX: 0, opacity: 0 }}
          transition={{ duration: textDur, delay: textDelay(3), ease: textEase }}
          className="mt-4 h-1 w-24 origin-center rounded-full bg-[#F5D061]"
        />
        <motion.p
          initial={{ opacity: 0, y: 16 }}
          animate={reduce === true || (armed && !leaving) ? { opacity: 1, y: 0 } : { opacity: 0, y: leaving ? -10 : 16 }}
          transition={{ duration: textDur, delay: textDelay(4), ease: textEase }}
          className="mt-5 max-w-xl px-1 text-base font-bold leading-relaxed text-[#FFF6D6] drop-shadow-[0_4px_16px_rgba(0,0,0,0.9)] sm:text-2xl"
        >
          معرفة تُصقل، وقيادة تُبنى، وأثر يصنعه طلبة كلية التمريض.
        </motion.p>
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={reduce === true || (armed && !leaving) ? { opacity: 1, y: 0 } : { opacity: 0, y: leaving ? -8 : 14 }}
          transition={{ duration: textDur, delay: textDelay(5), ease: textEase }}
        >
          <Link
            href="/discover"
            className="pointer-events-auto mt-8 inline-flex rounded-full bg-[#F5D061] px-9 py-3.5 text-base font-black text-[#3b020b] shadow-[0_12px_40px_rgba(245,208,97,0.28)] transition hover:brightness-105"
          >
            اكتشف النادي
          </Link>
        </motion.div>
      </div>

      <div className="pointer-events-none absolute inset-0" style={{ transformStyle: 'preserve-3d' }}>
        {cards.map((card) => (
          <TunnelCard
            key={card.item.id}
            card={card}
            clock={clock}
            pointer={pointer}
            total={cards.length}
            stage={stage}
          />
        ))}
      </div>
    </section>
  );
}
