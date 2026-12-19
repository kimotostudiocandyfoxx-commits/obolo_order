# 惑星から惑星へ (the planet warp)

Owner design 2026-12-19. Status: built in the lab (`/lab/planet/<id>`), not released. Rules it follows: R-PLAY-08 (minimal UI, painted
hint once), R-PLAY-09, R-LOOK-01/02/03, R-LOOK-10 (Van Gogh wipe), R-LOOK-11 (depth), R-PERF-02 (one 3D scene), R-SCREEN-01..05, R-BASE-04
(no unlock rules invented).

## 1. The flow

1. In a planet's plaza, the planet floating in the sky is **tappable**.
2. Tap it: a row of **planet icons** opens (the carousel), centred on the planet you are on.
3. **Slide** to the planet you want (it snaps one icon at a time; the centred icon is big, its neighbours smaller).
4. **Tap the centred planet** (or flick it up) to go. A side icon you tap slides to the centre first (it is not chosen yet).
5. **Warp**: the chosen icon swells toward you while the Van Gogh wipe paints itself over the screen in the **destination's colours**;
   under it the old plaza is closed and the new one built; the wipe peels off when the new plaza has drawn.
6. You arrive at the planet's own plaza start spot: **your own マイ＜惑星名＞**, in front of your My-○○ (マイジュピター, マイマーキュリー ...).
   Visits (`?visit=`), start spots (`?start=`) and the remembered place in the sky are dropped: a warp always lands home.

Close the carousel: tap the empty sky around the row, flick down, Esc / Backspace, or tap the centred planet when it is the one you are on.

## 2. The carousel (components/planet/warp/PlanetCarousel.tsx, logic lib/planet/warp.ts)

