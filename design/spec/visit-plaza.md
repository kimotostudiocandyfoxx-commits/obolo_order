# Visiting another user's plaza (ユアツリー)

2026-12-19, lab / mock (no server). Rules: RULEBOOK R-PLAY-13 (how to fly there, guest), R-DATA-15 (every user has a plaza from the
same template), R-DATA-16 (public by default, the ダチのみ switch), R-DATA-17 / R-OPEN-13 (age rules: data only, nothing built), R-PLANET-06
(マイ＜惑星名＞), R-BASE-07 (the plaza is the user's exhibition and shop), R-PLAY-02 (auto-keep), R-LOOK-10 (the wipe), R-PERF-02/04.
Decisions: `DECISIONS-LATEST.md` §3b.

## 1. The experience

1. **Tap a friend / butterfly** (collect, unchanged): the work pops out as the round winged frame card.
2. **The mini user** rises in softly at the card's **lower left** (just outside the ring, under the left wing) with the user's **name** on a
   cream pill below it. It is the friend **themselves**, not a badge: a small bust of the plaza's own S kit (their real 3D head, hair and
   shoulders on the planet's ride: the winged Bati on Jupiter, the jelly on Mercury), front 3/4, fixed expression, no ring or frame, a
   soft flat paint shadow and a faded lower edge. Baked once per member and planet (`MeadowView.headCard`: the kit rendered alone into a
   256 px target, read back as a ~160 px transparent webp; no new asset, no plaza draw). Tap target 64-92 px (x1.5 on iPad); gentle bob
   (none with reduced motion).
3. **Tap the mini** (the second tap): the work on the card is **kept now** (unless it was swiped away first, or it is a for-sale work,
   which is never kept by a tap), and the **Van Gogh scene wipe** (gold + sky-blue strokes) covers the screen. The mini stays for
   2.2 s after its card has gone (kept or swiped), so the second tap is easy to reach; then it fades.
4. Under the wipe the plaza is swapped and the visitor **stands in front of the visited My-○○'s door** (0, 10.5), facing it. The wipe
   holds until the new plaza has drawn its first frames (`sceneReady('meadow')`, max 2.6 s), then peels off; a quiet name banner
   「ミオのジュピター」 shows for about 3 s (someone else's plaza = ＜名前＞の＜惑星名＞, never マイ, owner 12/19; マイ＜惑星名＞ only for your own) once the plaza is on screen.
4b. **The escort (default, owner 12/19; `?visitfx=wipe` = the old full-screen wipe):** instead of inking the whole screen, the friend
   takes you along. Tap the mini: the friend's bust hops out of the card to the hero's right shoulder (0.38 s, an arc); the hero (a picture
   baked once from the 3D hero: from behind as the game shows it, turning to the front on the climb) and the friend take off together while
   the plaza leans in a little (the camera following, CSS only) and paint streaks stream out of a vanishing point above them (a tunnel:
   the middle stays open round the pair until the peak), in the planet's colours (Jupiter gold / cream / sky, Mercury sea / sand / shell
   pink). At the streaks' short peak (~1.0 s) the next plaza is swapped in underneath; the pair keeps flying while it builds (at most
   2.6 s more); then the streaks clear and the pair lands on the hero's spot in front of the host's door (the hero turns back, the 3D hero
   takes over, the friend gives a little hop and fades). About 2.1 s when the plaza is ready at once. A tap during it speeds it up (x3).
   Reduced motion: a short cross fade, no travel. The same from a sky island (the swap is SkyLab's way home, hidden under the peak).
   Cost: one 2D canvas (190-340 streaks) + two DOM pictures, nothing new in WebGL; the hero pictures are baked once per page
   (`MeadowView.heroCard('front' | 'back')`, `heroBox`, `setHero`). Code: `components/transition/escortFx.ts`.
5. **Plaza to plaza, endlessly** (owner 12/19): wherever you meet a user (your plaza, someone's plaza, a sky island, Showtime's author
   button) their card mini flies you to their plaza, and from there on to anyone you meet there. Every user has a plaza on every planet.
   In someone's plaza no figure wears the host's face: the butterflies / friends there are other users.
6. **Back and home:** the browser's **back** (the phone's edge swipe) goes **one step back along the chain** (one history entry per hop,
   `?plaza=` in the URL; forward works too). The HUD **home icon** goes straight to your own plaza (one new entry), at your My-○○'s door;
   the banner says 「マイジュピター」.
