'use client';
// /lab/chatstage/waza — preview of the わざ scripts: pick one, scrub it, pick the avatar (cat / dog / human) and a test style. The scene is the product's SPEAKING shot (the camera turned to the front of
// you), so what you see is what the sender sees. All scripted; no network, no sound unless the tap-to-unlock button is used. ?bar=0 hides the panel (for pictures); window.__waza drives it from tests.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Stage3d } from '@/lib/chatstage/stage3d';
import { stageBox, stagePlan } from '@/lib/chatstage/layout';
import { WAZA_LIST, wazaOf } from '@/lib/chatstage/waza/library';
import { sampleWaza, sfxBetween } from '@/lib/chatstage/waza/sample';
import { NORMAL, STYLE_BY_ID, TEST_STYLE_IDS } from '@/lib/chatstage/waza/style';
import { validateWaza } from '@/lib/chatstage/waza/validate';
import { StageSound } from '@/lib/chatstage/audio';
import type { AvatarSpec } from '@/lib/chat3d/avatar';
import { C, FONT } from './MoonWindow';

const SPECS: Record<string, AvatarSpec> = { cat: { kind: 'cat', color: 'sakura' }, dog: { kind: 'dog', color: 'wakaba' }, human: { kind: 'human', color: 'ruri', skin: 3, hair: { id: 'short', c: 2 } } };
const PARTNER: AvatarSpec = { kind: 'cat', color: 'sakura' };
const KIND_JA: Record<string, string> = { cat: 'ねこ', dog: 'いぬ', human: 'ひと' };

