'use client';
// /lab/plaza-kit (QA, closed): the shared plaza pieces without a planet's 3D scene: card, maker, visit, pouch, map, showtime. ?planet=uranus. ?room=1 = the inside rules (&many=120). ?mini=1 = a tiny 3D plaza (ride, tap order, doors, keys, rocket; ?rocketarrive=1 = landing, ?stay=1 = a departure that stays on the page). Taps on the coloured dots = things; the big dot = MY place.
import { useEffect, useMemo, useRef, useState } from 'react';
import { PlazaCard } from '@/components/planet/plaza/PlazaCard';
import { PlazaHud, PlazaVisitLayer } from '@/components/planet/plaza/PlazaHud';
import { PlazaShow, useSeats, useShow } from '@/components/planet/plaza/PlazaShow';
import { PlanetFollowers, openBatiTalk } from '@/components/follower/PlanetFollowers';
import { avatarSpecOf } from '@/lib/avatar/spec';
import { KitRoom } from './KitRoom';
import { MiniPlaza } from './MiniPlaza';
import { usePlazaPlanet } from '@/lib/planet/plaza/hooks';
import { usePlazaCard } from '@/lib/planet/plaza/usePlazaCard';
import { usePlazaVisit } from '@/lib/planet/plaza/usePlazaVisit';
import type { PlazaWork } from '@/lib/planet/plaza/rules';
import { PLANETS, isPlanetId, type PlanetId } from '@/lib/planet/planets';

const WHO = ['mio', 'sola', 'haru', 'mina', 'yuki', 'riku'], NAME = ['ミオ', 'ソラ', 'ハル', 'ミナ', 'ユキ', 'リク'], HEX = ['#f4a3b5', '#9bd0e8', '#c7b4ec', '#f5cc7a', '#9fd8b4', '#f0a58f'], ANIMAL = ['cat', 'dog', 'wolf', 'rabbit', 'deer', 'koala'];
const read = (w: PlazaWork) => w, face = (w: PlazaWork) => avatarSpecOf({ animal: ANIMAL[WHO.indexOf(w.authorId)], colour: 'sakura' });
const pic = (w: PlazaWork, h = 110) => <div style={{ height: h, width: '100%', background: `linear-gradient(135deg, #fff, ${HEX[WHO.indexOf(w.authorId)] ?? '#ccc'})` }} />;
function Show({ works, out }: { works: PlazaWork[]; out: () => void }) { const s = useShow<PlazaWork>({ works: { friends: works }, read }); useEffect(() => { const t = window.setTimeout(() => s.seated(), 300); return () => window.clearTimeout(t); }, [s]); useEffect(() => { if (s.state().phase === 'exiting') out(); }); return <PlazaShow show={s} onMaker={() => undefined}>{(w, wrapped) => <div data-testid="kit-show" style={{ width: 240, background: '#fff8ec', borderRadius: 24, padding: 10, textAlign: 'center', fontWeight: 800 }}>{pic(w, 220)}{w.title}{wrapped ? ' 8' : ''}</div>}</PlazaShow>; }
export default function Page() { const [ok, set] = useState(false); useEffect(() => set(true), []); if (!ok) return null; const q = new URLSearchParams(window.location.search); return q.get('room') === '1' ? <Room planet={q.get('planet')} many={Number(q.get('many')) || 12} /> : q.get('mini') === '1' ? <Mini planet={q.get('planet')} /> : <Kit />; }
function Mini({ planet }: { planet: string | null }) { const id: PlanetId = isPlanetId(planet) ? planet : 'uranus'; usePlazaPlanet(id); return <MiniPlaza planet={id} />; }
function Room({ planet, many }: { planet: string | null; many: number }) { const id: PlanetId = isPlanetId(planet) ? planet : 'uranus'; usePlazaPlanet(id); return <KitRoom planet={id} many={many} />; }
function Kit() {
  const q = new URLSearchParams(window.location.search).get('planet'), planet: PlanetId = isPlanetId(q) ? q : 'uranus'; usePlazaPlanet(planet);
  const v = usePlazaVisit(planet), [gone, setGone] = useState<string[]>([]), [sit, setSit] = useState(false), me = useRef({ x: 0, z: 20 });
  const works = useMemo(() => WHO.map((id, i): PlazaWork => ({ id: `kit-${v.at ?? 'me'}-${i}`, title: `さくひん ${i + 1}`, cover: '', postedAt: Date.now() - (i + 1) * 3600_000, authorId: id, authorName: NAME[i], price: i === 3 ? 8 : null })).filter((w) => w.authorId !== v.at), [v.at]);
  const card = usePlazaCard<PlazaWork>({ planet, read, onKeep: (w) => setGone((g) => [...g, w.id]) });
  useEffect(() => card.reset(), [v.at]); // eslint-disable-line react-hooks/exhaustive-deps
  const seats = useSeats<PlazaWork>(read), c = PLANETS[planet].paint.bands;
  return (
    <div style={{ position: 'fixed', inset: 0, overflow: 'hidden', background: `linear-gradient(${c[0]}, ${c[1]})`, fontFamily: '"Hiragino Maru Gothic ProN","IPAGothic",sans-serif' }}>
      <button data-testid="kit-sofa" onClick={() => { const fresh = works.filter((w) => !gone.includes(w.id)); if (seats.sit({ friends: fresh })) setSit(true); }} style={{ position: 'absolute', left: '50%', top: '36%', width: 120, height: 120, marginLeft: -60, borderRadius: 99, border: 'none', background: '#fff6de' }}>{v.guest?.displayName ?? 'マイ'} {v.stage ?? ''}</button>
      <button data-testid="kit-sleepy" onClick={() => seats.sit({ oshi: [] }, 'まほうの木')} style={{ position: 'absolute', left: 16, bottom: 24, width: 56, height: 40, borderRadius: 14, border: 'none', background: '#e8dff5' }} />
      <button data-testid="kit-bati" onClick={openBatiTalk} style={{ position: 'absolute', left: 84, bottom: 24, width: 56, height: 40, borderRadius: 14, border: 'none', background: '#f5dfe6' }} />
      <PlanetFollowers scene="room" force hidden={sit} />{seats.note}
      {works.map((w, i) => (gone.includes(w.id) ? null : <button key={w.id} data-testid={`kit-${i}`} onClick={() => card.open(w)} style={{ position: 'absolute', left: `${14 + (i % 3) * 30}%`, top: `${i < 3 ? 22 : 56}%`, width: 46, height: 46, borderRadius: 99, border: '3px solid #fff', background: HEX[i] }} />))}
      <PlazaHud pouch={card.pouch} onHome={() => (v.at ? v.home() : undefined)} hidden={sit} map={() => ({ radius: 50, me: me.current, places: [{ x: 0, z: 0, colour: '#e07aa0', my: true }, ...HEX.map((colour, i) => ({ x: Math.cos(i) * 36, z: Math.sin(i) * 36, colour }))] })} />
      {sit ? <Show works={works} out={() => setSit(false)} /> : <PlazaCard planet={planet} card={card} read={read} face={face} visit={v}>{(w) => pic(w)}</PlazaCard>}
      <PlazaVisitLayer planet={planet} v={v} />
    </div>
  );
}