7. **Warp:** while you stand in someone's plaza, warping to another planet lands in THAT user's plaza there (「ミオのマーキュリー」; the ダチのみ rule
   applies); at home, your own plaza there. `lib/planet/visit.ts` `visitContext()` / `warpDestination(planet)` (MeadowLab keeps the
   context; the warp code reads it).

A plaza with **ダチのみ** on, by a user who is not your ダチ: the mini still shows, a tap shows a calm note under it
(「ユキのジュピターは ダチだけ」, fades with the mini); no flight, the card's auto-keep goes on as usual. No other new UI: no new
buttons, the mini is the only affordance.

## 2. The visited plaza (the same template, their data)

| Part | Shows |
|---|---|
| Centre | **their** My-○○ (ユアツリー). Growth stage: **their real stage** = `stageOf(their works count)` (owner 12/19; lib/meadow/treeGrowth.ts), the same count as their room holds (lib/interior/mock `plazaRoom`); `?treesize=neutral` = the old neutral stage 4 |
| Ring | **their** 8 oshi-○○: their pushed categories with **their own words** on the fans / sails (Mercury: their song words on the sails) |
| Owner | if **online**: their character (the S/M friend kit with their head, fixed expression) stands left of the door path, faces you and gives a short wave (three little hops every 5.5 s; none with reduced motion). Tapping it is an ordinary collect tap (their work); it stays there after a keep |
| Friends | the plaza's butterflies / friends as usual (mock) |
| Inside | the My-○○ door opens **their works room** read-only (the existing visit room, `InteriorRoom visitKey`, their name as the author) |
| Oshi doors / seats | enter their oshi trees by the doors; sit on the tree seats (plays that tree's posts) |
| Sofa (12/20) | the sofa stands by **their** centre tree exactly as at home (Mercury: the clam); sitting plays **the host's own works** (`lib/planet/hostShow.ts`: up to 12 of their posts from their works count, all <= 88 h, for-sale wrapped as usual, kept works go to the visitor's Bluena). The sky islands' big centre tree has the same sofa now (it plays the centre tree's posts). Arriving by the escort or from the sky is the same plaza, so the same sofa |

**Guest (お客さん) = read-only**: tap works / friends / butterflies (collect rules unchanged), enter rooms, sit; never edit (no reorder, no
pin, no push into *their* ring: the heart inside an oshi room plants the tree round **your own** My-○○, as before).

## 3. Data (mock): `UserPlaza`

