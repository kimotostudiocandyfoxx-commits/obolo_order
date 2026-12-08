import { afterEach, describe, expect, it, vi } from 'vitest';
import { showRuleAct } from '@obolo/shared';

vi.mock('@/lib/player/showBus', () => ({ duckShow: vi.fn(), setShowLevel: vi.fn() }));
vi.mock('@/lib/player/mediaPool', () => ({ holdMedia: vi.fn(() => vi.fn()) }));

import { duckShow, setShowLevel } from '@/lib/player/showBus';
import { holdMedia } from '@/lib/player/mediaPool';
import { canOf, currentShow, holdShow, isShowHeld, realTimeOfDay, registerShow, runShowCmd, setShowMood, setShowTime, showChips, showIn, showLook, type ShowReg } from './showBati';

const reg = (r: ShowReg) => registerShow({ current: r });
let offs: (() => void)[] = [];
afterEach(() => {
  offs.forEach((f) => f());
  offs = [];
  setShowMood(null);
  setShowTime(null);
  holdShow(false);
  vi.clearAllMocks();
});

describe('client 2026-12-08: the shows tell Bati where the member is', () => {
  it('a show and the mode playing in it are read together (the mode over the show)', () => {
    const close = vi.fn();
    const beat = vi.fn();
    const next = vi.fn();
    offs.push(reg({ group: 'g', planet: 'venus', mode: 'pick', label: 'ショー', kind: 'watch', close, beat }));
    let i = 0;
    const titles = ['朝のラジオ', '夜のラジオ'];
    offs.push(
      reg({
        group: 'g',
        planet: 'venus',
        mode: 'dial',
        label: 'ダイヤルを回す',
        kind: 'watch',
        get now() {
          return { title: titles[i], maker: 'MIKIE⭐︎DRILL', makerId: 'c-mikie' };
        },
        next,
      }),
    );
    const r = currentShow()!;
    expect(r.mode).toBe('dial');
    expect(r.close).toBe(close);
    expect(r.now?.title).toBe('朝のラジオ');
    // what is on screen is read at the moment Bati uses it
    i = 1;
    expect(currentShow()!.now?.title).toBe('夜のラジオ');
    expect(canOf(r)).toEqual(['mood', 'time', 'volume', 'next', 'maker']);
    offs.pop()!();
    expect(currentShow()!.mode).toBe('pick');
  });

  it('what the request says the show has', () => {
    offs.push(reg({ planet: 'pluto', mode: 'sky', label: '空から見る', kind: 'sky', place: '図書館', find: vi.fn(), travel: vi.fn(), suggest: ['ホラー', '恋'] }));
    expect(showIn(currentShow())).toEqual({ kind: 'sky', label: '空から見る', can: ['mood', 'time', 'volume', 'find'], place: '図書館' });
    expect(showIn(null)).toBeNull();
  });

  it('commands run on the open show: the look and the sound are Bati’s, the rest the show’s', () => {
    const next = vi.fn();
    const open = vi.fn();
    const beat = vi.fn();
    offs.push(reg({ planet: 'neptune', mode: 'aquarium', label: '深海の水族館', kind: 'watch', now: { title: 'x', maker: 'y' }, next, open, beat }));
    expect(runShowCmd({ do: 'mood', mood: 'up' })).toBe(true);
    expect(showLook().mood).toBe('up');
    expect(beat).toHaveBeenCalledWith('up');
    expect(runShowCmd({ do: 'time', time: 'night' })).toBe(true);
    expect(showLook().time).toBe('night');
    expect(runShowCmd({ do: 'volume', level: 'small' })).toBe(true);
    expect(setShowLevel).toHaveBeenCalledWith('small');
    runShowCmd({ do: 'next' });
    runShowCmd({ do: 'open' });
    expect(next).toHaveBeenCalledOnce();
    expect(open).toHaveBeenCalledOnce();
    expect(runShowCmd({ do: 'prev' })).toBe(false);
    expect(runShowCmd({ do: 'find', query: 'a' })).toBe(false);
  });

  it('no show: nothing runs', () => {
    expect(runShowCmd({ do: 'next' })).toBe(false);
  });

  it('the hold: the sound ducks and the media pause while the member talks; a closed show lets go', () => {
    const off = reg({ planet: 'mars', mode: 'drive', label: 'x', kind: 'watch' });
    holdShow(true);
    expect(isShowHeld()).toBe(true);
    expect(duckShow).toHaveBeenCalledWith(true);
    expect(holdMedia).toHaveBeenCalledOnce();
    off();
    expect(isShowHeld()).toBe(false);
    expect(duckShow).toHaveBeenLastCalledWith(false);
  });

  it('every chip is the same command its words would be (the rules answer them)', () => {
    const r: ShowReg = { planet: 'uranus', mode: 'runway', label: 'ランウェイ', kind: 'watch', now: { title: 'x', maker: 'y', makerId: 'm' }, next: vi.fn(), prev: vi.fn(), open: vi.fn() };
    const chips = showChips(r, { mood: null, time: null });
    expect(chips.map((c) => c.label)).toEqual(['アゲて', 'チルにして', '夜にして', '次の人', 'この作品をもっと', 'この人のほかの作品', '音小さく']);
    for (const c of chips) {
      if (!('cmd' in c)) continue;
      expect(showRuleAct(c.label, { can: canOf(r) }), c.label).toEqual({ kind: 'show', cmd: c.cmd });
    }
    // once up, the chip offers the other way; at night, light again
    const up = showChips(r, { mood: 'up', time: 'night' }).map((c) => c.label);
    expect(up).not.toContain('アゲて');
    expect(up).toContain('明るくして');
    // a ride without next: no 次の人
    expect(showChips({ planet: 'pluto', mode: 'sled', label: 'x', kind: 'play' }, { mood: null, time: null }).map((c) => c.label)).not.toContain('次の人');
  });

  it('the sky offers its own words and おまかせ', () => {
    const chips = showChips({ planet: 'pluto', mode: 'sky', label: '空', kind: 'sky', find: vi.fn(), travel: vi.fn(), suggest: ['ホラー', '恋', '冒険', 'SF'] }, { mood: null, time: null });
    expect(chips.map((c) => c.label)).toEqual(['ホラー', '恋', '冒険', 'おまかせ', '夜にして']);
  });

  it('the real time of day (for the homes, step 4)', () => {
    const at = (h: number) => realTimeOfDay(new Date(2026, 11, 8, h, 0));
    expect([at(6), at(12), at(17), at(21), at(2)]).toEqual(['morning', 'day', 'evening', 'night', 'night']);
  });
});
