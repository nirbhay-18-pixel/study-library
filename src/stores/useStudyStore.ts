import { create } from 'zustand';
import { v4 as uuidv4 } from 'uuid';
import type { StudySession } from '../types';
import {
  db,
  getActiveSession,
  saveSession,
  getAllSessions,
  enqueueSyncItem,
  getPendingSyncItems,
  getPendingPreferences,
} from '../db/database';
import { syncWithCloud } from '../services/syncService';

export type GlobalSyncStatus =
  | 'idle'
  | 'syncing'
  | 'synced'
  | 'pending'
  | 'offline'
  | 'local-only'
  | 'error';

export function getOrCreateGuestUserId(): string {
  if (typeof window === 'undefined') return `guest-${uuidv4()}`;
  let stored = localStorage.getItem('guest_id');
  if (!stored) {
    stored = uuidv4();
    localStorage.setItem('guest_id', stored);
  }
  return `guest-${stored}`;
}

const GUEST_USER_ID = getOrCreateGuestUserId();

// Serialize study actions in this tab so rapid clicks cannot create duplicate sessions
// or race a pause against a resume.
let operationQueue: Promise<unknown> = Promise.resolve();
function runSerialized<T>(fn: () => Promise<T>): Promise<T> {
  const next = operationQueue.then(fn, fn);
  operationQueue = next.then(() => undefined, () => undefined);
  return next;
}

function computeSyncStatus(userId: string, online: boolean, pendingCount: number): GlobalSyncStatus {
  if (userId.startsWith('guest-')) return 'local-only';
  if (!online) return 'offline';
  return pendingCount > 0 ? 'pending' : 'synced';
}

// Ensure versions remain strictly increasing even when several edits occur in one millisecond.
function nextUpdatedAt(previous: number | undefined): number {
  return Math.max(Date.now(), (Number.isFinite(previous) ? Number(previous) : 0) + 1);
}

async function createOrGetActiveSession(
  candidate: StudySession
): Promise<{ session: StudySession; sessions: StudySession[]; pendingCount: number }> {
  let chosen: StudySession = candidate;
  const isGuest = candidate.userId.startsWith('guest-');

  // IndexedDB read/write transactions serialize this check across tabs on the same device.
  // A second tab cannot create another active session after the first commits.
  await db.transaction('rw', db.sessions, db.syncQueue, async () => {
    const activeSessions = await db.sessions
      .where('userId')
      .equals(candidate.userId)
      .and((session) => session.status === 'active' || session.status === 'paused')
      .toArray();
    const existing = activeSessions.sort((a, b) => b.updatedAt - a.updatedAt)[0];
    if (existing) {
      chosen = existing;
      return;
    }
    const toSave = { ...candidate, syncStatus: isGuest ? 'synced' as const : 'pending' as const };
    await saveSession(toSave);
    if (!isGuest) await enqueueSyncItem(toSave, 'create');
    chosen = toSave;
  });

  const [sessions, pending, pendingPrefs] = await Promise.all([
    getAllSessions(candidate.userId),
    getPendingSyncItems(candidate.userId),
    getPendingPreferences(candidate.userId),
  ]);
  return {
    session: chosen,
    sessions,
    pendingCount: pending.length + (pendingPrefs ? 1 : 0),
  };
}

async function commitSessionMutation(
  input: StudySession,
  action: 'create' | 'update'
): Promise<{ session: StudySession; sessions: StudySession[]; pendingCount: number }> {
  const isGuest = input.userId.startsWith('guest-');
  const session: StudySession = {
    ...input,
    syncStatus: isGuest ? 'synced' : 'pending',
  };

  await db.transaction('rw', db.sessions, db.syncQueue, async () => {
    await saveSession(session);
    if (!isGuest) await enqueueSyncItem(session, action);
  });

  const [sessions, pending, pendingPrefs] = await Promise.all([
    getAllSessions(session.userId),
    getPendingSyncItems(session.userId),
    getPendingPreferences(session.userId),
  ]);

  return {
    session,
    sessions,
    pendingCount: pending.length + (pendingPrefs ? 1 : 0),
  };
}

function scheduleBackgroundSync(userId: string, online: boolean): void {
  if (!online || userId.startsWith('guest-')) return;
  void syncWithCloud(false);
}

