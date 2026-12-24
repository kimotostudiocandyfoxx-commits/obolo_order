'use client';

import { useCallback, useEffect, useState } from 'react';
import { PlateButton } from '@/components/profile/ui';
import { Actions, FT, FriendPage, OwnerFigure, Quiet, Title } from './FriendShell';
import { CORE_URL, coreDevUser, setCoreFlag } from '@/lib/core/flag';
import { coreSession } from '@/lib/core/session';
import { ROUTES } from '@/lib/core/newWorld';
import { FRIEND_NEW_PATH, friendPagePath, friendTokenFrom, friendLinks, pendingFriend, screenOf, type LinkOwner, type LinkScreen } from '@/lib/core/friendLink';
import { friendReason, redeemFriendCode } from '@/lib/core/friends';

/**
 * /f/<token>: a friend LINK opened by a member (FRIENDS.md). Opening only LOOKS (nothing is spent, the owner is told nothing); the ONE button spends it.
 *   not signed in -> the calm sign-in (it comes back here: ?next= and a 30-minute note in this tab)
 *   signed in     -> "<name>さんと ともだちに なる?" with their figure, one button, a quiet 「やめる」
 *   after the tap -> both are ダチ at once; 「チャットを ひらく」 and 「ともだち いちらん」
 * Every other case is one calm screen with one way back (invalid / used / expired / blocked all look the same on purpose).
 */
type View = { s: 'boot' } | { s: LinkScreen | 'nocore'; owner?: LinkOwner | null } | { s: 'done'; owner: LinkOwner; userId: string };

const safeDecode = (s: string): string => { try { return decodeURIComponent(s); } catch { return ''; } };

export function FriendLinkPage({ token: raw }: { token: string }) {
  const token = friendTokenFrom(`/f/${safeDecode(raw)}`);
  const [v, setV] = useState<View>({ s: 'boot' });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const look = useCallback(async () => {
    if (!token) { setV({ s: 'invalid' }); return; }
    if (!CORE_URL) { setV({ s: 'nocore' }); return; }
    setCoreFlag(true);
    if (!coreSession.get() && !coreDevUser()) {
      // not signed in: remember where to come back to, then the calm sign-in (e-mail + 6 digits)
      pendingFriend.set(token);
      window.location.replace(`${ROUTES.login}?next=${friendPagePath(token)}`);
      return;
    }
    setV({ s: 'boot' });
    const r = await friendLinks.look(token);
    const s = screenOf(r);
    if (s === 'login') { pendingFriend.set(token); coreSession.clear(); window.location.replace(`${ROUTES.login}?next=${friendPagePath(token)}`); return; }
    if (s !== 'offline' && s !== 'wait') pendingFriend.clear(); // the sign-in round trip is over
    setV({ s, owner: r.ok ? r.value.owner : null });
  }, [token]);
  useEffect(() => { void look(); }, [look]);

  const confirm = async () => {
    if (busy || !token || v.s !== 'confirm' || !v.owner) return;
    setBusy(true); setMsg('');
    const r = await redeemFriendCode(token);
    setBusy(false);
    if (!r.ok) {
      const why = friendReason(r.error);
      if (why === 'invalid') { setV({ s: 'invalid' }); return; }
      if (why === 'login') { pendingFriend.set(token); window.location.replace(`${ROUTES.login}?next=${friendPagePath(token)}`); return; }
      setMsg(why === 'network' ? 'つながらないよ' : why === 'wait' ? 'すこし まってね' : 'うまく いかなかったよ');
      return;
    }
    pendingFriend.clear();
    setV({ s: 'done', owner: { ...v.owner, displayName: r.value.friend.displayName }, userId: r.value.friend.userId });
  };
  const go = (p: string) => window.location.assign(p);
  const list = <PlateButton t={FT} seed={82} primary={false} onClick={() => go(ROUTES.friends)} data-cta="to-friends">ともだち いちらん</PlateButton>;

  if (v.s === 'boot') return <FriendPage data-friend-link="boot">{null}</FriendPage>;
  if (v.s === 'nocore') return <FriendPage data-friend-link="nocore"><Title>まだ ひらいてないよ</Title><Actions><PlateButton t={FT} seed={81} primary={false} onClick={() => go('/')} data-cta="home">ホームへ</PlateButton></Actions></FriendPage>;
  if (v.s === 'offline') return <FriendPage data-friend-link="offline"><Title>つながらないよ</Title><Quiet>すこし まって、もういちど ためしてね</Quiet><Actions><PlateButton t={FT} seed={83} onClick={() => void look()} data-cta="retry">もういちど</PlateButton></Actions></FriendPage>;
  if (v.s === 'wait') return <FriendPage data-friend-link="wait"><Title>すこし まってね</Title><Quiet>すこし まってから、もういちど ひらいてね</Quiet><Actions><PlateButton t={FT} seed={84} onClick={() => void look()} data-cta="retry">もういちど</PlateButton></Actions></FriendPage>;
  if (v.s === 'self') return <FriendPage data-friend-link="self"><Title>これは あなたの リンクだよ</Title><Quiet>ともだちに おくって、ひらいて もらってね</Quiet><Actions><PlateButton t={FT} seed={85} onClick={() => go(FRIEND_NEW_PATH)} data-cta="to-mine">リンクを みる</PlateButton></Actions></FriendPage>;
  if (v.s === 'invalid' || v.s === 'login') return <FriendPage data-friend-link="invalid"><Title>この リンクは もう つかえないよ</Title><Quiet>おくってくれた ひとに、あたらしい リンクを もらってね</Quiet><Actions>{list}</Actions></FriendPage>;
  if (v.s === 'already' && v.owner) {
    return (
      <FriendPage data-friend-link="already">
        <Title>{v.owner.displayName}さんとは もう ともだちだよ</Title>
        <OwnerFigure owner={v.owner} />
        <Actions>
          <PlateButton t={FT} seed={86} onClick={() => go(`${ROUTES.chat}?with=${v.owner!.userId}`)} data-cta="open-chat">チャットを ひらく</PlateButton>
          {list}
        </Actions>
      </FriendPage>
    );
  }
  if (v.s === 'done') {
    return (
      <FriendPage data-friend-link="done">
        <Title data-done-name>{v.owner.displayName}さんと ともだちに なったよ</Title>
        <OwnerFigure owner={v.owner} />
        <Actions>
          <PlateButton t={FT} seed={87} onClick={() => go(`${ROUTES.chat}?with=${v.userId}`)} data-cta="open-chat">チャットを ひらく</PlateButton>
          {list}
        </Actions>
      </FriendPage>
    );
  }
  if (v.s === 'confirm' && v.owner) {
    return (
      <FriendPage data-friend-link="confirm">
        <Title data-owner-name={v.owner.displayName}>{v.owner.displayName}さんと ともだちに なる?</Title>
        <OwnerFigure owner={v.owner} />
        <p role="alert" data-confirm-msg style={{ margin: '0 4px', minHeight: 22, fontWeight: 700, fontSize: 15, textAlign: 'center' }}>{msg || '\u00a0'}</p>
        <Actions>
          <PlateButton t={FT} seed={88} disabled={busy} onClick={() => void confirm()} data-cta="confirm">ともだちに なる</PlateButton>
          <PlateButton t={FT} seed={89} primary={false} disabled={busy} onClick={() => go(ROUTES.friends)} data-cta="cancel">やめる</PlateButton>
        </Actions>
      </FriendPage>
    );
  }
  return <FriendPage data-friend-link="invalid"><Title>この リンクは もう つかえないよ</Title><Actions>{list}</Actions></FriendPage>;
}