| | |
|---|---|
| order | the Moon (silver, a special item at the start) · Mercury · Venus · Mars · Jupiter · Saturn · Uranus · Neptune · Pluto |
| open planets | `available: true` in `lib/planet/planets.ts`: **Jupiter, Mercury** now. The others are dimmed (washed into the paper colour) and do nothing but a small shake. Flip the flag to open one; WHEN a planet opens for a user is the owner's game design (not built) |
| the Moon | no hub yet: a calm painted note 「月は もうすぐ ひらくよ」; the carousel stays open |
| icons | **member colours** (owner 12/19: 8 member colours = 8 planets, `planetColor` in planets.ts): stylised, soft, painterly planets with a soft brown ink outline (components/planet/warp/discPaint.ts): Jupiter わかば bands + spot, Saturn たまご ring, Mercury ミント small cratered ball with a sea tint, Venus コーラル cloudy swirls, Mars さくら with a polar cap, Uranus そら tilted ring, Neptune るり swirls + storm spot, Pluto ふじ heart patch, the Moon silver. The same painter draws the HUD token and the planet in the sky (Mercury's sky shows Jupiter in わかば; `?skypaint=old` = the earlier banded Jupiter disc). **Clean style (default, owner 12/19):** smooth spheres with soft shading; no rock-like lumps or crater bumps (Mercury / the Moon: a few very faint flat tone patches), no polar cap on Mars (soft rose patches), Jupiter's storm a gentle light oval in a nearby tone (no dark spot); `?planeticon=old` = the first painterly version. Drawn once into small data URLs / one 256 px texture; review page `/lab/planet-icons` (old vs clean, large and at 64 px on the cream HUD button, open and dimmed); sheets `icons-old-vs-clean.webp`, `sheet-carousel-clean.webp` |
| sizes | centre = max(1.5 x tapMin, 78, min(96 x uiScale, 0.22 x short side)); side icons shrink by distance but never below **56 px (72 on TV)**. Phone 86 / 65 / 56 px, iPad 144 / 109 / 75 / 72 px; the cream ring round the centred one is flat (no glow) |
| layout | **a gentle rainbow arc** (owner 12/19): `arcLayout` / `arcPoint` in lib/planet/warp.ts. The centred icon is the biggest and sits on the crest (46 % down in portrait, 50 % in landscape: mid screen, thumb reachable, clear of the HUD and the sky planet); neighbours get smaller and step down along a circle of radius max(2.6 x pitch, 0.6 x short side) (phone: 14 / 55 px lower for the 1st / 2nd neighbour); icons past the arc's shoulders (> 1.15 rad) are hidden, so none curls back under. The real sky stays visible behind (a light veil only). Sliding glides along the arc, 340 ms with a slight overshoot (cubic-bezier(.3,1.35,.5,1)); reduced motion: no glide |
| text | only the tiny name under the centred planet (木星, 水星 ... 月) in Kaisei Decol (JupiterTitle), on a cream pill. No buttons |
| input parity | swipe / drag (pointer events: mouse drag too), wheel (one step per notch, either axis), ← → step, Enter / Space go, Esc / Backspace close. The keys are caught first (capture) so the meadow's own Enter (sit) never fires under it |
| reduced motion | no slide / swell animations, the wipe is its short cross fade |

## 3. The planet in the sky (MeadowCanvas + lib/planet/skyDisc.ts)

- **Which planet hangs there** is planet data: `world.skyDisc.planet`. Jupiter keeps its own painted disc (owner 12/18-19: "the sky planet
  paint unchanged"). **Mercury shows Jupiter**, as painted (no tint): the other open planet in the sky reads as the way there.
  (Mercury's old blue-tinted Jupiter is gone; Mercury's Showtime sky shows the same.)
- **Where** (owner 12/19: it sat high on the left, out of the thumb's reach): `world.skyDisc = { u, v, size }` per planet, default
  `u 0.7, v 0.16, size 0.17` (centre at 70 % across, 16 % down; diameter 0.17 x 390 px x uiScale). `skyDiscSpot` keeps it
  - left of the right HUD column (map, home, map tokens) and clear of the pouch,
  - above the far cloud band (the clouds may cover its lower 30 %: it rises behind them),
  - at least 56 px across (tap target = the disc + 12 px, >= 56 px).
  The canvas turns that screen spot into a direction from the camera every frame, so the disc stays far away in the sky (drawn right after
  the sky dome, before the cloud band: everything nearer hides it, R-LOOK-11) but always shows at the same place on the screen.
  Spots measured: phone 390x844 (265, 84) d 66 · iPad 820x1180 (574, 116) d 99 · phone landscape (591, 59) d 58 · TV 1920x1080 (1344, 160) d 173.
- **Tap priority**: seat / sofa > butterfly / friend (frame, figure) > oshi door > **sky planet** > My-○○ whole-tree tap > nothing. The sky
  planet only counts where it really shows: a 1 x 1 px render of the real scene with the disc painted magenta decides (bend, fog, depth,
  clouds, crowns all included; it runs only for a tap that lands on the disc's spot). So a crown or a cloud in front of it is never the
  planet, and the rough box of the My-○○ tap no longer swallows a tap on sky that shows the planet.
- A steering hold never opens it (only a real tap: < 260 ms by the event's own time stamp, < 12 px).

### 3b. The planet token (owner 12/19, option b)

When the sky planet is hidden (Jupiter's grown My Tree fills the sky at the start spot on portrait phone / iPad), a small **planet token**
shows under the map button in the right HUD column: icon only (the painted disc of the planet hanging in this sky) in the HUD's round paper
style, max(56, 46 x uiScale) px, a soft fade-in (none with reduced motion). A tap opens the same carousel. It hides again as soon as the
sky planet really shows. Visibility is probed about once a second with two 1 px renders (`view.skyDiscShows`), only on a page with the warp
host and only while outside. Keyboard / remote: the planet (the token when hidden, else the sky disc) is a stop in the meadow's Tab focus
ring, and Enter opens the carousel; a focused token also takes Enter / Space itself. Pages without the warp host (/lab/trip-jupiter) show
no token, and a tap on their sky planet does nothing.

### 3c. Warping as a guest (owner 12/19)

In someone else's plaza (a visit chain, design/spec/visit-plaza.md), choosing a planet flies to **that host's plaza on the chosen planet**
(their マイ＜惑星名＞ there), not the viewer's own; the arrival banner says ＜名前＞の＜惑星名＞ (ミオのマーキュリー). A host locked to ダチのみ on that
planet while the viewer is not their ダチ: a calm painted note (＜名前＞の＜惑星名＞は ダチだけ), no warp. HOME is unchanged: the home token always
brings the viewer back to their own plaza (the visit side owns it).

Interface with the visit side (lib/planet/warp.ts; the visit worker owns lib/planet/visit.ts and plazas.ts):
- `currentHost(): string | null` / `setCurrentHost(id)`: whose plaza the viewer stands in (MeadowLab sets it from its visit state).
- `visitPlanet(host, to, provider): { kind: 'go', host, banner } | { kind: 'locked', note }`: where a warp lands (uses `canVisit`, `lockedNote`,
  `othersPlazaName`, `plazaNameOf` from plazas.ts).
- `warpUrl(to, search, host)`: `/lab/planet/<to>?plaza=<host>` for a guest; MeadowLab mounts the host's plaza from `?plaza=`.

### 3d. Where the warp lives (2026-12-19, owner tested R130 on /lab/trip-jupiter)

The warp host (PlanetWarp) is mounted on **every page that shows the plaza**: `/lab/planet/<id>` and the owner's usual
`/lab/trip-jupiter?world=meadow` (the meadow, with or without `?sky=off`). From trip-jupiter a warp swaps the plaza in the same page and the URL
becomes `/lab/planet/<to>` (history.replaceState: no new history entry, so Back / Forward keep working; a Back that lands on a URL of another
planet reloads that page, `planetOfPath` knows both URL shapes). Checked with real CDP touch on 820x1180 and 390x844 at the default grown tree:
the sky planet is hidden at the start spot, so the planet token opens the carousel; then 水星 -> /lab/planet/mercury, the sky disc tap there
-> 木星 -> /lab/planet/jupiter (`sheet-trip-jupiter.webp`). The old trip (`/lab/trip-jupiter` without `?world=meadow`, TripLab) has no plaza
and no warp.

### 3e. 水星アイコンとコンテンツの印 (owner 12/19)

- **水星**: 広場の床の色から（reefWorld.ts の浅い海 #b9ecd9 / #8fdcc8 / #5fc6c3、砂 #f5e6c4 / #ecd3a0、泡の白い縁）。`?mercuryicon=a|b|c`、
  標準は **A**（水色の玉に砂の小島3つ）。B = 下に砂浜の帯（小さくてもいちばん「浜」に見える）、C = 砂のうずまき。シート `mercury-icon-abc.webp`。
- **コンテンツの印**（`?planetmotif=on|off`、標準 on）: 星の色と同じ系統の明るい／濃い色で、玉の正面にやさしく押したような形。
  木星 絵 = パレット、土星 声 = マイク、水星 曲 = 音符、金星 ラジオ = アンテナと電波、冥王星 本 = 開いた本（ハートのかわり）、火星 映像 = 再生の三角、
  天王星 3D = 立方体、海王星 ゲーム = コントローラー、月 = 小さな三日月。シート `icons-motif-off-on.webp`（なし / あり、64 px のボタン、アークの列、スマホ・iPad）。
- 見え方のメモ（64 px）: よく読める = 水星の音符、火星の三角、木星のパレット、冥王星の本、海王星のコントローラー、土星のマイク。
  調整が必要 = 天王星の立方体（うすい色と斜めの輪が重なって小さい）、金星のアンテナ（線が細い）、月の三日月（うすい）。

## 4. The warp (components/planet/warp/PlanetWarp.tsx, state machine lib/planet/warp.ts)

```
idle --tap sky planet--> picking --confirm open planet--> cover --wipe covered--> swap --new scene drawn--> reveal --> idle
             (Esc / tap outside) <-- picking                         (setCurrentPlanet, unmount old, mount new, replaceState)
```
- One page session: `setCurrentPlanet(to)` + the plaza remounted under a new React key + `history.replaceState` to `/lab/planet/<to>`
  (lab flags kept). No reload: the three.js code, fonts, the wipe and everything shared stay loaded.
- The old plaza's cleanup disposes every geometry / material / texture it made, the renderer, and **gives the WebGL context back**
  (`forceContextLoss`); one 3D context at a time (R-PERF-02).
- What carries over by itself (all in storage): Bluena's kept list and count, the pushed oshi ring, every hint already seen. The place in
  the sky (`sky-place-v1`) is cleared on purpose.
- The wipe: `SceneWipe` with the destination's `paint.wipe` colours; it holds until the new scene reports ready (`sceneReady`: a new
  renderer that drew > 3 frames with its hero in), at most 2.6 s, then peels off whatever state the scene is in (never a longer wait).
- **Preloading**: the moment an open planet sits in the centre of the carousel its own files are fetched (pictures decoded once and let
  go, models into the HTTP cache: components/planet/warp/preload.ts, lists measured from the network log); a few seconds after every
  arrival the other open planets are prefetched in idle time.
- Double taps, a second confirm, or the sky tapped again mid-warp are ignored by the state machine.
- `window.__warp.log`: per warp `tGo, tCovered, tReady (or tReadyLate if the wipe stopped waiting), tDone` (performance.now ms).

## 5. The hint

`WarpHint`: a painted hand taps the sky planet (with a ripple ring), once ever (`planet-warp-hint-v1`), 5 s after the plaza settles,
and only after the meadow's own first-run hint has been seen (never both at once). Any touch dismisses it. `?hint=1` forces, `?hint=off` never.

## 6. Measurements (2026-12-19, this container: headless Chrome with SOFTWARE GL / swiftshader, no GPU, dev server; real devices are much faster)

| | |
|---|---|
| touch test (CDP touch events) | Jupiter: tap sky planet -> carousel (centred on 木星) -> swipe 3 icons -> 水星 centred -> tap -> Mercury plaza, URL /lab/planet/mercury -> tap the sky (Jupiter disc) -> carousel -> swipe -> flick up on 木星 -> Jupiter plaza. Passed on phone 390x844 and iPad 820x1180 |
| icon sizes | phone 82 / 60 / 45 px; iPad 144 / 105 / 79 px |
| wipe covered | 730-860 ms after the confirm (520 ms by design; the software GL frames are slow) |
| new plaza ready (after covered) | 6.8-12.6 s in-page warp vs **18.8-22.4 s** for a full reload of the same planet in the same container (so the warp is about 2x faster than a reload); the wipe stops waiting at 2.6 s, total wipe 4.1-7.4 s here |
| 10 alternating warps (keyboard path) | WebGL contexts alive: **1** after every warp; three.js memory per planet constant (Jupiter 61 geometries / 36 textures, Mercury 57 / 34 every time); JS heap after GC 34.3 -> 36.8 MB (+0.25 MB per warp); a heap snapshot after 4 warps holds no detached DOM and no texture of an old plaza (all ImageBitmaps / canvases belong to the current scene) |
| renderer process memory | rises ~270 MB over the first 6 warps, then ~5 MB per warp (allocator / decoded-image caches settling; idle for the same time: flat) |
| screens matrix | meadow, mercury, warp (carousel open, arc), warptoken (Jupiter start, token shown) x 7 core sizes: 28 / 28 PASS; warp, warptoken, warptj, warptokentj (the same on /lab/trip-jupiter?world=meadow): 28 / 28 PASS after the duplicate-key fix |
| guest warp (browser) | /lab/planet/jupiter?plaza=mio -> carousel -> Mercury: lands at /lab/planet/mercury?plaza=mio, data-plaza mio, banner ミオのマーキュリー (`guest-mio-mercury-phone.webp`) |

Frames (`design/spec/planet-warp/`): `sheet-arc` (phone Jupiter, the same mid-slide, phone Mercury, iPad Jupiter, iPad Mercury mid-slide, iPad Mercury), `sheet-arc-landscape`, `sheet-token` (phone, then iPad: Jupiter start with the token, the carousel opened from it, the token gone once the planet shows), `sheet-sky-planet-before-after` (Mercury phone, Mercury iPad, Jupiter iPad: before | after),
`sheet-warp-phone`, `sheet-warp-ipad` (carousel on Jupiter, Mercury centred, the wipe in Mercury's colours at 250 / 600 ms, arrival in
Mercury, carousel on Mercury, arrival in Jupiter), and every single frame.

## 7. Files

- `lib/planet/planets.ts`: `available`, `paint` (icon bands, wipe colours), `world.skyDisc` per planet
- `lib/planet/warp.ts` (+ `warp.test.ts`): order, carousel steps / snapping, confirm, preload target, the warp state machine, the URL
- `lib/planet/skyDisc.ts`: the sky planet's screen spot, tap radius, the live spot for the hint
- `components/planet/warp/`: `PlanetWarp` (host), `PlanetCarousel`, `WarpHint`, `discPaint`, `preload`
- `components/meadow/MeadowCanvas.tsx`: disc placement, `pick` → `{ kind: 'skyPlanet' }`, `view.skyDisc()`; `MeadowLab.tsx`: the tap → `planet:skyTap`
- `components/planet/worldLook.ts`: the sky disc texture follows `world.skyDisc.planet`
- `app/lab/planet/[id]/page.tsx`: wrapped in `PlanetWarp`; `scripts/screens/run.mjs`: new `warp` scene (carousel open)
