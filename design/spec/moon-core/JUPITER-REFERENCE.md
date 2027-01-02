# JUPITER-REFERENCE: what Jupiter does, and where every other planet differs

Audit of 2027-01-02, code at `0a3b6e498`. Read only: nothing was run. The rule it checks against is `PLANET-RECIPE-V2.md`, "What is the same as Jupiter, and what should differ" (called **the recipe** below):

- The **mechanism** follows Jupiter. A difference there is marked **fix**.
- The **experience** should differ per planet: the whole inside of the buildings, the feel of the ride, how things move, the door moment, ground, light, sound, growth shapes. Marked **good to differ**.
- For the inside, this audit checks only the **data rules**: which works, 88 h, the 88 of an oshi place, keep, 推す, and what owners may do with their own works. Room layout and gestures are not judged.

Paths are under `apps/web/`. Short names: **ML** = `components/meadow/MeadowLab.tsx`, **MC** = `components/meadow/MeadowCanvas.tsx`, **Card** = `components/meadow/cutin/MeadowTapCard.tsx`, **World** = `lib/meadow/world.ts`, **Room** = `components/interior/InteriorRoom.tsx`, **RoomCard** = `components/interior/InteriorCard.tsx`, **Oshi** = `components/oshi/OshiTreeRoom.tsx`.

"MY place" = マイ〜. "Oshi place" = 推しの〜. "Thing" = a post younger than 88 h that floats outside.

## 0. Which Jupiter is the reference, and where docs and code disagree

The reference is the 3D plaza (ML and its two rooms), at `/lab/trip-jupiter?world=meadow` and `/lab/planet/jupiter`. **`/jupiter` does not show it by default today.** It shows the old common home unless the new-world flag is on, the URL has `?meadow=1`, or you just flew in by rocket (`app/jupiter/JupiterView.tsx:20-29`, `lib/moon3d/jupiterEntry.ts:28`). `/mercury` has no 3D branch yet (`app/mercury/MercuryView.tsx`).

| Topic | Docs say | Jupiter's code does |
|---|---|---|
| **Keeping outside** | Older specs: a second tap keeps | The card stays 3 s, then the work is **kept by itself** unless you swipe it away (Card, owner 2026-12-19). **Decided 2027-01-02 for all planets**; the recipe now says the same |
| Undo of a keep | 2 s もどす (mytree §1) | No undo (Card:116-123) |
| First-visit hand hints | Both room specs describe them | Removed 2026-12-29 (Room:101, Oshi:86). Only Showtime still has one |
| Long pull to leave from any floor | The gallery spec says both rooms share the gestures | Only oshi rooms (Oshi:209, 242), not マイツリー (Room:483-495) |
| Oshi room "rises to the top" | Header comment Oshi:34 | Opens on the lowest floor and stays (Oshi:113) |
| Long press = round / square | Header comments of both rooms | A small corner icon, かたち (Room:848, Oshi:385) |
| Tap on the sky planet | Planet carousel (planet-warp spec) | The rocket destination card (ML:137-139, 745) |
| My own works under 88 h float round MY place | The recipe ("me, friends, oshi"), mytree §3, and the owner for Neptune | **Missing.** Only other people float there (World:239-240; core `plazas/service.ts` `aroundFriends`). Decided: they will |
| No words on buttons | The recipe: few words | One: そとへ出る at the south gate (ML:768) |

## 1. Jupiter's functions

**Outside: moving and the screen**
1. **Start** at the south (0, 28), looking at MY place through a gap in the ring. World:78
2. **Move:** hold = ride toward the finger, let go = stop. A short tap on empty ground does not move you. ML:395-420, 461-477; World:288-295
3. **Keys:** arrows / WASD ride; Tab and Enter choose a thing, a door or the sky planet. ML:265; `components/meadow/cutin/MeadowFocus.tsx`
4. **Tap order:** seat > thing > door > sky planet > nothing. MC:2057-2090
5. **Screen:** pouch with the keep count (ML:738), round map, おうち (back to the start, or home from a visit), ちず (ML:748-763). Icons only. No settings buttons.
6. **Place names** are on the place itself in the world (the uchiwa fans), not in a label on the screen. `components/meadow/uchiwa.ts`

**Outside: things under 88 h**

