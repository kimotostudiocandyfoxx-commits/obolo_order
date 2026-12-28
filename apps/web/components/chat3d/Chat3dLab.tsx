'use client';
// /lab/chat3d?scenario=list|room|close&kind=dog|cat&det=1  — chat in 3D, feasibility spike (design/spec/moon-core/CHAT-3D.md).
//  list  : 20 messages; every avatar is a cached bitmap rendered ONCE by the one shared WebGL context (memory + Cache API tiers)
//  room  : 4 live avatars (2 speaking) in one canvas, one context, scissor viewports; mouth from the audio level, idle bounce, emotes
//  close : one close-up, manual mouth states / emotes / test tone
// Minimal controls on purpose. window.__chat3d exposes the metrics and test hooks for scripts/e2e/chat3d-measure.mjs. det=1: no rAF loop, the script calls __chat3d.step(t) (frame-stepped video).
import { useEffect, useRef, useState } from 'react';
import { SharedRenderer, gpuBytesPerSpecies, MOUTH_ATLAS_BYTES, type Tile } from '@/lib/chat3d/sharedRenderer';
import { loadAvatar, type Avatar, type AvatarSpec } from '@/lib/chat3d/avatar';
import { SnapshotCache, snapKey } from '@/lib/chat3d/snapshotCache';
import { analyserLevel, envAt, makeTestVoice, planSyllables, type TestVoice } from '@/lib/chat3d/lipsync';
import { MOUTH_STATES, type MouthState } from '@/lib/chat3d/mouth';
import { EMOTES, type Emote } from '@/lib/chat3d/motion3d';

type Scenario = 'list' | 'room' | 'close';
const PROFILES: AvatarSpec[] = [
  { kind: 'dog', color: 'sakura' }, { kind: 'cat', color: 'ruri' }, { kind: 'rabbit', color: 'mint' }, { kind: 'dog', color: 'wakaba' }, { kind: 'koala', color: 'coral' }, { kind: 'cat', color: 'fuji' },
];
const LINES = ['おはよう！', '今日は何してた？', 'さっきの写真見た？', 'ふふ、いいね', 'えっ、本当に？', 'ちょっと考え中…', 'ありがとう！', 'じゃあ夜に電話しよう', 'OK、了解', 'また明日ね'];
const pct = (a: number[], p: number) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const avg = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
type Mem = { usedJSHeapSize: number };

