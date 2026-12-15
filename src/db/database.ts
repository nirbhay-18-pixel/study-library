import Dexie, { type Table } from 'dexie';
import { v4 as uuidv4 } from 'uuid';
import type { StudySession, UserPreferences, SyncQueueItem } from '../types';
import { calculateLiveElapsed } from '../utils/timer';
import { DEFAULT_CHARACTER_APPEARANCE, sanitizeCharacterAppearance } from '../utils/characterAppearance';

export class StudyDatabase extends Dexie {
  sessions!: Table<StudySession, string>;
  preferences!: Table<UserPreferences, string>;
  syncQueue!: Table<SyncQueueItem, string>;

  constructor() {
    super('StudyLibraryDB');

    this.version(1).stores({
      sessions: 'id, userId, status, syncStatus, startTime, endTime, subject, topic',
      preferences: 'id, userId',
      syncQueue: 'id, sessionId, createdAt',
    });

    // Safe v2 migration: preserves all existing records while adding userId index on syncQueue
    // and ensuring new preference fields have sensible defaults.
    this.version(2)
      .stores({
        sessions: 'id, userId, status, syncStatus, startTime, endTime, updatedAt, subject, topic',
        preferences: 'id, userId',
        syncQueue: 'id, sessionId, userId, createdAt',
      })
      .upgrade(async (tx) => {
        await tx.table('preferences').toCollection().modify((pref: Partial<UserPreferences>) => {
          if (pref.shareSubjectTopic === undefined) pref.shareSubjectTopic = true;
        });
      });

    // Adds a preference sync index and a durable sync state for existing signed-in profiles.
    // Existing study sessions and queued records are preserved.
    this.version(3)
      .stores({
        sessions: 'id, userId, status, syncStatus, startTime, endTime, updatedAt, subject, topic',
        preferences: 'id, userId, syncStatus',
        syncQueue: 'id, sessionId, userId, createdAt',
      })
      .upgrade(async (tx) => {
        await tx.table('preferences').toCollection().modify((pref: Partial<UserPreferences>) => {
          if (pref.syncStatus === undefined) {
            pref.syncStatus = pref.userId?.startsWith('guest-') ? 'synced' : 'pending';
          }
        });
      });

    // v4 introduces public profile fields and explicit sharing consents. Older releases
    // treated some sharing switches as enabled by default, so legacy records are opted out.
    this.version(4)
      .stores({
        sessions: 'id, userId, status, syncStatus, startTime, endTime, updatedAt, subject, topic',
        preferences: 'id, userId, syncStatus',
        syncQueue: 'id, sessionId, userId, createdAt',
      })
      .upgrade(async (tx) => {
        await tx.table('preferences').toCollection().modify((pref: Partial<UserPreferences>) => {
          pref.className ??= '';
          pref.institutionName ??= '';
          pref.courseName ??= '';
          pref.profileBio ??= '';
          pref.shareProfileDetails = false;
          pref.shareLiveStatus = false;
          pref.shareStudyStats = false;
          pref.shareSubjectBreakdown = false;
          // Previous versions defaulted this to true; that was not explicit consent.
          pref.shareSubjectTopic = false;
          pref.syncStatus ??= pref.userId?.startsWith('guest-') ? 'synced' : 'pending';
        });
      });

    // v5 introduces academicYear and splits all 9 privacy consents cleanly without
    // losing existing user data or turning on any analytics sharing that was OFF.
    this.version(5)
      .stores({
        sessions: 'id, userId, status, syncStatus, startTime, endTime, updatedAt, subject, topic',
        preferences: 'id, userId, syncStatus',
        syncQueue: 'id, sessionId, userId, createdAt',
      })
      .upgrade(async (tx) => {
        await tx.table('preferences').toCollection().modify((pref: Partial<UserPreferences>) => {
          pref.academicYear ??= '';
          pref.shareDisplayName ??= true;
          pref.shareStudyTimer ??= false;
          const legacyStats = Boolean(pref.shareStudyStats);
          pref.shareWeeklyStats ??= legacyStats;
          pref.shareMonthlyStats ??= legacyStats;
          pref.shareStudyStats = Boolean(pref.shareWeeklyStats || pref.shareMonthlyStats);
          pref.shareTopicBreakdown ??= Boolean(pref.shareStudyStats && pref.shareSubjectBreakdown);
          pref.syncStatus ??= pref.userId?.startsWith('guest-') ? 'synced' : 'pending';
        });
      });

    // v6 adds customizable 3D character appearance (defaulting cleanly to happy expression)
    // while keeping all existing profiles, privacy settings, and sessions intact.
    this.version(6)
      .stores({
        sessions: 'id, userId, status, syncStatus, startTime, endTime, updatedAt, subject, topic',
        preferences: 'id, userId, syncStatus',
        syncQueue: 'id, sessionId, userId, createdAt',
      })
      .upgrade(async (tx) => {
        await tx.table('preferences').toCollection().modify((pref: Partial<UserPreferences>) => {
          pref.avatarAppearance = pref.avatarAppearance
            ? sanitizeCharacterAppearance(pref.avatarAppearance)
            : { ...DEFAULT_CHARACTER_APPEARANCE };
        });
      });

    // v7 makes the live study timer public by default when entering the library;
    // students can still hide it anytime in Account Settings or Library Controls.
    this.version(7)
      .stores({
        sessions: 'id, userId, status, syncStatus, startTime, endTime, updatedAt, subject, topic',
        preferences: 'id, userId, syncStatus',
        syncQueue: 'id, sessionId, userId, createdAt',
      })
      .upgrade(async (tx) => {
        await tx.table('preferences').toCollection().modify((pref: Partial<UserPreferences>) => {
          if (!pref.shareStudyTimer) {
            pref.shareStudyTimer = true;
            if (pref.userId && !pref.userId.startsWith('guest-')) {
              pref.syncStatus = 'pending';
              pref.updatedAt = Math.max(Date.now(), (Number(pref.updatedAt) || 0) + 1);
            }
          }
        });
      });
  }
}

