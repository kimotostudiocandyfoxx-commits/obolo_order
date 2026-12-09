import { describe, expect, it } from 'vitest';
import { DachiGroupService, groupPreview, type GroupMemberRow } from './dachi-group.service';

const code = (e: unknown) => ((e as { getResponse?: () => { error?: { code?: string } } }).getResponse?.().error?.code ?? null);
const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const [A, B, C, D] = [U(1), U(2), U(3), U(4)];

type Line = { id: string; groupId: string; senderId: string; kind: string; workJson: unknown; createdAt: Date; deletedAt: null; recipientId: null; character: null };

/** a group service on a little world in memory: dachi pairs, blocks, groups, members, lines */
function world() {
  const dachi = new Set<string>();
  const blocks = new Set<string>();
  const groups: { id: string; name: string; createdBy: string; createdAt: Date; deletedAt: Date | null }[] = [];
  const members: (GroupMemberRow & { groupId: string; leftAt: Date | null })[] = [];
  const lines: Line[] = [];
  const pushes: { to: string; title: string }[] = [];
  let clock = Date.UTC(2026, 11, 8, 10);
  const tick = () => new Date((clock += 1000));
  const voice = {
    isDachi: async (a: string, b: string) => dachi.has([a, b].sort().join('|')) && !blocks.has(`${a}>${b}`) && !blocks.has(`${b}>${a}`),
    makeRow: async (_u: string, base: Record<string, unknown>, body: { text?: string }) => ({ row: { ...base, kind: 'text', workJson: { text: body.text } }, cute: undefined }),
    toView: (userId: string, r: Line) => ({ id: r.id, fromMe: r.senderId === userId, character: null, kind: 'text', audioUrl: null, seconds: null, text: (r.workJson as { text: string }).text, work: null, read: true, createdAt: r.createdAt.toISOString() }),
  };
  const push = { notify: async (to: string, n: { title: string }) => void pushes.push({ to, title: n.title }) };
  const s = new DachiGroupService({} as never, voice as never, push as never);
  const x = s as unknown as Record<string, unknown>;
  const active = (g: string) => members.filter((m) => m.groupId === g && !m.leftAt);
  x.group = async (id: string) => groups.find((g) => g.id === id && !g.deletedAt) ?? null;
  x.members = async (g: string) => active(g).sort((a, b) => a.joinedAt.getTime() - b.joinedAt.getTime());
  x.groupsOf = async (u: string) => groups.filter((g) => !g.deletedAt && active(g.id).some((m) => m.userId === u));
  x.people = async (ids: string[]) => ids.map((id) => ({ id, name: `n${id.slice(-1)}`, pic: null, talk: null }));
  x.blockedAround = async (u: string) => new Set([...blocks].flatMap((b) => (b.startsWith(`${u}>`) ? [b.split('>')[1]] : b.endsWith(`>${u}`) ? [b.split('>')[0]] : [])));
  x.insertGroup = async (name: string, createdBy: string) => {
    const g = { id: U(100 + groups.length), name, createdBy, createdAt: tick(), deletedAt: null };
    groups.push(g);
    return g;
  };
  x.addMember = async (groupId: string, userId: string, o: { admin: boolean }) => {
    const now = tick();
    const had = members.find((m) => m.groupId === groupId && m.userId === userId);
    if (had) Object.assign(had, { leftAt: null, admin: o.admin, joinedAt: now, readAt: now });
    else members.push({ groupId, userId, admin: o.admin, muted: false, joinedAt: now, readAt: now, leftAt: null });
  };
  x.setMember = async (groupId: string, userId: string, set: object) => void Object.assign(members.find((m) => m.groupId === groupId && m.userId === userId)!, set);
  x.setGroup = async (groupId: string, set: object) => void Object.assign(groups.find((g) => g.id === groupId)!, set);
  x.lines = async (g: string, o: { since: Date; limit: number }) => lines.filter((l) => l.groupId === g && l.createdAt >= o.since).slice(-o.limit);
  x.unreadCount = async (g: string, u: string, after: Date, hide: string[]) => lines.filter((l) => l.groupId === g && l.createdAt > after && l.senderId !== u && !hide.includes(l.senderId)).length;
  x.insertLine = async (row: Line) => {
    const l = { ...row, id: `l${lines.length}`, createdAt: tick(), deletedAt: null };
    lines.push(l as Line);
    return l;
  };
  const friends = (...pairs: [string, string][]) => pairs.forEach((p) => dachi.add([...p].sort().join('|')));
  return { s, friends, blocks, members, groups, lines, pushes, tick };
}

