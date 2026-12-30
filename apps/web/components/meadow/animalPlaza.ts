import * as THREE from 'three';
import type { AvatarSpec } from '@/lib/avatar/spec';
import { attachGlasses } from '@/lib/rider/glasses';
import { createMount, createRider, MOUNT_TUNE, type Rider } from '@/lib/rider/rider';
import { avatarThumb } from '@/lib/avatar/thumb';
import { pickLod, type LodResult } from '@/lib/meadow/friendLod';
import { ANIMAL_LIVE_MAX, plazaSpecKey, plazaSpecOf, type AnimalPlazaForm } from '@/lib/planet/animalPlaza';

/**
 * THE ANIMAL PLAZA (scene side; the switch is lib/planet/animalPlaza.ts, default OFF): the plaza's hero and friends are the unified 3D animal riding Bati (Jupiter) / the jelly (Mercury),
 * the same builder as the rider lab (lib/rider/rider.ts: seated skin, mount tune, glasses). New code lives here so MeadowCanvas.tsx only calls in (other lanes edit that file).
 *  - buildAnimalRider: one rider, scaled so the figure + mount stand `h` tall with the feet of the mount on y = 0 (the hero's HERO_H contract), glasses on the Bati unless ?glasses=0
 *  - createFriendRiders: the live pool (<= ANIMAL_LIVE_MAX, nearest first) keyed by the friend's spec key: a friend and its billboard are always the same animal + colour + look + robe
 */
export type AnimalRiderHandle = { root: THREE.Group; /** dt = REAL seconds since the last call (the pose's velocity), flapDt = the mount's own flap time (default dt) */ tick: (dt: number, flapDt?: number) => void; dispose: () => void; key: string; rider: Rider };
const glassesOff = () => typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('glasses') === '0';

export async function buildAnimalRider(spec: AvatarSpec, form: AnimalPlazaForm, h: number): Promise<AnimalRiderHandle> {
  // the glasses are fitted INSIDE createBati, at build time, exactly as the lab-approved `?glasses=1` preview (before the mount scale, before any rider): attaching them later fitted them to a different box (owner 2026-12-30, twice: "the sunglasses look dropped" / "still too low, at the eyes")
  const late = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('glassesorder') === 'old'; // QA only: the pushed 2026-12-30 behaviour (glasses attached after the mount scale) for the before / after sheets
  const mount = await createMount(form, MOUNT_TUNE[form], { glasses: !glassesOff() && !late });
  if (late && !glassesOff()) attachGlasses(mount.root, form);
  const rider = await createRider(spec.animal, spec.colour, spec.look, mount, { robe: spec.robe as never });
  rider.update(0.016);
  mount.root.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(mount.root);
  const k = h / Math.max(0.01, bb.max.y - bb.min.y);
  const root = new THREE.Group(); root.name = 'animalRider';
  mount.root.scale.multiplyScalar(k); mount.root.position.y = -bb.min.y * k; root.add(mount.root);
  const key = `${spec.animal}|${spec.colour}|${spec.look}|${spec.robe ?? '-'}`;
  return { root, tick: (dt, flapDt) => { if (dt > 0) rider.update(dt, flapDt); }, dispose: () => { rider.dispose(); mount.bati.dispose(); root.removeFromParent(); }, key, rider };
}

export type FriendLike = { id: number; who: number; x: number; z: number; taken?: boolean; born?: number };
/**
 * The friend crowd of the animal plaza (policy: design/spec/moon-core/PERF-LOD-POLICY.md; the decision is the pure lib/meadow/friendLod.ts pickLod):
 *  live riders (<= max, the tier's cap) > baked cards (<= cardCap) > culled. `update` re-decides a few times a second (hysteresis in pickLod), builds / reuses the rider of each live friend's spec key
 *  (a key is live once; a second friend with the same key stays a card), one build at a time (a frame never stalls). A rider fades in by rising out of the floor (scale + y) and sinks back when released,
 *  so a promotion / demotion never pops; the friend's card is hidden once its rider is half in (`live(id)`), and shown the moment the friend is a card again.
 */
