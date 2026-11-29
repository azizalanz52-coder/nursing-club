'use client';

import { useGSAP } from '@gsap/react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger, useGSAP);

const SNAP = {
  snapTo: 'labels',
  duration: { min: 0.2, max: 1.4 },
  delay: 0.2,
  ease: 'power1.inOut',
} as const;

function pinStory(
  trigger: Element,
  build: (timeline: gsap.core.Timeline) => void,
  distance: number,
  snap: boolean,
) {
  const timeline = gsap.timeline({
    scrollTrigger: {
      trigger,
      pin: true,
      start: 'top top',
      end: `+=${distance}`,
      scrub: snap ? 1 : 0.35,
      anticipatePin: 1,
      snap: snap ? SNAP : undefined,
      fastScrollEnd: false,
    },
  });
  build(timeline);
  return timeline;
}

export default function HomeScroll() {
  useGSAP(() => {
    const root = document.querySelector<HTMLElement>('[data-home-root]');
    if (!root) return;

    const mm = gsap.matchMedia();
    let mode: 'desktop' | 'mobile' | 'off' = 'off';
    let cardTweens: gsap.core.Tween[] = [];
    let lastCardCount = -1;

    const clearCards = () => {
      cardTweens.forEach((tween) => {
        tween.scrollTrigger?.kill();
        tween.kill();
      });
      cardTweens = [];
    };

    const bindCards = () => {
      clearCards();
      if (mode === 'off') return;
      const desktop = mode === 'desktop';
      const cards = gsap.utils.toArray<HTMLElement>('[data-home-card]', root);
      lastCardCount = cards.length;
      cards.forEach((card, index) => {
        cardTweens.push(
          gsap.from(card, {
            y: desktop ? 64 : 48,
            rotation: (index % 2 === 0 ? 1 : -1) * (desktop ? 6 : 4),
            scale: desktop ? 0.9 : 0.92,
            autoAlpha: 0,
            transformOrigin: 'center center',
            scrollTrigger: {
              trigger: card,
              start: 'top 92%',
              end: desktop ? 'top 58%' : 'top 60%',
              scrub: desktop ? 1 : 0.35,
            },
          }),
        );
        const photo = card.querySelector('[data-home-photo]');
        if (photo) {
          cardTweens.push(
            gsap.fromTo(
              photo,
              { scale: 1.12 },
              {
                scale: 1,
                transformOrigin: 'center center',
                scrollTrigger: {
                  trigger: card,
                  start: 'top 90%',
                  end: 'bottom 35%',
                  scrub: desktop ? 1 : 0.35,
                },
              },
            ),
          );
        }
      });
    };

    mm.add(
      {
        desktop: '(min-width: 768px)',
        mobile: '(max-width: 767px)',
        reduce: '(prefers-reduced-motion: reduce)',
      },
      (context) => {
        const { desktop, reduce } = context.conditions ?? {};
        if (reduce) {
          mode = 'off';
          clearCards();
          return;
        }
        mode = desktop ? 'desktop' : 'mobile';
        const q = gsap.utils.selector(root);
        const reach = desktop ? 1 : 0.62;

        if (desktop) {
          const about = q<HTMLElement>('[data-home="about"]')[0];
          if (about) {
            gsap.set(about, { minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' });
            pinStory(about, (timeline) => {
              timeline
                .addLabel('start')
                .fromTo(
                  q('[data-home="about-title"]'),
                  { scale: 0.78, autoAlpha: 0.75 },
                  { scale: 1, autoAlpha: 1, duration: 0.45, transformOrigin: 'center center' },
                )
                .addLabel('line')
                .fromTo(
                  q('[data-home="about-line"]'),
                  { scaleX: 0.15, autoAlpha: 0.3 },
                  { scaleX: 1, autoAlpha: 1, duration: 0.3, transformOrigin: 'center center' },
                )
                .addLabel('copy')
                .fromTo(
                  q('[data-home="about-copy"]'),
                  { y: 22, autoAlpha: 0.65 },
                  { y: 0, autoAlpha: 1, stagger: 0.12, duration: 0.4 },
                )
                .addLabel('end');
            }, 500, true);
          }

          const leaders = q<HTMLElement>('[data-home="leaders"]')[0];
          if (leaders) {
            gsap.set(leaders, { minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' });
            pinStory(leaders, (timeline) => {
              timeline
                .addLabel('start')
                .fromTo(
                  q('[data-home="leaders-panel"]'),
                  { scale: 0.88, rotation: -2, autoAlpha: 0.7 },
                  { scale: 1, rotation: 0, autoAlpha: 1, duration: 0.55, transformOrigin: 'center center' },
                )
                .addLabel('end');
            }, 420, true);
          }

          const newsletter = q<HTMLElement>('[data-home="newsletter"]')[0];
          if (newsletter) {
            gsap.set(newsletter, { minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' });
            pinStory(newsletter, (timeline) => {
              timeline
                .addLabel('start')
                .fromTo(
                  q('[data-home="newsletter-card"]'),
                  { scale: 0.9, y: 28, autoAlpha: 0.7 },
                  { scale: 1, y: 0, autoAlpha: 1, duration: 0.6, transformOrigin: 'center center' },
                )
                .addLabel('end');
            }, 380, true);
          }

          q<HTMLElement>('[data-home-panel]').forEach((panel) => {
            gsap.fromTo(
              panel,
              { y: 28, scale: 0.96, autoAlpha: 0.7 },
              {
                y: 0,
                scale: 1,
                autoAlpha: 1,
                transformOrigin: 'center center',
                scrollTrigger: {
                  trigger: panel,
                  start: 'top 86%',
                  end: 'top 52%',
                  scrub: 1,
                },
              },
            );
          });
        } else {
          const about = q<HTMLElement>('[data-home="about"]')[0];
          if (about) {
            gsap.set(about, { minHeight: '100svh', display: 'flex', alignItems: 'center', justifyContent: 'center' });
            pinStory(about, (timeline) => {
              timeline
                .addLabel('start')
                .fromTo(
                  q('[data-home="about-title"]'),
                  { scale: 0.82, y: 24, autoAlpha: 0.5 },
                  { scale: 1, y: 0, autoAlpha: 1, duration: 0.4, transformOrigin: 'center center' },
                )
                .addLabel('copy')
                .fromTo(
                  q('[data-home="about-copy"]'),
                  { y: 20, autoAlpha: 0.45 },
                  { y: 0, autoAlpha: 1, stagger: 0.08, duration: 0.35 },
                )
                .addLabel('end');
            }, Math.round(500 * reach), false);
          }

          const leaders = q<HTMLElement>('[data-home="leaders"]')[0];
          if (leaders) {
            gsap.set(leaders, { minHeight: '100svh', display: 'flex', alignItems: 'center', justifyContent: 'center' });
            pinStory(leaders, (timeline) => {
              timeline
                .addLabel('start')
                .fromTo(
                  q('[data-home="leaders-panel"]'),
                  { scale: 0.88, y: 28, autoAlpha: 0.45 },
                  { scale: 1, y: 0, autoAlpha: 1, duration: 0.5, transformOrigin: 'center center' },
                )
                .addLabel('end');
            }, Math.round(420 * reach), false);
          }

          const newsletter = q<HTMLElement>('[data-home="newsletter"]')[0];
          if (newsletter) {
            gsap.set(newsletter, { minHeight: '100svh', display: 'flex', alignItems: 'center', justifyContent: 'center' });
            pinStory(newsletter, (timeline) => {
              timeline
                .addLabel('start')
                .fromTo(
                  q('[data-home="newsletter-card"]'),
                  { scale: 0.9, y: 32, autoAlpha: 0.4 },
                  { scale: 1, y: 0, autoAlpha: 1, duration: 0.5, transformOrigin: 'center center' },
                )
                .addLabel('end');
            }, Math.round(380 * reach), false);
          }

          q<HTMLElement>('[data-home-panel]').forEach((panel) => {
            gsap.fromTo(
              panel,
              { y: 36, scale: 0.94, autoAlpha: 0.4 },
              {
                y: 0,
                scale: 1,
                autoAlpha: 1,
                transformOrigin: 'center center',
                scrollTrigger: {
                  trigger: panel,
                  start: 'top 90%',
                  end: 'top 55%',
                  scrub: 0.35,
                },
              },
            );
          });
        }

        ScrollTrigger.refresh();

        bindCards();
      },
    );

    const eventsRoot = root.querySelector('[data-home="events"]');
    const observer = new MutationObserver(() => {
      const count = eventsRoot?.querySelectorAll('[data-home-card]').length ?? 0;
      if (count === lastCardCount) return;
      bindCards();
    });
    if (eventsRoot) observer.observe(eventsRoot, { childList: true, subtree: true });

    return () => {
      observer.disconnect();
      clearCards();
      mm.revert();
    };
  });

  return null;
}
