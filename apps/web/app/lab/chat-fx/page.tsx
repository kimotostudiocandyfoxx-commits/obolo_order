'use client';

import type { TalkBeat } from '@obolo/shared';
import { useEffect, useMemo, useState } from 'react';
import { ChatLyric, setLyricLite } from '@/components/talk/ChatLyric';
import { ChatFxLayer } from '@/components/dachi/ChatFx';
import { COMIC_CUTS, type ComicCutKind } from '@/lib/talk/comicCut';
import { LYRIC_FAMILIES, lyricSkins, pickLineStyle, seeded, type LineStyle } from '@/lib/talk/lyricWays';

/**
 * /lab/chat-fx — operator page to look at the 演出つよめ lyric words without a real chat (not linked from the app):
 * a 1:1 talk and a group of three play sample lines that cover every family (joy, a shout, surprise, thanks, tired,
 * laughter, anger, magic, an ordinary line), word by word at the mini voice's pace. `?s=group` the group, `?i=3` start
 * at a line, `?t=900` freeze each line that many ms in (for screenshots), `?gag=0` the gags off.
 */
type Line = { who: string; text: string; beats?: TalkBeat[] };
const PEOPLE: Record<string, { name: string; color: string; x: number }> = {
  me: { name: 'ユキ', color: '#9fb2ff', x: 0.5 },
  a: { name: 'ハル', color: '#f2b85a', x: 0.18 },
  b: { name: 'ミナ', color: '#f59ab8', x: 0.82 },
  c: { name: 'ソラ', color: '#7fe0a8', x: 0.5 },
};
const ONE: Line[] = [
  { who: 'a', text: 'やった！！合格したよ！！', beats: [{ face: 'smile', in: 'slam', shape: 'burst' }, { face: 'smile' }] },
  { who: 'me', text: 'え、まじで！？すごすぎ！', beats: [{ face: 'surprised', in: 'slam' }, { face: 'smile' }] },
  { who: 'a', text: 'ありがとう。ほんとうにうれしい', beats: [{ face: 'shy' }, { face: 'smile' }] },
  { who: 'me', text: 'なるほどね、じゃあ明日いこう！', beats: [{ face: 'normal' }, { face: 'smile', in: 'pop' }] },
  { who: 'a', text: 'それはずこーってなるｗｗ', beats: [{ face: 'smile', in: 'shake' }] },
  { who: 'me', text: 'ムカつく！もう知らない！', beats: [{ face: 'normal', in: 'slam' }, { face: 'normal' }] },
  { who: 'a', text: '月の魔法で、流れ星を見に行こう', beats: [{ face: 'smile' }, { face: 'smile' }] },
  { who: 'me', text: '今日はちょっとつかれた…おやすみ', beats: [{ face: 'sad', in: 'slow' }, { face: 'sad', shape: 'whisper' }] },
  { who: 'a', text: '!!最高!!のライブだったね', beats: [{ face: 'smile', in: 'slam' }] },
  { who: 'me', text: '明日の夜ひま？土星のライブ見に行こうよ。チケットはわたしが取っておくから、駅で待ち合わせしよう', beats: [{ face: 'thinking' }, { face: 'normal' }, { face: 'smile' }] },
];
const GROUP: Line[] = [
  { who: 'a', text: 'みんな！新曲できた！！', beats: [{ face: 'smile', in: 'slam' }, { face: 'smile' }] },
  { who: 'b', text: 'えっ、はやくない！？', beats: [{ face: 'surprised', in: 'slam' }] },
  { who: 'c', text: 'ききたいききたい！', beats: [{ face: 'smile', in: 'shake' }] },
  { who: 'a', text: 'タイトルは「月のうら」だよ', beats: [{ face: 'smile' }] },
  { who: 'b', text: '天才すぎて草ｗｗ', beats: [{ face: 'smile', in: 'shake' }] },
  { who: 'c', text: 'ありがとう、なんか泣けた', beats: [{ face: 'shy', in: 'slow' }] },
  { who: 'a', text: 'ガーン、保存してなかった…', beats: [{ face: 'sad' }, { face: 'sad', in: 'slow' }] },
  { who: 'b', text: 'ずこーーー！！', beats: [{ face: 'surprised', in: 'slam', shape: 'burst' }] },
];
const CPS = 11;

