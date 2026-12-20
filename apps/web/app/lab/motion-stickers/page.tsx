'use client';

import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { decodedBytes, frameAt, frameRect, MOTION_LIMITS, type MotionStickerSlot } from '@/lib/motionsticker/spec';

/**
 * /lab/motion-stickers: the same 2 s sample motion sticker (the e01 'happy' chibi, bounce + spin + zoom + ray burst, 24 frames at 12 fps,
 * 256x384 per frame) in every viable delivery format, side by side, with on-page readouts. Spec: design/spec/moon-core/MOTION-STICKERS.md.
 *   ?n=20            stress test: n copies of ONE format (default sheet) playing at once (+ page fps / slow-frame counter)
 *   ?fmt=sheet|css|webp|stacked|vp9   which format the stress test uses (side-by-side view shows all five when n is 1)
 *   ?distinct=1      cache-bust every copy so the browser has to decode n separate files (the honest memory worst case)
 *   ?reduced=1       reduced effects: show the static first frame only
 * Numbers on this page are measured IN THE BROWSER YOU OPEN IT IN: look at them on the real iPad.
 */
const B = '/lab/motion-stickers/';
const SLOT: MotionStickerSlot = { kind: 'motion', url: B + 'sample-sheet.webp', still: B + 'sample-poster.webp', frames: 24, cols: 6, cellW: 256, cellH: 384, durationMs: 2000, loop: true };
type Fmt = 'sheet' | 'css' | 'webp' | 'stacked' | 'vp9';
const FILES: Record<Fmt, string> = { sheet: 'sample-sheet.webp', css: 'sample-sheet.webp', webp: 'sample-anim.webp', stacked: 'sample-stacked.mp4', vp9: 'sample-vp9a.webm' };
const LABEL: Record<Fmt, string> = {
  sheet: 'WebP sprite sheet + canvas',
  css: 'WebP sprite sheet + CSS steps()',
  webp: 'Animated WebP <img>',
  stacked: 'Stacked-alpha H.264 mp4 + canvas',
  vp9: 'WebM VP9 alpha <video>',
};
const FMTS: Fmt[] = ['sheet', 'css', 'webp', 'stacked', 'vp9'];

interface Ctl { paused: boolean; reduced: boolean; skipTick: number }
interface Stat { loadMs?: number; bytes?: number; fps?: number; note?: string }

const url = (f: Fmt, i: number, distinct: boolean) => B + FILES[f] + (distinct ? `?c=${i}-${Math.random().toString(36).slice(2, 7)}` : '');

/** one shared requestAnimationFrame loop for every canvas tile */
const drawers = new Set<(now: number) => void>();
let loopOn = false;
function ensureLoop() {
  if (loopOn) return;
  loopOn = true;
  const tick = (now: number) => {
    drawers.forEach((d) => d(now));
    if (drawers.size) requestAnimationFrame(tick);
    else loopOn = false;
  };
  requestAnimationFrame(tick);
}
function addDrawer(d: (now: number) => void) {
  drawers.add(d);
  ensureLoop();
  return () => void drawers.delete(d);
}

async function fetchInfo(u: string) {
  const t0 = performance.now();
  const r = await fetch(u, { cache: 'force-cache' });
  const b = await r.blob();
  return { bytes: b.size, ms: performance.now() - t0 };
}

