# Jupiter meadow look (`?world=meadow`, lab, 2026-12-17)

Client verdict on the garden prototypes: not sellable (noisy ground, flat hedges, white sky, busy). Direction: the simple, bright,
cute look of a cosy life-sim island game (composition, colour and shape language only; no art, characters or assets copied).
Our own pieces stay: the member on the winged Jupiter Bati, friends' minis, the plump gouache My Tree, tap-dash collecting,
fixed low hover height.

## 1. Camera and framing
- Third-person follow, camera yaw fixed (the world does not spin; you move toward the finger in screen space), pitch 38-42 deg down,
  narrow lens (fov 32-36), so the ground reads as a tilted board.
- The figure stands at ~62 % down the screen and is 1/6-1/8 of the screen height.
- The ground rolls away like a small globe: a vertex bend `y -= k * d^2` (d = horizontal distance from the camera's focus), so the far
  meadow drops below the horizon and the sky shows at the top third.

## 2. Palette (hex)
| Role | Light | Mid | Shadow |
| --- | --- | --- | --- |
| Grass | `#9BDB72` | `#6CC35A` | `#4FA650` |
| Grass pattern (tufts / triangles) | `#B9DE6A` (yellow-green) | `#58B04A` | `#3F9A55` (teal-green) |
| Path (dirt) | `#F2DDA4` | `#E5C788` | `#C9A66A` |
| Cliff layers | `#F6B98A` lip | `#E9925F` band | `#C9714A` lower band, `#A95A3E` base |
| Tree crown (green) | `#9AD46A` | `#5FB257` | `#3D8A4F` |
| Crown (pink blossom) | `#FFD3DF` | `#F7A9C0` | `#D9809E` |
| Crown (orange / gold) | `#FFE08A` | `#F5B95A` | `#D98E44` |
| Crown (mint / sky) | `#C8F0E0` | `#8FD9C2` | `#5FB3A0` |
| Trunk | `#F0C07E` | `#D39A5E` | `#A8703F` |
| Sky | top `#7FB8F0` | mid `#B9C8F2` lavender | horizon `#FFD8C2` peach |
| Cloud sea | top `#FFFFFF`-ish `#FBF7F2` | `#E6E4F6` | `#C3C6EA` lavender |
| UI parchment | `#FFF6DE` | `#F2E2B8` | ink `#6B4A2E` |

No pure black, no pure white outside cloud tops; no glow, no bloom, no light rays.

## 3. Shading
- Toon ramp with 3 soft steps (light 1.0 / mid 0.82 / shadow 0.64 of the colour, the shadow shifted toward lavender-teal),
  one warm key light from upper left-front, a bright sky/ground hemisphere fill. No specular. Smooth, flat-ish, clean.
- Soft round blob shadows under every tree, figure, bush and friend (one instanced draw).

## 4. Ground
- Clean grass with a subtle repeating pattern of small triangles and 3-leaf tufts in 2-3 close greens (low contrast, never noisy).
- Big soft patches of lighter and darker green (vertex colour), a sandy dirt path that winds from My Tree to the exit.
- Low 3D grass tufts and small flowers (white, yellow, pink) scattered in clusters, not evenly.

## 5. Edge of the world
- The meadow is a rounded, lobed island (soft bays and points, no straight lines) seen from above.
- Its edge: a rounded grass lip, then 2-3 orange-brown earth layers with rounded steps, ending in the cloud sea.
- The cloud sea: puffy rounded cloud lumps (white with lavender shadow) all round, under a blue-lavender-peach Jupiter sky,
  a small banded Jupiter low in the sky.
- One exit: a wooden arch gate at the end of the path with stepping clouds/stones leading out ("the way to the outside").

## 6. Trees and plants
- Trees are plump: 4-7 round leaf lumps clustered into one rounded crown, clean trunk with a flared base and 3-5 soft roots.
- My Tree: the gouache My Tree (round door, stone steps), largest thing in the meadow.
- Pushed ring: up to 8 category trees round My Tree; category trees elsewhere; each category its own crown colour.
- Hedges/bushes: plump rounded lumps (clusters of 3-5 balls), never flat blobs.

## 7. UI
- Small rounded parchment tokens (cream paper, soft brown ink edge, no glow), top-left counter, top-right exit/settings, a tiny round map.
- Japanese labels, no emoji, no "AI" wording.

## 8. Cost (phone budget)
<= 80 draw calls, <= 15k triangles for the world, one WebGL context, no per-frame texture uploads, no full-screen post pass.
