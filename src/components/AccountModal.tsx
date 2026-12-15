import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  X,
  User as UserIcon,
  LogOut,
  LogIn,
  UserPlus,
  Download,
  Upload,
  Shield,
  Monitor,
  Sun,
  Moon,
  Check,
  AlertCircle,
  Sparkles,
} from 'lucide-react';
import { useAuthStore } from '../stores/useAuthStore';
import { useStudyStore } from '../stores/useStudyStore';
import { isSupabaseConfigured } from '../lib/supabase';
import { exportStudyData, importStudyData } from '../db/database';
import { toLocalDateKey } from '../utils/dates';
import CharacterCustomizer from './CharacterCustomizer';
import { sanitizeCharacterAppearance } from '../utils/characterAppearance';

interface AccountModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function AccountModal({ isOpen, onClose }: AccountModalProps) {
  const {
    user,
    profile,
    authError,
    guestSessionsAvailable,
    signIn,
    signUp,
    signOut,
    updateProfile,
    migrateGuestData,
    clearAuthError,
  } = useAuthStore();
  const { userId, isOnline, loadSessions } = useStudyStore();

  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [signUpName, setSignUpName] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [displayName, setDisplayName] = useState(profile?.displayName || 'Student');
  const [className, setClassName] = useState(profile?.className || '');
  const [academicYear, setAcademicYear] = useState(profile?.academicYear || '');
  const [institutionName, setInstitutionName] = useState(profile?.institutionName || '');
  const [courseName, setCourseName] = useState(profile?.courseName || '');
  const [profileBio, setProfileBio] = useState(profile?.profileBio || '');
  const [profileSaved, setProfileSaved] = useState(false);

