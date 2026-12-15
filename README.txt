StudyHub incremental seat responsiveness and duplicate-avatar fix

Apply this patch to the existing StudyHub project that already has the welcome-screen and desk SQL fix patch installed.

Files to replace:
- src/components/Library3D.tsx
- src/services/libraryPresence.ts

What this changes:
- Shows the local seated pose immediately while Supabase confirms the reservation; if Supabase rejects it, the UI rolls back.
- Avoids waiting for a second active-desks query after the reservation/release RPC; reconciliation happens in the background.
- Hides a stale self-occupancy row while standing, preventing the seated and standing versions of the same user from rendering together.
- Releases a desk using the selected desk index even after a page refresh, when the in-memory reservation payload has not been restored.

No database schema change is required for this incremental patch. Do not overwrite .env.local or rerun schema.sql.