export function WazaLab() {
  const hostRef = useRef<HTMLDivElement>(null); const rootRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 390, h: 844 }); const [q, setQ] = useState<URLSearchParams | null>(null);
  const [kind, setKind] = useState('cat'); const [id, setId] = useState('jump-dogeza'); const [style, setStyle] = useState('futsuu'); const [t, setT] = useState(0); const [playing, setPlaying] = useState(true); const [loop, setLoop] = useState(true); const [ready, setReady] = useState(false); const [reduced, setReduced] = useState(false); const [snd, setSnd] = useState(false);
  const s = useRef({ stage: null as Stage3d | null, t: 0, playing: true, loop: true, id: 'jump-dogeza', style: 'futsuu', reduced: false, last: 0, raf: 0, snd: null as StageSound | null, lastT: -1, hold: 0.6 });
  useEffect(() => { const p = new URLSearchParams(window.location.search); setQ(p); if (p.get('id')) { setId(p.get('id')!); } if (p.get('kind')) setKind(p.get('kind')!); if (p.get('style')) setStyle(p.get('style')!); if (p.get('play') === '0') setPlaying(false); if (p.get('reduced') === '1') setReduced(true); }, []);
  s.current.playing = playing; s.current.loop = loop; s.current.id = id; s.current.style = style; s.current.reduced = reduced;
  useEffect(() => { const el = rootRef.current!; const on = () => setSize({ w: el.clientWidth, h: el.clientHeight }); on(); const ro = new ResizeObserver(on); ro.observe(el); return () => ro.disconnect(); }, []);
  const box = useMemo(() => stageBox({ w: size.w, h: size.h, safeTop: 0, safeBottom: 0 }, -16, 44), [size.w, size.h]);
  const plan = useMemo(() => stagePlan(box, 1), [box]);
  useEffect(() => {
    if (!q || size.w < 10 || !hostRef.current) return; let dead = false; const st = s.current; const host = hostRef.current; setReady(false);
    const stage = new Stage3d({ w: size.w, h: box.height, dpr: Math.min(2, window.devicePixelRatio || 1) }); host.innerHTML = ''; host.appendChild(stage.canvas); st.stage = stage;
    void stage.setCast([PARTNER], SPECS[kind]).then(() => { if (dead) return; stage.setPlan(plan); stage.setTurn(1); setReady(true); });
    return () => { dead = true; cancelAnimationFrame(st.raf); stage.dispose(); st.stage = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q, size.w, box.height, kind]);
  useEffect(() => { const stage = s.current.stage; if (stage && ready) { stage.setPlan(plan); stage.setTurn(1); } }, [plan, ready]);
  useEffect(() => {
    if (!ready) return; const st = s.current; const stage = st.stage!; const t0 = performance.now(); st.last = 0;
    const frame = () => {
      st.raf = requestAnimationFrame(frame); const now = (performance.now() - t0) / 1000; const dt = Math.min(0.1, now - st.last); st.last = now;
      const w = wazaOf(st.id)!; if (st.playing) { st.t += dt; if (st.t > w.dur + st.hold) { st.t = st.loop ? 0 : w.dur; if (!st.loop) { st.playing = false; setPlaying(false); } } setT(st.t); }
      const f = sampleWaza(w, st.t, { reduced: st.reduced }); const me = stage.self!; me.extra = f.pose; me.forced = f.mouth; me.level = 0; stage.partners.forEach((a) => { a.extra = null; a.avatar.root.visible = false; a.shadow.visible = false; });
      stage.setStyle('self', STYLE_BY_ID[st.style]?.params ?? NORMAL); stage.reduced = st.reduced; stage.setMarks(f.marks.map((m) => ({ who: 'self' as const, kind: m.kind, k: m.k, i: m.i, side: m.side, size: m.size }))); stage.setHint({ ...f.cam, who: 'self' });
      if (st.playing && st.snd && st.lastT >= 0 && st.t > st.lastT) for (const c of sfxBetween(w, st.lastT, st.t)) st.snd.sfx(c.id, c.vol); st.lastT = st.t;
      stage.setTurn(1); stage.frame(now, dt);
    };
    st.raf = requestAnimationFrame(frame);
    (window as unknown as { __waza?: unknown }).__waza = {
      ready: true,
      /** pause at time `t` of わざ `id` on avatar `kind` (changing kind reloads the cast: await ready again) with a style */
      seek: (wid: string, tt: number, sty = 'futsuu') => { st.id = wid; st.style = sty; st.t = tt; st.playing = false; st.lastT = tt; setId(wid); setStyle(sty); setPlaying(false); setT(tt); },
      state: () => ({ id: st.id, t: st.t, style: st.style, hint: stage.hint, y: stage.self?.extra?.y ?? 0 }),
      head: () => (stage.self ? stage.project(stage.self, 0.95) : null), feet: () => (stage.self ? stage.project(stage.self, 0) : null), box: () => ({ top: box.top, height: box.height, convBottom: box.convBottom }),
      info: () => stage.info(),
    };
    return () => cancelAnimationFrame(st.raf);
  }, [ready, box.top, box.height, box.convBottom]);
  useEffect(() => () => { s.current.snd?.dispose(); }, []);
  const w = wazaOf(id)!; const issues = useMemo(() => validateWaza(w), [w]); const bar = q?.get('bar') !== '0'; const styleIds = q?.get('styles') === 'none' ? ['futsuu'] : TEST_STYLE_IDS;
  const chip = (on: boolean) => ({ minHeight: 36, padding: '0 11px', borderRadius: 12, border: `1px solid ${on ? C.cream : '#8d84b3'}`, background: on ? '#fff4d8' : 'transparent', color: on ? '#1d1633' : '#c9bff0', fontSize: 13, fontWeight: 700, fontFamily: FONT, whiteSpace: 'nowrap' as const, flex: 'none' as const });
  return (
    <div ref={rootRef} style={{ position: 'fixed', inset: 0, background: '#241c4a', overflow: 'hidden', fontFamily: FONT, color: C.cream, userSelect: 'none' }}>
      <div data-canvas ref={hostRef} style={{ position: 'absolute', left: 0, top: box.top, width: size.w, height: box.height }} />
      {bar && (
        <div data-waza-panel style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: box.ui.h + 40, padding: '8px 8px 10px', background: 'rgba(20,15,45,.94)', display: 'flex', flexDirection: 'column', gap: 6, overflow: 'hidden' }}>
          <div style={{ display: 'flex', gap: 6, overflowX: 'auto' }}>{WAZA_LIST.map((x) => <button key={x.id} data-waza={x.id} style={chip(x.id === id)} onClick={() => { setId(x.id); s.current.t = 0; setT(0); setPlaying(true); }}>{x.ja}</button>)}</div>
          <div style={{ display: 'flex', gap: 6, overflowX: 'auto' }}>{styleIds.map((x) => <button key={x} data-style={x} style={chip(x === style)} onClick={() => setStyle(x)}>{STYLE_BY_ID[x].ja}</button>)}</div>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            {Object.keys(SPECS).map((k) => <button key={k} data-kind={k} style={chip(k === kind)} onClick={() => setKind(k)}>{KIND_JA[k]}</button>)}
            <button style={chip(false)} onClick={() => setPlaying((v) => !v)}>{playing ? 'とめる' : 'うごかす'}</button>
            <button style={chip(loop)} onClick={() => setLoop((v) => !v)}>くりかえし</button>
            <button style={chip(reduced)} onClick={() => setReduced((v) => !v)}>ひかえめ</button>
            <button style={chip(snd)} onClick={() => { if (!s.current.snd) s.current.snd = new StageSound(); s.current.snd.unlock(); s.current.snd.muted = snd; setSnd((v) => !v); }}>おと</button>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <input data-scrub type="range" min={0} max={Math.round(w.dur * 100)} value={Math.round(Math.min(t, w.dur) * 100)} onChange={(e) => { s.current.t = Number(e.target.value) / 100; s.current.playing = false; s.current.lastT = s.current.t; setPlaying(false); setT(s.current.t); }} style={{ flex: 1, minHeight: 44 }} aria-label="じかん" />
            <span style={{ fontSize: 13, width: 78, textAlign: 'right' }}>{Math.min(t, w.dur).toFixed(2)} / {w.dur.toFixed(1)}</span>
          </div>
          <div style={{ fontSize: 12, color: issues.length ? C.rose : C.lav }}>{issues.length ? `NG ${issues[0].gate}: ${issues[0].msg}` : `OK  ${w.ja}  ${w.dur}びょう  ${w.loop ? 'くりかえせる' : ''}${w.finish ? ' おわりにも' : ''}`}</div>
        </div>
      )}
    </div>
  );
}
