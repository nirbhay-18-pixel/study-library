import { Wifi, WifiOff, RefreshCw, CloudOff, CheckCircle2, AlertCircle, Clock } from 'lucide-react';
import { useStudyStore } from '../stores/useStudyStore';
import { syncWithCloud } from '../services/syncService';

export default function StatusBar() {
  const { isOnline, syncStatus, pendingSyncCount, syncError } = useStudyStore();

  const renderSyncBadge = () => {
    if (!isOnline) {
      return (
        <span className="inline-flex items-center gap-1 text-xs text-amber-600 dark:text-amber-400">
          <CloudOff size={12} />
          Offline{pendingSyncCount > 0 ? ` (${pendingSyncCount} queued)` : ' • Saved locally'}
        </span>
      );
    }

    if (syncStatus === 'syncing') {
      return (
        <span className="inline-flex items-center gap-1 text-xs text-blue-600 dark:text-blue-400">
          <RefreshCw size={12} className="animate-spin" />
          Syncing...
        </span>
      );
    }

    if (syncStatus === 'error') {
      return (
        <button
          type="button"
          onClick={() => syncWithCloud(true)}
          title={syncError || 'Click to retry sync'}
          className="inline-flex items-center gap-1 text-xs text-red-500 hover:underline"
        >
          <AlertCircle size={12} />
          Sync error ({pendingSyncCount}) • Retry
        </button>
      );
    }

    if (syncStatus === 'pending' && pendingSyncCount > 0) {
      return (
        <button
          type="button"
          onClick={() => syncWithCloud(true)}
          className="inline-flex items-center gap-1 text-xs text-amber-600 dark:text-amber-400 hover:underline"
        >
          <Clock size={12} />
          {pendingSyncCount} pending • Sync now
        </button>
      );
    }

    if (syncStatus === 'synced') {
      return (
        <span className="inline-flex items-center gap-1 text-xs text-emerald-600 dark:text-emerald-400">
          <CheckCircle2 size={12} />
          Synced
        </span>
      );
    }

    // local-only (guest mode or Supabase not configured)
    return (
      <span className="inline-flex items-center gap-1 text-xs text-gray-400 dark:text-gray-500">
        Local storage
      </span>
    );
  };

  return (
    <div className="flex items-center justify-between px-4 py-1.5 bg-gray-50 dark:bg-gray-800/60 border-b border-gray-100 dark:border-gray-800">
      <div className="flex items-center gap-1.5">
        {isOnline ? (
          <Wifi size={13} className="text-emerald-500" />
        ) : (
          <WifiOff size={13} className="text-amber-500" />
        )}
        <span className="text-xs text-gray-500 dark:text-gray-400">
          {isOnline ? 'Online' : 'Offline'}
        </span>
      </div>

      <div className="flex items-center gap-2">{renderSyncBadge()}</div>
    </div>
  );
}
