import { describe, expect, it } from 'vitest';
import { blobPath, cannedReply, cloudPath, figureHeight, keyboardReserve, parseLayout, OPENING_LINE, SCRIPT, tailPath, textBase } from './talkLab';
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
  it('opens with exactly やっほ♪なにしたい？, which is spoken without the ♪', () => {
    expect(OPENING_LINE).toBe('やっほ♪なにしたい？');
    expect(SCRIPT[0]).toMatchObject({ kind: 'bati', text: OPENING_LINE });
    expect(spokenText({ kind: 'bati', text: OPENING_LINE }, cleanForSpeech)).toBe('やっほ なにしたい？');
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

import { fitGeometry, insideBase, INSIDE_TEXT_SCALE, parseFit } from './talkLab';
describe('layout 5 fit and text size', () => {
  const o = { w: 1180, stageH: 640, compH: 124, landscape: true, railW: 72, stripH: 64, figW: 380, figH: 300 };
  it('parses the fit', () => { expect(parseFit('overlap')).toBe('overlap'); expect(parseFit('inside')).toBe('inside'); expect(parseFit(null)).toBe('beside'); expect(parseFit('beside')).toBe('beside'); });
  it('both bubbles reach the bottom edge (into the composer band)', () => {
    for (const f of ['overlap', 'inside'] as const) for (const l of [true, false]) {
      const g = fitGeometry(f, { ...o, landscape: l });
      expect(g.bubble.bottom).toBeLessThan(0);
      expect(g.pad.bottom).toBeGreaterThan(0);
    }
  });
  it('overlap: Bati is drawn over the bubble edge; inside: the text starts right of Bati', () => {
    const a = fitGeometry('overlap', o), b = fitGeometry('inside', o);
    expect(a.bubble.left).toBeLessThan(a.bati.left + o.figW);
    expect(a.bubble.left).toBeGreaterThan(a.bati.left);
    expect(b.bubble.left + b.pad.left).toBeGreaterThanOrEqual(b.bati.left + o.figW);
  });
  it('portrait: the text keeps clear of Bati\'s head', () => {
    const g = fitGeometry('inside', { ...o, landscape: false });
    expect(g.pad.bottom).toBeGreaterThan(o.compH + o.figH * 0.6);
  });
  it('text is 0.78 x and never tiny', () => {
    expect(INSIDE_TEXT_SCALE).toBeCloseTo(0.78);
    expect(insideBase(1180, false)).toBeCloseTo(textBase(1180, false) * INSIDE_TEXT_SCALE, 0);
    expect(insideBase(390, true)).toBeGreaterThanOrEqual(17);
  });
});

import { cornerInset, fitBlob, textFits, textMaxWidth } from '../moonchat/bubble';
describe('bubble fits its text', () => {
  // [text width, text height] samples: short, long one line, the 3-line friend example (iPad / phone sizes)
  const samples: [number, number][] = [[120, 42], [520, 44], [330, 130], [240, 120], [280, 150]];
  it('text never touches the edge: clear padding along the axes and corners inside the wobbly shape', () => {
    for (const pad of [20, 22, 28, 30]) for (const [tw, th] of samples) {
      const { w, h } = fitBlob(tw, th, { pad });
      expect(textFits(tw + 2 * pad, th + 2 * pad, w, h)).toBe(true);
      expect(w).toBeGreaterThanOrEqual(tw + 2 * pad); expect(h).toBeGreaterThanOrEqual(th + 2 * pad);
    }
  });
  it('minimum size and the width cap', () => {
    expect(fitBlob(10, 10, { pad: 20, minW: 140, minH: 84 })).toEqual({ w: 140, h: 84 });
    const cap = 700, tw = textMaxWidth(cap, { pad: 30 });
    expect(fitBlob(tw, 60, { pad: 30 }).w).toBeLessThanOrEqual(cap);
  });
  it('a big bubble has a corner inset that keeps a text area inside', () => {
    const w = 900, h = 640, t = cornerInset(w, h);
    expect(t).toBeGreaterThan(20);
    expect(textFits(w - 2 * t, h - 2 * t, w, h)).toBe(true);
  });
  it('layout 5 text areas respect the corner inset', () => {
    const g = fitGeometry('inside', { w: 1180, stageH: 640, compH: 124, landscape: true, railW: 72, stripH: 64, figW: 380, figH: 300 });
    expect(g.pad.top).toBeGreaterThanOrEqual(24); expect(g.pad.right).toBeGreaterThanOrEqual(26);
  });
});

describe('beside (the default fit)', () => {
  const o = { w: 1180, stageH: 640, compH: 124, landscape: true, railW: 72, stripH: 64, figW: 380, figH: 300 };
  it('landscape: the bubble starts right of Bati (no overlap) and stays above the composer', () => {
    const g = fitGeometry('beside', o);
    expect(g.bubble.left).toBeGreaterThanOrEqual(g.bati.left + o.figW);
    expect(g.bubble.bottom).toBeGreaterThanOrEqual(0);
  });
  it('portrait: the bubble ends above Bati\'s head', () => {
    const g = fitGeometry('beside', { ...o, landscape: false, w: 390, figW: 190, figH: 160 });
    expect(g.bubble.bottom).toBeGreaterThanOrEqual(160 + g.bati.bottom);
    expect(g.pad.left).toBeGreaterThanOrEqual(22);
  });
});

import { HUG_P } from '../moonchat/bubble';
describe('hugging bubble with the squarer exponent', () => {
  it('text fits with clear padding', () => {
    for (const [tw, th] of [[120, 42], [234, 130], [204, 120]] as [number, number][]) {
      const { w, h } = fitBlob(tw, th, { pad: 22, p: HUG_P });
      expect(textFits(tw + 44, th + 44, w, h, { p: HUG_P })).toBe(true);
    }
    expect(fitBlob(234, 120, { pad: 22, p: HUG_P }).w).toBeLessThan(fitBlob(234, 120, { pad: 22 }).w);
  });
});
