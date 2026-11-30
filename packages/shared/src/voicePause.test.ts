import { describe, expect, it } from 'vitest';
import { cutPauses, isSung, PAUSE_CUT, pauseText, silences } from './voicePause';
import { speakText, storyVoicePrompt, ttsText } from './storyVoice';

describe('the words sent to a voice: a written pause is at most one 、 (client 2026-11-30)', () => {
  it.each([
    ['そう、、、か。', 'そう、か。'],
    ['{name}、、、か。', '{name}、か。'],
    ['oboloとは、、、', 'oboloとは'],
    ['……ピンポン♪', 'ピンポン♪'],
    ['え……？', 'え？'],
    ['ま、まって………それは', 'ま、まって、それは'],
    ['凍っちゃった……。歌詞は残ってるよ。', '凍っちゃった。歌詞は残ってるよ。'],
    ['ふふ・・・いいね', 'ふふ、いいね'],
    ['あの…、その…', 'あの、その'],
    ['え。。。ほんと', 'え、ほんと'],
    ['ねえ...きいて', 'ねえ、きいて'],
    ['「……うん」', '「うん」'],
  ])('%s → %s', (written, said) => {
    expect(pauseText(written)).toBe(said);
    // idempotent: what is sent once is sent the same again
    expect(pauseText(said)).toBe(said);
  });

  it('a single 、, a name with ・ and a line of nothing but a pause stay as written', () => {
    expect(pauseText('うん、いいよ')).toBe('うん、いいよ');
    expect(pauseText('MIKIE・DRILL')).toBe('MIKIE・DRILL');
    expect(pauseText('……')).toBe('……');
  });

  it('a sung text is never changed', () => {
    expect(isSung('[singing] ら、、、ら')).toBe(true);
    expect(pauseText('[singing] ら、、、ら')).toBe('[singing] ら、、、ら');
  });

  it('ttsText is speakText + the pause rule; speakText itself (the key of every line voice) is unchanged', () => {
    expect(speakText('obolo、、、だよ')).toBe('オボロ、、、だよ');
    expect(ttsText('obolo、、、だよ')).toBe('オボロ、だよ');
    expect(storyVoicePrompt('a bat', undefined, 'そう……か')).toMatch(/\n\nそう、か$/);
  });
});

/** a test voice: `parts` of [seconds, loud?] at 1 kHz */
const RATE = 1000;
function voice(parts: [number, boolean][]): Int16Array {
  const out: number[] = [];
  for (const [sec, loud] of parts) for (let i = 0; i < Math.round(sec * RATE); i++) out.push(loud ? (i % 2 ? 8000 : -8000) : 0);
  return Int16Array.from(out);
}
const sec = (pcm: Int16Array) => pcm.length / RATE;

describe('the sound that comes back: long silences cut, a short breath kept (client 2026-11-30)', () => {
  it('finds the silent stretches', () => {
    expect(silences(voice([[0.5, true], [1, false], [0.5, true]]), RATE)).toEqual([{ from: 500, to: 1500 }]);
  });

  it('a long pause becomes keepSec; the head becomes headKeepSec, the tail tailKeepSec; the words are all kept', () => {
    const v = voice([[0.3, false], [0.5, true], [1.2, false], [0.5, true], [0.8, false]]);
    const cut = cutPauses(v, RATE);
    const expected = PAUSE_CUT.headKeepSec + 0.5 + PAUSE_CUT.keepSec + 0.5 + PAUSE_CUT.tailKeepSec;
    expect(sec(cut)).toBeCloseTo(expected, 1);
    // every loud sample is still there (a crossfade only touches the silence's edge)
    const loud = (p: Int16Array) => p.filter((x) => Math.abs(x) > 4000).length;
    expect(loud(cut)).toBeGreaterThanOrEqual(loud(v) - 4);
  });

  it('a pause shorter than overSec is left as it is', () => {
    const v = voice([[0.5, true], [0.2, false], [0.5, true]]);
    expect(cutPauses(v, RATE)).toBe(v);
  });

  it('all silence (or nothing) is returned as it was, never emptied', () => {
    const s = voice([[1, false]]);
    expect(cutPauses(s, RATE)).toBe(s);
    const none = new Int16Array(0);
    expect(cutPauses(none, RATE)).toBe(none);
  });

  it('cutting twice changes nothing more', () => {
    const once = cutPauses(voice([[0.5, true], [2, false], [0.5, true], [1, false]]), RATE);
    expect(sec(cutPauses(once, RATE))).toBeCloseTo(sec(once), 2);
  });
});
