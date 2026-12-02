import { Firestore, collection, doc, getDoc, getDocs, increment, limit, query, runTransaction, setDoc, updateDoc, where } from 'firebase/firestore';
import { ADMIN_PHONE } from './authIdentity';
import { canonicalPhone } from './certificatesLookup';
import { auth } from './firebase';
import { markCasePushDay } from './clubPush';

export type ScoreAdjustment = {
  delta: number;
  byPhone: string;
  byName: string;
  at: number;
};

export function riyadhParts(ms = Date.now()) {
  const bag: Record<string, string> = {};
  for (const part of new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Riyadh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(ms))) {
    if (part.type !== 'literal') bag[part.type] = part.value;
  }
  return {
    ymd: `${bag.year}-${bag.month}-${bag.day}`,
    weekday: bag.weekday || '',
    hour: Number(bag.hour || 0),
    minute: Number(bag.minute || 0),
    second: Number(bag.second || 0),
  };
}

export const CASE_STUDY_SOLVE_MS = 90 * 1000;
/** مهلة قصيرة بعد 0:00 للضغط على إرسال ما تم اختياره — بعدها يُقفل اليوم */
export const CASE_STUDY_SUBMIT_GRACE_MS = 2 * 60 * 1000;
/** أقل وقت معقول لاحتساب «الأسرع حلاً» — يمنع إرسال فوري/ثغرة التايمر */
export const CASE_STUDY_MIN_RACE_SOLVE_MS = 3000;
export const CASE_STUDY_ATTEMPTS_COL = 'case_study_attempts';
export const CASE_STUDY_SUBMISSIONS_COL = 'case_study_submissions';

export function caseSolveTimerKey(ymd = riyadhParts().ymd) {
  return `nurs_case_solve_v4_${ymd}`;
}

export function caseSolveAttemptId(phone: string, ymd = riyadhParts().ymd) {
  const key = canonicalPhone(phone) || String(phone || '').trim();
  return `${key}_${ymd}`;
}

export function isCaseStudyStaffPhone(phone?: string | null) {
  return canonicalPhone(phone || '') === canonicalPhone(ADMIN_PHONE);
}

export function solveDurationMs(sub: Record<string, any> | null | undefined) {
  const used = Number(sub?.solveMs);
  if (!Number.isFinite(used) || used <= 0) return null;
  return Math.min(CASE_STUDY_SOLVE_MS, Math.max(1, Math.round(used)));
}

/** وقت الحل المعتمد لسباق الأسرع — يستبعد الأوقات المستحيلة وطاقم الموقع */
export function solveDurationMsForRace(sub: Record<string, any> | null | undefined) {
  if (isCaseStudyStaffPhone(personPhone(sub))) return null;
  const used = solveDurationMs(sub);
  if (used == null || used < CASE_STUDY_MIN_RACE_SOLVE_MS) return null;
  return used;
}

export type CaseSolveAttempt = {
  id: string;
  phone: string;
  day: string;
  startedAt: number;
  submittedAt?: number | null;
  submissionId?: string | null;
  score?: number | null;
};

export const FIRST_PLACE_BONUS_POINTS = 3;
export const FIRST_PLACE_BONUS_LABEL = '3+ بمناسبة حصول نادي التمريض على المركز الاول';
const FIRST_PLACE_BONUS_FROM_MS = Date.parse('2026-11-18T12:00:00+03:00');
const FIRST_PLACE_BONUS_UNTIL_MS = Date.parse('2026-11-19T00:00:00+03:00');

export function firstPlaceBonusAmount(now = Date.now()) {
  return now >= FIRST_PLACE_BONUS_FROM_MS && now < FIRST_PLACE_BONUS_UNTIL_MS
    ? FIRST_PLACE_BONUS_POINTS
    : 0;
}

export type CaseStudySubmitPayload = {
  studentName: string;
  phone: string;
  score: number;
  solveScore: number;
  solveMs: number;
  total: number;
  bonusQuestionId: number | null;
  bonusAmount: number;
  persistenceBonus: number;
  persistenceWeek: string | null;
  awardBonus: number;
  answers: Record<number, number>;
};

function readAttemptData(id: string, phone: string, day: string, data: Record<string, any> | undefined): CaseSolveAttempt {
  const startedAt = Number(data?.startedAt);
  const submittedAt = Number(data?.submittedAt);
  return {
    id,
    phone,
    day,
    startedAt: Number.isFinite(startedAt) && startedAt > 1_000_000_000_000 ? startedAt : 0,
    submittedAt: Number.isFinite(submittedAt) && submittedAt > 1_000_000_000_000 ? submittedAt : null,
    submissionId: data?.submissionId ? String(data.submissionId) : null,
    score: typeof data?.score === 'number' ? data.score : null,
  };
}

