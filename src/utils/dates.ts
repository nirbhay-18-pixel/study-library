import type { StudySession } from '../types';
import { getSessionActiveIntervals } from './timer';

/**
 * Formats a timestamp or Date as a local calendar date key: YYYY-MM-DD.
 * Never uses UTC / toISOString().
 */
export function toLocalDateKey(input: number | Date): string {
  const d = typeof input === 'number' ? new Date(input) : input;
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Parses YYYY-MM-DD into a Date at local midnight (00:00:00.000).
 */
export function parseLocalDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 0, 0, 0, 0);
}

/**
 * Returns local midnight start (inclusive) and next-day local midnight end (exclusive).
 * Uses calendar day + 1 so DST transitions (23h / 25h days) are handled accurately.
 */
export function getLocalDayBounds(dateKey: string): { start: number; end: number } {
  const [y, m, d] = dateKey.split('-').map(Number);
  const start = new Date(y, (m || 1) - 1, d || 1, 0, 0, 0, 0).getTime();
  const end = new Date(y, (m || 1) - 1, (d || 1) + 1, 0, 0, 0, 0).getTime();
  return { start, end };
}

export function getTodayLocalKey(now: Date = new Date()): string {
  return toLocalDateKey(now);
}

export function getYesterdayLocalKey(now: Date = new Date()): string {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  return toLocalDateKey(d);
}

export function getLocalWeekStartKey(now: Date = new Date()): string {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay());
  return toLocalDateKey(d);
}

export function getLocalMonthStartKey(now: Date = new Date()): string {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
}

export function getRollingDaysStartKey(days: number, now: Date = new Date()): string {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - Math.max(0, days - 1));
  return toLocalDateKey(d);
}

export function getPreviousMonthKeyRange(now: Date = new Date()): { startKey: string; endKey: string } {
  const prevMonthEnd = new Date(now.getFullYear(), now.getMonth(), 0);
  const prevMonthStart = new Date(prevMonthEnd.getFullYear(), prevMonthEnd.getMonth(), 1);
  return {
    startKey: toLocalDateKey(prevMonthStart),
    endKey: toLocalDateKey(prevMonthEnd),
  };
}

/**
 * Splits an active study interval [startMs, endMs] across local calendar days.
 * Handles midnight crossings and DST transitions accurately.
 */
export function splitIntervalAcrossLocalDays(
  startMs: number,
  endMs: number
): Array<{ dateKey: string; duration: number }> {
  if (endMs <= startMs) return [];

  const result: Array<{ dateKey: string; duration: number }> = [];
  let cursor = startMs;

  while (cursor < endMs) {
    const d = new Date(cursor);
    const nextMidnight = new Date(
      d.getFullYear(),
      d.getMonth(),
      d.getDate() + 1,
      0,
      0,
      0,
      0
    ).getTime();

    const sliceEnd = Math.min(endMs, nextMidnight);
    const duration = Math.max(0, sliceEnd - cursor);

    if (duration > 0) {
      result.push({
        dateKey: toLocalDateKey(d),
        duration,
      });
    }

    // Advance safely even if nextMidnight === cursor (edge case)
    cursor = sliceEnd > cursor ? sliceEnd : endMs;
  }

  return result;
}

export interface DayAggregate {
  dateKey: string;
  duration: number;
  sessionIds: Set<string>;
  subjects: Record<string, number>;
  topics: Record<string, number>;
}

/**
 * Aggregates completed and abandoned sessions by local calendar day using
 * each session's actual active study intervals.
 */
export function aggregateSessionsByLocalDay(
  sessions: StudySession[],
  now: number = Date.now()
): Record<string, DayAggregate> {
  const map: Record<string, DayAggregate> = {};

  // Include an open active interval and previously accumulated intervals for paused sessions.
  // This is a read-only projection: it never changes persisted totalActiveDuration.
  const included = sessions.filter(
    (s) => s.status === 'completed' || s.status === 'abandoned' || s.status === 'active' || s.status === 'paused'
  );

  const ensureDay = (dateKey: string): DayAggregate => {
    if (!map[dateKey]) {
      map[dateKey] = {
        dateKey,
        duration: 0,
        sessionIds: new Set(),
        subjects: {},
        topics: {},
      };
    }
    return map[dateKey];
  };

  for (const session of included) {
    const intervals = getSessionActiveIntervals(session, now);
    const subjectLabel = session.subject?.trim() || 'General Study';
    const topicLabel = session.topic?.trim() || '';

    // Sum of intervals; if intervals are empty/zero on legacy records with totalActiveDuration > 0,
    // fall back to allocating totalActiveDuration to startTime's local day.
    const intervalSum = intervals.reduce((acc, iv) => acc + iv.duration, 0);

    if (intervalSum > 0) {
      for (const iv of intervals) {
        const slices = splitIntervalAcrossLocalDays(iv.start, iv.end);
        for (const slice of slices) {
          const agg = ensureDay(slice.dateKey);
          agg.duration += slice.duration;
          agg.sessionIds.add(session.id);
          agg.subjects[subjectLabel] = (agg.subjects[subjectLabel] || 0) + slice.duration;
          if (topicLabel) {
            const topicKey = session.subject?.trim()
              ? `${session.subject.trim()} → ${topicLabel}`
              : topicLabel;
            agg.topics[topicKey] = (agg.topics[topicKey] || 0) + slice.duration;
          }
        }
      }
    } else if (session.totalActiveDuration > 0) {
      // Legacy records without usable interval metadata fall back to their original local start day.
      const dateKey = toLocalDateKey(session.startTime);
      const agg = ensureDay(dateKey);
      agg.duration += session.totalActiveDuration;
      agg.sessionIds.add(session.id);
      agg.subjects[subjectLabel] =
        (agg.subjects[subjectLabel] || 0) + session.totalActiveDuration;
      if (topicLabel) {
        const topicKey = session.subject?.trim()
          ? `${session.subject.trim()} → ${topicLabel}`
          : topicLabel;
        agg.topics[topicKey] = (agg.topics[topicKey] || 0) + session.totalActiveDuration;
      }
    } else if (session.status === 'active' || session.status === 'paused') {
      // A just-started session should still be counted in the session count before its first second.
      ensureDay(toLocalDateKey(session.startTime)).sessionIds.add(session.id);
    }
  }

  return map;
}

/**
 * Computes current study streak in consecutive local calendar days.
 * Counts backwards from today if today has study time, or from yesterday
 * if today has 0 so far (so an ongoing streak isn't lost mid-day).
 */
export function calculateCurrentStreak(
  dayMap: Record<string, DayAggregate>,
  now: Date = new Date()
): number {
  const todayKey = getTodayLocalKey(now);
  const yesterdayKey = getYesterdayLocalKey(now);

  let offset = 0;
  if (dayMap[todayKey] && dayMap[todayKey].duration > 0) {
    offset = 0;
  } else if (dayMap[yesterdayKey] && dayMap[yesterdayKey].duration > 0) {
    offset = 1;
  } else {
    return 0;
  }

  let streak = 0;
  while (true) {
    const checkDate = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() - (offset + streak)
    );
    const key = toLocalDateKey(checkDate);
    if (dayMap[key] && dayMap[key].duration > 0) {
      streak++;
    } else {
      break;
    }
  }
  return streak;
}

export function formatLocalDateHeading(dateKey: string): string {
  const d = parseLocalDateKey(dateKey);
  return d.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatSessionLabel(subject?: string, topic?: string): string {
  const s = subject?.trim();
  const t = topic?.trim();
  if (s && t) return `${s} → ${t}`;
  if (s) return s;
  if (t) return t;
  return 'General Study';
}
