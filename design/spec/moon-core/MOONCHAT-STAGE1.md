# Moon expressive chat, stage 1 (lab: /lab/moon-chat)

Owner decision 2026-12-20: the chat figure is the flat ~2.7-head chibi (public/lab/chibi2d/e01..d05), moved by code. No 4.3-head rig, no model calls, voice off.

Open: `/lab/moon-chat?friend=e01` (12 test friends: e01 e02 e03 e04 e05 e07 e09 e10 e11 e12 d03 d05). Queries: `mode=chat|bubble` (bubble = latest line only, tap the figure = chat), `level=calm|normal|strong` (viewer dial, default ふつう), `say=<text>` (friend's first line, `say=` = none), `mouth=0` (no overlay mouth), `chrome=0` (hide lab buttons; hidden by default on phone width), `enter=1` (hand-over demo: figure scales in from where a 3D friend stood), `light=1`.

Files (all new): `lib/moonchat/{adapter,mouth,motion,faceBoxes,world}.ts` (+tests), `components/moonchat/{MoonChatView,FlatFigure,TypeLine}.tsx`, `app/lab/moon-chat/page.tsx`, `scripts/sample-chibi-skin.py`. The old brain (chatFx, beatRecipe, mangaType, brushType, lipsync) is imported read-only; TalkScene/DachiThread/getApi are not.

- adapter: `renderPlan({text, speaker, level, meta})` is pure: mood, typography runs, text effect, expression, motion, marks, backdrop, particles, camera push, and stage-2 `hooks` (arms, gag face art, cut-in). `metaOf`/`readMeta`: `{v:1, mood, lv}` (about 30 bytes of the core's 2,048; bad or oversize meta is ignored).
- figure: breathing, talk bob, nods on phrase starts, per-mood reaction (hop/jolt/sway/shake/tremble/droop/shrink), blink, lids (happy/soft/sad/angry), vector mouth from the lip track, blush/tears/sweat/anger/heart/sparkle marks, shock lines behind the head; one-figure camera push-in (slow over a long line).
- per-friend numbers: eyes (2 centres), mouth (centre, width), two skin colours, lip colour, in `faceBoxes.ts`. Hand-measured off a grid (an automatic finder was wrong on 4 of 12); colours sampled by the script. In production: measure once when the chibi is made.
- not done (stage 2): arm swaps, painted gag faces, cut-in bands, group chats, real voice (▶ is a disabled placeholder; the stock bank needs a kana reading source the new core lacks).
