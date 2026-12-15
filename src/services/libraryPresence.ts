import type { RealtimeChannel } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { CharacterAppearance, StudyMode } from '../types';
import { INITIAL_LIBRARY_DESKS, MAX_LIBRARY_DESKS } from '../utils/libraryLayout';
import {
  DEFAULT_CHARACTER_APPEARANCE,
  sanitizeCharacterAppearance,
} from '../utils/characterAppearance';

export const TOTAL_LIBRARY_DESKS = INITIAL_LIBRARY_DESKS;
export { MAX_LIBRARY_DESKS };

const LEASE_HEARTBEAT_MS = 20_000;
const OCCUPANCY_REFRESH_MS = 15_000;
const STALE_AVATAR_MS = 20_000;
const MOVE_THROTTLE_MS = 100;

export interface LibraryOccupant {
  userId: string;
  displayName: string;
  avatarColor: string;
  avatarAppearance?: CharacterAppearance;
  deskIndex: number;
  studyMode: StudyMode;
  subject: string;
  topic: string;
  className: string;
  academicYear: string;
  institutionName: string;
  courseName: string;
  profileBio: string;
  shareDisplayName: boolean;
  shareProfileDetails: boolean;
  shareLiveStatus: boolean;
  shareStudyTimer: boolean;
  shareStudyStats: boolean;
  shareWeeklyStats: boolean;
  shareMonthlyStats: boolean;
  shareSubjectBreakdown: boolean;
  shareTopicBreakdown: boolean;
  isStudying: boolean;
  isPaused: boolean;
  accumulatedMs: number;
  lastResumeAt: number | null;
  joinedAt: number;
  lastHeartbeat: number;
  isSelf?: boolean;
  isDemo?: boolean;
}

export interface RemoteAvatarState {
  userId: string;
  displayName: string;
  avatarColor: string;
  avatarAppearance?: CharacterAppearance;
  x: number;
  z: number;
  rotationY: number;
  isMoving: boolean;
  deskIndex: number | null;
  studyMode: StudyMode;
  isStudying: boolean;
  isPaused: boolean;
  updatedAt: number;
}

export interface AvatarBroadcastPayload {
  userId: string;
  displayName: string;
  avatarColor: string;
  avatarAppearance?: CharacterAppearance;
  x: number;
  z: number;
  rotationY: number;
  isMoving: boolean;
  deskIndex: number | null;
  studyMode: StudyMode;
  isStudying: boolean;
  isPaused: boolean;
  ts: number;
}