function SheetCanvas({ ctl, i, distinct, onStat }: { ctl: Ctl; i: number; distinct: boolean; onStat: (s: Stat, i: number) => void }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const ctlRef = useRef(ctl);
  ctlRef.current = ctl;
  useEffect(() => {
    let off = () => {};
    let dead = false;
    const u = url('sheet', i, distinct);
    const t0 = performance.now();
    const img = new Image();
    img.src = u;
    fetchInfo(u).then((x) => !dead && onStat({ bytes: x.bytes }, i)).catch(() => {});
    img.decode().then(() => {
      if (dead) return;
      onStat({ loadMs: performance.now() - t0, note: `decoded ~${(decodedBytes(SLOT) / 1048576).toFixed(1)} MB` }, i);
      const c = cv.current!;
      const g = c.getContext('2d')!;
      let start = performance.now(), held = 0, last = -1, draws = 0, tf = performance.now(), lastSkip = ctlRef.current.skipTick;
      off = addDrawer((now) => {
        const k = ctlRef.current;
        if (k.skipTick !== lastSkip) { lastSkip = k.skipTick; start = now; held = 0; }
        const t = k.reduced ? 0 : k.paused ? held : now - start;
        if (!k.paused) held = now - start;
        const f = frameAt(SLOT, t);
        if (f === last) return;
        last = f;
        const r = frameRect(SLOT, f);
        g.clearRect(0, 0, c.width, c.height);
        g.drawImage(img, r.sx, r.sy, r.sw, r.sh, 0, 0, c.width, c.height);
        draws++;
        if (now - tf > 1000) { if (i === 0) onStat({ fps: (draws * 1000) / (now - tf) }, i); draws = 0; tf = now; }
      });
    }).catch(() => onStat({ note: 'decode failed' }, i));
    return () => { dead = true; off(); };
  }, [i, distinct]);
  return <canvas ref={cv} width={256} height={384} style={{ width: '100%', display: 'block' }} />;
}

function SheetCss({ ctl, i, distinct, onStat }: { ctl: Ctl; i: number; distinct: boolean; onStat: (s: Stat, i: number) => void }) {
  const u = url('css', i, distinct);
  useEffect(() => {
    let dead = false;
    const t0 = performance.now();
    const img = new Image();
    img.src = u;
    img.decode().then(() => !dead && onStat({ loadMs: performance.now() - t0, note: 'fps: not measurable (compositor)' }, i)).catch(() => {});
    fetchInfo(u).then((x) => !dead && onStat({ bytes: x.bytes }, i)).catch(() => {});
    return () => { dead = true; };
  }, [u, i]);
  // the grid is 6 x 4: a two-axis steps() animation (x: 6 steps each 1/6 of the time, y: 4 steps over the whole run)
  const key = `${ctl.skipTick}`;
  const st: React.CSSProperties = ctl.reduced
    ? { backgroundPosition: '0 0' }
    : { animation: 'mstX 0.3333s steps(6, jump-none) infinite, mstY 2s steps(4, jump-none) infinite', animationPlayState: ctl.paused ? 'paused' : 'running' };
  return (
    <div key={key} style={{ width: '100%', aspectRatio: '256 / 384', backgroundImage: `url(${u})`, backgroundSize: '600% 400%', backgroundRepeat: 'no-repeat', ...st }} />
  );
}

function AnimImg({ ctl, i, distinct, onStat }: { ctl: Ctl; i: number; distinct: boolean; onStat: (s: Stat, i: number) => void }) {
  const u = url('webp', i, distinct);
  const [n, setN] = useState(0);
  useEffect(() => {
    let dead = false;
    const t0 = performance.now();
    const img = new Image();
    img.src = u;
    img.decode().then(() => !dead && onStat({ loadMs: performance.now() - t0, note: `decoded <= ${((256 * 384 * 4 * 24) / 1048576).toFixed(1)} MB if all frames cached; pause = remove the node` }, i)).catch(() => {});
    fetchInfo(u).then((x) => !dead && onStat({ bytes: x.bytes }, i)).catch(() => {});
    return () => { dead = true; };
  }, [u, i]);
  useEffect(() => setN((x) => x + 1), [ctl.skipTick]);
  // an <img> cannot be paused: pause / reduced swap it for the poster; skip remounts it (restarts from frame 0)
  const src = ctl.paused || ctl.reduced ? B + 'sample-poster.webp' : u;
  return <img key={`${n}-${src}`} src={src} alt="" style={{ width: '100%', display: 'block' }} />;
}

