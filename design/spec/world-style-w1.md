# World style W1: storybook opaque gouache (decided 2026-12-17)

The client picked **W1** as the look for the whole app. The source is `design/style-ac/planetmini/rounds/r59-world-w1.jpg` (four screens: Jupiter trip, home with Bati, planet select, inside My Tree), and the direction text is in `planetmini/b57/out/c57-world.md`. W4 (impasto) is dropped. Three things are borrowed:
- from **W2**, the soft planet-select layout;
- from **W3**, a thin mist for depth;
- from **W4**, warm light in interiors.

The look in one line: matte gouache on warm cream paper, with soft umber brush outlines and round plump shapes. It is calm, warm and premium, like a picture book for teens. It is not a toy and not a mobile-game cartoon.

## 1. Palette

| Role | Hex | Use |
| --- | --- | --- |
| Paper cream | `#E8DCC4` | Page base, UI paper, sky haze, light ground |
| Moss green | `#4E6E58` | Foliage mid, wood-token UI accents |
| Terracotta | `#D97D54` | Roofs, warm accents, primary button face |
| Twilight indigo | `#3F4E66` | Night sky, cosmos, deep shadow tint (never black) |
| Apricot light | `#F2B880` | Sunlight, lamp light, highlights on wood |
| Umber ink | `#5A3E2B` | All outlines (see §2) |
| Leaf light | `#B9C978` | Foliage highlight (sun side) |
| Bark mid | `#B07A4F` | Trunks, wood UI |
| Bati opal (pink, lilac, sky, cream) | `#F4C9D6`, `#D9C8EE`, `#CFE3F2`, `#FFF3E4` | Bati only. Its pastel stays its own and is not toned to the world |

Rules:
- No pure black (`#000`) and no pure white (`#FFF`) in the world. The darkest value is indigo or umber; the lightest is cream.
- Each planet keeps its own accent (§8) on top of the cream, umber and indigo base.
- Saturation stays moderate. Bati's pastel is the most saturated thing on screen after the UI's primary button.

## 2. Outline (ink)
- **Colour:** warm umber `#5A3E2B`, never black. At distance it fades toward the local shadow colour (the outline distance fade already in the Jupiter world post).
- **Width:**
  - main silhouettes (characters, Bati, trees, buildings): about 2.5–3 px at 1x phone scale;
  - interior lines (folds, bark grooves, lobe separations): about 1–1.5 px and broken, not continuous;
  - far objects (more than about 40 % of view depth): no interior lines; the silhouette goes down to about 1 px and lighter.
- **Character:** hand-brushed with slight width variation. It thins at the ends and has small gaps. Never a vector-even stroke.
- **3D engine:**
  - inverted-hull ink (`inkMat`) on hero objects and post outlines (depth + colour edges) on the world;
  - post outlines are **masked off faces** (face mask, as already done for `?world=w1`);
  - no outline on particles, UI or mist.

## 3. Shading: three tones
- Every surface is painted in **three tones**: light (sun side), mid (body colour), shadow.
- **Shadow** = the body colour moved toward twilight indigo (multiply-like tint, about 25–35 % toward `#3F4E66`) with a slightly lower value. Never grey, never black.
- **Light** = the body colour moved toward apricot `#F2B880`, about 15–25 %.
- **Edges between tones:** soft but visible, like a gouache wet edge. No smooth airbrush gradient across a whole form and no hard cel step.
- **Specular:** none on matte things. Bati and polished wood may get one small soft cream highlight; never a glint or a star.
- **3D engine:** the toon ramp has 3 bands with about a 0.08 smoothstep between them. The ramp colours come from the material colour plus the indigo and apricot tints above.

## 4. Paper grain
- A faint cream paper tooth over the whole world layer at about **4–6 %** opacity, multiplied, at screen scale (it does not move with the camera).
- It is stronger on UI paper: about 8–10 %, with a visible fibre pattern.
- **Never on faces.** The member face, and Bati's face patch, are masked from the grain and from the brush noise.

