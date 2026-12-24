'use client';

import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { PlateButton } from '@/components/profile/ui';
import { BrushPlate } from '@/components/moonchat/BrushPlate';
import { FONT } from '@/components/profile/theme';
import { Actions, FT, FriendPage, Quiet, Title } from './FriendShell';
import { CORE_URL, coreActive, coreDevUser, setCoreFlag } from '@/lib/core/flag';
import { coreSession } from '@/lib/core/session';
import { ROUTES } from '@/lib/core/newWorld';
import { FRIEND_NEW_PATH, friendLinks, friendPagePath, friendTokenFrom } from '@/lib/core/friendLink';
import { leftJa } from '@/lib/core/friends';

/**
 * 「ともだちに なる」 (/friends/new): MY friend link as a QR (drawn here, no outside service) and ONE button 「リンクを おくる」 (the phone's share sheet, else copy).
 * The link is the whole way in: whoever opens it (a phone camera reads the QR) sees my name and taps once. It lives 24 hours, is used by one person, and 「あたらしく つくる」 ends it.
 * 「コードを いれる」 is the quiet fallback: a pasted link or a typed code (any case, hyphens or not) goes to the same confirm page.
 * When my link was used the screen says so by itself (it asks the core every 6 seconds).
 */
type Mine = { link: string; expiresAt: string };
const POLL_MS = 6000;
const QUIET: CSSProperties = { minHeight: 44, padding: '8px 6px', border: 0, background: 'none', color: FT.ink, opacity: 0.85, fontFamily: FONT, fontSize: 15, fontWeight: 500, textDecoration: 'underline', cursor: 'pointer' };

