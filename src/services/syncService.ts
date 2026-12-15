import { isSupabaseConfigured, supabase } from '../lib/supabase';
import {
  db,
  enqueueSyncItem,
  getAllSessions,
  getPendingPreferences,
  getPendingSyncItems,
  getUserPreferences,
  reconcileSessionSyncQueue,
  removeSyncQueueItem,
  saveSession,
  saveUserPreferences,
  updateSyncQueueItem,
} from '../db/database';
import { useStudyStore } from '../stores/useStudyStore';
import type { StudySession, UserPreferences } from '../types';
import {
  DEFAULT_CHARACTER_APPEARANCE,
  sanitizeCharacterAppearance,
} from '../utils/characterAppearance';

interface RemoteSessionRow {
  id: string;
  user_id: string;
  subject: string;
  topic: string;
  start_time: number;
  end_time: number | null;
  last_pause_time: number | null;
  resume_timestamps: number[];
  pause_timestamps: number[];
  total_active_duration: number;
  status: StudySession['status'];
  created_at: number;
  updated_at: number;
}

interface RemoteProfileRow {
  id: string;
  display_name: string;
  avatar_color: string;
  avatar_appearance?: unknown;
  reduced_graphics: boolean;
  disable_3d: boolean;
  leaderboard_opt_in: boolean;
  share_display_name: boolean;
  share_subject_topic: boolean;
  class_name: string;
  academic_year: string;
  institution_name: string;
  course_name: string;
  profile_bio: string;
  share_profile_details: boolean;
  share_live_status: boolean;
  share_study_timer: boolean;
  share_weekly_stats: boolean;
  share_monthly_stats: boolean;
  share_study_stats: boolean;
  share_subject_breakdown: boolean;
  share_topic_breakdown: boolean;
  theme: UserPreferences['theme'];
  created_at: number;
  updated_at: number;
}

type ProfileSyncListener = (prefs: UserPreferences) => void;
let profileSyncListener: ProfileSyncListener | null = null;

export function registerProfileSyncListener(listener: ProfileSyncListener | null): void {
  profileSyncListener = listener;
}

function toRemoteRow(session: StudySession): RemoteSessionRow {
  return {
    id: session.id,
    user_id: session.userId,
    subject: session.subject || '',
    topic: session.topic || '',
    start_time: session.startTime,
    end_time: session.endTime,
    last_pause_time: session.lastPauseTime,
    resume_timestamps: session.resumeTimestamps || [session.startTime],
    pause_timestamps: session.pauseTimestamps || [],
    total_active_duration: session.totalActiveDuration,
    status: session.status,
    created_at: session.createdAt,
    updated_at: session.updatedAt,
  };
}

function fromRemoteRow(row: RemoteSessionRow): StudySession {
  return {
    id: row.id,
    userId: row.user_id,
    subject: row.subject || '',
    topic: row.topic || '',
    startTime: Number(row.start_time),
    endTime: row.end_time === null ? null : Number(row.end_time),
    lastPauseTime: row.last_pause_time === null ? null : Number(row.last_pause_time),
    resumeTimestamps: Array.isArray(row.resume_timestamps)
      ? row.resume_timestamps.map(Number)
      : [Number(row.start_time)],
    pauseTimestamps: Array.isArray(row.pause_timestamps) ? row.pause_timestamps.map(Number) : [],
    totalActiveDuration: Number(row.total_active_duration) || 0,
    status: row.status,
    syncStatus: 'synced',
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at),
  };
}

