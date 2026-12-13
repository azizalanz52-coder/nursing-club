'use client';

import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';

type Slide = {
  id: string;
  word: string;
  title: string;
  lines: string[];
  color: string;
  href: string;
  cta: string;
};

const SLIDES: Slide[] = [
  {
    id: 'welcome',
    word: 'اكتشف',
    title: 'عن نادي التمريض',
    lines: [
      'الرؤية والرسالة والأهداف',
      'تحت مظلة كلية التمريض',
    ],
    color: '#630517',
    href: '#discover-about',
    cta: 'اطّلع على من نحن',
  },
  {
    id: 'achievements',
    word: 'إنجاز',
    title: 'إنجازاتنا',
    lines: [
      'رواق يعرض إنجازات طلبة الكلية',
      'مع بيان المشاركين وتفاصيل كل إنجاز',
    ],
    color: '#3a020c',
    href: '#discover-hall',
    cta: 'استعرض الرواق',
  },
  {
    id: 'events',
    word: 'فعالية',
    title: 'فعالياتنا',
    lines: [
      'معرض مصوّر لأنشطة النادي وبرامجه',
      'توثيق معتمد تحت مظلة الكلية',
    ],
    color: '#4a0a14',
    href: '#discover-events',
    cta: 'اطّلع على المعرض',
  },
  {
    id: 'sponsors',
    word: 'رعاة',
    title: 'رعاتنا',
    lines: [
      'شركاء يدعمون برامج النادي',
      'رعاة ذهبيون وفضيون وبرونزيون',
    ],
    color: '#1a070a',
    href: '#discover-sponsors',
    cta: 'اطّلع على الرعاة',
  },
];

