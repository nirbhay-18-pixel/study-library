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
const PRESENCE_KEEPALIVE_MS = 8_000;
const OCCUPANCY_REFRESH_MS = 10_000;
const STALE_AVATAR_MS = 22_000;
const STALE_OVERRIDE_MS = 35_000;
const SYNC_REPLY_THROTTLE_MS = 400;
const MOVE_THROTTLE_MS = 65;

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

export interface StandAvatarSnapshot {
  displayName: string;
  avatarColor: string;
  avatarAppearance?: CharacterAppearance;
  x: number;
  z: number;
  rotationY: number;
  studyMode: StudyMode;
  isStudying: boolean;
  isPaused: boolean;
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

export interface DeskBroadcastPayload {
  userId: string;
  deskIndex: number | null;
  displayName: string;
  avatarColor: string;
  avatarAppearance?: CharacterAppearance;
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
  elapsedMs: number;
  isRunningTimer: boolean;
  sentAt: number;
  seq: number;
  standAvatar?: StandAvatarSnapshot;
}

export type DeskStateUpdates = Pick<
  LibraryOccupant,
  'studyMode' | 'subject' | 'topic' | 'isStudying' | 'isPaused' | 'accumulatedMs' | 'lastResumeAt'
> &
  Partial<
    Omit<
      LibraryOccupant,
      'userId' | 'deskIndex' | 'joinedAt' | 'lastHeartbeat' | 'isSelf' | 'isDemo'
    >
  >;

function sanitizeAvatarState(
  raw: Record<string, unknown>,
  now: number
): (RemoteAvatarState & { senderTs: number }) | null {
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
    // Always measure avatar freshness on the receiver's local clock so sender/receiver clock skew cannot evict active players.
    updatedAt: now,
    senderTs: Number.isFinite(Number(raw.ts)) ? Number(raw.ts) : now,
  };
}

function sanitizeDeskBroadcast(
  raw: Record<string, unknown>,
  rxNow: number
): {
  occupant: LibraryOccupant | null;
  standAvatar?: RemoteAvatarState;
  userId: string;
  deskIndex: number | null;
  sentAt: number;
  seq: number;
} | null {
  const userId = typeof raw.userId === 'string' ? raw.userId : '';
  if (!userId) return null;

  const sentAt = Number.isFinite(Number(raw.sentAt)) ? Number(raw.sentAt) : rxNow;
  const seq = Number.isFinite(Number(raw.seq)) ? Number(raw.seq) : 0;
  const deskRaw = raw.deskIndex;
  if (deskRaw === null || deskRaw === undefined) {
    let standAvatar: RemoteAvatarState | undefined;
    if (raw.standAvatar && typeof raw.standAvatar === 'object') {
      const parsedStand = sanitizeAvatarState(
        {
          ...(raw.standAvatar as Record<string, unknown>),
          userId,
          deskIndex: null,
          isMoving: false,
          ts: sentAt,
        },
        rxNow
      );
      if (parsedStand) {
        const { senderTs: _senderTs, ...avatarOnly } = parsedStand;
        standAvatar = avatarOnly;
      }
    }
    return { occupant: null, standAvatar, userId, deskIndex: null, sentAt, seq };
  }

  const deskIndex = Number(deskRaw);
  if (!Number.isInteger(deskIndex) || deskIndex < 0 || deskIndex >= MAX_LIBRARY_DESKS) {
    return null;
  }

  const shareDisplayName = raw.shareDisplayName !== false;
  const shareProfileDetails = Boolean(raw.shareProfileDetails);
  const shareLiveStatus = Boolean(raw.shareLiveStatus);
  const shareStudyTimer = raw.shareStudyTimer !== false;
  const shareWeeklyStats = Boolean(raw.shareWeeklyStats ?? raw.shareStudyStats);
  const shareMonthlyStats = Boolean(raw.shareMonthlyStats ?? raw.shareStudyStats);
  const shareAnyStats = Boolean(raw.shareStudyStats || shareWeeklyStats || shareMonthlyStats);

  const accumulatedMs = Number.isFinite(Number(raw.accumulatedMs))
    ? Math.max(0, Number(raw.accumulatedMs))
    : 0;
  const elapsedMs = Number.isFinite(Number(raw.elapsedMs))
    ? Math.max(0, Number(raw.elapsedMs))
    : accumulatedMs;
  const isRunningTimer = Boolean(raw.isRunningTimer) && shareStudyTimer;

  // Anchor running timers to receiver clock using elapsedMs at transmission so remote timers match regardless of device clock skew.
  const baseAccumulatedMs = shareStudyTimer
    ? isRunningTimer
      ? accumulatedMs
      : elapsedMs
    : 0;
  const localResumeAt =
    shareStudyTimer && isRunningTimer
      ? rxNow - Math.max(0, elapsedMs - accumulatedMs)
      : null;

  return {
    userId,
    deskIndex,
    sentAt,
    seq,
    occupant: {
      userId,
      displayName: shareDisplayName ? String(raw.displayName || 'Student').slice(0, 48) : 'Anonymous Student',
      avatarColor: shareDisplayName ? sanitizeColor(raw.avatarColor) : '#64748b',
      avatarAppearance: shareDisplayName
        ? sanitizeCharacterAppearance(raw.avatarAppearance)
        : { ...DEFAULT_CHARACTER_APPEARANCE },
      deskIndex,
      studyMode: sanitizeStudyMode(raw.studyMode),
      subject: String(raw.subject || '').slice(0, 120),
      topic: String(raw.topic || '').slice(0, 160),
      className: shareProfileDetails ? String(raw.className || '').slice(0, 80) : '',
      academicYear: shareProfileDetails ? String(raw.academicYear || '').slice(0, 40) : '',
      institutionName: shareProfileDetails ? String(raw.institutionName || '').slice(0, 120) : '',
      courseName: shareProfileDetails ? String(raw.courseName || '').slice(0, 120) : '',
      profileBio: shareProfileDetails ? String(raw.profileBio || '').slice(0, 240) : '',
      shareDisplayName,
      shareProfileDetails,
      shareLiveStatus,
      shareStudyTimer,
      shareStudyStats: shareAnyStats,
      shareWeeklyStats,
      shareMonthlyStats,
      shareSubjectBreakdown: shareAnyStats && Boolean(raw.shareSubjectBreakdown),
      shareTopicBreakdown: shareAnyStats && Boolean(raw.shareTopicBreakdown ?? raw.shareSubjectBreakdown),
      isStudying: shareLiveStatus && Boolean(raw.isStudying),
      isPaused: shareLiveStatus && Boolean(raw.isPaused),
      accumulatedMs: baseAccumulatedMs,
      lastResumeAt: localResumeAt,
      joinedAt: rxNow,
      lastHeartbeat: rxNow,
      isSelf: false,
      isDemo: false,
    },
  };
}

