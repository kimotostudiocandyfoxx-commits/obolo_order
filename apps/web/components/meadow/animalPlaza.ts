import * as THREE from 'three';
import type { AvatarSpec } from '@/lib/avatar/spec';
import { createMount, createRider, type Rider } from '@/lib/rider/rider';
import { attachGlasses, glassesFromQuery } from '@/lib/rider/glasses';
import { avatarThumb } from '@/lib/avatar/thumb';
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
  const mount = await createMount(form);
  const rider = await createRider(spec.animal, spec.colour, spec.look, mount, { robe: spec.robe as never });
  if (!glassesOff() && !glassesFromQuery()) attachGlasses(mount.root, form);
  rider.update(0.016);
  mount.root.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(mount.root);
  const k = h / Math.max(0.01, bb.max.y - bb.min.y);
  const root = new THREE.Group(); root.name = 'animalRider';
  mount.root.scale.multiplyScalar(k); mount.root.position.y = -bb.min.y * k; root.add(mount.root);
  const key = `${spec.animal}|${spec.colour}|${spec.look}|${spec.robe ?? '-'}`;
  return { root, tick: (dt, flapDt) => { if (dt > 0) rider.update(dt, flapDt); }, dispose: () => { rider.dispose(); mount.bati.dispose(); root.removeFromParent(); }, key, rider };
}

export type FriendLike = { id: number; who: number; x: number; z: number; taken?: boolean };
/**
 * The live friend riders. `update(friends, hero, dt)` picks the nearest <= max friends (a few times a second), builds / reuses the rider of each friend's spec key (a key can be live once; a second friend
 * with the same key stays a billboard) and returns the live friend ids, so the billboard pass skips exactly those (no double figure). Building is async and one at a time (a frame never stalls).
 */
export function createFriendRiders(form: AnimalPlazaForm, h: number, add: (g: THREE.Object3D) => void, max = ANIMAL_LIVE_MAX) {
  const byKey = new Map<string, AnimalRiderHandle>(); const building = new Set<string>(); let gone = false;
  const live = new Map<number, AnimalRiderHandle>(); let t = 0;
  const want = (who: number) => {
    const key = plazaSpecKey(who); if (byKey.has(key) || building.has(key) || byKey.size + building.size >= max) return;
    building.add(key);
    void buildAnimalRider(plazaSpecOf(who), form, h).then((r) => { building.delete(key); if (gone) return r.dispose(); r.root.visible = false; add(r.root); byKey.set(key, r); }).catch((e) => { building.delete(key); console.warn('animalPlaza: friend rider failed', e); });
  };
  return {
    live: (id: number) => live.has(id),
    count: () => byKey.size,
    update<F extends FriendLike>(friends: F[], hero: { x: number; z: number }, dt: number, place: (f: F, g: THREE.Object3D) => void) {
      if ((t -= dt) <= 0) {
        t = 0.3; live.clear();
        const near = friends.filter((f) => !f.taken).sort((a, b) => Math.hypot(a.x - hero.x, a.z - hero.z) - Math.hypot(b.x - hero.x, b.z - hero.z)).slice(0, max);
        const used = new Set<string>();
        for (const f of near) { const k = plazaSpecKey(f.who); want(f.who); const r = byKey.get(k); if (r && !used.has(k)) { used.add(k); live.set(f.id, r); } }
      }
      for (const r of byKey.values()) r.root.visible = false;
      for (const f of friends) { const r = live.get(f.id); if (!r || f.taken) continue; r.root.visible = true; place(f, r.root); r.tick(dt, dt * 1.5); }
    },
    dispose() { gone = true; for (const r of byKey.values()) r.dispose(); byKey.clear(); live.clear(); },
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
