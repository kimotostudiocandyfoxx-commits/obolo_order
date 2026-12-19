# Uranus = 3D data: what still assumes "Uranus = goods" (impact list, 2026-12-19)

Owner decision 2026-12-19 (design/DECISIONS-LATEST.md §1): Uranus's content is **3D data** (クラフト魔法, マイアトリエ). Done now: only the
front-end planet config (`apps/web/lib/planet/planets.ts`: Uranus `kind: 'model3d'`, 3Dデータ). **Nothing on the server, in billing or in
the shared package was changed.** The shared / server change is a separate item for the owner (keep / change / drop table).

| What reads "goods = Uranus" | Where | What would change | Risk |
|---|---|---|---|
| The kind -> home planet map | `packages/shared/src/finds.ts` `KIND_HOME_PLANET.goods = 'uranus'`, `FLY_READY_KINDS` | add a `model3d` (or `craft3d`) kind -> uranus; goods gets no home (or stays as a sellable side kind) | every consumer below follows this one map |
| The make tool | `packages/shared/src/magics.ts` craft magic (`makes: 'グッズ'`, `kinds: ['goods' ...]`), `craft.ts`, `goods.ts`, `halfGameCraft.ts`, `atelier.ts` | the craft magic makes 3D data (a model file + a cover image) instead of goods images | new generation pipeline (3D), prompt text, costs |
| Server making + storage | `apps/api/src/craft/goods.service.ts`, `craft.controller.ts`, `craft.store.ts`, `half-work.service.ts`; table `goods` (drizzle 0062) | a new `models3d` table (file URL, cover, size) or a reuse of `goods` with a `format` column | DB migration; existing goods rows (keep as is) |
| Bluena finds / Moon / planet home | `apps/api/src/finds/finds.service.ts`, `moon/moon-works.service.ts`, `moon/rooms.service.ts`, `planets/planet-home.service.ts`, `planet-works.service.ts`, `one-post.ts`, `work-safety.service.ts`, `storage/storage-works.service.ts`; shared `planetHomeConfig.ts` (`store: 'goods'`), `flying.ts` (`PLANET_WORK_KINDS` 'goods'), `storage.ts` (`REMOVABLE_WORK_KINDS`), `moonWorks.ts`, `planetWorks.ts` | these list / fly / remove Uranus works by the `goods` table and kind | 88 h flight, removal and safety checks must cover the new kind too |
| Selling | `apps/api/src/pouch/pouch.service.ts` (`goods: { table: 'goods' ... }`) | selling is now any work at a flat 8 yen (DECISIONS §4); goods keep their own path until the sale rule is wired | **billing: do not touch without the owner** |
| Front end (old screens) | `components/atelier/*` (makers, work, WorkCard, AtelierChat, rooms), `lib/finds/works.ts`, `lib/api/demo.ts`, `components/bluena/*`, `components/player/*`, `lib/player/{rooms,places,emptyState,uranusShow}`, `lib/planetTemplate/five*`, `components/onboarding/StoryNewHome.tsx` | follow the shared map; the old 2D Uranus home shows goods | these are the old screens; replaced later by the PlanetKit plaza |
| Tests | `packages/shared/src/{goods,craft,magics}.test.ts`, `apps/api/src/craft/goods.test.ts`, `apps/web/lib/player/uranusShow.test.ts`, `lib/finds/works.test.ts`, `lib/planetTemplate/*.test.ts` | update with the map | — |

**Proposal for the owner (not done):** keep `goods` working as it is (existing rows, selling), add the 3D kind beside it, point
`KIND_HOME_PLANET` for the new kind at Uranus, and decide later whether goods stay a kind at all (keep / change / drop table).