export class LibraryPresenceClient {
  private channel: RealtimeChannel | null = null;
  private dbChannel: RealtimeChannel | null = null;
  private heartbeatTimer: number | null = null;
  private keepaliveTimer: number | null = null;
  private refreshTimer: number | null = null;
  private pruneTimer: number | null = null;
  private currentPayload: Omit<LibraryOccupant, 'isSelf' | 'isDemo'> | null = null;
  private activeUserId: string | null = null;
  private onUpdate: ((occupants: LibraryOccupant[]) => void) | null = null;
  private onAvatarsUpdate: ((avatars: RemoteAvatarState[]) => void) | null = null;
  private onStatusChange: ((status: 'connected' | 'disconnected' | 'error') => void) | null = null;
  private onLeaseLost: (() => void) | null = null;

  private isSubscribed = false;
  private hasTrackedPresence = false;
  private lastMoveBroadcastAt = 0;
  private lastSyncReplyByRequester = new Map<string, number>();
  private broadcastSeq = 0;
  private lastPresenceState: Omit<AvatarBroadcastPayload, 'ts'> | null = null;
  private remoteAvatars = new Map<string, RemoteAvatarState>();
  private remoteAvatarMoveTs = new Map<string, number>();
  private remoteAvatarDeskTs = new Map<string, number>();
  private remotePresenceIds = new Set<string>();
  private dbOccupants = new Map<string, LibraryOccupant>();
  private liveDeskOverrides = new Map<
    string,
    { occupant: LibraryOccupant | null; sentAt: number; seq: number; receivedAt: number }
  >();
  private activeReservePromise: Promise<void> | null = null;
  private leaseRenewalPromise: Promise<boolean> | null = null;
  private pendingLeaseSync = false;
  private isLeavingDesk = false;
  private fetchSeq = 0;
  private lastOccupants: LibraryOccupant[] = [];
  private skewedResumeAnchors = new Map<string, { rawResumeAt: number; effectiveResumeAt: number }>();

  hasActiveReservation(): boolean {
    return this.currentPayload !== null;
  }

  private isNewerDeskSignal(userId: string, sentAt: number, seq: number): boolean {
    const existing = this.liveDeskOverrides.get(userId);
    if (!existing) return true;
    if (sentAt !== existing.sentAt) return sentAt > existing.sentAt;
    return seq >= existing.seq;
  }

