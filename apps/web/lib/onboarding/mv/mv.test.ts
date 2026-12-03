import { existsSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DAY2 } from '../day2';
import { ROCKET_SONG_URL } from '../media';
import { cutAt, cutLook, endAt, endFade, holdAt, isHolding, mvCamera, mvFrame, mvImage, MVS, MV_POSES, overlayPlace, overlaysAt, rollCardAt, skipTo, subtitleAt } from './index';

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

describe('M-R398: the finished Saturn MV (video) plays to its end', () => {
  const sat = MVS.saturn;
  it("has no `end` any more (the old song's 76.3 s outro cut): over at the video's end, 〔スキップ〕 to its baked fade", () => {
    expect(sat.end).toBeUndefined();
    expect(endFade(sat, 80)).toBe(0);
    expect(endAt(sat)).toBe(81.3);
    expect(holdAt(sat)).toBe(81.3);
    expect(skipTo(sat)).toBe(79.9);
  });
  it('carries the spec: 32 subtitles, 7 member cards, 12 places for the user and the inviter', () => {
    expect(sat.subtitles).toHaveLength(32);
    expect(sat.subtitles[0]).toEqual({ s: 0.3, e: 3.0, text: 'ちょっとまってくださーい！' });
    expect(sat.subtitles.at(-1)).toEqual({ s: 73.15, e: 75.6, text: '土星だーーー！' });
    expect(sat.rollCards).toHaveLength(7);
    expect(sat.overlays).toHaveLength(12);
    expect(new Set(sat.overlays!.filter((o) => o.who === 'user').map((o) => o.pose))).toEqual(new Set(['smile', 'run', 'surprised', 'wave', 'dance', 'jump']));
    expect(new Set(sat.overlays!.filter((o) => o.who === 'inviter').map((o) => o.pose))).toEqual(new Set(['dance', 'run', 'cheer', 'jump']));
    for (const o of sat.overlays!) expect(MV_POSES).toContain(o.pose);
    expect(subtitleAt(sat, 20.7)?.text).toBe('土星が大好き！');
    // client 2026-12-03: in 「土星が大好き」 the user (smile) and the inviter (dance) hold the pompoms in their hands
    expect(sat.overlays!.filter((o) => o.hold === 'pompom').map((o) => `${o.who}:${o.pose}`)).toEqual(['user:smile', 'inviter:dance']);
    for (const o of sat.overlays!.filter((x) => x.hold)) expect(sat.subtitles.some((s) => s.text === '土星が大好き！' && o.t0 < s.e + 0.6 && o.t1 > s.s - 0.6)).toBe(true);
    expect(subtitleAt(sat, 12)).toBeNull();
  });
  it('member cards slide in over 0.28 s and fade out over 0.12 s', () => {
    expect(rollCardAt(sat, 9.0)).toBeNull();
    const a = rollCardAt(sat, 9.56)!;
    expect(a.card.name).toBe('サーぽん');
    expect(a.slide).toBe(0);
    expect(rollCardAt(sat, 9.56 + 0.28)!.slide).toBeCloseTo(1);
    expect(rollCardAt(sat, 10.79 - 0.06)!.opacity).toBeCloseTo(0.5);
    expect(rollCardAt(sat, 10.8)!.card.num).toBe('02');
    expect(rollCardAt(sat, 18.2)).toBeNull();
  });
  it("a cut-out stands where the spec puts it and moves with the cut's camera", () => {
    const smile = sat.overlays![0];
    expect(overlayPlace(smile, smile.t0)).toEqual({ x: 0.32, bottom: 0.92, height: 0.5 });
    const end = overlayPlace(smile, smile.t1 - 1e-6)!;
    const cam = mvCamera(1);
    expect(cam.z).toBeCloseTo(1.05);
    expect(end.height).toBeCloseTo(0.5 * 1.05, 4);
    expect(end.x).toBeCloseTo((0.32 - 0.5 + 16 / 1080) * 1.05 + 0.5, 4);
    expect(end.bottom).toBeCloseTo((0.92 - 0.5 + 8 / 1920) * 1.05 + 0.5, 4);
    expect(overlayPlace(smile, smile.t1)).toBeNull();
    // toward grows, fly comes in from nearer the middle
    const run = sat.overlays!.find((o) => o.motion === 'toward')!;
    expect(overlayPlace(run, run.t0)!.height).toBeCloseTo(run.height * 0.94);
    const fly = sat.overlays!.find((o) => o.motion === 'fly')!;
    const f0 = overlayPlace(fly, fly.t0)!;
    expect(f0.height).toBeCloseTo(fly.height * 0.88);
    expect(f0.x).toBeCloseTo(0.5 + (fly.x - 0.5) * 0.92);
  });
  it('no pictures, no cut-outs (the video alone); only the poses there are drawn', () => {
    expect(overlaysAt(sat, 23.5, {})).toEqual([]);
    expect(overlaysAt(sat, 23.5, { user: null, inviter: null })).toEqual([]);
    expect(overlaysAt(sat, 23.5, { user: { smile: 'u.webp' } }).map((c) => c.src)).toEqual(['u.webp']);
    // at 37.6 s the user and the inviter run together: only the inviter's picture exists here
    expect(overlaysAt(sat, 37.6, { inviter: { run: 'i.webp' } }).map((c) => `${c.o.who}:${c.src}`)).toEqual(['inviter:i.webp']);
  });
  it('an MV without an end plays whole, as before', () => {
    expect(endFade(mv, 74)).toBe(0);
    expect(endAt(mv)).toBe(mv.duration);
    expect(skipTo(mv)).toBe(holdAt(mv));
  });
});
