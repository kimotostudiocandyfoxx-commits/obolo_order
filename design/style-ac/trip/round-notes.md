# 火星の旅: the neon course — round notes (2026-12-13)

Checked at phone size (390×844) on `/lab/mars-trip?marsfilm=1`, judged as a 15–20 year old would.

## ムーフォー: how to draw them (client's 4 options)

Built side by side on the real course (`/lab/mufo-compare`, dusk s3 and night s6):

- (a) the 2D as it is: the most vivid, but only the painted cast have one; a member gets an empty saucer with a flat chibi pasted on.
- (b) 2D plus painted shading (cast shadow, AO, rim): only a little better than (a), and the AO made the colours muddy.
- (c) the client's idea: a 3D UFO (Hunyuan 3D from a painted dome-less body) with a glass dome made in code
  (fresnel edge, a highlight that sweeps over, a faint tint), and the member's own 2D chibi inside as a billboard
  that always faces the camera. It reads as "my person in a UFO", for anyone.
- (d) (c) plus the painting's grain on it and a thin rim of the scene's light: the 3D sits in the painted world.

Chosen: **(d)**. Tweaks after the first look: chibi 2.0R → 2.6R tall (the face was too small), glass nearly clear
in the middle (0.12 → 0.03 alpha), member colour on the body 0.22 → 0.34.

## Round 1

- The domes work: three members, faces readable behind the glass.
- The ムーフォー read small at 390 wide (a face is ~25 px).
- A magenta brush stroke floating in the sky looked like a smudge, not a neon sign going by.
- Beige streaks in the air looked like dust.
- The background is a still poster (the clips were still being made).

Fixes: dome icons 30vw → 38vw; chibi 2.6R; the neon light now runs along the floor's rails, from the vanishing
point (moved to 0.42 of the height, where the road meets the sky) toward the bottom corners, as short thin dashes.

## Round 2

- Bigger domes read well: hair, face and colour of each member are clear; the glass sweep catches the eye.
- At 38vw the side ムーフォー overlap the middle one.
- The rail dashes are now in the right place, but too thick: they look like paint blots on the road.

Fixes: dome icons 34vw; rail dashes thinner (5/6 px) and quicker (0.4 s).

## The course clips and the even speed

The Seedance run stopped at its 60-minute limit with 5 of the 7 clips made (n3 → n4 failed, n7 → n8 was still being made).
To stay under the ¥3,000 hard stop (and its unknowns: one cancelled run may have been charged) no more clips were bought.
The course is now 6 clips in two chains, with the one missing join turned into a chapter change:

- chain A: n0 → n1 → n2 → n3 (dusk, outskirts to the gateway)
- a brush paint-over (deep violet): the turn into the night city
- chain B: n4 → n5 → n6 → n7 (blue hour to night, canyon, the weave, under the bridge, the approach)
- the plaza (n8, the night repaint) as the painted arrival: it fades in under the falling light and glides in,
  then the paint-over goes back to the outskirts

Speed: forward speed measured per frame as the median radial optical flow / distance from the vanishing point,
smoothed over 0.5 s; each chain was retimed (flow-drawn in-betweens) so equal time = equal travel, and played 1.25×
longer, so the 6 clips are 60 s together (10.1 / 13.6 / 6.3 / 11.6 / 9.3 / 9.1 s). The clips join frame-exactly (each
starts on the last frame of the one before).

| chain | variation before (cv) | after (cv) |
|---|---|---|
| A (dusk) | 0.58 | 0.12 |
| B (night) | 0.30 | 0.05 |

![speed before and after](speed-before-after.png)

(The night chain measures lower in absolute numbers because dark frames give the flow less to hold on to. That is
why each chain is evened on its own and the two meet at the paint-over.)

## Round 3 (the real clips)

- The flight now really goes somewhere: the outskirts, the gateway arch, the paint-over, the canyon of towers, the
  bridge, the approach. It looks like one camera move and no longer slows down at the end of each clip.
- The plaza never showed: the arrival picture restarted its fade-in on every render (an inline ref), so it stayed
  invisible. Fixed: it is now a small component that animates once.
- At night the ムーフォー get lost against the busy neon walls. Fixed: a thin dark halo inside the rim light.
- The violet paint-over at the cut reads as "time passes", which is right for dusk → night.

## Round 4

- The plaza now arrives: the night plaza fades in under the falling light, the rays and the aurora, glides in for
  four seconds, and the violet paint-over takes us back to the red outskirts. A clear "we made it" beat.