function fromRemoteProfile(row: RemoteProfileRow, base: UserPreferences): UserPreferences {
  const shareWeekly = row.share_weekly_stats ?? row.share_study_stats ?? false;
  const shareMonthly = row.share_monthly_stats ?? row.share_study_stats ?? false;
  const shareAnyStats = Boolean(shareWeekly || shareMonthly);
  return {
    ...base,
    displayName: row.display_name || base.displayName,
    avatarColor: row.avatar_color || base.avatarColor,
    avatarAppearance: sanitizeCharacterAppearance(
      row.avatar_appearance ?? base.avatarAppearance
    ),
    reducedGraphics: Boolean(row.reduced_graphics),
    disable3D: Boolean(row.disable_3d),
    leaderboardOptIn: row.leaderboard_opt_in ?? true,
    shareDisplayName: row.share_display_name ?? true,
    shareSubjectTopic: row.share_subject_topic ?? false,
    className: row.class_name || '',
    academicYear: row.academic_year || '',
    institutionName: row.institution_name || '',
    courseName: row.course_name || '',
    profileBio: row.profile_bio || '',
    shareProfileDetails: row.share_profile_details ?? false,
    shareLiveStatus: row.share_live_status ?? false,
    shareStudyTimer: row.share_study_timer ?? true,
    shareWeeklyStats: shareWeekly,
    shareMonthlyStats: shareMonthly,
    shareStudyStats: shareAnyStats,
    shareSubjectBreakdown: Boolean(shareAnyStats && row.share_subject_breakdown),
    shareTopicBreakdown: Boolean(shareAnyStats && (row.share_topic_breakdown ?? row.share_subject_breakdown)),
    theme: row.theme || base.theme,
    createdAt: Number(row.created_at) || base.createdAt,
    updatedAt: Number(row.updated_at) || base.updatedAt,
    syncStatus: 'synced',
    syncError: undefined,
  };
}

async function setProfileSyncState(
  prefs: UserPreferences,
  expectedUpdatedAt?: number
): Promise<boolean> {
  let saved: UserPreferences | null = prefs;
  if (expectedUpdatedAt !== undefined) {
    saved = null;
    await db.transaction('rw', db.preferences, async () => {
      const current = await db.preferences.where('userId').equals(prefs.userId).first();
      if (current && current.updatedAt > expectedUpdatedAt) return;
      saved = { ...prefs, id: current?.id ?? prefs.id };
      await db.preferences.put(saved);
    });
  } else {
    await saveUserPreferences(prefs);
  }
  if (!saved) return false;
  if (useStudyStore.getState().userId === saved.userId) {
    profileSyncListener?.(saved);
  }
  return true;
}

/**
 * Profile sync uses an authenticated database RPC with an updated_at compare-and-set.
 * Local edits are retained offline; the newer timestamp wins when devices disagree.
 */