7. **Who and how many:** 6 round MY place, 3 round each oshi place, drawn only when near. A kept one leaves, a new one comes. `lib/planet/planets.ts:143, 174`; World:199-205, 318-332. Real server: mutual friends and the people you 推す, no strangers.
8. **Tap a thing:** you dash to it and its work opens as one card. World:379; Card:196-231
9. **Keep** to Bluena: by itself after 3 s; a tap keeps at once; **any swipe throws the card away**; no undo. With sound, the 3 s start when the sound ends. Content started from the card (game, film, book): kept when it is closed. Card:104-181; all planets: `lib/planet/plaza/card.ts`
10. **For sale (8 yen):** wrapped; the first tap unwraps; never kept by itself. Card:110-115, 164-169
11. **Visit:** the card shows a small figure of the maker; tap it = fly to their plaza. A ダチのみ plaza opens only for their ダチ. Card:273-292; ML:634-706; `lib/planet/visit.ts:34-47`
12. **As a guest:** their trees, growth stage and room, to look at only. The owner waits by the door if online. Phone back = one step back, おうち = home, a name banner for 3 s. ML:251-261, 670-722, 792

**Doors**

13. **MY place:** tap it or ride into its door. **Works at every growth stage.** ML:224-243, 324, 469
14. **Oshi place:** tap its door; the rider dashes there and goes in. No button, no panel. ML:433-439; `lib/oshi/approach.ts`

**Inside: the data rules only**

15. **MY place holds** my works older than 88 h, at most 88. `lib/interior/model.ts`, `lib/interior/rings.ts`
16. **Owners can** change the order, pin, sort into named groups (rings), and send a work back to the Moon with a 4 s undo. Nothing is deleted there. Room:253-396, 561-585, 603-619, 851. Guests cannot.
17. **Moving in:** works that passed 88 h since the last visit are shown arriving. Room:146-186
18. **Oshi place holds** 88 works: 44 most kept + 44 that passed 88 h last. No numbers, no fresh works. `lib/oshi/gallery.ts` (`bestAndRotating`); Oshi:65-69
19. **Keep inside:** any work of someone else can be kept (RoomCard:62-79; Oshi:401; Room:876). Your own cannot.
20. **推す:** one heart in the oshi place, at most 8. Oshi:348; ML:582-594

**Around it**

21. **Growth:** stage 0-8 from the number of works inside (1, 3, 6, 11, 20, 33, 55, 88). ML:284-305; `lib/meadow/treeGrowth.ts`
22. **Showtime:** tap the sofa by MY place; fresh works play one after another. ML:154-204, 796-823; `components/showtime/Showtime.tsx`
23. **Oshi seats:** each oshi place has a seat that plays only its own fresh works. ML:495-513; `components/showtime/seat.ts`
24. **Followers:** Bati and Bluena follow, outside and inside; tap = talk / shelf. ML:735; Room:699; Oshi:340
25. **Rocket arrival** in front of MY place. MC:1788-1795; `components/meadow/rocketLanding.ts`
26. **Rocket departure:** tap the planet in the sky and choose. ML:137-139, 745; MC:1796-1826
27. **Sky trip:** past the rim or through the south gate to the sky islands. ML:768; `components/sky/SkyLab.tsx`
28. **Moon furniture** for this planet stands by MY place. ML:489; `components/planet/planetFurniture.ts`
29. **Reduced motion** follows the phone's setting. ML:438, 565; Room:511

Not counted: 激推し is lab only and off for everyone (`lib/gekioshi/config.ts:57`). Do not add it to other planets. かたち (round / square frames) belongs to Jupiter's own inside.

## 2. Planets x functions

same · diff = there, but works another way · miss = not there. Last column: what to do about diff and miss.

