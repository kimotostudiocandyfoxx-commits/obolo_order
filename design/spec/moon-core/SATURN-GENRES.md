# 土星 Saturn — the 8 genre words (recommendation, 2026-12-29)

> **Implemented 2026-12-29 (server side):** the ids, words, pastels and orb tints are `packages/core-types/src/genres.ts` (`SATURN_GENRES`, fixed order); `PLANETS.saturn.oshiWords` on the web now holds the 8 words; `works.genre` / `saturn_oshi_genres` exist (migrations 0023 / 0024). Open questions §5 are taken as answered with the recommended answers (the owner accepted "おすすめもそれでOK"). See SATURN-DESIGN.md "Build status".

Scope: the final **8 genre words** for Saturn (ボイス玉 / voices ≤ 60 s). A voice carries the poster's genre, chosen at posting time
(`works.genre`, SATURN-DESIGN Q3). 推し on Saturn = the listener's followed genres (the 8 推しレコード). On expeditions (deferred, b6) a
**genre record** appears per genre (one record per genre, public random voices). Words are *labels, not rankings*; no counts or order of
popularity are ever shown. Audience: Japanese 15–20+, fan-content world, soft and kind.

## 1. Recommended 8 words

Rules used: ≤ 5 chars (conformance caps at 6, `lib/planet/conformance.ts`); unique across all planets' `oshiWords` (Venus already owns 雑談 / 恋バナ /
お悩み相談 / おやすみ / 勉強ラジオ / 推し語り; Mercury owns the music words); say **what the voice is about**, not how it is performed;
covers the owner's 4 examples; no "best/ranking" flavour. Hiragana/katakana where it softens the tone.

| # | Word | Meaning (one line) | Pastel (record label / expedition) | Icon on the genre record | Orb tint |
|---|---|---|---|---|---|
| 1 | **たべもの** | What I ate, cooked, or crave — ごはん・おやつ・お店 | apricot `#FFD6A8` | little rice-ball / onigiri on a plate | warm apricot |
| 2 | **ペット** | My pet and animals — 鳴き声・ひとこと・おうちの子 | butter `#FFE9A6` | paw print | soft butter yellow |
| 3 | **ぐち** | Letting steam out gently — しんどい・もやもや (see §4) | lavender-grey `#CFC8E8` | small rain cloud with a heart-shaped drop | pale lilac |
| 4 | **リタイア** | Life after retiring / leaving the rat race — 定年後・働き方・老後・のんびり暮らし | sage `#CFE3C8` | rocking chair + teacup | sage green |
| 5 | **推し活** | Fan life — ライブ・グッズ・好きを語る/叫ぶ | rose pink `#F9C6D6` | penlight / fan-sign heart | rose pink |
| 6 | **ゲーム** | Games — 実況・感想・ボイチャ気分 | sky blue `#BFDDF5` | tiny gamepad | sky blue |
| 7 | **ひとりごと** | Daily murmurs, thoughts, "今日あったこと" — the catch-all for plain daily life | cream `#F6EBD2` | speech bubble with a "…" | cream |
| 8 | **声あそび** | Voice play — 朗読・ASMR・モノマネ・アフレコ・声劇・ナレーション・早口ことば | mint `#C4EBDD` | round mic with a sparkle | mint |

Why these 8, by what people actually say by voice: (a) **life-talk** (たべもの, ペット, ひとりごと, リタイア), (b) **feelings** (ぐち), (c) **fandom**
(推し活, ゲーム), (d) **performance** (声あそび, which keeps the old placeholder idea alive in one word). Together: everyday talk, release valve,
hobbies, and play. 8 pastels are distinct in hue so the genre records are readable at a glance and stay inside the Saturn palette (butter/lilac/apricot).

Display form on the mic-flag plate and expedition record: the word alone (no "ジャンル:" prefix). Post-time picker: 8 chips in this order
(fixed, not by popularity) + default "ひとりごと" preselected so posting never blocks.

## 2. Alternatives considered

