import { describe, expect, it } from 'vitest';
import { DAY1 } from './day1';
import { DAY2 } from './day2';
import { fill, INVITER_LETTER_DEFAULT, inviterLetter, type Step } from './script';

/** the client's production playtest of days 1–2 (2026-11-30) */
const sayAt = (steps: Step[], text: string) => steps.findIndex((s) => s.t === 'say' && s.text === text);

describe('client playtest 2026-11-30 — days 1–2', () => {
  it("MONBAN's gate loop is slower and joined by a mirrored crossfade on both days", () => {
    for (const steps of [DAY1, DAY2]) expect(steps.find((s) => s.t === 'loop' && s.motion === '9-l')).toMatchObject({ mode: 'mirror-xfade', rate: 0.85 });
    // no other loop changed
    for (const steps of [DAY1, DAY2]) expect(steps.filter((s) => s.t === 'loop' && s.mode).length).toBe(1);
  });

  it('the name is asked with the placeholder 「呼び名orニックネーム」', () => {
    expect(DAY1.find((s) => s.t === 'name')).toMatchObject({ placeholder: '呼び名orニックネーム' });
  });

  it('after the pinpon at the gate: the cut-ins without the old bubble, MONBAN 「、、、、」, then 「気になりますか？」', () => {
    const kirin = sayAt(DAY2, 'キリンです。');
    const silence = sayAt(DAY2, '、、、、');
    const next = sayAt(DAY2, '気になりますか？　これが。');
    expect(kirin).toBeGreaterThan(-1);
    expect(silence).toBeGreaterThan(kirin);
    expect(next).toBeGreaterThan(silence);
    expect(DAY2[silence]).toMatchObject({ who: 'MONBAN' });
    // the line before never stays on screen over the cut-ins (no keepChat), and KIMORIN's reverse shot is not back between
    const between = DAY2.slice(kirin + 1, silence);
    expect(between.some((s) => s.t === 'wait' && s.keepChat)).toBe(false);
    expect(between.some((s) => s.t === 'still' && s.image === 's/rv-kimorin')).toBe(false);
  });

  it('KIMORIN pushes his goggles up right before 「実は、私の母が…」 and keeps them up', () => {
    const k = sayAt(DAY2, '実は、私の母が、この怪しい組織に、入れ込んでしまっておりましてね。');
    // the painted close-up with the goggles up (2026-11-30), from just before the line to the end of the scene
    expect(DAY2.slice(k - 3, k)).toContainEqual(expect.objectContaining({ t: 'still', image: 's/d2-gate-kimorin-face-goggles-up' }));
    const end = DAY2.findIndex((s, i) => i > k && s.t === 'action');
    expect(DAY2.slice(k, end).some((s) => s.t === 'still' || s.t === 'sprite')).toBe(false);
    // the run back to the temple keeps them up
    expect(DAY2.some((s) => s.t === 'still' && s.image === 's/d2-hall-run-goggles-up')).toBe(true);
    expect(DAY2.some((s) => s.t === 'still' && s.image === 's/d2-hall-run')).toBe(false);
  });

  it('the inviter’s letter always comes with the gem (their note, else the default letter), signed', () => {
    expect(DAY2.some((s) => s.t === 'branch' && s.key === 'f_inviter_message')).toBe(false);
    const gem = sayAt(DAY2, 'マナジェムだ…。');
    const letter = DAY2.findIndex((s) => s.t === 'letter');
    expect(letter).toBeGreaterThan(gem);
    expect(DAY2[letter]).toEqual({ t: 'letter', to: '{name}へ', text: '{inviter_letter}', from: '{inviter}' });
    expect(inviterLetter({ inviterMessage: '  ' })).toBe(INVITER_LETTER_DEFAULT);
    expect(inviterLetter({ inviterMessage: 'またね' })).toBe('またね');
    expect(fill('{inviter_letter}', { name: 'キモンヌ', inviter: 'MIKIE⭐︎DRILL' })).toBe(INVITER_LETTER_DEFAULT);
    expect(INVITER_LETTER_DEFAULT).toContain('マナジェム');
  });

  it('the changed and added lines', () => {
    expect(sayAt(DAY2, 'それでは、{name}とKIMORINも行ってこい。')).toBeGreaterThan(-1);
    expect(sayAt(DAY2, 'それでは、腕が80本の、パーティーが大好きなドラゴンにしてください。')).toBeGreaterThan(-1);
    const ai = sayAt(DAY2, '愛といっても、そんなに構えなくていい。');
    expect(ai).toBe(sayAt(DAY2, 'ア、、、アイ//？') + 1);
    expect(DAY2[ai + 1]).toMatchObject({ t: 'say', who: 'OBOLON', text: '好きな食べ物を、教えてほしい。、、、まずは、KIMORINだ。' });
    expect(sayAt(DAY2, 'やっと、会えましたね。')).toBe(-1);
    expect(DAY2.some((s) => s.t === 'still' && s.shot === 'pinpon-big')).toBe(false);
    // KIMORIN crying, holding うんちピンポンくん: the painted still (2026-11-30)
    const holds = sayAt(DAY2, 'こ、、、これが、、私の、、相方？');
    expect(DAY2.slice(holds - 2, holds)).toContainEqual(expect.objectContaining({ t: 'still', image: 's/kimorin-holds-pinpon' }));
  });

  it('the pinpon after 「……うんち。」 rings once', () => {
    const from = sayAt(DAY2, '……うんち。');
    const to = sayAt(DAY2, 'これが、、、お前の、相方だ。');
    expect(DAY2.slice(from, to).filter((s) => s.t === 'se' && s.sound === 'pinpon').length).toBe(1);
  });
});
