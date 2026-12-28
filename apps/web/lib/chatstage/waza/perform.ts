// Chat stage: SINGING WITH STICKERS. The dance is not fixed: the singer may pick any sticker (an emotion, a dance, or a わざ) and a style, or leave it on おまかせ (= the dance chosen by tempo and mood, as before).
// `planPerformance` turns (the song's beat clock, the choice) into a Performance; `performanceAt` is a pure function of (performance, t, level), so the receiver's phone plays exactly what the sender saw:
// the message only carries ids + bpm + seconds.
//   • おまかせ / a dance sticker: the dance loops on the beat for the whole song.
//   • an emotion sticker: its reaction repeats on the beat (every 2 / 4 / 8 beats, whichever first holds the whole reaction) over a light beat bounce.
//   • a わざ (0.4 .. 4 s): INTRO at the start; optionally a FINISH at the end (script flag `finish`, only when the song is long enough); the auto dance in between. A loopable わざ (`loop.beats`) instead
//     REPEATS on the beat grid (the script is stretched to the bar when that is within 0.6x .. 1.7x, else it is played as an intro).
//   • the style applies throughout. The mouth follows the audio level (no held mouth states while singing).
import { add3, REST3 } from '@/lib/chat3d/motion3d';
import { SONG, dancePose, type Dance, type SongPlan } from '@/lib/chatstage/song';
import { marksAt, reactionAt, type Look } from '@/lib/chatstage/sticker3d';
import type { MarkKind } from '@/lib/moonchat/adapter';
import { AUTO_DANCE, resolveSticker } from './catalog';
import { sampleWaza, sfxBetween } from './sample';
import type { ExtraPose, SfxId, WazaFrame, WazaScript } from './types';

export type PerfPlan = Pick<SongPlan, 'beat' | 'seconds' | 'dance'>;
export type PerfChoice = { sticker?: string | null; style?: string | null };
export type Segment = { t0: number; t1: number; what: 'dance' | 'emotion' | 'waza-intro' | 'waza-finish' | 'waza-repeat'; speed: number };
export type Performance = { plan: PerfPlan; style: string; sticker: string; kind: 'auto' | 'dance' | 'emotion' | 'waza'; dance: Dance; look: Look | null; waza: WazaScript | null; segments: Segment[]; /** reaction period of an emotion (s) */ period: number };
export const FADE = 0.3;
const REPEAT_FIT: [number, number] = [0.6, 1.7];
const INTRO_MIN_SPEED = 0.7; const INTRO_MAX_SPEED = 1.5;

export function planPerformance(plan: PerfPlan, choice: PerfChoice = {}): Performance {
  const style = choice.style || 'futsuu'; const id = choice.sticker && choice.sticker !== AUTO_DANCE ? choice.sticker : AUTO_DANCE;
  const r = id === AUTO_DANCE ? null : resolveSticker(id, 'happy'); const end = plan.seconds;
  const base: Performance = { plan, style, sticker: id, kind: 'auto', dance: plan.dance, look: null, waza: null, segments: [{ t0: 0, t1: end, what: 'dance', speed: 1 }], period: 0 };
  if (!r) return base;
  if (r.kind === 'dance') return { ...base, kind: 'dance', dance: r.dance };
  if (r.kind === 'emotion') { const beats = [2, 4, 8].find((n) => n * plan.beat >= r.look.dur + 0.1) ?? 8; const period = beats * plan.beat; const segs: Segment[] = []; for (let t = SONG.leadIn; t < end - 0.3; t += period) segs.push({ t0: t, t1: Math.min(end, t + period), what: 'emotion', speed: 1 }); return { ...base, kind: 'emotion', look: r.look, period, segments: segs.length ? segs : base.segments }; }
  const w = r.waza; const segs: Segment[] = [];
  if (w.loop) {
    const period = w.loop.beats * plan.beat; const sp = w.dur / period;
    if (sp >= REPEAT_FIT[0] && sp <= REPEAT_FIT[1] && end - SONG.leadIn >= period) { for (let t = SONG.leadIn; t + period <= end - 0.2; t += period) segs.push({ t0: t, t1: t + period, what: 'waza-repeat', speed: sp }); return { ...base, kind: 'waza', waza: w, segments: segs }; }
  }
  // intro (and optionally a finish): at normal speed when there is room, a little faster in a short song, skipped when it cannot fit
  const room = end - 0.8; let speed = 1; if (w.dur > room) speed = w.dur / Math.max(0.1, room);
  if (speed > INTRO_MAX_SPEED || room < 0.5) return { ...base, kind: 'waza', waza: w, segments: base.segments };
  speed = Math.max(INTRO_MIN_SPEED <= speed ? speed : 1, 1);
  const len = w.dur / speed; segs.push({ t0: 0, t1: len, what: 'waza-intro', speed });
  if (w.finish && end >= 2 * len + 2) segs.push({ t0: end - 0.1 - len, t1: end - 0.1, what: 'waza-finish', speed });
  return { ...base, kind: 'waza', waza: w, segments: segs };
}