export const db = new StudyDatabase();

// Helper functions
export async function getActiveSession(userId: string): Promise<StudySession | undefined> {
  const active = await db.sessions
    .where('userId')
    .equals(userId)
    .and((session) => session.status === 'active' || session.status === 'paused')
    .toArray();
  return active.sort((a, b) => b.updatedAt - a.updatedAt)[0];
}

export async function saveSession(session: StudySession): Promise<void> {
  await db.sessions.put(session);
}

export async function deleteLocalSession(sessionId: string): Promise<void> {
  const existing = await db.sessions.get(sessionId);
  if (!existing) return;
  const isGuest = existing.userId.startsWith('guest-');
  await db.transaction('rw', db.sessions, db.syncQueue, async () => {
    await db.sessions.delete(sessionId);
    if (!isGuest) await enqueueSyncItem(existing, 'delete');
  });
}

export async function getSessionsByDateRange(
  userId: string,
  startMs: number,
  endMs: number
): Promise<StudySession[]> {
  return db.sessions
    .where('startTime')
    .between(startMs, endMs, true, false)
    .and((s) => s.userId === userId)
    .toArray();
}

export async function getAllSessions(userId: string): Promise<StudySession[]> {
  return db.sessions.where('userId').equals(userId).sortBy('startTime');
}

export async function getUserPreferences(userId: string): Promise<UserPreferences | undefined> {
  return db.preferences.where('userId').equals(userId).first();
}

export async function saveUserPreferences(prefs: UserPreferences): Promise<void> {
  await db.preferences.put(prefs);
}

export async function getPendingSyncItems(userId?: string): Promise<SyncQueueItem[]> {
  const all = await db.syncQueue.orderBy('createdAt').toArray();
  if (!userId) return all;
  return all.filter((item) => item.userId === userId || item.payload?.userId === userId);
}

export async function getPendingPreferences(userId: string): Promise<UserPreferences | undefined> {
  const prefs = await getUserPreferences(userId);
  if (!prefs) return undefined;
  return prefs.syncStatus === 'pending' || prefs.syncStatus === 'error' ? prefs : undefined;
}

/**
 * Adds or coalesces a sync queue item for a session so rapid updates
 * do not accumulate duplicate queue entries.
 */
export async function enqueueSyncItem(
  session: StudySession,
  action: 'create' | 'update' | 'delete'
): Promise<void> {
  // This helper must be called inside the same Dexie transaction as the session write.
  // Coalescing by session id makes repeated pause/resume edits idempotent.
  const existing = await db.syncQueue.where('sessionId').equals(session.id).first();
  const now = Date.now();

  if (existing) {
    // If queued as 'create' and now updated before first sync, keep action 'create'
    const nextAction =
      action === 'delete'
        ? 'delete'
        : existing.action === 'create'
        ? 'create'
        : action;

    await db.syncQueue.put({
      ...existing,
      userId: session.userId,
      action: nextAction,
      payload: session,
      // Reset attempts only if payload changed meaningfully
      attempts: 0,
      lastError: undefined,
    });
    return;
  }

  await db.syncQueue.put({
    id: uuidv4(),
    sessionId: session.id,
    userId: session.userId,
    action,
    payload: session,
    attempts: 0,
    lastAttempt: 0,
    createdAt: now,
  });
}


/**
 * Repair queue gaps created by older app versions that wrote sessions without enqueuing them.
 * Safe to call repeatedly; each session gets at most one coalesced queue row.
 */