| # | Function | Mercury | Saturn | Venus | Mars | Uranus | Neptune | Pluto | Mark |
|---|---|---|---|---|---|---|---|---|---|
| 1 | Start at the south | same | same | same | same | same | same | same | - |
| 2 | Hold = ride, tap does not move | same | diff | diff | diff | diff | diff | diff | fix the rule; speed and weight good to differ |
| 3 | Keys, focus ring | same | miss | miss | miss | miss | miss | miss | fix |
| 4 | Tap order | same | diff | diff | diff | diff | diff | diff | fix |
| 5 | Pouch, map, おうち | same | miss | miss | miss | miss | miss | miss | fix |
| 6 | Name on the place, not on screen | same | diff | diff | diff | diff | diff | diff | fix |
| 7a | Things round MY place | same | diff | diff | same | same | same | same | fix; how they move good to differ |
| 7b | Things round each oshi place | same | diff | miss | miss | miss | miss | diff | fix |
| 8 | Tap a thing: dash + card | same | diff | diff | diff | miss | miss | diff | fix; look of the card good to differ |
| 9a | Keep by itself after 3 s | same | diff | diff | diff | diff | diff | diff | fix (decided) |
| 9b | Swipe the card away | same | same | miss | miss | miss | miss | miss | fix |
| 10 | For-sale works | same | miss | miss | miss | miss | miss | miss | fix |
| 11 | Visit the maker | same | miss | miss | miss | miss | miss | miss | fix |
| 12 | Guest plaza, back, home | same | miss | miss | miss | miss | miss | miss | fix |
| 13a | Enter MY place by its door | same | diff | diff | diff | diff | diff | diff | fix; the door moment good to differ |
| 13b | Enter at every growth stage | same | same | miss | miss | miss | miss | miss | fix |
| 14 | Enter an oshi place by its door | same | miss | miss | miss | miss | miss | miss | fix |
| 15 | Inside = over 88 h, at most 88 | same | miss | miss | miss | miss | miss | miss | fix (data) |
| 16 | Owners order, pin, sort, back to Moon | same | miss | miss | miss | miss | miss | miss | fix (data); the gesture good to differ |
| 17 | Moving in | same | miss | miss | miss | miss | miss | miss | fix (data); the show good to differ |
| 18 | Oshi place holds the 88 | same | miss | miss | miss | miss | miss | miss | fix (data) |
| 19 | Keep inside | same | miss | miss | miss | miss | miss | miss | fix (comes with 12 and 18) |
| 20 | 推す heart | same | diff | miss | miss | miss | miss | miss | fix |
| 21 | Growth from the real count | same | same | diff | diff | diff | diff | diff | fix; shapes good to differ |
| 22 | Showtime at MY place | same | diff | diff | miss | miss | miss | miss | fix miss; the seat and the show good to differ |
| 23 | Seat at each oshi place | same | miss | miss | miss | miss | miss | miss | fix |
| 24 | Followers | same | diff | diff | diff | diff | diff | diff | fix |
| 25 | Rocket arrival | miss | miss | miss | miss | miss | miss | miss | fix |
| 26 | Rocket departure | same | miss | miss | miss | miss | miss | miss | fix |
| 27 | Trip off the rim | same | diff | miss | miss | miss | miss | miss | fix in step 5; the look good to differ |
| 28 | Moon furniture | same | same | same | miss | miss | miss | miss | fix |
| 29 | Reduced motion from the phone | same | same | same | same | same | same | same | - |

Notes. 15: no new scene checks 88 h; it shows whatever its source returns, and Saturn's real source asks for all posted works (`lib/saturnplay/coreSource.ts:51`). 21: the five labs take the stage from the URL (default 8). 24: outside they follow as on Jupiter, but the new rooms have none; on Saturn, Bati is the vehicle and cannot be tapped.

**Extra: in the planet, not in Jupiter**

| Extra | Where | Mark |
|---|---|---|
| Row of work cards at an oshi place | Mars, Uranus, Neptune (already gone on Venus and Pluto) | fix |
| A button that takes you to MY place | Saturn いえ, Venus いえ, Mars マイシアター, Uranus マイバルーン, Neptune バブルへ, Pluto いえ | fix |
| Getting off or docking, then a のる / およぐ button | Venus, Mars, Uranus, Neptune, Pluto | fix the button; a short walk to the door is good to differ |
| ゆったり button | all six | fix |
| おと button | Mars, Uranus | fix |
| Genre label at the top of the screen | Venus, Mars, Uranus, Neptune, Pluto | fix |
| とじる button for a card outside | Mars, Uranus | fix |
| Genre panel (推しにする / そこへいく / いえ), はいる, すわる | Saturn | fix |
| List button or list sheet inside | Saturn B, Venus, Mars, Neptune | fix (the recipe: move along the shelf instead) |
| でる not at the top left | Saturn A, Venus, Mars, Uranus (そとへ) at the bottom | fix (place only) |
| Race, lanes, jump, はしる, おりる | Saturn | good to differ (owner approved) |
| Lying down and looking up | Venus | good to differ (decided: as Showtime) |
| Everything about how a work is shown and opened inside | all | good to differ |

