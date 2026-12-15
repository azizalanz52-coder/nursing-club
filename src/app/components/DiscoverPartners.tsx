'use client';

import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ClubIcon } from './icons';

gsap.registerPlugin(ScrollTrigger);

export type DiscoverPartner = {
  id: string;
  name: string;
  category: string;
  logo: string;
  websiteUrl?: string;
  offerType?: string;
  offerCode?: string;
};

function PartnerTile({
  partner,
  tier,
  onCopy,
  copiedCode,
}: {
  partner: DiscoverPartner;
  tier: 'gold' | 'silver' | 'bronze';
  onCopy: (code: string, event: React.MouseEvent) => void;
  copiedCode: string;
}) {
  const offerType = String(partner.offerType || '').trim();
  const offerCode = String(partner.offerCode || '').trim();
  const logo = partner.logo?.trim() ? partner.logo : '/logo.png';

  const body = (
    <article className={`dp-tile dp-${tier}`}>
      <div className="dp-logo">
        <img
          src={logo}
          alt={partner.name}
          onError={(e) => {
            (e.target as HTMLImageElement).src = '/logo.png';
          }}
        />
      </div>
      <div className="dp-meta">
        <h3>{partner.name}</h3>
        <p>{partner.category || 'شريك'}</p>
      </div>
      {(offerType || offerCode) && (
        <div className="dp-offer">
          {offerType ? <span>{offerType}</span> : null}
          {offerCode ? (
            <button
              type="button"
              dir="ltr"
              title="نسخ الكود"
              onClick={(event) => onCopy(offerCode, event)}
            >
              {copiedCode === offerCode ? 'تم النسخ' : offerCode}
            </button>
          ) : null}
        </div>
      )}
    </article>
  );

  if (partner.websiteUrl) {
    return (
      <a
        href={partner.websiteUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="dp-link"
        title={`زيارة ${partner.name}`}
        data-dp-item
      >
        {body}
      </a>
    );
  }

  return (
    <div data-dp-item>
      {body}
    </div>
  );
}

function PartnerTier({
  label,
  labelClass,
  tier,
  partners,
  onCopy,
  copiedCode,
  icon,
}: {
  label: string;
  labelClass: string;
  tier: 'gold' | 'silver' | 'bronze';
  partners: DiscoverPartner[];
  onCopy: (code: string, event: React.MouseEvent) => void;
  copiedCode: string;
  icon?: boolean;
}) {
  if (!partners.length) return null;

  return (
    <div className="dp-tier" data-dp-tier>
      <div className="dp-tier-head">
        <div className={`dp-tier-label ${labelClass}`} data-dp-label>
          {icon ? <ClubIcon name="crown" size={13} /> : null}
          <span>{label}</span>
        </div>
      </div>
      <div className={`dp-grid ${tier === 'gold' ? 'dp-grid-gold' : ''}`}>
        {partners.map((partner) => (
          <PartnerTile
            key={partner.id || partner.name}
            partner={partner}
            tier={tier}
            onCopy={onCopy}
            copiedCode={copiedCode}
          />
        ))}
      </div>
    </div>
  );
}

export default function DiscoverPartners({
  gold,
  silver,
  bronze,
}: {
  gold: DiscoverPartner[];
  silver: DiscoverPartner[];
  bronze: DiscoverPartner[];
}) {
  const rootRef = useRef<HTMLElement>(null);
  const [copiedCode, setCopiedCode] = useState('');
  const empty = gold.length === 0 && silver.length === 0 && bronze.length === 0;

  const copyOfferCode = async (code: string, event: React.MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      window.setTimeout(() => setCopiedCode(''), 1600);
    } catch {}
  };

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        root.querySelectorAll('[data-dp-head]'),
        { y: 28, autoAlpha: 0 },
        {
          y: 0,
          autoAlpha: 1,
          duration: 0.8,
          stagger: 0.1,
          ease: 'power3.out',
          scrollTrigger: { trigger: root, start: 'top 82%', toggleActions: 'play none none reverse' },
        },
      );
      root.querySelectorAll<HTMLElement>('[data-dp-tier]').forEach((tier) => {
        const label = tier.querySelector('[data-dp-label]');
        const items = tier.querySelectorAll('[data-dp-item]');

        if (label) {
          gsap.fromTo(
            label,
            { y: 18, autoAlpha: 0, scale: 0.92 },
            {
              y: 0,
              autoAlpha: 1,
              scale: 1,
              duration: 0.55,
              ease: 'back.out(1.6)',
              scrollTrigger: { trigger: tier, start: 'top 86%', toggleActions: 'play none none reverse' },
            },
          );
        }

        items.forEach((item, index) => {
          const fromX = index % 2 === 0 ? 36 : -36;
          gsap.fromTo(
            item,
            { y: 48, x: fromX, autoAlpha: 0, rotate: index % 2 === 0 ? 1.4 : -1.4, scale: 0.94 },
            {
              y: 0,
              x: 0,
              autoAlpha: 1,
              rotate: 0,
              scale: 1,
              duration: 0.85,
              delay: index * 0.08,
              ease: 'power3.out',
              scrollTrigger: { trigger: tier, start: 'top 82%', toggleActions: 'play none none reverse' },
            },
          );
        });
      });
    }, root);

    return () => ctx.revert();
  }, [gold.length, silver.length, bronze.length]);

  return (
    <section
      ref={rootRef}
      id="discover-sponsors"
      className="dp-section scroll-mt-24"
      dir="rtl"
    >
      <style>{DP_CSS}</style>
      <div className="dp-head">
        <p data-dp-head>شركاؤنا</p>
        <h2 data-dp-head>شركاء النجاح والرعاة</h2>
        <p data-dp-head>شراكات تدعم برامج النادي وتوسّع أثره في الكلية والمجتمع.</p>
      </div>

      <div className="dp-inner">
        {empty ? (
          <p className="dp-empty">تظهر هنا شعارات الشركاء فور إضافتها من لوحة التحكم.</p>
        ) : (
          <div className="dp-tiers">
            <PartnerTier
              label="الذهبيون والاستراتيجيون"
              labelClass="dp-gold-label"
              tier="gold"
              partners={gold}
              onCopy={copyOfferCode}
              copiedCode={copiedCode}
              icon
            />
            <PartnerTier
              label="الفضيون"
              labelClass="dp-silver-label"
              tier="silver"
              partners={silver}
              onCopy={copyOfferCode}
              copiedCode={copiedCode}
            />
            <PartnerTier
              label="البرونزيون والشركاء"
              labelClass="dp-bronze-label"
              tier="bronze"
              partners={bronze}
              onCopy={copyOfferCode}
              copiedCode={copiedCode}
            />
          </div>
        )}
      </div>
    </section>
  );
}