export async function readCaseSolveAttempt(db: Firestore, phone: string, now = Date.now()): Promise<CaseSolveAttempt | null> {
  const key = canonicalPhone(phone) || String(phone || '').trim();
  if (!key) return null;
  const day = riyadhParts(now).ymd;
  const id = caseSolveAttemptId(key, day);
  const snap = await getDoc(doc(db, CASE_STUDY_ATTEMPTS_COL, id));
  if (!snap.exists()) return null;
  return readAttemptData(id, key, day, snap.data() as Record<string, any>);
}

function isQuotaError(err: unknown) {
  const code = String((err as { code?: string })?.code || '');
  const message = String((err as { message?: string })?.message || '');
  return code.includes('resource-exhausted') || /quota|resource.?exhausted/i.test(message);
}

export async function ensureCaseSolveAttempt(db: Firestore, phone: string, now = Date.now()): Promise<CaseSolveAttempt> {
  const key = canonicalPhone(phone) || String(phone || '').trim();
  if (!key) throw new Error('رقم الجوال مطلوب لبدء وقت الحل.');
  const day = riyadhParts(now).ymd;
  const id = caseSolveAttemptId(key, day);
  const ref = doc(db, CASE_STUDY_ATTEMPTS_COL, id);

  // قراءة أولاً لتفادي كتابة بلا حاجة (مهم عند امتلاء حصة Firebase)
  const existing = await getDoc(ref);
  if (existing.exists()) {
    return readAttemptData(id, key, day, existing.data() as Record<string, any>);
  }

  try {
    return await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (snap.exists()) {
        return readAttemptData(id, key, day, snap.data() as Record<string, any>);
      }
      tx.set(ref, {
        phone: key,
        day,
        startedAt: now,
        createdAt: new Date(now).toISOString(),
        submittedAt: null,
        submissionId: null,
      });
      return { id, phone: key, day, startedAt: now, submittedAt: null, submissionId: null, score: null };
    });
  } catch (err) {
    const again = await getDoc(ref).catch(() => null);
    if (again?.exists()) {
      return readAttemptData(id, key, day, again.data() as Record<string, any>);
    }
    if (isQuotaError(err)) {
      throw new Error('السيرفر ممتلئ مؤقتاً (حصة Firebase). حاول بعد دقيقة أو حدّث الصفحة.');
    }
    throw err;
  }
}

export function caseAttemptDeadline(startedAt: number) {
  return startedAt + CASE_STUDY_SOLVE_MS;
}

export function caseAttemptSubmitDeadline(startedAt: number) {
  return startedAt + CASE_STUDY_SOLVE_MS + CASE_STUDY_SUBMIT_GRACE_MS;
}

export function isCaseAttemptExpired(startedAt: number, now = Date.now()) {
  return Number.isFinite(startedAt) && startedAt > 0 && now >= caseAttemptDeadline(startedAt);
}

/** تسجيل حل اليوم مرة واحدة فقط، مربوط بمحاولة الوقت على السيرفر */
export async function submitCaseStudyLocked(
  db: Firestore,
  payload: CaseStudySubmitPayload,
  now = Date.now()
) {
  const key = canonicalPhone(payload.phone) || String(payload.phone || '').trim();
  if (!key) throw new Error('رقم الجوال مطلوب.');
  const day = riyadhParts(now).ymd;
  const attemptId = caseSolveAttemptId(key, day);
  const attemptRef = doc(db, CASE_STUDY_ATTEMPTS_COL, attemptId);
  const submissionRef = doc(db, CASE_STUDY_SUBMISSIONS_COL, attemptId);

  const result = await runTransaction(db, async (tx) => {
    const attemptSnap = await tx.get(attemptRef);
    const submissionSnap = await tx.get(submissionRef);
    if (!attemptSnap.exists()) {
      throw new Error('ابدأ وقت الحل من جهاز واحد أولاً، ثم أرسل الإجابة.');
    }
    const attempt = readAttemptData(attemptId, key, day, attemptSnap.data() as Record<string, any>);
    if (submissionSnap.exists()) {
      const prev = submissionSnap.data() as Record<string, any>;
      if (!attempt.submittedAt) {
        tx.update(attemptRef, {
          submittedAt: submissionMs(prev) || now,
          submissionId: attemptId,
          score: Number(prev.score) || 0,
          sealedAt: now,
        });
      }
      return {
        already: true as const,
        submissionId: attemptId,
        score: Number(prev.score) || 0,
        startedAt: attempt.startedAt,
      };
    }
    if (attempt.submittedAt) {
      return { already: true as const, submissionId: attempt.submissionId, score: attempt.score, startedAt: attempt.startedAt };
    }
    if (!attempt.startedAt) {
      throw new Error('وقت الحل غير صالح. حدّث الصفحة.');
    }
    if (now > caseAttemptSubmitDeadline(attempt.startedAt)) {
      throw new Error('انتهت مهلة تسجيل حل اليوم على كل الأجهزة.');
    }

    const solveMs = Math.min(
      CASE_STUDY_SOLVE_MS,
      Math.max(1, Math.round(payload.solveMs || (now - attempt.startedAt)))
    );
    const when = new Date(now);
    const row = {
      studentName: String(payload.studentName || '').trim() || 'مشارك',
      phone: key,
      score: Number(payload.score) || 0,
      solveScore: Number(payload.solveScore) || 0,
      solveMs,
      total: Number(payload.total) || 3,
      bonusQuestionId: payload.bonusQuestionId,
      bonusAmount: Number(payload.bonusAmount) || 0,
      persistenceBonus: Number(payload.persistenceBonus) || 0,
      persistenceWeek: payload.persistenceWeek,
      awardBonus: Number(payload.awardBonus) || 0,
      answers: payload.answers || {},
      timestamp: now,
      createdAt: when.toISOString(),
      dateStr: when.toLocaleDateString('ar-EG', { timeZone: 'Asia/Riyadh' }),
      timeStr: when.toLocaleTimeString('ar-EG', { timeZone: 'Asia/Riyadh' }),
      attemptId,
      day,
    };

    tx.set(submissionRef, row);
    tx.update(attemptRef, {
      submittedAt: now,
      submissionId: attemptId,
      score: row.score,
      sealedAt: now,
    });

    return { already: false as const, submissionId: attemptId, score: row.score, startedAt: attempt.startedAt, row };
  });

  if (!result.already && result.row) {
    try {
      await patchPublishedCaseBoard(db, result.row);
    } catch (err) {
      console.error(err);
    }
    void markCasePushDay(db, key, day).catch(() => undefined);
  }

  return result;
}