function StackedVideo({ ctl, i, distinct, onStat }: { ctl: Ctl; i: number; distinct: boolean; onStat: (s: Stat, i: number) => void }) {
  const v = useRef<HTMLVideoElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const ctlRef = useRef(ctl);
  ctlRef.current = ctl;
  useEffect(() => {
    const vid = v.current!, c = cv.current!, g = c.getContext('2d', { willReadFrequently: true })!;
    const W = 256, H = 384;
    let dead = false, draws = 0, tf = performance.now();
    const t0 = performance.now();
    const u = url('stacked', i, distinct);
    fetchInfo(u).then((x) => !dead && onStat({ bytes: x.bytes }, i)).catch(() => {});
    const tmp = document.createElement('canvas'); tmp.width = W; tmp.height = H * 2;
    const tg = tmp.getContext('2d', { willReadFrequently: true })!;
    const out = g.createImageData(W, H);
    const paint = () => {
      tg.drawImage(vid, 0, 0, W, H * 2);
      const all = tg.getImageData(0, 0, W, H * 2).data; // one read per frame (color on top, matte below)
      const d = out.data;
      const mo = W * H * 4;
      for (let p = 0; p < d.length; p += 4) {
        const a = all[mo + p];
        if (a === 0) { d[p + 3] = 0; continue; }
        const s = 255 / a; // un-premultiply
        d[p] = Math.min(255, all[p] * s); d[p + 1] = Math.min(255, all[p + 1] * s); d[p + 2] = Math.min(255, all[p + 2] * s); d[p + 3] = a;
      }
      g.putImageData(out, 0, 0);
      draws++;
      const now = performance.now();
      if (now - tf > 1000) { if (i === 0) onStat({ fps: (draws * 1000) / (now - tf) }, i); draws = 0; tf = now; }
    };
    const rvfc = (vid as unknown as { requestVideoFrameCallback?: (cb: () => void) => number }).requestVideoFrameCallback?.bind(vid);
    const loop = () => { if (dead) return; paint(); rvfc ? rvfc(loop) : requestAnimationFrame(loop); };
    vid.addEventListener('loadeddata', () => { onStat({ loadMs: performance.now() - t0, note: 'decoded by the hardware H.264 decoder; canvas composites alpha on the CPU here' }, i); loop(); }, { once: true });
    vid.addEventListener('error', () => onStat({ note: 'video error ' + (vid.error?.code ?? '') }, i));
    vid.src = u;
    vid.play().catch(() => onStat({ note: 'autoplay refused' }, i));
    return () => { dead = true; vid.removeAttribute('src'); vid.load(); };
  }, [i, distinct]);
  useEffect(() => {
    const vid = v.current!;
    if (ctl.paused || ctl.reduced) vid.pause(); else vid.play().catch(() => {});
    if (ctl.reduced) vid.currentTime = 0;
  }, [ctl.paused, ctl.reduced]);
  useEffect(() => { if (v.current) { v.current.currentTime = 0; } }, [ctl.skipTick]);
  return (
    <>
      <video ref={v} muted loop playsInline preload="auto" style={{ position: 'absolute', width: 1, height: 1, opacity: 0, pointerEvents: 'none' }} />
      <canvas ref={cv} width={256} height={384} style={{ width: '100%', display: 'block' }} />
    </>
  );
}