export default function ChatFxLab() {
  const [q, setQ] = useState<URLSearchParams | null>(null);
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    if (p.get('lite') != null) setLyricLite(p.get('lite') === '1');
    setQ(p);
  }, []);
  return q ? <Lab q={q} /> : <main className="min-h-svh bg-[#070a22]" />;
}

function Lab({ q }: { q: URLSearchParams }) {
  const group = q.get('s') === 'group';
  const lines = group ? GROUP : ONE;
  const freeze = q.get('t') != null ? Number(q.get('t')) : null;
  const gag = q.get('gag') !== '0';
  const [i, setI] = useState(() => Math.min(lines.length - 1, Number(q.get('i') ?? 0) || 0));
  const [ms, setMs] = useState(freeze ?? 0);
  const line = lines[i];
  const len = [...line.text.replace(/!!|\*\*|\^\^/g, '')].length;
  useEffect(() => {
    if (freeze != null) return setMs(freeze);
    setMs(0);
    const t0 = performance.now();
    let raf = 0;
    let last = -1;
    const step = (t: number) => {
      const d = t - t0;
      // one update per character (as the mini voice's blips step), not one a frame
      const c = Math.floor((d / 1000) * CPS);
      if (c !== last) (last = c), setMs(d);
      if (d < (len / CPS) * 1000 + 1600) raf = requestAnimationFrame(step);
      else if (q.get('auto') !== '0') setI((k) => (k + 1) % lines.length);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [i, freeze, len, lines.length, q]);
  const shown = Math.floor((ms / 1000) * CPS);
  const prev = i > 0 ? lines[i - 1] : null;
  const alignOf = (who: string) => (!group ? 'center' : PEOPLE[who].x < 0.4 ? 'left' : PEOPLE[who].x > 0.6 ? 'right' : 'center');
  const beatsOf = useMemo(() => (l: Line) => l.beats ?? [{ face: 'normal' as const }], []);
  if (q.get('grid')) return <Grid what={q.get('grid')!} />;
  const cut = q.get('cut') as ComicCutKind | null;
  if (cut && (COMIC_CUTS as readonly string[]).includes(cut))
    return (
      <main className="relative mx-auto min-h-svh max-w-[820px] overflow-hidden bg-[#070a22]" data-testid="chat-fx-lab">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/talk/bg-moon.webp" alt="" className="absolute inset-0 h-full w-full object-cover opacity-80" />
        <ChatFxLayer shot={{ kind: 'cut', style: 'comic', comic: cut, key: cut, who: { name: 'ハル', face: null, stand: q.get('face') ?? '/talk/friend/surprised-pose.webp' }, words: q.get('w') ?? 'ずこーーー！', colour: q.get('c') ?? '#ffb547' }} onDone={() => undefined} />
      </main>
    );
  return (
    <main className="relative mx-auto flex min-h-svh max-w-[820px] flex-col overflow-hidden bg-[#070a22] text-white" data-testid="chat-fx-lab">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/talk/bg-moon.webp" alt="" className="absolute inset-0 h-full w-full object-cover opacity-80" />
      <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-[#070a22] to-transparent" />
      <div className="relative z-10 flex items-center justify-between px-4 pt-4 text-[11px] text-white/60">
        <span>
          {group ? 'グループ' : '1:1'} · {i + 1}/{lines.length}
        </span>
        <span className="flex gap-2">
          <button type="button" className="rounded-full border border-white/30 px-2 py-0.5" onClick={() => setI((k) => (k + lines.length - 1) % lines.length)}>
            ←
          </button>
          <button type="button" className="rounded-full border border-white/30 px-2 py-0.5" onClick={() => setI((k) => (k + 1) % lines.length)}>
            →
          </button>
        </span>
      </div>
      {/* the stage: figures stand in as coloured silhouettes so the words have something to sit by */}
      <div className="relative z-10 mt-auto">
        <div className="pointer-events-none flex flex-col items-center justify-end gap-3 px-[22px] pb-[34svh]">
          {prev && <ChatLyric key={`p${i}`} text={prev.text} beats={beatsOf(prev)} colour={PEOPLE[prev.who].color} name={group ? PEOPLE[prev.who].name : undefined} align={alignOf(prev.who)} faded speaker={prev.who} lineKey={`lab-${group ? 'g' : 'o'}-${i - 1}`} gag={gag} />}
          <ChatLyric key={`l${i}`} text={line.text} beats={beatsOf(line)} shown={shown >= len ? undefined : shown} colour={PEOPLE[line.who].color} name={group ? PEOPLE[line.who].name : undefined} align={alignOf(line.who)} speaker={line.who} lineKey={`lab-${group ? 'g' : 'o'}-${i}`} gag={gag} />
        </div>
        <div className="absolute inset-x-0 bottom-0 flex h-[30svh] items-end justify-around px-6 pb-6">
          {(group ? ['a', 'c', 'b'] : ['me', 'a']).map((w) => (
            <div key={w} className="flex flex-col items-center gap-1" style={{ opacity: line.who === w ? 1 : 0.55, transform: line.who === w ? 'translateY(-6px) scale(1.04)' : 'none', transition: 'all .25s' }}>
              <div className="h-[16svh] w-[22vw] max-w-[120px] rounded-t-full" style={{ background: `linear-gradient(180deg, ${PEOPLE[w].color}, rgba(10,12,40,.9))`, boxShadow: line.who === w ? `0 0 28px ${PEOPLE[w].color}` : 'none' }} />
              <span className="text-[11px] text-white/70">{PEOPLE[w].name}</span>
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}

/** the catalogue: every skin on one word (`?grid=skins`), or one sample line per family (`?grid=families`) */
const FAMILY_LINES: Record<string, string> = {
  punch: '!!いくぞ!!今夜は最高', bright: 'やった！合格したよ！！', electric: 'え、まじで！？', tender: 'ありがとう、泣けた', blue: '今日はつかれた…', comic: 'それはずこーｗｗ', mystic: '月の魔法で流れ星', angry: 'ムカつく！もう知らない！', chill: '明日の夜、ひま？',
};
const FAMILY_BEATS: Record<string, TalkBeat[]> = {
  punch: [{ face: 'smile', in: 'slam', shape: 'burst' }], bright: [{ face: 'smile', in: 'pop' }], electric: [{ face: 'surprised', in: 'slam' }], tender: [{ face: 'shy' }], blue: [{ face: 'sad', in: 'slow', shape: 'whisper' }], comic: [{ face: 'smile', in: 'shake' }], mystic: [{ face: 'smile' }], angry: [{ face: 'normal', in: 'slam' }], chill: [{ face: 'normal' }],
};
function Grid({ what }: { what: string }) {
  const colours = ['#f2b85a', '#f59ab8', '#7fe0a8', '#9fb2ff', '#c9a0ff', '#46d2ff'];
  const cells: { label: string; text: string; style: LineStyle; colour: string; beats?: TalkBeat[] }[] =
    what === 'skins'
      ? lyricSkins().map((sk, k) => {
          const base = pickLineStyle({ text: '最高のライブ！！', gag: true, rand: seeded(k + 1) });
          return { label: sk.id, text: '最高のライブ！！', colour: colours[k % colours.length], style: { ...base, skin: sk.id, ornament: null, sfx: null, hitFx: 'none' } };
        })
      : Object.keys(LYRIC_FAMILIES).map((f, k) => {
          const text = FAMILY_LINES[f] ?? 'ふつうの一言';
          const beats = FAMILY_BEATS[f] ?? [{ face: 'normal' as const }];
          const st = pickLineStyle({ text, beats, shout: text.includes('!!'), gag: true, rand: seeded(11 + k) });
          return { label: `${st.family} · ${st.skin}`, text, colour: colours[k % colours.length], style: st, beats };
        });
  return (
    <main className="relative min-h-svh bg-[#070a22] p-3 text-white" data-testid="chat-fx-grid">
      <style>{`[data-testid=chat-fx-grid] .clBox { font-size: 25px !important; max-width: 46vw; }`}</style>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/talk/bg-moon.webp" alt="" className="fixed inset-0 h-full w-full object-cover opacity-60" />
      <div className="relative grid grid-cols-2 gap-x-2 gap-y-7 pt-6">
        {cells.map((c) => (
          <div key={c.label} className="flex min-h-[120px] flex-col items-center justify-end">
            <ChatLyric text={c.text} beats={c.beats ?? [{ face: 'smile' }]} colour={c.colour} forceStyle={c.style} gag />
            <span className="mt-1 text-[10px] tracking-widest text-white/60">{c.label}</span>
          </div>
        ))}
      </div>
    </main>
  );
}
