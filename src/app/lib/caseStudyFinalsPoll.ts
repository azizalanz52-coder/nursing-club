import { collection, deleteDoc, doc, getDoc, getDocs, setDoc } from 'firebase/firestore';
import type { Firestore } from 'firebase/firestore';
import { canonicalPhone } from './certificatesLookup';

export const FINALS_POLL_COLLECTION = 'case_study_finals_votes';
export const FINALS_POLL_SEEN_KEY = 'nurs_case_finals_vote_v1';
export const FINALS_POLL_LATER_KEY = 'nurs_case_finals_poll_later';
export const FINALS_POLL_CLOSES_AT = Date.parse('2026-12-07T23:00:00+03:00');
export const FINALS_POLL_CLOSES_LABEL = 'الإثنين 7 ديسمبر، 11 مساءً بتوقيت الرياض';

export const FINALS_POLL_COPY = {
  title: 'هل يُوقف تحدي دراسة الحالة خلال الاختبارات النهائية؟',
  intro: 'مع اقتراب الاختبارات النهائية، نود معرفة رأيكم في إيقاف تحدي دراسة الحالة خلال هذه الفترة.',
  note: 'في حال موافقة الأغلبية على الإيقاف، يُعلَن موعد العودة قبل تنفيذ الإيقاف. وفي حال عدم الموافقة، يستمر التحدي يومياً.',
};

export type FinalsChoice = 'pause' | 'continue';

export type FinalsVote = {
  id: string;
  choice: FinalsChoice;
  name: string;
  phone: string;
  createdAt: string;
  timestamp: number;
};

export const FINALS_CHOICE_LABEL: Record<FinalsChoice, string> = {
  pause: 'نعم، يُوقف التحدي',
  continue: 'لا، يستمر التحدي',
};

export function isFinalsPollOpen(now = Date.now()) {
  return now < FINALS_POLL_CLOSES_AT;
}

export function summarizeFinalsVotes(rows: FinalsVote[]) {
  return {
    total: rows.length,
    pause: rows.filter((row) => row.choice === 'pause').length,
    continue: rows.filter((row) => row.choice === 'continue').length,
  };
}

function voteIdForPhone(phone: string) {
  return canonicalPhone(phone) || '';
}

function asChoice(value: unknown): FinalsChoice {
  return value === 'continue' ? 'continue' : 'pause';
}

export function hasLocalFinalsVote() {
  if (typeof window === 'undefined') return false;
  return localStorage.getItem(FINALS_POLL_SEEN_KEY) === '1';
}

export function markLocalFinalsVote() {
  if (typeof window === 'undefined') return;
  localStorage.setItem(FINALS_POLL_SEEN_KEY, '1');
}

export function hasSessionFinalsLater() {
  if (typeof window === 'undefined') return false;
  return sessionStorage.getItem(FINALS_POLL_LATER_KEY) === '1';
}

export function markSessionFinalsLater() {
  if (typeof window === 'undefined') return;
  sessionStorage.setItem(FINALS_POLL_LATER_KEY, '1');
}

export async function hasExistingFinalsVote(db: Firestore, phone: string) {
  if (hasLocalFinalsVote()) return true;
  const id = voteIdForPhone(phone);
  if (!id) return false;
  try {
    const snap = await getDoc(doc(db, FINALS_POLL_COLLECTION, id));
    if (!snap.exists()) return false;
    markLocalFinalsVote();
    return true;
  } catch {
    return hasLocalFinalsVote();
  }
}

export async function loadFinalsVotes(db: Firestore): Promise<FinalsVote[]> {
  const snap = await getDocs(collection(db, FINALS_POLL_COLLECTION));
  return snap.docs
    .map((row) => {
      const data = row.data();
      return {
        id: row.id,
        choice: asChoice(data.choice),
        name: String(data.name || '').trim() || 'مشارك',
        phone: canonicalPhone(String(data.phone || '')) || String(data.phone || '').trim(),
        createdAt: String(data.createdAt || ''),
        timestamp: Number(data.timestamp || 0),
      } satisfies FinalsVote;
    })
    .sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
}

export async function submitFinalsVote(
  db: Firestore,
  input: { choice: FinalsChoice; name: string; phone: string }
) {
  const now = Date.now();
  const phone = voteIdForPhone(input.phone);
  if (!phone) throw new Error('missing-phone');
  await setDoc(doc(db, FINALS_POLL_COLLECTION, phone), {
    choice: input.choice,
    name: input.name.trim() || 'مشارك',
    phone,
    createdAt: new Date(now).toISOString(),
    timestamp: now,
  });
  markLocalFinalsVote();
}

export async function deleteFinalsVote(db: Firestore, id: string) {
  await deleteDoc(doc(db, FINALS_POLL_COLLECTION, id));
}
