const KART_BEST_TIMES_KEY = 'clarity_kart_best_times_v1';

export function loadKartBestTimes(): Record<string, number> {
  if (typeof window === 'undefined' || !window.localStorage) {
    return {};
  }
  try {
    const raw = window.localStorage.getItem(KART_BEST_TIMES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }
    const result: Record<string, number> = {};
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
        result[key] = value;
      }
    }
    return result;
  } catch {
    return {};
  }
}

export function getKartBestTime(courseId: string): number | null {
  if (!courseId) return null;
  const times = loadKartBestTimes();
  const value = times[courseId];
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
}

export function recordKartBestTime(
  courseId: string,
  timeSeconds: number
): { bestTime: number; isNewRecord: boolean } {
  const safeTime = Number.isFinite(timeSeconds) && timeSeconds > 0 ? timeSeconds : 0;
  if (!courseId || safeTime <= 0) {
    return { bestTime: 0, isNewRecord: false };
  }
  const times = loadKartBestTimes();
  const prev = times[courseId];
  const isNewRecord = !(typeof prev === 'number' && Number.isFinite(prev) && prev > 0) || safeTime < prev;
  const bestTime = isNewRecord ? safeTime : prev;
  if (isNewRecord && typeof window !== 'undefined' && window.localStorage) {
    try {
      times[courseId] = bestTime;
      window.localStorage.setItem(KART_BEST_TIMES_KEY, JSON.stringify(times));
    } catch {
      // Ignore storage quota or private-mode errors
    }
  }
  return { bestTime, isNewRecord };
}

export function formatKartTime(seconds: number | null | undefined): string {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds <= 0) {
    return '--:--.--';
  }
  const totalCentis = Math.round(seconds * 100);
  const mins = Math.floor(totalCentis / 6000);
  const secs = Math.floor((totalCentis % 6000) / 100);
  const centis = totalCentis % 100;
  return `${mins}:${String(secs).padStart(2, '0')}.${String(centis).padStart(2, '0')}`;
}