export const DEMO_OCCUPANTS: LibraryOccupant[] = [
  {
    userId: 'demo-1',
    displayName: 'Alex (Demo)',
    avatarColor: '#3b82f6',
    avatarAppearance: {
      ...DEFAULT_CHARACTER_APPEARANCE,
      expression: 'focused',
      hairStyle: 'parted',
      glasses: 'round',
    },
    deskIndex: 0,
    studyMode: 'book',
    subject: 'Physics',
    topic: 'Vector Algebra',
    className: '',
    academicYear: '',
    institutionName: '',
    courseName: '',
    profileBio: '',
    shareDisplayName: true,
    shareProfileDetails: false,
    shareLiveStatus: false,
    shareStudyTimer: true,
    shareStudyStats: false,
    shareWeeklyStats: false,
    shareMonthlyStats: false,
    shareSubjectBreakdown: false,
    shareTopicBreakdown: false,
    isStudying: true,
    isPaused: false,
    accumulatedMs: 4_980_000,
    lastResumeAt: null,
    joinedAt: Date.now() - 4_980_000,
    lastHeartbeat: Date.now(),
    isDemo: true,
  },
  {
    userId: 'demo-2',
    displayName: 'Sam (Demo)',
    avatarColor: '#8b5cf6',
    avatarAppearance: {
      ...DEFAULT_CHARACTER_APPEARANCE,
      expression: 'tough',
      skinTone: '#C6885E',
      hairStyle: 'spiky',
      hairColor: '#1A181A',
      headwear: 'headphones',
    },
    deskIndex: 2,
    studyMode: 'lecture',
    subject: 'Mathematics',
    topic: 'Integration',
    className: '',
    academicYear: '',
    institutionName: '',
    courseName: '',
    profileBio: '',
    shareDisplayName: true,
    shareProfileDetails: false,
    shareLiveStatus: false,
    shareStudyTimer: true,
    shareStudyStats: false,
    shareWeeklyStats: false,
    shareMonthlyStats: false,
    shareSubjectBreakdown: false,
    shareTopicBreakdown: false,
    isStudying: true,
    isPaused: false,
    accumulatedMs: 2_700_000,
    lastResumeAt: null,
    joinedAt: Date.now() - 2_700_000,
    lastHeartbeat: Date.now(),
    isDemo: true,
  },
  {
    userId: 'demo-3',
    displayName: 'Jordan (Demo)',
    avatarColor: '#f59e0b',
    avatarAppearance: {
      ...DEFAULT_CHARACTER_APPEARANCE,
      expression: 'happy',
      skinTone: '#9C6140',
      hairStyle: 'ponytail',
      hairColor: '#1A181A',
      glasses: 'square',
    },
    deskIndex: 5,
    studyMode: 'book',
    subject: 'General Study',
    topic: '',
    className: '',
    academicYear: '',
    institutionName: '',
    courseName: '',
    profileBio: '',
    shareDisplayName: true,
    shareProfileDetails: false,
    shareLiveStatus: false,
    shareStudyTimer: true,
    shareStudyStats: false,
    shareWeeklyStats: false,
    shareMonthlyStats: false,
    shareSubjectBreakdown: false,
    shareTopicBreakdown: false,
    isStudying: false,
    isPaused: true,
    accumulatedMs: 3_600_000,
    lastResumeAt: null,
    joinedAt: Date.now() - 3_900_000,
    lastHeartbeat: Date.now(),
    isDemo: true,
  },
];

export function computeOccupantDuration(occupant: LibraryOccupant, now = Date.now()): number {
  // When live study status is private (isStudying masked to false), an active session
  // still carries lastResumeAt whenever shareStudyTimer is public.
  if (occupant.lastResumeAt !== null && (occupant.isStudying || !occupant.shareLiveStatus)) {
    return Math.max(0, occupant.accumulatedMs + Math.max(0, now - occupant.lastResumeAt));
  }
  return Math.max(0, occupant.accumulatedMs);
}

interface DeskRow {
  desk_index: number;
  user_id: string;
  display_name: string;
  avatar_color: string;
  avatar_appearance?: unknown;
  study_mode?: string;
  subject: string;
  topic: string;
  class_name: string;
  academic_year?: string;
  institution_name: string;
  course_name: string;
  profile_bio: string;
  share_display_name?: boolean;
  share_profile_details: boolean;
  share_live_status: boolean;
  share_study_timer?: boolean;
  share_study_stats: boolean;
  share_weekly_stats?: boolean;
  share_monthly_stats?: boolean;
  share_subject_breakdown: boolean;
  share_topic_breakdown?: boolean;
  is_studying: boolean;
  is_paused: boolean;
  accumulated_ms: number;
  last_resume_at: number | null;
  joined_at: string;
  expires_at: string;
  updated_at: string;
}

function sanitizeStudyMode(value: unknown): StudyMode {
  return value === 'lecture' ? 'lecture' : 'book';
}

function sanitizeColor(value: unknown): string {
  const s = String(value || '');
  return /^#[0-9a-f]{6}$/i.test(s) ? s : '#10b981';
}

