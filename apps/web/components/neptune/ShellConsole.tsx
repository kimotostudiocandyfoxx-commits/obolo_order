'use client';
// The SEASHELL CONSOLE overlay (NEPTUNE-DESIGN-V2 section 8b), ¥0 stand-in: opens like a clamshell over the sea; the upper shell is the SCREEN (a placeholder canvas game here; the real one is the game maker's sandboxed iframe), the lower shell the KEYS
// (starfish D-pad, pearl A / B, sea-glass keys; touch + keyboard feed one input state, lib/neptune/shellInput.ts). The shell is its own small WebGL view (top-down orthographic); the DOM canvas and the touch areas are laid over it by projecting the
// screen corners and key centres, so any aspect works: portrait phone = screen above keys, landscape / iPad = the shell turns a quarter (screen left, keys right). ?manual=1 hands the clock to window.__neptuneShell.step.
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { createShell, SHELL, type KeyPos } from './shell';
import { createShellGlb } from './shellGlb';
import { emptyInput, KEY_OF_CODE, OPEN_SEC, press, shellTurn, stepOpen, type KeyId, type ShellInput } from '@/lib/neptune/shellInput';
import type { NeptuneGame } from '@/lib/neptune/types';
import { genreOf } from '@/lib/neptune/config';
import { realGameOf } from '@/lib/neptune/games';
import { Art, loadAtlas } from '@/lib/neptune/games/art';
import { avatarThumb } from '@/lib/avatar/thumb';
import { avatarSpecOf } from '@/lib/avatar/spec';
import { gameDocument, gameFromTemplate } from '@obolo/shared';
import { demoDocument } from '@/lib/player/gameDemo';
import { nextInputMessage, withInputBridge } from '@/lib/neptune/gameBridge';
import { Runner, localBest } from '@/lib/neptune/games/runner';
import { botCtl } from '@/lib/neptune/games/bots';
import { emptyCtl, setBackdrop, type Ctl, type GameSound, type Pointer } from '@/lib/neptune/games/types';

export type ShellApi = { auto(v: boolean): void; fast(sec: number): void; step(sec: number, hz?: number): void; state(): Record<string, unknown>; press(k: KeyId, down: boolean): void; close(): void };
type Rect = { x: number; y: number; w: number; h: number };
/** the Tripo clam is seen from the front, this many degrees above the table (the screen stays nearly face-on, the keys are seen at a slant) */
const FRONT_ELEV = 30;
const T = { close: 'とじる' };
/** the app's own effects, loaded the first time a game asks (silent before the first tap, when muted, or without Web Audio) */
const playGameSound = (k: GameSound): void => { void import('@/lib/planetTemplate/sfx').then((m) => m.playSfx(k)).catch(() => undefined); };

