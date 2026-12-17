'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { CATEGORIES, loadPushed, pushCategory, savePushed, unpushCategory, MAX_PUSHED, type PushedTree } from '@/lib/trip3d/categoryTrees';
import { CZ, dashTo, edgeR, gate, pathPoints, startMeadow, type MeadowInput } from '@/lib/meadow/world';
import { MeadowCanvas, type MeadowView } from './MeadowCanvas';

/**
 * /lab/trip-jupiter?world=meadow — the Jupiter meadow (client 2026-12-17; design/spec/meadow-look.md): a small bounded meadow island in
 * Jupiter's sky, a cute simple toon look, a fixed camera. Hold = move toward the finger; tap a friend = fly to it and Bati keeps it;
 * tap a category tree = its panel (推す); the path leads to the one gate (the way out).
 * Lab switches: ?pushed=ramen,kpop ?member=p2 ?pitch=40 ?dist=24 ?debug=1
 */
const INK = '#6b4a2e';
const PAPER = '#fff6de';
const token: React.CSSProperties = { background: PAPER, color: INK, border: `2px solid ${INK}33`, borderRadius: 999, boxShadow: '0 2px 0 #d9c49a', fontWeight: 700, fontSize: 13, padding: '6px 12px', lineHeight: 1 };

function labPushed(): PushedTree[] {
  const q = new URLSearchParams(window.location.search).get('pushed');
  if (q) return q.split(',').filter((id) => CATEGORIES.some((c) => c.id === id)).slice(0, MAX_PUSHED).map((categoryId, i) => ({ categoryId, pushedAt: i }));
  const p = loadPushed();
  return p.length ? p : ['ramen', 'kpop', 'game', 'illust', 'music'].map((categoryId, i) => ({ categoryId, pushedAt: i }));
}

