import { deleteDoc, doc, getDoc, setDoc, type Firestore } from 'firebase/firestore';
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

const HERO_MEDIA_PREFIX = 'hero_media_';
const HERO_INLINE_SRC_MAX = 20_000;

function mediaDocId(id: string) {
  const safe = id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 60);
  return `${HERO_MEDIA_PREFIX}${safe || 'card'}`;
}

const HERO_RESOLVE_CACHE = 'nurs_hero_resolved_v1';
let memoryHero: { key: string; cards: HeroCard[] } | null = null;

function heroIndexKey(raw: unknown) {
  if (!Array.isArray(raw)) return '';
  return raw.map((item) => {
    if (!item || typeof item !== 'object') return '';
    const record = item as { id?: string; title?: string; src?: string; media?: string };
    return [record.id, record.title, record.media, String(record.src || '').slice(0, 80)].join(':');
  }).join('|');
}

function readHeroCache(key: string): HeroCard[] | null {
  if (memoryHero?.key === key) return memoryHero.cards;
  if (!key || typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(HERO_RESOLVE_CACHE);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { key?: string; cards?: HeroCard[] };
    if (parsed.key !== key || !Array.isArray(parsed.cards) || !parsed.cards.length) return null;
    const cards = normalizeHeroCards(parsed.cards);
    memoryHero = { key, cards };
    return cards;
  } catch {
    return null;
  }
}

function writeHeroCache(key: string, cards: HeroCard[]) {
  memoryHero = { key, cards };
  if (!key || typeof window === 'undefined') return;
  try {
    sessionStorage.setItem(HERO_RESOLVE_CACHE, JSON.stringify({ key, cards }));
  } catch {
    /* image payload can exceed the session limit */
  }
}

export async function resolveStoredHeroCards(db: Firestore, raw: unknown): Promise<HeroCard[]> {
  if (!Array.isArray(raw)) return [];
  const key = heroIndexKey(raw);
  const cached = readHeroCache(key);
  if (cached) return cached;
  const cards: HeroCard[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const record = item as Partial<HeroCard> & { media?: string };
    const title = String(record.title || '').trim().slice(0, HERO_TITLE_MAX);
    let src = String(record.src || '').trim();
    const media = String(record.media || '').trim();
    if (!src && media.startsWith(HERO_MEDIA_PREFIX)) {
      const mediaSnap = await getDoc(doc(db, HERO_CARDS_DOC[0], media));
      src = String(mediaSnap.data()?.src || '').trim();
    }
    if (!src || !title) continue;
    cards.push({
      id: String(record.id || `hero-${cards.length + 1}`),
      src,
      title,
    });
  }
  const resolved = normalizeHeroCards(cards);
  writeHeroCache(key, resolved);
  return resolved;
}

export async function loadHeroCardsDoc(db: Firestore): Promise<HeroCard[] | null> {
  const snap = await getDoc(doc(db, HERO_CARDS_DOC[0], HERO_CARDS_DOC[1]));
  if (!snap.exists()) return null;
  return resolveStoredHeroCards(db, snap.data()?.cards);
}

export async function saveHeroCards(db: Firestore, cards: HeroCard[]) {
  const clean = normalizeHeroCards(cards);
  const heavy = clean.find((card) => card.src.length > 900_000);
  if (heavy) {
    throw new Error('إحدى الصور أكبر من حد الحفظ. صغّرها ثم أعد المحاولة.');
  }

  const indexRef = doc(db, HERO_CARDS_DOC[0], HERO_CARDS_DOC[1]);
  const prev = await getDoc(indexRef);
  const previousMedia = new Set<string>();
  if (prev.exists() && Array.isArray(prev.data()?.cards)) {
    for (const item of prev.data().cards as Array<{ media?: string }>) {
      const media = String(item?.media || '');
      if (media.startsWith(HERO_MEDIA_PREFIX)) previousMedia.add(media);
    }
  }

  const index: Array<{ id: string; title: string; src: string; media: string }> = [];
  const kept = new Set<string>();
  for (const card of clean) {
    if (card.src.startsWith('data:') || card.src.length > HERO_INLINE_SRC_MAX) {
      const media = mediaDocId(card.id);
      await setDoc(doc(db, HERO_CARDS_DOC[0], media), {
        src: card.src,
        updatedAt: Date.now(),
      });
      kept.add(media);
      index.push({ id: card.id, title: card.title, src: '', media });
    } else {
      index.push({ id: card.id, title: card.title, src: card.src, media: '' });
    }
  }

  await setDoc(indexRef, { cards: index, updatedAt: Date.now() });
  for (const media of previousMedia) {
    if (!kept.has(media)) {
      await deleteDoc(doc(db, HERO_CARDS_DOC[0], media)).catch(() => undefined);
    }
  }
}