/** إذا انتهى الوقت ولم يُسجَّل حل — يُقفل اليوم بصفر على كل الأجهزة */
export async function sealExpiredCaseAttempt(
  db: Firestore,
  phone: string,
  studentName = '',
  now = Date.now()
) {
  const key = canonicalPhone(phone) || String(phone || '').trim();
  if (!key) throw new Error('رقم الجوال مطلوب.');
  const day = riyadhParts(now).ymd;
  const attemptId = caseSolveAttemptId(key, day);
  const attemptRef = doc(db, CASE_STUDY_ATTEMPTS_COL, attemptId);
  const submissionRef = doc(db, CASE_STUDY_SUBMISSIONS_COL, attemptId);

  const result = await runTransaction(db, async (tx) => {
    const attemptSnap = await tx.get(attemptRef);
    const submissionSnap = await tx.get(submissionRef);
    if (!attemptSnap.exists()) {
      return { sealed: false as const, already: false as const, score: null as number | null, submissionId: null as string | null };
    }
    const attempt = readAttemptData(attemptId, key, day, attemptSnap.data() as Record<string, any>);
    if (submissionSnap.exists()) {
      const prev = submissionSnap.data() as Record<string, any>;
      if (!attempt.submittedAt) {
        tx.update(attemptRef, {
          submittedAt: submissionMs(prev) || now,
          submissionId: attemptId,
          score: Number(prev.score) || 0,
          sealedAt: now,
        });
      }
      return {
        sealed: true as const,
        already: true as const,
        score: Number(prev.score) || 0,
        submissionId: attemptId,
      };
    }
    if (attempt.submittedAt) {
      return {
        sealed: true as const,
        already: true as const,
        score: attempt.score ?? 0,
        submissionId: attempt.submissionId,
      };
    }
    if (!isCaseAttemptExpired(attempt.startedAt, now)) {
      return { sealed: false as const, already: false as const, score: null, submissionId: null };
    }

    const when = new Date(now);
    const row = {
      studentName: String(studentName || '').trim() || 'مشارك',
      phone: key,
      score: 0,
      solveScore: 0,
      solveMs: CASE_STUDY_SOLVE_MS,
      total: 3,
      bonusQuestionId: null,
      bonusAmount: 0,
      persistenceBonus: 0,
      persistenceWeek: null,
      answers: {},
      timestamp: now,
      createdAt: when.toISOString(),
      dateStr: when.toLocaleDateString('ar-EG', { timeZone: 'Asia/Riyadh' }),
      timeStr: when.toLocaleTimeString('ar-EG', { timeZone: 'Asia/Riyadh' }),
      attemptId,
      day,
      sealedExpired: true,
    };

    tx.set(submissionRef, row);
    tx.update(attemptRef, {
      submittedAt: now,
      submissionId: attemptId,
      score: 0,
      sealedAt: now,
      sealedExpired: true,
    });

    return {
      sealed: true as const,
      already: false as const,
      score: 0,
      submissionId: attemptId,
      row,
    };
  });

  if (result.sealed && !result.already && 'row' in result && result.row) {
    try {
      await patchPublishedCaseBoard(db, result.row);
    } catch (err) {
      console.error(err);
    }
  }
  return result;
}

