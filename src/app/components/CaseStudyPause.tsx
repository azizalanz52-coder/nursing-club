'use client';

import { useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import {
  CASE_STUDY_PAUSE_AT,
  CASE_STUDY_RETURN_AT,
  CASE_STUDY_RETURN_LABEL,
  caseStudyAccess,
  countdownParts,
  type CaseStudyAccess,
} from '../lib/caseStudyPause';

const TRACE_H = 120;

function tracePath(width: number) {
  const cycles = Math.max(2, Math.min(3, Math.round(width / 420)));
  const cycle = width / cycles;
  const scale = cycle / 420;
  const x = (origin: number, n: number) => (origin + n * scale).toFixed(1);
  const parts = ['M 0 62'];
  for (let i = 0; i < cycles; i += 1) {
    const origin = i * cycle;
    parts.push(
      `C ${x(origin, 40)} 62, ${x(origin, 70)} 52, ${x(origin, 100)} 52`,
      `C ${x(origin, 130)} 52, ${x(origin, 150)} 62, ${x(origin, 180)} 62`,
      `C ${x(origin, 200)} 62, ${x(origin, 214)} 78, ${x(origin, 228)} 74`,
      `C ${x(origin, 242)} 70, ${x(origin, 254)} 26, ${x(origin, 278)} 26`,
      `C ${x(origin, 302)} 26, ${x(origin, 314)} 98, ${x(origin, 338)} 98`,
      `C ${x(origin, 362)} 98, ${x(origin, 378)} 62, ${x(origin, 400)} 62`,
      `C ${x(origin, 408)} 62, ${x(origin, 414)} 62, ${x(origin, 420)} 62`,
    );
  }
  return parts.join(' ');
}

function PulseTrace({ edge }: { edge: 'top' | 'bottom' }) {
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const node = document.querySelector('.pause-lock');
    if (!node) return;
    const measure = () => setWidth(node.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const d = width > 0 ? tracePath(width) : '';

  return (
    <div className={`pause-trace pause-trace-${edge}`} dir="ltr" aria-hidden="true">
      {d ? (
        <svg className="pause-trace-line" width={width} height={TRACE_H} viewBox={`0 0 ${width} ${TRACE_H}`}>
          <path className="pause-trace-glow" pathLength={1} d={d} />
          <path className="pause-trace-core" pathLength={1} d={d} />
          <path className="pause-trace-tip" pathLength={1} d={d} />
        </svg>
      ) : null}
      {d ? <span className="pause-pen" style={{ offsetPath: `path('${d}')` }} /> : null}
    </div>
  );
}

const UNITS = [
  { key: 'days', label: 'يوم' },
  { key: 'hours', label: 'ساعة' },
  { key: 'minutes', label: 'دقيقة' },
  { key: 'seconds', label: 'ثانية' },
] as const;

function Clock({ target, now }: { target: number; now: number }) {
  const parts = countdownParts(target, now);
  return (
    <>
    <style>{PAUSE_MOTION}</style>
    <div className="grid grid-cols-4 gap-2 sm:gap-3">
      {UNITS.map((unit, index) => {
        const value = String(parts[unit.key]).padStart(2, '0');
        const hot = unit.key === 'seconds';
        return (
          <div
            key={unit.key}
            className={`pause-card relative overflow-hidden rounded-2xl border px-2 py-3 text-center ${hot ? 'pause-card-hot border-[#F5D061] bg-[#3a020c]' : 'border-[#F5D061]/45 bg-[#1a0208]'}`}
            style={{ animationDelay: `${index * 0.18}s` }}
          >
            <span className="pause-shine" aria-hidden="true" />
            <span key={value} className="pause-digit relative block font-mono text-2xl font-black text-[#F5D061] tabular-nums sm:text-4xl" suppressHydrationWarning>
              {value}
            </span>
            <span className="relative mt-1 block text-[10px] font-bold text-[#FFF6D6]" dir="rtl">{unit.label}</span>
            {hot ? <span className="pause-fill" aria-hidden="true" /> : null}
          </div>
        );
      })}
    </div>
    </>
  );
}

const PAUSE_MOTION = `
@keyframes pause-digit {
  0% { transform: translateY(46%) scale(0.82); opacity: 0; }
  60% { transform: translateY(-8%) scale(1.08); opacity: 1; }
  100% { transform: none; opacity: 1; }
}
@keyframes pause-card-glow {
  0%, 100% { transform: translateY(0); box-shadow: 0 0 0 rgba(245, 208, 97, 0); }
  50% { transform: translateY(-4px); box-shadow: 0 10px 24px rgba(245, 208, 97, 0.22); }
}
@keyframes pause-hot {
  0%, 100% { box-shadow: 0 0 0 rgba(245, 208, 97, 0.2); }
  50% { box-shadow: 0 0 26px rgba(245, 208, 97, 0.55); }
}
@keyframes pause-shine {
  0% { transform: translateX(-140%) skewX(-18deg); }
  100% { transform: translateX(240%) skewX(-18deg); }
}
@keyframes pause-fill {
  from { transform: scaleX(0); }
  to { transform: scaleX(1); }
}
@keyframes pause-draw {
  0% { stroke-dashoffset: 1; opacity: 0; }
  6% { opacity: 1; }
  74% { stroke-dashoffset: 0; opacity: 1; }
  88% { stroke-dashoffset: 0; opacity: 1; }
  100% { stroke-dashoffset: 0; opacity: 0; }
}
@keyframes pause-pen {
  0% { offset-distance: 0%; opacity: 0; }
  6% { opacity: 1; }
  74% { offset-distance: 100%; opacity: 1; }
  88% { offset-distance: 100%; opacity: 1; }
  100% { offset-distance: 100%; opacity: 0; }
}
.pause-digit { animation: pause-digit 0.45s cubic-bezier(0.16, 1, 0.3, 1); }
.pause-card { animation: pause-card-glow 3.6s ease-in-out infinite; }
.pause-card-hot { animation: pause-hot 1s ease-in-out infinite; }
.pause-shine {
  position: absolute;
  inset: 0;
  background: linear-gradient(90deg, transparent, rgba(245, 208, 97, 0.28), transparent);
  animation: pause-shine 2.8s ease-in-out infinite;
  pointer-events: none;
}
.pause-fill {
  position: absolute;
  right: 10px;
  left: 10px;
  bottom: 6px;
  height: 3px;
  border-radius: 999px;
  background: #F5D061;
  transform-origin: right center;
  animation: pause-fill 1s linear infinite;
}
.pause-trace {
  position: absolute;
  left: 0;
  right: 0;
  height: 120px;
  overflow: hidden;
  pointer-events: none;
  -webkit-mask-image: linear-gradient(90deg, transparent, #000 5%, #000 95%, transparent);
  mask-image: linear-gradient(90deg, transparent, #000 5%, #000 95%, transparent);
}
.pause-trace-top { top: 0; }
.pause-trace-bottom { bottom: 0; }
.pause-trace-line { display: block; height: 120px; }
.pause-trace-glow, .pause-trace-core, .pause-trace-tip {
  fill: none;
  stroke-linecap: round;
  stroke-linejoin: round;
  animation: pause-draw 6.8s linear infinite;
}
.pause-trace-glow, .pause-trace-core { stroke-dasharray: 1; }
.pause-trace-glow { stroke: #F5D061; stroke-width: 8; filter: blur(3px); }
.pause-trace-core { stroke: #FFE7A3; stroke-width: 2.25; }
.pause-trace-tip { stroke: #fffaf0; stroke-width: 3.5; stroke-dasharray: 0.02 0.98; filter: drop-shadow(0 0 6px #F5D061); }
.pause-trace-bottom .pause-trace-glow,
.pause-trace-bottom .pause-trace-core,
.pause-trace-bottom .pause-trace-tip,
.pause-trace-bottom .pause-pen { animation-delay: -3.4s; }
.pause-pen {
  position: absolute;
  top: 0;
  left: 0;
  width: 9px;
  height: 9px;
  border-radius: 999px;
  background: #fff6d6;
  box-shadow: 0 0 12px 5px rgba(245, 208, 97, 0.95);
  offset-anchor: center;
  offset-rotate: 0deg;
  animation: pause-pen 6.8s linear infinite;
}
@media (prefers-reduced-motion: reduce) {
  .pause-digit, .pause-card, .pause-card-hot, .pause-shine, .pause-fill, .pause-trace-glow, .pause-trace-core, .pause-trace-tip, .pause-pen { animation: none; }
  .pause-trace-core, .pause-trace-glow { stroke-dashoffset: 0; opacity: 1; }
  .pause-pen, .pause-trace-tip { opacity: 0; }
}
`;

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

export function CaseStudyPauseLock({ now, children }: { now: number; children?: ReactNode }) {
  return (
    <main className="pause-lock relative min-h-[calc(100svh-4.5rem)] overflow-x-hidden bg-[#140308] px-4 py-8 text-white" dir="rtl">
      <PulseTrace edge="top" />
      <PulseTrace edge="bottom" />
      <div className="relative z-10 mx-auto flex w-full max-w-lg flex-col items-center gap-8 pb-16 text-center">
        <div className="w-full space-y-6 pt-6">
          <p className="inline-flex rounded-full bg-[#F5D061] px-4 py-1.5 text-[11px] font-black text-[#630517]">
            استراحة الاختبارات
          </p>
          <h1 className="text-3xl font-black leading-tight sm:text-4xl">تحدي دراسة الحالة متوقف</h1>
          <p className="text-sm font-bold leading-8 text-[#FFF6D6] sm:text-base">
            أخذنا استراحة حتى يركز الجميع على الاختبارات. نعود {CASE_STUDY_RETURN_LABEL}، والحالات الجديدة بانتظاركم.
          </p>
          <p className="text-[11px] font-bold text-[#F5D061]">نعود بعد</p>
          <Clock target={CASE_STUDY_RETURN_AT} now={now} />
          <Link href="/games" className="inline-flex rounded-2xl bg-[#F5D061] px-5 py-3 text-xs font-black text-[#630517]">
            العودة للألعاب والتحديات
          </Link>
        </div>
        {children}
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
