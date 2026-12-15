import { describe, expect, it, vi, beforeEach } from 'vitest';

const mocks = vi.hoisted(() => {
  let authCallback: ((event: string, session: unknown) => void) | null = null;
  const sessionUser = {
    id: 'user-tab-resume-1',
    email: 'student@studyhub.app',
    user_metadata: { display_name: 'Tab Tester' },
  };
  return {
    sessionUser,
    setAuthCallback: (cb: (event: string, session: unknown) => void) => {
      authCallback = cb;
    },
    emitAuth: (event: string, session: unknown) => {
      authCallback?.(event, session);
    },
  };
});

vi.mock('../lib/supabase', () => ({
  isSupabaseConfigured: true,
  supabase: {
    auth: {
      getSession: vi.fn(async () => ({
        data: { session: { user: mocks.sessionUser } },
        error: null,
      })),
      onAuthStateChange: vi.fn((cb: (event: string, session: unknown) => void) => {
        mocks.setAuthCallback(cb);
        return { data: { subscription: { unsubscribe: vi.fn() } } };
      }),
    },
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          maybeSingle: vi.fn(async () => ({ data: null, error: null })),
          order: vi.fn(() => ({
            limit: vi.fn(async () => ({ data: [], error: null })),
          })),
        })),
      })),
    })),
    rpc: vi.fn(async () => ({ data: [{ applied: true, remote_updated_at: Date.now() }], error: null })),
  },
}));

import { db } from '../db/database';
import { useAuthStore } from '../stores/useAuthStore';
import { useStudyStore } from '../stores/useStudyStore';

describe('Auth browser-tab resume stability', () => {
  beforeEach(async () => {
    await db.preferences.clear();
    await db.sessions.clear();
    await useAuthStore.getState().initializeAuth();
  });

  it('does not toggle isLoading or unmount app when SIGNED_IN / TOKEN_REFRESHED fires for the active user', async () => {
    expect(useStudyStore.getState().userId).toBe(mocks.sessionUser.id);
    expect(useStudyStore.getState().isLoading).toBe(false);

    const loadingTransitions: boolean[] = [];
    const unsubscribe = useStudyStore.subscribe((state) => {
      loadingTransitions.push(state.isLoading);
    });
    const switchSpy = vi.spyOn(useStudyStore.getState(), 'switchUser');

    mocks.emitAuth('SIGNED_IN', { user: { ...mocks.sessionUser } });
    mocks.emitAuth('TOKEN_REFRESHED', { user: { ...mocks.sessionUser } });
    await new Promise((r) => setTimeout(r, 30));

    expect(switchSpy).not.toHaveBeenCalled();
    expect(loadingTransitions).not.toContain(true);
    expect(useStudyStore.getState().userId).toBe(mocks.sessionUser.id);

    // Genuine account change should still switch the active study store user
    mocks.emitAuth('SIGNED_IN', {
      user: {
        id: 'user-tab-resume-2',
        email: 'second@studyhub.app',
        user_metadata: { display_name: 'Second' },
      },
    });
    await new Promise((r) => setTimeout(r, 30));
    expect(useStudyStore.getState().userId).toBe('user-tab-resume-2');

    unsubscribe();
    switchSpy.mockRestore();
  });
});