  private buildMergedOccupants(now = Date.now()): LibraryOccupant[] {
    const merged = new Map<string, LibraryOccupant>(this.dbOccupants);
    const overriddenDesks = new Set<number>();

    for (const [uid, override] of Array.from(this.liveDeskOverrides.entries())) {
      if (uid === this.activeUserId) {
        this.liveDeskOverrides.delete(uid);
        continue;
      }

      const hasDbRow = this.dbOccupants.has(uid);
      const isOnlineInPresence = this.remotePresenceIds.has(uid) || this.remoteAvatars.has(uid);
      const ageMs = now - override.receivedAt;

      if (override.occupant === null) {
        if (!hasDbRow && ageMs > 4_000) {
          this.liveDeskOverrides.delete(uid);
          continue;
        }
        if (ageMs > STALE_OVERRIDE_MS && !isOnlineInPresence) {
          this.liveDeskOverrides.delete(uid);
          continue;
        }
        merged.delete(uid);
        continue;
      }

      const dbRow = this.dbOccupants.get(uid);
      if (!hasDbRow && ageMs > STALE_OVERRIDE_MS && !isOnlineInPresence) {
        this.liveDeskOverrides.delete(uid);
        continue;
      }
      if (dbRow && dbRow.deskIndex !== override.occupant.deskIndex && ageMs > 15_000) {
        // Long-expired broadcast override should yield to authoritative DB seat if they differ.
        this.liveDeskOverrides.delete(uid);
        continue;
      }

      overriddenDesks.add(override.occupant.deskIndex);
      merged.set(uid, override.occupant);
    }

    // Remove any stale DB-only occupant colliding on a desk just claimed by a live broadcast.
    for (const [uid, occ] of Array.from(merged.entries())) {
      if (
        uid !== this.activeUserId &&
        !this.liveDeskOverrides.has(uid) &&
        overriddenDesks.has(occ.deskIndex)
      ) {
        merged.delete(uid);
      }
    }

    const result = Array.from(merged.values());
    this.lastOccupants = result;
    return result;
  }

  private emitMergedOccupants(): LibraryOccupant[] {
    const occupants = this.buildMergedOccupants();
    this.onUpdate?.(occupants);
    return occupants;
  }

  private canBroadcast(): boolean {
    if (!this.channel || !this.activeUserId) return false;
    return this.isSubscribed || typeof navigator === 'undefined' || navigator.onLine !== false;
  }

  private clearRemoteAvatar(uid: string): boolean {
    this.remoteAvatarMoveTs.delete(uid);
    this.remoteAvatarDeskTs.delete(uid);
    return this.remoteAvatars.delete(uid);
  }

  private broadcastDeskState(
    deskIndex: number | null,
    payloadOverride?: Omit<LibraryOccupant, 'isSelf' | 'isDemo'>,
    standAvatar?: StandAvatarSnapshot
  ): void {
    if (!this.canBroadcast() || !this.channel || !this.activeUserId) return;
    const txNow = Date.now();
    this.broadcastSeq += 1;
    const seq = this.broadcastSeq;

    if (deskIndex === null || !payloadOverride) {
      void this.channel.send({
        type: 'broadcast',
        event: 'desk_state',
        payload: {
          userId: this.activeUserId,
          deskIndex: null,
          sentAt: txNow,
          seq,
          ...(standAvatar ? { standAvatar } : {}),
        } satisfies Partial<DeskBroadcastPayload> & { userId: string; deskIndex: null; sentAt: number; seq: number },
      });
      return;
    }

    const shareName = payloadOverride.shareDisplayName;
    const shareDetails = payloadOverride.shareProfileDetails;
    const shareLive = payloadOverride.shareLiveStatus;
    const shareTimer = payloadOverride.shareStudyTimer;
    const isRunningTimer =
      shareTimer &&
      payloadOverride.lastResumeAt !== null &&
      (payloadOverride.isStudying || !shareLive);
    const elapsedMs = shareTimer ? computeOccupantDuration(payloadOverride, txNow) : 0;

    const payload: DeskBroadcastPayload = {
      userId: this.activeUserId,
      deskIndex,
      displayName: shareName ? payloadOverride.displayName : 'Anonymous Student',
      avatarColor: shareName ? payloadOverride.avatarColor : '#64748b',
      avatarAppearance: shareName
        ? payloadOverride.avatarAppearance
        : { ...DEFAULT_CHARACTER_APPEARANCE },
      studyMode: payloadOverride.studyMode,
      subject: payloadOverride.subject,
      topic: payloadOverride.topic,
      className: shareDetails ? payloadOverride.className : '',
      academicYear: shareDetails ? payloadOverride.academicYear : '',
      institutionName: shareDetails ? payloadOverride.institutionName : '',
      courseName: shareDetails ? payloadOverride.courseName : '',
      profileBio: shareDetails ? payloadOverride.profileBio : '',
      shareDisplayName: shareName,
      shareProfileDetails: shareDetails,
      shareLiveStatus: shareLive,
      shareStudyTimer: shareTimer,
      shareStudyStats: payloadOverride.shareStudyStats,
      shareWeeklyStats: payloadOverride.shareWeeklyStats,
      shareMonthlyStats: payloadOverride.shareMonthlyStats,
      shareSubjectBreakdown: payloadOverride.shareSubjectBreakdown,
      shareTopicBreakdown: payloadOverride.shareTopicBreakdown,
      isStudying: shareLive && payloadOverride.isStudying,
      isPaused: shareLive && payloadOverride.isPaused,
      accumulatedMs: shareTimer ? payloadOverride.accumulatedMs : 0,
      elapsedMs,
      isRunningTimer,
      sentAt: txNow,
      seq,
    };

    void this.channel.send({
      type: 'broadcast',
      event: 'desk_state',
      payload,
    });
  }