function Vp9Video({ ctl, i, distinct, onStat }: { ctl: Ctl; i: number; distinct: boolean; onStat: (s: Stat, i: number) => void }) {
  const v = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const vid = v.current!;
    const u = url('vp9', i, distinct);
    const t0 = performance.now();
    let dead = false;
    fetchInfo(u).then((x) => !dead && onStat({ bytes: x.bytes }, i)).catch(() => {});
    vid.addEventListener('loadeddata', () => onStat({ loadMs: performance.now() - t0, note: 'Safari: expect a black box (no VP9 alpha)' }, i), { once: true });
    vid.addEventListener('error', () => onStat({ note: 'cannot play WebM VP9 here' }, i));
    vid.src = u;
    vid.play().catch(() => {});
    return () => { dead = true; vid.removeAttribute('src'); vid.load(); };
  }, [i, distinct]);
  useEffect(() => {
    const vid = v.current!;
    if (ctl.paused || ctl.reduced) vid.pause(); else vid.play().catch(() => {});
    if (ctl.reduced) vid.currentTime = 0;
  }, [ctl.paused, ctl.reduced]);
  useEffect(() => { if (v.current) v.current.currentTime = 0; }, [ctl.skipTick]);
  return <video ref={v} muted loop playsInline preload="auto" style={{ width: '100%', display: 'block' }} />;
}


/** the four default motion stickers (two klein stop-motion, two free code presets): manifests under /lab/motion-stickers/defaults/ */
const DEFAULT_PACK = ['e01-talk', 'e01-happy-talk', 'e01-surprised-talk', 'e03-talk', 'e03-happy-talk', 'e03-surprised-talk'];
const SAMPLE_IDS = ['banzai', 'surprise-jump'];
const EXPERIMENT_IDS = ['bounce-burst', 'spin-pop'];
type DefaultManifest = MotionStickerSlot & { id: string; title: string; source: string; cost_yen?: number; friend?: string };

function DefaultTile({ m, ctl }: { m: DefaultManifest; ctl: Ctl }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const ctlRef = useRef(ctl);
  ctlRef.current = ctl;
  const [bytes, setBytes] = useState<number | null>(null);
  useEffect(() => {
    let off = () => {};
    let dead = false;
    fetchInfo(m.url).then((x) => !dead && setBytes(x.bytes)).catch(() => {});
    const img = new Image();
    img.src = m.url;
    img.decode().then(() => {
      if (dead) return;
      const c = cv.current!;
      const g = c.getContext('2d')!;
      let start = performance.now(), held = 0, last = -1, lastSkip = ctlRef.current.skipTick;
      off = addDrawer((now) => {
        const k = ctlRef.current;
        if (k.skipTick !== lastSkip) { lastSkip = k.skipTick; start = now; held = 0; }
        const t = k.reduced ? 0 : k.paused ? held : now - start;
        if (!k.paused) held = now - start;
        const f = frameAt(m, t);
        if (f === last) return;
        last = f;
        const r = frameRect(m, f);
        g.clearRect(0, 0, c.width, c.height);
        g.drawImage(img, r.sx, r.sy, r.sw, r.sh, 0, 0, c.width, c.height);
      });
    }).catch(() => {});
    return () => { dead = true; off(); };
  }, [m]);
  return (
    <div>
      <div style={{ background: 'repeating-conic-gradient(#2a2a55 0% 25%, #1c1b44 0% 50%) 0 0 / 16px 16px', borderRadius: 8, overflow: 'hidden' }}>
        <canvas ref={cv} width={m.cellW} height={m.cellH} style={{ width: '100%', display: 'block' }} />
      </div>
      <div style={{ fontFamily: 'ui-monospace, monospace', fontSize: 12, marginTop: 4 }}>
        <b>{m.title}</b> ({m.id})<br />
        {m.frames} frames · {m.durationMs} ms · {bytes != null ? `${(bytes / 1024).toFixed(0)} KB` : '…'}<br />
        {m.source}{m.cost_yen != null ? `; cost ¥${m.cost_yen}` : ''}
      </div>
    </div>
  );
}