export function formatSolveClock(leftMs: number) {
  const left = Math.max(0, leftMs);
  const minutes = Math.floor(left / 60000);
  const seconds = Math.floor((left % 60000) / 1000);
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

export function formatRiyadhCountdown(ms = Date.now()) {
  const part = riyadhParts(ms);
  const elapsed = part.hour * 3600000 + part.minute * 60000 + part.second * 1000;
  const left = Math.max(0, 24 * 3600000 - elapsed);
  const hours = Math.floor(left / 3600000);
  const mins = Math.floor((left % 3600000) / 60000);
  return `${hours} ساعة و ${mins} دقيقة`;
}

export function addDaysYmd(ymd: string, days: number) {
  const [year, month, day] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(year, month - 1, day));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

export function weekStartSunday(ymd: string) {
  const [year, month, day] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(year, month - 1, day));
  dt.setUTCDate(dt.getUTCDate() - dt.getUTCDay());
  return dt.toISOString().slice(0, 10);
}

export function isRiyadhThursday(ms = Date.now()) {
  return riyadhParts(ms).weekday === 'Thu';
}

export function submissionMs(sub: Record<string, any> | null | undefined) {
  const timestamp = Number(sub?.timestamp);
  if (Number.isFinite(timestamp) && timestamp > 1_000_000_000_000) return timestamp;
  const created = sub?.createdAt || sub?.submittedAt;
  if (typeof created === 'number' && created > 1_000_000_000_000) return created;
  const parsed = Date.parse(String(created || ''));
  return Number.isFinite(parsed) ? parsed : 0;
}

export function submissionDayKey(sub: Record<string, any> | null | undefined) {
  const ms = submissionMs(sub);
  return ms ? riyadhParts(ms).ymd : '';
}

