import { useState, useEffect, useCallback, useRef } from 'react';
import { useStudyStore } from '../stores/useStudyStore';
import { calculateLiveElapsed, formatTimerClock, formatDurationHuman } from '../utils/timer';

export function useTimer() {
  const { currentSession } = useStudyStore();
  const [elapsed, setElapsed] = useState(0);
  const intervalRef = useRef<number | null>(null);

  const calculateElapsed = useCallback(() => {
    return calculateLiveElapsed(currentSession);
  }, [currentSession]);

  useEffect(() => {
    if (currentSession && (currentSession.status === 'active' || currentSession.status === 'paused')) {
      setElapsed(calculateElapsed());

      if (currentSession.status === 'active') {
        intervalRef.current = window.setInterval(() => {
          setElapsed(calculateElapsed());
        }, 500);
      } else {
        if (intervalRef.current) {
          clearInterval(intervalRef.current);
          intervalRef.current = null;
        }
      }
    } else {
      setElapsed(0);
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    }

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
  }, [
    currentSession?.id,
    currentSession?.status,
    currentSession?.totalActiveDuration,
    currentSession?.resumeTimestamps?.length,
    calculateElapsed,
  ]);

  // Recalculate immediately when tab becomes visible or window regains focus
  useEffect(() => {
    const handleVisibilityOrFocus = () => {
      if (!document.hidden && currentSession) {
        setElapsed(calculateElapsed());
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('focus', handleVisibilityOrFocus);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('focus', handleVisibilityOrFocus);
    };
  }, [currentSession, calculateElapsed]);

  const formatTime = useCallback((ms: number): string => formatTimerClock(ms), []);
  const formatDuration = useCallback((ms: number): string => formatDurationHuman(ms), []);

  return {
    elapsed,
    isActive: currentSession?.status === 'active',
    isPaused: currentSession?.status === 'paused',
    hasSession: !!currentSession,
    currentSession,
    formatTime,
    formatDuration,
  };
}