function mix(a: string, b: string, t: number) {
  const parse = (hex: string) => {
    const h = hex.replace('#', '');
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  };
  const A = parse(a);
  const B = parse(b);
  const c = A.map((v, i) => Math.round(v + (B[i] - v) * t));
  return `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
}

function shade(hex: string, amount: number) {
  const h = hex.replace('#', '');
  const rgb = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  const next = amount < 0
    ? rgb.map((v) => Math.round(v * (1 + amount)))
    : rgb.map((v) => Math.round(v + (255 - v) * amount));
  return `rgb(${next[0]}, ${next[1]}, ${next[2]})`;
}

function ease(t: number) {
  const cx = 0.51;
  const cy = 0;
  const dx = 0;
  const dy = 0.98;
  const sampleX = (u: number) => {
    const inv = 1 - u;
    return 3 * inv * inv * u * cx + 3 * inv * u * u * dx + u * u * u;
  };
  const sampleY = (u: number) => {
    const inv = 1 - u;
    return 3 * inv * inv * u * cy + 3 * inv * u * u * dy + u * u * u;
  };
  let lo = 0;
  let hi = 1;
  let u = t;
  for (let i = 0; i < 24; i += 1) {
    const x = sampleX(u);
    if (Math.abs(x - t) < 1e-5) break;
    if (x < t) lo = u;
    else hi = u;
    u = (lo + hi) / 2;
  }
  return sampleY(u);
}

function inverseEase(y: number) {
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 24; i += 1) {
    const mid = (lo + hi) / 2;
    if (ease(mid) < y) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

export default function DiscoverSummaryCarousel() {
  const rootRef = useRef<HTMLElement>(null);
  const posRef = useRef(0);
  const [pos, setPos] = useState(0);
  const [ready, setReady] = useState(false);
  const [live, setLive] = useState('');
  const animRef = useRef<{ from: number; to: number; start: number } | null>(null);
  const queueRef = useRef<number | null>(null);
  const dragRef = useRef<{ id: number; x: number; startPos: number; active: boolean; trail: Array<{ t: number; x: number }> } | null>(null);
  const timerRef = useRef(0);
  const rafRef = useRef(0);
  const reduceRef = useRef(false);

  const n = SLIDES.length;
  const current = ((Math.round(pos) % n) + n) % n;
  const frac = ((pos % n) + n) % n;
  const a = Math.floor(frac) % n;
  const b = (a + 1) % n;
  const t = frac - Math.floor(frac);

  const gradient = useMemo(() => {
    const stops = [
      [0, -0.28], [0.25, -0.12], [0.45, 0], [0.65, 0.04], [0.85, 0.08], [1, 0.12],
    ] as const;
    return `linear-gradient(180deg, ${stops.map(([p, amount]) => `${shade(mix(SLIDES[a].color, SLIDES[b].color, t), amount)} ${p * 100}%`).join(', ')})`;
  }, [a, b, t]);

  const layout = () => {
    const root = rootRef.current;
    if (!root) return { step: 380, width: 520 };
    const w = root.clientWidth || 1;
    return {
      step: Math.max(w * 0.48, 300),
      width: Math.min(w * 0.78, 560),
    };
  };

  const redraw = (value: number) => {
    posRef.current = value;
    setPos(value);
  };

  const schedule = () => {
    window.clearTimeout(timerRef.current);
    if (reduceRef.current || document.hidden || dragRef.current) return;
    timerRef.current = window.setTimeout(() => {
      if (animRef.current || dragRef.current) return;
      moveTo(Math.round(posRef.current) + 1);
    }, 2000);
  };

  const moveTo = (to: number, from = posRef.current) => {
    if (reduceRef.current) {
      redraw(to);
      animRef.current = null;
      schedule();
      return;
    }
    animRef.current = { from, to, start: performance.now() };
    const tick = (now: number) => {
      const anim = animRef.current;
      if (!anim) return;
      const x = Math.min(1, (now - anim.start) / 1400);
      redraw(anim.from + (anim.to - anim.from) * ease(x));
      if (x < 1) {
        rafRef.current = requestAnimationFrame(tick);
        return;
      }
      redraw(anim.to);
      animRef.current = null;
      const queued = queueRef.current;
      queueRef.current = null;
      if (queued != null) moveTo(anim.to + queued, anim.to);
      else schedule();
    };
    cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(tick);
  };

  const step = (dir: number) => {
    if (dragRef.current) return;
    if (animRef.current) {
      queueRef.current = dir;
      return;
    }
    const next = Math.round(posRef.current) + dir;
    moveTo(next);
    setLive(SLIDES[((next % n) + n) % n].title);
  };

  useEffect(() => {
    reduceRef.current = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setReady(true);
    const start = window.setTimeout(() => schedule(), reduceRef.current ? 0 : 1000);
    const onVis = () => {
      if (document.hidden) window.clearTimeout(timerRef.current);
      else schedule();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      window.clearTimeout(start);
      window.clearTimeout(timerRef.current);
      cancelAnimationFrame(rafRef.current);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, []);

  const isInteractive = (target: EventTarget | null) =>
    target instanceof Element && !!target.closest('a, button, input, textarea, select, label');

  const onPointerDown = (event: ReactPointerEvent<HTMLElement>) => {
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    if (isInteractive(event.target)) return;
    if (animRef.current) {
      animRef.current = null;
      cancelAnimationFrame(rafRef.current);
    }
    window.clearTimeout(timerRef.current);
    queueRef.current = null;
    dragRef.current = {
      id: event.pointerId,
      x: event.clientX,
      startPos: posRef.current,
      active: false,
      trail: [{ t: performance.now(), x: event.clientX }],
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event: ReactPointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.id !== event.pointerId) return;
    const dx = event.clientX - drag.x;
    const { step: stepPx } = layout();
    if (!drag.active) {
      if (Math.abs(dx) < 5) return;
      drag.active = true;
    }
    drag.trail.push({ t: performance.now(), x: event.clientX });
    drag.trail = drag.trail.filter((sample) => performance.now() - sample.t <= 90);
    redraw(drag.startPos + dx / stepPx);
  };

  const onPointerUp = (event: ReactPointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.id !== event.pointerId) return;
    dragRef.current = null;
    if (!drag.active) {
      schedule();
      return;
    }
    const trail = drag.trail;
    let speed = 0;
    if (trail.length >= 2) {
      const first = trail[0];
      const last = trail[trail.length - 1];
      speed = (last.x - first.x) / Math.max(1, last.t - first.t);
    }
    let target = Math.round(posRef.current);
    if (Math.abs(speed) > 0.45) {
      target = speed > 0 ? Math.ceil(posRef.current) : Math.floor(posRef.current);
    }
    const remaining = Math.min(1, Math.abs(target - posRef.current));
    const dir = Math.sign(target - posRef.current) || 1;
    if (reduceRef.current) {
      redraw(target);
      schedule();
      return;
    }
    animRef.current = {
      from: target - dir,
      to: target,
      start: performance.now() - inverseEase(1 - remaining) * 1400,
    };
    const tick = (now: number) => {
      const anim = animRef.current;
      if (!anim) return;
      const x = Math.min(1, (now - anim.start) / 1400);
      redraw(anim.from + (anim.to - anim.from) * ease(x));
      if (x < 1) {
        rafRef.current = requestAnimationFrame(tick);
        return;
      }
      redraw(anim.to);
      animRef.current = null;
      setLive(SLIDES[((Math.round(anim.to) % n) + n) % n].title);
      schedule();
    };
    cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(tick);
  };

  const geo = layout();
  const activeIndex = Math.round(pos);

  return (
    <section
      ref={rootRef}
      className={`ds-hero ${ready ? 'is-ready' : 'is-pending'}`}
      style={{ background: gradient }}
      aria-roledescription="carousel"
      aria-label="ملخص نصي لصفحة اكتشف النادي"
      dir="rtl"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      <style>{DS_CSS}</style>
      <div className="ds-glow" aria-hidden="true" />
      <div className="ds-dots" aria-hidden="true" />
      <h1 className="ds-word" aria-hidden="true">
        <span>{SLIDES[current].word}</span>
      </h1>
      <p className="sr-only">اكتشف نادي التمريض</p>

      <div className="ds-stage">
        {[-1, 0, 1, 2].map((offset) => {
          const i = activeIndex + offset;
          const slide = SLIDES[((i % n) + n) % n];
          const o = i - pos;
          const amount = Math.min(1, Math.abs(o));
          const scale = 1 + (0.58 - 1) * amount;
          const x = o * geo.step;
          const blur = 4.8 * amount;
          const y = amount * 34;
          const active = i === activeIndex;
          return (
            <article
              key={`${slide.id}-${i}`}
              className={`ds-card${active ? ' is-active' : ''}`}
              aria-hidden={!active}
              style={{
                width: geo.width,
                transform: `translate3d(calc(-50% + ${x}px), calc(-50% + ${y}px), 0) scale(${scale})`,
                filter: blur > 0.08 ? `blur(${blur}px)` : 'none',
                opacity: amount > 1.35 ? 0 : 1 - amount * 0.18,
                zIndex: Math.round(20 - amount * 10),
                pointerEvents: active ? 'auto' : 'none',
              }}
            >
              <p className="ds-kicker">{slide.id === 'welcome' ? 'استكشف عالمنا' : 'ملخّص الصفحة'}</p>
              <h2>{slide.title}</h2>
              <ul>
                {slide.lines.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
              {active ? (
                <a className="ds-cta" href={slide.href}>
                  {slide.cta}
                </a>
              ) : null}
            </article>
          );
        })}
      </div>

      <button type="button" className="ds-arrow ds-prev" aria-label="الملخص السابق" onClick={() => step(-1)}>
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M1 8h13.4M9 2.4 14.6 8 9 13.6" /></svg>
      </button>
      <button type="button" className="ds-arrow ds-next" aria-label="الملخص التالي" onClick={() => step(1)}>
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M15 8H1.6M7 2.4 1.4 8 7 13.6" /></svg>
      </button>
      <p className="sr-only" aria-live="polite">{live}</p>
    </section>
  );
}

const DS_CSS = `
.ds-hero {
  position: relative;
  isolation: isolate;
  width: 100%;
  min-height: calc(100dvh - 5rem);
  height: calc(100dvh - 5rem);
  overflow: hidden;
  color: #fff6d6;
  background-color: #630517;
  touch-action: pan-y;
  cursor: grab;
  user-select: none;
}
.ds-hero:active { cursor: grabbing; }
.ds-hero.is-pending .ds-word,
.ds-hero.is-pending .ds-stage,
.ds-hero.is-pending .ds-arrow { opacity: 0; }
.ds-hero.is-ready .ds-word { animation: ds-in .85s cubic-bezier(.22,1,.36,1) both; }
.ds-hero.is-ready .ds-stage { animation: ds-in .85s cubic-bezier(.22,1,.36,1) .06s both; }
.ds-hero.is-ready .ds-arrow { animation: ds-in .85s cubic-bezier(.22,1,.36,1) .15s both; }
@keyframes ds-in {
  from { opacity: 0; translate: 0 16px; }
  to { opacity: 1; translate: 0 0; }
}
.ds-glow {
  position: absolute;
  inset: 0;
  z-index: 0;
  pointer-events: none;
  background:
    radial-gradient(ellipse at 78% 18%, rgba(245,208,97,.2), transparent 42%),
    radial-gradient(ellipse at 12% 88%, rgba(255,246,214,.08), transparent 48%);
}
.ds-dots {
  position: absolute;
  inset: 0 0 auto;
  height: 42%;
  z-index: 0;
  pointer-events: none;
  background-image: radial-gradient(circle, rgba(245,208,97,.28) 0 1.15px, transparent 1.75px);
  background-size: 34px 30px;
  background-position: center 24px;
  -webkit-mask-image: linear-gradient(#000 25%, transparent);
  mask-image: linear-gradient(#000 25%, transparent);
}
.ds-word {
  position: absolute;
  z-index: 1;
  left: 50%;
  top: 11%;
  transform: translateX(-50%);
  margin: 0;
  width: min(94vw, 1100px);
  text-align: center;
  font-size: clamp(3.8rem, 17vw, 9.8rem);
  font-weight: 900;
  line-height: .88;
  letter-spacing: -.04em;
  color: rgba(255,246,214,.2);
  pointer-events: none;
  user-select: none;
}
.ds-stage {
  position: absolute;
  inset: 0;
  z-index: 2;
  pointer-events: none;
}
.ds-card {
  position: absolute;
  left: 50%;
  top: 52%;
  padding: 1.65rem 1.6rem 1.5rem;
  border-radius: .35rem;
  border: 0;
  background: linear-gradient(180deg, #fffaf3 0%, #fff6d6 100%);
  box-shadow:
    inset 0 0 0 1px rgba(99,5,23,.08),
    0 0 0 9px #f5d061,
    0 26px 50px rgba(0,0,0,.28);
  text-align: center;
  will-change: transform, filter;
  color: #3a020c;
  cursor: default;
}
.ds-card.is-active { pointer-events: auto; }
.ds-kicker {
  margin: 0;
  color: #8a6230;
  font-size: .75rem;
  font-weight: 800;
  letter-spacing: .16em;
}
.ds-card h2 {
  margin: .75rem 0 0;
  color: #630517;
  font-size: clamp(1.75rem, 4.4vw, 2.55rem);
  font-weight: 900;
  line-height: 1.3;
}
.ds-card ul {
  list-style: none;
  margin: 1.05rem 0 0;
  padding: 1rem 0 0;
  border-top: 1px solid rgba(99,5,23,.12);
  display: grid;
  gap: .4rem;
}
.ds-card li {
  color: #4a1a22;
  font-size: clamp(.92rem, 2.1vw, 1.02rem);
  font-weight: 700;
  line-height: 1.8;
}
.ds-cta {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 44px;
  margin-top: 1.25rem;
  padding: 0 1.25rem;
  border-radius: 999px;
  background: #630517;
  color: #f5d061;
  text-decoration: none;
  font-size: .9rem;
  font-weight: 900;
  pointer-events: auto;
  cursor: pointer;
}
.ds-arrow {
  position: absolute;
  z-index: 5;
  top: 52%;
  width: max(40px, 3.2vw);
  height: max(40px, 3.2vw);
  border: 1px solid rgba(245,208,97,.55);
  border-radius: 999px;
  background: #f5d061;
  color: #140308;
  display: grid;
  place-items: center;
  cursor: pointer;
  transform: translate(-50%, -50%);
}
.ds-arrow::before { content: ""; position: absolute; inset: -6px; }
.ds-arrow svg {
  width: 40%;
  height: 40%;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.7;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.ds-prev { left: calc(50% - min(40vw, 260px)); }
.ds-next { left: calc(50% + min(40vw, 260px)); }
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0,0,0,0);
  border: 0;
}
@media (max-width: 820px) {
  .ds-hero { height: auto; min-height: calc(100dvh - 5rem); padding-bottom: 5rem; }
  .ds-word { top: 8%; font-size: clamp(3.2rem, 18vw, 5.4rem); }
  .ds-card { top: 54%; padding: 1.25rem 1.05rem 1.2rem; box-shadow: 0 0 0 1px rgba(99,5,23,.08), 0 0 0 8px #f5d061, 0 20px 40px rgba(0,0,0,.28); }
  .ds-prev { left: 16%; top: auto; bottom: 1.6rem; transform: translateX(-50%); }
  .ds-next { left: 84%; top: auto; bottom: 1.6rem; transform: translateX(-50%); }
}
@media (prefers-reduced-motion: reduce) {
  .ds-hero.is-ready .ds-word,
  .ds-hero.is-ready .ds-stage,
  .ds-hero.is-ready .ds-arrow { animation: none; opacity: 1; translate: none; }
}
`;
