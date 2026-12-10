'use client';

import type { TalkBeat } from '@obolo/shared';
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { ChatLyric, setLyricLite } from '@/components/talk/ChatLyric';
import { DIRECTOR_FONTS, LETTERS, type Cut } from '@/lib/talk/director';
import { LYRIC_FAMILIES, lyricSkins, lyricWays, pickLineStyle, seeded, type LineStyle } from '@/lib/talk/lyricWays';

/**
 * /lab/text-clean — the clean-text matrix (client 2026-12-10: "glows behind the words are cut off with straight
 * lines"). Not linked from the app. Every cell is one lyric line on its own, far enough from the next that no glow
 * reaches it, so scripts/text-clean-check.mjs can pause the animations at any instant, screenshot each cell and scan
 * the light around the letters for hard straight cut-offs.
 *
 *  ?set=ways&skin=<id>   every entrance on one skin (plain words + a shouted hit word)
 *  ?set=looks&skin=<id>  every display font × the emphasis looks (peak 3D, bloom + particles, water reflection, the
 *                        faded line, a long wrapping line, kana / kanji / latin)
 *  ?set=sfx              the SFX word per family, and the art pack's lettering (ink + magic) over the stage
 *  &bg=photo             the stage photo instead of the flat test colour
 *  &log=1                each line at the bottom of a scrolling log like the talk's (TalkScene TalkLog: a scroll box
 *                        that clips, its top faded, 34 px under the newest line) — the line's light must fit inside it
 */
type CellCut = NonNullable<Parameters<typeof ChatLyric>[0]['cut']>;
type CellDef = { id: string; text: string; style: LineStyle; colour: string; beats?: TalkBeat[]; cut?: CellCut; faded?: boolean; align?: 'left' | 'right' | 'center' };

const COLOURS = ['#f2b85a', '#f59ab8', '#7fe0a8', '#9fb2ff', '#c9a0ff', '#46d2ff'];
const FONTS = [...new Set(Object.values(DIRECTOR_FONTS).flat())];
const TAIL = ", 'M PLUS Rounded 1c', 'Hiragino Maru Gothic ProN', sans-serif";

const baseStyle = (skin: string, k: number): LineStyle => ({
  ...pickLineStyle({ text: '最高のライブ！！', gag: true, rand: seeded(k + 1) }),
  skin,
  ornament: null,
  sfx: null,
  hitFx: 'none',
  hold: null,
});

function waysCells(skin: string): CellDef[] {
  return lyricWays().map((w, k) => ({
    id: `${skin}·${w.id}`,
    text: '!!最高!!のライブ、ありがと',
    colour: COLOURS[k % COLOURS.length],
    beats: [{ face: 'smile', in: 'slam' }],
    style: { ...baseStyle(skin, k), base: [w.id, w.id], hit: w.id },
  }));
}

const strong = (font: string, o: Partial<CellCut> = {}): CellCut => ({ font: font + TAIL, physics: 'none', extrude: false, reflect: false, punch: null, letter: null, family: 'bright', mood: 'joy' as Cut['mood'], tone: null, peak: false, level: 'strong', ...o });

