'use client';

import { useEffect, useState } from 'react';
import { spellFrom, type SpellKind, type SpellTag } from '@obolo/shared';
import { FloatingSpell, floatLayout, MANA_H, type FloatSpell } from '@/components/atelier/FloatingSpell';
import { spellLookFor } from '@/components/atelier/spellLooks';
import { spellWithout } from '@/components/atelier/spellRemove';
import { TEMPLE_PLATE } from '@/components/atelier/temple';
import { TalkScene, type TalkPerson } from '@/components/talk/TalkScene';
import { castLook } from '@/lib/talk/demoLooks';
import { BATI_COLOR, SELF_COLOR } from '@/lib/talk/looks';

/**
 * /lab/spell-tags — operator page (not linked from the app): the spell's charms over the bowl in {bati}'s temple talk, as
 * the app stages them (client 2026-12-09). `?kind=art|song|video|game|novel`, `?old=1` the 2026-11-25 talismans, `?gold=1`
 * the secret spell; a tap on a × burns that charm away (the lab only drops it locally).
 */

const SAID: Record<string, string> = {
  art: 'マレーシア料理 ナシレマ ラクサ サテー 写真風 にぎやか やわらかい色 自然光 正方形',
  song: '夜っぽいポップな曲 ピアノ やさしい歌声 明るい',
  video: '夏の海 ドローン スローモーション 夕焼け',
  game: '月で宝探し かんたん',
  novel: '魔法学校 主人公は猫 短編',
};

/** words to pad a spell with (?n=), one of each kind of word */
const EXTRA: SpellTag[] = [
  ['夜', 'night', 'theme'], ['きらきら', 'sparkly', 'mood'], ['ゆったり', 'slow', 'tempo'], ['シンセ', 'synth', 'instrument'], ['ささやき声', 'whisper', 'voice'],
  ['水彩', 'watercolor', 'style'], ['群青', 'ultramarine', 'color'], ['月明かり', 'moonlight', 'light'], ['見上げる構図', 'low angle', 'composition'], ['ドリー', 'dolly', 'camera'],
  ['星空', 'starry sky', 'world'], ['旅人', 'traveler', 'hero'], ['短め', 'short', 'length'], ['流れ星', 'shooting star', 'event'], ['8場面', '8 scenes', 'scenes'],
  ['ふわっと切りかえ', 'soft cut', 'transition'], ['歌詞を出す', 'captions', 'caption'], ['ネオン', 'neon', 'color'], ['シティポップ', 'city pop', 'genre'], ['かわいい', 'cute', 'mood'],
].map(([ja, en, group]) => ({ ja, en, group }) as SpellTag);

export default function SpellTagsLabPage() {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  return ready ? <SpellTagsLab /> : <main className="h-svh bg-[#070a22]" />;
}

function SpellTagsLab() {
  const q = new URLSearchParams(window.location.search);
  const kind = (q.get('kind') || 'art') as SpellKind;
  const old = q.get('old') === '1';
  const gold = q.get('gold') === '1';
  const n = Number(q.get('n') || 0);
  const [spell, setSpell] = useState<FloatSpell>(() => {
    const base = spellFrom(kind, SAID[kind] ?? 'おまかせ');
    // ?n=4|9|16: the spell cut or padded to that many words (a long spell's layout)
    const tags = n ? [...base, ...EXTRA.filter((x) => !base.some((b) => b.ja === x.ja))].slice(0, n) : base;
    return { id: `lab-${kind}-${old ? 'o' : 'n'}-${n}`, kind, look: spellLookFor(kind), tags, removed: [], price: kind === 'novel' ? 0 : kind === 'video' ? 6 : 0.7, have: 136, ...(gold ? { gold: true } : {}) };
  });
  // ?cast=<ms>: cast after that long (the charms drawn into the bowl)
  useEffect(() => {
    const ms = Number(q.get('cast') || 0);
    if (!ms) return;
    const id = setTimeout(() => setSpell((s) => ({ ...s, casting: true })), ms);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const remove = (t: SpellTag) => {
    const v = spellWithout(spell.tags, t);
    if (v) setSpell((s) => ({ ...s, tags: v.tags, removed: v.removed }));
  };
  const people: TalkPerson[] = [
    { id: 'bati', name: 'バティ', look: castLook('bati'), color: BATI_COLOR },
    { id: 'me', name: 'ユキ', look: castLook('user'), color: SELF_COLOR, self: true, views: { back: '/talk/user/back.webp' } },
  ];
  return (
    <main className="relative flex h-svh w-full flex-col overflow-hidden bg-[#070a22]" data-testid="spell-lab" data-kind={kind} data-old={old ? '1' : '0'}>
      <TalkScene
        people={people}
        items={[]}
        framing="ots"
        log
        place={TEMPLE_PLATE.src}
        placeAspect={TEMPLE_PLATE.aspect}
        otsAt={0.21}
        otsStand={TEMPLE_PLATE.bati}
        bar={{ title: 'バティ' }}
        stage={(m) => {
          const b = m.at(TEMPLE_PLATE.bowl.u, TEMPLE_PLATE.bowl.v);
          const bottom = Math.min(b.y - TEMPLE_PLATE.bowl.w * m.scale * 0.13, m.w > m.h ? m.h - 190 : Infinity);
          const big = m.w >= 700 ? 1.4 : 1;
          const layout = floatLayout(spell.look, spell.tags, m.w / big, undefined, old);
          const need = layout.height + (spell.price > 0 ? MANA_H : 0);
          const scale = Math.max(0.6, Math.min(big, (bottom - (m.top + 110)) / need));
          return { top: bottom - need * scale, node: <FloatingSpell key={spell.id} spell={spell} layout={layout} cx={b.x} bottom={bottom} bowl={b} scale={scale} onRemove={remove} old={old} /> };
        }}
      />
    </main>
  );
}
