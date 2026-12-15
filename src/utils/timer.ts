import type { StudySession } from '../types';

export interface ActiveInterval {
  index: number;
  start: number;
  end: number;
  duration: number;
  isOngoing: boolean;
}

/**
 * Computes live elapsed active study time in milliseconds.
 * Never mutates the session. Uses totalActiveDuration (closed intervals)
 * plus the currently open interval if status === 'active'.
 */
export function calculateLiveElapsed(
  session: StudySession | null | undefined,
  now: number = Date.now()
): number {
  if (!session) return 0;

  const closedDuration = Number.isFinite(session.totalActiveDuration)
    ? Math.max(0, session.totalActiveDuration)
    : 0;

  if (session.status === 'active') {
    const resumes = Array.isArray(session.resumeTimestamps)
      ? session.resumeTimestamps.filter((value) => Number.isFinite(value))
      : [];
    const lastResume = resumes.length > 0
      ? resumes[resumes.length - 1]
      : (Number.isFinite(session.startTime) ? session.startTime : now);
    return closedDuration + Math.max(0, now - lastResume);
  }

  return closedDuration;
}

/**
 * Returns every active study interval (between resume and pause/end) for a session.
 */
export function getSessionActiveIntervals(
  session: StudySession,
  now: number = Date.now()
): ActiveInterval[] {
  const fallbackStart = Number.isFinite(session.startTime) ? session.startTime : now;
  const resumes = Array.isArray(session.resumeTimestamps)
    ? session.resumeTimestamps.filter((value) => Number.isFinite(value))
    : [];
  const normalizedResumes = resumes.length > 0 ? resumes : [fallbackStart];
  const pauses = Array.isArray(session.pauseTimestamps)
    ? session.pauseTimestamps.filter((value) => Number.isFinite(value))
    : [];

  const intervals: ActiveInterval[] = [];

  for (let i = 0; i < normalizedResumes.length; i++) {
    const start = normalizedResumes[i];
    let end: number;
    let isOngoing = false;

    if (i < pauses.length) {
      end = Math.max(start, pauses[i]);
    } else if (session.status === 'active') {
      end = Math.max(start, now);
      isOngoing = true;
    } else if (session.endTime !== null && session.endTime !== undefined && Number.isFinite(session.endTime)) {
      end = Math.max(start, session.endTime);
    } else if (session.lastPauseTime !== null && session.lastPauseTime !== undefined && Number.isFinite(session.lastPauseTime)) {
      end = Math.max(start, session.lastPauseTime);
    } else {
      end = start;
    }

    intervals.push({
      index: i + 1,
      start,
      end,
      duration: Math.max(0, end - start),
      isOngoing,
    });
  }

  return intervals;
}

export function formatTimerClock(ms: number): string {
  const safeMs = Math.max(0, ms);
  const totalSeconds = Math.floor(safeMs / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) {
    return `${hours.toString().padStart(2, '0')}:${minutes
      .toString()
      .padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
  }
  return `${minutes.toString().padStart(2, '0')}:${seconds
    .toString()
    .padStart(2, '0')}`;
}

export function formatDurationHuman(ms: number): string {
  const safeMs = Math.max(0, ms);
  const totalSeconds = Math.floor(safeMs / 1000);
  if (totalSeconds === 0) return '0m';
  const totalMinutes = Math.floor(safeMs / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  if (hours > 0 && minutes > 0) return `${hours}h ${minutes}m`;
  if (hours > 0) return `${hours}h`;
  if (minutes > 0) return `${minutes}m`;
  return `${totalSeconds}s`;
}
