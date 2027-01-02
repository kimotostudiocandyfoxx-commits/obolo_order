'use client';
// the inside rules without a planet's room (QA, ?room=1): マイ〜 = what passed 88 h (at most 88), order, pin, 月へもどす with one undo; 推しの〜 = its 88 and the heart
import { useMemo, useState } from 'react';
import { Heart } from '@/components/planet/plaza/Heart';
import { MoonUndo, OwnerTools } from '@/components/planet/plaza/OwnerTools';
import { useMyPlace, usePushed } from '@/lib/planet/plaza/hooks';
import { oshi88, outsideOf, type PlazaWork } from '@/lib/planet/plaza/rules';
import type { PlanetId } from '@/lib/planet/planets';

const HOUR = 3600_000, read = (w: PlazaWork) => w;
export function KitRoom({ planet, many }: { planet: PlanetId; /** how many works there are in all; the first 3 are still fresh */ many: number }) {
  const now = useMemo(() => Date.now(), []), all = useMemo(() => Array.from({ length: many }, (_, i): PlazaWork => ({ id: `r${i}`, title: `${i}`, cover: '', postedAt: now - (i < 3 ? 86 + i * 0.5 : 88 + i) * HOUR, authorId: 'me', authorName: 'ミオ', keeps: i })), [many, now]);
  const place = useMyPlace<PlazaWork>({ planet, read }, () => Promise.resolve(all)), pushed = usePushed(planet), [at, setAt] = useState<string | null>(null), [undo, setUndo] = useState(0), [oshi, setOshi] = useState(false); if (!place) return null;
  const list = oshi ? oshi88(all, read, now) : place.works();
  return (
    <div data-testid="kit-room" data-ids={list.map((w) => w.id).join(' ')} data-outside={outsideOf(all, read, now).map((w) => w.id).join(' ')} data-stage={place.stage()} style={{ position: 'fixed', inset: 0, background: '#fbf3e4', color: '#5a4668', fontFamily: 'sans-serif', padding: '76px 12px 12px', overflow: 'auto' }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(8, 1fr)', gap: 4 }}>{list.map((w) => <button key={w.id} data-testid={`room-${w.id}`} onClick={() => setAt(w.id)} style={{ height: 40, borderRadius: 10, padding: 0, color: 'inherit', background: at === w.id ? '#f5cc7a' : '#fff', border: `2px solid ${!oshi && place.isPinned(w.id) ? '#d9a94b' : '#5a466822'}` }}>{w.title}</button>)}</div>
      <button data-testid="kit-to-oshi" aria-label="推し" onClick={() => { setOshi(!oshi); setAt(null); }} style={{ position: 'absolute', left: 12, top: 12, width: 48, height: 48, borderRadius: 99, border: 'none', background: oshi ? '#f0a58f' : '#9bd0e8' }} />
      {oshi ? <Heart on={pushed.has('kit-oshi')} onPush={() => pushed.toggle('kit-oshi')} /> : null}
      {!oshi && at ? <div style={{ position: 'fixed', left: 0, right: 0, bottom: 24 }}><OwnerTools place={place} id={at} onMoon={() => { setAt(null); setUndo((n) => n + 1); }} /></div> : null}
      {undo ? <div style={{ position: 'fixed', right: 16, bottom: 96 }}><MoonUndo key={undo} place={place} onGone={() => setUndo(0)} /></div> : null}
    </div>
  );
}