function sanitizeAvatarState(
  raw: Record<string, unknown>,
  now: number
): RemoteAvatarState | null {
  const userId = typeof raw.userId === 'string' ? raw.userId : '';
  if (!userId) return null;
  const x = Number(raw.x);
  const z = Number(raw.z);
  const rotationY = Number(raw.rotationY);
  const deskIdxRaw = raw.deskIndex;
  const deskIndex =
    typeof deskIdxRaw === 'number' && Number.isInteger(deskIdxRaw) && deskIdxRaw >= 0 && deskIdxRaw < MAX_LIBRARY_DESKS
      ? deskIdxRaw
      : null;

  return {
    userId,
    displayName: String(raw.displayName || 'Student').slice(0, 48),
    avatarColor: sanitizeColor(raw.avatarColor),
    avatarAppearance: sanitizeCharacterAppearance(raw.avatarAppearance),
    x: Number.isFinite(x) ? Math.max(-5.2, Math.min(5.2, x)) : 0,
    z: Number.isFinite(z) ? Math.max(-6.8, Math.min(130, z)) : 0.2,
    rotationY: Number.isFinite(rotationY) ? rotationY : Math.PI,
    isMoving: Boolean(raw.isMoving),
    deskIndex,
    studyMode: sanitizeStudyMode(raw.studyMode),
    isStudying: Boolean(raw.isStudying),
    isPaused: Boolean(raw.isPaused),
    updatedAt: Number.isFinite(Number(raw.ts)) ? Number(raw.ts) : now,
  };
}

export class LibraryPresenceClient {
  private channel: RealtimeChannel | null = null;
  private heartbeatTimer: number | null = null;
  private refreshTimer: number | null = null;
  private pruneTimer: number | null = null;
  private currentPayload: Omit<LibraryOccupant, 'isSelf' | 'isDemo'> | null = null;
  private activeUserId: string | null = null;
  private onUpdate: ((occupants: LibraryOccupant[]) => void) | null = null;
  private onAvatarsUpdate: ((avatars: RemoteAvatarState[]) => void) | null = null;
  private onStatusChange: ((status: 'connected' | 'disconnected' | 'error') => void) | null = null;
  private onLeaseLost: (() => void) | null = null;

  private isSubscribed = false;
  private lastMoveBroadcastAt = 0;
  private lastPresenceState: Omit<AvatarBroadcastPayload, 'ts'> | null = null;
  private remoteAvatars = new Map<string, RemoteAvatarState>();
  private leaseRenewalPromise: Promise<boolean> | null = null;
  private pendingLeaseSync = false;
  private isLeavingDesk = false;
  private fetchSeq = 0;
  private lastOccupants: LibraryOccupant[] = [];
  private skewedResumeAnchors = new Map<string, { rawResumeAt: number; effectiveResumeAt: number }>();

  hasActiveReservation(): boolean {
    return this.currentPayload !== null;
  }

