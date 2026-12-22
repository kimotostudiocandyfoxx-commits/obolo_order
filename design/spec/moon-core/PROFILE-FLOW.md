# Profile creation screen (lab `/lab/profile`)

Built 2026-12-22 against `PROFILE-CONTRACT.md`. Lab only (not in the app nav). Mock adapter, no network, no photo upload.

Flow (one decision per screen, moon-phase dots as progress): name (1-12) > birth year + month > face > member colour (8 planet discs, planet name = second cue) > robe style (two thumbnails: whitish R3 / full F2, live on the chibi via `useRecoloured`) > confirm > welcome.

Face: elementary and junior high = mask/animal only (12 animals; masks later); 16+ = photo or animal. Photo step = take / choose / retake / consent placeholder; the image lives only as an object URL in memory, dropped on retake, tier change and save. The PUT body carries `avatar:{kind:'face'}` + `faceConsent`, never pixels. `showPhoto` (= server `permissions.facePhoto`) is false by default; the lab turns it on.

Files: `lib/profile/{tier,flow,animals,flags,adapter}.ts` (+ `profile.test.ts`, 22 tests), `components/profile/*`, `app/lab/profile/page.tsx`, animals `public/lab/profile/animals/*.webp` (cut from `bati2-bases`).
Rules mirrored from `packages/core-types/src/profile.ts` (the web app does not depend on it; tests pin the borders). Swap to the core = write one adapter with `get()` / `put()`.
Lab params: `?look=night|paper &step= &name= &birth=2008-05 &animal= &mc= &robe= &now=2026-12-22 &photoui=0 &chrome=0`.
Stills: `profile-flow/*.jpg`.
