'use client';

/**
 * Planet mini 3D lab: orbit (drag), clip picker, head swap among sample members, ears swap, planet, camera presets.
 * URL: ?member=p1&ear=fox&planet=jupiter&clip=planet&view=q3  (&ink=0, &speed=0.5)
 */
import { useEffect, useRef, useState } from 'react';
import { EAR_KINDS, EAR_LABEL, type EarKind } from '../member3d/ears';
import { createPlanetMini, MEMBERS, registerMembers, type Api, type Clip, type MemberDef, type Planet, type State, type View } from './scene';
import { EXPRS, FAVS, PALETTES } from './partner';

const CLIPS: { id: Clip; label: string }[] = [
  { id: 'planet', label: '惑星のポーズ' },
  { id: 'idle', label: '待つ' },
  { id: 'walk', label: '歩く' },
  { id: 'fly', label: '飛ぶ' },
  { id: 'swim', label: '泳ぐ' },
  { id: 'sit', label: '座る' },
  { id: 'cheer', label: 'よろこぶ' },
  { id: 'wave', label: '手をふる' },
];
const PLANETS: { id: Planet; label: string }[] = [
  { id: 'jupiter', label: '木星（蝶）' },
  { id: 'uranus', label: '天王星（風船）' },
  { id: 'mars', label: '火星（UFO）' },
  { id: 'pluto', label: '冥王星（本）' },
  { id: 'mercury', label: '水星（クラゲ）' },
  { id: 'venus', label: '金星（雲のボード）' },
  { id: 'neptune', label: '海王星（貝の潜水艦）' },
  { id: 'saturn', label: '土星（コロリン）' },
  { id: 'none', label: '月（バティの基本の形）' },
];
const VIEWS: { id: View; label: string }[] = [
  { id: 'front', label: '前' },
  { id: 'q3', label: 'ななめ' },
  { id: 'side', label: '横' },
  { id: 'behind', label: '後ろ' },
  { id: 'behind-side', label: '後ろななめ' },
  { id: 'top', label: '上' },
];