  async fetchActiveDesks(): Promise<LibraryOccupant[]> {
    if (!supabase || !this.activeUserId) return [];
    const requestUserId = this.activeUserId;
    const seq = ++this.fetchSeq;
    const { data, error } = await supabase
      .from('library_desks')
      .select('*')
      .gt('expires_at', new Date().toISOString());

    if (error) {
      if (this.activeUserId === requestUserId && seq === this.fetchSeq) {
        this.onStatusChange?.('error');
      }
      return this.activeUserId === requestUserId ? this.lastOccupants : [];
    }

    if (this.activeUserId !== requestUserId) return [];
    // Discard slower out-of-order responses so older snapshots cannot rewind timers or seats.
    if (seq !== this.fetchSeq) return this.lastOccupants;

    const fetchNow = Date.now();
    const activeRemoteResumeIds = new Set<string>();
    const rows = (Array.isArray(data) ? data : []) as DeskRow[];
    const occupants = rows
      .filter(
        (row) =>
          Boolean(row && typeof row.user_id === 'string' && row.user_id.length > 0) &&
          Number.isInteger(row.desk_index) &&
          row.desk_index >= 0 &&
          row.desk_index < MAX_LIBRARY_DESKS
      )
      .map((row) => {
        const joinedAt = new Date(row.joined_at).getTime();
        const updatedAt = new Date(row.updated_at).getTime();
        const rawResumeAt = row.last_resume_at === null ? null : Number(row.last_resume_at);
        let effectiveResumeAt =
          rawResumeAt !== null && Number.isFinite(rawResumeAt) ? rawResumeAt : null;
        const shareLiveStatus = Boolean(row.share_live_status);
        const shareStudyTimer = row.share_study_timer ?? true;
        const isStudying = Boolean(row.is_studying);
        const isSelf = row.user_id === requestUserId;

        if (!isSelf) {
          const isRunningTimer = effectiveResumeAt !== null && (isStudying || !shareLiveStatus);
          if (isRunningTimer && effectiveResumeAt !== null) {
            activeRemoteResumeIds.add(row.user_id);
            const prevAnchor = this.skewedResumeAnchors.get(row.user_id);
            if (prevAnchor && prevAnchor.rawResumeAt === effectiveResumeAt) {
              effectiveResumeAt = prevAnchor.effectiveResumeAt;
            } else if (effectiveResumeAt > fetchNow) {
              // Remote clock is ahead of the viewer's clock: anchor at first observation
              // time so the timer ticks upward smoothly instead of freezing until catch-up.
              this.skewedResumeAnchors.set(row.user_id, {
                rawResumeAt: effectiveResumeAt,
                effectiveResumeAt: fetchNow,
              });
              effectiveResumeAt = fetchNow;
            } else {
              this.skewedResumeAnchors.delete(row.user_id);
            }
          }
        }

        const shareWeekly = Boolean(row.share_weekly_stats ?? row.share_study_stats);
        const shareMonthly = Boolean(row.share_monthly_stats ?? row.share_study_stats);
        const shareAnyStats = Boolean(row.share_study_stats || shareWeekly || shareMonthly);
        return {
          userId: row.user_id,
          displayName: String(row.display_name || 'Student').slice(0, 48),
          avatarColor: sanitizeColor(row.avatar_color),
          avatarAppearance: sanitizeCharacterAppearance(row.avatar_appearance),
          deskIndex: row.desk_index,
          studyMode: sanitizeStudyMode(row.study_mode),
          subject: String(row.subject || '').slice(0, 120),
          topic: String(row.topic || '').slice(0, 160),
          className: String(row.class_name || '').slice(0, 80),
          academicYear: String(row.academic_year || '').slice(0, 40),
          institutionName: String(row.institution_name || '').slice(0, 120),
          courseName: String(row.course_name || '').slice(0, 120),
          profileBio: String(row.profile_bio || '').slice(0, 240),
          shareDisplayName: row.share_display_name ?? true,
          shareProfileDetails: Boolean(row.share_profile_details),
          shareLiveStatus,
          shareStudyTimer,
          shareStudyStats: shareAnyStats,
          shareWeeklyStats: shareWeekly,
          shareMonthlyStats: shareMonthly,
          shareSubjectBreakdown: Boolean(row.share_subject_breakdown),
          shareTopicBreakdown: Boolean(row.share_topic_breakdown ?? row.share_subject_breakdown),
          isStudying,
          isPaused: Boolean(row.is_paused),
          accumulatedMs: Number.isFinite(Number(row.accumulated_ms))
            ? Math.max(0, Number(row.accumulated_ms))
            : 0,
          lastResumeAt: effectiveResumeAt,
          joinedAt: Number.isFinite(joinedAt) ? joinedAt : fetchNow,
          lastHeartbeat: Number.isFinite(updatedAt) ? updatedAt : fetchNow,
          isSelf,
          isDemo: false,
        };
      });

    for (const uid of Array.from(this.skewedResumeAnchors.keys())) {
      if (!activeRemoteResumeIds.has(uid)) {
        this.skewedResumeAnchors.delete(uid);
      }
    }

    this.lastOccupants = occupants;
    const ownRow = occupants.find((occ) => occ.isSelf);
    if (ownRow && !this.currentPayload && !this.isLeavingDesk) {
      // Hydrate local reservation state when returning/reloading into an already-occupied seat
      // so subsequent timer start/pause updates and heartbeat renewals sync normally.
      const { isSelf: _isSelf, isDemo: _isDemo, ...hydrated } = ownRow;
      this.currentPayload = hydrated;
    }
    if (this.currentPayload && !ownRow && !this.leaseRenewalPromise && !this.isLeavingDesk) {
      // Background tab throttling or an expired lease should attempt transparent
      // renewal/reacquisition rather than treating the seat as lost.
      void this.renewCurrentLease();
    }
    this.onUpdate?.(occupants);
    return occupants;
  }

