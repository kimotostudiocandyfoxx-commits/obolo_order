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
  const [spell, setSpell] = useState<FloatSpell>(() => ({ id: `lab-${kind}-${old ? 'o' : 'n'}`, kind, look: spellLookFor(kind), tags: spellFrom(kind, SAID[kind] ?? 'おまかせ'), removed: [], price: kind === 'novel' ? 0 : kind === 'video' ? 6 : 0.7, have: 136, ...(gold ? { gold: true } : {}) }));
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
          const layout = floatLayout(spell.look, spell.tags, m.w, undefined, old);
          const need = layout.height + (spell.price > 0 ? MANA_H : 0);
          const scale = Math.max(0.6, Math.min(m.w >= 700 ? 1.25 : 1, (bottom - (m.top + 110)) / need));
          return { top: bottom - need * scale, node: <FloatingSpell key={spell.id} spell={spell} layout={layout} cx={b.x} bottom={bottom} bowl={b} scale={scale} onRemove={remove} old={old} /> };
        }}
      />
    </main>
  );
}
