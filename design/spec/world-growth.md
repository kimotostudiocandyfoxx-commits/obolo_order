# World growth, storage, content display and Bati forms (decided 2026-12-17, user-approved)

> **OUTDATED in part (2026-12-19), see `design/DECISIONS-LATEST.md`:** §1 "islands removed" (sky islands are back), §3 "the Moon shows no content objects" (the Moon is the vault and shows works), §3 / §5 "Uranus goods" (Uranus = 3D data), §2 double-tap keep (tap the card = keep, final).

Design only. Companion to `trip-jupiter-simple.md`, `trip-engine.md`, `trip-playbook.md`, `planet-mini-redesign.md`, `bati-partner-migration.md`, `uranus-town.md`, `member-3d.md`, `mini-3d.md`. Items marked [USER] still need the user.

## 1. Jupiter trip (simple version, default since R105)
- Start: only My Tree (about 1/3 of the old height). A ring of up to 8 PUSHED trees (permanent, fixed slots, filled far side first). Friend and oshi butterflies fly around.
- Leaving the ring: 2-3 unpushed category trees grow from below with ink strokes at medium distance (27-45 ahead). Tap a tree = panel (category, sample posts, push button). Tap a butterfly = collect (butterflies are judged first; pushing never moves butterflies).
- Trees are radially symmetric. The ground keeps the current sphere curvature. Removed for good: forest, terrain, sky layer, islands, closed-sphere expansion ideas.
- Inside My Tree (the door): a gallery of artworks WITH WINGS (the work itself) for works older than 88 hours. Works younger than 88 hours fly outside as the member's winged-mini butterflies.
- Friend visit: their tree, their fresh butterflies, their ring of pushed trees (only if `ringPublic`), a door to their gallery.

## 2. Collecting rule (all planets)
- Tap a person: fly to them and preview their work briefly. Tapping another person just goes there without keeping.
- DOUBLE-TAP (or a slow second tap on the same person) = KEEP into Bluena (brush-stroke trail, no glow). The person then flaps away.
- No sorting during the trip. Stars 1-3 and delete come later on the Moon.
- People (butterfly minis) hold their favourite-uchiwa in the LEFT hand. The uchiwa shows only the favourite word, large and readable.

## 3. Content display (the thing a person made, shown beside the person)
- A large circular holographic thumbnail DISC behind and slightly above Bati + member, edged with a hand-painted ink-brush ring. It reads as "thumbnail shown by magic". It does not need to be on the right-hand side; each planet chooses where it reads best.
- Per-planet ring decoration: Mercury vinyl record, Mars film perforations, Jupiter gilded wing frame, Venus radio arcs, Uranus ribbon, Pluto page edges, Neptune bubbles, Saturn record grooves.
- LOD: only the targeted / nearest person shows the big disc; others show a small mark. The Moon shows no disc and no content objects (the Moon is a making place; works in progress are NOT shown).
- Content per planet (code: `packages/shared/src/finds.ts`): Jupiter art, Mercury songs, Mars video, Venus radio shows, Uranus goods, Pluto stories/books, Neptune games, Saturn voice.
- Saturn: the content is picked up on the ground and Bati + member ride ON TOP of it (the record).
- Whether the content looks magical or plain is per planet; default is a light magic feel (ink ring) but never glow.

## 4. Controls
- Turn-then-go steering. Default scheme C. Query `?ctl=a|b|c|legacy` for comparison. Jupiter steering ships with the Bati fixes in R106 (user approved bundling).

## 5. Vault and displayed items (growth)
- The Moon holds a private VAULT: unlimited storage of the member's own works, with a separate area for things collected in Bluena. Only the member sees it.
- Each planet's public My Tree / My Shop / My Record / My Shell shows up to 88 displayed items: newest first by default; the member can pin favourites or choose from the vault. Works younger than 88 h are outside and not counted. The shop shows fewer (about 30).
- 8 growth stages by displayed count, early stages fast. Suggested thresholds: 1, 3, 6, 11, 22, 33, 55, 88.
- Growth is parametric between 3-4 painted key forms. Maximum height is capped so the member never gets lost (compass and fog stay).
- Why limit to 88: keeps the public place readable and the trip light, gives the choice meaning (curating), and the vault removes any fear of losing things.

## 6. Data model sketch (per member)
- `vault`: items (own works, collected items), unlimited.
- `displayed`: per planet, ordered list of item ids plus `pins`.
- `stage`: derived from displayed count.
- `pushedCategories`: max 8, `[{categoryId, pushedAt}]`, order = slot order.
- `followed`: users. `ringPublic`: boolean.
- Phasing for the 300-user test: data shape + stages 1-3 first; stages 4-8 later.

## 7. Bati as THE shape-shifting partner
- Bati = plain round body, soft pastel / opal, same calm dot-eyes face, member-chosen colour. Optional add-ons: none / moon mark / sun mark / ears matching the member / tiny nubs. The member holds the uchiwa; Bati has no arm.
- Nine forms: Moon (the member hugs Bati); Jupiter (big winged Bati, the member clings to it; make Bati larger); Uranus (balloon whose existing short wiggly ribbon tentacles below hold the basket ropes; do NOT grow new arms); Mercury jelly and Venus cloud (the user's liked reference models, `user-ref-liked-mercury-venus.png`); Mars capsule-dome opal saucer (`user-pick-mars.png`, chosen); Neptune clam; Saturn ball with ring (rides a record); Pluto ink-blot bird with the shared face.
- Method: image first (GPT Image 2.5 with the critic), then 3-4 views, Tripo multi-view, bake. Per member head: painted head to Tripo (about 59 yen). QA gates: head size / silhouette, holes, hands.
- Migration plan and [USER] story decisions: `bati-partner-migration.md`.
- Bike (pearl record-wheel tricycle) is reserved for the Moon, later. Uranus stays walking (shopping streets, balloon-house shops, kit-of-parts facades; see `uranus-town.md`).

## 8. Open
- Bati migration [USER] items (egg stays? wording of "favourite thing", what "transform" means, half-moon Bati2).
- Pluto and Neptune details; per-planet disc position; stage key forms to paint.
