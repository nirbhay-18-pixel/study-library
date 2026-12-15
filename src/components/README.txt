StudyHub seated-view timer patch

This patch contains ONE updated source file: Library3D.tsx.

How to apply:
1. Stop StudyHub (Ctrl+C in the terminal running npm run dev).
2. Extract this ZIP.
3. Copy Library3D.tsx from the extracted folder.
4. Paste it into your existing project at:
   studyhub/src/components/Library3D.tsx
5. Choose Replace the file when Windows asks.
6. Do NOT replace the entire src folder. Do NOT change .env.local or Supabase SQL.
7. From the project root, run:
   npm run typecheck
   npm run dev
8. Open the 3D Library and sit at a desk. The Study Timer panel appears at the lower-left of the 3D scene.

Timer behavior:
- If there is no active study session, press Start to begin the existing StudyHub timer.
- If a session is already active or paused, its existing elapsed time is shown.
- Pause/Resume and Finish operate on the same existing study session used by the main Timer tab and study history.
- Sitting down does not automatically start a study session; press Start when you are ready to study.

The existing welcome screen, Supabase configuration, SQL schema, local data, and other source files are not included in this patch and are not changed.
