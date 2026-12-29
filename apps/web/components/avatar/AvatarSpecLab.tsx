'use client';
// /lab/avatarspec?animal=cat&color=sky&robe=<id>  — the SAME avatar (one AvatarSpec) through the one loader, through avatarThumb (device-baked bitmap + cache) and through the chat stage snapshot, with the 3 looks.
// iPhone portrait: 3 columns (soft / normal / bold) x 3 rows. window.__avatarspec exposes the read-out for tests.
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { MEMBER_COLOR_IDS } from '@/lib/planet/memberColor';
import { PROFILE_ANIMAL_IDS } from '@/lib/profile/defaultProfile';
import { LOOK_IDS, LOOK_JA } from '@/lib/profile/looksOverlay';
import { avatarSpecKey, avatarSpecOf, type AvatarSpec } from '@/lib/avatar/spec';
import { loadAvatarModel } from '@/lib/avatar/load';
import { avatarThumb, thumbCache } from '@/lib/avatar/thumb';
import { thumbKey } from '@/lib/avatar/thumbKey';
import { loadAvatar } from '@/lib/chat3d/avatar';
import { SharedRenderer } from '@/lib/chat3d/sharedRenderer';

const PX = 150;
const draw = (cv: HTMLCanvasElement | null, src: CanvasImageSource) => { if (!cv) return; cv.width = PX; cv.height = PX; const c = cv.getContext('2d')!; c.clearRect(0, 0, PX, PX); c.drawImage(src, 0, 0, PX, PX); };

export function AvatarSpecLab() {
  const q = typeof window === 'undefined' ? new URLSearchParams() : new URLSearchParams(window.location.search);
  const animal = (PROFILE_ANIMAL_IDS as readonly string[]).includes(q.get('animal') ?? '') ? q.get('animal')! : 'cat';
  const colour = (MEMBER_COLOR_IDS as readonly string[]).includes(q.get('color') ?? '') ? q.get('color')! : 'sky';
  const robe = q.get('robe');
  const cv = useRef<Record<string, HTMLCanvasElement | null>>({});
  const [info, setInfo] = useState<string[]>(['loading']);

  useEffect(() => {
    let dead = false; const lines: string[] = []; const out: Record<string, unknown> = {};
    (async () => {
      const gl = new THREE.WebGLRenderer({ antialias: true, alpha: true }); gl.outputColorSpace = THREE.LinearSRGBColorSpace; gl.setPixelRatio(1); gl.setSize(PX, PX, false); gl.setClearColor(0x000000, 0);
      const cam = new THREE.PerspectiveCamera(18, 1, 0.1, 30); cam.position.set(0, 0.5, 1.08 / 2 / Math.tan((18 * Math.PI) / 360)); cam.lookAt(0, 0.5, 0);
      const chatGl = new SharedRenderer(PX, PX);
      for (const look of LOOK_IDS) {
        const spec = avatarSpecOf({ animal, colour, look, robe })!; if (dead) return;
        // 1) the one loader, rendered live once
        const m = await loadAvatarModel(spec.animal, { style: { colour: spec.colour, look: spec.look, robe: spec.robe ?? null } }); m.update(0);
        const sc = new THREE.Scene(); sc.add(m.root); gl.render(sc, cam); draw(cv.current[`l-${look}`], gl.domElement); sc.remove(m.root); m.dispose();
        // 2) avatarThumb: first call bakes, the second must come from the cache
        const s0 = { ...thumbCache().s }; const t0 = performance.now(); const bm = await avatarThumb(spec, PX); const t1 = performance.now(); await avatarThumb(spec, PX); const s1 = { ...thumbCache().s };
        draw(cv.current[`t-${look}`], bm);
        // 3) chat stage snapshot (head / bust framing of the same avatar)
        const av = await loadAvatar({ kind: spec.animal, color: spec.colour, look: spec.look, robe: spec.robe ?? null }, { mouth: false }); av.freeze('closed'); draw(cv.current[`c-${look}`], chatGl.snapshot(av, 'full', PX)); av.dispose();
        out[look] = { key: avatarSpecKey(spec), thumbKey: thumbKey(spec, PX), bakeMs: Math.round(t1 - t0), puts: s1.puts - s0.puts, hitsAfterSecondCall: s1.hitMem - s0.hitMem };
        lines.push(`${look}: ${avatarSpecKey(spec)}  bake ${Math.round(t1 - t0)}ms puts+${s1.puts - s0.puts} memHit+${s1.hitMem - s0.hitMem}`); if (!dead) setInfo([...lines]);
      }
      gl.dispose(); chatGl.dispose(); out.done = true; (window as unknown as { __avatarspec?: unknown }).__avatarspec = out; if (!dead) setInfo([...lines, 'done']);
    })().catch((e) => { out.error = String(e); (window as unknown as { __avatarspec?: unknown }).__avatarspec = out; setInfo([...lines, `error ${String(e).slice(0, 120)}`]); });
    return () => { dead = true; };
  }, [animal, colour, robe]);

  const spec: AvatarSpec | null = avatarSpecOf({ animal, colour, look: 'normal', robe });
  const row = (id: string, title: string) => (
    <div key={id} style={{ marginBottom: 10 }}>
      <div style={{ fontSize: 11, color: '#5b4a6e', margin: '2px 0' }}>{title}</div>
      <div style={{ display: 'flex', gap: 4 }}>{LOOK_IDS.map((l) => <canvas key={l} ref={(el) => { cv.current[`${id}-${l}`] = el; }} width={PX} height={PX} style={{ width: '33%', aspectRatio: '1', background: '#f3ecd9', borderRadius: 8 }} data-avatarspec={`${id}-${l}`} />)}</div>
    </div>
  );
  return (
    <div style={{ padding: 8, background: '#fbf7ee', minHeight: '100vh', fontFamily: 'system-ui, sans-serif', boxSizing: 'border-box' }} data-avatarspec-lab={spec ? avatarSpecKey(spec) : 'none'}>
      <div style={{ fontSize: 13, fontWeight: 600, color: '#3a2f4a' }}>AvatarSpec: {animal} / {colour}{robe ? ` / ${robe}` : ''}</div>
      <div style={{ display: 'flex', gap: 4, fontSize: 11, color: '#5b4a6e', margin: '2px 0 6px' }}>{LOOK_IDS.map((l) => <div key={l} style={{ width: '33%', textAlign: 'center' }}>{LOOK_JA[l]}</div>)}</div>
      {row('l', 'loadAvatarModel (the one loader, live render)')}
      {row('t', 'avatarThumb (device-baked bitmap, cached)')}
      {row('c', 'chat stage snapshot (chat3d loadAvatar + SharedRenderer)')}
      <pre style={{ fontSize: 10, color: '#5b4a6e', whiteSpace: 'pre-wrap', margin: 0 }} data-avatarspec-info>{info.join('\n')}</pre>
    </div>
  );
}
