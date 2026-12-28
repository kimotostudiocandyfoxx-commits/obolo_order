import { describe, expect, it } from 'vitest';
import { SONG, planSong } from '@/lib/chatstage/song';
import { AUTO_DANCE, danceId, kindOf, oldSlotFor, resolveSticker } from './catalog';
import { WAZA_LIST, wazaOf } from './library';
import { buildMeta, parseMeta, playOf } from './message';
import { perfSfx, planPerformance, performanceAt } from './perform';

const song = (lyrics = 'つきの ひかりが ゆれている\nみんなで うたおう ラララ') => planSong(lyrics);
const mag = (p: ReturnType<typeof performanceAt>['pose']) => Math.abs(p.x) + Math.abs(p.y) + Math.abs(p.sx - 1) + Math.abs(p.sy - 1) + Math.abs(p.rot) + Math.abs(p.bodyPitch ?? 0);

describe('sticker kinds', () => {
  it('three kinds resolve; unknown ids fall back to the emotion of the message', () => {
    expect(kindOf('happy')).toBe('emotion'); expect(kindOf('banzai')).toBe('emotion'); expect(kindOf('dance-spin')).toBe('dance'); expect(kindOf('jump-dogeza')).toBe('waza'); expect(kindOf(AUTO_DANCE)).toBe('dance'); expect(kindOf('whatever')).toBe('emotion');
    expect(resolveSticker('jump-dogeza').kind).toBe('waza'); expect(resolveSticker('dance-pop')).toMatchObject({ kind: 'dance', dance: 'pop' });
    expect(resolveSticker('future-waza', 'sad')).toMatchObject({ kind: 'emotion', id: 'sad' }); expect(resolveSticker(undefined).kind).toBe('emotion'); expect(resolveSticker('dance-nope').kind).toBe('emotion');
  });
  it('an old client plays the emotion slot of a わざ / dance', () => { expect(oldSlotFor('jump-dogeza')).toBe('sad'); expect(oldSlotFor('banzai')).toBe('banzai'); expect(oldSlotFor('dance-spin')).toBe('happy'); });
});
describe('old ids keep working (sticker3d mapping)', () => {
  it('every old pack id and emotion slot resolves exactly as lookOf did, to an emotion', async () => {
    const { PACK_LOOKS, EMOTION_LOOKS, lookOf } = await import('@/lib/chatstage/sticker3d');
    for (const id of [...Object.keys(PACK_LOOKS), ...Object.keys(EMOTION_LOOKS)]) { const r = resolveSticker(id); expect(r.kind, id).toBe('emotion'); if (r.kind === 'emotion') expect(r.look).toBe(lookOf(id)); }
  });
});
describe('message meta (style x sticker)', () => {
  it('stores {style, sticker} + the old slot; ふつう is never stored', () => {
    expect(buildMeta({ sticker: 'jump-dogeza', style: 'chibi', mood: 'joy' })).toEqual({ v: 2, mood: 'joy', slot: 'sad', sticker: 'jump-dogeza', style: 'chibi' });
    expect(buildMeta({ sticker: 'happy', style: 'futsuu' }).style).toBeUndefined();
  });
  it('parses tolerantly: unknown / garbage fields are dropped, new fields never break an old message', () => {
    expect(parseMeta(null)).toEqual({}); expect(parseMeta({ slot: 'happy', mood: 'joy' })).toEqual({ slot: 'happy', mood: 'joy' }); expect(parseMeta({ sticker: 'Bad Id!', style: 5, extra: 1 })).toEqual({});
    expect(parseMeta({ song: { bpm: 5, seconds: 3 } }).song).toBeUndefined(); expect(parseMeta({ song: { v: 1, bpm: 110, seconds: 12, perf: { sticker: 'dance-spin', style: 'muki' } } }).song?.perf).toEqual({ sticker: 'dance-spin', style: 'muki' });
  });
  it('receiver: unknown sticker -> the old slot; unknown / test style without the flag -> ふつう', () => {
    expect(playOf({ sticker: 'brand-new-waza', slot: 'sad', style: 'muki' }).sticker).toMatchObject({ kind: 'emotion', id: 'sad' }); expect(playOf({ sticker: 'brand-new-waza', style: 'muki' }).style.id).toBe('futsuu');
    expect(playOf({ sticker: 'jump-dogeza', style: 'muki' }, { testStyles: true }).style.id).toBe('muki'); expect(playOf({ sticker: 'jump-dogeza' }).sticker.kind).toBe('waza'); expect(playOf({}).sticker.kind).toBe('emotion');
  });
});
describe('singing with stickers', () => {
  it('おまかせ keeps the auto dance (the same as before); a dance sticker overrides it', () => {
    const s = song(); expect(planPerformance(s, {}).dance).toBe(s.dance); expect(planPerformance(s, { sticker: AUTO_DANCE }).kind).toBe('auto'); const d = planPerformance(s, { sticker: danceId('spin') }); expect(d.kind).toBe('dance'); expect(d.dance).toBe('spin');
  });
  it('a dance loops for the whole song', () => { const s = song(); const p = planPerformance(s, { sticker: 'dance-bounce' }); for (let t = SONG.leadIn + 0.3; t < s.seconds; t += 0.9) expect(performanceAt(p, t, { level: 0.8 }).part).toBe('dance'); expect(mag(performanceAt(p, SONG.leadIn + s.beat * 0.5).pose)).toBeGreaterThan(0.01); });
  it('an emotion sticker repeats its reaction on the beat over a light bounce', () => {
    const s = song(); const p = planPerformance(s, { sticker: 'happy' }); expect(p.kind).toBe('emotion'); expect(p.segments.length).toBeGreaterThan(1); expect(p.segments.every((x) => { const r = (x.t0 - SONG.leadIn) % p.period; return r < 1e-6 || p.period - r < 1e-6; })).toBe(true);
    const a = performanceAt(p, p.segments[0].t0 + 0.3), b = performanceAt(p, p.segments[1].t0 + 0.3); expect(a.part).toBe('emotion'); expect(a.pose.y).toBeCloseTo(b.pose.y, 6); expect(a.marks.length).toBeGreaterThan(0);
  });
  it('a わざ is an INTRO at the start, then the dance (faded in), and a FINISH at the end when the script allows and the song is long enough', () => {
    const s = song('あいうえお かきくけこ さしすせそ たちつてと\nなにぬねの はひふへほ まみむめも やゆよ'); expect(s.seconds).toBeGreaterThan(14); const w = wazaOf('spin-pose')!; const p = planPerformance(s, { sticker: 'spin-pose' });
    expect(p.segments.map((x) => x.what)).toEqual(['waza-intro', 'waza-finish']); expect(p.segments[0]).toMatchObject({ t0: 0, t1: w.dur, speed: 1 }); expect(p.segments[1].t1).toBeLessThanOrEqual(s.seconds); expect(p.segments[1].t0).toBeGreaterThan(w.dur + 1);
    expect(performanceAt(p, 1).part).toBe('waza-intro'); expect(performanceAt(p, w.dur + 2).part).toBe('dance'); expect(performanceAt(p, p.segments[1].t0 + 1).part).toBe('waza-finish');
    // rests between: right after the intro the dance has not faded in yet (no pop), well after it is full
    const just = performanceAt(p, w.dur + 0.02).pose, later = performanceAt(p, w.dur + 2).pose; expect(mag(just)).toBeLessThan(0.05); expect(mag(later)).toBeGreaterThan(mag(just));
    const nofin = planPerformance(s, { sticker: 'jump-dogeza' }); expect(nofin.segments.map((x) => x.what)).toEqual(['waza-intro']); // no `finish` flag
  });
  it('a loopable わざ repeats on the beat grid, stretched to fit; a short song plays it once or skips it', () => {
    const s = song(); const p = planPerformance(s, { sticker: 'guts' }); expect(p.segments.every((x) => x.what === 'waza-repeat')).toBe(true); expect(p.segments.length).toBeGreaterThanOrEqual(2);
    for (const x of p.segments) { expect(x.t1 - x.t0).toBeCloseTo(4 * s.beat, 6); expect(x.speed).toBeGreaterThanOrEqual(0.6); expect(x.speed).toBeLessThanOrEqual(1.7); expect((x.t0 - SONG.leadIn) / s.beat % 4).toBeCloseTo(0, 6); }
    const tiny = planSong('あ'); const pt = planPerformance(tiny, { sticker: 'jump-dogeza' }); expect(['waza-intro']).toContain(pt.segments[0].what === 'dance' ? 'waza-intro' : pt.segments[0].what); if (pt.segments[0].what !== 'dance') expect(pt.segments[0].speed).toBeLessThanOrEqual(1.5);
  });
  it('is deterministic and symmetric: the receiver sees the same performance (pure function of ids + the beat clock)', () => {
    const msg = { bpm: 112, seconds: 14.2 }; const plan = { beat: 60 / msg.bpm, seconds: msg.seconds, dance: 'bounce' as const };
    for (const id of ['jump-dogeza', 'happy', 'dance-wave', AUTO_DANCE, 'guts']) { const a = planPerformance(plan, { sticker: id, style: 'muki' }), b = planPerformance(plan, { sticker: id, style: 'muki' }); expect(a).toEqual(b); for (let t = 0; t < msg.seconds; t += 0.37) expect(performanceAt(a, t, { level: 0.5 })).toEqual(performanceAt(b, t, { level: 0.5 })); }
  });
  it('the style applies throughout, whatever the sticker', () => { const s = song(); for (const id of [AUTO_DANCE, 'happy', 'dance-spin', 'spin-pose']) expect(planPerformance(s, { sticker: id, style: 'chibi' }).style).toBe('chibi'); expect(planPerformance(s, {}).style).toBe('futsuu'); });
  it('every わざ plays inside a song without leaving the bounds, with every dance underneath', () => {
    for (const w of WAZA_LIST) for (const bpm of [84, 112, 150]) { const plan = { beat: 60 / bpm, seconds: 18, dance: 'wave' as const }; const p = planPerformance(plan, { sticker: w.id }); for (let t = 0; t < plan.seconds; t += 0.05) { const f = performanceAt(p, t, { level: 0.7 }).pose; expect(Math.abs(f.x), `${w.id}@${bpm}`).toBeLessThanOrEqual(0.5); expect(f.y).toBeGreaterThanOrEqual(-0.001); expect(f.y).toBeLessThanOrEqual(1.15); } }
  });
  it('reduced motion keeps every part small', () => { const s = song(); const p = planPerformance(s, { sticker: 'jump-dogeza' }); let m = 0; for (let t = 0; t < 4; t += 0.05) m = Math.max(m, performanceAt(p, t, { reduced: true }).pose.y); expect(m).toBeLessThan(0.3); });
  it('sound cues of a わざ fire in its parts, quieter than alone', () => { const s = song(); const p = planPerformance(s, { sticker: 'jump-dogeza' }); const c = perfSfx(p, 1.9, 2.2); expect(c.map((x) => x.id)).toEqual(['thud']); expect(c[0].vol).toBeLessThan(1); expect(perfSfx(planPerformance(s, { sticker: 'happy' }), 0, 20)).toEqual([]); });
  it('a partner delay shifts the pose in time', () => { const p = planPerformance({ beat: 0.5, seconds: 14, dance: 'bounce' }, { sticker: 'dance-bounce' }); expect(performanceAt(p, 3, { delay: 0.12 }).pose).toEqual(performanceAt(p, 2.88).pose); });
});
