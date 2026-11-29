import { BATI_VOICE_EXPLAIN, BATI_VOICE_TARGET_SECONDS, CONSENT_POINTS } from '@obolo/shared';
import { describe, expect, it } from 'vitest';
import { DAY1 } from './day1';
import { DAY2 } from './day2';
import { afterTake, ringDash, ringProgress } from './eggVoice';

describe('たまごに声を聞かせる (D03-S005, M-R246 / M-R247)', () => {
  it('the ring fills with the length spoken: half at 5 s, full at 10 s, never past full', () => {
    expect(BATI_VOICE_TARGET_SECONDS).toBe(10);
    expect(ringProgress(5)).toBe(0.5);
    expect(ringProgress(14)).toBe(1);
    expect(ringDash(5, 100)).toBe('50.00 100.00');
  });

  it('let go too soon → more (appended); full → on', () => {
    expect(afterTake(3.2)).toBe('short');
    expect(afterTake(3.2 + 6.9)).toBe('full');
  });

  it('day 2 (M-R361, client 2026-11-29): no voice-taking — {bati} speaks in its chosen voice and never learns {name}\'s', () => {
    expect(DAY2.some((s) => s.t === 'eggvoice')).toBe(false);
    expect(DAY2.some((s) => s.t === 'say' && (s.text.includes('声を、聞かせてやれ') || s.text.includes('の声、おぼえたよ')))).toBe(false);
  });
  it('M-R250 / M-R334: under 13 the photo passage is skipped — OBOLON asks for the wished look instead (the branch f_media no)', () => {
    const b = DAY2.find((s) => s.t === 'branch' && s.key === 'f_media') as Extract<(typeof DAY2)[number], { t: 'branch' }>;
    expect(b.cases.no).toBe('look-wish');
    const at = (id: string) => DAY2.findIndex((s) => s.t === 'label' && s.id === id);
    const photo = DAY2[at('look-photo') + 1];
    expect(photo).toEqual({ t: 'say', who: 'OBOLON', text: 'まず、、、{name}の姿を、器の水に映せ。' });
    expect(DAY2[at('look-photo') + 2]).toEqual({ t: 'goto', id: 'look-make' });
    expect(DAY2[at('look-wish') + 1]).toEqual({ t: 'say', who: 'OBOLON', text: '、、、器の水に、なりたい姿を、思い浮かべろ。' });
    expect(DAY2.slice(at('look-make')).find((s) => s.t === 'pick4')).toBeTruthy();
  });

  it('day 1 asks for no photo and no voice registration (dictated answers only)', () => {
    const asks = DAY1.filter((s) => ['look', 'pick4', 'evolve', 'eggvoice', 'dachivoice', 'atelier', 'egg'].includes(s.t));
    expect(asks).toEqual([]);
    expect(JSON.stringify(DAY1)).not.toMatch(/写真|録音|声の登録/);
  });

  it('the start-of-app agreement says what photos and voice are for, and that they can be deleted', () => {
    const all = CONSENT_POINTS.join('');
    expect(all).toContain('利用規約');
    expect(all).toContain('プライバシーポリシー');
    // M-R342: the voice is for the ダチ voice messages and the words said, not for {bati}'s voice
    expect(all).toMatch(/写真は、あなたの姿を作るためだけ/);
    expect(all).toContain('ダチへの声メッセージ');
    expect(all).toContain('相方（バティ）の声を作るためには使いません');
    expect(all).toContain('ほかのことには使いません');
    expect(all).toContain('設定からいつでも消せます');
  });
});
