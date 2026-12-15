import { useEffect, useMemo, useState } from 'react';
import { BookOpen, Clock3, GraduationCap, Loader2, X } from 'lucide-react';
import type { LibraryOccupant } from '../services/libraryPresence';
import {
  fetchPublicStudyAnalytics,
  type PublicStudyAnalytics,
  type PeriodStudyAnalytics,
} from '../services/studentAnalytics';
import { computeOccupantDuration } from '../services/libraryPresence';
import { formatDurationHuman, formatTimerClock } from '../utils/timer';

interface StudentInsightsProps {
  occupant: LibraryOccupant | null;
  onClose: () => void;
}

type PeriodTab = 'today' | 'week' | 'month' | 'previousMonth' | 'total';

function BreakdownList({
  title,
  rows,
}: {
  title: string;
  rows: Array<{ label: string; totalMs: number }>;
}) {
  const max = Math.max(1, ...rows.map((row) => row.totalMs));
  if (!rows.length) return null;
  return (
    <section className="space-y-2">
      <h4 className="text-xs font-semibold uppercase tracking-wide text-gray-500 dark:text-gray-400">
        {title}
      </h4>
      {rows.slice(0, 8).map((row) => (
        <div key={row.label} className="space-y-1">
          <div className="flex justify-between gap-3 text-xs">
            <span className="min-w-0 truncate text-gray-700 dark:text-gray-200">{row.label}</span>
            <span className="shrink-0 font-mono text-gray-500 dark:text-gray-400">
              {formatDurationHuman(row.totalMs)}
            </span>
          </div>
          <div className="h-1.5 rounded-full bg-gray-100 dark:bg-gray-800 overflow-hidden">
            <div
              className="h-full rounded-full bg-emerald-500"
              style={{ width: `${Math.max(2, (row.totalMs / max) * 100)}%` }}
            />
          </div>
        </div>
      ))}
    </section>
  );
}

function PeriodSummary({
  period,
  label,
  showSubjects,
  showTopics,
}: {
  period: PeriodStudyAnalytics;
  label: string;
  showSubjects: boolean;
  showTopics: boolean;
}) {
  const topicRows = useMemo(
    () =>
      period.topics.map((row) => ({
        label: `${row.subject} — ${row.topic}`,
        totalMs: row.totalMs,
      })),
    [period.topics]
  );
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-xl bg-emerald-50 dark:bg-emerald-900/20 p-3">
          <p className="text-[11px] text-emerald-700 dark:text-emerald-300">Study time · {label}</p>
          <p className="mt-1 text-xl font-bold text-emerald-800 dark:text-emerald-200">
            {formatDurationHuman(period.totalMs)}
          </p>
        </div>
        <div className="rounded-xl bg-gray-50 dark:bg-gray-800 p-3">
          <p className="text-[11px] text-gray-500 dark:text-gray-400">Sessions</p>
          <p className="mt-1 text-xl font-bold text-gray-800 dark:text-gray-100">
            {period.sessionCount}
          </p>
        </div>
      </div>
      {period.totalMs <= 0 ? (
        <p className="text-xs text-gray-500 dark:text-gray-400">
          No study time was recorded in this period.
        </p>
      ) : null}
      {showSubjects && (
        <BreakdownList
          title="Subject-wise time"
          rows={period.subjects.map((row) => ({ label: row.name, totalMs: row.totalMs }))}
        />
      )}
      {showTopics && <BreakdownList title="Topic-wise time" rows={topicRows} />}
    </div>
  );
}