  private emitAvatars(): void {
    this.onAvatarsUpdate?.(Array.from(this.remoteAvatars.values()));
  }

  private pruneStaleAvatars(now = Date.now()): void {
    let changed = false;
    for (const [uid, avatar] of this.remoteAvatars.entries()) {
      if (now - avatar.updatedAt > STALE_AVATAR_MS) {
        this.remoteAvatars.delete(uid);
        changed = true;
      }
    }
    if (changed) this.emitAvatars();
  }

  private syncAvatarsFromPresence(): void {
    if (!this.channel || !this.activeUserId) return;
    const state = this.channel.presenceState<Record<string, unknown>>();
    const now = Date.now();
    const seenIds = new Set<string>();

    for (const key of Object.keys(state)) {
      const entries = state[key];
      if (!Array.isArray(entries) || entries.length === 0) continue;
      const latest = entries[entries.length - 1];
      const parsed = sanitizeAvatarState(latest, now);
      if (!parsed || parsed.userId === this.activeUserId) continue;
      seenIds.add(parsed.userId);
      const existing = this.remoteAvatars.get(parsed.userId);
      // Keep fresher broadcast movement coordinates if they arrived more recently than presence sync.
      if (existing && existing.updatedAt > parsed.updatedAt) {
        this.remoteAvatars.set(parsed.userId, {
          ...existing,
          displayName: parsed.displayName,
          avatarColor: parsed.avatarColor,
          avatarAppearance: parsed.avatarAppearance,
          deskIndex: parsed.deskIndex,
          studyMode: parsed.studyMode,
          isStudying: parsed.isStudying,
          isPaused: parsed.isPaused,
        });
      } else {
        this.remoteAvatars.set(parsed.userId, parsed);
      }
    }

    for (const uid of Array.from(this.remoteAvatars.keys())) {
      if (!seenIds.has(uid)) {
        this.remoteAvatars.delete(uid);
      }
    }

    this.emitAvatars();
  }

