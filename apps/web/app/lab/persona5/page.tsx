'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { auraOf, compose, omakaseAccent, type BodyMeta, type HeadMeta, type Layers } from '@/lib/persona5/compose';

/**
 * client 2026-12-13 — ペルソナの新しい仕組み (v5) の試作: the persona is put together in the app (lib/persona5/compose.ts) from
 * a shared, pre-made body and the member's own head set, so switching persona, pose, expression and outfit accent is
 * free and instant. The starter set is 8 "secret society" hooded types (women's / men's bodies: きれい系 / かっこいい系).
 * The member's image colour is only light (the aura). Synthetic test people only. Not linked from the app.
 */
const DIR = '/lab/persona5';
interface Manifest {
  types: { id: string; ja: string; accentPart: string }[];
  bodies: Record<string, BodyMeta>;
  members: { id: string; name: string; colour: string; heads: Record<string, HeadMeta> }[];
  expressions: { id: string; ja: string }[];
  swatches: { id: string; ja: string; hex: string }[];
  imageColours: { id: string; ja: string; hex: string }[];
}
const POSES = [
  { id: 'stand', ja: '立ち' },
  { id: 'palm', ja: '手のひら' },
] as const;
const SETS = [
  { id: 'm', ja: 'かっこいい系' },
  { id: 'f', ja: 'きれい系' },
] as const;

const cache = new Map<string, Promise<HTMLImageElement>>();
function img(src: string): Promise<HTMLImageElement> {
  let p = cache.get(src);
  if (!p) {
    p = new Promise((ok, no) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => no(new Error(src));
      i.src = src;
    });
    cache.set(src, p);
  }
  return p;
}

export default function Persona5Lab() {
  const [m, setM] = useState<Manifest | null>(null);
  const [member, setMember] = useState(0);
  const [type, setType] = useState('moonshade');
  const [set, setSet] = useState<'m' | 'f'>('f');
  const [pose, setPose] = useState<'stand' | 'palm'>('palm');
  const [expr, setExpr] = useState('neutral');
  const [accent, setAccent] = useState<string>('teal');
  const [colour, setColour] = useState<string | null>(null);
  const fig = useRef<HTMLCanvasElement>(null);
  const aura = useRef<HTMLCanvasElement>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    fetch(`${DIR}/manifest.json`)
      .then((r) => r.json())
      .then((j: Manifest) => setM(j))
      .catch((e) => setErr(String(e)));
  }, []);
  const mem = m?.members[member];
  const imageHex = colour ?? mem?.colour ?? '#6CC6EE';
  const accentHex = useMemo(() => {
    if (!m) return null;
    const id = accent === 'omakase' ? omakaseAccent(imageHex, m.swatches) : accent;
    return id === 'teal' ? null : (m.swatches.find((s) => s.id === id)?.hex ?? null);
  }, [m, accent, imageHex]);

  useEffect(() => {
    if (!m || !mem) return;
    const body = m.bodies[`${pose}-${type}-${set}`];
    const head = mem.heads[expr] ?? mem.heads.neutral;
    if (!body || !head) return;
    let gone = false;
    Promise.all([img(body.src), img(body.win), img(body.acc), img(body.skin), img(head.src)])
      .then(([b, w, a, s, h]) => {
        if (gone || !fig.current || !aura.current) return;
        const L: Layers = { body: b, win: w, acc: a, skin: s, head: h };
        compose(fig.current, L, body, head, accentHex);
        auraOf(aura.current, fig.current, imageHex);
      })
      .catch((e) => setErr(String(e)));
    return () => {
      gone = true;
    };
  }, [m, mem, type, set, pose, expr, accentHex, imageHex]);

  if (err) return <main className="min-h-svh bg-black p-6 text-sm text-red-300">{err}</main>;
  if (!m || !mem) return <main className="min-h-svh bg-[#07060d]" />;
  const chip = (on: boolean) => `rounded-full border px-3 py-1.5 text-xs ${on ? 'border-amber-200/80 bg-amber-100/15 text-amber-50' : 'border-white/15 text-white/70'}`;
  return (
    <main className="min-h-svh bg-[radial-gradient(ellipse_at_50%_30%,#2a2140_0%,#0b0913_70%)] px-4 pb-16 pt-[calc(16px+env(safe-area-inset-top))] text-white">
      <h1 className="text-center text-sm tracking-[0.4em] text-amber-100/90">ペルソナ v5 試作</h1>
      <p className="mt-1 text-center text-[11px] text-white/50">体はみんなで共通・顔は自分の顔セット。着替えは何回でも0円</p>
      <div className="relative mx-auto mt-3 aspect-[2/3] w-full max-w-[360px]">
        <canvas ref={aura} className="persona5-aura absolute inset-0 h-full w-full" style={{ filter: 'blur(16px)', opacity: 0.75 }} />
        <canvas ref={fig} className="absolute inset-0 h-full w-full" />
      </div>
      <style>{`.persona5-aura{animation:p5aura 3.2s ease-in-out infinite}@keyframes p5aura{0%,100%{opacity:.55;transform:scale(1.01)}50%{opacity:.85;transform:scale(1.035)}}@media (prefers-reduced-motion: reduce){.persona5-aura{animation:none}}`}</style>

      <section className="mx-auto mt-4 max-w-[420px] space-y-3">
        <Row label="人（架空）">
          {m.members.map((x, i) => (
            <button key={x.id} className={chip(i === member)} onClick={() => { setMember(i); setColour(null); }}>
              {x.name}
            </button>
          ))}
        </Row>
        <Row label="ペルソナ">
          {m.types.map((t) => (
            <button key={t.id} className={chip(t.id === type)} onClick={() => setType(t.id)}>
              {t.ja}
            </button>
          ))}
        </Row>
        <Row label="体">
          {SETS.map((s) => (
            <button key={s.id} className={chip(s.id === set)} onClick={() => setSet(s.id)}>
              {s.ja}
            </button>
          ))}
          {POSES.map((p) => (
            <button key={p.id} className={chip(p.id === pose)} onClick={() => setPose(p.id)}>
              {p.ja}
            </button>
          ))}
        </Row>
        <Row label="表情">
          {m.expressions.map((e) => (
            <button key={e.id} className={chip(e.id === expr)} onClick={() => setExpr(e.id)}>
              {e.ja}
            </button>
          ))}
        </Row>
        <Row label="服の差し色">
          {m.swatches.map((s) => (
            <button key={s.id} aria-label={s.ja} title={s.ja} onClick={() => setAccent(s.id)} className={`h-7 w-7 rounded-full border-2 ${accent === s.id ? 'border-white' : 'border-white/20'}`} style={{ background: s.hex }} />
          ))}
          <button className={chip(accent === 'omakase')} onClick={() => setAccent('omakase')}>
            おまかせ
          </button>
        </Row>
        <Row label="イメージカラー（光だけ）">
          {m.imageColours.map((c) => (
            <button key={c.id} aria-label={c.ja} title={c.ja} onClick={() => setColour(c.hex)} className={`h-6 w-6 rounded-full border-2 ${imageHex === c.hex ? 'border-white' : 'border-white/20'}`} style={{ background: c.hex, boxShadow: `0 0 10px ${c.hex}` }} />
          ))}
        </Row>
      </section>
    </main>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-1 text-[11px] tracking-widest text-white/45">{label}</div>
      <div className="flex flex-wrap items-center gap-1.5">{children}</div>
    </div>
  );
}