  const [dataMessage, setDataMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!profile) return;
    setDisplayName(profile.displayName || 'Student');
    setClassName(profile.className || '');
    setAcademicYear(profile.academicYear || '');
    setInstitutionName(profile.institutionName || '');
    setCourseName(profile.courseName || '');
    setProfileBio(profile.profileBio || '');
  }, [profile?.updatedAt, isOpen]);

  if (!isOpen) return null;

  const handleAuthSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    clearAuthError();
    try {
      const ok =
        authMode === 'login'
          ? await signIn(email, password)
          : await signUp(email, password, signUpName);
      if (ok) {
        setEmail('');
        setPassword('');
        setSignUpName('');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveProfile = async () => {
    await updateProfile({
      displayName: displayName.trim() || 'Student',
      className,
      academicYear,
      institutionName,
      courseName,
      profileBio,
    });
    setProfileSaved(true);
    setTimeout(() => setProfileSaved(false), 2000);
  };

  const handleExport = async () => {
    try {
      const payload = await exportStudyData(userId);
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `studyhub-backup-${toLocalDateKey(Date.now())}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setDataMessage({
        type: 'success',
        text: `Exported ${payload.sessionCount} study sessions.`,
      });
    } catch (err) {
      setDataMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to export data.',
      });
    }
  };

  const handleImportFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const result = await importStudyData(userId, text);
      await loadSessions();
      setDataMessage({
        type: 'success',
        text: `Imported ${result.imported} new sessions (${result.skippedDuplicates} duplicates skipped${
          result.invalidCount > 0 ? `, ${result.invalidCount} invalid ignored` : ''
        }).`,
      });
    } catch (err) {
      setDataMessage({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to import JSON file.',
      });
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleMigrateGuest = async () => {
    const count = await migrateGuestData();
    setDataMessage({
      type: 'success',
      text: `Imported ${count} local guest ${count === 1 ? 'session' : 'sessions'} into your account.`,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="account-modal-title"
    >
      <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-xl border border-gray-100 dark:border-gray-800 w-full max-w-xl max-h-[92vh] overflow-y-auto">
        <div className="sticky top-0 bg-white dark:bg-gray-900 px-5 py-4 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between z-10">
          <div className="flex items-center gap-2.5">
            <div
              className="w-8 h-8 rounded-full flex items-center justify-center text-white text-sm font-bold"
              style={{ backgroundColor: profile?.avatarColor || '#10b981' }}
            >
              {(profile?.displayName || 'S').charAt(0).toUpperCase()}
            </div>
            <div>
              <h2
                id="account-modal-title"
                className="font-bold text-gray-800 dark:text-gray-100 text-base"
              >
                Account & Preferences
              </h2>
              <p className="text-xs text-gray-400">
                {user ? user.email : 'Guest / Local Mode'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="p-1.5 rounded-lg text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-800"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-5 space-y-6">
          {/* Guest Migration Banner */}
          {user && guestSessionsAvailable > 0 && (
            <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800">
              <p className="text-xs text-emerald-800 dark:text-emerald-200 font-medium mb-2">
                Found {guestSessionsAvailable} local guest{' '}
                {guestSessionsAvailable === 1 ? 'session' : 'sessions'} on this device.
              </p>
              <button
                type="button"
                onClick={handleMigrateGuest}
                className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 transition"
              >
                Move to My Account
              </button>
            </div>
          )}

          {/* Profile Customization */}
          <section className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-400 flex items-center gap-1.5">
              <UserIcon size={13} /> Student Profile
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label className="text-xs text-gray-500 dark:text-gray-400 sm:col-span-2">
                Display name
                <input
                  type="text" value={displayName} maxLength={60}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Your name in the library"
                  className="mt-1 w-full px-3 py-2 text-sm rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-gray-800 dark:text-gray-100"
                />
              </label>
              <label className="text-xs text-gray-500 dark:text-gray-400">
                Class
                <input
                  type="text" value={className} maxLength={80}
                  onChange={(e) => setClassName(e.target.value)}
                  placeholder="e.g. Class 12, B.Tech CSE"
                  className="mt-1 w-full px-3 py-2 text-sm rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-gray-800 dark:text-gray-100"
                />
              </label>
              <label className="text-xs text-gray-500 dark:text-gray-400">
                Academic year
                <input
                  type="text" value={academicYear} maxLength={40}
                  onChange={(e) => setAcademicYear(e.target.value)}
                  placeholder="e.g. 2026-27, 2nd Year"
                  className="mt-1 w-full px-3 py-2 text-sm rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-gray-800 dark:text-gray-100"
                />
              </label>
              <label className="text-xs text-gray-500 dark:text-gray-400 sm:col-span-2">
                School / college / university
                <input
                  type="text" value={institutionName} maxLength={120}
                  onChange={(e) => setInstitutionName(e.target.value)}
                  placeholder="Your institution"
                  className="mt-1 w-full px-3 py-2 text-sm rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-gray-800 dark:text-gray-100"
                />
              </label>
              <label className="text-xs text-gray-500 dark:text-gray-400 sm:col-span-2">
                Course / stream
                <input
                  type="text" value={courseName} maxLength={100}
                  onChange={(e) => setCourseName(e.target.value)}
                  placeholder="e.g. Science, JEE preparation, Computer Science"
                  className="mt-1 w-full px-3 py-2 text-sm rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-gray-800 dark:text-gray-100"
                />
              </label>
              <label className="text-xs text-gray-500 dark:text-gray-400 sm:col-span-2">
                Short introduction (optional)
                <textarea
                  value={profileBio} maxLength={180} rows={2}
                  onChange={(e) => setProfileBio(e.target.value)}
                  placeholder="What are you studying or working toward?"
                  className="mt-1 w-full resize-y px-3 py-2 text-sm rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-gray-800 dark:text-gray-100"
                />
              </label>
            </div>
            <div className="flex items-center justify-between gap-3">
              <p className="text-[11px] leading-relaxed text-gray-500 dark:text-gray-400">
                Your school, course and introduction stay private unless you enable the profile-sharing switch below.
              </p>
              <button
                type="button" onClick={handleSaveProfile}
                className="shrink-0 px-3.5 py-2 text-sm font-medium rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white transition inline-flex items-center gap-1"
              >
                {profileSaved ? <Check size={15} /> : 'Save profile'}
              </button>
            </div>

            <div className="pt-1">
              <p className="text-xs font-medium text-gray-600 dark:text-gray-300 mb-2">
                3D Character mood, face, hair & outfit
              </p>
              <CharacterCustomizer
                appearance={sanitizeCharacterAppearance(profile?.avatarAppearance)}
                avatarColor={profile?.avatarColor || '#10b981'}
                onChangeAppearance={(nextAppearance) => updateProfile({ avatarAppearance: nextAppearance })}
                onChangeAvatarColor={(color) => updateProfile({ avatarColor: color })}
              />
            </div>
          </section>

          {/* Theme & Graphics */}
          <section className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-400 flex items-center gap-1.5">
              <Sparkles size={13} /> Appearance & 3D
            </h3>

            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'light', label: 'Light', icon: Sun },
                  { id: 'dark', label: 'Dark', icon: Moon },
                  { id: 'system', label: 'System', icon: Monitor },
                ] as const
              ).map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => updateProfile({ theme: id })}
                  className={`py-2 px-3 rounded-xl text-xs font-medium border flex items-center justify-center gap-1.5 transition ${
                    profile?.theme === id
                      ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300'
                      : 'border-gray-200 dark:border-gray-700 text-gray-600 dark:text-gray-300'
                  }`}
                >
                  <Icon size={14} /> {label}
                </button>
              ))}
            </div>

            <label className="flex items-center justify-between text-sm text-gray-700 dark:text-gray-300 cursor-pointer">
              <span>Reduced 3D graphics (battery saver)</span>
              <input
                type="checkbox"
                checked={Boolean(profile?.reducedGraphics)}
                onChange={(e) => updateProfile({ reducedGraphics: e.target.checked })}
                className="w-4 h-4 accent-emerald-500 rounded"
              />
            </label>

            <label className="flex items-center justify-between text-sm text-gray-700 dark:text-gray-300 cursor-pointer">
              <span>Use 2D library view (disable WebGL)</span>
              <input
                type="checkbox"
                checked={Boolean(profile?.disable3D)}
                onChange={(e) => updateProfile({ disable3D: e.target.checked })}
                className="w-4 h-4 accent-emerald-500 rounded"
              />
            </label>
          </section>

          {/* Privacy Controls: all optional data-sharing controls start disabled. */}
          <section className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-400 flex items-center gap-1.5">
              <Shield size={13} /> Sharing & Privacy
            </h3>
            <p className="text-xs leading-relaxed text-gray-500 dark:text-gray-400">
              Your email, password and individual study-session records are never shown to other students. Your library presence, display name/avatar, and live study timer are shown by default; all other sharing options start disabled, and you can hide or show any item at any time.
            </p>
            {user && !isOnline && (
              <div role="status" className="rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-900/20 p-3 text-xs leading-relaxed text-amber-800 dark:text-amber-200">
                You are offline. Privacy changes are saved on this device, but changes to an existing cloud profile cannot reach other students until you reconnect and StudyHub syncs. Your previous cloud sharing choices may remain visible until then.
              </div>
            )}
            <label className="flex items-start justify-between gap-4 text-sm text-gray-700 dark:text-gray-300 cursor-pointer">
              <span><strong className="font-medium">1. Show my presence in the shared library</strong><span className="block text-xs text-gray-500 mt-0.5">Allows you to reserve a seat and appear in the shared virtual room.</span></span>
              <input type="checkbox" checked={profile?.leaderboardOptIn ?? true} onChange={(e) => updateProfile({ leaderboardOptIn: e.target.checked })} className="mt-1 w-4 h-4 accent-emerald-500 rounded" />
            </label>
            <label className="flex items-start justify-between gap-4 text-sm text-gray-700 dark:text-gray-300 cursor-pointer">
              <span><strong className="font-medium">2. Share my display name and avatar</strong><span className="block text-xs text-gray-500 mt-0.5">Turn off to appear as an anonymous student in the room.</span></span>
              <input type="checkbox" checked={profile?.shareDisplayName ?? true} onChange={(e) => updateProfile({ shareDisplayName: e.target.checked })} className="mt-1 w-4 h-4 accent-emerald-500 rounded" />
            </label>
            <label className="flex items-start justify-between gap-4 text-sm text-gray-700 dark:text-gray-300 cursor-pointer">
              <span><strong className="font-medium">3. Share class and college information</strong><span className="block text-xs text-gray-500 mt-0.5">Shows the class, academic year, institution, course and bio entered above.</span></span>
              <input type="checkbox" checked={Boolean(profile?.shareProfileDetails)} onChange={(e) => updateProfile({ shareProfileDetails: e.target.checked })} className="mt-1 w-4 h-4 accent-emerald-500 rounded" />
            </label>
            <label className="flex items-start justify-between gap-4 text-sm text-gray-700 dark:text-gray-300 cursor-pointer">
              <span><strong className="font-medium">4. Share current study status</strong><span className="block text-xs text-gray-500 mt-0.5">Shows whether you are studying or paused above your avatar in the shared library.</span></span>
              <input type="checkbox" checked={Boolean(profile?.shareLiveStatus)} onChange={(e) => updateProfile({ shareLiveStatus: e.target.checked })} className="mt-1 w-4 h-4 accent-emerald-500 rounded" />
            </label>
            <label className="flex items-start justify-between gap-4 text-sm text-gray-700 dark:text-gray-300 cursor-pointer">
              <span><strong className="font-medium">5. Share current study timer</strong><span className="block text-xs text-gray-500 mt-0.5">Shows your live elapsed study timer above your avatar and on your library desk (public by default; uncheck to hide).</span></span>
              <input type="checkbox" checked={profile?.shareStudyTimer ?? true} onChange={(e) => updateProfile({ shareStudyTimer: e.target.checked })} className="mt-1 w-4 h-4 accent-emerald-500 rounded" />
            </label>
            <label className="flex items-start justify-between gap-4 text-sm text-gray-700 dark:text-gray-300 cursor-pointer">
              <span><strong className="font-medium">Share current subject and topic</strong><span className="block text-xs text-gray-500 mt-0.5">Shows the subject and topic above your seated avatar and in the shared library.</span></span>
              <input type="checkbox" checked={Boolean(profile?.shareSubjectTopic)} onChange={(e) => updateProfile({ shareSubjectTopic: e.target.checked })} className="mt-1 w-4 h-4 accent-emerald-500 rounded" />
            </label>
            <label className="flex items-start justify-between gap-4 text-sm text-gray-700 dark:text-gray-300 cursor-pointer">
              <span><strong className="font-medium">6. Share weekly study hours</strong><span className="block text-xs text-gray-500 mt-0.5">Shares aggregate study hours for today and the last 7 days (never raw logs).</span></span>
              <input type="checkbox" checked={Boolean(profile?.shareWeeklyStats)} onChange={(e) => {
                const nextWeekly = e.target.checked;
                const nextAny = nextWeekly || Boolean(profile?.shareMonthlyStats);
                updateProfile({
                  shareWeeklyStats: nextWeekly,
                  shareStudyStats: nextAny,
                  shareSubjectBreakdown: nextAny ? profile?.shareSubjectBreakdown : false,
                  shareTopicBreakdown: nextAny ? profile?.shareTopicBreakdown : false,
                });
              }} className="mt-1 w-4 h-4 accent-emerald-500 rounded" />
            </label>
            <label className="flex items-start justify-between gap-4 text-sm text-gray-700 dark:text-gray-300 cursor-pointer">
              <span><strong className="font-medium">7. Share monthly study hours</strong><span className="block text-xs text-gray-500 mt-0.5">Shares aggregate study hours for current month, previous month, and total.</span></span>
              <input type="checkbox" checked={Boolean(profile?.shareMonthlyStats)} onChange={(e) => {
                const nextMonthly = e.target.checked;
                const nextAny = Boolean(profile?.shareWeeklyStats) || nextMonthly;
                updateProfile({
                  shareMonthlyStats: nextMonthly,
                  shareStudyStats: nextAny,
                  shareSubjectBreakdown: nextAny ? profile?.shareSubjectBreakdown : false,
                  shareTopicBreakdown: nextAny ? profile?.shareTopicBreakdown : false,
                });
              }} className="mt-1 w-4 h-4 accent-emerald-500 rounded" />
            </label>
            <label className={`flex items-start justify-between gap-4 text-sm cursor-pointer ${(profile?.shareWeeklyStats || profile?.shareMonthlyStats) ? 'text-gray-700 dark:text-gray-300' : 'text-gray-400 dark:text-gray-600'}`}>
              <span><strong className="font-medium">8. Share subject-wise study time</strong><span className="block text-xs text-gray-500 dark:text-gray-500 mt-0.5">For example: Physics — 29h. Requires weekly or monthly study hours enabled.</span></span>
              <input type="checkbox" disabled={!(profile?.shareWeeklyStats || profile?.shareMonthlyStats)} checked={Boolean(profile?.shareSubjectBreakdown)} onChange={(e) => updateProfile({ shareSubjectBreakdown: e.target.checked })} className="mt-1 w-4 h-4 accent-emerald-500 rounded" />
            </label>
            <label className={`flex items-start justify-between gap-4 text-sm cursor-pointer ${(profile?.shareWeeklyStats || profile?.shareMonthlyStats) ? 'text-gray-700 dark:text-gray-300' : 'text-gray-400 dark:text-gray-600'}`}>
              <span><strong className="font-medium">9. Share topic-wise study time</strong><span className="block text-xs text-gray-500 dark:text-gray-500 mt-0.5">For example: Physics — Vector: 10h. Requires weekly or monthly study hours enabled.</span></span>
              <input type="checkbox" disabled={!(profile?.shareWeeklyStats || profile?.shareMonthlyStats)} checked={Boolean(profile?.shareTopicBreakdown)} onChange={(e) => updateProfile({ shareTopicBreakdown: e.target.checked })} className="mt-1 w-4 h-4 accent-emerald-500 rounded" />
            </label>
          </section>

          {/* Cloud Account Authentication */}
          <section className="space-y-3 pt-2 border-t border-gray-100 dark:border-gray-800">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-400">
              Cloud Account & Sync
            </h3>

            {!isSupabaseConfigured ? (
              <div className="p-3 rounded-xl bg-gray-50 dark:bg-gray-800 text-xs text-gray-500 dark:text-gray-400">
                Cloud sync is not configured (<code>VITE_SUPABASE_URL</code> and{' '}
                <code>VITE_SUPABASE_PUBLISHABLE_KEY</code> (or legacy{' '}
                <code>VITE_SUPABASE_ANON_KEY</code>) not set). StudyHub is running in full local-first
                mode—all your sessions are saved safely on this device.
              </div>
            ) : user ? (
              <div className="flex items-center justify-between p-3 rounded-xl bg-gray-50 dark:bg-gray-800">
                <div>
                  <p className="text-sm font-medium text-gray-800 dark:text-gray-100">
                    Signed in
                  </p>
                  <p className="text-xs text-gray-500 dark:text-gray-400">{user.email}</p>
                </div>
                <button
                  type="button"
                  onClick={signOut}
                  className="px-3 py-1.5 text-xs font-medium rounded-lg bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400 hover:bg-red-100 inline-flex items-center gap-1.5"
                >
                  <LogOut size={13} /> Sign Out
                </button>
              </div>
            ) : (
              <form onSubmit={handleAuthSubmit} className="space-y-2.5">
                <div className="flex gap-2 mb-2">
                  <button
                    type="button"
                    onClick={() => setAuthMode('login')}
                    className={`flex-1 py-1.5 text-xs font-medium rounded-lg ${
                      authMode === 'login'
                        ? 'bg-emerald-500 text-white'
                        : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300'
                    }`}
                  >
                    Log In
                  </button>
                  <button
                    type="button"
                    onClick={() => setAuthMode('signup')}
                    className={`flex-1 py-1.5 text-xs font-medium rounded-lg ${
                      authMode === 'signup'
                        ? 'bg-emerald-500 text-white'
                        : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300'
                    }`}
                  >
                    Sign Up
                  </button>
                </div>

                {authMode === 'signup' && (
                  <input
                    type="text"
                    required
                    value={signUpName}
                    maxLength={60}
                    onChange={(e) => setSignUpName(e.target.value)}
                    placeholder="Display name"
                    className="w-full px-3 py-2 text-sm rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-gray-800 dark:text-gray-100"
                  />
                )}
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email address"
                  className="w-full px-3 py-2 text-sm rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-gray-800 dark:text-gray-100"
                />
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Password (min 6 chars)"
                  className="w-full px-3 py-2 text-sm rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-gray-800 dark:text-gray-100"
                />

                {authError && (
                  <p className="text-xs text-red-500 flex items-center gap-1">
                    <AlertCircle size={13} /> {authError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting || !isOnline}
                  className="w-full py-2.5 text-sm font-semibold rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white disabled:opacity-50 inline-flex items-center justify-center gap-2"
                >
                  {authMode === 'login' ? <LogIn size={15} /> : <UserPlus size={15} />}
                  {!isOnline
                    ? 'Offline — Connect to Sign In'
                    : submitting
                    ? 'Please wait...'
                    : authMode === 'login'
                    ? 'Log In'
                    : 'Create Account'}
                </button>
              </form>
            )}
          </section>

          {/* Data Backup (Export / Import) */}
          <section className="space-y-2.5 pt-2 border-t border-gray-100 dark:border-gray-800">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-400">
              Data Backup & Safety
            </h3>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handleExport}
                className="py-2.5 px-3 rounded-xl border border-gray-200 dark:border-gray-700 text-xs font-medium text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800 inline-flex items-center justify-center gap-1.5"
              >
                <Download size={14} /> Export JSON
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="py-2.5 px-3 rounded-xl border border-gray-200 dark:border-gray-700 text-xs font-medium text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-800 inline-flex items-center justify-center gap-1.5"
              >
                <Upload size={14} /> Import JSON
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json,.json"
                onChange={handleImportFile}
                className="hidden"
              />
            </div>

            {dataMessage && (
              <p
                className={`text-xs p-2.5 rounded-lg ${
                  dataMessage.type === 'success'
                    ? 'bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-300'
                    : 'bg-red-50 dark:bg-red-900/20 text-red-600 dark:text-red-400'
                }`}
              >
                {dataMessage.text}
              </p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
