# Mercury: the sea trip (新しい島を探す旅) — spec (draft, 2026-12-19)

Mercury's counterpart of Jupiter's sky trip (`sky-explore.md`). Rules: RULEBOOK R-BASE-01 (Jupiter is the template; only content
and look change), R-BASE-04 (no new game rules: goals / rewards stay the owner's), R-PLAY-02/04 (outside = collect only, same tap
card, auto-keep), R-DATA-13 (only posts <= 88 h fly outside), R-PERF-01/02/04 (dpr 1, one 3D scene, budgets). Planet = data + player:
the shared sky code (`components/sky/*`, `lib/sky/*`) reads the planet config; no Mercury fork of the scene.

## 1. The Jupiter flow, mapped

| Jupiter sky trip | Mercury sea trip | How (data, not a fork) |
|---|---|---|
| Leave the meadow at its rim / gate, soar up through clouds | Leave the reef at its rim / gate: the jelly rises on a spray of foam and glides out over the open sea | the same soar + wipe; `world.explore` on (lab: `?explore=1`); spray tint from the planet |
| Fly high over a painted cloud sea | Glide high over a painted pastel sea (water tile, soft foam patches, a few sky clouds above) | `skyStyle: 'sea'`: sea tile + foam patches instead of cloud lumps / banks |
| Floating grass islands, each with a big tree holding an uchiwa with its category word | Sand islets in the sea, each with a big shell landmark and a **sail** showing the category word (the reef's own sail look) | island look per style: sand / coral bands, shell instead of tree, sail card instead of the uchiwa sprite |
| Islands = other users' oshi trees ("new trees") | Islands = other users' oshi islands of song categories ("new islands"): ボカロ, 邦ロック, アニソン, 弾き語り (placeholders, R-BASE-06) | a per-planet identity pool (`lib/sky/islands.ts` `islandsOf(planet)`); the same endless deterministic field |
| Tap an island: fly there; over it: 降りる -> the island scene (meadow template: category tree + 8 sub trees) | Same: 降りる -> the reef template (category conch + 8 shell sub islands) | `buildIslandScene` on the current planet's style |
| Butterflies on islands (posts <= 88 h), tap = card, auto-keep | Same jelly friends with the song card (3 s sample later, R-PLAY-12 'later') | the shared feeds (`lib/planet/feeds.ts`) |
| Home token, map, edge chips, compass (icons only) | Same | unchanged HUD |
| Winged Bati + member | Jelly + member (`rider.form: 'mercury'`) | already per planet |
| Brush dab trail | Sea wake on the water when gliding low (later; v1 keeps the sparkle dabs off) | `wake: 'sea'` |

Nothing else changes: the field, its streaming, speeds, the scene wipe, resume after reload, the map, the 88 h filter, the keep rules.

## 2. Build (lab only, behind the gate)

- ON by default since 2026-12-19 (owner: "is the sea trip not built yet?"): Mercury's config is `explore: true`, the gate at the reef rim shows, the same lift-off as Jupiter. `?explore=0` is the off switch (no gate, the plaza alone); `?explore=1` still forces it on for a planet whose config is off.
- `PlanetConfig.world.sky`: `{ style: 'clouds' | 'sea', islands: id[] }` (Jupiter = clouds + its 4 identities, unchanged).
- Sea style in `SkyCanvas`: the sea plane is raised to just under the island tops (islands sit in the water, the underside below the
  surface reads as a soft darker shallow), the painted sea tile replaces the cloud tile, the 3D cloud lumps and low cloud banks are
  off, foam patch cards in their place, a few high clouds stay. Islands: sand top + coral bands (vertex colour swap), the big crown
  becomes a shell (one instanced draw, tinted per identity), small crowns small shells, bushes coral. The uchiwa sprite becomes a
  sail card atlas (mast + sail + word, one draw).
- Reuse, no duplicates: the appear / vanish brush FX and the distance streaming land on the branch from other workers; the sea trip
  takes them when they land (fetch regularly).
- Budgets: <= 30 draws, <= 65k triangles at 390x844 dpr 1 (R-PERF-04, coordinator brief); one WebGL context; dpr 1 standard.
- Checks: frames phone 390x844 + iPad 820x1180 (lift-off, cruising, over an island, descent, the island scene), draws / tris per
  frame, Jupiter sky unchanged (before / after), `tsc`, `vitest lib/sky lib/planet`.

## 2b. As built (lab v1, 2026-12-19)

Frame sheet: `design/style-ac/tripjup/sea-explore-v1.jpg`. Code: `lib/planet/planets.ts` (`world.sky`), `lib/planet/current.ts`
(`exploreOn`, `skyOf`), `lib/sky/islands.ts` (`MERCURY_ISLANDS`, `islandsOf`), `lib/sky/sky.ts` (`fieldFor` per planet pool),
`components/planet/reef/seaSky.ts` (sea tile, sand swap, small shells, sails), `components/sky/SkyCanvas.tsx` (style 'sea'),
`components/meadow/MeadowCanvas.tsx` (a Mercury island scene is a reef). Jupiter's sky: same draws / triangles, frames unchanged.
- Cost at 390x844 (software GL): cruise **22 draws / 51-57k tris** (budget 30 / 65k); the island scene is the reef plaza: 37-38 draws /
  85-98k tris, the same as Mercury's own plaza (its streaming / crowd cut by the plaza work applies here too when it lands).
- Not yet: the sea wake behind the jelly in the sky; the island scene's centre shows the reef's full conch house (a category conch
  of its own later); the spray tint of the lift-off; the scene wipe is the shared one (brush strokes).

## 2c. Quality rounds (2026-12-19, owner: "the sea and the land look cheap")

Before / after: `design/style-ac/tripjup/sea-explore-quality.jpg` (phone + iPad cruise, over an island, lift-off). Four rounds:
1. The sea is the plaza's own painted water tile (caustics) over a depth colour in one shader (`seaMaterial`): pale shallows with sand
   showing round every live island, deeper teal further out with a slow large colour drift, a soft broken foam line (and a fainter second
   one) round each islet, sparse flat white sea-glass dabs (no glow). Islets: an organic wavy outline (not a disc), painted sand grain
   (`sandDetail`, colour-preserving), no wavy-shadow blob.
2. Pastel deep colour, the tile lighter far out (no moire), a stronger foam line, small shells in 3 clusters with mixed sizes, a pale
   sea haze toward the horizon.
3. No dark hull line round the islets (it read as a cut-out): the wet sand edge and the foam draw the edge.
4. Smoother outlines (44 segments), softer shell tints.
- Cost: cruise **21-22 draws / 52-58k tris** (budget 30 / 65k). Jupiter's sky untouched (every change is in the sea style).

## 2d. Sky fixes shared with Jupiter (2026-12-19, owner on R130)

- one work per island figure: the idle frame, the tap card and Showtime read the same island post (lib/sky/islandWorks.ts; conformance `sky.samework`; Mercury posts carry record jackets)
- island figures carry their works (idle frames on islands), 3-4 per tree (lib/sky/crowd.ts: Jupiter 4, Mercury 3 by measured cost), collected ones replaced from the tree's own line
- seats beside the trunk / on the camera-side flank of the shell (never hidden behind it)
- the flier's shadow straight below on the island top, fading high up (lib/sky/shadow.ts); the sky fan hangs at the crown's edge

## 3. Owner answers (2026-12-19: all three recommended answers approved)

1. The 4 Mercury island categories in the lab: ボカロ / 邦ロック / アニソン / 弾き語り, each with 8 placeholder sub words.
   **Approved 12/19** (placeholders; names decided later with the rest, R-BASE-06).
2. The islands sit in the sea (not floating in the air). **Approved 12/19.**
3. The sign on an island is a sail with the word (not an uchiwa). **Approved 12/19.**

---

## オーナー向けまとめ（日本語）

- 木星の「空の旅（新しい推しの木を探す）」の**水星版**を作ります。名前は「**海の旅（新しい島を探す）**」。
- 流れは木星と**まったく同じ**です。リーフ（自分の広場）のはしから外へ出る → クラゲに乗って**高いところから海の上**をすべる →
  海に浮かぶ**島**（ほかの人の推しアイランド）を見つける → 島をタップで近くへ → 「降りる」で島の中へ。島の中は水星の広場と同じつくり
  （真ん中に大きな貝、まわりに小さな貝の島が8つ）。
- ちがうのは**見た目だけ**: 雲の海 → **パステルの海**、草の島 → **砂の島＋大きな貝**、うちわ → **帆（ほ）に言葉**。
- あつめるきまり（タップでカード → 自動でブルーナ、88時間以内の投稿だけ外を飛ぶ）は**木星と同じ**。新しいゲームのきまりは足しません。
- まずは**ラボだけ**（いつもの水星には門を出さない）。重さは木星の空と同じ上限を守ります。
- 確認したいこと（おすすめ）: ① 島のジャンル4つ（ボカロ・邦ロック・アニソン・弾き語り）は仮の名前でOK？ → OK を推奨
  ② 島は空に浮かせず**海に浮かべる** → 推奨 ③ 島の目印は**帆に言葉** → 推奨
