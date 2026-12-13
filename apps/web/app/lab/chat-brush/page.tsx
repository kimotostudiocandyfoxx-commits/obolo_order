'use client';

/**
 * client 2026-12-13 — 「チャットも筆の世界に」 prototype (lab only; production chat is unchanged).
 * The real TalkScene with synthetic people, plus:
 *  - the big spoken lines (data-testid="log-lyric") in a brush-feel font — ?font=<key> (see FONTS), ?ui=<key> for the rest
 *  - brush effects from components/brush: an ink bloom / one stroke behind each new line, motes around the speaker,
 *    a paint-over sweep when the mood background swaps (?fx=0 turns them off)
 *  - the chat background repainted in the key3 / MISAKO touch (?bg=new; ?bg=old = today's)
 * The 筆 style itself is the real chat's (TalkScene brushOf / brushRoom, components/talk/BrushLyric); this page only swaps the font.
 * /lab/chat-brush?n=1 (a 1:1) · ?n=4 (a group) · ?play=1 lines arrive one after another · ?mood=magic a mood backdrop
 */
import { useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { TalkScene, type TalkItem, type TalkPerson } from '@/components/talk/TalkScene';
import { BeatBackdrop } from '@/components/dachi/BeatLayer';
import { PLACE_ASPECT, PLACE_BG, PLACE_FLOOR } from '@/lib/talk/looks';
import { beatRecipe, type Backdrop } from '@/lib/talk/beatRecipe';
import { BrushLayer, useBrush } from '@/components/brush';

/** the brush-feel Japanese fonts on test (all Google Fonts, SIL Open Font License) — `zen` is today's chat font */
const FONTS: Record<string, { label: string; family: string; weight: number; note: string }> = {
  zen: { label: 'いま（丸ゴシック）', family: "'Zen Maru Gothic'", weight: 700, note: 'Zen Maru Gothic' },
  syuku: { label: '佑字 肅', family: "'Yuji Syuku'", weight: 400, note: 'Yuji Syuku' },
  boku: { label: '佑字 朴', family: "'Yuji Boku'", weight: 400, note: 'Yuji Boku' },
  mai: { label: '佑字 舞', family: "'Yuji Mai'", weight: 400, note: 'Yuji Mai' },
  kurenaido: { label: '禅紅藍堂', family: "'Zen Kurenaido'", weight: 400, note: 'Zen Kurenaido' },
  decol: { label: '解星デコール', family: "'Kaisei Decol'", weight: 700, note: 'Kaisei Decol' },
  b1: { label: 'しっぽり明朝B1', family: "'Shippori Mincho B1'", weight: 800, note: 'Shippori Mincho B1' },
  antique: { label: '禅アンチック', family: "'Zen Antique'", weight: 400, note: 'Zen Antique' },
};
const EXTRA_FONTS = 'https://fonts.googleapis.com/css2?family=Yuji+Syuku&family=Yuji+Boku&family=Yuji+Mai&family=Zen+Kurenaido&display=swap';


const NAMES = ['みお', 'そうた', 'なぎ', 'れん', 'はるか', 'げん', 'ふみ', 'ゆう'];
const COLORS = ['#f2c94c', '#ff6b5b', '#5b8cff', '#b06bff', '#3ccf8e', '#e2553f', '#d9a35b', '#c07bff'];
const SCRIPT: { who: number; text: string }[] = [
  { who: 0, text: 'おはよう、きのうの新曲きいた？' },
  { who: -1, text: 'きいた！サビで鳥肌たった' },
  { who: 1, text: 'わかる、あの転調ずるいよね' },
  { who: 0, text: '今夜、みんなで火星の上映会いこうよ。月の広場で集合して、そのままムーフォーで飛んでいこう' },
  { who: -1, text: 'いく！ぜったい行く！' },
];

function Lab() {
  const q = useSearchParams();
  const n = Math.max(1, Math.min(8, Number(q.get('n') ?? 1)));
  const fontKey = FONTS[q.get('font') ?? ''] ? (q.get('font') as string) : 'syuku';
  const uiKey = FONTS[q.get('ui') ?? ''] ? (q.get('ui') as string) : 'zen';
  const fx = q.get('fx') !== '0';
  const play = q.get('play') === '1';
  const bgNew = q.get('bg') !== 'old';
  const moodQ = q.get('mood') as Backdrop | null;
  const place = n === 1 ? 'moonChat' : 'moonPlaza';
  const F = FONTS[fontKey];
  const U = FONTS[uiKey];

  const others: TalkPerson[] = useMemo(
    () => Array.from({ length: n }, (_, i) => ({ id: `m${i}`, name: NAMES[i % 8], look: { of: `p${(i % 8) + 1}`, stand: `/ac/personas/p${(i % 8) + 1}-stand.webp` }, color: COLORS[i % 8] })),
    [n],
  );
  const me: TalkPerson = useMemo(() => ({ id: 'me', name: 'わたし', look: { of: 'me', stand: '/talk/user/stand.webp' }, color: '#f2d9a8', self: true, views: { back: '/talk/user/back.webp' } }), []);
  const people = useMemo(() => [...others, me], [others, me]);

  // the lines: all at once (a still for the sheet) or one after another (?play=1)
  const [shown, setShown] = useState(play ? 1 : Math.max(1, Math.min(SCRIPT.length, Number(q.get('upto') ?? 3))));
  const [mood, setMood] = useState<Backdrop | null>(moodQ);
  const [sweep, setSweep] = useState(0);
  useEffect(() => {
    if (!play) return;
    const t = setInterval(() => setShown((s) => (s >= SCRIPT.length ? s : s + 1)), 3400);
    return () => clearInterval(t);
  }, [play]);
  // the mood swaps mid-way through the play (client 2026-12-13: never a full-screen sweep any more): at line 4 a calm swap
  // (a soft cross-fade), at line 5 a dramatic one (L3 — the ink paints over the BACKGROUND only, under people and words)
  useEffect(() => {
    if (!play) return;
    if (shown === 4) setMood('magic');
    if (shown === 5) (setMood('celebrate'), setSweep(3));
  }, [play, shown]);

  const items: TalkItem[] = SCRIPT.slice(0, shown).map((l, i) => ({ id: `l${i}`, who: l.who < 0 ? 'me' : `m${Math.min(l.who, n - 1)}`, text: l.text, lyric: true }));
  const last = items[items.length - 1];
  // everyone speaks in 筆 here (?fx=0: the lines as plain lyric words, for the font sheet without effects)
  const brushOf = useMemo(() => Object.fromEntries(people.map((p) => [p.id, true as const])), [people]);
  const speaker = people.find((p) => p.id === last?.who) ?? others[0];

  // the ink bloom and stroke under each new line come from the chat itself (TalkScene's 筆: BrushLyric); this page adds the
  // motes drifting up around the speakers and the paint-over sweep on the mood swap
  const brush = useBrush();
  const root = useRef<HTMLDivElement>(null);
  // (the motes now come from the chat itself: TalkScene's 筆 room — components/talk/BrushRoomMotes)
  // ?mix=1: a mock of "each member picks their own 書体" — two of the speakers write in 佑字 舞 instead of 肅
  const mix = q.get('mix') === '1';
  // ?bw=0.032 — the thickness of the brush words (em); the comparison for the client
  const bw = q.get('bw');

  const ladder = (q.get('ladder') as 'L2' | 'L3' | null) ?? (sweep === 3 ? 'L3' : 'L2');
  const beat = mood ? { key: `b-${mood}`, who: speaker.id, ms: 1e9, recipe: { ...beatRecipe(last?.text ?? '', { level: { show: 'strong', gag: 'strong' }, ladder, rand: () => 0.5 }), ladder, backdrop: { kind: mood, variant: 'a' } } } : null;

  return (
    <div ref={root} className="cb fixed inset-0 flex flex-col bg-black">
      {/* eslint-disable-next-line @next/next/no-page-custom-font */}
      <link href={EXTRA_FONTS} rel="stylesheet" />
      <style>{`
        .cb { font-family: ${U.family}, 'Zen Maru Gothic', sans-serif; }
        .cb [data-testid="log-lyric"], .cb [data-testid="log-lyric"] * { font-family: ${F.family}, 'Shippori Mincho', serif !important; font-weight: ${F.weight} !important; }
        ${bw != null ? `.cb .blBox { --bw: ${Number(bw)}em; }` : ''}
        ${mix ? `.cb [data-ink="${COLORS[1]}"] .blText, .cb [data-ink="${COLORS[1]}"] .blText *, .cb [data-ink="#f2d9a8"] .blText, .cb [data-ink="#f2d9a8"] .blText * { font-family: 'Yuji Mai', serif !important; }` : ''}
      `}</style>
      <div className="relative flex min-h-0 flex-1 flex-col">
        <TalkScene
          people={people}
          items={items}
          framing="ots"
          otsAt={0.46}
          moonLight
          zoomSpeaker
          log
          dock={150}
          place={PLACE_BG[place]}
          brushRoom={bgNew}
          brushOf={brushOf}
          placeAspect={PLACE_ASPECT[place]}
          placeFloor={PLACE_FLOOR[place]}
          group={n >= 2 ? { name: 'みんなの部屋', count: n + 1 } : undefined}
          bar={{ title: n >= 2 ? 'みんなの部屋' : NAMES[0] }}
          behind={beat ? <BeatBackdrop beat={beat} styled={false} brush={bgNew} /> : undefined}
          noMute
        />
        {fx && <BrushLayer ref={brush.ref} planet="moon" zIndex={6} />}
      </div>
      <div className="pointer-events-none absolute left-2 top-[max(52px,env(safe-area-inset-top))] z-[60] rounded bg-black/55 px-2 py-[2px] text-[11px] text-white/85">
        せりふ：{F.label} ／ その他：{U.label}
      </div>
    </div>
  );
}

export default function Page() {
  return (
    <Suspense>
      <Lab />
    </Suspense>
  );
}
