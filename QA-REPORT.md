# StudyHub Release QA Report

## 3D Visual, Interaction & Fullscreen Fixes Applied (2026-11-28)

1. **Fullscreen Aspect Ratio, Resize & Visual Quality (`src/components/Library3D.tsx`, `src/index.css`)**
   - **Root cause:** Forcing `width: 100% !important; height: 100% !important;` on `<canvas>` in CSS without syncing the Three.js renderer buffer and camera projection matrix caused stretching when entering/exiting fullscreen, and low-contrast fog (`start = 16`) muted small-room colors.
   - **Fix:** Removed CSS `!important` canvas overrides, added `CameraResizeSync` using `ResizeObserver` + `window.resize` to call `gl.setSize(width, height, false)`, update `camera.aspect = width / height`, and call `camera.updateProjectionMatrix()`, pushed fog out cleanly (`42–95m+`), added procedural wood-plank floor, plaster wall, and wainscot textures, and balanced natural warm lighting with adaptive shadows/DPR.

2. **All-Side Desk Detection, Safe Standing & Keyboard `E` Interaction (`src/utils/libraryLayout.ts`, `src/components/Library3D.tsx`)**
   - **Root cause:** Proximity detection only measured distance to one point `(desk[0], desk[2] + 0.98)` directly in front of each desk, failing when approaching from the left, right, or back.
   - **Fix:** Implemented `findNearestReachableDesk` using clamped AABB footprint distance across the full table-and-chair footprint (`0.82m` approach radius), rejecting occupied desks and blocked lines of sight, added `E` key sit support alongside mouse/touch/on-screen Sit button, widened inter-desk aisle gaps (`DESK_X_POSITIONS = [-3.18, -1.08, 1.08, 3.18]`), and added `findSafeStandPosition` so leaving a desk never traps the player.

3. **Complete 4-Legged Wooden Library Chairs (`src/components/Library3D.tsx`)**
   - **Root cause:** Chairs previously rendered only a floating seat, cushion, and backrest with zero legs or stretchers.
   - **Fix:** Added a reusable `LibraryChair` component with 4 floor-aligned wooden legs (`y = 0.0` to `0.45`), 4 support rails/stretchers, wood seat, upholstered cushion, and dual-stile backrest—rendered consistently across all 8–160 desks.

4. **Strict Per-Desk Book & Lecture Mode Isolation (`src/components/Library3D.tsx`)**
   - **Root cause:** `LibraryScene` previously passed the local player's `deskStudyMode` (`studyMode={occ ? occ.studyMode : studyMode}`) to unoccupied desks, turning every empty desk into a laptop whenever the player selected **Lecture**.
   - **Fix:** Added `resolveDeskStudyMode(occupant)` returning `'book'` for every unoccupied desk and reading `occupant.studyMode` exclusively for occupied desks. Wrapped `Desk` in `React.memo` with primitive props so toggling **Book** / **Lecture** only updates that occupant's desk.

5. **Library Entrance, Auto-Opening Doors & Threshold Porch (`src/components/Library3D.tsx`, `src/utils/libraryLayout.ts`)**
   - **Root cause:** The room had four solid walls with no doorway or entrance.
   - **Fix:** Split the fixed `minZ = -5.0` back wall around a `2.1m`-wide central doorway, added `LibraryEntrance` with an exterior threshold platform, pillars, warm porch lantern, oak door frame, brass threshold, and dual glass-paneled oak doors that swing open automatically when approached, updated collision (`isBlockedPlayerPosition`) and camera ray checks (`resolveThirdPersonCameraPosition`) so players can walk seamlessly through the entrance at all room sizes up to 160 seats.

6. **Crisp Non-Overlapping Desk & Entrance Labels (`src/components/Library3D.tsx`)**
   - **Root cause:** Low-resolution `256×96` labels overlapped desk props and characters.
   - **Fix:** Upgraded `SpriteLabel` to `512×160` rounded pill badges with local system fonts (no remote font fetches), raised free-desk badges cleanly above laptops (`y = 1.2`), placed student nameplates cleanly above heads (`y = 2.08`), and separated interior/exterior entrance signage and the wall clock.

7. **3D StudyHub Focus Wall & Final Visual Polish (`src/components/LibraryFocusWall.tsx`, `src/components/Library3D.tsx`)**
   - **Enhancement & Polish:** Transformed the blank front wall (`z = roomBounds.maxZ`, facing seated students) into a 3D architectural Focus Wall and refined visual legibility:
     - Central oak-framed dark-green interactive chalkboard/smartboard (`2048×1024` `CanvasTexture` with `wrapCanvasText` multi-line word wrapping, `anisotropy <= 8`, deep matte slate `#133426`–`#0D241A`, `roughness = 0.93`) with brass corner brackets, chalk/eraser tray, carved header plaque (`STUDYHUB • QUIET READING ROOM`), live local digital clock, clickable daily study challenge presets, and strictly anonymous aggregate stats (active students in room + aggregate community/shared study hours).
     - Configurable `FocusBoardConfig` / `DEFAULT_FOCUS_BOARD_CONFIG` props so smartboard and noticeboard content can be customized cleanly.
     - Three framed academic posters on the left (**Physics**, **Mathematics**, **Chemistry**) rendered at `768×1024` with multi-rail oak frames, floating oak display ledge, books, and small potted plants.
     - Wooden cork community noticeboard on the right with `640×512` wrapped printed cards, contact shadows, and 3D pushpins for study events, weekly challenges, and announcements, plus matching ledge and small plants.
     - Four warm emissive brass-and-linen wall sconces positioned symmetrically clear of the header plaque (`x = ±4.85, ±2.05`), plus warm directional front lighting (`[5, 10, -2]` + fill `[-4, 6, 3]`), wainscoting panels, pilasters, and crown molding without adding extra dynamic GPU lights.
     - Fixed `SpriteLabel` occlusion (`depthTest` enabled, removed forced `renderOrder`), hid the redundant local nameplate while seated (`!isSelf`), and adjusted seated camera framing and label sizing so smartboard text stays completely unobstructed.

