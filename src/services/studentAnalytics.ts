import { isSupabaseConfigured, supabase } from '../lib/supabase';

export interface StudyBreakdownRow {
  name: string;
  totalMs: number;
}

export interface TopicBreakdownRow {
  subject: string;
  topic: string;
  totalMs: number;
}

export interface PeriodStudyAnalytics {
  totalMs: number;
  sessionCount: number;
  subjects: StudyBreakdownRow[];
  topics: TopicBreakdownRow[];
}

export interface PublicStudyAnalytics {
  allowed: boolean;
  weeklyAllowed: boolean;
  monthlyAllowed: boolean;
  subjectBreakdownAllowed: boolean;
  topicBreakdownAllowed: boolean;
  today: PeriodStudyAnalytics;
  week: PeriodStudyAnalytics;
  month: PeriodStudyAnalytics;
  previousMonth: PeriodStudyAnalytics;
  total: PeriodStudyAnalytics;
}

const emptyPeriod = (): PeriodStudyAnalytics => ({
  totalMs: 0,
  sessionCount: 0,
  subjects: [],
  topics: [],
});

function numberOrZero(value: unknown): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

function parsePeriod(value: unknown): PeriodStudyAnalytics {
  if (!value || typeof value !== 'object') return emptyPeriod();
  const row = value as Record<string, unknown>;
  const subjects = Array.isArray(row.subjects)
    ? row.subjects.slice(0, 40).map((entry) => {
        const item = entry as Record<string, unknown>;
        return {
          name: String(item.name || 'General Study').slice(0, 120),
          totalMs: numberOrZero(item.total_ms),
        };
      })
    : [];
  const topics = Array.isArray(row.topics)
    ? row.topics.slice(0, 80).map((entry) => {
        const item = entry as Record<string, unknown>;
        return {
          subject: String(item.subject || 'General Study').slice(0, 120),
          topic: String(item.topic || 'Unspecified topic').slice(0, 160),
          totalMs: numberOrZero(item.total_ms),
        };
      })
    : [];
  return {
    totalMs: numberOrZero(row.total_ms),
    sessionCount: Math.floor(numberOrZero(row.session_count)),
    subjects,
    topics,
  };
}

/**
 * Fetches only a privacy-gated aggregate from Supabase. Raw study_sessions are never
 * selected by another student's browser; the security-definer RPC checks consent and
 * returns pre-aggregated totals and (optionally) subject/topic totals in the local timezone.
 */
export async function fetchPublicStudyAnalytics(userId: string): Promise<PublicStudyAnalytics | null> {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Shared study analytics are not configured.');
  }

  let timezone = 'UTC';
  try {
    timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    timezone = 'UTC';
  }

  const { data, error } = await supabase.rpc('get_public_study_analytics', {
    p_target_user_id: userId,
    p_timezone: timezone,
  });
  if (error) throw new Error(error.message);
  if (!data || typeof data !== 'object') return null;

  const result = data as Record<string, unknown>;
  if (result.allowed !== true) return null;

  const weeklyAllowed = result.weekly_allowed === true || result.allowed === true;
  const monthlyAllowed = result.monthly_allowed === true || result.allowed === true;
  const subjectBreakdownAllowed =
    result.subject_breakdown_allowed === true || result.breakdown_allowed === true;
  const topicBreakdownAllowed =
    result.topic_breakdown_allowed === true || result.breakdown_allowed === true;

  return {
    allowed: true,
    weeklyAllowed,
    monthlyAllowed,
    subjectBreakdownAllowed,
    topicBreakdownAllowed,
    today: parsePeriod(result.today),
    week: parsePeriod(result.week),
    month: parsePeriod(result.month),
    previousMonth: parsePeriod(result.previous_month),
    total: parsePeriod(result.total),
  };
}