export async function syncProfileWithCloud(userId: string): Promise<{ ok: boolean; error?: string }> {
  const isCurrentAccount = () => useStudyStore.getState().userId === userId;
  if (!isCurrentAccount()) return { ok: true };
  if (!isSupabaseConfigured || !supabase || !navigator.onLine || userId.startsWith('guest-')) {
    return { ok: false, error: 'Cloud sync is unavailable.' };
  }

  const local = await getUserPreferences(userId);
  if (!isCurrentAccount() || !local) return { ok: true };

  const { data: remoteData, error: fetchError } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle();

  if (!isCurrentAccount()) return { ok: true };
  if (fetchError) {
    const errored = { ...local, syncStatus: 'error' as const, syncError: fetchError.message };
    await setProfileSyncState(errored, local.updatedAt);
    return { ok: false, error: fetchError.message };
  }

  const remote = remoteData as RemoteProfileRow | null;
  const latestLocal = await getUserPreferences(userId);
  if (!isCurrentAccount()) return { ok: true };
  const localSnapshot = latestLocal && latestLocal.updatedAt > local.updatedAt ? latestLocal : local;
  const remoteUpdatedAt = remote ? Number(remote.updated_at) || 0 : -1;

  // Do not overwrite a newer local edit that arrived while the remote read was in flight.
  if (remote && remoteUpdatedAt > localSnapshot.updatedAt) {
    const current = await getUserPreferences(userId);
    if (current && current.updatedAt > localSnapshot.updatedAt) return { ok: true };
    await setProfileSyncState(fromRemoteProfile(remote, localSnapshot), localSnapshot.updatedAt);
    return { ok: true };
  }

  const shareAnyStats = Boolean(localSnapshot.shareWeeklyStats || localSnapshot.shareMonthlyStats);
  const { data: writeData, error: writeError } = await supabase.rpc('upsert_profile_if_newer', {
    p_expected_user_id: userId,
    p_display_name: localSnapshot.displayName,
    p_avatar_color: localSnapshot.avatarColor,
    p_avatar_appearance: sanitizeCharacterAppearance(
      localSnapshot.avatarAppearance ?? DEFAULT_CHARACTER_APPEARANCE
    ),
    p_reduced_graphics: localSnapshot.reducedGraphics,
    p_disable_3d: localSnapshot.disable3D,
    p_leaderboard_opt_in: localSnapshot.leaderboardOptIn,
    p_share_display_name: localSnapshot.shareDisplayName,
    p_share_subject_topic: localSnapshot.shareSubjectTopic,
    p_class_name: localSnapshot.className || '',
    p_academic_year: localSnapshot.academicYear || '',
    p_institution_name: localSnapshot.institutionName || '',
    p_course_name: localSnapshot.courseName || '',
    p_profile_bio: localSnapshot.profileBio || '',
    p_share_profile_details: localSnapshot.shareProfileDetails,
    p_share_live_status: localSnapshot.shareLiveStatus,
    p_share_study_timer: localSnapshot.shareStudyTimer,
    p_share_weekly_stats: localSnapshot.shareWeeklyStats,
    p_share_monthly_stats: localSnapshot.shareMonthlyStats,
    p_share_study_stats: shareAnyStats,
    p_share_subject_breakdown: Boolean(localSnapshot.shareSubjectBreakdown && shareAnyStats),
    p_share_topic_breakdown: Boolean(localSnapshot.shareTopicBreakdown && shareAnyStats),
    p_theme: localSnapshot.theme,
    p_created_at: localSnapshot.createdAt,
    p_updated_at: localSnapshot.updatedAt,
  });

  if (!isCurrentAccount()) return { ok: true };
  if (writeError) {
    const errored = { ...localSnapshot, syncStatus: 'error' as const, syncError: writeError.message };
    await setProfileSyncState(errored, localSnapshot.updatedAt);
    return { ok: false, error: writeError.message };
  }

  const writeRow = Array.isArray(writeData) ? writeData[0] : writeData;
  if (writeRow?.applied === true) {
    const current = await getUserPreferences(userId);
    if (current && current.updatedAt <= localSnapshot.updatedAt) {
      await setProfileSyncState({ ...current, syncStatus: 'synced', syncError: undefined }, localSnapshot.updatedAt);
    }
    return { ok: true };
  }

  // A newer profile won on the server between the initial read and the RPC.
  const { data: latestData, error: latestError } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle();
  if (!isCurrentAccount()) return { ok: true };
  if (latestError || !latestData) {
    const message = latestError?.message || 'Profile conflict could not be resolved.';
    const errored = { ...localSnapshot, syncStatus: 'error' as const, syncError: message };
    await setProfileSyncState(errored, localSnapshot.updatedAt);
    return { ok: false, error: message };
  }

  // The transactional version check protects against a local edit arriving after this read.
  await setProfileSyncState(
    fromRemoteProfile(latestData as RemoteProfileRow, localSnapshot),
    localSnapshot.updatedAt
  );
  return { ok: true };
}

let isSyncInFlight = false;
const MAX_RETRY_ATTEMPTS = 8;

async function recordQueueFailure(
  itemId: string,
  expectedUpdatedAt: number,
  errorMessage: string
): Promise<void> {
  await db.transaction('rw', db.syncQueue, async () => {
    const current = await db.syncQueue.get(itemId);
    // Do not replace retry metadata on a newer payload queued while the request was in flight.
    if (!current || current.payload.updatedAt !== expectedUpdatedAt) return;
    await updateSyncQueueItem({
      ...current,
      attempts: current.attempts + 1,
      lastAttempt: Date.now(),
      lastError: errorMessage,
    });
  });
}