export function BecomeFriends() {
  const [state, setState] = useState<'boot' | 'off' | 'login' | 'ready' | 'offline'>('boot');
  const [mine, setMine] = useState<Mine | null>(null);
  const [qr, setQr] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [used, setUsed] = useState(false);
  const [typing, setTyping] = useState(false);
  const [typed, setTyped] = useState('');
  const [now, setNow] = useState(() => Date.now());
  const seen = useRef<Mine | null>(null);

  const make = useCallback(async () => {
    setBusy(true); setNote(''); setUsed(false);
    const r = await friendLinks.make();
    setBusy(false);
    if (!r.ok) { setNote(r.error.status === 0 ? 'つながらないよ' : r.error.code === 'RATE_LIMITED' ? 'すこし まってね' : 'うまく いかなかったよ'); return; }
    seen.current = r.value; setMine(r.value);
  }, []);

  const load = useCallback(async () => {
    const r = await friendLinks.mine();
    if (!r.ok) {
      if (r.error.code === 'UNAUTHENTICATED') { coreSession.clear(); setState('login'); return; }
      setState((s) => (s === 'boot' ? 'offline' : s)); // a blip while the screen is open changes nothing
      return;
    }
    setState('ready');
    if (r.value.link && r.value.expiresAt) { seen.current = { link: r.value.link, expiresAt: r.value.expiresAt }; setMine(seen.current); return; }
    // the link I was showing is gone before its time = somebody used it (or I made a new one on another phone)
    if (seen.current && Date.parse(seen.current.expiresAt) > Date.now()) { setMine(null); setUsed(true); return; }
    await make();
  }, [make]);

  useEffect(() => {
    if (!CORE_URL) { setState('off'); return; }
    setCoreFlag(true);
    if (!coreActive() || (!coreSession.get() && !coreDevUser())) { setState('login'); return; }
    void load();
  }, [load]);
  useEffect(() => { if (state === 'login') window.location.replace(`${ROUTES.login}?next=${FRIEND_NEW_PATH}`); }, [state]);
  useEffect(() => {
    if (state !== 'ready') return;
    const id = window.setInterval(() => { if (document.visibilityState === 'visible') { setNow(Date.now()); void load(); } }, POLL_MS);
    return () => window.clearInterval(id);
  }, [state, load]);

  const link = mine?.link ?? '';
  useEffect(() => {
    let live = true;
    if (!link) { setQr(''); return; }
    // drawn on this device (the qrcode package); the link goes nowhere
    void import('qrcode').then((m) => m.toDataURL(link, { margin: 2, width: 480, errorCorrectionLevel: 'M' })).then((u) => { if (live) setQr(u); }).catch(() => { if (live) setQr(''); });
    return () => { live = false; };
  }, [link]);

  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(link); } catch { const ta = document.createElement('textarea'); ta.value = link; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch { /* the link stays visible */ } ta.remove(); }
    setCopied(true); window.setTimeout(() => setCopied(false), 2000);
  };
  const send = async () => {
    if (!link) return;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') { try { await navigator.share({ url: link, title: 'OBOLO' }); return; } catch (e) { if ((e as { name?: string }).name === 'AbortError') return; } }
    await copy();
  };
  const token = friendTokenFrom(typed);
  const open = () => { if (token) window.location.assign(friendPagePath(token)); };
  const back = <PlateButton t={FT} seed={96} primary={false} onClick={() => window.location.assign(ROUTES.friends)} data-cta="to-friends">ともだち いちらん</PlateButton>;

  if (state === 'boot' || state === 'login') return <FriendPage data-become="boot">{null}</FriendPage>;
  if (state === 'off') return <FriendPage data-become="off"><Title>まだ ひらいてないよ</Title><Actions><PlateButton t={FT} seed={91} primary={false} onClick={() => window.location.assign('/')} data-cta="home">ホームへ</PlateButton></Actions></FriendPage>;
  if (state === 'offline') return <FriendPage data-become="offline"><Title>つながらないよ</Title><Quiet>すこし まって、もういちど ためしてね</Quiet><Actions><PlateButton t={FT} seed={92} onClick={() => { setState('boot'); void load(); }} data-cta="retry">もういちど</PlateButton>{back}</Actions></FriendPage>;

  return (
    <FriendPage data-become="ready" scroll>
      <Title>ともだちに なる</Title>
      {used ? (
        <div data-become-used style={{ display: 'flex', flexDirection: 'column', gap: 14, alignItems: 'center', textAlign: 'center', margin: '10px 0' }}>
          <Quiet>リンクが つかわれたよ</Quiet>
          <PlateButton t={FT} seed={93} disabled={busy} onClick={() => void make()} data-cta="make">あたらしく つくる</PlateButton>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
          <BrushPlate seed={94} fill="#fffdf6" line={FT.plateLine} r={26} style={{ width: 'min(64vw, 280px)', aspectRatio: '1 / 1', padding: 6 }}>
            {qr ? <img data-become-qr src={qr} alt="QR" style={{ width: '100%', height: '100%', display: 'block', borderRadius: 18, imageRendering: 'pixelated' }} /> : <div data-become-qr-wait style={{ width: '100%', height: '100%' }} />}
          </BrushPlate>
          <Quiet data-become-left>{mine ? `${leftJa(mine.expiresAt, now)} ・ ひとり いちど` : '\u00a0'}</Quiet>
          <code data-friend-link style={{ fontSize: 12, opacity: 0.7, overflowWrap: 'anywhere', textAlign: 'center', userSelect: 'all' }}>{link || '\u00a0'}</code>
        </div>
      )}
      <p role="alert" data-become-note style={{ margin: '0 4px', minHeight: 20, fontWeight: 700, fontSize: 15, textAlign: 'center' }}>{note || '\u00a0'}</p>
      <Actions>
        {!used && <PlateButton t={FT} seed={95} disabled={!link} onClick={() => void send()} data-cta="send-link">{copied ? 'コピーしたよ' : 'リンクを おくる'}</PlateButton>}
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 18, flexWrap: 'wrap' }}>
          {!used && <button type="button" data-cta="make" disabled={busy} onClick={() => void make()} style={QUIET}>あたらしく つくる</button>}
          {!typing && <button type="button" data-cta="have-code" onClick={() => setTyping(true)} style={QUIET}>コードを いれる</button>}
        </div>
        {typing && (
          <div data-become-type style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <BrushPlate seed={97} fill={FT.plate} line={FT.plateLine} r={24} style={{ height: 60 }}>
              <input data-code-in aria-label="リンクか コード" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="リンクか コード" autoFocus autoCapitalize="characters" autoCorrect="off" spellCheck={false} autoComplete="off"
                onKeyDown={(e) => { if (e.key === 'Enter') open(); }}
                style={{ width: '100%', height: 60, boxSizing: 'border-box', padding: '0 20px', border: 0, background: 'none', outline: 'none', fontSize: 20, fontWeight: 700, textAlign: 'center', color: FT.plateInk, fontFamily: FONT }} />
            </BrushPlate>
            <PlateButton t={FT} seed={98} disabled={!token} onClick={open} data-cta="open-code">つぎへ</PlateButton>
          </div>
        )}
        {back}
      </Actions>
    </FriendPage>
  );
}
