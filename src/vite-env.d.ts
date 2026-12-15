/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string;
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string;
  /** Legacy key name retained for existing deployments. */
  readonly VITE_SUPABASE_ANON_KEY?: string;
  /** Vercel / Supabase integration public variables. */
  readonly NEXT_PUBLIC_SUPABASE_URL?: string;
  readonly NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?: string;
  readonly NEXT_PUBLIC_SUPABASE_ANON_KEY?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

declare const __STUDYHUB_SUPABASE_URL__: string | undefined;
declare const __STUDYHUB_SUPABASE_KEY__: string | undefined;
