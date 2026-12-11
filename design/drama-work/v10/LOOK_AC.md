# 本番画風「AC」の出し方（M-R506）

- モデル: `openai:gpt-image@2.5-sunburst`（Runware 経由）。1536x1024 で生成し、16:9 は 1536x864 に切り出して 1920x1080 に拡大。
- 参照画像（画風の手本として毎回付ける）: `design/mv-art/out/mikiemv/look/ac1-entrance.jpg`, `ac2-reveal.jpg`
  ＋キャラの設定画 `look/cs-<name>.jpg`

## 本番カット用（映画的な画面）
```
Painterly animated feature film look (like a moving oil/gouache painting: clearly visible brush strokes and canvas texture, simplified bold shapes, minimal line art, rich warm-cool painterly colour) COMBINED WITH blockbuster cinematography: wide-angle lens with strong perspective, dramatic camera angle, intense golden backlight with volumetric light shafts and floating dust, deep shadows with warm bounce light, atmospheric depth, painted lens flare, foreground elements framing the shot, the composition of a movie poster. Camera never lower than her knees and never looks up her skirt; tasteful, dignified framing.
```

## 設定画・落ち着いた画面用
```
Painterly animated feature film look, exactly like the style reference frames: a moving oil/gouache painting with clearly visible brush strokes and canvas texture, simplified bold shapes, minimal line art, rich warm-cool painterly colour, warm golden key light with soft bounce. Clearly an illustration, never a photograph.
```
この後に「場面・キャラの説明」と「No text, no labels, no letters, no numbers, no logos.」を続ける。