async function pushSessionQueueItem(userId: string, item: Awaited<ReturnType<typeof getPendingSyncItems>>[number]): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured.');

  if (item.action === 'delete') {
    const { error } = await supabase.rpc('delete_study_session_if_owned', {
      p_expected_user_id: userId,
      p_id: item.sessionId,
    });
    if (error) throw error;

    await db.transaction('rw', db.syncQueue, async () => {
      const current = await db.syncQueue.get(item.id);
      if (current && current.payload.updatedAt === item.payload.updatedAt) {
        await removeSyncQueueItem(item.id);
      }
    });
    return;
  }

  const { data, error } = await supabase.rpc('upsert_study_session_if_newer', {
    p_expected_user_id: userId,
    p_id: item.payload.id,
    p_subject: item.payload.subject || '',
    p_topic: item.payload.topic || '',
    p_start_time: item.payload.startTime,
    p_end_time: item.payload.endTime,
    p_last_pause_time: item.payload.lastPauseTime,
    p_resume_timestamps: item.payload.resumeTimestamps || [item.payload.startTime],
    p_pause_timestamps: item.payload.pauseTimestamps || [],
    p_total_active_duration: item.payload.totalActiveDuration,
    p_status: item.payload.status,
    p_created_at: item.payload.createdAt,
    p_updated_at: item.payload.updatedAt,
  });
  if (error) throw error;

  const result = Array.isArray(data) ? data[0] : data;
  if (result?.applied !== true) {
    // The server has a newer copy. Pull it and adopt it only when no newer local edit exists.
    const { data: remoteData, error: remoteError } = await supabase
      .from('study_sessions')
      .select('*')
      .eq('id', item.sessionId)
      .eq('user_id', userId)
      .maybeSingle();
    if (remoteError) throw remoteError;
    if (!remoteData) throw new Error('The server rejected this session update and no remote copy was found.');

    const remote = fromRemoteRow(remoteData as RemoteSessionRow);
    await db.transaction('rw', db.sessions, db.syncQueue, async () => {
      const [local, currentQueue] = await Promise.all([
        db.sessions.get(item.sessionId),
        db.syncQueue.get(item.id),
      ]);
      if (
        local && currentQueue &&
        currentQueue.payload.updatedAt === item.payload.updatedAt &&
        local.updatedAt <= item.payload.updatedAt
      ) {
        await saveSession(remote);
        await removeSyncQueueItem(item.id);
      }
    });
    return;
  }

  // Clear only the exact version that was uploaded. A newer local edit stays queued.
  await db.transaction('rw', db.sessions, db.syncQueue, async () => {
    const [local, currentQueue] = await Promise.all([
      db.sessions.get(item.sessionId),
      db.syncQueue.get(item.id),
    ]);
    if (!currentQueue || currentQueue.payload.updatedAt !== item.payload.updatedAt) return;
    if (local && local.updatedAt <= item.payload.updatedAt) {
      await saveSession({ ...local, syncStatus: 'synced' });
    }
    await removeSyncQueueItem(item.id);
  });
}

