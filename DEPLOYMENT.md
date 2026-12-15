# Publish StudyHub for students anywhere

The Vite development address (for example `http://172.20.x.x:3000`) is a local-network address. It cannot be used by students 100 km or 10,000 km away. For global access, publish the frontend to an HTTPS host and connect every copy to the same Supabase project.

## 1. Prepare Supabase

1. Create a Supabase project.
2. In **Project Settings → API**, copy the Project URL and the public anon/publishable key.
3. In **SQL Editor**, run the complete `supabase/schema.sql` file from this project (and optionally `supabase/extend-library-desk-lease.sql` afterwards to extend desk leases from 45 seconds to 5 minutes for backgrounded mobile/browser tabs). When updating an existing StudyHub database that already ran an earlier schema, also run `supabase/fix-reserve-library-desk.sql` once; it repairs the desk-reservation function so the primary-key conflict target is unambiguous.
4. In **Authentication → Providers**, enable Email. The current app uses email/password sign-in. When no existing session is found, the app shows the welcome screen with Sign in, Create an account and Continue as guest.
5. In **Authentication → URL Configuration**, set the Site URL to your deployed HTTPS StudyHub address and add that address to the redirect URL allow list. Add `http://localhost:3000/**` for local development if needed.
6. For a quick test, configure email confirmation according to your preference. With confirmation enabled, students must verify their address before they can sign in.

Do not put the Supabase `service_role` key in the frontend. Only the public anon/publishable key belongs in a `VITE_` environment variable.

## 2. Deploy the website

### Vercel

- **Option A — Git integration:** Push this project to GitHub/GitLab/Bitbucket and import it in Vercel (Framework Preset: **Vite**, Build Command: `npm run build`, Output Directory: `dist` — preconfigured in `vercel.json`).
- **Option B — Direct CLI deploy from `studyhub/`:** Run `npx vercel` to link/preview, then add your Supabase variables (`npx vercel env add VITE_SUPABASE_URL production` and `npx vercel env add VITE_SUPABASE_PUBLISHABLE_KEY production`), and run `npx vercel --prod`.
- **Required environment variables:** Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in **Project Settings → Environment Variables** (or retain `VITE_SUPABASE_ANON_KEY` for legacy setups). If you connected Supabase via the **Vercel Supabase Integration**, its `NEXT_PUBLIC_SUPABASE_*` and `SUPABASE_URL` / `SUPABASE_ANON_KEY` / `SUPABASE_PUBLISHABLE_KEY` public variables are also detected automatically at build time.
- **Important:** Redeploy after setting environment variables or connecting the Supabase integration because Vite embeds public environment values into the bundle during build. Also add your deployed `https://<your-app>.vercel.app/**` URL to Supabase **Authentication → URL Configuration** (Site URL + Redirect URLs).
- **PWA & routing:** `vercel.json` configures SPA fallback rewrites, security headers, immutable caching for hashed `/assets/*` and `/workbox-*.js`, and `max-age=0, must-revalidate` for `/sw.js` and `/manifest.webmanifest`.

### Netlify or Cloudflare Pages

- Build command: `npm run build`
- Publish/output directory: `dist`
- Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` (or retain the legacy `VITE_SUPABASE_ANON_KEY`).
- The included `public/_redirects` file supplies an SPA fallback for Netlify-compatible hosts.

## 3. Test with two different networks

1. Open the deployed HTTPS URL on your computer and create Account A.
2. Open the same HTTPS URL on a phone using mobile data (Wi-Fi disabled) and create Account B.
3. Both accounts should enter the Shared 3D Study Library and reserve different desks.
4. Confirm that each account sees the other's occupied desk and student card.
5. In Account A → Sharing & Privacy, enable **Share current study status and timer**. Start a study session. Account B should see the studying/paused label and timer.
6. Enable **Share weekly and monthly study totals**. Account B can open Account A's student profile and view Last 7 days and This month.
7. Enable **Also share subject / topic hour breakdown**. Account B should now see subject/topic hour totals. Turn it off again and confirm the breakdown is no longer returned.
8. Turn each sharing permission OFF while online and confirm the corresponding profile/current-status/statistics data becomes private. Also test an offline preference change and confirm the Account screen warns that cloud visibility will change only after reconnection and sync. The student can still use their own timer and private history.

## 4. Data-sharing rules

Library presence, display name/avatar, and the live study timer are public by default so students entering the room see active timers immediately, and anyone can hide them anytime in Account → Sharing & Privacy or Library Controls. All other sharing switches start OFF: education details, live studying/paused label, current subject/topic, weekly/monthly aggregates, and subject/topic breakdowns are separate opt-in consent choices. Raw study-session rows remain owner-only; the aggregate RPC returns only period totals and optional grouped subject/topic totals after checking the account's current consent and active library presence.

The shared room is one room per Supabase project and supports up to 160 occupied desks. Desk reservations are handled via atomic 45-second PostgreSQL leases renewed every 20 seconds, while live walking positions, rotation, sitting/standing state, and Book/Lecture mode are synchronized via Supabase Realtime Presence and throttled Broadcast.

## 5. Before inviting students

- Run `npm run typecheck` and `npm run build` locally.
- Use two separate accounts and at least two different network connections.
- Confirm privacy switches begin OFF on a newly created account.
- Confirm existing accounts have their old implicit subject/topic sharing migrated OFF after re-running the schema.
- Test a sign-out, a browser close, a temporary network loss and a return to the room. An abandoned desk should disappear when its lease expires.
