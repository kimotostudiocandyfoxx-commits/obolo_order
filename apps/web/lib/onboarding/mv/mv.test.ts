import { existsSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DAY2 } from '../day2';
import { ROCKET_SONG_URL } from '../media';
import { cutAt, cutLook, endAt, endFade, END_FADE, holdAt, isHolding, mvFrame, mvImage, MVS, skipTo, subtitleAt } from './index';

const mv = MVS.rocket;

describe('the rocket MV as still cuts (M-R358)', () => {
  it('follows the cut list of design/story/rocket-mv.json, with the song on R2', () => {
    expect(mv.src).toBe(ROCKET_SONG_URL);
    expect(ROCKET_SONG_URL).toBe('https://media.obolo.life/story/rocket-mv/rocket-song-v2.mp3');
    expect(mv.duration).toBe(74.68);
    expect(mv.crossfade).toBe(0.4);
    expect(mv.fadeIn).toBe(1);
    expect(mv.cuts.map((c) => c.t)).toEqual([0, 5, 8.3, 12.2, 15.9, 17.7, 19, 20.9, 25, 28.9, 32.9, 37.5]);
    expect(mv.cuts.filter((c) => c.hold).map((c) => c.image)).toEqual(['s29-smile']);
    for (const c of mv.cuts) expect(c.zoom).toHaveLength(2);
    let total = 0;
    for (const c of mv.cuts) {
      const f = `public${mvImage(mv, c.image)}`;
      expect(existsSync(f), f).toBe(true);
      total += statSync(f).size;
    }
    expect(total).toBeLessThan(2_000_000);
  });
  it('the cut on screen at a second', () => {
    expect(cutAt(mv, 0)).toBe(0);
    expect(cutAt(mv, 4.99)).toBe(0);
    expect(cutAt(mv, 5)).toBe(1);
    expect(cutAt(mv, 6)).toBe(1);
    expect(mv.cuts[cutAt(mv, 19.2)].image).toBe('s20-ignite');
    expect(cutAt(mv, 37.4)).toBe(10);
    expect(mv.cuts[cutAt(mv, 40)].image).toBe('s29-smile');
    expect(cutAt(mv, 74)).toBe(11);
  });
  it('cross-fades 0.4 s into each cut, the first out of black over 1 s; flash and shake where marked', () => {
    expect(mvFrame(mv, 0.5)).toMatchObject({ cut: 0, under: null, black: 0.5 });
    expect(mvFrame(mv, 5.2)).toMatchObject({ cut: 1, under: 0 });
    expect(mvFrame(mv, 5.2).alpha).toBeCloseTo(0.5);
    expect(mvFrame(mv, 5.5)).toMatchObject({ cut: 1, under: null, alpha: 1 });
    expect(mvFrame(mv, 19.0).flash).toBe(1);
    expect(mvFrame(mv, 19.25).flash).toBeCloseTo(0.5);
    expect(mvFrame(mv, 19.6).flash).toBe(0);
    expect(mvFrame(mv, 12.5).flash).toBe(0);
    const shook = cutLook(mv, 6, 19.1);
    expect(Math.abs(shook.dx) + Math.abs(shook.dy)).toBeGreaterThan(0);
    expect(cutLook(mv, 6, 20.5)).toMatchObject({ dx: 0, dy: 0 });
    expect(cutLook(mv, 2, 9)).toMatchObject({ dx: 0, dy: 0 });
  });
  it('Ken Burns: each cut moves from its first zoom to its last over its time on screen', () => {
    expect(cutLook(mv, 1, 5).scale).toBeCloseTo(1.0);
    expect(cutLook(mv, 1, 8.7).scale).toBeCloseTo(1.1);
    expect(cutLook(mv, 6, 19).scale).toBeCloseTo(1.1); // the launch pulls back
    const mid = cutLook(mv, 1, 6.85).scale;
    expect(mid).toBeGreaterThan(1.0);
    expect(mid).toBeLessThan(1.1);
    // the held cut zooms until the song's end
    expect(cutLook(mv, 11, 40).scale).toBeLessThan(1.08);
    expect(cutLook(mv, 11, 74.68).scale).toBeCloseTo(1.08);
  });
  it('the subtitles at their seconds (the six lines before the chorus), fading in and out; none in the chorus', () => {
    expect(subtitleAt(mv, 6)).toEqual({ text: '待て　秘密結社', opacity: 1 });
    expect(subtitleAt(mv, 5.0)).toBeNull();
    expect(subtitleAt(mv, 5.31)?.opacity).toBeCloseTo(0.5); // a 0.12 s fade (client 2026-11-29: in time with the voice)
    expect(subtitleAt(mv, 7.36)?.opacity).toBeCloseTo(0.5);
    expect(subtitleAt(mv, 19.5)?.text).toBe('いく');
    expect(subtitleAt(mv, 14)?.text).toBe('やっぱりわたしは　宇宙には行きません');
    for (const t of [21, 25, 30, 37, 40]) expect(subtitleAt(mv, t), String(t)).toBeNull();
  });
  it('holds from 37.5 s: the story goes on over the last picture while the outro plays', () => {
    expect(holdAt(mv)).toBe(37.5);
    expect(isHolding(mv, 37.4)).toBe(false);
    expect(isHolding(mv, 37.5)).toBe(true);
    expect(mvFrame(mv, 40)).toMatchObject({ cut: 11, under: null, alpha: 1, flash: 0 });
    expect(mvFrame(mv, 74)).toMatchObject({ cut: 11 });
  });
  it('day 2: 「…宇宙へ！」 → 〔ロケットに乗る〕 → the MV → KIMORIN over the outro → 「おや…」 (no wait for its end: it fades under the landing, client 2026-11-30) → 〔月に着いた〕', () => {
    const at = (f: (s: (typeof DAY2)[number]) => boolean) => DAY2.findIndex(f);
    const go = at((s) => s.t === 'say' && s.text === 'それでは、{name}とKIMORINも行ってこい。');
    const act = at((s) => s.t === 'action' && s.label === 'ロケットに乗る');
    const m = at((s) => s.t === 'mv');
    const end = at((s) => s.t === 'say' && s.text === 'おや、もう月についたみたいですね');
    expect(go).toBeGreaterThan(-1);
    expect(act).toBeGreaterThan(go);
    expect(DAY2[m]).toEqual({ t: 'mv', id: 'rocket' });
    expect(m).toBeGreaterThan(act);
    expect(DAY2.slice(m + 1, end)).toEqual([
      { t: 'say', who: 'KIMORIN', text: 'ロケットの中、広すぎませんか？　2人で乗るのもったいないですよ。' },
      { t: 'say', who: 'KIMORIN', text: 'みてください、、、なんと、、美しい、、、。' },
    ]);
    expect(DAY2.some((s) => s.t === 'mvend')).toBe(false);
    const moon = at((s) => s.t === 'caption' && s.text === '月に着いた');
    expect(moon).toBeGreaterThan(end);
    // no music step, film or old launch steps between the button and the Moon: the song is the music
    // only the fade of the music into the black before the song (client 2026-11-29: fade to black, 2 s, then the MV)
    expect(DAY2.slice(act, moon).some((s) => (s.t === 'bgm' && s.track !== null) || s.t === 'film' || s.t === 'bgvideo')).toBe(false);
    expect(DAY2.slice(act + 1, m)).toEqual([{ t: 'sprite', image: null }, { t: 'bgm', track: null, fade: 0.8 }, { t: 'black', fade: 0.8 }, { t: 'wait', s: 2 }]);
  });
});

describe('M-R395: the Saturn MV stops at the outro', () => {
  const sat = MVS.saturn;
  it('fades picture and song out from 76.3 s (after 「土星だーーー！」) and is over once faded', () => {
    expect(sat.end).toBe(76.3);
    expect(endFade(sat, 70)).toBe(0);
    expect(endFade(sat, 76.3)).toBe(0);
    expect(endFade(sat, 76.3 + END_FADE / 2)).toBeCloseTo(0.5);
    expect(endFade(sat, 80)).toBe(1);
    expect(endAt(sat)).toBeCloseTo(76.3 + END_FADE);
    // no hold cut: the story goes on when the fade is over; 〔スキップ〕 jumps to the fade's start
    expect(holdAt(sat)).toBeCloseTo(76.3 + END_FADE);
    expect(skipTo(sat)).toBe(76.3);
  });
  it('an MV without an end plays whole, as before', () => {
    expect(endFade(mv, 74)).toBe(0);
    expect(endAt(mv)).toBe(mv.duration);
    expect(skipTo(mv)).toBe(holdAt(mv));
  });
});
