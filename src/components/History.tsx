import { useMemo, useState } from 'react';
import { useStudyStore } from '../stores/useStudyStore';
import {
  Clock,
  BookOpen,
  ChevronDown,
  ChevronUp,
  PauseCircle,
  PlayCircle,
  CheckCircle2,
  XCircle,
  Pencil,
  Check,
  X,
} from 'lucide-react';
import {
  toLocalDateKey,
  getTodayLocalKey,
  getLocalWeekStartKey,
  getLocalMonthStartKey,
  getLocalDayBounds,
  formatLocalDateHeading,
  formatSessionLabel,
} from '../utils/dates';
import { getSessionActiveIntervals, formatDurationHuman } from '../utils/timer';

function formatDateTime(ts: number): string {
  return new Date(ts).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatTimeShort(ts: number): string {
  return new Date(ts).toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export default function History() {
  const { sessions, updatePastSessionDetails } = useStudyStore();
  const [filter, setFilter] = useState<'all' | 'today' | 'week' | 'month'>('all');
  const [subjectFilter, setSubjectFilter] = useState<string>('');
  const [expandedDay, setExpandedDay] = useState<string | null>(null);
  const [expandedSessions, setExpandedSessions] = useState<Record<string, boolean>>({});
  const [editingSessionId, setEditingSessionId] = useState<string | null>(null);
  const [editSubject, setEditSubject] = useState('');
  const [editTopic, setEditTopic] = useState('');

  // Get unique subjects
  const subjects = useMemo(() => {
    const set = new Set<string>();
    sessions.forEach((s) => {
      if (s.subject) set.add(s.subject);
    });
    return ['All Subjects', ...Array.from(set).sort()];
  }, [sessions]);

  // Filter and group sessions by local calendar date key
  const groupedSessions = useMemo(() => {
    let filtered = sessions.filter((s) => s.status === 'completed' || s.status === 'abandoned');

    const now = new Date();
    if (filter === 'today') {
      const { start } = getLocalDayBounds(getTodayLocalKey(now));
      filtered = filtered.filter((s) => s.startTime >= start);
    } else if (filter === 'week') {
      const { start } = getLocalDayBounds(getLocalWeekStartKey(now));
      filtered = filtered.filter((s) => s.startTime >= start);
    } else if (filter === 'month') {
      const { start } = getLocalDayBounds(getLocalMonthStartKey(now));
      filtered = filtered.filter((s) => s.startTime >= start);
    }

    if (subjectFilter && subjectFilter !== 'All Subjects') {
      filtered = filtered.filter((s) => s.subject === subjectFilter);
    }

    const groups: Record<string, typeof filtered> = {};
    filtered
      .slice()
      .sort((a, b) => b.startTime - a.startTime)
      .forEach((s) => {
        const dateKey = toLocalDateKey(s.startTime);
        if (!groups[dateKey]) groups[dateKey] = [];
        groups[dateKey].push(s);
      });

    return groups;
  }, [sessions, filter, subjectFilter]);

  const sortedDateKeys = useMemo(() => {
    return Object.keys(groupedSessions).sort((a, b) => b.localeCompare(a));
  }, [groupedSessions]);

  const totalFiltered = useMemo(() => {
    return Object.values(groupedSessions)
      .flat()
      .reduce((sum, s) => sum + s.totalActiveDuration, 0);
  }, [groupedSessions]);

  const totalSessionCount = useMemo(() => {
    return Object.values(groupedSessions).flat().length;
  }, [groupedSessions]);

  const toggleSessionExpand = (id: string) => {
    setExpandedSessions((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const startEdit = (id: string, subject: string, topic: string) => {
    setEditingSessionId(id);
    setEditSubject(subject);
    setEditTopic(topic);
  };

  const saveEdit = async (id: string) => {
    await updatePastSessionDetails(id, editSubject, editTopic);
    setEditingSessionId(null);
  };

  return (
    <div className="px-4 py-6 max-w-2xl mx-auto">
      <h2 className="text-2xl font-bold text-gray-800 dark:text-gray-100 mb-4">Study History</h2>

      {/* Filters */}
      <div className="flex gap-2 mb-4 overflow-x-auto pb-2">
        {(['all', 'today', 'week', 'month'] as const).map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFilter(f)}
            className={`px-3 py-1.5 rounded-lg text-sm font-medium whitespace-nowrap transition ${
              filter === f
                ? 'bg-emerald-500 text-white'
                : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700'
            }`}
          >
            {f === 'all'
              ? 'All Time'
              : f === 'today'
              ? 'Today'
              : f === 'week'
              ? 'This Week'
              : 'This Month'}
          </button>
        ))}
      </div>

      {/* Subject filter */}
      {subjects.length > 1 && (
        <div className="mb-4">
          <select
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            aria-label="Filter by subject"
            className="w-full px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 text-sm"
          >
            {subjects.map((s) => (
              <option key={s} value={s === 'All Subjects' ? '' : s}>
                {s}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Summary */}
      <div className="bg-white dark:bg-gray-800 rounded-xl p-3.5 mb-4 flex items-center justify-between border border-gray-100 dark:border-gray-700 shadow-sm">
        <span className="text-sm text-gray-500 dark:text-gray-400">
          {totalSessionCount} {totalSessionCount === 1 ? 'session' : 'sessions'}
        </span>
        <span className="text-sm font-semibold text-gray-800 dark:text-gray-100">
          Total: {formatDurationHuman(totalFiltered)}
        </span>
      </div>

      {/* Session Groups */}
      {sortedDateKeys.length === 0 ? (
        <div className="text-center py-12">
          <Clock size={48} className="mx-auto text-gray-300 dark:text-gray-600 mb-3" />
          <p className="text-gray-500 dark:text-gray-400">No study sessions found</p>
          <p className="text-sm text-gray-400 dark:text-gray-500 mt-1">
            Start studying to see your history here
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {sortedDateKeys.map((dateKey, idx) => {
            const daySessions = groupedSessions[dateKey];
            const dayTotal = daySessions.reduce((sum, s) => sum + s.totalActiveDuration, 0);
            const isDayExpanded = expandedDay === null ? idx === 0 : expandedDay === dateKey;

            return (
              <div
                key={dateKey}
                className="bg-white dark:bg-gray-800 rounded-xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => setExpandedDay(isDayExpanded ? '__none__' : dateKey)}
                  className="w-full px-4 py-3 flex items-center justify-between hover:bg-gray-50 dark:hover:bg-gray-700/50 transition"
                >
                  <div className="text-left">
                    <p className="font-semibold text-gray-800 dark:text-gray-100">
                      {formatLocalDateHeading(dateKey)}
                    </p>
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      {daySessions.length} {daySessions.length === 1 ? 'session' : 'sessions'} •{' '}
                      {formatDurationHuman(dayTotal)}
                    </p>
                  </div>
                  {isDayExpanded ? (
                    <ChevronUp size={18} className="text-gray-400" />
                  ) : (
                    <ChevronDown size={18} className="text-gray-400" />
                  )}
                </button>

                {isDayExpanded && (
                  <div className="border-t border-gray-100 dark:border-gray-700 divide-y divide-gray-100 dark:divide-gray-700/60">
                    {daySessions.map((session) => {
                      const isSessionExpanded = !!expandedSessions[session.id];
                      const intervals = getSessionActiveIntervals(session);
                      const pauseCount = session.pauseTimestamps?.length || 0;
                      const resumeCount = Math.max(0, (session.resumeTimestamps?.length || 1) - 1);
                      const isEditing = editingSessionId === session.id;

                      return (
                        <div key={session.id} className="px-4 py-3.5">
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex-1 min-w-0">
                              {isEditing ? (
                                <div className="space-y-2 mb-2">
                                  <input
                                    type="text"
                                    value={editSubject}
                                    maxLength={120}
                                    onChange={(e) => setEditSubject(e.target.value)}
                                    placeholder="Subject (optional)"
                                    className="w-full px-2.5 py-1.5 text-sm rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 text-gray-800 dark:text-gray-100"
                                  />
                                  <input
                                    type="text"
                                    value={editTopic}
                                    maxLength={160}
                                    onChange={(e) => setEditTopic(e.target.value)}
                                    placeholder="Topic (optional)"
                                    className="w-full px-2.5 py-1.5 text-sm rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 text-gray-800 dark:text-gray-100"
                                  />
                                  <div className="flex gap-2">
                                    <button
                                      type="button"
                                      onClick={() => saveEdit(session.id)}
                                      className="px-2.5 py-1 text-xs rounded-lg bg-emerald-500 text-white inline-flex items-center gap-1"
                                    >
                                      <Check size={12} /> Save
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setEditingSessionId(null)}
                                      className="px-2.5 py-1 text-xs rounded-lg bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 inline-flex items-center gap-1"
                                    >
                                      <X size={12} /> Cancel
                                    </button>
                                  </div>
                                </div>
                              ) : (
                                <div className="flex items-center gap-2 flex-wrap">
                                  <BookOpen size={14} className="text-amber-500 shrink-0" />
                                  <span className="font-medium text-gray-800 dark:text-gray-100 text-sm">
                                    {formatSessionLabel(session.subject, session.topic)}
                                  </span>
                                  {session.status === 'completed' ? (
                                    <span className="inline-flex items-center gap-1 text-[11px] px-1.5 py-0.5 bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 rounded font-medium">
                                      <CheckCircle2 size={10} /> completed
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 text-[11px] px-1.5 py-0.5 bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400 rounded font-medium">
                                      <XCircle size={10} /> abandoned
                                    </span>
                                  )}
                                </div>
                              )}

                              <div className="text-xs text-gray-500 dark:text-gray-400 ml-5 mt-1 space-y-0.5">
                                <p>
                                  Start: {formatDateTime(session.startTime)}
                                  {session.endTime !== null &&
                                    ` • Finish: ${formatDateTime(session.endTime)}`}
                                </p>
                                <p className="text-gray-400 dark:text-gray-500">
                                  {pauseCount} {pauseCount === 1 ? 'pause' : 'pauses'} • {resumeCount}{' '}
                                  {resumeCount === 1 ? 'resume' : 'resumes'} • {intervals.length}{' '}
                                  active {intervals.length === 1 ? 'interval' : 'intervals'}
                                </p>
                              </div>
                            </div>

                            <div className="flex flex-col items-end gap-1 shrink-0">
                              <span className="text-sm font-semibold text-emerald-600 dark:text-emerald-400">
                                {formatDurationHuman(session.totalActiveDuration)}
                              </span>
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() =>
                                    startEdit(session.id, session.subject, session.topic)
                                  }
                                  aria-label="Edit session subject or topic"
                                  className="p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 rounded"
                                  title="Edit subject/topic"
                                >
                                  <Pencil size={13} />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => toggleSessionExpand(session.id)}
                                  aria-expanded={isSessionExpanded}
                                  className="text-xs text-emerald-600 dark:text-emerald-400 hover:underline px-1 py-0.5"
                                >
                                  {isSessionExpanded ? 'Hide intervals' : 'Intervals'}
                                </button>
                              </div>
                            </div>
                          </div>

                          {/* Expanded Pause/Resume & Active Interval Breakdown */}
                          {isSessionExpanded && (
                            <div className="mt-3 ml-5 p-3 rounded-lg bg-gray-50 dark:bg-gray-900/60 border border-gray-100 dark:border-gray-700/60 space-y-2 text-xs">
                              <p className="font-medium text-gray-700 dark:text-gray-300">
                                Active Study Intervals ({intervals.length})
                              </p>
                              <div className="space-y-1.5">
                                {intervals.map((iv) => (
                                  <div
                                    key={iv.index}
                                    className="flex items-center justify-between text-gray-600 dark:text-gray-400"
                                  >
                                    <span className="inline-flex items-center gap-1.5">
                                      <PlayCircle size={12} className="text-emerald-500" />
                                      <span>
                                        #{iv.index}: {formatTimeShort(iv.start)} →{' '}
                                        {formatTimeShort(iv.end)}
                                      </span>
                                    </span>
                                    <span className="font-mono font-medium text-gray-800 dark:text-gray-200">
                                      {formatDurationHuman(iv.duration)}
                                    </span>
                                  </div>
                                ))}
                              </div>

                              {pauseCount > 0 && (
                                <div className="pt-2 border-t border-gray-200 dark:border-gray-700/60 space-y-1">
                                  <p className="font-medium text-gray-700 dark:text-gray-300">
                                    Pause Events ({pauseCount})
                                  </p>
                                  {session.pauseTimestamps.map((pauseTs, pIdx) => {
                                    const nextResume = session.resumeTimestamps[pIdx + 1];
                                    const pausedMs =
                                      nextResume !== undefined
                                        ? Math.max(0, nextResume - pauseTs)
                                        : session.endTime !== null
                                        ? Math.max(0, session.endTime - pauseTs)
                                        : 0;
                                    return (
                                      <div
                                        key={pIdx}
                                        className="flex items-center justify-between text-gray-500 dark:text-gray-400"
                                      >
                                        <span className="inline-flex items-center gap-1.5">
                                          <PauseCircle size={12} className="text-amber-500" />
                                          <span>
                                            Paused at {formatTimeShort(pauseTs)}
                                            {nextResume !== undefined &&
                                              ` • Resumed at ${formatTimeShort(nextResume)}`}
                                          </span>
                                        </span>
                                        <span className="font-mono">
                                          {formatDurationHuman(pausedMs)}
                                        </span>
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
