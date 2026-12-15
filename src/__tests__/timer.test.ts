import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest';
import { db } from '../db/database';
import { useStudyStore } from '../stores/useStudyStore';
import { calculateLiveElapsed, formatTimerClock } from '../utils/timer';
import {
  aggregateSessionsByLocalDay,
  calculateCurrentStreak,
  getPreviousMonthKeyRange,
  getRollingDaysStartKey,
  splitIntervalAcrossLocalDays,
  toLocalDateKey,
} from '../utils/dates';
import type { StudySession } from '../types';

describe('Study Timer & Midnight Rollover', () => {
  beforeEach(async () => {
    vi.useRealTimers();
    await db.sessions.clear();
    await db.syncQueue.clear();
    await useStudyStore.getState().switchUser('guest-test-timer');
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('supports start, pause, resume, finish, and reload persistence', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const base = new Date(2026, 10, 27, 10, 0, 0).getTime();
    vi.setSystemTime(base);

    const store = useStudyStore.getState();
    await store.startSession('Physics', 'Kinematics');
    let active = useStudyStore.getState().currentSession;
    expect(active).not.toBeNull();
    expect(active?.status).toBe('active');
    expect(active?.subject).toBe('Physics');

    // Study for 5 minutes
    vi.setSystemTime(base + 5 * 60_000);
    expect(calculateLiveElapsed(useStudyStore.getState().currentSession, Date.now())).toBe(300_000);

    // Pause
    await useStudyStore.getState().pauseSession();
    active = useStudyStore.getState().currentSession;
    expect(active?.status).toBe('paused');
    expect(active?.totalActiveDuration).toBe(300_000);

    // Idle while paused for 10 minutes — elapsed must not increase
    vi.setSystemTime(base + 15 * 60_000);
    expect(calculateLiveElapsed(useStudyStore.getState().currentSession, Date.now())).toBe(300_000);

    // Simulate page reload while paused
    await useStudyStore.getState().initialize('guest-test-timer');
    expect(useStudyStore.getState().currentSession?.status).toBe('paused');
    expect(useStudyStore.getState().currentSession?.totalActiveDuration).toBe(300_000);

    // Resume and study 3 more minutes
    await useStudyStore.getState().resumeSession();
    vi.setSystemTime(base + 18 * 60_000);
    expect(calculateLiveElapsed(useStudyStore.getState().currentSession, Date.now())).toBe(480_000);
    expect(formatTimerClock(480_000)).toBe('08:00');

    // Finish
    await useStudyStore.getState().finishSession();
    expect(useStudyStore.getState().currentSession).toBeNull();
    const saved = await db.sessions.where('userId').equals('guest-test-timer').toArray();
    expect(saved).toHaveLength(1);
    expect(saved[0].status).toBe('completed');
    expect(saved[0].totalActiveDuration).toBe(480_000);

    vi.useRealTimers();
  });

  it('splits midnight-crossing intervals cleanly across local calendar days', () => {
    const start = new Date(2026, 10, 26, 23, 30, 0).getTime(); // 23:30 Nov 26
    const end = new Date(2026, 10, 27, 0, 45, 0).getTime(); // 00:45 Nov 27

    const slices = splitIntervalAcrossLocalDays(start, end);
    expect(slices).toHaveLength(2);
    expect(slices[0]).toEqual({ dateKey: '2026-11-26', duration: 30 * 60_000 });
    expect(slices[1]).toEqual({ dateKey: '2026-11-27', duration: 45 * 60_000 });

    const session: StudySession = {
      id: 'midnight-1',
      userId: 'u1',
      subject: 'Physics',
      topic: 'Vector',
      startTime: start,
      endTime: end,
      lastPauseTime: null,
      resumeTimestamps: [start],
      pauseTimestamps: [end],
      totalActiveDuration: 75 * 60_000,
      status: 'completed',
      syncStatus: 'synced',
      createdAt: start,
      updatedAt: end,
    };

    const dayMap = aggregateSessionsByLocalDay([session], end);
    expect(dayMap['2026-11-26'].duration).toBe(30 * 60_000);
    expect(dayMap['2026-11-27'].duration).toBe(45 * 60_000);
    expect(dayMap['2026-11-26'].subjects['Physics']).toBe(30 * 60_000);
    expect(dayMap['2026-11-27'].topics['Physics → Vector']).toBe(45 * 60_000);

    const streak = calculateCurrentStreak(dayMap, new Date(2026, 10, 27, 12, 0, 0));
    expect(streak).toBe(2);
  });

  it('computes rolling 7 days and previous month key ranges accurately', () => {
    const ref = new Date(2026, 0, 15, 14, 0, 0); // Jan 15, 2026
    expect(getRollingDaysStartKey(7, ref)).toBe('2026-01-09');
    expect(toLocalDateKey(ref)).toBe('2026-01-15');
    expect(getPreviousMonthKeyRange(ref)).toEqual({
      startKey: '2025-12-01',
      endKey: '2025-12-31',
    });
  });
});