8. **PUBG-Style Mobile Controls, Touch Camera, Responsive HUD & Performance (`src/components/VirtualJoystick.tsx`, `src/utils/mobileControls.ts`, `src/components/Library3D.tsx`, `src/services/libraryPresence.ts`, `src/index.css`)**
   - **Virtual Analog Joystick:** Added `VirtualJoystick` on the bottom-left with a circular base, movable thumbstick transformed directly via DOM refs (zero React re-renders per drag frame), configurable dead zone (`DEFAULT_JOYSTICK_DEAD_ZONE = 0.14`), 360-degree variable intensity, camera-relative direction, smooth velocity acceleration/deceleration, and automatic reset on `pointerup`, `pointercancel`, `lostpointercapture`, `blur`, and `visibilitychange`.
   - **Independent Multi-Touch Camera & Swipe/Pinch:** Reserved the canvas / right-side area for 360° yaw orbit, pitch elevation control, and two-finger pinch zoom (`viewPointersRef` keyed by `pointerId`), running concurrently with the left joystick without page scrolling (`touch-action: none`, `overscroll-behavior: none`, non-passive `touchmove` prevention).
   - **Contextual Mobile Action Controls:** Added contextual touch buttons (`Sit at Desk N`, `Walk`/`Sprint`, `Book`, `Lecture`, `Stand Up`, `Reset`), plus a **Controls & Camera** popover to switch input pad modes (`Auto`, `Joystick`, `D-Pad`, `Off`) or toggle HUD visibility while preserving WASD/Arrows/Mouse/Shift/E/D-Pad on desktop.
   - **Responsive & Safe-Area Layout:** Added `env(safe-area-inset-*)` spacing across fullscreen and floating corners, compact landscape header sizing (`844×390` phones), non-blocking portrait layout with a dismissible landscape recommendation pill, and WebKit fullscreen prefixes alongside CSS immersive fallback.
   - **Shared Global Library & Mobile Performance:** Fixed remote entrance/porch Z clamping (`-6.8..130`), added `refreshAfterResume()` for visibility/network reconnection, added `frameloop={isPageVisible ? 'always' : 'never'}` background render suspension, and added `detectDeviceProfile` adaptive quality (`dpr` caps, shadow reduction, shared geometries/materials).

9. **Seated Hand-to-Book & Hand-to-Laptop Contact Kinematics (`src/components/Library3D.tsx`)**
   - **Root cause:** Seated shoulder-to-wrist reach (`~0.54m`) with `baseShoulderX = -0.66`, `baseForearmX = -0.68`, and `CHAIR_Z_OFFSET = -0.64` left the palms and fingers floating roughly `7–8 cm` above and `12–15 cm` behind the open textbook and laptop keyboard.
   - **Fix:** Added `SEATED_STUDY_POSE` (forward hip/torso seat offset `offsetZ = 0.08`, natural upper-body study lean `leanX = 0.18`, calibrated shoulder/forearm/wrist Euler angles for both **Book** and **Lecture** modes, and low-amplitude keystroke/reading motion) so palms and fingertips physically touch the open book pages (`y ≈ 0.816m`) and laptop keyboard (`y ≈ 0.813m`) cleanly without clipping or floating.

10. **Mood Expressions & 3D Character Studio (`src/utils/characterAppearance.ts`, `src/components/CharacterCustomizer.tsx`, `src/components/AccountModal.tsx`, `src/components/Library3D.tsx`, `src/db/database.ts`, `src/services/syncService.ts`, `src/services/libraryPresence.ts`, `supabase/schema.sql`)**
    - **Mood Facial Expressions (Default Happy):** Added 6 selectable facial mood expressions (**Happy** default, **Tough (Heavy Work)**, **Focused**, **Excited**, **Calm**, **Tired**) driven by 3D eyebrow height/angle, brow furrow crease, eye openness, curved mouth/corners, and warm cheek tint.
    - **Full Character Customization:** Added 7 hairstyles (`classic`, `spiky`, `parted`, `ponytail`, `bob`, `bun`, `curly`), 7 hair colors, 6 skin tones, 3 eye styles (`round`, `almond`, `wide`), 3 glasses styles (`none`, `round`, `square`), 4 facial hair options (`none`, `stubble`, `goatee`, `beard`), 4 headwear/gear choices (`none`, `headphones`, `headband`, `cap`), and shirt/trouser colors.
    - **Live Library Studio & Persistence:** Added a live **Mood & Character Studio** popover in the 3D library header + embedded `CharacterCustomizer` in Account Settings, safe Dexie `version(6)` migration, idempotent Supabase `avatar_appearance` schema/RPC persistence (`supabase/schema.sql`), and Realtime Presence/Broadcast sync across multiplayer peers.