`lib/planet/insideUi.ts`: its でる (top left) fits the recipe and Pluto uses it. Its いちらん does not fit; remove that part.

## 3. To do

### 3.0 The shared layer: how to use it

Everything that must be the same on every planet lives in `lib/planet/plaza/` (rules, no drawing) and `components/planet/plaza/` (small pieces you colour). Use it; do not write your own. Jupiter and Mercury keep their own files, which hold the same rules. Uranus is the worked example (`components/uranusBalloon/UranusInterior.tsx`, `UranusLab.tsx`, `readCraft` in `lib/uranusBalloon/works.ts`).

**1. First line of the planet's page:** `usePlazaPlanet('uranus')`.

**2. Say once how to read your work:** a `WorkReader` gives id, title, cover, postedAt, author, keeps, price. Your own type stays.

**3. Data inside**
- マイ〜: `const place = useMyPlace({ planet, read, now }, () => source.ownPast())`, then draw `place.works()` (or `place.groups()`) your own way. 88 h and the 88 limit are done for you: pass all works, also the young ones.
- Owners: `place.step`, `place.place`, `place.togglePin`, `place.rename`, `place.toMoon`, `place.undo`. Use your own gesture, or the ready icons `<OwnerTools>` and `<MoonUndo>`. My own works cannot be kept.
- Moving in: `place.arrivals()` gives the works to show coming in.
- 推しの〜: `oshi88(works, read, now)`.
- 推す: `const pushed = usePushed(planet)` and `<Heart on={pushed.has(id)} onPush={() => pushed.toggle(id)} />`. A server route goes in as `remote`.

**4. Outside: meeting a work**
- `const card = usePlazaCard({ planet, read, onKeep })` and `<PlazaCard card={card} visit={v} face={...}>{(w) => your small taste}</PlazaCard>`. When the rider has reached a thing call `card.open(work)`, when it rides away `card.leave()`. Keeping after 3 s, tap, swipe, for sale, the pouch: done for you.
- A voice or sample plays: `card.hold('sound', true)`, and `false` when it ends; the 3 s start then. A game, film or book started from the card: `card.hold('content', true / false)`; closing it keeps the work.
- One finger: `createPress()`: `steer()` every frame (hold = ride, let go = stop), `up()` says whether it was a tap. For a ride that goes to a point: `steerTarget()`.
- What a tap hits: `tapHit({ seats, things, doors, sky }, x, y)`, in Jupiter's order.
- Keys: `useKeySteer` (`lib/input/parity.ts`) and Jupiter's `<MeadowFocus view={...}>`, which needs only `frames()` and `doors()`.

**5. Visiting:** `const v = usePlazaVisit(planet)`. Build your scene with `key={v.at ?? 'me'}`, show `v.guest`'s place (`useMyPlace` with `owner: false`) at stage `v.stage`, and put `<PlazaVisitLayer planet v={v} />` over everything.

**6. Screen:** `<PlazaHud pouch={card.pouch} map={...} onHome={() => (v.at ? v.home() : glide to the start)} />`. Nothing else stays on the screen.

**7. Showtime and seats:** `const seats = useSeats(read)`, `{seats.note}` over the scene. A tap on MY place's own seat: `seats.sit({ friends, oshi })`; on a 推しの〜's seat: `seats.sit({ oshi: itsWorks }, name)`. `null` = nothing fresh there, the calm line shows, stay standing. Otherwise sit down in your planet's way and mount `<PlazaShow show={useShow({ works, read })}>{(w, wrapped) => your big view}</PlazaShow>`; call `show.seated()` when seated, and get up when `show.state().phase` is `'exiting'`. A voice's own length: `lengthOf`. Venus lies down, Saturn sits by its record: only the way of sitting and the big view differ.