export function formatCaseDate(sub: Record<string, any> | null | undefined) {
  const ms = submissionMs(sub);
  if (!ms) return 'تاريخ غير مسجّل';
  return new Date(ms).toLocaleString('ar-EG', {
    timeZone: 'Asia/Riyadh',
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

export function formatDayLabel(ymd: string) {
  if (!ymd) return '';
  return new Date(`${ymd}T12:00:00+03:00`).toLocaleDateString('ar-EG', {
    timeZone: 'Asia/Riyadh',
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

export function personPhone(sub: Record<string, any> | null | undefined) {
  return canonicalPhone(String(sub?.phone || sub?.phoneNumber || ''));
}

function foldedCaseName(value: string) {
  return value
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه');
}

/**
 * حسابان لنفس المشاركة بعد تعطل الدخول: التسليمات القديمة رجع رقمها إلى 07،
 * والحساب الحالي 0580478808. الصدارة تجمعهما في صف واحد.
 */
const CASE_BOARD_ALIASES: Array<{ from: string; to: string; name: string }> = [
  { from: '07', to: '0580478808', name: 'آلاء مهدي العوامي' },
];

export function caseBoardIdentity(sub: Record<string, any> | null | undefined) {
  const phone = personPhone(sub);
  const studentName = String(sub?.studentName || 'مشارك').trim() || 'مشارك';
  const alias = CASE_BOARD_ALIASES.find(
    (item) => item.from === phone && foldedCaseName(item.name) === foldedCaseName(studentName)
  );
  if (!alias) return { phone, studentName };
  return { phone: alias.to, studentName: alias.name };
}

export function adjustmentsOf(sub: Record<string, any> | null | undefined): ScoreAdjustment[] {
  return Array.isArray(sub?.scoreAdjustments) ? sub.scoreAdjustments : [];
}

export function adjustmentSum(sub: Record<string, any> | null | undefined) {
  return adjustmentsOf(sub).reduce((sum, item) => sum + Number(item.delta || 0), 0);
}

export type ScoreBreakdown = {
  solve: number;
  surprise: number;
  persistence: number;
  adminLogged: number;
  unverified: number;
  total: number;
};

export function scoreBreakdown(sub: Record<string, any> | null | undefined): ScoreBreakdown {
  const total = Number(sub?.score || 0);
  const surprise = Number(sub?.bonusAmount || 0);
  const persistence = Number(sub?.persistenceBonus || 0);
  const award = Number(sub?.awardBonus || 0);
  const adminLogged = adjustmentSum(sub);
  const cap = Number(sub?.total || 3) + surprise;
  if (typeof sub?.solveScore === 'number') {
    const solve = Number(sub.solveScore);
    return {
      solve,
      surprise,
      persistence,
      adminLogged,
      unverified: Math.max(0, total - solve - persistence - adminLogged - award),
      total,
    };
  }
  const estimatedSolve = Math.min(Math.max(0, total - adminLogged - persistence - award), cap);
  return {
    solve: estimatedSolve,
    surprise,
    persistence,
    adminLogged,
    unverified: Math.max(0, total - estimatedSolve - persistence - adminLogged - award),
    total,
  };
}

export function uniqueDaysThisWeek(submissions: Array<Record<string, any>>, phone: string, todayYmd: string) {
  const start = weekStartSunday(todayYmd);
  const key = canonicalPhone(phone);
  const days = new Set<string>();
  if (!key) return days;
  for (const sub of submissions) {
    if (personPhone(sub) !== key) continue;
    const day = submissionDayKey(sub);
    if (day && day >= start && day <= todayYmd) days.add(day);
  }
  return days;
}

export function hasPersistenceThisWeek(submissions: Array<Record<string, any>>, phone: string, weekKey: string) {
  const key = canonicalPhone(phone);
  return submissions.some((sub) => {
    if (personPhone(sub) !== key) return false;
    if (String(sub.persistenceWeek || '') === weekKey) return true;
    return Number(sub.persistenceBonus || 0) > 0 && submissionDayKey(sub) >= weekKey;
  });
}

export function persistenceForSubmit(
  submissions: Array<Record<string, any>>,
  phone: string,
  now = Date.now()
) {
  if (!isRiyadhThursday(now)) return { amount: 0, weekKey: '' };
  const today = riyadhParts(now).ymd;
  const weekKey = weekStartSunday(today);
  if (hasPersistenceThisWeek(submissions, phone, weekKey)) return { amount: 0, weekKey };
  const days = uniqueDaysThisWeek(
    [...submissions, { phone, timestamp: now }],
    phone,
    today
  );
  return { amount: days.size >= 5 ? 2 : 0, weekKey };
}

export async function grantThursdayPersistence(db: Firestore, submissions: Array<Record<string, any>>) {
  const today = riyadhParts();
  if (today.weekday !== 'Thu') {
    throw new Error('بونص شكر الاستمرارية يُصرف يوم الخميس.');
  }
  const weekKey = weekStartSunday(today.ymd);
  const byPhone = new Map<string, Array<Record<string, any>>>();
  for (const sub of submissions) {
    const phone = personPhone(sub);
    if (!phone) continue;
    const day = submissionDayKey(sub);
    if (!day || day < weekKey || day > today.ymd) continue;
    const list = byPhone.get(phone) || [];
    list.push(sub);
    byPhone.set(phone, list);
  }

  let granted = 0;
  for (const [phone, rows] of byPhone) {
    if (hasPersistenceThisWeek(submissions, phone, weekKey)) continue;
    const days = new Set(rows.map((row) => submissionDayKey(row)).filter(Boolean));
    if (days.size < 5) continue;
    const target = rows.find((row) => submissionDayKey(row) === today.ymd);
    if (!target?.id) continue;
    await updateDoc(doc(db, 'case_study_submissions', target.id), {
      score: increment(2),
      persistenceBonus: 2,
      persistenceWeek: weekKey,
    });
    granted += 1;
  }
  return granted;
}

type SubmissionsCache = { at: number; rows: Array<Record<string, any>> };
let submissionsCache: SubmissionsCache | null = null;
/** كاش أطول يقلل مسح المجموعة الكاملة عند التنقل المتكرر دون كسر التحديث بعد الإرسال (invalidate). */
const SUBMISSIONS_CACHE_MS = 15 * 60 * 1000;

/**
 * تعويض إداري لأيام انقطع فيها الحل بغير ذنب المتسابق (مثل امتلاء حصة Spark).
 * يُحقَن عند القراءة فقط؛ إن وُجد تسليم حقيقي بنفس اليوم بـ ≥ النقاط المعوَّضة يُتجاهل.
 * solveMs هنا لسباق «الأسرع» حتى تتعادل جوري مع طارق وغلا بعد تعويض اليوم.
 */
export const ADMIN_CASE_DAY_CREDITS: Array<{
  phone: string;
  day: string;
  studentName: string;
  score: number;
  solveScore: number;
  solveMs: number;
  note: string;
}> = [
  {
    phone: '0558591612',
    day: '2026-11-07',
    studentName: 'جوري مبارك الشمري',
    score: 3,
    solveScore: 3,
    solveMs: 15_000,
    note: 'تعويض تعذر الحل بسبب امتلاء حصة Firebase',
  },
  {
    phone: '0534955294',
    day: '2026-11-11',
    studentName: 'ديم خالد العبيدان',
    // الصدارة العامة فيها 3 من تعديلات إدارية على نفس التسليم. score يبقى 0 حتى لا تُحسب مرتين.
    score: 0,
    solveScore: 3,
    solveMs: CASE_STUDY_SOLVE_MS,
    note: 'تعويض تعليق الكيس ستدي يوم الأربعاء: 3 من 3 لصدارة الأسبوع، بلا سباق الأسرع',
  },
];

function rawSolvePoints(sub: Record<string, any>) {
  const surprise = Number(sub.bonusAmount || 0);
  const persistence = Number(sub.persistenceBonus || 0);
  const award = Number(sub.awardBonus || 0);
  const admin = adjustmentSum(sub);
  const totalScore = Number(sub.score || 0);
  const stripped = typeof sub.solveScore === 'number'
    ? Number(sub.solveScore) - surprise
    : totalScore - surprise - persistence - admin - award;
  return Math.max(0, Math.round(stripped));
}

export function withAdminCaseDayCredits(rows: Array<Record<string, any>>) {
  const list = Array.isArray(rows) ? [...rows] : [];
  for (const credit of ADMIN_CASE_DAY_CREDITS) {
    const phone = canonicalPhone(credit.phone);
    if (!phone) continue;
    const covered = list.some(
      (row) => personPhone(row) === phone
        && submissionDayKey(row) === credit.day
        && rawSolvePoints(row) >= credit.solveScore
    );
    if (covered) continue;
    const createdAtMs = Date.parse(`${credit.day}T18:30:00+03:00`);
    const id = caseSolveAttemptId(phone, credit.day);
    list.push({
      id,
      phone,
      studentName: credit.studentName,
      day: credit.day,
      score: credit.score,
      solveScore: credit.solveScore,
      solveMs: credit.solveMs,
      createdAt: createdAtMs,
      createdAtMs,
      timestamp: createdAtMs,
      adminDayCredit: true,
      adminCreditNote: credit.note,
      attemptId: id,
    });
  }
  return list.sort((a, b) => submissionMs(b) - submissionMs(a));
}

export function invalidateCaseSubmissionsCache() {
  submissionsCache = null;
}

export async function loadCaseSubmissions(db: Firestore, options?: { force?: boolean }) {
  if (!options?.force && submissionsCache && Date.now() - submissionsCache.at < SUBMISSIONS_CACHE_MS) {
    return withAdminCaseDayCredits(submissionsCache.rows);
  }
  const snap = await getDocs(collection(db, CASE_STUDY_SUBMISSIONS_COL));
  const rows = snap.docs
    .map((row) => ({ id: row.id, ...row.data() } as Record<string, any>))
    .sort((a, b) => submissionMs(b) - submissionMs(a));
  submissionsCache = { at: Date.now(), rows };
  const credited = withAdminCaseDayCredits(rows);
  void publishCaseLeaderboard(db, credited).catch((err) => console.error(err));
  return credited;
}

/** قراءة تسليم اليوم بجوال واحد — قراءة واحدة بدل مسح كل السجل */
export async function loadTodayCaseSubmission(db: Firestore, phone: string, now = Date.now()) {
  const key = canonicalPhone(phone) || String(phone || '').trim();
  if (!key) return null;
  const day = riyadhParts(now).ymd;
  const credited = withAdminCaseDayCredits([]).find(
    (row) => personPhone(row) === key && submissionDayKey(row) === day
  );

  const id = caseSolveAttemptId(key, day);
  try {
    const direct = await getDoc(doc(db, CASE_STUDY_SUBMISSIONS_COL, id));
    if (direct.exists()) {
      const row = { id: direct.id, ...direct.data() } as Record<string, any>;
      if (rawSolvePoints(row) >= (credited?.solveScore || 0)) return row;
    }
  } catch (err) {
    console.error(err);
  }
  return credited || null;
}

export async function loadCaseSubmissionsForPhone(db: Firestore, phone: string, max = 40) {
  const key = canonicalPhone(phone) || String(phone || '').trim();
  if (!key) return [] as Array<Record<string, any>>;
  try {
    const snap = await getDocs(
      query(collection(db, CASE_STUDY_SUBMISSIONS_COL), where('phone', '==', key), limit(max))
    );
    const rows = snap.docs
      .map((row) => ({ id: row.id, ...row.data() } as Record<string, any>))
      .sort((a, b) => submissionMs(b) - submissionMs(a));
    return withAdminCaseDayCredits(rows).filter((row) => personPhone(row) === key);
  } catch (err) {
    console.error(err);
    return withAdminCaseDayCredits([]).filter((row) => personPhone(row) === key);
  }
}

export type CaseLeaderboardRow = {
  phone: string;
  studentName: string;
  totalScore: number;
  latestTs: number;
  /** أول يوم في السلسلة الحالية إذا بدأت قبل ملخص اللوحة. */
  streakStart?: string;
};

export const CASE_STUDY_DISTINGUISHED_COUNT = 5;

export function aggregateCaseLeaderboard(submissions: Array<Record<string, any>>): CaseLeaderboardRow[] {
  const byKey: Record<string, CaseLeaderboardRow> = {};

  for (const data of submissions) {
    const { phone, studentName } = caseBoardIdentity(data);
    const key = phone || `name:${studentName}`;
    const latestTs = submissionMs(data);
    if (!byKey[key]) {
      byKey[key] = { phone, studentName, totalScore: 0, latestTs: 0 };
    }
    byKey[key].totalScore += Number(data.score) || 0;
    if (latestTs >= byKey[key].latestTs) {
      byKey[key].latestTs = latestTs;
      byKey[key].studentName = studentName;
      if (phone) byKey[key].phone = phone;
    }
  }

  return Object.values(byKey).sort((a, b) => (
    b.totalScore - a.totalScore
    || a.latestTs - b.latestTs
    || a.studentName.localeCompare(b.studentName, 'ar')
  ));
}

const CASE_BOARD_DOC_ID = 'case_leaderboard';
export const CASE_BOARD_DAY_START = '2026-10-29';

/** سلاسل بدأت قبل ملخص اللوحة، والأيام الأقدم ما عادت داخل الملخص. */
const REMEMBERED_STREAK_STARTS: Record<string, string> = {
  '0554484364': '2026-10-05',
};

export function rememberedStreakStart(phone?: string | null) {
  const key = canonicalPhone(String(phone || ''));
  return key ? REMEMBERED_STREAK_STARTS[key] || '' : '';
}
const CASE_BOARD_CACHE_KEY = 'nurs_case_board_v1';
const CASE_BOARD_CACHE_MS = 60 * 1000;

function currentStreakStart(days: Set<string>) {
  const end = [...days].sort().at(-1);
  if (!end) return '';
  let cursor = end;
  while (days.has(addDaysYmd(cursor, -1))) cursor = addDaysYmd(cursor, -1);
  return cursor < CASE_BOARD_DAY_START ? cursor : '';
}

function buildPublishedCaseBoard(rows: Array<Record<string, any>>) {
  const totals = new Map<string, CaseLeaderboardRow>();
  const history = new Map<string, Set<string>>();
  const days: Array<Record<string, unknown>> = [];
  for (const row of rows) {
    const { phone, studentName } = caseBoardIdentity(row);
    const key = phone || `name:${studentName}`;
    const ms = submissionMs(row);
    const current = totals.get(key) || { phone, studentName, totalScore: 0, latestTs: 0 };
    current.totalScore += Number(row.score) || 0;
    if (ms >= current.latestTs) {
      current.latestTs = ms;
      current.studentName = studentName;
      if (phone) current.phone = phone;
    }
    totals.set(key, current);
    const day = submissionDayKey(row);
    if (day) {
      const owned = history.get(key) || new Set<string>();
      owned.add(day);
      history.set(key, owned);
    }
    if (!day || day < CASE_BOARD_DAY_START) continue;
    const adjust = adjustmentSum(row);
    const dayRow: Record<string, unknown> = {
      phone,
      studentName,
      day,
      score: Number(row.score) || 0,
      solveScore: typeof row.solveScore === 'number' ? row.solveScore : null,
      solveMs: Number(row.solveMs) || 0,
      bonusAmount: Number(row.bonusAmount) || 0,
      persistenceBonus: Number(row.persistenceBonus) || 0,
      awardBonus: Number(row.awardBonus) || 0,
      timestamp: ms,
    };
    if (adjust) dayRow.scoreAdjustments = [{ delta: adjust }];
    days.push(dayRow);
  }
  for (const [key, current] of totals) {
    const computed = currentStreakStart(history.get(key) || new Set());
    const remembered = rememberedStreakStart(current.phone);
    const start = [computed, remembered].filter(Boolean).sort()[0] || '';
    if (start) current.streakStart = start;
  }
  const payload = {
    updatedAt: Date.now(),
    totals: [...totals.values()],
    days: JSON.stringify(days).length > 850_000
      ? days.map(({ studentName: _name, ...rest }) => rest)
      : days,
  };
  return payload;
}

function rememberPublishedBoard(payload: { totals: CaseLeaderboardRow[]; days: Array<Record<string, any>> }) {
  if (typeof window === 'undefined') return;
  try {
    const raw = JSON.stringify({ at: Date.now(), totals: payload.totals, days: payload.days });
    if (raw.length > 1_500_000) return;
    sessionStorage.setItem(CASE_BOARD_CACHE_KEY, raw);
  } catch {
    /* private mode or quota */
  }
}

function slimPublishedDay(row: Record<string, any>) {
  const { phone, studentName } = caseBoardIdentity(row);
  const adjust = adjustmentSum(row);
  const dayRow: Record<string, unknown> = {
    phone,
    studentName,
    day: submissionDayKey(row),
    score: Number(row.score) || 0,
    solveScore: typeof row.solveScore === 'number' ? row.solveScore : null,
    solveMs: Number(row.solveMs) || 0,
    bonusAmount: Number(row.bonusAmount) || 0,
    persistenceBonus: Number(row.persistenceBonus) || 0,
    awardBonus: Number(row.awardBonus) || 0,
    timestamp: submissionMs(row),
  };
  if (adjust) dayRow.scoreAdjustments = [{ delta: adjust }];
  return dayRow;
}

function mergeRowIntoBoard(data: Record<string, any>, row: Record<string, any>) {
  if (!Array.isArray(data.totals)) return null;
  const { phone, studentName } = caseBoardIdentity(row);
  const key = phone || `name:${studentName}`;
  const ms = submissionMs(row);
  const day = submissionDayKey(row);
  const score = Number(row.score) || 0;
  const totals = (data.totals as CaseLeaderboardRow[]).map((item) => ({ ...item }));
  let current = totals.find((item) => (item.phone || `name:${item.studentName}`) === key);
  if (!current) {
    current = { phone, studentName, totalScore: 0, latestTs: 0 };
    totals.push(current);
  }
  const days = (Array.isArray(data.days) ? data.days : []).map((item) => ({ ...item }));
  const index = days.findIndex((item) => String(item.phone || '') === phone && String(item.day || '') === day);
  if (index >= 0) {
    current.totalScore += score - (Number(days[index].score) || 0);
    days[index] = slimPublishedDay(row);
  } else {
    current.totalScore += score;
    if (day && day >= CASE_BOARD_DAY_START) days.push(slimPublishedDay(row));
  }
  if (ms >= Number(current.latestTs || 0)) {
    current.latestTs = ms;
    current.studentName = studentName;
    if (phone) current.phone = phone;
  }
  let packed = days;
  if (JSON.stringify(packed).length > 850_000) {
    const cutoff = addDaysYmd(riyadhParts().ymd, -70);
    packed = packed.filter((item) => String(item.day || '') >= cutoff);
  }
  return { updatedAt: Date.now(), totals, days: packed };
}

async function patchPublishedCaseBoard(db: Firestore, row: Record<string, any>) {
  const ref = doc(db, 'site_settings', CASE_BOARD_DOC_ID);
  const next = await runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    if (!snap.exists()) return null;
    const merged = mergeRowIntoBoard(snap.data() as Record<string, any>, row);
    if (!merged) return null;
    tx.set(ref, merged);
    return merged;
  });
  if (next) rememberPublishedBoard(next);
}

async function publishCaseLeaderboard(db: Firestore, rows: Array<Record<string, any>>) {
  const payload = buildPublishedCaseBoard(rows);
  await setDoc(doc(db, 'site_settings', CASE_BOARD_DOC_ID), payload);
  rememberPublishedBoard(payload);
}

/** أول فتح للوحة يبني الملخص مرة واحدة. بعدها كل تسليم يحدّث صاحبه فقط. */
export async function ensurePublishedCaseBoard(db: Firestore) {
  const ready = await loadPublishedCaseBoard(db);
  if (ready) return ready;
  if (typeof window === 'undefined' || !auth.currentUser) return null;

  const lockRef = doc(db, 'site_settings', 'case_leaderboard_lock');
  const boardRef = doc(db, 'site_settings', CASE_BOARD_DOC_ID);
  let won = false;
  try {
    won = await runTransaction(db, async (tx) => {
      const lock = await tx.get(lockRef);
      const at = Number(lock.data()?.at || 0);
      if (lock.exists() && Date.now() - at < 120_000) return false;
      tx.set(lockRef, { at: Date.now() });
      return true;
    });
  } catch (err) {
    console.error(err);
    return null;
  }

  if (won) {
    try {
      await loadCaseSubmissions(db, { force: true });
    } catch (err) {
      console.error(err);
    }
  } else {
    for (let attempt = 0; attempt < 10; attempt += 1) {
      await new Promise((resolve) => setTimeout(resolve, 500));
      const snap = await getDoc(boardRef);
      if (snap.exists()) break;
    }
  }
  return loadPublishedCaseBoard(db);
}

/** لوحة عامة: مستند واحد بدل مسح كل تسليمات دراسة الحالة */
export async function loadPublishedCaseBoard(db: Firestore): Promise<{
  totals: CaseLeaderboardRow[];
  days: Array<Record<string, any>>;
} | null> {
  if (typeof window !== 'undefined') {
    try {
      const raw = sessionStorage.getItem(CASE_BOARD_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { at?: number; totals?: CaseLeaderboardRow[]; days?: Array<Record<string, any>> };
        if (
          Date.now() - Number(parsed.at || 0) < CASE_BOARD_CACHE_MS
          && Array.isArray(parsed.totals)
          && Array.isArray(parsed.days)
        ) {
          return { totals: parsed.totals, days: parsed.days };
        }
      }
    } catch {
      /* ignore broken cache */
    }
  }
  const snap = await getDoc(doc(db, 'site_settings', CASE_BOARD_DOC_ID));
  if (!snap.exists()) return null;
  const data = snap.data() as { totals?: CaseLeaderboardRow[]; days?: Array<Record<string, any>> };
  const totals = Array.isArray(data.totals) ? data.totals : [];
  const days = Array.isArray(data.days) ? data.days : [];
  rememberPublishedBoard({ totals, days });
  return { totals, days };
}

export function topCaseStudyPhones(
  submissions: Array<Record<string, any>>,
  count = CASE_STUDY_DISTINGUISHED_COUNT
) {
  return aggregateCaseLeaderboard(submissions)
    .filter((row) => row.phone)
    .slice(0, count)
    .map((row) => row.phone);
}
