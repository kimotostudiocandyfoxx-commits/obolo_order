import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { GLOW_REACH, lyricSkins, lyricWays, lyricWaysCss } from './lyricWays';

/**
 * client 2026-12-10: "the blurred glows behind the words are cut off with straight lines". Each word carries an empty
 * box as big as its light (ChatLyric .clTok::after, GLOW_REACH) so no filter, layer or scroll box can cut it. These
 * hold every light the words can cast to that box, and keep the clipping tools out of the words' CSS. (The pixels:
 * scripts/text-clean-check.mjs on /lab/text-clean.)
 */

/** a text-shadow list → each shadow's [x, y, blur] in px at a font size (em offsets scale) */
export function shadowsOf(list: string, fontPx: number): [number, number, number][] {
  const flat = list.replace(/\b(?:rgba?|hsla?|color-mix|var|calc)\([^()]*(?:\([^()]*\)[^()]*)*\)/g, ' ').replace(/#[0-9a-f]{3,8}\b/gi, ' ');
  return flat
    .split(',')
    .map((s) => [...s.matchAll(/(-?\d*\.?\d+)(px|em)?/g)].map((m) => Number(m[1]) * (m[2] === 'em' ? fontPx : 1)))
    .filter((n) => n.length >= 2)
    .map((n) => [n[0], n[1], n[2] ?? 0]);
}

/** how far a shadow list reaches past the glyph box, per side */
export function reachOf(list: string, fontPx: number) {
  const r = { up: 0, down: 0, side: 0 };
  for (const [x, y, b] of shadowsOf(list, fontPx)) {
    r.up = Math.max(r.up, b - y);
    r.down = Math.max(r.down, b + y);
    r.side = Math.max(r.side, b + Math.abs(x));
  }
  return r;
}

/** the room each word's box gives past the glyphs (padding .3em / .16em + GLOW_REACH) */
const roomAt = (fontPx: number) => ({ up: GLOW_REACH.upEm * fontPx + 12 + 0.3 * fontPx, down: GLOW_REACH.px + 0.3 * fontPx, side: GLOW_REACH.px + 0.16 * fontPx });

const COMPONENT = readFileSync(join(__dirname, '../../components/talk/ChatLyric.tsx'), 'utf8');
const declsOf = (css: string) => [...css.matchAll(/text-shadow:\s*([^;}]+)/g)].map((m) => m[1].replace(/!important/, '').trim()).filter((s) => s !== 'none');

describe('every light a lyric word casts fits in its own box', () => {
  // a calm small word to the biggest hit word (46px line × 1.32 slam × the stage's emphasis)
  const SIZES = [16, 26, 46, 70];
  const sources: [string, string][] = [
    ...lyricSkins().filter((s) => s.glow).map((s) => [`skin ${s.id}`, s.glow!.replace(/\bC\b/g, '#fff')] as [string, string]),
    ...lyricWays().flatMap((w) => declsOf(w.css).map((d) => [`entrance ${w.id}`, d] as [string, string])),
    ...declsOf(COMPONENT.slice(COMPONENT.indexOf('const CHAT_LYRIC_CSS'))).map((d) => ['ChatLyric css', d] as [string, string]),
    ['the default glow', '0 0 16px #fff, 0 3px 0 rgba(10,4,20,.55)'],
  ];

  it('reads the lights (the parser sees blurs and em offsets)', () => {
    expect(reachOf('0 0 30px #fff', 20)).toEqual({ up: 30, down: 30, side: 30 });
    expect(reachOf('0 -1em .6em rgba(255,240,190,.35)', 10)).toEqual({ up: 16, down: 0, side: 6 });
    expect(reachOf('0 0 22px color-mix(in srgb, var(--mood) 60%, transparent), .08em 0 #2bf3ff', 50)).toEqual({ up: 22, down: 22, side: 22 });
    expect(sources.length).toBeGreaterThan(15);
  });

  for (const [name, list] of sources)
    it(`${name}: ${list.slice(0, 60)}`, () => {
      for (const px of SIZES) {
        const r = reachOf(list, px), room = roomAt(px);
        expect(r.up, `${name} up at ${px}px`).toBeLessThanOrEqual(room.up);
        expect(r.down, `${name} down at ${px}px`).toBeLessThanOrEqual(room.down);
        expect(r.side, `${name} side at ${px}px`).toBeLessThanOrEqual(room.side);
      }
    });

  it('the words carry that box, and the SFX word and a reflection have theirs', () => {
    expect(COMPONENT).toMatch(/\.clTok::after \{ content: ''; position: absolute; inset: \$\{GLOW_ROOM\.top\} \$\{GLOW_ROOM\.side\} \$\{GLOW_ROOM\.bottom\}/);
    expect(COMPONENT).toMatch(/\.clSfx::after \{ content: ''; position: absolute; inset: -18px/);
    expect(COMPONENT).toMatch(/\.clReflect::after \{/);
    // (the SFX word's own 12px glow + 2px drop)
    expect(reachOf('0 2px 0 rgba(10,4,20,.6), 0 0 12px #fff', 30).down).toBeLessThanOrEqual(18);
  });

  it('nothing that cuts by a straight edge on the words: no clip-path / mask / overflow clip, no filter on a glowing letter', () => {
    const css = lyricWaysCss();
    expect(css).not.toMatch(/clip-path/);
    expect(css).not.toMatch(/mask(-image)?:/);
    expect(css).not.toMatch(/overflow:\s*(hidden|clip)/);
    const own = COMPONENT.slice(COMPONENT.indexOf('const CHAT_LYRIC_CSS'));
    expect(own).not.toMatch(/overflow:\s*(hidden|clip)/);
    // a filter on .clG (inside the word's box, without its room) cuts the word's inherited glow — the bloom is a copy now
    expect(own).not.toMatch(/\.clG \{[^}]*filter/);
    expect(own).not.toMatch(/@keyframes clTrail \{[^}]*filter/);
    // the decorations' masks fade to nothing inside their own boxes (closest-side), never at a box edge
    for (const m of own.matchAll(/(?<!-webkit-)mask-image:\s*([^;]+);/g)) expect(m[1]).toMatch(/closest-side[^)]*transparent 100%\)$/);
  });
});