- **日常** (instead of ひとりごと): shorter and clearer, but too close to Venus 雑談 and reads "diary"; ひとりごと suits voice. Fallback if testers find ひとりごと too soft.
- **リタイ** (owner's literal): reads as a truncated word; `リタイア` also risks reading as "quit/give up". Alternatives: **セカンドライフ** (6 chars, bright, but long), **ゆったり暮らし** (too long), **シニア** (too age-labelling), **定年後** (3 chars, clear but narrow). Recommended: **リタイア** with the one-line meaning shown in the picker; owner to confirm (§5-1).
- **おでかけ / たび** (travel): great for photos, weak for voice; first reserve.
- **創作**: overlaps 声あそび + Pluto's library words; reserve.
- **勉強 / ねむい / 夜**: owned by Venus (勉強ラジオ, おやすみ); do not duplicate.
- **音楽**: Mercury's whole world; singing voices go there (a 60 s humming still fits ひとりごと / 声あそび).
- **コスメ・ファッション・アニメ・本**: reachable through 推し活 / ひとりごと; add later as swaps if a genre is empty (the list is data, not art).
- **ASMR / 朗読 as own words**: too narrow and performer-centred; they are the old placeholders, folded into 声あそび.

## 3. Mapping to the existing placeholders / code (plan only)

Where the words live today (read-only survey of `origin/claude/solar-system-home-planets-ew766y`):
- `apps/web/lib/planet/planets.ts:184` — `PLANETS.saturn.oshiWords` = `['朗読','ASMR','アフレコ','声劇','モノマネ','ナレーション','早口ことば','ボイスメモ']` (the only code source).
- Consumers: `components/planet/dunes/dunesWorld.ts` (`DUNE_WORDS`), `lib/meadow/world.ts:94`, `lib/oshi/mock.ts:36`; checked by `lib/planet/conformance.ts` (exactly 8, unique, ≤ 6 chars) and `planets.test.ts`.
- Docs repeating the placeholders: `design/spec/planet-saturn.md` (§2, §8-6), `planet-saturn-owner-ja.md`, `PLANETS-SATURN-VENUS.md:29`. `lib/samples.ts:58` has an unrelated sample caption (ボイスメモ), left alone.
- Other planets (consistency): Mercury = music words, Venus = radio/talk words, Pluto = story genres — all 8, unique, 3–6 chars. The new Saturn list is unique against all and passes the 6-char cap.

Replacement plan (one small PR when approved):
1. Replace the array in `planets.ts` with `['たべもの','ペット','ぐち','リタイア','推し活','ゲーム','ひとりごと','声あそび']`.
2. Keep the **order fixed**: it is also the 推しレコード slot order (stable, non-ranking).
3. Add a stable **genre id** (`food, pet, vent, retire, fan, game, murmur, voiceplay`) used for `works.genre`, so wording can change later without a data migration; words stay display-only.
4. Update the 3 docs above; `planets.test.ts` needs no change (still 8 unique).
5. Old placeholder values never reached `works.genre` (no voice kind shipped yet), so **no data migration**.
6. Art: the 8 icons + tints are only needed when the expedition (deferred) is built; the My-Saturn v1 mic flags need just the word text.

## 4. Moderation notes (ぐち)

- Wording: label **ぐち** in the picker with a soft sub-line "ゆるくはきだす場所（人を傷つけない）"; rejected: 悪口, 不満 (harsh), ストレス発散 (long).
- Genre rule text (shown once on first pick): 「ぐちは 自分の気もちをはきだす場所。特定の人やお店・グループの名前を出して悪く言うのはNG」.
- Same report / block flow as every voice; vent voices are **not** auto-played in public expedition pools when reported once (hold for review) and are
  excluded from the "recent / stranger" discovery slot by default (only mutual ダチ and people who follow ぐち as 推し hear them). Rationale: avoids a stranger's bad day landing in someone's ride.
- Gentle tint (pale lilac, rain-cloud icon) instead of red/dark; no "angry" art. Show the soft crisis note ("つらいときは相談できる場所があるよ" + link) as the cloud icon's tap card only if the venue already has a help page (open question 4).
- Same care for **リタイア** (age: no age gating by genre; age-based sorting is post-completion per owner) and **推し活** (no naming/shaming of idols; same report flow).
- Genre is **self-declared**; users cannot be forced into it, and wrong-genre reports are low priority (ignore, do not penalise).

## 5. Open questions (recommended answers)

1. **リタイ** = リタイア (定年後・働き方)? → **yes: リタイア**, meaning line "定年後・のんびり暮らし・働き方" (owner to confirm; fallback セカンドライフ).
2. Is ひとりごと enough as the catch-all, or add 日常? → **ひとりごと** (single catch-all keeps 8 slots; 日常 as fallback).
3. Fold ASMR/朗読/モノマネ into one 声あそび? → **yes** (they are performance styles, not topics).
4. Add a "つらいとき" help note on ぐち? → **yes, only if an existing help page exists**; else skip for v1.
5. Exclude ぐち from the stranger slot by default? → **yes** (§4).
6. Can users change a voice's genre after posting? → **yes, owner of the voice only**, so wrong picks are fixable; keep record in place (no re-post).
7. Reserve list for swaps (おでかけ, 創作)? → **yes**; swapping is a data change via the genre id (§3-3), 8 slots stay fixed.