  private respondToRoomSyncRequest(requesterId?: string): void {
    if (!this.channel || !this.isSubscribed || !this.activeUserId) return;
    const now = Date.now();
    const key = requesterId || '*';
    const lastReply = this.lastSyncReplyByRequester.get(key) ?? 0;
    if (now - lastReply < SYNC_REPLY_THROTTLE_MS) return;
    this.lastSyncReplyByRequester.set(key, now);

    if (this.currentPayload) {
      this.broadcastDeskState(this.currentPayload.deskIndex, this.currentPayload);
    }
    if (this.lastPresenceState) {
      const presenceSnapshot = { ...this.lastPresenceState, ts: now };
      void this.channel.track(presenceSnapshot);
      void this.channel.send({
        type: 'broadcast',
        event: 'avatar_move',
        payload: presenceSnapshot,
      });
    }
  }

  async fetchActiveDesks(): Promise<LibraryOccupant[]> {
    if (!supabase || !this.activeUserId) return [];
    const requestUserId = this.activeUserId;
    const seq = ++this.fetchSeq;
    const fetchStartedAt = Date.now();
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

    const prevDbOccupants = this.dbOccupants;
    this.dbOccupants = new Map(occupants.map((occ) => [occ.userId, occ]));

    let releasedAvatarChanged = false;
    for (const [uid, prevOcc] of prevDbOccupants.entries()) {
      if (uid === requestUserId || this.dbOccupants.has(uid)) continue;
      if (!this.remotePresenceIds.has(uid)) continue;
      const override = this.liveDeskOverrides.get(uid);
      if (override && override.occupant !== null) continue;
      const existingAvatar = this.remoteAvatars.get(uid);
      const prevDeskTs = this.remoteAvatarDeskTs.get(uid) ?? -1;
      if (existingAvatar && existingAvatar.deskIndex === prevOcc.deskIndex && prevDeskTs < fetchStartedAt) {
        this.remoteAvatars.set(uid, {
          ...existingAvatar,
          deskIndex: null,
          isStudying: false,
          isPaused: false,
          updatedAt: fetchNow,
        });
        releasedAvatarChanged = true;
      }
    }

    const mergedOccupants = this.buildMergedOccupants(fetchNow);
    const ownRow = occupants.find((occ) => occ.isSelf);
    if (ownRow && !this.currentPayload && !this.isLeavingDesk) {
      // Hydrate local reservation state when returning/reloading into an already-occupied seat
      // so subsequent timer start/pause updates and heartbeat renewals sync normally.
      const { isSelf: _isSelf, isDemo: _isDemo, ...hydrated } = ownRow;
      this.currentPayload = hydrated;
    }
    if (
      this.currentPayload &&
      !ownRow &&
      !this.leaseRenewalPromise &&
      !this.activeReservePromise &&
      !this.isLeavingDesk
    ) {
      // Background tab throttling or an expired lease should attempt transparent
      // renewal/reacquisition rather than treating the seat as lost.
      void this.renewCurrentLease();
    }
    if (releasedAvatarChanged) this.emitAvatars();
    this.onUpdate?.(mergedOccupants);
    return mergedOccupants;
  }

  private emitAvatars(): void {
    this.onAvatarsUpdate?.(Array.from(this.remoteAvatars.values()));
  }

  private pruneStaleAvatars(now = Date.now()): void {
    let avatarsChanged = false;
    for (const [uid, avatar] of this.remoteAvatars.entries()) {
      if (now - avatar.updatedAt > STALE_AVATAR_MS) {
        if (this.clearRemoteAvatar(uid)) avatarsChanged = true;
      }
    }
    if (avatarsChanged) this.emitAvatars();

    const prevOverrideCount = this.liveDeskOverrides.size;
    if (prevOverrideCount > 0) {
      const prevMerged = this.lastOccupants;
      const nextMerged = this.buildMergedOccupants(now);
      if (
        this.liveDeskOverrides.size !== prevOverrideCount ||
        nextMerged.length !== prevMerged.length
      ) {
        this.onUpdate?.(nextMerged);
      }
    }
  }

