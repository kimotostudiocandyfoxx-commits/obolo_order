# 各惑星の個人の部屋（依頼主 2026-12-06）

火星のシアター・水星の島と同じしくみを、土星・木星・天王星・金星・海王星・冥王星にも。1惑星6種類 × メンバーの10色 = 360枚
（GPT-2.5 Sunburst medium、864×1536 = 9:16）。星のホームのタッチ（土星・木星・天王星＝ポップでかわいい、金星・海王星・冥王星＝夢の
ファンタジーアニメ）で、種類ごとに時間帯・主役の色・カメラ・飾り方を変えた。

- `<惑星>-<a..f>-sky.jpg`：その種類の元の絵（空色）。試し3回目の8枚（木星a/b・天王星a/b・海王星a/b・冥王星a/b）はそのまま使用。
- `<惑星>-<a..f>-<色>.jpg`：元の絵を参照にして、アクセントの色だけ塗り替えた絵（構図・作品を置く場所は同じ）。
- 土星：画面も額もなし。下半分が大きなレコードの床で、その人のコロリンが跳ねる（種類ごとにレコードの仕上げがちがう）。
- 金星：外から見た形のはっきりした場所（灯台・飛行船・熱気球・路面電車・鐘楼・ガラスドーム）。

作り方：`scripts/planet-home/rooms/mkqueue.py`（キュー）→ ui-art ワークフロー → `scripts/planet-home/rooms/export.py`
（`apps/web/public/planets/rooms/<惑星>/<種類>-<色>.webp` と、作品を置く場所を測った `apps/web/lib/player/planetRoomsRig.json`）。
アプリ：`packages/shared/src/planetRooms.ts`（一人ずつ種類を固定）、`apps/web/lib/player/planetRooms.ts`、
`apps/web/components/planetTemplate/ProfileRoom.tsx`。

## お金（実際、`costs.md`）
合計 約1,325円。元の絵 約2.2円（金星 約2.6円）、色の塗り替えは参照画像が2枚つくので 1枚 約3.8〜4.2円（見積もりの約2.2円を超えた）。
