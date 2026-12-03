import { describe, expect, it } from 'vitest';
import { resumePlace, sceneAt, scriptSig, withPlace } from './progress';

const A = [{ t: 'scene', id: 'S1' }, { t: 'say' }, { t: 'scene', id: 'S2' }, { t: 'say' }, { t: 'say' }];
const B = [{ t: 'scene', id: 'S1' }, { t: 'say' }, { t: 'say' }, { t: 'scene', id: 'S2' }, { t: 'say' }, { t: 'scene', id: 'S3' }];

describe('resuming a day after its script changed (client 2026-12-03, days 4–11 rewritten)', () => {
  it('the same script: the saved step', () => {
    const p = withPlace({ i: 4, name: 'a', answers: {} }, A);
    expect(p.scene).toBe('S2');
    expect(resumePlace(p, A, 5)).toEqual(p);
  });
  it('another script: the start of the same scene, or the day from its start', () => {
    const p = withPlace({ i: 4, name: 'a', answers: {} }, A);
    expect(resumePlace(p, B, 5)?.i).toBe(3);
    expect(resumePlace({ ...p, scene: 'GONE' }, B, 5)?.i).toBe(0);
  });
  it('a save from before (no script): days 4–11 start again, days 1–3 keep their step', () => {
    expect(resumePlace({ i: 4, name: 'a', answers: { x: '1' } }, B, 6)).toEqual({ i: 0, name: 'a', answers: { x: '1' } });
    expect(resumePlace({ i: 4, name: 'a', answers: {} }, B, 3)?.i).toBe(4);
    expect(resumePlace(null, B, 6)).toBeNull();
  });
  it('the signature follows the scenes and the length; sceneAt finds the scene of a step', () => {
    expect(scriptSig(A)).not.toBe(scriptSig(B));
    expect(scriptSig(A)).toBe(scriptSig([...A]));
    expect(sceneAt(B, 4)).toBe('S2');
  });
});