export async function syncWithCloud(force = false): Promise<void> {
  const store = useStudyStore.getState();
  const { userId, isOnline, setSyncState, loadSessions } = store;

  if (!isOnline || !navigator.onLine) {
    const [pending, pendingPrefs] = await Promise.all([
      getPendingSyncItems(userId),
      getPendingPreferences(userId),
    ]);
    setSyncState('offline', { pendingCount: pending.length + (pendingPrefs ? 1 : 0) });
    return;
  }

  if (!isSupabaseConfigured || !supabase || userId.startsWith('guest-')) {
    const [pending, pendingPrefs] = await Promise.all([
      getPendingSyncItems(userId),
      getPendingPreferences(userId),
    ]);
    setSyncState('local-only', {
      pendingCount: pending.length + (pendingPrefs ? 1 : 0),
      error: null,
    });
    return;
  }

  if (isSyncInFlight) return;
  isSyncInFlight = true;
  setSyncState('syncing', { error: null });

  const isStillSameAccount = () => useStudyStore.getState().userId === userId;

  try {
    if (!isStillSameAccount()) return;
    let hadError = false;
    let lastError: string | null = null;

    const profileResult = await syncProfileWithCloud(userId);
    if (!isStillSameAccount()) return;
    if (!profileResult.ok) {
      hadError = true;
      lastError = profileResult.error || 'Profile sync failed.';
    }

    await reconcileSessionSyncQueue(userId);
    const pendingItems = await getPendingSyncItems(userId);
    const now = Date.now();
    for (const item of pendingItems) {
      if (!isStillSameAccount()) return;
      if (!force && item.attempts >= MAX_RETRY_ATTEMPTS) {
        hadError = true;
        lastError = item.lastError || 'A session has reached the retry limit.';
        continue;
      }
      if (!force && item.attempts > 0) {
        const backoffMs = Math.min(300000, 2000 * 2 ** (item.attempts - 1));
        if (now - item.lastAttempt < backoffMs) continue;
      }

      try {
        await pushSessionQueueItem(userId, item);
      } catch (error) {
        hadError = true;
        lastError = error instanceof Error ? error.message : 'Session synchronization failed.';
        await recordQueueFailure(item.id, item.payload.updatedAt, lastError);
      }
    }

    // Pull remote rows without replacing any local row that still has a pending mutation.
    const { data: remoteRows, error: pullError } = await supabase
      .from('study_sessions')
      .select('*')
      .eq('user_id', userId)
      .order('start_time', { ascending: false })
      .limit(1000);

    if (!isStillSameAccount()) return;
    if (pullError) {
      hadError = true;
      lastError = pullError.message;
    } else if (remoteRows) {
      const [localSessions, pendingNow] = await Promise.all([
        getAllSessions(userId),
        getPendingSyncItems(userId),
      ]);
      const localById = new Map(localSessions.map((session) => [session.id, session]));
      const pendingIds = new Set(pendingNow.map((entry) => entry.sessionId));

      await db.transaction('rw', db.sessions, async () => {
        for (const row of remoteRows as RemoteSessionRow[]) {
          const remote = fromRemoteRow(row);
          const local = localById.get(remote.id);
          if (!local) {
            await saveSession(remote);
          } else if (
            !pendingIds.has(remote.id) &&
            local.syncStatus === 'synced' &&
            remote.updatedAt > local.updatedAt
          ) {
            await saveSession(remote);
          }
        }
      });
    }

    if (!isStillSameAccount()) return;
    await loadSessions();
    if (!isStillSameAccount()) return;
    const [remaining, pendingPrefs] = await Promise.all([
      getPendingSyncItems(userId),
      getPendingPreferences(userId),
    ]);
    const pendingCount = remaining.length + (pendingPrefs ? 1 : 0);

    if (hadError) {
      setSyncState('error', { pendingCount, error: lastError || 'Some changes could not be synchronized.' });
    } else if (pendingCount > 0) {
      setSyncState('pending', { pendingCount, error: null });
    } else {
      setSyncState('synced', { pendingCount: 0, lastSyncAt: Date.now(), error: null });
    }
  } catch (error) {
    if (useStudyStore.getState().userId !== userId) return;
    const message = error instanceof Error ? error.message : 'Unexpected synchronization error.';
    const [pending, pendingPrefs] = await Promise.all([
      getPendingSyncItems(userId),
      getPendingPreferences(userId),
    ]);
    setSyncState('error', {
      pendingCount: pending.length + (pendingPrefs ? 1 : 0),
      error: message,
    });
  } finally {
    const accountChanged = useStudyStore.getState().userId !== userId;
    isSyncInFlight = false;
    if (accountChanged && navigator.onLine) {
      queueMicrotask(() => { void syncWithCloud(false); });
    }
  }
}

let syncIntervalId: number | null = null;
let listenersAttached = false;

export function startAutoSync(): () => void {
  const handleOnline = () => {
    useStudyStore.getState().setOnlineStatus(true);
    void syncWithCloud(true);
  };

  const handleOffline = () => {
    const { userId, setOnlineStatus, setSyncState } = useStudyStore.getState();
    setOnlineStatus(false);
    void Promise.all([getPendingSyncItems(userId), getPendingPreferences(userId)]).then(
      ([pending, pendingPrefs]) => {
        setSyncState('offline', { pendingCount: pending.length + (pendingPrefs ? 1 : 0) });
      }
    );
  };

  const handleVisibility = () => {
    if (!document.hidden && navigator.onLine) void syncWithCloud(false);
  };

  if (!listenersAttached) {
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    document.addEventListener('visibilitychange', handleVisibility);
    listenersAttached = true;
  }

  if (syncIntervalId === null) {
    syncIntervalId = window.setInterval(() => {
      if (navigator.onLine) void syncWithCloud(false);
    }, 60000);
  }

  void syncWithCloud(false);

  return () => {
    if (listenersAttached) {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      document.removeEventListener('visibilitychange', handleVisibility);
      listenersAttached = false;
    }
    if (syncIntervalId !== null) {
      window.clearInterval(syncIntervalId);
      syncIntervalId = null;
    }
  };
}
