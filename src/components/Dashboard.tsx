import { useEffect, useMemo, useState } from 'react';
import { useStudyStore } from '../stores/useStudyStore';
import {
  Clock,
  BookOpen,
  Flame,
  Calendar,
  TrendingUp,
  Layers,
  History as HistoryIcon,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import {
  aggregateSessionsByLocalDay,
  calculateCurrentStreak,
  getTodayLocalKey,
  getYesterdayLocalKey,
  getLocalWeekStartKey,
  getLocalMonthStartKey,
  getRollingDaysStartKey,
  getPreviousMonthKeyRange,
  toLocalDateKey,
  formatLocalDateHeading,
  formatSessionLabel,
} from '../utils/dates';
import { formatDurationHuman } from '../utils/timer';

interface HeatmapCell {
  dateKey: string;
  duration: number;
  sessionCount: number;
  isFuture: boolean;
  isOutsideRange: boolean;
}

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export default function Dashboard() {
  const { sessions, currentSession } = useStudyStore();
  const [liveNow, setLiveNow] = useState(() => Date.now());
  const now = new Date(liveNow);
  const currentYear = now.getFullYear();

  // Update only while a study session is active. This keeps live dashboard values current
  // without running a permanent interval while the student is idle.
  useEffect(() => {
    if (currentSession?.status !== 'active') return;
    const id = window.setInterval(() => setLiveNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [currentSession?.id, currentSession?.status]);

  const effectiveSessions = useMemo(() => {
    if (!currentSession) return sessions;
    const alreadyLoaded = sessions.some((session) => session.id === currentSession.id);
    return alreadyLoaded
      ? sessions.map((session) => session.id === currentSession.id ? currentSession : session)
      : [...sessions, currentSession];
  }, [sessions, currentSession]);

  // '2y' shows the rolling ~2-year window; numeric year shows full Jan-Dec of that year
  const [heatmapView, setHeatmapView] = useState<'2y' | number>('2y');
  const [selectedDayKey, setSelectedDayKey] = useState<string | null>(null);
  const [hoveredDay, setHoveredDay] = useState<HeatmapCell | null>(null);

  const dayMap = useMemo(
    () => aggregateSessionsByLocalDay(effectiveSessions, liveNow),
    [effectiveSessions, liveNow]
  );

  // Available years from existing data + current & previous year
  const availableYears = useMemo(() => {
    const years = new Set<number>([currentYear, currentYear - 1]);
    Object.keys(dayMap).forEach((key) => {
      const y = Number(key.slice(0, 4));
      if (Number.isFinite(y)) years.add(y);
    });
    return Array.from(years).sort((a, b) => b - a);
  }, [dayMap, currentYear]);

  const stats = useMemo(() => {
    const refNow = new Date(liveNow);
    const todayKey = getTodayLocalKey(refNow);
    const yesterdayKey = getYesterdayLocalKey(refNow);
    const weekStartKey = getLocalWeekStartKey(refNow);
    const last7DaysStartKey = getRollingDaysStartKey(7, refNow);
    const monthStartKey = getLocalMonthStartKey(refNow);
    const prevMonthRange = getPreviousMonthKeyRange(refNow);

    const todayAgg = dayMap[todayKey];
    const yesterdayAgg = dayMap[yesterdayKey];

    let weekDuration = 0;
    let last7DaysDuration = 0;
    let monthDuration = 0;
    let previousMonthDuration = 0;
    let totalDuration = 0;
    const subjectTotals: Record<string, number> = {};
    const topicTotals: Record<string, number> = {};

    for (const [dateKey, agg] of Object.entries(dayMap)) {
      totalDuration += agg.duration;
      if (dateKey >= weekStartKey && dateKey <= todayKey) {
        weekDuration += agg.duration;
      }
      if (dateKey >= last7DaysStartKey && dateKey <= todayKey) {
        last7DaysDuration += agg.duration;
      }
      if (dateKey >= monthStartKey && dateKey <= todayKey) {
        monthDuration += agg.duration;
      }
      if (dateKey >= prevMonthRange.startKey && dateKey <= prevMonthRange.endKey) {
        previousMonthDuration += agg.duration;
      }
      for (const [subj, dur] of Object.entries(agg.subjects)) {
        subjectTotals[subj] = (subjectTotals[subj] || 0) + dur;
      }
      for (const [topic, dur] of Object.entries(agg.topics)) {
        topicTotals[topic] = (topicTotals[topic] || 0) + dur;
      }
    }

    const finishedSessions = effectiveSessions
      .filter((s) => s.status === 'completed' || s.status === 'abandoned')
      .slice()
      .sort((a, b) => b.startTime - a.startTime);

    const topSubjects = Object.entries(subjectTotals)
      .sort(([, a], [, b]) => b - a)
      .slice(0, 6);

    const topTopics = Object.entries(topicTotals)
      .sort(([, a], [, b]) => b - a)
      .slice(0, 6);

    const streak = calculateCurrentStreak(dayMap, refNow);

    return {
      todayDuration: todayAgg?.duration || 0,
      todaySessions: todayAgg?.sessionIds.size || 0,
      yesterdayDuration: yesterdayAgg?.duration || 0,
      weekDuration,
      last7DaysDuration,
      monthDuration,
      previousMonthDuration,
      totalDuration,
      totalSessions: finishedSessions.length,
      topSubjects,
      topTopics,
      streak,
      recentSessions: finishedSessions.slice(0, 5),
    };
  }, [dayMap, effectiveSessions, liveNow]);

  // Build GitHub-style 7-row week columns for either 2-year rolling window or a specific year
  const { weeks, monthLabels, rangeDuration, activeDaysCount } = useMemo(() => {
    const today = new Date(liveNow);
    const todayKey = toLocalDateKey(today);

    let startDate: Date;
    let endDate: Date;

    if (heatmapView === '2y') {
      // ~2 years (104 weeks = 728 days ending on today's week Saturday)
      endDate = new Date(today.getFullYear(), today.getMonth(), today.getDate());
      startDate = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 729);
    } else {
      startDate = new Date(heatmapView, 0, 1);
      endDate = new Date(heatmapView, 11, 31);
    }

    // Align grid start to Sunday of startDate's week
    const gridStart = new Date(
      startDate.getFullYear(),
      startDate.getMonth(),
      startDate.getDate() - startDate.getDay()
    );
    // Align grid end to Saturday of endDate's week
    const gridEnd = new Date(
      endDate.getFullYear(),
      endDate.getMonth(),
      endDate.getDate() + (6 - endDate.getDay())
    );

    const startKey = toLocalDateKey(startDate);
    const endKey = toLocalDateKey(endDate);

    const weekCols: HeatmapCell[][] = [];
    const labels: Array<{ colIndex: number; label: string }> = [];
    let lastLabelMonth = -1;
    let totalRangeDur = 0;
    let activeDays = 0;

    let cursor = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate());
    let colIdx = 0;

    while (cursor <= gridEnd) {
      const col: HeatmapCell[] = [];
      for (let row = 0; row < 7; row++) {
        const key = toLocalDateKey(cursor);
        const isOutsideRange = key < startKey || key > endKey;
        const isFuture = key > todayKey;
        const agg = dayMap[key];
        const duration = !isOutsideRange && !isFuture && agg ? agg.duration : 0;
        const sessionCount = !isOutsideRange && !isFuture && agg ? agg.sessionIds.size : 0;

        if (!isOutsideRange && !isFuture && duration > 0) {
          totalRangeDur += duration;
          activeDays++;
        }

        if (row === 0 && !isOutsideRange) {
          const m = cursor.getMonth();
          if (m !== lastLabelMonth) {
            const yearSuffix =
              heatmapView === '2y' && m === 0 ? ` '${String(cursor.getFullYear()).slice(-2)}` : '';
            labels.push({ colIndex: colIdx, label: `${MONTH_NAMES[m]}${yearSuffix}` });
            lastLabelMonth = m;
          }
        }

        col.push({
          dateKey: key,
          duration,
          sessionCount,
          isFuture,
          isOutsideRange,
        });

        cursor = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() + 1);
      }
      weekCols.push(col);
      colIdx++;
    }

    return {
      weeks: weekCols,
      monthLabels: labels,
      rangeDuration: totalRangeDur,
      activeDaysCount: activeDays,
    };
  }, [dayMap, heatmapView, liveNow]);

  const getHeatmapColor = (cell: HeatmapCell) => {
    if (cell.isOutsideRange) return 'bg-transparent pointer-events-none';
    if (cell.isFuture) return 'bg-gray-50 dark:bg-gray-800/40';
    const d = cell.duration;
    if (d === 0) return 'bg-gray-100 dark:bg-gray-800';
    if (d < 1800000) return 'bg-emerald-200 dark:bg-emerald-900/90'; // < 30m
    if (d < 3600000) return 'bg-emerald-300 dark:bg-emerald-700'; // 30m - 1h
    if (d < 7200000) return 'bg-emerald-400 dark:bg-emerald-600'; // 1h - 2h
    return 'bg-emerald-600 dark:bg-emerald-500'; // 2h+
  };

  const inspectedKey = hoveredDay?.dateKey || selectedDayKey;
  const inspectedAgg = inspectedKey ? dayMap[inspectedKey] : undefined;

  return (
    <div className="px-4 py-6 max-w-4xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-2xl font-bold text-gray-800 dark:text-gray-100">Your Progress</h2>
        <span className="text-xs text-gray-400 dark:text-gray-500">
          Local time • {Intl.DateTimeFormat().resolvedOptions().timeZone}
        </span>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-gray-800 rounded-xl p-4 shadow-sm border border-gray-100 dark:border-gray-700">
          <div className="flex items-center gap-2 mb-1">
            <Clock size={16} className="text-emerald-500" />
            <span className="text-xs text-gray-500 dark:text-gray-400">Today</span>
          </div>
          <p className="text-xl font-bold text-gray-800 dark:text-gray-100">
            {formatDurationHuman(stats.todayDuration)}
          </p>
          <p className="text-xs text-gray-400">
            {stats.todaySessions} {stats.todaySessions === 1 ? 'session' : 'sessions'}
            {currentSession?.status === 'active' ? ' • live' : currentSession?.status === 'paused' ? ' • paused' : ''}
          </p>
        </div>

        <div className="bg-white dark:bg-gray-800 rounded-xl p-4 shadow-sm border border-gray-100 dark:border-gray-700">
          <div className="flex items-center gap-2 mb-1">
            <Clock size={16} className="text-blue-500" />
            <span className="text-xs text-gray-500 dark:text-gray-400">Yesterday</span>
          </div>
          <p className="text-xl font-bold text-gray-800 dark:text-gray-100">
            {formatDurationHuman(stats.yesterdayDuration)}
          </p>
        </div>

        <div className="bg-white dark:bg-gray-800 rounded-xl p-4 shadow-sm border border-gray-100 dark:border-gray-700">
          <div className="flex items-center gap-2 mb-1">
            <Calendar size={16} className="text-purple-500" />
            <span className="text-xs text-gray-500 dark:text-gray-400">Last 7 Days</span>
          </div>
          <p className="text-xl font-bold text-gray-800 dark:text-gray-100">
            {formatDurationHuman(stats.last7DaysDuration)}
          </p>
          <p className="text-xs text-gray-400">
            This week: {formatDurationHuman(stats.weekDuration)}
          </p>
        </div>

        <div className="bg-white dark:bg-gray-800 rounded-xl p-4 shadow-sm border border-gray-100 dark:border-gray-700">
          <div className="flex items-center gap-2 mb-1">
            <Flame size={16} className="text-orange-500" />
            <span className="text-xs text-gray-500 dark:text-gray-400">Streak</span>
          </div>
          <p className="text-xl font-bold text-gray-800 dark:text-gray-100">
            {stats.streak} {stats.streak === 1 ? 'day' : 'days'}
          </p>
        </div>
      </div>

      {/* Total Stats Banner */}
      <div className="bg-gradient-to-r from-emerald-500 to-teal-600 rounded-xl p-5 text-white shadow-sm">
        <div className="flex flex-wrap justify-between items-center gap-4">
          <div>
            <p className="text-emerald-100 text-sm">Total Study Time</p>
            <p className="text-3xl font-bold">{formatDurationHuman(stats.totalDuration)}</p>
          </div>
          <div className="flex flex-wrap gap-6 sm:gap-8">
            <div>
              <p className="text-emerald-100 text-sm">This Month</p>
              <p className="text-2xl font-bold">{formatDurationHuman(stats.monthDuration)}</p>
            </div>
            <div>
              <p className="text-emerald-100 text-sm">Previous Month</p>
              <p className="text-2xl font-bold">{formatDurationHuman(stats.previousMonthDuration)}</p>
            </div>
            <div className="text-right">
              <p className="text-emerald-100 text-sm">Total Sessions</p>
              <p className="text-2xl font-bold">{stats.totalSessions}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Two-Year GitHub-Style Study Heatmap */}
      <div className="bg-white dark:bg-gray-800 rounded-xl p-4 sm:p-5 shadow-sm border border-gray-100 dark:border-gray-700">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="font-semibold text-gray-800 dark:text-gray-100 flex items-center gap-2">
              <TrendingUp size={18} className="text-emerald-500" />
              Study Activity
            </h3>
            <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">
              {formatDurationHuman(rangeDuration)} across {activeDaysCount} active{' '}
              {activeDaysCount === 1 ? 'day' : 'days'}
            </p>
          </div>

          {/* Year / Range Navigation */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => setHeatmapView('2y')}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium transition ${
                heatmapView === '2y'
                  ? 'bg-emerald-500 text-white'
                  : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600'
              }`}
            >
              2 Years
            </button>
            {availableYears.map((yr) => (
              <button
                key={yr}
                type="button"
                onClick={() => setHeatmapView(yr)}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition ${
                  heatmapView === yr
                    ? 'bg-emerald-500 text-white'
                    : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-600'
                }`}
              >
                {yr}
              </button>
            ))}
            {typeof heatmapView === 'number' && (
              <div className="flex items-center gap-0.5 ml-1">
                <button
                  type="button"
                  onClick={() => setHeatmapView(heatmapView - 1)}
                  aria-label="Previous year"
                  className="p-1 rounded hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-500"
                >
                  <ChevronLeft size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => setHeatmapView(Math.min(currentYear, heatmapView + 1))}
                  disabled={heatmapView >= currentYear}
                  aria-label="Next year"
                  className="p-1 rounded hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-500 disabled:opacity-40"
                >
                  <ChevronRight size={14} />
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Scrollable Heatmap Grid */}
        <div className="overflow-x-auto pb-2">
          <div className="inline-block min-w-full">
            {/* Month labels row */}
            <div className="flex ml-7 mb-1 text-[10px] text-gray-400 dark:text-gray-500 relative h-4">
              {monthLabels.map((m, i) => (
                <span
                  key={`${m.label}-${i}`}
                  className="absolute whitespace-nowrap"
                  style={{ left: `${m.colIndex * 13}px` }}
                >
                  {m.label}
                </span>
              ))}
            </div>

            <div className="flex">
              {/* Weekday labels */}
              <div className="flex flex-col justify-between pr-2 py-[2px] text-[10px] text-gray-400 dark:text-gray-500 select-none shrink-0">
                <span className="h-[10px] leading-[10px]"></span>
                <span className="h-[10px] leading-[10px]">Mon</span>
                <span className="h-[10px] leading-[10px]"></span>
                <span className="h-[10px] leading-[10px]">Wed</span>
                <span className="h-[10px] leading-[10px]"></span>
                <span className="h-[10px] leading-[10px]">Fri</span>
                <span className="h-[10px] leading-[10px]"></span>
              </div>

              {/* Week columns */}
              <div className="flex gap-[3px]">
                {weeks.map((col, wIdx) => (
                  <div key={wIdx} className="flex flex-col gap-[3px]">
                    {col.map((cell) => {
                      const isSelected = selectedDayKey === cell.dateKey;
                      return (
                        <button
                          key={cell.dateKey}
                          type="button"
                          disabled={cell.isOutsideRange}
                          onMouseEnter={() => setHoveredDay(cell)}
                          onMouseLeave={() => setHoveredDay(null)}
                          onClick={() =>
                            setSelectedDayKey((prev) =>
                              prev === cell.dateKey ? null : cell.dateKey
                            )
                          }
                          aria-label={`${cell.dateKey}: ${formatDurationHuman(cell.duration)}`}
                          title={`${formatLocalDateHeading(cell.dateKey)}: ${formatDurationHuman(
                            cell.duration
                          )} (${cell.sessionCount} ${
                            cell.sessionCount === 1 ? 'session' : 'sessions'
                          })`}
                          className={`w-[10px] h-[10px] rounded-[2px] transition-transform ${getHeatmapColor(
                            cell
                          )} ${
                            isSelected ? 'ring-2 ring-emerald-500 ring-offset-1 dark:ring-offset-gray-800' : ''
                          }`}
                        />
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Selected / Hovered Day Details + Legend */}
        <div className="flex flex-wrap items-center justify-between gap-2 mt-3 pt-3 border-t border-gray-100 dark:border-gray-700/70 text-xs">
          <div className="text-gray-600 dark:text-gray-300">
            {inspectedKey ? (
              <span>
                <span className="font-semibold">{formatLocalDateHeading(inspectedKey)}</span>:{' '}
                {inspectedAgg
                  ? `${formatDurationHuman(inspectedAgg.duration)} (${
                      inspectedAgg.sessionIds.size
                    } ${inspectedAgg.sessionIds.size === 1 ? 'session' : 'sessions'})`
                  : '0m (no study recorded)'}
              </span>
            ) : (
              <span className="text-gray-400 dark:text-gray-500">
                Hover or tap any day to inspect exact study duration
              </span>
            )}
          </div>

          <div className="flex items-center gap-1 text-gray-400">
            <span>Less</span>
            <div className="w-2.5 h-2.5 rounded-[2px] bg-gray-100 dark:bg-gray-800" />
            <div className="w-2.5 h-2.5 rounded-[2px] bg-emerald-200 dark:bg-emerald-900/90" />
            <div className="w-2.5 h-2.5 rounded-[2px] bg-emerald-300 dark:bg-emerald-700" />
            <div className="w-2.5 h-2.5 rounded-[2px] bg-emerald-400 dark:bg-emerald-600" />
            <div className="w-2.5 h-2.5 rounded-[2px] bg-emerald-600 dark:bg-emerald-500" />
            <span>More</span>
          </div>
        </div>
      </div>

      {/* Subject & Topic Breakdown */}
      {(stats.topSubjects.length > 0 || stats.topTopics.length > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {stats.topSubjects.length > 0 && (
            <div className="bg-white dark:bg-gray-800 rounded-xl p-4 shadow-sm border border-gray-100 dark:border-gray-700">
              <h3 className="font-semibold text-gray-800 dark:text-gray-100 mb-3 flex items-center gap-2">
                <BookOpen size={18} className="text-amber-500" />
                Subject Breakdown
              </h3>
              <div className="space-y-2.5">
                {stats.topSubjects.map(([subject, duration]) => {
                  const percentage =
                    stats.totalDuration > 0 ? (duration / stats.totalDuration) * 100 : 0;
                  return (
                    <div key={subject}>
                      <div className="flex justify-between text-sm mb-1">
                        <span className="text-gray-700 dark:text-gray-300 truncate pr-2">
                          {subject}
                        </span>
                        <span className="text-gray-500 dark:text-gray-400 shrink-0">
                          {formatDurationHuman(duration)}
                        </span>
                      </div>
                      <div className="w-full bg-gray-100 dark:bg-gray-700 rounded-full h-2">
                        <div
                          className="bg-gradient-to-r from-amber-400 to-orange-400 h-2 rounded-full transition-all"
                          style={{ width: `${Math.min(100, percentage)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {stats.topTopics.length > 0 && (
            <div className="bg-white dark:bg-gray-800 rounded-xl p-4 shadow-sm border border-gray-100 dark:border-gray-700">
              <h3 className="font-semibold text-gray-800 dark:text-gray-100 mb-3 flex items-center gap-2">
                <Layers size={18} className="text-emerald-500" />
                Top Topics
              </h3>
              <div className="space-y-2.5">
                {stats.topTopics.map(([topic, duration]) => {
                  const percentage =
                    stats.totalDuration > 0 ? (duration / stats.totalDuration) * 100 : 0;
                  return (
                    <div key={topic}>
                      <div className="flex justify-between text-sm mb-1">
                        <span className="text-gray-700 dark:text-gray-300 truncate pr-2">
                          {topic}
                        </span>
                        <span className="text-gray-500 dark:text-gray-400 shrink-0">
                          {formatDurationHuman(duration)}
                        </span>
                      </div>
                      <div className="w-full bg-gray-100 dark:bg-gray-700 rounded-full h-2">
                        <div
                          className="bg-gradient-to-r from-emerald-400 to-teal-500 h-2 rounded-full transition-all"
                          style={{ width: `${Math.min(100, percentage)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Recent Study History */}
      <div className="bg-white dark:bg-gray-800 rounded-xl p-4 shadow-sm border border-gray-100 dark:border-gray-700">
        <h3 className="font-semibold text-gray-800 dark:text-gray-100 mb-3 flex items-center gap-2">
          <HistoryIcon size={18} className="text-blue-500" />
          Recent Study Sessions
        </h3>
        {stats.recentSessions.length === 0 ? (
          <p className="text-sm text-gray-400 dark:text-gray-500">
            Complete a study session to see it here.
          </p>
        ) : (
          <div className="divide-y divide-gray-100 dark:divide-gray-700/60">
            {stats.recentSessions.map((s) => (
              <div key={s.id} className="py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-gray-800 dark:text-gray-100 truncate">
                    {formatSessionLabel(s.subject, s.topic)}
                  </p>
                  <p className="text-xs text-gray-400 dark:text-gray-500">
                    {formatLocalDateHeading(toLocalDateKey(s.startTime))} •{' '}
                    {new Date(s.startTime).toLocaleTimeString(undefined, {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                    {s.status === 'abandoned' ? ' (abandoned)' : ''}
                  </p>
                </div>
                <span className="text-sm font-semibold text-emerald-600 dark:text-emerald-400 shrink-0">
                  {formatDurationHuman(s.totalActiveDuration)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
