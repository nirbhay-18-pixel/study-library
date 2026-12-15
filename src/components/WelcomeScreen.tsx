import { useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Cloud,
  GraduationCap,
  Loader2,
  LockKeyhole,
  LogIn,
  UserPlus,
  UserRound,
  Users,
} from 'lucide-react';
import { useAuthStore } from '../stores/useAuthStore';

type AuthMode = 'login' | 'signup';

interface WelcomeScreenProps {
  onContinueAsGuest: () => void;
  onAuthenticated: () => void;
}

export default function WelcomeScreen({
  onContinueAsGuest,
  onAuthenticated,
}: WelcomeScreenProps) {
  const { signIn, signUp, initializeAuth, authError, clearAuthError } = useAuthStore();
  const [mode, setMode] = useState<AuthMode | null>(null);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const openAuthForm = (nextMode: AuthMode) => {
    clearAuthError();
    setMessage(null);
    setMode(nextMode);
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!mode || submitting) return;

    setSubmitting(true);
    clearAuthError();
    setMessage(null);

    try {
      const succeeded = mode === 'login'
        ? await signIn(email, password)
        : await signUp(email, password, displayName);

      if (!succeeded) return;

      // Re-read the persisted Supabase session so this screen only closes when
      // authentication is complete. With email confirmation enabled, signup
      // can succeed before a session exists.
      await initializeAuth();
      const authenticatedUser = useAuthStore.getState().user;

      if (authenticatedUser) {
        onAuthenticated();
      } else if (mode === 'signup') {
        setMessage('Your account was created. Check your email to verify it, then sign in here.');
      } else {
        setMessage('Your sign-in was accepted, but no active session was found. Please try again.');
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Something went wrong. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-amber-50 via-orange-50 to-emerald-50 dark:from-gray-950 dark:via-gray-900 dark:to-gray-900 flex items-center justify-center px-4 py-8">
      <main className="w-full max-w-5xl grid md:grid-cols-[1.1fr_0.9fr] overflow-hidden rounded-[28px] border border-white/70 dark:border-gray-700 bg-white/90 dark:bg-gray-900/90 shadow-2xl shadow-amber-900/10 backdrop-blur">
        <section className="relative flex flex-col justify-between gap-10 bg-gradient-to-br from-amber-500 via-orange-500 to-emerald-600 p-7 text-white sm:p-10">
          <div className="absolute -right-20 -top-20 h-64 w-64 rounded-full border border-white/20" />
          <div className="absolute -bottom-28 -left-20 h-72 w-72 rounded-full border border-white/15" />

          <div className="relative">
            <div className="mb-10 inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-white/20 shadow-lg shadow-orange-900/10 ring-1 ring-white/30">
              <BookOpen size={25} />
            </div>
            <p className="mb-3 text-xs font-bold uppercase tracking-[0.22em] text-white/75">Your study space</p>
            <h1 className="max-w-md text-4xl font-black tracking-tight sm:text-5xl">StudyHub</h1>
            <p className="mt-4 max-w-md text-base leading-7 text-white/90 sm:text-lg">
              Focus on your goals, keep your progress, and study alongside a community.
            </p>
          </div>

          <div className="relative grid gap-4 text-sm text-white/95">
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15"><GraduationCap size={18} /></span>
              Track your study time and progress
            </div>
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15"><Users size={18} /></span>
              Meet other students in the shared library
            </div>
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15"><Cloud size={18} /></span>
              Sync your sessions when you sign in
            </div>
          </div>
        </section>

        <section className="flex min-h-[520px] flex-col justify-center p-6 sm:p-10">
          {mode === null ? (
            <>
              <div className="mb-8">
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-600 dark:text-emerald-400">Welcome</p>
                <h2 className="mt-2 text-2xl font-bold tracking-tight text-gray-900 dark:text-white sm:text-3xl">
                  How would you like to continue?
                </h2>
                <p className="mt-2 text-sm leading-6 text-gray-500 dark:text-gray-400">
                  Choose an option to enter your StudyHub workspace.
                </p>
              </div>

              <div className="space-y-3">
                <button
                  type="button"
                  onClick={() => openAuthForm('login')}
                  className="group flex w-full items-center gap-4 rounded-2xl border border-gray-200 bg-white p-4 text-left transition hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-lg hover:shadow-emerald-900/5 dark:border-gray-700 dark:bg-gray-800 dark:hover:border-emerald-700"
                >
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-300"><LogIn size={21} /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold text-gray-900 dark:text-white">Sign in</span>
                    <span className="mt-0.5 block text-xs text-gray-500 dark:text-gray-400">I already have an account</span>
                  </span>
                  <ArrowRight size={18} className="text-gray-400 transition group-hover:translate-x-1 group-hover:text-emerald-600" />
                </button>

                <button
                  type="button"
                  onClick={() => openAuthForm('signup')}
                  className="group flex w-full items-center gap-4 rounded-2xl border border-gray-200 bg-white p-4 text-left transition hover:-translate-y-0.5 hover:border-orange-300 hover:shadow-lg hover:shadow-orange-900/5 dark:border-gray-700 dark:bg-gray-800 dark:hover:border-orange-700"
                >
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-orange-600 dark:bg-orange-900/30 dark:text-orange-300"><UserPlus size={21} /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold text-gray-900 dark:text-white">Create an account</span>
                    <span className="mt-0.5 block text-xs text-gray-500 dark:text-gray-400">Save and sync my study progress</span>
                  </span>
                  <ArrowRight size={18} className="text-gray-400 transition group-hover:translate-x-1 group-hover:text-orange-600" />
                </button>

                <button
                  type="button"
                  onClick={onContinueAsGuest}
                  className="group flex w-full items-center gap-4 rounded-2xl border border-gray-200 bg-gray-50 p-4 text-left transition hover:-translate-y-0.5 hover:border-gray-300 hover:bg-white hover:shadow-lg hover:shadow-gray-900/5 dark:border-gray-700 dark:bg-gray-800/70 dark:hover:bg-gray-800"
                >
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gray-200 text-gray-700 dark:bg-gray-700 dark:text-gray-200"><UserRound size={21} /></span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-bold text-gray-900 dark:text-white">Continue as guest</span>
                    <span className="mt-0.5 block text-xs text-gray-500 dark:text-gray-400">Try StudyHub without an account</span>
                  </span>
                  <ArrowRight size={18} className="text-gray-400 transition group-hover:translate-x-1" />
                </button>
              </div>

              <div className="mt-6 flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-xs leading-5 text-amber-900 dark:bg-amber-900/20 dark:text-amber-200">
                <LockKeyhole size={15} className="mt-0.5 shrink-0" />
                Guest study data stays on this device. Sign in to sync your sessions and reserve a shared library desk.
              </div>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => { setMode(null); setMessage(null); clearAuthError(); }}
                className="mb-7 inline-flex w-fit items-center gap-2 text-sm font-medium text-gray-500 transition hover:text-gray-900 dark:text-gray-400 dark:hover:text-white"
              >
                <ArrowLeft size={16} /> Back to options
              </button>

              <div className="mb-6">
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-600 dark:text-emerald-400">{mode === 'login' ? 'Welcome back' : 'Get started'}</p>
                <h2 className="mt-2 text-2xl font-bold text-gray-900 dark:text-white">
                  {mode === 'login' ? 'Sign in to StudyHub' : 'Create your account'}
                </h2>
                <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">
                  {mode === 'login' ? 'Continue where you left off.' : 'Your study progress can sync across your devices.'}
                </p>
              </div>

              <form onSubmit={handleSubmit} className="space-y-3.5">
                {mode === 'signup' && (
                  <label className="block text-xs font-medium text-gray-600 dark:text-gray-300">
                    Display name
                    <input
                      type="text"
                      value={displayName}
                      onChange={(event) => setDisplayName(event.target.value)}
                      maxLength={60}
                      required
                      autoComplete="name"
                      placeholder="Your name"
                      className="mt-1.5 w-full rounded-xl border border-gray-200 bg-gray-50 px-3.5 py-3 text-sm text-gray-900 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 dark:border-gray-700 dark:bg-gray-800 dark:text-white"
                    />
                  </label>
                )}
                <label className="block text-xs font-medium text-gray-600 dark:text-gray-300">
                  Email address
                  <input
                    type="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    required
                    autoComplete="email"
                    placeholder="you@example.com"
                    className="mt-1.5 w-full rounded-xl border border-gray-200 bg-gray-50 px-3.5 py-3 text-sm text-gray-900 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 dark:border-gray-700 dark:bg-gray-800 dark:text-white"
                  />
                </label>
                <label className="block text-xs font-medium text-gray-600 dark:text-gray-300">
                  Password
                  <input
                    type="password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    required
                    minLength={6}
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    placeholder="At least 6 characters"
                    className="mt-1.5 w-full rounded-xl border border-gray-200 bg-gray-50 px-3.5 py-3 text-sm text-gray-900 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 dark:border-gray-700 dark:bg-gray-800 dark:text-white"
                  />
                </label>

                {(authError || message) && (
                  <p role="status" className={`rounded-xl px-3 py-2.5 text-xs leading-5 ${authError ? 'bg-red-50 text-red-700 dark:bg-red-900/20 dark:text-red-300' : 'bg-emerald-50 text-emerald-800 dark:bg-emerald-900/20 dark:text-emerald-300'}`}>
                    {authError || message}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-bold text-white shadow-lg shadow-emerald-700/15 transition hover:bg-emerald-700 disabled:cursor-wait disabled:opacity-60"
                >
                  {submitting ? <Loader2 size={17} className="animate-spin" /> : mode === 'login' ? <LogIn size={17} /> : <UserPlus size={17} />}
                  {submitting ? 'Please wait...' : mode === 'login' ? 'Sign in' : 'Create account'}
                </button>
              </form>

              <p className="mt-5 text-center text-xs text-gray-500 dark:text-gray-400">
                {mode === 'login' ? "Don't have an account?" : 'Already registered?'}{' '}
                <button
                  type="button"
                  onClick={() => openAuthForm(mode === 'login' ? 'signup' : 'login')}
                  className="font-semibold text-emerald-700 hover:underline dark:text-emerald-400"
                >
                  {mode === 'login' ? 'Create one' : 'Sign in'}
                </button>
              </p>
            </>
          )}
        </section>
      </main>
      <p className="mt-5 text-center text-[11px] text-gray-500 dark:text-gray-500">
        StudyHub · Your progress, your pace.
      </p>
    </div>
  );
}