  private syncAvatarsFromPresence(): void {
    if (!this.channel || !this.activeUserId) return;
    const state = this.channel.presenceState<Record<string, unknown>>();
    const now = Date.now();
    const seenIds = new Set<string>();
    const previousPresenceIds = this.remotePresenceIds;
    let occupantsChanged = false;

    for (const key of Object.keys(state)) {
      const entries = state[key];
      if (!Array.isArray(entries) || entries.length === 0) continue;
      const latest = entries[entries.length - 1];
      const parsedWithTs = sanitizeAvatarState(latest, now);
      if (!parsedWithTs || parsedWithTs.userId === this.activeUserId) continue;
      const { senderTs, ...parsed } = parsedWithTs;
      seenIds.add(parsed.userId);
      const existing = this.remoteAvatars.get(parsed.userId);
      const prevMoveTs = this.remoteAvatarMoveTs.get(parsed.userId);
      const prevDeskTs = this.remoteAvatarDeskTs.get(parsed.userId);
      const keepFresherMove = existing !== undefined && prevMoveTs !== undefined && prevMoveTs > senderTs;
      const keepFresherDesk = existing !== undefined && prevDeskTs !== undefined && prevDeskTs > senderTs;

      if (!keepFresherMove) this.remoteAvatarMoveTs.set(parsed.userId, senderTs);
      if (!keepFresherDesk) this.remoteAvatarDeskTs.set(parsed.userId, senderTs);

      if (existing) {
        this.remoteAvatars.set(parsed.userId, {
          userId: parsed.userId,
          displayName: keepFresherDesk ? existing.displayName : parsed.displayName,
          avatarColor: keepFresherDesk ? existing.avatarColor : parsed.avatarColor,
          avatarAppearance: keepFresherDesk ? existing.avatarAppearance : parsed.avatarAppearance,
          x: keepFresherMove ? existing.x : parsed.x,
          z: keepFresherMove ? existing.z : parsed.z,
          rotationY: keepFresherMove ? existing.rotationY : parsed.rotationY,
          isMoving: keepFresherMove ? existing.isMoving : parsed.isMoving,
          deskIndex: keepFresherDesk ? existing.deskIndex : parsed.deskIndex,
          studyMode: keepFresherDesk ? existing.studyMode : parsed.studyMode,
          isStudying: keepFresherDesk ? existing.isStudying : parsed.isStudying,
          isPaused: keepFresherDesk ? existing.isPaused : parsed.isPaused,
          updatedAt: now,
        });
      } else {
        this.remoteAvatars.set(parsed.userId, parsed);
      }

      if (!keepFresherDesk && parsed.deskIndex === null && parsed.isMoving) {
        const override = this.liveDeskOverrides.get(parsed.userId);
        const shouldClearSeat =
          (!override || senderTs > override.sentAt) &&
          (this.dbOccupants.has(parsed.userId) || (override !== undefined && override.occupant !== null));
        if (shouldClearSeat) {
          this.liveDeskOverrides.set(parsed.userId, {
            occupant: null,
            sentAt: senderTs,
            seq: 0,
            receivedAt: now,
          });
          occupantsChanged = true;
        }
      }
    }

    for (const uid of Array.from(this.remoteAvatars.keys())) {
      if (!seenIds.has(uid)) {
        const avatar = this.remoteAvatars.get(uid);
        const droppedFromPresence = previousPresenceIds.has(uid);
        if (droppedFromPresence && (!avatar || now - avatar.updatedAt > 1_500)) {
          this.clearRemoteAvatar(uid);
        }
      }
    }
    this.remotePresenceIds = seenIds;

    this.emitAvatars();
    if (occupantsChanged) this.emitMergedOccupants();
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
    this.remoteAvatarMoveTs.clear();
    this.remoteAvatarDeskTs.clear();
    this.remotePresenceIds.clear();
    this.dbOccupants.clear();
    this.liveDeskOverrides.clear();
    this.skewedResumeAnchors.clear();
    this.lastOccupants = [];
    this.fetchSeq = 0;
    this.broadcastSeq = 0;
    this.lastSyncReplyByRequester.clear();
    this.activeReservePromise = null;
    this.pendingLeaseSync = false;
    this.isLeavingDesk = false;
    this.isSubscribed = false;
    this.hasTrackedPresence = false;

    const channel = supabase.channel('studyhub-library-room-v1', {
      config: {
        private: false,
        presence: { key: userId },
        broadcast: { self: false },
      },
    });
    this.channel = channel;

    const dbChannel = supabase.channel('studyhub-library-desks-db-v1');
    this.dbChannel = dbChannel;
    dbChannel
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'library_desks' },
        () => {
          void this.fetchActiveDesks();
        }
      )
      .subscribe();

    let hasSubscribedOnce = false;
    channel
      .on('presence', { event: 'sync' }, () => {
        this.syncAvatarsFromPresence();
      })
      .on('presence', { event: 'leave' }, ({ key, currentPresences, leftPresences }) => {
        if (!Array.isArray(leftPresences)) return;
        // Phoenix Presence emits `leave` for the old phx_ref on every `track()` state update;
        // only remove the avatar when no active presences remain for that user.
        if (Array.isArray(currentPresences) && currentPresences.length > 0) return;
        let changed = false;
        for (const left of leftPresences) {
          const uid =
            typeof left?.userId === 'string'
              ? left.userId
              : typeof key === 'string' && key && leftPresences.length === 1
              ? key
              : null;
          if (!uid) continue;
          this.remotePresenceIds.delete(uid);
          if (this.clearRemoteAvatar(uid)) changed = true;
        }
        if (changed) this.emitAvatars();
      })
      .on('broadcast', { event: 'avatar_move' }, ({ payload }) => {
        if (!payload || typeof payload !== 'object' || !this.activeUserId) return;
        const rxNow = Date.now();
        const parsedWithTs = sanitizeAvatarState(payload as Record<string, unknown>, rxNow);
        if (!parsedWithTs || parsedWithTs.userId === this.activeUserId) return;
        const { senderTs, ...parsed } = parsedWithTs;
        const prevMoveTs = this.remoteAvatarMoveTs.get(parsed.userId);
        if (prevMoveTs !== undefined && prevMoveTs > senderTs) return;

        this.remoteAvatarMoveTs.set(parsed.userId, senderTs);
        const existing = this.remoteAvatars.get(parsed.userId);
        const prevDeskTs = this.remoteAvatarDeskTs.get(parsed.userId);
        const keepFresherDesk = existing !== undefined && prevDeskTs !== undefined && prevDeskTs > senderTs;
        if (keepFresherDesk && existing) {
          this.remoteAvatars.set(parsed.userId, {
            ...existing,
            x: parsed.x,
            z: parsed.z,
            rotationY: parsed.rotationY,
            isMoving: parsed.isMoving,
            updatedAt: rxNow,
          });
        } else {
          this.remoteAvatarDeskTs.set(parsed.userId, senderTs);
          this.remoteAvatars.set(parsed.userId, parsed);
        }
        this.emitAvatars();

        if (!keepFresherDesk && parsed.deskIndex === null) {
          const override = this.liveDeskOverrides.get(parsed.userId);
          const shouldClearSeat =
            (!override || senderTs > override.sentAt) &&
            (this.dbOccupants.has(parsed.userId) || (override !== undefined && override.occupant !== null));
          if (shouldClearSeat) {
            this.liveDeskOverrides.set(parsed.userId, {
              occupant: null,
              sentAt: senderTs,
              seq: 0,
              receivedAt: rxNow,
            });
            this.emitMergedOccupants();
          }
        }
      })
      .on('broadcast', { event: 'desk_state' }, ({ payload }) => {
        if (!payload || typeof payload !== 'object' || !this.activeUserId) return;
        const rxNow = Date.now();
        const parsed = sanitizeDeskBroadcast(payload as Record<string, unknown>, rxNow);
        if (!parsed || parsed.userId === this.activeUserId) return;
        if (!this.isNewerDeskSignal(parsed.userId, parsed.sentAt, parsed.seq)) return;

        this.liveDeskOverrides.set(parsed.userId, {
          occupant: parsed.occupant,
          sentAt: parsed.sentAt,
          seq: parsed.seq,
          receivedAt: rxNow,
        });

        const existingAvatar = this.remoteAvatars.get(parsed.userId);
        const prevDeskTs = this.remoteAvatarDeskTs.get(parsed.userId) ?? -1;
        if (parsed.sentAt >= prevDeskTs) {
          this.remoteAvatarDeskTs.set(parsed.userId, parsed.sentAt);
          if (parsed.occupant && existingAvatar) {
            this.remoteAvatars.set(parsed.userId, {
              ...existingAvatar,
              displayName: parsed.occupant.displayName,
              avatarColor: parsed.occupant.avatarColor,
              avatarAppearance: parsed.occupant.avatarAppearance,
              deskIndex: parsed.occupant.deskIndex,
              studyMode: parsed.occupant.studyMode,
              isStudying: parsed.occupant.isStudying,
              isPaused: parsed.occupant.isPaused,
              updatedAt: rxNow,
            });
            this.emitAvatars();
          } else if (parsed.occupant === null && parsed.standAvatar) {
            const prevMoveTs = this.remoteAvatarMoveTs.get(parsed.userId) ?? -1;
            const useStandCoords = !existingAvatar || parsed.sentAt >= prevMoveTs;
            this.remoteAvatars.set(parsed.userId, {
              ...parsed.standAvatar,
              x: useStandCoords ? parsed.standAvatar.x : existingAvatar.x,
              z: useStandCoords ? parsed.standAvatar.z : existingAvatar.z,
              rotationY: useStandCoords ? parsed.standAvatar.rotationY : existingAvatar.rotationY,
              isMoving: useStandCoords ? false : existingAvatar.isMoving,
              deskIndex: null,
              updatedAt: rxNow,
            });
            this.emitAvatars();
          } else if (parsed.occupant === null && existingAvatar) {
            this.remoteAvatars.set(parsed.userId, {
              ...existingAvatar,
              deskIndex: null,
              isStudying: false,
              isPaused: false,
              updatedAt: rxNow,
            });
            this.emitAvatars();
          }
        }

        this.emitMergedOccupants();
      })
      .on('broadcast', { event: 'room_sync_request' }, ({ payload }) => {
        if (!payload || typeof payload !== 'object' || !this.activeUserId) return;
        const requesterId = (payload as Record<string, unknown>).requesterId;
        if (requesterId === this.activeUserId) return;
        this.respondToRoomSyncRequest(typeof requesterId === 'string' ? requesterId : undefined);
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          this.isSubscribed = true;
          this.hasTrackedPresence = false;
          this.onStatusChange?.('connected');
          if (this.currentPayload) {
            this.broadcastDeskState(this.currentPayload.deskIndex, this.currentPayload);
            void this.renewCurrentLease();
          } else if (hasSubscribedOnce) {
            void this.fetchActiveDesks();
          }
          hasSubscribedOnce = true;
          if (this.lastPresenceState) {
            const snapshot = { ...this.lastPresenceState, ts: Date.now() };
            this.hasTrackedPresence = true;
            void channel.track(snapshot);
            void channel.send({
              type: 'broadcast',
              event: 'avatar_move',
              payload: snapshot,
            });
          }
          void channel.send({
            type: 'broadcast',
            event: 'room_sync_request',
            payload: { requesterId: userId, ts: Date.now() },
          });
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          this.isSubscribed = false;
          this.hasTrackedPresence = false;
          this.onStatusChange?.('error');
        } else if (status === 'CLOSED') {
          this.isSubscribed = false;
          this.hasTrackedPresence = false;
          this.onStatusChange?.('disconnected');
        }
      });

    void this.fetchActiveDesks();

    this.heartbeatTimer = window.setInterval(() => {
      if (this.currentPayload) void this.renewCurrentLease();
    }, LEASE_HEARTBEAT_MS);

    this.keepaliveTimer = window.setInterval(() => {
      if (!this.isSubscribed || !this.channel) return;
      const now = Date.now();
      if (this.lastPresenceState) {
        const snapshot = { ...this.lastPresenceState, ts: now };
        this.hasTrackedPresence = true;
        void this.channel.track(snapshot);
        void this.channel.send({
          type: 'broadcast',
          event: 'avatar_move',
          payload: snapshot,
        });
      }
      if (this.currentPayload) {
        this.broadcastDeskState(this.currentPayload.deskIndex, this.currentPayload);
      }
    }, PRESENCE_KEEPALIVE_MS);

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
      if (this.keepaliveTimer !== null) window.clearInterval(this.keepaliveTimer);
      if (this.refreshTimer !== null) window.clearInterval(this.refreshTimer);
      if (this.pruneTimer !== null) window.clearInterval(this.pruneTimer);
      this.heartbeatTimer = null;
      this.keepaliveTimer = null;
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
      if (this.dbChannel && supabase) void supabase.removeChannel(this.dbChannel);
      this.channel = null;
      this.dbChannel = null;
      this.isSubscribed = false;
      this.hasTrackedPresence = false;
      this.lastPresenceState = null;
      this.remoteAvatars.clear();
      this.remoteAvatarMoveTs.clear();
      this.remoteAvatarDeskTs.clear();
      this.remotePresenceIds.clear();
      this.dbOccupants.clear();
      this.liveDeskOverrides.clear();
      this.skewedResumeAnchors.clear();
      this.lastOccupants = [];
      this.lastSyncReplyByRequester.clear();
      this.activeReservePromise = null;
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

    if (!this.channel) return;

    const now = Date.now();
    const presenceChangedSignificantly =
      !prev ||
      prev.deskIndex !== state.deskIndex ||
      prev.studyMode !== state.studyMode ||
      prev.isStudying !== state.isStudying ||
      prev.isPaused !== state.isPaused ||
      prev.displayName !== state.displayName ||
      prev.avatarColor !== state.avatarColor ||
      JSON.stringify(prev.avatarAppearance ?? null) !== JSON.stringify(state.avatarAppearance ?? null);
    const moveStateChanged = presenceChangedSignificantly || prev.isMoving !== state.isMoving;

    if (this.isSubscribed && (presenceChangedSignificantly || !this.hasTrackedPresence)) {
      this.hasTrackedPresence = true;
      void this.channel.track({ ...state, ts: now });
    }

    if (!this.isSubscribed && (!force || !this.canBroadcast())) return;
    if (!force && !moveStateChanged && now - this.lastMoveBroadcastAt < MOVE_THROTTLE_MS) {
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

    const requestUserId = this.activeUserId;
    const existingOccupant = this.buildMergedOccupants().find(
      (occ) => occ.deskIndex === payload.deskIndex && occ.userId !== payload.userId
    );
    if (existingOccupant) {
      return { acquired: false, error: `Desk ${payload.deskIndex + 1} is already occupied.` };
    }

    this.isLeavingDesk = false;
    this.pendingLeaseSync = false;

    const previousPayload = this.currentPayload;
    const previousPresenceState = this.lastPresenceState;
    const optimisticNow = Date.now();
    this.currentPayload = { ...payload, lastHeartbeat: optimisticNow };
    if (this.lastPresenceState) {
      this.lastPresenceState = {
        ...this.lastPresenceState,
        displayName: payload.displayName,
        avatarColor: payload.avatarColor,
        avatarAppearance: payload.avatarAppearance,
        deskIndex: payload.deskIndex,
        studyMode: payload.studyMode,
        isStudying: payload.isStudying,
        isPaused: payload.isPaused,
        isMoving: false,
      };
      if (this.channel && this.isSubscribed) {
        this.hasTrackedPresence = true;
        void this.channel.track({ ...this.lastPresenceState, ts: optimisticNow });
      }
    }
    this.broadcastDeskState(payload.deskIndex, this.currentPayload);

    let resolveReserve!: () => void;
    const reserveBarrier = new Promise<void>((resolve) => {
      resolveReserve = resolve;
    });
    this.activeReservePromise = reserveBarrier;

    const rollbackOptimisticSeat = () => {
      if (
        this.activeUserId !== requestUserId ||
        this.isLeavingDesk ||
        this.currentPayload?.deskIndex !== payload.deskIndex
      ) {
        return;
      }
      this.currentPayload = previousPayload;
      if (previousPresenceState) {
        this.lastPresenceState = previousPresenceState;
        if (this.channel && this.isSubscribed) {
          this.hasTrackedPresence = true;
          void this.channel.track({ ...previousPresenceState, ts: Date.now() });
        }
      }
      this.broadcastDeskState(previousPayload ? previousPayload.deskIndex : null, previousPayload ?? undefined);
    };

    try {
      const { data, error } = await supabase.rpc('reserve_library_desk', {
        p_expected_user_id: requestUserId,
        p_desk_index: payload.deskIndex,
        p_study_mode: payload.studyMode,
        p_subject: payload.subject,
        p_topic: payload.topic,
        p_is_studying: payload.isStudying,
        p_is_paused: payload.isPaused,
        p_accumulated_ms: payload.accumulatedMs,
        p_last_resume_at: payload.lastResumeAt,
      });
      if (error) {
        rollbackOptimisticSeat();
        return { acquired: false, error: error.message };
      }

      const result = Array.isArray(data) ? data[0] : data;
      if (result?.acquired !== true) {
        rollbackOptimisticSeat();
        // Refresh in the background; don't make the UI wait for a second network round trip.
        void this.fetchActiveDesks();
        return { acquired: false, error: `Desk ${payload.deskIndex + 1} is already occupied.` };
      }

      if (
        this.activeUserId !== requestUserId ||
        this.isLeavingDesk ||
        !this.currentPayload ||
        this.currentPayload.deskIndex !== payload.deskIndex
      ) {
        if (this.activeUserId === requestUserId) {
          void supabase.rpc('release_library_desk', {
            p_expected_user_id: requestUserId,
            p_desk_index: payload.deskIndex,
          });
        }
        return { acquired: false, error: 'Desk reservation was cancelled.' };
      }

      this.currentPayload = { ...this.currentPayload, lastHeartbeat: Date.now() };
      // Reconciliation runs in the background while peers already see the live desk_state broadcast.
      void this.fetchActiveDesks();
      return { acquired: true };
    } catch (err) {
      rollbackOptimisticSeat();
      throw err;
    } finally {
      if (this.activeReservePromise === reserveBarrier) {
        this.activeReservePromise = null;
      }
      resolveReserve();
    }
  }

  async syncCurrentSessionState(updates: DeskStateUpdates): Promise<boolean> {
    if (!this.currentPayload) return false;
    this.currentPayload = { ...this.currentPayload, ...updates, lastHeartbeat: Date.now() };
    this.broadcastDeskState(this.currentPayload.deskIndex, this.currentPayload);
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
      this.broadcastDeskState(this.currentPayload.deskIndex, this.currentPayload);
      await this.renewCurrentLease(true);
    } else {
      await this.fetchActiveDesks();
    }
    if (this.channel && this.isSubscribed) {
      if (this.lastPresenceState) {
        const snapshot = { ...this.lastPresenceState, ts: Date.now() };
        void this.channel.track(snapshot);
        if (!this.currentPayload) {
          void this.channel.send({
            type: 'broadcast',
            event: 'avatar_move',
            payload: snapshot,
          });
        }
      }
      void this.channel.send({
        type: 'broadcast',
        event: 'room_sync_request',
        payload: { requesterId: this.activeUserId, ts: Date.now() },
      });
    }
  }

  private renewCurrentLease(forceFollowUp = false): Promise<boolean> {
    // Heartbeats, tab focus, and online events can happen together. Serialize lease
    // requests so an older response cannot undo a newer seat state.
    if (this.leaseRenewalPromise) {
      if (forceFollowUp) {
        this.pendingLeaseSync = true;
      }
      return this.leaseRenewalPromise;
    }
    const operation = this.performLeaseRenewal();
    this.leaseRenewalPromise = operation.finally(() => {
      this.leaseRenewalPromise = null;
    });
    return this.leaseRenewalPromise;
  }

  private async performLeaseRenewal(): Promise<boolean> {
    while (true) {
      if (this.activeReservePromise) {
        await this.activeReservePromise;
      }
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
      this.broadcastDeskState(null);
      this.onLeaseLost?.();
      await this.fetchActiveDesks();
      return false;
    }
  }

  async leaveDesk(
    fallbackDeskIndex?: number,
    standAvatar?: StandAvatarSnapshot
  ): Promise<boolean> {
    // After a page refresh currentPayload may not be hydrated yet, so accept the
    // selected desk from the UI as a safe fallback for releasing this user's seat.
    const previousPayload = this.currentPayload;
    const previousPresenceState = this.lastPresenceState;
    const deskIndex = previousPayload?.deskIndex ?? fallbackDeskIndex ?? null;
    this.isLeavingDesk = true;
    this.pendingLeaseSync = false;
    this.currentPayload = null;
    if (deskIndex !== null || previousPayload) {
      this.broadcastDeskState(null, undefined, standAvatar);
    }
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
        if (previousPresenceState) {
          this.lastPresenceState = previousPresenceState;
          if (this.channel && this.isSubscribed) {
            this.hasTrackedPresence = true;
            void this.channel.track({ ...previousPresenceState, ts: Date.now() });
          }
        }
        if (previousPayload) {
          this.broadcastDeskState(previousPayload.deskIndex, previousPayload);
        }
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
