# StudyHub

StudyHub is an offline-first study timer and progress dashboard. Study sessions are stored locally in IndexedDB. Supabase adds cloud accounts, cross-device sync and the shared virtual library.

## Highlights

- Offline-first timer, dashboard, history, JSON backup and restore.
- Third-person 3D library with 360° camera orbit, close zoom, walking controls, desk reservations, and Book/Lecture desk modes.
- Dynamically expanding library: starts with 8 seats, adds seats as students arrive, and supports up to 160 seats per shared room.
- Student profiles with display name, class/year, school/college, course/stream and an optional short introduction.
- Consent-based sharing for education profile details, current study status/timer, current subject/topic, weekly/monthly totals and subject/topic hour breakdowns.
- Private study-session records: other students never receive raw session rows.

## Requirements

- Node.js 20 or newer (Node.js 22 LTS recommended)
- npm
- Modern browser with IndexedDB; WebGL recommended for the 3D library (a 2D fallback is available)

## Run locally

```bash
npm install
npm run typecheck
npm run dev
```

Without Supabase credentials the app runs in local-only mode. Study records stay in the current browser profile; clearing browser site data removes local records, so export periodic backups from Account & Preferences.

## Global multiplayer setup

For students 100 km or 10,000 km away to join the same library, the app must be deployed to a public HTTPS hosting service and connected to one shared Supabase project. A private LAN address such as `172.20.x.x:3000` is only reachable on that network; it is not a public website.