export function MeadowLab() {
  const q = useMemo(() => new URLSearchParams(window.location.search), []);
  const [pushed, setPushed] = useState<PushedTree[]>(() => labPushed());
  const [run, setRun] = useState(0);
  const st = useMemo(() => startMeadow(pushed), [run]); // eslint-disable-line react-hooks/exhaustive-deps
  const inp = useRef<MeadowInput>({ hold: false, dx: 0, dz: 0, amt: 0 });
  const view = useRef<MeadowView | null>(null);
  const [hud, setHud] = useState({ n: 0, atGate: false, stats: '' });
  const [panel, setPanel] = useState<number | null>(null);
  const [toast, setToast] = useState('');
  const debug = q.get('debug') === '1';
  const map = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const id = window.setInterval(() => {
      const s = view.current?.stats();
      setHud({ n: st.collected.length, atGate: st.atGate, stats: s ? `${Math.round(s.fps)}fps ${s.calls}calls ${(s.tris / 1000).toFixed(1)}k` : '' });
      // the little round map
      const c = map.current;
      if (!c) return;
      const g = c.getContext('2d')!;
      const W = c.width, k = W / 2 / 40;
      const oy = -CZ * k;
      g.clearRect(0, 0, W, W);
      g.save();
      g.beginPath();
      g.arc(W / 2, W / 2, W / 2 - 2, 0, Math.PI * 2);
      g.clip();
      g.fillStyle = '#cfe0f5';
      g.fillRect(0, 0, W, W);
      g.beginPath();
      for (let i = 0; i <= 64; i++) {
        const a = (i / 64) * Math.PI * 2, r = edgeR(a) * k;
        g.lineTo(W / 2 + Math.cos(a) * r, W / 2 + Math.sin(a) * r);
      }
      g.fillStyle = '#8fd06e';
      g.fill();
      g.strokeStyle = '#efd596';
      g.lineWidth = 3;
      g.beginPath();
      for (const [x, z] of pathPoints()) g.lineTo(W / 2 + x * k, W / 2 + oy + z * k);
      g.stroke();
      for (const t of st.trees) {
        g.fillStyle = t.kind === 'home' ? '#3f8f45' : t.cat >= 0 ? CATEGORIES[t.cat].crown[1] : '#5aa854';
        g.beginPath();
        g.arc(W / 2 + t.x * k, W / 2 + oy + t.z * k, t.kind === 'home' ? 4.5 : 2.4, 0, Math.PI * 2);
        g.fill();
      }
      const gt = gate();
      g.fillStyle = '#b77a45';
      g.fillRect(W / 2 + gt.x * k - 3, W / 2 + oy + gt.z * k - 3, 6, 6);
      g.fillStyle = '#e8584a';
      g.beginPath();
      g.arc(W / 2 + st.x * k, W / 2 + oy + st.z * k, 3.6, 0, Math.PI * 2);
      g.fill();
      g.restore();
      g.strokeStyle = `${INK}88`;
      g.lineWidth = 2;
      g.beginPath();
      g.arc(W / 2, W / 2, W / 2 - 2, 0, Math.PI * 2);
      g.stroke();
    }, 250);
    return () => window.clearInterval(id);
  }, [st]);

  // touch: hold = move toward the finger (screen direction = world direction: the camera never turns); a short tap = pick
  const down = useRef<{ x: number; y: number; t: number; id: number } | null>(null);
  const steer = (x: number, y: number) => {
    const a = view.current?.anchor() ?? { x: window.innerWidth / 2, y: window.innerHeight * 0.62 };
    const dx = x - a.x, dy = y - a.y, l = Math.hypot(dx, dy);
    if (l < 14) return void (inp.current = { hold: true, dx: 0, dz: 0, amt: 0 });
    inp.current = { hold: true, dx: dx / l, dz: dy / l, amt: Math.min(1, l / 110) };
  };
  const onDown = (e: React.PointerEvent) => {
    down.current = { x: e.clientX, y: e.clientY, t: performance.now(), id: e.pointerId };
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
  };
  const onMove = (e: React.PointerEvent) => {
    const d = down.current;
    if (!d || d.id !== e.pointerId) return;
    if (performance.now() - d.t > 140 || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 12) steer(e.clientX, e.clientY);
  };
  const onUp = (e: React.PointerEvent) => {
    const d = down.current;
    down.current = null;
    inp.current = { hold: false, dx: 0, dz: 0, amt: 0 };
    if (!d) return;
    if (performance.now() - d.t < 260 && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 12) {
      const p = view.current?.pick(e.clientX, e.clientY);
      if (p?.kind === 'friend') dashTo(st, p.id);
      else if (p?.kind === 'tree') setPanel(p.uid);
      else if (p?.kind === 'home') flash('マイツリー：なかに入れるよ（試作）');
    }
  };
  useEffect(() => {
    // hold without moving the finger still moves (toward where it rests)
    const id = window.setInterval(() => {
      const d = down.current;
      if (d && performance.now() - d.t > 140 && !inp.current.hold) steer(d.x, d.y);
    }, 60);
    return () => window.clearInterval(id);
  }, []);
  const flash = (s: string) => {
    setToast(s);
    window.setTimeout(() => setToast(''), 2000);
  };
  const tree = panel != null ? st.trees.find((t) => t.uid === panel) : null;
  const cat = tree && tree.cat >= 0 ? CATEGORIES[tree.cat] : null;
  const isPushed = !!cat && pushed.some((p) => p.categoryId === cat.id);
  const toggle = () => {
    if (!cat) return;
    const list = pushed.slice();
    if (isPushed) unpushCategory(list, cat.id);
    else if (!pushCategory(list, cat.id).ok) return flash('推せるのは8本までだよ');
    savePushed(list);
    setPushed(list);
    setPanel(null);
    setRun((r) => r + 1);
  };

  return (
    <div style={{ position: 'fixed', inset: 0, overflow: 'hidden', background: '#b8c6f2', touchAction: 'none', userSelect: 'none', fontFamily: '"M PLUS Rounded 1c", "Hiragino Maru Gothic ProN", system-ui, sans-serif' }} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
      <MeadowCanvas key={run} st={st} inp={inp} selfMini={2} member={q.get('member') ?? 'p2'} onView={(v) => (view.current = v)} />
      <div style={{ position: 'absolute', top: 'max(12px, env(safe-area-inset-top))', left: 12, display: 'flex', gap: 8, alignItems: 'center', pointerEvents: 'none' }}>
        <div style={{ ...token, display: 'flex', alignItems: 'center', gap: 6 }}>
          <span style={{ width: 16, height: 16, borderRadius: 99, background: 'radial-gradient(circle at 35% 35%, #fde3ec, #f3b8cc)', border: `1.5px solid ${INK}66` }} />
          {hud.n}
        </div>
        {debug && <div style={{ ...token, fontSize: 10, fontWeight: 500 }}>{hud.stats}</div>}
      </div>
      <canvas ref={map} width={124} height={124} style={{ position: 'absolute', top: 'max(10px, env(safe-area-inset-top))', right: 10, width: 62, height: 62, pointerEvents: 'none' }} />
      <button onPointerDown={(e) => e.stopPropagation()} onClick={() => flash('おうちにもどるよ（試作）')} style={{ ...token, position: 'absolute', top: 'calc(max(10px, env(safe-area-inset-top)) + 70px)', right: 12, fontSize: 12 }}>
        もどる
      </button>
      {hud.atGate && (
        <button onPointerDown={(e) => e.stopPropagation()} onClick={() => flash('外の世界へ（準備中）')} style={{ ...token, position: 'absolute', bottom: 'calc(max(18px, env(safe-area-inset-bottom)) + 40px)', left: '50%', transform: 'translateX(-50%)', fontSize: 15, padding: '10px 18px' }}>
          そとへ出る
        </button>
      )}
      {tree && cat && (
        <div onPointerDown={(e) => e.stopPropagation()} style={{ position: 'absolute', left: 16, right: 16, bottom: 'calc(max(16px, env(safe-area-inset-bottom)) + 8px)', background: PAPER, color: INK, borderRadius: 18, border: `2px solid ${INK}33`, boxShadow: '0 3px 0 #d9c49a', padding: '12px 14px', display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{ width: 28, height: 28, borderRadius: 99, background: cat.crown[1], border: `2px solid ${INK}44` }} />
          <div style={{ flex: 1, fontWeight: 800, fontSize: 16 }}>{cat.name}の木</div>
          <button onClick={toggle} style={{ ...token, background: isPushed ? PAPER : '#f4a98a', fontSize: 14 }}>{isPushed ? '推すをやめる' : '推す'}</button>
          <button onClick={() => setPanel(null)} style={{ ...token, fontSize: 14 }}>とじる</button>
        </div>
      )}
      {toast && <div style={{ ...token, position: 'absolute', top: '42%', left: '50%', transform: 'translateX(-50%)', fontSize: 13, whiteSpace: 'nowrap' }}>{toast}</div>}
    </div>
  );
}
