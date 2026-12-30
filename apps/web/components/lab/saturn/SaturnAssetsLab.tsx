'use client';
// /lab/saturn-assets?m=trike|body|house|cottage&rider=none|dog|cat|rabbit|fox|...&views=front,q34,side,back (sheet mode: no UI, tiled views, window.__done) &az=35&el=14&turn=1&cols=1
// SATURN-DESIGN.md (c) asset status: the three Tripo props on neutral ground (grid = 1 unit = one rider figure height) with a turnaround, the trike with its procedural record wheels / flower horn / pearl headlamp and an optional rider (RIDER.md "trike" form).
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { loadTrike, type Trike } from '@/lib/saturn/trike';
import { loadProp, type Prop, type PropName } from '@/lib/saturn/props';
import { createRider, type Rider } from '@/lib/rider/rider';
import { attachGlasses } from '@/lib/rider/glasses';
import { createTrikeMount } from '@/lib/rider/trikeMount';
import { PROFILE_ANIMAL_IDS, isProfileAnimalId, type ProfileAnimalId } from '@/lib/profile/defaultProfile';
import { MEMBER_COLOR_IDS, type MemberColorId } from '@/lib/planet/memberColor';

const MODELS = ['trike', 'body', 'house', 'cottage'] as const; type ModelId = (typeof MODELS)[number];
const VIEWS: Record<string, { az: number; el: number }> = { front: { az: 0, el: 8 }, q34: { az: 38, el: 16 }, q34b: { az: -38, el: 16 }, cq: { az: 50, el: 20 }, race: { az: 172, el: 7 }, rear34: { az: 140, el: 14 }, side: { az: 90, el: 6 }, back: { az: 180, el: 8 }, top: { az: 20, el: 72 }, low: { az: 25, el: -4 } };
const pick = <T extends string>(v: string | null, all: readonly T[], d: T): T => (v && (all as readonly string[]).includes(v) ? (v as T) : d);
const FOV = 28;
/** the 8 profile animals + the fox (a story character: it has a rig and a model, not a profile id) */
const RIDERS = [...PROFILE_ANIMAL_IDS, 'fox'] as const;
type RiderPick = (typeof RIDERS)[number] | 'none';