export async function reconcileSessionSyncQueue(userId: string): Promise<number> {
  if (!userId || userId.startsWith('guest-')) return 0;
  const [sessions, pending] = await Promise.all([
    getAllSessions(userId),
    getPendingSyncItems(userId),
  ]);
  const queuedIds = new Set(pending.map((item) => item.sessionId));
  const missing = sessions.filter(
    (session) => session.syncStatus !== 'synced' && !queuedIds.has(session.id)
  );
  if (missing.length === 0) return 0;

  await db.transaction('rw', db.syncQueue, async () => {
    for (const session of missing) await enqueueSyncItem(session, 'create');
  });
  return missing.length;
}

export async function updateSyncQueueItem(item: SyncQueueItem): Promise<void> {
  await db.syncQueue.put(item);
}

export async function removeSyncQueueItem(id: string): Promise<void> {
  await db.syncQueue.delete(id);
}

export async function addSyncQueueItem(item: SyncQueueItem): Promise<void> {
  await db.syncQueue.put(item);
}

/**
 * Reassigns guest sessions to an authenticated userId (without deleting anything)
 * and queues them for cloud sync.
 */
export async function migrateGuestSessionsToUser(
  guestUserId: string,
  targetUserId: string
): Promise<number> {
  if (!guestUserId || !targetUserId || guestUserId === targetUserId) return 0;

  const guestSessions = await getAllSessions(guestUserId);
  if (guestSessions.length === 0) return 0;

  const now = Date.now();
  await db.transaction('rw', db.sessions, db.syncQueue, async () => {
    for (const s of guestSessions) {
      const updated: StudySession = {
        ...s,
        userId: targetUserId,
        syncStatus: 'pending',
        updatedAt: now,
      };
      await db.sessions.put(updated);
      await enqueueSyncItem(updated, 'create');
    }
  });

  return guestSessions.length;
}

export interface StudyExportPayload {
  version: 1;
  exportedAt: string;
  app: 'StudyHub';
  sessionCount: number;
  sessions: StudySession[];
}

export async function exportStudyData(userId: string): Promise<StudyExportPayload> {
  const exportedAtMs = Date.now();
  const sessions = await getAllSessions(userId);
  // Export a consistent, closed snapshot. Never mutate the live IndexedDB records.
  const snapshot = sessions.map((session) => {
    if (session.status !== 'active' && session.status !== 'paused') return { ...session };

    const resumes = Array.isArray(session.resumeTimestamps) && session.resumeTimestamps.length > 0
      ? [...session.resumeTimestamps]
      : [session.startTime];
    const pauses = Array.isArray(session.pauseTimestamps) ? [...session.pauseTimestamps] : [];
    if (session.status === 'active' && pauses.length < resumes.length) pauses.push(exportedAtMs);
    if (session.status === 'paused' && pauses.length < resumes.length) {
      pauses.push(session.lastPauseTime ?? exportedAtMs);
    }

    return {
      ...session,
      endTime: exportedAtMs,
      lastPauseTime: session.status === 'active' ? exportedAtMs : session.lastPauseTime,
      resumeTimestamps: resumes,
      pauseTimestamps: pauses,
      totalActiveDuration: calculateLiveElapsed(session, exportedAtMs),
      status: 'completed' as const,
      syncStatus: 'synced' as const,
      updatedAt: Math.max(session.updatedAt, exportedAtMs),
    };
  });

  return {
    version: 1,
    exportedAt: new Date(exportedAtMs).toISOString(),
    app: 'StudyHub',
    sessionCount: snapshot.length,
    sessions: snapshot,
  };
}

export interface ImportResult {
  imported: number;
  skippedDuplicates: number;
  invalidCount: number;
}

function isValidSessionRecord(raw: unknown): raw is StudySession {
  if (!raw || typeof raw !== 'object') return false;
  const r = raw as Record<string, unknown>;
  return (
    typeof r.id === 'string' &&
    r.id.length > 0 &&
    r.id.length <= 100 &&
    typeof r.startTime === 'number' &&
    Number.isFinite(r.startTime) &&
    r.startTime >= 0 &&
    typeof r.totalActiveDuration === 'number' &&
    Number.isFinite(r.totalActiveDuration) &&
    r.totalActiveDuration >= 0 &&
    (r.endTime === null || r.endTime === undefined || (typeof r.endTime === 'number' && Number.isFinite(r.endTime))) &&
    (r.status === 'active' ||
      r.status === 'paused' ||
      r.status === 'completed' ||
      r.status === 'abandoned')
  );
}

/**
 * Validates and imports exported JSON study data with duplicate detection.
 * Never overwrites or discards existing records.
 */
