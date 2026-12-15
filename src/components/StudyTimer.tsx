import { useState, type FormEvent } from 'react';
import { useStudyStore } from '../stores/useStudyStore';
import { useTimer } from '../hooks/useTimer';
import { Play, Pause, Square, X, BookOpen, Zap, Pencil, Check } from 'lucide-react';
import { formatSessionLabel } from '../utils/dates';

export default function StudyTimer() {
  const {
    currentSession,
    isMutating,
    startSession,
    pauseSession,
    resumeSession,
    finishSession,
    abandonSession,
    updateCurrentSessionDetails,
  } = useStudyStore();
  const { elapsed, isActive, isPaused, hasSession, formatTime } = useTimer();
  const [subject, setSubject] = useState('');
  const [topic, setTopic] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [confirmAbandon, setConfirmAbandon] = useState(false);

  // Inline editing during active/paused session
  const [isEditingDetails, setIsEditingDetails] = useState(false);
  const [editSubject, setEditSubject] = useState('');
  const [editTopic, setEditTopic] = useState('');

  const handleQuickStart = async () => {
    if (isMutating) return;
    await startSession('', '');
  };

  const handleStart = async (e?: FormEvent) => {
    e?.preventDefault();
    if (isMutating) return;
    await startSession(subject, topic);
    setSubject('');
    setTopic('');
    setShowForm(false);
  };

  const handlePauseResume = async () => {
    if (isMutating) return;
    if (isActive) {
      await pauseSession();
    } else if (isPaused) {
      await resumeSession();
    }
  };

  const handleFinish = async () => {
    if (isMutating) return;
    setConfirmAbandon(false);
    setIsEditingDetails(false);
    await finishSession();
  };

  const handleConfirmAbandon = async () => {
    if (isMutating) return;
    setConfirmAbandon(false);
    setIsEditingDetails(false);
    await abandonSession();
  };

  const openEditDetails = () => {
    if (!currentSession) return;
    setEditSubject(currentSession.subject);
    setEditTopic(currentSession.topic);
    setIsEditingDetails(true);
  };

  const saveEditDetails = async () => {
    await updateCurrentSessionDetails(editSubject, editTopic);
    setIsEditingDetails(false);
  };

  if (hasSession && currentSession) {
    const pauseCount = currentSession.pauseTimestamps?.length || 0;
    const sessionLabel = formatSessionLabel(currentSession.subject, currentSession.topic);

    return (
      <div className="flex flex-col items-center justify-center min-h-[65vh] px-4 py-6">
        {/* Session Info */}
        <div className="text-center mb-6 w-full max-w-sm">
          {!isEditingDetails ? (
            <div className="flex flex-col items-center gap-1.5">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 bg-amber-100 dark:bg-amber-900/30 text-amber-800 dark:text-amber-200 rounded-full text-sm font-medium">
                <BookOpen size={14} />
                <span>{sessionLabel}</span>
                <button
                  type="button"
                  onClick={openEditDetails}
                  aria-label="Edit subject and topic"
                  className="ml-1 p-0.5 rounded hover:bg-amber-200/70 dark:hover:bg-amber-800/50 transition"
                >
                  <Pencil size={12} />
                </button>
              </div>
              {pauseCount > 0 && (
                <p className="text-xs text-gray-400 dark:text-gray-500">
                  Paused {pauseCount} {pauseCount === 1 ? 'time' : 'times'}
                </p>
              )}
            </div>
          ) : (
            <div className="bg-white dark:bg-gray-800 p-3 rounded-xl border border-gray-200 dark:border-gray-700 space-y-2 text-left shadow-sm">
              <input
                type="text"
                value={editSubject}
                maxLength={120}
                onChange={(e) => setEditSubject(e.target.value)}
                placeholder="Subject (optional)"
                aria-label="Edit subject"
                className="w-full px-3 py-1.5 text-sm rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 text-gray-800 dark:text-gray-100 outline-none focus:ring-2 focus:ring-emerald-400"
              />
              <input
                type="text"
                value={editTopic}
                maxLength={160}
                onChange={(e) => setEditTopic(e.target.value)}
                placeholder="Topic (optional)"
                aria-label="Edit topic"
                className="w-full px-3 py-1.5 text-sm rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 text-gray-800 dark:text-gray-100 outline-none focus:ring-2 focus:ring-emerald-400"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsEditingDetails(false)}
                  className="px-3 py-1 text-xs rounded-lg bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={saveEditDetails}
                  className="px-3 py-1 text-xs rounded-lg bg-emerald-500 text-white font-medium inline-flex items-center gap-1"
                >
                  <Check size={12} /> Save
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Timer Display */}
        <div className="relative">
          <div
            className={`w-64 h-64 rounded-full flex items-center justify-center border-4 transition-colors ${
              isActive
                ? 'border-emerald-400 dark:border-emerald-500 shadow-lg shadow-emerald-200/70 dark:shadow-emerald-900/30 bg-white dark:bg-gray-800/40'
                : 'border-amber-400 dark:border-amber-500 shadow-lg shadow-amber-200/70 dark:shadow-amber-900/30 bg-white dark:bg-gray-800/40'
            }`}
          >
            <div className="text-center">
              <p className="text-5xl font-mono font-bold tracking-tight text-gray-800 dark:text-gray-100">
                {formatTime(elapsed)}
              </p>
              <p
                className={`text-sm mt-2 font-medium ${
                  isActive
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-amber-600 dark:text-amber-400'
                }`}
              >
                {isActive ? '● Studying' : '❚❚ Paused'}
              </p>
            </div>
          </div>
        </div>

        {/* Controls */}
        <div className="flex items-center gap-4 mt-8">
          <button
            type="button"
            onClick={handlePauseResume}
            disabled={isMutating}
            aria-label={isActive ? 'Pause session' : 'Resume session'}
            className={`w-16 h-16 rounded-full flex items-center justify-center text-white shadow-lg transition-all active:scale-95 disabled:opacity-60 ${
              isActive
                ? 'bg-amber-500 hover:bg-amber-600'
                : 'bg-emerald-500 hover:bg-emerald-600'
            }`}
            title={isActive ? 'Pause session' : 'Resume session'}
          >
            {isActive ? <Pause size={28} /> : <Play size={28} />}
          </button>

          <button
            type="button"
            onClick={handleFinish}
            disabled={isMutating}
            aria-label="Finish session"
            className="w-16 h-16 rounded-full flex items-center justify-center bg-emerald-600 hover:bg-emerald-700 text-white shadow-lg transition-all active:scale-95 disabled:opacity-60"
            title="Finish & save session"
          >
            <Square size={24} />
          </button>

          <button
            type="button"
            onClick={() => setConfirmAbandon((prev) => !prev)}
            disabled={isMutating}
            aria-label="Abandon session"
            className="w-12 h-12 rounded-full flex items-center justify-center bg-gray-200 dark:bg-gray-700 hover:bg-red-100 dark:hover:bg-red-900/30 text-gray-600 dark:text-gray-400 hover:text-red-600 dark:hover:text-red-400 transition-all active:scale-95 disabled:opacity-60"
            title="Abandon session"
          >
            <X size={20} />
          </button>
        </div>

        {/* Inline Abandon Confirmation */}
        {confirmAbandon && (
          <div className="mt-4 p-3 rounded-xl bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800/50 text-center max-w-xs w-full">
            <p className="text-xs text-red-700 dark:text-red-300 mb-2">
              Abandon this session? Active study time will still be recorded.
            </p>
            <div className="flex justify-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmAbandon(false)}
                className="px-3 py-1.5 text-xs rounded-lg bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 border border-gray-200 dark:border-gray-700"
              >
                Keep Studying
              </button>
              <button
                type="button"
                onClick={handleConfirmAbandon}
                disabled={isMutating}
                className="px-3 py-1.5 text-xs rounded-lg bg-red-600 hover:bg-red-700 text-white font-medium"
              >
                Abandon
              </button>
            </div>
          </div>
        )}

        {/* Original start time (permanent) */}
        <p className="text-xs text-gray-400 dark:text-gray-500 mt-6">
          Started{' '}
          {new Date(currentSession.startTime).toLocaleDateString(undefined, {
            month: 'short',
            day: 'numeric',
          })}{' '}
          at{' '}
          {new Date(currentSession.startTime).toLocaleTimeString(undefined, {
            hour: '2-digit',
            minute: '2-digit',
          })}
        </p>
      </div>
    );
  }

  // No active session - show start form
  return (
    <div className="flex flex-col items-center justify-center min-h-[65vh] px-4 py-6">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <div className="w-20 h-20 mx-auto mb-4 rounded-full bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center shadow-lg">
            <BookOpen size={36} className="text-white" />
          </div>
          <h2 className="text-2xl font-bold text-gray-800 dark:text-gray-100">Ready to Study?</h2>
          <p className="text-gray-500 dark:text-gray-400 mt-1 text-sm">
            Start a session and track your progress offline or online
          </p>
        </div>

        {!showForm ? (
          <div className="space-y-3">
            <button
              type="button"
              onClick={handleQuickStart}
              disabled={isMutating}
              className="w-full py-4 px-6 bg-gradient-to-r from-emerald-500 to-teal-500 text-white font-semibold rounded-xl shadow-lg hover:shadow-xl transition-all active:scale-[0.98] disabled:opacity-60 flex items-center justify-center gap-3"
            >
              <Zap size={22} />
              Quick Start — General Study
            </button>

            <button
              type="button"
              onClick={() => setShowForm(true)}
              className="w-full py-4 px-6 bg-white dark:bg-gray-800 border-2 border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 font-semibold rounded-xl hover:border-emerald-300 dark:hover:border-emerald-700 transition-all active:scale-[0.98]"
            >
              Add Subject or Topic (Optional)
            </button>
          </div>
        ) : (
          <form onSubmit={handleStart} className="space-y-4">
            <div>
              <label
                htmlFor="study-subject"
                className="block text-sm font-medium text-gray-600 dark:text-gray-400 mb-1"
              >
                Subject (optional)
              </label>
              <input
                id="study-subject"
                type="text"
                maxLength={120}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="e.g. Physics, Mathematics..."
                className="w-full px-4 py-3 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-100 focus:ring-2 focus:ring-emerald-400 focus:border-transparent outline-none transition"
              />
            </div>

            <div>
              <label
                htmlFor="study-topic"
                className="block text-sm font-medium text-gray-600 dark:text-gray-400 mb-1"
              >
                Topic (optional)
              </label>
              <input
                id="study-topic"
                type="text"
                maxLength={160}
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="e.g. Vector Algebra, Integration..."
                className="w-full px-4 py-3 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-800 dark:text-gray-100 focus:ring-2 focus:ring-emerald-400 focus:border-transparent outline-none transition"
              />
            </div>

            <p className="text-xs text-gray-400 dark:text-gray-500">
              Leave both blank for General Study, or fill either one.
            </p>

            <div className="flex gap-3 pt-1">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="flex-1 py-3 px-4 bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 font-medium rounded-xl hover:bg-gray-200 dark:hover:bg-gray-700 transition-all active:scale-[0.98]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isMutating}
                className="flex-1 py-3 px-4 bg-gradient-to-r from-emerald-500 to-teal-500 text-white font-semibold rounded-xl shadow-lg hover:shadow-xl transition-all active:scale-[0.98] disabled:opacity-60"
              >
                Start Studying
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
