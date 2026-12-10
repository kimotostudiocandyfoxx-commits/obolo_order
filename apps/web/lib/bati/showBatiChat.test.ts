import { afterEach, describe, expect, it, vi } from 'vitest';
import { showRuleAct } from '@obolo/shared';

vi.mock('@/lib/player/showBus', () => ({ duckShow: vi.fn(), setShowLevel: vi.fn() }));
vi.mock('@/lib/player/mediaPool', () => ({ holdMedia: vi.fn(() => vi.fn()) }));

import { canOf, registerShow, runShowCmd, showChips, showIn, type ShowReg } from './showBati';

/** client 2026-12-10 (バティはチャットでも): {bati} in a ダチ / group talk sends, plays the BGM, opens another talk */
const offs: (() => void)[] = [];
afterEach(() => {
  offs.splice(0).forEach((f) => f());
  vi.clearAllMocks();
});

const talk = (chat: NonNullable<ShowReg['chat']>): ShowReg => ({ planet: 'moon', mode: 'dachi', label: 'ゆうととの会話', kind: 'chat', chat });

describe('a talk tells Bati what it can do', () => {
  it('only what this talk has', () => {
    const can = canOf(talk({ send: vi.fn(), works: vi.fn(), react: vi.fn(), bgm: vi.fn(), keyboard: vi.fn(), openChat: vi.fn() }));
    expect(can).toEqual(expect.arrayContaining(['say', 'translate', 'send_work', 'react', 'bgm', 'keyboard', 'open_chat', 'cancel']));
    // a past day's talk (read only) has none of the sending
    expect(canOf(talk({}))).not.toContain('say');
  });

  it("the talk's last lines go with the request (what 「今言ったの」 means)", () => {
    const r = talk({ send: vi.fn(), said: () => ({ mine: 'また明日ね', theirs: '  ' }) });
    expect(showIn(r)?.said).toEqual({ mine: 'また明日ね' });
  });

  it('the rules of a talk run on its own handlers', () => {
    const send = vi.fn();
    const works = vi.fn();
    const react = vi.fn();
    const bgm = vi.fn();
    const keyboard = vi.fn();
    const r = talk({ send, works, react, bgm, keyboard });
    offs.push(registerShow({ current: r }));
    const run = (text: string) => {
      const a = showRuleAct(text, showIn(r));
      return a?.kind === 'show' && runShowCmd(a.cmd);
    };
    expect(run('あの曲送っといて')).toBe(true);
    expect(works).toHaveBeenCalledWith({ work: 'song' });
    expect(run('拍手送って')).toBe(true);
    expect(react).toHaveBeenCalledWith('clap');
    expect(run('バックミュージック流して')).toBe(true);
    expect(bgm).toHaveBeenCalledWith(true, { mood: undefined, query: undefined, recent: undefined });
    expect(run('キーボードにして')).toBe(true);
    expect(keyboard).toHaveBeenCalled();
    // words are never sent from the rule alone: Bati asks first (送る carries ok)
    expect(run('おつかれって送って')).toBe(false);
    expect(send).not.toHaveBeenCalled();
    expect(runShowCmd({ do: 'say', text: 'おつかれ', ok: true })).toBe(true);
    expect(send).toHaveBeenCalledWith('おつかれ');
  });

  it('another talk by the name Bati found', () => {
    const openChat = vi.fn(() => true);
    offs.push(registerShow({ current: talk({ openChat }) }));
    expect(runShowCmd({ do: 'open_chat', person: { id: 'u-yuto', name: 'ゆうと' } })).toBe(true);
    expect(openChat).toHaveBeenCalledWith({ id: 'u-yuto', name: 'ゆうと' });
  });

  it('the chips offer the BGM', () => {
    const labels = showChips(talk({ bgm: vi.fn() })).map((c) => c.label);
    expect(labels).toContain('BGMを流す');
  });
});