export function Chat3dLab() {
  const host = useRef<HTMLDivElement>(null);
  const q = typeof window === 'undefined' ? new URLSearchParams() : new URLSearchParams(window.location.search);
  const [scenario, setScenario] = useState<Scenario>((['list', 'room', 'close'] as const).includes(q.get('scenario') as Scenario) ? (q.get('scenario') as Scenario) : 'list');
  const [info, setInfo] = useState('loading');

  useEffect(() => {
    const el = host.current!; el.innerHTML = '';
    const dpr = Math.min(3, window.devicePixelRatio || 1); const det = q.get('det') === '1'; const t0 = performance.now(); let dead = false;
    const W = el.clientWidth, H = el.clientHeight;
    // list: the shared canvas only needs the biggest snapshot (256 px); live scenarios: the visible canvas at <= 2x pixel ratio (the 3x phones would pay 2.25x the fill and memory for no visible gain on a 40-150 px avatar)
    const rdpr = scenario === 'list' ? 1 : Math.min(2, dpr); const sr = scenario === 'list' ? new SharedRenderer(256, 256) : new SharedRenderer(Math.round(W * rdpr), Math.round(H * rdpr)); const cache = new SnapshotCache(24 * 1024 * 1024, q.get('persist') !== '0');
    const pool = new Map<string, Avatar>(); const loaded = new Set<string>();
    const get = async (spec: AvatarSpec, key: string) => { let a = pool.get(key); if (!a) { a = await loadAvatar(spec, { phase: key.length }); sr.measureFill(a); pool.set(key, a); loaded.add(spec.kind); } return a; };
    const frameMs: number[] = [], renderMs: number[] = [], updMs: number[] = []; const metricsExtra: Record<string, unknown> = {}; let raf = 0; let ttfa = -1;
    let voice: { v: TestVoice; ctx: AudioContext } | null = null; const buf = new Float32Array(1024);
    const hud = document.createElement('div'); hud.style.cssText = `display:${q.get('hud') === '1' ? 'block' : 'none'};position:absolute;left:6px;bottom:6px;background:rgba(255,248,232,.8);padding:2px 4px;font:11px monospace;color:#4a3d27;z-index:5;pointer-events:none;white-space:pre`; el.appendChild(hud);
    const heap = () => ((performance as unknown as { memory?: Mem }).memory?.usedJSHeapSize ?? 0) / 1048576;
    const gpuMB = () => { let b = 0; for (const k of loaded) b += gpuBytesPerSpecies('animal'); b += MOUTH_ATLAS_BYTES; for (const a of pool.values()) b += a.boneBytes(); b += sr.canvas.width * sr.canvas.height * 4 * (1 + 1) * 4; /* colour + depth/stencil, 4x MSAA */ return b / 1048576; };
    const api: Record<string, unknown> = {
      scenario,
      metrics: () => ({ scenario, dpr, view: [W, H], frame: { n: frameMs.length, avg: avg(frameMs), p95: pct(frameMs, 0.95), max: Math.max(0, ...frameMs) }, render: { n: renderMs.length, avg: avg(renderMs), p95: pct(renderMs, 0.95) }, update: { n: updMs.length, avg: avg(updMs), p95: pct(updMs, 0.95) }, skin: { skinned: [...pool.values()].filter((a) => a.skinned).length, avatars: pool.size, boneBytes: [...pool.values()].reduce((x, a) => x + a.boneBytes(), 0) }, heapMB: heap(), gpuMB: gpuMB(), info: sr.info(), ttfaMs: ttfa, cache: { ...cache.s, hitRate: cache.hitRate() }, ctx: { lost: sr.lostCount, restored: sr.restoredCount }, ...metricsExtra }),
      resetFrames: () => { frameMs.length = 0; renderMs.length = 0; updMs.length = 0; },
      /** the test voice rendered offline as a 16-bit mono WAV (base64) for muxing into the evidence video: same plan / seed as the frame-stepped mouth */
      wav: async (sec: number) => { const sr0 = 22050, oc = new OfflineAudioContext(1, Math.round(sr0 * (sec + 0.1)), sr0); makeTestVoice(oc, sec + 0.1, { connectOut: true }).start(); const b = await oc.startRendering(); const d = b.getChannelData(0), n = d.length, out = new DataView(new ArrayBuffer(44 + n * 2)); const w = (o: number, t: string) => [...t].forEach((c, i) => out.setUint8(o + i, c.charCodeAt(0))); w(0, 'RIFF'); out.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt '); out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 1, true); out.setUint32(24, sr0, true); out.setUint32(28, sr0 * 2, true); out.setUint16(32, 2, true); out.setUint16(34, 16, true); w(36, 'data'); out.setUint32(40, n * 2, true); for (let i = 0; i < n; i++) out.setInt16(44 + i * 2, Math.max(-1, Math.min(1, d[i])) * 32767, true); let bin = ''; const u8 = new Uint8Array(out.buffer); for (let i = 0; i < u8.length; i += 8192) bin += String.fromCharCode(...u8.subarray(i, i + 8192)); return btoa(bin); },
      lose: (ms = 300) => sr.loseContextFor(ms), dropMem: () => cache.dropMemory(), clearAll: () => cache.clearAll(),
    };
    (window as unknown as { __chat3d: unknown }).__chat3d = api;
    sr.onRestore = () => { api.redraw && (api.redraw as () => void)(); };

    const startAudio = async (plan: [number, number, number][], connectOut = true) => { const C = window.AudioContext; const ctx = new C(); await ctx.resume().catch(() => undefined); const v = makeTestVoice(ctx, 30, { connectOut }); void plan; v.start(); voice = { v, ctx }; return voice; };

    if (scenario === 'list') {
      const px = Math.round(40 * dpr); const bg = '#fff8e8';
      const wrap = document.createElement('div'); wrap.style.cssText = 'position:absolute;inset:36px 0 0 0;overflow:auto;background:#f3ecd9'; el.appendChild(wrap);
      const rows = Array.from({ length: 20 }, (_, i) => ({ i, p: PROFILES[i % PROFILES.length], mine: i % 3 === 2, expr: (i % 5 === 0 ? 'smile' : i % 7 === 3 ? 'small' : 'closed') as MouthState, text: LINES[i % LINES.length] }));
      const coldMs: number[] = []; let seq = Promise.resolve();
      const keyOf = (r: (typeof rows)[0]) => snapKey({ kind: r.p.kind, color: r.p.color, expr: r.expr, preset: 'bust', px });
      const draw = (c: HTMLCanvasElement, bm: ImageBitmap) => { const g = c.getContext('2d')!; g.clearRect(0, 0, c.width, c.height); g.drawImage(bm, 0, 0, c.width, c.height); };
      const paintRow = async (r: (typeof rows)[0], c: HTMLCanvasElement) => {
        const key = keyOf(r); const hit = await cache.get(key); if (dead) return; if (hit) { draw(c, hit); if (ttfa < 0) ttfa = performance.now() - t0; return; }
        const a = await get(r.p, `${r.p.kind}|snap`); if (dead) return; const s0 = performance.now(); a.setColour(r.p.color); a.freeze(r.expr); const cv = sr.snapshot(a, 'bust', px, bg); const bm = await cache.put(key, cv); coldMs.push(performance.now() - s0); draw(c, bm); if (ttfa < 0) ttfa = performance.now() - t0;
      };
      const build = () => {
        wrap.innerHTML = ''; seq = Promise.resolve();
        for (const r of rows) {
          const row = document.createElement('div'); row.style.cssText = `display:flex;gap:6px;padding:4px 8px;flex-direction:${r.mine ? 'row-reverse' : 'row'};align-items:flex-end`;
          const c = document.createElement('canvas'); c.width = px; c.height = px; c.style.cssText = 'width:40px;height:40px;border-radius:50%;background:#fff8e8;flex:none'; row.appendChild(c);
          const b = document.createElement('div'); b.textContent = r.text; b.style.cssText = `padding:8px 10px;border-radius:14px;background:${r.mine ? '#cfe8c8' : '#fff'};font-size:14px;max-width:70%`; row.appendChild(b); wrap.appendChild(row);
          seq = seq.then(() => paintRow(r, c));
        }
        return seq;
      };
      api.remount = async () => { const s = performance.now(); await build(); return performance.now() - s; };
      api.redraw = () => { void build(); };
      api.rows = rows.length; api.uniqueKeys = new Set(rows.map(keyOf)).size;
      void build().then(() => { if (!dead) { metricsExtra.coldAvgMs = avg(coldMs); metricsExtra.coldN = coldMs.length; metricsExtra.uniqueKeys = new Set(rows.map(keyOf)).size; setInfo(`list: ${rows.length} rows, first avatar ${ttfa.toFixed(0)} ms`); (api as { ready?: boolean }).ready = true; } });
      api.coldStats = () => ({ n: coldMs.length, avg: avg(coldMs), max: Math.max(0, ...coldMs) });
    }

    if (scenario === 'room' || scenario === 'close') {
      const room = scenario === 'room'; const kind = (q.get('kind') as 'dog') ?? 'dog';
      const specs: AvatarSpec[] = room ? [PROFILES[0], PROFILES[1], PROFILES[2], PROFILES[3]] : [{ ...(PROFILES.find((p) => p.kind === kind) ?? { kind, color: 'sakura' as const }) }];
      const speaking = room ? [true, true, false, false] : [true];
      const plans = specs.map((_, i) => planSyllables(30, 7 + i * 11));
      el.appendChild(sr.canvas); sr.canvas.style.cssText = `position:absolute;left:0;top:0;width:${W}px;height:${H}px`;
      const top = 34, avs: Avatar[] = []; let manual: MouthState | null = null; let tone = false; let tStart = 0; let last = 0;
      const BG = ['#fbe9d0', '#e6e0f7', '#dff0e4', '#f8e1e1'];
      const tiles = (): Tile[] => avs.map((_, i) => { const cw = sr.canvas.width, ch = sr.canvas.height, th = ch - Math.round(top * rdpr); if (!room) return { avatar: avs[i], x: 0, y: Math.round(top * rdpr), w: cw, h: th, preset: (['full', 'bust', 'head'].includes(q.get('preset') ?? '') ? q.get('preset') : 'head') as 'head', bg: BG[0] }; const w = Math.floor(cw / 2), h = Math.floor(th / 2); return { avatar: avs[i], x: (i % 2) * w, y: Math.round(top * rdpr) + Math.floor(i / 2) * h, w, h, preset: 'bust' as const, bg: BG[i] }; });
      const names = specs.map((s, i) => `${s.kind}${speaking[i] ? ' (talking)' : ''}`);
      if (room) specs.forEach((_, i) => { const l = document.createElement('div'); l.textContent = names[i]; l.style.cssText = `position:absolute;left:${(i % 2) * (W / 2) + 6}px;top:${top + Math.floor(i / 2) * ((H - top) / 2) + 4}px;font:11px sans-serif;color:#4a3d27;z-index:4`; el.appendChild(l); });
      const level = (i: number, t: number) => { if (manual !== null && !room) return null; if (voice && !det && q.get('audio') === '1' && i === 0) return analyserLevel(voice.v.analyser, buf); return speaking[i] && (tone || room || det) ? envAt(plans[i], t) : 0; };
      const frame = (t: number, dt: number) => {
        const r0 = performance.now();
        avs.forEach((a, i) => { const l = level(i, t); if (l !== null) a.lipsync.feed(l, dt * 1000); else { a.lipsync.state = manual!; a.lipsync.level = manual === 'closed' ? 0 : manual === 'wide' ? 0.8 : 0.4; } a.update(t, dt); });
        updMs.push(performance.now() - r0); sr.renderTiles(tiles()); renderMs.push(performance.now() - r0);
        hud.textContent = avs.map((a, i) => `${names[i]}: ${a.lipsync.state} L${a.lipsync.level.toFixed(2)} w[${a.mouth?.w.map((x) => x.toFixed(2)).join(',')}]`).join('\n');
      };
      api.step = (t: number) => { const dt = 1 / 30; last = t; frame(t, dt); return { states: avs.map((a) => a.lipsync.state), levels: avs.map((a) => a.lipsync.level), raw: specs.map((_, i) => level(i, t)) }; };
      api.state = (s: MouthState | null) => { manual = s; };
      api.emote = (e: Emote, who = 0) => { avs[who]?.trigger(e, last); };
      /** skeleton QA: one-shot clip, additive bone euler (rad), ground speed (heights / s) */
      api.rigEmote = (n: 'nod' | 'shake' | 'wave' | 'bounce', who = 0) => { avs[who]?.rigEmote(n); };
      api.bone = (b: Parameters<Avatar['setBoneAdd']>[0], e: [number, number, number] | null, who = 0) => { avs[who]?.setBoneAdd(b, e); };
      api.move = (v: number, who = 0) => { avs[who]?.setMoveSpeed(v); };
      api.tone = async (on: boolean) => { tone = on; if (on && !voice && !det) await startAudio(plans[0]); if (!on && voice) { voice.v.stop(); void voice.ctx.close(); voice = null; } };
      api.redraw = () => { /* next frame redraws */ };
      void (async () => {
        for (let i = 0; i < specs.length; i++) { const a = await get(specs[i], `${specs[i].kind}|${i}`); avs.push(a); if (dead) return; if (ttfa < 0 && i === 0) { frame(0, 1 / 60); ttfa = performance.now() - t0; } }
        const s: Record<string, unknown> = {}; s.avatars = avs.length; s.tris = avs.reduce((x, a) => x + a.triangles, 0); metricsExtra.scene = s; (api as { ready?: boolean }).ready = true; setInfo(`${scenario}: ${avs.length} avatars`);
        if (det) return; tStart = performance.now(); let prev = tStart;
        const loop = (ts: number) => { raf = requestAnimationFrame(loop); const dt = Math.min(0.1, (ts - prev) / 1000); if (ts - prev > 0 && prev !== tStart) frameMs.push(ts - prev); prev = ts; last = (ts - tStart) / 1000; frame(last, dt); };
        raf = requestAnimationFrame(loop);
      })();
    }
    return () => { dead = true; cancelAnimationFrame(raf); if (voice) { voice.v.stop(); void voice.ctx.close(); } for (const a of pool.values()) a.dispose(); sr.dispose(); sr.canvas.remove(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scenario]);

  const btn = (on: boolean): React.CSSProperties => ({ padding: '5px 10px', borderRadius: 14, border: '1px solid #b9a98a', background: on ? '#6b5a3c' : '#fff8e8', color: on ? '#fff' : '#4a3d27', fontSize: 12 });
  const call = (fn: string, ...a: unknown[]) => (window as unknown as { __chat3d?: Record<string, (...x: unknown[]) => unknown> }).__chat3d?.[fn]?.(...a);
  return (
    <div style={{ position: 'fixed', inset: 0, background: '#f3ecd9' }}>
      <div ref={host} style={{ position: 'absolute', inset: 0 }} />
      <div style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 34, display: 'flex', gap: 4, padding: 4, alignItems: 'center', zIndex: 6, background: 'rgba(243,236,217,.9)' }}>
        {(['list', 'room', 'close'] as const).map((s) => <button key={s} style={btn(s === scenario)} onClick={() => setScenario(s)}>{s}</button>)}
        {scenario === 'close' && <>
          {MOUTH_STATES.map((m) => <button key={m} style={btn(false)} onClick={() => call('state', m)}>{m}</button>)}
          <button style={btn(false)} onClick={() => call('state', null)}>auto</button>
          <button style={btn(false)} onClick={() => call('tone', true)}>tone</button>
          {EMOTES.map((e) => <button key={e} style={btn(false)} onClick={() => call('emote', e)}>{e}</button>)}
        </>}
        <span style={{ fontSize: 10, color: '#6b5a3c' }}>{info}</span>
      </div>
    </div>
  );
}
