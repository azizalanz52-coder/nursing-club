'use client';

import { useGSAP } from '@gsap/react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger, useGSAP);

function orderedReveals(block: Element) {
  const items = [...block.querySelectorAll<HTMLElement>(':scope [data-home-reveal]')];
  const titleIndex = items.findIndex((el) => el.matches('h2') || !!el.querySelector('h2'));
  if (titleIndex <= 0) return items;
  const title = items[titleIndex];
  return [title, ...items.filter((_, index) => index !== titleIndex)];
}

function reveal(items: HTMLElement[], trigger: Element, y: number, linked: boolean) {
  if (!items.length) return null;
  const [title, ...rest] = items;
  const tween = gsap.timeline({
    scrollTrigger: linked
      ? {
          trigger,
          start: 'top 72%',
          end: 'top 18%',
          scrub: 0.35,
        }
      : {
          trigger,
          start: 'top 82%',
          toggleActions: 'play none none reverse',
        },
  });
  tween.from(title, {
    y: y + 4,
    autoAlpha: 0,
    duration: linked ? 0.45 : 0.7,
    ease: linked ? 'none' : 'power2.out',
  }, 0);
  if (rest.length) {
    tween.from(rest, {
      y,
      autoAlpha: 0,
      duration: linked ? 0.4 : 0.65,
      ease: linked ? 'none' : 'power2.out',
      stagger: linked ? 0.26 : 0.16,
    }, linked ? 0.55 : 0.34);
  }
  items.forEach((item) => {
    if (item.hasAttribute('data-home-card')) item.dataset.revealed = '1';
  });
  if (!linked && trigger.getBoundingClientRect().top < window.innerHeight * 0.82) tween.progress(1);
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
        if (!trigger || trigger.progress <= 0 || trigger.vars.scrub) return;
        tween.progress(1);
      });
    };

    const bindBlock = (block: Element, y: number, linked: boolean) => {
      const tween = reveal(orderedReveals(block), block, y, linked);
      if (tween) tweens.push(tween);
    };

    const bind = () => {
      clear();
      if (mode === 'off') return;
      const linked = mode === 'mobile';
      const y = linked ? 20 : 16;
      root.querySelectorAll('section, footer').forEach((block) => bindBlock(block, y, linked));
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
    const eventsTween = () => tweens.find((tween) => tween.scrollTrigger?.trigger === eventsRoot);
    const bindEvents = () => {
      if (!eventsRoot || mode === 'off') return;
      const cards = [...eventsRoot.querySelectorAll<HTMLElement>('[data-home-card]')];
      const fresh = cards.filter((card) => card.dataset.revealed !== '1');
      if (!fresh.length) return;
      const current = eventsTween();
      const started = !!current && current.totalProgress() > 0.001;
      if (!started) {
        if (current) {
          tweens = tweens.filter((tween) => tween !== current);
          current.scrollTrigger?.kill();
          current.kill();
        }
        gsap.set(eventsRoot.querySelectorAll('[data-home-reveal]'), {
          clearProps: 'transform,opacity,visibility',
        });
        const tween = reveal(orderedReveals(eventsRoot), eventsRoot, mode === 'mobile' ? 20 : 16, mode === 'mobile');
        if (tween) tweens.push(tween);
        cards.forEach((card) => {
          card.dataset.revealed = '1';
        });
        return;
      }
      fresh.forEach((card, index) => {
        card.dataset.revealed = '1';
        gsap.fromTo(card, { y: 12, autoAlpha: 0 }, {
          y: 0,
          autoAlpha: 1,
          duration: 0.65,
          delay: index * 0.16,
          ease: 'power2.out',
        });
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
