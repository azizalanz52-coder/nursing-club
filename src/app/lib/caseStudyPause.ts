export const CASE_STUDY_PAUSE_AT = Date.parse('2026-12-05T23:59:00+03:00');
export const CASE_STUDY_RETURN_AT = Date.parse('2027-01-07T00:00:00+03:00');
export const CASE_STUDY_RETURN_LABEL = '7 يناير 2027';

export type CaseStudyAccess = 'open' | 'closing' | 'paused';

export function caseStudyAccess(now = Date.now()): CaseStudyAccess {
  if (now >= CASE_STUDY_RETURN_AT) return 'open';
  if (now >= CASE_STUDY_PAUSE_AT) return 'paused';
  return 'closing';
}

export function countdownParts(target: number, now: number) {
  const left = Math.max(0, target - now);
  const totalSeconds = Math.floor(left / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return { days, hours, minutes, seconds };
}
