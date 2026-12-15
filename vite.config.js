import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

function sanitizeEnvValue(val) {
  if (typeof val !== 'string') return '';
  let clean = val.trim();
  if (
    (clean.startsWith('"') && clean.endsWith('"')) ||
    (clean.startsWith("'") && clean.endsWith("'"))
  ) {
    clean = clean.slice(1, -1).trim();
  }
  return clean;
}

function pickFirstValid(candidates, predicate) {
  for (const raw of candidates) {
    const val = sanitizeEnvValue(raw);
    if (val && predicate(val)) return val;
  }
  return '';
}

export default defineConfig(({ mode }) => {
  const loadedEnv = loadEnv(mode, process.cwd(), '');
  const env = { ...loadedEnv, ...process.env };

  // Support Vite vars (VITE_*), Vercel/Next integration vars (NEXT_PUBLIC_*),
  // and Vercel Supabase Integration public URL / anon / publishable keys.
  // Never read or bundle SUPABASE_SERVICE_ROLE_KEY or any sb_secret_ key.
  const resolvedSupabaseUrl = pickFirstValid(
    [env.VITE_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_URL],
    (v) => !v.includes('your-project-id')
  );
  const resolvedSupabaseKey = pickFirstValid(
    [
      env.VITE_SUPABASE_PUBLISHABLE_KEY,
      env.VITE_SUPABASE_ANON_KEY,
      env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
      env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
      env.SUPABASE_PUBLISHABLE_KEY,
      env.SUPABASE_ANON_KEY,
    ],
    (v) =>
      !v.startsWith('sb_secret_') &&
      !v.includes('your-supabase-') &&
      !v.includes('your-anon-')
  );

  return {
    envPrefix: ['VITE_', 'NEXT_PUBLIC_'],
    define: {
      __STUDYHUB_SUPABASE_URL__: JSON.stringify(resolvedSupabaseUrl),
      __STUDYHUB_SUPABASE_KEY__: JSON.stringify(resolvedSupabaseKey),
    },
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        strategies: 'generateSW',
        filename: 'sw.js',
        registerType: 'autoUpdate',
        injectRegister: null,
        manifest: false,
        includeAssets: ['icon.svg', 'manifest.webmanifest'],
        workbox: {
          globPatterns: ['**/*.{js,css,html,ico,png,svg,webmanifest,json,woff,woff2}'],
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [/^\/api\//],
          cleanupOutdatedCaches: true,
          clientsClaim: true,
          skipWaiting: true,
          runtimeCaching: [
            {
              // Authentication, database, and Realtime must never be served from a stale cache.
              urlPattern: /^https:\/\/[^/]+\.supabase\.co\/.*/i,
              handler: 'NetworkOnly',
            },
          ],
        },
      }),
    ],
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules')) {
              if (
                id.includes('three/examples') ||
                id.includes('three/build') ||
                id.includes('/three/') ||
                id.includes('\\three\\')
              ) {
                return 'vendor-three';
              }
              if (id.includes('@react-three/fiber')) {
                return 'vendor-r3f';
              }
              if (id.includes('@supabase/')) {
                return 'vendor-supabase';
              }
              if (id.includes('dexie')) {
                return 'vendor-dexie';
              }
              if (id.includes('lucide-react')) {
                return 'vendor-icons';
              }
              if (
                id.includes('react-dom') ||
                id.includes('/react/') ||
                id.includes('\\react\\') ||
                id.includes('zustand')
              ) {
                return 'vendor-react';
              }
            }
          },
        },
      },
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
      strictPort: true,
      hmr: { port: 3000 },
    },
  };
});
