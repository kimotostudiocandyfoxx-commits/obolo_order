import { describe, expect, it } from 'vitest';
import { blobPath, cannedReply, cloudPath, figureHeight, keyboardReserve, parseLayout, SCRIPT, tailPath, textBase } from './talkLab';
import { BATI_PROFILE, BATI_VOICE_ID, cleanForSpeech, pickVoice, profileFor, resolveProfile } from '../moonchat/voice';
import { spokenText } from './talkLab';
import { readWorkCard, toggleSelect, workCardMeta, WORKCARD_MAX } from '../moonchat/workCard';

describe('layout + keyboard', () => {
  it('parses layouts', () => { expect(parseLayout('3')).toBe(3); expect(parseLayout('9')).toBe(5); expect(parseLayout(null)).toBe(5); expect(parseLayout('1')).toBe(1); });
  it('docked keyboard shrinks the viewport', () => { expect(keyboardReserve({ innerH: 1180, vv: { height: 780, offsetTop: 0 }, focused: true })).toBe(400); });
  it('ignores browser bars', () => { expect(keyboardReserve({ innerH: 844, vv: { height: 800, offsetTop: 0 }, focused: false })).toBe(0); });
  it('floating keyboard: focused with no shrink assumes a share', () => { expect(keyboardReserve({ innerH: 820, vv: { height: 820, offsetTop: 0 }, focused: true })).toBe(344); });
  it('fake wins', () => { expect(keyboardReserve({ innerH: 820, vv: null, focused: false, fake: 300 })).toBe(300); });
  it('closed = 0', () => { expect(keyboardReserve({ innerH: 820, vv: { height: 820, offsetTop: 0 }, focused: false })).toBe(0); });
  it('the figure shrinks with the keyboard and never takes over the stage', () => {
    for (const l of [1, 2, 3, 4] as const) {
      const a = figureHeight(l, 600, 820, false), b = figureHeight(l, 250, 820, true);
      expect(b).toBeLessThan(a);
      expect(b).toBeLessThanOrEqual(250 * 0.5);
    }
  });
  it('text is smaller with the keyboard', () => { expect(textBase(390, true)).toBeLessThan(textBase(390, false)); });
});
describe('shapes', () => {
  it('paths are closed and deterministic', () => {
    expect(blobPath(300, 200, { seed: 3 })).toBe(blobPath(300, 200, { seed: 3 }));
    expect(blobPath(300, 200).endsWith('Z')).toBe(true);
    expect(cloudPath(300, 200).startsWith('M')).toBe(true);
    expect(tailPath({ x: 10, y: 0 }, { x: 10, y: 50 }, 30)).toContain('Q');
  });
});
describe('script', () => {
  it('is in time order and has a price then a result', () => {
    for (let i = 1; i < SCRIPT.length; i++) expect(SCRIPT[i].at).toBeGreaterThan(SCRIPT[i - 1].at);
    expect(SCRIPT.some((s) => s.kind === 'price')).toBe(true);
    expect(SCRIPT.some((s) => s.kind === 'result')).toBe(true);
  });
  it('no AI word, no emoji', () => { const all = JSON.stringify(SCRIPT) + cannedReply(0); expect(/AI|ＡＩ|[\u{1F300}-\u{1FAFF}]/u.test(all)).toBe(false); });
  it('canned replies cycle', () => { expect(cannedReply(0)).toBe(cannedReply(4)); expect(cannedReply(-1)).toBeTruthy(); });
});
describe('work card', () => {
  it('selects up to 4', () => {
    let s: string[] = [];
    for (const id of ['a', 'b', 'c', 'd', 'e']) s = toggleSelect(s, id);
    expect(s).toEqual(['a', 'b', 'c', 'd']); expect(s.length).toBe(WORKCARD_MAX);
    expect(toggleSelect(s, 'b')).toEqual(['a', 'c', 'd']);
  });
  it('round-trips through meta and stays a plain work message', () => {
    const m = workCardMeta([{ id: 'w1', title: 'x', kind: 'art', imageUrl: '/a.jpg' }, { id: 'b1', title: 'まとめ', kind: 'bundle', collage: ['/a.jpg'], count: 3 }]);
    expect(m?.workId).toBe('w1');
    expect(readWorkCard(m?.meta)?.items.length).toBe(2);
    expect(readWorkCard({})).toBeNull();
    expect(readWorkCard({ wc: { v: 2, items: [] } })).toBeNull();
    expect(workCardMeta([])).toBeNull();
  });
});

describe('Bati voice', () => {
  it('preset is high, quick and deterministic', () => {
    const p = profileFor(BATI_VOICE_ID);
    expect(p).toEqual(BATI_PROFILE);
    expect(p.pitch).toBeGreaterThanOrEqual(1.8); expect(p.pitch).toBeLessThanOrEqual(2);
    expect(p.rate).toBeGreaterThanOrEqual(1.05); expect(p.rate).toBeLessThanOrEqual(1.15);
    expect(resolveProfile(BATI_VOICE_ID, { bati: { pitch: 5 } }).pitch).toBe(2);
    expect(resolveProfile(BATI_VOICE_ID).female).toBe(true);
  });
  it('prefers a Japanese female voice, falls back to any Japanese voice', () => {
    const vs = [{ name: 'Ichiro', lang: 'ja-JP', voiceURI: 'a' }, { name: 'Kyoko', lang: 'ja-JP', voiceURI: 'b' }, { name: 'Alex', lang: 'en-US', voiceURI: 'c' }];
    expect(pickVoice(vs, profileFor(BATI_VOICE_ID))?.voiceURI).toBe('b');
    expect(pickVoice([vs[0], vs[2]], profileFor(BATI_VOICE_ID))?.voiceURI).toBe('a');
    expect(pickVoice([vs[2]], profileFor(BATI_VOICE_ID))).toBeNull();
  });
  it('only her chat sentences are spoken', () => {
    expect(spokenText({ kind: 'bati', text: 'いいね。ねこを かくよ。' }, cleanForSpeech)).toBe('いいね。ねこを かくよ。');
    expect(spokenText({ kind: 'me', text: 'ねこの え' }, cleanForSpeech)).toBeNull();
    expect(spokenText({ kind: 'price', text: '20マナ' } as never, cleanForSpeech)).toBeNull();
    expect(spokenText({ kind: 'result', text: 'できたよ' } as never, cleanForSpeech)).toBeNull();
    expect(spokenText({ kind: 'bati', text: '   ' }, cleanForSpeech)).toBeNull();
  });
});
