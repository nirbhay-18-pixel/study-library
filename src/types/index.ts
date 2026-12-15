export type SessionStatus = 'active' | 'paused' | 'completed' | 'abandoned';
export type SyncStatus = 'synced' | 'pending' | 'conflict' | 'error';
export type StudyMode = 'book' | 'lecture';
export type TouchControlPreference = 'auto' | 'joystick' | 'dpad' | 'hidden';
import type { CharacterAppearance } from '../utils/characterAppearance';
export type { CharacterAppearance };

export interface StudySession {
  id: string;
  userId: string;
  subject: string;
  topic: string;
  startTime: number;
  endTime: number | null;
  lastPauseTime: number | null;
  resumeTimestamps: number[];
  pauseTimestamps: number[];
  /** Sum of closed active intervals only. The current open interval is calculated at read time. */
  totalActiveDuration: number;
  status: SessionStatus;
  syncStatus: SyncStatus;
  createdAt: number;
  updatedAt: number;
}

export interface UserPreferences {
  id: string;
  userId: string;
  displayName: string;
  avatarColor: string;
  avatarAppearance?: CharacterAppearance;
  reducedGraphics: boolean;
  disable3D: boolean;
  /** 1. Show my presence in the shared library */
  leaderboardOptIn: boolean;
  /** 2. Share my display name and avatar */
  shareDisplayName: boolean;
  /** 3. Share class, academic year, institution, course and bio */
  shareProfileDetails: boolean;
  /** 4. Share current study status (studying / paused / idle) */
  shareLiveStatus: boolean;
  /** 5. Share current live study timer duration */
  shareStudyTimer: boolean;
  /** Share current subject & topic on the library desk card */
  shareSubjectTopic: boolean;
  /** 6. Share weekly (today / last 7 days) study hours */
  shareWeeklyStats: boolean;
  /** 7. Share monthly (current / previous month / total) study hours */
  shareMonthlyStats: boolean;
  /** Legacy aggregate gate kept in sync with (shareWeeklyStats || shareMonthlyStats) */
  shareStudyStats: boolean;
  /** 8. Share subject-wise study time */
  shareSubjectBreakdown: boolean;
  /** 9. Share topic-wise study time */
  shareTopicBreakdown: boolean;
  className: string;
  academicYear: string;
  institutionName: string;
  courseName: string;
  profileBio: string;
  theme: 'light' | 'dark' | 'system';
  syncStatus?: SyncStatus;
  syncError?: string;
  createdAt: number;
  updatedAt: number;
}

export interface SyncQueueItem {
  id: string;
  sessionId: string;
  userId: string;
  action: 'create' | 'update' | 'delete';
  payload: StudySession;
  attempts: number;
  lastAttempt: number;
  lastError?: string;
  createdAt: number;
}

export interface DailyStats {
  date: string;
  totalDuration: number;
  sessionCount: number;
  subjects: Record<string, number>;
}