## 5. Brush texture
- **Where it goes:** environment (ground, trees, rocks, buildings), clothes, and large UI surfaces.
- **Where it never goes:** faces and skin, eyes, Bati's face, small text.
- **Kind of mark:**
  - dry-brush edges on silhouettes (broken bristle edge 1–3 px);
  - scalloped dabs inside foliage masses;
  - long soft strokes along the ground;
  - short directional strokes on bark.
- **Scale:** marks are larger far away and smaller near, so the screen-space mark size stays about the same.
- **Amount:** the texture must never be the loudest thing on screen. If it is noticed before the shape, it is too strong.

## 6. Trees
- Trees follow the **gouache My Tree** (rank 1 in `rounds/r57`, 3D in `rounds/r58`):
  - a plump trunk with a flared base and soft rounded roots;
  - few thick curved branches;
  - the canopy as **3–6 scalloped cloud lobes** with light dabs on the sun side and indigo-tinted mid-shadows between lobes.
- No thin twig networks, no single-leaf modelling, no hanging glowing vines, no round light orbs.
- **Colours:** leaf mid about `#8FA65A`, leaf light `#B9C978`, leaf shadow moss `#4E6E58` with an indigo tint; bark `#B07A4F` with apricot light and an umber groove line.
- **Building:**
  - near trees are 3–6k triangle Tripo models from a single cleaned picture (`tree-*-3d.glb`), smoothed like Bati;
  - far trees are the existing card trees;
  - the near/far swap happens at about 25–30 m in the Jupiter scene.
- **My Tree:** the same tree family, larger, with a round wooden door, a round window and 2–3 stone steps. Moss is a painted texture, not geometry.

## 7. Bati and members
- **Bati:**
  - unchanged: the 9 forms in `design/spec/planet-mini-redesign.md`;
  - soft Taubin-smoothed geometry with seam-free normals (r55); the liked jelly and cloud keep their shape;
  - its own opal pastel, umber outline, and the calm code face (two dark dot eyes, small smile, cheeks);
  - every form must pass `scripts/planet-mini/facecheck.py`;
  - Bati gets no paper grain and no brush noise on its face.
- **Members:**
  - painted caricature chibis, 2 heads tall, keeping their face likeness;
  - clothes may take the brush texture and three-tone shading;
  - the **face and skin stay smooth**: no grain, no post outline, no brush noise;
  - outlines on the head are the model's own soft ink only.
- This is the likeness rule. If a style push conflicts with it, likeness wins.
- Scale: the member and Bati stay the readable hero. World props never shrink them below about 12 % of screen height in the trip view.

## 8. Planets (spheres)
- **Smaller and cuter:** planets are hand-painted "marzipan" ornaments, with soft surface bands and a cream rim light. They hover like decorations, not as huge photoreal globes.
- On the planet-select screen the selected planet fills about 30 % of the width and the others about 10–14 %.
- They sit on soft cloud or paper medallions in the W2 layout: an orbit of small planets, the chosen one centred, and a wooden token carousel below.
- Inside a trip the home sphere stays as it is (Jupiter ground) and the sky planet is small, about 8–12 % of the view width.
- Bands are painted strokes with no photographic texture. Rings (Saturn) are a soft cream band with umber ink.

## 9. UI kit
- **Frames:** pressed paper cards (cream `#E8DCC4`, a slightly deckled edge, a soft umber 1.5 px ink border, about 8 % paper grain). Large panels may use the parchment sheet we already have.
- **Buttons:**
  - painted **wooden tokens**: round or rounded-square, bark mid with an apricot top light, an umber ink rim and a moss or terracotta icon;
  - the primary action is a terracotta token;
  - pressed state = the token moves 2 px down and the light tone flattens (no glow).
