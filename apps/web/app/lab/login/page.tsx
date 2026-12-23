'use client';

import { Suspense, useCallback, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { ProfileFlow } from '@/components/profile/ProfileFlow';
import { PlateButton, Backdrop, TAP, Figure, GeneratedFigureCtx, StandInCtx } from '@/components/profile/ui';
import { lookOf, standInFor } from '@/lib/profile/look';
import { FONT, TOKENS, type Tokens } from '@/components/profile/theme';
import { BrushPlate } from '@/components/moonchat/BrushPlate';
import { CODE_LENGTH, canSend, cleanCode, formatInvite, rememberMode, rememberedMode, type LoginMode, loginReason, logout, requestCode, verifyCode, type LoginReason } from '@/lib/core/authClient';
import { CORE_URL, setCoreFlag } from '@/lib/core/flag';
import { coreSession } from '@/lib/core/session';
import { corePhotoPathOpen, createCoreAdapter } from '@/lib/profile/coreAdapter';
import { createCoreFigureApi } from '@/lib/profile/figureClient';
import { resumeDraftOf, shouldResume, type ResumeInfo } from '@/lib/profile/figureFlow';
import type { Profile } from '@/lib/profile/adapter';

/**
 * /lab/login: core-native sign-in (e-mail + 6-digit code, sign-up only with an invite code), then the profile flow for a new account, then the Moon chat.
 * Lab only (not in the app nav). Needs NEXT_PUBLIC_CORE_URL (the core is not there otherwise). The one-time code is NOT shown here: the local core prints it in its own terminal.
 *   ?look=night|paper   ?next=/lab/moon-chat   where 「つきへ」 goes (a path on this site)
 * Token storage: lib/core/session.ts (localStorage, own key; choice documented there).
 */
type Phase = 'boot' | 'choose' | 'email' | 'code' | 'profile' | 'ready' | 'nocore';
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

function Login() {
  const look = (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('look') === 'paper') ? 'paper' : 'night';
  const t = TOKENS[look];
  const [phase, setPhase] = useState<Phase>('boot');
  const [email, setEmail] = useState('');
  const [invite, setInvite] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<LoginMode>('back');
  const [wait, setWait] = useState(0); // seconds until the next code may be asked for
  useEffect(() => { if (wait <= 0) return; const id = window.setTimeout(() => setWait((n) => n - 1), 1000); return () => window.clearTimeout(id); }, [wait]);
  const [err, setErr] = useState<LoginReason | null>(null);
  const [showPhoto, setShowPhoto] = useState(false);
  const [mine, setMine] = useState<Profile | null>(null); // the saved profile of a returning member (the おかえり screen shows who they are)
  const [resume, setResume] = useState<(ResumeInfo & { birthStored?: boolean }) | null>(null);
  const adapter = useMemo(() => createCoreAdapter(), []);
  const figureApi = useMemo(() => createCoreFigureApi(), []);
  const next = useCallback(() => {
    const n = new URLSearchParams(window.location.search).get('next');
    return n && /^\/[A-Za-z0-9/_-]*$/.test(n) ? n : '/lab/moon-chat';
  }, []);

  // where a returning visitor lands: a saved session with a complete profile skips the profile flow
  const route = useCallback(async () => {
    const r = await adapter.get();
    if (!r.ok) { if (r.error.code === 'UNAUTHENTICATED') setPhase('choose'); else { setErr('network'); setPhase('choose'); } return; }
    const photoOpen = await corePhotoPathOpen();
    setShowPhoto(photoOpen); // photo path only when the core's face photo AND figure job are open: otherwise animal / mask, no figure wait
    // a reload while the figure is made: the profile was saved early, so the core says "complete", but the job is the truth: resume the waiting (or failure) screen instead of "おかえり"
    setResume(null);
    if (photoOpen && r.value.avatar?.kind === 'face') {
      const job = await figureApi.status();
      if (job.ok && shouldResume(r.value, job.value)) { setResume({ job: job.value, draft: resumeDraftOf(r.value, null), birthStored: true }); setPhase('profile'); return; }
    }
    setMine(r.value);
    setPhase(r.value.complete ? 'ready' : 'profile'); // a new account (isNewAccount) is always incomplete, so it lands in the profile flow
  }, [adapter, figureApi]);
  useEffect(() => {
    if (!CORE_URL) { setPhase('nocore'); return; }
    setCoreFlag(true);
    if (coreSession.get()) { void route(); return; }
    const m = rememberedMode();
    if (m) { setMode(m); setPhase('email'); } else setPhase('choose');
  }, [route]);

  const send = async () => {
    if (busy || wait > 0 || !canSend(mode, email, invite)) return;
    setBusy(true); setErr(null);
    const r = await requestCode(email, mode === 'new' ? invite : undefined);
    setBusy(false);
    if (!r.ok) { setErr(loginReason(r.error)); if (r.error.status === 429) setWait(r.error.retryAfter ?? 60); return; }
    rememberMode(mode);
    setWait(r.value.resendAfterSeconds || 60);
    setCode(''); setPhase('code');
  };
  const verify = async () => {
    if (busy || cleanCode(code).length !== CODE_LENGTH) return;
    setBusy(true); setErr(null);
    const r = await verifyCode(email, code);
    if (!r.ok) { setBusy(false); setErr(loginReason(r.error)); return; }
    await route();
    setBusy(false);
  };
  const out = async () => { setBusy(true); await logout(); setBusy(false); setEmail(''); setCode(''); setInvite(''); setErr(null); setPhase('choose'); };

  const col = (children: ReactNode) => (
    <div data-login data-phase={phase} style={{ position: 'fixed', inset: 0, display: 'flex', flexDirection: 'column', background: t.bg, color: t.ink, fontFamily: FONT, overflow: 'hidden' }}>
      <Backdrop t={t} />
      <div style={{ position: 'relative', zIndex: 1, display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, width: '100%', maxWidth: 520, margin: '0 auto', padding: 'max(18px,env(safe-area-inset-top)) 22px max(18px,env(safe-area-inset-bottom))' }}>{children}</div>
    </div>
  );
  const title = (s: string) => <h1 style={{ margin: 0, fontWeight: 900, fontSize: 30, lineHeight: 1.25, letterSpacing: '.02em', padding: '10px 4px 18px' }}>{s}</h1>;
  const note = <p role="alert" data-error={err ?? ''} style={{ margin: '12px 4px 0', minHeight: 22, fontWeight: 700, fontSize: 15, color: t.ink }}>{err ? WORDS[err] : '\u00a0'}</p>;

  if (phase === 'boot') return col(null);
  if (phase === 'nocore') return col(<>{title('コアが ないよ')}</>);
  if (phase === 'profile') {
    return (
      <StandInCtx.Provider value={coreSession.get()?.userId ? standInFor(coreSession.get()!.userId) : 'e05'}>
      <ProfileFlow adapter={adapter} figureApi={showPhoto ? figureApi : undefined} resume={resume ?? undefined} look={look} showPhoto={showPhoto} labNotes={false} onSaved={() => undefined} onDone={() => { window.location.assign(next()); }} />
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
      {mode === 'new' && <p data-hint="invite" style={{ margin: '4px 4px 0', fontWeight: 500, fontSize: 14, lineHeight: 1.5, color: t.sub }}>メールが こないときは、しょうたいコードを たしかめてね</p>}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14, marginTop: 'auto' }}>
        <PlateButton t={t} seed={22} disabled={busy || cleanCode(code).length !== CODE_LENGTH} onClick={verify} data-cta="verify">はいる</PlateButton>
        <PlateButton t={t} seed={24} primary={false} disabled={busy || wait > 0} onClick={send} data-cta="resend" data-wait={wait}>{wait > 0 ? `もういちど おくる (${wait})` : 'もういちど おくる'}</PlateButton>
        <PlateButton t={t} seed={23} primary={false} onClick={() => { setErr(null); setPhase('email'); }} data-cta="back">もどる</PlateButton>
      </div>
    </>);
  }
  if (phase === 'choose') {
    return col(<>
      {title('はいる')}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 18, marginTop: 'auto', marginBottom: 'auto' }}>
        <PlateButton t={t} seed={41} onClick={() => { setMode('new'); setErr(null); setPhase('email'); }} data-cta="mode-new" style={{ minHeight: 88, fontSize: 24 }}>はじめて</PlateButton>
        <PlateButton t={t} seed={42} primary={false} onClick={() => { setMode('back'); setErr(null); setPhase('email'); }} data-cta="mode-back" style={{ minHeight: 88, fontSize: 24 }}>おかえり</PlateButton>
      </div>
    </>);
  }
  return col(<>
    {title(mode === 'new' ? 'はじめて' : 'おかえり')}
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {field(t, 31, <input data-email aria-label="メール" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="メール" autoComplete="email" inputMode="email" autoCapitalize="off" autoCorrect="off" spellCheck={false}
        onKeyDown={(e) => { if (e.key === 'Enter') void send(); }} style={inputStyle(t)} />)}
      {mode === 'new' && field(t, 32, <input data-invite aria-label="しょうたいコード" value={invite} onChange={(e) => setInvite(formatInvite(e.target.value))} onPaste={(e) => { e.preventDefault(); setInvite(formatInvite(e.clipboardData.getData('text'))); }} placeholder="しょうたいコード" autoCapitalize="characters" autoCorrect="off" spellCheck={false}
        onKeyDown={(e) => { if (e.key === 'Enter') void send(); }} style={inputStyle(t, { fontSize: 22, letterSpacing: '.12em' })} />)}
    </div>
    {note}
    <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: 14 }}>
      <PlateButton t={t} seed={33} disabled={busy || wait > 0 || !canSend(mode, email, invite)} onClick={send} data-cta="send">コードを おくる</PlateButton>
      <PlateButton t={t} seed={34} primary={false} onClick={() => { setErr(null); setPhase('choose'); }} data-cta="mode-change">もどる</PlateButton>
    </div>
  </>);
}

export default function Page() { return <Suspense fallback={null}><Login /></Suspense>; }