const DP_CSS = `
.dp-section {
  position: relative;
  overflow: hidden;
  padding: 4.5rem 0;
  background:
    radial-gradient(ellipse at 15% 0%, rgba(245,208,97,.16), transparent 42%),
    radial-gradient(ellipse at 90% 100%, rgba(99,5,23,.35), transparent 45%),
    linear-gradient(180deg, #140308 0%, #3a020c 55%, #4a0a14 100%);
  color: #fff6d6;
  font-family: var(--font-readex), "Segoe UI", Tahoma, Arial, sans-serif;
}
.dp-head { text-align: center; margin-bottom: 2.5rem; padding: 0 1rem; }
.dp-head p:first-child {
  margin: 0;
  color: #f5d061;
  font-size: .72rem;
  font-weight: 900;
  letter-spacing: .2em;
}
.dp-head h2 {
  margin: .75rem 0 0;
  color: #fff;
  font-size: clamp(1.8rem, 4vw, 2.7rem);
  font-weight: 900;
  line-height: 1.35;
}
.dp-head p:last-child {
  margin: .85rem auto 0;
  max-width: 34rem;
  color: rgba(255,246,214,.78);
  font-size: .95rem;
  font-weight: 600;
  line-height: 1.9;
}
.dp-inner { position: relative; z-index: 2; max-width: 72rem; margin-inline: auto; padding: 0 1rem; }
.dp-empty {
  text-align: center;
  color: rgba(255,246,214,.65);
  font-size: .9rem;
  font-weight: 600;
  padding: 2rem 0;
}
.dp-tiers { display: grid; gap: 2.6rem; }
.dp-tier-head {
  display: flex;
  justify-content: center;
  margin-bottom: 1.1rem;
}
.dp-tier-label {
  display: inline-flex;
  align-items: center;
  gap: .45rem;
  padding: .45rem 1rem;
  border-radius: 999px;
  font-size: .72rem;
  font-weight: 900;
}
.dp-gold-label {
  background: rgba(245,208,97,.16);
  border: 1px solid rgba(245,208,97,.4);
  color: #f5d061;
}
.dp-silver-label {
  background: rgba(255,255,255,.08);
  border: 1px solid rgba(255,255,255,.18);
  color: #e8e8e8;
}
.dp-bronze-label {
  background: rgba(180,110,60,.16);
  border: 1px solid rgba(210,140,80,.35);
  color: #f0c090;
}
.dp-grid {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  align-items: stretch;
  gap: 1rem 1.15rem;
}
.dp-grid-gold { gap: 1.15rem 1.35rem; }
.dp-link {
  display: block;
  width: 11.75rem;
  text-decoration: none;
  color: inherit;
}
.dp-grid > [data-dp-item] { width: 11.75rem; }
.dp-grid-gold .dp-link,
.dp-grid-gold > [data-dp-item] { width: 13rem; }
.dp-tile {
  height: 100%;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: .85rem;
  padding: 1.2rem 1rem 1.15rem;
  border-radius: 1.25rem;
  border: 1px solid rgba(255,246,214,.12);
  background: rgba(255,246,214,.05);
  text-align: center;
  overflow: hidden;
  transition: transform .45s cubic-bezier(.16,1,.3,1), background .35s ease, border-color .35s ease, box-shadow .45s ease;
}
.dp-tile:hover {
  transform: translateY(-8px);
  background: rgba(255,246,214,.1);
  border-color: rgba(245,208,97,.4);
  box-shadow: 0 26px 44px rgba(0,0,0,.32);
}
.dp-gold {
  border-color: rgba(245,208,97,.35);
  background: linear-gradient(180deg, rgba(245,208,97,.14), rgba(255,246,214,.04));
}
.dp-logo {
  width: 6rem;
  height: 6rem;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: .625rem;
  border-radius: 1rem;
  background: #fff;
  overflow: hidden;
  border: 1px solid rgba(20,3,8,.08);
  box-shadow: inset 0 1px 2px rgba(20,3,8,.06);
}
.dp-logo img {
  display: block;
  width: 100%;
  height: 100%;
  max-width: 100%;
  max-height: 100%;
  object-fit: contain;
  object-position: center;
  transition: transform .55s cubic-bezier(.16,1,.3,1);
}
.dp-tile:hover .dp-logo img { transform: scale(1.08); }
.dp-meta h3 {
  margin: 0;
  color: #fff;
  font-size: .92rem;
  font-weight: 900;
  line-height: 1.45;
}
.dp-meta p {
  margin: .25rem 0 0;
  color: rgba(245,208,97,.9);
  font-size: .72rem;
  font-weight: 800;
}
.dp-silver .dp-meta p { color: rgba(230,230,230,.85); }
.dp-bronze .dp-meta p { color: rgba(240,192,144,.9); }
.dp-offer {
  width: 100%;
  display: grid;
  gap: .4rem;
  padding-top: .7rem;
  border-top: 1px solid rgba(255,246,214,.1);
}
.dp-offer span {
  display: block;
  padding: .4rem .55rem;
  border-radius: .7rem;
  background: rgba(245,208,97,.12);
  color: #f5d061;
  font-size: .68rem;
  font-weight: 900;
}
.dp-offer button {
  border: 0;
  border-radius: .7rem;
  padding: .45rem .55rem;
  background: #0b0406;
  color: #f5d061;
  font-size: .68rem;
  font-weight: 900;
  font-family: var(--font-readex), "Segoe UI", Tahoma, Arial, sans-serif;
  cursor: pointer;
}
.dp-offer button:hover { filter: brightness(1.12); }
@media (prefers-reduced-motion: reduce) {
  .dp-tile:hover { transform: none; }
  .dp-tile:hover .dp-logo img { transform: none; }
}
`;
