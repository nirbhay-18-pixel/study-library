import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export interface SupabaseEnvInput {
  VITE_SUPABASE_URL?: string;
  VITE_SUPABASE_PUBLISHABLE_KEY?: string;
  VITE_SUPABASE_ANON_KEY?: string;
  NEXT_PUBLIC_SUPABASE_URL?: string;
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?: string;
  NEXT_PUBLIC_SUPABASE_ANON_KEY?: string;
  fallbackUrl?: string;
  fallbackKey?: string;
}

function cleanEnvValue(value: unknown): string {
  if (typeof value !== 'string') return '';
  let clean = value.trim();
  if (
    (clean.startsWith('"') && clean.endsWith('"')) ||
    (clean.startsWith("'") && clean.endsWith("'"))
  ) {
    clean = clean.slice(1, -1).trim();
  }
  return clean;
}

function isValidHttpSupabaseUrl(candidate: string): string | null {
  if (!candidate || candidate.includes('your-project-id')) return null;
  const withScheme =
    !/^https?:\/\//i.test(candidate) && candidate.includes('.supabase.')
      ? `https://${candidate}`
      : candidate;
  try {
    const parsed = new URL(withScheme);
    if (parsed.protocol !== 'https:' || !parsed.hostname) return null;
    return withScheme.replace(/\/+$/, '');
  } catch {
    return null;
  }
}

function isValidPublicKey(candidate: string): boolean {
  return Boolean(
    candidate &&
      !candidate.startsWith('sb_secret_') &&
      !candidate.includes('your-supabase-') &&
      !candidate.includes('your-anon-')
  );
}

export function resolveSupabaseConfig(env: SupabaseEnvInput): {
  url: string;
  key: string;
  isConfigured: boolean;
} {
  const urlCandidates = [
    env.VITE_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.fallbackUrl,
  ];
  let resolvedUrl = '';
  for (const raw of urlCandidates) {
    const valid = isValidHttpSupabaseUrl(cleanEnvValue(raw));
    if (valid) {
      resolvedUrl = valid;
      break;
    }
  }

  const keyCandidates = [
    env.VITE_SUPABASE_PUBLISHABLE_KEY,
    env.VITE_SUPABASE_ANON_KEY,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    env.fallbackKey,
  ];
  let resolvedKey = '';
  for (const raw of keyCandidates) {
    const cleaned = cleanEnvValue(raw);
    if (isValidPublicKey(cleaned)) {
      resolvedKey = cleaned;
      break;
    }
  }

  return {
    url: resolvedUrl,
    key: resolvedKey,
    isConfigured: Boolean(resolvedUrl && resolvedKey),
  };
}

const buildFallbackUrl =
  typeof __STUDYHUB_SUPABASE_URL__ !== 'undefined' ? __STUDYHUB_SUPABASE_URL__ : undefined;
const buildFallbackKey =
  typeof __STUDYHUB_SUPABASE_KEY__ !== 'undefined' ? __STUDYHUB_SUPABASE_KEY__ : undefined;

const metaEnv = (import.meta.env ?? {}) as Partial<SupabaseEnvInput>;

const resolved = resolveSupabaseConfig({
  VITE_SUPABASE_URL: metaEnv.VITE_SUPABASE_URL,
  VITE_SUPABASE_PUBLISHABLE_KEY: metaEnv.VITE_SUPABASE_PUBLISHABLE_KEY,
  VITE_SUPABASE_ANON_KEY: metaEnv.VITE_SUPABASE_ANON_KEY,
  NEXT_PUBLIC_SUPABASE_URL: metaEnv.NEXT_PUBLIC_SUPABASE_URL,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: metaEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: metaEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  fallbackUrl: buildFallbackUrl,
  fallbackKey: buildFallbackKey,
});

export const isSupabaseConfigured = resolved.isConfigured;

const canUseRealtimeWorker =
  typeof window !== 'undefined' &&
  typeof Worker !== 'undefined' &&
  typeof Blob !== 'undefined' &&
  typeof URL !== 'undefined' &&
  typeof URL.createObjectURL === 'function';

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(resolved.url, resolved.key, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
      realtime: {
        worker: canUseRealtimeWorker,
      },
    })
  : null;
