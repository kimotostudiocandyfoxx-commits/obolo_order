import { describe, expect, it } from 'vitest';
import { START, flow } from './flow';
describe('flow', () => {
  it('voice -> sing -> preview -> back -> back -> voice; sent returns to voice', () => {
    let s = flow(START, { type: 'sing' }); expect(s.mode).toBe('sing'); s = flow(s, { type: 'preview' }); expect(s.mode).toBe('preview');
    s = flow(s, { type: 'back' }); expect(s.mode).toBe('sing'); s = flow(s, { type: 'back' }); expect(s.mode).toBe('voice');
    expect(flow(flow(START, { type: 'kb' }), { type: 'sent' }).mode).toBe('voice');
  });
  it('keyboard / bluena / attach open from voice and come back; they do not nest', () => {
    for (const t of ['kb', 'bluena', 'attach'] as const) { const s = flow(START, { type: t }); expect(s.mode).toBe(t); expect(flow(s, { type: 'back' }).mode).toBe('voice'); }
    const k = flow(START, { type: 'kb' }); expect(flow(k, { type: 'bluena' }).mode).toBe('bluena'); expect(flow(flow(START, { type: 'sing' }), { type: 'kb' }).mode).toBe('sing');
    expect(flow(START, { type: 'preview' })).toBe(START); expect(flow(START, { type: 'back' })).toBe(START);
  });
  it('the keyboard row can open the sing lyrics', () => { expect(flow({ mode: 'kb' }, { type: 'sing' }).mode).toBe('sing'); });
});