function Defaults({ ctl, title, note, ids }: { ctl: Ctl; title: string; note: string; ids: string[] }) {
  const [list, setList] = useState<DefaultManifest[]>([]);
  useEffect(() => {
    let dead = false;
    Promise.all(ids.map((id) => fetch(`${B}defaults/${id}.json`).then((r) => r.json()))).then((l) => !dead && setList(l)).catch(() => {});
    return () => { dead = true; };
  }, [ids]);
  return (
    <div style={{ marginBottom: 18 }}>
      <h2 style={{ fontSize: 16, margin: '0 0 2px' }}>{title}</h2>
      <div style={{ opacity: 0.75, marginBottom: 6 }}>{note}</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))', gap: 12 }}>
        {list.map((m) => <DefaultTile key={m.id} m={m} ctl={ctl} />)}
      </div>
    </div>
  );
}

const PLAYER: Record<Fmt, typeof SheetCanvas> = { sheet: SheetCanvas, css: SheetCss, webp: AnimImg, stacked: StackedVideo, vp9: Vp9Video };

function Tile({ f, ctl, i, distinct, onStat }: { f: Fmt; ctl: Ctl; i: number; distinct: boolean; onStat: (s: Stat, i: number) => void }) {
  const P = PLAYER[f];
  return (
    <div style={{ position: 'relative', background: 'repeating-conic-gradient(#2a2a55 0% 25%, #1c1b44 0% 50%) 0 0 / 16px 16px', borderRadius: 8, overflow: 'hidden' }}>
      <P ctl={ctl} i={i} distinct={distinct} onStat={onStat} />
    </div>
  );
}