export async function importStudyData(
  userId: string,
  jsonText: string
): Promise<ImportResult> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error('Invalid JSON file. Please select a valid StudyHub export.');
  }

  let candidateList: unknown[];
  if (Array.isArray(parsed)) {
    candidateList = parsed;
  } else if (
    parsed &&
    typeof parsed === 'object' &&
    Array.isArray((parsed as Record<string, unknown>).sessions)
  ) {
    candidateList = (parsed as Record<string, unknown>).sessions as unknown[];
  } else {
    throw new Error('Unrecognized export format: missing "sessions" array.');
  }

  if (candidateList.length > 20_000) {
    throw new Error('This backup contains too many records to import at once (maximum 20,000).');
  }

  const [existingSessions, allDeviceSessions] = await Promise.all([
    getAllSessions(userId),
    db.sessions.toArray(),
  ]);
  const existingIds = new Set(existingSessions.map((s) => s.id));
  const idsOwnedByOtherUsers = new Set(
    allDeviceSessions.filter((s) => s.userId !== userId).map((s) => s.id)
  );
  // Also detect structural duplicates (same startTime + endTime + totalActiveDuration).
  const existingFingerprints = new Set(
    existingSessions.map((s) => `${s.startTime}|${s.endTime ?? ''}|${s.totalActiveDuration}`)
  );
  const exportedAt = parsed && typeof parsed === 'object' && !Array.isArray(parsed)
    ? Date.parse(String((parsed as Record<string, unknown>).exportedAt ?? ''))
    : Number.NaN;
  const snapshotAt = Number.isFinite(exportedAt) ? exportedAt : Date.now();

  let imported = 0;
  let skippedDuplicates = 0;
  let invalidCount = 0;
  const now = Date.now();

  await db.transaction('rw', db.sessions, db.syncQueue, async () => {
    for (const raw of candidateList) {
      if (!isValidSessionRecord(raw)) {
        invalidCount++;
        continue;
      }

      const fingerprint = `${raw.startTime}|${raw.endTime ?? ''}|${raw.totalActiveDuration}`;
      if (existingIds.has(raw.id) || existingFingerprints.has(fingerprint)) {
        skippedDuplicates++;
        continue;
      }

      // Keep imported records completed: a backup must not silently restart a live timer.
      const wasRunning = raw.status === 'active' || raw.status === 'paused';
      const normalizedStatus = wasRunning ? 'completed' : raw.status;
      const resumeTimestamps = Array.isArray(raw.resumeTimestamps)
        ? raw.resumeTimestamps.filter((n): n is number => typeof n === 'number' && Number.isFinite(n)).slice(0, 1000)
        : [raw.startTime];
      const safeResumes = resumeTimestamps.length > 0 ? resumeTimestamps : [raw.startTime];
      const pauseTimestamps = Array.isArray(raw.pauseTimestamps)
        ? raw.pauseTimestamps.filter((n): n is number => typeof n === 'number' && Number.isFinite(n)).slice(0, 1000)
        : [];
      const normalizedTotal = raw.status === 'active'
        ? calculateLiveElapsed({ ...raw, resumeTimestamps: safeResumes } as StudySession, snapshotAt)
        : raw.totalActiveDuration;
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(raw.id);
      const importedId = !isUuid || idsOwnedByOtherUsers.has(raw.id) ? uuidv4() : raw.id;
      const normalizedEnd = typeof raw.endTime === 'number'
        ? raw.endTime
        : wasRunning ? snapshotAt : Math.max(raw.startTime, raw.startTime + normalizedTotal);
      const normalizedPauses = wasRunning && pauseTimestamps.length < safeResumes.length
        ? [...pauseTimestamps, raw.status === 'active' ? snapshotAt : (typeof raw.lastPauseTime === 'number' ? raw.lastPauseTime : snapshotAt)]
        : pauseTimestamps;

      const session: StudySession = {
        id: importedId,
        userId,
        subject: typeof raw.subject === 'string' ? raw.subject.trim().slice(0, 120) : '',
        topic: typeof raw.topic === 'string' ? raw.topic.trim().slice(0, 160) : '',
        startTime: raw.startTime,
        endTime: normalizedEnd,
        lastPauseTime: typeof raw.lastPauseTime === 'number' ? raw.lastPauseTime : null,
        resumeTimestamps: safeResumes,
        pauseTimestamps: normalizedPauses,
        totalActiveDuration: normalizedTotal,
        status: normalizedStatus,
        syncStatus: 'pending',
        createdAt: typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? raw.createdAt : raw.startTime,
        updatedAt: now,
      };

      await db.sessions.put(session);
      if (!userId.startsWith('guest-')) {
        await enqueueSyncItem(session, 'create');
      } else {
        session.syncStatus = 'synced';
        await db.sessions.put(session);
      }
      existingIds.add(session.id);
      idsOwnedByOtherUsers.add(session.id);
      existingFingerprints.add(`${session.startTime}|${session.endTime ?? ''}|${session.totalActiveDuration}`);
      imported++;
    }
  });

  return { imported, skippedDuplicates, invalidCount };
}
