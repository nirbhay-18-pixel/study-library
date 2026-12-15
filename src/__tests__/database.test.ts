import { describe, expect, it, beforeEach } from 'vitest';
import { v4 as uuidv4 } from 'uuid';
import {
  db,
  deleteLocalSession,
  exportStudyData,
  getAllSessions,
  importStudyData,
  saveSession,
} from '../db/database';
import { useStudyStore } from '../stores/useStudyStore';
import type { StudySession } from '../types';

function makeSession(userId: string, overrides: Partial<StudySession> = {}): StudySession {
  const start = Date.now() - 3600_000;
  const end = start + 1800_000;
  return {
    id: uuidv4(),
    userId,
    subject: 'Mathematics',
    topic: 'Calculus',
    startTime: start,
    endTime: end,
    lastPauseTime: null,
    resumeTimestamps: [start],
    pauseTimestamps: [end],
    totalActiveDuration: 1800_000,
    status: 'completed',
    syncStatus: 'synced',
    createdAt: start,
    updatedAt: end,
    ...overrides,
  };
}

describe('Database CRUD, Ownership, and Export/Import', () => {
  beforeEach(async () => {
    await db.sessions.clear();
    await db.preferences.clear();
    await db.syncQueue.clear();
  });

  it('creates, updates, and deletes sessions scoped to the owning user', async () => {
    const userA = 'user-a-uuid';
    const userB = 'user-b-uuid';
    const sA = makeSession(userA, { subject: 'Physics' });
    const sB = makeSession(userB, { subject: 'Chemistry' });

    await saveSession(sA);
    await saveSession(sB);

    expect(await getAllSessions(userA)).toHaveLength(1);
    expect(await getAllSessions(userB)).toHaveLength(1);

    // User B cannot update User A's session through the store
    await useStudyStore.getState().switchUser(userB);
    await useStudyStore.getState().updatePastSessionDetails(sA.id, 'Hacked', 'Hacked');
    const fetchedA = await db.sessions.get(sA.id);
    expect(fetchedA?.subject).toBe('Physics');

    // User A updates own session
    await useStudyStore.getState().switchUser(userA);
    await useStudyStore.getState().updatePastSessionDetails(sA.id, 'Physics', 'Optics');
    expect((await db.sessions.get(sA.id))?.topic).toBe('Optics');

    // Deleting User A's session leaves User B's intact and queues cloud deletion
    await deleteLocalSession(sA.id);
    expect(await getAllSessions(userA)).toHaveLength(0);
    expect(await getAllSessions(userB)).toHaveLength(1);
    const queue = await db.syncQueue.where('userId').equals(userA).toArray();
    expect(queue.some((q) => q.sessionId === sA.id && q.action === 'delete')).toBe(true);
  });

  it('exports and imports JSON safely with duplicate detection and cross-user isolation', async () => {
    const userA = 'user-a-export';
    const userB = 'user-b-import';
    const s1 = makeSession(userA, { subject: 'Physics', topic: 'Vectors' });
    await saveSession(s1);

    const exported = await exportStudyData(userA);
    expect(exported.sessionCount).toBe(1);
    const jsonText = JSON.stringify(exported);

    // Re-importing into same account skips duplicate
    const dupResult = await importStudyData(userA, jsonText);
    expect(dupResult.imported).toBe(0);
    expect(dupResult.skippedDuplicates).toBe(1);

    // Importing into User B assigns User B ownership and generates a fresh ID rather than overwriting User A's record
    const crossResult = await importStudyData(userB, jsonText);
    expect(crossResult.imported).toBe(1);
    const userBSessions = await getAllSessions(userB);
    expect(userBSessions).toHaveLength(1);
    expect(userBSessions[0].userId).toBe(userB);
    expect(userBSessions[0].id).not.toBe(s1.id);
    expect((await db.sessions.get(s1.id))?.userId).toBe(userA);
  });
});