function looksCells(skin: string): CellDef[] {
  const out: CellDef[] = [];
  FONTS.forEach((f, k) => {
    const st = { ...baseStyle(skin, k), base: ['pop', 'pop'] as [string, string], hit: 'pop' };
    const name = f.replace(/'/g, '');
    const colour = COLOURS[k % COLOURS.length];
    out.push({ id: `${skin}·${name}·peak3d`, text: '!!最高!!の夜だ！', colour, beats: [{ face: 'smile', in: 'slam' }], style: { ...st, peak: true }, cut: strong(f, { extrude: true, peak: true, punch: '最高' }) });
    out.push({ id: `${skin}·${name}·reflect`, text: 'ありがとう、ほんとうに', colour, style: st, cut: strong(f, { reflect: true, level: 'normal' }) });
    out.push({ id: `${skin}·${name}·long`, text: '明日の夜ひま？土星のライブ見に行こうよ。チケットはわたしが取っておくから、駅で待ち合わせ', colour, style: st, cut: strong(f, { level: 'calm' }) });
    out.push({ id: `${skin}·${name}·mixed`, text: 'ぎゃー！ＯＢＯＬＯ漢字かんじ Wow ｗｗ', colour, style: st, cut: strong(f, { physics: 'bounce' }) });
  });
  out.push({ id: `${skin}·faded`, text: 'さっきの一言、もう一回', colour: COLOURS[0], style: baseStyle(skin, 0), faded: true });
  return out;
}

function sfxCells(): CellDef[] {
  return Object.values(LYRIC_FAMILIES).flatMap((fam, k) =>
    (fam.sfx ?? []).map((word, j) => ({
      id: `sfx·${fam.id}·${word}`,
      text: '!!やった!!',
      colour: COLOURS[(k + j) % COLOURS.length],
      beats: [{ face: 'smile' as const, in: 'slam' as const }],
      style: { ...baseStyle(fam.skins[j % fam.skins.length], k), family: fam.id, sfx: word, peak: true, base: ['pop', 'pop'] as [string, string], hit: 'pop' },
    })),
  );
}

export default function TextCleanLab() {
  const [q, setQ] = useState<URLSearchParams | null>(null);
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    if (p.get('lite') != null) setLyricLite(p.get('lite') === '1');
    setQ(p);
  }, []);
  if (!q) return <main className="min-h-svh bg-[#1d2148]" />;
  const set = q.get('set') ?? 'ways';
  const skin = q.get('skin') ?? lyricSkins()[0].id;
  const photo = q.get('bg') === 'photo';
  const log = q.get('log') === '1';
  const cells = set === 'looks' ? looksCells(skin) : set === 'sfx' ? sfxCells() : waysCells(skin);
  return (
    <main className="relative min-h-svh text-white" style={{ background: '#1d2148' }} data-testid="text-clean" data-set={set}>
      {/* the flat test colour is mid-dark on purpose: both a bright glow and a dark shadow read against it */}
      {photo && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src="/talk/bg-moon.webp" alt="" className="fixed inset-0 h-full w-full object-cover" />
      )}
      <div className="relative grid gap-x-4 px-3 py-10" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', rowGap: log ? 240 : 64 }}>
        {/* (in the log the check looks under each box: a 3× word arriving in the cell below must not reach up into it) */}
        {cells.map((c) => (
          <div key={c.id} className="flex flex-col items-center justify-end" style={{ minHeight: 150, paddingTop: 60 }} data-cell={c.id}>
            {log ? (
              <LogBox>
                <ChatLyric text={c.text} beats={c.beats ?? [{ face: 'smile' }]} colour={c.colour} forceStyle={c.style} cut={c.cut} faded={c.faded} align={c.align ?? 'center'} gag />
              </LogBox>
            ) : (
              <ChatLyric text={c.text} beats={c.beats ?? [{ face: 'smile' }]} colour={c.colour} forceStyle={c.style} cut={c.cut} faded={c.faded} align={c.align ?? 'center'} gag />
            )}
            <span className="mt-6 text-[10px] tracking-widest text-white/50">{c.id}</span>
          </div>
        ))}
      </div>
      {set === 'sfx' && (
        <div className="relative grid gap-4 px-3 pb-16" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))' }}>
          {(['ink', 'magic'] as const).flatMap((style) =>
            LETTERS.map((id) => (
              <div key={`${style}-${id}`} className="relative" style={{ aspectRatio: '1.6', background: photo ? 'transparent' : '#2a2f5e' } as CSSProperties} data-cell={`letter·${style}·${id}`} data-letter={style}>
                {/* the same blend the stage uses (StageFx LetterSlam): magic is screened, ink keeps its alpha */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/talk/sfx/${style}-${id}.webp`} alt="" className="absolute inset-0 m-auto block w-[86%]" style={{ mixBlendMode: style === 'magic' ? 'screen' : 'normal', rotate: '-6deg', top: 0, bottom: 0 }} />
              </div>
            )),
          )}
        </div>
      )}
    </main>
  );
}

/** the talk log's box (TalkScene TalkLog), scrolled to the newest: a scroll box clips whatever paints past its edge */
const LOG_MASK = 'linear-gradient(to bottom, transparent 0, rgba(0,0,0,.25) max(8px, calc(9% - 12px)), #000 max(28px, calc(34% - 40px)))';
function LogBox({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const end = () => el.scrollTo({ top: el.scrollHeight });
    end();
    const ro = new ResizeObserver(end);
    ro.observe(el.firstElementChild as Element);
    return () => ro.disconnect();
  }, []);
  return (
    <div className="relative w-full" style={{ height: 300, marginBottom: 70 }}>
      <div ref={ref} className="no-scrollbar absolute inset-0 overflow-y-auto overscroll-contain px-4" style={{ WebkitMaskImage: LOG_MASK, maskImage: LOG_MASK }} data-log>
        <div className="flex min-h-full flex-col justify-end gap-2.5 pt-[30%]" style={{ paddingBottom: 34 }}>
          <div className="flex flex-col">{children}</div>
        </div>
      </div>
    </div>
  );
}