export default function SaturnAssetsLab() {
  const host = useRef<HTMLDivElement>(null);
  const q = typeof window === 'undefined' ? new URLSearchParams() : new URLSearchParams(window.location.search);
  const sheet = q.get('views');
  const [model, setModel] = useState<ModelId>(pick(q.get('m'), MODELS, 'trike'));
  const [rider, setRider] = useState<RiderPick>(pick(q.get('rider'), [...RIDERS, 'none'] as const, 'none'));
  const [colour] = useState<MemberColorId>(pick(q.get('color'), MEMBER_COLOR_IDS, 'sakura'));
  const [turn, setTurn] = useState(q.get('turn') === '1' || (!sheet && q.get('turn') !== '0'));
  const [view, setView] = useState<string>(pick(q.get('v'), Object.keys(VIEWS), 'q34'));
  const [info, setInfo] = useState(''); const [hud, setHud] = useState('');
  const S = useRef({ holder: new THREE.Group(), trike: null as Trike | null, rider: null as Rider | null, prop: null as Prop | null, az: +(q.get('az') ?? NaN), el: +(q.get('el') ?? NaN), turn, view, ready: false, speed: +(q.get('speed') ?? 0), model });
  Object.assign(S.current, { turn, view, model });

  useEffect(() => {
    const el = host.current!; const W = () => el.clientWidth, H = () => el.clientHeight; const s = S.current;
    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.setPixelRatio(Math.min(3, window.devicePixelRatio || 1)); renderer.setSize(W(), H()); renderer.setScissorTest(true); el.appendChild(renderer.domElement);
    const scene = new THREE.Scene(); scene.background = new THREE.Color().setStyle(q.get('bg') ?? '#e9e2d0', THREE.LinearSRGBColorSpace);
    scene.add(new THREE.HemisphereLight(0xffffff, 0xe6ddc8, 2.6)); const sun = new THREE.DirectionalLight(0xfff4e0, 1.0); sun.position.set(2.5, 5, 3.5); scene.add(sun); scene.add(s.holder);
    const ground = new THREE.Group(); scene.add(ground);
    const cam = new THREE.PerspectiveCamera(FOV, 1, 0.02, 80);
    const onResize = () => renderer.setSize(W(), H()); window.addEventListener('resize', onResize);
    let drag: { x: number; y: number } | null = null; const cv = renderer.domElement; cv.style.touchAction = 'none';
    cv.onpointerdown = (e) => { drag = { x: e.clientX, y: e.clientY }; cv.setPointerCapture(e.pointerId); }; cv.onpointerup = () => { drag = null; };
    cv.onpointermove = (e) => { if (!drag) return; s.az = (Number.isNaN(s.az) ? VIEWS[s.view].az : s.az) - (e.clientX - drag.x) * 0.6; s.el = Math.max(-5, Math.min(80, (Number.isNaN(s.el) ? VIEWS[s.view].el : s.el) + (e.clientY - drag.y) * 0.3)); drag = { x: e.clientX, y: e.clientY }; s.turn = false; setTurn(false); };
    const views = sheet ? sheet.split(',').filter((v) => VIEWS[v]) : [null]; const cols = Math.max(1, Math.min(views.length, +(q.get('cols') ?? (sheet ? 1 : 1))));
    let raf = 0, last = performance.now(), frames = 0, acc = 0, clock = 0, auto = 0, shown = 0;
    const foc = (q.get('focus') ?? '').split(',').map(Number); // focus=x,y,z,r: a close-up on a point of the (assembled, ground = y 0) model
    const fit = () => { if (foc.length === 4 && foc.every((x) => !Number.isNaN(x))) { const c = new THREE.Vector3(foc[0], foc[1], foc[2]); return { c, r: foc[3], bb: new THREE.Box3(c.clone().subScalar(foc[3]), c.clone().addScalar(foc[3])) }; } const bb = new THREE.Box3(); s.holder.traverse((o) => { if ((o as THREE.Mesh).isMesh) bb.expandByObject(o); }); return { c: bb.getCenter(new THREE.Vector3()), r: bb.getBoundingSphere(new THREE.Sphere()).radius, bb }; };
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop); const dt = Math.min(0.05, (t - last) / 1000); last = t; clock += dt; if (s.turn) auto += dt * 24;
      if (s.trike) s.trike.update(dt, s.speed); if (s.rider) s.rider.update(dt); else if (s.prop === null && s.trike === null) return;
      const { c, r, bb } = fit(); const w = W(), h = H(); renderer.setViewport(0, 0, w, h); renderer.setScissor(0, 0, w, h); renderer.clear();
      const rows = Math.ceil(views.length / cols), cw = w / cols, ch = h / rows;
      views.forEach((v, i) => {
        const x = (i % cols) * cw, y = (rows - 1 - Math.floor(i / cols)) * ch; renderer.setViewport(x, y, cw, ch); renderer.setScissor(x, y, cw, ch);
        const base = VIEWS[v ?? s.view] ?? VIEWS.q34; const az = ((Number.isNaN(s.az) ? base.az : s.az) + (v ? 0 : auto)) * Math.PI / 180, el = (Number.isNaN(s.el) ? base.el : s.el) * Math.PI / 180;
        cam.aspect = cw / ch; const vf = FOV * Math.PI / 180, hf = 2 * Math.atan(Math.tan(vf / 2) * cam.aspect); const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)), right = new THREE.Vector3(0, 1, 0).cross(dir).normalize(), up = dir.clone().cross(right).normalize(); let d = 0.2;
        for (let k = 0; k < 8; k++) { const p = new THREE.Vector3(k & 1 ? bb.max.x : bb.min.x, k & 2 ? bb.max.y : bb.min.y, k & 4 ? bb.max.z : bb.min.z).sub(c); const dz = p.dot(dir); d = Math.max(d, dz + Math.abs(p.dot(right)) / Math.tan(hf / 2), dz + Math.abs(p.dot(up)) / Math.tan(vf / 2)); }
        d *= 1.06; cam.updateProjectionMatrix(); cam.position.copy(c).addScaledVector(dir, d); cam.lookAt(c); renderer.render(scene, cam); void r;
      });
      frames++; acc += dt; if (acc > 0.5) { setHud(`${(frames / acc).toFixed(0)} fps · ${renderer.info.render.calls} draws ${renderer.info.render.triangles} tris (one view)`); frames = 0; acc = 0; }
      if (S.current.ready && !shown && sheet) { shown = 1; setTimeout(() => { (window as unknown as { __done?: unknown }).__done = { draws: renderer.info.render.calls, tris: renderer.info.render.triangles, r, model: S.current.model }; }, 250); }
    };
    raf = requestAnimationFrame(loop);
    // neutral ground follows the model: a pale disc + a 1-unit grid (1 cell = one rider figure height)
    (S.current as unknown as { setGround: (rad: number) => void }).setGround = (rad) => {
      ground.clear(); const R = Math.max(2, Math.ceil(rad * 1.25)); const disc = new THREE.Mesh(new THREE.CircleGeometry(R * 1.15, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color().setStyle('#efe8d6', THREE.LinearSRGBColorSpace) })); disc.position.y = -0.002; ground.add(disc);
      const g = new THREE.GridHelper(R * 2, R * 2, new THREE.Color().setStyle('#b9ad92', THREE.LinearSRGBColorSpace), new THREE.Color().setStyle('#d6cdb6', THREE.LinearSRGBColorSpace)); ground.add(g);
    };
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', onResize); renderer.dispose(); renderer.domElement.remove(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { // (re)build the model (+ rider)
    let dead = false; const s = S.current; s.ready = false; setInfo('loading');
    (async () => {
      try {
        s.rider?.dispose(); s.rider = null; s.trike?.dispose(); s.trike = null; s.prop?.dispose(); s.prop = null; s.holder.clear();
        let msg = '';
        if (model === 'trike' || model === 'body') {
          const t = await loadTrike(undefined, { parts: model === 'trike' }); if (dead) return; s.trike = t; s.holder.add(t.root);
          if (q.get('glasses') !== '0') { t.bodyGroup.updateMatrixWorld(true); const gl = attachGlasses(t.bodyGroup, 'trike', {}, [t.body]); if (gl) await (gl.userData.ready as Promise<boolean>); } // the SAME sunglasses as the Jupiter / Mercury / Moon Bati
          if (model === 'trike' && isProfileAnimalId(rider)) { /* 'fox' is a lab-only pick: it is not a ProfileAnimalId (no loadable rig on this branch), so only the 8 profile animals get a rider */ const m = createTrikeMount(t); const r = await createRider(rider, colour, 'normal', m, {}); if (dead) { r.dispose(); return; } if (q.get('tail')) r.tune.tailLift = +q.get('tail')!; s.rider = r; }
          msg = `trike ${model === 'body' ? 'body only' : 'assembled'}${rider !== 'none' ? ' + ' + rider : ''}: ${t.drawCalls()} meshes`;
        } else {
          const p = await loadProp(model === 'house' ? 'my-record-house' : 'fav-cottage'); if (dead) return; s.prop = p; s.holder.add(p.root); msg = `${model}: ${(p.mesh.geometry.index?.count ?? 0) / 3} tris, 1 draw`;
        }
        if (q.get('markers') === '1') { // anchor markers (QA): small coloured spheres at the anchors of the model
          const dot = (p: number[], col: string, parent: THREE.Object3D, r = 0.02) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color().setStyle(col, THREE.LinearSRGBColorSpace), depthTest: false })); m.position.set(p[0], p[1], p[2]); m.renderOrder = 9; parent.add(m); };
          if (s.trike) { const A = s.trike.anchors, g = s.trike.bodyGroup; dot(A.seat.pos, '#00a000', g); A.wheels.forEach((w) => dot(w.pos, '#0060ff', g, 0.03)); dot(A.handlebar.gripL, '#ff00aa', g); dot(A.handlebar.gripR, '#ff00aa', g); dot(A.horn.pos, '#ff8000', g); dot(A.headlamp.pos, '#ffff00', g); dot(A.footrest.L, '#00c0c0', g); dot(A.footrest.R, '#00c0c0', g); dot([0, A.groundY, 0], '#000000', g); }
          if (s.prop) { const A = s.prop.anchors; dot(A.door.pos, '#ff0000', s.prop.root, 0.05); dot([A.door.pos[0], A.door.pos[1] + A.door.height, A.door.pos[2]], '#ff8000', s.prop.root, 0.05); if (A.horn) dot(A.horn.mouth, '#0060ff', s.prop.root, 0.1); }
        }
        (s as unknown as { setGround: (r: number) => void }).setGround(new THREE.Box3().setFromObject(s.holder).getBoundingSphere(new THREE.Sphere()).radius);
        s.rider?.update(0.016); s.ready = true; setInfo(msg);
      } catch (e) { setInfo(`error ${String(e).slice(0, 120)}`); }
    })();
    return () => { dead = true; };
  }, [model, rider]);

  const btn = (on: boolean): React.CSSProperties => ({ padding: '5px 9px', borderRadius: 14, border: '1px solid #b9a98a', background: on ? '#6b5a3c' : '#fff8e8', color: on ? '#fff' : '#4a3d27', fontSize: 12 });
  const names = sheet ? sheet.split(',') : [];
  const cols = Math.max(1, Math.min(names.length || 1, +(q.get('cols') ?? 1))), rows = Math.ceil((names.length || 1) / cols);
  return (
    <div style={{ position: 'fixed', inset: 0, background: '#e9e2d0' }}>
      <div ref={host} style={{ position: 'absolute', inset: 0 }} data-saturn={`${model}-${rider}`} />
      {sheet ? <div style={{ position: 'absolute', inset: 0, display: 'grid', gridTemplateColumns: `repeat(${cols}, 1fr)`, gridTemplateRows: `repeat(${rows}, 1fr)`, pointerEvents: 'none' }}>{names.map((n) => <div key={n} style={{ fontSize: 11, color: '#6b5a3c', padding: 3 }}>{n}</div>)}</div> : (
        <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: 8, display: 'grid', gap: 5, background: 'rgba(243,236,217,.92)' }}>
          <div style={{ fontSize: 11, color: '#6b5a3c' }}>{info} · {hud} · 1 grid cell = one rider figure height</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>{MODELS.map((m) => <button key={m} style={btn(m === model)} onClick={() => setModel(m)}>{{ trike: 'trike + parts', body: 'trike body', house: 'My Record house', cottage: 'fav cottage' }[m]}</button>)}<button style={btn(turn)} onClick={() => setTurn(!turn)}>turn</button></div>
          {model === 'trike' && <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>{(['none', ...RIDERS] as const).map((a) => <button key={a} style={btn(a === rider)} onClick={() => setRider(a)}>{a}</button>)}</div>}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>{Object.keys(VIEWS).map((v) => <button key={v} style={btn(v === view)} onClick={() => { S.current.az = NaN; S.current.el = NaN; setTurn(false); setView(v); }}>{v}</button>)}</div>
        </div>
      )}
    </div>
  );
}