- The wall-facing stretches of the night chain (the camera turns toward a tower face for a few seconds in n5 → n7)
  are in the clips themselves; fixing them needs new clips, so they stay for now (noted for a later video budget).
- The neon dashes during the plaza look like confetti, which suits the arrival.

## Round 5 (smoothness and the gentle mode)

- Frame rate at phone size in the test browser (software drawing, so slower than a real phone): 27 fps with three
  3D ムーフォー, the worst frame 217 ms. The ムーフォー now redraw at most 30 times a second: 28 fps, worst 133 ms.
- Reduced motion (or a failed 3D start): the flat ムーフォー come back, no 3D, no brush effects, and the course still
  plays: checked.
- A hangar that already holds 3 starts the course part-way (clip 1 of 6), so the 8th pick lands near the plaza.

# Polish round 2 (client 2026-12-13: 「カタカタして重い」「ぼやけている」「切り取りすぎ」「道の奥から」「ガラス」「筆のタッチ」「情報は上に」)

Measured at phone size (390×844) in the test browser on a shared, software-drawn machine — the numbers are low in
absolute terms; what matters is before vs after on the same machine, same minute.

| | frames a second | main thread busy | long tasks in 12 s |
|---|---|---|---|
| before | 11–13 | 790–860 ms of every second | 7.2–8.1 s |
| after | 40–44 | 420–570 ms of every second | 0.9–1.6 s |

A CPU profile before the change: 62 % of the time was one call — copying the 3D ムーフォー picture off the GPU into its
own canvas, three times every 30 ms. Everything else was small.

## Round 1 (the code)

- The ムーフォー are drawn in 3D once per member and lane and baked into a still painting; after that they only move
  by CSS transform (a slow sway keyframe). No GPU read-back per frame, no CSS filter on a moving thing.
- Open cockpit (no glass): the chibi sits up out of the seat, so nothing pokes through a dome. At icon size the face
  reads much better than a chibi shrunk to fit inside glass.
- Painted, not plastic: oil daubs in the craft's own colours along one stroke direction, a gold-over-violet wash, the
  canvas grain, tapered gold rim strokes, the glow baked behind. The chibi's own pixels are kept clean.
- The ink trail behind each one is a dry-brush bristle stroke drawn once (no SVG filter or blend mode per frame).
- The trio comes head-on from the far end of the road: a dot at the vanishing point, slow far off, rushing in at the
  end, sliding out along its lane line exactly as the painted road does (depth falls at one speed; x, y and size all
  move with 1/z). No blur filter per frame any more.
- The detail card opens at the top; the road, the lanes and you stay in view below it.
- Full-screen multiply / screen / overlay layers over the playing film are gone (one plain gradient instead); the
  motes lost their blur filters; the brush layer runs at pixel ratio 1.5.
- The next clip is shown on its first real frame (requestVideoFrameCallback), never a frame of nothing.

Critique as a 15–20 year old: smooth now, the UFOs look like little paintings with the chibi waving out of them —
cute and "art". Still: the film itself is soft, and it is zoomed in (only ~62 % of the painting's width shows).

## Round 2 (the client's notes from production, R95)

- The first trio came before the flight had visibly started. Now the course film starts first and the trio is dealt
  only after the picture has been moving for 2.6 s (a film that never plays: 6 s, so the trip still goes on).
  Checked: film playing at 0.6 s, trio at 4.0 s.
- The card hid the road. Now it is a hologram at the top: see-through (the course shows through it), a thin cyan
  frame, scanlines and a slow light passing down it, the preview small beside the title — about 150 px tall. The
  road, the vanishing point and you stay clear.
- Only 〔あとで見る〕 and 〔今すぐ見る〕. Nothing chosen: the card stays while Bati reads (up to 3.5 s waiting for the
  voice) plus 3.2 s, then dissolves over 4 s (the scanlines open up, it thins and lifts, a line runs out) and the work
  is passed — not kept. A touch on the card holds it. Flicking it away passes it at once.
- Passed = a mild no on the server: trip_passes (new table, migration 0079), not offered on that member's trips for
  14 days, nothing else (no hide, no slot, the lane lean unchanged). Postgres test added.
- Bati's title voice: the voice for the work in your lane is now asked for while the trio is still coming (and again
  on a lane change), so it is ready when the card opens, and the card waits for it. Possible reasons it was silent in
  production, which the code cannot change: the phone's silent switch (the app's sound follows it, a decision from
  M-R239) and 0 mana after the first journey (the server returns no voice by rule). The card now records what
  happened (data-voice: playing / none = no voice came / blocked = the sound was not open) for checking on a phone.
