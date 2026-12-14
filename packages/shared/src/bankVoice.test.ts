import { describe, expect, it } from 'vitest';
import { BANK_VOICE_SWITCH_KEY, BankVoiceSpec, bankVoiceOf, bankVoiceOn, decodeBankVoice, DEFAULT_BANK_VOICE, encodeBankVoice } from './bankVoice';
import { SendDachiMessageBody } from './dachiVoice';
import { COSMOS_AFTER_KEY } from './chapters';

describe('声のバンク (stock voices)', () => {
  it('keeps a member’s settings in under 40 characters and reads them back', () => {
    const s = { voice: 'nemu' as const, pitch: 7.5, speed: 1.45, character: -0.3 };
    const e = encodeBankVoice(s);
    expect(e.length).toBeLessThanOrEqual(40);
    expect(decodeBankVoice(e)).toEqual(s);
    expect(bankVoiceOf({ 'sys.bank_style': e })).toEqual(s);
  });
  it('falls back to the default on bad or missing settings', () => {
    expect(bankVoiceOf(null)).toEqual(DEFAULT_BANK_VOICE);
    expect(bankVoiceOf({ 'sys.bank_style': 'nobody:9:9:9' })).toEqual(DEFAULT_BANK_VOICE);
    expect(decodeBankVoice('hoshi:6:2:0')).toBeNull();
    expect(decodeBankVoice('hoshi:11:1.3:0')).toBeNull();
  });
  it('is open for testers who switched it on, after Cosmos, or for everyone by the switch', () => {
    expect(bankVoiceOn({ tester: false, story: {} }, undefined)).toBe(false);
    expect(bankVoiceOn({ tester: true, story: {} }, undefined)).toBe(false);
    expect(bankVoiceOn({ tester: true, story: { [BANK_VOICE_SWITCH_KEY]: '1' } }, undefined)).toBe(true);
    expect(bankVoiceOn({ tester: false, story: { [BANK_VOICE_SWITCH_KEY]: '1' } }, undefined)).toBe(false);
    expect(bankVoiceOn({ tester: false, story: { [COSMOS_AFTER_KEY]: 'true' } }, undefined)).toBe(true);
    expect(bankVoiceOn(null, 'on')).toBe(true);
  });
  it('rides on a typed message, within its limits', () => {
    expect(SendDachiMessageBody.safeParse({ text: 'やっほー', bank: DEFAULT_BANK_VOICE }).success).toBe(true);
    expect(BankVoiceSpec.safeParse({ ...DEFAULT_BANK_VOICE, pitch: 10 }).success).toBe(true);
    expect(BankVoiceSpec.safeParse({ ...DEFAULT_BANK_VOICE, pitch: 10.5 }).success).toBe(false);
  });
});