export default function StudentInsights({ occupant, onClose }: StudentInsightsProps) {
  const [period, setPeriod] = useState<PeriodTab>('week');
  const [analytics, setAnalytics] = useState<PublicStudyAnalytics | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!occupant) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [occupant?.userId]);

  const canFetchStats = Boolean(
    occupant &&
      !occupant.isDemo &&
      (occupant.shareStudyStats || occupant.shareWeeklyStats || occupant.shareMonthlyStats)
  );

  useEffect(() => {
    let cancelled = false;
    setAnalytics(null);
    setError(null);
    setLoading(false);
    if (!occupant || !canFetchStats) return;
    setPeriod(occupant.shareWeeklyStats ? 'week' : 'month');
    setLoading(true);
    void fetchPublicStudyAnalytics(occupant.userId)
      .then((value) => {
        if (!cancelled) setAnalytics(value);
      })
      .catch((reason: unknown) => {
        if (!cancelled) {
          setError(reason instanceof Error ? reason.message : 'Could not load shared study stats.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [
    occupant?.userId,
    occupant?.shareStudyStats,
    occupant?.shareWeeklyStats,
    occupant?.shareMonthlyStats,
    occupant?.shareSubjectBreakdown,
    occupant?.shareTopicBreakdown,
    occupant?.isDemo,
    canFetchStats,
  ]);

  if (!occupant) return null;

  const liveMs = computeOccupantDuration(occupant, nowMs);
  const liveClock = formatTimerClock(liveMs);
  const liveStatus = occupant.shareLiveStatus
    ? occupant.isStudying
      ? occupant.shareStudyTimer
        ? `Studying · ${liveClock}`
        : 'Studying now'
      : occupant.isPaused
      ? occupant.shareStudyTimer
        ? `Paused · ${liveClock}`
        : 'Paused'
      : 'Not currently studying'
    : occupant.shareStudyTimer
    ? `Timer · ${liveClock}`
    : 'Live status is private';

  const periodTabs: Array<{ id: PeriodTab; label: string; title: string; visible: boolean }> = [
    { id: 'today', label: 'Today', title: 'today', visible: Boolean(analytics?.weeklyAllowed) },
    { id: 'week', label: '7 Days', title: 'last 7 days', visible: Boolean(analytics?.weeklyAllowed) },
    { id: 'month', label: 'This Month', title: 'this month', visible: Boolean(analytics?.monthlyAllowed) },
    { id: 'previousMonth', label: 'Prev Month', title: 'previous month', visible: Boolean(analytics?.monthlyAllowed) },
    {
      id: 'total',
      label: 'Total',
      title: 'all recorded time',
      visible: Boolean(analytics?.weeklyAllowed || analytics?.monthlyAllowed),
    },
  ];
  const visibleTabs = periodTabs.filter((tab) => tab.visible);
  const activeTab = visibleTabs.find((tab) => tab.id === period) ?? visibleTabs[0];
  const selectedPeriod = analytics && activeTab ? analytics[activeTab.id] : null;
  const showSubjects = Boolean(
    analytics?.subjectBreakdownAllowed && occupant.shareSubjectBreakdown
  );
  const showTopics = Boolean(analytics?.topicBreakdownAllowed && occupant.shareTopicBreakdown);

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/50 backdrop-blur-sm p-3"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="w-full max-w-lg max-h-[88vh] overflow-y-auto rounded-2xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900 shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="student-insights-title"
      >
        <header className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-gray-100 dark:border-gray-800 bg-white/95 dark:bg-gray-900/95 backdrop-blur px-4 py-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className="h-9 w-9 rounded-full flex items-center justify-center text-sm font-bold text-white shrink-0"
              style={{ backgroundColor: occupant.avatarColor }}
            >
              {occupant.displayName.slice(0, 1).toUpperCase()}
            </span>
            <div className="min-w-0">
              <h2
                id="student-insights-title"
                className="font-semibold text-gray-900 dark:text-gray-100 truncate"
              >
                {occupant.displayName}
                {occupant.isSelf ? ' (You)' : ''}
              </h2>
              <p className="text-[11px] text-gray-500 dark:text-gray-400">
                Desk {occupant.deskIndex + 1} · {liveStatus}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close student profile"
            className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-500"
          >
            <X size={18} />
          </button>
        </header>

        <div className="p-4 space-y-4">
          {occupant.shareProfileDetails &&
          (occupant.className ||
            occupant.academicYear ||
            occupant.institutionName ||
            occupant.courseName ||
            occupant.profileBio) ? (
            <div className="rounded-xl border border-gray-100 dark:border-gray-800 p-3 space-y-2">
              <h3 className="text-xs font-semibold text-gray-500 dark:text-gray-400 flex items-center gap-1.5">
                <GraduationCap size={14} /> Student details
              </h3>
              <div className="grid grid-cols-2 gap-2 text-xs">
                {occupant.className && (
                  <div>
                    <p className="text-gray-400">Class</p>
                    <p className="text-gray-800 dark:text-gray-100 font-medium">
                      {occupant.className}
                    </p>
                  </div>
                )}
                {occupant.academicYear && (
                  <div>
                    <p className="text-gray-400">Academic year</p>
                    <p className="text-gray-800 dark:text-gray-100 font-medium">
                      {occupant.academicYear}
                    </p>
                  </div>
                )}
                {occupant.courseName && (
                  <div className="col-span-2">
                    <p className="text-gray-400">Course / stream</p>
                    <p className="text-gray-800 dark:text-gray-100 font-medium">
                      {occupant.courseName}
                    </p>
                  </div>
                )}
                {occupant.institutionName && (
                  <div className="col-span-2">
                    <p className="text-gray-400">School / college / university</p>
                    <p className="text-gray-800 dark:text-gray-100 font-medium">
                      {occupant.institutionName}
                    </p>
                  </div>
                )}
              </div>
              {occupant.profileBio && (
                <p className="text-xs leading-relaxed text-gray-600 dark:text-gray-300">
                  {occupant.profileBio}
                </p>
              )}
            </div>
          ) : (
            <p className="text-xs text-gray-500 dark:text-gray-400">
              No school or college details are available on this profile, or the student has kept
              them private.
            </p>
          )}

          {occupant.subject || occupant.topic ? (
            <div className="flex items-start gap-2 rounded-xl bg-sky-50 dark:bg-sky-900/20 p-3 text-xs text-sky-900 dark:text-sky-200">
              <BookOpen size={15} className="mt-0.5 shrink-0" />
              <span>{[occupant.subject, occupant.topic].filter(Boolean).join(' · ')}</span>
            </div>
          ) : null}

          <section className="space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-gray-800 dark:text-gray-100">
              <Clock3 size={16} /> Study history shared by this student
            </div>
            {!canFetchStats ? (
              <div className="rounded-xl bg-gray-50 dark:bg-gray-800 p-3 text-xs text-gray-500 dark:text-gray-400">
                Weekly and monthly study totals are private. The student can enable them in
                Account → Sharing & Privacy.
              </div>
            ) : loading ? (
              <div className="flex items-center justify-center gap-2 py-8 text-xs text-gray-500">
                <Loader2 size={16} className="animate-spin" /> Loading shared study totals…
              </div>
            ) : error ? (
              <p className="rounded-xl bg-amber-50 dark:bg-amber-900/20 p-3 text-xs text-amber-800 dark:text-amber-200">
                {error}
              </p>
            ) : !analytics || visibleTabs.length === 0 ? (
              <p className="rounded-xl bg-gray-50 dark:bg-gray-800 p-3 text-xs text-gray-500 dark:text-gray-400">
                Study statistics are unavailable or the student's sharing permission has been turned
                off.
              </p>
            ) : (
              <>
                <div className="flex flex-wrap gap-1.5">
                  {visibleTabs.map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setPeriod(tab.id)}
                      className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                        activeTab?.id === tab.id
                          ? 'border-emerald-500 bg-emerald-50 text-emerald-700 dark:bg-emerald-900/20 dark:text-emerald-300'
                          : 'border-gray-200 dark:border-gray-700 text-gray-500 hover:bg-gray-50 dark:hover:bg-gray-800'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
                {selectedPeriod && activeTab && (
                  <PeriodSummary
                    period={selectedPeriod}
                    label={activeTab.title}
                    showSubjects={showSubjects}
                    showTopics={showTopics}
                  />
                )}
                {!showSubjects && !showTopics && (
                  <p className="text-[11px] text-gray-500 dark:text-gray-400">
                    This student shares aggregate study hours only, not subject or topic breakdowns.
                  </p>
                )}
              </>
            )}
          </section>
          <p className="text-[10px] leading-relaxed text-gray-400">
            Study totals are aggregated from recorded active intervals. Individual session
            timestamps, notes and private topics are never shared. This student can withdraw consent
            at any time.
          </p>
        </div>
      </section>
    </div>
  );
}
