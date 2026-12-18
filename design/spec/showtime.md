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
   - **Tap the current post:** it opens as the big round **card A**. Tap the card to keep it in Bluena (it goes to the inbox, +1 with 2 s of undo); swipe it to skip.
   - The **author chip** opens 「この人の庭へ」 (visit this person's garden, the visitor view; this ends Showtime).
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
- Dock **C's controls** at the screen edges: close top-left, pause top-right, prev/next at the sides, keep and 「この人の庭へ」 at the bottom.
- Keep the keep preview small so it never covers the art.
- B's carriers came out as little winged people; if we keep an arrival flourish, use real butterflies, only at segment starts.
- Keep the sofa rim thin in first person (bottom 15–20% at most).
- The sit transition can be tapped through.
- The placed-sofa render invented a coins/level/missions HUD; that is not our UI, so ignore it.

## 5. Controls and UI
- Everything sits in the bottom third, except a small close button at the top-right.
- Progress shows as dots or a thin brush line.
- The author chip sits bottom-left, the keep action through card A in the centre.
- The **「この人の庭へ」** chip sits next to the author chip.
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

## 10. Break reminder (option)
After about 30 min of continuous Showtime, a gentle card says 「ちょっと休憩しない？」 with 続ける / 立ち上がる. It is on by default and can be turned off in settings, and it never interrupts mid-keep.

## 11. Risks
- **Passive watching might replace exploring:** keep the 「この人の庭へ」 and keep actions prominent, and end segment bumpers with a hint to visit the sky.
- **Too fast or too slow for different people:** the speed setting and pause cover this.
- **Thin content during the 300-user test** (only 88 h or younger): seeded posts from synthetic members, plus the replay and end card (§2).
- **Repeats:** the seen memory and dedupe.
- **Performance on older iPads:** no new scene, only 2D cards.

## 12. Phased plan
- **Phase 1 (test):**
  - the sofa and the sit/stand transition;
  - presentation A with butterfly arrivals at segment starts;
  - segments friends → oshi → oshi trees → endless;
  - controls, card A keep, author chip with 「この人の庭へ」;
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
2. Should **「この人の庭へ」** end Showtime, or come back to the sofa after the visit?
3. **Speed:** is 5 s per post right? Should the player be able to change it?
4. **Sofa choice:** offer all designs from the start, or unlock them over time?
5. Do we want the **break reminder** (on by default)?
6. Should **friends see** that you are on your sofa watching their posts (e.g. a small sofa icon)?
