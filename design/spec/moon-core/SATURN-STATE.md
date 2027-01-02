# State of My Saturn (2027-01-02, after r16)

Web side only (voice planet: ボイス玉 orbs on records). Branch `claude/solar-system-home-planets-ew766y`, behind the closed Saturn flag.

## What works (checked in the offline harness, iPhone 390x844 and iPad 820x1180)
- **Start view** (goal painting saturnG1): horn house on My Record with ramp, painted hill ring, peach clouds, S-curve record-groove road with record-label discs, layered painted cut-out cards (striped dunes, fences, note lanterns on stumps, blossom trees, flowers, lavender, mushrooms), two candy cottages, place words ゲーム / ひとりごと readable (always on top).
- **Ride and records**: trike ride onto My Record and the 8 oshi records, orb rows picked by lane, voice card, store with a tap, ramp/bridge with planked soffit, exit with おりる.
- **Showtime** (すわる): sofa, stylus drops, plate turns, orbs play hands-free.
- **Inside the house**: trike up the inner road, past voices as orbs.
- **Takeoff / landing** (explore flag): ramps at the cliff edge, wings, cues.
- **Growth**: house garden stages 1-3-6-11-20-33-55-88 by works count.
- **Budget**: about 65k tris, 40 draws (start), showtime about 62-77k; e2e budget test passes.
- Checks at r16: 25/25 e2e (`apps/web/e2e/saturn-play.spec.ts`), 194 unit (`lib/saturnplay`, `lib/saturn`), tsc clean on the Saturn files.

## Sample data
- The lab (`/lab.html?manual=1&animal=dog&stage=6`, built by `scripts/saturnplay/build.sh`) uses a fake feed and a fake store: no server, no real members. `stage=n` sets the house garden stage, `window.__satCam` frames a QA camera.
- Real friends' and oshi's 88-hour posts come from the server flying-work query (backlog, not wired for Saturn in this branch).

## Needed before members can use the new look
1. Real-device check on an iPhone and an iPad (fps, touch targets, the three buttons at the bottom, label readability, memory with the 3 sheets and the hill ring).
2. Server: the Saturn feed (friends' and oshi's voices within 88 h), collecting (store) and the works count for house growth.
3. Release table / flag: open Saturn in the single release registry, and retire the old dunes plaza when My Saturn opens.
4. The race view: the bridge deck fades out in the race (by design); arches were not built.
5. Cottages are scenery behind the plate; the real oshi cottages stand on the 8 oshi records and are hidden by culling in the start view.
6. Colour grade is only on the cards; the 3D house/horn are unlit-graded by the existing candyBoost.
7. Visual CI (visual.yml) needs a clean green run on the final tip (runs were cancelled by newer pushes).
8. Paid art that landed: see SATURN-POLISH-BACKLOG.md; the ledger stays under the cap.

## Known gaps
- No arches under the viaduct; cottage doors are tuned by eye; right verge a little sparser than left on the phone.
- tipcheck.sh must be run on the final tip (`scripts/tipcheck.sh claude/solar-system-home-planets-ew766y`).
