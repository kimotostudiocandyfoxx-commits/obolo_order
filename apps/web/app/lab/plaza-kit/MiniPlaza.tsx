'use client';
// the shared plaza layer in the smallest possible 3D plaza (QA): hold = ride, tap order, dash to a thing, doors, seat, keys and focus ring, rocket both ways. Shapes only, no art.
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { MeadowFocus, type FocusView } from '@/components/meadow/cutin/MeadowFocus';
import { createPlazaRocket, type PlazaRocket } from '@/components/planet/plaza/rocket';
import { PlazaHud } from '@/components/planet/plaza/PlazaHud';
import { PlazaCard } from '@/components/planet/plaza/PlazaCard';
import { PlanetJump } from '@/components/moon3d/PlanetJump';
import { useKeySteer } from '@/lib/input/parity';
import { NO_STEER, createPress, steerTarget, tapHit, type Box } from '@/lib/planet/plaza/press';
import { usePlazaCard } from '@/lib/planet/plaza/usePlazaCard';
import { oshiRingAt } from '@/lib/planet/oshiRing';
import type { PlazaWork } from '@/lib/planet/plaza/rules';
import type { PlanetId } from '@/lib/planet/planets';

const H = 2.2, read = (w: PlazaWork) => w;
export function MiniPlaza({ planet }: { planet: PlanetId }) {
  const host = useRef<HTMLDivElement>(null), view = useRef<FocusView | null>(null), keys = useRef({ ...NO_STEER }), me = useRef({ x: 0, z: 26 }), rocket = useRef<PlazaRocket | null>(null), [says, setSays] = useState(''), [jump, setJump] = useState(false); useKeySteer(keys);
  const card = usePlazaCard<PlazaWork>({ planet, read }), open = useRef(card.open); open.current = card.open; const leave = useRef(card.leave); leave.current = card.leave;
  useEffect(() => {
    const el = host.current!, r = new THREE.WebGLRenderer({ antialias: true }); r.setSize(el.clientWidth, el.clientHeight); el.prepend(r.domElement); r.domElement.style.touchAction = 'none'; const scene = new THREE.Scene(); scene.background = new THREE.Color('#cfe3f4'); scene.add(new THREE.HemisphereLight('#ffffff', '#b8c8a8', 2.4)); const cam = new THREE.PerspectiveCamera(42, el.clientWidth / el.clientHeight, 0.1, 400);
    const mesh = (g: THREE.BufferGeometry, c: string, x: number, y: number, z: number) => { const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: c })); m.position.set(x, y, z); scene.add(m); return m; }; mesh(new THREE.CylinderGeometry(46, 46, 1, 48), '#cfe6b8', 0, -0.5, 0); mesh(new THREE.ConeGeometry(4, 9, 20), '#f2b6c8', 0, 4.5, 0); const rider = mesh(new THREE.CapsuleGeometry(0.6, 1, 4, 10), '#e8584a', 0, 1.1, 26); mesh(new THREE.BoxGeometry(3, 1, 1.4), '#b79ae0', 7, 0.5, 8);
    const sites = Array.from({ length: 8 }, (_, i) => oshiRingAt(i, 25)); sites.forEach((s) => mesh(new THREE.ConeGeometry(2.2, 5.6, 14), '#9fc4ea', s.x, 2.8, s.z)); const things = Array.from({ length: 6 }, (_, i) => mesh(new THREE.SphereGeometry(0.6, 14, 10), '#f5cc7a', Math.sin(i * 1.05 + 0.6) * 8, 2.4, Math.cos(i * 1.05 + 0.6) * 8 + 4)); const v3 = new THREE.Vector3();
    const box = (x: number, y: number, z: number, w: number, h: number): Box => { v3.set(x, y, z).project(cam); const k = el.clientHeight / 2 / Math.tan((cam.fov * Math.PI) / 360) / Math.max(1, cam.position.distanceTo(new THREE.Vector3(x, y, z))); return { x: (v3.x / 2 + 0.5) * el.clientWidth, y: (-v3.y / 2 + 0.5) * el.clientHeight, w: w * k, h: h * k, z: v3.z }; };
    const shown = () => ({ seats: [{ id: 'sofa', ...box(7, 0.5, 8, 3, 1) }], things: things.map((t, i) => ({ id: `t${i}`, ...box(t.position.x, t.position.y, t.position.z, 1.2, 1.2) })), doors: [{ id: 'my', ...box(0, 1.2, 4, 2, 2.6) }, ...sites.map((s, i) => ({ id: `oshi-${i}`, ...box(s.x, 1, s.z + 2, 1.4, 2) }))] });
    view.current = { frames: () => shown().things.filter((b) => b.z < 1).map((b) => ({ id: b.id, x: b.x, y: b.y, d: Math.max(48, b.w) })), doors: () => shown().doors.filter((b) => b.z < 1).map((b, i) => ({ uid: b.id, kind: i ? 'oshi' : 'my', x: b.x, y: b.y, w: b.w, h: b.h, dist: i ? Math.hypot(sites[i - 1].x - me.current.x, sites[i - 1].z - me.current.z) : Math.hypot(me.current.x, me.current.z - 4) })) };
    const rk = createPlazaRocket({ planet, scene, camera: cam, renderer: r, figH: H, site: { x: -6, z: 15 }, spec: { animal: 'dog', colour: 'sakura' }, reduced: false, stay: new URLSearchParams(window.location.search).get('stay') === '1', place: (x, z) => { me.current.x = x; me.current.z = z; } }); rocket.current = rk;
    const press = createPress(); let dash: { x: number; z: number; then: () => void } | null = null, near: string | null = null; const go = (x: number, z: number, then: () => void) => { dash = { x, z, then }; };
    const act = (h: ReturnType<typeof tapHit>) => { if (!h || h.kind === 'sky') return setSays(h ? 'sky' : ''); const i = Number(h.id.replace(/\D/g, '')); if (h.kind === 'thing') return go(things[i].position.x, things[i].position.z + 2, () => { near = h.id; open.current({ id: `mini-${i}`, title: `さくひん ${i + 1}`, cover: '', postedAt: 0, authorId: `u${i}`, authorName: 'ミオ' }); }); if (h.kind === 'seat') return setSays('seat'); const at = h.id === 'my' ? { x: 0, z: 4 } : sites[i]; go(at.x, at.z + 3, () => setSays(`in ${h.id}`)); };
    const pt = (e: PointerEvent) => { const b = el.getBoundingClientRect(); return [e.clientX - b.x, e.clientY - b.y] as const; }; const dn = (e: PointerEvent) => press.down(e.pointerId, ...pt(e), e.timeStamp), mv = (e: PointerEvent) => press.move(e.pointerId, ...pt(e)), up = (e: PointerEvent) => { const [x, y] = pt(e); if (press.up(e.pointerId, x, y, e.timeStamp, e.type === 'pointercancel') && !rk.busy()) act(tapHit(shown(), x, y)); }; r.domElement.addEventListener('pointerdown', dn); window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
    const ft = (e: Event) => act({ kind: 'thing', id: (e as CustomEvent).detail.id }), dt2 = (e: Event) => act({ kind: 'door', id: (e as CustomEvent).detail.uid }); window.addEventListener('meadow:frameTap', ft); window.addEventListener('meadow:doorTap', dt2);
    let raf = 0, t0 = performance.now(); const loop = (t: number) => { raf = requestAnimationFrame(loop); const dt = Math.min(0.05, (t - t0) / 1000); t0 = t; const m = me.current, hero = box(m.x, 1.2, m.z, 1, 1); let s = press.steer(t, hero); if (!s.hold) s = keys.current; const to = rk.busy() ? null : s.hold ? ((dash = null), steerTarget(m, s)) : dash; if (to) { const d = Math.hypot(to.x - m.x, to.z - m.z), st = Math.min(d, (dash ? 26 : 12) * dt); if (d > 0.05) { m.x += ((to.x - m.x) / d) * st; m.z += ((to.z - m.z) / d) * st; } else if (dash) { const f = dash.then; dash = null; f(); } } if (near) { const q = things[Number(near.slice(1))].position; if (Math.hypot(q.x - m.x, q.z - m.z) > 7) { near = null; leave.current(); } }
      rider.position.set(m.x, 1.1, m.z); rider.visible = !rk.riderHidden(); cam.position.set(m.x * 0.8, 12, m.z + 17); cam.lookAt(m.x * 0.8, 2.5, m.z - 4); cam.updateMatrixWorld(); rk.frame(dt); r.render(scene, cam); }; raf = requestAnimationFrame(loop);
    (window as unknown as { __mini?: unknown }).__mini = { me: me.current, rocket: () => rk.state(), busy: () => rk.busy() };
    return () => { cancelAnimationFrame(raf); rk.dispose(); r.domElement.removeEventListener('pointerdown', dn); window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); window.removeEventListener('meadow:frameTap', ft); window.removeEventListener('meadow:doorTap', dt2); r.dispose(); r.domElement.remove(); };
  }, [planet]);
  return (
    <div ref={host} style={{ position: 'fixed', inset: 0, overflow: 'hidden' }}>
      <div data-testid="mini-says" style={{ position: 'absolute', left: 90, top: 20, pointerEvents: 'none' }}>{says}</div>
      <PlazaHud pouch={card.pouch} onHome={() => Object.assign(me.current, { x: 0, z: 26 })} onRocket={() => setJump(true)} map={() => ({ radius: 46, me: me.current, places: [{ x: 0, z: 0, colour: '#f2b6c8', my: true }, ...Array.from({ length: 8 }, (_, i) => ({ ...oshiRingAt(i, 25), colour: '#9fc4ea' }))] })} />
      <PlazaCard planet={planet} card={card} read={read} /><MeadowFocus view={view} />
      {jump ? <PlanetJump id="moon" mode="trial" compact rocket={{ here: planet, onGo: (d) => { setJump(false); rocket.current?.depart(d, me.current); } }} onClose={() => setJump(false)} /> : null}
    </div>
  );
}
