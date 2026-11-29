import { doc, getDoc, setDoc, type Firestore } from 'firebase/firestore';
import { latestClubEvents, type ClubEvent } from './clubEvents';

export const HERO_CARDS_DOC = ['site_settings', 'hero_cards'] as const;
export const HERO_CARD_LIMIT = 8;
export const HERO_TITLE_MAX = 40;

export type HeroCard = {
  id: string;
  src: string;
  title: string;
};

export const DEFAULT_HERO_CARDS: HeroCard[] = [
  { id: 'award-poster', src: '/club-award-poster.png?v=1', title: 'المركز الأول' },
  { id: 'award-stage', src: '/club-award-stage.png', title: 'حفل التميز' },
];

export function normalizeHeroCards(raw: unknown): HeroCard[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const cards: HeroCard[] = [];
  raw.forEach((item, index) => {
    if (!item || typeof item !== 'object') return;
    const record = item as Partial<HeroCard>;
    const src = String(record.src || '').trim();
    const title = String(record.title || '').trim().slice(0, HERO_TITLE_MAX);
    if (!src || !title || seen.has(src)) return;
    seen.add(src);
    cards.push({
      id: String(record.id || `hero-${index + 1}`),
      src,
      title,
    });
  });
  return cards.slice(0, HERO_CARD_LIMIT);
}

export function eventHeroCards(events: ClubEvent[]): HeroCard[] {
  return latestClubEvents(events, 6)
    .filter((event) => event.poster && !event.poster.includes('header-banner'))
    .map((event) => ({
      id: `event-${event.id}`,
      src: event.poster,
      title: (event.title || 'فعالية النادي').slice(0, HERO_TITLE_MAX),
    }));
}

export function fallbackHeroCards(events: ClubEvent[]): HeroCard[] {
  return normalizeHeroCards([...DEFAULT_HERO_CARDS, ...eventHeroCards(events)]);
}

export async function loadHeroCardsDoc(db: Firestore): Promise<HeroCard[] | null> {
  const snap = await getDoc(doc(db, HERO_CARDS_DOC[0], HERO_CARDS_DOC[1]));
  if (!snap.exists()) return null;
  return normalizeHeroCards(snap.data()?.cards);
}

export async function saveHeroCards(db: Firestore, cards: HeroCard[]) {
  await setDoc(doc(db, HERO_CARDS_DOC[0], HERO_CARDS_DOC[1]), {
    cards: normalizeHeroCards(cards),
    updatedAt: Date.now(),
  });
}
