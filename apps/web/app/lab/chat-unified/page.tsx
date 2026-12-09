'use client';

import { useEffect, useState } from 'react';
import { getApi, tokenStore } from '@/lib/api';
import { DEMO_INVITE_CODE } from '@/lib/api/demo';

/**
 * /lab/chat-unified — operator page (not linked from the app, demo mode only): makes a demo member who has KIMORIN⭐︎ and
 * MIKIE⭐︎DRILL as ダチ and a group 「月の会」 with them, then links to the real Moon screens — the KIMORIN talk, the group,
 * {bati}'s talk — so the one chat grammar (the big mic, lyric words, speaker zoom, characters answering in a group) can be
 * tried with no friends at all. `?go=group|kimorin|bati` goes straight there.
 */
export default function ChatUnifiedLab() {
  const [state, setState] = useState<{ group?: string; err?: string } | null>(null);
  useEffect(() => {
    void (async () => {
      const api = getApi();
      try {
        if (!tokenStore.get()) {
          const r = await api.acceptInvite(DEMO_INVITE_CODE, 'ユキ', 2006);
          tokenStore.set(r.token);
        }
        await api.befriendInviter().catch(() => null);
        // the demo's MIKIE⭐︎DRILL thread opens with an Obolo Order member (the lab marks this demo member as one)
        const demo = api as unknown as { s?: { users: Record<string, { orderedAt?: string | null }>; sessions: Record<string, string>; reviewDachi?: { id: string; name: string; recent: number; lastAt: string | null }[] }; save?: () => void };
        // a group of four (the member, KIMORIN⭐︎, MIKIE⭐︎DRILL, MISAKO⭐︎): MIKIE and MISAKO opened to this demo member as ダチ
        if (demo.s) {
          const have = new Set((demo.s.reviewDachi ?? []).map((d) => d.id));
          const add = [
            { id: 'mikie', name: 'MIKIE⭐︎DRILL', recent: 1, lastAt: null },
            { id: 'misako', name: 'MISAKO⭐︎', recent: 1, lastAt: null },
          ].filter((d) => !have.has(d.id));
          if (add.length) {
            demo.s.reviewDachi = [...(demo.s.reviewDachi ?? []), ...add];
            demo.save?.();
          }
        }
        const meId = demo.s?.sessions[tokenStore.get() ?? ''];
        if (demo.s && meId && demo.s.users[meId] && !demo.s.users[meId].orderedAt) {
          demo.s.users[meId].orderedAt = new Date().toISOString();
          demo.save?.();
        }
        const groups = await api.dachiGroups();
        let g = groups.find((x) => x.name === '月の会');
        if (!g) {
          // MIKIE⭐︎DRILL is asked in when her thread is open to this member; KIMORIN⭐︎ always
          g = await api.createDachiGroup({ name: '月の会', memberIds: ['kimorin', 'mikie', 'misako'] }).catch(() => api.createDachiGroup({ name: '月の会', memberIds: ['kimorin', 'mikie'] }));
        }
        const go = new URLSearchParams(window.location.search).get('go');
        const to = go === 'group' ? `/moon?tab=dachi&group=${g.id}` : go === 'kimorin' ? '/moon?tab=dachi&dachi=kimorin' : go === 'dachi' ? '/moon?tab=dachi&dachi=demo-inviter' : go === 'bati' ? '/moon' : null;
        // `&cinetier=0..3` rides along (the film tier pinned for review captures)
        const ct = new URLSearchParams(window.location.search).get('cinetier');
        if (to) return void (window.location.href = ct ? `${to}${to.includes('?') ? '&' : '?'}cinetier=${ct}` : to);
        setState({ group: g.id });
      } catch (e) {
        setState({ err: String(e) });
      }
    })();
  }, []);
  return (
    <main className="min-h-svh bg-[#070a22] p-6 text-[#f4f1ff]">
      <h1 className="mb-4 text-lg font-bold">chat-unified lab</h1>
      {!state && <p>準備中…</p>}
      {state?.err && <p className="text-rose-300">{state.err}</p>}
      {state?.group && (
        <ul className="space-y-2 underline">
          <li>
            <a href={`/moon?tab=dachi&group=${state.group}`}>グループ「月の会」（KIMORIN⭐︎・MIKIE⭐︎DRILL）</a>
          </li>
          <li>
            <a href="/moon?tab=dachi&dachi=kimorin">KIMORIN⭐︎との会話</a>
          </li>
          <li>
            <a href="/moon">バティとの会話</a>
          </li>
        </ul>
      )}
    </main>
  );
}