export function ShellConsole(p: { tint?: string; avatar?: { animal: string; colour: string; look?: string | null }; game: NeptuneGame; manual?: boolean; reduced?: boolean; onClose: () => void; onPlay?: () => void; /** Showtime: only the open shell with its silent demo, no buttons (the shared layer owns the touches) */ show?: boolean }) {
  const startedRef = useRef(false); const firePlay = () => { if (!startedRef.current) { startedRef.current = true; p.onPlay?.(); } };
  const host = useRef<HTMLDivElement>(null); const gameCv = useRef<HTMLCanvasElement>(null);
  const [layout, setLayout] = useState<{ screen: Rect; keys: { id: string; x: number; y: number; s: number }[]; turn: 0 | 1 } | null>(null);
  const [phase, setPhase] = useState<'opening' | 'open' | 'closing'>('opening');
  // a MEMBER-MADE game (made from a game-maker template; the lab's stand-ins for posted games) plays as the maker's own page in the sandboxed iframe, in the same strict sandbox as everywhere else; the built-in sample games play on the canvas
  const docs = useMemo(() => { if (!p.game.template) return null; const g = gameFromTemplate(p.game.template, null); const base = { code: g.code, title: p.game.title.slice(0, 24), howTo: g.howTo, tags: [] }; const play = withInputBridge(gameDocument(base)), demo = demoDocument(base); return play && demo ? { play, demo } : null; }, [p.game.template, p.game.title]);
  const [docPlay, setDocPlay] = useState(false); const docPlayRef = useRef(false); docPlayRef.current = docPlay; const frameRef = useRef<HTMLIFrameElement>(null); const docsRef = useRef(!!docs); docsRef.current = !!docs;
  const inputRef = useRef<ShellInput>(emptyInput()); const pointerRef = useRef<Pointer>({ x: 0, y: 0, down: false, pressed: false, released: false }); const runnerRef = useRef<Runner | null>(null); const closeRef = useRef<() => void>(() => undefined);
  useEffect(() => {
    const el = host.current!; let raf = 0; let disposed = false;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: !!p.manual }); renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); renderer.outputColorSpace = THREE.SRGBColorSpace;
    el.prepend(renderer.domElement); const cv = renderer.domElement; cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block';
    const scene = new THREE.Scene(); scene.add(new THREE.HemisphereLight('#f4fdff', '#9fb4dc', 1.1)); const sun = new THREE.DirectionalLight('#fffbe8', 1.1); sun.position.set(-2, 6, 3); scene.add(sun);
    let cleanup: () => void = () => undefined;
    const boot = async () => {
    const shell = (await createShellGlb()) ?? createShell(); if (disposed) { shell.dispose(); return; } scene.add(shell.root); const front = shell.view === 'front'; if (p.tint) shell.root.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined; if (m && m.color) m.color.set(p.tint!).lerp(new THREE.Color('#ffffff'), 0.55); /* the open console is paler than the closed clam outside */ });
    const cam: THREE.PerspectiveCamera | THREE.OrthographicCamera = front ? new THREE.PerspectiveCamera(30, 1, 0.1, 100) : new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 50); if (!front) { cam.position.set(0, 20, 0); cam.up.set(0, 0, -1); }
    const realGame = docsRef.current ? null : realGameOf(p.game.genre); let auto = new URLSearchParams(window.location.search).get('auto') === '1'; /* QA: an autopilot plays (?auto=1, or __neptuneShell.auto(true)) */ runnerRef.current = realGame ? new Runner(realGame, localBest(), p.manual ? 7 : (Date.now() & 0xffff) + 1) : null;
    if (runnerRef.current) { runnerRef.current.title = p.game.title; runnerRef.current.maker = p.game.author.displayName; runnerRef.current.demoCtl = botCtl; // the painted sprites (atlases cut from the sheets, when they exist) and the member's own animal as the hero
      const art = new Art(); runnerRef.current.setArt(art); void new Promise<HTMLImageElement | null>((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = '/neptune/games/bg.webp'; }).then((i) => { if (i) setBackdrop(i); }); void loadAtlas(art, '/neptune/games/a'); void loadAtlas(art, '/neptune/games/b'); const spec = p.avatar ? avatarSpecOf(p.avatar) : null; if (spec) void avatarThumb(spec, 128, { framing: 'bust' }).then((bm) => { art.hero = bm; }).catch(() => undefined);
    }
    const S = { sent: '00000', t: 0, opening: true, time: 0, turn: 0 as 0 | 1, laid: 0, score: 0, px: 0.5, py: 0.5, pearls: [] as { x: number; y: number; v: number }[], seed: 3 };
    /** PLAY BIG: the camera zooms (about the middle of screen + keys) so the upper shell fills the width with the keys still in thumb reach; in while a game is open, out on close */
    const Z = { cur: 1, want: 1, max: 1, px: 0, py: 0, ready: false, baseOff: 0 };
    const fit = () => {
      const r = el.getBoundingClientRect(), w = Math.max(1, r.width), h = Math.max(1, r.height); renderer.setSize(w, h, false); const turn = shellTurn(w, h); S.turn = turn;
      if (front && shell.bounds) { // the Tripo clam: seen from the front and a little above (perspective); the distance is the smallest that keeps every corner of the open shell inside the view
        const pc = cam as THREE.PerspectiveCamera; pc.aspect = w / h; pc.updateProjectionMatrix(); const b = shell.bounds, tgt = new THREE.Vector3(0, 0.05 * b.max.y, 0), el0 = THREE.MathUtils.degToRad(FRONT_ELEV); const cs: THREE.Vector3[] = []; for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) cs.push(new THREE.Vector3(x, y, z));
        for (let d = 4; d < 60; d += 0.25) { pc.position.set(tgt.x, tgt.y + Math.sin(el0) * d, tgt.z + Math.cos(el0) * d); pc.lookAt(tgt); pc.updateMatrixWorld(true); if (cs.every((c) => { const q = c.clone().project(pc); return Math.abs(q.x) < 0.93 && Math.abs(q.y) < 0.8; })) break; }
        // centre the picture vertically (the open shell sits low in the frame from this angle): shift the image window by the middle of the projected corners
        pc.clearViewOffset(); pc.updateProjectionMatrix(); pc.updateMatrixWorld(true); const ys = cs.map((c) => c.clone().project(pc).y); const mid = (Math.min(...ys) + Math.max(...ys)) / 2; Z.baseOff = (-mid * h) / 2; pc.zoom = Z.cur; pc.setViewOffset(w, h, 0, Z.baseOff, w, h); pc.updateProjectionMatrix();
        S.turn = 0; shell.root.rotation.y = 0; return { w, h };
      }
      shell.root.rotation.y = turn ? Math.PI / 2 : 0; shell.root.position.set(0, 0, 0); shell.root.updateMatrixWorld(true);
      const needW = turn ? SHELL.D * 2 + 0.6 : SHELL.W + 0.5, needH = turn ? SHELL.W + 0.5 : SHELL.D * 2 + 0.6; const aspect = w / h; const halfH = Math.max(needH / 2, needW / 2 / aspect), halfW = halfH * aspect;
      // centre on the open shell: base + lid span z in [-1.5 D, +0.5 D] (centre z = -D/2); turned a quarter about y (x' = z, z' = -x) the lid lands at -x: screen left, keys right
      const ctr = turn ? new THREE.Vector3(-SHELL.D / 2, 0, 0) : new THREE.Vector3(0, 0, -SHELL.D / 2);
      const oc = cam as THREE.OrthographicCamera; oc.left = -halfW; oc.right = halfW; oc.top = halfH; oc.bottom = -halfH; oc.position.set(ctr.x, 20, ctr.z); oc.lookAt(ctr.x, 0, ctr.z); oc.updateProjectionMatrix(); oc.updateMatrixWorld(true); S.laid = 0;
      return { w, h };
    };
    const toPx = (v: THREE.Vector3, w: number, h: number) => { const q = v.clone().project(cam); return { x: (q.x * 0.5 + 0.5) * w, y: (-q.y * 0.5 + 0.5) * h }; };
    let size = fit(); const ro = new ResizeObserver(() => { size = fit(); S.laid = 0; }); ro.observe(el);
    const layoutNow = () => {
      const c = shell.screenCorners().map((v) => toPx(v, size.w, size.h)); const x0 = Math.min(...c.map((q) => q.x)), x1 = Math.max(...c.map((q) => q.x)), y0 = Math.min(...c.map((q) => q.y)), y1 = Math.max(...c.map((q) => q.y));
      const rpx = (k: KeyPos) => { const a = toPx(k.p, size.w, size.h), b = toPx(k.p.clone().add(new THREE.Vector3(k.r, 0, 0)), size.w, size.h); return Math.hypot(a.x - b.x, a.y - b.y); };
      const keys = shell.keys().map((k: KeyPos) => { const q = toPx(k.p, size.w, size.h); return { id: k.id, x: q.x, y: q.y, s: Math.max(44, rpx(k) * 1.8) }; });
      if (front && S.t >= 1 && Z.cur === 1 && !Z.ready) { // measure once, at normal size: where to zoom about and how far (screen <= the width, screen + keys inside the free band between the title and the close button)
        const xs = [x0, x1, ...keys.map((k) => k.x - k.s * 0.3), ...keys.map((k) => k.x + k.s * 0.3)], ys = [y0, y1, ...keys.map((k) => k.y - k.s * 0.3), ...keys.map((k) => k.y + k.s * 0.3)]; const bx0 = Math.min(...xs), bx1 = Math.max(...xs), by0 = Math.min(...ys), by1 = Math.max(...ys);
        Z.px = (bx0 + bx1) / 2; Z.py = (by0 + by1) / 2; Z.max = Math.max(1, Math.min((size.w - 8) / (bx1 - bx0), (size.h - 150) / (by1 - by0), (size.w - 8) / (x1 - x0), 3.2)); Z.ready = true;
      }
      setLayout({ screen: { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }, keys, turn: S.turn });
    };
    const rnd = () => { S.seed = (S.seed * 16807) % 2147483647; return S.seed / 2147483647; };
    // the placeholder game: a little pink jelly whale collects pearls that rise; arrows / D-pad move it (the harness contract: left right up down action)
    const drawGame = (dt: number) => {
      if (docsRef.current) { if (docPlayRef.current && frameRef.current?.contentWindow) { const m = nextInputMessage(S.sent, inputRef.current); if (m) { S.sent = m.key; frameRef.current.contentWindow.postMessage(m.msg, '*'); } } return; }
      const cvs = gameCv.current; if (!cvs || S.t < 1) return; const ctx = cvs.getContext('2d'); if (!ctx) return; const W = cvs.width, H = cvs.height; const I = inputRef.current; const rn = runnerRef.current;
      if (rn) { // a real game: the console is open (S.t >= 1), so it runs; a closed console simply stops calling this = pause
        const P = pointerRef.current, q = rn.toLogical(P.x, P.y, W, H); const ctl: Ctl = auto && rn.phase === 'play' ? botCtl(rn.game) : { ...emptyCtl(), left: I.left, right: I.right, up: I.up, down: I.down, a: I.action, b: I.b, pointer: { x: q.x, y: q.y, down: P.down, pressed: P.pressed, released: P.released } };
        if (auto && rn.phase !== 'play') ctl.hit.a = true; if (I.tapped) ctl.hit.a = true; rn.update(dt, ctl); if (rn.phase === 'play') firePlay(); P.pressed = false; P.released = false; S.score = rn.game.score(); rn.draw(ctx, W, H); for (const k of rn.sounds()) playGameSound(k); return;
      }
      S.px = Math.max(0.06, Math.min(0.94, S.px + ((I.right ? 1 : 0) - (I.left ? 1 : 0)) * dt * (I.action || I.b ? 0.9 : 0.5))); S.py = Math.max(0.1, Math.min(0.9, S.py + ((I.down ? 1 : 0) - (I.up ? 1 : 0)) * dt * 0.5));
      if (rnd() < dt * 2.2) S.pearls.push({ x: 0.08 + rnd() * 0.84, y: 1.05, v: 0.12 + rnd() * 0.12 });
      for (const q of S.pearls) q.y -= q.v * dt; S.pearls = S.pearls.filter((q) => { if (Math.hypot((q.x - S.px) * W, (q.y - S.py) * H) < W * 0.08) { S.score++; return false; } return q.y > -0.05; });
      const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#9fdcd6'); g.addColorStop(1, '#7f95d6'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#ffffff'; for (const q of S.pearls) { ctx.globalAlpha = 0.95; ctx.beginPath(); ctx.arc(q.x * W, q.y * H, W * 0.028, 0, Math.PI * 2); ctx.fill(); } ctx.globalAlpha = 1;
      const px = S.px * W, py = S.py * H, r = W * 0.075; ctx.fillStyle = '#f4a3bd'; ctx.beginPath(); ctx.ellipse(px, py, r * 1.25, r, 0, 0, Math.PI * 2); ctx.fill(); ctx.beginPath(); ctx.moveTo(px - r * 1.1, py); ctx.lineTo(px - r * 1.9, py - r * 0.5); ctx.lineTo(px - r * 1.9, py + r * 0.5); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#3a3340'; ctx.beginPath(); ctx.arc(px + r * 0.55, py - r * 0.15, r * 0.16, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#f7f2e8'; ctx.font = `bold ${Math.round(W * 0.07)}px system-ui`; ctx.textAlign = 'right'; ctx.fillText(String(S.score), W - 10, W * 0.09);
    };
    const tick = (dt: number) => {
      S.time += dt; const before = S.t; S.t = stepOpen(S.t, S.opening, dt, !!p.reduced); shell.setOpen(S.t);
      if (front && Z.ready) { Z.want = S.opening && S.t >= 1 && (runnerRef.current || docsRef.current) ? Z.max : 1; const z0 = Z.cur; Z.cur += (Z.want - Z.cur) * (p.reduced ? 1 : 1 - Math.exp(-dt * 7)); if (Math.abs(Z.want - Z.cur) < 0.004) Z.cur = Z.want; if (Z.cur !== z0) { const pc = cam as THREE.PerspectiveCamera; pc.zoom = Z.cur; pc.setViewOffset(size.w, size.h, Z.cur * (Z.px - size.w / 2), Z.baseOff + Z.cur * (Z.py - size.h / 2), size.w, size.h); pc.updateProjectionMatrix(); pc.updateMatrixWorld(true); S.laid = 0; } }
      if (S.t !== before || !S.laid) { layoutNow(); S.laid = 1; }
      if (S.t >= 1 && phaseRef.current === 'opening') { phaseRef.current = 'open'; setPhase('open'); }
      if (S.t <= 0 && !S.opening) { disposed = true; p.onClose(); return; }
      drawGame(dt); inputRef.current.tapped = false; renderer.render(scene, cam);
    };
    const phaseRef = { current: 'opening' as 'opening' | 'open' | 'closing' };
    let prev = performance.now(); const loop = (now: number) => { raf = requestAnimationFrame(loop); const dt = Math.min(0.05, Math.max(0, (now - prev) / 1000)); prev = now; tick(dt); };
    if (!p.manual) raf = requestAnimationFrame(loop); else tick(1 / 60);
    closeRef.current = () => { S.opening = false; phaseRef.current = 'closing'; setPhase('closing'); if (p.manual) return; };
    const onKey = (e: KeyboardEvent, down: boolean) => { const k = KEY_OF_CODE[e.code]; if (k) { press(inputRef.current, k, down); e.preventDefault(); } if (down && e.code === 'Escape') closeRef.current(); };
    const kd = (e: KeyboardEvent) => onKey(e, true), ku = (e: KeyboardEvent) => onKey(e, false); window.addEventListener('keydown', kd); window.addEventListener('keyup', ku);
    const w = window as unknown as { __neptuneShell?: ShellApi };
    w.__neptuneShell = { step(sec, hz = 60) { const n = Math.max(1, Math.round(sec * hz)); for (let i = 0; i < n && !disposed; i++) tick(1 / hz); }, state: () => ({ zoom: Z.cur, zoomMax: Z.max, t: S.t, opening: S.opening, turn: S.turn, score: S.score, game: runnerRef.current ? { genre: runnerRef.current.game.genre, phase: runnerRef.current.phase, t: runnerRef.current.t, best: runnerRef.current.best } : null, input: { ...inputRef.current }, tris: shell.tris(), openSec: OPEN_SEC }), press: (k, d) => press(inputRef.current, k, d), auto: (v) => { auto = v; }, fast: (sec) => { const rn = runnerRef.current; if (!rn) return; for (let i = 0; i < sec * 20; i++) { const ctl = emptyCtl(); if (rn.phase === 'play') Object.assign(ctl, botCtl(rn.game)); else if (i < 10) ctl.hit.a = true; rn.update(0.05, ctl); rn.sounds(); } const a0 = auto; auto = false; tick(1 / 60); auto = a0; },  close: () => closeRef.current() };
    cleanup = () => { cancelAnimationFrame(raf); ro.disconnect(); window.removeEventListener('keydown', kd); window.removeEventListener('keyup', ku); shell.dispose(); renderer.dispose(); cv.remove(); delete w.__neptuneShell; };
    };
    void boot();
    return () => { disposed = true; cleanup(); renderer.dispose(); renderer.domElement.remove(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const dbg = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('shelldbg') === '1'; // QA: outlines of the game canvas and the touch areas
  const g = genreOf(p.game.genre);
  const hold = (id: string, down: boolean) => { const k = id.startsWith('pad') ? 'a' : (id as KeyId); press(inputRef.current, k, down); };
  return (
    <div ref={host} data-testid="shell" data-phase={phase} style={{ position: 'absolute', inset: 0, zIndex: 5, background: 'linear-gradient(rgba(190,225,240,0.18), rgba(190,225,240,0.18)), url(/neptune/water.webp) center 55% / cover #8fc3dc', touchAction: 'none', fontFamily: '"Hiragino Maru Gothic ProN","Yu Gothic",system-ui,sans-serif' }}>
      {docs && layout && phase !== 'closing' && layout.screen.w > 0 && (
        <div data-testid="shell-doc" style={{ position: 'absolute', left: layout.screen.x, top: layout.screen.y, width: layout.screen.w, height: layout.screen.h, borderRadius: '13% / 26%', overflow: 'hidden', opacity: phase === 'open' ? 1 : 0, transition: p.manual ? 'none' : 'opacity .25s', background: '#9fdcd6' }}>
          <iframe key={docPlay ? 'play' : 'demo'} ref={frameRef} title={p.game.title} srcDoc={docPlay ? docs.play : docs.demo} sandbox="allow-scripts" referrerPolicy="no-referrer" allow="" tabIndex={-1} style={{ border: 0, width: 720, height: Math.round(720 * layout.screen.h / layout.screen.w), display: 'block', transformOrigin: '0 0', transform: `scale(${layout.screen.w / 720})`, pointerEvents: docPlay ? 'auto' : 'none' }} />
          {!docPlay && !p.show && (
            <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4, background: 'rgba(244,252,253,0.55)', color: '#3f6f86', textAlign: 'center', padding: '0 8%' }}>
              <div style={{ fontWeight: 800, fontSize: Math.max(14, layout.screen.w * 0.06) }}>{p.game.title}</div>
              <div style={{ fontWeight: 700, fontSize: Math.max(12, layout.screen.w * 0.036) }}>{p.game.author.displayName}さんの ゲーム</div>
              <button data-ui data-testid="shell-play" onClick={() => { setDocPlay(true); firePlay(); }} style={{ marginTop: 4, minHeight: 44, minWidth: 120, border: 'none', borderRadius: 999, background: '#f4a3bd', color: '#fff', fontWeight: 800, fontSize: Math.max(14, layout.screen.w * 0.05) }}>あそぶ</button>
            </div>
          )}
        </div>
      )}
      {!docs && layout && phase !== 'closing' && layout.screen.w > 0 && (
        <canvas ref={gameCv} data-testid="shell-screen" width={Math.max(2, Math.round(layout.screen.w))} height={Math.max(2, Math.round(layout.screen.h))} style={{ position: 'absolute', left: layout.screen.x, top: layout.screen.y, width: layout.screen.w, height: layout.screen.h, borderRadius: '13% / 26%', opacity: phase === 'open' ? 1 : 0, transition: p.manual ? 'none' : 'opacity .25s', outline: dbg ? '2px solid #ff3ea5' : 'none' }}
          onPointerDown={(e) => { try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* no capture for this pointer */ } const r = e.currentTarget.getBoundingClientRect(), P = pointerRef.current; P.x = (e.clientX - r.left) * (e.currentTarget.width / r.width); P.y = (e.clientY - r.top) * (e.currentTarget.height / r.height); P.down = true; P.pressed = true; if (!runnerRef.current) press(inputRef.current, 'a', true); }}
          onPointerMove={(e) => { const r = e.currentTarget.getBoundingClientRect(), P = pointerRef.current; if (P.down) { P.x = (e.clientX - r.left) * (e.currentTarget.width / r.width); P.y = (e.clientY - r.top) * (e.currentTarget.height / r.height); } }}
          onPointerUp={() => { const P = pointerRef.current; P.down = false; P.released = true; if (!runnerRef.current) press(inputRef.current, 'a', false); }} onPointerCancel={() => { const P = pointerRef.current; P.down = false; P.released = true; }} />
      )}
      {layout && phase === 'open' && layout.keys.map((k) => (
        <button key={k.id} data-ui data-testid={`key-${k.id}`} aria-label={k.id} onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); hold(k.id, true); }} onPointerUp={() => hold(k.id, false)} onPointerCancel={() => hold(k.id, false)}
          style={{ position: 'absolute', left: k.x - k.s / 2, top: k.y - k.s / 2, width: k.s, height: k.s, borderRadius: '50%', border: 'none', background: dbg ? 'rgba(255,62,165,0.25)' : 'transparent', touchAction: 'none' }} />
      ))}
      <div style={{ position: 'absolute', left: 0, right: 0, top: 'max(10px, env(safe-area-inset-top))', display: 'flex', justifyContent: 'center', gap: 10, pointerEvents: 'none' }}>
        <div style={{ background: 'rgba(244,252,253,0.92)', color: '#3f6f86', borderRadius: 999, padding: '4px 14px', fontWeight: 700, fontSize: 14 }}>{p.game.title}・{g?.word}</div>
      </div>
      {!p.show && (<div style={{ position: 'absolute', left: 0, right: 0, bottom: 'max(14px, env(safe-area-inset-bottom))', display: 'flex', justifyContent: 'center', gap: 10 }}>
        <button data-ui data-testid="shell-close" onClick={() => closeRef.current()} style={{ border: '2px solid #bfe3ea', background: 'rgba(244,252,253,0.95)', color: '#3f6f86', borderRadius: 999, fontWeight: 700, fontSize: 16, padding: '8px 22px' }}>{T.close}</button>
      </div>)}
    </div>
  );
}