export type PerfFrame = { pose: ExtraPose; marks: WazaFrame['marks']; cam: { follow: number; zoom: number; orbit: number }; /** which part is playing (tests / lab read-out) */ part: Segment['what'] | 'dance' | 'rest' };
const sm = (x: number) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
const mix = (a: ExtraPose, b: ExtraPose, w: number): ExtraPose => {
  const l = (x: number, y: number) => x + (y - x) * w; const ha = a.head ?? { pitch: 0, yaw: 0, roll: 0 }, hb = b.head ?? { pitch: 0, yaw: 0, roll: 0 };
  return { x: l(a.x, b.x), y: l(a.y, b.y), rot: l(a.rot, b.rot), sx: l(a.sx, b.sx), sy: l(a.sy, b.sy), pitch: l(a.pitch, b.pitch), yaw: l(a.yaw, b.yaw), bodyPitch: l(a.bodyPitch ?? 0, b.bodyPitch ?? 0), bodyRoll: l(a.bodyRoll ?? 0, b.bodyRoll ?? 0), head: { pitch: l(ha.pitch, hb.pitch), yaw: l(ha.yaw, hb.yaw), roll: l(ha.roll, hb.roll) } };
};
const REST_FRAME: ExtraPose = { ...REST3, bodyPitch: 0, bodyRoll: 0, head: { pitch: 0, yaw: 0, roll: 0 } };
export type AtOpts = { level?: number; reduced?: boolean; /** +1 / -1: the dance's side (partners alternate) */ side?: number; amp?: number; /** delay (s) of a partner behind the singer */ delay?: number };

/** the whole performance at time t (seconds since the song began). Pure: same inputs, same pose. */
export function performanceAt(p: Performance, t0: number, o: AtOpts = {}): PerfFrame {
  const t = t0 - (o.delay ?? 0); const reduced = !!o.reduced; const level = o.level ?? 0; const side = o.side ?? 1; const amp = o.amp ?? 1; const plan = p.plan;
  const asDance = (d: Dance, a = amp): ExtraPose => ({ ...REST_FRAME, ...dancePose(d, t, plan, level, reduced, side, a) });
  const seg = p.segments.find((s) => t >= s.t0 && t < s.t1 && s.what !== 'dance' && s.what !== 'emotion');
  if (p.kind === 'emotion' && p.look) {
    const s = p.segments.find((q) => t >= q.t0 && t < q.t1); const base = asDance('bounce', amp * 0.35);
    if (!s || t < SONG.leadIn) return { pose: base, marks: [], cam: { follow: 0, zoom: 1, orbit: 0 }, part: 'dance' };
    const tt = t - s.t0; const re = reactionAt(p.look, tt, reduced); const b = add3({ x: base.x, y: base.y, rot: base.rot, sx: base.sx, sy: base.sy, pitch: base.pitch, yaw: base.yaw }, re);
    return { pose: { ...REST_FRAME, ...b }, marks: marksAt(p.look.marks, p.look.dur, tt).map((m) => ({ kind: m.kind, k: m.k, i: m.i, side: (m.i % 2 === 0 ? 1 : -1) as 1 | -1, size: 1 })), cam: { follow: 0, zoom: 1, orbit: 0 }, part: 'emotion' };
  }
  if (p.kind === 'waza' && p.waza) {
    const w = p.waza; let wf: WazaFrame | null = null; let part: PerfFrame['part'] = 'dance';
    if (seg) { wf = sampleWaza(w, t - seg.t0, { reduced, speed: seg.speed, amp: Math.min(1, amp) }); part = seg.what; }
    // the dance between the parts: it fades in after a part ended and out before the next one starts (a part begins and ends at rest, so no pop)
    let dw = 1; for (const q of p.segments) { if (q.what === 'dance' || q.what === 'emotion') continue; if (q.t1 <= t) dw = Math.min(dw, sm((t - q.t1) / FADE)); else if (q.t0 > t) dw = Math.min(dw, 1 - sm((t - (q.t0 - FADE)) / FADE)); }
    const dance = asDance(p.dance); if (!wf) return { pose: mix(REST_FRAME, dance, dw), marks: [], cam: { follow: 0, zoom: 1, orbit: 0 }, part: dw > 0 ? 'dance' : 'rest' };
    return { pose: wf.pose, marks: wf.marks, cam: wf.cam, part };
  }
  return { pose: asDance(p.dance), marks: [], cam: { follow: 0, zoom: 1, orbit: 0 }, part: 'dance' };
}
/** the sound cues crossed between two times of the song (the わざ' cues, at the stretch of their part) */
export function perfSfx(p: Performance, t0: number, t1: number): { id: SfxId; vol: number }[] {
  if (p.kind !== 'waza' || !p.waza) return []; const out: { id: SfxId; vol: number }[] = [];
  for (const s of p.segments) { if (s.what === 'dance' || s.what === 'emotion') continue; if (t1 < s.t0 || t0 > s.t1) continue; for (const c of sfxBetween(p.waza, t0 - s.t0, t1 - s.t0, s.speed)) out.push({ id: c.id, vol: c.vol * 0.7 }); }
  return out;
}
/** the style at time t: throughout the song (a style never changes mid-song) */
export const styleAt = (p: Performance): string => p.style;
/** emotion marks used by a performance, for a quick read-out */
export const perfMarks = (p: Performance): MarkKind[] => p.look?.marks ?? [];