`apps/web/lib/planet/plazas.ts`
```ts
type UserPlaza = { userId; displayName; planetId; worksCount; oshiTrees: { categoryId; word }[] /* <= 8 */; online;
  visibility: 'public' | 'friends'; ageClass: 'u15' | '15-17' | '18+'; who /* the friend figure */; roomKey /* mock room */; dachi };
```
- `mockPlazaProvider`: `list(planet)`, `get(userId, planet)`, `ofWho(who, planet)` (the user behind a friend figure: `who % 6`, the same
  index as the figure's head and name). 6 named mock users: ミオ (public, ダチ, online), ソラ (id `sola`; ダチのみ, ダチ, offline), ハル
  (public, online, 88 works), ミナ (public, offline, 3 works), ユキ (ダチのみ, not a ダチ, under 15), リク (public, offline).
- **Every id has a plaza** (no dead ends): any other id gets a deterministic generated plaza (public; name from the id `u:<name>` for an
  author known by name, else a pool; 8 oshi trees with their category words; works count; online). `userIdOfName(name)` = a named user's id
  or `u:<name>` (sky island post authors, Showtime oshi flyers). A sky island's mini stores the target (`VISIT_NEXT_KEY`, sessionStorage),
  SkyLab flies you home, MeadowLab opens that plaza as a new history step.
- **Demo vs server:** the provider is the interface (`PlazaProvider.get / ofWho / list`); the server replaces it later with the same
  shape: real ids, real oshi trees and words, the real ダチ relation and ダチのみ switch, online presence, the works room by id (today: two mock rooms
  `friend1` / `friend2` shared by everyone), friend figures by real user (today: 6 faces, `who % 6`), and names for strangers (today:
  generated). Nothing else changes in the flow.
- Per planet oshi lists (Jupiter art words, Mercury song words); a planet without its own list borrows the Jupiter list.
- `canVisit(p)`: public = anyone; friends = ダチ only. **Age is stored, never enforced** (R-OPEN-13: no age check, no parental consent).
- `PLAZA_NAMES` / `plazaNameOf(planet)`: マイジュピター ... マイネプチューン, your OWN plaza only (R-PLANET-06). `othersPlazaName(name, planet)` = 「ミオのジュピター」 / 「ミオのマーキュリー」 for anyone else's (`planetKanaOf`). 「ユアツリー」 is an internal feature name, never shown.
- `plazaFromSearch`: `?plaza=<userId>` enters a plaza directly (lab); the old `?visit=friend1|friend2` maps to ミオ / ソラ; Showtime's
  author button (aria 「この人のところへ」) uses the same flight now.
- Server later (R-OPEN-03): replace `mockPlazaProvider` with a fetch of the same shape.

## 4. State machine

`apps/web/lib/planet/visit.ts` (pure, tested in `visit.test.ts`):
`{ at }` --tapMini(user, cardPhase)--> `{ at, to: user }` + wipe (+ keep if the card was still settling) --covered--> `{ at: user }`;
`home` --> `{ at, to: null }` + wipe --covered--> `{ at: null }`. Ignored: taps while a wipe runs, home at home, unknown users, the owner
of the plaza you stand in (only the keep). Locked: a note, no wipe.

## 5. Code

| File | What |
|---|---|
| `lib/planet/plazas.ts` | the `UserPlaza` mock provider, names, `canVisit` |
| `lib/planet/visit.ts` | the visit state machine |
| `components/meadow/cutin/MeadowTapCard.tsx` | the mini + name (`miniOf`, `onVisit`), linger, Tab-to-focus, Enter / Space on it |
| `components/meadow/MeadowLab.tsx` | plaza state, the swap under the wipe (their pushed list + words, stage, owner, door spot), home icon, back, banner, URL `?plaza=` kept in sync |
| `components/meadow/MeadowCanvas.tsx` | `MeadowView.headCard(who)` (one-time read-back of the baked head cell, 96 px webp, cached per planet + member), the owner's wave / facing |
| `lib/meadow/world.ts` | `Friend.owner`, `addOwner`, `VISIT_ARRIVE` |
| `components/interior/InteriorRoom.tsx` | `ownerName` (the visited owner's name on their works) |

Input parity: **Tab** while the mini is up focuses it (ahead of the meadow focus ring), **Enter / Space** on it flies; the home icon is a
button (Enter). Reduced motion: no bob, no pop, no owner hops, the wipe is a short cross fade.

## 6. Cost (measured, 390 x 844, swiftshader, dev server)

- The card's mini: one DOM image (a 96 px webp data URL read back once per member from the friend atlas: no new asset, no new draw).
- The visited plaza at the door: 46 draws, 84.1k triangles (own plaza at the same spot: 46-47 draws, 83.7-87.7k): the owner is one more
  instance of the friend kit (no new draw), the words are the same fan / sail atlas.
- The swap rebuilds the plaza canvas (one WebGL context at a time, R-PERF-02), like leaving a room does today: in swiftshader the cover is
  reached in ~0.75-1.1 s, the new plaza's first frame ~3 s and its hero ~5-7 s after the cover (the wipe holds at most 2.6 s, then the
  plaza draws in without its figures for a moment). On a phone GPU this is expected to be far shorter; **measure on a real device**. If it
  is felt: keep the renderer and the hero rig across a plaza swap (rebuild only the trees, words and friends), or hold the wipe longer
  with a painted hold (owner's order: faster first, then an effect, then no rich).

## 7. Tests and frames

- Unit: `lib/planet/visit.test.ts` (provider incl. generated plazas, names, `?plaza=`, `canVisit`, the state machine, the chain
  A -> B -> C -> back -> back -> home, `warpDestination`).
- Chain (real touch, 2026-12-19): 10 chained hops on Jupiter, each through a card mini in the current plaza (haru, mina, ... riku), back x2
  = the two previous plazas, home = own; JS heap after GC 76.4 MB at start, 80-99 MB during (no growth trend), 81.7 MB at home; 2 canvases
  throughout (the plaza + the wipe). Mercury: 3 hops, back x2, home. Sky island: a butterfly's mini -> home -> `u:<name>`'s plaza.
- Real touch (CDP `Input.dispatchTouchEvent`), Jupiter and Mercury: tap friend -> card with the mini + name -> tap the mini -> kept +
  wipe -> their plaza (their words, guest, at the door, owner online, real stage) -> guest collect (auto-keep) -> home icon -> own
  plaza; Tab + Enter on the mini; browser back -> home; ダチのみ note. Screens matrix scenes `visit`, `mercuryvisit`.

## 8. Open (owner)

- ~~Should a visited tree show its real size?~~ Decided 12/19: yes, the real stage (neutral only via `?treesize=neutral`).
- The arrival banner text (「ミオのジュピター」) is the only text added; keep or drop.
- Does the owner's character stay put by the door or wander round their tree?