- The background is ONE film now: no clip swaps, no paint-over. course_build.py MASTER=1 joins the stretches
  frame-exactly, evens them to one constant speed in the export, dissolves the last 1.2 s into the first frames (a
  seamless loop), lanczos to 1080×1920, two-pass H.264 under 19 MB, faststart, poster. The app just loops it.

## Round 3 (the film and the hologram, checked on the phone size)

- One film: the current course made into a single seamless loop (the turn into the night city now a dissolve, the
  plaza flowing back into the outskirts over 1.2 s — the seam measures the same as an ordinary frame step). 57 s,
  834×1112, two-pass H.264, 18.2 MB, faststart. Six separate clips, the paint-over and the still arrival are gone.
- Timeline checked: film moving at 0.5 s, trio dealt at 3.9 s, taken at 7.0 s, the hologram open at 7.8 s.
- Critique (15–20): the flow finally feels like one ride, the hologram looks like a game HUD and does not block the
  road. Still not there: the film itself is soft and zoomed in — that needs the portrait course (budget, see report).

## Image quality (the client's test, and what went wrong)

- The repainted frames (GPT-Image, MISAKO touch, about 12 円 each) are far sharper than the film's own frames: bold
  strokes and clear edges (design/style-ac/trip/outp/v-f*.jpg vs design/style-ac/trip/v2v/f-*.jpg).
- The video run with the 8 portrait stretches and the Seedance edit test crashed 3 minutes in (no ffmpeg on the
  runner, the re-encode threw and ended the process). 2 stretches came back (tall-s23, tall-s67): the road runs
  straight to its end, but mid-clip the brushwork softens like before. The other 6 and the edit test were paid and
  could not be fetched (their ids were not written down). Fixed in the maker; waiting on a budget decision.

## Plan A (client 2026-12-13: 「なくした6本を作り直し、高画質で」)

- Remade: tall-s01, s12, s34, s45, s56, s78 (Seedance 2.5, portrait 720p, 7 s, first/last = the q-* key frames);
  tall-s23 and s67 kept from before. All 8 upscaled to 1080×1920 with Pruna (prunaai:p-video@upscale).
  Run 1 lost s01 to the provider's audio copyright check (Seedance 2.5 makes sound unless settings.audio=false — now
  set on every Seedance item) and 6 upscales to the balance reserve (all sent at once; not charged); run 2 did them.
  Every task id is in vidcmp/out/tasks.json and in the job log.
- The film: course_build.py MASTER=1 KEEP_RAW=1 STRETCH=1.1 VPY=0.6 on the 8 HD clips — 60.5 s, joins frame-exact
  (the seams measure ~6/255 mean difference, the same as a frame step), one constant speed (cv 0.78 → 0.20), no
  dissolve at the night turn (only the 1.2 s loop seam). 9:16, so the lane pan is the slight one (the phone shows the
  middle ~82 % of the width; the pan moves it ~25 px).
- Encoding (tools/film_encode.sh): HLS, 1080p ~7 Mbps + 720p ~3.5 Mbps, 4 s fMP4 segments (≤ 4.6 MB each; .ts would
  be read as TypeScript by tsc/Next), closed 4 s GOPs; fallback MP4 1080p two-pass 18.3 MB. Safari and Chrome play the
  HLS themselves (checked in Chromium: 1080 rendition, ready state 4); others get the MP4.
- Polish 1: at phone size the encode is transparent (master vs 7 Mbps look the same), the softness was the upscale
  itself → an unsharp mask (5×5, 0.7) baked into the export: window lights and brush edges come back. Polish 2: light
  film grain tried and left off (costs bit rate, adds noise, not brush).
- Critique (15–20, phone size): sharp enough for production — buildings, windows and neon crisp, a much wider view
  than before. The brush touch holds as bold mosaic strokes in the skies; it is Seedance's own way of moving the
  painting, so where the camera moves fast (the road) the strokes become motion streaks. That is the limit of plan A.
- The Seedance edit test (plan B's question) was NOT run: after plan A the total is ~¥3,954 and the 4 s edit plus its
  Pruna twin (~¥150) would pass the ¥4,100 hard stop. Held in the queue's "later".