describe('group talks (client 2026-12-08)', () => {
  it('is made from your own ダチ, you as its 管理者', async () => {
    const w = world();
    w.friends([A, B], [A, C]);
    const g = await w.s.create(A, { name: '月見部', memberIds: [B, C] });
    expect(g.members.map((m) => [m.id, m.admin, m.me])).toEqual([
      [A, true, true],
      [B, false, false],
      [C, false, false],
    ]);
    expect(w.pushes.map((p) => p.to).sort()).toEqual([B, C]);
    await expect(w.s.create(A, { name: 'x', memberIds: [D] })).rejects.toSatisfy((e) => code(e) === 'NOT_DACHI');
  });

  it('holds 8 people at most', async () => {
    const w = world();
    const many = Array.from({ length: 8 }, (_, i) => U(10 + i));
    for (const m of many) w.friends([A, m]);
    const g = await w.s.create(A, { name: 'big', memberIds: many.slice(0, 7) });
    await expect(w.s.invite(A, g.id, { userIds: [many[7]] })).rejects.toSatisfy((e) => code(e) === 'GROUP_FULL');
  });

  it('lines reach everyone else; your unread count is yours alone', async () => {
    const w = world();
    w.friends([A, B], [A, C]);
    const g = await w.s.create(A, { name: 'g', memberIds: [B, C] });
    const sent = await w.s.send(B, g.id, { text: 'やあ' } as never);
    expect(sent.senderId).toBe(B);
    expect(w.pushes.slice(-2).map((p) => p.to).sort()).toEqual([A, C]);
    expect((await w.s.get(A, g.id)).unread).toBe(1);
    expect((await w.s.get(B, g.id)).unread).toBe(0);
    await w.s.markRead(A, g.id);
    expect((await w.s.get(A, g.id)).unread).toBe(0);
  });

  it('no read marks: a line you sent says nothing about who heard it', async () => {
    const w = world();
    w.friends([A, B]);
    const g = await w.s.create(A, { name: 'g', memberIds: [B] });
    await w.s.send(A, g.id, { text: 'ねえ' } as never);
    const before = (await w.s.messages(A, g.id))[0];
    await w.s.markRead(B, g.id);
    const after = (await w.s.messages(A, g.id))[0];
    expect(after).toEqual(before);
  });

  it('someone outside the group cannot see it', async () => {
    const w = world();
    w.friends([A, B]);
    const g = await w.s.create(A, { name: 'g', memberIds: [B] });
    await expect(w.s.messages(D, g.id)).rejects.toSatisfy((e) => code(e) === 'GROUP_NOT_FOUND');
    await expect(w.s.send(D, g.id, { text: 'x' } as never)).rejects.toSatisfy((e) => code(e) === 'GROUP_NOT_FOUND');
  });

  it('someone who came in later sees from then on only', async () => {
    const w = world();
    w.friends([A, B], [A, C]);
    const g = await w.s.create(A, { name: 'g', memberIds: [B] });
    await w.s.send(A, g.id, { text: 'まえ' } as never);
    await w.s.invite(A, g.id, { userIds: [C] });
    await w.s.send(B, g.id, { text: 'あと' } as never);
    expect((await w.s.messages(C, g.id)).map((m) => m.text)).toEqual(['あと']);
  });

  it('a blocked person is left out for you (their lines, their place in the list, their notices)', async () => {
    const w = world();
    w.friends([A, B], [A, C]);
    const g = await w.s.create(A, { name: 'g', memberIds: [B, C] });
    w.blocks.add(`${C}>${B}`);
    await w.s.send(B, g.id, { text: 'Bだよ' } as never);
    expect(w.pushes.at(-1)?.to).toBe(A);
    expect((await w.s.messages(C, g.id)).length).toBe(0);
    expect((await w.s.get(C, g.id)).members.map((m) => m.id)).not.toContain(B);
    expect((await w.s.get(C, g.id)).unread).toBe(0);
  });

  it('only a 管理者 renames or takes someone out; anyone leaves; the first in takes over', async () => {
    const w = world();
    w.friends([A, B], [A, C]);
    const g = await w.s.create(A, { name: 'g', memberIds: [B, C] });
    await expect(w.s.update(B, g.id, { name: 'new' })).rejects.toSatisfy((e) => code(e) === 'NOT_ADMIN');
    await expect(w.s.remove(B, g.id, C)).rejects.toSatisfy((e) => code(e) === 'NOT_ADMIN');
    expect((await w.s.update(A, g.id, { name: '新しい名前' })).name).toBe('新しい名前');
    await expect(w.s.update(A, g.id, { admin: { userId: A, on: false } })).rejects.toSatisfy((e) => code(e) === 'LAST_ADMIN');
    await w.s.remove(A, g.id, A);
    const v = await w.s.get(B, g.id);
    expect(v.admin).toBe(true);
    await w.s.remove(B, g.id, C);
    await w.s.remove(B, g.id, B);
    expect(w.groups[0].deletedAt).not.toBeNull();
  });

  it('muted: no notices for you, the talk goes on', async () => {
    const w = world();
    w.friends([A, B]);
    const g = await w.s.create(A, { name: 'g', memberIds: [B] });
    await w.s.mute(A, g.id, true);
    const n = w.pushes.length;
    await w.s.send(B, g.id, { text: 'x' } as never);
    expect(w.pushes.length).toBe(n);
  });

  it('the list line', () => {
    expect(groupPreview({ kind: 'text', workJson: { text: 'こんばんは' }, senderId: B }, A, new Map([[B, 'ルナ']]))).toEqual({ text: 'こんばんは', fromMe: false, who: 'ルナ' });
    expect(groupPreview({ kind: 'voice', workJson: null, senderId: A }, A, new Map())?.text).toBe('🎤 声のメッセージ');
  });
});

