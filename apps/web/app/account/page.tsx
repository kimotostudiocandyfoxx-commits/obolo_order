'use client';

import { Suspense, useCallback, useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { PlateButton, Backdrop, TAP } from '@/components/profile/ui';
import { FONT, TOKENS, type Tokens } from '@/components/profile/theme';
import { BrushPlate } from '@/components/moonchat/BrushPlate';
import {
  ACCOUNT_WORDS, accountReason, changeEmailRequest, changeEmailVerify, deleteMyAccount, deleteMyFigure, getAccount, isEmailLike, listSessions, logoutEverywhere,
  reauthRequest, reauthVerify, revokeOtherSessions, revokeSession, cleanCode, type AccountInfo, type AccountReason, type SessionItem,
} from '@/lib/core/account';
import { logout } from '@/lib/core/authClient';
import { CORE_URL, setCoreFlag } from '@/lib/core/flag';
import { CORE_PATHS } from '@/lib/core/paths';
import { coreSession } from '@/lib/core/session';

/**
/** /account: my account (stage 5C), a production page. Needs the core (NEXT_PUBLIC_CORE_URL). Shows the masked address, my devices, logout / logout everywhere,
 * change address, delete my face figure and 3D head, delete my account (two steps + a code to my own address). Words are kept short and plain.
 */
type View = 'boot' | 'nocore' | 'login' | 'main' | 'email' | 'figure' | 'del1' | 'del2' | 'bye';
type Again = null | { then: 'email-send' | 'delete' | 'figure' };

function Me() {
  const look = (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('look') === 'paper') ? 'paper' : 'night';
  const t = TOKENS[look];
  const [view, setView] = useState<View>('boot');
  const [info, setInfo] = useState<AccountInfo | null>(null);
  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<AccountReason | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [again, setAgain] = useState<Again>(null); // set while the "confirm your address" box is open
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [newCode, setNewCode] = useState('');
  const [newSent, setNewSent] = useState(false);
  const [typed, setTyped] = useState('');

  const load = useCallback(async () => {
    const a = await getAccount();
    if (!a.ok) { setView(a.error.code === 'UNAUTHENTICATED' ? 'login' : 'main'); if (a.error.code !== 'UNAUTHENTICATED') setErr(accountReason(a.error)); return; }
    setInfo(a.value);
    const s = await listSessions();
    if (s.ok) setSessions(s.value.items);
    setView('main');
  }, []);
  useEffect(() => {
    if (!CORE_URL) { setView('nocore'); return; }
    setCoreFlag(true);
    if (!coreSession.get()) { setView('login'); return; }
    void load();
  }, [load]);

  const fail = (r: { ok: false; error: Parameters<typeof accountReason>[0] }) => { const k = accountReason(r.error); setErr(k); if (k === 'login') { coreSession.clear(); setView('login'); } return k; };
  const reset = () => { setErr(null); setMsg(null); };

  // --- actions ---------------------------------------------------------------------------------------------------------------------
  const doLogout = async () => { setBusy(true); await logout(); setBusy(false); window.location.assign(CORE_PATHS.login); };
  const doLogoutAll = async () => { setBusy(true); reset(); const r = await logoutEverywhere(); setBusy(false); if (!r.ok) { fail(r); return; } coreSession.clear(); window.location.assign(CORE_PATHS.login); };
  const doRevoke = async (id: string) => { setBusy(true); reset(); const r = await revokeSession(id); setBusy(false); if (!r.ok) { fail(r); return; } void load(); };
  const doRevokeOthers = async () => { setBusy(true); reset(); const r = await revokeOtherSessions(); setBusy(false); if (!r.ok) { fail(r); return; } setMsg('ほかの たんまつを ログアウトしたよ'); void load(); };

  // each dangerous step is tried first; when the core wants a fresh confirmation the box opens and the step runs again afterwards
  const run = async (what: 'email-send' | 'delete' | 'figure') => {
    setBusy(true); reset();
    if (what === 'figure') {
      const r = await deleteMyFigure(); setBusy(false);
      if (!r.ok) { fail(r); return; }
      setMsg('かおと 3Dを けしたよ'); setView('main'); void load(); return;
    }
    if (what === 'delete') {
      const r = await deleteMyAccount(); setBusy(false);
      if (!r.ok) { if (fail(r) === 'confirm') setAgain({ then: 'delete' }); return; }
      coreSession.clear(); setView('bye'); return;
    }
    const r = await changeEmailRequest(newEmail); setBusy(false);
    if (!r.ok) { if (fail(r) === 'confirm') setAgain({ then: 'email-send' }); return; }
    setNewSent(true);
  };
  const sendConfirm = async () => { if (busy || !isEmailLike(email)) return; setBusy(true); reset(); const r = await reauthRequest(email); setBusy(false); if (!r.ok) { fail(r); return; } setSent(true); };
  const verifyConfirm = async () => {
    if (busy || cleanCode(code).length !== 6 || !again) return;
    setBusy(true); reset(); const r = await reauthVerify(email, code); setBusy(false);
    if (!r.ok) { fail(r); return; }
    const next = again.then; setAgain(null); setSent(false); setCode(''); void run(next);
  };
  const verifyNew = async () => {
    if (busy || cleanCode(newCode).length !== 6) return;
    setBusy(true); reset(); const r = await changeEmailVerify(newEmail, newCode); setBusy(false);
    if (!r.ok) { fail(r); return; }
    setMsg('メールを かえたよ'); setNewSent(false); setNewEmail(''); setNewCode(''); setView('main'); void load();
  };

  // --- pieces ----------------------------------------------------------------------------------------------------------------------
  const field = (seed: number, children: ReactNode) => <BrushPlate seed={seed} fill={t.plate} line={t.plateLine} r={24} style={{ height: 60 }}>{children}</BrushPlate>;
  const input = (extra: CSSProperties = {}): CSSProperties => ({ width: '100%', height: 60, boxSizing: 'border-box', padding: '0 20px', border: 0, background: 'none', outline: 'none', fontSize: 20, fontWeight: 700, color: t.plateInk, fontFamily: FONT, ...extra });
  const h2 = (s: string) => <h2 style={{ margin: '22px 4px 8px', fontWeight: 900, fontSize: 18, color: t.sub }}>{s}</h2>;
  const p = (s: string) => <p style={{ margin: '4px 4px 10px', fontWeight: 500, fontSize: 15, lineHeight: 1.6, color: t.ink }}>{s}</p>;
  const note = <p role="alert" data-error={err ?? ''} style={{ margin: '10px 4px 0', minHeight: 22, fontWeight: 700, fontSize: 15, color: t.ink }}>{err ? ACCOUNT_WORDS[err] : msg ?? '\u00a0'}</p>;
  const shell = (children: ReactNode) => (
    <div data-me data-view={view} style={{ position: 'fixed', inset: 0, display: 'flex', flexDirection: 'column', background: t.bg, color: t.ink, fontFamily: FONT, overflow: 'hidden' }}>
      <Backdrop t={t} floor={false} />
      <div style={{ position: 'relative', zIndex: 1, flex: 1, minHeight: 0, overflowY: 'auto', width: '100%', maxWidth: 520, margin: '0 auto', padding: 'max(18px,env(safe-area-inset-top)) 22px max(24px,env(safe-area-inset-bottom))' }}>{children}</div>
    </div>
  );
  const title = (s: string) => <h1 style={{ margin: 0, fontWeight: 900, fontSize: 28, lineHeight: 1.25, padding: '10px 4px 12px' }}>{s}</h1>;
  const col = (children: ReactNode) => <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>{children}</div>;
  const btn = (seed: number, label: string, onClick: () => void, o: { primary?: boolean; disabled?: boolean; cta?: string } = {}) => (
    <PlateButton t={t as Tokens} seed={seed} primary={o.primary ?? false} disabled={o.disabled ?? busy} onClick={onClick} data-cta={o.cta} style={{ minHeight: TAP + 12 }}>{label}</PlateButton>
  );
  const back = btn(99, 'もどる', () => { reset(); setAgain(null); setSent(false); setNewSent(false); setTyped(''); setView('main'); }, { cta: 'back' });

  // "confirm your address" box, shared by the dangerous steps
  if (again) {
    return shell(<>
      {title('メールを かくにん')}
      {p('じぶんの メールを いれて、とどいた コードを いれてね')}
      {col(<>
        {field(11, <input data-email aria-label="メール" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="メール" autoComplete="email" inputMode="email" autoCapitalize="off" autoCorrect="off" spellCheck={false} style={input()} />)}
        {sent && field(12, <input data-code aria-label="コード" value={code} onChange={(e) => setCode(cleanCode(e.target.value))} inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="000000" style={input({ fontSize: 28, letterSpacing: '.3em', textAlign: 'center' })} />)}
      </>)}
      {note}
      <div style={{ marginTop: 18 }}>{col(<>
        {!sent ? btn(13, 'コードを おくる', sendConfirm, { primary: true, disabled: busy || !isEmailLike(email), cta: 'confirm-send' }) : btn(14, 'かくにん', verifyConfirm, { primary: true, disabled: busy || cleanCode(code).length !== 6, cta: 'confirm-verify' })}
        {btn(15, 'やめる', () => { setAgain(null); setSent(false); setCode(''); reset(); }, { cta: 'confirm-cancel' })}
      </>)}</div>
    </>);
  }

  if (view === 'boot') return shell(null);
  if (view === 'nocore') return shell(title('コアが ないよ'));
  if (view === 'login') return shell(<>{title('ログインしてね')}{btn(1, 'ログインへ', () => window.location.assign(`${CORE_PATHS.login}?next=${CORE_PATHS.account}`), { primary: true, cta: 'to-login' })}</>);
  if (view === 'bye') return shell(<>{title('アカウントを けしたよ')}{p('いままで ありがとう。かおの しゃしんは のこっていないよ。')}{btn(2, 'はじめの ページへ', () => window.location.assign(CORE_PATHS.login), { primary: true, cta: 'bye' })}</>);

  if (view === 'email') {
    return shell(<>
      {title('メールを かえる')}
      {p('あたらしい メールに コードを おくるよ')}
      {col(<>
        {field(21, <input data-new-email aria-label="あたらしい メール" type="email" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} placeholder="あたらしい メール" autoComplete="email" inputMode="email" autoCapitalize="off" spellCheck={false} disabled={newSent} style={input()} />)}
        {newSent && field(22, <input data-new-code aria-label="コード" value={newCode} onChange={(e) => setNewCode(cleanCode(e.target.value))} inputMode="numeric" maxLength={6} placeholder="000000" style={input({ fontSize: 28, letterSpacing: '.3em', textAlign: 'center' })} />)}
      </>)}
      {note}
      <div style={{ marginTop: 18 }}>{col(<>
        {!newSent ? btn(23, 'コードを おくる', () => void run('email-send'), { primary: true, disabled: busy || !isEmailLike(newEmail), cta: 'email-send' }) : btn(24, 'かえる', verifyNew, { primary: true, disabled: busy || cleanCode(newCode).length !== 6, cta: 'email-verify' })}
        {back}
      </>)}</div>
    </>);
  }
  if (view === 'figure') {
    return shell(<>
      {title('かおと 3Dを けす')}
      {p('つくった かおの ずと 3Dの あたまを けすよ。アカウントは のこるよ。')}
      {note}
      <div style={{ marginTop: 18 }}>{col(<>{btn(31, 'けす', () => void run('figure'), { primary: true, cta: 'figure-delete' })}{back}</>)}</div>
    </>);
  }
  if (view === 'del1') {
    return shell(<>
      {title('アカウントを けす')}
      {p('なまえ、かお、さくひん、ともだち、チャットの かきこみが きえるよ。')}
      {p('もとには もどせないよ。')}
      <div style={{ marginTop: 18 }}>{col(<>{btn(41, 'つぎへ', () => { reset(); setTyped(''); setView('del2'); }, { primary: true, cta: 'del-next' })}{back}</>)}</div>
    </>);
  }
  if (view === 'del2') {
    return shell(<>
      {title('ほんとうに けす?')}
      {p('「けす」と いれると ボタンが おせるよ')}
      {field(51, <input data-typed aria-label="けす" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="けす" autoCapitalize="off" autoCorrect="off" spellCheck={false} style={input({ textAlign: 'center' })} />)}
      {note}
      <div style={{ marginTop: 18 }}>{col(<>{btn(52, 'アカウントを けす', () => void run('delete'), { primary: true, disabled: busy || typed.trim() !== 'けす', cta: 'del-final' })}{back}</>)}</div>
    </>);
  }

  // main
  return shell(<>
    {title('わたし')}
    <BrushPlate seed={3} fill={t.plate} line={t.plateLine} r={22} style={{ minHeight: 60 }}>
      <div data-email-hint style={{ padding: '16px 20px', fontWeight: 700, fontSize: 18, color: t.plateInk }}>{info?.emailHint ?? 'メール ふめい'}</div>
    </BrushPlate>
    {note}
    {h2('ログアウト')}
    {col(<>{btn(4, 'ログアウト', doLogout, { primary: true, cta: 'logout' })}{btn(5, 'ぜんぶの たんまつで ログアウト', doLogoutAll, { cta: 'logout-all' })}</>)}
    {h2('つかっている たんまつ')}
    {col(sessions.map((s, i) => (
      <BrushPlate key={s.id} seed={60 + i} fill={t.plate} line={t.plateLine} r={20} style={{ minHeight: 56 }}>
        <div data-session={s.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 16px', color: t.plateInk, fontWeight: 700, fontSize: 16 }}>
          <span style={{ flex: 1 }}>{s.device ?? 'ふめい'}{s.current ? ' (この たんまつ)' : ''}</span>
          {!s.current && <button type="button" data-revoke={s.id} disabled={busy} onClick={() => void doRevoke(s.id)} style={{ minHeight: TAP, minWidth: TAP, border: 0, background: 'none', fontFamily: FONT, fontWeight: 900, fontSize: 15, color: t.plateInk }}>ログアウト</button>}
        </div>
      </BrushPlate>
    )))}
    {sessions.length > 1 && <div style={{ marginTop: 12 }}>{btn(6, 'ほかの たんまつを ログアウト', doRevokeOthers, { cta: 'revoke-others' })}</div>}
    {h2('アカウント')}
    {col(<>
      {btn(7, 'メールを かえる', () => { reset(); setNewSent(false); setView('email'); }, { cta: 'email' })}
      {info?.hasFigure && btn(8, 'かおと 3Dを けす', () => { reset(); setView('figure'); }, { cta: 'figure' })}
      {btn(9, 'アカウントを けす', () => { reset(); setView('del1'); }, { cta: 'delete' })}
    </>)}
    {h2('きまり')}
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: '0 4px', fontWeight: 700, fontSize: 15 }}>
      <a href={CORE_PATHS.terms} style={{ color: t.ink, minHeight: TAP, display: 'flex', alignItems: 'center' }}>りようきやく</a>
      <a href={CORE_PATHS.privacy} style={{ color: t.ink, minHeight: TAP, display: 'flex', alignItems: 'center' }}>プライバシー</a>
      <a href={CORE_PATHS.notice} style={{ color: t.ink, minHeight: TAP, display: 'flex', alignItems: 'center' }}>おしらせ</a>
    </div>
  </>);
}

export default function Page() {
  return <Suspense fallback={null}><Me /></Suspense>;
}
