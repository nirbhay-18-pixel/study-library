import { describe, expect, it } from 'vitest';
import { resolveSupabaseConfig } from '../lib/supabase';

describe('Supabase environment variable resolution for Vercel & Vite', () => {
  it('supports standard VITE_SUPABASE_* variables and legacy VITE_SUPABASE_ANON_KEY', () => {
    const publishable = resolveSupabaseConfig({
      VITE_SUPABASE_URL: 'https://myproj.supabase.co',
      VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_abc123',
    });
    expect(publishable).toEqual({
      url: 'https://myproj.supabase.co',
      key: 'sb_publishable_abc123',
      isConfigured: true,
    });

    const anon = resolveSupabaseConfig({
      VITE_SUPABASE_URL: 'https://myproj.supabase.co/',
      VITE_SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.test',
    });
    expect(anon).toEqual({
      url: 'https://myproj.supabase.co',
      key: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.test',
      isConfigured: true,
    });
  });

  it('supports Vercel Supabase integration NEXT_PUBLIC_* and fallback variables', () => {
    const vercelNextPublic = resolveSupabaseConfig({
      NEXT_PUBLIC_SUPABASE_URL: 'https://vercelproj.supabase.co',
      NEXT_PUBLIC_SUPABASE_ANON_KEY: 'eyJ_vercel_anon_key',
    });
    expect(vercelNextPublic).toEqual({
      url: 'https://vercelproj.supabase.co',
      key: 'eyJ_vercel_anon_key',
      isConfigured: true,
    });

    const vercelUnprefixedFallback = resolveSupabaseConfig({
      fallbackUrl: 'https://unprefixed.supabase.co',
      fallbackKey: 'sb_publishable_unprefixed',
    });
    expect(vercelUnprefixedFallback).toEqual({
      url: 'https://unprefixed.supabase.co',
      key: 'sb_publishable_unprefixed',
      isConfigured: true,
    });
  });

  it('cleans quotes/whitespace/missing scheme and rejects placeholders or secret keys', () => {
    const messyCopyPaste = resolveSupabaseConfig({
      VITE_SUPABASE_URL: '  "myproj.supabase.co/"  ',
      VITE_SUPABASE_PUBLISHABLE_KEY: " 'sb_publishable_trimmed_key' ",
    });
    expect(messyCopyPaste).toEqual({
      url: 'https://myproj.supabase.co',
      key: 'sb_publishable_trimmed_key',
      isConfigured: true,
    });

    const placeholder = resolveSupabaseConfig({
      VITE_SUPABASE_URL: 'https://your-project-id.supabase.co',
      VITE_SUPABASE_PUBLISHABLE_KEY: 'your-supabase-publishable-key',
    });
    expect(placeholder.isConfigured).toBe(false);

    const secretBlocked = resolveSupabaseConfig({
      VITE_SUPABASE_URL: 'https://myproj.supabase.co',
      VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_secret_never_expose_in_client',
    });
    expect(secretBlocked.isConfigured).toBe(false);
  });
});
