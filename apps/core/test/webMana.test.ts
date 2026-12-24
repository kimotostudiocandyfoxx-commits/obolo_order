import { describe, expect, it } from 'vitest';
import { getAvatarPrice, getMana, getManaHistory, getManaExpiry, historyLine, manaText } from '../../web/lib/core/mana';
import { makeMoneyWorld } from './moneySetup';
import { grantMana } from '../src/money/mana';

describe('web mana client against the real core', () => {
  it('manaText: whole mana or one decimal', () => {
    expect([manaText(880), manaText(823), manaText(5), manaText(0)]).toEqual(['88', '82.3', '0.5', '0']);
  });
  it('historyLine speaks the app words', () => {
    expect(historyLine({ at: 0, reason: 'invite_gift', bucket: 'gift', deltaTenths: 880, balanceAfterTenths: 880 })).toBe('しょうたいで もらった ＋88');
    expect(historyLine({ at: 0, reason: 'settle', bucket: 'gift', deltaTenths: -57, balanceAfterTenths: 823, purpose: 'avatar_figure' })).toBe('アバターを つくった（絵） −5.7');
  });
  it('getMana / getAvatarPrice read the real routes', async () => {
    const w = await makeMoneyWorld({ env: { AVATAR_BILLING_ENABLED: 'true' } });
    const u = await w.user('web-mana');
    await grantMana(w.db, w.ctx(), { userId: u, bucket: 'gift', tenths: 880, reason: 'invite_gift', key: 'webm-1' });
    await w.app.listen({ port: 0, host: '127.0.0.1' });
    const port = (w.app.server.address() as { port: number }).port;
    const net = { baseUrl: `http://127.0.0.1:${port}`, token: () => null, devUser: () => u };
    const m = await getMana(net);
    expect(m.ok && m.value.totalTenths).toBe(880);
    const p = await getAvatarPrice(net);
    expect(p.ok && p.value).toMatchObject({ open: true, maxTenths: 120, balanceTenths: 880, enough: true }); // head closed in this world: only the figure part
    const h = await getManaHistory({ limit: 10 }, net);
    expect(h.ok && h.value).toMatchObject({ total: 1, hasMore: false, totalTenths: 880, items: [{ reason: 'invite_gift', deltaTenths: 880, balanceAfterTenths: 880 }] });
    const x = await getManaExpiry(net);
    expect(x.ok && x.value).toMatchObject({ months: 6, dates: 1, items: [{ tenths: 880 }] });
    await w.close();
  });
});
