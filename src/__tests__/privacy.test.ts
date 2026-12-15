import { describe, expect, it, beforeEach } from 'vitest';
import { db } from '../db/database';
import { useAuthStore } from '../stores/useAuthStore';
import { useStudyStore } from '../stores/useStudyStore';
import schemaSql from '../../supabase/schema.sql?raw';

describe('Privacy Defaults, Consent Hierarchy, and Schema Security', () => {
  beforeEach(async () => {
    await db.preferences.clear();
    await db.sessions.clear();
    await db.syncQueue.clear();
    await useStudyStore.getState().switchUser('guest-privacy-test');
    await useAuthStore.getState().initializeAuth();
  });

  it('makes library presence, display name, and live timer public by default while keeping analytics/details OFF', async () => {
    const profile = useAuthStore.getState().profile;
    expect(profile).not.toBeNull();
    expect(profile?.leaderboardOptIn).toBe(true);
    expect(profile?.shareDisplayName).toBe(true);
    expect(profile?.shareStudyTimer).toBe(true);
    expect(profile?.shareProfileDetails).toBe(false);
    expect(profile?.shareLiveStatus).toBe(false);
    expect(profile?.shareSubjectTopic).toBe(false);
    expect(profile?.shareWeeklyStats).toBe(false);
    expect(profile?.shareMonthlyStats).toBe(false);
    expect(profile?.shareStudyStats).toBe(false);
    expect(profile?.shareSubjectBreakdown).toBe(false);
    expect(profile?.shareTopicBreakdown).toBe(false);

    // Students can hide their public timer at any time
    await useAuthStore.getState().updateProfile({ shareStudyTimer: false });
    expect(useAuthStore.getState().profile?.shareStudyTimer).toBe(false);
  });

  it('supports opt-in and enforces opt-out redaction hierarchy for study breakdowns', async () => {
    const auth = useAuthStore.getState();

    // Turning on subject/topic breakdown without weekly/monthly stats must keep them OFF
    await auth.updateProfile({ shareSubjectBreakdown: true, shareTopicBreakdown: true });
    expect(useAuthStore.getState().profile?.shareSubjectBreakdown).toBe(false);
    expect(useAuthStore.getState().profile?.shareTopicBreakdown).toBe(false);

    // Enable weekly stats + breakdowns
    await auth.updateProfile({
      shareWeeklyStats: true,
      shareSubjectBreakdown: true,
      shareTopicBreakdown: true,
      academicYear: '2026-27',
    });
    expect(useAuthStore.getState().profile?.shareWeeklyStats).toBe(true);
    expect(useAuthStore.getState().profile?.shareStudyStats).toBe(true);
    expect(useAuthStore.getState().profile?.shareSubjectBreakdown).toBe(true);
    expect(useAuthStore.getState().profile?.shareTopicBreakdown).toBe(true);
    expect(useAuthStore.getState().profile?.academicYear).toBe('2026-27');

    // Disabling weekly & monthly stats must automatically redact subject & topic breakdown
    await auth.updateProfile({ shareWeeklyStats: false, shareMonthlyStats: false });
    expect(useAuthStore.getState().profile?.shareStudyStats).toBe(false);
    expect(useAuthStore.getState().profile?.shareSubjectBreakdown).toBe(false);
    expect(useAuthStore.getState().profile?.shareTopicBreakdown).toBe(false);
  });

  it('enforces RLS, search_path, and private session isolation in supabase/schema.sql', () => {
    const sql = schemaSql;
    expect(sql).toContain('alter table public.profiles enable row level security');
    expect(sql).toContain('alter table public.study_sessions enable row level security');
    expect(sql).toContain('alter table public.library_desks enable row level security');
    expect(sql).toContain('set search_path = public, pg_temp');
    expect(sql).toContain('revoke all on public.study_sessions from public, anon, authenticated');
    expect(sql).toContain('grant select on public.study_sessions to authenticated');
    expect(sql).toContain('using (auth.uid() = user_id)');
    expect(sql).toContain('share_weekly_stats');
    expect(sql).toContain('share_monthly_stats');
    expect(sql).toContain('share_topic_breakdown');
    expect(sql).toContain('share_display_name');
    expect(sql).toContain('share_study_timer');
    expect(sql).toContain('previous_month');
  });
});