function Lab() {
  const q = useSearchParams();
  const n = Math.max(1, Math.min(60, Number(q.get('n') ?? 1) || 1));
  const stressFmt = (FMTS.includes(q.get('fmt') as Fmt) ? q.get('fmt') : 'sheet') as Fmt;
  const distinct = q.get('distinct') === '1';
  const [ctl, setCtl] = useState<Ctl>({ paused: false, reduced: q.get('reduced') === '1', skipTick: 0 });
  const [stats, setStats] = useState<Record<string, Stat>>({});
  const [page, setPage] = useState({ fps: 0, slow: 0, worst: 0 });
  const merge = useCallback((s: Stat, i: number) => {
    // in the stress view only tile 0 is shown in the table; the others add to the total byte / load numbers
    setStats((p) => ({ ...p, [String(i)]: { ...p[String(i)], ...s } }));
  }, []);
  useEffect(() => {
    let last = performance.now(), frames = 0, t0 = last, slow = 0, worst = 0, dead = false;
    const tick = (now: number) => {
      if (dead) return;
      const d = now - last; last = now; frames++;
      if (d > 50) slow++;
      if (d > worst) worst = d;
      if (now - t0 > 1000) { setPage({ fps: (frames * 1000) / (now - t0), slow, worst }); frames = 0; t0 = now; }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    return () => { dead = true; };
  }, []);
  const sideBySide = n === 1;
  const btn: React.CSSProperties = { padding: '10px 16px', borderRadius: 10, border: '1px solid #6b69c9', background: '#2b2a66', color: '#fff', fontSize: 16 };
  const stat = (k: string) => stats[k] ?? {};
  const loaded = Object.values(stats).filter((s) => s.loadMs != null);
  const avgLoad = loaded.length ? loaded.reduce((a, s) => a + (s.loadMs ?? 0), 0) / loaded.length : 0;
  return (
    <div style={{ minHeight: '100vh', background: '#0b0a24', color: '#e8e8ff', padding: 16, font: '14px/1.4 system-ui, sans-serif' }}>
      <style>{`@keyframes mstX{from{background-position-x:0}to{background-position-x:100%}}@keyframes mstY{from{background-position-y:0}to{background-position-y:100%}}`}</style>
      <h1 style={{ fontSize: 18, margin: '0 0 6px' }}>Motion stickers lab</h1>
      <div style={{ opacity: 0.8, marginBottom: 10 }}>
        Sample: 2 s, 24 frames @ 12 fps, 256x384 per frame ({(decodedBytes(SLOT) / 1048576).toFixed(1)} MB decoded as a sheet). Limits: {MOTION_LIMITS.maxDurationMs} ms, {MOTION_LIMITS.maxFrames} frames, {MOTION_LIMITS.maxBytes / 1024} KB.
        {' '}<a style={{ color: '#9fb6ff' }} href="?n=1">side by side</a> · <a style={{ color: '#9fb6ff' }} href="?n=20">stress 20 (sheet)</a> · <a style={{ color: '#9fb6ff' }} href="?n=20&distinct=1">20 distinct</a> ·{' '}
        {FMTS.map((f) => (<span key={f}><a style={{ color: '#9fb6ff' }} href={`?n=20&fmt=${f}`}>{f}</a>{' '}</span>))}
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
        <button style={btn} onClick={() => setCtl((c) => ({ ...c, paused: !c.paused }))}>{ctl.paused ? 'Play all' : 'Pause all'}</button>
        <button style={btn} onClick={() => setCtl((c) => ({ ...c, skipTick: c.skipTick + 1 }))}>Skip / restart all</button>
        <button style={btn} onClick={() => setCtl((c) => ({ ...c, reduced: !c.reduced }))}>Reduced effects: {ctl.reduced ? 'ON (still)' : 'off'}</button>
      </div>
      <div style={{ fontFamily: 'ui-monospace, monospace', background: '#14133a', padding: 8, borderRadius: 8, marginBottom: 10 }}>
        page rAF: {page.fps.toFixed(0)} fps · frames &gt; 50 ms: {page.slow} · worst frame: {page.worst.toFixed(0)} ms · {n > 1 ? `${n} x ${LABEL[stressFmt]}${distinct ? ' (distinct files)' : ''}; avg load ${avgLoad.toFixed(0)} ms; ${loaded.length}/${n} ready` : 'side by side'}
        {n > 1 && stat('0').fps != null ? ` · tile 0 draw fps ${stat('0').fps!.toFixed(1)}` : ''}
      </div>
      <Defaults ctl={ctl} ids={DEFAULT_PACK} title="Defaults: the pack every user starts with (3 calm conversational loops; e01 and e03)" note="ふつうに話す / うれしく話す / おどろいて話す: 24 frames, 12 fps, closed mouth, small motions; they loop while the user talks. The 4th sticker onward is made by the users." />
      <Defaults ctl={ctl} ids={SAMPLE_IDS} title="Samples: big motions (examples of what users can make; not in the default pack)" note="ばんざい / びっくり飛び上がり: klein key poses + code squash (older pipeline)." />
      <Defaults ctl={ctl} ids={EXPERIMENT_IDS} title="Experiments: code-only presets (not defaults: stretch/squash by code looks cheap)" note="Free presets from the existing stickers, kept only for comparison." />
      {sideBySide ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))', gap: 12 }}>
          {FMTS.map((f, k) => {
            const s = stat(String(k));
            return (
              <div key={f}>
                <Tile f={f} ctl={ctl} i={k} distinct={false} onStat={(x) => merge(x, k)} />
                <div style={{ fontFamily: 'ui-monospace, monospace', fontSize: 12, marginTop: 4 }}>
                  <b>{LABEL[f]}</b><br />
                  file {s.bytes != null ? `${(s.bytes / 1024).toFixed(0)} KB` : '…'} · load {s.loadMs != null ? `${s.loadMs.toFixed(0)} ms` : '…'}<br />
                  {s.fps != null ? `draw ${s.fps.toFixed(1)} fps` : ''} {s.note ?? ''}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(110px, 1fr))', gap: 8 }}>
          {Array.from({ length: n }, (_, k) => (
            <Tile key={k} f={stressFmt} ctl={ctl} i={k} distinct={distinct} onStat={merge} />
          ))}
        </div>
      )}
    </div>
  );
}

export default function Page() {
  return (
    <Suspense fallback={null}>
      <Lab />
    </Suspense>
  );
}
