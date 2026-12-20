# Showtime: the sofa next to My Tree (draft, 2026-12-18)

A plump, luxurious sofa stands on the grass right beside the player's My Tree. Tap it, and the view drops into the seat: first person, with the garden ahead like a stage. Posts then play one after another at a brisk tempo until the player gets up.
- Concept screens: `design/style-ac/planetmini/rounds/r69-showtime-*.jpg` (b75 sofas, b76 screens).
- Card pattern A comes from the R118 meadow tap card.
- **Client answers (2026-12-18)** are folded in below:
  - friends = the app's **ダチ** (the people near My Tree);
  - only **new posts (88 h or younger)**;
  - the player's **own posts are never shown**;
  - **BGM later** (audio hook, off for now);
  - **several sofa designs**;
  - the mechanism is **generic across planets** (a content provider per planet; art for Jupiter first).

## 1. Flow
1. **Sofa.** In the meadow, next to My Tree. Several designs are offered (r69 sheet, candidates 1–6; Gemini's top picks are 6 and 3). The default is sofa 6: peach velvet, scalloped back, gold piping, a small round side table with a teacup. Tap it, or fly onto it.
2. **Sit.**
   - About 1 s: the camera dips down into the seat, and the sofa's arms and cushions frame the bottom corners of the screen.
   - The player's own avatar is hidden in first person.
   - The garden stays live but calm (friends and butterflies drift, no input).
3. **Showtime.** Posts play, each 4–6 s, moving through segments (§2). A short brush **bumper** marks each new segment, e.g. 「ここから推しの投稿」.
4. **Interact.**
   - **Tap the screen:** the controls fade in (pause, previous, next, close) for 3 s.
   - **Tap the current post:** it opens as the big round **card A**. Tap the card to keep it in Bluena (it goes to the inbox, +1; no undo (client 2026-12-18)); swipe it to skip.
   - The **author chip** opens 「この人のところへ」 (visit this person's garden, the visitor view; this ends Showtime).
5. **Leave.** The close button, or swiping down from the top: the camera rises out of the seat and the player is beside the sofa again.

## 2. Queue
The queue is built when the player sits down, then extended lazily.
1. **Friends (ダチ).** Posts by the player's ダチ, the people shown around My Tree. Newest first.
2. **Oshi.** Posts in the player's pushed categories (the home oshi ring, up to 8 trees). Interleaved round-robin across the categories so one category doesn't dominate.
3. **Oshi trees.** Posts gathering as butterflies at the 8 oshi trees in the front plaza (the same pool the meadow shows), newest first.
4. **Endless.** Reshuffle segments 1–3, still only posts 88 h or younger, avoiding repeats where possible.

Only posts **88 h or younger** are used in every segment, and the **player's own posts are always excluded**.

Rules:
- **Dedupe within a session:** a post appears at most once until segment 4 restarts. Segment 4 shows unseen posts first, then the least recently seen.
- **Seen memory:** a per-user `seen` set (post ids plus timestamps, kept about 7 days, capped at about 2k). Seen posts come last in segments 1–3 on later sessions.
- **Skips:** if the player skips the same author 3 times in a session, that author drops for the rest of the session.
- **Empty segments** are skipped silently, without a bumper.
- **Pool smaller than one loop:** if few new posts exist, segment 4 replays the seen ones in a new order. After a full replay, a calm end card offers 「空の島をのぞく」 (explore the sky) or 立ち上がる.

## 3. Pacing
- **Duration:** 5 s per post by default. Very wide or tall images get 6 s, a gentle pan (Ken Burns-style) inside the frame.
- **Transition:** a brush wipe or flutter of about 0.6 s between posts.
- **Bumpers:** 1.5 s.
- **Paused state:** the post stays and the garden keeps drifting.
- **Speed setting:** ゆっくり 7 s, ふつう 5 s, はやめ 3.5 s, stored per user.
- **Reduced motion:** no camera dip and no pans; crossfades only.

## 4. Presentation (pick from b76: A, B or C)
- **A:** a big floating painted frame in the centre, with the garden behind.
- **B:** butterflies carry the frame in, then fly off.
- **C:** a curtain/stage proscenium in front of the garden, with the frame hanging like a painting.

**Result (r69, Gemini):** A ranks first, then C, then B.
- Build **A**, the straight floating frame (never tilted) with paging dots, as the steady state.
- Dock **C's controls** at the screen edges: close top-left, pause top-right, prev/next at the sides, keep and 「この人のところへ」 at the bottom.
- Keep the keep preview small so it never covers the art.
- B's carriers came out as little winged people; if we keep an arrival flourish, use real butterflies, only at segment starts.
- Keep the sofa rim thin in first person (bottom 15–20% at most).
- The sit transition can be tapped through.
- The placed-sofa render invented a coins/level/missions HUD; that is not our UI, so ignore it.

## 5. Controls and UI
- Everything sits in the bottom third, except a small close button at the top-right.
- Progress shows as dots or a thin brush line.
- The author chip sits bottom-left, the keep action through card A in the centre.
- The **「この人のところへ」** chip sits next to the author chip.
- No emoji and no "AI" wording. Large Japanese labels.

## 6. Audio (later)
- **Now:** no BGM. Showtime exposes an audio hook (`onSegment`, `onPost`, `onKeep`, `onLeave`) with audio **off** by default.
- **Later:**
  - a calm BGM loop plus garden ambience, a soft page turn per transition and a chime on keep;
  - follows the app's mute and volume settings;
  - fades out when leaving or when the tab is hidden.

## 7. Data needs
- **Friend list:** the player's ダチ (the people near My Tree; existing meadow friends).
- **Posts:**
  - fields: id, author, image, title, category, `publishedAt`;
  - **only `now - publishedAt <= 88 h`**, author ≠ the player.
- **Seen set** (per user) and the speed setting.
- **Generic per planet:** a `ShowtimeProvider` interface supplies the segments for each planet, so the sofa and player are shared.
  - `segments(): [{id, label, fetch(cursor) -> posts}]`;
  - `render(post)`: a card for art (Jupiter); later a cover plus 15 s audio clip (Mercury), a muted short video (Mars), a voice snippet (Saturn), and so on.
  - Jupiter = art, first.

## 8. Performance plan
- **One context:** the home meadow scene stays loaded. The camera moves into the seat and **no new 3D scene** loads.
- The meadow's update rate drops: friends and butterflies run at lower simulation rates, and far LOD stays.
- Posts are 2D textures on one card mesh, or a DOM/canvas overlay above the canvas.
- Preload the next 3 images. Release textures older than 5 posts.
- **Target:** the same fps as the meadow at dpr 1. Showtime adds at most 2 draw calls (card + frame).

## 9. Edge cases
- **No friends:** start with oshi, and the bumper says 「推しの投稿から始めるよ」.
- **No posts at all:** a cosy empty state (the sofa view with an easel) and a hint to push trees or explore the sky islands.
- **Tab hidden or app backgrounded:** pause, and resume where it was.
- **Network slow:** show a soft painted placeholder and skip after 3 s if the image is still not loaded.
- **Reported or blocked authors:** excluded from the queue.
- **Reduced motion:** see §3.

## 10. Break reminder (dropped 2026-12-18: Showtime may run for hours on a big screen like room decor; see §15)
After about 30 min of continuous Showtime, a gentle card says 「ちょっと休憩しない？」 with 続ける / 立ち上がる. It is on by default and can be turned off in settings, and it never interrupts mid-keep.

## 11. Risks
- **Passive watching might replace exploring:** keep the 「この人のところへ」 and keep actions prominent, and end segment bumpers with a hint to visit the sky.
- **Too fast or too slow for different people:** the speed setting and pause cover this.
- **Thin content during the 300-user test** (only 88 h or younger): seeded posts from synthetic members, plus the replay and end card (§2).
- **Repeats:** the seen memory and dedupe.
- **Performance on older iPads:** no new scene, only 2D cards.

## 12. Phased plan
- **Phase 1 (test):**
  - the sofa and the sit/stand transition;
  - presentation A with butterfly arrivals at segment starts;
  - segments friends → oshi → oshi trees → endless;
  - controls, card A keep, author chip with 「この人のところへ」;
  - audio hook only (BGM off);
  - 2–3 sofa designs to choose from;
  - the `ShowtimeProvider` interface with the Jupiter art provider;
  - seen memory (session plus 7 days);
  - empty states and pause on hidden tab.
- **Phase 2:** the speed setting, presentation C (stage curtain) as an option, the break reminder, skip-author learning.
- **Phase 3:**
  - Showtime with a friend: both sit, and the same queue plays in sync;
  - themed sofas as rewards;
  - per-planet providers and seats (Mercury listening party for songs, Mars cinema for video);
  - the BGM.

## 13. Answered (2026-12-18)
- Friends = ダチ, the people near My Tree.
- Only posts 88 h or younger. The player's own posts are never shown.
- Oshi and oshi-tree segments as described.
- BGM is planned but not now (hook, off).
- Several sofa designs.
- The mechanism spreads to the other planets (provider interface).

## 14. Still open
1. Should keeping in Showtime be **one tap on the post** (fast), or always through card A first? Suggested: card A, as elsewhere.
2. Should **「この人のところへ」** end Showtime, or come back to the sofa after the visit?
3. **Speed:** is 5 s per post right? Should the player be able to change it?
4. **Sofa choice:** offer all designs from the start, or unlock them over time?
5. Do we want the **break reminder** (on by default)?
6. Should **friends see** that you are on your sofa watching their posts (e.g. a small sofa icon)?

## 15. As built, phase 1 (lab, 2026-12-18)
Lab: `/lab/trip-jupiter?world=meadow`. The client's later decisions replace parts of §1, §4, §5 and §10.
- **Sofa: r69 #4** (the bean sofa with a plaid throw) in a softer dusty lilac. It is a procedural placeholder: one merged painted mesh of 2.6k triangles (`components/showtime/sofaModel.ts`). It stands beside My Tree's south-east flank (`SOFA_SPOT` in `meadowSofa.ts`) and faces the plaza. `?sofaglb=/path.glb` swaps in a model later. There is no side table, since #4 has none.
- **Sit:** tap the sofa, or fly onto it (it re-arms once you are 4.5 away). A lilac brush wipe closes the meadow (one WebGL context). The Showtime stage opens standing behind the sofa, and the camera dips into the seat (1.5 s). The sofa's puffy arms and the throw then frame the lower corners (bottom ~18 %).
- **Background:** the garden behind is out of focus. It renders at 1/4 resolution and gets a separable gaussian blur, 2 iterations, with no bloom. The blur fades in as the camera settles.
- **Posts are round:** each one is a round picture in **the Jupiter winged round frame**: a wooden rim, a cream title plate, small white feather wings.
  - It is the shared kit's `WingedContainer` (`components/frame`), a DOM layer placed every frame from the stage's 3D flight (`framePoses()`). It follows the user's round / square setting.
  - `?showframe=3d` draws the old 3D placeholder (`components/showtime/wingedFrame.ts`) instead.
  - The winged frame (1.6 ring diameters) fills the short screen side: the ring is 0.62 of the width on portrait, and 0.72 of the height on landscape (`lib/showtime/layout.ts`).
- **Arrival:** the frame glides in from far away along a soft curve, from the left, the right or below in turn (`?showfx=` fixes one). Its wings flap hard, then ease to a calm flutter. It settles, then floats gently.
- **Leaving:** it flies off up and away to the other side while the next one arrives.
- **Reduced motion:** plain fades and no camera dip.
- **Queue** (`lib/showtime/queue.ts`):
  - order: ダチ → 推し (pushed categories) → 推しの木 (the butterflies at the 8 oshi trees), mixed 3 : 1 : 1 while the leading source lasts;
  - only posts ≤ 88 h old, never the viewer's own, deduped (the earlier source wins);
  - unseen first (newest first), then seen (least recently seen first);
  - endless reshuffled rounds, never repeating the last post first;
  - a brush bumper at each change of the leading source (no ダチ: 「ここから推しの投稿」 + 「ダチの新しい投稿は まだないみたい」), and 「もういちど ひとめぐり」 at each new round;
  - seen memory: localStorage, 88 h + 1 day, 2k cap.
- **Provider:** `ContentProvider { planet, load(ctx) → {dachi, oshi, oshiTree} }` with items `{id, authorId, authorName, title, image, createdAt, kind, source}` (`lib/showtime/types.ts`). In the Jupiter mock (`jupiterProvider.ts`), ダチ are the meadow's friends round My Tree and the tree posts are the oshi trees' butterflies. They use the same pictures the meadow's tap card shows.
- **Pacing:** 5 s per post after it lands (`?showms=`, `?showfast=1` = 1.2 s), and 2.2 s per bumper.
- **Minimal UI**, gestures first:
  - tap: icon controls fade in (close; prev / pause / next; a little house = この人のところへ) and out after 3 s;
  - swipe left / right: next / prev;
  - swipe down: stand up;
  - tap the picture: card A. Tap the card to keep it (Bluena, scene key `showtime:<id>`, kept at once with a +1, no undo), swipe it to skip. A post already kept just closes.
  - The only words are the author name chip, the title plate, the bumpers and the empty state.
- **この人のところへ:** goes to `?visit=friend1|friend2` for ミオ / ソラ. Other authors get a short toast (not reachable in the lab yet). It ends Showtime.
  (2026-12-19: it now uses the plaza visit flight, `visit-plaza.md`: the Van Gogh wipe to ミオ's / ソラ's マイ＜惑星名＞ as a guest, without a page reload.)
- **Ambient:** no break reminder (removed by client decision), no timeouts, no "are you there". It pauses only while the tab is hidden, and the viewer's own pause survives a hidden / visible cycle (`lib/showtime/machine.ts`).
- **Empty:** a calm card with a 「ホームにもどる」 chip. No ダチ: the run falls through with the skip bumper.
- **Audio:** an audio hook (`lib/showtime/audio.ts`: segment / post / keep / leave) is present and off. `?showbgm=1` plays a quiet synthesised placeholder pad that follows mute and the music level. Light existing SFX play on bumpers, swipes and the card.
- **Performance** (swiftshader, 390x844, dpr 1), seated steady state:
  - 21 draw calls, 16k triangles; the frames are DOM (3D frames with `?showframe=3d`: 30 calls, 18k);
  - during the 1.5 s sit / stand both the sharp and the blurred garden draw: 36 calls, 34k for about 0.5 s;
  - the cliff is left out and crowns use the far LOD, since the garden is blurred anyway;
  - adaptive dpr: it drops to 1 if fps < 40 for 2 s.
- **Flags:** `?showtime=off`, `?start=showtime`, `?showfast=1`, `?showms=`, `?showfx=left|right|below`, `?showbgm=1`, `?showdachi=0`, `?showempty=1`, `?showseen=reset`, `?showblur=0`, `?showfans=0`, `?sofaglb=`, `?debug=1` (stats).
- **Tests:** `lib/showtime/*.test.ts` (queue, provider, machine, flags, seen, layout) and `components/showtime/sofaModel.test.ts` (triangle budgets).

### Still open (phase 1)
1. The kit's frames flap by CSS at a steady rate: the arrival cannot flap harder yet (a `speed` change re-renders).
2. The final sofa model (#4, softer colour) as a GLB.
3. Keep needs card A first (now) or a single tap on the post?
4. Does 「この人のところへ」 come back to the sofa after the visit? (Now it ends Showtime.)
5. The speed setting (5 s now).
6. The real ダチ / oshi data from the server (provider interface ready), and the per-planet providers (Mercury songs, Mars video …).

## 16. Look pass (2026-12-18, batch 2)
- **Sofa in the meadow's look** (`components/showtime/sofaVariants.ts`). Every design uses:
  - the meadow's warm-brown ink outline, the same inverted hull the trees wear (`?ink=shodo` included);
  - the toon ramp;
  - painted vertex colours with a brushy cloth / wood grain in the shader.

  Three designs, each under 2.7k triangles and 2 draws:

  | `?sofa=` | Design | Look |
  |---|---|---|
  | `a` (default, recommended) | Cloud sofa | puffy lobes in a pastel patchwork |
  | `b` | Garden bench | wood with big cushions |
  | `c` | Stump armchair | bark back, leaf cushion, flower pillow |

  `?sofa=bean` brings back the earlier lilac bean. The seated foreground follows the design and wears the same ink.
- **Seat views** (`?showseat=`):

  | Value | What is in the foreground |
  |---|---|
  | `fp` (default) | first person, the sofa's arms |
  | `back` | your own head and shoulders from behind, big, out of focus, cropped by the bottom edge |
  | `pair` | your head (left) and Bati (right) |

  - `back` and `pair` swap the sofa arms for these silhouettes and sway a little.
  - They are your own rig (the meadow's hero kit), baked once into 192 px cards and blurred: 1–2 draws, 4 triangles. They are WebGL, so they never block touch.
- **Author** (default since the client's pick; `?showauthor=off` = the name chip only): the post's creator (their member on their Bati, baked once per member into a sharp 256 px portrait) rides beside the frame's lower left. It arrives, floats and leaves with the frame.
- **Rich look** (`?showrich=0` = off, for comparison):
  - a warm painted vignette and a fine paper grain over the out-of-focus garden (no glow);
  - a few petals drifting down across the view now and then.
- **Why it looked cheap** (findings):
  1. **Empty foreground:** nothing between the viewer and the frame, so no depth and no sense of company. The seat views, the author and the petals answer this.
  2. **Flat background:** the blurred garden was an even pastel wash with no value structure. The vignette and grain give it a painted edge.
  3. **Foreign sofa:** it had no ink outline, so it did not belong to the meadow.
  4. **A lone frame:** a post with no person attached reads like a slideshow.
  5. **Typeface and plate:** a separate worker owns these.

## 17. Client picks (2026-12-18, batch 3)
- **Seat view:** first person only. The `back` / `pair` foreground heads remain only as a dev comparison (`?dev=1&showseat=back|pair`).
- **Sofa: the round floor pouf** from the client's reference, now the default (`?sofa=pouf`).
  - Shape: a big low plump disc, a bulging side wall, a gently domed top, a thin piping line round the top edge.
  - No tufting dents. A soft fur-like grain and a velvety rim shade it, with the meadow's warm-brown ink outline and toon ramp.
  - One small round cushion of the same colour sits on top.
  - Cost: about 1.5k triangles, 2 draws.
  - Seated, the pouf's top and rounded front rim cross the bottom of the view.
- **Pouf colourways** (`?sofacol=`):

  | Value | Colour |
  |---|---|
  | `a` (default) | cream-beige |
  | `b` | soft pink |
  | `c` | butter yellow |
  | `d` | mint |
  | `e` | lilac-grey |

  The earlier candidates stay for comparison only: `?sofa=a|b|c|bean`.
- **Author:** the creator riding with the frame is now the default; `?showauthor=off` shows the name chip only.
- **Sheet:** `design/style-ac/tripjup/showtime-pouf-colours.jpg` (meadow phone, seated phone, meadow 820x1180).

## 18. Client picks (2026-12-18, batch 4)
- **Default sofa:** the patchwork cloud sofa (`?sofa=a`) is the default again, in its gentle pastel cushions. `?sofa=pouf` keeps the pouf for comparison.
- **Placement:** right by My Tree's root on its east flank (18° from east, 5.4 from the trunk centre; `SOFA_AT` in `meadowSofa.ts`).
  - It stands square to the trunk line, back to the tree, seat facing out into the meadow, so the seated view looks away from the tree.
  - It is clear of the round door, the path and the start route.
  - The sit-down and stand-up camera moves follow the new orientation.
- **Sheet:** `design/style-ac/tripjup/showtime-cloud-sofa-placement.jpg` (meadow phone + 820x1180, sit-down, seated phone + 820x1180).

## 19. Audit fixes (2026-12-18)
- **Creator rider:** the bake frames the whole rig with a margin. Its right wing used to be cut by a straight edge because the box was sized from the height only. It now shows at 124 px.
- **Keep is final:** a +1 and no undo, everywhere in Showtime.
- **Seated cloud sofa:** two smooth round armrest lobes at the lower corners. The flat front cushion band with its kinked outline is gone, and the foreground ink is thinner.
- **First-run hint:** shown once per viewer (`showtime-hint-v1`); `?showhint=1` forces it and `?showhint=0` hides it.
  - It has no words: a painted hand swipes sideways (next / prev), then down with a soft chevron at the bottom (stand up).
  - Any gesture ends it.
  - While the controls show, a small down chevron sits at the top so standing up stays discoverable.
- **Touch check:** run with real CDP touch events (Chrome mobile emulation, 390x844), all working:
  - swipe left = next, swipe right = previous;
  - tap empty space = the controls, which hide again after 3 s;
  - tap the frame = card A; swipe the card = skip;
  - swipe down = stand up, back to the meadow.

## 20. Fast sorting (owner decision 2026-12-19; `?showspeed=slow` = the earlier card-A flow)
- **Tap the shown picture = keep.** The keep is final (no undo). The frame flies into the pouch at the top left in 0.3 s, wings beating fast, while the pouch pops with a +1, the Bluena count and a few brush dabs. The NEXT post starts arriving at once, overlapping the exit. There is no card A in this mode.
- **Swipe left / right / up = not wanted.** The post is thrown that way in 0.28 s and the next one arrives at once. Swipe down still stands you up. Previous is only on the controls (‹) and the keyboard.
- **Timing:** arrivals take 0.7 s along a shorter curve (fast mode), and the gentle fly-off 0.5 s. The current post leaves immediately on an action, even before the next picture has loaded.
- **Lean-back auto-advance stays:** 5 s after a post lands (`?showms=` to tune). Any action restarts the clock for the new post.
- **Guards:**
  - a tap in the first 120 ms of a new post is ignored;
  - the same post is never kept twice in a session or in Bluena; a repeat tap just moves on;
  - a WRAPPED for-sale post is never kept or bought by a tap on the picture (a soft "no" sound). Only its round gift chip unwraps it (the mock purchase, `onPurchase`). After that, a tap keeps it like any post, and a swipe skips it.
- **Touch-tested** with real CDP touch events at 390x844. Verified: a tap keeps and the next post is in place within about 0.2 s; skips by left and up swipes; a tap on a wrapped post changes nothing; the gift chip unwraps; a tap after unwrapping keeps. The 120 ms double-tap guard is in the code, but the test's two taps landed further apart than that, so both counted as separate keeps; it is not verified.
- **Frames:** `design/style-ac/tripjup/showtime-fast-sorting.jpg`. Keep at 60 / 180 / 320 / 520 / 900 ms, skip at 80 / 220 / 420 ms, then the wrapped for-sale post and the same post unwrapped.

## 21. Oshi tree seats (owner 2026-12-19)
- **What:** a one-person seat at the root of every oshi tree: the 8 ring trees of the home plaza, and an island's sub trees.
  - It is the cloud sofa in miniature: same patchwork, toon shading and ink outline (`components/showtime/seat.ts`).
  - It stands on the plaza side of its tree, back to the tree, facing the middle.
  - Its look comes from the planet config (`lib/planet` `PlanetConfig.seat?`, read by `seatThemeOf`). A planet with none gets the template cloud seat, tinted like the world on a placeholder planet.
- **Sitting:** tap the seat, fly onto it, or press Enter when right by it. The same wipe, sit-down camera and first-person view as the My Tree sofa. The seat's own tree is left out of the stage (it is behind you), and the plaza's middle tree stands ahead.
- **Feed:** ONLY that tree's posts of 88 h or younger. They are not mixed with other sources and there are no bumpers. Fast sorting as built: tap = keep, swipe = skip.
  - The tree's uchiwa word sits at the top in the uchiwa word face. No extra buttons.
  - The seen memory now lasts 7 days (`SEEN_DAYS`).
  - The My Tree sofa keeps the mixed source.
- **Source:** the Showtime player takes `source: ShowSourceSpec` (`lib/showtime/source.ts`):
  - `{ kind: 'mix' }` (default);
  - `{ kind: 'tree', id, word, category? | items? }`;
  - `{ kind: 'inbox' }`, a typed hook for the Moon's Bluena inbox, empty for now.

  Home trees use the provider's posts of the tree's category. An island sub tree passes its own posts.
- **Empty tree:** if the tree has no post of 88 h or younger, you do not sit down. A calm note shows instead: the sky's sleepy painted cloud and one line, 「○○の木は いま ねむっているみたい」. Lab: `?showempty=1`.
- **Stand up:** back in front of that seat's tree, not at the My Tree sofa.
- **No clutter:** a seat shows only within 9 of the player, at most 2 at once (the nearest), with a soft pop in and out (instant with reduced motion). Seats are depth-tested like any world object.
- **Cost:** ONE instanced mesh for every seat plus its ink hull twin sharing the instance matrices, so 2 draws in all and about 1.3k triangles per shown seat. Seated, the tree feed costs 22 calls and about 15k triangles.
- **Screens:** `design/style-ac/tripjup/showtime-tree-seats.jpg`: the seat near its tree (phone), the seated tree feed with its word, standing up by the tree, the empty note, then the near and seated views on 820x1180.
- **Rule for the rulebook (suggested):** 「推しの木のそばの小さな椅子に座ると、その木の88時間以内の投稿だけをサクサク仕分けできる（マイツリーのソファはミックス）。投稿がない木では座らず、ねむっている雲を出す。」
- **Island seats checked (2026-12-19):** on the ラーメン island, phone (touch) and 820x1180.
  - 「とんこつ」 has posts, but none of 88 h or younger, so it shows the calm note and you do not sit.
  - 「家系」 plays only its own posts, with 「家系」 at the top: 22 calls, about 15.4k triangles.
  - Swipe down stands you up by that tree on the island.
  - Sheet: `design/style-ac/tripjup/showtime-island-seats.jpg`.

## 22. The creator in 3D: a quality ladder (owner 2026-12-19)
- **The 2D bake is replaced.** The post's creator is a live 3D figure in the Showtime stage, under the frame's lower left. It arrives and leaves with the frame, turns a little toward it, and gets a gentle bob and the clip's own wing flaps. Its name chip (Kaisei Decol) is placed under the figure every frame.
  - `?showrider=bake` keeps the old bake for comparison; `?showauthor=off` shows the name chip only.
- **The seated corner lumps are removed** by default (`?showarms=1` brings them back): the view is the blurred garden, the frame and the creator.
- **Tiers** (`?riderq=s|m|r`):
  - **S**: the meadow's near-LOD friend kit (`sit`: the member on their Bati, real head, hero wings). Instanced; +4 draws, about 4.4k triangles.
  - **M**: the lab rig (`createPlanetMini`, the planet's Bati form via `riderForm()`, real `planet` clip) without its ink hulls. About 37k triangles, 18 draws. A mesh simplifier broke the painted Bati's UVs, so a true 8–12k M needs an offline-decimated GLB.
  - **R**: the same rig with ink hulls (the character viewer's model). About 47k triangles, 20 draws.
  - Defaults: R on tablet / desktop (short side ≥ 700), S on phone.
  - Automatic step-down: at dpr 1 with fps < 34 for about 1.5 s, R → M → S.
- **Owner policy, never wait:**
  - S shows with the frame at once, in about 2–40 ms (its six heads are prefetched when Showtime opens).
  - R takes over when ready, with a small petal / silver-dab puff and a 0.28 s scale pop.
  - A post that is leaving never switches to R, and falls back to S at once, so at most ONE rich figure is ever drawn.
  - The next creator's rig is prefetched in idle time when their post is next.
  - Rigs are cached in memory, at most 2 (LRU).
- **Measured** (software GL in the test browser; real phones / iPads are much faster on the GPU side):

  | Seated scene | Draws / triangles | Main-thread ms/frame | rAF fps, phone 390x844 (tablet 820x1180) |
  |---|---|---|---|
  | No rider | 20 / 15.2k | 0.7–1.2 | 43–46 |
  | S | 24 / 19.6k | 1.3–1.6 | 36–49 (14–21) |
  | M | 33 / 48.7k | 1.2–6.7 | 32–35 (9.5–16) |
  | R | 35 / 58.5k | 1.7–2.8 | 25–35 (14.5–16) |

  - With an R rider on screen, the arrival overlap with the kit costs 39 draws / about 63k triangles.
  - Time to first visible figure: 2–40 ms (S).
  - Time to R: cold 1.4–3.9 s; warm (prefetched next creator) 1–27 ms.
  - The rig load measures 0.8–2.6 s from request to ready. Files: `body-robe.glb` 147 KB, `bati-jupiter-v5.glb` 66 KB, a head GLB 74–146 KB, `wings.webp` 94 KB, plus 260 KB of `saturn-*.webp` the rig loads for every planet.
  - Estimated texture memory per rig: up to about 19 MB decoded (it includes those Saturn textures, which could be trimmed).
- **Recommendation:** S on phone (cheap, instant, and its big painted head reads well small). R on tablet / desktop, shown S-first with the puff, with the automatic step-down. M only as the middle step until a decimated GLB exists.
- **Pipeline for a rich model per user:** the head is per user (the head GLB from the member's photo); the body and Bati are per planet (`createPlanetMini` forms). Make the rich head once, then decimate it offline into M / S heads, so the kit's head and the rig's head come from the same source. Expressions stay fixed in 3D, and expressive moments use 2D (owner).
- **Frames:** `design/style-ac/tripjup/showtime-rider-3d.jpg` (phone: S then R; 820x1180: S then R).

## 23. Showtime per planet (Mercury first) — as built 2026-12-19

The Showtime look comes from the planet config (`PlanetConfig.showtime`, read by `lib/showtime/theme.ts showtimeThemeOf`), so a new planet plugs in without touching the stage:

| Hook | Jupiter (default) | Mercury | Where |
|---|---|---|---|
| `background` | `meadow`: grass, trees, uchiwa, bushes, flowers, butterflies | `reef`: mint shallows (the ground recoloured by `reefGround`), the plaza's own shell islands with sails and foam (`createReefIslands`; My Island / the seat's own island left out behind you), a few soft sandbars with coral and sea-glass tufts; no butterflies; sea-glass petals | `components/showtime/stageScene.ts`, `reefBackdrop.ts` |
| `seat` | `cloud`: the cloud sofa and the cloud seats | `shell` (owner 12/19 second pass): an OPEN CLAM — a round bowl valve you sit in, the upper valve standing open behind as the backrest, soft rolled scalloped lips, pink-lilac rays outside, pearly nacre inside, a plump pearl cushion and one small round pearl cushion; same footprint as the cloud pieces (solids, eye and camera unchanged); sofa about 2.1k triangles, seat about 1.5k; frames `design/style-ac/tripjup/showtime-mercury-clam.jpg` | `components/showtime/shellSeat.ts`; `seat.ts seatGeometryFor / sofaGeometryFor` (plaza, islands and the stage) |
| `tint` | none | none | placeholder planets borrow the ground tint |
| rider | winged Bati | jelly: tier S = the jelly friend kit (`rider.friendKit`), tiers M / R = the jelly rig (`rider.form`) | `stageScene.ts` |

Unchanged per planet: the blur, the vignette and paper grain, the frames (the planet's frame theme: Mercury's vinyl), and the type (`titleFamily` / `loadWordFont` of the planet theme). The tree seat's word on a reef planet is the island's sail word (`reefWordOf`), never a Jupiter category name.

Screens: the Showtime controls follow `tapMin` (TV: 72 px). On landscape screens where the frame fills the height (desktop, TV), the controls stand as a column at the right edge. Portrait phones and iPads keep their row as before. The seated foreground lumps stay off by default (`?showarms=1` brings back the cloud sofa's arms, only on a cloud-seat planet).

Frames: `design/style-ac/tripjup/showtime-mercury.jpg`.

Mercury sofa, third pass (owner 12/19: "raise the quality"): a modelled open clam. A painted reference (`design/style-ac/planetmini/b84/out/clamsofa.webp`, gpt-image in the conch My Island's look, ¥2.5) went through one Tripo run (¥47) and was decimated to 2.6k triangles with a 1024 webp colour map (`apps/web/public/lab/planet/mercury/clam-sofa.glb`, 60 KB; `components/showtime/clamModel.ts`). It is drawn toon-shaded with the brush detail and the sofa's ink hull. It is fitted to the sofa's box (2.7 tall, at most 4.6 wide and 2.2 deep) and, smaller, to the seat's box (2.1 tall). The procedural clam shows until the file is in; `?clamglb=0` keeps the procedural one. Frames: `design/style-ac/tripjup/showtime-mercury-clam-glb.jpg`.


## 24. The rider's face is never covered (owner 2026-12-19)

The creator rider is placed in screen space (`lib/showtime/riderLayout.ts`, tested). Its face box is the top band of the figure (base ± 0.27 H, from base − H to base − 0.56 H, where H is 1.75 × the ring's radius on screen). It must stay clear of:
- the ring / record,
- the title plate,
- the for-sale 8 disc (the stage gets the plate and disc boxes from the DOM each frame through `setKeepOut`).

The preferred spot is below the frame's lower left. Failing that, the nearest clear spot further down, further left, down-left or to the right. Failing that, a smaller figure (scales 1 → 0.56; a big frame on an iPad portrait leaves little room). The face and the name chip stay on screen, and the move is eased.

`__showStage.riderLayout()` reports the face box and any covered area. The screens matrix fails a run with `rider-face-covered` (scenes `showtime` and the new `mercuryshow`).

While seated, the plaza's home / map buttons are hidden; they sat under Showtime's controls on landscape phones. Frames: `design/style-ac/tripjup/showtime-rider-face.jpg`.

## 25. Steady riders, the real My Tree, the plaza's grass (owner 2026-12-19)

- **Rider spot.** The rider's spot is resolved once per showing. It is resolved against the frame's REST pose, once the frame has landed and the DOM keep-outs belong to that post (`setKeepOut(slot, rects, image)`; at the latest 1.5 s after landing, once seated).
  - The figure pops in right there (about 0.18 s) and stays.
  - A leaving post's rider pops out at that same spot (about 0.14 s, with a small puff of dabs).
  - It never travels with a flying frame, and never eases in from somewhere else.
  - It moves (with a fresh pop) only if a later plate covers more than 4 % of its face.
- **Rider trace and check.** `__showStage.riderTrace()` logs every drawn rider frame. The screens matrix fails on `rider-stray`: a showing's rider more than 6 px from where it popped in, or off screen. Capture: 10 rapid swipes / taps on Jupiter iPad, Jupiter phone, Mercury phone and Mercury iPad give 0 stray. See `design/style-ac/tripjup/showtime-swipe-strip.jpg`.
- **The real My Tree.** Where My Tree is in view (sitting on an oshi seat looks across the plaza at it), the stage draws the real model (`components/showtime/homeTree.ts`): same GLB, growth stage (`homeStage`, the visited host's in their plaza), deco, props, leaf tint and ink as the plaza. Mercury's backdrop already uses the plaza's own My Island and islets.
  - The stage draws nothing until these are in (at most 2.5 s), so the entry never shows a generic tree or a tree popping in mid-move.
  - The seat is hidden before the eye passes through its backrest.
  - Frames: `showtime-entry-*.jpg`.
- **Ground and trees.** The ground uses the plaza's material: the painted ground tile (set c; Mercury's sea tile), the ground tint, and brush grass until the tile loads. The ring trees get the plaza's ink hulls.
- **Clouds.** The clouds' flat bottom is the shared `cloudTex()` (`look.ts`), left to the sky worker so it is fixed once for both.

## 26. No words on sitting down (owner 2026-12-19)

Showtime shows no lead-in text:
- The 「ダチの投稿」/「ここから推しの投稿」/「ここから推しの木の投稿」 bumper cards are gone. Showtime calls the queue with `bumpers: false`; the order ダチ → 推し → 推しの木 is unchanged, and the queue option stays for tests.
- The tree seat's word chip at the top (`show-tree-word`) is gone.

What remains:
- The first-run hint, which is icon-only (a painted hand).
- The empty state (no new posts) and the oshi seat's 「…ねむっているみたい」 note (empty states).
- The name chip under the creator.
- The work's own title plate.

Frame: `design/style-ac/tripjup/showtime-no-leadin.jpg`.

## 27. The cinematic way in and out (owner 2026-12-19; `?showenter=dive|old`, default dive)

`lib/showtime/dive.ts` (pure, tested), `components/showtime/DiveStrokes.tsx`, MeadowCanvas `view.diveCam`, and the stage's `dive` option.

**In** (tapping the sofa or an oshi seat, or Enter next to it):
1. **Push (0.65 s).** The plaza camera pushes in to a close camera above and in front of the seat (`handoffPose`). The globe bend's focus slides to the seat. The planet's painted strokes sweep in from the corners and edges: a vignette that leaves the middle open, in Jupiter's warm pastels or Mercury's mint / pearl / coral.
2. **Hand-off.** Showtime mounts hidden as soon as you tap. Its stage starts at exactly that close camera and reports `ready()` once it has drawn (My Tree / My Island in, at most 2.5 s). The plaza then closes under the strokes; at an oshi seat, the seat's own tree is drawn too so it doesn't vanish.
3. **Swing (1.25 s).** The stage camera swings round the seat, the short way, above its back. It closes in, then sinks into the seated eye while the field of view opens from the plaza's to the seat's (`divePose`).
   - The seat and its tree dissolve (dithered alpha) as the eye passes; nothing pops.
   - The strokes peel away, the blur comes up, and the first work flies in as before.

**Out** (swipe down / Esc / close):
1. The eye rises out of the seat and pulls back to the hand-off camera (1.0 s) while the strokes sweep in.
2. The plaza opens under the stage. Once it has drawn, its camera pulls back from the hand-off camera to its framing (0.7 s) as the strokes peel away.

**Behaviour**
- A tap skips: the push snaps; the swing / rise finish at once (`stage.hurry()`).
- Reduced motion, or `?showenter=old`: the old wipe.
- The same path serves your own plaza and a visited plaza (`?plaza=mio` checked).
- Lab flags: `?diveslow=N` (slow motion for the strips) and `?divestrokes=0` (no strokes, for the continuity check).
- The stage resets the shared bend uniforms every frame (the plaza lives under it during the hand-off).

**Iterations**
- **r1:** the strokes covered the whole screen, the hand-off camera was too close, and the orbit circled at cushion height.
- **r2:** an oval vignette, a further hand-off camera, the swing kept above the seat's back.
- **r3:** the in + out strips; the exit holds at the hand-off camera until the plaza is ready.
- **r4:** a continuity check with no strokes; the seat popped off at the bottom of the view.
- **r5:** the seat dissolves; the seat's own tree is drawn and dissolves.

Strips: `design/style-ac/tripjup/showtime-dive-*.jpg` (phone sofa in, phone sofa in + out r3, iPad Mercury seat in, TV Jupiter seat in, the continuity run without strokes).

In the lab's software GL the hand-off wait and the moves are slowed by the low frame rate: the animations' dt is capped per frame.

## 28. Smooth way in and out (owner R132 on iPad: stutters and freezes)

Measured with `scripts/showtime/dive-perf.mjs` (CPU throttle 4×, phone 390×844, dev server, software GL; every frame interval and long task in the way in and the way out). A CPU profile of the same run comes from `scripts/showtime/dive-profile.mjs`.

| | Before | After |
|---|---|---|
| Way in: worst frame | 9.4 s | 1.4–2.0 s |
| Way in: longest task | 5.8 s | 1.4–2.0 s |
| Way in: total | 26.9 s | 11 s |
| Way out: worst frame | 13.4 s | 0.15–0.38 s |
| Way out: longest task | 8.9 s | 0.13–0.26 s |
| Way out: total | 33.9 s | 3.2–4.9 s |

What was fixed:
- **The plaza's forced WebGL context loss and remount.** The plaza closed at the hand-off: `forceContextLoss` was 3.2 s, and the way out rebuilt the whole plaza. Now the plaza stays mounted but paused (it draws nothing) while seated; the way out just wakes it at the hand-off camera.
- **The stage's dispose** (and its context loss) runs after the way out has played, in idle time. The stage stops drawing at once.
- **Synchronous shader checks.** `getProgramInfoLog` cost 1.1 s. Shader error checks are off (`?shadercheck=1` turns them on). Before the first frame the stage compiles its programs: `compileAsync` where the browser has parallel compile, otherwise one top-level piece per frame, at most 1.8 s.
- **Two scenes rendering at once.** Drawn once and hidden, the stage idles until the plaza hands over.
- **The painted strokes** paint and peel within a 4 ms budget per frame, on a canvas capped at 1 Mpx.
- **Warm-up.** Near a seat, Showtime's code, My Tree's parsed model (Jupiter) and the clam model (Mercury) are warmed in idle time, cached once per page.

In this lab the remaining worst frames are the software renderer drawing two canvases (the "(program)" native time) plus the stage's one synchronous construction (about 0.1–0.15 s at 1×). React dev mode (double effects) doubles the stage construction here; a production build does not. The 50 ms budget in the script is meant for a real GPU or a production build.