**8. Followers:** outside `<PlanetFollowers scene="…" anchor={…} hidden={seated} />`; in every room `<PlanetFollowers scene="room" />`. Saturn: a tap on the trike calls `openBatiTalk()`.

**9. Rocket:** `createPlazaRocket({ planet, scene, camera, renderer, figH, site, spec, reduced, place })` (`components/planet/plaza/rocket.ts`; the lines to call are at its top), `<BrushArrival planet="…" />` on the page, and `<PlazaHud onRocket={() => open <PlanetJump rocket={{ here: planet, onGo }} />}>`. `site` = free ground in front of MY place, left of the path. Then set `rocket.landing: true` for it in `lib/planet/registry.ts`: from then on the Moon and the other planets leave the landing note. Before that: `?rocketarrive=1`.

**See it work without a planet:** `/lab/plaza-kit` (card, visit, map, seats, Showtime, followers), `?room=1` (inside rules, heart) and `?mini=1` (a tiny 3D plaza: ride, taps, doors, keys, rocket). `e2e/plaza-kit.spec.ts` tests each step there, `PLAZA_PLANET=venus` in your planet's words and colours; your own test should check the same things in your scene.

#### Step 5 (after 4): explore

The owner wants Jupiter's and Mercury's explore mode on every planet, with the same mechanism: leave the plaza, lift off, genre islands, land, find and 推す new places, fly home. Not built yet, only noted.

- **Exists and can be shared:** the order of scenes (`lib/sky/flow.ts`), the endless field (`field.ts`), islands that rise and sink (`rise.ts`, `rim.ts`), place saving (`store.ts`), the map (`components/sky/SkyMap.tsx`), the edge that forgives (`lib/meadow/edgeGrace.ts`), the switches `exploreOn()`, `PlanetConfig.world.explore` and `world.sky` (`style`, `islands`). Specs: `sky-explore.md`, `sea-explore.md`.
- **Each planet's own:** how it lifts off, its sky, the look of its islands and of the places on them, its island list by genre, its sounds.
- **The border to the plaza:** one event out, "past the rim or through the gate, in this direction", and one in, "came home", which puts the rider at the start. A plaza scene must not know more about explore than these two. Jupiter has both already (`onLeave(dir)` and `arrive` of ML).
- **Further along:** Saturn has its design, scene parts and server mode (`SATURN-EXPLORE-DESIGN.md`). Venus and Pluto have one line each in their V2 designs (sections 8 and 9).
### 3.1 Mercury
1. Add: rocket arrival (3.0), and a 3D branch at `/mercury` when it opens. Nothing to remove.

### 3.2 Saturn (`components/saturn/SaturnPlay.tsx`)
1. **Fix first: you can never get into an oshi record.** はいる rides to the door and then opens the genre panel (line 117). Build its inside with `galleryOf`.
2. Remove: genre panel, はいる, いえ, すわる, ゆったり. Use doors, the sofa and the heart.
3. Change: voices also float round the records when you are not racing, and can be tapped. Now they exist only on the race road.
4. Change: inside, hide works under 88 h. Pattern A: move でる to the top left. Pattern B: remove いちらん.
5. Add: tapping the Bati you ride opens the Bati talk.
6. Keep: the race; the record-player Showtime; both inside patterns until the owner picks.

### 3.3 Venus (`components/venus/VenusPlay.tsx`, `VenusInteriorPainted.tsx`)
1. Small bug: one tap path shows ブルーナに入れました without saving (line 145 does not call `source.keep`; line 141 does).
2. Remove: いえ, のる, ショータイム (187), ゆったり (182), the label (183); inside: ぜんぶ みる and its sheet.
3. Change: cookies float round MY hall and every oshi hall all the time. Now they show only while you lie down.
4. Change: the door works from stage 0, not 2 (`lib/venus/config.ts:82`). でる to the top left.
5. Change: the riders round the halls (`crowdField`) are friends but cannot be tapped. Make each one carry a thing.
6. Add: oshi halls open.

