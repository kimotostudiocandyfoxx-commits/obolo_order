'use client';

import { useEffect, useState } from 'react';
import type { ChatApi, ChatThreadSummary } from '@/lib/core/chat/types';
import { Avatar, CREAM, FONT, INK, UnreadBadge } from './art';

/** how long ago, short and plain */
export function ago(iso: string, now = Date.now()): string {
  const m = Math.max(0, (now - Date.parse(iso)) / 60000);
  if (m < 1) return 'いま';
  if (m < 60) return `${Math.floor(m)}分`;
  if (m < 1440) return `${Math.floor(m / 60)}時間`;
  const d = m / 1440;
  return d < 30 ? `${Math.floor(d)}日` : d < 365 ? `${Math.floor(d / 30)}か月` : `${Math.floor(d / 365)}年`;
}

/** the sofa: the chat history list (newest first, search by name, unread filter, groups as small clusters of heads) */
export function Sofa({ api, rev, onOpen, onClose }: { api: ChatApi; rev: number; onOpen: (t: ChatThreadSummary) => void; onClose: () => void }) {
  const [q, setQ] = useState('');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [items, setItems] = useState<ChatThreadSummary[]>([]);
  useEffect(() => {
    let live = true;
    void api.threads({ q, unread: unreadOnly, limit: 50 }).then((r) => live && setItems(r.items));
    return () => { live = false; };
  }, [api, q, unreadOnly, rev]);
  return (
    <div data-sofa onClick={(e) => e.stopPropagation()} style={{ position: 'absolute', top: 0, right: 0, bottom: 0, width: 'min(420px, 100%)', background: CREAM, color: INK, fontFamily: FONT, display: 'flex', flexDirection: 'column', boxShadow: '-3px 0 0 #d9c49a', zIndex: 40 }}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '12px 12px 8px' }}>
        <input data-sofa-search value={q} onChange={(e) => setQ(e.target.value)} placeholder="なまえでさがす" style={{ flex: 1, minWidth: 0, fontSize: 16, padding: '9px 14px', borderRadius: 999, border: `2px solid ${INK}44`, background: '#fffaf0', color: INK, fontFamily: FONT, outline: 'none' }} />
        <button aria-label="とじる" onClick={onClose} style={{ width: 38, height: 38, borderRadius: '50%', border: 'none', background: '#f3e4c2', color: INK, cursor: 'pointer', flex: 'none' }}>
          <svg width="16" height="16" viewBox="0 0 16 16"><path d="M3 3 L13 13 M13 3 L3 13" stroke={INK} strokeWidth="2.4" strokeLinecap="round" /></svg>
        </button>
      </div>
      <div style={{ padding: '0 12px 8px' }}>
        <button data-sofa-unread aria-pressed={unreadOnly} onClick={() => setUnreadOnly((v) => !v)} style={{ fontFamily: FONT, fontSize: 14, fontWeight: 700, padding: '5px 14px', borderRadius: 999, border: `2px solid ${INK}`, background: unreadOnly ? INK : 'transparent', color: unreadOnly ? CREAM : INK, cursor: 'pointer' }}>未読だけ</button>
      </div>
      <div style={{ flex: 1, overflowY: 'auto', padding: '0 8px 16px' }}>
        {items.map((t) => {
          const heads = t.members.slice(0, 3);
          return (
            <button key={t.id} data-thread={t.id} data-type={t.type} onClick={() => onOpen(t)} style={{ display: 'flex', width: '100%', gap: 10, alignItems: 'center', textAlign: 'left', padding: '8px 8px', border: 'none', borderBottom: `1px solid ${INK}1a`, background: 'transparent', color: INK, fontFamily: FONT, cursor: 'pointer' }}>
              <div style={{ position: 'relative', width: 52, height: 52, flex: 'none' }}>
                {t.type === 'bati' ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src="/talk/bati/kororin.webp" alt="" style={{ width: 52, height: 52, objectFit: 'contain' }} />
                ) : t.type === 'group' ? (
                  heads.map((m, i) => <Avatar key={m.userId} userId={m.userId} size={32} style={{ position: 'absolute', left: i === 1 ? 20 : i === 0 ? 0 : 10, top: i === 2 ? 20 : i === 1 ? 4 : 0 }} />)
                ) : (
                  <Avatar userId={heads[0]?.userId ?? ''} size={52} />
                )}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ display: 'flex', gap: 8, alignItems: 'baseline' }}>
                  <b style={{ fontSize: 16, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{t.type === 'bati' ? 'バティ' : (t.name ?? '')}</b>
                  {t.unread > 0 && <span style={{ position: 'relative', width: 26, height: 18, flex: 'none', alignSelf: 'center' }}><UnreadBadge n={t.unread} size={10} style={{ position: 'absolute', left: 0, top: -5 }} /></span>}
                  <span style={{ fontSize: 12, opacity: 0.6, marginLeft: 'auto', flex: 'none' }}>{ago(t.sortAt)}</span>
                </div>
                <div style={{ fontSize: 14, opacity: 0.75, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{t.lastMessage ? (t.lastMessage.kind === 'image' ? 'しゃしん' : t.lastMessage.preview) : ''}</div>
              </div>
            </button>
          );
        })}
        {!items.length && <div style={{ padding: 24, textAlign: 'center', opacity: 0.6 }}>なし</div>}
      </div>
    </div>
  );
}