export function createFriendRiders(form: AnimalPlazaForm, h: number, add: (g: THREE.Object3D) => void, max = ANIMAL_LIVE_MAX, cardCap = 24) {
  type Slot = AnimalRiderHandle & { k: number };
  const byKey = new Map<string, Slot>(); const building = new Set<string>(); let gone = false;
  let capLive = Math.min(max, ANIMAL_LIVE_MAX), capCards = cardCap; let lod: LodResult = { live: [], cards: [] }; const slotOf = new Map<number, Slot>(); let t = 0;
  const want = (who: number) => {
    const key = plazaSpecKey(who); if (byKey.has(key) || building.has(key) || byKey.size + building.size >= ANIMAL_LIVE_MAX) return;
    building.add(key);
    void buildAnimalRider(plazaSpecOf(who), form, h).then((r) => { building.delete(key); if (gone) return r.dispose(); r.root.visible = false; add(r.root); byKey.set(key, Object.assign(r, { k: 0 })); }).catch((e) => { building.delete(key); console.warn('animalPlaza: friend rider failed', e); });
  };
  return {
    /** a live rider is on screen at least half way in: the card steps aside */
    live: (id: number) => (slotOf.get(id)?.k ?? 0) >= 0.5,
    isCard: (id: number) => lod.cards.includes(id) || (slotOf.has(id) && (slotOf.get(id)!.k < 0.5)),
    cards: () => lod.cards,
    count: () => byKey.size,
    caps: () => ({ live: capLive, cards: capCards }),
    /** the quality tier changed: new caps (lib/perf/qualityTier.ts capsFor); the next decision applies them, riders sink out softly */
    setCaps(live: number, cards: number) { capLive = Math.max(0, Math.min(ANIMAL_LIVE_MAX, live)); capCards = Math.max(0, cards); t = 0; },
    update<F extends FriendLike>(friends: F[], hero: { x: number; z: number }, dt: number, place: (f: F, g: THREE.Object3D) => void, pinned: number | null = null) {
      if ((t -= dt) <= 0) {
        t = 0.3;
        const r = pickLod(friends, hero, { liveCap: capLive, cardCap: capCards, pinned }, lod);
        const used = new Set<string>(); const live: number[] = []; const cards = [...r.cards]; slotOf.clear();
        for (const id of r.live) {
          const f = friends.find((q) => q.id === id)!; const k = plazaSpecKey(f.who); want(f.who); const s = byKey.get(k);
          if (s && !used.has(k)) { used.add(k); live.push(id); slotOf.set(id, s); } else if (!s && !used.has(k) && building.has(k)) { live.push(id); } else cards.push(id); // still building (or a duplicate key): a card meanwhile
        }
        lod = { live, cards };
      }
      const on = new Set<Slot>(slotOf.values());
      for (const s of byKey.values()) {
        const tgt = on.has(s) ? 1 : 0; s.k += (tgt - s.k) * Math.min(1, dt * 7); if (Math.abs(tgt - s.k) < 0.01) s.k = tgt;
        s.root.visible = s.k > 0.02;
      }
      for (const f of friends) {
        const s = slotOf.get(f.id); if (!s || f.taken) continue;
        place(f, s.root); const e = 1 - (1 - s.k) * (1 - s.k); // ease-out: rises out of the floor
        s.root.position.y -= (1 - e) * 1.6; s.root.scale.setScalar(0.35 + 0.65 * e);
        s.tick(dt, dt * 1.5);
      }
    },
    dispose() { gone = true; for (const r of byKey.values()) r.dispose(); byKey.clear(); slotOf.clear(); },
  };
}

/** the friend on the tap card / visit mini-user (MeadowView.headCard): the friend's animal as a transparent bust picture (avatarThumb, baked on the device from the same 3D model), a data URL; null until baked (the caller asks again) */
const cardUrl = new Map<string, string>(); const cardBusy = new Set<string>();
export function animalHeadCard(who: number): string | null {
  const key = plazaSpecKey(who), hit = cardUrl.get(key); if (hit) return hit;
  if (cardBusy.has(key) || typeof document === 'undefined') return null;
  cardBusy.add(key);
  void avatarThumb(plazaSpecOf(who), 320, { framing: 'bust' }).then((bmp) => {
    const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height; c.getContext('2d')!.drawImage(bmp, 0, 0);
    cardUrl.set(key, c.toDataURL('image/webp', 0.9)); cardBusy.delete(key);
  }).catch(() => { cardBusy.delete(key); });
  return null;
}