interface StudyState {
  userId: string;
  guestUserId: string;
  currentSession: StudySession | null;
  sessions: StudySession[];
  isOnline: boolean;
  syncStatus: GlobalSyncStatus;
  pendingSyncCount: number;
  lastSyncAt: number | null;
  syncError: string | null;
  isLoading: boolean;
  isMutating: boolean;
  initialize: (overrideUserId?: string) => Promise<void>;
  switchUser: (newUserId: string) => Promise<void>;
  startSession: (subject?: string, topic?: string) => Promise<void>;
  pauseSession: () => Promise<void>;
  resumeSession: () => Promise<void>;
  finishSession: () => Promise<void>;
  abandonSession: () => Promise<void>;
  updateCurrentSessionDetails: (subject: string, topic: string) => Promise<void>;
  updatePastSessionDetails: (sessionId: string, subject: string, topic: string) => Promise<void>;
  loadSessions: () => Promise<void>;
  refreshPendingSyncCount: () => Promise<number>;
  setOnlineStatus: (online: boolean) => void;
  setSyncState: (
    status: GlobalSyncStatus,
    options?: { pendingCount?: number; lastSyncAt?: number | null; error?: string | null }
  ) => void;
}

export const useStudyStore = create<StudyState>((set, get) => ({
  userId: GUEST_USER_ID,
  guestUserId: GUEST_USER_ID,
  currentSession: null,
  sessions: [],
  isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
  syncStatus: 'local-only',
  pendingSyncCount: 0,
  lastSyncAt: null,
  syncError: null,
  isLoading: true,
  isMutating: false,

  initialize: async (overrideUserId?: string) => runSerialized(async () => {
    try {
      const targetUserId = overrideUserId || get().userId;
      const [active, sessions, pending, pendingPrefs] = await Promise.all([
        getActiveSession(targetUserId),
        getAllSessions(targetUserId),
        getPendingSyncItems(targetUserId),
        getPendingPreferences(targetUserId),
      ]);
      const pendingCount = pending.length + (pendingPrefs ? 1 : 0);
      set({
        userId: targetUserId,
        currentSession: active ?? null,
        sessions,
        pendingSyncCount: pendingCount,
        syncStatus: computeSyncStatus(targetUserId, get().isOnline, pendingCount),
        isLoading: false,
      });
    } catch (error) {
      console.error('Failed to initialize StudyHub data:', error);
      set({ isLoading: false });
    }
  }),

  switchUser: async (newUserId: string) => runSerialized(async () => {
    set({ isLoading: true, currentSession: null, sessions: [] });
    try {
      const [active, sessions, pending, pendingPrefs] = await Promise.all([
        getActiveSession(newUserId),
        getAllSessions(newUserId),
        getPendingSyncItems(newUserId),
        getPendingPreferences(newUserId),
      ]);
      const pendingCount = pending.length + (pendingPrefs ? 1 : 0);
      set({
        userId: newUserId,
        currentSession: active ?? null,
        sessions,
        pendingSyncCount: pendingCount,
        syncStatus: computeSyncStatus(newUserId, get().isOnline, pendingCount),
        isLoading: false,
      });
    } catch (error) {
      console.error('Failed to switch StudyHub account:', error);
      set({ isLoading: false });
    }
  }),

  startSession: async (subject = '', topic = '') => runSerialized(async () => {
    const { userId, currentSession, isOnline } = get();
    if (currentSession && (currentSession.status === 'active' || currentSession.status === 'paused')) return;

    set({ isMutating: true });
    try {
      const now = Date.now();
      const session: StudySession = {
        id: uuidv4(),
        userId,
        subject: subject.trim().slice(0, 120),
        topic: topic.trim().slice(0, 160),
        startTime: now,
        endTime: null,
        lastPauseTime: null,
        resumeTimestamps: [now],
        pauseTimestamps: [],
        totalActiveDuration: 0,
        status: 'active',
        syncStatus: userId.startsWith('guest-') ? 'synced' : 'pending',
        createdAt: now,
        updatedAt: now,
      };
      const result = await createOrGetActiveSession(session);
      set({
        currentSession: result.session,
        sessions: result.sessions,
        pendingSyncCount: result.pendingCount,
        syncStatus: computeSyncStatus(userId, isOnline, result.pendingCount),
      });
      scheduleBackgroundSync(userId, isOnline);
    } finally {
      set({ isMutating: false });
    }
  }),

  pauseSession: async () => runSerialized(async () => {
    const { currentSession, userId, isOnline } = get();
    if (!currentSession || currentSession.status !== 'active') return;
    set({ isMutating: true });
    try {
      const resumes = Array.isArray(currentSession.resumeTimestamps) ? currentSession.resumeTimestamps : [];
      const lastResume = resumes[resumes.length - 1] ?? currentSession.startTime;
      const now = Math.max(Date.now(), lastResume, currentSession.startTime);
      const updated: StudySession = {
        ...currentSession,
        totalActiveDuration: Math.max(0, currentSession.totalActiveDuration || 0) + Math.max(0, now - lastResume),
        lastPauseTime: now,
        pauseTimestamps: [...(Array.isArray(currentSession.pauseTimestamps) ? currentSession.pauseTimestamps : []), now],
        status: 'paused',
        updatedAt: nextUpdatedAt(currentSession.updatedAt),
        syncStatus: userId.startsWith('guest-') ? 'synced' : 'pending',
      };
      const result = await commitSessionMutation(updated, 'update');
      set({
        currentSession: result.session,
        sessions: result.sessions,
        pendingSyncCount: result.pendingCount,
        syncStatus: computeSyncStatus(userId, isOnline, result.pendingCount),
      });
      scheduleBackgroundSync(userId, isOnline);
    } finally {
      set({ isMutating: false });
    }
  }),

  resumeSession: async () => runSerialized(async () => {
    const { currentSession, userId, isOnline } = get();
    if (!currentSession || currentSession.status !== 'paused') return;
    set({ isMutating: true });
    try {
      const pauses = Array.isArray(currentSession.pauseTimestamps) ? currentSession.pauseTimestamps : [];
      const lastPause = pauses[pauses.length - 1] ?? currentSession.lastPauseTime ?? currentSession.startTime;
      const now = Math.max(Date.now(), lastPause, currentSession.startTime);
      const updated: StudySession = {
        ...currentSession,
        resumeTimestamps: [...(Array.isArray(currentSession.resumeTimestamps) && currentSession.resumeTimestamps.length > 0
          ? currentSession.resumeTimestamps
          : [currentSession.startTime]), now],
        status: 'active',
        updatedAt: nextUpdatedAt(currentSession.updatedAt),
        syncStatus: userId.startsWith('guest-') ? 'synced' : 'pending',
      };
      const result = await commitSessionMutation(updated, 'update');
      set({
        currentSession: result.session,
        sessions: result.sessions,
        pendingSyncCount: result.pendingCount,
        syncStatus: computeSyncStatus(userId, isOnline, result.pendingCount),
      });
      scheduleBackgroundSync(userId, isOnline);
    } finally {
      set({ isMutating: false });
    }
  }),

  finishSession: async () => runSerialized(async () => {
    const { currentSession, userId, isOnline } = get();
    if (!currentSession) return;
    set({ isMutating: true });
    try {
      const resumes = Array.isArray(currentSession.resumeTimestamps) ? currentSession.resumeTimestamps : [];
      const lastResume = resumes[resumes.length - 1] ?? currentSession.startTime;
      const pauses = Array.isArray(currentSession.pauseTimestamps) ? currentSession.pauseTimestamps : [];
      const lastPause = pauses[pauses.length - 1] ?? currentSession.lastPauseTime ?? currentSession.startTime;
      const now = Math.max(Date.now(), lastResume, lastPause, currentSession.startTime);
      const totalDuration = Math.max(0, currentSession.totalActiveDuration || 0) +
        (currentSession.status === 'active' ? Math.max(0, now - lastResume) : 0);
      const updated: StudySession = {
        ...currentSession,
        endTime: now,
        totalActiveDuration: totalDuration,
        status: 'completed',
        updatedAt: nextUpdatedAt(currentSession.updatedAt),
        syncStatus: userId.startsWith('guest-') ? 'synced' : 'pending',
      };
      const result = await commitSessionMutation(updated, 'update');
      set({
        currentSession: null,
        sessions: result.sessions,
        pendingSyncCount: result.pendingCount,
        syncStatus: computeSyncStatus(userId, isOnline, result.pendingCount),
      });
      scheduleBackgroundSync(userId, isOnline);
    } finally {
      set({ isMutating: false });
    }
  }),

  abandonSession: async () => runSerialized(async () => {
    const { currentSession, userId, isOnline } = get();
    if (!currentSession) return;
    set({ isMutating: true });
    try {
      const resumes = Array.isArray(currentSession.resumeTimestamps) ? currentSession.resumeTimestamps : [];
      const lastResume = resumes[resumes.length - 1] ?? currentSession.startTime;
      const pauses = Array.isArray(currentSession.pauseTimestamps) ? currentSession.pauseTimestamps : [];
      const lastPause = pauses[pauses.length - 1] ?? currentSession.lastPauseTime ?? currentSession.startTime;
      const now = Math.max(Date.now(), lastResume, lastPause, currentSession.startTime);
      const totalDuration = Math.max(0, currentSession.totalActiveDuration || 0) +
        (currentSession.status === 'active' ? Math.max(0, now - lastResume) : 0);
      const updated: StudySession = {
        ...currentSession,
        endTime: now,
        totalActiveDuration: totalDuration,
        status: 'abandoned',
        updatedAt: nextUpdatedAt(currentSession.updatedAt),
        syncStatus: userId.startsWith('guest-') ? 'synced' : 'pending',
      };
      const result = await commitSessionMutation(updated, 'update');
      set({
        currentSession: null,
        sessions: result.sessions,
        pendingSyncCount: result.pendingCount,
        syncStatus: computeSyncStatus(userId, isOnline, result.pendingCount),
      });
      scheduleBackgroundSync(userId, isOnline);
    } finally {
      set({ isMutating: false });
    }
  }),

  updateCurrentSessionDetails: async (subject: string, topic: string) => runSerialized(async () => {
    const { currentSession, userId, isOnline } = get();
    if (!currentSession) return;
    const updated: StudySession = {
      ...currentSession,
      subject: subject.trim().slice(0, 120),
      topic: topic.trim().slice(0, 160),
      updatedAt: nextUpdatedAt(currentSession.updatedAt),
      syncStatus: userId.startsWith('guest-') ? 'synced' : 'pending',
    };
    const result = await commitSessionMutation(updated, 'update');
    set({
      currentSession: result.session,
      sessions: result.sessions,
      pendingSyncCount: result.pendingCount,
      syncStatus: computeSyncStatus(userId, isOnline, result.pendingCount),
    });
    scheduleBackgroundSync(userId, isOnline);
  }),

  updatePastSessionDetails: async (sessionId: string, subject: string, topic: string) => runSerialized(async () => {
    const { userId, isOnline } = get();
    const existing = await db.sessions.get(sessionId);
    if (!existing || existing.userId !== userId) return;
    const updated: StudySession = {
      ...existing,
      subject: subject.trim().slice(0, 120),
      topic: topic.trim().slice(0, 160),
      updatedAt: nextUpdatedAt(existing.updatedAt),
      syncStatus: userId.startsWith('guest-') ? 'synced' : 'pending',
    };
    const result = await commitSessionMutation(updated, 'update');
    set({
      sessions: result.sessions,
      currentSession: get().currentSession?.id === sessionId ? result.session : get().currentSession,
      pendingSyncCount: result.pendingCount,
      syncStatus: computeSyncStatus(userId, isOnline, result.pendingCount),
    });
    scheduleBackgroundSync(userId, isOnline);
  }),

  loadSessions: async () => {
    const { userId } = get();
    const [active, sessions, pending, pendingPrefs] = await Promise.all([
      getActiveSession(userId),
      getAllSessions(userId),
      getPendingSyncItems(userId),
      getPendingPreferences(userId),
    ]);
    set({
      currentSession: active ?? null,
      sessions,
      pendingSyncCount: pending.length + (pendingPrefs ? 1 : 0),
    });
  },

  refreshPendingSyncCount: async () => {
    const { userId } = get();
    const [pending, pendingPrefs] = await Promise.all([
      getPendingSyncItems(userId),
      getPendingPreferences(userId),
    ]);
    const count = pending.length + (pendingPrefs ? 1 : 0);
    set({ pendingSyncCount: count });
    return count;
  },

  setOnlineStatus: (online) => set({ isOnline: online }),

  setSyncState: (status, options) => set((state) => ({
    syncStatus: status,
    pendingSyncCount: options?.pendingCount !== undefined ? options.pendingCount : state.pendingSyncCount,
    lastSyncAt: options?.lastSyncAt !== undefined ? options.lastSyncAt : state.lastSyncAt,
    syncError: options?.error !== undefined ? options.error : state.syncError,
  })),
}));