- **Icons:** simple brush-drawn shapes in umber or moss (home, bag, map, leaf, gear), one weight across the app.
- **Typography:**
  - a soft rounded serif for headings, hand-lettered in feel;
  - the current rounded Japanese UI font for body text;
  - colour: umber on cream, cream on indigo;
  - no outline glow and no gradient text;
  - large readable sizes (body 15–16 px minimum).
- **Layout:**
  - avatar badge top-left in a paper circle;
  - status tokens top-right;
  - the main tab bar is a row of wooden tokens on a paper strip at the bottom;
  - big round tokens bottom-left and bottom-right in the trip view.
- No "AI" wording and no emoji anywhere in the UI.

## 10. Light, depth and atmosphere
- **Key light:** soft directional morning or golden-hour sun from upper left, warm apricot. Fill comes from the indigo sky. No bloom, no glow, no light rays, no lens flare.
- **Interiors (from W4):** a warmer, lower key, as if lit by a window and a painted lamp. The lamp is a painted warm patch, not an emissive glow.
- **Depth (from W3):** a thin cream-indigo **mist** layer at middle and far distance that lowers contrast and saturation; near objects stay crisp. Layered 2.5D planes are fine.
- **Night:** an indigo sky with small painted cream stars (no twinkle glow). Characters stay readable with a cream rim.

## 11. Do not
- No glow, bloom, neon, light rays, emissive orbs or sparkles that light things up.
- No black or vector-even outlines, no pure black or white, no glossy plastic or glass, no photo textures.
- No thin twig trees, single modelled leaves, hanging vines or round light orbs on trees.
- No brush or grain or post outline on member faces or on Bati's face.
- No modern concrete, mall or sci-fi set dressing (it breaks the storybook family).
- No "AI" wording and no emoji in the UI. Synthetic people only in any sample art.

## 12. Planet adaptation (W1 language)
These are the picks from `design/style-ac/worlds/notes.md`. They are **pending the client's OK**. Each planet keeps the W1 base (§1–§11) and adds its own hero shape and accent.

| Planet (content) | Pick | Hero shapes | Accent palette on the W1 base | Light | W1 adaptation notes |
| --- | --- | --- | --- | --- | --- |
| Mercury (songs) | **ME-1** Groovy Terraces | Terraces built of records, a gramophone tower, horn flowers | Twilight violet `#6B5B8C`, record black-brown `#3A2E2A` (umber, not black), brass `#C9A15A` | Twilight, warm lamps painted | Record grooves as brush rings, not machined. The jelly Bati stays. Water and terrace edges get dry-brush edges. The gramophone brass is matte gouache with one soft cream highlight. |
| Mars (videos) | **MA-2** Projector Alley | Lantern alley, a film-strip road, a small cinema front | Brick rose `#C8705A`, sepia film `#8A6A4A`, lantern apricot `#F2B880` | Dusk with lanterns (painted warm patches, no glow) | Screens show the content thumbnail inside a painted paper frame. The film-strip road gets painted sprocket holes. Keep a red-planet hint in the far cliffs (MA-1) so it still reads as Mars. |
| Uranus (goods, My Shop) | **UR-1** Pastel Mews | Canal street, striped awnings, goods on display, balloon-house shops | Mint `#A8D5C2`, awning rose `#E9A8A8`, canal blue `#8FB4C9` | Bright morning | Goods are readable painted props on shelves. Skyline and edges borrow UR-4's floating paper piers and clouds. The balloon Bati's ropes are umber ink lines. |
| Saturn (voices, record ride) | **SA-2** Neo Groove Street | A record rail through a twilight town, record stops | Dusk plum `#7A5A7E`, rail cream `#EFE2C8`, ring gold `#D8B66A` | Twilight, painted street lamps | The rail is a long soft painted record groove. Town windows are warm painted patches (no glow). The ring-ball Bati rides in its seat dip. Keep it teen-cool without modern concrete. |

When the client confirms or changes a pick, update this table and `design/style-ac/worlds/notes.md`.
