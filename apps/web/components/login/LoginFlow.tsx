'use client';

import { useCallback, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { ProfileFlow } from '@/components/profile/ProfileFlow';
import { PlateButton, Backdrop, TAP, Figure, GeneratedFigureCtx, StandInCtx } from '@/components/profile/ui';
import { lookOf, standInFor } from '@/lib/profile/look';
import { FONT, TOKENS, type Tokens } from '@/components/profile/theme';
import { BrushPlate } from '@/components/moonchat/BrushPlate';
import { CODE_LENGTH, cleanCode, inviteFromPaste, isEmailLike, loginReason, logout, pendingInvite, previewInvite, requestCode, verifyCode, type InvitePreview, type LoginReason } from '@/lib/core/authClient';
import { CORE_URL, setCoreFlag } from '@/lib/core/flag';
import { friendPagePath, isFriendPath, pendingFriend } from '@/lib/core/friendLink';
import { coreSession } from '@/lib/core/session';
import { coreHumanOpen, corePhotoPathOpen, createCoreAdapter } from '@/lib/profile/coreAdapter';
import { createCoreFigureApi } from '@/lib/profile/figureClient';
import { resumeDraftOf, shouldResume, type ResumeInfo } from '@/lib/profile/figureFlow';
import type { Profile } from '@/lib/profile/adapter';

/**
 * The sign-in screen (/login, /lab/login) and the invite screen (/join/<code>): core-native sign-in (e-mail + 6-digit code), then the profile flow for a new account, then the Moon.
 * The app is invite-only and the invite is a LINK: /join/<code> shows the welcome (who sent it) and asks for the e-mail; /login is for returning members only (e-mail + code),
 * with a small 「コードを もっている」 for someone who was handed a bare code (it sends them to /join/<code>). Opening a link never uses it up (the preview only looks).
 * Needs NEXT_PUBLIC_CORE_URL. The one-time code is NOT shown here: the local core prints it in its own terminal.
 *   ?look=night|paper   ?next=/enter   where 「つきへ」 goes (a path on this site)
 * Token storage: lib/core/session.ts (localStorage, own key; choice documented there). The invite of this tab: sessionStorage only (authClient pendingInvite).
 */
type Phase = 'boot' | 'closed' | 'offline' | 'email' | 'code' | 'profile' | 'ready' | 'nocore';
const WORDS: Record<LoginReason, string> = {
  email: 'メールを たしかめてね',
  code: 'コードが ちがうよ',
  wait: 'すこし まってね',
  network: 'つながらないよ',
  other: 'うまく いかなかったよ',
};

const field = (t: Tokens, seed: number, children: ReactNode) => (
  <BrushPlate seed={seed} fill={t.plate} line={t.plateLine} r={24} style={{ height: 66 }}>{children}</BrushPlate>
);
const inputStyle = (t: Tokens, extra: CSSProperties = {}): CSSProperties => ({ width: '100%', height: 66, boxSizing: 'border-box', padding: '0 22px', border: 0, background: 'none', outline: 'none', fontSize: 22, fontWeight: 700, color: t.plateInk, fontFamily: FONT, ...extra });

export function LoginFlow({ joinCode }: { joinCode?: string }) {
  const look = (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('look') === 'paper') ? 'paper' : 'night';
  const t = TOKENS[look];
  const [phase, setPhase] = useState<Phase>('boot');
  const [email, setEmail] = useState('');
  const [gift, setGift] = useState<InvitePreview | null>(null);
  const [haveCode, setHaveCode] = useState(false);
  const [pasted, setPasted] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0); // seconds until the next code may be asked for
  useEffect(() => { if (wait <= 0) return; const id = window.setTimeout(() => setWait((n) => n - 1), 1000); return () => window.clearTimeout(id); }, [wait]);
  const [err, setErr] = useState<LoginReason | null>(null);
  const [showPhoto, setShowPhoto] = useState(false);
  const [showHuman, setShowHuman] = useState(false);
  const [mine, setMine] = useState<Profile | null>(null); // the saved profile of a returning member (the おかえり screen shows who they are)
  const [resume, setResume] = useState<(ResumeInfo & { birthStored?: boolean }) | null>(null);
  const adapter = useMemo(() => createCoreAdapter(), []);
  const figureApi = useMemo(() => createCoreFigureApi(), []);
  const next = useCallback(() => {
    const n = new URLSearchParams(window.location.search).get('next');
    if (n && /^\/[A-Za-z0-9/_-]*$/.test(n)) return n;
    // a friend link opened before signing in: this tab remembers it (30 minutes), so a reload of the sign-in still comes back to it
    const held = pendingFriend.get();
    if (held) return friendPagePath(held);
    return joinCode ? '/enter' : '/lab/moon-chat';
  }, [joinCode]);

  // where a returning visitor lands: a saved session with a complete profile skips the profile flow
  const route = useCallback(async () => {
    const r = await adapter.get();
    if (!r.ok) { if (r.error.code === 'UNAUTHENTICATED') setPhase('email'); else { setErr('network'); setPhase('email'); } return; }
    setShowHuman(await coreHumanOpen()); // the human maker only on a core that has it (migration 0022): else the animal flow exactly as before
    const photoOpen = await corePhotoPathOpen();
    setShowPhoto(photoOpen); // photo path only when the core's face photo AND figure job are open: otherwise animal / mask, no figure wait
    // a reload while the figure is made: the profile was saved early, so the core says "complete", but the job is the truth: resume the waiting (or failure) screen instead of "おかえり"
    setResume(null);
    if (photoOpen && r.value.avatar?.kind === 'face') {
      const job = await figureApi.status();
      if (job.ok && shouldResume(r.value, job.value)) { setResume({ job: job.value, draft: resumeDraftOf(r.value, null), birthStored: true }); setPhase('profile'); return; }
    }
    // a member who came for a friend link goes straight back to it (no 「おかえり」 stop): the link page is what they want
    if (r.value.complete && isFriendPath(next())) { window.location.replace(next()); return; }
    setMine(r.value);
    setPhase(r.value.complete ? 'ready' : 'profile'); // a new account (isNewAccount) is always incomplete, so it lands in the profile flow
  }, [adapter, figureApi, next]);
  const look3 = useCallback(async () => {
    if (!joinCode) return;
    setPhase('boot');
    const pv = await previewInvite(joinCode);
    if (!pv) { setPhase('offline'); return; }
    if (!pv.valid) { pendingInvite.clear(); setPhase('closed'); return; }
    setGift(pv); pendingInvite.set(joinCode); setPhase('email');
  }, [joinCode]);
  useEffect(() => {
    if (!CORE_URL) { setPhase('nocore'); return; }
    setCoreFlag(true);
    if (coreSession.get()) { void route(); return; }
    if (joinCode) { void look3(); return; }
    // a reload of the sign-in page in a tab that holds an invite goes back to the invite (the code lives in this tab only)
    const held = pendingInvite.get();
    if (held) { window.location.replace(`/join/${held}`); return; }
    setPhase('email');
  }, [route, joinCode, look3]);

  const send = async () => {
    if (busy || wait > 0 || !isEmailLike(email)) return;
    setBusy(true); setErr(null);
    const r = await requestCode(email, joinCode);
    setBusy(false);
    if (!r.ok) { setErr(loginReason(r.error)); if (r.error.status === 429) setWait(r.error.retryAfter ?? 60); return; }
    setWait(r.value.resendAfterSeconds || 60);
    setCode(''); setPhase('code');
  };
  const verify = async () => {
    if (busy || cleanCode(code).length !== CODE_LENGTH) return;
    setBusy(true); setErr(null);
    const r = await verifyCode(email, code);
    if (!r.ok) { setBusy(false); setErr(loginReason(r.error)); return; }
    pendingInvite.clear();
    await route();
    setBusy(false);
  };
  const out = async () => { setBusy(true); await logout(); setBusy(false); setEmail(''); setCode(''); setErr(null); if (joinCode) { window.location.assign('/login'); return; } setPhase('email'); };
  const openPasted = (v: string) => { setPasted(v); const c = inviteFromPaste(v); if (c) window.location.assign(`/join/${c}`); };

  const col = (children: ReactNode) => (
    <div data-login data-phase={phase} style={{ position: 'fixed', inset: 0, display: 'flex', flexDirection: 'column', background: t.bg, color: t.ink, fontFamily: FONT, overflow: 'hidden' }}>
      <Backdrop t={t} />
      <div style={{ position: 'relative', zIndex: 1, display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, width: '100%', maxWidth: 520, margin: '0 auto', padding: 'max(18px,env(safe-area-inset-top)) 22px max(18px,env(safe-area-inset-bottom))' }}>{children}</div>
    </div>
  );
  const title = (s: string) => <h1 style={{ margin: 0, fontWeight: 900, fontSize: 30, lineHeight: 1.25, letterSpacing: '.02em', padding: '10px 4px 18px', wordBreak: 'keep-all', overflowWrap: 'anywhere' }}>{s}</h1>;
  const note = <p role="alert" data-error={err ?? ''} style={{ margin: '12px 4px 0', minHeight: 22, fontWeight: 700, fontSize: 15, color: t.ink }}>{err ? WORDS[err] : '\u00a0'}</p>;

  if (phase === 'boot') return col(null);
  if (phase === 'nocore') return col(<>{title('コアが ないよ')}</>);
  if (phase === 'profile') {
    return (
      <StandInCtx.Provider value={coreSession.get()?.userId ? standInFor(coreSession.get()!.userId) : 'e05'}>
      <ProfileFlow adapter={adapter} figureApi={showPhoto ? figureApi : undefined} resume={resume ?? undefined} look={look} showPhoto={showPhoto} showHuman={showHuman} labNotes={false} onSaved={() => undefined} onDone={() => { window.location.assign(next()); }} />
      </StandInCtx.Provider>
    );
  }
  if (phase === 'ready') {
    return col(<>
      {title('おかえり')}
      {mine && (() => { const lk = lookOf(mine); return (
        <div data-welcome-me style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, flex: 1, minHeight: 0, justifyContent: 'center' }}>
          <StandInCtx.Provider value={coreSession.get()?.userId ? standInFor(coreSession.get()!.userId) : 'e05'}>
            <GeneratedFigureCtx.Provider value={lk.figureUrl ?? null}>
              <Figure t={t} spec={lk.mc ?? null} acc={lk.acc ?? null} h="min(44vh, 360px)" />
            </GeneratedFigureCtx.Provider>
          </StandInCtx.Provider>
          <b data-welcome-name style={{ fontSize: 28 }}>{mine.displayName}</b>
        </div>
      ); })()}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginTop: 'auto' }}>
        <PlateButton t={t} seed={11} onClick={() => window.location.assign(next())} data-cta="moon">つきへ</PlateButton>
        <PlateButton t={t} seed={12} primary={false} onClick={out} disabled={busy} data-cta="logout">ログアウト</PlateButton>
      </div>
    </>);
  }
  if (phase === 'code') {
    return col(<>
      {title('コードを いれてね')}
      {field(t, 21, <input data-code aria-label="コード" value={code} onChange={(e) => setCode(cleanCode(e.target.value))} inputMode="numeric" autoComplete="one-time-code" autoFocus maxLength={CODE_LENGTH} placeholder="000000"
        onKeyDown={(e) => { if (e.key === 'Enter') void verify(); }} style={inputStyle(t, { fontSize: 32, letterSpacing: '.3em', textAlign: 'center' })} />)}
      {note}
      {!joinCode && <p data-hint="invite" style={{ margin: '4px 4px 0', fontWeight: 500, fontSize: 14, lineHeight: 1.5, color: t.sub }}>メールが こないときは、しょうたいの リンクから きてね</p>}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginTop: 'auto' }}>
        <PlateButton t={t} seed={22} disabled={busy || cleanCode(code).length !== CODE_LENGTH} onClick={verify} data-cta="verify">はいる</PlateButton>
        <PlateButton t={t} seed={24} primary={false} disabled={busy || wait > 0} onClick={send} data-cta="resend" data-wait={wait}>{wait > 0 ? `もういちど おくる (${wait})` : 'もういちど おくる'}</PlateButton>
        <PlateButton t={t} seed={23} primary={false} onClick={() => { setErr(null); setPhase('email'); }} data-cta="back">もどる</PlateButton>
      </div>
    </>);
  }
  if (phase === 'closed' || phase === 'offline') {
    return col(<>
      {title(phase === 'closed' ? 'このリンクは もう つかえないよ' : 'つながらないよ')}
      <p data-closed={phase} style={{ margin: '0 4px', fontWeight: 500, fontSize: 17, lineHeight: 1.7, wordBreak: 'keep-all', overflowWrap: 'anywhere' }}>{phase === 'closed' ? 'おくってくれた ひとに、あたらしい リンクを もらってね' : 'すこし まって、もういちど ためしてね'}</p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginTop: 'auto' }}>
        {phase === 'offline' ? <PlateButton t={t} seed={51} onClick={() => void look3()} data-cta="retry">もういちど</PlateButton>
          : <PlateButton t={t} seed={52} primary={false} onClick={() => window.location.assign('/login')} data-cta="to-login">おかえり</PlateButton>}
      </div>
    </>);
  }
  const who = joinCode && gift?.inviterName ? `${gift.inviterName}さんから しょうたいされたよ` : joinCode ? 'ようこそ' : 'おかえり';
  return col(<>
    {title(who)}
    {joinCode && gift && gift.mana > 0 && <p data-gift style={{ margin: '-8px 4px 14px', fontWeight: 500, fontSize: 16, color: t.sub }}>マナ {gift.mana} が もらえるよ</p>}
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {field(t, 31, <input data-email aria-label="メール" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="メール" autoComplete="email" inputMode="email" autoCapitalize="off" autoCorrect="off" spellCheck={false}
        onKeyDown={(e) => { if (e.key === 'Enter') void send(); }} style={inputStyle(t)} />)}
    </div>
    {note}
    {!joinCode && <p data-quiet style={{ margin: '4px 4px 0', fontWeight: 500, fontSize: 14, lineHeight: 1.6, color: t.sub, wordBreak: 'keep-all', overflowWrap: 'anywhere' }}>しょうたいされた ひとだけが はいれるよ。しょうたいの リンクから きてね。</p>}
    {!joinCode && (haveCode
      ? <div style={{ marginTop: 14 }}>{field(t, 35, <input data-paste aria-label="コード" value={pasted} onChange={(e) => openPasted(e.target.value)} onPaste={(e) => { const v = e.clipboardData.getData('text'); if (inviteFromPaste(v)) { e.preventDefault(); openPasted(v); } }} placeholder="コードを はりつけて" autoFocus autoCapitalize="characters" autoCorrect="off" spellCheck={false} onKeyDown={(e) => { if (e.key === 'Enter') openPasted(pasted); }} style={inputStyle(t, { fontSize: 20, letterSpacing: '.1em' })} />)}</div>
      : <button type="button" data-cta="have-code" onClick={() => setHaveCode(true)} style={{ alignSelf: 'flex-start', margin: '14px 0 0', padding: '10px 4px', minHeight: 44, border: 0, background: 'none', color: t.sub, fontFamily: FONT, fontSize: 14, fontWeight: 500, textDecoration: 'underline', cursor: 'pointer' }}>コードを もっている</button>)}
    <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: 14 }}>
      <PlateButton t={t} seed={33} disabled={busy || wait > 0 || !isEmailLike(email)} onClick={send} data-cta="send">おくる</PlateButton>
    </div>
  </>);
}