export function PlanetMiniLab() {
  const ref = useRef<HTMLCanvasElement>(null);
  const api = useRef<Api | null>(null);
  const [st, setSt] = useState<State | null>(null);
  const [info, setInfo] = useState('');

  useEffect(() => {
    if (!ref.current) return;
    const q = new URLSearchParams(window.location.search);
    const init: Partial<State> = {
      member: q.get('member') ?? 'p1',
      ear: (q.get('ear') as EarKind) ?? 'fox',
      planet: (q.get('planet') as Planet) ?? 'jupiter',
      clip: (q.get('clip') as Clip) ?? 'planet',
      view: (q.get('view') as View) ?? 'q3',
      ink: q.get('ink') !== '0',
      speed: Number(q.get('speed') ?? 1),
      content: q.get('content') === 'disc' ? 'disc' : 'none',
      uchiwa: q.get('uchiwa') === '1',
      n: Number(q.get('n') ?? 1),
    };
    let a: Api | null = null;
    let iv = 0;
    let gone = false;
    const start = () => {
      if (gone || !ref.current) return;
      const b = createPlanetMini(ref.current, init);
      a = b;
      api.current = b;
      b.ready.then(() => setSt(b.state()));
      iv = window.setInterval(() => {
        const i = b.info();
        setInfo(`${i.calls} draws · ${Math.round(Number(i.tris) / 100) / 10}k tris`);
      }, 1000);
    };
    // ?e2e=1: the per-user head pipeline's e2e heads (14 fictional people, tiers R / M / S; user-head-pipeline.md)
    if (q.get('e2e') === '1')
      void fetch('/lab/planet-mini/heads/e2e/members.json')
        .then((r) => r.json())
        .then((j: { members: MemberDef[]; meta: Parameters<typeof registerMembers>[1] }) => registerMembers(j.members, j.meta))
        .catch(() => undefined)
        .finally(start);
    else start();
    return () => {
      gone = true;
      window.clearInterval(iv);
      a?.dispose();
    };
  }, []);

  const set = (s: Partial<State>) => {
    if (!api.current) return;
    void api.current.set(s).then(() => setSt(api.current!.state()));
  };
  const row = <T extends string>(items: { id: T; label: string }[], cur: T | undefined, on: (v: T) => void) => (
    <div className="flex flex-wrap gap-1">
      {items.map((x) => (
        <button key={x.id} onClick={() => on(x.id)} className={`rounded-full px-2.5 py-1 text-xs ${cur === x.id ? 'bg-[#7a2a22] text-white' : 'bg-white/70 text-[#4a3a30]'}`}>
          {x.label}
        </button>
      ))}
    </div>
  );

  return (
    <div className="fixed inset-0 bg-[#efe6d2]">
      <canvas ref={ref} className="h-full w-full touch-none" />
      <div className="pointer-events-none absolute inset-x-0 top-0 p-2 text-[11px] text-[#4a3a30]">{info}</div>
      <div className="absolute inset-x-0 bottom-0 space-y-1.5 bg-gradient-to-t from-[#efe6d2] via-[#efe6d2]/90 to-transparent p-3 pt-8">
        {row(PLANETS, st?.planet, (planet) => set({ planet, clip: 'planet' }))}
        {row(CLIPS, st?.clip, (clip) => set({ clip }))}
        {row(MEMBERS.map((m) => ({ id: m.id, label: m.id === 'none' ? '頭なし' : m.label })), st?.member, (member) => set({ member }))}
        {row(EAR_KINDS.map((k) => ({ id: k, label: EAR_LABEL[k] })), st?.ear, (ear) => set({ ear }))}
        {row(VIEWS, st?.view, (view) => set({ view }))}
        {row(
          [
            { id: 'on', label: 'バティと旅する' },
            { id: 'off', label: '乗り物' },
          ],
          st?.partner === false ? 'off' : 'on',
          (v) => set({ partner: v === 'on' }),
        )}
        {st?.partner !== false && row(Object.keys(PALETTES).map((k) => ({ id: k, label: k })), st?.palette ?? 'rose', (palette) => set({ palette }))}
        {st?.partner !== false && row(FAVS.map((f) => ({ id: f.id, label: f.word })), st?.fav ?? 'takoyaki', (fav) => set({ fav }))}
        {st?.partner !== false && row(EXPRS.map((e) => ({ id: e, label: e })), st?.expr ?? 'normal', (expr) => set({ expr }))}
        {row(
          [
            { id: 'none' as const, label: 'コンテンツなし' },
            { id: 'disc' as const, label: 'コンテンツの円（魔法のサムネイル）' },
          ],
          st?.content ?? 'none',
          (content) => set({ content }),
        )}
        {st?.content === 'disc' &&
          row(
            [
              { id: 'idle' as const, label: 'ふだん' },
              { id: 'preview' as const, label: 'タップ（プレビュー）' },
              { id: 'keep' as const, label: 'ダブルタップ（しまう）' },
            ],
            st?.act ?? 'idle',
            (act) => set({ act }),
          )}
        {st?.content === 'disc' &&
          row(
            [
              { id: '1', label: '1人' },
              { id: '8', label: '8人' },
              { id: '12', label: '12人' },
            ],
            String(st?.n ?? 1),
            (v) => set({ n: Number(v) }),
          )}
        {st?.partner !== false &&
          row(
            [
              { id: 'none' as const, label: 'かざりなし' },
              { id: 'moon' as const, label: '月のしるし' },
              { id: 'sun' as const, label: '太陽のしるし' },
              { id: 'ears' as const, label: 'おそろいの耳' },
              { id: 'nubs' as const, label: 'ちいさなつの' },
            ],
            st?.addon ?? 'none',
            (addon) => set({ addon }),
          )}
        {st?.planet === 'pluto' &&
          row(
            [
              { id: 'face', label: '本に顔あり' },
              { id: 'plain', label: '顔なし' },
            ],
            st?.bookFace ? 'face' : 'plain',
            (v) => set({ bookFace: v === 'face' }),
          )}
        {st?.planet === 'saturn' &&
          row(
            [
              { id: 'match', label: '玉の耳＝同じ耳' },
              { id: 'cat', label: '玉の耳＝ねこ' },
              { id: 'none', label: '玉の耳なし' },
            ],
            st?.ballEars ?? 'match',
            (ballEars) => set({ ballEars }),
          )}
        {st?.planet === 'saturn' &&
          row(
            [
              { id: '0', label: '赤' },
              { id: '3.6', label: '青' },
              { id: '2.2', label: '緑' },
              { id: '4.6', label: '紫' },
            ],
            String(st?.hue ?? 0),
            (h) => set({ hue: Number(h) }),
          )}
      </div>
    </div>
  );
}
