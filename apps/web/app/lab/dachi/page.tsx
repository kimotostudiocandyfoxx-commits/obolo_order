'use client';

import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { PlateButton, Backdrop, TAP } from '@/components/profile/ui';
import { FONT, TOKENS } from '@/components/profile/theme';
import { BrushPlate } from '@/components/moonchat/BrushPlate';
import { ROUTES } from '@/lib/core/newWorld';
import { coreActive, coreDevUser, CORE_URL } from '@/lib/core/flag';
import { coreSession } from '@/lib/core/session';
import { coreChatApi } from '@/lib/core/chat/coreWorld';
import type { ChatRingFriend } from '@/lib/core/chat/types';
import { FRIEND_WORDS, cleanFriendCode, friendCodeComplete, friendReason, leftJa, makeFriendCode, redeemFriendCode, removeFriend, showFriendCode, type FriendReason } from '@/lib/core/friends';
import { memberLookOf } from '@/lib/core/memberLook';

/**
 * /lab/dachi (stage 4A): become ダチ and see them. Core only (NEXT_PUBLIC_CORE_URL + ?core=1 or a core login). Design: design/spec/moon-core/FRIENDS.md.
 *   1. 「コードを だす」 shows a one-time code (24 h, one use); the friend types it in 「コードを いれる」; both are ダチ at once (no second "accept": the code IS the agreement of the person who shows it).
 *   2. the list is the Moon's ring (most recent chat first); a tap opens the chat; the small mark opens 「はずす」 / 「ブロック」 (a second tap confirms).
 * Words are few, brush plates, no emoji. The list refreshes every 8 s (a new friend appears for the person who showed the code).
 */
const T = TOKENS.night;
const CODE_KEY = 'obolo.dachi.code';
type Mine = { code: string; expiresAt: string };
const loadMine = (): Mine | null => { try { const v = JSON.parse(sessionStorage.getItem(CODE_KEY) ?? 'null') as Mine | null; return v && Date.parse(v.expiresAt) > Date.now() ? v : null; } catch { return null; } };
const saveMine = (m: Mine | null) => { try { if (m) sessionStorage.setItem(CODE_KEY, JSON.stringify(m)); else sessionStorage.removeItem(CODE_KEY); } catch { /* private mode: it lasts until reload */ } };

function Row({ f, seed, open, onOpen, onChat, children }: { f: ChatRingFriend; seed: number; open: boolean; onOpen: () => void; onChat: () => void; children: ReactNode }) {
  // the same person as the plaza and the chat (lib/core/memberLook.ts): the scene figure when the member has one, else the paired stand-in chibi
  const look = memberLookOf(f.userId, f);
  const face = look.figureUrl ?? `/lab/chibi2d/${look.chibi}-t.webp`;
  return (
    <div data-friend={f.userId} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <BrushPlate seed={seed} fill={T.plate} line={T.plateLine} r={24} style={{ minHeight: 68, padding: '6px 8px 6px 12px', color: T.plateInk }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <button data-open-chat aria-label={`${f.displayName}と はなす`} onClick={onChat} style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 12, background: 'none', border: 0, padding: 0, minHeight: TAP, cursor: 'pointer', textAlign: 'left', fontFamily: FONT, color: T.plateInk }}>
          <span aria-hidden style={{ width: 48, height: 48, borderRadius: '50%', flex: 'none', background: `#f3e4c2 url(${face}) 50% 3%/210% auto no-repeat`, border: `2px solid ${T.plateLine}` }} />
          <span style={{ fontWeight: 900, fontSize: 20, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.displayName}</span>
          {f.unread > 0 && <span data-unread={f.unread} style={{ flex: 'none', minWidth: 24, height: 24, borderRadius: 12, background: T.ringLine, color: T.ink, fontSize: 14, fontWeight: 900, display: 'grid', placeItems: 'center', padding: '0 6px' }}>{f.unread}</span>}
        </button>
        <button data-more aria-label="そのほか" aria-expanded={open} onClick={onOpen} style={{ flex: 'none', width: TAP + 4, height: TAP + 4, background: 'none', border: 0, cursor: 'pointer', display: 'grid', placeItems: 'center' }}>
          <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden><circle cx="5" cy="13" r="2.4" fill={T.plateInk} /><circle cx="13" cy="13" r="2.4" fill={T.plateInk} /><circle cx="21" cy="13" r="2.4" fill={T.plateInk} /></svg>
        </button>
        </div>
      </BrushPlate>
      {open && <div style={{ display: 'flex', gap: 10 }}>{children}</div>}
    </div>
  );
}