---

## Automated & Browser Verification Results

- **`npm.cmd run typecheck` (`tsc --noEmit`)**: **Passed** (0 errors).
- **`npm.cmd test` (`vitest run`)**: **Passed — 7 test files, 25/25 tests passed**:
  - `src/__tests__/characterAppearance.test.ts` (3/3): default `happy` expression, untrusted appearance sanitization, IndexedDB persistence of `tough` expression & hair/glasses/headwear options, and SQL schema `avatar_appearance` check.
  - `src/__tests__/mobileControls.test.ts` (3/3): joystick dead zone & 360° analog scaling, clamped release/bounds, desktop + joystick input combination (`combineMovementInputs`), shortest-angle wrap, portrait/landscape/low-power/desktop device detection.
  - `src/__tests__/multiplayer.test.ts` (3/3): simultaneous desk reservation conflict rejection, throttled movement broadcast, presence leave cleanup, 20s stale avatar pruning, mobile + laptop shared room & entrance-porch Z parity (`-6.2`), lease restoration via `refreshAfterResume()`, and disconnect teardown.
  - `src/__tests__/libraryLayout.test.ts` (8/8): 8/30/40/80/160 seat expansion, entrance doorway & porch walkability, 4-side (front/back/left/right) desk detection & occupied-desk rejection, per-desk Book/Lecture isolation (`resolveDeskStudyMode`), zero furniture/chair overlap, 360° third-person camera bounds (room + porch), configurable Focus Wall bounds/privacy validation, and Three.js `Object3D` world-matrix verification confirming seated palm & fingertip contact with the open book and laptop keyboard.
  - `src/__tests__/timer.test.ts` (3/3): start, pause, resume, finish, IndexedDB reload persistence, midnight rollover, rolling 7-day & previous-month ranges.
  - `src/__tests__/database.test.ts` (2/2): user-scoped CRUD, ownership isolation, JSON export/import duplicate handling, cross-user import isolation.
  - `src/__tests__/privacy.test.ts` (3/3): default-OFF study/analytics consents, opt-in/opt-out breakdown redaction, static SQL RLS/`search_path`/grant assertions.
- **`npm.cmd run build` (`vite build`)**: **Passed** — entry chunk `60.76 kB`, `CharacterCustomizer` `12.45 kB`, `Library3D` chunk `133.40 kB`, Workbox PWA service worker (`19 entries`, `1577.27 KiB`).
- **Headless Microsoft Edge Verification (`vite preview` production bundle)**: **Passed** (`consoleErrors: []`, `pageErrors: []`):
  - **Desktop (`1280×800`)**: Verified Timer lifecycle, 3D Library entry, true 1:1 WebGL aspect ratio, retained D-Pad + WASD/mouse orbit/wheel zoom, Mood & Character Studio front-facing captures (`char-happy-default.png` and `char-tough-custom.png` with spiky hair, round glasses, translucent stubble, and headphones), *Take a Free Desk*, close-up visual inspection of seated hands physically resting on the open book (`seated-hand-book.png`) and typing on the laptop keyboard (`seated-hand-laptop.png`), *Leave Desk*, and `Escape` fullscreen exit.
  - **Mobile Touch Portrait (`390×844`, `hasTouch: true`)**: Verified PUBG `VirtualJoystick` rendering (D-Pad omitted), dismissible landscape suggestion banner, zero horizontal overflow, diagonal thumbstick movement concurrent with right-side camera swipe, clean center reset on `pointercancel`, and two-finger pinch zoom events.
  - **Mobile Touch Landscape (`844×390`, `hasTouch: true`)**: Verified dynamic resize & aspect sync, auto-hiding portrait suggestion, condensed single-row header, *Sprint*/*Walk* toggle, contextual *Book*/*Lecture*/*Reset*/*Stand Up* controls when seated, hiding of *Sprint* while seated, and visual screenshot inspection of both portrait and landscape frames.

## Checks Not Executed Here

- Live multi-account Supabase testing across physical mobile and laptop browsers over a real PostgreSQL/Supabase backend could not be executed in this workspace because no live Supabase credentials (`VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`) were provided. Multiplayer room parity, broadcast throttling, lease renewal, and atomic desk reservation were verified against the Vite unit test suite with a mocked Supabase Realtime/RPC layer; follow `DEPLOYMENT.md` to deploy with your Supabase project and test two real devices.
- Hardware iOS Safari / Android Chrome gyroscope, native Element Fullscreen permission quirks, and thermal/GPU frame-time benchmarks on physical mobile handsets cannot be directly measured in headless Edge emulation.
