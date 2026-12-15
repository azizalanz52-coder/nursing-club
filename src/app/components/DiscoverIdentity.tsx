'use client';

import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { CLUB_GOALS, CLUB_MISSION, CLUB_VISION } from '../lib/clubIdentity';

gsap.registerPlugin(ScrollTrigger);

type PassionSlide = {
  id: string;
  image: string;
  quote: string;
};

export default function DiscoverIdentity({
  activeSlide,
  passionSlides,
  currentSlide,
  setCurrentSlide,
}: {
  activeSlide: PassionSlide;
  passionSlides: PassionSlide[];
  currentSlide: number;
  setCurrentSlide: (index: number) => void;
}) {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) {
      root.querySelectorAll<HTMLElement>('[data-di]').forEach((el) => {
        el.style.opacity = '1';
        el.style.transform = 'none';
        el.style.filter = 'none';
      });
      return;
    }

    const ctx = gsap.context(() => {
      const about = root.querySelector('[data-di-about]');
      if (about) {
        const line = about.querySelector<SVGPathElement>('[data-di-pulse]');
        if (line) {
          const length = line.getTotalLength();
          gsap.set(line, { strokeDasharray: length, strokeDashoffset: length });
          gsap.to(line, {
            strokeDashoffset: 0,
            ease: 'none',
            scrollTrigger: {
              trigger: about,
              start: 'top 75%',
              end: 'top 35%',
              scrub: 0.6,
            },
          });
        }

        gsap.fromTo(
          about.querySelectorAll('[data-di="eyebrow"], [data-di="title"], [data-di="lead"]'),
          { y: 36, autoAlpha: 0, filter: 'blur(10px)' },
          {
            y: 0,
            autoAlpha: 1,
            filter: 'blur(0px)',
            duration: 0.9,
            stagger: 0.12,
            ease: 'power3.out',
            scrollTrigger: { trigger: about, start: 'top 78%', toggleActions: 'play none none reverse' },
          },
        );

        gsap.fromTo(
          about.querySelector('[data-di="vision"]'),
          { x: 48, autoAlpha: 0, rotate: 1.2 },
          {
            x: 0,
            autoAlpha: 1,
            rotate: 0,
            duration: 0.95,
            ease: 'power3.out',
            scrollTrigger: { trigger: about, start: 'top 68%', toggleActions: 'play none none reverse' },
          },
        );
        gsap.fromTo(
          about.querySelector('[data-di="mission"]'),
          { x: -48, autoAlpha: 0, rotate: -1.2 },
          {
            x: 0,
            autoAlpha: 1,
            rotate: 0,
            duration: 0.95,
            delay: 0.1,
            ease: 'power3.out',
            scrollTrigger: { trigger: about, start: 'top 68%', toggleActions: 'play none none reverse' },
          },
        );
        gsap.fromTo(
          about.querySelector('[data-di="stage"]'),
          { y: 56, autoAlpha: 0, scale: 0.94 },
          {
            y: 0,
            autoAlpha: 1,
            scale: 1,
            duration: 1.05,
            ease: 'power3.out',
            scrollTrigger: { trigger: about, start: 'top 72%', toggleActions: 'play none none reverse' },
          },
        );
      }

      const goals = root.querySelector('[data-di-goals]');
      if (goals) {
        gsap.fromTo(
          goals.querySelectorAll('[data-di="goals-head"]'),
          { y: 28, autoAlpha: 0 },
          {
            y: 0,
            autoAlpha: 1,
            duration: 0.8,
            stagger: 0.1,
            ease: 'power3.out',
            scrollTrigger: { trigger: goals, start: 'top 80%', toggleActions: 'play none none reverse' },
          },
        );

        const rail = goals.querySelector<HTMLElement>('[data-di-rail]');
        if (rail) {
          gsap.fromTo(
            rail,
            { scaleY: 0 },
            {
              scaleY: 1,
              ease: 'none',
              transformOrigin: 'top center',
              scrollTrigger: {
                trigger: goals,
                start: 'top 70%',
                end: 'bottom 35%',
                scrub: 0.5,
              },
            },
          );
        }

        goals.querySelectorAll<HTMLElement>('[data-di-goal]').forEach((card, index) => {
          gsap.fromTo(
            card,
            { y: 40, autoAlpha: 0, x: index % 2 === 0 ? 28 : -28 },
            {
              y: 0,
              autoAlpha: 1,
              x: 0,
              duration: 0.85,
              ease: 'power3.out',
              scrollTrigger: {
                trigger: card,
                start: 'top 88%',
                toggleActions: 'play none none reverse',
              },
            },
          );
          const num = card.querySelector<HTMLElement>('[data-di-num]');
          if (num) {
            gsap.fromTo(
              num,
              { scale: 0.6, autoAlpha: 0 },
              {
                scale: 1,
                autoAlpha: 1,
                duration: 0.7,
                ease: 'back.out(1.6)',
                scrollTrigger: {
                  trigger: card,
                  start: 'top 86%',
                  toggleActions: 'play none none reverse',
                },
              },
            );
          }
        });
      }
    }, root);

    return () => ctx.revert();
  }, []);

  return (
    <div ref={rootRef} className="di-root">
      <style>{DI_CSS}</style>

      <section id="discover-about" className="di-about scroll-mt-24" data-di-about dir="rtl">
        <div className="di-about-glow" aria-hidden="true" />
        <div className="di-about-grid">
          <div className="di-copy">
            <p className="di-eyebrow" data-di="eyebrow">من نحن</p>
            <svg className="di-pulse" viewBox="0 0 320 28" aria-hidden="true">
              <path
                data-di-pulse
                d="M0 14 H54 L66 6 L78 22 L90 10 L102 18 L114 14 H320"
                fill="none"
                stroke="#F5D061"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <h2 className="di-title" data-di="title">
              ناديٌ ينظر إلى الغد،
              <span> لا يكتفي بلحظة النشاط</span>
            </h2>
            <p className="di-lead" data-di="lead">
              نحن المظلة الطلابية الرسمية لتخصص التمريض في جامعة حفر الباطن. لا نقدم فعالية وتنتهي؛ نُعدّ طالباً يحمل المهنة أمانة، ويرى في كليته بيتاً علمياً يستحق أن يُمثَّل بأحسن صورة.
            </p>

            <div className="di-pair">
              <article className="di-panel di-vision" data-di="vision">
                <span className="di-panel-mark" aria-hidden="true" />
                <h3>رؤيتنا</h3>
                <p>{CLUB_VISION}</p>
              </article>
              <article className="di-panel di-mission" data-di="mission">
                <span className="di-panel-mark" aria-hidden="true" />
                <h3>رسالتنا</h3>
                <p>{CLUB_MISSION}</p>
              </article>
            </div>
          </div>

          <div className="di-stage-wrap" data-di="stage">
            <div className="di-stage">
              <div className="di-stage-media">
                <img
                  src={activeSlide.image && activeSlide.image.trim() !== '' ? activeSlide.image : '/header-banner.png'}
                  alt="شغف وعطاء"
                  className="di-stage-img"
                  onError={(e) => {
                    (e.target as HTMLImageElement).src = '/header-banner.png';
                  }}
                />
                <div className="di-stage-shade" />
              </div>
              <div className="di-stage-top">
                <div className="di-logo">
                  <img src="/logo.png" alt="شعار النادي" />
                </div>
                <span>شغف، عطاء، واحترافية</span>
              </div>
              <div className="di-stage-mid">
                <h3>نادي التمريض</h3>
                <p key={activeSlide.id}>{activeSlide.quote}</p>
              </div>
              <div className="di-stage-bot">
                <div className="di-dots">
                  {passionSlides.map((_, idx) => (
                    <button
                      key={idx}
                      type="button"
                      aria-label={`شريحة الشغف ${idx + 1}`}
                      onClick={() => setCurrentSlide(idx)}
                      className={currentSlide === idx ? 'is-on' : ''}
                    />
                  ))}
                </div>
                <p>جامعة حفر الباطن • كلية التمريض</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="discover-goals" className="di-goals scroll-mt-24" data-di-goals dir="rtl">
        <div className="di-goals-inner">
          <div className="di-goals-head">
            <p className="di-eyebrow" data-di="goals-head">أهدافنا</p>
            <h2 data-di="goals-head">ستة مقاصد نسير إليها</h2>
            <p data-di="goals-head">ليست شعارات للوحة؛ هي ما نقيس به عمل اللجان وأثر الطالب بعد كل برنامج.</p>
          </div>

          <div className="di-goals-track">
            <span className="di-rail" data-di-rail aria-hidden="true" />
            <ol className="di-goals-list">
              {CLUB_GOALS.map((goal, index) => (
                <li key={goal.title} className="di-goal" data-di-goal>
                  <span className="di-goal-num" data-di-num>
                    0{index + 1}
                  </span>
                  <div className="di-goal-body">
                    <h3>{goal.title}</h3>
                    <p>{goal.body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>
    </div>
  );
}

const DI_CSS = `
.di-root {
  --di-burgundy: #630517;
  --di-deep: #140308;
  --di-mid: #3a020c;
  --di-gold: #f5d061;
  --di-cream: #fff6d6;
  position: relative;
}
.di-about {
  position: relative;
  overflow: hidden;
  padding: 5rem 1rem 4.5rem;
  background:
    radial-gradient(ellipse at 12% 18%, rgba(245,208,97,.12), transparent 42%),
    radial-gradient(ellipse at 88% 80%, rgba(99,5,23,.08), transparent 48%),
    linear-gradient(180deg, #f8f4f0 0%, #f3ece6 100%);
}
.di-about-glow {
  position: absolute;
  inset: auto -10% -20% 40%;
  height: 55%;
  background: radial-gradient(circle, rgba(99,5,23,.09), transparent 68%);
  pointer-events: none;
}
.di-about-grid {
  position: relative;
  z-index: 1;
  max-width: 72rem;
  margin-inline: auto;
  display: grid;
  gap: 2.75rem;
  align-items: center;
}
@media (min-width: 1024px) {
  .di-about { padding: 6.5rem 1.5rem 5.5rem; }
  .di-about-grid { grid-template-columns: 1.05fr .95fr; gap: 3.5rem; }
}
.di-eyebrow {
  margin: 0;
  display: inline-block;
  color: var(--di-burgundy);
  font-size: .72rem;
  font-weight: 900;
  letter-spacing: .22em;
}
.di-pulse {
  display: block;
  width: min(100%, 20rem);
  height: 1.4rem;
  margin: .55rem 0 1.1rem;
  opacity: .95;
}
.di-title {
  margin: 0;
  color: var(--di-deep);
  font-size: clamp(1.85rem, 4.4vw, 3.1rem);
  font-weight: 900;
  line-height: 1.35;
}
.di-title span {
  display: block;
  color: var(--di-burgundy);
}
.di-lead {
  margin: 1.15rem 0 0;
  max-width: 38rem;
  color: #5a3a40;
  font-size: .98rem;
  font-weight: 600;
  line-height: 2;
}
.di-pair {
  margin-top: 1.75rem;
  display: grid;
  gap: 1rem;
}
@media (min-width: 640px) {
  .di-pair { grid-template-columns: 1fr 1fr; }
}
.di-panel {
  position: relative;
  overflow: hidden;
  min-height: 100%;
  padding: 1.2rem 1.15rem 1.25rem;
  border: 1px solid rgba(99,5,23,.12);
  background: rgba(255,255,255,.72);
  backdrop-filter: blur(8px);
  box-shadow: 0 18px 40px rgba(20,3,8,.06);
  transition: transform .45s cubic-bezier(.16,1,.3,1), box-shadow .45s ease;
}
.di-panel:hover {
  transform: translateY(-4px);
  box-shadow: 0 24px 50px rgba(20,3,8,.1);
}
.di-vision { border-radius: 1.4rem 1.4rem 1.4rem .35rem; }
.di-mission { border-radius: 1.4rem .35rem 1.4rem 1.4rem; }
.di-panel-mark {
  position: absolute;
  top: 0;
  right: 0;
  width: 3.2rem;
  height: 3px;
  background: linear-gradient(90deg, transparent, var(--di-gold));
}
.di-panel h3 {
  margin: 0;
  color: var(--di-burgundy);
  font-size: 1.05rem;
  font-weight: 900;
}
.di-panel p {
  margin: .7rem 0 0;
  color: #5a3a40;
  font-size: .92rem;
  font-weight: 600;
  line-height: 1.95;
}
.di-stage-wrap { position: relative; }
.di-stage {
  position: relative;
  isolation: isolate;
  min-height: 26rem;
  overflow: hidden;
  border-radius: 1.7rem;
  border: 1px solid rgba(245,208,97,.28);
  background: var(--di-deep);
  box-shadow: 0 30px 70px rgba(20,3,8,.28);
  color: var(--di-cream);
}
.di-stage-media { position: absolute; inset: 0; z-index: 0; }
.di-stage-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  opacity: .82;
  transform: scale(1.08);
  animation: di-ken 14s ease-in-out infinite alternate;
}
.di-stage-shade {
  position: absolute;
  inset: 0;
  background:
    linear-gradient(180deg, rgba(20,3,8,.35), transparent 36%),
    linear-gradient(0deg, rgba(20,3,8,.92), rgba(20,3,8,.35) 48%, transparent 78%);
}
.di-stage-top,
.di-stage-mid,
.di-stage-bot {
  position: relative;
  z-index: 1;
  padding: 1.35rem 1.4rem;
}
.di-stage-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: .75rem;
}
.di-logo {
  width: 3.6rem;
  height: 3.6rem;
  padding: .4rem;
  border-radius: 1rem;
  border: 1px solid rgba(255,255,255,.18);
  background: rgba(255,255,255,.1);
  backdrop-filter: blur(8px);
  animation: di-float 4.8s ease-in-out infinite;
}
.di-logo img { width: 100%; height: 100%; object-fit: contain; }
.di-stage-top span {
  padding: .35rem .75rem;
  border-radius: 999px;
  border: 1px solid rgba(255,255,255,.12);
  background: rgba(255,255,255,.08);
  color: var(--di-gold);
  font-size: .7rem;
  font-weight: 800;
}
.di-stage-mid {
  text-align: center;
  margin-top: 3.5rem;
}
.di-stage-mid h3 {
  margin: 0;
  font-size: clamp(1.55rem, 3vw, 2.1rem);
  font-weight: 900;
}
.di-stage-mid p {
  margin: .75rem auto 0;
  max-width: 28rem;
  color: #ffe9b8;
  font-size: .95rem;
  font-weight: 700;
  line-height: 1.9;
  animation: di-quote .7s ease both;
}
.di-stage-bot {
  position: absolute;
  right: 0;
  left: 0;
  bottom: 0;
  text-align: center;
}
.di-dots {
  display: flex;
  justify-content: center;
  gap: .4rem;
  margin-bottom: .7rem;
}
.di-dots button {
  width: .5rem;
  height: .5rem;
  border: 0;
  border-radius: 999px;
  background: rgba(255,255,255,.35);
  cursor: pointer;
  transition: width .35s ease, background .35s ease;
}
.di-dots button.is-on {
  width: 1.7rem;
  background: var(--di-gold);
}
.di-stage-bot p {
  margin: 0;
  padding-top: .7rem;
  border-top: 1px solid rgba(255,255,255,.12);
  color: var(--di-gold);
  font-size: .68rem;
  font-weight: 900;
  letter-spacing: .08em;
}
.di-goals {
  position: relative;
  overflow: hidden;
  padding: 4.5rem 1rem 5rem;
  background:
    radial-gradient(ellipse at 80% 0%, rgba(245,208,97,.14), transparent 40%),
    linear-gradient(180deg, var(--di-deep) 0%, var(--di-mid) 48%, #4a0a14 100%);
  color: var(--di-cream);
}
.di-goals-inner {
  max-width: 56rem;
  margin-inline: auto;
}
.di-goals-head { text-align: center; margin-bottom: 2.5rem; }
.di-goals-head .di-eyebrow { color: var(--di-gold); }
.di-goals-head h2 {
  margin: .7rem 0 0;
  font-size: clamp(1.8rem, 4vw, 2.8rem);
  font-weight: 900;
  line-height: 1.35;
  color: #fff;
}
.di-goals-head p {
  margin: .85rem auto 0;
  max-width: 34rem;
  color: rgba(255,246,214,.78);
  font-size: .95rem;
  font-weight: 600;
  line-height: 1.95;
}
.di-goals-track { position: relative; }
.di-rail {
  position: absolute;
  top: .4rem;
  bottom: .4rem;
  right: 1.35rem;
  width: 2px;
  border-radius: 999px;
  background: linear-gradient(180deg, var(--di-gold), rgba(245,208,97,.15));
  transform: scaleY(0);
  transform-origin: top center;
}
@media (min-width: 768px) {
  .di-rail { right: 2.1rem; }
}
.di-goals-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 1rem;
}
.di-goal {
  position: relative;
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 1rem;
  align-items: start;
  padding: 1.15rem 1.15rem 1.2rem 1.2rem;
  border: 1px solid rgba(245,208,97,.18);
  border-radius: 1.25rem;
  background: rgba(255,246,214,.05);
  backdrop-filter: blur(6px);
  transition: transform .4s cubic-bezier(.16,1,.3,1), background .35s ease, border-color .35s ease;
}
.di-goal:hover {
  transform: translateX(-6px);
  background: rgba(255,246,214,.09);
  border-color: rgba(245,208,97,.38);
}
.di-goal-num {
  display: grid;
  place-items: center;
  width: 2.7rem;
  height: 2.7rem;
  border-radius: 999px;
  border: 1px solid rgba(245,208,97,.45);
  background: rgba(20,3,8,.55);
  color: var(--di-gold);
  font-size: .78rem;
  font-weight: 900;
  box-shadow: 0 0 0 6px rgba(245,208,97,.06);
}
.di-goal-body h3 {
  margin: .15rem 0 0;
  color: #fff;
  font-size: 1.05rem;
  font-weight: 900;
}
.di-goal-body p {
  margin: .45rem 0 0;
  color: rgba(255,246,214,.8);
  font-size: .92rem;
  font-weight: 600;
  line-height: 1.9;
}
@keyframes di-ken {
  from { transform: scale(1.06) translate3d(0,0,0); }
  to { transform: scale(1.14) translate3d(-1.5%, 1%, 0); }
}
@keyframes di-float {
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-7px); }
}
@keyframes di-quote {
  from { opacity: 0; transform: translateY(8px); }
  to { opacity: 1; transform: none; }
}
@media (prefers-reduced-motion: reduce) {
  .di-stage-img, .di-logo, .di-stage-mid p { animation: none; }
  .di-panel:hover, .di-goal:hover { transform: none; }
}
`;