  connect(
    userId: string,
    onUpdate: (occupants: LibraryOccupant[]) => void,
    onStatusChange?: (status: 'connected' | 'disconnected' | 'error') => void,
    onLeaseLost?: () => void,
    onAvatarsUpdate?: (avatars: RemoteAvatarState[]) => void
  ): () => void {
    if (!isSupabaseConfigured || !supabase) {
      onStatusChange?.('disconnected');
      return () => undefined;
    }

    this.activeUserId = userId;
    this.onUpdate = onUpdate;
    this.onAvatarsUpdate = onAvatarsUpdate ?? null;
    this.onStatusChange = onStatusChange ?? null;
    this.onLeaseLost = onLeaseLost ?? null;
    this.remoteAvatars.clear();
    this.skewedResumeAnchors.clear();
    this.lastOccupants = [];
    this.fetchSeq = 0;
    this.pendingLeaseSync = false;
    this.isLeavingDesk = false;
    this.isSubscribed = false;

    const channel = supabase
      .channel('studyhub-library-room-v1', {
        config: {
          private: false,
          presence: { key: userId },
          broadcast: { self: false },
        },
      })
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'library_desks' },
        () => {
          void this.fetchActiveDesks();
        }
      )
      .on('presence', { event: 'sync' }, () => {
        this.syncAvatarsFromPresence();
      })
      .on('presence', { event: 'leave' }, ({ leftPresences }) => {
        if (!Array.isArray(leftPresences)) return;
        let changed = false;
        for (const left of leftPresences) {
          const uid = typeof left?.userId === 'string' ? left.userId : null;
          if (uid && this.remoteAvatars.delete(uid)) changed = true;
        }
        if (changed) this.emitAvatars();
      })
      .on('broadcast', { event: 'avatar_move' }, ({ payload }) => {
        if (!payload || typeof payload !== 'object' || !this.activeUserId) return;
        const parsed = sanitizeAvatarState(payload as Record<string, unknown>, Date.now());
        if (!parsed || parsed.userId === this.activeUserId) return;
        this.remoteAvatars.set(parsed.userId, parsed);
        this.emitAvatars();
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          this.isSubscribed = true;
          this.onStatusChange?.('connected');
          if (this.currentPayload) {
            void this.renewCurrentLease();
          } else {
            void this.fetchActiveDesks();
          }
          if (this.lastPresenceState) {
            void channel.track({ ...this.lastPresenceState, ts: Date.now() });
          }
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          this.isSubscribed = false;
          this.onStatusChange?.('error');
        } else if (status === 'CLOSED') {
          this.isSubscribed = false;
          this.onStatusChange?.('disconnected');
        }
      });

    this.channel = channel;
    this.heartbeatTimer = window.setInterval(() => {
      if (this.currentPayload) void this.renewCurrentLease();
      if (this.isSubscribed && this.channel && this.lastPresenceState) {
        void this.channel.track({ ...this.lastPresenceState, ts: Date.now() });
      }
    }, LEASE_HEARTBEAT_MS);

    this.refreshTimer = window.setInterval(() => {
      void this.fetchActiveDesks();
    }, OCCUPANCY_REFRESH_MS);

    this.pruneTimer = window.setInterval(() => {
      this.pruneStaleAvatars();
    }, 5_000);

    const handleBeforeUnload = () => {
      if (this.channel) void this.channel.untrack();
      void this.leaveDesk();
    };
    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      if (this.heartbeatTimer !== null) window.clearInterval(this.heartbeatTimer);
      if (this.refreshTimer !== null) window.clearInterval(this.refreshTimer);
      if (this.pruneTimer !== null) window.clearInterval(this.pruneTimer);
      this.heartbeatTimer = null;
      this.refreshTimer = null;
      this.pruneTimer = null;
      if (this.channel) {
        try {
          void this.channel.untrack();
        } catch {
          // Ignore disconnect untrack errors on teardown
        }
      }
      void this.leaveDesk();
      if (this.channel && supabase) void supabase.removeChannel(this.channel);
      this.channel = null;
      this.isSubscribed = false;
      this.lastPresenceState = null;
      this.remoteAvatars.clear();
      this.skewedResumeAnchors.clear();
      this.lastOccupants = [];
      this.pendingLeaseSync = false;
      this.activeUserId = null;
      this.onUpdate = null;
      this.onAvatarsUpdate = null;
      this.onStatusChange = null;
      this.onLeaseLost = null;
    };
  }

  publishAvatarState(state: Omit<AvatarBroadcastPayload, 'ts'>, force = false): void {
    if (!this.activeUserId || state.userId !== this.activeUserId) return;
    const prev = this.lastPresenceState;
    this.lastPresenceState = state;

    if (!this.channel || !this.isSubscribed) return;

    const now = Date.now();
    const stateChangedSignificantly =
      !prev ||
      prev.deskIndex !== state.deskIndex ||
      prev.studyMode !== state.studyMode ||
      prev.isMoving !== state.isMoving ||
      prev.isStudying !== state.isStudying ||
      prev.isPaused !== state.isPaused ||
      prev.displayName !== state.displayName ||
      prev.avatarColor !== state.avatarColor ||
      JSON.stringify(prev.avatarAppearance ?? null) !== JSON.stringify(state.avatarAppearance ?? null);

    if (stateChangedSignificantly || force) {
      void this.channel.track({ ...state, ts: now });
    }

    if (!force && !stateChangedSignificantly && now - this.lastMoveBroadcastAt < MOVE_THROTTLE_MS) {
      return;
    }

    this.lastMoveBroadcastAt = now;
    void this.channel.send({
      type: 'broadcast',
      event: 'avatar_move',
      payload: { ...state, ts: now },
    });
  }

  async occupyDesk(
    payload: Omit<LibraryOccupant, 'isSelf' | 'isDemo'>
  ): Promise<{ acquired: boolean; error?: string }> {
    if (!supabase || !isSupabaseConfigured) return { acquired: false, error: 'Cloud library is not configured.' };
    if (!this.activeUserId || payload.userId !== this.activeUserId) {
      return { acquired: false, error: 'Sign in again before reserving a desk.' };
    }
    if (!Number.isInteger(payload.deskIndex) || payload.deskIndex < 0 || payload.deskIndex >= MAX_LIBRARY_DESKS) {
      return { acquired: false, error: `This room supports up to ${MAX_LIBRARY_DESKS} desks.` };
    }

    this.isLeavingDesk = false;
    this.pendingLeaseSync = false;
    const { data, error } = await supabase.rpc('reserve_library_desk', {
      p_expected_user_id: this.activeUserId,
      p_desk_index: payload.deskIndex,
      p_study_mode: payload.studyMode,
      p_subject: payload.subject,
      p_topic: payload.topic,
      p_is_studying: payload.isStudying,
      p_is_paused: payload.isPaused,
      p_accumulated_ms: payload.accumulatedMs,
      p_last_resume_at: payload.lastResumeAt,
    });
    if (error) return { acquired: false, error: error.message };

    const result = Array.isArray(data) ? data[0] : data;
    if (result?.acquired !== true) {
      // Refresh in the background; don't make the UI wait for a second network round trip.
      void this.fetchActiveDesks();
      return { acquired: false, error: `Desk ${payload.deskIndex + 1} is already occupied.` };
    }

    this.currentPayload = { ...payload, lastHeartbeat: Date.now() };
    // The reservation RPC is authoritative. The UI can switch to the seated pose
    // immediately after that succeeds while this reconciliation runs in the background.
    void this.fetchActiveDesks();
    return { acquired: true };
  }

  async syncCurrentSessionState(
    updates: Pick<LibraryOccupant, 'studyMode' | 'subject' | 'topic' | 'isStudying' | 'isPaused' | 'accumulatedMs' | 'lastResumeAt'>
  ): Promise<boolean> {
    if (!this.currentPayload) return false;
    this.currentPayload = { ...this.currentPayload, ...updates, lastHeartbeat: Date.now() };
    if (this.leaseRenewalPromise) {
      // An older renewal/sync RPC is already in flight with a stale payload snapshot;
      // mark for one immediate follow-up sync so timer Start/Pause/Mode edits are never dropped.
      this.pendingLeaseSync = true;
    }
    return this.renewCurrentLease();
  }

  /**
   * Re-synchronizes desks, active seat lease, and Realtime presence immediately
   * after mobile backgrounding/sleep or network restoration.
   */
  async refreshAfterResume(): Promise<void> {
    if (!supabase || !this.activeUserId) return;
    if (this.currentPayload) {
      await this.renewCurrentLease();
    } else {
      await this.fetchActiveDesks();
    }
    if (this.channel && this.isSubscribed && this.lastPresenceState) {
      void this.channel.track({ ...this.lastPresenceState, ts: Date.now() });
    }
  }

  private renewCurrentLease(): Promise<boolean> {
    // Heartbeats, tab focus, and online events can happen together. Serialize lease
    // requests so an older response cannot undo a newer seat state.
    if (this.leaseRenewalPromise) return this.leaseRenewalPromise;
    const operation = this.performLeaseRenewal();
    this.leaseRenewalPromise = operation.finally(() => {
      this.leaseRenewalPromise = null;
    });
    return this.leaseRenewalPromise;
  }

  private async performLeaseRenewal(): Promise<boolean> {
    while (true) {
      this.pendingLeaseSync = false;
      const payload = this.currentPayload;
      const requestUserId = this.activeUserId;
      if (!supabase || !payload || !requestUserId || this.isLeavingDesk) return false;

      const args = {
        p_expected_user_id: requestUserId,
        p_desk_index: payload.deskIndex,
        p_study_mode: payload.studyMode,
        p_subject: payload.subject,
        p_topic: payload.topic,
        p_is_studying: payload.isStudying,
        p_is_paused: payload.isPaused,
        p_accumulated_ms: payload.accumulatedMs,
        p_last_resume_at: payload.lastResumeAt,
      };

      const { data, error } = await supabase.rpc('renew_library_desk', args);

      // An RPC/network error is not proof that the seat was lost. Keep the local
      // reservation and let the next heartbeat/focus event retry instead of standing
      // the character up on a temporary connection hiccup.
      if (error) {
        this.pendingLeaseSync = false;
        this.onStatusChange?.('error');
        return false;
      }

      // The user may have manually left or selected another desk while this request
      // was in flight. Never restore a reservation after that local action.
      if (
        this.activeUserId !== requestUserId ||
        !this.currentPayload ||
        this.currentPayload.deskIndex !== payload.deskIndex ||
        this.isLeavingDesk
      ) {
        this.pendingLeaseSync = false;
        return false;
      }

      if (data === true) {
        this.currentPayload = { ...this.currentPayload, lastHeartbeat: Date.now() };
        this.onStatusChange?.('connected');
        if (this.pendingLeaseSync) continue;
        await this.fetchActiveDesks();
        if (this.pendingLeaseSync) continue;
        return true;
      }

      // The lease may have expired while the browser throttled a background tab.
      // Try to reacquire the same desk atomically. If it is still free, the student
      // remains seated; if another student took it, we report a real lease loss.
      const { data: reserveData, error: reserveError } = await supabase.rpc(
        'reserve_library_desk',
        args
      );
      if (reserveError) {
        this.pendingLeaseSync = false;
        this.onStatusChange?.('error');
        return false;
      }

      if (
        this.activeUserId !== requestUserId ||
        !this.currentPayload ||
        this.currentPayload.deskIndex !== payload.deskIndex ||
        this.isLeavingDesk
      ) {
        this.pendingLeaseSync = false;
        return false;
      }

      const reserveResult = Array.isArray(reserveData) ? reserveData[0] : reserveData;
      if (reserveResult?.acquired === true) {
        this.currentPayload = { ...this.currentPayload, lastHeartbeat: Date.now() };
        this.onStatusChange?.('connected');
        if (this.pendingLeaseSync) continue;
        await this.fetchActiveDesks();
        if (this.pendingLeaseSync) continue;
        return true;
      }

      this.pendingLeaseSync = false;
      this.currentPayload = null;
      this.onLeaseLost?.();
      await this.fetchActiveDesks();
      return false;
    }
  }

  async leaveDesk(fallbackDeskIndex?: number): Promise<boolean> {
    // After a page refresh currentPayload may not be hydrated yet, so accept the
    // selected desk from the UI as a safe fallback for releasing this user's seat.
    const previousPayload = this.currentPayload;
    const deskIndex = previousPayload?.deskIndex ?? fallbackDeskIndex ?? null;
    this.isLeavingDesk = true;
    this.pendingLeaseSync = false;
    this.currentPayload = null;
    if (!supabase || deskIndex === null) {
      this.isLeavingDesk = false;
      return true;
    }

    try {
      const { error } = await supabase.rpc('release_library_desk', {
        p_expected_user_id: this.activeUserId,
        p_desk_index: deskIndex,
      });
      if (error) {
        this.currentPayload = previousPayload;
        this.onStatusChange?.('error');
        return false;
      }

      // Reconcile asynchronously. The local avatar is already standing and the
      // component suppresses its stale seated row while this fetch catches up.
      void this.fetchActiveDesks();
      return true;
    } finally {
      this.isLeavingDesk = false;
    }
  }
}