function Dachi() {
  const api = useMemo(() => coreChatApi(), []);
  const [on, setOn] = useState<boolean | null>(null);
  const [signedIn, setSignedIn] = useState(false);
  const [ring, setRing] = useState<ChatRingFriend[] | null>(null);
  const [blocks, setBlocks] = useState<{ userId: string; displayName: string | null }[]>([]);
  const [mine, setMine] = useState<Mine | null>(null);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<FriendReason | null>(null);
  const [okName, setOkName] = useState<string | null>(null);
  const [menu, setMenu] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const failures = useRef(0);

  useEffect(() => {
    const active = coreActive();
    setOn(active);
    setSignedIn(!!coreSession.get() || !!coreDevUser());
    setMine(loadMine());
  }, []);

  const refresh = useCallback(async () => {
    try {
      const [r, b] = await Promise.all([api.ring({ limit: 50 }), api.blocks()]);
      setRing(r.items);
      setBlocks(b.items);
      failures.current = 0;
    } catch (e) {
      failures.current += 1;
      if ((e as { code?: string }).code === 'UNAUTHENTICATED') { coreSession.clear(); setSignedIn(false); }
    }
  }, [api]);
  useEffect(() => {
    if (!on || !signedIn) return;
    let live = true;
    let t: number | undefined;
    const loop = async () => {
      await refresh();
      if (live) t = window.setTimeout(() => void loop(), Math.min(60_000, 8000 * 2 ** Math.min(failures.current, 3)));
    };
    void loop();
    const wake = () => { if (document.visibilityState === 'visible') void refresh(); };
    document.addEventListener('visibilitychange', wake);
    return () => { live = false; if (t) clearTimeout(t); document.removeEventListener('visibilitychange', wake); };
  }, [on, signedIn, refresh]);

  const show = async () => {
    if (busy) return;
    setBusy(true); setErr(null);
    const r = await makeFriendCode();
    setBusy(false);
    if (!r.ok) { setErr(friendReason(r.error)); return; }
    setMine(r.value); saveMine(r.value);
  };
  const enter = async () => {
    if (busy || !friendCodeComplete(typed)) return;
    setBusy(true); setErr(null); setOkName(null);
    const r = await redeemFriendCode(typed);
    setBusy(false);
    if (!r.ok) { setErr(friendReason(r.error)); return; }
    setTyped(''); setOkName(r.value.friend.displayName);
    void refresh();
  };
  const chat = (id: string) => window.location.assign(`${ROUTES.chat}?with=${id}`);
  const doRemove = async (id: string) => {
    if (confirm !== `rm:${id}`) { setConfirm(`rm:${id}`); return; }
    setConfirm(null); setMenu(null);
    const r = await removeFriend(id);
    if (!r.ok) { setErr(friendReason(r.error)); return; }
    void refresh();
  };
  const doBlock = async (id: string) => {
    if (confirm !== `bl:${id}`) { setConfirm(`bl:${id}`); return; }
    setConfirm(null); setMenu(null);
    try { await api.block(id); } catch { setErr('other'); return; }
    void refresh();
  };
  const doUnblock = async (id: string) => { try { await api.unblock(id); } catch { setErr('other'); return; } void refresh(); };

  const page = (children: ReactNode) => (
    <div data-dachi style={{ position: 'fixed', inset: 0, display: 'flex', flexDirection: 'column', background: T.bg, color: T.ink, fontFamily: FONT, overflow: 'hidden' }}>
      <Backdrop t={T} />
      <div style={{ position: 'relative', zIndex: 1, flex: 1, minHeight: 0, width: '100%', maxWidth: 520, margin: '0 auto', overflowY: 'auto', padding: 'max(18px,env(safe-area-inset-top)) 22px max(24px,env(safe-area-inset-bottom))', display: 'flex', flexDirection: 'column', gap: 16 }}>{children}</div>
    </div>
  );
  const h = (s: string) => <h2 style={{ margin: '8px 4px 0', fontWeight: 900, fontSize: 22 }}>{s}</h2>;
  if (on === null) return page(null);
  if (!CORE_URL || !on) return page(<h1 style={{ margin: 0, fontSize: 30 }}>コアが ないよ</h1>);
  if (!signedIn) return page(<><h1 style={{ margin: 0, fontSize: 30 }}>ログインしてね</h1><PlateButton t={T} seed={5} onClick={() => window.location.assign(`${ROUTES.login}?next=${ROUTES.enter}`)} data-cta="login">ログイン</PlateButton></>);

  return page(<>
    <h1 style={{ margin: '4px 4px 0', fontWeight: 900, fontSize: 30 }}>ダチ</h1>

    {h('コードを だす')}
    {mine ? (
      <BrushPlate seed={11} fill={T.plate} line={T.plateLine} r={26} style={{ padding: '16px 18px', textAlign: 'center', color: T.plateInk }}>
        <div data-my-code aria-label="わたしの コード" style={{ fontWeight: 900, fontSize: 38, letterSpacing: '.14em' }}>{showFriendCode(mine.code)}</div>
        <div style={{ fontSize: 15, marginTop: 4, opacity: 0.8 }}>{leftJa(mine.expiresAt)} ・ ひとり いちど</div>
      </BrushPlate>
    ) : null}
    <PlateButton t={T} seed={12} primary={!mine} disabled={busy} onClick={show} data-cta="show-code">{mine ? 'あたらしい コード' : 'コードを だす'}</PlateButton>

    {h('コードを いれる')}
    <BrushPlate seed={13} fill={T.plate} line={T.plateLine} r={24} style={{ height: 66 }}>
      <input data-code-in aria-label="ともだちの コード" value={showFriendCode(typed)} onChange={(e) => setTyped(cleanFriendCode(e.target.value))} placeholder="XXXX-XXXX" autoCapitalize="characters" autoCorrect="off" spellCheck={false} autoComplete="off"
        onKeyDown={(e) => { if (e.key === 'Enter') void enter(); }}
        style={{ width: '100%', height: 66, boxSizing: 'border-box', padding: '0 22px', border: 0, background: 'none', outline: 'none', fontSize: 28, fontWeight: 900, letterSpacing: '.14em', textAlign: 'center', color: T.plateInk, fontFamily: FONT }} />
    </BrushPlate>
    <PlateButton t={T} seed={14} disabled={busy || !friendCodeComplete(typed)} onClick={enter} data-cta="redeem">ダチに なる</PlateButton>
    <p role="status" data-note={err ?? (okName ? 'ok' : '')} style={{ margin: '0 4px', minHeight: 24, fontWeight: 700, fontSize: 16 }}>{err ? FRIEND_WORDS[err] : okName ? `${okName}と ダチに なったよ` : '\u00a0'}</p>

    {h('みんな')}
    {ring === null && <p style={{ margin: '0 4px', opacity: 0.8 }}>…</p>}
    {ring?.length === 0 && <p data-empty style={{ margin: '0 4px', opacity: 0.85, fontWeight: 700 }}>まだ いないよ</p>}
    {ring?.map((f, i) => (
      <Row key={f.userId} f={f} seed={30 + i} open={menu === f.userId} onOpen={() => { setMenu(menu === f.userId ? null : f.userId); setConfirm(null); }} onChat={() => chat(f.userId)}>
        <PlateButton t={T} seed={50 + i} primary={false} onClick={() => void doRemove(f.userId)} data-cta="remove" style={{ minHeight: 48, fontSize: 16 }}>{confirm === `rm:${f.userId}` ? 'ほんとうに はずす' : 'はずす'}</PlateButton>
        <PlateButton t={T} seed={70 + i} primary={false} onClick={() => void doBlock(f.userId)} data-cta="block" style={{ minHeight: 48, fontSize: 16 }}>{confirm === `bl:${f.userId}` ? 'ほんとうに ブロック' : 'ブロック'}</PlateButton>
      </Row>
    ))}

    {blocks.length > 0 && <>
      {h('ブロックしてる')}
      {blocks.map((b, i) => (
        <BrushPlate key={b.userId} seed={90 + i} fill={T.plate} line={T.plateLine} r={22} style={{ minHeight: 56, padding: '4px 8px 4px 18px', color: T.plateInk }} data-blocked={b.userId}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}><span style={{ fontWeight: 900, fontSize: 18 }}>{b.displayName ?? 'いなくなった ダチ'}</span>
          <button data-cta="unblock" onClick={() => void doUnblock(b.userId)} style={{ minHeight: TAP, padding: '0 14px', background: 'none', border: 0, fontFamily: FONT, fontWeight: 900, fontSize: 16, color: T.plateInk, cursor: 'pointer' }}>ゆるす</button></div>
        </BrushPlate>
      ))}
    </>}

    <div style={{ marginTop: 'auto', paddingTop: 12, display: 'flex', flexDirection: 'column', gap: 12 }}>
      <PlateButton t={T} seed={98} onClick={() => window.location.assign(ROUTES.enter)} data-cta="to-plaza">ひろばへ</PlateButton>
      <PlateButton t={T} seed={99} primary={false} onClick={() => window.location.assign(ROUTES.chat)} data-cta="to-chat">チャットへ</PlateButton>
    </div>
  </>);
}

export default function Page() { return <Suspense fallback={null}><Dachi /></Suspense>; }