### 3.4 Mars (`components/marsplay/MarsPlay.tsx`, `MarsInterior.tsx`)
1. Remove: film row (87), マイシアター, とじる, のる (90-92), ゆったり, おと (81-82), the label (83); inside: いままでの映像 and its sheet. All 88 must be reachable by moving along the wall; now only 6 hang there.
2. Change: a floating film can be tapped, but the rider does not go there; add the dash and the swipe.
3. Change: the door works from stage 0, not 2 (`hasDoor`, `lib/marsplay/config.ts`). でる to the top left.
4. Add: films round each oshi theatre (line 54 hides them there); oshi theatres open; Moon furniture.

### 3.5 Uranus (`components/uranusBalloon/UranusPlay.tsx`, `UranusInterior.tsx`)
1. Remove: work grid (82), マイバルーン, とじる, のる (85-87), ゆったり, おと (78-79), the label (80).
2. Change: floating works cannot be tapped (60). Make them open with a dash and a card.
3. Change: the door works from stage 0, not 2. そとへ becomes でる at the top left.
4. Add: works round the oshi balloons; oshi balloons open; Moon furniture.
5. Keep: the turning table and turning a work with a finger.

### 3.6 Neptune (`components/neptune/NeptunePlay.tsx`, `NeptuneInterior.tsx`)
1. Remove: game row (128-132), バブルへ, およぐ (138-139), ゆったり (126), the label (127); inside: the shelf list (the shelf shows about 30, the rest only in the list).
2. Change: floating games cannot be tapped (91). Draw them as closed shells; tap = dash and card.
3. Change: the door works from stage 0, not 2.
4. Add: shells round the oshi bubbles; oshi bubbles open; Moon furniture.
5. Keep: the shell console. My own fresh games are already mixed in, as the recipe wants.

### 3.7 Pluto (`components/pluto/PlutoPlay.tsx`, `PlutoInterior.tsx`)
1. Remove: いえ, のる (128-131), ゆったり (124), the label.
2. Change: books float beside an oshi library only after you have stopped there. Let them float there always. Tap already works: add the dash and the swipe.
3. Change: the door works from stage 0, not 2.
4. Add: oshi libraries open; Moon furniture.
5. Keep: the curved shelf wall and the reader.

## 4. Looks extra, but the content needs it

- **Sound (Saturn, Mercury, Venus):** it plays when the card opens; a progress line; the voice's text or the lyric.
- **Radio (Venus):** play / stop, -15 / +15, the dial, continue where you stopped.
- **Film (Mars):** play / stop, a time line. Previous / next is optional.
- **3D work (Uranus):** turn it with a finger.
- **Game (Neptune):** the keys and one とじる, because the game needs every swipe.
- **Book (Pluto):** turn pages, page number, remembered page, one とじる.
- **A short taste outside:** 3 s of a song, a silent film loop, two lines of a book.

## 5. What should not be lined up with Jupiter

The recipe already lists the inside, the ride's feel, how things float, the door moment, ground, light, sound, growth shapes, and one approved special thing per planet. This audit suggests adding:

- **How Showtime looks:** Saturn's needle on the record, lying on Venus, a screen on Mars. The rule stays: sit, and fresh works play one after another.
- **How long the card stays:** a picture needs seconds, a voice needs its full length.
- **How works move in** after 88 h: a cookie onto the shelf, a book into its gap, a poster onto the wall.
- **How owners move their works:** the same rights, but the planet's own gesture.
- **How oshi places wait for you:** Uranus's balloons come down, others can light up or open a curtain.
- **How the maker appears on the card**, and where the rocket lands.
- **The trip off the rim:** Jupiter flies, Mercury sails; others can have their own or none.

Keep these identical, because people learn them once: tap, keep, swipe away, the door, おうち, the pouch, the heart, visiting, 88 h.

## 6. Decided (2027-01-02)

| # | Question | Decision |
|---|---|---|
| D1 | Keep outside | The owner: as Jupiter, automatic, on all planets (see function 9) |
| D2 | Venus: lying down | Stays, as Venus's Showtime |
| D3 | My own works under 88 h float round MY place | Yes |
| D4 | ゆったり and おと | Go |
| D5 | Walking to the door | Fine when short and without a button |
| D6 | A visible でる in Jupiter's rooms | No, Jupiter's rooms stay as built |
| D7 | Before a planet opens | Rocket both ways. The trip off the rim: yes, on all planets, as step 5 (section 3.0) |
| D8 | `/jupiter` shows the plaza for everyone | **Open**, waits for the owner |
