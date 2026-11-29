'use client';

import { useGSAP } from '@gsap/react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger, useGSAP);

function reveal(items: HTMLElement[], trigger: Element, y: number) {
  if (!items.length) return null;
  const stagger = items.length > 1 ? Math.min(0.09, 0.5 / (items.length - 1)) : 0;
  const tween = gsap.timeline({
    scrollTrigger: {
      trigger,
      start: 'top 82%',
      toggleActions: 'play none none reverse',
    },
  });
  tween.from(items, {
    y,
    autoAlpha: 0,
    duration: 0.62,
    ease: 'power2.out',
    stagger,
    immediateRender: false,
  });
  if (trigger.getBoundingClientRect().top < window.innerHeight * 0.82) tween.progress(1);
  return tween;
}

export default function HomeScroll() {
  useGSAP(() => {
    const root = document.querySelector<HTMLElement>('[data-home-root]');
    if (!root) return;

    const mm = gsap.matchMedia();
    let mode: 'desktop' | 'mobile' | 'off' = 'off';
    let tweens: gsap.core.Animation[] = [];

    const clear = () => {
      tweens.forEach((tween) => {
        tween.scrollTrigger?.kill();
        tween.kill();
      });
      tweens = [];
      gsap.set(root.querySelectorAll('[data-home-reveal]'), {
        clearProps: 'transform,opacity,visibility',
      });
    };

    const showIfPassed = () => {
      tweens.forEach((tween) => {
        const trigger = tween.scrollTrigger;
        if (!trigger || trigger.progress <= 0) return;
        tween.progress(1);
      });
    };

    const bindBlock = (block: Element, y: number) => {
      const items = [...block.querySelectorAll<HTMLElement>(':scope [data-home-reveal]')];
      const tween = reveal(items, block, y);
      if (tween) tweens.push(tween);
    };

    const bind = () => {
      clear();
      if (mode === 'off') return;
      const y = mode === 'desktop' ? 22 : 16;
      root.querySelectorAll('section, footer').forEach((block) => bindBlock(block, y));
      ScrollTrigger.refresh();
      showIfPassed();
    };

    mm.add(
      {
        desktop: '(min-width: 768px)',
        mobile: '(max-width: 767px)',
        reduce: '(prefers-reduced-motion: reduce)',
      },
      (context) => {
        const { desktop, reduce } = context.conditions ?? {};
        mode = reduce ? 'off' : desktop ? 'desktop' : 'mobile';
        bind();
      },
    );

    const eventsRoot = root.querySelector('[data-home="events"]');
    let lastCards = eventsRoot?.querySelectorAll('[data-home-card]').length ?? -1;
    const bindEvents = () => {
      if (!eventsRoot || mode === 'off') return;
      const y = mode === 'desktop' ? 22 : 16;
      const cards = [...eventsRoot.querySelectorAll<HTMLElement>('[data-home-card]')].filter(
        (card) => card.dataset.revealed !== '1',
      );
      cards.forEach((card, index) => {
        card.dataset.revealed = '1';
        const tween = gsap.from(card, {
          y,
          autoAlpha: 0,
          duration: 0.62,
          delay: Math.min(index * 0.08, 0.24),
          ease: 'power2.out',
          immediateRender: false,
          scrollTrigger: {
            trigger: card,
            start: 'top 82%',
            toggleActions: 'play none none reverse',
          },
        });
        if (card.getBoundingClientRect().top < window.innerHeight * 0.82) tween.progress(1);
        tweens.push(tween);
      });
    };
    const observer = new MutationObserver(() => {
      const count = eventsRoot?.querySelectorAll('[data-home-card]').length ?? 0;
      if (count === lastCards) return;
      lastCards = count;
      bindEvents();
    });
    if (eventsRoot) observer.observe(eventsRoot, { childList: true, subtree: true });

    return () => {
      observer.disconnect();
      clear();
      mm.revert();
    };
  });

  return null;
}