describe('story characters in a group (client 2026-12-09)', () => {
  /** the world, with KIMORIN / MIKIE as ダチ of A (not of D) and their answers made from the lines they were given */
  function withCharacters() {
    const w = world();
    const x = w.s as unknown as Record<string, unknown>;
    const asked: { character: string; history: { role: string; text: string }[]; group?: { members: string[] } }[] = [];
    const voice = (x as { voice: Record<string, unknown> }).voice;
    voice.mayReach = async (u: string, c: string) => {
      if (u === D || c === 'misako') throw Object.assign(new Error('no'), { getResponse: () => ({ error: { code: 'NOT_DACHI' } }) });
    };
    voice.characterLine = async (_u: string, character: string, history: { role: string; text: string }[], o: { groupId: string; group?: { members: string[] } }) => {
      asked.push({ character, history, group: o.group });
      return (x.insertLine as (r: unknown) => Promise<unknown>)({ senderId: null, recipientId: null, character, groupId: o.groupId, kind: 'text', workJson: { text: `${character}です` } });
    };
    voice.toView = (userId: string, r: { id: string; senderId: string | null; character: string | null; workJson: { text: string }; createdAt: Date }) => ({ id: r.id, fromMe: r.senderId === userId, character: r.senderId ? null : r.character, kind: 'text', audioUrl: null, seconds: null, text: r.workJson.text, work: null, read: true, createdAt: r.createdAt.toISOString() });
    return { w, asked };
  }

  it('a member with no friends makes a group with KIMORIN and MIKIE; they stand in it as members', async () => {
    const { w } = withCharacters();
    const g = await w.s.create(A, { name: '月の会', memberIds: ['kimorin', 'mikie'] });
    expect(g.members.map((m) => [m.id, m.character ?? null, m.me])).toEqual([
      [A, null, true],
      ['kimorin', 'kimorin', false],
      ['mikie', 'mikie', false],
    ]);
    expect(w.pushes).toEqual([]);
    await expect(w.s.create(A, { name: 'x', memberIds: ['misako'] })).rejects.toSatisfy((e) => code(e) === 'NOT_DACHI');
  });

  it('the one called by name answers, with the room in its words; nobody is told by push', async () => {
    const { w, asked } = withCharacters();
    const g = await w.s.create(A, { name: '月の会', memberIds: ['kimorin', 'mikie'] });
    const sent = await w.s.send(A, g.id, { text: 'ミキエ、今なにしてる？' } as never, { rand: () => 0.5 });
    expect(sent.replies?.map((r) => [r.character, r.text])).toEqual([['mikie', 'mikieです']]);
    expect(sent.replies?.[0].delayMs).toBeGreaterThan(1000);
    expect(asked[0].history.at(-1)).toEqual({ role: 'user', text: 'n1: ミキエ、今なにしてる？' });
    expect(asked[0].group?.members).toEqual(['n1', 'KIMORIN⭐︎', 'MIKIE⭐︎DRILL']);
    expect(w.pushes).toEqual([]);
    // the next line follows the talk: MIKIE spoke last, so she answers again; her own line is her turn
    const next = await w.s.send(A, g.id, { text: 'へえ' } as never, { rand: () => 0.1 });
    expect(next.replies?.map((r) => r.character)).toEqual(['mikie']);
    expect(asked[1].history.some((t) => t.role === 'assistant' && t.text === 'mikieです')).toBe(true);
  });

  it('past their daily limit they stay quiet; sometimes nobody answers at all', async () => {
    const { w } = withCharacters();
    const g = await w.s.create(A, { name: '月の会', memberIds: ['kimorin'] });
    const none = await w.s.send(A, g.id, { text: 'キモリン' } as never, { replyBudget: async () => false });
    expect(none.replies).toBeUndefined();
    // nobody answered, so the plain chance decides (0.99 ≥ 0.85: nobody this time)
    const quiet = await w.s.send(A, g.id, { text: 'やっほー' } as never, { rand: () => 0.99, replyBudget: async () => true });
    expect(quiet.replies).toBeUndefined();
  });

  it('a 管理者 takes a character out; another member asks one in', async () => {
    const { w } = withCharacters();
    w.friends([A, B]);
    const g = await w.s.create(A, { name: 'g', memberIds: [B, 'kimorin'] });
    await expect(w.s.remove(B, g.id, 'kimorin')).rejects.toSatisfy((e) => code(e) === 'NOT_ADMIN');
    await w.s.remove(A, g.id, 'kimorin');
    expect((await w.s.get(A, g.id)).members.some((m) => m.character)).toBe(false);
    const again = await w.s.invite(B, g.id, { userIds: ['mikie'] });
    expect(again.members.map((m) => m.id)).toContain('mikie');
  });
});