1. Create one Supabase project.
2. Copy `.env.example` to `.env.local` for local testing.
3. Set `VITE_SUPABASE_URL` to the Supabase project's HTTPS URL.
4. Set `VITE_SUPABASE_PUBLISHABLE_KEY` to the project's public publishable key. Existing deployments may continue using `VITE_SUPABASE_ANON_KEY`.
5. Open the Supabase SQL Editor and run the complete `supabase/schema.sql` file. Re-run it when upgrading an existing StudyHub database; the script includes additive migrations and resets old implicit sharing defaults to OFF.
6. In Supabase Authentication, enable the Email provider (the current app's sign-in form uses email/password). Set the Authentication Site URL and redirect allow list to include your deployed HTTPS StudyHub URL; add `http://localhost:3000/**` for local development if needed. Configure email confirmation to match your preferred sign-up flow.
7. Deploy the Vite app to a public host such as Vercel, Netlify or Cloudflare Pages. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in that host's build environment (or retain `VITE_SUPABASE_ANON_KEY` for an existing setup). Use `npm run build` as the build command and `dist` as the output directory.
8. Share the resulting HTTPS URL. Every student must use that same URL, sign in to an account, and connect to the same Supabase project.

The included `vercel.json` and `public/_redirects` files provide SPA route fallbacks for common static hosts. Rebuild after changing environment variables because Vite embeds `VITE_` values in the client bundle.

**Never put a Supabase service-role key in `.env.local`, a hosting `VITE_` variable, or the browser bundle.** Use only the public anon/publishable key in the frontend. The SQL schema relies on RLS and authenticated, identity-bound RPCs for writes. Do not disable Row Level Security.

### What is shared in the library

The shared room is global to the Supabase project: authenticated students see active desk reservations, live Book/Lecture desk mode, and the privacy-filtered occupant cards from other signed-in students. Desk reservations are atomic 45-second leases renewed every 20 seconds. A disconnected client releases its desk when possible; otherwise the lease expires automatically. Each account can hold one seat at a time. Capacity starts at 8 seats, expands in 4-seat rows as occupancy grows, and supports up to 160 seats.

Ephemeral walking coordinates, avatar rotation, movement state, and sitting/standing transitions are synchronized using Supabase Realtime Presence and throttled Broadcast events (~10 Hz while moving), interpolated smoothly on remote clients, and cleaned up automatically when users leave or disconnect. Ephemeral movement frames are never written to the permanent database.

### Profile and privacy controls

Open Account & Preferences → Student Profile to set your display name, avatar color, class, academic year, institution, course/stream, and optional short introduction. These education details are not shared until **Share class and college information** is enabled.

Library presence, display name/avatar, and live study timer are public by default (and can be hidden anytime); all other sharing controls start OFF by default:

- **1. Show my presence in the shared library:** permits reserving a seat and appearing in the room (on by default).
- **2. Share my display name and avatar:** turn off to appear as `Anonymous Student` (on by default).
- **3. Share class and college information:** shares class, academic year, institution, course, and bio.
- **4. Share current study status:** shares whether you are studying, paused, or idle.
- **5. Share current study timer:** shares your live elapsed session duration (on by default; uncheck or toggle **Hidden** in Library Controls to hide).
- **Share current subject and topic:** shares the subject/topic currently entered in your timer.
- **6. Share weekly study hours:** permits aggregate totals for today and the last 7 days.
- **7. Share monthly study hours:** permits aggregate totals for the current month, previous month, and total recorded study time.
- **8. Share subject-wise study time:** separate opt-in requiring weekly or monthly hours enabled.
- **9. Share topic-wise study time:** separate opt-in requiring weekly or monthly hours enabled (e.g., “Physics — Vector: 10h”).

Other students never get direct SELECT access to your `study_sessions` rows. A server-side RPC checks your consent and returns only aggregated weekly/monthly totals; it returns subject/topic totals only when the second consent is enabled. The analytics panel is available while the student has an active library presence. When online, turning a permission OFF updates the profile and redacts the shared desk fields; statistics are refused as soon as the server receives the change. If a student is offline, the change is saved locally and takes effect for other students after reconnection and cloud sync; the Account screen warns about this delay.

Your display name and avatar are shown to signed-in library members while **Show me in the shared library** is enabled. Turn that switch OFF to remove your desk presence. Email, password, private notes and individual session timestamps are not displayed to other students.

## 3D library controls

- WASD / arrow keys or the on-screen D-pad: walk relative to the camera.
- Click and drag directly on the 3D scene: rotate the third-person follow camera through 360° around your character. Pointer capture keeps the drag active even when the cursor briefly leaves the scene.
- Drag vertically: adjust camera pitch.
- Mouse wheel or two-finger pinch: zoom. The **Reset View** button restores the default follow angle and zoom.
- Walk near an available desk and select **Sit at Desk**. Leave the desk to return to walking.
- Choose **Book** or **Lecture** while seated.
- Library tab opens in a viewport-filling immersive mode; the page scroll is locked while it is active. Use **Exit Fullscreen** or Escape to return. On secure origins, click Fullscreen again after leaving immersive mode to request native browser fullscreen; browser chrome may still require F11.

## Production and offline verification

```bash
npm run typecheck
npm run build
npm run preview
```

Open the preview URL once while online so the PWA service worker can install and cache production assets. Then use browser developer tools to switch to Offline and reload. The local timer, IndexedDB history, dashboard and backup tools should continue to work. Cloud login, cloud synchronization and the shared room require a network connection.

The development server is not a reliable test of production service-worker behavior. Test offline startup against `npm run preview` after a production build.

## Data migration and backups

- IndexedDB migrations preserve existing local sessions and preferences. Do not clear site data during an upgrade.
- The current local migration sets new sharing permissions OFF, including legacy subject/topic sharing that older versions enabled by default.
- Re-run `supabase/schema.sql` when upgrading an existing cloud deployment. It drops old RPC overloads/old table policies, recreates least-privilege access, expands room capacity to 160 and scrubs old public desk rows according to current consent.
- Export JSON backups before major changes or before moving to another browser/device.
- Import validates records, skips same-account duplicates and avoids overwriting records owned by another local account.

## Project commands

- `npm run dev` — local development server
- `npm run typecheck` — TypeScript check
- `npm test` — Vitest unit and integration test suite
- `npm run build` — production bundle
- `npm run preview` — preview the production bundle

### Library startup recovery

The 3D room no longer fetches fonts at runtime. If WebGL still fails on a particular browser or GPU, StudyHub automatically switches to the 2D seat view and keeps the rest of the app usable. After updating a deployed build, perform a hard refresh once so the browser replaces any cached older library bundle/service worker.
